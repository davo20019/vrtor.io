"""Bodies and motion for /teno's people, inside Blender with MPFB 2 (MakeHuman's CC0 body, rigs and assets).

Used by prepare_people.py. `human(spec)` makes a rigged MakeHuman body (the 1591-face proxy, its skin, eyes,
eyebrows and hair) on the CMU rig; `retarget(rig, bvh, ...)` puts a CMU motion-capture clip on it.
"""
import json, math, os
import bpy
from mathutils import Matrix, Quaternion, Vector

MPFB = 'bl_ext.user_default.mpfb'
HumanService = __import__(f'{MPFB}.services.humanservice', fromlist=['HumanService']).HumanService
TargetService = __import__(f'{MPFB}.services.targetservice', fromlist=['TargetService']).TargetService
RigService = __import__(f'{MPFB}.services.rigservice', fromlist=['RigService']).RigService
LocationService = __import__(f'{MPFB}.services.locationservice', fromlist=['LocationService']).LocationService
DATA = LocationService.get_user_data()
SYS = os.path.join(os.path.dirname(__import__(MPFB, fromlist=['x']).__file__), 'data')


def human(spec):
    """A body from spec: gender, age, muscle, weight, height, race {asian, caucasian, african}, proxy, hair, brows."""
    m = TargetService.get_default_macro_info_dict()
    for k in ('gender', 'age', 'muscle', 'weight', 'height', 'proportions'):
        if k in spec: m[k] = spec[k]
    m['race'] = spec.get('race', m['race'])
    base = HumanService.create_human(macro_detail_dict=m, scale=0.1)
    # What makes a face this one's and not the average: MakeHuman's own detail targets, {'nose/nose-hump-incr': 0.4}.
    for name, w in spec.get('face', {}).items():
        TargetService.load_target(base, os.path.join(SYS, 'targets', name + '.target.gz'), weight=w, name=name.split('/')[-1])
    HumanService.add_builtin_rig(base, 'cmu_mb')
    rig = base.parent
    add = lambda path, kind: HumanService.add_mhclo_asset(os.path.join(DATA, path), base, asset_type=kind, subdiv_levels=0, material_type='MAKESKIN')
    proxy = add(f"proxymeshes/{spec['proxy']}/{spec['proxy']}.proxy", 'Proxymeshes')
    parts = {'body': proxy}
    parts['eyes'] = add('eyes/low-poly/low-poly.mhclo', 'Eyes')
    if spec.get('brows'): parts['brows'] = add(f"eyebrows/{spec['brows']}/{spec['brows']}.mhclo", 'Eyebrows')
    if spec.get('hair'): parts['hair'] = add(f"hair/{spec['hair']}/{spec['hair']}.mhclo", 'Hair')
    return base, rig, parts


def _tpose(rig):
    with open(os.path.join(SYS, 'poses/cmu_mb_fk/t-pose.json')) as f:
        pose = json.load(f)
    for name, v in pose['bone_rotations'].items():
        pb = rig.pose.bones.get(name)
        if not pb: continue
        if len(v) == 4: pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = v
        else: pb.rotation_mode = 'XYZ'; pb.rotation_euler = v
    bpy.context.view_layer.update()


def _order(rig):
    out = []
    def walk(b):
        out.append(b.name)
        for c in b.children: walk(c)
    for b in rig.data.bones:
        if not b.parent: walk(b)
    return out


def _clear(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
    bpy.context.view_layer.update()


def retarget(rig, bvh, name, start, end, fps_out=30, in_place=True, fade=0, head_keep=0.25, pose_fn=None, stand=False):
    """Clip `name` on rig from frames start..end (the BVH's own 120 fps frames), sampled at fps_out. Each bone takes
    the source bone's turn away from its T-pose, applied to the target's own T-pose. The hips' travel is scaled by
    the legs' length; `in_place` takes out the forward progress (returned as speed, m/s). `fade` frames at the end
    are blended back towards the start so the loop closes. `stand` keeps the lower foot on the ground."""
    scene = bpy.context.scene
    before = set(bpy.data.objects)
    bpy.ops.import_anim.bvh(filepath=bvh, axis_forward='-Z', axis_up='Y', rotate_mode='NATIVE', update_scene_fps=False, update_scene_duration=False)
    src = next(o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE')
    names = [n for n in _order(rig) if n in src.pose.bones]
    # Both in T-pose: the source at its frame 1, the target posed from MPFB's T-pose.
    scene.frame_set(1)
    S0 = {n: (src.matrix_world @ src.pose.bones[n].matrix).to_quaternion() for n in names}
    hips_s0 = (src.matrix_world @ src.pose.bones['Hips'].matrix).translation.copy()
    leg_s = (src.matrix_world @ src.pose.bones['LeftUpLeg'].head - src.matrix_world @ src.pose.bones['LeftFoot'].head).length
    _clear(rig); _tpose(rig)
    T0 = {n: (rig.matrix_world @ rig.pose.bones[n].matrix).to_quaternion() for n in names}
    hips_t0 = (rig.matrix_world @ rig.pose.bones['Hips'].matrix).translation.copy()
    leg_t = (rig.matrix_world @ rig.pose.bones['LeftUpLeg'].head - rig.matrix_world @ rig.pose.bones['LeftFoot'].head).length
    k = leg_t / leg_s
    # Facing: turn the source so its hips' left-right line matches the target's.
    def side(o):
        a = o.matrix_world @ o.pose.bones['LeftUpLeg'].head; b = o.matrix_world @ o.pose.bones['RightUpLeg'].head
        v = a - b; return math.atan2(v.y, v.x)
    turn = Quaternion((0, 0, 1), side(rig) - side(src))
    # Sample the clip.
    step = 120 / fps_out
    n_out = int(round((end - start) / step))
    samples = []
    for i in range(n_out):
        f = start + i * step
        scene.frame_set(int(f), subframe=f - int(f))
        rot = {n: turn @ (src.matrix_world @ src.pose.bones[n].matrix).to_quaternion() @ S0[n].inverted() for n in names}
        # The head rides on the chest, looking ahead: the clips' own head (often tipped up) isn't kept.
        for n in ('Neck', 'Neck1', 'Head'):
            if n in rot: rot[n] = rot['Spine1'].slerp(rot[n], head_keep)
        if pose_fn: pose_fn(rot)
        hp = turn @ ((src.matrix_world @ src.pose.bones['Hips'].matrix).translation - hips_s0) * k
        samples.append((rot, hp))
    p0, p1 = samples[0][1], samples[-1][1] + (samples[-1][1] - samples[-2][1])
    speed = (Vector((p1.x, p1.y, 0)) - Vector((p0.x, p0.y, 0))).length / (n_out / fps_out)
    if in_place:
        for i, (rot, hp) in enumerate(samples):
            t = i / n_out
            hp.x -= p0.x + (p1.x - p0.x) * t; hp.y -= p0.y + (p1.y - p0.y) * t
    if fade:
        for j in range(fade):
            i = n_out - fade + j; w = (j + 1) / (fade + 1)
            rot, hp = samples[i]
            r0, h0 = samples[0]
            samples[i] = ({n: rot[n].slerp(r0[n], w) for n in names}, hp.lerp(h0, w))
    feet = [b for b in ('LeftToeBase', 'RightToeBase') if b in rig.pose.bones]
    low = lambda: min((rig.matrix_world @ rig.pose.bones[b].matrix).translation.z for b in feet)
    _clear(rig); _tpose(rig); floor = low()
    def put(rot, hp):
        for n in names:
            pb = rig.pose.bones[n]
            head = (rig.matrix_world @ pb.matrix).translation if n != 'Hips' else hips_t0 + hp
            pb.matrix = rig.matrix_world.inverted() @ Matrix.LocRotScale(head, rot[n] @ T0[n], Vector((1, 1, 1)))
            bpy.context.view_layer.update()
    # Write keys.
    act = bpy.data.actions.new(name)
    rig.animation_data_create(); rig.animation_data.action = act
    for i, (rot, hp) in enumerate(samples):
        _clear(rig)
        put(rot, hp)
        if stand:
            hp.z += floor - low()
            _clear(rig); put(rot, hp)
        for n in names:
            pb = rig.pose.bones[n]
            pb.keyframe_insert('rotation_quaternion', frame=i)
            if n == 'Hips': pb.keyframe_insert('location', frame=i)
    # Close the loop: frame n_out equals frame 0.
    _clear(rig)
    put(*samples[0])
    for n in names:
        pb = rig.pose.bones[n]
        pb.keyframe_insert('rotation_quaternion', frame=n_out)
        if n == 'Hips': pb.keyframe_insert('location', frame=n_out)
    bpy.data.objects.remove(src)
    act.use_fake_user = True
    return act, n_out, speed


def find_loop(bvh, lo, hi, after=40, before=None):
    """The frames (a, b) of the BVH, b - a in [lo, hi], whose poses are most alike: a clip that loops."""
    before_ = set(bpy.data.objects)
    bpy.ops.import_anim.bvh(filepath=bvh, axis_forward='-Z', axis_up='Y', rotate_mode='NATIVE', update_scene_fps=False, update_scene_duration=False)
    src = next(o for o in bpy.data.objects if o not in before_ and o.type == 'ARMATURE')
    a0, a1 = src.animation_data.action.frame_range
    end = int(before or a1)
    keys = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'Spine1', 'Head']
    poses = {}
    for f in range(after, end + 1, 2):
        bpy.context.scene.frame_set(f)
        poses[f] = [src.pose.bones[k].matrix.to_quaternion() for k in keys]
    best = (1e9, None)
    for a in poses:
        for b in poses:
            if lo <= b - a <= hi:
                d = sum(1 - abs(p.dot(q)) for p, q in zip(poses[a], poses[b]))
                if d < best[0]: best = (d, (a, b))
    bpy.data.objects.remove(src)
    return best[1]

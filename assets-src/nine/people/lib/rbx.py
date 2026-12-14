"""Rocketbox avatar helpers for headless Blender.

Loads a Microsoft Rocketbox avatar (MIT) from raw/rocketbox/<name>/, normalises it to metres with
identity object transforms, feet on z=0, facing -Y in Blender (= +Z in glTF), and poses its
Bip01 skeleton from Rocketbox motion clips or by world-space aiming and two-bone IK.
"""
import bpy, bmesh, os, glob, math
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(HERE, 'raw', 'rocketbox')

B = lambda s: 'Bip01 ' + s


def reset():
    _clip_cache.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _import_fbx(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path, use_anim=True, ignore_leaf_bones=False)
    new = [o for o in bpy.data.objects if o not in before]
    for o in list(new):
        if o.type == 'MESH' and o.name.startswith('Cube'):
            new.remove(o); bpy.data.objects.remove(o)
    return new


def load_avatar(name, height=None, keep_hair_cards=True):
    """Returns (arm, mesh). mesh has material slots body, head, opacity (named as in the source)."""
    objs = _import_fbx(os.path.join(RAW, name, name + '.fbx'))
    arm = [o for o in objs if o.type == 'ARMATURE'][0]
    meshes = [o for o in objs if o.type == 'MESH']
    for o in objs:
        if o.type == 'EMPTY':
            bpy.data.objects.remove(o)
    if arm.animation_data:
        arm.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    # bake object transforms into data
    for m in meshes:
        mw = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mw
    bpy.ops.object.select_all(action='DESELECT')
    for o in [arm] + meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    mesh = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.select_all(action='DESELECT')
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = mesh
        bpy.ops.object.join()
    mesh.parent = arm
    mesh.matrix_parent_inverse = Matrix.Identity(4)
    for md in mesh.modifiers:
        if md.type == 'ARMATURE':
            md.object = arm
    for b in arm.data.bones:
        if not b.name.startswith('Bip01 '):
            b.name = 'Bip01 ' + b.name.split(' ', 1)[1]   # children use Bip02; bone rename also renames vertex groups
    for vg in mesh.vertex_groups:
        if not vg.name.startswith('Bip01 ') and vg.name.startswith('Bip0'):
            vg.name = 'Bip01 ' + vg.name.split(' ', 1)[1]
    arm.name = name + '_arm'
    mesh.name = name
    # textures
    tex = {}
    for f in glob.glob(os.path.join(RAW, name, '*_color.tga')):
        b = os.path.basename(f)
        key = 'head' if '_head_' in b else 'body' if '_body_' in b else 'opacity' if b.endswith('_opacity_color.tga') and 'glasses' not in b else 'other'
        tex[key] = f
    mesh['tex'] = tex
    # slot kinds
    kinds = []
    for m in mesh.data.materials:
        n = m.name.lower() if m else ''
        kinds.append('head' if 'head' in n else 'opacity' if 'opacity' in n else 'body' if 'body' in n else 'other')
    mesh['slot_kinds'] = kinds
    if not keep_hair_cards:
        remove_slot_faces(mesh, 'opacity')
    if height:
        scale_to_height(arm, mesh, height)
    return arm, mesh


def remove_slot_faces(mesh, kind):
    kinds = list(mesh['slot_kinds'])
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    kill = [f for f in bm.faces if f.material_index < len(kinds) and kinds[f.material_index] == kind]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(mesh.data); bm.free()


def stature(mesh):
    """Top of the head mesh (head material, no hair cards), rest pose."""
    kinds = list(mesh['slot_kinds'])
    zs = [mesh.data.vertices[v].co.z for p in mesh.data.polygons if kinds[p.material_index] == 'head' for v in p.vertices]
    return max(zs)


def scale_to_height(arm, mesh, h):
    s = h / stature(mesh)
    mesh.parent = None
    for o in (arm, mesh):
        o.scale = (s, s, s)
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mesh.parent = arm
    mesh.matrix_parent_inverse = Matrix.Identity(4)
    mesh['scale'] = s
    return s


# ---------------------------------------------------------------- pose helpers

def upd():
    bpy.context.view_layer.update()


def head(arm, b):
    return arm.matrix_world @ arm.pose.bones[B(b) if not b.startswith('Bip01') else b].head


def pbone(arm, b):
    return arm.pose.bones[B(b) if not b.startswith('Bip01') else b]


def rest_head(arm, b):
    return arm.data.bones[B(b) if not b.startswith('Bip01') else b].head_local.copy()


def clear_pose(arm):
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    upd()


_clip_cache = {}


def apply_clip(arm, clip, frame, pelvis_scale=None):
    """Copy the world orientation of every bone from a Rocketbox clip at `frame` onto arm."""
    path = os.path.join(RAW, 'anim', clip + '.fbx')
    if clip not in _clip_cache:
        objs = _import_fbx(path)
        a = [o for o in objs if o.type == 'ARMATURE'][0]
        for o in objs:
            if o is not a:
                bpy.data.objects.remove(o)
        a.name = 'clip_' + clip
        a.hide_render = True
        _clip_cache[clip] = a
    src = _clip_cache[clip]
    bpy.context.scene.frame_set(int(frame))
    upd()
    smw = src.matrix_world
    # source world matrices (rotation only) and pelvis position
    rot = {}
    for pb in src.pose.bones:
        m = smw @ pb.matrix
        rot[pb.name] = m.to_3x3().normalized().to_quaternion()
    s_pel = smw @ src.pose.bones[B('Pelvis')].head
    def leglen(a, mw):
        t = mw @ a.data.bones[B('L Thigh')].head_local; c = mw @ a.data.bones[B('L Calf')].head_local
        f = mw @ a.data.bones[B('L Foot')].head_local
        return (c - t).length + (f - c).length
    k = pelvis_scale or (leglen(arm, arm.matrix_world) / leglen(src, smw))
    posed = {}
    for bone in arm.data.bones:  # parents come before children in this list
        pb = arm.pose.bones[bone.name]
        if bone.parent:
            rest_local = bone.parent.matrix_local.inverted() @ bone.matrix_local
            par = posed[bone.parent.name]
            base = par @ rest_local
            hpos = base.translation
        else:
            base = bone.matrix_local.copy()
            hpos = Vector((s_pel.x * k, s_pel.y * k, s_pel.z * k))
        q = rot.get(bone.name)
        if q is None:
            r3 = base.to_3x3().normalized()
        else:
            r3 = q.to_matrix()
        desired = Matrix.Translation(hpos) @ r3.to_4x4()
        posed[bone.name] = desired
        if bone.parent:
            pb.matrix_basis = base.inverted() @ desired
        else:
            pb.matrix_basis = bone.matrix_local.inverted() @ desired
    upd()


def rot_world(arm, b, axis, angle_deg, pivot=None):
    """Rotate bone b (and so its children) about a world axis through its head."""
    pb = pbone(arm, b)
    h = arm.matrix_world @ pb.head if pivot is None else pivot
    R = Matrix.Rotation(math.radians(angle_deg), 4, Vector(axis).normalized())
    M = arm.matrix_world.inverted() @ Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ arm.matrix_world @ pb.matrix
    pb.matrix = M
    upd()


def _bone_dir(arm, b, child=None):
    pb = pbone(arm, b)
    h = arm.matrix_world @ pb.head
    if child:
        c = arm.matrix_world @ pbone(arm, child).head
    else:
        c = arm.matrix_world @ pb.children[0].head
    return (c - h)


def aim(arm, b, target_dir, child=None, up_fn=None, target_up=None):
    """Rotate bone b so the vector from its head to `child`'s head points along target_dir.
    If up_fn (returns current world up vector) and target_up are given, also fix the twist."""
    d = _bone_dir(arm, b, child).normalized()
    t = Vector(target_dir).normalized()
    q = d.rotation_difference(t)
    ax, ang = q.to_axis_angle()
    if abs(ang) > 1e-6:
        rot_world(arm, b, ax, math.degrees(ang))
    if up_fn and target_up is not None:
        u = up_fn()
        tu = Vector(target_up)
        # project both onto plane normal to t
        u = (u - t * u.dot(t)).normalized(); tu = (tu - t * tu.dot(t)).normalized()
        a = u.angle(tu, 0.0)
        if a > 1e-5:
            sgn = 1 if t.dot(u.cross(tu)) > 0 else -1
            rot_world(arm, b, t, math.degrees(a) * sgn)


def palm_normal(arm, side):
    """World palm normal (pointing out of the palm) for side 'L' or 'R'."""
    h = head(arm, f'{side} Hand')
    i = head(arm, f'{side} Finger1')
    p = head(arm, f'{side} Finger4')
    m = head(arm, f'{side} Finger2')
    d = (m - h).normalized()
    across = (i - p) if side == 'R' else (p - i)
    n = d.cross(across).normalized()
    return -n   # checked on the rest pose: thumb forward, palm toward the thigh


def hand_dir(arm, side):
    return (head(arm, f'{side} Finger2') - head(arm, f'{side} Hand')).normalized()


def arm_ik(arm, side, target, pole, hand_forward=None, palm=None):
    """Two-bone IK for the arm (UpperArm, Forearm) to put the wrist (Hand head) at target.
    pole: world point the elbow should bend toward. Optional hand orientation."""
    S = head(arm, f'{side} UpperArm'); E0 = head(arm, f'{side} Forearm'); W0 = head(arm, f'{side} Hand')
    l1 = (E0 - S).length; l2 = (W0 - E0).length
    T = Vector(target)
    d = T - S
    dist = min(d.length, (l1 + l2) * 0.999)
    dn = d.normalized()
    a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    hgt = math.sqrt(max(l1 * l1 - a * a, 0))
    pv = Vector(pole) - S
    pv = (pv - dn * pv.dot(dn)).normalized()
    E = S + dn * a + pv * hgt
    aim(arm, f'{side} UpperArm', E - S, child=f'{side} Forearm')
    aim(arm, f'{side} Forearm', (S + dn * dist) - head(arm, f'{side} Forearm'), child=f'{side} Hand')
    if hand_forward is not None:
        aim(arm, f'{side} Hand', hand_forward, child=f'{side} Finger2',
            up_fn=(lambda: palm_normal(arm, side)) if palm is not None else None, target_up=palm)


def leg_ik(arm, side, target_ankle, pole):
    S = head(arm, f'{side} Thigh'); K0 = head(arm, f'{side} Calf'); A0 = head(arm, f'{side} Foot')
    l1 = (K0 - S).length; l2 = (A0 - K0).length
    T = Vector(target_ankle); d = T - S
    dist = min(d.length, (l1 + l2) * 0.999); dn = d.normalized()
    a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    hgt = math.sqrt(max(l1 * l1 - a * a, 0))
    pv = Vector(pole) - S; pv = (pv - dn * pv.dot(dn)).normalized()
    K = S + dn * a + pv * hgt
    aim(arm, f'{side} Thigh', K - S, child=f'{side} Calf')
    aim(arm, f'{side} Calf', (S + dn * dist) - head(arm, f'{side} Calf'), child=f'{side} Foot')


def curl_fingers(arm, side, amount_deg=60, thumb_deg=None, fingers=(1, 2, 3, 4)):
    """Curl fingers about the axis across the palm (world)."""
    for f in fingers:
        for j in ('', '1', '2'):
            bn = f'{side} Finger{f}{j}'
            across = (head(arm, f'{side} Finger1') - head(arm, f'{side} Finger4')).normalized()
            n = palm_normal(arm, side)
            d = hand_dir(arm, side)
            ax = d.cross(n).normalized()
            rot_world(arm, bn, ax, amount_deg * (1 if True else -1))
    if thumb_deg:
        for j in ('1', '2'):
            bn = f'{side} Finger0{j}'
            ax = hand_dir(arm, side)
            rot_world(arm, bn, palm_normal(arm, side).cross(ax), thumb_deg)


def evaluated_copy(obj, name):
    """Static copy of obj with modifiers (armature pose) applied."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.matrix_world = obj.matrix_world.copy()
    return o

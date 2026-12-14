"""The moving figures: one skinned mesh on the Rocketbox Bip01 skeleton and one looping clip each. Blender, run by
build.sh:   blender -b --factory-startup -P anim.py -- <figure> <clip>
Writes out/<figure>__<clip>.glb (and .lo.glb): the figure dressed in the clip's base pose, its clothes and the things
it holds bound to the bones, the clip in place (no root travel) as the glTF animation named after the clip."""
import sys
import json
import math
from pathlib import Path
import numpy as np
import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import export as X
import garments as G
import pose as P
import look
from poses import POSES, SIT_LEGS, STAND_LEGS, arms, arms_down, legs, spine

FPS = 30
L_ARM = ('UpperArm', 'Forearm', 'Hand', 'Finger')


def mirror(seq):
    return [(b.replace('L ', '#').replace('R ', 'L ').replace('#', 'R '), (-d[0], d[1], d[2])) for b, d in seq]


def stride(lead_t, lead_c, lead_f, back_t, back_c, back_f, arm_fwd, arm_back):
    """Left leg leading, right arm forward."""
    return dict(aims=[('L Thigh', lead_t), ('L Calf', lead_c), ('L Foot', lead_f), ('R Thigh', back_t), ('R Calf', back_c), ('R Foot', back_f)] +
                arms(arm_back, (arm_back[0] * 0.3, arm_back[1] * 0.3 - 0.3, -1), arm_fwd, (arm_fwd[0] * 0.3, arm_fwd[1] - 0.35, -1)))


def walk_keys():
    a = stride((0.06, -0.42, -1), (0.0, -0.12, -1), (0.12, -0.95, -0.15), (-0.06, 0.34, -1), (0.0, 0.62, -1), (-0.1, -0.35, -0.95),
               (-0.16, -0.32, -1), (0.16, 0.28, -1))
    b = stride((0.06, -0.04, -1), (0.0, 0.04, -1), (0.12, -0.75, -0.55), (-0.06, -0.28, -1), (0.0, 0.5, -1), (-0.1, -0.55, -0.7),
               (-0.16, -0.05, -1), (0.16, 0.05, -1))
    am, bm = dict(aims=mirror(a['aims'])), dict(aims=mirror(b['aims']))
    return 32, [(0, a), (8, b), (16, am), (24, bm), (32, a)], True


def idle_keys():
    s0 = dict(aims=arms_down() + STAND_LEGS)
    s1 = dict(aims=arms_down(l=(0.14, 0.05, -1), lf=(0.02, -0.2, -1)) + legs((0.1, -0.02, -1), (0.0, 0.03, -1), (0.14, -0.75, -0.55), (-0.02, -0.03, -1), (0.0, 0.06, -1), (-0.1, -0.75, -0.55)) +
              spine((0.03, 0, 1), (0.01, 0.0, 1)), turns=[('Head', (0, 0, 1), 12)])
    s2 = dict(aims=arms_down(l=(0.17, 0.0, -1), lf=(0.06, -0.1, -1)) + STAND_LEGS + spine((0, 0.02, 1)), turns=[('Head', (0, 0, 1), -10), ('Head', (1, 0, 0), 5)])
    return 120, [(0, s0), (40, s1), (80, s2), (120, s0)], True


def wave_keys():
    base = POSES['palm_raised']['aims']
    up = lambda f: dict(aims=base + [('R Forearm', f), ('R Hand', f)], turns=[('Head', (1, 0, 0), -6)])
    return 40, [(0, up((-0.12, -0.15, 1))), (10, up((-0.5, -0.15, 0.85))), (20, up((-0.12, -0.15, 1))), (30, up((0.25, -0.15, 0.95))),
                (40, up((-0.12, -0.15, 1)))], False


def row_keys():
    catch = dict(aims=spine((0, -0.55, 1), (0, -0.6, 1), (0, -0.55, 1)) + SIT_LEGS +
                 arms((0.18, -0.95, -0.35), (0.05, -1, -0.05), (-0.18, -0.95, -0.35), (-0.05, -1, -0.05)), turns=[('Head', (1, 0, 0), -10)])
    finish = dict(aims=spine((0, 0.32, 1), (0, 0.3, 1), (0, 0.25, 1)) + SIT_LEGS +
                  arms((0.28, 0.4, -0.9), (0.12, -0.95, 0.2), (-0.28, 0.4, -0.9), (-0.12, -0.95, 0.2)))
    mid = dict(aims=spine((0, -0.1, 1), (0, -0.1, 1)) + SIT_LEGS +
               arms((0.2, -0.4, -0.9), (0.05, -1, -0.45), (-0.2, -0.4, -0.9), (-0.05, -1, -0.45)))
    return 60, [(0, catch), (24, finish), (42, mid), (60, catch)], False


def bail_keys():
    scoop = POSES['bail']
    throw = dict(aims=spine((0, -0.2, 1), (-0.15, -0.4, 1), (-0.2, -0.5, 0.8)) + SIT_LEGS +
                 arms((0.05, -0.35, -1), (-0.05, -1, -0.15), (-0.85, -0.3, 0.1), (-0.9, -0.25, 0.35)), turns=[('Head', (0, 0, 1), -20)])
    lift = dict(aims=spine((0, -0.3, 1), (0, -0.6, 1), (0, -0.6, 0.8)) + SIT_LEGS +
                arms((0.05, -0.35, -1), (-0.05, -1, -0.15), (-0.45, -0.5, -0.5), (-0.4, -0.8, 0.3)))
    return 45, [(0, scoop), (14, lift), (24, throw), (34, lift), (45, scoop)], False


CLIPS = {'walk': ('stand', walk_keys), 'idle': ('stand', idle_keys), 'wave_branch': ('palm_raised', wave_keys),
         'row': ('sit_work', row_keys), 'bail_loop': ('bail', bail_keys)}


def restrict(f, src_names):
    """Weights by part (read from where the UVs sit in the atlas): clothes do not follow forearms, hands or lower legs;
    a mantle does not follow the arms at all; held things follow the right hand."""
    names, W = G.weights(f)
    uv = np.zeros((len(f.data.vertices), 2))
    for l in f.data.loops:
        uv[l.vertex_index] = f.data.uv_layers.active.data[l.index].uv
    mantle = (uv[:, 0] >= 0.5) & (uv[:, 1] >= 0.0625) & (uv[:, 1] < 0.5)
    tunic = (uv[:, 0] < 0.5) & (uv[:, 1] < 0.5)
    sw = (uv[:, 0] >= 0.5) & (uv[:, 1] < 0.0625)
    swi = ((uv[:, 0] - 0.5) * 16).astype(int)
    held = sw & np.isin(swi, [X.SWATCH.index('palm'), X.SWATCH.index('wood')])
    tassel = sw & (swi == X.SWATCH.index('tassel'))
    col = {n: i for i, n in enumerate(names)}
    def zero(mask, parts):
        for n, i in col.items():
            if any(p in n for p in parts):
                W[mask, i] = 0
    zero(tunic, ('Forearm', 'Hand', 'Finger', 'Calf', 'Foot', 'Toe'))
    zero(mantle | tassel, L_ARM + ('Calf', 'Foot', 'Toe'))
    pre = names[0].split(' ')[0] + ' '
    for mask, bone in ((held, 'R Hand'),):
        if mask.any() and pre + bone in col:
            W[mask] = 0
            W[mask, col[pre + bone]] = 1
    s = W.sum(1, keepdims=True)
    bad = s[:, 0] < 1e-6
    W[~bad] /= s[~bad]
    if bad.any():
        W[bad, col[pre + 'Spine1']] = 1
    G.set_weights(f, names, W)
    return mantle | tunic | tassel


def skirt(f, arm, cloth, k):
    """Cloth-friendly skinning for walking: below the girdle, tunic and mantle follow the pelvis, then more and more
    both thighs (blended across the middle, so the hem between the legs takes the average), and near the hem a little
    of each calf, so a stride swings the hem instead of passing through it."""
    names, W = G.weights(f)
    col = {n: i for i, n in enumerate(names)}
    pre = names[0].split(' ')[0] + ' '
    for n in ('Pelvis', 'L Thigh', 'R Thigh', 'L Calf', 'R Calf'):
        if pre + n not in col:
            f.vertex_groups.new(name=pre + n)
            names.append(pre + n)
            W = np.hstack([W, np.zeros((len(W), 1))])
            col[pre + n] = len(names) - 1
    hd = lambda n: arm.matrix_world @ arm.pose.bones[pre + n].head
    pel = hd('Pelvis')
    co = np.array([v.co[:] for v in f.data.vertices])
    belt = pel.z + 0.02 * k
    hem = co[cloth, 2].min()
    t = np.clip((belt - co[:, 2]) / max(belt - hem, 1e-6), 0, 1)
    t = t * t * (3 - 2 * t)
    x = (co[:, 0] - pel.x) / (0.07 * k)
    s = np.clip(0.5 + 0.5 * x, 0, 1)
    s = s * s * (3 - 2 * s)
    c = 0.35 * np.clip((t - 0.55) / 0.45, 0, 1)
    sel = cloth & (co[:, 2] < belt)
    N = np.zeros((sel.sum(), len(names)))
    ts, ss, cs = t[sel], s[sel], c[sel]
    N[:, col[pre + 'Pelvis']] = 1 - ts
    N[:, col[pre + 'L Thigh']] = ts * ss * (1 - cs)
    N[:, col[pre + 'L Calf']] = ts * ss * cs
    N[:, col[pre + 'R Thigh']] = ts * (1 - ss) * (1 - cs)
    N[:, col[pre + 'R Calf']] = ts * (1 - ss) * cs
    # Just under the girdle, ease in from what the body gave.
    e = np.clip((belt - co[sel, 2]) / (0.08 * k), 0, 1)[:, None]
    W[sel] = (1 - e) * W[sel] + e * N
    G.set_weights(f, names, W)


def run(fid, clip):
    base, keys = CLIPS[clip]
    arm, body, settled, sand, extras, k = X.build(fid, base)
    spec = POSES[base]
    root = Vector(arm.pose.bones[P.P(arm) + 'Pelvis'].matrix.translation)
    f = X.finish(fid, base, arm, body, settled, sand, extras, k)
    X.decimate_to(f, X.NEAR)
    # Bind: the posed body's weights, nearest surface.
    src = G.freeze(body, 'src')
    src.data.transform(src.matrix_world)
    src.matrix_world = Matrix.Identity(4)
    for g in src.vertex_groups:
        if g.name.startswith('Bip0') and g.name not in f.vertex_groups:
            f.vertex_groups.new(name=g.name)
    dt = f.modifiers.new('dt', 'DATA_TRANSFER')
    dt.object = src
    dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}
    dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'
    dt.layers_vgroup_select_dst = 'NAME'
    bpy.context.view_layer.objects.active = f
    bpy.ops.object.modifier_apply(modifier='dt')
    cloth = restrict(f, None)
    if spec.get('stands', base == 'stand' or base == 'palm_raised'):
        skirt(f, arm, cloth, k)
    # Smooth the clothes' weights along their own edges, so they bend rather than tear.
    names, W = G.weights(f)
    E = np.array([e.vertices[:] for e in f.data.edges])
    for _ in range(6):
        acc = np.zeros_like(W)
        cnt = np.zeros(len(W))
        np.add.at(acc, E[:, 0], W[E[:, 1]])
        np.add.at(acc, E[:, 1], W[E[:, 0]])
        np.add.at(cnt, E[:, 0], 1)
        np.add.at(cnt, E[:, 1], 1)
        avg = acc / np.maximum(cnt, 1)[:, None]
        W[cloth] = 0.5 * W[cloth] + 0.5 * avg[cloth]
    G.set_weights(f, names, W / np.maximum(W.sum(1, keepdims=True), 1e-9))
    G.unpose(f, arm)
    m = f.modifiers.new('Armature', 'ARMATURE')
    m.object = arm
    f.parent = arm
    f.matrix_parent_inverse = arm.matrix_world.inverted()
    # The clip.
    n, seq, plant = keys()
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 0, n
    arm.animation_data_clear()
    arm.animation_data_create()
    for old in list(bpy.data.actions):
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new(clip)
    arm.animation_data.action = act
    for fr, ps in seq:
        tgt = dict(ps)
        if plant:
            tgt['root'] = X.plant(arm, body, ps)
        else:
            tgt['root'] = tuple(extras_root(arm, base_root=root, spec=ps))
        P.apply(arm, tgt)
        for pb in arm.pose.bones:
            pb.rotation_mode = 'QUATERNION'
            pb.keyframe_insert('rotation_quaternion', frame=fr)
            if pb.name.endswith('Pelvis'):
                pb.keyframe_insert('location', frame=fr)
    # Real size, origin on the ground (or the seat) under the base pose.
    sc.frame_set(0)
    co = X.evaluated_points(f)
    if 'seat' in extras:
        o = Vector(extras['seat'])
    else:
        low = co[co[:, 2] < co[:, 2].min() + 0.03]
        o = Vector((low[:, 0].mean(), low[:, 1].mean(), co[:, 2].min()))
    arm.matrix_world = Matrix.Scale(1 / k, 4) @ Matrix.Translation(-o) @ arm.matrix_world
    bpy.context.view_layer.update()
    # Material and AO as for the still figures (baked in the base pose).
    sc.frame_set(0)
    bake_pose_ao(f, fid)
    name = f'{fid}__{clip}'
    f.name = name
    path = X.OUT / f'{name}.glb'
    export_anim(f, arm, path)
    ntri = X.tris(f)
    # Far copy: fewer triangles, smaller texture, same skeleton and clip.
    lo = f.copy()
    lo.data = f.data.copy()
    lo.name = name + '.lo'
    bpy.context.collection.objects.link(lo)
    for md in list(lo.modifiers):
        if md.type != 'ARMATURE':
            lo.modifiers.remove(md)
    X.decimate_to(lo, X.FAR)
    mat = f.data.materials[0]
    small = mat.node_tree.nodes['Image Texture'].image.copy()
    small.scale(512, 512)
    lo.data.materials[0] = mat.copy()
    lo.data.materials[0].node_tree.nodes['Image Texture'].image = small
    export_anim(lo, arm, X.OUT / f'{name}.lo.glb')
    entry = dict(file=path.name, lo=f'{name}.lo.glb', figure=fid, pose=clip, triangles=ntri, lo_triangles=X.tris(lo),
                 animation=dict(name=clip, frames=n, fps=FPS, seconds=round(n / FPS, 3), loop=True, base_pose=base),
                 extras=dict(skeleton='Rocketbox Bip01', **({'surfaceHeight': round(float(o.z) / k, 3)} if 'seat' in extras else {})))
    (X.WORK / f'{name}.json').write_text(json.dumps(entry))
    # Review: three moments of the clip from the side.
    look.setup()
    for ob in bpy.data.objects:
        if ob.type == 'MESH':
            ob.hide_render = ob is not f and ob.name != 'floor'
    for i, fr in enumerate((0, n // 3, 2 * n // 3)):
        sc.frame_set(fr)
        c = X.evaluated_points(f)
        look.shoot(str(X.PREVIEW / f'{name}_{i}'), tuple((c.max(0) + c.min(0)) / 2), float(np.ptp(c[:, 2])) * 1.1, views=((90, 'side'),))
    print('EXPORTED', name, ntri, X.tris(lo), flush=True)


def extras_root(arm, base_root, spec):
    """Seated clips keep the pelvis where the base pose put it on the seat."""
    pb = arm.pose.bones[P.P(arm) + 'Pelvis']
    P.apply(arm, spec)
    now = arm.matrix_world @ pb.matrix.translation
    want = arm.matrix_world @ base_root
    return want - now


def bake_pose_ao(f, fid):
    """As export.bake_ao, on the skinned mesh in its base pose (the AO is baked from the evaluated shape)."""
    m, img = X.bake_ao(f, fid)
    return m


def export_anim(o, arm, path):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    arm.select_set(True)
    for other in bpy.data.objects:
        if other.type == 'MESH' and other is not o:
            other.select_set(False)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=False, export_animations=True, export_skins=True, export_morph=False,
                              export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
                              export_image_format='JPEG', export_image_quality=90, export_draco_mesh_compression_enable=True,
                              export_draco_mesh_compression_level=6, export_draco_position_quantization=14,
                              export_draco_normal_quantization=10, export_draco_texcoord_quantization=12,
                              export_draco_generic_quantization=12, export_def_bones=False, export_extras=False)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    run(a[0], a[1])

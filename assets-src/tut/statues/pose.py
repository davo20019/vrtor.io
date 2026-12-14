"""Pose the BodyParts3D skin as Carter 22 / 29 stand: left leg forward, right arm down with a fist round the mace,
left forearm raised with a fist round the staff. Imported by build.py (runs inside Blender).

The joints come from BodyParts3D's own skeleton (same frame as the skin: metres, feet at z = 0, front -Y, the
body's left at +X). An armature is built on them, the skin is bound with automatic weights, posed and applied.
"""
import math
import os
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'apps', 'bdy', 'public', 'models')


def _import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def _pca_ends(v):
    """The two ends of a long bone along its main axis, (proximal = higher, distal)."""
    c = v.mean(0)
    _, _, vt = np.linalg.svd(v - c, full_matrices=False)
    ax = vt[0]
    t = (v - c) @ ax
    lo, hi = np.quantile(t, [0.06, 0.94])
    a, b = v[t <= lo].mean(0), v[t >= hi].mean(0)
    return (a, b) if a[2] > b[2] else (b, a)


def joints():
    import json
    names = {n['el']: n['name'] for n in json.load(open(f'{MODELS}/body.json'))['nodes'] if n.get('el')}
    objs = _import_glb(f'{MODELS}/body-skeleton.glb')
    V = {}
    for o in objs:
        if o.type == 'MESH':
            nm = names.get(o.name.split('.')[0])
            if nm:
                V[nm] = np.array([tuple(o.matrix_world @ x.co) for x in o.data.vertices])
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    J = {}
    for side, s in (('Left', 'L'), ('Right', 'R')):
        sg = 1 if s == 'L' else -1
        f = V[f'{side} femur']
        top = f[f[:, 2] > f[:, 2].max() - 0.06]
        J[f'hip.{s}'] = top[np.abs(top[:, 0]) < np.abs(top[:, 0]).min() + 0.045].mean(0)
        J[f'knee.{s}'] = 0.5 * (f[f[:, 2] < f[:, 2].min() + 0.03].mean(0) +
                                V[f'{side} tibia'][V[f'{side} tibia'][:, 2] > V[f'{side} tibia'][:, 2].max() - 0.03].mean(0))
        J[f'ankle.{s}'] = V[f'{side} talus'].mean(0)
        m2 = V[f'{side} second metatarsal bone']
        J[f'toe.{s}'] = m2[m2[:, 1] < m2[:, 1].min() + 0.01].mean(0)
        h = V[f'{side} humerus']
        J[f'shoulder.{s}'] = h[h[:, 2] > h[:, 2].max() - 0.045].mean(0)
        J[f'elbow.{s}'] = h[h[:, 2] < h[:, 2].min() + 0.03].mean(0)
        r, u = V[f'{side} radius'], V[f'{side} ulna']
        J[f'wrist.{s}'] = 0.5 * (r[r[:, 2] < r[:, 2].min() + 0.02].mean(0) + u[u[:, 2] < u[:, 2].min() + 0.02].mean(0))
        c = V[f'{side} clavicle']
        J[f'clav0.{s}'] = c[np.abs(c[:, 0]) < np.abs(c[:, 0]).min() + 0.015].mean(0)
        J[f'clav1.{s}'] = c[np.abs(c[:, 0]) > np.abs(c[:, 0]).max() - 0.015].mean(0)
        a, b = _pca_ends(V[f'{side} third metacarpal bone'])
        J[f'mc.{s}'] = b
        sl = side.lower()
        for fi in ('index', 'middle', 'ring', 'little'):
            p0, p1 = _pca_ends(V[f'Proximal phalanx of {sl} {fi} finger'])
            m0, m1 = _pca_ends(V[f'Middle phalanx of {sl} {fi} finger'])
            d0, d1 = _pca_ends(V[f'Distal phalanx of {sl} {fi} finger'])
            J[f'{fi}0.{s}'], J[f'{fi}1.{s}'], J[f'{fi}2.{s}'], J[f'{fi}3.{s}'] = p0, 0.5 * (p1 + m0), 0.5 * (m1 + d0), d1 + (d1 - d0) * 0.25
        t0, t1 = _pca_ends(V[f'{side} first metacarpal bone'])
        q0, q1 = _pca_ends(V[f'Proximal phalanx of {sl} thumb'])
        e0, e1 = _pca_ends(V[f'Distal phalanx of {sl} thumb'])
        J[f'thumb0.{s}'], J[f'thumb1.{s}'], J[f'thumb2.{s}'], J[f'thumb3.{s}'] = t0, 0.5 * (t1 + q0), 0.5 * (q1 + e0), e1 + (e1 - e0) * 0.25
    J['pelvis'] = 0.5 * (J['hip.L'] + J['hip.R'])
    J['L3'] = V['Third lumbar vertebra'].mean(0)
    J['T12'] = V['Twelfth thoracic vertebra'].mean(0)
    J['T6'] = V['Sixth thoracic vertebra'].mean(0)
    J['C7'] = V['Seventh cervical vertebra'].mean(0)
    J['C2'] = V['Axis'].mean(0)
    return {k: Vector(v.tolist()) for k, v in J.items()}


BONES = [  # name, head joint, tail joint, parent
    ('pelvis', 'pelvis', 'L3', None),
    ('spine', 'L3', 'T12', 'pelvis'),
    ('chest', 'T12', 'T6', 'spine'),
    ('chest2', 'T6', 'C7', 'chest'),
    ('neck', 'C7', 'C2', 'chest2'),
    ('head', 'C2', 'top', 'neck'),
]
for s in 'LR':
    BONES += [
        (f'thigh.{s}', f'hip.{s}', f'knee.{s}', 'pelvis'),
        (f'shin.{s}', f'knee.{s}', f'ankle.{s}', f'thigh.{s}'),
        (f'foot.{s}', f'ankle.{s}', f'toe.{s}', f'shin.{s}'),
        (f'clav.{s}', f'clav0.{s}', f'clav1.{s}', 'chest2'),
        (f'upper.{s}', f'shoulder.{s}', f'elbow.{s}', f'clav.{s}'),
        (f'fore1.{s}', f'elbow.{s}', f'midfore.{s}', f'upper.{s}'),
        (f'fore2.{s}', f'midfore.{s}', f'wrist.{s}', f'fore1.{s}'),
        (f'hand.{s}', f'wrist.{s}', f'mc.{s}', f'fore2.{s}'),
    ]
    for fi in ('index', 'middle', 'ring', 'little', 'thumb'):
        par = f'hand.{s}'
        for k in range(3):
            BONES.append((f'{fi}{k}.{s}', f'{fi}{k}.{s}', f'{fi}{k + 1}.{s}', par))
            par = f'{fi}{k}.{s}'


def build_armature(J, top_z):
    J = dict(J)
    J['top'] = Vector((J['C2'].x, J['C2'].y + 0.01, top_z))
    for s in 'LR':
        J[f'midfore.{s}'] = 0.5 * (J[f'elbow.{s}'] + J[f'wrist.{s}'])
    arm = bpy.data.armatures.new('rig')
    ob = bpy.data.objects.new('rig', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for name, a, b, par in BONES:
        e = arm.edit_bones.new(name)
        e.head, e.tail = J[a], J[b]
        e.roll = 0
        if par:
            e.parent = arm.edit_bones[par]
            e.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob, J


def rot_local(pb, axis_world, deg):
    """Rotate pose bone pb by deg about an axis given in the armature's rest frame."""
    R = pb.bone.matrix_local.to_3x3()
    a = (R.inverted() @ Vector(axis_world)).normalized()
    q = Quaternion(a, math.radians(deg))
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = q @ pb.rotation_quaternion


def twist(pb, deg):
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = pb.rotation_quaternion @ Quaternion((0, 1, 0), math.radians(deg))


def curl(rig, s, amounts, thumb):
    """Close a hand: flex each finger joint about the axis across the palm (rest frame)."""
    P = rig.pose.bones
    B = rig.data.bones
    # palm normal (rest): the palm faces forward, -Y; across-palm axis from little to index.
    for fi in ('index', 'middle', 'ring', 'little'):
        for k, ang in enumerate(amounts):
            b = B[f'{fi}{k}.{s}']
            d = (b.tail_local - b.head_local).normalized()
            ax = d.cross(Vector((0, -1, 0))).normalized()  # flexing turns the finger toward the palm
            rot_local(P[f'{fi}{k}.{s}'], ax, ang)
    for k, ang in enumerate(thumb):
        b = B[f'thumb{k}.{s}']
        d = (b.tail_local - b.head_local).normalized()
        ax = d.cross(Vector((-1 if s == 'L' else 1, -0.3, 0)).normalized()).normalized()
        rot_local(P[f'thumb{k}.{s}'], ax, ang)


def pose(rig, P):
    """P: pose parameters (degrees)."""
    pb = rig.pose.bones
    # legs: left forward, right back, both straight; feet back to flat.
    a = P['stride_deg']
    rot_local(pb['thigh.L'], (1, 0, 0), -a)
    rot_local(pb['foot.L'], (1, 0, 0), a)
    rot_local(pb['thigh.R'], (1, 0, 0), a)
    rot_local(pb['foot.R'], (1, 0, 0), -a)
    # legs a little together (anatomical stance has them apart)
    rot_local(pb['thigh.L'], (0, 1, 0), P['thigh_add'])
    rot_local(pb['thigh.R'], (0, 1, 0), -P['thigh_add'])
    rot_local(pb['foot.L'], (0, 1, 0), -P['thigh_add'])
    rot_local(pb['foot.R'], (0, 1, 0), P['thigh_add'])
    # right arm: hangs at the side, palm to the thigh, fist round the mace
    rot_local(pb['upper.R'], (0, 1, 0), -P['r_add'])
    rot_local(pb['upper.R'], (1, 0, 0), -P['r_flex'])
    twist(pb['upper.R'], P['r_inrot'])
    rot_local(pb['fore1.R'], (1, 0, 0), -P['r_elbow'])
    twist(pb['fore1.R'], P['r_pron'] / 2)
    twist(pb['fore2.R'], P['r_pron'] / 2)
    rot_local(pb['hand.R'], (1, 0, 0), -P['r_wrist'])
    # left arm: upper arm down and a little forward, forearm raised forward, thumb up round the staff
    rot_local(pb['upper.L'], (0, 1, 0), P['l_add'])
    rot_local(pb['upper.L'], (1, 0, 0), -P['l_flex'])
    rot_local(pb['fore1.L'], (1, 0, 0), -P['l_elbow'])
    twist(pb['fore1.L'], -P['l_pron'] / 2)
    twist(pb['fore2.L'], -P['l_pron'] / 2)
    rot_local(pb['hand.L'], (1, 0, 0), -P['l_wrist'])
    curl(rig, 'L', P['curl'], P['thumb'])
    curl(rig, 'R', P['curl'], P['thumb'])
    bpy.context.view_layer.update()

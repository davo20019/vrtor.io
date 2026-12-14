"""Posing the Rocketbox Bip01 skeleton by where limbs point, in the figure's own frame.

Figure frame (Blender world): +X the figure's left, -Y forward (the way it faces), +Z up. A pose is a list of
(bone, direction) or (bone, direction, twist_deg) aims applied parent first, plus optional root moves. Each bone is
rotated by the shortest arc that turns its segment (its head to its child's head) onto the direction.
"""
import math
import bpy
from mathutils import Vector, Matrix, Quaternion

SEG = {  # bone -> bone whose head ends its segment
    'Pelvis': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head',
    'L Clavicle': 'L UpperArm', 'L UpperArm': 'L Forearm', 'L Forearm': 'L Hand', 'L Hand': 'L Finger2',
    'R Clavicle': 'R UpperArm', 'R UpperArm': 'R Forearm', 'R Forearm': 'R Hand', 'R Hand': 'R Finger2',
    'L Thigh': 'L Calf', 'L Calf': 'L Foot', 'L Foot': 'L Toe0',
    'R Thigh': 'R Calf', 'R Calf': 'R Foot', 'R Foot': 'R Toe0',
    'L Finger0': 'L Finger01', 'R Finger0': 'R Finger01',
}


def P(arm):
    return 'Bip02 ' if 'Bip02 Pelvis' in arm.pose.bones else 'Bip01 '


def head_w(arm, name):
    return arm.matrix_world @ arm.pose.bones[P(arm) + name].head


def seg_w(arm, name):
    if name == 'Head':
        pb = arm.pose.bones[P(arm) + 'Head']
        return (arm.matrix_world @ pb.matrix @ Vector((0, 0, 0))) , None
    return head_w(arm, name), head_w(arm, SEG[name])


def rotate_world(arm, name, q, pivot=None):
    """Rotates pose bone `name` by world-space quaternion q about its head (or pivot)."""
    bpy.context.view_layer.update()
    pb = arm.pose.bones[P(arm) + name]
    W = arm.matrix_world
    Mw = W @ pb.matrix
    c = Mw.to_translation() if pivot is None else pivot
    R = Matrix.Translation(c) @ q.to_matrix().to_4x4() @ Matrix.Translation(-c)
    pb.matrix = W.inverted() @ R @ Mw
    bpy.context.view_layer.update()


def aim(arm, name, d, twist=0.0):
    a, b = head_w(arm, name), head_w(arm, SEG[name])
    cur = (b - a).normalized()
    d = Vector(d).normalized()
    q = cur.rotation_difference(d)
    if twist:
        q = Quaternion(d, math.radians(twist)) @ q
    rotate_world(arm, name, q)


def turn(arm, name, axis, deg):
    """Rotates a bone about a world axis through its head."""
    rotate_world(arm, name, Quaternion(Vector(axis).normalized(), math.radians(deg)))


def rest(arm):
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def tpose(arm):
    """Arms straight out to the sides, palms down: how the clothes are cut and sewn."""
    rest(arm)
    for s, x in (('L', 1), ('R', -1)):
        aim(arm, f'{s} UpperArm', (x, 0, 0.02))
        aim(arm, f'{s} Forearm', (x, 0, 0.02))
        aim(arm, f'{s} Hand', (x, 0, 0))


def apply(arm, spec):
    """spec: dict with 'aims': [(bone, dir[, twist])...], 'turns': [(bone, axis, deg)], 'root': (dx,dy,dz) metres, 'yaw': deg."""
    rest(arm)
    for t in spec.get('turns_first', []):
        turn(arm, *t)
    for a in spec.get('aims', []):
        aim(arm, *a)
    for t in spec.get('turns', []):
        turn(arm, *t)
    if 'root' in spec:
        pb = arm.pose.bones[P(arm) + 'Pelvis']
        bpy.context.view_layer.update()
        M = arm.matrix_world @ pb.matrix
        M = Matrix.Translation(Vector(spec['root'])) @ M
        pb.matrix = arm.matrix_world.inverted() @ M
        bpy.context.view_layer.update()

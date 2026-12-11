"""How the suit's loose outer cloth folds. Each tube's cloth, cut a little too long and too wide, is held at its seams and settles
over the suit beneath, in Blender's cloth solver. Reads work/<tube>-in.npz (prepare.py's), writes work/<tube>.npy: how far each
point ends up out from the smooth shape (m).
    blender -b --factory-startup -P folds.py -- [arm leg torso]
"""
import sys
from pathlib import Path
import bpy
import numpy as np

WORK = Path(__file__).parent / 'work'
FRAMES = 46


def mesh(name, P, close=True):
    m, n = P.shape[:2]
    me = bpy.data.meshes.new(name)
    F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m - 1) for i in range(n)]
    me.from_pydata(P.reshape(-1, 3).tolist(), [], F)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def settle(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d = np.load(WORK / f'{name}-in.npz')
    base, cut, body, held = d['base'], d['cut'], d['body'], d['held']
    m, n = base.shape[:2]
    # Ten times life size: the solver is happiest with metres.
    K = 10.0
    inner = mesh('body', body * K)
    inner.modifiers.new('c', 'COLLISION')
    inner.collision.thickness_outer = 0.02
    inner.collision.cloth_friction = 3
    o = mesh('cloth', cut * K)
    o.shape_key_add(name='cut')
    k = o.shape_key_add(name='worn')
    k.data.foreach_set('co', (base * K).reshape(-1).astype(np.float32))
    k.value = 0
    k.keyframe_insert('value', frame=1)
    k.value = 1
    k.keyframe_insert('value', frame=26)
    g = o.vertex_groups.new(name='held')
    g.add([int(j * n + i) for j in np.nonzero(held)[0] for i in range(n)], 1.0, 'REPLACE')
    c = o.modifiers.new('cloth', 'CLOTH')
    s = c.settings
    s.quality = 7
    s.mass = 0.35
    s.tension_stiffness = s.compression_stiffness = 25
    s.shear_stiffness = 8
    s.bending_stiffness = float(d['bend'])
    s.tension_damping = s.compression_damping = 12
    s.bending_damping = 2
    s.air_damping = 4
    s.effector_weights.gravity = 0.0
    s.vertex_group_mass = 'held'
    s.pin_stiffness = 1
    s.use_dynamic_mesh = False
    c.collision_settings.use_collision = True
    c.collision_settings.collision_quality = 3
    c.collision_settings.distance_min = 0.02
    c.collision_settings.use_self_collision = False
    c.point_cache.frame_start, c.point_cache.frame_end = 1, FRAMES
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, FRAMES
    for f in range(1, FRAMES + 1):
        sc.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    P = np.empty(m * n * 3, np.float32)
    e.data.vertices.foreach_get('co', P)
    P = P.reshape(m, n, 3) / K
    out = ((P - base) * d['nrm']).sum(-1)
    print('FOLDS', name, 'rms %.1f mm, from %.1f to %.1f mm' % (out.std() * 1e3, out.min() * 1e3, out.max() * 1e3))
    np.save(WORK / f'{name}.npy', out.astype(np.float32))


for q in sys.argv[sys.argv.index('--') + 1:] or ['arm', 'leg', 'torso']:
    settle(q)

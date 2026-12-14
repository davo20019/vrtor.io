"""Render chariots.glb through Burton's solved cameras, in a plain stand-in room, lit by one lamp by the camera.

  blender -b -P review.py -- <outdir>        -> <outdir>/render_012.png, render_037.png
  python3 sheets.py <outdir>                 -> sheet-1.png (012), sheet-2.png (037): photo | render | overlay
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from camlib import ROOM_E, ROOM_H, rot  # noqa: E402

out = Path(sys.argv[sys.argv.index('--') + 1])
out.mkdir(parents=True, exist_ok=True)
S = json.loads((HERE / 'solved.json').read_text())
GLB = HERE.parents[2] / 'apps/tut/public/models/chariots.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(GLB))
sc = bpy.context.scene

# stand-in room: plaster walls, floor, ceiling (review only; the app has its own)
pl = bpy.data.materials.new('plaster')
pl.use_nodes = True
pl.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.55, 0.50, 0.42, 1)
pl.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
L, Wd, Hh = 7.86, ROOM_E, ROOM_H
quads = {'floor': [(0, 0, 0), (Wd, 0, 0), (Wd, L, 0), (0, L, 0)],
         'ceil': [(0, 0, Hh), (0, L, Hh), (Wd, L, Hh), (Wd, 0, Hh)],
         'south': [(0, 0, 0), (0, 0, Hh), (Wd, 0, Hh), (Wd, 0, 0)],
         'west': [(0, 0, 0), (0, L, 0), (0, L, Hh), (0, 0, Hh)],
         'east_s': [(Wd, 0, 0), (Wd, 0, Hh), (Wd, 3.49, Hh), (Wd, 3.49, 0)]}
for n, q in quads.items():
    me = bpy.data.meshes.new(n)
    me.from_pydata(q, [], [(0, 1, 2, 3)])
    me.materials.append(pl)
    ob = bpy.data.objects.new(n, me)
    sc.collection.objects.link(ob)

sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
sc.view_settings.view_transform = 'Standard'
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
for k, cam in S['cameras'].items():
    c = np.array(cam['cam'])
    Wp, Hp = cam['size']
    R = rot(*c[3:6])                     # rows: right, down, forward
    M = np.eye(4)
    M[:3, 0], M[:3, 1], M[:3, 2] = R[0], -R[1], -R[2]
    M[:3, 3] = c[:3]
    cd = bpy.data.cameras.new('cam' + k)
    cd.sensor_fit = 'HORIZONTAL'
    cd.sensor_width = 36
    cd.lens = math.exp(c[6]) * 36 / Wp
    cd.clip_start = 0.05
    co = bpy.data.objects.new('cam' + k, cd)
    sc.collection.objects.link(co)
    import mathutils
    co.matrix_world = mathutils.Matrix(M.tolist())
    sc.camera = co
    for ob in [o for o in sc.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)
    ld = bpy.data.lights.new('lamp', 'POINT')
    ld.energy = 900
    ld.shadow_soft_size = 0.15
    lo = bpy.data.objects.new('lamp', ld)
    lo.location = (c[:3] + 0.35 * R[0] - 0.25 * R[1]).tolist()     # beside and above the lens
    sc.collection.objects.link(lo)
    sc.render.resolution_x, sc.render.resolution_y = Wp, Hp
    sc.render.filepath = str(out / f'render_{k}.png')
    bpy.ops.render.render(write_still=True)

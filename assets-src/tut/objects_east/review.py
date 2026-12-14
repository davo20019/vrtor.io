"""Render objects_east.glb with the other groups (couches, statues, chariots) as context through Burton's solved
cameras, in a plain stand-in room, lit by one lamp beside the lens (as Burton's flash).

  blender -b -P review.py -- <outdir> [cam ...] [--only-mine] [--no-mine]

Cameras: chariots/solved.json (012, 037), couches/cams.json (011, 009, 020) and objects_east/cams.json (018).
Extra named views (no photo) can come from a .json argument in the cams.json form.
Writes <outdir>/render_<cam>.png at the photo's size; sheets.py makes the side-by-side sheets.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import mathutils

HERE = Path(__file__).resolve().parent
MODELS = HERE.parents[2] / 'apps/tut/public/models'
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
flags = {a for a in argv if a.startswith('--')}
argv = [a for a in argv if not a.startswith('--')]
OUT = Path(argv[0]) if argv else HERE / 'out'
OUT.mkdir(parents=True, exist_ok=True)


def cams():
    C = {}
    for k, v in json.loads((HERE.parent / 'chariots/solved.json').read_text())['cameras'].items():
        c = v['cam']
        C[k] = dict(pos=c[:3], yaw=c[3], pitch=c[4], roll=c[5], f=math.exp(c[6]), size=v['size'])
    for k, v in json.loads((HERE.parent / 'couches/cams.json').read_text()).items():
        C.setdefault(k, dict(v))
    for k, v in json.loads((HERE / 'cams.json').read_text()).items():
        C[k] = dict(v)
    for a in argv:            # extra views: a .json file of named cameras in the same form (no photo)
        if a.endswith('.json'):
            C.update(json.loads(Path(a).read_text()))
    return C


def basis(yaw, pitch, roll):
    y, p, r = map(math.radians, (yaw, pitch, roll))
    fwd = mathutils.Vector((math.cos(p) * math.cos(y), math.cos(p) * math.sin(y), math.sin(p)))
    right = mathutils.Vector((math.sin(y), -math.cos(y), 0.0))
    up = right.cross(fwd)
    c, s = math.cos(r), math.sin(r)
    return fwd, c * right + s * up, -s * right + c * up


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
groups = [] if '--only-mine' in flags else ['couches', 'statues', 'chariots']
if '--no-mine' not in flags:
    groups.append('objects_east')
for g in groups:
    bpy.ops.import_scene.gltf(filepath=str(MODELS / f'{g}.glb'))

pl = bpy.data.materials.new('plaster')
pl.use_nodes = True
pl.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.55, 0.50, 0.42, 1)
pl.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
X, Y, Z = 3.53, 7.88, 2.75
quads = [((0, 0, 0), (X, 0, 0), (X, Y, 0), (0, Y, 0)), ((0, 0, Z), (0, Y, Z), (X, Y, Z), (X, 0, Z)),
         ((0, 0, 0), (0, Y, 0), (0, Y, Z), (0, 0, Z)), ((0, 0, 0), (0, 0, Z), (X, 0, Z), (X, 0, 0)),
         ((0, Y, 0), (X, Y, 0), (X, Y, Z), (0, Y, Z)),
         ((X, 0, 0), (X, 0, Z), (X, 3.49, Z), (X, 3.49, 0)), ((X, 5.08, 0), (X, 5.08, Z), (X, Y, Z), (X, Y, 0)),
         ((X, 3.49, 1.97), (X, 3.49, Z), (X, 5.08, Z), (X, 5.08, 1.97)),
         ((X, 3.49, 0), (X + 0.91, 3.49, 0), (X + 0.91, 5.08, 0), (X, 5.08, 0))]
for i, q in enumerate(quads):
    me = bpy.data.meshes.new(f'room{i}')
    me.from_pydata(q, [], [(0, 1, 2, 3)])
    me.materials.append(pl)
    sc.collection.objects.link(bpy.data.objects.new(f'room{i}', me))

engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'
sc.view_settings.view_transform = 'Standard'
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
# the app makes calcite translucent; give it a little transmission here so it reads as stone, not paint
C = cams()
for k in ([a for a in argv[1:] if not a.endswith('.json')] or ['011', '012', '018']):
    c = C[k]
    Wp, Hp = c['size']
    fwd, right, up = basis(c['yaw'], c['pitch'], c['roll'])
    M = mathutils.Matrix.Identity(4)
    for i in range(3):
        M[i][0], M[i][1], M[i][2] = right[i], up[i], -fwd[i]
        M[i][3] = c['pos'][i]
    cd = bpy.data.cameras.new('cam' + k)
    cd.sensor_fit = 'HORIZONTAL'
    cd.sensor_width = 36
    cd.lens = c['f'] * 36 / Wp
    cd.shift_x = -(c.get('cx', Wp / 2) - Wp / 2) / Wp
    cd.shift_y = (c.get('cy', Hp / 2) - Hp / 2) / Wp
    cd.clip_start = 0.03
    co = bpy.data.objects.new('cam' + k, cd)
    sc.collection.objects.link(co)
    co.matrix_world = M
    sc.camera = co
    for ob in [o for o in sc.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)
    ld = bpy.data.lights.new('lamp', 'POINT')
    ld.energy = c.get('lamp', 900)
    ld.shadow_soft_size = 0.15
    lo = bpy.data.objects.new('lamp', ld)
    lo.location = mathutils.Vector(c['pos']) + 0.35 * right + 0.25 * up
    sc.collection.objects.link(lo)
    sc.render.resolution_x, sc.render.resolution_y = Wp, Hp
    sc.render.filepath = str(OUT / f'render_{k}.png')
    bpy.ops.render.render(write_still=True)

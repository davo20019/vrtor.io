"""Write a copy of the GLB with the wing raised and its end plates unfolded (as the app poses them at t = 1).
  blender -b --factory-startup --python tools/pose_wing.py -- out/roadster_raw.glb out/roadster.json out/posed.glb [frac]
"""
import bpy, sys, json, math
from mathutils import Quaternion, Vector
a = sys.argv[sys.argv.index('--') + 1:]
glb, info, out = a[:3]
frac = float(a[3]) if len(a) > 3 else 1.0
info = json.load(open(info))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
def bax(v):                          # glTF axis -> Blender axis
    return Vector((v[0], -v[2], v[1]))
w = info['wing']
ease = lambda t: t * t * (3 - 2 * t)
nw = bpy.data.objects[w['node']]
nw.rotation_mode = 'QUATERNION'
nw.rotation_quaternion = Quaternion(bax(w['axis']), math.radians(w['openDeg']) * ease(min(1, frac / 0.6)))
for name, pl in w.get('plates', {}).items():
    o = bpy.data.objects[name]
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Quaternion(bax(pl['axis']), math.radians(pl['openDeg']) * ease(max(0, (frac - 0.6) / 0.4)))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB')

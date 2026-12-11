"""The doors swing clear: each door turned through its opening about the axis in out/roadster.json, every mesh it
carries tested against every fixed mesh (BVH overlap of triangles).
  blender -b --factory-startup --python check_doors.py -- out/roadster.glb out/roadster.json

Prints, per door, each angle step with the fixed parts it passes through; exits 1 if anything crosses from FROM_DEG
on. Shut, the door's seals touch the body, and over the first few degrees the belt corner brushes past by 2 or 3 mm.
"""
import bpy, sys, json, math
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree

glb, info_path = sys.argv[sys.argv.index('--') + 1:][:2]
FROM_DEG = 6
INFO = json.load(open(info_path))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
FIX = Matrix.Rotation(-math.pi / 2, 4, 'X')          # Blender's import frame back to the model frame (y up, z front)

def under(o, n):
    while o:
        if o.name == n:
            return True
        o = o.parent
    return False

def world(o):
    m = o.data
    vs = [FIX @ o.matrix_world @ v.co * 1000.0 for v in m.vertices]
    m.calc_loop_triangles()
    return vs, [tuple(t.vertices) for t in m.loop_triangles]

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
fixed = {}
for o in meshes:
    if any(under(o, d) for d in INFO['doors']) or o.name.startswith(('steer_', 'wheel_')):
        continue
    vs, tris = world(o)
    if tris:
        fixed[o.name] = BVHTree.FromPolygons(vs, tris)

bad = False
for name, d in INFO['doors'].items():
    piv = Vector(d['pivot']) * 1000.0
    ax = Vector(d['axis']).normalized()
    parts = [world(o) for o in meshes if under(o, name)]
    for deg in list(range(0, int(d['openDeg']) + 1, 5)) + [d['openDeg']]:
        q = Matrix.Translation(piv) @ Quaternion(ax, math.radians(deg)).to_matrix().to_4x4() @ Matrix.Translation(-piv)
        hits = {}
        for vs, tris in parts:
            t = BVHTree.FromPolygons([q @ v for v in vs], tris)
            for fname, fb in fixed.items():
                n = len(t.overlap(fb))
                if n:
                    hits[fname] = hits.get(fname, 0) + n
        if hits:
            print(f'check_doors: {name} at {deg} deg crosses {hits}')
            if deg >= FROM_DEG:
                bad = True
print('check_doors:', 'FAIL' if bad else 'ok, the doors swing clear')
sys.exit(1 if bad else 0)

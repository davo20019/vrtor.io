"""Jerusalem (/jerusalem): the body of Jesus carried to the tomb on a bier, wound in a linen sheet and bound (John 19:40).

Run: blender -b -P assets-src/jerusalem/bier.py
Output: apps/jerusalem/public/models/bier.glb (Draco): 'bier' (wood: two carrying poles and the slats lashed under them)
and 'shroud' (the sheet and its bands).

The bier is the people pipeline's (vrtor-people burial__bier, so the bearers' carry poses hold its poles): poles 2.7 m
long, 0.62 m apart, 0.392 m over its base; origin under the middle at its base, the poles along glTF Z, the head toward
+Z. On it a body's form (est. 1.72 m as wrapped, after the period's burials in the Jerusalem tombs: men 1.65 to 1.7 m)
lying on its back, the hands over the pelvis, the feet upright; over it a linen sheet (est. 2.15 x 1.0 m) draped by a
cloth simulation (Blender, cotton) so it falls round head, shoulders, chest, hands, knees and feet and settles on the
slats either side, then bound with four bands (othonia, John 19:40) at the neck, the arms, the knees and the ankles.
Linen colour: unbleached flax, darker where the myrrh and aloes (John 19:39) were laid in it.

Frame while building: x across, y along (the head at -y, which the glTF exporter turns to +Z), z up.
"""
import math, os
import bpy, bmesh
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../apps/jerusalem/public/models/bier.glb')
PH, PS, PL, PR = 0.392, 0.62, 2.7, 0.026     # pole height, spacing, length, radius
BED = PH - PR - 0.012                         # the slats' top, lashed under the poles

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def apply_all(o):
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)


# ---------------------------------------------------------------- the bier
parts = []
for s in (-1, 1):
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=PR, depth=PL, location=(s * PS / 2, 0, PH), rotation=(math.pi / 2, 0, 0))
    parts.append(bpy.context.object)
for k in range(9):
    y = -0.96 + k * 0.24
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, y, BED - 0.011))
    o = bpy.context.object; o.scale = (PS + 0.09, 0.085, 0.022); bpy.ops.object.transform_apply(scale=True)
    parts.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
bier = bpy.context.object; bier.name = 'bier'
bm = bmesh.new(); bm.from_mesh(bier.data)
uv = bm.loops.layers.uv.new('UVMap')
for f in bm.faces:
    n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
    for l in f.loops:
        p = l.vert.co
        l[uv].uv = (p.y * 2, p.z * 2) if ax == 0 else (p.x * 2, p.z * 2) if ax == 1 else (p.y * 2, p.x * 2)
bm.to_mesh(bier.data); bm.free()

# ---------------------------------------------------------------- the body's form
# Metaball ellipsoids: centre (x, y, z over the slats), radii.
B = BED
ELS = [
    ((0, -0.765, 0.095), (0.078, 0.098, 0.088)),   # head
    ((0, -0.645, 0.075), (0.055, 0.06, 0.05)),     # neck
    ((0, -0.44, 0.1), (0.205, 0.17, 0.1)),         # chest and shoulders, the arms at the sides
    ((0, -0.22, 0.095), (0.19, 0.12, 0.092)),      # belly
    ((0, -0.06, 0.13), (0.11, 0.07, 0.045)),       # the hands crossed over the pelvis
    ((0, -0.04, 0.09), (0.18, 0.12, 0.085)),       # hips
    ((0, 0.24, 0.075), (0.15, 0.24, 0.075)),       # thighs together
    ((0, 0.56, 0.06), (0.11, 0.2, 0.058)),         # shins
    ((0, 0.8, 0.1), (0.095, 0.05, 0.1)),           # feet upright
]
mb = bpy.data.metaballs.new('body'); mb.resolution = 0.018; mb.threshold = 0.6
for (cx, cy, cz), (rx, ry, rz) in ELS:
    e = mb.elements.new(); e.type = 'ELLIPSOID'; e.co = (cx, cy, B + cz); e.radius = 1.0
    e.size_x, e.size_y, e.size_z = rx * 1.72, ry * 1.72, rz * 1.72   # (the field's surface lies inside the sizes)
mo = bpy.data.objects.new('bodyball', mb); scene.collection.objects.link(mo)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT'); mo.select_set(True); bpy.context.view_layer.objects.active = mo
bpy.ops.object.convert(target='MESH')
body = bpy.context.object; body.name = 'body'
zmin = min(v.co.z for v in body.data.vertices)
for v in body.data.vertices: v.co.z += B + 0.004 - zmin          # lying on the slats
print('body', [round(min(v.co[i] for v in body.data.vertices), 3) for i in range(3)], [round(max(v.co[i] for v in body.data.vertices), 3) for i in range(3)])
c = body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = 0.012; body.collision.cloth_friction = 5
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, B - 0.1))
bed = bpy.context.object; bed.scale = (PS + 0.09, 2.2, 0.2); bpy.ops.object.transform_apply(scale=True)
bed.modifiers.new('c', 'COLLISION'); bed.collision.thickness_outer = 0.008; bed.collision.cloth_friction = 5

# ---------------------------------------------------------------- the sheet
bpy.ops.mesh.primitive_grid_add(x_subdivisions=44, y_subdivisions=90, size=1, location=(0, -0.0, B + 0.32))
sheet = bpy.context.object; sheet.name = 'shroud'; sheet.scale = (1.0, 2.15, 1); bpy.ops.object.transform_apply(scale=True)
for v in sheet.data.vertices: v.co.z += noise.noise(v.co * 5) * 0.01
cs = sheet.modifiers.new('cloth', 'CLOTH').settings
cs.quality = 10; cs.mass = 0.015; cs.tension_stiffness = 15; cs.compression_stiffness = 15; cs.shear_stiffness = 15
cs.bending_stiffness = 0.5; cs.air_damping = 1
cc = sheet.modifiers['cloth'].collision_settings
cc.distance_min = 0.004; cc.use_self_collision = True; cc.self_distance_min = 0.003; cc.collision_quality = 4
sheet.modifiers['cloth'].point_cache.frame_end = 160
scene.frame_start, scene.frame_end = 1, 160
for f in range(1, 161): scene.frame_set(f)
bpy.context.view_layer.objects.active = sheet; bpy.ops.object.modifier_apply(modifier='cloth')
print('sheet z', min(v.co.z for v in sheet.data.vertices), max(v.co.z for v in sheet.data.vertices))
# Tucked: what fell past the slats' edge is folded in under, as the sheet is wound round the body.
for v in sheet.data.vertices:
    if v.co.z < B + 0.004 and abs(v.co.x) < PS / 2 + 0.05: v.co.z = B + 0.004
m = sheet.modifiers.new('sm', 'SMOOTH'); m.factor = 0.5; m.iterations = 3
m = sheet.modifiers.new('t', 'SOLIDIFY'); m.thickness = 0.003; m.offset = 1
apply_all(sheet)

# The bands: rings round the wrapped form, a hand's breadth wide, just over the sheet, where it is bound.
from mathutils.bvhtree import BVHTree
tree = BVHTree.FromObject(sheet, bpy.context.evaluated_depsgraph_get())
bands = []
for yb, wdt in ((-0.64, 0.05), (-0.12, 0.06), (0.36, 0.06), (0.7, 0.05)):
    ring = bmesh.new(); N, rows = 40, 3
    vs = []
    for r in range(rows):
        y = yb + (r / (rows - 1) - 0.5) * wdt; row = []
        for k in range(N):
            a = math.pi * k / (N - 1)                 # over the top, from one side down to the other
            d = Vector((math.cos(a), 0, math.sin(a)))
            org = Vector((0, y, B + 0.02))
            hit = tree.ray_cast(org + d * 0.6, -d, 0.7)[0]
            p = (hit + d * 0.006) if hit is not None else org + d * 0.05
            p.z = max(p.z, B + 0.006)
            row.append(ring.verts.new(p))
        vs.append(row)
    for r in range(rows - 1):
        for k in range(N - 1): ring.faces.new((vs[r][k], vs[r][k + 1], vs[r + 1][k + 1], vs[r + 1][k]))
    me = bpy.data.meshes.new('band'); ring.to_mesh(me); ring.free()
    o = bpy.data.objects.new('band', me); scene.collection.objects.link(o)
    m = o.modifiers.new('t', 'SOLIDIFY'); m.thickness = 0.004; m.offset = 0
    apply_all(o); bands.append(o)
for o in (body, bed): bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT')
for o in [sheet, *bands]: o.select_set(True)
bpy.context.view_layer.objects.active = sheet; bpy.ops.object.join()
shroud = bpy.context.object; shroud.name = 'shroud'
for p in shroud.data.polygons: p.use_smooth = True
m = shroud.modifiers.new('d', 'DECIMATE'); m.ratio = 0.5; apply_all(shroud)

# Linen colour per vertex: unbleached flax, darker and yellower where the spices lay against it.
bm = bmesh.new(); bm.from_mesh(shroud.data)
cl = bm.loops.layers.color.new('Col')
for f in bm.faces:
    for l in f.loops:
        p = l.vert.co
        s = max(0.0, noise.noise(p * 4 + Vector((2, 9, 4))) - 0.2) * 1.4
        k = 1 + noise.noise(p * 30) * 0.025
        l[cl] = (min(1, k * (1 - 0.16 * s)), min(1, k * (1 - 0.24 * s)), min(1, k * (1 - 0.4 * s)), 1)
bm.to_mesh(shroud.data); bm.free()

for o in (bier, shroud):
    o.data.materials.clear(); o.data.materials.append(bpy.data.materials.new(o.name))
    print(o.name, len(o.data.polygons), 'faces')
bpy.ops.object.select_all(action='DESELECT')
for o in (bier, shroud): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=7, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                          export_normals=True, export_materials='EXPORT', export_animations=False, export_apply=True)
print('wrote', OUT, os.path.getsize(OUT))

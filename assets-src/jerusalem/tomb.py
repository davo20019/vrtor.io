"""Jerusalem (/jerusalem): the tomb's chamber cut from one mass of rock, and the linen cloths lying in it (John 20:5-7).

Run: blender -b -P assets-src/jerusalem/tomb.py
Output: apps/jerusalem/public/models/tomb.glb (Draco), meshes 'chamber', 'sheet', 'strips', 'facecloth'.

The chamber: the hollow a quarryman leaves, not a built room. The cavity (room, arcosolium over the bench, the inner end
of the door) is joined into one solid, remeshed at 2.5 cm so every arris is rounded off as a pick leaves it, smoothed,
then pushed in by up to 3 cm of noise so no face is a true plane. Sizes are golgotha.js TOMB's (Kloner and Zissu's
Second Temple tombs round Jerusalem: chambers 2.5 to 3 m, arcosolium benches 0.6 to 0.7 m deep and about 0.75 m high).
The rock colour varies over it (vertex colours: the meleke's cream with mizzi's grey and pink veins).

The linen: a sheet (est. 2.0 x 0.9 m as it lies, the long linen sheet of Jewish burial, folded over the body) draped by
a cloth simulation over a body-sized form on the bench, then the form taken away so the sheet falls in on itself where it
lay; five narrow bands (othonia, est. 6 cm by 0.7 m) dropped across it fall with it; the face cloth (soudarion, est.
0.5 m square) folded in four and laid apart at the head end. Linen colour: unbleached flax, a little yellowed by the
myrrh and aloes (John 19:39), stained in places.

Frame: x east, y north, z up, origin the middle of the doorway on the tomb's outer face at the chamber floor. Turned 180
degrees about z before export so that the glTF loader's handedness change brings it to the site's (x east, y up, z north).
"""
import math, os, random
import bpy, bmesh
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../apps/jerusalem/public/models/tomb.glb')
random.seed(7)

# golgotha.js TOMB
W, D, H = 2.8, 2.8, 2.0
DW, DH = 0.7, 0.88
BL, BD, BH = 2.2, 0.75, 0.6     # length, depth, height (golgotha.js TOMB.bench)
AH = 0.8
CW = W / 2
AX0, AX1 = -0.6 - 0.15 - BL, -0.6 - 0.15
AM, AW = (AX0 + AX1) / 2, (AX1 - AX0) / 2
BTOP = BH

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def box(name, x0, x1, y0, y1, z0, z1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.scale = (x1 - x0, y1 - y0, z1 - z0); o.name = name
    bpy.ops.object.transform_apply(scale=True)
    return o


def boolean(a, b, op='UNION'):
    m = a.modifiers.new('b', 'BOOLEAN'); m.object = b; m.operation = op; m.solver = 'EXACT'
    bpy.context.view_layer.objects.active = a
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(b)


def apply_all(o):
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)


# ---------------------------------------------------------------- the chamber
e = 0.02   # inside the rock's faces in golgotha.js, so the noise only ever cuts toward the room
cav = box('chamber', -W - 0.6 + e, -0.6 - e, -CW + e, CW - e, 0.006, H - e)
# The arcosolium: a vault over the bench, its arch a half ellipse seen from the room, cut back into the rock.
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1, depth=BD + 0.04, location=(AM, CW + BD / 2 - 0.05, BTOP + 0.03), rotation=(math.pi / 2, 0, 0))
arc = bpy.context.object; arc.scale = (AW, AH - 0.03, 1); bpy.ops.object.transform_apply(scale=True, rotation=True)
cut = box('cut', AM - 2, AM + 2, CW - 1, CW + 2, BTOP + 0.03 - 2, BTOP + 0.03)
boolean(arc, cut, 'DIFFERENCE')
# Its back is not a plane: the cutter's last stroke leaves it a little rounded into the vault.
boolean(cav, arc)
# The inner end of the doorway, so the chamber's skin turns into it.
boolean(cav, box('door', -0.62 - 0.1, 0.1, -DW / 2 + 0.015, DW / 2 - 0.015, 0.006, DH - 0.015))

m = cav.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.025; m.use_smooth_shade = True
m = cav.modifiers.new('s', 'SMOOTH'); m.factor = 0.6; m.iterations = 6
apply_all(cav)
# Uneven planes: the noise of pick work at two scales, always into the room (the normals point into the rock here).
bm = bmesh.new(); bm.from_mesh(cav.data); bm.normal_update()
for v in bm.verts:
    p = v.co
    n1 = noise.noise(p * 2.2) * 0.5 + 0.5            # broad hollows, 45 cm
    n2 = noise.noise(p * 9.0 + Vector((3, 1, 7))) * 0.5 + 0.5   # pick strokes, 11 cm
    v.co = p - v.normal * (0.004 + 0.016 * n1 + 0.008 * n2)
bm.to_mesh(cav.data); bm.free()
m = cav.modifiers.new('d', 'DECIMATE'); m.ratio = 0.16
apply_all(cav)
# Open the doorway: drop what lies in it beyond the chamber's front wall.
bm = bmesh.new(); bm.from_mesh(cav.data)
# (A clean cut on the rock's outer face, so the doorway's jambs and threshold end in a straight edge, not in teeth.)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(-0.004, 0, 0), plane_no=(1, 0, 0), clear_outer=True)
bmesh.ops.reverse_faces(bm, faces=bm.faces[:])          # seen from inside
# UVs: box projection, a metre a metre (the texture's tile is set in mats.js); colours: the rock's own variation.
uv = bm.loops.layers.uv.new('UVMap'); col = bm.loops.layers.color.new('Col')
for f in bm.faces:
    n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
    for l in f.loops:
        p = l.vert.co
        l[uv].uv = (p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y)
        t = noise.noise(p * 1.3) * 0.5 + 0.5
        vein = max(0.0, 1 - abs(noise.noise(p * Vector((0.8, 0.8, 3.0)) + Vector((5, 2, 0)))) * 7)   # mizzi veins
        fine = noise.noise(p * 14) * 0.04
        k = 0.9 + 0.14 * t + fine
        r, g, b = k, k * 0.975, k * 0.93
        r, g, b = r * (1 - 0.1 * vein) + 0.05 * vein, g * (1 - 0.14 * vein), b * (1 - 0.12 * vein)
        if p.z < 0.25: r, g, b = r * 0.9, g * 0.88, b * 0.86        # the floor and the wall's foot, darker with use
        l[col] = (min(r, 1), min(g, 1), min(b, 1), 1)
bm.to_mesh(cav.data); bm.free()
for p in cav.data.polygons: p.use_smooth = True

# ---------------------------------------------------------------- the linen
benchY = CW + BD / 2
bench = box('bench', AX0, AX1, CW - 0.02, CW + BD, BTOP - 0.3, BTOP)
backw = box('backw', AX0, AX1, CW + BD - 0.01, CW + BD + 0.2, BTOP, BTOP + AH)
for o in (bench, backw):
    c = o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = 0.02; o.collision.cloth_friction = 3
# The body as it was laid, wound in the sheet: a long rounded form (est. 1.72 m, 0.42 m across, 0.24 m high).
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(AM + 0.08, benchY - 0.02, BTOP + 0.12))
body = bpy.context.object; body.name = 'body'; body.scale = (0.86, 0.21, 0.12); bpy.ops.object.transform_apply(scale=True)
body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = 0.01; body.collision.cloth_friction = 2
# Taken away: the form flattens onto the bench over 2.5 s, and the cloth comes down with it.
body.keyframe_insert('location', frame=40); body.location.z = BTOP + 0.012; body.keyframe_insert('location', frame=100)
body.scale = (1, 1, 1); body.keyframe_insert('scale', frame=40); body.scale = (0.98, 0.95, 0.04); body.keyframe_insert('scale', frame=100)


def cloth(o, mass=0.015, bend=0.5, self_c=True, air=1):
    c = o.modifiers.new('cloth', 'CLOTH').settings
    # Blender's cotton preset (stiffness 15, bending 0.5, air 1; its 0.3 kg a vertex is for a coarse grid, here the
    # vertices are 2.4 cm apart and the sim blows up at that, so lighter), at higher quality: heavy enough to fall in
    # long soft folds rather than crumple.
    c.quality = 10; c.mass = mass; c.tension_stiffness = 15; c.compression_stiffness = 15; c.shear_stiffness = 15
    c.bending_stiffness = bend; c.air_damping = air
    cs = o.modifiers['cloth'].collision_settings
    cs.distance_min = 0.003; cs.use_self_collision = self_c; cs.self_distance_min = 0.002; cs.collision_quality = 4
    o.modifiers['cloth'].point_cache.frame_end = 220


def grid(name, sx, sy, nx, ny, loc):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=nx, y_subdivisions=ny, size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = (sx, sy, 1); bpy.ops.object.transform_apply(scale=True)
    return o


sheet = grid('sheet', 2.0, 0.9, 84, 40, (AM + 0.08, benchY - 0.03, BTOP + 0.27))
# A little rumpled to start, as hands smoothed it over the body.
for v in sheet.data.vertices: v.co.z += noise.noise(v.co * 6) * 0.012
cloth(sheet)
sheet.modifiers.new('col', 'COLLISION'); sheet.collision.thickness_outer = 0.006
strips = []
for k, (x, a) in enumerate([(-0.72, 0.08), (-0.36, -0.06), (0.02, 0.11), (0.38, -0.04), (0.7, 0.07)]):
    s = grid(f'strip{k}', 0.065, 0.72, 3, 48, (AM + 0.08 + x, benchY - 0.03, BTOP + 0.29 + k * 0.004))
    s.rotation_euler.z = a; bpy.ops.object.transform_apply(rotation=True)
    cloth(s, mass=0.01, bend=0.2, self_c=False, air=3)     # narrow bands: slower, or they pass through the sheet
    strips.append(s)
# Order of evaluation: the sheet (a collider for the strips) first.
scene.frame_start, scene.frame_end = 1, 220
for f in range(1, 221): scene.frame_set(f)
for o in [sheet, *strips]:
    bpy.context.view_layer.objects.active = o
    for mname in [m.name for m in o.modifiers]:
        if mname == 'cloth': bpy.ops.object.modifier_apply(modifier='cloth')
        else: o.modifiers.remove(o.modifiers[mname])
for o in [sheet, *strips]: print(o.name, 'z', min(v.co.z for v in o.data.vertices), max(v.co.z for v in o.data.vertices))
for o in (bench, backw, body): bpy.data.objects.remove(o)
# Thickness to the strips' and the sheet's edges reads as cloth; shaded smooth.
for o in [sheet, *strips]:
    m = o.modifiers.new('sm', 'SMOOTH'); m.factor = 0.5; m.iterations = 4                  # soften the solver's small crumples
    m = o.modifiers.new('t', 'SOLIDIFY'); m.thickness = 0.0025; m.offset = 0
    apply_all(o)
    for p in o.data.polygons: p.use_smooth = True
# The chamber's bench is the arch's floor (BTOP + 0.03) pushed down 0.4 to 2.8 cm by the pick noise, the simulation's a flat
# box at BTOP: lay every point of the cloth on the real surface below it, so none of it is ever under the rock.
from mathutils.bvhtree import BVHTree
tree = BVHTree.FromObject(cav, bpy.context.evaluated_depsgraph_get())
for o in [sheet, *strips]:
    for v in o.data.vertices:
        hit = tree.ray_cast(Vector((v.co.x, v.co.y, BTOP + 0.2)), Vector((0, 0, -1)), 0.5)[0]
        if hit is not None: v.co.z += max(0.0, hit.z + 0.004 - BTOP)
bpy.ops.object.select_all(action='DESELECT')
for s in strips: s.select_set(True)
bpy.context.view_layer.objects.active = strips[0]; bpy.ops.object.join(); strips[0].name = 'strips'
strips = strips[0]

# The face cloth, folded in four (0.25 m square, four layers), the folds rounded, laid by itself at the head end.
bm = bmesh.new()
for k in range(4):
    t = 0.0045
    r = bmesh.ops.create_grid(bm, x_segments=14, y_segments=14, size=0.125 - k * 0.002)
    for v in r['verts']:
        v.co.z = 0.003 + k * t + noise.noise(v.co * 18 + Vector((k, 0, 0))) * 0.0018
        v.co.x += k * 0.003; v.co.y += k * 0.0015
fc = bpy.data.objects.new('facecloth', bpy.data.meshes.new('facecloth')); scene.collection.objects.link(fc)
bm.to_mesh(fc.data); bm.free()
m = fc.modifiers.new('t', 'SOLIDIFY'); m.thickness = 0.0035
m = fc.modifiers.new('b', 'BEVEL'); m.width = 0.003; m.segments = 2
apply_all(fc)
fc.location = (AX1 - 0.22, benchY - 0.06, BTOP); fc.rotation_euler.z = 0.35
bpy.context.view_layer.objects.active = fc; bpy.ops.object.transform_apply(location=True, rotation=True)
for p in fc.data.polygons: p.use_smooth = True

# Linen colour per vertex: unbleached flax, the sheet stained where the spices lay against it.
for o, stain in ((sheet, 1.0), (strips, 0.6), (fc, 0.2)):
    bm = bmesh.new(); bm.from_mesh(o.data)
    cl = bm.loops.layers.color.new('Col')
    for f in bm.faces:
        for l in f.loops:
            p = l.vert.co
            s = max(0.0, noise.noise(p * 5 + Vector((2, 9, 4))) - 0.25) * 1.6 * stain
            k = 1 + noise.noise(p * 30) * 0.025
            l[cl] = (min(1, k * (1 - 0.18 * s)), min(1, k * (1 - 0.26 * s)), min(1, k * (1 - 0.42 * s)), 1)
    bm.to_mesh(o.data); bm.free()

# Plain materials (replaced at load); 180 degrees about z for the loader's handedness change.
for o in (cav, sheet, strips, fc):
    o.data.materials.append(bpy.data.materials.new(o.name))
    o.rotation_euler.z = math.pi
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(rotation=True)
    print(o.name, len(o.data.polygons), 'faces')

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action='DESELECT')
for o in (cav, sheet, strips, fc): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=7, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                          export_normals=True, export_materials='EXPORT', export_animations=False, export_apply=True)
print('wrote', OUT, os.path.getsize(OUT))

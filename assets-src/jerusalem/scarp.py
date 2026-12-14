"""Jerusalem (/jerusalem): the outside of the garden tomb, the old quarry's west face it is cut into (John 19:41).

Run: blender -b -P assets-src/jerusalem/scarp.py
Output: apps/jerusalem/public/models/scarp.glb (Draco): 'scarp' (two materials: 'weathered' for the old quarry face
and its top, 'dressed' for what the tomb's cutters left: the forecourt, the door's surround, the channel and the steps),
and 'stone', the rolling stone.

The face is the quarry's (Corbo; Gibson and Taylor: the Holy Sepulchre stands in a disused meleke quarry, its west face
about 4 to 5 m high where the tomb is): bedded limestone, the softer beds weathered back into shallow grooves, open
joints, karst pitting, the top edge rounded by weather and soil in its hollows, grey where rain runs off it. Benches stand
in it where blocks were taken out. The tomb's front is cut back into it as a sunken forecourt (Kloner and Zissu: the
rolling-stone tombs round Jerusalem, the Tomb of Herod's family, the Tomb of the Kings), its walls dressed flat but
not smooth, steps down into it from the garden; the low door (golgotha.js TOMB, 0.7 x 0.88 m) in a dressed surround; in
front of the door the channel the stone runs in (0.5 m wide, 0.12 m deep) with a kerb on its outer side, running into
a slot in the forecourt's south wall where the stone stands rolled back. The stone a disc 1.4 m across, 0.28 m thick.

Sizes of the quarry face and its benches are estimates; the ground round it is the site's (tomb_ground.json, sampled
from the DEM the scene draws, metres over the forecourt floor).

Frame: tomb.py's (x east, y north, z up, origin the middle of the doorway on the tomb's outer face at the chamber floor),
turned 180 degrees about z before export for the glTF loader's handedness change.
"""
import json, math, os, random
import bpy, bmesh
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../apps/jerusalem/public/models/scarp.glb')
random.seed(11)
G = json.load(open(os.path.join(HERE, 'tomb_ground.json')))

# golgotha.js TOMB and its forecourt
W, H = 2.8, 2.0
DW, DH = 0.7, 0.88
BL, BD, BH, AH = 2.2, 0.75, 0.6, 0.8
CW = W / 2
AX0, AX1 = -0.6 - 0.15 - BL, -0.6 - 0.15
FX, FZ = 3.4, 1.75            # the forecourt: 3.4 m from the door to the face, 3.5 m wide
RT = 4.2                      # the face's top over the forecourt floor at the tomb
STONE = (0.25, -(DW / 2 + 0.7 + 0.02), -0.12 + 0.7, 0.7, 0.28)   # x, y, z of its middle, radius, thickness


def ground(x, y):
    """The site's ground over the forecourt floor (bilinear in the 1 m table)."""
    u = min(max((x - G['x0']) / G['step'], 0), len(G['g'][0]) - 1.001)
    v = min(max((y - G['y0']) / G['step'], 0), len(G['g']) - 1.001)
    i, j = int(u), int(v); fu, fv = u - i, v - j
    g = G['g']
    return (g[j][i] * (1 - fu) + g[j][i + 1] * fu) * (1 - fv) + (g[j + 1][i] * (1 - fu) + g[j + 1][i + 1] * fu) * fv


def fbm(p, octaves=4):
    s, a, f = 0.0, 0.5, 1.0
    for k in range(octaves):
        s += a * noise.noise(p * f + Vector((k * 7.1, k * 3.3, k * 1.7))); a *= 0.5; f *= 2.03
    return s


def smooth(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


Y1, YE = 12.5, 3.2            # the face runs straight to |y| = 12.5, then turns back west at 3.2 m a metre


def face_x(y):
    """Where the face stands, east of the door: straight by the forecourt, wandering a little away from it."""
    a = abs(y)
    w = 0.9 * fbm(Vector((y * 0.09, 0.3, 0.7)), 3) * smooth(3.0, 6.5, a)
    # Two bays where blocks were taken out deeper (est.), the face stepping back a metre and more.
    for yc, dep, half in ((7.6, 1.6, 1.7), (-8.8, 1.2, 1.4)):
        w -= dep * smooth(half + 0.5, half - 0.3, abs(y - yc))
    return FX + w - max(0.0, a - Y1) * YE


def top_z(x, y):
    a, g = abs(y), ground(x, y)
    t = RT + 0.3 * fbm(Vector((x * 0.13, y * 0.13, 0.5)), 3) + 0.7 * fbm(Vector((0.2, y * 0.06, 1.9)), 2) * smooth(3.0, 7.0, a)
    t -= 0.14 * smooth(-0.6, 0.0, x - face_x(y))                           # the edge rounded off
    t = t + (g + 0.35 - t) * smooth(-7.0, -17.0, x)                        # down to the ground behind
    t = t + (g + 0.3 - t) * smooth(Y1 - 1.0, Y1 + 4.5, a)                  # and at the ends
    return max(t, g + 0.25)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- the rock as a sheared height field
# Columns behind the face are spread from the back edge to the face line, so the face is one exact column and its line
# is smooth in plan; then the benches (est. 1.1 m deep, 1.35 m each) and the ground in front.
YS = [-19.5 + 0.2 * k for k in range(196)]
U_BACK = [k / 70 for k in range(71)]              # 0 = back edge (x = -19), 1 = the face's top edge
cols = []
for u in U_BACK: cols.append(('back', u))
for off, kind in [(0.02, 'b1'), (1.1, 'b1e'), (1.12, 'b2'), (2.2, 'b2e'), (2.22, 'g'), (3.0, 'g'), (4.5, 'g')]: cols.append((kind, off))

bm = bmesh.new()
rows = []
for y in YS:
    xf, a = face_x(y), abs(y)
    benches = 2.4 < a < Y1 + 1.0
    fade = 1 - smooth(Y1 - 1.0, Y1 + 1.0, a)
    row = []
    for kind, v in cols:
        if kind == 'back':
            x = -19.0 + (xf - 0.001 + 19.0) * v; z = top_z(x, y)
        else:
            x = xf + v; g = ground(x, y)
            if benches and kind in ('b1', 'b1e'):
                z = max(g + 0.2, RT - 1.35 + 0.15 * fbm(Vector((y * 0.3, 1.1, 0.2)), 2)) * fade + (g - 0.4) * (1 - fade)
            elif benches and kind in ('b2', 'b2e'):
                z = max(g + 0.15, RT - 2.7 + 0.12 * fbm(Vector((y * 0.3, 2.1, 0.2)), 2)) * fade + (g - 0.4) * (1 - fade)
            else:
                z = g - 0.4
        row.append(bm.verts.new((x, y, z)))
    rows.append(row)
for j in range(len(rows) - 1):
    for i in range(len(cols) - 1):
        bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
# Close it: the boundary pulled down to z = -3 and a bottom.
edges = [e for e in bm.edges if e.is_boundary]
ext = bmesh.ops.extrude_edge_only(bm, edges=edges)
for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z = -3.0
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
me = bpy.data.meshes.new('scarp'); bm.to_mesh(me); bm.free()
rock = bpy.data.objects.new('scarp', me); scene.collection.objects.link(rock)
bpy.context.view_layer.objects.active = rock


def box(name, x0, x1, y0, y1, z0, z1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.scale = (x1 - x0, y1 - y0, z1 - z0); o.name = name
    bpy.ops.object.transform_apply(scale=True)
    return o


def boolean(a, b, op):
    m = a.modifiers.new('b', 'BOOLEAN'); m.object = b; m.operation = op; m.solver = 'EXACT'
    bpy.context.view_layer.objects.active = a
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(b)


# Voxel remesh first (the height field's long faces), then the cuts, so the cut edges stay crisp enough to read as cut.
m = rock.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.08
bpy.ops.object.modifier_apply(modifier='r')

gm = ground(3.7, 0.0) - 0.02            # the garden at the forecourt's mouth
s1 = gm / 2
# The forecourt, open to the sky, and the platform at its mouth (the steps are added back below).
boolean(rock, box('fc', 0.0, FX + 1.6, -FZ, FZ, 0.0, 9.0), 'DIFFERENCE')
boolean(rock, box('mouth', FX - 0.05, FX + 1.6, -2.4, 2.4, gm, 9.0), 'DIFFERENCE')
boolean(rock, box('st1', 2.75, FX + 0.6, -2.4, 2.4, -3.0, s1), 'UNION')
boolean(rock, box('st2', 3.15, FX + 0.6, -2.4, 2.4, -3.0, gm), 'UNION')
# The channel, into the slot in the south wall where the stone stands rolled back; the kerb on its outer side.
boolean(rock, box('ch', 0.0, 0.5, -2.0, FZ + 0.01, -0.12, 0.02), 'DIFFERENCE')
boolean(rock, box('slot', -0.04, 0.52, -1.95, -FZ + 0.01, -0.12, 1.52), 'DIFFERENCE')
boolean(rock, box('kerb', 0.5, 0.72, -FZ - 0.01, -DW / 2 - 0.25, -0.13, 0.42), 'UNION')
# The door, and the chamber behind it (a little larger than tomb.glb's, whose skin is drawn inside it).
boolean(rock, box('door', -0.65, 0.05, -DW / 2, DW / 2, 0.0, DH), 'DIFFERENCE')
boolean(rock, box('room', -W - 0.6 - 0.12, -0.6, -CW - 0.1, CW + 0.1, 0.0, H + 0.1), 'DIFFERENCE')
boolean(rock, box('arc', AX0 - 0.06, AX1 + 0.06, CW, CW + BD + 0.12, BH - 0.01, BH + AH + 0.12), 'DIFFERENCE')

# Dense enough to carry the weathering: subdivide long faces.
bpy.context.view_layer.objects.active = rock
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.quads_convert_to_tris()
bpy.ops.object.mode_set(mode='OBJECT')
m = rock.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.045; m.use_smooth_shade = True
bpy.ops.object.modifier_apply(modifier='r')


def dressed(p):
    """1 where the tomb's cutters dressed the rock (forecourt, door surround, channel, slot, kerb, steps)."""
    x, y, z = p
    inside = -0.15 < x < FX + 0.7 and abs(y) < 2.5 and z < RT + 0.2
    return 1.0 if inside else 0.0


def surround(p):
    """The door's surround: dressed flat (the stone seals against it)."""
    x, y, z = p
    return 1.0 if (-0.7 < x < 0.12 and abs(y) < 1.15 and z < 1.55) else 0.0


JOINTS = [-11.2, -8.3, -5.1, -3.0, 3.3, 6.6, 9.4, 11.9]
bm = bmesh.new(); bm.from_mesh(rock.data); bm.normal_update()
for v in bm.verts:
    p, n = v.co.copy(), v.normal
    if dressed(p):
        if surround(p) and n.x > 0.6: d = 0.0
        else: d = 0.006 + 0.012 * (noise.noise(p * 3.0) * 0.5 + 0.5) + 0.006 * (noise.noise(p * 9.0) * 0.5 + 0.5)
    else:
        broad = 0.22 * (fbm(p * 0.35, 3) * 0.5 + 0.5)
        L = p.z + 0.3 * noise.noise(Vector((p.x * 0.08, p.y * 0.08, 0.0)))
        f = (L / 0.62) % 1.0
        bed = 0.09 * smooth(0.78, 0.97, f) * (1 - smooth(0.97, 1.0, f)) * max(0.0, 1 - abs(n.z) * 1.4)
        pits = 0.035 * max(0.0, noise.noise(p * 3.2 + Vector((4, 4, 4)))) ** 1.5
        fine = 0.018 * (noise.noise(p * 6.5) * 0.5 + 0.5)
        joint = 0.0
        if n.x > 0.3:
            for yj in JOINTS: joint += 0.16 * math.exp(-((p.y - yj + 0.15 * noise.noise(p * 0.7)) / 0.07) ** 2)
        topf = smooth(0.5, 0.9, n.z)
        d = broad * (1 - 0.5 * topf) + (bed + pits + joint) * (1 - topf) + fine
    v.co = p - n * d
bm.to_mesh(rock.data); bm.free()

# Out of sight: what lies more than 0.3 m under the ground, and the bottom.
bm = bmesh.new(); bm.from_mesh(rock.data)
dead = [f for f in bm.faces if all(v.co.z < ground(v.co.x, v.co.y) - 0.3 for v in f.verts) and not (-W - 1.0 < f.calc_center_median().x < FX + 1 and abs(f.calc_center_median().y) < 2.6)]
bmesh.ops.delete(bm, geom=dead, context='FACES')
bm.to_mesh(rock.data); bm.free()
print('remeshed', len(rock.data.polygons))
m = rock.modifiers.new('d', 'DECIMATE'); m.ratio = 0.05
bpy.context.view_layer.objects.active = rock; bpy.ops.object.modifier_apply(modifier='d')
print('decimated', len(rock.data.polygons))

# ---------------------------------------------------------------- materials, UVs, colours
rock.data.materials.append(bpy.data.materials.new('weathered'))
rock.data.materials.append(bpy.data.materials.new('dressed'))
bm = bmesh.new(); bm.from_mesh(rock.data)
uv = bm.loops.layers.uv.new('UVMap'); col = bm.loops.layers.color.new('Col')
for f in bm.faces:
    c = f.calc_center_median(); f.material_index = 1 if dressed(c) else 0
    nn = f.normal; ax = max(range(3), key=lambda i: abs(nn[i]))
    for l in f.loops:
        p = l.vert.co
        l[uv].uv = (p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y)
        t = fbm(p * 0.9, 2) * 0.5 + 0.5
        if f.material_index:
            # Cut some three hundred years before, by Herod's time: cream gone a little grey, dirtier low down.
            k = 0.9 + 0.12 * t
            r, g, b = k, k * 0.965, k * 0.9
            low = smooth(0.5, 0.0, p.z - max(0.0, ground(p.x, p.y) - 0.6) if p.x > FX else p.z)
            r, g, b = r * (1 - 0.12 * low), g * (1 - 0.14 * low), b * (1 - 0.16 * low)
        else:
            # Weathered meleke: grey where it faces the weather, rain streaks down the face from the top edge,
            # lichen in dark and rusty patches, soil caught in the hollows of the top.
            k = 0.74 + 0.16 * t
            r, g, b = k, k * 0.975, k * 0.94
            up = nn.z
            streak = max(0.0, noise.noise(Vector((p.y * 4.5 + p.x * 4.5, p.z * 0.25, 3.0))) - 0.1) * smooth(0.3, -0.5, up) * (0.6 + 0.4 * smooth(RT - 2.5, RT, p.z))
            r, g, b = r * (1 - 0.32 * streak), g * (1 - 0.32 * streak), b * (1 - 0.3 * streak)
            lich = max(0.0, noise.noise(p * 1.7 + Vector((9, 1, 5))) - 0.35) * 2.2
            r, g, b = r * (1 - 0.35 * lich), g * (1 - 0.38 * lich), b * (1 - 0.42 * lich)
            rust = max(0.0, noise.noise(p * 2.3 + Vector((2, 8, 1))) - 0.5) * 2
            r, g, b = r * (1 + 0.12 * rust), g * (1 - 0.02 * rust), b * (1 - 0.15 * rust)
            soil = smooth(0.55, 0.85, up) * smooth(0.45, 0.62, fbm(p * 0.5, 2) * 0.5 + 0.5)
            r, g, b = r * (1 - soil) + 0.5 * soil, g * (1 - soil) + 0.42 * soil, b * (1 - soil) + 0.33 * soil
            base = smooth(0.6, 0.0, p.z - ground(p.x, p.y))       # splashed with earth at the foot
            r, g, b = r * (1 - 0.25 * base), g * (1 - 0.3 * base), b * (1 - 0.34 * base)
        l[col] = (min(r, 1), min(g, 1), min(b, 1), 1)
bm.to_mesh(rock.data); bm.free()
for p in rock.data.polygons: p.use_smooth = True

# ---------------------------------------------------------------- the rolling stone
sx, sy, sz, sr, st = STONE
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=sr, depth=st, location=(sx, sy, sz), rotation=(0, math.pi / 2, 0))
stone = bpy.context.object; stone.name = 'stone'
bpy.ops.object.transform_apply(rotation=True, location=False)
m = stone.modifiers.new('bv', 'BEVEL'); m.width = 0.035; m.segments = 3
m = stone.modifiers.new('sub', 'SUBSURF'); m.levels = 2; m.subdivision_type = 'SIMPLE'
bpy.context.view_layer.objects.active = stone
for mn in ('bv', 'sub'): bpy.ops.object.modifier_apply(modifier=mn)
bm = bmesh.new(); bm.from_mesh(stone.data); bm.normal_update()
for v in bm.verts:
    q = v.co + Vector((sx, sy, sz))
    v.co = v.co - v.normal * (0.004 + 0.01 * (noise.noise(q * 3.5) * 0.5 + 0.5) + 0.004 * (noise.noise(q * 11) * 0.5 + 0.5))
bm.to_mesh(stone.data); bm.free()
m = stone.modifiers.new('d', 'DECIMATE'); m.ratio = 0.35; bpy.ops.object.modifier_apply(modifier='d')
stone.data.materials.append(bpy.data.materials['dressed'])
bm = bmesh.new(); bm.from_mesh(stone.data)
uv = bm.loops.layers.uv.new('UVMap'); col = bm.loops.layers.color.new('Col')
for f in bm.faces:
    nn = f.normal; ax = max(range(3), key=lambda i: abs(nn[i]))
    for l in f.loops:
        p = l.vert.co + Vector((sx, sy, sz))
        l[uv].uv = (p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y)
        k = 0.86 + 0.1 * (fbm(p * 1.5, 2) * 0.5 + 0.5)
        low = smooth(0.35, -0.1, p.z)
        l[col] = (k * (1 - 0.15 * low), k * 0.965 * (1 - 0.17 * low), k * 0.9 * (1 - 0.2 * low), 1)
bm.to_mesh(stone.data); bm.free()
for p in stone.data.polygons: p.use_smooth = True
stone.location = (sx, sy, sz)
bpy.ops.object.select_all(action='DESELECT'); stone.select_set(True); bpy.context.view_layer.objects.active = stone
bpy.ops.object.transform_apply(location=True)

for o in (rock, stone):
    o.rotation_euler.z = math.pi
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(rotation=True)
    print(o.name, len(o.data.polygons), 'faces')
bpy.ops.object.select_all(action='DESELECT')
for o in (rock, stone): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=7, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                          export_normals=True, export_materials='EXPORT', export_animations=False, export_apply=True)
print('wrote', OUT, os.path.getsize(OUT))

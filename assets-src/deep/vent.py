"""Our own black smoker, for want of a free scan of one: shaped after the chimneys of the East Pacific Rise (spec.md).
  blender -b -P vent.py -- <out folder> [--quick]
Writes what bake.py writes for a scan (vent.npz, vent_color.png, vent_normal.png, vent_ao.png), and vent_life.npz:
where the tubeworms stand and where the smoke comes out."""
import bpy, bmesh, sys, time
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
out = a[0]; QUICK = '--quick' in a
t0 = time.time()
def say(*x): print('VENT', round(time.time() - t0), *x, flush=True)
rng = np.random.default_rng(11)

# ---- noise
def h3(i, j, k, s=0):
    n = (i.astype(np.int64) * 374761393 + j.astype(np.int64) * 668265263 + k.astype(np.int64) * 2147483647 + s * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 16)) * 2246822519) & 0xffffffff
    return ((n ^ (n >> 13)) & 0xffffff) / 0xffffff
def vnoise(p, s=0):
    f = np.floor(p); u = p - f; u = u * u * (3 - 2 * u); i = f.astype(np.int64); o = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                o = o + w * h3(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, s)
    return o
def fbm(p, n=4, s=0):
    o = 0; a = 0.5; t = 0
    for k in range(n): o = o + a * vnoise(p * 2 ** k + 17.3 * k, s + k); t += a; a *= 0.5
    return o / t
def worley(p, s=0):
    """Nearest and second nearest scattered point, and the nearest one's number."""
    f = np.floor(p).astype(np.int64); d1 = np.full(len(p), 9.0); d2 = d1.copy(); who = np.zeros(len(p))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = f + [dx, dy, dz]
                q = np.stack([h3(c[:, 0], c[:, 1], c[:, 2], s + k) for k in (1, 2, 3)], -1) * 0.9 + 0.05
                d = np.linalg.norm(c + q - p, axis=1)
                nearer = d < d1
                d2 = np.where(nearer, d1, np.minimum(d2, d)); who = np.where(nearer, h3(c[:, 0], c[:, 1], c[:, 2], s + 9), who); d1 = np.minimum(d1, d)
    return d1, d2, who
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

bpy.ops.wm.read_factory_settings(use_empty=True)
def mesh_of(name, P, F):
    me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], F.tolist()); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def coords(o):
    n = len(o.data.vertices); v = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', v); return v.reshape(-1, 3).astype(float)
def normals(o):
    n = len(o.data.vertices); v = np.empty(n * 3, np.float32); o.data.vertex_normals.foreach_get('vector', v); return v.reshape(-1, 3).astype(float)

# ---- the chimney: leaning spires on a mound of their own fallen pieces
#          x      y     height radius  (m)
SPIRES = [(0.0, 0.0, 5.3, 0.62), (0.52, 0.22, 4.2, 0.46), (-0.55, 0.15, 3.3, 0.50), (0.25, -0.55, 2.35, 0.38), (-0.42, -0.50, 1.7, 0.34),
          (0.95, -0.25, 1.55, 0.32), (-1.05, 0.45, 1.95, 0.36), (0.55, 0.85, 1.6, 0.34), (-1.25, -0.45, 0.95, 0.24), (1.45, 0.25, 0.8, 0.22),
          (0.15, -1.15, 0.85, 0.22), (1.15, -0.95, 0.55, 0.17), (-0.75, -1.2, 0.5, 0.16), (-0.2, 1.1, 1.1, 0.28)]
tips = []
for k, (x, y, h, r) in enumerate(SPIRES):
    n, seg = 60, 28; V = []
    lean = rng.normal(size=2) * 0.05
    for i in range(n + 1):
        t = i / n
        c = np.array([x, y]) + lean * t * h + 0.10 * np.array([np.sin(t * 5 + k * 2), np.cos(t * 4 + k)]) * t
        bump = vnoise(np.array([[t * h * 2.2, k * 9.1, 0.5]]))[0] - 0.5 + 0.6 * (vnoise(np.array([[t * h * 6.0, k * 3.7, 7.5]]))[0] - 0.5)
        rad = r * (0.16 + 0.84 * (1 - t) ** 0.85) * (1 + 0.55 * bump) + 0.02
        if t > 0.94: rad *= np.sqrt(max(0.02, 1 - ((t - 0.94) / 0.06) ** 2)) * 0.75 + 0.25
        ph = np.linspace(0, 2 * np.pi, seg, endpoint=False)
        lump = 1 + 0.30 * (vnoise(np.c_[np.cos(ph) * 1.6 + k * 5, np.sin(ph) * 1.6, np.full(seg, t * h * 1.1)]) - 0.5)
        V += np.c_[c[0] + np.cos(ph) * rad * lump, c[1] + np.sin(ph) * rad * lump, np.full(seg, -0.3 + t * (h + 0.3))].tolist()
    tips.append([c[0], c[1], h])
    F = [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(n) for j in range(seg)]
    F += [[j for j in range(seg)][::-1], [n * seg + j for j in range(seg)]]
    me = bpy.data.meshes.new('s'); me.from_pydata(V, [], F); o = bpy.data.objects.new('s', me); bpy.context.collection.objects.link(o)
# ledges: flat lips where hot water pooled underneath
for k in range(5):
    sx, sy, sh, sr = SPIRES[k % 4]; z = sh * rng.uniform(0.2, 0.7); ang = rng.uniform(0, 6.28)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(sx + np.cos(ang) * sr * 0.7, sy + np.sin(ang) * sr * 0.7, z)); o = bpy.context.object; o.scale = (sr * rng.uniform(0.45, 0.6), sr * rng.uniform(0.4, 0.55), 0.12)
# the mound
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0, 0, -0.25)); bpy.context.object.scale = (1.75, 1.55, 1.05)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join()
ch = bpy.context.view_layer.objects.active
m = ch.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.023 if not QUICK else 0.045; bpy.ops.object.modifier_apply(modifier='r')
sd = ch.modifiers.new('s', 'SUBSURF'); sd.levels = 1; bpy.ops.object.modifier_apply(modifier='s')
P = coords(ch); N = normals(ch); say('chimney', len(P))
q = P * [1, 1, 0.75] + (fbm(P * 2.1, 3)[:, None] - 0.5) * 0.35
d1, d2, who = worley(q * 6.0, 3); e1, e2, _ = worley(q * 17, 5); g1, g2, _ = worley(P * 46, 8)
streak = fbm(P * [11, 11, 2.2], 4, 4)
f1, f2, _ = worley(P * 27 + fbm(P * 9, 2, 13)[:, None], 12)
disp = 0.17 * (fbm(P * 1.9, 4) - 0.5) + 0.045 * (0.55 - d1) * (0.3 + who) + 0.030 * (0.5 - e1) + 0.022 * (0.5 - f1) + 0.012 * (0.5 - g1) + 0.06 * (streak - 0.5) + 0.035 * (fbm(P * [26, 26, 8], 3, 6) - 0.5) + 0.012 * (fbm(P * 60, 2) - 0.5)
P2 = P + N * disp[:, None]
ch.data.vertices.foreach_set('co', P2.astype(np.float32).ravel()); ch.data.update()
hgt = P[:, 2]
crev = (0.5 + 0.5 * sm(0.0, 0.2, d2 - d1)) * sm(-0.05, 0.22, 0.62 - e1 * 0.5 - f1 * 0.5 + 0.1)
# ---- its colours (linear)
sul = np.array([0.026, 0.023, 0.021]); rust = np.array([0.115, 0.045, 0.014]); ochre = np.array([0.17, 0.092, 0.032]); pale = np.array([0.34, 0.33, 0.30]); black = np.array([0.010, 0.010, 0.011])
def paint(base, c, k): return base * (1 - k[:, None]) + c * k[:, None]
n1, n2, n3 = fbm(P * 1.3, 5, 21), fbm(P * 3.7, 5, 31), fbm(P * [9, 9, 3], 4, 41)
C = np.repeat(sul[None], len(P), 0) * (0.65 + 0.7 * n3)[:, None]
C = paint(C, rust, sm(0.50, 0.66, n1 * 0.6 + n2 * 0.4) * 0.75)
C = paint(C, ochre, sm(0.55, 0.72, n2) * sm(0.0, 0.6, N[:, 2] + 0.2) * 0.55)
top = np.zeros(len(P)); hole = np.zeros(len(P))
for k in range(6):
    d = np.linalg.norm(P - np.array(tips[k]), axis=1); top = np.maximum(top, np.exp(-(d / 0.75) ** 2)); hole = np.maximum(hole, np.exp(-(d / 0.15) ** 2))
C = paint(C, pale, np.clip(top * 1.3 * sm(0.36, 0.60, n3 * 0.6 + n2 * 0.4), 0, 0.9))
mat = sm(0.56, 0.68, fbm(P * 2.6, 5, 77)) * sm(2.4, 0.9, hgt) * sm(0.35, 0.7, fbm(P * 24, 3, 5))
C = paint(C, pale * 1.1, mat * 0.7)
C = paint(C, black, hole)
C *= (0.3 + 0.7 * crev)[:, None] * (0.45 + 1.1 * fbm(P * 40, 3, 51) ** 1.3)[:, None] * (0.7 + 0.6 * vnoise(P * 95, 52))[:, None]
CH_C = C

# ---- the floor: lobes of young black lava, a little silt in the hollows, rust and broken chimney near the foot
g = 0.026 if not QUICK else 0.05; S = 7.2; n = int(2 * S / g)
gx, gy = np.meshgrid(np.linspace(-S, S, n), np.linspace(-S, S, n)); X = np.c_[gx.ravel(), gy.ravel(), np.zeros(n * n)]
R = np.hypot(X[:, 0], X[:, 1])
w = X + np.c_[fbm(X * 0.8, 3, 61) - 0.5, fbm(X * 0.8, 3, 62) - 0.5, np.zeros(len(X))] * 1.1
l1, l2, lw = worley(w * [1.05, 0.75, 1] + [0, 0, 0.5], 71); s1, s2, sw = worley(w * [2.9, 2.2, 1] + [0, 0, 0.5], 72)
b1, b2, bw = worley(X * 6.2 + [0, 0, 0.5], 73); r1, r2, rw = worley(X * 13 + [0, 0, 0.5], 74)
lobe = np.sqrt(np.clip(1 - (l1 / 0.95) ** 2, 0, 1)); pil = np.sqrt(np.clip(1 - (s1 / 0.9) ** 2, 0, 1))
rub = sm(3.1, 1.5, R + 1.2 * (fbm(X * 1.1, 3, 5) - 0.5)); scatter = sm(0.55, 0.75, fbm(X * 0.7, 3, 81))
rocks = np.sqrt(np.clip(1 - (b1 / 0.55) ** 2, 0, 1)) * (0.3 + bw) + 0.5 * np.sqrt(np.clip(1 - (r1 / 0.6) ** 2, 0, 1)) * rw
Z = 0.9 * (fbm(X * 0.28, 3, 91) - 0.5) + 0.26 * lobe + 0.085 * pil + 0.06 * rocks * np.maximum(rub, scatter * 0.6) + 0.006 * (fbm(X * 38, 2, 14) - 0.5) + 0.42 * np.exp(-(R / 2.3) ** 2)
Z += 0.016 * (fbm(w * [9, 2.0, 1], 3, 15) - 0.5) * pil          # ropes
Z -= np.median(Z[R < 4])
X[:, 2] = Z
idx = np.arange(n * n).reshape(n, n)
F = np.c_[idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()]
fl = mesh_of('floor', X, F); FN = normals(fl)
deep = (0.6 * lobe + 0.4 * pil)
silt = sm(0.62, 0.25, deep + 0.35 * (fbm(X * 2.5, 4, 16) - 0.5)) * sm(0.7, 0.95, FN[:, 2])
C = np.repeat(np.array([[0.022, 0.022, 0.024]]), n * n, 0) * (0.6 + 0.9 * fbm(X * 7, 4, 17))[:, None]
C = paint(C, np.array([0.105, 0.092, 0.070]), silt * 0.75 + 0.10 * sm(0.4, 0.7, fbm(X * 15, 3, 18)))
C = paint(C, rust * 0.8, sm(3.6, 1.0, R) * sm(0.40, 0.62, fbm(X * 1.7, 5, 19)) * 0.75)
C = paint(C, sul, rub * (bw > 0.4) * 0.6)
C = paint(C, pale, sm(3.3, 1.2, R) * sm(0.60, 0.70, fbm(X * 2.2, 5, 20)) * sm(0.35, 0.65, fbm(X * 26, 3, 23)) * 0.6)
C *= (0.8 + 0.4 * fbm(X * 45, 2, 24))[:, None]
FL_C = C
def colour(o, C):
    at = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[np.clip(C, 0, 1), np.ones(len(C))].astype(np.float32).ravel())
colour(ch, CH_C); colour(fl, FL_C)
# drop the buried part of the chimney
bm = bmesh.new(); bm.from_mesh(ch.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.25], context='VERTS'); bm.to_mesh(ch.data); bm.free()

# ---- where things live
from mathutils import Vector
from mathutils.bvhtree import BVHTree
dg = bpy.context.evaluated_depsgraph_get()
bc, bf = BVHTree.FromObject(ch, dg), BVHTree.FromObject(fl, dg)
def ground(x, y):
    h = [t.ray_cast(Vector((x, y, 3.0 if t is bf else 1.3)), Vector((0, 0, -1))) for t in (bc, bf)]
    h = [q for q in h if q[0] is not None]
    return max(h, key=lambda q: q[0].z) if h else None
worms = []
clumps = [(1.25, -1.2, 0.34, 85), (0.95, -1.75, 0.22, 40), (-0.35, -1.75, 0.30, 70), (-0.75, -1.45, 0.2, 34), (1.95, -0.2, 0.28, 48), (-1.6, -0.9, 0.34, 70), (-2.0, -0.35, 0.2, 26), (0.5, -2.3, 0.14, 16), (2.6, -1.6, 0.15, 14)]
for cx, cy, sp, num in clumps:
    for _ in range(num):
        ang = rng.uniform(0, 6.283); rr = sp * np.sqrt(rng.uniform(0, 1)); x, y = cx + np.cos(ang) * rr, cy + np.sin(ang) * rr
        q = ground(x, y)
        if q is None or q[0].z > 1.25: continue
        outw = np.array([np.cos(ang), np.sin(ang), 0]) * (0.05 + 0.5 * (rr / sp) ** 2) + np.array(q[1]) * 0.15 + [0, 0, 1.0] + rng.normal(size=3) * 0.11
        outw /= np.linalg.norm(outw)
        L = (1.0 - 0.6 * (rr / sp) ** 2) * rng.uniform(0.55, 1.15) * (1.0 if sp > 0.25 else 0.7)
        worms.append([*q[0], *outw, L, rng.uniform()])
smoke = [tips[0], tips[1], tips[2], tips[4]]
np.savez(f'{out}/vent_life.npz', worms=np.array(worms), smoke=np.array(smoke))
say('worms', len(worms))

# ---- and from here as for a scan: a lighter copy, with the detail baked into pictures
bpy.ops.object.select_all(action='DESELECT'); ch.select_set(True); fl.select_set(True); bpy.context.view_layer.objects.active = ch; bpy.ops.object.join()
high = bpy.context.view_layer.objects.active; say('high', len(high.data.polygons))
low = high.copy(); low.data = high.data.copy(); bpy.context.collection.objects.link(low)
bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); bpy.context.view_layer.objects.active = low
m = low.modifiers.new('d', 'DECIMATE'); tris = 40000 if QUICK else 190000
nt = sum(len(p.vertices) - 2 for p in low.data.polygons); m.ratio = tris / nt; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
say('low', len(low.data.polygons))
low.data.uv_layers.new(name='uv')
keep = np.empty(len(low.data.vertices) * 3, np.float32); low.data.vertices.foreach_get('co', keep)
s = low.modifiers.new('s', 'SMOOTH'); s.factor = 0.5; s.iterations = 40; bpy.ops.object.modifier_apply(modifier='s')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.0006, area_weight=0.6, correct_aspect=False, scale_to_bounds=False)
# the chimney deserves more of the picture than bare floor does
bpy.ops.object.mode_set(mode='OBJECT')
low.data.vertices.foreach_set('co', keep); low.data.update(); bpy.ops.object.shade_smooth()
mat = bpy.data.materials.new('h'); mat.use_nodes = True; t = mat.node_tree; on = [x for x in t.nodes if x.type == 'OUTPUT_MATERIAL'][0]
at = t.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'c'; em = t.nodes.new('ShaderNodeEmission'); t.links.new(at.outputs[0], em.inputs['Color']); t.links.new(em.outputs[0], on.inputs['Surface'])
high.data.materials.clear(); high.data.materials.append(mat)
lm = bpy.data.materials.new('l'); lm.use_nodes = True; low.data.materials.clear(); low.data.materials.append(lm); node = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = node
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
b = sc.render.bake; b.use_selected_to_active = True; b.cage_extrusion = 0.03; b.max_ray_distance = 0.07; b.margin = 8
bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
def bake(kind, name, size, samples, space):
    img = bpy.data.images.new(name, size, size, alpha=False); img.colorspace_settings.name = space; node.image = img; sc.cycles.samples = samples
    bpy.ops.object.bake(type=kind); img.filepath_raw = f'{out}/vent_{name}.png'; img.file_format = 'PNG'; img.save(); say(name)
SZ = 1024 if QUICK else 4096
bake('EMIT', 'color', SZ, 1, 'sRGB'); bake('NORMAL', 'normal', SZ // 2 if not QUICK else 1024, 1, 'Non-Color')
sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.6; bake('AO', 'ao', 1024 if QUICK else 2048, 24, 'Non-Color')
d = low.data; n = len(d.vertices); P = np.empty(n * 3, np.float32); d.vertices.foreach_get('co', P); L = len(d.loops); lv = np.empty(L, np.int32); d.loops.foreach_get('vertex_index', lv)
ln = np.empty(L * 3, np.float32); d.corner_normals.foreach_get('vector', ln); uv = np.empty(L * 2, np.float32); d.uv_layers['uv'].uv.foreach_get('vector', uv)
np.savez_compressed(f'{out}/vent.npz', P=P.reshape(-1, 3), tri=lv.reshape(-1, 3), N=ln.reshape(-1, 3), uv=uv.reshape(-1, 2))
say('done')

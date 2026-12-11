"""The cut-away head, part 2: meshes, morphs and work/head.glb, from head.py's work.   blender -b --python head_mesh.py -- <objisa folder>

Blender's frame here: X = -y, Y = x, Z = z of BodyParts3D's, in app metres (S per mm), the mouth's root at the cut
plane's foot. glTF then turns it to the app's: lips to -x, up +y, the cut face to -z.
"""
import bpy, bmesh, json, os, sys, math
import numpy as np
from mathutils import Vector, geometry
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE, 'work')
SRC = sys.argv[sys.argv.index('--') + 1]
S = .0085; YC, ZC = -92.0, 1352.0
Y0, Y1, Z0, Z1 = -214.0, 32.0, 1352.0, 1646.0
D = json.load(open(os.path.join(W, 'speech.json'))); TMJ = np.array(D['tmj'])
st = lambda t: (lambda c: c * c * (3 - 2 * c))(np.clip(t, 0, 1))
app = lambda p: np.stack([-(p[:, 1] - YC), p[:, 0], p[:, 2] - ZC], 1) * S      # BP3D mm -> Blender
bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, color, rough=.5, metal=0., image=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    c = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    b.inputs['Base Color'].default_value = (*[x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c], 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if image:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(image); m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
M = {'skin': material('head_skin', '#ffffff', .42), 'lining': material('head_lining', '#b9524f', .3), 'face': material('head_face', '#ffffff', .38, image=os.path.join(W, 'face.png')),
     'tooth': material('head_tooth', '#f6efdc', .2), 'gum': material('head_gum', '#cf6f6c', .3), 'tongue': material('head_tongue', '#c9605f', .34),
     'tonguecut': material('head_tonguecut', '#ffffff', .36), 'bone': material('head_bone', '#eadfc4', .6), 'fold': material('head_fold', '#efc9b4', .35)}


# --- how speech moves a point (BP3D mm): the jaw's hinge, then the lips

def jaw_weight(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    line = np.interp(y, [-200, -186, -170, -150, TMJ[0]], [1455.3, 1455.3, 1456, 1460, TMJ[1]])
    soft = 1.2 + 34 * st((x - 17) / 16) + 22 * st((y + 160) / 40)
    w = st((line - z) / soft + .5)
    return w * st((-116 - y) / 46) * st((z - 1372) / 46)

def open_jaw(p, w, deg):
    a = np.radians(deg) * w
    dy, dz = p[:, 1] - TMJ[0], p[:, 2] - TMJ[1]
    q = p.copy(); q[:, 1] = TMJ[0] + dy * np.cos(a) - dz * np.sin(a); q[:, 2] = TMJ[1] + dy * np.sin(a) + dz * np.cos(a)
    return q

def lip(p, y, z, sy, sz, sx=15):
    return np.exp(-((p[:, 1] - y) / sy) ** 2 - ((p[:, 2] - z) / sz) ** 2 - (p[:, 0] / sx) ** 4)

# The soft palate, hanging as in the solid, and raised to the back of the throat: how its outline goes (y, z).
HANG = np.array([(-130, 1473.5), (-130, 1481.5), (-127, 1473.2), (-120, 1469), (-114, 1462.5), (-110, 1455.8), (-107.4, 1452.8), (-105, 1453.6), (-104.4, 1457.5), (-106, 1464.5), (-110.5, 1472), (-117, 1478), (-121, 1481.6)], float)
RAISED = np.array([(-130, 1473.5), (-130, 1481.5), (-127, 1473.4), (-120, 1472.3), (-113, 1469.8), (-107, 1465), (-103.6, 1460.4), (-101.2, 1460.8), (-98.3, 1463.6), (-97.3, 1469.5), (-97.8, 1476.8), (-106, 1480.6), (-118, 1481.8)], float)
FLAP = np.array([(-131, 1472), (-127, 1471.6), (-120, 1467.4), (-114, 1460.8), (-110, 1453.8), (-107.3, 1450), (-102.6, 1451.4), (-101.8, 1458), (-103.6, 1466), (-108.4, 1474), (-115.5, 1480), (-120, 1483), (-131, 1483)], float)
def raise_palate(p):
    q = p[:, 1:]
    r2 = ((q[:, None] - HANG[None]) ** 2).sum(2); k2 = ((HANG[:, None] - HANG[None]) ** 2).sum(2)
    tps = lambda r: np.where(r > 1e-9, r * np.log(np.maximum(r, 1e-9)) * .5, 0)
    n = len(HANG); A = np.zeros((n + 3, n + 3)); A[:n, :n] = tps(k2) + np.eye(n) * .5; A[:n, n] = 1; A[:n, n + 1:] = HANG - [-115, 1468]; A[n:, :n] = A[:n, n:].T
    c = np.linalg.solve(A, np.r_[RAISED - HANG, np.zeros((3, 2))])
    d = tps(r2) @ c[:n] + c[n] + (q - [-115, 1468]) @ c[n + 1:]
    inside = np.zeros(len(q), bool)
    for a, b in zip(FLAP, np.roll(FLAP, -1, 0)):
        m = (a[1] > q[:, 1]) != (b[1] > q[:, 1]); inside ^= m & (q[:, 0] < a[0] + (q[:, 1] - a[1]) / (b[1] - a[1] + 1e-12) * (b[0] - a[0]))
    w = inside * st((q[:, 0] + 130.5) / 5) * (1 - st((np.abs(p[:, 0]) - 9) / 10))
    return np.c_[np.zeros(len(q)), d * w[:, None]]

JAW = 10.0
def morphs(p, w=None):
    """The head's six ways to move, as displacements (BP3D mm) at full strength."""
    w = jaw_weight(p) if w is None else w
    up = p[:, 2] > np.interp(p[:, 1], [-200, -183], [1455.3, 1456])
    lo, hi = lip(p, -187, 1451, 9, 9, 20) * ~up, lip(p, -188, 1460, 8, 8, 20) * up
    out = {'jaw': open_jaw(p, w, JAW) - p}
    z = np.zeros_like(p)
    # /b/: the lips meet (with the jaw open by 1.4 degrees)
    c = z.copy(); c[:, 2] = lo * 4.3 - hi * 1.7; c[:, 1] = -lo * .5 - hi * .3; out['close'] = c
    # /v/: the lower lip goes up and in to the upper teeth, and the upper lip clears them
    b = z.copy(); b[:, 2] = lo * 4.3 + hi * 2.2; b[:, 1] = lo * 1.8; out['bite'] = b
    # spread: back against the teeth, and wider
    s = z.copy(); s[:, 1] = (lo + hi) * 2.2; s[:, 0] = np.sign(p[:, 0]) * lip(p, -180, 1455, 14, 9, 40) * np.clip(np.abs(p[:, 0]) / 20, 0, 1) * 3; s[:, 2] = hi * .8 - lo * .8; out['spread'] = s
    # rounded: pushed forward into a small ring, its corners drawn in
    a, b = lip(p, -187, 1450.5, 12, 12, 26) * ~up, lip(p, -188, 1460.5, 11, 12, 26) * up; r = z.copy()
    near = lip(p, -184, 1455.5, 17, 13, 44)
    r[:, 1] = -(a + b) * 6.5 - near * 1.5; r[:, 2] = a * 5.2 - b * 2.6; r[:, 0] = -np.sign(p[:, 0]) * near * np.minimum(np.abs(p[:, 0]), 30) * .36; out['round'] = r
    out['velum'] = raise_palate(p)
    return out

def add(name, v, f, mats, slots=None, uv=None, smooth=True, morph=None):
    """v in BP3D mm."""
    me = bpy.data.meshes.new(name); me.from_pydata(app(v).tolist(), [], [list(map(int, t)) for t in f])
    for m in mats: me.materials.append(M[m])
    if slots is not None: me.polygons.foreach_set('material_index', np.asarray(slots, np.int32))
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); idx = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.asarray(uv, np.float32)[idx].ravel())
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if morph:
        o.shape_key_add(name='Basis')
        for k, d in morph.items():
            if np.abs(d).max() < 1e-4: continue
            key = o.shape_key_add(name=k); key.value = 0; key.data.foreach_set('co', app(v + d).astype(np.float32).ravel())
    return o

def load(el):
    v, t = [], []
    for l in open(os.path.join(SRC, el + '.obj')):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '):
            a = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]
            for i in range(1, len(a) - 1): t.append([a[0], a[i], a[i + 1]])
    return np.array(v), np.array(t)

def half(v, f, x0=-.05, cap=True):
    """What's left of x0, its cut closed."""
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in v]
    for t in f:
        try: bm.faces.new([vs[i] for i in t])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x0, 0, 0), plane_no=(1, 0, 0), clear_outer=True)
    if cap: bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update(); out = np.array([v.co for v in bm.verts]).reshape(-1, 3), np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    return out

# --- the solid's skin: its outside and the airway's lining

import openvdb
g = np.load(os.path.join(W, 'solid.npz')); f = g['f']; h = float(g['h']); x, y, z = g['x'], g['y'], g['z']
grid = openvdb.FloatGrid(); grid.background = -3.0
grid.copyFromArray(np.ascontiguousarray(np.clip(f, -3, 3)))
pts, tris, quads = grid.convertToPolygons(isovalue=0.0, adaptivity=0.0)
pts = pts * h + [x[0], y[0], z[0]]
faces = [list(q) for q in quads] + [list(t) for t in tris]
bm = bmesh.new(); vs = [bm.verts.new(p) for p in pts]
for q in faces: bm.faces.new([vs[int(i)] for i in q])
for co, no in (((0, 0, 0), (1, 0, 0)), ((0, 0, Z0 + .5), (0, 0, -1))):
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
bmesh.ops.triangulate(bm, faces=bm.faces)
# the head's outside and the airways' linings, without the specks
bm.verts.ensure_lookup_table(); seen = set(); keep = set()
for v0 in bm.verts:
    if v0 in seen: continue
    st_, comp = [v0], []
    seen.add(v0)
    while st_:
        a = st_.pop(); comp.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b not in seen: seen.add(b); st_.append(b)
    if len(comp) > 800: keep |= set(comp)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context='VERTS')
me = bpy.data.meshes.new('shell'); bm.to_mesh(me); bm.free()
o = bpy.data.objects.new('shell', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
# fewer triangles, more of them round the mouth
vg = o.vertex_groups.new(name='k'); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
near = np.exp(-(((co[:, 1] + 165) / 42) ** 2 + ((co[:, 2] - 1452) / 34) ** 2))
edge = co[:, 0] > -.01
for q in range(0, 11): vg.add(np.where(np.round(np.maximum(near, edge * 1.0) * 10) == q)[0].tolist(), max(.03, q / 10), 'REPLACE')
d = o.modifiers.new('d', 'DECIMATE'); d.ratio = 34000 / len(me.polygons); d.vertex_group = 'k'; d.vertex_group_factor = 1.0
bpy.ops.object.modifier_apply(modifier='d')
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype(float)
co[:, 0] = np.where(co[:, 0] > -.12, 0, co[:, 0])
tri = np.array([list(p.vertices) for p in me.polygons if len(p.vertices) == 3])
# which triangles line the airway: stand a little off them, into the air
a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]; n = np.cross(b - a, c - a); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9; mid = (a + b + c) / 3
def look(field, p):
    i = (p - [x[0], y[0], z[0]]) / h; i = np.clip(np.round(i).astype(int), 0, np.array(field.shape) - 1); return field[tuple(i.T)]
if (look(g['f'], mid + n * 2) > look(g['f'], mid - n * 2)).mean() > .5: tri = tri[:, ::-1]; n = -n
lining = (look(g['air'], mid) > look(-g['head'], mid)) & (look(g['head'], mid) > .4)
shell_w = jaw_weight(co)
bpy.data.objects.remove(o)

# --- the cut face: what the shell's rim encloses, in an even mesh

ed = {}
for t in tri:
    for i in range(3):
        e = tuple(sorted((int(t[i]), int(t[(i + 1) % 3])))); ed[e] = ed.get(e, 0) + 1
rim = [e for e, k in ed.items() if k == 1 and co[e[0], 0] == 0 and co[e[1], 0] == 0]
ids = sorted({i for e in rim for i in e}); num = {i: k for k, i in enumerate(ids)}
pts2 = [Vector((co[i, 1], co[i, 2])) for i in ids]
# the foot of the neck closes the outline
foot = [k for k, i in enumerate(ids) if co[i, 2] < Z0 + .6]
link = {}
for e in rim:
    for i in e: link[num[i]] = link.get(num[i], 0) + 1
loose = [k for k, c_ in link.items() if c_ == 1]
edges2 = [(num[e[0]], num[e[1]]) for e in rim]
loose.sort(key=lambda k: pts2[k].x); print('[head] loose rim ends', [tuple(map(lambda v: round(v, 1), pts2[k])) for k in loose])
for k in range(0, len(loose) - 1, 2): edges2.append((loose[k], loose[k + 1]))
jj = np.random.default_rng(3)
rimp = np.array([tuple(p) for p in pts2])
from mathutils.kdtree import KDTree
kd = KDTree(len(rimp)); [kd.insert((p[0], p[1], 0), i) for i, p in enumerate(rimp)]; kd.balance()
zz = Z0 + 1
while zz < Z1:
    step = 2.2 if zz < 1480 and zz > 1395 else 7.0
    yy = Y0
    while yy < Y1:
        fine = step if yy < -105 else 7.0
        if kd.find((yy, zz, 0))[2] > fine * .55: pts2.append(Vector((yy + jj.uniform(-.2, .2), zz + jj.uniform(-.2, .2))))
        yy += fine
    zz += step
vo, eo, fo, ov, oe, of = geometry.delaunay_2d_cdt(pts2, edges2, [], 1, 1e-4)
fv = np.array([[0, p.x, p.y] for p in vo]); ft = np.array([t for t in fo if len(t) == 3])
cm = fv[ft].mean(1); ft = ft[(g['air'][tuple(np.clip(np.round((cm - [x[0], y[0], z[0]]) / h).astype(int), 0, np.array(f.shape) - 1).T)] < .25)]
p0, p1, p2 = fv[ft[:, 0]], fv[ft[:, 1]], fv[ft[:, 2]]; nx = np.cross(p1 - p0, p2 - p0)[:, 0]; ft[nx < 0] = ft[nx < 0][:, ::-1]
uv = np.stack([(fv[:, 1] - Y0) / (Y1 - Y0), (fv[:, 2] - Z0) / (Z1 - Z0)], 1)
print('[head] shell', len(tri), 'cut face', len(ft))

def shape(v): return {k: d for k, d in morphs(v).items()}
add('head_cut', fv, ft, ['face'], uv=uv, morph=shape(fv))
def part(name, m, mat):
    u, inv = np.unique(tri[m], return_inverse=True); return add(name, co[u], inv.reshape(-1, 3), [mat], morph=shape(co[u]))
def lips(p):
    z = p[:, 2]; c = 1456 + .0035 * p[:, 0] ** 2 * -1
    half = 9.5 * np.sqrt(np.clip(1 - (p[:, 0] / 25) ** 2, 0, 1)) + .01
    return st((1 - np.abs(z - c + .5) / half) / .3) * st((-180 - p[:, 1] + .5 * np.abs(p[:, 0])) / 4)
def part_skin():
    u, inv = np.unique(tri[~lining], return_inverse=True); v = co[u].copy(); t = inv.reshape(-1, 3)
    # the scan's steps, smoothed away from the rim
    nb = [set() for _ in range(len(v))]
    for a, b, c in t: nb[a] |= {b, c}; nb[b] |= {a, c}; nb[c] |= {a, b}
    cnt = {}
    for a, b, c in t:
        for e in ((a, b), (b, c), (c, a)): e = tuple(sorted(map(int, e))); cnt[e] = cnt.get(e, 0) + 1
    fixed = np.zeros(len(v), bool)
    for e, k in cnt.items():
        if k == 1: fixed[list(e)] = True
    near = np.exp(-(((v[:, 1] + 180) / 26) ** 2 + ((v[:, 2] - 1470) / 40) ** 2))
    for it in range(14):
        m = np.array([v[list(q)].mean(0) for q in nb]); w = np.where(fixed, 0, .5 * (1 - .9 * near))[:, None]; v = v + (m - v) * w
        v = v + 0
    ob = add('head_skin', v, t, ['skin'], morph=shape(co[u]))
    w = lips(v)[:, None]; base, rose = np.array([.815, .745, .63]), np.array([.56, .215, .18]); rgba = np.c_[base * (1 - w) + rose * w, np.ones(len(v))]
    ca = ob.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', rgba.astype(np.float32).ravel())
part_skin()
ev, et = load('FJ2811'); ev, et = half(ev, et, -20, cap=False); ear = add('head_ear', ev, et, ['skin'])
ca = ear.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.tile([.815, .745, .63, 1], (len(ev), 1)).astype(np.float32).ravel()); part('head_lining', lining, 'lining')

# --- teeth, gums, the jaw they move with

UP = ['FJ1279', 'FJ1280', 'FJ1281', 'FJ1277', 'FJ1278', 'FJ1276', 'FJ1275']; LOW = ['FJ1272', 'FJ1273', 'FJ1274', 'FJ1269', 'FJ1271', 'FJ1268', 'FJ1270']
def join(els, cut=False):
    V, F, k = [], [], 0
    for el in els:
        v, t = load(el)
        v, t = half(v, t)
        if not len(v): continue
        V.append(v); F.append(t + k); k += len(v)
    return np.concatenate(V), np.concatenate(F)
v, t = join(UP); add('teeth_upper', v, t, ['tooth'])
v, t = join(LOW); add('teeth_lower', v, t, ['tooth'], morph={'jaw': open_jaw(v, np.ones(len(v)), JAW) - v})
v, t = join(['FJ1252']); add('gum_upper', v, t, ['gum'])
v, t = join(['FJ1253']); add('gum_lower', v, t, ['gum'], morph={'jaw': open_jaw(v, np.ones(len(v)), JAW) - v})
# the turbinates, in the nose
v, t = join(['FJ3369']); add('concha', v, t, ['gum'])
# the vocal folds (the ligament's place, the fold's bulk)
def capsule(a, b, r, n=14):
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); u = (b - a) / L
    e1 = np.cross(u, [0, 0, 1]); e1 /= np.linalg.norm(e1); e2 = np.cross(u, e1); V, F = [], []
    rings = [(-np.cos(q) * r, np.sin(q) * r) for q in np.linspace(.15, math.pi / 2, 5)] + [(L + np.sin(q) * r, np.cos(q) * r) for q in np.linspace(0, math.pi / 2 - .15, 5)]
    for s, rr in rings:
        for k in range(n): th = 2 * math.pi * k / n; V.append(a + u * s + e1 * rr * np.cos(th) + e2 * rr * .8 * np.sin(th))
    for i in range(len(rings) - 1):
        for k in range(n): A, B = i * n + k, i * n + (k + 1) % n; F += [[A, B, B + n], [A, B + n, A + n]]
    return np.array(V), np.array(F)
v, t = capsule((-2.4, -112.5, 1404.3), (-2.0, -103, 1404.3), 1.7); add('vocal_fold', v, t, ['fold'])

# --- the tongue: one mesh, a shape for each sound

def tongue(s):
    o = np.array(s['outline']); hub = np.array(s['hub']); n = len(o)
    ts = [0, .12, .3, .5, .68, .82, .92, .98, 1.0]
    tip = np.array(s['outline'][40])
    V = []
    for k, tt in enumerate(ts):
        r = (1 - tt ** 2.6) ** .5 if tt < 1 else 0.02
        q = hub + (o - hub) * r
        # narrow at the tip, 19 mm each side at the back; a groove down the middle of its top
        front = np.clip((o[:, 0] - tip[0]) / 34, 0, 1); wide = 8 + 11.5 * np.sqrt(front * (2 - front))
        top = np.clip((o[:, 1] - hub[1]) / 10, 0, 1)
        q = q - np.stack([np.zeros(n), 1.1 * top * np.exp(-(tt / .14) ** 2)], 1)
        V.append(np.c_[-wide * tt + .35, q])
    return np.concatenate(V), len(ts), n, hub
ref = D['shapes']['ih']; base, R, N, hub = tongue(ref)
F = []
for r in range(R - 1):
    for k in range(N):
        A, B = r * N + k, r * N + (k + 1) % N; F += [[A, B, B + N], [A, B + N, A + N]]
k0 = (R - 1) * N
F += [[k0, k0 + i + 1, k0 + i] for i in range(1, N - 1)]
F = np.array(F)
a, b, c = base[F[:, 0]], base[F[:, 1]], base[F[:, 2]]
if ((np.cross(b - a, c - a) * ((a + b + c) / 3 - [-8, *hub])).sum(1)).mean() < 0: F = F[:, ::-1]
add('tongue', base, F, ['tongue'], morph={k: tongue(s)[0] - base for k, s in D['shapes'].items() if k != 'ih'})
# its cut face: spokes from the hub, where genioglossus fans out from the jaw
def fan(s):
    V = []
    o, hub = tongue(s)[0][:N, 1:], np.array(s['hub'])
    root = hub * .45 + np.array(s['outline'])[38 - 12] * .55
    for q in (1, .82, .6, .38, .18): V.append(np.c_[np.full(N, .36), root + (o - root) * q])
    V.append([[.36, *root]]); return np.concatenate(V)
base2 = fan(ref); F = []
for r in range(4):
    for k in range(N): A, B = r * N + k, r * N + (k + 1) % N; F += [[A, B, B + N], [A, B + N, A + N]]
F += [[4 * N + k, 4 * N + (k + 1) % N, 5 * N] for k in range(N)]; F = np.array(F)
a, b, c = base2[F[:, 0]], base2[F[:, 1]], base2[F[:, 2]]; flip = np.cross(b - a, c - a)[:, 0].sum() < 0
if flip: F = F[:, ::-1]
ra = np.array([1, .82, .6, .38, .18]); uv = np.concatenate([np.stack([np.linspace(0, 1, N, endpoint=False), np.full(N, q)], 1) for q in ra] + [[[.5, 0]]])
# polar picture: around the outline (u), hub to rim (v); the seam is under the root, where it's hidden
import random
n = 512; px = np.zeros((n, n, 4), np.float32); rg = np.random.default_rng(5)
u_ = np.linspace(0, 1, n); fib = sum(np.sin(u_ * 2 * np.pi * fq + rg.uniform(0, 6)) * am for fq, am in ((34, .3), (57, .3), (91, .35), (140, .25)))
grain = rg.standard_normal((n, n)); grain = np.real(np.fft.ifft2(np.fft.fft2(grain) * np.exp(-(np.fft.fftfreq(n)[:, None] * 2 * np.pi * 40) ** 2 / 2 - (np.fft.fftfreq(n)[None] * 2 * np.pi * 1.1) ** 2 / 2))); grain = np.clip(grain / grain.std(), -2, 2)
for r in range(n):
    rr = r / n; w = st((rr - .88) / .06); edge = st((rr - .965) / .02)
    c = np.array([.60, .20, .185])[None] * (1 + grain[r][:, None] * .085 * st(rr / .45)) * (.93 + .10 * rr) + rg.standard_normal((n, 1)) * .012
    c = c * (1 - w) + (np.array([.64, .24, .23]) + rg.standard_normal((n, 1)) * .012) * w; c = c * (1 - edge) + np.array([.80, .40, .37]) * edge
    px[r, :, :3] = np.clip(c, 0, 1); px[r, :, 3] = 1
im = bpy.data.images.new('tonguecut', n, n); im.pixels.foreach_set(px.ravel()); im.filepath_raw = os.path.join(W, 'tonguecut.png'); im.file_format = 'PNG'; im.save()
nt = M['tonguecut'].node_tree; tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.join(W, 'tonguecut.png')); nt.links.new(tx.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
add('tongue_cut', base2, F, ['tonguecut'], uv=uv, morph={k: fan(s) - base2 for k, s in D['shapes'].items() if k != 'ih'})

bpy.ops.object.select_all(action='SELECT')
out = os.path.join(W, 'head.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_image_format='JPEG', export_image_quality=86, export_morph=True, export_morph_normal=True, export_try_sparse_sk=True, export_animations=False, export_vertex_color='ACTIVE')
tr = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
print(f'[head] {tr} triangles, {os.path.getsize(out) / 1e6:.2f} MB')
# for the app: the sounds, in its metres (x right, y up)
ap = lambda q: [round((q[0] - YC) * S, 4), round((q[1] - ZC) * S, 4)]
json.dump({'poses': {k: {**{q: v for q, v in s.items() if q not in ('jaw', 'air')}, 'jaw': round(s['jaw'] / JAW, 3), 'air': [ap(q) for q in s['air']]} for k, s in D['poses'].items()}}, open(os.path.join(W, 'mouth.json'), 'w'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(W, 'head.blend'))

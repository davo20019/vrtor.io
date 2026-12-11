"""Scarves and prayer flags dropped on the summit's mound and left to settle (Blender's cloth), then what the app draws: the snow's
triangles and the cloth's, each point with how much of the sky it sees. Run by Blender:  blender -b -P cloth.py  (after summit.py)"""
import gzip, json, math, os, sys
from pathlib import Path
import numpy as np, bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'apps/peak/public/data'
WORK = Path(os.environ.get('SUMMIT_WORK', '/tmp/peak-summit'))
rng = np.random.default_rng(1953)
D = np.load(WORK / 'summit.npz'); X0, X1, Z0, Z1 = D['box']; PX = float(D['px']); HGT = D['h']; OWN = D['own']
MX, MZ = .3, 2.95
QUICK = '--quick' in sys.argv

def ground(x, z):
    u, v = np.clip((np.asarray(x) - X0) * PX - .5, 0, HGT.shape[1] - 1.01), np.clip((np.asarray(z) - Z0) * PX - .5, 0, HGT.shape[0] - 1.01)
    i, j = np.floor(v).astype(int), np.floor(u).astype(int); a, b = u - j, v - i
    return (HGT[i, j] * (1 - a) + HGT[i, j + 1] * a) * (1 - b) + (HGT[i + 1, j] * (1 - a) + HGT[i + 1, j + 1] * a) * b

# ---- the ground the cloth lands on, raised by what has landed
C = .025; GX = np.arange(-1.8, 2.4 + 1e-6, C); GZ = np.arange(-2.4, 5.2 + 1e-6, C)
gx, gz = np.meshgrid(GX, GZ); field = ground(gx, gz).astype('f8')

def grid_mesh(name, xs, zs, h):
    n, m = len(zs), len(xs); X, Z = np.meshgrid(xs, zs)
    v = np.stack([X, Z, h], -1).reshape(-1, 3)
    i = np.arange(n * m).reshape(n, m); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], f.tolist()); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

BLUE, WHITE, RED, GREEN, YELLOW, ORANGE, CREAM = (.03, .11, .42), (.74, .74, .72), (.50, .035, .04), (.03, .22, .08), (.72, .48, .05), (.78, .25, .03), (.74, .68, .54)
FLAGS = [BLUE, WHITE, RED, GREEN, YELLOW]
done = []          # dicts: v (n,3 in x,y-up,z), quads, uv, col, loose, print

def sheet(w, l, nx, ny):
    s, t = np.meshgrid(np.arange(nx + 1) / nx, np.arange(ny + 1) / ny)
    v = np.stack([(s - .5) * w, (t - .5) * l, 0 * s], -1).reshape(-1, 3)
    i = np.arange((nx + 1) * (ny + 1)).reshape(ny + 1, nx + 1); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    return v, f, np.stack([s, t], -1).reshape(-1, 2)

def turn():
    q = rng.standard_normal(4); q /= np.linalg.norm(q); w, x, y, z = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])

def piece(kind, at, lift):
    if kind == 'khata': w, l, nx, ny = rng.uniform(.20, .30), rng.uniform(1.0, 1.6), 7, 30
    elif kind == 'flag': w, l, nx, ny = .21 * rng.uniform(.9, 1.15), .25 * rng.uniform(.9, 1.15), 8, 9
    else: w, l, nx, ny = rng.uniform(.42, .6), rng.uniform(.6, .85), 11, 16
    v, f, uv = sheet(w, l, nx, ny); k = rng.uniform(0, 9, 6); s, t = v[:, 0], v[:, 1]
    # gathered up in the hand it was left by: long pieces zigzag, all ruck
    squeeze = rng.uniform(.55, .8) if kind == 'khata' else rng.uniform(.8, .95)
    v = v.copy(); a = rng.uniform(.03, .05) if kind == 'khata' else rng.uniform(.008, .02)
    v[:, 1] *= squeeze
    v[:, 2] += a * np.sin(t * (17 if kind == 'khata' else 15) + k[0]) + .3 * a * np.sin(s * 24 + k[1] + t * 9) + .3 * a * np.sin(s * 21 - t * 17 + k[2])
    if kind == 'khata':                                       # bunched along its length, as a scarf is
        v[:, 0] = s * rng.uniform(.45, .8) + .07 * np.sin(t * 4 + k[3]); v[:, 2] += .016 * np.sin(s * 44 + k[4] + t * 3)
    R = turn()
    if kind != 'khata' and rng.random() < .75: c, q = np.cos(k[4]), np.sin(k[4]); tx, ty = rng.normal(0, .45, 2); R = np.array([[c, -q, 0], [q, c, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, np.cos(tx), -np.sin(tx)], [0, np.sin(tx), np.cos(tx)]]) @ np.array([[np.cos(ty), 0, np.sin(ty)], [0, 1, 0], [-np.sin(ty), 0, np.cos(ty)]])
    if kind == 'khata' and rng.random() < .7: c, q = np.cos(k[4]), np.sin(k[4]); R = np.array([[c, -q, 0], [q, c, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, math.cos(.4), -math.sin(.4)], [0, math.sin(.4), math.cos(.4)]])
    v = v @ R.T; v -= [0, 0, v[:, 2].min()]
    top = field[np.clip(((v[:, 1] + at[1] - GZ[0]) / C).astype(int), 0, len(GZ) - 1), np.clip(((v[:, 0] + at[0] - GX[0]) / C).astype(int), 0, len(GX) - 1)].max()
    v += [at[0], at[1], top + lift]
    return dict(v=v, f=f, uv=uv, kind=kind, pin=None)

def settle(batch, frames, pinned=False, wind=.6):
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)
    land = grid_mesh('land', GX, GZ, field); land.modifiers.new('c', 'COLLISION')
    land.collision.thickness_outer = .006; land.collision.cloth_friction = 60; land.collision.damping = .9
    V, F, at = [], [], 0
    for p in batch: p['a'] = at; V.append(p['v']); F.append(p['f'] + at); at += len(p['v'])
    me = bpy.data.meshes.new('cloth'); me.from_pydata(np.concatenate(V).tolist(), [], np.concatenate(F).tolist()); me.update()
    ob = bpy.data.objects.new('cloth', me); bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('cloth', 'CLOTH'); s = m.settings
    s.quality = 8; s.mass = .22; s.tension_stiffness = s.compression_stiffness = 8; s.shear_stiffness = 4; s.bending_stiffness = .12; s.air_damping = 1.2
    c = m.collision_settings; c.collision_quality = 3; c.distance_min = .006; c.use_self_collision = True; c.self_distance_min = .005; c.self_friction = 20
    if pinned:
        g = ob.vertex_groups.new(name='pin')
        for p in batch: g.add([int(p['a'] + i) for i in p['pin']], 1.0, 'REPLACE')
        s.vertex_group_mass = 'pin'
    s.effector_weights.gravity = 1
    bpy.ops.object.effector_add(type='WIND', location=(-3, 4, 1.5), rotation=(0, math.radians(90), math.radians(-21))); e = bpy.context.object; e.field.strength = wind * 100; e.field.noise = 4
    bpy.ops.object.effector_add(type='TURBULENCE', location=(0, 2, 1)); e = bpy.context.object; e.field.strength = wind * 60; e.field.size = .25
    sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, frames; m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1): sc.frame_set(f)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); co = np.empty(len(ev.data.vertices) * 3, 'f4'); ev.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype('f8')
    for p in batch:
        v = co[p['a']:p['a'] + len(p['v'])]
        if not np.isfinite(v).all(): print('dropped a piece'); continue
        g = ground(v[:, 0], v[:, 1])
        if (v[:, 2] - g).min() < -.3 or np.ptp(v, axis=0).max() > 2.6: print('lost', p['kind']); continue
        p['v'] = v; done.append(p)
        # what lands next lands on this
        q = v[p['f']]
        for a in np.linspace(0, 1, 5):
            for b in np.linspace(0, 1, 5):
                r = (q[:, 0] * (1 - a) + q[:, 1] * a) * (1 - b) + (q[:, 3] * (1 - a) + q[:, 2] * a) * b
                i, j = np.round((r[:, 1] - GZ[0]) / C).astype(int), np.round((r[:, 0] - GX[0]) / C).astype(int); ok = (i >= 0) & (j >= 0) & (i < len(GZ)) & (j < len(GX)) & (r[:, 2] - field[np.clip(i, 0, len(GZ) - 1), np.clip(j, 0, len(GX) - 1)] < .05)
                if not p.get('hung'): np.maximum.at(field, (i[ok], j[ok]), r[ok, 2] + .002)

def spot(near):
    if near == 'mound':
        t = rng.uniform(0, 6.3); d = abs(rng.normal(0, .55)); return MX + np.sin(t) * d * .95, MZ + np.cos(t) * d * 1.1
    z = MZ - .7 - abs(rng.normal(0, 1.35)); return .42 + .10 * math.sin(z * 2) + rng.normal(0, .26), max(-1.6, z)

# ---- the heap, then the trail of them down the ridge, then scarves over the top
plan = [('mound', [('khata', 6), ('flag', 12)])] * 4 + [('trail', [('khata', 2), ('flag', 15)])] * 3 + [('mound', [('khata', 7), ('flag', 9), ('banner', 1)])] * 2 + [('trail', [('khata', 1), ('flag', 13)])] * 2 + [('trail', [('khata', 1), ('flag', 6), ('banner', 1)])]
if QUICK: plan = plan[:1]
for n, (near, what) in enumerate(plan):
    batch, lift = [], .05
    for kind, k in what:
        for _ in range(k): batch.append(piece(kind, spot(near), lift)); lift += .022
    settle(batch, 110 if not QUICK else 40, wind=.25); print(f'batch {n + 1}/{len(plan)}: {len(done)} settled', flush=True)

# ---- tied to the pole: scarves drawn out from it to the snow, hanging and blown
foot = np.array([MX, MZ, ground(MX, MZ)]); lean = np.array([.10, .03, 1.0]); lean /= np.linalg.norm(lean); TIE = .50
tie = foot + lean * TIE
batch = []
hung = [(146, .85, RED, .2), (160, .75, ORANGE, -.3), (186, .80, WHITE, .4), (172, .95, BLUE, .1), (214, .62, CREAM, -.5), (84, .95, WHITE, .3), (100, .70, YELLOW, -.2), (262, .60, WHITE, .5)]
for az, far, col, twist in hung:
    d = np.array([math.sin(math.radians(az)), math.cos(math.radians(az))]); end = np.array([*(foot[:2] + d * far), 0]); end[2] = field[int((end[1] - GZ[0]) / C), int((end[0] - GX[0]) / C)] + .015
    start = tie + [*(d * .025), rng.uniform(-.12, .03)]; run = end - start; ny = 36; nx = 9; w = rng.uniform(.24, .32); k = rng.uniform(0, 6, 3)
    s, t = np.meshgrid(np.arange(nx + 1) / nx - .5, np.arange(ny + 1) / ny); side = np.array([d[1], -d[0], 0.]); out = np.array([d[0] * .5, d[1] * .5, .85])
    # gathered at the knot, opening out, then bunched again where it's trodden in; folded lengthwise all the way
    wide = w * (.10 + .55 * np.sin(np.pi * np.clip(t * .9 + .05, 0, 1)) ** .8); fold = (.034 * np.sin(s * 21 + k[0] + t * 2.2) + .02 * np.sin(s * 11 - t * 5 + k[1])) * (.35 + .65 * np.sin(np.pi * t))
    a = twist * np.sin(t * 4 + k[2]) * 1.6; ca, sa = np.cos(a), np.sin(a); u, n_ = s * wide * ca - fold * sa, s * wide * sa + fold * ca
    v = start + run * t[..., None] + side * (u + .05 * np.sin(t * 3 + k[0]) * np.sin(np.pi * t))[..., None] + out * (n_ - .10 * np.sin(np.pi * t))[..., None]
    i = np.arange((nx + 1) * (ny + 1)).reshape(ny + 1, nx + 1); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    g_ = np.array([field[int(np.clip((q[1] - GZ[0]) / C, 0, len(GZ) - 1)), int(np.clip((q[0] - GX[0]) / C, 0, len(GX) - 1))] for q in v.reshape(-1, 3)]).reshape(v.shape[:2]); v[..., 2] = np.maximum(v[..., 2], g_ + .012)
    batch.append(dict(v=v.reshape(-1, 3), f=f, uv=np.stack([s + .5, t], -1).reshape(-1, 2), kind='khata', pin=list(range((nx + 1) * 2)) + list(range((nx + 1) * ny, (nx + 1) * (ny + 1))), col=col, hung=True))
settle(batch, 30, pinned=True, wind=.3); print('hung', len(done), flush=True)
# tied to the pole itself, wound round it
for k in range(5):
    col = [WHITE, RED, YELLOW, CREAM, BLUE][k]; n = 46; ny = n; nx = 3; a0 = rng.uniform(0, 6); s, t = np.meshgrid(np.arange(nx + 1) / nx - .5, np.arange(ny + 1) / ny)
    a = a0 + t * 13; up = TIE - .08 + .05 * k + t * .03 + s * .07 + .012 * np.sin(a * 2.3 + k); r = .030 + .010 * k + .008 * np.sin(a * 3.1 + s * 5) + .012 * np.abs(np.sin(s * 9 + a))
    c = foot + lean * up[..., None]; v = c + np.stack([np.sin(a) * r, np.cos(a) * r, 0 * a], -1)
    i = np.arange((nx + 1) * (ny + 1)).reshape(ny + 1, nx + 1); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    done.append(dict(v=v.reshape(-1, 3), f=f, uv=np.stack([s + .5, t], -1).reshape(-1, 2), kind='khata', col=col, hung=True))

# ---- folds rounded, as cloth's are: each point eased toward its neighbours along the weave
for p in done:
    n = len(p['v']); s = np.zeros((n, 3)); k = np.zeros(n); e = np.concatenate([p['f'][:, [i, (i + 1) % 4]] for i in range(4)]); e = np.unique(np.sort(e, 1), axis=0)
    for _ in range(3):
        s[:] = 0; k[:] = 0
        for a, b in (e.T, e.T[::-1]): np.add.at(s, a, p['v'][b]); np.add.at(k, a, 1)
        inner = (k >= 4)[:, None]; p['v'] = np.where(inner, p['v'] * .5 + s / k[:, None] * .5, p['v'] * .8 + s / k[:, None] * .2)

# ---- colours; and how deep in the snow each piece has sunk
for p in done:
    if 'col' not in p: p['col'] = (WHITE, WHITE, WHITE, CREAM, CREAM, ORANGE, YELLOW)[rng.integers(7)] if p['kind'] == 'khata' else FLAGS[rng.integers(5)] if p['kind'] == 'flag' else (ORANGE, WHITE, YELLOW, CREAM)[rng.integers(4)]
    fade = rng.uniform(.0, .28) if not p.get('hung') else .05; p['col'] = np.array(p['col']) * (1 - fade) + np.array([.62, .60, .58]) * fade; p['col'] *= rng.uniform(.8, 1.06)
    v = p['v']
    if not p.get('hung'):
        c = v.mean(0); trail = c[1] < MZ - .9
        tilt = rng.normal(0, .16 if trail else .06, 2); v = v.copy()
        v[:, 2] += (v[:, 0] - c[0]) * tilt[0] + (v[:, 1] - c[1]) * tilt[1] - rng.uniform(.0, .042 if trail else .012); p['v'] = v
    p['frost'] = rng.uniform(0, 1) ** 1.6 * .75 if not p.get('hung') else rng.uniform(.0, .12)

# ---- the snow's own triangles: fine where it's lumpy
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
c = .04; xs = np.arange(X0, X1 + 1e-6, c); zs = np.arange(Z0, Z1 + 1e-6, c); X, Z = np.meshgrid(xs, zs)
snow = grid_mesh('snow', xs, zs, ground(X, Z)); bpy.context.view_layer.objects.active = snow
m = snow.modifiers.new('d', 'DECIMATE'); m.ratio = 34000 / (2 * (len(xs) - 1) * (len(zs) - 1)); m.use_collapse_triangulate = True
ev = snow.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh()
sv = np.array([v.co[:] for v in me.vertices]); st = np.array([p.vertices[:] for p in me.polygons]); print('snow', len(sv), len(st), flush=True)

# ---- how much of the sky each point sees
allv, allf, at = [sv], [st], len(sv)
for p in done: q = p['f'] + at; allv.append(p['v']); allf += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]; at += len(p['v'])
tree = BVHTree.FromPolygons(np.concatenate(allv).tolist(), np.concatenate(allf).tolist())
g = np.arange(40) + .5; phi = np.arccos(1 - g / 40 * .97); th = np.pi * (1 + 5 ** .5) * g; DIRS = np.stack([np.cos(th) * np.sin(phi), np.sin(th) * np.sin(phi), np.cos(phi)], 1)
def sky(v, n, reach=.6):
    out = np.ones(len(v))
    for i, (p, q) in enumerate(zip(v, n)):
        got = all_ = 0.0; o = Vector(p + q * .006)
        for d in DIRS:
            w = d[2] * .5 + .5
            if d @ q < .02: continue
            all_ += w; hit = tree.ray_cast(o, Vector(d), reach); got += w * (1 if hit[0] is None else .55 * hit[3] / reach)
        out[i] = got / all_ if all_ > 0 else .5
    return out
def normals(v, t):
    n = np.zeros_like(v); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
sn = normals(sv, st); sn[sn[:, 2] < 0] *= -1
sao = sky(sv, sn)
cv, cn, cc, cu, ca, cfr, ct, at = [], [], [], [], [], [], [], 0
for p in done:
    t = np.concatenate([p['f'][:, [0, 1, 2]], p['f'][:, [0, 2, 3]]]); n = normals(p['v'], t); up = np.where(n[:, 2:3] < 0, -1, 1)
    ao = sky(p['v'], n * up); cv.append(p['v']); cn.append(n); cc.append(np.tile(p['col'], (len(n), 1))); ca.append(ao); cfr.append(np.full(len(n), p['frost'])); ct.append(t + at); at += len(n)
    u = p['uv'] * .98 + .01; cu.append(u if p['kind'] == 'flag' else np.stack([np.full(len(u), 2.0), u[:, 1]], 1))
cv, cn, cc, cu, ca, cfr, ct = [np.concatenate(a) for a in (cv, cn, cc, cu, ca, cfr, ct)]; print('cloth', len(cv), len(ct), 'pieces', len(done), flush=True)

# ---- written out, as the app has it: x east, y up, z north, from where the summit's visitors stand
blob = bytearray(); head = {}
def put(key, a):
    global blob
    if len(blob) % 4: blob += bytes(4 - len(blob) % 4)
    head[key] = [len(blob), int(a.size)]; blob += a.tobytes()
def points(key, v):
    v = v[:, [0, 2, 1]]; lo, hi = v.min(0), v.max(0); head[key + 'Box'] = [*[round(float(x), 4) for x in lo], *[round(float(x), 5) for x in hi - lo]]; put(key, np.round((v - lo) / (hi - lo) * 65535).astype('<u2'))
def tris(key, t, n): put(key, t.astype('<u2' if n < 65536 else '<u4'))
points('snow', sv); tris('snowIx', st, len(sv)); put('snowSky', np.round(sao * 255).astype('u1'))
points('cloth', cv); tris('clothIx', ct, len(cv)); put('clothNor', np.round(cn[:, [0, 2, 1]] * 127).astype('i1')); put('clothCol', np.round(np.sqrt(np.clip(cc, 0, 1)) * 255).astype('u1')); put('clothUv', np.round(np.where(cu > 1.5, 255, cu * 254)).astype('u1')); put('clothSky', np.round(ca * 255).astype('u1')); put('clothFrost', np.round(cfr * 255).astype('u1'))
g10 = ground(*np.meshgrid(np.arange(X0, X1 + 1e-6, .1), np.arange(Z0, Z1 + 1e-6, .1))); head['ground'] = dict(box=[float(X0), float(X1), float(Z0), float(Z1)], c=.1, w=g10.shape[1]); put('heights', np.round(g10 * 2000).astype('<i2'))
tip = foot + lean * 1.22; s = lambda p: [round(float(v), 3) for v in (p[0], p[2], p[1])]
head['pole'] = [s(foot - lean * .4), s(tip)]; head['tie'] = s(tie); head['snowVerts'], head['clothVerts'] = len(sv), len(cv)
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4)
(OUT / 'summit.bin').write_bytes(gzip.compress(len(j).to_bytes(4, 'little') + j + bytes(blob), 9, mtime=0)); print('summit.bin', (OUT / 'summit.bin').stat().st_size)
np.savez(WORK / 'cloth.npz', v=cv, t=ct, c=cc, sv=sv, st=st)

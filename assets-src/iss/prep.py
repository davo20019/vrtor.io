"""raw.npz (extract.py) -> what pack.mjs and the app need. python3 prep.py <out folder>

  soup.bin    triangles, sorted by cell then texture set: positions, normals, uvs
  soup.json   the runs in it, and the texture sets
  voxels.bin  which 0.15 m boxes have anything in them, for the light that reaches each place
  sdf.bin.gz  how far the nearest solid is, every 0.25 m (cm, at most 255), for keeping out of things
  rails.json  every handrail: its two ends
"""
import gzip, json, re, sys
import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

out = sys.argv[1]
d = np.load(out + '/raw.npz'); info = json.load(open(out + '/raw.json'))
P = d['P'].reshape(-1, 3, 3).astype(np.float64); N = d['N'].reshape(-1, 3, 3).copy(); U = d['U'].reshape(-1, 3, 2).astype(np.float64); M = d['M']; O = d['O']
objs, mats = info['objects'], info['materials']

# ---- what turns: the outer trusses about x (SARJ), each wing about its own mast (BGA), the big radiators about z (TRRJ).
# Part 0 is the rest. Everything is kept as NASA posed it; the app turns it (apps/iss/src/parts.js).
WING = re.compile(r'(?:([SP][46])_(?:Array_)?(\d[AB])|IROSA.*_([SP][46])(\d[AB]))')
parts, part = [dict(name='station')], np.zeros(len(objs), np.int16)
for side in 'SP':
    parts.append(dict(name=side, kind='truss'))
for i, n in enumerate(objs):
    w = WING.match(n)
    if w:
        key = (w[1] or w[3]) + (w[2] or w[4])
        if key not in [p['name'] for p in parts]:
            parts.append(dict(name=key, kind='wing', parent='SP'.index(key[0]) + 1, face=-1 if key[0] == 'S' else 1))   # its cells face the middle
        part[i] = [p['name'] for p in parts].index(key)
    elif re.match(r'Truss_[SP][456]', n) or n.startswith('P6_'):
        part[i] = 1 if re.match(r'Truss_S', n) else 2
    elif re.match(r'[SP]1_Radiator', n):
        key = 'R' + n[0]
        if key not in [p['name'] for p in parts]:
            parts.append(dict(name=key, kind='radiator', at=[14.68 if key == 'RS' else -14.68, 0]))
        part[i] = [p['name'] for p in parts].index(key)
G = part[O]
for i, p in enumerate(parts):
    if p.get('kind') == 'wing':          # its mast
        q = P[(G == i) & np.isin(O, [k for k, n in enumerate(objs) if n.endswith('Misc')])].mean(1)
        q = q[(abs(q[:, 2]) > 10) & (abs(q[:, 2]) < 30)]
        p['at'] = ((q[:, :2].min(0) + q[:, :2].max(0)) / 2).round(3).tolist()
print(parts)

# every triangle wound the way its normals face
g = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
area = np.linalg.norm(g, axis=1) / 2
keep = area > 1e-9
P, N, U, M, O, G, g, area = (x[keep] for x in (P, N, U, M, O, G, g, area))
flip = (g * N.sum(1)).sum(1) < 0
for x in (P, N, U):
    x[flip] = x[flip][:, [0, 2, 1]]
g[flip] *= -1
gn = g / np.linalg.norm(g, axis=1, keepdims=True)

# ---- texture sets: materials that share pictures become one
sets, of = [], {}
for i, m in enumerate(mats):
    key = (m.get('map_Base Color'), m.get('map_Normal'), m.get('map_Metallic'), bool(m.get('map_Alpha')))
    if not any(key[:3]) or key[0] is None:
        key = (None, 'MLI_Generic_Normal', None, False)
    if key not in [s['key'] for s in sets]:
        sets.append(dict(key=key, name=m['name'], diffuse=key[0], normal=key[1], orm=key[2], cut=key[3]))
    of[i] = [s['key'] for s in sets].index(key)
S = np.array([of.get(int(m), of[33]) for m in M], np.int32)
plain = next(i for i, s in enumerate(sets) if s['diffuse'] is None)

# ---- pictures: shift each triangle's corner to the first tile; blankets get a crinkle laid along their own face
big = np.ptp(U, axis=1).max(1) > 3
S[big] = plain
U -= np.floor(U.min(1, keepdims=True) + 1e-4)
k = S == plain
ax = np.abs(gn[k]).argmax(1)
a, b = np.array([2, 0, 0])[ax], np.array([1, 2, 1])[ax]
idx = np.arange(k.sum())[:, None]
U[k] = np.stack([P[k][idx, [[0, 1, 2]], a[:, None]], P[k][idx, [[0, 1, 2]], b[:, None]]], -1) * 0.7
Uk = U[k]; U[k] = Uk - np.floor(Uk.min(1, keepdims=True))
V = U.copy(); V[..., 1] = 1 - V[..., 1]        # top-down, as the pictures are stored

# ---- much of the model is coloured from single dots of its pictures, which smear at a distance: those triangles get a
# colour chart of their own instead, one square a colour
from PIL import Image
from scipy.cluster.vq import kmeans2
tiny = (np.ptp(V, axis=1).max(1) < 0.012) & (S != plain)
col = np.zeros((len(S), 5), np.float32)
for i, s in enumerate(sets):
    w = tiny & (S == i)
    if not w.any():
        continue
    at = V[w].mean(1) % 1
    def look(name, default):
        if not name:
            return np.tile(np.array(default, np.float32), (w.sum(), 1))
        im = np.asarray(Image.open(f"{out}/tex/{name.replace('/', '_')}.png").convert('RGB'))
        h, wd = im.shape[:2]
        return im[np.minimum(h - 1, (at[:, 1] * h).astype(int)), np.minimum(wd - 1, (at[:, 0] * wd).astype(int))]
    col[w, :3] = look(s['diffuse'], [150, 150, 150])
    col[w, 3:] = look(s['orm'], [255, 150, 0])[:, 1:]
pick = np.flatnonzero(tiny)
rng = np.random.default_rng(4)
some = rng.choice(pick, 60000)
centre, _ = kmeans2(col[some].astype(np.float64), 256, minit='++', seed=4, iter=25)
d2 = np.concatenate([((col[q][:, None] - centre[None]) ** 2).sum(2).argmin(1) for q in np.array_split(pick, 400)])
chart = np.clip(np.round(centre), 0, 255).astype(np.uint8)
grid16 = np.arange(256).reshape(16, 16)
def save(a, name):
    Image.fromarray(a[grid16].repeat(32, 0).repeat(32, 1)).save(f'{out}/tex/{name}.png')
save(chart[:, :3], 'chart_c')
save(np.stack([np.full(256, 255, np.uint8), chart[:, 3], chart[:, 4]], 1), 'chart_s')
sets.append(dict(key=('chart',), name='chart', diffuse='chart_c', normal=None, orm='chart_s', cut=False))
S[pick] = len(sets) - 1
V[pick] = np.stack([(d2 % 16 + 0.5) / 16, (d2 // 16 + 0.5) / 16], 1)[:, None]
print('one-colour triangles', len(pick), 'off by', np.abs(col[pick] - centre[d2]).mean().round(1))

# ---- the big radiators' own picture coordinates are broken (a row of dots, pulled out lengthways). As photographed
# (NASA GRC-2000-C-00287, iss038e024901): plain white paint, a dotted row of fasteners along each long edge.
rad = np.isin(O, [i for i, x in enumerate(objs) if x in ('S1_Radiator', 'P1_Radiator')]) & ((area > 0.2) | (np.ptp(U, axis=1).min(1) < 0.002))
W = 512
white = np.full((W, W, 3), (214, 214, 210), np.float32)
white += ndimage.gaussian_filter(rng.normal(size=(W, W)), 14)[..., None] * 60
white[:, :3] = white[:, -3:] = (150, 150, 148)
for e in (14, W - 15):
    for y in range(6, W, 12):
        white[y:y + 3, e - 1:e + 2] = (176, 176, 173)
Image.fromarray(np.clip(white, 0, 255).astype(np.uint8)).save(f'{out}/tex/radiator_c.png')
sets.append(dict(key=('radiator',), name='radiator', diffuse='radiator_c', normal=None, orm=None, cut=False))
S[rad] = len(sets) - 1
# one picture to a panel: 3.59 m across (x), and along the way it unfolds
ids = np.flatnonzero(rad)
q, inv = np.unique(np.round(P[ids].reshape(-1, 3) / 0.01).astype(int), axis=0, return_inverse=True)
inv = inv.reshape(-1, 3)
_, lb = connected_components(coo_matrix((np.ones(len(ids) * 2), (np.r_[inv[:, 0], inv[:, 1]], np.r_[inv[:, 1], inv[:, 2]])), (len(q), len(q))), directed=False)
for l in np.unique(lb[inv[:, 0]]):
    t = ids[lb[inv[:, 0]] == l]
    for ax in range(3):                  # its faces, each laid flat
        f = t[np.abs(gn[t]).argmax(1) == ax]
        if len(f):
            uv = P[f][..., [1 if ax == 0 else 0, 1 if ax == 2 else 2]]
            lo_, hi_ = uv.reshape(-1, 2).min(0), uv.reshape(-1, 2).max(0)
            V[f] = (uv - lo_) / np.maximum(hi_ - lo_, 1e-3)
print('radiator triangles', rad.sum(), 'panels', len(np.unique(lb[inv[:, 0]])))

# ---- cells
C = 9.0
c = P.mean(1)
ix, iz = np.floor((c[:, 0] + C / 2) / C).astype(int), np.floor((c[:, 2] + C / 2) / C).astype(int)
# A wing, or a radiator, is a single piece.
whole = np.isin(G, [i for i, p in enumerate(parts) if p.get('kind') in ('wing', 'radiator')])
ix[whole] = iz[whole] = 0
cells, cell = np.unique(np.stack([G, ix, iz], 1), axis=0, return_inverse=True)
cell = cell.ravel()
order = np.lexsort((S, cell))
P, N, V, S, O, G, cell, area, gn = (x[order] for x in (P, N, V, S, O, G, cell, area, gn))
runs = []
edge = np.flatnonzero(np.r_[True, (np.diff(cell) != 0) | (np.diff(S) != 0), True])
for s, e in zip(edge[:-1], edge[1:]):
    runs.append(dict(cell=int(cell[s]), set=int(S[s]), start=int(s), count=int(e - s)))
with open(out + '/soup.bin', 'wb') as f:
    for x in (P, N, V):
        f.write(x.reshape(len(x), -1).astype(np.float32).tobytes())
json.dump(dict(tris=len(P), parts=parts, runs=runs, cells=cells.tolist(), sets=[{k: v for k, v in s.items() if k != 'key'} for s in sets]), open(out + '/soup.json', 'w'))
print('tris', len(P), 'cells', len(cells), 'runs', len(runs), 'sets', len(sets))

# ---- where there is anything
def points(step, P, area):
    n = np.maximum(1, np.ceil(np.sqrt(2 * area) / step)).astype(int)
    e = np.linalg.norm(np.stack([P[:, 1] - P[:, 0], P[:, 2] - P[:, 1], P[:, 0] - P[:, 2]]), axis=2).max(0)
    n = np.maximum(n, np.ceil(e / step).astype(int))
    for q in np.unique(n):
        t = P[n == q]
        i, j = np.meshgrid(np.arange(q + 1), np.arange(q + 1), indexing='ij')
        w = (i + j) <= q
        u, v = i[w] / q, j[w] / q
        for s in range(0, len(t), max(1, 4000000 // len(u))):
            p = t[s:s + max(1, 4000000 // len(u))]
            yield (p[:, None, 0] + u[None, :, None] * (p[:, None, 1] - p[:, None, 0]) + v[None, :, None] * (p[:, None, 2] - p[:, None, 0])).reshape(-1, 3)
def grid(h, k):
    lo = np.floor(P[k].reshape(-1, 3).min(0)) - 3
    hi = np.ceil(P[k].reshape(-1, 3).max(0)) + 3
    B = np.zeros(np.ceil((hi - lo) / h).astype(int), bool)
    for p in points(h * 0.6, P[k], area[k]):
        q = ((p - lo) / h).astype(int)
        B[q[:, 0], q[:, 1], q[:, 2]] = True
    return lo, B
lo, B = grid(0.15, slice(None))
B.astype(np.uint8).tofile(out + '/voxels.bin')
box = dict(lo=lo.tolist(), voxel=0.15, voxels=list(B.shape))
# how far the nearest solid is: the station that stays still, then each part that turns, as it lies at rest
H = 0.25
raw, solids = b'', []
for i in range(len(parts)):
    lo, B = grid(H, G == i)
    D = ndimage.distance_transform_edt(~B, sampling=H)
    lab, _ = ndimage.label(D > 0.30)
    inside = (lab != lab[0, 0, 0]) & ~B & (D > 0.30)
    D = np.maximum(0, ndimage.distance_transform_edt(~(B | inside), sampling=H) - H / 2)
    solids.append(dict(part=i, lo=lo.tolist(), size=list(D.shape), at=len(raw)))
    raw += np.minimum(255, np.round(D * 100)).astype(np.uint8).transpose(2, 1, 0).tobytes()
open(out + '/sdf.bin', 'wb').write(gzip.compress(raw, 9))
json.dump(dict(**box, step=H, solids=solids), open(out + '/grid.json', 'w'))
print('solids', [x['size'] for x in solids], len(raw))

# ---- handrails
rails = []
pat = re.compile(r'hand ?_?(rail|hold)|HandRail', re.I)
for i, n in enumerate(objs):
    if not pat.search(n) or 'standoff' in n.lower() or 'offset' in n.lower():
        continue
    t = P[O == i]
    if not len(t):
        continue
    q, inv = np.unique(np.round(t.reshape(-1, 3) / 0.002).astype(int), axis=0, return_inverse=True)
    inv = inv.reshape(-1, 3)
    m = len(q)
    r, c2 = np.r_[inv[:, 0], inv[:, 1]], np.r_[inv[:, 1], inv[:, 2]]
    _, lb = connected_components(coo_matrix((np.ones(len(r)), (r, c2)), (m, m)), directed=False)
    for l in range(lb.max() + 1):
        v = q[lb == l] * 0.002
        rails.append((v, n))
# pieces of one rail (its bar, its feet) are put back together
boxes = np.array([np.r_[v.min(0) - 0.02, v.max(0) + 0.02] for v, _ in rails])
n = len(rails)
hit = (boxes[:, None, :3] <= boxes[None, :, 3:]).all(2) & (boxes[None, :, :3] <= boxes[:, None, 3:]).all(2)
_, lb = connected_components(coo_matrix(hit), directed=False)
R, whose = [], []
for l in range(lb.max() + 1):
    ids = np.flatnonzero(lb == l)
    # a chain of rails that only touch end to end stays several rails
    groups = [ids] if np.ptp(np.concatenate([rails[i][0] for i in ids]), axis=0).max() < 2.2 else [[i] for i in ids]
    for gp in groups:
        v = np.concatenate([rails[i][0] for i in gp]); ctr = v.mean(0)
        w, E = np.linalg.eigh(np.cov((v - ctr).T) if len(v) > 3 else np.eye(3))
        s = (v - ctr) @ E[:, 2]
        if np.ptp(s) < 0.12:
            continue
        mid = ctr
        whose.append(int(part[objs.index(rails[gp[0]][1])]))
        R.append([*(mid + E[:, 2] * (s.min() + 0.03)), *(mid + E[:, 2] * (s.max() - 0.03))])
R = np.round(np.array(R), 3)
whose = np.array(whose)
L = np.linalg.norm(R[:, 3:] - R[:, :3], axis=1)
print('rails', len(R), 'length', np.percentile(L, [0, 25, 50, 75, 100]).round(2), 'total m', L.sum().round())
json.dump([[*r, int(w)] for r, w in zip(R.tolist(), whose)], open(out + '/rails.json', 'w'), separators=(',', ':'))

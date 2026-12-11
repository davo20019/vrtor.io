"""Second pass over the packed tiers, from the packs themselves. Run once, after pack.py; rewrites apps/brain/public/cells/{near,mid,far}.bin

1. Cell bodies of the neurons people visit are skinned again: the scan's own surface has slits and inner walls where its pieces were joined.
   The mid tier then borrows those bodies.
2. Fewer triangles where the shape hardly changes. Thin branches are fattened while they are measured, so a branch loses rings along its length
   and never its thickness. In mid and far, separate twigs (spines) too short to make out are left to the near tier."""
import gzip, json, os, struct, numpy as np, meshoptimizer as mo, scipy.sparse as sp, scipy.sparse.csgraph as cg
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from meshing import normals, smooth, volume
from pack import OUT, write, code, vertices
ERR = {'near': (.2, .2), 'mid': (1.2, .8), 'far': (1.8, .6)}   # how far a surface may move (um): vessels, cells
FAT = {'near': .6, 'mid': 2.4, 'far': 3.0}                        # the least half-width while measuring (glia: less, so their twigs thin out)
SHORT = {'near': 0, 'mid': 3.6, 'far': 4.}; HAIR = .25
BODY = 28.0
def read(t):
    b = gzip.open(f'{OUT}/{t}.bin').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); d = b[4 + n:]; tiles = []
    for q in h['tiles']:
        v = np.asarray(mo.decode_vertex_buffer(q['nv'], 16, d[q['v'][0]:sum(q['v'])])).view('u1').reshape(-1, 16).copy(); f = np.asarray(mo.decode_index_buffer(q['ni'], 4, d[q['i'][0]:sum(q['i'])])).view('u4').reshape(-1, 3).astype('i8')
        p = v[:, :6].copy().view('<u2') / 65535 * q['s'] + q['lo']
        tiles.append(dict(q=tuple(q['q']), p=p, f=f, n=v[:, 8:11].view('i1') / 127., d=v[:, 6:8].copy().view('<u2')[:, 0] * .05, k=v[:, 11].astype(int), r=v[:, 12] / 30., c=v[:, 13].astype(int)))
    return h['tile'], tiles
KEYS = ('p', 'n', 'd', 'k', 'r', 'c')
def add(a, b):
    f = np.concatenate([a['f'], b['f'] + len(a['p'])]); a.update({x: np.concatenate([a[x], b[x]]) for x in KEYS}); a['f'] = f
def gather(tiles, keep):
    """One mesh of the triangles that `keep(tile)` marks."""
    out = None
    for t in tiles:
        m = keep(t)
        if not m.any(): continue
        u, i = np.unique(t['f'][m], return_inverse=True); part = {x: t[x][u] for x in KEYS}; part['f'] = i.reshape(-1, 3)
        if out is None: out = part
        else: add(out, part)
    return out
def spread(tiles, T, mesh, make=False):
    """Deals a mesh's triangles out to the tiles their middles fall in."""
    by = {t['q']: t for t in tiles}; key = np.floor(mesh['p'][mesh['f']].mean(1)[:, :2] / T).astype(int); u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    for j, q in enumerate(u):
        t = by.get(tuple(q.tolist()))
        if t is None: continue
        w, i = np.unique(mesh['f'][inv == j], return_inverse=True); part = {x: mesh[x][w] for x in KEYS}; part['f'] = i.reshape(-1, 3); add(t, part)
def skin(m, at, h=.22, R=BODY + 4, shut=3):
    """The outside of a mesh with slits: its surface thickened till the slits close, filled, and worn back."""
    a, b, c = (m['p'][m['f'][:, k]] - at for k in range(3)); n = np.maximum(1, np.ceil(np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2 / h ** 2 * 6)).astype(int); rng = np.random.default_rng(0)
    i = np.repeat(np.arange(len(a)), n); s, t = rng.random((2, len(i))); fl = s + t > 1; s[fl], t[fl] = 1 - s[fl], 1 - t[fl]
    x = np.concatenate([a, b, c, a[i] + (b - a)[i] * s[:, None] + (c - a)[i] * t[:, None]]); g = np.round((x + R) / h).astype(int); N = int(2 * R / h) + 1
    g = g[((g >= 0) & (g < N)).all(1)]; shell = np.zeros((N,) * 3, bool); shell[tuple(g.T)] = True
    away = nd.distance_transform_edt(~shell)
    def fill(r):
        x = away <= r + .3
        for ax in range(3):      # branches cut by the box are capped
            for e in (0, -1): s_ = [slice(None)] * 3; s_[ax] = e; x[tuple(s_)] = nd.binary_fill_holes(x[tuple(s_)])
        return x, nd.binary_fill_holes(x)
    # Wide tears first: closed thickly, only to learn what's deep inside.
    solid = fill(shut)[1]
    for r in (6, 9, 12):
        x, y = fill(r); solid |= nd.distance_transform_edt(y) > r + 1
    solid = nd.binary_fill_holes(solid); solid = nd.distance_transform_edt(solid) > shut
    f_ = nd.gaussian_filter(solid.astype('f4'), .9); g2 = nd.gaussian_filter(solid.astype('f4'), 2.2); w = np.clip((nd.uniform_filter(solid.astype('f4'), 11) - .4) / .3, 0, 1); f_ = f_ * (1 - w) + g2 * w
    v, f, _, _ = marching_cubes(f_, .42); v = v * h - R; l = np.linalg.norm(v, axis=1)
    if volume(v, f) < 0: f = f[:, ::-1]
    v = smooth(v, f, 12); N_ = normals(v, f)
    for _ in range(3):
        q = np.zeros_like(N_)
        for k in range(3):
            for j in range(3): q[:, j] += np.bincount(f[:, k], N_[f].sum(1)[:, j], len(v))
        N_ = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
    f = f[np.linalg.norm(v[f].mean(1), axis=1) < BODY + .5]; v = v + at; j = cKDTree(m['p']).query(v, workers=-1)[1]
    f = simplify(v, f, .06, True); u, i = np.unique(f, return_inverse=True); return dict(p=v[u], f=i.reshape(-1, 3), n=N_[u], d=m['d'][j][u], k=m['k'][j][u], r=m['r'][j][u], c=m['c'][j][u])
def twigs(t, f, tier):
    p = t['p']; n = len(p); g = sp.coo_matrix((np.ones(len(f) * 2), (f[:, [0, 1]].ravel(), f[:, [1, 2]].ravel())), (n, n)); l = cg.connected_components(g, False)[1][f[:, 0]]
    k = l.max() + 1; lo = np.full((k, 3), 1e9); hi = -lo; r = np.zeros(k)
    for j in range(3): np.minimum.at(lo, l, p[f[:, j]]); np.maximum.at(hi, l, p[f[:, j]]); np.maximum.at(r, l, t['r'][f[:, j]])
    return ((np.linalg.norm(hi - lo, axis=1) > SHORT[tier]) | (r > HAIR))[l]
def simplify(p, f, err, lock):
    ix = np.ascontiguousarray(f, 'u4').ravel(); o = np.zeros(ix.size, 'u4')
    m = mo.simplify(o, ix, np.ascontiguousarray(p, 'f4'), target_index_count=3, target_error=err, options=mo.SIMPLIFY_ERROR_ABSOLUTE | (mo.SIMPLIFY_LOCK_BORDER if lock else 0))
    return o[:m].reshape(-1, 3).astype('i8')
def bodies():
    cells = {c['id']: c for c in json.load(open(f'{OUT}/cells.json'))}; tier = {t: read(t) for t in ('near', 'mid', 'far')}
    T, near = tier['near']; inner = {t['q'] for t in near}; done = []
    for c in cells.values():
        at = np.array(c['at'])
        if c['kind'] not in ('pyramidal', 'interneuron', 'spiny') or any(tuple(np.floor((at[:2] + [x, y]) / T).astype(int).tolist()) not in inner for x in (-17, 17) for y in (-17, 17)): continue
        m = gather(near, lambda t: (t['k'][t['f'][:, 0]] == c['id']) & (np.linalg.norm(t['p'][t['f']].mean(1) - at, axis=1) < 62))
        if m is None: continue
        new = skin(m, at)
        for name in ('near', 'mid'):
            for t in tier[name][1]:
                cut = (t['k'][t['f'][:, 0]] == c['id']) & (np.linalg.norm(t['p'][t['f']].mean(1) - at, axis=1) < BODY); t['f'] = t['f'][~cut]
            spread(tier[name][1], tier[name][0], new)
        done.append((c['id'], len(m['f']), len(new['f'])))
    print('bodies', done)
    # Trunks in the mid tier, where the near tier has them whole.
    n_ids = {int(k) for t in near for k in np.unique(t['k'])} & {i for i, c in cells.items() if c['kind'] in ('pyramidal', 'interneuron', 'spiny')}; n_ids = np.array(sorted(n_ids))
    for t in tier['mid'][1]:
        if t['q'] in inner: t['f'] = t['f'][~(np.isin(t['k'][t['f'][:, 0]], n_ids) & (t['r'][t['f']].min(1) > .5))]
    spread(tier['mid'][1], tier['mid'][0], gather(near, lambda t: np.isin(t['k'][t['f'][:, 0]], n_ids) & (t['r'][t['f']].max(1) > .45)))
    return tier
def thin(tier):
    glia = np.array([c['id'] for c in json.load(open(f'{OUT}/cells.json')) if c['kind'] in ('astrocyte', 'microglia', 'oligo')])
    for name, (T, tiles) in tier.items():
        head = {'tile': T, 'tiles': []}; blobs = []; off = 0; was = now = 0; pad = lambda b: b + b'\0' * (-len(b) % 4)
        for t in sorted(tiles, key=lambda t: t['q']):
            f = t['f']; was += len(f); ves = t['k'] == 255; g = ves[f[:, 0]]
            if SHORT[name]: f = f[g | twigs(t, f, name)]; g = ves[f[:, 0]]
            fat = t['p'] + t['n'] * np.where(ves, 0, np.maximum(0, np.where(np.isin(t['k'], glia), FAT[name] * .4, FAT[name]) - t['r']))[:, None]; e = ERR[name]; gl = np.isin(t['k'][f[:, 0]], glia)
            f = np.concatenate([simplify(x, f[m], z, lock) for x, m, z, lock in ((t['p'], g, e[0], True), (fat, ~g & gl, e[1], False), (fat, ~g & ~gl, e[1] if name != 'near' else .09, False)) if m.any()])
            w, i = np.unique(f, return_inverse=True); p = t['p'][w]; lo = p.min(0); s = float((p.max(0) - lo).max())
            ve, ie, nv, ni = code(vertices(p, t['n'][w], t['d'][w], t['k'][w], t['r'][w], t['c'][w], lo, s), i.reshape(-1, 3))
            head['tiles'].append(dict(q=t['q'], lo=[round(float(x), 4) for x in lo], s=round(s, 4), hi=[round(float(x), 2) for x in p.max(0)], nv=nv, ni=ni, v=[off, len(ve)], i=[off + len(pad(ve)), len(ie)]))
            blobs += [pad(ve), pad(ie)]; off += len(pad(ve)) + len(pad(ie)); now += ni // 3
        print(name, was, '->', now, 'triangles', round(write(f'{OUT}/{name}.bin', head, blobs) / 1e6, 2), 'MB')
if __name__ == '__main__': thin(bodies())

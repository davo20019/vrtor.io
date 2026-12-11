"""Each cell at three levels of detail, in the place's frame. -> work/tiers/<seg>.npz
near: about 0.13 um from the scan's surface, only round the place people visit; mid: about 0.33 um, everywhere; far: tubes along the skeleton.
Glia (astrocytes, microglia, oligodendrocytes) are a cell body from the scan's labels with tubes along the scan's skeleton: their sheets are too thin to
simplify without falling to shards."""
import json, os, sys, struct, gzip, numpy as np
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool
from scipy.spatial import cKDTree
import h01, frame
from meshing import *
from remesh import remesh
W = os.environ.get('WORK', '/private/tmp/claude-501/s/211242332978/scratchpad/brain/work')
ZONE = np.array([300.0, 180.0])
os.makedirs(W + '/tiers', exist_ok=True)
META = {}
GLIA = ('astrocyte', 'microglia', 'oligo')
def skeleton(c):
    fn = f"{W}/skel/{c['seg']}.npz"
    if not os.path.exists(fn): return dict(v=np.array([c['um']]), r=np.array([3.0]), d=np.zeros(1), pred=np.array([-1]), c=np.array([1]))
    z = np.load(fn); return {k: z[k] for k in z.files}
def attributes(p, sk):
    """For points in the place's frame: thickness, distance along the branches from the cell body, class."""
    q = frame.to_place(sk['v']); _, j = cKDTree(q).query(p, workers=2)
    off = np.linalg.norm(p - q[j], axis=1)
    return np.minimum(off, sk['r'][j] * 1.3), sk['d'][j], sk['c'][j]
def tubes(sk, soma, least=7.0, tol=1.6, sides=3, fat=.8, thin=.08, most=4):
    """Branches as thin prisms: walks from every tip to the cell body, keeps runs longer than `least` um."""
    q = frame.to_place(sk['v']); d = sk['d']; pred = sk['pred']; n = len(q); r = sk['r']
    order = np.argsort(d); height = np.zeros(n); tip = np.arange(n)      # the farthest point beyond each node
    step = np.zeros(n); ok = pred >= 0; step[ok] = np.linalg.norm(q[ok] - q[pred[ok]], axis=1)
    for i in order[::-1]:
        p = pred[i]
        if p >= 0 and height[i] + step[i] > height[p]: height[p] = height[i] + step[i]; tip[p] = tip[i]
    runs = []; used = np.zeros(n, bool)
    starts = [order[0]] + [i for i in order if pred[i] >= 0 and tip[pred[i]] != tip[i] and height[i] + step[i] > least]
    chain = {}
    for i in order:
        if pred[i] >= 0 and tip[pred[i]] == tip[i]: chain[pred[i]] = i
    V = []; F = []; R = []; D = []; C = []; base = 0
    for s in starts:
        path = [pred[s]] if pred[s] >= 0 else []
        i = s; path.append(i)
        while i in chain: i = chain[i]; path.append(i)
        P = q[path]
        # Long gaps in the skeleton are breaks in the scan's tracing, not branches.
        keep = [0]; stack = [(0, len(P) - 1)]; mark = {0, len(P) - 1}
        while stack:
            a, b = stack.pop()
            if b - a < 2: continue
            ab = P[b] - P[a]; L = np.linalg.norm(ab) + 1e-9; t = np.clip(((P[a + 1:b] - P[a]) @ ab) / L ** 2, 0, 1)
            e = np.linalg.norm(P[a + 1:b] - P[a] - t[:, None] * ab, axis=1); k = e.argmax()
            if e[k] > tol: m = a + 1 + k; mark.add(m); stack += [(a, m), (m, b)]
        idx = sorted(mark)
        if len(idx) < 2: continue
        # Walking radius: the median of the stretch, so a spine or a knot doesn't swell the tube.
        rad = np.array([np.median(r[path[max(0, k - 12):k + 13]]) for k in idx]); rad = np.clip(rad * fat, thin, most)
        X = P[idx]; T = np.gradient(X, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        ref = np.array([0, 0, 1.0]) if abs(T[:, 2]).mean() < .8 else np.array([0, 1.0, 0])
        A = np.cross(T, ref); A /= np.linalg.norm(A, axis=1, keepdims=True) + 1e-9; B = np.cross(T, A)
        for k in range(sides):
            a = 2 * np.pi * k / sides; V.append(X + (A * np.cos(a) + B * np.sin(a)) * rad[:, None])
        m = len(X)
        for k in range(sides):
            k2 = (k + 1) % sides; a = np.arange(m - 1) + k * m + base; b = np.arange(m - 1) + k2 * m + base
            gap = np.linalg.norm(X[1:] - X[:-1], axis=1) < 1e9
            F.append(np.stack([a, a + 1, b], 1)); F.append(np.stack([b, a + 1, b + 1], 1))
        base += m * sides
        pi = [path[k] for k in idx]
        for _ in range(sides): R.append(rad); D.append(d[pi]); C.append(sk['c'][pi])
    if not V: return None
    return np.concatenate(V), np.concatenate(F), np.concatenate(R), np.concatenate(D), np.concatenate(C)
def pack(c, parts):
    out = {}
    for name, (v, f, r, d, k, *n) in parts.items():
        out[name + '_v'] = v.astype('f4'); out[name + '_f'] = f; out[name + '_n'] = (n[0] if n else normals(v, f)).astype('f4'); out[name + '_r'] = r.astype('f4'); out[name + '_d'] = d.astype('f4'); out[name + '_c'] = k.astype('i1')
    np.savez(f"{W}/tiers/{c['seg']}.npz", **out)
def right_way_out(v, f): return f if volume(v, f) > 0 else f[:, ::-1]
def one(c):
    fn = f"{W}/tiers/{c['seg']}.npz"
    if os.path.exists(fn): return c['seg'], None
    if c['kind'] in GLIA:
        try: return glia(c)
        except Exception as e: return c['seg'], 'FAILED ' + repr(e)
    M = META.setdefault(c['vol'], None) or META.__setitem__(c['vol'], h01.Meshes(c['vol'])) or META[c['vol']]
    got = M.get(c['seg'], 2)
    if got is None: return c['seg'], 'no mesh'
    v, f = drop_bits(*got, 60); v = frame.to_place(v); f = right_way_out(v, f); inner = (np.abs(v[:, :2]) < ZONE).all(1).any()
    v, f = remesh(v, f, .2 if inner else .27); v = smooth(v, f, 6); f = right_way_out(v, f); tree = cKDTree(v); N = normals(v, f)
    nf = np.zeros_like(N)
    for _ in range(3):   # light falls on a rounder cell than the triangles make
        nf[:] = 0
        for k in range(3):
            for q in range(3): nf[:, q] += np.bincount(f[:, k], N[f].sum(1)[:, q], len(v))
        N = nf / np.maximum(np.linalg.norm(nf, axis=1, keepdims=True), 1e-9)
    lit = lambda a: N[tree.query(a[0])[1]]
    sk = skeleton(c); parts = {}; n = [len(f)]
    en, em = .13, .3
    if inner:
        a = simplify(v, f, en); m = (np.abs(a[0][a[1]].mean(1)[:, :2]) < ZONE).all(1); a = compact(a[0], a[1][m])
        if len(a[1]): parts['near'] = (*a, *attributes(a[0], sk), lit(a)); n.append(len(a[1]))
    a = simplify(v, f, em); parts['mid'] = (*a, *attributes(a[0], sk), lit(a)); n.append(len(a[1]))
    # far: the cell body, and tubes
    soma = frame.to_place(np.array(c['um']))
    a = simplify(v, f, .7); near = np.linalg.norm(a[0][a[1]].mean(1) - soma, axis=1) < 17; a = compact(a[0], a[1][near]); far = (*a, *attributes(a[0], sk))
    far = join(far, tubes(sk, soma) if len(sk['v']) > 10 else None)
    parts['far'] = far; n.append(len(far[1])); pack(c, parts)
    os.remove(f"{h01.CACHE}/{c['vol'].replace('/', '_')}_mesh_{c['seg']}_2.npz")
    return c['seg'], n
def join(a, t):
    if t is None: return a
    k = len(a[0]); return (np.concatenate([a[0], t[0]]), np.concatenate([a[1], t[1] + k]), *[np.concatenate([x, y]) for x, y in zip(a[2:], t[2:])])
def body(c):
    """A glial cell's body, from the labels: what's left when everything under about 1.5 um thick is worn away."""
    from scipy import ndimage as nd
    from skimage.measure import marching_cubes
    V = h01.Volume(c['vol']); i = 3; res = np.array(V.info['scales'][i]['resolution']) / 1000; at = np.array(c['um'])   # as scanned, not stretched
    lo = np.floor((at - 10) / res).astype(int); hi = np.ceil((at + 10) / res).astype(int); lo = np.maximum(lo, 0); hi = np.minimum(hi, V.info['scales'][i]['size'])
    # The scan's own label for its body.
    B = h01.Volume('20210601/cell_bodies'); rb = np.array(B.info['scales'][3]['resolution']) / 1000; lb = np.maximum(np.floor((at - 13) / rb).astype(int), 0); hb = np.minimum(np.ceil((at + 13) / rb).astype(int), B.info['scales'][3]['size'])
    m = B.block(3, lb, hb); y = np.round(at / rb).astype(int) - lb; k = np.round(1.5 / rb).astype(int); near = m[tuple(slice(max(0, p - q), p + q + 1) for p, q in zip(y, k))]; near = near[near > 0]
    if len(near):
        ids, n = np.unique(near, return_counts=True); fat = nd.binary_opening(nd.binary_fill_holes(m == ids[n.argmax()]), iterations=2); lo, res = lb, rb
        lab, n = nd.label(fat); size = np.bincount(lab.ravel()); size[0] = 0; fat = lab == size.argmax()
        if size.max() * res.prod() > 25:
            v, f = skin(fat, lo, res); return v, f
    m = V.block(i, lo, hi) == c['seg']; m = nd.binary_fill_holes(m)
    if not m.any(): return None
    for rad in (1.0, .7, .45, .25):
        dt = nd.distance_transform_edt(m, sampling=res); core = dt > rad
        if not core.any(): continue
        fat = m & (nd.distance_transform_edt(~core, sampling=res) < rad + .12); lab, n = nd.label(fat)
        if not n: continue
        size = np.bincount(lab.ravel()); size[0] = 0; fat = lab == size.argmax()
        if fat.sum() * res.prod() > 25: break
    return skin(fat, lo, res)
def skin(fat, lo, res):
    from scipy import ndimage as nd
    from skimage.measure import marching_cubes
    g = nd.gaussian_filter(np.pad(fat.astype('f4'), 3), .3 / res); v, f, _, _ = marching_cubes(g, .5, spacing=res); v = v + (lo - 3 + .5) * res
    v = smooth(frame.to_place(v), f, 14); return v, right_way_out(v, f)
def glia(c):
    sk = skeleton(c); got = body(c)
    if got is None: return c['seg'], 'no body'
    v, f = got; out = {}; k = 1 if c['kind'] == 'astrocyte' else .5; q = 1.9 if k == 1 else 1
    for name, e, kw in (('near', .06, dict(least=3.2 * k * q, tol=.45 * k, sides=3 if k == 1 else 4, fat=1.0, thin=.09, most=1.0)), ('mid', .2, dict(least=6 * k * q, tol=1.0 * k * q, sides=3, fat=1.0, thin=.1, most=1.0)), ('far', .7, dict(least=16 * k * q, tol=2.4 * k * q, sides=3, fat=1.0, thin=.12, most=1.0))):
        a = simplify(v, f, e); a = (*a, np.full(len(a[0]), 2.0), np.zeros(len(a[0])), np.full(len(a[0]), 3)); t = tubes(sk, None, **kw) if len(sk['v']) > 10 else None
        if t is not None: far = cKDTree(v).query(t[0][t[1]].mean(1))[0] > .35; mid = v.mean(0); rad = np.linalg.norm(v - mid, axis=1).mean(); far &= np.linalg.norm(t[0][t[1]].mean(1) - mid, axis=1) > rad * .85; t = (t[0], t[1][far], *t[2:])
        a = join(a, t); F = a[1]
        if name == 'near': F = F[(np.abs(a[0][F].mean(1)[:, :2]) < ZONE).all(1)]
        if not len(F): continue
        u, inv = np.unique(F, return_inverse=True); out[name] = (a[0][u], inv.reshape(-1, 3).astype('i4'), *[x[u] for x in a[2:]])
    pack(c, out); return c['seg'], [len(x[1]) for x in out.values()]
def vessels():
    """Every blood vessel found in the sample."""
    fn = W + '/tiers/1.npz'
    if os.path.exists(fn): return
    M = h01.Meshes('20210601/blood_vessels_segmented'); b = h01.get(M.path + '/0.shard'); keys = []
    nm = 1 << M.sh.s['minishard_bits']; ix = np.frombuffer(b, '<u8', nm * 2).reshape(-1, 2)
    for a, z in ix:
        if a == z: continue
        t = np.frombuffer(gzip.decompress(b[nm * 16 + int(a):nm * 16 + int(z)]), '<u8').reshape(3, -1); keys += np.cumsum(t[0]).tolist()
    V = []; F = []; k = 0
    for s in keys:
        try: v, f = M.get(int(s), 0)
        except Exception as e: print('vessel', s, e); continue
        V.append(v); F.append(f + k); k += len(v)
    v = np.concatenate(V); f = np.concatenate(F); print('vessels', len(keys), len(f))
    v = frame.to_place(v); v, f = remesh(v, right_way_out(v, f), .85, 1.2, .45, 96, 800, 1.5, 0); v = smooth(v, f, 20); f = right_way_out(v, f); parts = {}
    for name, e in (('near', .12), ('mid', .25), ('far', 1.1)):
        a = simplify(v, f, e)
        if name == 'near': m = (np.abs(a[0][a[1]].mean(1)[:, :2]) < ZONE).all(1); a = compact(a[0], a[1][m])
        parts[name] = (*a, np.full(len(a[0]), 3.0), np.zeros(len(a[0])), np.full(len(a[0]), 6)); print(name, len(a[1]))
    pack(dict(seg=1), parts)
if __name__ == '__main__':
    cells = [c for c in json.load(open(W + '/cells.json')) ]
    with Pool(4) as p:
        ves = p.apply_async(vessels)
        tot = {}
        for seg, n in p.imap_unordered(one, cells): print(seg, n, flush=True)
        ves.get()

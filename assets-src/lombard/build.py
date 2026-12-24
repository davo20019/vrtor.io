"""python build.py <research folder> <app public folder>: everything, lit and packed for the headset."""
import sys, os, json, gzip, time, numpy as np, cv2
from scipy.ndimage import map_coordinates, gaussian_filter, minimum_filter, maximum_filter
from shapely.geometry import box
D, OUT = sys.argv[1], sys.argv[2]; sys.path.insert(0, D + '/tools')
import ground, houses, plants, city, street; from mesh import Mesh
AZ, EL = np.radians(112), np.radians(43); SUN = np.array([np.sin(AZ) * np.cos(EL), np.sin(EL), np.cos(AZ) * np.cos(EL)])  # a clear June morning, about half past nine

class Light:
    """Sun and sky reaching a point, marched through the laser survey's own surface; tree crowns are open below."""
    def __init__(s, crowns_from):
        g = np.load(D + '/work/grids.npz'); s.X0, s.Z1 = float(g['X0']), float(g['Z1']); s.g = g['g'].astype('f4'); s.top = np.maximum(g['top'], s.g).astype('f4'); s.top[~np.isfinite(s.top)] = 0; s.shape = s.top.shape; c = crowns_from; s.low = np.where(c, s.g + (s.top - s.g) * .42, -99).astype('f4')
    def hit(s, P, o, d, far, step, tree=1.):
        """1 where the ray from P + o gets clear, down to 0 where it is blocked; crowns let a little through."""
        v = np.ones(len(P), 'f4'); t = .12
        while t < far:
            q = P + o + d * t; i, j = ((s.Z1 - q[:, 2]) / .2).astype(int), ((q[:, 0] - s.X0) / .2).astype(int); k = (i >= 0) & (j >= 0) & (i < s.shape[0]) & (j < s.shape[1]); i, j = np.where(k, i, 0), np.where(k, j, 0); T, Lo = s.top[i, j], s.low[i, j]; b = k & (q[:, 1] < T - .10) & (q[:, 1] > Lo); wood = Lo > 0; v[b & ~wood] = 0; v[b & wood] *= .80 ** tree; t += step * (1 + t * .10)
        return v
    def at(s, P, N, off=.35):
        P, N = P.astype('f4'), N.astype('f4'); o = N * off + np.array([0, .06, 0], 'f4'); sun = np.zeros(len(P), 'f4'); u = np.cross(SUN, [0, 1, 0]); u /= np.linalg.norm(u); w = np.cross(u, SUN)
        for a, b in ((0, 0), (.02, .012), (-.02, .01), (.004, -.022)): d = (SUN + u * a + w * b).astype('f4'); sun += s.hit(P, o, d, 75, .22) / 4
        sky, W = np.zeros(len(P), 'f4'), np.zeros(len(P), 'f4')
        for e in (.22, .62, 1.1):
            for a in np.arange(8 if e < 1 else 4) * (np.pi / (4 if e < 1 else 2)) + e: d = np.array([np.cos(a) * np.cos(e), np.sin(e), np.sin(a) * np.cos(e)], 'f4'); c = np.clip(N @ d, 0, 1) * np.cos(e) + .03; sky += s.hit(P, o, d, 24, .5) * c; W += c
        return sun, sky / W

def half(v): return np.clip(np.round(v), 0, 255).astype('u1')

def main():
    t0 = time.time(); m = Mesh(); h = ground.load(D); B = houses.build(D, m, h); g = ground.build(D, m, B); F = city.footprints(D); zone = box(-90, -48, 90, 48); others = [f[0] for f in F if f[0].distance(zone) == 0]; st, inst = plants.build(D, m, g, B, others); h = g['h']; st.update(city.build(D, m, h, B, F)); signs = street.build(D, m, g, h)
    G = np.load(D + '/work/grids.npz'); X0, Z1 = float(G['X0']), float(G['Z1']); mask = np.zeros(G['top'].shape, 'u1')
    for b in [*B, *others]:
        b = b.buffer(.7); [cv2.fillPoly(mask, [np.round(np.c_[(np.array(q.exterior.coords)[:, 0] - X0) / .2, (Z1 - np.array(q.exterior.coords)[:, 1]) / .2]).astype('i4')], 1) for q in getattr(b, 'geoms', [b])]
    L = Light(((G['top'] - G['g']) > 1.3) & (mask == 0)); L.top = np.where((mask == 0) & ((G['top'] - G['g']) < 1.3), L.g, L.top)
    # Ground light: a picture seen from above, 10 cm to the pixel.
    R = .1; x, z = np.meshgrid(np.arange(-100, 100, R) + R / 2, 48 - np.arange(0, 96, R) - R / 2); y = h(x.ravel(), z.ravel()); P = np.c_[x.ravel(), y, z.ravel()]; e = .3; N = np.c_[(h(P[:, 0] - e, P[:, 2]) - h(P[:, 0] + e, P[:, 2])) / (2 * e), np.ones(len(P)), (h(P[:, 0], P[:, 2] - e) - h(P[:, 0], P[:, 2] + e)) / (2 * e)]; N /= np.linalg.norm(N, axis=1)[:, None]; s, a = [np.concatenate(v) for v in zip(*[L.at(p, n, .12) for p, n in zip(np.array_split(P, 8), np.array_split(N, 8))])]
    s, a = cv2.GaussianBlur(s.reshape(x.shape), (0, 0), .9), cv2.GaussianBlur(a.reshape(x.shape), (0, 0), 2); os.makedirs(OUT + '/data', exist_ok=True); cv2.imwrite(OUT + '/data/ground-light.png', np.dstack([np.zeros_like(s), a * 255, s * 255]).astype('u1')); print('ground light', round(time.time() - t0), 's')
    blob, patches, off, tris = [], [], 0, {}
    for (mat, i, j), (P, N, U, C, I) in m.merged().items():
        far = mat in ('land', 'landfar', 'citytree', 'city', 'cityroof', 'plain'); near = (np.abs(P[:, 0]) < 150) & (np.abs(P[:, 2]) < 120); s, a = np.ones(len(P), 'f4'), np.ones(len(P), 'f4')
        if near.any():
            if mat in ('leaf', 'foliage', 'hedge'): s[near], a[near] = L.at(P[near], N[near], .25)
            else: s[near], a[near] = [np.maximum(u, v) for u, v in zip(L.at(P[near], N[near], .5), L.at(P[near], N[near], 1.3))]; a[near] = .22 + .78 * a[near]
        if mat in ('leaf', 'foliage', 'hedge'): a = .30 + .7 * a
        lo, hi = P.min(0), P.max(0); sc = np.maximum(hi - lo, 1e-3); v = np.zeros(len(P), [('p', '<u2', 4), ('n', 'i1', 4), ('u', '<f4', 2), ('c', 'u1', 4)]); v['p'][:, :3] = np.round((P - lo) / sc * 65535); v['n'][:, :3] = np.round(N * 127); v['n'][:, 3] = np.round(np.clip(a, 0, 1) * 127); v['u'] = U; v['c'][:, :3] = half(np.sqrt(np.clip(C, 0, 1)) * 255); v['c'][:, 3] = half(s * 255)
        big = len(P) > 65535; ib = I.astype('<u4' if big else '<u2').tobytes(); ib += b'\0' * (-len(ib) % 4); vb = v.tobytes(); blob += [vb, ib]; patches.append(dict(m=mat, o=lo.round(4).tolist(), s=sc.round(5).tolist(), v=len(P), i=I.size, b=int(big), at=off)); off += len(vb) + len(ib); tris[mat] = tris.get(mat, 0) + len(I)
    # Hydrangeas: four bushes and their flower heads, drawn many times.
    protos = []
    for k in range(4):
        for part in ('leaf', 'petal'):
            q = Mesh(); rng = np.random.default_rng(40 + k); plants.hydrangea(q, rng, 0, 0, 0, 1.0, [(1, 1, 1)], 1.0); sel = [v for kk, v in q.merged().items() if kk[0] == part]; o = np.cumsum([0] + [len(v[0]) for v in sel]); P, N, C = [np.concatenate([v[i] for v in sel]) for i in (0, 1, 3)]; I = np.concatenate([v[4] + n for v, n in zip(sel, o)]); protos.append(dict(part=part, k=k, p=P.round(3).ravel().tolist(), n=N.round(2).ravel().tolist(), c=C.round(3).ravel().tolist(), i=I.ravel().tolist()))
    # The same bushes for further off: fewer, larger leaves and each head a plain eight-sided dome.
    for k in range(4):
        rng = np.random.default_rng(40 + k); q = Mesh(); n = 26; a = rng.uniform(0, 2 * np.pi, n); r = np.sqrt(rng.random(n)); C = np.c_[np.cos(a) * r * .5, .62 * np.sqrt(1 - r * r * .8) * rng.uniform(.6, 1, n), np.sin(a) * r * .5]; d = np.c_[np.cos(a) * (.5 + r), rng.uniform(-.1, .4, n), np.sin(a) * (.5 + r)]; d /= np.linalg.norm(d, axis=1)[:, None]; plants.leaf(q, 'leaf', C, d, np.tile([0, 1., 0], (n, 1)), np.full(n, .25), np.full(n, .17), plants.tint(rng, n, (.17, .29, .055)) * (.55 + .5 * C[:, 1:2] / .62))
        for _ in range(6):
            a, r = rng.uniform(0, 2 * np.pi), np.sqrt(rng.random()) * .95; c = np.array([np.cos(a) * r * .55, .65 * np.sqrt(1 - r * r * .8), np.sin(a) * r * .55]); w = np.arange(5) / 5 * 2 * np.pi; P = np.r_[[c + [0, .075, 0]], c + np.c_[np.cos(w) * .09, np.zeros(5), np.sin(w) * .09]]; nn = P - c + [0, .02, 0]; nn /= np.linalg.norm(nn, axis=1)[:, None]; q.add('petal', P, [[0, 1 + i, 1 + (i + 1) % 5] for i in range(5)], None, np.r_[[(.95,) * 3], [(.7,) * 3] * 5], nn)
        for part in ('leaf', 'petal'):
            sel = [v for kk, v in q.merged().items() if kk[0] == part]; o = np.cumsum([0] + [len(v[0]) for v in sel]); P, N, C = [np.concatenate([v[i] for v in sel]) for i in (0, 1, 3)]; I = np.concatenate([v[4] + e for v, e in zip(sel, o)]); protos.append(dict(part=part, k=k, far=1, p=P.round(3).ravel().tolist(), n=N.round(2).ravel().tolist(), c=C.round(3).ravel().tolist(), i=I.ravel().tolist()))
    s, a = L.at(inst[:, :3] + [0, .55, 0], np.tile([0, 1., 0], (len(inst), 1)), .1); inst = np.c_[inst, s, a]
    tw = np.concatenate(plants.TWIGS); ts, ta = L.at(tw[:, :3], tw[:, 3:6], .3); np.concatenate([tw[:, :3], tw[:, 3:7], np.sqrt(tw[:, 7:10]), ts[:, None], .3 + .7 * ta[:, None]], 1).astype('<f4').tofile(OUT + '/data/twigs.bin'); q = Mesh(); plants.sprig(q, np.random.default_rng(2)); v = list(q.merged().values())[0]; protos.append(dict(part='sprig', k=0, p=v[0].round(3).ravel().tolist(), n=v[1].round(2).ravel().tolist(), c=v[3].round(3).ravel().tolist(), i=v[4].ravel().tolist())); print('sprigs', len(tw))
    # Where feet can go: the walking surfaces, and heights on a half-metre grid.
    hx, hz = np.arange(-100, 100.1, .5), np.arange(-48, 48.1, .5); Hg = g['h'](*np.meshgrid(hx, hz))
    # On the steps, your feet stand on the treads as built, not on the survey's slope under them.
    from scipy.spatial import cKDTree; from shapely import contains_xy
    top = np.concatenate([P[N[:, 1] > .85] for (mat, *_), (P, N, *_r) in m.merged().items() if mat in ('stepbrick', 'concrete')]); base = g['h'](top[:, 0], top[:, 2]); top = top[np.abs(top[:, 1] - base) < .9]; top = top[contains_xy(g['steps'].buffer(.1), top[:, 0], top[:, 2])]; tr = cKDTree(top[:, [0, 2]]); gx, gz = np.meshgrid(hx, hz); on = contains_xy(g['steps'].buffer(.55), gx, gz); dd, ii = tr.query(np.c_[gx[on], gz[on]], k=6); ww = 1 / (dd + .15) ** 2; lift = (top[ii, 1] * ww).sum(1) / ww.sum(1); Hg[on] = np.where(dd[:, 0] < 1.2, lift, Hg[on])
    walk = np.zeros((960, 2000), 'u1'); f = lambda p: np.round(np.c_[(np.array(p)[:, 0] + 100) * 10, (48 - np.array(p)[:, 1]) * 10]).astype('i4')
    for v, geo in ((1, g['streets']), (1, g['side']), (1, g['drives']), (2, g['road']), (3, g['steps'])):
        for q in getattr(geo, 'geoms', [geo]):
            if q.geom_type == 'Polygon': cv2.fillPoly(walk, [f(q.exterior.coords)], v)
    cv2.imwrite(OUT + '/data/walk.png', walk * 80); raw = b''.join(blob); open(OUT + '/data/block.bin.gz', 'wb').write(gzip.compress(raw, 9)); meta = dict(sun=SUN.round(4).tolist(), patches=patches, signs=signs, inst=inst.round(3).tolist(), heights=dict(x0=-100, z0=-48, step=.5, nx=len(hx), y=Hg.round(3).ravel().tolist()), centre=g['centre'][::4].round(2).tolist()); open(OUT + '/data/block.json', 'w').write(json.dumps(meta, separators=(',', ':'))); open(OUT + '/data/plants.json', 'w').write(json.dumps(protos, separators=(',', ':')))
    print(st); print('triangles', sum(tris.values()), tris); print('verts', sum(p['v'] for p in patches), 'patches', len(patches), 'raw MB', round(len(raw) / 1e6, 1), {f: round(os.path.getsize(OUT + '/data/' + f) / 1e6, 2) for f in os.listdir(OUT + '/data')}, round(time.time() - t0), 's'); print('instanced triangles', sum(len(p['i']) // 3 * int(((inst[:, 5] == p['k']) & ((p['part'] == 'leaf') | (inst[:, 9] > .5))).sum()) for p in protos if p.get('far')))
main()

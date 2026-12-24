"""The block's ground: brick road, kerbs, steps, driveways, beds and the two cross streets, from the laser survey."""
import json, sys, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, gaussian_filter1d
from shapely.geometry import Polygon, LineString, shape, box
from shapely.ops import unary_union
from mesh import Mesh, cross2

def load(D):
    g = np.load(D + '/work/grids.npz'); X0, Z1 = float(g['X0']), float(g['Z1']); s = gaussian_filter(g['g'].astype('f8'), 1.6)
    def h(x, z):
        x, z = np.broadcast_arrays(np.asarray(x, 'f8'), np.asarray(z, 'f8')); y = map_coordinates(s, [np.atleast_1d((Z1 - z) / .2 - .5), np.atleast_1d((x - X0) / .2 - .5)], order=1, mode='nearest')
        return y if x.ndim else float(y[0])
    return h

def resample(p, n):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; t = np.linspace(0, s[-1], n); return np.c_[np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])]

def build(D, m, buildings):
    h = load(D); plan = json.load(open(D + '/work/plan.json')); paths = json.load(open(D + '/work/paths.json')); R = np.load(D + '/work/road2.npz')
    c, l, r = R['c'], R['l'], R['r']; a = (c[:, 0] > -60) & (c[:, 0] < 54)
    L = np.r_[resample(np.array([(-66.6, -11.2), l[a][0]]), 26)[:-1], l[a], resample(np.array([l[a][-1], (55.9, 9.3), (58.6, 9.3)]), 26)[1:]]
    K = np.r_[resample(np.array([(-64.9, -21.3), (-63.2, -20.2), r[a][0]]), 26)[:-1], r[a], resample(np.array([r[a][-1], (57.6, 2.2), (59.2, 3.2)]), 26)[1:]]
    road = Polygon(np.r_[L, K[::-1]]).buffer(0)
    # The road: rungs from kerb to kerb; u runs along the street in metres, v across it, so the courses follow the curve.
    mid = (L + K) / 2; s = np.r_[0, np.cumsum(np.hypot(*np.diff(mid, axis=0).T))]; k = 7; t = np.linspace(0, 1, k)
    P = L[:, None] * (1 - t)[None, :, None] + K[:, None] * t[None, :, None]; w = np.hypot(*(L - K).T); n = len(L)
    y = gaussian_filter1d(h(P[..., 0], P[..., 1]), 2, axis=0, mode='nearest'); V = np.stack([P[..., 0], y, P[..., 1]], -1)
    du, dv = np.gradient(V, axis=0), np.gradient(V, axis=1); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1)[..., None]; N *= np.sign(N[..., 1:2])
    i, j = np.meshgrid(np.arange(n - 1), np.arange(k - 1), indexing='ij'); q = (i * k + j).ravel(); F = np.r_[np.c_[q, q + k, q + k + 1], np.c_[q, q + k + 1, q + 1]]
    Q = V.reshape(-1, 3)[F]; o = np.cross(Q[:, 2] - Q[:, 0], Q[:, 1] - Q[:, 0])[:, 1]; F[o < 0] = F[o < 0][:, ::-1]
    # Beside the road the survey is hedge and flowers, so kerbs and hedges take the road's own height, easing into the slope.
    from scipy.spatial import cKDTree
    tree, ry, raw = cKDTree(V[..., [0, 2]].reshape(-1, 2)), V[..., 1].ravel(), h
    def h(x, z):
        x, z = np.broadcast_arrays(np.asarray(x, 'f8'), np.asarray(z, 'f8')); p = np.c_[x.ravel(), z.ravel()]; d, i = tree.query(p, k=6); w = 1 / (d + .05) ** 2; near = (ry[i] * w).sum(1) / w.sum(1); t = np.clip((d[:, 0] - .75) / 1.9, 0, 1); t = t * t * (3 - 2 * t); y = near * (1 - t) + np.atleast_1d(raw(x, z)).ravel() * t; return y.reshape(x.shape) if x.ndim else float(y[0])
    m.add('brick', V.reshape(-1, 3), F, np.stack([np.repeat(s[:, None], k, 1), t[None] * w[:, None]], -1).reshape(-1, 2), None, N.reshape(-1, 3))
    drives = {k: shape(v).difference(road.buffer(.002)) for k, v in plan['drives'].items()}; D_ = unary_union(list(drives.values()))
    for k, g in drives.items(): m.floor('asphalt' if k == 'montclair' else 'concrete', g, h, .8, col=(.62, .62, .61) if k == 'montclair' else (.72, .70, .66))
    # Steps: treads and risers where the survey shows a flight, a sloping landing where it is nearly flat.
    walk, count = [], {}
    for name, p in paths.items():
        q = np.array(p['line']); W = p['w']; T = np.gradient(q[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; Nn = np.c_[-T[:, 1], T[:, 0]]
        yy = np.minimum.accumulate(gaussian_filter1d(q[:, 2], 6, mode='nearest')); A, B = q[:, :2] + Nn * W / 2, q[:, :2] - Nn * W / 2; mat = 'stepbrick' if p['mat'] == 'brick' else 'concrete'; col = (1, 1, 1) if mat == 'stepbrick' else (.7, .69, .66)
        walk.append(Polygon(np.r_[A, B[::-1]]).buffer(0)); i0, top, c_ = 0, yy[0], 0
        for i in range(1, len(q)):
            if top - yy[i] >= .165 or i == len(q) - 1:
                a0, b0, a1, b1 = A[i0], B[i0], A[i], B[i]; d = np.hypot(*(q[i, :2] - q[i0, :2])); g = lambda p, y: (p[0], y, p[1])
                m.add(mat, [g(a0, top), g(b0, top), g(b1, top), g(a1, top)], [[0, 2, 1], [0, 3, 2]] if cross2(b0 - a0, a1 - a0) > 0 else [[0, 1, 2], [0, 2, 3]], [(0, 0), (W, 0), (W, d), (0, d)], np.array(col), np.tile([0, 1., 0], (4, 1)))
                n3 = np.array([T[i][0], 0, T[i][1]]); lo = top - .165 if i < len(q) - 1 else yy[i] - .05
                f = np.array([[0, 1, 2], [0, 2, 3]]); v = np.array([g(a1, lo), g(b1, lo), g(b1, top), g(a1, top)]); o = np.cross(v[2] - v[0], v[1] - v[0]) @ n3
                m.add(mat, v, f if o > 0 else f[:, ::-1], [(0, 0), (W, 0), (W, .165), (0, .165)], np.array(col) * .9, np.tile(n3, (4, 1))); top, i0, c_ = lo, i, c_ + 1
                for e in ((a0, a1), (b0, b1)):  # cheek under each tread's side
                    v = np.array([g(e[0], top - .5), g(e[1], top - .5), g(e[1], top + .165), g(e[0], top + .165)]); m.add(mat, np.r_[v, v], [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6]], None, np.array(col) * .8)
        count[name] = c_
    S = unary_union(walk)
    # Hyde and Leavenworth, with their crossings cut into the paving so no paint lies on top of another surface.
    hyde, leav = Polygon([(-100, 48), (-85, 48), (-72, -11), (-66.6, -11.2), (-64.9, -21.3), (-68.5, -26), (-65, -48), (-100, -48)]), Polygon([(66, 48), (66, 20), (60.5, 11), (58.6, 9.3), (59.2, 3.2), (64, 2.4), (66.4, -2), (67.2, -10), (73, -48), (100, -48), (100, 48)])
    streets = unary_union([hyde, leav]).difference(road.buffer(.002)); bars = []
    def ladder(p0, p1, n, ln, wd, turn=0):
        p0, p1 = np.array(p0, 'f8'), np.array(p1, 'f8'); u = (p1 - p0) / np.hypot(*(p1 - p0)); v = np.array([-u[1], u[0]]); v = v * np.cos(turn) + u * np.sin(turn)
        for t in np.linspace(0, 1, n):
            c0 = p0 + (p1 - p0) * t; bars.append(Polygon([c0 - u * wd / 2 - v * ln / 2, c0 + u * wd / 2 - v * ln / 2, c0 + u * wd / 2 + v * ln / 2, c0 - u * wd / 2 + v * ln / 2]))
    ladder((-68.9, -12.7), (-67.9, -21.6), 7, 4.0, .6); ladder((61.1, 10.6), (62.2, 3.9), 6, 4.2, .62); ladder((66.0, -2.0), (76.1, .2), 7, 4.1, .6); ladder((66.6, 15.6), (73.0, 17.0), 5, 4.2, .6)
    paint = unary_union(bars).intersection(streets); m.floor('asphalt', streets.difference(paint), h, 1.5, col=(.40, .40, .41)); m.floor('paint', paint, h, 1.5, col=(.86, .86, .84))
    paved = unary_union([road, D_, S, streets]); block = box(-100, -48, 100, 48); B = unary_union(buildings) if buildings else Polygon()
    corner = [Polygon([(-72, -11), (-67.8, -3.6), (-70.5, -3.4), (-78, 2), (-78, 0)]), Polygon([(59.2, 3.2), (64, 2.4), (66.4, -2), (67, -5.5), (60.4, -5.4), (59.4, 2)])]
    side = unary_union(corner).difference(paved).difference(B); m.floor('concrete', side, h, 1.0, col=(.74, .72, .68)); kerbs = []
    # Kerbs, 15 cm wide and high, where the road meets a bed; none across a driveway.
    for g in (road.buffer(.15, join_style=2).difference(road).difference(D_.buffer(.05)).difference(streets.buffer(.3)).difference(S),): kerbs += [p for p in getattr(g, 'geoms', [g]) if p.area > .05]
    kk = unary_union(kerbs); hk = lambda x, z: h(x, z) + .15; m.floor('concrete', kk, hk, .8, col=(.70, .67, .62))
    for p in kerbs:
        e = np.array(p.exterior.coords); e = e if p.exterior.is_ccw else e[::-1]
        for a0, a1 in zip(e[:-1], e[1:]):
            y0, y1 = h(*a0), h(*a1); d = np.hypot(*(a1 - a0)); m.quad('concrete', (a1[0], y1 - .15, a1[1]), (a0[0], y0 - .15, a0[1]), (a0[0], y0 + .15, a0[1]), (a1[0], y1 + .15, a1[1]), ((0, 0), (d, 0), (d, .3), (0, .3)), (.64, .61, .57))
    beds = block.difference(unary_union([paved, side, kk])).buffer(-.001); m.floor('soil', beds.difference(B.buffer(-.4)), lambda x, z: h(x, z) + .03, 1.0, col=(.30, .24, .18))
    # Banks end in a skirt, so a steep edge above a drive or steps never opens onto the air behind it.
    m.floor('bank', block.difference(B.buffer(-.4)), lambda x, z: h(x, z) - .40, 2.0, col=(.30, .24, .18))  # earth under it all, for any seam between kerb and bed
    inner = beds.buffer(-.10)
    for q in getattr(inner, 'geoms', [inner]):
        for r in (q.exterior, *q.interiors) if q.geom_type == 'Polygon' else ():
            e = np.array(r.segmentize(1.0).coords); y = h(e[:, 0], e[:, 1]) + .03; n = len(e); P = np.c_[np.r_[e[:, 0], e[:, 0]], np.r_[y, y - 2.6], np.r_[e[:, 1], e[:, 1]]]; i = np.arange(n - 1); run = np.r_[0, np.cumsum(np.hypot(*np.diff(e, axis=0).T))]; F = np.r_[np.c_[i, i + 1, i + n + 1], np.c_[i, i + n + 1, i + n]]; t = np.gradient(e, axis=0); nn = np.c_[t[:, 1], 0 * run, -t[:, 0]]; nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-9
            for k in (1, -1): m.add('bank', P, F, np.c_[np.r_[run, run], np.r_[0 * run, 0 * run + 2.6]], (.30, .24, .18), np.r_[nn, nn] * k)
    # Hyde Street: the cable car's two tracks (1.067 m gauge, a slot between the rails) and the yellow line, from the drone map.
    A, E_ = np.array([-87.6, 45.]), np.array([-73.2, -46.]); u = (E_ - A) / np.hypot(*(E_ - A)); w = np.array([-u[1], u[0]]); L_ = np.hypot(*(E_ - A)); tt = np.arange(0, L_, 1.)
    def strip(o, wd, col, mat, lift):
        for t in tt:
            c0, c1 = A + u * t + w * o, A + u * min(t + 1, L_) + w * o; q = [c0 - w * wd, c0 + w * wd, c1 + w * wd, c1 - w * wd]; m.add(mat, [(p[0], float(h(*p)) + lift, p[1]) for p in q], [[0, 1, 2], [0, 2, 3]], None, col, [[0, 1., 0]] * 4)
    for s0 in (-1.75, 1.75):
        for o, wd, col, mat in ((-.533, .045, (.36, .36, .37), 'metal'), (.533, .045, (.36, .36, .37), 'metal'), (0, .035, (.12, .12, .12), 'plain')): strip(s0 + o, wd, col, mat, .022)
    for o in (-.11, .11): strip(o, .05, (.62, .47, .17), 'plain', .022)
    return dict(h=h, road=road, drives=D_, steps=S, beds=beds, streets=streets, side=side, kerbs=kk, centre=np.c_[mid, s], count=count, length=s[-1])

if __name__ == '__main__':
    m = Mesh(); o = build(sys.argv[1], m, []); q = m.merged(); t = {}
    for k, v in q.items(): t[k[0]] = t.get(k[0], 0) + len(v[4])
    print('triangles', t, sum(t.values()), 'patches', len(q)); print('steps', o['count'], 'road', round(o['length'], 1), 'm, beds', round(o['beds'].area), 'm2')
    for k, v in q.items():
        Q = v[0][v[4]]; f = np.cross(Q[:, 2] - Q[:, 0], Q[:, 1] - Q[:, 0]); bad = (np.einsum('ij,ij->i', f, v[1][v[4][:, 0]]) < 0).sum()
        if bad: print('reversed', k, bad, 'of', len(f))

"""Everything beyond the block: real footprints and heights, the hills, the bay and the landmarks on the skyline."""
import json, numpy as np, rasterio, cv2, mapbox_earcut as earcut
from scipy.ndimage import map_coordinates, gaussian_filter
from shapely.geometry import Polygon, box
from shapely.prepared import prep
from shapely.ops import unary_union
from pyproj import Transformer

T = Transformer.from_crs('EPSG:4326', '+proj=aeqd +lat_0=37.80215 +lon_0=-122.41875 +ellps=WGS84 +units=m', always_xy=True)
def L(lon, lat): return T.transform(lon, lat)
from shapely.geometry import Point
WALLS = [(.80, .78, .73), (.86, .85, .82), (.72, .66, .56), (.62, .60, .58), (.70, .72, .66), (.78, .66, .58), (.58, .64, .70), (.84, .78, .64), (.48, .42, .37)]

def dem(f, bbox):
    with rasterio.open(f) as r: a = r.read(1).astype('f8')
    a[~np.isfinite(a) | (a < -50)] = 0; W, S, E, N = bbox; ny, nx = a.shape
    def h(x, z):
        x, z = np.broadcast_arrays(np.asarray(x, 'f8'), np.asarray(z, 'f8')); lon, lat = T.transform(np.atleast_1d(x), np.atleast_1d(z), direction='INVERSE')
        y = map_coordinates(a, [(N - lat) / (N - S) * ny - .5, (lon - W) / (E - W) * nx - .5], order=1, mode='nearest'); return y if x.ndim else float(y[0])
    return h

# The bounds the server really returned: it widens the box asked for to keep pixels square.
MID, FAR = (-122.440, 37.7801, -122.386, 37.8179), (-122.60, 37.645, -122.20, 37.985)

def prism(m, mat, p, y0, y1, col, roof, inset=0):
    a = Polygon(p); p = np.array((a if a.exterior.is_ccw else Polygon(p[::-1])).exterior.coords)[:-1]; q = np.roll(p, -1, 0); d = q - p; l = np.hypot(*d.T); k = l > .05; p, q, d, l = p[k], q[k], d[k], l[k]; n = len(p)
    if n < 3: return
    s = np.r_[0, np.cumsum(l)][:-1]; P = np.stack([np.c_[p[:, 0], np.full(n, y0), p[:, 1]], np.c_[q[:, 0], np.full(n, y0), q[:, 1]], np.c_[q[:, 0], np.full(n, y1), q[:, 1]], np.c_[p[:, 0], np.full(n, y1), p[:, 1]]], 1).reshape(-1, 3)
    N = np.repeat(np.c_[d[:, 1] / l, np.zeros(n), -d[:, 0] / l], 4, 0); i = np.arange(n)[:, None] * 4; U = np.stack([np.c_[s, np.full(n, y0 - y1)], np.c_[s + l, np.full(n, y0 - y1)], np.c_[s + l, np.zeros(n)], np.c_[s, np.zeros(n)]], 1).reshape(-1, 2)
    m.add(mat, P, np.r_[i + [0, 1, 2], i + [0, 2, 3]], U, np.array(col), N); t = earcut.triangulate_float64(p, np.array([n], 'u4')).reshape(-1, 3).astype('i8'); m.add('cityroof', np.c_[p[:, 0], np.full(n, y1), p[:, 1]], t, p, np.array(roof), np.tile([0, 1., 0], (n, 1)))

def grid(m, mat, x, z, H, col, hole=None):
    X, Z = np.meshgrid(x, z); Y = H(X, Z); g = np.gradient(Y, z, x); N = np.stack([-g[1], np.ones_like(Y), -g[0]], -1); N /= np.linalg.norm(N, axis=-1)[..., None]; n = len(x); i, j = np.meshgrid(np.arange(len(z) - 1), np.arange(n - 1), indexing='ij'); cx, cz = (x[j] + x[j + 1]) / 2, (z[i] + z[i + 1]) / 2
    k = np.ones(cx.shape, bool) if hole is None else ~((cx > hole[0]) & (cx < hole[2]) & (cz > hole[1]) & (cz < hole[3])); q = (i * n + j)[k]; m.add(mat, np.stack([X, Y, Z], -1).reshape(-1, 3), np.r_[np.c_[q, q + 1, q + n + 1], np.c_[q, q + n + 1, q + n]], np.stack([X, Z], -1).reshape(-1, 2), col(X, Z).reshape(-1, 3), N.reshape(-1, 3))

def footprints(D):
    out = []
    for r in json.load(open(D + '/raw/footprints.json')):
        try: hg = float(r['hgt_mediancm']) / 100; g0 = float(r['gnd_mincm']) / 100; mx = float(r['hgt_maxcm']) / 100
        except (KeyError, TypeError, ValueError): continue
        for poly in r['shape']['coordinates']:
            p = np.array(poly[0], 'f8')[:-1]; x, z = L(p[:, 0], p[:, 1]); q = Polygon(np.c_[x, z])
            if q.is_valid and q.area > 20: out.append((q, g0, max(hg, 2.5), mx))
    return out

def build(D, m, h, houses, F):
    hm, hf = dem(D + '/raw/dem_mid.tif', MID), dem(D + '/raw/dem_far.tif', FAR); rng = np.random.default_rng(5); im = {n: cv2.cvtColor(cv2.imread(f'{D}/raw/naip_{n}.jpg'), cv2.COLOR_BGR2RGB) / 255. for n in ('mid', 'far')}
    def tex(n, b, blur):
        a = gaussian_filter(im[n], (blur, blur, 0)); W, S, E, N = b
        def f(X, Z): lon, lat = T.transform(X, Z, direction='INVERSE'); c = [(N - lat) / (N - S) * a.shape[0], (lon - W) / (E - W) * a.shape[1]]; return np.clip(np.stack([map_coordinates(a[..., i], c, order=1, mode='nearest') for i in range(3)], -1) ** 2.2 * .9, .01, 1)
        return f
    off = float(np.median([h(x, 0) - hm(x, 0) for x in np.linspace(-60, 55, 12)])); near = lambda x, z: np.where((np.abs(x) < 170) & (np.abs(z) < 140), h(x, z), hm(x, z) + off) - .12
    def edge(X, Z): w = np.clip((np.maximum(np.abs(X) / 170, np.abs(Z) / 140) - .8) / .2, 0, 1); return h(X, Z) * (1 - w) + (hm(X, Z) + off) * w - .05
    ct, cf = tex('mid', MID, 1.5), tex('far', FAR, 1); x0, z0 = L(MID[0], MID[1]); x1, z1 = L(MID[2], MID[3]); x0, z0, x1, z1 = x0 + 20, z0 + 20, x1 - 20, z1 - 20
    grid(m, 'land', np.arange(-180, 181, 5.), np.arange(-160, 161, 4.), edge, ct, (-100, -48, 100, 48)); xs, zs = np.r_[np.arange(-180, x0, -30.)[::-1], np.arange(-160, 181, 20.), np.arange(210, x1, 30.)], np.r_[np.arange(-160, z0, -30.)[::-1], np.arange(-140, 161, 20.), np.arange(190, z1, 30.)]
    # The land meets the bay at sea level: water is a separate plane, so land below it is dropped.
    flat = lambda H: (lambda X, Z: np.where(H(X, Z) < .8, -4., H(X, Z))); grid(m, 'land', xs, zs, flat(lambda X, Z: hm(X, Z) + off * np.exp(-np.hypot(X, Z) / 400)), ct, (-180, -160, 180, 160))
    fx0, fz0 = L(FAR[0], FAR[1]); fx1, fz1 = L(FAR[2], FAR[3]); grid(m, 'landfar', np.arange(fx0 + 200, fx1 - 200, 420.), np.arange(fz0 + 200, fz1 - 200, 420.), flat(hf), cf, (xs[0] + 95, zs[0] + 95, xs[-1] - 95, zs[-1] - 95))
    B = unary_union(houses).buffer(-1.0); Bp = prep(B); n = 0; blk = box(-66, -30, 60, 32)
    for q, g0, hg, mx in F:
        c = q.centroid; d = np.hypot(c.x, c.y)
        if Bp.intersects(q) and q.intersection(B).area > .25 * q.area: continue
        if d > 900 and hg < 9 and rng.random() < .35: continue
        s = q.simplify(.3 if d < 300 else 1.2 if d < 900 else 2.5); s = s if s.geom_type == 'Polygon' and s.area > 15 else q; p = np.array(s.exterior.coords)[:-1]; y = near(p[:, 0], p[:, 1]) if d < 200 else hm(p[:, 0], p[:, 1]) + off * np.exp(-d / 400); lo, up = float(np.min(y)), float(np.median(y)); v = rng.uniform(.88, 1.06)
        if abs(c.x - L(-122.4027, 37.7952)[0]) < 32 and abs(c.y - L(-122.4027, 37.7952)[1]) < 32 and hg > 60: continue
        if np.hypot(c.x - 1134, c.y - 24) < 14: continue
        top = lo + max(hg, 3) + (up - lo) * .5; r = rng.uniform(.30, .72); prism(m, 'city', p, lo - 1.5, top, np.array(WALLS[int(rng.integers(len(WALLS)))]) * .62 * v + np.array((.90, .88, .84)) * .38, (r, r, r * .98)); n += 1
    st = trees(m, rng, lambda x, z: near(x, z) if np.hypot(x, z) < 200 else hm(x, z), im['mid'], houses, F); skyline(m, hm); return dict(buildings=n, offset=round(off, 2))

def trees(m, rng, y, im, houses, F):
    """Street and garden trees beyond the block, where the aerial photograph is green and no house stands."""
    from shapely.strtree import STRtree
    T3 = STRtree([f[0] for f in F]); W, S, E, N = MID; a = gaussian_filter(im, (2, 2, 0)); n = 0; x, z = rng.uniform(-420, 1750, 90000), rng.uniform(-900, 900, 90000); lon, lat = T.transform(x, z, direction='INVERSE'); i, j = ((N - lat) / (N - S) * a.shape[0]).astype(int), ((lon - W) / (E - W) * a.shape[1]).astype(int); ok = (i >= 0) & (j >= 0) & (i < a.shape[0]) & (j < a.shape[1]); x, z, i, j = x[ok], z[ok], i[ok], j[ok]; c = a[i, j]; g = c[:, 1] - (c[:, 0] + c[:, 2]) / 2; coit = np.hypot(x - 1134, z - 24); hill = (coit < 260) & (coit > 24); far = np.hypot(x, z) > 260; ok2 = rng.random(len(x)) < np.where(far, .35, 1); k = (((g > .018) & (c.sum(1) < 1.45) & ok2) | hill) & (np.hypot(x, z) > 150) & ~((x > 60) & (x < 1000) & (np.abs(z - (x - 60) * 0) < 11)) & ~((np.abs(x + 80) < 14)); seen = set(); th = np.arange(5) / 5 * 2 * np.pi
    for X, Z in zip(x[k], z[k]):
        cell = 7 if np.hypot(X, Z) < 700 else 11; key = (cell, int(X // cell), int(Z // cell))
        if key in seen or n >= 5600 and np.hypot(X - 1134, Z - 24) > 260: continue
        if len(T3.query(Point(X, Z).buffer(1.2), predicate='intersects')): continue
        seen.add(key); n += 1; r = rng.uniform(2.2, 4.4) if np.hypot(X - 1134, Z - 24) > 260 else rng.uniform(5.5, 8.5); H = r * rng.uniform(1.5, 2.5); y0 = float(y(X, Z)); R = r * np.array([.6, 1, .5]); Y = y0 + .8 + H * np.array([0, .45, .95]); P = np.array([[X + np.cos(t + q * .4) * R[q] * f, Y[q], Z + np.sin(t + q * .4) * R[q] * f] for q in range(3) for t, f in zip(th, rng.uniform(.8, 1.2, 5))]); u = np.arange(10); w = (u // 5) * 5 + (u + 1) % 5; nn = P - [X, y0 + 1.2 + H * .45, Z]; nn /= np.linalg.norm(nn, axis=1)[:, None]; m.add('citytree', P, np.r_[np.c_[u, w, w + 5], np.c_[u, w + 5, u + 5], [[10, 10 + q, 11 + q] for q in range(1, 4)]], None, np.array((.085, .125, .038)) * rng.uniform(.75, 1.15) * np.repeat([.6, .92, 1.1], 5)[:, None], nn)
    print('city trees', n)

def skyline(m, hm):
    """Landmarks by their published dimensions."""
    c = (.86, .84, .78); y = 143.3 - 64.0; a = np.linspace(0, 2 * np.pi, 25)[:-1]; ring = lambda r: np.c_[1134 + np.cos(a) * r, 23.9 + np.sin(a) * r]  # Coit Tower: 64 m, fluted
    fl = lambda r: np.c_[1134 + np.cos(a) * r * (1 - .05 * (np.arange(24) % 2)), 23.9 + np.sin(a) * r * (1 - .05 * (np.arange(24) % 2))]; prism(m, 'plain', np.array([(1118, 8), (1150, 8), (1150, 40), (1118, 40)]), y - 3, y + 9.5, c, c); prism(m, 'plain', fl(5.6), y + 9.5, y + 55, c, c); prism(m, 'plain', ring(6.0), y + 55, y + 56, c, c); prism(m, 'plain', fl(5.5), y + 56, y + 61, c, c); prism(m, 'plain', ring(4.6), y + 61, y + 64, c, c)
    tx, tz = L(-122.4027, 37.7952); b = float(hm(tx, tz)); w = 26.5  # Transamerica Pyramid: 260 m, base 53 m square, two wings from the 29th floor
    for k in range(4):
        t = k * np.pi / 2 + .17; R = lambda u, v: (tx + u * np.cos(t) - v * np.sin(t), tz + u * np.sin(t) + v * np.cos(t)); p, q = R(-w, -w), R(w, -w); n = np.array([np.sin(t), .115, -np.cos(t)]); m.add('city', [(p[0], b, p[1]), (q[0], b, q[1]), (tx, b + 260, tz)], [[0, 1, 2]], [(0, -260), (2 * w, -260), (w, 0)], np.array((.88, .87, .84)), np.tile(n / np.linalg.norm(n), (3, 1)))
    # Bay Bridge, west span: four towers 160 m tall, two decks, cables sagging between them.
    A, E = np.array(L(-122.3880, 37.7867)), np.array(L(-122.3690, 37.8055)); g = (.50, .52, .53); P = lambda t: A + (E - A) * t; u = (E - A) / np.hypot(*(E - A)); s = np.array([-u[1], u[0]])
    tw = [.13, .37, .63, .87]
    for t in tw:
        for o in (-10, 10): p = P(t) + s * o; m.box('plain', (p[0], 78, p[1]), (6, 160, 6), 0, g)
        for yy in (90, 118, 150): a_, b_ = P(t) - s * 10, P(t) + s * 10; m.tube('plain', [(a_[0], yy, a_[1]), (b_[0], yy, b_[1])], 2.2, 4, g)
    m.tube('plain', [(P(0)[0], 62, P(0)[1]), (P(1)[0], 62, P(1)[1])], 6.5, 4, g); st = [0, *tw, 1]
    for t0, t1 in zip(st[:-1], st[1:]):
        for o in (-10, 10):
            k = np.linspace(0, 1, 13); ya, yb = 158 if t0 else 66, 158 if t1 < 1 else 66; pts = np.array([P(t0 + (t1 - t0) * i) + s * o for i in k]); yy = ya + (yb - ya) * k - (70 if t0 and t1 < 1 else 18) * 4 * k * (1 - k); m.tube('plain', np.c_[pts[:, 0], yy, pts[:, 1]], 1.0, 4, g)

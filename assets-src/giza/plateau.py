"""The ground round the Great Pyramid as it is today, from open data: elevation, satellite colour, ruins, city, roads.
    uv run --with numpy --with scipy --with rasterio --with pyproj --with opencv-python-headless --with pydelatin \
      assets-src/giza/plateau.py
Writes apps/giza/public/site/{near.jpg,far.jpg,site.bin}. Inputs, in assets-src/giza/.cache/plateau (not committed),
are listed with their licences in refs/plateau.md:
  N29_00_E030.tif ... N30_00_E031.tif   Copernicus GLO-30
  B02.tif B03.tif B04.tif               Sentinel-2 L2A, S2C_36RUU_20260328, cut to 299000-344000 E, 3296000-3341000 N
  ISS032-E-9123.jpg                     NASA, from the space station, 2012
  osm.json                              OpenStreetMap, by Overpass
  ms.csv.gz                             Microsoft building footprints, quadkey 122121122
Frame: survey.js's (metres; x east, z north along the pyramid's sides, y = 0 on its pavement, 60.5 m above the sea).
"""
import gzip, json, math, struct
from pathlib import Path
import cv2, numpy as np, rasterio
from pydelatin import Delatin
from pyproj import Transformer
from scipy.ndimage import map_coordinates, gaussian_filter, percentile_filter, minimum_filter, distance_transform_edt, median_filter

HERE = Path(__file__).resolve().parent
CACHE = HERE / '.cache/plateau'
OUT = HERE.parents[1] / 'apps/giza/public/site'
OUT.mkdir(parents=True, exist_ok=True)
PAVEMENT = 60.5            # m above the sea
GROUND = -0.53             # the desert floor at the pyramid's foot (survey.js)

# ---------------------------------------------------------------- the frame
LAT0, LON0 = 29.97917, 31.13421
_a, _f = 6378137.0, 1 / 298.257223563
_e2 = _f * (2 - _f)
_w = math.sqrt(1 - _e2 * math.sin(math.radians(LAT0)) ** 2)
KZ, KX = _a * (1 - _e2) / _w ** 3 * math.pi / 180, _a / _w * math.cos(math.radians(LAT0)) * math.pi / 180
_t = math.radians(3 / 60 + 43 / 3600)   # the sides lie 3'43" anticlockwise of true north
C, S = math.cos(_t), math.sin(_t)
def to_frame(lat, lon):
    e, n = (np.asarray(lon) - LON0) * KX, (np.asarray(lat) - LAT0) * KZ
    return e * C + n * S, -e * S + n * C
def to_ll(x, z):
    return LAT0 + (x * S + z * C) / KZ, LON0 + (x * C - z * S) / KX
def grid(cx, cz, extent, n, nodes=False):
    """Picture-like grid, north row first: n pixel centres across `extent`, or n nodes edge to edge."""
    t = (np.linspace(-.5, .5, n) if nodes else (np.arange(n) + .5) / n - .5) * extent
    return np.meshgrid(cx + t, cz - t)

# ---------------------------------------------------------------- OpenStreetMap
osm = json.load(open(CACHE / 'osm.json'))['elements']
def pts(e): return np.array([to_frame(p['lat'], p['lon']) for p in e['geometry']])
ways = [(e['id'], e.get('tags', {}), pts(e)) for e in osm if e.get('geometry')]
by_id = {i: (t, p) for i, t, p in ways}
def area(p): return .5 * abs(np.dot(p[:, 0], np.roll(p[:, 1], 1)) - np.dot(p[:, 1], np.roll(p[:, 0], 1)))
def mask(polys, cx, cz, extent, n):
    m = np.zeros((n, n), np.uint8)
    for p in polys:
        q = np.stack([(p[:, 0] - cx) / extent + .5, .5 - (p[:, 1] - cz) / extent], 1) * n - .5
        cv2.fillPoly(m, [np.round(q * 16).astype(np.int32)], 255, shift=4, lineType=cv2.LINE_AA)
    return m.astype(np.float32) / 255
fence = by_id[73227488][1]
tags_is = lambda t, **k: any(t.get(a) in b for a, b in k.items())
PYRAMIDS = [('khufu', (0, 0), 230.35, GROUND), ('khafre', (-334.29, -353.97), 215.26, 10.11), ('menkaure', (-574.2, -739.38), 105.5, 12.68)]

# ---------------------------------------------------------------- the city's buildings
def buildings():
    cached = CACHE / 'ms.npy'
    if cached.exists(): return np.load(cached)
    out = []
    for line in gzip.open(CACHE / 'ms.csv.gz', 'rt'):
        k = line.find('[[[')
        lon, lat = (float(v) for v in line[k + 3:k + 80].split(']')[0].split(',')[:2])
        if not (31.07 < lon < 31.21 and 29.94 < lat < 30.03): continue
        g = np.array(json.loads(line)['geometry']['coordinates'][0])
        p = np.stack(to_frame(g[:, 1], g[:, 0]), 1).astype(np.float32)
        (x, z), (w, d), a = cv2.minAreaRect(p)
        out.append((x, z, w, d, math.radians(a), area(p)))
    out = np.array(out, np.float32); np.save(cached, out)
    return out
B = buildings()

# ---------------------------------------------------------------- elevation
def dsm():
    tiles = [[rasterio.open(CACHE / f'N{la}_00_E0{lo}.tif') for lo in (30, 31)] for la in (30, 29)]
    a = np.concatenate([np.concatenate([d.read(1) for d in r], 1) for r in tiles], 0).astype(np.float32)
    t = tiles[0][0].transform
    return a, t
DSM, DT = dsm()
def dsm_at(x, z, order=3):
    lat, lon = to_ll(x, z)
    r, c = (lat - DT.f) / DT.e - .5, (lon - DT.c) / DT.a - .5
    r0, c0 = int(r.min()) - 4, int(c.min()) - 4
    sub = DSM[r0:int(r.max()) + 6, c0:int(c.max()) + 6]
    return map_coordinates(sub, [r - r0, c - c0], order=order, mode='nearest') - PAVEMENT

def smooth(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def built_up(cx, cz, extent, n):
    """How built-up the ground is, 0 to 1, from the footprints outside the site's fence."""
    m = np.zeros((n, n), np.float32)
    c = ((B[:, 0] - cx) / extent + .5) * n; r = (.5 - (B[:, 1] - cz) / extent) * n
    ok = (c >= 0) & (c < n) & (r >= 0) & (r < n)
    np.add.at(m, (r[ok].astype(int), c[ok].astype(int)), B[ok, 5])
    cell = (extent / n) ** 2
    return gaussian_filter(m / cell, 45 / (extent / n)) * (1 - mask([fence], cx, cz, extent, n))

def terrain(cx, cz, extent, n):
    """Bare ground on n x n nodes, north row first. The radar saw roofs and pyramids; take them off."""
    X, Z = grid(cx, cz, extent, n, True); res = extent / (n - 1)
    h = dsm_at(X, Z)
    # The city: streets are the low points.
    k = max(3, int(round(150 / res)) | 1)
    small = cv2.resize(h, None, fx=res / 30, fy=res / 30, interpolation=cv2.INTER_AREA) if res < 30 else h
    low = percentile_filter(small, 15, size=7); low = gaussian_filter(low, 3)
    low = cv2.resize(low, (n, n), interpolation=cv2.INTER_CUBIC)
    city = smooth(.06, .25, built_up(cx, cz, extent, n))
    if extent > 8000:     # the footprints cover only the middle of the far ground; the valley floor stands in for the rest
        city = np.maximum(city, smooth(-25, -33, gaussian_filter(h, 4)))
    h = h * (1 - city) + low * city
    if extent > 8000: return X, Z, gaussian_filter(h, 1)
    # Ruins: the mastabas raise the radar's surface a metre or two; the models stand on the ground between them.
    ruins = [p for _, t, p in ways if t.get('building') in ('ruins', 'temple') or t.get('historic') in ('tomb', 'ruins', 'temple')]
    rm = cv2.dilate(mask([p for p in ruins if 12 < area(p) < 3e3], cx, cz, extent, n), np.ones((5, 5)))
    open_ = gaussian_filter(minimum_filter(gaussian_filter(h, 10 / res), int(40 / res)), 18 / res)
    rs = gaussian_filter(rm, 8 / res)
    h = h * (1 - rs) + (open_ * .5 + h * .5) * rs
    h = gaussian_filter(h, 6 / res)
    # Steepen the escarpment: thirty-metre radar cells spread the cliff over twice its width.
    g = gaussian_filter(h, 24 / res); gz, gx = np.gradient(g, res); slope = np.hypot(gx, gz)
    for _ in range(10):
        s = gaussian_filter(h, 10 / res); lap = cv2.Laplacian(s.astype(np.float64), cv2.CV_64F) / res ** 2
        az, ax = np.gradient(h, res)
        h = h - np.sign(gaussian_filter(lap, 2)) * np.hypot(ax, az) * res * .12 * smooth(.16, .34, slope)
    # Craggy rock where it is steep.
    rng = np.random.default_rng(4)
    crag = sum(gaussian_filter(rng.standard_normal((n, n)), s / res) * s / res * w for s, w in ((14, 2.6), (6, 1.6)))
    h = h + crag * smooth(.22, .5, slope) * .9 + crag * .05
    def settle(h, d, level, inner, outer):
        """Level the ground to `level` within `inner` m of a shape (d: distance from it), easing out by `outer`."""
        k = 1 - smooth(inner, outer, d)
        return h * (1 - k) + level * k
    box = lambda x0, x1, z0, z1: np.maximum(np.maximum(x0 - X, X - x1), np.maximum(z0 - Z, Z - z1))
    sq = lambda c, half: np.maximum(np.abs(X - c[0]), np.abs(Z - c[1])) - half
    # Where the pyramids stood in the radar, the ground comes in from round them.
    hole = np.zeros((n, n), bool)
    for _, c, b, _ in PYRAMIDS: hole |= sq(c, b / 2) < 30
    for i in (198032492, 219797724, 219797726, 25416060, 25416067, 25416093, 73174154):
        c = by_id[i][1].mean(0); hole |= sq(c, 45) < 0
    idx = distance_transform_edt(hole, return_distances=False, return_indices=True)
    fill = h[tuple(idx)]; f2 = fill.copy()
    for _ in range(400): f2 = np.where(hole, cv2.blur(f2, (7, 7)), h)
    h = np.where(hole, f2, h)
    # Khufu's plain: level to the foot of the cliff on the north, as far as the queens' pyramids on the east.
    h = settle(h, sq((0, 0), 115.2), GROUND, 24, 75)
    h = settle(h, box(120, 222, -172, 30), GROUND - .1, 2, 30)
    # Khafre's court is cut into the hill on the north and west: the rock stands up to 8 m above it there.
    d = box(-472, -205, -480, -186); h = settle(h, d, 10.11 - .4, 0, 6)
    h = settle(h, sq((-574.2, -739.4), 53), 12.2, 8, 40)
    # The Sphinx's enclosure, quarried out round it, and the two temples in front: floor about 20 m above the sea.
    h = settle(h, box(283, 372, -462, -404), -40.4, 0, 4)
    h = settle(h, box(364, 440, -520, -380), -41.6, 0, 14)
    h = settle(h, box(400, 480, -520, -360), -42.0, 0, 25)
    # Boat pits, open in the rock.
    for i in (219797716, 219797717):
        p = by_id[i][1]; m = mask([p], cx, cz, extent, n); h = h - 4.5 * (m > .5)
    return X, Z, h

def tin(X, Z, h, err, name):
    d = Delatin(h.astype(np.float32).copy(order='C'), max_error=err)
    v, t = d.vertices, d.triangles
    n = h.shape[0]
    c, r = np.round(v[:, 0]).astype(int), np.round(v[:, 1]).astype(int)
    # Delatin's rows may run either way: read the height back from the grid by its own value.
    if abs(h[r, c] - v[:, 2]).max() > .01: r = n - 1 - r
    assert abs(h[r, c] - v[:, 2]).max() < .01
    print(name, len(v), 'vertices', len(t), 'triangles')
    return np.stack([X[0, c], h[r, c], Z[r, 0]], 1), t.reshape(-1, 3)

NEAR = dict(cx=200., cz=-100., extent=4096.)
FAR = dict(cx=0., cz=0., extent=26000.)


# ---------------------------------------------------------------- the ground's colour
TR = Transformer.from_crs(4326, 32636, always_xy=True)
def sentinel(X, Z):
    """Sentinel-2's surface reflectance, red, green, blue."""
    lat, lon = to_ll(X, Z); e, n = TR.transform(lon, lat); out = []
    for b in ('B04', 'B03', 'B02'):
        with rasterio.open(CACHE / f'{b}.tif') as d: a, t = d.read(1).astype(np.float32), d.transform
        out.append(map_coordinates(a, [(n - t.f) / t.e - .5, (e - t.c) / t.a - .5], order=3, mode='nearest') / 10000)
    return np.clip(np.stack(out, -1), .005, 1).astype(np.float32)
def basis(x, z, deg):
    x, z = x / 6000, z / 6000
    return np.stack([x ** i * z ** j for i in range(deg + 1) for j in range(deg + 1 - i)], -1)
def high(a): a = np.log(a + 20); return a - cv2.GaussianBlur(a, (0, 0), 12)
def register(photo):
    """Where each place in the frame falls in the astronaut's photograph: a polynomial fitted to patches of it matched
    against Sentinel-2, starting from eight points found by eye (frame metres, photograph pixels)."""
    cached = CACHE / 'iss.npz'
    if cached.exists(): z = np.load(cached); return z['c'], int(z['deg'])
    fr = np.array([(0, 0), (344, 3240), (3744, -400), (-3200, -3600), (-1136, 1296), (-520, 1160), (-4096, 1024), (-4400, -2920)], float)
    im = np.array([(2612, 1912), (1404, 2852), (1540, 440), (5000, 1840), (2540, 2720), (2412, 2468), (3620, 3624), (5160, 2400)], float)
    fit = lambda p, q, d: np.linalg.lstsq(basis(p[:, 0], p[:, 1], d), q, rcond=None)[0]
    c, deg, R = fit(fr, im, 1), 1, 8.
    X, Z = np.meshgrid(np.arange(-4796, 5600, R), np.arange(5596, -5200, -R))
    sh = high(sentinel(X, Z)[..., :2].sum(2) * 10000); g = cv2.GaussianBlur(photo, (0, 0), 2)
    for sr, ps, dg in ((50, 40, 2), (22, 32, 3), (12, 28, 4), (8, 24, 4), (6, 24, 5)):
        q = (basis(X, Z, deg) @ c).astype(np.float32)
        w = high(cv2.remap(g, q[..., 0], q[..., 1], cv2.INTER_LINEAR))
        ok = (q[..., 0] > 20) & (q[..., 0] < photo.shape[1] - 20) & (q[..., 1] > 20) & (q[..., 1] < photo.shape[0] - 20)
        P, Q = [], []
        for r in range(ps + sr, X.shape[0] - ps - sr, ps):
            for k in range(ps + sr, X.shape[1] - ps - sr, ps):
                t = w[r - ps:r + ps, k - ps:k + ps]
                if not ok[r - ps:r + ps, k - ps:k + ps].all() or t.std() < .04: continue
                m = cv2.matchTemplate(sh[r - ps - sr:r + ps + sr, k - ps - sr:k + ps + sr], t, cv2.TM_CCOEFF_NORMED)
                _, v, _, l = cv2.minMaxLoc(m)
                if v > .22: P.append((X[r, k] + (l[0] - sr) * R, Z[r, k] - (l[1] - sr) * R)); Q.append(q[r, k])
        P, Q = np.array(P), np.array(Q); keep = np.ones(len(P), bool)
        for _ in range(8):
            c = fit(P[keep], Q[keep], dg); e = np.linalg.norm(basis(P[:, 0], P[:, 1], dg) @ c - Q, axis=1); keep = e < max(4, 2.5 * np.median(e[keep]))
        deg = dg
        print('register', keep.sum(), 'patches, rms', round(float(np.sqrt((e[keep] ** 2).mean())), 2), 'px of about 2 m')
    np.savez(cached, c=c, deg=deg); return c, deg

srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - .055)
def write_jpg(name, rgb, q):
    cv2.imwrite(str(OUT / name), np.clip(srgb(rgb)[..., ::-1] * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_OPTIMIZE, 1, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
    print(name, (OUT / name).stat().st_size // 1024, 'KB', 'mean', rgb.reshape(-1, 3).mean(0).round(3))

def colour():
    X, Z = grid(**NEAR, n=2048)
    base = sentinel(X, Z)
    photo = cv2.cvtColor(cv2.imread(str(CACHE / 'ISS032-E-9123.jpg')), cv2.COLOR_BGR2GRAY).astype(np.float32)
    c, deg = register(photo)
    q = (basis(X, Z, deg) @ c).astype(np.float32)
    w = cv2.remap(photo, q[..., 0], q[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    # Sentinel's colour, the photograph's detail finer than its ten metres. Where the photograph is burnt out white
    # (south-east of Khafre's pyramid) there is no detail to take.
    l = (w + 12) / 255; blur = lambda a: cv2.GaussianBlur(a, (0, 0), 6.5)
    ratio = np.clip(l / np.maximum(blur(l), .02), .3, 2.4) ** .95
    ratio = 1 + (ratio - 1) * (1 - smooth(236, 252, blur(w)))
    ratio /= np.maximum(blur(ratio.astype(np.float32)), .2)
    rgb = base * ratio[..., None]
    # Sentinel's ground has the 2026 pyramids' shadows in it, north of each; the models cast their own.
    for _, (x, z), b, _ in PYRAMIDS:
        d = np.maximum(np.abs(X - x - b * .1), np.abs(Z - z - b * .12)) - b / 2
        k = (1 - smooth(6, 40, d))[..., None]
        ring = (d > 40) & (d < 90)
        rgb = rgb * (1 - k) + np.median(rgb[ring], 0) * np.clip(ratio, .8, 1.2)[..., None] * k
    write_jpg('near.jpg', rgb, 80)
    X, Z = grid(**FAR, n=2048)
    write_jpg('far.jpg', sentinel(X, Z), 74)

# ---------------------------------------------------------------- what stands on it
SKIP = {4420396, 4420397, 4420398, 198032492, 219797724, 219797726, 540058405, 1032709701, 669759808, 219797716, 219797717,
        1151047352, 1232957097, 973626571, 297156339}
def stones():
    """Ruins as [kind, height (dm), x, z, x, z, ... (dm)]: 0 a mastaba or other block of masonry, 1 a ruined temple or
    chapel (outer wall only), 2 a wall along a line, 3 a modern building within the fence."""
    out = []
    near = lambda p: abs(p[:, 0]).max() < 1150 and abs(p[:, 1]).max() < 1300
    for i, t, p in ways:
        if i in SKIP or not near(p) or len(p) < 2: continue
        closed = len(p) > 3 and np.allclose(p[0], p[-1])
        rnd = ((i * 7919) % 997) / 997
        kind = None
        if t.get('barrier') in ('wall', 'retaining_wall') and t.get('natural') != 'cliff':
            h = float(t.get('height', 1.2))
            if i == 510736191: h = 9.      # Wall of the Crow, about 10 m high and 10 m thick
            kind = 2
        elif closed and t.get('building') == 'ruins' or t.get('historic') in ('ruins', 'tomb'):
            if not closed: continue
            a = area(p)
            if a < 8 or a > 6000: continue
            h = np.interp(a, [8, 40, 120, 350, 900, 2500], [.8, 1.3, 2.1, 3.2, 4.4, 5.6]) * (.75 + .5 * rnd)
            h = {73174154: 17.5, 25416060: 22, 25416067: 14, 25416093: 14}.get(i, h)
            kind = 0
        elif t.get('building') == 'temple' or t.get('historic') == 'temple':
            h = {1238523832: 9.5, 1238523833: 6., 97577625: 5., 251168393: 5.5}.get(i, 3.); kind = 1
            if i in (297954353, 297957530): continue      # drawn twice in the map
        elif closed and t.get('building') and area(p) > 25:
            c = p.mean(0)
            if cv2.pointPolygonTest(fence.astype(np.float32), (float(c[0]), float(c[1])), False) < 0: continue
            h = 4. + 3 * rnd; kind = 3
        if kind is None: continue
        if closed: p = p[:-1]
        if kind != 2 or closed:
            s = np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(p[:, 1], np.roll(p[:, 0], -1))
            if s < 0: p = p[::-1]
        q = np.round(p * 10).astype(int)
        if kind == 2 and closed: q = np.vstack([q, q[:1]])
        out.append([kind, int(round(h * 10)), *q.ravel().tolist()])
    return out
def roads():
    """Roads and paths inside the fence, as [width (dm), x, z, ... (dm)]."""
    W = dict(service=60, unclassified=60, residential=70, tertiary=80, secondary=90, footway=25, path=26, track=30, pedestrian=60, steps=30)
    out = []
    for i, t, p in ways:
        if t.get('highway') not in W or 'corridor' in t or 'tunnel' in t: continue
        if abs(p).max(1).min() > 900: continue
        inside = np.mean([cv2.pointPolygonTest(fence.astype(np.float32), (float(a), float(b)), False) >= 0 for a, b in p])
        if inside < .5 or i in (275820764, 1231065626): continue
        w = W[t['highway']]
        if t['highway'] == 'path' and t.get('surface') == 'asphalt': w = 50
        q = np.round(p * 10).astype(int)
        # Paved or merely trodden.
        out.append([w, int(t.get('surface') in ('asphalt', 'concrete') or t['highway'] in ('service', 'unclassified', 'tertiary', 'residential')), *q.ravel().tolist()])
    return out
def city():
    """The nearest buildings as [x, z, w, d, angle, height]: footprints Microsoft's, heights the radar's surface over
    the street, scaled up from its thirty-metre cells and varied a storey or two (estimated)."""
    inside = np.array([cv2.pointPolygonTest(fence.astype(np.float32), (float(x), float(z)), True) for x, z in B[:, :2]]) > -8
    b = B[~inside & (np.hypot(B[:, 0] - 100, B[:, 1]) < 4200)]
    b = b[(b[:, 5] > 45) & (b[:, 5] < 9000) & (np.minimum(b[:, 2], b[:, 3]) > 4)]
    d = np.hypot(b[:, 0] - 100, b[:, 1])
    X, Z = grid(0, 0, 9000, 601); s = dsm_at(X, Z, 1)
    low = gaussian_filter(percentile_filter(s, 12, size=13), 4); up = gaussian_filter(np.maximum(0, s - low), .7)
    at = lambda f, x, z: map_coordinates(f, [(4500 - z) / 15 - .5, (x + 4500) / 15 - .5], order=1, mode='nearest')
    rng = np.random.default_rng(7)
    h = np.clip(at(up, b[:, 0], b[:, 1]) * 1.75 + 4 + rng.normal(0, 2.5, len(b)), 4, 45)
    h = np.where(b[:, 5] < 110, np.minimum(h, 15), h); h = np.round(h / 3.1) * 3.1 + .6
    # All of them by the fence; further off, the tall and the large, which are what shows.
    score = np.where(d < 1100, 10, 0) + np.minimum(h / 12, 3) + np.minimum(b[:, 5] / 400, 2) - d / 900 + rng.uniform(0, 1.2, len(b)) + np.where((b[:, 0] > -900) , .5, -.5)
    k = np.argsort(-score)[:4200]; b, h = b[k], h[k]
    print('city', len(b), 'within', round(float(d[k].max())), 'm; height mean', h.mean().round(1), 'max', h.max())
    return np.round(np.stack([b[:, 0], b[:, 1], b[:, 2] * 10, b[:, 3] * 10, b[:, 4] * 1000, h * 10], 1)).astype('<i2')

def main():
    X, Z, h = terrain(**NEAR, n=1025)
    # Far from the pyramid's foot only the shape of the land shows.
    r = np.hypot(X, Z); far = gaussian_filter(h, 9); k = smooth(750, 1300, r); h = h * (1 - k) + far * k
    nv, nt = tin(X, Z, h, .42, 'near')
    FX, FZ, fh = terrain(**FAR, n=513)
    # Under the near ground the far one drops out of sight; at its rim it passes just below.
    d = np.maximum(np.abs(FX - NEAR['cx']), np.abs(FZ - NEAR['cz'])) - NEAR['extent'] / 2
    near_at = map_coordinates(h, [(NEAR['cz'] + NEAR['extent'] / 2 - FZ) / 4, (FX - NEAR['cx'] + NEAR['extent'] / 2) / 4], order=1, mode='nearest')
    e = smooth(60, 260, d); fh = fh * e + (near_at - 1.2) * (1 - e); fh = np.where(d < -60, np.minimum(fh, near_at - 14), fh)
    fv, ft = tin(FX, FZ, fh, 3.2, 'far')
    c = fv[ft].mean(1); keep = np.maximum(np.abs(fv[ft][..., 0] - NEAR['cx']), np.abs(fv[ft][..., 2] - NEAR['cz'])).max(1) > NEAR['extent'] / 2 - 120
    ft = ft[keep]; used, ft = np.unique(ft, return_inverse=True); fv = fv[used]; ft = ft.reshape(-1, 3)
    print('far kept', len(ft))
    def up(v, t):
        a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
        # Seen from above: Babylon faces the side that (c - a) x (b - a) points to.
        flip = np.cross(b - a, c - a)[:, 1] > 0; t = t.copy(); t[flip] = t[flip][:, ::-1]; return t
    nt, ft = up(nv, nt), up(fv, ft)
    parts = [np.round(nv * (10, 100, 10)).astype('<i2'), nt.astype('<u2'), np.round(fv * (2, 10, 2)).astype('<i2'), ft.astype('<u2'), city()]
    head = dict(near=[len(nv), len(nt)], far=[len(fv), len(ft)], city=len(parts[4]), nearPic=NEAR, farPic=FAR, ruins=stones(), roads=roads())
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4)
    blob = struct.pack('<I', len(j)) + j
    for p in parts: b = p.tobytes(); blob += b + b'\0' * (-len(b) % 4)
    (OUT / 'site.bin').write_bytes(blob)
    print('site.bin', len(blob) // 1024, 'KB; gzip', len(gzip.compress(blob)) // 1024, 'KB; ruins', len(head['ruins']), 'roads', len(head['roads']))

if __name__ == '__main__':
    import sys
    if 'colour' in sys.argv or len(sys.argv) < 2: colour()
    if 'site' in sys.argv or len(sys.argv) < 2: main()

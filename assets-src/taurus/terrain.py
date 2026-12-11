"""Bakes the ground each stop stands on, from LROC's terrain models and pictures (fetch.py) and the Sun's place (sky.json).

    python terrain.py RAWDIR OUTDIR [site ...]

For each stop, in metres east (x) and north (z) of its middle:
  t0.webp    4096, 102 m: sunlight on the ground (cosine of the Sun's angle, with shadows), 2.5 cm a pixel, square root.
             Down to about a metre it is measured; finer is made up, to the sizes and numbers craters and stones come in.
  t1, t2     2048, 410 m and 1638 m, from the 2 m terrain model and the 60 cm picture's shading turned into slopes.
  t3         2048, 6.5 km.
  p0..p3     the country beyond 2.4 km as seen from the middle: four quarters of a panorama, clockwise from north.
  site.bin   heights: 512 x 512 at 20 cm (cm, uint16), then rings round the middle (slope from the eye's level, int16).
  site.json  sizes, the stones' places.
  grain.webp a tile of close ground under this Sun.
"""
import json
import math
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

RAW, OUT = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
SKY = json.load(open(f'{HERE}/sky.json'))
RM = 1737400.0
D = math.pi / 180
SITES = {'lm': (20.19091, 30.77168), 'alsep': (20.19209, 30.76492), 'shorty': (20.21532, 30.62427), 'st6': (20.28993, 30.79997)}
# Haase et al.'s places, moved to where the same things are in LROC's terrain models (Challenger is 16 m east and 9 m north).
SITES = {k: (la + 9 / (RM * D), lo + 16 / (RM * D * math.cos(20.19 * D))) for k, (la, lo) in SITES.items()}
ORTHO = {'lm': 'lm', 'alsep': 'lm', 'shorty': 'shorty', 'st6': 'st6'}
# The pictures' own Sun (azimuth, height), for turning their shading into slopes: worked out from the Moon's shadow lengths and
# the pictures' listed subsolar points.
OSUN = {'lm': (257, 26), 'shorty': (108, 40.4), 'st6': (257, 26)}
want = sys.argv[3:] or list(SITES)

# ---------------------------------------------------------------- the maps
grids = {}


def load(name):
    if name not in grids:
        z = np.load(f'{RAW}/{name}.npz')
        a = z['a'].astype('f4')
        if name == 'sldem':
            a = a * 1000 if np.nanmax(np.abs(a)) < 50 else a
        grids[name] = (a, float(z['lon0']), float(z['lat0']), float(z['dlon']), float(z['dlat']))
    return grids[name]


def prepare():
    """One height map from the three: the 10 m model over SLDEM, the 2 m over that, each eased in from its edges."""
    for name in ('dtm10', 'dtm2'):
        a, *g = load(name)
        bad = ~np.isfinite(a)
        # Holes are filled from their edges, then eased over to the coarser map.
        w = ndi.distance_transform_edt(~bad).astype('f4')
        k = {'dtm10': 40, 'dtm2': 60}[name]
        w = np.clip(w / k, 0, 1)
        a = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True)
        a = load(name)[0][a[0], a[1]]
        edge = np.ones_like(w)
        r = np.arange(a.shape[0])
        c = np.arange(a.shape[1])
        edge = np.minimum(edge, np.clip(np.minimum(r, a.shape[0] - 1 - r)[:, None] / k, 0, 1))
        edge = np.minimum(edge, np.clip(np.minimum(c, a.shape[1] - 1 - c)[None] / k, 0, 1))
        grids[name] = (a, *g, np.minimum(w, edge).astype('f4'), bad)


def at(name, lat, lon, order=1, arr=None):
    g = load(name)
    a = g[0] if arr is None else arr
    r, c = (lat - g[2]) / g[4], (lon - g[1]) / g[3]
    return ndi.map_coordinates(a, [r, c], order=order, mode='nearest', prefilter=order > 1)


def height(lat, lon, fine=True):
    h = at('sldem', lat, lon)
    for name in ('dtm10', 'dtm2') if fine else ('dtm10',):
        g = grids[name]
        r, c = (lat - g[2]) / g[4], (lon - g[1]) / g[3]
        w = ndi.map_coordinates(g[5], [r, c], order=1, mode='constant', cval=0)
        v = ndi.map_coordinates(g[0], [r, c], order=1, mode='nearest')
        h = h * (1 - w) + v * w
    return h.astype('f4')


class Place:
    """A stop's own axes: e, n metres on the ground, and y up from its middle, the Moon's curve allowed for."""

    def __init__(self, name):
        self.la, self.lo = SITES[name][0] * D, SITES[name][1] * D
        self.h0 = float(height(np.array([SITES[name][0]]), np.array([SITES[name][1]]))[0])
        self.R = RM + self.h0

    def ll(self, e, n):
        d = np.hypot(e, n) + 1e-9
        c = d / self.R
        la = np.arcsin(np.sin(self.la) * np.cos(c) + n * np.sin(c) * np.cos(self.la) / d)
        lo = self.lo + np.arctan2(e * np.sin(c), d * np.cos(self.la) * np.cos(c) - n * np.sin(self.la) * np.sin(c))
        return la / D, lo / D

    def y(self, e, n, fine=True):
        h = height(*self.ll(e, n), fine) - self.h0
        return h - (e * e + n * n) / (2 * self.R)

    def grid(self, half, size):
        """Cell centres; row 0 is the north edge."""
        px = 2 * half / size
        v = (np.arange(size) + 0.5) * px - half
        e, n = np.meshgrid(v, -v)
        return e, n, px


# ---------------------------------------------------------------- light
def slopes(H, px):
    gn, ge = np.gradient(H, px)
    return ge, -gn


def cosine(H, px, sun):
    ge, gn = slopes(H, px)
    return (-ge * sun[0] + sun[1] - gn * sun[2]) / np.sqrt(1 + ge * ge + gn * gn)


def shadow(H, px, sun, soft=0.27, east=None):
    """How much of the Sun each place sees, 0 to 1: swept along from the east edge, for three heights across its disc."""
    out = np.zeros(H.shape, 'f4')
    az = math.atan2(sun[0], sun[2])
    el = math.asin(sun[1])
    de, dn = math.sin(az), math.cos(az)
    shift = dn / de          # rows north for each column east
    L = px / de
    rows = np.arange(H.shape[0], dtype='f4')
    src = rows - shift       # row 0 is north
    lo = np.clip(np.floor(src).astype(int), 0, H.shape[0] - 1)
    hi = np.clip(lo + 1, 0, H.shape[0] - 1)
    f = (src - np.floor(src)).astype('f4')
    for off in (-soft * 0.66, 0, soft * 0.66):
        t = L * math.tan(el + off * D)
        S = H[:, -1].copy() if east is None else np.maximum(H[:, -1], east)
        out[:, -1] += 1
        for j in range(H.shape[1] - 2, -1, -1):
            top = S
            S = top[lo] * (1 - f) + top[hi] * f - t
            h = H[:, j]
            out[:, j] += np.clip((h - S) / (px * 0.5) + 1.0, 0, 1) if px > 0.5 else (S <= h + 1e-4)
            S = np.maximum(S, h)
    return out / 3


def relief(ortho, px, sun):
    """Slopes from a picture's shading (linear shape from shading: Pentland 1988): heights of what's under about 10 m across."""
    az, el = sun
    lp = ndi.gaussian_filter(ortho, 5 / px)
    hp = np.clip(ortho / np.maximum(lp, 4) - 1, -0.55, 0.55)
    mu = math.sin(el * D)
    k = math.cos(el * D) * (1 / mu - 1 / (mu + 1))
    p = -hp / k              # rise towards the picture's Sun
    u = (math.sin(az * D), math.cos(az * D))
    N = ortho.shape[0]
    fe = np.fft.fftfreq(N, px) * 2 * np.pi
    fn = -fe[:, None]        # rows run south
    fe = fe[None]
    ku = fe * u[0] + fn * u[1]
    k2 = fe * fe + fn * fn
    H = np.fft.fft2(p) * (-1j * ku) / (ku * ku + 0.22 * k2 + 1e-9)
    k1 = np.sqrt(k2)
    band = np.clip((k1 - 2 * np.pi / 22) / (2 * np.pi / 9 - 2 * np.pi / 22), 0, 1) * np.exp(-(k1 * 0.40) ** 2)
    return np.real(np.fft.ifft2(H * band)).astype('f4')


def fractal(size, px, lo, hi, h, rng):
    """A rough surface with wavelengths from lo to hi metres."""
    f = np.fft.rfftfreq(size, px)
    fy = np.fft.fftfreq(size, px)[:, None]
    k = np.sqrt(f[None] ** 2 + fy ** 2) + 1e-9
    amp = k ** -(h + 1) * ((k > 1 / hi) & (k < 1 / lo))
    z = np.fft.rfft2(rng.standard_normal((size, size)).astype('f4')) * amp
    z = np.fft.irfft2(z, s=(size, size)).astype('f4')
    return z / z.std()


def craterlets(H, px, dmin, dmax, rng, density=0.0794, skip=None):
    """Craters strewn to the Moon's steady state: N wider than D in a square metre = 0.0794 / D^2 (Trask 1966), each worn to some
    stage between fresh and almost gone."""
    size = H.shape[0]
    half = size * px / 2
    area = (size * px) ** 2
    n = rng.poisson(density * (dmin ** -2 - dmax ** -2) * area)
    q = rng.random(n)
    d = (dmin ** -2 - q * (dmin ** -2 - dmax ** -2)) ** -0.5
    worn = rng.random(n)
    depth = d * (0.016 + 0.12 * worn ** 5)
    ce, cn = rng.uniform(-half, half, n), rng.uniform(-half, half, n)
    for i in np.argsort(-d):
        R = d[i] / 2
        x, y = (ce[i] + half) / px, (half - cn[i]) / px
        w = int(R * 2.2 / px) + 2
        x0, x1, y0, y1 = max(0, int(x) - w), min(size, int(x) + w + 1), max(0, int(y) - w), min(size, int(y) + w + 1)
        if x0 >= x1 or y0 >= y1:
            continue
        yy, xx = np.ogrid[y0:y1, x0:x1]
        r = np.sqrt((xx - x) ** 2 + (yy - y) ** 2) * px / R
        rim = depth[i] * 0.22
        bowl = np.where(r < 1, -depth[i] * (1 - r * r) + rim * r ** 4, rim * np.exp(-((r - 1) * 2.6)))
        H[y0:y1, x0:x1] += bowl.astype('f4') * np.clip((2.2 - r) / 0.4, 0, 1)


def stones(half, rng, per, dmin, dmax, g=2.3, keep=None):
    """Stones strewn to a power law: per square metre, per * (D / 0.1 m)^-g are wider than D."""
    n = rng.poisson(per * (dmin / 0.1) ** -g * (2 * half) ** 2)
    d = dmin * rng.random(n) ** (-1 / g)
    e, s = rng.uniform(-half, half, n), rng.uniform(-half, half, n)
    ok = d < dmax
    if keep is not None:
        ok &= rng.random(n) < keep(e, s)
    return np.stack([e, s, d], 1)[ok]


def bump(H, px, e, n, d, squash=0.55, sink=0.25):
    size = H.shape[0]
    half = size * px / 2
    R = d / 2
    x, y = (e + half) / px, (half - n) / px
    w = int(R / px) + 1
    x0, x1, y0, y1 = max(0, int(x) - w), min(size, int(x) + w + 1), max(0, int(y) - w), min(size, int(y) + w + 1)
    if x0 >= x1 or y0 >= y1:
        return
    yy, xx = np.ogrid[y0:y1, x0:x1]
    r2 = ((xx - x) ** 2 + (yy - y) ** 2) * px * px / (R * R)
    g = H[min(size - 1, int(y)), min(size - 1, int(x))]
    top = g + R * squash * 2 * (np.sqrt(np.clip(1 - r2, 0, 1)) - sink)
    H[y0:y1, x0:x1] = np.where(r2 < 1, np.maximum(H[y0:y1, x0:x1], top), H[y0:y1, x0:x1])


# ---------------------------------------------------------------- where people went
def walk(pts, rng, wander=0.5):
    """Boot prints along a way: places and headings."""
    out = []
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        n = int(L / 0.62)
        a = math.atan2(bx - ax, bz - az)
        ph = rng.uniform(0, 6)
        for i in range(n):
            t = i / max(1, n)
            o = wander * math.sin(t * L * 0.5 + ph) + (0.13 if i % 2 else -0.13) + rng.normal(0, 0.05)
            out.append((ax + (bx - ax) * t + math.cos(a) * o, az + (bz - az) * t - math.sin(a) * o, a + rng.normal(0, 0.22) + (0.12 if i % 2 else -0.12)))
    return out


def mill(c, r, n, rng):
    return [(c[0] + rng.normal(0, r), c[1] + rng.normal(0, r), rng.uniform(0, 6.28)) for _ in range(n)]


def press(H, A, px, prints):
    size = H.shape[0]
    half = size * px / 2
    for e, n, a in prints:
        x, y = (e + half) / px, (half - n) / px
        w = int(0.30 / px)
        x0, x1, y0, y1 = int(x) - w, int(x) + w + 1, int(y) - w, int(y) + w + 1
        if x0 < 0 or y0 < 0 or x1 > size or y1 > size:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        de, dn = (xx - x) * px, (y - yy) * px
        u, v = de * math.cos(a) - dn * math.sin(a), de * math.sin(a) + dn * math.cos(a)   # across, along
        wd = 0.072 - 0.016 * np.clip(-(v + 0.02) / 0.1, 0, 1)
        q = np.maximum(np.abs(u) / wd, np.abs(v) / 0.165)
        q = np.sqrt((u / wd) ** 4 + (v / 0.165) ** 4) ** 0.5
        z = -0.012 * np.clip((1.12 - q) / 0.25, 0, 1) + 0.007 * np.exp(-(((q - 1.2) / 0.3) ** 2))
        H[y0:y1, x0:x1] += z.astype('f4')
        A[y0:y1, x0:x1] *= 1 - 0.05 * np.exp(-np.clip(q - 1, 0, 9) * 2)


def wheels(H, A, px, pts):
    """The Rover's two tracks along a way, 1.83 m apart and 23 cm wide, about 1.3 cm deep, with the herringbone its treads left."""
    size = H.shape[0]
    half = size * px / 2
    e = (np.arange(size) + 0.5) * px - half
    E, N = np.meshgrid(e, -e)
    P = []
    s0 = 0
    best = np.full(H.shape, 9.0, 'f4')
    along = np.zeros(H.shape, 'f4')
    # A smooth curve through the points.
    t = np.arange(len(pts))
    tt = np.linspace(0, len(pts) - 1, 60 * len(pts))
    from scipy.interpolate import CubicSpline
    cx, cz = CubicSpline(t, [p[0] for p in pts])(tt), CubicSpline(t, [p[1] for p in pts])(tt)
    for ax, az, bx, bz in zip(cx, cz, cx[1:], cz[1:]):
        L = math.hypot(bx - ax, bz - az)
        x0, x1 = int((min(ax, bx) - 1.3 + half) / px), int((max(ax, bx) + 1.3 + half) / px)
        y0, y1 = int((half - max(az, bz) - 1.3) / px), int((half - min(az, bz) + 1.3) / px)
        x0, x1, y0, y1 = max(x0, 0), min(x1, size), max(y0, 0), min(y1, size)
        if x0 < x1 and y0 < y1:
            e_, n_ = E[y0:y1, x0:x1] - ax, N[y0:y1, x0:x1] - az
            ux, uz = (bx - ax) / L, (bz - az) / L
            v = e_ * ux + n_ * uz
            u = e_ * uz - n_ * ux
            ok = (v >= -0.02) & (v <= L + 0.02)
            d = np.where(ok, u, 9)
            b = best[y0:y1, x0:x1]
            m = np.abs(np.abs(d) - 0.915) < np.abs(np.abs(b) - 0.915)
            b[m] = d[m]
            along[y0:y1, x0:x1][m] = (s0 + v)[m]
        s0 += L
    off = np.abs(np.abs(best) - 0.915)
    trough = np.clip((0.125 - off) / 0.03, 0, 1)
    side = np.abs(best) - 0.915
    tread = np.sin((along + np.abs(side) * 0.7) * 2 * math.pi / 0.10)
    H += trough * (-0.010 + 0.003 * tread) + 0.007 * np.exp(-((off - 0.15) / 0.035) ** 2)
    A *= 1 - 0.10 * trough


def webp(a, path, q):
    a = np.clip(a, 0, 1)
    im = Image.fromarray((a * 255 + 0.5).astype('u1'))
    if im.mode == 'L':
        im = im.convert('RGB')
    im.save(path, quality=q, method=6)
    return os.path.getsize(path)


def root(t):
    return np.sqrt(np.clip(t, 0, 1))


# ---------------------------------------------------------------- one stop
def bake(name):
    rng = np.random.default_rng({'lm': 17, 'alsep': 18, 'shorty': 19, 'st6': 20}[name])
    P = Place(name)
    sky = SKY[name]
    sun = sky['sun']
    os.makedirs(f'{OUT}/{name}', exist_ok=True)
    sizes = {}

    # How light the ground is, from the wide camera, as a share of the dark valley floor's.
    wac, wlo, wla, wdo, wda = load('wac')
    floor = float(at('wac', np.array([20.191]), np.array([30.772]))[0])
    tint = ndi.gaussian_filter(wac / floor, 0.6)

    def albedo(e, n):
        la, lo = P.ll(e, n)
        v = ndi.map_coordinates(tint, [(la - wla) / wda, (lo - wlo) / wdo], order=1, mode='nearest')
        here = ndi.map_coordinates(tint, [[(SITES[name][0] - wla) / wda], [(SITES[name][1] - wlo) / wdo]], order=1)[0]
        return np.clip(v / here, 0.6, 2.2) ** 0.75

    # ---- fine relief within 819 m, out of the picture's shading
    o = ORTHO[name]
    g = load(f'{o}-ortho')
    e2, n2, px2 = P.grid(819.2, 2048)
    ortho = at(f'{o}-ortho', *P.ll(e2, n2))
    fine = relief(ortho.astype('f4'), px2, OSUN[o])
    # Not the hardware, nor the boulders that are models here.
    for ce, cn, r in {'lm': [(4, 1, 14), (-5.5, 18.3, 4)], 'alsep': [(0, 2, 14), (193, -35.7, 15), (-1.7, -50, 9), (-17, 8, 8)], 'shorty': [(-12.3, 8.7, 7)], 'st6': [(16, 8, 17)]}[name]:
        fine *= np.clip((np.hypot(e2 - ce, n2 - cn) - r) / 5, 0, 1)
    print(name, 'relief rms', fine.std(), 'm')
    # T2: 80 cm a pixel.
    H2 = P.y(e2, n2) + fine
    # T3, T4: 4 m and 24 m a pixel, for the panorama and the long shadows.
    e3, n3, px3 = P.grid(8192, 4096)
    H3 = P.y(e3, n3)
    e4, n4, px4 = P.grid(49152, 4096)
    H4 = P.y(e4, n4, fine=False)
    sh4 = shadow(H4, px4, sun)
    up = lambda a, half_a, e, n: ndi.map_coordinates(a, [(half_a - n) / (2 * half_a) * a.shape[0] - 0.5, (e + half_a) / (2 * half_a) * a.shape[1] - 0.5], order=1, mode='nearest')
    sh3 = np.minimum(shadow(H3, px3, sun), up(ndi.gaussian_filter(sh4, 0.5), 49152, e3, n3))
    sh2 = np.minimum(shadow(H2, px2, sun), up(sh3, 8192, e2, n2))
    A4, A3, A2 = albedo(e4, n4), albedo(e3, n3), albedo(e2, n2)
    T4 = np.clip(cosine(H4, px4, sun), 0, 1) * sh4 * A4
    # The picture at 10 m gives the hillsides' mottling that the heights are too smooth to show.
    H3r = H3 + fractal(4096, px3, 8, 70, 0.75, rng) * 0.22
    T3 = np.clip(cosine(H3r, px3, sun), 0, 1) * sh3 * A3
    T2 = np.clip(cosine(H2, px2, sun), 0, 1) * sh2 * A2
    tmax = 1.0
    sizes['t2'] = webp(root(T2 / tmax), f'{OUT}/{name}/t2.webp', 78)
    # t3: 3.2 m a pixel, to 3 km, for the nearer part of the country that the panorama's one eye can't see all of.
    e5, n5, px5 = P.grid(3276.8, 2048)
    sizes['t3'] = webp(root(up(ndi.gaussian_filter(T3, 0.3), 8192, e5, n5)), f'{OUT}/{name}/t3.webp', 80)
    # T1: 20 cm a pixel.
    e1, n1, px1 = P.grid(204.8, 2048)
    H1 = P.y(e1, n1) + up(fine, 819.2, e1, n1)
    r1 = np.random.default_rng(5)
    H1 += fractal(2048, px1, 0.5, 8, 0.85, r1) * 0.018
    craterlets(H1, px1, 0.9, 3.0, r1, 0.03)
    if name == 'shorty':     # blocks on Shorty's floor and walls
        inside = np.clip((58 - np.hypot(e1 - 15, n1 - 59)) / 12, 0, 1)
        H1 += inside * fractal(2048, px1, 0.6, 7, 0.7, r1) * 0.10
        st = stones(70, r1, 0.9, 0.35, 3.2, 2.2)
        st[:, 0] += 15
        st[:, 1] += 59
        for e, n, d in st[np.argsort(st[:, 2])]:
            rc = math.hypot(e - 15, n - 59)
            if rc < 50 and r1.random() < (1.0 if rc < 24 else 0.35):
                bump(H1, px1, e, n, d, 0.5, 0.3)
    tall = H1.copy()
    if name == 'alsep':      # Challenger's long shadow, 195 m away
        tall[np.hypot(e1 - 192.1, n1 + 35.7) < 2.1] += 6.2
    sh1 = np.minimum(shadow(tall, px1, sun), up(sh2, 819.2, e1, n1))
    T1 = np.clip(cosine(H1, px1, sun), 0, 1) * sh1 * albedo(e1, n1)

    # ---- the ground underfoot: 102 m, 2.5 cm
    half, size = 51.2, 4096
    e0, n0, px0 = P.grid(half, size)
    base = ndi.zoom(P.y(*[a[::16, ::16] + o for a, o in ((e0, px0 * 7.5), (n0, -px0 * 7.5))]) + up(fine, 819.2, e0[::16, ::16] + px0 * 7.5, n0[::16, ::16] - px0 * 7.5), 16, order=3, mode='nearest', grid_mode=True)
    base = ndi.gaussian_filter(base, 6).astype('f4')
    H = base.copy()
    H += fractal(size, px0, 1.0, 9, 0.9, rng) * 0.030
    H += fractal(size, px0, 0.07, 1.4, 0.75, rng) * 0.0085
    craterlets(H, px0, 0.16, 1.6, rng, 0.055)
    # Clods: the soil kicked about stands in crumbs a few centimetres across.
    clod = fractal(size, px0, 0.06, 0.22, 0.2, rng)
    where = np.clip(fractal(size, px0, 1.5, 12, 0.8, rng) * 0.5 + 0.35, 0, 1)
    H += np.clip(clod - 1.0, 0, 2) * 0.0055 * where
    tone = 1 + 0.035 * fractal(size, px0, 0.4, 14, 0.5, rng)
    meshH = H.copy()

    # ---- where they walked and drove
    prints, hard = [], []
    if name == 'lm':
        lad, flag, rov = (-4.9, 0.7), (-5.5, 18.3), (-9.0, 9.5)
        for k in range(5):
            j = lambda p, s=0.8: (p[0] + rng.normal(0, s), p[1] + rng.normal(0, s))
            prints += walk([lad, j((-6, 4)), j((rov[0] + 2.2, rov[1] - 1))], rng)
            prints += walk([lad, j((-5.5, 8)), j((-5, 13)), (flag[0] + 0.5, flag[1] - 1)], rng)
            prints += walk([j(lad), j((-3, 5)), j((1.5, 5.5)), j((5.5, 2)), j((5, -4))], rng)
            prints += walk([lad, j((-12, 3)), j((-24, 5)), j((-40, 9), 2), (-51, 11)], rng, 1.2)
            prints += walk([j((-5, 14)), j((2, 13)), j((8, 12)), j((13, 9))], rng, 0.8)
        prints += mill((-5.2, 17.6), 1.2, 60, rng) + mill((-6.6, 1.6), 1.6, 150, rng) + mill((-8, 8), 2.0, 130, rng) + mill((-2.5, 4.2), 1.4, 90, rng)
        hard = [[(-52, 14), (-34, 12), (-20, 10.5), (-9.6, 9.8)], [(-9.6, 9.8), (-4, 11), (6, 11.5), (22, 13), (52, 16)], [(-52, 5), (-38, 6.5), (-26, 8), (-15, 13), (-4, 22), (20, 30), (52, 33)]]
        for c, r in (((-4.4, 0.6), 0.5), ((4.4, -0.6), 0.5), ((0.6, 4.4), 0.5), ((-0.6, -4.4), 0.5)):
            pass
        # The engine swept the soil from under it.
        rr = np.hypot(e0, n0)
        streak = np.sin(np.arctan2(e0, n0) * 37 + 2 * np.sin(np.arctan2(e0, n0) * 11))
        tone *= 1 + (0.07 + 0.03 * streak) * np.exp(-(rr / 22) ** 2)
        meshH = H.copy()
    if name == 'alsep':
        for k in range(4):
            j = lambda p, s=0.7: (p[0] + rng.normal(0, s), p[1] + rng.normal(0, s))
            prints += walk([(51, -8), j((30, -5), 2), j((14, -2)), j((2, 0))], rng, 1.2)
            for p in ((3.0, 1.5), (6.5, -5.4), (12.5, 5.2), (-8.3, 3.7), (1.4, 9.5), (0.7, -9.7)):
                prints += walk([j((0, -0.8)), j(p)], rng, 0.4)
        for p in ((0, -1), (3, 1), (6.3, -5), (-8, 4.5), (1.4, 9), (-4, 10), (7, 10)):
            prints += mill(p, 0.9, 34, rng)
        hard = [[(52, 2), (36, 4), (24, 3), (16, 4)]]
    if name == 'shorty':
        for k in range(5):
            j = lambda p, s=0.6: (p[0] + rng.normal(0, s), p[1] + rng.normal(0, s))
            prints += walk([j((0, 0.8)), j((-3, 3.4)), j((-6, 4.2)), j((-9.5, 6.6))], rng, 0.3)
            prints += walk([j((1, -1)), j((-1.5, 4)), j((2, 3.5))], rng, 0.3)
        prints += walk([(1, 0), (12, -1), (24, -2), (36, -1)], rng) + walk([(36, -1.5), (24, -3), (10, -2.4), (1, -1)], rng)
        prints += mill((-6.2, 4.0), 1.0, 90, rng) + mill((0, 0), 1.7, 110, rng) + mill((-2.5, 4.3), 0.8, 50, rng)
        hard = [[(52, -16), (34, -12), (18, -8), (8, -4.5), (0.4, 0)]]
    if name == 'st6':
        for k in range(4):
            j = lambda p, s=0.8: (p[0] + rng.normal(0, s), p[1] + rng.normal(0, s))
            prints += walk([j((1, 0)), j((5, 1)), j((7, 4)), j((6, 8)), j((4, 13)), j((-3, 11))], rng, 0.5)
            prints += walk([j((1, -1)), j((6, -3)), j((11, -4)), j((17, -3)), j((20, 3)), j((19, 9))], rng, 0.5)
        prints += mill((0, 0), 1.8, 110, rng) + mill((7, 2.5), 1.3, 70, rng) + mill((18, 5), 1.5, 60, rng)
        hard = [[(34, -52), (22, -34), (12, -18), (5, -7), (0.6, -0.4)]]
    for pts in hard:
        wheels(H, tone, px0, pts)
    press(H, tone, px0, prints)

    # ---- stones
    def keep(e, n):
        k = np.ones_like(e)
        for ce, cn, r in {'lm': [(0, 0, 6.5), (-9, 9.5, 2.2), (-5.5, 18.3, 1.2)], 'alsep': [(x, z, 1.2) for x, z in ((0, 0), (3, 1.5), (6.5, -5.4), (12.5, 5.2), (-8.3, 3.7), (-8, 8.2), (1.4, 9.5), (.7, -9.7))] + [(-1.7, -50, 4)], 'shorty': [(0, 0, 2.3), (-12.3, 8.7, 2), (-6.5, 5, 1.2)], 'st6': [(0, 0, 2.3), (17.3, 14, 4), (11.3, 9.5, 5), (10.4, 1.8, 3), (13.5, 0, 3)]}[name]:
            k *= np.hypot(e - ce, n - cn) > r
        if name == 'shorty':   # the crater threw its rock on the rim
            k *= 0.25 + 0.75 * np.clip((n + 22) / 30, 0, 1)
        if name == 'st6':      # the split boulder shed its own
            k *= 0.35 + 0.65 * np.exp(-((np.hypot(e - 13, n - 6) / 16) ** 2))
        return k
    per = {'lm': 0.10, 'alsep': 0.10, 'shorty': 0.42, 'st6': 0.32}[name]
    big = stones(half - 1, rng, per, 0.10, 1.4, 2.3, keep)
    small = stones(half, rng, per, 0.045, 0.10, 2.3, keep)
    Hs = H.copy()
    for e, n, d in small:
        bump(H, px0, e, n, d)
        bump(Hs, px0, e, n, d)
    for e, n, d in big:
        bump(Hs, px0, e, n, d * 0.92, 0.5, 0.3)
    sh0 = np.minimum(shadow(Hs, px0, sun), up(ndi.gaussian_filter(sh1, 0.7), 204.8, e0, n0))
    T0 = np.clip(cosine(H, px0, sun), 0, 1) * sh0 * tone * albedo(e0[::64, ::64], n0[::64, ::64]).mean()
    if name == 'shorty':
        # The orange soil at 6 mm a pixel, 7.2 m square: a band about a metre wide along the rim, with grey each side
        # (AS17-137-20990), and Schmitt's trench across it.
        c, u = np.array([-6.5, 5.0]), np.array([0.76, -0.65])
        k, w_ = 4, 144
        cx, cy = int((c[0] + half) / px0), int((half - c[1]) / px0)
        cut = lambda a: ndi.zoom(a[cy - w_:cy + w_, cx - w_:cx + w_], k, order=1, mode='nearest', grid_mode=True)
        hs, ss, tn = cut(ndi.gaussian_filter(H, 0.8)), cut(ndi.gaussian_filter(sh0, 0.6)), cut(tone)
        n_, px_ = hs.shape[0], px0 / k
        v = (np.arange(n_) + 0.5) * px_ - n_ * px_ / 2
        de, dn = np.meshgrid(v + (cx * px0 - half) - c[0], -v + (half - cy * px0) - c[1])
        a, b = de * u[0] + dn * u[1], -de * u[1] + dn * u[0]
        edge = fractal(n_, px_, 0.03, 1.5, 0.6, rng) * 0.16
        bb = b + 0.12 * np.sin(a * 1.3)
        w = np.clip((0.50 - np.abs(bb) + edge) / 0.30, 0, 1) * np.clip((2.3 - np.abs(a) + edge * 3) / 0.8, 0, 1)
        w *= 0.40 + 0.60 * np.clip(0.55 + 0.5 * fractal(n_, px_, 0.02, 0.5, 0.3, rng), 0, 1)
        pale = np.clip((0.95 - np.abs(bb) + edge) / 0.3, 0, 1) * np.clip((2.9 - np.abs(a) + edge * 3) / 0.8, 0, 1) * (1 - w)
        tr = np.clip((0.17 - np.abs(a - 0.5 + 0.05 * np.sin(b * 4)) + edge * 0.3) / 0.11, 0, 1) * np.clip((0.75 - np.abs(b) + edge * 0.5) / 0.15, 0, 1)
        w = np.maximum(w, tr * 0.95)
        spoil = np.exp(-(((np.abs(a - 0.5) - 0.34) / 0.12) ** 2)) * np.clip((0.8 - np.abs(b)) / 0.2, 0, 1)
        w = np.maximum(w, spoil * 0.8)
        hh = hs - tr * 0.10 + spoil * 0.03 + fractal(n_, px_, 0.013, 0.12, 0.5, rng) * 0.0022
        Tt = np.clip(cosine(hh, px_, sun), 0, 1) * np.minimum(shadow(hh, px_, sun), ss) * tn
        orange, light = np.array([1.24, 0.86, 0.58]), np.array([1.12, 1.10, 1.06])
        rgb = Tt[..., None] * (1 + w[..., None] * (orange - 1)) * (1 + pale[..., None] * (light - 1))
        f_ = np.clip((n_ / 2 - np.maximum(np.abs(np.arange(n_) - n_ / 2)[:, None], np.abs(np.arange(n_) - n_ / 2)[None])) / 60, 0, 1)[..., None]
        rgb = rgb * f_ + cut(T0)[..., None] * (1 - f_)
        sizes['soil'] = webp(root(rgb), f'{OUT}/{name}/soil.webp', 82)
        js_soil = [cx * px0 - half, half - cy * px0, w_ * px0]
    # T0's edge and T1's middle agree in brightness.
    sizes['t0'] = webp(root(T0), f'{OUT}/{name}/t0.webp', 62)
    sizes['t1'] = webp(root(T1), f'{OUT}/{name}/t1.webp', 72)

    # ---- heights
    m = ndi.gaussian_filter(meshH, 3)
    q = size // 512
    h512 = m.reshape(512, q, 512, q).mean((1, 3))
    lo = float(h512.min()) - 0.01
    eye = float(up(m, half, np.array([0.0]), np.array([0.0]))[0]) + 1.7
    u16 = np.round((h512 - lo) / 0.005).astype('<u2')
    # Rings round the middle: 360 places on each of 101 from 44 to 700 m, then 1440 on each of 101 from 700 m to 95 km.
    slope = []
    for na, ra, rb in ((360, 44.0, 700.0), (1440, 700.0, 95000.0)):
        rr = ra * (rb / ra) ** (np.arange(101) / 100)
        az = np.arange(na) * 2 * math.pi / na
        E, N = rr[:, None] * np.sin(az)[None], rr[:, None] * np.cos(az)[None]
        y = P.y(E, N)
        inner = rr < 760
        fade = np.clip((800 - rr) / 60, 0, 1)[inner][:, None]
        y[inner] += up(fine, 819.2, E[inner], N[inner]) * fade
        # Past a kilometre, the highest ground in each step, so ridges keep their tops.
        if rb > 1200:
            for t in (-0.33, 0.33):
                rk = rr * (rb / ra) ** (t / 100)
                yk = P.y(rk[:, None] * np.sin(az)[None], rk[:, None] * np.cos(az)[None]) * (rr / rk)[:, None]
                far = rr > 1200
                y[far] = np.maximum(y[far], yk[far])
        elv = (y - eye) / rr[:, None]
        slope.append(np.clip(np.round(elv * 40000), -32767, 32767).astype('<i2'))
    el = elv

    # ---- the panorama
    W = 12288
    a = np.arange(1440) / 1440 * 2 * math.pi
    elmin = max(-12.0, math.degrees(math.atan(float((P.y(640 * np.sin(a), 640 * np.cos(a)) - eye).min() / 640))) - 0.15)
    elmax = math.degrees(math.atan(float(el.max()))) + 0.15
    Hp = int((elmax - elmin) / (360 / W))
    Hp += -Hp % 8
    elmax = elmin + Hp * 360 / W
    ang = np.tan(np.radians(elmin + (np.arange(Hp) + 0.5) / Hp * (elmax - elmin)))
    steps = 500.0 * 1.0030 ** np.arange(int(math.log(95000 / 500) / math.log(1.003)))
    pano = np.zeros((Hp, W), 'f4')
    blocks = 768
    for c0 in range(0, W, blocks):
        a = (np.arange(c0, c0 + blocks) + 0.5) / W * 2 * math.pi
        E, N = steps[:, None] * np.sin(a)[None], steps[:, None] * np.cos(a)[None]
        s = (P.y(E, N) - eye) / steps[:, None]
        run = np.maximum.accumulate(s, 0)
        for c in range(blocks):
            k = np.searchsorted(run[:, c], ang)        # the first step out that reaches this high
            k1 = np.clip(k, 0, len(steps) - 1)
            k0 = np.clip(k1 - 1, 0, None)
            s0, s1 = s[k0, c], s[k1, c]
            f = np.clip((ang - s0) / np.where(s1 - s0 > 1e-9, s1 - s0, 1), 0, 1)
            r = steps[k0] + (steps[k1] - steps[k0]) * f
            top = int(np.searchsorted(ang, run[-1, c]))
            if top < Hp:
                r[top:] = r[max(0, top - 1)]
            ee, nn = r * math.sin(a[c]), r * math.cos(a[c])
            v3 = up(T3, 8192, ee, nn)
            v4 = up(T4, 49152, ee, nn)
            w = np.clip((np.maximum(np.abs(ee), np.abs(nn)) - 7600) / 400, 0, 1)
            v = v3 * (1 - w) + v4 * w
            if r.min() < 819:
                v2 = up(T2, 819.2, ee, nn)
                w2 = np.clip((r - 640) / 140, 0, 1)
                v = v2 * (1 - w2) + v * w2
            pano[:, c0 + c] = v
    pano = np.clip(pano[::-1], 0, 1)
    quarter = W // 4
    for k in range(4):
        # A little of the neighbours at each side, for the seams.
        cols = np.arange(k * quarter - 8, (k + 1) * quarter + 8) % W
        sizes[f'p{k}'] = webp(root(pano[:, cols]), f'{OUT}/{name}/p{k}.webp', 80)

    # ---- a tile of close ground: 1024 pixels round, nothing on it wider than about a thirtieth of it
    gs = 1024
    tile = fractal(gs, 1.0, 2.5, 60, 0.8, rng) * 0.30
    r3 = np.random.default_rng(77)
    pad = 64
    big_ = np.pad(tile, pad, mode='wrap')
    for _ in range(2600):
        d = 4 * r3.random() ** (-1 / 2.0)
        if d > 40:
            continue
        x, y_ = r3.integers(pad, gs + pad), r3.integers(pad, gs + pad)
        w = int(d) + 2
        dep = d * (0.015 + 0.10 * r3.random() ** 4)
        yy, xx = np.ogrid[-w:w + 1, -w:w + 1]
        r = np.sqrt(xx * xx + yy * yy) / (d / 2)
        s = np.where(r < 1, -dep * (1 - r * r) + dep * 0.2 * r ** 4, dep * 0.2 * np.exp(-(r - 1) * 2.6)) * np.clip((2 - r) / 0.5, 0, 1)
        for ox in (-gs, 0, gs):
            for oy in (-gs, 0, gs):
                X, Y_ = x + ox, y_ + oy
                if w <= X < gs + 2 * pad - w - 1 and w <= Y_ < gs + 2 * pad - w - 1:
                    big_[Y_ - w:Y_ + w + 1, X - w:X + w + 1] += s
    for _ in range(2200):
        d = 2.0 * r3.random() ** (-1 / 2.4)
        if d > 13:
            continue
        x, y_ = r3.integers(0, gs), r3.integers(0, gs)
        w = int(d) + 2
        yy, xx = np.ogrid[-w:w + 1, -w:w + 1]
        s = np.clip(1 - (xx * xx + yy * yy) / (d / 2) ** 2, 0, 1) ** 0.5 * d * 0.36
        for ox in (-gs, 0, gs):
            for oy in (-gs, 0, gs):
                X, Y_ = x + ox + pad, y_ + oy + pad
                if w <= X < gs + 2 * pad - w - 1 and w <= Y_ < gs + 2 * pad - w - 1:
                    b = big_[Y_ - w:Y_ + w + 1, X - w:X + w + 1]
                    np.maximum(b, np.where(s > 0, b.mean() + s, -1e9), out=b)
    # A gentler Sun for the tile where it's low: its shadows mustn't fill it.
    wide = np.pad(big_[pad:-pad, pad:-pad], 256, mode='wrap')
    tsun = np.array(sun)
    g_ = np.clip(cosine(wide, 1.0, tsun), 0, 1) * shadow(wide, 1.0, tsun)
    g_ = ndi.gaussian_filter(g_, 0.45)[256:-256, 256:-256]
    g_ = np.clip(g_ / g_.mean() * 0.5, 0, 1)
    sizes['grain'] = webp(g_, f'{OUT}/{name}/grain.webp', 80)

    with open(f'{OUT}/{name}/site.bin', 'wb') as f:
        f.write(u16.tobytes())
        f.write(slope[0].tobytes())
        f.write(slope[1].tobytes())
    sharp = prints if len(prints) < 1500 else [prints[k] for k in rng.choice(len(prints), 1500, replace=False)]
    js = {'sun': sun, 'sunEl': sky['sunEl'], 'sunAz': sky['sunAz'], 'earth': sky['earth'], 'earthDeg': sky['earthDeg'], 'earthAxes': sky['earthAxes'], 'lo': round(lo, 4), 'eye': round(eye, 4),
          'pano': {'min': round(elmin, 5), 'max': round(elmax, 5), 'pad': 8, 'w': quarter},
          'prints': [[round(float(v), 2) for v in p] for p in sharp],
          'stones': [[round(float(e), 2), round(float(n), 2), round(float(d), 2)] for e, n, d in big]}
    if name == 'shorty':
        js['soil'] = [round(float(x), 4) for x in js_soil]
    json.dump(js, open(f'{OUT}/{name}/site.json', 'w'), separators=(',', ':'))
    sizes['bin'] = os.path.getsize(f'{OUT}/{name}/site.bin')
    print(name, 'stones', len(big), len(small), 'prints', len(prints), 'pano', Hp, round(elmin, 2), round(elmax, 2), {k: f'{v / 1e6:.2f}' for k, v in sizes.items()}, f'{sum(sizes.values()) / 1e6:.1f} MB', flush=True)


if __name__ == '__main__':
    prepare()
    for s in want:
        bake(s)

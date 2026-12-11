"""Builds apps/uni/public/data/ from the raw catalogues (see spec.md for where each comes from).

  python3 build_data.py RAW_DIR OUT_DIR [part ...]        parts: cosmo stars milky near far web photos cmb

The one frame: light years from the Sun, Galactic, turned to Babylon's left-handed axes: x = -Y (longitude 270),
y = Z (the north Galactic pole), z = X (the Galactic centre).
"""
import csv
import gzip
import json
import math
import sys

import numpy as np

RAW, OUT = sys.argv[1], sys.argv[2]
PARTS = sys.argv[3:] or ['cosmo', 'stars', 'milky', 'near', 'far', 'web', 'photos', 'cmb']
PC = 3.26156377
rng = np.random.default_rng(20261210)

# ---------------------------------------------------------------- the frame
# ICRS to Galactic (Hipparcos, ESA 1997, vol. 1, 1.5.11).
TO_GAL = np.array([[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]])
TURN = np.array([[0, -1, 0], [0, 0, 1], [1, 0, 0]])
FRAME = TURN @ TO_GAL


def icrs(ra, dec, d=1.0):
    ra, dec = np.radians(ra), np.radians(dec)
    v = np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], -1)
    return (v @ FRAME.T) * np.asarray(d)[..., None]


def gal(l, b, d=1.0):
    l, b = np.radians(l), np.radians(b)
    v = np.stack([np.cos(b) * np.cos(l), np.cos(b) * np.sin(l), np.sin(b)], -1)
    return (v @ TURN.T) * np.asarray(d)[..., None]


# ---------------------------------------------------------------- how far: flat LCDM, Planck 2018 (H0 67.66, Om 0.3111)
H0, OM, OR = 67.66, 0.3111, 9.15e-5
OL = 1 - OM - OR
HUBBLE_GLY = 977.792 / H0      # c / H0 in billions of light years, and 1 / H0 in billions of years


def table():
    z = np.concatenate([[0], np.geomspace(1e-4, 1100, 6000)])
    e = np.sqrt(OR * (1 + z) ** 4 + OM * (1 + z) ** 3 + OL)
    step = lambda f: np.concatenate([[0], np.cumsum((f[1:] + f[:-1]) / 2 * np.diff(z))])
    return z, HUBBLE_GLY * step(1 / e), HUBBLE_GLY * step(1 / (e * (1 + z)))


Z, DC, LB = table()
comoving = lambda z: np.interp(z, Z, DC)            # billions of light years


def dump(name, obj):
    with open(f'{OUT}/{name}', 'w') as f:
        json.dump(obj, f, separators=(',', ':'))
    print(name, len(json.dumps(obj)) // 1024, 'KB')


r2 = lambda a, n=2: [round(float(x), n) for x in a]


def cosmo():
    pick = np.unique(np.concatenate([[0], np.interp(np.linspace(0, 45.0, 120), DC, Z), np.geomspace(1e-4, 1089.9, 90)]))
    dump('cosmo.json', {'z': [float(f'{x:.6g}') for x in pick], 'gly': [float(f'{x:.6g}') for x in np.interp(pick, Z, DC)], 'gyr': [float(f'{x:.6g}') for x in np.interp(pick, Z, LB)]})
    print('CMB at', comoving(1089.9), 'age', LB[-1], 'z 3.5', comoving(3.5), 'z 8.13', comoving(8.13), np.interp(8.13, Z, LB))


# ---------------------------------------------------------------- (1) the stars: HYG 4.4
LINES = ['Ori', 'UMa', 'UMi', 'Cas', 'Cyg', 'Leo', 'Sco', 'Tau', 'Gem', 'CMa', 'Cru', 'Cen', 'Sgr', 'Peg', 'And', 'Aql', 'Lyr']


def stars():
    rows = list(csv.DictReader(gzip.open(f'{RAW}/hyg.csv.gz', 'rt')))
    western = {c['id'][-3:]: c for c in json.load(open(f'{RAW}/western.json'))['constellations']}
    need = {h for k in LINES for l in western[k]['lines'] for h in l if isinstance(h, int)}
    keep = []
    for s in rows:
        d = float(s['dist'])
        hip = int(s['hip'] or 0)
        # HYG marks "no usable parallax" as 100000 pc.
        if d >= 99999 or s['proper'] == 'Sol':
            continue
        if d * PC < 3300 or hip in need or s['proper']:
            keep.append(s)
    eq = np.array([[float(s['x']), float(s['y']), float(s['z'])] for s in keep]) * PC
    p = (eq @ FRAME.T).astype('<f4')
    ci = np.array([float(s['ci'] or 0.5) for s in keep])
    absm = np.array([float(s['absmag']) for s in keep])
    # 16 bytes: three floats (ly); colour index -0.5..2.5 and absolute magnitude -10..20, each 16 bits.
    out = np.zeros(len(keep), np.dtype([('p', '<f4', 3), ('c', '<u2'), ('m', '<u2')]))
    out['p'] = p
    out['c'] = np.clip((ci + 0.5) / 3, 0, 1) * 65535
    out['m'] = np.clip((absm + 10) / 30, 0, 1) * 65535
    # Brightest seen from the Sun first, so a slower machine can draw fewer.
    order = np.argsort([float(s['mag']) for s in keep])
    out = out[order]
    keep = [keep[i] for i in order]
    out.tofile(f'{OUT}/stars.bin')
    by_hip = {int(s['hip']): i for i, s in enumerate(keep) if s['hip']}
    named = [{'n': s['proper'], 'i': i, 'c': s['con'], 's': s['spect'][:2]} for i, s in enumerate(keep) if s['proper']]
    figures = []
    for k in LINES:
        seg = [[by_hip[h] for h in l if h in by_hip] for l in western[k]['lines']]
        figures.append({'id': k, 'n': western[k]['common_name']['english'], 'lines': [l for l in seg if len(l) > 1]})
    dump('stars.json', {'named': named, 'figures': figures, 'count': len(keep)})
    d = np.linalg.norm(out['p'], axis=1)
    print('stars', len(keep), 'named', len(named), 'within 100 ly', (d < 100).sum(), 'bytes', out.nbytes)
    for n in ('Sirius', 'Betelgeuse', 'Rigel', 'Deneb', 'Rigil Kentaurus', 'Alnilam'):
        print(n, [(round(float(d[x['i']]), 1), r2(out['p'][x['i']])) for x in named if x['n'] == n])


# ---------------------------------------------------------------- (2) the Milky Way: a model, with real clusters
GC = 26670.0            # ly to the centre (GRAVITY 2019: 8.178 kpc)


def milky():
    from PIL import Image
    im = Image.open(f'{RAW}/img/mw.jpg').convert('RGB')
    # The Sun sits 134/350 of the half-width below the middle in the annotated version of the same picture (ESO eso1339e).
    half = GC * 350 / 134
    n = 1400
    a = np.asarray(im.resize((n, n), Image.LANCZOS)).astype(float)
    lum = a @ [0.3, 0.59, 0.11]
    from scipy.ndimage import gaussian_filter
    knots = np.clip(lum - gaussian_filter(lum, 9), 0, None)
    yy, xx = np.mgrid[0:n, 0:n]
    rr = np.hypot(xx - n / 2, yy - n / 2) / (n / 2) * half
    w = np.clip(lum - 14, 0, None) ** 1.5 * 0.35 + knots ** 1.7 * 3.2
    w[rr > 62000] = 0
    w[rr < 9000] *= 0.55
    count = 130_000
    k = rng.choice(n * n, count, p=(w / w.sum()).ravel())
    y, x = np.divmod(k, n)
    px = (x + rng.random(count) - n / 2) / (n / 2) * half
    pz = (n / 2 - y - rng.random(count)) / (n / 2) * half
    r = np.hypot(px, pz)
    # Thin disc: sech squared, 300 pc; knots (young stars) thinner; the bar's bulge thick.
    knot = knots[y, x] > 14
    scale = np.where(knot, 260, 900.0) * (1 + np.clip((r - 45000) / 30000, 0, 1))
    py = scale * np.arctanh(rng.uniform(-0.995, 0.995, count))
    bulge = r < 14000
    py = np.where(bulge, rng.normal(0, 1, count) * (500 + 3600 * np.exp(-(r / 5200) ** 2)), py)
    c = a[y, x]
    grey = c.mean(1, keepdims=True)
    c = np.clip(grey + (c - grey) * 1.5, 0, 255)
    c = c / c.max(1, keepdims=True) * np.clip(lum[y, x] * 1.1 + 60, 60, 255)[:, None]
    # A round swarm of old stars in the middle (the bulge), 9% of the points.
    m = count // 11
    g = rng.normal(0, 1, (m, 3)) * [3400, 2600, 3400] * rng.gamma(1.2, 0.8, (m, 1))
    P = np.concatenate([np.stack([px, py, pz], 1), g])
    C = np.concatenate([c, np.tile([255, 214, 150], (m, 1)) * rng.uniform(0.45, 1, (m, 1))])
    S = np.concatenate([np.where(knot, 190, 120) * rng.uniform(0.6, 1.3, count), np.full(m, 120)])
    rec = np.zeros(len(P), np.dtype([('p', '<i2', 4), ('c', 'u1', 4)]))
    rec['p'][:, :3] = np.clip(P / 80000 * 32767, -32767, 32767)
    rec['c'][:, :3] = np.clip(C, 0, 255)
    rec['c'][:, 3] = np.clip(S, 0, 255)
    rec = rec[rng.permutation(len(rec))]
    rec.tofile(f'{OUT}/milky.bin')
    print('milky', len(rec), rec.nbytes)
    # The smooth light between: the same picture, softened, with the points' sparkle left to the points.
    soft = np.asarray(im.resize((1024, 1024), Image.LANCZOS)).astype(float)
    yy, xx = np.mgrid[0:1024, 0:1024]
    edge = np.clip((1 - np.hypot(xx - 511.5, yy - 511.5) / 512) / 0.12, 0, 1)
    soft = np.clip(soft - 8, 0, None) * edge[..., None]
    Image.fromarray(np.clip(soft, 0, 255).astype('u1')).save(f'{OUT}/milky.webp', quality=82)
    # Real things in their measured places: star clusters (Hunt & Reffert 2023), globular clusters (Local Volume Database).
    clusters = []
    for line in open(f'{RAW}/hunt.tsv'):
        f = line.rstrip('\n').split('\t')
        if line.startswith('#') or len(f) < 7 or f[6].strip() != 'o':
            continue
        try:
            l, b, d, age = float(f[1]), float(f[2]), float(f[3]), float(f[4])
        except ValueError:
            continue
        clusters.append([*gal(l, b, d * PC), age])
    cl = np.array(clusters)
    globs = [s for s in csv.DictReader(open(f'{RAW}/lvdb.csv')) if s['table'] == 'gc_harris' and s['distance']]
    gp = gal([float(s['ll']) for s in globs], [float(s['bb']) for s in globs], [float(s['distance']) * 1000 * PC for s in globs])
    dump('milky.json', {'half': half, 'gc': GC, 'scale': 80000, 'count': len(rec),
                        'clusters': [[round(float(x)) for x in c[:3]] + [round(float(c[3]), 1)] for c in cl],
                        'globulars': [[round(float(x)) for x in p] for p in gp], 'globularNames': [s['name'] for s in globs]})
    print('clusters', len(cl), 'young', (cl[:, 3] < 7.5).sum(), 'globulars', len(globs))


# ---------------------------------------------------------------- (3) the neighbours: the Local Volume Database
COMMON = {'M 33': 'Triangulum Galaxy', 'LMC': 'Large Magellanic Cloud', 'SMC': 'Small Magellanic Cloud', 'NGC 5194': 'Whirlpool Galaxy', 'NGC 4594': 'Sombrero Galaxy',
          'M81': "Bode's Galaxy", 'M82': 'Cigar Galaxy', 'M101': 'Pinwheel Galaxy', 'M83': 'Southern Pinwheel', 'NGC 253': 'Sculptor Galaxy', 'NGC 5128': 'Centaurus A',
          'NGC 4826': 'Black Eye Galaxy', 'NGC 6822': "Barnard's Galaxy", 'NGC 628': 'Phantom Galaxy', 'NGC 4631': 'Whale Galaxy', 'NGC 4565': 'Needle Galaxy', 'CIRCINUS': 'Circinus Galaxy', 'NGC 5055': 'Sunflower Galaxy'}


def near():
    out = []
    for s in csv.DictReader(open(f'{RAW}/lvdb.csv')):
        if s['table'] not in ('dwarf_mw', 'dwarf_m31', 'dwarf_local_field', 'dwarf_local_field_distant', 'misc') or not s['distance']:
            continue
        if s['name'] in ('Milky Way',):
            continue
        ra, dec, d = float(s['ra']), float(s['dec']), float(s['distance']) * 1000 * PC
        if s['name'] == 'LMC':
            ra, dec = 80.894, -69.756
        if s['name'] == 'SMC':
            ra, dec = 13.158, -72.80
        m = float(s['M_V'] or -10)
        out.append([COMMON.get(s['name'], s['name']), *[round(float(x)) for x in icrs(ra, dec, d)], round(m, 1)])
    if not any(o[0] == 'M 31' or o[0] == 'Andromeda' for o in out):
        out.append(['Andromeda Galaxy', *[round(float(x)) for x in icrs(10.6847, 41.2688, 776.2e3 * PC)], -21.8])
    out.sort(key=lambda o: o[4])
    dump('near.json', out)
    print(len(out), [o[0] for o in out[:12]])


# ---------------------------------------------------------------- our part of the universe: Cosmicflows-4
def far():
    pos = []
    for line in open(f'{RAW}/cf4.tsv'):
        f = line.rstrip('\n').split('\t')
        try:
            v, dm, ra, dec = float(f[2]), float(f[3]), float(f[5]), float(f[6])
        except (ValueError, IndexError):
            continue
        d = 10 ** (dm / 5 + 1) * PC
        # Far out, the distance from redshift is the surer one.
        d = d if v < 4000 else float(comoving(v / 299792.458)) * 1e9
        if d < 4e6:
            continue
        pos.append(icrs(ra, dec, d))
    p = np.array(pos)
    R = 1.7e9
    p = p[np.linalg.norm(p, axis=1) < R]
    rec = np.zeros(len(p), np.dtype([('p', '<i2', 3), ('t', 'u1'), ('s', 'u1')]))
    rec['p'] = np.round(p / R * 32767)
    rec['t'] = 4
    rec['s'] = rng.integers(0, 256, len(p))
    rec = rec[rng.permutation(len(rec))]
    rec.tofile(f'{OUT}/far.bin')
    d = np.linalg.norm(p, axis=1)
    print('far', len(rec), rec.nbytes, np.percentile(d, [1, 25, 50, 75, 99]) / 1e6)


# ---------------------------------------------------------------- (4) the cosmic web: DESI DR1
def web():
    kinds = [('BGS_ANY', 0), ('LRG', 1), ('ELG_LOPnotqso', 2), ('QSO', 3)]
    P, T, total = [], [], {}
    plane = []
    for name, t in kinds:
        a = np.concatenate([np.load(f'{RAW}/{name}_{c}.npy') for c in ('NGC', 'SGC')])
        total[name] = len(a)
        ra, dec, z = a.T
        off = np.abs(dec - 0.4)
        # Every one inside a thin fan along the celestial equator, where DESI has looked at both ends of the sky ...
        fan = off < {0: 0.85, 1: 1.1, 2: 0.95, 3: 1.6}[t]
        # ... all of those near us, and a fair share of the rest.
        share = {0: 0.04, 1: 0.11, 2: 0.07, 3: 0.12}[t]
        rest = ~fan & (rng.random(len(a)) < np.where((t == 0) & (z < 0.055), 1.0, np.where((t == 0) & (z < 0.1), 0.13, share)))
        for mask, inside in ((fan, 1), (rest, 0)):
            P.append(icrs(ra[mask], dec[mask], comoving(z[mask]) * 1e9))
            T.append(np.full(mask.sum(), t + (8 if inside else 0), 'u1'))
            print(name, 'fan' if inside else 'rest', mask.sum())
    P, T = np.concatenate(P), np.concatenate(T)
    # Boxes of at most 60,000, so what's out of view isn't drawn.
    chunks, blob = [], []

    def split(idx):
        if len(idx) > 60000:
            q = P[idx]
            axis = int(np.argmax(q.max(0) - q.min(0)))
            cut = q[:, axis] > np.median(q[:, axis])
            split(idx[~cut])
            split(idx[cut])
            return
        idx = rng.permutation(idx)
        lo, hi = P[idx].min(0), P[idx].max(0)
        mid, half = (lo + hi) / 2, (hi - lo).max() / 2 * 1.0001
        rec = np.zeros(len(idx), np.dtype([('p', '<i2', 3), ('t', 'u1'), ('s', 'u1')]))
        rec['p'] = np.round((P[idx] - mid) / half * 32767)
        rec['t'] = T[idx] & 7
        rec['s'] = rng.integers(0, 256, len(idx))
        blob.append(rec)
        chunks.append({'o': [float(f'{x:.9g}') for x in mid], 'h': float(f'{half:.6g}'), 'n': len(idx)})

    # The fan and the rest are kept apart, so each can be bright or faint.
    fan = np.flatnonzero(T & 8)
    rest = np.flatnonzero(~(T & 8).astype(bool))
    split(fan)
    nfan = len(chunks)
    split(rest)
    data = np.concatenate(blob)
    data.tofile(f'{OUT}/web.bin')
    dump('web.json', {'chunks': chunks, 'fan': nfan, 'count': len(data), 'fanCount': int(len(fan)), 'catalogue': int(sum(total.values()))})
    print('web', len(data), 'chunks', nfan, len(chunks), data.nbytes / 1e6, 'MB; of', total, sum(total.values()))


# ---------------------------------------------------------------- photographs of the galaxies, laid flat in their true planes
# file, name, RA, Dec, distance (Mly), half-width (arcmin), inclination, position angle, far side (+1: the side 90
# degrees on from the position angle), and where the picture is: its middle (RA, Dec), its width (arcmin), north's
# angle left of up. Inclinations and position angles: de Vaucouleurs RC3 and the literature; 0 = kept as seen from here.
PHOTOS = [
    ('galex', 'Andromeda Galaxy', 10.6847, 41.2688, 2.53, 108, 77, 37.7, 1, None),
    ('eso1424a', 'Triangulum Galaxy', 23.4621, 30.6602, 2.80, 34, 54, 22, 1, (23.4672, 30.6739, 68.01, 90.0)),
    ('eso1914a', 'Large Magellanic Cloud', 80.894, -69.756, 0.162, 225, 0, 0, 1, (81.294, -70.073, 461.9, -2.4)),
    ('eso1714a', 'Small Magellanic Cloud', 13.158, -72.80, 0.203, 135, 0, 0, 1, (13.763, -72.964, 354.4, 1.2)),
    ('heic0710a', "Bode's Galaxy (M81)", 148.888, 69.065, 11.8, 9.4, 58, 157, 1, (148.891, 69.0723, 18.85, 114.0)),
    ('heic0604a', 'Cigar Galaxy (M82)', 148.968, 69.680, 11.5, 3.9, 0, 0, 1, (148.979, 69.6817, 7.91, 50.1)),
    ('eso1152a', 'Sculptor Galaxy (NGC 253)', 11.888, -25.288, 11.4, 15, 75, 52, 1, (11.888, -25.2883, 40.58, 0.0)),
    ('eso1037a', 'NGC 300', 13.7229, -37.6844, 6.1, 13, 42, 111, 1, (13.7229, -37.6842, 30.22, 0.1)),
    ('eso0903a', 'Centaurus A', 201.365, -43.019, 12.0, 11, 0, 0, 1, (201.3654, -43.0193, 22.71, 0.0)),
    ('eso0825a', 'Southern Pinwheel (M83)', 204.2538, -29.8658, 15.2, 8.4, 24, 45, 1, (204.2538, -29.8657, 17.59, 0.0)),
    ('heic0602a', 'Pinwheel Galaxy (M101)', 210.802, 54.349, 21.9, 6.5, 18, 39, 1, (210.802, 54.349, 13.2, -3.5)),
    ('heic0506a', 'Whirlpool Galaxy (M51)', 202.468, 47.2132, 25.8, 4.75, 0, 0, 1, (202.468, 47.2132, 9.56, -91.9)),
    ('opo0328a', 'Sombrero Galaxy (M104)', 189.9976, -11.6231, 31.1, 4.7, 0, 0, 1, (189.997, -11.6227, 9.57, -5.0)),
    ('eso1525a', 'M87, in the Virgo cluster', 187.7059, 12.3911, 53.5, 17, 0, 0, 1, (187.7053, 12.3911, 96.66, 0.0)),
]
CELL = 768


def photos():
    from PIL import Image
    from scipy.ndimage import map_coordinates, median_filter, gaussian_filter
    Image.MAX_IMAGE_PIXELS = None
    atlas = np.zeros((CELL * 4, CELL * 4, 3), 'u1')
    out = []
    for k, (f, name, ra, dec, dist, R, inc, pa, far_side, at) in enumerate(PHOTOS):
        im = Image.open(f'{RAW}/img/{f}.jpg').convert('RGB')
        if max(im.size) > 4096:
            q = 4096 / max(im.size)
            im = im.resize((round(im.size[0] * q), round(im.size[1] * q)), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32)
        H, W = a.shape[:2]
        if at is None:
            # GALEX's Andromeda: solved from the nucleus and NGC 205 (36.5 arcmin off at position angle -46.8).
            q = W / 1400 * 2
            def peak(x, y, r):
                s = gaussian_filter(a[int(y - r):int(y + r), int(x - r):int(x + r)].sum(2), 8)
                j, i = np.unravel_index(s.argmax(), s.shape)
                return np.array([x - r + i, y - r + j])
            core = peak(350 * q, 260 * q, 60)
            sat = peak(410 * q, 351 * q, 60)
            v = sat - core
            scale = np.hypot(*v) / 36.5
            # North's direction in the picture: the satellite's, turned back by its position angle (east is left of north).
            north = math.degrees(math.atan2(-v[1], v[0])) + 46.8 - 90
            centre = core
            print('M31 core', core, 'NGC 205', sat, 'px/arcmin', scale, 'north left of up', north)
        else:
            ra0, dec0, width, north = at
            scale = W / width
            # The galaxy's middle, from the picture's: east and north of it, in arcminutes.
            de = (ra - ra0) * math.cos(math.radians(dec0)) * 60
            dn = (dec - dec0) * 60
            n = math.radians(north)
            up, left = np.array([-math.sin(n), -math.cos(n)]), np.array([-math.cos(n), math.sin(n)])
            centre = np.array([W / 2, H / 2]) + (up * dn + left * de) * scale
        n = math.radians(north)
        # Pixel directions of north and of east (image y runs down).
        dN, dE = np.array([-math.sin(n), -math.cos(n)]), np.array([-math.cos(n), math.sin(n)])
        p = math.radians(pa)
        major = dN * math.cos(p) + dE * math.sin(p)
        minor = -dN * math.sin(p) + dE * math.cos(p)
        cosi = math.cos(math.radians(inc))
        g = (np.arange(CELL) + 0.5) / CELL * 2 - 1
        u, v = np.meshgrid(g, -g)                 # u along the major axis, v (up the tile) along the minor
        X = centre[0] + (major[0] * u + minor[0] * v * cosi) * R * scale
        Y = centre[1] + (major[1] * u + minor[1] * v * cosi) * R * scale
        # Softened first where the tile is coarser than the picture.
        s = max(0, 2 * R * scale / CELL / 2 - 0.4)
        src = np.stack([gaussian_filter(a[..., c], s) if s > 0 else a[..., c] for c in range(3)], -1)
        tile = np.stack([map_coordinates(src[..., c], [Y, X], order=1, cval=0) for c in range(3)], -1)
        # Our own galaxy's stars in front: anything far brighter than what's round it, outside the middle.
        rad = np.hypot(u, v)
        med = np.stack([median_filter(tile[..., c], (int(13 / max(cosi, 0.3)), 13)) for c in range(3)], -1)
        star = (tile.sum(2) > med.sum(2) * 1.7 + 45) & (rad > (0.28 if f != 'eso1914a' else 0.1))
        if f in ('eso0825a', 'eso1037a', 'heic0506a', 'heic0602a'):
            star &= rad > 0.72
        mask = gaussian_filter(star.astype(np.float32), 1.6)[..., None] * 2.2
        tile = tile + (med - tile) * np.clip(mask, 0, 1)
        if inc > 76:
            # A ball of old stars isn't flat: the middle is drawn round, from its light along the major axis.
            r = np.linspace(0, 0.3, 60)
            line = [[tile[CELL // 2 - 4:CELL // 2 + 4, np.clip((CELL / 2 + s * q * CELL / 2).astype(int), 0, CELL - 1)] for s in (1, -1)] for q in [r]][0]
            prof = (line[0].mean(0) + line[1].mean(0)) / 2
            prof = gaussian_filter(np.minimum.accumulate(prof, 0), (3, 0))
            ball = np.stack([np.interp(rad, r, prof[:, c]) for c in range(3)], -1)
            k2 = np.clip((0.26 - rad) / 0.16, 0, 1)[..., None]
            tile = tile * (1 - k2) + ball * k2
        ring = (rad > 0.86) & (rad < 1.0) & (X > 4) & (X < W - 4) & (Y > 4) & (Y < H - 4)
        sky = np.percentile(tile[ring], 60, axis=0) if ring.sum() > 500 else np.zeros(3)
        if f in ('heic0506a', 'heic0602a'):
            sky = np.array([14, 14, 18.0])
        tile = np.clip(tile - sky * 1.05, 0, None)
        inside = np.minimum.reduce([X, W - X, Y, H - Y]) / (0.10 * R * scale)
        fade = np.clip((1 - rad) / 0.34, 0, 1) ** 1.0
        fade = fade * fade * (3 - 2 * fade) * np.clip(inside, 0, 1)
        tile = np.clip(tile * fade[..., None] * 1.1, 0, 255)
        cy, cx = divmod(k, 4)
        atlas[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL] = tile.astype('u1')
        # Its plane in the room: the directions of the tile's right and up.
        d = icrs(ra, dec)
        e = 1e-4
        N = (icrs(ra, dec + e) - icrs(ra, dec - e))
        N /= np.linalg.norm(N)
        E = (icrs(ra + e, dec) - icrs(ra - e, dec))
        E /= np.linalg.norm(E)
        M = N * math.cos(p) + E * math.sin(p)
        m = -N * math.sin(p) + E * math.cos(p)
        V = m * cosi + far_side * d * math.sin(math.radians(inc))
        size = dist * 1e6 * math.radians(R / 60)
        out.append({'n': name, 'p': r2(d * dist * 1e6, 0), 'u': r2(M * size, 0), 'v': r2(V * size, 0), 'cell': k, 'flat': inc == 0})
        print(name, 'half-width', round(size), 'ly')
    Image.fromarray(atlas).save(f'{OUT}/galaxies.webp', quality=84)
    Image.fromarray(atlas).resize((1536, 1536)).save(f'{RAW}/atlas_check.jpg')
    dump('photos.json', out)


# ---------------------------------------------------------------- (5) the edge: Planck's map of the first light
def cmb():
    from PIL import Image
    from scipy.ndimage import gaussian_filter, map_coordinates
    a = np.asarray(Image.open(f'{RAW}/img/planck.jpg').convert('RGB')).astype(np.float32)
    H, W = a.shape[:2]
    h, w = 1024, 2048
    b = np.radians(90 - (np.arange(h) + 0.5) / h * 180)
    lon = np.radians(180 - (np.arange(w) + 0.5) / w * 360)     # longitude, from 180 at the left down to -180, as the picture runs
    # Mollweide: 2t + sin 2t = pi sin b.
    t = b.copy()
    for _ in range(60):
        t -= np.where(np.abs(np.cos(t)) < 1e-6, 0, (2 * t + np.sin(2 * t) - np.pi * np.sin(b)) / np.maximum(2 + 2 * np.cos(2 * t), 1e-6))
    T, L = np.meshgrid(t, lon, indexing='ij')
    x = -L / np.pi * np.cos(T)
    y = np.sin(T)
    X, Y = (x * 0.984 + 1) / 2 * (W - 1), (1 - y * 0.984) / 2 * (H - 1)
    out = np.stack([map_coordinates(a[..., c], [Y, X], order=3, mode='nearest') for c in range(3)], -1)
    # Hot and cold read off the picture's own colours, as one number.
    warm = np.clip(0.5 + gaussian_filter(out[..., 0] - out[..., 2], (1.1, 1.1), mode=('nearest', 'wrap')) / 440, 0, 1)
    Image.fromarray((warm * 255).astype('u1')).save(f'{OUT}/cmb.webp', quality=72)
    print('cmb', warm.mean())


for part in PARTS:
    globals()[part]()

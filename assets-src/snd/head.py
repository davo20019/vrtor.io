"""The Sound Lab's cut-away head, part 1: from BodyParts3D's scan of one man (CC BY 4.0, assets-src/body) to
a solid half head with its airway hollowed out, a painted cut face, and the tongue's shape for each sound.

    python head.py <BodyParts3D objisa folder>      then    blender -b --python head_mesh.py

Frame: BodyParts3D's, in mm: x to his left, -y forward, z up. The right half (x < 0) is kept, and you look at the
cut face from his left, so he faces left, as in a phonetics textbook.
What is scanned: the skin, skull, jaw, teeth, gums, palate, spine and brain. What is drawn here, guided by them:
the airway's outline, and the tongue's shape for each sound. The soft palate is made hanging, as for m and n;
head_mesh.py raises it for the other sounds.
"""
import json, os, sys, re
import numpy as np, cv2
from scipy import ndimage as nd
from scipy.interpolate import splprep, splev

HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE, 'work'); os.makedirs(W, exist_ok=True)
SRC = sys.argv[1]
rng = np.random.default_rng(7)


def load(el):
    v, t = [], []
    for l in open(os.path.join(SRC, el + '.obj')):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '):
            a = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]
            for i in range(1, len(a) - 1): t.append([a[0], a[i], a[i + 1]])
    return np.array(v), np.array(t)


# The jaw hinges here (y, z): the mandible's condyle.
TMJ = np.array([-93.0, 1503.0])
Y0, Y1, Z0, Z1 = -214.0, 32.0, 1352.0, 1646.0       # what the cut face's picture covers

# The airway in the cut plane (y, z): lips, mouth, throat, voice box, windpipe; then the nose.
ORAL = [(-218, 1457.4), (-190, 1457.2), (-186.5, 1457.8), (-184.6, 1461), (-183, 1464), (-180, 1465), (-176, 1464), (-170.5, 1464), (-167, 1468),
        (-162, 1471.5), (-155, 1474), (-140, 1475), (-127, 1473.2), (-120, 1469), (-114, 1462.5), (-110, 1455.8), (-107.4, 1452.8), (-105, 1453.6), (-104.4, 1457.5),
        (-106, 1464.5), (-110.5, 1472), (-117, 1478), (-120, 1484), (-108, 1489), (-100, 1484), (-98.2, 1476), (-97.5, 1466), (-95, 1455), (-92.5, 1440), (-90, 1425), (-90.5, 1409), (-92.5, 1404.5), (-95, 1408),
        (-97, 1413), (-99.5, 1411), (-101.5, 1404), (-100, 1398), (-97, 1390), (-96, 1370), (-95, 1340), (-107, 1340), (-109, 1370), (-111, 1390),
        (-112.5, 1400), (-114.5, 1406), (-113.5, 1414), (-111.5, 1425), (-109.3, 1437), (-110.8, 1440), (-112.6, 1437),
        (-114.5, 1430), (-119, 1431), (-130, 1433), (-145, 1435.5), (-160, 1438), (-167, 1441), (-171, 1445.5), (-175, 1446),
        (-178.5, 1447.5), (-180.3, 1450.5), (-182, 1453.4), (-186, 1454.6), (-190, 1454.6), (-218, 1454.4)]
NOSE = [(-187, 1483.5), (-184, 1494), (-177, 1507), (-163, 1517), (-142, 1518), (-127, 1513), (-119, 1505), (-110, 1500),
        (-102, 1496), (-98.5, 1488), (-98.3, 1481), (-104, 1479), (-112, 1480.5), (-125, 1481.5), (-150, 1482), (-168, 1481), (-181, 1480.5)]


def smooth_poly(p, n=600, s=1.0):
    p = np.array(p + [p[0]], float)
    tck, _ = splprep(p.T, s=s * len(p) * .05, per=True, k=3)
    return np.array(splev(np.linspace(0, 1, n), tck)).T


def raster(poly, y, z):
    """Signed distance (mm, + inside) of a polygon, over the grids y, z (regular)."""
    dy, dz = y[1] - y[0], z[1] - z[0]; k = 16
    im = np.zeros((len(z), len(y)), np.uint8)
    q = np.round(np.stack([(poly[:, 0] - y[0]) / dy, (poly[:, 1] - z[0]) / dz], 1) * k).astype(np.int32)
    cv2.fillPoly(im, [q], 1, shift=4)
    return (nd.distance_transform_edt(im) - nd.distance_transform_edt(1 - im)) * dy


S = lambda t: (lambda c: c * c * (3 - 2 * c))(np.clip(t, 0, 1))


def width(y, z):
    """Half the airway's width, in mm, about the cut plane: wide at the cheeks, narrow at the windpipe."""
    mouth = 30 * S((-112 - y) / 22) * S((z - 1430) / 6)
    lips = S((-183 - y) / 5)
    mouth = mouth * (1 - lips) + 24 * lips
    throat = 15 * S((z - 1404) / 16) + 7.5
    nose = 11 + 5 * S((1500 - z) / 18)
    return np.where(z > 1478, nose, np.maximum(mouth, throat * (1 - S((-120 - y) / 30) * .5)))


def solid():
    h = .8
    x = np.arange(-116, 6 + h / 2, h); y = np.arange(Y0 - 2, Y1, h); z = np.arange(Z0 - 6, Z1 + 2, h)
    v, t = load('FJ2810')
    p = v[t]; p = p[(p[:, :, 2].max(1) > z[0]) & (np.abs(p[:, :, 0]).min(1) < 125)]
    full = np.arange(-116, 116 + h, h)
    vox = np.zeros((len(full), len(y), len(z)), bool)
    area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2
    n = np.ceil(area / (h * .4) ** 2).astype(int) + 3
    for k in range(0, len(p), 20000):
        i = np.repeat(np.arange(k, min(k + 20000, len(p))), n[k:k + 20000])
        r = rng.random((len(i), 2)); fl = r.sum(1) > 1; r[fl] = 1 - r[fl]
        q = p[i, 0] + r[:, :1] * (p[i, 1] - p[i, 0]) + r[:, 1:] * (p[i, 2] - p[i, 0])
        j = np.round((q - [full[0], y[0], z[0]]) / h).astype(int)
        j = j[((j >= 0) & (j < vox.shape)).all(1)]; vox[tuple(j.T)] = True
    vox[0, :, z < 1425] = vox[-1, :, z < 1425] = True       # the shoulders run out of the grid: close them off
    vox[:, -1, z < 1425] = True
    # the eyes are open in the scan: shut, so that the head is solid behind them
    eye = (slice(int((-56 - full[0]) / h), int((56 - full[0]) / h)), slice(0, int((-140 - y[0]) / h)), slice(int((1494 - z[0]) / h), int((1536 - z[0]) / h)))
    vox[eye] |= nd.binary_closing(vox[eye], iterations=9)
    for k in range(vox.shape[2]): vox[:, :, k] = nd.binary_fill_holes(nd.binary_closing(np.pad(vox[:, :, k], 4), iterations=2))[4:-4, 4:-4]
    # and where the face's openings still let the outside in: by slices the other two ways
    for k in range(vox.shape[0]): vox[k] = nd.binary_fill_holes(vox[k])
    for k in range(vox.shape[1]): vox[:, k] = nd.binary_fill_holes(vox[:, k])
    shut = nd.binary_closing(vox[:, :, int((1496 - z[0]) / h):int((1536 - z[0]) / h)], structure=np.ones((1, 1, 3)), iterations=9)
    vox[:, :, int((1496 - z[0]) / h):int((1536 - z[0]) / h)] |= shut
    vox = nd.binary_erosion(vox)                     # the sampling fattens it by about a voxel
    vox = vox[(full > x[0] - h / 2) & (full < x[-1] + h / 2)]
    head = nd.distance_transform_edt(vox) - nd.distance_transform_edt(~vox)
    head = nd.gaussian_filter(head.astype(np.float32), 1.5) * h
    # the foot of the neck, trimmed to an oval, as a bust is
    X, Y = np.meshgrid(x, y, indexing='ij'); oval = (1 - np.sqrt((X / 68) ** 2 + ((Y + 74) / 76) ** 2)) * 68
    for k, zz in enumerate(z): 
        a, b = head[:, :, k], oval + 70 * S((zz - 1384) / 70) ** 2; t = np.clip(.5 + (b - a) / 24, 0, 1); head[:, :, k] = b + (a - b) * t - 12 * t * (1 - t) * S((1450 - zz) / 40)
    yy, zz = np.meshgrid(y, z)
    w = width(yy, zz)
    air = np.full((len(x), len(y), len(z)), -50., np.float32)
    for poly in (ORAL, NOSE):
        d = raster(smooth_poly(poly), y, z)          # over (z, y)
        for i, xx in enumerate(x):
            # a rounded hollow: how deep inside the outline you must be to be this far from the plane
            need = 5.5 * (np.abs(xx) / w) ** 3
            air[i] = np.maximum(air[i], np.where(np.abs(xx) < w * 1.4, d - need, -50).T)
    air = nd.gaussian_filter(air, .8)
    f = np.minimum(head, -air)
    print('solid', f.shape, (f > 0).mean())
    np.savez(os.path.join(W, 'solid.npz'), f=f.astype(np.float32), air=air.astype(np.float32), head=head.astype(np.float32), x=x, y=y, z=z, h=h)


# ------------------------------------------------------------------ the tongue, sound by sound

# Its upper surface from the tip back to the root (y, z), with the jaw's opening (degrees) and the lips.
# tip, blade, front, top, back, upper root, root. Where each goes: the sounds' textbook descriptions, on this mouth.
SHAPES = {
    'ih': dict(jaw=3.4, t=[(-169, 1444), (-165, 1452), (-155, 1461.5), (-142, 1465.5), (-124, 1459), (-114.5, 1448), (-114.5, 1436)]),
    'ee': dict(jaw=2.2, t=[(-170.5, 1446), (-167, 1455), (-157, 1467), (-144, 1471.5), (-126, 1463), (-116, 1450), (-117, 1437)]),
    'eh': dict(jaw=6.0, t=[(-168.5, 1438), (-164.5, 1446), (-153.5, 1455), (-140, 1459.5), (-122, 1455.5), (-112, 1446), (-112.5, 1435)]),
    'ae': dict(jaw=9.0, t=[(-168, 1432), (-163.5, 1439.5), (-152, 1448.5), (-138, 1453.5), (-120, 1451.5), (-110, 1444), (-110.5, 1434)]),
    'ah': dict(jaw=9.0, t=[(-162, 1432.5), (-157.5, 1439), (-146.5, 1445.5), (-131, 1451), (-114, 1452), (-104.5, 1443.5), (-106.5, 1433)]),
    'ao': dict(jaw=7.0, t=[(-160, 1436), (-155.5, 1442.5), (-145, 1449.5), (-129.5, 1457), (-113.5, 1457.5), (-104.8, 1446.5), (-107.5, 1434)]),
    'ou': dict(jaw=3.6, t=[(-163, 1443), (-158.5, 1450.5), (-148, 1458.5), (-133, 1465), (-117.5, 1462.5), (-109, 1450), (-112, 1436)]),
    'oo': dict(jaw=2.6, t=[(-162, 1444), (-157.5, 1452), (-147.5, 1461.5), (-133, 1469), (-117.5, 1466), (-109.5, 1451.5), (-113, 1436.5)]),
    'uh': dict(jaw=6.5, t=[(-165, 1434.5), (-160, 1442), (-149, 1450.5), (-134, 1457.5), (-117, 1455.5), (-107.5, 1446), (-109.5, 1434)]),
    'schwa': dict(jaw=4.4, t=[(-167.5, 1441), (-163, 1448), (-152, 1455.5), (-137, 1459.5), (-119.5, 1456.3), (-110, 1446.3), (-111.2, 1434.7)]),
    'er': dict(jaw=3.0, t=[(-160.5, 1447.5), (-157.5, 1456), (-150, 1465), (-138, 1468.5), (-121, 1459.5), (-109, 1447), (-107.5, 1434)]),
    'rest': dict(jaw=2.2, t=[(-168.5, 1444.5), (-163, 1451), (-151, 1458), (-137, 1462), (-119.5, 1457.5), (-110.5, 1447), (-111.5, 1435)]),
    'th': dict(jaw=3.6, t=[(-186.5, 1449.5), (-177, 1453), (-161, 1456), (-143, 1460.5), (-123, 1457), (-112.5, 1447), (-113, 1435)]),
    's': dict(jaw=1.2, t=[(-173.5, 1456), (-168.5, 1463.2), (-156, 1465.5), (-141, 1465.5), (-123, 1458.5), (-113, 1447), (-113.5, 1435)]),
    'sh': dict(jaw=1.4, t=[(-167.5, 1453.5), (-163.5, 1463.5), (-155, 1468.5), (-141.5, 1469.3), (-124.5, 1461.5), (-113.8, 1448.5), (-114, 1436)]),
    't': dict(jaw=1.6, t=[(-174.2, 1459.8), (-170, 1465.6), (-158.5, 1464.8), (-142.5, 1463), (-123.5, 1458), (-113, 1447), (-113.5, 1435)]),
    'l': dict(jaw=3.2, t=[(-174.2, 1459.6), (-170, 1465.2), (-160, 1460.8), (-144, 1456.8), (-123, 1457.5), (-110.5, 1448), (-111, 1435)]),
    'k': dict(jaw=2.6, t=[(-166, 1445), (-161.5, 1452.5), (-151, 1461.5), (-136, 1470.2), (-119.5, 1472), (-109.3, 1459), (-112, 1438)]),
    'ng': dict(jaw=2.6, t=[(-166, 1445), (-161.5, 1452.5), (-151, 1460.5), (-136, 1468), (-120.5, 1468.2), (-110.5, 1454.5), (-112.5, 1437)]),
}
# What the head does for each step of a sound: the tongue (a shape, or a blend of them), and the lips and soft palate where
# they aren't at rest. stop: where the air is held (y, mm). The app's sounds.js says which steps make which sound.
P = lambda tongue, **k: dict(dict(close=0, bite=0, spread=0, round=0, velum=1), tongue=tongue if isinstance(tongue, dict) else {tongue: 1}, **k)
POSES = {
    'ee': P('ee', spread=1), 'ih': P('ih', spread=.4), 'eh': P('eh', spread=.3), 'ei': P({'eh': .5, 'ih': .5}, spread=.4), 'ae': P('ae', spread=.5), 'a': P({'ae': .5, 'ah': .5}),
    'ah': P('ah'), 'ao': P('ao', round=.55), 'o': P({'ao': .45, 'ou': .55}, round=.6), 'ou': P('ou', round=.5), 'ow': P('ou', round=.85), 'oo': P('oo', round=1),
    'uh': P('uh'), 'schwa': P('schwa'), 'er': P('er', round=.3), 'r': P('er', round=.5), 'w': P('oo', round=1.1),
    'p': P('rest', close=1, jaw=1.0, stop=-186), 'm': P('rest', close=1, jaw=1.0, velum=0, nose=1), 'f': P('rest', bite=1, spread=.1),
    'th': P('th', spread=.2), 's': P('s', spread=.5), 'sh': P('sh', round=.55),
    't': P('t', spread=.2, stop=-171), 'n': P('t', spread=.2, velum=0, nose=1), 'l': P('l', spread=.1),
    'k': P('k', stop=-121), 'ng': P('ng', velum=.12, nose=1), 'h': P('schwa'),
}


def jaw(p, deg):
    """A point of the jaw (y, z) with the mouth open by deg."""
    a = np.radians(deg); d = np.asarray(p, float) - TMJ
    return TMJ + np.stack([d[..., 0] * np.cos(a) - d[..., 1] * np.sin(a), d[..., 0] * np.sin(a) + d[..., 1] * np.cos(a)], -1)


def tongue_outline(s):
    tip = s['t'][0]
    jw = lambda p: tuple(jaw(p, s['jaw']))
    under = [(tip[0] + 2.2, tip[1] - 4.2), ((tip[0] + 2 * jw((-160, 1441))[0]) / 3, (tip[1] - 8 + 2 * jw((-160, 1441))[1]) / 3), jw((-158, 1434.5)), jw((-146, 1430))]
    low = [tuple(jaw((-132, 1426.5), s['jaw'] * .45)), (-120, 1427), (-114.5, 1429.5)]
    pts = np.array(list(reversed(low)) + list(reversed(under)) + s['t'] + [low[-1]], float)
    tck, u = splprep(pts.T, s=0, per=True, k=3)
    fine = np.array(splev(np.linspace(0, 1, 2000), tck)).T
    # the same number of points on the same stretch for every sound: tip (the end of `under`) is the split
    i0 = len(low) + len(under); a = u[i0]
    N = [40, 80]
    t = np.r_[np.linspace(0, a, N[0], endpoint=False), np.linspace(a, 1, N[1], endpoint=False)]
    q = np.array(splev(np.linspace(0, 1, 4000), tck)).T
    # even spacing along each stretch
    def even(t0, t1, n):
        m = np.array(splev(np.linspace(t0, t1, 600), tck)).T
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(m, axis=0), axis=1))]
        w = np.linspace(0, l[-1], n, endpoint=False)
        return np.stack([np.interp(w, l, m[:, 0]), np.interp(w, l, m[:, 1])], 1)
    out = np.r_[even(0, a, N[0]), even(a, 1, N[1])]
    hub = np.array(jaw((-150, 1437), s['jaw'])) * .7 + np.array([-128, 1440]) * .3
    return out, hub


def speech():
    """The tongue's shapes, and for each pose the air's way past it, the jaw, the lips and the palate: work/speech.json."""
    data = {'tmj': TMJ.tolist(), 'shapes': {}, 'poses': {}}
    made = {k: tongue_outline(s) for k, s in SHAPES.items()}
    for k, (out, hub) in made.items(): data['shapes'][k] = dict(outline=out.round(3).tolist(), hub=hub.round(3).tolist())
    for k, s in POSES.items():
        mix = s['tongue']; out = sum(made[q][0] * w for q, w in mix.items()); deg = s.get('jaw', sum(SHAPES[q]['jaw'] * w for q, w in mix.items()))
        top = out[40:][::-1]                     # from the root to the tip
        air = [(-102, 1352), (-103, 1375), (-105, 1395), (-107, 1404), (-104.5, 1415), (-101, 1430)]
        if s.get('nose'):                        # behind the hanging palate, along the nose, and out of the nostril
            air += [(-99.5, 1445), (-100, 1458), (-102.5, 1470), (-107, 1481), (-114, 1489), (-128, 1493.5), (-146, 1494), (-162, 1492.5), (-175, 1489), (-185, 1483.5), (-193, 1476), (-200, 1464), (-206, 1448), (-211, 1430)]
        else:
            for yy in (-103, -108, -114, -122, -132, -142, -152, -160, -167, -173, -178):
                d = np.abs(top[:, 0] - yy); c = top[d < 1.2]
                tz = c[:, 1].max() if len(c) else jaw((yy, 1444), deg)[1]
                rz = np.interp(yy, [-176, -170.5, -167, -162, -155, -140, -125, -115, -108, -104, -98], [1457, 1464, 1468, 1471.5, 1474, 1475, 1473.5, 1470.5, 1465.5, 1460.5, 1462])
                if yy < -173: rz = 1455; tz = min(tz, jaw((-178, 1453.6), deg)[1])
                air.append((yy, (max(tz, rz - 30) + rz) / 2 if yy < -106 else (tz + rz) / 2 if len(c) else 1452))
            lo = jaw((-190, 1454), deg)[1]; f = s['round'] * 5
            air += [(-184, (1455.5 + jaw((-183, 1452), deg)[1]) / 2), (-190, (1456.5 + lo) / 2), (-202 - f, (1456.5 + lo) / 2 - .5), (-222 - f, (1456 + lo) / 2 - 2), (-246 - f, (1456 + lo) / 2 - 5)]
        a = np.array(air); tck, _ = splprep(a.T, s=6, k=3)
        a = np.array(splev(np.linspace(0, 1, 60), tck)).T
        data['poses'][k] = dict(tongue=mix, jaw=deg, **{q: s[q] for q in ('close', 'bite', 'spread', 'round', 'velum')}, air=a.round(2).tolist(),
                                **({'stop': round(float(np.argmax(a[:, 0] < s['stop']) / 59), 3)} if 'stop' in s else {}), **({'nose': 1} if s.get('nose') else {}))
    json.dump(data, open(os.path.join(W, 'speech.json'), 'w'))


# ------------------------------------------------------------------ the cut face's picture

def fill(el, x0, y, z):
    """Where the plane x = x0 cuts a closed mesh, as a mask over the grids."""
    v, t = el if isinstance(el, tuple) else load(el)
    d = v[t][:, :, 0] - x0; m = (d.min(1) < 0) & (d.max(1) >= 0)
    out = np.zeros((len(z), len(y)), bool)
    if not m.any(): return out
    k = 4; seg = []
    for q, e in zip(v[t][m], d[m]):
        pts = [q[i] + e[i] / (e[i] - e[(i + 1) % 3]) * (q[(i + 1) % 3] - q[i]) for i in range(3) if (e[i] < 0) != (e[(i + 1) % 3] < 0)]
        if len(pts) == 2: seg.append((pts[0][1:], pts[1][1:]))
    seg = np.array(seg); dy = y[1] - y[0]
    for r, zz in enumerate(z):
        a, b = seg[:, 0], seg[:, 1]
        c = (a[:, 1] <= zz) != (b[:, 1] <= zz)
        if not c.any(): continue
        xs = np.sort(a[c, 0] + (zz - a[c, 1]) / (b[c, 1] - a[c, 1]) * (b[c, 0] - a[c, 0]))
        for q in range(0, len(xs) - 1, 2):
            i0, i1 = np.searchsorted(y, xs[q]), np.searchsorted(y, xs[q + 1]); out[r, i0:i1] = True
    return out


def noise(shape, s, seed=1):
    a = np.random.default_rng(seed).standard_normal(shape).astype(np.float32); sg = (s, s) if np.isscalar(s) else s
    a = nd.gaussian_filter(a, sg); return (a - a.mean()) / a.std()


def face(body_json):
    n = 2048
    y = np.linspace(Y0, Y1, n); z = np.linspace(Z0, Z1, n)
    mmy, mmz = (Y1 - Y0) / n, (Z1 - Z0) / n
    sh = (n, n)
    rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    img = np.zeros((n, n, 3), np.float32)
    def put(m, col, a=1.0):
        a = (m * a)[..., None]; img[:] = img * (1 - a) + np.asarray(col) * a
    soft = lambda m, s=.8: nd.gaussian_filter(m.astype(np.float32), s)
    dist = lambda m: nd.distance_transform_edt(m, sampling=(mmz, mmy))
    g = np.load(os.path.join(W, 'solid.npz'))
    ix = int(np.argmin(np.abs(g['x'] + .5)))
    up = lambda a: nd.map_coordinates(a, np.meshgrid((y - g['y'][0]) / g['h'], (z - g['z'][0]) / g['h'], indexing='xy'), order=1, mode='nearest').astype(np.float32)
    head = up(g['head'][ix]); air = up(g['air'][ix])
    yy, zz = np.meshgrid(y, z)
    fine, mid, big = noise(sh, 1.2, 1), noise(sh, 6, 2), noise(sh, 40, 3)
    # flesh: muscle inside, fat toward the skin
    stria = noise(sh, (1.2, 14), 4)
    ang = nd.rotate(noise((2900, 2900), (1.4, 26), 5), 62, reshape=False, order=1)[426:426 + n, 426:426 + n]
    muscle = rgb('#9b4840') + (stria * 5 + mid * 4)[..., None] + (ang * 7 * (yy > -95))[..., None]
    img[:] = muscle
    fatw = 4.5 + 2 * noise(sh, 60, 8) + 9 * S((yy + 60) / 60) * S((1420 - zz) / 60) + 5 * S((-150 - yy) / 20) * S((1435 - zz) / 15)
    fat = S((fatw - head) / 2.2)
    lob = noise(sh, 5, 9)
    put(fat, np.stack([rgb('#e6b877')] * 1)[0][None, None] + (lob * 9 + fine * 4)[..., None])
    skin = S((2.6 - head) / .5)
    put(skin, rgb('#d8a07e')[None, None] + (fine * 4)[..., None])
    # brain
    nodes = json.load(open(body_json))['nodes']
    names = {e['el']: (e['name'], e.get('tissue')) for e in nodes if e.get('el')}
    brain = np.zeros(sh, bool); rims = np.zeros(sh, np.float32); white = np.zeros(sh, bool); cereb = np.zeros(sh, bool); stem = np.zeros(sh, bool)
    for el, (nm, ti) in names.items():
        if ti not in ('brain', 'whitematter') or not os.path.exists(os.path.join(SRC, el + '.obj')) or el.startswith('Z'): continue
        v, t = load(el)
        x0 = -5.0 if not re.search(r'Cerebell|Pons|Medulla|Midbrain|Peduncle|Corpus call', nm) else -1.5
        if v[:, 0].min() > x0 or v[:, 0].max() < x0 or v[:, 2].min() < 1400: 
            if not re.search('Medulla', nm): continue
        m = fill((v, t), x0, y, z)
        if not m.any(): continue
        if 'Cerebell' in nm: cereb |= m
        elif re.search(r'Pons|Medulla|Midbrain|Peduncle', nm): stem |= m
        elif ti == 'whitematter': white |= m
        else:
            brain |= m; rims = np.maximum(rims, soft(m & (dist(m) < .55), 1))
    skullin = np.zeros(sh, bool)
    # bones
    bones = {}
    for el, (nm, ti) in names.items():
        if el.startswith('Z') or not os.path.exists(os.path.join(SRC, el + '.obj')): continue
        if ti == 'bone' and re.search(r'Frontal bone|Occipital|Sphenoid|Ethmoid|axilla|alatine|Vomer|Mandible|[Cc]ervical vertebra|First thoracic|Axis|Atlas|Hyoid|nasal bone|Right nasal', nm) and not nm.startswith('Left'):
            v, t = load(el); bones[nm] = fill((v, t), -1.2 if v[:, 0].max() > 0 and v[:, 0].min() < -1.2 else v[:, 0].max() - 3, y, z)
    discs = np.zeros(sh, bool)
    for el, (nm, ti) in names.items():
        if 'Intervertebral disk' in nm and re.search('axis|cervical', nm): discs |= fill(el, -1, y, z)
    bone = np.zeros(sh, bool)
    for m in bones.values(): bone |= m
    print('bones', {k: int(v.sum()) for k, v in bones.items()})
    # the skull's vault is thin where its halves meet: close its gaps, then what it holds is brain, in fluid
    shell = head > 7.5
    vault = (zz > 1535) & (head > 5.5) & (head < 11.5)
    bone |= vault
    inside = (head > 11.5) & (zz > 1535) | nd.binary_dilation(brain | cereb | stem, iterations=14)
    inside &= ~bone & (head > 8) & (air < -4)
    put(soft(inside, 2), rgb('#5c2f35'))
    cord = (np.abs(yy - np.interp(zz, [1352, 1400, 1440, 1475, 1500], [-40, -62, -66, -64, -66])) < 5.2) & (zz < 1500)
    put(soft(cord, 2), rgb('#e8d7bd')[None, None] + (fine * 3)[..., None])
    b = nd.binary_closing(brain, iterations=6)
    d = dist(b & ~(rims > .4))
    put(soft(b, 1), rgb('#c08a83')[None, None] + (mid * 4 + fine * 2)[..., None])
    put(S((d - 2.6) / .7) * b, rgb('#ecd6c4')[None, None] + (fine * 3)[..., None])
    put(rims * b, rgb('#7a3f42'), .75)
    put(soft(nd.binary_closing(white, iterations=2), 1), rgb('#f2e4d2')[None, None] + (fine * 3)[..., None])
    put(soft(stem, 1), rgb('#e6cdb8')[None, None] + (stria * 3 + fine * 3)[..., None])
    if cereb.any():
        dc = dist(cereb)
        put(soft(cereb, 1), rgb('#bd837c'))
        cy, cz = yy[cereb].mean(), zz[cereb].mean(); th = np.arctan2(zz - cz, yy - cy); r = np.hypot(yy - cy, zz - cz)
        tree = np.sin(th * 15 + noise(sh, 22, 11) * 1.3) + .8 * np.sin(th * 41 + noise(sh, 12, 13) * 1.2) * S((r - 9) / 8) > .75
        put(soft(cereb & tree & (dc > 1.6) & (r > 5), 1.2), rgb('#efdcc8'))
        put(soft(cereb & (r < 8), 3), rgb('#efdcc8'))
    # bone: a hard rim round a sponge
    bone = nd.binary_opening(bone, iterations=1); db = dist(bone)
    sponge = noise(sh, 3.0, 12)
    put(soft(bone, .8), rgb('#f0e3c6')[None, None] + (fine * 3)[..., None])
    put(S((db - 1.1) / .5) * bone, rgb('#dcb98a')[None, None] + (np.clip(sponge, -1.2, 1.2) * 20)[..., None] * [1, .95, .8])
    put(soft(discs, 1), rgb('#c9d3d0')[None, None] + (stria * 4)[..., None])
    # the linings
    put(soft((bone | discs) & (db < .35), .8), rgb('#b98f63'), .5)
    put(S((air + 2.1) / .7), rgb('#e08a82')[None, None] + (fine * 4)[..., None])
    put(S((air + .55) / .4), rgb('#f2a89d'))
    sh_ = 1 - .16 * S((6 + air) / 5)                        # a little shade round the hollows
    img[:] = img * sh_[..., None] + big[..., None] * 1.5
    out = np.clip(img, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(W, 'face.png'), out[::-1, :, ::-1])


if __name__ == '__main__':
    what = sys.argv[3:] or ['solid', 'speech', 'face']
    if 'solid' in what: solid()
    if 'speech' in what: speech()
    if 'face' in what: face(sys.argv[2])

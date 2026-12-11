"""The boulders and stones, and the grain of broken rock. Step one of two: solids cut by planes, with bites, caves and cracks taken out
of them and their faces broken up, turned into fine meshes. Step two, rockmesh.py, thins them in Blender and writes the models.

    python rocks.py WORKDIR PUBLICDIR [names]
    blender -b --factory-startup -P rockmesh.py -- WORKDIR ../../apps/taurus/public/models [names]

Station 6: the split boulder's two big pieces are drawn from AS17-140-21494, 21496 and 21497 (from uphill) and AS17-146-22294 (from the
Rover), scaled by the man beside them. Axes while drawing: u to the right and z towards the photographer, y up, metres; written out with
x = -u, so that a piece is put down with its yaw pointing at him.
"""
import sys
import warnings
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

warnings.filterwarnings('ignore', 'divide|overflow|invalid')   # numpy on a Mac cries wolf
WORK, PUB, want = sys.argv[1], sys.argv[2], sys.argv[3:]
A = lambda *v: np.array(v, 'f8')


# ---------------------------------------------------------------- noise
class Noise:
    def __init__(self, seed, box):
        self.r = np.random.default_rng(seed)
        self.lo, self.hi = box
        self.seed = seed

    def value(self, P, cell):
        """Smooth noise, about -1 to 1, features `cell` metres across."""
        g = np.ceil((self.hi - self.lo) / cell).astype(int) + 4
        v = self.r.normal(size=g) * 0.6
        q = (P - self.lo) / cell + 1.5
        return ndi.map_coordinates(v, q.T, order=2, mode='nearest')

    def cells(self, P, cell):
        """Nearest of points strewn about `cell` apart: its number, the way to it, and how near the next one is."""
        n = np.ceil((self.hi - self.lo) / cell).astype(int) + 2
        g = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3)
        pts = self.lo + (g + self.r.random(g.shape) - 0.5) * cell
        d, i = cKDTree(pts).query(P, k=2, workers=-1)
        return i[:, 0], P - pts[i[:, 0]], d[:, 0], d[:, 1]

    def facets(self, P, cell, tilt):
        """Flat broken faces: each cell a plane of its own, with a step down to the next."""
        i, o, *_ = self.cells(P, cell)
        m = i.max() + 1
        way = self.r.normal(size=(m, 3))
        way /= np.linalg.norm(way, axis=1)[:, None]
        step = self.r.uniform(-0.07, 0.07, m) * cell
        return (way[i] * o).sum(1) * tilt + step[i]


# ---------------------------------------------------------------- solids: how far outside (metres, negative within)
def plane(n, at):
    n = A(*n)
    n /= np.linalg.norm(n)
    return lambda P: (P - A(*at)) @ n


def through(a, b, c, inside):
    a, b, c = A(*a), A(*b), A(*c)
    n = np.cross(b - a, c - a)
    if (A(*inside) - a) @ n > 0:
        n = -n
    return plane(n, a)


def both(*fs):
    return lambda P: np.max([f(P) for f in fs], 0)


def either(*fs):
    return lambda P: np.min([f(P) for f in fs], 0)


def without(f, g):
    return lambda P: np.maximum(f(P), -g(P))


def ball(c, r, rot=None):
    c, r = A(*c), A(*r)
    R = np.eye(3) if rot is None else rot

    def f(P):
        q = (P - c) @ R.T / r
        k = np.linalg.norm(q, axis=1)
        return (k - 1) * r.min()
    return f


def rod(a, b, r):
    a, b = A(*a), A(*b)

    def f(P):
        w = P - a
        t = np.clip(w @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        return np.linalg.norm(w - t[:, None] * (b - a), axis=1) - r
    return f


def block(c, s, turn=(0, 0, 0)):
    """A brick, turned (degrees about u, y, z)."""
    R = np.eye(3)
    for ax, t in enumerate(np.radians(turn)):
        i, j = [(1, 2), (2, 0), (0, 1)][ax]
        M = np.eye(3)
        M[i, i] = M[j, j] = np.cos(t)
        M[i, j], M[j, i] = -np.sin(t), np.sin(t)
        R = M @ R
    c, h = A(*c), A(*s) / 2
    return lambda P: np.max(np.abs((P - c) @ R) - h, 1)


def build(name, f, lo, hi, vox, seed, rough=1.0, scale=1.0, bend=0.10, smooth=None, cracks=(), depth=0.16):
    """scale: how big the breaks are (1 for a boulder of several metres). smooth: f(P) 0..1, where the faces are clean."""
    if want and name not in want:
        return
    lo, hi = A(*lo), A(*hi)
    n = np.ceil((hi - lo) / vox).astype(int)
    ax = [lo[k] + np.arange(n[k]) * vox for k in range(3)]
    V = np.full(n, 1.0, 'f4')
    N = Noise(seed, (lo - 1, hi + 1))
    # First roughly, to know where the surface is.
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    d = f(G)
    near = np.abs(d) < 0.55 * scale
    P = G[near]
    warp = np.stack([N.value(P, 1.3 * scale) for _ in range(3)], 1) * bend * scale + np.stack([N.value(P, 0.35 * scale) for _ in range(3)], 1) * 0.05 * scale
    Q = P + warp
    e = f(Q)
    k = np.ones(len(P)) * rough
    if smooth is not None:
        k = k * (1 - 0.8 * np.clip(smooth(P), 0, 1))
    patch = 0.45 + 0.55 * np.clip(0.5 + N.value(P, 0.9 * scale), 0, 1.2)
    e = e + N.facets(Q, 1.25 * scale, 0.12) * (0.35 + 0.65 * k)
    e = e + N.facets(Q, 0.50 * scale, 0.30) * k * patch
    e = e + N.facets(Q, 0.21 * scale, 0.34) * k * patch
    e = e + (np.abs(N.value(P, 0.28 * scale)) * -0.05 + N.value(P, 0.11 * scale) * 0.030) * scale * k * patch
    # Pits.
    i, _, d0, _ = N.cells(P, 0.27 * scale)
    wide = N.r.random(i.max() + 1)
    e = e + np.clip(np.where(wide > 0.7, 0.10 * wide, 0)[i] * scale - d0, 0, 1) * 0.8 * k
    for (cn, cat, wide) in cracks:
        c = np.abs(plane(cn, cat)(Q) + N.value(P, 0.5 * scale) * 0.10 * scale)
        gone = np.clip(N.value(P, 1.6 * scale) + 0.5, 0, 1)
        e = e + np.clip(1 - c / wide, 0, 1) * depth * scale * gone
    d[near] = e
    V = d.reshape(n).astype('f4')
    V = ndi.gaussian_filter(V, 0.55)
    V = np.pad(V, 1, constant_values=1.0)
    v, t, _, _ = marching_cubes(V, 0.0)
    v = (v - 1) * vox + lo
    # The largest piece only.
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    g = coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (len(v), len(v)))
    _, lab = connected_components(g, directed=False)
    best = np.bincount(lab).argmax()
    t = t[lab[t[:, 0]] == best]
    used, inv = np.unique(t, return_inverse=True)
    v, t = v[used], inv.reshape(-1, 3)
    v[:, 0] *= -1
    np.savez(f'{WORK}/{name}.npz', v=v.astype('f4'), t=t.astype('i4'))
    print(name, len(v), 'points', len(t), 'triangles', np.ptp(v, 0).round(2), flush=True)


# ---------------------------------------------------------------- the split boulder: the tall piece (2)
def two():
    mid = (0.3, 2.2, -0.6)
    a, b, c = (-0.1, 0, 2.35), (4.3, 0, -0.5), (1.0, 5.6, 0.45)
    dark = through(a, b, c, mid)
    left = through(a, (0.05, 4.4, 2.0), (-3.9, 3.0, -0.1), mid)
    roof = plane((-0.30, 0.92, 0.24), (-1.4, 4.95, 0.5))
    f = both(dark, left, roof, plane((-0.95, -0.20, 0.25), (-3.8, 3.6, -0.3)), plane((-0.75, 0.62, 0.2), (-3.3, 4.2, 0)),
             plane((0.55, 0.83, -0.1), (0.95, 5.72, 0)), plane((0.86, 0.5, 0.1), (3.2, 4.1, -0.5)), plane((1, 0.12, 0), (4.5, 1, 0)),
             plane((0.1, 0.15, -1), (0, 3, -2.6)), plane((-0.6, 0.3, -0.75), (-2.2, 4, -1.6)), plane((0, -1, 0), (0, -1.1, 0)))
    # The hollow under the brow, left of the pale pillar.
    cave = both(plane((-1, 0.45, 0), (-2.75, 1.4, 0)), plane((1, 0.22, 0.0), (-1.0, 1.6, 0)), plane((-0.28, 1, 0.3), (-1.9, 2.75, 1.3)), plane((-0.25, -1, 0), (-2, 0.1, 0)), lambda P: -(left(P) + 1.0))
    cave = without(cave, block((-1.55, 1.5, 0.9), (0.5, 0.9, 0.7), (20, 30, 35)))
    over = either(block((-2.45, 4.0, 0.9), (0.34, 0.9, 0.9), (10, 35, 18)), block((-1.75, 3.75, 1.35), (0.22, 1.1, 0.6), (5, 30, -12)), block((-1.15, 4.0, 1.55), (0.55, 0.45, 0.5), (15, 20, 30)),
                  block((-3.35, 3.5, 0.2), (0.5, 0.5, 0.9), (20, 40, 25)), block((-0.95, 2.95, 1.75), (0.42, 0.55, 0.5), (10, 20, -35)), block((-2.6, 4.75, 0.3), (0.9, 0.25, 0.7), (10, 20, 18)))
    # The dark face: set back under a ragged lip that runs down from the peak.
    lip = plane((0.62, 1, 0.0), (1.2, 4.75, 0))
    back = both(lip, plane((-1, 0, 0.15), (0.12, 2, 2.0)), lambda P: -(dark(P) + 0.85 - 0.16 * P[:, 1].clip(0, 5)))
    f = without(without(without(f, cave), over), back)
    f = either(f, both(rod((1.15, 4.75, 0.9), (2.25, 3.3, 0.75), 0.30), lambda P: dark(P) - 0.12))
    clean = lambda P: np.maximum(np.clip(1 - np.abs(P[:, 0] + 0.5) / 0.55, 0, 1) * (P[:, 1] < 3.2) * 0.7, (lip(P) < -0.3) * (P[:, 0] > 0.3) * 0.75)
    build('tracy2', f, (-4.6, -1.15, -3.2), (5.0, 6.7, 3.1), 0.052, 11, 1.0, smooth=clean,
          cracks=[((0.3, 1, 0.5), (-1.2, 5.0, 0.5), 0.06), ((1, 0.35, 0.2), (-1.6, 4, 1), 0.05), ((0.2, 1, 0), (-0.5, 1.35, 2), 0.04)])


def one():
    f = both(plane((-0.06, 0.64, 0.77), (0.2, 1.75, 1.75)), plane((0.12, -0.60, 0.80), (0.3, 0.72, 2.45)),
             plane((-0.92, 0.22, 0.32), (-2.45, 1.2, 0.3)), plane((-0.72, -0.62, 0.3), (-2.55, 0.35, 0.5)),
             plane((-0.58, 0.80, 0.1), (-1.3, 2.45, 0)), plane((0.30, 0.95, 0.05), (0.5, 3.25, 0)), plane((0.62, 0.75, 0.2), (1.4, 2.8, 0)),
             plane((0.78, -0.52, 0.34), (2.75, 1.85, 0.6)), plane((0, 0.12, -1), (0, 2, -1.9)), plane((0.6, 0.2, -0.75), (1.9, 1.5, -1.0)), plane((0, -1, 0), (0, -0.9, 0)))
    knob = both(block((0.35, 3.0, -0.45), (1.9, 1.2, 1.5), (28, 24, -14)), plane((-0.45, 0.85, 0.2), (0.0, 3.55, -0.3)), plane((0.5, 0.8, 0.3), (0.9, 3.5, -0.3)))
    f = either(f, knob)
    # The bowl of dust in its sloping top.
    n = A(-0.06, 0.64, 0.77)
    n /= np.linalg.norm(n)
    s = np.cross(n, (1, 0, 0))
    s /= np.linalg.norm(s)
    R = np.array([np.cross(s, n), s, n])
    bowl = ball(A(0.45, 1.72, 1.80) + n * 0.62, (1.9, 1.15, 0.85), R)
    f = without(f, bowl)
    f = either(f, both(block((1.55, 1.78, 1.85), (0.8, 0.35, 0.5), (-35, 20, 15)), lambda P: P[:, 1] - 2.1))
    clean = lambda P: np.clip(1.15 - np.maximum(0, np.abs(bowl(P)) - 0.05) * 4, 0, 1)
    f = without(f, both(plane((-0.9, 0.3, -0.5), (0.55, 2.6, 0.9)), plane((-0.3, -0.9, 0.2), (1.2, 2.35, 1.0)), plane((0.5, 0.2, -0.9), (1.2, 2.4, 0.2))))
    build('tracy1', f, (-3.2, -1.0, -2.4), (3.2, 4.1, 3.2), 0.045, 23, 1.0, 1.0, smooth=clean, cracks=[((0.2, 0.5, 1), (0, 2.7, 0.9), 0.06), ((1, 0.2, 0), (-0.9, 2, 1), 0.04)])


def shattered(name, seed, size, planes, bites, vox, rough=1.0, scale=0.7, top=None, base=-0.9, depth=0.16):
    """A boulder nobody photographed closely enough to copy: cut by planes, with corners broken out of it."""
    r = np.random.default_rng(seed)
    size = A(*size)
    fs = [plane((0, -1, 0), (0, base, 0))]
    for k in range(planes):
        w = r.normal(size=3)
        w /= np.linalg.norm(w)
        if abs(w[1]) > 0.75 and r.random() < 0.6:
            continue
        fs.append(plane(w / size, w * size * r.uniform(0.62, 0.95)))
    if top:
        fs.append(plane((r.uniform(-0.2, 0.2), 1, r.uniform(-0.2, 0.2)), (0, top, 0)))
    f = both(*fs, ball((0, 0, 0), size * 1.05))
    for k in range(bites):
        t = r.uniform(0, 2 * np.pi)
        c = A(np.cos(t), r.uniform(0.05, 0.8), np.sin(t)) * size * r.uniform(0.75, 0.95)
        f = without(f, block(c, size * r.uniform(0.35, 0.8, 3), r.uniform(-40, 40, 3)))
    cr = [(r.normal(size=3), A(0, size[1] * 0.4, 0) + r.normal(size=3) * size * 0.2, 0.05 * scale / 0.7) for _ in range(3)]
    build(name, f, -size * 1.12 + A(0, 0, 0), size * 1.12, vox, seed, rough, scale, cracks=cr, depth=depth)


two()
one()
shattered('tracy4', 73, (2.6, 2.5, 2.4), 11, 3, 0.04, 1.0, 0.75, 2.1)
shattered('tracy5', 94, (3.0, 2.3, 2.2), 11, 4, 0.04, 1.0, 0.75, 1.9)
shattered('tracy3', 15, (1.35, 0.95, 0.95), 10, 2, 0.022, 1.0, 0.45, None, -0.5)
shattered('shortyrock', 24, (3.0, 2.3, 2.5), 13, 8, 0.042, 1.15, 0.7, None, -0.7)
shattered('georock', 63, (2.9, 2.2, 2.3), 11, 4, 0.042, 0.9, 0.75, 1.9, -0.6)
for s in range(6):
    r = np.random.default_rng(300 + s)
    shattered(f'stone{s}', 400 + s * 7, (0.5 * r.uniform(0.85, 1.1), 0.5 * r.uniform(0.6, 0.85), 0.5 * r.uniform(0.7, 1.0)), 10, s % 2, 0.016, 1.0, 0.22, None, -0.8, 0.1)


# ---------------------------------------------------------------- the grain of it, close to
def wrap(size, cell, r):
    n = max(2, round(size / cell))
    g = np.stack(np.meshgrid(np.arange(n), np.arange(n), indexing='ij'), -1).reshape(-1, 2)
    p = (g + r.random(g.shape)) * size / n
    tiles = np.concatenate([p + A(i, j) * size for i in (-1, 0, 1) for j in (-1, 0, 1)])
    yy, xx = np.mgrid[0:size, 0:size]
    Q = np.stack([yy.ravel(), xx.ravel()], 1).astype(float)
    d, i = cKDTree(tiles).query(Q, k=2, workers=-1)
    return i[:, 0] % len(p), Q - tiles[i[:, 0]], d[:, 0], d[:, 1], len(p)


def grain():
    """Broken rock, 1024 round: its slopes (red, green) and tone (blue): little flat breaks, crystals standing proud, the pits that
    dust-sized meteorites drill, and hairline cracks."""
    S, r = 1024, np.random.default_rng(4)
    z = np.zeros(S * S)
    t = np.zeros(S * S)
    for cell, tilt, step in ((64, 0.16, 0.02), (25, 0.30, 0.05), (10, 0.45, 0.10)):
        i, o, d0, d1, n = wrap(S, cell, r)
        way = r.normal(size=(n, 2)) * tilt
        z += (way[i] * o).sum(1) + r.uniform(-step, step, n)[i] * cell
        t += r.uniform(-1, 1, n)[i] * 0.35
    # crystals and clasts
    i, o, d0, d1, n = wrap(S, 24, r)
    big = r.random(n) ** 2
    z += np.clip(1 - d0 / 11, 0, 1) ** 0.5 * 9 * big[i]
    t += (d0 < 11 * big[i]) * r.choice([-1.2, 1.6], n)[i] * 0.6
    z, t = z.reshape(S, S), t.reshape(S, S)
    f = np.fft.fftfreq(S)
    k = np.hypot(*np.meshgrid(f, f))
    k[0, 0] = 1
    w = np.where((k > 1 / 60) & (k < 1 / 3), k ** -1.5, 0)
    fine = np.fft.ifft2(np.fft.fft2(r.normal(size=(S, S))) * w).real
    z += fine / fine.std() * 1.6
    yy, xx = np.mgrid[0:S, 0:S]
    for _ in range(1500):
        d = 5 * r.random() ** (-1 / 2.1)
        if d > 34:
            continue
        x, y = r.integers(0, S, 2)
        q = np.hypot(np.minimum(np.abs(xx - x), S - np.abs(xx - x)), np.minimum(np.abs(yy - y), S - np.abs(yy - y))) / (d / 2)
        z = np.where(q < 1, z - 0.30 * d * (1 - q ** 2), z)
        t = np.where(q < 1, t - 0.8 * (1 - q), t)
    i, o, d0, d1, n = wrap(S, 210, r)
    crack = np.clip(1 - ((d1 - d0).reshape(S, S) + fine / fine.std() * 2.2) / 3.0, 0, 1) * (np.sin(i.reshape(S, S) * 3.7) > -0.3)
    z -= crack * 2.0
    t -= crack * 0.5
    z = ndi.gaussian_filter(z, 0.8, mode='wrap') * 0.40
    gx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) / 2
    gy = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) / 2
    t = t / t.std()
    im = np.stack([0.5 + gx * 0.30, 0.5 + gy * 0.30, 0.5 + t * 0.10], 2)
    print('grain: slopes', np.abs(gx).mean().round(3), 'clipped', (np.abs(gx) > 1.66).mean().round(4))
    Image.fromarray((np.clip(im, 0, 1) * 255).round().astype('u1')).save(f'{PUB}/rock.webp', quality=82, method=6)


if not want or 'grain' in want:
    grain()

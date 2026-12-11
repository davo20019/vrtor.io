"""The suit's model: the cloth tubes (shape.py, folds.py) and everything fixed to them, each corner hung on a frame of a limb's
middle line, which the app bends (apps/taurus/src/suit.js). Writes work/rest.npz, for shade.py.
    python model.py
"""
import json
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from shape import ATLAS, RECT, GRID, HIP, Tube, normals
from shape import TORSO, ARM_L, ARM_R, LEG_L, LEG_R, BOOT_L, BOOT_R, CUFF_L, CUFF_R

WORK = Path(__file__).parent / 'work'
V = np.array
# Each limb's frames: where along it the first and last are, and how many. Arms, legs: down from the joint; the torso: up.
FRAMES = {TORSO: (-.095, .635, 8), ARM_L: (-.098, .56, 14), ARM_R: (-.098, .56, 14), LEG_L: (-.115, .745, 16), LEG_R: (-.115, .745, 16),
          BOOT_L: (0, 1, 1), BOOT_R: (0, 1, 1), CUFF_L: (0, 1, 1), CUFF_R: (0, 1, 1)}
BASE, k0 = {}, 0
for q, (_, _, n) in FRAMES.items():
    BASE[q] = k0
    k0 += n
WHITE, GREY, DARK, BLACK = (1, 1, 1), (.62, .61, .58), (.20, .195, .185), (.035, .035, .035)
RED, BLUE, TAN = (.62, .030, .030), (.045, .19, .52), (.50, .40, .26)
STEEL, GOLD = (.52, .52, .51), (.58, .44, .16)
CLOTH, PAINT, METAL = 0, 1, 2
out = dict(P=[], N=[], uv=[], col=[], kind=[], limb=[], hang=[], F=[])
count = 0


def add(limb, P, N, uv, F, hang=None, col=WHITE, kind=CLOTH, mirror=False):
    """P: [n, 3], x right, f forward, s along; hang: where along the limb each corner hangs (None: where it is)."""
    global count
    P, N = np.array(P, float).reshape(-1, 3), np.array(N, float).reshape(-1, 3)
    n = len(P)
    if mirror:
        P, N = P * [-1, 1, 1], N * [-1, 1, 1]
    h = P[:, 2].copy() if hang is None else np.full(n, hang, float)
    out['P'].append(P)
    out['N'].append(N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12))
    out['uv'].append(np.array(uv, float).reshape(-1, 2))
    out['col'].append(np.broadcast_to(V(col, float), (n, 3)))
    out['kind'].append(np.full(n, kind))
    out['limb'].append(np.full(n, limb))
    out['hang'].append(h)
    out['F'].append(np.array(F).reshape(-1, 3) + count)
    count += n


def quads(m, n):
    """Faces of a grid of m rows of n."""
    j, i = np.mgrid[0:m - 1, 0:n - 1]
    a = (j * n + i).ravel()
    return np.concatenate([np.stack([a, a + 1, a + n + 1], 1), np.stack([a, a + n + 1, a + n], 1)])


def inrect(name, u, v, pad=3):
    x0, y0, x1, y1 = RECT[name]
    return np.stack([x0 + pad + np.clip(u, 0, 1) * (x1 - x0 - 2 * pad), y0 + pad + np.clip(v, 0, 1) * (y1 - y0 - 2 * pad)], -1) / ATLAS


def cloth_uv(a, b, size=.38):
    """Plain cloth, laid at its true scale; a, b in metres."""
    return inrect('cloth', np.asarray(a) / size % 1.0001, np.asarray(b) / size % 1.0001)


def patch_uv(u, v, w, h, at=(0, 0)):
    s = max(.38, w, h)
    at = (at[0] if at[0] + w / s <= 1 else 0, at[1] if at[1] + h / s <= 1 else 0)
    return inrect('cloth', at[0] + u * w / s, at[1] + v * h / s)


# ---------------------------------------------------------------- the tubes
FOLD = {}


def big(f):
    return gaussian_filter(f, (2.0, 2.4), mode=('nearest', 'wrap'))


def out_by(name, u, v):
    """How far the cloth stands out there, as the model is bent."""
    if name not in FOLD:
        FOLD[name] = big(np.load(WORK / f'{name}.npy'))
    f = FOLD[name]
    return map_coordinates(f, [np.asarray(v) * (f.shape[0] - 1), (np.asarray(u) % 1) * f.shape[1]], order=1, mode='grid-wrap')


def skin(name, u, v, more=0.0):
    """Points and normals on a tube's cloth, at grids u, v."""
    t = Tube(name)
    e = 2e-3
    P = t.at(u, v)
    du, dv = t.at(u + e, v) - t.at(u - e, v), t.at(u, np.minimum(v + e, 1)) - t.at(u, np.maximum(v - e, 0))
    n = np.cross(du, dv)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
    return P + n * (out_by(name, u, v) + more)[..., None], n


def tube(name, limbs):
    n, m = GRID[name]
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m))
    P, _ = skin(name, u, v)
    N = normals(P)
    for limb, mirror in limbs:
        add(limb, P, N, inrect(name, u, v, 1), quads(m, n + 1), mirror=mirror)


tube('torso', [(TORSO, False)])
tube('arm', [(ARM_L, True), (ARM_R, False)])
tube('leg', [(LEG_L, True), (LEG_R, False)])


# ---------------------------------------------------------------- shapes
def grid(limb, P, uv, col=WHITE, kind=CLOTH, hang=None, flip=False, mirror=False):
    """A sheet through a grid of points [m, n, 3]."""
    P = np.asarray(P, float)
    du = np.gradient(P, axis=1)
    if np.allclose(P[:, 0], P[:, -1]) and P.shape[1] > 3:
        Q = P[:, :-1]
        du[:, 0] = du[:, -1] = Q[:, 1] - Q[:, -1]
    n = np.cross(du, np.gradient(P, axis=0)) * (-1 if flip else 1)
    add(limb, P, n, uv, quads(*P.shape[:2]), hang, col, kind, mirror)


def pad(name, limb, u0, u1, s0, s1, thick, nu=10, ns=10, col=WHITE, round_=.25, kind=CLOTH, uv=None, mirror=False, puff=0.0):
    """A patch or pocket sewn to a tube's cloth, standing out by `thick`, rounded at its corners."""
    t = Tube(name)
    a, b = np.linspace(0, 1, nu), np.linspace(0, 1, ns)
    # The sheet's edge is doubled over, down to the cloth.
    a, b = np.r_[0, a, 1], np.r_[0, b, 1]
    U, W = np.meshgrid(a, b)
    edge = np.zeros_like(U, bool)
    edge[[0, -1]] = edge[:, [0, -1]] = True
    x, y = (U * 2 - 1), (W * 2 - 1)
    if round_:
        # Square to rounded.
        k = np.maximum(abs(x), abs(y)) / np.maximum((abs(x) ** (2 / round_) + abs(y) ** (2 / round_)) ** (round_ / 2), 1e-9)
        x, y = x * k, y * k
    uu = u0 + (u1 - u0) * (x + 1) / 2
    vv = t.vs(s0 + (s1 - s0) * (y + 1) / 2)
    up = np.where(edge, -.006, thick + puff * np.clip(1 - x ** 2, 0, 1) * np.clip(1 - y ** 2, 0, 1))
    P, n0 = skin(name, uu, vv, up)
    N = normals_open(P, n0)
    wide, tall = (u1 - u0) * t.around(), abs(s1 - s0)
    if uv is None:
        uv = patch_uv(U, W, wide, tall, (abs(u0 * 7.3) % .5, abs(s0 * 5.1) % .5))
    else:
        uv = inrect(uv, U, W)
    add(limb, P, N, uv, quads(*U.shape), None, col, kind, mirror)


def normals_open(P, ref):
    n = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    l = np.linalg.norm(n, axis=-1, keepdims=True)
    n = np.where(l > 1e-12, n / (l + 1e-15), ref)
    return n * np.where((n * ref).sum(-1, keepdims=True) < -.2, -1, 1)


def hose(limb, pts, r, n=12, m=28, col=WHITE, rect='hose', kind=CLOTH, hang=None, caps=True, flat=1.0, mirror=False):
    """A tube along a smooth line through points; r a number, or one per point."""
    pts = np.array(pts, float)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    from scipy.interpolate import CubicSpline
    q = np.linspace(0, L[-1], m)
    c = CubicSpline(L, pts)(q) if len(pts) > 2 else np.stack([np.interp(q, L, pts[:, k]) for k in range(3)], 1)
    R = np.interp(q, L, np.broadcast_to(r, len(pts)))
    T = np.gradient(c, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    up = V([0, 1, 0]) if abs(T[0][1]) < .9 else V([1, 0, 0])
    P = np.zeros((m + 2 * caps, n + 1, 3))
    N = np.zeros_like(P)
    for i in range(m):
        a = np.cross(up, T[i])
        a /= np.linalg.norm(a)
        up = np.cross(T[i], a)
        th = np.linspace(0, 2 * np.pi, n + 1)
        d = np.cos(th)[:, None] * a + np.sin(th)[:, None] * up * flat
        P[i + caps] = c[i] + d * R[i]
        N[i + caps] = np.cos(th)[:, None] * a * flat + np.sin(th)[:, None] * up
    if caps:
        P[0], P[-1] = c[0], c[-1]
        N[0], N[-1] = -T[0], T[-1]
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, min(1, L[-1] / .6), P.shape[0]))
    uv = inrect(rect, u, v) if rect == 'hose' else cloth_uv(u * 2 * np.pi * R.mean(), v * L[-1])
    add(limb, P, N, uv, quads(*P.shape[:2]), hang, col, kind, mirror)


def turned(limb, at, axis, prof, n=20, col=WHITE, kind=CLOTH, hang=None, mirror=False, smooth_=False):
    """A profile [(radius, along)] turned round an axis."""
    at, w = V(at, float), V(axis, float)
    w /= np.linalg.norm(w)
    a = np.cross(w, [0, 0, 1] if abs(w[2]) < .9 else [1, 0, 0])
    a /= np.linalg.norm(a)
    b = np.cross(w, a)
    th = np.linspace(0, 2 * np.pi, n + 1)
    d = np.cos(th)[:, None] * a + np.sin(th)[:, None] * b
    prof = V(prof, float)
    for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
        P = np.stack([at + d * r0 + w * h0, at + d * r1 + w * h1])
        l = np.hypot(r1 - r0, h1 - h0) + 1e-12
        N = np.broadcast_to(d * (h1 - h0) / l - w * (r1 - r0) / l, P.shape)
        u, v = np.meshgrid(th * max(r0, r1), [0, l])
        add(limb, P, N, cloth_uv(u, v), quads(2, n + 1), hang if hang is not None else at[2], col, kind, mirror)


def ring(limb, at, axis, R, r, n=20, m=8, col=STEEL, kind=METAL, hang=None, oval=(1, 1), side=None, mirror=False):
    at, w = V(at, float), V(axis, float)
    w /= np.linalg.norm(w)
    a = V(side, float) if side is not None else np.cross(w, [0, 0, 1] if abs(w[2]) < .9 else [1, 0, 0])
    a /= np.linalg.norm(a)
    b = np.cross(w, a)
    t, s = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(0, 2 * np.pi, m + 1))
    d = np.cos(t)[..., None] * a * oval[0] + np.sin(t)[..., None] * b * oval[1]
    e = d / np.linalg.norm(d, axis=-1, keepdims=True)
    q = e * np.cos(s)[..., None] + w * np.sin(s)[..., None]
    add(limb, at + d * R + q * r, q, cloth_uv(t * R, s * r), quads(m + 1, n + 1), hang if hang is not None else at[2], col, kind, mirror)


def box(limb, at, size, R=None, bevel=.004, col=WHITE, kind=CLOTH, hang=None, faces={}, mirror=False, soft=0):
    """A box with its edges taken off. R: its own right, forward and along. faces: {'+f': rect} for those with a picture."""
    at, size = V(at, float), V(size, float)
    R = np.eye(3) if R is None else V(R, float)
    hang = at[2] if hang is None else hang
    names = ['x', 'f', 's']
    inner = size / 2 - bevel
    for k in range(3):
        i, j = [q for q in range(3) if q != k]
        for sg in (-1, 1):
            m = 6 if soft else 2
            a, b = np.meshgrid(np.linspace(-1, 1, m), np.linspace(-1, 1, m))
            P = np.zeros((m, m, 3))
            P[..., i], P[..., j] = a * inner[i], b * inner[j]
            P[..., k] = sg * (size[k] / 2 + soft * (1 - a ** 2) * (1 - b ** 2))
            N = np.zeros_like(P)
            N[..., k] = sg
            if soft:
                N[..., i] += a * .25
                N[..., j] += b * .25
            key = ('+' if sg > 0 else '-') + names[k]
            if key in faces:
                name = faces[key]
                # Read from outside: the wearer's right is on the left; the top panel reads from behind it.
                uv = inrect(name, (1 - a) / 2, (1 - b) / 2) if key == '+f' else inrect(name, (1 + a) / 2, (1 - b) / 2)
            else:
                uv = patch_uv((a + 1) / 2, (b + 1) / 2, size[i], size[j], (.1 + .13 * k, .2 + .1 * (sg + 1)))
            add(limb, P.reshape(-1, 3) @ R + at, N.reshape(-1, 3) @ R, uv, quads(m, m), hang, col, kind, mirror)
    # The edges and the corners between.
    if bevel:
        for k in range(3):
            i, j = [q for q in range(3) if q != k]
            for si in (-1, 1):
                for sj in (-1, 1):
                    P, N = np.zeros((2, 2, 3)), np.zeros((2, 2, 3))
                    P[:, 0, i], P[:, 0, j] = si * size[i] / 2, sj * inner[j]
                    P[:, 1, i], P[:, 1, j] = si * inner[i], sj * size[j] / 2
                    P[0, :, k], P[1, :, k] = -inner[k], inner[k]
                    N[:, 0, i], N[:, 1, j] = si, sj
                    N[:, 0, j], N[:, 1, i] = sj * .5, si * .5
                    add(limb, P.reshape(-1, 3) @ R + at, N.reshape(-1, 3) @ R, cloth_uv(P[..., k] + .3, P[..., i] * 0 + .2), quads(2, 2), hang, col, kind, mirror)
        c = V([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)
        for q in c:
            P = V([[q[a] * (size[a] / 2 if a == k else inner[a]) for a in range(3)] for k in range(3)])
            add(limb, P @ R + at, np.tile(q, (3, 1)) @ R, cloth_uv(V([.1, .11, .1]), V([.1, .1, .11])), [[0, 1, 2]], hang, col, kind, mirror)


def tilt(a):
    """Leaning forward at the top by `a`: right, forward and along."""
    return V([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])


T = Tube('torso')


def chest(x, s, more=0.0):
    """The front of the torso at x, s."""
    a, b, c = T.abc(V([s]))
    k = min(.999, abs(x) / a[0])
    return V([x, c[0] + b[0] * (1 - k ** T.e) ** (1 / T.e) + more, s])


# ---------------------------------------------------------------- the neck ring, and the dark inside it
NECK = (0, .016, .632)
turned(TORSO, (0, .016, .615), (0, 0, 1), [(.134, 0), (.140, .006), (.140, .026), (.134, .032), (.124, .032), (.121, .020)], 72, (.36, .022, .022), PAINT)
turned(TORSO, (0, .016, .615), (0, 0, 1), [(.121, .020), (.118, -.02), (.10, -.035), (0.0, -.04)], 72, (.010, .012, .018), PAINT)
box(TORSO, (.095, .016 + .105, .632), (.045, .022, .026), V([[.74, -.67, 0], [.67, .74, 0], [0, 0, 1]]), .004, (.36, .022, .022), PAINT)

# ---------------------------------------------------------------- the chest unit (RCU): 6.45 in wide, 5.88 tall, 2.40 deep, in its white cover
TL = tilt(.10)
rc = chest(0, .475, .040)
W_, D_, H_ = .164, .061, .149
box(TORSO, rc, (W_, D_, H_), TL, .005, (.93, .93, .92), CLOTH, .475, {'+f': 'rcu', '+s': 'cuff2'})


def rcu(x, f, s):
    """A point on the chest unit, from its middle."""
    return V([x, f, s]) @ TL + rc


# The camera's mount, a brass slot down the middle.
box(TORSO, rcu(.003, D_ / 2 + .002, .012), (.040, .008, .088), TL, .002, GOLD, METAL, .475)
box(TORSO, rcu(.003, D_ / 2 + .007, .004), (.010, .010, .100), TL, .003, (.30, .23, .09), METAL, .475)
turned(TORSO, rcu(.010, D_ / 2 + .006, .030), V([0, 1, 0]) @ TL, [(.007, 0), (.007, .004), (0, .005)], 10, BLACK, PAINT, .475)
# On top: the radio's mode switch by the wearer's right hand, the fan's by the left.
k = rcu(.055, -.002, H_ / 2)
turned(TORSO, k, V([0, 0, 1]) @ TL, [(.024, 0), (.024, .003), (.021, .005), (0, .005)], 24, (.16, .16, .16), PAINT, .475)
box(TORSO, rcu(.055, -.002, H_ / 2 + .012), (.012, .040, .016), TL, .003, (.30, .30, .30), PAINT, .475)
k = rcu(-.045, -.012, H_ / 2)
turned(TORSO, k, V([0, 0, 1]) @ TL, [(.012, 0), (.012, .004), (0, .004)], 14, (.12, .12, .12), PAINT, .475)
hose(TORSO, [rcu(-.045, -.012, H_ / 2), rcu(-.040, -.010, H_ / 2 + .016)], [.003, .0045], 8, 3, STEEL, 'cloth', METAL, .475)
ring(TORSO, rcu(-.045, -.010, H_ / 2 + .004), V([0, 1, 0]) @ TL, .017, .0035, 16, 6, (.13, .13, .13), PAINT, .475)
# Its push-to-talk switch, and the dark webbing it hangs from.
box(TORSO, rcu(-.060, -.005, -H_ / 2 - .008), (.030, .020, .016), TL, .004, (.75, .75, .73), PAINT, .475)
for sx in (-1, 1):
    hose(TORSO, [rcu(sx * .058, -.030, H_ / 2 - .006), rcu(sx * .075, -.036, H_ / 2 + .014), rcu(sx * .080, -.05, H_ / 2 + .03)], .010, 8, 8, (.14, .135, .12), 'cloth', CLOTH, .475)
    box(TORSO, rcu(sx * .066, -.028, H_ / 2 + .006), (.034, .010, .020), TL, .002, STEEL, METAL, .475)
# The emergency oxygen's actuator at its right side: cable, lever and ring.
ax = W_ / 2 + .012
box(TORSO, rcu(ax - .004, .004, .000), (.016, .022, .075), TL, .003, STEEL, METAL, .475)
turned(TORSO, rcu(ax + .002, .012, -.006), V([1, .3, 0]) @ TL, [(.011, 0), (.011, .006), (.007, .008), (0, .008)], 14, (.40, .40, .39), METAL, .475)
box(TORSO, rcu(ax + .006, .016, -.030), (.010, .010, .030), TL, .002, (.75, .74, .70), METAL, .475)
ring(TORSO, rcu(ax + .007, .020, -.070), (1, .25, 0), .020, .0024, 20, 6, (.62, .62, .60), METAL, .475, (.72, 1.25), (0, 1, 0))
hose(TORSO, [rcu(ax - .004, .004, .035), rcu(ax + .002, .000, .065), (.112, .158, .585), (.135, .105, .640), (.150, .02, .672), (.155, -.10, .66), (.13, -.17, .60)], .0085, 10, 26, (.80, .79, .74), 'hose', CLOTH, .60)

# ---------------------------------------------------------------- the straps it and the pack hang by, over each shoulder
for m in (False, True):
    sx = -1 if m else 1
    q = [chest(.075, .545, .006), chest(.088, .585, .010), (.104, .085, .640), (.112, .02, .662), (.112, -.05, .650), (.11, -.12, .610), (.105, -.17, .56)]
    pts = V(q)
    P = np.zeros((20, 2, 3))
    from scipy.interpolate import CubicSpline
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    c = CubicSpline(L, pts)(np.linspace(0, L[-1], 20))
    P = np.stack([c - [.021, 0, 0], c + [.021, 0, 0]], 1)
    u, v = np.meshgrid([0, .042], np.linspace(0, L[-1], 20))
    grid(TORSO, P, cloth_uv(u + .1, v + .02), (.86, .85, .80), CLOTH, .58, mirror=m)
    grid(TORSO, P - [0, .002, .003], cloth_uv(u + .1, v + .02), (.5, .5, .5), CLOTH, .58, flip=True, mirror=m)

# ---------------------------------------------------------------- the connectors on the front, most under cloth on the Moon
pad('torso', TORSO, .36, .65, .195, .385, .004, 16, 10, (.97, .97, .96), .35)


def connector(x, s, r, col, deep=.022, cap=None, cover=None):
    at = chest(x, s, .002)
    e = 1e-3
    n = np.cross(chest(x + e, s) - chest(x - e, s), chest(x, s + e) - chest(x, s - e))
    n /= np.linalg.norm(n)
    n = n if n[1] > 0 else -n
    if cover is None:
        turned(TORSO, at, n, [(r * 1.10, 0), (r * 1.10, deep * .35), (r, deep * .45), (r, deep), (r * .86, deep * 1.12)], 24, col, PAINT)
        turned(TORSO, at, n, [(r * .86, deep * 1.12), (r * .72, deep * .85), (0, deep * .85)], 24, cap or col, PAINT)
        for i in range(3):
            t = 2 * np.pi * i / 3 + .4
            side = np.cross(n, [0, 0, 1])
            q = at + n * deep * .8 + (np.cos(t) * side + np.sin(t) * np.cross(side, n)) * r * 1.0
            box(TORSO, q, (.008, .008, .010), None, .002, col, PAINT)
    else:
        # A puffed cloth cover.
        turned(TORSO, at - n * .004, n, [(r * 1.02, 0), (r * 1.16, deep * .4), (r * 1.10, deep * .85), (r * .8, deep * 1.2), (r * .4, deep * 1.38), (0, deep * 1.42)], 20, cover, CLOTH)
    return at, n


connector(.034, .345, .017, BLUE, .012, (.06, .24, .60))                 # the diverter valve
connector(.050, .262, .029, BLUE, .024, (.10, .22, .40))                 # cooling water in and out
connector(.013, .252, .030, None, .026, cover=(.80, .79, .75))           # (the hose's plug in it, covered)
at, n = connector(.108, .236, .026, (.34, .022, .022), .030)             # the purge valve and its ball
turned(TORSO, at + n * .030 + V([-.022, 0, -.018]), (-.2, 1, -.3), [(.0, -.017), (.010, -.014), (.0165, -.005), (.0165, .005), (.010, .014), (0, .017)], 14, RED, PAINT)
connector(.098, .340, .032, None, .028, cover=(.84, .83, .79))
connector(-.052, .322, .040, None, .030, cover=(.80, .79, .74))
connector(-.112, .398, .032, None, .030, cover=(.82, .81, .77))
connector(-.128, .330, .032, None, .030, cover=(.80, .79, .74))


# ---------------------------------------------------------------- the hoses, round each side to the pack behind
def ch(x, s, more):
    return chest(x, s, more)


HOSE = (.90, .89, .85)
hose(TORSO, [ch(.098, .340, .030), ch(.135, .315, .062), (.208, .120, .262), (.222, .085, .205), (.190, .135, .178), (.155, .168, .222), (.178, .128, .292), (.235, .045, .330), (.245, -.06, .345), (.190, -.17, .36)], .024, 12, 46, HOSE)
hose(TORSO, [ch(.108, .310, .020), ch(.130, .230, .050), (.172, .140, .140), (.212, .080, .098), (.238, .02, .135), (.245, -.06, .20), (.19, -.17, .27)], .0235, 12, 34, HOSE)
hose(TORSO, [ch(-.052, .322, .032), ch(-.105, .290, .055), (-.178, .132, .262), (-.232, .055, .270), (-.248, -.05, .30), (-.19, -.17, .34)], .0245, 12, 32, HOSE)
hose(TORSO, [ch(.013, .252, .030), ch(-.045, .232, .040), ch(-.115, .205, .048), (-.205, .105, .186), (-.242, .02, .20), (-.244, -.07, .25), (-.19, -.17, .30)], .0215, 12, 34, HOSE)
hose(TORSO, [ch(-.112, .398, .030), ch(-.150, .395, .048), (-.215, .085, .372), (-.245, .0, .372), (-.238, -.09, .38), (-.18, -.17, .40)], .0225, 12, 26, HOSE)
hose(TORSO, [ch(-.128, .330, .030), ch(-.160, .350, .048), (-.215, .080, .318), (-.248, -.02, .33), (-.23, -.10, .35), (-.18, -.17, .37)], .0215, 12, 26, HOSE)

# ---------------------------------------------------------------- the belt: the pack's lower straps, and their steel ring
n = 25
u = np.linspace(.245, .755, n)
for lo, hi, col, up in ((.136, .170, (.16, .155, .145), .006),):
    U, S = np.meshgrid(u, [lo, hi])
    P, N = skin('torso', U, T.vs(S), up)
    add(TORSO, P, N, cloth_uv((U - .2) * 1.1, S), quads(2, n), None, col)
ring(TORSO, chest(.0, .153, .012), (0, 1, 0), .034, .0042, 26, 8, STEEL, METAL, None, (1, .42), (1, 0, 0))
for x in (-.016, .016):
    box(TORSO, chest(x, .153, .010), (.016, .006, .024), None, .002, (.46, .46, .45), METAL)
for x in (-.070, .082):
    box(TORSO, chest(x, .152, .010), (.026, .008, .042), None, .003, (.80, .79, .75), CLOTH)
    ring(TORSO, chest(x * .72, .153, .011), (0, 1, 0), .018, .003, 16, 6, (.45, .45, .44), METAL, None, (.8, 1), (1, 0, 0))
pad('torso', TORSO, .575, .690, .170, .262, .010, 8, 8, (.93, .92, .89), .2, puff=.012)           # the pocket over the left hip
for x in (-.15, .16):
    ring(TORSO, (x * 1.22, .10, .105), (.6, 1, 0), .016, .0028, 14, 6, STEEL, METAL, None, (.8, 1.1))

# ---------------------------------------------------------------- the pack: 66 x 46 x 25 cm, and the emergency oxygen on top of it
box(TORSO, (0, -.305, .33), (.46, .25, .66), None, .035, (.93, .925, .90), CLOTH, .40, soft=.010)
box(TORSO, (0, -.300, .77), (.44, .22, .20), None, .030, (.93, .925, .90), CLOTH, .55, soft=.008)

# ---------------------------------------------------------------- the arms' pockets and the flag
for limb, m in ((ARM_L, True), (ARM_R, False)):
    pad('arm', limb, .12, .34, .035, .150, .004, 10, 8, (.97, .97, .95), .2, mirror=m, puff=.006)
    pad('arm', limb, .13, .33, .030, .062, .008, 8, 4, (.95, .95, .93), .15, mirror=m)
t = Tube('arm')
a, b = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 5))
P, N = skin('arm', .175 + .125 * a, t.vs(-.030 + .052 * b), .0035 + 0 * a)
add(ARM_L, P, N, inrect('flag', a, b, 1), quads(5, 9), None, (1, 1, 1), CLOTH, mirror=True)

# ---------------------------------------------------------------- the legs' pockets
# The right thigh: a round flap with three snaps. The left: the utility pocket, and a box standing out of its side.
pad('leg', LEG_R, .33, .60, .115, .325, .006, 12, 12, (.92, .91, .88), .62, puff=.020)
for u_, s_ in ((.35, .165), (.47, .122), (.585, .255)):
    P, N = skin('leg', V([[u_]]), Tube('leg').vs(V([[s_]])), V([[.016]]))
    turned(LEG_R, P[0, 0], N[0, 0], [(.006, -.01), (.006, .002), (.004, .004), (0, .0045)], 10, (.62, .62, .60), METAL)
pad('leg', LEG_L, .32, .62, .120, .345, .012, 12, 12, (.88, .87, .84), .12, mirror=True, puff=.016)
pad('leg', LEG_L, .33, .46, .105, .170, .030, 6, 5, (.70, .69, .66), .2, mirror=True)
for q in range(3):
    pad('leg', LEG_L, .535 + q * .026, .553 + q * .026, .13, .235, .028, 3, 6, (.80, .79, .76), .2, mirror=True)
box(LEG_L, (-.150, .060, .205), (.100, .115, .062), V([[.94, -.34, 0], [.34, .94, 0], [0, 0, 1]]), .008, (.42, .41, .385), CLOTH, .205, soft=.005)
box(LEG_L, (-.153, .064, .172), (.106, .122, .012), V([[.94, -.34, 0], [.34, .94, 0], [0, 0, 1]]), .004, (.80, .79, .76), CLOTH, .205)
# The shins: the checklist pocket on the right, a smaller one on the left, each strapped on.
pad('leg', LEG_R, .34, .58, .470, .625, .024, 9, 9, (.62, .61, .58), .12, puff=.006)
pad('leg', LEG_R, .335, .585, .455, .500, .034, 9, 4, (.40, .39, .365), .12)
pad('leg', LEG_L, .37, .56, .500, .600, .014, 8, 7, (.72, .71, .68), .14, mirror=True)
for limb, m in ((LEG_R, False), (LEG_L, True)):
    for s0 in (.455, .612):
        U, S = np.meshgrid(np.linspace(0, 1, 33), [s0, s0 + .020])
        P, N = skin('leg', U, Tube('leg').vs(S), .005)
        add(limb, P, N, cloth_uv(U * .3, S), quads(2, 33), None, (.42, .41, .39), CLOTH, m)


# ---------------------------------------------------------------- the overshoes, 33 x 15 cm: s runs down from the ankle, which is 10 cm up
def boot(limb, m):
    h = V([0, .004, .014, .030, .048, .062, .076, .090, .108, .130, .155, .185, .215, .24])
    front = V([.196, .204, .207, .207, .203, .194, .176, .148, .118, .098, .090, .088, .088, .088])
    back = V([-.104, -.111, -.113, -.112, -.110, -.107, -.104, -.100, -.096, -.092, -.089, -.087, -.087, -.087])
    half = V([.066, .073, .075, .0745, .074, .072, .069, .066, .064, .066, .071, .076, .079, .080])
    n = 44
    th = np.linspace(0, 2 * np.pi, n + 1)          # 0 at the heel, round by the right, to the toe
    P = np.zeros((len(h), n + 1, 3))
    for i in range(len(h)):
        c, l = (front[i] + back[i]) / 2, (front[i] - back[i]) / 2
        f = -np.cos(th)
        x = np.sign(np.sin(th)) * abs(np.sin(th)) ** .80
        foot = np.clip(1 - h[i] / .12, 0, 1)
        waist = 1 + foot * (.10 * f - .10 * np.exp(-((f + .05) / .35) ** 2))     # broad at the ball, narrow at the instep
        toe = foot * np.clip(f, 0, 1) ** 3 * .012                                 # the big toe's side
        P[i, :, 0] = x * half[i] * waist - toe
        P[i, :, 1] = c + l * np.sign(f) * abs(f) ** (1 - .12 * foot)
        P[i, :, 2] = .10 - h[i]
    u, _ = np.meshgrid(th / (2 * np.pi), h)
    v = np.broadcast_to((h / h[-1])[:, None], u.shape)
    N = normals(P)
    N = np.where(((P - P.mean(1, keepdims=True)) * N).sum(-1, keepdims=True) < 0, -N, N)
    add(limb, P, N, inrect('boot', u, v), quads(*u.shape), 0, WHITE, CLOTH, m)
    # The sole.
    Q = np.concatenate([P[:1], P[:1].mean(1, keepdims=True) * np.ones((1, n + 1, 1))])
    add(limb, Q, np.broadcast_to(V([0, 0, 1.]), Q.shape), inrect('boot', u[:2] * .2, V([[.03], [.2]]) * np.ones((1, n + 1))), quads(2, n + 1), 0, (.7, .7, .7), CLOTH, m)
    # The strap over the instep and its latch.
    a = np.linspace(-1.25, 1.25, 13)
    rows = []
    for dz in (-.016, .016):
        rows.append(np.stack([.078 * np.sin(a), .112 + .030 * np.cos(a) - dz * .75 - .035 * (1 - np.cos(a)) * 1.4, -.004 + .055 * (1 - np.cos(a)) - dz * .6], -1))
    grid(limb, V(rows), cloth_uv(*np.meshgrid(a * .07 + .1, [0, .03])), (.55, .545, .52), CLOTH, 0, True, m)


for limb, m in ((BOOT_L, True), (BOOT_R, False)):
    boot(limb, m)


# ---------------------------------------------------------------- the gauntlets over the sleeves: s runs to the fingers from the glove's middle
def cuff(limb, m):
    s = V([.004, -.010, -.028, -.050, -.078, -.108, -.138, -.160, -.167, -.165, -.152, -.10])
    rx = V([.060, .0635, .067, .071, .0745, .077, .079, .080, .079, .076, .074, .070])
    rf = V([.042, .047, .054, .061, .067, .072, .076, .078, .077, .074, .072, .066])
    mf = V([.012, .012, .011, .010, .008, .005, .002, 0, 0, 0, 0, .002])
    n = 32
    th = np.linspace(0, 2 * np.pi, n + 1)
    P = np.stack([rx[:, None] * np.sin(th), -rf[:, None] * np.cos(th) + mf[:, None], s[:, None] * np.ones((1, n + 1))], -1)
    u, _ = np.meshgrid(th / (2 * np.pi), s)
    v = np.broadcast_to(np.clip((.004 - s) / .171, 0, 1)[:, None], u.shape)
    N = normals(P)
    ref = P - V([0, .005, 0]) * 1
    ref = np.stack([P[..., 0], P[..., 1] - mf[:, None], 0 * P[..., 0]], -1)
    sign = np.where((N * ref).sum(-1, keepdims=True) < 0, -1., 1.)
    inside = np.arange(len(s)) >= 9
    N = N * sign
    N[inside] *= -1
    col = np.where(inside[:, None, None], .25, 1.) * np.ones((len(s), n + 1, 3))
    add(limb, P, N, inrect('cuff', u, v), quads(*u.shape), 0, WHITE, CLOTH, m)
    out['col'][-1] = col.reshape(-1, 3)


for limb, m in ((CUFF_L, True), (CUFF_R, False)):
    cuff(limb, m)

# ---------------------------------------------------------------- put together
A = {k: np.concatenate(v) for k, v in out.items()}
limb, hang = A['limb'], A['hang']
frame = np.zeros(len(limb))
off = A['P'].copy()                                  # from the frame it hangs on
DOWN = {ARM_L, ARM_R, LEG_L, LEG_R, BOOT_L, BOOT_R, CUFF_L, CUFF_R}
REST = np.zeros_like(off)
for q, (s0, s1, n) in FRAMES.items():
    m = limb == q
    h = np.clip(hang[m], s0, s1) if n > 1 else hang[m] * 0
    frame[m] = BASE[q] + ((h - s0) / (s1 - s0) * (n - 1) if n > 1 else 0)
    off[m, 2] = A['P'][m, 2] - h
    # As it stands, arms a little out, for how much of the sky each part sees. World: x, up, forward.
    p = A['P'][m]
    sg = -1 if q in (ARM_L, LEG_L, BOOT_L, CUFF_L) else 1
    if q == TORSO:
        w = np.stack([p[:, 0], HIP + p[:, 2], p[:, 1]], 1)
    elif q in (LEG_L, LEG_R):
        w = np.stack([sg * .125 + p[:, 0], HIP + .03 - p[:, 2], p[:, 1]], 1)
    elif q in (BOOT_L, BOOT_R):
        w = np.stack([sg * .125 + p[:, 0], .10 - p[:, 2], p[:, 1]], 1)
    else:
        s = p[:, 2] + (.46 if q in (CUFF_L, CUFF_R) else 0) + (.2 if q in (CUFF_L, CUFF_R) else 0)
        c, t = np.cos(.55), np.sin(.55)
        x = p[:, 0] * c + sg * s * t
        y = p[:, 0] * sg * t - s * c
        w = np.stack([sg * .185 + x, HIP + .535 + y, p[:, 1]], 1)
    REST[m] = w
# Right, up, forward: for what hangs down, s runs against "up".
sgn = np.where(np.isin(limb, list(DOWN)), -1.0, 1.0)
loc = np.stack([off[:, 0], off[:, 2] * sgn, off[:, 1]], 1)
nrm = np.stack([A['N'][:, 0], A['N'][:, 2] * sgn, A['N'][:, 1]], 1)
F = A['F']
# Wound as the app's other models are: against the normal.
P = REST.copy()
g = np.cross(loc[F[:, 1]] - loc[F[:, 0]] + 0, loc[F[:, 2]] - loc[F[:, 0]])
L3 = np.stack([A['P'][:, 0], A['P'][:, 2] * sgn, A['P'][:, 1]], 1)
g = np.cross(L3[F[:, 1]] - L3[F[:, 0]], L3[F[:, 2]] - L3[F[:, 0]])
area = np.linalg.norm(g, axis=1)
keep = area > 1e-10
F, g = F[keep], g[keep]
bad = (g * (nrm[F[:, 0]] + nrm[F[:, 1]] + nrm[F[:, 2]])).sum(1) > 0
F[bad] = F[bad][:, [0, 2, 1]]
np.savez(WORK / 'rest.npz', rest=REST, loc=loc, nrm=nrm, uv=A['uv'], col=A['col'], kind=A['kind'], frame=frame, limb=limb, F=F)
json.dump(dict(frames=[[int(BASE[q]), *map(float, FRAMES[q][:2]), int(FRAMES[q][2])] for q in FRAMES], hip=HIP), open(WORK / 'rig.json', 'w'))
print('corners', len(limb), 'triangles', len(F), 'frames', k0, {q: int((limb[F[:, 0]] == q).sum()) for q in range(9)})

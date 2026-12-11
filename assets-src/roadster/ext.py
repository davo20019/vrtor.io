"""The Roadster outside its painted skin (round 8): nose, splitter, rocker, tail, wing well, wheels, underbody. Mm; see skin.py.
  .venv/bin/python ext.py   -> parts/ext.npz (same layout as skin.npz)
Sizes: points back-projected from the round 8 photos (tools/ray.py); spec.md, "Round 8"."""
import numpy as np
from pathlib import Path
from scipy.interpolate import PchipInterpolator
import skin as K
from skin import M, join, both, grid, clip, curve

HERE = Path(__file__).parent
A = lambda *v: np.array(v, float)

# ------------------------------------------------------------------ solids

def smooth(V, F, ang=35):
    """A mesh from loose triangles: normals smoothed only across edges shallower than ang."""
    V = np.asarray(V, float); F = np.asarray(F, int)
    _, first, inv = np.unique(np.round(V / .02).astype(int), axis=0, return_index=True, return_inverse=True)
    W = V[first]; F = inv.ravel()[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    n = np.cross(W[F[:, 1]] - W[F[:, 0]], W[F[:, 2]] - W[F[:, 0]]); a = np.linalg.norm(n, axis=1)
    F, n, a = F[a > 1e-4], n[a > 1e-4], a[a > 1e-4]; u = n / a[:, None]
    at = [[] for _ in W]
    for i, t in enumerate(F):
        for q in t: at[q].append(i)
    cs = np.cos(np.radians(ang)); VV, NN, FF, seen = [], [], np.zeros_like(F), {}
    for i, t in enumerate(F):
        for j, q in enumerate(t):
            k = np.array(at[q]); k = k[u[k] @ u[i] > cs]; m = n[k].sum(0); m = m / max(np.linalg.norm(m), 1e-9)
            key = (q, *np.round(m * 50).astype(int))
            if key not in seen: seen[key] = len(VV); VV.append(W[q]); NN.append(m)
            FF[i, j] = seen[key]
    return M(np.array(VV), np.array(NN), FF)

def earclip(p):
    """Triangles of a simple polygon (counter-clockwise)."""
    p = np.asarray(p, float); ix = list(range(len(p))); out = []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(ix) > 3 and guard < 4000:
        guard += 1; done = False
        for k in range(len(ix)):
            i, j, l = ix[k - 1], ix[k], ix[(k + 1) % len(ix)]
            if cr(p[i], p[j], p[l]) <= 1e-9: continue
            if any(cr(p[i], p[j], p[q]) >= 0 and cr(p[j], p[l], p[q]) >= 0 and cr(p[l], p[i], p[q]) >= 0 for q in ix if q not in (i, j, l)): continue
            out.append((i, j, l)); ix.pop(k); done = True; break
        if not done: ix.pop(0)
    return out + [tuple(ix)]

def area2(p): p = np.asarray(p); q = np.roll(p, -1, 0); return (p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum()
def inset(p, d):
    """A polygon (counter-clockwise) moved in by d."""
    p = np.asarray(p, float); a, b = np.roll(p, 1, 0), np.roll(p, -1, 0)
    e0 = p - a; e1 = b - p; n0 = np.c_[-e0[:, 1], e0[:, 0]]; n1 = np.c_[-e1[:, 1], e1[:, 0]]
    n0 /= np.maximum(np.linalg.norm(n0, axis=1, keepdims=True), 1e-9); n1 /= np.maximum(np.linalg.norm(n1, axis=1, keepdims=True), 1e-9)
    m = n0 + n1; m /= np.maximum((m * n0).sum(1, keepdims=True), .25 * np.linalg.norm(m, axis=1, keepdims=True) + 1e-9)
    return p + m * d

def prism(poly, lo, hi, place, ch=1.5, ang=35):
    """A polygon (u, v) pulled from w = lo to hi, its edges bevelled by ch; place(u, v, w) -> (x, y, z)."""
    p = np.asarray(poly, float); p = p if area2(p) > 0 else p[::-1]; n = len(p)
    s = 1 if hi > lo else -1
    rings = [(inset(p, ch), lo), (p, lo + s * ch), (p, hi - s * ch), (inset(p, ch), hi)] if ch else [(p, lo), (p, hi)]
    V = np.array([place(u, v, w) for q, w in rings for u, v in q], float); F = []
    for r in range(len(rings) - 1):
        for i in range(n):
            a, b = r * n + i, r * n + (i + 1) % n; c, d = a + n, b + n; F += [(a, b, d), (a, d, c)]
    cap = earclip(rings[0][0]); F += [(c, b, a) for a, b, c in cap]; k = (len(rings) - 1) * n
    F += [(a + k, b + k, c + k) for a, b, c in earclip(rings[-1][0])]
    return outward(V, F, ang)

def outward(V, F, ang=35):
    V = np.asarray(V, float); F = np.asarray(F, int); c = V.mean(0)
    vol = np.einsum('ij,ij->i', V[F[:, 0]] - c, np.cross(V[F[:, 1]] - c, V[F[:, 2]] - c)).sum()
    return smooth(V, F if vol > 0 else F[:, ::-1], ang)

def loft(loops, closed=True, caps=True, ang=35):
    """Skin through loops of the same length (each n x 3); closed joins each loop's ends, caps closes the first and last."""
    L = np.asarray(loops, float); m, n = L.shape[:2]; V = L.reshape(-1, 3); F = []
    for r in range(m - 1):
        for i in range(n if closed else n - 1):
            a, b = r * n + i, r * n + (i + 1) % n; F += [(a, b, b + n), (a, b + n, a + n)]
    if caps:
        for r, rev in ((0, True), (m - 1, False)):
            c = len(V); V = np.vstack([V, L[r].mean(0)])
            for i in range(n): t = (r * n + i, r * n + (i + 1) % n, c); F.append(t[::-1] if rev else t)
    return outward(V, F, ang) if closed else smooth(V, F, ang)

def lathe(prof, n=64, ang=35, flip=False, t0=0, t1=2 * np.pi):
    """A profile [(r, x)] turned about the x axis."""
    t = np.linspace(t0, t1, n + 1); p = np.asarray(prof, float); V, F = [], []
    for a in t:
        for r, x in p: V.append((x, r * np.cos(a), r * np.sin(a)))
    k = len(p)
    for i in range(n):
        for j in range(k - 1):
            a, b = i * k + j, (i + 1) * k + j; F += [(a, a + 1, b + 1), (a, b + 1, b)]
    F = np.array(F)
    return smooth(np.array(V), F[:, ::-1] if flip else F, ang)

def tube(pts, r, n=10, caps=True):
    p = np.asarray(pts, float); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); r = np.broadcast_to(r, len(p))
    up = A(0, 1, 0) if abs(t[0, 1]) < .9 else A(1, 0, 0); L = []
    for q, d, rr in zip(p, t, r):
        a = np.cross(d, up); a /= np.linalg.norm(a); b = np.cross(a, d); up = b
        th = np.linspace(0, 2 * np.pi, n, endpoint=False); L.append(q + rr * (np.cos(th)[:, None] * a + np.sin(th)[:, None] * b))
    return loft(L, caps=caps, ang=50)

def box(x0, x1, y0, y1, z0, z1, ch=2): return prism([(z0, y0), (z1, y0), (z1, y1), (z0, y1)], x0, x1, lambda u, v, w: (w, v, u), ch)
XY = lambda u, v, w: (u, v, w)            # a polygon in (x, y), pulled along z
ZY = lambda u, v, w: (w, v, u)            # a polygon in (z, y), pulled along x
XZ = lambda u, v, w: (u, w, v)            # a polygon in (x, z), pulled along y
def facing(m, d):
    """Triangles turned so the mesh faces d (a direction)."""
    n = np.cross(m.V[m.F[:, 1]] - m.V[m.F[:, 0]], m.V[m.F[:, 2]] - m.V[m.F[:, 0]]).sum(0)
    return m if n @ np.asarray(d, float) > 0 else m.flip()
def sheet(P, d, ang=40):
    """A grid of points as a surface facing d."""
    return facing(loft(P, closed=False, caps=False, ang=ang), d)
def two(m): return join(m, M(m.V - m.N * .4, m.N, m.F).flip())
PCH = lambda pts: (lambda a: PchipInterpolator(a[:, 0], a[:, 1:]))(np.array(sorted(pts), float))

P = {}
def add(name, m, mat):
    if m.wall is not None: P.setdefault(name, []).append((m.wall, 'black'))
    P.setdefault(name, []).append((m, mat))

# ------------------------------------------------------------------ nose

nz = lambda x: K.NOSE_Z - (K.NOSE_Z - K.NC[2]) * (np.abs(x) / K.NC[0]) ** 2          # the hood's front edge
def nose():
    x = np.linspace(-619, 619, 49)
    # the light bar under the hood's lip, in a black bezel
    row = lambda y, dz, sx=1.0: np.c_[x * sx, np.full(len(x), y), nz(x) + dz]
    add('light_front', sheet([row(466, -1), row(464.5, 2), row(457, 2), row(455, -1)], (0, 0, 1)), 'light_front')
    add('nose', sheet([row(470, -10), row(466, -10), row(466, -1)], (0, -1, .4)), 'black')
    add('nose', sheet([row(455, -1), row(452, -6), row(444, -12), row(444, -30)], (0, 0, 1)), 'black')
    # the carbon visor below it, leaning back, both long edges turned in
    e = lambda y, dz, hw: np.c_[x / 619 * hw, np.full(len(x), y), nz(x) + dz]
    add('carbon_nose', sheet([e(443, -30, 625), e(444, -9, 625), e(440, -5, 626), e(434, -7, 627), e(345, -24, 642), e(336, -27, 644), e(332, -33, 644), e(333, -70, 644)], (0, 0, 1)), 'carbon')
    # the intake: a black box behind the opening, two leaning struts, the camera under the visor's middle
    b = [(-640, 345), (640, 345), (640, 170), (-640, 170)]
    f = np.array([(u, v, nz(u) - 60 if v > 300 else 2226) for u, v in b]); k = np.array([(u * .86, v, 2030) for u, v in b])
    add('nose', facing_in(loft([f, k], caps=False, ang=60)), 'black')
    add('nose', sheet([k[[0, 1]], k[[3, 2]]], (0, 0, 1)), 'black')
    for s in (1, -1):
        add('nose', prism([(s * 330, 340), (s * 338, 340), (s * 372, 215), (s * 362, 215)], 2180, 2290, XY, 1), 'black')
        add('nose', prism([(s * 340, 300), (s * 600, 300), (s * 640, 225), (s * 372, 225)], 2150, 2160, XY, 2), 'grille')
    add('nose', prism([(-330, 300), (330, 300), (360, 225), (-360, 225)], 2140, 2150, XY, 2), 'grille')
    add('nose', prism([(-30, 338), (30, 338), (20, 312), (-20, 312)], 2322, 2350, XY, 3), 'black')
    add('nose', lathe_at([(0, 4), (7, 4), (9, 0)], (0, 323, 2350), 'z'), 'glass_dark')
    # the white leg's inner edge is the skin's own; a black return behind it
    leg = np.array([(624, 470, 2290), (667, 268, 2236)])
    R = [np.array([p, p + A(-4, 0, -18), p + A(-30, 0, -190)]) for p in leg]
    add('nose', both(two(sheet(R, (-1, 0, .3)))), 'black')
    # the splitter: one blade, high across the middle, stepping down to run under the pods
    q = curve([(0, 0, 2394), (200, 0, 2387), (400, 0, 2366), (520, 0, 2345), (640, 0, 2296), (720, 0, 2195), (810, 0, 2062), (895, 0, 1932), (948, 0, 1830), (962, 0, 1772)], 46)
    L = []
    t = np.gradient(q, axis=0); n = np.c_[t[:, 2], t[:, 1], -t[:, 0]]; n = -n / np.linalg.norm(n, axis=1, keepdims=True)
    if n[0, 2] < 0: n = -n
    for p, d in zip(q, n):
        w = K.ease((p[0] - 455) / 165); top = 227 - 46 * w - 18 * K.ease((2250 - p[2]) / 450); th = 50 - 8 * w; y0 = top - th
        prof = [(-230, top - 16), (-120, top - 5), (-50, top), (-16, top - 1), (-4, top - 7), (0, top - 17), (-4, top - 30), (-16, y0 + 5), (-45, y0), (-230, y0 - 6)]
        dd = d * [1, 0, 1] if p[0] > 30 else A(0, 0, 1)
        k = min(1.0, max(.35, 1 - .65 * K.ease((p[0] - 560) / 180)))
        L.append([A(p[0], y, p[2]) + dd * u * k for u, y in prof])
    add('splitter', both(two(sheet(L, (0, .2, 1), 50))), 'carbon')
    # the pods under the white legs: carbon faces below a black shut gap, following the leg's plan
    zz = np.linspace(2236, 1800, 16); rows = []
    for y, ins in ((270, 10), (262, 10), (262, 4), (256, 1), (180, 5), (172, 9), (160, 12)):
        rows.append([A(float(K.low(z)[0]) - ins - (256 - min(y, 256)) * .02 + (2236 - z) * 0, y - (2236 - z) * .012, z) for z in zz])
    add('pods', both(sheet(rows, (1, 0, .8))), 'carbon')
    fr = [[A(float(K.low(2236.)[0]) - 5, y, 2236), A(float(K.low(2236.)[0]) + 12 - (262 - y) * .0, y, 2232)] for y in (262, 165)]
    fr = [[A(655, y, 2240), A(float(K.low(2236.)[0]) - 1, y, 2238)] for y in (262, 256, 180, 165)]
    add('pods', both(sheet(fr, (0, 0, 1))), 'carbon')
    add('pods', both(two(sheet([[A(655, y, 2240), A(640, y, 2100)] for y in (270, 165)], (-1, 0, 0)))), 'black')
    xe = float(K.low(1800.)[0])
    add('pods', both(sheet([[A(xe - 8, y, 1800), A(640, y, 1800)] for y in (266, 150)], (0, 0, -1))), 'black')

def facing_in(m):
    c = m.V.mean(0); n = np.cross(m.V[m.F[:, 1]] - m.V[m.F[:, 0]], m.V[m.F[:, 2]] - m.V[m.F[:, 0]]); g = m.V[m.F].mean(1)
    return m if ((c - g) * n).sum() > 0 else m.flip()
def lathe_at(prof, at, ax, n=20, d=1, flip=False, ang=35):
    """A lathe about an axis through `at`: the profile's x runs along +ax (times d)."""
    m = lathe(prof, n, ang, flip)
    i = {'x': [0, 1, 2], 'y': [1, 0, 2], 'z': [1, 2, 0]}[ax]
    R = np.eye(3)
    if ax == 'z': R = np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]], float)                  # x->z, y->x, z->y
    if ax == 'y': R = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]], float)
    if d < 0: R = R @ np.diag([-1., 1, -1])
    return M(m.V @ R.T + np.asarray(at, float), m.N @ R.T, m.F)

# ------------------------------------------------------------------ sides and floor

def sides():
    zz = np.linspace(1046, -1040, 60); rows = []
    for k in range(8):
        r = []
        for z in zz:
            x, y = K.low(z); h = y - 128
            q = [(x - 13, y + 16), (x - 12, y - 1), (x - 15, y - 5), (x - 20 - h * .06, 148 + h * .25), (x - 26 - h * .05, 143), (952, 131), (958, 124), (953, 110)][k]
            r.append(A(q[0], q[1] - max(0, z - 900) * 0, z))
        rows.append(r)
    add('rocker', both(sheet(rows, (1, 0, 0), 30)), 'carbon')
    end = []
    for z, d in ((1046, 1), (-1040, -1)):
        x, y = K.low(z); pr = np.array([r[0 if d > 0 else -1] for r in rows]); inn = pr.copy(); inn[:, 0] = 700
        add('rocker', both(sheet([pr, inn], (0, 0, d))), 'carbon')
    add('floor', prism([(-640, 1800), (640, 1800), (958, 1000), (958, -1010), (700, -1080), (600, -1750), (-600, -1750), (-700, -1080), (-958, -1010), (-958, 1000)], 96, 112, XZ, 0), 'dark')
    # wheel wells: an arch lining each, and its inner wall
    for z, y, r, x0 in ((*K.ARCH['f'], 470), (*K.ARCH['r'], 440)):
        R = r - 4; yf, yr = (264, 259) if z > 0 else (419, 577)              # the white edge at the arch's front and rear
        a0, a1 = np.arcsin((yf - y) / R), np.pi - np.arcsin((yr - y) / R)
        pf = [(y + R * np.sin(a), z + R * np.cos(a)) for a in np.linspace(a0, a1, 33)]
        pf = [(152 if z > 0 else 100, pf[0][1])] + pf + ([(100, pf[-1][1])] if z > 0 else [(470, pf[-1][1] - 12)])
        rows = []
        for x in (x0, 700, 860, 930):
            rows.append([A(x, q, w) for q, w in pf])
        # the last column runs out to the skin's edge, less the rolled lip
        S = []
        for yy, zq in pf: S.append(A(float(edge_x(yy, zq)) - 14 - (14 if yy < 250 else 0), yy, zq))
        rows.append(S)
        add('wells', both(sheet(rows, (0, -1, 0), 60)), 'dark')
        c = [A(x0, 100, z)] + [p for p in rows[0]]; c[0] = A(x0, 100 if z > 0 else 300, z)
        V = np.array(c); F = [(0, i, i + 1) for i in range(1, len(c) - 1)]
        add('wells', both(facing(smooth(V, F), (1, 0, 0))), 'dark')

_S = None
def edge_x(y, z):
    """How far out the side skin is at (y, z), at or below the shoulder."""
    s = K.section(float(np.clip(z, -2120, 2240))); s = s[-34:]
    o = np.argsort(s[:, 1]); return np.interp(y, s[o, 1], s[o, 0])

# ------------------------------------------------------------------ tail

tz = lambda x: K.tail_edge_z(np.asarray(x, float))
def tail():
    x = np.linspace(-840, 840, 41)
    row = lambda y, dz, sx=1.0: np.c_[x * sx, np.full(len(x), float(y)) + (872 - 865) * 0, tz(x * sx) + dz]
    top = np.interp(np.abs(x), [0, 385, 840], [858, 862, 851])
    rt = lambda dz, off=0: np.c_[x, top + off, tz(x) + dz]
    # the light housing: a black box under the deck's edge, a gloss bezel, the red bar, the dark strip below it
    add('tail_box', sheet([rt(4), rt(30, -2), row(838, 34), row(836, 16), row(834, 14)], (0, 0, -1)), 'gloss')
    add('tail_box', sheet([row(834, 14), row(833, 20)], (0, 0, -1)), 'gloss')
    xs = .985
    add('light_rear', sheet([row(833, 16, xs), row(831, 11, xs), row(813, 11, xs), row(811, 16, xs)], (0, 0, -1)), 'light_rear')
    add('tail_box', sheet([row(833, 20), row(811, 20), row(809, 14), row(802, 14), row(800, 22), row(785, 22), row(782, 12), row(774, 6)], (0, 0, -1)), 'gloss')
    for s in (1, -1):
        q = np.linspace(360, 828, 10) * s
        add('light_rear2', sheet([np.c_[q, np.full(10, v), tz(q) + 19] for v in (797, 788)], (0, 0, -1)), 'lamp_dark')
        add('tail_box', sheet([[A(s * 836, v, tz(846) + d) for d in (2, 50)] for v in (860, 775)], (-s, 0, 0)), 'gloss')
    # the white lip, and the recessed lower face under it
    lip = [row(774, 8, 1.004), row(774, -2, 1.006), row(771, -6, 1.008), row(745, -4, 1.012), row(739, -2, 1.012), row(737, 6, 1.012)]
    f = lambda y, dz, hw: np.c_[x / 846 * hw, np.full(len(x), float(y)), -2160 + dz + 60 * (x / 846) ** 2]
    add('tail_face', sheet(lip + [f(738, 4, 853), f(734, 10, 852), f(660, 50, 846), f(598, 84, 838), f(591, 92, 838)], (0, 0, -1), 25), 'paint')
    for s in (1, -1):                                            # the face's ends, out to the corner skin's edge
        add('tail_face', sheet([[A(s * 862, 742, -2122), A(s * 853, 742, -2100)], [A(s * 862, 690, -2094), A(s * 847, 690, -2076)], [A(s * 862, 600, -2060), A(s * 838, 600, -2012)]], (0, 0, -1)), 'paint')
    add('tail_dark', prism([(-135, 745), (135, 745), (130, 737), (-130, 737)], -2172, -2150, XY, 1), 'black')
    add('tail_dark', prism([(-30, 738), (30, 738), (26, 716), (-26, 716)], -2182, -2150, XY, 4), 'black')
    add('tail_dark', lathe_at([(0, 6), (8, 5), (10, 0)], (0, 726, -2182), 'z', d=-1), 'glass_dark')
    # the number plate's holder, blank: 12 x 6 in, leaning
    t = np.radians(17.4); pl = lambda u, v, w: (u, 637 + v * np.cos(t) - w * np.sin(t) * 0, -2158 + v * np.sin(t) - w)
    rr = lambda w, h, r: [(sx * (w - r) + r * np.cos(a), sy * (h - r) + r * np.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for a in np.radians(a0 + np.linspace(0, 90, 5))]
    add('plate', prism(rr(152, 76, 12), 0, 5, pl, 1), 'plate')
    o = np.array(rr(147, 71, 9)); i1 = np.array(rr(143, 67, 7)); i2 = np.array(rr(139, 63, 6))
    add('plate', loft([[pl(*p, 5) for p in o], [pl(*p, 8) for p in i1], [pl(*p, 5) for p in i2]], caps=False), 'plate')
    add('tail_dark', prism(rr(120, 60, 10), -40, 0, pl, 1), 'black')
    # the black panel below the face, and its two reflectors
    bx = lambda y, z, hw: [A(u * hw, y, z - 18 * (1 - u * u)) for u in np.linspace(-1, 1, 15)]
    add('tail_dark', sheet([bx(600, -2060, 842), bx(588, -2096, 850), bx(575, -2100, 850), bx(566, -2082, 848), bx(540, -2078, 846), bx(490, -2060, 842), bx(476, -2010, 840)], (0, 0, -1)), 'gloss')
    for s in (1, -1):
        add('reflectors', prism([(s * 664, 561), (s * 846, 557), (s * 846, 548), (s * 664, 553)], -2092, -2080, XY, 1), 'reflector')
    corners(); diffuser()

def corners():
    """The carbon corner behind each rear wheel, and the red reflector along its upper edge."""
    az, ay, ar = K.ARCH['r']; R = ar - 2
    lowz = lambda y: np.interp(y, [577, 657, 743], [-1738, -1921, -2115])
    ys = np.r_[np.linspace(715, 470, 12), 455, 445, 437, 431, 427, 423, 418, 412, 405, np.linspace(390, 290, 6)]
    rows = []
    for y in ys:
        # start: under the white edge, then along the arch
        if y > 577: zs = lowz(y); xs = float(K.low(max(zs, -2115))[0]) - 8
        else: zs = az - np.sqrt(max(R * R - (y - ay) ** 2, 0)); xs = np.interp(y, [290, 450, 577], [954, 978, 988])
        ex = np.interp(y, [405, 412, 418, 423, 427, 431, 437, 445, 455, 468, 579, 691, 715], [650, 652, 660, 700, 775, 812, 826, 835, 842, 848, 856, 859, 860])
        ez = np.interp(y, [290, 402, 432, 468, 579, 691, 715], [-2005, -2040, -2052, -2060, -2080, -2090, -2100])
        cx = np.interp(y, [290, 430, 470, 691], [915, 925, 915, 885]); cz = np.interp(y, [290, 430, 470, 691], [-2010, -2035, -2010, -2040])
        if y > 691: ez = min(ez, zs)
        t = np.linspace(0, 1, 18)[:, None]; s, c, e = A(xs, y, zs), A(cx, y + (8 if y < 320 else 0) * 0, cz), A(ex, y, ez)
        rows.append((1 - t) ** 2 * s + 2 * t * (1 - t) * c + t ** 2 * e)
    m = sheet(rows, (1, 0, -.4), 60)
    add('corners', K.rim(both(m), 1.5, 9), 'carbon')
    back = M(m.V - m.N * 7, m.N, m.F).flip()
    add('corners', both(back), 'black')
    zz = np.linspace(-1800, -2085, 12)
    r = lambda dx, dy, w: [A(float(K.low(z)[0]) + dx, float(K.low(z)[1]) - dy * np.interp(z, [-2085, -2000, -1900, -1800], [.15, .9, 1, .5]) - w, z) for z in zz]
    add('reflectors', both(sheet([r(-4, 0, 1), r(-1, 4, 2), r(-2, 24, 2), r(-9, 27, 2)], (1, 0, 0))), 'reflector')
    add('corners', both(sheet([r(-3, 0, -6), r(-5, 0, 3)], (1, 0, 0))), 'black')

def diffuser():
    # the nozzle frame: a wide rounded hexagon, its wall, the panel inside it
    half = [(0, 561), (440, 561), (462, 557), (590, 490), (604, 474), (607, 426)]
    hx = [(-a, b) for a, b in half[::-1]] + half[1:]
    ihalf = [(0, 547), (440, 547), (456, 543), (566, 484), (578, 470), (580, 434)]
    hi = [(-a, b) for a, b in ihalf[::-1]] + ihalf[1:]
    z = lambda L, zz: [A(a, b, zz) for a, b in L]
    add('diffuser', sheet([z(hx, -1990), z(hx, -2172), z([(a * .998, b - 1) for a, b in hx], -2178), z(hi, -2176), z([(a * .995, b - 1) for a, b in hi], -2170), z(hi, -2128)], (0, 1, 0), 30), 'carbon')
    add('diffuser', panel(hi, -2130, (0, 0, -1)), 'gloss')
    add('diffuser', prism([(-600, 434), (600, 434), (600, 423), (-600, 423)], -1960, -2180, XY, 3), 'carbon')
    for s in (-1, 1):
        add('diffuser', prism([(s * 40, 485), (s * 100, 485), (s * 100, 482), (s * 40, 482)], -2133, -2129, XY, 0), 'black')
    for cx in (-351, -116, 116, 351):
        at = (cx, 483, -2130)
        add('nozzles', lathe_at([(45.5, 90), (43, 60), (38, 20), (38, 0)], at, 'z', 40, -1), 'black')
        add('nozzles', lathe_at([(43, 88), (43, 95), (44, 96.5), (45.5, 96.5), (46, 95), (46, 89)], at, 'z', 48, -1), 'nozzle')
        add('nozzles', lathe_at([(43.2, 94), (42, 80), (34, 26), (18, 8), (0.5, 6)], at, 'z', 40, -1, True), 'bronze')
        add('diffuser', lathe_at([(38, 20), (52, 20), (54, 18), (54, 10), (60, 10), (62, 8), (62, 0)], at, 'z', 36, -1), 'gloss')
        for a in (30, 150, 270, 90): add('diffuser', box(cx + 57 * np.cos(np.radians(a)) - 7, cx + 57 * np.cos(np.radians(a)) + 7, 483 + 57 * np.sin(np.radians(a)) - 7, 483 + 57 * np.sin(np.radians(a)) + 7, -2146, -2128), 'black')
        if abs(cx) < 400: add('diffuser', prism([(cx + 62, 484.5), (cx + 172, 484.5), (cx + 172, 482.5), (cx + 62, 482.5)], -2133, -2128, XY, 0) if cx < 300 else box(cx + 62, cx + 140, 482.5, 484.5, -2133, -2128, 0), 'black')
    # the four fan bays: back wall, floor, strakes, cone hubs and the fans behind them
    add('diffuser', sheet([[A(-590, v, -1940), A(590, v, -1940)] for v in (424, 225)], (0, 0, -1)), 'black')
    for s in (1, -1): add('diffuser', sheet([[A(s * 585, v, q) for q in (-1940, -2120)] for v in (424, 200)], (-s, 0, 0)), 'black')
    for u in (-294, 0, 294):
        prof = [(y, 4 + 16 * np.exp(-(y - 241) / 22)) for y in np.linspace(424, 238, 12)]
        poly = [(u - w, y) for y, w in prof] + [(u + w, y) for y, w in prof[::-1]]
        add('diffuser', prism(poly, -1942, -2120, XY, 2), 'carbon')
    for cx in (-440, -145, 145, 440):
        L = []
        for t_, r, yy in ((0, 78, 328), (.25, 62, 330), (.55, 42, 340), (.8, 25, 350), (.96, 18, 355), (1, 17, 356)):
            th = np.linspace(0, 2 * np.pi, 22, endpoint=False); L.append([A(cx + r * np.cos(a), yy + r * np.sin(a), -1975 - 135 * t_) for a in th])
        add('fans', loft(L[:-1], ang=50, caps=False), 'fan')
        add('fans', lathe_at([(19.5, -6), (19.5, 0), (18.5, 1.5), (16, 1.5), (15, 0), (14, -30), (1, -32)], (cx, 356, -2108), 'z', 24, -1, True), 'grille')
        add('fans', lathe_at([(18.6, 0), (18.6, 2), (16.2, 2)], (cx, 356, -2108), 'z', 24, -1, True), 'hub')
        add('fans', lathe_at([(104, 0), (110, 10), (116, 10), (118, 0)], (cx, 326, -1944), 'z', 32, -1), 'fan')
        for k in range(11):
            a = 2 * np.pi * k / 11; e = A(np.cos(a), np.sin(a), 0); g = A(-np.sin(a), np.cos(a), 0); c = A(cx, 326, -1950)
            add('fans', two(sheet([[c + e * 60 - g * 12 + A(0, 0, -14), c + e * 60 + g * 12 + A(0, 0, 2)], [c + e * 104 - g * 24 + A(0, 0, -10), c + e * 104 + g * 14]], (0, 0, -1))), 'fan')
    # the diffuser's underside, rising aft, its lip stepped up in the middle; the middle tongue
    xs = np.array([-548, -547, -374, -345, -315, -290, -145, 0, 145, 290, 315, 345, 374, 547, 548.])
    lipy = np.interp(np.abs(xs), [0, 290, 315, 345, 374, 548], [241, 241, 237, 224, 219, 219])
    r = lambda t, zz, y0: np.c_[xs * np.interp(t, [0, 1], [1.06, 1]), y0 * (1 - t) + lipy * t, np.full(len(xs), zz)]
    add('diffuser', sheet([r(1, -1940, 0) + [0, 4, 0], r(1, -2122, 0) + [0, 4, 0], r(1, -2126, 0), r(1, -2120, 0) - [0, 5, 0], r(.72, -2050, 112), r(.4, -1970, 108), r(.12, -1880, 104), r(0, -1740, 100)], (0, -1, 0), 50), 'carbon')
    add('diffuser', prism([(-285, -1790), (285, -1790), (262, -1900), (-262, -1900)], 88, 104, XZ, 3), 'carbon')
    # the end vanes: blades wedge-shaped in plan, their tips below the floor
    for s in (1, -1):
        out = [(428, -2174), (182, -2132), (128, -2098), (122, -2080), (150, -1940), (428, -1940)]
        inn = [(428, -2168), (186, -2120), (140, -2090), (134, -2070), (150, -1940), (428, -1940)]
        o = [A(s * np.interp(y, [122, 428], [611, 608]), y, zz) for y, zz in out]; i = [A(s * (552 if zz < -1950 else 596), y, zz + (14 if zz < -1950 else 0)) for y, zz in inn]
        o2 = [p + A(s * 4, 0, 4) for p in o]
        add('diffuser', loft([o2, o, i] , ang=30), 'carbon')
        # outboard of the vane: the body between it and the corner's lower lobe
        add('diffuser', sheet([[A(s * 600, y, -1880), A(s * 940, y, -1850)] for y in (640, 225)], (0, 0, -1)), 'black')
        add('diffuser', two(sheet([[A(s * 620, y, -1930), A(s * 700, y, -1960)] for y in (470, 120)], (0, 0, -1))), 'black')
        add('diffuser', prism([(s * 620, 470), (s * 655, 470), (s * 655, 300), (s * 640, 160), (s * 620, 110)], -1700, -2010, XY, 3), 'carbon')

def panel(poly, z, d):
    p = np.asarray(poly, float); p = p if area2(p) > 0 else p[::-1]
    return facing(smooth([(a, b, z) for a, b in p], earclip(p)), d)

def well():
    """What the wing uncovers: the black recess under it."""
    D = K.deck(); x = [i for i in range(len(D.V))]
    add('wing_well', both(clip(D, lambda V: -V[:, 2] - 1842).offset(-46)), 'carbon')
    s = K.inside(K.clip(K.side_surface(60.0), K.arch_r), K.TAIL_PANEL, 3)
    add('wing_well', both(two(s.offset(-26))), 'carbon')
    s2 = K.inside(K.clip(K.side_surface(36.0), K.arch_r), K.TAIL_PANEL, 4)
    add('wing_under', both(join(clip(clip(D, lambda V: -V[:, 2] - 1842 - 4), lambda V: 770 - np.abs(V[:, 0])), clip(clip(s2, lambda V: 840 - V[:, 1]), lambda V: V[:, 2] + 2085)).offset(-15).flip()), 'black')

# ------------------------------------------------------------------ wheels (local: x outward from the tyre's middle)

def tyre(Rt, W, Rr, load, n=80):
    h = W / 2; sw = Rt - Rr
    half = [(Rr + 12, h - 34), (Rr + 24, h - 22), (Rr + 28, h - 13), (Rr + 34, h - 6), (Rr + sw * .44, h - 1), (Rr + sw * .46, h + .5), (Rr + sw * .5, h - .5), (Rr + sw * .70, h - 5), (Rr + sw * .73, h - 4.5), (Rt - 20, h - 11), (Rt - 10, h - 18), (Rt - 4.5, h - 29), (Rt - 2, h - 44)]
    gro = [h - 92, h * .12]
    prof = list(half)
    for g in gro: prof += [(Rt - .8, g + 8), (Rt - 7, g + 6), (Rt - 7, g - 6), (Rt - .6, g - 8)]
    prof += [(r, -x) for r, x in prof[::-1]]
    m = lathe(prof, n, 40, False)
    # facing out
    r = np.hypot(m.V[:, 1], m.V[:, 2]); e = np.c_[np.zeros(len(r)), m.V[:, 1] / r, m.V[:, 2] / r]
    if (m.N * e).sum() < 0: m = m.flip()
    V = m.V.copy(); low = V[:, 1] < -load
    bulge = np.clip((-V[:, 1] - load * .86) / (load * .16), 0, 1); V[:, 0] += np.sign(V[:, 0]) * 5 * bulge * (np.abs(V[:, 0]) > h - 30)
    V[low, 1] = -load
    return M(V, m.N, m.F)

def wheel(Rr, W):
    """One wheel: six white aero facets, each in a satin V frame, with open black channels between; bronze blades in the
    channels; a six-lobed hub (Roadster_70, and the side photo)."""
    X0 = W / 2 - 16; R = Rr + 15; out = {}
    def loop(d, x, n=13, Ro=R, trim=0.0):
        """The facet's outline at distance d from its two spoke axes (apex first), at height x (a number or f(r))."""
        a0 = np.arcsin(min(d / Ro, .49)); t = np.linspace(-np.pi / 6 + a0, np.pi / 6 - a0, n)
        e0 = A(Ro * np.cos(t[0]), Ro * np.sin(t[0])); e1 = A(Ro * np.cos(t[-1]), Ro * np.sin(t[-1])); ap = A(2 * d, 0)
        if trim: ap = ap + A(trim, 0)
        k = np.linspace(0, 1, 9)[:, None]; b = 14.0                         # a blunt tip
        p0, p1 = ap + [b, -b * np.tan(np.pi / 6)], ap + [b, b * np.tan(np.pi / 6)]
        pts = np.vstack([p0 * (1 - k) + e0 * k, np.c_[Ro * np.cos(t), Ro * np.sin(t)][1:-1], e1 * (1 - k) + p1 * k])
        fx = x if callable(x) else (lambda r: x)
        return np.array([(fx(np.hypot(*p)), p[0], p[1]) for p in pts])
    dish = lambda o: (lambda r: X0 + o - 10 * np.clip(1 - r / R, 0, 1) ** 1.5)                # the frames rise a little to the rim
    frame = loft([loop(30, dish(-34)), loop(31.5, dish(-7)), loop(33, dish(-1.2)), loop(34.5, dish(0)), loop(41, dish(-.5)), loop(44, dish(-3.5)), loop(45, dish(-9))], caps=False, ang=32)
    wall = loft([loop(30, dish(-100)), loop(30, dish(-34))], caps=False, ang=32)
    th = np.linspace(-np.pi / 6 + np.arcsin(45 / R) + 1e-4, np.pi / 6 - np.arcsin(45 / R) - 1e-4, 31)
    r0 = np.maximum(45 / np.sin(np.pi / 6 - np.abs(th)), 103 / np.cos(th)); rs = 237 * R / 269
    pt = lambda r, o: np.c_[X0 + o - 10 * np.clip(1 - r / R, 0, 1) ** 1.5, r * np.cos(th), r * np.sin(th)]
    disc = [pt(r0 + (R - r0) * k, -14 + 5.5 * k ** 2) for k in np.linspace(0, 1, 7)]
    disc = face_x(loft(disc, closed=False, caps=False, ang=60))
    frame = face_x(frame); wall = wall
    blade = []
    for s in (1, -1):
        # the bronze blade on the channel's wall: a thin wedge widening outward
        b = [(0, 92, 33), (0, 92, 25), (0, 214, 23), (0, 226, 33)]
        pts = lambda x, g: [A(dish(x)(u), u * np.cos(np.pi / 6) - s * 0 - (v - g) * np.sin(np.pi / 6) * 1, s * (u * np.sin(np.pi / 6) - 0) - s * (v - g) * -np.cos(np.pi / 6) * -1) for _, u, v in b]
        blade.append(loft([pts(-16, 0), pts(-26, 2), pts(-60, 4)], ang=40))
    bl = join(*blade)
    # rotate six times
    def six(m):
        o = []
        for k in range(6):
            a = np.radians(60 * k + 30 - 30 + 30); c, s = np.cos(a), np.sin(a); R_ = np.array([[1, 0, 0], [0, c, -s], [0, s, c]]); o.append(M(m.V @ R_.T, m.N @ R_.T, m.F))
        return join(*o)
    out['spokes'] = (six(frame), 'spoke'); out['discs'] = (six(disc), 'disc')
    chan = []
    # the channel's own blades lie either side of each spoke axis (angle 0 here)
    br = []
    for s in (1, -1):
        sec = lambda u, x, g: A(dish(x)(u), u, s * (30.2 - g * .8))
        L = [[sec(84, -14, 0), sec(88, -18, 7), sec(205, -13, 9), sec(236, -10, 1)], [sec(84, -44, 0), sec(90, -42, 13), sec(205, -40, 16), sec(236, -34, 1)], [sec(84, -70, 0), sec(90, -66, 9), sec(205, -66, 11), sec(236, -60, 1)]]
        br.append(facing(loft(L, closed=False, caps=False, ang=40), (.3, 0, -s)))
    out['blades'] = (six(join(*br)), 'bronze')
    walls = six(wall)
    k = R / 269; e = [[A(dish(-30)(236), 236 * k, v), A(dish(-15)(240), 240 * k, v), A(dish(-9)(262), 270 * k, v)] for v in (-30, 30)]
    out['ends'] = (six(face_x(loft([np.array(e[0]), np.array(e[1])], closed=False, caps=False))), 'hub')
    out['walls'] = (two(walls), 'black')
    # the hub: a cap in a six-lobed cover
    th = np.linspace(0, 2 * np.pi, 72, endpoint=False); lob = lambda a, b: np.minimum(np.where(np.abs(np.sin(((th + np.pi / 6) % (np.pi / 3)) - np.pi / 6)) > 1e-6, 27 / np.maximum(np.abs(np.sin(((th + np.pi / 6) % (np.pi / 3)) - np.pi / 6)), 1e-6), 1e9), b).clip(a)
    ring = lambda r, x: np.c_[np.full(72, x) if np.isscalar(x) else x, r * np.cos(th), r * np.sin(th)]
    hub = loft([ring(lob(50, 90), X0 - 70), ring(lob(50, 87), X0 - 34), ring(lob(49, 82), X0 - 29), ring(np.full(72, 42.), X0 - 13), ring(np.full(72, 36.), X0 - 10), ring(np.full(72, 34.), X0 - 12), ring(np.full(72, 33.), X0 - 12), ring(np.full(72, 31.), X0 - 9), ring(np.full(72, 1.), X0 - 9)], caps=True, ang=30)
    out['hub'] = (hub, 'hub')
    out['lip'] = (face_x(lathe([(R - 2, X0 - 14), (R - 1, X0 - 2), (R + 1, X0 + .5), (R + 4, X0 + 1.5), (R + 9, X0 + 1), (R + 12, X0 - 3), (R + 12, X0 - 14)], 90, 30)), 'spoke')
    barrel = lathe([(R - 2, X0 - 14), (R - 30, X0 - 40), (R - 36, -W / 2 + 30), (R - 14, -W / 2 + 16)], 60, 40)
    out['barrel'] = (inward(barrel), 'dark')
    back = lathe([(0, -W / 2 + 60), (R - 18, -W / 2 + 60)], 40, 40)
    out['plate'] = (face_x(lathe([(30, X0 - 62), (112, X0 - 62)], 40, 40)), 'black')
    out['back'] = (facing(back, (1, 0, 0)), 'dark')
    return out
def face_x(m): return facing(m, (1, 0, 0))
def inward(m):
    r = np.hypot(m.V[:, 1], m.V[:, 2]) + 1e-9; n = np.cross(m.V[m.F[:, 1]] - m.V[m.F[:, 0]], m.V[m.F[:, 2]] - m.V[m.F[:, 0]]); g = m.V[m.F].mean(1) * [0, 1, 1]
    return m if (n * g).sum() < 0 else m.flip()

def brake(Rr, W):
    X0 = W / 2 - 16; x = X0 - 112; r = Rr - 48
    disc = face_x(lathe([(0, x + 16), (84, x + 16), (86, x + 2), (96, x), (r, x), (r + 1, x - 4), (r + 1, x - 24)], 60, 30))
    t = np.radians(np.linspace(20, 78, 13)); L = []
    for a in t:
        e = A(0, np.cos(a), np.sin(a)); q = [(r - 66, x + 8), (r - 60, x + 36), (r - 34, x + 42), (r + 4, x + 38), (r + 14, x + 22), (r + 14, x - 20)]
        L.append([A(v, 0, 0) + e * u for u, v in q])
    return {'brake': (disc, 'disc_brake'), 'caliper': (loft(L, ang=40), 'caliper')}

def build():
    P.clear()
    nose(); sides(); tail(); well()
    out = {}
    for n, ms in P.items():
        by = {}
        for m, mat in ms: by.setdefault(mat, []).append(m)
        for mat, l in by.items(): out[n + '.' + mat] = (join(*l), mat)
    for ax, Rt, W, Rr in (('f', K.R_F, K.W_F, 254.0), ('r', K.R_R, K.W_R, 266.7)):
        out[f'tyre_{ax}'] = (tyre(Rt, W, Rr, K.HUB[ax][1]), 'tyre')
        for k, (m, mat) in wheel(Rr, W).items(): out[f'{k}_{ax}'] = (m, mat)
        for k, (m, mat) in brake(Rr, W).items(): out[f'{k}_{ax}'] = (m, mat)
    return out

def save(parts, fn):
    d = {}
    for k, (m, mat) in parts.items(): d[k + '|V'], d[k + '|N'], d[k + '|F'], d[k + '|M'] = m.V.astype('f4'), m.N.astype('f4'), m.F.astype('i4'), np.array(mat)
    np.savez_compressed(HERE / 'parts' / fn, **d)
    print(fn, sum(len(m.F) for m, _ in parts.values()), 'triangles')

if __name__ == '__main__':
    o = build(); save(o, 'ext.npz')
    for k, (m, mat) in o.items(): print(f'  {k:24s} {len(m.F):6d} {mat}')

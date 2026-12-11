"""The Roadster's outer skin (round 8): smooth panels between the car's measured character lines, in mm.
  .venv/bin/python skin.py   -> parts/skin.npz (per part: vertices, normals, triangles)

Frame: front +z, up +y, +x the car's left; origin on the ground midway between the axles. The lines come from
measure/round8 (seven photos and their cameras solved together, 2.5 px rms, scaled by Tesla's 2,825 mm wheelbase). The
left side is one surface, a section at each z through
  A  the inner line (hood seam, windshield side, roof rail, fin crest)   Gt, Gb  the side glass's top and bottom edges
  B  the fender ridge, then the belt shoulder                             C  the shoulder crease, nose corner to tail corner
  D  the widest point                                                     E  the white body's lower edge
and panels, glass and wheel arches are cut out of it, each with a rolled edge, so highlights run unbroken across the gaps."""
import json, math
from pathlib import Path
import numpy as np
from scipy.interpolate import PchipInterpolator, UnivariateSpline

HERE = Path(__file__).parent
R8 = HERE / 'measure/round8'
PT = {k: np.array(v) for k, v in json.loads((R8 / 'points.json').read_text()).items()}
LN = {k: np.array(v) for k, v in json.loads((R8 / 'lines.json').read_text()).items()}
WB, R_F, R_R, W_F, W_R = 2825.0, 342.5, 367.2, 295.0, 335.0      # published (spec.md, "Published sizes")
HUB = dict(f=(825.0, 333.0, WB / 2), r=(815.0, 357.0, -WB / 2))  # tyre centres; loaded heights as the side photo shows
ARCH = dict(f=(WB / 2 + 3, 333.0, 378.0), r=(-WB / 2 - 12, 357.0, 392.0))   # z, y, radius (side photo)

# ------------------------------------------------------------------ meshes

class M:
    def __init__(s, V, N, F):
        s.V, s.N, s.F = np.asarray(V, float).reshape(-1, 3), np.asarray(N, float).reshape(-1, 3), np.asarray(F, int).reshape(-1, 3)
    def copy(s): return M(s.V.copy(), s.N.copy(), s.F.copy())
    wall = None
    def mirror(s):
        k = np.array([-1, 1, 1]); o = M(s.V * k, s.N * k, s.F[:, ::-1])
        if s.wall is not None: o.wall = s.wall.mirror()
        return o
    def flip(s): return M(s.V, -s.N, s.F[:, ::-1])
    def moved(s, d): return M(s.V + np.asarray(d), s.N, s.F)
    def offset(s, d): return M(s.V + s.N * d, s.N, s.F)

def join(*ms):
    ms = [m for m in ms if m is not None and len(m.F)]
    o = np.cumsum([0] + [len(m.V) for m in ms[:-1]])
    return M(np.vstack([m.V for m in ms]), np.vstack([m.N for m in ms]), np.vstack([m.F + k for m, k in zip(ms, o)]))

def both(m): return join(m, m.mirror())

def grid(P, out):
    """A grid of points P[i, j] as a smooth mesh, its normals pointing to the `out` side (a direction)."""
    P = np.asarray(P, float)
    du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1)
    N = np.cross(du, dv); L = np.linalg.norm(N, axis=2, keepdims=True)
    bad = L[..., 0] < 1e-6
    N = N / np.maximum(L, 1e-9)
    if bad.any():                                   # where an edge closes to a point, take the neighbours' normal
        for i, j in zip(*np.where(bad)):
            nb = N[max(0, i - 2):i + 3, max(0, j - 2):j + 3].reshape(-1, 3).sum(0)
            N[i, j] = nb / max(np.linalg.norm(nb), 1e-9)
    flip = (N.reshape(-1, 3).sum(0) @ np.asarray(out, float)) < 0
    if flip: N = -N
    n, m = P.shape[:2]
    i = np.arange(n * m).reshape(n, m)
    a, b, c, d = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()
    F = np.vstack([np.c_[a, b, c], np.c_[a, c, d]])
    if flip: F = F[:, ::-1]
    V = P.reshape(-1, 3)
    ar = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1)
    return M(V, N.reshape(-1, 3), F[ar > 1e-3])

def clip(m, f):
    """Keep where f(V) >= 0, cutting the triangles that cross."""
    v = f(m.V); ins = v >= 0
    k = ins[m.F].sum(1)
    V, N, F = list(m.V), list(m.N), [m.F[k == 3]]
    cache = {}
    def mid(a, b):
        key = (a, b) if a < b else (b, a)
        if key not in cache:
            t = v[a] / (v[a] - v[b]); cache[key] = len(V)
            V.append(m.V[a] + t * (m.V[b] - m.V[a])); n = m.N[a] + t * (m.N[b] - m.N[a]); N.append(n / max(np.linalg.norm(n), 1e-9))
        return cache[key]
    extra = []
    for t in m.F[(k == 1) | (k == 2)]:
        s = ins[t]
        if s.sum() == 1:
            i = int(np.where(s)[0][0]); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
            extra.append((a, mid(a, b), mid(a, c)))
        else:
            i = int(np.where(~s)[0][0]); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
            p, q = mid(a, b), mid(a, c); extra += [(p, b, c), (p, c, q)]
    F = np.vstack(F + ([np.array(extra)] if extra else []))
    return tidy(M(np.array(V), np.array(N), F))

def tidy(m):
    """Drop unused vertices and slivers; weld vertices that coincide with near-equal normals."""
    key = np.round(np.c_[m.V / 0.02, m.N * 20]).astype(int)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    F = first[inv.ravel()][m.F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    use = np.unique(F); mp = -np.ones(len(m.V), int); mp[use] = np.arange(len(use))
    return M(m.V[use], m.N[use], mp[F])

def rim(m, r=1.6, depth=14.0):
    """The panel with a rolled edge: every open edge turned in by a small radius and down by `depth`."""
    if len(m.F) == 0: return m
    key = np.round(m.V / 0.03).astype(int)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    e = np.vstack([m.F[:, [0, 1]], m.F[:, [1, 2]], m.F[:, [2, 0]]])
    w = inv[e]; s = np.sort(w, 1)
    _, ii, cnt = np.unique(s, axis=0, return_inverse=True, return_counts=True)
    bd = e[(cnt[ii.ravel()] == 1) & (w[:, 0] != w[:, 1])]
    bd = bd[(np.abs(m.V[bd[:, 0], 0]) > 0.5) | (np.abs(m.V[bd[:, 1], 0]) > 0.5)]      # not along the mirror line
    if not len(bd): return m
    T = {}
    for a, b in bd:
        d = m.V[b] - m.V[a]; L = np.linalg.norm(d)
        if L < 1e-6: continue
        o = np.cross(d / L, m.N[a] + m.N[b]); o /= max(np.linalg.norm(o), 1e-9)
        for q in (a, b): T.setdefault(inv[q], []).append((o, L))
    rep = {}
    V, N, F = [m.V], [m.N], [m.F]; base = len(m.V); V2, N2 = [], []
    for q in np.unique(bd):
        k = inv[q]
        if ('k', k) in rep: rep[q] = rep[('k', k)]; continue
        o = sum(o for o, L in T[k]); no = np.linalg.norm(o)
        o = o / no if no > 1e-6 else T[k][0][0]
        sc = 1 / max(np.mean([o @ oo for oo, _ in T[k]]), 0.5)
        n = m.N[q]; p = m.V[q]; i0 = base + len(V2)
        V2 += [p, p + (o * sc * .7 - n * .3) * r, p + (o * sc - n) * r, p + o * sc * r - n * (r + depth)]
        N2 += [n, (n + o) / np.linalg.norm(n + o), o, o]
        rep[q] = i0; rep[('k', k)] = i0
    T2 = []
    for a, b in bd:
        i, j = rep[a], rep[b]
        for h in range(3): T2 += [(i + h, j + h, i + h + 1), (j + h, j + h + 1, i + h + 1)]
    T2 = np.array(T2); n = np.cross(np.vstack(V + [np.array(V2)])[T2[:, 1]] - np.vstack(V + [np.array(V2)])[T2[:, 0]], np.vstack(V + [np.array(V2)])[T2[:, 2]] - np.vstack(V + [np.array(V2)])[T2[:, 0]])
    nn = np.vstack(N + [np.array(N2)])[T2].sum(1); bad = (n * nn).sum(1) < 0; T2[bad] = T2[bad][:, ::-1]
    VV, NN = np.vstack(V + [np.array(V2)]), np.vstack(N + [np.array(N2)]); w = np.arange(len(T2)) % 6 >= 4
    out = tidy(M(VV, NN, np.vstack(F + [T2[~w]]))); out.wall = tidy(M(VV, NN, T2[w])); return out

def seg_dist(q, poly, closed):
    a = np.asarray(poly, float); b = np.roll(a, -1, 0) if closed else a[1:]; a = a if closed else a[:-1]
    d = b - a; L = (d ** 2).sum(1)
    out = np.full(len(q), 1e9)
    for i in range(len(a)):
        t = np.clip(((q - a[i]) @ d[i]) / max(L[i], 1e-9), 0, 1)
        out = np.minimum(out, np.linalg.norm(q - a[i] - t[:, None] * d[i], axis=1))
    return out

def sdf(poly):
    """Signed distance to a polygon in (z, y), + inside, as a function of vertices."""
    poly = np.asarray(poly, float)
    def f(V, ix=(2, 1)):
        q = V[:, ix]; inside = np.zeros(len(q), bool)
        for (x0, y0), (x1, y1) in zip(poly, np.roll(poly, -1, 0)):
            c = ((y0 > q[:, 1]) != (y1 > q[:, 1]))
            with np.errstate(all='ignore'): inside ^= c & (q[:, 0] < (x1 - x0) * (q[:, 1] - y0) / (y1 - y0) + x0)
        return np.where(inside, 1, -1) * seg_dist(q, poly, True)
    return f
def inside(m, poly, gap=0.0, ix=(2, 1)):
    f = sdf(poly); return clip(m, lambda V: f(V, ix) - gap)
def outside(m, poly, gap=0.0, ix=(2, 1)):
    f = sdf(poly); return clip(m, lambda V: -f(V, ix) - gap)

def along(m, pts, w, ix=(2, 1)):
    """The strip of m within w/2 of an open line."""
    p = np.asarray(pts, float)
    def sd(V):
        q = V[:, ix]; best = np.full(len(q), 1e9); out = np.zeros(len(q))
        for i in range(len(p) - 1):
            d = p[i + 1] - p[i]; L = np.linalg.norm(d); d = d / L; r = q - p[i]; t = r @ d
            t = np.clip(t, -1e9 if i == 0 else 0, 1e9 if i == len(p) - 2 else L)
            g = r - t[:, None] * d; dist = np.linalg.norm(g, axis=1); sg = np.sign(d[0] * r[:, 1] - d[1] * r[:, 0])
            k = dist < best; best[k] = dist[k]; out[k] = (dist * sg)[k]
        return out
    return clip(clip(m, lambda V: sd(V) + w / 2), lambda V: w / 2 - sd(V))

def convex(m, poly, ix=(2, 1)):
    """m cut by a convex polygon's own edges: (inside, outside), both exact."""
    p = np.asarray(poly, float); a = np.roll(p, -1, 0)
    if ((a[:, 0] - p[:, 0]) * (a[:, 1] + p[:, 1])).sum() > 0: p = p[::-1]; a = np.roll(p, -1, 0)
    rest, outs = m, []
    for q, e in zip(p, a):
        d = e - q; n = np.array([-d[1], d[0]]) / np.linalg.norm(d)
        f = lambda V, q=q, n=n: (V[:, ix] - q) @ n
        outs.append(clip(rest, lambda V: -f(V))); rest = clip(rest, f)
        if not len(rest.F): break
    return rest, join(*outs)

# ------------------------------------------------------------------ the lines

def line(knots, s=0.0, pchip=False):
    """A line (x, y as functions of z) through knots [(z, x, y)], smoothed within about s mm."""
    k = np.array(sorted(knots), float)
    if pchip: fx, fy = PchipInterpolator(k[:, 0], k[:, 1]), PchipInterpolator(k[:, 0], k[:, 2])
    else:
        w = np.ones(len(k)) / max(s, 1e-3); w[[0, -1]] *= 6
        fx, fy = (UnivariateSpline(k[:, 0], k[:, c], w=w, k=3, s=len(k) if s else 0, ext=0) for c in (1, 2))
    return lambda z: np.stack([fx(z), fy(z)], -1)
zxy = lambda a: [(p[2], p[0], p[1]) for p in a]
rail = line(zxy(LN['rail']), 2.0)                     # ws_wrap to the fin's end
crease_r = line(zxy(LN['crease']), 2.5)
belt = {p[2]: p for p in LN['belt']}
ridge = line([(2297, 621, 470), (2150, 675, 556), (2012, 735, 619), (1850, 800, 694), (1700, 850, 751), (1550, 873, 788), (1384, 891, 806),
              (1267, 894, 807), (1000, 894, 801), (759, 882, 790), (500, 866, 795), (200, 845, 825), (-100, 816, 856), (-374, 778, 889),
              (-640, 741, 920), (-904, 692, 952), (-1068, 688, 957), (-1300, 700, 944), (-1600, 686, 919), (-1839, 660, 897), (-2128, 620, 880)], 2.0)
gbot = line([(1384, 832, 805), (1267, 830, 808), (1000, 835, 801), (745, 834, 793), (560, 833, 790), (200, 824, 826), (-100, 805, 857), (-238, 789, 872),
             (-374, 772, 890), (-640, 734, 923), (-904, 682, 959), (-1068, 553, 1046)], pchip=True)
sgtop = {p[2]: p for p in LN['sgtop']}
gtop = line([(1384, 831, 806), (1267, 830, 809), (1000, 769, 901), (700, 699, 1004), (400, 628, 1095), (230, 598, 1125), (100, 586, 1138), (-100, 578, 1139),
             (-300, 573, 1128), (-505, 571, 1116), (-800, 560, 1082), (-1068, 553, 1047)], pchip=True)
crease_f = line([(2297, 621, 470), (2150, 714, 501), (1980, 817, 527), (1800, 928, 560), (1600, 986, 588), (1412, 999, 613), (1199, 992, 640), (1030, 973, 658)], 2.0)
def crease(z):
    z = np.asarray(z, float); w = np.clip((1199 - z) / 169, 0, 1)[..., None]; w = w * w * (3 - 2 * w)
    return crease_f(np.maximum(z, 1030)) * (1 - w) + crease_r(np.minimum(z, 1199)) * w
wide = line([(2297, 641, 375), (2150, 735, 395), (1980, 834, 400), (1800, 948, 420), (1700, 976, 450), (1550, 994, 500), (1412, 1001, 530), (1200, 991, 500), (1011, 975, 480),
             (800, 958, 470), (500, 948, 500), (200, 950, 530), (-196, 950, 560), (-600, 951, 600), (-800, 964, 625), (-1022, 983, 645), (-1300, 1000, 670),
             (-1500, 1004, 690), (-1660, 1003, 690), (-1760, 994, 690), (-1830, 972, 725), (-1921, 921, 755), (-2020, 884, 785), (-2128, 848, 805)], 1.5)
low = line([(2242, 664, 271), (2100, 757, 270), (1950, 856, 270), (1794, 955, 270), (1600, 972, 264), (1412, 973, 261), (1200, 966, 259), (1011, 948, 259), (776, 914, 260), (500, 908, 267),
            (200, 911, 281), (-196, 917, 302), (-400, 913, 320), (-600, 917, 348), (-800, 935, 381), (-1022, 962, 419), (-1412, 992, 500), (-1738, 994, 577), (-1921, 929, 657), (-2115, 852, 743)], 1.5)
NC, WC, WW = PT['nose_corner'] * 1.0, PT['ws_corner'], PT['ws_wrap']
NC = np.array([621., 470., 2297.])
NOSE_Z, TAIL_Z = 2383.0, -2189.0                         # the nose and tail at the centre (top photo)
A_END = np.array([385.0, 876.0, -2128 - 61 * (1 - (385 / 840) ** 2)])                # the fin crest's end on the tail's edge
def inner(z):
    """Line A."""
    z = np.atleast_1d(np.asarray(z, float)); out = np.zeros((len(z), 2))
    for i, q in enumerate(z):
        if q >= WC[2]: t = (NC[2] - q) / (NC[2] - WC[2]); out[i] = NC[:2] + t * (WC[:2] - NC[:2])
        elif q >= WW[2]: t = (WC[2] - q) / (WC[2] - WW[2]); out[i] = WC[:2] + t * (WW[:2] - WC[:2])
        elif q >= -1839: out[i] = rail(q)
        else: t = (-1839 - q) / (2128 - 1839); out[i] = rail(-1839) + t * (A_END[:2] - rail(-1839))
    return out

def fillet(a, b, c, ra, rc, n=5):
    """The corner at b rounded: n points of a quadratic from b + ra toward a to b + rc toward c."""
    p, q = b + (a - b) * ra, b + (c - b) * rc
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * p + 2 * t * (1 - t) * b + t ** 2 * q

ease = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
def section(z):
    """The left side's section at z: columns from A to E, in (x, y)."""
    A, B, C, D, E = inner(z)[0], ridge(z), crease(z), wide(z), low(min(z, 2242))
    k = ease((-1780 - z) / 170)                       # behind the wheel the side flattens to the tail's corner
    D = D * (1 - k) + ((C + E) / 2 + np.array([4., 0])) * k
    if z >= WW[2]:
        Gt, Gb = A + .34 * (B - A), A + .72 * (B - A); bulge = 0.0
        if z > 2290: B = C = A + 1e-3
    elif z >= -1068:
        Gt, Gb = gtop(z), gbot(z); bulge = 9.0 * ease((1267 - z) / 500) * ease((z + 1068) / 400)
    else:
        w = ease((-1068 - z) / 150)
        Gt = A + (.38 - .08 * w) * (B - A); Gb = A + (.60 * w + .38 * (1 - w)) * (B - A); bulge = 0.0
        w0 = np.exp((z + 1068) / 60)                      # carries the window's point over smoothly
        tip = np.array([553., 1046.5]); Gt = Gt * (1 - w0) + (tip + (A - inner(-1068.)[0])) * w0; Gb = Gb * (1 - w0) + (tip + (A - inner(-1068.)[0])) * w0
    # how round each corner is: the belt crisp along the cabin, a soft hollow behind it; the crease soft over the front wheel
    rB = .05 + .40 * ease((-560 - z) / 500)
    if z > 1384: rB = .06
    rC = .03 + .40 * ease((z - 1250) / 250) * ease((2290 - z) / 250)
    t = lambda n, e=True: np.linspace(0, 1, n, endpoint=e)[:, None]
    cols = [A + (Gt - A) * t(4, False)]
    g = t(13, False); d = Gb - Gt; nrm = np.array([-d[1], d[0]]); nrm = nrm / max(np.linalg.norm(nrm), 1e-9)
    if nrm[0] < 0: nrm = -nrm
    cols.append(Gt + d * g + nrm * bulge * 4 * g * (1 - g))
    fb = fillet(Gb, B, C, min(rB * 1.6, .9), rB, 7); fc = fillet(B, C, D, rC, min(rC, .35), 7)
    cols.append(Gb + (fb[0] - Gb) * t(4, False)); cols.append(fb[:-1])
    u = t(11, False); d = fc[0] - fb[-1]; nb = np.array([-d[1], d[0]]); L = np.linalg.norm(nb); nb = nb / max(L, 1e-9)
    if nb @ np.array([.5, 1]) < 0: nb = -nb
    cr = min(5.0, L * .03) if z > -700 else 0.0
    cr += 44.0 * math.exp(-((z - 1540) / 265) ** 2)
    cols.append(fb[-1] + d * u + nb * cr * 4 * u * (1 - u)); cols.append(fc[:-1])
    # below the crease: a smooth curve through the widest point to the lower edge
    q0, q2 = fc[-1], E; yy = np.linspace(0, 1, 22)
    k = (q0[1] - D[1]) / max(q0[1] - q2[1], 1e-6); k = float(np.clip(k, .15, .85))
    ctrl = (D - (1 - k) ** 2 * q0 - k ** 2 * q2) / (2 * k * (1 - k))
    cols.append((1 - yy[:, None]) ** 2 * q0 + 2 * (yy * (1 - yy))[:, None] * ctrl + (yy ** 2)[:, None] * q2)
    return np.vstack(cols)

def side_surface(step=18.0):
    z = np.unique(np.r_[np.linspace(2297, -2128, int((2297 + 2128) / step)), [WC[2], WW[2], 1267, -904, -1068, -1839, 2290.]])[::-1]
    S = np.array([section(q) for q in z]); n = S.shape[1]
    P = np.zeros((len(z), n, 3)); P[..., :2] = S; P[..., 2] = z[:, None]
    # nose: the lower edge lies behind the corner (the white leg leans); tail: the edge curves forward to its corner
    vC = np.zeros(n); i0 = n - 22; vC[i0:] = np.linspace(0, 1, 22)
    P[..., 2] -= 55.0 * np.clip((z[:, None] - 1900) / 397, 0, 1) ** 2 * vC
    aw = np.clip(1 - (P[..., 0] / 840) ** 2, 0, 1); aw[:, i0:] = 0
    P[..., 2] -= 61.0 * np.clip((-1839 - z[:, None]) / 289, 0, 1) * aw
    P[..., 2] += 13.0 * np.clip((-1839 - z[:, None]) / 289, 0, 1) * vC
    return grid(P, (1, .6, 0))

def coons(bottom, top, left, right):
    """A patch between four edges (arrays of points): bottom, top across; left, right up."""
    n, m = len(left), len(bottom)
    u = np.linspace(0, 1, m)[None, :, None]; v = np.linspace(0, 1, n)[:, None, None]
    B, T, L, R = bottom[None], top[None], left[:, None], right[:, None]
    return (1 - v) * B + v * T + (1 - u) * L + u * R - ((1 - u) * (1 - v) * bottom[0] + u * (1 - v) * bottom[-1] + (1 - u) * v * top[0] + u * v * top[-1])

def curve(pts, n, smooth=True):
    """n points along a curve through pts, evenly by length."""
    p = np.array(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    t = np.linspace(0, s[-1], n)
    if smooth and len(p) > 2: return PchipInterpolator(s, p)(t)
    return np.stack([np.interp(t, s, p[:, c]) for c in range(3)], 1)

# the centre line (z, y): hood, windshield, roof, rear glass (spec.md, "Glass")
YC = PchipInterpolator(*np.array(sorted([(1653, 757), (1300, 885), (950, 1003), (600, 1107), (311, 1166), (100, 1181), (-100, 1185), (-300, 1182), (-531, 1172), (-850, 1140), (-1171, 1094),
                                         (-1500, 1021), (-1844, 942)])).T)
ROOF_Z = 311.0; REAR_Z = -533.0; GLASS_END = -1844.0
def rail3(z): q = rail(z); return np.array([q[0], q[1], z])
WS_TOP = rail3(372.0)
def ws_top_edge(n): return curve([(0, float(YC(ROOF_Z)), ROOF_Z), (170, float(YC(ROOF_Z)) - 3, ROOF_Z + 2), WS_TOP], n, False)
def nose_edge(n):
    x = np.linspace(0, NC[0], n); return np.c_[x, np.full(n, NC[1]), NOSE_Z - (NOSE_Z - NC[2]) * (x / NC[0]) ** 2]

def hood():
    n, m = 30, 24
    b = nose_edge(m); x = np.linspace(0, WC[0], m); t = np.c_[x, WC[1] + 3 * (1 - (x / WC[0]) ** 2), WC[2] + 30 * (1 - (x / WC[0]) ** 2)]
    P = coons(b, t, curve([b[0], t[0]], n), curve([NC, WC], n))
    v = np.linspace(0, 1, n)[:, None]; P[..., 1] += 9 * 4 * v * (1 - v) * .5        # a slight crown along
    return grid(P, (0, 1, 0))
def windshield():
    n, m = 40, 40
    x = np.linspace(0, WC[0], 30); front = np.c_[x, WC[1] + 3 * (1 - (x / WC[0]) ** 2), WC[2] + 30 * (1 - (x / WC[0]) ** 2)]
    bot = curve(list(front) + list(curve([WC, WW], 12)[1:]), m, False)
    zc = np.linspace(1653, ROOF_Z, n); left = np.c_[np.zeros(n), YC(zc), zc]
    zr = np.linspace(WW[2], WS_TOP[2], n); right = np.array([rail3(z) for z in zr]); right[0] = WW
    return grid(coons(bot, ws_top_edge(m), left, right), (0, 1, .4))
def roof():
    n, m = 34, 34
    f = ws_top_edge(m); zr = np.linspace(WS_TOP[2], REAR_Z, n); right = np.array([rail3(z) for z in zr])
    zc = np.linspace(ROOF_Z, REAR_Z, n); left = np.c_[np.zeros(n), YC(zc), zc]
    e = right[-1]; x = np.linspace(0, e[0], m); b = np.c_[x, e[1] + (float(YC(REAR_Z)) - e[1]) * (1 - (x / e[0]) ** 2), np.full(m, REAR_Z)]
    P = coons(f, b, left, right)
    return grid(P, (0, 1, 0))
KINK, RGC = PT['rear_kink'], PT['rear_glass']
KINK = rail3(-1171.0)
def rear_edge(n):
    up = np.array([rail3(z) for z in np.linspace(REAR_Z, KINK[2], 30)]); dn = curve([KINK, RGC], 20)[1:]
    return curve(list(up) + list(dn), n, False)
def rear_glass():
    n, m = 60, 26
    R_ = rear_edge(n); zc = np.linspace(REAR_Z, GLASS_END, n); P = np.zeros((n, m, 3))
    for i in range(n):
        e = R_[i]; x = np.linspace(0, e[0], m); u = (x / e[0])
        zz = zc[i] + (e[2] - zc[i]) * u ** 2
        P[i] = np.c_[x, e[1] + (float(YC(zc[i])) - e[1]) * (1 - u ** 2), zz]
    return grid(P, (0, 1, 0))
def fin_inner():
    n, m = 24, 8
    a = np.array([rail3(z) for z in np.linspace(KINK[2], -1839, n)]); b = curve([KINK, RGC], n)
    v = np.linspace(0, 1, m)[None, :, None]
    return grid(a[:, None] * (1 - v) + b[:, None] * v, (-.3, 1, 0))
def tail_edge_z(x): return TAIL_Z + (TAIL_Z * 0 + 61.0) * (np.abs(x) / 840.0) ** 2
def deck():
    """The stowed wing's middle, from the seam to the tail's edge: a flat valley, and a facet up to the fin's crest each side."""
    n, m = 14, 26
    f0, f1 = RGC, np.array([340.0, 874.0, float(tail_edge_z(340))]); c0, c1 = rail3(-1839.0), np.array([A_END[0], A_END[1], A_END[2]])
    P = np.zeros((n, m, 3))
    for i, t in enumerate(np.linspace(0, 1, n)):
        F, K = f0 + t * (f1 - f0), c0 + t * (c1 - c0); mid = np.array([0, 942 + t * (872 - 942), GLASS_END + t * (TAIL_Z - GLASS_END)])
        x = np.linspace(0, F[0], 18); a = np.c_[x, mid[1] + (F[1] - mid[1]) * (x / F[0]) ** 2, mid[2] + (F[2] - mid[2]) * (x / F[0]) ** 2]
        b = F + np.linspace(0, 1, 9)[1:, None] * (K - F); P[i] = np.vstack([a, b])
    return grid(P, (0, 1, 0))

# ------------------------------------------------------------------ shut lines, in (z, y) on the side

# front shut line: rocker, crease, belt, then the A-pillar line up to the roof rail (s1, s2: the side photo, through its camera)
DOOR_F = [(765, 180), (776, 260), (867, 677), (862, 684), (753, 790), (743, 795), (560, 958), (400, 1072), (330, 1112), (372, 1127), (372, 1300)]
DOOR_R = [(-515, 1300), (-533, 1160), (-505, 1116), (-374, 890), (-358, 845), (-346, 808), (-196, 303), (-180, 180)]
DOOR = DOOR_F + DOOR_R
WSEAM = [(-1790, 1100), (-1839, 946), (-1848, 915), (-1822, 890), (-1817, 879), (-1921, 657), (-1950, 600)]   # the wing's seam down to the reflector
TAIL_PANEL = WSEAM + [(-2600, 600), (-2600, 1100)]
SIDE_GLASS = [(1267, 808.5)] + [(z, float(np.interp(z, [400, 700, 1267], [gtop(400)[1], 1004, 808.5]) if z > 400 else gtop(z)[1]) + 3 * min(1, (1267 - z) / 100) * min(1, (z + 1068) / 60)) for z in np.linspace(1240, -1050, 70)] + [(-1068, 1046.5)] + [(z, float(gbot(z)[1])) for z in np.linspace(-1066, -904, 6)] + \
    [(z, float(gbot(z)[1])) for z in np.linspace(-880, 1250, 60)]
_low = [(z, y - 60) for z, y in SIDE_GLASS[-66:]]
SG2 = [(1290, 750)] + SIDE_GLASS[:-66] + [(-1074, 1047)] + _low
_sg = sdf(SG2)
def glass_f(V):
    """+ inside the side glass: its polygon from the side, and its lower edge by width (the belt's crown rises past it)."""
    lim = gbot(np.clip(V[:, 2], -1066, 1267))[:, 0] - V[:, 0]
    return np.minimum(_sg(V), lim)
def band(pts, w):
    """A strip of width w along a (z, y) line, as a polygon."""
    p = np.array(pts, float); d = np.gradient(p, axis=0); n = np.c_[-d[:, 1], d[:, 0]]; n /= np.linalg.norm(n, axis=1, keepdims=True)
    return np.vstack([p + n * w / 2, (p - n * w / 2)[::-1]])
QLIGHT = [(646, 775), (560, 845), (400, 968), (250, 1070), (170, 1140)]            # the front quarter light's divider
BAR = [(-232, 860), (-300, 970), (-372, 1080), (-400, 1135)]                        # the door glass's rear bar
GAP = 1.9                                                                           # half a shut gap, plus the edge radius each side

def arch_f(V):
    z, y, r = ARCH['f']; f = np.hypot(V[:, 2] - z, V[:, 1] - y) - r
    return np.where(V[:, 0] > 400, f, 1.0)
def arch_r(V):
    z, y, r = ARCH['r']; f = np.hypot(V[:, 2] - z, V[:, 1] - y) - r
    return np.where(V[:, 0] > 400, f, 1.0)
HL = (PT['hl_in'], PT['hl_out'])

def build():
    out = {}
    S = side_surface()
    S = clip(clip(S, arch_f), arch_r)
    # the side glass, cut out of the side: 3 mm black seal round it
    glass = clip(S, lambda V: glass_f(V) - 3.5)
    skin = clip(S, lambda V: -glass_f(V))
    tailp = inside(skin, TAIL_PANEL, GAP + 1.6); skin = outside(skin, TAIL_PANEL, GAP + 1.6)
    door = inside(skin, DOOR, GAP + 1.6); skin = outside(skin, DOOR, GAP + 1.6)
    # the headlight: the facet's lower point, ahead of the line from the hood seam to its outer corner
    h0, h1 = HL; dz = np.array([h1[0] - h0[0], h1[2] - h0[2]]); nz = np.array([-dz[1], dz[0]]); nz /= np.linalg.norm(nz)
    if nz[1] < 0: nz = -nz
    ahead = lambda V: (V[:, [0, 2]] - h0[[0, 2]]) @ nz
    rg = lambda V: np.where(V[:, 2] > 1500, ridge(np.clip(V[:, 2], 1400, 2297))[:, 0] - V[:, 0], -1.0)
    lens = clip(clip(skin, lambda V: ahead(V) - 1.2), lambda V: rg(V) - 2.0)
    skin = join(clip(skin, lambda V: -ahead(V) - 1.2), clip(clip(skin, lambda V: ahead(V) + 1.2), lambda V: -rg(V) + .8))
    # the black trim and amber marker under the crease, ahead of the door
    TRIM = [(1215, 637), (860, 680), (868, 676), (860, 629), (1075, 611), (1199, 641)]
    TRIM = [(1120, 647), (869, 676), (858, 630), (1072, 612)]; MARK = [(1106, 644), (1010, 654), (1030, 617), (1070, 613)]
    trim, skin = convex(skin, TRIM)
    mark, trim = convex(trim, MARK)
    # the red reflector along the lower rear edge
    gd = inside(glass, DOOR, 4.0); gb = outside(glass, DOOR, 2.0)
    H = hood(); seam = lambda V: V[:, 2] - np.interp(np.abs(V[:, 0]), [0, 254, 521], [1859, 1853, 1816])
    edge = lambda V: NC[0] + (NC[2] - V[:, 2]) / (NC[2] - WC[2]) * (WC[0] - NC[0]) - np.abs(V[:, 0])      # inside the hood's side seams
    Hf = lambda V: np.where(V[:, 2] < NC[2], edge(V), 1e3)
    H = clip(H, lambda V: Hf(V) - 2.6)
    out['frunk'] = (rim(both(clip(H, lambda V: seam(V) - 2))), 'paint')
    out['cowl'] = (rim(both(clip(H, lambda V: -seam(V) - 2.4))), 'paint')
    out['body_l'] = (rim(skin), 'paint'); out['body_r'] = (out['body_l'][0].mirror(), 'paint')
    out['door_l'] = (rim(door, depth=9), 'paint'); out['door_r'] = (out['door_l'][0].mirror(), 'paint')
    fi = fin_inner()
    out['fins'] = (rim(both(fi)), 'paint')
    D = deck()
    out['wing'] = (rim(both(join(clip(D, lambda V: -V[:, 2] - 1842 - 2)))), 'paint')
    out['wing_side'] = (rim(both(tailp)), 'paint')
    # the lamp: a lit strip along the lens's rear edge, in a black bezel; the rest of the lens is body colour
    lamp = clip(lens, lambda V: 33 - ahead(V)); lens = clip(lens, lambda V: ahead(V) - 33)
    glow = clip(clip(clip(clip(lamp, lambda V: ahead(V) - 5), lambda V: 30 - ahead(V)), lambda V: rg(V) - 8), lambda V: V[:, 0] - h0[0] - 4)
    out['lens'] = (rim(both(lens.offset(-.3)), 1.0, 6), 'lens')
    out['lamp_bezel'] = (both(lamp.offset(-3.0)), 'black'); out['headlamp'] = (both(glow.offset(-1.0)), 'headlamp')
    out['side_trim'] = (both(trim.offset(-1.5)), 'black'); out['markers'] = (both(mark.offset(-1.0)), 'amber')
    W = windshield(); ws = both(W)
    out['glass_ws'] = (rim(ws, 1.2, 6), 'glass')
    Rf = roof(); spine = lambda V: np.abs(V[:, 0]) - np.interp(V[:, 2], [-531, 311], [96, 169])
    out['glass_spine'] = (rim(both(clip(Rf, lambda V: -spine(V) - 2)), 1.2, 6), 'glass')
    pan = clip(Rf, lambda V: spine(V) - 2)
    out['glass_roof_l'] = (rim(clip(clip(pan, lambda V: V[:, 2] - REAR_Z - 3), lambda V: np.interp(V[:, 0], [169, WS_TOP[0]], [ROOF_Z + 1, WS_TOP[2]]) - V[:, 2] - 4.5), 1.0, 3), 'glass')
    out['glass_roof_r'] = (out['glass_roof_l'][0].mirror(), 'glass')
    out['glass_rear'] = (rim(both(clip(rear_glass(), lambda V: -V[:, 2] + REAR_Z - 2)), 1.2, 6), 'glass')
    # the side glass is one smooth sheet: its normals from a cubic through it, so what it mirrors has clean edges
    q = np.vstack([gd.V, gb.V]); T = lambda V: ((V[:, 2] - 100) / 1200, (V[:, 1] - 930) / 150)
    mono = [(i, j) for i in range(5) for j in range(4) if i + j <= 4]
    u, v = T(q); co = np.linalg.lstsq(np.stack([u ** i * v ** j for i, j in mono], 1), q[:, 0], rcond=None)[0]
    for m in (gd, gb):
        u, v = T(m.V); fu = sum(c * i * u ** max(i - 1, 0) * v ** j for c, (i, j) in zip(co, mono)) / 1200; fv = sum(c * j * u ** i * v ** max(j - 1, 0) for c, (i, j) in zip(co, mono)) / 150
        n = np.stack([np.ones(len(u)), -fv, -fu], 1); m.N[:] = n / np.linalg.norm(n, axis=1, keepdims=True)
    out['glass_side'] = (rim(both(gb.offset(-1.0)), 1.0, 5), 'glass')
    out['glass_door_l'] = (rim(gd.offset(-1.0), 1.0, 2.5), 'glass'); out['glass_door_r'] = (out['glass_door_l'][0].mirror(), 'glass')
    # black: the seal round the side glass and the two dividers on the door's glass
    ring = clip(clip(S, glass_f), lambda V: 5.0 - glass_f(V)).offset(-1.2)
    out['seal_l'] = (inside(ring, DOOR, 1.0), 'black'); out['seal_r'] = (out['seal_l'][0].mirror(), 'black')
    out['seal_body'] = (both(outside(ring, DOOR, 1.0)), 'black')
    div = join(along(gd, QLIGHT, 12), along(gd, BAR, 26)).offset(.4)
    out['divider_l'] = (div, 'black'); out['divider_r'] = (div.mirror(), 'black')
    for k in list(out):
        if out[k][0].wall is not None: out[k + '_gap'] = (out[k][0].wall, 'paint' if k.startswith('wing') else 'black')
    return out

if __name__ == '__main__':
    parts = build()
    d = {}
    for k, (m, mat) in parts.items():
        d[k + '|V'], d[k + '|N'], d[k + '|F'], d[k + '|M'] = m.V.astype('f4'), m.N.astype('f4'), m.F.astype('i4'), np.array(mat)
        print(f'  {k:14s} {len(m.F):6d} tris')
    (HERE / 'parts').mkdir(exist_ok=True)
    np.savez_compressed(HERE / 'parts/skin.npz', **d)
    print('skin:', sum(len(m.F) for m, _ in parts.values()), 'triangles')

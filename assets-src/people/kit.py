"""Small things worn or held, made as real geometry (thick enough not to shimmer in a headset):
sandals (Masada and Cave of Letters type: a layered leather sole, a thong between the first and second toe, a strap
over the instep and one round the heel), the cord girdle, the mantle's corner tassels (tzitzit), a palm branch, a
bowl for bailing. All in Rocketbox units (the figure's own scale); returned as (verts, faces, uv-swatch, groups)."""
import math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


class Part:
    """A small mesh: verts (n, 3), faces (list of tuples), swatch name, per-vertex bone weights {bone: array}."""

    def __init__(self, swatch):
        self.v, self.f, self.swatch, self.w = [], [], swatch, {}

    def add(self, V, F, weights=None):
        n = len(self.v)
        self.v += [tuple(p) for p in V]
        self.f += [tuple(i + n for i in f) for f in F]
        if weights:
            for b, w in weights.items():
                arr = self.w.setdefault(b, [0.0] * n)
                arr += list(w) if hasattr(w, '__len__') else [w] * len(V)
        for b in self.w:
            if len(self.w[b]) < len(self.v):
                self.w[b] += [0.0] * (len(self.v) - len(self.w[b]))
        return self


def tube(path, radius, sides=6, close=False, taper=None):
    """A tube along points (m, 3); radius scalar or per point. Returns V, F."""
    P = np.asarray(path, float)
    m = len(P)
    r = np.broadcast_to(np.asarray(radius, float), (m,))
    V, F = [], []
    prev = None
    for i in range(m):
        t = P[min(i + 1, m - 1)] - P[max(i - 1, 0)]
        t /= np.linalg.norm(t) + 1e-12
        if prev is None:
            a = np.array([0, 0, 1.0]) if abs(t[2]) < 0.9 else np.array([1.0, 0, 0])
            n1 = np.cross(t, a)
            n1 /= np.linalg.norm(n1)
        else:
            n1 = prev - t * np.dot(prev, t)
            n1 /= np.linalg.norm(n1) + 1e-12
        prev = n1
        n2 = np.cross(t, n1)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            V.append(P[i] + r[i] * (math.cos(a) * n1 + math.sin(a) * n2))
    rings = m if not close else m + 1
    for i in range(rings - 1):
        i0, i1 = i % m, (i + 1) % m
        for k in range(sides):
            F.append((i0 * sides + k, i0 * sides + (k + 1) % sides, i1 * sides + (k + 1) % sides, i1 * sides + k))
    if not close:
        F.append(tuple(range(sides))[::-1])
        F.append(tuple((m - 1) * sides + k for k in range(sides)))
    return np.array(V), F


def ribbon(path, normals, width):
    """A flat band (two sides by the material) along path, lying on the surface with the given normals."""
    P, N = np.asarray(path, float), np.asarray(normals, float)
    V, F = [], []
    for i in range(len(P)):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        s = np.cross(N[i], t)
        s /= np.linalg.norm(s) + 1e-12
        V += [P[i] - s * width / 2, P[i] + s * width / 2]
    for i in range(len(P) - 1):
        F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    return np.array(V), F


def on_surface(tree, pts, lift):
    out, nrm = [], []
    for p in pts:
        loc, n, _, _ = tree.find_nearest(Vector(p))
        out.append(np.array(loc[:]) + np.array(n[:]) * lift)
        nrm.append(np.array(n[:]))
    return np.array(out), np.array(nrm)


def sandals(foot_pts, bones, pre='Bip01 '):
    """foot_pts: {'L': (n,3) rest positions of that foot's vertices}; bones: {'L Foot': head, 'L Toe0': head, ...}.
    Returns a Part (leather) weighted to Foot and Toe0."""
    part = Part('leather')
    for s in ('L', 'R'):
        F_ = np.asarray(foot_pts[s])
        foot, toe = np.asarray(bones[f'{s} Foot']), np.asarray(bones[f'{s} Toe0'])
        side = 1 if s == 'L' else -1
        sole = F_[F_[:, 2] < 0.022]
        # Outline: per slice along the foot, the inner and outer edge, 5 mm out.
        ys = np.linspace(sole[:, 1].min() - 0.004, sole[:, 1].max() + 0.004, 14)
        inner, outer = [], []
        for y in ys:
            c = sole[np.abs(sole[:, 1] - y) < 0.012]
            if len(c) < 2:
                c = sole[np.argsort(np.abs(sole[:, 1] - y))[:4]]
            inner.append((c[:, 0].min() - 0.005, y))
            outer.append((c[:, 0].max() + 0.005, y))
        ring = inner + outer[::-1]
        n = len(ring)
        top, bot = 0.004, -0.009
        V = [(x, y, top) for x, y in ring] + [(x, y, bot) for x, y in ring]
        Fc = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        m = len(ys)
        for i in range(m - 1):
            Fc.append((i, i + 1, n - 2 - i, n - 1 - i))
            Fc.append((n + n - 1 - i, n + n - 2 - i, n + i + 1, n + i))
        V = np.array(V)
        wt = np.clip((V[:, 1] - (toe[1] + 0.02)) / -0.03, 0, 1)
        part.add(V, Fc, {f'{pre}{s} Foot': 1 - wt, f'{pre}{s} Toe0': wt})
        # Straps, on the foot surface: from between the first two toes to the instep strap; instep; heel.
        top_pts = F_[F_[:, 2] > 0.01]
        xin, xout = sole[:, 0].min(), sole[:, 0].max()
        medial = xin if s == 'L' else xout
        lateral = xout if s == 'L' else xin
        ytoe = sole[:, 1].min() + 0.045
        yinst = foot[1] - 0.075
        yheel = sole[:, 1].max() - 0.012
        gap = (medial + (lateral - medial) * 0.22, ytoe)

        def lift_to_skin(pts, lift=0.0035):
            out, nrm = [], []
            for p in pts:
                d = np.linalg.norm(F_ - p, axis=1)
                q = F_[np.argmin(d)]
                nrm_ = p - np.array([F_[:, 0].mean(), q[1], 0.02])
                nrm_ /= np.linalg.norm(nrm_) + 1e-9
                out.append(q + nrm_ * lift)
                nrm.append(nrm_)
            return np.array(out), np.array(nrm)

        def arc(y, z0, xa, xb, k=9, zmax=None):
            c = top_pts[np.abs(top_pts[:, 1] - y) < 0.01]
            zt = c[:, 2].max() if len(c) else 0.05
            pts = []
            for i in range(k):
                f = i / (k - 1)
                x = xa + (xb - xa) * f
                z = z0 + (zt + 0.004 - z0) * math.sin(math.pi * f) ** 0.6
                pts.append((x, y, z))
            return np.array(pts)

        inst = arc(yinst, 0.004, medial, lateral)
        P, N = lift_to_skin(inst)
        P[[0, -1], 2] = 0.004
        V, Fr = ribbon(P, N, 0.014)
        part.add(V, Fr, {f'{pre}{s} Foot': 1.0})
        mid = P[len(P) // 2]
        th = np.array([(gap[0], gap[1], 0.004), (gap[0] + (mid[0] - gap[0]) * 0.35, gap[1] + (mid[1] - gap[1]) * 0.35, 0.02),
                       (gap[0] + (mid[0] - gap[0]) * 0.7, gap[1] + (mid[1] - gap[1]) * 0.7, 0.035), tuple(mid)])
        P2, N2 = lift_to_skin(th)
        P2[0, 2] = 0.004
        V, Fr = ribbon(P2, N2, 0.010)
        wt = np.clip((P2[:, 1] - (toe[1] + 0.02)) / -0.03, 0, 1)
        part.add(V, Fr, {f'{pre}{s} Foot': 1 - wt, f'{pre}{s} Toe0': wt})
        # Heel strap: from the sides at the instep strap's ends, round the back of the heel 4 cm up.
        hz = 0.045
        heel = []
        for i in range(11):
            a = math.pi * i / 10
            heel.append((F_[:, 0].mean() + math.cos(a) * (lateral - medial) / 2 * -side * -1, yinst + (yheel - yinst) * math.sin(a), 0.006 + (hz - 0.006) * math.sin(a) ** 0.5))
        P3, N3 = lift_to_skin(np.array(heel))
        P3[[0, -1], 2] = 0.006
        V, Fr = ribbon(P3, N3, 0.012)
        part.add(V, Fr, {f'{pre}{s} Foot': 1.0})
    return part


def girdle(belt_pts, centre, radius=0.0065):
    """A cord round the waist through the tunic's belt row (posed, world), tied at the front with two hanging ends."""
    P = np.asarray(belt_pts, float)
    c = np.asarray(centre, float)
    ang = np.arctan2(P[:, 1] - c[1], P[:, 0] - c[0])
    P = P[np.argsort(ang)]
    # Even out and push out by the cord radius.
    d = P[:, :2] - c[:2]
    r = np.linalg.norm(d, axis=1, keepdims=True)
    P[:, :2] = c[:2] + d / r * (r + radius * 1.3)
    k = max(len(P) // 36, 1)
    P = P[::k]
    V, F = tube(P, radius, 6, close=True)
    part = Part('cord')
    part.add(V, F)
    front = P[np.argmin(P[:, 1])]
    for dx, ln in ((-0.012, 0.16), (0.014, 0.12)):
        path = [front + np.array([dx, -0.004, -0.01 * i * ln / 0.04]) for i in range(5)]
        V, F = tube(path, radius * 0.85, 5)
        part.add(V, F)
    knot = tube([front + np.array([-0.012, -0.004, 0.004]), front + np.array([0.012, -0.004, 0.004])], radius * 1.6, 6)
    part.add(*knot)
    return part


def tassels(corners, down, length=0.075, r0=0.0055, r1=0.0035):
    """Tzitzit: a bundle of folded white wool cords hanging from each corner, with a knot at the top."""
    part = Part('tassel')
    for p, d in zip(corners, down):
        p, d = np.asarray(p, float), np.asarray(d, float)
        d = d / (np.linalg.norm(d) + 1e-9)
        path = [p + d * length * f for f in np.linspace(0, 1, 4)]
        r = np.linspace(r0, r1, 4)
        V, F = tube(path, r, 6)
        part.add(V, F)
        kn = [p + d * 0.004, p + d * 0.016]
        V, F = tube(kn, r0 * 1.5, 6)
        part.add(V, F)
    return part


def palm(base, direction, side, length=1.1):
    """A cut date-palm frond: the stalk and two rows of long leaflets, thick enough to read in a headset."""
    part = Part('palm')
    b, d = np.asarray(base, float), np.asarray(direction, float)
    d /= np.linalg.norm(d)
    sd = np.asarray(side, float)
    sd = sd - d * np.dot(sd, d)
    sd /= np.linalg.norm(sd)
    up = np.cross(d, sd)
    path = [b - d * 0.12 + d * length * 1.12 * f + up * (-0.08) * f ** 2 for f in np.linspace(0, 1, 8)]
    V, F = tube(path, np.linspace(0.012, 0.004, 8), 5)
    part.add(V, F)
    for f in np.linspace(0.28, 0.96, 16):
        p = b - d * 0.12 + d * length * 1.12 * f + up * (-0.08) * f ** 2
        ln = 0.42 * (1 - 0.6 * (f - 0.28) / 0.68)
        for sg in (-1, 1):
            out = (sd * sg * 0.75 + d * 0.62 - up * 0.25)
            out /= np.linalg.norm(out)
            q = [p + out * ln * t - up * 0.06 * t * t for t in np.linspace(0, 1, 4)]
            nrm = [np.cross(out, d) / (np.linalg.norm(np.cross(out, d)) + 1e-9)] * 4
            V, F = ribbon(q, nrm, 0.024)
            part.add(V, F)
    return part


def bowl(centre, up, radius=0.085, depth=0.055):
    """A small wooden bowl (for bailing), open end along `up`."""
    part = Part('wood')
    c, u = np.asarray(centre, float), np.asarray(up, float)
    u /= np.linalg.norm(u)
    a = np.array([1.0, 0, 0]) if abs(u[0]) < 0.9 else np.array([0, 1.0, 0])
    e1 = np.cross(u, a)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(u, e1)
    rings = [(radius, 0.0), (radius * 0.93, -depth * 0.55), (radius * 0.62, -depth * 0.92), (0.001, -depth)]
    inner = [(r * 0.86, h + 0.006) for r, h in rings[:-1]] + [(0.001, -depth + 0.008)]
    S = 12
    V, F = [], []
    for ring in (rings, inner):
        for r, h in ring:
            for k in range(S):
                t = 2 * math.pi * k / S
                V.append(c + u * h + r * (math.cos(t) * e1 + math.sin(t) * e2))
    n = len(rings)
    for base_, flip in ((0, False), (n * S, True)):
        for i in range(n - 1):
            for k in range(S):
                q = (base_ + i * S + k, base_ + i * S + (k + 1) % S, base_ + (i + 1) * S + (k + 1) % S, base_ + (i + 1) * S + k)
                F.append(q[::-1] if flip else q)
    for k in range(S):
        F.append((k, n * S + k, n * S + (k + 1) % S, (k + 1) % S))
    part.add(np.array(V), F)
    return part

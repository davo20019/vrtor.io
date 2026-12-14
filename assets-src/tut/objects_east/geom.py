"""Mesh kit for objects_east: pure numpy, metres. A Mesh holds per-material (V, F, UV) lists."""
import math

import numpy as np


class Mesh:
    def __init__(self):
        self.parts = {}

    def add(self, mat, V, F, UV):
        V = np.asarray(V, float)
        F = np.asarray(F, int).reshape(-1, 3)
        UV = np.asarray(UV, float).reshape(-1, 2)
        assert len(UV) == len(V)
        self.parts.setdefault(mat, []).append((V, F, UV))
        return self

    def extend(self, other, M=None):
        for mat, lst in other.parts.items():
            for V, F, UV in lst:
                self.add(mat, V if M is None else apply(M, V), F, UV)
        return self

    def transformed(self, M):
        return Mesh().extend(self, M)

    def arrays(self):
        out = {}
        for mat, lst in self.parts.items():
            Vs, Fs, UVs, base = [], [], [], 0
            for V, F, UV in lst:
                Vs.append(V)
                Fs.append(F + base)
                UVs.append(UV)
                base += len(V)
            out[mat] = (np.concatenate(Vs), np.concatenate(Fs), np.concatenate(UVs))
        return out

    def verts(self):
        return np.concatenate([V for lst in self.parts.values() for V, _, _ in lst])

    def tris(self):
        return sum(len(F) for lst in self.parts.values() for _, F, _ in lst)


# ------------------------------------------------------------------------------------------ transforms
def apply(M, V):
    V = np.asarray(V, float)
    return V @ M[:3, :3].T + M[:3, 3]


def T(x=0.0, y=0.0, z=0.0):
    M = np.eye(4)
    M[:3, 3] = (x, y, z)
    return M


def Rz(deg):
    a = math.radians(deg)
    M = np.eye(4)
    M[:2, :2] = [[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]
    return M


def Rx(deg):
    a = math.radians(deg)
    M = np.eye(4)
    M[1:3, 1:3] = [[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]
    return M


def Ry(deg):
    a = math.radians(deg)
    M = np.eye(4)
    M[0, 0], M[0, 2], M[2, 0], M[2, 2] = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)
    return M


def S(sx, sy=None, sz=None):
    M = np.eye(4)
    M[0, 0], M[1, 1], M[2, 2] = sx, sx if sy is None else sy, sx if sz is None else sz
    return M


def chain(*Ms):
    out = np.eye(4)
    for M in Ms:
        out = out @ M
    return out


def frame_to(z_axis, origin, x_hint=(1, 0, 0)):
    """Matrix taking local +z to z_axis (and local x near x_hint), local origin to origin."""
    z = np.asarray(z_axis, float)
    z /= np.linalg.norm(z)
    x = np.asarray(x_hint, float) - z * np.dot(x_hint, z)
    if np.linalg.norm(x) < 1e-6:
        x = np.cross(z, [0, 1, 0])
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    M = np.eye(4)
    M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = x, y, z, origin
    return M


# ------------------------------------------------------------------------------------------ primitives
def grid_faces(nr, nc, wrap=False):
    """Faces of an nr x nc vertex grid (row-major); wrap is handled by duplicating the seam column instead."""
    F = []
    for i in range(nr - 1):
        for j in range(nc - 1):
            a, b, c, d = i * nc + j, i * nc + j + 1, (i + 1) * nc + j + 1, (i + 1) * nc + j
            F += [(a, b, c), (a, c, d)]
    return np.array(F, int)


def lathe(profile, seg=32, uv_scale=2.0, rmod=None, cap_bottom=False, cap_top=False, arc=(0.0, 2 * math.pi)):
    """Surface of revolution about +z. profile: [(r, z)] from bottom to top, outward side first for solids.
    UV: u along the circumference and v along the profile, both in metres times uv_scale."""
    P = np.asarray(profile, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1])))])
    rmax = max(P[:, 0].max(), 1e-3)
    th = np.linspace(arc[0], arc[1], seg + 1)
    V, UV = [], []
    for (r, z), si in zip(P, s):
        for t in th:
            rr = r * (rmod(t, z) if rmod else 1.0)
            V.append((rr * math.cos(t), rr * math.sin(t), z))
            UV.append((t * rmax * uv_scale, si * uv_scale))
    V = np.array(V)
    F = grid_faces(len(P), seg + 1)
    # drop triangles collapsed at r = 0
    keep = [i for i, f in enumerate(F) if np.linalg.norm(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])) > 1e-12]
    F = F[keep]
    V, F, UV = list(V), list(F), list(UV)
    for cap, idx in ((cap_bottom, 0), (cap_top, len(P) - 1)):
        if cap and P[idx, 0] > 0:
            c = len(V)
            V.append((0, 0, P[idx, 1]))
            UV.append((0, 0))
            ring = idx * (seg + 1)
            for j in range(seg):
                a, b = ring + j, ring + j + 1
                F.append((c, b, a) if idx == 0 else (c, a, b))
    return np.array(V), np.array(F, int), np.array(UV)


def loft(sections, seg=24, uv_scale=2.0, cap_bottom=True, cap_top=True, power=2.0):
    """Lofted superellipse sections along z: [(z, a, b, cx, cy)] (half-widths a in x, b in y). power 2 = ellipse."""
    V, UV = [], []
    th = np.linspace(0, 2 * math.pi, seg + 1)
    s = 0.0
    prev = None
    for z, a, b, cx, cy in sections:
        if prev is not None:
            s += math.hypot(z - prev[0], max(a, b) - max(prev[1], prev[2]))
        prev = (z, a, b)
        for t in th:
            c, sn = math.cos(t), math.sin(t)
            e = 2.0 / power
            x = a * math.copysign(abs(c) ** e, c)
            y = b * math.copysign(abs(sn) ** e, sn)
            V.append((cx + x, cy + y, z))
            UV.append((t * max(a, b) * uv_scale, s * uv_scale))
    V = np.array(V)
    F = list(grid_faces(len(sections), seg + 1))
    V, UV = list(V), list(UV)
    for cap, idx in ((cap_bottom, 0), (cap_top, len(sections) - 1)):
        if cap:
            z, a, b, cx, cy = sections[idx]
            c = len(V)
            V.append((cx, cy, z))
            UV.append((0, 0))
            ring = idx * (seg + 1)
            for j in range(seg):
                p, q = ring + j, ring + j + 1
                F.append((c, q, p) if idx == 0 else (c, p, q))
    return np.array(V), np.array(F, int), np.array(UV)


def tube(path, radius, seg=8, uv_scale=2.0, caps=True, up=(0, 0, 1)):
    """Swept tube along a 3D polyline; radius scalar or per point, or (rx, ry) pairs for an elliptic section."""
    P = np.asarray(path, float)
    n = len(P)
    R = np.asarray(radius, float)
    if R.ndim == 0:
        R = np.full((n, 2), float(R))
    elif R.ndim == 1:
        R = np.stack([R, R], 1)
    tang = np.gradient(P, axis=0)
    tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    V, UV = [], []
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    u0 = np.asarray(up, float)
    for i in range(n):
        t = tang[i]
        nrm = u0 - t * np.dot(u0, t)
        if np.linalg.norm(nrm) < 1e-6:
            nrm = np.cross(t, [1, 0, 0])
        nrm /= np.linalg.norm(nrm)
        bi = np.cross(t, nrm)
        for j in range(seg + 1):
            a = 2 * math.pi * j / seg
            V.append(P[i] + R[i, 0] * math.cos(a) * bi + R[i, 1] * math.sin(a) * nrm)
            UV.append((a * R[i].max() * uv_scale, s[i] * uv_scale))
    V, UV = list(V), list(UV)
    F = list(grid_faces(n, seg + 1))
    if caps:
        for idx, flip in ((0, True), (n - 1, False)):
            c = len(V)
            V.append(P[idx])
            UV.append((0, 0))
            ring = idx * (seg + 1)
            for j in range(seg):
                p, q = ring + j, ring + j + 1
                F.append((c, q, p) if not flip else (c, p, q))
    return np.array(V), np.array(F, int), np.array(UV)


def box(x0, x1, y0, y1, z0, z1, uv=None, uv_scale=2.0):
    """Axis-aligned box, 6 quads with their own vertices (hard edges). uv: dict face -> callable(V) -> UV,
    faces '+x' '-x' '+y' '-y' '+z' '-z'; the default projects in metres times uv_scale."""
    faces = {
        '+x': [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
        '-x': [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
        '+y': [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
        '-y': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
        '+z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
        '-z': [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)],
    }
    V, F, UV = [], [], []
    for k, q in faces.items():
        q = np.array(q, float)
        b = len(V)
        V += list(q)
        F += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
        if uv and k in uv:
            UV += list(uv[k](q))
        else:
            ax = {'x': 0, 'y': 1, 'z': 2}[k[1]]
            o = [i for i in range(3) if i != ax]
            UV += list(q[:, o] * uv_scale)
    return np.array(V), np.array(F, int), np.array(UV)


def rbox(sx, sy, sz, r, seg=2, uv_scale=2.0):
    """Box centred on the origin in x, y, from z 0 to sz, with all edges rounded by r (seg steps per quarter)."""
    # build as a lofted rounded rectangle with rounded top and bottom rims
    rings = []
    k = seg
    for i in range(k + 1):                       # bottom rim
        a = -math.pi / 2 + (math.pi / 2) * i / k
        rings.append((r + r * math.sin(a), r - r * math.cos(a) * 1.0))
    for i in range(k + 1):                       # top rim
        a = (math.pi / 2) * i / k
        rings.append((sz - r + r * math.sin(a), r - r * math.cos(a)))
    # rings: (z, inset)
    V, UV = [], []
    hx, hy = sx / 2, sy / 2
    corner = []
    for q in range(4):
        for i in range(k + 1):
            a = q * math.pi / 2 + (math.pi / 2) * i / k
            corner.append((q, math.cos(a), math.sin(a)))
    centres = [(hx - r, hy - r), (-hx + r, hy - r), (-hx + r, -hy + r), (hx - r, -hy + r)]
    nc = len(corner) + 1
    for z, inset in rings:
        rr = r - inset
        for j in range(nc):
            q, c, s = corner[j % len(corner)]
            cx, cy = centres[q]
            x, y = cx + rr * c, cy + rr * s
            V.append((x, y, z))
            UV.append(((x + y) * uv_scale, z * uv_scale))
    V = np.array(V)
    F = list(grid_faces(len(rings), nc))
    V, UV = list(V), list(UV)
    for idx, flip in ((0, True), (len(rings) - 1, False)):
        c = len(V)
        V.append((0, 0, rings[idx][0]))
        UV.append((0, 0))
        ring = idx * nc
        for j in range(nc - 1):
            p, q = ring + j, ring + j + 1
            F.append((c, q, p) if flip else (c, p, q))
    V = np.array(V)
    keep = [f for f in F if np.linalg.norm(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])) > 1e-14]
    return V, np.array(keep, int), np.array(UV)


def earclip(poly):
    """Triangulate a simple polygon (n, 2), counter-clockwise or not. Returns index triples."""
    P = np.asarray(poly, float)
    n = len(P)
    area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    idx = list(range(n)) if area > 0 else list(range(n))[::-1]
    tris = []

    def inside(p, a, b, c):
        d1 = (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1])
        d2 = (p[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (p[1] - c[1])
        d3 = (p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1])
        return not ((d1 < 0 or d2 < 0 or d3 < 0) and (d1 > 0 or d2 > 0 or d3 > 0))
    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1
        m = len(idx)
        for k in range(m):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % m]
            a, b, c = P[i0], P[i1], P[i2]
            if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 1e-12:
                continue
            if any(inside(P[j], a, b, c) for j in idx if j not in (i0, i1, i2)):
                continue
            tris.append((i0, i1, i2))
            idx.pop(k)
            break
        else:
            break
    if len(idx) == 3:
        tris.append(tuple(idx))
    return tris


def extrude(poly, depth, uv_scale=2.0):
    """Prism from a 2D outline in the xz plane (x, z), depth along y centred on 0."""
    P = np.asarray(poly, float)
    n = len(P)
    tri = earclip(P)
    V, F, UV = [], [], []
    for y, flip in ((-depth / 2, True), (depth / 2, False)):
        b = len(V)
        for x, z in P:
            V.append((x, y, z))
            UV.append((x * uv_scale, z * uv_scale))
        for t in tri:
            F.append((b + t[0], b + t[2], b + t[1]) if not flip else (b + t[0], b + t[1], b + t[2]))
    # orientation check of the outline
    area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    for i in range(n):
        j = (i + 1) % n
        b = len(V)
        V += [(P[i, 0], -depth / 2, P[i, 1]), (P[j, 0], -depth / 2, P[j, 1]), (P[j, 0], depth / 2, P[j, 1]), (P[i, 0], depth / 2, P[i, 1])]
        L = math.hypot(*(P[j] - P[i]))
        UV += [(0, 0), (L * uv_scale, 0), (L * uv_scale, depth * uv_scale), (0, depth * uv_scale)]
        if area > 0:
            F += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
        else:
            F += [(b, b + 2, b + 1), (b, b + 3, b + 2)]
    return np.array(V), np.array(F, int), np.array(UV)


def leaf(base, direction, side, length, width, u, fold=0.25):
    """One leaf: a diamond with a raised midrib (4 tris); u picks its colour in the leaves strip."""
    d = np.asarray(direction, float)
    d /= np.linalg.norm(d)
    sd = np.asarray(side, float)
    sd = sd - d * np.dot(sd, d)
    sd /= np.linalg.norm(sd)
    nrm = np.cross(d, sd)
    b = np.asarray(base, float)
    tip = b + d * length
    mid = b + d * length * 0.45
    V = [b, mid + sd * width / 2 - nrm * width * fold * 0.5, tip, mid - sd * width / 2 - nrm * width * fold * 0.5, mid + nrm * width * fold * 0.3]
    F = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    UV = [(u, 0.5)] * 5
    return np.array(V), np.array(F, int), np.array(UV)

"""Mesh primitives for the west-wall objects: every primitive appends quads/tris to an Obj in room coordinates,
through the Obj's current transform (local frames are pushed with o.push / popped with o.pop).

Conventions in a local frame: x = across (width), y = along (length or depth; an object's front is +y unless noted),
z = up from the object's lowest support. Metres.
"""
import math

from mathutils import Matrix, Vector


def T(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def Rx(d):
    return Matrix.Rotation(math.radians(d), 4, 'X')


def Ry(d):
    return Matrix.Rotation(math.radians(d), 4, 'Y')


def Rz(d):
    return Matrix.Rotation(math.radians(d), 4, 'Z')


def S(x, y=None, z=None):
    y = x if y is None else y
    z = x if z is None else z
    return Matrix.Diagonal((x, y, z, 1.0))


class Obj:
    def __init__(self, name, what=''):
        self.name, self.what = name, what
        self.parts = {}
        self.T = Matrix.Identity(4)
        self.stack = []
        self.origin = None          # room point the node's origin goes to (default: placement translation)

    def push(self, M):
        self.stack.append(self.T)
        self.T = self.T @ M

    def pop(self):
        self.T = self.stack.pop()

    def add(self, mat, verts, faces):
        V, F = self.parts.setdefault(mat, ([], []))
        o = len(V)
        V += [tuple(self.T @ Vector(v)) for v in verts]
        F += [[o + i for i in f] for f in faces]

    def world(self, p):
        return self.T @ Vector(p)


def box(o, mat, c, s):
    x, y, z = c
    a, b, h = s[0] / 2, s[1] / 2, s[2] / 2
    v = [(x - a, y - b, z - h), (x + a, y - b, z - h), (x + a, y + b, z - h), (x - a, y + b, z - h),
         (x - a, y - b, z + h), (x + a, y - b, z + h), (x + a, y + b, z + h), (x - a, y + b, z + h)]
    f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    o.add(mat, v, f)


def boxz(o, mat, x0, x1, y0, y1, z0, z1):
    box(o, mat, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)))


def _frame(d):
    d = Vector(d).normalized()
    a = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
    u = d.cross(a).normalized()
    w = d.cross(u).normalized()
    return u, w


def tube(o, mat, pts, r, seg=6, cap=True, squash=1.0, up=None):
    """Tube along pts; r is a radius or r(t), t in 0..1 along the length. up fixes the section's orientation
    (squash scales the section along up x tangent)."""
    pts = [Vector(p) for p in pts]
    L = [0.0]
    for i in range(1, len(pts)):
        L.append(L[-1] + (pts[i] - pts[i - 1]).length)
    verts, faces = [], []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if up is not None:
            w = Vector(up).normalized()
            u = t.cross(w).normalized()
            w = u.cross(t).normalized()
        else:
            u, w = _frame(t)
        rr = r(L[i] / L[-1]) if callable(r) else r
        for k in range(seg):
            a = 2 * math.pi * (k + 0.5) / seg
            verts.append(p + u * (rr * math.cos(a)) + w * (rr * squash * math.sin(a)))
    n = len(pts)
    for i in range(n - 1):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            faces.append([a, b, b + seg, a + seg])
    if cap:
        faces.append(list(range(seg))[::-1])
        faces.append([(n - 1) * seg + k for k in range(seg)])
    o.add(mat, verts, faces)


def cyl(o, mat, p0, p1, r0, r1=None, seg=8, cap=True):
    r1 = r0 if r1 is None else r1
    tube(o, mat, [p0, p1], lambda t: r0 + (r1 - r0) * t, seg=seg, cap=cap)


def lathe(o, mat, prof, seg=16, c=(0, 0, 0), sx=1.0, sy=1.0):
    """Surface of revolution about the local z axis through c; prof [(r, z)] bottom to top. A profile point with
    r == 0 becomes a single pole vertex (closed bottom / top)."""
    verts, faces, rings = [], [], []
    for (r, z) in prof:
        if r <= 1e-6:
            rings.append([len(verts)])
            verts.append((c[0], c[1], c[2] + z))
        else:
            ring = []
            for k in range(seg):
                a = 2 * math.pi * k / seg
                ring.append(len(verts))
                verts.append((c[0] + r * sx * math.cos(a), c[1] + r * sy * math.sin(a), c[2] + z))
            rings.append(ring)
    for A, B in zip(rings, rings[1:]):
        if len(A) == 1 and len(B) == 1:
            continue
        if len(A) == 1:
            for k in range(seg):
                faces.append([A[0], B[k], B[(k + 1) % seg]])
        elif len(B) == 1:
            for k in range(seg):
                faces.append([A[k], B[0], A[(k + 1) % seg]])
        else:
            for k in range(seg):
                faces.append([A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]])
    if len(rings[0]) > 1:
        faces.append(rings[0][::-1])
    if len(rings[-1]) > 1:
        faces.append(rings[-1])
    o.add(mat, verts, faces)


def ell(o, mat, c, r, seg=8, rings=5):
    verts, faces = [], []
    for i in range(1, rings):
        th = math.pi * i / rings
        for k in range(seg):
            ph = 2 * math.pi * k / seg
            verts.append((c[0] + r[0] * math.sin(th) * math.cos(ph), c[1] + r[1] * math.sin(th) * math.sin(ph),
                          c[2] + r[2] * math.cos(th)))
    verts += [(c[0], c[1], c[2] + r[2]), (c[0], c[1], c[2] - r[2])]
    it, ib = len(verts) - 2, len(verts) - 1
    for i in range(rings - 2):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            faces.append([a, b, b + seg, a + seg])
    for k in range(seg):
        faces.append([it, k, (k + 1) % seg])
        oo = (rings - 2) * seg
        faces.append([ib, oo + (k + 1) % seg, oo + k])
    o.add(mat, verts, faces)


def prism(o, mat, poly, z0, z1, axis='z'):
    """Polygon [(a, b)] extruded: axis 'z' -> poly in (x, y), from z0 to z1; 'x' -> poly in (y, z) across x;
    'y' -> poly in (x, z) across y."""
    n = len(poly)
    area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    if area < 0:
        poly = poly[::-1]

    def P(a, b, t):
        if axis == 'z':
            return (a, b, t)
        if axis == 'x':
            return (t, a, b)
        return (a, t, b)
    verts = [P(a, b, z0) for a, b in poly] + [P(a, b, z1) for a, b in poly]
    flip = axis == 'y'      # (x, z) CCW faces -y
    bot, top = list(range(n))[::-1], [n + i for i in range(n)]
    faces = [top[::-1], bot[::-1]] if flip else [bot, top]
    for i in range(n):
        j = (i + 1) % n
        f = [i, j, n + j, n + i]
        faces.append(f[::-1] if flip else f)
    o.add(mat, verts, faces)


def quad(o, mat, a, b, c, d, two_sided=False):
    o.add(mat, [a, b, c, d], [[0, 1, 2, 3]] + ([[3, 2, 1, 0]] if two_sided else []))


def feline_leg(o, mat, x, y, h, r=0.022, fwd=(0, 1), drum=0.025, drum_mat=None, paw=True, seg=6):
    """A carved lion's leg standing at (x, y), top at height h, paw toward fwd (unit xy), on a small drum.
    The shank swells at the hock and narrows above the paw, as the beds' and chairs' legs do."""
    fx, fy = fwd
    dz = drum if drum else 0.0
    if drum:
        cyl(o, drum_mat or mat, (x, y, 0), (x, y, dz), r * 1.25, r * 1.15, seg=seg)
    pts = [(x - fx * r * 0.3, y - fy * r * 0.3, dz + 0.03), (x - fx * r * 0.5, y - fy * r * 0.5, dz + 0.3 * (h - dz)),
           (x, y, dz + 0.65 * (h - dz)), (x, y, h)]
    tube(o, mat, pts, lambda t: r * (0.75 + 0.35 * math.sin(math.pi * min(1, t * 1.4))), seg=seg)
    if paw:
        ell(o, mat, (x + fx * r * 0.35, y + fy * r * 0.35, dz + 0.022), (r * (1.1 + 0.5 * abs(fx)), r * (1.1 + 0.5 * abs(fy)), 0.024), seg=seg, rings=4)

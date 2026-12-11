"""A small mesh kit for the Apollo hardware, run inside Blender (for its ray casting): shapes in metres, x right, y up, z forward
(left-handed, as Babylon), each face with a colour and a surface kind. Written out as one compact binary per object, with the
light each corner is open to worked out by casting rays.

    vertex: position 3 x uint16 in the bounds, normal 3 x int8, openness uint8, colour 3 x uint8 (square root), kind uint8,
            place on its skin 2 x int16 (1/512ths of a tile), which skin uint8 (skins.py; 0: none), how thin uint8 (radius of a rod,
            quarter millimetres: the app never draws one thinner than a pixel, so it doesn't flicker)
"""
import json
import math
import random
import struct
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

# Surface kinds, read by the app's shader: how shiny, and whether it's crinkled foil.
PAINT, CLOTH, METAL, FOIL, GLASS = 40, 80, 120, 200, 255
# Skins (skins.py).
MESH, SIGN, MAPS, WEAVE, DIALS, RIVET, FLOOR = 1, 2, 3, 4, 5, 6, 7
V = Vector


def rot(ax=0, ay=0, az=0):
    """Turns in degrees: about x, then y, then z."""
    r = math.radians
    return Matrix.Rotation(r(az), 3, 'Z') @ Matrix.Rotation(r(ay), 3, 'Y') @ Matrix.Rotation(r(ax), 3, 'X')


class Mesh:
    def __init__(self):
        self.faces = []      # (points, normals, colour, kind, place on its skin, which skin, how thin, part)
        self.stack = [(Matrix.Identity(3), V((0, 0, 0)))]
        self.col, self.kind = (0.5, 0.5, 0.5), PAINT
        self.layer, self.lay, self.thin = 0, None, 0
        self.jitter = 0
        self.part = 0        # which moving part what's drawn next belongs to (rover.py)
        self.rng = random.Random(7)

    # ---- where, and what of
    def at(self, p=(0, 0, 0), r=None):
        R, T = self.stack[-1]
        r = r or Matrix.Identity(3)
        self.stack.append((R @ r, R @ V(p) + T))
        return self

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.stack.pop()

    def of(self, col, kind=PAINT):
        self.col, self.kind = col, kind
        self.layer, self.lay = 0, None
        return self

    def skinned(self, layer, lay):
        """What's drawn next wears a skin. lay(point, middle of its face) -> (u, v), in tiles. Until the next `of`."""
        self.layer, self.lay = layer, lay
        return self

    def face(self, pts, normals=None, col=None):
        R, T = self.stack[-1]
        P = [R @ V(p) + T for p in pts]
        if normals:
            N = [(R @ V(n)).normalized() for n in normals]
        else:
            n = V((0, 0, 0))
            for i in range(len(P)):
                a, b = P[i], P[(i + 1) % len(P)]
                n += V(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            if n.length < 1e-12:
                return
            N = [n.normalized()] * len(P)
        c = col or self.col
        if self.lay:
            mid = sum((V(p) for p in pts), V()) / len(pts)
            uv = [self.lay(V(p), mid) for p in pts]
        else:
            uv = [(0, 0)] * len(P)
        self.faces.append((P, N, c if isinstance(c, list) else [c] * len(P), self.kind, uv, self.layer, self.thin, self.part))

    # ---- shapes; every one winds its faces counter-clockwise seen from outside
    def hull(self, pts, col=None):
        """The tightest skin round some points, flat-faced."""
        bm = bmesh.new()
        for p in pts:
            bm.verts.new(p)
        bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.dissolve_limit(bm, angle_limit=0.01, verts=bm.verts, edges=bm.edges)
        bm.normal_update()
        c = sum((v.co for v in bm.verts), V()) / len(bm.verts)
        for f in bm.faces:
            p = [v.co.copy() for v in f.verts]
            if len(p) < 3:
                continue
            if f.normal.dot(f.calc_center_median() - c) < 0:
                p.reverse()
            self.face(p, None, col)
        bm.free()

    def skin(self, pts, shade, cell=0.62, gap=0.007, deep=0.016, seed=1):
        """As hull, but in sheets: each face is cut into panels with a groove round each, no two quite the same shade or quite flush.
        shade(normal, middle, rng) -> (colour, kind, colour of the groove)."""
        rng = random.Random(seed)
        bm = bmesh.new()
        for p in pts:
            bm.verts.new(p)
        bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.dissolve_limit(bm, angle_limit=0.06, verts=bm.verts, edges=bm.edges)
        bm.normal_update()
        mid = sum((v.co for v in bm.verts), V()) / len(bm.verts)

        def cut(poly, a, d):
            """The part of a convex outline where a.p >= d."""
            o = []
            for i in range(len(poly)):
                p, q = poly[i], poly[(i + 1) % len(poly)]
                h, k = a.dot(p) - d, a.dot(q) - d
                if h >= 0:
                    o.append(p)
                if (h > 0) != (k > 0) and abs(h - k) > 1e-9:
                    o.append(p.lerp(q, h / (h - k)))
            return o
        for f in bm.faces:
            P = [v.co.copy() for v in f.verts]
            n = f.normal.copy()
            if n.dot(f.calc_center_median() - mid) < 0:
                P.reverse()
                n = -n
            if f.calc_area() < 1e-4:
                continue
            u = V((0, 1, 0)).cross(n)
            u = u.normalized() if u.length > 0.2 else V((1, 0, 0))
            w = n.cross(u)

            def lines(a):
                t = [a.dot(p) for p in P]
                lo, hi = min(t), max(t)
                k = max(1, round((hi - lo) / (cell * rng.uniform(0.85, 1.2))))
                return [lo - 1] + [lo + (hi - lo) * (i + rng.uniform(-0.12, 0.12)) / k for i in range(1, k)] + [hi + 1]
            for a0, a1 in (lambda q: zip(q, q[1:]))(lines(u)):
                strip = cut(cut(P, u, a0), -u, -a1)
                for b0, b1 in (lambda q: zip(q, q[1:]))(lines(w)):
                    poly = cut(cut(strip, w, b0), -w, -b1)
                    # Drop doubled corners.
                    poly = [p for i, p in enumerate(poly) if (p - poly[i - 1]).length > 1e-3]
                    if len(poly) < 3:
                        continue
                    c = sum(poly, V()) / len(poly)
                    area = sum(((poly[i] - c).cross(poly[(i + 1) % len(poly)] - c)).dot(n) for i in range(len(poly))) / 2
                    if area < 1e-4:
                        continue
                    col, kind, dark = shade(n, c, rng)
                    k = 1 + rng.uniform(-0.09, 0.09)
                    col = tuple(x * k for x in col)
                    m = len(poly)
                    inner = None
                    if area > 0.008:
                        inner = []
                        for i in range(m):
                            p, q, r = poly[i - 1], poly[i], poly[(i + 1) % m]
                            e, g = (q - p).normalized(), (r - q).normalized()
                            s = e.cross(g).dot(n)
                            if s < 0.08:
                                inner.append(q + n.cross((e + g).normalized()) * gap)
                            else:
                                inner.append(q + (g - e) * min(gap / s, 0.05))
                        ok = sum(((inner[i] - c).cross(inner[(i + 1) % m] - c)).dot(n) for i in range(m)) / 2
                        if ok < area * 0.5:
                            inner = None
                    tip = (n + u * rng.uniform(-0.045, 0.045) + w * rng.uniform(-0.045, 0.045)).normalized()
                    self.of(col, kind)
                    if inner is None:
                        self.face(poly, [tip] * m)
                        continue
                    self.face(inner, [tip] * m)
                    self.of(dark, PAINT)
                    for i in range(m):
                        j = (i + 1) % m
                        self.face([poly[i] - n * deep, poly[j] - n * deep, inner[j], inner[i]])
        bm.free()

    def box(self, c, s, r=None, bevel=0, col=None):
        with self.at(c, r):
            x, y, z = (k / 2 for k in s)
            if bevel:
                b = bevel
                pts = [(sx * (x - (b if k != 0 else 0)), sy * (y - (b if k != 1 else 0)), sz * (z - (b if k != 2 else 0))) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1) for k in range(3)]
                self.hull(pts, col)
            else:
                self.hull([(sx * x, sy * y, sz * z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)], col)

    def frame(self, a, b):
        a, b = V(a), V(b)
        w = (b - a).normalized()
        u = w.cross(V((0, 1, 0)) if abs(w.y) < 0.95 else V((1, 0, 0))).normalized()
        return a, b, u, w.cross(u)

    def cyl(self, a, b, r0, r1=None, n=12, caps=True, inside=False, col=None):
        r1 = r0 if r1 is None else r1
        a, b, u, v = self.frame(a, b)
        L = (b - a).length
        slope = (r0 - r1) / L if L else 0
        w = (b - a).normalized()
        ring = [u * math.cos(t) + v * math.sin(t) for t in (2 * math.pi * k / n for k in range(n + 1))]
        self.thin = max(r0, r1) if max(r0, r1) < 0.03 else 0
        for k in range(n):
            d, e = ring[k], ring[k + 1]
            p = [a + d * r0, a + e * r0, b + e * r1, b + d * r1]
            nn = [(d + w * slope), (e + w * slope), (e + w * slope), (d + w * slope)]
            if r1 < 1e-5:
                p, nn = p[:3], nn[:3]
            elif r0 < 1e-5:
                p, nn = [p[0], p[2], p[3]], [nn[0], nn[2], nn[3]]
            self.face(p, nn, col)
            if inside:
                self.face(p[::-1], [-m for m in nn[::-1]], col)
        self.thin = 0
        if caps:
            if r0 > 1e-5:
                self.face([a + d * r0 for d in ring[:-1]][::-1], None, col)
            if r1 > 1e-5:
                self.face([b + d * r1 for d in ring[:-1]], None, col)

    def tube(self, pts, r, n=8, col=None):
        for p, q in zip(pts, pts[1:]):
            self.cyl(p, q, r, n=n, col=col)

    def lathe(self, prof, a=(0, 0, 0), axis=(0, 1, 0), n=24, two=False, col=None, colf=None):
        """A profile [(radius, along)] turned round an axis."""
        o, _, u, v = self.frame(a, V(a) + V(axis))
        w = V(axis).normalized()
        dirs = [u * math.cos(t) + v * math.sin(t) for t in (2 * math.pi * k / n for k in range(n + 1))]
        for i, ((r0, h0), (r1, h1)) in enumerate(zip(prof, prof[1:])):
            dr, dh = r1 - r0, h1 - h0
            q = math.hypot(dr, dh) or 1
            for k in range(n):
                d, e = dirs[k], dirs[k + 1]
                nd, ne = d * (dh / q) - w * (dr / q), e * (dh / q) - w * (dr / q)
                p = [o + d * r0 + w * h0, o + e * r0 + w * h0, o + e * r1 + w * h1, o + d * r1 + w * h1]
                nn = [nd, ne, ne, nd]
                if r1 < 1e-5:
                    p, nn = p[:3], nn[:3]
                elif r0 < 1e-5:
                    p, nn = [p[0], p[2], p[3]], [nn[0], nn[2], nn[3]]
                c = colf(i, k) if colf else col
                self.face(p, nn, c)
                if two:
                    self.face(p[::-1], [-m for m in nn[::-1]], c)

    def sphere(self, c, r, n=14, s=(1, 1, 1), col=None):
        with self.at(c, Matrix.Diagonal(s)):
            m = n // 2
            self.lathe([(r * math.sin(math.pi * i / m), -r * math.cos(math.pi * i / m)) for i in range(m + 1)], n=n, col=col)

    def ring(self, c, axis, R, r, n=24, m=8, col=None):
        o, _, u, v = self.frame(c, V(c) + V(axis))
        w = V(axis).normalized()

        def pt(i, j):
            t, s = 2 * math.pi * i / n, 2 * math.pi * j / m
            d = u * math.cos(t) + v * math.sin(t)
            q = d * math.cos(s) + w * math.sin(s)
            return o + d * R + q * r, q
        for i in range(n):
            for j in range(m):
                P = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
                self.face([p for p, _ in P], [q for _, q in P], col)

    def sheet(self, P, col=None, two=False, out=None):
        """A skin over a grid of points P[i][j], smoothly shaded. `out`: which way it faces, if not worked out from the grid."""
        n, m = len(P), len(P[0])
        P = [[V(p) for p in r] for r in P]
        N = [[V() for _ in r] for r in P]
        for i in range(n):
            for j in range(m):
                a = P[min(i + 1, n - 1)][j] - P[max(i - 1, 0)][j]
                b = P[i][min(j + 1, m - 1)] - P[i][max(j - 1, 0)]
                N[i][j] = a.cross(b).normalized()
        flip = out is not None and sum(N[i][j].dot(V(out)) for i in range(n) for j in range(m)) < 0
        for i in range(n - 1):
            for j in range(m - 1):
                c = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                p, q = [P[a][b] for a, b in c], [N[a][b] * (-1 if flip else 1) for a, b in c]
                if flip:
                    p.reverse()
                    q.reverse()
                self.face(p, q, col)
                if two:
                    self.face(p[::-1], [-x for x in q[::-1]], col)

    def prism(self, poly, h0, h1, col=None, caps=True):
        """An outline [(x, z)], counter-clockwise seen from above with z up the page, stood up from h0 to h1."""
        n = len(poly)
        for i in range(n):
            (ax, az), (bx, bz) = poly[i], poly[(i + 1) % n]
            self.face([(ax, h0, az), (ax, h1, az), (bx, h1, bz), (bx, h0, bz)][::-1], None, col)
        if caps:
            self.face([(x, h1, z) for x, z in poly][::-1], None, col)
            self.face([(x, h0, z) for x, z in poly], None, col)

    def plate(self, pts, t, col=None):
        """A flat sheet with a thickness, from its outline."""
        P = [V(p) for p in pts]
        n = (P[1] - P[0]).cross(P[2] - P[0]).normalized() * t / 2
        self.hull([p + n for p in P] + [p - n for p in P], col)

    # ---- written out
    def tris(self):
        out = []
        for P, N, c, k, uv, lay, thin, part in self.faces:
            for i in range(1, len(P) - 1):
                out.append(((P[0], P[i], P[i + 1]), (N[0], N[i], N[i + 1]), (c[0], c[i], c[i + 1]), k, (uv[0], uv[i], uv[i + 1]), lay, thin, part))
        return out

    def save(self, path, rays=40, reach=2.5, ground=True, split=None, alone=(), extra=None):
        """`alone`: parts whose light isn't kept off by the rest (they turn). `extra`: more for the head of the file.
        With moving parts, the corners go part by part, and the head says how many each has."""
        tris = sorted(self.tris(), key=lambda t: t[-1])
        # Outward: the winding is trusted to agree with the normals.
        fixed = []
        for P, N, c, k, uv, lay, thin, part in tris:
            g = (P[1] - P[0]).cross(P[2] - P[0])
            if g.length < 1e-10:
                continue
            if g.dot(N[0] + N[1] + N[2]) < 0:
                P, N, c, uv = (P[0], P[2], P[1]), (N[0], N[2], N[1]), (c[0], c[2], c[1]), (uv[0], uv[2], uv[1])
            fixed.append((P, N, c, k, uv, lay, thin, part))
        vs, idx, seen = [], [], {}
        for P, N, c, k, uv, lay, thin, part in fixed:
            for p, n, q, w in zip(P, N, c, uv):
                key = (round(p.x, 5), round(p.y, 5), round(p.z, 5), round(n.x, 2), round(n.y, 2), round(n.z, 2), q, k, round(w[0], 3), round(w[1], 3), lay, thin, part)
                if key not in seen:
                    seen[key] = len(vs)
                    vs.append((p, n, q, k, w, lay, thin, part))
                idx.append(seen[key])
        pts = [p for t in fixed for p in t[0]]
        tree = lambda pts: BVHTree.FromPolygons(pts, [(i, i + 1, i + 2) for i in range(0, len(pts), 3)])
        whole = tree(pts)
        single = {k: tree([p for t in fixed if t[-1] == k for p in t[0]]) for k in alone}
        dirs = []
        ga = math.pi * (3 - math.sqrt(5))
        for i in range(rays * 2):
            y = 1 - 2 * (i + 0.5) / (rays * 2)
            s = math.sqrt(1 - y * y)
            dirs.append(V((math.cos(ga * i) * s, y, math.sin(ga * i) * s)))
        lo = V((min(p.x for p, *_ in vs), min(p.y for p, *_ in vs), min(p.z for p, *_ in vs)))
        hi = V((max(p.x for p, *_ in vs), max(p.y for p, *_ in vs), max(p.z for p, *_ in vs)))
        size = hi - lo
        body = bytearray()
        for p, n, c, k, w2, lay, thin, part in vs:
            bvh = single.get(part, whole)
            hit = w = 0
            for d in dirs:
                q = d.dot(n)
                if q <= 0.02:
                    continue
                w += q
                loc, _, _, dist = bvh.ray_cast(p + n * 0.004 + d * 0.002, d, reach)
                if loc is not None:
                    hit += q * (1 - dist / reach)
            ao = max(0, 1 - hit / w) if w else 1
            body += struct.pack('<3H', *[round((getattr(p, a) - getattr(lo, a)) / max(1e-6, getattr(size, a)) * 65535) for a in 'xyz'])
            body += struct.pack('<3bB', *[round(max(-1, min(1, getattr(n, a))) * 127) for a in 'xyz'], round(ao * 255))
            body += struct.pack('<4B', *[round(math.sqrt(max(0, min(1, x))) * 255) for x in c], k)
            body += struct.pack('<2h2B', *[round(max(-63.9, min(63.9, x)) * 512) for x in w2], lay, min(255, math.ceil(thin * 4000)))
        big = len(vs) > 65535
        head = {'v': len(vs), 'i': len(idx), 'lo': [round(x, 5) for x in lo], 'size': [round(x, 5) for x in size], 'big': big, 'each': 20, **(extra or {})}
        last = max(v[-1] for v in vs)
        if last:
            head['parts'] = [sum(v[-1] == k for v in vs) for k in range(last + 1)]
        head = json.dumps(head).encode()
        head += b' ' * (-(len(head) + 4) % 4)
        # Babylon's front faces wind clockwise seen from outside, in left-handed axes: the kit's order, reversed.
        order = [j for i in range(0, len(idx), 3) for j in (idx[i], idx[i + 2], idx[i + 1])]
        with open(path, 'wb') as f:
            f.write(struct.pack('<I', len(head)) + head + body)
            f.write(b'\0' * (-len(body) % 4))
            f.write(struct.pack(f'<{len(order)}{"I" if big else "H"}', *order))
        print(path.split('/')[-1], len(vs), 'corners', len(idx) // 3, 'triangles', 'size', [round(x, 2) for x in size])

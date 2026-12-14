"""Solid sculpted hair for 1820s heads: no alpha cards.

A hair shell is a grid laid over the scalp: rays from the skull centre find the scalp in every
direction (the first hit from inside is always the scalp, never a modern hair flap outside it), and
the shell stands off it by a thickness that depends on the style. The grid's u runs round the head
(0 = front, as the figures' rings), v from the crown to the hairline, so the strand texture of the
'hair' swatch runs crown to edge. The edge row is tucked back into the scalp, so the hair has a
visible thickness and a closed rim from every side.

Styles (men): crop (Titus / Brutus, brushed forward on brow and temples), swept (side parting,
brushed back), long (over the ears to the collar), bald (fringe of hair round the back and sides),
queue (brushed back and tied at the nape, often powdered), wig (old tie-wig: side rolls and queue),
bushy (Beethoven 1824: thick, wiry, swept up and back, over the ears).
Women: dressed (centre parting, drawn up to a knot on the crown, curls at the temples).
"""
import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import pieces as P


def head_tree(mesh, kinds):
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    kill = [f for f in bm.faces if f.material_index >= len(kinds) or kinds[f.material_index] != 'head']
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    t = BVHTree.FromBMesh(bm)
    bm.free()
    return t


class Skull:
    """Skull centre and size from the head mesh and the eye bones (rest pose, Blender frame)."""
    def __init__(self, mesh, kinds, L):
        co = []
        for p in mesh.data.polygons:
            if kinds[p.material_index] == 'head':
                for v in p.vertices:
                    co.append(mesh.data.vertices[v].co[:])
        co = np.array(co)
        self.ez = float((L['eyeL'].z + L['eyeR'].z) / 2)
        self.ey = float((L['eyeL'].y + L['eyeR'].y) / 2)
        up = co[co[:, 2] > self.ez]
        self.ztop = float(co[:, 2].max())
        self.yback = float(up[:, 1].max())
        self.yfront = float(up[:, 1].min())
        self.hw = float(np.abs(up[:, 0]).max())
        self.hh = self.ztop - self.ez                     # crown above the eyes, about 0.11 m
        self.C = Vector((0.0, (self.ey + self.yback) / 2 + 0.004, self.ez + 0.012))
        self.tree = head_tree(mesh, kinds)

    def dir(self, phi, theta):
        return Vector((math.sin(theta) * math.sin(phi), -math.sin(theta) * math.cos(phi), math.cos(theta)))

    def hit(self, d):
        loc, n, i, dist = self.tree.ray_cast(self.C, d, 1.0)
        if loc is None:
            # fall back to an ellipsoid of the skull's size
            r = 1.0 / math.sqrt((d.x / (self.hw + 0.005)) ** 2 + (d.y / 0.105) ** 2 + (d.z / (self.hh + 0.0)) ** 2)
            return self.C + d * r, d.copy(), r
        return loc, n, dist

    def theta_for_z(self, phi, z):
        lo, hi = 0.0, math.radians(165)
        for _ in range(22):
            mid = (lo + hi) / 2
            p, _, _ = self.hit(self.dir(phi, mid))
            if p.z > z:
                lo = mid
            else:
                hi = mid
        return (lo + hi) / 2


def _pl(keys, x):
    """Piecewise-linear lookup in a list of (x, y), x ascending."""
    if x <= keys[0][0]:
        return keys[0][1]
    for (a, ya), (b, yb) in zip(keys, keys[1:]):
        if a <= x <= b:
            f = (x - a) / (b - a)
            f = f * f * (3 - 2 * f)
            return ya + (yb - ya) * f
    return keys[-1][1]


# hairline height (fraction of crown height above the eyes) against |phi| in degrees
HAIRLINE = {
    'crop':   [(0, 0.42), (28, 0.40), (50, 0.26), (70, 0.12), (88, 0.02), (105, -0.12), (135, -0.5), (180, -0.66)],
    'swept':  [(0, 0.56), (30, 0.5), (52, 0.32), (72, 0.14), (90, 0.03), (108, -0.12), (140, -0.52), (180, -0.66)],
    'long':   [(0, 0.5), (30, 0.44), (52, 0.24), (66, 0.0), (80, -0.38), (100, -0.52), (140, -0.72), (180, -0.8)],
    'bald':   [(0, 0.2), (40, 0.2), (60, 0.12), (88, 0.02), (105, -0.12), (135, -0.5), (180, -0.66)],
    'queue':  [(0, 0.58), (30, 0.52), (52, 0.34), (72, 0.14), (90, 0.02), (108, -0.14), (140, -0.5), (180, -0.6)],
    'wig':    [(0, 0.6), (30, 0.55), (55, 0.36), (75, 0.14), (90, 0.0), (110, -0.2), (140, -0.5), (180, -0.6)],
    'bushy':  [(0, 0.7), (22, 0.64), (42, 0.46), (60, 0.16), (76, -0.3), (100, -0.6), (140, -0.8), (180, -0.86)],
    'dressed': [(0, 0.5), (25, 0.46), (45, 0.3), (65, 0.12), (82, -0.06), (100, -0.2), (140, -0.5), (180, -0.56)],
    'boy':    [(0, 0.44), (28, 0.42), (50, 0.28), (70, 0.12), (88, 0.0), (105, -0.16), (135, -0.5), (180, -0.66)],
}
# thickness in metres: crown, and at the edge front / side / back
THICK = {
    'crop': (0.013, 0.011, 0.012, 0.006), 'swept': (0.017, 0.01, 0.008, 0.006), 'long': (0.022, 0.012, 0.016, 0.018),
    'bald': (0.006, 0.004, 0.009, 0.007), 'queue': (0.012, 0.008, 0.008, 0.008), 'wig': (0.02, 0.012, 0.016, 0.012),
    'bushy': (0.034, 0.012, 0.036, 0.026), 'dressed': (0.009, 0.006, 0.009, 0.006), 'boy': (0.014, 0.012, 0.008, 0.006),
}


BALD_IN = [(0, 1.0), (68, 1.0), (92, 0.62), (125, 0.42), (180, 0.34)]


def shell(fig, sk, style, seed=0, nu=28, nv=9, thick_scale=1.0, lumps=None, name='hair'):
    """The hair shell (one mesh object, swatch 'hair'), weighted to the head."""
    rng = random.Random(seed)
    if style == 'bushy':
        nu, nv = max(nu, 44), max(nv, 12)
    keys = [(a, sk.ez + f * sk.hh) for a, f in HAIRLINE[style]]
    t_top, t_f, t_s, t_b = [x * thick_scale for x in THICK[style]]
    if lumps is None:
        lumps = {'crop': 0.0045, 'swept': 0.003, 'long': 0.004, 'bald': 0.0015, 'queue': 0.002, 'wig': 0.003,
                 'bushy': 0.022, 'dressed': 0.001, 'boy': 0.004}[style]
    curly = style in ('crop', 'boy', 'bushy', 'long')
    nb = 42 if curly else 14
    blobs = [(rng.uniform(-math.pi, math.pi), rng.uniform(0.1, 1.0), rng.uniform(0.12, 0.22) if curly else rng.uniform(0.25, 0.5),
              rng.uniform(-0.4, 1) if curly else rng.uniform(-1, 1)) for _ in range(nb)]
    ridge_n = rng.choice((11, 13, 15)); ridge_ph = rng.uniform(0, 6.3)
    part = {'swept': rng.choice((-1, 1)) * math.radians(38), 'dressed': 0.0}.get(style)
    bald = style == 'bald'
    phis = [-math.pi + 2 * math.pi * j / nu for j in range(nu)]
    ss = list(np.linspace(0.0, 1.0, nv))
    cols = []
    for j, ph in enumerate(phis):
        a = abs(math.degrees(ph))
        zh = _pl(keys, a)
        # irregular edge: locks over the brow and temples, an uneven nape
        lockw = {'crop': 0.016, 'boy': 0.014, 'bushy': 0.03, 'long': 0.012}.get(style, 0.006)
        frontw = math.exp(-(a / 70) ** 2) if style in ('crop', 'boy') else 0.6
        zh -= lockw * frontw * (0.5 + 0.5 * math.sin(j * 2.3 + seed)) * (0.6 + 0.4 * rng.random())
        th_hl = sk.theta_for_z(ph, zh)
        t_in = _pl(BALD_IN, a) if bald else 0.0
        col = []
        ts = [t_in + (1 - t_in) * s for s in ss]
        rows_t = ([('tuck_in', t_in)] if bald else []) + [('in', t) for t in ts] + [('tuck', 1.03)]
        for kind, t in rows_t:
            th = th_hl * max(t, 0.05 if not bald else 0.0)
            d = sk.dir(ph, th)
            p, n, dist = sk.hit(d)
            tt = min(t, 1.0)
            edge = _pl([(0, t_f), (70, t_s), (110, t_s), (180, t_b)], a)
            T = t_top * (1 - tt ** 2.5) + edge * tt ** 2.5
            if style == 'bushy':
                # Decker 1824: off the high forehead the hair thins to nothing; over the ears and at the nape it
                # stays a thick, uneven mass that ends in loose ends
                keep = 0.08 if a < 30 else (0.08 + 0.5 * min(1.0, (a - 30) / 40))
                T *= 1.0 - (1 - keep) * max(0.0, (tt - 0.7) / 0.3) ** 1.6
            else:
                T *= 1.0 - 0.75 * max(0.0, (tt - 0.82) / 0.18) ** 2   # thins to the hairline
            g = 0.0
            for (bp, bt, br, bs) in blobs:
                dph = (ph - bp + math.pi) % (2 * math.pi) - math.pi
                g += bs * math.exp(-((dph / br) ** 2 + ((tt - bt) / (0.14 if curly else 0.3)) ** 2))
            T += lumps * g * (1 - 0.6 * tt ** 4) + 0.0011 * math.sin(ridge_n * ph + ridge_ph) * (0.3 + tt)
            if part is not None:
                dp = (ph - part + math.pi) % (2 * math.pi) - math.pi
                T -= (T - 0.0012) * math.exp(-(dp / 0.07) ** 2) * (1 - tt) ** 0.5 * (tt < 0.85)
            if bald:
                T *= min(1.0, (tt - t_in) / 0.12 + 0.2) if tt > t_in else 0.0
            off = Vector((0, 0, 0))
            if style in ('crop', 'boy') and a < 80:
                # brushed forward onto the brow and temples (a la Titus)
                w = (1 - a / 80) ** 0.6 * tt ** 4
                off += Vector((0, -0.006, -0.004)) * w
            if style == 'bushy':
                # swept up off the brow and back over the crown
                up = math.exp(-((a - 10) / 45) ** 2) * math.sin(math.pi * min(tt * 1.1, 1.0))
                off += Vector((0, 0.016, 0.014)) * up
                side = math.exp(-((a - 95) / 35) ** 2) * tt ** 1.5
                off += Vector((math.copysign(0.01, math.sin(ph)), 0.004, -0.004)) * side
            if style == 'long':
                side = math.exp(-((a - 95) / 40) ** 2) * tt ** 2
                off += Vector((math.copysign(0.005, math.sin(ph)), 0.0, 0.0)) * side
            if kind in ('tuck', 'tuck_in'):
                q = sk.C + d * (dist - 0.003)
            else:
                q = sk.C + d * (dist + max(T, 0.0012)) + off
            col.append(q)
        cols.append(col)
    nr = len(cols[0])
    grid = [[cols[j][i] for j in range(nu)] for i in range(nr)]
    o = P.grid_surface(name, grid, closed_u=True, swatch='hair', flip=False)
    if not bald:
        top = sk.hit(sk.dir(0, 0))
        cap_c = sk.C + sk.dir(0, 0) * (top[2] + t_top)
        bm = bmesh.new(); bm.from_mesh(o.data)
        uvl = bm.loops.layers.uv.active
        bm.verts.ensure_lookup_table()
        ring = [bm.verts[j] for j in range(nu)]
        cv = bm.verts.new(cap_c)
        for j in range(nu):
            f = bm.faces.new((cv, ring[(j + 1) % nu], ring[j]))
            for l in f.loops:
                l[uvl].uv = (j / nu if l.vert is not cv else (j + 0.5) / nu, 0.0)
            f.smooth = True
        bm.to_mesh(o.data); bm.free()
    else:
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4)
        bm.to_mesh(o.data); bm.free()
    _outward(o, sk.C)
    P.weights_fn(o, lambda co: {'Bip01 Head': 1.0})
    return o


def _outward(o, c):
    """Make every face's normal point away from the skull centre."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for f in bm.faces:
        if f.normal.dot(f.calc_center_median() - c) < 0:
            f.normal_flip()
    bm.to_mesh(o.data); bm.free()


def surface_point(sk, phi, z, extra=0.0):
    th = sk.theta_for_z(phi, z)
    d = sk.dir(phi, th)
    p, n, dist = sk.hit(d)
    return sk.C + d * (dist + extra), d


def twist_tube(name, pts, radius, segs=5, twist=3.0, swatch='hair', taper=0.5):
    """A corkscrew lock: a tube whose centre winds round the polyline."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    rows = []
    prev = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        x = t.cross(up).normalized()
        if prev is not None and x.dot(prev) < 0:
            x = -x
        prev = x
        y = t.cross(x)
        f = i / (n - 1)
        ang = twist * 2 * math.pi * f
        cen = p + (x * math.cos(ang) + y * math.sin(ang)) * radius * 0.9
        rr = radius * (1 - taper * f)
        rows.append([cen + (x * math.cos(2 * math.pi * k / segs) + y * math.sin(2 * math.pi * k / segs)) * rr for k in range(segs)])
    o = P.grid_surface(name, rows, closed_u=True, swatch=swatch, flip=True)
    return o


def ringlets(fig, sk, seed=0, n=3, length=0.05, side_deg=72, lod=0):
    """Clusters of corkscrew curls at the temples (a la Sevigne, 1823 to 1825 plates)."""
    rng = random.Random(seed)
    out = []
    for s in (1, -1):
        for i in range(n):
            ph = s * math.radians(side_deg + rng.uniform(-10, 8) + i * 7)
            z0 = sk.ez + sk.hh * rng.uniform(0.08, 0.24)
            p, d = surface_point(sk, ph, z0, 0.012)
            ln = length * rng.uniform(0.75, 1.15)
            outw = Vector((d.x, d.y, 0)).normalized()
            pts = [p + outw * 0.006 * f + Vector((0, -0.004 * f, -ln * f)) for f in np.linspace(0, 1, 7 if lod == 0 else 4)]
            o = twist_tube('curl', pts, 0.0065, segs=5 if lod == 0 else 4, twist=2.5, taper=0.35)
            out.append(o)
    for o in out:
        P.weights_fn(o, lambda co: {'Bip01 Head': 1.0})
    return out


def knot(fig, sk, kind='knot', seed=0):
    """Hair drawn up to a knot on the back of the crown; 'apollo' adds a standing loop (kept moderate for 1824)."""
    out = []
    p, d = surface_point(sk, math.pi, sk.ez + sk.hh * 0.72, 0.004)
    n = d.normalized()
    m = n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bun = P.ellipsoid('knot', (0, 0, 0), (0.034, 0.03, 0.022), segs=10, rings=5, swatch='hair', m=m)
    bun.data.transform(Matrix.Translation(p + n * 0.012))
    out.append(bun)
    # a plait wound round the knot
    ring = []
    for j in range(13):
        a = 2 * math.pi * j / 12
        ring.append(Vector((math.cos(a) * 0.036, math.sin(a) * 0.031, 0.004 * math.sin(3 * a))))
    tor = twist_tube('plait', [m @ q + p + n * 0.01 for q in ring], 0.007, segs=5, twist=6.0, taper=0.0)
    out.append(tor)
    if kind == 'apollo':
        # two dressed loops standing on the knot, braided hair stiffened over a frame
        for s in (1, -1):
            mm = Matrix.Rotation(math.radians(-22 * s), 4, 'Y')
            lobe = P.ellipsoid('loop', (0, 0, 0), (0.018, 0.009, 0.03), segs=8, rings=4, swatch='hair', m=mm)
            lobe.data.transform(Matrix.Translation(p + n * 0.016 + Vector((0.017 * s, 0.004, 0.032))))
            out.append(lobe)
    for o in out:
        P.weights_fn(o, lambda co: {'Bip01 Head': 1.0})
    return out


def queue(fig, sk, length=0.15, ribbon=True):
    """A tied queue at the nape with a black ribbon bow."""
    p, d = surface_point(sk, math.pi, sk.ez - sk.hh * 0.35, 0.008)
    back = Vector((0, 1, 0))
    pts = [p + back * 0.008 * f - Vector((0, 0, length * f)) + back * 0.02 * f * f for f in np.linspace(0, 1, 6)]
    out = [twist_tube('queue', pts, 0.011, segs=5, twist=1.5, taper=0.55)]
    if ribbon:
        for s in (1, -1):
            out.append(P.ellipsoid('bow', p + back * 0.012 + Vector((s * 0.022, 0, -0.012)), (0.022, 0.006, 0.014), segs=6, rings=3, swatch='ribbon'))
    for o in out:
        P.weights_fn(o, lambda co: {'Bip01 Head': 1.0})
    return out


def wig_rolls(fig, sk, n=1):
    """Horizontal side curls of an old tie-wig, above the ears."""
    out = []
    for s in (1, -1):
        for r in range(n):
            pts = []
            for a in np.linspace(65, 150, 6):
                q, d = surface_point(sk, s * math.radians(a), sk.ez + sk.hh * (0.06 - 0.17 * r), 0.016)
                pts.append(q)
            out.append(twist_tube('roll', pts, 0.013, segs=6, twist=3.0, taper=0.0))
    for o in out:
        P.weights_fn(o, lambda co: {'Bip01 Head': 1.0})
    return out


def remove_hair_geometry(mesh, kinds, sk, hm_fn):
    """Delete head faces that lie well outside the scalp and carry hair texture (modern long hair,
    buns, fringes). hm_fn(face) -> hairness 0..1 from the head texture."""
    bm = bmesh.new(); bm.from_mesh(mesh.data)
    kill = []
    for f in bm.faces:
        if f.material_index >= len(kinds) or kinds[f.material_index] != 'head':
            continue
        c = f.calc_center_median()
        if c.z < sk.ez - 0.16:
            continue
        v = c - sk.C
        if v.length < 1e-4:
            continue
        d = v.normalized()
        loc, n, i, dist = sk.tree.ray_cast(sk.C, d, 1.0)
        if loc is None:
            continue
        if v.length > dist + 0.009 and hm_fn(f) > 0.35:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(mesh.data); bm.free()
    return len(kill)


def build(fig, sk, hs, seed=0, lod=0):
    """All hair pieces for a figure from its spec's hair dict."""
    style = hs.get('style', 'crop')
    out = [shell(fig, sk, style, seed=seed, thick_scale=hs.get('thick', 1.0), nu=28 if lod == 0 else 20, nv=9 if lod == 0 else 6)]
    if style == 'dressed':
        out += knot(fig, sk, hs.get('knot', 'knot'), seed)
        if hs.get('ringlets', True):
            out += ringlets(fig, sk, seed, n=hs.get('n_ringlets', 3), length=hs.get('ringlet_len', 0.05), lod=lod)
    if style in ('queue', 'wig'):
        out += queue(fig, sk, length=hs.get('queue_len', 0.14))
    if style == 'wig':
        out += wig_rolls(fig, sk, n=hs.get('rolls', 1))
    return out

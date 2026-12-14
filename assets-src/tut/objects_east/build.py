"""objects_east (VRtor /tut): the Antechamber's smaller objects on the east side, at the north end and at the
south end that are not chariots, as Burton found them in 1922. Sizes and positions: spec.md.

  python3 textures.py                       # parts/*.png, parts/chest21.jpg (drawn)
  blender -b -P build.py                    # apps/tut/public/models/objects_east.glb, out/nodes.json
  blender -b -P review.py -- <dir> [cams]   # renders through Burton's solved cameras with the other groups
  python3 sheets.py <dir>                   # photo | render | blend sheets

Frame: metres, Blender +X east, +Y north, +Z up, origin at the Antechamber's inner SW corner on the floor. Each node's
origin is the middle of its footprint at its lowest point, already placed in the room.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import geom as G  # noqa: E402
from geom import Mesh, T, Rx, Ry, Rz, S, chain, apply  # noqa: E402
import dims as TX  # noqa: E402

OUT = HERE.parents[2] / 'apps/tut/public/models/objects_east.glb'
MODELS = HERE.parents[2] / 'apps/tut/public/models'
CM = 0.01
rng = np.random.default_rng(1922)
NODES = {}
NOTES = {}


def cm(pts):
    return [(a * CM, b * CM) for a, b in pts]


def lathe_m(mat, profile_cm, seg=32, uvnorm=None, **kw):
    V, F, UV = G.lathe(cm(profile_cm), seg, **kw)
    if uvnorm:   # u = turn fraction, v = height fraction (painted maps)
        n = seg + 1
        j = np.arange(len(V)) % n
        UV = np.stack([j / seg, V[:, 2] / uvnorm], 1)
        if len(V) % n:     # cap centres
            pass
    return Mesh().add(mat, V, F, UV)


def settle_lying(mesh, axis_dir, rest_pt_xy, base_at=None):
    """Lay a lathe object (axis +z) on its side along the horizontal axis_dir and let it rock about the cross axis
    until its centroid is lowest with its lowest point on the floor. rest_pt_xy: where its base (local z 0) goes."""
    d = np.array([axis_dir[0], axis_dir[1], 0.0])
    d /= np.linalg.norm(d)
    yaw = math.degrees(math.atan2(d[1], d[0]))
    best = None
    V0 = mesh.verts()
    for th in np.linspace(-30, 30, 121):
        M = chain(Rz(yaw), Ry(90 - th))          # local +z -> along d, tipped down by th
        V = apply(M, V0)
        h = V[:, 2].mean() - V[:, 2].min()
        if best is None or h < best[0] - 1e-6:
            best = (h, th, M)
    _, th, M = best
    V = apply(M, V0)
    M = chain(T(rest_pt_xy[0], rest_pt_xy[1], -V[:, 2].min()), M)
    return mesh.transformed(M), th


# ------------------------------------------------------------------------------------------ painted chest 21
def chest21():
    m = Mesh()
    L, W = TX.L * CM, TX.W * CM
    hx, hy = L / 2, W / 2
    FOOT, TOP, LIP, H = TX.FOOT * CM, TX.BODY_TOP * CM, TX.LIP * CM, TX.H * CM
    R, TH = TX.R_ARC * CM, TX.TH_ARC

    def uv(region, ix, iy):
        x, y, _, _ = TX.REG[region]
        return ((x + ix) / TX.ATLAS_CM, 1 - (y + iy) / TX.ATLAS_CM)
    plain = uv('plain', 2, 2)
    mat = 'objects_east_chest'

    def quad(P, U):
        m.add(mat, P, [(0, 1, 2), (0, 2, 3)], U)
    # walls (z FOOT..TOP); image x runs to the viewer's right, image y down from the top of the wall
    zc = lambda z: TX.BODY_TOP - z / CM
    P = [(hx, hy, FOOT), (-hx, hy, FOOT), (-hx, hy, TOP), (hx, hy, TOP)]            # +y face: side_a
    quad(P, [uv('side_a', TX.L / 2 - p[0] / CM, zc(p[2])) for p in P])
    P = [(-hx, -hy, FOOT), (hx, -hy, FOOT), (hx, -hy, TOP), (-hx, -hy, TOP)]        # -y face: side_b
    quad(P, [uv('side_b', p[0] / CM + TX.L / 2, zc(p[2])) for p in P])
    P = [(hx, -hy, FOOT), (hx, hy, FOOT), (hx, hy, TOP), (hx, -hy, TOP)]            # +x end (knob end): end_a
    quad(P, [uv('end_a', p[1] / CM + TX.W / 2, zc(p[2])) for p in P])
    P = [(-hx, hy, FOOT), (-hx, -hy, FOOT), (-hx, -hy, TOP), (-hx, hy, TOP)]        # -x end: end_b
    quad(P, [uv('end_b', TX.W / 2 - p[1] / CM, zc(p[2])) for p in P])
    P = [(-hx, hy, FOOT), (hx, hy, FOOT), (hx, -hy, FOOT), (-hx, -hy, FOOT)]        # underside
    quad(P, [plain] * 4)
    # feet: the corner posts carried below the box
    f = 0.035
    for sx in (-1, 1):
        for sy in (-1, 1):
            x0, x1 = sorted((sx * hx, sx * (hx - f)))
            y0, y1 = sorted((sy * hy, sy * (hy - f)))
            V, F, _ = G.box(x0, x1, y0, y1, 0.0, FOOT)
            m.add(mat, V, F, [plain] * len(V))
    # lid: vertical lip and the vault, unrolled along s from the -y eave to the +y eave
    sec = [(-hy, TOP, 0.0), (-hy, TOP + LIP, TX.LIP)]
    n = 28
    for i in range(n + 1):
        t = -TH + 2 * TH * i / n
        sec.append((R * math.sin(t), TOP + LIP + R * math.cos(t) - (R - (H - TOP - LIP)), TX.LIP + (t + TH) * TX.R_ARC))
    sec.append((hy, TOP, TX.LID_V))
    V, UVs = [], []
    for x in (hx, -hx):
        for y, z, s in sec:
            V.append((x, y, z))
            UVs.append(uv('lid', TX.L / 2 - x / CM, s))
    nc = len(sec)
    F = []
    for j in range(nc - 1):
        a, b, c, d = j, j + 1, nc + j + 1, nc + j
        F += [(a, c, d), (a, b, c)]
    m.add(mat, V, F, UVs)
    # lid ends (gables): fan from the bottom middle
    for sgn, region in ((1, 'gable_a'), (-1, 'gable_b')):
        pts = [(y, z) for y, z, _ in sec]
        x = sgn * hx
        V = [(x, 0.0, TOP)] + [(x, y, z) for y, z in pts]
        U = []
        for _, y, z in V:
            ix = (y / CM + TX.W / 2) if sgn > 0 else (TX.W / 2 - y / CM)
            U.append(uv(region, ix, TX.H - z / CM))
        F = [(0, i + 1, i) if sgn > 0 else (0, i, i + 1) for i in range(1, len(pts))]
        m.add(mat, V, F, U)
    # knobs: one on the lid near the knob end, one on that end (cord-and-seal fastening)
    prof = [(0, 0), (0.75, 0), (0.75, 1.3), (1.6, 1.7), (1.7, 2.3), (1.2, 2.9), (0, 3.0)]
    kn = lathe_m(mat, prof, 12)
    for lst in kn.parts.values():
        for V, F, U in lst:
            U[:] = plain
    m.extend(kn, T(hx - 0.06, 0, H - 0.003))
    m.extend(kn, chain(T(hx - 0.002, 0, 0.235), Ry(90)))
    # place: centre (N 7.029, E 2.5125), the knob end towards the door (SE), long axis 35.5 deg off N-S
    M = chain(T(2.5125, 7.009, 0), Rz(-54.5))   # 2 cm south of the plan reading: clears statue 22's staff foot
    NOTES['obj21'] = 'painted chest; knob end faces SE; side_a (Nubians) on its NE flank, side_b (Syrians) SW'
    return m.transformed(M)


# ------------------------------------------------------------------------------------------ calcite and faience
def vase16():
    prof = [(0, 0), (10.8, 0), (10.8, 1.2), (9.6, 2.0), (8.3, 4.0), (8.6, 7), (10.5, 12), (12.6, 18), (14.0, 24),
            (14.6, 28), (14.3, 31), (14.6, 33), (15.5, 34.5), (14.9, 34.6), (14.2, 34.0), (13.5, 32), (13.4, 29),
            (12.8, 24), (11.3, 18), (9.2, 12), (7.0, 7), (6.0, 4.0), (0, 3.2)]
    m = lathe_m('calcite', prof, 40)
    zr = 3.2 + (34.5 - 3.2) / 3            # "black residue, a third full" (card 16)
    V, F, U = G.lathe(cm([(0, zr), (9.6, zr)]), 24)
    m.add('resin_black', V, F, U)
    return m.transformed(T(3.16, 6.18, 0))


def jar20():
    prof = [(0, 0), (4.85, 0), (4.85, 0.8), (4.3, 1.5), (5.5, 4), (7.2, 9), (7.0, 12), (5.8, 15), (4.5, 16.5),
            (4.6, 17.8), (6.0, 18.6), (6.0, 19.0), (5.0, 19.0), (3.8, 18.4), (3.6, 17), (0, 16.5)]
    return lathe_m('calcite', prof, 32).transformed(T(2.24, 6.77, 0))


def cup14():
    petal = lambda t, z: 1.0 + (0.035 * (abs(math.cos(4 * t)) - 0.5) if z > 0.065 else 0.0)
    prof = [(0, 0), (4.6, 0), (4.6, 0.6), (4.0, 1.2), (2.6, 2.2), (2.3, 4.5), (2.6, 6.0), (4.5, 7.2), (6.6, 9.5),
            (7.8, 12.5), (8.4, 15.5), (8.5, 18.0), (8.0, 18.0), (7.7, 15.5), (7.0, 12.5), (5.6, 9.8), (3.2, 8.0), (0, 7.6)]
    m = lathe_m('calcite', prof, 48, rmod=petal)
    # handles: a lotus on its stem carrying a kneeling Heh who holds up notched palm ribs (simplified silhouette)
    h = [(3.0, 4.4), (9.0, 5.0), (10.6, 6.0), (11.2, 6.6), (12.0, 6.0), (14.2, 6.4), (13.0, 7.6), (14.6, 8.6),
         (13.6, 9.2), (13.8, 10.6), (13.0, 12.0), (13.4, 13.6), (14.6, 14.4), (15.0, 16.2), (14.2, 17.6), (13.0, 17.4),
         (13.9, 16.0), (13.4, 15.0), (12.6, 15.4), (12.4, 16.4), (11.4, 16.6), (11.0, 15.4), (11.6, 14.6), (10.8, 14.0),
         (10.0, 15.0), (9.4, 16.4), (8.6, 16.0), (9.2, 14.6), (10.4, 12.8), (11.4, 12.4), (11.2, 10.8), (10.2, 10.4),
         (10.0, 9.2), (9.0, 9.6), (8.4, 8.6), (9.6, 7.6), (8.4, 6.6), (3.0, 6.2)]
    V, F, U = G.extrude(cm(h), 0.014)
    hm = Mesh().add('calcite', V, F, U)
    m.extend(hm)
    m.extend(hm, Rz(180))
    # on the threshold of the entrance (doorway 13), handles across the doorway (along N)
    NOTES['obj14'] = 'upright on the threshold; card: found inside the blocking of doorway 13'
    return m.transformed(chain(T(3.64, 4.30, 0), Rz(90)))


def faience_vase(H):
    """Cards 25 and 31: green or blue faience, the colour almost entirely gone (31; 25 'exactly similar in shape and
    colour'); Burton 018 shows them nearly white."""
    k = H / 25.0
    prof = [(0, 0), (3.4, 0), (3.6, 0.6), (5.6, 2.0), (7.2, 4.5), (7.6, 7.5), (7.1, 10.5), (5.4, 13.2), (3.7, 14.6),
            (3.4, 16), (3.4, 21.5), (3.9, 23.8), (4.4, 25), (3.7, 25), (3.0, 24), (2.8, 21.5), (2.8, 16), (0, 15.5)]
    return lathe_m('objects_east_faience_faded', [(r * k, z * k) for r, z in prof], 28)


def lying(mesh, base_xy, toward_xy):
    d = np.subtract(toward_xy, base_xy)
    out, th = settle_lying(mesh, d, base_xy)
    return out


def vases_north():
    # 25: lying between the statues' bases, base to the SE, mouth NW (plan i.G.11)
    v25 = lying(faience_vase(25.0), (1.67, 7.19), (1.49, 7.37))
    # 31: two vases lying between the lion couch's north rail and footstool 30 (plan); their necks' bearings (171 and 156
    # deg from east) measured in Burton 018 through its solved camera, which also puts the second vase 20 cm east of the
    # plan reading (spec.md)
    v31a = lying(faience_vase(23.8), (0.445, 7.172), (0.445 + math.cos(math.radians(171)), 7.172 + math.sin(math.radians(171))))
    v31b = lying(faience_vase(23.8), (0.82, 7.16), (0.82 + math.cos(math.radians(156)), 7.16 + math.sin(math.radians(156))))
    m31 = Mesh().extend(v31a).extend(v31b)
    # 27: the upper part of a calcite vase, standing on its broken edge, between statue 29's base and the wall
    prof = [(0, 0.3), (4.2, 0.3), (4.2, 0), (5.0, 0), (5.2, 3), (4.6, 9), (3.4, 14), (2.6, 17.5), (2.6, 20), (3.8, 21.4),
            (3.8, 22), (3.0, 22), (2.0, 20), (2.0, 17.5), (2.8, 14), (4.0, 9), (4.4, 3), (4.2, 0.3)]
    v27 = lathe_m('calcite', prof, 24).transformed(T(1.28, 7.80, 0))
    return {'obj25': v25, 'obj31': m31, 'obj27': v27}


def pottery_jars():
    H23 = 30.4
    prof = [(0, 0), (3.8, 0), (4.2, 1.0), (6.5, 6), (8.8, 13), (9.3, 17), (8.6, 21), (6.4, 24), (4.6, 25.5), (4.4, 26.5),
            (5.4, 27.2), (5.5, 27.8), (5.6, 27.8), (5.4, 29.2), (3.6, 30.0), (1.5, 30.4), (0, 30.4)]

    def jar(H, handles):
        k = H / H23
        p = [(r * k, z * k) for r, z in prof]
        m = lathe_m('objects_east_jars', p, 32, uvnorm=H * CM)
        # spout on the shoulder, painted blue (card 23)
        sp = [(0.075 * k, 0, 0.215 * k), (0.095 * k, 0, 0.23 * k), (0.11 * k, 0, 0.25 * k)]
        V, F, U = G.tube(sp, [0.012, 0.011, 0.010], 8)
        m.add('objects_east_jars', V, F, np.tile([0.5, 0.93], (len(V), 1)))
        if handles:
            for sgn in (1, -1):
                pth = [(0, sgn * 0.046 * k, 0.262 * k), (0, sgn * 0.075 * k, 0.255 * k), (0, sgn * 0.085 * k, 0.22 * k), (0, sgn * 0.075 * k, 0.20 * k)]
                V, F, U = G.tube(pth, 0.007, 6)
                m.add('objects_east_jars', V, F, np.tile([0.5, 0.80], (len(V), 1)))
        return m
    j23 = lying(jar(30.4, False), (2.20, 7.50), (2.50, 7.50))
    j24 = lying(jar(30.0, True), (1.86, 7.18), (2.07, 7.39))
    return {'obj23': j23, 'obj24': j24}


# ------------------------------------------------------------------------------------------ reed, linen, leaves
def reed_pad52():
    ring = [(6.5 + 2.5 * math.cos(t), 1.0 + 1.0 * math.sin(t)) for t in np.linspace(-math.pi, math.pi, 13)]
    return lathe_m('reed', ring, 24).transformed(T(2.60, 7.68, 0.167))


def basket_lid26():
    prof = [(0, 6.2), (12, 6.0), (22, 5.6), (24.5, 4.5), (24.5, 0), (23.8, 0), (23.8, 3.8), (21.5, 4.8), (12, 5.2), (0, 5.4)]
    prof = prof[::-1]
    coil = lambda t, z: 1.0
    m = lathe_m('reed', prof, 40)
    # "bent out of shape" (card 26): fold it about its diameter and give it a twist
    out = Mesh()
    for mat, lst in m.parts.items():
        for V, F, U in lst:
            V = V.copy()
            x, y = V[:, 0] / 0.245, V[:, 1] / 0.245
            V[:, 2] += 0.045 * x ** 2 - 0.015 * x * y
            out.add(mat, V, F, U)
    # stand it on its rim against the foot of the blocking (north wall), top towards the room, leaning back 13 deg
    V = apply(chain(Rx(-13), Rx(90)), out.verts())
    M = chain(T(2.01, 7.875 - V[:, 1].max(), -V[:, 2].min()), Rx(-13), Rx(90))
    return out.transformed(M)


def leaves_on(m, rng, pts, dirs, sides, length, width):
    for p, d, s in zip(pts, dirs, sides):
        L = length * rng.uniform(0.75, 1.2)
        V, F, U = G.leaf(p, d, s, L, width * rng.uniform(0.8, 1.2), float(rng.uniform(0.01, 0.99)))
        m.add('objects_east_leaves', V, F, U)


def bouquet18(rng):
    """Card 18: 19 cm of unbound branch ends (about 10), the handle bound with leaves applied singly, a triangular
    reed frame 34 wide, loose branches above, 60 wide at the widest. Height not recorded: 1.20 m assumed."""
    m = Mesh()
    Ht = 1.20
    for i in range(10):                                  # unbound branch ends
        a = 2 * math.pi * i / 10
        r0 = rng.uniform(0.01, 0.03)
        V, F, U = G.tube([(r0 * math.cos(a), r0 * math.sin(a), 0.0), (0.012 * math.cos(a), 0.012 * math.sin(a), 0.20)], 0.006, 5)
        m.add('reed', V, F, U)
    V, F, U = G.tube([(0, 0, 0.17), (0, 0, 0.62)], 0.03, 10)     # bound handle
    m.add('reed', V, F, U)
    pts, dirs, sides = [], [], []
    for i in range(170):
        z = rng.uniform(0.19, 0.62)
        a = rng.uniform(0, 2 * math.pi)
        c = np.array([math.cos(a), math.sin(a), 0])
        pts.append(np.array([0, 0, z]) + c * 0.03)
        dirs.append(np.array([0, 0, 1.0]) + c * 0.25)
        sides.append(np.cross([0, 0, 1], c))
    leaves_on(m, rng, pts, dirs, sides, 0.075, 0.026)
    # triangular frame of reed stalk
    for a, b in (((0, 0, 0.62), (-0.17, 0, 0.92)), ((0, 0, 0.62), (0.17, 0, 0.92)), ((-0.17, 0, 0.92), (0.17, 0, 0.92))):
        V, F, U = G.tube([a, b], 0.006, 6)
        m.add('reed', V, F, U)
    # loose branches above, fanning to 60 wide, leaves along them, and leaves bound in the frame
    pts, dirs, sides = [], [], []
    for b in range(16):
        x0 = rng.uniform(-0.15, 0.15)
        top = np.array([np.clip(x0 * 2.0 + rng.normal(0, 0.03), -0.30, 0.30), rng.uniform(-0.06, 0.06), Ht - abs(x0) * 0.4 - rng.uniform(0, 0.06)])
        base = np.array([x0 * 0.5, rng.uniform(-0.02, 0.02), 0.66])
        path = [base + (top - base) * t + np.array([0, 0, 0.03 * math.sin(math.pi * t)]) for t in np.linspace(0, 1, 5)]
        V, F, U = G.tube(path, 0.004, 4, caps=False)
        m.add('reed', V, F, U)
        for t in np.linspace(0.1, 1.0, 16):
            p = base + (top - base) * t
            dd = (top - base) / np.linalg.norm(top - base)
            out = np.array([rng.normal(0, 1), rng.normal(0, 1), rng.normal(0, 1)])
            pts.append(p)
            dirs.append(dd + out * 0.6)
            sides.append(np.cross(dd, out))
    for i in range(130):
        z = rng.uniform(0.64, 0.92)
        half = 0.17 * (z - 0.62) / 0.30
        p = np.array([rng.uniform(-half, half), rng.uniform(-0.05, 0.05), z])
        out = np.array([rng.normal(0, 1), rng.normal(0, 0.5), 0.4])
        pts.append(p)
        dirs.append(np.array([p[0] * 2, 0, 1.0]) + out * 0.3)
        sides.append(np.cross([0, 0, 1], out) + 1e-3)
    leaves_on(m, rng, pts, dirs, sides, 0.075, 0.026)
    return m


def bouquet17(rng):
    """Card 17: a bundle of leaves on a wooden frame; frame W 40, max W 57, about 25 thick, handle 5 thick.
    Height not recorded: 1.00 m assumed (handle 0.30, frame 0.30-0.95)."""
    m = Mesh()
    V, F, U = G.tube([(0, 0, 0), (0, 0, 0.34)], 0.025, 10)
    m.add('wood_red', V, F, U)
    for a, b in (((-0.20, 0, 0.34), (0.20, 0, 0.34)), ((-0.20, 0, 0.34), (-0.20, 0, 0.95)), ((0.20, 0, 0.34), (0.20, 0, 0.95)),
                 ((-0.20, 0, 0.95), (0.20, 0, 0.95)), ((-0.20, 0, 0.64), (0.20, 0, 0.64)), ((0, 0, 0.30), (0, 0, 0.95))):
        V, F, U = G.tube([a, b], 0.009, 6)
        m.add('wood_red', V, F, U)
    pts, dirs, sides = [], [], []
    for i in range(520):
        z = rng.uniform(0.33, 1.0)
        wmax = 0.20 + 0.085 * min(1.0, (z - 0.33) / 0.4)
        x = rng.uniform(-wmax, wmax)
        y = rng.uniform(-0.12, 0.12) * (0.4 + 0.6 * min(1, (z - 0.33) / 0.3))
        out = np.array([x * 2, y * 3, 0.0]) + rng.normal(0, 0.3, 3)
        pts.append(np.array([x, y, z]))
        dirs.append(np.array([0, 0, 1.0]) + out * 0.6)
        sides.append(np.cross([0, 0, 1.0], out + 1e-3))
    leaves_on(m, rng, pts, dirs, sides, 0.075, 0.026)
    return m


def against_east_wall(m, foot_n, lean_deg, wall=3.515):
    """Stand a bouquet (local z up, its flat face across x) against the east wall: face to the room (west), leaning
    lean_deg onto the wall, slid east until it touches."""
    M = chain(Ry(lean_deg), Rz(90))           # local x -> north; then tip the top east
    V = apply(M, m.verts())
    return m.transformed(chain(T(wall - V[:, 0].max(), foot_n, -V[:, 2].min()), M))


def bouquet51(rng):
    """Card 51: small bouquet, L 40, 12 wide, stalks 21 to the leaves; lying on the floor between the statues."""
    m = Mesh()
    for i in range(6):
        V, F, U = G.tube([(rng.uniform(-0.01, 0.01), 0, 0.006), (rng.uniform(-0.015, 0.015), 0.24, 0.008)], 0.003, 4)
        m.add('reed', V, F, U)
    pts, dirs, sides = [], [], []
    for i in range(70):
        y = rng.uniform(0.20, 0.33)
        p = np.array([rng.uniform(-0.04, 0.04), y, rng.uniform(0.008, 0.035)])
        out = np.array([rng.normal(0, 1), 0.6, rng.normal(0, 0.25)])
        pts.append(p)
        dirs.append(out)
        sides.append(np.cross(out, [0, 0, 1.0]) + 1e-3)
    leaves_on(m, rng, pts, dirs, sides, 0.07, 0.024)
    zmin = m.verts()[:, 2].min()
    return m.transformed(chain(T(1.82, 7.31, -zmin), Rz(-4)))


# ------------------------------------------------------------------------------------------ footstool 30
def footstool30():
    """On its side, top to the south, long axis E-W against the west wall (plan i.G.11; Burton 018).
    Card 30: top 52.3 x 29, height 10.6 to 11.2."""
    L, Wd, Hs = 0.523, 0.29, 0.109
    tex_h = 29.0 + 11.2 * 2 + 1      # the canvas of textures.footstool(), cm
    E0, N0 = 0.006, 7.366 - Hs
    m = Mesh()
    u = lambda x_cm: x_cm / 52.3
    v = lambda y_cm: y_cm / tex_h
    # local: x along the stool (east), y from its top (0) to its underside (Hs), z up the top panel's 29
    def face(P, U):
        m.add('objects_east_footstool', P, [(0, 1, 2), (0, 2, 3)], U)
    x0, x1, y0, y1, z0, z1 = 0, L, 0, Hs, 0, Wd
    face([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], [(u(0), v(0)), (u(52.3), v(0)), (u(52.3), v(29)), (u(0), v(29))])   # top (south)
    g = (u(8), v(8))
    face([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], [g] * 4)                                    # underside (north)
    sv = lambda yy: v(29.5 + yy / Hs * 10.6)
    face([(x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1)], [(u(0), sv(Hs)), (u(52.3), sv(Hs)), (u(52.3), sv(0)), (u(0), sv(0))])  # side (up)
    face([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], [(u(0), sv(0)), (u(52.3), sv(0)), (u(52.3), sv(Hs)), (u(0), sv(Hs))])  # side (floor)
    ev = lambda yy: v(40.7 + yy / Hs * 10.6)
    eu = lambda zz: u(zz / Wd * 29.0)
    face([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], [(eu(0), ev(0)), (eu(0), ev(Hs)), (eu(Wd), ev(Hs)), (eu(Wd), ev(0))])
    face([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], [(eu(0), ev(Hs)), (eu(0), ev(0)), (eu(Wd), ev(0)), (eu(Wd), ev(Hs))])
    return m.transformed(T(E0, N0, 0))


# ------------------------------------------------------------------------------------------ south end
def shrine108():
    """Card 108: H 50.5, D 32, W 26.5 ('external measure of shrine'; H taken as overall, sled included, as published),
    sled 48 x 30.7 x 2.5. Gold sheet in repousse over gesso on wood; double doors with ebony bolts. Local: x across, +y
    the front (doors), z up."""
    m = Mesh()
    sled = 0.025
    V, F, U = G.rbox(0.307, 0.48, sled, 0.006, 2)
    m.add('gilt', V, F, U)
    w, d = 0.265, 0.32
    back_eave, front_top = 0.455, 0.505

    def roof_z(y):          # per-wer roof: a curve rising from the back to the front
        t = (y + d / 2) / d
        return back_eave + (front_top - 0.012 - back_eave) * (t ** 1.7)
    # walls as a loft-free prism: side walls follow the roof line
    ys = np.linspace(-d / 2, d / 2, 9)
    V, F, U = [], [], []
    for sx in (-1, 1):                              # side walls
        b = len(V)
        for y in ys:
            V += [(sx * w / 2, y, sled), (sx * w / 2, y, roof_z(y))]
            U += [(y * 2, sled * 2), (y * 2, roof_z(y) * 2)]
        for i in range(len(ys) - 1):
            a0, a1, b0, b1 = b + 2 * i, b + 2 * i + 1, b + 2 * i + 2, b + 2 * i + 3
            F += [(a0, b0, b1), (a0, b1, a1)] if sx > 0 else [(a0, b1, b0), (a0, a1, b1)]
    m.add('gilt', V, F, U)
    zb = roof_z(-d / 2)
    V, F, U = G.box(-w / 2, w / 2, -d / 2, -d / 2 + 0.001, sled, zb)          # back wall
    m.add('gilt', V, F, U)
    zf = roof_z(d / 2)
    # front: frame round the doorway, the two doors (closed) and their ebony bolts
    fr = 0.03
    for x0, x1, z0, z1 in ((-w / 2, -w / 2 + fr, sled, zf), (w / 2 - fr, w / 2, sled, zf), (-w / 2, w / 2, sled, sled + 0.035),
                           (-w / 2, w / 2, zf - 0.05, zf)):
        V, F, U = G.box(x0, x1, d / 2 - 0.004, d / 2, z0, z1)
        m.add('gilt', V, F, U)
    # the doors stand open (Burton 011 and 012 show the dark inside between the jambs): each leaf turned 100 deg out
    # on its hinge at the jamb, the ebony bolts on its outer face by the free edge (the angle is a guess)
    wl, z0, z1 = w / 2 - fr, sled + 0.035, zf - 0.05
    for sx in (-1, 1):
        so = -sx
        leaf = Mesh()
        V, F, U = G.box(0.0, wl - 0.001, min(0, -so * 0.006), max(0, -so * 0.006), z0, z1)
        leaf.add('gilt', V, F, U)
        for z in (0.20, 0.33):
            V, F, U = G.box(wl - 0.052, wl - 0.004, min(0, so * 0.01), max(0, so * 0.01), z, z + 0.012)
            leaf.add('ebony', V, F, U)
        rot = (180 - 100) if sx > 0 else 100
        m.extend(leaf, chain(T(sx * wl, d / 2 - 0.004, 0), Rz(rot)))
    # the inside, seen through the open doors: walls, floor and ceiling facing inwards
    V, F, U = G.box(-w / 2 + 0.006, w / 2 - 0.006, -d / 2 + 0.003, d / 2 - 0.004, sled, zb - 0.004)
    V = np.asarray(V, float)
    keep = [tuple(f[::-1]) for f in F if V[list(f)][:, 1].mean() < d / 2 - 0.006]
    m.add('gilt_dark', V, keep, U)
    # torus rolls up the corners and along the roof line, and the roof slab with a slight overhang
    for sx in (-1, 1):
        for sy in (-1, 1):
            V, F, U = G.tube([(sx * w / 2, sy * d / 2, sled), (sx * w / 2, sy * d / 2, roof_z(sy * d / 2))], 0.007, 8)
            m.add('gilt', V, F, U)
        V, F, U = G.tube([(sx * w / 2, y, roof_z(y)) for y in ys], 0.007, 8)
        m.add('gilt', V, F, U)
    V, F, U = G.tube([(-w / 2, d / 2, zf), (w / 2, d / 2, zf)], 0.007, 8)
    m.add('gilt', V, F, U)
    V, F, U = G.tube([(-w / 2, -d / 2, zb), (w / 2, -d / 2, zb)], 0.007, 8)
    m.add('gilt', V, F, U)
    rv, ru, rf = [], [], []
    for y in ys:
        for x in (-w / 2 - 0.008, w / 2 + 0.008):
            rv.append((x, y * 1.03, roof_z(y) + 0.012))
            ru.append((x * 2, y * 2))
    for i in range(len(ys) - 1):
        a, b, c, e = 2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2
        rf += [(a, b, c), (a, c, e)]
    n = len(rv)
    for y in ys:
        for x in (-w / 2 - 0.008, w / 2 + 0.008):
            rv.append((x, y * 1.03, roof_z(y)))
            ru.append((x * 2, y * 2))
    for i in range(len(ys) - 1):
        a, b, c, e = n + 2 * i, n + 2 * i + 1, n + 2 * i + 3, n + 2 * i + 2
        rf += [(a, c, b), (a, e, c)]
    m.add('gilt', rv, rf, ru)
    return m, roof_z


def saddle(H, spread):
    """Harness saddle (card 107; built like 165): an inverted Y of bent wood, a knob on top, the two legs ending in
    outward-turned terminals. Local: in the xz plane, knob up at z H, legs to z 0 at x +-spread/2."""
    m = Mesh()
    top = np.array([0, 0, H - 0.045])
    for sx in (-1, 1):
        path = [top, (sx * 0.02, 0, H * 0.62), (sx * spread * 0.38, 0, H * 0.25), (sx * spread * 0.5, 0, 0.03),
                (sx * (spread * 0.5 + 0.03), 0, 0.0)]
        V, F, U = G.tube(path, [0.016, 0.014, 0.012, 0.012, 0.010], 8)
        m.add('gilt', V, F, U)
    V, F, U = G.tube([(0, 0, H - 0.06), (0, 0, H - 0.04)], 0.018, 8)
    m.add('gilt', V, F, U)
    prof = [(0, 0), (1.2, 0), (2.4, 1.2), (2.5, 2.4), (1.6, 3.4), (0, 3.6)]
    m.extend(lathe_m('gilt', prof, 12), T(0, 0, H - 0.04))
    return m


def south_end():
    out = {}
    # shrine 108: centre (N 0.33, E 0.75), doors to the north turned 20 deg east (plan i.G.11)
    sm, roof_z = shrine108()
    Msh = chain(T(0.75, 0.33, 0), Rz(-20))
    out['obj108'] = sm.transformed(Msh)
    # saddles 107 on the shrine's roof (card 107): (1) H 34.5 spread 16.5 lying flat, knob west, legs east;
    # (2) H 32 spread 16 laid across it, knob north, its legs over the shrine's back (plan i.G.11, the two 107s)
    def roof_w(e, n):
        lx, ly = apply(Rz(20), [(e - 0.75, n - 0.33, 0)])[0][:2]
        return roof_z(max(-0.16, min(0.16, ly))) + 0.012

    def place(H, spread, legs, knob, lift=0.0):
        legs, knob = np.array(legs, float), np.array(knob, float)
        d = knob - legs
        d[:2] *= 1.0
        d = d / np.linalg.norm(d)
        side = np.cross(d, [0, 0, 1.0])
        M = G.frame_to(d, legs, side)
        s = saddle(H, spread).transformed(M)
        V = s.verts()             # lift it until no point is inside the roof (it rests on its highest contacts)
        need = max(roof_w(e, n) + 0.002 - z for e, n, z in V if abs(apply(Rz(20), [(e - 0.75, n - 0.33, 0)])[0][0]) < 0.14)
        return s.transformed(T(0, 0, need))
    r = 0.016
    l1, k1 = (0.895, 0.37), (0.895 - 0.345, 0.37)
    s1 = place(0.345, 0.165, (*l1, roof_w(*l1) + r), (*k1, roof_w(*k1) + r))
    l2, k2 = (0.655, 0.155), (0.70, 0.47)
    s2 = place(0.32, 0.16, (*l2, roof_w(*l2) + r + 0.004), (*k2, roof_w(*k2) + r + 0.034))
    out['obj107'] = Mesh().extend(s1).extend(s2)
    # shawabti 110 leaning against the south wall by the shrine, its feet at (E 0.94, N 0.29), facing north
    out['obj110'] = shawabti110()
    out['obj116'] = mannequin116()
    out.update(box115())
    out['obj119'] = tray119()
    out['obj105'] = jar105()
    return out


def shawabti110():
    """Card 110: L 53.6; widths: wig 12, elbows 14.8, hips 9.8, knees 7, calf 7.4, ankles 5.5, feet 8.3 in front, 5
    behind; 7.7 thick at the stomach; foot base 8.5 long. Mummiform, arms crossed."""
    sec = [(0, 4.15, 4.25, 0, 0.6), (2.0, 4.0, 4.0, 0, 0.5), (6, 2.75, 3.0, 0, 0), (13, 3.7, 3.5, 0, 0), (19, 3.5, 3.3, 0, 0.2),
           (29, 4.9, 3.6, 0, 0), (33, 6.0, 3.85, 0, 0.2), (36.5, 7.4, 4.3, 0, 0.4), (39.5, 7.0, 4.4, 0, 0.2), (41, 6.0, 4.6, 0, 0),
           (43, 5.6, 4.8, 0, 0), (45, 6.0, 5.0, 0, 0), (49, 6.0, 5.2, 0, -0.2), (52, 5.2, 4.8, 0, -0.3), (53.6, 3.2, 3.2, 0, -0.4)]
    V, F, U = G.loft([(z * CM, a * CM, b * CM, cx * CM, cy * CM) for z, a, b, cx, cy in sec], 20)
    m = Mesh().add('ebony', V, F, U)
    # face: a small raised oval and the nose under the wig
    V, F, U = G.loft([(z * CM, a * CM, b * CM, 0, cy * CM) for z, a, b, cy in
                      [(43.5, 3.2, 1.0, 4.4), (45, 3.6, 1.4, 4.6), (47.5, 3.6, 1.4, 4.7), (49.5, 3.0, 1.0, 4.5)]], 12)
    m.add('ebony', V, F, U)
    # lean back against the south wall: foot at N 0.29 (plan), head on the wall
    tilt = math.degrees(math.asin((0.29 - 0.05) / 0.536))
    M = chain(Rx(-tilt))
    Vw = apply(M, m.verts())
    M = chain(T(0.94, 0.29 - Vw[:, 1].max() + 0.0, -Vw[:, 2].min()), Rx(-tilt))
    # make sure the back of the head stays off the wall
    Vw = apply(M, m.verts())
    if Vw[:, 1].min() < 0.004:
        M = chain(T(0, 0.004 - Vw[:, 1].min(), 0), M)
    NOTES['obj110'] = 'leans %.0f deg back onto the south wall' % tilt
    return m.transformed(M)


def mannequin116():
    """Card 116: W at the bottom 31, back to front 25 (circumference 90.8); waist 71.5, chest 79.6, neck 33;
    shoulders 42 (47.5 on the curve); crown 21 x 22.9. Height: published 76.5 (the card's 'H > 6.5' is a
    transcription error), used here. Torso without arms, white painted shirt, yellow flat-topped crown."""
    shirt = [(0, 15.5, 12.5, 0, 0), (4, 14.0, 11.5, 0, 0), (10, 12.6, 10.2, 0, 0), (20, 13.5, 10.8, 0, 0.3), (28, 14.0, 11.2, 0, 0.5),
             (34, 17.0, 10.5, 0, 0.2), (37.5, 20.8, 9.6, 0, 0), (40.0, 19.6, 8.4, 0, -0.2), (42.0, 15.0, 7.0, 0, -0.4),
             (43.5, 8.5, 6.0, 0, -0.3)]
    m = Mesh()
    V, F, U = G.loft([(z * CM, a * CM, b * CM, cx * CM, cy * CM) for z, a, b, cx, cy in shirt], 28, power=2.2, cap_top=False)
    m.add('gesso_white', V, F, U)
    skin = [(43.3, 6.0, 5.6, 0, 0.2), (46, 5.25, 5.3, 0, 0.4), (50, 5.25, 5.3, 0, 0.6), (51.5, 6.0, 6.6, 0, 1.4), (53, 6.6, 7.8, 0, 1.6),
            (56, 7.4, 8.8, 0, 0.9), (59, 8.1, 9.6, 0, 0.3), (61, 8.3, 9.8, 0, 0)]
    V, F, U = G.loft([(z * CM, a * CM, b * CM, cx * CM, cy * CM) for z, a, b, cx, cy in skin], 24)
    m.add('objects_east_skin', V, F, U)
    # nose, ears
    V, F, U = G.loft([(z * CM, a * CM, b * CM, 0, cy * CM) for z, a, b, cy in [(55.2, 0.8, 0.5, 9.6), (56.5, 1.0, 1.0, 9.9), (58.5, 0.7, 0.6, 9.8)]], 8)
    m.add('objects_east_skin', V, F, U)
    for sx in (-1, 1):
        V, F, U = G.loft([(z * CM, a * CM, b * CM, sx * 7.8 * CM, -0.5 * CM) for z, a, b in [(54.0, 0.8, 1.6), (56.5, 1.2, 2.2), (59, 0.8, 1.6)]], 8)
        m.add('objects_east_skin', V, F, U)
    crown = [(59.5, 9.5, 10.6, 0, -0.3), (62, 10.3, 11.3, 0, -0.3), (70, 10.5, 11.45, 0, -0.4), (76.0, 10.5, 11.45, 0, -0.4), (76.5, 10.0, 11.0, 0, -0.4)]
    V, F, U = G.loft([(z * CM, a * CM, b * CM, cx * CM, cy * CM) for z, a, b, cx, cy in crown], 28, power=2.4)
    m.add('objects_east_yellow', V, F, U)
    V, F, U = G.tube([(0, 0.112, 0.625), (0, 0.121, 0.645), (0, 0.118, 0.67)], [0.006, 0.008, 0.005], 6)    # uraeus
    m.add('gilt', V, F, U)
    # against the south wall at N 0.18-0.42, E 1.64-1.86 (card 116, plan), facing north into the room
    return m.transformed(T(1.755, 0.30, 0))


def box115():
    """Card 115: overall 52.2 x 27 x 30.5 with the lid (111, found apart); body 27 high, lid 3.5 (guess)."""
    L, Wd, Hb, t = 0.522, 0.27, 0.27, 0.012
    m = Mesh()
    for x0, x1, y0, y1 in ((-L / 2, L / 2, -Wd / 2, -Wd / 2 + t), (-L / 2, L / 2, Wd / 2 - t, Wd / 2),
                           (-L / 2, -L / 2 + t, -Wd / 2, Wd / 2), (L / 2 - t, L / 2, -Wd / 2, Wd / 2)):
        V, F, U = G.box(x0, x1, y0, y1, 0, Hb)
        m.add('objects_east_yellow', V, F, U)
    V, F, U = G.box(-L / 2 + t, L / 2 - t, -Wd / 2 + t, Wd / 2 - t, 0, 0.012)
    m.add('objects_east_yellow', V, F, U)
    lid = Mesh()
    V, F, U = G.rbox(L, Wd, 0.022, 0.004, 2)
    lid.add('objects_east_yellow', V, F, U)
    V, F, U = G.box(-L / 2 + t + 0.002, L / 2 - t - 0.002, -Wd / 2 + t + 0.002, Wd / 2 - t - 0.002, 0.022, 0.035)
    lid.add('objects_east_yellow', V, F, U)
    # box: centre (E 1.50, N 0.669), long side 126.9 deg from east (plan, the outline round the label 115)
    # lid: lying flat, upside down (its rim up; a guess), plan centre (E 1.36, N 0.333) moved 4.5 cm west and 5.5 cm south off the box
    # and the mannequin's base (the card's lid is larger than the plan's outline), long side -11.3 deg (plan, 111)
    return {'obj115': m.transformed(chain(T(1.50, 0.669, 0), Rz(126.9))),
            'obj111': lid.transformed(chain(T(1.315, 0.278, 0), Rz(-11.3)))}


def tray119():
    """Card 119: reed tray with partitions, diameter 48, max H 8.5; under chariot 120 (plan centre N 1.12, E 1.94)."""
    m = Mesh()
    prof = [(0, 0), (24, 0), (24, 8.5), (23, 8.5), (23, 1.0), (0, 1.0)]
    m.extend(lathe_m('reed', prof, 40))
    prof = [(10.6, 1.0), (10.6, 6.5), (9.6, 6.5), (9.6, 1.0)]
    m.extend(lathe_m('reed', prof, 28))
    for k in range(5):
        a = 2 * math.pi * k / 5 + 0.3
        c, s = math.cos(a), math.sin(a)
        V, F, U = G.box(0.10, 0.232, -0.005, 0.005, 0.01, 0.065)
        R = Rz(math.degrees(a))
        m.add('reed', apply(R, V), F, U)
    return m.transformed(T(1.85, 1.12, 0))      # plan E 1.94, moved 9 cm west off yoke 163 (chariots group)


def jar105():
    """Card 105: part of a large handled jar, H 48, smooth brownish-yellow ware, neck fitting into a hollow rim, handle
    4.5 wide at the base; leaning against the wall in the SW corner. Built as the lengthwise half of the jar's upper
    part, leaning against the west wall with its inside to the room (Burton 011 and 012; see spec)."""
    prof = [(13.0, 0), (14.0, 6), (12.5, 20), (8.0, 32), (6.0, 38), (5.6, 42), (7.0, 45), (7.2, 48), (6.2, 48), (5.8, 46),
            (4.8, 42), (5.2, 38), (7.2, 32), (11.6, 20), (13.0, 6), (12.0, 0)]
    V, F, U = G.lathe(cm(prof), 16, arc=(-math.pi / 2, math.pi / 2))
    m = Mesh().add('pottery', V, F, U)
    pth = [(0.058, 0, 0.41), (0.11, 0, 0.39), (0.125, 0, 0.33), (0.128, 0, 0.26)]
    V, F, U = G.tube(pth, [(0.0225, 0.010), (0.016, 0.010), (0.015, 0.010), (0.022, 0.010)], 8)
    m.add('pottery', V, F, U)
    # local +x is the outside of the half; turn it to face the wall (west), lean 12 deg back onto the wall
    M = chain(Rz(-35), Ry(-12), Rz(180))   # cut face turned 35 deg so Burton 011 sees it edge-on, as narrow as he did
    Vw = apply(M, m.verts())
    M = chain(T(0.004 - Vw[:, 0].min(), 0.23, -Vw[:, 2].min()), M)
    return m.transformed(M)


# ------------------------------------------------------------------------------------------ Blender
def material(name, base, metal=0.0, rough=0.7, tex=None, double=False, alpha=None):
    mt = bpy.data.materials.new(name)
    mt.use_nodes = True
    b = mt.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if tex:
        n = mt.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(str(tex))
        mt.node_tree.links.new(n.outputs['Color'], b.inputs['Base Color'])
    mt.use_backface_culling = not double
    return mt


def srgb(c):
    return tuple((v / 255) ** 2.2 for v in c)


def make_materials():
    P = HERE / 'parts'
    return {
        'objects_east_chest': material('objects_east_chest', (1, 1, 1), 0.0, 0.62, P / 'chest21.jpg'),
        'objects_east_footstool': material('objects_east_footstool', (1, 1, 1), 0.0, 0.7, P / 'footstool30.jpg'),
        'objects_east_jars': material('objects_east_jars', (1, 1, 1), 0.0, 0.45, P / 'jars.png'),
        'objects_east_leaves': material('objects_east_leaves', (1, 1, 1), 0.0, 0.85, P / 'leaves.png', double=True),
        'objects_east_yellow': material('objects_east_yellow', srgb((214, 168, 62)), 0.0, 0.75),
        'objects_east_skin': material('objects_east_skin', srgb((128, 66, 42)), 0.0, 0.6),
        'calcite': material('calcite', srgb((236, 226, 204)), 0.0, 0.32),
        'faience_blue': material('faience_blue', srgb((150, 196, 190)), 0.0, 0.3),
        'objects_east_faience_faded': material('objects_east_faience_faded', srgb((222, 222, 206)), 0.0, 0.45),
        'reed': material('reed', srgb((168, 140, 92)), 0.0, 0.85),
        'pottery': material('pottery', srgb((186, 150, 100)), 0.0, 0.7),
        'resin_black': material('resin_black', (0.018, 0.016, 0.014), 0.0, 0.25),
        'gilt': material('gilt', (0.78, 0.56, 0.26), 1.0, 0.42),
        'gilt_dark': material('gilt_dark', (0.36, 0.25, 0.11), 1.0, 0.55),
        'ebony': material('ebony', (0.03, 0.025, 0.02), 0.0, 0.4),
        'gesso_white': material('gesso_white', srgb((232, 226, 210)), 0.0, 0.8),
        'wood_red': material('wood_red', srgb((120, 70, 44)), 0.0, 0.7),
    }


def make_object(name, mesh, mats):
    arr = mesh.arrays()
    allV = np.concatenate([a[0] for a in arr.values()])
    lo, hi = allV.min(0), allV.max(0)
    origin = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])
    verts, faces, uvs, fmat, base = [], [], [], [], 0
    names = list(arr)
    for k, mt in enumerate(names):
        V, F, UV = arr[mt]
        verts.append(V - origin)
        faces.append(F + base)
        uvs.append(UV)
        fmat += [k] * len(F)
        base += len(V)
    V, F, UV = np.concatenate(verts), np.concatenate(faces), np.concatenate(uvs)
    me = bpy.data.meshes.new(name)
    me.from_pydata(V.tolist(), [], F.tolist())
    me.update()
    uvl = me.uv_layers.new(name='UVMap')
    loop_v = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', loop_v)
    uvl.data.foreach_set('uv', UV[loop_v].ravel())
    for mt in names:
        me.materials.append(mats[mt])
    me.polygons.foreach_set('material_index', fmat)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(50))
    me.validate()
    ob = bpy.data.objects.new(name, me)
    ob.location = origin.tolist()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def collisions(mine):
    """Triangle overlaps of each built node with the other groups' nodes and with the other built nodes."""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    ctx = []
    for g in ('couches', 'statues', 'chariots'):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(MODELS / f'{g}.glb'))
        ctx += [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    dg = bpy.context.evaluated_depsgraph_get()
    def tree(o):
        me = o.evaluated_get(dg).to_mesh()
        V = [o.matrix_world @ v.co for v in me.vertices]
        P = [tuple(p.vertices) for p in me.polygons]
        return BVHTree.FromPolygons(V, P)
    trees = {o.name: tree(o) for o in ctx}
    mt = {o.name: tree(o) for o in mine}
    hits = {}
    for a, ta in mt.items():
        for b, tb in list(trees.items()) + [(k, v) for k, v in mt.items() if k > a]:
            pairs = ta.overlap(tb)
            if pairs:
                ob = bpy.data.objects[a]
                me = ob.data
                pts = np.array([[*(ob.matrix_world @ me.polygons[i].center)] for i, _ in pairs])
                hits[f'{a} x {b}'] = dict(n=len(pairs), at=np.round(pts.mean(0), 3).tolist(),
                                          lo=np.round(pts.min(0), 3).tolist(), hi=np.round(pts.max(0), 3).tolist())
    for o in ctx:
        bpy.data.objects.remove(o)
    return hits


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    r = np.random.default_rng(1922)
    NODES['obj21'] = chest21()
    NODES['obj16'] = vase16()
    NODES['obj20'] = jar20()
    NODES['obj14'] = cup14()
    NODES['obj18'] = against_east_wall(bouquet18(r), 7.17, 8.0)
    NODES['obj17'] = against_east_wall(bouquet17(r), 6.70, 22.0)
    NODES['obj51'] = bouquet51(r)
    NODES['obj52'] = reed_pad52()
    NODES['obj26'] = basket_lid26()
    NODES.update(vases_north())
    NODES.update(pottery_jars())
    NODES['obj30'] = footstool30()
    NODES.update(south_end())
    mats = make_materials()
    total, report, obs = 0, {}, []
    for name in sorted(NODES, key=lambda s: int(s[3:])):
        ob = make_object(name, NODES[name], mats)
        obs.append(ob)
        t = NODES[name].tris()
        total += t
        V = NODES[name].verts()
        report[name] = dict(tris=t, min=np.round(V.min(0), 3).tolist(), max=np.round(V.max(0), 3).tolist(),
                            materials=[m.name for m in ob.data.materials], note=NOTES.get(name, ''))
    hits = collisions(obs) if '--no-check' not in sys.argv else {}
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_draco_mesh_compression_enable=True,
                              export_draco_mesh_compression_level=6, export_apply=True, export_yup=True,
                              export_image_format='AUTO', use_selection=True)
    (HERE / 'out').mkdir(exist_ok=True)
    (HERE / 'out' / 'nodes.json').write_text(json.dumps(dict(total_tris=total, glb_bytes=OUT.stat().st_size, overlaps=hits, nodes=report), indent=1))
    print('TOTAL TRIS', total, 'GLB', OUT, OUT.stat().st_size)
    for k, v in report.items():
        print(f'{k:8s} {v["tris"]:6d} {v["min"]} {v["max"]} {v["materials"]}')
    print('OVERLAPS', json.dumps(hits, indent=0))


if __name__ == '__main__':
    main()

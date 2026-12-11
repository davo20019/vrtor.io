"""Apollo 17's Rover, flag pole and experiments. Sizes: the Rover's from Boeing's LRV Operations Handbook (1971):
3.10 m long, wheelbase 2.29 m, wheel tracks 1.83 m apart, wheels 81.8 cm across and 23 cm wide. The experiments' from the ALSEP
handbook for Array E. Shapes drawn from the mission's photographs.
    blender -b --factory-startup -P props.py -- OUTDIR
"""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *   # noqa

out = sys.argv[sys.argv.index('--') + 1]
only = sys.argv[sys.argv.index('--') + 2:]
GOLD, AMBER = (0.62, 0.36, 0.10), (0.50, 0.22, 0.05)
BLACK, DARK, GREY, SILVER, WHITE, DULL = (0.025, 0.025, 0.027), (0.07, 0.07, 0.075), (0.30, 0.30, 0.30), (0.55, 0.55, 0.54), (0.72, 0.72, 0.69), (0.42, 0.41, 0.39)
RED = (0.34, 0.070, 0.040)
DUST = (0.14, 0.133, 0.122)


def want(n):
    return not only or n in only


# ---------------------------------------------------------------- the Rover
def wheel(m, c, side):
    with m.at(c):
        R, w = 0.409, 0.115
        # Woven piano wire, on the ground a band 23 cm wide, with a herringbone of titanium over half of it.
        prof = [(0.235, 0.06), (0.30, 0.118), (0.36, 0.122), (0.395, 0.095), (0.409, 0.05), (0.409, 0.0), (0.409, -0.05), (0.395, -0.095), (0.36, -0.122), (0.30, -0.118), (0.235, -0.06)]
        m.of(GREY, METAL)
        m.lathe(prof[::-1], axis=(1, 0, 0), n=72, colf=lambda i, k: (0.27, 0.265, 0.25) if (i + k) % 2 else (0.225, 0.22, 0.21))
        m.of((0.52, 0.51, 0.48), METAL)
        for k in range(32):
            a = 2 * math.pi * k / 32
            for s in (-1, 1):
                q = []
                for x, da in ((0.004, 0.0), (0.085, 0.085), (0.085, 0.145), (0.004, 0.06)):
                    r = R + 0.005 - (0.016 if x > 0.05 else 0)
                    q.append((s * x, r * math.sin(a + da), r * math.cos(a + da)))
                n = [(0, math.sin(a), math.cos(a))] * 4
                m.face(q if s < 0 else q[::-1], n)
        # The hub: a spun disc, its drive in the middle.
        m.of((0.48, 0.47, 0.43), METAL)
        for s in (-1, 1):
            m.lathe([(0.245, 0.06), (0.235, 0.075), (0.20, 0.04), (0.10, 0.03), (0.06, 0.09 if s == side else 0.05), (0.0, 0.09 if s == side else 0.05)], axis=(s, 0, 0), n=28)
        m.of(BLACK, PAINT)
        for k in range(2):
            m.box((side * 0.048, 0, 0), (0.01, 0.34, 0.03), rot(35 + 180 * k, 0, 0))


def fender(m, c, side, a0, a1, broken=False):
    with m.at(c):
        m.of(RED, PAINT)
        prof = [(-0.15, 0.415), (-0.145, 0.46), (-0.09, 0.492), (0.0, 0.50), (0.09, 0.492), (0.145, 0.46), (0.15, 0.415)]
        n = 16
        for k in range(n):
            t0, t1 = (math.radians(a0 + (a1 - a0) * (k + j) / n) for j in (0, 1))
            for (x0, r0), (x1, r1) in zip(prof, prof[1:]):
                q = [(x0, r0 * math.sin(t0), r0 * math.cos(t0)), (x1, r1 * math.sin(t0), r1 * math.cos(t0)), (x1, r1 * math.sin(t1), r1 * math.cos(t1)), (x0, r0 * math.sin(t1), r0 * math.cos(t1))]
                mid = V((0, math.sin((t0 + t1) / 2), math.cos((t0 + t1) / 2)))
                g = (V(q[1]) - V(q[0])).cross(V(q[2]) - V(q[0]))
                if g.dot(mid) < 0:
                    q.reverse()
                out_ = [V((0.35 * p[0] / 0.15, p[1], p[2])).normalized() for p in q]
                m.face(q, out_)
                m.face(q[::-1], [-w for w in out_[::-1]], (0.16, 0.05, 0.03))
        m.of((0.30, 0.08, 0.04), PAINT)
        for t in (0.3, 0.68):
            a = math.radians(a0 + (a1 - a0) * t)
            for x in (-0.1, 0.1):
                m.cyl((x, 0.49 * math.sin(a), 0.49 * math.cos(a)), (x * 0.5, 0.505 * math.sin(a), 0.505 * math.cos(a)), 0.012, n=6)


def rover(full):
    m = Mesh()
    WB, TR = 1.143, 0.915
    for sx in (-1, 1):
        for sz in (-1, 1):
            c = (sx * TR, 0.395, sz * WB)
            wheel(m, c, sx)
            fender(m, c, sx, *((-8, 158) if sz > 0 else (22, 188) if sx < 0 else (22, 146)))
            # Suspension: two triangular arms and the drive between chassis and hub.
            m.of(DULL, METAL)
            for dz in (-0.16, 0.16):
                m.cyl((sx * 0.42, 0.47, sz * 0.95 + dz), (sx * 0.78, 0.36, sz * WB), 0.018, n=6)
                m.cyl((sx * 0.42, 0.62, sz * 0.95 + dz), (sx * 0.78, 0.48, sz * WB), 0.018, n=6)
            m.of(DARK, METAL)
            m.cyl((sx * 0.66, 0.40, sz * WB), (sx * 0.80, 0.395, sz * WB), 0.085, n=12)
            m.cyl((sx * 0.5, 0.66, sz * 0.95), (sx * 0.74, 0.46, sz * (WB - 0.1)), 0.024, n=8)
    # The chassis: welded tube, hinged in three.
    m.of((0.45, 0.44, 0.41), METAL)
    for sx in (-1, 1):
        m.tube([(sx * 0.46, 0.54, -1.30), (sx * 0.46, 0.54, -0.72), (sx * 0.74, 0.52, -0.62), (sx * 0.74, 0.52, 0.62), (sx * 0.46, 0.54, 0.72), (sx * 0.46, 0.54, 1.42)], 0.032, n=8)
    for z in (-1.30, -0.72, -0.2, 0.2, 0.72, 1.42):
        w = 0.74 if abs(z) < 0.6 else 0.46
        m.cyl((-w, 0.53, z), (w, 0.53, z), 0.024, n=8)
    m.of(GREY, PAINT)
    m.box((0, 0.545, 0.0), (1.42, 0.02, 1.2))
    # Foot rests.
    m.of(SILVER, METAL)
    for sx in (-1, 1):
        m.box((sx * 0.40, 0.60, 0.70), (0.46, 0.015, 0.30), rot(-28, 0, 0))
    # The seats: webbing on a tube frame.
    for sx in (-1, 1):
        with m.at((sx * 0.40, 0, -0.12)):
            m.of(SILVER, METAL)
            for x in (-0.23, 0.23):
                m.tube([(x, 0.86, 0.28), (x, 0.86, -0.14), (x * 1.0, 1.38, -0.30)], 0.014, n=6)
                m.cyl((x, 0.55, 0.22), (x, 0.86, 0.2), 0.012, n=6)
                m.cyl((x, 0.55, -0.16), (x, 0.86, -0.12), 0.012, n=6)
            for y, z in ((0.86, 0.28), (1.38, -0.30)):
                m.cyl((-0.23, y, z), (0.23, y, z), 0.014, n=6)
            for k in range(4):
                m.of(WHITE if k % 2 else (0.55, 0.54, 0.49), PAINT)
                m.box((0, 0.865, 0.21 - k * 0.095), (0.47, 0.008, 0.065))
                t = 0.18 + k * 0.22
                m.box((0, 0.86 + 0.52 * t, -0.14 - 0.16 * t - 0.006), (0.47, 0.062, 0.008), rot(-17, 0, 0))
            for x in (-0.1, 0.1):
                m.of(WHITE, PAINT)
                m.box((x, 1.18, -0.246), (0.11, 0.36, 0.010), rot(-17, 0, 0))
            # Under the seats: bags.
            m.of((0.5, 0.49, 0.45), PAINT)
            m.box((0, 0.69, 0.02), (0.40, 0.22, 0.36), None, 0.03)
    # The armrest and the hand controller; the console on its post.
    m.of(SILVER, METAL)
    m.cyl((0.0, 0.55, 0.30), (0.0, 0.98, 0.40), 0.03, n=8)
    m.of(WHITE, PAINT)
    m.hull([(x, y, z) for x in (-0.19, 0.19) for y, z in ((0.92, 0.50), (0.88, 0.30), (1.16, 0.34), (1.20, 0.46), (1.05, 0.56))])
    m.of(DARK, PAINT)
    m.face([(-0.17, 0.90, 0.292), (0.17, 0.90, 0.292), (0.17, 1.15, 0.333), (-0.17, 1.15, 0.333)][::-1])
    m.of(SILVER, METAL)
    for i in range(3):
        for j in range(2):
            m.cyl((-0.10 + 0.1 * i, 0.97 + j * 0.10, 0.30), (-0.10 + 0.1 * i, 0.97 + j * 0.10, 0.297), 0.034, n=12)
    m.of(DARK, PAINT)
    m.box((0, 0.86, 0.04), (0.10, 0.05, 0.34))
    m.cyl((0, 0.88, 0.14), (0, 0.99, 0.15), 0.013, n=6)
    m.cyl((-0.06, 0.99, 0.15), (0.06, 0.99, 0.15), 0.016, n=8)
    # Forward: batteries under white blankets, their radiators, the steering boxes.
    m.of(WHITE, FOIL)
    m.hull([(x, y, z) for x in (-0.44, 0.44) for y, z in ((0.50, 0.80), (0.50, 1.40), (0.72, 1.36), (0.74, 0.84))])
    m.of(GOLD, FOIL)
    m.box((0.0, 0.52, 1.42), (0.84, 0.24, 0.10), None, 0.03)
    m.of(SILVER, METAL)
    for x in (-0.26, 0.26):
        m.box((x, 0.755, 1.10), (0.40, 0.03, 0.42), rot(2, 0, 0), 0.01)
    m.of(WHITE, PAINT)
    m.box((0.03, 0.80, 0.86), (0.26, 0.12, 0.16), None, 0.02)
    if full:
        # The communications relay, its camera on the right, the umbrella dish on the left, the low-gain aerial.
        m.of(WHITE, FOIL)
        m.box((0.0, 0.86, 1.38), (0.56, 0.30, 0.20), None, 0.03)
        m.of(GOLD, FOIL)
        m.box((0.0, 0.70, 1.45), (0.62, 0.18, 0.14), None, 0.03)
        m.of(SILVER, METAL)
        m.cyl((0.42, 0.6, 1.34), (0.42, 1.06, 1.36), 0.022, n=8)
        m.of(GOLD, FOIL)
        m.box((0.42, 1.14, 1.36), (0.13, 0.16, 0.14), None, 0.02)
        m.box((0.42, 1.27, 1.40), (0.15, 0.13, 0.40), None, 0.02)
        m.of(WHITE, PAINT)
        m.lathe([(0.04, 0.0), (0.062, 0.12), (0.060, 0.12), (0.0, 0.03)], a=(0.42, 1.27, 1.60), axis=(0, 0, 1), n=14)
        m.of(BLACK, GLASS)
        m.lathe([(0.04, 0.05), (0, 0.05)], a=(0.42, 1.27, 1.60), axis=(0, 0, 1), n=14)
        m.of(SILVER, METAL)
        m.tube([(-0.42, 0.56, 1.34), (-0.42, 1.75, 1.30), (-0.42, 2.00, 1.30)], 0.024, n=8)
        m.cyl((-0.42, 1.2, 1.31), (-0.22, 0.62, 1.30), 0.012, n=6)
        # Mesh of gold-plated wire on ribs, 97 cm across, aimed up at the Earth (the Rover parks facing it, or near).
        with m.at((-0.42, 2.06, 1.30), rot(44, 0, 0)):
            ribs, prof = 16, [(0.02, 0.0), (0.16, 0.026), (0.30, 0.085), (0.40, 0.15), (0.485, 0.22)]
            m.of((0.36, 0.24, 0.12), METAL)
            m.lathe(prof, n=ribs, two=True, colf=lambda i, k: (0.27, 0.15, 0.085) if i % 2 else (0.23, 0.125, 0.07))
            m.of((0.50, 0.42, 0.28), METAL)
            for k in range(ribs):
                t = 2 * math.pi * k / ribs
                pts = [(r * math.sin(t), h + 0.005, r * math.cos(t)) for r, h in prof]
                m.tube(pts, 0.006, n=4)
            m.of(SILVER, METAL)
            m.cyl((0, 0, 0), (0, 0.42, 0), 0.016, n=8)
            m.of(DARK, PAINT)
            m.cyl((0, 0.42, 0), (0, 0.50, 0), 0.06, n=12)
            m.of(WHITE, PAINT)
            m.box((0, 0.56, 0), (0.1, 0.06, 0.1))
        m.of(SILVER, METAL)
        m.cyl((0.02, 0.9, 0.9), (0.02, 1.75, 0.92), 0.013, n=6)
        m.of(WHITE, PAINT)
        m.cyl((0.02, 1.75, 0.92), (0.02, 1.95, 0.93), 0.035, n=10)
        # Aft: the pallet, its gate of tools, bags, the rake and the scoop.
        m.of((0.45, 0.44, 0.41), METAL)
        m.box((0, 0.62, -1.02), (0.98, 0.04, 0.62))
        for x in (-0.48, 0.48):
            m.cyl((x, 0.62, -1.28), (x, 1.22, -1.30), 0.015, n=6)
        for y in (0.82, 1.02, 1.22):
            m.cyl((-0.48, y, -1.29), (0.48, y, -1.29), 0.013, n=6)
        m.of(WHITE, PAINT)
        m.box((-0.25, 0.80, -1.00), (0.42, 0.32, 0.36), None, 0.03)
        m.box((0.28, 0.76, -0.98), (0.34, 0.26, 0.40), None, 0.03)
        m.of((0.55, 0.53, 0.47), PAINT)
        m.box((-0.28, 1.04, -1.36), (0.30, 0.36, 0.10), rot(4, 0, 0), 0.03)
        m.box((0.20, 1.00, -1.36), (0.28, 0.34, 0.10), rot(4, 0, 0), 0.03)
        m.of(SILVER, METAL)
        for x, y in ((-0.06, 1.62), (0.02, 1.55), (0.38, 1.60)):
            m.cyl((x, 0.7, -1.33), (x + 0.04, y, -1.38), 0.011, n=6)
        m.of(GREY, METAL)
        m.box((0.42, 1.64, -1.40), (0.22, 0.10, 0.06), rot(20, 0, 0), 0.01)
        # The mended fender: four maps, taped together and clamped on.
        m.of((0.70, 0.68, 0.60), PAINT)
        c = V((0.915, 0.395, -1.143))
        for k in range(4):
            t0, t1 = math.radians(143 + k * 10), math.radians(143 + (k + 1) * 10)
            q = [c + V((x, 0.515 * math.sin(t), 0.515 * math.cos(t))) for x, t in ((-0.16, t0), (0.16, t0), (0.16, t1), (-0.16, t1))]
            m.face(q)
            m.face(q[::-1])
    return m


if want('rover'):
    rover(True).save(os.path.join(out, 'rover.bin'), rays=32, reach=1.2)

# ---------------------------------------------------------------- the flag's pole (its cloth is the app's)
if want('pole'):
    m = Mesh()
    m.of((0.50, 0.40, 0.22), METAL)
    m.cyl((0, -0.2, 0), (0, 2.16, 0), 0.0135, n=8)
    m.cyl((0, 2.16, 0), (0, 2.18, 0), 0.02, n=8)
    m.cyl((0, 2.15, 0), (1.54, 2.15, 0), 0.0095, n=8)
    m.save(os.path.join(out, 'pole.bin'), rays=8, reach=0.3)

# ---------------------------------------------------------------- the experiments
if want('alsep'):
    import json as _json
    # Where each stands, east and north of the central station (Haase et al. 2019).
    AT = {'CS': (0, 0), 'RTG': (3.0, 1.5), 'LEAM': (6.5, -5.4), 'LACE': (12.5, 5.2), 'LSG': (-8.3, 3.7), 'LSP': (-8.0, 8.2), 'HFE': (1.4, 9.5), 'GM': (0.7, -9.7)}
    for name in AT:
        m = Mesh()
        if name == 'CS':
            m.of(WHITE, PAINT)
            m.box((0, 0.18, 0), (0.64, 0.14, 0.64), None, 0.01)
            m.of(GOLD, FOIL)
            m.box((0, 0.10, 0), (0.60, 0.10, 0.60), None, 0.02)
            m.of(SILVER, FOIL)
            for x in (-1, 1):
                m.plate([(x * 0.33, 0.25, -0.32), (x * 0.33, 0.25, 0.32), (x * 0.33, 0.92, 0.32), (x * 0.33, 0.92, -0.32)], 0.01)
            m.of(WHITE, PAINT)
            m.box((0, 0.93, 0), (0.72, 0.02, 0.70))
            for sx in (-1, 1):
                for sz in (-1, 1):
                    m.cyl((sx * 0.30, 0.2, sz * 0.30), (sx * 0.30, 0.93, sz * 0.30), 0.008, n=6)
            m.cyl((0.1, 0.93, 0.1), (0.1, 1.30, 0.1), 0.02, n=8)
            m.of(WHITE, PAINT)
            m.box((0.1, 1.34, 0.1), (0.12, 0.10, 0.12))
            with m.at((0.1, 1.40, 0.1), rot(0, 0, 0) @ rot(40, 240, 0)):
                m.cyl((0, 0, 0), (0, 0.58, 0), 0.019, n=10)
        if name == 'RTG':
            m.of(DARK, PAINT)
            m.cyl((0, 0.06, 0), (0, 0.50, 0), 0.09, n=14)
            for k in range(8):
                with m.at((0, 0, 0), rot(0, 45 * k, 0)):
                    m.box((0.15, 0.29, 0), (0.14, 0.40, 0.012))
            m.of(SILVER, METAL)
            m.box((0, 0.03, 0), (0.5, 0.04, 0.5), None, 0.01)
        if name == 'LEAM':
            m.of(WHITE, PAINT)
            m.box((0, 0.36, 0), (0.28, 0.28, 0.28), None, 0.01)
            m.of(GOLD, FOIL)
            m.box((0, 0.20, 0), (0.24, 0.06, 0.24))
            m.of(SILVER, METAL)
            for k in range(4):
                a = math.radians(45 + 90 * k)
                m.cyl((0.1 * math.cos(a), 0.2, 0.1 * math.sin(a)), (0.2 * math.cos(a), 0, 0.2 * math.sin(a)), 0.01, n=6)
        if name == 'LACE':
            m.of(WHITE, PAINT)
            m.box((0, 0.17, 0), (0.18, 0.34, 0.32), None, 0.01)
            m.of(GOLD, FOIL)
            m.box((0, 0.36, 0), (0.17, 0.04, 0.30))
        if name == 'LSG':
            m.of(WHITE, PAINT)
            m.cyl((0, 0.10, 0), (0, 0.44, 0), 0.14, n=18)
            m.cyl((0, 0.44, 0), (0, 0.46, 0), 0.10, n=18)
            m.of(GOLD, FOIL)
            m.cyl((0, 0.04, 0), (0, 0.12, 0), 0.145, n=18)
            m.of(SILVER, METAL)
            m.cyl((0, 0.46, 0), (0, 0.78, 0), 0.008, n=6)
            m.of(WHITE, PAINT)
            m.cyl((0, 0.78, 0), (0, 0.80, 0), 0.20, n=20)
        if name == 'LSP':
            m.of(SILVER, METAL)
            m.cyl((0, 0, 0), (0, 0.9, 0), 0.008, n=6)
            m.cyl((0, 0.9, 0), (0.05, 1.5, 0), 0.005, n=5)
        if name == 'HFE':
            m.of(WHITE, PAINT)
            m.box((0, 0.14, 0), (0.26, 0.24, 0.24), None, 0.01)
            m.of((0.6, 0.6, 0.6), METAL)
            m.box((0, 0.27, 0), (0.24, 0.02, 0.22))
            for x in (-5.2, 5.4):
                m.of((0.55, 0.45, 0.28), PAINT)
                m.cyl((x, -0.1, 1.0), (x, 0.55, 1.0), 0.014, n=8)
        if name == 'GM':
            m.of(WHITE, PAINT)
            m.box((0, 0.10, 0), (0.20, 0.18, 0.16), None, 0.01)
            m.of((0.8, 0.15, 0.05), PAINT)
            m.cyl((0.1, 0, 0.1), (0.1, 0.9, 0.1), 0.006, n=5)
        if name == 'CS':
            # The ribbon cables, lying on the ground to each instrument.
            rng = random.Random(3)
            m.of((0.62, 0.50, 0.30), PAINT)
            for k, (x, z) in AT.items():
                if k == 'CS':
                    continue
                n = 14
                pts = []
                px, pz = -z, x
                L = math.hypot(x, z)
                ph = rng.uniform(0, 6)
                for i in range(n + 1):
                    t = i / n
                    o = math.sin(t * math.pi) * (0.6 * math.sin(t * 5 + ph) + 0.25 * math.sin(t * 13 + ph))
                    pts.append(V((x * t + px / L * o, 0.0, z * t + pz / L * o)))
                m.cables = getattr(m, 'cables', []) + [[(round(p.x, 2), round(p.z, 2)) for p in pts]]
            _json.dump(m.cables, open(os.path.join(out, 'cables.json'), 'w'))
        m.save(os.path.join(out, f'alsep-{name.lower()}.bin'), rays=24, reach=0.8)


# ---------------------------------------------------------------- the gnomon: a staff that hangs plumb on a tripod, with a scale of greys and colours for the pictures
if want('gnomon'):
    m = Mesh()
    m.of(SILVER, METAL)
    for k in range(3):
        a = math.radians(30 + 120 * k)
        m.cyl((0, 0.31, 0), (0.22 * math.cos(a), 0, 0.22 * math.sin(a)), 0.005, n=6)
    for k in range(6):
        g = 0.75 if k % 2 else 0.35
        m.of((g, g, g), PAINT)
        m.cyl((0, 0.31 + k * 0.05, 0), (0, 0.36 + k * 0.05, 0), 0.009, n=8)
    m.of(GREY, METAL)
    m.cyl((0, 0.31, 0), (0, 0.06, 0), 0.016, n=8)
    for k, c in enumerate([(0.05, 0.12, 0.5), (0.6, 0.12, 0.04), (0.1, 0.35, 0.1), (0.75, 0.75, 0.75), (0.4, 0.4, 0.4), (0.18, 0.18, 0.18), (0.75, 0.75, 0.75)]):
        m.of(c, PAINT)
        m.box((0.085, 0.27 - k * 0.032, 0.05), (0.07, 0.031, 0.004), rot(-18, 0, 0))
    m.save(os.path.join(out, 'gnomon.bin'), rays=12, reach=0.4)

"""The Lunar Roving Vehicle, in the parts that move (spec.md says where each size comes from): Boeing's LRV Operations Handbook
(LS006-002-2H, 1971) gives the sizes, its side and top drawings the crew station's and the fenders'. What
it's dressed in is from the mission's photographs: AS17-134-20421 (left side, scaled on the wheels), AS17-140-21409 (front),
AS17-143-21933 and AS17-137-20979 (back), AS17-147-22526 (front right), AS17-146-22296 (left, close).
The app drives it (apps/taurus/src/rover.js), which reads the sizes it needs from the head of the file.
    blender -b --factory-startup -P rover.py -- OUTDIR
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
FENDER, FENDER2 = (0.27, 0.092, 0.045), (0.13, 0.045, 0.025)
ALU, SPUN, TUBE, CREAM, OLIVE = (0.50, 0.50, 0.48), (0.60, 0.59, 0.56), (0.66, 0.66, 0.63), (0.62, 0.60, 0.54), (0.20, 0.21, 0.15)
BLANKET, ORANGE, BLUE = (0.66, 0.66, 0.64), (0.55, 0.20, 0.05), (0.055, 0.085, 0.125)

# Where things turn and slide. x right, y up, z forward; the ground under its middle at 0, 0, 0.
WB, TR = 1.143, 0.915          # half the wheelbase (90 in), half the track (72 in)
HUB, R = 0.395, 0.409          # the wheels' middles, a little squashed, and their size (32.2 in across)
PIN = 0.80                     # the pivots the wheels steer about
ARM_IN, ARM_OUT = 0.475, 0.775  # the suspension arms, chassis to wheel
LOW_IN, LOW_OUT, UP_IN, UP_OUT = 0.37, 0.29, 0.53, 0.50
DECK = 0.468                   # the top of the chassis
ROD = ((0.22, 0.40, 0.23), (0.735, 0.375, 0.17))     # a steering rod: its ends, the last inward of the wheel
DAMP = ((0.47, 0.60, 0.06), (0.68, 0.325, 0.02))     # a damper
GRIP = (0.0, 0.865, 0.08)      # where the hand controller pivots
# Corner k: 0 front left, 1 front right, 2 rear left, 3 rear right.
WHEEL, KNUCKLE, LOWER, UPPER, RODS, DAMPER, STICK = 1, 5, 9, 13, 17, 21, 25


def wheel(m, c, side):
    with m.at(c):
        R = 0.409
        # Woven piano wire, on the ground a band 23 cm wide.
        prof = [(0.268, 0.070), (0.290, 0.096), (0.325, 0.112), (0.358, 0.114), (0.383, 0.100), (0.400, 0.070), (0.408, 0.035), (0.409, 0.0)]
        prof = prof + [(r, -x) for r, x in prof[-2::-1]]
        arc = [0]
        for (r0, x0), (r1, x1) in zip(prof, prof[1:]):
            arc.append(arc[-1] + math.hypot(r1 - r0, x1 - x0))
        m.of((0.46, 0.465, 0.47), METAL)

        def lay(p, q):
            t, u = math.atan2(p.y, p.z), math.atan2(q.y, q.z)
            t += 2 * math.pi * round((u - t) / (2 * math.pi))
            i = min(range(len(prof)), key=lambda k: abs(prof[k][1] - p.x) + abs(prof[k][0] - math.hypot(p.y, p.z)))
            return (t / (2 * math.pi) * 40, arc[i] / 0.066)
        m.skinned(MESH, lay)
        m.lathe(prof[::-1], axis=(1, 0, 0), n=64)
        # Titanium treads in a herringbone over half of it, their ends bent down over the shoulders.
        m.of((0.50, 0.50, 0.485), METAL)
        for k in range(32):
            a = 2 * math.pi * k / 32
            for s in (-1, 1):
                rows = [(0.003, R + 0.003, 0.0), (0.040, 0.4095, 0.085), (0.075, 0.4005, 0.155), (0.103, 0.3855, 0.205), (0.1165, 0.362, 0.220)]
                P = [[(s * x, r * math.sin(a + da + w), r * math.cos(a + da + w)) for w in (0.0, 0.058)] for x, r, da in rows]
                m.sheet(P, out=(s * 0.3, math.sin(a), math.cos(a)))
        # Inside the wire: a stiff hoop. Then the hub: a dish of spun aluminium, the motor's cap in the middle.
        o = side
        m.of((0.50, 0.49, 0.46), METAL)
        m.lathe([(0.268, 0.070), (0.262, 0.094), (0.252, 0.096), (0.246, 0.060), (0.243, 0.028)], axis=(o, 0, 0), n=40)
        m.of(SPUN, METAL)
        m.lathe([(0.243, 0.028), (0.235, 0.022), (0.16, 0.010), (0.085, 0.004), (0.080, 0.018), (0.066, 0.030)], axis=(o, 0, 0), n=40, colf=lambda i, k: tuple(x * (1.0 + 0.10 * math.sin(k * 2.1) * (i % 2)) for x in SPUN))
        m.of(DARK, METAL)
        m.lathe([(0.066, 0.030), (0.052, 0.034)], axis=(o, 0, 0), n=20)
        m.of(SPUN, METAL)
        m.lathe([(0.052, 0.034), (0.040, 0.040), (0.038, 0.085), (0.032, 0.092), (0.0, 0.092)], axis=(o, 0, 0), n=20)
        for k in range(8):
            t = k * math.pi / 4
            m.of(GREY, METAL)
            m.cyl((o * 0.026, 0.073 * math.sin(t), 0.073 * math.cos(t)), (o * 0.033, 0.073 * math.sin(t), 0.073 * math.cos(t)), 0.006, n=6)
        for k in range(2):
            t = math.radians(40 + 180 * k + 25 * c[2])
            q = []
            for r, w in ((0.092, -0.016), (0.092, 0.016), (0.228, 0.013), (0.228, -0.013)):
                q.append(V((o * (0.008 + 0.016 * (r - 0.092) / 0.136), r * math.sin(t) + w * math.cos(t), r * math.cos(t) - w * math.sin(t))))
            m.of((0.05, 0.05, 0.05), PAINT)
            m.face(q if (q[1] - q[0]).cross(q[2] - q[0]).x * o > 0 else q[::-1])
        # Its inner side: a dark bowl, and the motor.
        m.of((0.20, 0.20, 0.195), METAL)
        m.lathe([(0.268, 0.070), (0.245, 0.066), (0.20, 0.0), (0.12, -0.012), (0.12, 0.05), (0.0, 0.05)], axis=(-o, 0, 0), n=28)
        m.of(DULL, METAL)
        m.cyl((-o * 0.03, 0, 0), (-o * 0.20, 0, 0), 0.082, n=18)
        for k in range(4):
            m.ring((-o * (0.07 + 0.03 * k), 0, 0), (1, 0, 0), 0.082, 0.006, 18, 5)


# Over the inner four fifths of a wheel (the top drawing), 5 cm clear of it (the side one): x outward, and how far from the hub.
OVER = [(-0.140, 0.405), (-0.138, 0.428), (-0.126, 0.447), (-0.098, 0.459), (-0.060, 0.4635), (-0.020, 0.464), (0.025, 0.462), (0.058, 0.455), (0.077, 0.444), (0.085, 0.430)]
MID = -0.0275


def fender(m, c, side, a0, a1, decal=None, flap=False):
    """Dyed fibreglass over a wheel, and turning with it, from a0 to a1 degrees (0 ahead, 90 above)."""
    with m.at(c):
        n = round((a1 - a0) / 6)

        def strip(b0, b1, k, lift):
            return [[(side * x * (1 + lift), (r + lift) * math.sin(t), (r + lift) * math.cos(t)) for x, r in OVER] for t in (math.radians(b0 + (b1 - b0) * i / k) for i in range(k + 1))]
        P = strip(a0, a1, n, 0)
        mid = math.radians((a0 + a1) / 2)
        m.of(FENDER, PAINT)
        m.sheet(P, out=(0, math.sin(mid), math.cos(mid)))
        m.of(FENDER2, PAINT)
        m.sheet(strip(a0, a1, n, -0.004), out=(0, -math.sin(mid), -math.cos(mid)))
        # Beads along its edges and across its ends, and the laps of the parts that slid over each other in the stowed Rover.
        for j in (0, -1):
            m.tube([p[j] for p in P], 0.0065, n=6)
        for i in (0, -1):
            m.tube(P[i], 0.0065, n=6)
        m.of(tuple(x * 0.82 for x in FENDER), PAINT)
        for t in (0.27, 0.72):
            b = a0 + (a1 - a0) * t
            m.sheet(strip(b - 2.2, b + 2.2, 2, 0.005), out=(0, math.sin(math.radians(b)), math.cos(math.radians(b))))
            for x in (-0.105, 0.05):
                q = math.radians(b)
                m.cyl((side * x, 0.456 * math.sin(q), 0.456 * math.cos(q)), (side * x, 0.472 * math.sin(q), 0.472 * math.cos(q)), 0.010, n=8)
        if decal is not None:
            m.of((0.78, 0.77, 0.73), PAINT)
            b0, b1 = decal
            m.skinned(SIGN, lambda p, q: (0.5 + (-1 if b0 < 90 else 1) * (p.x - side * MID) / 0.15, 0.555 * abs(math.degrees(math.atan2(p.y, p.z)) % 360 - (b1 if b0 < 90 else b0)) / (b1 - b0)))
            G = [[(x + side * MID, 0.4685 * math.sin(math.radians(b)), 0.4685 * math.cos(math.radians(b))) for x in ((-0.075, 0.075) if b0 < 90 else (0.075, -0.075))] for b in (b0, (b0 + b1) / 2, b1)]
            q = math.radians((b0 + b1) / 2)
            m.sheet(G, out=(0, math.sin(q), math.cos(q)))
        if flap:
            t = math.radians(a1)
            e = V((side * MID, 0.455 * math.sin(t), 0.455 * math.cos(t)))
            m.of(BLACK, CLOTH)
            m.plate([e + V((-0.10, 0.02, 0)), e + V((0.10, 0.02, 0)), e + V((0.095, -0.10, 0.015)), e + V((-0.095, -0.10, 0.015))], 0.008)
        # What holds it up: struts from the drive.
        m.of(DULL, METAL)
        for t in (58, 82 if a1 < 120 else 122):
            t = math.radians(t)
            m.tube([(side * -0.155, 0.05 * math.sin(t), 0.05 * math.cos(t)), (side * -0.150, 0.395 * math.sin(t), 0.395 * math.cos(t)), (side * -0.10, 0.452 * math.sin(t), 0.452 * math.cos(t))], 0.009, n=6)


def bag(m, c, s, r=None, col=None, kind=CLOTH, bulge=0.07, lid=True):
    """A stuffed cloth bag: a box with soft corners and swollen sides."""
    n = 9
    with m.at(c, r):
        m.of(col or CREAM, kind)

        def at(u, v, ax, sg):
            p = [0, 0, 0]
            p[ax], p[(ax + 1) % 3], p[(ax + 2) % 3] = sg, u, v
            q = [x * (1 - 0.20 * ((p[(k + 1) % 3] ** 2 + p[(k + 2) % 3] ** 2) / 2) ** 2 * 0.5) for k, x in enumerate(p)]
            return tuple(q[k] * s[k] / 2 * (1 + (bulge * (1 - p[(k + 1) % 3] ** 2) * (1 - p[(k + 2) % 3] ** 2))) for k in range(3))
        for ax in range(3):
            for sg in (-1, 1):
                P = [[at(-1 + 2 * i / (n - 1), -1 + 2 * j / (n - 1), ax, sg) for j in range(n)] for i in range(n)]
                o = [0, 0, 0]
                o[ax] = sg
                m.sheet(P, out=o)
        if lid:
            x, y, z = (k / 2 for k in s)
            m.of(tuple(0.75 * k for k in (col or CREAM)), CLOTH)
            for sx in (-0.5, 0.5):
                m.tube([(sx * x, -y * 0.9, z * 1.06), (sx * x, y * 0.85, z * 1.06), (sx * x, y * 1.02, z * 0.6)], 0.008, n=5)


def strap(m, pts, w, col, across, kind=CLOTH, layer=WEAVE):
    """A flat strap through some points, w wide along `across`."""
    a = V(across).normalized() * w / 2
    m.of(col, kind)
    m.skinned(layer, lambda p, q: (p.x * 8, p.y * 8 + p.z * 3))
    m.sheet([[V(p) - a, V(p) + a] for p in pts], two=True)


RIM = [(0.030, 0.0), (0.10, 0.010), (0.20, 0.040), (0.30, 0.088), (0.40, 0.155), (0.49, 0.235)]
RIBS = 12


def dish():
    """The umbrella: ribs, the feed on its stalk, the sight the crew aimed it by. It looks up its own y."""
    m = Mesh()
    m.of((0.50, 0.47, 0.42), METAL)
    for k in range(RIBS):
        t = 2 * math.pi * k / RIBS
        m.tube([(r * math.sin(t), h - 0.006, r * math.cos(t)) for r, h in RIM], 0.005, n=5)
    m.of(SILVER, METAL)
    m.lathe([(0.0, -0.06), (0.045, -0.06), (0.055, -0.02), (0.055, 0.015), (0.03, 0.03), (0.014, 0.03), (0.012, 0.40), (0.0, 0.40)], n=16)
    for k in range(4):
        t = 2 * math.pi * k / 4 + 0.4
        m.cyl((0.13 * math.sin(t), 0.018, 0.13 * math.cos(t)), (0, 0.15, 0), 0.005, n=5)
    m.of((0.62, 0.38, 0.10), FOIL)
    m.lathe([(0.0, 0.38), (0.055, 0.38), (0.055, 0.386), (0.018, 0.39), (0.018, 0.46), (0.0, 0.465)], n=18)
    for k in range(5):
        m.ring((0, 0.395 + 0.014 * k, 0), (0, 1, 0), 0.030, 0.0035, 16, 5)
    m.of((0.03, 0.03, 0.032), PAINT)
    m.cyl((0.09, 0.02, 0.02), (0.11, 0.17, 0.03), 0.036, 0.042, n=14)
    m.of(BLANKET, PAINT)
    m.sphere((0, -0.09, 0), 0.045, 12)
    m.box((0.04, 0.05, -0.04), (0.05, 0.06, 0.05), bevel=0.008)
    return m


def veil():
    """Its gold-plated netting, pulled in a curve between the ribs' ends."""
    m = Mesh()
    m.of((0.44, 0.33, 0.245), PAINT)
    for k in range(RIBS):
        t0 = 2 * math.pi * k / RIBS
        w = 2 * math.pi / RIBS
        P = []
        for r, h in RIM:
            row = []
            for j in range(6):
                u = j / 5
                a, b = [V((r * math.sin(t), h, r * math.cos(t))) for t in (t0, t0 + w)]
                p = a.lerp(b, u)
                pull = 1 - 0.13 * 4 * u * (1 - u) * (r / 0.49) ** 4
                row.append(V((p.x * pull, p.y * pull, p.z * pull)))
            P.append(row)
        m.sheet(P, out=(0, 1, 0))
    return m


for name_, make in (('dish', dish), ('veil', veil)):
    if not only or name_ in only:
        make().save(os.path.join(out, f'{name_}.bin'), rays=32, reach=1.2)
if only and 'rover' not in only:
    sys.exit()

m = Mesh()
# ---------------------------------------------------------------- the wheels, and what carries them
for k in range(4):
    sx, sz = (-1, 1)[k % 2], (1, -1)[k // 2]
    c, pz = (sx * TR, HUB, sz * WB), sz * WB
    m.part = WHEEL + k
    wheel(m, c, sx)
    m.part = KNUCKLE + k
    # The right rear lost its end: Cernan's hammer caught it on the first day.
    fender(m, c, sx, *((13, 203, (16, 31), True) if sz > 0 else (-15, 184, (168, 183)) if sx < 0 else (-15, 106)))
    m.of(DARK, METAL)
    m.cyl((sx * 0.745, HUB, pz), (sx * 0.885, HUB, pz), 0.085, n=16)
    m.of(DULL, METAL)
    m.cyl((sx * 0.785, 0.275, pz), (sx * 0.785, 0.515, pz), 0.026, n=10)
    m.box((sx * 0.765, 0.375, pz - sz * 0.085), (0.03, 0.022, 0.19), rot(0, -sx * sz * 14, 0))
    if k == 3:
        # The mended fender: four maps taped together and clamped on where the end had been, standing straight out behind
        c = V((TR + MID, HUB, -WB))
        edge = [c + V((0, 0.476 * math.sin(math.radians(a)), 0.476 * math.cos(math.radians(a)))) for a in (84, 96, 108)]
        way = (edge[2] - edge[1]).normalized()
        line = edge + [edge[2] + way * 0.10 + V((0, -0.004, 0)), edge[2] + way * 0.22 + V((0, -0.022, 0)), edge[2] + way * 0.34 + V((0, -0.065, 0)), edge[2] + way * 0.43 + V((0, -0.12, 0))]
        run = [0]
        for a, b in zip(line, line[1:]):
            run.append(run[-1] + (b - a).length)
        for s in (1, -1):
            m.of((0.80, 0.79, 0.74) if s > 0 else (0.50, 0.49, 0.45), PAINT)
            m.skinned(MAPS, lambda p, q: ((p.x - c.x) / 0.37 + 0.5, min(run, key=lambda d: abs((line[run.index(d)] - V((c.x, p.y + 0.018 * ((p.x - c.x) / 0.185) ** 2 * (run.index(d) / 6), p.z))).length)) / run[-1]))
            m.sheet([[p + V((x, -0.018 * (x / 0.185) ** 2 * (i / 6) - (0.003 if s < 0 else 0), 0)) for x in (-0.185, -0.12, -0.06, 0, 0.06, 0.12, 0.185)] for i, p in enumerate(line)], out=(0, s, -0.3 * s))
        # The clamps, off the optical sight's lamps in the cabin.
        for s in (-1, 1):
            with m.at(c + V((s * 0.110, 0.468, -0.05))):
                m.of((0.06, 0.06, 0.062), METAL)
                m.box((s * 0.004, 0.0, 0), (0.05, 0.055, 0.03), bevel=0.006)
                m.cyl((0, 0.02, 0), (0, 0.075, 0), 0.008, n=8)
                m.cyl((-0.03, 0.075, 0.0), (0.03, 0.075, 0.0), 0.006, n=6)
                m.cyl((s * 0.02, -0.05, 0), (s * 0.02, -0.01, 0), 0.012, n=8)
    # The arms: two triangles of tube, one over the other.
    for part, y0, y1 in ((LOWER, LOW_IN, LOW_OUT), (UPPER, UP_IN, UP_OUT)):
        m.part = part + k
        m.of(DULL, METAL)
        for dz in (-0.20, 0.20):
            m.cyl((sx * ARM_IN, y0, pz + dz), (sx * ARM_OUT, y1, pz), 0.016, n=8)
        m.cyl((sx * ARM_IN, y0, pz - 0.215), (sx * ARM_IN, y0, pz + 0.215), 0.02, n=8)
        m.sphere((sx * ARM_OUT, y1, pz), 0.026, n=10)
    m.part = RODS + k
    m.of(SILVER, METAL)
    (ax, ay, az), (bx, by, bz) = ROD
    m.cyl((sx * ax, ay, pz - sz * az), (sx * bx, by, pz - sz * bz), 0.010, n=8)
    m.part = DAMPER + k
    (ax, ay, az), (bx, by, bz) = DAMP
    a, b = V((sx * ax, ay, pz + sz * az)), V((sx * bx, by, pz + sz * bz))
    m.of(SILVER, METAL)
    m.cyl(a, b, 0.012, n=8)
    m.of(DARK, METAL)
    m.cyl(a, a.lerp(b, 0.55), 0.021, n=10)

m.part = 0
# ---------------------------------------------------------------- the chassis: welded tube, hinged in three
m.of(TUBE, METAL)
for sx in (-1, 1):
    m.box((sx * 0.70, 0.43, 0.005), (0.05, 0.076, 1.34), None, 0.006)
    m.box((sx * 0.445, 0.43, 1.045), (0.056, 0.076, 0.74), None, 0.006)
    m.box((sx * 0.445, 0.43, -1.05), (0.056, 0.076, 0.77), None, 0.006)
    # The hinges it folded at.
    for z in (0.676, -0.665):
        m.cyl((sx * 0.41, 0.475, z), (sx * 0.49, 0.475, z), 0.022, n=10)
    for sz in (-1, 1):
        for dz in (-0.2, 0.2):
            m.box((sx * 0.470, 0.49, sz * WB + dz), (0.022, 0.12, 0.03))
            m.box((sx * 0.470, 0.385, sz * WB + dz), (0.022, 0.07, 0.03))
        m.box((sx * 0.465, 0.55, sz * (WB + 0.06)), (0.03, 0.12, 0.04))
for z, w in ((-1.42, 0.445), (-1.0, 0.445), (-0.665, 0.70), (0.0, 0.70), (0.676, 0.70), (1.0, 0.445), (1.40, 0.445)):
    m.cyl((-w, 0.43, z), (w, 0.43, z), 0.026, n=8)
m.cyl((0, 0.43, -1.42), (0, 0.43, 1.40), 0.024, n=8)
# The steering motors, one at each end.
m.of(DARK, METAL)
for sz in (-1, 1):
    m.cyl((-0.10, 0.40, sz * (WB - 0.23)), (0.10, 0.40, sz * (WB - 0.23)), 0.045, n=12)
    m.box((0, 0.40, sz * (WB - 0.23)), (0.46, 0.02, 0.05))
# The floor: beaded aluminium.
m.of((0.40, 0.40, 0.39), METAL).skinned(FLOOR, lambda p, q: (p.x * 2.0, p.z))
for sx in (-1, 1):
    m.face([(sx * 0.03, 0.469, -0.655), (sx * 0.03, 0.469, 0.665), (sx * 0.68, 0.469, 0.665), (sx * 0.68, 0.469, -0.655)][::sx])
m.of((0.18, 0.18, 0.175), METAL)
m.face([(-0.68, 0.456, -0.655), (-0.68, 0.456, 0.665), (0.68, 0.456, 0.665), (0.68, 0.456, -0.655)][::-1])
m.of(ALU, METAL)
m.box((0, 0.470, 0.005), (0.10, 0.02, 1.32))
# Patches along the side rails.
for sx in (-1, 1):
    for k in range(12):
        m.of((0.12, 0.12, 0.115) if k % 2 else (0.72, 0.72, 0.68), PAINT)
        m.box((sx * 0.7265, 0.433, -0.60 + k * 0.066 + (0.02 if k > 5 else 0)), (0.004, 0.048, 0.040))
# Foot rests, toe holds to climb in by, and a handhold on each side.
for sx in (-1, 1):
    m.of((0.45, 0.45, 0.44), METAL).skinned(FLOOR, lambda p, q: (p.x * 2.0, p.z))
    m.box((sx * 0.40, 0.515, 0.635), (0.46, 0.014, 0.125), rot(-44, 0, 0), 0.004)
    m.of(TUBE, METAL)
    m.tube([(sx * 0.70, 0.44, 0.655), (sx * 0.845, 0.44, 0.655), (sx * 0.845, 0.44, 0.60), (sx * 0.70, 0.44, 0.60)], 0.013, n=8)
    m.of(WHITE, PAINT)
    m.tube([(sx * 0.70, 0.46, -0.18), (sx * 0.70, 0.565, -0.19), (sx * 0.70, 0.565, -0.36), (sx * 0.70, 0.46, -0.37)], 0.014, n=8)

# ---------------------------------------------------------------- the seats: tube frames, the pans stuffed cloth, the backs webbing
start = len(m.faces)
for sx in (-1, 1):
    with m.at((sx * 0.375, 0, 0)):
        m.of(TUBE, METAL)
        for x in (-0.235, 0.235):
            m.tube([(x, 0.79, 0.13), (x, 0.80, 0.16), (x, 0.80, -0.43), (x, 0.86, -0.455), (x, 1.38, -0.60), (x * 0.97, 1.405, -0.605)], 0.0135, n=8)
            m.cyl((x, 0.58, 0.10), (x, 0.79, 0.08), 0.0115, n=6)
            m.cyl((x, 0.58, -0.40), (x, 0.80, -0.38), 0.0115, n=6)
            m.cyl((x, 0.60, -0.62), (x, 1.10, -0.52), 0.0115, n=6)
        for y, z in ((0.80, 0.16), (0.80, -0.43), (1.40, -0.605)):
            m.cyl((-0.235, y, z), (0.235, y, z), 0.0135, n=8)
        # The pan sags a little.
        m.of(CREAM, CLOTH).skinned(WEAVE, lambda p, q: (p.x * 5, p.z * 5))
        G = lambda h: [[(-0.23 + 0.46 * i / 8, 0.818 + h - 0.022 * math.sin(math.pi * i / 8) * math.sin(math.pi * j / 8), -0.43 + 0.58 * j / 8) for j in range(9)] for i in range(9)]
        m.sheet(G(0.012), out=(0, 1, 0))
        m.sheet(G(-0.008), out=(0, -1, 0))
        m.sheet([[(-0.23 + 0.46 * i / 8, 0.830, 0.15), (-0.23 + 0.46 * i / 8, 0.815, 0.172), (-0.23 + 0.46 * i / 8, 0.775, 0.165)] for i in range(9)], out=(0, 0, 1), two=True)
        # The back: three olive straps across, two white ones down.
        B = lambda t, d=0.0: V((0, 0.86 + 0.54 * t, -0.455 - 0.149 * t + d))
        for t in (0.22, 0.50, 0.78):
            strap(m, [B(t) + V((x, 0, -0.012 * math.cos(x * 6.7))) for x in (-0.24, -0.12, 0, 0.12, 0.24)], 0.052, OLIVE, (0, 1, -0.28))
        for x in (-0.115, 0.115):
            strap(m, [B(t, d) + V((x, 0, 0)) for t, d in ((0.04, 0.006), (0.35, 0.004), (0.7, 0.006), (1.0, 0.018), (1.02, -0.004), (0.9, -0.022), (0.55, -0.024))], 0.10, BLANKET, (1, 0, 0))
        # Belt, lying across.
        strap(m, [(-0.24, 0.80, -0.20), (-0.22, 0.842, -0.21), (0.0, 0.828, -0.17), (0.2, 0.842, -0.24), (0.24, 0.80, -0.24)], 0.045, (0.42, 0.40, 0.33), (0, 0.1, 1))
        # Under it, a bag.
        bag(m, (0, 0.69, -0.16), (0.42, 0.19, 0.44), None, BLANKET)


def sized(p):
    """Drawn from photographs; made the handbook's size: the pan 27 inches up with nobody in, the back's top 1.125 m."""
    y = 0.686 + (p.y - 0.80) * 0.725 if p.y > 0.80 else 0.468 + (p.y - 0.58) * 0.99
    return V((p.x, y, (p.z - 0.16) * 0.847 if p.z > -0.43 else -0.50 + (p.z + 0.43) * 1.486))


for k in range(start, len(m.faces)):
    m.faces[k] = ([sized(p) for p in m.faces[k][0]],) + m.faces[k][1:]
# The loop each back ends in.
m.of(TUBE, METAL)
for sx in (-1, 1):
    for x in (-0.228, 0.228):
        m.tube([(sx * 0.375 + x, 1.122, -0.758), (sx * 0.375 + x, 1.125, -0.825), (sx * 0.375 + x, 1.065, -0.835), (sx * 0.375 + x, 1.055, -0.745)], 0.0135, n=8)
# Between and behind the seats: the sounder's receiver, in orange film.
m.of(ORANGE, FOIL)
m.box((0.0, 0.80, -0.78), (0.24, 0.34, 0.20), None, 0.03)
m.of(BLACK, PAINT)
m.box((0.0, 0.98, -0.78), (0.17, 0.02, 0.13))

# ---------------------------------------------------------------- the crew station
# The post, the hand controller's box on it, the arm rest behind.
m.of(SILVER, METAL)
m.box((0, 0.60, -0.02), (0.075, 0.26, 0.083), None, 0.006)
m.box((0, 0.474, -0.02), (0.13, 0.012, 0.14))
m.of(WHITE, PAINT)
m.hull([(x, y, z) for x in (-0.058, 0.058) for y, z in ((0.72, -0.055), (0.72, 0.02), (0.845, 0.16), (0.845, -0.075), (0.79, -0.082))])
m.box((0, 0.852, 0.05), (0.135, 0.016, 0.26), None, 0.003)
m.of(ORANGE, PAINT)
pad = [(0.872, -0.010), (0.888, -0.035), (0.892, -0.09), (0.884, -0.14), (0.866, -0.165)]
for (y0, z0), (y1, z1) in zip(pad, pad[1:]):
    m.hull([(sx * x, y - d, z) for sx in (-1, 1) for y, z in ((y0, z0), (y1, z1)) for x, d in ((0.052, 0.0), (0.066, 0.012), (0.062, 0.028))])
# The console: its face leans back towards the crew.
CZ = ((1.115, 0.329), (0.870, 0.200))   # the face's top and bottom edge: y, z
m.of(WHITE, PAINT)
m.hull([(x, y, z) for x in (-0.122, 0.122) for y, z in ((1.115, 0.333), (0.870, 0.204), (0.829, 0.317), (0.90, 0.510), (1.041, 0.567))])
m.of((0.80, 0.79, 0.74), PAINT)
lean = math.degrees(math.atan2(0.245, 0.129))
for sx in (-1, 1):
    # Its struts, wrapped in white tape.
    m.tube([(sx * 0.137, 1.02, 0.287), (sx * 0.137, 0.86, 0.195), (sx * 0.062, 0.755, 0.075)], 0.017, n=8)
    for t in (0.2, 0.5, 0.8):
        p = V((sx * 0.137, 1.02, 0.287)).lerp(V((sx * 0.137, 0.86, 0.195)), t)
        m.cyl(p, p + V((0, -0.022, -0.0125)), 0.0195, n=8)
# The caution flag along the top, and the sun shadow device that folds from it.
m.of((0.50, 0.38, 0.12), METAL)
m.box((0, 1.120, 0.345), (0.17, 0.012, 0.045), rot(-28, 0, 0))
m.of(SILVER, METAL)
m.box((0, 1.123, 0.327), (0.030, 0.034, 0.010), rot(-28, 0, 0))
# The attitude indicator, on a box off its left side, with the strap that frees it.
m.of(WHITE, PAINT)
with m.at((-0.160, 1.052, 0.318), rot(-28, 0, 0)):
    m.box((0, 0, 0), (0.062, 0.085, 0.07), None, 0.006)
    m.of(ORANGE, PAINT)
    m.box((-0.028, -0.10, -0.01), (0.030, 0.12, 0.003), rot(6, 0, 8))
# Handholds, one each side, the maps on the right one, and on the left the aerial used on the move.
for sx in (-1, 1):
    m.of(WHITE, PAINT)
    m.tube([(sx * 0.06, 0.845, 0.11), (sx * 0.22, 0.845, 0.12), (sx * 0.255, 0.88, 0.15), (sx * 0.255, 0.95, 0.19), (sx * 0.14, 0.96, 0.25)], 0.0135, n=8)
m.of(TUBE, METAL)
m.tube([(0.255, 0.94, 0.185), (0.262, 1.06, 0.215), (0.262, 1.14, 0.24)], 0.010, n=6)
m.of((0.42, 0.43, 0.43), METAL).skinned(RIVET, lambda p, q: (p.x * 4.5 + 0.5, p.y * 5 + 0.5))
with m.at((0.262, 1.10, 0.25), rot(28, 14, 5)):
    m.box((0, 0, 0), (0.22, 0.17, 0.016), bevel=0.004)
    m.of((0.75, 0.74, 0.68), PAINT).skinned(MAPS, lambda p, q: (p.x * 3 + 0.4, p.y * 2 + 0.3))
    m.box((0, 0.0, -0.013), (0.19, 0.14, 0.006))
m.of(TUBE, METAL)
m.cyl((-0.275, 0.86, 0.16), (-0.275, 1.80, 0.16), 0.010, n=8)
with m.at((-0.275, 1.80, 0.16)):
    m.of((0.70, 0.70, 0.68), PAINT)
    m.lathe([(0.0, -0.01), (0.045, -0.01), (0.058, 0.004), (0.058, 0.052), (0.045, 0.066), (0.02, 0.066), (0.02, 0.155), (0.016, 0.16), (0.0, 0.16)], n=20)
    m.of(DARK, PAINT)
    for k in range(10):
        t = 2 * math.pi * k / 10
        for h in (0.016, 0.040):
            d = V((math.cos(t), 0, math.sin(t)))
            m.cyl(d * 0.057 + V((0, h, 0)), d * 0.0595 + V((0, h, 0)), 0.006, n=6)
m.of(BLANKET, PAINT)
m.tube([(-0.275, 1.79, 0.18), (-0.30, 1.55, 0.21), (-0.29, 1.25, 0.25), (-0.30, 1.02, 0.42), (-0.33, 0.82, 0.66), (-0.34, 0.692, 0.86)], 0.008, n=6)

# The hand controller: a T, on a white boot, with the catch that lets it go backwards.
m.part = STICK
with m.at(GRIP, rot(16, 0, 0)):
    m.of(WHITE, PAINT)
    m.lathe([(0.046, 0.0), (0.040, 0.02), (0.022, 0.065), (0.017, 0.11), (0.017, 0.155)], n=16)
    prof = [(0.0, -0.062), (0.014, -0.061), (0.021, -0.050), (0.019, -0.030), (0.016, 0.0), (0.019, 0.030), (0.021, 0.050), (0.014, 0.061), (0.0, 0.062)]
    m.lathe(prof, a=(0, 0.165, 0), axis=(1, 0, 0), n=16)
    m.of(SILVER, METAL)
    m.box((0, 0.105, -0.018), (0.026, 0.034, 0.014), None, 0.003)
m.part = 0

# ---------------------------------------------------------------- forward: batteries and drive electronics under white blankets, film in front
bag(m, (-0.215, 0.575, 1.02), (0.42, 0.20, 0.52), None, BLANKET, bulge=0.06, lid=False)
bag(m, (0.215, 0.575, 1.02), (0.42, 0.20, 0.52), None, BLANKET, bulge=0.06, lid=False)
m.of(SILVER, METAL)
for x in (-0.215, 0.215):
    m.box((x, 0.682, 1.02), (0.34, 0.010, 0.40), bevel=0.003)
m.of((0.30, 0.30, 0.295), METAL)
m.box((0, 0.55, 1.36), (0.86, 0.17, 0.16), bevel=0.02)
# The communications relay: a white box in a blanket, its flap stood up on end.
bag(m, (-0.06, 0.80, 1.36), (0.50, 0.30, 0.24), None, BLANKET, bulge=0.05, lid=False)
m.of(BLANKET, CLOTH)
m.sheet([[(-0.30 + 0.42 * i / 8 + 0.015 * math.sin(j), 0.80 + 0.40 * j / 8, 1.20 - 0.10 * j / 8 + 0.014 * math.sin(i * 1.9 + j)) for j in range(9)] for i in range(9)], out=(0, 0, 1))
m.of((0.60, 0.60, 0.60), FOIL)
m.sheet([[(-0.30 + 0.42 * i / 8 + 0.015 * math.sin(j), 0.80 + 0.40 * j / 8, 1.188 - 0.10 * j / 8 + 0.014 * math.sin(i * 1.9 + j)) for j in range(9)] for i in range(9)], out=(0, 0, -1))
m.of(BLACK, PAINT)
for x in (-0.18, -0.02):
    m.box((x, 1.0, 1.172), (0.02, 0.36, 0.005), rot(-14, 0, 0))
# Two panels of gold film, taped round their edges, hung under its nose; gold fittings beside.
for x, w, h in ((0.30, 0.25, 0.32), (0.06, 0.17, 0.30)):
    with m.at((x, 0.52, 1.53), rot(8, 0, 4)):
        m.of((0.72, 0.43, 0.12), FOIL)
        m.box((0, 0, 0), (w, h, 0.02))
        m.of(SILVER, METAL)
        for q, s in (((0, h / 2, 0), (w + 0.02, 0.02, 0.026)), ((0, -h / 2, 0), (w + 0.02, 0.02, 0.026)), ((w / 2, 0, 0), (0.02, h, 0.026)), ((-w / 2, 0, 0), (0.02, h, 0.026))):
            m.box(q, s)
m.of(GOLD, FOIL)
m.box((-0.22, 0.60, 1.50), (0.26, 0.10, 0.14), rot(0, 12, 8), 0.02)
m.cyl((-0.33, 0.56, 1.52), (-0.33, 0.70, 1.48), 0.035, n=12)
m.of(DARK, METAL)
m.box((-0.22, 0.655, 1.50), (0.16, 0.02, 0.10), rot(0, 12, 8))

# ---- the television camera, forward right: its control box, a neck, and the camera looking back the way they came
m.of(TUBE, METAL)
m.cyl((0.43, 0.45, 1.42), (0.43, 0.84, 1.43), 0.020, n=10)
with m.at((0.43, 0.90, 1.43), rot(0, 165, 0)):
    m.of(BLANKET, PAINT)
    m.box((0, 0, 0), (0.20, 0.13, 0.26), bevel=0.008)
    m.of((0.70, 0.36, 0.09), FOIL)
    for x in (-0.103, 0.103):
        m.box((x, 0, -0.02), (0.008, 0.125, 0.21))
    m.box((0, 0.068, 0), (0.18, 0.012, 0.22))
    m.of((0.72, 0.43, 0.12), FOIL)
    m.cyl((0, 0.07, 0), (0, 0.15, 0), 0.055, n=14)
    m.cyl((0, 0.15, 0), (0, 0.17, 0), 0.075, n=14)
    m.box((0, 0.20, 0.0), (0.11, 0.08, 0.10), bevel=0.02)
    m.cyl((-0.085, 0.25, 0), (0.085, 0.25, 0), 0.050, n=14)
    m.of((0.62, 0.30, 0.07), FOIL)
    m.box((0, 0.345, -0.04), (0.165, 0.125, 0.26), bevel=0.012)
    m.of(BLACK, PAINT)
    m.box((0, 0.36, -0.175), (0.14, 0.08, 0.02))
    m.cyl((0, 0.345, 0.09), (0, 0.345, 0.16), 0.052, n=16)
    # Its sunshade, half a drum.
    S = [[(0.083 * math.cos(t), 0.345 + 0.083 * math.sin(t), z) for z in (0.10, 0.17, 0.235)] for t in (math.pi * k / 10 - 0.15 for k in range(12))]
    m.of((0.04, 0.04, 0.042), METAL)
    m.sheet(S, out=(0, 1, 0), two=True)
    m.of((0.02, 0.02, 0.03), GLASS)
    m.lathe([(0.040, 0.161), (0.0, 0.166)], a=(0, 0.345, 0), axis=(0, 0, 1), n=16)
m.of(BLANKET, PAINT)
m.tube([(0.40, 1.26, 1.40), (0.30, 1.34, 1.34), (0.20, 1.20, 1.30), (0.14, 0.98, 1.36)], 0.006, n=6)

# ---- the dish's mast, forward left (the dish itself is its own model, turned to the Earth)
m.of(TUBE, METAL)
m.tube([(-0.42, 0.44, 1.28), (-0.42, 1.18, 1.28)], 0.026, n=12)
m.tube([(-0.42, 1.18, 1.28), (-0.42, 1.95, 1.28)], 0.019, n=12)
m.of(ALU, METAL)
for y in (0.92, 1.18, 1.22):
    m.cyl((-0.42, y, 1.28), (-0.42, y + 0.025, 1.28), 0.036, n=12)
m.cyl((-0.42, 1.20, 1.28), (-0.42, 1.20, 1.21), 0.012, n=8)
m.cyl((-0.42, 1.15, 1.205), (-0.42, 1.25, 1.205), 0.011, n=8)
m.of(TUBE, METAL)
m.cyl((-0.42, 1.05, 1.28), (-0.24, 0.50, 1.18), 0.011, n=6)
m.cyl((-0.42, 1.05, 1.28), (-0.46, 0.50, 1.05), 0.011, n=6)
m.of(BLANKET, PAINT)
m.box((-0.42, 1.90, 1.28), (0.08, 0.06, 0.08), bevel=0.012)
m.tube([(-0.42, 1.90, 1.31), (-0.46, 1.74, 1.36), (-0.45, 1.5, 1.35), (-0.44, 1.25, 1.33), (-0.36, 0.98, 1.36), (-0.24, 0.90, 1.38)], 0.009, n=6)

# ---------------------------------------------------------------- aft: the pallet of tools
with m.at((0, -0.07, 0)):
    Z0, Z1 = -0.82, -1.42
    m.of(ALU, METAL)
    m.box((0, 0.60, (Z0 + Z1) / 2), (1.02, 0.035, Z0 - Z1), bevel=0.008)
    for x in (-0.50, 0.50):
        for z in (Z0, Z1):
            m.box((x, 0.92, z), (0.032, 0.62, 0.032))
    for y in (0.78, 0.98, 1.22):
        m.box((0, y, Z1), (1.0, 0.022, 0.022))
        for x in (-0.50, 0.50):
            m.box((x, y, (Z0 + Z1) / 2), (0.022, 0.022, Z0 - Z1))
    for x in (-0.18, 0.16):
        m.box((x, 0.92, Z1), (0.026, 0.62, 0.026))
    m.cyl((-0.50, 0.62, Z1), (-0.18, 1.2, Z1), 0.010, n=6)
    m.cyl((0.50, 0.62, Z1), (0.16, 1.2, Z1), 0.010, n=6)
    # Two posts of riveted sheet; on the left one a black tray with two magazines, their orange levers up.
    for x, top in ((-0.40, 1.42), (0.44, 1.38)):
        m.of((0.60, 0.60, 0.57), PAINT).skinned(RIVET, lambda p, q: (p.x * 8 + 0.5 + p.z * 8, p.y * 1.25))
        m.hull([(x + a, y, -0.94 + b) for a, b in ((-0.055, -0.05), (0.055, -0.05), (0.055, 0.05), (-0.055, 0.05)) for y in (0.60, top)])
    m.of(BLACK, PAINT)
    m.box((-0.40, 1.44, -1.00), (0.30, 0.035, 0.40), bevel=0.008)
    for z in (-0.91, -1.09):
        m.of((0.035, 0.035, 0.037), PAINT)
        m.box((-0.40, 1.545, z), (0.23, 0.17, 0.15), bevel=0.012)
        m.of(ALU, METAL)
        m.cyl((-0.40, 1.63, z), (-0.40, 1.70, z), 0.020, n=10)
        m.box((-0.40, 1.705, z), (0.14, 0.012, 0.022))
        m.of((0.60, 0.13, 0.03), PAINT)
        m.cyl((-0.33, 1.65, z), (-0.31, 1.735, z), 0.013, n=8)
        m.cyl((-0.46, 1.65, z), (-0.47, 1.715, z), 0.013, n=8)
    m.of(BLACK, PAINT)
    m.tube([(-0.525, 1.49, -0.88), (-0.60, 1.49, -0.88), (-0.60, 1.49, -1.10), (-0.525, 1.49, -1.10)], 0.016, n=8)
    m.of(ALU, METAL)
    m.cyl((-0.545, 1.49, -0.99), (-0.515, 1.49, -0.99), 0.026, n=14)
    # The sounder's aerial: a mast with three loops of wire crossed at the top.
    m.of(TUBE, METAL)
    m.cyl((-0.14, 0.62, -1.36), (-0.14, 1.42, -1.36), 0.026, n=12)
    m.cyl((-0.14, 1.42, -1.36), (-0.14, 2.05, -1.36), 0.021, n=12)
    m.cyl((-0.14, 2.05, -1.36), (-0.14, 2.62, -1.36), 0.010, n=8)
    hub = V((-0.14, 2.36, -1.36))
    tips = [hub + V((math.cos(t), 0, math.sin(t))) * 0.22 for t in (0.5, 0.5 + math.pi / 2, 0.5 + math.pi, 0.5 + 3 * math.pi / 2)]
    m.of((0.62, 0.60, 0.55), METAL)
    for k, t in enumerate(tips):
        m.cyl(hub, t, 0.007, n=6)
        m.sphere(t, 0.012, 6)
    m.of((0.30, 0.16, 0.10), METAL)
    for k, t in enumerate(tips):
        m.cyl(t, tips[(k + 1) % 4], 0.003, n=4)
        for e in (hub + V((0, 0.25, 0)), hub - V((0, 0.25, 0))):
            m.cyl(t, e, 0.003, n=4)
    m.of((0.60, 0.32, 0.05), PAINT)
    m.tube([hub + V((0, 0.25, 0)), hub + V((0.08, 0.27, 0.02)), hub + V((0.13, 0.18, 0.03)), hub + V((0.10, 0.03, 0.03)), hub + V((0.02, -0.06, 0.02))], 0.007, n=6)
    # The rake on its handle, and the scoop.
    m.of(ALU, METAL)
    m.cyl((-0.50, 0.66, -1.46), (-0.50, 1.86, -1.48), 0.014, n=8)
    for y in (1.05, 1.36, 1.62):
        m.cyl((-0.50, y, -1.465), (-0.50, y + 0.05, -1.465), 0.021, n=10)
    with m.at((-0.50, 1.92, -1.50), rot(-32, 20, 0)):
        m.of((0.46, 0.46, 0.45), METAL).skinned(FLOOR, lambda p, q: (p.x * 5, p.y))
        R_ = [[(x, 0.06 * math.sin(t) * 1.4, 0.10 * math.cos(t)) for x in (-0.14, -0.07, 0, 0.07, 0.14)] for t in (math.pi * (0.12 + 0.95 * k / 8) for k in range(9))]
        m.sheet(R_, out=(0, 1, 0), two=True)
        m.of(GREY, METAL)
        for s in (-1, 1):
            m.hull([(s * 0.14 + d, y, z) for d in (-0.003, 0.003) for y, z in ((0.0, 0.10), (0.08, 0.04), (0.08, -0.04), (0.0, -0.10), (-0.02, 0.0))])
    for x, y, z, lean in ((0.02, 1.62, -1.45, 0.03), (0.10, 1.50, -1.45, -0.02), (0.30, 1.56, -1.30, 0.02)):
        m.of((0.50, 0.50, 0.48), METAL)
        m.cyl((x, 0.64, z), (x + lean, y, z), 0.011, n=8)
        m.of(DARK, PAINT)
        m.cyl((x + lean * 0.9, y - 0.10, z), (x + lean, y, z), 0.016, n=8)
    # Bags: the blue one on the right rear, white ones inside, a dark one at the middle.
    with m.at((0.34, 0.95, -1.50), rot(0, 6, 0)):
        bag(m, (0, 0, 0), (0.28, 0.48, 0.13), None, BLUE, bulge=0.05, lid=False)
        bag(m, (0, 0.25, 0.0), (0.24, 0.07, 0.15), None, tuple(x * 1.2 for x in BLUE), bulge=0.05, lid=False)
        m.of(tuple(x * 1.15 for x in BLUE), CLOTH)
        m.cyl((0, 0.06, -0.05), (0, 0.06, -0.082), 0.075, n=20)
        m.cyl((0, 0.06, -0.08), (0, 0.06, -0.105), 0.050, 0.046, n=20)
    bag(m, (-0.24, 0.80, -1.06), (0.40, 0.34, 0.30), None, BLANKET)
    bag(m, (0.20, 0.78, -1.04), (0.34, 0.30, 0.34), None, CREAM)
    bag(m, (0.20, 1.08, -1.10), (0.36, 0.26, 0.30), rot(0, 20, 6), (0.085, 0.085, 0.09))
    bag(m, (-0.10, 1.10, -1.16), (0.26, 0.32, 0.20), rot(6, -10, 0), (0.45, 0.44, 0.41))
    bag(m, (0.46, 1.02, -0.70), (0.30, 0.44, 0.15), rot(8, 8, 0), BLANKET)
    bag(m, (-0.42, 1.06, -0.71), (0.28, 0.36, 0.13), rot(8, -4, 0), BLANKET)
    for k in range(9):
        r = random.Random(40 + k)
        x = r.uniform(-0.46, 0.40)
        strap(m, [(x, 1.22, Z1 - 0.014), (x + r.uniform(-0.04, 0.04), 1.02, Z1 - 0.030), (x + r.uniform(-0.08, 0.08), r.uniform(0.66, 0.9), Z1 - 0.018)], 0.030, r.choice([BLANKET, CREAM, (0.30, 0.29, 0.26)]), (1, 0, 0))
    for k in range(6):
        r = random.Random(60 + k)
        x = -0.44 + 0.17 * k
        m.of(r.choice([ALU, GREY, TUBE]), METAL)
        m.box((x, r.uniform(0.68, 0.74), Z1 - 0.03), (r.uniform(0.05, 0.11), r.uniform(0.06, 0.12), 0.06), bevel=0.008)

m.save(os.path.join(out, 'rover.bin'), rays=32, reach=1.2, alone=range(WHEEL, WHEEL + 4), extra={'rover': {
    'WB': WB, 'TR': TR, 'HUB': HUB, 'R': R, 'PIN': PIN, 'ARM': [ARM_IN, ARM_OUT], 'LOW': [LOW_IN, LOW_OUT], 'UP': [UP_IN, UP_OUT],
    'ROD': ROD, 'DAMP': DAMP, 'GRIP': GRIP, 'FACE': CZ, 'HALF': 0.112, 'DISH': [-0.42, 1.95, 1.28],
    'PARTS': [WHEEL, KNUCKLE, LOWER, UPPER, RODS, DAMPER, STICK]}})

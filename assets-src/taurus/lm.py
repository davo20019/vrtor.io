"""Challenger, Apollo 17's lunar module, after landing. Sizes: Apollo Operations Handbook LM 10 and subsequent (1971); the
shape of the cabin's facets and the fittings are drawn from the mission's photographs. Origin on the ground under the middle;
z forward (the ladder), x to the right of someone looking out of the windows.
    blender -b --factory-startup -P lm.py -- OUTDIR
"""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *   # noqa

out = sys.argv[sys.argv.index('--') + 1]
m = Mesh()
GOLD, AMBER, BRASS = (0.72, 0.43, 0.12), (0.66, 0.19, 0.035), (0.55, 0.42, 0.22)
BLACK, DARK, GREY, SILVER, WHITE, DULL = (0.025, 0.025, 0.027), (0.07, 0.07, 0.075), (0.33, 0.33, 0.33), (0.58, 0.58, 0.57), (0.75, 0.75, 0.73), (0.42, 0.41, 0.39)

# ---------------------------------------------------------------- the descent stage: 4.22 m across, 1.65 m deep
B, T = 1.50, 3.15
F, E_ = 2.11, 0.70         # out to the flats that carry the legs; half the width of those flats
octo = [(E_, F), (-E_, F), (-F, E_), (-F, -E_), (-E_, -F), (E_, -F), (F, -E_), (F, E_)]
side = ['front', 'frontleft', 'left', 'backleft', 'back', 'backright', 'right', 'frontright']


def panel(i, u0, u1, h0, h1, out_=0.0, col=GOLD, kind=FOIL):
    """A sheet on side i of the octagon: u along it 0 to 1 (leftwards seen from inside), heights."""
    (ax, az), (bx, bz) = octo[i], octo[(i + 1) % 8]
    n = V((az - bz, 0, bx - ax)).normalized()
    if n.dot(V((ax + bx, 0, az + bz))) < 0:
        n = -n
    p = lambda u, h: V((ax + (bx - ax) * u, h, az + (bz - az) * u)) + n * out_
    m.of(col, kind)
    q = [p(u0, h0), p(u1, h0), p(u1, h1), p(u0, h1)]
    if (q[1] - q[0]).cross(q[2] - q[0]).dot(n) < 0:
        q.reverse()
    # Cloth, not plate: each sheet is crumpled, in creases that mostly run up and down.
    fine = 0.13 if kind == FOIL else 0.40
    nu, nh = max(1, round((u1 - u0) * (V((bx, 0, bz)) - V((ax, 0, az))).length / fine)), max(1, round((h1 - h0) / fine / 1.35))
    rng = random.Random(i * 31 + round(h0 * 10))
    off = {}
    deep = 1.0 if kind == FOIL else 0.35
    for a in range(nu + 1):
        pleat = rng.uniform(-0.020, 0.030)
        for b in range(nh + 1):
            edge = a in (0, nu) or b in (0, nh)
            off[a, b] = 0 if edge else deep * (pleat + rng.uniform(-0.026, 0.026))
    for a in range(nu):
        for b in range(nh):
            c = [(a, b), (a + 1, b), (a + 1, b + 1), (a, b + 1)]
            pts = [p(u0 + (u1 - u0) * s / nu, h0 + (h1 - h0) * t / nh) + n * off[s, t] for s, t in c]
            for tri in (((0, 1, 2), (0, 2, 3)) if rng.random() < 0.5 else ((0, 1, 3), (1, 2, 3))):
                t3 = [pts[k] for k in tri]
                if (t3[1] - t3[0]).cross(t3[2] - t3[0]).dot(n) < 0:
                    t3.reverse()
                m.face(t3)
    if out_ > 0.01:
        m.of(DARK if col is BLACK else col, kind)
        for (u, v, h, g) in ((u0, u1, h0, h0), (u0, u1, h1, h1), (u0, u0, h0, h1), (u1, u1, h0, h1)):
            a, b = p(u, h), p(v, g)
            m.face([a, b, b - n * out_, a - n * out_])
            m.face([a, b, b - n * out_, a - n * out_][::-1])


for i, name in enumerate(side):
    if name in ('frontleft', 'frontright'):
        continue
    leg = name in ('front', 'left', 'back', 'right')
    panel(i, 0, 1, B + 0.02, T - 0.02, 0, AMBER if leg else GOLD)
    if leg:
        panel(i, 0.12, 0.88, B + 0.9, T - 0.06, 0.03, BLACK, PAINT)
    else:
        panel(i, 0.05, 0.95, T - 0.30, T - 0.03, 0.02, BLACK, PAINT)
# Right of the ladder as the crew look out: a black shield, with the flag and the country's name on it.
panel(7, 0, 1, B + 0.02, T - 0.02, 0, GOLD)
panel(7, 0.04, 0.96, B + 0.05, T - 0.16, 0.045, BLACK, PAINT)


def sign():
    (ax, az), (bx, bz) = octo[7], octo[0]
    a, b = V((ax, 0, az)), V((bx, 0, bz))
    n = V((1, 0, 1)).normalized()
    mid, along = (a + b) / 2 + n * 0.10, (b - a).normalized()   # to the right, as you face it
    font = {'U': ['101', '101', '101', '101', '111'], 'N': ['101', '111', '111', '111', '101'], 'I': ['111', '010', '010', '010', '111'], 'T': ['111', '010', '010', '010', '010'],
            'E': ['111', '100', '110', '100', '111'], 'D': ['110', '101', '101', '101', '110'], 'S': ['111', '100', '111', '001', '111'], 'A': ['111', '101', '111', '101', '101']}
    W_, RED, BLUE, INK = (0.62, 0.61, 0.58), (0.42, 0.045, 0.05), (0.035, 0.05, 0.16), (0.03, 0.03, 0.03)
    grid = []                  # rows of colours, top first, and how tall each is
    for r in range(13):
        stripe = W_ if r % 2 else RED
        grid.append(([BLUE if c < 10 and r < 7 else stripe for c in range(25)], 0.0225))
    grid.append(([W_] * 25, 0.05))
    for word in ('UNITED', 'STATES'):
        for r in range(5):
            row = [W_]
            for ch in word:
                row += [INK if x == '1' else W_ for x in font[ch][r]] + [W_]
            grid.append((row, 0.026))
        grid.append(([W_] * 25, 0.032))
    wide = 0.50 / 25
    y = 2.74
    m.kind = PAINT
    back = [mid + along * s * 0.268 + V((0, h, 0)) - n * 0.018 for s, h in ((-1, y + 0.018), (1, y + 0.018), (1, y - sum(g for _, g in grid) - 0.018), (-1, y - sum(g for _, g in grid) - 0.018))]
    m.of((0.35, 0.24, 0.10), PAINT)
    q = back if (back[1] - back[0]).cross(back[2] - back[0]).dot(n) > 0 else back[::-1]
    m.face(q)
    for row, tall in grid:
        c = 0
        while c < len(row):
            e = c
            while e < len(row) and row[e] == row[c]:
                e += 1
            x0, x1 = -0.25 + c * wide, -0.25 + e * wide
            q = [mid + along * x0 + V((0, y, 0)), mid + along * x1 + V((0, y, 0)), mid + along * x1 + V((0, y - tall, 0)), mid + along * x0 + V((0, y - tall, 0))]
            if (q[1] - q[0]).cross(q[2] - q[0]).dot(n) < 0:
                q.reverse()
            m.of(row[c], PAINT)
            m.face(q)
            c = e
        y -= tall


sign()
panel(5, 0.10, 0.52, B + 0.12, T - 0.40, 0.04, BLACK, PAINT)
panel(3, 0.30, 0.95, B + 0.15, T - 0.45, 0.03, GOLD)
# The bay the Rover came out of (left of the ladder, as the crew look out): empty, a dark hollow lined with silver.
(ax, az), (bx, bz) = octo[2], octo[1]
a0, b0 = V((ax, 0, az)), V((bx, 0, bz))
m.of((0.15, 0.15, 0.145), FOIL)
for p, q in ((a0, a0 + V((1.15, 0, 0))), (b0, b0 - V((0, 0, 1.15)))):
    m.face([p + V((0, B, 0)), q + V((0, B, 0)), q + V((0, T, 0)), p + V((0, T, 0))])
    m.face([p + V((0, B, 0)), q + V((0, B, 0)), q + V((0, T, 0)), p + V((0, T, 0))][::-1])
m.of(DARK, FOIL)
c0, c1 = a0 + V((1.15, 0, 0)), b0 - V((0, 0, 1.15))
m.face([c0 + V((0, B, 0)), c1 + V((0, B, 0)), c1 + V((0, T, 0)), c0 + V((0, T, 0))])
m.face([c0 + V((0, B, 0)), c1 + V((0, B, 0)), c1 + V((0, T, 0)), c0 + V((0, T, 0))][::-1])
m.of(GREY, METAL)
for h in (B + 0.25, T - 0.2):
    m.cyl(a0 + V((0.1, h, -0.05)), b0 + V((0.05, h, -0.1)), 0.025, n=8)
m.cyl(a0 + V((0.3, B + 0.1, 0)), a0 + V((0.3, T - 0.1, 0)), 0.03, n=8)
# Top and underneath.
m.of(DULL, PAINT)
m.face([(x, T, z) for x, z in octo])
m.face([(x, T, z) for x, z in octo][::-1])
m.of(BLACK, PAINT)
m.face([(x, B, z) for x, z in octo])
m.of(DARK, PAINT)
m.prism([(x * 0.985, z * 0.985) for x, z in octo][::-1], T, T + 0.05)
# The engine's bell.
m.of((0.16, 0.14, 0.12), METAL)
m.lathe([(0.75, 0.48), (0.73, 0.62), (0.62, 0.95), (0.46, 1.25), (0.32, 1.52)], n=28, two=True)
m.of(DULL, FOIL)
m.lathe([(0.82, 1.52), (0.78, 1.30), (0.5, 1.26)], n=20, two=True)

# ---------------------------------------------------------------- the legs: pads 9.1 m apart across the middle
def wrap(a, b, r, col, seed):
    """A strut in wrinkled foil."""
    rng = random.Random(seed)
    a, b, u, v = m.frame(a, b)
    n, k = 14, max(3, round((b - a).length / 0.10))
    P = {}
    for i in range(k + 1):
        band = rng.uniform(-0.006, 0.010)
        for j in range(n):
            t = 2 * math.pi * (j + 0.5 * (i % 2)) / n
            P[i, j] = a.lerp(b, (i + (rng.uniform(-0.25, 0.25) if 0 < i < k else 0)) / k) + (u * math.cos(t) + v * math.sin(t)) * (r + band + rng.uniform(-0.009, 0.008))
    m.of(col, FOIL)
    for i in range(k):
        for j in range(n):
            q = [P[i, j], P[i, (j + 1) % n], P[i + 1, (j + 1) % n], P[i + 1, j]]
            for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                mid = (t[0] + t[1] + t[2]) / 3
                ax = a + (b - a) * ((mid - a).dot(b - a) / (b - a).length_squared)
                m.face(list(t) if (t[1] - t[0]).cross(t[2] - t[0]).dot(mid - ax) > 0 else list(t)[::-1])


for k in range(4):
    with m.at((0, 0, 0), rot(0, 90 * k, 0)):
        top, foot = V((0, 2.86, 2.50)), V((0, 0.30, 4.36))
        knee = top.lerp(foot, 0.60)
        wrap(top, knee, 0.112, GOLD, k)
        wrap(knee, knee.lerp(foot, 0.45), 0.092, GOLD, k + 4)
        wrap(knee.lerp(foot, 0.45), foot, 0.098, AMBER, k + 8)
        m.of(SILVER, METAL)
        m.cyl(knee + (top - knee).normalized() * 0.07, knee - (top - knee).normalized() * 0.07, 0.125, n=14)
        m.sphere(foot, 0.11, 12)
        # The pad: a dish, 94 cm across.
        m.of(GOLD, FOIL)
        m.lathe([(0.0, 0.0), (0.20, 0.005), (0.40, 0.05), (0.47, 0.135), (0.472, 0.165), (0.455, 0.165), (0.39, 0.09), (0.2, 0.06), (0.0, 0.055)], a=(0, 0, 4.42), n=28)
        m.of(DULL, METAL)
        m.lathe([(0.17, 0.05), (0.10, 0.18), (0.08, 0.28)], a=(0, 0, 4.42), n=14, two=True)
        # The struts behind, to the stage's lower corners and its deck.
        for s in (-1, 1):
            m.of(BLACK if s < 0 else AMBER, PAINT if s < 0 else FOIL)
            m.cyl((s * 0.66, 1.62, 2.08), knee + V((0, -0.06, 0)), 0.062, n=10)
            m.of(DARK, PAINT)
            m.cyl((s * 0.68, 3.02, 2.10), top + V((s * 0.05, 0.02, 0)), 0.05, n=10)
            m.cyl((s * 0.68, 1.75, 2.10), top + V((s * 0.04, -0.05, 0)), 0.042, n=10)
            m.cyl((s * 0.66, 2.35, 2.11), knee + V((0, 0.25, -0.18)), 0.026, n=8)
        m.of(DARK, METAL)
        m.sphere(top, 0.13, 12)
        # The feeler under the pad, folded as it touched (not on the ladder's leg).
        if k:
            m.of(DULL, METAL)
            m.tube([(0.1, 0.06, 4.62), (0.28, 0.03, 5.0), (0.62, 0.10, 5.75), (0.72, 0.02, 6.05)], 0.013, n=6)
            m.lathe([(0.0, -0.02), (0.04, 0), (0, 0.02)], a=(0.72, 0.03, 6.05), n=8)

# The ladder: nine rungs, ending well above the pad.
m.of(SILVER, METAL)
top, foot = V((0, 2.95, 2.62)), V((0, 0.80, 4.16))
for s in (-0.24, 0.24):
    m.cyl(top + V((s, 0, 0.10)), foot + V((s, 0, 0.12)), 0.022, n=8)
for i in range(9):
    p = top.lerp(foot, 0.06 + 0.92 * i / 8) + V((0, 0, 0.11))
    m.cyl(p + V((-0.26, 0, 0)), p + V((0.26, 0, 0)), 0.017, n=8)
for i in (1, 4, 7):
    p = top.lerp(foot, i / 8)
    for s in (-0.24, 0.24):
        m.cyl(p + V((s, 0, 0.11)), p + V((s * 0.3, 0, -0.02)), 0.014, n=6)
# The porch.
m.of(DULL, METAL)
m.box((0, 3.20, 2.20), (0.86, 0.035, 1.02))
for i in range(6):
    m.box((0, 3.222, 1.78 + i * 0.17), (0.84, 0.02, 0.025))
m.of(SILVER, METAL)
for s in (-1, 1):
    m.tube([(s * 0.43, 3.22, 2.0), (s * 0.43, 3.52, 2.05), (s * 0.43, 3.52, 2.62), (s * 0.43, 3.22, 2.70)], 0.019, n=8)
    m.cyl((s * 0.40, 3.18, 2.65), (s * 0.28, 2.62, 2.2), 0.02, n=6)
# The equipment table, let down to the right of the ladder, and the blankets that kept it warm in a heap below.
with m.at((1.72, 2.15, 1.72), rot(0, 45, 0)):
    m.of(SILVER, FOIL)
    m.box((0, -0.62, 0.40), (1.45, 0.10, 0.80), rot(16, 0, 0))
    m.of(WHITE, PAINT)
    m.box((0.45, -0.46, 0.42), (0.42, 0.26, 0.46), rot(16, 0, 0), 0.02)
    m.of(AMBER, FOIL)
    m.box((-0.2, -0.48, 0.36), (0.55, 0.2, 0.5), rot(16, 0, 0), 0.02)
    m.of(GREY, METAL)
    for s in (-0.70, 0.70):
        m.cyl((s, 0.35, 0.03), (s, -0.70, 0.76), 0.013, n=6)


def heap(c, r, seed, col, kind=FOIL, n=22, k=9):
    """Cloth in a heap: a low dome, creased hard."""
    rng = random.Random(seed)
    P = {}
    for i in range(n):
        for j in range(k + 1):
            t, q = 2 * math.pi * i / n, j / k * math.pi / 2
            o = 1 + rng.uniform(-0.09, 0.09) + 0.10 * math.sin(3 * t + seed)
            P[i, j] = V(c) + V((math.cos(t) * math.cos(q) * r[0] * o, math.sin(q) * r[1] * o + (0 if j else -0.12), math.sin(t) * math.cos(q) * r[2] * o))
    m.of(col, kind)
    for i in range(n):
        for j in range(k):
            a, b, d, e = P[i, j], P[(i + 1) % n, j], P[(i + 1) % n, j + 1], P[i, j + 1]
            for t in ((a, b, d), (a, d, e)):
                g = (t[1] - t[0]).cross(t[2] - t[0])
                m.face(t if g.dot((t[0] + t[1] + t[2]) / 3 - V(c)) > 0 else t[::-1])


heap((1.95, 0, 2.15), (0.95, 0.80, 0.62), 3, (0.40, 0.41, 0.42), FOIL, 30, 10)
heap((2.55, 0, 1.45), (0.60, 0.40, 0.55), 8, (0.50, 0.50, 0.48), FOIL, 26, 8)
heap((1.30, 0, 2.55), (0.42, 0.34, 0.40), 5, AMBER, FOIL, 26, 9)
# Chutes that turn the thrusters' jets aside, on the deck's four corners: tall, thin and bright.
for k in range(4):
    with m.at((0, 0, 0), rot(0, 45 + 90 * k, 0)):
        pt = lambda t, f: V((math.sin(t) * (0.24 + 0.10 * f), 3.10 + 1.06 * f, 2.06 + 0.16 * f + (1 - math.cos(t)) * 0.35 + 0.12 * (1 - f) ** 3))
        for a in range(6):
            t0, t1 = math.radians(-66 + a * 22), math.radians(-66 + (a + 1) * 22)
            for f0, f1 in ((0, 0.12), (0.12, 0.3), (0.3, 0.65), (0.65, 1)):
                q = [pt(t0, f0), pt(t1, f0), pt(t1, f1), pt(t0, f1)]
                nn = [V((-math.sin(t), 0.05, math.cos(t))) for t in (t0, t1, t1, t0)]
                m.of((0.60, 0.59, 0.56), METAL)
                m.face(q, nn)
                m.of((0.30, 0.30, 0.29), METAL)
                m.face([p - V((0, 0, 0.012)) for p in q[::-1]], [-x for x in nn[::-1]])
        m.of(SILVER, METAL)
        for s in (-1, 1):
            m.cyl((s * 0.24, 4.05, 2.22), (s * 0.5, 3.15, 1.95), 0.018, n=6)
            m.cyl((s * 0.22, 3.45, 2.14), (s * 0.55, 3.12, 2.1), 0.016, n=6)

# ---------------------------------------------------------------- the ascent stage
Y = T + 0.10
SKIN, SKIN2, PALE = (0.40, 0.40, 0.385), (0.30, 0.30, 0.295), (0.50, 0.49, 0.47)
TAN, TAN2, STRAW, STEEL, COAL = (0.36, 0.30, 0.215), (0.24, 0.19, 0.135), (0.56, 0.50, 0.39), (0.44, 0.48, 0.52), (0.045, 0.045, 0.048)
EDGE = (0.20, 0.20, 0.195)


def coal(n, c, r):
    q = r.random()
    return (COAL, PAINT, EDGE) if q < 0.8 else ((0.10, 0.10, 0.105), METAL, EDGE)


def tan(n, c, r):
    if c.y < Y + 0.42 or n.y < -0.45:
        return COAL, PAINT, EDGE
    q = r.random()
    if n.y > 0.5:
        return (STRAW if q < 0.6 else TAN), METAL, TAN2
    return (TAN if q < 0.62 else TAN2 if q < 0.88 else (0.30, 0.28, 0.25)), METAL, (0.10, 0.085, 0.065)


def steel(n, c, r):
    if n.y < -0.4:
        return COAL, PAINT, EDGE
    q = r.random()
    return (STEEL if q < 0.45 else PALE if q < 0.75 else TAN), METAL, (0.12, 0.12, 0.12)


# The cabin: a drum 2.34 m across lying front to back, its front cut into flat faces.
for s in (-1, 1):
    X = lambda pts: [(s * x, Y + y, z) for x, y, z in pts]
    # below the window, out to the side
    m.skin(X([(0.46, 0.05, 1.98), (0.46, 1.20, 2.02), (1.02, 0.42, 1.70), (1.18, 1.05, 1.40), (1.18, 0.35, 0.6), (0.95, 0.05, 0.6), (0.9, 0.05, 1.55), (1.16, 1.40, 1.30), (0.46, 0.05, 0.6), (0.46, 1.2, 0.6), (1.16, 1.4, 0.6)]),
           lambda n, c, r: (TAN2, METAL, EDGE) if abs(n.z) > 0.5 and c.y > Y + 0.5 and r.random() < 0.55 else coal(n, c, r), seed=11 + s)
    # the brow over it
    m.skin(X([(0.20, 2.02, 1.86), (0.20, 2.30, 1.60), (1.00, 2.02, 1.50), (0.86, 2.36, 1.20), (1.17, 1.70, 1.22), (1.17, 1.6, 0.6), (0.9, 2.36, 0.6), (0.2, 2.40, 0.6), (0.20, 1.9, 0.6)]),
           lambda n, c, r: (TAN, METAL, TAN2) if n.y > 0.3 else coal(n, c, r), seed=21 + s)
    # the face the window is in, set back and looking a little down
    w = X([(0.40, 1.17, 1.93), (0.40, 2.04, 1.76), (1.10, 2.00, 1.40), (1.15, 1.36, 1.33)])
    nrm = (V(w[1]) - V(w[0])).cross(V(w[2]) - V(w[0]))
    up = nrm.normalized() * (1 if nrm.z > 0 else -1)
    order = lambda q: q if (q[1] - q[0]).cross(q[2] - q[0]).dot(up) > 0 else q[::-1]
    m.of(COAL, PAINT)
    m.face(order([V(p) for p in w]))
    # The window: three-cornered, one side upright by the nose, in a raised frame of bright metal with bolts round it.
    tri = [V(w[0]).lerp(V(w[1]), 0.13), V(w[0]).lerp(V(w[1]), 0.90), V(w[1]).lerp(V(w[2]), 0.93) + (V(w[0]) - V(w[1])) * 0.14]
    g = (tri[0] + tri[1] + tri[2]) / 3
    ringo = [g + (p - g) * 1.0 + up * 0.030 for p in tri]
    ringi = [g + (p - g) * 0.80 + up * 0.030 for p in tri]
    glass = [g + (p - g) * 0.80 + up * 0.004 for p in tri]
    foot_ = [g + (p - g) * 1.03 + up * 0.0 for p in tri]
    for i in range(3):
        j = (i + 1) % 3
        m.of((0.46, 0.46, 0.45), METAL)
        m.face(order([ringo[i], ringo[j], ringi[j], ringi[i]]))
        m.of((0.20, 0.20, 0.20), METAL)
        for q in ([foot_[i], foot_[j], ringo[j], ringo[i]], [ringi[i], ringi[j], glass[j], glass[i]]):
            m.face(q)
            m.face(q[::-1])
        m.of(DARK, METAL)
        for k in range(5):
            c = ringo[i].lerp(ringo[j], (k + 0.5) / 5).lerp(g + up * 0.03, 0.10)
            m.cyl(c, c + up * 0.008, 0.009, n=6)
    m.of((0.012, 0.013, 0.017), GLASS)
    m.face(order(glass))
    # side walls filling between the faces
    m.of(COAL, PAINT)
    m.hull(X([(0.38, 1.15, 1.60), (0.38, 2.05, 1.60), (1.14, 1.98, 1.30), (1.16, 1.36, 1.28), (0.38, 1.15, 0.6), (0.38, 2.05, 0.6), (1.16, 2.0, 0.6), (1.16, 1.36, 0.6)]))
# The nose between the windows, and the hatch under it.
m.skin([(x, Y + y, z) for x in (-0.40, 0.40) for y, z in ((0.98, 2.10), (1.22, 2.12), (2.06, 1.92), (2.42, 1.64), (2.42, 0.6), (0.98, 0.6))],
       lambda n, c, r: (TAN, METAL, TAN2) if n.y > 0.45 else (SKIN2, METAL, (0.08, 0.08, 0.08)) if n.z > 0.5 else (COAL, PAINT, EDGE), cell=0.42, seed=3)
m.skin([(x, Y + y, z) for x in (-0.52, 0.52) for y, z in ((0.0, 2.06), (0.98, 2.12), (0.98, 1.2), (0.0, 1.2))], lambda n, c, r: (COAL, PAINT, EDGE), cell=2, seed=4)
with m.at((0, Y + 0.50, 2.105), rot(-3, 0, 0)):
    m.of((0.40, 0.40, 0.39), METAL)
    for x, y, w_, h_ in ((0, 0.43, 0.90, 0.05), (0, -0.43, 0.90, 0.05), (-0.43, 0, 0.05, 0.82), (0.43, 0, 0.05, 0.82)):
        m.box((x, y, 0), (w_, h_, 0.06), bevel=0.006)
    m.of((0.27, 0.265, 0.25), METAL)
    m.box((0, 0, 0), (0.79, 0.79, 0.05), bevel=0.03)
    m.of((0.34, 0.335, 0.32), METAL)
    m.box((0, 0, 0.03), (0.62, 0.62, 0.035), bevel=0.02)
    m.of(GREY, METAL)
    for h in (-0.30, 0.30):
        m.box((-0.42, h, 0.035), (0.06, 0.13, 0.05), bevel=0.008)
    m.cyl((0.20, 0.02, 0.04), (0.20, 0.02, 0.075), 0.065, n=16)
    m.of(SILVER, METAL)
    m.tube([(0.20, 0.02, 0.085), (0.20, 0.02, 0.10), (0.33, -0.05, 0.10)], 0.012, n=8)
    m.tube([(-0.12, 0.20, 0.04), (-0.12, 0.20, 0.09), (0.12, 0.20, 0.09), (0.12, 0.20, 0.04)], 0.011, n=8)
    m.of((0.5, 0.08, 0.05), PAINT)
    m.box((0.02, -0.18, 0.05), (0.12, 0.03, 0.006))
m.of(AMBER, FOIL)
m.hull([(x, Y + y, z) for x in (-1.0, 1.0) for y, z in ((-0.06, 1.95), (0.03, 1.98), (0.03, 0.7), (-0.06, 0.7))])
# The telescope's bulge on the nose, and the light that flashes for rendezvous.
m.of(SILVER, METAL)
m.cyl((0, Y + 1.50, 2.02), (0, Y + 1.50, 2.14), 0.075, n=14)
m.ring((0, Y + 1.50, 2.14), (0, 0, 1), 0.075, 0.012, 16, 6)
m.of(BLACK, GLASS)
m.cyl((0, Y + 1.50, 2.14), (0, Y + 1.50, 2.142), 0.05, n=14)
m.of(WHITE, PAINT)
m.sphere((0, Y + 1.12, 2.13), 0.05, 12)
# The handrail over the hatch.
m.of(SILVER, METAL)
m.tube([(-0.36, Y + 1.02, 2.10), (-0.36, Y + 1.02, 2.22), (0.36, Y + 1.02, 2.22), (0.36, Y + 1.02, 2.10)], 0.014, n=8)

# The middle, over the engine, and the tanks' covers on either side: the left one far out, the right one close in (the fuel
# weighs less than the oxidiser). Flat bronze plates, cut off at slants: AS17-134-20382.
m.skin([(x, Y + y, z) for x, y in ((-1.0, 0.30), (1.0, 0.30), (-1.0, 2.2), (1.0, 2.2), (-0.80, 2.66), (0.80, 2.66)) for z in (-0.74, 0.74)], tan, seed=5)
m.of(COAL, PAINT)
m.hull([(x, Y + y, z) for x in (-1.2, 1.2) for y in (0.02, 0.5) for z in (-0.9, 0.9)])
m.skin([(x, Y + y, z) for x in (-0.62, 0.62) for y, z in ((2.70, 0.95), (2.86, 0.62), (2.86, -0.62), (2.70, -0.8), (2.3, 1.2), (2.3, -0.8))], lambda n, c, r: (STRAW if n.y > 0.3 else TAN, METAL, TAN2), seed=6)
right = [(1.50, 0.52, 0.72), (1.50, 0.52, -0.50), (1.50, 1.95, 0.72), (1.50, 1.95, -0.50), (1.34, 2.60, 0.74), (1.10, 2.60, -0.62), (1.16, 0.60, -1.04), (1.16, 2.05, -1.04),
         (1.24, 0.60, 0.92), (1.12, 2.20, 0.92), (1.30, 0.08, 0.50), (1.30, 0.08, -0.60), (0.6, 0.1, 0.8), (0.6, 0.1, -0.9), (0.6, 2.58, 0.76), (0.6, 2.58, -0.66)]
m.skin([(x, Y + y, z) for x, y, z in right], lambda n, c, r: (COAL, PAINT, EDGE) if n.z > 0.55 else (STRAW, METAL, TAN2) if n.z < -0.35 else tan(n, c, r), seed=7)
left = [(1.10, 0.10, -0.70), (1.10, 0.10, 0.70), (1.10, 2.50, -0.66), (1.10, 2.50, 0.76), (1.25, 1.9, -0.95), (1.25, 0.5, -0.95), (1.25, 1.9, 0.9), (1.25, 0.5, 0.9),
        (1.78, 0.05, -0.42), (1.78, 0.05, 0.42), (2.10, 0.36, -0.36), (2.10, 0.36, 0.36), (2.12, 0.95, -0.38), (2.12, 0.95, 0.38), (1.82, 1.50, -0.48), (1.82, 1.50, 0.48), (0.6, 0.1, 0.8), (0.6, 2.5, 0.7), (0.6, 0.1, -0.8), (0.6, 2.5, -0.6)]
m.skin([(-x, Y + y, z) for x, y, z in left], lambda n, c, r: (COAL, PAINT, EDGE) if n.z > 0.6 and n.x > -0.5 else (STRAW, METAL, TAN2) if n.z < -0.5 else tan(n, c, r), seed=8)
# On the right side: a tan box, and a square plate pressed out to a point beside it.
m.skin([(x, Y + y, z) for x, y, z in ((1.50, 0.76, -0.50), (1.50, 0.76, 0.02), (1.50, 1.06, -0.50), (1.50, 1.06, 0.02), (1.62, 0.80, -0.46), (1.62, 0.80, 0.00), (1.60, 1.02, -0.46), (1.60, 1.02, 0.0))], lambda n, c, r: (STRAW, METAL, TAN2), seed=9)
m.skin([(x, Y + y, z) for x, y, z in ((1.50, 0.42, 0.08), (1.50, 0.42, 0.60), (1.52, 0.98, 0.08), (1.52, 0.98, 0.60), (1.62, 0.70, 0.34))], lambda n, c, r: (TAN2, METAL, TAN), cell=1, seed=10)
m.of(AMBER, FOIL)
m.hull([(-x, Y + y, z) for x, y, z in ((1.1, -0.08, -0.5), (1.1, -0.08, 0.5), (1.75, -0.04, -0.4), (1.75, -0.04, 0.4), (1.1, 0.12, -0.6), (1.1, 0.12, 0.6), (1.85, 0.12, -0.4), (1.85, 0.12, 0.4))])
# The bay of equipment across the back: bright on top, blue steel under that, bronze below, and black boxes with fins behind.
m.skin([(x, Y + y, z) for x in (-1.30, 1.30) for y, z in ((0.50, -0.98), (0.62, -1.66), (1.55, -1.74), (1.92, -1.66), (2.22, -1.42), (2.22, -0.98))],
       lambda n, c, r: (STRAW, METAL, TAN2) if n.y > 0.75 else (STEEL, METAL, EDGE) if n.y > 0.2 else (COAL, PAINT, EDGE) if n.y < -0.3 else (TAN2 if r.random() < 0.6 else TAN, METAL, (0.10, 0.09, 0.07)), seed=12)
m.skin([(x, Y + y, z) for x in (-1.15, 1.15) for y, z in ((0.06, -0.8), (0.10, -1.35), (0.60, -1.60), (0.60, -0.8))], coal, seed=13)
for i in range(4):
    x = -0.84 + i * 0.56
    m.of((0.11, 0.11, 0.115), PAINT)
    m.box((x, Y + 1.08, -1.75), (0.46, 0.86, 0.10), rot(-3, 0, 0), 0.01)
    m.of((0.30, 0.31, 0.32), METAL)
    for k in range(5):
        m.box((x - 0.16 + k * 0.08, Y + 1.08, -1.815), (0.014, 0.78, 0.05), rot(-3, 0, 0))
for s in (-1, 1):
    m.of((0.52, 0.52, 0.50), METAL)
    m.sphere((s * 0.62, Y + 2.34, -1.10), 0.29, 18)
    m.of(GREY, METAL)
    m.ring((s * 0.62, Y + 2.34, -1.10), (0, 1, 0), 0.292, 0.012, 20, 6)
    m.tube([(s * 0.62, Y + 2.62, -1.10), (s * 0.62, Y + 2.70, -1.0), (s * 0.5, Y + 2.70, -0.75)], 0.014, n=6)
# Thrusters: four at each corner, on boxes held out by pale three-cornered braces.
for sx in (-1, 1):
    for sz in (-1, 1):
        c = V((sx * 1.66, Y + 1.40, sz * 1.62))
        in_ = V((sx * 1.02, 0, sz * (1.15 if sz > 0 else 1.35)))
        m.of((0.50, 0.52, 0.54), METAL)
        for dy, y2 in ((0.17, 0.62), (-0.17, -0.40)):
            # a bright plate above and another below
            q = [c + V((-sx * 0.12, dy, sz * 0.03)), c + V((sx * 0.03, dy, -sz * 0.12)), V((sx * 1.18, Y + 1.40 + y2, in_.z - sz * 0.30)), V((sx * 0.86, Y + 1.40 + y2, in_.z + sz * 0.12))]
            m.hull([p + V((0, k, 0)) for p in q for k in (-0.012, 0.012)], (0.58, 0.60, 0.63) if dy > 0 else (0.30, 0.25, 0.18))
        m.of(COAL, PAINT)
        m.hull([tuple(c + V((dx - sx * 0.05, dy, dz - sz * 0.05))) for dx in (-0.09, 0.09) for dy in (-0.16, 0.16) for dz in (-0.09, 0.09)] + [(sx * 1.02, Y + 1.40 + dy, in_.z + dz * sz) for dy in (-0.14, 0.14) for dz in (-0.14, 0.02)])
        m.of(SILVER, METAL)
        m.cyl(c + V((0, -0.16, 0)), (sx * 1.05, Y + 0.62, in_.z), 0.016, n=6)
        m.of(DARK, METAL)
        m.box(tuple(c), (0.22, 0.30, 0.22), rot(0, 45, 0), 0.035)
        for d in ((0, 1, 0), (0, -1, 0), (sx, 0, 0), (0, 0, sz)):
            d = V(d)
            m.of((0.50, 0.49, 0.46), METAL)
            m.cyl(c + d * 0.09, c + d * 0.175, 0.040, n=10)
            m.of((0.62, 0.60, 0.56), METAL)
            m.lathe([(0.030, 0.165), (0.036, 0.185), (0.056, 0.225), (0.069, 0.275), (0.076, 0.335)], a=c, axis=d, n=14, two=True)
# On top: the docking ring and its tunnel, with the hatch in it.
m.of(DULL, METAL)
m.lathe([(0.47, 2.78), (0.43, 2.84), (0.43, 3.00), (0.45, 3.00), (0.45, 3.04), (0.37, 3.04), (0.37, 2.88), (0.0, 2.88)], a=(0, Y, 0), n=32)
m.of(COAL, PAINT)
m.lathe([(0.30, 2.895), (0.0, 2.90)], a=(0, Y, 0), n=20)
# The rendezvous radar, up at the front.
m.of(COAL, PAINT)
m.cyl((0, Y + 2.40, 1.50), (0, Y + 2.95, 1.62), 0.07, n=12)
m.of((0.50, 0.50, 0.49), METAL)
m.box((0, Y + 2.95, 1.60), (0.46, 0.13, 0.16), bevel=0.02)
m.box((0, Y + 2.62, 1.50), (0.22, 0.20, 0.20), bevel=0.03)
m.of(WHITE, PAINT)
with m.at((0, Y + 3.18, 1.66), rot(68, 0, 0)):
    m.lathe([(0.0, 0.0), (0.12, 0.012), (0.22, 0.04), (0.31, 0.085)], n=28, two=True)
    m.of(GREY, METAL)
    m.lathe([(0.31, 0.085), (0.32, 0.085), (0.32, 0.10), (0.31, 0.10)], n=28)
    for k in range(4):
        a = math.pi / 2 * k + 0.78
        m.cyl((0.28 * math.cos(a), 0.07, 0.28 * math.sin(a)), (0.02 * math.cos(a), 0.26, 0.02 * math.sin(a)), 0.010, n=6)
    m.cyl((0, 0.22, 0), (0, 0.29, 0), 0.045, n=12)
    m.box((0, -0.10, 0), (0.22, 0.14, 0.16), bevel=0.02)
# The steerable dish for talking to the Earth, out on a boom over the right side.
m.of(TAN, METAL)
m.hull([(0.70, Y + 2.60, 0.15), (0.70, Y + 2.60, 0.50), (0.95, Y + 2.52, 0.15), (0.95, Y + 2.52, 0.50), (1.22, Y + 3.02, 0.28), (1.22, Y + 3.02, 0.38), (1.30, Y + 2.98, 0.28), (1.30, Y + 2.98, 0.38)])
m.of(DARK, METAL)
m.cyl((1.26, Y + 2.98, 0.33), (1.30, Y + 3.18, 0.33), 0.045, n=10)
m.of(SILVER, METAL)
m.box((1.30, Y + 3.20, 0.33), (0.14, 0.10, 0.14), bevel=0.02)
with m.at((1.36, Y + 3.24, 0.36), rot(62, -55, 0)):
    m.of((0.68, 0.70, 0.72), PAINT)
    m.lathe([(0.0, 0.0), (0.10, 0.011), (0.18, 0.034), (0.26, 0.070), (0.33, 0.115)], n=32, two=True)
    m.of(GREY, METAL)
    m.ring((0, 0.115, 0), (0, 1, 0), 0.333, 0.009, 32, 6)
    for k in range(3):
        a = 2.094 * k
        m.cyl((0.22 * math.cos(a), 0.05, 0.22 * math.sin(a)), (0.02 * math.cos(a), 0.24, 0.02 * math.sin(a)), 0.009, n=6)
    m.cyl((0, 0.20, 0), (0, 0.28, 0), 0.04, n=12)
    m.cyl((0, -0.16, 0), (0, 0, 0), 0.09, 0.07, n=12)


# The two radio aerials for flight (crossed rods on an arm), and the tall one that talked to the men on foot.
def inline(root, tip, turn):
    m.of(TAN2, METAL)
    m.cyl(root, tip, 0.028, 0.02, n=8)
    with m.at(tip, turn):
        m.of(SILVER, METAL)
        m.cyl((0, -0.06, 0), (0, 0.30, 0), 0.028, n=10)
        m.sphere((0, 0.30, 0), 0.045, 10)
        for h in (0.06, 0.24):
            for k in range(4):
                a = math.pi / 2 * k + 0.4
                d = V((math.cos(a), 0.18, math.sin(a)))
                m.cyl((0, h, 0), V((0, h, 0)) + d * 0.27, 0.010, n=6)
                m.sphere(V((0, h, 0)) + d * 0.27, 0.016, 6)


inline((0.80, Y + 2.45, -0.70), (1.02, Y + 2.92, -1.12), rot(-40, 0, -25))
inline((-0.75, Y + 2.50, -0.70), (-1.15, Y + 2.95, -0.80), rot(-15, 0, 40))
m.of(SILVER, METAL)
m.cyl((-0.35, Y + 2.75, -0.62), (-0.35, Y + 3.95, -0.62), 0.014, 0.010, n=8)
for k in range(4):
    a = math.pi / 2 * k
    m.cyl((-0.35, Y + 3.45, -0.62), (-0.35 + 0.20 * math.cos(a), Y + 3.30, -0.62 + 0.20 * math.sin(a)), 0.008, n=6)
# The little overhead window's frame and the target the other ship lined up on, at the left; running lights.
with m.at((-0.62, Y + 2.50, 1.05), rot(0, 0, 14)):
    m.of((0.46, 0.46, 0.45), METAL)
    m.box((0, 0, 0), (0.36, 0.05, 0.30), bevel=0.01)
    m.of((0.012, 0.013, 0.017), GLASS)
    m.box((0, 0.02, 0), (0.28, 0.04, 0.20))
m.of(COAL, PAINT)
m.box((-0.40, Y + 2.90, -0.30), (0.28, 0.02, 0.28))
m.of(WHITE, PAINT)
m.box((-0.40, Y + 2.96, -0.30), (0.24, 0.02, 0.04))
m.box((-0.40, Y + 2.96, -0.30), (0.04, 0.022, 0.24))
for x, col in ((1.22, (0.05, 0.4, 0.1)), (-1.22, (0.5, 0.05, 0.04))):
    m.of(col, PAINT)
    m.sphere((x, Y + 1.62, 1.0), 0.035, 8)
m.save(os.path.join(out, 'lm.bin'))

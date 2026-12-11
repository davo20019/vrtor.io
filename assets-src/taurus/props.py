"""Apollo 17's flag pole and experiments (the Rover is rover.py's). The experiments' sizes are from the ALSEP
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

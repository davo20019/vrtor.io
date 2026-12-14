"""The first-century Galilee boat (the Kinneret or Ginosar boat), built plank by plank from Steffy's lines.

Run: uv run --with numpy --with scipy assets-src/galilee/boat.py
Writes apps/galilee/public/boat/boat.glb and hull.json. Sizes and their sources are in spec.md; this file keeps
the numbers, each with a short note. Frame of the GLB: metres, y up, +z toward the bow, +x to starboard, origin on the
keel's bottom (the baseline) at midlength of the caprail (8.83 m long, so 4.415 m from each end).

Lines: Steffy's preliminary lines (1986, INA Newsletter 18.3 p. 7): nine stations 1 m apart, three after the widest
section and five before it. Offsets digitised from that drawing (+-3 cm): stern end of the caprail u = 0, bow end
u = 8.83. Stations: 3 0.23, 2 1.26, 1 2.24, (x) 3.25, A 4.26, B 5.26, C 6.24, D 7.26, E 8.28.
"""
import json, math, struct
from pathlib import Path
import numpy as np
from scipy.interpolate import PchipInterpolator as P

here = Path(__file__).resolve().parent
out = here.parents[1] / 'apps/galilee/public/boat'
out.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(1986)
LOA = 8.83
MID = LOA / 2

# ---- lines: per station u, keel-bottom rise, sheer height, half-breadths at the 0.19 and 0.53 m waterlines and at
# the sheer, and how U-shaped (1) or V-shaped (0) its bottom is (Steffy: flat floor and hard bilge amidships; B and C
# soft V, D and E narrow V; 3 a narrow U high on the stern's deadwood).
ST = [  # u,    rise,  sheer, b019,  b053,  bsheer, U
    (0.00, None, 1.68, None, None, 0.05, 0.0),
    (0.23, 0.40, 1.64, None, 0.08, 0.29, 0.0),
    (1.26, 0.04, 1.48, 0.56, 0.74, 0.82, 0.9),
    (2.24, 0.00, 1.36, 0.84, 1.08, 1.14, 1.0),
    (3.25, 0.00, 1.31, 0.88, 1.15, 1.22, 1.0),
    (4.26, 0.00, 1.23, 0.84, 1.12, 1.18, 1.0),
    (5.26, 0.01, 1.24, 0.71, 0.99, 1.04, 0.75),
    (6.24, 0.03, 1.30, 0.46, 0.74, 0.81, 0.35),
    (7.26, 0.10, 1.40, 0.17, 0.43, 0.53, 0.0),
    (8.28, 0.23, 1.53, None, 0.11, 0.16, 0.0),
    (8.83, None, 1.61, None, 0.03, 0.05, 0.0),
]
U_ = np.array([s[0] for s in ST])
sheer = P(U_, [s[2] for s in ST])
bsheer = P(U_, [s[5] for s in ST])
ushape = P(U_, [s[6] for s in ST])
# Where the planking meets the backbone (the top of the keel amidships, the rabbet line up the posts). Keel 0.10 m
# deep below the garboards (drawn so in the body plan; not published).
KEEL_H, KEEL_W = 0.10, 0.09
hb = P([0.0, 0.06, 0.23, 0.6, 1.26, 2.24, 3.25, 4.26, 5.26, 6.24, 7.26, 8.28, 8.55, 8.72, 8.83],
       [1.40, 0.95, 0.50, 0.25, 0.14, 0.10, 0.10, 0.10, 0.11, 0.13, 0.20, 0.33, 0.40, 0.75, 1.45])
def wl(col):
    pts = [(s[0], s[col]) for s in ST if s[col] is not None]
    return P([p[0] for p in pts], [p[1] for p in pts], extrapolate=True)
b019, b053 = wl(3), wl(4)
# The widest section's outline (body plan), height above baseline -> half-breadth.
MS = np.array([(0.10, 0.045), (0.12, 0.46), (0.17, 0.82), (0.25, 1.01), (0.32, 1.10), (0.46, 1.17), (0.61, 1.20),
               (0.75, 1.21), (0.90, 1.22), (1.31, 1.22)])
ms = P(MS[:, 0], MS[:, 1])

def section(u, n=40):
    """Outer planking outline at u: arrays h (up) and b (half-breadth), from the backbone to the sheer."""
    h0, hs, bs = float(hb(u)), float(sheer(u)), float(bsheer(u))
    hs_ = max(hs, h0 + 0.05)
    H = h0 + (hs_ - h0) * (1 - np.cos(np.linspace(0, math.pi, n))) / 2       # denser at the bottom and the top
    # V: straight-ish through the waterline points that lie above the backbone.
    anc = [(h0, KEEL_W / 2)]
    if h0 < 0.17: anc.append((0.19, float(b019(u))))
    if h0 < 0.50: anc.append((0.53, float(b053(u))))
    anc.append((hs_, bs))
    anc = sorted(anc)
    v = P([a[0] for a in anc], [a[1] for a in anc])(H)
    # U: the widest section, scaled to pass this station's waterline and sheer widths.
    hm = 0.10 + (H - h0) / (hs_ - h0) * (1.31 - 0.10)                         # same girth position on (x)
    k = bs / 1.22
    if h0 < 0.50:
        k053 = float(b053(u)) / float(ms(0.53))
        kk = P([0.10, 0.53, 1.31], [k053, k053, bs / 1.22])(hm)
    else:
        kk = np.full_like(H, k)
    uu = ms(hm) * kk
    w = float(np.clip(ushape(u), 0, 1))
    b = np.maximum(w * uu + (1 - w) * v, KEEL_W / 2)
    b[0] = KEEL_W / 2
    return H, b

def resample(H, B, t):
    """Points at girth fractions t (0 at the backbone, 1 at the sheer)."""
    seg = np.hypot(np.diff(H), np.diff(B)); s = np.concatenate([[0], np.cumsum(seg)]); s /= s[-1]
    return np.interp(t, s, H), np.interp(t, s, B)

# ---- the planking surface S(u, t): outer face. 13 strakes a side (estimate: counted on the museum's plan of the
# hull, 12 to 13 survive amidships), of uneven widths (Steffy: narrow and irregular, many very narrow pieces).
NU = 72
us = LOA * (1 - np.cos(np.linspace(0, math.pi, NU))) / 2                    # denser toward the posts
STRAKES = 13
wid = np.array([1.25, 1.0, 0.95, 1.1, 0.7, 1.05, 0.9, 1.15, 0.65, 1.0, 1.1, 0.85, 1.2])   # garboard first, sheer strake last
edges = np.concatenate([[0], np.cumsum(wid) / wid.sum()])
GT = np.unique(np.concatenate([np.linspace(0, 1, 120), edges]))           # fine girth samples incl. seams
surf = np.zeros((NU, len(GT), 2))                                          # (h, b)
for i, u in enumerate(us):
    H, B = section(u)
    surf[i, :, 0], surf[i, :, 1] = resample(H, B, GT)

def S(i, t):
    return np.array([np.interp(t, GT, surf[i, :, 1]), np.interp(t, GT, surf[i, :, 0]), us[i] - MID])   # x, y, z

def normal_at(i, t, side):
    """Outward normal of the outer face (x mirrored by side)."""
    i0, i1 = max(i - 1, 0), min(i + 1, NU - 1)
    du = S(i1, t) - S(i0, t)
    dt = S(i, min(t + .01, 1)) - S(i, max(t - .01, 0))
    n = np.cross(dt, du)
    if n[0] < 0: n = -n
    n /= np.linalg.norm(n) + 1e-9
    n[0] *= side
    return n

# ---- mesh building
class Mesh:
    def __init__(self): self.p, self.n, self.uv, self.i = [], [], [], []
    def quad_strip(self, A, B, uvA, uvB, flip=False):
        """Two rows of points A[k], B[k] -> quads."""
        base = len(self.p)
        for k in range(len(A)):
            self.p += [A[k], B[k]]; self.uv += [uvA[k], uvB[k]]
        for k in range(len(A) - 1):
            a, b, c, d = base + 2 * k, base + 2 * k + 1, base + 2 * k + 2, base + 2 * k + 3
            self.i += [(a, c, b), (b, c, d)] if not flip else [(a, b, c), (b, d, c)]
    def add(self, P_, UV, I):
        base = len(self.p); self.p += list(P_); self.uv += list(UV); self.i += [tuple(np.array(t) + base) for t in I]
    def box(self, c, ax, ay, az, uvscale=1.0):
        """A box centred at c with half-axes ax, ay, az (vectors)."""
        c, ax, ay, az = map(np.asarray, (c, ax, ay, az))
        for s, (a, b, n) in enumerate([(ay, az, ax), (az, ay, -ax), (az, ax, ay), (ax, az, -ay), (ax, ay, az), (ay, ax, -az)]):
            o = c + n
            P_ = [o - a - b, o + a - b, o + a + b, o - a + b]
            la, lb = np.linalg.norm(a) * 2 * uvscale, np.linalg.norm(b) * 2 * uvscale
            self.add(P_, [(0, 0), (la, 0), (la, lb), (0, lb)], [(0, 2, 1), (0, 3, 2)])
    def tube(self, path, radius, sides=7, sx=1.0, uvlen=1.0, up=None):
        """A tube along path (k x 3) with radius per point (or scalar), cross-section squashed by sx."""
        path = np.asarray(path, float); n = len(path)
        r = np.broadcast_to(np.asarray(radius, float), (n,))
        base = len(self.p)
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        prev = None
        for k in range(n):
            t = path[min(k + 1, n - 1)] - path[max(k - 1, 0)]; t /= np.linalg.norm(t) + 1e-9
            ref = np.asarray(up if up is not None else ([0, 1, 0] if abs(t[1]) < .9 else [1, 0, 0]), float)
            a = np.cross(t, ref); a /= np.linalg.norm(a) + 1e-9
            if prev is not None and np.dot(a, prev) < 0: a = -a
            prev = a
            b = np.cross(t, a)
            for j in range(sides + 1):
                th = 2 * math.pi * j / sides
                self.p.append(path[k] + r[k] * (math.cos(th) * a * sx + math.sin(th) * b))
                self.uv.append((s[k] / uvlen, j / sides))
        for k in range(n - 1):
            for j in range(sides):
                a = base + k * (sides + 1) + j; b = a + sides + 1
                self.i += [(a, b, a + 1), (a + 1, b, b + 1)]
    def merge(self, o):
        base = len(self.p); self.p += o.p; self.uv += o.uv; self.i += [tuple(np.array(t) + base) for t in o.i]
    def arrays(self):
        P_ = np.array(self.p, np.float32); I = np.array(self.i, np.uint32).reshape(-1)
        N_ = np.zeros_like(P_)
        tri = I.reshape(-1, 3)
        fn = np.cross(P_[tri[:, 1]] - P_[tri[:, 0]], P_[tri[:, 2]] - P_[tri[:, 0]])
        for k in range(3): np.add.at(N_, tri[:, k], fn)
        N_ /= np.linalg.norm(N_, axis=1, keepdims=True) + 1e-12
        return P_, N_.astype(np.float32), np.array(self.uv, np.float32), I

PLANK_T = 0.03          # Rousseau and Arav 1995; Charlton's 1:10 model 3 to 3.5 mm
WALE_T = 0.05           # a thicker sheer strake (the Migdal mosaic's wale; thickness an estimate)
pitch, wood, sack = Mesh(), Mesh(), Mesh()
seams = []
for side in (1, -1):
    for k in range(STRAKES):
        t0, t1 = edges[k], edges[k + 1]
        th = WALE_T if k == STRAKES - 1 else PLANK_T
        tt = np.linspace(t0, t1, 4)
        rows_o, rows_i = [], []
        for i in range(NU):
            o = [S(i, t) * [side, 1, 1] for t in tt]
            n = [normal_at(i, t, side) for t in tt]
            rows_o.append(o); rows_i.append([p - nn * th for p, nn in zip(o, n)])
        rows_o, rows_i = np.array(rows_o), np.array(rows_i)
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rows_o[:, 1], axis=0), axis=1))])
        sh = rng.uniform(0, 4)
        for j in range(3):                       # outer and inner faces; v runs 0..1 across the plank
            uvA = [((L[i] + sh) / 1.6, j / 3) for i in range(NU)]; uvB = [((L[i] + sh) / 1.6, (j + 1) / 3) for i in range(NU)]
            pitch.quad_strip(rows_o[:, j], rows_o[:, j + 1], uvA, uvB, flip=(side < 0))
            pitch.quad_strip(rows_i[:, j], rows_i[:, j + 1], uvA, uvB, flip=(side > 0))
        # plank edges (the seams: lower and upper edge faces)
        for j, f in ((0, side > 0), (3, side < 0)):
            uvA = [((L[i] + sh) / 1.6, 0) for i in range(NU)]; uvB = [((L[i] + sh) / 1.6, .08) for i in range(NU)]
            pitch.quad_strip(rows_o[:, j], rows_i[:, j], uvA, uvB, flip=f)

# ---- backbone: keel, sternpost, stem with its cutwater (Steffy 1994: keel rectangular, rockered, no rabbet; posts
# and cutwater reconstructed from the Migdal mosaic). Sternpost sided 0.10 and moulded 0.14 (estimate).
def backbone_path():
    keel_u = np.linspace(0.45, 8.55, 40)
    rise = P([0.45, 0.8, 1.26, 2.24, 3.25, 4.26, 5.26, 6.24, 7.26, 8.28, 8.55], [0.14, 0.08, 0.04, 0, 0, 0, 0.01, 0.03, 0.10, 0.23, 0.29])
    keel = np.stack([np.zeros_like(keel_u), rise(keel_u) + KEEL_H / 2, keel_u - MID], 1)
    stern = np.array([(0, 0.40, 0.22), (0, 0.62, 0.07), (0, 0.95, -0.06), (0, 1.30, -0.12), (0, 1.62, -0.13), (0, 1.88, -0.07),
                      (0, 2.04, 0.04), (0, 2.10, 0.17), (0, 2.06, 0.27), (0, 1.98, 0.31)])
    stern[:, 2] -= MID
    stem = np.array([(0, 0.36, 8.52), (0, 0.60, 8.72), (0, 1.0, 8.82), (0, 1.4, 8.87), (0, 1.86, 8.93)]); stem[:, 2] -= MID
    return keel, stern[::-1], stem
keel, sternpost, stem = backbone_path()
pitch.tube(np.concatenate([sternpost, keel]), [0.065] * len(sternpost) + [0.05] * len(keel), sides=4, sx=0.78, uvlen=1.6, up=[1, 0, 0])
pitch.tube(stem, 0.06, sides=4, sx=0.85, uvlen=1.6, up=[1, 0, 0])
# Cutwater: a spur forward of the stem's foot, its tip 0.45 m up and 0.4 m forward of the caprail's end (lines, [D]).
def prism(poly, half, mesh):
    """A plate in the boat's middle plane: polygon of (u, h), half-thickness `half`."""
    pts = [np.array([0, h, u - MID]) for u, h in poly]
    n = len(pts)
    for sd in (1, -1):
        P_ = [p + [sd * half, 0, 0] for p in pts]
        mesh.add(P_, [(p[2], p[1]) for p in pts], [(0, k, k + 1) if sd > 0 else (0, k + 1, k) for k in range(1, n - 1)])
    for k in range(n):
        a, b = pts[k], pts[(k + 1) % n]
        mesh.add([a + [half, 0, 0], b + [half, 0, 0], b - [half, 0, 0], a - [half, 0, 0]], [(0, 0), (1, 0), (1, .1), (0, .1)], [(0, 2, 1), (0, 3, 2)])
prism([(8.30, 0.22), (8.80, 0.30), (9.24, 0.43), (9.22, 0.50), (8.86, 0.80), (8.70, 0.62), (8.50, 0.40)], 0.035, pitch)

# ---- frames: floor timbers alternating with paired half-frames, room and space about 25 cm, sided 6 and moulded
# 7 cm on average, crude branches with wandering lines (Steffy 1994 p. 65). Positions of the first and last are
# estimates. They sit on the inside of the planking; pitched inside like the planks.
frames = []
fu = np.arange(0.55, 8.35, 0.25)
for k, u in enumerate(fu):
    i = int(np.argmin(abs(us - u)))
    floor = k % 2 == 0
    sided, moulded = 0.06 * rng.uniform(.8, 1.2), 0.07 * rng.uniform(.8, 1.25)
    wander = rng.normal(0, 0.012, 4)
    for side in ((1,) if floor else (1, -1)):
        ts = np.linspace(-0.42, 0.42, 25) if floor else np.linspace(0.05, 0.985, 26)
        if not floor and (u < 1.0 or u > 7.6): ts = np.linspace(0.12, 0.985, 22)
        if floor and (u < 1.0 or u > 7.6): continue
        path = []
        for t in ts:
            sd = side if t >= 0 else -side
            p = S(i, abs(t)) * [sd, 1, 1]; n = normal_at(i, abs(t), sd)
            q = p - n * (PLANK_T + moulded / 2)
            q[2] += wander[0] * math.sin(t * 3 + wander[1] * 50) + wander[2]
            path.append(q)
        path = np.array(path)
        if floor:   # the floor rides over the keel: lift its middle onto the keel's top
            top = float(hb(u)) + moulded / 2 + 0.005
            path[:, 1] = np.maximum(path[:, 1], top)
        pitch.tube(path, moulded / 2, sides=6, sx=sided / moulded, uvlen=1.6, up=[0, 0, 1])
        frames.append({'u': round(float(u), 3), 'floor': floor})

# ---- inner surface table for the app: half-breadth inside the planking at each u and height (for the bilge water,
# the walking area and the lake's surface kept out of the hull).
HTAB = np.linspace(0, 1.8, 37)
UTAB = np.linspace(0, LOA, 45)
inner = np.zeros((len(UTAB), len(HTAB)))
for a, u in enumerate(UTAB):
    H, B = section(u, 80)
    for b_, h in enumerate(HTAB):
        inner[a, b_] = max(0.0, float(np.interp(h, H, B, left=0, right=0)) - PLANK_T - 0.07) if H[0] <= h <= H[-1] else 0

# ---- ceiling: loose boards laid on the floor timbers (Atiqot 19: "may have consisted of loose boards"), from the
# stern deck to the bow deck. 0.02 m thick, about 0.2 m wide (estimates).
def inner_b(u, h):
    return float(np.interp(h, HTAB, inner[int(np.argmin(abs(UTAB - u)))]))
CEIL = 0.235                                     # top of the ceiling amidships, above the floors (keel top + plank + frame)
def ceil_h(u):
    return max(CEIL, float(hb(u)) + 0.11)
boards = []
for c in np.arange(-0.75, 0.76, 0.215):
    seg = []
    for u in np.linspace(1.75, 7.3, 24):
        h = ceil_h(u); w = inner_b(u, h + 0.02)
        if abs(c) + 0.1 < w: seg.append((u, h))
    if len(seg) < 3: continue
    u0, u1 = seg[0][0], seg[-1][0]
    n = max(2, int((u1 - u0) / 0.3))
    for kk in range(n):
        ua, ub = u0 + (u1 - u0) * kk / n, u0 + (u1 - u0) * (kk + 1) / n
        ha, hb_ = ceil_h(ua), ceil_h(ub)
        cz, cy = (ua + ub) / 2 - MID, (ha + hb_) / 2 - 0.01
        dz, dy = (ub - ua) / 2, (hb_ - ha) / 2
        ax = np.array([0.1, 0, 0]); az = np.array([0, dy, dz]); ay = np.array([0, 0.01, 0])
        wood.box((c, cy, cz), ax, ay, az)
    boards.append(round(float(c), 3))

# ---- decks: a large stern deck for the seine net, a small bow deck (Atiqot 19; Steffy 1994). Lengths follow
# Charlton's model (about a quarter of the hull) for the stern; heights are estimates (room under the stern deck to
# crawl in and sleep: Wachsmann's sandbag "pillow").
STERN_DECK = (0.18, 1.90, 1.00)                  # u from, u to, height of the top
BOW_DECK = (7.40, 8.62, 1.06)
def deck(u0, u1, h):
    for u in np.arange(u0, u1 - 1e-6, 0.16):
        w = inner_b(u + 0.08, h - 0.03) + 0.05
        if w < 0.08: continue
        wood.box((0, h - 0.0125, u + 0.08 - MID), [w, 0, 0], [0, 0.0125, 0], [0, 0, 0.077])
    for u in (u0 + 0.15, (u0 + u1) / 2, u1 - 0.06):      # beams under the boards
        w = inner_b(u, h - 0.08) + 0.04
        pitch.box((0, h - 0.06, u - MID), [w, 0, 0], [0, 0.035, 0], [0, 0, 0.04])
deck(*STERN_DECK); deck(*BOW_DECK)

# ---- thwarts, risers, mast step, mast thwart: thwarts are not attested; four rowers need two benches and the mast
# a partner (estimates). Mast step: a block nailed to the keel just forward of midships (Wachsmann 1991; Charlton).
THWARTS = [(3.40, 0.80, 'rowers aft'), (4.55, 0.86, 'mast'), (5.62, 0.80, 'rowers forward')]
for u, h, _ in THWARTS:
    w = inner_b(u, h - 0.03) + 0.04
    wood.box((0, h - 0.025, u - MID), [w, 0, 0], [0, 0.025, 0], [0, 0, 0.13 if _ != 'mast' else 0.16])
for side in (1, -1):        # risers carrying the thwarts' ends
    pts = []
    for u in np.linspace(2.8, 6.2, 14):
        pts.append((side * (inner_b(u, 0.74) + 0.015), 0.745, u - MID))
    wood.tube(pts, 0.025, sides=4, sx=0.7, uvlen=1.6)
MAST_U = 4.55
pitch.box((0, float(hb(MAST_U)) + 0.06, MAST_U - MID), [0.09, 0, 0], [0, 0.06, 0], [0, 0, 0.26])

# ---- caprail and tholes: a rail on top of the sheer (Steffy's "length at caprail"), 0.07 x 0.05 m (estimate); tholes
# for four oars (Charlton's model; Josephus's four sailors a boat) aft of each rowing thwart.
for side in (1, -1):
    pts = []
    for i in range(NU):
        if us[i] < 0.05 or us[i] > LOA - 0.05: continue
        p = S(i, 1.0) * [side, 1, 1]
        pts.append(p + [-side * 0.02, 0.025, 0])
    wood.tube(pts, 0.035, sides=4, sx=1.1, uvlen=1.6, up=[0, 1, 0])
THOLES = []
for u, h, kind in THWARTS:
    if kind == 'mast': continue
    tu = u - 0.32
    i = int(np.argmin(abs(us - tu)))
    for side in (1, -1):
        p = S(i, 1.0) * [side, 1, 1] + [-side * 0.02, 0.05, 0]
        wood.tube([p, p + [0, 0.20, 0]], 0.022, sides=6, uvlen=1.6)
        THOLES.append({'u': round(float(us[i]), 3), 'side': side, 'x': round(float(p[0]), 3), 'y': round(float(p[1]), 3), 'z': round(float(p[2]), 3)})

# ---- the sandbags of Mark 4:38 (Wachsmann: ballast "pillows" of about 25 kg in pairs, kept under the stern deck)
def bag(c, l, w, hgt, yaw):
    m = Mesh()
    nu, nv = 10, 8
    rows = []
    for a in range(nu + 1):
        s = a / nu * math.pi
        for b_ in range(nv + 1):
            t = b_ / nv * 2 * math.pi
            x = math.cos(s) * l / 2
            y = math.sin(s) ** 0.6 * math.sin(t) * hgt / 2
            z = math.sin(s) ** 0.6 * math.cos(t) * w / 2
            if y < -hgt * 0.25: y = -hgt * 0.25 - (y + hgt * .25) * .1
            m.p.append(np.array(c) + [x * math.cos(yaw) - z * math.sin(yaw), y, x * math.sin(yaw) + z * math.cos(yaw)])
            m.uv.append((a / nu, b_ / nv))
    for a in range(nu):
        for b_ in range(nv):
            i0 = a * (nv + 1) + b_; i1 = i0 + nv + 1
            m.i += [(i0, i0 + 1, i1), (i0 + 1, i1 + 1, i1)]
    sack.merge(m)
SANDBAGS = [((0.0, CEIL + 0.11, 1.62 - MID), 0.62, 0.36, 0.2, 0.25), ((0.0, CEIL + 0.11, 1.2 - MID), 0.6, 0.35, 0.22, -0.1)]
for c, l, w, hgt, yaw in SANDBAGS: bag(c, l, w, hgt, yaw)

# ---- loose gear as separate nodes: the mast and yard, oars and steering oars
rig, oar, rudder = Mesh(), Mesh(), Mesh()
MAST_H = 6.0                 # masthead above the baseline: estimate (Migdal mosaic proportions vs the museum drawing)
rig.tube([(0, float(hb(MAST_U)) + 0.1, 0), (0, MAST_H, 0)], [0.065, 0.045], sides=10, uvlen=1.6)
YARD = 5.2                   # estimate for a sail about 4.8 m wide
yx = np.linspace(-YARD / 2, YARD / 2, 9)
rig.tube(np.stack([yx, np.full_like(yx, MAST_H - 0.35), np.zeros_like(yx)], 1), 0.045 - 0.02 * np.abs(yx / (YARD / 2)) ** 2, sides=8, uvlen=1.6, up=[0, 1, 0])
OAR = 4.3                    # estimate: inboard about half-beam + 0.15 m, 1 : 2.3 inboard to outboard
ox = np.linspace(0, OAR, 14)  # pivot at the thole: x = 0 at the thole, -1.25 handle, + outboard
ox -= 1.25
loom_r = np.where(ox < -1.0, 0.018, np.where(ox < 2.2, 0.03 - 0.006 * np.clip(ox / 2.2, 0, 1), 0.02))
oar.tube(np.stack([ox, np.zeros_like(ox), np.zeros_like(ox)], 1), loom_r, sides=7, uvlen=1.6)
oar.box((OAR - 1.25 - 0.32, 0, 0), [0.32, 0, 0], [0, 0, 0.012], [0, 0.07, 0])      # blade 0.64 x 0.14 (estimate)
# Steering oar at each stern quarter: loom 2.9 m, blade 1.0 x 0.26 m (estimates); pivot where it is lashed to the hull.
rx = np.linspace(-1.1, 1.8, 10)
rudder.tube(np.stack([np.zeros_like(rx), -rx, np.zeros_like(rx)], 1), 0.038, sides=8, uvlen=1.6)
rudder.box((0, -1.35, 0), [0, 0, 0.13], [0, 0.5, 0], [0.025, 0, 0])

# ---- GLB writer
def glb(meshes, path):
    bins, views, accs, gmeshes, nodes, mats = bytearray(), [], [], [], [], []
    def view(data, target=None):
        nonlocal bins
        while len(bins) % 4: bins += b'\0'
        views.append({'buffer': 0, 'byteOffset': len(bins), 'byteLength': len(data), **({'target': target} if target else {})})
        bins += data
        return len(views) - 1
    def acc(arr, kind, comp, target):
        v = view(arr.tobytes(), target)
        a = {'bufferView': v, 'componentType': comp, 'count': int(arr.shape[0] if arr.ndim > 1 else arr.size), 'type': kind}
        if kind == 'VEC3': a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    names = []
    for name, (m, mat, pos) in meshes.items():
        if mat not in names: names.append(mat); mats.append({'name': mat, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.8}})
        P_, N_, UV, I = m.arrays()
        prim = {'attributes': {'POSITION': acc(P_, 'VEC3', 5126, 34962), 'NORMAL': acc(N_, 'VEC3', 5126, 34962), 'TEXCOORD_0': acc(UV, 'VEC2', 5126, 34962)},
                'indices': acc(I, 'SCALAR', 5125, 34963), 'material': names.index(mat)}
        gmeshes.append({'name': name, 'primitives': [prim]})
        nodes.append({'name': name, 'mesh': len(gmeshes) - 1, **({'translation': list(pos)} if pos else {})})
        print(f'  {name}: {len(I) // 3} triangles')
    js = {'asset': {'version': '2.0', 'generator': 'vrtor galilee boat.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
          'nodes': nodes, 'meshes': gmeshes, 'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bins)}]}
    j = json.dumps(js).encode()
    while len(j) % 4: j += b' '
    while len(bins) % 4: bins += b'\0'
    data = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(bins)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bins), 0x004E4942) + bins
    path.write_bytes(data)

MAST_Z = MAST_U - MID
glb({'hull_pitch': (pitch, 'pitch', None), 'hull_wood': (wood, 'wood', None), 'sandbags': (sack, 'sack', None),
     'mast': (rig, 'wood', (0, 0, MAST_Z)), 'oar': (oar, 'wood', None), 'rudder': (rudder, 'wood', None)}, out / 'boat.glb')

hull = {
    'loa': LOA, 'mid': MID, 'utab': UTAB.round(3).tolist(), 'htab': HTAB.round(3).tolist(), 'inner': inner.round(3).tolist(),
    'sheer': [[round(float(u), 3), round(float(sheer(u)), 3), round(float(bsheer(u)), 3)] for u in np.linspace(0, LOA, 23)],
    'ceiling': [[round(float(u), 3), round(ceil_h(u), 3)] for u in np.linspace(1.75, 7.3, 12)],
    'sternDeck': STERN_DECK, 'bowDeck': BOW_DECK, 'thwarts': THWARTS, 'mast': {'u': MAST_U, 'height': MAST_H, 'yard': YARD, 'yardY': MAST_H - 0.35},
    'tholes': THOLES, 'oar': OAR, 'frames': len(frames), 'boards': boards,
    'sandbags': [[c[0], c[1], c[2]] for c, *_ in SANDBAGS],
}
(out / 'hull.json').write_text(json.dumps(hull))
print('frames', len(frames), 'ceiling boards', len(boards))

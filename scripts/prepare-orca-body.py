"""Make the living orca for /orca: its body (a male and a female) and its skin.

The body is wrapped round the University of Pisa's skeleton (scripts/prepare-orca.py), in the skeleton's own frame:
metres, glTF axes, +Z toward the snout, +Y up, the lowest bone at y = 0. Where the bones don't say, it follows:
- the side view: outline and colour pattern of "Orca sexual dimorphism" (Commons, CC0) and NOAA's killer whale types,
  checked against photographs;
- the width along the body: NOAA's photograph from above of J-50's mother (public domain), shape only;
- flippers and flukes: photographs of wild and captive animals (Commons).
It is a reconstruction, not a scan.

The whole animal is one solid (distance fields blended together), so fins grow out of the body with no seam.

  uv run --no-project --with numpy --with scipy --with scikit-image --with pillow --with matplotlib \\
    --with fast-simplification python scripts/prepare-orca-body.py <work dir>
  blender -b --python scripts/prepare-orca-body.py -- <work dir>      # packs the .glb files

Writes apps/orca/public/models/orca-male.glb, orca-female.glb and orca-skin.webp.
"""
import sys
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / 'apps/orca/public/models'
WORK = Path(sys.argv[-1])

SNOUT, TAIL = 3.24, -3.36
# z, top, bottom, half width, middle (x)
PROFILE = np.array([
  [3.24, 0.640, 0.612, 0.015, -0.10],
  [3.225, 0.685, 0.575, 0.065, -0.10],
  [3.19, 0.730, 0.535, 0.110, -0.10],
  [3.12, 0.795, 0.490, 0.160, -0.10],
  [3.00, 0.905, 0.425, 0.225, -0.105],
  [2.80, 1.045, 0.345, 0.315, -0.11],
  [2.50, 1.185, 0.235, 0.415, -0.115],
  [2.20, 1.255, 0.130, 0.490, -0.11],
  [1.90, 1.295, 0.035, 0.550, -0.08],
  [1.60, 1.325, -0.050, 0.595, -0.04],
  [1.20, 1.350, -0.095, 0.620, -0.035],
  [0.80, 1.365, -0.100, 0.622, -0.06],
  [0.40, 1.370, -0.075, 0.610, -0.10],
  [0.00, 1.358, -0.025, 0.580, -0.13],
  [-0.40, 1.325, 0.040, 0.530, -0.13],
  [-0.80, 1.270, 0.115, 0.455, -0.12],
  [-1.20, 1.195, 0.190, 0.370, -0.10],
  [-1.60, 1.100, 0.260, 0.285, -0.08],
  [-2.00, 0.985, 0.320, 0.205, -0.065],
  [-2.40, 0.835, 0.355, 0.135, -0.05],
  [-2.70, 0.690, 0.375, 0.088, -0.04],
  [-2.95, 0.580, 0.392, 0.062, -0.035],
  [-3.15, 0.510, 0.405, 0.048, -0.03],
  [-3.36, 0.462, 0.420, 0.018, -0.03],
])


def column(k):
  from scipy.interpolate import PchipInterpolator
  p = PROFILE[::-1]
  f = PchipInterpolator(p[:, 0], p[:, k])
  return lambda z: f(np.clip(z, TAIL, SNOUT))


# ------------------------------------------------------------------ shape

def chaikin(pts, n=3):
  p = np.array(pts, float)
  for _ in range(n):
    q = np.roll(p, -1, 0)
    p = np.stack([0.75 * p + 0.25 * q, 0.25 * p + 0.75 * q], 1).reshape(-1, 2)
  return p


def polygon_sdf(x, y, pts):
  """Signed distance to a closed polygon (negative inside)."""
  from matplotlib.path import Path as MPath
  from scipy.spatial import cKDTree
  p = np.array(pts)
  q = np.roll(p, -1, 0)
  t = np.linspace(0, 1, 24, endpoint=False)[:, None, None]
  dense = (p + (q - p) * t).reshape(-1, 2)
  xy = np.c_[x.ravel(), y.ravel()]
  d = cKDTree(dense).query(xy, workers=-1)[0]
  inside = MPath(p).contains_points(xy)
  return np.where(inside, -d, d).reshape(x.shape)


def plate(d, n, thick, edge, tmin=0.009):
  """A fin: `d` the in-plane distance to its outline, `n` the distance off its plane, `thick` half thickness."""
  e = np.clip(-d / edge, 0, 1)
  th = tmin + (np.maximum(thick, tmin) - tmin) * np.sqrt(e * (2 - e))
  out = np.maximum(np.abs(n) - th, 0)
  return np.where(d < 0, np.abs(n) - th, np.hypot(np.maximum(d, 0), out))


def smin(a, b, k):
  h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
  return b + (a - b) * h - k * h * (1 - h)


# The outline drawing's pixels, to the skeleton's metres.
PX = (SNOUT - TAIL + 0.0) / 1197
DORSAL = {
  'male': [(486, 330), (488, 292), (512, 258), (528, 220), (547, 160), (569, 95), (588, 50), (604, 38), (616, 48), (619, 85), (624, 140), (633, 228), (640, 290), (642, 330)],
  'female': [(492, 330), (494, 292), (520, 268), (540, 232), (556, 196), (576, 170), (596, 158), (606, 164), (603, 182), (606, 214), (616, 252), (636, 290), (640, 330)],
}
FLIPPER = {'male': (1.26, 0.70), 'female': (1.00, 0.52)}
FLUKE = [(0.0, -2.72), (0.07, -2.88), (0.20, -2.97), (0.42, -3.07), (0.64, -3.22), (0.82, -3.41), (0.92, -3.60), (0.93, -3.68), (0.87, -3.66), (0.70, -3.56), (0.48, -3.50), (0.26, -3.48), (0.09, -3.45), (0.02, -3.37), (0.0, -3.34)]


def solid(sex, step):
  top, bottom, wide, mid = (column(k) for k in (1, 2, 3, 4))
  xs = np.arange(-1.15, 1.16, step, dtype=np.float32)
  ys = np.arange(-0.50, 3.02 if sex == 'male' else 2.4, step, dtype=np.float32)
  zs = np.arange(-3.80, 3.34, step, dtype=np.float32)
  f = np.empty((len(zs), len(ys), len(xs)), np.float32)
  X2, Y2 = np.meshgrid(xs, ys)
  for i, z in enumerate(zs):
    t, b, w, c = float(top(z)), float(bottom(z)), float(wide(z)), float(mid(z))
    h, cy = (t - b) / 2, (t + b) / 2
    n = 2.15
    r = (np.abs((X2 - c) / w) ** n + np.abs((Y2 - cy) / h) ** n) ** (1 / n)
    d = (r - 1) * min(w, h)
    over = max(z - SNOUT, TAIL - z, 0)
    f[i] = np.hypot(np.maximum(d, 0), over) if over > 0 else d
  Z3 = zs[:, None, None]

  # The dorsal fin: in the plane x = its middle.
  scale = 1.10 if sex == 'male' else 1.0
  pts = chaikin([(SNOUT - (px - 28) * PX, 1.35 + (290 - py) * PX * scale) for px, py in DORSAL[sex]])
  zz, yy = np.meshgrid(zs, ys, indexing='ij')
  d = polygon_sdf(zz, yy, pts)
  h01 = np.clip((yy - 1.3) / 1.4, 0, 1)
  thick = 0.075 * (1 - h01) ** 0.8 + 0.018
  fin = plate(d[:, :, None], xs[None, None, :] + 0.115, thick[:, :, None], 0.28)
  f = smin(f, fin.astype(np.float32), 0.10)

  # The flukes: a level sheet that droops a little toward its tips.
  pts = chaikin(FLUKE, 2)
  both = np.r_[pts, (pts * [-1, 1])[::-1]]
  zi = zs < -2.4
  zz, xx = np.meshgrid(zs[zi], xs, indexing='ij')
  xc = xx + 0.032
  d = polygon_sdf(xc, zz, both)
  y0 = 0.452 + 0.05 * np.clip(zz + 3.1, -0.6, 0.6) - 0.10 * (np.abs(xc) / 0.93) ** 2
  thick = 0.055 * np.clip(1 - np.abs(xc) / 1.0, 0, 1) + 0.016
  fl = plate(d[:, None, :], ys[None, :, None] - y0[:, None, :], thick[:, None, :], 0.20)
  f[zi] = smin(f[zi], fl.astype(np.float32), 0.08)

  # The flippers: rounded paddles over the hand bones, out, down and back.
  length, chord = FLIPPER[sex]
  zi = (zs > 0.0) & (zs < 2.4)
  yi = ys < 1.2
  zz, yy, xx = np.meshgrid(zs[zi], ys[yi], xs, indexing='ij')
  for side in (-1, 1):
    root = np.array([-0.04 + side * 0.40, 0.50, 1.72])
    along = np.array([side * 0.46, -0.58, -1.0])
    along /= np.linalg.norm(along)
    ahead = np.array([side * 0.10, 0.10, 1.0])
    ahead -= along * ahead.dot(along)
    ahead /= np.linalg.norm(ahead)
    # Leading edge first: `across` grows forward and outward.
    normal = np.cross(along, ahead)
    p = np.stack([xx - root[0], yy - root[1], zz - root[2]], -1).astype(np.float32)
    s, c, n = p @ along, p @ ahead, p @ normal
    k = length
    outline = chaikin([(-0.10, 0.16), (0.10 * k, 0.25 * chord), (0.35 * k, 0.43 * chord), (0.65 * k, 0.47 * chord), (0.90 * k, 0.33 * chord), (1.02 * k, 0.06 * chord), (0.98 * k, -0.26 * chord), (0.80 * k, -0.48 * chord), (0.55 * k, -0.52 * chord), (0.30 * k, -0.42 * chord), (0.10 * k, -0.30 * chord), (-0.10, -0.16)], 3)
    d = polygon_sdf(s, c, outline)
    # A gentle curl down the length.
    n = n + side * 0.06 * np.clip(s / k, 0, 1) ** 2
    thick = 0.075 * np.clip(1 - s / k, 0, 1) + 0.022
    fp = plate(d, n, thick, 0.22)
    sub = f[np.ix_(zi, yi)]
    f[np.ix_(zi, yi)] = smin(sub, fp.astype(np.float32), 0.09)
  return xs, ys, zs, f


def mesh(sex, step=0.013, triangles=30000):
  import fast_simplification
  from scipy.ndimage import gaussian_filter
  from skimage.measure import marching_cubes
  xs, ys, zs, f = solid(sex, step)
  f = gaussian_filter(np.clip(f, -0.2, 0.2), 0.8)
  v, faces, _, _ = marching_cubes(f, 0.0)
  v = np.c_[xs[0] + v[:, 2] * step, ys[0] + v[:, 1] * step, zs[0] + v[:, 0] * step]
  # Axes went in as z, y, x: turn the triangles the right way out.
  a, b, c = v[faces[:, 0]], v[faces[:, 1]], v[faces[:, 2]]
  if np.einsum('ij,ij->', a, np.cross(b, c)) < 0:
    faces = faces[:, ::-1]
  v, faces = smooth(v, faces, 12)
  v2, f2 = fast_simplification.simplify(v.astype(np.float32), faces.astype(np.int32), target_count=triangles, agg=4)
  n = normals(v2, f2)
  print('MESH', sex, len(v2), len(f2), v2.min(0).round(2), v2.max(0).round(2))
  return v2, f2, n


def smooth(v, f, rounds):
  """Taubin smoothing: takes out the grid's steps without shrinking the animal."""
  from scipy.sparse import coo_matrix, diags
  e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
  a = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v), len(v))).tocsr()
  a = ((a + a.T) > 0).astype(float)
  a = diags(1 / np.maximum(a.sum(1).A1 if hasattr(a.sum(1), 'A1') else np.asarray(a.sum(1)).ravel(), 1)) @ a
  for _ in range(rounds):
    v = v + 0.5 * (a @ v - v)
    v = v - 0.53 * (a @ v - v)
  return v, f


def normals(v, f):
  c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
  n = np.zeros_like(v)
  for k in range(3):
    np.add.at(n, f[:, k], c)
  return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


# ------------------------------------------------------------------ skin

W, H = 2048, 1536
BODY_ROWS = 1216          # the body unrolled: snout at u = 1, tail at 0; back at the top, belly at the foot (both sides share it)
U_TAIL, U_SNOUT = -3.5, 3.3
FLUKE_BOX = (8, 1232, 792, 1528)   # x0, y0, x1, y1: the flukes' undersides, seen from above
FLUKE_X, FLUKE_Z = 1.0, (-3.8, -2.6)
DARK = (1400, 1400)       # plain black, for fins


def uvs(v, f, n, sex):
  """Splits the mesh where the skin does. Returns vertices, faces, normals and uv (v down, as in the image)."""
  top, bottom, wide, mid = (column(k) for k in (1, 2, 3, 4))
  z = v[:, 2]
  t, b = top(z), bottom(z)
  th = np.abs(np.arctan2((v[:, 0] - mid(z)) / wide(z), (v[:, 1] - (t + b) / 2) / ((t - b) / 2)))
  body = np.c_[(z - U_TAIL) / (U_SNOUT - U_TAIL), th / np.pi * (BODY_ROWS - 1) / H + 0.5 / H]
  x0, y0, x1, y1 = FLUKE_BOX
  under = np.c_[(x0 + (v[:, 0] + 0.032 + FLUKE_X) / (2 * FLUKE_X) * (x1 - x0)) / W, (y0 + (v[:, 2] - FLUKE_Z[0]) / (FLUKE_Z[1] - FLUKE_Z[0]) * (y1 - y0)) / H]
  dark = np.c_[(DARK[0] + v[:, 2] * 40) / W, (DARK[1] + v[:, 0] * 40) / H]
  # What each triangle is part of.
  c = v[f].mean(1)
  cn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
  ct, cb, cw, cm = top(c[:, 2]), bottom(c[:, 2]), wide(c[:, 2]), mid(c[:, 2])
  r = np.hypot((c[:, 0] - cm) / cw, (c[:, 1] - (ct + cb) / 2) / ((ct - cb) / 2))
  part = np.zeros(len(f), int)
  flipper = (r > 1.10) & (c[:, 1] < 0.6) & (c[:, 2] > 0.1) & (c[:, 2] < 2.2)
  fluke = (c[:, 2] < -3.02) | ((c[:, 2] < -2.6) & (np.abs(c[:, 0] + 0.032) > cw * 1.6))
  part[flipper] = 1
  part[fluke & (cn[:, 1] >= 0)] = 1
  part[fluke & (cn[:, 1] < 0)] = 2
  part[(r > 1.15) & (c[:, 1] > 1.3)] = 1
  V, F, N, T, base = [], [], [], [], 0
  for k, uv in enumerate((body, dark, under)):
    tri = f[part == k]
    used, inv = np.unique(tri, return_inverse=True)
    V.append(v[used]); N.append(n[used]); T.append(uv[used]); F.append(inv.reshape(-1, 3) + base)
    base += len(used)
  return np.concatenate(V), np.concatenate(F), np.concatenate(N), np.concatenate(T)


# The colour pattern, traced from the outline drawing (its pixels).
TOP_PX = [(28, 365), (50, 345), (80, 325), (137, 309), (183, 301), (240, 296), (410, 288), (480, 286), (640, 290), (830, 313), (1055, 337), (1118, 345), (1225, 352)]
BOTTOM_PX = [(28, 372), (40, 392), (68, 415), (112, 438), (233, 480), (400, 517), (460, 529), (560, 534), (640, 533), (715, 525), (825, 498), (910, 475), (980, 454), (1037, 438), (1087, 415), (1137, 384), (1225, 372)]
CHIN = [(33, 383), (40, 382.5), (60, 386), (85, 388), (118, 387), (140, 391), (156, 396), (165, 391), (178, 395), (192, 401), (210, 414), (228, 430), (240, 447), (247, 458), (243, 470), (232, 484), (228, 640), (33, 640)]
FLANK = [(596, 560), (606, 533), (622, 521), (645, 490), (670, 470), (705, 454), (740, 440), (770, 433), (800, 429), (825, 428), (845, 430), (865, 437), (879, 445), (880, 453), (870, 461), (820, 485), (770, 500), (727, 511), (720, 515), (724, 522), (732, 560)]
EYE = [(150, 364), (156, 358), (168, 356), (185, 358), (205, 361), (228, 364), (248, 367), (260, 371), (264, 376), (257, 381), (240, 388), (225, 392), (208, 393), (190, 389), (172, 382), (157, 373)]
SADDLE = [(570, 335), (572, 325), (577, 317), (590, 305), (608, 299), (625, 294), (650, 291), (700, 297), (760, 305), (830, 313), (790, 316), (742, 316), (692, 319), (680, 323), (672, 329), (660, 343), (650, 353), (632, 367), (615, 379), (603, 386), (580, 393), (560, 397), (536, 398), (555, 393), (572, 387), (584, 378), (583, 371), (575, 356)]
STOCK = [(1080, 440), (1085, 416), (1089, 406), (1094, 400), (1105, 389), (1120, 380), (1140, 378), (1160, 392), (1150, 440)]


def skin(path):
  from matplotlib.path import Path as MPath
  from PIL import Image
  from scipy.ndimage import gaussian_filter
  SS = 2
  rng = np.random.default_rng(7)
  top, bottom, wide = (column(k) for k in (1, 2, 3))
  w, h = W * SS, BODY_ROWS * SS
  z = U_TAIL + (np.arange(w) + 0.5) / w * (U_SNOUT - U_TAIL)
  th = (np.arange(h) + 0.5) / h * np.pi
  n = 2.15
  down = -np.cos(th) / (np.abs(np.sin(th)) ** n + np.abs(np.cos(th)) ** n) ** (1 / n)   # -1 at the back, 1 at the belly
  px = 28 + (SNOUT - z) / PX
  pt = np.interp(px, *np.array(TOP_PX).T)
  pb = np.interp(px, *np.array(BOTTOM_PX).T)
  py = pt[None, :] + (pb - pt)[None, :] * (down[:, None] + 1) / 2
  pxg = np.broadcast_to(px, py.shape)
  # Edges as hair-fine and uneven as on the animal.
  wob = lambda s, a: a * gaussian_filter(rng.standard_normal(py.shape).astype(np.float32), s) * s * 3.5
  jx, jy = wob(26, 0.30) + wob(5, 0.07), wob(26, 0.30) + wob(5, 0.07)
  pts = np.c_[(pxg + jx).ravel(), (py + jy).ravel()]

  def shape(poly, rounds=2):
    return MPath(chaikin(poly, rounds)).contains_points(pts).reshape(py.shape)

  white = shape(CHIN, 1) | shape(FLANK) | shape(EYE) | shape(STOCK)
  # Under the belly, out of sight from the side: a white band from the chin to past the navel.
  half = np.interp(px, [38, 60, 225, 300, 400, 500, 600, 720, 790, 830], [0.0, 0.6, 0.60, 0.36, 0.32, 0.44, 0.62, 0.34, 0.18, 0.0])
  white |= (np.pi - th)[:, None] + jy * 0.006 < half[None, :]
  saddle = gaussian_filter(shape(SADDLE).astype(np.float32), 9)

  tone = lambda s: (lambda g: g / g.std())(gaussian_filter(rng.standard_normal(py.shape).astype(np.float32), s))
  mottle = 0.6 * tone(40) + 0.4 * tone(9)
  black = np.stack([0.020 + 0.003 * mottle, 0.021 + 0.003 * mottle, 0.024 + 0.003 * mottle], -1)
  # Black skin greys toward the belly and the snout, where light and wear show.
  pale = np.stack([0.80 + 0.018 * mottle, 0.81 + 0.018 * mottle, 0.79 + 0.016 * mottle], -1)
  grey = np.stack([0.20 + 0.015 * mottle, 0.205 + 0.015 * mottle, 0.21 + 0.015 * mottle], -1)
  wm = gaussian_filter(white.astype(np.float32), 1.3)[..., None]
  img = black * (1 - saddle[..., None]) + grey * saddle[..., None]
  img = img * (1 - wm) + pale * wm

  # Scars: the rake marks of other orcas' teeth, in threes and fours.
  marks = np.zeros(py.shape, np.float32)
  for _ in range(46):
    cx, cy = rng.uniform(0.12, 0.9) * w, rng.uniform(0.06, 0.62) * h
    a, l = rng.uniform(-0.5, 0.5), rng.uniform(60, 240) * SS / 2
    for k in range(rng.integers(2, 5)):
      s = np.linspace(-l / 2, l / 2, int(l * 2))
      bend = rng.uniform(-0.15, 0.15) * (s / l) ** 2 * l
      X = (cx + s * np.cos(a) - (k * 9 + bend) * np.sin(a)).astype(int)
      Y = (cy + s * np.sin(a) + (k * 9 + bend) * np.cos(a)).astype(int)
      ok = (X >= 0) & (X < w) & (Y >= 0) & (Y < h)
      marks[Y[ok], X[ok]] = np.maximum(marks[Y[ok], X[ok]], (np.cos(s / l * np.pi) ** 0.5 * rng.uniform(0.3, 1))[ok])
  marks = np.clip(gaussian_filter(marks, 1.6) * 3.0, 0, 1)[..., None]
  img = img * (1 - 0.10 * marks * wm) + 0.055 * marks * (1 - wm)

  def spot(cx, cy, rx, ry):
    # An ellipse, in the drawing's pixels.
    return ((pxg - cx) / rx) ** 2 + ((py - cy) / ry) ** 2

  # The mouth: a dark line along the top of the white chin, dropping at the corner.
  mouth_y = np.interp(px, [28, 38, 60, 85, 118, 140, 156], [379, 382, 387, 389.5, 389, 393, 398])
  line = np.exp(-((py - mouth_y) / 0.9) ** 2) * ((px > 36) & (px < 157))[None, :]
  img *= 1 - 0.75 * line[..., None]
  # The eye, below the front of its patch; the lids a little paler than the skin round them.
  e = spot(143, 384, 4.2, 2.7)
  ring = np.exp(-((np.sqrt(e) - 1.25) / 0.28) ** 2)[..., None]
  img = img * (1 - ring * 0.6) + 0.075 * ring * 0.6
  img = np.where((e < 1)[..., None], 0.004, img)
  img = np.where((spot(142, 383.2, 0.9, 0.7) < 1)[..., None], 0.30, img)
  # The blowhole: a crescent on top of the head, behind the bulge of the melon.
  a = th[:, None] * 0.36          # metres round from the top
  dz = z[None, :] - 2.36
  crescent = np.abs(dz + 2.2 * a * a) - 0.010
  img = np.where(((crescent < 0) & (a < 0.085))[..., None], 0.004, img)
  lip = np.exp(-((crescent - 0.012) / 0.012) ** 2) * (a < 0.11)
  img = img * (1 - lip[..., None] * 0.5) + 0.05 * lip[..., None] * 0.5

  full = np.zeros((H * SS, W * SS, 3), np.float32) + np.array([0.020, 0.021, 0.024], np.float32)
  full[:h] = img
  # The flukes' undersides: white, with a black border.
  x0, y0, x1, y1 = (k * SS for k in FLUKE_BOX)
  gx = ((np.arange(x0, x1) + 0.5 - x0) / (x1 - x0) * 2 - 1) * FLUKE_X
  gz = FLUKE_Z[0] + (np.arange(y0, y1) + 0.5 - y0) / (y1 - y0) * (FLUKE_Z[1] - FLUKE_Z[0])
  xx, zz = np.meshgrid(gx, gz)
  p = chaikin(FLUKE, 2)
  d = polygon_sdf(xx, zz, np.r_[p, (p * [-1, 1])[::-1]])
  wobble = gaussian_filter(rng.standard_normal(d.shape), 12) * 0.12
  wt = 1 / (1 + np.exp((d + 0.050 + wobble) / 0.008))
  wt = np.where(zz > -3.0, np.maximum(wt, (np.abs(xx) < 0.12)), wt)[..., None]
  full[y0:y1, x0:x1] = full[y0:y1, x0:x1] * (1 - wt) + np.array([0.78, 0.79, 0.77]) * wt
  full = full.reshape(H, SS, W, SS, 3).mean((1, 3))
  c = np.clip(full, 0, 1)
  srgb = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)
  Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(path, quality=88, method=6)
  print('SKIN', path.stat().st_size)


def build():
  WORK.mkdir(parents=True, exist_ok=True)
  if '--mesh-only' not in sys.argv:
    skin(OUT / 'orca-skin.webp')
  if '--skin-only' in sys.argv:
    return
  for sex in ('male', 'female'):
    v, f, n = mesh(sex)
    v, f, n, t = uvs(v, f, n, sex)
    np.savez(WORK / f'{sex}.npz', v=v, f=f, n=n, t=t)


def pack():
  """In Blender: the arrays to Draco .glb files."""
  import bpy
  for sex in ('male', 'female'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d = np.load(WORK / f'{sex}.npz')
    to_blender = lambda a: np.c_[a[:, 0], -a[:, 2], a[:, 1]]
    v, n, f, t = to_blender(d['v']), to_blender(d['n']), d['f'], d['t']
    me = bpy.data.meshes.new(f'orca-{sex}')
    me.from_pydata(v.tolist(), [], f.tolist())
    uv = me.uv_layers.new(name='UVMap')
    corner = t[f.ravel()]
    corner = np.c_[corner[:, 0], 1 - corner[:, 1]]      # Blender's v runs up
    uv.data.foreach_set('uv', corner.ravel().astype(np.float32))
    me.polygons.foreach_set('use_smooth', [True] * len(f))
    me.normals_split_custom_set_from_vertices(n.tolist())
    obj = bpy.data.objects.new(f'orca-{sex}', me)
    bpy.context.scene.collection.objects.link(obj)
    mat = bpy.data.materials.new('skin')
    mat.use_nodes = True
    me.materials.append(mat)
    path = OUT / f'orca-{sex}.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_normals=True, export_texcoords=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                              export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=14)
    print('WROTE', path, path.stat().st_size)


if __name__ == '__main__':
  try:
    import bpy  # noqa: F401
    pack()
  except ImportError:
    build()

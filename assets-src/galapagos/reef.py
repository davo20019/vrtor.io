"""Ruled-surface reef fish and the moray, built like swimmers.py: closed rings along the body, each fin its own thin
shell, so a few hundred triangles keep a smooth outline and every surface is labelled for the shaders.

Coordinates are fractions of total length (TL): s from the snout tip (0) to the tail tip (1), y up from the snout's
level, x across. Parts: 0 body, 1 dorsal, 2 anal, 3 caudal, 4 and 5 the right and left pectorals, 6 the pelvics,
7 the eyes; the moray adds 8, its lower jaw, 9 and 11, teeth, and 10, nostrils. Where each number comes from is in
animals.md, Part E.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

from swimmers import Body


def _dense(rows, n=400):
  rows = np.asarray(rows, float)
  return PchipInterpolator(np.arange(len(rows)), rows, axis=0)(np.linspace(0, len(rows) - 1, n))


class Fish(Body):
  """A Body with a fish's cross-section (a superellipse, narrower toward the back) and fins given as blades."""

  def __init__(self, length, rows, sides, steps, n=2.4, count=None, part=0):
    """count: resample the rows to that many rings, closer together at the snout and the tail (steps then 1)."""
    super().__init__(length)
    self.rows = np.asarray([r if len(r) > 4 else (*r, 0.3) for r in rows], float)
    self.n = n
    self.dense = _dense(self.rows)
    rows = self.rows
    if count:
      u = 0.5 - 0.5 * np.cos(np.pi * np.linspace(0, 1, count))
      want = rows[0, 0] + u * (rows[-1, 0] - rows[0, 0])
      rows = np.array([self.dense[np.argmin(abs(self.dense[:, 0] - w))] for w in want])
      steps = 1
    self.rings(part, rows, sides, steps, self._section)

  def _section(self, s, top, bottom, w, lean, c, h):
    e = 2 / self.n
    ce, he = np.sign(c) * abs(c) ** e, np.sign(h) * abs(h) ** e
    y = 0.5 * (top + bottom) + 0.5 * he * (top - bottom)
    return (w * ce * (1 - lean * he), y, 0.5 - s)

  def at(self, s):
    """(top, bottom, half width, lean) of the body at s."""
    d = self.dense
    i = np.argmin(abs(d[:, 0] - s))
    return d[i, 1:]

  def surface_x(self, s, y):
    top, bottom, w, lean = self.at(s)
    he = np.clip((y - 0.5 * (top + bottom)) / max(0.5 * (top - bottom), 1e-6), -1, 1)
    h = np.sign(he) * abs(he) ** (self.n / 2)
    c = np.sqrt(max(0.0, 1 - h * h))
    return w * c ** (2 / self.n) * (1 - lean * he)

  def sheet(self, part, rows, steps, point, k=3):
    """A thin fin as one sheet (drawn from both sides): rows interpolated `steps` times, `k` points across each, from
    point(*row, t) with t from 0 to 1. A quarter of the triangles of a closed shell, and its outline as smooth."""
    rows = np.asarray(rows, float)
    last = len(rows) - 1
    # More samples around the tips of the fork and swept fin margins.
    if steps == 1 and part in (1,2,3) and len(rows) < 16:
      steps = 2
    samples = PchipInterpolator(np.arange(len(rows)), rows, axis=0)(np.linspace(0, last, last * steps + 1))
    base = len(self.vertices)
    for row in samples:
      self.vertices.extend(point(*row, t) for t in np.linspace(0, 1, k))
    self.parts.extend([part] * (len(samples) * k))
    faces = []
    for i in range(len(samples) - 1):
      for j in range(k - 1):
        a, b = i * k + j, (i + 1) * k + j
        faces += [(a, b, a + 1), (a + 1, b, b + 1)]
    self.faces.extend(np.array(faces) + base)

  def blade(self, part, rows, sides=None, steps=2, side=0, flare=0.0, k=3):
    """A fin: rows (s, x, y top, y bottom, half thickness), one vertical segment per row. side 0 for a fin in the
    middle plane; +1/-1 for the right/left one of a pair (x mirrored). `flare` tips the rays back with height. With
    `sides`, a closed shell of that many sides; without, a sheet."""
    sg = side if side else 1
    if part in (1,2) and not side:
      # Bury the base of each fin just beneath the curved trunk. Otherwise
      # thin cracks open along the back and belly when the fish banks.
      rows = np.asarray(rows,float).copy()
      for row in rows:
        if row[0] > self.rows[-1,0]-.026:
          continue
        top,bottom,_,_ = self.at(row[0])
        if part==1:
          row[3] = min(row[3],top-.006)
        else:
          row[2] = max(row[2],bottom+.006)
    if sides:
      self.rings(part, rows, sides, steps, lambda s, x, a, b, r, c, h:
                 (sg * (x + r * c), 0.5 * (a + b) + 0.5 * h * (a - b), 0.5 - s + flare * h * (a - b)))
    else:
      self.sheet(part, rows, steps, lambda s, x, a, b, r, t:
                 (sg * x, a + t * (b - a), 0.5 - s + flare * (0.5 - t) * (a - b)), k)

  def tail(self, rows, sides=None, steps=2, part=3, k=3):
    """The caudal fin: rows (y, s where it starts, s where it ends, half thickness), from the bottom up."""
    if sides:
      self.rings(part, rows, sides, steps, lambda y, a, b, r, c, h: (r * c, y, 0.5 - 0.5 * (a + b) - 0.5 * h * (b - a)))
    else:
      self.sheet(part, rows, steps, lambda y, a, b, r, t: (0.0, y, 0.5 - a - t * (b - a)), k)

  def eyes(self, s, y, r, depth, sides=10):
    x = self.surface_x(s, y)
    for side in (1, -1):
      self.eye(side, x - 0.35 * depth, y, s, depth, r, sides)

  def pectorals(self, rows, hinge, sides=None, steps=2, flare=0.0, part=4, k=3):
    """Both pectorals (parts 4 and 5) and their stroke. hinge: dict with `at` (x, y, s) on the right fin's base, the
    `axis` it turns about (right side, model axes), `amp` in radians, `offset` and `reach` (fractions of TL)."""
    for side in (1, -1):
      self.blade(part if side > 0 else part + 1, rows, sides, steps, side, flare, k)
    if hinge:
      L = self.length
      for side in (1, -1):
        ax = np.array(hinge['axis'], float)
        ax /= np.linalg.norm(ax)
        if side < 0:
          ax = ax * np.array([1, -1, -1])
        out = np.array(hinge.get('out', (0.3, 0, -1)), float)
        out = out / np.linalg.norm(out) * np.array([side, 1, 1])
        x, y, s = hinge['at']
        self.hinges.append({'at': [round(side * x * L, 4), round(y * L, 4), round((0.5 - s) * L, 4)],
                            'axis': [round(float(a), 4) for a in ax], 'amp': hinge['amp'],
                            'offset': hinge.get('offset', 0.0), 'out': [round(float(a), 4) for a in out],
                            'blend': round(side * hinge.get('reach', 0.05) * L, 4)})

  def pelvics(self, rows, sides=None, steps=2, part=6, k=3):
    for side in (1, -1):
      self.blade(part, rows, sides, steps, side, k=k)


# ------------------------------------------------------------------ barberfish

def barberfish():
  """Barberfish, Johnrandallia nigrirostris, 0.16 m TL. Side outline from Gilbert & Starks 1904 Pl. XXIV (animals.md
  C.2), checked over the Ilyes photos: a deep disc with a steep, concave forehead and a short pointed snout; one
  continuous dorsal, XII stiff spines rising to 0.14 TL then the scaly, rounded soft part ending over the peduncle;
  caudal truncate; pectoral 0.24 TL; pelvic 0.22 TL with a stout spine."""
  f = Fish(0.16, [
    (0.000, 0.010, -0.006, 0.004, 0.0),
    (0.025, 0.026, -0.024, 0.011, 0.0),
    (0.055, 0.052, -0.052, 0.020, 0.1),
    (0.095, 0.110, -0.090, 0.032, 0.2),
    (0.150, 0.215, -0.135, 0.043, 0.3),
    (0.210, 0.320, -0.170, 0.050, 0.4),
    (0.290, 0.395, -0.200, 0.055, 0.45),
    (0.390, 0.410, -0.212, 0.056, 0.45),
    (0.490, 0.402, -0.216, 0.054, 0.45),
    (0.590, 0.378, -0.212, 0.049, 0.45),
    (0.680, 0.328, -0.192, 0.041, 0.4),
    (0.760, 0.250, -0.145, 0.031, 0.35),
    (0.815, 0.155, -0.052, 0.020, 0.3),
    (0.850, 0.122, 0.002, 0.014, 0.2),
    (0.875, 0.120, 0.006, 0.009, 0.1),
  ], 14, 2)
  # Dorsal: the spines from 0.24 TL, tallest 5th to 7th, then the soft part's rounded lobe to 0.86.
  # Spiny dorsal: XII spines from 0.24 TL, the tips standing clear of the notched membrane, the last ones tallest.
  tips = np.interp(np.linspace(0.245, 0.475, 12), [0.245, 0.27, 0.30, 0.35, 0.40, 0.45, 0.475],
                   [0.40, 0.445, 0.468, 0.505, 0.518, 0.530, 0.515])
  spiny = []
  for i, (sx, top) in enumerate(zip(np.linspace(0.245, 0.475, 12), tips)):
    base = 0.33 + 0.06 * min(1, (sx - 0.24) / 0.06)
    spiny += [(sx - 0.006, 0, top - 0.030 - 0.01 * (i == 0), base, 0), (sx, 0, top, base, 0)]
  spiny += [(0.49, 0, 0.47, 0.388, 0)]
  f.blade(1, spiny, steps=1)
  # Soft dorsal: scaly at its base, a rounded lobe ending over the peduncle.
  f.blade(1, [
    (0.478, 0, 0.490, 0.388, 0.003), (0.525, 0, 0.470, 0.378, 0.0032), (0.600, 0, 0.428, 0.345, 0.0035),
    (0.680, 0, 0.396, 0.295, 0.0035), (0.750, 0, 0.368, 0.230, 0.003), (0.800, 0, 0.333, 0.170, 0.0028),
    (0.828, 0, 0.296, 0.138, 0.0024), (0.848, 0, 0.240, 0.128, 0.002), (0.862, 0, 0.170, 0.135, 0.0012)],
    steps=2)
  # Anal: III spines from 0.55, a squarish soft lobe to -0.28 TL, ending over the peduncle with the dorsal.
  f.blade(2, [
    (0.545, 0, -0.170, -0.205, 0.0025), (0.575, 0, -0.180, -0.245, 0.003), (0.615, 0, -0.175, -0.278, 0.0035),
    (0.680, 0, -0.155, -0.280, 0.0035), (0.730, 0, -0.120, -0.270, 0.003), (0.775, 0, -0.075, -0.225, 0.003),
    (0.815, 0, -0.030, -0.185, 0.0026), (0.840, 0, 0.000, -0.150, 0.0022), (0.856, 0, 0.008, -0.085, 0.0012)],
    steps=2)
  # Caudal: truncate, 0.25 TL high at its margin.
  f.tail([(-0.068, 0.905, 0.972, 0.0012), (-0.045, 0.865, 0.993, 0.0025), (0.000, 0.852, 1.000, 0.003),
          (0.062, 0.850, 1.000, 0.003), (0.125, 0.852, 1.000, 0.003), (0.168, 0.865, 0.994, 0.0025),
          (0.186, 0.905, 0.975, 0.0012)], steps=2)
  # Pectoral: from just behind the gill cover, low on the flank, a fan reaching up and back 0.26 TL.
  f.pectorals([
    (0.295, 0.050, 0.030, -0.060, 0.0025), (0.350, 0.056, 0.055, -0.070, 0.0025), (0.420, 0.060, 0.072, -0.060, 0.002),
    (0.490, 0.063, 0.083, -0.038, 0.0016), (0.530, 0.064, 0.084, 0.010, 0.0012), (0.556, 0.064, 0.080, 0.070, 0.0008)],
    {'at': (0.052, -0.015, 0.30), 'axis': (0.0, -0.95, -0.25), 'amp': 0.55, 'reach': 0.06, 'out': (0.1, 0.25, -1)})
  # Pelvics: a stout spine and long rays from under the pectoral base, hanging steeply to -0.37 TL.
  f.pelvics([
    (0.310, 0.014, -0.145, -0.180, 0.003), (0.350, 0.017, -0.158, -0.270, 0.0028), (0.400, 0.020, -0.180, -0.335, 0.0022),
    (0.440, 0.023, -0.210, -0.368, 0.0016), (0.458, 0.024, -0.250, -0.376, 0.0008)])
  f.eyes(0.130, 0.068, 0.030, 0.011, 10)
  return f.finish()


def _pec(f, rows, out=0.004, splay=0.05):
  """Pectoral rows (s, y top, y bottom) placed just off the flank, splaying out toward the tip by `splay` per TL."""
  s0 = rows[0][0]
  x0 = f.surface_x(s0, 0.5 * (rows[0][1] + rows[0][2]))
  return [(s, x0 + out + splay * (s - s0), a, b, 0.0) for s, a, b in rows]


def _mid(rows):
  return [(s, 0.0, a, b, 0.0) for s, a, b in rows]


# ------------------------------------------------------------------ king angelfish

def angelfish():
  """King angelfish, Holacanthus passer, an adult male of 0.25 m TL. Body from Snodgrass & Heller 1905 (depth 0.56 TL
  in Galápagos fish), head 0.197, eye 0.041; the soft dorsal and anal drawn out into points that reach past the tail's
  base (Keats and Ilyes photos, FAO 1995 Fig. 2); caudal truncate with produced corners; pelvics long, the first ray a
  filament; a strong spine at the corner of the preopercle."""
  f = Fish(0.25, [
    (0.000, 0.004, -0.010, 0.006, 0.0),
    (0.030, 0.034, -0.032, 0.018, 0.0),
    (0.060, 0.072, -0.056, 0.032, 0.1),
    (0.100, 0.140, -0.092, 0.050, 0.25),
    (0.150, 0.205, -0.140, 0.061, 0.3),
    (0.200, 0.250, -0.172, 0.066, 0.35),
    (0.300, 0.290, -0.215, 0.070, 0.4),
    (0.400, 0.300, -0.235, 0.068, 0.4),
    (0.500, 0.282, -0.226, 0.062, 0.4),
    (0.600, 0.240, -0.195, 0.051, 0.4),
    (0.700, 0.170, -0.130, 0.035, 0.35),
    (0.760, 0.105, -0.075, 0.023, 0.3),
    (0.790, 0.085, -0.058, 0.016, 0.2),
  ], 14, 2)
  # Dorsal: XIV spines from 0.17, low in front; the soft part rising to a point at 0.97 TL.
  # The soft dorsal and anal keep rising backward to points at 0.92 TL, 0.33 TL off the axis (Keats, Ilyes).
  f.blade(1, _mid([(0.170, 0.230, 0.210), (0.250, 0.315, 0.262), (0.350, 0.343, 0.282), (0.450, 0.358, 0.285),
                   (0.550, 0.368, 0.268), (0.650, 0.378, 0.228), (0.720, 0.384, 0.168), (0.800, 0.384, 0.132),
                   (0.840, 0.376, 0.160), (0.880, 0.360, 0.220), (0.910, 0.345, 0.290), (0.925, 0.335, 0.325)]), steps=2)
  f.blade(2, _mid([(0.450, -0.205, -0.218), (0.520, -0.198, -0.252), (0.600, -0.170, -0.290), (0.700, -0.120, -0.320),
                   (0.780, -0.085, -0.334), (0.840, -0.120, -0.334), (0.880, -0.190, -0.322), (0.910, -0.270, -0.310),
                   (0.925, -0.298, -0.304)]), steps=2)
  f.tail([(-0.138, 0.900, 1.000, 0), (-0.100, 0.800, 0.990, 0), (-0.050, 0.775, 0.984, 0), (0.012, 0.770, 0.981, 0),
          (0.075, 0.775, 0.985, 0), (0.125, 0.800, 0.991, 0), (0.158, 0.900, 1.000, 0)], steps=2)
  # Pectoral about 0.13 TL long, rounded, behind the gill cover (Ilyes).
  f.pectorals(_pec(f, [(0.205, 0.024, -0.046), (0.240, 0.034, -0.060), (0.280, 0.032, -0.060), (0.312, 0.018, -0.044),
                       (0.330, 0.000, -0.026), (0.336, -0.012, -0.016)], splay=0.15),
              {'at': (0.064, -0.01, 0.205), 'axis': (0.0, -0.95, -0.2), 'amp': 0.6, 'reach': 0.05, 'out': (0.1, 0, -1)})
  f.pelvics([(0.195, 0.012, -0.172, -0.190, 0), (0.250, 0.016, -0.188, -0.262, 0), (0.310, 0.020, -0.215, -0.330, 0),
             (0.370, 0.024, -0.262, -0.392, 0), (0.425, 0.026, -0.375, -0.425, 0)])
  # The preopercle spine: a short blade lying back from the cheek's corner.
  x = f.surface_x(0.17, -0.07)
  for side in (1, -1):
    f.blade(0, [(0.165, x - 0.004, -0.060, -0.074, 0), (0.205, x + 0.002, -0.068, -0.072, 0)], steps=1, side=side, k=2)
  f.eyes(0.095, 0.078, 0.021, 0.008, 10)
  return f.finish()


# ------------------------------------------------------------------ Panamic sergeant major

def sergeant():
  """Panamic sergeant major, Abudefduf troschelii, 0.16 m TL. FishBase morphometrics on the FAO drawing (depth 0.46,
  head 0.22, eye 0.31 of the head; SL 0.79, FL 0.87) and the drawing's outline (envelope in animals.md Part E): one
  continuous dorsal, the soft part angular behind; anal rounded; tail forked; long paddle pectorals that do the
  swimming (labriform)."""
  f = Fish(0.16, [
    (0.000, 0.008, -0.010, 0.006, 0.0),
    (0.040, 0.062, -0.042, 0.026, 0.1),
    (0.100, 0.140, -0.095, 0.046, 0.25),
    (0.180, 0.215, -0.150, 0.058, 0.3),
    (0.260, 0.258, -0.180, 0.064, 0.35),
    (0.350, 0.272, -0.190, 0.066, 0.35),
    (0.450, 0.262, -0.186, 0.063, 0.35),
    (0.560, 0.222, -0.155, 0.055, 0.35),
    (0.660, 0.158, -0.100, 0.042, 0.3),
    (0.740, 0.095, -0.045, 0.028, 0.25),
    (0.790, 0.072, -0.024, 0.018, 0.2),
  ], 14, 2)
  f.blade(1, _mid([(0.240, 0.252, 0.236), (0.280, 0.305, 0.250), (0.350, 0.322, 0.262), (0.420, 0.332, 0.258),
                   (0.500, 0.316, 0.240), (0.560, 0.298, 0.215), (0.620, 0.284, 0.180), (0.690, 0.284, 0.140),
                   (0.740, 0.264, 0.110), (0.775, 0.215, 0.104), (0.795, 0.150, 0.110)]), steps=2)
  f.blade(2, _mid([(0.500, -0.180, -0.192), (0.550, -0.168, -0.236), (0.600, -0.150, -0.263), (0.660, -0.118, -0.266),
                   (0.710, -0.088, -0.250), (0.750, -0.058, -0.220), (0.785, -0.038, -0.150), (0.798, -0.030, -0.100)]),
          steps=2)
  f.tail([(-0.150, 0.930, 1.000, 0), (-0.110, 0.850, 0.985, 0), (-0.060, 0.800, 0.930, 0), (0.014, 0.785, 0.870, 0),
          (0.075, 0.800, 0.930, 0), (0.130, 0.850, 0.985, 0), (0.177, 0.930, 1.000, 0)], steps=2)
  # Long paddle pectorals rowing at the stroke rate: the sergeant cruises on them.
  f.pectorals(_pec(f, [(0.232, 0.030, -0.050), (0.280, 0.038, -0.062), (0.340, 0.034, -0.058), (0.395, 0.018, -0.042),
                       (0.428, 0.004, -0.026), (0.440, -0.008, -0.016)]),
              {'at': (0.06, -0.01, 0.232), 'axis': (0.0, -0.95, -0.25), 'amp': 0.85, 'reach': 0.04, 'out': (0.1, 0, -1)})
  f.pelvics([(0.250, 0.012, -0.168, -0.188, 0), (0.290, 0.015, -0.178, -0.268, 0), (0.330, 0.018, -0.200, -0.330, 0),
             (0.360, 0.020, -0.238, -0.360, 0)])
  f.eyes(0.092, 0.058, 0.032, 0.012, 10)
  return f.finish()


# ------------------------------------------------------------------ Pacific creolefish

def creolefish():
  """Pacific creolefish, Paranthias colonus, 0.30 m TL. FishBase morphometrics (depth 0.28, head 0.22, SL 0.75, FL 0.84)
  and Heemstra 1991 (fusiform, back and belly equally curved, width half the depth, a small upturned mouth); the
  dorsal continuous, its spiny part notched; the tail deeply forked, its middle rays under half the lobes. Drawn by
  the hundred: 10 sides, 13 rings, single-sheet fins and painted eyes keep it light enough for a school."""
  f = Fish(0.30, [
    (0.000, 0.012, -0.006, 0.006, 0.0),
    (0.040, 0.048, -0.034, 0.026, 0.1),
    (0.100, 0.092, -0.074, 0.046, 0.2),
    (0.200, 0.132, -0.118, 0.062, 0.25),
    (0.300, 0.142, -0.134, 0.068, 0.25),
    (0.420, 0.132, -0.124, 0.064, 0.25),
    (0.540, 0.104, -0.096, 0.052, 0.25),
    (0.640, 0.068, -0.060, 0.038, 0.2),
    (0.720, 0.042, -0.034, 0.024, 0.15),
    (0.760, 0.036, -0.028, 0.016, 0.1),
  ], 10, 1, count=13)
  # Cruising, the dorsal is half folded: it stands only 0.03 to 0.04 TL over the back (photos, iNat 428457513, 12425620).
  f.blade(1, _mid([(0.250, 0.146, 0.130), (0.280, 0.172, 0.134), (0.360, 0.178, 0.136), (0.440, 0.168, 0.128),
                   (0.520, 0.162, 0.108), (0.620, 0.138, 0.070), (0.690, 0.098, 0.046), (0.720, 0.056, 0.040)]),
          steps=1, k=2)
  f.blade(2, _mid([(0.490, -0.104, -0.116), (0.530, -0.098, -0.175), (0.600, -0.080, -0.185), (0.670, -0.055, -0.150),
                   (0.715, -0.035, -0.078)]), steps=1, k=2)
  f.tail([(-0.160, 0.970, 1.000, 0), (-0.120, 0.880, 0.975, 0), (-0.070, 0.800, 0.920, 0), (0.004, 0.755, 0.837, 0),
          (0.070, 0.800, 0.920, 0), (0.125, 0.880, 0.975, 0), (0.165, 0.970, 1.000, 0)], steps=1)
  f.pectorals(_pec(f, [(0.225, 0.000, -0.050), (0.270, -0.006, -0.064), (0.320, -0.018, -0.066), (0.360, -0.040, -0.058)],
                   splay=0.3), None, steps=1, k=2)
  f.pelvics([(0.255, 0.014, -0.118, -0.130, 0), (0.320, 0.018, -0.128, -0.172, 0), (0.360, 0.020, -0.150, -0.172, 0)],
            steps=1, k=2)
  return f.finish()


# ------------------------------------------------------------------ bigeye trevally

def trevally():
  """Bigeye trevally, Caranx sexfasciatus, 0.65 m TL, measured on Smith-Vaniz's FAO drawing (animals.md B.3): deepest
  0.24 TL, head 0.22, a low spiny first dorsal, the sickle second dorsal and anal, the slim peduncle with its scutes,
  a deeply forked tail and long falcate pectorals. Drawn by the hundred: single-sheet fins, eyes painted."""
  f = Fish(0.65, [
    (0.000, 0.000, -0.012, 0.006, 0.0),
    (0.040, 0.040, -0.030, 0.030, 0.1),
    (0.080, 0.075, -0.048, 0.048, 0.15),
    (0.140, 0.110, -0.068, 0.062, 0.2),
    (0.220, 0.135, -0.090, 0.070, 0.25),
    (0.300, 0.142, -0.096, 0.072, 0.25),
    (0.400, 0.132, -0.090, 0.068, 0.25),
    (0.500, 0.110, -0.075, 0.058, 0.25),
    (0.600, 0.080, -0.052, 0.045, 0.2),
    (0.700, 0.050, -0.030, 0.032, 0.1),
    (0.785, 0.025, -0.004, 0.022, -0.2),
    (0.840, 0.028, -0.005, 0.012, 0.0),
  ], 12, 1, count=19)
  f.blade(1, _mid([(0.277, 0.132, 0.124), (0.290, 0.172, 0.126), (0.330, 0.180, 0.130), (0.370, 0.165, 0.130),
                   (0.400, 0.130, 0.126)]), steps=1, k=2)
  f.blade(1, _mid([(0.420, 0.126, 0.116), (0.440, 0.200, 0.116), (0.470, 0.245, 0.112), (0.500, 0.238, 0.106),
                   (0.520, 0.170, 0.100), (0.600, 0.110, 0.072), (0.700, 0.070, 0.042), (0.745, 0.045, 0.030)]),
          steps=1, k=2)
  f.blade(2, _mid([(0.460, -0.076, -0.086), (0.480, -0.072, -0.150), (0.510, -0.066, -0.185), (0.540, -0.062, -0.178),
                   (0.560, -0.056, -0.120), (0.640, -0.040, -0.065), (0.720, -0.012, -0.026), (0.745, -0.006, -0.012)]),
          steps=1, k=2)
  f.tail([(-0.087, 0.985, 0.998, 0), (-0.065, 0.930, 0.985, 0), (-0.030, 0.870, 0.950, 0), (0.010, 0.830, 0.905, 0),
          (0.050, 0.870, 0.955, 0), (0.090, 0.930, 0.985, 0), (0.115, 0.990, 1.000, 0)], steps=1)
  f.pectorals(_pec(f, [(0.232, -0.004, -0.042), (0.300, -0.010, -0.036), (0.380, -0.018, -0.034), (0.450, -0.028, -0.038),
                       (0.500, -0.040, -0.044)], splay=0.12), None, steps=1, k=2)
  f.pelvics([(0.280, 0.016, -0.086, -0.092, 0), (0.320, 0.018, -0.090, -0.120, 0), (0.350, 0.020, -0.100, -0.125, 0)],
            steps=1, k=2)
  return f.finish()


# ------------------------------------------------------------------ Mexican hogfish

def hogfish():
  """Mexican hogfish, Bodianus diplotaenia: a terminal-phase male of 0.55 m TL (FishBase: common 45 cm, max 76), with
  the fleshy hump on his forehead. Outline measured on Grisaru's side photo (iNat 411289378), checked on the Darwin
  male (iNat 203391647) and Wolf (343374592): depth 0.28 TL, a long pointed head with the canines at the front, a low
  continuous dorsal whose soft part ends in a point at 0.85 TL, the anal likewise, the tail lunate with its upper lobe
  drawn into a filament past the length; a rounded pectoral and long pelvics."""
  f = Fish(0.55, [
    (0.000, 0.006, -0.014, 0.006, 0.0),
    (0.025, 0.030, -0.036, 0.018, 0.1),
    (0.055, 0.080, -0.058, 0.030, 0.25),
    (0.090, 0.122, -0.078, 0.042, 0.35),
    (0.130, 0.140, -0.094, 0.050, 0.35),
    (0.180, 0.146, -0.106, 0.054, 0.3),
    (0.240, 0.150, -0.120, 0.058, 0.3),
    (0.330, 0.155, -0.127, 0.062, 0.3),
    (0.450, 0.156, -0.120, 0.058, 0.3),
    (0.580, 0.146, -0.100, 0.050, 0.3),
    (0.680, 0.105, -0.072, 0.038, 0.25),
    (0.760, 0.064, -0.040, 0.026, 0.2),
    (0.800, 0.054, -0.030, 0.020, 0.1),
  ], 14, 2)
  # The forehead above rises convex into the male's fleshy hump (rows 0.03 to 0.16). Dorsal: XII low spines from the
  # nape, the soft part rising to a point.
  f.blade(1, _mid([(0.220, 0.156, 0.144), (0.300, 0.164, 0.148), (0.400, 0.166, 0.150), (0.500, 0.166, 0.150),
                   (0.580, 0.165, 0.140), (0.650, 0.160, 0.110), (0.720, 0.148, 0.078), (0.790, 0.138, 0.090),
                   (0.850, 0.128, 0.118)]), steps=2)
  f.blade(2, _mid([(0.520, -0.112, -0.126), (0.600, -0.094, -0.128), (0.670, -0.074, -0.132), (0.750, -0.044, -0.146),
                   (0.835, -0.110, -0.162)]), steps=2)
  f.tail([(-0.118, 0.950, 1.000, 0), (-0.080, 0.860, 0.970, 0), (-0.030, 0.800, 0.910, 0), (0.012, 0.798, 0.888, 0),
          (0.055, 0.800, 0.915, 0), (0.100, 0.860, 1.000, 0), (0.135, 0.960, 1.100, 0)], steps=2)
  # The pectoral sits low, behind the gill cover, and fans down and back (photos: base 0.03 to 0.10 below the snout's
  # level, tip at 0.35 TL, 0.12 down).
  f.pectorals(_pec(f, [(0.265, -0.032, -0.098), (0.295, -0.040, -0.112), (0.325, -0.058, -0.122), (0.350, -0.090, -0.126)]),
              {'at': (0.055, -0.065, 0.265), 'axis': (0.0, -0.95, -0.3), 'amp': 0.75, 'reach': 0.03, 'out': (0.1, 0, -1)})
  f.pelvics([(0.330, 0.016, -0.110, -0.124, 0), (0.400, 0.018, -0.118, -0.136, 0), (0.480, 0.020, -0.124, -0.140, 0),
             (0.550, 0.021, -0.130, -0.136, 0)])
  f.eyes(0.128, 0.040, 0.016, 0.006, 10)
  return f.finish()


# ------------------------------------------------------------------ Panamic green moray

def moray():
  """Panamic green moray, Gymnothorax castaneus, 1.0 m TL (to 1.5 m; SDNHM, FishBase). Muraenid build from Böhlke 1989
  and the Galápagos photos (iNat 148405869, 228806323, 197090695): round and thick in front, compressed behind, the
  head 0.13 TL with a long snout and jaws to 0.055 TL; the skin-covered dorsal fin from the head to the tail tip, the
  anal from the vent at 0.47; no pectorals or pelvics; a small round gill opening; small eyes over the middle of the
  jaw. The lower jaw (part 8) is its own shell hinged at the corner of the mouth, so it can open and close as it
  breathes; its inside and the palate are painted pale."""
  f = Fish(1.0, [
    (0.000, 0.004, 0.001, 0.002, 0.0),
    (0.003, 0.011, -0.003, 0.007, 0.0),
    (0.012, 0.021, -0.005, 0.012, 0.0),
    (0.030, 0.031, -0.009, 0.017, 0.1),
    (0.055, 0.042, -0.013, 0.023, 0.15),
    (0.075, 0.050, -0.024, 0.027, 0.15),
    (0.110, 0.052, -0.032, 0.030, 0.15),
    (0.160, 0.055, -0.035, 0.031, 0.2),
    (0.250, 0.056, -0.036, 0.030, 0.25),
    (0.400, 0.055, -0.035, 0.027, 0.3),
    (0.550, 0.052, -0.032, 0.022, 0.35),
    (0.700, 0.044, -0.028, 0.016, 0.4),
    (0.850, 0.030, -0.018, 0.010, 0.4),
    (0.950, 0.013, -0.007, 0.004, 0.3),
    (1.000, 0.002, 0.000, 0.001, 0.0),
  ], 24, 4, n=2.08)
  # The lower jaw: from the chin to the corner of the mouth at 0.062, under the upper jaw's line.
  f.rings(8, [(0.002,-.003,-.005,.002),(.005,-.002,-.009,.005), (0.015, -0.005, -0.012, 0.008), (0.032, -0.007, -0.018, 0.013),
              (0.050, -0.010, -0.023, 0.017), (0.064, -0.014, -0.027, 0.020), (0.072, -0.018, -0.027, 0.019)],
          16, 3, lambda s, a, b, w, c, h: (w * c, 0.5 * (a + b) + 0.5 * h * (a - b), 0.5 - s))
  # The dorsal fin: a thick fold of skin along the whole back from over the gill opening (Böhlke 1989).
  f.blade(1, _mid([(0.13, 0.064, 0.050), (0.3, 0.067, 0.052), (0.5, 0.064, 0.049), (0.7, 0.056, 0.041), (0.85, 0.040, 0.027),
                   (0.95, 0.020, 0.011), (0.995, 0.004, 0.001)]), steps=1, k=2)
  # The anal fin, the same fold below, from the vent.
  f.blade(2, _mid([(0.47, -0.031, -0.041), (0.6, -0.029, -0.040), (0.75, -0.024, -0.034), (0.9, -0.012, -0.020),
                   (0.995, -0.001, -0.003)]), steps=1, k=2)
  f.eyes(.04,.022,.0052,.0027,16)
  # Paired tubular nostrils and recurved teeth, the lower row riding the jaw.
  for side in (-1,1):
    f.rings(10,[(.006,.014,.002),(.004,.017,.0014),(.002,.018,.0017)],10,2,
            lambda s,y,r,c,h: (side*(.006+r*c),y+r*h,.5-s))
    for i,s in enumerate(np.linspace(.007,.046,9)):
      w = .003+.18*s
      y = -.002-.145*s
      height = .0038+.0016*np.cos(i*2.4)
      for part,direction in [(9,-1),(11,1)]:
        f.rings(part,[(0,.0012),(.6,.00072),(1,.00009)],6,1,
                lambda t,r,c,h: (side*(w+r*c),y+direction*(t*height-.0022),
                                 .5-s-.0018*t*t+r*h-(.002 if part==11 else 0.)))
  L = f.length
  # The jaw's hinge at the corner of the mouth: it drops open about x (amp in radians) as the moray breathes.
  f.hinges.append({'at': [0.0, round(-0.014 * L, 4), round((0.5 - 0.068) * L, 4)], 'axis': [1.0, 0.0, 0.0],
                   'amp': 0.32, 'offset': 0.0, 'out': [0.0, 0.0, 1.0], 'blend': round(0.004 * L, 4)})
  return f.finish()


def seahorse():
  """Pacific seahorse, H. ingens (animals.md C.1). Units of grip-to-crown height.
  Wrap the armour around a continuous spine so the plates follow the curl."""
  b = Body(.11)
  # z, y, radius. Eleven larger trunk rings above the tapering tail.
  spine = np.array([(.066,.376,.068),(-.004,.326,.052),(-.04,.245,.063),
                    (-.032,.158,.093),(-.023,.065,.103),(-.052,-.064,.069),
                    (-.106,-.21,.046),(-.124,-.334,.032),(-.107,-.45,.026),
                    (-.044,-.515,.021),(.034,-.505,.016),(.077,-.443,.013),
                    (.059,-.386,.010),(.012,-.381,.008),(-.006,-.416,.002)])
  dist = np.r_[0,np.cumsum(np.linalg.norm(np.diff(spine[:,:2],axis=0),axis=1))]
  curve = PchipInterpolator(dist,spine,axis=0)
  rings = np.r_[np.linspace(dist[0],dist[5],12),np.linspace(dist[5],dist[-1],40)[1:]]
  def plate(t,c,h):
    z,y,r = curve(t)
    dz,dy,_ = curve(t,1)
    scale = max(.001,np.hypot(dy,dz))
    arc = np.interp(t,rings,np.arange(len(rings)))
    ridge = (.5+.5*np.cos(6*np.arctan2(h,c)))**3
    bump = (.5+.5*np.cos(arc*2*np.pi))**2
    r *= .92+.12*ridge+.095*bump+.14*ridge*bump
    return (.73*c*r, y+h*r*dz/scale, z-h*r*dy/scale)
  b.rings(0,rings[:,None],18,4,plate)
  # Skull, sloping cheek and a tubular snout flaring at the lip.
  b.rings(0,[(.0,.378,.023,.041),(.056,.388,.057,.066),(.104,.384,.048,.053),
             (.141,.366,.023,.027),(.225,.347,.015,.018),(.242,.347,.019,.021),
             (.247,.348,.017,.017)],20,3,lambda z,y,w,r,c,h:(c*w,y+r*h,z))
  for side in (-1,1):
    b.eye(side,.047,.396,.409,.014,.019,16)
    b.rings(2,[(.04,.321,.045,.015),(.072,.309,.013,.036),(.084,.295,-.012,.026),
               (.079,.289,-.022,.008)],8,2,lambda x,y,z,r,c,h:(side*(x+.002*c),y+r*h,z))
  # Five points of the coronet lean away from the centre.
  for angle in np.arange(5)*2*np.pi/5:
    b.rings(0,[(.414,.015,.021),(.466,.022,.012),(.493+.012*np.cos(angle),.033,.002)],
            8,2,lambda y,w,r,c,h:(w*np.sin(angle)+c*r,y,.024+w*np.cos(angle)+r*h))
  b.rings(1,[(-.092,.012,.083),(-.141,.009,.09),(-.183,-.019,.065),(-.19,-.019,.041)],
          16,2,lambda z,y,r,c,h:(.002*c,y+h*r,z))
  return b.finish()

"""Body kits: a shark or bony fish, a ray, a turtle, a sea lion, a penguin and a seahorse, each built from measurements
given as fractions of total length (TL), the way FAO catalogues and morphometric papers publish them.

Frame: metres, +z the snout, +y the back, x across. The snout is at z = +TL/2 and the tail's tip at -TL/2, so a body
is centred on its own middle. Each kit returns (grid, field, parts, meta): `parts(v)` labels mesh vertices
(0 the body, 1-4 the flippers that turn about a hinge) and `meta` carries what the swim shader needs.
"""
import numpy as np

from sdf import Grid, chaikin, column, fin, loft, plate, polygon_sdf, smax, smin, superellipse


def _z(L, s):
  """Distance from the snout as a fraction of TL, to the model's z."""
  return L * (0.5 - np.asarray(s, float))


def body_profile(L, rows):
  """rows: (s, top, bottom, half width[, middle x]) as fractions of TL, s from the snout. To a profile(z) function."""
  t = np.array([[_z(L, r[0]), *(np.array(r[1:4]) * L), (r[4] * L if len(r) > 4 else 0.0)] for r in rows])
  cols = [column(t, k) for k in (1, 2, 3, 4)]
  return lambda z: tuple(c(z) for c in cols)


def vertical_fin(x, y, z, L, pts, thick, edge, x0=0.0, rounds=2, prof=None, ref=None):
  """A fin in the body's middle plane: pts as (s, height) fractions of TL. With `ref` 'top' or 'bottom', heights
  are measured from the body's back or belly at that point (up from the back, down from the belly)."""
  out = []
  for s, h in pts:
    zz = float(_z(L, s))
    if ref == 'top':
      yy = float(prof(zz)[0]) + h * L
    elif ref == 'bottom':
      yy = float(prof(zz)[1]) - h * L
    else:
      yy = h * L
    out.append((zz, yy))
  p = chaikin(out, rounds)
  d = polygon_sdf(z, y, p)
  return plate(d, x - x0, thick * L, edge * L)


def paired(x, y, z, L, outline, root, along, ahead, thick, edge, curl=0.0):
  """A pair of fins (left and right): outline in (span, chord) fractions of TL; root (x, y, s) for the right one;
  along/ahead in model axes for the right one (mirrored for the left)."""
  pts = chaikin([(a * L, b * L) for a, b in outline], 2)
  out = None
  for side in (1, -1):
    o = (side * root[0] * L, root[1] * L, _z(L, root[2]))
    al = (side * along[0], along[1], along[2])
    ah = (side * ahead[0], ahead[1], ahead[2])
    f = fin(x, y, z, pts, o, al, ah, thick * L, edge * L, curl=side * curl * L)
    out = f if out is None else np.minimum(out, f)
  return out


def grid_for(L, half_width, up, down, step):
  return Grid((-half_width * L, -down * L, -0.52 * L), (half_width * L, up * L, 0.52 * L), step)


# ------------------------------------------------------------------ fish and sharks

def fish(m, step=None):
  """A shark or a bony fish. m: TL, profile rows, and fins. See animals.py for the numbers and their sources."""
  L = m['TL']
  step = step or L / m.get('resolution', 150)
  g = grid_for(L, m.get('box_x', 0.2), m.get('box_up', 0.2), m.get('box_down', 0.15), step)
  x, y, z = g.coords()
  prof = body_profile(L, m['profile'])
  zs = [_z(L, r[0]) for r in m['profile']]
  f = loft(x, y, z, prof, min(zs), max(zs), m.get('section', 2.1))
  k = m.get('blend', 0.012) * L
  for fd in m.get('vertical', []):
    f = smin(f, vertical_fin(x, y, z, L, fd['pts'], fd['thick'], fd['edge'], prof=prof, ref=fd.get('ref')), k * fd.get('blend', 1))
  for pd in m.get('paired', []):
    f = smin(f, paired(x, y, z, L, pd['outline'], pd['root'], pd['along'], pd['ahead'], pd['thick'], pd['edge'], pd.get('curl', 0)), k * pd.get('blend', 1))
  if 'head' in m:
    f = smin(f, m['head'](x, y, z, L), k)
  if 'carve' in m:
    f = m['carve'](f, x, y, z, L)
  meta = {'length': L}
  return g, f, (lambda v: np.zeros(len(v), int)), meta


def cephalofoil(width, chord_mid, chord_tip, thick, eye_y, front):
  """The hammerhead's head: a wing-shaped blade, `width` across (fraction of TL), its front edge in `front`:
  (x, s) pairs for the right half from the middle out, s measured from the snout tip."""
  def head(x, y, z, L):
    pts = [(a * L, _z(L, s)) for a, s in front]
    # The back edge: from the eye stalk's rear corner in to the body.
    back = [(width / 2 * L, _z(L, front[-1][1] + chord_tip)), (width * 0.32 * L, _z(L, chord_mid * 0.95)), (0.035 * L, _z(L, chord_mid * 1.25))]
    half = pts + back
    full = np.array(half + [(-a, b) for a, b in half[::-1]])
    d = polygon_sdf(x, z, chaikin(full, 2))
    # Thickest along the middle, thin at the tips where the eyes are; slightly arched, the eyes at the ends.
    across = np.clip(np.abs(x) / (width / 2 * L), 0, 1)
    th = thick * L * (1 - 0.55 * across ** 2)
    yc = eye_y * L * across ** 2
    return plate(d, y - yc, th, 0.02 * L, tmin=0.003)
  return head


# ------------------------------------------------------------------ rays

def ray(m, step=None):
  """A ray seen from above: disc outline, its thickness, a head, and a whip tail."""
  L = m['DL']          # disc length (snout to the back of the disc)
  W = m['DW']          # disc width
  T = m['TL']          # snout to the tail's tip
  step = step or W / m.get('resolution', 170)
  g = Grid((-0.53 * W, -0.12 * L, -(T - 0.5 * L) - 0.02), (0.53 * W, 0.16 * L, 0.55 * L), step)
  x, y, z = g.coords()
  # Outline of the right half, (x, z) in metres with z from the snout at +L/2.
  pts = [(a * W, L * (0.5 - b)) for a, b in m['outline']]
  full = chaikin(pts + [(-a, b) for a, b in pts[::-1]], 3)
  d = polygon_sdf(x, z, full)
  # Thickness: the body in the middle, thinning out over the wings.
  across = np.clip(np.abs(x) / (0.5 * W), 0, 1)
  along = np.clip((L * 0.5 - z) / L, 0, 1)
  body = m['thick'] * L * np.exp(-(across / m['body_w']) ** 2) * np.clip(np.clip(np.sin(np.pi * np.clip(along * 1.05, 0, 1)), 0, 1) ** 0.6, 0.15, 1)
  wing = m['wing_thick'] * L * (1 - across) ** 0.8
  th = np.maximum(body, wing) + 0.002
  # The wings are a little arched: tips slightly down.
  yc = -m.get('droop', 0.02) * L * across ** 2
  f = plate(d, y - yc - 0.25 * body, th, 0.03 * W, tmin=0.002)
  # The tail: a long thin whip.
  tz0 = -0.5 * L + 0.02 * L
  tz1 = -(T - 0.5 * L)
  r0 = m['tail_r'] * L
  zz = np.clip((tz0 - z) / max(tz0 - tz1, 1e-3), 0, 1)
  rr = r0 * (1 - zz) ** 1.5 + 0.0015
  tail = np.hypot(x, y - 0.02 * L) - rr
  tail = np.where((z < tz0) & (z > tz1), tail, np.maximum(tail, np.maximum(z - tz0, tz1 - z)))
  f = smin(f, tail, 0.03 * L)
  if 'head' in m:
    f = smin(f, m['head'](x, y, z, L, W), 0.04 * L)
  meta = {'length': L, 'span': 0.5 * W, 'disc': L}
  return g, f, (lambda v: np.zeros(len(v), int)), meta


# ------------------------------------------------------------------ animals that row with flippers

def flippered(m, step=None):
  """A body (profile rows like a fish) with up to four flippers that turn on a hinge. Each flipper: outline in
  (span, chord) fractions of TL, root (x, y, s), along/ahead directions, thickness, and its stroke: the hinge
  axis it turns about, amplitude (radians) and phase offset. Parts 1..4 in the mesh are these flippers."""
  L = m['TL']
  step = step or L / m.get('resolution', 150)
  g = grid_for(L, m.get('box_x', 0.5), m.get('box_up', 0.25), m.get('box_down', 0.25), step)
  x, y, z = g.coords()
  prof = body_profile(L, m['profile'])
  zs = [_z(L, r[0]) for r in m['profile']]
  f = loft(x, y, z, prof, min(zs), max(zs), m.get('section', 2.1))
  if 'shell' in m:
    f = smin(f, m['shell'](x, y, z, L), m.get('shell_blend', 0.01) * L)
  k = m.get('blend', 0.02) * L
  for fd in m.get('vertical', []):
    f = smin(f, vertical_fin(x, y, z, L, fd['pts'], fd['thick'], fd['edge'], prof=prof, ref=fd.get('ref')), k * fd.get('blend', 1))
  hinges = []
  fields = []
  for i, fl in enumerate(m['flippers']):
    pts = chaikin([(a * L, b * L) for a, b in fl['outline']], 2)
    for side in (1, -1):
      o = np.array((side * fl['root'][0] * L, fl['root'][1] * L, _z(L, fl['root'][2])))
      al = np.array((side * fl['along'][0], fl['along'][1], fl['along'][2]), float)
      ah = np.array((side * fl['ahead'][0], fl['ahead'][1], fl['ahead'][2]), float)
      ff = fin(x, y, z, pts, o, al, ah, fl['thick'] * L, fl['edge'] * L, curl=side * fl.get('curl', 0) * L)
      fields.append(ff)
      f = smin(f, ff, k * fl.get('blend', 1))
      al_n = al / np.linalg.norm(al)
      ax = np.array((side * fl['axis'][0], fl['axis'][1], fl['axis'][2]), float)
      ax /= np.linalg.norm(ax)
      # Mirror: the left flipper turns the other way about its mirrored axis so both beat together.
      # The left one is the right one mirrored: it turns the opposite way about the mirrored axis, which is the same
      # as turning the same way about (ax, -ay, -az). Its twist is mirrored too: `blend` carries the side's sign.
      axis = ax if side > 0 else ax * np.array([1, -1, -1])
      hinges.append({'at': [round(float(a), 4) for a in o], 'axis': [round(float(a), 4) for a in axis],
                     'amp': fl['amp'], 'offset': fl.get('offset', 0.0), 'out': [round(float(a), 4) for a in al_n],
                     'blend': round(side * fl.get('reach', 0.04) * L, 4)})
  meta = {'length': L, 'hinges': hinges}
  if m.get('whiskers'):
    meta['whiskers'] = True
  # Label vertices by which flipper's field is nearest zero (and close to it).
  def parts(v):
    from scipy.interpolate import RegularGridInterpolator
    lab = np.zeros(len(v), int)
    best = np.full(len(v), np.inf)
    for i, ff in enumerate(fields):
      it = RegularGridInterpolator((g.zs, g.ys, g.xs), ff, bounds_error=False, fill_value=1e3)
      dv = np.abs(it(np.c_[v[:, 2], v[:, 1], v[:, 0]]))
      take = (dv < 0.6 * step + 0.004) & (dv < best)
      lab[take] = i + 1
      best = np.where(take, dv, best)
    return lab
  return g, f, parts, meta


def seahorse(m, step=None):
  """A seahorse: a curled trunk and tail along a spine curve, a head at an angle, a snout, a crown, and a small
  dorsal fin (part 1, which flutters)."""
  H = m['height']                    # standing height, crown to the bottom of the tail's curl
  step = step or H / 120
  g = Grid((-0.12 * H, -0.62 * H, -0.36 * H), (0.12 * H, 0.52 * H, 0.42 * H), step)
  x, y, z = g.coords()
  spine = np.array(m['spine']) * H       # (z, y) points from the head down the trunk and round the tail
  rad = np.array(m['radius']) * H
  from scipy.spatial import cKDTree
  dense = []
  dr = []
  for i in range(len(spine) - 1):
    for t in np.linspace(0, 1, 12, endpoint=False):
      dense.append(spine[i] * (1 - t) + spine[i + 1] * t)
      dr.append(rad[i] * (1 - t) + rad[i + 1] * t)
  dense.append(spine[-1]); dr.append(rad[-1])
  dense, dr = np.array(dense), np.array(dr)
  tree = cKDTree(dense)
  pts2 = np.c_[z.ravel(), y.ravel()]
  dist, idx = tree.query(pts2, workers=-1)
  r = dr[idx]
  # Flattened side to side a little.
  f = (np.sqrt(dist ** 2 + (x.ravel() / 0.85) ** 2) - r).reshape(x.shape)
  # Ridges: the bony rings, as gentle bumps along the spine.
  ring = np.cos(np.cumsum(np.r_[0, np.linalg.norm(np.diff(dense, axis=0), axis=1)])[idx] / (m['ring'] * H) * 2 * np.pi).reshape(x.shape)
  f = f - 0.06 * r.reshape(x.shape) * np.clip(ring, 0, 1)
  # Snout: a tube forward from the head.
  sx0, sy0, sx1, sy1 = np.array(m['snout']) * H
  seg = np.array([sx1 - sx0, sy1 - sy0])
  ll = np.linalg.norm(seg)
  t = np.clip(((z - sx0) * seg[0] + (y - sy0) * seg[1]) / ll ** 2, 0, 1)
  dz, dy = z - (sx0 + t * seg[0]), y - (sy0 + t * seg[1])
  snout = np.sqrt(dz ** 2 + dy ** 2 + x ** 2) - m['snout_r'] * H * (1 - 0.15 * t)
  f = smin(f, snout, 0.02 * H)
  # The crown (coronet): a knob on top of the head.
  cz, cy = np.array(m['crown']) * H
  f = smin(f, np.sqrt((z - cz) ** 2 + (y - cy) ** 2 + x ** 2) - 0.035 * H, 0.02 * H)
  # Dorsal fin on the back of the trunk.
  dpts = chaikin([(a * H, b * H) for a, b in m['dorsal']], 2)
  dfield = plate(polygon_sdf(z, y, dpts), x, 0.006 * H, 0.02 * H, tmin=0.0005)
  f = smin(f, dfield, 0.01 * H)
  def parts(v):
    from scipy.interpolate import RegularGridInterpolator
    it = RegularGridInterpolator((g.zs, g.ys, g.xs), dfield, bounds_error=False, fill_value=1)
    return (np.abs(it(np.c_[v[:, 2], v[:, 1], v[:, 0]])) < 0.6 * step).astype(int)
  return g, f, parts, {'length': H}

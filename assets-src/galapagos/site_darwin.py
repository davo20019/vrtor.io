"""Darwin's Pillars, Darwin Island: the two stacks left when the arch's top fell on 17 May 2021, the reef shelf they
stand on, the boulder slope down to the Theatre (the ledge at about 18 m where divers hold on and watch the
hammerheads), the sand slope of El Arenal, and the drop to the deep. The island itself stands a kilometre north-west.

No survey resolves the dive site (GMRT and ETOPO cells are 60 to 460 m; the 5 m bathymetry of Peñaherrera-Palma et al.
was not obtainable), so the shapes are put together from what the sources agree on (darwin.md next to this file):
- the old arch: 70 m long and 23 m thick; its opening about a third of its length; the island-side (NE) leg wider;
- the pillars now: about 0.8 times as wide as they are tall, near-equal, the gap between them the old opening, a
  third smaller stack about half their height to one side; their height is disputed (43 m official, 20 to 30 m from
  photographs with boats for scale), taken here as 29 and 26 m;
- a rocky platform about 10 m deep between the island and the pillars; a ragged black reef shelf awash round them,
  100 to 150 m across;
- the boulder slope, 20 to 35 degrees, of rounded basalt boulders 0.5 to 3 m, from the shelf down to the ledge;
- the Theatre: a plateau at about 18 m on the ocean (east to south-east) side, boulders with sand pockets, then the
  wall; El Arenal, a sand slope from 14 to 37 m below the pillars; the bottom about 120 m deep 450 m east (ETOPO).

  uv run --no-project --with numpy --with scipy --with scikit-image --with fast-simplification \\
    python assets-src/galapagos/site_darwin.py

Writes apps/gal/public/models/darwin.bin and .json, and darwin-places.json.
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from sdf import Grid, Pack, mesh, normals, smax, smin  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / 'apps/gal/public/models/darwin.bin'
rng = np.random.default_rng(23)

# Metres east (x) and north (z) of the middle between the pillars; y up from the sea's surface.
X0, X1, Z0, Z1 = -60.0, 150.0, -140.0, 70.0
STEP = 0.5
# The arch ran from the island side (NE) to the ocean side (SW).
AXIS = np.array([np.sin(np.radians(42)), np.cos(np.radians(42))])
ACROSS = np.array([AXIS[1], -AXIS[0]])
# The Theatre: east-south-east of the pillars on the ocean side.
THEATRE = np.array([66.0, -40.0])
THEATRE_Y = -18.0


def value_noise(shape, cell, seed):
  from scipy.ndimage import zoom
  r = np.random.default_rng(seed)
  small = r.random((int(shape[0] / cell) + 3, int(shape[1] / cell) + 3))
  big = zoom(small, cell, order=3)
  return big[: shape[0], : shape[1]]


def fbm(shape, cell, seed, octaves=4):
  out = np.zeros(shape)
  a, tot = 1.0, 0.0
  for o in range(octaves):
    out += a * value_noise(shape, max(cell / 2 ** o, 1.2), seed + o)
    tot += a
    a *= 0.5
  return out / tot


def bottom(X, Z):
  """The sea floor's height (y, negative) at X, Z, before the boulders."""
  shape = X.shape
  r = np.hypot(X, Z)
  bearing = np.degrees(np.arctan2(X, Z)) % 360           # 0 north, 90 east
  wob = 6 * (fbm(shape, 30 / STEP, 1) - 0.5) + 2 * (fbm(shape, 8 / STEP, 2) - 0.5)
  rr = r + wob
  # The shelf round the pillars: awash to 5 m.
  shelf = -1.0 - 4.0 * np.clip(rr / 52, 0, 1) ** 1.5
  # Toward the island (north-west): the platform at about 10 m.
  nw = np.clip(np.cos(np.radians(bearing - 315)), 0, 1) ** 2
  platform = np.maximum(-5 - 5 * np.clip((rr - 50) / 25, 0, 1), -10.5)
  # Everywhere else past the shelf: the boulder slope (about 28 degrees) to the ledge's depth.
  slope = -5 - np.tan(np.radians(28)) * np.clip(rr - 52, 0, None)
  # The Theatre: a plateau 18 to 20 m on the east to south-east side, 30 m across, then the wall.
  th = np.hypot(X - THEATRE[0], Z - THEATRE[1])
  ledge_w = np.clip(1 - (th - 16) / 8, 0, 1)
  ledge = THEATRE_Y - 1.5 * np.clip((th - 4) / 16, 0, 1) - 0.8 * (fbm(shape, 6 / STEP, 3) - 0.5)
  floor = np.maximum(slope, ledge * ledge_w + slope * (1 - ledge_w) - 0.0)
  floor = np.where(ledge_w > 0, np.maximum(slope, ledge) * ledge_w + floor * (1 - ledge_w), floor)
  # Past the ledge, seaward: the wall, steep to 45 m, then the slope to the deep (120 m about 450 m out).
  out_dir = np.array([0.88, -0.48])
  seaward = (X - THEATRE[0]) * out_dir[0] + (Z - THEATRE[1]) * out_dir[1]
  wall = THEATRE_Y - 2 - np.clip(seaward - 18, 0, None) * 2.2
  deep = np.maximum(wall, -45 - np.clip(seaward - 30, 0, None) * 0.25)
  floor = np.where(seaward > 18, np.minimum(floor, deep), floor)
  # El Arenal: a sand slope to the south and south-west, 14 to 37 m.
  sw = np.clip(np.cos(np.radians(bearing - 200)), 0, 1) ** 1.5
  arenal = -14 - 23 * np.clip((rr - 60) / 70, 0, 1)
  floor = np.where(sw > 0.3, np.maximum(floor, arenal) * sw + floor * (1 - sw), floor)
  # Blend: shelf near, platform north-west, the rest down the slope.
  near = np.clip((rr - 40) / 14, 0, 1)
  far = floor * (1 - nw) + platform * nw
  y = shelf * (1 - near) + np.minimum(shelf, far) * near
  y += 0.6 * (fbm(shape, 3 / STEP, 4) - 0.5)
  return y


def boulders(X, Z, y, sand):
  """Rounded basalt boulders, 0.5 to 3 m, packed on the slope and the ledge, fewer on the sand."""
  out = y.copy()
  rock_here = (1 - sand)
  n = 5200
  bx = rng.uniform(X0 + 2, X1 - 2, n)
  bz = rng.uniform(Z0 + 2, Z1 - 2, n)
  r = np.clip(rng.lognormal(np.log(0.9), 0.5, n), 0.35, 3.0)
  ii = ((bz - Z0) / STEP).astype(int)
  jj = ((bx - X0) / STEP).astype(int)
  keep = rng.random(n) < rock_here[ii, jj] * (y[ii, jj] < -2.5) * (y[ii, jj] > -42)
  for x0, z0, rad, i, j in zip(bx[keep], bz[keep], r[keep], ii[keep], jj[keep]):
    k = int(rad / STEP) + 2
    sl = (slice(max(0, i - k), i + k + 1), slice(max(0, j - k), j + k + 1))
    d2 = ((X[sl] - x0) ** 2 + (Z[sl] - z0) ** 2) / rad ** 2
    base = y[i, j] - 0.25 * rad
    dome = base + 1.15 * rad * np.sqrt(np.clip(1 - d2, 0, 1)) ** 0.8
    out[sl] = np.maximum(out[sl], np.where(d2 < 1, dome, -1e9))
  return out


def heightfield_mesh(X, Z, Y, target):
  import fast_simplification
  nz, nx = Y.shape
  v = np.c_[X.ravel(), Y.ravel(), Z.ravel()]
  i = np.arange(nz - 1)[:, None] * nx + np.arange(nx - 1)[None, :]
  a, b, c, d = i, i + 1, i + nx, i + nx + 1
  # Wound so the faces point up in a right-handed frame (as the marching-cubes meshes are).
  f = np.r_[np.c_[a.ravel(), c.ravel(), b.ravel()], np.c_[b.ravel(), c.ravel(), d.ravel()]]
  v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_reduction=1 - target / len(f))
  return v2, f2


def stacks():
  """The pillars and the third stack, from below the shelf to their tops, as one field."""
  g = Grid((-62.0, -8.0, -58.0), (58.0, 31.0, 62.0), 0.5)
  x, y, z = g.coords()
  u = x * AXIS[0] + z * AXIS[1]
  w = x * ACROSS[0] + z * ACROSS[1]
  # Eroded faces (refs pillars_above_2024-01, yt_pillars_2021-05_after_collapse_close): big buttresses and bays, blocks
  # broken out, and vertical fissures and runnels down the faces where water and guano run.
  rough = 2.4 * (noise3(x.shape, 12.0, 34) - 0.5) + 1.0 * (noise3(x.shape, 5.0, 31) - 0.5) + 0.45 * (noise3(x.shape, 2.0, 32) - 0.5)
  rough += 1.3 * (noise3a(x.shape, (3.0, 14.0, 3.0), 35) - 0.5)

  def pillar(c, half_u, half_w, top, lean):
    # A block with well-rounded vertical edges, a little narrower near the top, its sides stepped into ledges where
    # harder layers stand out.
    shrink = 1 - 0.10 * np.clip(y / top, 0, 1) - lean * np.clip(y / top, 0, 1)
    rc = 5.5
    du = np.abs(u - c[0]) - (half_u * shrink - rc)
    dw = np.abs(w - c[1]) - (half_w * shrink - rc)
    side = np.hypot(np.maximum(du, 0), np.maximum(dw, 0)) + np.minimum(np.maximum(du, dw), 0) - rc
    # Layers 0.5 to 3 m thick, their relief changing along the face.
    band = (0.22 * np.sin(y * 2 * np.pi / 1.7 + 2 * np.sin(y * 0.37)) + 0.18 * np.sin(y * 2 * np.pi / 3.4 + 1.0)) * (0.4 + 1.2 * noise3(x.shape, 7.0, 36))
    # Cut in at the waterline by the swell.
    notch = 1.0 * np.exp(-((y - 0.3) / 1.4) ** 2)
    return smax(side - band + notch + rough, y - top - 0.8 * (noise3(x.shape, 4.0, 33) - 0.5), 1.4)

  # Each pillar about 23 m along the old arch and 23 m across it; the gap between them the old opening (it looks a
  # narrow slot in photographs taken along the axis, refs/pillars_above_2024-01).
  ne = pillar((22.0, 0.0), 11.5, 11.5, 29.0, 0.04)
  sw = pillar((-21.0, 1.0), 10.5, 11.0, 26.0, 0.06)
  third = pillar((-38.0, 20.0), 5.5, 6.0, 14.0, 0.1)
  f = np.minimum(np.minimum(ne, sw), third)
  # Rubble from the fall at their feet, and the shelf they stand on (the heightfield carries on from it).
  f = np.maximum(f, -y - 7.5)
  v, faces, n = mesh(g, f, 48000, blur=0.8, rounds=4)
  return v, faces, n


def noise3a(shape, cells, seed):
  """Value noise with its own cell size (in samples) along each axis [z, y, x]."""
  from scipy.ndimage import zoom
  r = np.random.default_rng(seed)
  small = r.random(tuple(int(s / c) + 3 for s, c in zip(shape, cells)))
  big = zoom(small, [c for c in cells], order=1)
  return big[: shape[0], : shape[1], : shape[2]]


def noise3(shape, cell, seed):
  from scipy.ndimage import zoom
  r = np.random.default_rng(seed)
  small = r.random(tuple(int(s / cell) + 3 for s in shape))
  big = zoom(small, cell, order=1)
  return big[: shape[0], : shape[1], : shape[2]]


def island():
  """Darwin Island, a kilometre north-west: about 1 km² of cliffs to 165 m, flat-topped, rising from the platform."""
  import fast_simplification
  c = np.array([-1050.0, 1000.0])
  n = 96
  ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
  r0 = 560 * (1 + 0.12 * np.sin(3 * ang + 1) + 0.07 * np.sin(7 * ang + 2))
  rings = [(-12, 1.06), (0, 1.0), (60, 0.97), (130, 0.9), (155, 0.75), (165, 0.45), (160, 0.0)]
  v, f = [], []
  for k, (h, s) in enumerate(rings):
    for a, r in zip(ang, r0):
      v.append((c[0] + np.sin(a) * r * s, h, c[1] + np.cos(a) * r * s))
  for k in range(len(rings) - 1):
    for i in range(n):
      a, b = k * n + i, k * n + (i + 1) % n
      cc, d = a + n, b + n
      f += [(a, b, cc), (b, d, cc)]
  v, f = np.array(v, float), np.array(f)
  return v, f, normals(v, f)


def build():
  pack = Pack()
  xs = np.arange(X0, X1 + STEP, STEP)
  zs = np.arange(Z0, Z1 + STEP, STEP)
  X, Z = np.meshgrid(xs, zs)
  y0 = bottom(X, Z)
  # Sand: pockets on the ledge, El Arenal, and the flatter places.
  gy, gx = np.gradient(y0, STEP)
  flat = np.clip(1 - np.hypot(gx, gy) / 0.25, 0, 1)
  sand = np.clip(flat * 1.4 * fbm(X.shape, 10 / STEP, 7) - 0.15, 0, 1)
  bearing = np.degrees(np.arctan2(X, Z)) % 360
  sand = np.maximum(sand, np.clip(np.cos(np.radians(bearing - 200)), 0, 1) ** 2 * (y0 < -16))
  Y = boulders(X, Z, y0, sand)
  # What covers the bottom, per vertex (0 rock to 100 sand): sand lies where no boulder stands, in the gaps between
  # them and on the open flats, never on their tops (refs yt_uw_2023_diver_boulders_sand, yt_uw_encrusted_boulders).
  gap = np.clip(1 - (Y - y0) / 0.12, 0, 1)
  from scipy.ndimage import gaussian_filter, minimum_filter
  # Down in a pocket among boulders: below the boulder tops around it.
  pocket = np.clip((gaussian_filter(Y, 1.5 / STEP) - Y) / 0.4, 0, 1)
  cover = np.clip(np.maximum(sand, 0.85 * pocket * (fbm(X.shape, 6 / STEP, 9) > 0.42)) * gap, 0, 1)
  cover = gaussian_filter(cover, 0.6)
  # Under the pillars the stacks take over.
  v, f = heightfield_mesh(X, Z, Y, 110000)
  n = normals(v, f)
  jj = np.clip(np.round((v[:, 0] - X0) / STEP).astype(int), 0, X.shape[1] - 1)
  ii = np.clip(np.round((v[:, 2] - Z0) / STEP).astype(int), 0, X.shape[0] - 1)
  vcover = np.round(cover[ii, jj] * 100).astype(np.int8)
  # Into squares 50 m across.
  cen = v[f].mean(1)
  kx = np.floor((cen[:, 0] - X0) / 52.5).astype(int)
  kz = np.floor((cen[:, 2] - Z0) / 52.5).astype(int)
  for a in range(kx.max() + 1):
    for b in range(kz.max() + 1):
      sel = f[(kx == a) & (kz == b)]
      if not len(sel):
        continue
      used, inv = np.unique(sel, return_inverse=True)
      pack.add(f'floor-{a}-{b}', v[used], inv.reshape(-1, 3), n[used], extra=vcover[used], meta={'cover': True})
  sv, sf, sn = stacks()
  pack.add('pillars', sv, sf, sn)
  iv, iff, inn = island()
  pack.add('island', iv, iff, inn)

  # Heights every 2 m for the app (where you can swim, where animals go).
  hs = Y[::4, ::4]
  places = {
    'bounds': [X0, Z0, X1, Z1],
    'heights': {'x0': X0, 'z0': Z0, 'step': STEP * 4, 'nx': hs.shape[1], 'nz': hs.shape[0],
                'y': [round(float(a), 2) for a in hs.ravel()]},
    'theatre': {'x': float(THEATRE[0]), 'z': float(THEATRE[1]), 'y': THEATRE_Y, 'seaward': [0.88, -0.48]},
    'entry': {'x': 5.0, 'z': -38.0},
    'arenal': {'x': -10.0, 'z': -85.0},
    'pillars': [{'x': float(p[0]), 'z': float(p[1])} for p in (22 * AXIS, -21 * AXIS + ACROSS)],
    'island': {'x': -1050, 'z': 1000},
  }
  OUT.parent.mkdir(parents=True, exist_ok=True)
  pack.save(OUT)
  (OUT.parent / 'darwin-places.json').write_text(json.dumps(places))


if __name__ == '__main__':
  build()

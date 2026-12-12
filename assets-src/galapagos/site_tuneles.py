"""Los Túneles: the lava round the landing at Cabo Rosa, Isabela, in 3D, above and below the water.

What it is built from (notes in tuneles.md):
- where the lava and the water are: satellite imagery at 1.19 m a pixel (layout.py), round the landing;
- sizes no satellite pixel shows, from drone and eye-level photographs and video frames: lava arms 2 to 5 m wide,
  channels 3 to 9 m, the lava's top about 1 to 1.5 m over the water, walls cut under at the waterline, slab bridges
  about 1 m thick standing 0.5 to 1.5 m clear of the water over channels 3 to 8 m wide;
- depths from snorkel reports: mostly 1 to 4 m, sand and lava rubble on the bottom, deeper away from the rock;
- whitetip reef sharks resting on sand under ledges and arches.

  uv run --no-project --with numpy --with scipy --with scikit-image --with pillow --with fast-simplification \\
    python assets-src/galapagos/site_tuneles.py <tiles dir>

Writes apps/gal/public/models/tuneles.bin and .json: the near site in chunks, the far lava field, and where the
arches, the cave, the cacti and the mangroves are (tuneles-places.json).
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from layout import window  # noqa: E402
from sdf import Grid, Pack, mesh, smax, smin  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / 'apps/gal/public/models/tuneles.bin'

# The site: metres east (x) and north (z) of the landing; y up from mean sea level.
X0, X1 = -60.0, 60.0
Z0, Z1 = -96.0, 16.0
Y0, Y1 = -5.4, 2.9
STEP = 0.3
rng = np.random.default_rng(17)


def value_noise(shape, cell, seed):
  """Smooth noise on a 2-D grid, about `cell` samples to a bump (0..1)."""
  from scipy.ndimage import zoom
  r = np.random.default_rng(seed)
  small = r.random((int(shape[0] / cell) + 3, int(shape[1] / cell) + 3))
  big = zoom(small, cell, order=3)
  return np.clip(big[:shape[0], :shape[1]], 0, 1)


def fbm2(shape, cell, seed, octaves=4):
  out = np.zeros(shape)
  a, total = 1.0, 0.0
  for k in range(octaves):
    c = max(1.5, cell / 2 ** k)
    out += a * value_noise(shape, c, seed + k)
    total += a
    a *= 0.5
  return out / total


def noise3(shape, cell, seed):
  from scipy.ndimage import zoom
  r = np.random.default_rng(seed)
  small = r.random(tuple(int(s / cell) + 3 for s in shape))
  big = zoom(small, cell, order=1)
  return big[:shape[0], :shape[1], :shape[2]]


def land_mask(tiles):
  """The lava on a fine grid: the satellite's classes, softened, with edges broken up at the sizes of the drone photos.
  Returns signed distance to the lava's edge in metres (negative on the lava), and the mangrove mask."""
  from scipy.interpolate import RegularGridInterpolator
  from scipy.ndimage import distance_transform_edt, gaussian_filter
  size = max(X1 - X0, Z1 - Z0) + 20
  cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
  cls, mpp, origin, _ = window(tiles, size=size, east=cx, north=cz)
  # Pixel centres in metres from the landing.
  ex = cx + origin[0] + np.arange(cls.shape[1]) * mpp
  nz = cz + origin[1] - np.arange(cls.shape[0]) * mpp
  soft = gaussian_filter((cls == 1).astype(float), 0.85)
  mang = gaussian_filter((cls == 2).astype(float), 0.85)
  xs = np.arange(X0, X1 + STEP, STEP, dtype=np.float32).astype(float)
  zs = np.arange(Z0, Z1 + STEP, STEP, dtype=np.float32).astype(float)
  Zg, Xg = np.meshgrid(zs, xs, indexing='ij')
  pts = np.c_[Zg.ravel(), Xg.ravel()]
  f = RegularGridInterpolator((nz[::-1], ex), soft[::-1], bounds_error=False, fill_value=0)
  lava = f(pts).reshape(Zg.shape)
  g = RegularGridInterpolator((nz[::-1], ex), mang[::-1], bounds_error=False, fill_value=0)
  mangrove = g(pts).reshape(Zg.shape) > 0.5
  # Break up the pixel steps: lobes and bays a few metres across, and the jagged edge of pahoehoe.
  wob = 0.22 * (fbm2(Zg.shape, 4.0 / STEP, 3) - 0.5) + 0.10 * (fbm2(Zg.shape, 1.2 / STEP, 7) - 0.5)
  solid = (lava + wob) > 0.5
  d_out = distance_transform_edt(~solid) * STEP
  d_in = distance_transform_edt(solid) * STEP
  sd = np.where(solid, -d_in + STEP / 2, d_out - STEP / 2)
  return xs, zs, gaussian_filter(sd, 0.8), mangrove


def plates(xs, zs, size, height, seed):
  """Blocks of crust: each Voronoi cell a few metres across lifted or dropped and tilted a little."""
  from scipy.spatial import cKDTree
  r = np.random.default_rng(seed)
  n = int((xs[-1] - xs[0]) * (zs[-1] - zs[0]) / size ** 2)
  seeds = np.c_[r.uniform(xs[0] - 2, xs[-1] + 2, n), r.uniform(zs[0] - 2, zs[-1] + 2, n)]
  lift = r.normal(0, height, n)
  tilt = r.normal(0, 0.07, (n, 2))
  X, Z = np.meshgrid(xs, zs)
  _, k = cKDTree(seeds).query(np.c_[X.ravel(), Z.ravel()])
  k = k.reshape(X.shape)
  return lift[k] + tilt[k, 0] * (X - seeds[k, 0]) + tilt[k, 1] * (Z - seeds[k, 1])


def channels(xs, zs, sd, count, near=(28.0, -28.0), spacing=10.0):
  """Narrow places in the water (3 to 8 m wide) with lava on both sides: where the arches go."""
  from scipy.ndimage import maximum_filter
  water = sd > 0
  ridge = (sd == maximum_filter(sd, size=5)) & (sd > 1.4) & (sd < 3.8) & water
  zi, xi = np.nonzero(ridge)
  cand = []
  gz, gx = np.gradient(sd, STEP)
  for i, j in zip(zi, xi):
    x, z, half = xs[j], zs[i], sd[i, j]
    # Across the channel: the way to the nearest lava, both ways.
    a = np.array([0.0, 0.0])
    best = None
    for th in np.linspace(0, np.pi, 24, endpoint=False):
      d = np.array([np.cos(th), np.sin(th)])
      ok = []
      for s in (1, -1):
        hit = None
        for r in np.arange(0.3, 5.0, STEP / 2):
          p = np.array([x, z]) + s * r * d
          jj, ii = int(round((p[0] - xs[0]) / STEP)), int(round((p[1] - zs[0]) / STEP))
          if not (0 <= ii < len(zs) and 0 <= jj < len(xs)):
            break
          if sd[ii, jj] < -0.6:
            hit = r
            break
        ok.append(hit)
      if None not in ok and (best is None or sum(ok) < best[0]):
        best = (sum(ok), d, ok)
    if best is None or not (2.6 <= best[0] <= 9.0):
      continue
    cand.append((np.hypot(x - near[0], z - near[1]), x, z, best[1], best[2]))
  cand.sort(key=lambda c: c[0])
  chosen = []
  for c in cand:
    if all(np.hypot(c[1] - o[1], c[2] - o[2]) > spacing for o in chosen):
      chosen.append(c)
    if len(chosen) == count:
      break
  return [{'x': float(c[1]), 'z': float(c[2]), 'dir': [float(c[3][0]), float(c[3][1])], 'reach': [float(c[4][0]), float(c[4][1])]} for c in chosen]


def build(tiles):
  from scipy.interpolate import RegularGridInterpolator
  xs, zs, sd, mangrove = land_mask(tiles)
  print('mask', sd.shape, 'lava share', round(float((sd < 0).mean()), 3))
  arches = channels(xs, zs, sd, 12, spacing=7.0)
  print('arches', [(round(a['x'], 1), round(a['z'], 1)) for a in arches])

  g = Grid((X0, Y0, Z0), (X1, Y1, Z1), STEP)
  ny = len(g.ys)
  # 2-D fields over (z, x), broadcast up the y axis.
  sd2 = sd[:len(g.zs), :len(g.xs)][:, None, :]
  shape2 = sd.shape
  top = 1.05 + 0.40 * (fbm2(shape2, 14 / STEP, 21) - 0.5) + 0.30 * (fbm2(shape2, 3 / STEP, 22) - 0.5)
  # Pahoehoe: low domes (tumuli) a few metres across.
  top += 0.25 * np.clip(fbm2(shape2, 6 / STEP, 23) - 0.55, 0, 1) * 4
  # The crust cracked into blocks 0.5 to 2 m across as it cooled (photos: straight cracks, steps between blocks, each
  # block tilted a little).
  top += plates(xs, zs, 1.6, 0.16, 25)
  top += 0.12 * (value_noise(shape2, 0.9 / STEP, 24) - 0.5)
  top = top[:len(g.zs), :len(g.xs)][:, None, :]
  dw = np.maximum(sd, 0)
  # Flat sandy floors 2 to 4 m down right up to the walls (refs channel-eyelevel-undercut-banks-03,
  # whitetips-resting-sand-01, underwater-arch-whitetip-sand-03): the walls go straight down, not slope.
  bed = -(1.5 + 2.1 * (1 - np.exp(-dw / 1.8))) - 0.6 * (fbm2(shape2, 9 / STEP, 31) - 0.5)
  bed = bed[:len(g.zs), :len(g.xs)][:, None, :]
  y = g.ys[None, :, None]

  # The walls: cut under where the waves and tide work (about the waterline), flaring out below like talus.
  notch = 0.95 * np.exp(-((y + 0.1) / 0.5) ** 2)
  talus = 0.06 * np.maximum(0, -1.2 - y)
  shp = (len(g.zs), ny, len(g.xs))
  rough = 0.6 * (noise3(shp, 2.0 / STEP, 41) - 0.5) + 0.42 * (noise3(shp, 0.7 / STEP, 42) - 0.5)
  # Blocks broken out of the walls: flat faces, sharp steps.
  rough += 0.35 * np.round(2.0 * (noise3(shp, 1.4 / STEP, 44) - 0.5)) / 2.0
  wall = sd2 + notch - talus + rough
  land = smax(wall, y - top, 0.35)
  floor = y - bed + 0.12 * (noise3((len(g.zs), ny, len(g.xs)), 1.1 / STEP, 43) - 0.5)
  f = smin(land, floor, 0.3)

  X, Y, Z = g.coords()
  # Boulders fallen from the walls, on the bottom near them.
  for _ in range(260):
    i, j = rng.integers(0, len(g.zs)), rng.integers(0, len(g.xs))
    s = sd[i, j]
    if not (0.3 < s < 5.0):
      continue
    r = rng.uniform(0.35, 1.1)
    by = float(bed[i, 0, j]) + r * 0.4
    sl = (slice(max(0, i - 6), i + 7), slice(None), slice(max(0, j - 6), j + 7))
    d = np.sqrt((X[sl] - xs[j]) ** 2 + ((Y[sl] - by) * 1.3) ** 2 + (Z[sl] - zs[i]) ** 2) - r
    f[sl] = np.minimum(f[sl], d)

  # The arches: slabs of lava roof left standing over the channels.
  for k, a in enumerate(arches):
    d = np.array(a['dir'])
    c = np.array([a['x'], a['z']])
    span = a['reach'][0] + a['reach'][1]
    mid = c + d * (a['reach'][0] - a['reach'][1]) / 2
    half_len = span / 2 + 1.6
    half_w = rng.uniform(1.4, 2.4)
    under = rng.uniform(0.55, 1.2)
    thick = rng.uniform(0.8, 1.1)
    u = (X - mid[0]) * d[0] + (Z - mid[1]) * d[1]
    v = -(X - mid[0]) * d[1] + (Z - mid[1]) * d[0]
    # The underside is an arch, highest in the middle.
    bottom = under + 0.35 * (1 - (u / half_len) ** 2)
    slab = np.maximum.reduce([np.abs(u) - half_len, np.abs(v) - half_w, bottom - Y, Y - (bottom + thick)])
    slab += 0.25 * (noise3(X.shape, 1.5 / STEP, 60 + k) - 0.5)
    f = smin(f, slab, 0.35)
    a.update({'span': round(float(span), 2), 'under': round(float(under), 2), 'width': round(float(2 * half_w), 2), 'mid': [round(float(m), 2) for m in mid]})

  # The cave: a low hollow under a lava block, open to a channel, with sand on its floor, where sharks rest.
  cave = pick_cave(xs, zs, sd)
  ax, az = cave['out']
  # Where the channel begins along the way out (the mouth), and the bottom there: the cave's sand floor sits a little
  # under it so the two meet.
  bed2 = bed[:, 0, :]
  mouth, floor_y = 4.5, -2.1
  for t in np.arange(0.0, 12.0, 0.3):
    j = int(round((cave['x'] + ax * t - g.xs[0]) / STEP))
    i = int(round((cave['z'] + az * t - g.zs[0]) / STEP))
    if 0 <= i < sd.shape[0] and 0 <= j < sd.shape[1] and sd[i, j] > 0.6:
      mouth, floor_y = float(t), round(float(bed2[i, j]) - 0.15, 2)
      break
  # The hollow reaches 3.5 m in under the lava from the mouth, 5 m wide, 1.3 m high at its mouth (refs
  # cave-whitetips-interior-02/03, cave-ledge-whitetip-cupcoral-01: a low wide slot, sharks side by side on sand).
  cx, cz = cave['x'] + ax * (mouth - 1.6), cave['z'] + az * (mouth - 1.6)
  u = (X - cx) * ax + (Z - cz) * az
  v = -(X - cx) * az + (Z - cz) * ax
  # A tube of oval section from 3.5 m in (a rounded end) out past the mouth into the channel, where it's water anyway.
  along = np.minimum(u + 1.9, 0) / 1.7 + np.maximum(u - 3.0, 0)
  hollow = np.sqrt(along ** 2 + (v / 2.6) ** 2 + ((Y - (floor_y + 0.55)) / 0.8) ** 2) - 1
  hollow = np.maximum(hollow, floor_y - Y)
  hollow += 0.12 * (noise3(X.shape, 1.0 / STEP, 77) - 0.5)
  f = smax(f, -hollow * 1.0, 0.3)
  cave.update({'x': round(float(cx), 2), 'z': round(float(cz), 2), 'floor': floor_y, 'mouth': 1.6})

  # Every 1.2 m: the bottom's depth, or 9 on the lava (for the app: where you can swim and where animals go).
  sub = (slice(None, None, 4), 0, slice(None, None, 4))
  bed_c = bed[sub]
  sd_c = sd2[sub]
  water_grid = np.where(sd_c > 0.6, np.round(bed_c, 2), 9.0)
  v, faces, n = mesh(g, f, 170000, blur=0.35, rounds=3, clip=1.5)
  print('raw mesh', len(v), len(faces))
  pack = Pack()
  chunks(pack, v, faces, n)
  swim_floor(pack, g.xs[::4], g.zs[::4], sd_c)
  places = {'arches': arches, 'cave': cave, 'bounds': [X0, Z0, X1, Z1], 'start': start_point(xs, zs, sd)}
  places['grid'] = {'x0': float(g.xs[0]), 'z0': float(g.zs[0]), 'step': float(STEP * 4), 'nx': int(water_grid.shape[1]),
                    'nz': int(water_grid.shape[0]), 'bed': [float(a) for a in water_grid.ravel()]}
  places['cacti'] = scatter_cacti(xs, zs, sd)
  places['mangroves'] = scatter_mangroves(xs, zs, mangrove)
  place_heights(places, g, f)
  OUT.parent.mkdir(parents=True, exist_ok=True)
  pack.save(OUT)
  (OUT.parent / 'tuneles-places.json').write_text(json.dumps(places, indent=1))


def pick_cave(xs, zs, sd):
  """A lava block about 4 m in from its edge, near the start, with deep enough water beside it."""
  best = None
  for i in range(0, len(zs), 3):
    for j in range(0, len(xs), 3):
      if not (-5.0 < sd[i, j] < -3.2):
        continue
      x, z = xs[j], zs[i]
      gz, gx = np.gradient(sd[max(0, i - 2):i + 3, max(0, j - 2):j + 3], STEP)
      out = np.array([gx.mean(), gz.mean()])
      if np.linalg.norm(out) < 1e-3:
        continue
      out /= np.linalg.norm(out)
      # Water at least 5 m wide out in front.
      p = np.array([x, z]) + out * 8
      ii, jj = int((p[1] - zs[0]) / STEP), int((p[0] - xs[0]) / STEP)
      if not (0 <= ii < len(zs) and 0 <= jj < len(xs)) or sd[ii, jj] < 2.0:
        continue
      d = np.hypot(x - 28, z + 30)
      if best is None or d < best[0]:
        best = (d, x, z, out)
  _, x, z, out = best
  # The hollow's middle sits back under the edge; its mouth opens onto the water.
  return {'x': float(x - out[0] * 0.5), 'z': float(z - out[1] * 0.5), 'out': [float(out[0]), float(out[1])]}


def start_point(xs, zs, sd):
  """Where you float when you arrive: open water among the arches south-east of the landing, lava on several sides."""
  best = None
  for i in range(len(zs)):
    for j in range(len(xs)):
      if not (3.0 < sd[i, j] < 6.0):
        continue
      d = np.hypot(xs[j] - 27, zs[i] + 27)
      if best is None or d < best[0]:
        best = (d, xs[j], zs[i])
  return {'x': float(best[1]), 'z': float(best[2])}


def scatter_cacti(xs, zs, sd):
  """Candelabra cacti (Jasminocereus, 2 to 5 m) and prickly pears (Opuntia) on the lava, back from its edge."""
  out = []
  for _ in range(4000):
    i, j = rng.integers(0, len(zs)), rng.integers(0, len(xs))
    if sd[i, j] < -2.0 and rng.random() < 0.06:
      kind = 'candelabra' if rng.random() < 0.55 else 'opuntia'
      out.append({'kind': kind, 'x': round(float(xs[j]), 2), 'z': round(float(zs[i]), 2), 'size': round(float(rng.uniform(0.6, 1.0)), 2), 'turn': round(float(rng.uniform(0, 6.28)), 2)})
  return out


def scatter_mangroves(xs, zs, mangrove):
  out = []
  ii, jj = np.nonzero(mangrove)
  for k in rng.permutation(len(ii))[: max(0, len(ii) // 90)]:
    out.append({'x': round(float(xs[jj[k]]), 2), 'z': round(float(zs[ii[k]]), 2), 'size': round(float(rng.uniform(0.8, 1.2)), 2)})
  return out


def place_heights(places, g, f):
  """The height of the lava top under each cactus (the first solid from the top down)."""
  for c in places['cacti']:
    j = int(round((c['x'] - g.xs[0]) / g.step))
    i = int(round((c['z'] - g.zs[0]) / g.step))
    col = f[i, :, j]
    solid = np.nonzero(col < 0)[0]
    c['y'] = round(float(g.ys[solid[-1]] + g.step * 0.5) if len(solid) else 1.0, 2)


def swim_floor(pack, xs, zs, sd):
  """Where you can float: squares of open water at least a metre from the lava, as one flat mesh at y = 0."""
  ok = sd > 1.0
  cells = ok[:-1, :-1] & ok[1:, :-1] & ok[:-1, 1:] & ok[1:, 1:]
  v, f = [], []
  for i, j in zip(*np.nonzero(cells)):
    k = len(v)
    v += [(xs[j], 0, zs[i]), (xs[j + 1], 0, zs[i]), (xs[j], 0, zs[i + 1]), (xs[j + 1], 0, zs[i + 1])]
    f += [(k, k + 2, k + 1), (k + 1, k + 2, k + 3)]
  v = np.array(v, float)
  n = np.tile([0.0, 1.0, 0.0], (len(v), 1))
  pack.add('swim', v, np.array(f), n)


def chunks(pack, v, faces, n, size=40.0):
  """The site in squares `size` metres across (after reducing the whole, so the seams match), so what's behind you
  isn't drawn."""
  c = v[faces].mean(1)
  kx = np.floor((c[:, 0] - X0) / size).astype(int)
  kz = np.floor((c[:, 2] - Z0) / size).astype(int)
  for a in range(kx.max() + 1):
    for b in range(kz.max() + 1):
      sel = faces[(kx == a) & (kz == b)]
      if not len(sel):
        continue
      used, inv = np.unique(sel, return_inverse=True)
      pack.add(f'site-{a}-{b}', v[used], inv.reshape(-1, 3), n[used])


if __name__ == '__main__':
  build(sys.argv[1])

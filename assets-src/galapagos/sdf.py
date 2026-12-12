"""Shared tools for the Galápagos models: signed distance fields, meshing, and the compact files the app loads.

Every solid here is a signed distance field on a grid (negative inside), so fins grow out of bodies and arches out
of the lava with no seams; `mesh()` turns a field into triangles. The same approach as scripts/prepare-orca-body.py.
"""
import json
import struct
from pathlib import Path

import numpy as np


def chaikin(pts, n=3, closed=True):
  p = np.array(pts, float)
  for _ in range(n):
    if closed:
      q = np.roll(p, -1, 0)
      p = np.stack([0.75 * p + 0.25 * q, 0.25 * p + 0.75 * q], 1).reshape(-1, 2)
    else:
      a, b = p[:-1], p[1:]
      mid = np.stack([0.75 * a + 0.25 * b, 0.25 * a + 0.75 * b], 1).reshape(-1, 2)
      p = np.r_[p[:1], mid, p[-1:]]
  return p


def polygon_sdf(x, y, pts):
  """Signed distance to a closed polygon (negative inside), for arrays x, y of any shape."""
  from matplotlib.path import Path as MPath
  from scipy.spatial import cKDTree
  p = np.array(pts, float)
  q = np.roll(p, -1, 0)
  seg = np.linalg.norm(q - p, axis=1)
  n = max(4, int(np.ceil(seg.max() / max(1e-4, np.median(seg)) * 8)))
  t = np.linspace(0, 1, n, endpoint=False)[:, None, None]
  dense = (p + (q - p) * t).reshape(-1, 2)
  xy = np.c_[np.ravel(x), np.ravel(y)]
  d = cKDTree(dense).query(xy, workers=-1)[0]
  inside = MPath(p).contains_points(xy)
  return np.where(inside, -d, d).reshape(np.shape(x))


def plate(d, n, thick, edge, tmin=0.002):
  """A fin or flipper: `d` the in-plane distance to its outline, `n` the distance off its plane, `thick` its half
  thickness at the root; it thins toward the outline over `edge` metres, like an aerofoil seen end on."""
  e = np.clip(-d / edge, 0, 1)
  th = tmin + (np.maximum(thick, tmin) - tmin) * np.sqrt(e * (2 - e))
  out = np.maximum(np.abs(n) - th, 0)
  return np.where(d < 0, np.abs(n) - th, np.hypot(np.maximum(d, 0), out))


def smin(a, b, k):
  """Union of two fields, blended over about k metres."""
  if k <= 0:
    return np.minimum(a, b)
  h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
  return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
  return -smin(-a, -b, k)


class Grid:
  """A box of sample points. Arrays are indexed [z, y, x]."""

  def __init__(self, lo, hi, step):
    self.step = step
    self.xs = np.arange(lo[0], hi[0] + step, step, dtype=np.float32)
    self.ys = np.arange(lo[1], hi[1] + step, step, dtype=np.float32)
    self.zs = np.arange(lo[2], hi[2] + step, step, dtype=np.float32)
    self.shape = (len(self.zs), len(self.ys), len(self.xs))

  def coords(self):
    z, y, x = np.meshgrid(self.zs, self.ys, self.xs, indexing='ij')
    return x, y, z


def frame(origin, along, ahead):
  """An orthonormal frame for a plate: `along` its span, `ahead` its chord (made square to along), `normal` across."""
  a = np.asarray(along, float)
  a /= np.linalg.norm(a)
  c = np.asarray(ahead, float)
  c = c - a * c.dot(a)
  c /= np.linalg.norm(c)
  return np.asarray(origin, float), a, c, np.cross(a, c)


def fin(x, y, z, outline, origin, along, ahead, thick, edge, curl=0.0, tmin=0.002):
  """A plate whose outline is given in (span, chord) metres in the frame at `origin`. `curl` bends it off its plane,
  growing with the square of the span (metres at the tip)."""
  o, a, c, nrm = frame(origin, along, ahead)
  px, py, pz = x - o[0], y - o[1], z - o[2]
  s = px * a[0] + py * a[1] + pz * a[2]
  t = px * c[0] + py * c[1] + pz * c[2]
  n = px * nrm[0] + py * nrm[1] + pz * nrm[2]
  span = max(np.max(np.array(outline)[:, 0]), 1e-6)
  if curl:
    n = n - curl * np.clip(s / span, 0, 1) ** 2
  d = polygon_sdf(s, t, outline)
  th = thick * np.clip(1 - 0.7 * np.clip(s / span, 0, 1), 0.15, 1) if np.ndim(thick) == 0 else thick
  return plate(d, n, th, edge, tmin)


def superellipse(x, y, cx, cy, w, h, n=2.0):
  """Distance-like field of a superellipse cross-section (half width w, half height h)."""
  w = np.maximum(w, 1e-5)
  h = np.maximum(h, 1e-5)
  r = (np.abs((x - cx) / w) ** n + np.abs((y - cy) / h) ** n) ** (1 / n)
  return (r - 1) * np.minimum(w, h)


def loft(x, y, z, profile, z0, z1, n=2.1):
  """A body of elliptical cross-sections along z: `profile(z)` gives (top, bottom, half width, middle x).
  Capped at z0 (tail) and z1 (snout)."""
  top, bottom, wide, mid = profile(z)
  h = np.maximum((top - bottom) / 2, 1e-4)
  cy = (top + bottom) / 2
  d = superellipse(x, y, mid, cy, wide, h, n)
  over = np.maximum(np.maximum(z - z1, z0 - z), 0)
  return np.where(over > 0, np.hypot(np.maximum(d, 0), over), d)


def column(table, k, lo=None, hi=None):
  """A smooth interpolant through table[:, 0] -> table[:, k] (monotone, no overshoot)."""
  from scipy.interpolate import PchipInterpolator
  t = np.array(table, float)
  t = t[np.argsort(t[:, 0])]
  f = PchipInterpolator(t[:, 0], t[:, k])
  a, b = t[0, 0], t[-1, 0]
  return lambda z: f(np.clip(z, a, b))


# ------------------------------------------------------------------ meshing

def smooth(v, f, rounds, lam=0.5, mu=-0.53, keep=None):
  """Taubin smoothing: takes out the grid's steps without shrinking the shape. `keep`: vertices held still."""
  from scipy.sparse import coo_matrix, diags
  e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
  a = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v), len(v))).tocsr()
  a = ((a + a.T) > 0).astype(float)
  deg = np.asarray(a.sum(1)).ravel()
  a = diags(1 / np.maximum(deg, 1)) @ a
  for _ in range(rounds):
    for k in (lam, mu):
      dv = a @ v - v
      if keep is not None:
        dv[keep] = 0
      v = v + k * dv
  return v, f


def normals(v, f):
  c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
  n = np.zeros_like(v)
  for k in range(3):
    np.add.at(n, f[:, k], c)
  return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def mesh(grid, field, triangles, blur=0.7, rounds=10, clip=None):
  """Triangles of the field's zero surface, smoothed and reduced to about `triangles`."""
  import fast_simplification
  from scipy.ndimage import gaussian_filter
  from skimage.measure import marching_cubes
  s = grid.step
  c = clip if clip is not None else 6 * s
  f = np.clip(field, -c, c).astype(np.float32)
  if blur:
    f = gaussian_filter(f, blur)
  v, faces, _, _ = marching_cubes(f, 0.0)
  v = np.c_[grid.xs[0] + v[:, 2] * s, grid.ys[0] + v[:, 1] * s, grid.zs[0] + v[:, 0] * s]
  faces = faces[:, ::-1].copy()
  # Outward normals: along the field's gradient (it grows outward). A volume test would do for closed shapes, but a
  # terrain cut off by the box is an open sheet and its volume's sign means nothing.
  a, b, cc = v[faces[:, 0]], v[faces[:, 1]], v[faces[:, 2]]
  fn = np.cross(b - a, cc - a)
  centre = (a + b + cc) / 3
  gz, gy, gx = np.gradient(f)
  iz = np.clip(np.round((centre[:, 2] - grid.zs[0]) / s).astype(int), 0, f.shape[0] - 1)
  iy = np.clip(np.round((centre[:, 1] - grid.ys[0]) / s).astype(int), 0, f.shape[1] - 1)
  ix = np.clip(np.round((centre[:, 0] - grid.xs[0]) / s).astype(int), 0, f.shape[2] - 1)
  grad = np.c_[gx[iz, iy, ix], gy[iz, iy, ix], gz[iz, iy, ix]]
  if np.sum(np.einsum('ij,ij->i', fn, grad) > 0) < len(faces) / 2:
    faces = faces[:, ::-1].copy()
  v, faces = smooth(v, faces, rounds)
  if triangles and len(faces) > triangles:
    v, faces = fast_simplification.simplify(v.astype(np.float32), faces.astype(np.int32), target_count=triangles, agg=5)
  v = np.asarray(v, np.float64)
  faces = np.asarray(faces, np.int64)
  return v, faces, normals(v, faces)


# ------------------------------------------------------------------ the files the app reads

class Pack:
  """Many meshes in one binary file plus a JSON index. Per vertex: position as int16 inside the mesh's box,
  normal as int8, and one byte of the mesh's own (a part number, or 0); indices as uint16 or uint32."""

  def __init__(self):
    self.parts = []
    self.index = {}
    self.offset = 0

  def add(self, name, v, f, n, extra=None, meta=None, bounds=None):
    v = np.asarray(v, np.float64)
    lo, hi = (v.min(0), v.max(0)) if bounds is None else np.asarray(bounds, float)
    span = np.maximum(hi - lo, 1e-6)
    q = np.round((v - lo) / span * 65534 - 32767).astype(np.int16)
    nn = np.round(np.clip(n, -1, 1) * 127).astype(np.int8)
    ex = np.zeros(len(v), np.int8) if extra is None else np.asarray(extra).astype(np.int8)
    vert = np.zeros(len(v), dtype=[('p', '<i2', 3), ('n', 'i1', 3), ('e', 'i1')])
    vert['p'], vert['n'], vert['e'] = q, nn, ex
    big = len(v) > 65535
    idx = np.asarray(f, '<u4' if big else '<u2').ravel()
    blob = vert.tobytes()
    pad = (-len(blob)) % 4
    blob += b'\0' * pad
    start = self.offset
    self.parts.append(blob)
    self.parts.append(idx.tobytes() + b'\0' * ((-idx.nbytes) % 4))
    self.offset += len(blob) + idx.nbytes + ((-idx.nbytes) % 4)
    self.index[name] = {
      'vertices': int(len(v)), 'vertexOffset': start, 'indexOffset': start + len(blob), 'indices': int(idx.size),
      'index32': big, 'lo': [round(float(a), 5) for a in lo], 'hi': [round(float(a), 5) for a in hi], **(meta or {}),
    }
    print(f'  {name}: {len(v)} vertices, {len(f)} triangles, box {np.round(lo, 2)} to {np.round(hi, 2)}')

  def save(self, path):
    path = Path(path)
    path.write_bytes(b''.join(self.parts))
    path.with_suffix('.json').write_text(json.dumps(self.index, indent=1))
    print(f'wrote {path} ({path.stat().st_size // 1024} KB)')

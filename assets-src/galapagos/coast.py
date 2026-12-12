"""Cabo Rosa beyond the swim mesh. Run fetch-tiles.sh first, then
uv run --no-project --with numpy --with scipy --with pillow python coast.py <tiles dir>
Only the derived terrain is shipped. Depths and relief are illustrative.
"""
import sys
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt
from scipy.spatial import Delaunay
from layout import window
from sdf import Pack


def build(tiles):
  cls, step, (left, north), rgb = window(tiles, size=2100)
  # White water on the exposed reef is bright enough to classify as basalt.
  foam = (rgb.min(axis=2) > 0.50) & (rgb[:, :, 2] > rgb[:, :, 0])
  lava = gaussian_filter(((cls == 1) & ~foam).astype(float), 0.78)
  trees = gaussian_filter((cls == 2).astype(float), 0.85)
  shore = (lava + trees) > 0.45
  offshore = distance_transform_edt(~shore) * step
  # Use more samples around the lagoon, fewer over the outer reef and open sea.
  rng = np.random.default_rng(314)
  points = []
  for inner, outer, spacing in [(0, 92, .95), (92, 185, 2), (185, 380, 4), (380, 680, 8), (680, 1040, 15)]:
    axis = np.arange(-outer, outer + .01, spacing)
    x, z = np.meshgrid(axis, axis)
    keep = (np.maximum(abs(x), abs(z)) >= inner) & ((abs(x) > 56) | (z < -92) | (z > 12))
    p = np.column_stack((x[keep], z[keep]))
    points.append(p + rng.uniform(-.24, .24, p.shape) * spacing)
  x, z = np.vstack(points).T
  coords = [(north - z) / step, (x - left) / step]
  def sample(grid):
    return map_coordinates(grid, coords, order=1, mode='nearest')

  vegetation = sample(trees)
  # The outer rim breaks the swell. Keep a soft band rather than
  # reproducing individual waves in the reference.
  surf = sample(gaussian_filter(foam.astype(float), 6))
  exposure = np.clip((np.maximum(-z, x) - 290) / 110, 0, 1)
  surf = np.clip(surf * 3.5, 0, 1) * exposure
  land = sample(lava) + vegetation
  distance = sample(offshore)
  # Shallow channels, then broken reef, then deeper Pacific water.
  rock = 1.07 + .19 * np.sin(.43*x + .71*z) + rng.normal(0, .15, len(x))
  height = rock + vegetation * (1.1 + rng.random(len(x)) * 1.4)
  bed = -1.45 - 2.05 * (1 - np.exp(-distance / 2.1)) - np.maximum(distance - 16, 0) * .095
  bed += .4 * np.sin(x*.23 + np.sin(z*.3)) + rng.normal(0, .18, len(x))
  frac = np.clip((land - .20) / .49, 0, 1)
  y = np.maximum(-28, bed) * (1 - frac) + height * frac
  # The detailed islets have their own crowns, roots and rock at the waterline.
  for cx, cz, w, d in [(15,36,8,6),(-51,32,19,16),(86,-14,11,8),(96,-7,6,6),
                       (111,-8,5,6),(-75,24,5,10),(-88,37,6,4)]:
    r = np.hypot((x-cx)/w, (z-cz)/d)
    # Retain neighbouring basalt fingers. The nearest prop roots need
    # clear water underneath, including the seahorse on the south bank.
    wobble = .09 * np.sin(x * .78 + z * .51) + .06 * np.cos(z * 1.7)
    cap = -3.35 + 10 * np.maximum(0, r + wobble - .41)
    y = np.where((vegetation > .14) | (r < .48) | (cx == 15), np.minimum(y, cap), y)
  # A submerged skirt laps under the high-resolution site on all four sides.
  edge = np.maximum(abs(x)-60, abs(z+40)-56)
  y = np.minimum(y, -4.6 + 2.8 * np.maximum(0, edge+2.4))
  faces = Delaunay(np.column_stack((x,z))).simplices[:, ::-1]
  faces = faces[edge[faces].max(axis=1) > -2.1]
  # Restrict hull triangles to the measured field (Delaunay also
  # connects distant points along the slightly irregular outer edge).
  faces = faces[(np.ptp(x[faces], axis=1) < 40) & (np.ptp(z[faces], axis=1) < 40)]
  vertices = np.column_stack((x,y,z))
  a,b,c = vertices[faces].transpose(1,0,2)
  normal = np.cross(b-a,c-a)
  normal /= np.maximum(1.e-9, np.linalg.norm(normal,axis=1)[:,None])
  normals = np.zeros_like(vertices)
  for i in range(3):
    np.add.at(normals, faces[:,i], normal)
  normals /= np.maximum(1.e-9,np.linalg.norm(normals,axis=1)[:,None])
  # Isolate the outer reef so an underwater viewer can skip it entirely.
  # Pack with the same coordinate scale on each side of every shared edge.
  pack = Pack()
  radius = np.maximum(abs(x), abs(z))[faces].mean(axis=1)
  regions = {'inner': radius < 108, 'shelf': (radius >= 108) & (radius < 310), 'reef': radius >= 310}
  cover = np.where(surf > .08, -surf, vegetation)
  for name, mask in regions.items():
    f = faces[mask]
    used, idx = np.unique(f.ravel(), return_inverse=True)
    pack.add(name, vertices[used], idx.reshape(-1,3), normals[used], np.round(cover[used]*100),
             bounds=([-1050., -28., -1050.], [1050., 5., 1050.]))
  pack.save(Path(__file__).resolve().parents[2] / 'apps/gal/public/models/coast.bin')


if __name__ == '__main__':
  build(sys.argv[1])

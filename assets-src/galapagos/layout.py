"""Where the lava, the water and the mangroves are at Los Túneles (Cabo Rosa, Isabela), from satellite imagery.

The imagery is Esri World Imagery at zoom 17 (about 1.19 m a pixel at this latitude): fetch the tiles with
`fetch-tiles.sh` into a work dir; they are a reference only and are not committed. Each pixel is sorted by its colour
(lava: grey-brown; water: dark or teal; mangrove: green with little blue), then cleaned up. Finer shapes than a pixel
come later (site_tuneles.py), at the sizes measured in drone photos.
"""
import glob
import math
from pathlib import Path

import numpy as np

Z = 17
# The landing on the lava, where the walk starts (OSM node "Los Tuneles", end of the boat route).
LANDING = (-1.04571, -91.16660)


def tile_xy(lat, lon, z=Z):
  n = 2 ** z
  x = (lon + 180) / 360 * n
  y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
  return x, y


def metres_per_pixel(lat, z=Z):
  return 40075016.686 * math.cos(math.radians(lat)) / (256 * 2 ** z)


def mosaic(tiles):
  """All the tiles in `tiles` as one image (float RGB 0..1), and the tile coordinates of its top-left corner."""
  from PIL import Image
  files = glob.glob(str(Path(tiles) / f'{Z}_*_*.jpg'))
  xs = sorted({int(Path(f).stem.split('_')[1]) for f in files})
  ys = sorted({int(Path(f).stem.split('_')[2]) for f in files})
  im = np.zeros((256 * (ys[-1] - ys[0] + 1), 256 * (xs[-1] - xs[0] + 1), 3), np.float32)
  for f in files:
    _, x, y = (int(a) for a in Path(f).stem.split('_'))
    im[256 * (y - ys[0]):256 * (y - ys[0] + 1), 256 * (x - xs[0]):256 * (x - xs[0] + 1)] = np.asarray(Image.open(f).convert('RGB'), np.float32) / 255
  return im, (xs[0], ys[0])


def classify(im):
  """0 water, 1 lava, 2 mangrove, per pixel."""
  from scipy.ndimage import binary_closing, binary_opening, gaussian_filter, label
  im = np.stack([gaussian_filter(im[..., k], 0.6) for k in range(3)], -1)
  r, g, b = im[..., 0], im[..., 1], im[..., 2]
  lum = (r + g + b) / 3
  d, e = g - r, g - b
  mang = (e > 0.07) & (d > 0.07)
  lava = (d < 0.06) & (lum > 0.17) & ~mang
  mang = binary_opening(mang, iterations=1)
  lava = binary_closing(binary_opening(lava, iterations=1), iterations=1)
  # Specks of one or two pixels are glints or shadows, not islets.
  lab, n = label(lava)
  sizes = np.bincount(lab.ravel())
  lava &= sizes[lab] >= 3
  out = np.zeros(lava.shape, np.int8)
  out[lava] = 1
  out[mang & ~lava] = 2
  return out


def window(tiles, centre=LANDING, size=150.0, east=0.0, north=0.0):
  """The classes in a square `size` metres across round `centre` (moved `east`, `north` metres), as a soft field per
  class on the satellite's own pixels, and the metres a pixel."""
  im, (x0, y0) = mosaic(tiles)
  cls = classify(im)
  mpp = metres_per_pixel(centre[0])
  tx, ty = tile_xy(*centre)
  px = (tx - x0) * 256 + east / mpp
  py = (ty - y0) * 256 - north / mpp
  half = size / 2 / mpp
  i0, i1 = int(py - half) - 3, int(py + half) + 4
  j0, j1 = int(px - half) - 3, int(px + half) + 4
  # Metres east and north of the window's middle, for the corner pixel's centre.
  origin = ((j0 + 0.5 - px) * mpp, -(i0 + 0.5 - py) * mpp)
  return cls[i0:i1, j0:j1], mpp, origin, im[i0:i1, j0:j1]

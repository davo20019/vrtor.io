"""Build /hole's gas: the turbulence of the disk, as a picture of the logarithm of its density.

Across: the angle round the hole, once round (it wraps). Up: ln r from the disk's inner edge (3 rs) to its outer one
(12 rs). Eddies of every size, as round as each other in the gas (r dθ against dr), each size drawn out by the
Keplerian shear for about as long as such an eddy lives: so they trail, as filaments of every length. The app turns
the picture at each radius's own speed, which winds it further.

Run: python3 -I assets-src/hole/prepare_gas.py apps/hole/public/gas.jpg
"""
import sys
import numpy as np
from PIL import Image

W, H, PAD = 2048, 1024, 1536
L = np.log(4.0)
rng = np.random.default_rng(11)
m = np.fft.fftfreq(W, 1 / W)[None, :]                        # waves a turn
q = (np.fft.fftfreq(PAD, L / H) * 2 * np.pi)[:, None]        # radians in ln r


def eddies(lo, hi, shear, slope):
  """Gaussian noise with waves from lo to hi radians, isotropic, then sheared: θ falls by `shear` for each ln r."""
  k = np.hypot(m, q - m * shear)
  p = np.where(k > 0, np.maximum(k, 1e-6) ** -slope, 0) * np.exp(-(k / hi) ** 2) * (1 - np.exp(-(k / lo) ** 2))
  f = np.fft.ifft2(np.fft.fft2(rng.standard_normal((PAD, W))) * p).real
  return f / f.std()


def warp(f, dx, dy):
  yy, xx = np.mgrid[0:PAD, 0:W].astype(float)
  x, y = xx + dx, yy + dy
  x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
  fx, fy = x - x0, y - y0
  at = lambda j, i: f[j % PAD, i % W]
  return (at(y0, x0) * (1 - fx) + at(y0, x0 + 1) * fx) * (1 - fy) + (at(y0 + 1, x0) * (1 - fx) + at(y0 + 1, x0 + 1) * fx) * fy


big = 0.6 * eddies(2, 7, 3.0, 1.2) + 0.8 * eddies(3, 14, 5.0, 1.2)
mid = eddies(8, 40, 3.8, 1.3) + eddies(8, 40, 6.5, 1.3) + 0.7 * eddies(10, 50, 9.0, 1.3)
fine = eddies(30, 130, 3.0, 1.2) + eddies(30, 150, 5.5, 1.2)
big, mid, fine = (f / f.std() for f in (big, mid, fine))
# Patchy: the fine filaments are strong in some places and faint in others.
patchy = 1 / (1 + np.exp(-1.4 * eddies(2, 9, 2.5, 1.0)))
g = 0.8 * big + (0.5 + 0.8 * patchy) * mid + (0.08 + 0.4 * patchy * (1 / (1 + np.exp(-1.2 * mid)))) * fine
# The eddies stir each other: nothing runs quite along a circle.
g = warp(g, 10 * eddies(4, 18, 2.0, 1.3), 8 * eddies(4, 18, 2.0, 1.3))
g = (g - g.mean()) / g.std()
n = 0.5 + 0.5 * np.tanh(g / 2.2)
n = n[(PAD - H) // 2:(PAD + H) // 2]
Image.fromarray((n * 255 + 0.5).astype(np.uint8)).save(sys.argv[1], quality=88)

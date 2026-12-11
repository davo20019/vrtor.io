#!/usr/bin/env python3
"""Where the trees, palms and crops stand round the Colossi: scattered by chance where the satellite saw green, and along the
edge of the temple's ground as photographs show.   planting.py CACHE OUT.bin
Records of six int16: kind (0 palm, 1 tree, 2 crop, 3 far trees, 4 stone, 5 bush), east, north, up (dm), size (1/1000), turn (1/1000 rad)."""
import sys, numpy as np
from scipy.ndimage import gaussian_filter
CACHE, OUT = sys.argv[1:3]; rng = np.random.default_rng(1417)
a = np.load(f'{CACHE}/refl_near.npy') / 1e4; nd = (a[..., 1] - a[..., 0]) / (a[..., 1] + a[..., 0]); nd = gaussian_filter(nd, .6)
h = np.fromfile(sys.argv[3], '<i2').reshape(281, 281) / 10
def at(x, z): i = int((4096 - z) / 8); j = int((x + 4096) / 8); return nd[np.clip(i, 0, 1023), np.clip(j, 0, 1023)]
def up(x, z):
    r, c = np.clip((4200 - z) / 30, 0, 279.99), np.clip((x + 4200) / 30, 0, 279.99); i, j = int(r), int(c); u, v = r - i, c - j
    return (h[i, j] * (1 - v) + h[i, j + 1] * v) * (1 - u) + (h[i + 1, j] * (1 - v) + h[i + 1, j + 1] * v) * u
rec = []
def put(k, x, z, s, sink=.1): rec.append((k, x, z, up(x, z) - sink, s, rng.random() * 6.28))
# the edge of the temple's ground, north: trees, then palms among them (E, N from the statues)
edge = np.array([(95, 40), (48, 78), (-30, 122), (-112, 165), (-190, 208), (-262, 246), (-330, 270), (-380, 190), (-400, 130)], float)
def along(p, n, off, f):
    seg = np.hypot(*np.diff(p, axis=0).T); cum = np.r_[0, np.cumsum(seg)]
    for t in np.sort(rng.random(n)) * cum[-1]:
        k = min(np.searchsorted(cum, t, 'right') - 1, len(seg) - 1); u = (t - cum[k]) / seg[k]; q = p[k] * (1 - u) + p[k + 1] * u; d = (p[k + 1] - p[k]) / seg[k]; nrm = np.array([-d[1], d[0]])
        f(*(q + nrm * rng.normal() * off))
along(edge, 210, 11, lambda x, z: put(1, x, z, rng.uniform(.6, 1.35)))
along(edge, 34, 14, lambda x, z: put(0, x, z, rng.uniform(.75, 1.25)))
along(edge, 330, 10, lambda x, z: put(5, x, z, rng.uniform(.6, 1.5)))
# the road's side, south: fewer
road = np.array([(-420, 168), (-115, 24), (-20, -24)], float)
along(road, 30, 5, lambda x, z: put(1, x, z, rng.uniform(.6, 1.1)))
along(road, 14, 5, lambda x, z: put(0, x, z, rng.uniform(.8, 1.2)))
along(road, 40, 5, lambda x, z: put(5, x, z, rng.uniform(.5, 1.1)))
for x, z, s in ((-2, -47, 1.1), (-14, -42, .95), (-9, -54, 1.2), (62, 34, 1.0), (70, 22, .85)): put(0, x, z, s)
for x, z, s in ((78, 18, 1.2), (-24, -48, 1.3), (84, 6, 1.1), (70, -2, .9), (92, -10, 1.3), (60, -96, 1.2), (110, -40, 1.1)): put(1, x, z, s)
# fields: crops where it is green, up to 480 m; trees and palms where it is greenest
n = 0
while n < 900:
    r = 90 + 400 * rng.random() ** .8; t = rng.random() * 6.28; x, z = r * np.cos(t), r * np.sin(t)
    if at(x, z) > .03: put(2, x, z, rng.uniform(.8, 1.3), .05); n += 1
for k, n, lo, hi, g in ((1, 130, 120, 620, .05), (0, 70, 140, 700, .03), (3, 620, 450, 2600, .04), (0, 60, 600, 1500, .04)):
    m = 0
    while m < n:
        r = np.sqrt(lo * lo + (hi * hi - lo * lo) * rng.random()); t = rng.random() * 6.28; x, z = r * np.cos(t), r * np.sin(t)
        if at(x, z) > g and up(x, z) < 12: put(k, x, z, rng.uniform(.7, 1.3)); m += 1
# broken stones of the temple on the bare ground
for i in range(110):
    x, z = rng.uniform(-190, 20), 0; z = -.48 * x + rng.normal() * 22 + 18
    if np.hypot(x, z) < 22: continue
    rec.append((4, x, z, up(x, z) - .05, rng.uniform(.4, 1.5), rng.random() * 6.28))
r = np.array(rec); o = np.c_[r[:, 0], r[:, 1:4] * 10, r[:, 4:] * 1000].round().astype('<i2'); o.tofile(OUT)
print(len(o), np.bincount(o[:, 0]))

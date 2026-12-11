#!/usr/bin/env python3
"""The Theban plain and hills round the Colossi: heights from Copernicus GLO-30, colours from Sentinel-2 on 2 August 2026.
  terrain.py CACHE OUT        CACHE: where geo.py's dem_*.npy and refl_*.npy are; OUT: apps/ecl/public/land
Heights are metres over the statues' ground (76 m above the sea), as 16-bit decimetres, north row first. Colours are
reflectances, stored as their square root over 0.65."""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import median_filter, gaussian_filter
CACHE, OUT = sys.argv[1:3]; BASE = 76.0
for n, half, step in (('near', 4200, 30), ('far', 30000, 300)):
    h = np.load(f'{CACHE}/dem_{n}.npy') - BASE; m = h.shape[0]
    # the model includes trees and houses: the plain is put back to the ground under them
    low = gaussian_filter(h, 6 if n == 'near' else 1) < 14
    if n == 'near':
        g = gaussian_filter(median_filter(np.minimum(h, 12), 7), 2); h = np.where(low, g, h)
        k = np.clip((gaussian_filter(h, 2) - 8) / 10, 0, 1); h = h * k + gaussian_filter(h, 1.2) * (1 - k)
        y, x = np.mgrid[0:m, 0:m]; d = np.hypot((x - m // 2) * step, (y - m // 2) * step); t = np.clip((d - 130) / 260, 0, 1); t = t * t * (3 - 2 * t); h = h * t + 0 * (1 - t)
    print(n, h.shape, h.min(), h.max()); (np.round(h * 10).astype('<i2')).tofile(f'{OUT}/{n}.bin')
# the hills behind the statues, 20 m apart; their cliffs, which 30 m heights round off, are sharpened and fluted by guess
from scipy.ndimage import map_coordinates
rng = np.random.default_rng(3); hn = np.fromfile(f'{OUT}/near.bin', '<i2').reshape(281, 281) / 10
xx, zz = np.meshgrid(-3900 + np.arange(211) * 20., 3900 - np.arange(241) * 20.); P = [(4200 - zz) / 30, (xx + 4200) / 30]
h = map_coordinates(hn, P, order=3); sm = map_coordinates(gaussian_filter(hn, 2.2), P, order=3)
gz, gx = np.gradient(sm, 20.); slope = np.hypot(gx, gz)
def noise(w): q = gaussian_filter(rng.normal(size=h.shape), w / 20); return q / q.std()
ridge = lambda w: 1 - np.abs(noise(w)) * .9
flute = ridge(62) * 9 + ridge(34) * 4.5 + ridge(120) * 8 - 12
k = np.clip((h - 22) / 45, 0, 1) * np.clip(slope / .42, 0, 1)
bed = 52.; b = (h + 9 * noise(260)) / bed; f = b - np.floor(b)
step = bed * (np.clip((f - .36) / .30, 0, 1) - f)          # in each bed, a gentle foot, a cliff, a ledge
edge = np.clip(np.minimum.reduce([np.arange(211)[None, :].repeat(241, 0), 210 - np.arange(211)[None, :].repeat(241, 0), np.arange(241)[:, None].repeat(211, 1), 240 - np.arange(241)[:, None].repeat(211, 1)]) / 6, 0, 1)
h2 = h + edge * k * (.62 * step + .95 * flute)
print('hill', h2.min(), h2.max()); np.round(h2 * 10).astype('<i2').tofile(f'{OUT}/hill.bin')
for n, px in (('near', 1024), ('far', 1024)):
    a = np.load(f'{CACHE}/refl_{n}.npy') / 1e4
    if n == 'near':    # a little sharper than its 10 m, as the eye would have it
        a = a + .7 * (a - gaussian_filter(a, (1.2, 1.2, 0)))
    v = np.sqrt(np.clip(a / .65, 0, 1)); im = Image.fromarray((v * 255).astype(np.uint8))
    if im.size[0] != px: im = im.resize((px, px), Image.LANCZOS)
    im.save(f'{OUT}/{n}.webp', quality=88, method=6)

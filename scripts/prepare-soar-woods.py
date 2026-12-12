"""Estimate crowns from the SWISSIMAGE cache left by prepare-soar-lauterbrunnen.py.
Run with numpy, Pillow and scipy. Positions and colours follow the aerial photos.
Sizes and species are illustrative. See apps/soar/public/CREDITS.md.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage as nd

out = Path(__file__).resolve().parents[1] / 'apps/soar/public/terrain'
cache = Path.home() / 'vrtor-data/lauterbrunnen-cache'


def crowns(index):
    i, j = index % 12, index // 12
    name = f't{i:02d}{j:02d}'
    height = np.fromfile(out / 'tiles' / f'{name}.bin', '<u2').reshape(257, 257) * .1
    if height.min() > 2170:
        return np.empty((0, 5), dtype=int)
    rng = np.random.default_rng(index)
    # One metre pixels, rows from south to north like the height grid.
    photo = Image.open(cache / f'{name}.jpg').convert('RGB').resize((1000, 1000), Image.Resampling.BOX)
    r, g, b = np.asarray(photo, np.float32)[::-1].transpose(2, 0, 1)
    lum = .3*r + .59*g + .11*b
    mean = nd.uniform_filter(lum, 7)
    contrast = np.sqrt(np.maximum(0, nd.uniform_filter(lum**2, 7) - mean**2))
    # Dark, uneven foliage. Avoid smooth pastures, grey roofs and blue shadows.
    leaf = (g > r*1.025) & (g > b*1.08) & (g > 24) & (g < 112)
    wood = (nd.uniform_filter(leaf.astype('f'), 5) > .52) & (mean < 84) & (contrast > 5)
    depth = nd.distance_transform_edt(wood)
    score = np.minimum(depth, 3) + .046*(nd.gaussian_filter(lum, 1) - mean) + rng.random(lum.shape)*.5
    z, x = np.where((score == nd.maximum_filter(score, 9)) & (depth >= 1.5) & leaf)
    # Keep roots off cliffs and shorten the last trees near the timberline.
    at = (np.rint((z+.5)*.256).astype(int), np.rint((x+.5)*.256).astype(int))
    slope = np.hypot(*np.gradient(height, 1000/256))[at]
    h = height[at]
    keep = (slope < 1.22) & (h < 2170)
    x, z, h = x[keep], z[keep], h[keep]
    pine = (h > 1300) | (b[z, x] > .64*g[z, x]) | (mean[z, x] < 53)
    radius = np.clip(depth[z, x]+1, 2.5, 4.6)*rng.uniform(.76, 1.12, len(x))*np.clip((2260-h)/380, .38, 1)
    tone = np.clip(.57*mean[z, x] + .43*g[z, x], 35, 105)
    # Group into 125 m squares. Four bytes per tree, local east, north, brightness and radius in cm/4 + species bit.
    square = (j*8 + z//125)*96 + i*8 + x//125
    return np.stack([square, x%125, z%125, tone, np.minimum(127, radius*25) + pine*128], axis=1).astype(int)


with ThreadPoolExecutor(4) as pool:
    trees = np.concatenate(list(pool.map(crowns, range(144))))
counts = np.bincount(trees[:, 0], minlength=96*96)
offsets = np.concatenate([[0], counts.cumsum()]).astype('<u4')
records = trees[np.argsort(trees[:, 0], kind='stable'), 1:].astype('u1')
(out / 'woods.bin').write_bytes(offsets.tobytes() + records.tobytes())
print(len(records), 'trees, densest square', counts.max())

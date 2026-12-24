"""Waxed oak parquet for museum floors (packages/nature/src/parquet.webp, 2 m a repeat): python3 assets-src/nature/parquet.py
Every board is its own piece of Poly Haven's oak_veneer_01 (CC0, from apps/rms), turned end for end or not, a little lighter
or redder than its neighbours; joints only a little darker than the boards, so that they don't sparkle in a headset."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
ROOT = Path(__file__).resolve().parents[2]
rng = np.random.default_rng(4)
S, ROWS = 1024, 20
oak = np.asarray(Image.open(ROOT / 'apps/rms/public/tex/oak.webp').convert('RGB')).astype(float).transpose(1, 0, 2)
edges = np.linspace(0, S, ROWS + 1).astype(int); out = np.zeros((S, S, 3))
for r in range(ROWS):
    h = edges[r + 1] - edges[r]; cuts = [0]
    while cuts[-1] < S: cuts.append(cuts[-1] + int(rng.integers(240, 430)))
    cuts[-1] = S; shift = int(rng.integers(S))
    if len(cuts) > 2 and cuts[-1] - cuts[-2] < 130: cuts.pop(-2)
    row = np.zeros((h, S, 3))
    for a, b in zip(cuts, cuts[1:]):
        y, x = int(rng.integers(S - h)), int(rng.integers(S)); p = np.roll(oak, -x, 1)[y:y + h, :b - a]
        if rng.random() < .5: p = p[:, ::-1]
        if rng.random() < .5: p = p[::-1]
        m = p.mean((0, 1)); p = m + (p - m) * 1.25
        p = p * rng.uniform(.76, 1.10) * np.array([1, rng.uniform(.95, 1.02), rng.uniform(.86, 1.04)])
        p[0] *= .62; p[-1] *= .78; p[:, 0] *= .62; p[:, -1] *= .78
        row[:, a:b] = p
    out[edges[r]:edges[r + 1]] = np.roll(row, shift, 1)
wear = ndimage.gaussian_filter(rng.normal(size=(S, S)), 90, mode='wrap'); wear /= wear.std()
out *= (1 + .035 * wear)[..., None]
l = out.mean(2, keepdims=True); out = (l + (out - l) * .78) * .80                      # old wax: browner and duller than new oak
Image.fromarray(out.clip(0, 255).astype('uint8')).save(ROOT / 'packages/nature/src/parquet.webp', quality=84)

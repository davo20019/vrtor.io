"""Crumpled foil, as slopes: a tile that repeats, baked so that a graphics card can shrink it cleanly (creases worked out in the
shader sparkle far off). Red and green: the slope along and up the tile, -1.28 to 1.28. Blue: the mean of their squares, which as
the tile shrinks says how rough what's inside a pixel is.
    python foil.py ../../apps/taurus/public/foil.webp
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

N, WIDE = 512, 1.28
rng = np.random.default_rng(17)
y, x = np.mgrid[0:N, 0:N] / N


def wavy(freq, amp):
    """A smooth repeating wobble."""
    f = np.zeros((N, N))
    for _ in range(5):
        a, b = rng.integers(-freq, freq + 1, 2)
        f += np.sin(2 * np.pi * (a * x + b * y) + rng.uniform(0, 6.28))
    return amp * f / 5


def facets(nx, ny, tilt, curve, soft):
    """Flat faces between creases: nx by ny of them, each tipped its own way and a little curved."""
    p = np.stack(np.meshgrid(np.arange(nx), np.arange(ny)), -1).reshape(-1, 2) + rng.uniform(0.05, 0.95, (nx * ny, 2))
    t = rng.normal(0, tilt, (nx * ny, 2)).clip(-2 * tilt, 2 * tilt)
    all_p = np.concatenate([p + [i * nx, j * ny] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    q = np.stack([((x + wavy(4, 0.012)) * nx), ((y + wavy(4, 0.012)) * ny)], -1)
    _, k = cKDTree(all_p).query(q)
    off = q - all_p[k]
    s = t[k % (nx * ny)] - off * curve
    return np.stack([gaussian_filter(s[..., c], soft, mode='wrap') for c in (0, 1)], -1)


def creased(fx, fy, steep, seed):
    """Sheets folded along wandering lines: smooth between the folds, sharp at them."""
    r = np.random.default_rng(seed)
    f = np.zeros((N, N), complex)
    ky, kx = np.meshgrid(np.fft.fftfreq(N, 1 / N), np.fft.fftfreq(N, 1 / N), indexing='ij')
    band = np.exp(-((np.hypot(kx / fx, ky / fy) - 1) / 0.32) ** 2)
    f = np.fft.ifft2(np.fft.fft2(r.normal(size=(N, N))) * band).real
    h = np.abs(f / f.std())
    g = np.stack([np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0)], -1) * N / 2
    g /= np.sqrt((g ** 2).sum(-1).mean())
    return np.stack([gaussian_filter(g[..., c] * steep, 0.8, mode='wrap') for c in (0, 1)], -1)


# Long creases that mostly run up and down, smaller ones across them, and the finest.
s = creased(5, 2.2, 0.30, 1) + creased(11, 7, 0.26, 2) + creased(24, 20, 0.20, 3) + facets(31, 23, 0.13, 0.15, 0.8)
s = s.clip(-WIDE * 0.98, WIDE * 0.98)
sq = (s ** 2).sum(-1)
img = np.stack([s[..., 0] / WIDE * 0.5 + 0.5, s[..., 1] / WIDE * 0.5 + 0.5, (sq / (2 * WIDE * WIDE)) ], -1)
a = np.round(img * 255)
Image.fromarray(a.clip(0, 255).astype('uint8')).save(sys.argv[1], lossless=True, method=6)
print('rms slope', np.sqrt(sq.mean()))

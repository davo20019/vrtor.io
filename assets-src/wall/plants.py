"""Drawn canopy and paving for the wall: a canopy detail tile, a paving tile whose surface is a rock scan (Poly Haven, CC0).
Run: uv run --with numpy --with scipy --with pillow assets-src/wall/plants.py"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageDraw
out = Path(__file__).resolve().parents[2] / 'apps/wall/public/tex'; rng = np.random.default_rng(3)
# Canopy: tree crowns from above, centred on grey 128 so it multiplies the satellite colour.
N = 1024; yy, xx = np.mgrid[0:N, 0:N]; h = np.zeros((N, N))
for _ in range(1500):
    cx, cy, r = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(11, 30)
    dx = (xx - cx + N / 2) % N - N / 2; dy = (yy - cy + N / 2) % N - N / 2
    m = (np.abs(dx) < r) & (np.abs(dy) < r); h[m] = np.maximum(h[m], (np.sqrt(np.clip(1 - (dx[m] ** 2 + dy[m] ** 2) / r ** 2, 0, 1)) * r))
lum = gaussian_filter(np.roll(h, 2, 1) - np.roll(h, -2, 1) + np.roll(h, -2, 0) - np.roll(h, 2, 0), 1, mode='wrap') * -2.2 + gaussian_filter(h, 1.5, mode='wrap') * 2.6 + rng.standard_normal((N, N)) * 7
lum = np.clip(128 + (lum - lum.mean()), 25, 235).astype(np.uint8)
# As Babylon's detail map reads it: red the tint, green and alpha a flat normal, blue the roughness.
flat = np.full_like(lum, 128)
Image.fromarray(np.dstack([lum, flat, flat, flat]), 'RGBA').save(out / 'canopy.png', optimize=True)
# Paving: square floor bricks (0.4 m), worn, with lime and earth in the joints; 3.2 m tile.
P = 1024; n = lambda s: (lambda v: v / v.std())(gaussian_filter(rng.standard_normal((P, P)), s, mode='wrap'))
f, m, b, w = n(1), n(6), n(36), n(10); y, x = np.mgrid[0:P, 0:P].astype(float); c = P / 8
r = np.floor(((y + w * 2) % P) / c).astype(int) % 8; xs = (x + w * 2 + (r % 2) * c / 2) % P; q = np.floor(xs / c).astype(int) % 8
e = np.minimum(np.minimum(xs % c, c - xs % c), np.minimum(((y + w * 2) % P) % c, c - ((y + w * 2) % P) % c))
j = 1 / (1 + np.exp((e - 4 - m * 2) / 1.8)); tone = rng.uniform(.82, 1.1, (8, 8))[r, q]
def scan(k, seed):
    a = np.asarray(Image.open(Path(__file__).resolve().parents[2] / 'apps/mpc/public/materials/site-rock-albedo.jpg').convert('L').resize((P // k, P // k), Image.LANCZOS)).astype(float)
    a = a / gaussian_filter(a, P / k / 14, mode='wrap'); return np.tile(np.roll(a, seed * 97, (0, 1)), (k, k))
real = scan(1, 1) * .5 + scan(2, 2) * .5
stone = np.array([172, 163, 144]) * (tone * (1 + .05 * f + .07 * m))[..., None]; earth = np.array([148, 135, 112]) * (1 + .07 * f + .08 * m)[..., None]
k = np.clip((b - .55) * 1.6 + m * .25, 0, 1)[..., None]
img = (stone * (1 - j[..., None]) + np.array([190, 183, 168]) * j[..., None]) * (1 - k) + earth * k
img *= (real ** 1.7)[..., None] * (1 + .05 * b)[..., None]
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(out / 'paving_albedo.jpg', quality=86)
hh = (1 - j) * 5 * (1 - k[..., 0]) + f * .4 + m * 1.2 + (real - 1) * 12; gx = (np.roll(hh, -1, 1) - np.roll(hh, 1, 1)) * .4; gy = (np.roll(hh, -1, 0) - np.roll(hh, 1, 0)) * .4
v = np.dstack([-gx, gy, np.ones_like(hh)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
Image.fromarray(((v * .5 + .5) * 255).astype(np.uint8)).save(out / 'paving_normal.jpg', quality=90)

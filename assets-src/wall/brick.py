"""Brick for the generated wall: stretcher-bond Ming brick in lime mortar, weathered: eroded and missing bricks,
cracks that follow the joints, lime runs, lichen. 16 bricks by 32 courses, 6.16 x 3.52 m, tiling. Its mean colour is
set to the sunlit wall measured in photographs of Huanghuacheng (about 140 122 105; Wikimedia Commons, Johannes
Boeckh); no photograph is copied. Run: uv run --with numpy --with scipy --with pillow assets-src/wall/brick.py"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageDraw
out = Path(__file__).resolve().parents[2] / 'apps/wall/public/tex'
W, H, NX, NY = 4096, 2048, 16, 32
rng = np.random.default_rng(7)
def noise(s, sy=None):
    n = gaussian_filter(rng.standard_normal((H, W)).astype(np.float32), (sy or s, s), mode='wrap'); return n / n.std()
fine, grit, mid, big, warp = noise(.8), noise(2), noise(6), noise(60), noise(11)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); ch, bw = H / NY, W / NX
Y = (yy + warp * 1.6) % H; row = (Y / ch).astype(int) % NY
X = (xx + warp * 2.4 + (row % 2) * bw / 2) % W; col = (X / bw).astype(int) % NX
dx, dy = X % bw, Y % ch
wear = rng.beta(1.3, 5, (NY, NX))                          # how eroded each brick is
edge = np.minimum(np.minimum(dx, bw - dx), np.minimum(dy, ch - dy)) - wear[row, col] * (5 + 4 * mid)
joint = 1 / (1 + np.exp(np.clip((edge - 6 - mid * 1.4) / 1.5, -30, 30)))
def scan(k, seed):
    """Poly Haven's rock_boulder_dry (CC0, as Machu Picchu has it) as a surface: 1 on average, everywhere. k photographs across."""
    a = Image.open(Path(__file__).resolve().parents[2] / 'apps/mpc/public/materials/site-rock-albedo.jpg').convert('L')
    n = W // k; a = np.asarray(a.resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
    a = a / gaussian_filter(a, n / 14, mode='wrap')
    return np.tile(np.roll(a, seed * 97, (0, 1)), (H // n + 1, k))[:H, :W]
tones = np.array([[150, 126, 99], [166, 143, 114], [132, 108, 84], [122, 108, 92], [176, 157, 130], [140, 127, 110], [152, 116, 88]], np.float32)
c = (tones[rng.integers(0, 7, (NY, NX))] * rng.uniform(.82, 1.12, (NY, NX, 1)).astype(np.float32))[row, col]
# Each brick is its own piece of clay, but they came out of the same kilns: nearly one colour, with a few burnt or pale.
c = c * .5 + tones.mean(0) * .5
stone = scan(4, 1) * .5 + scan(8, 2) * .5
c = c * (stone ** 1.5)[..., None]; h_scan = (stone - 1) * 9
c = c * (1 + .06 * grit + .06 * mid + .05 * big + .03 * fine)[..., None]
h = (1 - joint) * 7 + grit * .7 + mid * 1.2 + rng.uniform(-1.6, 1.6, (NY, NX))[row, col] + h_scan
pit = np.clip((mid + grit * .5 - 1.5) * .8, 0, 1) * (1 - joint)
c *= (1 - .38 * pit)[..., None]; h -= pit * 4
mortar = np.array([186, 175, 156], np.float32) * (scan(8, 3) ** 1.3)[..., None] * (1 + .1 * big[..., None]) * (1 + .06 * grit + .06 * mid)[..., None]
gone = np.clip(noise(5) - .9, 0, 1) * joint                # mortar fallen out
img = c * (1 - joint[..., None]) + mortar * joint[..., None]
img *= (1 - .62 * gone)[..., None]; h -= gone * 7
miss = rng.random((NY, NX)) < .008; hole = miss[row, col] * np.clip((edge - 3) / 5, 0, 1)
img = img * (1 - hole[..., None]) + np.array([46, 39, 32]) * hole[..., None]; h -= hole * 34
# Cracks: down the wall, stepping along the joints, widening and closing.
ci = Image.new('L', (W, H)); d = ImageDraw.Draw(ci)
for x0, y0, n in ((700, 60, 24), (2550, 500, 19), (3500, 1000, 13)):
    x, y, w = x0, y0, 3.0
    for _ in range(n * 4):
        nx, ny = x + rng.normal(0, 15), y + ch / 4; w = np.clip(w + rng.normal(0, 1.6), 2, 13)
        d.line([x, y, nx, ny], fill=255, width=int(w)); x, y = nx, ny
crack = np.clip(gaussian_filter(np.asarray(ci, np.float32) / 255, 1.2) * 1.5, 0, 1)
crack = np.clip(crack * (1 + .4 * grit), 0, 1)
img = img * (1 - .84 * crack[..., None]) + np.array([38, 32, 26]) * .84 * crack[..., None]; h -= crack * 26
lime = np.clip(noise(9, 70) - 1.35, 0, 1)[..., None] * .5; img = img * (1 - lime) + np.array([205, 199, 186]) * lime
lich = np.clip(noise(13) + grit * .25 - 1.75, 0, 1)[..., None] * .75; img = img * (1 - lich) + np.array([74, 72, 60]) * lich
img *= np.array([152, 132, 112]) / img.reshape(-1, 3).mean(0)
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(out / 'brick_albedo.jpg', quality=82)
g = gaussian_filter(h, .7, mode='wrap'); gx = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) * .45; gy = (np.roll(g, -1, 0) - np.roll(g, 1, 0)) * .45
n = np.dstack([-gx, gy, np.ones_like(g)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).save(out / 'brick_normal.jpg', quality=84)

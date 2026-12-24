"""A tuft of grass seen from the side (packages/nature/src/grass.webp): python3 assets-src/nature/grass.py
The blades' shapes are drawn (long tapers that bend over by their own weight); their colours are pixels of Poly Haven's
leafy_grass photograph (CC0), with some of last year's straw among them. Bled past its edges so mipmaps don't darken."""
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
ROOT = Path(__file__).resolve().parents[2]
rng = np.random.default_rng(9)
N, K = 512, 2
photo = np.asarray(Image.open(ROOT / 'packages/nature/src/turf.webp').convert('RGB')).reshape(-1, 3).astype(float)
lum = photo.mean(1); GREEN = np.array([104, 118, 62]) / 128                 # turf.webp is kept colourless: the green of spring grass in the sun
photo = (photo[(lum > np.percentile(lum, 45)) & (lum < np.percentile(lum, 92))]) * GREEN * 128 / photo.mean()
im = Image.new('RGBA', (N * K, N * K)); d = ImageDraw.Draw(im)
blades = 150
for b in range(blades):
    depth = b / blades                                   # the back ones first, and darker
    x = N * K * (.5 + rng.normal(0, .085)); y = N * K * .995
    length = N * K * rng.uniform(.38, .93) * (1 - .15 * depth); lean = rng.normal(0, .30) + (x / (N * K) - .5) * 1.6
    droop = rng.uniform(.3, 1.5) * np.sign(lean); w0 = rng.uniform(7, 13); steps = 26
    c = photo[rng.integers(len(photo))] * (.62 + .55 * depth)
    if rng.random() < .22: c = np.array([150, 132, 84]) * rng.uniform(.7, 1.05)
    left, right = [], []; a = lean * .5
    for i in range(steps + 1):
        t = i / steps; w = w0 * (1 - t ** 2.2) * .5 + .8
        nx, ny = math.cos(a), math.sin(a)
        left.append((x - nx * w, y - ny * w)); right.append((x + nx * w, y + ny * w))
        x += math.sin(a) * length / steps; y -= math.cos(a) * length / steps; a += droop * t * 2.2 / steps
    for i in range(steps):
        l = .55 + .55 * min(1, i / steps * 1.8)          # dark at the root, where the others shade it
        f = lambda k: tuple(int(min(255, v * l * k)) for v in c) + (255,)
        mid = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(left[i:i + 2], right[i:i + 2])]
        d.polygon([left[i], mid[0], mid[1], left[i + 1]], fill=f(.86)); d.polygon([mid[0], right[i], right[i + 1], mid[1]], fill=f(1.1))
im = im.resize((N, N), Image.LANCZOS)
a = np.asarray(im).astype(float); al = a[..., 3]
ij = ndimage.distance_transform_edt(al < 200, return_distances=False, return_indices=True)
rgb = a[..., :3][ij[0], ij[1]]
Image.fromarray(np.dstack([rgb, al]).clip(0, 255).astype('uint8')).save(ROOT / 'packages/nature/src/grass.webp', quality=86, exact=True)

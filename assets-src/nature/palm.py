"""One side of a date palm's frond (packages/nature/src/palm.webp): the rib along the foot, leaflets standing off it, each a
folded blade that tapers to a point and catches the light on one half. Drawn, from photographs of Phoenix dactylifera:
grey-green, crowded, uneven, the tips dry. python3 assets-src/nature/palm.py"""
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
ROOT = Path(__file__).resolve().parents[2]
rng = np.random.default_rng(12); W, H, K = 1024, 512, 2
im = Image.new('RGBA', (W * K, H * K)); d = ImageDraw.Draw(im)
order = rng.permutation(118)
for k in order:
    u = (16 + k * 8.1 + rng.uniform(-3, 3)) * K; t = u / (W * K)
    L = H * K * (.50 + .46 * math.sin(math.pi * min(1, max(0, (t - .02) / .98))) ** .6) * rng.uniform(.82, 1.0)
    lean = rng.uniform(.30, .62) + .35 * t; w = rng.uniform(5.5, 9) * K * .5; bend = rng.uniform(-.1, .25)
    c = np.array([104, 116, 76]) * rng.uniform(.60, 1.12); tip = np.array([150, 136, 92]) * rng.uniform(.8, 1.05); N = 18; pts = []
    for i in range(N + 1):
        s = i / N; a = lean + bend * s; pts.append((u + math.sin(a) * L * s * .8, H * K - 4 - L * s, w * min(1, .5 + s * 3) * (1 - s ** 2.4) + .6))
    for i in range(N):
        s = i / N; col = c * (1 - max(0, s - .78) / .22) + tip * (max(0, s - .78) / .22); col = col * (.62 + .45 * min(1, s * 2.2))
        (x0, y0, w0), (x1, y1, w1) = pts[i], pts[i + 1]
        d.polygon([(x0 - w0, y0), (x0, y0), (x1, y1), (x1 - w1, y1)], fill=tuple(int(v) for v in np.clip(col * .80, 0, 255)) + (255,))
        d.polygon([(x0, y0), (x0 + w0, y0), (x1 + w1, y1), (x1, y1)], fill=tuple(int(v) for v in np.clip(col * 1.16, 0, 255)) + (255,))
d.rectangle([0, H * K - 14, W * K, H * K], fill=(122, 118, 78, 255))
a = np.asarray(im.resize((W, H), Image.LANCZOS)).astype(float); al = a[..., 3]
ij = ndimage.distance_transform_edt(al < 200, return_distances=False, return_indices=True)
Image.fromarray(np.dstack([a[..., :3][ij[0], ij[1]], al]).clip(0, 255).astype('uint8')).save(ROOT / 'packages/nature/src/palm.webp', quality=84, exact=True)

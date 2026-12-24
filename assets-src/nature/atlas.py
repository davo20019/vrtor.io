"""The leaf atlas every place's trees and shrubs wear (packages/nature/src/plants.webp): python3 assets-src/nature/atlas.py

Six 512 px cells, 3 x 2. The leaves are photographs: ambientCG's LeafSet022 (CC0), one flat-lit spray laid many times over
itself as leaves lie on a branch, those behind in the shade of those in front. The conifer fronds are drawn, scale by
scale. The bark is Poly Haven's (CC0).
   0 leaf cluster  1 looser cluster  2 cypress frond
   3 dense leaves  4 dense cypress   5 bark           (3 to 5 opaque)
"""
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
rng = np.random.default_rng(5)
C = 512
spray = Image.open(ROOT / 'apps/pomp/public/tex/leaf_shrub_albedo.png').convert('RGBA')
spray = spray.crop(spray.getbbox())
# Taken flat and close under studio light, the leaves are far greener than any tree is in the sun.
_a = np.asarray(spray).astype(np.float32)
_l = _a[..., :3] @ np.array([.3, .59, .11], np.float32)
_a[..., :3] = np.clip((_l[..., None] + (_a[..., :3] - _l[..., None]) * .56) * np.array([1.08, 1.0, .98]), 0, 255)
spray = Image.fromarray(_a.astype(np.uint8))


def lay(canvas, piece, x, y, size, turn, light):
    k = size / max(piece.size)
    p = piece.resize((max(1, int(piece.width * k)), max(1, int(piece.height * k))), Image.LANCZOS).rotate(turn, Image.BICUBIC, expand=True)
    a = np.asarray(p).astype(np.float32)
    a[..., :3] = np.clip(a[..., :3] * light, 0, 255)
    p = Image.fromarray(a.astype(np.uint8))
    canvas.alpha_composite(p, (max(0, int(x - p.width / 2)), max(0, int(y - p.height / 2))))


def shade(im, r, k):
    """What lies under gets darker near what lies over it."""
    a = np.asarray(im).astype(np.float32)
    s = ndimage.gaussian_filter(a[..., 3], r) / 255
    a[..., :3] *= (1 - k * s)[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def cluster(n, reach, size, layers=5):
    im = Image.new('RGBA', (C, C))
    for layer in range(layers):
        im = shade(im, 9, 0.2)
        out = 1 - 0.13 * layer
        for i in range(n):
            a = (i + rng.uniform(-.4, .4)) / n * math.tau + layer
            r = reach * out * rng.uniform(.35, 1)
            # The spray's stem is at its foot: it points out from the middle.
            lay(im, spray, C / 2 + math.cos(a) * r, C / 2 + math.sin(a) * r, size * rng.uniform(.8, 1.15), -math.degrees(a) - 90 + rng.uniform(-35, 35), rng.uniform(.8, 1.25))
    return im


def frond(d, x, y, angle, length, depth, light):
    """A cypress spray: a stem that forks both ways, the last twigs thin and ragged."""
    n = max(4, int(length / 9))
    bend = rng.uniform(-.5, .5)
    px, py = x, y
    for i in range(1, n + 1):
        t = i / n
        a = angle + bend * t
        qx, qy = px + math.cos(a) * length / n, py - math.sin(a) * length / n
        l = light * rng.uniform(.6, 1.35) * (.7 + .6 * t)
        d.line((px, py, qx, qy), fill=(min(255, int(82 * l)), min(255, int(96 * l)), min(255, int(58 * l)), 255), width=max(2, int((5 if depth else 6) * (1 - .55 * t))))
        if depth and t < .97:
            for s in (-1, 1):
                if rng.random() < .85:
                    frond(d, qx, qy, a + s * rng.uniform(.35, .75), length * (.36 if depth > 1 else .34) * (1.05 - t * .7) * rng.uniform(.6, 1.3), depth - 1, light * rng.uniform(.75, 1.25))
        px, py = qx, qy


def fronds(n=7, spread=.2, reach=(430, 700)):
    """Drawn at twice the size, then halved."""
    im = Image.new('RGBA', (C * 2, C * 2))
    for layer, k in enumerate((.55, .75, .95, 1.15)):
        im = shade(im, 10, .22)
        d = ImageDraw.Draw(im)
        for i in range(n):
            o = i - (n - 1) / 2
            frond(d, C + o * 50 + rng.uniform(-30, 30), 2 * C - 50 - rng.uniform(0, 160), math.pi / 2 - o * spread * .5 + rng.uniform(-.12, .12), rng.uniform(*reach) * (1 - .06 * abs(o)) * (1 - .1 * layer), 2, k)
    return im.resize((C, C), Image.LANCZOS)


def dense(piece, n, size, dark):
    """Opaque, and it repeats: laid over the edges on both sides."""
    im = Image.new('RGBA', (C * 3, C * 3), dark + (255,))
    for layer in range(4):
        lights = .45 + .22 * layer
        a = np.asarray(im).astype(np.float32); a[..., :3] *= .8; im = Image.fromarray(a.astype(np.uint8))
        for _ in range(n):
            x, y, s, t, l = rng.uniform(0, C), rng.uniform(0, C), size * rng.uniform(.7, 1.2), rng.uniform(0, 360), lights * rng.uniform(.75, 1.3)
            for ox in range(3):
                for oy in range(3):
                    lay(im, piece, x + ox * C, y + oy * C, s, t, l)
    return im.crop((C, C, 2 * C, 2 * C))


def bleed(im):
    """Leaves' own colour carried out under the clear parts, so no dark rim shows where the edge is blended."""
    a = np.asarray(im).copy()
    solid = a[..., 3] > 140
    idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    a[..., :3] = a[idx[0], idx[1], :3]
    a[:26, :, 3] = a[-26:, :, 3] = 0; a[:, :26, 3] = a[:, -26:, 3] = 0
    return Image.fromarray(a)


fr = fronds()
thin = fronds(2, .3, (420, 700))
bark = Image.open(ROOT / 'apps/jerusalem/public/tex/bark_albedo.jpg').convert('RGB').resize((C, C), Image.LANCZOS).convert('RGBA')
cells = [bleed(cluster(8, 150, 205, 3)), bleed(cluster(6, 165, 190, 2)), bleed(fr), dense(spray, 70, 190, (22, 30, 12)), dense(thin.crop(thin.getbbox()), 90, 210, (18, 24, 12)), bark]
atlas = Image.new('RGBA', (C * 3, C * 2))
for i, c in enumerate(cells):
    atlas.paste(c, (i % 3 * C, i // 3 * C))
out = ROOT / 'packages/nature/src/plants.webp'
atlas.save(out, quality=86, exact=True, method=6)
for i, c in enumerate(cells):
    a = np.asarray(c).astype(float); w = a[..., 3] > 128
    print(i, 'mean', a[w][:, :3].mean(0).round(), 'cover', round(w.mean(), 2))
print(out.stat().st_size)

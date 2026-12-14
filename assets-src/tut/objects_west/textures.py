"""Drawn textures for the objects along the west wall (nothing photographed), to out/*.png. build.py maps each with
a planar projection in metres, so the sizes below are real sizes.

- leopard.png: stool 83's seat, "ebony and ivory imitating skin" (card 83): ivory ground with ebony spots in
  irregular rosettes of 3 to 5, rosettes about 4 cm across, pitch about 5.5 cm (counted on the seat in Burton 011,
  where the seat is 46.5 cm long and shows about 8 rosettes along it). Tile 0.22 m square.
- inlay.png: the ivory and ebony check band of the chests and boxes (32, 43, 54, 56): alternating ivory and ebony
  slips 1 cm long in a 4 mm band ("W. of ivory & ebony inlaid strip round panel circ. .4", card 43), on red wood.
  Tile 0.10 m, the band along U.
- frieze.png: the openwork frieze of casket 44 and chest 32's lid ends: gilt ankh, was and neb signs on dark blue
  (described on card 44; layout a guess). Tile 0.12 m.
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)

IVORY = (228, 214, 182)
EBONY = (26, 18, 12)
RED = (110, 42, 24)
GOLD = (210, 165, 90)
BLUE = (24, 36, 74)


def grain(a, amt, seed):
    from scipy.ndimage import gaussian_filter
    r = np.random.default_rng(seed)
    n = gaussian_filter(r.normal(0, 1, a.shape[:2]), 1.5) * 2 + gaussian_filter(r.normal(0, 1, a.shape[:2]), 10) * 5
    return np.clip(a + (n * amt / 4)[..., None], 0, 255)


def leopard():
    S, tile = 512, 0.22
    px = S / tile
    im = Image.new('RGB', (S, S), IVORY)
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(83)
    pitch = 0.055 * px
    n = int(S / pitch) + 1
    for i in range(n):
        for j in range(n):
            cx = (i + 0.5 * (j % 2)) * pitch + r.normal(0, pitch * 0.12)
            cy = j * pitch * 0.9 + r.normal(0, pitch * 0.12)
            k = r.integers(3, 6)
            for m in range(k):
                a = 2 * math.pi * m / k + r.normal(0, 0.3)
                rr = 0.016 * px
                x, y = cx + rr * math.cos(a), cy + rr * math.sin(a)
                w, h = 0.007 * px * r.uniform(0.8, 1.3), 0.005 * px * r.uniform(0.8, 1.3)
                for ox in (-S, 0, S):
                    for oy in (-S, 0, S):
                        d.ellipse([x - w + ox, y - h + oy, x + w + ox, y + h + oy], fill=EBONY)
    a = grain(np.asarray(im).astype(float), 10, 1)
    Image.fromarray(a.astype(np.uint8)).save(os.path.join(OUT, 'leopard.png'))


def inlay():
    S, tile = 256, 0.10
    px = S / tile
    im = Image.new('RGB', (S, S), RED)
    d = ImageDraw.Draw(im)
    b0, b1 = int(0.044 * px), int(0.056 * px)     # one band, 12 mm, across the middle of the tile
    step = int(0.01 * px)
    for k in range(0, S, step):
        d.rectangle([k, b0, k + step // 2 - 1, b1], fill=IVORY)
        d.rectangle([k + step // 2, b0, k + step - 1, b1], fill=EBONY)
    a = grain(np.asarray(im).astype(float), 8, 2)
    Image.fromarray(a.astype(np.uint8)).save(os.path.join(OUT, 'inlay.png'))


def frieze():
    S, tile = 256, 0.12
    px = S / tile
    im = Image.new('RGB', (S, S), BLUE)
    d = ImageDraw.Draw(im)
    w = S / 4
    for k in range(4):
        x = k * w + w / 2
        if k % 2 == 0:      # ankh
            d.ellipse([x - 0.008 * px, 0.025 * px, x + 0.008 * px, 0.05 * px], outline=GOLD, width=5)
            d.rectangle([x - 0.016 * px, 0.05 * px, x + 0.016 * px, 0.056 * px], fill=GOLD)
            d.rectangle([x - 0.003 * px, 0.05 * px, x + 0.003 * px, 0.1 * px], fill=GOLD)
        else:               # was sceptre on a neb basket
            d.rectangle([x - 0.003 * px, 0.025 * px, x + 0.003 * px, 0.09 * px], fill=GOLD)
            d.polygon([(x - 0.003 * px, 0.025 * px), (x + 0.012 * px, 0.02 * px), (x + 0.003 * px, 0.035 * px)], fill=GOLD)
            d.chord([x - 0.02 * px, 0.08 * px, x + 0.02 * px, 0.11 * px], 0, 180, fill=GOLD)
    d.rectangle([0, 0, S, 0.012 * px], fill=GOLD)
    d.rectangle([0, S - 0.012 * px, S, S], fill=GOLD)
    a = grain(np.asarray(im).astype(float), 8, 3)
    Image.fromarray(a.astype(np.uint8)).save(os.path.join(OUT, 'frieze.png'))


def stripes():
    """Child's chair 39's back: vertical ivory and ebony stripes in a frame (020); stripe 1.2 cm (guess). Tile 0.10 m."""
    S, tile = 256, 0.10
    px = S / tile
    im = Image.new('RGB', (S, S), EBONY)
    d = ImageDraw.Draw(im)
    w = 0.012 * px
    k = 0
    x = 0.0
    while x < S:
        if k % 2 == 0:
            d.rectangle([x, 0, x + w - 1, S], fill=IVORY)
        x += w
        k += 1
    a = grain(np.asarray(im).astype(float), 8, 4)
    Image.fromarray(a.astype(np.uint8)).save(os.path.join(OUT, 'stripes.png'))


if __name__ == '__main__':
    stripes()
    leopard()
    inlay()
    frieze()
    print('textures written to', OUT)

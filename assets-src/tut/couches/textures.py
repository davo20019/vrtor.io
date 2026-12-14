"""Drawn textures for the couches (nothing photographed), to out/*.png. Each is mapped by build.py with a planar
projection in metres, so the sizes below are real sizes.

- cow.png: Mehet-weret's gold body "covered with sunk trefoil spots of dark blue paste" (card 73). Spot pitch 4.6 cm,
  trefoil 3.3 cm across, rows staggered: counted on the cow's east side in Burton 009 (12 px apart at 2.62 px/cm).
  Tile 0.46 m square.
- hippo.png: the hippopotamus's gilded body with its carving darkened in the grooves: herring-bone down the back,
  the mane on the neck, the crocodile tail's scutes (card 137). Mapped over the whole side, N 0.5 to 3.0 m,
  Z 0 to 1.4 m above the pedestal, so each pattern sits where it is on the animal.
- bedmesh.png: the beds' "imitation mesh, also covered with gesso and gold" (card 35): a diagonal net, 3 cm pitch
  (a guess: no photo shows the mesh sharply). Tile 0.30 m.
- footpanel.png: the foot panel's three inset panels of djed and tyet ("dads and sas", card 35) with papyrus between
  them. 91.5 x 43 cm. Signs gilded in relief on a recessed, darker gilt ground. Layout a guess from the card text.
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(73)

GOLD = (214, 168, 92)
GOLD_DARK = (120, 80, 38)
BLUE = (22, 30, 62)


def grain(img, amt=10, seed=1):
    a = np.asarray(img).astype(float)
    r = np.random.default_rng(seed)
    n = r.normal(0, 1, a.shape[:2])
    from scipy.ndimage import gaussian_filter
    n = gaussian_filter(n, 2) * 3 + gaussian_filter(r.normal(0, 1, a.shape[:2]), 12) * 6
    a += (n * amt / 4)[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def trefoil(d, cx, cy, r, fill):
    for k in range(3):
        a = math.radians(90 + 120 * k)
        x, y = cx + r * 0.55 * math.cos(a), cy - r * 0.55 * math.sin(a)
        d.ellipse([x - r * 0.5, y - r * 0.5, x + r * 0.5, y + r * 0.5], fill=fill)
    d.ellipse([cx - r * 0.3, cy - r * 0.3, cx + r * 0.3, cy + r * 0.3], fill=fill)


def cow():
    S = 1024                      # 0.46 m
    px = S / 0.46
    img = Image.new('RGB', (S, S), GOLD)
    d = ImageDraw.Draw(img)
    pitch = 0.046 * px
    n = 10
    for j in range(n):
        for i in range(n):
            x = (i + 0.5 + (0.5 if j % 2 else 0)) * pitch
            y = (j + 0.5) * pitch
            rot = rng.uniform(-0.3, 0.3)
            for dx in (-S, 0, S):
                trefoil(d, x + dx + rng.normal(0, 1.5), y + rng.normal(0, 1.5), 0.0165 * px, BLUE)
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    grain(img, 14, 2).save(os.path.join(OUT, 'cow.png'))


def hippo():
    W, H = 1024, 576                 # N 0.5..3.0 (2.5 m), Z 0..1.4 m
    sx, sz = W / 2.5, H / 1.4
    img = Image.new('RGB', (W, H), GOLD)
    d = ImageDraw.Draw(img)
    P = lambda n, z: ((n - 0.5) * sx, H - z * sz)
    groove = GOLD_DARK
    # herring-bone down the back: chevrons along the top 6 cm of the body, 1.6 cm apart
    n = 0.62
    while n < 2.45:
        top = 1.0 + max(0, n - 2.1) * 0.9
        for s in (-1, 1):
            d.line([P(n, top - 0.005), P(n - 0.02, top - 0.035 + s * 0.0)], fill=groove, width=2)
            d.line([P(n, top - 0.04), P(n - 0.02, top - 0.07)], fill=groove, width=2)
        n += 0.022
    # mane on the neck and back of the head: long wavy locks, 1.8 cm apart, falling back and down
    for k in range(32):
        n0 = 2.30 + k * 0.018
        pts = []
        for t in np.linspace(0, 1, 14):
            z = 1.33 - t * 0.42
            pts.append(P(n0 - t * 0.12 + 0.006 * math.sin(t * 9 + k), z))
        if n0 < 2.84:
            d.line(pts, fill=(160, 112, 52), width=2)
    # crocodile tail scutes: a grid of squares down the tail (N 0.6..0.72)
    z = 0.95
    while z > 0.08:
        for n in (0.615, 0.645, 0.675):
            d.rectangle([*P(n, z), *P(n + 0.026, z - 0.026)], outline=groove, width=2)
        z -= 0.032
    # legs: a few long striations (the carved fur of feline legs)
    for n0 in (0.86, 0.95, 1.03, 2.55, 2.63, 2.71):
        d.line([P(n0, 0.82), P(n0 + 0.005, 0.15)], fill=(170, 125, 60), width=2)
    img = img.filter(ImageFilter.GaussianBlur(0.7))
    grain(img, 12, 3).save(os.path.join(OUT, 'hippo.png'))


def bedmesh():
    S = 512                          # 0.30 m
    px = S / 0.30
    img = Image.new('RGB', (S, S), (150, 108, 56))
    d = ImageDraw.Draw(img)
    p = 0.03 * px
    k = -S
    while k < 2 * S:
        d.line([(k, 0), (k + S, S)], fill=GOLD, width=int(0.008 * px))
        d.line([(k, S), (k + S, 0)], fill=GOLD, width=int(0.008 * px))
        k += p
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    grain(img, 10, 4).save(os.path.join(OUT, 'bedmesh.png'))


def footpanel():
    W, H = 1024, 482                 # 0.915 x 0.43 m
    px = W / 0.915
    img = Image.new('RGB', (W, H), GOLD)
    d = ImageDraw.Draw(img)
    m = 0.04 * px                    # border
    pw = (W - 2 * m - 2 * 0.07 * px) / 3
    for i in range(3):
        x0 = m + i * (pw + 0.07 * px)
        d.rectangle([x0, m, x0 + pw, H - m], fill=GOLD_DARK)
        # alternate djed and tyet signs, two per panel
        for j in range(2):
            cx = x0 + pw * (0.28 + 0.44 * j)
            if (i + j) % 2 == 0:      # djed: a column with four bars
                d.rectangle([cx - 0.018 * px, m + 0.04 * px, cx + 0.018 * px, H - m - 0.02 * px], fill=GOLD)
                for b in range(4):
                    y = m + 0.05 * px + b * 0.028 * px
                    d.rectangle([cx - 0.04 * px, y, cx + 0.04 * px, y + 0.014 * px], fill=GOLD)
                d.rectangle([cx - 0.035 * px, H - m - 0.03 * px, cx + 0.035 * px, H - m - 0.015 * px], fill=GOLD)
            else:                     # tyet: a loop above a hanging band with two arms
                r = 0.03 * px
                top = m + 0.04 * px
                d.ellipse([cx - r, top, cx + r, top + 2.2 * r], outline=GOLD, width=int(0.012 * px))
                d.rectangle([cx - 0.06 * px, top + 2.3 * r, cx + 0.06 * px, top + 2.3 * r + 0.016 * px], fill=GOLD)
                d.polygon([(cx - 0.016 * px, top + 2.3 * r), (cx + 0.016 * px, top + 2.3 * r),
                           (cx + 0.03 * px, H - m - 0.02 * px), (cx - 0.03 * px, H - m - 0.02 * px)], fill=GOLD)
    # papyrus stems in the two dividers
    for i in range(2):
        cx = m + (i + 1) * pw + (i + 0.5) * 0.07 * px
        d.line([(cx, H - m), (cx, m + 0.06 * px)], fill=GOLD_DARK, width=4)
        d.polygon([(cx - 0.025 * px, m + 0.01 * px), (cx + 0.025 * px, m + 0.01 * px), (cx, m + 0.07 * px)], fill=GOLD_DARK)
    img = img.filter(ImageFilter.GaussianBlur(1.0))
    grain(img, 12, 5).save(os.path.join(OUT, 'footpanel.png'))


if __name__ == '__main__':
    cow(); hippo(); bedmesh(); footpanel()
    print('textures in', OUT)

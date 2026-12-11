#!/usr/bin/env python3
"""Leaves, fronds and stalks for the trees, palms and crops: drawn, not photographed.   plants.py OUT.webp
A 1024 square in four: tree leaves (top left), a palm frond seen from above (top right), crop stalks (bottom left), bark (bottom right)."""
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
rng = np.random.default_rng(7); S = 1024; im = Image.new('RGBA', (2 * S, 2 * S), (92, 98, 48, 0)); d = ImageDraw.Draw(im)
def leaf(x, y, l, w, a, c):
    t = np.linspace(0, np.pi, 7); xs = np.r_[np.cos(t), np.cos(t[::-1])] * l / 2; ys = np.r_[np.sin(t), -np.sin(t[::-1])] * w / 2
    ca, sa = np.cos(a), np.sin(a); d.polygon([(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in zip(xs, ys)], fill=c)
def col(base, v): return tuple(int(np.clip(b * v, 0, 255)) for b in base) + (255,)
# tree: a ragged clump, darker inside
for k in range(3600):
    r = rng.random() ** .6 * .46; th = rng.random() * 6.28; lump = 1 + .22 * np.sin(5 * th + 1) + .12 * np.sin(9 * th)
    x, y = S / 2 + r * lump * S * np.cos(th) * .85, S / 2 + r * lump * S * np.sin(th) * .85; v = .55 + .55 * (k / 3600) + rng.normal() * .10
    leaf(x, y, 22 + rng.random() * 16, 8 + rng.random() * 6, rng.random() * 6.28, col((96 + rng.normal() * 8, 108, 52), v))
# frond: along x, from the trunk at the left
ox = S
d.polygon([(ox + 10, S / 2 - 9), (ox + S - 20, S / 2 - 2), (ox + S - 20, S / 2 + 2), (ox + 10, S / 2 + 9)], fill=(122, 118, 64, 255))
for k in range(150):
    t = .10 + .88 * k / 150
    for sg in (-1, 1):
        l = S * .46 * (np.sin(np.clip(t * 1.05, 0, 1) * np.pi) ** .5) * (.88 + .12 * rng.random()); a = sg * (1.05 - .55 * t + rng.normal() * .05)
        x0, y0 = ox + t * S, S / 2; x1, y1 = x0 + l * np.cos(a) * .75, y0 + l * np.sin(a) * .98; x1 = min(x1, ox + S - 4); w = 5.5
        nx, ny = -(y1 - y0), x1 - x0; m = np.hypot(nx, ny) + 1e-6; nx, ny = nx / m * w, ny / m * w
        d.polygon([(x0 + nx, y0 + ny), (x1, y1), (x0 - nx, y0 - ny)], fill=col((104, 118, 66), .75 + .4 * rng.random()))
# crop: upright blades
for k in range(260):
    x0 = S * (.04 + .92 * rng.random()); h = S * (.45 + .5 * rng.random()); lean = rng.normal() * 70; w = 7 + rng.random() * 8
    pts = [(x0 + lean * t * t, 2 * S - 2 - h * t) for t in np.linspace(0, 1, 8)]; c = col((98, 122, 46), .55 + .5 * rng.random() + .2 * k / 260)
    for i in range(7): d.line([pts[i], pts[i + 1]], fill=c, width=max(2, int(w * (1 - i / 8))))
# bark
a = np.asarray(im).copy(); n = rng.normal(size=(S, S)); n = np.asarray(Image.fromarray((n * 40 + 128).clip(0, 255).astype(np.uint8)).resize((S, S // 1)).filter(ImageFilter.GaussianBlur(6))).astype(float); n = (n - n.mean()) / n.std()
ring = np.sin(np.arange(S) / S * 2 * np.pi * 14)[:, None] * .12
a[S:, S:, :3] = np.clip(np.array([118, 96, 70]) * (1 + .12 * n + ring)[..., None], 0, 255); a[S:, S:, 3] = 255
# let the colour run out under the edges, so nothing dark shows at them
rgb = a[..., :3].astype(float); al = a[..., 3:4] / 255.
for q, base in ((np.s_[:S, :S], (88, 98, 48)), (np.s_[:S, S:], (98, 112, 60)), (np.s_[S:, :S], (84, 104, 42))):
    rgb[q] = rgb[q] * al[q] + np.array(base) * (1 - al[q])
out = Image.fromarray(np.concatenate([rgb, a[..., 3:4].astype(float)], -1).astype(np.uint8), 'RGBA').resize((S, S), Image.LANCZOS); out.save(sys.argv[1], quality=86, method=6, exact=True)

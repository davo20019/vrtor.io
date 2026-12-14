"""Jerusalem (/jerusalem): the olive's leaf card, drawn here (no photograph copied).

Olea europaea's leaves: narrow, lance-shaped, 4 to 9 cm by 0.8 to 1.5 cm, opposite in pairs on thin grey twigs; dull
grey-green above, silver-white beneath with fine scales, so a crown moving in the wind flickers between the two. On a
card, a spray of twigs seen from below and the side: about a third of the leaves show their undersides.

One card is 0.5 m across, 1024 px (half a millimetre a pixel at full size; the shader reads its alpha a little blurred).
Output: apps/jerusalem/public/tex/olive_leaf.png and olive_far.png (RGBA). Usage: uv run --with numpy --with pillow assets-src/jerusalem/olive_leaves.py
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[2] / 'apps/jerusalem/public/tex/olive_leaf.png'
rng = np.random.default_rng(17)
S = 1024
im = Image.new('RGBA', (S, S), (96, 104, 84, 0))
d = ImageDraw.Draw(im)
PX = S / 0.5   # pixels a metre

TOP = np.array([92, 104, 78])       # upper side, dull grey-green
UNDER = np.array([176, 180, 160])   # underside, silver


def leaf(x, y, ang, L, W, under, lit):
    e = np.linspace(0, np.pi, 10)
    # A lance: widest a third of the way out, a fine point.
    xs = np.concatenate([e, e[::-1]]) / np.pi * L
    half = W / 2 * np.sin(np.concatenate([e, e[::-1]])) ** 0.8 * (1 - 0.35 * np.concatenate([e, e[::-1]]) / np.pi)
    ys = np.concatenate([half[:10], -half[10:]])
    c, s = np.cos(ang), np.sin(ang)
    pts = [(x + px * c - py * s, y + px * s + py * c) for px, py in zip(xs, ys)]
    if any(not (12 < qx < S - 12 and 12 < qy < S - 12) for qx, qy in pts): return   # whole leaves only, never cut by the card's edge
    base = UNDER if under else TOP
    col = np.clip(base * lit * rng.uniform(0.9, 1.08), 0, 255).astype(int)
    d.polygon(pts, fill=(*col, 255))
    # The midrib, a shade lighter on top, darker beneath.
    mc = np.clip(col * (1.12 if not under else 0.92), 0, 255).astype(int)
    d.line([pts[0], (x + L * 0.85 * c, y + L * 0.85 * s)], fill=(*mc, 255), width=1)


def twig(x, y, ang, L, depth):
    n = int(L * PX / 9)
    pts = [(x, y)]
    for i in range(n):
        ang += rng.normal(0, 0.06)
        x += np.cos(ang) * L * PX / n; y += np.sin(ang) * L * PX / n
        pts.append((x, y))
    d.line(pts, fill=(104, 98, 86, 255), width=max(1, int(3 - depth)))
    # Leaves in opposite pairs every 1.5 to 3 cm, pointing forward; the light from above (y small) brighter.
    k = 0.0
    while k < 1:
        k += rng.uniform(0.07, 0.13) / L * 0.15
        i = min(len(pts) - 1, int(k * (len(pts) - 1)))
        px, py = pts[i]
        for side in (-1, 1):
            a = ang + side * rng.uniform(0.35, 0.8)
            Lf = rng.uniform(0.045, 0.085) * PX; Wf = Lf * rng.uniform(0.15, 0.2)
            lit = 0.82 + 0.35 * (1 - py / S) + rng.uniform(-0.1, 0.1)
            leaf(px, py, a, Lf, Wf, rng.uniform() < 0.33, lit)
    if depth < 2:
        for _ in range(rng.integers(1, 3)):
            j = rng.integers(len(pts) // 4, len(pts))
            twig(*pts[j], ang + rng.choice([-1, 1]) * rng.uniform(0.4, 0.9), L * rng.uniform(0.4, 0.6), depth + 1)


# Sprays from the card's lower middle, fanning up and out, as the ends of an olive's branches hang and rise.
for k in range(7):
    a = -np.pi / 2 + rng.uniform(-1.1, 1.1)
    twig(S * 0.5 + rng.uniform(-60, 60), S * 0.92 + rng.uniform(-30, 20), a, rng.uniform(0.2, 0.32), 0)

a = np.asarray(im).astype(np.float32)
# Bleed colour into the transparent margin so mipmaps don't pull in the background.
rgb, al = a[..., :3], a[..., 3:] / 255
from PIL import ImageFilter
acc = Image.fromarray(np.uint8(rgb * al)).filter(ImageFilter.BoxBlur(6)); wa = Image.fromarray(np.uint8(al[..., 0] * 255)).filter(ImageFilter.BoxBlur(6))
accn = np.asarray(acc).astype(np.float32); wan = np.asarray(wa).astype(np.float32)[..., None] / 255
fill = np.where(wan > 0.01, accn / np.maximum(wan, 0.01), np.array([96, 104, 84]))
rgb = np.where(al > 0, rgb, np.clip(fill, 0, 255))
card = Image.fromarray(np.dstack([rgb, a[..., 3]]).astype(np.uint8), 'RGBA')
card.resize((512, 512), Image.LANCZOS).save(out, optimize=True)
print('wrote', out)

# The tree seen from afar (olive_far.png, 512 px for a card 7 m wide and 7 m high): two or three dark stems splayed from
# one foot, and the crown built of the same sprays, a few hundred of them, lit from above (silvery, sky showing through
# its edge), darker and denser low in the middle. Shown on three crossed cards; mipmapped it becomes a soft grey-green dot.
F = 512
far = Image.new('RGBA', (F, F), (96, 104, 84, 0)); fd = ImageDraw.Draw(far)
for k, (dx, lean, w0) in enumerate([(-22, -0.55, 46), (16, 0.5, 40), (-2, 0.12, 34)]):
    x, y, w = F / 2 + dx, F - 2.0, w0
    for i in range(13):
        nx, ny = x + lean * 13 + rng.normal(0, 3), y - 13
        fd.line([(x, y), (nx, ny)], fill=(72, 66, 57, 255), width=int(max(6, w))); fd.ellipse([nx - w / 2, ny - w / 2, nx + w / 2, ny + w / 2], fill=(72, 66, 57, 255)); x, y, w = nx, ny, w * 0.9
        if i > 7 and rng.uniform() < 0.5:                      # limbs into the crown
            ax, ay = x, y
            for j in range(5):
                bx, by = ax + lean * 30 + rng.normal(0, 12), ay - 16
                fd.line([(ax, ay), (bx, by)], fill=(80, 74, 64, 255), width=max(3, int(w * 0.4))); ax, ay = bx, by
spr = card.resize((130, 130), Image.LANCZOS)
# Open clumps at the limbs' ends with sky between them, as old pruned olives are.
clumps = [(F / 2 + rng.uniform(-0.26, 0.26) * F, F * 0.4 + rng.uniform(-0.1, 0.12) * F, rng.uniform(0.09, 0.13) * F) for _ in range(9)]
for cx0, cy0, R in clumps:
    for k in range(26):
        a = rng.uniform(0, 2 * np.pi); r = np.sqrt(rng.uniform()) * R
        cx, cy = cx0 + np.cos(a) * r * 1.2, cy0 + np.sin(a) * r * 0.8
        lit = 0.7 + 0.5 * (1 - (cy - F * 0.1) / (F * 0.5)) + 0.12 * (cy0 - cy) / R
        st = spr.rotate(rng.uniform(0, 360), resample=Image.BICUBIC)
        st = Image.fromarray(np.dstack([np.clip(np.asarray(st)[..., :3] * lit, 0, 255), np.asarray(st)[..., 3]]).astype(np.uint8), 'RGBA')
        far.alpha_composite(st, (int(cx - 65), int(cy - 65)))
fa = np.asarray(far).astype(np.float32); rgb, al = fa[..., :3], fa[..., 3:] / 255
acc = Image.fromarray(np.uint8(rgb * al)).filter(ImageFilter.BoxBlur(8)); wa = Image.fromarray(np.uint8(al[..., 0] * 255)).filter(ImageFilter.BoxBlur(8))
accn = np.asarray(acc).astype(np.float32); wan = np.asarray(wa).astype(np.float32)[..., None] / 255
fill = np.where(wan > 0.01, accn / np.maximum(wan, 0.01), np.array([96, 104, 84]))
rgb = np.where(al > 0, rgb, np.clip(fill, 0, 255))
out2 = out.with_name('olive_far.png')
Image.fromarray(np.dstack([rgb, fa[..., 3]]).astype(np.uint8), 'RGBA').save(out2, optimize=True)
print('wrote', out2)

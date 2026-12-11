"""The cabin's pictures: two sheets of panels as they come (4096), and everything else packed onto a third. Corrected
against NASA's close-out photographs of Challenger (see ../spec.md).
    uv run --with numpy --with pillow --with opencv-python-headless python textures.py WORK     -> WORK/sheet{0,1,2}.png, WORK/pack.json"""
import json
import os
import sys
import cv2
import numpy as np
from PIL import Image, ImageFilter
import panels

work = sys.argv[1]
S = 4096
load = lambda n: Image.open(f'{work}/tex/{n}.png')
meta = json.load(open(f'{work}/mesh.json'))['groups']
mesh = np.load(f'{work}/mesh.npz')
used = {}
for i, g in enumerate(meta):
    if g['tex'] and len(mesh[f'{i}T']):
        uv = mesh[f'{i}UV'][mesh[f'{i}T'].ravel()]
        lo, hi = used.get(g['tex'], (np.ones(2), np.zeros(2)))
        used[g['tex']] = np.minimum(lo, uv.min(0)), np.maximum(hi, uv.max(0))

# How big each is drawn on the third sheet, as a share of its own size.
SIZE = {'zzzECS': 0.5, 'AdditionalParts': 0.34, 'AditionalParts': 0.34, 'CMVCTex1': 0.6, 'Colors': 0.5, 'CircuitBreakers': 0.4, 'LM_Interior': 0.5, 'TTCA': 0.3, 'LM_ACA': 0.4,
        'coas': 0.5, 'WaterControlModule': 0.5, 'upperhatch_vc': 0.7, 'ForwardHatch': 0.8, 'UpperHatch': 0.6, 'Rotary_LM': 0.6, 'ECS_Rotary_LMVC': 0.6, 'zzzPipeRegler': 0.4,
        'Armrest': 0.4, 'zzzBags': 0.4, 'zzzECSConnection': 0.5, 'FDAI_Ball_LM': 0.55, 'FDAI_LM': 0.5, 'zzzECSFrontConsole2': 0.7, 'zzzECS_FrontParts': 1.0, 'Hose': 0.5,
        'LM11': 0.9, 'Ordeal': 0.5, 'HolderRahmen': 0.25, 'zzzMetalMantel': 0.35, 'LMASC': 0.5, 'redfoil': 0.5, 'zzzNet': 0.25, 'Page23': 1.0}
SKIP = {'LMVC', 'LMVC_2', 'rcs'}
PAD = 10


def bleed(im):
    """Colour carried out into the see-through parts, so nothing dark creeps in at the edges."""
    a = np.asarray(im.getchannel('A')).astype(np.float32) / 255
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    out, w = rgb * a[..., None], a.copy()
    for r in (2, 6, 18):
        bw = np.asarray(Image.fromarray((w * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
        bc = np.stack([np.asarray(Image.fromarray(np.clip(out[..., k], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) for k in range(3)], -1)
        new = bc / np.maximum(bw[..., None], 1e-3)
        m = (w < 0.02)[..., None]
        out = np.where(m, np.where(bw[..., None] > 0.01, new, 0), out)
        w = np.where(w < 0.02, np.where(bw > 0.01, 1, 0), w)
    return Image.fromarray(np.clip(np.where(a[..., None] > 0.5, rgb, out), 0, 255).astype(np.uint8))


def edit(n, im):
    """Challenger, where it differs from what the simulator's makers drew."""
    im = im.convert('RGBA')
    if n == 'LM11':
        # (A photograph of Orion's cabin.) Off come the agency's badge and Apollo 16's names; this is Cernan's ship.
        q = np.asarray(im).copy()
        hole = np.zeros(q.shape[:2], np.uint8)
        c = q[490:540, 570:675].astype(int)
        hole[490:540, 570:675] = (np.abs(c[..., 0] - c[..., 2]) > 34) | (c.mean(-1) < 120)
        hole = cv2.dilate(hole, np.ones((7, 7), np.uint8))
        for x0, y0, x1, y1 in ((572, 490, 668, 519), (564, 624, 636, 662), (174, 580, 210, 606), (170, 768, 214, 796)):
            hole[y0:y1, x0:x1] = 1
        q[..., :3] = cv2.inpaint(q[..., :3], hole, 5, cv2.INPAINT_TELEA)
        im = Image.fromarray(q, 'RGBA')
    if n == 'Hose':
        # Theirs were wrapped in white cloth.
        a = np.asarray(im).astype(np.float32)
        g = a[..., :3].mean(-1, keepdims=True)
        a[..., :3] = np.clip(g * np.array([1.02, 1.0, 0.94]) * 0.5 + a[..., :3] * 0.5 * np.array([1.08, 1.0, 0.9]), 0, 255)
        im = Image.fromarray(a.astype(np.uint8), 'RGBA')
    if n == 'zzzECS':
        # The grab handles, orange here, were yellow.
        a = np.asarray(im).astype(np.float32)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        m = (r > 120) & (r > g * 1.35) & (g > b * 1.3)
        l = a[..., :3].max(-1) / 255
        a[m, 0], a[m, 1], a[m, 2] = (l * 232)[m], (l * 186)[m], (l * 46)[m]
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    return im


pack, items = {}, []
for n, (lo, hi) in used.items():
    if n in SKIP:
        continue
    im = edit(n, load(n))
    W, H = im.size
    lo, hi = np.clip(lo, 0, 1), np.clip(hi, 0, 1)
    box = [int(max(0, lo[0] * W - 4)), int(max(0, lo[1] * H - 4)), int(min(W, hi[0] * W + 4)), int(min(H, hi[1] * H + 4))]
    c = im.crop(box)
    k = SIZE.get(n, 0.5)
    size = max(8, round(c.width * k)), max(8, round(c.height * k))
    net = n == 'zzzNet'
    rgb = c.convert('RGB') if net or c.getchannel('A').getextrema()[0] == 255 else bleed(c)
    items.append((n, rgb.resize(size, Image.LANCZOS), c.getchannel('A').resize(size, Image.LANCZOS) if net else None, box, (W, H)))
items.append(('white', Image.new('RGB', (24, 24), 'white'), None, [0, 0, 24, 24], (24, 24)))
items.sort(key=lambda t: -t[1].height)
sheet, alpha = Image.new('RGB', (S, S), (110, 110, 110)), Image.new('L', (S, S), 255)
# Along shelves, tallest first, filling what's left over each.
free = [(0, 0, S, S)]
for n, im, al, box, full in items:
    w, h = im.width + 2 * PAD, im.height + 2 * PAD
    best = None
    for f in free:
        if f[2] >= w and f[3] >= h and (best is None or min(f[2] - w, f[3] - h) < min(best[2] - w, best[3] - h)):
            best = f
    if best is None:
        sys.exit(f'no room for {n} {im.size}')
    x, y = best[0], best[1]
    put = (x, y, w, h)
    nf = []
    for f in free:
        if x >= f[0] + f[2] or x + w <= f[0] or y >= f[1] + f[3] or y + h <= f[1]:
            nf.append(f)
            continue
        if x > f[0]: nf.append((f[0], f[1], x - f[0], f[3]))
        if x + w < f[0] + f[2]: nf.append((x + w, f[1], f[0] + f[2] - x - w, f[3]))
        if y > f[1]: nf.append((f[0], f[1], f[2], y - f[1]))
        if y + h < f[1] + f[3]: nf.append((f[0], y + h, f[2], f[1] + f[3] - y - h))
    free = [a for i, a in enumerate(nf) if not any(j != i and b[0] <= a[0] and b[1] <= a[1] and b[0] + b[2] >= a[0] + a[2] and b[1] + b[3] >= a[1] + a[3] and (b != a or j < i) for j, b in enumerate(nf))]
    e = np.pad(np.asarray(im), ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
    sheet.paste(Image.fromarray(e), (x, y))
    if al is not None:
        alpha.paste(Image.fromarray(np.pad(np.asarray(al), PAD, mode='edge')), (x, y))
    # uv on its own picture -> uv on the sheet: u' = u * su + ou
    su, sv = full[0] / (box[2] - box[0]) * im.width / S, full[1] / (box[3] - box[1]) * im.height / S
    pack[n] = [su, sv, (x + PAD) / S - box[0] / full[0] * su, (y + PAD) / S - box[1] / full[1] * sv]
json.dump(pack, open(f'{work}/pack.json', 'w'))
panels.front(load('LMVC')).save(f'{work}/sheet0.png')
panels.sides(load('LMVC_2')).save(f'{work}/sheet1.png')
sheet.putalpha(alpha)
sheet.save(f'{work}/sheet2.png')
print('filled', round(1 - sum(0 for _ in free), 2), len(items))

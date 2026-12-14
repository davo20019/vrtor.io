"""Drawn textures for /tut (KV62 as found in November 1922). Nothing here is photographed: every map is made
from noise and from the descriptions in the sources, so it can be shipped under the repo's own licence.

  python3 assets-src/tut/textures.py            # writes PNGs to assets-src/tut/out, then KTX2 to apps/tut/public/tex

What each map rests on:
- rock: "a white, amorphous limestone containing flint and flinty masses ... and also occasional veins of calcite"
  (A. Lucas in Carter, The Tomb of Tut.ankh.Amen II, 1927, app. II). Walls of the stair, passage and Antechamber are
  rough-cut, left with pick marks.
- plaster: the blockings were rough stones "heavily plastered on their outer faces to take the seal impressions"
  (Carter and Mace I, 1923), in "a light-coloured grey plaster ... the grey colour is due to the presence of a little
  unburned fuel" (Lucas).
- seals: ovals about 14.5-14.9 by 6.5-6.8 cm (Carter's seal notes, types A to H). The name seals carry Nebkheperure
  (disc, scarab, three strokes, basket) in a cartouche; type E has the jackal over nine captives under the king's name;
  type H, the necropolis seal, is the recumbent jackal alone over nine bound captives in three rows. They are drawn from
  those descriptions, not traced from photographs.
  Door 4 (first doorway): 57 impressions on the untouched lower part (13 A, 17 B, 8 C, 9 D, 10 E), the two reclosed
  areas in the upper southern (left) corner with type H (7 and 28). Door 13 (second doorway): the same seals, less
  distinct ("stone and rubble having been piled against them before they were dry"), the reclosings in the same place
  but smaller. Door 28 (Burial Chamber): 151 impressions, A 55, B 7, C 1, E 63, F 21, G 4, and type H on the resealed
  robbers' hole near the bottom at the right. Door 171 (Annexe): several of the king's seals; its lower part broken.
"""
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
DEST = os.path.join(HERE, '..', '..', 'apps', 'tut', 'public', 'tex')
rng = np.random.default_rng(1922)


def spectral(n, beta, seed, m=None):
    """Tileable noise, n x m, with a 1/f^beta spectrum, scaled to 0..1."""
    m = m or n
    r = np.random.default_rng(seed)
    fy = np.fft.fftfreq(n)[:, None]
    fx = np.fft.fftfreq(m)[None, :]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    amp = 1 / f ** beta
    amp[0, 0] = 0
    phase = np.exp(2j * np.pi * r.random((n, m)))
    z = np.real(np.fft.ifft2(amp * phase))
    z -= z.min()
    return z / z.max()


def normal_map(h, strength):
    """Height (0..1 over the map) to a tangent-space normal map (OpenGL convention, +Y up)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nz = np.ones_like(h)
    n = np.stack([-dx, dy, nz], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def save(name, arr):
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(arr).save(os.path.join(OUT, f'{name}.png'))


def rgb(h, lo, hi):
    lo, hi = np.array(lo, float), np.array(hi, float)
    return np.clip(lo + (hi - lo) * h[..., None], 0, 255).astype(np.uint8)


# ---------------------------------------------------------------- rock: 1024 px over 1.2 m
def rock():
    """The Antechamber's rock as Burton photographed it: rough-cut, never plastered, dressed with a pick in passes,
    so the face is a field of shallow scallops 5 to 12 cm long running mostly one way; pale, mottled, with dark specks.
    1024 px over 1.2 m."""
    from scipy.spatial import cKDTree
    n = 1024
    rng = np.random.default_rng(7)
    # Scallops: the nearest of ~260 pick strikes, in coordinates stretched along the stroke direction, so each cell
    # is a long shallow scoop. Tiled 3 x 3 so the texture repeats without a seam.
    k = 260
    pts = rng.uniform(0, n, (k, 2))
    ang = 0.55
    c, s_ = math.cos(ang), math.sin(ang)
    stretch = 1.9
    def warp(xy):
        u = xy[..., 0] * c + xy[..., 1] * s_
        v = -xy[..., 0] * s_ + xy[..., 1] * c
        return np.stack([u / stretch, v], -1)
    tiles = np.concatenate([pts + np.array([dx, dy]) * n for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    tree = cKDTree(warp(tiles))
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    grid = np.stack([xx, yy], -1).reshape(-1, 2)
    d, i = tree.query(warp(grid), k=1)
    d = d.reshape(n, n)
    depth = rng.uniform(0.6, 1.0, len(tiles))[i].reshape(n, n)
    scoop = -(d / d.max()) ** 2 * depth
    scoop = gaussian_filter(scoop, 1.2, mode='wrap')
    base = spectral(n, 2.4, 1)
    fine = spectral(n, 1.1, 2)
    h = 0.55 * scoop / np.abs(scoop).max() + 0.35 * base + 0.06 * fine
    # Colour: a pale cream limestone, mottled in broad patches, the hollows a touch darker with dust, dark specks.
    mott = spectral(n, 2.2, 11)
    shade = 0.82 + 0.12 * mott + 0.06 * (h - h.min()) / (h.max() - h.min())
    col = rgb(np.clip(shade, 0, 1), (120, 112, 98), (240, 233, 219)).astype(float)
    specks = (rng.random((n, n)) > 0.9965).astype(float)
    specks = np.clip(gaussian_filter(specks, 0.8, mode='wrap') * 6, 0, 1) * (spectral(n, 2.0, 12) > 0.4)
    col = col * (1 - 0.55 * specks[..., None]) + np.array([96, 84, 70]) * 0.55 * specks[..., None]
    save('rock_albedo', np.clip(col, 0, 255).astype(np.uint8))
    save('rock_normal', normal_map(h, 5))

def plaster_height(n, m, seed):
    base = spectral(n, 2.3, seed, m)
    fine = spectral(n, 1.1, seed + 1, m)
    # Trowel strokes: broad, soft, overlapping sweeps.
    return 0.7 * base + 0.3 * fine


def plaster_colour(h, fine, n, m):
    c = rgb(h, (150, 147, 140), (196, 192, 184)).astype(float)
    # Grey specks of unburned fuel.
    specks = (spectral(n, 0.2, 77, m) > 0.83).astype(float) * (spectral(n, 1.5, 78, m) > 0.5)
    c *= (1 - 0.35 * specks[..., None])
    return c


def plaster():
    n = 1024
    h = plaster_height(n, n, 10)
    c = plaster_colour(h, None, n, n)
    save('plaster_albedo', np.clip(c, 0, 255).astype(np.uint8))
    save('plaster_normal', normal_map(h, 6))


# ---------------------------------------------------------------- seals
S = 4  # supersampling for drawing


def draw_seal(kind, px_per_cm):
    """Height map of one impression, long axis vertical, 0 = untouched surface, negative = pressed in."""
    w, h = 6.7 * px_per_cm * S, 14.8 * px_per_cm * S
    W, H = int(w + 8 * S), int(h + 8 * S)
    im = Image.new('F', (W, H), 0.0)
    d = ImageDraw.Draw(im)
    cx, cy = W / 2, H / 2
    # The field is pressed in; a ridge of plaster squeezed up round it.
    d.ellipse([cx - w / 2 - 3 * S, cy - h / 2 - 3 * S, cx + w / 2 + 3 * S, cy + h / 2 + 3 * S], fill=0.35)
    d.ellipse([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], fill=-1.0)
    # Inner border line (raised, from the seal's cut border).
    k = 0.11 * w
    d.ellipse([cx - w / 2 + k, cy - h / 2 + k, cx + w / 2 - k, cy + h / 2 - k], outline=-0.35, width=int(1.2 * S * px_per_cm / 5) + 1)
    up = -0.25  # design stands up out of the field
    u = w / 10  # a unit for the figures

    def jackal(y, scale=1.0):
        s = u * scale
        # Recumbent jackal facing up the oval's left side: body, raised head with pointed ears, tail hanging.
        d.polygon([(cx - 3.2 * s, y + 0.9 * s), (cx + 2.6 * s, y + 0.9 * s), (cx + 2.9 * s, y + 0.1 * s),
                   (cx + 1.0 * s, y - 0.4 * s), (cx - 2.0 * s, y - 0.5 * s), (cx - 2.6 * s, y - 1.6 * s),
                   (cx - 2.9 * s, y - 2.6 * s), (cx - 3.1 * s, y - 1.7 * s), (cx - 3.4 * s, y - 2.6 * s),
                   (cx - 3.6 * s, y - 1.4 * s), (cx - 4.4 * s, y - 1.1 * s), (cx - 3.5 * s, y - 0.4 * s)], fill=up)
        d.line([(cx + 2.8 * s, y + 0.2 * s), (cx + 3.6 * s, y + 1.2 * s)], fill=up, width=int(0.5 * s))

    def captives(y0, rows=3, scale=1.0):
        s = u * scale
        for r in range(rows):
            for c in range(3):
                x = cx + (c - 1) * 2.4 * s
                y = y0 + r * 3.0 * s
                d.ellipse([x - 0.5 * s, y - 1.3 * s, x + 0.5 * s, y - 0.3 * s], fill=up)          # head
                d.polygon([(x - 0.7 * s, y - 0.2 * s), (x + 0.8 * s, y - 0.2 * s), (x + 0.9 * s, y + 1.3 * s),
                           (x - 0.9 * s, y + 1.3 * s)], fill=up)                                     # kneeling body
                d.line([(x + 0.8 * s, y + 0.2 * s), (x + 1.3 * s, y - 0.6 * s)], fill=up, width=max(1, int(0.3 * s)))  # bound arms

    def prenomen(y0, height):
        # Cartouche: disc, scarab, three strokes, basket (Nebkheperure).
        cw = w * 0.52
        d.rounded_rectangle([cx - cw / 2, y0, cx + cw / 2, y0 + height], radius=cw / 2, outline=up, width=max(1, int(0.35 * u)))
        t = y0 + 0.14 * height
        r = 0.11 * height
        d.ellipse([cx - r, t, cx + r, t + 2 * r], fill=up); t += 2 * r + 0.05 * height
        d.ellipse([cx - 1.3 * r, t, cx + 1.3 * r, t + 2.6 * r], fill=up)
        d.line([(cx - 1.8 * r, t + 0.6 * r), (cx + 1.8 * r, t + 2.2 * r)], fill=up, width=max(1, int(0.3 * r)))
        d.line([(cx + 1.8 * r, t + 0.6 * r), (cx - 1.8 * r, t + 2.2 * r)], fill=up, width=max(1, int(0.3 * r)))
        t += 2.6 * r + 0.05 * height
        for i in (-1, 0, 1):
            d.rectangle([cx + i * 0.8 * r - 0.18 * r, t, cx + i * 0.8 * r + 0.18 * r, t + 1.2 * r], fill=up)
        t += 1.4 * r
        d.chord([cx - 1.6 * r, t - 0.6 * r, cx + 1.6 * r, t + 1.2 * r], 0, 180, fill=up)

    top = cy - h / 2 + 0.12 * h
    if kind == 'H':  # jackal alone over nine captives
        jackal(top + 2.2 * u, 1.05)
        captives(top + 4.6 * u, 3, 1.0)
    elif kind in ('E', 'F'):  # king's name over jackal over captives
        prenomen(top, 0.33 * h)
        jackal(top + 0.33 * h + 2.3 * u, 0.9)
        captives(top + 0.33 * h + 4.4 * u, 3 if kind == 'E' else 2, 0.8)
    elif kind == 'G':  # standing jackal over four captives
        d.rectangle([cx - 0.5 * u, top + 0.5 * u, cx + 0.5 * u, top + 6 * u], fill=up)
        d.polygon([(cx - 0.6 * u, top), (cx + 1.6 * u, top + 0.8 * u), (cx + 0.6 * u, top + 1.4 * u)], fill=up)
        captives(top + 7.5 * u, 2, 0.9)
    else:  # A-D: name seals, prenomen and epithet signs
        prenomen(top, 0.42 * h)
        y = top + 0.48 * h
        for i in range(5):
            x0 = cx - 2.6 * u + (i % 2) * 0.7 * u
            d.rectangle([x0, y, x0 + 5.2 * u - (i % 3) * 0.9 * u, y + 0.7 * u], fill=up)
            y += 1.5 * u
    im = im.resize((W // S, H // S), Image.BOX)
    return np.asarray(im)


def blocking(name, w_m, h_m, px_per_m, seals, distinct=1.0, holes=(), seed=0, patches=()):
    """A plastered blocking with its seals. `seals`: list of (kind, x_m, y_m from top, angle). `patches`: resealed
    areas (polygons in metres, from top-left) whose plaster is a little different and whose seals are H."""
    W, H = int(w_m * px_per_m), int(h_m * px_per_m)
    hgt = plaster_height(H, W, 30 + seed) * 0.6
    # Blocks of the rubble behind show through as broad, low swellings.
    hgt += 0.25 * spectral(H, 3.0, 40 + seed, W)
    col = plaster_colour(hgt / hgt.max(), None, H, W)
    pcm = px_per_m / 100
    cache = {}
    imp = np.zeros((H, W))
    for kind, x, y, ang in seals:
        key = (kind, round(ang))
        if key not in cache:
            s = draw_seal(kind, pcm)
            cache[key] = np.asarray(Image.fromarray(s).rotate(ang, resample=Image.BICUBIC, expand=True))
        s = cache[key]
        sh, sw = s.shape
        x0, y0 = int(x * px_per_m - sw / 2), int(y * px_per_m - sh / 2)
        xs, ys = max(0, x0), max(0, y0)
        xe, ye = min(W, x0 + sw), min(H, y0 + sh)
        if xe <= xs or ye <= ys:
            continue
        sub = s[ys - y0:ye - y0, xs - x0:xe - x0]
        cur = imp[ys:ye, xs:xe]
        imp[ys:ye, xs:xe] = np.where(np.abs(sub) > np.abs(cur), sub, cur)
    if distinct < 1:
        blur = gaussian_filter(imp, 1.6 / distinct)
        smear = spectral(H, 1.6, 50 + seed, W)
        imp = np.asarray(blur) * (distinct + (1 - distinct) * np.clip(smear * 1.6 - 0.3, 0, 1))
    hgt = hgt + 0.9 * imp
    # Impressions hold a little dust and soot: darker in the field.
    # Only faintly: in Burton's photographs the seals read by their relief in raking light, not as dark marks; the
    # plaster itself is mottled where it was smoothed by hand.
    col *= (1 + 0.035 * np.clip(imp, -1, 0))[..., None]
    col *= (1 + 0.07 * spectral(H, 2.6, 60 + seed, W))[..., None]
    for poly in patches:
        m = Image.new('L', (W, H), 0)
        ImageDraw.Draw(m).polygon([(px * px_per_m, py * px_per_m) for px, py in poly], fill=255)
        m = gaussian_filter(np.asarray(m, float), 3) / 255
        col = col * (1 - 0.1 * m[..., None]) + np.array([170, 160, 146]) * 0.1 * m[..., None]
    alpha = None
    save(f'{name}_albedo', np.clip(col, 0, 255).astype(np.uint8))
    save(f'{name}_normal', normal_map(hgt, 9))


def scatter(r, n, box, kinds, min_d=0.1, angle=25, taken=None):
    """`n` seals at random in `box` (x0, y0, x1, y1 in metres), at least `min_d` apart."""
    out, pts = [], taken if taken is not None else []
    tries = 0
    while len(out) < n and tries < 20000:
        tries += 1
        x, y = r.uniform(box[0], box[2]), r.uniform(box[1], box[3])
        if any((x - a) ** 2 + (y - b) ** 2 < min_d ** 2 for a, b in pts):
            continue
        pts.append((x, y))
        out.append((kinds[len(out) % len(kinds)], x, y, r.normal(0, angle)))
    return out


def inside(poly, x, y):
    c = False
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def doors():
    r = np.random.default_rng(4)
    # Door 4, the first doorway: 1.57 x 2.18 m (TMP), lintel above. Reclosed upper-left (south) corner, about a
    # third of the doorway; the second reclosing a little smaller, inside it.
    w, h = 1.57, 2.18
    first = [(0.0, 0.0), (0.78, 0.0), (0.7, 0.55), (0.45, 0.95), (0.0, 1.05)]
    second = [(0.06, 0.04), (0.6, 0.04), (0.5, 0.5), (0.3, 0.8), (0.06, 0.86)]
    taken = []
    reseal = scatter(r, 28, (0.08, 0.08, 0.55, 0.78), ['H'], 0.085, 20, taken)
    reseal = [s for s in reseal if inside(second, s[1], s[2])]
    rim = [s for s in scatter(r, 40, (0.0, 0.0, 0.78, 1.05), ['H'], 0.085, 20, taken)
           if inside(first, s[1], s[2]) and not inside(second, s[1], s[2])][:7]
    orig = [s for s in scatter(r, 120, (0.08, 0.1, w - 0.08, h - 0.12), list('ABBCDAEBDAEB'), 0.105, 25, taken)
            if not inside(first, s[1], s[2])][:57]
    blocking('door4', w, h, 512, reseal + rim + orig, 1.0, seed=1, patches=[first, second])
    # Door 13, the second doorway: 1.53 x 1.97 m. Same seals, less distinct; the reclosings not quite so large.
    w, h = 1.53, 1.97
    first = [(0.0, 0.0), (0.62, 0.0), (0.56, 0.45), (0.36, 0.78), (0.0, 0.86)]
    taken = []
    reseal = [s for s in scatter(r, 30, (0.06, 0.06, 0.6, 0.84), ['H'], 0.09, 20, taken) if inside(first, s[1], s[2])]
    orig = [s for s in scatter(r, 110, (0.08, 0.1, w - 0.08, h - 0.12), list('ABBCDAEBDAEB'), 0.11, 25, taken)
            if not inside(first, s[1], s[2])][:52]
    blocking('door13', w, h, 512, reseal + orig, 0.55, seed=2, patches=[first])
    # Door 28, the Burial Chamber: 1.38 m wide (plan i.G.11), height not recorded; drawn 1.9 m. 151 impressions;
    # the robbers' hole near the bottom at the right, refilled and sealed with H.
    w, h = 1.38, 1.9
    patch = [(0.78, 1.2), (1.24, 1.16), (1.3, 1.82), (0.74, 1.86)]
    taken = []
    kinds = ['A'] * 55 + ['B'] * 7 + ['C'] + ['E'] * 63 + ['F'] * 21 + ['G'] * 4
    r.shuffle(kinds)
    hseals = [s for s in scatter(r, 30, (0.74, 1.16, 1.3, 1.86), ['H'], 0.085, 20, taken) if inside(patch, s[1], s[2])]
    orig = [s for s in scatter(r, 400, (0.06, 0.06, w - 0.06, h - 0.06), ['A'], 0.082, 25, taken)
            if not inside(patch, s[1], s[2])][:151]
    orig = [(kinds[i], x, y, a) for i, (_, x, y, a) in enumerate(orig)]
    blocking('door28', w, h, 512, hseals + orig, 0.9, seed=3, patches=[patch])
    # Door 171, the Annexe: 1.0 x 1.44 m; only the upper part of its blocking left.
    w, h = 1.0, 1.44
    taken = []
    seals = scatter(r, 40, (0.06, 0.06, 0.94, 0.75), list('CDGE'), 0.1, 25, taken)[:22]
    blocking('door171', w, h, 512, seals, 0.8, seed=5)


# ---------------------------------------------------------------- the passage fill and loose chips: 1024 over 0.8 m
def chips(name='chips', count=2600, rmin=6, rmax=34, flint_p=0.08, flint_t=0.62, matrix=(205, 198, 184)):
    n = 1024
    h = np.zeros((n, n))
    col = np.zeros((n, n, 3)) + np.array(matrix)
    yy, xx = np.mgrid[0:n, 0:n]
    dark = spectral(n, 2.4, 61)
    for i in range(count):
        cx, cy = rng.uniform(0, n, 2)
        rad = rng.uniform(rmin, rmax)
        ang = rng.uniform(0, math.pi)
        a, b = rad, rad * rng.uniform(0.45, 0.9)
        x0, x1 = int(cx - rad - 2), int(cx + rad + 3)
        y0, y1 = int(cy - rad - 2), int(cy + rad + 3)
        ys = np.arange(y0, y1) % n
        xs = np.arange(x0, x1) % n
        gy, gx = np.meshgrid(np.arange(y0, y1) - cy, np.arange(x0, x1) - cx, indexing='ij')
        u = gx * math.cos(ang) + gy * math.sin(ang)
        v = -gx * math.sin(ang) + gy * math.cos(ang)
        # Angular chips: a superellipse with a facet tilt.
        dd = np.abs(u / a) ** 1.4 + np.abs(v / b) ** 1.4
        m = dd < 1
        top = (1 - dd) ** 0.4 * rad / 30 + (u * rng.normal(0, 0.3) + v * rng.normal(0, 0.3)) / 80
        sub = h[np.ix_(ys, xs)]
        new = np.where(m, np.maximum(sub, top + i * 1e-5), sub)
        h[np.ix_(ys, xs)] = new
        flint = dark[int(cy) % n, int(cx) % n] > flint_t and rng.random() < flint_p
        tone = (np.array([96, 88, 80]) if flint else np.array([232, 226, 212])) * rng.uniform(0.85, 1.05)
        c = col[np.ix_(ys, xs)]
        col[np.ix_(ys, xs)] = np.where((m & (new > sub - 1e-9) & (new == np.maximum(sub, top + i * 1e-5)))[..., None], tone * (0.85 + 0.15 * np.clip(top, 0, 1))[..., None], c)
    hh = (h - h.min()) / (h.max() - h.min())
    col *= (0.65 + 0.35 * hh)[..., None]
    save(f'{name}_albedo', np.clip(col, 0, 255).astype(np.uint8))
    save(f'{name}_normal', normal_map(hh, 10))


def gravel():
    # The valley floor: small chips of limestone in a dusty matrix, a few of flint; 1024 px over 1.2 m.
    chips('gravel', 3200, 3, 14, 0.06, 0.3, (220, 204, 178))


def cliff():
    # The Theban limestone in the cliffs: beds lying flat, weathered warm, cracked; 1024 px over 12 m.
    n = 1024
    yy = np.arange(n)[:, None] / n
    warp = spectral(n, 2.6, 120)
    beds = np.sin((yy * 23 + warp * 2.5) * np.pi * 2) * 0.5 + 0.5
    fine = spectral(n, 1.4, 121)
    big = spectral(n, 2.4, 122)
    h = 0.2 * beds + 0.55 * big + 0.25 * fine
    cracks = np.clip(1 - np.abs(spectral(n, 1.9, 123) - 0.5) * 60, 0, 1) * (spectral(n, 2.5, 124) > 0.45)
    stain = spectral(n, 2.2, 125)
    col = rgb(np.clip(0.25 + 0.9 * (0.65 * big + 0.1 * beds + 0.25 * fine), 0, 1), (150, 118, 84), (242, 222, 190)).astype(float)
    col *= (0.8 + 0.2 * stain)[..., None]
    col *= (1 - 0.35 * cracks)[..., None]
    col *= (0.85 + 0.15 * fine)[..., None]
    save('cliff_albedo', np.clip(col, 0, 255).astype(np.uint8))
    save('cliff_normal', normal_map(h - 0.3 * cracks, 6))


# ---------------------------------------------------------------- gilded gesso: 512 over 0.4 m
def gilt():
    n = 512
    h = 0.7 * spectral(n, 2.2, 90) + 0.3 * spectral(n, 1.0, 91)
    # Roughness/metal map (glTF layout: G roughness, B metal): worn, rubbed and dusty in places.
    wear = spectral(n, 2.0, 92)
    rough = 0.28 + 0.3 * np.clip(wear - 0.45, 0, 1) * 2
    mr = np.zeros((n, n, 3), np.uint8)
    mr[..., 1] = np.clip(rough * 255, 0, 255)
    mr[..., 2] = np.clip((1 - 0.25 * np.clip(wear - 0.7, 0, 1) * 3) * 255, 0, 255)
    save('gilt_normal', normal_map(h, 3))
    save('gilt_mr', mr)
    # The cow couch: gold covered with sunk trefoil spots of dark blue paste (card 73). Albedo + metal.
    m = 512
    al = np.zeros((m, m, 3)) + np.array([255, 205, 120])
    met = np.zeros((m, m, 3), np.uint8)
    met[..., 1] = 80
    met[..., 2] = 255
    img = Image.new('L', (m * 2, m * 2), 0)
    d = ImageDraw.Draw(img)
    r2 = np.random.default_rng(73)
    for row in range(6):
        for col in range(6):
            cx = (col + 0.5 * (row % 2) + 0.15) * m * 2 / 6
            cy = (row + 0.2) * m * 2 / 6
            s = m * 2 / 6 * 0.13
            for ang in (90, 210, 330):
                a = math.radians(ang + r2.normal(0, 8))
                x, y = cx + math.cos(a) * s * 1.1, cy - math.sin(a) * s * 1.1
                T = m * 2
                for ox in (-T, 0, T):
                    for oy in (-T, 0, T):
                        d.ellipse([x + ox - s, y + oy - s, x + ox + s, y + oy + s], fill=255)
    spots = np.asarray(img.resize((m, m), Image.BOX)) / 255
    al = al * (1 - spots[..., None]) + np.array([22, 34, 70]) * spots[..., None]
    met[..., 2] = np.clip(255 * (1 - spots), 0, 255).astype(np.uint8)
    met[..., 1] = np.clip(255 * (0.32 + 0.3 * spots), 0, 255).astype(np.uint8)
    save('cow_albedo', np.clip(al, 0, 255).astype(np.uint8))
    save('cow_mr', met)


HALF = {'gravel_normal', 'cliff_normal', 'cliff_albedo', 'door171_normal', 'door171_albedo'}


def encode():
    os.makedirs(DEST, exist_ok=True)
    for f in sorted(os.listdir(OUT)):
        if not f.endswith('.png') or f.startswith('_'):
            continue
        name = f[:-4]
        src = os.path.join(OUT, f)
        dst = os.path.join(DEST, f'{name}.ktx2')
        if os.path.exists(dst) and os.path.getmtime(dst) > os.path.getmtime(src):
            continue
        if name in HALF:
            # Seen from a distance or underfoot only: half the size is enough, and a quarter of the bytes.
            im = Image.open(src)
            src = os.path.join(OUT, f'_{name}.png')
            im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(src)
        if name.endswith('_normal'):
            # ETC1S: a quarter the size of UASTC, which matters on a slow line; rough stone hides the blocks.
            flags = ['-etc1s', '-q', '180', '-comp_level', '2', '-normal_map', '-linear']
        elif name.endswith('_mr'):
            flags = ['-uastc', '-uastc_level', '1', '-uastc_rdo_l', '2.0', '-linear']
        else:
            flags = ['-etc1s', '-q', '200', '-comp_level', '2']
        subprocess.run(['basisu', '-ktx2', '-mipmap', *flags, src, '-output_file', dst], check=True, stdout=subprocess.DEVNULL)


if __name__ == '__main__':
    steps = sys.argv[1:] or ['rock', 'plaster', 'doors', 'chips', 'gravel', 'cliff', 'gilt', 'encode']
    for s in steps:
        print(s, flush=True)
        globals()[s]()

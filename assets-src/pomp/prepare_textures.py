"""Pompeii (/pomp): material textures for the 79 AD town.

Inputs (all CC0, downloaded to raw/tex/, see fetch list below):
  Poly Haven (https://polyhaven.com, CC0), 2k JPG diffuse + nor_gl:
    grey_stone_path, large_grey_tiles, medieval_blocks_03, broken_wall, old_planks_02,
    white_stucco, leafy_grass
  ambientCG (https://ambientcg.com, CC0), 2K-JPG / 2K-PNG zips, Color + NormalGL (+ Opacity):
    Ground111, Plaster001, Marble001, Ground023, LeafSet022, LeafSet017
  roof tiles (tegula + imbrex): procedural, made here.
Colour grading targets come from Wikimedia Commons photos of the ruins (raw/commons/, used only
for measuring, not shipped).

Output: apps/pomp/public/tex/<name>_albedo.jpg and <name>_normal.jpg (q85), leaf cards as
<name>_albedo.png (RGBA) + <name>_normal.jpg. Normals are OpenGL convention (+Y = image top),
as both sources ship them; nothing is flipped.

Fetch (into raw/tex/):
  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/<id>/<id>_{diff,nor_gl}_2k.jpg -> ph_<id>/
  https://ambientcg.com/get?file=<id>_2K-JPG.zip (or _2K-PNG.zip) -> acg_<id>_2K-JPG/ (unzipped)
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw/tex')
OUT = os.path.join(HERE, '../../apps/pomp/public/tex')
Q = 85


def s2l(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def l2s(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def load(p, mode='RGB'):
    return np.asarray(Image.open(os.path.join(RAW, p)).convert(mode)).astype(np.float32) / 255


def down(a, size):
    """Tile-safe box downscale by an integer factor."""
    f = a.shape[0] // size
    if f <= 1:
        return a
    h, w = a.shape[:2]
    return a.reshape(h // f, f, w // f, f, -1).mean((1, 3)).squeeze()


def save_rgb(a, name):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(
        os.path.join(OUT, name), quality=Q, optimize=True)


def grade(rgb, target, contrast=1.0, blur_px=0, sat=1.0):
    """Match the mean colour (linear) to a target sRGB measured on photos of Pompeii.
    contrast scales the luminance deviation from the mean (1 = keep the scan's own);
    sat < 1 pulls each texel's hue toward the mean hue (moss, blue-grey slabs)."""
    lin = s2l(rgb)
    if blur_px:
        # soften very fine detail that shimmers in VR
        lin = ndimage.gaussian_filter(lin, (blur_px, blur_px, 0), mode='wrap')
    m = lin.reshape(-1, 3).mean(0)
    t = s2l(np.array(target, np.float32) / 255)
    lin = lin * (t / m)
    if contrast != 1.0:
        lum = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        lm = lum.mean()
        k = (lm + (lum - lm) * contrast) / np.maximum(lum, 1e-5)
        lin = lin * k[..., None]
    if sat != 1.0:
        Y = np.array([0.2126, 0.7152, 0.0722], np.float32)
        lum = np.maximum(lin @ Y, 1e-5)[..., None]
        chroma = lin / lum
        mc = (lin.reshape(-1, 3).mean(0) / (lin.reshape(-1, 3).mean(0) @ Y))
        lin = lum * (mc + (chroma - mc) * sat)
    return l2s(lin)


def normal_from_rgb(n_rgb, size, strength=1.0):
    v = n_rgb * 2 - 1
    v = down(v, size)
    v[..., :2] *= strength
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return v * 0.5 + 0.5


def normal_from_height(h, px_m, strength=1.0):
    """h in metres, rows top->bottom; OpenGL: green = +Y toward the image top."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px_m)
    gy_up = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * px_m)
    n = np.stack([-gx * strength, -gy_up * strength, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


# name: (colour, normal, out size, target sRGB mean, contrast, normal strength, blur px, saturation)
# Targets (mean over the whole tile, joints included), measured on Commons photos:
#  paving   Via di Castricio / Vicolo di Tesmo basalt tops r/g 1.03-1.04, dark grey; lava ~0.14 albedo
#  sidewalk cocciopesto floor, House of the Labyrinth (r/g 1.12) mixed with beaten earth
#  forum    Forum portico travertine in sun 178,174,163 (b/g 0.935), lifted to ~0.5 albedo
#  tufa     Vicolo di Tesmo tufa pier (r/g 1.19) and Forum tufa columns (neutral): averaged
#  opus     grey lava rubble wall (neutral) + Forum's Sarno-limestone rubble wall (r/g 1.09, b/g 0.86)
#  tiles    tegula finds and weathered roof tegulae, terracotta r/g ~1.45
MATS = {
    'paving':    ('ph_grey_stone_path/grey_stone_path_diff_2k.jpg', 'ph_grey_stone_path/grey_stone_path_nor_gl_2k.jpg', 2048, (110, 106, 101), 0.9, 1.0, 0, 0.8),
    'sidewalk':  ('acg_Ground111_2K-JPG/Ground111_2K-JPG_Color.jpg', 'acg_Ground111_2K-JPG/Ground111_2K-JPG_NormalGL.jpg', 1024, (138, 121, 108), 0.85, 1.0, 0, 1.0),
    'forum':     ('ph_large_grey_tiles/large_grey_tiles_diff_2k.jpg', 'ph_large_grey_tiles/large_grey_tiles_nor_gl_2k.jpg', 1024, (196, 190, 177), 0.7, 1.0, 0, 0.35),
    'plaster':   ('acg_Plaster001_2K-JPG/Plaster001_2K-JPG_Color.jpg', 'acg_Plaster001_2K-JPG/Plaster001_2K-JPG_NormalGL.jpg', 1024, (226, 224, 219), 0.55, 0.7, 0, 0.5),
    'tufa':      ('ph_medieval_blocks_03/medieval_blocks_03_diff_2k.jpg', 'ph_medieval_blocks_03/medieval_blocks_03_nor_gl_2k.jpg', 1024, (134, 123, 112), 0.9, 1.0, 0, 1.0),
    'opus':      ('ph_broken_wall/broken_wall_diff_2k.jpg', 'ph_broken_wall/broken_wall_nor_gl_2k.jpg', 1024, (124, 118, 110), 0.9, 1.0, 0, 1.0),
    'marble':    ('acg_Marble001_2K-JPG/Marble001_2K-JPG_Color.jpg', 'acg_Marble001_2K-JPG/Marble001_2K-JPG_NormalGL.jpg', 1024, (226, 224, 219), 1.0, 0.5, 0, 0.6),
    'wood':      ('ph_old_planks_02/old_planks_02_diff_2k.jpg', 'ph_old_planks_02/old_planks_02_nor_gl_2k.jpg', 1024, (118, 106, 93), 1.0, 1.0, 0, 1.0),
    'soil':      ('acg_Ground023_2K-JPG/Ground023_2K-JPG_Color.jpg', 'acg_Ground023_2K-JPG/Ground023_2K-JPG_NormalGL.jpg', 1024, (92, 78, 64), 0.9, 1.0, 0, 1.0),
    'stucco_col': ('ph_white_stucco/white_stucco_diff_2k.jpg', 'ph_white_stucco/white_stucco_nor_gl_2k.jpg', 1024, (224, 219, 208), 1.0, 0.6, 0, 0.6),
    'grass':     ('ph_leafy_grass/leafy_grass_diff_2k.jpg', 'ph_leafy_grass/leafy_grass_nor_gl_2k.jpg', 1024, (104, 106, 66), 0.9, 1.0, 0, 1.0),
}


def material(name):
    c, n, size, target, contrast, nstr, blur, sat = MATS[name]
    rgb = down(load(c), size)
    save_rgb(grade(rgb, target, contrast, blur, sat), f'{name}_albedo.jpg')
    save_rgb(normal_from_rgb(load(n), size, nstr), f'{name}_normal.jpg')


def fbm(shape, seed, octaves=5, base=4):
    """Tileable value noise (sum of wrapped, upsampled random grids), mean 0."""
    rng = np.random.default_rng(seed)
    out = np.zeros(shape, np.float32)
    amp = 1.0
    for o in range(octaves):
        g = base * 2 ** o
        r = rng.standard_normal((g, g)).astype(np.float32)
        z = ndimage.zoom(np.tile(r, (3, 3)), shape[0] / g, order=3)[shape[0]:2 * shape[0], shape[1]:2 * shape[1]]
        out += amp * z
        amp *= 0.5
    return out / out.std()


def tiles():
    """Roman roof: tegulae (flat, flanged, 0.50 m wide, 0.61 m long, ~0.11 m overlap, so 0.50 m
    of each shows) in columns down the slope, imbrices (half-round, ~0.17 m wide at the lower end,
    0.14 m at the upper, ~0.08 m high) over the joints. Tile = 2.0 x 2.0 m: four columns, four
    courses. Image top = upslope (ridge); imbrices run vertically, centred every 0.5 m from x = 0."""
    N, M = 1024, 2.0
    px = M / N
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) * px          # x across, y down the image
    v = M - y                                                     # upslope distance
    L, W, T = 0.5, 0.5, 0.025                                     # visible course, column width, thickness
    K = int(M / W)
    rng = np.random.default_rng(79)
    col = np.floor(x / W).astype(int) % K
    crs = np.floor(v / L).astype(int) % K
    fv = (v % L) / L                                              # 0 at a tile's lower edge
    # tegula pan: lower edge sits on the course below -> sawtooth, slight dish across
    u = (x % W) / W
    teg = T * (1 - fv) + 0.004 * np.sin(np.pi * u)
    # imbrex over each joint
    dx = np.minimum(x % W, W - x % W)                             # distance to the nearest joint
    fvi = ((v + 0.06) % L) / L                                    # imbrex courses offset 6 cm
    r = 0.085 - 0.015 * fvi                                       # tapers upslope
    hump = np.sqrt(np.clip(r ** 2 - dx ** 2, 0, None)) / 0.085 * 0.075
    imb = np.where(dx < r, 0.03 + hump + 0.015 * (1 - fvi), 0)
    h = np.maximum(teg, imb)
    h = ndimage.gaussian_filter(h, 1.5, mode='wrap')             # rounded edges
    h += 0.0015 * fbm((N, N), 1, 6, 8)                            # hand-made unevenness
    # albedo: per-piece colour, cavity darkening, rain streaks, lime/lichen
    jx = np.floor((x + W / 2) / W).astype(int) % K
    ki = np.floor((v + 0.06) / L).astype(int) % K
    pid = np.where(imb > teg, K * K + jx * K + ki, col * K + crs)
    n = 2 * K * K
    shade = np.clip(rng.normal(1.0, 0.13, n), 0.7, 1.3)[pid]
    hue = rng.normal(0.0, 0.07, n)[pid]
    base = np.array([164, 104, 78], np.float32) / 255             # terracotta, from tegula photos
    lin = s2l(base)[None, None, :] * shade[..., None]
    lin[..., 0] *= 1 + hue
    lin[..., 2] *= 1 - 1.5 * hue
    streak = ndimage.gaussian_filter(fbm((N, N), 2, 6, 8), (18, 1.5), mode='wrap')
    streak /= streak.std()
    grime = np.clip(0.45 + 0.3 * streak + 0.25 * fbm((N, N), 4, 4, 4), 0, 1)
    grey = lin.mean(-1, keepdims=True) * np.array([1.0, 0.96, 0.88])
    lin = lin * (1 - 0.35 * grime[..., None]) + grey * 0.35 * grime[..., None]
    lin *= (1 - 0.18 * np.clip(streak, 0, None))[..., None]       # darker wet tracks
    # a few lichen rosettes, clustered where the grime is
    seeds = (rng.random((N, N)) > 0.99993) & (grime > 0.55)
    lich = ndimage.gaussian_filter(seeds.astype(np.float32), 5, mode='wrap')
    lich = np.clip(lich / max(lich.max(), 1e-6) * 2.5, 0, 1) * np.clip(0.6 + 0.4 * fbm((N, N), 5, 3, 64), 0, 1)
    lich = lich[..., None]
    lin = lin * (1 - 0.45 * lich) + np.array([0.40, 0.40, 0.31]) * 0.45 * lich
    cav = h - ndimage.gaussian_filter(h, 20, mode='wrap')          # contact shadow by the imbrices and steps
    ao = np.clip(1 + cav * 14, 0.5, 1.08)
    lin *= ao[..., None]
    lin *= (1 + 0.07 * fbm((N, N), 3, 4, 64))[..., None]
    rgb = l2s(lin)
    save_rgb(grade(rgb, (155, 105, 82)), 'tiles_albedo.jpg')
    save_rgb(normal_from_height(h, px), 'tiles_normal.jpg')


def leaves_from_atlas(folder, prefix):
    """Cut single leaves out of an ambientCG leaf atlas: list of (rgba, normal) crops."""
    c = load(f'{folder}/{prefix}_Color.png')
    a = load(f'{folder}/{prefix}_Opacity.png', 'L')
    n = load(f'{folder}/{prefix}_NormalGL.png')
    lab, k = ndimage.label(a > 0.5)
    out = []
    for sl in ndimage.find_objects(lab):
        if (sl[0].stop - sl[0].start) * (sl[1].stop - sl[1].start) < 4000:
            continue
        out.append((np.dstack([c[sl], a[sl]]), n[sl]))
    return out


def paste_leaf(canvas, ncanvas, leaf, cx, cy, length_px, ang, tint, wrap=False):
    rgba, nrm = leaf
    h, w = rgba.shape[:2]
    scale = length_px / max(h, w)
    s = (max(2, int(w * scale)), max(2, int(h * scale)))
    im = Image.fromarray((rgba * 255).astype(np.uint8), 'RGBA').resize(s, Image.LANCZOS).rotate(ang, Image.BICUBIC, expand=True)
    nm = Image.fromarray((nrm * 255).astype(np.uint8)).resize(s, Image.LANCZOS).rotate(ang, Image.BICUBIC, expand=True)
    L = np.asarray(im).astype(np.float32) / 255
    nv = np.asarray(nm).astype(np.float32) / 255 * 2 - 1
    t = np.radians(ang)                                           # rotate the tangent-space XY too
    nx = nv[..., 0] * np.cos(t) - nv[..., 1] * np.sin(t)
    ny = nv[..., 0] * np.sin(t) + nv[..., 1] * np.cos(t)
    nv = np.dstack([nx, ny, nv[..., 2]])
    al = L[..., 3:4]
    col = L[..., :3] * np.array(tint, np.float32)
    H, Wd = canvas.shape[:2]
    y0, x0 = int(cy - L.shape[0] / 2), int(cx - L.shape[1] / 2)
    offs = [0, -Wd, Wd] if wrap else [0]
    for ox in offs:
        ys, xs = slice(max(0, y0), min(H, y0 + L.shape[0])), slice(max(0, x0 + ox), min(Wd, x0 + ox + L.shape[1]))
        if ys.start >= ys.stop or xs.start >= xs.stop:
            continue
        sy = slice(ys.start - y0, ys.stop - y0)
        sx = slice(xs.start - x0 - ox, xs.stop - x0 - ox)
        A = al[sy, sx]
        canvas[ys, xs, :3] = canvas[ys, xs, :3] * (1 - A) + col[sy, sx] * A
        canvas[ys, xs, 3:4] = np.maximum(canvas[ys, xs, 3:4], A)
        ncanvas[ys, xs] = ncanvas[ys, xs] * (1 - A) + nv[sy, sx] * A


def finish_card(canvas, ncanvas, name):
    a = canvas[..., 3]
    # bleed leaf colour into transparent texels so mipmaps don't fringe dark
    rgb = canvas[..., :3].copy()
    m = a > 0.05
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    rgb = rgb[idx[0], idx[1]]
    rgb = np.where(m[..., None], canvas[..., :3], ndimage.gaussian_filter(rgb, (3, 3, 0)))
    img = np.dstack([np.clip(rgb, 0, 1), a])
    Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, f'{name}_albedo.png'), optimize=True)
    n = ncanvas.copy()
    n[~m] = [0, 0, 1]
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save_rgb(n * 0.5 + 0.5, f'{name}_normal.jpg')


def stem(canvas, ncanvas, pts, width, colour):
    """Draw a soft brown stem along a polyline (canvas pixels)."""
    H, W = canvas.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.full((H, W), 1e9, np.float32)
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        for ox in (0, -W, W):
            px, py = xx - (x0 + ox), yy - y0
            dx, dy = x1 - x0, y1 - y0
            t = np.clip((px * dx + py * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
            d = np.minimum(d, np.hypot(px - t * dx, py - t * dy))
    A = np.clip(width / 2 + 0.5 - d, 0, 1)[..., None]
    canvas[..., :3] = canvas[..., :3] * (1 - A) + np.array(colour) * A
    canvas[..., 3:4] = np.maximum(canvas[..., 3:4], A)
    ncanvas[:] = ncanvas * (1 - A) + np.array([0, 0, 1.0]) * A


def leaf_cards():
    rng = np.random.default_rng(23)
    S = 512
    # broad shrub (laurel-like): leaves radiating from the base, darker and smaller inside
    laurel = leaves_from_atlas('acg_LeafSet022_2K-PNG', 'LeafSet022_2K-PNG')
    can = np.zeros((S, S, 4), np.float32)
    nc = np.tile(np.array([0, 0, 1.0], np.float32), (S, S, 1))
    for i in range(230):
        depth = i / 230                                           # back to front
        r = rng.uniform(0.15, 1.0) ** 0.7
        th = rng.uniform(np.radians(15), np.radians(165))
        cx = S / 2 + np.cos(th) * r * S * 0.42
        cy = S * 0.98 - np.sin(th) * r * S * 0.82
        ang = np.degrees(th) - 90 + rng.normal(0, 25)            # tips point outward
        k = 0.55 + 0.45 * depth
        tint = (0.62 * k, 0.72 * k, 0.5 * k)                     # laurel/box: dark, slightly blue-green
        lf = laurel[rng.integers(len(laurel))]
        paste_leaf(can, nc, lf, cx, cy, rng.uniform(38, 54), ang, tint)
    finish_card(can, nc, 'leaf_shrub')
    # ivy garland: a stem across the card that tiles left-right, ivy leaves along it
    ivy = leaves_from_atlas('acg_LeafSet017_2K-PNG', 'LeafSet017_2K-PNG')
    can = np.zeros((S, S, 4), np.float32)
    nc = np.tile(np.array([0, 0, 1.0], np.float32), (S, S, 1))
    xs = np.linspace(0, S, 33)
    ys = S * 0.45 + S * 0.10 * np.sin(xs / S * 2 * np.pi) + S * 0.04 * np.sin(xs / S * 6 * np.pi + 1)
    pts = list(zip(xs, ys))
    stem(can, nc, pts, 4, (0.25, 0.18, 0.11))
    for i in range(95):
        j = rng.uniform(0, S)
        yj = np.interp(j, xs, ys)
        side = rng.choice([-1, 1])
        off = rng.uniform(10, 60) * side
        k = rng.uniform(0.7, 1.0)
        tint = (0.6 * k, 0.75 * k, 0.55 * k)
        lf = ivy[rng.integers(len(ivy))]
        ang = (90 if side < 0 else -90) + rng.normal(0, 30)
        paste_leaf(can, nc, lf, j, yj + off, rng.uniform(34, 50), ang, tint, wrap=True)
    finish_card(can, nc, 'leaf_ivy')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:]
    for name in MATS:
        if not only or name in only:
            material(name)
    if not only or 'tiles' in only:
        tiles()
    if not only or 'leaves' in only:
        leaf_cards()

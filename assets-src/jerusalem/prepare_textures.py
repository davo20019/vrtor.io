"""Jerusalem (/jerusalem): surface textures for the city of AD 33.

Inputs: Poly Haven (https://polyhaven.com, CC0), 2k JPG diffuse + nor_gl, into raw/tex/ph_<id>/:
  rock_boulder_dry (limestone grain), stone_wall (rubble), rock_surface, rocky_terrain_02, dry_ground_rocks,
  bark_willow, old_planks_02, white_plaster_rough_01, sparse_grass
  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/<id>/<id>_{diff,nor_gl}_2k.jpg

Made here:
  ashlar   Herodian masonry as on the Temple Mount's walls: courses 1.07 m high (Warren's average, 1.02 to 1.22),
           blocks 2.5 to 7 m long, drafted margins 8 cm wide and 1 cm deep round a flat, finely dressed boss. One
           repeat is 12.84 x 6.42 m (6 courses). Grain from rock_boulder_dry.
  paving   the Herodian street: big rectangular slabs, 0.9 to 2.4 m by 0.7 to 1.4 m, tight joints. One repeat 8 x 8 m.
  rubble   the Lower City's walls of field stones, from stone_wall, graded paler.
  plaster, ground, soil, rock, bark, wood: graded scans.
Colours are graded to the mean of the stone in daylight photographs of the Western Wall and the excavated Herodian
street (measured by eye from Wikimedia Commons photos listed in SOURCES.md; not shipped).

Output: apps/jerusalem/public/tex/<name>_albedo.jpg and <name>_normal.jpg (OpenGL normals, q85, 1024 px).
Usage: python prepare_textures.py <raw/tex dir>
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../apps/jerusalem/public/tex')
RAW = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw/tex')
S = 1024


def s2l(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def l2s(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def load(id_, kind, size=S):
    im = Image.open(os.path.join(RAW, f'ph_{id_}', f'{id_}_{kind}_2k.jpg')).convert('RGB')
    return np.asarray(im.resize((size, size), Image.LANCZOS)).astype(np.float32) / 255


def grade(rgb, target, contrast=1.0, blur=0.0, sat=1.0, lum_only=False):
    lin = s2l(rgb)
    if blur: lin = ndimage.gaussian_filter(lin, (blur, blur, 0), mode='wrap')
    m = lin.reshape(-1, 3).mean(0); t = s2l(np.array(target, np.float32) / 255)
    Y = np.array([0.2126, 0.7152, 0.0722], np.float32)
    # lum_only: keep the scan's own hues (a grey stone in green grass stays grey), match the brightness only.
    lin = lin * ((t @ Y) / (m @ Y) if lum_only else (t / m))
    lum = np.maximum(lin @ Y, 1e-5)
    if contrast != 1.0:
        lm = lum.mean(); k = (lm + (lum - lm) * contrast) / lum; lin = lin * k[..., None]; lum = np.maximum(lin @ Y, 1e-5)
    if sat != 1.0:
        mc = lin.reshape(-1, 3).mean(0); mc = mc / (mc @ Y)
        lin = lum[..., None] * (mc + (lin / lum[..., None] - mc) * sat)
    return l2s(lin)


def save(a, name):
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=85, optimize=True)


def height_to_normal(h, strength):
    gy, gx = np.gradient(h)
    n = np.stack([-gx * strength, gy * strength, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def combine(n_detail, n_macro):
    """Whiteout blend of two OpenGL normal maps given as unit vectors."""
    n = np.stack([n_detail[..., 0] + n_macro[..., 0], n_detail[..., 1] + n_macro[..., 1], n_detail[..., 2] * n_macro[..., 2]], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def nmap(id_, size=S, level=1.0):
    n = load(id_, 'nor_gl', size) * 2 - 1
    n[..., :2] *= level
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def enc(n): return n * 0.5 + 0.5


def blocks(size, rows, row_m, width_m, lengths, rng, margin_m, joint_m):
    """A running-bond layout of blocks: returns (height field 0..1 with sunk margins, per-block tone)."""
    px = size / width_m
    h = np.ones((size, size), np.float32)
    tone = np.zeros((size, size), np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    for r in range(rows):
        y0, y1 = r * row_m * px, (r + 1) * row_m * px
        x = -rng.uniform(0, lengths[1]) * px
        while x < size:
            L = rng.uniform(*lengths) * px
            x0, x1 = x, x + L
            t = rng.normal(0, 1)
            for off in (-size, 0, size):     # wrap across the tile's edge
                a0, a1 = x0 + off, x1 + off
                if a1 < 0 or a0 > size: continue
                inb = (xx >= a0) & (xx < a1) & (yy >= y0) & (yy < y1)
                d = np.minimum.reduce([xx - a0, a1 - xx, yy - y0, y1 - yy])
                hv = np.where(d < joint_m * px, 0.0, np.where(d < margin_m * px, 0.55, 1.0))
                h = np.where(inb, hv, h); tone = np.where(inb, t, tone)
            x = x1
    return h, tone


def main():
    rng = np.random.default_rng(7)
    grain = load('rock_boulder_dry', 'diff'); gn = nmap('rock_boulder_dry', level=0.6)

    # ---------------------------------------------------------------- ashlar: 12.84 x 6.42 m, laid in a square tile
    # (the UV's v scale is doubled in the app so a course stays 1.07 m).
    h, tone = blocks(S, 6, 1.07 * 2, 12.84, (2.5, 7.0), rng, 0.09, 0.012)
    # (rows in a square texture of 12.84 m: each row is 2.14 m of texture = one 1.07 m course once v is doubled)
    base = grade(grain, (198, 186, 162), contrast=0.4, blur=1.5)
    lin = s2l(base) * (1 + 0.06 * tone[..., None])
    lin *= (0.62 + 0.38 * np.clip(h, 0, 1))[..., None] ** 0.7   # margins and joints catch dirt and shadow
    save(l2s(lin), 'ashlar_albedo.jpg')
    n = combine(gn, height_to_normal(ndimage.gaussian_filter(h, 1.2), 3.0))
    save(enc(n), 'ashlar_normal.jpg')

    # ---------------------------------------------------------------- paving: slabs, 8 x 8 m
    h2, tone2 = blocks(S, 8, 1.0, 8.0, (0.9, 2.4), rng, 0.02, 0.015)
    g2 = grade(load('rock_surface', 'diff'), (176, 166, 146), contrast=0.7, blur=1.0)
    lin = s2l(g2) * (1 + 0.08 * tone2[..., None]) * (0.7 + 0.3 * h2[..., None])
    save(l2s(lin), 'paving_albedo.jpg')
    save(enc(combine(nmap('rock_surface', level=0.5), height_to_normal(ndimage.gaussian_filter(h2, 1.0), 2.0))), 'paving_normal.jpg')

    # ---------------------------------------------------------------- the rest: graded scans
    for name, id_, target, kw, level in [
        ('rubble', 'stone_wall', (178, 168, 148), dict(contrast=0.75, sat=0.5, blur=0.8), 0.8),
        ('plaster', 'white_plaster_rough_01', (214, 206, 190), dict(contrast=0.5, sat=0.4, blur=1.0), 0.5),
        ('ground', 'rocky_terrain_02', (118, 120, 92), dict(contrast=0.8, sat=0.75, blur=1.2, lum_only=True), 0.6),
        ('grass', 'sparse_grass', (104, 112, 72), dict(contrast=0.8, sat=0.9, blur=1.2, lum_only=True), 0.6),
        ('soil', 'dry_ground_rocks', (150, 128, 104), dict(contrast=0.8, sat=0.8, blur=1.0), 0.6),
        ('rock', 'rock_boulder_dry', (190, 180, 160), dict(contrast=0.8, blur=0.8), 0.8),
        ('bark', 'bark_willow', (92, 86, 78), dict(contrast=0.9, sat=0.5, blur=0.8), 1.0),
        ('wood', 'old_planks_02', (120, 98, 76), dict(contrast=0.8, sat=0.8, blur=0.8), 0.7),
    ]:
        size = 512 if name in ('bark', 'wood') else S
        save(grade(load(id_, 'diff', size), target, **kw), f'{name}_albedo.jpg')
        save(enc(nmap(id_, size, level)), f'{name}_normal.jpg')
    # The ground's detail map (Babylon's DetailMap layout): R = diffuse detail about 0.5, G = normal y, B = roughness,
    # A = normal x. From rocky_terrain_02's luminance and normals, one repeat per 6 m.
    d = s2l(load('rocky_terrain_02', 'diff')) @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    d = ndimage.gaussian_filter(d, 1.0, mode='wrap'); d = 0.5 + 0.5 * (d - d.mean()) / (4 * d.std())
    nn = nmap('rocky_terrain_02', level=0.7)
    rgba = np.stack([np.clip(d, 0, 1), nn[..., 1] * 0.5 + 0.5, np.full_like(d, 0.5), nn[..., 0] * 0.5 + 0.5], -1)
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'ground_detail.png'), optimize=True)
    print('done', sorted(os.listdir(OUT)))


if __name__ == '__main__':
    main()

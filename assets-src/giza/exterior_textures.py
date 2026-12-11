"""The stone of the pyramid's outside (apps/giza/public/tex/out_*), from CC0 photo-scans graded to photographs.

out_stone: weathered limestone. Two Poly Haven scans (CC0) make it: "Worn Rock Natural 01" (2 m, buff limestone with
flaking skin) carries it, and the pitting and dark varnish of "Rock 2" goes over it. Graded to the mean chroma of the
core in seventeen regions of nine photographs (refs/exterior.md): green 0.87 of red, blue 0.84 of green in sRGB.

out_gable: the chevrons over the original entrance, from a photograph (Olaf Tausch, CC BY 3.0), squared up by the
gable's corners as scanned (survey.js ENTRANCE) so each stain lies on its own stone.

    uv run --with numpy --with pillow python -I assets-src/giza/exterior_textures.py
Downloads go to assets-src/giza/.cache (not committed).
"""
import pathlib
import urllib.request

import numpy as np
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
CACHE = HERE / '.cache'
OUT = HERE.parents[1] / 'apps/giza/public/tex'
PH = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/{id}/{id}_{map}_2k.jpg'
MEAN = np.array((172, 151, 128), float)  # sRGB


def get(aid, m):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f'{aid}_{m}.jpg'
    if not path.exists():
        req = urllib.request.Request(PH.format(id=aid, map=m), headers={'User-Agent': 'texture-build/1.0'})
        with urllib.request.urlopen(req, timeout=120) as r:
            path.write_bytes(r.read())
    return Image.open(path).convert('RGB')


def blur(a, radius):
    """A wrapped Gaussian blur, so the tile stays seamless."""
    pad = int(radius * 3)
    b = np.pad(a, ((pad, pad), (pad, pad)) + ((0, 0),) * (a.ndim - 2), mode='wrap')
    img = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    return np.asarray(img, float)[pad:-pad, pad:-pad]


def flat(a, radius):
    """Take out light and shade broader than `radius` px, so the tile's repeat doesn't show."""
    return a - blur(a, radius) + a.reshape(-1, a.shape[-1]).mean(0)


def save(name, a, quality):
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    img.save(OUT / name, quality=quality, optimize=True, progressive=True, subsampling=0 if 'normal' in name else 2)
    print(name, (OUT / name).stat().st_size // 1024, 'KB')


PHOTO = ('https://commons.wikimedia.org/w/index.php?title=Special:FilePath/'
         'Pyramid%20of%20Khufu%20-%20Entrance.jpg&width=1920')
# Corners in the 1920 px photograph, and where they are: metres west-to-east of the passage's line, and height.
CORNERS = [((934, 228), (0, 25.62)), ((1347, 562), (-3.78, 22.33)), ((538, 528), (3.78, 22.33)), ((930, 555), (0, 22.62)),
           ((1300, 848), (-3.37, 19.65)), ((923, 845), (0, 19.95)), ((1145, 1005), (-2.09, 18.15)), ((755, 980), (2.09, 18.15))]
GABLE = dict(half=4.6, y0=17.2, size=9.2)  # the picture's extent, m (exterior-stone.js reads it the same way)


def gable():
    path = CACHE / 'entrance.jpg'
    if not path.exists():
        req = urllib.request.Request(PHOTO, headers={'User-Agent': 'texture-build/1.0'})
        with urllib.request.urlopen(req, timeout=120) as r:
            path.write_bytes(r.read())
    img = Image.open(path).convert('RGB')
    rows = []
    for (x, y), (u, v) in CORNERS:
        x, y, v = x / 1000, y / 1000, v - 22
        rows.append([u, v, 1, 0, 0, 0, -x * u, -x * v, -x])
        rows.append([0, 0, 0, u, v, 1, -y * u, -y * v, -y])
    h = np.linalg.svd(np.array(rows))[2][-1].reshape(3, 3)
    n = 1024
    # Picture's left is east, as you see it facing the pyramid.
    px = np.array([[GABLE['size'] / n * -1, 0, GABLE['half']], [0, -GABLE['size'] / n, GABLE['y0'] + GABLE['size'] - 22], [0, 0, 1]])
    c = np.diag((1000, 1000, 1)) @ h @ px
    c /= c[2, 2]
    a = np.asarray(img.transform((n, n), Image.Transform.PERSPECTIVE, c.flatten()[:8], Image.Resampling.BICUBIC), float)
    # The camera's broad light and shade out, by half; the mean to the stone's own.
    b = np.asarray(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.GaussianBlur(140)), float)
    a = a * (a[300:800, 200:820].reshape(-1, 3).mean(0) / np.maximum(b, 30)) ** 0.5
    # The photograph is strongly coloured (it was sharpened and saturated): towards the stone's own.
    g = a.mean(-1, keepdims=True)
    a = g + (a - g) * 0.75
    a *= MEAN / a[300:800, 200:820].reshape(-1, 3).mean(0)
    a = MEAN + (a - MEAN) * 0.78
    save('out_gable.jpg', a, 82)


def main():
    gable()
    worn, rock = (np.asarray(get(i, 'diff'), float) for i in ('worn_rock_natural_01', 'rock_2'))
    ao = np.asarray(get('worn_rock_natural_01', 'ao').convert('L'), float)[..., None]
    # The worn rock's yellow lichen: Giza has none. Its colour there becomes the stone's round it.
    yellow = (worn[..., 1] - worn[..., 2]) > 62
    mask = np.clip(blur((yellow * 255.0)[..., None].repeat(3, -1), 10)[..., :1] / 60, 0, 1)
    luma = worn.mean(-1, keepdims=True)
    chroma = worn.reshape(-1, 3).mean(0) / worn.mean()
    worn = worn * (1 - mask) + (luma * chroma) * mask
    worn = flat(worn, 260)
    # Detail of the two as ratios of their means: the worn rock's whole, the other's varnish and pits faintly.
    d = worn / worn.reshape(-1, 3).mean(0)
    r = flat(rock, 260)
    r = np.clip(r.mean(-1, keepdims=True) / r.mean(), 0.65, 1.2)
    out = np.clip(d, 0.62, 1.45) ** 0.8 * r ** 0.22 * (ao / ao.mean()) ** 0.8
    # Half the scan's own colour variety is kept; the rest is the photographs' chroma.
    grey = out.mean(-1, keepdims=True)
    out = grey + (out - grey) * 0.55
    out /= out.reshape(-1, 3).mean(0)
    save('out_stone_albedo.jpg', out * MEAN, 80)

    # Normals added as slopes.
    n1, n2 = (np.asarray(get(i, 'nor_gl'), float) / 127.5 - 1 for i in ('worn_rock_natural_01', 'rock_2'))
    s = n1[..., :2] / np.maximum(n1[..., 2:], 0.2) * 1.5 + n2[..., :2] / np.maximum(n2[..., 2:], 0.2) * 0.8
    s -= s.reshape(-1, 2).mean(0)
    n = np.concatenate([s, np.ones_like(s[..., :1])], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save('out_stone_normal.jpg', (n + 1) * 127.5, 82)


if __name__ == '__main__':
    main()

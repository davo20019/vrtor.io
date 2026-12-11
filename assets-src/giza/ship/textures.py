"""Photographed surfaces for Khufu's ship (apps/giza/public/tex/ship_*), from CC0 scans by ambientCG.

Wood: "Wood 063" (a rough, weathered board, its grain along u), graded to the colour of the ship's cedar in the museum
photographs (spec.md, "Materials"), with the knots of "Wood 073" laid in and a broad stain along the grain, as the
ship's planks have. Rope: "Rope 001", graded to the pale halfa rope of the lashings.

    python3 -I assets-src/giza/ship/textures.py
Downloads go to assets-src/giza/.cache (not committed). Needs numpy and pillow.
"""
import io
import pathlib
import urllib.request
import zipfile

import numpy as np
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
CACHE = HERE.parent / '.cache'
OUT = HERE.parents[2] / 'apps/giza/public/tex'
# The cedar's mean colour, sRGB, and the rope's.
CEDAR = np.array([116, 80, 55.0])
ROPE = np.array([156, 129, 88.0])


def scan(aid, res):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f'{aid}_{res}.zip'
    if not path.exists():
        req = urllib.request.Request(f'https://ambientcg.com/get?file={aid}_{res}-JPG.zip', headers={'User-Agent': 'texture-build/1.0'})
        with urllib.request.urlopen(req, timeout=120) as r:
            path.write_bytes(r.read())
    z = zipfile.ZipFile(path)
    pick = lambda key: next(n for n in z.namelist() if key in n)
    return {k: Image.open(io.BytesIO(z.read(pick(k)))).convert('RGB') for k in ('_Color', '_NormalGL', '_Roughness')}


def waves(n, seed, fu, fv):
    """A seamless field, 0 mean, unit spread: sines of whole periods, long along u."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:n, 0:n] / n * 2 * np.pi
    f = sum(np.sin(x * rng.integers(0, fu + 1) + y * rng.integers(1, fv + 1) * rng.choice([-1, 1]) + rng.uniform(0, 7)) for _ in range(14))
    return (f - f.mean()) / f.std()


def save(name, img, q):
    img.save(OUT / name, quality=q, optimize=True, progressive=True)
    print('wrote', name, (OUT / name).stat().st_size // 1024, 'KB')


def wood():
    n = 1024
    base, knots = scan('Wood063', '2K'), scan('Wood073', '2K')
    a = np.asarray(base['_Color'].resize((n, n), Image.LANCZOS), float)
    lum = a.mean(2) / a.mean()
    # Its broad light and dark evened out by half, or the repeat shows along a 43 m ship.
    three = Image.fromarray(np.uint8(np.clip(np.tile(lum, (3, 3)) * 120, 0, 255))).filter(ImageFilter.GaussianBlur(48))
    lum = lum / (np.asarray(three, float)[n:2 * n, n:2 * n] / 120) ** 0.6
    # The knots: the dark spots of Wood 073 and the swirl of grain round them, at half its size so they come twice over.
    k = np.asarray(knots['_Color'].resize((n // 2, n // 2), Image.LANCZOS), float).mean(2)
    k = np.tile(k / k.mean(), (2, 2))
    soft = np.asarray(Image.fromarray(np.uint8(np.clip(k * 120, 0, 255))).filter(ImageFilter.GaussianBlur(6)), float) / 120
    # The knots are far darker than any grain; their halo takes the scan's own swirl.
    m = np.clip((0.62 - soft) / 0.2, 0, 1)
    halo = np.asarray(Image.fromarray(np.uint8(m * 255)).filter(ImageFilter.GaussianBlur(16)), float) / 255
    w = np.clip(halo * 2.2, 0, 1)
    # One in two of the repeats, so the knots are 1 m apart rather than half of one.
    keep = np.zeros((n, n)); keep[:n // 2, :n // 2] = 1; keep[n // 2:, n // 2:] = 1
    w *= keep
    lum = lum * (1 - w) + np.clip(k, 0.45, 1.3) * w
    stain = waves(n, 5, 2, 9) * 0.04
    # The old wood's patches, dark and light, a hand or two across and longer along the grain.
    f = np.hypot(np.fft.fftfreq(n)[None, :] * n * 2.2, np.fft.fftfreq(n)[:, None] * n)
    patch = np.fft.ifft2(np.fft.fft2(np.random.default_rng(3).normal(size=(n, n))) * np.exp(-((f / 6) ** 1.2))).real
    stain += patch / patch.std() * 0.04
    v = np.clip(1 + (lum - 1) * 0.75 + stain, 0.2, 1.9)[..., None]
    # Darker wood is redder, lighter wood yellower: the scan's own hue kept for a third.
    hue = a / a.mean(2, keepdims=True)
    hue = hue / hue.reshape(-1, 3).mean(0)
    col = CEDAR * v * (1 + (hue - 1) * 0.35)
    col[..., 1] *= 1 + 0.05 * np.clip(v[..., 0] - 1, -1, 1)
    save('ship_wood_albedo.jpg', Image.fromarray(np.uint8(np.clip(col, 0, 255))), 82)
    save('ship_wood_normal.jpg', base['_NormalGL'].resize((n, n), Image.LANCZOS), 84)
    r = np.asarray(base['_Roughness'].resize((n // 2, n // 2), Image.LANCZOS), float)
    r = np.clip(196 + (r - r.mean()) * 0.8, 0, 255)
    save('ship_wood_rough.jpg', Image.fromarray(np.uint8(r)), 80)


def rope():
    s = scan('Rope001', '1K')
    a = np.asarray(s['_Color'].resize((512, 256), Image.LANCZOS), float)
    v = (a.mean(2) / a.mean())[..., None]
    save('ship_rope_albedo.jpg', Image.fromarray(np.uint8(np.clip(ROPE * v, 0, 255))), 82)
    save('ship_rope_normal.jpg', s['_NormalGL'].resize((512, 256), Image.LANCZOS), 84)


if __name__ == '__main__':
    wood()
    rope()

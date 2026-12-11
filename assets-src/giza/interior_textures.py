"""Photographed surfaces for the inside of the Great Pyramid (apps/giza/public/tex/in_*), from CC0 scans.

The scans give each stone its relief and its small variation of colour; the stone's colour itself comes from the
vertices (assets-src/giza/interior/build.mjs), measured from photographs of each room (refs/interior.md). So each
albedo here is balanced to a neutral mid grey (sRGB 188, half the light), keeping part of the scan's own hues.

  in_<stone>_a.jpg   albedo, mean 188
  in_<stone>_n.jpg   the normal map's x and y in red and green (OpenGL), roughness in blue
  in_macro.jpg       broad stains and flaked patches, read at several metres a repeat: red the patches (rock_2), green
                     the broad tone (rock_face_03), blue fine streaks (rock_surface)

    uv run --with numpy --with pillow python -I assets-src/giza/interior_textures.py
Downloads go to assets-src/giza/.cache (not committed).
"""
import io
import pathlib
import urllib.request
import zipfile

import numpy as np
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
CACHE = HERE / '.cache'
OUT = HERE.parents[1] / 'apps/giza/public/tex'
PH = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/{id}/{id}_{map}_2k.jpg'
ACG = 'https://ambientcg.com/get?file={id}_2K-JPG.zip'

# name: (albedo source, normal source, size, hue kept, contrast kept, relief)
STONES = {
    # The gallery's dressed and worn limestone: a smooth fine rock with a mottled skin.
    'lime': ('rock_08', 'rock_08', 2048, 0.8, 1.0, 1.0),
    # Hewn limestone and bedrock: the tunnel, the subterranean chamber, the backs of core blocks.
    'rough': ('rock_face_03', 'rock_face_03', 1024, 0.45, 1.1, 1.3),
    # Aswan granite, blackened: the crystals of a polished granite, the relief of a dressed rock.
    'granite': ('acg:Granite006B', 'rock_01', 1024, 0.35, 1.15, 1.2),
    'wood': ('brown_planks_09', 'brown_planks_09', 1024, 0.35, 1.0, 1.0),
}


def get(url, name):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / name
    if not path.exists():
        req = urllib.request.Request(url, headers={'User-Agent': 'texture-build/1.0'})
        with urllib.request.urlopen(req, timeout=180) as r:
            path.write_bytes(r.read())
        print('downloaded', name, path.stat().st_size // 1024, 'KB')
    return path


def scan(src, key):
    """One map of a scan: key diff, nor_gl or rough."""
    if src.startswith('acg:'):
        aid = src[4:]
        z = zipfile.ZipFile(get(ACG.format(id=aid), f'{aid}.zip'))
        want = {'diff': '_Color', 'nor_gl': '_NormalGL', 'rough': '_Roughness'}[key]
        return Image.open(io.BytesIO(z.read(next(n for n in z.namelist() if want in n)))).convert('RGB')
    return Image.open(get(PH.format(id=src, map=key), f'{src}_{key}.jpg')).convert('RGB')


def wrapblur(img, radius):
    w, h = img.size
    big = Image.new('RGB', (w * 3, h * 3))
    for i in range(3):
        for j in range(3):
            big.paste(img, (i * w, j * h))
    return np.asarray(big.filter(ImageFilter.GaussianBlur(radius)).crop((w, h, 2 * w, 2 * h)), float)


def balance(img, size, hue, contrast):
    """Neutral mid grey on average, the scan's broad light and shade flattened so its repeat doesn't show."""
    img = img.resize((size, size), Image.LANCZOS)
    a = np.asarray(img, float)
    a = a - wrapblur(img, size / 7) * 0.8
    a += 188 - a.reshape(-1, 3).mean(0)
    grey = a.mean(2, keepdims=True)
    a = grey + (a - grey) * hue
    return 188 + (a - 188) * contrast


def save(name, arr, quality):
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(OUT / name, quality=quality, optimize=True, subsampling=0 if '_n' in name else 2)
    print('wrote', name, (OUT / name).stat().st_size // 1024, 'KB')


def lum(src, size):
    return np.asarray(scan(src, 'diff').resize((size, size), Image.LANCZOS).convert('L'), float)


def stretch(a, lo=2, hi=98):
    p, q = np.percentile(a, [lo, hi])
    return np.clip((a - p) / (q - p), 0, 1) * 255


def main():
    for name, (alb, nor, size, hue, contrast, relief) in STONES.items():
        save(f'in_{name}_a.jpg', balance(scan(alb, 'diff'), size, hue, contrast), 82)
        n = np.asarray(scan(nor, 'nor_gl').resize((size, size), Image.LANCZOS), float)
        r = np.asarray(scan(nor, 'rough').resize((size, size), Image.LANCZOS).convert('L'), float)
        out = np.dstack([127.5 + (n[..., 0] - 127.5) * relief, 127.5 + (n[..., 1] - 127.5) * relief, r])
        save(f'in_{name}_n.jpg', out, 84)
    s = 512
    save('in_macro.jpg', np.dstack([stretch(lum('rock_2', s)), stretch(lum('rock_face_03', s)), stretch(lum('rock_surface', s))]), 88)


if __name__ == '__main__':
    main()

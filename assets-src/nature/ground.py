"""Turf and bare earth for packages/nature: photographs evened out so that they can repeat without showing it.
python3 assets-src/nature/ground.py   (Poly Haven's leafy_grass and ambientCG's Ground023, both CC0, as Pompeii has them)"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
for src, out in (('grass_albedo.jpg', 'turf.webp'), ('soil_albedo.jpg', 'earth.webp')):
    a = np.asarray(Image.open(ROOT / 'apps/pomp/public/tex' / src).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255
    a = a ** 2.2
    low = np.stack([ndimage.gaussian_filter(a[..., k], 60, mode='wrap') for k in range(3)], -1)
    r = np.clip(a / low, 0, 4)  # 1 is the mean, everywhere
    Image.fromarray((np.clip(r / 4, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(ROOT / 'packages/nature/src' / out, quality=82, method=6)
    print(out, r.std((0, 1)).round(2), (ROOT / 'packages/nature/src' / out).stat().st_size)

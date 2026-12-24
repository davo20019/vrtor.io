"""Evens the satellite colours of the Great Wall's hills: fields and quarries ten metres to a pixel read as orange and
purple blots from the wall. Colours are drawn in towards the woods' and the dry grass's; light and dark stay.
Run once after prepare_site.py: python3 assets-src/wall/grade_site.py"""
from pathlib import Path
import numpy as np
from PIL import Image
site = Path(__file__).resolve().parents[2] / 'apps/wall/public/site'
for name in ('near.jpg', 'far.jpg'):
    im = Image.open(site / name); a = np.asarray(im.convert('RGB')).astype(np.float32)
    lum = a @ np.array([.3, .59, .11], np.float32)
    green = np.clip((a[..., 1] - np.maximum(a[..., 0], a[..., 2])) / (lum + 1) * 6 + .5, 0, 1)
    wood, grass = np.array([.93, 1.05, .76]), np.array([1.09, 1.0, .74])
    want = lum[..., None] * (wood * green[..., None] + grass * (1 - green[..., None]))
    # Bare ground is a good deal brighter from space than it looks through its own scrub.
    k = 1 - .3 * np.clip((lum - 105) / 90, 0, 1)
    a = (a * .3 + want * .7) * k[..., None]
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(site / name, quality=88)
    print(name, a.reshape(-1, 3).mean(0).round())

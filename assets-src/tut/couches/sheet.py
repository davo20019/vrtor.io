"""Side-by-side review sheets: Burton's photo (left) and the render through its solved camera (right), with the
render's outline drawn over the photo (cyan) so silhouettes can be compared directly.

  python3 assets-src/tut/couches/sheet.py <renderdir> <outdir>      # sheet-<n>.png for each render_<cam>.png
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
T = json.load(open(os.path.join(HERE, 'trace.json')))


def main(rdir, odir):
    os.makedirs(odir, exist_ok=True)
    k = 0
    for name in sorted(T):
        rp = os.path.join(rdir, f'render_{name}.png')
        if not os.path.exists(rp):
            continue
        k += 1
        photo = Image.open(os.path.join(os.environ.get('TUT_RESEARCH', 'tut-research'), 'photos', T[name]['photo'])).convert('RGB')
        ren = Image.open(rp).convert('RGBA')
        bg = Image.new('RGBA', ren.size, (0, 0, 0, 255))
        ren = Image.alpha_composite(bg, ren).convert('RGB').resize(photo.size)
        # outline: edges of the render's object mask (anything brighter than the dim room box)
        mask = Image.open(os.path.join(rdir, f'mask_{name}.png')).getchannel('A').resize(photo.size)
        mask = mask.point(lambda a: 255 if a > 127 else 0)
        edge = np.asarray(mask.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.MaxFilter(3)))
        ov = np.asarray(photo).copy()
        m = edge > 0
        ov[m] = [0, 230, 255]
        sepia = ImageOps.colorize(ImageOps.grayscale(ren), (30, 20, 10), (245, 225, 190))
        W, H = photo.size
        sheet = Image.new('RGB', (W * 3, H), 'white')
        sheet.paste(photo, (0, 0))
        sheet.paste(Image.fromarray(ov), (W, 0))
        sheet.paste(sepia, (2 * W, 0))
        sheet.save(os.path.join(odir, f'sheet-{k}-{name}.png'))
        print('wrote', os.path.join(odir, f'sheet-{k}-{name}.png'))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

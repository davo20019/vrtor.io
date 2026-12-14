"""Side-by-side review sheets: Burton's photo (left), the photo with this group's render outline over it (cyan,
middle), and the render through the same solved camera in sepia (right).

  python3 assets-src/tut/objects_west/sheet.py <renderdir> <outdir> [cam ...]
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter, ImageOps

PHOTOS = os.path.join(os.environ.get('TUT_RESEARCH', 'tut-research'), 'photos')


def photo(cam):
    for f in os.listdir(PHOTOS):
        if f.startswith(f'Burton_album2_{cam}_'):
            return os.path.join(PHOTOS, f)


def main(rdir, odir, cams):
    os.makedirs(odir, exist_ok=True)
    for k, name in enumerate(cams, 1):
        ph = Image.open(photo(name)).convert('RGB')
        ren = Image.open(os.path.join(rdir, f'render_{name}.png')).convert('RGB').resize(ph.size)
        mask = Image.open(os.path.join(rdir, f'mask_{name}.png')).getchannel('A').resize(ph.size)
        mask = mask.point(lambda a: 255 if a > 127 else 0)
        edge = np.asarray(mask.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.MaxFilter(3)))
        ov = np.asarray(ph).copy()
        ov[edge > 0] = [0, 230, 255]
        sepia = ImageOps.colorize(ImageOps.grayscale(ren), (30, 20, 10), (245, 225, 190))
        W, H = ph.size
        sheet = Image.new('RGB', (W * 3, H), 'white')
        sheet.paste(ph, (0, 0))
        sheet.paste(Image.fromarray(ov), (W, 0))
        sheet.paste(sepia, (2 * W, 0))
        out = os.path.join(odir, f'sheet-{k}-{name}.png')
        sheet.save(out)
        print('wrote', out)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3:])

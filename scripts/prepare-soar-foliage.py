"""Draw a spruce and a broadleaf from the side and above for /soar. Requires Pillow and numpy."""
from pathlib import Path
import math

import numpy as np
from PIL import Image, ImageDraw

rng = np.random.default_rng(12)
rand = rng.uniform
atlas = Image.new('RGBA', (1024, 1536))


def draw_tree(pine):
    # A branch carries smaller sprays of foliage. Sort the sprays separately for each view.
    sprays = []
    tiers = 31 if pine else 19
    for tier in range(tiers):
        y = .16 + tier * .81 / tiers
        width = ((1-y)**.72 if pine else .79 * math.sin((y-.1)*3.48)**.54)
        for i in range(8):
            a = (i + rand(-.3, .3))*math.pi/4 + tier*2.4
            dx, dz = math.cos(a), math.sin(a)
            length = width * rand(.56, 1.07)
            rise = rand(-.11, .025) if pine else rand(.02, .17)
            light = .61 + .40*y + .14*dx + rand(-.17, .12)
            for k in range(18):
                t = (k+1)/18
                side = rand(-1, 1) * (.2 if pine else .34) * width * (1.15-t)
                x, z = dx*length*t-dz*side, dz*length*t+dx*side
                h = y + rise*t*width + rand(-.016, .016) + t*t*.026
                size = (.025 + width*.075)*(1.3-.6*t) if pine else .115
                sprays.append((x, h, z, size, light*(.56 + .58*t)))
    for top in [False, True]:
        im = Image.new('RGBA', (512, 512 if top else 1024))
        d = ImageDraw.Draw(im)
        if not top:
            d.polygon([(245, 1024), (255, 85), (266, 1024)], (95, 64, 44))
        for x, y, z, r, light in sorted(sprays, key=lambda s:s[1 if top else 2]):
            u = 256 + x*230
            v = 256 + z*230 if top else 1024 - y*985
            for i in range(22):
                k = r*190
                px = u + rand(-k, k)
                py = v + rand(-k, k)
                l = int(np.clip(175 * light * rand(.7, 1.23) + (v-py)*2.4, 34, 253))
                color = (l, l, l)
                if pine and not top:
                    d.line((px, py, px + x*rand(2, 13), py + rand(2, 23)), fill=color, width=int(rand(2, 6)))
                else:
                    w = rand(1, 5)
                    d.ellipse((px-w, py-w, px+w, py+w), fill=color)
        atlas.paste(im, (0 if pine else 512, 1024 if top else 0))


draw_tree(True)
draw_tree(False)
atlas.save(Path(__file__).resolve().parents[1] / 'apps/soar/public/terrain/foliage.webp', quality=90)

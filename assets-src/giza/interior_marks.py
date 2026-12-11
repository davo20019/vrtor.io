"""The red paint marks in Campbell's chamber (apps/giza/public/tex/in_marks.png).

The gang's name "Friends of Khufu", with the king's cartouche, from a public-domain drawing of the builders' marks
(Wikimedia Commons, "Khufu work gang names.png", first row), as worn red ochre brush strokes; and a piece of the masons'
levelling line. Paint on a clear ground; row 1 of the image is the name, row 2 the line.

    uv run --with numpy --with pillow python -I assets-src/giza/interior_marks.py
"""
import pathlib
import urllib.request

import numpy as np
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / '.cache/Khufu_work_gang_names.png'
URL = 'https://commons.wikimedia.org/wiki/Special:FilePath/Khufu_work_gang_names.png'
OUT = HERE.parents[1] / 'apps/giza/public/tex/in_marks.png'

if not SRC.exists():
    SRC.parent.mkdir(exist_ok=True)
    req = urllib.request.Request(URL, headers={'User-Agent': 'texture-build/1.0'})
    SRC.write_bytes(urllib.request.urlopen(req, timeout=60).read())

W, H = 1024, 512
rng = np.random.default_rng(7)


def noise(w, h, cell):
    small = rng.random((h // cell + 2, w // cell + 2)) * 255
    return np.asarray(Image.fromarray(small.astype('uint8')).resize((w, h), Image.BICUBIC), float) / 255


row = Image.open(SRC).convert('L').crop((84, 8, 392, 76))
ink = 255 - np.asarray(row, float)
ink = np.clip((ink - 90) / 110, 0, 1)
img = Image.fromarray((ink * 255).astype('uint8')).resize((960, 212), Image.BICUBIC).filter(ImageFilter.GaussianBlur(4))
name = np.zeros((H // 2, W))
name[22:22 + 212, 32:32 + 960] = np.clip((np.asarray(img, float) / 255 - 0.12) / 0.3, 0, 1)
line = np.zeros((H // 2, W))
yy = 128 + 3 * np.sin(np.arange(W) / 90) + (noise(W, 8, 64)[0] - 0.5) * 6
for x in range(30, W - 40):
    line[int(yy[x]) - 5:int(yy[x]) + 5, x] = 1
for t in np.linspace(0, 1, 400):  # the mason's triangle on it
    for a, b in (((470, 128), (510, 60)), ((510, 60), (550, 128))):
        x, y = int(a[0] + (b[0] - a[0]) * t), int(a[1] + (b[1] - a[1]) * t)
        line[y - 4:y + 4, x - 4:x + 4] = 1
a = np.vstack([name, line])
a = np.asarray(Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.6)), float) / 255
# Worn: the paint thin and gone in patches, the stone's grain showing through.
wear = 0.55 * noise(W, H, 40) + 0.3 * noise(W, H, 9) + 0.25 * noise(W, H, 3)
a = np.clip(a * 1.2, 0, 1) * np.clip((wear - 0.3) / 0.28, 0.12, 1) * 0.92
tone = 0.85 + 0.3 * noise(W, H, 24)
rgb = np.stack([np.clip(v * tone, 0, 255) for v in (148, 62, 42)], -1)
Image.fromarray(np.dstack([rgb, a * 255]).astype('uint8'), 'RGBA').save(OUT, optimize=True)
print('wrote', OUT.name, OUT.stat().st_size // 1024, 'KB')

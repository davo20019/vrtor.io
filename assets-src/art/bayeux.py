"""The Bayeux Tapestry: its two photographs joined into one, cut into 32 lengths, each with a relief.

    python -I bayeux.py          raw/bayeux1.jpg + bayeux2.jpg -> work/bayeux/tile_NN_{hi,lo,normal}.png
    ./encode.sh bayeux

The second photograph begins with the last 437 px of the first (found by matching, 0.997). The cloth, 68.38 m long,
is 126,450 px: 1849 to the metre. The relief is inferred, not measured: wool stands over the linen (half a millimetre,
an estimate), and the photograph's light and dark at a stitch's scale is taken as height.
"""
import os

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
RAW, OUT = os.path.join(HERE, 'raw'), os.path.join(HERE, 'work', 'bayeux')
N, X0, X1, Y0, Y1, JOIN = 32, 290, 126740, 86, 1390, 63563
HI, LO, NM = (3840, 1264), (960, 316), (1536, 504)

os.makedirs(OUT, exist_ok=True)
a = np.asarray(Image.open(os.path.join(RAW, 'bayeux1.jpg')).convert('RGB'))
b = Image.open(os.path.join(RAW, 'bayeux2.jpg')).convert('RGB')
b = np.asarray(b.resize((round(b.size[0] * 1464 / 1473), 1464), Image.LANCZOS))


def cut(x0, x1):
    out = np.empty((Y1 - Y0, x1 - x0, 3), np.uint8)
    for x, im, off in ((JOIN, a, 0), (1 << 30, b, JOIN)):
        lo, hi = max(x0, off), min(x1, x)
        if hi > lo:
            out[:, lo - x0:hi - x0] = im[Y0:Y1, lo - off:hi - off]
    k = min(JOIN + 60, x1) - max(JOIN, x0)                  # blended over 60 px
    if 0 < k:
        s = max(JOIN, x0); t = (np.arange(s, s + k) - JOIN)[None, :, None] / 60
        out[:, s - x0:s - x0 + k] = a[Y0:Y1, s:s + k] * (1 - t) + b[Y0:Y1, s - JOIN:s - JOIN + k] * t
    return out


edges = np.round(np.linspace(X0, X1, N + 1)).astype(int)
mm = (X1 - X0) / N / 1849 * 1000 / NM[0]                    # a relief's pixel
for k in range(N):
    x0, x1 = edges[k], edges[k + 1]
    im = cut(x0, x1)
    for n, s in (('hi', HI), ('lo', LO)):
        Image.fromarray(cv2.resize(im, s, interpolation=cv2.INTER_AREA)).save(os.path.join(OUT, f'tile_{k:02d}_{n}.png'), compress_level=2)
    pad = 20
    w = cut(x0 - pad, x1 + pad)
    w = cv2.resize(w, (NM[0] + 16, NM[1]), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(w, cv2.COLOR_RGB2LAB).astype(np.float32)
    linen = cv2.GaussianBlur(cv2.dilate(lab[..., 0], np.ones((25, 25))), (0, 0), 15)
    wool = np.clip((linen - lab[..., 0] - 28) / 30, 0, 1)
    wool = cv2.GaussianBlur(wool, (0, 0), 1.1)
    g = cv2.GaussianBlur
    d = g(lab[..., 0], (0, 0), .7) - g(lab[..., 0], (0, 0), 2.6); d = np.tanh(d / (np.percentile(np.abs(d), 96) + 1e-6))
    slow = g(lab[..., 0], (0, 0), 9) - g(lab[..., 0], (0, 0), 40)       # the linen's creases, where there's no wool
    h = .45 * wool + .10 * d + .015 * slow * (1 - g(wool, (0, 0), 9))
    dx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / 8 / mm; dy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / 8 / mm
    n = np.stack([-dx, dy, np.ones_like(dx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)
    n = np.round((n * .5 + .5) * 255).astype(np.uint8)[:, 8:8 + NM[0]]
    Image.fromarray(n).save(os.path.join(OUT, f'tile_{k:02d}_normal.png'), compress_level=2)
print('bayeux', N, 'tiles of', (X1 - X0) / N / 1849, 'm;', (Y1 - Y0) / 1849, 'm high')

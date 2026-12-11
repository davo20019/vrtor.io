"""The rooms' pictures, into work/tex: plain surfaces drawn here, photographs (Poly Haven CC0, Wikimedia Commons) prepared.

    textures.py and textures2.py draw with these.
"""
import os

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
RAW, PH, OUT = os.path.join(HERE, 'raw'), os.path.join(HERE, 'raw', 'ph'), os.path.join(HERE, 'work', 'tex')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(4)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def noise(n, sigma, m=None):
    """Tiling noise of unit spread, blurred by sigma pixels."""
    a = rng.standard_normal((m or n, n)).astype(np.float32)
    a = cv2.GaussianBlur(np.tile(a, (3, 3)) if sigma > n / 12 else cv2.copyMakeBorder(a, 99, 99, 99, 99, cv2.BORDER_WRAP), (0, 0), sigma)
    a = a[(m or n):2 * (m or n), n:2 * n] if sigma > n / 12 else a[99:-99, 99:-99]
    return (a - a.mean()) / a.std()


def save(name, a, q=90):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name), quality=q)


def plain(name, color, n=512, fine=1.2, mid=1.5, big=1.5):
    v = noise(n, 1.0) * fine + noise(n, 7) * mid + noise(n, 40) * big
    save(name, rgb(color)[None, None] + v[..., None])


def regrade(src, name, color, spread=1.0):
    """A photographed surface brought to a colour: its own variation about its mean kept."""
    a = np.asarray(Image.open(src).convert('RGB'), np.float32)
    save(name, rgb(color) + (a - a.mean((0, 1))) * spread)


def text(name, w, h, bg, lines, pad, border=None):
    """lines: (text, size, font, colour, gap after)."""
    im = Image.new('RGB', (w, h), bg)
    d = ImageDraw.Draw(im)
    y = pad
    for t, size, font, col, gap in lines:
        f = ImageFont.truetype(FONTS[font], size, index=FI.get(font, 0))
        words, line = t.split(' '), ''
        for word in words + [None]:
            if word is None or d.textlength(f'{line} {word}'.strip(), font=f) > w - 2 * pad:
                d.text((pad, y), line, font=f, fill=col); y += int(size * 1.28); line = word or ''
            else:
                line = f'{line} {word}'.strip()
        y += gap
    im.save(os.path.join(OUT, name), quality=92)


FONTS = {'sans': '/System/Library/Fonts/Helvetica.ttc', 'bold': '/System/Library/Fonts/Helvetica.ttc', 'it': '/System/Library/Fonts/HelveticaNeue.ttc', 'serif': '/System/Library/Fonts/Times.ttc'}
FI = {'bold': 1, 'it': 2}


def nb(src, name, size=1100):
    im = Image.open(os.path.join(RAW, src)).convert('RGB')
    im.thumbnail((size, size), Image.LANCZOS)
    im.save(os.path.join(OUT, name), quality=90)

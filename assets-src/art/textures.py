"""The rooms' pictures, into work/tex: plain surfaces drawn here, photographs (Poly Haven CC0, Wikimedia Commons) prepared.

    python textures.py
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

# --- Starry Night
plain('wall_moma.jpg', '#e9e7e1', fine=.8, mid=.6, big=.8)
regrade(os.path.join(PH, 'laminate_floor_02_diff.jpg'), 'floor_moma.jpg', '#c2ad8f', .45)
n = 512
grain = cv2.GaussianBlur(cv2.copyMakeBorder(rng.standard_normal((n, n)).astype(np.float32), 40, 40, 40, 40, cv2.BORDER_WRAP), (0, 0), sigmaX=14, sigmaY=.8)[40:-40, 40:-40]
grain /= grain.std()
rub = np.clip(noise(n, 9) - 1.1, 0, 2)[..., None]
save('frame_black.jpg', rgb('#1e1a17') + grain[..., None] * 3 + rub * rgb('#6b4a2c') * .16)
K = '#222222'
text('label_starry.jpg', 640, 480, '#f4f2ee', [('Vincent van Gogh', 40, 'bold', K, 2), ('Dutch, 1853–1890', 28, 'sans', K, 22), ('The Starry Night', 34, 'it', K, 2), ('Saint Rémy, June 1889', 28, 'sans', K, 22), ('Oil on canvas', 28, 'sans', K, 22), ('Acquired through the Lillie P. Bliss Bequest (by exchange), 1941', 24, 'sans', '#444444', 0)], 36)

# --- The Scream
plain('wall_munch.jpg', '#2b3852', fine=.8, mid=.6, big=.8)
regrade(os.path.join(PH, 'oak_wood_planks_diff.jpg'), 'floor_munch.jpg', '#b09c8c', .5)
plain('felt.jpg', '#3c3e42', 512, 4, 1.5, 1)


def nb(src, name, size=1100):
    im = Image.open(os.path.join(RAW, src)).convert('RGB')
    im.thumbnail((size, size), Image.LANCZOS)
    im.save(os.path.join(OUT, name), quality=90)


for src, name in (('00', 'ashes'), ('01', 'madonna'), ('02', 'dance'), ('03', 'sickroom'), ('05', 'melancholy'), ('06', 'girls'), ('11', 'pines'), ('12', 'moonlight')):
    nb(f'nb/{src}.jpg', f'nb_{name}.jpg')
for src, name in (('nbw/01', 'nb_redfuji'), ('nbw/02', 'nb_storm')):
    nb(f'{src}.jpg', f'{name}.jpg', 800)
nb('nb/08.jpg', 'irises_r.jpg', 1900); nb('nb/09.jpg', 'irises_l.jpg', 1900)
g = rgb('#c08a3c') + noise(n, 1.3)[..., None] * 7 + noise(n, 12)[..., None] * 10
wear = np.clip(noise(n, 5) - 1.3, 0, 2)[..., None]
save('gilt.jpg', g * (1 - wear * .35) + rgb('#7a2f18') * wear * .3)
im = Image.new('RGB', (620, 250), '#b98f45'); d = ImageDraw.Draw(im)
d.rectangle((8, 8, 611, 241), outline='#5a3d14', width=3)
for t, size, y in (('EDVARD MUNCH', 52, 32), ('SKRIK', 62, 92), ('GAVE FRA OLAF SCHOU', 34, 178)):
    f = ImageFont.truetype(FONTS['serif'], size)
    d.text(((620 - d.textlength(t, font=f)) / 2, y), t, font=f, fill='#2c1c08')
im.save(os.path.join(OUT, 'plate_scream.jpg'), quality=92)
text('label_munch.jpg', 300, 560, '#39404f', [('Edvard Munch', 26, 'bold', '#e8e8ea', 2), ('1863–1944', 20, 'sans', '#d0d2d6', 18)], 24)

# --- The Great Wave
plain('wall_met.jpg', '#a7a294', fine=1, mid=.8, big=1)
plain('floor_met.jpg', '#4b4a48', 1024, 3, 2.5, 3)
text('label_wave.jpg', 560, 640, '#efece4', [('Katsushika Hokusai', 36, 'bold', K, 2), ('Japanese, 1760–1849', 26, 'sans', K, 22), ('Under the Wave off Kanagawa, or The Great Wave', 32, 'it', K, 4), ('ca. 1830–32', 26, 'sans', K, 22), ('Woodblock print; ink and color on paper', 26, 'sans', K, 22), ('H. O. Havemeyer Collection, 1929 (JP1847)', 24, 'sans', '#444444', 0)], 36)
text('label_small.jpg', 560, 640, '#efece4', [('Katsushika Hokusai', 36, 'bold', K, 2), ('Japanese, 1760–1849', 26, 'sans', K, 22), ('From the series Thirty-six Views of Mount Fuji', 30, 'it', K, 4), ('ca. 1830–32', 26, 'sans', K, 0)], 36)

# The back of the sheet: the ink showing through in reverse, long mulberry fibres, the arcs of the printer's pad.
fr = np.asarray(Image.open(os.path.join(HERE, 'work', 'wave', 'preview.png')).convert('RGB').resize((2048, 1389)).transpose(Image.FLIP_LEFT_RIGHT), np.float32)
H_, W_ = fr.shape[:2]
ghost = cv2.GaussianBlur(fr, (0, 0), 3.2)
pap = np.ones((H_, W_, 3), np.float32) * rgb('#d9cbab')
pap += (noise(2048, 1.1, H_) * 1.6 + noise(2048, 18, H_) * 2.2 + noise(2048, 120, H_) * 3)[..., None]
pap *= 1 - .20 * (1 - ghost / 255)
fib = np.zeros((H_, W_), np.float32)
for _ in range(1500):
    x0, y0, a_, L_ = rng.uniform(0, W_), rng.uniform(0, H_), rng.uniform(-.5, .5) + (np.pi / 2 if rng.random() < .25 else 0), rng.uniform(30, 190)
    t_ = np.linspace(0, 1, 14); bend = rng.uniform(-.5, .5)
    pts = np.stack([x0 + L_ * t_ * np.cos(a_ + bend * t_), y0 + L_ * t_ * np.sin(a_ + bend * t_)], 1)
    cv2.polylines(fib, [np.round(pts * 8).astype(np.int32)], False, float(rng.uniform(.3, 1)), 1, cv2.LINE_AA, 3)
pap += cv2.GaussianBlur(fib, (0, 0), .7)[..., None] * 9
arc = np.zeros((H_, W_), np.float32)
for _ in range(70):
    cv2.ellipse(arc, (int(rng.uniform(0, W_)), int(rng.uniform(0, H_))), (int(rng.uniform(120, 420)), int(rng.uniform(60, 200))), float(rng.uniform(-15, 15)), float(rng.uniform(0, 360)), float(rng.uniform(380, 560)), 1., 3, cv2.LINE_AA)
pap -= cv2.GaussianBlur(arc, (0, 0), 2.5)[..., None] * 3.0
out_ = os.path.join(HERE, '..', '..', 'apps', 'wave', 'public', 'models')
os.makedirs(out_, exist_ok=True)
Image.fromarray(np.clip(pap, 0, 255).astype(np.uint8)).save(os.path.join(out_, 'back.jpg'), quality=86)

# --- The Last Supper
pl = rgb('#d8cfbc')[None, None] + noise(1024, 1.2)[..., None] * 1.5 + noise(1024, 12)[..., None] * 1.5 + noise(1024, 60)[..., None] * 2.2
patch = np.clip(noise(1024, 60) - 1.5, 0, .4)[..., None]
save('plaster_cena.jpg', pl - patch * rgb('#14120e') * .8)
regrade(os.path.join(PH, 'terracotta_floor_tiles_diff.jpg'), 'floor_cena.jpg', '#776659', .5)
p = np.asarray(Image.open(os.path.join(RAW, 'parete.jpg')).convert('RGB'), np.float32)
k = p.shape[1] / 1500
# The band between 4.1 and 8.37 m, three bays of it; its uneven light taken out along the wall and up it.
cols = [p[int(300 * k):int(877 * k), int((c - 197) * k):int((c + 197) * k)] for c in (290 + 197 - 4, 880, 1257)]
cols = [cv2.resize(c, (768, 1120), interpolation=cv2.INTER_AREA) for c in cols]
band = np.concatenate(cols, 1)
low = cv2.GaussianBlur(band.max(2), (0, 0), 170)
band = band * (low.mean() / low)[..., None]
win = p[int(343 * k):int(747 * k), int(1152 * k):int(1364 * k)]
save('window_cena.jpg', cv2.resize(win, (512, 976), interpolation=cv2.INTER_AREA) * 1.2, 92)
save('decor_cena.jpg', band * .93, 92)
lun = np.asarray(Image.open(os.path.join(RAW, 'lunettes.jpg')).convert('RGB'), np.float32)
save('lunettes.jpg', cv2.resize(lun, (2048, 442), interpolation=cv2.INTER_CUBIC) * .88, 92)
Image.open(os.path.join(RAW, 'montorfano.jpg')).convert('RGB').save(os.path.join(OUT, 'montorfano.jpg'), quality=92)

# --- David
plain('wall_david.jpg', '#cbc3b4', 1024, 1.5, 1.6, 2.0)
plain('serena.jpg', '#716f6b', 1024, 4, 3, 4)
plain('wall_arm.jpg', '#d8d0b4', 1024, 1.5, 1.6, 2.0)
plain('floor_red.jpg', '#74321f', 1024, 5, 3, 4)
plain('floor_grey.jpg', '#55534f', 1024, 5, 3, 4)
v = np.abs(noise(1024, 26) + .35 * noise(1024, 6))
vein = np.exp(-(v / .05) ** 2) * np.clip(noise(1024, 50) + .4, 0, 1.5)
save('marble_white.jpg', rgb('#ddd6c8') + noise(1024, 60)[..., None] * 3 - vein[..., None] * 22)
v = np.abs(noise(1024, 34) + .3 * noise(1024, 9)); vein = np.exp(-(v / .035) ** 2)
save('porphyry.jpg', rgb('#6e2a20') + noise(1024, 22)[..., None] * 9 + noise(1024, 2)[..., None] * 4 + vein[..., None] * rgb('#a08a78') * .55)
# The crossing's floor, 9.5 m square: the pattern's circles estimated off a photograph taken at an angle.
N = 2048; M = 9.5; px = N / M
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); xx = (xx + .5) / px - M / 2; yy = (yy + .5) / px - M / 2
RED, GREY = rgb('#74321f'), rgb('#5a5853')
isred = np.ones((N, N), bool)
edge = np.maximum(abs(xx), abs(yy))
isred[edge > 4.45] = False
isred[(edge > 3.75) & (edge < 4.0)] = False
r = np.hypot(xx, yy)
for a, b in ((1.15, 1.5), (2.0, 2.4)):
    isred[(r > a) & (r < b)] = False
for sx in (-1, 1):
    for sy in (-1, 1):
        q = np.hypot(xx - sx * 2.55, yy - sy * 2.55)
        isred[(q > .42) & (q < .66)] = False
        ring = (q > .92) & (q < 1.12) & (r > 2.4) & (edge < 3.75)
        isred[ring] = False
for s in (-1, 1):
    for A, B in ((xx, yy), (yy, xx)):
        band = (abs(A) < 1.5) & (abs(B * s - 3.08) < .17)
        isred[band] = False
base = np.where(isred[..., None], RED, GREY)
base = cv2.GaussianBlur(base.astype(np.float32), (0, 0), .8)
mott = cv2.resize(np.tile(noise(1024, 5), (1, 1)), (N, N)) * 4 + cv2.resize(noise(1024, 60), (N, N)) * 5 + rng.standard_normal((N, N)).astype(np.float32) * 5
save('floor_david.jpg', base + mott[..., None])
N = 1024; yy, xx = np.mgrid[0:N, 0:N] / N * 4
isred = np.ones((N, N), bool); isred[(yy % 2) < .55] = False; isred[(xx % 4) < .35] = False
base = cv2.GaussianBlur(np.where(isred[..., None], RED, GREY).astype(np.float32), (0, 0), .8)
save('floor_david2.jpg', base + (noise(N, 3) * 4 + noise(N, 40) * 4 + noise(N, .8) * 4)[..., None])
print('ok')

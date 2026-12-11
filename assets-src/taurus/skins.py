"""What's printed on, woven into or riveted through the machines' surfaces: 512-pixel pictures one above another, multiplied into
the colours of kit.py's faces (as square roots of light). 0 blank, 1 wire mesh, 2 flag and name, 3 maps, 4 webbing, 5 dials,
6 riveted sheet, 7 floor.
    python skins.py ../../apps/taurus/public/skins.webp
"""
import math
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter

N = 512
rng = np.random.default_rng(4)
y, x = np.mgrid[0:N, 0:N] / N
FONT = '/System/Library/Fonts/Helvetica.ttc'


def noise(size, seed):
    r = np.random.default_rng(seed).normal(size=(N, N))
    g = gaussian_filter(r, size, mode='wrap')
    return g / g.std()


def rgb(v):
    return np.repeat(v[..., None], 3, 2)


def up(im):
    return np.asarray(im.resize((N, N), Image.LANCZOS).convert('RGB'), float) / 255


# 1: zinc-coated piano wire woven on the slant, 8 crossings a side; dark between.
def mesh():
    k = 8
    a, b = (x + y) * k, (x - y) * k
    wa, wb = np.abs((a % 1) - 0.5), np.abs((b % 1) - 0.5)
    over = np.sign(np.sin(np.pi * np.floor(a)) + 0.01) * 0 + (((np.floor(a) + np.floor(b)) % 2) * 2 - 1)
    ha = np.clip(1 - wa / 0.20, 0, 1) ** 0.5 * (0.80 + 0.2 * over * np.cos(2 * np.pi * b))
    hb = np.clip(1 - wb / 0.20, 0, 1) ** 0.5 * (0.80 - 0.2 * over * np.cos(2 * np.pi * a))
    v = np.maximum(ha, hb)
    return rgb(0.40 + 0.60 * gaussian_filter(v, 1.2, mode='wrap'))


# 2: the flag over UNITED STATES, as stuck on the black shield: white sheets, black letters (AS17-134-20481).
def sign():
    w, h = 1024, 1880
    im = Image.new('RGB', (w, h), '#e2ded4')
    d = ImageDraw.Draw(im)
    fh = 1020
    for i in range(13):
        d.rectangle([36, 30 + i * fh / 13, w - 36, 30 + (i + 1) * fh / 13], fill='#a8262c' if i % 2 == 0 else '#e2ded4')
    cw, ch = (w - 72) * 0.42, fh * 7 / 13
    d.rectangle([36, 30, 36 + cw, 30 + ch], fill='#22346a')
    for r in range(9):
        for c in range(5 if r % 2 else 6):
            cx, cy = 36 + cw * (2 * c + 1 + r % 2) / 12, 30 + ch * (r + 1) / 10
            d.polygon([(cx + math.sin(k * math.pi / 5) * (9 if k % 2 else 22), cy - math.cos(k * math.pi / 5) * (9 if k % 2 else 22)) for k in range(10)], fill='#e2ded4')
    d.rectangle([0, 1082, w, 1090], fill='#9a948a')
    f = ImageFont.truetype(FONT, 340, index=1)
    for t, yy in (('UNITED', 1110), ('STATES', 1470)):
        b = d.textbbox((0, 0), t, font=f)
        l = Image.new('L', (b[2] - b[0] + 8, b[3] - b[1] + 8))
        ImageDraw.Draw(l).text((4 - b[0], 4 - b[1]), t, font=f, fill=255)
        l = l.resize((w - 110, 310), Image.LANCZOS)
        im.paste('#1a1a1a', (55, yy), l)
    a = up(im)
    return a * (1 - 0.05 * np.abs(noise(9, 2)))[..., None].clip(0.8, 1)


# 3: four photographic maps of the valley, taped together with grey tape.
def maps():
    v = 0.86 + 0.030 * noise(2.2, 5) + 0.045 * noise(14, 6)
    a = np.stack([v, v * 0.985, v * 0.94], -1)
    im = Image.fromarray((a.clip(0, 1) * 255).astype('uint8'))
    d = ImageDraw.Draw(im, 'RGBA')
    r2 = np.random.default_rng(8)
    for _ in range(26):
        p = [tuple(r2.uniform(0, N, 2))]
        ang = r2.uniform(0, 6.28)
        for _ in range(14):
            ang += r2.normal(0, 0.5)
            p.append((p[-1][0] + 16 * math.cos(ang), p[-1][1] + 16 * math.sin(ang)))
        d.line(p, fill=(90, 88, 82, 110), width=2)
    for q in (0.34, 0.68):
        d.line([(0, N * q), (N, N * q)], fill=(110, 105, 95, 160), width=2)
    d.rectangle([0, N * 0.46, N, N * 0.56], fill=(126, 124, 118, 255))
    d.rectangle([0, 0, N, N * 0.035], fill=(126, 124, 118, 255))
    d.rectangle([0, N * 0.965, N, N], fill=(126, 124, 118, 255))
    d.rectangle([N * 0.97, 0, N, N], fill=(138, 136, 130, 255))
    return np.asarray(im.convert('RGB'), float) / 255


# 4: webbing.
def weave():
    v = 0.93 + 0.05 * np.sin(2 * np.pi * x * 32) * np.sin(2 * np.pi * y * 32) + 0.02 * noise(1.5, 9) + 0.02 * noise(20, 10)
    return rgb(v.clip(0, 1))


# 5: the console's face: heading, bearing, distance and speed above, the batteries' and motors' below, switches between.
def dials():
    S = 1024
    im = Image.new('RGB', (S, S), '#3b3c3e')
    d = ImageDraw.Draw(im)
    f, g = ImageFont.truetype(FONT, 26, index=1), ImageFont.truetype(FONT, 20, index=1)
    white = '#d8d6cf'

    def label(cx, cy, t, ft=f):
        d.text((cx, cy), t, font=ft, fill=white, anchor='mm')
    d.rectangle([14, 14, S - 14, S - 14], outline='#8a8a88', width=4)
    d.line([(14, 560), (S - 14, 560)], fill='#8a8a88', width=3)
    d.ellipse([330, 60, 690, 420], fill='#101113', outline='#b9b8b2', width=8)
    for k in range(36):
        t = k * math.pi / 18
        r0 = 130 if k % 3 == 0 else 148
        d.line([(510 + r0 * math.sin(t), 240 - r0 * math.cos(t)), (510 + 165 * math.sin(t), 240 - 165 * math.cos(t))], fill=white, width=5 if k % 9 == 0 else 3)
    for t, lab in ((0, 'N'), (90, 'E'), (180, 'S'), (270, 'W')):
        label(510 + 105 * math.sin(math.radians(t)), 240 - 105 * math.cos(math.radians(t)), lab)
    d.polygon([(510, 120), (496, 250), (524, 250)], fill='#e0ded6')
    label(510, 40, 'HEADING')
    for cy, lab, num in ((110, 'BEARING', '212'), (230, 'DISTANCE', '04.2'), (350, 'RANGE', '01.1')):
        d.rectangle([80, cy - 34, 270, cy + 34], fill='#0c0c0d', outline='#b9b8b2', width=4)
        label(175, cy, num, ImageFont.truetype(FONT, 46, index=1))
        label(175, cy - 52, lab, g)
    d.pieslice([740, 120, 960, 340], 180, 360, fill='#0c0c0d', outline='#b9b8b2', width=5)
    d.line([(850, 230), (800, 160)], fill='#e0ded6', width=5)
    label(850, 92, 'SPEED km/h', g)
    label(850, 300, 'POWER UP', g)
    d.ellipse([820, 340, 880, 400], fill='#b9b8b2')
    for i, lab in enumerate(('AMP-HR', 'VOLTS', 'BATT °F', 'MOTOR °F')):
        cx = 140 + 245 * i
        d.rectangle([cx - 85, 620, cx + 85, 750], fill='#0c0c0d', outline='#b9b8b2', width=4)
        for k in range(7):
            d.line([(cx - 66, 640 + k * 15), (cx - 46 + (k % 3 == 0) * 14, 640 + k * 15)], fill=white, width=3)
            d.line([(cx + 66, 640 + k * 15), (cx + 46 - (k % 3 == 0) * 14, 640 + k * 15)], fill=white, width=3)
        label(cx, 594, lab, g)
    for j, cy in enumerate((500, 830, 935)):
        for i in range(8):
            cx = 90 + 120 * i
            d.ellipse([cx - 17, cy - 17, cx + 17, cy + 17], fill='#85847f')
            d.ellipse([cx - 8, cy - 14, cx + 8, cy + 6], fill='#dcdad2')
            label(cx, cy + 34, ('LF', 'RF', 'LR', 'RR', 'A', 'B', 'ON', 'OFF')[i], g)
    return up(im)


# 6: a sheet with a line of rivets round its edge, a little worn.
def rivet():
    v = np.clip(0.90 + 0.025 * noise(3, 11) + 0.03 * noise(30, 12), 0, 1)
    im = Image.fromarray((v * 255).astype('uint8'))
    d = ImageDraw.Draw(im)
    for k in range(20):
        t = (k + 0.5) / 20 * N
        for cx, cy in ((t, 18), (t, N - 18), (18, t), (N - 18, t)):
            d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=150)
            d.ellipse([cx - 5, cy - 6, cx + 4, cy + 3], fill=255)
    return rgb(np.asarray(im, float) / 255)


# 7: beaded floor panels.
def floor():
    v = 0.78 + 0.20 * np.sin(2 * np.pi * x * 8) + 0.02 * noise(4, 13)
    return rgb(v.clip(0, 1))


out = np.concatenate([np.ones((N, N, 3)), mesh(), sign(), maps(), weave(), dials(), rivet(), floor()])
Image.fromarray((out.clip(0, 1) * 255).round().astype('uint8')).save(sys.argv[1], quality=92, method=6)

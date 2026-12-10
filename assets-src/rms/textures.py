"""Makes the textures in apps/rms/public/tex and data/clock_height.npy.

  python3 -I textures.py <poly haven folder> <folder of crops from the LoC scan> <out folder>

Sources: oak and deck wood from Poly Haven (CC0); carving, medallion and clock from the Library of Congress
photograph of Olympic's staircase, LCCN 2002721297 (no known restrictions). Everything else is drawn here.
"""
import math
import os
import sys
import cv2
import numpy as np

PH, LOC, OUT = sys.argv[1:4]
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def save(name, im, q=86):
    im = np.clip(im, 0, 255).astype(np.uint8)
    p = os.path.join(OUT, name + '.webp')
    cv2.imwrite(p, im, [cv2.IMWRITE_WEBP_QUALITY, q])
    print(name, im.shape, os.path.getsize(p) // 1024, 'KB')


def wblur(a, s):
    """A blur that tiles."""
    p = int(s * 4) + 2
    p = min(p, min(a.shape) // 1)
    b = np.pad(a, p, mode='wrap')
    return cv2.GaussianBlur(b, (0, 0), s)[p:-p, p:-p]


def ph(n, kind='Diffuse', size=None):
    im = cv2.imread(f'{PH}/{n}_{kind}.jpg').astype(np.float32)
    return cv2.resize(im, size, interpolation=cv2.INTER_AREA) if size else im


def loc(n):
    return cv2.imread(f'{LOC}/{n}.png', 0)


def quad(im, pts, w, h):
    M = cv2.getPerspectiveTransform(np.float32(pts), np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
    return cv2.warpPerspective(im, M, (w, h), flags=cv2.INTER_AREA)


def normal(h, k):
    """A glTF (y up) normal map from a tiling height map; k = height units to pixels."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * .5 + .5) * 255)[..., ::-1]


OAK = np.array([62, 108, 158], np.float32)      # BGR, waxed oak


def oaktint(g, deep=1.0, floor=.18):
    """A grey photograph of oak, as oak: shading kept, the light's slow change taken out."""
    g = g.astype(np.float32)
    g = g / cv2.GaussianBlur(g, (0, 0), min(g.shape[:2]) * .6) * .62
    g = np.clip((g - .5) * 1.25 + .5, floor, 1.15)[..., None]
    warm = np.array([.82, .95, 1.06], np.float32)
    return OAK * deep * g * 1.25 * warm ** (1 - g)


# ---- wood
oak = ph('oak_veneer_01', size=(1024, 1024))
m = oak.reshape(-1, 3).mean(0)
save('oak', (oak / m) ** .9 * OAK, 82)
save('oak_n', ph('oak_veneer_01', 'nor_gl', (1024, 1024)), 80)

# ---- deck: 5 in pine planks, caulked; the tile is 1.016 m across (u) and 4.064 m along (v)
W, H, N = 1024, 2048, 8
src = [ph('oak_veneer_03', size=(1024, 1024)), ph('white_oak_veneer', size=(1024, 1024))]
src = [np.rot90(src[0]), src[1]]
src = [s / s.reshape(-1, 3).mean(0) for s in src]
deck = np.zeros((H, W, 3), np.float32); dh = np.zeros((H, W), np.float32)
pw = W // N
for i in range(N):
    butt = (i * 3 % 8) / 8 * H + 90
    for seg in range(2):
        s = src[rng.integers(0, 2)]
        x0 = rng.integers(0, 1024 - pw); y0 = rng.integers(0, 1024)
        strip = np.roll(s, y0, 0)[:, x0:x0 + pw]
        strip = cv2.resize(strip, (pw, H))
        tone = np.array([122, 158, 186], np.float32) * rng.uniform(.88, 1.06) * np.array([rng.uniform(.97, 1.02), 1, rng.uniform(.99, 1.02)])
        a, b = (0, H)
        yy = (np.arange(H) - butt) % H
        mask = (yy < H * .5) == (seg == 0)
        deck[mask, i * pw:(i + 1) * pw] = (strip ** .8 * tone)[mask]
    col = np.ones((H, pw), np.float32)
    e = np.minimum(np.arange(pw), pw - 1 - np.arange(pw))
    col *= np.clip((e - 1.6) / 2, 0, 1)
    for k in (0, .5):
        d = np.abs(((np.arange(H) - butt - k * H + H / 2) % H) - H / 2)
        col *= np.clip((d - .8) / 1.6, 0, 1)[:, None]
        for dx in (.25, .75):   # dowelled bolts either side of a butt
            for dy in (-26, 26):
                cv2.circle(deck, (int((i + dx) * pw), int((butt + k * H + dy) % H)), 9, (95, 122, 140), -1)
    deck[:, i * pw:(i + 1) * pw] = deck[:, i * pw:(i + 1) * pw] * col[..., None] + np.array([26, 28, 30]) * (1 - col[..., None])
    dh[:, i * pw:(i + 1) * pw] = col
save('deck', deck, 80)
save('deck_n', normal(cv2.GaussianBlur(dh, (0, 0), 1.2), 1.6)[::2, ::2], 80)

# ---- carving
g = loc('newelR'); h, w = g.shape
save('carve', cv2.resize(oaktint(g[int(.143 * h):int(.838 * h), int(.265 * w):int(.64 * w)], .8, .1), (256, 1280)))
g = loc('grilleR'); k = g.shape[1] / 1000
strip = quad(g, np.array([[300, 424], [520, 289], [520, 331], [300, 468]]) * k, 1024, 170)
f = np.linspace(0, 1, 96)[None]
strip = strip.astype(np.float32)
strip[:, :96] = strip[:, :96] * f + strip[:, -96:] * (1 - f)
save('carverail', oaktint(cv2.resize(strip[:, :928], (1024, 128)), .9, .15))
m_ = g[int(474 * k):int(612 * k), int(472 * k):int(548 * k)]
m_ = cv2.resize(m_, (256, 384)).astype(np.float32); m_ = (m_ - m_.min()) / (m_.max() - m_.min())
save('medal', (m_[..., None] ** 1.1) * np.array([70, 150, 215]) * 1.1)

# ---- the clock
im = loc('clock'); k = im.shape[1] / 604
CW, CH = 1024, 1536
r = quad(im, np.array([[36, 333], [548, 266], [548, 938], [36, 969]]) * k, CW, int(CH * .682))
M = cv2.getPerspectiveTransform(np.float32([[36, 333], [548, 266], [548, 938], [36, 969]]) * k, np.float32([[0, .318 * CH], [CW, .318 * CH], [CW, CH], [0, CH]]))
r = cv2.warpPerspective(im, M, (CW, CH), flags=cv2.INTER_AREA)
top = int(22 / 768 * CH)
fl = r[:, ::-1]
r[:int(90 / 768 * CH), int(CW * .62):] = fl[:int(90 / 768 * CH), int(CW * .62):]
r[int(660 / 768 * CH):, :int(90 / 512 * CW)] = fl[int(660 / 768 * CH):, :int(90 / 512 * CW)]
r = cv2.resize(r[top:], (CW, CH))
c = oaktint(r, 1.0, .12)
yy, xx = np.mgrid[:CH, :CW]
Y = lambda v: (v - 22) / 746 * CH
X = lambda v: v / 512 * CW
face = ((xx - X(267)) / X(40)) ** 2 + ((yy - Y(431)) / (36 / 746 * CH)) ** 2
g = r.astype(np.float32); g = g / np.percentile(g[face < .9], 80)
fm = np.clip((1.05 - face) * 12, 0, 1)[..., None]
c = c * (1 - fm) + (np.clip((g - .45) * 1.8, 0.03, 1)[..., None] * np.array([205, 222, 232])) * fm
save('clock', c, 88)
# depth: the mouldings by hand, the carving from the photograph's light
nx, ny = 96, 144
px = np.linspace(0, 512, nx)[None]; py = (22 + np.linspace(0, 746, ny))[:, None]
R = lambda x0, x1, y0, y1: ((px > x0) & (px < x1) & (py > y0) & (py < y1)).astype(np.float32)
el = lambda rx, ry: ((px - 257) / rx) ** 2 + ((py - 248) / ry) ** 2
Z = np.zeros((ny, nx), np.float32)
Z = np.maximum(Z, .05 * ((el(243, 205) < 1) & (el(190, 160) > 1) & (py < 248)))
Z = np.maximum(Z, .05 * (R(0, 80, 246, 800) + R(438, 512, 246, 800)))
Z = np.maximum(Z, .075 * (R(0, 84, 246, 296) + R(434, 512, 246, 296)))
Z = np.maximum(Z, .07 * R(108, 413, 300, 640)); Z = np.where(R(136, 391, 324, 606) > 0, .015, Z)
Z = np.maximum(Z, .11 * R(82, 426, 246, 282)); Z = np.maximum(Z, .09 * R(98, 416, 278, 302))
Z = np.maximum(Z, .06 * ((np.abs(px - 257) < 150 * (py - 160) / 88) & (py > 175) & (py < 248)))
Z = np.maximum(Z, .10 * R(90, 430, 628, 662)); Z = np.maximum(Z, .08 * R(96, 426, 722, 770))
Z = np.maximum(Z, .09 * R(222, 278, 20, 100))
Z = np.maximum(Z, .055 * (((px - 267) / 50) ** 2 + ((py - 431) / 46) ** 2 < 1))
q = cv2.resize(r, (nx, ny), interpolation=cv2.INTER_AREA).astype(np.float32)
hp = cv2.GaussianBlur(q, (0, 0), .8) - cv2.GaussianBlur(q, (0, 0), 9)
relief = np.clip(hp / 40, -.8, 1) * .022
Z = cv2.GaussianBlur(Z, (0, 0), .55) + relief
Z[:, 0] = Z[:, -1] = Z[-1] = Z[0] = -.02
np.save(os.path.join(HERE, 'data', 'clock_height.npy'), Z.astype(np.float32))

# ---- the dome's leaded glass: one of 16 repeats; u round, v up (image top = crown)
S = 1024
d = np.full((S, S, 3), (214, 236, 246), np.float32)
d *= (1 + .03 * cv2.GaussianBlur(rng.normal(size=(S, S)).astype(np.float32), (0, 0), 12)[..., None] * 8)
ink = (44, 40, 38)
P = lambda u, v: (int(round(u * S)), int(round((1 - v) * S)))
t = 7
for u in (0, .5, 1):
    cv2.line(d, P(u, 0), P(u, 1), ink, 12)
for j in range(2):
    u0 = j * .5
    cx = u0 + .25
    for off in (0, .5):
        pass
    # a zigzag rail near the foot, with a ring on each rib
    cv2.polylines(d, [np.array([P(u0, .13), P(u0 + .10, .13), P(u0 + .10, .085), P(u0 + .18, .085), P(u0 + .25, .11), P(u0 + .32, .085), P(u0 + .40, .085), P(u0 + .40, .13), P(u0 + .5, .13)])], False, ink, t)
    cv2.line(d, P(cx, .11), P(cx, .22), ink, t)
    for a, b in ((cx - .03, .15), (cx + .03, .15), (cx, .165)):
        cv2.circle(d, P(a, b), 11, ink, -1)
    if j == 0:
        cv2.ellipse(d, P(cx, .36), (int(.15 * S), int(.14 * S)), 0, 0, 360, ink, t)
    else:
        cv2.polylines(d, [np.array([P(cx - .10, .24), P(cx + .10, .24), P(cx + .10, .27), P(cx + .15, .27), P(cx + .15, .45), P(cx + .10, .45), P(cx + .10, .48), P(cx - .10, .48), P(cx - .10, .45), P(cx - .15, .45), P(cx - .15, .27), P(cx - .10, .27)])], True, ink, t)
    for s in (-1, 1):
        cv2.circle(d, P(cx + s * .175, .36), 24, ink, t)
    cv2.line(d, P(cx, .50), P(cx, .60), ink, t)
    cv2.polylines(d, [np.array([P(u0, .60), P(u0 + .5, .60)])], False, ink, t)
    for s in (0, .5):   # foliage climbing each rib
        for q in range(9):
            v = .44 + q * .018
            for a in (-1, 1):
                cv2.ellipse(d, P(u0 + s + a * .022, v), (20, 8), -a * 40, 0, 360, ink, -1)
    cv2.line(d, P(cx, .6), P(cx, 1), ink, t)
    cv2.polylines(d, [np.array([P(u0, .80), P(u0 + .5, .80)])], False, ink, t)
for u in (0, 1):
    cv2.circle(d, P(u, .07), 60, (214, 236, 246), -1); cv2.circle(d, P(u, .07), 60, ink, t)
cv2.circle(d, P(.5, .07), 60, (214, 236, 246), -1); cv2.circle(d, P(.5, .07), 60, ink, t)
save('dome', d, 84)

# ---- windows: pale obscured glass behind bars
for n, arched in (('window', True), ('window2', False)):
    w_, h_ = 384, 720
    g = np.full((h_, w_, 3), (150, 138, 122), np.float32)
    g *= 1 + .5 * cv2.GaussianBlur(rng.normal(size=(h_, w_)).astype(np.float32), (0, 0), 5)[..., None]
    g *= np.linspace(1.1, .65, h_)[:, None, None]
    c_ = (30, 52, 82)
    for x in (0, 1 / 3, 2 / 3, 1):
        cv2.line(g, (int(x * w_), int(.28 * h_) if arched and 0 < x < 1 else 0), (int(x * w_), h_), c_, 14)
    for y in (.28, .52, .76, 1):
        cv2.line(g, (0, int(y * h_)), (w_, int(y * h_)), c_, 14)
    if arched:
        cv2.ellipse(g, (w_ // 2, int(.28 * h_)), (w_ // 5, int(h_ * .10)), 0, 180, 360, c_, 12)
        for a in (30, 60, 90, 120, 150):
            ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
            cv2.line(g, (int(w_ / 2 + w_ / 5 * ca), int(.28 * h_ - h_ * .10 * sa)), (int(w_ / 2 + w_ * .6 * ca), int(.28 * h_ - h_ * .32 * sa)), c_, 12)
    save(n, g)

# ---- linoleum, cloth
f = sum(wblur(rng.normal(size=(512, 512)).astype(np.float32), s) * s for s in (2, 6, 14))
save('lino', np.array([178, 205, 218]) * (1 + .035 * f)[..., None], 80)
c = np.full((256, 256, 3), (96, 92, 52), np.float32)
for x, y in ((64, 64), (192, 192)):
    for r_, l in ((40, 1), (28, 0), (16, 1)):
        for a in range(8):
            cv2.ellipse(c, (int(x + r_ * math.cos(a * .785)), int(y + r_ * math.sin(a * .785))), (14, 6), a * 45, 0, 360, (128, 124, 78) if l else (112, 106, 62), -1)
c *= 1 + .12 * rng.normal(size=(256, 256, 1))
save('cloth', c, 78)

# ---- hull plating: 9 m x 3.6 m, two strakes, in-and-out laps, rivets
W, H = 2048, 1024
h = np.zeros((H, W), np.float32)
sc = W / 9.0; sy = H / 3.6
yy, xx = np.mgrid[:H, :W].astype(np.float32)
h += .020 * ((yy % H) < H * .56)          # the outer strake laps over the inner
riv = np.zeros_like(h)
def row_h(y, x0, x1, step=.105):
    for x in np.arange(x0, x1, step):
        cv2.circle(riv, (int((x * sc) % W), int((y * sy) % H)), 4, 1, -1, cv2.LINE_AA)
for y in (.07, .17, 1.83, 1.93):
    row_h(y, 0, 9)
for strake, x in ((0, 1.5), (0, 6.0), (1, 3.6), (1, 8.2)):
    y0, y1 = (0.06, 1.95) if strake == 0 else (2.10, 3.56)
    h[int(y0 * sy):int(y1 * sy), int(x * sc) - 1:int(x * sc) + 2] -= .010
    for dx in (-.20, -.09, .09, .20):
        for y in np.arange(y0 + .05, y1, .105):
            cv2.circle(riv, (int((x + dx) * sc) % W, int(y * sy) % H), 4, 1, -1, cv2.LINE_AA)
for x in np.arange(.45, 9, .9):          # the frames show faintly
    h += -.004 * np.exp(-((xx - x * sc) / (sc * .16)) ** 2)
h += .012 * cv2.resize(wblur(rng.normal(size=(64, 128)).astype(np.float32), 3), (W, H)) * 3
h = cv2.GaussianBlur(h + riv * .006, (0, 0), 1.0)
save('plate_n', normal(h, sc * 1.1)[::1, ::1], 78)
save('plate', np.full((H, W, 3), 235, np.float32) * (1 - .07 * cv2.GaussianBlur((np.abs(cv2.Laplacian(h, cv2.CV_32F)) > .001).astype(np.float32), (0, 0), 1.5) + .02 * cv2.resize(rng.normal(size=(128, 256)).astype(np.float32), (W, H)))[..., None], 70)

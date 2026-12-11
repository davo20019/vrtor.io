"""The wreck's bow plating, painted once for 36 m of her side: apps/rms/public/tex/bow.webp and bow_n.webp.

  python3 -I bow.py <dir of Poly Haven scans> <out dir>

Lapped plates and rivets, the rust of three scans (CC0) patched together, and what has run down from every seam, port
and the anchor. bowplan.py says where those are.
"""
import math
import os
import sys
import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bowplan import HAWSE, LAPS, H as HM, TOP, W as WM, ports  # noqa: E402

PH, OUT = sys.argv[1:3]
W = 4096
H = int(W * HM / WM)
k = W / WM
rng = np.random.default_rng(85)
yy, xx = np.mgrid[:H, :W].astype(np.float32)
um, dm = xx / k, yy / k + TOP
X = lambda u: u * k
Y = lambda d: (d - TOP) * k


def nz(fx, fy, oct=4, gain=.55):
    """Smooth noise about 0, +-1 or so, tiling along the ship; features fx by fy metres."""
    out = np.zeros((H, W), np.float32)
    a = 1.0
    for o in range(oct):
        m, n = max(2, int(round(WM / fx * 2 ** o))), max(2, int(round(HM / fy * 2 ** o)))
        g = rng.normal(size=(n + 3, m)).astype(np.float32)
        g = np.hstack([g, g[:, :3]])
        M = np.float32([[W / m, 0, -W / m], [0, H / n, -H / n]])
        big = cv2.warpAffine(g, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
        out += a * big
        a *= gain
    return out / out.std() * .6


ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def scan(n, metres, turn=0):
    im = cv2.imread(f'{PH}/{n}_Diffuse.jpg')
    s = max(16, int(round(W / round(WM / metres))))
    im = np.rot90(cv2.resize(im, (s, s), interpolation=cv2.INTER_AREA), turn)
    t = np.tile(im, (H // s + 2, W // s + 1, 1)).astype(np.float32)
    # two sheets of it, half a tile apart, so the repeat does not show
    a = t[:H, :W]
    b = np.roll(t, (s // 3, int(s * .45)), (0, 1))[:H, :W]
    m = ss(-.12, .12, nz(2, 2, 6))[..., None]
    return a * m + b * (1 - m)


bgr = lambda r, g, b: np.array([b, g, r], np.float32)
over = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]

# ---- the rust: dark plate, scabs, pale skin
dark = scan('rust_coarse_01', 4.5) * np.array([.58, .60, .62], np.float32)
scab = scan('rusty_metal_04', 4.0)
g = scab.mean(2, keepdims=True)
pale = ss(95, 150, g)                          # what was paint in the scan is a pale crust here
scab = scab * (1 - pale) * bgr(1.15, .95, .85) + pale * (scab * .25 + bgr(96, 84, 66) * .52)
ochre = scan('rusty_metal_sheet', 6.0) * bgr(1.12, .84, .55)
c = over(dark, scab, .9 * ss(-.1, .7, nz(4, 2.5, 7, .62)))
c = over(c, ochre, .45 * ss(.45, 1.4, nz(3, 2.2, 7, .65)))
c = over(c, bgr(132, 70, 32) * (dark.mean(2, keepdims=True) / 42).clip(.6, 1.5), .55 * ss(.4, 1.3, nz(2.2, 1.6, 6)))
c = over(c, bgr(100, 93, 78), .4 * ss(.75, 1.5, nz(1.8, 1.4, 6)))      # grey skin
c = over(c, bgr(30, 24, 21), .7 * ss(.3, 1.5, nz(3, 2, 7, .65)))          # and black

# ---- plates: which are in and which out, their seams and rivets; a height in metres
h = np.zeros((H, W), np.float32)
wob = .015 * nz(6, 6, 2)
edges = (-9,) + LAPS + (99,)
riv = np.zeros((H, W), np.float32)
gone = ss(.35, .9, nz(1.6, 1.0, 4))            # where the scabs have buried the rivets


def rivet(u, d):
    cv2.circle(riv, (int(round((u % WM) * k * 16)), int(round(Y(d) * 16))), int(.021 * k * 16), 1, -1, cv2.LINE_AA, 4)


run = np.zeros((H, W, 3), np.float32)
seam = np.zeros((H, W), np.float32)
for i, (a, b) in enumerate(zip(edges[:-1], edges[1:])):
    out_ = i % 2 == 0
    band = ((dm + wob > a - (.07 if out_ else 0)) & (dm + wob < b + (.07 if out_ else 0))).astype(np.float32)
    if out_:
        h += .030 * band                        # the outer strakes lie over the inner
    for j, u in enumerate(np.arange((i * 3.7) % 9 + .4, WM, 9.0)):
        lo, hi = max(a, TOP), min(b, TOP + HM)
        seam += np.exp(-((um - u) / .012) ** 2) * ((dm > lo) & (dm < hi))
        for dx in (-.19, -.09, .09, .19):
            for d in np.arange(lo + .12, hi - .05, .115):
                rivet(u + dx, d)
for d0 in LAPS:
    for o in (-.10, -.02, .05):
        for u in np.arange(0, WM, .115):
            rivet(u, d0 + o)
fr = np.zeros((H, W), np.float32)
for u in np.arange(.3, WM, .9):                 # plating dished between the frames
    fr += np.exp(-((um - u) / .13) ** 2)
h += .022 * fr * (.6 + .5 * nz(5, 2, 2))
h += .045 * nz(2.6, 1.8, 2)
h -= .010 * np.clip(seam, 0, 1)
scabs = np.clip(nz(.5, .35, 4), 0, 3)
h += .012 * scabs * (.4 + ss(0, .8, nz(3, 2)))
lum = cv2.GaussianBlur(c.mean(2), (0, 0), 1.2)
h += lum / 255 * .020
h += riv * .012 * (1 - .75 * gone)

# ---- what has run down
drip = np.zeros((H, W), np.float32); drip_p = drip.copy(); drip_k = drip.copy()


def runs(d0, strength, length, target, umask=None, fx=.16):
    """Rust run down from a seam at d0: strong where it wells out, thinning to nothing."""
    f1 = lambda m: np.interp(np.arange(W), np.arange(m + 1) * W / m, np.append(v := rng.normal(size=m), v[0]))
    m = int(WM / fx)
    g = .55 * f1(m) + .45 * f1(m * 3)
    b = f1(max(4, m // 9))
    s = np.clip(.05 + .7 * g + .55 * b, 0, 1.2)[None]
    y = dm - d0 - .05 * f1(m * 2)[None]
    # a thread of it ends where it runs out: the wide head narrows to a tip
    f = ss(0, .55, s - np.clip(y, 0, None) / length * .8) * np.exp(-np.clip(y, 0, None) / length * .5) * ss(-.02, .06, y)
    if umask is not None:
        f = f * umask
    np.maximum(target, f * strength, out=target)


for d0 in (-3.2,) + LAPS:
    runs(d0, .9, 1.0 if d0 > -3 else 1.8, drip)
    runs(d0, .7, 1.3, drip_k, fx=.25)
    runs(d0, .5, 1.4, drip_p, fx=.2)
for u, d, gl in ports():
    m = np.exp(-((um - u + .02 * nz(1, 1, 1)) / .17) ** 2)
    runs(d + .12, 1.0, rng.uniform(.6, 2.2), drip if rng.random() < .75 else drip_p, m, .06)
    h += .045 * np.exp(-((np.hypot(um - u, dm - d) - .26) / .045) ** 2)
# the anchor's: a pale sheet of it, orange at its edges
u, d = HAWSE
w_ = .60 + .10 * (dm - d).clip(0)
m = np.exp(-((um - u) / w_) ** 2) * ss(d + .3, d + .9, dm)
np.maximum(drip_p, m * np.exp(-(dm - d - .5).clip(0) / 5) * (.75 + .25 * nz(.12, 2.5, 3)).clip(.2, 1), out=drip_p)
runs(d + .5, 1.5, 2.6, drip, np.exp(-((np.abs(um - u) - w_) / .25) ** 2) * (dm > d), .08)
h += .16 * np.exp(-((np.hypot((um - u), (dm - d) * .9) - .92) / .16) ** 2)

wx, wy = (xx + .05 * k * nz(.5, 1.4, 3)) % W, np.clip(yy + .03 * k * nz(.3, .3, 3), 0, H - 1)
blurx = lambda a: cv2.remap(cv2.GaussianBlur(a, (0, 0), 1.0), wx, wy, cv2.INTER_LINEAR) * (.75 + .25 * nz(.07, .4, 3)).clip(.2, 1.1)
grain = (c.mean(2, keepdims=True) / 60).clip(.55, 1.5)
c = over(c, bgr(26, 20, 17) * np.ones(3), .8 * blurx(drip_k))
c = over(c, bgr(128, 64, 28) * grain, .8 * blurx(drip))
c = over(c, bgr(128, 114, 90) * (.6 + .4 * grain), .8 * blurx(drip_p))
a = np.exp(-((um - HAWSE[0]) / (.5 + .09 * (dm - HAWSE[1]).clip(0))) ** 2) * ss(HAWSE[1] + .3, HAWSE[1] + 1, dm) * np.exp(-(dm - HAWSE[1] - 1).clip(0) / 4)
c = over(c, bgr(146, 130, 102) * (.55 + .45 * grain), .85 * cv2.remap(a, wx, wy, cv2.INTER_LINEAR) * (.6 + .55 * nz(.10, 2.2, 3)).clip(0, 1))
# dark under every lap, pale on its lip
lip = np.zeros((H, W), np.float32); sh = lip.copy()
for i, d0 in enumerate(LAPS):
    e = d0 + (.07 if i % 2 == 0 else -.07)
    sg = 1 if i % 2 == 0 else -1
    sh += np.exp(-((dm + wob - e - .022) / .022) ** 2) * (1 if sg > 0 else .45)
    lip += np.exp(-((dm + wob - e + .03) / .02) ** 2)
c = over(c, bgr(24, 18, 15) * np.ones(3), .75 * sh + .5 * np.clip(seam, 0, 1))
c = over(c, bgr(150, 104, 62) * np.ones(3), .25 * lip)
rv = cv2.GaussianBlur(riv, (0, 0), 1.0) * (1 - .75 * gone)
c = over(c, bgr(150, 92, 48) * np.ones(3), .45 * rv)
c = over(c, bgr(22, 17, 14) * np.ones(3), .5 * np.clip(np.roll(rv, 4, 0) - rv, 0, 1))

h = cv2.GaussianBlur(h, (0, 0), .9)
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k
dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k
dy[0] = dy[-1] = 0
n = np.stack([-dx * .9, dy * .9, np.ones_like(h)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
for name, im, q in (('bow', np.clip(c * 1.25, 0, 255), 82), ('bow_n', ((n * .5 + .5) * 255)[..., ::-1], 74)):
    p = os.path.join(OUT, name + '.webp')
    cv2.imwrite(p, im.astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
    print(name, im.shape, os.path.getsize(p) // 1024, 'KB', im.mean((0, 1)).round(1))

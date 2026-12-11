#!/usr/bin/env python3
"""A guess at the corona of 2 August 2027, about three years past the Sun's last maximum: nobody can know it.
  corona.py OUT_DIR      -> corona.webp (the corona, +-6 radii, solar north up, east left), flames.webp (the red edge)
Its fall in brightness is measured (Baumbach's law); its streamers, plumes and loops are invented: thin threads drawn
along the lines of a made-up magnetic field (line integral convolution), opened out to straight rays past two radii.
Needs numpy, scipy, pillow."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
OUT = sys.argv[1]; rng = np.random.default_rng(2027); W = 2048; SPAN = 6.0
yy, xx = np.mgrid[0:W, 0:W]; x = (xx + .5 - W / 2) / (W / 2) * SPAN; y = -(yy + .5 - W / 2) / (W / 2) * SPAN
r = np.hypot(x, y); th = np.arctan2(x, y)         # angle from solar north, clockwise here (the app mirrors east to the left)
def field(x, y):
    """a tilted dipole, a hexapole, and pairs of poles under the edge where sunspot groups might be"""
    bx = np.zeros_like(x); by = np.zeros_like(x)
    def pole(px, py, q):
        dx, dy = x - px, y - py; d = (dx * dx + dy * dy + .003) ** 1.5; return q * dx / d, q * dy / d
    P = [(0.04, .55, 1.6), (-.06, -.55, -1.6)]
    for a, s, g in ((58, .05, .34), (103, .07, -.4), (128, .04, .3), (232, .06, .42), (262, .05, -.32), (295, .06, .38), (318, .04, -.26), (78, .04, .25), (205, .04, -.24)):
        a = np.radians(a)
        for sg in (-1, 1): P.append((.95 * np.sin(a + sg * s), .95 * np.cos(a + sg * s), sg * g * .6))
    for p in P:
        u, v = pole(*p); bx += u; by += v
    return bx, by
bx, by = field(x, y); m = np.hypot(bx, by) + 1e-9; bx /= m; by /= m
rx, ry = x / r, y / r; sg = np.sign(bx * rx + by * ry); sg[sg == 0] = 1
open_ = np.clip((r - 1.25) / 1.1, 0, 1); open_ = open_ * open_ * (3 - 2 * open_)
vx = bx * sg * (1 - open_) + rx * open_; vy = by * sg * (1 - open_) + ry * open_; m = np.hypot(vx, vy) + 1e-9; vx /= m; vy /= m
def lic(noise, n, h):
    acc = noise.copy(); wsum = np.ones_like(noise); 
    for d in (1, -1):
        px, py = xx.astype(float), yy.astype(float)
        for k in range(n):
            u = map_coordinates(vx, [py, px], order=1, mode='nearest'); v = map_coordinates(vy, [py, px], order=1, mode='nearest')
            px += d * u * h; py -= d * v * h; w = np.cos((k + 1) / (n + 1) * np.pi / 2) ** 2
            acc += w * map_coordinates(noise, [py, px], order=1, mode='reflect'); wsum += w
    return acc / wsum
base = rng.normal(size=(W, W)); det = 0
for s, n, g in ((1.0, 60, 1.0), (2.6, 70, 1.0), (7, 70, .9)):
    q = lic(gaussian_filter(base if s == 1 else rng.normal(size=(W, W)), s), n, 1.6); q /= q.std(); det = det + g * q
det /= det.std()
# streamers: where (degrees from solar north, clockwise), how wide at the foot, how strong
A = np.full_like(r, .42)
for a, w, k in ((70, 30, .75), (96, 13, .35), (118, 24, .9), (146, 11, .3), (238, 27, .95), (262, 12, .35), (286, 22, .65), (318, 13, .45), (30, 9, .18), (206, 9, .2)):
    d = np.degrees(np.angle(np.exp(1j * (th - np.radians(a + 2.0 * np.sin(r * .9 + a))))))
    t = np.clip((r - 1) / 2.2, 0, 1); ww = w * (1.1 - .62 * t * t * (3 - 2 * t))
    A += k * np.exp(-(d / ww) ** 2) * (.8 + .2 * np.exp(-(r - 1) * .5))
A *= 1 - .45 * (1 - np.exp(-(r - 1).clip(0) * .5)) * np.exp(-(np.degrees(np.abs(np.angle(np.exp(2j * th)))) / 2 / 30) ** 2)   # darker over the poles, further out
# polar plumes: fine rays over both poles
pol = np.exp(-(np.degrees(np.abs(np.angle(np.exp(1j * th)))) / 26) ** 2) + np.exp(-(np.degrees(np.abs(np.angle(np.exp(1j * (th - np.pi))))) / 24) ** 2)
ang = np.linspace(-np.pi, np.pi, 4097); pl = gaussian_filter(rng.normal(size=4097), 4, mode='wrap'); pl /= pl.std()
A *= 1 + .20 * pol * np.interp(th, ang, pl) * np.exp(-(r - 1) * .7)
I = (.0532 * r ** -2.5 + 1.425 * r ** -7 + 2.565 * r ** -17) / 4.043 * np.where(r > .9, 1, 0)
I = np.maximum(I, 0) * A * np.exp((.10 + .07 * np.clip((r - 1.2) / .5, 0, 1)) * det * np.clip((r - .95) / .12, 0, 1) * np.clip(1.35 - r / 5, .3, 1))
fade = np.clip((SPAN - r) / 4.2, 0, 1); V = .93 * np.maximum(I, 0) ** .22 * (fade * fade * (3 - 2 * fade)) ** .8     # the app raises it back
V[r < .9] = V[(r > 1) & (r < 1.02)].mean()
print('brightest', V[r > 1].max(), 'at 2 radii', V[(r > 1.98) & (r < 2.02)].mean(), 'at 4', V[(r > 3.98) & (r < 4.02)].mean())
Image.fromarray((np.clip(V, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/corona.webp', quality=97, method=6)
# ---- the red edge: 2048 round (solar north at the left, clockwise) by 64 out, from .99 to 1.11 radii
N, R = 2048, 64; a = np.arange(N) / N * 360; rr = np.linspace(.99, 1.11, R)[:, None]
ha = gaussian_filter(rng.normal(size=N), 2, mode='wrap'); ha = ha / ha.std()
F = 1 / (1 + np.exp((rr - (1.015 + .003 * ha)) / .0014))
for c, w, hgt in ((71, 3.2, .052), (118, 5.0, .034), (143, 1.6, .026), (226, 2.2, .071), (249, 4.5, .04), (301, 3.0, .058), (333, 1.4, .03), (17, 1.3, .022)):
    w, hgt = w * 1.25, hgt * 1.3
    d = (a - c + 180) % 360 - 180
    n1 = gaussian_filter(rng.normal(size=(R, N)), (2.2, 5), mode=('nearest', 'wrap')); n1 /= n1.std(); n2 = gaussian_filter(rng.normal(size=(R, N)), (1, 2), mode=('nearest', 'wrap')); n2 /= n2.std()
    lean = (rr - 1) / .1 * w * (.6 if c % 2 else -.6); e = np.clip(1 - ((d - lean) / w) ** 2, 0, 1) * hgt; body = 1 / (1 + np.exp((rr - 1 - e) / .003))
    arch = 1 - .75 * np.exp(-(((rr - 1) - e * .35) / (hgt * .3)) ** 2) * (np.abs(d - lean) < w * .5)
    F = np.maximum(F, body * arch * np.clip(.62 + .28 * n1 + .16 * n2, 0, 1) * (e > 0))
Image.fromarray((np.clip(F, 0, 1) * 255).astype(np.uint8)[::-1]).save(f'{OUT}/flames.webp', quality=90)

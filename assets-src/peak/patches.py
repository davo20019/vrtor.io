"""Close-up ground for the places you stand: the 4 m (or 30 m) heights, smoothed up to half a metre or a metre, plus detail that
is invented: rock roughness, wind-carved snow, and the summit's own crest (assets-src/peak/spec.md says which is which)."""
import numpy as np
from scipy import ndimage as nd
from common import *

# name: ring it sits in, cell, cells a side, south-west corner (on that ring's nodes)
PATCHES = {
    'top': dict(ring=0, cell=0.5, n=1024, o=(-204.0, -404.0)),
    'col': dict(ring=0, cell=1.0, n=256, o=(420.0, -1740.0)),
    'kala': dict(ring=0, cell=1.0, n=256, o=(-9668.0, 804.0)),
    'rong': dict(ring=1, cell=1.0, n=256, o=(-6176.0, 9152.0)),
}
# The crest from the 4 m heights (x, y), summit to South Summit, and on toward the north-east ridge.
CREST = np.array([(44, 48), (36, 38), (26, 28), (20, 18), (14.5, 8), (12.6, 0), (12.4, -8), (15, -18), (14, -30), (14, -42), (19, -54), (20, -76), (21, -92), (26, -110), (28, -136), (32, -150),
                  (36, -168), (46, -184), (48, -198), (56, -214), (64, -232), (64, -292), (60, -316), (64, -345), (66, -370), (64, -400)], float)
TOP_AT = (12.5, -4.0)

def noise(shape, wave, seed, aniso=1.0):
    """Smooth noise, about -1..1, features `wave` cells across (stretched along x by `aniso`)."""
    g = np.random.default_rng(seed).standard_normal(shape)
    g = nd.gaussian_filter(g, (wave / 2.6, wave / 2.6 * aniso), mode='wrap')
    return g / (g.std() * 2 + 1e-9)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def crest_side(x, y):
    """Distance from the crest line, + to the east (Kangshung side), and how far along it (0 at the summit, south +)."""
    P = CREST[::-1]                                   # south to north, rounded
    q = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); u_ = np.arange(0, q[-1], 1.0)
    P = np.stack([nd.gaussian_filter1d(np.interp(u_, q, P[:, i]), 5, mode='nearest') for i in (0, 1)], 1)[::3]
    best = np.full(x.shape, 1e9); side = np.zeros(x.shape); s = np.zeros(x.shape); acc = 0.0
    for a, b in zip(P[:-1], P[1:]):
        d = b - a; L = np.hypot(*d); u = d / L
        px, py = x - a[0], y - a[1]
        t = np.clip(px * u[0] + py * u[1], 0, L)
        ex, ey = px - t * u[0], py - t * u[1]; D = np.hypot(ex, ey)
        near = D < best
        best = np.where(near, D, best)
        side = np.where(near, np.sign(px * u[1] - py * u[0]) * D, side)      # east of a northward line is +
        s = np.where(near, acc + t, s); acc += L
    return side, s

def patch(name, rings):
    p = PATCHES[name]; r = p['ring']; c = p['cell']; n = p['n']
    x0, y0, _, _ = box(r); rc = RINGS[r]['cell']
    xs, ys = p['o'][0] + np.arange(n + 1) * c, p['o'][1] + np.arange(n + 1) * c
    x, y = np.meshgrid(xs, ys)
    h = nd.map_coordinates(rings[r], [(y - y0) / rc, (x - x0) / rc], order=3, mode='nearest').astype('f8')
    if rc / c > 4: h = h
    lin = nd.map_coordinates(rings[r], [(y - y0) / rc, (x - x0) / rc], order=1, mode='nearest')
    gy, gx = np.gradient(nd.gaussian_filter(h, 4 / c), c); slope = np.hypot(gx, gy)
    edge = np.minimum.reduce([x - xs[0], xs[-1] - x, y - ys[0], ys[-1] - y])
    inner = smooth(0, 14, edge)                        # detail fades to nothing at the patch's edge
    if name == 'top':
        side, s = crest_side(x, y)
        west = smooth(6, -10, side)
        rock = np.clip(smooth(.5, 1.0, slope) * west, 0, 1)
        # Ledges: the limestone's beds dip gently north, so the faces break into uneven steps, here and there.
        z = h + .18 * y + 9 * noise(h.shape, 130, 5) + 2.5 * noise(h.shape, 34, 6)
        ledge = 0
        for step, amp in ((11.0, 1.0), (4.3, .5)):
            f = z / step; frac = f - np.floor(f); ledge = ledge + amp * (smooth(.2, .8, frac) - frac) * step * .55
        ledge = ledge * np.clip(.35 + .9 * noise(h.shape, 60, 9), 0, 1)
        ridged = lambda w, sd: 1 - 2 * np.abs(noise(h.shape, w, sd))
        h += rock * inner * (.8 * ledge + 1.3 * ridged(26, 1) + .6 * ridged(11, 2) + .3 * ridged(5, 3) + .12 * noise(h.shape, 2.4, 4))
        # Wind-packed snow: low waves across the wind (from the west).
        snow = (1 - rock) * inner
        h += snow * (.10 * noise(h.shape, 22, 7, 2.2) + .035 * noise(h.shape, 6, 8, 2.5))
        # the matching noise of steep snow smoothed
        soft = snow * smooth(6, 16, side); h = h * (1 - .85 * soft) + nd.gaussian_filter(h, 12) * .85 * soft
        # Flutes down the Kangshung side, along the fall line.
        h += snow * smooth(5, 26, side) * smooth(.8, 1.4, slope) * (.8 * (1 - 2 * np.abs(noise(h.shape, 13, 11, 6))) + .25 * noise(h.shape, 5, 12, 6))
        # The crest, sharper than 4 m cells can show: its height along the line is the data's, up to the survey's at the summit.
        smin, smax_ = s.min(), s.max(); k = int((smax_ - smin) / .5) + 1
        idx = np.clip(((s - smin) / .5).astype(int), 0, k - 1); on = np.abs(side) < 3
        ch = np.full(k, -1e9); np.maximum.at(ch, idx[on], h[on]); good = ch > 0
        ch = np.interp(np.arange(k), np.flatnonzero(good), ch[good]); ch = nd.gaussian_filter1d(ch, 7)
        ti = np.unravel_index(np.argmin(np.hypot(x - TOP_AT[0], y - TOP_AT[1])), x.shape); st = s[ti]
        al = np.arange(k) * .5 + smin - st               # along the crest, north +
        top_h = TOP - np.maximum(0, np.abs(al) - 2.4) ** 2 * np.where(al > 0, .040, .030)
        ch = np.maximum(ch, top_h); ch = np.where(np.abs(al) < 6, top_h, ch); ch = nd.gaussian_filter1d(ch, 2)
        ch += (TOP - ch[np.abs(al) < 2].max()) * np.exp(-(al / 8) ** 2)
        crest_h = np.interp(s, np.arange(k) * .5 + smin, ch)
        wig = .35 * noise(h.shape, 30, 23)               # the lip wanders
        w = np.maximum(0, -side); e = np.maximum(0, side + wig)
        prof = np.where(w < 1.5, .05 * w * w, .1125 + .42 * (w - 1.5) + .10 * np.maximum(w - 1.5, 0) ** 2)
        prof = prof + np.where(e < 1.2, -.04 * e, -.048 + 1.2 * np.clip(e - 1.2, 0, .8) + 2.4 * np.maximum(0, e - 2.0))
        own = crest_h - prof + .03 * noise(h.shape, 8, 21, 1.6) + .012 * noise(h.shape, 3, 22)
        # under the crest the rougher data gives way; beyond it the higher of the two, rounded together
        m = smooth(5.5, 2.5, np.abs(side)) * smooth(34, 22, y) * inner
        h = h * (1 - m) + np.minimum(h, own) * m; kk = 1.2
        q = np.clip(.5 + .5 * (own - h) / kk, 0, 1); full = h * (1 - q) + own * q + kk * q * (1 - q)
        h = h + (full - h) * inner * smooth(34, 22, y)
        d = np.hypot(x - TOP_AT[0], y - TOP_AT[1])
        # Along the rest of the ridge: a rounded, trodden strip a metre or so wide on the crest.
        trod = 0 * np.exp(-((side + .6) / 1.1) ** 2) * smooth(6, 16, d) * inner * smooth(400, 330, s * 0 + np.abs(y - 30))
        h = h * (1 - .7 * trod) + nd.gaussian_filter(h, 3) * .7 * trod
        # a path trodden into the snow
        trench = np.exp(-((side + .75 + .25 * np.sin(y * .35)) / .34) ** 2) * smooth(60, 10, np.abs(y + 30)) * (slope < 1.6)
        h -= .16 * trench * (1 + .5 * noise(h.shape, 4, 31))
    elif name == 'col':
        h += inner * (.10 * noise(h.shape, 12, 41, 2) + .12 * np.maximum(0, noise(h.shape, 5, 42)))
    elif name == 'kala':
        h += inner * (.5 * noise(h.shape, 16, 51) + .30 * np.abs(noise(h.shape, 6, 52)) + .12 * noise(h.shape, 2.5, 53))
    elif name == 'rong':
        h += inner * (.2 * noise(h.shape, 40, 61) + .22 * noise(h.shape, 10, 62) + .06 * noise(h.shape, 3, 63))
    # the edge is the ring's own straight-line heights
    b = smooth(6, 0, edge); h = h * (1 - b) + lin * b
    return h.astype('f4')

if __name__ == '__main__':
    rings = {0: np.load(WORK / 'h0.npy'), 1: np.load(WORK / 'h1.npy')}
    for name in PATCHES:
        h = patch(name, rings); np.save(WORK / f'p_{name}.npy', h); print(name, h.min(), h.max(), np.unravel_index(h.argmax(), h.shape))

"""The very top, close up: snow trodden by many boots, and the mound the scarves and flags lie on. Shaped after climbers' photographs of
the real one (spec.md, "The very top"). Starts from the ground the app already ships, so it sits on it exactly.

  python3 summit.py            -> WORK/summit.npz (heights), public/data/crest.webp (bumps)
  blender -b -P cloth.py       -> drapes the cloth on it and writes public/data/summit.bin"""
import gzip, json, os
from pathlib import Path
import numpy as np, cv2
from scipy import ndimage as nd

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'apps/peak/public/data'
WORK = Path(os.environ.get('SUMMIT_WORK', '/tmp/peak-summit')); WORK.mkdir(parents=True, exist_ok=True)
X0, X1, Z0, Z1 = -3.9, 4.1, -8.0, 8.0           # metres east and north of where the summit's visitors stand (on the half-metre ground's own lines)
PX = 160                                          # pixels to a metre
MOUND = (0.3, 2.95)
WIND = np.array([0.93, -0.36])
rng = np.random.default_rng(8849)

def base():
    """The shipped ground under the box, read off its own triangles."""
    plan = json.loads((OUT / 'terrain.json').read_text()); raw = gzip.decompress((OUT / 'terrain.bin').read_bytes())
    at = np.array(plan['stops']['top']['at']); k = 40                  # 2.5 cm
    W, H = int((X1 - X0) * k) + 1, int((Z1 - Z0) * k) + 1
    out = np.full((H, W), np.nan)
    for id_, lo, size, n, v, m, i, big in plan['sets']['top']:
        if id_ != 'top': continue
        q = np.frombuffer(raw, '<u2', n * 3, v).reshape(3, n).astype('i8').cumsum(1) & 65535
        p = (q.T / 65535 * np.array(size) + np.array(lo)) - at
        d = np.frombuffer(raw, '<u4' if big else '<u2', m * 3, i).astype('i8'); ix = np.empty(m * 3, 'i8'); nxt = 0
        for a in range(m * 3):
            ix[a] = nxt - d[a]
            if d[a] == 0: nxt += 1
        T = p[ix.reshape(-1, 3)]
        lo_, hi_ = T.min(1), T.max(1)
        T = T[(lo_[:, 0] < X1) & (hi_[:, 0] > X0) & (lo_[:, 2] < Z1) & (hi_[:, 2] > Z0)]
        for t in T:
            a, b, c = t; g0, g1 = (t[:, [0, 2]].min(0) - [X0, Z0]) * k, (t[:, [0, 2]].max(0) - [X0, Z0]) * k
            xs = np.arange(max(0, int(np.ceil(g0[0] - 1e-6))), min(W - 1, int(np.floor(g1[0] + 1e-6))) + 1); zs = np.arange(max(0, int(np.ceil(g0[1] - 1e-6))), min(H - 1, int(np.floor(g1[1] + 1e-6))) + 1)
            if not len(xs) or not len(zs): continue
            X, Z = np.meshgrid(xs / k + X0, zs / k + Z0)
            den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
            if abs(den) < 1e-12: continue
            u = ((b[2] - c[2]) * (X - c[0]) + (c[0] - b[0]) * (Z - c[2])) / den; w = ((c[2] - a[2]) * (X - c[0]) + (a[0] - c[0]) * (Z - c[2])) / den
            ok = (u >= -1e-6) & (w >= -1e-6) & (u + w <= 1 + 1e-6)
            y = u * a[1] + w * b[1] + (1 - u - w) * c[1]
            sub = out[np.ix_(zs, xs)]; sub[ok] = np.fmax(sub[ok], y[ok]); out[np.ix_(zs, xs)] = sub
    assert not np.isnan(out).any(), np.isnan(out).sum()
    return out

W, H = int((X1 - X0) * PX), int((Z1 - Z0) * PX)
X, Z = np.meshgrid((np.arange(W) + .5) / PX + X0, (np.arange(H) + .5) / PX + Z0)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def noise(wave, seed, stretch=1.0):
    """Smooth noise about -1..1 with features `wave` metres across, drawn out `stretch` times along the wind."""
    g = np.random.default_rng(seed); s = max(1, int(wave * PX / 10)); pad = 8
    h, w = H // s + 2 * pad + 60, W // s + 2 * pad + 60; m = max(h, w)
    f = nd.gaussian_filter(g.standard_normal((m, m)), (wave * PX / s / 3.2, wave * PX / s / 3.2 * stretch)); f /= f.std() * 2
    c, d = WIND
    u, v = ((X - X0) * c - (Z - Z0) * -d * -1) * PX / s, (-(X - X0) * d + (Z - Z0) * c) * PX / s
    u = ((X - X0) * c + (Z - Z0) * d) * PX / s
    return nd.map_coordinates(f, [v + m * .12, u + m * .30], order=1, mode='wrap')

def build():
    b = base()
    edge = np.minimum.reduce([X - X0, X1 - X, Z - Z0, Z1 - Z]); fade = sm(.05, 1.1, edge)
    B = cv2.resize(b.astype('f4'), (W, H), interpolation=cv2.INTER_LINEAR)
    B += (nd.gaussian_filter(B, .34 * PX, truncate=2.5) - B) * fade                # its flat triangles rounded
    mx, mz = X - MOUND[0], Z - MOUND[1]
    # ---- where boots go: along the crest, and all round the mound
    path = -.12 + .18 * np.sin(Z * .9)
    trod = np.maximum(np.exp(-((X - path) / .95) ** 2), np.exp(-(np.hypot(mx, mz) / 1.75) ** 4))
    trod = np.clip(trod * (1 + .35 * noise(1.1, 3)), 0, 1) * sm(1.0, 2.2, 8.4 - np.abs(Z) * 1.0)
    # ---- wind-packed snow: ridges cut by the wind, steep at their upwind ends
    r = 1 - np.abs(noise(.42, 11, 3.2)); r2 = 1 - np.abs(noise(.16, 12, 2.6))
    wind = .045 * (r - .6) + .014 * (r2 - .6) + .03 * noise(1.3, 13, 1.8)
    h = wind * (1 - .75 * trod) + .035 * trod * noise(.75, 14) + .022 * trod * noise(.28, 15)
    # ---- the mound: old snow over thirty years' scarves, with a long low tail to the south
    rr = np.hypot(mx / .78, mz / .95) * (1 + .10 * noise(.6, 21))
    mound = .62 * np.clip(1 - rr ** 1.7, 0, 1) + .10 * sm(1.9, .7, rr)
    tail = .20 * np.exp(-((X - .42 - .10 * np.sin(Z * 2)) / .42) ** 2) * sm(-.9, 1.6, Z) * sm(3.6, 2.4, Z)
    own = np.maximum(mound, tail)
    h += own * (1 + .16 * noise(.22, 22) + .10 * noise(.09, 23))
    # ---- boots, oldest first: each sinks in, throws up a rim, and the next half rubs it out
    def boot(cx, cz, a, deep, crisp):
        R = .26; i0, i1, j0, j1 = [int(v) for v in ((cz - R - Z0) * PX, (cz + R - Z0) * PX, (cx - R - X0) * PX, (cx + R - X0) * PX)]
        if i0 < 0 or j0 < 0 or i1 >= H or j1 >= W: return
        sl = np.s_[i0:i1, j0:j1]; x, z = X[sl] - cx, Z[sl] - cz
        u, v = x * np.cos(a) - z * np.sin(a), x * np.sin(a) + z * np.cos(a)       # v: toe ahead
        half = .052 + .010 * sm(-.12, .10, v) - .008 * np.exp(-((v + .02) / .05) ** 2)
        e = (np.abs(u / half) ** 2.6 + np.abs(v / .158) ** 3.2) ** (1 / 2.8)
        e = e + (.12 + .5 * (1 - crisp)) * nz[sl] + .10 * nz2[sl]
        inside = sm(1.12, .86, e); rim = np.exp(-((e - 1.28) / .20) ** 2)
        floor = np.average(h[sl], weights=inside + 1e-6) - deep
        h[sl] = h[sl] * (1 - inside * .88) + (floor + .25 * (h[sl] - h[sl].mean())) * inside * .88 + rim * deep * .38 * (1 + .9 * nz2[sl])
        # crampons: ten down points and two ahead
        for pu, pv in [(.035, .13), (-.035, .13), (.042, .075), (-.042, .075), (.038, .02), (-.038, .02), (.03, -.08), (-.03, -.08), (.032, -.13), (-.032, -.13), (.018, .172), (-.018, .172)]:
            h[sl] -= .022 * crisp * np.exp(-(((u - pu) / .0075) ** 2 + ((v - pv) / .011) ** 2))
    nz, nz2 = noise(.10, 31), noise(.05, 32)
    n = 1700
    for k in range(n):
        age = k / n
        if rng.random() < .62: cz = rng.uniform(-6.6, 6.2); cx = -.12 + .18 * np.sin(cz * .9) + rng.normal(0, .46); a = (0 if rng.random() < .5 else np.pi) + rng.normal(0, .35)
        else: t = rng.uniform(0, 6.3); q = rng.uniform(.95, 1.9); cx, cz = MOUND[0] + np.sin(t) * q, MOUND[1] + np.cos(t) * q; a = rng.uniform(0, 6.3)
        if np.hypot((cx - MOUND[0]) / .78, (cz - MOUND[1]) / .95) < .9: continue
        boot(cx, cz, a, rng.uniform(.018, .05) * (.7 + .5 * age), .9 * max(0, age - .55) / .45 * rng.random() + .05)
        if k % 150 == 149 and k < 1600: soft = nd.gaussian_filter(h, 2.6); h[:] = h + (soft - h) * trod * .8; h += trod * (.007 * noise(.07, 40 + k) + .004 * noise(.025, 4000 + k))
    h[:] = h + (nd.gaussian_filter(h, 1.6) - h) * trod
    # ---- crust and crumbs
    h += .0035 * noise(.035, 51) * (.5 + .8 * trod) + .0016 * noise(.016, 52) + .010 * trod * np.maximum(0, noise(.11, 53)) ** 2 + .006 * trod * noise(.05, 54)
    for _ in range(900):
        cx, cz = rng.normal(0, 1.3), rng.uniform(-6.5, 6.5)
        if rng.random() < .45: t = rng.uniform(0, 6.3); q = rng.uniform(.6, 1.6); cx, cz = MOUND[0] + np.sin(t) * q, MOUND[1] + np.cos(t) * q
        s = .008 + .03 * rng.random() ** 2.5; R = s * 2.2; i0, i1, j0, j1 = [int(v) for v in ((cz - R - Z0) * PX, (cz + R - Z0) * PX + 1, (cx - R - X0) * PX, (cx + R - X0) * PX + 1)]
        if i0 < 0 or j0 < 0 or i1 >= H or j1 >= W: continue
        sl = np.s_[i0:i1, j0:j1]; x, z = X[sl] - cx, Z[sl] - cz; t = rng.uniform(0, 3)
        e = ((np.abs(x * np.cos(t) + z * np.sin(t)) / s) ** 2.4 + (np.abs(z * np.cos(t) - x * np.sin(t)) * rng.uniform(.7, 1.5) / s) ** 2.4) ** .42 + .35 * nz2[sl]
        h[sl] += s * .8 * sm(1.3, .2, e)
    # old snow is hard: boots mark it, they don't plough it
    d = h - own; low = nd.gaussian_filter(d, 9); h[:] = own * (1 + .10 * noise(.22, 22)) + .50 * low + .80 * (d - low)
    h *= fade
    return b, B, h, own, trod * fade

if __name__ == '__main__':
    b, B, h, own, trod = build()
    total = B + h
    # the bumps as a picture: which way each spot leans beyond the ground's own lean (red east, green north), and hollows (blue)
    big = nd.gaussian_filter(h, 3)
    gz, gx = np.gradient(h, 1 / PX)
    N = np.stack([-gx, -gz], -1); N /= np.sqrt(1 + (N ** 2).sum(-1, keepdims=True))
    hollow = sum(np.clip((nd.gaussian_filter(h, s) - h) / (s / PX * .35), -1, 1) for s in (4, 12, 32)) / 3
    img = np.stack([(hollow * .5 + .5), N[..., 1] * .5 + .5, N[..., 0] * .5 + .5], -1)      # cv2 is BGR
    cv2.imwrite(str(OUT / 'crest.webp'), np.clip(np.round(img * 255), 0, 255).astype('u1'), [cv2.IMWRITE_WEBP_QUALITY, 88])
    np.savez(WORK / 'summit.npz', h=total.astype('f4'), relief=h.astype('f4'), own=own.astype('f4'), trod=trod.astype('f4'), box=[X0, X1, Z0, Z1], px=PX)
    print('crest.webp', (OUT / 'crest.webp').stat().st_size, 'relief', h.min(), h.max(), 'ground', total.min(), total.max())
    # a look at it: lit from the south-east
    L = np.array([.75, .45, -.48]); L /= np.linalg.norm(L); gz, gx = np.gradient(total, 1 / PX)
    s = np.clip((-gx * L[0] + L[1] - gz * L[2]) / np.sqrt(1 + gx ** 2 + gz ** 2), 0, 1)
    cv2.imwrite(str(WORK / 'look.png'), cv2.resize((s[::-1] * 255).astype('u1'), None, fx=.6, fy=.6, interpolation=cv2.INTER_AREA))

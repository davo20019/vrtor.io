"""Normals and sunlight for each ring, as pictures (rows south to north):
WORK/n<ring>.png: the ground's normal (red: east, green: north). WORK/s<ring>.png: red, how high the Sun must stand in the
morning before it lights this spot; green, how low it may sink in the evening. So any hour's shadows come from one picture.
The Sun is that of 16 May 2026 at the summit; heights are Sun heights, encoded by `code`."""
import sys, math
import numpy as np, cv2
from scipy import ndimage as nd
from common import *

def sun(t):
    """Sun at t hours Nepal time (UTC + 5:45) on 16 May 2026: azimuth from north by east, and height, radians (no refraction)."""
    n = (2461176.5 - 2451545.0) + (t - 5.75) / 24              # days from J2000; JD 2461176.5 is 0 h UTC, 16 May 2026
    L, g = math.radians((280.460 + .9856474 * n) % 360), math.radians((357.528 + .9856003 * n) % 360)
    lam = L + math.radians(1.915) * math.sin(g) + math.radians(.020) * math.sin(2 * g); eps = math.radians(23.439 - 4e-7 * n)
    ra, dec = math.atan2(math.cos(eps) * math.sin(lam), math.cos(lam)), math.asin(math.sin(eps) * math.sin(lam))
    lst = math.radians((280.46061837 + 360.98564736629 * n + LON) % 360); ha = lst - ra; la = math.radians(LAT)
    el = math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha))
    az = math.atan2(-math.sin(ha), math.tan(dec) * math.cos(la) - math.sin(la) * math.cos(ha))
    return az % (2 * math.pi), el

def lifted(el):
    """How much the air lifts the Sun near the horizon (radians)."""
    d = math.degrees(el); return el + math.radians(.5 * math.exp(-max(d + 1, 0) / 2.5) * .6)

code = lambda el_deg: np.clip((np.asarray(el_deg, float) + 4) / 80, 0, 1) ** .5       # Sun height -> 0..1

H = {r: np.load(WORK / f'h{r}.npy') for r in RINGS}

def grid_height(x0, y0, cell, n):
    """Best heights on a grid of n x n points from (x0, y0)."""
    out = np.zeros((n, n), 'f4')
    for r in (3, 2, 1, 0):
        bx, by, _, _ = box(r); c = RINGS[r]['cell']
        src = H[r]
        if cell > 2 * c: src = cv2.GaussianBlur(src, (0, 0), cell / c / 2.5)
        M = np.array([[cell / c, 0, (x0 - bx) / c], [0, cell / c, (y0 - by) / c]], 'f8')
        a = cv2.warpAffine(src, M, (n, n), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_CONSTANT, borderValue=-9999)
        ok = a > -500; out[ok] = a[ok]
    return out

def normals(r, n):
    c = RINGS[r]['cell']; L = c * RINGS[r]['n']; cell = L / n; x0, y0, _, _ = box(r)
    h = grid_height(x0 + cell / 2, y0 + cell / 2, cell, n)
    gy, gx = np.gradient(h, cell); m = np.sqrt(1 + gx * gx + gy * gy)
    img = np.stack([np.full_like(h, 255), (-gy / m * .5 + .5) * 255, (-gx / m * .5 + .5) * 255], -1)     # BGR for cv2
    cv2.imwrite(str(WORK / f'n{r}.png'), np.round(img).astype('u1'))

def suns(r, n):
    L = RINGS[r]['cell'] * RINGS[r]['n']; cell = L / n; x0, y0, _, _ = box(r); x0 += cell / 2; y0 += cell / 2
    h0 = grid_height(x0, y0, cell, n) + min(3.0, cell / 4)
    levels = [(cell * 2 ** (2 * k), cell * 64 * 4 ** k) for k in range(8)]              # cell size, out to how far
    levels = [(c, d) for c, d in levels if c < 5000]
    pads = []
    for c, d in levels:
        pad = math.ceil(d / c) + 2; m = math.ceil(L / c) + 2 * pad
        pads.append((c, d, pad, grid_height(x0 - pad * c, y0 - pad * c, c, m)))
    els = np.array([-3, -2.5, -2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12, 14, 17, 20, 24, 28, 32, 37, 42, 48, 54, 60, 66, 72])
    ts = np.arange(4.0, 20.0, 1 / 120); se = np.array([math.degrees(sun(t)[1]) for t in ts]); sa = np.array([sun(t)[0] for t in ts]); noon = se.argmax()
    res = []
    for half in (0, 1):
        idx = slice(0, noon + 1) if half == 0 else slice(noon, None)
        e, a = se[idx], np.unwrap(sa[idx])
        if half: e, a = e[::-1], a[::-1]
        need = np.full((n, n), -4.0, 'f4'); last = None            # going up from below: the Sun's height when it last stopped being hidden
        for E in els:
            if E > e.max(): break
            az = np.interp(E, e, a); dx, dy = math.sin(az), math.cos(az)
            el = math.radians(E) + (lifted(math.radians(E)) - math.radians(E))
            hor = np.full((n, n), -1.0, 'f4'); d = cell * 1.5
            top = 4500
            while d < 170000:
                if d * math.tan(max(el, 0.0005)) > top + 400: break
                c, dm, pad, src = next(p for p in pads if p[1] >= d) if d < pads[-1][1] else pads[-1]
                M = np.array([[cell / c, 0, pad + dx * d / c], [0, cell / c, pad + dy * d / c]], 'f8')
                s = cv2.warpAffine(src, M, (n, n), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
                np.maximum(hor, (s - h0) / d - d / (2 * R_EFF), out=hor)
                d += max(cell * .9, d * .055)
            margin = math.degrees(el) - np.degrees(np.arctan(hor))     # over 0: lit
            if last is not None:
                pm, pE = last
                cross = (pm < 0) & (margin >= 0); f = np.clip(-pm / np.maximum(margin - pm, 1e-6), 0, 1)
                need = np.where(cross, pE + f * (E - pE), need); need = np.where(margin < 0, E + 1.0, need)
            else: need = np.where(margin < 0, E + .5, need)
            last = (margin, E)
        res.append(need)
        print('  ring', r, 'half', half, np.percentile(need, [5, 50, 95]).round(1), flush=True)
    img = np.stack([np.zeros((n, n)), code(res[1]) * 255, code(res[0]) * 255], -1)
    img = np.round(img).astype('u1')
    if r < 2: img = cv2.medianBlur(cv2.medianBlur(img, 7 - 4 * r), 7 - 4 * r)          # the specks the 4 m heights' noise makes
    cv2.imwrite(str(WORK / f's{r}.png'), img)

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'times':
        for t in (4.6, 4.8, 5, 5.25, 5.5, 6, 9, 11.9, 15, 18, 18.4, 18.6, 18.8, 19): print(t, [round(math.degrees(v), 2) for v in sun(t)])
        sys.exit()
    for r, n in ((0, 4096), (1, 2048), (2, 2048), (3, 1024)): normals(r, n)
    for r, n in ((0, 2048), (1, 2048), (2, 1024)): suns(r, n)

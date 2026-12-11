"""The land's colour and the detail pictures -> WORK/c<ring>.png (square root of reflectance, rows south to north) and
apps/peak/public/data/{rock,snow,stones}.webp (normal in red and green, lightness in blue; Poly Haven, CC0)."""
import sys
import numpy as np, cv2
from scipy import ndimage as nd
from common import *

KANGSHUNG = np.array([(70, -420), (14, -4), (50, 50), (500, 560), (900, 1150), (2400, 1900), (6500, 2200), (9000, -2000), (8000, -7500), (1500, -6800), (880, -2900), (720, -2300), (600, -1700), (320, -900)], float)

def tiles(r, day):
    """One day's picture: the northern tiles, and the southern ones brought to their contrast (by ranks, where they overlap)."""
    n, s = (np.load(WORK / f's2_{r}_{day}{q}.npy').astype('f4') for q in 'ns')
    n, s = np.where(n == 0, np.nan, n), np.where(s == 0, np.nan, s)
    both = np.isfinite(n).all(-1) & np.isfinite(s).all(-1)
    out = np.empty_like(n); q = np.linspace(0, 100, 201)
    x0, y0, x1, y1 = box(r); size = n.shape[0]; y = y0 + (np.arange(size) + .5) * (y1 - y0) / size
    w = np.clip((y + 5200) / 2600, 0, 1)[:, None]         # northern tiles from 2.6 km south of the summit up, feathered
    ln, ls = n.mean(-1), s.mean(-1)
    tone = np.interp(ls, np.percentile(ls[both], q) + np.arange(201) * 1e-3, np.percentile(ln[both], q))
    for b in range(3):
        fix = np.median((n[..., b] / ln)[both & (ln < 4000)]) / np.median((s[..., b] / ls)[both & (ln < 4000)])
        tint = np.clip(s[..., b] / ls * np.where(ls < 5000, fix, 1), .86, 1.16)
        m = np.where(np.isfinite(ls), tone * tint, np.nan); v = n[..., b]
        out[..., b] = np.where(np.isfinite(v), np.where(np.isfinite(m), v * w + m * (1 - w), v), m)
    return out

def s2(r, size):
    d = [tiles(r, k) for k in ('20240426', '20240401', '20250421')]
    # 26 April, the nearest to summit days, with the rock blown bare; where it is much brighter than the middle of the three, that
    # is cloud, and the middle one is used
    med = np.nanmedian(np.stack(d), 0); over = np.nanmean(d[0] - med, -1)
    k = np.clip((cv2.GaussianBlur(np.nan_to_num(over), (0, 0), 1.5) - 900) / 700, 0, 1)[..., None]
    m = np.where(np.isnan(d[0]), med, d[0] * (1 - k) + med * k)
    x0, y0, x1, y1 = box(r); n = m.shape[0]; c = (x1 - x0) / n
    pts = np.round(np.stack([(KANGSHUNG[:, 0] - x0) / c, (KANGSHUNG[:, 1] - y0) / c], 1)).astype('i4')
    k = np.zeros((n, n), 'f4'); cv2.fillPoly(k, [pts], 1.0); k = cv2.GaussianBlur(k, (0, 0), 60 / c if c < 30 else 2)[..., None]
    m = m * (1 - k) + np.where(np.isnan(d[2]), m, d[2]) * k          # the Kangshung side on the one day it was clear
    m = np.where(np.isnan(m), np.nanmedian(m), m)
    return m / 10000

def finish(a):
    """Reflectance to the picture: nothing over 0.95, a touch less blue in the snow's shadows (the sky's light, put back by the shader)."""
    a = np.clip(a, .012, 1.3)
    lum = a.mean(-1, keepdims=True)
    a = np.where(lum > .85, a * (.85 + .1 * np.tanh((lum - .85) / .1)) / lum, a)
    return np.clip(a, 0, 1)

def save(a, r):
    cv2.imwrite(str(WORK / f'c{r}.png'), np.round(np.sqrt(finish(a))[..., ::-1] * 255).astype('u1'))

if __name__ == '__main__':
    want = sys.argv[1:] or ['0', '1', 'far', 'detail']
    if '0' in want: save(s2(0, 2048), 0)
    if '1' in want or 'far' in want:
        one = s2(1, 4096)
        if '1' in want: save(one, 1)
        if 'far' in want:
            def far(r):
                a = np.load(WORK / f'far{r}.npy').astype('f4') / 10000; n = a.shape[0]
                hole = nd.binary_dilation(a.sum(-1) <= .0001, iterations=3)
                # a wedge no clear day covers: what the land round it is like at each height
                h = np.load(WORK / f'h{r}.npy'); h = cv2.resize(h.astype('f4'), (n, n), interpolation=cv2.INTER_LINEAR)
                lot = ~hole & nd.binary_dilation(hole, iterations=n // 40); q = np.arange(500, 8800, 150)
                for b in range(3):
                    like = np.array([np.median(a[..., b][lot & (np.abs(h - v) < 150)]) if (lot & (np.abs(h - v) < 150)).sum() > 30 else np.nan for v in q])
                    good = np.isfinite(like)
                    if good.any(): a[..., b][hole] = np.interp(h[hole], q[good], like[good])
                return a
            e2 = far(2)
            # ring 1 on ring 2's pixels, and the rest given its brightness where they meet
            m = 1024; small = cv2.resize(one, (m, m), interpolation=cv2.INTER_AREA); f = slice(2048 - 512, 2048 + 512); mid = e2[f, f]
            bare = (mid.mean(-1) < .25) & (small.mean(-1) < .25)
            gain = np.clip(np.median(small[bare], 0) / np.median(mid[bare], 0), .7, 1.4); print('gain', gain)
            bright = np.clip((e2.mean(-1, keepdims=True) - .25) / .2, 0, 1); out2 = e2 * (gain * (1 - bright) + bright)
            pad = np.zeros((m, m), 'f4'); pad[40:-40, 40:-40] = 1; pad = cv2.GaussianBlur(pad, (0, 0), 16)[..., None]
            out2[f, f] = out2[f, f] * (1 - pad) + small * pad
            save(out2, 2)
            e3 = far(3); bright = np.clip((e3.mean(-1, keepdims=True) - .25) / .2, 0, 1); out3 = e3 * (gain * (1 - bright) + bright)
            inner = cv2.resize(out2, (512, 512), interpolation=cv2.INTER_AREA); out3[256:768, 256:768] = inner
            save(out3, 3)
    if 'detail' in want:
        OUT.mkdir(parents=True, exist_ok=True); T = RAW / 'tex'
        for name, src, size in (('rock', 'marble_cliff_05', 1024), ('snow', 'snow_02', 1024), ('stones', 'gray_rocks', 1024)):
            nor = cv2.resize(cv2.imread(str(T / f'{src}_nor_gl_2k.jpg')), (size, size), interpolation=cv2.INTER_AREA)
            lum = cv2.resize(cv2.cvtColor(cv2.imread(str(T / f'{src}_diff_2k.jpg')), cv2.COLOR_BGR2GRAY), (size, size), interpolation=cv2.INTER_AREA).astype('f4')
            lum = np.clip((lum - lum.mean()) / lum.std() * 42 + 128, 0, 255)
            img = np.stack([lum, nor[..., 1].astype('f4'), nor[..., 2].astype('f4')], -1)
            cv2.imwrite(str(OUT / f'{name}.webp'), img.astype('u1'), [cv2.IMWRITE_WEBP_QUALITY, 88])

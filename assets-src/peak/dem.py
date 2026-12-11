"""Heights for each ring (node grids, (n+1) x (n+1), rows south to north), as WORK/h<ring>.npy.
Inputs: Pleiades DEM of the Khumbu, 4 m, 23 March 2017 (E. Berthier, CC BY 4.0, doi.org/10.5281/zenodo.6979691) as RAW/pl.tif;
Copernicus GLO-30 (read from AWS open data). Where both exist Pleiades wins, shifted to fit GLO-30 in height (its heights
are above the ellipsoid) and feathered over 250 m at its edge."""
import numpy as np, rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import Affine
from scipy import ndimage as nd
from common import *

def glo(lat, lon):
    n = f'Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM'
    return f'/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif'

def transform(r):
    x0, y0, x1, y1 = box(r); c = RINGS[r]['cell']
    return Affine(c, 0, x0 - c / 2, 0, c, y0 - c / 2)          # pixel centres are the nodes; rows go north

def warp(r, files, level=None, resampling=Resampling.cubic, nodata=None):
    n = RINGS[r]['n'] + 1
    out = np.full((n, n), np.nan, 'f4')
    for f in files:
        try: d = rasterio.open(f, **({'overview_level': level} if level is not None else {}))
        except rasterio.errors.RasterioIOError as e:
            print('  missing', f.split('/')[-1]); continue
        part = np.full((n, n), np.nan, 'f4')
        reproject(rasterio.band(d, 1), part, dst_transform=transform(r), dst_crs=CRS, dst_nodata=np.nan, src_nodata=nodata if nodata is not None else d.nodata, resampling=resampling)
        ok = np.isfinite(part); out[ok] = part[ok]
        d.close()
    return out

def pushpull(a, ok):
    """Fills what isn't `ok` smoothly from round it."""
    w = ok.astype('f4'); v = a.astype('f4') * w
    if min(a.shape) <= 4 or w.all():
        return np.where(w > 0, v / np.maximum(w, 1e-6), (v.sum() / max(w.sum(), 1e-6)))
    H, W = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2
    sw = w[:H, :W].reshape(H // 2, 2, W // 2, 2).sum((1, 3)); sv = v[:H, :W].reshape(H // 2, 2, W // 2, 2).sum((1, 3))
    import cv2
    low = pushpull(np.where(sw > 0, sv / np.maximum(sw, 1e-6), 0), sw > 0)
    up = cv2.resize(low.astype('f4'), (W, H), interpolation=cv2.INTER_LINEAR)
    up = np.pad(up, ((0, a.shape[0] - H), (0, a.shape[1] - W)), mode='edge')
    return np.where(ok, a, up)

# The far peaks' surveyed heights: GLO-30 rounds sharp tops off (Makalu by 240 m).
PEAKS = [('Lhotse', 860, -2864, 8516), ('Makalu', 16096, -10688, 8485), ('Cho Oyu', -26016, 12096, 8188), ('Shishapangma', -112512, 41344, 8027), ('Kangchenjunga', 120576, -30976, 8586),
         ('Gyachung Kang', -17728, 12224, 7952), ('Chomo Lonzo', 17952, -6368, 7804), ('Ama Dablam', -6336, -13984, 6812), ('Baruntse', 5344, -12832, 7162),
         ('Gaurishankar', -57856, -3456, 7134), ('Jannu', 110976, -32768, 7710), ('Cholatse', -15712, -7552, 6440), ('Melungtse', -48640, -1792, 7181), ('Pumori', -9592, 3104, 7161), ('Kangtega', -10592, -21760, 6782)]

def sharpen(r, h):
    """Brings each peak's top up to its surveyed height, most at the top and along its ridges, none 700 m down."""
    x0, y0, x1, y1 = box(r); c = RINGS[r]['cell']; n = RINGS[r]['n']
    for name, x, y, top in PEAKS:
        i, j, w = round((y - y0) / c), round((x - x0) / c), int(2200 / c)
        if not (w < i < n - w and w < j < n - w): continue
        a = h[i - w:i + w + 1, j - w:j + w + 1]; k = int(max(2, 300 / c))
        m = a[w - k:w + k + 1, w - k:w + k + 1].max(); d = top - m
        yy, xx = np.mgrid[-w:w + 1, -w:w + 1] * c
        near = np.clip(1.15 - np.hypot(xx, yy) / 2000, 0, 1)
        a += (d * np.clip((a - (m - 700)) / 700, 0, 1) ** 2 * near).astype('f4')
        print(f'  {name}: {m:.0f} raised by {d:.0f}')
    return h

def fill(a):
    bad = ~np.isfinite(a)
    if bad.any():
        i = nd.distance_transform_edt(bad, return_distances=False, return_indices=True)
        a = a[tuple(i)]
    return a

if __name__ == '__main__':
    import sys
    want = [int(x) for x in sys.argv[1:]] or [0, 1, 2, 3]
    near = [glo(a, o) for a in (27, 28) for o in (86, 87)]
    if 3 in want:
        h = warp(3, [glo(a, o) for a in range(24, 32) for o in range(83, 92)], level=2, resampling=Resampling.bilinear)
        np.save(WORK / 'h3.npy', fill(h)); print('ring 3', np.nanmin(h), np.nanmax(h), np.isnan(h).mean())
    if 2 in want:
        h = np.load(WORK / "g2.npy") if (WORK / 'g2.npy').exists() else fill(warp(2, [glo(a, o) for a in (26, 27, 28, 29) for o in (85, 86, 87, 88)], level=0)); np.save(WORK / 'g2.npy', h)
        h = sharpen(2, h); np.save(WORK / 'h2.npy', h); print('ring 2', h.min(), h.max())
    if 1 in want or 0 in want:
        if (WORK / 'g0.npy').exists(): g0, g1 = np.load(WORK / 'g0.npy'), np.load(WORK / 'g1.npy')
        else:
            g0 = warp(0, near); g1 = fill(warp(1, near)); np.save(WORK / 'g0.npy', g0); np.save(WORK / 'g1.npy', g1)
        p0 = warp(0, [RAW / 'pl.tif'], nodata=-9999)
        ok = np.isfinite(p0)
        gy, gx = np.gradient(nd.gaussian_filter(g0, 4), 4); flat = np.hypot(gx, gy) < .6
        d = (p0 - g0)[ok & flat]; off = float(np.median(d)); print('Pleiades minus GLO-30:', off, 'spread', np.percentile(d - off, [5, 25, 75, 95]))
        # single bad cells
        m = nd.median_filter(np.where(ok, p0, 0), 5); spike = ok & (np.abs(p0 - m) > 25); print('spikes', spike.sum()); ok &= ~spike
        # a 3 x 3 median takes the matching noise off; holes are bridged smoothly by GLO-30's shape plus the difference round them
        ok = nd.binary_erosion(ok, iterations=1) | (ok & ~nd.binary_dilation(~ok, iterations=3))
        p0 = np.where(ok, nd.median_filter(np.where(ok, p0, g0 + off), 3), np.nan)
        diff = pushpull(np.where(ok, p0 - off - g0, 0), ok)
        inside = nd.distance_transform_edt(nd.binary_closing(ok, iterations=8)) * 4        # metres from the edge of the Pleiades data
        t = np.clip(inside / 250, 0, 1); t = t * t * (3 - 2 * t)
        h = g0 + t * diff
        print('top of the crest', np.nanmax(h), 'survey', TOP)
        h = sharpen(0, h); np.save(WORK / 'h0.npy', h.astype('f4')); np.save(WORK / 'pl0.npy', t.astype('f4'))
        g1 = sharpen(1, g1)
        np.save(WORK / 'h1.npy', g1); print('ring 1', g1.min(), g1.max())

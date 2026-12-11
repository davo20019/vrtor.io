"""Sentinel-2 colour for the rings: WORK/rgb<ring>.npy, reflectance x 10000 (uint16), rows south to north.
Rings 0 and 1: Sentinel-2 L2A from AWS open data (contains modified Copernicus Sentinel data 2024-2025), three clear days
of April (a month before the climbing season's summit days). Rings 2 and 3 are far.py's (the EOX picture fetched here was tried and not used)."""
import sys, math, subprocess, concurrent.futures as cf
import numpy as np, rasterio
from rasterio.vrt import WarpedVRT
from rasterio.transform import Affine
from rasterio.enums import Resampling
from common import *

DAYS = [('20240426', {'45RVL': 'S2B_45RVL_20240426_0_L2A', '45RVM': 'S2B_45RVM_20240426_0_L2A', '45RWL': 'S2B_45RWL_20240426_0_L2A', '45RWM': 'S2B_45RWM_20240426_0_L2A'}),
        ('20240401', {'45RVL': 'S2A_45RVL_20240401_0_L2A', '45RVM': 'S2A_45RVM_20240401_0_L2A', '45RWL': 'S2A_45RWL_20240401_0_L2A', '45RWM': 'S2A_45RWM_20240401_0_L2A'}),
        ('20250421', {'45RVM': 'S2B_45RVM_20250421_0_L2A', '45RVL': 'S2B_45RVL_20250421_0_L2A', '45RWM': 'S2B_45RWM_20250421_0_L2A'})]
SIZE = {0: 2048, 1: 4096}

def band(i, name):
    p = i.split('_'); t = p[1]
    return f"/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/{int(t[:2])}/{t[2]}/{t[3:]}/{p[2][:4]}/{int(p[2][4:6])}/{i}/{name}.tif"

def read(i, name, r):
    x0, y0, x1, y1 = box(r); n = SIZE[r]; c = (x1 - x0) / n
    for k in range(3):
        try:
            with rasterio.open(band(i, name)) as d, WarpedVRT(d, crs=CRS, transform=Affine(c, 0, x0, 0, -c, y1), width=n, height=n, resampling=Resampling.bilinear) as v:
                return v.read(1)[::-1]
        except Exception as e: err = e
    raise err

def day(r, ids):
    out = np.zeros((SIZE[r], SIZE[r], 3), 'u2')
    jobs = [(t, b) for t in ids for b in range(3)]
    with cf.ThreadPoolExecutor(6) as ex:
        for (t, b), a in zip(jobs, ex.map(lambda j: read(ids[j[0]], ('B04', 'B03', 'B02')[j[1]], r), jobs)):
            ok = (a > 0) & (out[..., b] == 0); out[..., b][ok] = a[ok]
    return out

def eox(r, z, n):
    x0, y0, x1, y1 = box(r); c = (x1 - x0) / n
    from pyproj import Transformer
    e, nn = np.meshgrid(x0 + (np.arange(n) + .5) * c, y0 + (np.arange(n) + .5) * c)
    lon, lat = Transformer.from_crs(CRS, 'EPSG:4326', always_xy=True).transform(e, nn); del e, nn
    s = 2 ** z * 256
    X = (lon + 180) / 360 * s; Y = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * s; del lon, lat
    a0, a1, b0, b1 = int(X.min() // 256), int(X.max() // 256), int(Y.min() // 256), int(Y.max() // 256)
    from PIL import Image; import cv2
    def get(q):
        f = RAW / 'eox' / f'{z}_{q[0]}_{q[1]}.jpg'; f.parent.mkdir(exist_ok=True)
        if not f.exists(): subprocess.run(['curl', '-sfL4', '--retry', '6', '--retry-all-errors', '-m', '60', '-o', str(f), f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{q[1]}/{q[0]}.jpg'], check=True)
        return np.asarray(Image.open(f).convert('RGB'))
    qs = [(x, y) for y in range(b0, b1 + 1) for x in range(a0, a1 + 1)]; print('tiles', len(qs))
    big = np.zeros(((b1 - b0 + 1) * 256, (a1 - a0 + 1) * 256, 3), 'u1')
    with cf.ThreadPoolExecutor(6) as ex:
        for i, ((x, y), t) in enumerate(zip(qs, ex.map(get, qs))):
            if i % 40 == 0: print(i, flush=True)
            big[(y - b0) * 256:(y - b0 + 1) * 256, (x - a0) * 256:(x - a0 + 1) * 256] = t
    return cv2.remap(big, (X - a0 * 256 - .5).astype('f4'), (Y - b0 * 256 - .5).astype('f4'), cv2.INTER_AREA if False else cv2.INTER_LINEAR)

if __name__ == '__main__':
    for r in [int(a) for a in sys.argv[1:]]:
        if r >= 2:
            np.save(WORK / f'eox{r}.npy', eox(r, 11 if r == 2 else 9, 4096 if r == 2 else 2048)); print('ring', r); continue
        # the northern pair of tiles and the southern come out of ESA's processing with different contrast: kept apart here, matched in colour.py
        for name, ids in DAYS:
            for side, row in (('n', 'M'), ('s', 'L')):
                np.save(WORK / f's2_{r}_{name}{side}.npy', day(r, {t: i for t, i in ids.items() if t.endswith(row)})); print('ring', r, name, side, flush=True)

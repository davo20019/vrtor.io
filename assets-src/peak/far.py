"""Colour for rings 2 and 3: Sentinel-2 L2A (AWS open data) again, the clearest autumn or winter day for each 100 km tile
(the Himalaya is clearest from October to December) -> WORK/far<ring>.npy, reflectance x 10000, rows south to north."""
import os, sys, json, subprocess, concurrent.futures as cf
os.environ.update(GDAL_HTTP_TIMEOUT='90', GDAL_HTTP_CONNECTTIMEOUT='20', GDAL_HTTP_MAX_RETRY='6', GDAL_HTTP_RETRY_DELAY='1', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR')
import numpy as np, rasterio
from rasterio.vrt import WarpedVRT
from rasterio.transform import Affine
from rasterio.enums import Resampling
from common import *
from imagery import band

def stac(q):
    for k in range(4):
        r = subprocess.run(['curl', '-s4', '-m', '90', 'https://earth-search.aws.element84.com/v1/search', '-H', 'Content-Type: application/json', '-d', json.dumps(q)], capture_output=True, text=True).stdout
        try: return json.loads(r)['features']
        except Exception: pass
    return []

def choose():
    f = WORK / 'far.json'
    if f.exists(): return json.loads(f.read_text())
    best = {}
    for y in (2025, 2024, 2023):
        for lo, hi in ((f'{y}-11-01', f'{y}-11-20'), (f'{y}-11-21', f'{y}-12-10'), (f'{y}-12-11', f'{y}-12-31'), (f'{y}-10-12', f'{y}-10-31')):
            for lon0, lon1 in ((83.9, 85.5), (85.5, 87), (87, 88.5), (88.5, 89.9)):
                for c in stac({'collections': ['sentinel-2-l2a'], 'bbox': [lon0, 25.6, lon1, 30.4], 'datetime': f'{lo}T00:00:00Z/{hi}T23:59:59Z', 'limit': 400,
                               'query': {'eo:cloud_cover': {'lt': 8}, 's2:nodata_pixel_percentage': {'lt': 25}}, 'fields': {'include': ['id', 'properties.eo:cloud_cover', 'properties.s2:nodata_pixel_percentage', 'properties.s2:snow_ice_percentage']}}):
                    t = c['id'].split('_')[1]; p = c['properties']; score = p['eo:cloud_cover'] + .6 * p.get('s2:nodata_pixel_percentage', 0) + .15 * p.get('s2:snow_ice_percentage', 0)
                    if t not in best or score < best[t][0]: best[t] = (score, c['id'])
        print(y, len(best), flush=True)
    f.write_text(json.dumps(best)); return best

def read(i, name, r, n):
    keep = RAW / 'far' / f'{i}_{name}_{r}.npz'; keep.parent.mkdir(exist_ok=True)
    if keep.exists(): return np.load(keep)['a']
    x0, y0, x1, y1 = box(r); c = (x1 - x0) / n
    for k in range(3):
        try:
            with rasterio.open(band(i, name)) as d, WarpedVRT(d, crs=CRS, transform=Affine(c, 0, x0, 0, -c, y1), width=n, height=n, resampling=Resampling.average if r == 3 else Resampling.bilinear) as v:
                a = v.read(1)[::-1]; np.savez_compressed(keep, a=a); return a
        except Exception as e: err = e
    print('lost', i, name); return None

if __name__ == '__main__':
    best = choose(); print(len(best), sorted((t, round(v[0], 1)) for t, v in best.items()))
    for r, n in ((2, 4096), (3, 1024)):
        if len(sys.argv) > 1 and str(r) not in sys.argv[1:]: continue
        acc = np.zeros((n, n, 3), 'f4'); wt = np.zeros((n, n), 'f4')
        from scipy import ndimage as nd
        jobs = sorted(best.items(), key=lambda kv: kv[1][0])
        with cf.ThreadPoolExecutor(5) as ex:
            for (t, (score, i)), bands in zip(jobs, ex.map(lambda j: [read(j[1][1], b, r, n) for b in ('B04', 'B03', 'B02')], jobs)):
                if any(b is None for b in bands): continue
                a = np.stack(bands, -1).astype('f4'); ok = (a > 0).all(-1)
                if not ok.any(): continue
                # feathered over the 10 km the tiles overlap
                w = np.minimum(nd.distance_transform_edt(np.pad(ok, 1))[1:-1, 1:-1] * (box(r)[2] - box(r)[0]) / n / 8000, 1).astype('f4') ** 2 * ok + 1e-5 * ok
                both = ok & (wt > .01)
                if both.sum() > 2000:          # brought to the tone of what it meets
                    q = np.linspace(2, 98, 49); la, lb = a[both].mean(-1), (acc[both] / wt[both][:, None]).mean(-1)
                    g = np.polyfit(np.percentile(la, q), np.percentile(lb, q), 1); g[0] = np.clip(g[0], .7, 1.4)
                    a = np.clip(a * g[0] + np.clip(g[1], -400, 400), 60, None)
                acc += a * w[..., None]; wt += w; print(r, t, flush=True)
        out = np.where(wt[..., None] > 0, acc / np.maximum(wt, 1e-9)[..., None], 0)
        np.save(WORK / f'far{r}.npy', np.clip(out, 0, 20000).astype('u2')); print('ring', r, 'empty', (wt == 0).mean())

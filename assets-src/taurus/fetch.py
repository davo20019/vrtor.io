"""The ground: crops of LROC's Apollo 17 terrain models and orthophotos, read in strips over HTTP (nothing is kept whole).
    python fetch.py DIR
"""
import math
import os
import sys
import numpy as np
import rasterio
from rasterio.windows import Window

out = sys.argv[1]
only = sys.argv[2:]
PDS = '/vsicurl/https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/'
DTM, EX = PDS + 'DATA/SDP/NAC_DTM/', PDS + 'EXTRAS/BROWSE/NAC_DTM/'
K = 1737400 * math.pi / 180
C20 = math.cos(math.radians(20))


def crop(url, file, west, east, south, north, step=1):
    if only and file not in only:
        return
    with rasterio.open(url) as d:
        t = d.transform
        c0, c1 = (int(((lo - 180) * K * C20 - t.c) / t.a) for lo in (west, east))
        r0, r1 = (int((la * K - t.f) / t.e) for la in (north, south))
        c0, r0, c1, r1 = max(c0, 0), max(r0, 0), min(c1, d.width), min(r1, d.height)
        rows = []
        for r in range(r0, r1, 256):
            h = min(256, r1 - r)
            h -= h % step
            if not h:
                continue
            a = d.read(1, window=Window(c0, r, c1 - c0, h))
            if step > 1:
                w = a.shape[1] - a.shape[1] % step
                a = a[:, :w].astype('f4')
                bad = a < -1e30
                a[bad] = np.nan
                a = a.reshape(h // step, step, w // step, step).mean((1, 3))
            rows.append(a)
        a = np.concatenate(rows)
        if a.dtype == np.float32:
            a = np.where(a < -1e30, np.nan, a)
        lon0, lat0 = 180 + (t.c + c0 * t.a) / K / C20, (t.f + r0 * t.e) / K
        np.savez(f'{out}/{file}.npz', a=a, lon0=lon0, lat0=lat0, dlon=t.a * step / K / C20, dlat=t.e * step / K)
        print(file, a.shape, a.dtype, np.nanmin(a), np.nanmax(a), 'nan', np.isnan(a).mean() if a.dtype == np.float32 else (a == 0).mean(), os.path.getsize(f'{out}/{file}.npz') // 1000000, 'MB', flush=True)


# The valley at 2 m; the hills round it at 10 m.
crop(DTM + 'APOLLO17_2M/NAC_DTM_APOLLO17_2M.TIF', 'dtm2', 30.55, 30.90, 20.12, 20.36)
crop(DTM + 'APOLLO17/NAC_DTM_APOLLO17.TIF', 'dtm10', 29.91, 31.66, 19.39, 21.30, 2)
# Brightness: 5 m over all of it, 60 cm round each stop.
crop(EX + 'APOLLO17/NAC_DTM_APOLLO17_MOSAIC_5M.TIF', 'ortho10', 29.91, 31.66, 19.39, 21.30, 2)
S = {'lm': (30.76833, 20.1915), 'shorty': (30.62427, 20.2153), 'st6': (30.8000, 20.2899)}
for name, (lo, la) in S.items():
    w, n = 900 / K / C20, 900 / K
    # Only one picture with the Sun in the east, as it was in 1972, covers a stop (Shorty).
    src = 'APOLLO17_6/NAC_DTM_APOLLO17_6_M159746082_60CM.PYR.TIF' if name == 'shorty' else 'APOLLO17_2M/NAC_DTM_APOLLO17_2M_MOSAIC_60CM.PYR.TIF'
    crop(EX + src, f'{name}-ortho', lo - w, lo + w, la - n, la + n)


def coarse(url, file, west, east, south, north, per):
    """A plain latitude and longitude grid, per pixels a degree, whose top left is at (lon0, lat0) below."""
    if only and file not in only:
        return
    with rasterio.open(url) as d:
        lon0, lat0 = GRID[file]
        c0, c1, r0, r1 = int((west - lon0) * per), int((east - lon0) * per), int((lat0 - north) * per), int((lat0 - south) * per)
        a = d.read(1, window=Window(c0, r0, c1 - c0, r1 - r0)).astype('f4')
        np.savez(f'{out}/{file}.npz', a=a, lon0=lon0 + c0 / per, lat0=lat0 - r0 / per, dlon=1 / per, dlat=-1 / per)
        print(file, d.shape, a.shape, a.min(), a.max(), flush=True)


# The hills to the horizon (SLDEM2015: LOLA and Kaguya, km above 1737.4 km) and how dark or light the ground is (LROC's wide
# camera, Hapke-normalised at 643 nm).
GRID = {'sldem': (0, 60), 'wac': (0, 70)}
SLDEM = """<VRTDataset rasterXSize="30720" rasterYSize="15360"><VRTRasterBand dataType="Float32" band="1" subClass="VRTRawRasterBand">
<SourceFilename relativetoVRT="0">/vsicurl/https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/sldem2015/tiles/float_img/sldem2015_256_0n_60n_000_120_float.img</SourceFilename>
<ImageOffset>0</ImageOffset><PixelOffset>4</PixelOffset><LineOffset>122880</LineOffset><ByteOrder>LSB</ByteOrder></VRTRasterBand></VRTDataset>"""
os.environ['GDAL_VRT_RAWRASTERBAND_ALLOWED_SOURCE'] = 'ALL'
coarse(SLDEM, 'sldem', 28.3, 33.3, 17.9, 22.6, 256)
coarse(PDS + 'DATA/MDR/WAC_HAPKE/WAC_HAPKE_643NM_E350N0450.IMG', 'wac', 28.3, 33.3, 17.9, 22.6, 76)

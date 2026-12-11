"""The brightest stars, from the Yale Bright Star Catalogue, 5th edition (Hoffleit & Warren 1991, public domain:
http://tdc-www.harvard.edu/catalogs/bsc5.html), for the night over Giza.
    uv run --with numpy assets-src/giza/stars.py
Writes apps/giza/public/site/stars.bin: int16 direction x 3 (equatorial J2000, z to the pole, 32000 = 1), int16
magnitude x 1000, int16 B-V x 1000, for each star to magnitude 4.8.
"""
import gzip, math
from pathlib import Path
import numpy as np
here = Path(__file__).resolve().parent
out = []
for l in gzip.open(here / '.cache/plateau/bsc5.dat.gz', 'rt', encoding='latin-1'):
    try:
        ra = (int(l[75:77]) + int(l[77:79]) / 60 + float(l[79:83]) / 3600) * math.pi / 12
        de = (int(l[84:86]) + int(l[86:88]) / 60 + int(l[88:90]) / 3600) * math.pi / 180 * (-1 if l[83] == '-' else 1)
        mag = float(l[102:107]); bv = float(l[109:114].strip() or .5)
    except ValueError: continue
    if mag > 4.8: continue
    out.append((32000 * math.cos(de) * math.cos(ra), 32000 * math.cos(de) * math.sin(ra), 32000 * math.sin(de), mag * 1000, bv * 1000))
a = np.round(np.array(out)).astype('<i2')
p = here.parents[1] / 'apps/giza/public/site/stars.bin'
p.write_bytes(a.tobytes()); print(len(a), 'stars', p.stat().st_size, 'bytes')

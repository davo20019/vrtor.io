"""Heights for Mercury, Ceres, Pluto and Charon, read out of USGS Astrogeology's very large GeoTIFFs a few rows at a
time (HTTP ranges), so a 600 MB file costs a tenth of that: python3 -I fetch_dem.py <outdir> [world ...]
Writes <world>-dem.npy (metres, about 4096 x 2048, longitudes as in the file)."""
import concurrent.futures as cf
import struct
import subprocess
import sys
import time
from pathlib import Path

import numpy as np

BASE = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/'
FILES = {
  'mercury': 'Mercury_Messenger_USGS_DEM_Global_665m_v2.tif',
  'ceres': 'Ceres_Dawn_FC_HAMO_DTM_DLR_Global_60ppd_Oct2016.tif',
  'pluto': 'Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif',
  'charon': 'Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif',
}


def get(url, a, n):
  for k in range(4):
    r = subprocess.run(['curl', '-sf', '-m', '60', '-r', f'{a}-{a + n - 1}', url], capture_output=True)
    if r.returncode == 0 and len(r.stdout) == n:
      return r.stdout
    time.sleep(1 + k)
  raise RuntimeError(f'{url} {a}+{n}: {r.returncode}')


def tags(url):
  h = get(url, 0, 8)
  e = '<' if h[:2] == b'II' else '>'
  assert struct.unpack(e + 'H', h[2:4])[0] == 42, 'not a plain TIFF'
  off = struct.unpack(e + 'I', h[4:])[0]
  n = struct.unpack(e + 'H', get(url, off, 2))[0]
  d = get(url, off + 2, n * 12)
  size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8, 11: 4, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8}
  fmt = {3: 'H', 4: 'I', 11: 'f', 12: 'd', 8: 'h', 9: 'i'}
  out = {}
  for i in range(n):
    tag, typ, count, val = struct.unpack(e + 'HHI4s', d[i * 12:i * 12 + 12])
    total = size[typ] * count
    raw = val[:total] if total <= 4 else get(url, struct.unpack(e + 'I', val)[0], total)
    out[tag] = raw.rstrip(b'\0').decode('latin1') if typ == 2 else struct.unpack(e + fmt.get(typ, 'B') * (count if typ in fmt else total), raw)
  return e, out


def main(outdir, names):
  for name in names or FILES:
    url = BASE + FILES[name]
    e, t = tags(url)
    w, h, bits, comp = t[256][0], t[257][0], t[258][0], t.get(259, (1,))[0]
    print(name, w, h, 'bits', bits, 'compression', comp, 'rows per strip', t.get(278), 'tile', t.get(322), 'format', t.get(339), 'nodata', t.get(42113), 'scale', t.get(33550), 'tie', t.get(33922), flush=True)
    assert comp == 1 and 278 in t, 'only plain strips'
    rps, offs = t[278][0], t[273]
    kind = {(16, 2): 'i2', (16, 1): 'u2', (32, 3): 'f4'}[(bits, t.get(339, (1,))[0])]
    step = max(1, w // 4096)
    rows = list(range(step // 2, h, step))
    bpr = w * bits // 8
    def row(y):
      raw = np.frombuffer(get(url, offs[y // rps] + (y % rps) * bpr, bpr), np.dtype(kind).newbyteorder(e)).astype(np.float32)
      return raw[:w // step * step].reshape(-1, step).mean(1) if step > 1 and raw.min() > -30000 else raw[step // 2::step][:w // step]
    with cf.ThreadPoolExecutor(16) as ex:
      a = np.stack(list(ex.map(row, rows)))
    np.save(Path(outdir) / f'{name}-dem.npy', a)
    print('  ', a.shape, float(a.min()), float(a.max()), flush=True)


main(sys.argv[1], sys.argv[2:])

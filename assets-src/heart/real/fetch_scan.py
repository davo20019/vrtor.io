"""One real heart's scan: donor LADAF-2021-17 (a man of 63), imaged whole at 19.85 um by HiP-CT at the
ESRF (Human Organ Atlas, doi:10.15151/ESRF-DC-1634390196, CC BY 4.0), read from the atlas's public bucket at one of its
reduced resolutions (s4: 317.6 um) and kept as 8-bit.

real/fetch_scan.py s4   ->   raw/hipct_s4.npy (uint8, z y x), raw/hipct_s4.json (grey window, voxel mm)
"""
import json, struct, sys, urllib.request, concurrent.futures as cf
import numpy as np
from numcodecs import Blosc
B = 'https://storage.googleapis.com/ucl-hip-ct-35a68e99feaae8932b1d44da0358940b/LADAF-2021-17/heart/19.85um_complete-organ_bm18'
LO, HI = 13000, 27000     # grey window kept; segment.py undoes it
# (agar 16,500, fat 16,800, muscle 19,500, artery walls 22,000 and up)

def get(u, tries=4):
    for k in range(tries):
        try: return urllib.request.urlopen(u, timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404): return None      # an empty block isn't stored
            if k == tries - 1: raise
        except Exception:
            if k == tries - 1: raise

def main(s):
    a = json.loads(get(f'{B}/{s}/attributes.json')); dim, bs = a['dimensions'], a['blockSize']
    vol = np.zeros(dim[::-1], 'u1'); blosc = Blosc()
    def one(c):
        b = get(f'{B}/{s}/{c[0]}/{c[1]}/{c[2]}')
        if b is None: return 0, None
        n = struct.unpack('>H', b[2:4])[0]; d = struct.unpack(f'>{n}I', b[4:4 + 4 * n])
        x = np.frombuffer(blosc.decode(b[4 + 4 * n:]), '>u2').reshape(d[::-1]).astype('f4')
        h = np.histogram(x[::4, ::4, ::4], 65536 // 64, (0, 65536))[0]
        o = [c[k] * bs[k] for k in (2, 1, 0)]
        t = vol[o[0]:o[0] + d[2], o[1]:o[1] + d[1], o[2]:o[2] + d[0]]      # a block at the edge is stored padded
        t[:] = np.clip((x[:t.shape[0], :t.shape[1], :t.shape[2]] - LO) / (HI - LO) * 255, 0, 255)
        return len(b), h
    cs = [(i, j, k) for i in range(-(-dim[0] // bs[0])) for j in range(-(-dim[1] // bs[1])) for k in range(-(-dim[2] // bs[2]))]
    tot, H = 0, 0
    with cf.ThreadPoolExecutor(16) as ex:
        for n, h in ex.map(one, cs):
            tot += n
            if h is not None: H = H + h
    np.save(f'raw/hipct_{s}.npy', vol)
    cum = np.cumsum(H) / H.sum()
    q = {p: int(np.searchsorted(cum, p) * 64) for p in (0.001, 0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99, 0.999)}
    json.dump({'voxel_mm': 0.01985 * 2 ** int(s[1:]), 'window': [LO, HI]}, open(f'raw/hipct_{s}.json', 'w'))
    print(s, vol.shape, f'{tot / 1e6:.0f} MB fetched', 'grey quantiles', q)
main(sys.argv[1])

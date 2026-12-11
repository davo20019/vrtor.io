"""Streams DESI DR1's clustering catalogues (CC BY 4.0) and keeps RA, Dec and redshift; nothing else touches the disk.

  python3 -I fetch_desi.py OUT_DIR

About 1.1 GB over the wire from DESI's public bucket; OUT_DIR ends up with one .npy (N x 3 float32) per file.
"""
import concurrent.futures as cf
import sys
import urllib.request

import numpy as np

BASE = 'https://desidata.s3.amazonaws.com/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.5/'
FILES = [f'{t}_{cap}_clustering.dat.fits' for t in ('BGS_ANY', 'LRG', 'ELG_LOPnotqso', 'QSO') for cap in ('NGC', 'SGC')]
WIDTH = {'A': 1, 'B': 1, 'L': 1, 'I': 2, 'J': 4, 'K': 8, 'E': 4, 'D': 8}


def get(url, a, b):
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={'Range': f'bytes={a}-{b}'})
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
            if len(data) == b - a + 1:
                return data
        except Exception as e:
            print('retry', attempt, e, flush=True)
    raise RuntimeError(url)


def header(url):
    raw = get(url, 0, 23039)
    cards = [raw[i:i + 80].decode('ascii', 'replace') for i in range(0, len(raw), 80)]
    ends = [i for i, c in enumerate(cards) if c.startswith('END ')]
    h, start = {}, (ends[0] // 36 + 1) * 36
    end = next(e for e in ends if e > start)
    for c in cards[start:end]:
        if c[8:10] == '= ':
            h[c[:8].strip()] = c[10:].split('/')[0].strip().strip("'").strip()
    return h, (end // 36 + 1) * 36 * 80


def main(out):
    for f in FILES:
        url = BASE + f
        h, data0 = header(url)
        row, n = int(h['NAXIS1']), int(h['NAXIS2'])
        at, o = {}, 0
        for i in range(1, int(h['TFIELDS']) + 1):
            form = h[f'TFORM{i}']
            count = int(form[:-1] or 1)
            at[h[f'TTYPE{i}']] = (o, form[-1])
            o += count * WIDTH[form[-1]]
        assert o == row, (f, o, row)
        dt = np.dtype({'names': ['RA', 'DEC', 'Z'], 'formats': ['>f8'] * 3, 'offsets': [at[k][0] for k in ('RA', 'DEC', 'Z')], 'itemsize': row})
        step = 8_000_000 // row
        res = np.empty((n, 3), np.float32)

        def part(i):
            j = min(n, i + step)
            a = np.frombuffer(get(url, data0 + i * row, data0 + j * row - 1), dt)
            for k, c in enumerate(('RA', 'DEC', 'Z')):
                res[i:j, k] = a[c]

        with cf.ThreadPoolExecutor(6) as ex:
            list(ex.map(part, range(0, n, step)))
        name = f.split('_clustering')[0]
        np.save(f'{out}/{name}.npy', res)
        print(name, n, 'z', np.percentile(res[:, 2], [0, 1, 50, 99, 100]).round(3), flush=True)


main(sys.argv[1])

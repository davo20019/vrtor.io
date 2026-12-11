"""Reads the H01 release (CC BY 4.0) over plain HTTPS: meshes, skeletons, image and segmentation blocks.

Neuroglancer "precomputed" format, sharded. Nothing here needs a Google account.
Format: https://github.com/google/neuroglancer/blob/master/src/datasource/precomputed
"""
import gzip, io, json, os, struct, threading, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, mmh3, DracoPy

ROOT = 'https://storage.googleapis.com/h01-release/data/'
CACHE = os.environ.get('H01_CACHE', '/private/tmp/claude-501/s/211242332978/scratchpad/raw/brain/cache')
os.makedirs(CACHE, exist_ok=True)

def get(path, start=None, size=None, tries=5):
    if size == 0: return b''
    req = urllib.request.Request(ROOT + path, headers={'Accept-Encoding': 'identity'})
    if start is not None: req.add_header('Range', f'bytes={start}-{start + size - 1}')
    for k in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=25) as r: b = r.read()
            return b
        except urllib.error.HTTPError as e:
            if e.code in (404, 416): return None
            if k == tries - 1: raise
        except Exception:
            if k == tries - 1: raise
        time.sleep(1 + 2 * k)

def info(path):
    b = get(path + '/info')
    if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
    return json.loads(b)

class Shards:
    def __init__(self, path, spec):
        self.path, self.s = path, spec
        self.index, self.mini, self.lock, self.locks = {}, {}, threading.Lock(), {}
    def locate(self, key):
        s = self.s
        k = key >> s['preshift_bits']
        if s['hash'] != 'identity':
            k = mmh3.hash128(struct.pack('<Q', k), 0, False, signed=False) & ((1 << 64) - 1)
        mini = k & ((1 << s['minishard_bits']) - 1)
        shard = (k >> s['minishard_bits']) & ((1 << s['shard_bits']) - 1)
        width = max(1, -(-s['shard_bits'] // 4))
        return f"{self.path}/{shard:0{width}x}.shard", mini
    def entry(self, key):
        """(file, start, size) of a key's data, or None."""
        f, mini = self.locate(key)
        n = 1 << self.s['minishard_bits']
        with self.lock: lf, lm = self.locks.setdefault(f, threading.Lock()), self.locks.setdefault((f, mini), threading.Lock())
        with lf:
            if f not in self.index:
                b = get(f, 0, n * 16)
                self.index[f] = None if b is None else np.frombuffer(b, '<u8').reshape(-1, 2)
        with lm:
          if (f, mini) not in self.mini:
            ix = self.index[f]
            if ix is None: return None
            a, z = int(ix[mini, 0]), int(ix[mini, 1])
            if a == z: self.mini[f, mini] = None
            else:
                b = get(f, n * 16 + a, z - a)
                if self.s.get('minishard_index_encoding') == 'gzip': b = gzip.decompress(b)
                t = np.frombuffer(b, '<u8').reshape(3, -1)
                ids = np.cumsum(t[0]); sizes = t[2]
                starts = np.cumsum(t[1]) + np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype('u8')
                self.mini[f, mini] = {int(i): (int(st) + n * 16, int(sz)) for i, st, sz in zip(ids, starts, sizes)}
        m = self.mini[f, mini]
        if not m or key not in m: return None
        return (f, *m[key])
    def data(self, key):
        e = self.entry(key)
        if e is None: return None
        b = get(*e)
        return gzip.decompress(b) if self.s.get('data_encoding') == 'gzip' else b

class Meshes:
    """vol = e.g. '20210601/c3'. Vertices come out in micrometres, in the dataset's frame (x, y, z)."""
    def __init__(self, vol):
        self.path = vol + '/mesh'
        self.info = info(self.path)
        self.sh = Shards(self.path, self.info['sharding'])
        self.scale = np.array(self.info['transform']).reshape(3, 4)[[0, 1, 2], [0, 1, 2]] / 1000
    def manifest(self, seg):
        e = self.sh.entry(seg)
        if e is None: return None
        f, start, size = e
        b = get(f, start, size)
        if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
        o = 0
        def rd(t, n):
            nonlocal o
            a = np.frombuffer(b, t, n, o); o += a.nbytes; return a
        m = {'chunk': rd('<f4', 3), 'origin': rd('<f4', 3)}
        n = int(rd('<u4', 1)[0]); m['scales'] = rd('<f4', n); m['voff'] = rd('<f4', n * 3).reshape(n, 3)
        counts = rd('<u4', n); m['lods'] = []
        for c in counts:
            pos = rd('<u4', int(c) * 3).reshape(3, -1).T; sz = rd('<u4', int(c)); m['lods'].append((pos, sz))
        total = sum(int(sz.sum()) for _, sz in m['lods'])
        m['file'], m['base'] = f, start - total
        o2 = m['base']; m['starts'] = []
        for pos, sz in m['lods']:
            m['starts'].append(o2 + np.concatenate([[0], np.cumsum(sz.astype('i8'))[:-1]]) if len(sz) else np.array([])); o2 += int(sz.sum())
        return m
    def get(self, seg, lod, box=None, man=None):
        """(vertices um, faces) at a level (0 is finest); box = (lo, hi) in um keeps only the pieces that touch it."""
        tag = f"{self.path.replace('/', '_')}_{seg}_{lod}" + ('' if box is None else '_' + '_'.join(f'{v:.0f}' for v in np.ravel(box)))
        fn = f'{CACHE}/{tag}.npz'
        if os.path.exists(fn):
            z = np.load(fn); return z['v'].astype('f4'), z['f']
        m = man or self.manifest(seg)
        if m is None: return None
        lod = min(lod, len(m['lods']) - 1)
        pos, sz = m['lods'][lod]; st = m['starts'][lod]
        span = m['chunk'] * 2 ** lod
        org = m['origin'] + m['voff'][lod]
        keep = sz > 0
        if box is not None:
            lo = (org + pos * span) * self.scale; hi = lo + span * self.scale
            keep &= np.all(hi > box[0], 1) & np.all(lo < box[1], 1)
        idx = np.nonzero(keep)[0]
        # Neighbouring pieces are read together.
        runs = []
        for i in idx:
            if runs and st[i] - (st[runs[-1][-1]] + sz[runs[-1][-1]]) < 65536 and st[i] + sz[i] - st[runs[-1][0]] < 8e6: runs[-1].append(i)
            else: runs.append([i])
        def run(r):
            a = int(st[r[0]]); b = get(m['file'], a, int(st[r[-1]] + sz[r[-1]]) - a)
            out = []
            for i in r:
                d = DracoPy.decode(b[int(st[i]) - a:int(st[i]) - a + int(sz[i])])
                q = np.asarray(d.points, 'f8').reshape(-1, 3) / ((1 << self.info['vertex_quantization_bits']) - 1)
                out.append(((org + span * (pos[i] + q)) * self.scale, np.asarray(d.faces).reshape(-1, 3)))
            return out
        with ThreadPoolExecutor(8) as ex: parts = [p for r in ex.map(run, runs) for p in r]
        if not parts: return np.zeros((0, 3), 'f4'), np.zeros((0, 3), 'i4')
        n = np.cumsum([0] + [len(p[0]) for p in parts])
        v = np.concatenate([p[0] for p in parts]).astype('f4'); fa = np.concatenate([p[1] + k for p, k in zip(parts, n)]).astype('i4')
        # Weld the pieces' shared edges.
        q = np.round(v / 0.002).astype('i8')
        _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
        v = v[first]; fa = inv.reshape(-1)[fa]
        fa = fa[(fa[:, 0] != fa[:, 1]) & (fa[:, 1] != fa[:, 2]) & (fa[:, 0] != fa[:, 2])].astype('i4')
        np.savez(fn, v=v, f=fa)
        return v, fa

class Skeletons:
    def __init__(self, vol):
        self.path = vol + '/skeletons'; self.info = info(self.path); self.sh = Shards(self.path, self.info['sharding'])
    def get(self, seg):
        b = self.sh.data(seg)
        if b is None: return None
        nv, ne = struct.unpack('<II', b[:8]); o = 8
        v = np.frombuffer(b, '<f4', nv * 3, o).reshape(-1, 3); o += nv * 12
        e = np.frombuffer(b, '<u4', ne * 2, o).reshape(-1, 2); o += ne * 8
        out = {'v': v / 1000, 'e': e}
        for a in self.info['vertex_attributes']:
            t = np.dtype(a['data_type']).newbyteorder('<'); n = nv * a['num_components']
            out[a['id']] = np.frombuffer(b, t, n, o); o += n * t.itemsize
        return out

class Volume:
    """vol = e.g. '20210601/4nm_raw'. block(scale, lo, hi) -> array [x, y, z], bounds in that scale's voxels."""
    def __init__(self, vol):
        self.path = vol; self.info = info(vol); self.sh = {}
    def scales(self): return [(i, s['resolution'], s['size'], s['encoding']) for i, s in enumerate(self.info['scales'])]
    def morton(self, g, grid):
        bits = [int(np.ceil(np.log2(n))) if n > 1 else 0 for n in grid]
        out = j = 0
        for i in range(max(bits)):
            for d in range(3):
                if i < bits[d]: out |= ((int(g[d]) >> i) & 1) << j; j += 1
        return out
    def block(self, scale, lo, hi, workers=16):
        s = self.info['scales'][scale]; cs = np.array(s['chunk_sizes'][0]); size = np.array(s['size'])
        off = np.array(s.get('voxel_offset', [0, 0, 0]))
        lo, hi = np.array(lo) - off, np.array(hi) - off
        grid = -(-size // cs); dt = np.dtype(self.info['data_type'])
        out = np.zeros(hi - lo, dt)
        sh = self.sh.setdefault(scale, Shards(f"{self.path}/{s['key']}", s['sharding']))
        cells = [(x, y, z) for x in range(max(0, lo[0] // cs[0]), min(grid[0], -(-hi[0] // cs[0]))) for y in range(max(0, lo[1] // cs[1]), min(grid[1], -(-hi[1] // cs[1]))) for z in range(max(0, lo[2] // cs[2]), min(grid[2], -(-hi[2] // cs[2])))]
        def one(g):
            b = sh.data(self.morton(g, grid))
            if b is None: return
            a = np.array(g) * cs; n = np.minimum(cs, size - a)
            if s['encoding'] == 'jpeg':
                from PIL import Image
                im = np.asarray(Image.open(io.BytesIO(b)))
                c = im.reshape(-1)[:n.prod()].reshape(n[2], n[1], n[0]).transpose(2, 1, 0)
            elif s['encoding'] == 'raw': c = np.frombuffer(b, dt).reshape(n[2], n[1], n[0]).transpose(2, 1, 0)
            else:
                import compressed_segmentation as cseg
                c = cseg.decompress(b, tuple(int(k) for k in n), dtype=dt, block_size=tuple(s['compressed_segmentation_block_size']), order='F').reshape(n, order='F')
            p = np.maximum(a, lo); q = np.minimum(a + n, hi)
            out[tuple(slice(u - l, v - l) for u, v, l in zip(p, q, lo))] = c[tuple(slice(u - l, v - l) for u, v, l in zip(p, q, a))]
        # Warm the indexes one at a time, then read together.
        for g in cells: sh.entry(self.morton(g, grid)) if len(cells) < 4 else None
        with ThreadPoolExecutor(workers) as ex: list(ex.map(one, cells))
        return out

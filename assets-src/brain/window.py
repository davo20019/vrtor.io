"""The microscope's pictures for the middle of the place people visit, turned to its frame, with our cells tinted in their own colours.
-> apps/brain/public/slices/{000.avif..., slices.json}"""
import json, os, sys, time, numpy as np
from PIL import Image
from scipy import ndimage as nd
import h01, frame
W = os.environ.get('WORK', '/private/tmp/claude-501/s/211242332978/scratchpad/brain/work')
PUB = os.path.join(os.path.dirname(__file__), '../../apps/brain/public'); OUT = PUB + '/slices'; os.makedirs(OUT, exist_ok=True)
C = np.array([-66.0, -12.0]); SIZE = np.array([128.0, 96.0]); Z = np.arange(-68, 4.1, 1.3); PX = 0.08
LAYER = ['#e8a36a', '#f0c98c', '#f3c583', '#efa868', '#ea8d60', '#e0726a', '#c8688a', '#a878b8']
KIND = dict(spiny='#cf7f9a', interneuron='#5fc9ae', astrocyte='#8a96dd', microglia='#c9d27c', oligo='#86aebf')   # as in src/tissue.js
def planes(vol, scale, zs, name):
    """{z: 2D array [x, y]} and its corner, for the box round the window."""
    fn = f'{W}/win_{name}.npz'
    V = h01.Volume(vol); r = np.array(V.info['scales'][scale]['resolution']) / 1000; cs = V.info['scales'][scale]['chunk_sizes'][0]
    k = np.array([[C[0] + sx * SIZE[0] / 2, C[1] + sy * SIZE[1] / 2, 0] for sx in (-1, 1) for sy in (-1, 1)]); d = frame.to_data(k)[:, :2]
    lo = np.floor(d.min(0) / r[:2]).astype(int) - 3; hi = np.ceil(d.max(0) / r[:2]).astype(int) + 3
    iz = np.round((zs + frame.CENTRE[2]) / r[2]).astype(int)
    if not os.path.exists(fn):
        out = np.zeros((len(zs), *(hi - lo)), V.info['data_type']); print(name, out.shape, 'chunk', cs, flush=True)
        for c in np.unique(iz // cs[2]):
            m = np.nonzero(iz // cs[2] == c)[0]; a, b = iz[m].min(), iz[m].max() + 1; t = time.time()
            blk = V.block(scale, (*lo, a), (*hi, b), workers=32)
            for j in m: out[j] = blk[:, :, iz[j] - a]
            print(' layer', c, round(time.time() - t, 1), 's', flush=True)
        np.savez(fn, a=out)
    return np.load(fn)['a'], lo, r, iz * r[2] - frame.CENTRE[2]
em, lo, r, z = planes('20210601/4nm_raw', 4, Z, 'em')
cells = json.load(open(PUB + '/cells/cells.json')); look = {}
for c in cells: look.setdefault('p' if c['proof'] else 'c', {})[int(c['seg'])] = tuple(int((LAYER[c['layer']] if c['kind'] == 'pyramidal' else KIND[c['kind']])[i:i + 2], 16) for i in (1, 3, 5))
segs = [(planes('20210601/proofread_104', 4, Z, 'sp'), look['p']), (planes('20210601/c3', 4, Z, 'sc'), look['c'])]
w, h = int(SIZE[0] / PX), int(SIZE[1] / PX); X, Y = np.meshgrid(C[0] - SIZE[0] / 2 + (np.arange(w) + .5) * PX, C[1] + SIZE[1] / 2 - (np.arange(h) + .5) * PX); D = frame.to_data(np.stack([X, Y, 0 * X], -1))[..., :2]
at = lambda lo, r: [D[..., 0] / r[0] - lo[0], D[..., 1] / r[1] - lo[1]]
zs = []; tot = 0; sm = [nd.gaussian_filter(e[::6, ::6].astype('f4'), 2).ravel() for e in em]; sm = [(s - s.mean()) / s.std() for s in sm]
for i in range(len(Z)):
    if (em[i] > 250).mean() > .05 or (em[i] < 4).mean() > .05: print('skip', i); continue
    g = nd.map_coordinates(nd.gaussian_filter(em[i].astype('f4'), .6), at(lo, r), order=1); l, u = np.percentile(g, [1, 99]); g = np.clip((g - l) / (u - l), 0, 1) * 235 + 8
    rgb = np.repeat(g[..., None], 3, 2)
    for (s, slo, sr, _), tab in segs:
        s = nd.map_coordinates(s[i], at(slo, sr), order=0) if s.dtype != np.uint64 else s[i][tuple(np.clip(np.round(q).astype(int), 0, n - 1) for q, n in zip(at(slo, sr), s[i].shape))]
        for seg, col in tab.items():
            m = s == seg
            if not m.any(): continue
            a = nd.gaussian_filter(m.astype('f4'), 1.0)[..., None]; rgb = rgb * (1 - a) + a * (np.array(col) * (rgb / 255 * .75 + .18) * 1.05)
    Image.fromarray(np.clip(rgb, 0, 255).astype('u1')).save(f'{OUT}/{len(zs):03d}.avif', quality=33); tot += os.path.getsize(f'{OUT}/{len(zs):03d}.avif'); zs.append(round(float(z[i]), 3))
json.dump(dict(x=C[0], y=C[1], w=SIZE[0], h=SIZE[1], zs=zs, px=[w, h]), open(OUT + '/slices.json', 'w')); print(len(zs), 'pictures', tot / 1e6, 'MB')

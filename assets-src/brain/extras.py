"""Every cell body, the synapses onto the cells, the layers, and one microscope picture of the whole sample.
-> apps/brain/public/cells/{bodies.bin, synapses.bin, sample.json, sample.avif}"""
import csv, gzip, json, os, struct, numpy as np
from PIL import Image
from scipy import ndimage as nd
import h01, frame
W = os.environ.get('WORK', '/private/tmp/claude-501/s/211242332978/scratchpad/brain/work'); RAW = os.environ.get('RAW', '/private/tmp/claude-501/s/211242332978/scratchpad/raw/brain')
OUT = os.path.join(os.path.dirname(__file__), '../../apps/brain/public/cells')
def put(name, b): b = gzip.compress(b, 9, mtime=0); open(f'{OUT}/{name}', 'wb').write(b); print(name, len(b) / 1e6, 'MB')
rows = [r for r in csv.DictReader(open(RAW + '/somas.csv')) if float(r['x']) > 40000 and float(r['y']) > 20000]   # a few have no place
um = np.array([[float(r['x']) * .008, float(r['y']) * .008, float(r['z']) * .033] for r in rows]); p = frame.to_place(um)
K = {'PYRAMIDAL': 0, 'SPINY_ATYPICAL': 0, 'SPINY_STELLATE': 0, 'UNCLASSIFIED_NEURON': 0, 'INTERNEURON': 1, 'ASTROCYTE': 2, 'MG_OPC': 3, 'OLIGO': 4, 'BLOOD_VESSEL_CELL': 5, 'C_SHAPED': 3, 'UNKNOWN': 6}
k = np.array([K[r['celltype']] for r in rows])
put('bodies.bin', struct.pack('<I', len(p)) + np.round(p * 8).astype('<i2').tobytes() + k.astype('u1').tobytes())
# synapses onto each proofread cell
cells = json.load(open(OUT + '/cells.json')); ids = {int(c['seg']): c['id'] for c in cells if c['proof']}
A = []
for r in csv.DictReader(open(RAW + '/syn.csv')):
    if r['prepost'] == 'post' and int(r['104']) in ids: A.append((ids[int(r['104'])], float(r['x']) * .008, float(r['y']) * .008, float(r['z']) * .033))
A = np.array(A); A = A[np.argsort(A[:, 0], kind='stable')]; q = np.round(frame.to_place(A[:, 1:]) * 8).astype('<i2'); n = np.bincount(A[:, 0].astype(int), minlength=256).astype('<u4')
put('synapses.bin', n.tobytes() + q.tobytes()); print(len(A), 'synapses')
# layers: the middle of each, and the line it meets its neighbours on
LAY = {f'Layer {i}': i for i in range(1, 7)}; LAY['White matter'] = 7; lay = np.array([LAY.get(r['layer'], 0) for r in rows])
# the layer anywhere: a coarse grid of the commonest layer among the nearest cells
from scipy.spatial import cKDTree
step = 60; lo = p[:, :2].min(0); hi = p[:, :2].max(0); gx = np.arange(lo[0], hi[0] + step, step); gy = np.arange(lo[1], hi[1] + step, step); m = lay > 0; t = cKDTree(p[m, :2]); G = np.stack(np.meshgrid(gx, gy), -1); d, j = t.query(G.reshape(-1, 2), k=15); near = lay[m][j]
grid = np.array([np.bincount(a, minlength=8).argmax() if dd[3] < 150 else 0 for a, dd in zip(near, d)])
mids = {int(i): np.median(p[lay == i], 0).round(0).tolist() for i in range(1, 8)}
# the picture: one section, 2 um a pixel, straightened and turned as the place is
V = h01.Volume('20210601/4nm_raw'); s = 8; res = np.array(V.info['scales'][s]['resolution']) / 1000; size = V.info['scales'][s]['size']; z = 80
fn = W + '/sample_em.npy'
if not os.path.exists(fn): np.save(fn, V.block(s, (0, 0, z), (size[0], size[1], z + 1))[:, :, 0])
a = np.load(fn).astype('f4'); px = 2.0
x0, x1, y0, y1 = lo[0] - 60, hi[0] + 60, lo[1] - 60, hi[1] + 60; w, h = int((x1 - x0) / px), int((y1 - y0) / px)
X, Y = np.meshgrid(x0 + (np.arange(w) + .5) * px, y1 - (np.arange(h) + .5) * px); D = frame.to_data(np.stack([X, Y, np.zeros_like(X)], -1))
im = nd.map_coordinates(nd.gaussian_filter(a, .6), [D[..., 0] / res[0], D[..., 1] / res[1]], order=1, cval=255)
soft = nd.gaussian_filter(im, 14); tissue = np.clip((192 - soft) / 14, 0, 1); body = tissue > .9; l, u = np.percentile(im[body], [1, 99.7]); print('levels', l, u)
g = np.clip((im - l) / (u - l), 0, 1); edge = nd.gaussian_filter((tissue > .6).astype('f4'), 8)
Image.fromarray((g * np.clip(edge * 2 - 1, 0, 1) * 255).astype('u1')).save(OUT + '/sample.avif', quality=55); print('picture', w, h, os.path.getsize(OUT + '/sample.avif') / 1e6, 'MB')
json.dump(dict(step=step, x=float(lo[0]), y=float(lo[1]), w=len(gx), h=len(gy), grid=grid.tolist(), mids=mids, picture=dict(x0=x0, x1=x1, y0=y0, y1=y1, z=(z + .5) * res[2] - frame.CENTRE[2])), open(OUT + '/sample.json', 'w'), separators=(',', ':'))
print(mids, lo, hi, p[:, 2].min(), p[:, 2].max())

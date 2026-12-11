"""The scan as a solid, for the face of a cut: apps/hrt/public/models/real-volume.bin (gzip of x-fastest RG bytes) and
real.json (the model's placement, the solid's grid). R: inside (over 127) or outside the tissue; G: what it is, from
fat through muscle to collagen (the scan's own brightness). Run after paint.py."""
import gzip, json, numpy as np
from scipy import ndimage as nd
VOX, STEP = 0.3176, 0.42
D = np.load('work/real/vol.npz'); f = D['f'].astype('f4'); c = D['c'].astype('f4')
ii = [np.where((f > 0).any(tuple(a for a in range(3) if a != k)))[0] for k in range(3)]
lo = np.array([a[0] - 4 for a in ii]); hi = np.array([a[-1] + 5 for a in ii])
k = STEP / VOX; n = np.ceil((hi - lo) / k).astype(int); n += (-n) % 4
# colour carried out past the edge, so the gel's grey never shows on a rim
idx = nd.distance_transform_edt(nd.binary_erosion(f > 0) == 0, return_distances=False, return_indices=True); c = c[tuple(idx)]
zoom = lambda a, s: nd.affine_transform(nd.gaussian_filter(a, s), np.full(3, k), offset=lo, output_shape=tuple(n), order=1, mode='nearest')
F = np.clip(128 + 127 * zoom(f, 0.4), 0, 255); C = np.clip((zoom(c, 0.45) + 500) / 8000, 0, 1) * 255
F = (np.round(F / 12) * 12).clip(0, 255); C = np.round(C / 5) * 5
far = F < 20; F[far] = 0; C[nd.binary_erosion(F < 100, iterations=2)] = 0
o = np.stack([F, C], -1).astype('u1')
# planes apart: they pack far better than interleaved
b = gzip.compress(o[..., 0].tobytes() + o[..., 1].tobytes(), 9); open('../../apps/hrt/public/models/real-volume.bin', 'wb').write(b)
j = json.load(open('work/real/real.json')); j['volume'] = {'dims': n[::-1].tolist(), 'origin_mm': ((lo - 0) * VOX)[::-1].round(4).tolist(), 'step_mm': STEP, 'grey': [-500, 8000]}
json.dump(j, open('../../apps/hrt/public/models/real.json', 'w')); print(j['volume'], f'{len(b) / 1e6:.1f} MB')

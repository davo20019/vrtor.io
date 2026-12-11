"""The beat, as a coarse grid of displacements over the real heart: apps/hrt/public/models/real-beat.bin.

The donor's heart stopped squeezed, as hearts do, so the scan is (about) the end of a squeeze: the beat is how far each
point moves from there when the ventricles relax, and when the atria fill, taken from the beat calibrated on the CT
average (motion.py: chamber volumes, 65% and 58% ejected) at the matching place. Grid in the model's frame, metres.
"""
import gzip, json, numpy as np, pyvista as pv
from scipy.spatial import cKDTree
p = json.load(open('work/real/pose.json')); R, t, s = np.array(p['R']), np.array(p['t']), p['s']
j = json.load(open('work/real/real.json')); M, ctr = np.array(j['M']), np.array(j['centre_mm']); size = np.array(j['size_mm'])
m = pv.read('work/average.vtu'); X = np.asarray(m.points); D = np.load('work/motion.npz')
lab = D['label']; keep = lab > 0; vs, af = D['vsys'][keep], D['afill'][keep]; X = X[keep]
n = np.array([22, 26, 18]); half = size / 2000 * 1.12
ax = [np.linspace(-half[k], half[k], n[k]) for k in range(3)]
g = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
scan = (g * 1000 + ctr) @ M                                   # model -> scan mm (M is a rotation)
q = s * (scan * [1, -1, -1]) @ R.T + t                        # -> CT mm
def field(pos, d, sig=9.0):
    T = cKDTree(pos[::3]); dd, i = T.query(q, k=220); w = np.exp(-(dd ** 2 - dd[:, :1] ** 2) / (2 * sig ** 2))
    return (d[::3][i] * w[..., None]).sum(1) / w.sum(1, keepdims=True)
toModel = M @ np.diag([1, -1, -1]) @ R.T / s / 1000           # CT displacement -> model metres
ev, ea = field(X + vs, -vs) @ toModel.T, field(X, af) @ toModel.T
ev -= np.median(ev, 0) * 0.6
for nm, e in (('relax', ev), ('fill', ea)): print(nm, 'mm: median', np.median(np.linalg.norm(e, axis=1) * 1000).round(1), 'max', (np.linalg.norm(e, axis=1).max() * 1000).round(1))
G = np.stack([ev, ea]).reshape(2, *n, 3).transpose(0, 3, 2, 1, 4)   # z, y, x order
G = np.concatenate([G, np.zeros(G.shape[:-1] + (1,))], -1).astype('f2')
open('../../apps/hrt/public/models/real-beat.bin', 'wb').write(gzip.compress(G.tobytes(), 9))
J = json.load(open('../../apps/hrt/public/models/real.json')); J['beat'] = {'dims': n.tolist(), 'half': half.round(5).tolist()}
json.dump(J, open('../../apps/hrt/public/models/real.json', 'w'))

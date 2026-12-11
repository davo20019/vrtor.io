"""The tissue's surface (work/real/vol.npz) as one smooth triangle mesh, reduced: work/real/mesh.npz (v: mm, in the
model's frame; f). meshoptimizer (simplify.mjs) does the reducing. Run from assets-src/heart."""
import numpy as np, subprocess, sys
from skimage.measure import marching_cubes
VOX = 0.3176
f = np.load('work/real/vol.npz')['f'].astype('f4')
f = np.pad(f, 2, constant_values=-1)
v, t, _, _ = marching_cubes(f, 0); v -= 2
p = v[:, [2, 1, 0]] * VOX                          # x, y, z of the scan, mm: left, front, down
# a few Taubin steps take the voxels' stairs off without shrinking it
import scipy.sparse as sp
e = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); n = len(p)
A = sp.coo_matrix((np.ones(len(e) * 2, 'f4'), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1
W = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)).dot(A).astype('f4'); p = p.astype('f4')
for k in range(6):
    p = p + 0.5 * (W @ p - p); p = p - 0.53 * (W @ p - p)
p.astype('f4').tofile('work/real/raw_v.bin'); t.astype('u4').tofile('work/real/raw_f.bin')
print(len(p), 'vertices', len(t), 'triangles')

"""A whole real brain, from a 100 micrometre MRI of a donor's (Edlow et al. 2019, CC0; here its half-millimetre copy). -> work/brain.npz
Surface where the scan passes from the fluid to the tissue; sizes are the scan's, unscaled."""
import os, sys, numpy as np, nibabel as nib
from scipy import ndimage as nd
from skimage.measure import marching_cubes
import fast_simplification as fs
RAW = os.environ.get('RAW', '/private/tmp/claude-501/s/211242332978/scratchpad/raw/brain'); W = os.environ.get('WORK', '/private/tmp/claude-501/s/211242332978/scratchpad/brain/work')
a = np.asarray(nib.load(RAW + '/mri500.nii.gz').dataobj).astype('f4')
print(a.shape)
s = nd.gaussian_filter(a, 0.9)
T = 12.5
m = s > T
m = nd.binary_opening(m, iterations=2)                     # loose vessels and membranes go
lab, n = nd.label(m); sz = np.bincount(lab.ravel()); m = lab == sz[1:].argmax() + 1
keep = nd.binary_dilation(m, iterations=2)
# the hollows inside (ventricles) are filled: only the outside shows
solid = nd.binary_fill_holes(nd.binary_closing(m, iterations=1))
f = np.where(keep, s, 8.0); f = np.where(nd.binary_erosion(solid, iterations=2), np.maximum(f, 24), f)
f = np.pad(f, 3, constant_values=8)
v, fa, _, _ = marching_cubes(f, T)
v = (v - 3) * 0.5
lab = None
import trimesh
t = trimesh.Trimesh(v, fa, process=False)
cc = t.split(only_watertight=False); t = max(cc, key=lambda c: len(c.faces)); print('surface', len(t.faces))
trimesh.smoothing.filter_taubin(t, lamb=0.5, nu=0.53, iterations=8)
v, fa = fs.simplify(t.vertices.astype('f4'), t.faces.astype('i4'), target_count=220000)
print('kept', len(fa), v.min(0), v.max(0), 'mm')
np.savez(W + '/brain.npz', v=v, f=fa)
# How shut in each point is (the bottoms of the folds are dark): how much brain lies within a few millimetres of it.
from meshing import normals, volume
from pack import code, vertices, write
if volume(v.astype('f8'), fa) < 0: fa = fa[:, ::-1]
n = normals(v.astype('f8'), fa)
g = nd.gaussian_filter(np.pad(solid.astype('f4'), 12), 5.0); g2 = nd.gaussian_filter(np.pad(solid.astype('f4'), 12), 2.2)
at = lambda q: (q / .5 + 12).T
o = nd.map_coordinates(g, at(v + n * 1.6), order=1); o2 = nd.map_coordinates(g2, at(v + n * 0.9), order=1)
ao = -o * 1.1 - o2 * .45; a, b = np.percentile(ao, [4, 93]); ao = np.clip((ao - a) / (b - a), 0, 1)
# x right, y up, z forward, millimetres from the middle.
P = np.stack([-v[:, 0], -v[:, 2], v[:, 1]], 1); N = np.stack([-n[:, 0], -n[:, 2], n[:, 1]], 1); mid = (P.min(0) + P.max(0)) / 2; P = P - mid; print('size mm', P.max(0) - P.min(0))
lo = P.min(0); s = float((P.max(0) - lo).max())
F = fa if volume(P, fa) > 0 else fa[:, ::-1]
OUT = os.path.join(os.path.dirname(__file__), '../../apps/brain/public/brain'); os.makedirs(OUT, exist_ok=True)
ve, ie, nv, ni = code(vertices(P, N, ao * 3276, np.ones(len(P)), np.full(len(P), 8.0), np.zeros(len(P)), lo, s), F); pad = lambda b: b + b'\0' * (-len(b) % 4)
# The anterior part of the left middle temporal gyrus, where surgery took the sample from (which spot exactly isn't published).
m = (abs(P[:, 1] + 29) < 2.5) & (abs(P[:, 2] - 17) < 2.5) & (P[:, 0] < -30); k = np.nonzero(m)[0][P[m, 0].argmin()]; spot = P[k]; out = N[m].mean(0); out /= np.linalg.norm(out); print('spot', spot, out)
print('brain', write(OUT + '/brain.bin', dict(spot=spot.round(2).tolist(), out=out.round(3).tolist(), hi=P.max(0).tolist(), lo=lo.tolist(), s=s, nv=nv, ni=ni, v=[0, len(ve)], i=[len(pad(ve)), len(ie)]), [pad(ve), pad(ie)]) / 1e6, 'MB', nv, ni // 3)

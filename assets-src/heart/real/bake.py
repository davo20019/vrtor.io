"""What the real heart's surface looks like, from the scan under each vertex: work/real/baked.npz
(v mm in the model's frame, n, col linear RGB, ao, out: seen from outside, f).

Colours are a fresh heart's (the donor's was fixed in formalin and alcohol, which browns it). What lies where is
the scan's: how deep the fat is under each point (thin fat lets the muscle show through), how much collagen
there is (the great arteries' walls, the valves and cords are pale because they are collagen, and the scan shows it
as brighter than muscle), which vessels run just under the surface.
"""
import json, numpy as np
from scipy import ndimage as nd
VOX = 0.3176
D = np.load('work/real/vol.npz'); c = D['c'].astype('f4'); f = D['f'].astype('f4'); fat = D['fat']
V = np.fromfile('work/real/sim_v.bin', 'f4').reshape(-1, 3); F = np.fromfile('work/real/sim_f.bin', 'u4').reshape(-1, 3)
P = V[:, [2, 1, 0]] / VOX                                   # voxels, z y x
samp = lambda a, q, o=1: nd.map_coordinates(a, q.T, order=o, mode='nearest')
fs = nd.gaussian_filter(f, 1.0); g = np.stack([samp(d, P) for d in np.gradient(fs)], 1)
N = -g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
# marching cubes' winding against the outward normal
fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); nn = N[:, [2, 1, 0]]
if (fn * nn[F].sum(1)).sum() < 0: F = F[:, ::-1]; fn = -fn
tis = f > 0
# ---- light and outside: rays on the voxels
rng = np.random.default_rng(1); K = 64
k = np.arange(K) + 0.5; ph = np.pi * (1 + 5 ** 0.5) * k; th = np.arccos(1 - 2 * k / K)
dirs = np.stack([np.cos(th), np.sin(th) * np.sin(ph), np.sin(th) * np.cos(ph)], 1)
box = np.array(tis.shape); ao = np.zeros(len(P)); ws = np.zeros(len(P)); out = np.zeros(len(P), bool)
start = P + N * 1.6
for d in dirs:
    cosv = N @ d; idx = np.where(cosv > 0.05)[0]; alive = idx; hitd = np.full(len(P), 1e9)
    for step in np.r_[np.arange(0, 48, 1.0), np.arange(48, 560, 2.0)]:
        q = np.round(start[alive] + d * step).astype(int); inside = ((q >= 0) & (q < box)).all(1)
        gone = alive[~inside]; out[gone] = True
        alive = alive[inside]; q = q[inside]
        h = tis[q[:, 0], q[:, 1], q[:, 2]]; hitd[alive[h]] = step; alive = alive[~h]
        if not len(alive): break
    ao[idx] += cosv[idx] * np.clip(hitd[idx] / 45, 0, 1) ** 0.6; ws[idx] += cosv[idx]
ao /= np.maximum(ws, 1e-6)
# spread the light a little along the surface, and the outside by a ring so it has no holes
import scipy.sparse as sp
e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); n = len(V)
A = sp.coo_matrix((np.ones(len(e) * 2, 'f4'), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1
W = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
for _ in range(2): ao = 0.5 * ao + 0.5 * (W @ ao)
for _ in range(4): out = (W @ out.astype('f4')) > 0
# ---- tissue under each point: c at depths (mm) along the inward normal
cs = nd.gaussian_filter(c, 0.8); depth = np.array([0.35, 0.7, 1.1, 1.6, 2.2, 3.0, 4.0])
C = np.stack([samp(cs, P - N * d / VOX) for d in depth], 1); T = np.stack([samp(f, P - N * d / VOX) for d in depth], 1)
FT = np.stack([samp(fat.astype('f4'), P - N * d / VOX) for d in depth], 1)
w = np.gradient(depth); fatmm = (FT * w).sum(1)           # mm of fat under the point, down to 4 mm
coll = np.clip((np.median(C[:, 1:5], 1) - 3900) / 2200, 0, 1)
for _ in range(3): fatmm = 0.5 * fatmm + 0.5 * (W @ fatmm); coll = 0.5 * coll + 0.5 * (W @ coll)
np.savez('work/real/baked.npz', v=V, n=N[:, [2, 1, 0]], f=F, ao=ao, out=out, fatmm=fatmm, coll=coll, C=C, T=T)
print(len(V), 'out', out.mean(), 'C quantiles', np.quantile(C[:, 2], [.05, .25, .5, .75, .95]).round(), 'fat mm', np.quantile(fatmm, [.5, .8, .95]).round(2))

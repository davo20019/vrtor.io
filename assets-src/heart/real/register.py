"""Stands the scanned heart as a heart stands in the chest: the similarity that lays it on the CT average (19 living
adults, in patient axes). From eleven matching points (the middles of the chambers, vessels and valves, the apex); closest
points between the two outsides slide round the ventricles, which are nearly round, so they are not used. Out: work/real/pose.json (R, t, s: scan mm -> CT mm, the scan's axes turned to x left, y back, z up)."""
import json, numpy as np, pyvista as pv
from scipy.spatial import cKDTree
VOX = 0.3176
m = pv.read('work/average.vtu'); tag = np.asarray(m.cell_data['ID']); cen = np.asarray(m.cell_centers().points)
print('tags', {int(k): int((tag == k).sum()) for k in np.unique(tag)})
mid = lambda k: cen[np.isin(tag, k)].mean(0)
lv = cen[tag == 1]; mv = mid([7]); apex = lv[np.argmax(((lv - mv) ** 2).sum(1))]
ct = np.array([mid([1]), mid([2]), mid([3]), mid([4]), mid([5]), mid([6]), apex, mid([7]), mid([8]), mid([9]), mid([10])])
# the same places in the scan (z, y, x voxels), read off its slices: lv muscle, rv wall, la, ra, aortic root, pulmonary trunk, apex
sc = np.array([(330, 205, 190), (300, 130, 60), (230, 175, 235), (220, 70, 120), (180, 185, 130), (150, 250, 140), (478, 185, 108), (268, 185, 225), (278, 110, 115), (212, 172, 150), (200, 230, 110)], 'f8')
P = sc[:, [2, 1, 0]] * VOX * [1, -1, -1]
def fit(A, B, w=None):
    w = np.ones(len(A)) if w is None else w; w = w / w.sum(); a, b = w @ A, w @ B
    U, S, Vt = np.linalg.svd(((A - a) * w[:, None]).T @ (B - b)); D = np.diag([1, 1, np.linalg.det(Vt.T @ U.T)])
    R = Vt.T @ D @ U.T; s = (S * np.diag(D)).sum() / (w @ ((A - a) ** 2).sum(1)); return R, b - s * R @ a, s
R, t, s = fit(P, ct); print('landmarks: scale', s.round(3), 'rms', np.sqrt((((s * P @ R.T + t) - ct) ** 2).sum(1)).round(1))
X = s * P @ R.T + t; print('landmarks then', np.sqrt(((X - ct) ** 2).sum(1)).round(1))
print('apex direction (mean base to apex), CT', ((ct[6] - ct[:1].mean(0)) / np.linalg.norm(ct[6] - ct[0])).round(2), 'scan', ((X[6] - X[0]) / np.linalg.norm(X[6] - X[0])).round(2))
json.dump({'R': R.tolist(), 't': t.tolist(), 's': float(s)}, open('work/real/pose.json', 'w'))

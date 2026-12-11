"""Finds the octopuses in the garden's scan (pale lumps the size of a grapefruit), so that the app can make them breathe.
  python3 octopuses.py <bake folder> [picture.png]   -> garden_alive.npz (per vertex: how much of an octopus, and which) for sites.py"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
out = sys.argv[1]
z = np.load(f'{out}/garden.npz'); P = z['P'].astype(float); tri = z['tri']; uv = z['uv']
img = np.asarray(Image.open(f'{out}/garden_color.png').convert('RGB').resize((2048, 2048), Image.BOX)) / 255.0
# the place from above, a pixel a centimetre: the colour of the highest thing there
S = 0.01; lo = P.min(0); W, H = (((P.max(0) - lo)[:2]) / S).astype(int) + 1
rng = np.random.default_rng(0); n = 14
T = P[tri]; area = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2
pick = rng.choice(len(tri), int(area.sum() / (S * S) * 6), p=area / area.sum())
b = rng.dirichlet((1, 1, 1), len(pick))
Q = (T[pick] * b[..., None]).sum(1); U = (uv[pick[:, None] * 3 + np.arange(3)] * b[..., None]).sum(1)
c = img[np.clip(((1 - U[:, 1]) * 2048).astype(int), 0, 2047), np.clip((U[:, 0] * 2048).astype(int), 0, 2047)]
x, y = ((Q[:, 0] - lo[0]) / S).astype(int), ((Q[:, 1] - lo[1]) / S).astype(int)
o = np.argsort(Q[:, 2]); top = np.zeros((H, W)) - 99; col = np.zeros((H, W, 3)); top[y[o], x[o]] = Q[o, 2]; col[y[o], x[o]] = c[o]; ok = top > -98
L = nd.gaussian_filter(col.mean(2), 1.5); bl = nd.gaussian_filter(col[..., 2] - col[..., 0], 1.5); wt = nd.gaussian_filter(ok.astype(float), 40).clip(1e-3)
base = nd.gaussian_filter(np.where(ok, np.minimum(L, 0.6), 0), 40) / wt; bb = nd.gaussian_filter(np.where(ok, bl, 0), 40) / wt
hot = ok & (L > base * 1.28 + 0.03) & (bl > bb - 0.03)
hot = nd.binary_opening(nd.binary_closing(hot, iterations=2), iterations=3)
# centres: split what touches
dist = nd.distance_transform_edt(hot); peak = (dist == nd.maximum_filter(dist, size=11)) & (dist > 3.2)
lab, k = nd.label(nd.binary_dilation(peak, iterations=3))
found = []
for cy, cx in nd.center_of_mass(peak, lab, range(1, k + 1)):
    r = dist[int(cy), int(cx)]
    if 3.2 < r < 13: found.append((lo[0] + cx * S, lo[1] + cy * S, top[int(cy), int(cx)], r * S))
F = np.array(found); print('octopuses', len(F))
if len(sys.argv) > 2:
    im = (np.clip(col * 1.2, 0, 1) * 255).astype(np.uint8)
    for fx, fy, _, r in F:
        a = np.linspace(0, 6.28, 90)
        for e in (0, 1): im[np.clip(((fy - lo[1]) / S + np.sin(a) * (r / S + 6 + e)).astype(int), 0, H - 1), np.clip(((fx - lo[0]) / S + np.cos(a) * (r / S + 6 + e)).astype(int), 0, W - 1)] = (255, 0, 0)
    Image.fromarray(im[::-1]).save(sys.argv[2])
d = np.full(len(P), 9.0); who = np.zeros(len(P), int)
for i, (fx, fy, fz, r) in enumerate(F):
    q = np.linalg.norm((P - [fx, fy, fz - 0.02]), axis=1) / (r + 0.035); m = q < d; d[m] = q[m]; who[m] = i
t = np.clip((1.15 - d) / 0.75, 0, 1); w = t * t * (3 - 2 * t)
np.savez_compressed(f'{out}/garden_alive.npz', w=w, phase=(who * 0.618034) % 1, centres=F)
print('vertices', (w > 0.1).sum())

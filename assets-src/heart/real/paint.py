"""Colours for the baked surface, and the GLB: work/real/real.glb (two meshes: real_out, seen from outside, and real_in,
the chambers and everything else you only see by cutting it). Frame: metres, x the patient's left, y up, z front, the
heart turned as it stands in the chest (real/pose.json) and centred; real.json keeps scan voxel -> model."""
import json, struct, numpy as np
from scipy import ndimage as nd
import scipy.sparse as sp
VOX = 0.3176
B = np.load('work/real/baked.npz'); V, N, F, ao, out, fatmm, coll, C, T = (B[k] for k in ('v', 'n', 'f', 'ao', 'out', 'fatmm', 'coll', 'C', 'T'))
n = len(V); P = V[:, [2, 1, 0]] / VOX; Nz = N[:, [2, 1, 0]]
e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
A = sp.coo_matrix((np.ones(len(e) * 2, 'f4'), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1
W = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def srgb(h):
    q = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(q <= .04045, q / 12.92, ((q + .055) / 1.055) ** 2.4)
MUSCLE, MUSCLE_IN, ATRIUM, FATC, FATD, COLL, WALL, VEIN, ART = map(srgb, ('#6d2a24', '#8f463c', '#6a2c30', '#e6c88c', '#c2924c', '#e8d3b8', '#cfa58e', '#42202f', '#a0503f'))
smooth = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
# ---- vessels just under the outer surface: a narrow hollow within 3.5 mm, with its wall's brightness
vol = np.load('work/real/vol.npz'); f, c = vol['f'].astype('f4'), vol['c'].astype('f4')
emp = f <= 0; big = nd.distance_transform_edt(~(nd.distance_transform_edt(emp) > 8)) <= 11
narrow = (emp & ~big).astype('f4'); cw = nd.maximum_filter(nd.gaussian_filter(c, 0.7), 5)
ds = np.arange(0.5, 3.6, 0.25); hit = np.full(n, 9.0); wall = np.zeros(n)
for d in ds[::-1]:
    q = P - Nz * d / VOX; h = (nd.map_coordinates(narrow, q.T, order=1) > 0.5) & out
    hit[h] = d; wall[h] = nd.map_coordinates(cw, q[h].T, order=1)
reg = np.load('work/real/reg.npz')['reg']; near = nd.distance_transform_edt(reg == 0, return_distances=False, return_indices=True)
q = np.clip(np.round(P - Nz).astype(int), 0, np.array(reg.shape) - 1); R_ = reg[tuple(near[(slice(None),) + tuple(q.T)])]
vent = np.isin(R_, (1, 2))
hol = nd.binary_dilation(np.isin(np.load('work/real/reg.npz')['hollow'], (1, 2, 3, 4)), iterations=1)
q = np.clip(np.round(P + Nz * 3).astype(int), 0, np.array(hol.shape) - 1); lined = hol[tuple(q.T)]
share = lambda m, k: __import__('functools').reduce(lambda x, _: .5 * x + .5 * (W @ x), range(k), m.astype('f8'))
atr, art_wall = share(np.isin(R_, (3, 4)), 12), share(np.isin(R_, (5, 6)) & (fatmm < 0.6), 8)
art_wall = np.clip(art_wall * 1.6 - 0.2, 0, 1) * (P[:, 0] < 222)
ok = vent | (fatmm > 1)
show = np.where(hit < 9, 1 - (hit - 0.5) / 3.2, 0) * out * ok; art = smooth((wall - 3000) / 700)
num = show * art; 
for _ in range(4): show = .5 * show + .5 * (W @ show); num = .5 * num + .5 * (W @ num)
art = num / np.maximum(show, 1e-3); show = smooth(show * 1.5)
# ---- the colour
tone = np.clip((np.median(C[:, 1:4], 1) - 2600) / 1500, -1, 1)
base = np.where(out[:, None], MUSCLE * (1 - atr[:, None]) + ATRIUM * atr[:, None], MUSCLE_IN)
mus = base * (1 + 0.16 * tone[:, None])
fa = (1 - np.exp(-fatmm / 0.7)) * np.where(out & ~lined, 1, 0.25);   # a chamber's lining covers any fat behind it
fc = FATD + (FATC - FATD) * smooth(fatmm / 2.2)[:, None]
col = mus * (1 - fa[:, None]) + fc * fa[:, None]
col = col * (1 - art_wall[:, None]) + WALL * (1 + 0.1 * tone[:, None]) * art_wall[:, None]
col = col * (1 - coll[:, None]) + COLL * coll[:, None]
vc = VEIN * (1 - art[:, None]) + ART * art[:, None]
a = (show * 0.75)[:, None]; col = col * (1 - a) + vc * a
# ---- the epicardium is smooth over the fat: take the gel's roughness off it
w_ = smooth(share((fatmm > 0.4) & out, 4) * 1.4)[:, None]
for k in range(14): V = V + 0.5 * w_ * (W @ V - V); N = N + 0.6 * w_ * (W @ N - N)
N = N / np.linalg.norm(N, axis=1, keepdims=True)
# ---- to the model's frame
pose = json.load(open('work/real/pose.json')); R = np.array(pose['R']) @ np.diag([1, -1, -1]); G = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
M = G @ R; X = V @ M.T; ctr = (X.min(0) + X.max(0)) / 2; X = (X - ctr) / 1000; NN = N @ M.T
json.dump({'M': M.tolist(), 'centre_mm': ctr.tolist(), 'vox_mm': VOX, 'size_mm': ((X.max(0) - X.min(0)) * 1000).round(1).tolist()}, open('work/real/real.json', 'w'))
print('size mm', ((X.max(0) - X.min(0)) * 1000).round(1))
fo = out[F].any(1)
blob = b''; views, accs, meshes = [], [], []
def acc(a, ct, ty, tgt, norm=False):
    global blob
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), 'target': tgt}); blob += b
    x = {'bufferView': len(views) - 1, 'componentType': ct, 'count': len(a) if ty != 'SCALAR' else a.size, 'type': ty}
    if norm: x['normalized'] = True
    if ty == 'VEC3' and ct == 5126: x['min'], x['max'] = a.min(0).tolist(), a.max(0).tolist()
    accs.append(x); return len(accs) - 1
for name, sel in (('real_out', fo), ('real_in', ~fo)):
    ff = F[sel]; u, inv = np.unique(ff, return_inverse=True); ff = inv.reshape(-1, 3).astype('u4')
    c4 = np.c_[np.clip(col[u], 0, 1) ** 1.0, np.ones(len(u))]
    at = {'POSITION': acc(X[u].astype('f4'), 5126, 'VEC3', 34962), 'NORMAL': acc(NN[u].astype('f4'), 5126, 'VEC3', 34962),
          'COLOR_0': acc((c4 * 65535).round().astype('u2'), 5123, 'VEC4', 34962, True),
          'TEXCOORD_0': acc(np.c_[ao[u], np.clip(fa[u] * (1 - coll[u]), 0, 1)].astype('f4'), 5126, 'VEC2', 34962)}
    meshes.append({'name': name, 'primitives': [{'attributes': at, 'indices': acc(ff.ravel(), 5125, 'SCALAR', 34963), 'material': 0}]}); print(name, len(u), len(ff))
J = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0, 1]}], 'nodes': [{'mesh': i, 'name': m['name']} for i, m in enumerate(meshes)], 'meshes': meshes,
     'materials': [{'name': 'real', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.5}}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
j = json.dumps(J).encode(); j += b' ' * (-len(j) % 4)
open('work/real/real.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob)

"""The Sphinx as it stands: a shape built up from its measured sizes and from looking at photographs, to a small mesh.

Length 73.5 m and height 20.22 m, 19 m across the haunches (Lehner's survey, as published by AERA); where it lies, from
OpenStreetMap's outline. Every shape between those is modelled by eye: no scan of the Sphinx is openly licensed
(refs/plateau.md). s runs back from the paws' tips, y up from its floor, z to the north.

uv run -q --with numpy --with scipy --with scikit-image --with fast-simplification python assets-src/giza/sphinx.py
"""
import pathlib
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
import fast_simplification

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'apps/giza/public/site/sphinx.bin'
STEP = 0.2
LO = np.array([-1.0, -0.8, -12.5])
HI = np.array([75.0, 21.2, 12.5])
n = np.ceil((HI - LO) / STEP).astype(int)
s, y, z = np.meshgrid(*[LO[i] + STEP * np.arange(n[i]) for i in range(3)], indexing='ij', sparse=True)
s, y, z = (a.astype(np.float32) for a in (s, y, z))


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ell(c, r, t=(s, y, z)):
    k = np.sqrt(sum(((t[i] - c[i]) / r[i]) ** 2 for i in range(3)))
    return (k - 1) * min(r)


def box(c, h, r, t=(s, y, z)):
    q = [np.abs(t[i] - c[i]) - h[i] + r for i in range(3)]
    out = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q))
    return out + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r


def capsule(a, b, ra, rb):
    a, b = np.array(a, np.float32), np.array(b, np.float32)
    d = b - a
    t = np.clip(((s - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
    return np.sqrt((s - a[0] - t * d[0]) ** 2 + (y - a[1] - t * d[1]) ** 2 + (z - a[2] - t * d[2]) ** 2) - (ra + (rb - ra) * t)


def along(v, xs, ys):
    return np.interp(v, xs, ys).astype(np.float32)


az = np.abs(z)
# ------------------------------------------------------------------ the beds the body was cut from
rng = np.random.default_rng(7)
yy = np.arange(-2, 24, 0.05)
bed = gaussian_filter(rng.standard_normal(len(yy)), 9)
bed /= np.abs(bed).max()
# Soft beds eaten back, hard ones left standing as rolls.
hard = np.interp(yy, [-2, 5, 5.6, 6.4, 6.9, 7.9, 8.4, 9.5, 10.0, 11.2, 11.6, 12.4, 13.2, 13.8, 24],
                 [0, 0, -0.7, 0.2, -0.75, 0.3, -0.85, 0.35, -0.8, 0.45, -0.4, -0.75, -0.4, 0, 0])
hard = gaussian_filter(hard, 3) + 0.16 * bed * ((yy > 4) & (yy < 14))
grain = gaussian_filter(rng.standard_normal((90, 40, 60)), 1.2)
grain /= grain.std()


def noise(scale):
    c = np.meshgrid(*[np.mod((LO[i] + STEP * np.arange(n[i])) / scale, grain.shape[i] - 1) for i in range(3)], indexing='ij')
    return map_coordinates(grain, c, order=1, mode='wrap').astype(np.float32)


n1, n3 = noise(0.5), noise(1.6)
# The beds dip a little to the south-east.
by = y + 0.035 * (s - 40) - 0.02 * z + 0.25 * n3
beds = np.interp(by, yy, hard).astype(np.float32)

# ------------------------------------------------------------------ body
wide = along(s, [14, 17, 24, 30, 44, 52, 60, 68, 73.5], [4.6, 5.9, 6.3, 5.5, 5.4, 6.6, 8.2, 7.6, 4.8])
high = along(s, [14, 17, 24, 30, 45, 56, 64, 70, 73.6], [9.5, 11.3, 12.0, 11.6, 11.4, 11.9, 11.6, 9.6, 5.2])
# Straight-sided below, rounded over at the back.
lean = np.clip(y / 12, 0, 1)
cw = wide * (1 - 0.2 * lean)
top = y - high
side = az - cw
edge = 2.4
body = np.sqrt(np.maximum(side + edge, 0) ** 2 + np.maximum(top + edge, 0) ** 2) + np.minimum(np.maximum(side + edge, top + edge), 0) - edge
front = (15.4 + 0.16 * np.clip(y, 0, 12)) - s
back = s - (73.3 - 0.18 * np.clip(y - 3, 0, 10) ** 1.25 - 0.035 * z ** 2)
body = smax(smax(body, front, 1.6), back, 2.2)
# Deeper rolls on the chest and shoulders than on the flanks.
body = body - beds * along(s, [15, 26, 40, 60, 73], [0.8, 0.75, 0.6, 0.5, 0.35]) * along(y, [4.6, 6.2], [0, 1])
# The masonry skin stands proud of the rock up to 5 or 6 m.
skin = along(s, [14, 30, 45, 56, 66, 74], [4.2, 5.6, 4.6, 7.4, 8.2, 6.5]) + 0.5 * n3
body = body - 0.45 * np.clip((skin - y) * 2, 0, 1)
hips = ell((60.5, 2.2, 0), (9.2, 8.2, 3.2), (s, y, az - 6.0))
body = smin(body, hips, 1.2)
d = body

# ------------------------------------------------------------------ legs and tail
pawtop = along(s, [-0.2, 0.4, 1.5, 4, 9, 14, 20], [1.4, 2.2, 2.9, 3.2, 3.5, 4.1, 4.5])
pw = along(s, [-0.2, 0.5, 2, 10, 20], [1.5, 2.0, 2.3, 2.1, 2.0])
q1, q2 = np.abs(az - 5.1) - pw, y - pawtop
paw = np.sqrt(np.maximum(q1 + 1.0, 0) ** 2 + np.maximum(q2 + 1.0, 0) ** 2) + np.minimum(np.maximum(q1 + 1, q2 + 1), 0) - 1.0
paw = smax(smax(paw, -s, 1.4), s - 24, 1.0)
# Toes.
for k in (-1, 0, 1):
    cut = np.maximum(np.sqrt((az - 5.1 - 1.15 * k - 0.0) ** 2 + (s + 0.4) ** 2 * 0.15) - 0.16, s - 2.3)
    paw = np.maximum(paw, -cut)
d = smin(d, paw, 0.5)
hind = box((50.5, 0.9, 8.3), (5.4, 1.6, 1.4), 0.8, (s, y, az))
d = smin(d, hind, 0.6)
pts = [(72.9, 1.2, 0.5), (71.6, 1.15, -5), (68.2, 1.1, -8.7), (63, 1.05, -10.1), (57, 1.05, -10.2), (53.5, 1.5, -9.6), (51.8, 3.0, -8.9)]
for a, b in zip(pts, pts[1:]):
    d = smin(d, capsule(a, b, 1.0, 1.0), 0.25)
# The boxes of masonry built against its flanks, and the stela between the paws.
for c, h in (((29.5, 1.2, -7.6), (2.6, 1.5, 1.5)), ((41, 1.0, -7.0), (2.0, 1.4, 1.6)), ((27, 1.2, 7.8), (2.4, 1.3, 1.4)), ((40, 1.0, 7.2), (2.2, 1.2, 1.5))):
    d = np.minimum(d, box(c, h, 0.15))
d = np.minimum(d, box((14.7, 1.8, 0), (0.4, 1.9, 1.1), 0.25))

# ------------------------------------------------------------------ neck and head
nw = along(y, [9, 11, 12.2, 13.2, 14.5], [5.2, 4.2, 3.4, 3.1, 3.3])
nf = along(y, [9, 11, 12.2, 13.2, 14.5], [16.4, 17.5, 18.1, 18.2, 18.2])
nb = along(y, [9, 11, 12.2, 13.2, 14.5], [28, 26.2, 25.0, 24.6, 25.0])
nc, nr = (nf + nb) / 2, (nb - nf) / 2
k = (np.abs((s - nc) / nr) ** 2.4 + np.abs(z / nw) ** 2.4) ** (1 / 2.4)
neck = np.maximum(np.maximum((k - 1) * nw, y - 15), 8 - y) - 0.28 * np.interp(by * 1.6, yy, hard).astype(np.float32) * along(y, [9, 11, 14, 14.5], [0.4, 1, 1, 0])
d = smin(d, neck, 0.9)
# The headcloth: widest at the level of the mouth and cheeks, domed over, flat on top where the top broke away.
Y = [12.6, 13.2, 14.2, 15.4, 16.6, 17.6, 18.6, 19.4, 19.9, 20.22]
hw = along(y, Y, [3.8, 4.55, 4.85, 4.8, 4.5, 4.1, 3.5, 2.75, 2.05, 0.9])
hf = along(y, Y, [18.8, 18.5, 18.3, 18.1, 17.85, 17.6, 17.45, 17.8, 18.6, 19.9])
hb = along(y, Y, [24.2, 24.9, 25.8, 26.3, 26.4, 26.2, 25.6, 24.6, 23.6, 22.2])
hc, hr = (hf + hb) / 2, (hb - hf) / 2
# Nearly flat beside the face, round behind.
p = np.where(s < hc, 3.2, 2.1)
k = (np.abs((s - hc) / hr) ** p + np.abs(z / hw) ** p) ** (1 / p)
head = np.maximum(np.maximum((k - 1) * np.minimum(hw, hr), 12.75 - y + 0.03 * z ** 2), y - 20.22)
pleat = 0.05 * np.sin(y * 2 * np.pi / 0.55) * np.clip((s - 18.4) / 1.0, 0, 1)
head = head + pleat - 0.06 * n1
# Between wing and face, a hollow.
face = ell((18.55, 15.75, 0), (2.25, 3.25, 2.3))
face = smin(face, ell((18.0, 14.1, 0), (1.75, 1.6, 1.85)), 0.5)
brow = box((17.5, 18.1, 0), (0.7, 0.55, 2.35), 0.4)
face = smin(face, brow, 0.5)
# Eyes, brows, cheeks, the broken nose, mouth.
face = smax(face, -ell((16.35, 16.85, 0.98), (0.42, 0.34, 0.66), (s, y, az)), 0.18)
face = smin(face, ell((16.82, 16.82, 0.98), (0.26, 0.21, 0.5), (s, y, az)), 0.08)
face = smin(face, ell((16.72, 17.38, 1.0), (0.3, 0.13, 0.82), (s, y, az)), 0.15)
face = smin(face, ell((17.0, 15.5, 1.2), (0.62, 0.75, 0.75), (s, y, az)), 0.4)
nose = ell((16.55, 15.75, 0), (0.55, 1.0, 0.62))
face = smin(face, nose, 0.25)
face = np.maximum(face, -box((15.6, 15.7, 0), (0.62, 0.75, 0.8), 0.2))
face = smin(face, ell((16.6, 14.32, 0), (0.36, 0.17, 1.12)), 0.12)
face = smin(face, ell((16.62, 13.93, 0), (0.36, 0.2, 0.95)), 0.12)
face = np.maximum(face, -ell((16.2, 14.13, 0), (0.5, 0.06, 1.1)))
face = np.maximum(face, 12.75 - y)
head = smin(head, face - 0.03 * n1, 0.18)
ear = ell((18.0, 16.25, 2.72), (0.42, 0.95, 0.3), (s, y, az))
ear = np.maximum(ear, -ell((17.75, 16.4, 2.95), (0.2, 0.55, 0.2), (s, y, az)))
head = smin(head, ear, 0.1)
d = smin(d, head, 0.35)
d = d - 0.05 * n1 - 0.06 * n3
d = np.maximum(d, -0.6 - y).astype(np.float32)

v, f, _, _ = marching_cubes(d, 0, spacing=(STEP,) * 3)
v = v + LO
print('fine', len(v), len(f), 'size', v.min(0), v.max(0))
v, f = v.astype(np.float32), f.astype(np.int32)


def at(field, p):
    return map_coordinates(field, ((p - LO) / STEP).T, order=1, mode='nearest')


# Twice the triangles on the head as on the rest.
up = v[f][:, :, 1].mean(1) > 12.6
parts = []
for pick, target in ((up, 4400), (~up, 7200)):
    used, idx = np.unique(f[pick], return_inverse=True)
    a, b = fast_simplification.simplify(v[used], idx.reshape(-1, 3).astype(np.int32), target_count=target, agg=4)
    parts.append((a, b))
# The two halves' edges are kept by the simplifier closely enough that a lap of the neck hides the join.
P = np.concatenate([a for a, _ in parts])
F = np.concatenate([parts[0][1], parts[1][1] + len(parts[0][0])])
keep = P[F][:, :, 1].max(1) > -0.55
F = F[keep]
e = 0.15
g = np.stack([at(d, P + e * np.eye(3)[i]) - at(d, P - e * np.eye(3)[i]) for i in range(3)], 1)
N = g / np.linalg.norm(g, axis=1, keepdims=True)
# World: east is the way it faces, so s runs west.
flip = np.array([-1, 1, 1])
cross = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
if (cross * N[F[:, 0]]).sum(1).mean() > 0:
    F = F[:, ::-1]
F = F[:, ::-1]  # mirrored by the flip of s
# How open each place is, from the distances just off it.
ao = np.ones(len(P))
for r in (0.4, 0.9, 1.8, 3.2):
    ao *= 0.6 + 0.4 * np.clip(at(d, P + N * r) / r, 0, 1)
rec = at(np.broadcast_to(beds, d.shape), P)
clad = np.clip((at(np.broadcast_to(skin, d.shape), P) - P[:, 1]) * 2, 0, 1)
core = np.array([0.485, 0.365, 0.225])
mason = np.array([0.485, 0.365, 0.225])
headc = np.array([0.40, 0.295, 0.18])
t = np.clip((P[:, 1] - 12.3) / 1.2, 0, 1)[:, None]
col = (core * (1 - clad[:, None]) + mason * clad[:, None]) * (1 - t) + headc * t
col *= (1 + 0.22 * np.clip(rec, -1, 0.5) * (1 - clad) * (1 - t[:, 0]))[:, None]
col *= ao[:, None] ** 0.8
ste = (np.abs(P[:, 0] - 14.7) < 0.5) & (np.abs(P[:, 2]) < 1.2) & (P[:, 1] < 3.9)
col[ste] = np.array([0.22, 0.15, 0.12]) * ao[ste][:, None]
W = P * flip
head_ = np.array([len(W), len(F)], np.uint32).tobytes()
pad = lambda b: b + b'\0' * (-len(b) % 4)
data = head_ + pad((W * 100).round().astype('<i2').tobytes()) + pad((N * flip * 127).round().astype('i1').tobytes())
data += pad((np.clip(np.concatenate([col, np.ones((len(col), 1))], 1), 0, 1) * 255).round().astype('u1').tobytes())
data += pad(F.astype('<u2').tobytes())
OUT.write_bytes(data)
print('sphinx', len(W), 'vertices', len(F), 'triangles', len(data) // 1024, 'KB')

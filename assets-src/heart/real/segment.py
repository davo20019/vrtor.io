"""The scan (raw/hipct_s4.npy) to tissue: what is heart and what is the jar's agar gel, the fixing fluid or old clot.

Run from assets-src/heart. Out: work/real/vol.npz (c: grey above the gel, scaled; f: > 0 in tissue; fat, mus: bool),
voxels 0.3176 mm, axes z (down the jar: towards the apex), y (to the heart's front), x (to the patient's left).

Muscle, valves and vessel walls are far brighter than the gel: a threshold. Epicardial fat is barely brighter (about
300 grey levels on 16,500), so the gel's own unevenness (a darker disc left by the reconstruction, and jar-wide
shading) is measured on gel-only voxels, by radius, and taken off first; the fat is then what is left, smoothed
without letting the muscle's brightness bleed in. Clot left in the chambers has the fat's brightness: the pieces that
are inside chambers (CLOT: a point in each, chosen by looking) are dropped.
"""
import numpy as np
from scipy import ndimage as nd
x0, x1, y0, y1, z0, z1 = 85, 415, 80, 405, 15, 515       # the heart's box
CX = CY = 237.3; JAR = 205                                # the jar's axis and a radius inside its wall
TISSUE, FAT = 1100, 230                                   # grey above the gel
# one point (z, y, x in the box) in each piece of clot
CLOT = [(160, 253, 140), (160, 213, 110), (230, 195, 205), (250, 185, 182), (250, 165, 225), (250, 215, 225), (392, 193, 247)]

v = np.load('raw/hipct_s4.npy')[z0:z1, y0:y1, x0:x1].astype('f4') * 14000 / 255 + 13000   # (s4 kept with window 13000-27000)
Y, X = np.mgrid[y0:y1, x0:x1]; R = np.hypot(X - CX, Y - CY); ri = np.round(R).astype(int)
far = ~nd.binary_dilation(v > 17600, iterations=6) & (v > 15500)
bg = np.zeros_like(v)
for a in range(0, len(v), 50):
    s = slice(a, a + 50); f = far[s]; rr = np.broadcast_to(ri, f.shape)[f]
    n = np.bincount(rr, minlength=300); p = np.bincount(rr, v[s][f], minlength=300) / np.maximum(n, 1); ok = n > 200
    bg[s] = nd.gaussian_filter1d(np.interp(np.arange(300), np.where(ok)[0], p[ok]), 2)[ri]
c = v - bg
# thin sheets (an auricle's wall between its ridges, valve leaflets) are blurred below the threshold: take what stands
# out from its surroundings too
sheet = (c > 420) & (c - nd.gaussian_filter(c, 4) > 260) & (nd.gaussian_filter(c, 0.8) > 420)
mus = ((c > TISSUE) | sheet) & (R < JAR)
l, _ = nd.label(mus, np.ones((3, 3, 3))); s = np.bincount(l.ravel()); s[0] = 0; mus = l == s.argmax()
m = ~nd.binary_dilation(mus, iterations=2); w = nd.gaussian_filter(m.astype('f4'), 1.6)
cn = np.where(w > 0.05, nd.gaussian_filter(c * m, 1.6) / np.maximum(w, 1e-3), 0)
d = nd.distance_transform_edt(~mus)
fat = nd.binary_opening((cn > FAT) & ~mus & (R < JAR) & (d < 45))
l, n = nd.label(fat); s = np.bincount(l.ravel()); s[0] = 0
drop = {int(l[tuple(slice(q - 3, q + 4) for q in p)].max()) for p in CLOT} - {0}
for p in CLOT:
    k = l[tuple(slice(q - 3, q + 4) for q in p)]; print('clot', p, {int(i): int(s[i]) for i in np.unique(k) if i})
    drop |= {int(i) for i in np.unique(k) if i}
good = s > 800; good[list(drop)] = False
big = good[l]
near = nd.distance_transform_edt(~big) < 8
some = s > 60; some[list(drop)] = False
fat = big | (near & some[l])
# the epicardium is a smooth sheet over fat and muscle: close the gaps under it (2 mm), but not the hollows, which hold fluid
# darker than the gel's fat
def ball(r): return lambda m: nd.distance_transform_edt(~m) <= r
body = mus | fat
closed = nd.distance_transform_edt(nd.distance_transform_edt(~np.pad(body, 12)) <= 7)[12:-12, 12:-12, 12:-12] > 7
fill = closed & ~body & (cn > 110)
fat |= fill; fat |= nd.binary_closing(fat, iterations=2) & ~mus & (cn > 60)
f1 = np.clip((nd.gaussian_filter(c, 0.6) - TISSUE) / 1000, -1, 1)
f1 = np.maximum(f1, np.where(sheet & mus, 0.25, -1)); f1[~nd.binary_dilation(mus, iterations=2)] = -1
f2 = nd.gaussian_filter(np.where(fat | (nd.distance_transform_edt(~fat) < 3) & mus, 1.0, -1.0).astype('f4'), 1.8) * 1.6
f2[~nd.binary_dilation(fat, iterations=3)] = -1
f = nd.gaussian_filter(np.maximum(f1, np.clip(f2, -1, 1)), 0.6)
t = f > 0; l, _ = nd.label(t); s = np.bincount(l.ravel()); s[0] = 0; f[t & (l != s.argmax())] = -0.3   # floating bits
l, _ = nd.label(f <= 0); s = np.bincount(l.ravel()); s[0] = 0; f[(l > 0) & (s[l] < 150)] = 0.3        # pin holes
np.savez('work/real/vol.npz', c=np.clip(c, -2000, 12000).astype('i2'), f=f.astype('f2'), fat=fat, mus=mus)
vox = 0.3176 ** 3 / 1000
print(f'tissue {(f > 0).sum() * vox:.0f} cm3, of it fat {fat.sum() * vox:.0f} cm3')

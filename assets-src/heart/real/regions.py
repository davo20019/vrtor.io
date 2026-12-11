"""Which chamber or great vessel each bit of the tissue belongs to: work/real/reg.npz (u1 per voxel; NAMES order, from 1).
The hollows are split from each other (they join through the valves) by a watershed on how wide they are, from one point
in each (SEED, read off the slices); tissue takes the hollow nearest it."""
import numpy as np
from scipy import ndimage as nd
from skimage.segmentation import watershed
NAMES = ['lv', 'rv', 'la', 'ra', 'aorta', 'pa']
SEED = {'lv': [(310, 205, 185), (265, 190, 215), (350, 215, 180)], 'rv': [(310, 120, 85), (270, 185, 95), (215, 225, 115), (350, 115, 95)],
        'la': [(180, 190, 218), (230, 185, 225), (258, 165, 230), (245, 215, 250), (130, 130, 215)], 'ra': [(210, 70, 110), (160, 110, 150), (245, 85, 130), (230, 100, 225), (265, 105, 200), (283, 90, 170), (120, 112, 150)],
        'aorta': [(150, 185, 115), (125, 195, 100), (100, 215, 85), (85, 225, 75), (110, 240, 70), (195, 185, 150), (205, 185, 155)], 'pa': [(150, 250, 140), (100, 225, 165), (175, 270, 130)]}
f = np.load('work/real/vol.npz')['f'].astype('f4'); emp = f <= 0; d = nd.distance_transform_edt(emp)
body = ~emp
# outside: what a 5 mm ball rolling round the heart reaches, less what it reaches down the cut vessels
m = np.zeros(f.shape, 'i4'); balls = []
for k, n in enumerate(NAMES, 1):
    for p in SEED[n]:
        z, y, x = p; w = d[z - 6:z + 7, y - 6:y + 7, x - 6:x + 7]; q = np.unravel_index(w.argmax(), w.shape)
        print(n, p, 'gap', w.max().round(1)); q = np.array(q) + p - 6; balls.append((k, q, 0.8 * d[tuple(q)]))
far = nd.distance_transform_edt(~nd.binary_dilation(body, iterations=1)) > 40
l, _ = nd.label(far); m[(l == l[2, 2, 2]) & (l > 0)] = 9; m[:, 0] = m[:, -1] = 9; m[:, :, 0] = m[:, :, -1] = 9; m[0] = m[-1] = 9
zz, yy, xx = np.ogrid[:m.shape[0], :m.shape[1], :m.shape[2]]
for k, q, r in balls: m[((zz - q[0]) ** 2 + (yy - q[1]) ** 2 + (xx - q[2]) ** 2 <= max(r, 1) ** 2) & emp] = k
lab = watershed(-np.minimum(d, 45), m, mask=emp)
hol = (lab > 0) & (lab < 9)
idx = nd.distance_transform_edt(~hol, return_distances=False, return_indices=True)
reg = np.where(body, lab[tuple(idx)], 0)
reg[222:][reg[222:] == 5] = 1; lab[222:][lab[222:] == 5] = 1        # below the aortic valve it is the ventricle's way out
np.savez_compressed('work/real/reg.npz', reg=reg.astype('u1'), hollow=np.where(hol, lab, 0).astype('u1'))
for k, n in enumerate(NAMES, 1): print(n, 'hollow', round((lab == k).sum() * .3176 ** 3 / 1000, 1), 'mL, wall', round((reg == k).sum() * .3176 ** 3 / 1000, 1), 'cm3')
from PIL import Image
pal = np.array([(0, 0, 0), (200, 60, 50), (60, 90, 200), (230, 140, 60), (70, 180, 200), (240, 220, 120), (150, 90, 200), (0, 0, 0), (0, 0, 0), (25, 25, 25)], 'u1')
def pic(z): a = pal[lab[z]]; a[body[z]] = pal[reg[z]][body[z]] // 2; return a
Image.fromarray(np.vstack([np.hstack([pic(z) for z in r]) for r in ((60, 100, 140, 170), (200, 230, 260, 290), (310, 340, 380, 430))])).save('work/real/regions.png')

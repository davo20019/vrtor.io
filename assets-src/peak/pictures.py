"""WORK's pictures -> apps/peak/public/data/*.ktx2 (Basis Universal), and the patches' normals as .webp."""
import subprocess, sys
import numpy as np, cv2
from common import *
from patches import PATCHES, crest_side

def basis(name, *flags):
    src = WORK / f'{name}.png'
    if name[0] == 's':              # two unrelated pictures: the second goes in the alpha, where the format keeps it apart
        a = cv2.imread(str(src)); src = WORK / f'{name}a.png'; cv2.imwrite(str(src), np.dstack([a[..., 2]] * 3 + [a[..., 1]]))
    subprocess.run(['basisu', '-ktx2', '-mipmap', '-mip_clamp', *flags, str(src), '-output_file', str(OUT / f'{name}.ktx2')], check=True, stdout=subprocess.DEVNULL)
    print(name, f'{(OUT / f"{name}.ktx2").stat().st_size / 1e6:.2f} MB', flush=True)

OUT.mkdir(parents=True, exist_ok=True)
etc = ['-etc1s', '-comp_level', '2', '-q']
jobs = {'c0': etc + ['190'], 'c1': etc + ['110'], 'c2': etc + ['110'], 'c3': etc + ['110'],
        'n0': etc + ['140', '-linear'], 'n1': etc + ['220', '-linear'], 'n2': etc + ['200', '-linear'], 'n3': etc + ['200', '-linear'],
        's0': ['-uastc', '-uastc_level', '1', '-uastc_rdo_l', '4', '-linear'], 's1': etc + ['200', '-linear'], 's2': etc + ['200', '-linear']}
for name in sys.argv[1:] or jobs:
    if name == 'patches': continue
    basis(name, *jobs[name])
if not sys.argv[1:] or 'patches' in sys.argv:
    for k, p in PATCHES.items():
        h = np.load(WORK / f'p_{k}.npy'); gy, gx = np.gradient(h, p['cell']); m = np.sqrt(1 + gx * gx + gy * gy)
        mid = lambda a: (a[1:, 1:] + a[1:, :-1] + a[:-1, 1:] + a[:-1, :-1]) / 4
        mark = np.zeros(mid(h).shape)
        if k == 'top':                       # where feet have gone: the way along the crest, and all over the top
            X, Y = np.meshgrid(p['o'][0] + (np.arange(p['n']) + .5) * p['cell'], p['o'][1] + (np.arange(p['n']) + .5) * p['cell'])
            side, _ = crest_side(X, Y)
            mark = np.exp(-((side + .75 + .25 * np.sin(Y * .35)) / .55) ** 2) * (Y < 6) * (Y > -380)
            mark = np.maximum(mark, .8 * np.exp(-np.maximum(0, np.hypot(X - 12.4, (Y + 4) * .8) - .7) ** 2 / .5))
        img = np.stack([mark * 255, (mid(-gy / m) * .5 + .5) * 255, (mid(-gx / m) * .5 + .5) * 255], -1)
        cv2.imwrite(str(OUT / f'p_{k}.webp'), np.round(img).astype('u1'), [cv2.IMWRITE_WEBP_QUALITY, 92])

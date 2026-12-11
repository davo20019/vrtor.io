"""After mesh.py: adds to terrain.json the ground near each stop (heights on a small grid, for standing things on) and the
Sun heights at which it first and last sees the Sun."""
import json
import numpy as np, cv2
from scipy import ndimage as nd
from common import *
from patches import PATCHES
STOPS = {'top': (12.4, -4.0), 'south': (62.0, -338.0), 'col': (548.0, -1612.0), 'kala': (-9540.0, 932.0), 'rong': (-6048.0, 9280.0)}
J = OUT / 'terrain.json'; d = json.loads(J.read_text())
code = lambda g: (g / 255.0) ** 2 * 80 - 4
ground, lit = {}, {}
for k, (sx, sy) in STOPS.items():
    p = PATCHES['top' if k == 'south' else k]; h = np.load(WORK / f"p_{'top' if k == 'south' else k}.npy")
    c = .5 if k in ('top', 'south') else 1.0; n = 81 if c == .5 else 65; half = (n - 1) / 2 * c
    X, Y = np.meshgrid(np.arange(n) * c - half + sx, np.arange(n) * c - half + sy)
    z = nd.map_coordinates(h, [(Y - p['o'][1]) / p['cell'], (X - p['o'][0]) / p['cell']], order=1, mode='nearest')
    e = enu(X, Y, z); ground[k] = dict(c=c, n=n, half=half, h=[round(float(v), 2) for v in (e[1] - d['stops'][k]['at'][1]).ravel()])
    r = 1 if k == 'rong' else 0; s = cv2.imread(str(WORK / f's{r}.png')); x0, y0, x1, _ = box(r); m = s.shape[0] / (x1 - x0)
    px = s[int((sy - y0) * m), int((sx - x0) * m)]; lit[k] = [round(float(code(px[2])), 2), round(float(code(px[1])), 2)]
d['ground'], d['lit'] = ground, lit; J.write_text(json.dumps(d, separators=(',', ':'))); print(lit, J.stat().st_size)

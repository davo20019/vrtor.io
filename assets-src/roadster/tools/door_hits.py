"""Which named parts the left door's parts cross as it opens, and where (model frame, mm).
  blender -b --factory-startup --python tools/door_hits.py -- 0 5 10 ..."""
import sys, json, math, collections
import numpy as np
from pathlib import Path
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree
H = Path(__file__).resolve().parents[1]; D = json.loads((H / 'measure/round8/door.json').read_text())
piv, ax, full = Vector(D['point']), Vector(D['axis']).normalized(), D['deg'][0]
PRE = ('door_l', 'door_r', 'glass_door', 'glass_roof_', 'divider_', 'seal_l', 'seal_r', 'door_lining', 'door_card')
door, fixed = {}, {}
for fn in ('skin', 'ext', 'cabin'):
    d = np.load(H / f'parts/{fn}.npz')
    for k in sorted({x.split('|')[0] for x in d.files}):
        V, F = d[k + '|V'], d[k + '|F']
        if fn == 'ext' and k[-2:] in ('_f', '_r'): continue
        if k.startswith(PRE):
            if V[:, 0].mean() > 0: door[k] = (V, F)
        else: fixed[k] = (BVHTree.FromPolygons(V.tolist(), F.tolist()), V, F)
for deg in map(float, sys.argv[sys.argv.index('--') + 1:]):
    q = Matrix.Translation(piv) @ Quaternion(ax, math.radians(math.copysign(deg, full))).to_matrix().to_4x4() @ Matrix.Translation(-piv)
    for dk, (V, F) in door.items():
        t = BVHTree.FromPolygons([q @ Vector(v) for v in V.tolist()], F.tolist())
        for fk, (b, W, G) in fixed.items():
            o = t.overlap(b)
            if o:
                p = W[G[[j for _, j in o]]].mean(1); r = V[F[[i for i, _ in o]]].mean(1)
                print(f'HIT {deg:4.0f} {dk:22s} x {fk:20s} {len(o):4d}  fixed x {p[:,0].min():.0f}..{p[:,0].max():.0f} y {p[:,1].min():.0f}..{p[:,1].max():.0f} z {p[:,2].min():.0f}..{p[:,2].max():.0f}')

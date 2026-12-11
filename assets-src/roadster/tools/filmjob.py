"""Write a measure.py job for a frame of Tesla's design film from short marks: known landmarks (cad.landmarks())
by name, and queries on named planes of the body.
  .venv/bin/python tools/filmjob.py measure/film/<frame>.marks.json   ->  measure/film/<frame>.json

marks.json: {"photo": "../../refs/video/design/f000.0.jpg",
             "refs": {landmark: [x, y]}, "queries": {name: [[x, y], plane]}, "focal": optional}
Planes: hood (the flat hood through its four corners), facet / facet_R (the fender facet through nose_corner,
ws_corner, ws_wrap), x=<mm>, y=<mm>, z=<mm>.
"""
import json, sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import cad

L = {k: np.array(v, float) for k, v in cad.landmarks().items()}
def plane(p3):
    a, b, c = p3
    n = np.cross(b - a, c - a); n /= np.linalg.norm(n)
    return {'point': a.round(2).tolist(), 'normal': n.round(5).tolist()}
PLANES = {
    'hood': plane([L['nose_corner'], L['nose_corner_R'], L['ws_corner']]),
    'facet': plane([L['nose_corner'], L['ws_corner'], L['ws_wrap']]),
    'facet_R': plane([L['nose_corner_R'], L['ws_corner_R'], L['ws_wrap_R']]),
}
src = Path(sys.argv[1]).resolve()
m = json.loads(src.read_text())
job = {'photo': m['photo'], 'refs': {}, 'queries': {}}
for n, px in m['refs'].items():
    job['refs'][n] = {'px': px, 'mm': L[n].round(1).tolist()}
for n, (px, pl) in m.get('queries', {}).items():
    if pl in PLANES:
        q = PLANES[pl]
    else:
        ax, v = pl.split('='); q = {ax: float(v)}
    job['queries'][n] = {'px': px, 'plane': q}
for k in ('focal', 'distances', 'expect'):
    if k in m: job[k] = m[k]
out = src.with_name(src.name.replace('.marks', ''))
out.write_text(json.dumps(job, indent=1))
print(out)

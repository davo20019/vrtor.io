#!/usr/bin/env python3
"""The houses and roads near the Colossi, from OpenStreetMap (ODbL).   site.py osm.json(.gz) OUT.json
osm.json: https://api.openstreetmap.org/api/0.6/map.json?bbox=32.6055,25.7170,32.6165,25.7245. Metres east and north of the statues."""
import gzip, json, sys
from math import cos, radians, hypot
p = sys.argv[1]; d = json.load(gzip.open(p) if p.endswith('gz') else open(p))['elements']
LAT, LON = 25.72049, 32.61043; kx = 111320 * cos(radians(LAT)); ky = 110775
N = {e['id']: ((e['lon'] - LON) * kx, (e['lat'] - LAT) * ky) for e in d if e['type'] == 'node'}
out = {'houses': [], 'roads': []}
for e in d:
    t = e.get('tags', {})
    if e['type'] != 'way': continue
    q = [[round(v, 1) for v in N[n]] for n in e['nodes'] if n in N]
    if not q: continue
    near = min(hypot(*v) for v in q)
    if t.get('building') and t['building'] != 'ruins' and near < 520: out['houses'].append(q[:-1])
    elif t.get('highway') in ('tertiary', 'service', 'unclassified', 'residential') and near < 420: out['roads'].append([6.5 if t['highway'] == 'tertiary' else 5, q])
print({k: len(v) for k, v in out.items()}); json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
for w, q in out['roads']: print(w, [tuple(map(round, v)) for v in q if hypot(*v) < 200][:20])

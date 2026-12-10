"""Orbits of the dwarf planets and moons, from JPL Horizons, into apps/sol/src/elements.json, and the check
positions used by apps/sol/test (planets' heliocentric and the Moon's geocentric vectors on fixed dates).
Run: python3 -I assets-src/sol/fetch_elements.py   (a few small requests to ssd.jpl.nasa.gov)
"""
import json, re, time, urllib.parse, urllib.request
from pathlib import Path
repo = Path(__file__).resolve().parents[2]
EPOCH = '2026-12-10'

def horizons(**kw):
  p = {'format': 'text', 'MAKE_EPHEM': 'YES', 'OBJ_DATA': 'NO', 'REF_PLANE': 'ECLIPTIC', 'OUT_UNITS': 'AU-D', **kw}
  q = urllib.parse.urlencode({k: (v if k == 'format' else f"'{v}'") for k, v in p.items()})
  with urllib.request.urlopen(f'https://ssd.jpl.nasa.gov/api/horizons.api?{q}', timeout=60) as r:
    s = r.read().decode()
  time.sleep(0.6)
  return s[s.index('$$SOE'):s.index('$$EOE')]

def num(block, key):
  return float(re.search(rf'\b{key}\s*=\s*([-+0-9.E]+)', block).group(1))

def elements(body, center):
  b = horizons(COMMAND=body, EPHEM_TYPE='ELEMENTS', CENTER=f'500@{center}', START_TIME=EPOCH, STOP_TIME='2026-12-11', STEP_SIZE='1d')
  return {k: num(b, v) for k, v in dict(e='EC', i='IN', node='OM', peri='W', n='N', M='MA', a='A').items()}

def vector(body, center, date):
  b = horizons(COMMAND=body, EPHEM_TYPE='VECTORS', CENTER=f'500@{center}', START_TIME=date, STOP_TIME=date + ' 12:00', STEP_SIZE='1d', VEC_TABLE='1')
  return [num(b, k) for k in 'XYZ']

bodies = {'pluto': ('999', '10'), 'ceres': ('1;', '10'), 'io': ('501', '599'), 'europa': ('502', '599'), 'ganymede': ('503', '599'),
          'callisto': ('504', '599'), 'titan': ('606', '699'), 'enceladus': ('602', '699'), 'triton': ('801', '899'), 'charon': ('901', '999'), 'moon': ('301', '399')}
out = {'epoch': 2461384.5, 'bodies': {k: elements(*v) for k, v in bodies.items()}}
(repo / 'apps/sol/src/elements.json').write_text(json.dumps(out, indent=1) + '\n')

check = {}
for date, jd in (('2026-12-10', 2461384.5), ('2000-06-01', 2451696.5), ('2045-03-15', 2468054.5)):
  check[date] = {'jd': jd, 'sun': {n: vector(c, '10', date) for n, c in dict(mercury='199', venus='299', earth='399', mars='499', jupiter='599', saturn='699', uranus='799', neptune='899', pluto='999', ceres='1;').items()},
                 'earth': {'moon': vector('301', '399', date)}, 'jupiter': {n: vector(c, '599', date) for n, c in dict(io='501', europa='502', ganymede='503', callisto='504').items()}}
t = repo / 'apps/sol/test'
t.mkdir(exist_ok=True)
(t / 'horizons.json').write_text(json.dumps(check, indent=1) + '\n')

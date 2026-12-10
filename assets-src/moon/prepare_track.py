"""The flyby's geometry for apps/moon, from JPL Horizons: where Orion, Earth, the Sun and the planets were, seen
from the Moon's centre, and how the Moon and Earth were turned.
Run: python3 -I prepare_track.py <dir of Horizons answers>   (fetch.sh fills it)
Writes apps/moon/src/track.json. Everything is ICRF, km and km/s, from the Moon's centre; times are minutes UTC
after 2026-04-06 00:00. The app interpolates with cubic Hermite (position and velocity): the error this makes is
printed against Horizons' own 2-minute positions, and the Moon's turning against Horizons' sub-Orion points."""
import json, math, sys
from datetime import datetime
from pathlib import Path
import numpy as np

HZ = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[2] / 'apps/moon/src/track.json'
T0 = datetime(2026, 4, 6)
DT = 69.184 / 86400          # TT - UTC in 2026 (37 leap seconds)
DEG = math.pi / 180


def minutes(s):
  return (datetime.strptime(s.strip().replace('A.D. ', '')[:20], '%Y-%b-%d %H:%M:%S') - T0).total_seconds() / 60


def vectors(name):
  rows = (HZ / f'{name}.txt').read_text().split('$$SOE')[1].split('$$EOE')[0].strip().splitlines()
  out = []
  for r in rows:
    c = [x.strip() for x in r.split(',')]
    out.append([minutes(c[1])] + [float(x) for x in c[2:8]])
  return np.array(out)


def hermite(tab, t):
  i = min(max(np.searchsorted(tab[:, 0], t, side='right') - 1, 0), len(tab) - 2)
  a, b = tab[i], tab[i + 1]
  h = (b[0] - a[0]) * 60
  u = (t - a[0]) / (b[0] - a[0])
  h00, h10, h01, h11 = 2*u**3 - 3*u**2 + 1, u**3 - 2*u**2 + u, -2*u**3 + 3*u**2, u**3 - u**2
  return h00*a[1:4] + h10*h*a[4:7] + h01*b[1:4] + h11*h*b[4:7]


def frame(ra, dec, w):
  """A body's axes (prime meridian, 90 E, north) in ICRF, from its pole and prime meridian (degrees)."""
  ra, dec, w = ra*DEG, dec*DEG, w*DEG
  z = np.array([math.cos(dec)*math.cos(ra), math.cos(dec)*math.sin(ra), math.sin(dec)])
  q = np.array([-math.sin(ra), math.cos(ra), 0])
  p = np.cross(z, q)
  x = q*math.cos(w) + p*math.sin(w)
  return np.array([x, np.cross(z, x), z])


def days(t):
  return (T0 - datetime(2000, 1, 1, 12)).total_seconds() / 86400 + t/1440 + DT


def moon(t):
  """IAU/WGCCRE 2009 rotation of the Moon (its mean-Earth frame, as maps use)."""
  d = days(t); T = d/36525
  E = [None, 125.045-0.0529921*d, 250.089-0.1059842*d, 260.008+13.0120009*d, 176.625+13.3407154*d, 357.529+0.9856003*d,
       311.589+26.4057084*d, 134.963+13.0649930*d, 276.617+0.3287146*d, 34.226+1.7484877*d, 15.134-0.1589763*d,
       119.743+0.0036096*d, 239.961+0.1643573*d, 25.053+12.9590088*d]
  s = lambda k: math.sin(E[k]*DEG)
  c = lambda k: math.cos(E[k]*DEG)
  ra = 269.9949+0.0031*T-3.8787*s(1)-0.1204*s(2)+0.0700*s(3)-0.0172*s(4)+0.0072*s(6)-0.0052*s(10)+0.0043*s(13)
  dec = 66.5392+0.0130*T+1.5419*c(1)+0.0239*c(2)-0.0278*c(3)+0.0068*c(4)-0.0029*c(6)+0.0009*c(7)+0.0008*c(10)-0.0009*c(13)
  w = (38.3213+13.17635815*d-1.4e-12*d*d+3.5610*s(1)+0.1208*s(2)-0.0642*s(3)+0.0158*s(4)+0.0252*s(5)-0.0066*s(6)
       -0.0047*s(7)-0.0046*s(8)+0.0028*s(9)+0.0052*s(10)+0.0040*s(11)+0.0019*s(12)-0.0044*s(13))
  return frame(ra, dec, w)


def earth(t):
  d = days(t); T = d/36525
  return frame(-0.641*T, 90-0.557*T, 190.147+360.9856235*d)


def lonlat(F, v):
  b = F @ (v/np.linalg.norm(v))
  return math.degrees(math.atan2(b[1], b[0])) % 360, math.degrees(math.asin(b[2]))


orion, earthv, sunv = vectors('orion'), vectors('earth'), vectors('sun')
start, end = 4*60 + 37.0, 24*60 + 17*60 + 25.0    # entering and leaving the Moon's sphere of influence (NASA's times)
# Sparse enough to ship, dense where the path bends.
keep = [t for t in orion[:, 0] if start - 30 <= t <= end + 30 and (t % 10 == 0)]
idx = {t: r for t, r in zip(orion[:, 0], orion)}
sparse = np.array([idx[t] for t in keep])
err = max(np.linalg.norm(hermite(sparse, r[0]) - r[1:4]) for r in orion if start <= r[0] <= end)
print('interpolated track, worst error %.3f km' % err)

for line in (HZ / 'moonface.txt').read_text().split('$$SOE')[1].split('$$EOE')[0].strip().splitlines()[::3]:
  c = [x.strip() for x in line.split(',')]
  t = (datetime.strptime(c[0], '%Y-%b-%d %H:%M') - T0).total_seconds()/60
  ours = lonlat(moon(t), hermite(sparse, t)); sun = lonlat(moon(t), hermite(sunv, t) )
  print(c[0], 'under Orion: Horizons', c[4], c[5], 'ours %.3f %.3f' % ours, '| under the Sun: Horizons', c[6], c[7], 'ours %.3f %.3f' % sun)

# The moments: angles worked out from the track.
R = 1737.4
def ang(a, b): return math.degrees(math.acos(np.dot(a, b)/np.linalg.norm(a)/np.linalg.norm(b)))
prev = None
for t in np.arange(start, end, 0.1):
  o = hermite(sparse, t); d = np.linalg.norm(o); lim = math.degrees(math.asin(R/d))
  e = hermite(earthv, t) - o; s = hermite(sunv, t) - o
  ea, sa = ang(-o, e), ang(-o, s)
  re, rs = math.degrees(math.asin(6371/np.linalg.norm(e))), math.degrees(math.asin(695700/np.linalg.norm(s)))
  st = {'earth touches': ea < lim + re, 'earth hidden': ea < lim - re, 'sun touches': sa < lim + rs, 'sun hidden': sa < lim - rs}
  if prev and st != prev:
    for k in st:
      if st[k] != prev[k]: print('%02d:%04.1f UTC = %d:%04.1f EDT  %s -> %s   (d %.0f km, Moon %.1f deg across)' % (t//60 % 24, t % 60, (t//60 - 4) % 24, t % 60, k, st[k], d, 2*lim))
  prev = st
ds = [(np.linalg.norm(hermite(sparse, t)), t) for t in np.arange(start, end, 0.1)]; m = min(ds)
print('closest %.1f km from the centre = %.1f km = %.0f miles above the surface at %.1f min' % (m[0], m[0]-R, (m[0]-R)/1.609344, m[1]))
de = [(np.linalg.norm(hermite(earthv, t)-hermite(sparse, t)), t) for t in np.arange(start, end, 0.5)]; m = max(de)
print('farthest from Earth %.1f km = %.0f miles at %.1f min' % (m[0], m[0]/1.609344, m[1]))
rec = next(t for d, t in de if (d - 6371)/1.609344 >= 248655); print("248,655 miles above the Earth at", rec, "; farthest above the Earth %.0f miles" % ((m[0]-6371)/1.609344))

nums = lambda a, n: [round(float(x), n) for x in a]
rows = lambda tab, n, v: [[float(r[0])] + nums(r[1:4], n) + nums(r[4:7], v) for r in tab if start - 400 <= r[0] <= end + 400]
hours = list(range(0, 43))
mags = {'p199': ('Mercury', 0.27), 'p299': ('Venus', -3.90), 'p499': ('Mars', 1.24), 'p599': ('Jupiter', -2.16), 'p699': ('Saturn', 0.93)}
planets = []
for f, (name, mag) in mags.items():
  v = hermite(vectors(f), 1440); planets.append({'name': name, 'mag': mag, 'dir': nums(v/np.linalg.norm(v), 6)})
json.dump({'source': 'JPL Horizons: Artemis II (-1024), Earth, Sun, planets from the Moon\'s centre, ICRF',
           'epoch': '2026-04-06T00:00:00Z', 'start': start, 'end': end,
           'orion': rows(sparse, 2, 6), 'earth': rows(earthv[::4], 1, 5), 'sun': rows(sunv[::3], 0, 4), 'planets': planets,
           'moonFrame': [[h*60] + nums(moon(h*60).flatten(), 7) for h in hours],
           'earthFrame': [[h*60] + nums(earth(h*60).flatten(), 7) for h in hours]}, open(OUT, 'w'), separators=(',', ':'))
print(OUT, OUT.stat().st_size)

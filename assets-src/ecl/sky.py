#!/usr/bin/env python3
"""Where the Sun, Moon, Moon's shadow, planets and stars are, as seen from the Colossi of Memnon on 2 August 2027.

  sky.py EPH_DIR RAW_DIR OUT.json
EPH_DIR: where skyfield keeps JPL's DE421. RAW_DIR: ldem_16.tif (NASA SVS 4720), moon_pa_de421_1900-2050.bpc and
moon_080317.tf (NAIF), bsc5.dat (the Yale Bright Star Catalogue). Needs numpy, scipy, skyfield, pillow.

Times are UT1 from skyfield's delta T (69.1 s in 2027); NASA's 2010 tables used 71.7 s, which moves them 2.6 s.
"""
import json, sys
import numpy as np
from PIL import Image
from scipy.optimize import brentq, minimize_scalar
from skyfield.api import Loader, PlanetaryConstants, Star, wgs84
Image.MAX_IMAGE_PIXELS = None
EPH, RAW, OUT = sys.argv[1:4]
LAT, LON, ELEV = 25.72035, 32.61085, 77.0      # where you stand, 45 m in front of the statues
RS, RM, RE = 695700.0, 1737.4, 6378.137
K = 0.272281                                    # NASA's lunar radius for the umbra: down to the valleys
load = Loader(EPH); ts = load.timescale(builtin=True); eph = load('de421.bsp')
place = wgs84.latlon(LAT, LON, elevation_m=ELEV); obs = eph['earth'] + place
def at(tt): return ts.tt_jd(tt)
def look(name, T): return obs.at(T).observe(eph[name]).apparent()
def enu(p):
    alt, az, d = p.altaz(); a, z = alt.radians, az.radians
    return np.array([np.sin(z) * np.cos(a), np.cos(z) * np.cos(a), np.sin(a)]), d.km
def enu_of(T, ra, dec):      # an apparent direction, true equator of date
    p = obs.at(T).observe(Star(ra_hours=ra, dec_degrees=dec)).apparent(); return enu(p)[0]
def sep(x, k=K):
    T = at(x); s, m = look('sun', T), look('moon', T)
    return s.separation_from(m).radians, np.arcsin(RS / s.distance().km), np.arcsin(k * RE / m.distance().km)
t0 = ts.utc(2027, 8, 2, 10, 5).tt
tm = minimize_scalar(lambda x: sep(x)[0], bracket=(t0 - .01, t0, t0 + .01), tol=1e-13).x
out = lambda x, k=0.2725076: (lambda a: a[0] - a[1] - a[2])(sep(x, k))
inn = lambda x: (lambda a: a[0] - a[2] + a[1])(sep(x))
C = {'C1': brentq(out, tm - .085, tm - .01), 'C2': brentq(inn, tm - .006, tm), 'MAX': tm, 'C3': brentq(inn, tm, tm + .006), 'C4': brentq(out, tm + .01, tm + .085)}
day0 = ts.utc(2027, 8, 2, 0, 0).tt
utc = lambda tt: (tt - day0) * 86400                       # seconds of 2 August UT
res = {'contacts': {}, 'place': [LAT, LON, ELEV]}
for k, x in C.items():
    s, _ = enu(look('sun', at(x)));
    res['contacts'][k] = {'ut': round(utc(x), 1), 'alt': round(float(np.degrees(np.arcsin(s[2]))), 2), 'az': round(float(np.degrees(np.arctan2(s[0], s[1])) % 360), 2)}
    print(k, at(x).utc_strftime('%H:%M:%S'), res['contacts'][k])
a, rs, rm = sep(tm)
print('totality', (C['C3'] - C['C2']) * 86400, 'magnitude', (rm + rs - a) / 2 / rs, 'ratio', rm / rs)

# ---- every 30 s: the Sun's direction, celestial north there, the Moon's centre (Sun's radii, east and north), the two
# radii's ratio, and the shadow's axis, east and north of you (km)
rows = []
half = 100 * 60; step = 30
for q in range(-half, half + 1, step):
    x = tm + q / 86400; T = at(x)
    s, ds = enu(look('sun', T)); m, dm = enu(look('moon', T))
    ra, dec, _ = look('sun', T).radec('date')
    # celestial north at the Sun: towards the pole
    la = np.radians(LAT); pole = np.array([0, np.cos(la), np.sin(la)])
    n = pole - s * (pole @ s); n /= np.linalg.norm(n); e = np.cross(n, s)          # east on the sky: n x s
    rsun = np.arcsin(RS / ds); d = m - s * (m @ s)
    # the axis of the shadow: from the Sun's centre through the Moon's
    S, M = s * ds, m * dm; u = (M - S) / np.linalg.norm(M - S); ax = M - u * (M @ u)
    rows.append([*s, *n, d @ e / rsun, d @ n / rsun, np.arcsin(RM / dm) / rsun, ax[0], ax[1]])
rows = np.array(rows)
# which way is east: the Moon moves eastward over the Sun
print('moon x, first and last', rows[0, 6], rows[-1, 6], 'shadow axis km, first, middle, last', rows[0, 9:], rows[len(rows) // 2, 9:], rows[-1, 9:])
res['table'] = {'t0': round(utc(tm) - half, 2), 'step': step, 'rows': [[round(float(v), 6) if i < 9 else round(float(v), 2) for i, v in enumerate(r)] for r in rows]}
res['sunRadius'] = float(np.degrees(np.arcsin(RS / look('sun', at(tm)).distance().km)))
# umbra and penumbra radii here (km), perpendicular to the axis
T = at(tm); ds, dm = look('sun', T).distance().km, look('moon', T).distance().km
D = ds - dm
res['umbra'] = round(K * RE - dm * (RS - K * RE) / D, 2) ; res['penumbra'] = round(K * RE + dm * (RS + K * RE) / D, 1)
print('umbra radius', res['umbra'], 'penumbra', res['penumbra'])

# ---- the Sun's north pole: position angle (Meeus 29)
jd = tm; th = np.radians((jd - 2398220) * 360 / 25.38); I = np.radians(7.25); Kn = np.radians(73.6667 + 1.3958333 * (jd - 2396758) / 36525)
Tc = (jd - 2451545) / 36525; Ms = np.radians(357.52911 + 35999.05029 * Tc); L0 = 280.46646 + 36000.76983 * Tc
lam = np.radians(L0 + 1.914602 * np.sin(Ms) + .019993 * np.sin(2 * Ms) - .00569); eps = np.radians(23.4393 - .013 * Tc)
xx = np.arctan(-np.cos(lam) * np.tan(eps)); yy = np.arctan(-np.cos(lam - Kn) * np.tan(I))
res['sunPole'] = round(float(np.degrees(xx + yy)), 2); print('P angle', res['sunPole'], 'B0', np.degrees(np.arcsin(np.sin(lam - Kn) * np.sin(I))))

# ---- the Moon's edge from LOLA, at the libration of that moment: for each position angle (from celestial north through
# east), how far the skyline stands above or below 1737.4 km, in Moon's radii
pc = PlanetaryConstants(); pc.read_text(open(f'{RAW}/moon_080317.tf', 'rb')); pc.read_binary(open(f'{RAW}/moon_pa_de421_1900-2050.bpc', 'rb'))
frame = pc.build_frame_named('MOON_ME_DE421')
H = np.asarray(Image.open(f'{RAW}/ldem_16.tif')).astype(np.float64); h, w = H.shape; H = (H - 20000) * .5 / 1000    # km over 1737.4
print('ldem', H.shape, H.min(), H.max())
mo = look('moon', T); ra, dec, _ = mo.radec(); toM = np.array([np.cos(dec.radians) * np.cos(ra.radians), np.cos(dec.radians) * np.sin(ra.radians), np.sin(dec.radians)])
Rf = frame.rotation_at(T); out_ = -toM                                   # from the Moon towards you, ICRF
nn = np.array([0, 0, 1.]) - toM * toM[2]; nn /= np.linalg.norm(nn); ee = np.cross(nn, toM)
ee = -np.cross(toM, nn) if np.cross(nn, toM) @ np.array([-np.sin(ra.radians), np.cos(ra.radians), 0]) < 0 else ee
PA = np.radians(np.arange(1440) * .25); prof = np.full(1440, -9.)
for b in np.radians(np.linspace(-5, 5, 161)):
    P = (np.cos(b) * (np.cos(PA)[:, None] * nn + np.sin(PA)[:, None] * ee) + np.sin(b) * out_) @ Rf.T
    la, lo = np.arcsin(np.clip(P[:, 2], -1, 1)), np.arctan2(P[:, 1], P[:, 0])
    yy = np.clip((.5 - la / np.pi) * h - .5, 0, h - 1.001); xx = (lo / 2 / np.pi + .5) * w - .5     # the map is centred on longitude 0
    i, j = np.floor(yy).astype(int), np.floor(xx).astype(int); a, c = yy - i, xx - j
    z = (H[i, j % w] * (1 - c) + H[i, (j + 1) % w] * c) * (1 - a) + (H[i + 1, j % w] * (1 - c) + H[i + 1, (j + 1) % w] * c) * a
    r = (RM + z) * np.cos(b - 0) ; prof = np.maximum(prof, r - RM)
print('limb km', prof.min(), prof.mean(), prof.max()); res['limb'] = [round(float(v) / RM * 1e5) for v in prof]    # 1e-5 of the Moon's radius

# ---- planets, with their magnitudes, and the stars brighter than 2.6
from skyfield.magnitudelib import planetary_magnitude
objs = []
for n, b in (('Mercury', 'mercury'), ('Venus', 'venus'), ('Mars', 'mars'), ('Jupiter', 'jupiter barycenter'), ('Saturn', 'saturn barycenter')):
    d, _ = enu(look(b, T))
    try: mag = float(planetary_magnitude(obs.at(T).observe(eph[b])))
    except Exception as ex: mag = None; print(n, ex)
    objs.append([n, *[round(float(v), 5) for v in d], round(mag, 2), 0.7]); s, _ = enu(look('sun', T))
    print(n, 'alt %.1f az %.1f' % (np.degrees(np.arcsin(d[2])), np.degrees(np.arctan2(d[0], d[1])) % 360), 'mag', mag, 'from Sun %.1f' % np.degrees(np.arccos(d @ s)))
NAMES = {'Alp CMi': 'Procyon', 'Alp CMa': 'Sirius', 'Bet Ori': 'Rigel', 'Alp Ori': 'Betelgeuse', 'Alp Leo': 'Regulus', 'Alp Vir': 'Spica', 'Alp Boo': 'Arcturus', 'Bet Gem': 'Pollux', 'Alp Gem': 'Castor', 'Alp Aur': 'Capella', 'Alp Tau': 'Aldebaran', 'Alp Car': 'Canopus', 'Alp UMa': 'Dubhe', 'Alp Hya': 'Alphard', 'Bet Leo': 'Denebola'}
for line in open(f'{RAW}/bsc5.dat', encoding='latin1'):
    try: mag = float(line[102:107]); ra = int(line[75:77]) + int(line[77:79]) / 60 + float(line[79:83]) / 3600; dec = (int(line[84:86]) + int(line[86:88]) / 60 + int(line[88:90]) / 3600) * (-1 if line[83] == '-' else 1)
    except ValueError: continue
    if mag > 3.2: continue
    d = enu_of(T, ra, dec)
    if d[2] < .03: continue
    key = line[7:14]; nm = ' '.join((''.join(c for c in key[:3] if c.isalpha()) + ' ' + key[-3:]).split())
    bv = float(line[109:114]) if line[109:114].strip() else 0.5
    objs.append([NAMES.get(nm, ''), *[round(float(v), 5) for v in d], mag, round(bv, 2)])
res['lights'] = objs; print(len(objs), [o[0] for o in objs if o[0]])
json.dump(res, open(OUT, 'w'), separators=(',', ':'))

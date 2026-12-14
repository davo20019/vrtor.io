"""Jerusalem (/jerusalem): the sun, moon, planets and stars over Jerusalem for each stop of the visit.

Ephemeris: JPL DE422 (public domain), only AD 30 to 34, cut out with
  python -m jplephem excerpt 0030/1/1 0034/12/31 https://ssd.jpl.nasa.gov/ftp/eph/planets/bsp/de422.bsp raw/de422_0030.bsp
Stars: the Hipparcos catalogue (ESA 1997), V <= 5.2, through skyfield (precession, proper motion to AD 33).
Time: skyfield's Delta T (Morrison, Stephenson et al.), about 2.8 h in AD 33. Dates are Julian calendar.
Local time is local mean time at 35.2353 E (UT + 2 h 20 m 56 s).

The lunar eclipse of 3 April AD 33: the moon's centre's distance from the axis of the earth's shadow, and the umbra's
radius (Danjon's 1/85 enlargement), at each moment; the app shades the part of the disc inside it.

Usage: python sky_ephemeris.py raw/de422_0030.bsp raw/heasarc_hipparcos.tdat.gz > ../../apps/jerusalem/public/site/sky.json
"""
import json, math, sys
import numpy as np
from skyfield.api import load, wgs84, Star, GREGORIAN_START

LAT, LON, ELEV = 31.7780, 35.2353, 740.0
LMT = LON / 15.0  # hours ahead of UT
# deg: what the moon must clear seen from the top of the rock of Golgotha at az ~98. The Mount of Olives' ridge is at
# 1.28 (prepare_terrain.py), but the Second Wall (est. 9 m, about 150 m east) stands to about 2.0, so 2.26 is used.
RIDGE = float(sys.argv[3]) if len(sys.argv) > 3 else 2.26

eph = load(sys.argv[1])
ts = load.timescale()
ts.julian_calendar_cutoff = GREGORIAN_START
earth, sun, moon = eph['earth'], eph['sun'], eph['moon']
here = earth + wgs84.latlon(LAT, LON, elevation_m=ELEV)

def load_hip(path):
    """HEASARC's copy of the Hipparcos main catalogue (heasarc_hipparcos.tdat.gz), V <= 5.2."""
    import gzip, pandas as pd
    rows, on, cols = [], False, None
    with gzip.open(path, 'rt') as f:
        for line in f:
            if line.startswith('line[1]'): cols = line.split('=', 1)[1].split()
            if line.startswith('<DATA>'): on = True; continue
            if not on or line.startswith('<END>'): continue
            v = line.rstrip('\n').split('|'); r = dict(zip(cols, v))
            try:
                if float(r['vmag']) > 5.2: continue
                rows.append((float(r['ra']), float(r['dec']), float(r['pm_ra'] or 0), float(r['pm_dec'] or 0), float(r['parallax'] or 0), float(r['vmag'])))
            except ValueError: pass
    df = pd.DataFrame(rows, columns=['ra_degrees', 'dec_degrees', 'ra_mas_per_year', 'dec_mas_per_year', 'parallax_mas', 'magnitude'])
    df['epoch_year'] = 1991.25
    df['ra_hours'] = df['ra_degrees'] / 15.0
    return df
stars = load_hip(sys.argv[2])
star = Star.from_dataframe(stars)

# The stops: (key, year, month, day, local mean hour) on the Julian calendar.
STOPS = [
    ('palm', 33, 3, 29, 16.0),        # Sunday afternoon, Luke 19:37-44
    ('temple', 33, 3, 30, 10.0),      # Monday morning, Mark 11:15-17
    ('siloam', 33, 3, 30, 8.5),       # a morning of the feast on the Pilgrimage Road
    ('upper', 33, 4, 2, 20.5),        # Thursday night, Mark 14
    ('gethsemane', 33, 4, 2, 23.5),   # Thursday night, Luke 22:39-46
    ('burial', 33, 4, 3, None),       # Friday at moonrise over the Mount of Olives (computed below)
    ('dawn', 33, 4, 5, None),         # Sunday, just before sunrise (computed)
]

def t_at(y, m, d, h):
    ut = h - LMT
    return ts.ut1(y, m, d, ut)

def altaz(body, t):
    a = here.at(t).observe(body).apparent()
    alt, az, dist = a.altaz(temperature_C=12.0, pressure_mbar=925.0)  # refraction for 740 m, a spring evening
    return alt.degrees, az.degrees, dist.km

def event(y, m, d, body, alt_deg, rising, h0, h1):
    """Local hour (bisection) when body's apparent altitude crosses alt_deg."""
    lo, hi = h0, h1
    f = lambda h: altaz(body, t_at(y, m, d, h))[0] - alt_deg
    flo = f(lo)
    for _ in range(40):
        mid = (lo + hi) / 2
        if (f(mid) > 0) == (flo > 0): lo, flo = mid, f(mid)
        else: hi = mid
    return (lo + hi) / 2

def eclipse(t):
    """Umbral geometry seen from the earth's centre, in degrees: moon centre to shadow axis, umbra radius, moon radius."""
    e = earth.at(t)
    s = e.observe(sun).apparent(); mo = e.observe(moon).apparent()
    anti = -s.position.km
    sep = mo.separation_from(e.observe(sun).apparent()).degrees
    d_axis = 180.0 - sep
    ds, dm = s.distance().km, mo.distance().km
    pi_m = math.degrees(math.asin(6378.137 / dm)); pi_s = math.degrees(math.asin(6378.137 / ds))
    s_s = math.degrees(math.asin(696000 / ds)); s_m = math.degrees(math.asin(1737.4 / dm))
    umbra = (pi_m + pi_s - s_s) * (1 + 1 / 85)
    penumbra = (pi_m + pi_s + s_s) * (1 + 1 / 85)
    # Position angle (from celestial north through east) of the shadow's centre as seen from the moon's centre.
    ra_m, dec_m, _ = mo.radec('date'); ra_s, dec_s, _ = s.radec('date')
    a1, d1 = ra_m.radians, dec_m.radians
    a2, d2 = ra_s.radians + math.pi, -dec_s.radians
    pa = math.degrees(math.atan2(math.cos(d2) * math.sin(a2 - a1), math.sin(d2) * math.cos(d1) - math.cos(d2) * math.sin(d1) * math.cos(a2 - a1))) % 360
    return d_axis, umbra, penumbra, s_m, pa

def illum(t):
    """Moon phase seen from here: fraction lit, and the position angle of the bright limb's midpoint (deg east of north)."""
    o = here.at(t)
    m = o.observe(moon).apparent(); s = o.observe(sun).apparent()
    ra_m, dec_m, _ = m.radec('date'); ra_s, dec_s, _ = s.radec('date')
    a1, d1, a2, d2 = ra_m.radians, dec_m.radians, ra_s.radians, dec_s.radians
    pa = math.degrees(math.atan2(math.cos(d2) * math.sin(a2 - a1), math.sin(d2) * math.cos(d1) - math.cos(d2) * math.sin(d1) * math.cos(a2 - a1))) % 360
    elong = m.separation_from(s).radians
    k = (1 - math.cos(elong)) / 2  # lit fraction (phase angle taken as pi - elongation)
    return k, pa

def parallactic(t):
    """Parallactic angle of the moon (deg): turns the sky's north at the moon into the local vertical."""
    o = here.at(t); m = o.observe(moon).apparent()
    ha, dec, _ = m.hadec()
    H, d, phi = ha.radians, dec.radians, math.radians(LAT)
    return math.degrees(math.atan2(math.sin(H), math.tan(phi) * math.cos(d) - math.sin(d) * math.cos(H)))

out = {'source': 'JPL DE422; Hipparcos; skyfield; Julian calendar; local mean time UT+2:20:56', 'stops': {}}
for key, y, m, d, h in STOPS:
    note = ''
    if key == 'burial':
        sunset = event(y, m, d, sun, -0.267, False, 17.0, 19.5)  # upper limb on the sea-level horizon (refracted)
        moonrise = event(y, m, d, moon, -0.25, True, 17.0, 19.5)  # upper limb on the horizon (topocentric, refracted)
        # The moon over the Mount of Olives' ridge from Golgotha: the ridge's elevation in the moon's direction, from the
        # terrain (prepare_terrain.py prints it); altitudes here are refracted.
        ridge = event(y, m, d, moon, RIDGE - 0.26, True, 17.0, 20.0)  # upper limb at the ridge
        h = ridge
        note = f'sunset {sunset:.3f} h, moonrise {moonrise:.3f} h, the moon clears the Second Wall (seen from the rock) at {ridge:.3f} h (LMT)'
    if key == 'dawn':
        sunrise = event(y, m, d, sun, -0.267, True, 4.5, 6.5)
        h = sunrise - 12 / 60
        note = f'sunrise {sunrise:.3f} h LMT'
    t = t_at(y, m, d, h)
    sa = altaz(sun, t); ma = altaz(moon, t)
    k, pa = illum(t); q = parallactic(t)
    dax, umb, pen, sm, spa = eclipse(t)
    o = here.at(t)
    planets = {}
    for name, body in [('venus', eph['venus']), ('mars', eph['mars barycenter']), ('jupiter', eph['jupiter barycenter']), ('saturn', eph['saturn barycenter'])]:
        a = o.observe(body).apparent(); alt, az, _ = a.altaz(); planets[name] = [round(alt.degrees, 2), round(az.degrees, 2)]
    alt, az, _ = o.observe(star).apparent().altaz()
    vis = alt.degrees > -1
    st = np.stack([alt.degrees[vis], az.degrees[vis], stars['magnitude'].values[vis]], 1)
    out['stops'][key] = {
        'date': f'AD {y}-{m:02d}-{d:02d} (Julian)', 'hour': round(h, 4), 'ut': round((h - LMT) % 24, 4), 'tt': t.tt_strftime('%Y-%m-%d %H:%M:%S TT'),
        'sun': [round(sa[0], 3), round(sa[1], 3)], 'moon': [round(ma[0], 3), round(ma[1], 3)],
        'moonLit': round(k, 4), 'moonLimbPA': round(pa, 2), 'moonParallactic': round(q, 2),
        'eclipse': {'axis': round(dax, 4), 'umbra': round(umb, 4), 'penumbra': round(pen, 4), 'moonRadius': round(sm, 4), 'shadowPA': round(spa, 2)},
        'planets': planets, 'note': note,
        'stars': [[round(a, 2), round(b, 2), round(c, 2)] for a, b, c in st] if sa[0] < -2 else [],
    }
    print(key, out['stops'][key]['tt'], 'sun', out['stops'][key]['sun'], 'moon', out['stops'][key]['moon'], 'lit', round(k, 3),
          'axis', round(dax, 3), 'umbra', round(umb, 3), 'r', round(sm, 3), note, file=sys.stderr)

# The eclipse over the whole evening of 3 April (for the text): magnitude by time.
for hh in np.arange(16.0, 20.01, 0.25):
    t = t_at(33, 4, 3, hh); dax, umb, pen, sm, spa = eclipse(t); ma = altaz(moon, t)
    mag = (umb + sm - dax) / (2 * sm)
    print(f'  {hh:5.2f} LMT  umbral magnitude {mag:6.3f}  moon alt {ma[0]:6.2f} az {ma[1]:6.1f}', file=sys.stderr)
json.dump(out, sys.stdout, separators=(',', ':'))

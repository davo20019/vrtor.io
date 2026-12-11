"""Where the Sun and Earth stood in the sky of Taurus-Littrow, and how the Earth was turned, at the moment each stop shows.

Positions: JPL-class series in astropy (ERFA). The Moon's orientation: IAU 2015 (Archinal et al. 2018) with its E1..E13 terms.
    python sky.py          prints the table and writes sky.json
"""
import json
import math
import numpy as np
from astropy.time import Time
from astropy.coordinates import get_body_barycentric, get_body

R = math.pi / 180
# UT. Ground elapsed times are the Apollo Lunar Surface Journal's; 1972 Dec 7 05:33 UT launch, less the 2 h 40 m the clocks were
# put forward in flight, so GET 0 = 02:53 UT.
WHEN = {
    'lm': '1972-12-12 01:25:00',      # EVA 1: the flag is up, the Rover is out (GET 118:30)
    'alsep': '1972-12-12 04:45:00',   # EVA 1: the experiments are out (GET 121:50)
    'shorty': '1972-12-13 04:25:00',  # EVA 2: the orange soil (GET 145:30)
    'st6': '1972-12-14 00:05:00',     # EVA 3: the split boulder (GET 165:10)
}
SITE = {'lm': (20.19091, 30.77168), 'alsep': (20.19209, 30.76492), 'shorty': (20.21532, 30.62427), 'st6': (20.28993, 30.79997)}


def moon_axes(t):
    """Rows: the Moon's body axes (x to 0 deg, z to the north pole) in ICRF."""
    d = t.tdb.jd - 2451545.0
    T = d / 36525
    E = [125.045 - 0.0529921 * d, 250.089 - 0.1059842 * d, 260.008 + 13.0120009 * d, 176.625 + 13.3407154 * d, 357.529 + 0.9856003 * d,
         311.589 + 26.4057084 * d, 134.963 + 13.0649930 * d, 276.617 + 0.3287146 * d, 34.226 + 1.7484877 * d, 15.134 - 0.1589763 * d,
         119.743 + 0.0036096 * d, 239.961 + 0.1643573 * d, 25.053 + 12.9590088 * d]
    s = [math.sin(e * R) for e in E]
    c = [math.cos(e * R) for e in E]
    a = 269.9949 + 0.0031 * T - 3.8787 * s[0] - 0.1204 * s[1] + 0.0700 * s[2] - 0.0172 * s[3] + 0.0072 * s[5] - 0.0052 * s[9] + 0.0043 * s[12]
    b = 66.5392 + 0.0130 * T + 1.5419 * c[0] + 0.0239 * c[1] - 0.0278 * c[2] + 0.0068 * c[3] - 0.0029 * c[5] + 0.0009 * c[6] + 0.0008 * c[9] - 0.0009 * c[12]
    W = (38.3213 + 13.17635815 * d - 1.4e-12 * d * d + 3.5610 * s[0] + 0.1208 * s[1] - 0.0642 * s[2] + 0.0158 * s[3] + 0.0252 * s[4] - 0.0066 * s[5]
         - 0.0047 * s[6] - 0.0046 * s[7] + 0.0028 * s[8] + 0.0052 * s[9] + 0.0040 * s[10] + 0.0019 * s[11] - 0.0044 * s[12])
    return body(a, b, W)


def body(a, b, W):
    a, b, W = a * R, b * R, W * R
    z = np.array([math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)])
    q = np.array([-math.sin(a), math.cos(a), 0])
    p = np.cross(z, q)
    return np.array([q * math.cos(W) + p * math.sin(W), p * math.cos(W) - q * math.sin(W), z])


out = {}
for name, when in WHEN.items():
    t = Time(when, scale='utc')
    pos = {b: get_body_barycentric(b, t).xyz.to_value('km') for b in ('sun', 'moon', 'earth')}
    M = moon_axes(t)
    sun, earth = M @ (pos['sun'] - pos['moon']), M @ (pos['earth'] - pos['moon'])
    la, lo = SITE[name][0] * R, SITE[name][1] * R
    up = np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])
    east = np.array([-math.sin(lo), math.cos(lo), 0])
    north = np.cross(up, east)
    here = up * 1734.77

    def look(v):
        d = v - here
        n = d / np.linalg.norm(d)
        x, y, z = n @ east, n @ up, n @ north
        return [float(x), float(y), float(z)], math.degrees(math.asin(y)), math.degrees(math.atan2(x, z)) % 360, float(np.linalg.norm(d))

    s, sel, saz, _ = look(sun)
    e, eel, eaz, ed = look(earth)
    # The Earth's own axes, seen in the site's frame (x east, y up, z north): for placing its map.
    gmst = t.sidereal_time('mean', 'greenwich').deg
    G = body(0, 90, 0)
    th = gmst * R
    G = np.array([[math.cos(th), math.sin(th), 0], [-math.sin(th), math.cos(th), 0], [0, 0, 1]])
    S = np.array([east, up, north])
    axes = (S @ M @ G.T).T   # rows: Earth's x, y, z axes in the site's frame
    sub = G @ (pos['moon'] - pos['earth'])
    sublon, sublat = math.degrees(math.atan2(sub[1], sub[0])), math.degrees(math.asin(sub[2] / np.linalg.norm(sub)))
    phase = math.degrees(math.acos(np.dot((pos['sun'] - pos['earth']) / np.linalg.norm(pos['sun'] - pos['earth']), (pos['moon'] - pos['earth']) / np.linalg.norm(pos['moon'] - pos['earth']))))
    out[name] = {'when': when, 'sun': s, 'sunEl': round(sel, 3), 'sunAz': round(saz, 3), 'earth': e, 'earthEl': round(eel, 3), 'earthAz': round(eaz, 3),
                 'earthKm': round(ed), 'earthDeg': round(math.degrees(2 * math.asin(6371 / ed)), 3), 'earthAxes': axes.round(6).tolist(), 'subMoon': [round(sublat, 2), round(sublon, 2)], 'earthLit': round((1 + math.cos(phase * R)) / 2, 3)}
    print(name, {k: v for k, v in out[name].items() if k not in ('earthAxes', 'sun', 'earth')})
json.dump(out, open(__file__.replace('sky.py', 'sky.json'), 'w'), indent=1)

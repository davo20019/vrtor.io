"""Jerusalem (/jerusalem): the ground of Jerusalem in spring AD 33, as height grids.

Source: Copernicus GLO-30 DSM (ESA, (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided
under COPERNICUS by the European Union and ESA; free to use with this credit). Tiles N31E034, N31E035, N32E034,
N32E035 from https://copernicus-dem-30m.s3.amazonaws.com/ into raw/dem/. Pixel-is-point: pixel (i, j) of tile NaaEbbb
is centred on lat aa+1 - i/3600, lon bbb + j/3600.

The DSM is a surface model (roofs and trees), so near the city it is opened (a 75 m minimum then maximum filter takes
away buildings and trees and leaves the hills) and then put back to first-century levels where archaeology gives them
(LEVELS below; metres above sea level, with the sources). Between those points the correction is spread with a
Gaussian weight of 110 m, so the shape of the hills between them is still the DSM's.

The Kidron's bed in AD 33 was deeper and further west than today's (Warren: at the Temple's SE corner the rock bed is
11.6 m below today's bed, 9 m west); the bed's line is cut back here along today's thalweg (the lowest line of the
opened DSM), tapering to 3 m at Gethsemane and 5 m at Bir Ayyub.

The Dead Sea: water plane at -395 m (its Roman-period level, Bookman et al. 2004, Geol. Soc. Am. Bull. 116; today
about -435 m); the app draws it.

Frame: x east, z north, metres; origin on the Holy of Holies (lat 31.7780290, lon 35.2352942: the Rock, after
Ritmeyer), sphere R 6371008.8. Grids are vertex grids: sample (row i, col j) at x = cx - E/2 + j*E/(N-1),
z = cz - E/2 + i*E/(N-1), row 0 south. near-height.bin: Uint16, h = 400 + v * 0.05. far-height.bin: Float32.

Usage: python prepare_terrain.py <raw/dem dir>   (writes apps/jerusalem/public/site/{near,far}.json + .bin)
"""
import glob, json, math, os, sys
import numpy as np
import tifffile
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../apps/jerusalem/public/site')
LAT0, LON0, R = 31.7780290, 35.2352942, 6371008.8
COS0 = math.cos(math.radians(LAT0))
K = math.pi / 180 * R


def xz(lat, lon):
    return ((lon - LON0) * COS0 * K, (lat - LAT0) * K)


def ll(x, z):
    return (LAT0 + z / K, LON0 + x / (COS0 * K))


# ------------------------------------------------------------------------------------------------ the DSM mosaic
def mosaic(raw):
    lat_top, lon_left, n = 33.0, 34.0, 3600
    M = np.full((2 * n, 2 * n), np.nan, np.float32)
    for f in glob.glob(os.path.join(raw, 'Copernicus_DSM_COG_10_N*_DEM.tif')):
        b = os.path.basename(f).split('_')
        la, lo = int(b[4][1:]), int(b[6][1:])
        a = tifffile.imread(f).astype(np.float32)
        r0 = int(round((lat_top - (la + 1)) * n)); c0 = int(round((lo - lon_left) * n))
        M[r0:r0 + n, c0:c0 + n] = a
    return M, lat_top, lon_left, n


def sampler(M, lat_top, lon_left, n):
    def at(x, z, order=3):
        lat, lon = ll(x, z)
        i = (lat_top - lat) * n; j = (lon - lon_left) * n
        return ndimage.map_coordinates(M, [i, j], order=order, mode='nearest')
    return at


# ------------------------------------------------------------------------------------------------ AD 33 levels
# [lat, lon, level a.s.l., weight radius m, source]. Positions are OSM (api.openstreetmap.org) unless noted.
LEVELS = [
    # The Herodian street along the Western Wall and round the SW corner (Warren, SWP Jerusalem 1884; IAA 2009).
    (31.77582, 35.23448, 714.8, 60, 'street under Robinson\'s Arch, Warren'),
    (31.77560, 35.23455, 716.3, 50, 'street at the SW corner, Warren'),
    (31.77650, 35.23425, 717.2, 60, 'street at Barclay\'s Gate'),
    (31.77707, 35.23420, 718.4, 60, 'street under Wilson\'s Arch (Bahat)'),
    # The plaza along the south wall at the Huldah Gates' sills, and the foot of the southern steps.
    (31.77575, 35.23560, 725.4, 30, 'Double Gate sill / south plaza, Warren (Caspi 725.9)'),
    (31.77589, 35.23640, 725.4, 30, 'Triple Gate sill / south plaza'),
    (31.77525, 35.23560, 718.7, 35, 'foot of the southern steps (725.4 less the 6.7 m rise)'),
    # The Temple Mount's SE corner: rock 694.3-694.9 (Warren); the slope to the Kidron.
    (31.77595, 35.23770, 694.6, 40, 'rock at the SE corner, Warren'),
    # The Tyropoeon south of the Temple, the Lower City's spine; the Pilgrimage Road climbs from Siloam
    # (about 634 at the pool's north steps) to 716 at the SW corner, about 600 m.
    (31.77420, 35.23435, 700.0, 45, 'Tyropoeon street, interpolated along the Pilgrimage Road'),
    (31.77270, 35.23460, 680.0, 45, 'Pilgrimage Road, interpolated'),
    (31.77140, 35.23470, 655.0, 45, 'Pilgrimage Road, interpolated'),
    (31.77072, 35.23466, 634.0, 35, 'NW end of the Siloam pool\'s north steps (Reich and Shukron; today 637-641 under 4-5 m of silt)'),
    (31.77020, 35.23500, 630.5, 30, 'Siloam pool floor level round the pool'),
    # The pool's edges: its stepped sides rise to about 634-636 all round (Reich and Shukron 2005-2011); the hill
    # beyond its west side is the Western Hill's foot, built up by later fill.
    (31.77068, 35.23466, 635.0, 16, 'Siloam pool NW corner, top step (est. from the excavated steps)'),
    (31.77025, 35.23458, 636.0, 16, 'Siloam pool west side, top step (est.)'),
    (31.77056, 35.23490, 634.5, 16, 'Siloam pool north side, top step'),
    (31.77084, 35.23477, 636.0, 16, 'street north of the pool, where the Pilgrimage Road begins'),
    (31.77324, 35.23683, 636.0, 30, 'Gihon spring (634.65 to 636)'),
    # The Upper City: Herodian floors 3 to 7 m under today's (Avigad; Geva).
    (31.77559, 35.23270, 757.0, 70, 'Burnt House, about 6 m under today'),
    (31.77520, 35.23214, 760.0, 70, 'Herodian Quarter (Wohl Museum)'),
    (31.77380, 35.23120, 763.0, 90, 'Upper City south, interpolated'),
    (31.77195, 35.22926, 762.0, 90, 'Mount Zion (Cenacle), interpolated'),
    # Herod's palace podium (Kishle, Armenian Garden): about 770.
    (31.77480, 35.22870, 770.0, 90, 'Herod\'s palace (Kishle: podium walls 3 m under the building floor)'),
    (31.77640, 35.22844, 771.0, 50, 'Phasael base (David\'s Tower)'),
    # Golgotha's quarry: floor 743.7 under St Vartan, rising about 15 m west and 18 m north (Corbo; Gibson and Taylor;
    # Kelley 2019); the tomb's floor 753.3; the cliff above it about 757.
    (31.77838, 35.22975, 744.5, 35, 'quarry floor by Golgotha'),
    (31.77790, 35.22990, 744.0, 35, 'quarry floor south'),
    (31.77880, 35.22990, 750.0, 45, 'quarry rising north'),
    (31.77846, 35.22930, 755.0, 25, 'garden and tomb terrace west of the quarry (tomb floor 753.3)'),
    # East of Golgotha the quarry goes on under the Church of the Redeemer (bedrock about 14 m under its floor,
    # Vriezen's dig 1970-74), and the ground falls east toward the Tyropoeon; today's Muristan is built-up fill.
    (31.77778, 35.23047, 746.0, 30, 'quarry under the Church of the Redeemer (est. from Vriezen)'),
    (31.77800, 35.23110, 749.0, 35, 'Muristan, the Second Wall line (est.)'),
    (31.77880, 35.23180, 747.0, 40, 'east of the Second Wall toward the Tyropoeon (est.)'),
    (31.77846, 35.22900, 758.0, 30, 'ground above the tombs'),
    # The Antonia's rock: 749.8 (Warren).
    (31.78015, 35.23400, 749.8, 35, 'Antonia rock, Warren'),
    # Bethesda: the ground round the pools.
    (31.78148, 35.23598, 735.0, 60, 'Bethesda, ground round the pools (estimated)'),
    # Gethsemane, the Kidron's east side (little changed): Church of All Nations about 698-706 today.
    (31.77930, 35.23977, 697.0, 40, 'Gethsemane, the grove (Church of All Nations area)'),
]

# The Kidron's thalweg points (lat, lon, depth to cut in metres), north to south.
KIDRON = [(31.7835, 35.2395, 2.0), (31.7800, 35.2392, 3.0), (31.7775, 35.2385, 8.0), (31.7760, 35.2381, 11.6),
          (31.7735, 35.2375, 9.0), (31.7710, 35.2365, 6.0), (31.7685, 35.2358, 5.0), (31.7660, 35.2352, 2.0)]


def main(raw):
    M, lat_top, lon_left, n = mosaic(raw)
    at = sampler(M, lat_top, lon_left, n)
    os.makedirs(OUT, exist_ok=True)

    # ------------------------------------------------------------------ far: 60 km square, 200 m
    E, N = 60000.0, 301
    g = np.linspace(-E / 2, E / 2, N)
    X, Z = np.meshgrid(g, g)
    far = at(X.ravel(), Z.ravel(), order=1).reshape(N, N).astype(np.float32)
    far = np.nan_to_num(far, nan=0.0)
    far.tofile(os.path.join(OUT, 'far-height.bin'))
    json.dump({'extent': E, 'resolution': N, 'centre': [0, 0], 'deadSea': -395}, open(os.path.join(OUT, 'far.json'), 'w'))

    # ------------------------------------------------------------------ near: 3.6 km square, 4 m
    CX, CZ, E2, N2 = 300.0, -200.0, 3600.0, 901
    gx = np.linspace(CX - E2 / 2, CX + E2 / 2, N2); gz = np.linspace(CZ - E2 / 2, CZ + E2 / 2, N2)
    X, Z = np.meshgrid(gx, gz)
    dsm = at(X.ravel(), Z.ravel(), order=3).reshape(N2, N2)
    step = E2 / (N2 - 1)
    w = int(round(75 / step)) | 1
    opened = ndimage.grey_opening(dsm, size=(w, w))
    opened = ndimage.gaussian_filter(opened, 12 / step)
    # Keep the open slopes as they are where the DSM and the opening agree (bare hills): blend by how much was removed.
    removed = dsm - opened
    bare = np.clip(1 - removed / 3.0, 0, 1)
    base = opened * (1 - bare) + ndimage.gaussian_filter(dsm, 6 / step) * bare

    # The Kidron's bed, cut back.
    lines = [(*xz(a, b), d) for a, b, d in KIDRON]
    cut = np.zeros_like(base)
    for (x0, z0, d0), (x1, z1, d1) in zip(lines, lines[1:]):
        L = math.hypot(x1 - x0, z1 - z0)
        for t in np.linspace(0, 1, int(L / 4) + 1):
            x = x0 + (x1 - x0) * t; z = z0 + (z1 - z0) * t; d = d0 + (d1 - d0) * t
            r2 = (X - x) ** 2 + (Z - z) ** 2
            cut = np.maximum(cut, d * np.exp(-r2 / (2 * 22.0 ** 2)))
    base = base - cut

    # First-century levels: spread each point's correction with its own radius.
    num = np.zeros_like(base); den = np.full_like(base, 1e-6)
    report = []
    for lat, lon, h, r, src in LEVELS:
        x, z = xz(lat, lon)
        here = float(ndimage.map_coordinates(base, [[(z - gz[0]) / step], [(x - gx[0]) / step]], order=1)[0])
        wgt = np.exp(-((X - x) ** 2 + (Z - z) ** 2) / (2 * r ** 2))
        num += wgt * (h - here); den += wgt
        report.append((src, round(x, 1), round(z, 1), round(here, 1), h))
    corr = num / np.maximum(den, 1.0) * np.clip(den, 0, 1)
    h33 = base + corr

    # Under the Temple platform (its own floor is drawn), keep the ground below the court.
    plat = [xz(31.7756683, 35.2346228), xz(31.7760818, 35.2375555), xz(31.7802965, 35.2370561), xz(31.7800306, 35.2336977)]
    from matplotlib.path import Path
    inside = Path(plat).contains_points(np.c_[X.ravel(), Z.ravel()]).reshape(N2, N2)
    h33 = np.where(inside, np.minimum(h33, 736.0), h33)

    v = np.clip(np.round((h33 - 400) / 0.05), 0, 65535).astype(np.uint16)
    v.tofile(os.path.join(OUT, 'near-height.bin'))
    json.dump({'extent': E2, 'resolution': N2, 'centre': [CX, CZ], 'encoding': 'uint16: 400 + v*0.05'},
              open(os.path.join(OUT, 'near.json'), 'w'))

    colour_maps(h33, gx, gz, far, E, N)

    for r in report:
        print('%-80s x %7.1f z %7.1f  opened %6.1f -> %6.1f' % r)
    # The ridge of the Mount of Olives seen from the top of Golgotha, toward the rising moon (azimuth 96 to 100).
    hfun = lambda x, z: float(ndimage.map_coordinates(h33, [[(z - gz[0]) / step], [(x - gx[0]) / step]], order=1)[0])
    gxx, gzz = xz(31.77835, 35.22976)
    eye = 757.5 + 1.6
    for az in (96, 98, 100):
        best = -9
        for d in np.arange(50, 3400, 10):
            x = gxx + math.sin(math.radians(az)) * d; z = gzz + math.cos(math.radians(az)) * d
            if abs(x - CX) > E2 / 2 - 5 or abs(z - CZ) > E2 / 2 - 5: break
            e = math.degrees(math.atan2(hfun(x, z) - eye - d * d / (2 * R) * 0.87, d))
            best = max(best, e)
        print(f'ridge from Golgotha at azimuth {az}: {best:.2f} deg')
    print('near range', float(h33.min()), float(h33.max()))


def srgb(c): return np.array(c, np.float32) / 255


def fbm(shape, scales, seed):
    rng = np.random.default_rng(seed); out = np.zeros(shape, np.float32)
    for s, a in scales:
        out += a * ndimage.gaussian_filter(rng.standard_normal(shape).astype(np.float32), s, mode='wrap')
    return out / max(1e-6, np.abs(out).max())


def colour_maps(h33, gx, gz, far, E, N):
    """The land's colour in spring (late March, after the winter rains): green grass and herbs between grey limestone
    outcrops and terra rossa on the western slopes; drier and paler on the Mount of Olives' east side, then the
    Judaean desert. Inside the walls the ground is the town's beaten earth and paving. One colour per 1.76 m (near) and
    59 m (far); the app adds fine grain with a detail map."""
    from PIL import Image
    from matplotlib.path import Path
    S = 2048
    step = (gx[-1] - gx[0]) / (len(gx) - 1)
    xs = np.linspace(gx[0], gx[-1], S); zs = np.linspace(gz[0], gz[-1], S)
    X, Z = np.meshgrid(xs, zs)
    H = ndimage.map_coordinates(h33, [(Z - gz[0]) / step, (X - gx[0]) / step], order=1)
    gzz, gxx = np.gradient(H, zs[1] - zs[0], xs[1] - xs[0])
    slope = np.degrees(np.arctan(np.hypot(gxx, gzz)))
    n1 = fbm((S, S), [(40, 1.0), (12, 0.5), (4, 0.25)], 1); n2 = fbm((S, S), [(25, 1.0), (6, 0.4)], 2)
    n3 = fbm((S, S), [(5, 1.0), (2, 0.5)], 3)
    # Spring on the limestone hills (photographs of the Mount of Olives' east slope in March and April): short green
    # grass going yellow on the shallow soil, terra rossa between, grey-white rock breaking through in ledges.
    grass, dry, rock, soil, desert, town = (srgb(c) for c in [(108, 120, 70), (158, 150, 104), (188, 182, 164), (150, 98, 70), (192, 172, 136), (150, 138, 118)])
    # East of the Mount of Olives the rain falls away: paler and drier from about 1.5 km east of the summit.
    east = np.clip((X - 1500) / 1500, 0, 1) * np.clip((800 - H) / 60 + 0.5, 0, 1) * 0.7
    rk = np.clip((slope - 10) / 14, 0, 1) * 0.7 + np.clip(n1 - 0.15, 0, 1) * 1.0
    rk = rk * (0.55 + 0.9 * np.clip(n3, 0, 1)) + np.clip(n3 - 0.72, 0, 1) * 2.0   # ledges and scattered stones
    sl = np.clip(n2 * 0.9 + 0.1, 0, 1) * 0.7
    col = grass[None, None] * np.ones((S, S, 1))
    col = col * (1 - sl[..., None] * 0.6) + soil * (sl[..., None] * 0.6)
    col = col * (1 - (np.clip(n2, 0, 1) * 0.5)[..., None]) + dry * (np.clip(n2, 0, 1) * 0.5)[..., None]
    col = col * (1 - np.clip(rk, 0, 1)[..., None]) + rock * np.clip(rk, 0, 1)[..., None]
    col = col * (1 - east[..., None]) + (desert * 0.7 + dry * 0.3) * east[..., None]
    # The walled city (First Wall and the Second Wall's quarter) is built over: beaten earth and stone.
    city = [xz(*p) for p in [(31.77651, 35.22775), (31.77291, 35.22774), (31.76990, 35.22960), (31.76880, 35.23320), (31.76970, 35.23509),
                             (31.77350, 35.23700), (31.77608, 35.23756), (31.7801, 35.2339), (31.7795, 35.2318), (31.7778, 35.2312), (31.7762, 35.2310)]]
    inside = Path(city).contains_points(np.c_[X.ravel(), Z.ravel()]).reshape(S, S)
    inside = ndimage.gaussian_filter(inside.astype(np.float32), 6)
    col = col * (1 - inside[..., None]) + (town * (0.92 + 0.08 * n1[..., None])) * inside[..., None]
    # Golgotha's quarry: bare pale rock.
    qx, qz = xz(31.77835, 35.22976)
    q = np.exp(-((X - qx) ** 2 / (2 * 70 ** 2) + (Z - qz - 10) ** 2 / (2 * 90 ** 2)))
    col = col * (1 - q[..., None] * 0.7) + rock * (q[..., None] * 0.7)
    col *= (0.94 + 0.06 * n2[..., None])
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)[::-1]).save(os.path.join(OUT, 'near.jpg'), quality=88)

    # Far: 60 km.
    F = 1024
    g = np.linspace(-E / 2, E / 2, F)
    X, Z = np.meshgrid(g, g)
    Hf = ndimage.map_coordinates(far, [(Z + E / 2) / E * (N - 1), (X + E / 2) / E * (N - 1)], order=1)
    gzz, gxx = np.gradient(Hf, g[1] - g[0], g[1] - g[0])
    slope = np.degrees(np.arctan(np.hypot(gxx, gzz)))
    n1 = fbm((F, F), [(8, 1.0), (2, 0.4)], 3)
    # Rain: the Judaean hills are green to about 2-4 km east of the watershed, then desert down to the Dead Sea.
    wet = np.clip(1 - (X - 1500) / 9000, 0, 1) * np.clip((Hf - 200) / 400, 0, 1)
    rockf = np.clip((slope - 10) / 20, 0, 1)
    col = grass * wet[..., None] + desert * (1 - wet[..., None])
    col = col * (1 - rockf[..., None] * 0.5) + rock * (rockf[..., None] * 0.5)
    salt = np.clip((-380 - Hf) / 20, 0, 1)
    col = col * (1 - salt[..., None]) + srgb((205, 200, 185)) * salt[..., None]
    col *= (0.92 + 0.08 * n1[..., None])
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)[::-1]).save(os.path.join(OUT, 'far.jpg'), quality=85)


if __name__ == '__main__':
    main(sys.argv[1])

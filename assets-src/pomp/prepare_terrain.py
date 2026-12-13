"""Pompeii (/pomp): the land around Pompeii as it was on 23 October 79, as height grids and colour.

Sources:
- TINITALY 1.1 (INGV), 10 m DEM, CC BY 4.0: Tarquini S., I. Isola, M. Favalli, A. Battistini,
  G. Dotta (2023). TINITALY, a digital elevation model of Italy with a 10 meters cell size
  (Version 1.1). INGV. Fetched from the WCS https://tinitaly.pi.ingv.it/TINItaly_1_1/wcs
  (coverage TINItaly_1_1__tinitaly_dem, EPSG:32632) as 16 tiles of 8.5 km into raw/dem/:
  GetCoverage&subset=E(e,e+8500)&subset=N(n,n+8500), e = 946000..971500, n = 4508000..4533500.
- Aiello G. et al. (2024), Land 13(8):1198 (CC BY): the 79 shoreline, the Bottaro and Pioppaino
  beach ridges, the Masseria Curati back-ridge lagoon, the sea cliff up to 15 m on the hill's W
  and S flanks, 79 deposits 4-6 m thick; polygons below were digitised from its Figs. 1b and 8a,
  each georeferenced to the city wall (Fig. 1b to 2 px, Fig. 8a by hand, schematic: +-150 m).
- Vignola C. et al. (2022), Veget. Hist. Archaeobot. 31:171-186: the Roman Sarno meandered much
  as it did before its 1858 straightening, so the 1870 course of Aiello Fig. 1b is used near
  Pompeii; upstream, OpenStreetMap's Fiume Sarno (way 293548810, ODbL) in raw/osm-sarno.json.
- Vogel S., Märker M., in Revive the Past (CAA 2011): post-79 deposits on the Sarno plain average 3.4 m.
- Strabo 5.4.8: Vesuvius farmed all round, its top largely flat, barren and ash-coloured.
- Ancient street levels inside the walls: PBMP surveyed elevation points (842, layer
  "Eschebach"), ArcGIS service PBMP_NavMap2_ELP, in raw/pbmp_elev.geojson.
- City wall: OSM way 395792282 "Mura di Pompei" in raw/osm-box.json (ODbL).

Frame: x east, z north, metres; origin lat0 40.749414, lon0 14.484760, sphere R 6371008.8.
Grids are vertex grids: sample (row i, col j) sits at x = -E/2 + j*E/(N-1), z = -E/2 + i*E/(N-1),
row 0 south, Float32 little-endian, heights in m above sea level.
"""
import glob, json, math, os
import numpy as np
import tifffile
from pyproj import Transformer
from scipy import ndimage
from scipy.interpolate import griddata
from matplotlib.path import Path
import shapely
from shapely.geometry import LineString, Polygon
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw')
OUT = os.path.join(HERE, '../../apps/pomp/public/site')
LAT0, LON0, R = 40.749414, 14.484760, 6371008.8
COS0 = math.cos(math.radians(LAT0))
E0, N1, RES = 946000.0, 4542000.0, 10.0          # mosaic corner (UTM 32N) and cell

# ---------------------------------------------------------------- 79 features, local frame (m)
# 79 shoreline, north to south. Fig. 8a from (-826,-75) to (-10,-1486); Fig. 1b Bottaro ridge
# and Pioppaino ridge seaward edges further south; the two ends are joined to today's coast by
# interpolation (Oplontis and the Stabiae villas stood by the sea): marked 'interp'.
SHORE = [(-4600, 150), (-3400, 420), (-2700, 560), (-2000, 560), (-1400, 450), (-1050, 250),  # interp
         (-900, 60), (-826, -75), (-762, -203), (-698, -313), (-624, -404), (-588, -496),
         (-606, -606), (-560, -698), (-450, -771), (-359, -808), (-313, -844), (-294, -936),
         (-267, -1046), (-230, -1156), (-212, -1266), (-166, -1357), (-84, -1431), (-10, -1486),
         (0, -1750), (18, -2000), (80, -2100), (150, -2220), (237, -2343), (310, -2745),
         (420, -3183), (530, -3439),
         (480, -3900), (300, -4500), (120, -5000), (-300, -5450), (-900, -5750)]           # interp
SEA_CLOSE = [(-2500, -5600), (-9000, -3000), (-9000, 200)]   # back round through open water
# Bottaro beach ridge (Fig. 8a yellow, Fig. 1b south end): its seaward edge is the shoreline
BOTTARO_E = [(420, -2000), (350, -1800), (250, -1550), (180, -1300), (120, -1100), (30, -900),
             (-60, -720), (-130, -560), (-200, -400), (-250, -260), (-300, -100), (-420, 60),
             (-700, 250)]
PIOPPAINO = [(237, -2343), (310, -2745), (420, -3183), (530, -3439), (560, -3650), (820, -3500),
             (760, -3183), (680, -2745), (600, -2343), (420, -2280)]
MESSIGNO = [(1380, -1200), (1550, -1800), (1700, -2400), (1850, -2900), (1950, -3200)]  # 5.6 ka ridge axis
# Masseria Curati back-ridge lagoon (Fig. 8a light blue, with the inferred harbour) and pools
LAGOON = [(-304, -276), (-139, -350), (-1, -331), (173, -350), (283, -377), (466, -368),
          (558, -423), (558, -533), (393, -542), (191, -615), (26, -624), (-139, -560),
          (-230, -533), (-304, -423)]
POOLS = [[(521, -789), (759, -762), (979, -826), (906, -890), (649, -908), (521, -863)],
         [(99, -844), (283, -826), (374, -899), (319, -1064), (173, -1101), (90, -991)],
         [(1033, -1193), (1291, -1138), (1456, -1193), (1419, -1339), (1162, -1357), (1016, -1284)]]
# Sarno: lower course traced from the 1870 bed in Fig. 1b, mouth through the Bottaro/Pioppaino gap
SARNO_LOW = [(3080, -650), (2982, -936), (2699, -993), (2415, -979), (2188, -1050), (2018, -1135),
             (1848, -1163), (1706, -993), (1592, -851), (1479, -743), (1309, -723), (1138, -743),
             (968, -809), (770, -780), (543, -794), (372, -879), (316, -1021), (344, -1163),
             (401, -1333), (457, -1504), (543, -1702), (656, -1872), (713, -2043), (599, -2184),
             (429, -2241), (316, -2326), (200, -2270), (120, -2190), (20, -2150)]
CLIFF_X_MAX = 720          # Fig. 1b/8a palaeocliff: the S wall to ~x 720 and the W wall
CLIFF_Z_MAX = 300          # (the NW wall past the west tip faces the Via dei Sepolcri ridge)
CITY_C = (330, 180)        # rough centre of the walled town

# Vesuvius before 79: one broad mountain, top flat, ~1150 m (Strabo; no Gran Cono yet)
VES_C = (-4700.0, 8450.0)  # centre of today's Somma caldera (Gran Cono top at -4675, 8150)
VES_TOP_EDGE, VES_TOP_MID = 1150.0, 1125.0
VES_RP = 1450.0            # plateau radius where no Somma rim survives
# outer slope below the plateau edge, from today's intact Somma flank (az 0-40), rim raised to 1150
VES_PROF_D = [0, 200, 700, 1200, 1700, 2200, 2700, 3700, 5000]
VES_PROF_H = [1150, 1050, 780, 570, 425, 330, 250, 170, 100]


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def to_lonlat(X, Z):
    return LON0 + np.degrees(X / (R * COS0)), LAT0 + np.degrees(Z / R)


def proj(lat, lon):
    return math.radians(lon - LON0) * R * COS0, math.radians(lat - LAT0) * R


def mosaic():
    m = np.full((3400, 3400), np.nan, np.float32)
    for f in glob.glob(os.path.join(RAW, 'dem/t_*.tif')):
        e, n = map(int, os.path.basename(f)[2:-4].split('_'))
        a = tifffile.imread(f).astype(np.float32)
        a[a < -1000] = np.nan                                  # GDAL_NODATA -9999 = sea
        r0, c0 = int((N1 - (n + 8500)) / RES), int((e - E0) / RES)
        m[r0:r0 + a.shape[0], c0:c0 + a.shape[1]] = a
    return m


def sample(m, X, Z, sigma=0.0):
    """Modern height and sea fraction at local points (bilinear on the 10 m mosaic)."""
    t = Transformer.from_crs(4326, 32632, always_xy=True)
    e, n = t.transform(*to_lonlat(X, Z))
    rc = [(N1 - n) / RES - 0.5, (e - E0) / RES - 0.5]
    sea = np.isnan(m).astype(np.float32)
    idx = ndimage.distance_transform_edt(np.isnan(m), return_distances=False, return_indices=True)
    h = m[tuple(idx)]                                         # fill holes and sea with the nearest land
    if sigma:
        h = ndimage.gaussian_filter(h, sigma); sea = ndimage.gaussian_filter(sea, sigma)
    return (ndimage.map_coordinates(h, rc, order=1, mode='nearest'),
            ndimage.map_coordinates(sea, rc, order=1, mode='nearest'))


def inside(poly, X, Z):
    return Path(poly).contains_points(np.c_[X.ravel(), Z.ravel()]).reshape(X.shape)


def dist(geom, X, Z):
    pts = shapely.points(X.ravel(), Z.ravel())
    return shapely.distance(geom, pts).reshape(X.shape)


def sarno_line():
    d = json.load(open(os.path.join(RAW, 'osm-sarno.json')))
    g = d['elements'][0]['geometry']
    up = [proj(q['lat'], q['lon']) for q in g]
    k = next(i for i, p in enumerate(up) if p[0] < 3400 and p[1] < -150)   # down to Scafati
    pts = up[:k] + SARNO_LOW
    for _ in range(3):                                        # Chaikin: round the bends
        q = [pts[0]]
        for a, b in zip(pts[:-1], pts[1:]):
            q += [(0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]),
                  (0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1])]
        pts = q + [pts[-1]]
    return list(LineString(pts).simplify(2.0).coords)


def deposit_thickness(X, Z):
    """79 + later deposits to strip from the plain: ~5 m round Pompeii (Aiello: 4-6 m), easing to
    the plain's ~3.4 m mean (Vogel) and ~2 m far off."""
    r = np.hypot(X - CITY_C[0], Z - CITY_C[1])
    return 2.0 + 3.0 * np.exp(-(r / 4500.0) ** 2)


def vesuvius(X, Z, h):
    dx, dz = X - VES_C[0], Z - VES_C[1]
    r = np.hypot(dx, dz)
    az = np.degrees(np.arctan2(dx, dz)) % 360
    # where the Somma rim survives (N), the plateau reaches out to it; elsewhere VES_RP
    off = np.abs((az - 10 + 180) % 360 - 180)                  # degrees away from N10E
    north = 1 - smoothstep(60, 100, off)                         # Somma's rim spans ~N50W..N70E
    rim_r = np.interp(az, [0, 40, 80, 300, 320, 340, 360], [1300, 1325, 1425, 1450, 1625, 1450, 1300])
    rp = VES_RP * (1 - north) + (rim_r + 60) * north
    d = r - rp
    top = VES_TOP_MID + (VES_TOP_EDGE - VES_TOP_MID) * np.clip(r / rp, 0, 1) ** 2
    prof = np.interp(np.clip(d, 0, None), VES_PROF_D, VES_PROF_H)
    outer_n = h + (VES_TOP_EDGE - 1100) * np.exp(-np.clip(d, 0, None) / 400)   # keep Somma's flank
    outer = north * outer_n + (1 - north) * np.maximum(prof, h)
    outer = np.minimum(outer, VES_TOP_EDGE)
    s = smoothstep(-120, 120, d)                                 # rounded break at the edge
    new = top * (1 - s) + outer * s
    w = 1 - smoothstep(2000, 4500, d)
    return h * (1 - w) + new * w


def build(N, ext, modern, sea_m, X, Z, cell):
    """79 heights on one grid. modern: today's height, sea_m: today's sea fraction."""
    wall_poly = Polygon(WALL)
    in_city = inside(WALL, X, Z)
    d_wall = dist(wall_poly.exterior, X, Z)
    rng = np.random.default_rng(7)
    lowf = ndimage.gaussian_filter(rng.standard_normal(X.shape), max(1.0, 250 / cell))
    lowf /= lowf.std() + 1e-9

    # today's open sea (inland DEM holes are not sea) and the 79 sea west of the old shore
    lab, _ = ndimage.label(sea_m > 0.5)
    open_ids = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    sea_now = np.isin(lab, open_ids[open_ids > 0])
    sea79 = (inside(SHORE + SEA_CLOSE, X, Z) & (modern < 20)) | sea_now
    d_shore = dist(LineString(SHORE), X, Z)

    # Vesuvius
    h = vesuvius(X, Z, modern) if ext > 10000 else modern.copy()

    # strip the 79 (and later) deposits from the lowland outside the walls
    gy, gx = np.gradient(modern, cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    low = (1 - smoothstep(40, 80, modern)) * (1 - smoothstep(6, 12, slope))
    h = h - deposit_thickness(X, Z) * low * (~in_city)

    # the coastal plain behind the 79 shore: beach ridges, back-ridge marsh and lagoon at 0.5-4 m
    # (Aiello Fig. 8 sections); today's surface there is 3-10 m higher, so it is rebuilt, not cut
    plain = 0.9 + 3.1 * smoothstep(0, 3000, d_shore) + 0.35 * lowf
    nearest = shapely.line_locate_point(wall_poly.exterior, shapely.points(X.ravel(), Z.ravel()))
    wp = shapely.get_coordinates(shapely.line_interpolate_point(wall_poly.exterior, nearest)).reshape(X.shape + (2,))
    cliff_side = (wp[..., 0] < CLIFF_X_MAX) & (wp[..., 1] < CLIFF_Z_MAX) & (~in_city)
    wz = (1 - smoothstep(2500, 3500, d_shore)) * (1 - smoothstep(16, 26, modern))
    wz = np.maximum(wz, cliff_side * (1 - smoothstep(150, 300, d_wall)) * (1 - smoothstep(28, 36, modern)))
    wz = wz * (~in_city)
    h = np.where(sea79, h, h * (1 - wz) + np.minimum(h, plain) * wz)
    h = np.where(sea79, h, np.maximum(h, 0.5))                   # quarry pits and DEM holes

    # inside the walls: the ancient street levels (PBMP survey)
    P = PBMP
    city_h = griddata(P[:, :2], P[:, 2], (X, Z), method='linear')
    near_h = griddata(P[:, :2], P[:, 2], (X, Z), method='nearest')
    city_h = ndimage.gaussian_filter(np.where(np.isnan(city_h), near_h, city_h), max(1, 15 / cell))
    # the sea cliff under the W and S walls: from the wall top down to the plain in ~50 m
    top = griddata(P[:, :2], P[:, 2], (wp[..., 0], wp[..., 1]), method='nearest')
    cs = smoothstep(0, 50, d_wall)
    h = np.where(cliff_side, top * (1 - cs) + h * cs, h)
    # elsewhere outside the walls, ease from the town into today's slopes over 40 m
    wb = np.where(in_city, 1.0, (1 - smoothstep(0, 40, d_wall)) * (~cliff_side))
    h = h * (1 - wb) + city_h * wb

    # beach ridges: Bottaro (79 crest ~6.5 m) and Pioppaino; the older Messigno ridge, low
    for poly, crest in [(SHORE[6:26] + BOTTARO_E, 5.5), (PIOPPAINO, 4.0)]:
        m = inside(poly, X, Z) & ~sea79
        ridge = 1.0 + crest * smoothstep(0, 140, dist(Polygon(poly).exterior, X, Z))
        h = np.where(m, np.maximum(h, ridge), h)
    h = h + 2.0 * (1 - smoothstep(60, 220, dist(LineString(MESSIGNO), X, Z))) * wz
    # the Masseria Curati lagoon and the marsh pools behind the ridge
    for poly, depth in [(LAGOON, -1.5)] + [(p, -0.4) for p in POOLS]:
        m = inside(poly, X, Z)
        lv = depth * smoothstep(0, 40, dist(Polygon(poly).exterior, X, Z)) - 0.05
        h = np.where(m, np.minimum(h, lv), h)

    # sea floor from the distance to the 79 coast: -0.5 m at the beach, ~-20 m at 2 km, deeper out
    d_coast = ndimage.distance_transform_edt(sea79) * cell
    h = np.where(sea79, -(0.5 + 18 * (1 - np.exp(-d_coast / 900)) + 0.006 * d_coast), h)

    # Sarno: water from 0 m at the mouth, ~2 m below the plain upstream; bed 1.5 m under the water
    pts = np.array(SARNO[::-1])                                   # mouth first
    ls = LineString(pts)
    cum = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    gl = ndimage.map_coordinates(h, [(pts[:, 1] + ext / 2) / cell, (pts[:, 0] + ext / 2) / cell],
                                 order=1, mode='nearest')
    wl = np.maximum.accumulate(np.clip(ndimage.gaussian_filter1d(gl, 8) - 2.0, 0, None))
    wl = np.minimum(wl, 0.08 + cum * 0.0008)          # gentle near the mouth, 0-1 m in the plain
    wl = np.maximum.accumulate(wl)
    q = shapely.points(X.ravel(), Z.ravel())
    dS = shapely.distance(ls, q).reshape(X.shape)
    wlev = np.interp(shapely.line_locate_point(ls, q).reshape(X.shape), cum, wl)
    half = max(10.0, 0.6 * cell)
    bank = smoothstep(half, half + max(20.0, cell), dS)
    carve = (wlev - 1.5) * (1 - bank) + np.minimum(h, wlev + 0.6) * bank
    h = np.where((dS < half + max(20.0, cell)) & ~sea79 & ~in_city, np.minimum(h, carve), h)
    # marsh fringe either side: low, wet ground a little above the water
    fringe = (1 - smoothstep(40, 160, dS)) * (wlev < 3) * ~sea79 * ~in_city
    h = h * (1 - 0.6 * fringe) + np.minimum(h, wlev + 0.5) * 0.6 * fringe
    return h.astype(np.float32), sea79, in_city, d_shore, dS, wl, cum


def land_colour(N, ext, h, sea79, in_city, d_shore, dS, X, Z, modern, cell, size=2048):
    """Painted land, late October 79. Everything in world space so far and near agree."""
    up = size / N
    px = ext / (size - 1)                                      # metres per pixel
    zoom = lambda a, o=1: ndimage.zoom(a.astype(np.float32), up, order=o)
    H, Ds, DS = zoom(h), zoom(d_shore), zoom(dS)
    city = zoom(in_city.astype(np.float32)) > 0.5
    v = np.linspace(-ext / 2, ext / 2, size)
    XX, ZZ = np.meshgrid(v, v)
    gy, gx = np.gradient(H, ext / (size - 1))
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    # parcels: a rotated grid of strips (~60 x 140 m), each with its own use and tone
    a = math.radians(-22)
    u = XX * math.cos(a) - ZZ * math.sin(a)
    w = XX * math.sin(a) + ZZ * math.cos(a)
    row = np.floor(u / 140.0)
    col = np.floor((w + 37.0 * np.sin(row * 12.9898) * 1.0) / 60.0)
    hsh = lambda p, q, s: (np.sin(p * 127.1 + q * 311.7 + s * 74.7) * 43758.5453) % 1.0
    r1, r2 = hsh(row, col, 1), hsh(row, col, 2)

    def noise(seed, scale):
        n = int(ext / scale) + 2
        g = np.random.default_rng(seed).standard_normal((n, n))
        cc = (XX + ext / 2) / scale; rr = (ZZ + ext / 2) / scale
        return ndimage.map_coordinates(g, [rr, cc], order=3, mode='wrap')
    n1, n2 = noise(1, 400.0), noise(2, 90.0)
    C = lambda *c: np.array(c, np.float32) / 255
    vine = [C(128, 122, 62), C(146, 128, 70), C(112, 112, 58)]       # after the harvest
    arable = [C(150, 124, 92), C(132, 108, 80), C(158, 140, 96)]     # stubble, ploughed
    pasture = C(108, 116, 64)
    olive = C(112, 118, 92)
    wood = C(66, 82, 48)
    chestnut = C(98, 92, 50)
    scrub = C(118, 112, 84)
    ash = C(128, 118, 106)
    reed = C(124, 120, 80)
    sand = C(150, 136, 112)
    rock = C(132, 126, 114)
    citycol = C(128, 118, 104)
    img = np.zeros(XX.shape + (3,), np.float32)
    # farmland mix by height
    hh = H + 30 * n1
    pv = np.where(hh < 40, 0.40, np.where(hh < 450, 0.55, 0.25))
    po = np.where(hh < 40, 0.08, np.where(hh < 450, 0.25, 0.1))
    pa = np.where(hh < 40, 0.37, 0.12)
    farm = np.zeros_like(img)
    k = (r2 * 3).astype(int) % 3
    for i in range(3):
        farm[(r1 < pv) & (k == i)] = vine[i]
    sel = (r1 >= pv) & (r1 < pv + po); farm[sel] = olive
    for i in range(3):
        farm[(r1 >= pv + po) & (r1 < pv + po + pa) & (k == i)] = arable[i]
    farm[r1 >= pv + po + pa] = pasture
    farm *= (0.92 + 0.16 * r2)[..., None]
    farm *= (1 + 0.05 * n2)[..., None]
    k = 0.6 if px < 5 else 0.35                           # parcels blur together from afar
    mean = farm.reshape(-1, 3).mean(0)
    img[:] = mean + (farm - mean) * k
    # districts (~1-2 km): some country mostly vines, some olives, some ploughed grain land
    d1, d2 = noise(3, 900.0), noise(4, 2200.0)
    dist_c = (vine[1] * np.clip(0.5 + 0.5 * d1, 0, 1)[..., None]
              + arable[0] * np.clip(0.5 - 0.5 * d1, 0, 1)[..., None])
    dist_c = dist_c * (1 - np.clip(0.4 + 0.4 * d2, 0, 0.8))[..., None] + olive * np.clip(0.4 + 0.4 * d2, 0, 0.8)[..., None]
    kd = 0.3 if px < 5 else 0.6
    img[:] = img * (1 - kd) + dist_c * kd
    # woods: Vesuvius above ~550 m, Lattari above ~250 m and on steep ground
    dv = np.hypot(XX - VES_C[0], ZZ - VES_C[1])
    ves = dv < 7000
    wl = np.where(ves, 550, 250) + 80 * n1
    fw = smoothstep(wl - 60, wl + 60, H) + smoothstep(18, 28, slope) * (H > 60)
    fw = np.clip(fw, 0, 1)
    woods = np.where((r2 > 0.6)[..., None], chestnut, wood) * (0.9 + 0.2 * hsh(np.floor(XX / 70), np.floor(ZZ / 70), 3))[..., None]
    img = img * (1 - fw[..., None]) + woods * fw[..., None]
    # Vesuvius top: scrub, then the barren ash-grey flat
    fs = smoothstep(900, 1000, H + 40 * n1) * ves
    img = img * (1 - fs[..., None]) + scrub * fs[..., None]
    fa = smoothstep(1060, 1110, H + 20 * n1) * ves
    img = img * (1 - fa[..., None]) + ash * (1 + 0.06 * n2)[..., None] * fa[..., None]
    # bare limestone on the Lattari cliffs
    fr = smoothstep(32, 45, slope) * (~ves)
    img = img * (1 - fr[..., None]) + rock * fr[..., None]
    # reeds and marsh: by the Sarno and the low back-ridge ground
    fm = np.clip((1 - smoothstep(60, 260, DS + 60 * n2)) * (H < 25)
                 + (1 - smoothstep(1.6, 2.4, H)) * (Ds < 3500) * (H > -0.2), 0, 1)
    img = img * (1 - fm[..., None]) + reed * (1 + 0.08 * n2)[..., None] * fm[..., None]
    # beach and dunes along the 79 shore
    fb = (1 - smoothstep(40, 120, Ds + 30 * n2)) * (H < 8)
    img = img * (1 - fb[..., None]) + sand * fb[..., None]
    # town
    img[city] = citycol
    # water: black (drawn separately)
    water = np.maximum((H < 0.0).astype(np.float32), 1 - smoothstep(10 - px / 2, 10 + px / 2, DS))
    img *= (1 - water)[..., None]
    # soften: nothing finer than ~2 px, or ~30 m on the far map
    sg = max(1.2, 30.0 / px) if px > 5 else 1.2
    img = ndimage.gaussian_filter(img, (sg, sg, 0))
    img *= (1 - (water > 0.5))[..., None]
    return np.clip(img, 0, 1)


def save_jpg(img, name):
    Image.fromarray((img[::-1] * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=85, optimize=True)


def main():
    global WALL, PBMP, SARNO
    os.makedirs(OUT, exist_ok=True)
    osm = json.load(open(os.path.join(RAW, 'osm-box.json')))
    nodes = {e['id']: (e['lat'], e['lon']) for e in osm['elements'] if e['type'] == 'node'}
    way = next(e for e in osm['elements'] if e['type'] == 'way' and e['id'] == 395792282)
    WALL = [proj(*nodes[n]) for n in way['nodes']]
    g = json.load(open(os.path.join(RAW, 'pbmp_elev.geojson')))
    PBMP = np.array([(*proj(f['geometry']['coordinates'][1], f['geometry']['coordinates'][0]),
                      f['properties']['ELEVATION_1']) for f in g['features']
                     if f['properties']['ELEVATION_1'] is not None])
    SARNO = sarno_line()
    m = mosaic()
    meta = {}
    for name, ext, N in [('far', 28000.0, 512), ('near', 3000.0, 384)]:
        v = np.linspace(-ext / 2, ext / 2, N)
        X, Z = np.meshgrid(v, v)
        cell = ext / (N - 1)
        modern, sea_m = sample(m, X, Z, sigma=max(1.5, cell / RES / 2))   # soften the TIN facets
        h, sea79, in_city, d_shore, dS, wl, cum = build(N, ext, modern, sea_m, X, Z, cell)
        h.astype('<f4').tofile(os.path.join(OUT, f'{name}-height.bin'))
        img = land_colour(N, ext, h, sea79, in_city, d_shore, dS, X, Z, modern, cell)
        save_jpg(img, f'{name}.jpg')
        info = {'extent': int(ext), 'resolution': N, 'seaLevel': 0}
        if name == 'far':
            info['sarno'] = [[round(x, 1), round(z, 1)] for x, z in SARNO]
            info['sarnoWidth'] = 20
            # water level per vertex, mouth last (same order as 'sarno')
            pts = np.array(SARNO[::-1]); c = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
            info['sarnoWater'] = [round(float(x), 2) for x in np.interp(c, cum, wl)[::-1]]
            info['shoreline79'] = [[x, z] for x, z in SHORE]
        json.dump(info, open(os.path.join(OUT, f'{name}.json'), 'w'), separators=(',', ':'))
        meta[name] = h
        print(name, 'min', h.min(), 'max', h.max(), 'origin', h[N // 2, N // 2])
    return meta


if __name__ == '__main__':
    main()

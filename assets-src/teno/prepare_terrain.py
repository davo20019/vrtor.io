"""The Valley of Mexico as it was in November 1519, for /teno (apps/teno/public/site).

Inputs: Copernicus GLO-30 (Copernicus_DSM_COG_10_N18/N19_00_W099/W100_00_DEM.tif from
https://copernicus-dem-30m.s3.amazonaws.com, fetched into RAW if missing).

Today's ground is not 1519's: Mexico City covers the lakebed with buildings, and the old lake clays have sunk up to
about 10 m since 1900. So, in the basin:
  1. buildings are taken off with a grey opening (300 m), leaving the ground between them;
  2. the lakes are where that ground lies below 2,240.5 m (the contour the shore towns the chronicles name sit on:
     Chapultepec, Tlacopan, Azcapotzalco, Tepeyac, Coyoacan, Iztapalapa, Chimalhuacan, with Texcoco a little inland),
     joined to the open lake;
  3. each lake gets its own level, relative to the Laguna de Mexico inside Nezahualcoyotl's dike (0 m): Texcoco
     -0.4 m, Xochimilco and Chalco +2.5 m, Xaltocan and Zumpango +3 m (Orozco y Berra 1862 and Espinosa 1878 measured
     Chalco-Xochimilco 3 m, Xaltocan 3.5 m and Zumpango 6 m over Texcoco; the order is theirs, the steps are softened);
  4. the lakebed under the water is 0.8 to 3 m down, deeper away from the shore; land is kept at least 0.3 m above the
     water beside it.
Above 2,500 m the ground is today's, lightly smoothed. Colours are drawn from height, slope and the lakes: tule
marsh at the shores, salt flats round Texcoco, harvested maize fields on the plain, oak and then fir and pine
forest on the sierras, grassland above the trees, rock, and snow above about 4,400 m in the Little Ice Age.

Outputs (heights in Int16 decimetres above the Laguna de Mexico, rows south to north, x east, z north, metres from
the Templo Mayor):
  far.bin.gz / far.webp     120 km square, 513 x 513 nodes; colours 2048 px
  near.bin.gz / near.webp   24 km square round the city and the Iztapalapa causeway, 481 x 481 nodes; colours 2048 px
  lakes-far.png, lakes-near.png   which lake each point is in (R: 0 land, 1 Mexico, 2 Texcoco, 3 Xochimilco-Chalco,
                        4 Xaltocan-Zumpango), and G: how far from the shore, for the shallows' colour
  site.json             the grids and levels

Run: assets-src/teno/.venv/bin/python assets-src/teno/prepare_terrain.py
"""
import gzip
import json, math, os, urllib.request
import numpy as np, rasterio
from scipy import ndimage as nd
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.environ.get('TENO_RAW', os.path.join(HERE, 'raw'))
OUT = os.path.join(HERE, '..', '..', 'apps', 'teno', 'public', 'site')
LAT0, LON0 = 19.4350, -99.1314          # the Templo Mayor's centre (OSM outline of the archaeological zone)
LEVEL = 2240.5                          # the Laguna de Mexico's surface on today's sunken heights (see 2.)
M_LAT = 110697.0
def m_lon(lat): return 111412.84 * np.cos(np.radians(lat)) - 93.5 * np.cos(np.radians(3 * lat))

def to_ll(x, z):
    lat = LAT0 + z / M_LAT
    return lat, LON0 + x / m_lon(lat)

def to_xz(lat, lon):
    return (lon - LON0) * m_lon(lat), (lat - LAT0) * M_LAT

# --- the source mosaic, lat 18-20, lon -100 to -98 at 1 arc-second ---
def tile(lat, lon):
    n = f'Copernicus_DSM_COG_10_N{lat:02d}_00_W{lon:03d}_00_DEM'
    p = os.path.join(RAW, n + '.tif')
    if not os.path.exists(p):
        os.makedirs(RAW, exist_ok=True)
        urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', p)
    with rasterio.open(p) as d:
        return d.read(1).astype('f4')

print('reading tiles')
top = np.concatenate([tile(19, 100), tile(19, 99)], axis=1)
bot = np.concatenate([tile(18, 100), tile(18, 99)], axis=1)
# GLO-30 tiles below 50 degrees are 3600 x 3600, rows north to south.
SRC = np.concatenate([top, bot], axis=0)          # lat 20 -> 18, lon -100 -> -98
S_N, S_W, S_STEP = 20.0, -100.0, 1 / 3600

def rows_cols(lat, lon):
    return (S_N - lat) / S_STEP - 0.5, (lon - S_W) / S_STEP - 0.5

# --- 1. the ground in the basin without buildings, on the source grid ---
print('opening')
r0, c0 = [int(v) for v in rows_cols(19.95, -99.55)]
r1, c1 = [int(v) for v in rows_cols(19.10, -98.70)]
crop = SRC[r0:r1, c0:c1]
opened = nd.grey_dilation(nd.grey_erosion(crop, size=11), size=11)
opened = nd.median_filter(opened, size=5)
raw_s = nd.gaussian_filter(crop, 1.0)
w = np.clip((raw_s - 2400) / 150, 0, 1)
ground = opened * (1 - w) + raw_s * w
SRC = nd.gaussian_filter(SRC, 0.8)
SRC[r0:r1, c0:c1] = ground

# --- 2. the lakes, on the source grid of the crop ---
print('lakes')
basin = opened < LEVEL
# Seeds: open water the chronicles put round Tenochtitlan, in Texcoco, Xochimilco, Chalco and Xaltocan.
seeds = [(19.40, -99.12), (19.47, -99.00), (19.29, -99.08), (19.27, -98.95), (19.66, -99.05), (19.75, -99.12)]
lab, _ = nd.label(basin)
keep = np.zeros_like(basin)
for la, lo in seeds:
    r, c = rows_cols(la, lo)
    k = lab[int(r) - r0, int(c) - c0]
    if k: keep |= lab == k
water = nd.binary_opening(keep, iterations=2)
water = nd.binary_fill_holes(water) & ~(nd.binary_opening(~keep, iterations=1) & ~keep)  # keep real islands

# Lakes by region. Lines in lat/lon, each with the side that belongs to the next lake.
rr, cc = np.mgrid[r0:r1, c0:c1]
LAT = S_N - (rr + 0.5) * S_STEP
LON = S_W + (cc + 0.5) * S_STEP
lake = np.where(water, 1, 0).astype('u1')
# Nezahualcoyotl's dike: from Atzacoalco at the Sierra de Guadalupe almost straight south to Iztapalapa.
DIKE = [(19.4960, -99.0870), (19.4440, -99.0880), (19.3600, -99.0905)]
def east_of_line(line):
    out = np.zeros(LAT.shape, bool)
    for (la0, lo0), (la1, lo1) in zip(line, line[1:]):
        t = (LAT - la0) / (la1 - la0)
        inside = (t >= 0) & (t <= 1)
        out |= inside & (LON > lo0 + t * (lo1 - lo0))
    return out
tex = water & (east_of_line(DIKE) | (LAT > 19.496) | (LON > -99.087))
lake[tex] = 2
# Xochimilco-Chalco: south of Culhuacan (from the Coyoacan shore to the Cerro de la Estrella) and of the Santa Catarina neck.
south = (LAT < 19.342 + (LON + 99.16) * 0.10) & (LON < -99.08) | ((LAT < 19.36) & (LON > -99.0) & (LON < -98.85))
south |= (LAT < 19.33)
lake[water & south] = 3
north = LAT > 19.585
lake[water & north] = 4
LEVELS = {1: 0.0, 2: -0.4, 3: 2.5, 4: 3.0}

# --- 3./4. heights relative to the Laguna de Mexico, on the crop ---
print('heights')
h = SRC[r0:r1, c0:c1] - LEVEL
dist = nd.distance_transform_edt(water) * 30.0              # metres from the shore, in the water
lvl = np.zeros_like(h)
for k, v in LEVELS.items(): lvl[lake == k] = v
# Land next to a lake keeps at least 0.3 m over the nearest lake's level.
near_id, idx = nd.distance_transform_edt(lake == 0, return_indices=True)
nearest_level = lvl[idx[0], idx[1]]
bed = lvl - (0.8 + np.minimum(2.2, dist / 1500.0))
land = ~water
h = np.where(water, bed, np.maximum(h, nearest_level + 0.3 + np.clip(near_id * 30.0 / 4000.0, 0, 1) * 0))
# The step between lakes stands on land (dikes and marsh): raise it where two lakes meet.
for a, b in [(1, 3), (2, 3), (1, 2), (1, 4), (2, 4)]:
    pass
SRC[r0:r1, c0:c1] = h + LEVEL

LAKE_FULL = np.zeros(SRC.shape, 'u1'); LAKE_FULL[r0:r1, c0:c1] = lake
DIST_FULL = np.zeros(SRC.shape, 'f4'); DIST_FULL[r0:r1, c0:c1] = dist
LAND_D = np.zeros(SRC.shape, 'f4') + 9e9; LAND_D[r0:r1, c0:c1] = near_id * 30.0

def sample(arr, lat, lon, order=1):
    r, c = rows_cols(lat, lon)
    return nd.map_coordinates(arr, [r, c], order=order, mode='nearest')

def grid(x0, z0, size, n):
    xs = x0 + np.arange(n + 1) * size / n
    zs = z0 + np.arange(n + 1) * size / n
    X, Z = np.meshgrid(xs, zs)
    return X, Z

def noise(shape, scale, seed):
    rng = np.random.default_rng(seed)
    a = rng.standard_normal((shape[0] // scale + 3, shape[1] // scale + 3)).astype('f4')
    from PIL import Image as I
    im = I.fromarray(a).resize((shape[1] + 3 * scale, shape[0] + 3 * scale), I.BICUBIC)
    return np.asarray(im)[scale:scale + shape[0], scale:scale + shape[1]]

def colours(X, Z, H, LK, D, LD, seed):
    """Land cover colour (sRGB 0-1) for each point; H is metres above the Laguna de Mexico."""
    a = H + LEVEL                                        # metres above the sea
    gy, gx = np.gradient(H, Z[:, 0], X[0])
    slope = np.hypot(gx, gy)
    n1 = noise(H.shape, 24, seed); n2 = noise(H.shape, 6, seed + 1); n3 = noise(H.shape, 96, seed + 2)
    c = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], 'f4')
    out = np.zeros(H.shape + (3,), 'f4')
    def put(mask, col, var=0.06):
        k = mask[..., None]
        out[:] = np.where(k, col * (1 + var * n2[..., None]) * (1 + 0.5 * var * n1[..., None]), out)
    # The plain and the lower slopes: harvested maize, fallow, maguey hedges (patchwork).
    ci = np.floor(X / 170 + 0.6 * n1).astype('i8'); cj = np.floor(Z / 130 + 0.6 * n3).astype('i8')
    fields = ((ci * 73856093) ^ (cj * 19349663)) % 7 % 3
    put(np.ones(H.shape, bool), c('#9a8459'))
    put(fields == 1, c('#7c6848'))
    put(fields == 2, c('#8f8a5a'))
    # Oak woods and scrub on the piedmont, thicker with height.
    oak = np.clip((a - 2350) / 300, 0, 1) * (1 - np.clip((a - 3050) / 150, 0, 1))
    put((oak > 0.15 + 0.35 * (n1 * 0.5 + 0.5)) & (a > 2380), c('#4c5532'), 0.12)
    # Fir and pine above about 2,800 m, open pine (P. hartwegii) to about 3,850 m.
    put((a > 2800 + 120 * n3) & (a < 3500 + 100 * n3), c('#2e3a25'), 0.1)
    put((a >= 3500 + 100 * n3) & (a < 3850 + 120 * n3), c('#3d4a2c'), 0.12)
    # Zacatonal grassland, then rock and ash.
    put((a >= 3850 + 120 * n3) & (a < 4250 + 100 * n3), c('#9c8d5e'), 0.1)
    put(a >= 4250 + 100 * n3, c('#6c645b'), 0.1)
    put(slope > 0.75, c('#6e5f50'), 0.1)
    # Snow and ice above about 4,400 m (Little Ice Age glaciers reached 4,300 to 4,500 m on Iztaccihuatl).
    put((a > 4380 + 140 * n1 + 80 * n3) & (slope < 1.25), c('#eef0f2'), 0.03)
    # Shores: tule marsh by fresh water, salt flats by Texcoco.
    shore = (LD < 350 + 200 * n1) & (H < 2.5)
    put(shore, c('#6f6d3e'), 0.12)
    salt = (LD < 1500 + 500 * n3) & (H < 3.0) & (sample_lake_id_near(LK, LD) == 2)
    put(salt, c('#a7a08b'), 0.08)
    # Under the water: the lakebed's own mud (the water shader covers it).
    put(LK > 0, c('#4d4a35'), 0.05)
    return np.clip(out, 0, 1)

def sample_lake_id_near(LK, LD):
    return LK_NEAREST

def build(name, x0, z0, size, n, tex):
    global LK_NEAREST
    X, Z = grid(x0, z0, size, n)
    lat, lon = to_ll(X, Z)
    H = sample(SRC, lat, lon) - LEVEL
    q = (np.clip(np.round(H * 10), -32768, 32767)).astype('<i2')
    # Each row as differences from the node before (they gzip better); the page adds them back up.
    d = np.diff(q.reshape(n + 1, n + 1), axis=1, prepend=0).astype('<i2')
    with open(os.path.join(OUT, f'{name}.bin.gz'), 'wb') as f: f.write(gzip.compress(d.tobytes(), 9))
    # Colours and the lake map at texture resolution (rows north at the top of the image).
    Xt, Zt = grid(x0, z0, size, tex - 1)
    latt, lont = to_ll(Xt, Zt)
    Ht = sample(SRC, latt, lont) - LEVEL
    LK = sample(LAKE_FULL.astype('f4'), latt, lont, order=0).astype('u1')
    LD = sample(LAND_D, latt, lont)
    D = sample(DIST_FULL, latt, lont)
    # Which lake the land is next to (for the salt flats).
    _, idx = nd.distance_transform_edt(LK == 0, return_indices=True)
    LK_NEAREST = LK[idx[0], idx[1]]
    col = colours(Xt, Zt, Ht, LK, D, LD, hash(name) % 1000)
    Image.fromarray((col[::-1] * 255).astype('u1')).save(os.path.join(OUT, f'{name}.webp'), quality=80, method=6)
    m = 1024 if tex >= 2048 else 512
    lk_small = np.asarray(Image.fromarray(LK_NEAREST[::-1]).resize((m, m), Image.NEAREST))
    wet = np.asarray(Image.fromarray((LK[::-1] > 0).astype('u1') * 255).resize((m, m), Image.BILINEAR))
    shore = np.asarray(Image.fromarray(np.clip(D[::-1] / 4, 0, 255).astype('u1')).resize((m, m), Image.BILINEAR))
    rgb = np.stack([lk_small * 50, shore, wet], -1).astype('u1')
    Image.fromarray(rgb).save(os.path.join(OUT, f'lakes-{name}.png'))
    print(name, H.min(), H.max())
    return dict(x0=x0, z0=z0, size=size, n=n)

os.makedirs(OUT, exist_ok=True)
info = {
    'origin': [LAT0, LON0], 'level': LEVEL, 'levels': LEVELS,
    'far': build('far', -48000, -68000, 120000, 512, 2048),
    'near': build('near', -12000, -16000, 24000, 480, 2048),
}
json.dump(info, open(os.path.join(OUT, 'site.json'), 'w'), indent=1)
print('done')

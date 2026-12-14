"""The Sea of Galilee's basin as it was about AD 30: land, lake level and ground colour for /galilee.

Run: uv run --with numpy --with scipy --with rasterio --with pillow --with pyfqmr assets-src/galilee/prepare_terrain.py
Inputs, in assets-src/galilee/.cache (not committed; fetch with fetch.sh):
  Copernicus GLO-30 tiles N32_00_E035_00, N33_00_E035_00, N32_00_E036_00, N33_00_E036_00 (Copernicus WorldDEM-30
  (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European
  Union and ESA).
Outputs, in apps/galilee/public/site:
  land.bin      the near land (48 x 48 km) and far land (to Mount Hermon) as one indexed mesh: float32 xyz, uint8 rgba
  height.bin    int16 decimetres on a 100 m grid over the near land, for heights and sun shadows in the browser
  ground.jpg    the ground's colour over the lake's basin (26 x 26 km)
  site.json     frame, sizes, credits

Frame: metres, x east, z north, y up from the lake's surface in spring about AD 30, taken as 209.5 m below sea level
(spec.md: Magdala's mooring stones at -208.1 and -208.3, Nun's -209.5 to -210.5; spring is the year's high).
The DEM is a surface model: buildings and trees stand on it. Narrow bumps (houses, hotels, rows of trees) are taken
off by a grey opening; modern Tiberias, which is dense and tall, by a wider one. The DEM's lake (-214.5 m in
2011-2014) and the beaches the lake has left since then are under water again at -209.5.
"""
import json, math
from pathlib import Path
import numpy as np, rasterio
from scipy import ndimage
from PIL import Image
import pyfqmr

here = Path(__file__).resolve().parent
cache = here / '.cache'
out = here.parents[1] / 'apps/galilee/public/site'
out.mkdir(parents=True, exist_ok=True)

LAKE = -209.5
ORIGIN = (32.85, 35.60)                        # lat, lon of the frame's origin, north of the lake's middle
KX = math.cos(math.radians(ORIGIN[0])) * 6378137 * math.pi / 180
KZ = 6378137 * math.pi / 180
local = lambda lat, lon: ((np.asarray(lon) - ORIGIN[1]) * KX, (np.asarray(lat) - ORIGIN[0]) * KZ)
geo = lambda x, z: (ORIGIN[0] + np.asarray(z) / KZ, ORIGIN[1] + np.asarray(x) / KX)

# ---- the DEM: four tiles in one array, 32-34 N, 35-37 E, 1 arc second
tiles = {}
for la in (32, 33):
    for lo in (35, 36):
        with rasterio.open(cache / f'N{la}_00_E0{lo}_00.tif') as d:
            tiles[la, lo] = d.read(1).astype(np.float32)
N = tiles[32, 35].shape[0]
dem = np.zeros((2 * N, 2 * N), np.float32)
dem[:N, :N], dem[:N, N:] = tiles[33, 35], tiles[33, 36]
dem[N:, :N], dem[N:, N:] = tiles[32, 35], tiles[32, 36]
del tiles
STEP = 1 / N                                    # degrees per cell; row 0 is 34 N, col 0 is 35 E

def window(lat0, lat1, lon0, lon1):
    r0, r1 = int((34 - lat1) / STEP), int((34 - lat0) / STEP) + 1
    c0, c1 = int((lon0 - 35) / STEP), int((lon1 - 35) / STEP) + 1
    return r0, r1, c0, c1

# Take off buildings and trees near the lake: opening of 3 cells (90 m) everywhere in the basin, 7 cells (210 m)
# over modern Tiberias, Migdal and Ginosar's built-up ground.
r0, r1, c0, c1 = window(32.55, 33.12, 35.30, 35.95)
part = dem[r0:r1, c0:c1]
part[:] = ndimage.grey_opening(part, size=(3, 3))
for lat0, lat1, lon0, lon1 in ((32.755, 32.815, 35.505, 35.545), (32.835, 32.850, 35.505, 35.525), (32.855, 32.870, 35.515, 35.535)):
    a, b, c, d = window(lat0, lat1, lon0, lon1)
    dem[a:b, c:d] = ndimage.grey_opening(dem[a:b, c:d], size=(7, 7))

def height(lat, lon):
    """Bilinear height (m above sea level)."""
    c = (np.asarray(lon) - 35) / STEP - .5
    r = (34 - np.asarray(lat)) / STEP - .5
    c = np.clip(c, 0, dem.shape[1] - 1.001); r = np.clip(r, 0, dem.shape[0] - 1.001)
    a, b = c.astype(int), r.astype(int); u, v = c - a, r - b
    return (dem[b, a] * (1 - u) + dem[b, a + 1] * u) * (1 - v) + (dem[b + 1, a] * (1 - u) + dem[b + 1, a + 1] * u) * v

# The lake: ground under the AD 30 level that is joined to the lake's middle. The Jordan valley to the south lies
# lower than the lake but is land; an opening cuts the river's thin channel so it doesn't flood.
r0, r1, c0, c1 = window(32.60, 33.00, 35.45, 35.75)
wet = ndimage.binary_opening(dem[r0:r1, c0:c1] < LAKE + 0.6, iterations=3)
lab, _ = ndimage.label(wet)
mid = lab[int((34 - 32.82) / STEP) - r0, int((35.59 - 35) / STEP) - c0]
lakemask = np.zeros(dem.shape, bool); lakemask[r0:r1, c0:c1] = lab == mid
def inlake(lat, lon):
    r = np.clip(np.round((34 - np.asarray(lat)) / STEP - .5).astype(int), 0, dem.shape[0] - 1)
    c = np.clip(np.round((np.asarray(lon) - 35) / STEP - .5).astype(int), 0, dem.shape[1] - 1)
    return lakemask[r, c]

def relief(x, z):
    """Height above the AD 30 lake (m); the lake's bed is flattened 3 m down, under opaque water."""
    lat, lon = geo(x, z)
    y = height(lat, lon) - LAKE
    return np.where((y < 0.0) & inlake(lat, lon), -3.0, y)

# ---- ground colour: spring after the rains, from height, slope, rock and water (spec.md: colours are estimates
# from photographs of the basin in March and April; fields and groves are placed by rule, not from evidence).
def hashnoise(x, z, scale, seed):
    """Smooth value noise, about `scale` metres across."""
    gx, gz = np.floor(x / scale), np.floor(z / scale)
    fx, fz = x / scale - gx, z / scale - gz
    fx, fz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    def h(i, j):
        n = np.sin((gx + i) * 127.1 + (gz + j) * 311.7 + seed * 74.7) * 43758.5453
        return n - np.floor(n)
    return (h(0, 0) * (1 - fx) + h(1, 0) * fx) * (1 - fz) + (h(0, 1) * (1 - fx) + h(1, 1) * fx) * fz

def fbm(x, z, scale, seed, octaves=4):
    s, a, t = scale, 0.5, 0
    for k in range(octaves):
        t = t + a * hashnoise(x, z, s, seed + k); s /= 2.1; a /= 2
    return t / (1 - 0.5 ** octaves)

C = {k: np.array(v, np.float32) for k, v in {
    'grass': (98, 118, 60), 'lush': (84, 112, 52), 'dry': (128, 128, 80), 'plateau': (108, 120, 66),
    'wheat': (92, 126, 56), 'barley': (128, 138, 70), 'fallow': (122, 104, 80), 'grove': (66, 84, 48),
    'basalt': (70, 68, 62), 'town': (104, 96, 82), 'lime': (178, 170, 152), 'beach': (92, 88, 80), 'reed': (78, 98, 54), 'bed': (70, 72, 58)}.items()}
TOWNS = [(32.8811, 35.5750), (32.8263, 35.5163), (32.7756, 35.5394), (32.7789, 35.6594), (32.828, 35.643), (32.9104, 35.6306), (32.8929, 35.6196)]
TOWNXZ = [local(*t) for t in TOWNS]
# lat, lon, along, across (m), bearing of the long side (deg): as towns.js
TOWN_PATCHES = [(32.8814, 35.5752, 450, 120, 100), (32.8275, 35.5150, 420, 260, 0), (32.7735, 35.5420, 900, 260, 165),
                (32.7792, 35.6585, 420, 140, 95), (32.8285, 35.6440, 90, 60, 20), (32.9104, 35.6306, 280, 200, 30),
                (32.8929, 35.6196, 160, 90, 60), (32.8725, 35.5490, 120, 60, 120), (32.8160, 35.5000, 260, 160, 20),
                (32.7175, 35.5715, 260, 120, 10)]

def ground(x, z, y, slope, aspect):
    """sRGB colour (0-255) of the ground at x, z with height y (above the lake), slope (deg), aspect (rad, 0 = facing north)."""
    n1, n2, n3 = fbm(x, z, 900, 1), fbm(x, z, 160, 7), fbm(x, z, 45, 13, 3)
    south = np.clip(-np.cos(aspect), 0, 1)                     # south-facing slopes dry first
    col = C['grass'] * (1 - n1[..., None] * .4) + C['lush'] * (n1[..., None] * .4)
    col = col * (1 - (south * np.clip((slope - 6) / 20, 0, 1) * .55)[..., None]) + C['dry'] * (south * np.clip((slope - 6) / 20, 0, 1) * .55)[..., None]
    plateau = np.clip((y - 380) / 120, 0, 1)
    col = col * (1 - plateau[..., None] * .6) + C['plateau'] * plateau[..., None] * .6
    # Tabor-oak park forest on the Golan's slopes and plateau, and olive groves round the towns: dark patches.
    oak = np.clip((n2 - .55) * 4, 0, 1) * np.clip((y - 150) / 100, 0, 1) * (x > 3000) * np.clip(1 - (slope - 25) / 10, 0, 1)
    near = np.zeros_like(x)
    for tx, tz in TOWNXZ: near = np.maximum(near, np.clip(1 - np.hypot(x - tx, z - tz) / 2500, 0, 1))
    grove = np.clip((n2 - .45) * 3, 0, 1) * near * (slope < 14) * (y > 4) * (y < 260)
    col = col * (1 - (oak * .7)[..., None]) + C['grove'] * (oak * .7)[..., None]
    col = col * (1 - (grove * .8)[..., None]) + C['grove'] * (grove * .8)[..., None]
    # Fields on the plains near the towns: strips about 40 x 120 m, wheat, barley or fallow (invented layout).
    plain = (slope < 3.5) * (y > 2) * (y < 120) * np.clip(near * 2.2, 0, 1)
    u, v = (x * .8 + z * .6) / 120, (-x * .6 + z * .8) / 40
    cell = np.sin(np.floor(u) * 12.9898 + np.floor(v) * 78.233) * 43758.5453; cell -= np.floor(cell)
    crop = np.where(cell < .45, 0, np.where(cell < .8, 1, 2))
    fcol = np.stack([C['wheat'], C['barley'], C['fallow']])[crop] * (0.92 + 0.16 * n3[..., None])
    col = col * (1 - plain[..., None] * .85) + fcol * (plain[..., None] * .85)
    # The towns' own ground: lanes and courtyards of packed earth and basalt (the same places and sizes as towns.js).
    town = np.zeros_like(x)
    for la, lo, al, ac, br in TOWN_PATCHES:
        tx, tz = local(la, lo); b = np.radians(br)
        s_ = (x - tx) * np.sin(b) + (z - tz) * np.cos(b); t_ = (x - tx) * np.cos(b) - (z - tz) * np.sin(b)
        town = np.maximum(town, np.clip(1.15 - np.hypot(s_ / (al / 2 + 30), t_ / (ac / 2 + 30)), 0, 1) * 4)
    town = np.clip(town, 0, 1) * (0.75 + 0.25 * n3)
    col = col * (1 - town[..., None]) + C['town'] * town[..., None]
    # Rock: limestone at Arbel and the Nitai cliffs, basalt elsewhere; showing on steep ground and in scattered
    # boulder fields on the Golan's and the north shore's basalt.
    lime = ((x > -13500) & (x < -7600) & (z > -5200) & (z < 1500)).astype(np.float32)
    rockc = C['basalt'] * (1 - lime[..., None]) + C['lime'] * lime[..., None]
    rock = np.clip((slope - 24) / 14, 0, 1) * (0.7 + 0.3 * n3) + np.clip((n3 - .62) * 3, 0, 1) * .5 * (1 - lime) * (y > 8)
    rock = np.clip(rock, 0, 1)
    col = col * (1 - rock[..., None]) + rockc * rock[..., None]
    # Shore: a basalt-pebble beach 0 to 1.5 m above the water, reeds and oleanders on flat shores.
    beach = np.clip(1 - (y - .3) / 1.6, 0, 1) * (y > -.6)
    reed = beach * np.clip((n2 - .4) * 3, 0, 1) * (slope < 6)
    col = col * (1 - beach[..., None]) + C['beach'] * beach[..., None]
    col = col * (1 - reed[..., None]) + C['reed'] * reed[..., None]
    col = np.where((y <= -2.99)[..., None], C["bed"], col)
    return col * (0.9 + 0.2 * n3[..., None])

def slope_aspect(x, z, d=30.0):
    hx = (relief(x + d, z) - relief(x - d, z)) / (2 * d)
    hz = (relief(x, z + d) - relief(x, z - d)) / (2 * d)
    hx, hz = np.maximum(hx, -5) * (relief(x, z) > -2.9), np.maximum(hz, -5) * (relief(x, z) > -2.9)
    return np.degrees(np.arctan(np.hypot(hx, hz))), np.arctan2(-hx, -hz)

# ---- near land: 48 x 48 km at 50 m, simplified
NEAR = (-26000, 22000, -30000, 18000)
def grid_mesh(x0, x1, z0, z1, step):
    xs, zs = np.arange(x0, x1 + 1, step, dtype=np.float64), np.arange(z0, z1 + 1, step, dtype=np.float64)
    X, Z = np.meshgrid(xs, zs)
    Y = relief(X, Z)
    nx, nz = len(xs), len(zs)
    i = np.arange((nz - 1) * (nx - 1)); r, c = i // (nx - 1), i % (nx - 1)
    a = r * nx + c
    tri = np.concatenate([np.stack([a, a + nx, a + 1], 1), np.stack([a + 1, a + nx, a + nx + 1], 1)])
    return np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), tri

def simplify(v, t, target, border=True):
    s = pyfqmr.Simplify()
    s.setMesh(v.astype(np.float64), t.astype(np.int32))
    s.simplify_mesh(target_count=target, aggressiveness=6, max_iterations=400, preserve_border=border, verbose=False)
    v2, t2, _ = s.getMesh()
    return v2, t2

def drop_bed(v, t):
    keep = ~(v[t][:, :, 1] <= -2.9).all(1)
    t = t[keep]
    used = np.unique(t); remap = np.full(len(v), -1); remap[used] = np.arange(len(used))
    return v[used], remap[t]

print('near land')
v, t = grid_mesh(*NEAR, 50)
v, t = simplify(v, t, 105000)
v, t = drop_bed(v, t)
print('  ', len(v), 'vertices', len(t), 'triangles')

# ---- far land: to Mount Hermon (2814 m, about 62 km north) and the Gilead hills, at 400 m, with the near square cut out
print('far land')
FAR = (-70000, 66000, -70000, 80000)
fv, ft = grid_mesh(*FAR, 500)
cx = fv[ft][:, :, 0].mean(1); cz = fv[ft][:, :, 2].mean(1)
inside = (cx > NEAR[0] + 200) & (cx < NEAR[1] - 200) & (cz > NEAR[2] + 200) & (cz < NEAR[3] - 200)
ft = ft[~inside]
used = np.unique(ft); remap = np.full(len(fv), -1); remap[used] = np.arange(len(used)); fv, ft = fv[used], remap[ft]
fv, ft = simplify(fv, ft, 30000, border=False)
fv[:, 1] -= 2.0                                 # a skirt: the far land tucks under the near land's edge
print('  ', len(fv), 'vertices', len(ft), 'triangles')

V = np.concatenate([v, fv]); T = np.concatenate([t, ft + len(v)])
sl, asp = slope_aspect(V[:, 0], V[:, 2], 40.0)
col = ground(V[:, 0], V[:, 2], V[:, 1], sl, asp)
# Snow on Hermon in spring: above about 1900 m (photographs of March and April; estimate).
snow = np.clip((V[:, 1] + LAKE - 1900) / 300, 0, 1)
col = col * (1 - snow[:, None]) + np.array([232, 234, 238]) * snow[:, None]
rgba = np.concatenate([np.clip(col, 0, 255).astype(np.uint8), np.full((len(V), 1), 255, np.uint8)], 1)
nfar = len(T) - len(t)
head = np.array([len(V), len(T), len(t)], np.uint32)
(out / 'land.bin').write_bytes(head.tobytes() + V.astype('<f4').tobytes() + rgba.tobytes() + T.astype('<u4').tobytes())

# ---- heights on a 100 m grid over the near square, for the browser
HS = 100
hx = np.arange(NEAR[0], NEAR[1] + 1, HS); hz = np.arange(NEAR[2], NEAR[3] + 1, HS)
HX, HZ = np.meshgrid(hx, hz)
hgrid = np.clip(np.round(relief(HX, HZ) * 10), -32768, 32767).astype('<i2')
(out / 'height.bin').write_bytes(hgrid.tobytes())

# ---- ground colour over the basin
BOX = (-14000, 12000, -19000, 7000)
R = 2048
px = BOX[0] + (np.arange(R) + .5) / R * (BOX[1] - BOX[0])
pz = BOX[3] - (np.arange(R) + .5) / R * (BOX[3] - BOX[2])            # image row 0 is north
PX, PZ = np.meshgrid(px, pz)
PY = relief(PX, PZ)
sl, asp = slope_aspect(PX, PZ, 15.0)
img = ground(PX, PZ, PY, sl, asp)
Image.fromarray(np.clip(img + .5, 0, 255).astype(np.uint8)).save(out / 'ground.jpg', quality=88, optimize=True)

Image.fromarray((inlake(*geo(PX, PZ)) * 255).astype(np.uint8)).resize((1024, 1024), Image.BILINEAR).save(out / 'lake.png', optimize=True)

meta = {
    'origin': ORIGIN, 'lake': LAKE, 'kx': KX, 'kz': KZ,
    'near': {'x0': NEAR[0], 'x1': NEAR[1], 'z0': NEAR[2], 'z1': NEAR[3]},
    'height': {'step': HS, 'nx': len(hx), 'nz': len(hz), 'x0': NEAR[0], 'z0': NEAR[2]},
    'box': {'x0': BOX[0], 'x1': BOX[1], 'z0': BOX[2], 'z1': BOX[3]},
    'lakeLevel': 'AD 30 spring, estimate',
    'credit': ['Terrain produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.'],
}
(out / 'site.json').write_text(json.dumps(meta))
print('done', (out / 'land.bin').stat().st_size // 1024, 'KB land,', (out / 'ground.jpg').stat().st_size // 1024, 'KB ground')

"""The Great Wall's surroundings at Huanghuacheng, Beijing: elevation, satellite colour, the wall's line and towers.
Run: uv run --with numpy --with rasterio --with pillow assets-src/wall/prepare_site.py
Inputs, in assets-src/wall/.cache (not committed):
  Copernicus_DSM_COG_10_N40_00_E116_00 (GLO-30; (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH
  2014-2018, provided under COPERNICUS by the European Union and ESA), as N40_00_E116_00.tif
  hhc.json: OpenStreetMap's wall, towers and water in 40.38-40.45 N, 116.28-116.40 E ((c) OpenStreetMap
  contributors, ODbL)
Imagery: Sentinel-2 cloudless 2016 by EOX IT Services GmbH (modified Copernicus Sentinel data 2016), CC BY 4.0.
Local frame: metres, x east, z north, y up from the wall's ground at ORIGIN.
"""
import json, math, subprocess, hashlib
from pathlib import Path
import numpy as np, rasterio
from PIL import Image

here = Path(__file__).resolve().parent
cache = here / '.cache'
out = here.parents[1] / 'apps/wall/public/site'
out.mkdir(parents=True, exist_ok=True)
# On the Shihuyu section, by tower 256: between Shihuyu and Huanghuacheng villages.
ORIGIN = (40.4140622, 116.3219144)
KX, KZ = math.cos(math.radians(ORIGIN[0])) * 6378137 * math.pi / 180, 6378137 * math.pi / 180
local = lambda lat, lon: ((lon - ORIGIN[1]) * KX, (lat - ORIGIN[0]) * KZ)

dem = rasterio.open(cache / 'N40_00_E116_00.tif')
H, T = dem.read(1).astype(np.float64), dem.transform
def height(lat, lon):
    c = (np.asarray(lon) - T.c) / T.a - .5; r = (np.asarray(lat) - T.f) / T.e - .5
    c = np.clip(c, 0, H.shape[1] - 1.001); r = np.clip(r, 0, H.shape[0] - 1.001)
    a, b = c.astype(int), r.astype(int); u, v = c - a, r - b
    return (H[b, a] * (1 - u) + H[b, a + 1] * u) * (1 - v) + (H[b + 1, a] * (1 - u) + H[b + 1, a + 1] * u) * v
base = float(height(*ORIGIN))

def grid(size, extent):
    t = np.linspace(-.5, .5, size) * extent
    e, n = np.meshgrid(t, t)                       # rows south to north
    return ORIGIN[0] + n / KZ, ORIGIN[1] + e / KX
meta = {'origin': ORIGIN, 'referenceElevation': base}
for name, size, extent in (('near', 257, 5000), ('far', 257, 40000)):
    lat, lon = grid(size, extent)
    h = (height(lat, lon) - base).astype('<f4')
    (out / f'{name}-height.bin').write_bytes(h.tobytes())
    meta[name] = {'resolution': size, 'extent': extent, 'min': float(h.min()), 'max': float(h.max())}

def tile(z, x, y):
    url = f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
    p = cache / (hashlib.sha1(url.encode()).hexdigest() + '.jpg')
    if not p.exists():
        subprocess.run(['curl', '-sfL', '--retry', '3', '-m', '60', '-o', str(p), url], check=True)
    return np.asarray(Image.open(p).convert('RGB'), np.float32)
for name, size, extent, z in (('near', 1024, 5000, 14), ('far', 2048, 40000, 13)):
    lat, lon = grid(size, extent); s = 2 ** z * 256
    X = (lon + 180) / 360 * s; Y = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * s
    x0, x1, y0, y1 = int(X.min() // 256), int(X.max() // 256), int(Y.min() // 256), int(Y.max() // 256)
    big = np.concatenate([np.concatenate([tile(z, x, y) for x in range(x0, x1 + 1)], 1) for y in range(y0, y1 + 1)], 0)
    x = np.clip(X - x0 * 256 - .5, 0, big.shape[1] - 1.001); y = np.clip(Y - y0 * 256 - .5, 0, big.shape[0] - 1.001)
    a, b = x.astype(int), y.astype(int); u, v = (x - a)[..., None], (y - b)[..., None]
    img = (big[b, a] * (1 - u) + big[b, a + 1] * u) * (1 - v) + (big[b + 1, a] * (1 - u) + big[b + 1, a + 1] * u) * v
    # The cloudless mosaic is tone-compressed and dark: bring its hillsides to the June green measured in photographs
    # of Huanghuacheng (about 84 100 67), leaving bright roofs and fields below white.
    if name == 'near': gain = np.array([104, 118, 76]) / np.median(img.reshape(-1, 3), 0)
    q = img / 255; img = 255 * q * gain / (1 + q * (gain - 1))
    Image.fromarray(np.clip(img[::-1] + .5, 0, 255).astype(np.uint8)).save(out / f'{name}.jpg', quality=86, optimize=True)

walls, towers, water = [], [], []
for e in json.load(open(cache / 'hhc.json'))['elements']:
    tags = e.get('tags', {})
    if tags.get('historic') == 'citywalls' or tags.get('barrier') == 'city_wall':
        walls.append({'id': e['id'], 'name': tags.get('name'), 'points': [
            [round(v, 2) for v in (*local(p['lat'], p['lon']), float(height(p['lat'], p['lon'])) - base)] for p in e['geometry']]})
    elif tags.get('man_made') == 'tower':
        x, z = local(e['lat'], e['lon'])
        towers.append({'id': e['id'], 'name': tags.get('name'), 'x': round(x, 2), 'z': round(z, 2), 'y': round(float(height(e['lat'], e['lon'])) - base, 2)})
    elif tags.get('natural') == 'water' and e['type'] == 'way':
        water.append({'name': tags.get('name:en') or tags.get('name'), 'points': [[round(v, 2) for v in local(p['lat'], p['lon'])] for p in e['geometry']]})
meta |= {'walls': walls, 'towers': towers, 'water': water, 'credit': [
    'Terrain produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.',
    'Wall line, towers and water (c) OpenStreetMap contributors, ODbL.',
    'Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0.']}
(out / 'site.json').write_text(json.dumps(meta, ensure_ascii=False))
length = lambda w: sum(math.dist(a[:2], b[:2]) for a, b in zip(w['points'], w['points'][1:]))
print('base', round(base, 1), {k: meta[k] for k in ('near', 'far')})
for w in sorted(walls, key=lambda w: min(math.hypot(p[0], p[1]) for p in w['points'])):
    print(w['id'], w['name'], 'pts', len(w['points']), 'm', round(length(w)), 'nearest', round(min(math.hypot(p[0], p[1]) for p in w['points'])))
print('towers', len(towers), 'water', len(water))

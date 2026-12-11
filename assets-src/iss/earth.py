"""The Earth under the lap: one real day's satellite pictures, sharp along the ground track. python3 earth.py <work folder> <app's public/earth folder>

Day: VIIRS on NOAA-20, 18 September 2026 (NASA GIBS). Night: Black Marble 2016 (NASA GIBS).
"""
import concurrent.futures as cf, io, json, os, subprocess, sys, urllib.request
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from orbit import N, RE, T, frame

WORK, OUT = sys.argv[1:3]
os.makedirs(WORK + '/t', exist_ok=True); os.makedirs(OUT, exist_ok=True)
DAY = '2026-09-18'
U0, LON0 = np.radians(-115), np.radians(-25) + 7.2921159e-5 * np.radians(115) / N   # t = 0; the rising node comes at 25 W
LAYERS = {'sea': ('MODIS_Water_Mask/default/250m', 'png'), 'day': (f'VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/{DAY}/250m', 'jpg'), 'night': ('VIIRS_Black_Marble/default/2016-01-01/500m', 'png')}

def tile(layer, z, r, c):
    path, ext = LAYERS[layer]
    f = f'{WORK}/t/{layer}-{z}-{r}-{c}.{ext}'
    if not os.path.exists(f):
        for _ in range(4):
            try:
                b = urllib.request.urlopen(f'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/{path}/{z}/{r}/{c}.{ext}', timeout=60).read()
                open(f, 'wb').write(b)
                break
            except Exception as e:
                err = e
        else:
            print('missing', layer, z, r, c, err)
            return np.zeros((512, 512, 3), np.uint8)
    return np.asarray(Image.open(f).convert('RGB'))

def sample(layer, z, lat, lon):
    """Pictures of a layer at places (degrees), smoothly."""
    d = 0.5625 / 2 ** z
    y, x = (90 - lat) / d - 0.5, ((lon + 180) % 360) / d - 0.5
    W, H = int(round(360 / d)), int(round(180 / d))
    r, c = np.clip(y // 512, 0, (H - 1) // 512).astype(int), ((x % W) // 512).astype(int)
    need = set(zip(r.ravel().tolist(), c.ravel().tolist()))
    for rr, cc in list(need):
        for a, b in ((0, 1), (1, 0), (1, 1)):
            need.add((min(rr + a, (H - 1) // 512), (cc + b) % max(1, -(-W // 512))))
    with cf.ThreadPoolExecutor(8) as ex:
        got = dict(zip(need, ex.map(lambda k: tile(layer, z, *k), need)))
    res = np.zeros(lat.shape + (3,), np.float32)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    for dy in (0, 1):
        for dx in (0, 1):
            xx, yy = (x0 + dx) % W, np.clip(y0 + dy, 0, H - 1)
            w = (fx if dx else 1 - fx) * (fy if dy else 1 - fy)
            rr, cc = yy // 512, xx // 512
            px = np.zeros(lat.shape + (3,), np.float32)
            for key in set(zip(rr.ravel().tolist(), cc.ravel().tolist())):
                m = (rr == key[0]) & (cc == key[1])
                px[m] = got[key][yy[m] % 512, xx[m] % 512]
            res += w * px
    return res

def ground(s, a):
    """Places: `s` seconds along the lap, `a` radians to starboard (right of the track), as unit vectors."""
    r, _ = frame(s, U0, LON0)
    r2, _ = frame(np.asarray(s) + 1.0, U0, LON0)
    v = r2 - r                                  # the way the track runs over the turning ground
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    right = np.cross(v, r)
    return r * np.cos(a)[..., None] + right * np.sin(a)[..., None]

def latlon(p):
    return np.degrees(np.arcsin(np.clip(p[..., 2], -1, 1))), np.degrees(np.arctan2(p[..., 1], p[..., 0]))

def ktx(im, name, *flags):
    f = f'{WORK}/{name}.png'; im.save(f)
    subprocess.run(['basisu', '-ktx2', '-etc1s', '-mipmap', '-mip_clamp', '-comp_level', '2', *flags, f, '-output_file', f'{OUT}/{name}.ktx2'], check=True, stdout=subprocess.DEVNULL)
    os.remove(f)

what = sys.argv[3] if len(sys.argv) > 3 else 'all'
r, v = frame(0, U0, LON0); r2, _ = frame(1, U0, LON0)
GS = np.linalg.norm(r2 - r) * RE               # km/s over the ground
PX = 1024
rows = []
def strip(kind, layer, z, km, across, u_from, u_to, flags):
    """Tiles `km` square from u_from to u_to (degrees round the orbit), `across` of them side by side."""
    s0, s1 = (np.radians(u_from) - U0) / N, (np.radians(u_to) - U0) / N
    n = int(np.ceil((s1 - s0) * GS / km))
    ds = (s1 - s0) / n
    for i in range(n):
        for j in range(across):
            name = f'{kind}-{i}-{j}'
            a0 = (j - across / 2) * km / RE; a1 = a0 + km / RE
            rows.append(dict(kind=kind, name=name, s0=round(s0 + i * ds, 2), s1=round(s0 + (i + 1) * ds, 2), a0=round(a0, 6), a1=round(a1, 6)))
            if what == 'list' or os.path.exists(f'{OUT}/{name}.ktx2'):
                continue
            # along the track up the picture (its top is farther on), starboard to the right
            t = (np.arange(PX) + 0.5) / PX
            s, a = np.meshgrid(s0 + (i + 1 - t) * ds, a0 + t * (a1 - a0), indexing='ij')
            lat, lon = latlon(ground(s, a))
            im = sample(layer, z, lat, lon)
            if layer == 'night':
                lum = im.max(-1)
                base = np.array([20, 30, 60])
                im = np.clip((im - 46) * 1.22, 0, 255)
            ktx(Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)), name, *flags)
        print(kind, i + 1, 'of', n, flush=True)
strip('day', 'day', 7, 614, 2, -108, 112, ['-q', '200'])
strip('night', 'night', 6, 1228, 1, 92, 248, ['-q', '160'])
def storms():
    """Where the night side has great bright clouds in the day's picture, within sight of the track: some get lightning."""
    H = 256
    lat, lon = np.meshgrid(90 - (np.arange(H) + 0.5) * 180 / H, -180 + (np.arange(2 * H) + 0.5) * 360 / (2 * H), indexing='ij')
    white = np.asarray(Image.fromarray(sample('day', 2, lat, lon).min(-1).astype(np.uint8)).resize((2 * H, H)), float)
    cl, sl, co, so = np.cos(np.radians(lat)), np.sin(np.radians(lat)), np.cos(np.radians(lon)), np.sin(np.radians(lon))
    places = np.stack([cl * co, cl * so, sl], -1)
    u = np.radians(np.arange(100, 262, 1.5))
    track, _ = frame((u - U0) / N, U0, LON0)
    snow = (lon > 72) & (lon < 104) & (lat > 26)
    ok = (white > 165) & ~snow & (np.abs(lat) < 38) & ((places @ track.T).max(-1) > np.cos(np.radians(13)))
    found = places[ok]; order = np.argsort(-white[ok]); keep = []
    for i in order:
        if all(found[i] @ k < np.cos(np.radians(1.6)) for k in keep): keep.append(found[i])
        if len(keep) == 60: break
    return [[round(float(x), 4) for x in k] for k in keep]
json.dump(dict(u0=float(U0), lon0=float(LON0), tiles=rows, storms=storms()), open(f'{OUT}/earth.json', 'w'), separators=(',', ':'))

if what == 'all':
    H = 4096
    lat, lon = np.meshgrid(90 - (np.arange(H) + 0.5) * 180 / H, -180 + (np.arange(2 * H) + 0.5) * 360 / (2 * H), indexing='ij')
    for layer, z, name, q in (('day', 4, 'day', '190'), ('night', 4, 'night', '150')):
        im = np.concatenate([sample(layer, z, lat[k:k + 512], lon[k:k + 512]) for k in range(0, H, 512)])
        if layer == 'day':
            gone = im.max(-1) < 4
            im[gone & (np.abs(lat) > 60)] = 235
        else:
            im = np.clip((im - 46) * 1.22, 0, 255)
        img = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8))
        img.resize((1024, 512), Image.LANCZOS).save(f'{WORK}/look-{name}.jpg')
        if layer == 'night':
            img = img.resize((4096, 2048), Image.LANCZOS)
        ktx(img, name, '-q', q)

if what in ('all', 'sea'):
    # Where there is sea (NASA's MODIS water mask), for the Sun's glint on it.
    H = 2048
    lat, lon = np.meshgrid(90 - (np.arange(H) + 0.5) * 180 / H, -180 + (np.arange(2 * H) + 0.5) * 360 / (2 * H), indexing='ij')
    im = np.concatenate([sample('sea', 4, lat[k:k + 256], lon[k:k + 256]) for k in range(0, H, 256)])
    print('sea', [np.percentile(im[..., k], (5, 30, 60, 95)) for k in range(3)], im[H // 2, 600], im[int(H * 0.36), int(2 * H * 0.53)])
    sea = im[..., 2] > im[..., 0] + 8
    Image.fromarray((sea * 255).astype(np.uint8)).resize((H, H // 2), Image.BOX).quantize(16).save(f'{OUT}/sea.png', optimize=True)

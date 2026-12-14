"""The ground round the citadel, where it really is (apps/mpc/public/models/site-terrain.json and site-*-height.bin).

The citadel model stands on the real mountains: Huayna Picchu at the north end of its ridge, Machu Picchu mountain
at the south, the Urubamba's canyon 400 to 500 m below on three sides. Until 2026-12-13 the scene flattened the
ground for 350 m round the model and blended back to the relief by 600 m, so the citadel sat on a green plain.

1. Placement. The model is carried onto the map by the similarity fit to OpenStreetMap's named landmarks that
   masonry_zones.py uses (four anchors; scale 1.043, turned 19.6 degrees, residuals 13 to 21 m). Its height: the
   median difference between the ground under every upward face of the model and the Copernicus DEM there,
   2388 m for the model's zero (5-95%: 2375-2416 m; the Main Plaza then stands at 2435 m, the Intihuatana at 2460).
2. Ground. Copernicus GLO-30 (ESA, 30 m, 2021) inside 10 km; the old Mapzen ranges beyond, to 40 km. Under the
   model the ground is kept just below its lowest floor within 10 m; outside, it rises from the model's edge to the
   DEM over 40 m, so the terraces meet the slope.
3. Summits. Radar DEMs lose needle peaks (layover and voids on 60-degree slopes): both Copernicus and SRTM put
   Huayna Picchu 150 m too low and 120 m off its summit. Each named summit OpenStreetMap gives a surveyed height for
   is restored to that height in its own shape, merged into the DEM with a soft maximum: Huayna Picchu 2693 m, a
   58-degree horn cut by gullies; Putucusi 2620, a granite dome; Huchuy Picchu 2479 and Machu Picchu mountain 3061,
   cones of 40 and 45 degrees. Shapes are from photographs; the heights and summits from OpenStreetMap.
All grids are in the east-north frame of the old terrain (centre -13.1635, -72.5462); the scene turns them onto the
model with the transform in site-terrain.json. Heights are stored in the model's units (metres / 1.043, from 2388 m).

    ~/miniforge3/bin/python3 -I assets-src/machu/site_terrain.py
Needs numpy, scipy, Pillow and tifffile (+ imagecodecs, for the DEM's compression); Blender on PATH for the model
(masonry_zones.model_triangles). Downloads go to assets-src/machu/.cache.
"""
import json
import math
import pathlib
import subprocess
import sys
import urllib.parse
import urllib.request

import numpy as np
from scipy import ndimage

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import masonry_zones as mz  # noqa: E402

ROOT = HERE.parents[1]
MODELS = ROOT / 'apps/mpc/public/models'
CACHE = mz.CACHE
UA = mz.UA
R_EARTH = 6371008.8
CENTER = (-13.1635, -72.5462)          # the old terrain's and the imagery's centre
COP_URL = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S14_00_W073_00_DEM/Copernicus_DSM_COG_10_S14_00_W073_00_DEM.tif'
NEAR = dict(extent=3200, resolution=321)   # 10 m
MID = dict(extent=10000, resolution=401)   # 25 m
FAR_EXTENT, FAR_RES = 40000, 257           # the old Mapzen ring (andes-far-height.bin)
JOIN = 40.0                                # metres from the model's edge to the DEM
SUMMITS = {'Montaña Huayna Picchu': 2693, 'Huchuy Picchu': 2479, 'Cerro Putukusi': 2620, 'Montaña Machupicchu': 3061.28}
# Shape of each restored summit: horn (slope in degrees, gullied), cone (slope), dome (fall in metres at 260 m).
SHAPES = {'Montaña Huayna Picchu': ('horn', 58), 'Huchuy Picchu': ('cone', 40), 'Cerro Putukusi': ('dome', 150),
          'Montaña Machupicchu': ('cone', 45)}


def en(lat, lon, c=CENTER):
    return np.array([(lon - c[1]) * math.pi / 180 * R_EARTH * math.cos(math.radians(c[0])),
                     (lat - c[0]) * math.pi / 180 * R_EARTH])


def fit():
    """Model (Blender x, y) -> east, north about CENTER: p = s R m + t."""
    data = mz.osm()
    named = {e['tags']['name']: en(e['lat'], e['lon']) for e in data['elements']
             if e['type'] == 'node' and 'name' in e.get('tags', {})}
    groups = mz.wall_groups(mz.model_triangles())
    curved = [g for g in groups if g['directions'] >= 10 and (g['hi'] - g['lo'])[:2].max() < 40]
    torreon = (curved[0]['lo'][:2] + curved[0]['hi'][:2]) / 2
    M = np.array([torreon if k == 'Templo del Sol' else a[2] for k, a in mz.ANCHORS.items()], float)
    O = np.array([named[k] for k in mz.ANCHORS])
    mc, oc = M.mean(0), O.mean(0)
    U, S, Vt = np.linalg.svd((M - mc).T @ (O - oc))
    Rm = (U @ Vt).T
    assert np.linalg.det(Rm) > 0
    s = S.sum() / ((M - mc) ** 2).sum()
    t = oc - s * Rm @ mc
    res = np.linalg.norm((s * (Rm @ M.T)).T + t - O, axis=1)
    print(f'fit: scale {s:.4f}, turned {math.degrees(math.atan2(Rm[1, 0], Rm[0, 0])):.1f} deg, residuals {res.round(1)} m')
    return s, Rm, t


def copernicus():
    import tifffile
    path = mz.cached('copernicus_S14_W073.tif', lambda: urllib.request.urlopen(
        urllib.request.Request(COP_URL, headers={'User-Agent': UA}), timeout=600).read())
    with tifffile.TiffFile(path) as f:
        page = f.pages[0]
        assert page.tags[33922].value[3:5] == (-73.0, -13.0), 'unexpected tile origin'
        z = page.asarray().astype(np.float64)
    step = 1 / 3600

    def sample(P):
        lat = CENTER[0] + P[..., 1] / R_EARTH * 180 / math.pi
        lon = CENTER[1] + P[..., 0] / (R_EARTH * math.cos(math.radians(CENTER[0]))) * 180 / math.pi
        return ndimage.map_coordinates(z, [(-13 - lat) / step, (lon + 73) / step], order=3, mode='nearest')
    return sample


def summits():
    q = ('[out:json][timeout:60];node["natural"="peak"](-13.20,-72.58,-13.13,-72.50);out;')
    req = lambda: urllib.request.urlopen(urllib.request.Request(
        'https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': q}).encode(),
        headers={'User-Agent': UA}), timeout=180).read()
    data = json.loads(mz.cached('osm_peaks.json', req).read_text())
    found = {e['tags']['name']: en(e['lat'], e['lon']) for e in data['elements'] if e.get('tags', {}).get('name') in SUMMITS}
    assert set(found) == set(SUMMITS), set(SUMMITS) - set(found)
    return [(name, found[name], SUMMITS[name]) for name in SUMMITS]


def restore_summits(P, h, peaks):
    """Soft maximum of the DEM and each summit's surveyed shape: a gullied horn, a granite dome or a plain cone."""
    for name, at, top in peaks:
        kind, size = SHAPES[name]
        d = P - at
        r = np.hypot(d[..., 0], d[..., 1])
        a = np.arctan2(d[..., 1], d[..., 0])
        if kind == 'dome':
            # Putucusi: bare granite rounded over, steepening down its flanks.
            peak = top - size * (r / 260) ** 2
        else:
            # Steeper on some faces than others, rounded over the top 15 m.
            k = math.tan(math.radians(size)) * (1 + .16 * np.sin(2 * a + 1.3) + .09 * np.sin(5 * a + .4))
            peak = top - k * (np.sqrt(r ** 2 + 15 ** 2) - 15)
            if kind == 'horn':
                # Huayna Picchu's faces are cut by gullies between granite ribs, deepening down the slope.
                rib = 1 - np.abs(np.sin(4.5 * a + .8 * np.sin(2 * a + 1) + r / 160))
                peak -= .11 * r * (1 - rib) ** 2
        soft = 12.0
        h = np.maximum(h, peak) + soft * np.log1p(np.exp(-np.abs(h - peak) / soft))
        print(f'{name}: {top} m restored ({kind})')
    return h


def footprint(T):
    """The model's top surface on a 1 m grid (Blender x, y), NaN outside."""
    X = np.arange(-160, 160.01, 1.0)
    Y = np.arange(-280, 280.01, 1.0)
    H = np.full((len(Y), len(X)), np.nan)
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    nz = n[:, 2] / (np.linalg.norm(n, axis=1) + 1e-12)
    for tri in T[np.abs(nz) >= .2]:
        (x0, y0), (x1, y1) = tri[:, :2].min(0), tri[:, :2].max(0)
        i0, i1 = int(np.ceil(x0 + 160)), int(np.floor(x1 + 160))
        j0, j1 = int(np.ceil(y0 + 280)), int(np.floor(y1 + 280))
        if i1 < i0 or j1 < j0:
            continue
        gx, gy = np.meshgrid(X[i0:i1 + 1], Y[j0:j1 + 1])
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = tri
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(det) < 1e-9:
            continue
        l1 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / det
        l2 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / det
        l3 = 1 - l1 - l2
        m = (l1 >= -1e-6) & (l2 >= -1e-6) & (l3 >= -1e-6)
        sub = H[j0:j1 + 1, i0:i1 + 1]
        sub[m] = np.fmax(sub[m], (l1 * az + l2 * bz + l3 * cz)[m])
    inside = ndimage.binary_fill_holes(ndimage.binary_closing(np.isfinite(H), iterations=3))
    # Lowest floor within 10 m: ground kept under it never shows through the model.
    low = ndimage.minimum_filter(np.where(np.isfinite(H), H, np.inf), size=21)
    low = np.where(np.isfinite(low), low, np.nan)
    low = np.where(inside & np.isnan(low), np.nanmin(H), low)
    # Outside: distance to the model's edge and the floor there.
    dist, (jj, ii) = ndimage.distance_transform_edt(~inside, return_indices=True)
    edge = low[jj, ii]
    return X, Y, inside, low, dist, edge


def grid(extent, res):
    c = np.linspace(-extent / 2, extent / 2, res)
    x, y = np.meshgrid(c, c)       # rows south to north, columns west to east
    return np.stack([x, y], -1)


def bilinear(Z, extent, P):
    n = Z.shape[0]
    u = (P[..., 0] / extent + .5) * (n - 1)
    v = (P[..., 1] / extent + .5) * (n - 1)
    return ndimage.map_coordinates(Z, [v, u], order=1, mode='nearest')


IMAGERY = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'


def site_imagery(extent, size, z=15):
    """Sentinel-2 cloudless (EOX, 2016) for the near grid, north up, uncompressed: the shared 10 km KTX2 image's
    4x4 compression blocks are 20 m across and showed as scales on the slopes close by."""
    from PIL import Image
    t = np.linspace(-.5, .5, size) * extent
    east, north = np.meshgrid(t, t)
    lat = CENTER[0] + np.degrees(north / 6378137.0)
    lon = CENTER[1] + np.degrees(east / (6378137.0 * math.cos(math.radians(CENTER[0]))))
    X = (lon + 180) / 360 * 256 * 2 ** z
    Y = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * 256 * 2 ** z
    x0, x1, y0, y1 = int(X.min() // 256), int(X.max() // 256), int(Y.min() // 256), int(Y.max() // 256)
    sources, rows = [], []
    for ty in range(y0, y1 + 1):
        row = []
        for tx in range(x0, x1 + 1):
            url = IMAGERY.format(z=z, x=tx, y=ty)
            # curl: urllib stalls about a minute on every tile from this server.
            path = mz.cached(f's2c_{z}_{tx}_{ty}.jpg', lambda: subprocess.run(
                ['curl', '-sfL', '--retry', '3', '-m', '60', '-A', UA, url], check=True, capture_output=True).stdout)
            sources.append(url)
            row.append(np.asarray(Image.open(path).convert('RGB'), np.float32))
        rows.append(np.concatenate(row, 1))
    big = np.concatenate(rows, 0)
    # The tiles are heavy JPEG: 8 x 8 blocks 37 m across, read as scales on the slopes. Sentinel-2 resolves 10 m,
    # so smoothing to that (sigma 2 px, 9 m) takes the blocks and nothing real.
    big = np.stack([ndimage.gaussian_filter(big[..., c], 2.0) for c in range(3)], -1)
    rgb = np.stack([ndimage.map_coordinates(big[..., c], [Y - y0 * 256 - .5, X - x0 * 256 - .5], order=1, mode='nearest')
                    for c in range(3)], -1)[::-1]
    Image.fromarray(np.clip(rgb + .5, 0, 255).astype(np.uint8)).save(
        ROOT / 'apps/mpc/public/materials/site-near.jpg', quality=88, optimize=True, progressive=True)
    return sources


def main():
    s, Rm, t = fit()
    base = None
    T = mz.model_triangles()
    cop = copernicus()
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    area = np.linalg.norm(n, axis=1)
    up = (n[:, 2] / (area + 1e-12) > .9) & (area > 1e-3)
    C = T[up].mean(1)
    diff = cop((s * (Rm @ C[:, :2].T)).T + t) - C[:, 2] * s
    base = float(np.round(np.median(diff), 1))
    print(f'model zero at {base} m (5-95%: {np.percentile(diff, 5):.0f}-{np.percentile(diff, 95):.0f})')
    peaks = summits()
    X, Y, inside, low, dist, edge = footprint(T)

    def model_xy(P):
        return (Rm.T @ (P.reshape(-1, 2) - t).T).T.reshape(P.shape) / s

    def site(P, h):
        """Model units, with the model's ground joined in."""
        y = (h - base) / s
        m = model_xy(P)
        u, v = m[..., 0] + 160, m[..., 1] + 280
        ok = (u >= 0) & (u <= len(X) - 1) & (v >= 0) & (v <= len(Y) - 1)
        ui, vi = np.clip(np.round(u).astype(int), 0, len(X) - 1), np.clip(np.round(v).astype(int), 0, len(Y) - 1)
        ins = ok & inside[vi, ui]
        d = np.where(ok, dist[vi, ui], np.inf)
        # Outside the 1 m raster everything is far from the model.
        e = np.where(ok, edge[vi, ui], 0)
        w = np.clip(d / JOIN, 0, 1)
        w = w * w * (3 - 2 * w)
        y = np.where(ins, low[vi, ui] - .3, np.where(d < JOIN, (e - .3) * (1 - w) + y * w, y))
        return y

    far_old = np.fromfile(MODELS / 'andes-far-height.bin', '<f4').reshape(FAR_RES, FAR_RES).astype(np.float64)
    far_ref = json.loads((MODELS / 'andes.json').read_text())['referenceElevation']
    far = (far_old + far_ref - base) / s
    Pm = grid(MID['extent'], MID['resolution'])
    mid = site(Pm, restore_summits(Pm, cop(Pm), peaks))
    Pn = grid(NEAR['extent'], NEAR['resolution'])
    near = site(Pn, restore_summits(Pn, cop(Pn), peaks))
    # Each grid's outermost cell blends into the grid round it, so they meet without cracks.
    def band(P, h, outer, outer_extent, outer_step, extent):
        e = np.maximum(np.abs(P[..., 0]), np.abs(P[..., 1]))
        k = np.clip(1 - (extent / 2 - e) / outer_step, 0, 1)
        return h + (bilinear(outer, outer_extent, P) - h) * k
    mid = band(Pm, mid, far, FAR_EXTENT, FAR_EXTENT / (FAR_RES - 1), MID['extent'])
    near = band(Pn, near, mid, MID['extent'], MID['extent'] / (MID['resolution'] - 1), NEAR['extent'])
    files = {}
    for name, h in (('near', near), ('mid', mid), ('far', far)):
        f = f'site-{name}-height.bin'
        h.astype('<f4').tofile(MODELS / f)
        files[name] = f
        print(name, h.shape, f'{h.min():.0f} to {h.max():.0f}')
    imagery = site_imagery(NEAR['extent'], 1024)
    meta = {
        'center': CENTER,
        'imagery': {'texture': '../materials/site-near.jpg', 'extent': NEAR['extent'], 'zoom': 15, 'sources': imagery,
                    'credit': 'Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0, https://s2maps.eu'},
        'modelZero': base,
        'toMap': {'scale': round(s, 6), 'rotation': [[round(v, 6) for v in r] for r in Rm.tolist()],
                  'offset': [round(v, 3) for v in t.tolist()],
                  'note': 'east, north (metres about center) = scale * rotation * (-x, -z) + offset, from the scene (x, z); heights are (elevation - modelZero) / scale'},
        'grids': {
            'near': {**NEAR, 'file': files['near']},
            'mid': {**MID, 'file': files['mid']},
            'far': {'extent': FAR_EXTENT, 'resolution': FAR_RES, 'file': files['far']},
        },
        'format': 'little-endian float32, scene units; rows south to north, columns west to east',
        'sources': {
            'near and mid': COP_URL,
            'far': 'andes-far-height.bin (Mapzen Terrain Tiles, zoom 12)',
            'summits': {k: v for k, v in SUMMITS.items()},
        },
    }
    (MODELS / 'site-terrain.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()

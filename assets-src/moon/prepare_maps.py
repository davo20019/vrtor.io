"""The Moon's and Earth's maps for apps/moon, from NASA's (fetch.sh).
Run: python3 -I prepare_maps.py <folder fetch.sh filled, its dl/> <scratch folder>

- moon-base.jpg    2048x1024, the whole Moon: albedo (grey, red channel), the terrain's slope east and north (green,
                   blue). First to load.
- moon-height.png  1024x512, the whole Moon's elevation, 8 bits: shapes the limb.
- moon-slope.ktx2  4096x4096, longitudes 200 E to 40 E (what is sunlit and in view during the flyby), all latitudes:
                   slope east (grey), slope north (alpha).
- moon-shade.ktx2  the same area: colour, and how high the ground toward the Sun stands (alpha), for true shadows.
- earth.jpg        2048x1024, Earth on 6 April 2026 from NOAA-20; night.jpg its lights; sky.jpg the Milky Way.

The Sun stood over 1 N, 305 E, so ground west of that has it to the east and ground east of it to the west: the
shadow channel is the angle of the highest ground that way along the great circle, -4 to 28 degrees over 0 to 255.
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter
Image.MAX_IMAGE_PIXELS = None
DL, TMP = Path(sys.argv[1]), Path(sys.argv[2])
OUT = Path(__file__).resolve().parents[2] / 'apps/moon/public/maps'
OUT.mkdir(parents=True, exist_ok=True)
R = 1737.4
LON0, SPAN, N = 200.0, 200.0, 4096
SUN_LON = 305.0
SLOPE = 0.6            # the slope (rise over run) at either end of 0..255


def dem():
  a = np.asarray(Image.open(DL / 'ldem_64_uint.tif')).astype(np.float32)
  return (a - 20000) * 0.0005     # half-metres above 10 km below the mean radius, to km


def sample(img, lon, lat, order=1):
  """An equirectangular map centred on 0 E (columns 180 W to 180 E) at longitudes and latitudes (degrees)."""
  h, w = img.shape[:2]
  x = ((lon + 180) % 360) / 360 * w - 0.5
  y = (90 - lat) / 180 * h - 0.5
  return map_coordinates(img, [np.clip(y, 0, h - 1), x], order=order, mode='grid-wrap')


def shrink(a, h, w):
  return np.asarray(Image.fromarray(a, mode='F').resize((w, h), Image.BOX if a.shape[0] % h == 0 else Image.LANCZOS))


def slopes(z, dlon, dlat, lat):
  """Rise over run to the east and to the north."""
  e = np.gradient(z, axis=1) / (R * np.radians(dlon) * np.maximum(np.cos(np.radians(lat)), 0.03))[:, None]
  n = -np.gradient(z, axis=0) / (R * np.radians(dlat))
  return e, n


byte = lambda a: np.clip(np.round(a), 0, 255).astype(np.uint8)
enc = lambda s: byte((s / SLOPE * 0.5 + 0.5) * 255)

z = dem()
print('elevation km', z.min(), z.max())
color = np.asarray(Image.open(DL / 'lroc_color_16bit_srgb_8k.tif').convert('RGB'))

# ---- the whole Moon, small
zb = shrink(z, 1024, 2048)
lat = 90 - (np.arange(1024) + .5) * 180 / 1024
e, n = slopes(zb, 360 / 2048, 180 / 1024, lat)
grey = np.asarray(Image.fromarray(color).resize((2048, 1024), Image.LANCZOS).convert('L'))
Image.fromarray(np.dstack([grey, enc(e), enc(n)])).save(OUT / 'moon-base.jpg', quality=90, subsampling=0)
zh = shrink(z, 512, 1024)
Image.fromarray(byte((zh + 9.5) / 20.5 * 255)).save(OUT / 'moon-height.png', optimize=True)

# ---- the sharp half
lon = LON0 + (np.arange(N) + .5) * SPAN / N
lat = 90 - (np.arange(N) + .5) * 180 / N
LON, LAT = np.meshgrid(lon, lat)
zs = sample(z, LON, LAT).astype(np.float32)
e, n = slopes(zs, SPAN / N, 180 / N, lat)
z16 = shrink(z, 2880, 5760)
del z
horizon = np.full((N, N), -90, np.float32)
east = lon < SUN_LON
cp = np.cos(np.radians(lat))[:, None]
sp = np.sin(np.radians(lat))[:, None]
for s in np.radians(np.geomspace(0.06, 9.0, 44)):
  la = np.degrees(np.arcsin(sp * np.cos(s)))
  dl = np.degrees(np.arctan2(np.sin(s), cp * np.cos(s)))
  for side, mask in ((1, east), (-1, ~east)):
    lo = lon[None, mask] + side * dl
    h1 = sample(z16, lo, np.broadcast_to(la, lo.shape))
    a = np.degrees(np.arctan2((R + h1) * np.cos(s) - (R + zs[:, mask]), (R + h1) * np.sin(s)))
    horizon[:, mask] = np.maximum(horizon[:, mask], a)
print('horizon degrees', np.percentile(horizon, [1, 50, 99, 100]))
# Two files of two pictures each (ETC1S keeps a grey picture and an alpha picture apart, so each stays clean).
slope = np.dstack([enc(e)] * 3 + [enc(n)])
rgb = np.dstack([sample(color[..., k], LON, LAT, 1) for k in range(3)])
shade = np.dstack([byte(rgb), byte((horizon + 4) / 32 * 255)])
for name, img, q in (('slope', slope, 190), ('shade', shade, 190)):
  Image.fromarray(img).save(TMP / f'{name}.png')
  subprocess.run(['basisu', '-etc1s', '-mipmap', '-linear', '-q', str(q), '-comp_level', '2', '-file', str(TMP / f'{name}.png'),
                  '-output_file', str(OUT / f'moon-{name}.ktx2')], check=True, stdout=subprocess.DEVNULL)
  (TMP / f'{name}.png').unlink()

# ---- Earth and the sky
Image.open(DL / 'earth-clouds.jpg').resize((2048, 1024), Image.LANCZOS).save(OUT / 'earth.jpg', quality=84)
Image.open(DL / 'night.jpg').resize((1024, 512), Image.LANCZOS).save(OUT / 'night.jpg', quality=80)
Image.open(DL / 'mw.jpg').save(OUT / 'sky.jpg', quality=85)

"""The sharpest map: the band of the Moon where the Sun was low during the flyby, at LOLA's 64 pixels a degree
(474 m), for the 3x and 8x lenses. Run: python3 -I prepare_strip.py <folder>/dl <scratch>
Writes apps/moon/public/maps/moon-edge.ktx2 (slope east in grey, slope north in alpha, -0.8 to 0.8) and
moon-edge-sun.ktx2 (how high the ground to the east stands, -4 to 28 degrees), longitudes 205 to 253 E,
latitudes 56 S to 56 N."""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
Image.MAX_IMAGE_PIXELS = None
DL, TMP = Path(sys.argv[1]), Path(sys.argv[2])
OUT = Path(__file__).resolve().parents[2] / 'apps/moon/public/maps'
R, PPD, LON0, LON1, LAT = 1737.4, 64, 205, 253, 56
col0, rows0 = (LON0 - 180) * PPD, (90 - LAT) * PPD
W, H = (LON1 - LON0) * PPD, 2 * LAT * PPD
EXTRA = 24 * PPD                   # as far east as a shadow can come from
z = np.asarray(Image.open(DL / 'ldem_64_uint.tif'))[rows0 - 4 * PPD:rows0 + H + 4 * PPD, col0 - 2:col0 + W + EXTRA].astype(np.float32)
z = (z - 20000) * 0.0005
top = 4 * PPD
lat = 90 - (np.arange(H) + rows0 + .5) / PPD
c = z[top:top + H, 2:2 + W]
px = R * np.radians(1 / PPD)
e = (z[top:top + H, 3:3 + W] - z[top:top + H, 1:1 + W]) / (2 * px * np.cos(np.radians(lat)))[:, None]
n = (z[top - 1:top + H - 1, 2:2 + W] - z[top + 1:top + H + 1, 2:2 + W]) / (2 * px)
horizon = np.full((H, W), -90, np.float32)
cols = np.arange(W, dtype=np.float32)
for i0 in range(0, H, 512):
  la = lat[i0:i0 + 512]
  cp, sp = np.cos(np.radians(la))[:, None], np.sin(np.radians(la))[:, None]
  here = c[i0:i0 + 512]
  best = horizon[i0:i0 + 512]
  for s in np.radians(np.geomspace(0.016, 9.0, 72)):
    y = np.degrees(np.arcsin(sp * np.cos(s)))
    dl = np.degrees(np.arctan2(np.sin(s), cp * np.cos(s)))
    yy = np.broadcast_to((90 - y) * PPD - .5 - (rows0 - top), here.shape)
    h1 = map_coordinates(z, [yy, cols[None] + 2 + dl * PPD], order=1, mode='nearest')
    np.maximum(best, np.degrees(np.arctan2((R + h1) * np.cos(s) - (R + here), (R + h1) * np.sin(s))), out=best)
byte = lambda a: np.clip(np.round(a), 0, 255).astype(np.uint8)
enc = lambda s: byte((s / 0.8 * 0.5 + 0.5) * 255)
def write(name, img, q):
  Image.fromarray(img).save(TMP / f'{name}.png')
  subprocess.run(['basisu', '-etc1s', '-mipmap', '-linear', '-q', str(q), '-comp_level', '2', '-file', str(TMP / f'{name}.png'), '-output_file', str(OUT / f'{name}.ktx2')], check=True, stdout=subprocess.DEVNULL)
  (TMP / f'{name}.png').unlink()
  print(name, (OUT / f'{name}.ktx2').stat().st_size)
write('moon-edge', np.dstack([enc(e)] * 3 + [enc(n)]), 170)
write('moon-edge-sun', np.dstack([byte((horizon + 4) / 32 * 255)] * 3), 110)

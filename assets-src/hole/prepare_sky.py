"""Build /hole's sky: the Milky Way as a cube map.

Source: NASA's Scientific Visualization Studio, Deep Star Maps 2020 (public domain), the map of the Milky Way
without its brightest stars: https://svs.gsfc.nasa.gov/4851, file milkyway_2020_4k.exr (36 MB). The bright stars are
drawn as points by the app, from the Yale catalogue (apps/hole/public/sky/stars.bin, built by
scripts/prepare-apollo-sky.py).

Run: ffmpeg -i milkyway_2020_4k.exr -f rawvideo -pix_fmt gbrpf32le mw.raw
     python3 -I assets-src/hole/prepare_sky.py mw.raw apps/hole/public/sky

Directions are stars.bin's: J2000 ecliptic, written left-handed for Babylon (x to the March equinox, y to the
ecliptic's north pole, z to longitude 90). The map is plate carree in right ascension and declination, RA 0 in the
middle, RA growing leftward. Its millions of faint stars read as grey grain once the hole stretches it, so a median
takes them out (only the brightest few are put back, as points), the dim parts are smoothed further, and the floor of
unresolved starlight is taken off: black between the stars, the Milky Way's structure kept, its colour eased. Faces follow OpenGL's cube map layout, first row first. Values are stored as linear
light to the power 1/2.2.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1:3]
N, SS = 1024, 2
W, H = 4096, 2048
g, b, r = np.fromfile(src, '<f4').reshape(3, H, W)
sky = np.stack([r, g, b], -1)

wrap = ('nearest', 'wrap', 'nearest')
median = lambda k: np.stack([ndimage.median_filter(sky[..., c], size=k, mode='wrap') for c in range(3)], -1)
calm = median(9)
blur = lambda x, k: ndimage.gaussian_filter(x, (k, k, 0), mode=wrap)
light = blur(calm, 12).mean(-1, keepdims=True)
dim = 1 - np.clip((light - 0.02) / 0.05, 0, 1)
plane = np.clip((light - 0.06) / 0.08, 0, 1)               # in the Milky Way's plane, keep the finer dust
calm = blur(median(5), 0.7) * plane + blur(calm, 1.2) * (1 - plane)
calm = calm * (1 - dim) + blur(calm, 5) * dim
points = np.maximum(0, sky - calm - 0.22)
FLOOR = 0.021
v = calm - FLOOR
calm = 0.5 * (v + np.sqrt(v * v + 0.004 ** 2)) - 0.0004   # a soft toe, not an edge where the light runs out
calm = np.maximum(calm, 0)
calm = calm * light / (light + 0.07)                      # what is dim, dimmer: less of a grey fog once it is stretched
calm = calm * 0.72 + calm.mean(-1, keepdims=True) * 0.28
sky = (calm + points).astype('f4')
OBLIQUITY = np.radians(23.4392911)

u = (np.arange(N * SS) + 0.5) / (N * SS) * 2 - 1
sc, tc = np.meshgrid(u, u)
one = np.ones_like(sc)
FACES = {
  'px': (one, -tc, -sc), 'py': (sc, one, tc), 'pz': (sc, -tc, one),
  'nx': (-one, -tc, sc), 'ny': (sc, -one, -tc), 'nz': (-sc, -tc, -one),
}
for name, (x, y, z) in FACES.items():
  n = np.sqrt(x * x + y * y + z * z)
  ex, ey, ez = x / n, z / n, y / n   # right-handed ecliptic
  qx = ex
  qy = np.cos(OBLIQUITY) * ey - np.sin(OBLIQUITY) * ez
  qz = np.sin(OBLIQUITY) * ey + np.cos(OBLIQUITY) * ez
  ra = np.arctan2(qy, qx) / (2 * np.pi)
  px = ((0.5 - ra) % 1) * W - 0.5
  py = (0.5 - np.arcsin(np.clip(qz, -1, 1)) / np.pi) * H - 0.5
  x0, y0 = np.floor(px).astype(int), np.floor(py).astype(int)
  fx, fy = (px - x0)[..., None], (py - y0)[..., None]
  at = lambda yy, xx: sky[np.clip(yy, 0, H - 1), xx % W]
  v = (at(y0, x0) * (1 - fx) + at(y0, x0 + 1) * fx) * (1 - fy) + (at(y0 + 1, x0) * (1 - fx) + at(y0 + 1, x0 + 1) * fx) * fy
  v = v.reshape(N, SS, N, SS, 3).mean((1, 3))
  img = (np.clip(v, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)
  Image.fromarray(img).save(f'{out}/{name}.jpg', quality=94, subsampling=0)

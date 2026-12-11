"""The Solar System's maps (apps/sol/public): every world, equirectangular, north up, east to the right.
Run: python3 -I assets-src/sol/prepare_maps.py <folder fetch.sh filled>   (numpy, Pillow, opencv; fetch_dem.py first)

maps/<world>.jpg  1024x512, the first download      hi/<world>.jpg  the sharp one, fetched when a world is picked
hi/<world>-slope.jpg  east and north slopes in R and G (0.5 = flat)      maps/rings.png  Saturn's rings, one row
sky/milkyway.jpg  the Milky Way, in ecliptic longitude and latitude
"""
import math, os, sys
from pathlib import Path
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
src = Path(sys.argv[1])
pub = Path(__file__).resolve().parents[2] / 'apps/sol/public'
only = set(sys.argv[2:])

def load(name, w=4096):
  im = Image.open(src / name)
  if im.mode not in ('RGB', 'L'):
    im = im.convert('RGB')
  if im.size != (w, w // 2):
    im = im.resize((w, w // 2), Image.LANCZOS if im.size[0] < w else Image.BOX if im.size[0] % w == 0 else Image.LANCZOS)
  return np.asarray(im.convert('RGB'), np.float32) / 255

def save(a, name, hi=4096, q=84, **kw):
  im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
  im.resize((1024, 512), Image.LANCZOS).save(pub / f'maps/{name}.jpg', quality=82, optimize=True, **kw)
  if hi:
    (im if im.size[0] == hi else im.resize((hi, hi // 2), Image.LANCZOS)).save(pub / f'hi/{name}.jpg', quality=q, optimize=True, progressive=True, **kw)
  print(name, (pub / f'maps/{name}.jpg').stat().st_size // 1000, 'kB', (pub / f'hi/{name}.jpg').stat().st_size // 1000 if hi else 0, 'kB hi')

def lum(a):
  return (a @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]

def sat(a, s):
  l = lum(a)
  return l + (a - l) * s

def fill(a, mask):
  """Fills where mask (True = no data) from what surrounds it, coarser the further in: a soft guess, wrapped in longitude."""
  h, w = mask.shape
  out = a.copy()
  known = (~mask).astype(np.float32)
  acc = a * known[..., None]
  todo = mask.copy()
  for s in (2, 4, 8, 16, 32, 64, 128, 256):
    sm = lambda x: cv2.resize(x, (w // s, h // s), interpolation=cv2.INTER_AREA)
    c, k = sm(acc), sm(known)
    c = np.concatenate([c, c, c], 1); k = np.concatenate([k, k, k], 1)
    c, k = cv2.GaussianBlur(c, (0, 0), 1.5, borderType=cv2.BORDER_REPLICATE), cv2.GaussianBlur(k, (0, 0), 1.5, borderType=cv2.BORDER_REPLICATE)
    n = w // s
    c, k = c[:, n:2 * n], k[:, n:2 * n]
    v = cv2.resize(c / np.maximum(k, 1e-6)[..., None], (w, h), interpolation=cv2.INTER_CUBIC)
    kk = cv2.resize(k, (w, h), interpolation=cv2.INTER_LINEAR)
    use = todo & (kk > 0.02)
    out[use] = v[use]
    todo &= ~use
  # The further from the edge, the smoother: no steps where one coarseness hands over to the next.
  wide = lambda x: np.concatenate([x[:, -512:], x, x[:, :512]], 1)
  d = cv2.distanceTransform(wide(mask.astype(np.uint8)), cv2.DIST_L2, 5)[:, 512:-512]
  for sigma, at in ((6, 0), (18, 12), (48, 40), (90, 110)):
    soft = cv2.GaussianBlur(wide(out), (0, 0), sigma, borderType=cv2.BORDER_REPLICATE)[:, 512:-512]
    k = np.clip((d - at) / (at + 12), 0, 1)[..., None]
    out = out * (1 - k) + soft * k
  return out

def ramp(l, stops):
  """Colours a grey map: [(level, colour), ...]."""
  xs = [s[0] for s in stops]
  cols = np.array([[int(s[1][i:i + 2], 16) / 255 for i in (1, 3, 5)] for s in stops])
  return np.stack([np.interp(l, xs, cols[:, k]) for k in range(3)], -1).astype(np.float32)

def flatten(l, sigma=300, amount=0.8):
  """Evens out a mosaic's seams of brightness over large areas."""
  big = cv2.resize(l, (512, 256), interpolation=cv2.INTER_AREA)
  t = np.concatenate([big] * 3, 1)
  b = cv2.GaussianBlur(t, (0, 0), sigma / 8, borderType=cv2.BORDER_REPLICATE)[:, 512:1024]
  b = cv2.resize(b, (l.shape[1], l.shape[0]), interpolation=cv2.INTER_CUBIC)
  return l * (1 - amount) + (l / np.maximum(b, 0.02) * l.mean()) * amount

def slopes(height, radius, name, gain, w=2048, keep=1):
  """Height (same unit as radius) to slopes; gain: how much slope fills the 0..1 range."""
  h = cv2.resize(height.astype(np.float32), (w, w // 2), interpolation=cv2.INTER_AREA)
  lat = np.radians(90 - (np.arange(w // 2) + 0.5) * 360 / w)[:, None]
  d = radius * math.radians(360 / w)
  east = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * d * np.maximum(np.cos(lat), 0.08))
  north = np.zeros_like(h)
  north[1:-1] = (h[:-2] - h[2:]) / (2 * d)
  east, north = east * keep, north * keep
  rgb = np.stack([0.5 + east / gain / 2, 0.5 + north / gain / 2, np.full_like(h, 0.5)], -1)
  Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(pub / f'hi/{name}-slope.jpg', quality=84, subsampling=0, optimize=True)
  print(name, 'slopes', (pub / f'hi/{name}-slope.jpg').stat().st_size // 1000, 'kB', np.percentile(np.abs(east), 99))

def dem_slopes(name, radius_km, gain, w=2048):
  """Slopes from fetch_dem.py's heights (metres); flat where there are none."""
  h = np.load(src / f'{name}-dem.npy')
  hole = h < -30000
  h = np.where(hole, 0, h) / 1000
  h = cv2.resize(h, (w, w // 2), interpolation=cv2.INTER_AREA)
  hole = cv2.dilate(cv2.resize(hole.astype(np.float32), (w, w // 2), interpolation=cv2.INTER_AREA), np.ones((9, 9)))
  flat = np.where(hole > 0, np.nan, h)
  fillin = np.nanmedian(flat)
  slopes(np.where(hole > 0, fillin, h), radius_km, name, gain, w, 1 - np.clip(cv2.GaussianBlur(hole, (0, 0), 4) * 4, 0, 1))

def guess_slopes(name, l, strength, w=2048):
  """No heights are published for these moons: bright patches are taken as a little higher. Only a hint of relief."""
  l = cv2.resize(l.astype(np.float32), (w, w // 2), interpolation=cv2.INTER_AREA)
  h = cv2.GaussianBlur(l, (0, 0), 1.0) - cv2.GaussianBlur(l, (0, 0), 14)
  lat = np.radians(90 - (np.arange(w // 2) + 0.5) * 360 / w)[:, None]
  slopes(h * strength, w / (2 * math.pi), name, 0.5, w, np.clip((np.cos(lat) - 0.1) * 5, 0, 1))

def want(n):
  return not only or n in only

if want('mercury'):
  bw, bw2 = load('mercury_bw.png')[..., 0], load('mercury_bw2.png')[..., 0]
  c = load('mercury.png')
  hole = (bw > 0.97) | (bw < 0.02)
  l = np.where(hole, bw2, bw)
  l = fill(l[..., None].repeat(3, -1), (l > 0.9) & (np.abs(np.linspace(90, -90, 2048))[:, None] > 80))[..., 0]
  chroma = cv2.GaussianBlur(np.where((c.max(-1) > 0.97)[..., None], 0.4, c), (0, 0), 6)
  chroma = np.clip(chroma / np.maximum(lum(chroma), 0.05), 0.6, 1.4)
  tone = np.clip((l - 0.1) * 1.75, 0, 1)[..., None] * np.array([1.0, 0.965, 0.92]) * (1 + (chroma - 1) * 0.35)
  save(tone.astype(np.float32), 'mercury')
  dem_slopes('mercury', 2439.4, 0.4)
if want('venus'):
  a = load('sss_venus_atm.jpg', 2048)
  # To the eye Venus is an almost blank cream; the streaks (Mariner 10's, in ultraviolet) are kept faint.
  l = lum(a)
  l = l.mean() + (l - l.mean()) * 0.42
  save(l / l.mean() * np.array([0.88, 0.81, 0.66], np.float32), 'venus', 2048, 86)
  r = load('venus.png')
  save(fill(r, r.max(-1) < 0.03), 'venus-radar', q=80)
if want('earth'):
  save(load('earth.jpg') ** 0.92, 'earth', q=82)
  n = load('night.jpg', 2048)
  # Only the lights: the moonlit land in Black Marble is taken off.
  lights = np.clip((n[..., 0] - 0.55 * n[..., 2] - 0.07) * 1.9, 0, 1)
  c = load('sss_clouds.jpg')[..., 0]
  # Lights and clouds share one picture: lights in red, clouds in green.
  big = cv2.resize(lights, (4096, 2048), interpolation=cv2.INTER_CUBIC)
  save(np.stack([np.clip(big * 1.2, 0, 1), c, np.zeros_like(c)], -1), 'earth-extra', q=84, subsampling=0)
if want('moon'):
  save(np.clip(load('moon.tif') * 1.12, 0, 1), 'moon', q=80)
  d = np.asarray(Image.open(src / 'moondem.tif'), np.float32)
  slopes(d, 1737.4, 'moon', 0.6, 4096)
if want('mars'):
  a = load('mars.png')
  # Viking's mosaic prints the dark regions blue; what tells them from dust is how little red they send back, which
  # the Thermal Emission Spectrometer measured (albedo 0.1 for basalt to 0.3 for dust).
  tes = np.array(Image.open(src / 'tes.tif'), np.float32)
  tes = np.where((tes > 0.03) & (tes < 0.7), tes, 0.2)
  tes = cv2.resize(tes, (4096, 2048), interpolation=cv2.INTER_CUBIC)
  r = a[..., 0]
  north = np.linspace(90, -90, 2048)[:, None]
  blue = np.clip((a[..., 2] - r * 0.93) * 6, 0, 1)
  ice = np.clip((a.min(-1) - 0.62) * 6, 0, 1) * np.clip((np.maximum(north - 70, -north - 79)) / 4, 0, 1)
  # The caps that last all summer: the mosaic shows them in strips, so they are filled in.
  ice = np.maximum(ice, np.clip(np.maximum(north - 79.5 + (r - 0.5) * 9, -north - 85.5 + (r - 0.5) * 5) / 1.5, 0, 1))
  fine = (r - cv2.GaussianBlur(r, (0, 0), 40)) * np.where(np.abs(north) > 72, 0.45, 1)
  l = np.clip((tes - 0.085) / 0.22, 0, 1) * 0.62 + 0.14 + fine * 1.1
  l = l - 0.06 * blue * (np.abs(north) < 60)
  dust = ramp(l, [(0.0, '#150f0c'), (0.15, '#3a2c24'), (0.3, '#67472f'), (0.45, '#9c603a'), (0.6, '#c27e4c'), (0.78, '#dca06c'), (1, '#f0d8b4')])
  save((dust * (1 - ice[..., None]) + np.array([0.97, 0.96, 0.95]) * ice[..., None] * (0.8 + 0.2 * a.min(-1)[..., None])).astype(np.float32), 'mars', q=82)
  if (src / 'marsdem.img').exists():
    h = np.fromfile(src / 'marsdem.img', '>i2').reshape(2880, 5760).astype(np.float32) / 1000
    slopes(np.roll(h, 2880, 1), 3389.5, 'mars', 0.3, 4096)
if want('jupiter'):
  a = load('pia07782.jpg')
  # The published map leans blue: Jupiter's zones are cream to the eye. Sharpened a little after enlarging.
  a = a + (a - cv2.GaussianBlur(a, (0, 0), 2.2)) * 0.6
  save(sat(a * np.array([1.07, 1.0, 0.89], np.float32), 1.1), 'jupiter', 4096, 88)
if want('saturn'):
  a = load('sss_saturn.jpg', 2048)
  # Its dashes of white are the artist's: Saturn's bands are smooth from here. Drawn out along the winds.
  k = np.concatenate([a[:, -200:], a, a[:, :200]], 1)
  soft = cv2.GaussianBlur(k, (0, 0), sigmaX=22, sigmaY=0.8)[:, 200:-200]
  a = soft * 0.8 + a * 0.2
  save(sat(a, 0.95) * np.array([1.02, 0.95, 0.86]), 'saturn', 2048, 90)
if want('uranus') or want('neptune'):
  # Irwin et al. 2024 (MNRAS 527, 11521): both planets are pale greenish blue, Neptune a little bluer.
  lat = np.linspace(90, -90, 1024)[:, None]
  base = np.array([0.69, 0.86, 0.885]); pole = np.array([0.80, 0.91, 0.91])
  k = (1 / (1 + np.exp(-(lat - 45) / 7)))[..., None]
  band = (0.006 * np.sin(np.radians(lat * 5 + 20)))[..., None]
  u = np.repeat((base * (1 - k) + pole * k) * (1 + band), 2048, 1)
  save(u.astype(np.float32), 'uranus', 2048, 92)
  # Neptune's faint bands: a dark wave at 60 south and a paler belt beyond it (Irwin et al. 2023), paler toward the
  # equator; spots and bright clouds from the Voyager map, which is an artist's clean-up.
  l = lum(load('sss_neptune.jpg', 2048))[..., 0]
  wide = cv2.GaussianBlur(np.tile(l, (1, 3)), (0, 0), 70)[:, 2048:4096]
  d = l / wide - 1
  d = np.where(d > 0, d * 0.9, d * 0.5)
  g = lambda at, w: np.exp(-(((lat - at) / w) ** 2))
  b = -0.10 * g(-58, 7) + 0.05 * g(-70, 6) + 0.05 * g(-8, 14) - 0.04 * g(22, 9) + 0.04 * g(38, 8) - 0.06 * g(75, 16) - 0.03 * g(-32, 6)
  b = b + 0.012 * np.sin(np.radians(lat * 14)) + 0.008 * np.sin(np.radians(lat * 31 + 40))
  n = np.array([0.655, 0.835, 0.885]) * (1 + b)[..., None]
  white = np.clip(d * 1.5, 0, 0.8)[..., None]
  n = n * (1 + np.minimum(d, 0))[..., None] * (1 - white) + white * np.array([0.90, 0.96, 0.99])
  save(n.astype(np.float32), 'neptune', 2048, 92)
if want('pluto'):
  a = load('pia11707.jpg')
  hole = cv2.morphologyEx(cv2.morphologyEx((a.max(-1) < 0.05).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((25, 25))), cv2.MORPH_OPEN, np.ones((9, 9))) > 0
  hole[:1100] = False
  hole = cv2.dilate(hole.astype(np.uint8), np.ones((13, 13))) > 0
  f = fill(a, hole)
  far = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 40)[..., None]
  f = f * (1 - far) + (sat(f, 0.6) * 0.6 + np.array([0.2, 0.17, 0.15])) * far
  save(sat(f, 0.8) * 1.04, 'pluto', q=82)
  g = load('charon.png')
  hole = cv2.dilate((g.min(-1) > 0.99).astype(np.uint8), np.ones((7, 7))) > 0
  g = fill(g, hole)
  red = np.clip((np.linspace(90, -90, 2048)[:, None, None] - 55) / 25, 0, 1)
  save(np.clip(0.5 + (g - 0.42) * 0.72, 0, 1) * (np.array([0.95, 0.94, 0.93]) * (1 - red) + np.array([0.98, 0.78, 0.66]) * red), 'charon', 2048)
  dem_slopes('pluto', 1188.3, 0.6)
  dem_slopes('charon', 606, 0.8)
if want('ceres'):
  l = load('ceres.png')[..., 0]
  hole = l < 0.005
  l = fill(l[..., None].repeat(3, -1), hole & (np.abs(np.linspace(90, -90, 2048))[:, None] > 70))[..., 0]
  save((np.clip(l, 0, 1) ** 0.9 * 0.85)[..., None] * np.array([1.0, 0.98, 0.95]), 'ceres', 2048)
  dem_slopes('ceres', 469.7, 0.8)
if want('io'):
  a = np.array(load('io.tif'))
  a = a + (a - cv2.GaussianBlur(a, (0, 0), 1.6)) * 0.9
  # Less green than the mosaic's infrared-tinged colours: pale yellow, as Galileo saw it in true colour.
  save(sat(a, 0.75) * np.array([1.2, 1.1, 0.96]), 'io', q=85)
  guess_slopes('io', lum(a)[..., 0], 3)
if want('europa'):
  l = load('europa.png')[..., 0]
  f = fill(l[..., None].repeat(3, -1), cv2.dilate((l < 0.02).astype(np.uint8), np.ones((9, 9))) > 0)[..., 0]
  f = flatten(f, 260, 0.35)
  save(ramp(f, [(0, '#3b2416'), (0.3, '#7c5338'), (0.45, '#b29473'), (0.6, '#d8c9ae'), (0.75, '#efe8da'), (1, '#ffffff')]), 'europa', q=80)
  guess_slopes('europa', f, 5)
if want('ganymede'):
  l = load('ganymede.png')[..., 0]
  f = fill(l[..., None].repeat(3, -1), cv2.dilate((l < 0.015).astype(np.uint8), np.ones((9, 9))) > 0)[..., 0]
  f = flatten(f, 300, 0.45)
  save(ramp(np.clip(f * 1.7, 0, 1), [(0, '#17130f'), (0.3, '#54493d'), (0.5, '#86786a'), (0.7, '#b5aa9d'), (1, '#f2efec')]), 'ganymede', q=80)
  guess_slopes('ganymede', f, 5)
if want('callisto'):
  l = load('callisto.png')[..., 0]
  f = fill(l[..., None].repeat(3, -1), cv2.dilate((l < 0.015).astype(np.uint8), np.ones((9, 9))) > 0)[..., 0]
  f = flatten(f, 260, 0.7)
  save(ramp(np.clip(f * 1.55, 0, 1), [(0, '#120e0b'), (0.3, '#453a2e'), (0.5, '#6e5f4e'), (0.75, '#a89c8c'), (1, '#f0ece6')]), 'callisto', q=80)
  guess_slopes('callisto', f, 6)
if want('titan'):
  l = load('pia22770.jpg')[..., 0]
  save(ramp(l, [(0, '#2c1c10'), (0.4, '#7d5a32'), (0.7, '#c59a5c'), (1, '#f0d9a8')]), 'titan-ground', 2048)
if want('enceladus'):
  a = load('pia18435.jpg')
  l = lum(a)
  save(np.clip(0.42 + l * 0.72 + (a - l) * 0.45, 0, 1), 'enceladus', q=80)
if want('triton'):
  a = load('triton.png')
  hole = cv2.dilate((cv2.GaussianBlur(a.min(-1), (0, 0), 2) > 0.985).astype(np.uint8), np.ones((11, 11))) > 0
  hole[:140] = True
  f = fill(a, hole)
  f = sat(f, 0.12) * np.array([1.06, 0.985, 0.96])
  f = np.clip(f, 0, 1) ** 0.8
  k = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 20)[..., None]
  save((f * (1 - k) + (f * 0.5 + 0.28) * k).astype(np.float32), 'triton')

if want('sun'):
  # Two days of the Sun's visible face (SDO's HMI, its darkening to the edge taken out), one for each side. Rows: the
  # side of longitude 0 over the other; each 180 degrees wide and 35 degrees of latitude either way. Red: brightness
  # (quiet Sun 1), green: the bright veins (faculae), seen only towards the edge.
  W, H = 4096, 1024
  out = []
  for name, b0 in (('sun_front', -6.7), ('sun_back', 1.0)):
    im = np.asarray(Image.open(src / f'{name}.jpg').convert('RGB'), np.float32) / 255
    l = im @ np.array([0.3, 0.45, 0.25], np.float32)
    l[3900:, :1400] = 0   # the caption
    cols, rows = np.where(l.max(0) > 0.3)[0], np.where(l.max(1) > 0.3)[0]
    cx, cy, R = (cols[0] + cols[-1]) / 2, (rows[0] + rows[-1]) / 2, (cols[-1] - cols[0] + 1) / 2
    lon = (np.arange(W) + 0.5) / W * np.pi - np.pi / 2
    lat = np.radians(35 - (np.arange(H) + 0.5) / H * 70)
    lon, lat = np.meshgrid(lon, lat)
    b = np.radians(b0)
    x = np.cos(lat) * np.sin(lon)
    y = np.sin(lat) * np.cos(b) - np.cos(lat) * np.cos(lon) * np.sin(b)
    z = np.sin(lat) * np.sin(b) + np.cos(lat) * np.cos(lon) * np.cos(b)
    v = cv2.remap(l, (cx + R * x).astype(np.float32), (cy - R * y).astype(np.float32), cv2.INTER_CUBIC)
    quiet = np.median(l[l > 0.3])
    v = cv2.GaussianBlur(v, (0, 0), 1.0) / quiet
    k = np.clip((z - 0.2) / 0.12, 0, 1) * np.clip((np.radians(34) - np.abs(lat)) / np.radians(3), 0, 1)
    # The colours it is published in: black under, orange in the fringe. Half way is about four fifths as bright.
    dark = 1 - (1 - np.interp(v, [0, 0.12, 0.5, 0.72, 0.9, 1], [0.1, 0.16, 0.6, 0.82, 0.985, 1])) * k
    vein = np.clip((cv2.GaussianBlur(v, (0, 0), 2) - 1.035) * 6, 0, 1) * k
    out.append(np.stack([dark, vein, np.zeros_like(dark)], -1))
    print(name, cx, cy, R, quiet, (dark < 0.5).sum())
  o = Image.fromarray((np.clip(np.concatenate(out), 0, 1) * 255 + 0.5).astype(np.uint8))
  o.save(pub / 'hi/sun.jpg', quality=88, subsampling=0, optimize=True, progressive=True)
  o.resize((1024, 512), Image.LANCZOS).save(pub / 'maps/sun.jpg', quality=84, subsampling=0, optimize=True)
  print('sun', (pub / 'maps/sun.jpg').stat().st_size, (pub / 'hi/sun.jpg').stat().st_size)

if want('rings'):
  t = np.genfromtxt(src / 'rings.tab', delimiter=',')
  r, tau, top = t[:, 0], np.clip(t[:, 4], 0, None), t[:, 5]
  R0, R1, N = 74000.0, 141000.0, 4096
  xs = np.linspace(R0, R1, N)
  o = np.interp(xs, r, np.minimum(tau, np.maximum(top, 0.1)))
  o = np.where((xs < 74600) | (xs > 140600), 0, o)
  # Opacity from Cassini UVIS's measured optical depth; colour by ring (Cassini's natural-colour views).
  cols = [(74000, '#8d8378'), (84000, '#8f857a'), (91900, '#9a8f82'), (92200, '#c8b493'), (100000, '#d4bf9c'), (112000, '#dcc9a8'), (117500, '#d8c5a5'), (117800, '#9c9184'), (122000, '#a39889'), (122400, '#c9bba3'), (136700, '#c4b7a1'), (141000, '#b5ab9a')]
  c = ramp(xs, cols)
  # Denser ringlets are brighter and paler too, which the opacity alone can't show once nothing comes through.
  dense = np.clip(np.interp(xs, r, np.clip(tau, 0, 3.2)) / 3.2, 0, 1)
  c = c * (0.8 + 0.24 * dense)[:, None] ** np.array([1.0, 1.15, 1.4])
  a = 1 - np.exp(-o)
  Image.fromarray((np.clip(np.concatenate([c, a[:, None]], -1), 0, 1) * 255 + 0.5).astype(np.uint8)[None].repeat(4, 0), 'RGBA').save(pub / 'maps/rings.png', optimize=True)
  print('rings', (pub / 'maps/rings.png').stat().st_size, o.max())

if want('sky'):
  mw = cv2.imread(str(src / 'mw.exr'), cv2.IMREAD_UNCHANGED)[..., ::-1]
  W, H = 4096, 2048
  lon = ((np.arange(W) + 0.5) / W - 0.5) * 2 * np.pi
  lat = (0.5 - (np.arange(H) + 0.5) / H) * np.pi
  lon, lat = np.meshgrid(lon, lat)
  x, y, z = np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)
  e = math.radians(23.4392911)
  ye, ze = y * math.cos(e) - z * math.sin(e), y * math.sin(e) + z * math.cos(e)
  ra, dec = np.arctan2(ye, x), np.arcsin(np.clip(ze, -1, 1))
  px = ((0.5 - ra / (2 * np.pi)) % 1) * mw.shape[1]
  py = (0.5 - dec / np.pi) * mw.shape[0]
  a = cv2.remap(cv2.GaussianBlur(mw, (0, 0), 0.8), px.astype(np.float32), py.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
  # As an eye sees it: the glow of faint stars taken off, the bright middle rolled off rather than clipped, little colour.
  L = a.mean(-1, keepdims=True)
  tone = 0.5 * (1 - np.exp(-5 * np.clip(L - 0.018, 0, None))) ** 0.85
  a = np.clip(tone * (1 + 0.5 * (a / np.maximum(L, 1e-6) - 1)), 0, 1)
  Image.fromarray((a * 255).astype(np.uint8)).save(pub / 'sky/milkyway.jpg', quality=84, optimize=True)
  print('milkyway', (pub / 'sky/milkyway.jpg').stat().st_size // 1000, 'kB')

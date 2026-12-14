"""Surface textures for the Galilee boat, from CC0 photo scans (ambientCG), into apps/galilee/public/boat.

Run: uv run --with numpy --with pillow assets-src/galilee/prepare_textures.py
Inputs (assets-src/galilee/.cache/tex, from fetch.sh): ambientCG Wood049 and Wood066, 1K JPG (CC0).
  wood.jpg     bare, weathered wood for rails, thwarts, decks, ceiling and oars: Wood049, warmed toward cedar and oak
  pitch.jpg    the hull's pitch or bitumen (Wachsmann 1995: smeared inside and out), brushed over the grain of Wood066;
               v runs across a plank, so the seams are darker at v = 0 and 1
  pitch_n.png  its brush marks and grain as a normal map
  linen.jpg    undyed plain-weave linen for the sail, drawn (no scan used), with its panel seams
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

here = Path(__file__).resolve().parent
src = here / '.cache/tex'
out = here.parents[1] / 'apps/galilee/public/boat'
out.mkdir(parents=True, exist_ok=True)
R = 512
load = lambda p: np.asarray(Image.open(p).convert('RGB').resize((R, R), Image.LANCZOS), np.float32) / 255
rng = np.random.default_rng(30)

# Weathered wood: grain kept, colour moved toward grey-brown sun-bleached cedar (about 128 108 86, estimate).
w = load(src / 'Wood049/Wood049_1K-JPG_Color.jpg')
lum = w.mean(2, keepdims=True)
target = np.array([128, 106, 84]) / 255
wood = target * (lum / lum.mean()) ** 1.15
Image.fromarray(np.clip(wood * 255 + .5, 0, 255).astype(np.uint8)).save(out / 'wood.jpg', quality=88)

# Pitch: very dark brown-black, thicker in brush strokes along the plank, thin over raised grain.
g = load(src / 'Wood066/Wood066_1K-JPG_Color.jpg').mean(2)
d = np.asarray(Image.open(src / 'Wood066/Wood066_1K-JPG_Displacement.jpg').convert('L').resize((R, R), Image.LANCZOS), np.float32) / 255
yy, xx = np.mgrid[0:R, 0:R] / R
streak = np.asarray(Image.fromarray((rng.random((R // 16, R)) * 255).astype(np.uint8)).resize((R, R), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2)), np.float32) / 255
thin = np.clip((g - g.mean()) * 2.5 + (streak - .5) * .6, -1, 1)
base = np.array([24, 19, 15]) / 255
light = np.array([52, 40, 29]) / 255
pitch = base + (light - base) * np.clip(.35 + .5 * thin, 0, 1)[..., None]
v = yy
seam = np.clip(1 - np.minimum(v, 1 - v) / .05, 0, 1) ** 2
pitch = pitch * (1 - .55 * seam[..., None])
Image.fromarray(np.clip(pitch * 255 + .5, 0, 255).astype(np.uint8)).save(out / 'pitch.jpg', quality=90)
h = d * .6 + streak * .4 - seam * .8
gy, gx = np.gradient(h * 6)
n = np.stack([-gx, -gy, np.ones_like(gx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).save(out / 'pitch_n.png', optimize=True)

# Linen: plain weave about 14 threads per cm (fine sailcloth; McWilliams in INA Quarterly 19.3 on the model's sail),
# drawn at 2 threads a texel so it averages away at a distance; three panels sewn edge to edge (Charlton's model).
L = 256
t = np.arange(L)
warp = .5 + .5 * np.cos(t * np.pi)                           # alternate threads
weave = (warp[None, :] * .5 + warp[:, None] * .5)
slub = np.asarray(Image.fromarray((rng.random((L, 8)) * 255).astype(np.uint8)).resize((L, L), Image.BICUBIC), np.float32) / 255
col = np.array([214, 204, 182]) / 255 * (0.9 + .06 * weave + .08 * (slub - .5))[..., None]
Image.fromarray(np.clip(col * 255 + .5, 0, 255).astype(np.uint8)).save(out / 'linen.jpg', quality=88)
print('textures written')

"""The plateau's photographed surfaces and the sky's clouds (apps/giza/public/tex/site_*), from CC0 scans.
    uv run --with numpy --with opencv-python-headless assets-src/giza/plateau_textures.py
Inputs in assets-src/giza/.cache/plateau: Poly Haven's dry_ground_rocks, gravelly_sand and sandstone_blocks_05
(2K _diff and _nor_gl JPEGs) and rocky_ridge_puresky_2k.hdr as ridge.hdr.

The two ground scans only lend their grain: the ground's colour is the satellite's, so each is balanced to one mean
and its broad blotches, which would show as a repeating pattern from the pyramid, are taken out. Ground packs: RGB is
the colour grain (mean 128), so the page multiplies by twice its value.
"""
from pathlib import Path
import cv2, numpy as np
HERE = Path(__file__).resolve().parent
CACHE, OUT = HERE / '.cache/plateau', HERE.parents[1] / 'apps/giza/public/tex'
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - .055)
read = lambda n: cv2.imread(str(CACHE / n)).astype(np.float32) / 255
wrap_blur = lambda a, s: cv2.GaussianBlur(np.tile(a, (3, 3, 1)), (0, 0), s)[a.shape[0]:2 * a.shape[0], a.shape[1]:2 * a.shape[1]]
def save(name, a, q): cv2.imwrite(str(OUT / name), np.clip(a * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
for src, name, chroma, flat in (('gravelly_sand', 'site_grit', .35, .9), ('dry_ground_rocks', 'site_stones', .35, .85)):
    a = cv2.resize(lin(read(f'{src}_diff.jpg')), (1024, 1024), interpolation=cv2.INTER_AREA)
    low = cv2.resize(wrap_blur(cv2.resize(a, (256, 256), interpolation=cv2.INTER_AREA), 10), (1024, 1024), interpolation=cv2.INTER_CUBIC)
    a = a / (low * flat + a.reshape(-1, 3).mean(0) * (1 - flat))
    g = a.mean(2, keepdims=True); a = g + (a - g) * chroma
    a = a / a.reshape(-1, 3).mean(0)
    # sRGB 128 is 0.2159 in linear light: the grain's mean.
    save(f'{name}_albedo.jpg', srgb(np.clip(a * .2159, 0, 1)), 84)
    save(f'{name}_normal.jpg', cv2.resize(read(f'{src}_nor_gl.jpg'), (1024, 1024), interpolation=cv2.INTER_AREA), 84)
# Mastaba masonry: coursed, pitted blocks, graded to the core's stone (photo_textures.py), a little paler.
a = cv2.resize(lin(read('sandstone_blocks_05_diff.jpg')), (1024, 1024), interpolation=cv2.INTER_AREA)
t = lin(np.array([118, 150, 176]) / 255)        # BGR
a = a / a.reshape(-1, 3).mean(0); g = a.mean(2, keepdims=True); a = (g + (a - g) * .7) * t
save('site_masonry_albedo.jpg', srgb(np.clip(a, 0, 1)), 84)
save('site_masonry_normal.jpg', cv2.resize(read('sandstone_blocks_05_nor_gl.jpg'), (1024, 1024), interpolation=cv2.INTER_AREA), 84)
# Thin high cloud: how far a photographed sky's red to blue departs from the clear sky round it.
h = cv2.imread(str(CACHE / 'ridge.hdr'), cv2.IMREAD_UNCHANGED)
h = h[:h.shape[0] // 2]; r = np.minimum(h[..., 2] / np.maximum(h[..., 0], 1e-4), 1.4)
W = r.shape[1]; t3 = np.concatenate([r, r, r], 1)
hp = (t3 - cv2.GaussianBlur(t3, (0, 0), 70))[:, W:2 * W]
hp = cv2.GaussianBlur(hp, (0, 0), 1.2)
el = np.linspace(90, 0, r.shape[0])[:, None]
m = np.clip((hp + .01) / .17, 0, 1) ** 1.15 * np.clip((el - 8) / 14, 0, 1)
# The photograph's seam.
k = np.clip(np.minimum(np.arange(W), W - 1 - np.arange(W)) / 50, 0, 1)
m = m * k + cv2.GaussianBlur(np.roll(m, W // 2, 1), (0, 0), 25) * 0 + m * (1 - k) * .6
save('site_cloud.jpg', cv2.resize(m, (2048, 512), interpolation=cv2.INTER_AREA), 80)

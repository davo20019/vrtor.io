"""Photographed surfaces for the street in place of drawn ones, run after textures.py: python3 assets-src/lombard/real_textures.py
  foliage: the leaves of packages/nature (ambientCG LeafSet022, CC0)   asphalt: the grain of Poly Haven's rock_boulder_dry
  (CC0) at the size of road stone, with worn chips and tar   brick: toned to the red paving of the block"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'apps/lombard/public/tex'
def save(name, a): Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(OUT / f'{name}.webp', quality=84, method=6)

atlas = Image.open(ROOT / 'packages/nature/src/plants.webp').convert('RGB')
a = np.asarray(atlas.crop((0, 512, 512, 1024)).resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255
lum = a.mean(-1, keepdims=True)
a = a / a.mean((0, 1)) * .5 + lum / lum.mean() * .5          # mostly light and dark: each plant brings its own green
a = a / np.stack([blur(a[..., k], 120, mode='wrap') for k in range(3)], -1)
save('foliage', a * .56)

N = 1024
rng = np.random.default_rng(4)
rock = np.asarray(Image.open(ROOT / 'apps/mpc/public/materials/site-rock-albedo.jpg').convert('L').resize((N // 2, N // 2), Image.LANCZOS)).astype(np.float32)
rock = np.tile(rock / blur(rock, 9, mode='wrap'), (2, 2))
def noise(s): n = blur(rng.standard_normal((N, N)), s, mode='wrap'); return n / n.std()
stones = np.clip(noise(1.3) - .7, 0, 2)                       # pale chips worn clear of the tar
road = .70 * rock ** 1.5 * (1 + .03 * noise(40) + .03 * noise(9)) + stones * .10 - np.clip(noise(1.8) - 1.1, 0, 2) * .14
save('asphalt', np.repeat(road[..., None], 3, -1))

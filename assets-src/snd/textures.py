"""The Sound Lab room's surfaces, drawn here: oak herringbone, walnut, felt and wool. Into work/tex.   python textures.py"""
import os
import cv2, numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work', 'tex'); os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
def save(n, a): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(OUT, n), quality=90)
def noise(h, w, sy, sx):
    """Tiling noise."""
    f = np.fft.fft2(rng.standard_normal((h, w))); fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None]
    a = np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi * fy * sy) ** 2 - 2 * (np.pi * fx * sx) ** 2))); return ((a - a.mean()) / a.std()).astype(np.float32)

def grain(h, w, light, dark, seed):
    """A board, its grain along x."""
    global rng; rng = np.random.default_rng(seed)
    warp = noise(h, w, 30, 260) * 6
    yy = np.arange(h)[:, None] + warp
    rings = .5 + .5 * np.sin(yy * (.16 + .02 * noise(h, w, 60, 400)) + 2 * noise(h, w, 9, 220))
    fine = noise(h, w, .8, 34); pore = np.clip(noise(h, w, .7, 11) - 1.5, 0, 2)
    k = np.clip(.30 + .38 * rings + .10 * fine + .12 * noise(h, w, 26, 300), 0, 1)[..., None]
    a = rgb(dark) * (1 - k) + rgb(light) * k
    return a - pore[..., None] * [22, 17, 12]

def herringbone(name='oak.jpg'):
    """1024 px: 8 boards of 1:4, laid herringbone; the tile repeats every 1.6 m."""
    n, b = 1024, 128                       # board width; length 4b
    board = [grain(256, 1024, '#b98d5f', '#8a6039', 40 + i) for i in range(4)]
    out = np.zeros((n, n, 3), np.float32); L = 4 * b
    r = np.random.default_rng(2)
    def lay(x, y, horiz, k):
        t = r.uniform(.88, 1.06) * np.array([1, r.uniform(.97, 1.02), r.uniform(.93, 1.04)])
        src = board[k % 4]; oy, ox = r.integers(0, 256 - b), r.integers(0, 1024 - L + 1); p = src[oy:oy + b, ox:ox + L] * t
        e = np.ones((b, L)); e[:2] *= .5; e[-2:] *= .62; e[:, :2] *= .5; e[:, -2:] *= .62; e[2:4] *= 1.05
        p = p * e[..., None]
        if not horiz: p = p.transpose(1, 0, 2)
        ys, xs = (np.arange(p.shape[0]) + y) % n, (np.arange(p.shape[1]) + x) % n
        out[np.ix_(ys, xs)] = p
    for i in range(8):            # each board starts one width over and one up from the last
        lay(i * b, i * b, True, i); lay(i * b, (i - 7) * b, False, i * 3 + 1)
    save(name, out)

def walnut(): save('walnut.jpg', grain(512, 1024, '#7a5136', '#3f2516', 90))
def felt(name, c):
    n = 512; f = noise(n, n, 1.1, 1.1) * 3.2 + noise(n, n, .9, 4) * 2.6 + noise(n, n, 4, .9) * 2.6 + noise(n, n, 40, 40) * 2; save(name, rgb(c)[None, None] + f[..., None])
def wool():
    n = 512; y, x = np.mgrid[:n, :n] * (2 * np.pi / n)
    loop = np.abs(np.sin(x * 24 + .6 * noise(n, n, 6, 6))) * np.abs(np.sin(y * 32 + .6 * noise(n, n, 6, 6))); k = (loop ** .6)[..., None]
    a = rgb('#8f7f6c') * (1 - k) + rgb('#d9cbb4') * k + (noise(n, n, 1.5, 1.5) * 5 + noise(n, n, 50, 50) * 4)[..., None]; save('wool.jpg', a)
    h = loop + .06 * noise(n, n, 1, 1); gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    v = np.stack([-gx * 2.2, gy * 2.2, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True); save('wool_normal.jpg', (v * .5 + .5) * 255)
herringbone(); walnut(); felt('felt.jpg', '#b9b4ac'); felt('dark.jpg', '#2b2723'); wool()

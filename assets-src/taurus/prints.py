"""A lunar overshoe's print and a thrown rock's dent, as the Sun of each stop lights them: python prints.py ../../apps/taurus/public [names]

A print's shape is after AS11-40-5878 (the overshoes were the same on every landing): a sole about 33 cm by 15 with rounded ends, ten flat
bars of soil across it standing between the grooves the treads pressed, a steep wall all round, a low crumbled rim. Depths are by eye.

Writes <name>/prints.webp: 8 across, 5 down of 256 x 512 pixels, 1 mm each. The first 32 are one print (its right is the picture's
right, its toe the picture's top) with the Sun round it in 32 steps from straight ahead, clockwise; the 33rd is a dent with the Sun
straight ahead. Each pixel is how bright the soil is against flat soil, r, kept as sqrt(r / 4): 128 is no different."""
import json, math, os, sys
import numpy as np
import scipy.ndimage as ndi
from PIL import Image

W, H, MM, SS = 256, 512, 0.001, 2          # pixels, metres a pixel, and the finer grid worked on
TURNS = 32


def noise(rng, shape, size):
    """Bumps `size` metres across, spread 1."""
    f = ndi.gaussian_filter(rng.standard_normal(shape), size / (MM / SS) / 2.6, mode='wrap')
    return f / f.std()


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grid():
    px = MM / SS
    u = (np.arange(W * SS) + 0.5) * px - W * MM / 2
    v = H * MM / 2 - (np.arange(H * SS) + 0.5) * px
    return np.meshgrid(u, v)


def boot(rng):
    u, v = grid()
    n = lambda s: noise(rng, u.shape, s)
    # How far outside the sole's edge (metres): the ball of the foot wider than the heel, and a little to one side.
    wide = 0.0655 + 0.0065 * step(-0.06, 0.08, v) - 0.0015 * np.exp(-((v + 0.045) / 0.04) ** 2)
    x = u - 0.003 * step(-0.02, 0.1, v)
    r = 0.056
    qx, qy = np.abs(x) - (wide - r), np.abs(v) - (0.166 - r)
    d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    crumb = d + 0.0013 * n(0.03) + 0.0005 * n(0.007)
    floor = -0.0125 - 0.003 * step(0.06, 0.15, v) - 0.0015 * step(-0.08, -0.15, v) + 0.0009 * n(0.05)
    # Ten bars of soil, 31 mm apart, flat on top with steep sides; here and there a piece has broken off.
    p = (v + 0.004 * u / 0.07) / 0.031 + 0.5
    t = np.abs(p - np.floor(p) - 0.5)                     # 0 at a bar's middle, 0.5 at a groove's
    bar = step(0.375, 0.265, t + 0.012 * n(0.007))
    bar *= step(-0.0095, -0.0150, crumb) * step(0.160, 0.152, np.abs(v))
    bar *= 1 - 0.6 * step(1.7, 2.6, n(0.014))
    inside = floor + (0.0072 + 0.0007 * n(0.03)) * bar + 0.00016 * n(0.004)
    rim = (0.0036 + 0.0016 * n(0.03)) * np.exp(-np.maximum(crumb, 0) / 0.020)
    clods = np.clip(n(0.011) - 0.9, 0, 1.6) * 0.0022 * np.exp(-np.maximum(crumb, 0) / 0.03)
    z = inside + (rim + clods - inside) * step(-0.0105, 0.0035, crumb)
    return z * step(0.126, 0.100, np.abs(u)) * step(0.254, 0.220, np.abs(v))


def dent(rng):
    u, v = grid()
    n = lambda s: noise(rng, u.shape, s)
    q = np.hypot(u, v) / 0.05 + 0.05 * n(0.02) + 0.02 * n(0.006)
    z = np.where(q < 1, -0.013 + 0.018 * q * q, 0.005 * np.exp(-(q - 1) * 3.5)) + 0.0003 * n(0.005) * np.exp(-q * q / 3)
    return ndi.gaussian_filter(z, 1.5) * step(0.125, 0.09, np.hypot(u, v))


def lit(z, el, turn):
    """How bright, against flat ground, with the Sun `el` up and `turn` clockwise of straight ahead."""
    px = MM / SS
    su, sv = math.sin(turn) * math.cos(el), math.cos(turn) * math.cos(el)
    gy, gx = np.gradient(z, px)
    r = (math.sin(el) - (gx * su - gy * sv)) / np.sqrt(1 + gx * gx + gy * gy) / math.sin(el)
    # Shadows: the lie of the soil toward the Sun.
    tall = z.max() - z.min()
    over = np.full(z.shape, -1.0)
    for k in range(1, int(tall / math.tan(el) / px) + 2):
        a, b = k * math.sin(turn), -k * math.cos(turn)
        over = np.maximum(over, ndi.shift(z, (-b, -a), order=1, mode='nearest') - z - k * px * math.tan(el))
    sun = step(0.0006, -0.0002, over)
    # In its own shadow, what the sunlit walls throw back.
    back = np.clip(0.16 + 0.15 * ndi.gaussian_filter(z, 3 / px * 0.001) / 0.015, 0.06, 0.2) * 0.55
    r = np.clip(r, 0, None) * sun
    r = np.maximum(r, back * step(0, 0.001, np.abs(ndi.gaussian_filter(z, 4))) + 0.0 * r)
    r = r.reshape(H, SS, W, SS).mean((1, 3))
    u, v = np.meshgrid((np.arange(W) + 0.5) / W * 2 - 1, (np.arange(H) + 0.5) / H * 2 - 1)
    keep = step(1.0, 0.86, np.maximum(np.abs(u), np.abs(v)))
    # What's brightest is eased off, as a lens and the eye do.
    r = np.where(r > 1.4, 1.4 + 1.1 * np.tanh((r - 1.4) / 1.1), r)
    return 1 + (r - 1) * keep


def main(out, names):
    here = os.path.dirname(os.path.abspath(__file__))
    z, pit = boot(np.random.default_rng(1972)), dent(np.random.default_rng(17))
    for name in names:
        el = math.radians(json.load(open(f'{out}/{name}/site.json'))['sunEl'])
        sheet = np.full((H * 5, W * 8), 128, 'u1')
        for k in range(TURNS + 1):
            r = lit(z, el, 2 * math.pi * k / TURNS) if k < TURNS else lit(pit, el, 0)
            y, x = (k // 8) * H, (k % 8) * W
            sheet[y:y + H, x:x + W] = np.clip(np.sqrt(r / 4) * 255 + 0.5, 0, 255).astype('u1')
        f = f'{out}/{name}/prints.webp'
        Image.fromarray(sheet).save(f, quality=82, method=6)
        print(name, f'{os.path.getsize(f) / 1e3:.0f} kB', flush=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:] or ['lm', 'alsep', 'shorty', 'st6'])

"""Drawn textures for the chariots: the gilded relief siding of the state chariots (and 121's front).

  python3 textures.py  ->  parts/relief_albedo.png, parts/relief_normal.png  (512 x 512, tiling in u)

The panels are gesso over wood, gilded, carved in low relief in horizontal registers and inlaid with coloured
glass and stone (cards 120, 122; Carter vol. 1). The registers here are drawn from that description, not
copied from a photograph: a spiral border at the foot, a field of feather (rishi) and lotus rows, a rosette band
under the rail with inlaid centres. The exact scenes are not reproduced (guess, see spec.md).
"""
from pathlib import Path

import numpy as np
from PIL import Image

N = 512
OUT = Path(__file__).parent / 'parts'


def main():
    OUT.mkdir(exist_ok=True)
    u, v = np.meshgrid((np.arange(N) + 0.5) / N, 1 - (np.arange(N) + 0.5) / N)   # v = 0 at the floor
    h = np.zeros((N, N))
    inlay = np.zeros((N, N), int)          # 0 none, 1 blue, 2 red, 3 turquoise

    def band(lo, hi):
        return (v >= lo) & (v < hi)

    # raised fillets between registers
    for y in (0.07, 0.10, 0.62, 0.66, 0.78, 0.81, 0.97):
        h += 0.8 * np.exp(-((v - y) / 0.006) ** 2)
    # foot: running spirals
    m = band(0.0, 0.07)
    k = 16
    ph = (u * k) % 1
    cy = (v - 0.035) / 0.03
    r = np.hypot((ph - 0.5) * 2.2, cy)
    ang = np.arctan2(cy, (ph - 0.5) * 2.2)
    sp = np.cos(6 * r - ang) * (r < 1)
    h += m * (0.5 + 0.5 * sp) * 0.7
    # field: rows of rishi feathers (scales) with inlay in every other row
    m = band(0.10, 0.62)
    rows = 6
    rv = (v - 0.10) / 0.52 * rows
    ri = np.floor(rv)
    fu = (u * 24 + 0.5 * (ri % 2)) % 1
    fv = rv % 1
    sc = np.hypot((fu - 0.5) * 1.6, fv - 0.15)
    feather = (sc < 0.55) & (sc > 0.40)
    core = sc < 0.36
    h += m * (feather * 0.9 + core * 0.35)
    inlay[m & core & (ri % 2 == 0)] = 1
    inlay[m & core & (ri % 2 == 1)] = 3
    # lotus row between fillets
    m = band(0.66, 0.78)
    lu = (u * 12) % 1
    lv = (v - 0.66) / 0.12
    petal = np.abs(lu - 0.5) < 0.42 * (1 - lv) * (lv > 0.05) + 0.06
    lotus = (np.abs(lu - 0.5) < 0.18 * np.sin(np.pi * np.clip(lv, 0, 1))) | (petal & (lv < 0.5))
    h += m * lotus * 0.8
    inlay[m & (np.abs(lu - 0.5) < 0.08) & (lv > 0.25) & (lv < 0.8)] = 2
    # rosettes under the rail
    m = band(0.81, 0.97)
    ru = (u * 18) % 1
    rv2 = (v - 0.89) / 0.07
    rr = np.hypot((ru - 0.5) * 2, rv2)
    ra = np.arctan2(rv2, (ru - 0.5) * 2)
    ros = (rr < 0.9) * (0.6 + 0.4 * np.cos(8 * ra)) * (rr > 0.3)
    h += m * ros * 0.9
    inlay[m & (rr < 0.3)] = np.where((np.floor(u * 18) % 2) == 0, 1, 2)[m & (rr < 0.3)]
    # gesso wear: low-frequency noise, chipped gilding
    rng = np.random.default_rng(7)
    noise = rng.normal(size=(N // 16, N // 16))
    noise = np.array(Image.fromarray(((noise - noise.min()) / np.ptp(noise) * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)) / 255.0
    fine = rng.random((N, N))
    h = np.clip(h, 0, 1.2)
    # albedo: worn gold leaf, reddish and darker in the hollows, gesso white where it has flaked
    gold = np.array([0.66, 0.49, 0.22])
    hollow = np.array([0.24, 0.14, 0.07])
    t = np.clip(h / 0.8, 0, 1)[..., None]
    col = hollow * (1 - t) + gold * t
    col *= (0.65 + 0.45 * noise[..., None]) * (0.85 + 0.3 * fine[..., None])
    flake = (noise < 0.25) & (fine < 0.10)
    col[flake] = [0.70, 0.66, 0.58]
    pal = {1: [0.05, 0.08, 0.20], 2: [0.30, 0.08, 0.05], 3: [0.12, 0.24, 0.22]}
    for k, c in pal.items():
        col[inlay == k] = np.array(c) * (0.9 + 0.2 * fine[inlay == k, None])
        h[inlay == k] -= 0.15
    Image.fromarray((np.clip(col, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(OUT / 'relief_albedo.png')
    gy, gx = np.gradient(h * 6.0)
    n = np.dstack([-gx, gy, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(OUT / 'relief_normal.png')
    print('wrote', OUT / 'relief_albedo.png', OUT / 'relief_normal.png')


if __name__ == '__main__':
    main()

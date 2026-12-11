"""The painted faces: each source photograph squared up, cut into tiles, with a relief read from it.

    python paint.py [starry cena wave scream]

In:  raw/<name>.jpg (fetch.sh; refs/SOURCES.md).
Out: work/<name>/tile_<row><col>_{hi,lo,normal}.png and work/<name>.json (sizes, scales).

The relief is inferred, not measured: a photograph lit from the gallery's lights shows a raised stroke brighter than
the paint round it and a groove darker, so the local brightness at the scale of a brush's bristles (0.1 to 2 mm) is
taken as height. Depths are estimates (spec.md).
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
HERE = Path(__file__).parent
WORK = HERE / 'work'

# size_mm: the object's published size; cols x rows tiles of `tile` px; `lo` px at start; `normal` px;
# relief: [(sigma_in_mm, sigma_out_mm, depth_mm)] bands; draft: the JPEG's decoding scale.
JOBS = {
    'starry': dict(size_mm=(921, 737), grid=(2, 2), tile=(4096, 4096), lo=(1024, 1024), normal=(2048, 2048), draft=2,
                   relief=[(0.12, 0.6, 0.16), (0.5, 2.2, 0.28)]),
    'scream': dict(size_mm=(735, 910), grid=(2, 2), tile=(4096, 4096), lo=(1024, 1024), normal=(2048, 2048), draft=4,
                   quad=True, relief=[(0.12, 0.7, 0.07), (0.6, 3.0, 0.05)]),
    'cena': dict(size_mm=(8800, 4887), grid=(3, 2), tile=(3420, 2848), lo=(1024, 1024), normal=(1024, 1024), draft=1,
                 relief=[(1.6, 6.0, 0.45)], soften=0.9),
    'wave': dict(size_mm=(379, 257), grid=(1, 1), tile=(4096, 2752), lo=(1024, 688), normal=(2048, 1376), draft=1,
                 relief=[(0.1, 0.5, 0.02)], paper=True),
    'pearl': dict(size_mm=(376, 445), grid=(2, 2), tile=(3456, 4096), lo=(864, 1024), normal=(1728, 2048), draft=1,
                  relief=[(0.08, 0.4, 0.05), (0.4, 1.8, 0.05)]),
    'saturn': dict(black=(0, 1.5, 10),        # this photograph's blacks are blue, which the Prado's own aren't
                   size_mm=(814, 1435), grid=(1, 1), tile=(1660, 3048), lo=(832, 1528), normal=(1660, 3048), draft=1,
                   relief=[(0.7, 3.0, 0.25), (3.0, 12.0, 0.4)]),
    # The three panels, cut out of one photograph; crop in the photograph at 1/8.
    'bosch_c': dict(src='bosch', crop=(901.8, 31, 2847.5, 2106), size_mm=(1725, 1858), grid=(3, 3), tile=(3072, 3312), lo=(512, 552), normal=(1024, 1104), draft=1,
                    relief=[(0.4, 2.0, 0.05)]),
    'bosch_l': dict(src='bosch', crop=(24.2, 31, 876, 2106), size_mm=(765, 1858), grid=(1, 3), tile=(4096, 3312), lo=(680, 552), normal=(1360, 1104), draft=1,
                    relief=[(0.4, 2.0, 0.05)]),
    'bosch_r': dict(src='bosch', crop=(2872.5, 31, 3725.5, 2106), size_mm=(765, 1858), grid=(1, 3), tile=(4096, 3312), lo=(680, 552), normal=(1360, 1104), draft=1,
                    relief=[(0.4, 2.0, 0.05)]),
}


def save(p, a):
    Image.fromarray(a).save(p, compress_level=2)


def load(name, draft):
    img = Image.open(HERE / f'raw/{name}.jpg')
    w, h = img.size
    if draft > 1:
        img.draft('RGB', (w // draft, h // draft))
    return np.asarray(img.convert('RGB'))


def line_fit(pts):
    """Robust line a*t + b through (t, v) points."""
    t, v = np.array(pts, float).T
    keep = np.ones(len(t), bool)
    for _ in range(8):
        a, b = np.polyfit(t[keep], v[keep], 1)
        r = np.abs(v - (a * t + b))
        keep = r < max(2.0, 2.5 * np.median(r[keep]))
    return a, b, r[keep].max()


def board_corners(img):
    """The Scream's board inside its dark surround: on each side, the outermost step from the dark holder to the
    lighter cardboard, along many scan lines, and a line through them."""
    s = 1000 / img.shape[1]
    small = cv2.GaussianBlur(cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA), (0, 0), 1.2).astype(float)
    # colour distance from the holder, sampled a third of the way into its strip
    H, W = small.shape[:2]
    lum = small.mean(2)
    sat = small.max(2) - small.min(2)
    board = (lum > 88) | (sat > 38)
    out = {}
    L, R, T, B = [], [], [], []
    for y in range(int(H * .08), int(H * .92), 3):
        xs = np.flatnonzero(board[y, :int(W * .08)])
        run = [x for x in xs if board[y, x:x + 6].all()]
        if run: L.append((y, run[0]))
        xs = np.flatnonzero(board[y, int(W * .92):]) + int(W * .92)
        run = [x for x in xs if board[y, x - 5:x + 1].all()]
        if run: R.append((y, run[-1] + 1))
    for x in range(int(W * .08), int(W * .92), 3):
        ys = np.flatnonzero(board[:int(H * .06), x])
        run = [y for y in ys if board[y:y + 6, x].all()]
        if run: T.append((x, run[0]))
        ys = np.flatnonzero(board[int(H * .94):, x]) + int(H * .94)
        run = [y for y in ys if board[y - 5:y + 1, x].all()]
        if run: B.append((x, run[-1] + 1))
    fits = {k: line_fit(v) for k, v in dict(L=L, R=R, T=T, B=B).items()}
    print('[paint] board edges (px of 1000):', {k: (round(a, 4), round(b, 1)) for k, (a, b, _) in fits.items()})

    def cross(v, h):
        a, b, _ = fits[v]; c, d, _ = fits[h]      # x = a y + b ; y = c x + d
        x = (a * d + b) / (1 - a * c)
        return x / s, (c * x + d) / s
    return np.float32([cross('L', 'T'), cross('R', 'T'), cross('R', 'B'), cross('L', 'B')])


def relief(rgb, mm_px, bands):
    lum = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32) / 255
    h = np.zeros_like(lum)
    for s0, s1, depth in bands:
        a = cv2.GaussianBlur(lum, (0, 0), max(0.4, s0 / mm_px))
        b = cv2.GaussianBlur(lum, (0, 0), s1 / mm_px)
        d = a - b
        d = d / (np.percentile(np.abs(d), 97) + 1e-6)
        h += np.tanh(d) * depth
    return h                                       # mm


def paper_fibres(shape, mm_px, rng):
    """Japanese mulberry paper: long fibres lying every way, 2 to 10 mm long, and the laid screen's fine lines."""
    h, w = shape
    f = np.zeros((h, w), np.float32)
    for _ in range(int(h * w * mm_px * mm_px * 0.10)):
        x, y = rng.random(2) * (w, h)
        L = rng.uniform(2, 9) / mm_px
        a = rng.normal(0, 0.9)
        n = 8
        t = np.linspace(-0.5, 0.5, n)
        bend = rng.normal(0, 0.15) * L * (t * t)
        pts = np.stack([x + np.cos(a) * t * L - np.sin(a) * bend, y + np.sin(a) * t * L + np.cos(a) * bend], 1)
        cv2.polylines(f, [np.round(pts * 8).astype(np.int32)], False, float(rng.uniform(.3, 1)), 1, cv2.LINE_AA, 3)
    f = cv2.GaussianBlur(f, (0, 0), 0.8)
    y = np.arange(h, dtype=np.float32)[:, None] * mm_px
    return 0.012 * f + 0.004 * np.sin(2 * np.pi * y / 0.9)


def normal_map(h_mm, mm_px):
    dx = cv2.Sobel(h_mm, cv2.CV_32F, 1, 0, ksize=3) / 8 / mm_px
    dy = cv2.Sobel(h_mm, cv2.CV_32F, 0, 1, ksize=3) / 8 / mm_px
    n = np.dstack([-dx, dy, np.ones_like(dx)])     # glTF: +Y up in the image
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return np.clip((n * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)


def run(name):
    J = JOBS[name]
    out = WORK / name
    out.mkdir(parents=True, exist_ok=True)
    img = load(J.get('src', name), J['draft'])
    if J.get('crop'):
        k = 8 / J['draft']
        x0, y0, x1, y1 = (round(v * k) for v in J['crop'])
        img = img[y0:y1, x0:x1].copy()
    if J.get('black'):
        b = np.float32(J['black'])
        img = np.clip((img - b) * 255 / (255 - b), 0, 255).astype(np.uint8)
    src = img.shape[:2]
    (cols, rows), (tw, th) = J['grid'], J['tile']
    W, H = cols * tw, rows * th
    if J.get('quad'):
        c = board_corners(img)
        print('[paint]', name, 'corners', c.round(1).tolist(), 'ratio',
              round(float(np.linalg.norm(c[1] - c[0]) / np.linalg.norm(c[3] - c[0])), 4))
        M = cv2.getPerspectiveTransform(c, np.float32([[0, 0], [W, 0], [W, H], [0, H]]))
        full = cv2.warpPerspective(img, M, (W, H), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)
    else:
        interp = cv2.INTER_AREA if W < src[1] else cv2.INTER_LANCZOS4
        full = cv2.resize(img, (W, H), interpolation=interp)
    if J.get('soften'):
        full = cv2.GaussianBlur(full, (0, 0), J['soften'])     # the photograph's own sharpening, taken back
    del img
    nw, nh = J['normal']
    NW, NH = cols * nw, rows * nh
    mm = J['size_mm'][0] / NW
    h = relief(cv2.resize(full, (NW, NH), interpolation=cv2.INTER_AREA), mm, J['relief'])
    if J.get('paper'):
        h += paper_fibres(h.shape, mm, np.random.default_rng(1831))
    n = normal_map(h, mm)
    for r in range(rows):
        for c in range(cols):
            t = full[r * th:(r + 1) * th, c * tw:(c + 1) * tw]
            save(out / f'tile_{r}{c}_hi.png', t)
            save(out / f'tile_{r}{c}_lo.png', cv2.resize(t, J['lo'], interpolation=cv2.INTER_AREA))
            save(out / f'tile_{r}{c}_normal.png', n[r * nh:(r + 1) * nh, c * nw:(c + 1) * nw])
    info = dict(source_px=[src[1] * J['draft'], src[0] * J['draft']], size_mm=J['size_mm'], grid=J['grid'],
                mm_per_px=round(J['size_mm'][0] / W, 4), source_ratio=round(src[1] / src[0], 4),
                size_ratio=round(J['size_mm'][0] / J['size_mm'][1], 4))
    (WORK / f'{name}.json').write_text(json.dumps(info))
    save(out / 'preview.png', cv2.resize(full, (1200, round(1200 * J['size_mm'][1] / J['size_mm'][0])), interpolation=cv2.INTER_AREA))
    save(out / 'preview_n.png', cv2.resize(n, (1200, round(1200 * J['size_mm'][1] / J['size_mm'][0])), interpolation=cv2.INTER_AREA))
    print('[paint]', name, info)


for job in sys.argv[1:] or JOBS:
    run(job)

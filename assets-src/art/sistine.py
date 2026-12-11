"""The Sistine Chapel's painted surfaces, put together out of photographs (fetch.sh; SOURCES.md).

    python -I sistine.py ceiling     the vault, in plan: one photograph of all of it, and over it sharper ones of its parts
    python -I sistine.py walls       the frescoes, the lunettes, the popes, the hangings, the Last Judgment

The vault: each sharper photograph is found in the whole one (SIFT, then a homography), bent onto it (optical flow) where
the vault's curve makes them differ, brought to its colours and laid over it, its edges faded. What none covers is the
whole photograph, enlarged.
"""
import glob
import os
import sys

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
RAW, OUT = os.path.join(HERE, 'raw', 'sistine'), os.path.join(HERE, 'work', 'sistine')
os.makedirs(OUT, exist_ok=True)
VW, VH = 12288, 4416                                       # the vault's canvas: the whole photograph, 3129 x 1125, enlarged


def rd(i, width=None):
    f = glob.glob(os.path.join(RAW, f'{i:03d}_*'))[0]
    im = Image.open(f).convert('RGB')
    if width and im.size[0] > width:
        im = im.resize((width, round(im.size[1] * width / im.size[0])), Image.LANCZOS)
    return np.asarray(im)


# What lies over what: later over earlier. (photograph, crop as fractions l t r b, how the sharp one is trusted)
CEILING = [
    (1, (0, 0, 1, 1)), (2, (0, 0, 1, 1)),
    (5, None), (6, None), (7, None), (8, None), (9, None), (10, None), (11, None), (12, None), (13, None),
    (14, None), (15, None), (44, None), (46, None), (47, None), (48, None),
    (49, None), (50, None), (51, None), (52, None), (53, None), (54, None), (55, None),
    (30, None), (32, None), (33, None), (36, None), (29, None), (31, None), (37, None), (38, None), (39, None), (40, None), (41, None), (35, None),
    (16, None), (25, None), (28, None), (26, None), (21, None), (17, None), (23, None), (19, None),
]


def ceiling():
    base = rd(0)
    big = cv2.resize(base, (VW, VH), interpolation=cv2.INTER_CUBIC)
    MW = 4096; k = MW / VW; MH = round(VH * k)              # where matching is done
    bm = cv2.resize(base, (MW, MH), interpolation=cv2.INTER_CUBIC)
    gray = lambda a: cv2.createCLAHE(3, (16, 16)).apply(cv2.cvtColor(a, cv2.COLOR_RGB2GRAY))
    sift = cv2.SIFT_create(60000, contrastThreshold=.02)
    bg = gray(bm)
    kb, db = sift.detectAndCompute(bg, None)
    flann = cv2.FlannBasedMatcher(dict(algorithm=1, trees=5), dict(checks=80))
    canvas = big.astype(np.float32); cover = np.zeros((VH, VW), np.uint8)
    for n, crop in CEILING:
        if not glob.glob(os.path.join(RAW, f'{n:03d}_*')):
            print(n, 'missing'); continue
        src = rd(n)
        # about the size it has on the vault, guessed and then found: at 1800 px wide, then again at its scale
        best = None
        for w in (500, 800, 1300, 2000):
            s = w / src.shape[1]
            if s > 1.6:
                continue
            small = cv2.resize(src, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
            ks, ds = cv2.SIFT_create(12000, contrastThreshold=.02).detectAndCompute(gray(small), None)
            if ds is None or len(ds) < 20:
                continue
            m = [a for a, b in flann.knnMatch(ds, db, k=2) if a.distance < .78 * b.distance]
            if len(m) < 12:
                continue
            p = np.float32([ks[a.queryIdx].pt for a in m]) / s; q = np.float32([kb[a.trainIdx].pt for a in m])
            H, ok = cv2.findHomography(p, q, cv2.USAC_MAGSAC, 6.0, maxIters=20000, confidence=.9999)
            if H is not None and (best is None or ok.sum() > best[1]):
                best = (H, int(ok.sum()), len(m), p[ok.ravel() > 0], q[ok.ravel() > 0])
        if best is None or best[1] < 14:
            print(n, 'NOT FOUND', best and best[1:3]); continue
        H, good, tot, p, q = best
        h, w = src.shape[:2]
        cs = cv2.perspectiveTransform(np.float32([[[0, 0], [w, 0], [w, h], [0, h]]]), H)[0]
        # no farther than the found points reach (a little over): a homography runs wild beyond them
        x0, y0 = q.min(0) - 60; x1, y1 = q.max(0) + 60
        x0, y0 = max(0, int(max(x0, cs[:, 0].min()))), max(0, int(max(y0, cs[:, 1].min()))); x1, y1 = min(MW, int(min(x1, cs[:, 0].max()))), min(MH, int(min(y1, cs[:, 1].max())))
        area = cv2.contourArea(cs.astype(np.float32)); dens = np.sqrt(w * h / max(area, 1)) * k * 1   # source px per canvas px
        print(n, f'{good}/{tot} found, at', (x0, y0, x1, y1), 'sharpness', round(float(dens), 2), flush=True)
        if x1 - x0 < 60 or y1 - y0 < 60:
            continue
        # the photograph on the matching canvas, then bent onto the whole one by the flow between them
        T = np.float32([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]])
        wm = cv2.warpPerspective(src, T @ H, (x1 - x0, y1 - y0), flags=cv2.INTER_AREA)
        valid = cv2.warpPerspective(np.full((h, w), 255, np.uint8), T @ H, (x1 - x0, y1 - y0)) > 250
        a, b = gray(bm[y0:y1, x0:x1]), gray(wm)
        dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); dis.setUseSpatialPropagation(True); dis.setFinestScale(1)
        fl = dis.calc(a, b, None)
        fl = np.dstack([cv2.medianBlur(fl[..., c], 5) for c in (0, 1)])
        mag = np.hypot(fl[..., 0], fl[..., 1]); lim = 45
        fl *= np.minimum(1, lim / np.maximum(mag, 1e-3))[..., None]
        fl = cv2.GaussianBlur(fl, (0, 0), 9)
        # full size
        K = 1 / k
        X0, Y0, X1, Y1 = (round(v * K) for v in (x0, y0, x1, y1))
        W2, H2 = X1 - X0, Y1 - Y0
        yy, xx = np.mgrid[0:H2, 0:W2].astype(np.float32)
        F = cv2.resize(fl, (W2, H2), interpolation=cv2.INTER_LINEAR)
        mx, my = (xx + X0) * k + F[..., 0], (yy + Y0) * k + F[..., 1]
        Hi = np.linalg.inv(H)
        d = Hi[2, 0] * mx + Hi[2, 1] * my + Hi[2, 2]
        sx, sy = ((Hi[0, 0] * mx + Hi[0, 1] * my + Hi[0, 2]) / d).astype(np.float32), ((Hi[1, 0] * mx + Hi[1, 1] * my + Hi[1, 2]) / d).astype(np.float32)
        if dens > 1.3:
            src = cv2.GaussianBlur(src, (0, 0), dens * .4)
        lay = cv2.remap(src, sx, sy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        m = 8
        inside = ((sx > m) & (sx < w - m) & (sy > m) & (sy < h - m)).astype(np.uint8)
        # black borders round a photograph are no part of it
        inside[:1] = inside[-1:] = 0; inside[:, :1] = inside[:, -1:] = 0
        dist = cv2.distanceTransform(inside, cv2.DIST_L2, 5)
        # where the two still differ (another scene, a bad bend), the whole one stays
        small = (W2 // 3, H2 // 3)
        A = cv2.resize(big[Y0:Y1, X0:X1], small, interpolation=cv2.INTER_AREA); B = cv2.resize(np.clip(lay, 0, 255).astype(np.uint8), small, interpolation=cv2.INTER_AREA)
        ga, gb = (cv2.GaussianBlur(gray(v).astype(np.float32), (0, 0), 3) for v in (A, B))
        R = 22
        g = lambda v: cv2.GaussianBlur(v, (0, 0), R)
        ma, mb = g(ga), g(gb); sa, sb = np.sqrt(np.maximum(g(ga * ga) - ma * ma, 1)), np.sqrt(np.maximum(g(gb * gb) - mb * mb, 1))
        ncc = (g(ga * gb) - ma * mb) / (sa * sb)
        trust = np.clip((ncc - .45) / .25, 0, 1) * (cv2.resize(inside, small) > 0)
        trust = cv2.GaussianBlur(cv2.erode(trust.astype(np.float32), np.ones((15, 15))), (0, 0), 8)
        alpha = cv2.resize(trust, (W2, H2)) * np.clip(dist / 90, 0, 1)
        # its colours: the whole photograph's, at a hand's breadth
        LA, LB = (cv2.cvtColor(v, cv2.COLOR_RGB2LAB).astype(np.float32) for v in (A, B))
        out = np.empty_like(LB)
        wt = trust + 1e-3
        blur = lambda v, s: cv2.GaussianBlur(v * wt, (0, 0), s) / cv2.GaussianBlur(wt, (0, 0), s)
        gain = np.dstack([np.clip(blur(LA[..., 0], 30) / np.maximum(blur(LB[..., 0], 30), 8), .5, 2)])
        shift = np.dstack([blur(LA[..., c], 30) - blur(LB[..., c], 30) for c in (1, 2)])
        L = cv2.cvtColor(np.clip(lay, 0, 255).astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)
        G, S2 = cv2.resize(gain, (W2, H2)), cv2.resize(shift, (W2, H2))
        L[..., 0] = np.clip(L[..., 0] * G, 0, 255); L[..., 1:] = np.clip(L[..., 1:] + S2, 0, 255)
        lay = cv2.cvtColor(L.astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32)
        al = alpha[..., None]
        canvas[Y0:Y1, X0:X1] = canvas[Y0:Y1, X0:X1] * (1 - al) + lay * al
        cover[Y0:Y1, X0:X1] = np.maximum(cover[Y0:Y1, X0:X1], (alpha * 255).astype(np.uint8))
    out = np.clip(canvas, 0, 255).astype(np.uint8)
    Image.fromarray(out).save(os.path.join(OUT, 'ceiling.png'), compress_level=1)
    Image.fromarray(cv2.resize(cover, (2048, 736))).save(os.path.join(OUT, 'cover.png'))
    Image.fromarray(cv2.resize(out, (2000, 719), interpolation=cv2.INTER_AREA)).save(os.path.join(OUT, 'ceiling_small.jpg'), quality=92)


PLATES = os.path.join(RAW, 'plates')


def floor():
    """The inlaid marble floor: its plan from Steinmann's plate IX; the great square's patterns from his colour plate X,
    a quarter of it turned into four (the real four differ a little); the nave's circles and fields made of pieces of
    that. 13.4 x 40.9 m, the altar at the top, 160 px a metre; cooler and greyer than the print, as the stones are."""
    P = 160; FW, FH = round(13.4 * P), round(40.9 * P)
    plate = np.asarray(Image.open(os.path.join(PLATES, 'floor_n28.jpg')).convert('RGB'))
    q = plate[739:2088, 363:1709]                            # the lower left quarter: its upper right corner is the square's middle
    S = round(11.4 * P)
    quarter = cv2.resize(q, (S // 2, S // 2), interpolation=cv2.INTER_AREA)
    # past the print's edge the middle disc is drawn whole
    sq = np.vstack([np.hstack([quarter[::-1], quarter[::-1, ::-1]]), np.hstack([quarter, quarter[:, ::-1]])])
    rng = np.random.default_rng(5)
    out = np.zeros((FH, FW, 3), np.float32); out[:] = (208, 201, 186)
    # slabs of white and grey marble wherever nothing else is
    for y in range(0, FH, 110):
        for x in range(-60 * ((y // 110) % 2), FW, 190):
            out[y:y + 108, max(0, x):x + 188] = np.array([208, 202, 190]) + rng.normal(0, 6)
    def put(a, x, y, w, h):
        x0, y0 = round((x + 6.7) * P), round(y * P); a = cv2.resize(a, (round(w * P), round(h * P)), interpolation=cv2.INTER_AREA)
        hh, ww = min(a.shape[0], FH - y0), min(a.shape[1], FW - x0)
        out[y0:y0 + hh, x0:x0 + ww] = a[:hh, :ww]
    put(sq, -5.75, 8.7, 11.4, 11.4)
    # fields of small patterns out of the plate, in the plan's places
    px = lambda x0, y0, x1, y1: plate[round(y0 * 1.3216):round(y1 * 1.3216), round(x0 * 1.3216):round(x1 * 1.3216)]
    fields = [px(412, 565, 540, 680), px(412, 985, 540, 1180), px(655, 1310, 880, 1436), px(705, 650, 785, 735), px(1160, 1310, 1287, 1434), px(1110, 1075, 1195, 1140), px(1010, 700, 1090, 770)]
    def field(k, x, y, w, h):
        a = fields[k % len(fields)]; sc = P / 178                                   # the plate has 178 px to a metre (1346 px, 5.7 m, over 1.3216)
        a = cv2.resize(a, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
        W2, H2 = round(w * P), round(h * P)
        t = np.tile(a, (H2 // a.shape[0] + 1, W2 // a.shape[1] + 1, 1))[:H2, :W2].copy()
        cv2.rectangle(t, (0, 0), (W2 - 1, H2 - 1), (222, 212, 188), 10)
        put(t, x, y, w, h)
    for k in range(9): field(k, -4.2 + k * 1.14, 6.6, .85, 1.5)
    for k in range(7): field(k + 2, -5.75 + k * 1.64, 20.3, 1.5, .45)
    field(1, -1.4, 21.0, 2.7, .75)
    for s in (-1, 1):                                                             # the nave: three by nine panels a side
        for j in range(9):
            for i in range(3):
                x = s * (2.35 + i * 1.04) - (0 if s > 0 else .78)
                field(i + j * 2, x, 23.7 + j * 1.73, .78, 1.5)
        field(2, s * 3.85 - 1.5, 22.7, 3.0, .6); field(2, s * 3.85 - 1.5, 39.1, 3.0, .6)
    # the six great rounds, linked
    ring = [px(292, 560, 347, 1490), px(609, 560, 660, 1240), px(368, 900, 389, 1440), px(565, 780, 586, 1180)]      # strips to bend round
    RX = 1.85; cy = [24.35 + 3.15 * k for k in range(6)]
    yy, xx = np.mgrid[round(22.4 * P):round(40.6 * P), round((6.7 - RX) * P):round((6.7 + RX) * P)].astype(np.float32)
    X, Y = xx / P - 6.7, yy / P
    block = np.zeros((*X.shape, 3), np.float32); block[:] = fields[3].mean((0, 1)) * .9
    f3 = np.tile(cv2.resize(fields[3], None, fx=.9, fy=.9), (60, 20, 1))[:X.shape[0], :X.shape[1]]
    block[:] = f3
    for k, c in enumerate(cy):
        r, a = np.hypot(X, Y - c), np.arctan2(Y - c, X)
        rs = [1.85, 1.62, 1.35, 1.2, .95, .82, .55, .45, .22]
        for n in range(len(rs) - 1):
            m = (r <= rs[n]) & (r > rs[n + 1])
            if n % 2 == 0:                                                         # inlay
                st = ring[(n // 2 + k) % len(ring)]
                u = (r[m] - rs[n + 1]) / (rs[n] - rs[n + 1]); wid = rs[n] - rs[n + 1]
                L = st.shape[0] / st.shape[1] * wid; turns = max(1, round(2 * np.pi * rs[n] / L))
                v = (a[m] / (2 * np.pi) + .5) * turns % 1
                block[m] = st[np.clip((v * (st.shape[0] - 1)).astype(int), 0, st.shape[0] - 1), np.clip((u * (st.shape[1] - 1)).astype(int), 0, st.shape[1] - 1)]
            else:
                block[m] = (218, 208, 186)
        m = r <= .22
        block[m] = [(120, 52, 50), (66, 92, 74), (206, 196, 172)][k % 3]
    x0, y0 = round((6.7 - RX) * P), round(22.4 * P)
    out[y0:y0 + block.shape[0], x0:x0 + block.shape[1]] = block
    # stone, not ink: its red is porphyry, its green serpentine, worn and pale
    g = out.mean(2, keepdims=True)
    out = g * .42 + out * .58
    out = 118 + (out - 118) * .80
    n = cv2.resize(rng.normal(0, 1, (FH // 40, FW // 40)).astype(np.float32), (FW, FH), interpolation=cv2.INTER_CUBIC)
    out *= (1 + .035 * n)[..., None] * np.float32([1, .985, .95])
    out += rng.normal(0, 3, out.shape[:2])[..., None]
    o = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)); o.save(os.path.join(OUT, 'floor.png'), compress_level=1)
    o.resize((FW // 4, FH // 4)).save(os.path.join(OUT, 'floor_small.jpg'), quality=90)


# ---------------------------------------------------------------- the walls

P = 200                                                    # pixels a metre
LONG, TALL = 8192, 3520                                    # a long wall: 40.96 m, from the floor to the lunettes' tops
AX = [3.75 + 6.66 * k for k in range(6)]                   # the windows, from the altar wall
# From the altar to the door: the frescoes, and over the windows the ancestors.
SOUTH = [(99, 'OBSERVATIO ANTIQVE REGENERATIONIS A MOISE PER CIRCONCISIONEM'), (100, 'TEMPTATIO MOISI LEGIS SCRIPTAE LATORIS'), (101, 'CONGREGATIO POPVLI A MOISE LEGEM SCRIPTAM ACCEPTVRI'),
         (102, 'PROMVLGATIO LEGIS SCRIPTAE PER MOISEM'), (103, 'CONTVRBATIO MOISI LEGIS SCRIPTAE LATORIS'), (104, 'REPLICATIO LEGIS SCRIPTAE A MOISE')]
NORTH = [(105, 'INSTITVTIO NOVAE REGENERATIONIS A CHRISTO IN BAPTISMO'), (106, 'TEMPTATIO IESV CHRISTI LATORIS EVANGELICAE LEGIS'), (107, 'CONGREGATIO POPVLI LEGEM EVANGELICAM ACCEPTVRI'),
         (108, 'PROMVLGATIO EVANGELICAE LEGIS PER CHRISTVM'), (109, 'CONTVRBATIO IESV CHRISTI LEGISLATORIS'), (110, 'REPLICATIO LEGIS EVANGELICAE A CHRISTO')]
LUNETTES = {'south': [70, 68, 66, 64, 61, 59], 'north': [69, 67, 65, 63, 62, 60], 'door': [57, 58]}
CROP = {110: (.045, .150, .955, .985)}
CAPS = '/System/Library/Fonts/Supplemental/Baskerville.ttc'


def even(a, L=112, spread=1.0):
    """A photograph taken too dark or too light, brought to the others' lightness."""
    lab = cv2.cvtColor(a, cv2.COLOR_RGB2LAB).astype(np.float32)
    l = lab[..., 0] / 255
    m = float(l.mean()); g = np.clip(np.log(L / 255) / np.log(max(m, .05)), .62, 1.25)
    lab[..., 0] = np.power(l, g) * 255
    return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)


def fresco(n, w, h):
    a = rd(n); H, W = a.shape[:2]; l, t, r, b = CROP.get(n, (.006, .008, .994, .992))
    a = a[round(t * H):round(b * H), round(l * W):round(r * W)]
    return cv2.resize(even(a), (w, h), interpolation=cv2.INTER_AREA if a.shape[1] > w else cv2.INTER_CUBIC)


def frames():
    """One bay of the wall's middle, pilaster to pilaster, from a photograph squared up: 6.66 x 5.55 m (4.30 to 9.85 m up)."""
    a = rd(114); k = a.shape[1] / 1500
    H = cv2.getPerspectiveTransform(np.float32([(227, 162), (1250, 95), (1283, 728), (150, 740)]) * k, np.float32([(1.35, .9), (6.85, .9), (6.85, 4.3), (1.35, 4.3)]) * P)
    r = cv2.warpPerspective(a, H, (1680, 1220), flags=cv2.INTER_AREA)
    t = r[0:1110, 168:1460].copy()
    for y0, y1 in ((0, 52), (52, 94)):                      # past the photograph's edge, and the letters: the moulding repeated
        seg = r[y0:y1, 20:200] if y0 == 52 else r[y0:y1, 200:640]
        m = np.hstack([seg, seg[:, ::-1]] * 9)[:, :t.shape[1]]
        t[y0:y1] = m
    t[0:24] = t[24:25]                                      # (the gallery's floor hides it)
    t[860:1110, 1225:1292] = t[860:1110, 0:67][:, ::-1]
    panel = r[182:868, 274:1366].copy()                      # the Calling of the Apostles, the photograph's own fresco
    return cv2.resize(t, (1332, 1110), interpolation=cv2.INTER_AREA), panel, r


def hangings():
    """The painted cloths, cloth of gold and cloth of silver: one fold of each from a photograph, its dark evened out."""
    b = rd(120); k = b.shape[1] / 1500
    def q(pts):
        H = cv2.getPerspectiveTransform(np.float32(pts) * k, np.float32([(0, 0), (800, 0), (800, 800), (0, 800)])); return cv2.warpPerspective(b, H, (800, 800), flags=cv2.INTER_AREA)
    out = []
    for pts, x0, y0, h, col, gain in (([(5, 385), (197, 540), (197, 945), (5, 985)], 258, 96, 196, (158, 112, 58), 1.15), ([(1268, 690), (1495, 612), (1495, 985), (1268, 945)], 1060 - 800, 88, 196, (128, 120, 106), 1.5)):
        a = q(pts).astype(np.float32)
        c = a[y0:y0 + h + 30, x0:x0 + 76]
        low = cv2.GaussianBlur(c, (0, 0), 28)
        c = np.array(col, np.float32) + (c - low * .85 - (c - low * .85).mean((0, 1))) * gain
        c = np.hstack([c, c[:, ::-1]])
        f = np.linspace(0, 1, 30)[:, None, None]             # the top fades into the one above
        cell = c[:h].copy(); cell[:30] = c[h:h + 30] * (1 - f) + c[:30] * f
        cell = cv2.resize(cell, (138, 178), interpolation=cv2.INTER_CUBIC)
        t = np.tile(cell, (4, 8, 1))[:640, :1104]
        t *= np.linspace(1.0, .82, 640)[:, None, None]
        out.append(np.clip(t, 0, 255).astype(np.uint8))
    return out


def popes():
    """The painted niches: Sixtus II's whole, and in its frame the two others that have good photographs."""
    a = rd(118); h, w = a.shape[:2]
    k = w / 500
    m = np.zeros((h, w), np.uint8)
    m[round(808 * k):round(836 * k)] = 1; m[round(820 * k):, round(208 * k):round(244 * k)] = 1                    # the gallery's rail, in front of it
    a = cv2.inpaint(a, m, 9, cv2.INPAINT_TELEA)
    f = a.astype(np.float32) * np.float32([1.22, 1.10, 1.0]); f = np.clip(f * 1.08, 0, 255).astype(np.uint8)        # the photograph is greenish
    g = f.astype(np.float32); m = cv2.GaussianBlur(g.mean(2), (0, 0), 1); g2 = g.copy(); g2[:] = m[..., None] * np.float32([1.03, 1.0, .93]); kp = np.zeros((h, w, 1), np.float32); kp[round(90 * k):round(812 * k), round(137 * k):round(352 * k)] = 1; kp = cv2.GaussianBlur(kp, (0, 0), 6)[..., None]
    warm = np.clip((g[..., :1] - g[..., 2:]) / 60 - .55, 0, 1)                 # the gilding keeps its colour
    f = np.clip(g * np.maximum(kp, warm) + g2 * (1 - np.maximum(kp, warm)), 0, 255).astype(np.uint8)
    out = [f]
    for n in (116, 117):
        g = f.copy(); x0, x1, y0, y1 = (round(v * k) for v in (136, 360, 92, 816))
        g[y0:y1, x0:x1] = cv2.resize(rd(n), (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA)
        out.append(g)
    return [cv2.resize(v, (424, 830), interpolation=cv2.INTER_AREA) for v in out]


def doorband():
    """The popes and blind windows over the door, from a photograph squared up: 13.4 m by 4.0 (10.1 to 14.1 m up)."""
    a = rd(115); k = a.shape[1] / 1200
    q = lambda x, y: ((420 + (x - 800) / 1.695) * k, (230 + y / 1.695) * k)
    H = cv2.getPerspectiveTransform(np.float32([q(808, 278), q(1742, 218), q(1785, 492), q(806, 512)]), np.float32([(0, 0), (2680, 0), (2680, 800), (0, 800)]))
    b = cv2.warpPerspective(a, H, (2680, 800), flags=cv2.INTER_CUBIC).astype(np.float32)
    low = cv2.GaussianBlur(b, (0, 0), 160)
    b = b * (np.float32([160, 152, 138]) / np.maximum(low, 12)) ** .8           # the photograph's yellow dusk, taken out
    return np.clip(128 + (b - 128) * .85, 0, 255).astype(np.uint8)


def letters(w, h, t, under):
    from PIL import ImageDraw, ImageFont
    im = Image.fromarray(under); d = ImageDraw.Draw(im); size = 30
    while True:
        f = ImageFont.truetype(CAPS, size)
        if d.textlength(t.replace(' ', ' · '), font=f) < w * .96: break
        size -= 1
    t = t.replace(' ', ' · '); L = d.textlength(t, font=f)
    d.text(((w - L) / 2, (h - size * 1.12) / 2), t, font=f, fill=(96, 84, 66))
    return np.asarray(im)


def wall(side):
    T, calling, r = frames(); gold, silver = hangings(); P3 = popes()
    scenes = SOUTH if side == 'south' else NORTH
    c = np.zeros((TALL, LONG, 3), np.uint8); c[:] = (176, 168, 150)
    Y = lambda z: round(TALL - z * P)
    rng = np.random.default_rng(2)
    c[Y(1.0):, :] = (118, 108, 96)
    pil = cv2.resize(r[232:806, 92:246], (170, Y(1.0) - Y(4.3)), interpolation=cv2.INTER_AREA)
    for k, d in enumerate(AX):
        xc = round(((40.9 - d) if side == 'south' else d) * P); x0 = xc - 666
        b = T.copy()
        n, words = scenes[k]
        sx = 1332 / 1292
        px0, px1, py0, py1 = round((274 - 168) * sx), round((1366 - 168) * sx), 182, 868
        b[py0:py1, px0:px1] = cv2.resize(calling, (px1 - px0, py1 - py0)) if n == 107 else fresco(n, px1 - px0, py1 - py0)
        b[54:92, 130:1210] = letters(1080, 38, words, b[54:92, 130:1210].copy())
        # the hangings
        cloth = gold if (k + (side == 'north')) % 2 == 0 else silver
        zone = np.zeros((Y(1.0) - Y(4.36), 1332, 3), np.uint8); zone[:] = (120, 98, 70)
        zone[:640, 114:114 + 1104] = cloth[:zone.shape[0]]; zone[640:, 114:1218] = cloth[:zone.shape[0] - 640]
        lo, hi = 0, 1332
        full = np.vstack([b, np.zeros((Y(1.0) - Y(4.30), 1332, 3), np.uint8)])
        # under the swags the cloth goes on
        full[1110 - 12:, :] = zone[:full.shape[0] - 1098]
        # the swags' cloth, gold in the photograph: silver where the cloth is
        if cloth is silver:
            s = full[1030:1098, 114:1218].astype(np.float32); full[1030:1098, 114:1218] = np.clip(s.mean(2, keepdims=True) * np.float32([1.06, 1, .9]), 0, 255)
        for xp in (0, 1332 - 85):
            half = pil[:, 85:] if xp == 0 else pil[:, :85]
            full[1110:1110 + pil.shape[0], xp:xp + 85] = half[:full.shape[0] - 1110]
        y0 = Y(9.85)
        a0, a1 = max(0, x0), min(LONG, x0 + 1332)
        c[y0:y0 + full.shape[0], a0:a1] = full[:, a0 - x0:a1 - x0]
        # past the last bays, the pilaster's other half
        if x0 > 0 and k == (5 if side == 'south' else 0): c[y0:y0 + full.shape[0], :x0] = full[:, :x0][:, ::-1]
        if x0 + 1332 < LONG and k == (0 if side == 'south' else 5):
            w = LONG - x0 - 1332; c[y0:y0 + full.shape[0], x0 + 1332:] = full[:, 1332 - w:][:, ::-1]
        for s in (-1, 1):
            p = P3[(k * 2 + (s > 0) + (side == 'north')) % 3]
            if (k + (s > 0)) % 2: p = p[:, ::-1]
            p = p.copy(); i = p[85:700, 118:306]; i[:] = np.clip(i.astype(np.float32) * [(1, 1, 1), (.96, 1, 1.06), (1.06, .98, .92), (.95, .97, .95)][(k + (s > 0)) % 4], 0, 255)
            xx = xc + s * 443 - 212
            q0, q1 = max(0, xx), min(LONG, xx + 424)
            if q1 > q0: c[Y(14.1):Y(14.1) + 830, q0:q1] = p[:, q0 - xx:q1 - xx]
        c[Y(10.0):Y(9.85)] = (150, 142, 126)
        L = even(rd(LUNETTES[side][k]), 120)
        L = cv2.resize(L, (1312, round(3.62 * P)), interpolation=cv2.INTER_CUBIC)
        xx = xc - 656; q0, q1 = max(0, xx), min(LONG, xx + 1312); yt = Y(17.42)
        c[yt:yt + L.shape[0], q0:q1] = L[:, q0 - xx:q1 - xx]
    return c


def entrance():
    """The wall over the door: 13.4 m x 17.6 m."""
    T, calling, r = frames(); gold, silver = hangings(); P3 = popes()
    W = 2680; c = np.zeros((TALL, W, 3), np.uint8); c[:] = (176, 168, 150); Y = lambda z: round(TALL - z * P)
    c[Y(1.0):] = (118, 108, 96)
    for k, (n, words) in enumerate(((111, 'RESVRRECTIO DOMINI'), (112, 'DISPVTATIO DE CORPORE MOISI'))):
        xc = 670 + k * 1340; x0 = xc - 666
        b = T.copy(); b[182:868, 109:1235] = fresco(n, 1126, 686)
        full = np.vstack([b, np.zeros((Y(1.0) - Y(4.30), 1332, 3), np.uint8)])
        full[1098:, :] = cv2.resize((gold, silver)[k], (1332, full.shape[0] - 1098))
        c[Y(9.85):Y(9.85) + full.shape[0], x0:x0 + 1332] = full
        c[Y(10.0):Y(9.85)] = (150, 142, 126)
        pic = rd(LUNETTES['door'][k])
        if n == 111:                                        # one photograph's black corners: the other's
            o = cv2.resize(rd(LUNETTES['door'][1])[:, ::-1], (pic.shape[1], pic.shape[0]))
            bl = cv2.GaussianBlur(cv2.dilate((pic.max(2) < 14).astype(np.float32), np.ones((9, 9))) * (cv2.GaussianBlur((pic.max(2) < 14).astype(np.float32), (0, 0), 12) > .5), (0, 0), 3)[..., None]
            pic = (pic * (1 - bl) + o * bl).astype(np.uint8)
        L = cv2.resize(even(pic, 120), (1340, round(3.7 * P)), interpolation=cv2.INTER_CUBIC); yt = Y(17.5)
        c[yt:yt + L.shape[0], xc - 670:xc + 670] = L
    b = doorband(); c[Y(14.1):Y(14.1) + 800] = b
    return c


def tiles():
    """Everything cut up for encode (work/sistine/t/<name>.png), and small for the room's bake and for while it loads (work/tex/sx_<name>.jpg)."""
    td, tex = os.path.join(OUT, 't'), os.path.join(HERE, 'work', 'tex'); os.makedirs(td, exist_ok=True)
    def put(name, a):
        a = a[:a.shape[0] // 4 * 4, :a.shape[1] // 4 * 4]
        Image.fromarray(a).save(os.path.join(td, name + '.png'), compress_level=1)
        s = 512 / max(a.shape[:2]); Image.fromarray(cv2.resize(a, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)).save(os.path.join(tex, f'sx_{name}.jpg'), quality=88)
    for side in ('south', 'north'):
        a = wall(side)
        for k in range(4): put(f'{side}{k}', a[:, k * 2048:(k + 1) * 2048])
        Image.fromarray(cv2.resize(a, (2048, 880), interpolation=cv2.INTER_AREA)).save(os.path.join(OUT, f'{side}.jpg'), quality=90)
    e = entrance(); put('door', e); Image.fromarray(cv2.resize(e, (670, 880), interpolation=cv2.INTER_AREA)).save(os.path.join(OUT, 'door.jpg'), quality=90)
    j = rd(97).copy(); w = j.shape[1] // 2; k = j.shape[1] / 900
    m = np.zeros(j.shape[:2], np.uint8)                      # the crucifix and the candles in front of it, filled in: the room has its own
    for x0, y0, x1, y1 in [(437, 841, 462, 991), (388, 862, 510, 892), (455, 88, 462, 160)] + [(c - 6, 902, c + 6, 991) for c in (306, 346, 386, 505, 544, 588)] + [(c - 13, 960, c + 13, 991) for c in (306, 346, 386, 505, 544, 588)]:
        m[round(y0 * k):round(y1 * k), round(x0 * k):round(x1 * k)] = 255
    half = cv2.inpaint(cv2.resize(j, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), cv2.resize(m, None, fx=.5, fy=.5, interpolation=cv2.INTER_NEAREST), 12, cv2.INPAINT_TELEA)
    j = np.where(m[..., None] > 0, cv2.resize(half, (j.shape[1], j.shape[0])), j)
    put('judge0', j[:, :w]); put('judge1', j[:, w:])
    f = np.asarray(Image.open(os.path.join(OUT, 'floor.png'))); h = f.shape[0] // 2
    put('floor0', f[:h]); put('floor1', f[h:])
    v = np.asarray(Image.open(os.path.join(OUT, 'ceiling.png')))
    for row in range(2):
        for k in range(4): put(f'vault{row}{k}', v[row * VH // 2:(row + 1) * VH // 2, k * VW // 4:(k + 1) * VW // 4])


def props():
    """The altar, its wall's panels and doors, the marble screen: pieces of photographs, for the room (work/tex/sx_*.jpg)."""
    tex = os.path.join(HERE, 'work', 'tex')
    a = rd(123); k = a.shape[1] / 1600; oy = 260 * a.shape[1] / 780
    crop = lambda x0, y0, x1, y1: a[round(oy + y0 * k):round(oy + y1 * k), round(x0 * k):round(x1 * k)]
    def cool(v, gain):
        g = np.float32([.80, .98, 1.32]) * gain
        return np.clip(255 * (np.clip(v.astype(np.float32) / 255 * g, 0, 1)) ** .82, 0, 255).astype(np.uint8)
    save = lambda n, v: Image.fromarray(v).save(os.path.join(tex, f'sx_{n}.jpg'), quality=92)
    q = crop(232, 100, 440, 232); q = np.hstack([q, q[:, ::-1]]); q = np.vstack([q, q[::-1]])
    save('dado', cv2.resize(cool(q, 1.15), (1024, 768), interpolation=cv2.INTER_AREA))
    d = crop(1431, 95, 1525, 388); save('door2', cv2.resize(cool(np.hstack([d[:, ::-1], d]), 1.1), (640, 1024), interpolation=cv2.INTER_AREA))
    v = crop(556, 158, 1086, 332).copy()
    m = np.zeros(v.shape[:2], np.uint8)
    xs = np.linspace(540, 1206, 60); t = (xs - 850) / 330; ys = 302 - 60 * np.abs(t) ** 1.9
    cv2.polylines(m, [np.int32(np.stack([(xs - 556) * k, (ys - 158) * k], 1))], False, 255, round(11 * k))
    hsv = cv2.cvtColor(v, cv2.COLOR_RGB2HSV); red = ((hsv[..., 0] < 7) | (hsv[..., 0] > 172)) & (hsv[..., 1] > 190)
    m = cv2.dilate(((m > 0) & red).astype(np.uint8) * 255, np.ones((7, 7)))
    save('altar', cv2.resize(cool(cv2.inpaint(v, m, 7, cv2.INPAINT_TELEA), 1.05), (1600, 526), interpolation=cv2.INTER_AREA))
    b = rd(124).astype(np.float32); g = b.mean(2, keepdims=True)
    b = np.clip((g * .7 + b * .3 - 110) * .55 + 150, 0, 255) * np.float32([1, .97, .9]); b = b.astype(np.uint8)
    for n, (x0, y0, x1, y1) in dict(relief0=(727, 220, 838, 298), relief1=(312, 220, 421, 298), pil=(706, 72, 722, 202)).items():
        c = b[round(y0 * 1.28):round(y1 * 1.28), round(x0 * 1.28):round(x1 * 1.28)]
        save(n, cv2.resize(c, (c.shape[1] * 4, c.shape[0] * 4), interpolation=cv2.INTER_CUBIC))
    rng = np.random.default_rng(4); n = sum(cv2.resize(rng.normal(0, 1, (f, f)).astype(np.float32), (512, 512), interpolation=cv2.INTER_CUBIC) * s_ for f, s_ in ((5, 5), (17, 4), (60, 3), (200, 2)))
    save('marble', np.clip(np.float32([196, 188, 172]) + n[..., None], 0, 255).astype(np.uint8))


if __name__ == '__main__':
    for job in sys.argv[1:]:
        globals()[job]()

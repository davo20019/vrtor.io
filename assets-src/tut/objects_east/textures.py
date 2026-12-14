"""Drawn maps for objects_east (VRtor /tut). Nothing photographed or traced: every picture is drawn here from the
card descriptions, so it ships under the repo's licence.

  python3 textures.py        # parts/chest21.jpg (atlas), footstool30.png, jars.png, leaves.png, calcite.png

Painted chest 21 (card 21; Carter and Mace vol. 1 pp. 110-111; de Garis Davies's colour notes on card 21-01):
wood, gessoed all over and painted in tempera. Lid: two curved panels, the king in his chariot hunting desert game
on one and lions on the other, a line of hieroglyphs down the middle. Long sides: the king in his chariot routing
Nubians on one and Syrians on the other, his army in registers behind him. Ends: the king as a sphinx trampling
enemies. Ivory ground, deep blue-green legs and interior, orpiment yellow. Compositions follow that layout; the
figures, their number and their placing are drawn here and are not copies of the panels.
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

import paint as P
from paint import (BG, BLK, BLUE, DRED, DUN, GRN, IVORY, KING, LION, NUB, RED, SAND, SYR, WHT, YEL, Canvas)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'parts')
SS = 2                      # supersampling
from dims import PPC  # noqa: E402

from dims import (ARC, ATLAS_CM, BODY_TOP, FOOT, H, L, LID_V, LIP, R_ARC, REG, RISE, TH_ARC, W)  # noqa: E402,F401


def canvas(w, h):
    return Canvas(w, h, PPC * SS)


def place_random(rng, field, items, tries=400):
    """Scatter items (w, h) in field (x0, y0, x1, y1) without overlapping boxes; returns lower-left corners."""
    x0, y0, x1, y1 = field
    boxes, out = [], []
    for w, h in items:
        for _ in range(tries):
            x = rng.uniform(x0, x1 - w)
            y = rng.uniform(y0, y1 - h)
            if all(x + w < a or x > a + c or y + h < b or y > b + d for a, b, c, d in boxes):
                break
        boxes.append((x - 0.3, y - 0.3, w + 0.6, h + 0.6))
        out.append((x, y))
    return out


def king_group(C, x, y, s, flip, horses=((P.BAY, (RED, BLUE, YEL)), ((236, 226, 210), (BLUE, RED, GRN))), drawn=True, king_scale=1.12):
    """The king in his chariot behind two galloping horses; (x, y) = wheel ground point, facing right unless flip."""
    sgn = -1 if flip else 1
    C.push(x + sgn * 0.36 * s, y, s, flip)
    for i, (coat, bl) in enumerate(horses[::-1]):
        off = 0.06 * (len(horses) - 1 - i)
        C.push(0.62 + off, 0.02 + off * 0.5, 1.0)
        P.horse(C, coat, bl, far=(i == 0))
        C.pop()
    C.pop()
    C.push(x, y, s, flip)
    P.chariot(C)
    C.pop()
    C.push(x + sgn * 0.08 * s, y + 0.40 * s, s * king_scale, flip)
    P.king_archer(C, drawn=drawn)
    C.pop()


def registers(C, x0, x1, y0, y1, n, rng, flip, kind='fans'):
    """Rows of the king's following behind him: fan-bearers, runners, small chariots."""
    h = (y1 - y0) / n
    for r in range(n):
        yb = y0 + r * h
        C.d.line([(x0 * C.ppc, (C.h - yb) * C.ppc), (x1 * C.ppc, (C.h - yb) * C.ppc)], fill=BLK, width=max(1, int(0.05 * C.ppc)))
        s = h * 0.72
        if kind == 'chariots' and r == 1:
            sc = (x1 - x0) / 2.3
            king_group(C, x0 + (sc * 1.95 if flip else sc * 0.36), yb + 0.1, sc, flip, horses=((P.BAY, (RED, BLUE, YEL)),), drawn=False, king_scale=0.9)
        else:
            step = s * 0.55
            k = int((x1 - x0) / step)
            for i in range(k):
                xx = x0 + (i + 0.5) * step
                C.push(xx, yb + 0.05, s, flip)
                if (i + r) % 3 == 0:
                    P.fan_bearer(C)
                else:
                    P.man(C, KING, 'egyptian', 'run')
                    C.line([(0.26, 0.74), (0.34, 1.06)], DRED, width_units=0.02)
                    C.thick([(0.26, 0.58), (0.36, 0.74)], 0.08, [RED, YEL, BLUE][(i + r) % 3], BLK, 0.02)   # shield
                C.pop()


def frame_face(C, w, h, posts=2.6, top=1.6, bottom=1.6, border=1.5):
    """The carcass round each painted panel: blue-green posts and rails, a yellow line, then the block border."""
    C.rect_cm(0, 0, w, h, BG)
    C.rect_cm(posts, bottom, w - posts, h - top, IVORY)
    C.rect_cm(posts - 0.18, bottom - 0.18, w - posts + 0.18, h - top + 0.18, None, YEL, 0.18)
    P.block_border(C, posts, bottom, w - posts, h - top, border)
    return posts + border, bottom + border, w - posts - border, h - top - border


def battle_side(enemy, flip, seed):
    rng = np.random.default_rng(seed)
    C = canvas(L, 26.0)
    x0, y0, x1, y1 = frame_face(C, L, 26.0)
    fw = x1 - x0
    # the king's group at one end, charging into the enemy, his following behind him
    kx = x1 - fw * 0.36 if not flip else x0 + fw * 0.36
    reg = (x1 - fw * 0.16, x1) if not flip else (x0, x0 + fw * 0.16)
    registers(C, reg[0] + 0.3, reg[1] - 0.3, y0 + 0.3, y1 - 0.3, 3, rng, not flip, 'chariots')
    # the routed enemy: a tangle of falling men, horses and an overturned chariot
    ex0, ex1 = (x0 + 0.3, kx - fw * 0.30) if not flip else (kx + fw * 0.30, x1 - 0.3)
    skin = NUB if enemy == 'nubian' else SYR
    items = []
    for i in range(44):
        s = rng.uniform(3.6, 5.6)
        items.append((s * 0.45, s * 0.55))
    pos = place_random(rng, (ex0 + 0.8, y0 + 0.2, ex1 - 0.8, y1 - 2.6), items)
    for (w, h), (x, y) in zip(items, pos):
        s = h / 0.9
        pose = rng.choice(['fall', 'fall', 'run', 'kneel', 'stand'])
        s = s / 0.55 * 0.9
        C.push(x + w * 0.5, y + 0.1 * s, s, bool(rng.random() < 0.5), rot=float(rng.uniform(-50, 50)) if pose == 'fall' else 0)
        P.man(C, skin, enemy, pose, robe=[WHT, (232, 214, 170), (200, 214, 226)][int(rng.integers(3))])
        if rng.random() < 0.6:
            C.line([(-0.1, 0.5), (0.3, 0.7)], BLK, width_units=0.012)     # arrow
        C.pop()
    # an enemy chariot and horse going down under the king's horses
    hx = kx + (-1 if not flip else 1) * fw * 0.28
    C.push(hx, y0 + 0.4, 6.0, not flip, rot=-25 if not flip else 25)
    P.horse(C, P.DUN, (GRN, RED, YEL), legs='fall')
    C.pop()
    C.push(hx + (-1 if not flip else 1) * 4, y0 + 0.8, 4.0, flip, rot=70)
    P.wheel(C, (0, 0.3), 0.3, 0.4)
    C.pop()
    king_group(C, kx, y0 + 0.15, 10.6, not flip)
    return C


def hunt_panel(kind, flip, seed, h_cm):
    """One curved half of the lid, drawn flat: ground line at the eave (bottom), the ridge at the top."""
    rng = np.random.default_rng(seed)
    C = canvas(L, h_cm)
    C.rect_cm(0, 0, L, h_cm, IVORY)
    x0, y0, x1, y1 = 0.6, LIP + 0.2, L - 0.6, h_cm - 0.3
    C.rect_cm(0, 0, L, LIP, BG)
    P.block_border(C, x0, y0, x1, y1, 1.3)
    x0, y0, x1, y1 = x0 + 1.3, y0 + 1.3, x1 - 1.3, y1 - 1.3
    fw = x1 - x0
    kx = x1 - fw * 0.33 if not flip else x0 + fw * 0.33
    reg = (x1 - fw * 0.13, x1) if not flip else (x0, x0 + fw * 0.13)
    registers(C, reg[0] + 0.3, reg[1] - 0.3, y0 + 0.3, y1 - 0.3, 3, rng, not flip)
    ex0, ex1 = (x0 + 0.3, kx - fw * 0.30) if not flip else (kx + fw * 0.30, x1 - 0.3)
    for yy in np.linspace(y0 + 0.3, y1 - 2.0, 4):
        P.ground_plants(C, ex0, ex1, yy, rng, 5)
    if kind == 'game':
        kinds = ['gazelle', 'oryx', 'ostrich', 'hare', 'hyena', 'gazelle', 'hound', 'gazelle', 'oryx', 'ostrich', 'hare',
                 'gazelle', 'hound', 'hyena', 'gazelle', 'oryx', 'gazelle', 'hare', 'ostrich', 'gazelle', 'oryx', 'hound']
        sizes = {'gazelle': 4.2, 'oryx': 4.8, 'ostrich': 4.4, 'hare': 2.2, 'hyena': 3.8, 'hound': 3.8}
    else:
        kinds = ['lion', 'lion', 'hound', 'lion', 'hound', 'lion', 'lioness', 'hound', 'lioness', 'hound', 'lion']
        sizes = {'lion': 7.0, 'lioness': 6.0, 'hound': 4.2}
    items = [(sizes[k] * 1.1, sizes[k] * 0.95) for k in kinds]
    pos = place_random(rng, (ex0, y0 + 0.3, ex1, y1 - 0.2), items)
    for k, (w, h), (x, y) in zip(kinds, items, pos):
        s = sizes[k]
        dirn = (not flip) if rng.random() < 0.85 else flip      # fleeing away from the king
        if k == 'hound':
            dirn = not flip
        C.push(x + (w if dirn else 0), y, s, dirn, rot=float(rng.uniform(-12, 12)))
        if k in ('gazelle', 'oryx'):
            P.gazelle(C, [DUN, SAND, (190, 120, 70)][int(rng.integers(3))], 'lyre' if k == 'gazelle' else 'oryx',
                      'leap' if rng.random() < 0.7 else 'fall')
        elif k == 'ostrich':
            P.ostrich(C)
        elif k == 'hare':
            P.hare(C)
        elif k == 'hyena':
            P.hyena(C)
        elif k == 'hound':
            P.hound(C, [WHT, (210, 160, 90), (120, 80, 50)][int(rng.integers(3))])
        else:
            P.lion(C, LION if k == 'lion' else (220, 172, 90), 'fall' if rng.random() < 0.6 else 'leap', int(rng.integers(1, 4)))
        if k not in ('hound',) and rng.random() < 0.55:
            C.line([(0.4, 0.62), (0.28, 0.86)], BLK, width_units=0.012)
        C.pop()
    king_group(C, kx, y0 + 0.1, 9.6, not flip)
    return C


def end_panel(seed, pair):
    rng = np.random.default_rng(seed)
    C = canvas(W, 26.0)
    x0, y0, x1, y1 = frame_face(C, W, 26.0)
    fw = x1 - x0
    # two royal sphinxes facing each other over fallen enemies, the king's names between them
    for side, enemy in ((0, pair[0]), (1, pair[1])):
        flip = side == 1
        cx = x0 + fw * (0.27 if side == 0 else 0.73)
        skin = NUB if enemy == 'nubian' else SYR
        for k in range(3):
            C.push(cx + (-1 if not flip else 1) * (k * 3.2 - 3.6), y0 + 0.4, 4.6, flip, rot=float(rng.uniform(-80, -60)))
            P.man(C, skin, enemy, 'fall')
            C.pop()
        C.push(cx - (6.6 if not flip else -6.6), y0 + 2.2, 11.0, flip)
        P.sphinx(C)
        C.pop()
    P.cartouche(C, (x0 + fw * 0.5 - 1.6, y1 - 5.5), 2.6, 8.0, rng=rng)
    P.cartouche(C, (x0 + fw * 0.5 + 1.6, y1 - 5.5), 2.6, 8.0, rng=rng)
    C.push(x0 + fw * 0.5, y1 - 0.9, 1.0)
    P.rosette(C, (0, 0), 0.7, 8, RED, YEL)
    C.pop()
    return C


def gable(seed):
    """The lid's curved ends (not described on the card): a block border round the arch, two cartouches and uraei."""
    rng = np.random.default_rng(seed)
    C = canvas(W, LIP + RISE)
    C.rect_cm(0, 0, W, LIP + RISE, IVORY)
    C.rect_cm(0, 0, W, LIP, BG)
    # band along the arch
    pts_o, pts_i = [], []
    for i in range(41):
        t = -TH_ARC + 2 * TH_ARC * i / 40
        pts_o.append((W / 2 + R_ARC * math.sin(t), LIP + R_ARC * math.cos(t) - (R_ARC - RISE)))
        pts_i.append((W / 2 + (R_ARC - 1.2) * math.sin(t), LIP + (R_ARC - 1.2) * math.cos(t) - (R_ARC - RISE)))
    for i in range(40):
        q = [pts_o[i], pts_o[i + 1], pts_i[i + 1], pts_i[i]]
        C.d.polygon([(p[0] * C.ppc, (C.h - p[1]) * C.ppc) for p in q], fill=[BLUE, RED, GRN, YEL][i % 4], outline=WHT)
    C.d.line([(p[0] * C.ppc, (C.h - p[1]) * C.ppc) for p in pts_i], fill=BLK, width=int(0.07 * C.ppc))
    C.rect_cm(2.0, LIP, W - 2.0, LIP + 0.25, BLK)
    P.cartouche(C, (W / 2 - 1.5, LIP + 5.2), 2.4, 6.4, rng=rng)
    P.cartouche(C, (W / 2 + 1.5, LIP + 5.2), 2.4, 6.4, rng=rng)
    for s in (-1, 1):
        C.push(W / 2 + s * 4.6, LIP + 0.6, 4.0, s < 0)
        P._g_cobra(C, 0.0, 0.35, 1.4, YEL)
        C.ellipse((0.12, 1.0), 0.12, 0.12, RED, BLK, 0.03)
        C.pop()
        C.push(W / 2 + s * 10.5, LIP + 0.5, 1.0)
        P.rosette(C, (0, 2.5), 1.4, 8, BLUE, YEL)
        C.pop()
    return C


def inscription_band(seed, length, width):
    rng = np.random.default_rng(seed)
    C = canvas(length, width)
    C.rect_cm(0, 0, length, width, IVORY)
    C.rect_cm(0, 0, length, 0.35, BLK)
    C.rect_cm(0, width - 0.35, length, width, BLK)
    P.glyph_row(C, 1.0, length - 1.0, width / 2, width * 0.55, rng)
    return C


def age(im, seed, amount=7):
    """A little unevenness in the gesso and paint: low-frequency tone, fine grain."""
    rng = np.random.default_rng(seed)
    a = np.asarray(im, np.float32)
    h, w = a.shape[:2]
    lo = rng.normal(0, 1, (max(2, h // 64), max(2, w // 64)))
    lo = np.asarray(Image.fromarray(((lo - lo.min()) / (np.ptp(lo) + 1e-6) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 - 0.5
    fine = rng.normal(0, 1, (h, w))
    a = a * (1 + 0.05 * lo[..., None]) + fine[..., None] * amount * 0.35
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def chest_atlas():
    S = PPC * SS
    A = Image.new('RGB', (2048 * SS, 2048 * SS), BG)

    def put(name, im, rotate=False):
        x, y, w, h = REG[name]
        if rotate:
            im = im.rotate(180)
        A.paste(im.resize((int(round(w * S)), int(round(h * S)))), (int(round(x * S)), int(round(y * S))))

    # the lid strip: v from one eave (top of the region) to the other; the desert game panel on the first half,
    # drawn upside down so its ground sits at its own eave; the inscription band along the ridge
    band_w = 4.0
    half = (LID_V - band_w) / 2
    game = hunt_panel('game', False, 21, half)
    lions = hunt_panel('lions', True, 22, half)
    x, y, w, h = REG['lid']
    lid = Image.new('RGB', (int(round(w * S)), int(round(h * S))), IVORY)
    lid.paste(game.im.rotate(180), (0, 0))
    band = inscription_band(23, L, band_w)
    band_im = band.im.rotate(90, expand=True).resize((int(L * S), int(band_w * S))) if False else band.im
    lid.paste(band_im, (0, int(round(half * S))))
    lid.paste(lions.im, (0, int(round((half + band_w) * S))))
    put('lid', lid)
    put('side_a', battle_side('nubian', False, 31).im)
    put('side_b', battle_side('syrian', True, 32).im)
    put('end_a', end_panel(41, ('nubian', 'syrian')).im)
    put('end_b', end_panel(42, ('syrian', 'nubian')).im)
    put('gable_a', gable(51).im)
    put('gable_b', gable(52).im)
    A = A.resize((2048, 2048), Image.LANCZOS)
    A = age(A, 7)
    A.save(os.path.join(OUT, 'chest21.jpg'), quality=86, optimize=True, subsampling=0)
    if len(sys.argv) > 1:     # a review preview, written outside the repo: python3 textures.py <review dir>
        A.resize((1024, 1024), Image.LANCZOS).save(os.path.join(sys.argv[1], 'chest21_preview.png'))


def footstool():
    """Footstool 30 (card 30): top 52.3 x 29 with bound captives, sides 10.6 high with captives. The photo (018)
    shows light figures in low relief on a darker ground inside a light frame, the upper captive lying full length with
    his head to the east; the lower one is hidden there (taken as the same, reversed). Colours are a guess."""
    S = 16 * SS
    w, h = 52.3, 29.0
    C = Canvas(w, h + 11.2 * 2 + 1, S, ground=(120, 96, 70))
    ground = (150, 128, 96)
    rng = np.random.default_rng(30)
    # top panel occupies y in [0, 29] (y up from the edge on the floor): frame and two bound captives lying full length
    # one above the other, heads at opposite ends; Burton 018 shows the upper one, head to the east (canvas +x)
    C.rect_cm(0, 0, w, h, (214, 196, 160))
    for k in range(int(w / 1.0)):
        C.rect_cm(k * 1.0 + 0.2, 0.3, k * 1.0 + 0.7, 1.6, (176, 150, 110))
        C.rect_cm(k * 1.0 + 0.2, h - 1.6, k * 1.0 + 0.7, h - 0.3, (176, 150, 110))
    C.rect_cm(2.2, 2.2, w - 2.2, h - 2.2, ground, BLK, 0.08)
    for flip, oy, kind in ((False, 12.8, 'syrian'), (True, 0.0, 'nubian')):
        C.push(w / 2 + (1.3 if not flip else -1.3), oy, 44.0, flip)
        P.man(C, (226, 210, 176), kind, 'prone', robe=(236, 224, 196))
        C.pop()
    # sides (y from 29.5): two strips 52.3 x 10.6 and 29 x 10.6 with rows of kneeling captives
    for row, (ln, y0) in enumerate(((w, h + 0.5), (29.0, h + 11.7))):
        C.rect_cm(0, y0, ln, y0 + 10.6, (214, 196, 160))
        C.rect_cm(1.0, y0 + 1.0, ln - 1.0, y0 + 9.6, ground, BLK, 0.06)
        n = int((ln - 2) / 5.2)
        for i in range(n):
            C.push(1.0 + (i + 0.5) * (ln - 2) / n - 1.0, y0 + 1.4, 7.4, i % 2 == 1)
            P.man(C, (226, 210, 176), 'nubian' if i % 2 else 'syrian', 'kneel', robe=(236, 224, 196))
            C.pop()
    im = C.im.resize((int(C.im.size[0] / SS), int(C.im.size[1] / SS)), Image.LANCZOS)
    age(im, 30, 5).resize((640, 640), Image.LANCZOS).save(os.path.join(OUT, 'footstool30.jpg'), quality=88)


def jars():
    """Painted pottery jars 23 and 24 (card 23): red polished surface, bands left plain for blue and black patterns;
    a wide black line, a row of blue lozenges outlined in black, blue lid band with black outlines and a centre line.
    Map: u round the jar, v from the foot (0) to the rim (1); 256 x 512."""
    w, h = 256, 512
    a = np.zeros((h, w, 3), np.uint8)
    a[:] = (172, 70, 46)
    from PIL import ImageDraw
    im = Image.fromarray(a)
    d = ImageDraw.Draw(im)

    def band(v0, v1, col):
        d.rectangle([0, int((1 - v1) * h), w, int((1 - v0) * h)], fill=col)

    def lozenges(v0, v1, n, col):
        y0, y1 = (1 - v1) * h, (1 - v0) * h
        band(v0, v1, (200, 180, 150))
        for i in range(n):
            cx = (i + 0.5) * w / n
            d.polygon([(cx, y0 + 2), (cx + w / n / 2 - 2, (y0 + y1) / 2), (cx, y1 - 2), (cx - w / n / 2 + 2, (y0 + y1) / 2)],
                      fill=col, outline=BLK, width=2)
    band(0.86, 0.90, BLK)
    lozenges(0.74, 0.86, 8, (70, 120, 170))
    band(0.72, 0.74, BLK)
    band(0.52, 0.56, BLK)
    lozenges(0.40, 0.52, 10, (70, 120, 170))
    band(0.38, 0.40, BLK)
    band(0.90, 0.97, (70, 120, 170))
    band(0.925, 0.935, BLK)
    noise = np.random.default_rng(23).normal(0, 5, (h, w, 1))
    im = Image.fromarray(np.clip(np.asarray(im, np.float32) + noise, 0, 255).astype(np.uint8))
    im.save(os.path.join(OUT, 'jars.png'))


def leaves():
    """Dried persea and olive leaves and reed binding for the bouquets: a strip of colours, one per leaf (u)."""
    rng = np.random.default_rng(17)
    w, h = 64, 8
    a = np.zeros((h, w, 3), np.uint8)
    base = [(92, 84, 52), (110, 96, 58), (78, 70, 44), (126, 104, 62), (98, 78, 48), (70, 64, 40), (134, 118, 76)]
    for i in range(w):
        c = np.array(base[int(rng.integers(len(base)))], float) * rng.uniform(0.85, 1.12)
        a[:, i] = np.clip(c, 0, 255)
    Image.fromarray(a).save(os.path.join(OUT, 'leaves.png'))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    leaves()
    jars()
    footstool()
    chest_atlas()
    print('written to', OUT)

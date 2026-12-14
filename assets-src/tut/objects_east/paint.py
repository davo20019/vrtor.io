"""A small drawing kit for the painted chest (Carter 21) and the other drawn maps of objects_east.

Everything here is drawn from descriptions (Carter's card 21 and its notes, Carter and Mace vol. 1 pp. 110-111):
nothing is traced from a photograph. Figures are polygons in their own unit box, placed with a transform in
centimetres on the panel, and drawn in the Egyptian manner: flat colour, a thin dark outline, a ground line.

Units: a Canvas is in centimetres; `ppc` pixels per centimetre (drawn at 2x and reduced by the caller).
"""
import math

from PIL import Image, ImageDraw

# colours named in the card notes (de Garis Davies on card 21-01): ivory ground, deep blue-green legs and interior,
# orpiment yellow; the rest are the usual Egyptian palette (red ochre, Egyptian blue, green frit, carbon black,
# huntite white). Before Carter's paraffin wax darkened them, so they are kept clean and light.
IVORY = (234, 224, 197)
BG = (40, 92, 88)          # deep blue-green
YEL = (224, 172, 46)       # orpiment
RED = (172, 60, 38)
DRED = (120, 40, 28)
BLK = (30, 26, 22)
WHT = (246, 242, 230)
BLUE = (48, 92, 152)
LBLUE = (110, 160, 190)
GRN = (64, 122, 82)
KING = (166, 82, 48)       # the king's red-brown skin
NUB = (62, 42, 30)         # Nubians
SYR = (226, 186, 132)      # Syrians
BAY = (150, 72, 40)
DUN = (206, 150, 84)
SAND = (214, 182, 120)
LION = (212, 156, 64)


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


class Canvas:
    def __init__(self, w_cm, h_cm, ppc, ground=IVORY):
        self.w, self.h, self.ppc = w_cm, h_cm, ppc
        self.im = Image.new('RGB', (int(round(w_cm * ppc)), int(round(h_cm * ppc))), ground)
        self.d = ImageDraw.Draw(self.im)
        self.T = [(0.0, 0.0, 1.0, 1.0, 0.0)]   # stack of (ox, oy, sx, sy, rot) in cm, y up inside figures

    # ---- transforms: figure units -> cm (y up) -> px (y down)
    def push(self, ox, oy, s, flip=False, sy=None, rot=0.0):
        self.T.append((ox, oy, -s if flip else s, s if sy is None else sy, math.radians(rot)))

    def pop(self):
        self.T.pop()

    def px(self, p):
        x, y = p
        for ox, oy, sx, sy, r in reversed(self.T[1:]):
            x, y = x * sx, y * sy
            if r:
                x, y = x * math.cos(r) - y * math.sin(r), x * math.sin(r) + y * math.cos(r)
            x, y = ox + x, oy + y
        return (x * self.ppc, (self.h - y) * self.ppc)

    def scale(self):
        s = 1.0
        for _, _, sx, _, _ in self.T[1:]:
            s *= abs(sx)
        return s * self.ppc

    # ---- primitives (figure units)
    def poly(self, pts, fill, outline=BLK, w=0.06):
        P = [self.px(p) for p in pts]
        self.d.polygon(P, fill=fill)
        if outline is not None:
            self.d.line(P + [P[0]], fill=outline, width=max(1, int(round(w * self.ppc))), joint='curve')

    def line(self, pts, fill=BLK, w=0.06, width_units=None):
        wpx = width_units * self.scale() if width_units is not None else w * self.ppc
        self.d.line([self.px(p) for p in pts], fill=fill, width=max(1, int(round(wpx))), joint='curve')

    def thick(self, pts, width_units, fill, outline=BLK, w=0.05):
        """A limb: a polyline with a width in figure units, as a filled ribbon with an outline."""
        L, R = [], []
        n = len(pts)
        for i in range(n):
            a = pts[max(0, i - 1)]
            b = pts[min(n - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]
            ln = math.hypot(dx, dy) or 1
            wi = width_units[i] if isinstance(width_units, (list, tuple)) else width_units
            nx, ny = -dy / ln * wi / 2, dx / ln * wi / 2
            L.append((pts[i][0] + nx, pts[i][1] + ny))
            R.append((pts[i][0] - nx, pts[i][1] - ny))
        self.poly(L + R[::-1], fill, outline, w)

    def ellipse(self, c, rx, ry, fill, outline=BLK, w=0.06):
        k = 28
        self.poly([(c[0] + rx * math.cos(2 * math.pi * i / k), c[1] + ry * math.sin(2 * math.pi * i / k)) for i in range(k)],
                  fill, outline, w)

    def rect_cm(self, x0, y0, x1, y1, fill, outline=None, w=0.06):
        a, b = (x0 * self.ppc, (self.h - y1) * self.ppc), (x1 * self.ppc, (self.h - y0) * self.ppc)
        self.d.rectangle([a, b], fill=fill, outline=outline, width=max(1, int(round(w * self.ppc))) if outline else 0)


def curve(p0, p1, p2, n=8):
    """Quadratic Bezier points."""
    out = []
    for i in range(n + 1):
        t = i / n
        out.append(((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
                    (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]))
    return out


# ------------------------------------------------------------------------------------------ borders
def block_border(C, x0, y0, x1, y1, width, seg=1.2, colours=(BLUE, RED, GRN, YEL, RED), inner_line=True):
    """The Egyptian 'block border': coloured oblongs separated by white bars, between black lines."""
    def band(ax, ay, bx, by, horizontal):
        L = (bx - ax) if horizontal else (by - ay)
        n = max(1, int(L / seg))
        step = L / n
        for i in range(n):
            col = colours[i % len(colours)]
            if horizontal:
                C.rect_cm(ax + i * step, ay, ax + (i + 1) * step, by, WHT)
                C.rect_cm(ax + i * step + step * 0.12, ay + width * 0.18, ax + (i + 1) * step - step * 0.12, by - width * 0.18, col)
            else:
                C.rect_cm(ax, ay + i * step, bx, ay + (i + 1) * step, WHT)
                C.rect_cm(ax + width * 0.18, ay + i * step + step * 0.12, bx - width * 0.18, ay + (i + 1) * step - step * 0.12, col)
    band(x0, y0, x1, y0 + width, True)
    band(x0, y1 - width, x1, y1, True)
    band(x0, y0 + width, x0 + width, y1 - width, False)
    band(x1 - width, y0 + width, x1, y1 - width, False)
    lw = 0.07
    for (a, b, c, d) in [(x0, y0, x1, y1), (x0 + width, y0 + width, x1 - width, y1 - width)] if inner_line else [(x0, y0, x1, y1)]:
        C.rect_cm(a, b, c, d, None, BLK, lw)


def lozenge_band(C, x0, y0, x1, y1, cols=(BLUE, RED, YEL, GRN)):
    """A band of lozenges (a net pattern), used on the frames between panels."""
    h = y1 - y0
    n = max(1, int((x1 - x0) / h))
    st = (x1 - x0) / n
    C.rect_cm(x0, y0, x1, y1, WHT)
    for i in range(n):
        cx = x0 + (i + 0.5) * st
        P = [(cx, y0 + 0.08 * h), (cx + st * 0.46, y0 + h / 2), (cx, y1 - 0.08 * h), (cx - st * 0.46, y0 + h / 2)]
        C.d.polygon([(p[0] * C.ppc, (C.h - p[1]) * C.ppc) for p in P], fill=cols[i % len(cols)], outline=BLK)
    C.rect_cm(x0, y0, x1, y1, None, BLK, 0.06)


def rosette(C, c, r, petals=8, col=BLUE, centre=YEL):
    for k in range(petals):
        a = 2 * math.pi * k / petals
        p = (c[0] + math.cos(a) * r * 0.55, c[1] + math.sin(a) * r * 0.55)
        C.ellipse(p, r * 0.36, r * 0.36, col, BLK, 0.03)
    C.ellipse(c, r * 0.3, r * 0.3, centre, BLK, 0.03)


def ground_plants(C, x0, x1, y, rng, n=10, col=GRN):
    """Desert scrub: little tufts on short ground lines, scattered in the hunting field."""
    for _ in range(n):
        x = rng.uniform(x0, x1)
        yy = y + rng.uniform(-0.2, 0.2)
        for k in range(5):
            a = math.radians(60 + 15 * k)
            C.line([(x, yy), (x + math.cos(a) * 0.7, yy + math.sin(a) * 0.9)], col, 0.08)


# ------------------------------------------------------------------------------------------ figures
# Each figure faces right, stands on y = 0, and is drawn in its own units; callers push a transform.

def horse(C, coat=BAY, blanket=(RED, BLUE, YEL), plume=(RED, BLUE, WHT), legs='gallop', far=False):
    """A chariot horse in the 'flying gallop': forelegs stretched forward, hind legs back, plumed, caparisoned."""
    o = BLK
    lc = mix(coat, BLK, 0.25) if far else coat
    # legs behind the body first (far pair)
    if legs == 'gallop':
        C.thick([(0.74, 0.48), (0.92, 0.40), (1.10, 0.33), (1.20, 0.30)], [0.07, 0.05, 0.04, 0.035], mix(lc, BLK, 0.2))
        C.thick([(0.14, 0.50), (-0.02, 0.38), (-0.16, 0.30), (-0.27, 0.27)], [0.09, 0.05, 0.04, 0.035], mix(lc, BLK, 0.2))
    else:  # collapsing/rearing
        C.thick([(0.74, 0.48), (0.86, 0.30), (0.82, 0.10)], [0.07, 0.05, 0.04], mix(lc, BLK, 0.2))
        C.thick([(0.14, 0.50), (0.10, 0.25), (0.02, 0.05)], [0.09, 0.05, 0.04], mix(lc, BLK, 0.2))
    body = [(0.82, 0.50), (0.88, 0.60), (0.97, 0.80), (1.04, 0.79), (1.15, 0.72), (1.20, 0.76), (1.17, 0.84),
            (1.08, 0.96), (1.06, 1.05), (1.01, 0.99), (0.97, 0.99), (0.86, 0.93), (0.76, 0.82), (0.64, 0.74),
            (0.40, 0.71), (0.18, 0.74), (0.07, 0.71), (0.03, 0.62), (0.07, 0.49), (0.38, 0.44), (0.68, 0.45)]
    C.poly(body, lc, o)
    # mane
    C.thick([(0.98, 0.98), (0.88, 0.91), (0.78, 0.81), (0.68, 0.74)], 0.035, BLK, None)
    # near legs
    if legs == 'gallop':
        C.thick([(0.80, 0.50), (0.97, 0.44), (1.12, 0.36), (1.24, 0.33)], [0.08, 0.05, 0.04, 0.035], lc)
        C.thick([(0.12, 0.54), (-0.04, 0.42), (-0.18, 0.34), (-0.30, 0.31)], [0.11, 0.06, 0.04, 0.035], lc)
    else:
        C.thick([(0.80, 0.50), (0.92, 0.28), (0.94, 0.06)], [0.08, 0.05, 0.04], lc)
        C.thick([(0.12, 0.54), (0.04, 0.28), (-0.06, 0.06)], [0.11, 0.06, 0.04], lc)
    # tail
    C.thick([(0.06, 0.69), (-0.06, 0.66), (-0.14, 0.56), (-0.16, 0.44)], [0.05, 0.06, 0.05, 0.03], BLK, None)
    # eye, nostril, bridle
    C.ellipse((1.08, 0.88), 0.018, 0.014, WHT, BLK, 0.02)
    C.line([(1.17, 0.78), (1.05, 0.83), (1.00, 0.97)], RED, width_units=0.025)
    C.line([(1.03, 0.80), (0.98, 0.95)], RED, width_units=0.02)
    # blanket: a patterned cloth over the back
    bl = [(0.30, 0.715), (0.66, 0.745), (0.70, 0.54), (0.34, 0.50)]
    C.poly(bl, blanket[0], o, 0.04)
    for k in range(5):
        t0 = k / 5
        a = (0.30 + 0.36 * t0, 0.715 + 0.03 * t0)
        b = (0.34 + 0.36 * t0, 0.50 + 0.04 * t0)
        C.line([a, b], blanket[1], width_units=0.02)
    C.line([(0.34, 0.50), (0.70, 0.54)], blanket[2], width_units=0.035)
    # breast strap and girth
    C.line([(0.84, 0.66), (0.80, 0.52), (0.62, 0.48)], YEL, width_units=0.03)
    C.line([(0.62, 0.74), (0.66, 0.46)], YEL, width_units=0.03)
    # plume
    cols = plume
    for k, dx in enumerate((-0.04, 0.0, 0.04)):
        C.thick([(1.00, 1.03), (0.99 + dx, 1.16), (0.97 + dx * 2, 1.27)], [0.03, 0.05, 0.04], cols[k % len(cols)], BLK, 0.03)
    C.ellipse((1.00, 1.03), 0.03, 0.025, YEL, BLK, 0.03)


def wheel(C, c, r, rot=0.0, col=YEL):
    C.ellipse(c, r, r, col, BLK, 0.06)
    C.ellipse(c, r * 0.84, r * 0.84, IVORY, BLK, 0.05)
    for k in range(6):
        a = rot + k * math.pi / 3
        C.line([c, (c[0] + math.cos(a) * r * 0.84, c[1] + math.sin(a) * r * 0.84)], col, width_units=r * 0.09)
    C.ellipse(c, r * 0.16, r * 0.16, RED, BLK, 0.04)


def chariot(C, body=YEL, rail=RED):
    """Chariot car (facing right), axle at the back, pole forward to the horses' yoke at x 1.1."""
    C.line([(0.30, 0.42), (0.70, 0.55), (1.05, 0.78)], DRED, width_units=0.035)       # pole
    car = [(-0.18, 0.40), (0.36, 0.40), (0.40, 0.56), (0.34, 0.70), (0.16, 0.76), (-0.10, 0.74)]
    C.poly(car, body, BLK)
    C.line([(-0.10, 0.74), (0.16, 0.76), (0.34, 0.70)], rail, width_units=0.035)
    C.poly([(0.02, 0.46), (0.28, 0.46), (0.30, 0.64), (0.06, 0.68)], RED, BLK, 0.03)  # side panel
    rosette(C, (0.16, 0.57), 0.06, 8, BLUE, YEL)
    # quiver and bow-case slung on the side
    C.thick([(0.24, 0.44), (0.42, 0.86)], 0.06, BLUE, BLK, 0.03)
    C.thick([(0.10, 0.50), (0.30, 0.95)], 0.045, RED, BLK, 0.03)
    wheel(C, (0.0, 0.32), 0.32)


def king_archer(C, crown=BLUE, corselet=(RED, BLUE, YEL), drawn=True):
    """The king standing in his chariot (feet at y 0), drawing a bow to the right, reins tied round his waist."""
    k = KING
    # streamers flying behind
    for i, col in enumerate((RED, YEL, BLUE)):
        C.thick([(-0.02, 0.62), (-0.18, 0.66 + 0.03 * i), (-0.34, 0.62 + 0.04 * i)], 0.025, col, BLK, 0.02)
    # legs: braced, the front one forward
    C.thick([(0.02, 0.42), (-0.04, 0.22), (-0.06, 0.02)], [0.075, 0.06, 0.05], k)
    C.thick([(0.10, 0.42), (0.16, 0.22), (0.22, 0.02)], [0.075, 0.06, 0.05], k)
    C.poly([(-0.10, 0.0), (0.0, 0.0), (0.0, 0.03), (-0.08, 0.03)], k)
    C.poly([(0.18, 0.0), (0.30, 0.0), (0.28, 0.03), (0.18, 0.03)], k)
    # kilt with the projecting apron
    C.poly([(-0.06, 0.62), (0.14, 0.62), (0.20, 0.36), (0.10, 0.33), (-0.08, 0.38)], WHT)
    C.poly([(0.06, 0.60), (0.14, 0.60), (0.22, 0.34), (0.12, 0.33)], YEL, BLK, 0.03)
    for i in range(4):
        C.line([(0.13 + 0.02 * i, 0.58), (0.15 + 0.02 * i, 0.35)], RED, width_units=0.008)
    # torso in the feathered corselet
    C.poly([(-0.06, 0.62), (0.14, 0.62), (0.16, 0.80), (0.12, 0.90), (-0.03, 0.90), (-0.08, 0.80)], k)
    C.poly([(-0.06, 0.62), (0.14, 0.62), (0.155, 0.78), (-0.07, 0.78)], corselet[0], BLK, 0.03)
    for i in range(5):
        y = 0.64 + 0.028 * i
        C.line([(-0.06, y), (0.14, y)], corselet[1 + i % 2], width_units=0.012)
    C.line([(-0.06, 0.63), (0.14, 0.63)], YEL, width_units=0.03)   # belt with the reins
    C.line([(0.14, 0.63), (0.40, 0.70), (0.80, 0.86)], BLK, width_units=0.012)
    # collar
    C.poly([(-0.03, 0.90), (0.12, 0.90), (0.15, 0.84), (0.02, 0.80), (-0.05, 0.84)], BLUE, BLK, 0.03)
    C.line([(-0.03, 0.86), (0.13, 0.86)], YEL, width_units=0.012)
    # head
    C.poly([(0.02, 0.88), (0.10, 0.88), (0.105, 0.92), (0.135, 0.935), (0.145, 0.95), (0.14, 0.96), (0.152, 0.968),
            (0.168, 0.985), (0.155, 0.995), (0.152, 1.02), (0.14, 1.035), (0.02, 1.035)], k)
    C.ellipse((0.122, 1.002), 0.013, 0.006, WHT, BLK, 0.015)
    C.ellipse((0.125, 1.002), 0.004, 0.004, BLK, None)
    C.line([(0.11, 1.002), (0.145, 1.004)], BLK, width_units=0.004)
    C.ellipse((0.06, 0.985), 0.016, 0.022, mix(k, BLK, 0.15), BLK, 0.015)
    # blue crown (khepresh) studded with discs, with the uraeus
    C.poly([(0.0, 1.0), (0.14, 1.02), (0.15, 1.08), (0.10, 1.18), (0.02, 1.20), (-0.05, 1.12), (-0.04, 1.02)], crown)
    for i in range(10):
        C.ellipse((-0.02 + 0.03 * (i % 5), 1.05 + 0.04 * (i // 5)), 0.008, 0.008, YEL, None)
    C.thick([(0.13, 1.03), (0.16, 1.07), (0.15, 1.11)], 0.018, YEL, BLK, 0.015)
    # arms and bow
    if drawn:
        C.thick([(0.12, 0.86), (0.30, 0.93), (0.46, 0.98)], [0.05, 0.045, 0.04], k)       # bow arm
        C.thick([(0.02, 0.86), (0.10, 0.92), (0.16, 0.98)], [0.05, 0.045, 0.04], k)       # drawing arm
        bow = curve((0.42, 1.30), (0.62, 0.98), (0.42, 0.66), 12)
        C.line(bow, DRED, width_units=0.03)
        C.line([(0.42, 1.30), (0.17, 0.98), (0.42, 0.66)], BLK, width_units=0.008)
        C.line([(0.17, 0.98), (0.72, 0.98)], BLK, width_units=0.012)                     # arrow
        C.poly([(0.72, 0.995), (0.76, 0.98), (0.72, 0.965)], BLK, None)
    else:  # brandishing: reins in one hand, a falchion raised
        C.thick([(0.12, 0.86), (0.30, 0.82), (0.44, 0.80)], [0.05, 0.045, 0.04], k)
        C.thick([(0.02, 0.86), (-0.02, 1.00), (0.02, 1.12)], [0.05, 0.045, 0.04], k)
        C.thick([(0.02, 1.12), (0.12, 1.26), (0.24, 1.28)], [0.03, 0.04, 0.02], BLUE, BLK, 0.02)


def man(C, skin, kind='syrian', pose='fall', rng=None, robe=WHT):
    """An enemy (or attendant) in one of a few poses; y 0 is the feet in 'stand'/'run'. Height 1."""
    s = skin
    hair = BLK
    if pose == 'run':
        C.thick([(0.0, 0.5), (-0.14, 0.26), (-0.26, 0.02)], 0.06, s)
        C.thick([(0.0, 0.5), (0.14, 0.26), (0.20, 0.02)], 0.06, s)
        torso = [(0.0, 0.5), (0.0, 0.84)]
        arms = [[(0.02, 0.80), (0.16, 0.70), (0.26, 0.74)], [(0.0, 0.80), (-0.12, 0.70), (-0.20, 0.62)]]
        head = (0.03, 0.92)
    elif pose == 'stand':
        C.thick([(0.0, 0.5), (-0.03, 0.02)], 0.06, s)
        C.thick([(0.02, 0.5), (0.10, 0.02)], 0.06, s)
        torso = [(0.0, 0.5), (0.0, 0.84)]
        arms = [[(0.02, 0.80), (0.10, 0.66), (0.18, 0.62)], [(0.0, 0.80), (0.04, 0.64), (0.0, 0.50)]]
        head = (0.03, 0.92)
    elif pose == 'kneel':   # bound captive, arms behind
        C.thick([(0.0, 0.32), (0.20, 0.30), (0.18, 0.02)], 0.07, s)
        C.thick([(0.0, 0.32), (-0.14, 0.04), (0.12, 0.02)], 0.07, s)
        torso = [(0.0, 0.32), (0.04, 0.66)]
        arms = [[(0.02, 0.62), (-0.12, 0.52), (-0.10, 0.40)], [(0.02, 0.62), (-0.10, 0.48), (-0.06, 0.38)]]
        head = (0.08, 0.74)
    elif pose == 'prone':   # bound captive lying on his belly, arms tied behind, head raised (footstool tops)
        C.thick([(0.0, 0.10), (-0.30, 0.08), (-0.56, 0.06)], [0.08, 0.06, 0.05], s)
        C.thick([(0.0, 0.12), (-0.28, 0.14), (-0.50, 0.24)], [0.08, 0.06, 0.05], s)
        torso = [(0.0, 0.11), (0.34, 0.14)]
        arms = [[(0.28, 0.20), (0.12, 0.30), (0.02, 0.24)], [(0.26, 0.18), (0.14, 0.26), (0.04, 0.20)]]
        head = (0.44, 0.22)
    else:  # 'fall': tumbling backwards, limbs flung
        C.thick([(0.0, 0.50), (0.22, 0.36), (0.40, 0.42)], 0.06, s)
        C.thick([(0.0, 0.50), (0.18, 0.62), (0.34, 0.80)], 0.06, s)
        torso = [(0.0, 0.50), (-0.22, 0.34)]
        arms = [[(-0.18, 0.37), (-0.30, 0.52), (-0.34, 0.66)], [(-0.18, 0.37), (-0.24, 0.20), (-0.36, 0.14)]]
        head = (-0.30, 0.28)
    # garment
    if kind == 'syrian':
        a, b = torso
        dx, dy = b[0] - a[0], b[1] - a[1]
        C.thick([(a[0] - dx * 0.25, a[1] - dy * 0.25), (a[0] + dx * 0.5, a[1] + dy * 0.5), b], [0.16, 0.13, 0.11], robe, BLK, 0.04)
        C.thick([(a[0] - dx * 0.25, a[1] - dy * 0.25), (a[0] - dx * 0.18, a[1] - dy * 0.18)], 0.16, RED, None)
    elif kind == 'nubian':
        a, b = torso
        dx, dy = b[0] - a[0], b[1] - a[1]
        C.thick([a, b], 0.11, s)
        C.thick([(a[0] - dx * 0.2, a[1] - dy * 0.2), (a[0] + dx * 0.12, a[1] + dy * 0.12)], 0.16, WHT, BLK, 0.03)
        C.thick([(a[0] + dx * 0.02, a[1] + dy * 0.02), (a[0] + dx * 0.1, a[1] + dy * 0.1)], 0.13, RED, None)
    else:  # Egyptian attendant: white kilt
        a, b = torso
        dx, dy = b[0] - a[0], b[1] - a[1]
        C.thick([a, b], 0.11, s)
        C.thick([(a[0] - dx * 0.25, a[1] - dy * 0.25), (a[0] + dx * 0.05, a[1] + dy * 0.05)], 0.18, WHT, BLK, 0.03)
    for arm in arms:
        C.thick(arm, 0.045, s)
    hx, hy = head
    C.ellipse((hx, hy), 0.075, 0.085, s)
    C.ellipse((hx + 0.03, hy + 0.01), 0.01, 0.007, WHT, BLK, 0.01)
    if kind == 'syrian':
        C.poly([(hx - 0.08, hy + 0.02), (hx + 0.02, hy + 0.09), (hx + 0.06, hy + 0.07), (hx - 0.02, hy + 0.0),
                (hx - 0.07, hy - 0.12), (hx - 0.11, hy - 0.06)], hair, None)
        C.poly([(hx + 0.02, hy - 0.05), (hx + 0.07, hy - 0.04), (hx + 0.03, hy - 0.15)], hair, None)   # pointed beard
        C.line([(hx - 0.07, hy + 0.05), (hx + 0.05, hy + 0.08)], RED, width_units=0.015)             # fillet
    elif kind == 'nubian':
        C.poly([(hx - 0.08, hy + 0.0), (hx - 0.03, hy + 0.09), (hx + 0.05, hy + 0.08), (hx - 0.02, hy + 0.02)], hair, None)
        C.thick([(hx - 0.05, hy + 0.07), (hx - 0.10, hy + 0.20)], 0.025, RED, BLK, 0.01)              # feather
        C.ellipse((hx - 0.01, hy - 0.04), 0.02, 0.02, YEL, BLK, 0.01)                                 # earring
    else:
        C.poly([(hx - 0.08, hy + 0.0), (hx - 0.02, hy + 0.09), (hx + 0.06, hy + 0.07), (hx - 0.03, hy - 0.06)], hair, None)


def fan_bearer(C, skin=KING):
    man(C, skin, 'egyptian', 'run')
    C.line([(0.22, 0.72), (0.40, 1.15)], DRED, width_units=0.02)
    C.poly([(0.40, 1.15), (0.30, 1.30), (0.42, 1.36), (0.52, 1.26)], WHT, BLK, 0.02)
    C.line([(0.33, 1.29), (0.45, 1.22)], BLUE, width_units=0.01)


def gazelle(C, coat=DUN, horns='lyre', pose='leap'):
    if pose == 'leap':
        C.thick([(0.70, 0.40), (0.86, 0.30), (1.00, 0.26)], 0.04, mix(coat, BLK, 0.2))
        C.thick([(0.16, 0.42), (0.02, 0.30), (-0.14, 0.26)], 0.05, mix(coat, BLK, 0.2))
    else:  # falling
        C.thick([(0.70, 0.40), (0.76, 0.22), (0.86, 0.06)], 0.04, mix(coat, BLK, 0.2))
        C.thick([(0.16, 0.42), (0.20, 0.20), (0.12, 0.04)], 0.05, mix(coat, BLK, 0.2))
    body = [(0.76, 0.46), (0.86, 0.66), (0.92, 0.70), (1.02, 0.66), (1.06, 0.62), (0.98, 0.60), (0.90, 0.56),
            (0.78, 0.56), (0.70, 0.60), (0.20, 0.60), (0.12, 0.58), (0.10, 0.48), (0.30, 0.42), (0.66, 0.42)]
    C.poly(body, coat)
    C.poly([(0.30, 0.44), (0.66, 0.44), (0.70, 0.48), (0.28, 0.49)], WHT, None)                     # pale belly
    if pose == 'leap':
        C.thick([(0.74, 0.44), (0.92, 0.34), (1.06, 0.30)], 0.04, coat)
        C.thick([(0.14, 0.46), (-0.02, 0.36), (-0.18, 0.32)], 0.05, coat)
    else:
        C.thick([(0.74, 0.44), (0.84, 0.24), (0.94, 0.10)], 0.04, coat)
        C.thick([(0.14, 0.46), (0.10, 0.24), (0.00, 0.08)], 0.05, coat)
    C.thick([(0.12, 0.58), (0.06, 0.62)], 0.03, BLK, None)
    C.ellipse((0.97, 0.66), 0.012, 0.01, BLK, None)
    if horns == 'lyre':
        C.line(curve((0.92, 0.70), (0.86, 0.86), (0.80, 0.92), 6), BLK, width_units=0.02)
    else:  # oryx: long straight horns sweeping back
        C.line([(0.93, 0.70), (0.66, 0.98)], BLK, width_units=0.018)
        C.poly([(0.88, 0.64), (0.98, 0.66), (0.96, 0.62)], BLK, None)


def ostrich(C, col=BLK):
    C.thick([(0.42, 0.40), (0.52, 0.20), (0.62, 0.02)], 0.035, mix(KING, WHT, 0.3))
    C.thick([(0.38, 0.40), (0.30, 0.18), (0.20, 0.04)], 0.035, mix(KING, WHT, 0.3))
    C.poly([(0.10, 0.62), (0.24, 0.74), (0.52, 0.72), (0.64, 0.58), (0.52, 0.40), (0.24, 0.40), (0.06, 0.48)], col)
    C.poly([(0.02, 0.62), (0.10, 0.74), (0.20, 0.70), (0.12, 0.56)], WHT, BLK, 0.03)                 # plumes
    C.thick([(0.58, 0.64), (0.66, 0.86), (0.70, 1.02), (0.78, 1.04)], [0.06, 0.035, 0.03, 0.02], mix(KING, WHT, 0.35))
    C.ellipse((0.71, 1.04), 0.006, 0.006, BLK, None)


def hare(C, col=SAND):
    C.poly([(0.0, 0.10), (0.10, 0.24), (0.34, 0.26), (0.42, 0.30), (0.50, 0.28), (0.48, 0.20), (0.36, 0.12), (0.10, 0.04)], col)
    C.thick([(0.42, 0.30), (0.40, 0.52)], 0.04, col)
    C.thick([(0.44, 0.30), (0.46, 0.50)], 0.04, col)
    C.ellipse((0.45, 0.25), 0.01, 0.01, BLK, None)


def hyena(C, col=SAND):
    C.thick([(0.70, 0.36), (0.80, 0.18), (0.86, 0.02)], 0.05, mix(col, BLK, 0.2))
    C.thick([(0.16, 0.30), (0.08, 0.14), (0.02, 0.02)], 0.05, mix(col, BLK, 0.2))
    C.poly([(0.06, 0.40), (0.30, 0.44), (0.66, 0.56), (0.80, 0.56), (0.94, 0.52), (0.98, 0.46), (0.86, 0.44),
            (0.74, 0.36), (0.40, 0.30), (0.10, 0.30)], col)
    for i in range(6):
        C.ellipse((0.20 + 0.09 * i, 0.38 + 0.03 * i), 0.018, 0.018, BLK, None)
    C.thick([(0.74, 0.40), (0.78, 0.20), (0.82, 0.02)], 0.05, col)
    C.thick([(0.18, 0.34), (0.14, 0.16), (0.10, 0.02)], 0.05, col)
    C.poly([(0.80, 0.56), (0.84, 0.64), (0.86, 0.56)], col)


def lion(C, col=LION, pose='fall', arrows=2):
    if pose == 'fall':  # rearing back, pierced, collapsing
        legs = [((0.70, 0.40), (0.86, 0.26), (0.98, 0.30)), ((0.20, 0.36), (0.12, 0.16), (0.24, 0.04)),
                ((0.68, 0.42), (0.78, 0.18), (0.70, 0.04)), ((0.24, 0.38), (0.30, 0.18), (0.40, 0.04))]
    else:  # striding / leaping
        legs = [((0.70, 0.40), (0.90, 0.32), (1.06, 0.28)), ((0.20, 0.40), (0.04, 0.30), (-0.10, 0.26)),
                ((0.72, 0.42), (0.92, 0.36), (1.08, 0.34)), ((0.22, 0.42), (0.06, 0.34), (-0.08, 0.30))]
    for i, l in enumerate(legs):
        C.thick(list(l), [0.10, 0.07, 0.06], mix(col, BLK, 0.15) if i < 2 else col)
    C.poly([(0.10, 0.50), (0.20, 0.62), (0.60, 0.64), (0.80, 0.72), (0.86, 0.56), (0.74, 0.40), (0.30, 0.34), (0.12, 0.38)], col)
    C.poly([(0.66, 0.64), (0.78, 0.86), (0.94, 0.86), (1.02, 0.72), (0.96, 0.56), (0.80, 0.48)], mix(col, DRED, 0.45))  # mane
    C.poly([(0.90, 0.80), (1.06, 0.80), (1.10, 0.70), (1.04, 0.64), (0.94, 0.66)], col)                                 # face
    C.poly([(1.04, 0.66), (1.12, 0.62), (1.10, 0.70)], RED, BLK, 0.02)                                                  # open jaw
    C.ellipse((1.00, 0.76), 0.012, 0.01, BLK, None)
    C.thick([(0.10, 0.52), (-0.04, 0.64), (-0.10, 0.80)], 0.03, col)
    C.ellipse((-0.10, 0.82), 0.025, 0.03, DRED, None)
    for k in range(arrows):
        x = 0.40 + 0.18 * k
        C.line([(x, 0.62), (x - 0.12, 0.84)], BLK, width_units=0.01)
        C.poly([(x - 0.12, 0.84), (x - 0.16, 0.86), (x - 0.12, 0.80)], RED, None)


def hound(C, col=WHT):
    C.thick([(0.68, 0.34), (0.86, 0.26), (1.00, 0.22)], 0.035, mix(col, BLK, 0.2))
    C.thick([(0.16, 0.34), (0.02, 0.24), (-0.12, 0.22)], 0.04, mix(col, BLK, 0.2))
    C.poly([(0.08, 0.42), (0.40, 0.40), (0.70, 0.44), (0.84, 0.54), (0.98, 0.52), (1.04, 0.48), (0.86, 0.42), (0.72, 0.32),
            (0.40, 0.28), (0.12, 0.32)], col)
    C.poly([(0.84, 0.54), (0.84, 0.62), (0.90, 0.54)], col)
    C.thick([(0.70, 0.36), (0.88, 0.30), (1.02, 0.28)], 0.035, col)
    C.thick([(0.14, 0.36), (0.00, 0.28), (-0.14, 0.26)], 0.04, col)
    C.line(curve((0.08, 0.42), (-0.06, 0.52), (-0.02, 0.62), 6), BLK, width_units=0.02)
    C.line([(0.80, 0.48), (0.86, 0.44)], RED, width_units=0.03)  # collar


def sphinx(C, nemes=(YEL, BLUE), body=YEL, trample=None):
    """The king as a striding sphinx (lion body, his head in the nemes), trampling a fallen enemy; facing right."""
    C.thick([(0.74, 0.44), (0.88, 0.24), (0.96, 0.02)], [0.09, 0.07, 0.06], mix(body, BLK, 0.15))
    C.thick([(0.20, 0.44), (0.08, 0.24), (0.04, 0.02)], [0.11, 0.07, 0.06], mix(body, BLK, 0.15))
    C.poly([(0.06, 0.56), (0.14, 0.66), (0.58, 0.64), (0.74, 0.70), (0.84, 0.58), (0.78, 0.42), (0.30, 0.40), (0.10, 0.44)], body)
    C.thick([(0.78, 0.46), (0.94, 0.26), (1.06, 0.04)], [0.09, 0.07, 0.06], body)
    C.thick([(0.16, 0.46), (0.22, 0.24), (0.18, 0.02)], [0.11, 0.07, 0.06], body)
    C.thick([(0.06, 0.56), (-0.08, 0.70), (-0.06, 0.90), (0.02, 0.96)], 0.03, body)
    # nemes, striped, with lappet on the chest
    C.poly([(0.64, 0.66), (0.70, 0.94), (0.84, 1.00), (0.94, 0.92), (0.94, 0.80), (0.90, 0.62), (0.78, 0.56)], nemes[0])
    for i in range(6):
        C.line([(0.70 + 0.02 * i, 0.68 + 0.04 * i), (0.86, 0.66 + 0.05 * i)], nemes[1], width_units=0.012)
    C.poly([(0.86, 0.82), (0.98, 0.84), (1.00, 0.76), (0.96, 0.70), (0.88, 0.70)], KING)
    C.ellipse((0.95, 0.80), 0.012, 0.007, WHT, BLK, 0.015)
    C.thick([(0.94, 0.70), (0.96, 0.62)], 0.02, BLUE, BLK, 0.01)          # beard
    C.thick([(0.92, 0.94), (0.98, 0.98), (0.98, 1.02)], 0.016, YEL, BLK, 0.012)   # uraeus
    # wings folded on the back (as on the royal sphinx of the chest's ends)
    C.poly([(0.30, 0.64), (0.54, 0.66), (0.62, 0.88), (0.44, 0.80)], BLUE, BLK, 0.03)
    for i in range(4):
        C.line([(0.34 + 0.06 * i, 0.65), (0.46 + 0.04 * i, 0.80)], RED, width_units=0.01)


def cartouche(C, c, w, h, col=YEL, glyphs=None, rng=None):
    C.ellipse(c, w / 2, h / 2, WHT, BLK, 0.05)
    C.poly([(c[0] - w * 0.3, c[1] - h / 2 - 0.02), (c[0] + w * 0.3, c[1] - h / 2 - 0.02), (c[0] + w * 0.3, c[1] - h / 2 - 0.08),
            (c[0] - w * 0.3, c[1] - h / 2 - 0.08)], col)
    if rng is not None:
        glyph_column(C, c[0], c[1] - h * 0.38, c[1] + h * 0.38, w * 0.55, rng)


# ---- hieroglyph-like signs, simplified; drawn from the common sign list, arranged freely (no text is claimed)
def _g_bird(C, x, y, s, col):
    C.poly([(x - 0.4 * s, y), (x + 0.1 * s, y + 0.1 * s), (x + 0.3 * s, y + 0.45 * s), (x + 0.42 * s, y + 0.5 * s),
            (x + 0.32 * s, y + 0.62 * s), (x + 0.18 * s, y + 0.52 * s), (x - 0.15 * s, y + 0.4 * s), (x - 0.45 * s, y + 0.2 * s)], col, BLK, 0.02)
    C.line([(x, y), (x - 0.05 * s, y - 0.1 * s)], BLK, width_units=0.04 * s)


def _g_reed(C, x, y, s, col):
    C.poly([(x - 0.05 * s, y - 0.1 * s), (x + 0.08 * s, y + 0.5 * s), (x + 0.02 * s, y + 0.55 * s), (x - 0.1 * s, y)], col, BLK, 0.02)


def _g_water(C, x, y, s, col):
    pts = [(x - 0.45 * s + 0.15 * s * i, y + (0.06 if i % 2 else -0.06) * s) for i in range(7)]
    C.line(pts, BLUE, width_units=0.06 * s)


def _g_mouth(C, x, y, s, col):
    C.ellipse((x, y), 0.35 * s, 0.12 * s, RED, BLK, 0.02)


def _g_loaf(C, x, y, s, col):
    C.poly([(x - 0.22 * s, y - 0.08 * s), (x + 0.22 * s, y - 0.08 * s), (x + 0.14 * s, y + 0.1 * s), (x - 0.14 * s, y + 0.1 * s)], col, BLK, 0.02)


def _g_ankh(C, x, y, s, col):
    C.ellipse((x, y + 0.32 * s), 0.1 * s, 0.14 * s, WHT, col, 0.04)
    C.line([(x - 0.18 * s, y + 0.18 * s), (x + 0.18 * s, y + 0.18 * s)], col, width_units=0.07 * s)
    C.line([(x, y + 0.18 * s), (x, y - 0.3 * s)], col, width_units=0.07 * s)


def _g_cobra(C, x, y, s, col):
    C.line(curve((x - 0.3 * s, y - 0.1 * s), (x + 0.3 * s, y - 0.1 * s), (x + 0.1 * s, y + 0.4 * s), 8), col, width_units=0.07 * s)


def _g_disc(C, x, y, s, col):
    C.ellipse((x, y), 0.18 * s, 0.18 * s, RED, BLK, 0.02)


def _g_scarab(C, x, y, s, col):
    C.ellipse((x, y), 0.14 * s, 0.22 * s, BLUE, BLK, 0.02)
    C.line([(x - 0.18 * s, y - 0.2 * s), (x + 0.18 * s, y + 0.2 * s)], BLK, width_units=0.03 * s)
    C.line([(x + 0.18 * s, y - 0.2 * s), (x - 0.18 * s, y + 0.2 * s)], BLK, width_units=0.03 * s)


def _g_basket(C, x, y, s, col):
    C.poly([(x - 0.3 * s, y + 0.08 * s), (x + 0.3 * s, y + 0.08 * s), (x + 0.2 * s, y - 0.08 * s), (x - 0.2 * s, y - 0.08 * s)], col, BLK, 0.02)


def _g_strokes(C, x, y, s, col):
    for i in (-1, 0, 1):
        C.line([(x + 0.14 * s * i, y - 0.15 * s), (x + 0.14 * s * i, y + 0.15 * s)], BLK, width_units=0.05 * s)


GLYPHS = [_g_bird, _g_reed, _g_water, _g_mouth, _g_loaf, _g_ankh, _g_cobra, _g_disc, _g_scarab, _g_basket, _g_strokes]
GCOL = [GRN, RED, BLUE, YEL, BLK]


def glyph_column(C, x, y0, y1, w, rng):
    y = y1 - w * 0.4
    while y > y0 + w * 0.3:
        g = GLYPHS[rng.integers(len(GLYPHS))]
        g(C, x, y, w * 0.9, GCOL[rng.integers(len(GCOL))])
        y -= w * (0.55 if g in (_g_water, _g_mouth, _g_loaf, _g_basket) else 0.85)


def glyph_row(C, x0, x1, y, h, rng):
    x = x0 + h * 0.4
    while x < x1 - h * 0.4:
        g = GLYPHS[rng.integers(len(GLYPHS))]
        if g in (_g_water, _g_mouth, _g_loaf, _g_basket) and rng.random() < 0.6:
            g(C, x, y + h * 0.22, h * 0.8, GCOL[rng.integers(len(GCOL))])
            g2 = GLYPHS[rng.integers(len(GLYPHS))]
            if g2 in (_g_water, _g_mouth, _g_loaf, _g_basket):
                g2(C, x, y - h * 0.22, h * 0.8, GCOL[rng.integers(len(GCOL))])
            x += h * 0.75
        else:
            g(C, x, y - h * 0.15, h * 0.9, GCOL[rng.integers(len(GCOL))])
            x += h * 0.6


def vulture(C, c, span, rng=None):
    """Nekhbet with spread wings over the king, holding shen rings."""
    x, y = c
    for side in (-1, 1):
        pts = [(x, y), (x + side * span * 0.5, y + span * 0.06), (x + side * span * 0.48, y - span * 0.06), (x + side * span * 0.1, y - span * 0.1)]
        C.poly(pts, BLUE, BLK, 0.04)
        for i in range(5):
            t = 0.2 + 0.16 * i
            C.line([(x + side * span * 0.5 * t, y + span * 0.02), (x + side * span * 0.48 * t, y - span * 0.07)], [RED, GRN, WHT][i % 3], width_units=span * 0.012)
    C.ellipse((x, y - span * 0.02), span * 0.06, span * 0.08, BLK)
    C.ellipse((x + span * 0.05, y + span * 0.07), span * 0.03, span * 0.025, mix(KING, WHT, 0.3), BLK, 0.02)
    C.ellipse((x, y - span * 0.14), span * 0.03, span * 0.03, WHT, YEL, 0.04)

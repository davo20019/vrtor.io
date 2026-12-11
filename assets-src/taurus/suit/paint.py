"""The suit's one picture (2048 square): its cloth, seams, bands, dust and labels, and how the folds and stitching stand out.
Writes work/suit-color.png, work/suit-normal.png. Sizes and sources: spec.md."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, zoom
from shape import ATLAS, RECT, Tube

WORK = Path(__file__).parent / 'work'
CLOTH, DUST, RED = np.array([.66, .65, .62]), np.array([.125, .121, .114]), np.array([.40, .035, .032])
rng = np.random.default_rng(17)
C = np.ones((ATLAS, ATLAS, 3)) * CLOTH
N = np.zeros((ATLAS, ATLAS, 2))          # the surface's slope, right and down the picture
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def cloud(h, w, *scales, wrap=True):
    o = np.zeros((h, w))
    for s, k in scales:
        g = gaussian_filter(rng.standard_normal((h, w)), s, mode=('nearest', 'wrap' if wrap else 'nearest'))
        o += k * g / g.std()
    return o


def weave(h, w):
    y, x = np.mgrid[0:h, 0:w]
    return (np.sin(x * np.pi * .9) * np.sin(y * np.pi * .9) * .5 + cloud(h, w, (.7, .6))) * .00003


def settle(col, height, mx, my, dirt, rect):
    """Lays a panel in the picture: colours, its relief in metres (mx, my metres a pixel), and dust, thickest in the creases."""
    x0, y0, x1, y1 = rect
    h, w = height.shape
    gy, gx = np.gradient(height)
    N[y0:y1, x0:x1, 0], N[y0:y1, x0:x1, 1] = gx / mx, gy / my
    hollow = gaussian_filter(height, 5) - height + (gaussian_filter(height, 14) - gaussian_filter(height, 5)) * .7
    a = np.clip(dirt + np.clip(hollow / .0022, -.5, 1) * .22 * (.35 + dirt) + cloud(h, w, (3, .03), (9, .05), (26, .07)) * (.4 + dirt), 0, .97)
    C[y0:y1, x0:x1] = col * (1 - a[..., None]) + DUST * a[..., None]


def tube(name):
    x0, y0, x1, y1 = RECT[name]
    w, h = x1 - x0, y1 - y0
    t = Tube(name)
    u, v = (np.arange(w) + .5) / w, (np.arange(h) + .5) / h
    s = t._s(v)
    f = gaussian_filter(np.load(WORK / f'{name}.npy'), (.9, .9), mode=('nearest', 'wrap'))     # (less the solver's own grain)
    k = np.concatenate([f, f[:, :1]], 1)
    H = zoom(k, (h / k.shape[0], (w + w / f.shape[1]) / k.shape[1]), order=3, mode='nearest', grid_mode=True)[:, :w]
    low = zoom(np.pad(shaped(f), ((0, 0), (0, 1)), mode='wrap'), (h / k.shape[0], (w + w / f.shape[1]) / k.shape[1]), order=3, mode='nearest', grid_mode=True)[:, :w]
    return dict(w=w, h=h, u=u[None] * np.ones((h, 1)), s=s[:, None] * np.ones((1, w)), H=H - low, rect=RECT[name], col=np.ones((h, w, 3)) * CLOTH, mx=t.around() / w, my=t.length / h)


def shaped(f):
    """The part of the folds the model itself is bent into; the rest is in the picture."""
    return gaussian_filter(f, (2.0, 2.4), mode=('nearest', 'wrap'))


def across(p, s, u0=0, u1=1, two=.007, deep=.0011):
    """A seam round the limb at s, double-stitched."""
    m = (p['u'] >= u0) & (p['u'] <= u1)
    d = p['s'] - s
    ridge = deep * np.exp(-(d / .0035) ** 2)
    st = (np.sin(p['u'] * p['w'] * .8) > -.2)
    for o in (-two / 2, two / 2):
        on = np.exp(-((d - o) / .0009) ** 2) * st * m
        p['H'] -= on * .0005
        p['col'] *= 1 - .28 * on[..., None]
    p['H'] += ridge * m


def along(p, u, s0, s1, deep=.0011):
    d = ((p['u'] - u + .5) % 1 - .5) * p['w'] * p['mx']
    m = (p['s'] >= s0) & (p['s'] <= s1)
    p['H'] += deep * np.exp(-(d / .0035) ** 2) * m
    st = np.sin(p['s'] / p['my'] * .8) > -.2
    for o in (-.0035, .0035):
        on = np.exp(-((d - o) / .0009) ** 2) * st * m
        p['H'] -= on * .0005
        p['col'] *= 1 - .28 * on[..., None]


def line(p, pts, deep=.001, dark=.25):
    """A stitched line through points (u, s)."""
    S = 1
    im = Image.new('L', (p['w'], p['h']), 0)
    d = ImageDraw.Draw(im)
    v = [(q[0] * p['w'], np.interp(q[1], p['s'][:, 0], np.arange(p['h']))) for q in pts]
    d.line(v, fill=255, width=2, joint='curve')
    a = gaussian_filter(np.asarray(im) / 255., .8)
    p['H'] -= a * deep
    p['col'] *= 1 - dark * a[..., None]


def band(p, s0, s1, col=RED, u0=-1, u1=2):
    d = np.minimum(p['s'] - s0, s1 - p['s'])
    on = smooth(-.0006, .0006, d) * (p['u'] >= u0) * (p['u'] <= u1)
    p['col'] = p['col'] * (1 - on[..., None]) + col * on[..., None]
    p['H'] += on * .0012


def lay(p, dirt):
    s = p['s']
    settle(p['col'], p['H'] + weave(p['h'], p['w']), p['mx'], p['my'], dirt, p['rect'])


# ---------------------------------------------------------------- the arms: the commander's red bands just above the elbows
p = tube('arm')
band(p, .172, .212)
for q in (.02, .168, .216, .50):
    across(p, q)
for q in np.arange(.246, .41, .020):                 # the elbow's gathers, stitched
    across(p, q + .0, .0, 1, two=.004, deep=.0005)
along(p, .25, -.05, .56)
along(p, .75, -.05, .56)
line(p, [(.12, .02), (.12, .16), (.30, .16), (.30, .05), (.12, .02)])
lay(p, .20 + .16 * smooth(.2, .56, p['s']))

# ---------------------------------------------------------------- the legs: white at the hip, the soil's own colour by the boots
p = tube('leg')
band(p, .378, .420)
for q in (0., .374, .424, .60, .70):
    across(p, q)
along(p, .25, -.1, .745)
along(p, .75, -.1, .745)
for j in range(4):                                   # below the knee, the zigzag stitching of its convolute
    q = .447 + j * .030
    n = 10
    line(p, [(.28 + .44 * i / n, q + (.018 if i % 2 else 0)) for i in range(n + 1)], deep=.0014, dark=.35)
band(p, .035, .085, np.array([.40, .39, .36]), .56, .72)   # Velcro
dirt = .24 + .24 * smooth(.0, .30, p['s']) + .30 * smooth(.28, .60, p['s']) + .12 * smooth(.58, .74, p['s'])
lay(p, dirt)

# ---------------------------------------------------------------- the torso
p = tube('torso')
across(p, .135)
across(p, .165)
across(p, .57)
for k in (.25, .75):
    along(p, k, -.06, .40)
along(p, .5, -.06, .40)                              # the middle seam
line(p, [(.385, .56), (.36, .45), (.33, .30), (.30, .17)], deep=.0018)        # the entry flap, from the neck to the right hip
line(p, [(.375, .56), (.35, .45), (.32, .30), (.29, .17)], deep=.0010)
for q in (.10, .125):                                # folds where the waist bends
    across(p, q, .1, .9, two=.003, deep=.0007)
for c in (.43, .57):                                 # the two round fasteners low on the belly
    r = np.hypot((p['u'] - c) * p['w'] * p['mx'], p['s'] - .055)
    on = smooth(.014, .012, r)
    p['H'] += on * .0015
    p['col'] *= 1 - .18 * (on * smooth(.008, .010, r))[..., None]
dirt = .20 + .12 * smooth(.45, .1, p['s']) + .06 * np.exp(-((p['u'] - .5) / .18) ** 2)
lay(p, dirt)

# ---------------------------------------------------------------- plain cloth, for pockets, straps and covers (the model tints it)
x0, y0, x1, y1 = RECT['cloth']
h, w = y1 - y0, x1 - x0
H = cloud(h, w, (5, .0003), (14, .0010), (40, .0022)) + weave(h, w)
settle(np.ones((h, w, 3)) * CLOTH, H, .0006, .0006, np.full((h, w), .22), RECT['cloth'])

# ---------------------------------------------------------------- the hoses' covers: gathered round all along
x0, y0, x1, y1 = RECT['hose']
h, w = y1 - y0, x1 - x0
y, x = np.mgrid[0:h, 0:w]
wob = cloud(h, w, (30, 5.0), (12, 2.0))
H = .0016 * np.sin((y + wob) * 2 * np.pi / 26) ** 3 + cloud(h, w, (6, .0004), (16, .0011))
seam = np.exp(-((x - w * .5) / 4.) ** 2)
H += seam * .0012
settle(np.ones((h, w, 3)) * CLOTH, H + weave(h, w), .16 / w, .6 / h, np.full((h, w), .34), RECT['hose'])

# ---------------------------------------------------------------- the gauntlets, gathered at the wrist
x0, y0, x1, y1 = RECT['cuff']
h, w = y1 - y0, x1 - x0
y, x = np.mgrid[0:h, 0:w]
v = y / h
wob = cloud(h, w, (40, 8), (14, 3))
H = .0005 * np.sin((y + wob * 2.2) * 2 * np.pi / 47) * smooth(.0, .3, v) + .0012 * np.sin((x + wob) * 2 * np.pi / (w / 26)) * np.exp(-((v - .18) / .12) ** 2) + cloud(h, w, (7, .0003), (20, .0009))
col = np.ones((h, w, 3)) * CLOTH
for q in (.10, .26, .93):
    on = np.exp(-((v - q) * h / 2.) ** 2)
    H -= on * .0007
    col *= 1 - .2 * on[..., None]
settle(col, H + weave(h, w), .47 / w, .19 / h, .18 + .22 * smooth(.4, 0, v), RECT['cuff'])

# ---------------------------------------------------------------- the overshoes: ribbed blue-grey rubber round the foot, woven metal above
x0, y0, x1, y1 = RECT['boot']
h, w = y1 - y0, x1 - x0
y, x = np.mgrid[0:h, 0:w]
v, u = y / h, x / w
rubber = np.array([.20, .225, .25])
shell = np.array([.43, .425, .41])
# v runs up from the sole's edge; the rubber stands 4 cm high, 6 at the toe (u = 0.5).
top = .25 + .12 * np.exp(-((u - .5) / .17) ** 2)
on = smooth(top + .006, top - .006, v)
ribs = np.sin(u * 2 * np.pi * 76)
H = on * (.0016 * np.clip(ribs * 1.6, -1, 1) + .003) * smooth(.02, .05, v) + (1 - on) * (cloud(h, w, (4, .0005), (11, .0010), (30, .002)))
col = rubber * on[..., None] + shell * (1 - on[..., None]) * (1 + .10 * cloud(h, w, (2, 1.))[..., None])
for q in (.44, .60):                                 # the strap over the instep
    e = np.exp(-((v - q - .02 * np.cos(u * 2 * np.pi)) * h / 2.) ** 2)
    H -= e * .0008
    col *= 1 - .25 * e[..., None]
settle(col, H + weave(h, w), .62 / w, .24 / h, .62 + .1 * cloud(h, w, (14, .5)) - .10 * on, RECT['boot'])

# ---------------------------------------------------------------- the chest unit, from the manual's drawing and its photograph


def font(px):
    for f in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if Path(f).exists():
            return ImageFont.truetype(f, px)
    return ImageFont.load_default()


def drawn(rect, paint, k=4):
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    im = Image.new('RGB', (w * k, h * k), (212, 210, 204))
    paint(ImageDraw.Draw(im), w * k, h * k, im)
    a = np.asarray(im.resize((w, h), Image.LANCZOS)) / 255.
    return a ** 2.2


def front(d, w, h, im):
    g = lambda x, y: (x * w, y * h)
    d.rectangle([*g(.035, .05), *g(.965, .93)], outline=(176, 174, 166), width=5)
    for x in (.07, .93):
        for y in (.10, .88):
            d.ellipse([x * w - 14, y * h - 14, x * w + 14, y * h + 14], fill=(150, 149, 144), outline=(110, 110, 105))
            d.line([x * w - 9, y * h, x * w + 9, y * h], fill=(80, 80, 78), width=4)
            d.line([x * w, y * h - 9, x * w, y * h + 9], fill=(80, 80, 78), width=4)
    d.rectangle([*g(.15, .42), *g(.30, .84)], fill=(150, 120, 116), outline=(84, 78, 74), width=8)       # the red label
    for i in range(9):
        y = .46 + i * .042
        d.line([*g(.175, y), *g(.275 - (i * 7 % 4) * .012, y)], fill=(96, 70, 68), width=6)
    d.rectangle([*g(.665, .80), *g(.955, .965)], fill=(58, 57, 55))                                       # the black one
    for i, t in enumerate(('PUSH TO TALK', 'VOLUME')):
        d.text(g(.685, .82 + i * .07), t, font=font(int(h * .036)), fill=(205, 203, 196))


def top(d, w, h, im):
    g = lambda x, y: (x * w, y * h)
    # As the wearer reads it: warnings and the fan on the left, oxygen in the middle, the radio's mode on the right.
    d.rounded_rectangle([*g(.06, .07), *g(.40, .64)], 30, fill=(150, 150, 146))
    ink = (28, 28, 28)
    f = font(int(h * .095))
    for x, t in ((.095, 'O2'), (.21, 'PRES'), (.325, 'VENT')):
        d.text(g(x + .02, .085), t, font=f, fill=ink, anchor='ma')
        d.rectangle([*g(x - .005, .22), *g(x + .045, .42)], fill=(22, 22, 22), outline=(225, 224, 218), width=5)
    for x, t in ((.095, 'H2O'), (.325, 'CO2')):
        d.text(g(x + .02, .455), t, font=f, fill=ink, anchor='ma')
    d.rounded_rectangle([*g(.08, .72), *g(.39, .95)], 18, fill=(226, 224, 216), outline=(160, 158, 150), width=4)
    d.text(g(.235, .835), 'OFF FAN ON', font=font(int(h * .13)), fill=ink, anchor='mm')
    cx, cy, r = .555 * w, .56 * h, .37 * h
    d.pieslice([cx - r * 1.12, cy - r * 1.12, cx + r * 1.12, cy + r * 1.12], 160, 300, fill=(228, 226, 219))
    d.pieslice([cx - r, cy - r, cx + r, cy + r], 165, 295, fill=(18, 18, 18))
    d.ellipse([cx - r * .56, cy - r * .56, cx + r * .56, cy + r * .56], fill=(226, 224, 217))
    for i in range(21):
        a = np.radians(170 + i * 6)
        q = .70 if i % 5 == 0 else .82
        d.line([cx + np.cos(a) * r * .95, cy + np.sin(a) * r * .95, cx + np.cos(a) * r * q, cy + np.sin(a) * r * q], fill=(235, 235, 230), width=9 if i % 5 == 0 else 4)
    d.text((cx + r * .28, cy + r * .1), 'O2', font=font(int(h * .20)), fill=ink, anchor='mm')
    d.rounded_rectangle([*g(.665, .80), *g(.955, .985)], 18, fill=(226, 224, 216), outline=(160, 158, 150), width=4)
    d.text(g(.81, .892), 'MODE SEL', font=font(int(h * .13)), fill=ink, anchor='mm')


for name, paint, dirt in (('rcu', front, .24), ('cuff2', top, .16)):
    x0, y0, x1, y1 = RECT[name]
    h, w = y1 - y0, x1 - x0
    settle(drawn(RECT[name], paint), cloud(h, w, (3, .00012), (10, .0005)) + weave(h, w), .0005, .0005, np.full((h, w), dirt), RECT[name])


def stripes(d, w, h, im):
    for i in range(13):
        d.rectangle([0, h * i / 13, w, h * (i + 1) / 13], fill=(232, 228, 220) if i % 2 else (176, 38, 48))
    d.rectangle([0, 0, w * .4, h * 7 / 13], fill=(38, 54, 104))
    for r in range(9):
        for c in range(5 if r % 2 else 6):
            x, y = w * .4 * (c * 2 + 1 + r % 2) / 12, h * 7 / 13 * (r + 1) / 10
            q = h * .021
            d.polygon([(x + np.cos(a * np.pi / 5 - np.pi / 2) * q * (.4 if a % 2 else 1), y + np.sin(a * np.pi / 5 - np.pi / 2) * q * (.4 if a % 2 else 1)) for a in range(10)], fill=(236, 233, 226))


x0, y0, x1, y1 = RECT['flag']
h, w = y1 - y0, x1 - x0
settle(drawn(RECT['flag'], stripes), cloud(h, w, (4, .0002), (12, .0008)) + weave(h, w), .0004, .0004, np.full((h, w), .14), RECT['flag'])

WORK.mkdir(exist_ok=True)
Image.fromarray((np.clip(C, 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8)).save(WORK / 'suit-color.png')
g = np.clip(N, -1.6, 1.6) / 1.6
Image.fromarray(np.dstack([(g * .5 + .5) * 255, np.full(g.shape[:2], 128)]).round().astype(np.uint8)).save(WORK / 'suit-normal.png')
for a, q in (('color', 86), ('normal', 92)):
    Image.open(WORK / f'suit-{a}.png').save(Path(__file__).parent / f'../../../apps/taurus/public/models/suit-{a}.webp', quality=q, method=6)

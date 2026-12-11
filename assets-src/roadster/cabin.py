"""The Roadster's cabin (round 8). No size inside is published; the layout and shapes are read from Roadster_63 to 69 and fitted
inside the measured skin: an estimate (spec.md, "Cabin"). -> parts/cabin.npz. Names starting door_ go with the left door (mirrored)."""
import numpy as np
import skin as K
import ext as E
from ext import A, prism, loft, sheet, two, tube, lathe_at, box, smooth, XY, ZY, XZ, outward
from skin import M, join, both, grid, clip, curve, ease

P = E.P
add = E.add
SX, FL = 335.0, 150.0                        # seat centre lines, floor

def back_line(t):
    """The seat back's centre line, hip (t = 0) to the headrest's top (t = 1): (z, y)."""
    return K.PchipInterpolator([0, .12, .35, .62, .82, 1], [(-95, 268), (-160, 330), (-238, 500), (-322, 728), (-384, 905), (-432, 1055)])(t)
def seat():
    # the back: its outline (half width), how far its edges stand forward, its thickness, up the back
    t = np.r_[np.linspace(0, .70, 22), np.linspace(.72, 1, 14)]
    hw = K.PchipInterpolator([0, .10, .30, .42, .53, .60, .66, .72, .80, .90, .97, 1], [205, 225, 236, 228, 252, 262, 252, 196, 128, 112, 98, 84])(t)
    fw = K.PchipInterpolator([0, .15, .35, .55, .66, .75, .85, 1], [70, 95, 92, 78, 58, 30, 10, 0])(t)
    c = np.array([back_line(q) for q in t]); d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    f = np.c_[d[:, 1], -d[:, 0]]                            # forward of the back, in (z, y)
    u = np.linspace(-1, 1, 25); rows, rear = [], []
    for k in range(len(t)):
        b = np.clip((np.abs(u) - .52) / .40, 0, 1); lift = fw[k] * b ** 1.4 - 10 * np.clip((np.abs(u) - .94) / .06, 0, 1) ** 2
        x = u * hw[k]; q = c[k] + f[k] * lift[:, None]
        rows.append(np.c_[x, q[:, 1], q[:, 0]])
        r = c[k] - f[k] * (70 - 45 * np.abs(u)[:, None] ** 4 * (1 - .3 * t[k])); rear.append(np.c_[x * .96, r[:, 1], r[:, 0]])
    front = sheet(rows, (0, .3, 1), 60); back = sheet(rear, (0, 0, -1), 60)
    per = lambda R: np.vstack([np.array(R)[:, 0], np.array(R)[-1], np.array(R)[::-1, -1]])
    edge = loft([per(rows), per(rear)], closed=False, caps=False, ang=50); edge = fix_out(edge, np.vstack([c.mean(0)]))
    s = [(front, 'knit'), (edge, 'seat'), (back, 'lining')]
    # the headrest's pad, faceted, proud of the back
    pad = []
    for q, w, o in ((.755, 60, 4), (.765, 74, 38), (.80, 86, 58), (.93, 78, 60), (.985, 62, 40), (.995, 50, 6)):
        z, y = back_line(q); dd = back_line(min(q + .01, 1)) - back_line(q - .01); dd /= np.linalg.norm(dd); ff = A(dd[1], -dd[0])
        zz, yy = np.array([z, y]) + ff * o; pad.append([A(v * w, yy - (dd[1] * 0), zz - (1 - (1 - abs(v)) ** .6 if abs(v) > .6 else 0) * 26 - (34 if abs(v) == 1 else 0)) for v in (-1, -.97, -.62, -.2, .2, .62, .97, 1)])
    s.append((sheet(pad, (0, 0, 1), 30), 'seat'))
    # the slot under it: black, a red line of light across it
    sl = lambda q, w, o: (lambda z, y: [A(v * w, y, z + o) for v in (-1, 0, 1)])(*back_line(q))
    s.append((sheet([sl(.655, 92, 6), sl(.745, 74, 8)], (0, 0, 1)), 'gloss'))
    s.append((sheet([sl(.698, 52, 9), sl(.708, 52, 9)], (0, 0, 1)), 'red'))
    # the cushion: hip to the front edge, its sides raised
    cz = [(-120, 262), (-60, 238), (60, 240), (200, 268), (300, 292), (345, 284), (362, 250), (352, 190)]
    cc = curve([(0, y, z) for z, y in cz], 20)
    rows = []
    for k, p in enumerate(cc):
        w = np.interp(k, [0, 6, 14, 19], [205, 218, 212, 200]); h = np.interp(k, [0, 4, 12, 15, 19], [62, 78, 40, 6, 0])
        b = np.clip((np.abs(u) - .56) / .40, 0, 1); rows.append(np.c_[u * w, p[1] + h * b ** 1.5 - 8 * np.clip((np.abs(u) - .94) / .06, 0, 1) ** 2, np.full(len(u), p[2])])
    s.append((sheet(rows, (0, 1, .2), 60), 'knit'))
    sk = [np.array(r)[[0, -1]] for r in rows]; 
    for j, sg in ((0, -1), (1, 1)):
        s.append((sheet([[p[j] for p in sk], [A(p[j][0], FL, p[j][2]) for p in sk]], (sg, 0, 0)), 'suede'))
    s.append((sheet([rows[-1], rows[-1] * [1, 0, 1] + [0, FL, 0]], (0, 0, 1)), 'suede'))
    # suede on the bolsters' inner faces is drawn by the knit's own shading; a dark shell hugs the back below the shoulders
    for m, mat in s:
        for sx in (SX, -SX): add('seats', m.moved((sx, 0, 0)), mat)
    # belts: one strap over each outer shoulder
    for sg in (1, -1):
        pts = [(sg * (SX + 150), 900, -440), (sg * (SX + 140), 800, -330), (sg * (SX + 60), 620, -190), (sg * (SX - 40), 450, -120), (sg * (SX - 160), 300, -60)]
        q = curve(pts, 24); add('seats', ribbon(q, 46, A(0, .3, 1)), 'lining')
        add('seats', box(sg * 168 - 14, sg * 168 + 14, 278, 330, -40, 0, 4), 'black'); add('seats', box(sg * 168 - 9, sg * 168 + 9, 330, 336, -30, -10, 1), 'red')

def ribbon(q, w, n):
    t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); s = np.cross(t, n); s /= np.linalg.norm(s, axis=1, keepdims=True)
    return two(sheet([q + s * w / 2, q - s * w / 2], n))
def fix_out(m, c):
    """Turn a wall so it faces away from its own middle."""
    g = m.V[m.F].mean(1); n = np.cross(m.V[m.F[:, 1]] - m.V[m.F[:, 0]], m.V[m.F[:, 2]] - m.V[m.F[:, 0]])
    return m if ((g - m.V.mean(0)) * n)[:, 0].sum() > 0 else m.flip()

def tub():
    # floor, sills, bulkheads: carbon and black
    add('tub', box(-860, 860, FL - 20, FL, -420, 1180, 0), 'lining')
    zz = np.linspace(760, -330, 24); rows = []
    for k in range(6):
        rows.append([A(*[(float(K.low(z)[0]) - 24, float(K.low(z)[1]) - 4), (float(K.low(z)[0]) - 60, float(K.low(z)[1]) + 4), (720, float(K.low(z)[1]) + 10), (690, float(K.low(z)[1]) + 2), (672, float(K.low(z)[1]) - 30), (655, FL)][k], z) for z in zz])
    add('tub', both(sheet(rows, (0, 1, 0), 40)), 'carbon')
    def wall(z0, z1, x0=0.0, y0=FL, pts=8):
        """A cross wall from the floor to the glass, following the car's section, as a fan: z0 at the floor, z1 at the top."""
        s = K.section((z0 + z1) / 2); pr = [(p[0] - 16, p[1] - 10) for p in s[::2]]
        pr = [q for q in pr if q[1] > y0]; top = pr[0]
        poly = [(0, top[1] + 10)] + pr + [(pr[-1][0], y0), (0, y0)]
        y1 = top[1]; v = [A(x, y, z0 + (z1 - z0) * (y - y0) / (y1 - y0)) for x, y in poly]
        c = A(0, (y0 + y1) / 2, (z0 + z1) / 2); V = np.array([c] + v); F = [(0, i, i + 1) for i in range(1, len(poly))]
        return smooth(V, F)
    # behind the seats: a black bulkhead to the belt, an arch either side; the tank between (news2 COPV photo, Roadster_66)
    b = two(E.facing(smooth(*rear_wall()), (0, 0, 1))); add('tub', b, 'alcantara')
    add('tub', tank(), 'carbon')
    # under the rear glass: the black shelf back to the wing's seam
    zr = np.linspace(-500, -1835, 18); half = np.linspace(0, 1, 7)
    rows = [[A(x * (float(K.rail(z)[0]) - 8 if z > K.KINK[2] else np.interp(z, [-1844, K.KINK[2]], [259, K.KINK[0]]) - 6), float(K.YC(z)) - np.interp(z, [-1835, -1600, -500], [30, 70, 330]) - 15 * x * x, z) for x in half] for z in zr]
    add('tub', both(sheet(rows, (0, 1, 0), 60)), 'alcantara')
    e = [np.array(r)[-1] for r in rows]; add('tub', both(two(sheet([e, [p + A(4, np.interp(p[2], [-1835, -500], [24, 320]), 0) for p in e]], (-1, 0, 0)))), 'alcantara')
    # the roof's middle: the spine's underside and its cross bars
    for (z0, z1, w0, w1, dy) in ((318, -533, 172, 99, 12),):
        q = np.linspace(z0, z1, 14); r = [[A(x * np.interp(z, [z1, z0], [w1, w0]), float(K.YC(z)) - dy - 22 * (1 - x ** 4), z) for x in np.linspace(-1, 1, 9)] for z in q]
        add('tub', two(sheet(r, (0, -1, 0))), 'alcantara')
    for z, w in ((K.ROOF_Z + 20, 60), (K.REAR_Z, 70)):
        x = np.linspace(-1, 1, 21); ex = float(K.rail(z)[0]) - 34; g = lambda dz, dy: [A(u * ex, float(np.interp(abs(u), [0, 1], [K.YC(z), K.rail(z)[1]])) - dy, z + dz) for u in x]
        add('tub', two(sheet([g(-w / 2, 8), g(-w / 2 + 8, 34), g(w / 2 - 8, 34), g(w / 2, 8)], (0, -1, 0), 25)), 'alcantara')
    # A-pillars: black bars inside the rail, hinge posts below
    for sg in (1, -1):
        zs = np.linspace(1060, 420, 12); q = [A(sg * (float(K.inner(z)[0, 0]) + 10), float(K.inner(z)[0, 1]) - 26, z) for z in zs]
        add('tub', tube(q, 13, 8), 'alcantara')
        zs = np.linspace(330, -1050, 14); q = [A(sg * (float(K.rail(z)[0]) + 10), float(K.rail(z)[1]) - 30, z) for z in zs]
        if sg: add('door_hdr' if 0 else 'tub', tube([p for p in q if p[2] < -520], 13, 8), 'alcantara')
    h = K.hood(); add('tub', both(h.offset(-9)), 'lining')          # under the hood: its shut lines look into the dark
    # the front quarter: lining under the belt ahead of the door, and the front bulkhead under the dash
    add('tub', E.facing(smooth(*bulkhead(1010)), (0, 0, -1)), 'lining')

def rear_wall():
    pr = [(0, 900), (250, 900), (430, 960), (520, 1040), (600, 1000), (640, 940), (735, 880), (820, 760), (850, 500), (850, FL)]
    f = lambda x, y: A(x, y, np.interp(y, [FL, 500, 900, 1040], [-330, -420, -500, -540]))
    v = [f(x, y) for x, y in pr] + [f(-x, y) for x, y in pr[::-1][:-1]]
    V = np.array([f(0, 400)] + v); n = len(v); return V, [(0, i, i % n + 1) for i in range(1, n + 1) if not (i == 10)] + [(0, 10, 11)]
def bulkhead(z):
    s = [(0, 720), (560, 740), (800, 760), (900, 700), (930, 560), (900, FL)]
    v = [A(x, y, z) for x, y in s] + [A(-x, y, z) for x, y in s[::-1][:-1]]
    V = np.array([A(0, 400, z)] + v); n = len(v); return V, [(0, i, i % n + 1) for i in range(1, n + 1)]
def tank():
    th = np.linspace(0, 2 * np.pi, 28, endpoint=False); L = []
    for z, r in ((-470, 20), (-476, 50), (-494, 84), (-525, 106), (-570, 115), (-690, 115), (-730, 90)): L.append([A(r * np.cos(a), 850 + r * np.sin(a), z) for a in th])
    return loft(L, ang=50)

def dash():
    x = np.linspace(-800, 800, 33); k = np.abs(x) / 800
    hood = lambda z, y: np.c_[x, np.full(len(x), float(y)) - 6 * k ** 2, np.full(len(x), float(z)) - 40 * k ** 2]
    edge = lambda xx: np.interp(xx, [-800, 800], [0, 0])
    # the suede top, from the glass's foot to the dash's edge
    pr = [(1560, 742), (1380, 752), (1200, 752), (1000, 748), (820, 738), (760, 728), (738, 716)]
    add('dash', sheet([hood(z, y) for z, y in pr], (0, 1, 0), 60), 'alcantara')
    w = [(738, 716), (728, 704), (728, 690), (742, 676), (800, 664)]
    add('dash', sheet([hood(z, y) for z, y in w], (0, .2, -1), 30), 'carbon')
    add('dash', sheet([hood(800, 664), hood(806, 650)], (0, 0, -1)), 'bronze')
    b = [(806, 650), (812, 632), (752, 616), (740, 600), (760, 570), (860, 500), (960, 430)]
    add('dash', sheet([hood(z, y) for z, y in b], (0, 0, -1), 30), 'lining')
    # the steering column and the yoke (Roadster_63, 67): squared grips in grey suede either side of a black boss
    ax = np.array([0, .26, -1.0]); ax /= np.linalg.norm(ax); up = np.array([0, 1.0, .26]); up /= np.linalg.norm(up); c = A(SX, 640, 560)
    q = [c - ax * d for d in (-4, 40, 60, 62, 200, 204, 330)]
    add('yoke', loft([[p + r * (np.cos(a) * A(1, 0, 0) + np.sin(a) * up) for a in np.linspace(0, 2 * np.pi, 24, endpoint=False)] for p, r in zip(q, (50, 56, 56, 48, 50, 60, 64))], ang=35), 'black')
    W = lambda u, v, w=0.0: c + A(1, 0, 0) * u + up * v + ax * w
    loop = [(-60, 72), (-110, 84), (-148, 70), (-166, 20), (-166, -50), (-146, -96), (-104, -104), (-66, -84)]
    for sg in (1, -1):
        pts = curve([(sg * u, v, 0) for u, v in loop], 30); pts = np.array([W(u, v, 8 + 10 * np.cos(v / 80)) for u, v, _ in pts])
        add('yoke', tube(pts, 16, 10), 'suede')
        for v in (46, -62): add('yoke', loft([[W(sg * 40, v - 16, -6), W(sg * 40, v + 16, -6), W(sg * 40, v + 14, 8), W(sg * 40, v - 14, 8)], [W(sg * 150, v - 10, 0), W(sg * 150, v + 10, 0), W(sg * 150, v + 9, 12), W(sg * 150, v - 9, 12)]]), 'black')
        add('yoke', loft([[W(sg * 70, -20, -30), W(sg * 70, 18, -30), W(sg * 70, 18, -26), W(sg * 70, -20, -26)], [W(sg * 132, -52, -34), W(sg * 138, 30, -34), W(sg * 138, 30, -30), W(sg * 132, -52, -30)]]), 'bronze')
    hexa = [(-58, 46), (58, 46), (74, 10), (56, -62), (-56, -62), (-74, 10)]
    add('yoke', loft([[W(u, v, -20) for u, v in hexa], [W(u, v, 10) for u, v in hexa], [W(u * .86, v * .84, 22) for u, v in hexa]], ang=25), 'black')
    # the centre screen, turned a little up, on its stalk
    t = np.radians(12); scr = lambda u, v, w: (u, 700 + v * np.cos(t) + w * np.sin(t), 610 + v * np.sin(t) - w * np.cos(t))
    fr = [(-190, -112), (190, -112), (190, 112), (-190, 112)]
    add('screen', prism(fr, 0, -14, lambda u, v, w: scr(u, v, w), 2), 'black')
    add('screen', sheet([[A(*scr(u, v, .8)) for u in (-184, 184)] for v in (106, -106)], (0, .2, -1)), 'screen')
    add('screen', box(-30, 30, 600, 700, 620, 720, 4), 'black')
    # the phone tray sloping from the dash to the console, in a bright frame
    tr = lambda u, v, w: (u, 590 - v * .62 + w * .8, 735 - v * .78 + w * .6)
    add('console', prism([(-85, 0), (85, 0), (70, 330), (-70, 330)], 0, -60, tr, 4), 'carbon')
    rr = [(-74, 60), (74, 60), (62, 315), (-62, 315)]; ri = [(-66, 68), (66, 68), (55, 306), (-55, 306)]
    add('console', loft([[A(*tr(u, v, 0)) for u, v in rr], [A(*tr(u, v, 6)) for u, v in rr], [A(*tr(u, v, 6)) for u, v in ri], [A(*tr(u, v, -4)) for u, v in ri]], caps=False, ang=25), 'chrome')
    add('console', sheet([[A(*tr(u, v, 1)) for u in (-66, 66)] for v in (68, 306)], (0, 1, -1)), 'gloss')
    add('console', prism([(740, 560), (470, 385), (300, 330), (300, FL), (960, FL), (960, 500)], -95, 95, ZY, 8), 'carbon')
    # the white armrest between the seats, its suede sides; the same outboard of each seat
    arm = [(330, 300), (330, 390), (300, 420), (40, 424), (-150, 440), (-170, 300), (-170, FL), (330, FL)]
    add('console', prism(arm, -78, 78, ZY, 22, 60), 'seat')
    for sg in (1, -1):
        add('console', prism([(300, 300), (280, 380), (60, 385), (-130, 395), (-130, 200), (280, 200)], sg * 77, sg * 82, ZY, 2), 'suede')
        add('console', prism([(330, 300), (330, 372), (300, 398), (40, 402), (-190, 420), (-200, FL), (330, FL)], sg * 568, sg * 640, ZY, 18, 60), 'seat')
    add('console', prism([(-170, FL), (-170, 440), (-190, 470), (-440, 640), (-470, 640), (-470, FL)], -80, 80, ZY, 10), 'lining')
    add('console', prism([(-200, 478), (-430, 634), (-425, 642), (-196, 486)], -56, 56, ZY, 1), 'gloss')
    # the mirror, a faceted black wedge under the roof's front edge
    m = [(-115, 0), (-70, 30), (70, 30), (115, 0), (70, -32), (-70, -32)]
    add('mirror', loft([[A(u * .5, 1075 + v * .4, 470) for u, v in m], [A(u, 1070 + v, 430) for u, v in m], [A(u * .97, 1070 + v * .94, 424) for u, v in m]], ang=20), 'black')
    add('mirror', box(-14, 14, 1080, 1140, 425, 455, 3), 'black')
    # pedals
    for x, w in ((SX - 60, 34), (SX + 40, 26)): add('tub', prism([(-w, -70), (w, -70), (w, 70), (-w, 70)], 0, 8, lambda u, v, z, x=x: (x + u, 300 + v * .9, 905 + v * .4 - z), 3), 'spoke')

def doors():
    """The doors' insides: a lining behind the skin below the belt; the grey armrest panel with its red light round a dark inset."""
    S = K.side_surface(50.0); S = K.clip(K.clip(S, K.arch_f), K.arch_r)
    skin = K.clip(S, lambda V: -K.glass_f(V) - 1)
    low = K.clip(K.clip(K.inside(skin, K.DOOR, 14.0), lambda V: V[:, 1] - 330), lambda V: 1005 - V[:, 1])
    add('door_lining', low.offset(-16).flip(), 'lining')
    body = K.outside(skin, K.DOOR, 4.0)
    body = K.clip(K.clip(body, lambda V: V[:, 2] + 1700), lambda V: 1120 - V[:, 2])
    add('body_lining', both(body.offset(-16).flip()), 'lining')
    # the card, a smooth shell inboard of it: rows of (inboard offset, height) along z
    zz = np.linspace(715, -262, 22)
    def pt(z, y, d):
        x = float(E.edge_x(y, z)); return A(x - d, y, z)
    def yb(z): return float(K.gbot(z)[1])
    R = [[(lambda yy: pt(z, yy, 40 if f < .97 else 25))(340 + (yb(z) - 36 - 340) * f) for z in zz] for f in (0, .2, .4, .6, .8, .97, 1)]
    add('door_card', sheet(R, (-1, 0, 0), 60), 'lining')
    add('door_card', sheet([[pt(z, yb(z) - 34, d) for z in zz] for d in (44, 66, 78, 70)] + [[pt(z, yb(z) - 60, 66) for z in zz]], (-1, .6, 0), 50), 'alcantara')
    # the grey sweep: an arm rising forward, and the red light along its inner edge
    za = np.linspace(690, -245, 30)
    top = lambda z: np.interp(z, [-260, 100, 420, 600, 700], [600, 612, 636, 640, 600]); bot = lambda z: np.interp(z, [-260, 100, 420, 600, 700], [548, 560, 560, 470, 560])
    lift = lambda z: 52 + 40 * ease((z - 100) / 300) * ease((720 - z) / 120)
    q = [[pt(z, top(z), 44) for z in za], [pt(z, top(z) - 8, lift(z) + 14) for z in za], [pt(z, (top(z) + bot(z)) / 2, lift(z) + 22) for z in za], [pt(z, bot(z) + 6, lift(z) + 16) for z in za], [pt(z, bot(z), 44) for z in za]]
    add('door_card', sheet(q, (-1, 0, 0), 60), 'suede')
    zr = np.linspace(560, -240, 24); ry = lambda z: np.interp(z, [-260, 100, 420, 600], [548, 560, 560, 470]) - 4
    add('door_card', sheet([[pt(z, ry(z), 46) for z in zr], [pt(z, ry(z) - 16, 52) for z in zr]], (-1, 0, 0)), 'red')
    arm = prism([(330, 372), (300, 402), (-190, 418), (-195, 365), (330, 340)], 700, 815, ZY, 14, 60)
    add('door_card', arm, 'seat')
    add('door_card', sheet([[pt(z, y, 74) for z in np.linspace(560, -240, 12)] for y in (540, 425)], (-1, 0, 0)), 'carbon')

def build():
    P.clear(); seat(); tub(); dash(); doors()
    out = {}
    for n, ms in P.items():
        by = {}
        for m, mat in ms: by.setdefault(mat, []).append(m)
        for mat, l in by.items(): out[n + '.' + mat] = (join(*l), mat)
    for k in [k for k in out if k.startswith('door_')]:
        a, b = k.split('.'); m, mat = out.pop(k); out[f'{a}_l.{b}'] = (m, mat); out[f'{a}_r.{b}'] = (m.mirror(), mat)
    return out

if __name__ == '__main__':
    o = build(); E.save(o, 'cabin.npz')
    for k, (m, mat) in o.items(): print(f'  {k:24s} {len(m.F):6d} {mat}')

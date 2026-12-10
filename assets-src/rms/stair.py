"""The forward first-class staircase between the Boat Deck and B Deck, with its light baked on the vertices.

  blender -b --factory-startup --python stair.py -- <out.glb> [samples]

Sizes and where they come from: spec.md. A Deck's floor is y = 0, the forward bulkhead (the clock's wall) z = 0,
and you look forward (+z) up the stairs.
"""
import math
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import covered, fill_buried, A, Kit, UP, arc, bake_vertices, export, gridfaces, resample, set_colors, smooth_colors, spiral, to_blender, unit  # noqa: E402

HB = 2.90            # A Deck to the Boat Deck
HA = 2.75            # B Deck to A Deck
MAIN, SIDE = 12, 7   # risers in the main flight and in each side flight
GO = 0.30            # tread of the main flight
GOS = 0.28           # and of a side flight
LAND = 1.50          # landing's depth
TOP = 1.50           # half the main flight's width at the landing
WELL = TOP + (SIDE - 1) * GOS      # half the well's width: 3.18
WELL_AFT = -6.5      # where the Boat Deck well starts to round
WELL_R = 1.6         # how far it rounds aft of that
RX, RZ = 8.6, 10.6   # the hall: half its width, its length
CEIL = HB + 2.72     # Boat Deck ceiling
DA, DB, DZ = 2.95, 4.0, -4.1   # the dome's half axes and middle
K = Kit()
K.auto = .5


# ---------------------------------------------------------------- wrought iron

def grille(L, h):
    """One balustrade panel, u along (0..L), v up (0..h), w across."""
    g = Kit()
    z = lambda pts, w=0.: [(x, y, w) for x, y in pts]
    r = .0065
    bar = lambda *p, rr=r: g.tube('iron', z(p), rr, 3)
    m = .035
    bar((m, m), (L - m, m)); bar((m, h - m), (L - m, h - m)); bar((m, m), (m, h - m)); bar((L - m, m), (L - m, h - m))

    def rosette(x, y, s=.030):
        for w in (.006, -.006):
            g.blob('gilt', (x, y, w), (s * .55, s * .55, .012), 5, 3)
        for i in range(5):
            a = i * 2 * math.pi / 5 + .3
            g.blob('gilt', (x + s * .75 * math.cos(a), y + s * .75 * math.sin(a), 0), (s * .5, s * .5, .010), 4, 2)
        q = .042
        bar((x - q, y - q), (x + q, y - q), (x + q, y + q), (x - q, y + q), (x - q, y - q), rr=.005)

    def ring(x, y, rx, ry, rr=.007, n=20):
        t = np.linspace(0, 2 * math.pi, n, endpoint=False)
        g.tube('iron', z(list(zip(x + rx * np.cos(t), y + ry * np.sin(t)))), rr, 4, closed=True)

    def medal(x, y, rx, ry):
        n, k = 14, 3
        for s in (1, -1):
            t = np.linspace(0, 2 * math.pi, n + 1)
            q = np.linspace(0, 1, k + 1)
            V = np.zeros((k + 1, n + 1, 3)); U = np.zeros((k + 1, n + 1, 2))
            V[..., 0] = x + rx * q[:, None] * np.cos(t)
            V[..., 1] = y + ry * q[:, None] * np.sin(t)
            V[..., 2] = s * .022 * np.sqrt(np.clip(1 - q[:, None] ** 2, 0, 1)) * np.ones_like(t)
            U[..., 0] = .5 + s * .48 * q[:, None] * np.cos(t)
            U[..., 1] = .5 + .48 * q[:, None] * np.sin(t)
            g.add('medal', V, gridfaces(k + 1, n + 1), U, flip=s < 0)

    def side(x):
        for d in (-.105, .105):
            bar((x + d, m), (x + d, h - m))
        ring(x, h / 2, .078, h * .27); medal(x, h / 2, .058, h * .215)
        for y in (h / 2 - h * .27 - .024, h / 2 + h * .27 + .024):
            ring(x, y, .022, .022, .005, 12)
        for d in (-.105, .105):
            for y in (m + .04, h - m - .04):
                rosette(x + d, y)

    def swirl(x0, s):
        """The scrolls between the side oval and the middle: two spirals back to back on an S, leaning on the garland."""
        p = lambda q: z([(x0 + s * a, b) for a, b in q])
        big = spiral(.085, h * .36, .012, .085, -420, 60, 34)
        g.tube('iron', p(big + [(.135, h * .52), (.11, h * .70)] + spiral(.085, h * .74, .055, .010, 30, 420, 20)), .0070, 4)
        low = spiral(.225, h * .40, .010, .100, 560, 130, 36)
        g.tube('iron', p(low[:26] + [(.10, h * .16), (.22, h * .09), (.33, h * .16), (.385, h * .45), (.40, h * .74)]), .0070, 4)
        up = spiral(.31, h * .72, .050, .010, -20, 400, 22)
        g.tube('iron', p([(.385, h * .30), (.375, h * .55)] + up), .0062, 4)
        for a, b in ((.085, h * .36), (.085, h * .74), (.225, h * .40), (.31, h * .72)):
            g.blob('gilt', (x0 + s * a, b, 0), (.015, .015, .013), 6, 4)

    def middle(x):
        ring(x, h / 2 - .01, .098, h * .315, .0075); medal(x, h / 2 - .01, .072, h * .25)
        for s in (-1, 1):
            # the gilt swag: bound husks hanging from a spray of leaves
            t = np.linspace(0, 1, 30)
            px = x + s * (.045 + .215 * t ** 1.25)
            py = h - .075 - (h - .15) * t ** .9 * (1 - .10 * np.sin(t * 3.1))
            g.tube('gilt', np.stack([px, py, 0 * px], 1)[::3], .007, 4)
            for q in range(2, 29, 2):      # husks and leaves, bound one over another
                d = A(px[q] - px[q - 2], py[q] - py[q - 2], 0); d /= np.linalg.norm(d)
                e = A(-d[1], d[0], 0)
                f = 1.15 - .45 * t[q]
                for lr in (1, -1):
                    b_ = A(px[q], py[q], .004 * lr)
                    tip = b_ + (d * .75 + e * lr) * .030 * f
                    for zz in (1, -1):
                        g.add('gilt', [b_ - d * .012 * f, b_ + d * .006 + A(0, 0, zz * .013 * f), tip, b_ + d * .022 * f], [[0, 1, 2], [1, 3, 2]], [(0, 0), (1, 0), (1, 1), (0, 1)], flip=(zz * lr) > 0)
                g.blob('gilt', (px[q], py[q], 0), (.012 * f, .012 * f, .012 * f), 5, 3)
            for i, a in enumerate((.02, .06, .10)):
                g.blob('gilt', (x + s * a, h - .05 - i * .014, 0), (.036, .020, .020), 6, 4)
            g.blob('gilt', (x + s * .272, .075, 0), (.030, .018, .018), 6, 4)
            # Greek key at the foot
            q = x + s * .125
            bar((q, m), (q, m + .09), (q + s * .09, m + .09), (q + s * .09, m + .03), (q + s * .045, m + .03), (q + s * .045, m + .06), rr=.005)
            g.blob('gilt', (x + s * .045, .060, 0), (.034, .018, .018), 6, 4)
        g.blob('gilt', (x, .07, 0), (.030, .034, .022), 8, 5)
        g.blob('gilt', (x, h - .055, 0), (.034, .030, .024), 8, 5)

    if L > 1.15:
        side(.17); side(L - .17)
        k = (L / 2 - .30) / .50   # the scrolls stretch with the panel
        sw = Kit()
        main, g = g, sw
        swirl(0, 1)
        g = main
        for s, x0 in ((1, .30), (-1, L - .30)):
            g.merge(sw, lambda V, s=s, x0=x0: V * A(s * k * 1.0, 1, 1) + A(x0, 0, 0), flip=s < 0)
        middle(L / 2)
    elif L > .62:
        middle(L / 2)
        for x in (.06, L - .06):
            for y in (m + .04, h - m - .04):
                rosette(x, y)
    else:
        side(L / 2)
    return g


def along(path):
    P = np.asarray(path, float)
    d = np.diff(P, axis=0); d[:, 1] = 0
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(d, axis=1))])

    def at(u):
        u = np.clip(u, 0, s[-1])
        Q = np.stack([np.interp(u, s, P[:, i]) for i in range(3)], -1)
        e = .02
        a = np.stack([np.interp(np.clip(u + e, 0, s[-1]), s, P[:, i]) for i in range(3)], -1)
        b = np.stack([np.interp(np.clip(u - e, 0, s[-1]), s, P[:, i]) for i in range(3)], -1)
        T = a - b; T[..., 1] = 0
        return Q, unit(T)
    return s[-1], at


def balustrade(path, panels, ends=(0.0, 0.0), capends=True, base=-.10, low=.17, high=.80):
    """Oak string and handrail with iron panels between oak posts, along the line the feet follow."""
    L, at = along(path)
    P = np.asarray(path, float)
    P = resample(P, .16)
    # string (the moulded base the ironwork stands on)
    K.sweep('oak', P, [(-.085, base), (.085, base), (.085, base + .03), (.10, base + .05), (.085, base + .08), (.075, low - .05), (.095, low - .03), (.075, low), (-.075, low), (-.095, low - .03), (-.075, low - .05), (-.085, base + .08), (-.10, base + .05), (-.085, base + .03)], sharp=50, caps=True, vscale=1)
    # carved frieze under the handrail, and the handrail
    K.sweep('oak', P, [(-.055, high - .03), (.055, high - .03), (.062, high - .015), (.05, high), (-.05, high), (-.062, high - .015)], sharp=50, caps=True)
    for s in (1, -1):
        q = [(s * .052, high), (s * .052, high + .085)]
        Q = P
        k = len(Q)
        T = np.gradient(Q, axis=0); T[:, 1] = 0
        S = unit(np.cross(UP, unit(T)))
        l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
        V = np.stack([Q + S * q[0][0] + UP * q[0][1], Q + S * q[1][0] + UP * q[1][1]], 1)
        U = np.stack(np.broadcast_arrays(l[:, None] / .62, np.array([[0., 1.]])), -1)
        K.add('carverail', V, gridfaces(k, 2), U, flip=s > 0)
    cap = [(-.055, high + .085), (.055, high + .085), (.07, high + .10)] + arc(0, high + .125, (.092, .045), -10, 190, 10) + [(-.07, high + .10)]
    K.sweep('oak', P, cap, sharp=50, caps=capends)
    # panels
    a, b = ends
    n = len(panels) if hasattr(panels, '__len__') else panels
    w = np.ones(n) if not hasattr(panels, '__len__') else np.asarray(panels, float)
    post = .10
    room = L - a - b - post * (n + 1)
    x = a
    for i in range(n + 1):
        Q, T = at(x + post / 2)
        S = np.cross(UP, T)
        K.obox('oak', Q + UP * (low + high) / 2, (post / 2, (high - low) / 2 + .06, .055), (T, UP, S))
        for sd in (1, -1):
            carve(Q + S * sd * .0575 + UP * (low + high) / 2, S * sd, .064, high - low - .10)
        x += post
        if i == n:
            break
        l = room * w[i] / w.sum()
        g = grille(l, high - low)

        def f(V, x0=x):
            Q, T = at(x0 + V[:, 0])
            S = np.cross(UP, T)
            return Q + UP * (V[:, 1:2] + low) - S * V[:, 2:3]
        K.merge(g, f)
        x += l


def carve(c, n, w, h):
    """A carved garland panel about c on a face looking along n: the photographed newel carving, upright."""
    c, n = A(*c), unit(A(*n))
    u = np.cross(UP, n) * w
    o = c - u / 2 - UP * h / 2
    K.quad('carve', o, u, UP * h, 3, 8)


def urn(c, s=1.0):
    """The newels' finial: a scrolled foot, acanthus cup and pineapple."""
    c = A(*c)
    p = lambda q: [(r * s, y * s) for r, y in q]
    K.lathe('oak', p([(.0, 0), (.115, 0), (.12, .012), (.115, .03), (.098, .045), (.062, .075), (.048, .105), (.06, .125), (.055, .14), (.072, .155), (.105, .185), (.122, .225), (.128, .26), (.118, .285), (.10, .292)]), c, 16, 45)
    # pineapple: a faceted dome
    m, n = 6, 12
    for i in range(m):
        for j in range(n):
            a = (j + .5 * (i % 2)) * 2 * math.pi / n
            ph = (i + .2) / m * math.pi / 2
            r = .095 * s * math.cos(ph)
            K.blob('oak', c + A(r * math.cos(a), (.285 + .105 * math.sin(ph)) * s, r * math.sin(a)), (.022 * s, .02 * s, .022 * s), 4, 2)
    for j in range(8):
        a = j * math.pi / 4
        d = A(math.cos(a), 0, math.sin(a))
        t = np.linspace(0, 1, 8)
        rr = (.095 + .04 * t + .035 * np.clip(t - .7, 0, 1) * 3) * s
        yy = (.15 + .16 * t - .06 * np.clip(t - .8, 0, 1) * 4) * s
        K.tube('oak', c + rr[:, None] * d + yy[:, None] * UP, np.array([.018, .026, .030, .030, .027, .022, .02, .014]) * s, 5, cap=True)
    for j in range(4):
        a = j * math.pi / 2 + math.pi / 4
        d = A(math.cos(a), 0, math.sin(a))
        K.blob('oak', c + d * .118 * s + UP * .035 * s, (.032 * s, .032 * s, .032 * s), 8, 5)


def newel(x, y, z, w=.30, h=1.08, finial=True, faces='xz', d=None):
    d = d or w
    a, b = w / 2, d / 2
    K.box('oak', (x - a - .03, y, z - b - .03), (x + a + .03, y + .10, z + b + .03))
    K.box('oak', (x - a - .015, y + .10, z - b - .015), (x + a + .015, y + .14, z + b + .015), skip='y-')
    K.box('oak', (x - a, y + .14, z - b), (x + a, y + h - .08, z + b), skip='y-', du=.3)
    for i, (o, t) in enumerate(((.015, .03), (.035, .03), (.05, .025))):
        K.box('oak', (x - a - o, y + h - .085 + i * .03, z - b - o), (x + a + o, y + h - .085 + i * .03 + t, z + b + o))
    ph0, ph1 = y + .24, y + h - .16
    hh = ph1 - ph0
    for k in faces:
        for s in (1, -1):
            cw = (d if k == 'x' else w) * .42
            nn = A(s, 0, 0) if k == 'x' else A(0, 0, s)
            c = A(x, (ph0 + ph1) / 2, z) + nn * ((a if k == 'x' else b) + .004)
            carve(c, nn, cw, hh)
            frame(c, np.cross(UP, nn), UP, nn, cw / 2, hh / 2)
    if finial:
        urn((x, y + h, z), 1.0)


def frame(c, u, v, n, hu, hv, mat='oak', prof=None):
    """A moulding round a rectangle on a wall facing n."""
    c, u, v, n = A(*c), A(*u), A(*v), A(*n)
    if np.dot(np.cross(u, v), n) < 0:
        u = -u
    P = [c - u * hu - v * hv, c + u * hu - v * hv, c + u * hu + v * hv, c - u * hu + v * hv]
    ring_(mat, P, n, prof or [(-.022, 0), (-.018, .014), (-.004, .02), (.010, .012), (.016, 0)])


def ring_(mat, P, n, prof):
    """A mitred closed moulding in a plane, its section given as (outward, off the wall)."""
    P = np.asarray(P, float)
    k = len(P)
    q = np.asarray(prof, float)
    d = unit(np.roll(P, -1, 0) - P)
    o = unit(np.cross(d, n))          # outward for a loop going anticlockwise about n
    rows = []
    for i in range(k):
        a, b = o[i - 1], o[i]
        m = unit(a + b)
        m = m / max(.3, np.dot(m, b))
        rows.append(P[i] + q[:, 0, None] * m + q[:, 1, None] * n)
    rows.append(rows[0])
    for i in range(k):
        # each side on its own, so corners stay crisp
        K.sheet(mat, np.stack([rows[i], rows[i + 1]]), flip=True)


def panel(c, u, v, n, hu, hv, field=True):
    frame(c, u, v, n, hu, hv)
    if field and hu > .16 and hv > .16:
        frame(c, u, v, n, hu - .075, hv - .075, prof=[(-.012, 0), (-.006, .008), (.006, .010), (.02, .0)])


def column(x, y0, y1, z, r=.115, base=True, cap=True):
    h = y1 - y0
    cap_h = .26
    s = y1 - cap_h
    K.lathe('oak', [(r * 1.5, y0), (r * 1.5, y0 + .04), (r * 1.42, y0 + .06), (r * 1.5, y0 + .08), (r * 1.2, y0 + .11), (r * 1.3, y0 + .135), (r * 1.05, y0 + .16), (r, y0 + .2), (r * .99, y0 + h * .4), (r * .84, s - .03), (r * .95, s - .015), (r * .95, s), (r * .86, s + .01), (r * .9, s + .12), (r * 1.25, y1 - .05), (r * 1.3, y1 - .045)], (x, 0, z), 20, 40)
    K.box('oak', (x - r * 1.6, y0 - .03, z - r * 1.6), (x + r * 1.6, y0 + .01, z + r * 1.6))
    a = r * 1.42
    K.box('oak', (x - a, y1 - .045, z - a), (x + a, y1, z + a))
    for i in range(4):
        t = i * math.pi / 2 + math.pi / 4
        d = A(math.cos(t), 0, math.sin(t))
        c = A(x, y1 - .075, z) + d * a * 1.22
        side = np.cross(UP, d)
        sp = spiral(0, 0, .040, .008, 100, -380, 18)
        K.tube('oak', [c + d * q[0] + UP * q[1] for q in sp], .012, 5)
        K.tube('oak', [A(x, s + .01, z) + d * r * .9, A(x, s + .10, z) + d * r * 1.0, A(x, s + .16, z) + d * r * 1.35, c + UP * .03 - d * .02], [.02, .03, .024, .014], 5)
    for i in range(8):
        t = i * math.pi / 4
        d = A(math.cos(t), 0, math.sin(t))
        K.tube('oak', [A(x, s + .005, z) + d * r * .9, A(x, s + .07, z) + d * r * 1.02, A(x, s + .11, z) + d * r * 1.22, A(x, s + .10, z) + d * r * 1.34], [.026, .03, .02, .008], 5)


# ---------------------------------------------------------------- stairs

def flank(t):
    """Half the main flight's width, t = 0 at the landing to 1 at the foot."""
    return TOP + 1.35 * np.clip(t, 0, 1) ** 1.6


def flight(y0, H, cherub):
    r = H / (MAIN + SIDE)
    yl = y0 + MAIN * r
    zf = lambda i: -LAND - (MAIN - i) * GO
    run = (MAIN - 1) * GO
    S = np.linspace(-1, 1, 25)

    def edge(i, off=0.):
        t = (MAIN - i) / (MAIN - 1)
        w = flank(t)
        if i == 1:
            w = 3.30
        if i == 2:
            w = 2.98
        bow = .04 + .50 * t ** 1.3
        x = S * w
        z = zf(i) - bow * (1 - S ** 2) + off
        if i <= 2:
            # the bottom steps round back at their ends
            z = zf(i) - bow * (1 - np.abs(S) ** 2.0) + .42 * np.clip((np.abs(S) - .80) / .20, 0, 1) ** 3 + off
        return x, z

    for i in range(1, MAIN + 1):
        y = y0 + i * r
        x, z = edge(i)
        # riser
        K.sheet('oak', np.stack([np.stack([x * .995, 0 * x + y - r, z + .025], 1), np.stack([x * .995, 0 * x + y - .03, z + .025], 1)]), flip=False)
        K.sheet('oak', np.stack([np.stack([x, 0 * x + y - .03, z], 1), np.stack([x, 0 * x + y - .004, z], 1)]), flip=False)
        # tread
        if i < MAIN:
            x2, z2 = edge(i + 1, .03)
            x2 = np.clip(x2, -flank((MAIN - i) / (MAIN - 1)), flank((MAIN - i) / (MAIN - 1)))
        else:
            x2, z2 = x, 0 * z
        rows = [np.stack([x + (x2 - x) * t, 0 * x + y, z + (z2 - z) * t], 1) for t in ((0, .12, 1) if i < MAIN else np.linspace(0, 1, 6))]
        K.sheet('brass', np.stack(rows[:2] if i < MAIN else [rows[0], rows[0] + (rows[1] - rows[0]) * .13]) + A(0, .004, 0))
        K.sheet('tread', np.stack(rows))
        if i <= 2:
            continue
    # its underside
    n = 12
    t = np.linspace(0, 1, n)
    sof = np.stack([[(flank(q) * s, yl - q * (MAIN - 1) * r - .30, -LAND - q * run * .96) for s in np.linspace(-1, 1, 9)] for q in t])
    K.sheet('cream', sof, flip=True)
    K.rect('cream', (-TOP, yl - .30, -LAND), (2 * TOP, 0, 0), (0, 0, LAND), .4)
    # strings and rails: the outer two, then the one down the middle
    zz = np.linspace(0, 1, 24)
    foot = 1 - .02
    for s in (1, -1):
        path = np.array([(s * flank(q) , yl - q * (MAIN - 1) * r + .05 * (1 - q), -LAND - q * run) for q in zz * foot])
        # it levels out as it comes to the newel
        path[-4:, 1] += np.array([.0, .02, .05, .10])
        if s > 0:
            path = path[::-1]
        balustrade(path, [1.25, 1.0] if s > 0 else [1.0, 1.25], ends=(.16, .16), base=-.42)
        newel(s * 2.95, y0, -LAND - run - .03, .30, 1.10)
        newel(s * TOP, yl, -LAND, .24, 1.12)
    path = np.array([(0, yl - q * (MAIN - 1) * r, -LAND - q * run) for q in np.linspace(.02, .93, 20)])
    path[-3:, 1] += np.array([.0, .015, .05])
    balustrade(path, 2, ends=(.02, .18), base=-.40)
    newel(0, yl, -LAND, .16, 1.02, finial=False, faces='')
    pz = -LAND - run - .42
    newel(0, y0, pz, .50, 1.12, finial=not cherub, d=.46)
    # side flights
    for s in (1, -1):
        for j in range(1, SIDE + 1):
            y = yl + j * r
            x0 = s * (TOP + (j - 1) * GOS)
            x1 = s * (TOP + j * GOS) if j < SIDE else x0
            lo, hi = min(x0, x1), max(x0, x1)
            K.rect('oak', (x0 + s * .02, y - r, -LAND if s < 0 else 0), (0, 0, LAND if s < 0 else -LAND), (0, r - .004, 0), .5, swap=True) if s < 0 else K.rect('oak', (x0 + s * .02, y - r, 0), (0, 0, -LAND), (0, r - .004, 0), .5, swap=False)
            if j < SIDE:
                K.rect('tread', (lo, y, -LAND), (0, 0, LAND), (hi - lo, 0, 0), .5)
                a = x0
                K.rect('brass', (min(a, a + s * .035), y + .004, -LAND), (0, 0, LAND), (.035, 0, 0))
        # the underside, and the string's face to the well
        p0, p1 = A(s * TOP, yl - .30, -LAND), A(s * WELL, yl + SIDE * r - .30, -LAND)
        K.rect('cream', p0 if s > 0 else p1, (p1 - p0) * s, (0, 0, LAND), .4)
        path = np.array([p0 + A(0, .30 + r * .6, 0), p1 + A(0, .30, 0)])
        path = path if s > 0 else path[::-1]
        balustrade(path, 1, ends=(.14, .02) if s > 0 else (.02, .14), base=-.36)
    return yl, r, pz


# ---------------------------------------------------------------- the hall

def fan(inner, outer, y, mat, up=True, steps=13, holes=None):
    """A floor (or ceiling) between two outlines that meet ray by ray."""
    P = np.stack([inner + (outer - inner) * t for t in np.linspace(0, 1, steps)])
    V = np.stack([P[..., 0], np.full(P.shape[:2], y), P[..., 1]], -1)
    U = np.stack([P[..., 0], P[..., 1]], -1)
    K.add(mat, V, gridfaces(*P.shape[:2]), U, flip=up)


def rays(hit_in, c, n=112):
    """For n directions about c: where the hole's edge is, and where the hall's wall is."""
    inn, out = [], []
    corners = [math.atan2(z - c[1], x - c[0]) % (2 * math.pi) for x in (-RX, RX) for z in (-RZ, 0)]
    for th in np.sort(np.concatenate([np.linspace(0, 2 * math.pi, n + 1), corners])):
        d = np.array([math.cos(th), math.sin(th)])
        t = []
        if abs(d[0]) > 1e-9:
            t.append(((RX if d[0] > 0 else -RX) - c[0]) / d[0])
        if abs(d[1]) > 1e-9:
            t.append(((0 if d[1] > 0 else -RZ) - c[1]) / d[1])
        tw = min(t)
        out.append(c + d * tw)
        inn.append(c + d * min(tw, hit_in(d)))
    return np.array(inn), np.array(out)


def hit_shape(inside, c):
    def f(d):
        lo, hi = 0, 14
        for _ in range(40):
            m = (lo + hi) / 2
            if inside(c + d * m):
                lo = m
            else:
                hi = m
        return lo
    return f


def wall(o, u, n, W, y0, y1, panels, dado=.92, mat='oak', skip=()):
    """A panelled wall from o along u, facing n. panels: widths of the bays; 'skip' bays get no panels."""
    o, u, n = A(*o), unit(A(*u)), A(*n)
    h = y1 - y0
    base = o + UP * (y0 - o[1])
    if np.dot(np.cross(u, UP), n) > 0:
        K.rect(mat, base, u * W, UP * h, .2, swap=False)
    else:
        K.rect(mat, base, UP * h, u * W, .2, swap=True)
    # skirting, dado rail, cornice
    for yy, hh, d in ((y0, .16, .03), (y0 + dado, .06, .035), (y1 - .30, .05, .03), (y1 - .12, .12, .07)):
        c = base + u * W / 2 + UP * (yy - y0 + hh / 2) + n * d / 2
        K.obox(mat, c, (W / 2, hh / 2, d / 2), (u, UP, n), grain=0)
    if np.dot(np.cross(u, UP), n) > 0:
        K.quad('carverail', base + UP * (h - .25) + n * .012, u * W, UP * .12, max(2, round(W / .3)), 2, ((0, 0), (W / .8, 1)))
    else:
        K.quad('carverail', base + UP * (h - .25) + n * .012 + u * W, -u * W, UP * .12, max(2, round(W / .3)), 2, ((0, 0), (W / .8, 1)))
    x = 0
    tot = sum(panels)
    for i, w in enumerate(panels):
        w = w * W / tot
        c = base + u * (x + w / 2) + n * .004
        # a pilaster between bays
        if i:
            pc = base + u * x + UP * (h / 2) + n * .02
            K.obox(mat, pc, (.10, h / 2 - .01, .03), (u, UP, n), grain=1)
            K.obox(mat, base + u * x + UP * (h - .36) + n * .035, (.12, .035, .04), (u, UP, n), grain=0)
        if i not in skip:
            hu = w / 2 - .20
            panel(c + UP * (dado + .12 + (h - .42 - dado) / 2 + .0), u, UP, n, hu, (h - .42 - dado) / 2 - .06)
            panel(c + UP * (.16 + (dado - .16) / 2), u, UP, n, hu, (dado - .16) / 2 - .10, field=False)
        x += w


def window(c, u, n, w, h, arched=True, mat='window'):
    """A window on a wall facing n: glass with its bars drawn on it, in an oak architrave."""
    c, u, n = A(*c), unit(A(*u)), A(*n)
    if np.dot(np.cross(u, UP), n) < 0:
        u = -u
    hw = w / 2
    if arched:
        pts = [(-hw, 0)] + [(hw, 0)] + [(hw * math.cos(t), h - hw + hw * math.sin(t)) for t in np.linspace(0, math.pi, 17)]
    else:
        pts = [(-hw, 0), (hw, 0), (hw, h), (-hw, h)]
    P = np.array([c + u * a + UP * b + n * .012 for a, b in pts])
    cen = P.mean(0)
    V = np.vstack([cen, P])
    uv = np.array([(np.dot(p - c, u) / w + .5, np.dot(p - c, UP) / h) for p in V])
    m = len(P)
    K.add(mat, V, [[0, 1 + i, 1 + (i + 1) % m] for i in range(m)], uv)
    # architrave
    ring_('oak', P, n, [(-.02, .0), (-.015, .03), (.02, .05), (.06, .045), (.075, .02), (.08, 0)])


def lamp(x, y, z, s=1.0):
    """A bead-glass bowl light close to the ceiling."""
    K.lathe('brass', [(.0, y - .02 * s), (.09 * s, y - .02 * s), (.09 * s, y)], (x, 0, z), 10)
    K.lathe('brass', [(.165 * s, y - .115 * s), (.185 * s, y - .10 * s), (.165 * s, y - .085 * s)], (x, 0, z), 12)
    K.lathe('brass', [(.05 * s, y - .085 * s), (.05 * s, y - .02 * s)], (x, 0, z), 8)
    prof = [(.015 * s, y - .30 * s), (.06 * s, y - .285 * s), (.11 * s, y - .245 * s), (.15 * s, y - .18 * s), (.168 * s, y - .11 * s)]
    K.lathe('beads', prof, (x, 0, z), 18, ucount=24)
    for a_ in np.linspace(0, 2 * math.pi, 4)[:-1]:
        K.rod('brass', (x + .05 * s * math.cos(a_), y - .02 * s, z + .05 * s * math.sin(a_)), (x + .165 * s * math.cos(a_), y - .10 * s, z + .165 * s * math.sin(a_)), .006 * s, 4)
    K.blob('brass', (x, y - .31 * s, z), .02 * s, 6, 3)


def settee(x, y, z, ang, w=1.5):
    c, s = math.cos(ang), math.sin(ang)
    k = Kit()
    k.box('oak', (-w / 2, .30, -.32), (w / 2, .36, .32))
    for a in (-w / 2 + .06, 0, w / 2 - .06):
        for b in (-.27, .27):
            k.lathe('oak', [(.018, 0), (.022, .02), (.016, .06), (.03, .22), (.036, .30)], (a, 0, b), 8)
    # seat, back and arms
    k.box('cloth', (-w / 2 + .04, .36, -.28), (w / 2 - .04, .46, .32), du=.25)
    n = 10
    xs = np.linspace(-w / 2 + .04, w / 2 - .04, n)
    top = .95 + .05 * np.sin(np.linspace(0, math.pi, n))
    for zz, fl in ((-.22, True), (-.32, False)):
        k.sheet('cloth', np.stack([np.stack([xs, 0 * xs + .42, 0 * xs + zz], 1), np.stack([xs, top, 0 * xs + zz - .06], 1)]), flip=not fl)
    k.sweep('oak', np.stack([xs, top, 0 * xs - .33], 1), [(-.06, -.02), (.06, -.02), (.06, .03), (-.06, .03)], caps=True)
    for a in (-w / 2, w / 2):
        k.sweep('oak', [(a, .66, -.33), (a, .68, .1), (a, .64, .30), (a, .58, .33)], [(-.035, -.02), (.035, -.02), (.035, .02), (-.035, .02)], caps=True)
        k.box('cloth', (a - .025, .42, -.30), (a + .025, .65, .24))
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    K.merge(k, lambda V: V @ R.T + A(x, y, z))


def palm(x, y, z):
    K.lathe('pot', [(.14, y), (.16, y + .02), (.15, y + .05), (.22, y + .30), (.24, y + .36), (.21, y + .37), (.18, y + .33), (.0, y + .32)], (x, 0, z), 18, 45)
    rng = np.random.default_rng(int(abs(x * 100 + z * 10)))
    for i in range(15):
        a = i * 2.4 + rng.uniform(-.2, .2)
        d = A(math.cos(a), 0, math.sin(a))
        L = rng.uniform(.6, .95)
        t = np.linspace(0, 1, 7)
        up = rng.uniform(.5, 1.0)
        P = A(x, y + .34, z) + d * (L * t * (.35 + .45 * t))[:, None] + UP * (up * (t * 1.25 - .55 * t ** 2.4))[:, None]
        K.tube('leaf', P, .006 * (1.2 - t), 3)
        S = np.cross(UP, d)
        for q in range(2, 7):
            for sd in (1, -1):
                b = P[q]
                tip = b + (S * sd * .9 + d * .5 + UP * -.25) * .24 * (1.25 - t[q] * .6)
                m = b * .55 + tip * .45 + UP * .03
                wd = unit(np.cross(tip - b, UP)) * .02
                K.add('leaf', [b, m + wd, tip, m - wd], [[0, 1, 2, 3]], [(0, 0), (1, 0), (1, 1), (0, 1)])


def star(x, y, z, s=.42):
    """The floor's pinwheel star, inlaid in the linoleum."""
    for i in range(8):
        a = i * math.pi / 4
        if i % 2 == 0:
            pts = [(0, 0), (s * math.cos(a), s * math.sin(a)), (s * .42 * math.cos(a + math.pi / 4), s * .42 * math.sin(a + math.pi / 4))]
        else:
            pts = [(s * .48 * math.cos(a), s * .48 * math.sin(a)), (s * .78 * math.cos(a), s * .78 * math.sin(a)), (s * .62 * math.cos(a + .38), s * .62 * math.sin(a + .38))]
        K.poly('linodark', [(x + p[0], y + .003, z + p[1]) for p in pts])


def band(pts, y, w=.07, closed=False):
    P = [(p[0], y + .003, p[1]) for p in pts]
    K.sweep('linodark', P, [(-w / 2, 0), (w / 2, 0)], closedprof=False, closed=closed)


def figure(c, s):
    """The bronze cherub: a smooth solid from overlapping rounds, turned into a skin."""
    import bpy
    # (from, to, radius at each end), metres, the boy about 0.95 m tall, facing -z, right arm up with the torch
    caps = [
        ((.005, .62, .0), (.0, .52, .0), .098, .096), ((-.045, .64, -.015), (.05, .65, -.01), .070, .070),                   # chest, shoulders
        ((.0, .52, .0), (.0, .45, -.012), .098, .112), ((.0, .45, -.012), (.005, .38, .0), .112, .108),                       # the round belly, the hips
        ((-.045, .375, .045), (.05, .375, .045), .080, .080),                                                                 # behind
        ((-.055, .35, .0), (-.080, .22, -.025), .084, .064), ((-.080, .22, -.025), (-.075, .13, -.005), .060, .056), ((-.075, .13, -.005), (-.070, .035, .02), .056, .034), ((-.070, .028, .015), (-.075, .016, -.075), .036, .026),
        ((.055, .35, .01), (.095, .23, .035), .084, .062), ((.095, .23, .035), (.10, .15, .10), .058, .054), ((.10, .15, .10), (.10, .06, .165), .052, .032), ((.10, .05, .165), (.115, .018, .10), .033, .026),
        ((.09, .67, .0), (.17, .755, -.02), .058, .050), ((.17, .755, -.02), (.165, .80, -.035), .050, .046), ((.165, .80, -.035), (.12, .94, -.08), .046, .031), ((.12, .94, -.08), (.10, .985, -.088), .032, .032),   # raised arm
        ((-.085, .655, -.005), (-.15, .56, -.045), .056, .047), ((-.15, .56, -.045), (-.05, .525, -.135), .046, .031), ((-.05, .525, -.135), (-.015, .53, -.160), .034, .030),
        ((.0, .68, -.005), (-.008, .76, -.018), .052, .046),
        ((-.015, .86, -.015), (-.018, .87, -.02), .098, .098), ((-.02, .81, -.06), (-.02, .835, -.065), .066, .070),           # head
        ((-.052, .805, -.095), (-.052, .802, -.098), .032, .03), ((.014, .805, -.095), (.014, .802, -.098), .032, .03),         # cheeks
    ]
    face = [((-.02, .832, -.134), (-.02, .820, -.146), .010, .014), ((-.02, .775, -.108), (-.02, .772, -.112), .022, .020),
            ((-.040, .797, -.132), (.0, .797, -.132), .009, .009), ((-.055, .862, -.118), (.015, .862, -.118), .013, .013)]
    nbody = len(caps)
    caps += face
    rng = np.random.default_rng(4)
    for i in range(80):   # curls
        th, ph = rng.uniform(0, 2 * math.pi), rng.uniform(-.25, 1.5)
        d = A(math.cos(ph) * math.cos(th), math.sin(ph), math.cos(ph) * math.sin(th))
        if d[2] < -.40 and d[1] < .42:
            continue
        p = A(-.018, .868, -.018) + d * rng.uniform(.098, .112)
        r_ = rng.uniform(.018, .030)
        q_ = p + unit(np.cross(d, A(*rng.normal(size=3)))) * .022
        caps.append((p, q_, r_, r_ * .7))
    drape = []
    for i in range(44):   # the cloth about the hips, in folds, its end blown back
        t = i / 43
        a = t * 5.9 - .6
        f_ = 1 + .10 * math.sin(a * 9)
        p = A((.118 * f_) * math.cos(a), .385 + .045 * math.sin(a + .8), .015 + .118 * f_ * math.sin(a))
        drape.append((p, p + A(.012 * math.cos(a), -.10 - .035 * math.sin(a * 3), .012 * math.sin(a)), .020, .011))
    for i in range(14):
        t = i / 13
        p = A(.085 + .07 * t, .41 - .06 * t + .02 * math.sin(t * 8), .11 + .15 * t)
        drape.append((p, p + A(.012, -.12 - .05 * math.sin(t * 7), .03), .024 - .010 * t, .010))
    caps += drape
    g = np.mgrid[-.32:.34:.0115, -.03:1.12:.0115, -.28:.36:.0115]
    Q = np.stack(g, -1)
    D = np.full(Q.shape[:3], 9.)
    for i_, (a, b, r0, r1) in enumerate(caps):
        kk = .050 if i_ < nbody else .014 if i_ < nbody + 4 else .012
        a, b = np.asarray(a, float), np.asarray(b, float)
        ab = b - a
        t = np.clip(((Q - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
        d = np.linalg.norm(Q - a - t[..., None] * ab, axis=-1) - (r0 + (r1 - r0) * t)
        h = np.clip(kk - np.abs(D - d), 0, None) / kk
        D = np.minimum(D, d) - h * h * kk / 4
    V, F = surface(D, g[:, 0, 0, 0], .0115)
    c = A(*c)
    K.add('bronze', V * s + c, F, flip=True)
    # wings
    for sd in (1, -1):
        for q in range(6):
            t = np.linspace(0, 1, 6)
            ang = .25 + q * .17
            base = A(sd * .05, .64, .085)
            tip = base + A(sd * (.10 + .15 * math.cos(ang)), .10 + .16 * math.sin(1.4 - ang), .06 + .05 * math.cos(ang))
            P = base + (tip - base) * t[:, None] + A(0, .04, .02) * np.sin(t * math.pi)[:, None]
            K.tube('bronze', P * s + c, .026 * s * (1.05 - t * .75), 5, cap=True)
    # the horn torch, its cup and the glass flame
    horn = [(-.02, .50, -.17), (-.01, .56, -.185), (.03, .66, -.17), (.07, .78, -.13), (.095, .92, -.095), (.105, 1.06, -.085), (.105, 1.10, -.085)]
    K.tube('bronze', np.array(resample(horn, .03)) * s + c, np.linspace(.014, .030, len(resample(horn, .03))) * s, 8)
    top = A(.105, 1.10, -.085) * s + c
    K.lathe('bronze', [(.02 * s, 0), (.05 * s, .02 * s), (.085 * s, .05 * s), (.098 * s, .085 * s), (.09 * s, .10 * s), (.06 * s, .105 * s)], top, 14)
    n, m = 36, 12
    th = np.linspace(0, 2 * math.pi, n + 1)
    pr = [(.060, .10), (.088, .12), (.108, .155), (.116, .195), (.112, .24), (.098, .285), (.078, .325), (.056, .36), (.034, .39), (.016, .415), (.002, .43)]
    rib = lambda r, y, a: r * (1 + .10 * math.cos(6 * a) * min(1, r / .06))
    V = np.array([[(rib(r, y, a) * math.cos(a + y * 3.2), y, rib(r, y, a) * math.sin(a + y * 3.2)) for a in th] for r, y in pr])
    K.add('flame', V * s + top, gridfaces(len(pr), n + 1), np.stack(np.meshgrid(th / (2 * math.pi) * 6, np.linspace(0, 1, len(pr))), -1))
    K.lathe('bronze', [(.0, 0), (.19 * s, 0), (.19 * s, .015 * s), (.16 * s, .03 * s), (.12 * s, .05 * s), (.0, .055 * s)], c - UP * .02, 16)
    for i in range(16):
        a = i * .9
        K.blob('bronze', c + A(math.cos(a) * .13 * s, .015, math.sin(a) * .13 * s), (.035 * s, .022 * s, .03 * s), 5, 3)
    return top + UP * .25


def surface(D, xs, step):
    """The zero level of a distance field as a mesh (surface nets)."""
    I = D < 0
    nx, ny, nz = D.shape
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    c = np.stack([I[i:nx - 1 + i, j:ny - 1 + j, k:nz - 1 + k] for i, j, k in corners], -1).sum(-1)
    cell = (c > 0) & (c < 8)
    idx = np.full(cell.shape, -1)
    ids = np.argwhere(cell)
    idx[tuple(ids.T)] = np.arange(len(ids))
    acc = np.zeros((len(ids), 3)); cnt = np.zeros(len(ids))
    edges = [(a, b) for a in range(8) for b in range(a + 1, 8) if sum(abs(np.array(corners[a]) - corners[b])) == 1]
    for a, b in edges:
        ca, cb = np.array(corners[a]), np.array(corners[b])
        da = D[tuple((ids + ca).T)]; db = D[tuple((ids + cb).T)]
        x = (da < 0) != (db < 0)
        t = np.where(x, da / np.where(da == db, 1, da - db), 0)
        acc += np.where(x[:, None], ca + t[:, None] * (cb - ca), 0); cnt += x
    org = np.array([xs[0], -.03, -.28])
    V = (ids + acc / cnt[:, None]) * step + org
    F = []
    for ax in range(3):
        o = [0, 0, 0]; o[ax] = 1
        a = I[:-1 if ax == 0 else None, :-1 if ax == 1 else None, :-1 if ax == 2 else None]
        b = I[o[0]:, o[1]:, o[2]:]
        p = np.argwhere(a != b)
        u, v = [(1, 2), (2, 0), (0, 1)][ax]
        p = p[(p[:, u] > 0) & (p[:, v] > 0) & (p[:, u] < D.shape[u] - 1) & (p[:, v] < D.shape[v] - 1)]
        du = np.zeros(3, int); du[u] = 1
        dv = np.zeros(3, int); dv[v] = 1
        q = np.stack([idx[tuple((p - du - dv).T)], idx[tuple((p - dv).T)], idx[tuple(p.T)], idx[tuple((p - du).T)]], 1)
        s = a[tuple(p.T)]
        F.append(np.where(s[:, None], q[:, ::-1], q))
    return V, np.vstack(F)


def in_well(p):
    x, z = p
    if abs(x) >= WELL or z > 0:
        return False
    return z > WELL_AFT or (x / WELL) ** 2 + ((z - WELL_AFT) / WELL_R) ** 2 < 1


def well_path(y, n=24):
    p = [(WELL, y, -LAND), (WELL, y, WELL_AFT)]
    p = [tuple(q) for q in resample(p, .4)]
    for t in np.linspace(0, math.pi, n)[1:-1]:
        p.append((WELL * math.cos(t), y, WELL_AFT - WELL_R * math.sin(t)))
    p += [tuple(q) for q in resample([(-WELL, y, WELL_AFT), (-WELL, y, -LAND)], .4)]
    return np.array(p)


def beam(p0, p1, w, h):
    """A plaster ceiling beam along its foot's middle line, with a small moulding either side where it meets the ceiling."""
    pr = [(-w - .05, h), (-w - .05, h - .02), (-w - .02, h - .045), (-w, h - .05), (-w, .025), (-w + .015, .012), (-w + .03, 0), (w - .03, 0), (w - .015, .012), (w, .025), (w, h - .05), (w + .02, h - .045), (w + .05, h - .02), (w + .05, h)]
    K.sweep('cream', resample([p0, p1], .6), pr, sharp=50)


def build():
    yl, r, pz = flight(0, HB, True)
    flight(-HA, HA, False)
    top = figure((0, 1.14, pz), 1.0)

    # ---- floors
    c = np.array([0., -4.])
    inn, out = rays(hit_shape(in_well, c), c)
    fan(inn, out, HB, 'lino')
    c2 = np.array([0., -2.2])
    inA = lambda p: abs(p[0]) < WELL and -4.35 < p[1] < 0
    ia, oa = rays(hit_shape(inA, c2), c2)
    fan(ia, oa, 0, 'lino')
    K.rect('lino', (-RX, -HA, -RZ), (0, 0, RZ), (2 * RX, 0, 0), .5)
    # the undersides
    fan(inn, out, HB - .32, 'cream', up=False)
    fan(ia, oa, -.30, 'cream', up=False)

    # ---- the Boat Deck well's edge, and the balustrade on it
    P = well_path(HB)
    fascia = [(.10, .0), (-.06, .0), (-.06, -.03), (-.085, -.05), (-.06, -.08), (-.05, -.20)] + arc(-.05, -.32, .12, 90, 215, 8)[0:] + [(-.10, -.40), (-.10, -.44), (.10, -.44)]
    K.sweep('oak', P, [(-a, b) for a, b in fascia], sharp=45)
    q = P.copy()
    T = np.gradient(q, axis=0); S = unit(np.cross(UP, unit(T)))
    for m, (o, y0, y1) in (('carverail', (.112, -.52, -.40)),):
        l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
        for sg in (1,):
            V = np.stack([q + S * o * sg + UP * y0, q + S * o * sg + UP * y1], 1)
            K.add(m, V, gridfaces(len(q), 2), np.stack(np.broadcast_arrays(l[:, None] / .7, np.array([[0., 1.]])), -1), flip=True)
    K.sweep('oak', P, [(-.02, -.54), (.12, -.54), (.12, -.515), (.14, -.53), (.14, -.56), (-.02, -.56)], sharp=30)
    side = lambda s: [(s * WELL, HB, z) for z in np.linspace(-LAND, WELL_AFT, 12)]
    for s in (1, -1):
        p = np.array(side(s))
        balustrade(p if s > 0 else p[::-1], 3, ends=(.16, .16))
        for z in (-LAND, (WELL_AFT - LAND) / 2, WELL_AFT):
            K.box('oak', (s * WELL - .13, HB, z - .13), (s * WELL + .13, HB + .98, z + .13))
            column(s * WELL, HB + 1.0, CEIL - .16, z, .098)
            for nx in (1, -1):
                carve((s * WELL + nx * .134, HB + .50, z), (nx, 0, 0), .10, .56)
        newel(s * (WELL - .24), HB, WELL_AFT - .26, .24, 1.06)
        # columns under that edge, on A Deck and on B
        for yb, yt, zs in ((.0, HB - .56, (-LAND - .2, -4.55, WELL_AFT)), (-HA, -.30, (-4.6,))):
            for z in zs:
                x = s * (WELL + .16)
                K.box('oak', (x - .17, yb, z - .17), (x + .17, yb + .98, z + .17))
                K.box('oak', (x - .20, yb, z - .20), (x + .20, yb + .12, z + .20))
                K.box('oak', (x - .20, yb + .92, z - .20), (x + .20, yb + 1.0, z + .20))
                for nx in (1, -1):
                    carve((x + nx * .174, yb + .53, z), (nx, 0, 0), .13, .66)
                carve((x, yb + .53, z - .174), (0, 0, -1), .13, .66)
                column(x, yb + 1.03, yt, z, .105)
        # the A Deck guard, beside the stairs
        p = np.array([(s * WELL, 0, z) for z in np.linspace(-LAND, -4.35, 8)])
        balustrade(p if s > 0 else p[::-1], 2, ends=(.10, .2))
        p = np.array([(s * 3.02, 0, -4.72), (s * WELL, 0, -4.62)])
    t = np.linspace(.10, math.pi - .10, 40)
    p = np.stack([WELL * np.cos(t), 0 * t + HB, WELL_AFT - WELL_R * np.sin(t)], 1)
    balustrade(p, 3, ends=(.12, .12))
    # A Deck's well edge
    K.sweep('oak', [(WELL, 0, 0), (WELL, 0, -4.35), (-WELL, 0, -4.35), (-WELL, 0, 0)], [(.0, 0), (.0, -.30), (.03, -.30), (.05, -.2), (.03, -.06), (.06, -.03), (.06, 0)], sharp=45)

    # ---- walls. The forward bulkhead, with the clock's bay
    yl0 = yl
    for s in (1, -1):
        u = (s, 0, 0)
        # above the side flights
        wall((s * .95, 0, 0), u, (0, 0, -1), WELL - .95, yl0 - .0, CEIL, [.9, 1.2], dado=.001, skip=(0, 1))
        # raked dado beside the flight, level either side
        e0, e1 = TOP + .05, WELL
        a, b = A(s * e0, yl0 + .95, -.02), A(s * e1, HB + .95, -.02)
        path = [A(s * .95, yl0 + .95, -.02), a, b, A(s * (WELL + .02), HB + .95, -.02)]
        for dy, h, d in ((0, .06, .035), (-.80, .14, .03)):
            for p0, p1 in zip(path[:-1], path[1:]):
                d0 = unit(p1 - p0)
                K.obox('oak', (p0 + p1) / 2 + UP * dy, (np.linalg.norm(p1 - p0) / 2 + .015, h / 2, d), (d0, unit(np.cross(A(0, 0, 1), d0)), A(0, 0, 1)), grain=0)
        # a sheared panel under it and a tall one over it
        for lo, hi in ((.20, .80), (1.12, None)):
            xs = (TOP + .32, WELL - .16)
            q = []
            for x in xs:
                t = (x - e0) / (e1 - e0)
                q.append((x, yl0 + t * (HB - yl0)))
            pts = [A(s * q[0][0], q[0][1] + lo, -.004), A(s * q[1][0], q[1][1] + lo, -.004)]
            pts += [A(s * q[1][0], q[1][1] + hi, -.004), A(s * q[0][0], q[0][1] + hi, -.004)] if hi else [A(s * q[1][0], CEIL - .42, -.004), A(s * q[0][0], CEIL - .42, -.004)]
            pts = np.array(pts)
            nrm = A(0, 0, -1)
            if np.dot(np.cross(pts[1] - pts[0], pts[2] - pts[0]), nrm) < 0:
                pts = pts[::-1]
            ring_('oak', pts, nrm, [(-.022, 0), (-.018, .016), (-.004, .024), (.012, .014), (.02, 0)])
        # beyond the well, Boat Deck and A Deck and B Deck
        wall((s * WELL, 0, 0), u, (0, 0, -1), RX - WELL, HB, CEIL, [1, 1.1, 1.1])
        wall((s * WELL, 0, 0), u, (0, 0, -1), RX - WELL, 0, HB - .32, [1, 1.1, 1.1])
        wall((s * WELL, 0, 0), u, (0, 0, -1), RX - WELL, -HA, -.30, [1, 1.1, 1.1])
        wall((0, 0, 0), u, (0, 0, -1), WELL, -HA, yl0 - .30, [1, 1])
        # pilasters beside the clock
        for x, w in ((1.02, .12), (1.30, .10)):
            K.obox('oak', (s * x, (yl0 + CEIL) / 2, -.03), (w, (CEIL - yl0) / 2, .04), (A(1, 0, 0), UP, A(0, 0, 1)))
            K.obox('oak', (s * x, yl0 + .95, -.04), (w + .02, .05, .06), (A(1, 0, 0), UP, A(0, 0, 1)), grain=0)
            K.obox('oak', (s * x, CEIL - .38, -.04), (w + .02, .04, .06), (A(1, 0, 0), UP, A(0, 0, 1)), grain=0)
        # the hall's sides: windows on the Boat Deck, panels below
        W = 5
        wall((s * RX, 0, -RZ), (0, 0, 1), (-s, 0, 0), RZ, HB, CEIL, [1] * W, skip=(0, 2, 4))
        for i in (0, 2, 4):
            z = -RZ + RZ * (i + .5) / W
            window((s * RX - s * .004, HB + .62, z), (0, 0, 1), (-s, 0, 0), .86, 1.62)
        wall((s * RX, 0, -RZ), (0, 0, 1), (-s, 0, 0), RZ, 0, HB - .32, [1] * W, skip=(1, 3))
        for i in (1, 3):
            z = -RZ + RZ * (i + .5) / W
            window((s * RX - s * .004, .75, z), (0, 0, 1), (-s, 0, 0), 1.0, 1.45, arched=False, mat='window2')
        wall((s * RX, 0, -RZ), (0, 0, 1), (-s, 0, 0), RZ, -HA, -.30, [1] * W)
        # doors out of the hall, forward at each side of the stairs, and aft
        for y0, h in ((HB, 2.1), (0, 2.1)):
            door(s * 5.9, y0, 0, (0, 0, -1), h)
            door(s * 4.3, y0, -RZ, (0, 0, 1), h)
        door(s * 5.9, -HA, 0, (0, 0, -1), 2.05)
    wall((-.95, 0, 0), (1, 0, 0), (0, 0, -1), 1.9, yl0, CEIL, [1], dado=.001, skip=(0,))
    panel((0, yl0 + .46, -.004), (1, 0, 0), UP, (0, 0, -1), .62, .28)
    K.obox('oak', (0, yl0 + .88, -.06), (.92, .05, .07), (A(1, 0, 0), UP, A(0, 0, 1)), grain=0)
    K.obox('oak', (0, yl0 + .08, -.02), (.92, .08, .03), (A(1, 0, 0), UP, A(0, 0, 1)), grain=0)
    clock(yl0 + .93, CEIL - .13)
    for y0, y1 in ((HB, CEIL), (0, HB - .32), (-HA, -.30)):
        wall((-RX, 0, -RZ), (1, 0, 0), (0, 0, 1), 2 * RX, y0, y1, [1, 1.2, 1, 1.2, 1, 1.2, 1, 1.2, 1])

    # ---- ceilings
    for y, x0s in ((HB - .32, None), (-.30, None)):
        for x in (-7.2, -5.8, -4.4, 4.4, 5.8, 7.2):
            K.box('cream', (x - .08, y - .12, -RZ), (x + .08, y, 0), skip='y+', du=.6)
        for z in (-8.2, -9.6):
            K.box('cream', (-RX, y - .10, z - .07), (RX, y, z + .07), skip='y+', du=.6)
    cd = np.array([0., DZ])
    inD = lambda p: (p[0] / DA) ** 2 + ((p[1] - DZ) / DB) ** 2 < 1
    ii, oo = rays(hit_shape(inD, cd), cd)
    fan(ii, oo, CEIL, 'cream', up=False, steps=13)
    for x in (-7.4, -6.0, -4.6, 4.6, 6.0, 7.4):
        beam((x, CEIL - .16, -RZ), (x, CEIL - .16, 0), .09, .16)
    for s in (1, -1):
        K.box('oak', (s * WELL - .14, CEIL - .18, -RZ), (s * WELL + .14, CEIL, 0), skip='y+', du=.5)
        for z in (-1.6, -3.9, -6.4, -8.8):
            beam((min(s * (WELL + .14), s * RX), CEIL - .16, z), (max(s * (WELL + .14), s * RX), CEIL - .16, z), .09, .16)
            # a thin moulded panel in each coffer
    K.box('oak', (-WELL, CEIL - .18, -8.75), (WELL, CEIL, -8.47), skip='y+', du=.5)

    # ---- the dome
    th = np.linspace(0, 2 * math.pi, 97)
    def loop(off, y):
        return np.stack([(DA + off) * np.cos(th), 0 * th + y, DZ + (DB + off) * np.sin(th)], 1)
    def ringsheet(mat, prof, vs=None):
        Q = np.stack([loop(o, CEIL + y) for o, y in prof])
        l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(loop(0, 0), axis=0), axis=1))])
        s = np.concatenate([[0], np.cumsum([math.dist(prof[i], prof[i + 1]) for i in range(len(prof) - 1)])])
        U = np.stack(np.broadcast_arrays(l[None], s[:, None]), -1)
        if vs:
            U = np.stack(np.broadcast_arrays(l[None] / vs, (s / s[-1])[:, None]), -1)
        K.add(mat, Q, gridfaces(len(prof), len(th)), U, flip=True)
    ringsheet('oak', [(.16, -.16), (.0, -.16)])
    ringsheet('oak', [(.16, 0), (.16, -.16)])
    ringsheet('carverail', [(.0, -.16), (-.01, -.02)], .7)
    ringsheet('cream', [(-.01, -.02), (-.05, .0), (-.05, .04), (-.02, .06), (-.02, .16), (-.10, .19), (-.14, .21), (-.14, .27), (-.17, .29), (-.17, .33), (-.08, .36)])
    for i in range(128):
        t = 2 * math.pi * i / 128
        p = A((DA - .06) * math.cos(t), CEIL + .135, DZ + (DB - .06) * math.sin(t))
        tg = unit(A(-(DA) * math.sin(t), 0, DB * math.cos(t)))
        K.obox('cream', p, (.045, .035, .04), (tg, UP, np.cross(tg, UP)))
    m = 14
    ph = np.linspace(0, math.pi / 2, m + 1)
    n = 128
    t2 = np.linspace(0, 2 * math.pi, n + 1)
    a0, b0, rise = DA - .08, DB - .08, 1.45
    V = np.zeros((m + 1, n + 1, 3))
    V[..., 0] = a0 * np.cos(ph)[:, None] * np.cos(t2)
    V[..., 1] = CEIL + .36 + rise * np.sin(ph)[:, None]
    V[..., 2] = DZ + b0 * np.cos(ph)[:, None] * np.sin(t2)
    U = np.stack(np.broadcast_arrays(t2[None] / (2 * math.pi) * 8, (ph / (math.pi / 2))[:, None]), -1)
    K.add('dome', V, gridfaces(m + 1, n + 1), U, flip=True)
    for j in range(16):
        t = 2 * math.pi * j / 16
        q = [(a0 * .995 * math.cos(p) * math.cos(t), CEIL + .36 + rise * .99 * math.sin(p), DZ + b0 * .995 * math.cos(p) * math.sin(t)) for p in ph[:-1]]
        K.tube('iron', q, .011, 4)
    # the chandelier in its middle
    yc = CEIL + .36 + rise
    K.rod('gilt', (0, yc, DZ), (0, yc - .95, DZ), .014, 6)
    K.lathe('gilt', [(.02, yc - .04), (.16, yc - .03), (.18, yc)], (0, 0, DZ), 16)
    for rr, yy, nn in ((.42, yc - .95, 12), (.24, yc - .70, 8)):
        tt = np.linspace(0, 2 * math.pi, 28, endpoint=False)
        K.tube('gilt', np.stack([rr * np.cos(tt), 0 * tt + yy, DZ + rr * np.sin(tt)], 1), .014, 5, closed=True)
        for j in range(nn):
            a = 2 * math.pi * j / nn
            q = A(rr * math.cos(a), yy + .02, DZ + rr * math.sin(a))
            K.lathe('flame', [(.02, 0), (.03, .03), (.02, .07), (.002, .10)], q, 7)
        K.lathe('beads', [(.02, yy - .34 * rr / .42), (rr * .45, yy - .28 * rr / .42), (rr * .8, yy - .16 * rr / .42), (rr, yy)], (0, 0, DZ), 24, ucount=24)
        K.lathe('beads', [(rr, yy), (.05, yy + .24)], (0, 0, DZ), 24, ucount=24)

    # ---- lamps
    for x in (-8.0, -6.7, -5.3, -3.9, 3.9, 5.3, 6.7, 8.0):
        for z in (-.85, -2.75, -5.2, -7.6, -9.7):
            lamp(x, CEIL - .0, z, .85)
    for x in (-1.6, 1.6):
        lamp(x, CEIL, -9.6, .85)
    for y in (HB - .32, -.30):
        for x in (-6.5, -5.1, 5.1, 6.5):
            for z in (-1.4, -4.2, -7.0, -8.9):
                lamp(x, y, z, .7)
        for x in (-2.6, 0, 2.6):
            lamp(x, y, -8.9, .7)
        for x in (-2.2, 2.2):
            if y < 0:
                lamp(x, y, -5.3, .7)

    # ---- floor inlay
    for y, hole in ((HB, True), (0, False), (-HA, False)):
        b = .55
        band([(-RX + b, -RZ + b), (RX - b, -RZ + b), (RX - b, -b), (-RX + b, -b)], y, closed=True)
        for x in (-7.2, -5.6, -4.1, 4.1, 5.6, 7.2):
            for z in (-1.4, -3.2, -5.0, -6.8, -8.6):
                star(x, y, z)
        for x in (-2.5, -.85, .85, 2.5):
            star(x, y, -9.0)
            if not hole:
                star(x, y, -7.0)
        if hole:
            w = [(WELL + .35, -.6), (WELL + .35, WELL_AFT)] + [((WELL + .35) * math.cos(t), WELL_AFT - (WELL_R + .35) * math.sin(t)) for t in np.linspace(0, math.pi, 30)] + [(-WELL - .35, -.6)]
            band(w, y)
        else:
            band([(3.9 * s_, -5.0 - .75 * (1 - s_ ** 2)) for s_ in np.linspace(-1, 1, 25)], y)

    # ---- furniture
    for s in (1, -1):
        for z in (-3.2, -7.4):
            settee(s * 8.05, HB, z, -s * math.pi / 2)
        settee(s * 8.05, 0, -2.2, -s * math.pi / 2)
        settee(s * 8.05, 0, -7.4, -s * math.pi / 2)
        settee(s * 2.1, 0, -RZ + .55, 0)
        settee(s * 2.1, -HA, -RZ + .55, 0)
        for y in (HB, 0, -HA):
            palm(s * 8.1, y, -9.9)
        palm(s * 8.1, HB, -.6)
        palm(s * 3.7, 0, -5.6) if False else None

    # ---- walking surfaces (not drawn)
    K.group = 'walk'
    g = .32
    def wfan(inside, cc, y):
        i_, o_ = rays(hit_shape(inside, cc), cc)
        o_ = np.clip(o_, [-RX + g, -RZ + g], [RX - g, -.22])
        i_ = np.clip(i_, [-RX + g, -RZ + g], [RX - g, -.22])
        fan(i_, o_, y, 'walk', steps=2)
    big = lambda p: in_well((p[0] * WELL / (WELL + g), p[1] if p[1] > WELL_AFT else WELL_AFT + (p[1] - WELL_AFT) * WELL_R / (WELL_R + g))) if p[1] < -LAND else abs(p[0]) < WELL
    wfan(big, c, HB)
    wfan(lambda p: (abs(p[0]) < WELL + (g if p[1] < -LAND else 0) and -4.95 < p[1] < 0), c2, 0)
    K.rect('walk', (-RX + g, -HA, -RZ + g), (0, 0, RZ - 4.95 - g), (2 * RX - 2 * g, 0, 0))
    for s in (1, -1):
        K.rect('walk', (min(s * 3.6, s * (RX - g)), -HA, -4.95), (0, 0, 4.7), (RX - g - 3.6, 0, 0))
    for y0, H in ((0, HB), (-HA, HA)):
        rr = H / (MAIN + SIDE)
        ly = y0 + MAIN * rr
        K.rect('walk', (-WELL, ly, -LAND + .2), (0, 0, LAND - .4), (2 * WELL, 0, 0)) if False else K.rect('walk', (-TOP, ly, -LAND), (0, 0, LAND - .25), (2 * TOP, 0, 0))
        for s in (1, -1):
            # the bottom step and landing, then each tread, either side of the middle rail
            for i in range(1, MAIN):
                t = (MAIN - i) / (MAIN - 1)
                w = flank(t) - .2
                z1 = -LAND - (MAIN - i - 1) * GO
                z0 = z1 - GO - (.45 if i == 1 else 0)
                a, b = sorted((s * .2, s * w))
                K.rect('walk', (a, y0 + i * rr, z0), (0, 0, z1 - z0), (b - a, 0, 0))
            for j in range(1, SIDE):
                a, b = sorted((s * (TOP + (j - 1) * GOS), s * (TOP + j * GOS)))
                K.rect('walk', (a, ly + j * rr, -LAND + .2), (0, 0, LAND - .45), (b - a, 0, 0))
            a, b = sorted((s * .55, s * 2.6))
            K.rect('walk', (a, y0, -5.6), (0, 0, .75), (b - a, 0, 0))
    K.group = 'all'
    return top, yl


def door(x, y0, z, n, h, w=.86):
    n = A(*n)
    c = A(x, y0 + h / 2, z) + n * .03
    K.obox('oak', c, (w, h / 2, .03), (A(1, 0, 0), UP, n))
    for s in (-1, 1):
        cc = c + A(s * w / 2, 0, 0) + n * .032
        panel(cc + UP * h * .17, (1, 0, 0), UP, n, w / 2 - .10, h * .26)
        panel(cc - UP * h * .31, (1, 0, 0), UP, n, w / 2 - .10, h * .12, field=False)
        K.blob('brass', cc + A(-s * (w / 2 - .06), -.02, 0) + n * .03, .025, 8, 5)
    frame(c + n * .0, (1, 0, 0), UP, n, w + .04, h / 2 + .04, prof=[(-.02, 0), (0, .06), (.06, .07), (.10, .04), (.11, -.03)])
    K.obox('oak', c + A(0, h / 2 + .16, 0), (w + .16, .05, .09), (A(1, 0, 0), UP, n), grain=0)


def clock(y0, y1):
    """Honour and Glory crowning Time: the photographed panel, with its depth read from the photograph (textures.py)."""
    h = np.load(os.path.join(HERE, 'data', 'clock_height.npy'))
    ny, nx = h.shape
    W = .92
    xs = np.linspace(W, -W, nx)
    ys = np.linspace(y1, y0, ny)
    V = np.zeros((ny, nx, 3))
    V[..., 0] = xs[None]
    V[..., 1] = ys[:, None]
    V[..., 2] = -.02 - h
    U = np.stack(np.meshgrid(np.linspace(0, 1, nx), np.linspace(1, 0, ny)), -1)
    # seen from -z looking forward, starboard (+x) is on the right: u runs left (-x) to right
    U[..., 0] = 1 - U[..., 0]
    K.add('clock', V, gridfaces(ny, nx), U, flip=False)


MATS = {
    'oak': dict(color=(.30, .165, .075)), 'carverail': dict(color=(.26, .14, .06)), 'carve': dict(color=(.2, .11, .05)), 'clock': dict(color=(.30, .165, .075)),
    'tread': dict(color=(.55, .47, .33)), 'brass': dict(color=(.5, .36, .14)), 'lino': dict(color=(.66, .60, .47)), 'linodark': dict(color=(.05, .045, .04)),
    'cream': dict(color=(.78, .74, .65)), 'iron': dict(color=(.015, .015, .015)), 'gilt': dict(color=(.6, .42, .13)), 'medal': dict(color=(.5, .35, .12)),
    'dome': dict(color=(.8, .78, .7), emit=(1, .90, .74, 1.5)), 'window': dict(color=(.02, .03, .05)), 'window2': dict(color=(.02, .03, .05)),
    'beads': dict(color=(.8, .7, .5), emit=(1, .82, .55, 11)), 'flame': dict(color=(1, .9, .7), emit=(1, .78, .5, 18)), 'bronze': dict(color=(.06, .035, .02)),
    'cloth': dict(color=(.03, .06, .13)), 'pot': dict(color=(.5, .5, .5)), 'leaf': dict(color=(.03, .08, .02)), 'walk': dict(color=(0, 0, 0)),
}


def main():
    out = sys.argv[sys.argv.index('--') + 1]
    samples = int(sys.argv[sys.argv.index('--') + 2]) if len(sys.argv) > sys.argv.index('--') + 2 else 96
    build()
    print('triangles', K.tris())
    for (g, m), ps in sorted(K.parts.items(), key=lambda kv: -sum(len(p[1]) for p in kv[1])):
        print('  ', g, m, sum(len(p[1]) for p in ps))
    import bpy
    walk = {k: K.parts.pop(k) for k in list(K.parts) if k[0] == 'walk'}
    objs = to_blender(K, MATS)
    col = bake_vertices(objs, 'DIFFUSE', samples)
    hid = covered(objs)
    lit = [v.mean(1) for n, v in col.items() if n.split('.')[1] in ('oak', 'lino', 'cream', 'tread', 'clock')]
    allc = np.concatenate(lit)
    k = np.percentile(allc, 88)
    print('irradiance: 20%% %.3f, median %.3f, 88%% %.3f, max %.3f' % (np.percentile(allc, 20), np.median(allc), k, allc.max()))
    for ob in objs:
        m = ob.name.split('.')[1]
        fine = m in ('iron', 'gilt', 'medal', 'bronze', 'leaf', 'beads')
        c = smooth_colors(ob, fill_buried(ob, col[ob.name], k * (.004 if fine else .012), None if fine else hid[ob.name]), 1 if fine else 2) / k
        # below A Deck's floor, and off under the galleries, the photographs' eye would have opened: so does this
        co = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        x_, y_ = np.abs(co[:, 0]), co[:, 2]
        c = c * (1 + 1.1 * np.clip((-.1 - y_) / .3, 0, 1) + .6 * np.clip((x_ - 3.9) / 1.2, 0, 1) * ((y_ > -.1) & (y_ < HB - .25)))[:, None]
        # a soft shoulder, then the square root the app undoes: dark corners keep their steps in 8 bits
        c = 1.25 * c / (1 + .25 * c)
        set_colors(ob, np.sqrt(np.clip(c, 0, 1)))
    K.parts = walk
    # the walking surfaces, added to the same file
    for (g, m), ps in walk.items():
        o = 0; Vs = []; Fs = []
        for V, F, U in ps:
            Vs.append(V); Fs.append(F + o); o += len(V)
        V = np.vstack(Vs); F = np.vstack(Fs)
        me = bpy.data.meshes.new('walk'); me.from_pydata(np.stack([-V[:, 0], -V[:, 2], V[:, 1]], 1).tolist(), [], F[:, ::-1].tolist())
        ob = bpy.data.objects.new('walk', me); bpy.context.scene.collection.objects.link(ob)
        me.materials.append(bpy.data.materials.new('walk'))
    export(out)


if __name__ == '__main__':
    main()

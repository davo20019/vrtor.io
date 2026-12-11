"""RMS Titanic as she was on 14 April 1912: the whole ship, real size.

  blender -b --factory-startup --python ship.py -- <out.glb> [samples]

Sizes and where they come from: spec.md. x to starboard, y up from the waterline, z to the bow (the stem is z = 134.53).
Vertex colours: rgb = the lamps' light at night, alpha = how open to the sky a point is (for daylight).
"""
import math
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import covered, A, Kit, UP, arc, bake_vertices, export, fill_buried, gridfaces, resample, set_colors, smooth_colors, to_blender, unit  # noqa: E402

K = Kit()
L2 = 134.53                                   # half the length overall (882 ft 9 in)
BEAM = 14.1
KEEL = -10.5
BOAT, AD, BD, CD, DD = 19.0, 16.1, 13.35, 10.6, 7.4
S = lambda s: L2 - s                          # metres from the stem -> z
BP = lambda xp: S(57.9) - (2955 - xp) / 18.4  # the 1911 boat-deck plan's pixels -> z
XP = lambda yp: (yp - 350) * .0514            # and -> x
FOC, BRK = S(39.4), S(57.9)                   # forecastle's after end; superstructure's front on the bridge
HFRONT = S(55.5)                              # the B-deck front
AFT_BOAT, AFT_A, AFT_B = S(216.6), S(218.4), S(219.8)
POOP = S(236)
rng = np.random.default_rng(1912)


def sheer(z):
    t = np.asarray(z, float) / L2
    return np.where(t > 0, 2.6 * t ** 2, 1.2 * np.abs(t) ** 3)


def stem(y):
    y = np.asarray(y, float)
    return 133.9 + .65 * np.clip((y + 2) / 18, -.2, 1) - 7.0 * np.clip((-6.2 - y) / 4.3, 0, 1) ** 2.2


def stern(y):
    y = np.asarray(y, float)
    return -np.interp(y, [-10.5, -8, 3.5, 6.0, 7.4, 8.6, 10.3, 14.6], [120.5, 122.6, 123.4, 124.0, 126.0, 129.6, 132.2, 134.5])


def half(z, y):
    """Half the hull's width at z along and y up."""
    z, y = np.broadcast_arrays(np.asarray(z, float), np.asarray(y, float))
    Lf = np.interp(y, [-10.5, -4, 0, 8, 16], [112, 102, 94, 72, 58])
    nf = np.interp(y, [-10.5, 0, 16], [1.55, 1.65, 2.1])
    uf = np.clip((stem(y) - z) / Lf, 0, 1)
    ff = 1 - (1 - uf) ** nf
    La = np.interp(y, [-10.5, -4, 0, 6, 9, 15], [96, 88, 78, 56, 44, 36])
    na = np.interp(y, [-10.5, -4, 0, 6, 9, 15], [1.35, 1.6, 1.9, 2.3, 2.5, 2.7])
    ua = np.clip((z - stern(y)) / La, 0, 1)
    fa = 1 - (1 - ua) ** na
    fa = np.where(y > 8, np.maximum(fa, np.sqrt(np.clip(1 - (1 - np.clip(ua * 2.1, 0, 1)) ** 2, 0, 1)) * np.interp(y, [8, 11], [0, .55])), fa)
    bil = np.clip((-6.6 - y) / 3.9, 0, 1)
    fb = .70 + .30 * np.sqrt(np.clip(1 - bil ** 2, 0, 1))
    return BEAM * ff * fa * fb


def deck_y(d):
    return lambda z: d + sheer(z)


BLACK = lambda z: CD - .25 + sheer(z)         # where the black paint ends


def shell_top(z):
    """The top of the plated side: the forecastle and poop decks, the bulwarks of the wells, B Deck amidships."""
    b, c = BD + sheer(z), CD + sheer(z)
    if z > FOC or POOP > z:
        return b + .08
    if z > HFRONT or z < AFT_B:
        return c + 1.15
    return b


# ---------------------------------------------------------------- hull

def stations():
    z = np.concatenate([np.linspace(-134.45, -116, 26), np.linspace(-114, 90, 70), np.linspace(91, 125, 28), np.linspace(126, 134.5, 16)])
    cuts = []
    for c in (FOC, HFRONT, AFT_B, POOP):
        cuts += [c - .02, c + .02]
    return np.unique(np.concatenate([z, cuts]))


def hull():
    Z = stations()
    for side in (1, -1):
        def strip(mat, lo, hi, n, power=1.0, uv=True):
            rows = []
            for z in Z:
                a, b = lo(z), hi(z)
                y = a + (b - a) * np.linspace(0, 1, n) ** power
                # past the end of the hull at this height: gather on the stem or stern line
                zz = np.clip(z, stern(y), stem(y))
                x = half(zz, y) * side
                rows.append(np.stack([x, y, zz], 1))
            P = np.array(rows)
            U = np.stack([P[..., 2] / 9.0, P[..., 1] / 3.6], -1)
            K.add(mat, P, gridfaces(*P.shape[:2]), U, flip=side > 0)
        strip('red', lambda z: KEEL, lambda z: .25, 15, 1.0)
        strip('black', lambda z: .25, BLACK, 12)
        strip('gold', BLACK, lambda z: BLACK(z) + .13, 2)
        strip('white', lambda z: BLACK(z) + .13, lambda z: shell_top(z), 4)
        # inside of the bulwarks
        for z0, z1, d in ((FOC, 134.2, BD), (HFRONT, FOC, CD), (POOP, AFT_B, CD)):
            zz = np.linspace(z0 + .05, z1 - .05, 24)
            zz = [z for z in zz if shell_top(z) - d - sheer(z) > .2]
            if len(zz) < 2:
                continue
            P = np.array([[(side * max(0, half(z, y) - .06), y, z) for y in (d + float(sheer(z)), shell_top(z))] for z in zz])
            K.sheet('white', P, flip=side < 0)
            K.sweep('teak', [(side * half(z, shell_top(z)), shell_top(z), z) for z in zz], [(-.09, 0), (.09, 0), (.09, .06), (-.09, .06)])
    # the flat of the bottom
    zz = np.linspace(-120, 126, 60)
    P = np.array([[(s * half(z, KEEL), KEEL, z) for s in (-1, 0, 1)] for z in zz])
    K.sheet('red', P, flip=True)
    # bilge keels
    for side in (1, -1):
        zz = np.linspace(-42, 42, 14)
        K.sheet('red', np.array([[(side * half(z, -8.6), -8.6, z), (side * (half(z, -8.6) + .45), -9.0, z)] for z in zz]))
        K.sheet('red', np.array([[(side * half(z, -8.6), -8.6, z), (side * (half(z, -8.6) + .45), -9.0, z)] for z in zz]), flip=True)
    # break bulkheads of the forecastle, the poop and the wells
    for z, y0, y1, f in ((FOC, CD, BD, -1), (POOP, CD, BD, 1), (HFRONT, CD, BD, 1), (AFT_B, CD, BD, -1)):
        yy = y0 + float(sheer(z)), y1 + float(sheer(z))
        w = float(half(z, yy[0]))
        K.rect('white', (-w if f > 0 else w, yy[0], z), (2 * w * f, 0, 0), (0, yy[1] - yy[0], 0), 1.2)
        for x in np.arange(-w + 2, w - 1.5, 2.6):
            port(A(x, yy[0] + 1.75, z + .02 * f), A(0, 0, f), lit=rng.random() < .5, r=.17)
        for x in (-w * .55, w * .55):
            door(A(x, yy[0], z + .02 * f), A(0, 0, f))


def skin(z, y, side, out=.03):
    """A point on the hull and the way it faces."""
    e = .05
    p = A(side * half(z, y), y, z)
    dz = A(side * (half(z + e, y) - half(z - e, y)), 0, 2 * e)
    dy = A(side * (half(z, y + e) - half(z, y - e)), 2 * e, 0)
    n = unit(np.cross(dy, dz))
    if n[0] * side < 0:
        n = -n
    return p + n * out, n


def port(c, n, r=.16, lit=False, rim=True):
    n = unit(n)
    u = unit(np.cross(UP, n)); v = np.cross(n, u)
    t = np.linspace(0, 2 * math.pi, 8, endpoint=False) + math.pi / 8
    P = c + r * (np.cos(t)[:, None] * u + np.sin(t)[:, None] * v)
    if lit:
        GLOW.append((*(c + n * .08), .5))
    f = np.dot(np.cross(P[1] - P[0], P[2] - P[0]), n) < 0
    K.add('lit' if lit else 'glass', P, [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 6], [0, 6, 7]], [(.5 + .3 * math.cos(a), .5 + .3 * math.sin(a)) for a in t], flip=f)
    if rim:
        Q = c + n * .02 + (r * 1.28) * (np.cos(t)[:, None] * u + np.sin(t)[:, None] * v)
        V = np.vstack([P + n * .025, Q - n * .02])
        K.add('brass', V, [[i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i] for i in range(8)], None, flip=not f)


def ports():
    rows = [(CD + 1.75, -118, 92, .62), (DD + 1.75, -122, 112, .55), (4.65 + 1.6, -112, 116, .45), (2.6, -60, 84, .30)]
    for y0, za, zb, p in rows:
        z = za
        while z < zb:
            z += rng.choice([1.15, 1.9, 2.4, 2.4, 3.1])
            if rng.random() < .10:
                z += 2.5
            for side in (1, -1):
                if rng.random() < .05:
                    continue
                y = y0 + float(sheer(z))
                if z > stem(y) - 4 or z < stern(y) + 3:
                    continue
                c, n = skin(z, y, side, .02)
                port(c, n, .17, rng.random() < p, rim=False)
    # forecastle and poop: a row in the white
    for a, b in ((FOC + 2, 122), (-128, POOP - 2)):
        for z in np.arange(a, b, 2.3):
            for side in (1, -1):
                y = CD + 1.5 + float(sheer(z))
                c, n = skin(z, y, side, .02)
                port(c, n, .17, rng.random() < .4)


def wall_window(c, n, w, h, lit, frame='white', bars=0, round_top=False):
    """A window standing just off a wall."""
    n = unit(A(*n)); u = unit(np.cross(UP, n))
    o = A(*c) + n * .02
    if round_top:
        t = np.linspace(0, math.pi, 11)
        pts = [(-w / 2, 0), (w / 2, 0)] + [(w / 2 * math.cos(a), h - w / 2 + w / 2 * math.sin(a)) for a in t]
    else:
        pts = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    P = np.array([o + u * a + UP * b for a, b in pts])
    m = len(P)
    f = np.dot(np.cross(P[1] - P[0], P[2] - P[0]), n) < 0
    K.add('lit' if lit else 'glass', P, [[0, i, i + 1] for i in range(1, m - 1)], [(a / w + .5, b / h) for a, b in pts], flip=f)
    cen = P.mean(0)
    if lit:
        GLOW.append((*(cen + n * .12), .7 if w < .7 else 1.0))
    O = cen + (P - cen) * (1 + .16 / max(w, .3) * .9) + n * .0
    I = P + n * .0
    for i in range(m):      # each side of the frame on its own, so its edges stay crisp
        j = (i + 1) % m
        smooth = round_top and 1 < i < m - 1
        for a_, b_ in ((I, P + n * .04), (P + n * .04, O + n * .04), (O + n * .04, O - n * .02)):
            K.add(frame, [a_[i], a_[j], b_[j], b_[i]], [[0, 1, 2, 3]], [(0, 0), (.1, 0), (.1, .1), (0, .1)], flip=not f)
    for b in range(1, bars + 1):
        x = -w / 2 + w * b / (bars + 1)
        K.obox(frame, o + u * x + UP * h / 2 + n * .015, (.02, h / 2, .015), (u, UP, n))


def door(c, n, w=.8, h=1.95, mat='teak'):
    n = unit(A(*n)); u = unit(np.cross(UP, n))
    c = A(*c)
    K.obox(mat, c + UP * (h / 2 + .12) + n * .03, (w / 2, h / 2, .03), (u, UP, n), grain=1)
    K.obox('white', c + UP * (h + .18) + n * .05, (w / 2 + .1, .06, .06), (u, UP, n))
    for s in (-1, 1):
        K.obox('white', c + UP * (h / 2 + .1) + u * s * (w / 2 + .05) + n * .04, (.05, h / 2 + .1, .05), (u, UP, n))
    wall_window(c + UP * 1.35 + n * .06, n, .36, .42, rng.random() < .5, 'brass')
    K.blob('brass', c + u * (w / 2 - .1) + UP * 1.05 + n * .08, .035, 5, 3)


def lamp(c, n):
    """A caged lamp on a wall."""
    n = unit(A(*n)); c = A(*c)
    K.blob('lampglow', c + n * .12, (.06, .08, .06), 6, 4)
    GLOW.append((*(c + n * .14), 1.3))
    K.obox('brass', c + n * .03, (.06, .09, .03), (unit(np.cross(UP, n)), UP, n))


# ---------------------------------------------------------------- houses

def house(x0, x1, z0, z1, h, y=None, win=None, doors=(), roof=True, mat='white', rail=False, lamps=True, skip=''):
    """A deckhouse: walls panelled by thin battens, a roof with an edge, windows along each side.
    win: {'x+': (kind, spacing, w, h, sill)}"""
    z0, z1 = min(z0, z1), max(z0, z1)
    y0 = float(BOAT + sheer((z0 + z1) / 2)) if y is None else y
    lo = y0 - .35
    for k, o, u, n in (('x+', (x1, lo, z0), A(0, 0, 1), A(1, 0, 0)), ('x-', (x0, lo, z1), A(0, 0, -1), A(-1, 0, 0)),
                       ('z+', (x1, lo, z1), A(-1, 0, 0), A(0, 0, 1)), ('z-', (x0, lo, z0), A(1, 0, 0), A(0, 0, -1))):
        if k in skip.split():
            continue
        W = (z1 - z0) if k[0] == 'x' else (x1 - x0)
        K.rect(mat, o, UP * (h + .35), u * W, .9, swap=True)
        o = A(*o)
        # skirting, batten joints
        K.obox(mat, o + u * W / 2 + UP * .45 + n * .02, (W / 2, .14, .03), (u, UP, n))
        for x in np.arange(1.2, W - .3, 1.2):
            K.obox(mat, o + u * x + UP * (.35 + h / 2) + n * .008, (.03, h / 2, .012), (u, UP, n))
        w = (win or {}).get(k)
        if w:
            kind, gap, ww, wh, sill = w
            m = max(1, int((W - .8) / gap))
            for i in range(m):
                p = o + u * ((i + .5) * W / m) + UP * (.35 + sill)
                if any(abs((i + .5) * W / m - d) < .8 for kk, d in doors if kk == k):
                    continue
                if kind == 'port':
                    port(p + n * .03, n, ww, rng.random() < .55)
                else:
                    wall_window(p, n, ww, wh, rng.random() < (.8 if kind == 'arch' else .6), 'white' if kind != 'teak' else 'teak', 1 if ww > .7 else 0, kind == 'arch')
        for kk, d in doors:
            if kk == k:
                door(o + u * d + UP * .33, n)
        if lamps and k[0] == 'x':
            for x in np.arange(2.4, W - 1, 5.2):
                lamp(o + u * x + UP * (h + .05), n)
    if roof:
        K.rect('roof', (x0 - .12, y0 + h + .06, z0 - .12), (0, 0, z1 - z0 + .24), (x1 - x0 + .24, 0, 0), 1.2)
        for p, q in (((x0 - .12, z0 - .12), (x1 + .12, z0 - .04)), ((x0 - .12, z1 + .04), (x1 + .12, z1 + .12)), ((x0 - .12, z0 - .12), (x0 - .04, z1 + .12)), ((x1 + .04, z0 - .12), (x1 + .12, z1 + .12))):
            K.box(mat, (p[0], y0 + h - .06, p[1]), (q[0], y0 + h + .10, q[1]))
    if rail:
        rails([(x0, y0 + h + .06, z0), (x1, y0 + h + .06, z0), (x1, y0 + h + .06, z1), (x0, y0 + h + .06, z1), (x0, y0 + h + .06, z0)])
    BLOCK.append((x0 - .28, x1 + .28, z0 - .28, z1 + .28))
    return y0 + h + .06


GLOW = []       # lights seen from afar: x, y, z, size
BLOCK = []      # what feet can't walk through on the Boat Deck


def rails(path, h=1.07, n=4, gap=1.5, top='teak', mat='white'):
    """A ship's rail: stanchions, three or four rods and a teak cap."""
    P = np.asarray(path, float)
    Q = resample_keep(P, gap)
    for p in Q:
        K.rod(mat, p, p + UP * h, .019, 4)
        K.blob(mat, p + UP * h * .55, .03, 4, 2)
    # rods follow the corners only
    C = simplify(Q)
    for i in range(n - 1):
        y = h * (i + 1) / n
        for a, b in zip(C[:-1], C[1:]):
            K.rod(mat, a + UP * y, b + UP * y, .009, 3)
    if top:
        K.sweep(top, C + UP * h, [(-.045, -.01), (.045, -.01), (.05, .025), (0, .045), (-.05, .025)], sharp=20)
    else:
        for a, b in zip(C[:-1], C[1:]):
            K.rod(mat, a + UP * h, b + UP * h, .016, 4)


def resample_keep(P, gap):
    out = [P[0]]
    for a, b in zip(P[:-1], P[1:]):
        m = max(1, round(np.linalg.norm(b - a) / gap))
        for i in range(1, m + 1):
            out.append(a + (b - a) * i / m)
    return np.array(out)


def simplify(Q, tol=.03):
    """Drops points that lie on the line of their neighbours."""
    keep = [0]
    for i in range(1, len(Q) - 1):
        a, b = Q[keep[-1]], Q[i + 1]
        d = unit(b - a)
        # distance of every skipped point from the chord
        pts = Q[keep[-1] + 1:i + 1]
        off = np.linalg.norm((pts - a) - np.outer((pts - a) @ d, d), axis=1).max()
        if off > tol:
            keep.append(i)
    return Q[keep + [len(Q) - 1]]


def deck(mat, z0, z1, dy, width, nx=14, step=.75, hole=None, under=None):
    """A deck from z0 aft to z1 forward at height dy(z), half as wide as width(z)."""
    n = max(2, round((z1 - z0) / step))
    zz = np.linspace(z0, z1, n + 1)
    P = np.array([[(x * width(z), float(dy(z)), z) for x in np.linspace(-1, 1, nx * 2 + 1)] for z in zz])
    U = np.stack([P[..., 0] / 1.016, P[..., 2] / 4.064], -1)
    K.add(mat, P, gridfaces(*P.shape[:2]), U)
    if under:
        Q = P[::4] - A(0, .28, 0)
        K.add(under, Q, gridfaces(*Q.shape[:2]), None, flip=True)
        for s in (0, -1):
            e = np.stack([P[:, s] + A(0, .04, 0), P[:, s] - A(0, .30, 0)], 1)
            K.sheet('white', e, flip=s == 0)
            # a waterway along the edge
            K.sweep('white', P[:, s], [(-.06, 0), (.06, 0), (.06, .10), (-.06, .10)])


# ---------------------------------------------------------------- pieces

def funnel(z, yb):
    H, yt = 41.4 + float(sheer(z)) * .8, 0
    rake = math.tan(math.radians(9.6))
    a, b = 7.47 / 2, 5.79 / 2
    n = 40
    th = np.linspace(0, 2 * math.pi, n + 1)
    at = lambda y, k=1.0, da=0: np.stack([(b * k + da) * np.cos(th), 0 * th + y, z - (y - yb) * rake + (a * k + da) * np.sin(th)], 1)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(at(0), axis=0), axis=1))])

    def band(mat, ys, ks=None, das=None, flip=False):
        P = np.array([at(y, 1, (das or [0] * len(ys))[i]) for i, y in enumerate(ys)])
        U = np.stack(np.broadcast_arrays(L[None] / 9.0, np.array(ys)[:, None] / 3.6), -1)
        K.add(mat, P, gridfaces(len(ys), n + 1), U, flip=not flip and False)
    top, blk = H, H - 6.4
    # K.sheet winding: grid i up, j round (x -> z): cross(up, round) points out, as in lathe
    band('buff', list(np.linspace(yb - .5, blk, 8)))
    band('funnelblack', list(np.linspace(blk, top, 4)))
    P = np.array([at(top), at(top, 1, -.12)]); K.add('funnelblack', P, gridfaces(2, n + 1))
    P = np.array([at(top, 1, -.12), at(top - 3.5, 1, -.12)]); K.add('funnelblack', P, gridfaces(2, n + 1))
    Q = at(top - 3.5, 1, -.12)
    K.add('dark', np.vstack([Q.mean(0), Q]), [[0, 1 + i, 2 + i] for i in range(n)], None, flip=True)
    K.add('dark', np.vstack([Q.mean(0), Q]), [[0, 1 + i, 2 + i] for i in range(n)], None)
    for y, r, m in ((top - .1, .10, 'funnelblack'), (top - 1.6, .06, 'funnelblack'), (blk, .05, 'buff'), (blk - 5, .05, 'buff'), (yb + 1.2, .07, 'buff')):
        K.tube(m, at(y, 1, .03)[:-1], r, 4, closed=True)
    # steam pipes before and abaft
    for s in (1, -1):
        base = A(0, yb - .3, z + s * (a + .75))
        tip = A(0, top + .3, z - (top - yb) * rake + s * (a + .62))
        K.rod('buff', base, base + (tip - base) * .86, .27, 10)
        K.rod('funnelblack', base + (tip - base) * .86, tip, .27, 10)
        for x in (-.55, .55):
            K.rod('buff', base + A(x, 0, s * .1), base + A(x, 0, s * .1) + (tip - base) * .93, .13, 6)
        for k in (.25, .5, .75):
            p = base + (tip - base) * k
            K.obox('buff', p - A(0, 0, s * .35), (.8, .05, .4), (A(1, 0, 0), UP, A(0, 0, 1)))
    # whistles' platform
    yy = blk - 2.0
    zc = z - (yy - yb) * rake + a
    K.box('buff', (-1.1, yy, zc + .05), (1.1, yy + .06, zc + 1.2))
    rails([(-1.1, yy, zc + .1), (-1.1, yy, zc + 1.2), (1.1, yy, zc + 1.2), (1.1, yy, zc + .1)], .9, 3, 1.1, None, 'buff')
    for x in (-.45, 0, .45):
        K.lathe('brass', [(.0, yy + .05), (.06, yy + .05), (.06, yy + .5), (.14, yy + .6), (.16, yy + 1.0), (.10, yy + 1.25), (0, yy + 1.3)], (x, 0, zc + .8), 8)
    # ladder up the front, guys
    for x in (-.2, .2):
        K.rod('buff', at(yb)[10] + A(x, 0, .12), at(top)[10] + A(x, 0, .12), .02, 3)
    for j in range(6):
        t = (j + .5) / 6 * math.pi
        for s in (1, -1):
            d = A(s * math.sin(t), 0, math.cos(t))
            p = A(d[0] * b, blk + .4, z - (blk + .4 - yb) * rake + d[2] * a)
            zb = p[2] + d[2] * 12
            q = A(s * min(13.3, 8 + 5 * abs(math.sin(t))), BOAT + float(sheer(zb)) + .1, zb)
            K.rod('wire', p, q, .018, 3)
    return H


def cowl(x, y, z, h, r, ang, mat='white'):
    """A cowl ventilator: a trunk and a bell mouth, red inside."""
    r *= .78
    K.lathe(mat, [(r * 1.25, y), (r * 1.25, y + .12), (r, y + .18), (r, y + h)], (x, 0, z), 12, 30)
    d = A(math.sin(ang), 0, math.cos(ang))
    S_ = np.cross(UP, d)
    n = 16
    th = np.linspace(0, 2 * math.pi, n + 1)
    rings = []
    for t, rr in ((0, 1.0), (.2, 1.02), (.4, 1.07), (.6, 1.18), (.8, 1.38), (.93, 1.62), (1, 1.72)):
        a = t * math.pi / 2
        c = A(x, y + h, z) + UP * math.sin(a) * r * 1.5 + d * (1 - math.cos(a)) * r * 1.5
        nrm = UP * math.cos(a) + d * math.sin(a)
        e = np.cross(S_, nrm)
        rings.append(c + (np.cos(th)[:, None] * S_ + np.sin(th)[:, None] * e) * rr * r)
    P = np.array(rings)
    K.add(mat, P, gridfaces(len(rings), n + 1), None)
    cen = P.mean(1, keepdims=True)
    K.add('cowlred', cen + (P - cen) * .97, gridfaces(len(rings), n + 1), None, flip=True)
    K.tube(mat, P[-1][:-1], .03, 4, closed=True)
    c = P[2].mean(0)
    for fl in (True, False):
        K.add('dark', np.vstack([c, P[2]]), [[0, 1 + i, 2 + i] for i in range(n)], None, flip=fl)


def fan_house(x, y, z, w=1.5, d=1.7, h=1.9):
    """A Sirocco fan's housing: a boxed drum and its trunk."""
    K.box('white', (x - w / 2, y, z - d / 2), (x + w / 2, y + h * .62, z + d / 2), skip='y-')
    prof = [(d / 2 * math.cos(t), h * .62 + d / 2 * .9 * math.sin(t)) for t in np.linspace(0, math.pi, 9)]
    P = np.array([[(x + s * w / 2, y + b, z + a) for s in (-1, 1)] for a, b in prof])
    K.sheet('white', P)
    for s in (-1, 1):
        K.poly('white', [(x + s * w / 2, y + b, z + a) for a, b in prof], up=A(s, 0, 0))
    K.lathe('white', [(.34, 0), (.34, .4), (.40, .44), (.36, .62), (0, .70)], (x, y + h * .62 + d * .38, z), 10)
    K.box('roof', (x - w / 2 - .02, y + .5, z - .25), (x - w / 2 + .01, y + 1.0, z + .25))
    BLOCK.append((x - w / 2 - .2, x + w / 2 + .2, z - d / 2 - .2, z + d / 2 + .2))


def boat_kit(Lb=9.14, B=2.77, D=1.22, cutter=False):
    """A lifeboat on its chocks, keel along z, the chocks' feet at y = 0."""
    k = Kit()
    y0 = .34
    n, m = 15, 7
    zz = np.linspace(-1, 1, n)
    rows = []
    for t in zz:
        w = B / 2 * (1 - abs(t) ** 2.3) ** .75
        sh = y0 + D + .38 * t ** 2
        kl = y0 + .30 * max(0, abs(t) - .75) / .25
        r = []
        for i in range(m):
            a = i / (m - 1) * math.pi / 2
            r.append((w * math.sin(a) ** .8, kl + (sh - kl) * (1 - math.cos(a)) ** .85, t * Lb / 2))
        rows.append(r)
    P = np.array(rows)
    for s in (1, -1):
        Q = P * A(s, 1, 1)
        for i in range(m - 2):       # clinker: each plank's foot stands out over the one below
            a_, b_ = Q[:, i].copy(), Q[:, i + 1]
            if i:
                a_ = a_ * A(1 + .04 / B, 1, 1) - A(0, .012, 0)
            k.sheet('boat', np.stack([a_, b_], 1), flip=s > 0)
            if i:
                k.sheet('boat', np.stack([Q[:, i], a_], 1), flip=s < 0)
        k.sheet('teak', Q[:, m - 2:] * A(1.012, 1, 1), flip=s > 0)
        # the grab line, stopped along the side and hanging in loops
        loops = 9
        for j in range(loops):
            q = (np.linspace(j, j + 1, 9) / loops * 2 - 1) * .86
            hang = .05 + .24 * np.sin(np.linspace(0, math.pi, 9))
            pts = []
            for q_, h_ in zip(q, hang):
                sec = np.array([[np.interp(q_, zz, Q[:, i, c_]) for c_ in range(3)] for i in range(m)])
                yy = np.interp(q_, zz, Q[:, m - 2, 1]) - h_
                pts.append((np.interp(yy, sec[:, 1], sec[:, 0]) + s * .035, yy, q_ * Lb / 2))
            k.tube('rope', pts, .011, 3)
    # the canvas cover, ridged along its middle
    c = np.array([[(x * P[i, -1, 0] * 1.01, P[i, -1, 1] + .02 + .24 * (1 - abs(x)) * (1 - zz[i] ** 2), P[i, -1, 2]) for x in (-1, -.5, 0, .5, 1)] for i in range(n)])
    k.sheet('canvas', c)
    k.tube('teak', [(0, P[i, 0, 1] - .03, P[i, 0, 2]) for i in range(n)], .05, 4)
    # the chocks: a cradle cut to the boat's round, at each end
    for t in (-.50, .50):
        i = int(round((t + 1) / 2 * (n - 1)))
        z = zz[i] * Lb / 2
        k.box('white', (-B * .34, 0, z - .07), (B * .34, .14, z + .07))
        for s in (1, -1):
            prof = [(s * P[i, j, 0] * 1.0, P[i, j, 1] - .005) for j in range(1, 4)]
            for (xa, ya), (xb, yb) in zip(prof[:-1], prof[1:]):
                k.add('white', *wedge(xa, xb, .13, ya, yb, z - .05, z + .05))
    return k


def wedge(xa, xb, y0, ya, yb, z0, z1):
    V = [(xa, y0, z0), (xb, y0, z0), (xb, yb, z0), (xa, ya, z0), (xa, y0, z1), (xb, y0, z1), (xb, yb, z1), (xa, ya, z1)]
    F = [[0, 1, 2, 3], [4, 7, 6, 5], [1, 5, 6, 2], [0, 3, 7, 4], [3, 2, 6, 7]]
    if xb > xa:
        F = [f[::-1] for f in F]
    return np.array(V), np.array(F)


def davit_kit():
    """One Welin quadrant davit, at the ship's side: outboard is +x. Its foot's middle at the origin."""
    k = Kit()
    k.box('white', (-.95, 0, -.30), (.45, .10, .30))
    for z in (-.22, .22):
        k.add('white', [(-.9, .1, z - .03), (.35, .1, z - .03), (.2, .62, z - .03), (-.62, .62, z - .03), (-.9, .1, z + .03), (.35, .1, z + .03), (.2, .62, z + .03), (-.62, .62, z + .03)],
              [[0, 3, 2, 1], [4, 5, 6, 7], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]])
    # the toothed quadrant and the arm, swung in
    t = np.linspace(-.2, 1.25, 12)
    k.tube('white', np.stack([-.25 - .46 * np.sin(t) + .1, .62 - .46 * np.cos(t) + .05, 0 * t], 1), .06, 6)
    arm = [(-.1, .55, 0), (-.30, 1.15, 0), (-.34, 1.9, 0), (-.12, 2.7, 0), (.30, 3.25, 0), (.85, 3.48, 0)]
    a2 = np.array([(-x * .9 - .1, y, z) for x, y, z in arm])
    arm = resample(np.array(arm) * A(-1, 1, 1), .3)
    k.tube('white', arm, np.linspace(.13, .075, len(arm)), 8, cap=True)
    tip = arm[-1]
    # the falls: two blocks and their ropes
    k.blob('teak', tip - A(0, .18, 0), (.09, .15, .06), 6, 4)
    k.blob('teak', tip - A(0, 1.35, 0), (.09, .15, .06), 6, 4)
    for x in (-.05, 0, .05):
        k.rod('rope', tip + A(x, -.2, 0), tip + A(x, -1.35, 0), .012, 3)
    # the screw and its crank
    k.rod('brass', (-.1, .62, 0), (.75, .70, 0), .03, 6)
    k.lathe('brass', [(.16, -.02), (.19, 0), (.16, .02)], (.75, .70, 0), 10, axis='x')
    k.rod('white', tip * A(.9, 1, 1), (.3, .62, 0), .012, 3)
    return k


def bench(x, y, z, ang):
    k = Kit()
    for a in (-.75, 0, .75):
        k.box('teak', (a - .03, 0, -.22), (a + .03, .42, -.16))
        k.box('teak', (a - .03, 0, .18), (a + .03, .42, .24))
        k.obox('teak', (a, .66, .27), (.03, .28, .025), (A(1, 0, 0), unit(A(0, 1, .22)), unit(A(0, -.22, 1))))
    for i in range(5):
        k.box('teak', (-.9, .42, -.22 + i * .09), (.9, .45, -.15 + i * .09))
    for i in range(4):
        q = .54 + i * .12
        k.obox('teak', (0, q, .235 + (q - .42) * .22), (.9, .045, .012), (A(1, 0, 0), unit(A(0, 1, .22)), unit(A(0, -.22, 1))))
    c, s = math.cos(ang), math.sin(ang)
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    K.merge(k, lambda V: V @ R.T + A(x, y, z))


def bitts(x, y, z, ang=0):
    d = A(math.sin(ang), 0, math.cos(ang))
    K.obox('black', A(x, y + .06, z), (.28, .06, .75), (np.cross(UP, d), UP, d))
    for s in (-1, 1):
        K.lathe('black', [(.19, .1), (.16, .16), (.16, .62), (.22, .68), (.20, .76), (0, .79)], A(x, y, z) + d * s * .42, 10)


def hatch(z0, z1, w, dy):
    y = float(dy((z0 + z1) / 2))
    K.box('white', (-w / 2, y - .2, z0), (w / 2, y + .72, z1), skip='y-')
    K.box('canvas', (-w / 2 + .08, y + .70, z0 + .08), (w / 2 - .08, y + .80, z1 - .08), skip='y-')
    for z in np.linspace(z0 + .3, z1 - .3, 5):
        K.box('teak', (-w / 2 - .02, y + .60, z - .04), (w / 2 + .02, y + .83, z + .04))


def crane(x, y, z, ang, jib=9.5):
    """An electric deck crane."""
    K.lathe('white', [(.75, y), (.75, y + .2), (.52, y + .3), (.48, y + 1.9), (.62, y + 2.0), (.62, y + 2.15)], (x, 0, z), 14, 30)
    d = A(math.sin(ang), 0, math.cos(ang)); s = np.cross(UP, d)
    c = A(x, y + 2.9, z)
    K.obox('white', c - d * .35, (.62, .75, .85), (s, UP, d))
    a, b = c + d * .5 - UP * .4, c + d * jib * .88 + UP * jib * .42
    for q in (-1, 1):
        K.rod('white', a + s * q * .45, b, .07, 5)
        K.rod('white', c - d * .6 + UP * .7 + s * q * .3, b, .025, 3)
    for t in np.linspace(.12, .9, 7):
        K.rod('white', a + s * .45 * (1 - t) + (b - a) * t, a - s * .45 * (1 - t) + (b - a) * t, .03, 3)
    K.rod('wire', b, b - UP * 3.4, .014, 3)
    K.blob('black', b - UP * 3.5, (.12, .2, .12), 6, 4)
    BLOCK.append((x - .9, x + .9, z - .9, z + .9))


def capstan(x, y, z):
    K.lathe('black', [(.75, y), (.75, y + .12), (.5, y + .18), (.42, y + .5), (.40, y + .8), (.52, y + 1.05), (.55, y + 1.2), (0, y + 1.28)], (x, 0, z), 20, 40)
    for a_ in np.linspace(0, 2 * math.pi, 9)[:-1]:       # whelps up the drum
        d_ = A(math.cos(a_), 0, math.sin(a_))
        K.tube('black', [A(x, y + .2, z) + d_ * .47, A(x, y + .55, z) + d_ * .40, A(x, y + .95, z) + d_ * .46], .045, 4)


def skylight(x0, x1, z0, z1, y, h=.9):
    K.box('white', (x0, y, z0), (x1, y + h * .5, z1), skip='y-')
    xm = (x0 + x1) / 2
    for s, x in ((1, x1), (-1, x0)):
        K.add('skyglass', [(x, y + h * .5, z0), (x, y + h * .5, z1), (xm, y + h, z1), (xm, y + h, z0)], [[0, 1, 2, 3]], None, flip=s > 0)
        for z in np.linspace(z0, z1, max(3, int((z1 - z0) / .6))):
            K.rod('white', (x, y + h * .5 + .02, z), (xm, y + h + .02, z), .035, 4)
    for z, f in ((z0, -1), (z1, 1)):
        K.poly('white', [(x0, y + h * .5, z), (x1, y + h * .5, z), (xm, y + h, z)], up=A(0, 0, f))
    K.rod('white', (xm, y + h + .02, z0), (xm, y + h + .02, z1), .05, 5)


# ---------------------------------------------------------------- the superstructure

def wside(z, y=BOAT):
    """Half the superstructure's width: the hull's, easing in at the front."""
    return float(min(half(min(z, 70), 15.5), 14.05))


def sides():
    """A and B decks: their fronts, sides, windows and the promenade."""
    for side in (1, -1):
        # B Deck's plating with its windows, up to A Deck's floor
        zz = np.linspace(AFT_B, HFRONT, 60)
        P = np.array([[(side * wside(z), d + float(sheer(z)), z) for d in (BD, BD + .35, BD + 1.4, AD - .4, AD - .05)] for z in zz])
        K.sheet('white', P, flip=side > 0)
        z = HFRONT - 2
        z = 69.5
        while z > AFT_B + 2:
            # pairs and singles, as the cabins behind them fall
            w, g = [(.62, .95), (.75, 1.5), (.62, 1.2)][rng.integers(0, 3)]
            y = BD + 1.0 + float(sheer(z))
            wall_window((side * (wside(z) + .01), y, z), (side, 0, 0), w, 1.05, rng.random() < .62, 'white')
            z -= w + g * rng.choice([.5, .5, 1.2])
        # A Deck: an inner house behind the promenade
        zi = np.linspace(-78, 70, 40)
        P = np.array([[(side * 9.6, d + float(sheer(z)), z) for d in (AD, AD + .4, AD + 1.5, BOAT - .6, BOAT - .25)] for z in zi])
        K.sheet('white', P, flip=side > 0)
        for z in np.arange(-74, 68, 3.1):
            y = AD + .75 + float(sheer(z))
            wall_window((side * 9.61, y, z), (side, 0, 0), 1.05, 1.35, rng.random() < .75, 'teak', 1)
        # the forward half is closed in with windows; aft it is open above a bulwark
        MID = 3.0
        for z0, z1, closed in ((MID, HFRONT - 1, True), (AFT_A, MID, False)):
            zz = np.linspace(z0, z1, 50)
            lo = lambda z: AD + float(sheer(z))
            for a, b in ((-.05, 1.10), (2.30 if closed else 2.45, 2.62)):
                P = np.array([[(side * wside(z), lo(z) + d, z) for d in (a, b)] for z in zz])
                K.sheet('white', P, flip=side > 0)
                K.sheet('white', P - A(side * .07, 0, 0), flip=side < 0)
            if closed:
                # windows: sashes between stiles, every 0.9 m
                P = np.array([[(side * (wside(z) - .03), lo(z) + d, z) for d in (1.10, 2.30)] for z in zz])
                K.sheet('promglass', P, flip=side > 0)
                for z in np.arange(z0, z1, .92):
                    K.box('white', (side * (wside(z) - .08), lo(z) + 1.08, z - .09), (side * (wside(z) + .012), lo(z) + 2.32, z + .09))
            else:
                K.sweep('teak', [(side * wside(z), lo(z) + 1.10, z) for z in zz], [(-.09, 0), (.09, 0), (.09, .05), (-.09, .05)])
            for z in np.arange(z0 + 1.4, z1, 2.8):
                K.box('white', (side * (wside(z) - .09), lo(z) + 1.0, z - .05), (side * (wside(z) + .01), lo(z) + 2.65, z + .05))
            for z in np.arange(z0 + 3, z1, 7):
                K.blob('lampglow', (side * 11.8, lo(z) + 2.5, z), (.11, .07, .11), 6, 4)
                GLOW.append((side * 11.8, lo(z) + 2.45, z, 1.2))
        # strakes' mouldings along each deck
        for d in (BD, AD, BOAT - .15):
            zz = np.linspace(AFT_B if d < AD else AFT_A, HFRONT - (0 if d < AD else 1), 60)
            K.sweep('white', [(side * wside(z), d + float(sheer(z)), z) for z in zz], [(-.02, -.06), (.05, -.06), (.05, .06), (-.02, .06)])
    # the forward ends of the two decks' sides stand open, seen dark from outside
    for side in (1, -1):
        for d, za, zb, lo_, hi_ in ((BD, 71.0, 77.2, 1.12, 2.35), (AD, 69.5, 75.6, 1.12, 2.40)):
            zz = np.linspace(za, zb, 12)
            t_ = np.linspace(0, math.pi / 2, 5)
            rows = []
            for z in zz:
                top_ = hi_ - .55 * max(0, 1 - (z - za) / .55) ** 2
                low_ = lo_ + .45 * max(0, 1 - (z - za) / .55) ** 2
                rows.append([(side * (wside(z) + .02), d + float(sheer(z)) + v, z) for v in (low_, top_)])
            K.sheet('shade', np.array(rows), flip=side > 0)
            for z in (za + 2.1, za + 4.2):
                K.box('white', (side * (wside(z) - .05), d + float(sheer(z)) + lo_, z - .05), (side * (wside(z) + .05), d + float(sheer(z)) + hi_, z + .05))
    # fronts, a little bowed
    xs = np.linspace(-1, 1, 25)
    for d0, d1, z, w in ((BD, AD, HFRONT, 13.9), (AD, BOAT, HFRONT - 1.1, 13.9)):
        y0, y1 = d0 + float(sheer(z)), d1 + float(sheer(z))
        f = lambda x: z - .9 * x ** 2
        P = np.array([[(x * w, y, f(x)) for y in (y0, y0 + .3, (y0 + y1) / 2, y1 - .3, y1)] for x in xs])
        K.sheet('white', P, flip=False)
        for x in np.linspace(-.9, .9, 15):
            wall_window((x * w, y0 + .95, f(x) + .01), (x * .12, 0, 1), .55, 1.0, rng.random() < .5, 'white')
        # the ledge below
        P = np.array([[(x * w, y0 + .02, f(x)), (x * w, y0 + .02, z - 6)] for x in xs])
        K.sheet('deck', P, np.stack([P[..., 0] / 1.016, P[..., 2] / 4.064], -1), flip=False)
        K.sweep('white', [(x * w, y1, f(x)) for x in xs], [(-.10, -.08), (.12, -.08), (.12, .08), (-.10, .08)])
    # the after ends
    for d0, d1, z, w in ((BD, AD, AFT_B + 1.5, 13.6), (AD, BOAT, AFT_A + 3, 9.6)):
        y0, y1 = d0 + float(sheer(z)), d1 + float(sheer(z))
        K.rect('white', (w, y0, z), (-2 * w, 0, 0), (0, y1 - y0, 0), 1.2)
        for x in (-w * .6, -w * .2, w * .2, w * .6):
            door(A(x, y0, z - .02), A(0, 0, -1))
            wall_window((x + 1.6, y0 + 1, z - .02), (0, 0, -1), .7, .9, True)
    deck('deck', AFT_A - .8, 76, deck_y(AD), wside, 4, 2.5)
    deck('deck', AFT_B, -66, deck_y(BD + .02), wside, 4, 2.5)
    for side in (1, -1):
        rails([(side * wside(z), AD + float(sheer(z)), z) for z in (AFT_A + .2, AFT_A - .8)] + [(0, AD + float(sheer(AFT_A)), AFT_A - .8)], 1.07)
        # ladders from deck to deck, aft
        for x in (side * 7.5,):
            stairs(A(x, BD + float(sheer(AFT_B)), AFT_B - 1.2), A(x, AD + float(sheer(AFT_A)), AFT_A + 1.2), 1.1)
            stairs(A(x, CD + float(sheer(AFT_B)), AFT_B - 4.4), A(x, BD + float(sheer(AFT_B)), AFT_B + .2), 1.1)
            stairs(A(x, CD + float(sheer(FOC)), FOC - 4), A(x, BD + float(sheer(FOC)), FOC + .1), 1.0)
            stairs(A(x, CD + float(sheer(POOP)), POOP + 4), A(x, BD + float(sheer(POOP)), POOP - .1), 1.0)
            stairs(A(x, AD + float(sheer(AFT_BOAT)), AFT_BOAT - 2.2), A(x, BOAT + float(sheer(AFT_BOAT)), AFT_BOAT + .4), 1.0)


def stairs(a, b, w):
    n = max(3, round((b[1] - a[1]) / .22))
    for i in range(1, n):
        p = a + (b - a) * i / n
        K.box('teak', (p[0] - w / 2, p[1] - .02, p[2] - .13), (p[0] + w / 2, p[1] + .02, p[2] + .13))
    d = unit(b - a)
    for s in (-1, 1):
        o = A(s * w / 2, 0, 0)
        K.rod('white', a + o, b + o, .07, 4)
        K.rod('white', a + o + UP * .95, b + o + UP * .95, .025, 4)
        for t in (0, .5, 1):
            p = a + (b - a) * t + o
            K.rod('white', p, p + UP * .95, .02, 4)


def boat_deck():
    dy = deck_y(BOAT)
    w = lambda z: wside(z) if z > BP(122) else 10.5
    deck('deck', BP(122), BRK, dy, wside, 22, .65, under='white')
    deck('deck', BP(35), BP(122), dy, lambda z: 10.6, 16, .65, under='white')
    y = lambda z: float(dy(z))
    # ---- bridge
    z0, z1 = BP(2745), BP(2850)
    yb = y((z0 + z1) / 2)
    house(-4.4, 4.4, z0, z1, 2.55, yb, win={'x+': ('teak', 1.5, .7, .9, 1.15), 'x-': ('teak', 1.5, .7, .9, 1.15), 'z+': ('teak', 1.15, .85, .95, 1.15)}, doors=(('x+', .9), ('x-', .9)), lamps=False)
    # the bridge proper: its roof, and a front of windows over a panelled breast
    F = lambda x: BRK - .25 - 1.1 * (x / 6.4) ** 2
    xs = np.linspace(-6.4, 6.4, 17)
    P = np.array([[(x, yb + h, F(x)) for h in (-.1, 1.15)] for x in xs]); K.sheet('white', P); K.sheet('teak', P - A(0, 0, .06), flip=True)
    P = np.array([[(x, yb + h, F(x)) for h in (2.15, 2.55)] for x in xs]); K.sheet('white', P); K.sheet('white', P - A(0, 0, .06), flip=True)
    for x in np.linspace(-6.4, 6.4, 12):
        K.box('white', (x - .07, yb + 1.1, F(x) - .09), (x + .07, yb + 2.2, F(x) + .02))
    K.sweep('teak', [(x, yb + 1.15, F(x) - .06) for x in xs], [(-.12, 0), (.05, 0), (.05, .05), (-.12, .05)])
    P = np.array([[(x, yb + 2.6, z) for x in xs] for z in np.linspace(z1 - .2, BRK - .25, 6)])
    for i, x in enumerate(xs):
        P[-1, i, 2] = F(x) + .15
    K.sheet('roof', P); K.sheet('white', P - A(0, .06, 0), flip=True)
    for x in (-6.3, 6.3):
        for z in (z1 + .2, BRK - 1.6):
            K.box('white', (x - .06, yb, z - .06), (x + .06, yb + 2.58, z + .06))
    # breast-high dodgers along the wings, and the cabs at their ends
    for s in (1, -1):
        wp = [(s * x, yb + 0, F(6.4) - (x - 6.4) * .12) for x in np.linspace(6.4, 14.3, 9)]
        P = np.array([[A(*p) + UP * h for h in (-.1, 1.2)] for p in wp])
        K.sheet('white', P, flip=s < 0); K.sheet('teak', P - A(0, 0, .06), flip=s > 0)
        K.sweep('teak', [A(*p) + UP * 1.2 - A(0, 0, .03) for p in wp], [(-.1, 0), (.1, 0), (.1, .05), (-.1, .05)])
        cz = BP(2880)
        K.box('white', (s * 13.0, yb - .05, cz - 1.0), (s * 14.75, yb + 1.15, cz - .94)); K.box('white', (s * 13.0, yb - .05, cz + .94), (s * 14.75, yb + 1.15, cz + 1.0)); K.box('white', (s * 14.69, yb - .05, cz - 1.0), (s * 14.75, yb + 1.15, cz + 1.0))
        K.box('white', (s * 13.0, yb + 2.2, cz - 1.0), (s * 14.75, yb + 2.35, cz + 1.0))
        for xx in (13.0, 14.7):
            for zz in (-.97, .97):
                K.box('white', (s * xx - .05, yb, cz + zz - .05), (s * xx + .05, yb + 2.25, cz + zz + .05))
        K.box('deck', (s * 12.9, yb - .10, cz - 1.0), (s * 14.75, yb + .02, cz + 1.0))
        for q, c_ in ((s * 14.6, 'lampglow'),):
            K.blob('greenlight' if s > 0 else 'redlight', (s * 14.9, yb + 1.6, cz), (.10, .16, .10), 8, 5)
        K.rod('brass', (s * 13.8, yb + 1.15, cz + .7), (s * 13.8, yb + 1.5, cz + .7), .03, 6)
    # telegraphs, the wheel, the binnacle
    for x in (-3.6, -2.2, 2.2, 3.6, -5.0):
        telegraph(x, yb, BRK - 2.4)
    wheel(0, yb, z1 + 1.7)
    K.lathe('teak', [(.30, yb), (.28, yb + .1), (.2, yb + .2), (.22, yb + .9), (.28, yb + 1.0)], (0, 0, z1 + 2.8), 10)
    K.lathe('brass', [(.27, yb + 1.0), (.27, yb + 1.15), (.2, yb + 1.35), (.06, yb + 1.45), (0, yb + 1.46)], (0, 0, z1 + 2.8), 12)
    for x in (-3.3, 0, 3.3):
        K.blob('lampglow', (x, yb + 2.4, z1 + 1.4), (.09, .07, .09), 6, 4)
    # ---- officers' quarters, with number one funnel's casing through them
    za, zb = BP(2245), BP(2745)
    win = ('sq', 2.2, .55, .7, 1.2)
    house(-6.95, 6.95, za, zb, 2.75, win={'x+': win, 'x-': win, 'z-': ('sq', 2.6, .55, .7, 1.2)}, doors=(('x+', 8), ('x-', 8), ('x+', 20), ('x-', 20)), rail=False)
    yr = y((za + zb) / 2) + 2.81
    K.box('white', (-3.2, yr - .1, BP(2520)), (3.2, yr + 1.1, BP(2705)), skip='y-', du=1.2)
    funnel(S(75.8), yr + 1.1)
    skylight(-5.2, -3.6, BP(2420), BP(2500), yr)      # the Marconi room's
    skylight(3.6, 5.2, BP(2560), BP(2640), yr)
    # collapsibles A and B on the roof
    for s in (1, -1):
        collapsible(s * 5.4, yr, BP(2680))
        collapsible(s * 9.4, y(BP(2681)), BP(2681), ground=True)
    for x, z, h in ((-5.6, BP(2330), 1.5), (5.6, BP(2330), 1.5), (-2.4, BP(2300), 2.1), (2.4, BP(2300), 2.1), (-4.6, BP(2470), 1.3), (4.6, BP(2470), 1.4)):
        cowl(x, yr, z, h, .42, rng.uniform(-.5, .5))
    # ---- the first-class entrance and the dome's housing
    za, zb = BP(2050), BP(2245)
    w_ = {'x+': ('arch', 2.1, .9, 1.55, .75), 'x-': ('arch', 2.1, .9, 1.55, .75)}
    house(-8.6, 8.6, za, zb, 2.9, win=w_, doors=(('x+', 5.3), ('x-', 5.3)))
    yr = y((za + zb) / 2) + 2.96
    dome_house(0, yr, za + 5.9)
    for x, z in ((-6.4, zb - 1.6), (6.4, zb - 1.6), (-6.4, za + 1.6), (6.4, za + 1.6)):
        cowl(x, yr, z, 1.2, .38, rng.uniform(-.4, .4))
    # ---- the gymnasium and number two funnel's casing
    za, zb = BP(1780), BP(2050)
    house(-3.2, 3.2, za, zb, 3.4, win={'x-': ('port', 3, .18, 0, 1.7)}, doors=(('x-', 4),))
    house(3.2, 8.4, za, zb, 2.9, win={'x+': ('arch', 1.9, .85, 1.5, .8), 'z-': ('arch', 2, .85, 1.5, .8)}, doors=(('x+', 1.6),))
    yr = y((za + zb) / 2) + 3.46
    funnel(S(111.7), yr)
    for x, z, h in ((-2.4, za + 1.2, 1.4), (2.4, za + 1.2, 1.4), (-2.4, zb - 1, 1.6), (2.4, zb - 1, 1.6)):
        cowl(x, yr, z, h, .40, rng.uniform(-.4, .4))
    for z in (za + 3.5, za + 8):
        fan_house(-4.3, y(z), z)
    # ---- the raised roof over the lounge, the compass platform
    za, zb = BP(1270), BP(1780)
    house(-9.8, 9.8, za, zb - .4, .95, win=None, roof=True, lamps=False)
    yr = y((za + zb) / 2) + 1.01
    skylight(-2.2, 2.2, BP(1690), BP(1760), yr, 1.1)
    skylight(-3, 3, BP(1300), BP(1400), yr, 1.2)
    cp = (BP(1530), BP(1610))
    for x in (-2, 2):
        for z in cp:
            K.rod('white', (x, yr, z), (x, yr + 2.6, z), .07, 6)
    K.box('deck', (-2.4, yr + 2.6, cp[0] - .3), (2.4, yr + 2.68, cp[1] + .3))
    rails([(-2.4, yr + 2.68, cp[0] - .3), (2.4, yr + 2.68, cp[0] - .3), (2.4, yr + 2.68, cp[1] + .3), (-2.4, yr + 2.68, cp[1] + .3), (-2.4, yr + 2.68, cp[0] - .3)], 1.0, 3)
    K.lathe('teak', [(.3, 0), (.22, .2), (.24, .9), (.3, 1.0)], (0, yr + 2.68, sum(cp) / 2), 10)
    K.lathe('brass', [(.28, 1.0), (.28, 1.15), (.18, 1.4), (0, 1.48)], (0, yr + 2.68, sum(cp) / 2), 12)
    stairs(A(-1.6, yr, cp[0] - 2.6), A(-1.6, yr + 2.6, cp[0] - .3), .8)
    for x, z, h in ((-7, BP(1700), 1.5), (7, BP(1700), 1.5), (-7, BP(1330), 1.3), (7, BP(1330), 1.3)):
        cowl(x, yr, z, h, .42, rng.uniform(-.5, .5))
    # ---- number three funnel's casing, the mess and the deck-chair house
    za, zb = BP(1095), BP(1270)
    house(-3.2, 3.2, za, zb, 3.3, win={'x-': ('port', 3, .18, 0, 1.7)}, doors=(('x+', 6),))
    yr = y((za + zb) / 2) + 3.36
    funnel(S(147.7), yr)
    house(3.2, 7.5, BP(1170), BP(1270), 2.6, win={'x+': ('sq', 1.8, .55, .7, 1.2)}, doors=(('z-', 2),))
    house(-6.1, -3.2, BP(1200), BP(1270), 2.5, doors=(('x-', 2),))
    for z in (za + 1.2, za + 4):
        fan_house(4.6, y(z), z)
        fan_house(-4.4, y(z), z)
    for x in (-2.4, 2.4):
        cowl(x, yr, za + 1.1, 1.8, .45, rng.uniform(-.3, .3))
    # ---- the tank room over the engine casing, and the after staircase's dome
    za, zb = BP(865), BP(1028)
    house(-6.9, 6.9, za, zb, 3.0, win={'x+': ('port', 2.6, .18, 0, 1.8), 'x-': ('port', 2.6, .18, 0, 1.8)}, doors=(('x+', 4.4), ('x-', 4.4)))
    yr = y((za + zb) / 2) + 3.06
    skylight(-3.4, 3.4, za + 1.4, zb - 1.4, yr, 1.5)
    for x, z in ((-5.6, za + 1.4), (5.6, za + 1.4), (-5.6, zb - 1.4), (5.6, zb - 1.4), (-5.6, (za + zb) / 2), (5.6, (za + zb) / 2)):
        cowl(x, yr, z, 1.7, .48, rng.uniform(-.5, .5))
    za, zb = BP(743), BP(865)
    house(-3, 3, za, zb, 2.7, win={'x+': ('arch', 2, .8, 1.4, .8), 'x-': ('arch', 2, .8, 1.4, .8)}, doors=(('x+', 3.3),))
    dome_house(0, y((za + zb) / 2) + 2.76, (za + zb) / 2, .74)
    # ---- the raised roof over the smoking room, number four funnel
    za, zb = BP(300), BP(690)
    house(-8.5, 8.5, za, zb, .95, lamps=False)
    yr = y((za + zb) / 2) + 1.01
    house(-3.1, 3.1, BP(423), BP(700), 2.5, yr, win={'x+': ('port', 3, .18, 0, 1.5), 'x-': ('port', 3, .18, 0, 1.5)}, lamps=False)
    funnel(S(182.6), yr + 2.56)
    skylight(-2.2, 2.2, BP(320), BP(395), yr, 1.2)
    for x, z in ((-5.5, BP(640)), (5.5, BP(640)), (-5.5, BP(480)), (5.5, BP(480)), (-5.5, BP(350)), (5.5, BP(350))):
        cowl(x, yr, z, 1.9, .5, rng.uniform(-.5, .5))
    # ---- the second-class entrance
    za, zb = BP(123), BP(278)
    house(-3.1, 3.1, za, zb, 2.7, win={'x+': ('sq', 2.1, .7, .9, 1.1), 'x-': ('sq', 2.1, .7, .9, 1.1)}, doors=(('x+', 4.4), ('x-', 4.4), ('z-', 3.1)))
    yr = y((za + zb) / 2) + 2.76
    skylight(-1.6, 1.6, za + 1.5, zb - 1.5, yr)
    # ---- boats
    bk, ck, dk = boat_kit(), boat_kit(7.65, 2.18, .91, True), davit_kit()
    for xp in (2050, 2263, 2477, 2681, 246, 453, 664, 870):
        z = BP(xp)
        cut = xp == 2681
        Lb = 7.65 if cut else 9.14
        for s in (1, -1):
            x = s * 12.35
            f = float(dy(z))
            g = math.atan2(float(dy(z + 2) - dy(z - 2)), 4)
            K.merge(ck if cut else bk, lambda V: V * A(1, 1, 1) + A(x, f, z) + np.stack([0 * V[:, 0], V[:, 2] * math.tan(g), 0 * V[:, 0]], 1))
            for e in (-1, 1):
                zz = z + e * Lb * .40
                K.merge(dk, lambda V: V * A(s, 1, 1) + A(s * 13.55, float(dy(zz)), zz), flip=s < 0)
            K.box('white', (s * 10.6, f + .1, z - .25), (s * 10.9, f + .7, z + .25))
            BLOCK.append((min(s * 10.75, s * 14.4), max(s * 10.75, s * 14.4), z - Lb / 2 - .5, z + Lb / 2 + .5))
    # ---- rails along the edge, between the boats
    stops = sorted([BP(x) for x in (2050, 2263, 2477, 2681, 246, 453, 664, 870)])
    edges = [(BP(124), stops[0] - 4.4)] + [(a + 4.6, b - 4.6) for a, b in zip(stops[:-1], stops[1:])] + [(stops[-1] + 4.2, BP(2850))]
    for s in (1, -1):
        for a, b in edges:
            if b - a < .6:
                continue
            zz = np.arange(a, b + .1, 1.5)
            rails([(s * (wside(z) - .12), float(dy(z)), z) for z in zz])
        for z in stops:
            # chains across the davits' gap
            q = np.linspace(z - 4.6, z + 4.6, 5)
            for i in (1.0, .55):
                K.tube('wire', [(s * (wside(v) - .12), float(dy(v)) + i, v) for v in q], .012, 3)
        zz = np.linspace(BP(36), BP(122), 6)
        rails([(s * 10.5, float(dy(z)), z) for z in zz])
        rails([(s * 10.5, float(dy(BP(122))), BP(122)), (s * wside(BP(122)), float(dy(BP(122))), BP(122))])
    zz = BP(36)
    for a, b in ((-10.5, -8.2), (-6.8, 6.8), (8.2, 10.5)):
        rails([(a, float(dy(zz)), zz), (b, float(dy(zz)), zz)])
    # ---- winches, benches, lockers, lifebuoys, deck lights
    for z in (BP(2267), BP(840)):
        for s in (1, -1):
            x = s * 9.6
            K.box('white', (x - .5, y(z), z - .45), (x + .5, y(z) + .5, z + .45))
            K.lathe('black', [(.34, -.9), (.34, -.8), (.2, -.75), (.2, .75), (.34, .8), (.34, .9)], (x, y(z) + .75, z), 10, axis='x')
            BLOCK.append((x - .9, x + .9, z - .7, z + .7))
    for z in (BP(1980), BP(1900), BP(1820)):
        bench(-9.2, y(z), z, math.pi / 2)
        bench(9.0, y(z), z, -math.pi / 2)
    for xp in (1730, 1650, 1560, 1470, 1380, 1300, 640, 560, 480, 400, 330):
        z = BP(xp)
        x = 10.25 if xp > 1000 else 8.95
        for s in (1, -1):
            bench(s * x, y(z), z, -s * math.pi / 2)
    for xp in (1240, 1060, 930):
        for s in (1, -1):
            z = BP(xp)
            bench(s * 8.4, y(z), z, -s * math.pi / 2)
    for z in (BP(2400), BP(1850), BP(1150), BP(900)):
        for s in (1, -1):
            x = s * 12.9
            buoy(s * 13.82, y(z) + .62, z, s)
    for s in (1, -1):
        for z in (BP(1600), BP(1350), BP(600), BP(400)):
            # lamps on the raised roofs' sides
            x = s * (9.82 if z > -20 else 8.52)
            lamp((x, y(z) + .75, z), (s, 0, 0))


def buoy(x, y, z, s):
    t = np.linspace(0, 2 * math.pi, 18, endpoint=False)
    K.tube('buoy', np.stack([0 * t + x - s * .1, y + .33 * np.cos(t), z + .33 * np.sin(t)], 1), .07, 6, closed=True)


def collapsible(x, y, z, ground=False):
    """An Engelhardt boat: a shallow double bottom with folding canvas sides, stowed flat."""
    n = 13
    t = np.linspace(-1, 1, n)
    w = 1.2 * (1 - np.abs(t) ** 2.6) ** .8
    P = np.array([[(x - w[i], y + .62, z + t[i] * 4.1), (x - w[i] * .9, y + .2, z + t[i] * 4.0), (x, y + .12, z + t[i] * 4.0), (x + w[i] * .9, y + .2, z + t[i] * 4.0), (x + w[i], y + .62, z + t[i] * 4.1)] for i in range(n)])
    K.sheet('boat', P, flip=True)
    P = np.array([[(x - w[i], y + .62, z + t[i] * 4.1), (x, y + .74, z + t[i] * 4.0), (x + w[i], y + .62, z + t[i] * 4.1)] for i in range(n)])
    K.sheet('canvas', P)
    for q in (-2, 2):
        K.box('teak', (x - .9, y, z + q - .08), (x + .9, y + .16, z + q + .08))
    if ground:
        BLOCK.append((x - 1.4, x + 1.4, z - 4.3, z + 4.3))


def dome_house(x, y, z, k=1.0):
    """The glass roof over a staircase's dome."""
    a, b = 3.3 * k, 4.4 * k
    n = 24
    th = np.linspace(0, 2 * math.pi, n + 1)
    ring = lambda f, h: np.stack([x + a * f * np.cos(th), 0 * th + y + h, z + b * f * np.sin(th)], 1)
    K.sheet('white', np.array([ring(1, 0), ring(1, .55)]))
    K.sheet('white', np.array([ring(1.05, .55), ring(.97, .60)]))
    K.sheet('domeglass', np.array([ring(.97, .60), ring(.72, 1.15), ring(.40, 1.45), ring(.02, 1.55)]))
    for j in range(0, n, 2):
        K.tube('white', np.array([ring(f, h)[j] for f, h in ((.97, .62), (.72, 1.17), (.40, 1.47), (.02, 1.57))]), .045, 4)
    K.tube('white', ring(.40, 1.47)[:-1], .04, 4, closed=True)


def telegraph(x, y, z):
    K.lathe('brass', [(.22, y), (.22, y + .05), (.10, y + .12), (.075, y + .5), (.075, y + .95), (.12, y + 1.0)], (x, 0, z), 12, 40)
    K.lathe('brass', [(.0, -.13), (.18, -.13), (.22, -.10), (.22, .10), (.18, .13), (0, .13)], (x, y + 1.18, z), 20, 40, axis='x')
    for s in (1, -1):
        K.lathe('dial', [(0, 0), (.17, 0)] if s < 0 else [(.17, 0), (0, 0)], (x + s * .135, y + 1.18, z), 16, axis='x')
        K.rod('brass', (x + s * .15, y + 1.18, z), (x + s * .15, y + 1.45, z - .14), .014, 5)
        K.blob('teak', (x + s * .15, y + 1.47, z - .15), (.03, .04, .03), 6, 4)


def wheel(x, y, z):
    K.lathe('brass', [(.30, y), (.30, y + .06), (.16, y + .14), (.15, y + .8), (.22, y + .9), (.22, y + 1.15), (.1, y + 1.28), (0, y + 1.3)], (x, 0, z), 14, 40)
    c = A(x, y + 1.02, z - .42)
    t = np.linspace(0, 2 * math.pi, 28, endpoint=False)
    for r in (.40, .34):
        K.tube('teak', np.stack([c[0] + r * np.cos(t), c[1] + r * np.sin(t), 0 * t + c[2]], 1), .026, 6, closed=True)
    for i in range(8):
        a = i * math.pi / 4
        d = A(math.cos(a), math.sin(a), 0)
        K.rod('teak', c, c + d * .55, .016, 6)
        K.blob('teak', c + d * .55, (.026, .026, .026), 6, 4)
    K.lathe('brass', [(0, -.05), (.08, -.05), (.08, .05), (0, .05)], c, 12, axis='z')
    K.rod('brass', c, c + A(0, 0, .4), .03, 6)
    K.box('teak', (x - .6, y, z - 1.35), (x + .6, y + .05, z - .45))


# ---------------------------------------------------------------- forecastle, wells, poop

def ends():
    B, C = deck_y(BD), deck_y(CD)
    hw = lambda z: max(.05, float(half(z, BD + float(sheer(z)))) - .03)
    cw = lambda z: max(.05, float(half(z, CD + float(sheer(z)))) - .03)
    # forecastle
    zz = np.concatenate([np.linspace(FOC, 126, 40), np.linspace(126.5, 134.3, 14)])
    P = np.array([[(x * hw(z), float(B(z)), z) for x in np.linspace(-1, 1, 25)] for z in zz])
    K.add('deck', P, gridfaces(*P.shape[:2]), np.stack([P[..., 0] / 1.016, P[..., 2] / 4.064], -1))
    deck('deck', HFRONT, FOC, C, cw, 14, 1.0)
    deck('deck', POOP, AFT_B, C, cw, 14, 1.0)
    zz = np.concatenate([np.linspace(-134.35, -128, 12), np.linspace(-127, POOP, 26)])
    P = np.array([[(x * hw(z), float(B(z)), z) for x in np.linspace(-1, 1, 25)] for z in zz])
    K.add('deck', P, gridfaces(*P.shape[:2]), np.stack([P[..., 0] / 1.016, P[..., 2] / 4.064], -1))
    zz = np.concatenate([np.linspace(FOC + .1, 124, 20), np.linspace(125.5, 133.7, 8)])
    path = [(max(hw(z) - .1, .04), float(B(z)), z) for z in zz]
    rails(path + [(-p_[0], p_[1], p_[2]) for p_ in path[::-1]], 1.07, 4)
    zz = np.concatenate([np.linspace(POOP, -126, 18), np.linspace(-128, -134.2, 12)])
    path = [(hw(z) - .08, float(B(z)), z) for z in zz]
    rails(path + [(-p[0], p[1], p[2]) for p in path[::-1]], 1.07, 4)
    for z, f in ((FOC, 1), (POOP, -1)):
        w = hw(z)
        for a, b in ((-w, -8.1), (-6.9, 6.9), (8.1, w)):
            rails([(a, float(B(z)), z + f * .06), (b, float(B(z)), z + f * .06)])
    # on the forecastle: the anchor crane, the centre anchor, cables, capstans, hatch, breakwater
    y = lambda z: float(B(z))
    z = S(9.5)
    K.lathe('white', [(.5, y(z)), (.35, y(z) + .3), (.28, y(z) + 3.2)], (0, 0, z), 10)
    K.rod('white', (0, y(z) + .8, z), (0, y(z) + 4.2, z + 6.8), .16, 8, .1)
    K.rod('white', (0, y(z) + 3.2, z), (0, y(z) + 4.2, z + 6.8), .05, 5)
    anchor(A(0, y(z) + .35, S(5.2)), A(0, 0, 1), 1.25, flat=True)
    for s in (1, -1):
        for i in range(40):     # the cables, link by link, from the windlass to the hawse
            zc = S(22 - i * .36); xc = s * (1.1 + i * .035)
            d_ = unit(A(s * .035 / .36, 0, 1)); w_ = A(1, 0, 0) if i % 2 else UP
            t_ = np.linspace(0, 2 * math.pi, 12, endpoint=False)
            c_, s_ = np.cos(t_), np.sin(t_)
            L_ = np.sign(c_) * np.abs(c_) ** .6
            K.tube('black', A(xc, y(zc) + .14, zc) + d_ * (L_ * .25)[:, None] + w_ * (s_ * .13)[:, None], .05, 5, closed=True)
        capstan(s * 3.0, y(S(17)), S(17))
        capstan(s * 1.1, y(S(22.8)), S(22.8))
        capstan(s * 5.6, y(S(31)), S(31))
        for zb in (S(12), S(20), S(34)):
            bitts(s * (hw(zb) - 1.2), y(zb), zb)
        # the breakwater
        K.sheet('white', np.array([[(s * x, y(S(24.5 + x * .35)) + h, S(24.5 + x * .35)) for h in (0, .9)] for x in np.linspace(0, hw(S(27)) - 1, 8)]), flip=s < 0)
        K.sheet('white', np.array([[(s * x, y(S(24.5 + x * .35)) + h, S(24.5 + x * .35) - .05) for h in (0, .9)] for x in np.linspace(0, hw(S(27)) - 1, 8)]), flip=s > 0)
        cowl(s * 3.2, y(S(28)), S(28), 1.6, .45, 0)
        cowl(s * 4.4, y(S(37)), S(37), 1.4, .42, 0)
        # side anchors in their hawse pipes
        zc = S(11.2); yc = 10.9
        hawse_anchor(*skin(zc, yc, s, .02))
    hatch(S(30), S(26.5), 3.6, B)
    # the forward well: hatches 2 and 3, cranes
    yc = lambda z: float(C(z))
    hatch(S(48.8), S(42.5), 5.6, C)
    for s in (1, -1):
        crane(s * 6.8, yc(S(50.5)), S(50.5), math.pi * .97 * s + .0)
        crane(s * 6.2, yc(S(228)), S(228), .1 * s)
        crane(s * 8.0, float(BD + sheer(S(214))) + 2.75, S(214), math.pi + .1 * s, 8)
        crane(s * 7.0, y(S(238.5)), S(238.5), .15 * s)
        for zb in (S(52.5), S(222), S(234)):
            bitts(s * (cw(zb) - 1.1), yc(zb), zb)
        for zb in (S(243), S(252), S(261)):
            bitts(s * (hw(zb) - 1.2), y(zb), zb)
        cowl(s * 4.2, yc(S(54)), S(54), 2.4, .5, 0)
        cowl(s * 5.2, yc(S(234.5)), S(234.5), 2.6, .55, math.pi)
        cowl(s * 3.4, y(S(246)), S(246), 1.9, .5, math.pi)
        cowl(s * 4.6, y(S(253)), S(253), 1.7, .45, math.pi)
        capstan(s * 3.4, y(S(259.5)), S(259.5))
        for zb in (S(241), S(245), S(249)):
            bench(s * (hw(zb) - 2.2), y(zb), zb, -s * math.pi / 2)
            bench(s * 2.6, y(zb), zb, s * math.pi / 2)
    hatch(S(227), S(222.5), 5.0, C)
    hatch(S(234.5), S(230.5), 5.0, C)
    hatch(S(243.5), S(240), 4.0, B)
    skylight(-1.2, 1.2, S(251), S(247.5), y(S(249)))
    # the docking bridge
    z0, z1 = S(257.6), S(255.4)
    yd = y(z0) + 2.7
    w = hw(z0) - .2
    K.box('deck', (-w, yd, z0), (w, yd + .10, z1))
    for x in np.linspace(-w + .2, w - .2, 9):
        for zz in (z0 + .1, z1 - .1):
            K.rod('white', (x, y(z0), zz), (x, yd, zz), .06, 6)
    rails([(-w, yd + .1, z0), (w, yd + .1, z0), (w, yd + .1, z1), (-w, yd + .1, z1), (-w, yd + .1, z0)], 1.07, 4)
    for x in (-6, 0, 6):
        K.blob('lampglow', (x, yd - .12, z1 - .1), (.07, .06, .07), 6, 4)
        GLOW.append((x, yd - .12, z1 - .05, 1.2))
    for x in (-3, 3):
        telegraph(x, yd + .1, (z0 + z1) / 2)
    wheel(0, yd + .1, z0 + 1.6)
    stairs(A(4, y(z1), z1 + 2.2), A(4, yd + .05, z1 + .1), .8)
    # ensign staff
    K.rod('teak', (0, y(-133.4), -133.2), (0, y(-133.4) + 6.5, -135.6), .07, 6, .035)
    K.rod('teak', (0, y(133.0) + .6, 133.2), (0, y(133) + 6, 134.6), .06, 6, .03)


def anchor(c, n, k, flat=False):
    n = unit(A(*n))
    u = unit(np.cross(UP, n))
    up = UP if not flat else n
    if flat:
        u, n2 = A(1, 0, 0), UP
    else:
        n2 = n
    K.obox('black', c + up * .9 * k, (.13 * k, 1.0 * k, .12 * k), (u, up, np.cross(u, up)))
    K.obox('black', c, (.75 * k, .24 * k, .26 * k), (u, up, np.cross(u, up)))
    for s in (1, -1):
        K.tube('black', [c + u * s * .62 * k, c + u * s * .78 * k + n2 * .22 * k + up * .5 * k, c + u * s * .74 * k + n2 * .34 * k + up * 1.05 * k], np.array([.22, .2, .05]) * k, 6, cap=True)


def hawse_anchor(c, n, m='black'):
    """A side anchor hauled home: its shank up the hawse pipe, its crown and flukes flat to the plating."""
    n = unit(A(*n)); u = unit(np.cross(UP, n)); v = np.cross(n, u)
    t = np.linspace(0, 2 * math.pi, 20, endpoint=False)
    ring = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
    K.tube(m, c + n * .04 + ring * .80, .16, 6, closed=True)
    P = np.vstack([c + n * .03, c + n * .03 + ring * .74])
    f = np.dot(np.cross(P[2] - P[0], P[3] - P[0]), n) < 0
    K.add('dark', P, [[0, 1 + i, 1 + (i + 1) % 20] for i in range(20)], None, flip=f)
    K.tube(m, [c + n * .02 + v * .25, c + n * .22 - v * .30, c + n * .34 - v * .80], [.15, .17, .20], 8)
    o = c + n * .34 - v * .86
    K.tube(m, [o + u * x for x in (-1.0, -.85, -.35, 0, .35, .85, 1.0)], [.10, .21, .27, .30, .27, .21, .10], 10, cap=True)
    for s in (1, -1):       # the flukes: broad palms coming to a bill
        E = [(.30, -.10), (.95, -.10), (.97, .40), (.74, 1.15), (.64, 1.35), (.52, 1.10), (.34, .45)]
        F_ = np.array([o + u * s * x + v * y + n * (.16 - .10 * max(0, y)) for x, y in E])
        B_ = F_ - n * .26
        mid = np.vstack([F_.mean(0) + n * .07, F_])
        k = len(E)
        g = np.dot(np.cross(mid[2] - mid[0], mid[3] - mid[0]), n) < 0
        K.add(m, mid, [[0, 1 + i, 1 + (i + 1) % k] for i in range(k)], None, flip=g)
        for i in range(k):
            j = (i + 1) % k
            K.add(m, [F_[i], F_[j], B_[j], B_[i]], [[0, 1, 2, 3]], None, flip=not g)


def rig():
    # foremast
    zf, yf = S(35.6), BD + float(sheer(S(35.6)))
    rk = math.tan(math.radians(9.5))
    def mast(z, y0, top, r0):
        pts = [(0, y0 - .5 + t * (top - y0 + .5), z - (t * (top - y0)) * rk) for t in np.linspace(0, 1, 8)]
        K.tube('mast', pts, np.linspace(r0, .12, 8), 10)
        return lambda y: A(0, y, z - (y - y0) * rk)
    f = mast(zf, yf, 60.5, .46)
    zm, ym = S(217.5), AD + float(sheer(S(217.5)))
    m = mast(zm, ym, 59.5, .44)
    # the crow's nest
    c = f(27.3) + A(0, 0, .75)
    K.lathe('white', [(.55, -.35), (.80, 0), (.85, 1.15), (.90, 1.18), (.90, 1.24), (.80, 1.22), (.78, .06), (0, .05)], c, 16, 40)
    K.lathe('brass', [(0, 0), (.02, .05), (.10, .12), (.12, .22), (.2, .30)], f(29.4) + A(0, 0, .42), 10)   # the bell
    K.blob('lampglow', f(33.5) + A(0, 0, .5), (.16, .22, .16), 8, 5)
    GLOW.append((*(f(33.5) + A(0, 0, .7)), 2.6))
    K.box('mast', tuple(f(33.2) + A(-.2, -.1, .25)), tuple(f(33.2) + A(.2, 0, .7)))
    # the cargo derrick, topped up along the mast
    K.rod('mast', f(yf + 2.5) + A(0, 0, -.7), f(yf + 22) + A(0, 0, -1.6), .2, 8, .12)
    # stays and shrouds
    W = lambda a, b, r=.022: K.rod('wire', a, b, r, 3)
    W(f(57), A(0, BD + float(sheer(132)) + 1, 132.6), .03)
    W(f(40), A(0, BD + float(sheer(129)) + .6, 129.5), .03)
    for s in (1, -1):
        feet = []
        for i in range(6):
            z = zf - 1 - i * 1.5
            q = A(s * (float(half(z, 14)) - .15), BD + float(sheer(z)) + .2, z)
            feet.append(q)
            W(f(38), q, .02)
        for t in np.arange(.06, .92, .045):   # ratlines
            K.rod('wire', feet[0] + (f(38) - feet[0]) * t, feet[4] + (f(38) - feet[4]) * t, .009, 3)
        W(f(57), A(s * 13.5, BOAT + 1.0, 60), .02)
        W(f(57), A(s * 13.5, BOAT + 1.0, 52), .02)
        for i in range(5):
            z = zm - 1 - i * 1.6
            q = A(s * (float(half(z, 14)) - .4), BD + float(sheer(z)) + .3, z)
            W(m(38), q, .02)
        W(m(56), A(s * 9, BD + float(sheer(POOP - 6)) + 1, POOP - 6), .02)
    W(m(57), A(0, BOAT + 3, S(195)), .025)
    # the Marconi aerial: four wires between spreaders, and its lead down to the wireless room
    a, b = f(58.5), m(58.0)
    for x in (-1.7, -.6, .6, 1.7):
        p, q = a + A(x, 0, -7), b + A(x, 0, 7)
        t = np.linspace(0, 1, 13)[:, None]
        K.tube('wire', p + (q - p) * t - A(0, 4.2, 0) * np.sin(t * math.pi), .012, 3)
        W(a, p, .012); W(b, q, .012)
        k = p + (q - p) * .18 - A(0, 4.2 * math.sin(.18 * math.pi), 0)
        W(k, A(-4.4 + x * .1, BOAT + float(sheer(50)) + 3.9, BP(2460)), .010)
    for p in (a + A(0, 0, -7), b + A(0, 0, 7)):
        K.rod('mast', p - A(2, 0, 0), p + A(2, 0, 0), .05, 6)
    # stairs up inside are unseen; a ladder for the eye to follow
    for x in (-.2, .2):
        K.rod('mast', f(yf) + A(x, 0, .55), f(27) + A(x, 0, .45), .015, 3)


def screws():
    for s in (1, -1):
        c = A(s * 5.9, -5.6, -114.5)
        # the bossing, wing shaft and three-bladed screw
        K.tube('red', [(s * 3.4, -4.6, -84), (s * 4.6, -5.1, -96), (s * 5.5, -5.45, -107), tuple(c + A(0, 0, 1.4))], [1.2, 1.7, 1.5, .75], 12)
        K.lathe('bronze', [(0, -1.5), (.35, -1.2), (.62, -.5), (.70, .3), (.66, 1.3)], c, 14, axis='z')
        for j in range(3):
            blade(c, 3.5, j * 2 * math.pi / 3 + .4, s)
    c = A(0, -5.9, -121.2)
    K.lathe('bronze', [(0, -1.1), (.3, -.9), (.5, -.3), (.55, 1.2)], c, 12, axis='z')
    for j in range(4):
        blade(c, 2.55, j * math.pi / 2, 1)
    # sternpost and rudder
    K.box('red', (-.28, -10.5, -123.9), (.28, 5.6, -123.0))
    prof = [(-124.0, -10.2), (-124.0, 6.6), (-126.2, 7.2), (-127.2, 4.5), (-128.6, 0), (-128.8, -4), (-127.8, -8.4), (-126, -10.2)]
    for s in (1, -1):
        K.poly('red', [(s * .22, y, z) for z, y in prof], up=A(s, 0, 0))
    K.sheet('red', np.array([[(x, y, z) for x in (-.22, .22)] for z, y in prof + prof[:1]]))
    K.sheet('red', np.array([[(x, y, z) for x in (-.22, .22)] for z, y in prof + prof[:1]]), flip=True)


def blade(c, R, a, hand):
    n, m = 9, 5
    P = np.zeros((n, m, 3))
    for i, r in enumerate(np.linspace(.14, 1, n)):
        ch = (.12 + .26 * math.sin(min(1, r * 1.02) * math.pi * .78) ** .9) * (1 if r < .97 else .5)
        pitch = math.atan(1.25 / (2 * math.pi * max(r, .2) * .62))
        for j, u in enumerate(np.linspace(-1, 1, m)):
            t = u * ch * R
            th = a + hand * t * math.cos(pitch) / max(r * R, .3)
            P[i, j] = c + A(math.cos(th) * r * R, math.sin(th) * r * R, t * math.sin(pitch) * 1.0 + .1 * r * R)
    K.sheet('bronze', P); K.sheet('bronze', P + A(0, 0, -.03), flip=True)


def letters():
    """Her name, from Blender's own typeface, laid on the plating."""
    import bpy
    def text(t, size):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = t; cu.size = size; cu.resolution_u = 2; cu.space_character = 1.12
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        me.calc_loop_triangles()
        V = np.array([v.co[:] for v in me.vertices]); F = np.array([t.vertices[:] for t in me.loop_triangles])
        V[:, 0] -= (V[:, 0].min() + V[:, 0].max()) / 2
        return V, F
    V, F = text('TITANIC', .62)
    for s in (1, -1):
        z0 = S(13.2)
        y0 = float(BLACK(z0)) - 1.05
        P = np.array([skin(z0 + (-x if s > 0 else x) * -1 * (1 if s > 0 else 1), y0 + y, s, .035)[0] for x, y, _ in V]) if False else np.array([skin(z0 + (x if s > 0 else -x), y0 + y, s, .035)[0] for x, y, _ in V])
        n = A(s, 0, 0)
        a, b, c = P[F[0]]
        K.add('gold', P, F, None, flip=np.dot(np.cross(b - a, c - a), n) < 0)
    for t, y0, sz in (('TITANIC', 9.6 + 1.2, .55), ('LIVERPOOL', 8.9 + 1.2, .42)):
        V, F = text(t, sz)
        # round the counter, seen from astern: starboard is on the right
        P = []
        for x, y, _ in V:
            yy = y0 + y
            ze = float(stern(yy)) + .02
            # walk round the hull's end to this distance from the middle
            zz = ze
            for _ in range(60):
                if float(half(zz, yy)) >= abs(x) * .97:
                    break
                zz += .02
            P.append((x, yy, zz - .05))
        P = np.array(P)
        a, b, c = P[F[0]]
        K.add('gold', P, F, None, flip=np.dot(np.cross(b - a, c - a), A(0, 0, -1)) < 0)


# ---------------------------------------------------------------- where feet can go

def walks():
    K.group = 'walk'
    res = .25

    def raster(x0, x1, z0, z1, ok, dy):
        for x in np.arange(x0, x1, res):
            run = None
            for z in list(np.arange(z0, z1, res)) + [None]:
                good = z is not None and ok(x + res / 2, z + res / 2)
                if good and run is None:
                    run = z
                if run is not None and (not good or z - run > 6):
                    e = z if z is not None else z1
                    K.add('walk', [(x, float(dy(run)), run), (x, float(dy(e)), e), (x + res, float(dy(e)), e), (x + res, float(dy(run)), run)], [[0, 1, 2, 3]])
                    run = e if good else None
    B = np.array(BLOCK)

    def clear(x, z, m=0):
        return not np.any((x > B[:, 0]) & (x < B[:, 1]) & (z > B[:, 2]) & (z < B[:, 3]))
    dy = deck_y(BOAT)
    zfront = lambda x: BRK - .7 - 1.1 * (x / 6.4) ** 2
    raster(-14, 14, BP(40), BRK, lambda x, z: abs(x) < (wside(z) - .4 if z > BP(122) else 10.1) and clear(x, z) and z < zfront(min(abs(x), 6.6) if abs(x) < 6.6 else 6.6), dy)
    bd = deck_y(BD)
    ob = [(S(9.5) - 1, S(9.5) + 8, 1.2), (S(23.6), S(16.2), 3.9), (S(30.3), S(24), 2.2), (S(36.4), S(34.8), .9)]
    raster(-11, 11, FOC + .3, 131, lambda x, z: abs(x) < float(half(z, 15)) - .9 and not any(a < z < b and abs(x) < w for a, b, w in ob), bd)
    ob = [(S(244), S(239.5), 2.4), (S(251.5), S(247), 1.5)]
    raster(-13, 13, -132, POOP - .3, lambda x, z: abs(x) < float(half(z, 14.2)) - .8 and not any(a < z < b and abs(x) < w for a, b, w in ob), bd)
    z0, z1 = S(257.6), S(255.4)
    yd = BD + float(sheer(z0)) + 2.8
    w = float(half(z0, 14)) - .6
    K.rect('walk', (-w, yd, z0 + .2), (0, 0, z1 - z0 - .4), (2 * w, 0, 0))
    # crow's nest
    zf, yf = S(35.6), BD + float(sheer(S(35.6)))
    c = A(0, 27.35, zf - (27.3 - yf) * math.tan(math.radians(9.5)) + .75)
    K.rect('walk', c + A(-.45, 0, -.25), (0, 0, .75), (.9, 0, 0))
    # compass platform
    cp = (BP(1530), BP(1610))
    yr = float(dy((BP(1270) + BP(1780)) / 2)) + 1.01 + 2.68
    K.rect('walk', (-2.1, yr, cp[0]), (0, 0, cp[1] - cp[0]), (4.2, 0, 0))
    K.group = 'all'


MATS = {
    'white': dict(color=(.75, .74, .70)), 'deck': dict(color=(.5, .4, .28)), 'black': dict(color=(.02, .02, .022)), 'red': dict(color=(.25, .05, .03)), 'roof': dict(color=(.55, .54, .5)),
    'buff': dict(color=(.6, .36, .12)), 'teak': dict(color=(.25, .13, .06)), 'boat': dict(color=(.75, .74, .7)), 'canvas': dict(color=(.55, .52, .45)),
    'lit': dict(color=(.5, .4, .2)), 'lampglow': dict(color=(1, .9, .7), emit=(1, .74, .42, 120)), 'domeglass': dict(color=(.8, .8, .7), emit=(1, .85, .6, 1.2)),
    'promglass': dict(color=(.4, .3, .2)), 'skyglass': dict(color=(.4, .35, .3)), 'greenlight': dict(color=(0, 1, .3), emit=(.05, 1, .35, 6)), 'redlight': dict(color=(1, 0, 0), emit=(1, .06, .03, 6)),
}


def split(kit, cuts):
    """Cuts every material into lengths of the ship, so what is behind you is not drawn."""
    out = {}
    for (g, m), ps in kit.parts.items():
        if g == 'walk':
            out[(g, m)] = ps
            continue
        for V, F, U in ps:
            z = V[F][:, :, 2].mean(1)
            b = np.searchsorted(cuts, z)
            for i in np.unique(b):
                out.setdefault((f'z{i}', m), []).append((V, F[b == i], U))
    kit.parts = out


def around(co, no, c, r=.45):
    """Each point's colour, evened out with those near it that face the same way."""
    from mathutils.kdtree import KDTree
    t = KDTree(len(co))
    for i, p in enumerate(co):
        t.insert(p, i)
    t.balance()
    out = np.empty_like(c)
    for i, p in enumerate(co):
        j = np.array([q[1] for q in t.find_range(p, r)])
        j = j[no[j] @ no[i] > .4] if (no[j] @ no[i] > .4).any() else j
        out[i] = np.median(c[j], 0)
    return out


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    out = args[0]
    samples = int(args[1]) if len(args) > 1 else 64
    letters()
    hull(); ports(); sides(); boat_deck(); ends(); rig(); screws(); walks()
    split(K, [-70, -8, 50])
    tot = {}
    for (g, m), ps in K.parts.items():
        tot[m] = tot.get(m, 0) + sum(len(p[1]) for p in ps)
    print('triangles', K.tris(), sorted(tot.items(), key=lambda t: -t[1]))
    import bpy
    walk = {k: K.parts.pop(k) for k in list(K.parts) if k[0] == 'walk'}
    objs = to_blender(K, MATS)
    lampcol = bake_vertices(objs, 'DIFFUSE', samples)
    # openness to the sky
    import bpy
    sc = bpy.context.scene
    if sc.world is None:
        sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = 6
    ao = bake_vertices(objs, 'AO', 48, 'AO')
    for ob in objs:
        ob.data.color_attributes.remove(ob.data.color_attributes['AO'])
    hid = covered(objs)
    for ob in objs:     # a deckhouse's foot runs down through the deck: what is under it is no shade
        co = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        x, y, z = -co[:, 0], co[:, 2], -co[:, 1]
        if ob.name.split('.')[1] in ('white', 'teak'):
            dk = BOAT + sheer(z)
            hid[ob.name] |= (np.abs(x) < 9.9) & (y > dk - .6) & (y < dk + .03) & (z < BRK) & (z > BP(40))
    k = np.percentile(np.concatenate([v.mean(1) for n, v in lampcol.items() if n.split('.')[1] in ('deck', 'white')]), 96)
    print('lamp light, 96%%: %.3f' % k)
    for ob in objs:
        c = smooth_colors(ob, fill_buried(ob, lampcol[ob.name], 0, hid[ob.name]), 1) / k
        if ob.name.split('.')[1] in ('boat', 'canvas'):     # the side that looks at the lit deck and houses is lit from them
            co = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            no = np.array([v.normal[:] for v in ob.data.vertices])
            c, shade = around(co, no, c), around(co, no, ao[ob.name])
            under = np.where(hid[ob.name], .62, 1.0)      # the top of a plank, under the lap of the next
            ao[ob.name] = shade * (under if shade.ndim == 1 else under[:, None]); hid[ob.name][:] = False
            inb = np.clip(-no[:, 0] * np.sign(co[:, 0]) * .8 - no[:, 2] * .15 + .25, 0, 1) * (np.abs(co[:, 0]) < 12.35)
            c = (c * 1.2 + (inb * .17 + .012)[:, None] * A(1, .80, .56)) * under[:, None]
        c = np.sqrt(np.clip((c / (1 + .35 * c)).clip(0) ** .78, 0, 1))      # lifted a little: the eye on deck is used to the dark
        a = smooth_colors(ob, fill_buried(ob, ao[ob.name], .16, hid[ob.name]), 1).mean(1)
        set_colors(ob, np.column_stack([c, np.clip(a, 0, 1)]))
    for (g, m), ps in walk.items():
        o = 0; Vs = []; Fs = []
        for V, F, U in ps:
            Vs.append(V); Fs.append(F + o); o += len(V)
        V = np.vstack(Vs); F = np.vstack(Fs)
        me = bpy.data.meshes.new('walk'); me.from_pydata(np.stack([-V[:, 0], -V[:, 2], V[:, 1]], 1).tolist(), [], F[:, ::-1].tolist())
        ob = bpy.data.objects.new('walk', me); bpy.context.scene.collection.objects.link(ob)
        me.materials.append(bpy.data.materials.new('walk'))
    import json
    json.dump([int(round(v * 100)) for g in GLOW for v in g], open(os.path.splitext(out)[0] + '-lights.json', 'w'), separators=(',', ':'))
    print('lights', len(GLOW))
    export(out, qpos=16)


if __name__ == '__main__':
    main()

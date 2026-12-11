"""The bow of the wreck as it lies about 3,800 m down: our own reconstruction, since no scan of it is open to use.

  blender -b --factory-startup --python wreck.py -- <out.glb> [samples]

The ship is ship.py's, kept to her bow, then rusted, sagged and broken to follow published descriptions and photographs
(spec.md). Same frame as the ship: x to starboard, y up from where her waterline was, z to the bow.
Vertex colours: the rust's and the mud's own colour, times the submersibles' lamps and how open a place is.
"""
import math
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bowplan as Q_  # noqa: E402
import ship as R  # noqa: E402
from kit import A, UP, bake_vertices, covered, export, fill_buried, gridfaces, resample, set_colors, smooth_colors, to_blender, unit  # noqa: E402
from ship import AD, BD, BLACK, BOAT, BP, CD, FOC, HFRONT, S, deck_y, half, sheer, shell_top, skin, wside  # noqa: E402

K = R.K
rng = np.random.default_rng(3800)
HOLE = (-3.5, 3.5, 29.2, 37.8)                # the staircase's opening: x0, x1, z0, z1
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))

def noise(P, scale):
    """Smooth noise about 0, near +-1: lumps `scale` metres across, with smaller ones on them."""
    from mathutils import noise as mn
    P = np.asarray(P, float)
    Q = (P.reshape(-1, 3) / scale * 1.6 + 17.3).tolist()
    return np.array([mn.fractal(q, .9, 2.1, 3) for q in Q]).reshape(P.shape[:-1]) * 1.35


def mud(x, z):
    """The sea bed: banked up where the bow ploughed into it, 18 m deep at the stem, falling away aft."""
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
    y = np.interp(z, [-60, -10, 20, 60, 100, 134, 160, 240], [-8.5, -7.5, -5, -.5, 4.2, 6.6, 6.0, 5.2])
    hw = half(np.minimum(z, 133.5), 6.)
    d = np.hypot(np.maximum(np.abs(x) - hw, 0), np.maximum(z - 133.6, 0))
    bank = 1.1 * np.exp(-((d - 4.5) / 4.5) ** 2) - .5 * np.exp(-(d / 2.2) ** 2)
    y = y + bank * ss(60, 112, z) * (1 + .25 * noise(np.stack([x, 0 * x, z], -1), 16))
    P = np.stack([x, 0 * x, z], -1)
    return y + .35 * noise(P, 23) + .10 * noise(P, 5)


def warp(V):
    """What the fall and a century did: sag aft toward the break, a crease under the bridge, everything a little off."""
    V = np.array(V, float)
    x, y, z = V.T
    f = ss(26, -6, z)
    n1 = noise(V * A(1, .4, 1), 9)
    n2 = noise(V[:, [2, 0, 1]], 6)
    y2 = y - f * np.maximum(y - 1, 0) * (.62 + .2 * n1) - f ** 2 * 3
    y2 = y2 + n1 * (.05 + .9 * f) * ss(-2, 8, y)
    x2 = x + n2 * (.05 + .9 * f)
    # the crease: below the well deck her plates bulge where she bent
    c = np.exp(-((z - 73) / 3.2) ** 2) * ss(13, 9, y)
    x2 = x2 + np.sign(x) * c * .55 * np.sin((z - 73) * 1.4 + y * .5) * ss(2, 8, np.abs(x))
    return np.stack([x2, y2, z + noise(V[:, [1, 2, 0]], 7) * (.04 + .6 * f)], 1)


# ---------------------------------------------------------------- rusticles

def rusticle(p, L, r, lean=None, n=5):
    """One icicle of rust hanging from p: grown out of the plate at its head, lumpy, thinning to its foot."""
    k = max(3, min(6, int(L / .35) + 3 if L > .3 else 3))
    t = np.linspace(0, 1, k)
    w = .010 + .022 * L
    P = np.stack([rng.normal(0, w, k).cumsum() * .5, .06 * (L > .5) * (1 - t) - t * L, rng.normal(0, w, k).cumsum() * .5], 1)
    P -= P[0] * A(1, 0, 1)
    if lean is not None:
        P += np.asarray(lean) * (np.sin(t * 2.2) * .05)[:, None]
    top = rng.uniform(.10, .55)          # where it is thickest
    rr = r * np.interp(t, [0, top, (1 + top) / 2, 1], [.8, 1, .62, .06]) * rng.uniform(.68, 1.35, k)
    K.tube('rusticle', np.asarray(p) + P, rr, n)


def curtain(c, n, L):
    """What has run down from a seam or a port: a thick one or two, and thin ones beside."""
    n = unit(A(*n)); u = unit(np.cross(UP, n))
    w = rng.uniform(.05, .28)
    for i in range(rng.integers(2, 8)):
        l = float(np.clip(L * rng.lognormal(-.7, .8), .06, 3.4))
        rusticle(c + u * rng.normal(0, w) - UP * rng.uniform(0, .35) + n * .005, l, min(.05, (.006 + .014 * l ** .7) * rng.lognormal(0, .4)), n * .2, 3)


def fringe(path, per_m, mean, out=None, rmax=.075, p_long=.06):
    """Rusticles along a line: in clumps, each with its own length and thickness, long in the middle; stubs between."""
    Q = resample(path, .25)
    l = .25 * len(Q)
    at = lambda i: Q[int(i)] + (Q[int(i) + 1] - Q[int(i)]) * (i - int(i))
    for _ in range(rng.poisson(l * per_m / 5)):
        i0 = rng.uniform(0, len(Q) - 1.001)
        if noise(at(i0)[None], 3.5)[0] < -.2:
            continue
        w = min(.9, rng.gamma(1.4, .16)) + .03
        Lc = mean * rng.lognormal(-.05, .6) * (3.0 if rng.random() < p_long else 1)
        fat = rng.lognormal(0, .4)
        for _ in range(1 + rng.poisson(1 + w * 13)):
            ds = rng.normal(0, w)
            i = i0 + ds / .25
            if not 0 <= i < len(Q) - 1.001:
                continue
            L = float(np.clip(Lc * math.exp(-.5 * (ds / w) ** 2) * rng.uniform(.2, 1.2), .04, 3.4))
            r = min(rmax * 1.3, (.008 + .022 * L ** .65) * fat * rng.uniform(.6, 1.5))
            rusticle(at(i) + rng.normal(0, .025, 3) * A(1, .5, 1), L, r, out, 4 if r > .03 else 3)
    for _ in range(int(l * per_m * .5)):
        rusticle(at(rng.uniform(0, len(Q) - 1.001)), rng.uniform(.03, .13), rng.uniform(.006, min(.02, rmax)), out, 3)


# ---------------------------------------------------------------- what is kept of the ship

def keep_bow():
    """ship.py's hull fittings, superstructure sides and forecastle, less what has gone."""
    found = []
    port0, win0 = R.port, R.wall_window

    def port(c, n, r=.16, lit=False, rim=True):
        found.append((A(*c), unit(A(*n))))
        port0(c, n, r, False, rim)

    def window(c, n, w, h, lit, frame='white', bars=0, round_top=False):
        found.append((A(*c), unit(A(*n))))
        win0(c, n, w, h, False, frame, 0, round_top)
    R.port, R.wall_window = port, window
    R.hull()
    side = len(R.stations())
    for (g, m), ps in K.parts.items():
        ps[:] = [x for x in ps if not (m in ('white', 'black', 'gold') and len(x[0]) in (2 * side, 4 * side, 12 * side))]
    R.sides(); R.ends()
    gone = {'teak', 'rope', 'wire', 'gold', 'lampglow', 'greenlight', 'redlight', 'promglass', 'skyglass', 'domeglass', 'canvas', 'mast', 'buoy', 'dial', 'black_', 'red'}
    as_ = {'white': 'rust', 'black': 'rust', 'roof': 'rust', 'cowlred': 'rust', 'glass': 'dark', 'lit': 'dark', 'deck': 'silt', 'brass': 'rust', 'buff': 'rust', 'boat': 'rust', 'dark': 'dark', 'bronze': 'bronze'}
    parts = {}
    for (g, m), ps in K.parts.items():
        if m in gone:
            continue
        for V, F, U in ps:
            c = V[F].mean(1)
            ok = c[:, 2] > 6
            big = V[F].max(1) - V[F].min(1)
            if m == 'black':          # the black plating is made again, finer; chains, anchors and bollards stay
                ok &= (big.max(1) < 1.35) | (c[:, 1] > float(CD))
            # the rail that fell in 2024: 4.5 m on the port side
            ok &= ~((c[:, 0] < -1.2) & (c[:, 2] > 124.0) & (c[:, 2] < 128.6) & (c[:, 1] > BD + sheer(c[:, 2]) + .12) & (np.abs(c[:, 0]) > half(c[:, 2], 15) - .5))
            if m == 'deck':           # the decks amidships are laid again, with what has gone through them
                ok &= (c[:, 2] > FOC - 17) & (c[:, 1] < BD + 4) & ((c[:, 1] < AD - .5) | (c[:, 2] > FOC))
            if ok.any():
                parts.setdefault(('bow', as_.get(m, 'rust')), []).append((V, F[ok], np.zeros((len(V), 2))))
    K.parts.clear()
    K.parts.update(parts)
    return [(c, n) for c, n in found if n[1] < .5 and c[2] > 8 and c[1] > mud(c[0], c[2])]


def plating():
    """Her side, from the mud to the deck's edge, under one texture (bow.py) that carries its plates and rust."""
    Z = np.concatenate([np.linspace(4, 70, 60), np.linspace(70.7, 125, 84), np.linspace(125.5, 134.5, 24)])
    Z = np.unique(np.concatenate([Z] + [[c - .02, c + .02] for c in (FOC, HFRONT)]))
    for side in (1, -1):
        rows, uv = [], []
        for z in Z:
            lo = float(mud(side * half(min(z, 133), 5), z)) - 1.6
            y = np.linspace(min(lo, 9), shell_top(z), 30)
            zz = np.clip(z, -200, R.stem(y))
            rows.append(np.stack([half(zz, y) * side, y, zz], 1))
            d = float(BLACK(z)) - y
            d = np.where(d > 7, 7 + 1.5 * (1 - np.exp(-np.maximum(d - 7, 0) / 3)), np.maximum(d, Q_.TOP + .05))
            uv.append(np.stack([(Q_.Z0 - z) / Q_.W + 0 * y, 1 - (d - Q_.TOP) / Q_.H], 1))
        K.sheet('hull', np.array(rows), np.array(uv), flip=side > 0)
    # her portholes: a ring, a black hole, and here and there the glass
    out = []
    t = np.linspace(0, 2 * math.pi, 12, endpoint=False)
    for rep in range(2):
        for u, d, glass in Q_.ports():
            z = Q_.Z0 - u - rep * Q_.W
            y = float(BLACK(z)) - d
            if z < 64 or z > float(R.stem(y)) - 2.5 or y > shell_top(z) - .4:
                continue
            for side in (1, -1):
                if y < float(mud(side * half(z, y), z)) + .5:
                    continue
                c, n = skin(z, y, side, 0)
                a = unit(np.cross(UP, n)); b = np.cross(n, a)
                ring = lambda r, o: c + n * o + r * (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b)
                P = np.stack([ring(.165, .02), ring(.19, .055), ring(.225, .055), ring(.26, .0)])
                P = np.concatenate([P, P[:, :1]], 1)
                f = np.dot(np.cross(P[3, 0] - P[2, 0], P[3, 3] - P[2, 0]), n) < 0
                K.sheet('rust', P, flip=f)
                D = np.vstack([c + n * (.028 if glass else .012), ring(.17, .022)])
                f = np.dot(np.cross(D[1] - D[0], D[2] - D[0]), n) < 0
                K.add('glass' if glass else 'dark', D, [[0, 1 + i, 1 + (i + 1) % 12] for i in range(12)], None, flip=f)
                out.append((c, n))
    return out


def deck_with_holes(y, x1, z0, z1, hole, step=.6, rot=.95, wid=None):
    """A deck's plating, rusted through in places. Round its holes it is cut fine: ragged, sagging and thick."""
    xs = np.arange(-x1, x1 + .01, step)
    zs = np.arange(z0, z1 + .01, step)
    X, Z = np.meshgrid(xs, zs)
    if wid is not None:
        X = X / x1 * np.array([wid(z) for z in zs])[:, None]
    Y = y(Z) + .10 * noise(np.stack([X, 0 * X, Z], -1), 3)
    V = np.stack([X, Y, Z], -1)
    nz, nx = X.shape
    C = (V[:-1, :-1] + V[1:, :-1] + V[:-1, 1:] + V[1:, 1:]) / 4

    def sd(P, h):           # how far outside a hole's rectangle
        a, b, u, v = h
        dx, dz = np.maximum(a - P[..., 0], P[..., 0] - b), np.maximum(u - P[..., 2], P[..., 2] - v)
        return np.hypot(np.maximum(dx, 0), np.maximum(dz, 0)) + np.minimum(np.maximum(dx, dz), 0)

    def thin(P):            # how much plate is left; under 0, rusted through
        return rot - ss(30, 8, P[..., 2]) * .8 - noise(P * A(1, 0, 1), 4.2)
    far = min(sd(C, h) for h in hole[:0]) if False else np.min([sd(C, h) for h in hole], 0)
    main = sd(C, hole[0])
    t = thin(C)
    near = np.abs(main) < 1.6 * max(step, .7)
    some = ~near & ((np.abs(far) < 1.1 * step) | (np.abs(t) < .16))
    plain = ~near & ~some & (far > 0) & (t > 0)
    idx = np.arange(nz * nx).reshape(nz, nx)
    quad = lambda I, m: np.stack([I[:-1, :-1][m], I[:-1, 1:][m], I[1:, 1:][m], I[1:, :-1][m]], 1)
    K.add('silt', V, quad(idx, plain), None, flip=True)
    K.add('rust', V - A(0, .12, 0), quad(idx, plain), None)
    for sel, s in ((near, int(round(step / .13))), (some, max(2, int(round(step / .3))))):
        if not sel.any():
            continue
        # the coarse grid, cut s times finer
        a_, b_ = np.linspace(0, nz - 1, (nz - 1) * s + 1), np.linspace(0, nx - 1, (nx - 1) * s + 1)
        i, j = np.minimum(a_.astype(int), nz - 2), np.minimum(b_.astype(int), nx - 2)
        fi, fj = (a_ - i)[:, None, None], (b_ - j)[None, :, None]
        g = lambda di, dj: V[i + di][:, j + dj]
        W = (g(0, 0) * (1 - fi) + g(1, 0) * fi) * (1 - fj) + (g(0, 1) * (1 - fi) + g(1, 1) * fi) * fj
        m = np.repeat(np.repeat(sel, s, 0), s, 1)
        I = np.arange(W.shape[0] * W.shape[1]).reshape(W.shape[:2])
        F = quad(I, m)
        W = W.reshape(-1, 3)
        use, F = np.unique(F, return_inverse=True)
        F = F.reshape(-1, 4); W = W[use].copy()
        D = np.min([sd(W, h) for h in hole], 0)
        rag = .42 * noise(W, 1.9) + .20 * noise(W + 9, .55) + .10 * noise(W - 9, .17)
        left = np.minimum(D + rag + .1, (thin(W) + .16 * noise(W + 5, .9) + .10 * noise(W + 7, .3)) * 3)
        sag = np.clip(1 - D / (1.25 * max(step, .7)), 0, 1.4) ** 2
        W[:, 1] -= sag * (.16 + .34 * np.clip(noise(W + 3, 1.3) + .35, 0, 1.2)) + sag.clip(0, 1) * .05 * noise(W, .35)
        F = np.vstack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
        # cut along the line where it has gone, through the middle of triangles
        keep, rim, made, extra = [], [], {}, []

        def cut(i, j):
            kk = (min(i, j), max(i, j))
            if kk not in made:
                f_ = left[i] / (left[i] - left[j])
                made[kk] = len(W) + len(extra)
                extra.append(W[i] + (W[j] - W[i]) * np.clip(f_, .04, .96))
            return made[kk]
        for tri in F:
            on = left[tri] > 0
            if on.all():
                keep.append(tuple(tri)); continue
            if not on.any():
                continue
            poly, ends = [], {}
            for e in range(3):
                i, j = int(tri[e]), int(tri[(e + 1) % 3])
                if left[i] > 0:
                    poly.append(i)
                if (left[i] > 0) != (left[j] > 0):
                    q = cut(i, j); poly.append(q)
                    ends['out' if left[i] > 0 else 'in'] = q
            rim.append((ends['out'], ends['in']))
            keep += [(poly[0], poly[e], poly[e + 1]) for e in range(1, len(poly) - 1)]
        if extra:
            W = np.vstack([W, extra])
        if not keep:
            continue
        K.add('silt', W, np.array(keep), None, flip=True)
        # its broken edge, as thick as plate and planks
        if rim:
            rim = np.array(rim)
            th = .09 + .07 * np.clip(noise(W, .5), -1, 1)
            P = np.stack([W[rim[:, 0]], W[rim[:, 1]], W[rim[:, 1]] - A(0, 1, 0) * th[rim[:, 1]][:, None], W[rim[:, 0]] - A(0, 1, 0) * th[rim[:, 0]][:, None]], 1).reshape(-1, 3)
            K.add('rust', P, np.arange(len(P)).reshape(-1, 4), None)


def slab(c, w, l, yaw, tilt, roll, t=.06, mat='rust'):
    """A fallen plate, buckled."""
    n = 7
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, n), np.linspace(-l / 2, l / 2, n))
    h = noise(np.stack([u + c[0], 0 * u, v + c[2]], -1), 1.7) * .16
    P = np.stack([u, h, v], -1).reshape(-1, 3)
    cy, sy, ct, st, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(tilt), math.sin(tilt), math.cos(roll), math.sin(roll)
    M = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, ct, -st], [0, st, ct]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    P = P @ M.T + A(*c)
    K.add(mat, P, gridfaces(n, n), None)
    K.add(mat, P - A(0, t, 0), gridfaces(n, n), None, flip=True)


def decks():
    y = lambda d: deck_y(d)
    casing = (-2.6, 2.6, S(75.8) - 4.0, S(75.8) + 4.0)           # where the first funnel stood
    h = (HOLE[0], HOLE[1], HOLE[2], HOLE[3])
    deck_with_holes(y(BOAT), 13.7, 8, 75.6, [h, casing, (-2.2, 2.2, 18, 24)], wid=wside, step=.65)
    for i_, (d, st) in enumerate(((AD, 1.04), (BD, 1.17), (CD, 1.3))):
        h2 = (HOLE[0] + .2 + .25 * i_, HOLE[1] - .5 + .1 * i_, HOLE[2] + .5 * i_, HOLE[3] - .3 - .35 * i_)
        deck_with_holes(y(d), 12.5, 12, 70, [h2, casing], st, 1.0)
    # the shaft: beams under each deck's edge, stanchions, what is left of the lamps
    x0, x1, z0, z1 = HOLE
    for d in (BOAT, AD, BD, CD):
        yy = d + float(sheer(33)) - .16
        rim = lambda q: q + np.stack([.30 * noise(q + 4, 2.2), -.05 - .9 * np.clip(noise(q + 8, 2.6) - .25, 0, 1), .30 * noise(q + 6, 2.2)], 1)
        bar = [(-.07, -.22), (.07, -.22), (.07, -.19), (.02, -.17), (.02, .06), (-.02, .06), (-.02, -.17), (-.07, -.19)]
        for a, b in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
            n_ = unit(A((x0 + x1) / 2 - (a[0] + b[0]) / 2, 0, (z0 + z1) / 2 - (a[1] + b[1]) / 2))
            q = resample([A(a[0], yy, a[1]) - n_ * .25, A(b[0], yy, b[1]) - n_ * .25], .35)
            q = rim(q)
            for s_, e_ in ((0, int(len(q) * rng.uniform(.35, .5))), (int(len(q) * rng.uniform(.55, .7)), len(q))):
                if e_ - s_ > 2:
                    K.sweep('rust', q[s_:e_], bar)
            fringe(q - UP * .2, 5.0, .30, p_long=.14, rmax=.05)
            # the deck's beams, broken off and bent down into the hole
            for k_ in np.arange(.5, np.linalg.norm(A(*b) - A(*a)) - .3, .9):
                if rng.random() < .35:
                    continue
                o = A(a[0], yy + .02, a[1]) + (A(b[0], yy, b[1]) - A(a[0], yy, a[1])) * k_ / np.linalg.norm(A(*b) - A(*a))
                L, dr = rng.uniform(.2, 1.3), rng.uniform(.1, 1.0)
                t_ = np.linspace(0, 1, 6)
                tw = unit(np.cross(UP, n_)) * rng.normal(0, .25)
                K.sweep('rust', o - n_ * 1.1 + n_ * ((1.1 + L) * t_)[:, None] - UP * (dr * np.clip(t_ - .35, 0, 1) ** 1.8 * 2)[:, None] + tw * (t_ ** 2)[:, None], [(-.05, -.16), (.05, -.16), (.05, -.13), (.015, -.12), (.015, 0), (-.015, 0)])
            # planks that run out over nothing
            if abs(n_[2]) > .5:
                for x in np.arange(a[0], b[0], (.15 if b[0] > a[0] else -.15)):
                    if rng.random() < .72 or noise(A(x, d, a[1])[None], 1.1)[0] < -.35:
                        continue
                    L = min(1.3, rng.gamma(1.2, .22)) + .04
                    t_ = np.linspace(0, 1, 5)
                    o = A(x + rng.normal(0, .03), yy + .14, a[1]) - n_ * .75
                    K.sweep('rust', o + n_ * ((.75 + L) * t_)[:, None] - UP * ((.06 + .5 * L * rng.uniform(.1, .8)) * t_ ** 2.2)[:, None] + A(1, 0, 0) * (rng.normal(0, .16) * t_ ** 2)[:, None], [(-.055, 0), (.055, 0), (.045, .024), (-.05, .028)], caps=True)
        # cables and pipes that hang where they have come away
        for _ in range(7):
            ang = rng.uniform(0, 2 * math.pi)
            o = A(np.clip(4.2 * math.cos(ang), x0 - .05, x1 + .05), yy, np.clip((z0 + z1) / 2 + 5.4 * math.sin(ang), z0 - .05, z1 + .05))
            t_ = np.linspace(0, 1, 10)
            if rng.random() < .4:       # slung across a corner
                e = o + A(-o[0] * rng.uniform(.3, .9), -rng.uniform(0, .6), ((z0 + z1) / 2 - o[2]) * rng.uniform(.3, 1.2))
                q = o + (e - o) * t_[:, None] - UP * (4 * rng.uniform(.4, 1.2) * t_ * (1 - t_))[:, None]
            else:
                q = o + A(rng.normal(0, .2), -rng.uniform(.8, 3.2), rng.normal(0, .2)) * t_[:, None] + np.stack([np.sin(t_ * 5 + ang), 0 * t_, np.cos(t_ * 4 + ang)], 1) * (.09 * t_)[:, None]
            K.tube('rust', q, rng.uniform(.010, .026), 4)
            fringe(q, 1.6, .10, rmax=.018)
    for x in (x0 + .05, x1 - .05):
        for z in (z0 + .1, (z0 + z1) / 2, z1 - .1):
            for d0, d1 in ((AD, BOAT), (BD, AD), (CD, BD)):
                if rng.random() < .85:
                    K.rod('rust', (x, d0 + float(sheer(z)), z), (x + rng.normal(0, .05), d1 + float(sheer(z)) - .1, z), .08, 7)
    K.rod('rust', (x0 - .4, BOAT - .6, z0 + 2.2), (x1 - .6, AD + .7, z0 + 5.2), .10, 7)
    K.rod('rust', (x1 + .2, AD - .1, z1 - 2.0), (x0 + 1.4, BD + .2, z1 - 3.8), .09, 7)
    for x, z, d in ((-2.2, 30.5, AD), (2.5, 35.6, AD), (-2.6, 36.2, BD)):     # light fittings, still hanging by their wires
        yy = d + 2.5
        K.rod('rust', (x, yy, z), (x + .06, yy - .7, z), .012, 4)
        K.lathe('bronze', [(.02, -.22), (.10, -.18), (.16, -.06), (.15, -.02), (.04, .02)], (x + .06, yy - .7, z), 12)
    # the forward end: bridge. The house is gone to its sill; the telemotor stands
    yb = BOAT + float(sheer(BP(2797)))
    za, zb = BP(2745), BP(2850)
    for p, q in (((-4.4, za), (4.4, za)), ((4.4, za), (4.4, zb)), ((4.4, zb), (-4.4, zb)), ((-4.4, zb), (-4.4, za))):
        K.sweep('rust', resample([(p[0], yb + .04, p[1]), (q[0], yb + .04, q[1])], .5), [(-.06, 0), (.06, 0), (.05, .17), (-.05, .16)])
    zt = za + 1.7
    K.lathe('telemotor', [(.36, yb), (.36, yb + .05), (.33, yb + .07), (.30, yb + .09), (.20, yb + .20), (.16, yb + .30), (.15, yb + .62), (.18, yb + .66), (.18, yb + .70), (.15, yb + .73), (.16, yb + .84), (.22, yb + .90), (.23, yb + .95), (.10, yb + .98), (0, yb + .99)], (0, 0, zt), 28, 40)
    K.lathe('telemotor', [(0, -.30), (.13, -.30), (.15, -.27), (.15, -.20), (.19, -.18), (.19, .16), (.16, .19), (.10, .26), (0, .27)], (0, yb + 1.10, zt), 26, 40, axis='z')
    K.lathe('telemotor', [(0, -.60), (.035, -.60), (.035, -.46), (.085, -.45), (.095, -.40), (.085, -.35), (.045, -.34), (.045, -.28)], (0, yb + 1.10, zt), 18, 40, axis='z')
    for s in (1, -1):
        K.lathe('telemotor', [(.0, -.06), (.055, -.06), (.06, -.02), (.06, .04), (.04, .07), (0, .07)], (s * .20, yb + 1.12, zt + .02), 14, 40, axis='x')
        K.rod('telemotor', (s * .24, yb + .10, zt + .1), (s * .24, yb + 1.05, zt + .1), .022, 6)
    for a_ in np.linspace(0, 2 * math.pi, 9)[:-1]:
        K.blob('telemotor', (.33 * math.cos(a_), yb + .075, zt + .33 * math.sin(a_)), (.025, .02, .025), 6, 3)
    # the stub of the bridge's breast, bent
    xs = np.linspace(-6.4, 6.4, 22)
    F = lambda x: R.BRK - .25 - 1.1 * (x / 6.4) ** 2
    P = np.array([[(x + .1 * math.sin(x * 3), yb + h * (.42 + .30 * math.sin(x * 1.7 + 1)), F(x) - h * (.15 + .2 * math.sin(x * 1.1))) for h in (0, .5, 1)] for x in xs])
    K.sheet('rust', P)
    # the officers' house: its walls folded outward and down
    for i in range(22):
        z = rng.uniform(42, 62)
        s = rng.choice([-1, 1])
        slab((s * rng.uniform(5.5, 10.5), BOAT + float(sheer(z)) + rng.uniform(.1, .5), z), rng.uniform(1.2, 2.6), rng.uniform(1.5, 4.2), rng.uniform(-.5, .5), rng.normal(0, .12), rng.normal(0, .22) - s * .1)
    for s in (-1, 1):
        zs = np.linspace(43, 62, 24)
        for side_h in (1.0,):
            P = np.array([[(s * (6.95 + t * (.5 + .7 * math.sin(z * .9 + s))), BOAT + float(sheer(z)) + t * max(.15, 1.1 + .9 * math.sin(z * .55 + 2 * s)), z) for t in (0, .35, .7, 1)] for z in zs])
            K.sheet('rust', P)
    # one davit of the forward ones still stands, cranked out; stubs of others
    z = BP(2681)
    for e, up in ((-1, 1), (1, .0)):
        zz = z + e * 3.1
        yb2 = BOAT + float(sheer(zz))
        K.box('rust', (-14.0, yb2, zz - .45), (-13.1, yb2 + .55, zz + .45))
        if up:
            pts = [(-13.5, yb2 + .5, zz), (-13.75, yb2 + 1.4, zz), (-14.1, yb2 + 2.4, zz), (-14.7, yb2 + 3.2, zz), (-15.5, yb2 + 3.65, zz), (-16.2, yb2 + 3.7, zz)]
            K.tube('rust', resample(pts, .3), np.linspace(.17, .08, len(resample(pts, .3))), 8)
            fringe(pts[2:], 5, .35)
    # edges: rust hanging from every deck's lip
    for d, z1_ in ((BOAT, 75), (AD, 75.5), (BD, 79)):
        for s in (1, -1):
            fringe([(s * (wside(z) + .05), d + float(sheer(z)) - .1, z) for z in np.linspace(10, min(z1_, 77), 60)], 2.6, .55, (s, 0, 0))
    for d, z in ((AD, HFRONT - .0), (BOAT, HFRONT - 1.0)):
        fringe([(x * 13.8, d + float(sheer(z)) - .05, z - .9 * x * x + .14) for x in np.linspace(-1, 1, 30)], 4.5, .45, (0, 0, 1))


def foremast():
    """The foremast, fallen back across the well deck onto the bridge."""
    a = A(0, BD + float(sheer(S(35.6))) + .5, S(36.0))
    pts = [a, A(-.4, 16.6, 88), A(-1.0, 18.4, 78), A(-1.5, 19.8, 70.5), A(-1.9, 20.3, 64)]
    Q = resample(pts, .7)
    K.tube('rust', Q, np.linspace(.48, .36, len(Q)), 12, cap=True)
    fringe(Q - A(0, .36, 0), 5, .40, p_long=.10)
    # the doorway the lookouts climbed from
    K.box('dark', (-.14, 17.3, 85.2), (.20, 17.34, 86.4))


def rusts(openings):
    B, C = deck_y(BD), deck_y(CD)
    for s in (1, -1):
        edge = [(s * (float(half(z, B(z))) + .05), float(B(z)) + .02, z) for z in np.linspace(FOC, 133.6, 80)]
        fringe(edge, 5.0, .42, (s * .3, 0, 0), p_long=.08)
        fringe(edge[44:], 7.0, .55, (s * .3, 0, 0), p_long=.14)
        well = [(s * (float(half(z, C(z))) + .05), float(C(z)) + 1.1, z) for z in np.linspace(HFRONT, FOC, 30)]
        fringe(well, 4, .6, (s * .5, 0, 0))
        # from the rails
        for h in (1.07, .75, .45):
            run = [np.array([(s * max(.05, float(half(z, B(z))) - .13), float(B(z)) + h, z) for z in np.linspace(a, b, max(4, int((b - a) / .35)))]) for a, b in (((FOC, 124), (128.6, 133.4)) if s < 0 else ((FOC, 133.4),))]
            for q in run:       # the rod itself, grown thick and lumpy
                K.tube('rusticle', q + rng.normal(0, .006, q.shape), np.abs(.020 + .018 * noise(q, .7) + rng.normal(0, .005, len(q))).clip(.012), 4)
                fringe(q, 6.5 if h > 1 else 4.5, .17, rmax=.024)
        # in streaks down her side
        for _ in range(170):
            z = 64 + 69 * rng.random() ** .7
            y = rng.uniform(mud(s * half(z, 9), z) + 1.2, float(BLACK(z)))
            c, n = skin(z, y, s, .02)
            if noise(c[None], 6)[0] > -.2:
                curtain(c, n, min(2.4, rng.gamma(1.6, .42)))
        # round the hawse pipe and the anchor
        c, n = skin(S(11.2), 10.9, s, .25)
        fringe([c + A(0, .1, -.9), c + A(0, .9, 0), c + A(0, .1, .9)], 10, .8, n, p_long=.2)
        fringe([c + A(0, -.8, -.8), c + A(0, -.8, .8)], 12, .5, n, p_long=.2)
    for c, n in openings:
        if n[1] > .5:
            continue
        curtain(c - UP * .10, n, rng.gamma(1.8, .4))
    # the stem
    ys = np.linspace(9.5, 15.6, 30)
    fringe([(0, y, float(R.stem(y)) + .04) for y in ys], 9, .5, (0, 0, .4))
    # the anchor crane's jib
    zc = S(9.5); yb = float(B(zc))
    fringe([(0, yb + .9 + t * 3.3, zc + t * 6.8) for t in np.linspace(.05, 1, 12)], 9, .35)


def floor():
    """The mud, the clutter on it."""
    g = lambda a, b, fine, far, lo, hi: np.unique(np.concatenate([np.arange(lo, hi + .01, fine), np.arange(hi, b, far), np.arange(lo, a, -far)]))
    xs = g(-95, 95, 1.1, 5, -26, 26)
    zs = g(-50, 215, 1.1, 5, 88, 162)
    X, Z = np.meshgrid(xs, zs)
    P = np.stack([X, mud(X, Z), Z], -1)
    K.add('mud', P, gridfaces(*X.shape), np.stack([X / 2.6, Z / 2.6], -1), flip=False)
    for i in range(300):       # clinker, coal and lumps of clay
        a = rng.uniform(0, 2 * math.pi)
        r = rng.gamma(2, 9)
        x, z = math.cos(a) * r * 1.2, 134 + math.sin(a) * r
        if abs(x) < float(half(min(z, 133), 7)) + .5 and z < 134.5:
            continue
        k = min(.16, rng.gamma(1.5, .035) + .02)
        K.blob('clay' if rng.random() < .7 else 'rust', (x, float(mud(x, z)) + k * .2, z), (k * rng.uniform(.8, 1.8), k * .7, k * rng.uniform(.8, 1.8)), 6, 4)
    # the fallen length of rail, on the mud under the port bow
    xr, zr = -9.5, 127
    for t in np.linspace(0, 4.5, 4):
        p = A(xr, float(mud(xr, zr + t)) + .10, zr + t)
        K.rod('rust', p, p + A(-1.0, .10, .06), .03, 5)
    for h in (.28, .55, .80, 1.0):
        K.rod('rust', (xr - h, float(mud(xr, zr)) + .14, zr), (xr - h, float(mud(xr, zr + 4.5)) + .16, zr + 4.5), .022, 5)
    for i in range(30):
        s = rng.choice([-1, 1])
        z = rng.uniform(60, 125)
        x = s * (float(half(z, 4)) + rng.gamma(2, 2.0) + .5)
        slab((x, float(mud(x, z)) + .10, z), rng.uniform(.4, 1.8), rng.uniform(.4, 2.2), rng.uniform(0, 3), rng.normal(0, .2), rng.normal(0, .2))


def life():
    """What lives there: anemones, a few sea whips."""
    B = deck_y(BD)
    for i in range(60):
        s = rng.choice([-1, 1])
        z = rng.uniform(98, 133)
        w = float(half(z, B(z)))
        if i < 34:       # anemones on the hull's lip and the deck gear
            p = A(s * (w - rng.uniform(0, .25)), float(B(z)) + .03, z)
            k = rng.uniform(.035, .075)
            K.lathe('life', [(k * .7, 0), (k * .55, k * .8), (k * .9, k * 1.1)], p, 8)
            for a in np.linspace(0, 2 * math.pi, 10)[:-1]:
                K.tube('life', [p + A(0, k * 1.05, 0), p + A(math.cos(a) * k * 1.1, k * 1.6, math.sin(a) * k * 1.1), p + A(math.cos(a) * k * 1.9, k * 1.35, math.sin(a) * k * 1.9)], [k * .14, k * .12, k * .03], 3)
        else:           # sea whips on the rail's foot
            p = A(s * (w - .1), float(B(z)) + 1.05, z)
            L = rng.uniform(.3, .8)
            t = np.linspace(0, 1, 7)
            q = p + np.stack([s * .25 * L * t ** 2, L * t, .15 * L * np.sin(t * 5)], 1)
            K.tube('life', q, .012 * (1.2 - t), 4)


def walks():
    """Where you can hover along: the mud before the bow, the forecastle, the bridge, the staircase's edge."""
    K.group = 'walk'

    def patch(x0, x1, z0, z1, ok, y, res=.5):
        for x in np.arange(x0, x1, res):
            for z in np.arange(z0, z1, res):
                if all(ok(x + a, z + b) for a in (0, res) for b in (0, res)):
                    K.add('walk', [(x + a, float(y(x + a, z + b)), z + b) for a, b in ((0, 0), (0, res), (res, res), (res, 0))], [[0, 1, 2, 3]])
    patch(-22, 22, 108, 154, lambda x, z: abs(x) > float(half(min(z, 133.9), 8)) + 1.0 or z > 135.2, lambda x, z: mud(x, z) + .05, 1.0)
    patch(-8, 3, 136, 143, lambda x, z: True, lambda x, z: np.full(np.shape(x), 14.9), 1.0)      # level with her rail, off the bow
    B, D = deck_y(BD), deck_y(BOAT)
    patch(-11, 11, FOC + .5, 131, lambda x, z: abs(x) < float(half(z, 15)) - .9 and not (abs(x) < 1.0 and S(9.5) - 1 < z < S(9.5) + 8) and not (abs(x) < 2.2 and S(30.3) < z < S(24)), lambda x, z: B(z) + .05)
    patch(-12, 12, 60, 75, lambda x, z: not (abs(x) < .6 and BP(2745) + 1.0 < z < BP(2745) + 2.4) and z < R.BRK - 1.6 - 1.1 * (x / 6.4) ** 2, lambda x, z: D(z) + .06)
    x0, x1, z0, z1 = HOLE
    patch(-9, 9, 24, 60, lambda x, z: not (x0 - .5 < x < x1 + .5 and z0 - .5 < z < z1 + .5), lambda x, z: D(z) + .06)
    K.group = 'bow'


COL = {k: A(*v) for k, v in dict(rust=(.240, .092, .044), orange=(.44, .160, .050), ochre=(.40, .215, .085), dark=(.070, .046, .034), pale=(.36, .325, .265), mud=(.33, .30, .245), clay=(.27, .245, .20), life=(.42, .35, .30), bronze=(.17, .115, .05), verd=(.10, .13, .085)).items()}


def paint(mat, V, N):
    """Each point's own colour."""
    n = len(V)
    mix = lambda a, b, t: a + (b - a) * np.clip(np.broadcast_to(t, (n,)), 0, 1)[:, None]
    if mat in ('mud', 'clay'):
        c = mix(np.tile(COL['mud'] if mat == 'mud' else COL['clay'], (n, 1)), COL['rust'], .22 * ss(.1, .9, noise(V, 7)) * ss(14, 2, np.abs(np.abs(V[:, 0]) - half(np.minimum(V[:, 2], 133), 6))))
        return c * (1 + .18 * noise(V, 3))[:, None]
    if mat == 'life':
        return np.tile(COL['life'], (n, 1)) * (1 + .3 * noise(V, 1))[:, None]
    if mat in ('bronze', 'telemotor'):
        return mix(np.tile(COL['bronze'], (n, 1)), COL['verd'], .4 + .6 * noise(V, .8))
    if mat == 'hull':        # its colours are its texture's
        return np.full((n, 3), .62) * (1 + .15 * noise(V, 9))[:, None]
    if mat == 'glass':
        return np.full((n, 3), .05)
    if mat == 'dark':
        return np.full((n, 3), .004)
    # rust: blotches, and streaks that run down
    st = noise(V * A(1, .16, 1), 1.1)
    c = mix(np.tile(COL['rust'], (n, 1)), COL['orange'], .35 + .8 * noise(V, 4) + .35 * st)
    c = mix(c, COL['ochre'], .35 * ss(.35, 1.0, noise(V[:, [1, 2, 0]], 2.6) + .4 * st))
    c = mix(c, COL['dark'], 1.0 * ss(.15, .9, noise(V[:, [2, 0, 1]] * A(1, 1, .3), 5) - .3 * st))
    if mat == 'rusticle':     # redder than the plate, and darker here and there
        c = mix(np.tile(COL['orange'], (n, 1)), COL['rust'], .45 + .6 * noise(V, .5))
        c = mix(c, COL['dark'], .55 * ss(.2, .9, noise(V + 9, .35)))
    else:     # marine snow lies on whatever faces up
        c = mix(c, COL['pale'], ss(.35, .95, N[:, 1]) * (.72 + .45 * noise(V, 2.2) + .2 * noise(V, .9)))
    return c


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    out = args[0]
    samples = int(args[1]) if len(args) > 1 else 64
    op = keep_bow()
    K.group = 'bow'
    op += plating(); decks(); foremast(); rusts(op); life()
    # bend it all, then lay the sea bed under it
    walks()
    for k, ps in K.parts.items():
        K.parts[k] = [(warp(V) if not (k[0] == 'walk') else V, F, U) for V, F, U in ps]
    K.group = 'bow'
    floor()
    # texture by where a point is and which way it faces, 1 = a metre
    for (g, m), ps in list(K.parts.items()):
        if g == 'walk' or m in ('mud', 'dark', 'hull', 'glass'):
            continue
        new = []
        for V, F, U in ps:
            T = np.vstack([F[:, :3], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
            fn = np.abs(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])).sum(0)
            ax = 1 if m == 'silt' else int(fn.argmax())      # one way for a whole piece: a change midway smears
            uv = V[:, [[2, 1], [0, 2], [0, 1]][ax]] + .25 * V[:, [ax]]
            c0 = V - V.mean(0)
            sv, Vt = np.linalg.svd(c0, full_matrices=False)[1:] if len(V) > 11 else ((1, 1, 1), None)
            if m == 'rust' and Vt is not None and sv[0] > 3 * sv[1] and sv[1] < 2.2 * sv[2]:     # a pole: round it and along it
                p_, q_ = c0 @ Vt[1], c0 @ Vt[2]
                uv = np.stack([c0 @ Vt[0], np.abs(np.arctan2(q_, p_)) * np.hypot(p_, q_).mean()], 1)
            new.append((V, F, uv))
        K.parts[(g, m)] = new
    walk = {k: K.parts.pop(k) for k in list(K.parts) if k[0] == 'walk'}
    R.split(K, [52, 98])
    tot = {}
    for (g, m), ps in K.parts.items():
        tot[m] = tot.get(m, 0) + sum(len(p[1]) * (p[1].shape[1] - 2) for p in ps)
    print('triangles', K.tris(), sorted(tot.items(), key=lambda t: -t[1]))
    import bpy
    objs = to_blender(K, {m: dict(color=(.2, .15, .1)) for m in tot})
    # the lamps of the submersibles that lit it: pools of light with the dark between
    lamps = [((-9, 20, 146), (-1, 13, 130), 46000, .9), ((14, 12, 146), (3, 11, 131), 30000, .7), ((-17, 11, 138), (-4, 11, 124), 26000, .8), ((-14, 24, 116), (-8, 14, 118), 14000, .9), ((5, 25, 122), (0, 14.5, 112), 16000, .7), ((-8, 27, 100), (-1, 14, 92), 16000, .8),
             ((7, 28, 82), (0, 19, 70), 16000, .8), ((-9, 27, 60), (0, 19, 56), 9000, .9), ((1.5, 29, 34), (0, 12, 33.5), 22000, .8), ((-30, 14, 118), (-9, 10, 108), 26000, .8), ((30, 12, 100), (11, 9, 94), 20000, .8)]
    from mathutils import Vector
    for p, t, e, ang in lamps:
        li = bpy.data.lights.new('l', 'SPOT'); li.energy = e; li.spot_size = ang * 1.6; li.spot_blend = .9; li.shadow_soft_size = .35
        ob = bpy.data.objects.new('l', li); bpy.context.scene.collection.objects.link(ob)
        b = lambda q: Vector((-q[0], -q[2], q[1]))
        ob.location = b(p)
        ob.rotation_euler = (b(t) - b(p)).to_track_quat('-Z', 'Y').to_euler()
    col = bake_vertices(objs, 'DIFFUSE', samples)
    sc = bpy.context.scene
    if sc.world is None:
        sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = 3
    ao = bake_vertices(objs, 'AO', 32, 'AO')
    for ob in objs:
        ob.data.color_attributes.remove(ob.data.color_attributes['AO'])
    hid = covered(objs)
    allc = np.concatenate([v.mean(1) for v in col.values()])
    k = np.percentile(allc, 95)
    print('lamps: median %.3f, 95%% %.3f' % (np.median(allc), k))
    for ob in objs:
        m = ob.name.split('.')[1]
        me = ob.data
        co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        no = np.array([v.normal[:] for v in me.vertices])
        V = np.stack([-co[:, 0], co[:, 2], -co[:, 1]], 1); N = np.stack([-no[:, 0], no[:, 2], -no[:, 1]], 1)
        l = smooth_colors(ob, fill_buried(ob, col[ob.name], 0, hid[ob.name]), 1).mean(1) / k
        a = smooth_colors(ob, fill_buried(ob, ao[ob.name], .1, hid[ob.name]), 1).mean(1)
        l = l / (1 + .3 * l)
        c = paint(m, V, N) * (.16 * a + l)[:, None] * 1.25
        set_colors(ob, np.sqrt(np.clip(c, 0, 1)))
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

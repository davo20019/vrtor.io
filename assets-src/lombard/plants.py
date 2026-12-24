"""Hedges, hydrangeas and trees. Beds come from the plan, tree crowns from the laser survey's canopy, colours from the drone map."""
import numpy as np, cv2
from scipy.ndimage import map_coordinates, maximum_filter, gaussian_filter, label
from shapely.geometry import Point, LineString, Polygon
from shapely.prepared import prep
from shapely.ops import unary_union

def leaf(m, mat, C, D, U, L, W, col, fold=.25):
    """Many leaves at once: base C, direction D, upward side U, length L, width W: four triangles folded along the midrib."""
    S = np.cross(D, U); S /= np.linalg.norm(S, axis=1)[:, None] + 1e-9; U = np.cross(S, D); L, W = L[:, None], W[:, None]
    tip, mid = C + D * L - U * L * .18, C + D * L * .5; a, b = mid + S * W / 2 + U * W * fold, mid - S * W / 2 + U * W * fold; n = len(C)
    P = np.stack([C, a, tip, b], 1).reshape(-1, 3); i = np.arange(n)[:, None] * 4; F = np.r_[i + [0, 1, 2], i + [0, 2, 3]]
    k = np.array([.72, 1, 1.12, 1])[None, :, None]; N = np.repeat(U[:, None], 4, 1).reshape(-1, 3)
    m.add(mat, P, F, np.tile([(0, 0), (1, .5), (0, 1), (-1, .5)], (n, 1)), (col[:, None] * k).reshape(-1, 3), N)

def rnd(rng, n): v = rng.normal(size=(n, 3)); return v / np.linalg.norm(v, axis=1)[:, None]
def tint(rng, n, c, v=.18): return np.clip(np.array(c) * (1 + rng.normal(0, v, (n, 1))) * (1 + rng.normal(0, .05, (n, 3))), .01, 1)

def ball(m, rng, c, r, col, mat='petal'):
    """A mophead hydrangea: a low dome of small four-petalled florets over a solid core."""
    n = int(26 + 160 * r); d = rnd(rng, n); d[:, 1] = np.abs(d[:, 1]) * 1.1 - .25; d /= np.linalg.norm(d, axis=1)[:, None]; p = c + d * r * [1, .8, 1]
    t = np.cross(d, rnd(rng, n)); t /= np.linalg.norm(t, axis=1)[:, None]; b = np.cross(d, t); s = r * .36; cc = tint(rng, n, col, .10) * (.72 + .28 * np.clip(d[:, 1:2] + .5, 0, 1))
    P = np.stack([p + t * s, p + b * s, p - t * s, p - b * s], 1).reshape(-1, 3); i = np.arange(n)[:, None] * 4; m.add(mat, P, np.r_[i + [0, 1, 2], i + [0, 2, 3]], None, np.repeat(cc, 4, 0), np.repeat(d, 4, 0))

def hydrangea(m, rng, x, y, z, s, colours, flowers=1.):
    n = int(100 * s ** 1.5) + 14; a = rng.uniform(0, 2 * np.pi, n); q = np.sqrt(rng.random(n)); r = q * s * .55; top = s * .62 * np.sqrt(np.clip(1 - q ** 2 * .8, 0, 1)); hgt = top * rng.uniform(.45, 1, n)
    C = np.c_[x + np.cos(a) * r, y + hgt, z + np.sin(a) * r]; D = np.c_[np.cos(a) * (.5 + q), rng.uniform(-.25, .5, n), np.sin(a) * (.5 + q)] + rnd(rng, n) * .35; D /= np.linalg.norm(D, axis=1)[:, None]
    yellow = rng.random(n) < .10; col = tint(rng, n, (.17, .30, .055)); col[yellow] = tint(rng, yellow.sum(), (.42, .36, .07)); leaf(m, 'leaf', C, D, np.tile([0, 1., 0], (n, 1)), rng.uniform(.10, .17, n), rng.uniform(.065, .10, n), col * (.45 + .55 * (hgt / (s * .62)))[:, None])
    for _ in range(rng.poisson(5.5 * s * s * flowers)):
        a = rng.uniform(0, 2 * np.pi); q = np.sqrt(rng.random()) * .95; ball(m, rng, np.array([x + np.cos(a) * q * s * .55, y + s * .62 * np.sqrt(1 - q * q * .8) + .03, z + np.sin(a) * q * s * .55]), rng.uniform(.065, .105), colours[rng.integers(len(colours))])

PINK = [(.80, .50, .58), (.86, .70, .72), (.88, .84, .80), (.74, .30, .42), (.62, .50, .72), (.85, .78, .68)]; DRY = [(.55, .40, .28), (.80, .66, .58), (.86, .80, .74)]

def hedge(m, rng, line, w, ht, h, col=(.14, .24, .06)):
    """A clipped hedge along a line: a closed box of foliage with small leaves standing off its skin."""
    L = line.length; t = np.arange(0, L, .28); p = np.array([line.interpolate(s).coords[0] for s in t]); 
    if len(p) < 3: return
    T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; N = np.c_[-T[:, 1], T[:, 0]]; y = h(p[:, 0], p[:, 1]); prof = np.array([(-.5, -.1), (-.5, .82), (-.36, 1), (.36, 1), (.5, .82), (.5, -.1)]); k = len(prof)
    P = np.array([[[p[i, 0] + N[i, 0] * a * w, y[i] + b * ht, p[i, 1] + N[i, 1] * a * w] for a, b in prof] for i in range(len(p))]); P += rng.normal(0, .012, P.shape)
    c = P.mean(1, keepdims=True); nn = P - c; nn /= np.linalg.norm(nn, axis=-1)[..., None]; i, j = np.meshgrid(np.arange(len(p) - 1), np.arange(k - 1), indexing='ij'); q = (i * k + j).ravel(); F = np.r_[np.c_[q, q + k, q + k + 1], np.c_[q, q + k + 1, q + 1]]
    m.add('hedge', P.reshape(-1, 3), F, np.stack([np.repeat(t[:, None], k, 1), np.tile(np.cumsum([0, .8, .2, .7, .2, .8]) * .5, (len(p), 1))], -1).reshape(-1, 2), np.array(col) * .8, nn.reshape(-1, 3)); twigs(rng, P.reshape(-1, 3), nn.reshape(-1, 3), F, int(L * 34), .15, np.array(col) * 1.1)
    n = int(L * 12); u = rng.uniform(0, L, n); i = np.minimum((u / .28).astype(int), len(p) - 1); a = rng.uniform(-.5, .5, n); side = rng.random(n) < .5; b = np.where(side, rng.uniform(.1, .95, n), 1.); a = np.where(side, np.sign(a) * .5, a)
    C = np.c_[p[i, 0] + N[i, 0] * a * w + T[i, 0] * (u - t[i]), y[i] + b * ht, p[i, 1] + N[i, 1] * a * w + T[i, 1] * (u - t[i])]; D = np.c_[N[i, 0] * a * 2, np.where(side, .3, .9), N[i, 1] * a * 2] + rnd(rng, n) * .6; D /= np.linalg.norm(D, axis=1)[:, None]
    leaf(m, 'leaf', C, D, rnd(rng, n), rng.uniform(.04, .065, n), rng.uniform(.03, .045, n), tint(rng, n, np.array(col) * 1.25))

def trunk(m, rng, x, y, z, ht, r, crown, lean=.12, col=(.24, .20, .16), forks=5):
    b = np.array([x, y - .2, z]); d = np.array([rng.normal(0, lean), 1, rng.normal(0, lean)]); k = b + d * ht; m.tube('bark', [b, b + d * ht * .5 + rng.normal(0, .05, 3), k], r, 8, col)
    for i in range(forks):
        a = 2 * np.pi * (i + rng.random() * .6) / forks; e = k + np.array([np.cos(a) * crown * .6, crown * rng.uniform(.25, .7), np.sin(a) * crown * .6]); m.tube('bark', [k, (k + e) / 2 + rng.normal(0, .08, 3) * crown * .3, e], r * .45, 5, col)

def body(m, rng, x, z, y0, r, lo, top, H, h, col):
    """The mass of a crown: rings that follow the canopy's measured height above and close underneath, lumpy like foliage."""
    nu, nv = (18, 13) if r > 2.2 else (14, 10); th = np.arange(nu) / nu * 2 * np.pi; ph = np.linspace(-np.pi / 2, np.pi / 2, nv); cy = y0 + (lo + top) / 2; hh = (top - lo) / 2; P = np.zeros((nv, nu, 3)); lump = gaussian_filter(rng.normal(0, 1, (nv, nu)), (.9, .9), mode=('nearest', 'wrap')); lump *= .10 / (lump.std() + 1e-6)
    for i, p in enumerate(ph):
        for j, t in enumerate(th):
            R = r * np.cos(p) ** .75 * (1 + lump[i, j] * np.cos(p)); X, Z = x + np.cos(t) * R, z + np.sin(t) * R; Y = cy + hh * np.sin(p) * (1 + lump[i, j] * .5); v = H(X, Z) if p > .15 else 0
            if v > lo + .4: Y = Y * .82 + min(float(h(X, Z)) + v - .12, y0 + top) * .18
            P[i, j] = X, Y, Z
    c = np.array([x, cy, z]); N = np.cross(np.roll(P, -1, 1) - np.roll(P, 1, 1), np.gradient(P, axis=0)); N /= np.linalg.norm(N, axis=-1)[..., None] + 1e-9; N *= np.where(((P - c) * N).sum(-1) < 0, -1, 1)[..., None]; N[0], N[-1] = [0, -1, 0], [0, 1, 0]
    i, j = np.meshgrid(np.arange(nv - 1), np.arange(nu), indexing='ij'); i, j = i.ravel(), j.ravel(); q = (j + 1) % nu; F = np.r_[np.c_[i * nu + j, i * nu + q, (i + 1) * nu + q], np.c_[i * nu + j, (i + 1) * nu + q, (i + 1) * nu + j]]
    C = np.array(col) * (.42 + .5 * (np.arange(nv) / (nv - 1)))[:, None, None] * (1 + lump[..., None] * 1.6); m.add('foliage', P.reshape(-1, 3), F, np.c_[P[..., 0].ravel() + P[..., 1].ravel() * .5, P[..., 2].ravel() + P[..., 1].ravel() * .5], np.clip(C, .01, 1).reshape(-1, 3), N.reshape(-1, 3)); return P.reshape(-1, 3), N.reshape(-1, 3), F

TWIGS = []
def twigs(rng, P, N, F, n, size, col):
    """Sprigs over a surface, evenly by area: base, the way it faces, size, colour. Drawn as instances near by."""
    Q = P[F]; a = np.linalg.norm(np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]), axis=1); i = rng.choice(len(F), size=n, p=a / a.sum()); b = rng.dirichlet((1, 1, 1), n)[..., None]; C = (Q[i] * b).sum(1); o = (N[F][i] * b).sum(1); o /= np.linalg.norm(o, axis=1)[:, None] + 1e-6
    TWIGS.append(np.c_[C, o, rng.uniform(.8, 1.25, n) * size, np.clip(np.array(col) * (1 + rng.normal(0, .16, (n, 1))), .01, 1)])

def crown(m, rng, P, N, r, col, size, near):
    """Leaves standing off the crown's body, so its outline and surface are leaves and never a smooth ball."""
    n = int((300 if near else 90) * r * r * (.13 / size) ** 1.5 * (1 if near else 1.4)); n = min(int(n * .6), 3000 if near else 650); i = rng.integers(len(P), size=n); j = rng.integers(len(P), size=n); k = np.linalg.norm(P[i] - P[j], axis=1) < r * .7; j = np.where(k, j, i); t = rng.random((n, 1)) * .6; C = P[i] * (1 - t) + P[j] * t; o = N[i] * (1 - t) + N[j] * t; o /= np.linalg.norm(o, axis=1)[:, None] + 1e-6
    C = C + o * rng.uniform(-.02, 1.1, (n, 1)) * size + rnd(rng, n) * size * .5; D = o * .7 + rnd(rng, n) * .75 + [0, -.2, 0]; D /= np.linalg.norm(D, axis=1)[:, None]; y = np.clip((C[:, 1] - P[:, 1].min()) / (np.ptp(P[:, 1]) + .1), 0, 1)
    leaf(m, 'leaf', C, D, o + rnd(rng, n) * .35, rng.uniform(.8, 1.25, n) * size, rng.uniform(.55, .8, n) * size, tint(rng, n, col) * (.62 + .5 * y)[:, None])

def build(D, m, g, houses, others=()):
    global GROUND; h, rng = g['h'], np.random.default_rng(11); GROUND = lambda x, z: float(h(x, z)); G = np.load(D + '/work/grids.npz'); X0, Z1 = float(G['X0']), float(G['Z1']); O = cv2.imread(D + '/work/ortho_ground.png')[..., ::-1]; st = {}
    road, B = g['road'], unary_union(houses); solid = unary_union([road, g['drives'], g['steps'], g['streets'], g['kerbs'], g['side']]); street = road.buffer(9).difference(solid.buffer(.25)).difference(B.buffer(.3))
    # Hedges stand just inside the kerb, broken at driveways and steps.
    ring = road.buffer(.62, join_style=1).exterior.difference(unary_union([g['drives'].buffer(.7), g['steps'].buffer(.55), g['streets'].buffer(1.2), B.buffer(.4)])); segs = [s for s in getattr(ring, 'geoms', [ring]) if s.length > 1.2]
    for s in segs: hedge(m, rng, s, .55, .58, h)
    for poly in getattr(g['drives'], 'geoms', [g['drives']]):
        r = poly.buffer(.4, join_style=1).exterior.difference(unary_union([road.buffer(1.1), g['steps'].buffer(.5), B.buffer(1.0), g['streets'].buffer(1)]))
        for s in getattr(r, 'geoms', [r]):
            if s.length > 1.5: hedge(m, rng, s, .45, .45, h)
    st['hedge m'] = round(sum(s.length for s in segs))
    # Crowns: canopy above 2 m that is not a house, split into trees at the canopy's own high points.
    ch = G['top'] - G['g']; nz, nx = ch.shape; zz, xx = Z1 - (np.arange(nz) + .5) * .2, X0 + (np.arange(nx) + .5) * .2; sel = np.ix_(np.where((zz > -46) & (zz < 46))[0], np.where((xx > -88) & (xx < 88))[0]); c = ch[sel].astype('f8'); X, Z = np.meshgrid(xx[sel[1].ravel()], zz[sel[0].ravel()])
    mask = np.zeros(c.shape, 'u1'); f = lambda p: np.round(np.c_[(np.array(p)[:, 0] - X[0, 0]) / .2, (Z[0, 0] - np.array(p)[:, 1]) / .2]).astype('i4')
    for b in [*houses, *others]:
        for q in getattr(b.buffer(.5), 'geoms', [b.buffer(.5)]): cv2.fillPoly(mask, [f(q.exterior.coords)], 1)
    c[mask > 0] = 0; c[(X < -72) & (X > -88) & (Z < 30)] *= 0; c[c > 25] = 0; s = gaussian_filter(np.minimum(c, 22), 4); peak = (s == maximum_filter(s, 17)) & (s > 1.9); P = np.argwhere(peak); st['trees'] = len(P); rgb = O[np.clip(((50 - Z) * 20).astype(int), 0, O.shape[0] - 1), np.clip(((X + 95) * 20).astype(int), 0, O.shape[1] - 1)] / 255.
    k = np.argwhere(c > 1.6); own = np.argmin(((k[:, None] - P[None]) ** 2).sum(-1), 1)
    for t, (i, j) in enumerate(P):
        q = k[own == t]; q = q[((q - [i, j]) ** 2).sum(1) < 28 ** 2]
        if len(q) < 14 or (np.sqrt(len(q) * .04 / np.pi) < 1.25 and s[i, j] > 5): continue
        x, z, H = X[i, j], Z[i, j], c[q[:, 0], q[:, 1]]; y0 = float(h(x, z)); lo = max(1.7, np.percentile(H, 8) * .75) if s[i, j] < 6 else s[i, j] * .3; r = np.sqrt(len(q) * .04 / np.pi); px, pz = X[q[:, 0], q[:, 1]], Z[q[:, 0], q[:, 1]]; near = street.distance(Point(x, z)) < 3
        rgbm = np.median(rgb[q[:, 0], q[:, 1]], 0) ** 2.0; col = np.clip(rgbm * [.95, 1.05, .7] * 1.1, .02, .6) if rgbm.max() > .01 else np.array((.12, .2, .06)); lum = col.mean(); col = col / lum * .13; col = col * .45 + np.array([(.13, .20, .05), (.17, .22, .05), (.09, .17, .06)][int(rng.integers(3))]) * .55
        def Hc(a, b, C=s): u, v = int((Z[0, 0] - b) / .2), int((a - X[0, 0]) / .2); return C[u, v] if 0 <= u < C.shape[0] and 0 <= v < C.shape[1] else 0
        if min((x + 17) ** 2 + (z + 27) ** 2, 99) < 16: continue
        if min((x + 44) ** 2 + (z + 18.5) ** 2, (x + 31) ** 2 + (z + 17) ** 2) < 5: col = np.array((.13, .035, .05))  # purple-leaved plums
        r = min(r, 6.5); size = .13 if near and s[i, j] < 7 else .24 if s[i, j] < 9 else .34; V, Nn, Fc = body(m, rng, x, z, y0, r, lo, max(float(np.percentile(H, 93)), lo + .9), Hc, h, col); crown(m, rng, V, Nn, r, col * 1.1, size, near); twigs(rng, V, Nn, Fc, int(min(1500, 10.5 * 4 * np.pi * r * max(r, (min(s[i, j], 20) - lo) / 2))), .30 if s[i, j] < 7 else .42, col * 1.15) if street.distance(Point(x, z)) < 9 else None; trunk(m, rng, x, y0, z, max(lo + .5, 1.0), np.clip(.05 * r + .05, .07, .34), r * .7, forks=5)
    palm(m, rng, -17., -27.); bougainvillea(m, rng, 4., 8.6, h)
    # Beds: hydrangeas on a jittered grid, blooming where the drone map shows pale flower heads.
    pr = prep(street.buffer(-.35)); blur = cv2.GaussianBlur(O, (0, 0), 9).astype('f8') / 255; count = 0; inst = []; x0, z0, x1, z1 = street.bounds
    for x in np.arange(x0, x1, .52):
        for z in np.arange(z0, z1, .52):
            a, b = x + rng.uniform(-.2, .2), z + rng.uniform(-.2, .2)
            if not pr.contains(Point(a, b)): continue
            u, v = int((a + 95) * 20), int((50 - b) * 20)
            if not (0 <= u < O.shape[1] and 0 <= v < O.shape[0]): continue
            R, G_, B_ = blur[v, u]; d = road.distance(Point(a, b)); pale = np.clip((R + B_ - G_ * 1.55) * 5 + .38, .12, 1.); 
            if d > 7 and rng.random() < .15: continue
            inst.append((a, float(h(a, b)), b, rng.uniform(0, 2 * np.pi), rng.uniform(.75, 1.15) if d < 7 else rng.uniform(1.0, 1.4), rng.integers(4), *(lambda P: P[rng.integers(len(P))])(PINK if rng.random() < .8 else DRY), 1. if rng.random() < (pale if d < 7 else .12) else 0.)); count += 1
    st['hydrangeas'] = count; st['flowering'] = int(sum(i[-1] for i in inst)); return st, np.array(inst)

def sprig(m, rng, far=False):
    """One sprig pointing up y: leaves round a short stem, unit size."""
    n = 9; a = np.arange(n) * 2.4 + rng.uniform(0, 1, n); t = np.linspace(-.1, .75, n); C = np.c_[np.cos(a) * .10, t * .45, np.sin(a) * .10]; e = .35 + .9 * t; D = np.c_[np.cos(a), e, np.sin(a)] + rnd(rng, n) * .25; D /= np.linalg.norm(D, axis=1)[:, None]; leaf(m, 'leaf', C, D, np.tile([0, 1., 0], (n, 1)) + rnd(rng, n) * .3, rng.uniform(.42, .62, n), rng.uniform(.26, .38, n), np.repeat((.62 + .5 * np.clip(t, 0, 1))[:, None], 3, 1))

def palm(m, rng, x, z, base=58.5, ht=8.2):
    """The Canary Island date palm behind the houses, where the drone map shows it."""
    import numpy as np
    y = GROUND(x, z); k = np.array([x, y + ht, z]); m.tube('bark', [[x, y - .3, z], [x + .1, y + ht * .5, z], k], .42, 9, (.30, .25, .19)); m.tube('bark', [k - [0, 1.1, 0], k + [0, .3, 0]], .62, 9, (.34, .27, .17))
    for i in range(64):
        a = i * 2.39996; e = 1.25 - 1.75 * (i / 63) ** .8; L = rng.uniform(3.6, 4.4); t = np.linspace(0, 1, 9); R = L * (t * np.cos(e) + .10 * t * t); Y = L * (np.sin(e) * t - .42 * t ** 2.2); q = k + np.c_[np.cos(a) * R, Y, np.sin(a) * R]; m.tube('bark', q[::2], .022, 4, (.30, .32, .12))
        s = np.linspace(.12, 1, 34); C = np.stack([np.interp(s, t, q[:, c]) for c in range(3)], 1); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; S = np.cross(T, [0, 1., 0]); S /= np.linalg.norm(S, axis=1)[:, None] + 1e-6; U = np.cross(S, T); w = .55 * np.sin(np.pi * np.clip(s * .86 + .1, 0, 1)) ** .7
        for side in (-1, 1): D = S * side + T * .75 + U * .28; D /= np.linalg.norm(D, axis=1)[:, None]; leaf(m, 'leaf', C, D, U, w, np.full(34, .062), tint(rng, 34, (.12, .19, .055)))

def bougainvillea(m, rng, x, z, h):
    y = float(h(x, z)); body(m, rng, x, z, y, 1.15, .15, 2.3, lambda a, b: 0, h, np.array((.10, .06, .07))); n = 1700; d = rnd(rng, n); d[:, 1] = np.abs(d[:, 1]); C = np.array([x, y + .9, z]) + d * [1.3, 1.45, 1.25] * rng.uniform(.85, 1.02, (n, 1)); pink = rng.random(n) < .72; leaf(m, 'leaf', C, d * .6 + rnd(rng, n) * .5, rnd(rng, n), rng.uniform(.09, .14, n), rng.uniform(.07, .10, n), np.where(pink[:, None], tint(rng, n, (.55, .035, .22)), tint(rng, n, (.12, .20, .05))))

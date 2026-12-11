"""The terrain's triangles: each ring and patch cut into right triangles only as fine as someone standing at one of the stops
can see (a right-triangulated irregular network); what can't be seen is kept coarse. One set for each place you go:
-> apps/peak/public/data/terrain.bin (the summit), terrain-<set>.bin, terrain.json"""
import json, sys
import numpy as np
from scipy import ndimage as nd
from common import *
from pack import pack
from patches import PATCHES, TOP_AT

TAU = {'top': 0.0016, 'col': 0.0010, 'kala': 0.0012, 'rong': 0.0010}     # how far off, in radians seen from the stop, a surface may be
# where you stand: map x, y, and the eye's height over the ground
SETS = {'top': ['top', 'south'], 'col': ['col'], 'kala': ['kala'], 'rong': ['rong']}
STOPS = {'top': (12.4, -4.0), 'south': (62.0, -338.0), 'col': (548.0, -1612.0), 'kala': (-9540.0, 932.0), 'rong': (-6048.0, 9280.0)}

H = {r: np.load(WORK / f'h{r}.npy').astype('f8') for r in RINGS}
PH = {k: np.load(WORK / f'p_{k}.npy').astype('f8') for k in PATCHES}

GRIDS = []
for r in (3, 2, 1, 0):
    x0, y0, _, _ = box(r); GRIDS.append(dict(id=str(r), h=H[r], x0=x0, y0=y0, c=RINGS[r]['cell'], n=RINGS[r]['n'], holes=[]))
by = {g['id']: g for g in GRIDS}
for k, p in PATCHES.items():
    g = dict(id=k, h=PH[k], x0=p['o'][0], y0=p['o'][1], c=p['cell'], n=p['n'], holes=[]); GRIDS.append(g); by[k] = g
    by[str(p['ring'])]['holes'].append(g)
for a, b in ((3, 2), (2, 1), (1, 0)): by[str(a)]['holes'].append(by[str(b)])

def sample(x, y):
    """The best height at map points."""
    out = np.full(x.shape, np.nan)
    for g in GRIDS[:4]:
        u, v = (x - g['x0']) / g['c'], (y - g['y0']) / g['c']
        ok = (u >= 0) & (v >= 0) & (u <= g['n']) & (v <= g['n'])
        if ok.any(): out[ok] = nd.map_coordinates(g['h'], [v[ok], u[ok]], order=1)
    return out

# ---- what each stop sees: rays out over the land, the highest so far on each
print('seen from')
NA = 6144
rs = [3.0]
while rs[-1] < 250000: rs.append(rs[-1] + max(3.0, rs[-1] * .0016))
rs = np.array(rs); az = np.arange(NA) / NA * 2 * np.pi
VIEW = {}
for k, (sx, sy) in STOPS.items():
    own = by[k] if k in by else by['top']
    ground = nd.map_coordinates(own['h'], [[(sy - own['y0']) / own['c']], [(sx - own['x0']) / own['c']]], order=1)[0]
    eye = ground + 2.2
    best = np.full(NA, -9.0); seen = np.zeros((len(rs), NA), 'u1')
    for i, d in enumerate(rs):
        z = sample(sx + d * np.sin(az), sy + d * np.cos(az))
        a = np.where(np.isnan(z), -9, (z - eye) / d - d / (2 * R_EFF))
        seen[i] = a > best - .0035; best = np.maximum(best, a)
    seen = nd.grey_dilation(seen, size=(7, 5), mode=('nearest', 'wrap'))
    VIEW[k] = (sx, sy, seen); print(' ', k, round(ground, 1), seen.mean())

def allowance(g, set_):
    """Metres the surface may be off at each node: TAU times the distance to the nearest stop that sees it."""
    n = g['n']; xs = g['x0'] + np.arange(n + 1) * g['c']; ys = g['y0'] + np.arange(n + 1) * g['c']
    X, Y = np.meshgrid(xs, ys); D = np.full(X.shape, 1e9)
    for k in SETS[set_]:
        sx, sy, seen = VIEW[k]
        d = np.hypot(X - sx, Y - sy)
        i = np.clip(np.searchsorted(rs, d), 0, len(rs) - 1)
        a = (np.arctan2(X - sx, Y - sy) / (2 * np.pi) * NA).astype(int) % NA
        s = seen[i, a] > 0
        D = np.minimum(D, np.where(s, d * (1 + .5 * np.clip(d / 60000, 0, 1)), d * 30))
    floor = {'top': .04, 'col': .05, 'kala': .08, 'rong': .05}.get(g['id'], .35)
    return np.maximum(TAU[set_] * D, floor)

# ---- the network
def errors(g, set_):
    h, n = g['h'], g['n']; tol = allowance(g, set_)
    e = np.zeros_like(h)
    for child in g['holes']:                             # its edge, node by node
        i0, i1 = round((child['y0'] - g['y0']) / g['c']), round((child['y0'] + child['n'] * child['c'] - g['y0']) / g['c'])
        j0, j1 = round((child['x0'] - g['x0']) / g['c']), round((child['x0'] + child['n'] * child['c'] - g['x0']) / g['c'])
        e[i0:i1 + 1, [j0, j1]] = 1e6; e[[i0, i1], j0:j1 + 1] = 1e6
        child['edge'] = round(g['c'] / child['c'])
    if 'edge' in g:                                      # our own edge: a node wherever the ring outside has one
        k = g['edge']; e[::k, [0, -1]] = 1e6; e[[0, -1], ::k] = 1e6
    s = 1
    while s <= n // 2:
        o = np.arange(s, n, 2 * s); v = np.arange(0, n + 1, 2 * s)
        # middles of straight sides, east-west then north-south
        for horiz in (True, False):
            ii, jj = (v, o) if horiz else (o, v)
            I, J = np.ix_(ii, jj)
            own = np.abs(h[I, J] - (h[I, J - s] + h[I, J + s]) / 2 if horiz else h[I, J] - (h[I - s, J] + h[I + s, J]) / 2) / tol[I, J]
            m = np.maximum(e[I, J], own)
            q = s // 2
            if q:
                for di in (-q, q):
                    for dj in (-q, q):
                        a = np.clip(I + di, 0, n); b = np.clip(J + dj, 0, n)
                        inside = (I + di >= 0) & (I + di <= n) & (J + dj >= 0) & (J + dj <= n)
                        m = np.maximum(m, np.where(inside, e[a, b], 0))
            e[I, J] = m
        # middles of slanting sides
        I, J = np.ix_(o, o)
        even = ((I // (2 * s) + J // (2 * s)) % 2) == 0
        mid = np.where(even, (h[I - s, J - s] + h[I + s, J + s]) / 2, (h[I - s, J + s] + h[I + s, J - s]) / 2)
        m = np.maximum(e[I, J], np.abs(h[I, J] - mid) / tol[I, J])
        for di, dj in ((s, 0), (-s, 0), (0, s), (0, -s)): m = np.maximum(m, e[I + di, J + dj])
        e[I, J] = m
        s *= 2
    return e

def network(g, set_):
    e = errors(g, set_); n = g['n']
    T = np.array([[0, 0, n, n, 0, n], [n, n, 0, 0, n, 0]], 'i8')         # (i, j) of the long side's ends, then of the right angle
    out = []
    while len(T):
        mi, mj = (T[:, 0] + T[:, 2]) // 2, (T[:, 1] + T[:, 3]) // 2
        leaf = (np.abs(T[:, 0] - T[:, 4]) + np.abs(T[:, 1] - T[:, 5])) <= 1
        split = ~leaf & (e[mi, mj] > 1)
        out.append(T[~split]); S = T[split]; mi, mj = mi[split], mj[split]
        T = np.concatenate([np.stack([S[:, 4], S[:, 5], S[:, 0], S[:, 1], mi, mj], 1), np.stack([S[:, 2], S[:, 3], S[:, 4], S[:, 5], mi, mj], 1)])
    T = np.concatenate(out)
    # facing up
    ci, cj = (T[:, 0] + T[:, 2] + T[:, 4]) / 3 * g['c'] + g['y0'], (T[:, 1] + T[:, 3] + T[:, 5]) / 3 * g['c'] + g['x0']
    for c in g['holes']:
        L = c['n'] * c['c']; keep = ~((ci > c['y0']) & (ci < c['y0'] + L) & (cj > c['x0']) & (cj < c['x0'] + L)); T, ci, cj = T[keep], ci[keep], cj[keep]
    return T, cj, ci

def match_edges():
    """Each inner grid's edge made to lie on the straight lines between the outer ring's nodes."""
    for g in GRIDS[1:]:
        outer = next(o for o in GRIDS if any(c is g for c in o['holes'])); k = round(outer['c'] / g['c']); n = g['n']
        i0, j0 = round((g['y0'] - outer['y0']) / outer['c']), round((g['x0'] - outer['x0']) / outer['c']); m = n // k
        t = np.arange(n + 1) / k
        f = lambda line: np.interp(t, np.arange(m + 1), line)
        g['h'][0] = f(outer['h'][i0, j0:j0 + m + 1]); g['h'][-1] = f(outer['h'][i0 + m, j0:j0 + m + 1])
        g['h'][:, 0] = f(outer['h'][i0:i0 + m + 1, j0]); g['h'][:, -1] = f(outer['h'][i0:i0 + m + 1, j0 + m])

match_edges()
OUT.mkdir(parents=True, exist_ok=True)
CHUNKS = {'0': 6, '1': 5, '2': 5, '3': 3, 'top': 3, 'col': 1, 'kala': 1, 'rong': 1}
stops = {}
for k, (sx, sy) in STOPS.items():
    own = by[k] if k in by else by['top']
    z = nd.map_coordinates(own['h'], [[(sy - own['y0']) / own['c']], [(sx - own['x0']) / own['c']]], order=1)[0]
    p = enu(np.array([sx]), np.array([sy]), np.array([z])); stops[k] = dict(at=[round(float(v[0]), 3) for v in p], height=round(float(z), 1))
sets = {}
for set_ in SETS:
    blob = bytearray(); chunks = []; total = 0; report = {}
    for g in GRIDS:
        T, cx, cy = network(g, set_); k = CHUNKS[g['id']]; L = g['n'] * g['c']
        part = np.clip(((cx - g['x0']) / L * k).astype(int), 0, k - 1) * k + np.clip(((cy - g['y0']) / L * k).astype(int), 0, k - 1)
        # chunks with few triangles join up
        ids, cnt = np.unique(part, return_counts=True)
        small = ids[cnt < 900]
        if len(small) > 1: part[np.isin(part, small)] = small[0]
        for p in np.unique(part):
            t = T[part == p]
            nodes = np.concatenate([t[:, 0:2], t[:, 2:4], t[:, 4:6]]); key = nodes[:, 0] * (g['n'] + 1) + nodes[:, 1]
            u, inv = np.unique(key, return_inverse=True); inv = inv.ravel(); m = len(t)
            tri = np.stack([inv[:m], inv[m:2 * m], inv[2 * m:]], 1)
            ui, uj = u // (g['n'] + 1), u % (g['n'] + 1)
            mx, my = g['x0'] + uj * g['c'], g['y0'] + ui * g['c']
            pos = np.stack(enu(mx, my, g['h'][ui, uj]), 1)
            # facing up, by Babylon's left-handed rule
            ab, ac = pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]]
            flip = ab[:, 0] * ac[:, 2] - ab[:, 2] * ac[:, 0] < 0; tri[flip] = tri[flip][:, [0, 2, 1]]
            lo, hi = pos.min(0), pos.max(0); size = np.maximum(hi - lo, 1e-3)
            q = np.zeros((len(u), 4), '<u2'); q[:, :3] = np.round((pos - lo) / size * 65535)
            if len(blob) % 4: blob += bytes(4 - len(blob) % 4)
            vo = len(blob); blob += q.tobytes(); io_ = len(blob); big = len(u) > 65535
            blob += tri.astype('<u4' if big else '<u2').tobytes()
            chunks.append([g['id'], [round(float(v), 4) for v in lo], [round(float(v), 4) for v in size], len(u), vo, len(tri), io_, int(big)])
        report[g['id']] = len(T); total += len(T)
    blob, chunks = pack(bytes(blob), chunks)
    (OUT / ('terrain.bin' if set_ == 'top' else f'terrain-{set_}.bin')).write_bytes(blob); sets[set_] = chunks
    print(set_, report, 'total', total, 'chunks', len(chunks), f'{len(blob) / 1e6:.1f} MB', flush=True)

# ---- names: where each is, and from which stops it shows
from patches import crest_side
NAMES = [('Everest', 8849, 27.98807, 86.92502, 1), ('Lhotse', 8516, 27.9617, 86.9333, 1), ('Nuptse', 7861, 27.9664, 86.8900, 1), ('Makalu', 8485, 27.8897, 87.0886, 1), ('Cho Oyu', 8188, 28.0942, 86.6608, 1),
         ('Shishapangma', 8027, 28.3528, 85.7797, 1), ('Kangchenjunga', 8586, 27.7025, 88.1475, 1), ('Changtse', 7543, 28.0250, 86.9142, 1), ('Pumori', 7161, 28.0147, 86.8281, 1),
         ('Gyachung Kang', 7952, 28.0978, 86.7422, 1), ('Chomo Lonzo', 7804, 27.9306, 87.1078, 1), ('Ama Dablam', 6812, 27.8617, 86.8612, 1), ('Baruntse', 7162, 27.8719, 86.9797, 1),
         ('Gaurishankar', 7134, 27.955, 86.336, 1), ('Jannu', 7710, 27.6819, 88.0450, 1), ('Melungtse', 7181, 27.975, 86.4333, 1), ('Cholatse', 6440, 27.9181, 86.7661, 1), ('Kangtega', 6782, 27.795, 86.818, 1),
         ('South Summit', 8749, LAT - 340 / 110852, LON + 64 / 98370, 0), ('South Col', 7906, 27.9733, 86.9306, 0), ('North Col', 7020, 28.0278, 86.9247, 0), ('Khumbu Icefall', 5900, 27.9985, 86.8735, 0), ('Western Cwm', 6400, 27.979, 86.895, 0),
         ('Base Camp', 5364, 28.0043, 86.8557, 0), ('Kala Patthar', 5644, 27.9956, 86.8285, 0), ('Rongbuk Glacier', 5800, 28.060, 86.885, 0), ('East Rongbuk Glacier', 6350, 28.035, 86.945, 0),
         ('Kangshung Glacier', 5400, 27.985, 86.990, 0), ('Khumbu Glacier', 5300, 27.988, 86.843, 0)]
names = []
for name, tall, la, lo, peak in NAMES:
    x, y = project(la, lo)
    if peak and name != 'Everest':                       # the top of the mountain in our heights
        w = 900 if np.hypot(x, y) < 30000 else 1500
        X, Y = np.meshgrid(np.arange(x - w, x + w, 20.0), np.arange(y - w, y + w, 20.0)); z = sample(X, Y)
        pk = z - .12 * np.hypot(X - x, Y - y); i = np.unravel_index(np.nanargmax(pk), z.shape); x, y = X[i], Y[i]
    z = TOP if name == 'Everest' else float(sample(np.array([x]), np.array([y]))[0])
    P = np.array([float(v[0]) for v in enu(np.array([x]), np.array([y]), np.array([z]))])
    see = []
    for k in STOPS:
        E = np.array(stops[k]['at']) + [0, 1.6, 0]; t = np.linspace(.02, .985, 900)[:, None]; L = E + (P + [0, 12 if peak else 25, 0] - E) * t
        d = np.hypot(L[:, 0], L[:, 2]); hl = L[:, 1] + d * d / (2 * R_EFF) + TOP
        block = (sample(L[:, 0], L[:, 2]) - hl > 8).sum()
        if np.linalg.norm(P - E) > 60 and block == 0: see.append(k)
    names.append([name, tall, [round(v, 1) for v in P], peak, see]); print('  ', name, tall, round(z), see)
# ---- floors: where you may walk, as small flat squares
floors = {}
for k, (sx, sy) in STOPS.items():
    own = by[k] if k in by else by['top']; c = .5 if k in ('top', 'south') else 1.5
    R_ = {'top': 8, 'south': 8, 'col': 28, 'kala': 8, 'rong': 30}[k]
    xs, ys = np.arange(sx - R_, sx + R_, c), np.arange(sy - R_, sy + R_, c)
    z = lambda X, Y: nd.map_coordinates(own['h'], [(Y - own['y0']) / own['c'], (X - own['x0']) / own['c']], order=1)
    X, Y = np.meshgrid(xs, ys)
    if k in ('top', 'south'):
        side, _ = crest_side(X + c / 2, Y + c / 2); ok = (side > -1.5) & (side < .85) & (np.abs(Y + c / 2 - sy) < (5.2 if k == 'top' else 6))
    else: ok = np.hypot(X + c / 2 - sx, Y + c / 2 - sy) < R_ - c
    quads = []
    for i, j in zip(*np.nonzero(ok)):
        qx, qy = np.array([X[i, j], X[i, j] + c, X[i, j] + c, X[i, j]]), np.array([Y[i, j], Y[i, j], Y[i, j] + c, Y[i, j] + c])
        q = np.stack(enu(qx, qy, z(qx, qy)), 1) - stops[k]['at']; quads += [round(float(v), 3) for v in q.ravel()]
    floors[k] = quads
(OUT / 'terrain.json').write_text(json.dumps(dict(sets=sets, stops=stops, names=names, floors=floors, rEff=round(R_EFF), top=TOP), separators=(',', ':')))

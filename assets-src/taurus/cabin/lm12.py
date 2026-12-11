"""NASSP's cabin, put right for Challenger (LM-12): what its close-out photographs show that's different from the ship the
simulator's makers drew. What was drawn on the panels is put right in textures.py.
    uv run --with numpy python lm12.py WORK     WORK/mesh0.{npz,json} (msh.py's) -> WORK/mesh.{npz,json}"""
import json
import math
import sys
import numpy as np

work = sys.argv[1]
z = np.load(f'{work}/mesh0.npz')
d = json.load(open(f'{work}/mesh0.json'))
groups = [dict(g, **{k: z[f'{i}{k}'].copy() for k in ('P', 'N', 'UV', 'T')}) for i, g in enumerate(d['groups'])]
by = {g['name']: g for g in groups}


def pieces(g):
    """The separate bits a group is made of: for each triangle, which; and where each bit's middle is."""
    P, T = g['P'], g['T']
    key = np.unique((P * 1e5).round().astype(int), axis=0, return_inverse=True)[1].ravel()
    par = list(range(key.max() + 1))

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    for t in key[T]:
        a = find(t[0])
        for b in t[1:]:
            par[find(b)] = a
    of = np.array([find(k) for k in key[T[:, 0]]])
    return of, {c: P[np.unique(T[of == c])].mean(0) for c in np.unique(of)}


def near(g, at, r):
    of, mid = pieces(g)
    some = [c for c, m in mid.items() if np.linalg.norm(m - at) < r]
    return np.isin(of, some)


def drop(name, at, r):
    g = by[name]
    k = near(g, at, r)
    g['T'] = g['T'][~k]
    return int(k.sum())


def copy(name, at, r, by_):
    """Those bits of it again, moved over."""
    g = by[name]
    k = near(g, at, r)
    v = np.unique(g['T'][k])
    to = np.full(len(g['P']), -1)
    to[v] = np.arange(len(v)) + len(g['P'])
    g['T'] = np.concatenate([g['T'], to[g['T'][k]]])
    g['P'] = np.concatenate([g['P'], g['P'][v] + by_]).astype(np.float32)
    g['N'] = np.concatenate([g['N'], g['N'][v]])
    g['UV'] = np.concatenate([g['UV'], g['UV'][v]])
    return int(k.sum())


def new(name, like=None, by_=(0, 0, 0), **k):
    if like:
        o = by[like]
        k = dict(o, P=(o['P'] + np.array(by_)).astype(np.float32), **k)
    g = dict(k, name=name)
    groups.append(g)
    by[name] = g
    return g


def shape(name, tris, mat=None, tex=None, uv=None):
    """Loose triangles, as a group."""
    P = np.array(tris, np.float32).reshape(-1, 3)
    n = np.cross(P[1::3] - P[0::3], P[2::3] - P[0::3])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return new(name, P=P, N=np.repeat(n, 3, 0).astype(np.float32), UV=np.zeros((len(P), 2), np.float32) if uv is None else np.array(uv, np.float32), T=np.arange(len(P)).reshape(-1, 3), mat=mat, tex=tex)


gone = lambda n: groups.remove(by.pop(n))
mid = lambda n: (by[n]['P'].min(0) + by[n]['P'].max(0)) / 2

# ---- the breakers. No isolation valves on either side; two more: the equipment bay's heater (MESA), and DES He REG/VENT.
for n, holder in (('CB_P11R2_06', 'SwitchHolder_P11'), ('CB_P16R1_05', 'SwitchHolder_P16')):
    print('off', n, drop(holder, mid(n), 0.014) if holder in by else '-')
    gone(n)
step = mid('CB_P16R4_01') - mid('CB_P16R4_02')
print('MESA', copy('SwitchHolder_P16', mid('CB_P16R4_01'), 0.014, step))
new('CB_P16R4_00', 'CB_P16R4_01', step)
last = [g for g in by if g.startswith('CB_P11R4')][-1]
far = np.array([0, 0, mid(last)[2] - mid('CB_P11R5_11')[2]])
print('DES He', last, far, copy('SwitchHolder_P11', mid('CB_P11R5_11'), 0.014, far))
new('CB_P11R5_12', 'CB_P11R5_11', far)

# ---- panel 14: the lunar battery. DES BATS goes down to the middle of the lower row, and BAT 2's and BAT 3's low taps go.
col = mid('Sw_P14_06') - mid('Sw_P14_05')      # one column to the next, forward to aft
five = np.array([0, 0, mid('Sw_P14_11')[2] - mid('Sw_P14_06')[2]])
G = 'Switch_Guards_P14'
for s in ('Sw_P14_06', 'Sw_P14_10'):
    print('guards', copy(G, mid(s), 0.034, five))
for s in ('Sw_P14_08', 'Sw_P14_09'):
    m = mid(s)
    of, at = pieces(by[G])
    k = np.isin(of, [c for c, q in at.items() if abs(q[2] - m[2]) < 0.019 and q[0] < 0.9745])
    by[G]['T'] = by[G]['T'][~k]
    print('off', s, int(k.sum()))
print('holder', copy('SwitchHolder_P14', mid('Sw_P14_10'), 0.016, five), drop('SwitchHolder_P14', mid('Sw_P14_08'), 0.016))
new('Sw_P14_20', 'Sw_P14_10', five)
gone('Sw_P14_08')

# ---- panel 8: the heaters' box (MESA, and the urine line's), aft. The board there, in pixels of sheet 1 from (2760, 0):
across = np.array([0, 0, 0.0002747])
down = np.array([0.9494, -0.3142, 0]) * 0.0002747
board = lambda x, y, up=0: np.array([-1.0673, 0.0682, 0.9743]) + (x - 124) * across + (y - 246) * down + up * np.array([0.3142, 0.9494, 0])
old = mid('Sw_P8_02')
hub = board(270, 246)
for k, (x, y) in enumerate(((202, 608), (384, 606))):
    by_ = board(x, y) - hub
    new(f'Sw_P8_2{k}', 'Sw_P8_02', by_)
    print('heater', k, copy('SwitchHolder_P8', old, 0.016, by_), board(x, y).round(4).tolist())
X0, Y0, X1, Y1 = 40, 440, 650, 700
Q = [board(x, y, 0.0006) for x, y in ((X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1))]
W = [((2860 + x) / 4096, (1660 + y) / 4096) for x, y in ((X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1))]
o = (0, 1, 2, 0, 2, 3)
if np.cross(Q[1] - Q[0], Q[2] - Q[0])[1] < 0:
    o = (0, 2, 1, 0, 3, 2)
g = shape('HeaterBox', [Q[k] for k in o], tex='LMVC_2', uv=[W[k] for k in o])
if g['N'][0][1] < 0:
    g['N'] *= -1


# ---- white guards either side of the inverter's switch and the stage relay's: plates, round at the top, edged in black and white.
def guard(name, at, up, along, wide=0.013, tall=0.024, half=0.0135):
    """`up`: out of the panel; `along`: from one plate to the other."""
    up, along = (v / np.linalg.norm(v) for v in (np.array(up, float), np.array(along, float)))
    side = np.cross(up, along)
    plate, black = [], []
    for s in (-1, 1):
        rim = [(-wide * 0.95, 0.0)] + [(-wide * math.cos(a), tall - wide * 0.75 + wide * 0.75 * math.sin(a)) for a in np.linspace(0, math.pi, 13)] + [(wide * 0.95, 0.0)]
        hole = [(0.0052 * math.cos(a), tall * 0.5 + 0.0052 * math.sin(a)) for a in np.linspace(math.pi * 1.25, -math.pi * 0.25, len(rim))]
        for th in (-0.0006, 0.0006):
            p = lambda q, t=th: at + side * q[0] + up * q[1] + along * (s * half + t)
            for a, b, c, e in zip(rim, rim[1:], hole, hole[1:]):
                plate += [p(a), p(b), p(e), p(a), p(e), p(c)]
        # (Its rim, a cord of black and white.)
        for k in range(len(rim) - 1):
            for m in range(4):
                a, b = (np.array(rim[k]) + (np.array(rim[k + 1]) - np.array(rim[k])) * f / 4 for f in (m, m + 1))
                q = [at + side * e[0] + up * e[1] + along * (s * half + t) for e, t in ((a, -0.0011), (b, -0.0011), (b, 0.0011), (a, 0.0011))]
                o_ = up * 0.0005
                (plate if m % 2 else black).extend([q[0] + o_, q[1] + o_, q[2] + o_, q[0] + o_, q[2] + o_, q[3] + o_])
                for t in (-0.0012, 0.0012):
                    e = [at + side * v[0] * f + up * (v[1] * f + (1 - f) * tall * 0.5) + along * (s * half + t) for v, f in ((a, 1.02), (b, 1.02), (b, 0.9), (a, 0.9))]
                    (plate if m % 2 else black).extend([e[0], e[1], e[2], e[0], e[2], e[3]])
    shape(name, plate, mat='GuardWhite')
    shape(name + 'Cord', black, mat='GuardBlack')


out14, out8 = np.array([-0.64, 0.77, 0]), np.array([0.3142, 0.9494, 0])
guard('GuardInverter', mid('Sw_P14_02') - out14 * 0.012, out14, [0, 0, 1])
guard('GuardRelay', mid('Sw_P8_11') - out8 * 0.012, out8, [0, 0, 1])

# ---- the white dots: each breaker they were to pull, to save the batteries while they were down (the surface checklist,
# pages 1-4 and 1-5; the photographs show the caps).
WHITE = {'P11R1': (1, 2, 4, 5, 6, 7, 14, 16, 17, 18, 19), 'P11R2': [k for k in range(1, 20) if k not in (6, 10)], 'P11R3': [1, 3, 4, 5, 6, *range(8, 18)], 'P11R4': (6, 16, 17, 18, 21),
         'P11R5': (8, 10, 12), 'P16R1': [k for k in range(1, 17) if k not in (5, 12)], 'P16R2': (2, 5, 7, 9, 10, 11, 12, 13), 'P16R3': (9, 11, 12), 'P16R4': (5, 12, 16)}
for row, ks in WHITE.items():
    for k in ks:
        g = by[f'CB_{row}_{k:02d}']
        # Which way it sticks out: the middle of its end, from the middle of its root.
        m = mid(g['name'])
        # (Along the line through the faces at its tip.)
        N = g['N'][np.unique(g['T'])]
        P = g['P'][np.unique(g['T'])]
        cabin = np.array([0, 0.2, 0.9]) - m
        want = cabin / np.linalg.norm(cabin)
        key, count = np.unique(np.round(N[(N @ want) > 0.5], 2), axis=0, return_counts=True)
        n = key[count.argmax()]
        n = n / np.linalg.norm(n)
        h = P @ n
        tip = P[h > h.max() - 0.0006]
        c = (tip.min(0) + tip.max(0)) / 2
        r = np.linalg.norm(tip - c, axis=1).max() * 0.72
        u = np.cross(n, [0, 0, 1])
        u /= np.linalg.norm(u)
        v = np.cross(n, u)
        c = c + n * (h.max() - c @ n + 0.00015)
        ring = [c + r * (u * math.cos(a) + v * math.sin(a)) for a in np.linspace(0, math.tau, 15)]
        g = shape(f'Dot_{row}_{k:02d}', [p for a, b in zip(ring, ring[1:]) for p in (c, a, b)], mat='WhiteDot')
        g['N'][:] = n
        if k == ks[0]:
            print(row, 'out', n.round(2).tolist(), 'dot', round(float(r) * 1000, 2), 'mm')

# ---- "Clip page 2-3 over AOT" (the checklist, 2-1): the page itself, 5.5 by 8 inches, hanging on the telescope's guard.
Q = [np.array(p, np.float32) for p in ((-0.0700, 1.030, 1.316), (0.0700, 1.030, 1.316), (0.0700, 0.827, 1.309), (-0.0700, 0.827, 1.309))]
for n, o, u, off in (('Page23', (0, 1, 2, 0, 2, 3), [(0, 0), (1, 0), (1, 1), (0, 1)], 0), ('Page23Back', (0, 2, 1, 0, 3, 2), [(0.02, 0.97)] * 4, 0.001)):
    g = shape(n, [Q[k] + np.array([0, 0, off], np.float32) for k in o], tex='Page23', uv=[u[k] for k in o])
    g['N'][:] = (0, 0.03, -1 if off == 0 else 1)

np.savez(f'{work}/mesh.npz', **{f'{i}{k}': g[k] for i, g in enumerate(groups) for k in ('P', 'N', 'UV', 'T')})
json.dump(dict(groups=[{k: g[k] for k in ('name', 'mat', 'tex')} for g in groups], colours=d['colours']), open(f'{work}/mesh.json', 'w'))

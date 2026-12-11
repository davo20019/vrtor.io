"""The raised wing's pose: the stowed deck panel and its two side panels move as one rigid piece (Roadster_99 shows the side
panels as the raised wing's end plates). Its turn about x and shift in (y, z), from Roadster_91 (camera solved) and 76. -> wing.json"""
import json, numpy as np
from pathlib import Path
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
H = Path(__file__).parent; C = json.loads((H / 'cams.json').read_text())['r91']
W = dict(tt=(840, 865, -2128), tl=(852, 743, -2115), sb=(928, 657, -1921), sc=(868, 879, -1817), cr=(405, 946, -1839))
B = dict(rg=(259, 939, -1841), cr=(405, 946, -1839), sc=(868, 879, -1817), kk=(456, 1104, -1171), n1=(351, 482, -2226), n2=(116, 482, -2226))
W = {k: np.array(v, float) for k, v in W.items()}; B = {k: np.array(v, float) for k, v in B.items()}; m = np.array([-1, 1, 1])
Q91 = dict(tt=[(968, 944), None], tl=[(954, 1097), None], sb=[(895, 1221), None], cr=[(1476, 915), None])
B76 = dict(rg=[(1691, 1307), (2133, 1304)], cr=[(1561, 1294), (2258, 1290)], sc=[(1181, 1347), (2644, 1336)], kk=[(1574, 977), (2254, 971)], n1=[(1604, 1828), (2223, 1823)], n2=[(1811, 1829), (2017, 1828)])
Q76 = dict(tt=[(1041, 1418), (2776, 1409)], sb=[(1017, 1643), (2807, 1634)], sc=[(1100, 1469), (2713, 1462)], cr=[(1528, 1368), (2289, 1363)])
B99 = dict(sc=[(2485, 1528), None], sb=[(2524, 1649), None], cr=[(2610, 1490), None], sg=[(2199, 1443), None], rb=[(2415, 1699), None], n1=[(2828, 1745), (2977, 1736)], n2=[(2881, 1743), (2932, 1738)], hub=[(2274, 1816), None][1:])
Q99 = dict(tt=[(2807, 1443), (3161, 1457)], tl=[(2800, 1522), (3161, 1526)], sb=[(2684, 1580), (3085, 1574)], sc=[(2634, 1456), None], cr=[(2755, 1420), None])
B |= dict(sb=np.array([928., 657, -1921]), sg=np.array([553., 1046, -1068]), rb=np.array([996., 577, -1738]), hub=np.array([985., 357, -1412]))
def p91(p): q = np.array(C['R']) @ (p - np.array(C['eye'])); return C['f'] * q[:2] / q[2] + np.array(C['pp'])
def pc(c, p): q = Ro.from_rotvec(c[:3]).apply(p - c[3:6]); return np.exp(c[6]) * q[:2] / q[2] + [1920, 1280]
def pose(x, p):
    a = x[0]; dy, dz = p[1] - 865, p[2] + 2128
    return np.array([p[0], 865 + x[1] + dy * np.cos(a) - dz * np.sin(a), -2128 + x[2] + dy * np.sin(a) + dz * np.cos(a)])
def res(x, out=False):
    r = []
    def add(tag, d, f, k=1):
        for n, uv in d.items():
            for s, q in enumerate(uv):
                if q is None: continue
                e = f(n, s) - q
                if out: print(tag, n, s, np.round(e, 1))
                r.extend(list(e * k))
    side = lambda p, s: p if s == 0 else p * m
    add('91w', Q91, lambda n, s: p91(side(pose(x[:3], W[n]), s)))
    add('76b', B76, lambda n, s: pc(x[3:10], side(B[n], s))); add('76w', Q76, lambda n, s: pc(x[3:10], side(pose(x[17:20], W[n]), s)))
    add('99b', B99, lambda n, s: pc(x[10:17], side(B[n], s))); add('99w', Q99, lambda n, s: pc(x[10:17], side(pose(x[:3], W[n]), s)))
    return np.array(r)
def look(e, t):
    z = np.array(t) - e; z = z / np.linalg.norm(z); X = np.cross(z, [0, 1, 0]); X /= np.linalg.norm(X); return list(Ro.from_matrix(np.array([X, np.cross(z, X), z])).as_rotvec()) + list(e) + [np.log(3000)]
x0 = np.r_[0, 170, 0, look(np.array([0, 2500, -5500.]), [0, 800, -1500]), look(np.array([6000, 900, -6000.]), [0, 800, -700]), .3, 170, -100]
s = least_squares(res, x0, loss='soft_l1', f_scale=8, x_scale=np.r_[.1, 100, 100, np.tile([.1] * 3 + [500] * 3 + [.2], 2), .1, 100, 100], max_nfev=8000)
e = res(s.x, True); print('rms', np.sqrt((e ** 2).mean()), 'turn', np.degrees(s.x[0]).round(2), 'shift y,z', s.x[1:3].round(1), '| 76:', np.degrees(s.x[17]).round(2), s.x[18:].round(1), 'r91 eye', np.round(C['eye']), 'eyes', s.x[6:9].round(), s.x[13:16].round(), np.exp(s.x[[9, 16]]).round())
json.dump(dict(long=dict(deg=float(np.degrees(s.x[0])), shift=s.x[1:3].tolist()), down=dict(deg=float(np.degrees(s.x[17])), shift=s.x[18:20].tolist()), about=[865, -2128]), open(H / 'wing.json', 'w'), indent=1)

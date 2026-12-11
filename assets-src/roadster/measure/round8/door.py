"""The door's hinge, from the two photos that show it open (Roadster_78 and 96): each photo's camera is solved on the fixed
body, and one hinge axis, with an angle per photo, must carry the shut door's corners onto the open ones. -> door.json"""
import json, numpy as np
from pathlib import Path
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
H = Path(__file__).parent
PT = {k: np.array(v) for k, v in json.loads((H / 'points.json').read_text()).items()}
m = lambda p: p * [-1, 1, 1]
B = dict(nose=np.array([621., 470, 2297]), wc=PT['ws_corner'], ww=PT['ws_wrap'], hli=PT['hl_in'], hlo=PT['hl_out'], leg=np.array([664., 271, 2242]), af=np.array([958., 270, 1794]),
         tt=np.array([840., 865, -2128]), tl=np.array([852., 743, -2115]), fb=np.array([913., 260, 779]), rb=np.array([918., 303, -199]), fl=np.array([948., 259, 1011]), fs=np.array([521., 660, 1816]))
D = dict(r_crease=(947, 808, -346), r_bot=(918, 303, -196), f_crease=(963, 677, 867), f_bot=(913, 260, 776), r_belt=(772, 890, -374), rail=(540, 1158, -531), f_belt=(875, 792, 759))
D = {k: np.array(v, float) for k, v in D.items()}
PH = {'78': dict(size=(3840, 2560), eye=(0, 4200, 7500), body=dict(wc=[(2230, 1386), (1604, 1385)], ww=[(2422, 1281), (1412, 1278)] , hlo=[(2418, 1614), (1412, 1612)], hli=[(2302, 1643), (1527, 1640)]),
                 door=dict(r_crease=[(2527, 462), (1317, 463)], r_bot=[(2627, 640), (1217, 640)], f_crease=[(2472, 1138), (1367, 1136)], f_bot=[(2562, 1130), (1280, 1130)], r_belt=[(2428, 445), (1415, 445)], rail=[(2225, 325), (1614, 327)])),
      '96': dict(size=(3840, 2560), eye=(4500, 900, 5500), body=dict(nose=[(1461, 1739), (990, 1745)], leg=[(1497, 1828), None], af=[(1761, 1827), None], wc=[(1620, 1583), (1256, 1603)], hlo=[(1588, 1650), None], fl=[(2000, 1828), None], fb=[(2063, 1828), None], rb=[(2361, 1804), None]),
                 door=dict(r_bot=[(2483, 1393), None], f_bot=[(2221, 1711), None], f_crease=[(2049, 1591), None], f_belt=[(2030, 1527), None], rail=[(2206, 1074), None]))}
names = list(PH)
def look(eye):
    z = np.array([0, 600, 300]) - eye; z = z / np.linalg.norm(z); x = np.cross(z, [0, 1, 0]); x /= np.linalg.norm(x); y = np.cross(z, x)
    return Ro.from_matrix(np.array([x, y, z])).as_rotvec()
def proj(c, p, size):
    q = Ro.from_rotvec(c[:3]).apply(np.asarray(p, float) - c[3:6]); return np.exp(c[6]) * q[:2] / q[2] + np.array(size) / 2
def axis(u): return np.array([u[0], u[1], u[2]]), np.array([np.cos(u[3]) * np.cos(u[4]), np.sin(u[3]) * np.cos(u[4]), np.sin(u[4])])
def swing(p, u, a, side):
    o, d = axis(u); q = o + Ro.from_rotvec(d * a).apply(p - o); return q if side == 0 else m(q)
def res(x, verbose=False):
    r = []; u = x[:5]
    for i, n in enumerate(names):
        a = x[5 + i]; c = x[7 + 7 * i:14 + 7 * i]; P = PH[n]
        for grp, pts in (('body', B), ('door', D)):
            for k, uv in P[grp].items():
                for s, q in enumerate(uv):
                    if q is None: continue
                    p = pts[k] if s == 0 else m(pts[k])
                    if grp == 'door': p = swing(pts[k], u, a, s)
                    e = proj(c, p, P['size']) - q
                    if verbose: print(n, grp, k, s, e.round(1))
                    r += list(e)
    r += list((x[2] - 700) / 100 * np.array([1]))          # the point along the axis is free: keep it near the door's front
    return np.array(r)
def x0(sg):
    cs = []
    for n in names:
        e = np.array(PH[n]['eye'], float); cs += list(look(e)) + list(e) + [np.log(6000)]
    return np.r_[[880, 780, 800], sg, [-1.1, -1.0], cs]
best = None
for sg in ((-.3, .0), (-.6, .3), (0, 0), (.3, .3), (-.3, -.4)):
    s = least_squares(res, x0(sg), x_scale=np.r_[[100] * 3, [.3] * 2, [.3] * 2, np.tile([.1] * 3 + [500] * 3 + [.2], 2)], loss='soft_l1', f_scale=8, max_nfev=4000)
    if best is None or s.cost < best.cost: best = s
    print(sg, s.cost)
x = best.x; e = res(x, True); print('rms', np.sqrt((e ** 2).mean())); o, d = axis(x); print('axis point', o.round(1), 'dir', d.round(4), 'deg', np.degrees(x[5:7]).round(1))
for i in (0, 1): print(names[i], 'eye', x[10 + 7 * i:13 + 7 * i].round(0), 'f', np.exp(x[13 + 7 * i]).round(0))
json.dump(dict(point=o.tolist(), axis=d.tolist(), deg=np.degrees(x[5:7]).tolist(), x=x.tolist()), open(H / 'door.json', 'w'), indent=1)

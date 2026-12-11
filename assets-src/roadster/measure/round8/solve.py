"""Round 8: seven photos' cameras and the car's character points solved together (bundle adjustment), the scale set by
Tesla's wheelbase (2,825) and the tyres' loaded radii, checked by the licence plate and the 2.0 m width.
  .venv/bin/python measure/round8/solve.py     -> measure/round8/points.json, cams.json
Marks are read off gridded crops: CROPS gives each crop's photo, origin and zoom. "R:" marks the right-hand twin."""
import json, sys
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
HERE = Path(__file__).resolve().parent; ROOT = HERE.parent.parent
WB = 2825.0; HUBY = dict(f=333.0, r=357.0)
from solve_crops import CROPS
SIZE = dict(side=(3440, 1024), q34=(3840, 2560), top=(3840, 2558), front_q34=(2800, 2074), front=(2200, 1040), r91=(3840, 2560), rear_high=(3840, 2560))
M = json.loads((HERE / 'marks.json').read_text())
photos = list(SIZE)
def rot_yx(look_dir, roll=0.0):
    f = np.array(look_dir, float); f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    return np.array([r, -u, f])           # camera x right, y down, z forward
START = {}
for ph in photos:
    if ph == 'r91':
        c = json.loads((ROOT / 'measure/film/r91.camera.json').read_text())
        R = np.array(c['R']); START[ph] = (R, np.array(c['centreMm']), c['focalPx'], np.array(c['principalPx'])); continue
    c = json.loads((ROOT / f'fit/{ph}/camera.json').read_text())
    R = np.diag([1, -1, -1]) @ np.array(c['rotation'])
    eye = np.array(c['centreMm']) - R[2] * c['distanceMm']
    START[ph] = (R, eye, c['focalPx'], np.array(c['principalPx']))
    if (np.array(c['principalPx']) - np.array(SIZE[ph]) / 2).max() > 5 or (np.array(c['principalPx']) - np.array(SIZE[ph]) / 2).min() < -5:
        # re-aim the camera so its principal point is the photo's centre
        pp, ctr, f0 = np.array(c['principalPx']), np.array(SIZE[ph]) / 2, c['focalPx']
        d = np.array([(ctr[0] - pp[0]) / f0, (ctr[1] - pp[1]) / f0, 1.0]); d /= np.linalg.norm(d)
        zc = d; xc = np.cross([0, 1, 0], zc); xc /= np.linalg.norm(xc); yc = np.cross(zc, xc)
        START[ph] = (np.array([xc, yc, zc]) @ R, eye, f0, ctr)
pts, obs = [], []
ANCH = {}
for name, o in M.items():
    for key, uv in o.items():
        mir = key.startswith('R:'); cr = key.split(':')[-1]
        ph, ox, oy, k = CROPS[cr]
        u, v = ox + uv[0] / k, oy + uv[1] / k
        if name not in pts: pts.append(name)
        obs.append((ph, pts.index(name), mir, u, v))
NC = len(photos); off = 7 * NC; npt = len(pts)
idx = {n: i for i, n in enumerate(pts)}
O_ph = np.array([photos.index(o[0]) for o in obs]); O_pt = np.array([o[1] for o in obs]); O_m = np.array([o[2] for o in obs]); UV = np.array([o[3:] for o in obs])
def cams(x):
    Rs, es, fs = [], [], []
    for i, ph in enumerate(photos):
        R0, e0, f0, pp = START[ph]
        Rs.append(Ro.from_rotvec(x[7*i:7*i+3]).as_matrix() @ R0); es.append(e0 + 1000 * x[7*i+3:7*i+6]); fs.append(f0 * np.exp(x[7*i+6]))
    return np.array(Rs), np.array(es), np.array(fs)
PP = np.array([START[p][3] for p in photos])
def points(x): return 1000 * x[off:].reshape(-1, 3)
def reproj(x):
    Rs, es, fs = cams(x); X = points(x)[O_pt].copy(); X[O_m, 0] *= -1
    Pc = np.einsum('nij,nj->ni', Rs[O_ph], X - es[O_ph])
    return PP[O_ph] + fs[O_ph, None] * Pc[:, :2] / Pc[:, 2:3]
def priors(x):
    P = points(x); r = []
    def eq(v, t, s): r.append((v - t) / s)
    for a, z in (('f', WB/2), ('r', -WB/2)):
        h = P[idx['hub_'+a]]; eq(h[2], z, 1); eq(h[1], HUBY[a], 2); eq(h[0], 945, 30)
        if 'contact_'+a in idx: c = P[idx['contact_'+a]]; eq(c[1], 0, 2); eq(c[2], z, 6); eq(c[0], 960, 30)
    pl = [P[idx['plate_'+c]] for c in ('Lt', 'Rt', 'Rb', 'Lb')]   # a 12 x 6 in plate, centred: soft (a check on the scale)
    eq(np.linalg.norm(pl[0]-pl[1]), 304.8, 4); eq(np.linalg.norm(pl[3]-pl[2]), 304.8, 4); eq(np.linalg.norm(pl[0]-pl[3]), 152.4, 3); eq(np.linalg.norm(pl[1]-pl[2]), 152.4, 3)
    for a, b in ((0, 1), (3, 2)): eq(pl[a][0]+pl[b][0], 0, 4); eq(pl[a][1], pl[b][1], 2); eq(pl[a][2], pl[b][2], 2)
    nz = [P[idx['noz%d' % i]] for i in range(4)]
    for a, b in ((0, 3), (1, 2)): eq(nz[a][0]+nz[b][0], 0, 4); eq(nz[a][1], nz[b][1], 3); eq(nz[a][2], nz[b][2], 3)
    ppo = np.zeros(0)
    for i in range(NC):
        r += list(x[7*i:7*i+3] / np.radians(8)); r += list(x[7*i+3:7*i+6] / 3.0); r.append(x[7*i+6] / 0.4)
    r += list((P - P0).ravel() / 400.0)
    return np.array(r)
S = 3.0
def res(x):
    e = (reproj(x) - UV) / (SIG[O_ph][:, None])
    e = np.sign(e) * S * np.sqrt(2 * (np.sqrt(1 + (e / S) ** 2) - 1))
    return np.r_[e.ravel(), priors(x)]
SIG = np.array([dict(side=2.0, q34=2.5, top=2.0, front_q34=2.5, front=2.0, r91=2.5, rear_high=4.0)[p] for p in photos])
P0 = np.array(json.loads((HERE / 'start.json').read_text()).get('pts', [])) if (HERE / 'start.json').exists() else None
# start: triangulate through the starting cameras
def tri():
    Rs, es, fs = cams(np.zeros(off)); out = []
    for j in range(npt):
        A = np.eye(3) * 1e-3; b = 1e-3 * np.array([600., 600., 0.])
        for n in np.where(O_pt == j)[0]:
            i = O_ph[n]; d = Rs[i].T @ np.r_[(UV[n] - PP[i]) / fs[i], 1.0]; d /= np.linalg.norm(d); o = es[i].copy()
            if O_m[n]: o[0] *= -1; d[0] *= -1
            Q = np.eye(3) - np.outer(d, d); A += Q; b += Q @ o
        out.append(np.linalg.solve(A, b))
    return np.array(out)
P0 = tri()
x = np.r_[np.zeros(off), P0.ravel() / 1000]
sol = least_squares(res, x, x_scale='jac', max_nfev=400); x = sol.x
e = np.linalg.norm(reproj(x) - UV, axis=1); P = points(x); Rs, es, fs = cams(x)
print('rms px', np.sqrt((e**2).mean()).round(2), 'median', np.median(e).round(2))
for i, ph in enumerate(photos):
    f = Rs[i][2]; print(f'{ph:10s} rms {np.sqrt((e[O_ph==i]**2).mean()):5.1f}  eye {np.round(es[i])} f {fs[i]:.0f} yaw {np.degrees(np.arctan2(-f[0],-f[2])):.1f} pitch {np.degrees(np.arcsin(-f[1])):.1f}')
for j, n in enumerate(pts):
    ee = ' '.join(f'{photos[O_ph[k]][:6]}{"R" if O_m[k] else ""}:{e[k]:.0f}' for k in np.where(O_pt == j)[0])
    print(f'{n:20s} {P[j][0]:7.0f} {P[j][1]:7.0f} {P[j][2]:7.0f}   {ee}')
json.dump({n: np.round(P[j], 1).tolist() for j, n in enumerate(pts)}, open(HERE / 'points.json', 'w'), indent=1)
json.dump({ph: dict(R=Rs[i].tolist(), eye=es[i].tolist(), f=float(fs[i]), pp=PP[i].tolist(), size=SIZE[ph]) for i, ph in enumerate(photos)}, open(HERE / 'cams.json', 'w'), indent=1)
for i, ph in enumerate(photos):
    json.dump(dict(size=SIZE[ph], focalPx=float(fs[i]), principalPx=PP[i].tolist(), R=Rs[i].tolist(), centreMm=es[i].tolist()), open(HERE / f'{ph}.camera.json', 'w'))

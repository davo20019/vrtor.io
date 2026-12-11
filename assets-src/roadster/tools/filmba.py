"""Joint solve over film frames: per frame a camera (rotation, position, focal, radial distortion k1), shared free
points. Anchors are cad.landmarks(); a point listed under "free" is solved instead of taken from the model.
  .venv/bin/python tools/filmba.py <frame marks.json> ... [--free wheel_fl,ws_wrap] [--nok1]
Prints each frame's rms and each free point against the model's value.
"""
import json, sys
from pathlib import Path
import numpy as np, cv2
from scipy.optimize import least_squares
HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import cad
L = {k: np.array(v, float) for k, v in cad.landmarks().items()}
for k, ax in (('fl', 'f'), ('rl', 'r')):            # the rim's flange centre, on the wheel's outer face
    L['rimc_' + k] = L['wheel_' + k] + [cad.P['w_' + ax] / 2 - 12, 0, 0]
args = [a for a in sys.argv[1:] if not a.startswith('--')]
free = []
for a in sys.argv:
    if a.startswith('--free='): free = a.split('=')[1].split(',')
usek1 = '--nok1' not in sys.argv
frames = []
for a in args:
    m = json.load(open(a)); W, H = 3840, 2160
    frames.append(dict(name=Path(a).stem.split('.')[0], refs=m['refs'], W=W, H=H))
def base(n): return n[:-2] if n.endswith('_R') else n
def mir(n): return n.endswith('_R')
freepts = sorted({base(n) for f in frames for n in f['refs'] if base(n) in free})
# init cameras by PnP on the non-free anchors
x0 = []
for f in frames:
    names = [n for n in f['refs'] if base(n) not in free]
    obj = np.array([L[n] for n in names]); pix = np.array([f['refs'][n] for n in names], float)
    best = None
    for fl in np.linspace(2500, 8000, 40):
        K = np.array([[fl, 0, f['W'] / 2], [0, fl, f['H'] / 2], [0, 0, 1]])
        ok, r, t = cv2.solvePnP(obj, pix, K, None, flags=cv2.SOLVEPNP_SQPNP)
        e = np.sqrt(np.mean(np.sum((cv2.projectPoints(obj, r, t, K, None)[0].reshape(-1, 2) - pix) ** 2, 1)))
        if best is None or e < best[0]: best = (e, r.ravel(), t.ravel(), fl)
    x0 += list(best[1]) + list(best[2]) + [np.log(best[3]), 0.0]
ZONLY = [a.split('=')[1].split(',') for a in sys.argv if a.startswith('--zonly=')]
ZONLY = ZONLY[0] if ZONLY else []
for n in freepts:
    x0 += list(L[n])
x0 = np.array(x0)
def unpack(x):
    cams = [x[8 * i:8 * i + 8] for i in range(len(frames))]
    P = {n: x[8 * len(frames) + 3 * j: 8 * len(frames) + 3 * j + 3] for j, n in enumerate(freepts)}
    return cams, P
def proj(c, X, f):
    R = cv2.Rodrigues(c[:3])[0]; Xc = R @ X + c[3:6]; fl = np.exp(c[6])
    u = Xc[:2] / Xc[2]; r2 = (u ** 2).sum() * (fl / f['W']) ** 2 * 4   # r normalised to half width
    u = u * (1 + (c[7] if usek1 else 0) * r2)
    return np.array([f['W'] / 2 + fl * u[0], f['H'] / 2 + fl * u[1]])
def pt(n, P):
    b = base(n)
    X = P[b].copy() if b in P else L[b if b in L else n].copy()
    if b in P and b in ZONLY: X[:2] = L[b][:2]
    if b in P and mir(n): X[0] = -X[0]
    if b not in P: X = L[n]
    return X
def res(x):
    cams, P = unpack(x); r = []
    for c, f in zip(cams, frames):
        for n, uv in f['refs'].items():
            r += list(proj(c, pt(n, P), f) - uv)
        r.append(c[7] * 50)                     # weak prior on k1
    return np.array(r)
sol = least_squares(res, x0, loss='soft_l1', f_scale=8)
cams, P = unpack(sol.x)
for c, f in zip(cams, frames):
    e = [np.hypot(*(proj(c, pt(n, P), f) - uv)) for n, uv in f['refs'].items()]
    print(f"{f['name']}: rms {np.sqrt(np.mean(np.square(e))):.1f} px, focal {np.exp(c[6]):.0f}, k1 {c[7]:+.3f};  " +
          ', '.join(f'{n} {v:.0f}' for n, v in zip(f['refs'], e)))
for n in freepts:
    print(f'{n}: solved {np.round(P[n]).tolist()}  model {np.round(L[n]).tolist()}  diff {np.round(P[n] - L[n]).tolist()}')
if '--write' in sys.argv:                     # cameras for scripts/3d/render_cams.py ({"measure": path}); k1 dropped
    for c, f in zip(cams, frames):
        R = cv2.Rodrigues(c[:3])[0]; eye = -R.T @ c[3:6]
        out = HERE / 'measure' / 'film' / f"{f['name']}.ba.camera.json"
        out.write_text(json.dumps({'size': [f['W'], f['H']], 'focalPx': float(np.exp(c[6])), 'principalPx': [f['W'] / 2, f['H'] / 2],
                                   'R': R.tolist(), 'centreMm': eye.tolist(), 'k1': float(c[7])}, indent=1))
        print('wrote', out.name)

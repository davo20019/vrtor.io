"""Round 8: the car's long character lines (functions of z) fitted to their traces in the solved photos.
Each line: knots in z; x and y at the knots are solved so the line's projections pass through the traced pixels (distance to
the projected curve, so no point-to-point matching is needed). -> lines.json {name: [[x, y, z], ...] at the knots}"""
import json
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares
from scipy.interpolate import PchipInterpolator, CubicSpline
import importlib.util
HERE = Path(__file__).resolve().parent
from solve_crops import CROPS
C = json.loads((HERE / 'cams.json').read_text()); P = json.loads((HERE / 'points.json').read_text())
T = json.loads((HERE / 'traces.json').read_text())
def px(tr):
    out = []
    for key, uvs in tr.items():
        mir = key.startswith('R:'); ph, ox, oy, k = CROPS[key.split(':')[-1]]
        out.append((ph, mir, np.array([[ox + u / k, oy + v / k] for u, v in uvs])))
    return out
def project(ph, X, mir):
    c = C[ph]; X = X * ([-1, 1, 1] if mir else [1, 1, 1])
    Pc = (np.array(c['R']) @ (X - np.array(c['eye'])).T).T
    return np.array(c['pp']) + c['f'] * Pc[:, :2] / Pc[:, 2:3]
def dist(pl, q):
    a, b = pl[:-1], pl[1:]; d = b - a; L = (d ** 2).sum(1) + 1e-9
    t = np.clip(((q[:, None] - a) * d).sum(2) / L, 0, 1)
    cl = a + t[..., None] * d; D = np.linalg.norm(q[:, None] - cl, axis=2); j = D.argmin(1)
    n = np.c_[-d[j, 1], d[j, 0]] / np.sqrt(L[j])[:, None]
    return ((q - cl[np.arange(len(q)), j]) * n).sum(1)
out = {}
for name, L in T.items():
    tr = px(L['trace']); kz = np.array(L['z'], float)[::-1]          # ascending
    n = len(kz); pins = {P[p][2]: P[p] for p in L.get('pins', [])}
    init = np.array(sorted([P[p] for p in L['init']], key=lambda p: p[2]))
    x0 = np.r_[np.interp(kz, init[:, 2], init[:, 0]), np.interp(kz, init[:, 2], init[:, 1])]
    zs = np.linspace(kz[0], kz[-1], 400)
    def curve(x):
        return np.c_[PchipInterpolator(kz, x[:n])(zs), PchipInterpolator(kz, x[n:])(zs), zs]
    def res(x):
        X = curve(x); r = []
        for ph, mir, q in tr: r.append(dist(project(ph, X, mir), q) / 2.0)
        h = np.diff(kz)
        for v in (x[:n], x[n:]):
            s = np.diff(v) / h; r.append(np.diff(s) / (L.get('bend', .25) ))      # bending
        if pins:
            pz = np.array(sorted(pins)); i = np.abs(zs[:, None] - pz).argmin(0)
            r.append(((X[i, :2] - np.array([pins[z][:2] for z in pz])) / 4).ravel())
        return np.concatenate(r)
    s = least_squares(res, x0, loss='soft_l1'); X = curve(s.x)
    errs = {f'{"R:" if m else ""}{ph}': round(float(np.sqrt((dist(project(ph, X, m), q) ** 2).mean())), 1) for ph, m, q in tr}
    print(name, errs)
    for i in range(n)[::-1] if False else range(n - 1, -1, -1): print(f'   z {kz[i]:7.0f}  x {s.x[i]:6.0f}  y {s.x[n+i]:6.0f}')
    out[name] = [[round(s.x[i], 1), round(s.x[n + i], 1), float(kz[i])] for i in range(n - 1, -1, -1)]
(HERE / 'lines.json').write_text(json.dumps(out, indent=0))

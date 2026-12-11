"""Cuts the cloth for folds.py: each tube's own shape, the suit beneath, and the cloth as cut."""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from shape import Tube, SIM, HOLD, SLACK

WORK = Path(__file__).parent / 'work'
WORK.mkdir(exist_ok=True)
BEND = dict(arm=1.2, leg=1.6, torso=2.0)
for k, name in enumerate(SIM):
    rng = np.random.default_rng(5 + k)
    t = Tube(name)
    n, m = SIM[name]
    v, u = np.linspace(0, 1, m), np.arange(n) / n
    base = t.at(u[None], v[:, None])
    s = t._s(v)
    nrm = np.cross(np.roll(base, -1, 1) - np.roll(base, 1, 1), np.gradient(base, axis=0))
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True) + 1e-9
    sl = np.array(SLACK[name])
    ax, ho = np.interp(s, sl[:, 0], sl[:, 1]), np.interp(s, sl[:, 0], sl[:, 2])
    long = np.concatenate([[s[0]], s[0] + np.cumsum(np.diff(s) * (1 + (ax[1:] + ax[:-1]) / 2))])
    cut = base.copy()
    mid = t.abc(s)[2][:, None]
    cut[..., 0] *= 1 + ho[:, None]
    cut[..., 1] = (cut[..., 1] - mid) * (1 + ho[:, None]) + mid
    cut[..., 2] = long[:, None]
    # Starting unevenly, longer round than along.
    f = gaussian_filter(rng.standard_normal((m, n)), (3, 9), mode=('nearest', 'wrap')) + 0.7 * gaussian_filter(rng.standard_normal((m, n)), (6, 7), mode=('nearest', 'wrap'))
    held = np.zeros(m, bool)
    for q in HOLD[name]:
        held[np.argmin(abs(s - q))] = True
    held[[0, -1]] = True
    cut += nrm * (f / f.std() * 0.0025 * np.where(held, 0, 1)[:, None])[..., None]
    body = base - nrm * 0.005
    np.savez(WORK / f'{name}-in.npz', base=base, cut=cut, body=body, nrm=nrm, held=held, bend=BEND[name])

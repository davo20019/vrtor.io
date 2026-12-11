"""Pixels of a solved photo onto a plane: ray(photo, px, py, axis, value) -> (x, y, z) in mm. cams.json's pixels are the photo's own."""
import json, numpy as np
from pathlib import Path
C = json.loads((Path(__file__).resolve().parent.parent / 'measure/round8/cams.json').read_text())
def ray(n, px, py, ax, v):
    c = C[n]; R = np.array(c['R']); e = np.array(c['eye']); d = R.T @ np.array([(px - c['pp'][0]) / c['f'], (py - c['pp'][1]) / c['f'], 1])
    i = 'xyz'.index(ax); return e + d * (v - e[i]) / d[i]
def px(n, p):
    c = C[n]; q = np.array(c['R']) @ (np.array(p, float) - c['eye']); return c['f'] * q[:2] / q[2] + c['pp']

"""Pinhole projection through the Burton cameras solved by the couches group (../couches/cams.json), in the same
convention as ../couches/render.py: yaw from +X (east) counter-clockwise, pitch up, roll; f, cx, cy in pixels.

  proj(cam, (E, N, Z)) -> (x, y) pixel;  floor(cam, x, y, z=0) -> (E, N) where the pixel's ray meets height z;
  plane_e(cam, x, y, E) -> (N, Z) where the ray meets the vertical plane at E;  plane_n(cam, x, y, N) -> (E, Z).
"""
import json
import math
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CAMS = json.load(open(os.path.join(HERE, '..', 'couches', 'cams.json')))


def basis(c):
    y, p, r = map(math.radians, (c['yaw'], c['pitch'], c['roll']))
    fwd = np.array([math.cos(p) * math.cos(y), math.cos(p) * math.sin(y), math.sin(p)])
    right = np.array([math.sin(y), -math.cos(y), 0.0])
    up = np.cross(right, fwd)
    cr, sr = math.cos(r), math.sin(r)
    return fwd, cr * right + sr * up, -sr * right + cr * up


def proj(cam, P):
    c = CAMS[cam] if isinstance(cam, str) else cam
    fwd, right, up = basis(c)
    d = np.asarray(P, float) - np.asarray(c['pos'])
    z = d @ fwd
    return c['cx'] + c['f'] * (d @ right) / z, c['cy'] - c['f'] * (d @ up) / z


def ray(cam, x, y):
    c = CAMS[cam] if isinstance(cam, str) else cam
    fwd, right, up = basis(c)
    v = fwd + right * (x - c['cx']) / c['f'] - up * (y - c['cy']) / c['f']
    return np.asarray(c['pos'], float), v / np.linalg.norm(v)


def floor(cam, x, y, z=0.0):
    o, v = ray(cam, x, y)
    t = (z - o[2]) / v[2]
    p = o + t * v
    return round(p[0], 3), round(p[1], 3)


def plane_e(cam, x, y, E):
    o, v = ray(cam, x, y)
    t = (E - o[0]) / v[0]
    p = o + t * v
    return round(p[1], 3), round(p[2], 3)


def plane_n(cam, x, y, N):
    o, v = ray(cam, x, y)
    t = (N - o[1]) / v[1]
    p = o + t * v
    return round(p[0], 3), round(p[2], 3)

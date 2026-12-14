"""Pinhole cameras in room coordinates (metres; x = east, y = north, z = up; origin = inner SW corner, floor).

A camera is [cx, cy, cz, yaw, pitch, roll, log f]: position, heading (yaw 0 looks east, 90 north, degrees),
pitch (negative looks down), roll, and focal length in px. Principal point at the image centre.
"""
import numpy as np

ROOM_E = 3.53   # east wall face at the south end (i.G.11, calibrated)
ROOM_H = 2.75   # ceiling (TMP section: 166.123 - 163.365 = 2.758)


def rot(yaw, pitch, roll):
    y, p, r = np.radians([yaw, pitch, roll])
    d = np.array([np.cos(p) * np.cos(y), np.cos(p) * np.sin(y), np.sin(p)])      # forward
    right = np.array([np.sin(y), -np.cos(y), 0.0])                                 # horizontal right
    up = np.cross(right, d)
    # roll about the forward axis
    c, s = np.cos(r), np.sin(r)
    right, up = c * right + s * up, -s * right + c * up
    return np.array([right, -up, d])        # OpenCV rows: x right, y down, z forward


def project(cam, X, size):
    X = np.atleast_2d(X)
    R = rot(*cam[3:6])
    f = np.exp(cam[6])
    Xc = (X - cam[:3]) @ R.T
    z = np.maximum(Xc[:, 2], 1e-3)
    return np.stack([f * Xc[:, 0] / z + size[0] / 2, f * Xc[:, 1] / z + size[1] / 2], 1)


def ray(cam, px, size):
    R = rot(*cam[3:6])
    f = np.exp(cam[6])
    d = R.T @ np.array([(px[0] - size[0] / 2) / f, (px[1] - size[1] / 2) / f, 1.0])
    return d / np.linalg.norm(d)


def line_resid(cam, p0, d, pxs, size):
    """Distance (px) of each marked pixel from the projected 3D line p0 + t d."""
    a, b = project(cam, np.array([p0, np.asarray(p0) + np.asarray(d)]), size)
    n = np.array([-(b - a)[1], (b - a)[0]])
    n /= np.linalg.norm(n)
    return (np.asarray(pxs, float) - a) @ n


def circle_pts(c, n, r, k=96):
    n = np.asarray(n, float) / np.linalg.norm(n)
    a = np.cross(n, [0, 0, 1.0])
    if np.linalg.norm(a) < 1e-6:
        a = np.array([1.0, 0, 0])
    a /= np.linalg.norm(a)
    b = np.cross(n, a)
    t = np.linspace(0, 2 * np.pi, k, endpoint=False)
    return np.asarray(c) + r * (np.outer(np.cos(t), a) + np.outer(np.sin(t), b))


def curve_resid(poly2d, pxs):
    """Distance (px) of each marked pixel from a closed projected polyline."""
    P = np.asarray(poly2d)
    Q = np.roll(P, -1, 0)
    out = []
    for p in np.asarray(pxs, float):
        v = Q - P
        t = np.clip(np.sum((p - P) * v, 1) / np.maximum(np.sum(v * v, 1), 1e-9), 0, 1)
        out.append(np.min(np.linalg.norm(P + t[:, None] * v - p, axis=1)))
    return np.array(out)


def normal_from(az, el):
    """Unit normal from azimuth (deg, 0 = east, 90 = north) and elevation (deg above horizontal)."""
    a, e = np.radians([az, el])
    return np.array([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)])

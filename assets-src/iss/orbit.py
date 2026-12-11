"""The station's orbit for this subject: one lap, 51.64 degrees, 420 km up. Shared by earth.py; orbit.js is the same in the app.

Earth-fixed axes: x to 0 N 0 E, z to the north pole. The lap starts (t = 0) over the dark Pacific, where its end joins its start.
"""
import numpy as np
RE, ALT = 6371.0, 420.0
MU, WE = 398600.4418, 7.2921159e-5
INC = np.radians(51.64)
N = np.sqrt(MU / (RE + ALT) ** 3)          # rad/s round the orbit
T = 2 * np.pi / N
def frame(t, u0, lon0):
    """Earth-fixed unit vectors at time t: up (zenith), and the way the ground track runs; u0 the place in the orbit at t = 0, lon0 the longitude of the rising node then."""
    t = np.asarray(t, float)
    u = u0 + N * t
    L = lon0 - WE * t
    cu, su, cl, sl, ci, si = np.cos(u), np.sin(u), np.cos(L), np.sin(L), np.cos(INC), np.sin(INC)
    r = np.stack([cl * cu - sl * su * ci, sl * cu + cl * su * ci, su * si], -1)
    v = np.stack([-cl * su - sl * cu * ci, -sl * su + cl * cu * ci, cu * si], -1)   # inertial forward, in these axes
    return r, v

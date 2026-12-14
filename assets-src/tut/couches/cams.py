"""Burton's cameras for the couches, in room coordinates (metres; X = east from the west wall, Y = north from the
south wall, Z = up from the floor), and the solver that finds them.

  python3 assets-src/tut/couches/cams.py        # solves 011, prints residuals, writes cams.json

A camera is a pinhole: position, yaw (azimuth of the view, degrees, 180 = looking west), pitch, roll, focal length
in px and the principal point (Burton's view camera could shift its lens, so the principal point is free when the
photo can measure it).

009 (west wall from the doorway) is solved in closed form from four cues that agree (see spec.md, "Camera 009"):
  - the cow's east side, 221 cm long (card 73) between the nose and the back of the tail loop, spans 582 px;
  - the cow's tail top (144, card) and body top (144 - 45.8, card) sit 120 px apart: 2.62 px/cm on its own;
  - the bed's foot panel, seen edge-on, shows its near edge at x 228 and its far edge at x 298 (91.5 cm apart);
  - the ceiling line (2.75 m, TMP) at y 22 and the bodies' tops at y 357.
It is level (vertical edges are vertical), looks due west, and stands in the doorway.
"""
import json
import math
import os

import numpy as np
from scipy.optimize import least_squares

HERE = os.path.dirname(os.path.abspath(__file__))

PED = 0.09          # pedestal height, m (guess, spec.md)


def basis(yaw, pitch, roll):
    y, p, r = map(math.radians, (yaw, pitch, roll))
    fwd = np.array([math.cos(p) * math.cos(y), math.cos(p) * math.sin(y), math.sin(p)])
    right = np.array([math.sin(y), -math.cos(y), 0.0])
    up = np.cross(right, fwd)
    c, s = math.cos(r), math.sin(r)
    right, up = c * right + s * up, -s * right + c * up
    return fwd, right, up


def project(cam, P):
    P = np.atleast_2d(np.asarray(P, float))
    fwd, right, up = basis(cam['yaw'], cam['pitch'], cam['roll'])
    d = P - np.asarray(cam['pos'])
    z = d @ fwd
    return np.stack([cam['cx'] + cam['f'] * (d @ right) / z, cam['cy'] - cam['f'] * (d @ up) / z], 1)


def unproject_to_plane(cam, px, axis, value):
    """Pixel -> the point where its ray meets the plane {axis = value} (axis 0 = E, 1 = N, 2 = Z)."""
    fwd, right, up = basis(cam['yaw'], cam['pitch'], cam['roll'])
    px = np.atleast_2d(np.asarray(px, float))
    rays = fwd[None] + ((px[:, :1] - cam['cx']) / cam['f']) * right[None] - ((px[:, 1:] - cam['cy']) / cam['f']) * up[None]
    o = np.asarray(cam['pos'])
    t = (value - o[axis]) / rays[:, axis]
    return o[None] + t[:, None] * rays


# ---------------------------------------------------------------------------------------------------------- 009
CAM009 = {'pos': [3.79, 4.275, 1.484], 'yaw': 180.0, 'pitch': 0.0, 'roll': 0.0, 'f': 679.0, 'cx': 502.5, 'cy': 249.0,
          'size': [1005, 737]}

# ---------------------------------------------------------------------------------------------------------- 011
# South end from the east side of the room, looking south-west at the hippopotamus couch. Known points: the room's
# south-west ceiling corner, points on the hippo's east side already measured in 009, the hind and fore paws on the
# pedestal (legs placed symmetrically on the plan's pedestal, as the other two couches show), and stool 84's seat
# (card 84: 33 x 30, 29.5 high; plan centre E 1.51, N 2.415).
E_HIPPO = 0.66 + 0.5225
REF011 = {
    'room SW ceiling corner': ([0.0, 0.0, 2.75], [521.7, 31.7]),
    'hippo upper jaw tip':    ([E_HIPPO, 2.979, 1.288], [808, 245]),
    'hippo ear tip':          ([E_HIPPO, 2.718, 1.419], [733, 203]),
    'hippo hind paws':        ([E_HIPPO, 0.947, PED], [445, 508]),
    'stool 84 seat':          ([1.51, 2.415, 0.295], [597, 560]),
}
# Lines whose image is a set of pixels with no known point on them: the room's ceiling edges, and the fore leg
# (its paws are hidden behind stool 83 in 011; its centre line is vertical at the plan's N).
LINES011 = {
    'south wall top': ([0.0, 0.0, 2.75], [3.55, 0.0, 2.75], [[350, 5], [440, 19]]),
    'west wall top': ([0.0, 0.0, 2.75], [0.0, 7.86, 2.75], [[603, 0], [570, 13]]),
    'hippo fore leg centre': ([E_HIPPO, 2.633, 0.0], [E_HIPPO, 2.633, 1.0], [[707, 450], [707, 520]]),
}


def line_res(cam, a, b, pts):
    q = project(cam, [a, b])
    d = q[1] - q[0]
    n = np.array([-d[1], d[0]]) / np.linalg.norm(d)
    return [(np.asarray(p) - q[0]) @ n for p in pts]


def solve(refs, size, x0, free_pp=False, lines=None):
    names = list(refs)
    P = np.array([refs[n][0] for n in names], float)
    px = np.array([refs[n][1] for n in names], float)

    def cam_of(v):
        c = {'pos': list(v[:3]), 'yaw': v[3], 'pitch': v[4], 'roll': v[5], 'f': v[6],
             'cx': v[7] if free_pp else size[0] / 2, 'cy': v[8] if free_pp else size[1] / 2, 'size': size}
        return c

    def res(v):
        c = cam_of(v)
        r = list((project(c, P) - px).ravel())
        for a, b, pts in (lines or {}).values():
            r += line_res(c, a, b, pts)
        return r

    r = least_squares(res, x0, x_scale='jac')
    cam = cam_of(r.x)
    err = np.linalg.norm((project(cam, P) - px), axis=1)
    errs = dict(zip(names, err.round(1).tolist()))
    for k, (a, b, pts) in (lines or {}).items():
        errs[k] = [round(abs(e), 1) for e in line_res(cam, a, b, pts)]
    return cam, errs


# ---------------------------------------------------------------------------------------------------------- 020
# Under the lion couch, square on to its east side from close in front: a similarity on the animal's plane
# (profiles.py), 523 px/m, N 5.427 at x 100, the paws (pedestal top) at y 728. Turned into a level camera looking
# west for the review render; the focal length (700 px) is a guess that only changes how things off the plane look.
def cam020(f=700.0, W=995, H=737, E_plane=0.665 + 0.5225):
    d = f / 523.0
    return {'pos': [E_plane + d, 5.427 + (W / 2 - 100) / 523.0, PED + (728 - H / 2) / 523.0], 'yaw': 180.0,
            'pitch': 0.0, 'roll': 0.0, 'f': f, 'cx': W / 2, 'cy': H / 2, 'size': [W, H]}


def main():
    out = {'009': CAM009, '020': cam020()}
    cam, err = solve(REF011, [1008, 741], [3.0, 3.6, 1.5, 225.0, -8.0, 0.0, 700.0], lines=LINES011)
    print('011', {k: round(v, 3) if isinstance(v, float) else v for k, v in cam.items()})
    print('    residuals px', err)
    out['011'] = cam
    json.dump(out, open(os.path.join(HERE, 'cams.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()

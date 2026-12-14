"""Solve Burton's cameras for 012 and 037 and measure the wheels and the body that both photos show.

  python3 solve.py            (numpy, scipy, opencv)  ->  solved.json

Everything is in room coordinates (camlib.py). Pixel marks are read off the public-domain Commons scans
(Tutankhamun tomb photographs 2_012, 1010 x 739 px, and 2_037, 716 x 976 px); the photos are not in the repo.
Known 3D points: the Antechamber's ceiling corners and edges (TMP and i.G.11), stool 84 and box 68 (card and
i.G.11 footprints), calcite vases 124 and 126 (card heights, i.G.11 positions). The pole standing against
the south wall, wheels 131 and 132 are seen in both photos and solved with the 037 camera.
"""
import json
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import least_squares, minimize
from scipy.spatial.transform import Rotation as Rot

from bodygeo import BODIES, sample_points
from camlib import ROOM_E as E, ROOM_H as H, circle_pts, curve_resid, line_resid, normal_from, project

HERE = Path(__file__).parent
S12, S37 = (1010, 739), (716, 976)

# ------------------------------------------------------------------------------------------ marks (px)
P012 = [((E, 0, H), (148, 48)),            # SE ceiling corner
        ((0, 0, H), (595, 90)),            # SW ceiling corner
        ((1.67, 2.59, 0), (571, 531)),     # stool 84, NE foot (i.G.11 N 2.24-2.59, E 1.35-1.67)
        ((1.67, 2.24, 0), (541, 506)),     # stool 84, SE foot
        ((1.80, 3.50, 0), (690, 646))]     # box 68, NE bottom corner (N 3.10-3.50, E 1.35-1.80)
L012 = [((0, 0, H), (0, 1, 0), [(680, 45), (740, 12)]),        # ceiling / west wall
        ((E, 0, H), (0, 1, 0), [(130, 0), (139, 24)]),         # ceiling / east wall
        ((0, 0, 0), (0, 0, 1), [(597, 120), (598, 160)]),      # SW corner
        ((E, 0, 0), (0, 0, 1), [(148, 100), (150, 200)])]      # SE corner
P037 = [((E, 0, H), (505, 50)),
        ((2.46, 1.83, 0.32), (647, 633)),  # vase 124 lip (H 32.0)
        ((2.388, 2.286, 0.264), (668, 693))]   # vase 126 lip (H 26.4)
L037 = [((E, 0, H), (0, 1, 0), [(440, 0), (460, 17.5), (480, 32.5)]),
        ((E, 0, H), (1, 0, 0), [(560, 45), (640, 35), (710, 24)]),
        ((E, 0, 0), (0, 0, 1), [(508, 60), (510, 190)])]
POLE_TOP = ((262, 95), (650, 82))          # the pole standing against the south wall, in 012 and 037
WHEELS = {   # outer rim edge marks, hub, i.G.11 centre (E, N, sigma)
    '131': dict(plan=(2.65, 3.02, 0.12), hub12=(370, 535),
                r12=[(235, 465), (265, 447), (310, 455), (375, 480), (425, 530), (465, 575), (477, 620), (470, 645),
                     (435, 660), (400, 655), (345, 630), (290, 590), (250, 540), (235, 490)],
                r37=[(207, 760), (240, 650), (325, 605), (450, 602), (550, 650), (620, 760), (615, 850), (560, 920),
                     (450, 955), (325, 935), (240, 850)]),
    '132': dict(plan=(2.85, 3.10, 0.15),
                r12=[(122, 505), (155, 475), (190, 469), (225, 471), (125, 565), (145, 620), (180, 665), (225, 695),
                     (280, 712), (340, 712), (395, 695), (425, 670)],
                r37=[(100, 760), (130, 665), (200, 615), (280, 590), (125, 890)]),
}
W133 = dict(plan=(3.17, 2.90, 0.15),
            r37=[(32, 760), (30, 700), (45, 630), (75, 575), (120, 525), (170, 495), (220, 480), (280, 485),
                 (330, 505), (380, 545), (410, 585)],
            r12=[(30, 440), (65, 395), (110, 377), (150, 371), (190, 385), (225, 420), (20, 490), (15, 550),
                 (20, 605), (40, 650)])
# body 122: two points both photos show (the rear corner bend at the top, the boss at the east wall end)
B122 = {'A': ((285, 123), (455, 138)), 'B': ((75, 300), (228, 390))}
POLY122 = {'037': [(140, 330), (230, 330), (455, 135), (480, 150), (660, 400), (680, 450), (600, 540), (470, 570),
                   (330, 500), (200, 430)],
           '012': [(90, 250), (300, 190), (265, 125), (300, 125), (330, 210), (390, 260), (390, 330), (300, 420),
                   (200, 400), (110, 330)]}
R_FIT = 0.475


def cam_init(c, tgt):
    d = np.asarray(tgt) - c
    return [*c, np.degrees(np.arctan2(d[1], d[0])), np.degrees(np.arctan2(d[2], np.hypot(d[0], d[1]))), 0]


def refs(c, P, L, S):
    r = []
    for X, px in P:
        r += list(project(c, X, S)[0] - px)
    for p0, d, pp in L:
        r += list(line_resid(c, p0, d, pp, S))
    return r


def solve_012():
    best = None
    for cx in (1.5, 2.5, 3.5):
        for cy in (3, 4, 5):
            for cz in (1.2, 1.7):
                for f in (600, 900, 1300):
                    s = least_squares(lambda c: np.array(refs(c, P012, L012, S12)),
                                      cam_init([cx, cy, cz], [1.5, 0.5, 1.0]) + [np.log(f)], loss='soft_l1', f_scale=2)
                    if best is None or s.cost < best.cost:
                        best = s
    return best.x


def wheel_res(q, rims, cams):
    c, n = q[:3], normal_from(q[3], q[4])
    poly = {k: project(cams[k][0], circle_pts(c, n, R_FIT, 180), cams[k][1]) for k in rims}
    r = []
    for k, pxs in rims.items():
        r += list(curve_resid(poly[k], pxs))
    low = np.min(circle_pts(c, n, R_FIT, 72)[:, 2])
    r.append(min(low + 0.01, 0) * 400)
    return r


def solve_037(c12):
    W = list(WHEELS)

    def res(p):
        c, pole = p[:7], p[7:10]
        r = refs(c, P037, L037, S37)
        r += list(project(c12, pole, S12)[0] - POLE_TOP[0]) + list(project(c, pole, S37)[0] - POLE_TOP[1])
        r.append((pole[1] - 0.04) / 0.05 * 5)          # it stands against the wall
        cams = {'012': (c12, S12), '037': (c, S37)}
        for i, w in enumerate(W):
            q = p[10 + 5 * i:15 + 5 * i]
            m = WHEELS[w]
            r += wheel_res(q, {'012': m['r12'], '037': m['r37']}, cams)
            if 'hub12' in m:
                r += list((project(c12, q[:3], S12)[0] - m['hub12']) * 0.7)
            e, nn, sg = m['plan']
            r += [(q[0] - e) / sg * 4, (q[1] - nn) / sg * 4]
        return np.array(r)

    best = None
    for c0 in ([2.0, 5.4, 1.5, -65, -10, -2, np.log(1000)], [1.7, 4.7, 0.95, -59, -3, -2, np.log(980)],
               [2.3, 3.8, 1.6, -45, -30, 0, np.log(700)]):
        p0 = np.r_[c0, [2.81, 0.04, 2.5], [2.62, 2.9, 0.25, 160, 50], [2.84, 3.04, 0.25, 150, 55]]
        s = least_squares(res, p0, loss='soft_l1', f_scale=3)
        if best is None or s.cost < best.cost:
            best = s
    p = best.x
    wheels = {w: p[10 + 5 * i:15 + 5 * i] for i, w in enumerate(W)}
    return p[:7], p[7:10], wheels, float(np.sqrt(np.mean(res(p) ** 2)))


def solve_133(cams):
    m = W133

    def res(q):
        r = wheel_res(q, {'012': m['r12'], '037': m['r37']}, cams)
        e, nn, sg = m['plan']
        return np.array(r + [(q[0] - e) / sg * 4, (q[1] - nn) / sg * 4])
    best = None
    for az in range(0, 360, 30):
        for el in (15, 35, 55, 75):
            s = least_squares(res, [m['plan'][0], m['plan'][1], 0.4, az, el], loss='soft_l1', f_scale=3)
            if best is None or s.cost < best.cost:
                best = s
    return best.x, float(np.sqrt(np.mean(res(best.x)[:-2] ** 2)))


def triangulate(c12, c37, a, b):
    from camlib import ray
    d1, d2 = ray(c12, a, S12), ray(c37, b, S37)
    o1, o2 = c12[:3], c37[:3]
    t = np.linalg.lstsq(np.array([d1, -d2]).T, o2 - o1, rcond=None)[0]
    p, q = o1 + t[0] * d1, o2 + t[1] * d2
    return (p + q) / 2, float(np.linalg.norm(p - q))


def body_iou(name, R, o, polys, cams):
    P = sample_points(BODIES[name]) @ R.T + o
    tot = 0
    for k, poly in polys.items():
        c, S = cams[k]
        m = np.zeros((S[1], S[0]), np.uint8)
        cv2.fillPoly(m, [np.array(poly, np.int32)], 1)
        pm = np.zeros_like(m)
        for u, v in project(c, P, S).astype(int):
            if 0 <= u < S[0] and 0 <= v < S[1]:
                cv2.circle(pm, (int(u), int(v)), 9, 1, -1)
        tot += (m & pm).sum() / max((m | pm).sum(), 1)
    return tot / len(polys)


def solve_122(cams, A, B):
    """Rear edge of the floor from B (local -x) to A (local +x); the turn about it fitted to both outlines.

    Both photos show the outer face of the relief siding with the window cut beside the rail, so the body's
    front faces the cameras (checked against the mirror pose, which shows the floor's underside instead)."""
    mid = (A + B) / 2
    ex = (A - B) / np.linalg.norm(A - B)
    a0 = np.cross(ex, [0, 0, 1.0])
    a0 /= np.linalg.norm(a0)
    b0 = np.cross(ex, a0)
    W = BODIES['122']['W']

    def cost(p):
        R = Rot.from_rotvec(p[3:]).as_matrix()
        o = p[:3]
        c = -body_iou('122', R, o, POLY122, cams)
        c += np.linalg.norm(R @ [W / 2, 0, 0] + o - A) * 0.3 + np.linalg.norm(R @ [-W / 2, 0, 0] + o - B) * 0.3
        return c
    best = None
    for th in (40, 50, 60):
        ey = np.cos(np.radians(th)) * a0 + np.sin(np.radians(th)) * b0
        R0 = np.array([ex, ey, np.cross(ex, ey)]).T
        r = minimize(cost, np.r_[mid, Rot.from_matrix(R0).as_rotvec()], method='Nelder-Mead',
                     options={'maxiter': 1500, 'xatol': 1e-3, 'fatol': 1e-4})
        if best is None or r.fun < best.fun:
            best = r
    R = Rot.from_rotvec(best.x[3:]).as_matrix()
    return best.x[:3], R, body_iou('122', R, best.x[:3], POLY122, cams)


def main():
    c12 = solve_012()
    rms12 = float(np.sqrt(np.mean(np.square(refs(c12, P012, L012, S12)))))
    c37, pole, wheels, rms37 = solve_037(c12)
    cams = {'012': (c12, S12), '037': (c37, S37)}
    q133, rms133 = solve_133(cams)
    wheels['133'] = q133
    A, eA = triangulate(c12, c37, *B122['A'])
    B, eB = triangulate(c12, c37, *B122['B'])
    o122, R122, iou122 = solve_122(cams, A, B)
    out = {
        'cameras': {'012': {'cam': c12.tolist(), 'size': S12, 'rmsPx': rms12,
                            'photo': 'photos/Burton_album2_012_neg_p0012.jpg'},
                    '037': {'cam': c37.tolist(), 'size': S37, 'rmsPx': rms37,
                            'photo': 'photos/Burton_album2_037_neg_p0037.jpg'}},
        'poleTop': pole.tolist(),
        'wheels': {w: {'c': q[:3].tolist(), 'az': float(q[3] % 360), 'el': float(q[4])} for w, q in wheels.items()},
        'body122': {'o': o122.tolist(), 'R': R122.tolist(), 'A': A.tolist(), 'B': B.tolist(),
                    'missA': eA, 'missB': eB, 'iou': iou122},
    }
    (HERE / 'solved.json').write_text(json.dumps(out, indent=1))
    print(f'012: camera {np.round(c12[:3], 2)} f {np.exp(c12[6]):.0f} px, rms {rms12:.1f} px')
    print(f'037: camera {np.round(c37[:3], 2)} f {np.exp(c37[6]):.0f} px, rms {rms37:.1f} px (with wheels)')
    print('pole top', np.round(pole, 3))
    for w, q in wheels.items():
        print('wheel', w, np.round(q, 3))
    print('133 rim rms', round(rms133, 1))
    print('122 A', np.round(A, 3), eA, 'B', np.round(B, 3), eB, 'iou', round(iou122, 3))


if __name__ == '__main__':
    main()

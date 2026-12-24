"""Handrails, lamps, signs, poles and wires, where the photos show them."""
import json, numpy as np
from houses import IRON

def rail(m, q, y, ht=.92, every=1.5):
    p = np.c_[q[:, 0], y + ht, q[:, 1]]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, s[-1], max(3, int(s[-1] / .5))); P = np.c_[[np.interp(t, s, p[:, i]) for i in range(3)]].T
    m.tube('metal', P, .024, 6, IRON); m.tube('metal', P - [0, .42, 0], .017, 5, IRON)
    for u in np.arange(.1, s[-1], every): a = np.array([np.interp(u, s, p[:, i]) for i in range(3)]); m.tube('metal', [a - [0, ht + .15, 0], a], .022, 6, IRON)

def build(D, m, g, h):
    paths = json.load(open(D + '/work/paths.json')); signs = []
    for k, p in paths.items():
        q = np.array(p['line'])[::4]; T = np.gradient(q[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.c_[-T[:, 1], T[:, 0]]
        for side in ((1,) if k == 'south3' else (-1,) if k in ('north1', 'north3') else (1, -1)): e = q[:, :2] + N * side * (p['w'] / 2 - .07); rail(m, e, h(e[:, 0], e[:, 1]))
    def cobra(x, z, a, H=7.2):
        y = h(x, z); d = np.array([np.cos(a), 0, np.sin(a)]); m.tube('metal', [(x, y - .2, z), (x, y + H, z)], .075, 8, (.42, .43, .42)); t = np.linspace(0, 1, 7)[:, None]; b = np.array([x, y + H - .3, z]); P = b + d * 1.9 * t + np.array([0, 1., 0]) * .55 * np.sin(t * np.pi / 2); m.tube('metal', P, .03, 6, (.45, .46, .45)); c = P[-1] + d * .28; m.box('metal', c, (.62, .14, .26), -a, (.66, .67, .66), True); m.box('blind', c - [0, .075, 0], (.34, .02, .18), -a, (.9, .88, .8), True)
    for x, z, a in ((-45.9, -5.4, -1.2), (17.2, 9.2, -1.4), (28.9, -7.4, 1.8), (-9.2, -13.9, 1.5), (60.6, 10.9, -.6), (-68.0, -9.8, -.4)): cobra(x, z, a)
    def post(x, z, yaw, w, H, tex, hh=None): y = h(x, z); m.tube('metal', [(x, y - .2, z), (x, y + H, z)], .028, 6, (.55, .56, .55)); signs.append(dict(x=round(x, 2), y=round(y + H - w / 2 + .02, 2), z=round(z, 2), yaw=round(yaw, 3), w=w, h=hh or w, tex=tex))
    E, W = np.pi / 2, -np.pi / 2  # the way each sign faces: E towards the bay, W towards Hyde
    post(55.2, 9.0, E, .75, 2.6, 'noentry'); post(59.7, 2.3, E, .75, 2.6, 'noentry'); post(-66.9, -10.6, W, .61, 2.5, 'curve'); post(-14.6, 2.7, W, .75, 2.9, 'montclair', .16); post(-68.4, -8.6, W, .9, 2.3, 'welcome', .6); post(-27.2, -5.0, W, .45, 1.5, 'keepoff', .35)
    # Wooden poles and wires over Leavenworth.
    P = [(67.6, 21.8), (72.6, -34.0), (64.4, 46)]; tops = []
    for x, z in P:
        y = h(x, z); m.tube('bark', [(x, y - .3, z), (x, y + 11.6, z)], .15, 9, (.20, .15, .11)); tops.append((x, y, z))
        for yy in (11.1, 10.1): m.box('bark', (x, y + yy, z), (2.3, .11, .1), .17, (.24, .19, .14), True)
    for a, b in ((tops[2], tops[0]), (tops[0], tops[1])):
        for o in (-1.0, -.35, .35, 1.0):
            for yy in (11.25, 10.25): t = np.linspace(0, 1, 13); k = np.array([[a[0] + (b[0] - a[0]) * i + o, a[1] + (b[1] - a[1]) * i + yy - 1.1 * 4 * i * (1 - i), a[2] + (b[2] - a[2]) * i] for i in t]); m.tube('wire', k, .012, 4, (.05, .05, .05))
    for x, z in ((66.0, -4.2), (-69.8, -20.6)): y = h(x, z); m.tube('metal', [(x, y, z), (x, y + .95, z)], .27, 14, (.10, .11, .10)); m.tube('metal', [(x, y + .95, z), (x, y + 1.02, z)], .30, 14, (.13, .14, .13))
    return signs

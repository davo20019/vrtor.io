"""Face shape: smooth displacement fields on the head mesh, placed relative to the eyes.

Each bump is (centre, radii, displacement), centre relative to the midpoint between the eye bones
(Blender frame: +x the figure's left, -y forward, +z up), radii in metres, displacement in metres.
Bilateral bumps are mirrored (x and the x displacement flip). Used for small differences between
identities (jaw, chin, nose, cheeks, brow, face length) and for Beethoven's head from the life mask."""
import math, random
import numpy as np
from mathutils import Vector


def apply(mesh, kinds, L, bumps, only_head=True):
    E = (L['eyeL'] + L['eyeR']) / 2
    me = mesh.data
    vs = set()
    for p in me.polygons:
        if not only_head or kinds[p.material_index] == 'head':
            vs.update(p.vertices)
    idx = np.array(sorted(vs))
    co = np.array([me.vertices[i].co[:] for i in idx], np.float64)
    rel = co - np.array(E[:])
    disp = np.zeros_like(co)
    for b in bumps:
        c, r, d = np.array(b[0], float), np.array(b[1], float), np.array(b[2], float)
        mirror = b[3] if len(b) > 3 else (abs(c[0]) > 1e-6)
        for s in ((1, -1) if mirror else (1,)):
            cc = c * np.array([s, 1, 1]); dd = d * np.array([s, 1, 1])
            q = ((rel - cc) / r) ** 2
            w = np.exp(-q.sum(1))
            disp += w[:, None] * dd
    co += disp
    for k, i in enumerate(idx):
        me.vertices[i].co = co[k]
    me.update()


def random_bumps(seed, amount=1.0, age=0.5):
    """A small random face: wider or narrower jaw, longer or shorter nose, fuller cheeks, stronger brow,
    longer face; older faces get heavier jowls."""
    r = random.Random(seed)
    a = amount
    u = lambda: r.uniform(-1, 1) * a
    jaw = u() * 0.005; chin = u() * 0.004; nose = u() * 0.004; nosew = u() * 0.003
    cheek = u() * 0.004; brow = abs(u()) * 0.003; length = u() * 0.005
    jowl = max(0.0, age - 0.4) * 0.008 * a
    return [
        ((0.052, 0.035, -0.095), (0.03, 0.04, 0.03), (jaw, 0, -jowl * 0.4)),
        ((0.0, -0.01, -0.118), (0.03, 0.03, 0.025), (0, -chin, -chin * 0.5)),
        ((0.0, -0.045, -0.04), (0.012, 0.02, 0.02), (0, -nose, -nose * 0.4)),
        ((0.012, -0.035, -0.045), (0.012, 0.015, 0.015), (nosew, 0, 0)),
        ((0.045, -0.01, -0.045), (0.022, 0.025, 0.025), (cheek * 0.6, -cheek, 0)),
        ((0.028, -0.025, 0.018), (0.022, 0.015, 0.012), (0, -brow, 0)),
        ((0.0, -0.01, -0.105), (0.06, 0.06, 0.035), (0, 0, -length)),
        ((0.05, 0.0, -0.085), (0.025, 0.03, 0.02), (jowl * 0.5, -jowl * 0.3, -jowl)),
    ]

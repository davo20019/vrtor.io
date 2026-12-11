"""The A7LB suit's shape (see spec.md), as tubes and parts that each hang on one limb. Metres.

A limb's own axes: x to the wearer's right, f forward, s along it (the torso: up from the hips; arms and legs: down from the
joint; boots: down from the ankle; gauntlets: towards the fingers, f the back of the hand). The app bends each limb's middle
line and carries every point along with the place on it, `s`, that the point hangs on.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

ATLAS = 2048
TORSO, ARM_L, ARM_R, LEG_L, LEG_R, BOOT_L, BOOT_R, CUFF_L, CUFF_R = range(9)
NAMES = ['torso', 'armL', 'armR', 'legL', 'legR', 'bootL', 'bootR', 'cuffL', 'cuffR']
HIP = 0.83                      # the torso's s = 0, above the ground
RECT = dict(arm=(0, 0, 640, 960), leg=(640, 0, 1408, 1280), torso=(0, 1280, 1408, 2048), boot=(1408, 0, 2048, 640),
            cuff=(0, 960, 640, 1280), cloth=(1408, 640, 2048, 1280), rcu=(1408, 1280, 1728, 1600), flag=(1728, 1280, 2048, 1470),
            cuff2=(1728, 1470, 2048, 1600), hose=(1408, 1600, 2048, 2048))

# ---------------------------------------------------------------- the three big tubes: (s, half width, half depth, middle forward)
PROFILE = dict(
    arm=[(-0.098, .004, .004, 0), (-0.093, .038, .036, 0), (-0.075, .068, .064, 0), (-0.04, .092, .087, 0), (0, .102, .096, 0), (.06, .100, .095, 0), (.12, .094, .091, 0),
         (.18, .087, .086, 0), (.24, .089, .089, 0), (.30, .090, .090, 0), (.36, .087, .087, 0), (.44, .078, .078, 0), (.50, .069, .069, 0), (.56, .060, .060, 0)],
    leg=[(-0.115, .004, .004, 0), (-.108, .048, .048, 0), (-.085, .085, .085, 0), (-.04, .118, .118, 0), (0, .128, .132, .0), (.08, .131, .136, .004), (.16, .126, .132, .006), (.26, .115, .122, .006),
         (.36, .110, .117, .006), (.43, .109, .115, .004), (.50, .110, .113, -.002), (.58, .107, .111, -.008), (.66, .100, .105, -.010), (.72, .096, .101, -.008), (.745, .093, .098, -.004)],
    torso=[(-.095, .004, .004, 0), (-.088, .045, .040, 0), (-.065, .085, .070, 0), (-.02, .145, .104, 0), (.04, .190, .130, 0), (.10, .203, .146, .0), (.15, .198, .147, .0), (.20, .198, .149, .0),
           (.28, .205, .156, .004), (.36, .213, .165, .006), (.44, .220, .168, .006), (.50, .218, .162, .004), (.55, .196, .148, .002), (.585, .160, .136, .004), (.61, .136, .131, .010), (.635, .129, .129, .016)],
)
EXP = dict(arm=2.0, leg=2.1, torso=2.5)
GRID = dict(arm=(36, 50), leg=(40, 60), torso=(64, 46))      # what's drawn
SIM = dict(arm=(176, 232), leg=(192, 296), torso=(288, 216))  # what folds
# Where the cloth is held to the suit beneath (seams and bands), and how much too long and too wide it is between them.
HOLD = dict(arm=[-.098, 0.02, .172, .212, .38, .50, .56], leg=[-.115, .0, .375, .425, .60, .70, .745], torso=[-.095, .06, .165, .56, .635])
SLACK = dict(arm=[(-.1, .02, .03), (.1, .05, .03), (.17, .05, .02), (.3, .13, .035), (.4, .10, .03), (.56, .06, .03)],
             leg=[(-.12, .02, .03), (.1, .07, .035), (.36, .07, .03), (.5, .15, .035), (.62, .10, .03), (.8, .13, .04)],
             torso=[(-.1, .02, .02), (.1, .08, .02), (.2, .06, .02), (.4, .035, .02), (.64, .02, .01)])


class Tube:
    def __init__(self, name):
        self.name = name
        P = np.array(PROFILE[name], float)
        f = [PchipInterpolator(P[:, 0], P[:, k]) for k in (1, 2, 3)]
        s = np.linspace(P[0, 0], P[-1, 0], 4000)
        a, b, c = (g(s) for g in f)
        L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(s), np.diff((a + b) / 2)))])
        self.s0, self.s1, self.length = P[0, 0], P[-1, 0], L[-1]
        self._s = lambda v: np.interp(v * L[-1], L, s)
        self.vs = lambda q: np.interp(q, s, L / L[-1])
        self.abc = lambda q: [g(q) for g in f]
        self.e = EXP[name]

    def at(self, u, v, grow=1.0):
        """Points at u (round, 0 at the back, 0.25 to the right, 0.5 in front) and v (along)."""
        s = self._s(v)
        a, b, c = self.abc(s)
        t = 2 * np.pi * u
        # u = 0: back; growing to the wearer's right, then front.
        x, y = np.sin(t), -np.cos(t)
        k = (np.abs(x) ** self.e + np.abs(y) ** self.e) ** (-1 / self.e)
        return np.stack(np.broadcast_arrays(a * x * k * grow, b * y * k * grow + c, s), -1)

    def around(self):
        u, v = np.linspace(0, 1, 400), np.linspace(.1, .95, 30)
        return float(np.linalg.norm(np.diff(self.at(u[:, None], v[None, :]), axis=0), axis=-1).sum(0).max())


def normals(P):
    """Of a grid [along, round (closed, last column = first), 3]."""
    du = np.empty_like(P)
    Q = P[:, :-1]
    du[:, :-1] = np.roll(Q, -1, 1) - np.roll(Q, 1, 1)
    du[:, -1] = du[:, 0]
    dv = np.gradient(P, axis=0)
    n = np.cross(du, dv)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
    return n

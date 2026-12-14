"""Mesh primitives (numpy only, so Blender's Python can import it) and the chariot parts built from them.

Units metres. Each builder returns a Mesh: per material, vertices, triangles and per-vertex UVs.
Sizes and their sources are in spec.md.
"""
import numpy as np

from bodygeo import BODIES, d_curve, rail_height


class Mesh:
    def __init__(self):
        self.parts = {}

    def add(self, mat, V, F, UV):
        P = self.parts.setdefault(mat, [[], [], []])
        base = sum(len(v) for v in P[0])
        P[0].append(np.asarray(V, float))
        P[1].append(np.asarray(F, int) + base)
        P[2].append(np.asarray(UV, float))

    def merge(self, other, M=None):
        for mat, (Vs, Fs, UVs) in other.parts.items():
            V = np.concatenate(Vs)
            if M is not None:
                V = V @ M[:3, :3].T + M[:3, 3]
            self.add(mat, V, np.concatenate(Fs) - 0, np.concatenate(UVs))
        return self

    def arrays(self):
        out = {}
        for mat, (Vs, Fs, UVs) in self.parts.items():
            out[mat] = (np.concatenate(Vs), np.concatenate(Fs), np.concatenate(UVs))
        return out

    def tris(self):
        return sum(len(np.concatenate(F)) for _, F, _ in self.parts.values())


def xform(R, t):
    M = np.eye(4)
    M[:3, :3] = R
    M[:3, 3] = t
    return M


def grid(mesh, mat, P, UV, closed_u=False):
    """P: (nu, nv, 3) surface grid; UV: (nu, nv, 2)."""
    nu, nv = P.shape[:2]
    V = P.reshape(-1, 3)
    F = []
    for i in range(nu - 1):
        for j in range(nv - 1):
            a, b, c, d = i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1
            F += [(a, b, c), (a, c, d)]
    mesh.add(mat, V, F, UV.reshape(-1, 2))


def frames(path):
    """Parallel-transport frames along a polyline."""
    T = np.gradient(path, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    ref = np.array([0, 0, 1.0]) if abs(T[0][2]) < 0.9 else np.array([1.0, 0, 0])
    N = [np.cross(ref, T[0])]
    N[0] /= np.linalg.norm(N[0])
    for k in range(1, len(T)):
        n = N[-1] - np.dot(N[-1], T[k]) * T[k]
        N.append(n / np.linalg.norm(n))
    N = np.array(N)
    B = np.cross(T, N)
    return T, N, B


def tube(mesh, mat, path, r, sides=8, caps=True, rb=None, uscale=1.0):
    """Swept tube; r scalar or per-point; rb optional second radius (elliptic section) along B."""
    path = np.asarray(path, float)
    n = len(path)
    r = np.broadcast_to(np.asarray(r, float), (n,))
    rb = r if rb is None else np.broadcast_to(np.asarray(rb, float), (n,))
    T, N, B = frames(path)
    th = np.linspace(0, 2 * np.pi, sides + 1)
    P = path[:, None, :] + (np.cos(th)[None, :, None] * N[:, None, :] * r[:, None, None]
                            + np.sin(th)[None, :, None] * B[:, None, :] * rb[:, None, None])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    UV = np.stack(np.broadcast_arrays(L[:, None] * uscale / (2 * np.pi * max(r.mean(), 1e-3)) * 0.25, th[None, :] / (2 * np.pi)), -1)
    grid(mesh, mat, P, UV)
    if caps:
        for k, s in ((0, -1), (n - 1, 1)):
            ring = P[k, :-1]
            c = path[k]
            V = np.vstack([c, ring])
            F = [(0, 1 + (i + 1) % sides, 1 + i) if s < 0 else (0, 1 + i, 1 + (i + 1) % sides) for i in range(sides)]
            UVc = np.vstack([[0.5, 0.5], 0.5 + 0.5 * np.stack([np.cos(th[:-1]), np.sin(th[:-1])], 1)])
            mesh.add(mat, V, F, UVc)


def lathe(mesh, mat, prof, sides=16, axis_off=None):
    """prof: [(r, z)] along +z, revolved about z."""
    prof = np.asarray(prof, float)
    th = np.linspace(0, 2 * np.pi, sides + 1)
    P = np.stack([prof[:, 0, None] * np.cos(th)[None], prof[:, 0, None] * np.sin(th)[None],
                  np.broadcast_to(prof[:, 1, None], (len(prof), sides + 1))], -1)
    L = np.r_[0, np.cumsum(np.hypot(np.diff(prof[:, 0]), np.diff(prof[:, 1])))]
    UV = np.stack(np.broadcast_arrays(L[:, None] / max(L[-1], 1e-6), th[None] / (2 * np.pi)), -1)
    grid(mesh, mat, P, UV)


# ---------------------------------------------------------------------------------------------- wheel
def wheel(D, nave_mat='gilt', spin=0.0, gold_collars=True):
    """Six-spoked wheel, axis local z, centre at the origin. D outer diameter (card)."""
    m = Mesh()
    R = D / 2
    fd, fw = 0.054, 0.046            # felloe radial depth and axial width (card 143 section 5.4 x 4.6)
    t = np.linspace(0, 2 * np.pi, 73)
    ring = np.stack([(R - fd / 2) * np.cos(t), (R - fd / 2) * np.sin(t), 0 * t], 1)
    tube(m, 'chariots_wheel', ring, fd / 2, sides=8, caps=False, rb=fw / 2, uscale=0.5)
    rn = 0.062
    for k in range(6):
        a = spin + k * np.pi / 3
        d = np.array([np.cos(a), np.sin(a), 0])
        path = np.array([d * (rn - 0.01), d * (R - fd + 0.005)])
        path = np.vstack([path[0] + (path[1] - path[0]) * s for s in np.linspace(0, 1, 4)])
        tube(m, 'chariots_wheel', path, [0.021, 0.019, 0.017, 0.016], sides=8, caps=False)
    # nave: 38.5 long overall (card 143), swelling at the spokes, collars at the ends
    prof = [(0.0, -0.1925), (0.030, -0.1925), (0.044, -0.19), (0.046, -0.15), (0.052, -0.08), (0.066, -0.03),
            (0.068, 0.0), (0.066, 0.03), (0.052, 0.08), (0.046, 0.15), (0.044, 0.19), (0.030, 0.1925), (0.0, 0.1925)]
    lathe(m, nave_mat if nave_mat else 'chariots_wheel', prof, sides=14)
    # the axle hole, open at the ends as in Burton 037
    lathe(m, 'chariots_leather', [(0.028, 0.193), (0.028, 0.15)], sides=10)
    lathe(m, 'chariots_leather', [(0.028, -0.15), (0.028, -0.193)], sides=10)
    if gold_collars:
        for z0 in (-0.17, 0.155, -0.04, 0.02):
            lathe(m, 'gilt', [(0.0475 if abs(z0) > 0.1 else 0.069, z0), (0.0475 if abs(z0) > 0.1 else 0.069, z0 + 0.016)], sides=14)
    return m


# ---------------------------------------------------------------------------------------------- body
def body(name, axle_l=0.48, axle_r=0.48):
    """Chariot body in its local frame (bodygeo): floor, floor frame, siding or open frame, rail, axle."""
    b = BODIES[name]
    W, D, H, kind = b['W'], b['D'], b['H'], b['kind']
    m = Mesh()
    frame_mat = 'gilt' if kind in ('state', 'open') else 'chariots_wood'
    rail_mat = 'gilt' if kind in ('state', 'open') else 'chariots_wood'
    t = np.linspace(0, np.pi, 61)
    C = d_curve(W, D, t)
    # floor frame: the D and its straight rear bar
    tube(m, frame_mat, np.c_[C, np.zeros(len(t))], 0.022, sides=8)
    tube(m, frame_mat, np.array([[W / 2, 0, 0], [-W / 2, 0, 0]]), 0.024, sides=8)
    # floor: woven leather thongs (hide for 161), a little below the frame top
    fl = np.c_[C * 0.985, np.full(len(t), -0.004)]
    V = np.vstack([[0, D * 0.35, -0.004], fl])
    F = [(0, i + 1, i + 2) for i in range(len(t) - 1)] + [(0, len(t), 1)]
    UV = np.c_[V[:, 0] / W + 0.5, V[:, 1] / D]
    m.add('chariots_hide' if kind == 'frame' else 'chariots_leather', V, F, UV)
    h = rail_height(H, t)
    rail = np.c_[C * 1.01, h]
    tube(m, rail_mat, rail, 0.026, sides=10)
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    if kind == 'state':
        # siding: gilded gesso panels with relief and inlay (texture), a window in each side
        nv = 14
        v = np.linspace(0, 1, nv)
        P = np.stack([np.c_[C, np.zeros(len(t))] * (1 - s) + rail * s for s in v], 1)
        UVs = np.stack(np.broadcast_arrays(arc[:, None] / arc[-1] * 3.0, v[None, :]), -1)
        nu = len(t)
        Vf = P.reshape(-1, 3)
        F = []
        for i in range(nu - 1):
            for j in range(nv - 1):
                tc, zc = (t[i] + t[i + 1]) / 2, (v[j] + v[j + 1]) / 2 * h[i]
                inside = False
                for t0 in (0.62, np.pi - 0.62):          # window centres, measured from the rear corners
                    if ((tc - t0) / 0.30) ** 2 + ((zc - 0.50 * H) / (0.19 * H)) ** 2 < 1:
                        inside = True
                if inside:
                    continue
                a, bq, c, d = i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1
                F += [(a, bq, c), (a, c, d)]
        m.add('chariots_relief', Vf, F, UVs.reshape(-1, 2))
        # inside face slightly inset, dark worn gilding
        Pin = P.copy()
        Pin[..., :2] *= 0.985
        m.add('gilt_dark', Pin.reshape(-1, 3), [(f[0], f[2], f[1]) for f in F], UVs.reshape(-1, 2))
        for t0 in (0.62, np.pi - 0.62):                # rim round each window
            a = np.linspace(0, 2 * np.pi, 33)
            tt = t0 + 0.30 * np.cos(a)
            zz = 0.50 * H + 0.19 * H * np.sin(a)
            Cw = d_curve(W, D, tt) * 1.003
            tube(m, 'gilt', np.c_[Cw, zz], 0.012, sides=6, caps=False)
        if name == '120':                                # second (outer) rim, W 110 (card 120)
            rail2 = np.c_[d_curve(W + 0.05, D + 0.03, t[6:-6]), 0.62 * H * np.ones(len(t) - 12)]
            tube(m, 'gilt', rail2, 0.018, sides=8)
    else:
        # open sides: a second rail (121 "double-rimmed") and standards
        if kind == 'open':
            rail2 = np.c_[C * 1.005, h * 0.55]
            tube(m, 'gilt', rail2, 0.019, sides=8)
            # front panel of openwork, gilded (texture), over the front third
            sel = (t > np.pi / 2 - 0.55) & (t < np.pi / 2 + 0.55)
            v = np.linspace(0, 1, 6)
            P = np.stack([np.c_[C[sel], np.zeros(sel.sum())] * (1 - s) + rail[sel] * s for s in v], 1)
            UVs = np.stack(np.broadcast_arrays(arc[sel][:, None] / arc[-1] * 3.0, v[None, :]), -1)
            grid(m, 'chariots_relief', P, UVs)
        nstd = 9 if kind == 'open' else 7
        for tt in np.linspace(0.25, np.pi - 0.25, nstd):
            c = d_curve(W, D, tt)
            hh = rail_height(H, tt)
            tube(m, rail_mat, np.array([[c[0], c[1], 0], [c[0] * 1.005, c[1] * 1.005, hh]]), 0.014, sides=6)
            if kind == 'open':                           # the ornamented diagonal bracing
                c2 = d_curve(W, D, min(tt + 0.17, np.pi))
                tube(m, 'gilt', np.array([[c[0], c[1], 0.04], [c2[0], c2[1], hh * 0.5]]), 0.009, sides=5)
    # axle under the rear edge; sawn through (Carter), the stubs as left
    ax = np.array([[-W / 2 - axle_l, 0.0, -0.045], [W / 2 + axle_r, 0.0, -0.045]])
    tube(m, 'chariots_wood', ax, 0.036, sides=8)
    return m


def pole(L, bend_at=0.95, bend_deg=14.0, r0=0.042, r1=0.03):
    """Pole in the body frame: from just behind the axle forward under the floor, bending up at bend_at."""
    P = [np.array([0, -0.08, -0.07])]
    ang = 0.0
    step = L / 80
    for k in range(80):
        d = -0.08 + (k + 0.5) * step
        ang = np.radians(bend_deg) * np.clip((d - bend_at) / 0.4, 0, 1)
        P.append(P[-1] + step * np.array([0, np.cos(ang), np.sin(ang)]))
    P = np.array(P)
    m = Mesh()
    r = np.linspace(r0, r1, len(P))
    tube(m, 'chariots_wood', P, r, sides=8)
    # gilt collar near the front, where the yoke was lashed
    tube(m, 'gilt', P[-6:-3], r1 + 0.006, sides=8)
    return m, P[-1]


def yoke(L=0.95):
    """Yoke: a bow of bent wood, the middle raised, the ends turned up into knobs."""
    m = Mesh()
    s = np.linspace(-1, 1, 41)
    x = s * L / 2
    z = 0.10 * (1 - s ** 2) + 0.07 * np.clip(np.abs(s) - 0.82, 0, None) / 0.18
    P = np.c_[x, np.zeros_like(x), z]
    tube(m, 'chariots_wood', P, 0.026, sides=8)
    for e in (P[0], P[-1]):
        lathe_m = Mesh()
        lathe(lathe_m, 'gilt', [(0.0, 0), (0.03, 0.005), (0.032, 0.03), (0.02, 0.05), (0.0, 0.055)], sides=10)
        m.merge(lathe_m, xform(np.eye(3), e))
    return m

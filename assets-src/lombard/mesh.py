"""Triangles gathered per material and patch of ground, with per-vertex colour, for the Lombard Street build."""
import numpy as np, mapbox_earcut as earcut
from shapely.geometry import Polygon, box
from shapely.prepared import prep

PATCH = 100.0
BIG = dict(landfar=40000.0, citytree=1200.0, land=2400.0, city=1200.0, cityroof=1200.0, plain=2400.0, wire=400.0, roof=80.0)

def cross2(a, b): return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]

class Mesh:
    def __init__(self): self.parts = {}
    def add(self, mat, P, F, UV=None, C=None, N=None):
        """P (n,3) x,y,z; F (m,3) counter-clockwise seen from outside; flat normals unless N is given."""
        P = np.asarray(P, 'f8'); F = np.asarray(F, 'i8')
        if not len(F): return
        UV = np.zeros((len(P), 2)) if UV is None else np.asarray(UV, 'f8')
        C = np.ones((len(P), 3)) if C is None else np.broadcast_to(np.asarray(C, 'f8'), (len(P), 3))
        if N is None:
            Q = P[F]; n = np.cross(Q[:, 2] - Q[:, 0], Q[:, 1] - Q[:, 0]); l = np.linalg.norm(n, axis=1); k = l > 1e-9
            F, Q, n = F[k], Q[k], n[k] / l[k, None]
            P, UV, C, N = Q.reshape(-1, 3), UV[F].reshape(-1, 2), C[F].reshape(-1, 3), np.repeat(n, 3, 0); F = np.arange(len(P)).reshape(-1, 3)
        else:
            N = np.asarray(N, 'f8'); Q = P[F]; o = np.einsum('ij,ij->i', np.cross(Q[:, 2] - Q[:, 0], Q[:, 1] - Q[:, 0]), N[F].sum(1)); F = F.copy(); F[o < 0] = F[o < 0][:, ::-1]
        m = P[F].mean(1); key = np.floor(m[:, [0, 2]] / BIG.get(mat, PATCH)).astype(int)
        for k in np.unique(key, axis=0):
            f = F[(key == k).all(1)]; u, inv = np.unique(f, return_inverse=True)
            self.parts.setdefault((mat, *map(int, k)), []).append((P[u], N[u], UV[u], C[u], inv.reshape(-1, 3)))
    def quad(self, mat, a, b, c, d, uv=((0, 0), (1, 0), (1, 1), (0, 1)), col=(1, 1, 1)):
        self.add(mat, [a, b, c, d], [[0, 1, 2], [0, 2, 3]], uv, np.array(col))
    def box(self, mat, c, size, yaw=0, col=(1, 1, 1), bottom=False):
        w, h, d = np.array(size) / 2; cs, sn = np.cos(yaw), np.sin(yaw)
        v = np.array([[x, y, z] for y in (-h, h) for x, z in ((-w, -d), (w, -d), (w, d), (-w, d))])
        v = np.c_[v[:, 0] * cs + v[:, 2] * sn, v[:, 1], -v[:, 0] * sn + v[:, 2] * cs] + c
        for a, b, U, V in ((0, 1, w, h), (1, 2, d, h), (2, 3, w, h), (3, 0, d, h)):
            self.quad(mat, v[a], v[b], v[b + 4], v[a + 4], ((0, 0), (2 * U, 0), (2 * U, 2 * V), (0, 2 * V)), col)
        self.quad(mat, v[4], v[5], v[6], v[7], ((0, 0), (2 * w, 0), (2 * w, 2 * d), (0, 2 * d)), col)
        if bottom: self.quad(mat, v[3], v[2], v[1], v[0], ((0, 0), (2 * w, 0), (2 * w, 2 * d), (0, 2 * d)), col)
    def tube(self, mat, path, r, seg=6, col=(1, 1, 1)):
        p = np.asarray(path, 'f8'); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
        up = np.where(np.abs(t[:, 1:2]) > .95, [[1., 0, 0]], [[0, 1., 0]]); s = np.cross(t, up); s /= np.linalg.norm(s, axis=1)[:, None]; u = np.cross(s, t)
        a = np.arange(seg) / seg * 2 * np.pi; N = s[:, None] * np.cos(a)[None, :, None] + u[:, None] * np.sin(a)[None, :, None]
        P = (p[:, None] + N * r).reshape(-1, 3); i, j = np.meshgrid(np.arange(len(p) - 1), np.arange(seg), indexing='ij'); i, j = i.ravel(), j.ravel(); q = (j + 1) % seg
        A, B, C_, D = i * seg + j, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + j; F = np.r_[np.c_[A, B, C_], np.c_[A, C_, D]]
        Q = P[F]; o = np.einsum('ij,ij->i', np.cross(Q[:, 2] - Q[:, 0], Q[:, 1] - Q[:, 0]), N.reshape(-1, 3)[F[:, 0]])
        F[o < 0] = F[o < 0][:, ::-1]; self.add(mat, P, F, None, np.array(col), N.reshape(-1, 3))
    def floor(self, mat, poly, h, cell=1.0, uv=None, col=(1, 1, 1), normal=None):
        """A polygon in plan laid on the ground: cut into cells so it follows the slope, heights from h(x, z)."""
        x0, z0, x1, z1 = poly.bounds; pr = prep(poly); P, F, n = [], [], 0
        for i in np.arange(np.floor(x0 / cell), np.ceil(x1 / cell)):
            for j in np.arange(np.floor(z0 / cell), np.ceil(z1 / cell)):
                b = box(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell)
                if not pr.intersects(b): continue
                g = b if pr.contains(b) else b.intersection(poly)
                for q in getattr(g, 'geoms', [g]):
                    if q.geom_type != 'Polygon' or q.area < 1e-5: continue
                    rings = [np.array(q.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in q.interiors]
                    v = np.concatenate(rings); t = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype('u4')).reshape(-1, 3).astype('i8')
                    P.append(v); F.append(t + n); n += len(v)
        if not n: return
        P = np.concatenate(P); F = np.concatenate(F); Q = P[F]
        a = cross2(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); F[a < 0] = F[a < 0][:, ::-1]
        y = h(P[:, 0], P[:, 1]); e = .25; N = np.c_[h(P[:, 0] - e, P[:, 1]) - h(P[:, 0] + e, P[:, 1]), np.full(n, 2 * e), h(P[:, 0], P[:, 1] - e) - h(P[:, 0], P[:, 1] + e)]
        N /= np.linalg.norm(N, axis=1)[:, None]; C = col(P[:, 0], P[:, 1]) if callable(col) else np.array(col)
        self.add(mat, np.c_[P[:, 0], y, P[:, 1]], F, P if uv is None else uv(P), C, N)
    def merged(self):
        out = {}
        for k, L in self.parts.items():
            o = np.cumsum([0] + [len(a[0]) for a in L]); out[k] = tuple(np.concatenate([a[i] for a in L]) for i in range(4)) + (np.concatenate([a[4] + n for a, n in zip(L, o)]),)
        return out

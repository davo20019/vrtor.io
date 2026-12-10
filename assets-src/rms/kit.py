"""Geometry kit for the Titanic models. Runs inside Blender's Python (numpy and bpy).

Coordinates are the app's (Babylon, left-handed): X to starboard, Y up, Z to the bow, metres.
Faces wind so that cross(b-a, c-a) in raw numbers points out; to_blender() turns that into Blender's frame.
Vertices that faces share are shaded smooth; split vertices give a hard edge. UVs are in metres.
"""
import math
import numpy as np

A = lambda *p: np.array(p, float)
UP = A(0, 1, 0)


def unit(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.where(n < 1e-9, 1, n)


class Kit:
    """Collects triangles by (group, material). `group` splits a model into meshes that can be culled apart."""

    def __init__(self):
        self.parts = {}
        self.group = 'all'
        self.auto = 0        # long plain faces are cut into pieces about this long (baked light needs the points)

    def add(self, mat, V, F, UV=None, flip=False):
        V = np.asarray(V, float).reshape(-1, 3)
        F = np.asarray(F, int)
        if F.ndim == 2 and F.shape[1] == 4:
            F = np.vstack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
        a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
        F = F[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]
        if flip:
            F = F[:, ::-1]
        UV = np.zeros((len(V), 2)) if UV is None else np.asarray(UV, float).reshape(-1, 2)
        self.parts.setdefault((self.group, mat), []).append((V, F, UV))

    def tris(self):
        return sum(len(F) for p in self.parts.values() for _, F, _ in p)

    # ---- flat things

    def rect(self, mat, o, u, v, du=0, uv0=(0, 0), swap=False):
        """A rectangle from corner o along u then v; faces cross(u, v). `du`: tessellate to about this size."""
        o, u, v = A(*o), A(*u), A(*v)
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        du = du or (self.auto if max(lu, lv) > 1.2 * self.auto else 0)
        nu = max(1, round(lu / du)) if du else 1
        nv = max(1, round(lv / du)) if du else 1
        s, t = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
        V = o + s[..., None] * u + t[..., None] * v
        U = np.stack([uv0[0] + s * lu, uv0[1] + t * lv], -1)
        if swap:
            U = U[..., ::-1]
        self.add(mat, V, gridfaces(nu + 1, nv + 1), U)

    def quad(self, mat, o, u, v, nu, nv, uv=((0, 0), (1, 1))):
        """A picture stretched over a rectangle: u and v of the texture run along the two edges."""
        o, u, v = A(*o), A(*u), A(*v)
        s, t = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
        (a0, b0), (a1, b1) = uv
        self.add(mat, o + s[..., None] * u + t[..., None] * v, gridfaces(nu + 1, nv + 1), np.stack([a0 + s * (a1 - a0), b0 + t * (b1 - b0)], -1))

    def box(self, mat, p0, p1, du=0, skip='', grain='y'):
        """An axis-aligned box. skip: faces left out, of 'x-','x+','y-','y+','z-','z+'. Wood grain (V) runs along `grain`."""
        x0, y0, z0 = np.minimum(p0, p1)
        x1, y1, z1 = np.maximum(p0, p1)
        X, Y, Z = A(x1 - x0, 0, 0), A(0, y1 - y0, 0), A(0, 0, z1 - z0)
        faces = {'x+': ((x1, y0, z0), Y, Z, 'yz'), 'x-': ((x0, y0, z0), Z, Y, 'zy'),
                 'y+': ((x0, y1, z0), Z, X, 'zx'), 'y-': ((x0, y0, z0), X, Z, 'xz'),
                 'z+': ((x0, y0, z1), X, Y, 'xy'), 'z-': ((x0, y0, z0), Y, X, 'yx')}
        for k, (o, u, v, ax) in faces.items():
            if k in skip.split():
                continue
            # swap so V follows the grain where it can
            swap = ax[0] == grain
            off = (o[0] + o[2] * .37, o[1] + o[2] * .61)
            self.rect(mat, o, u, v, du, off, swap)

    def obox(self, mat, c, half, ax, grain=1):
        """A box about c with half sizes along the three unit axes in ax."""
        c = A(*c)
        e = [unit(ax[i]) * half[i] for i in range(3)]
        rh = np.dot(np.cross(e[0], e[1]), e[2]) > 0
        for i in range(3):
            j, k = (i + 1) % 3, (i + 2) % 3
            for s in (1, -1):
                u, v = (e[j], e[k]) if (s > 0) == rh else (e[k], e[j])
                g = j if (s > 0) == rh else k
                self.rect(mat, c + s * e[i] - u - v, 2 * u, 2 * v, swap=g == grain)

    def poly(self, mat, pts, up=True, uvf=None):
        """A flat convex polygon (fan)."""
        P = np.asarray(pts, float)
        c = P.mean(0)
        V = np.vstack([c, P])
        n = len(P)
        F = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
        U = V[:, [0, 2]] if uvf is None else uvf(V)
        up = np.asarray(up if not isinstance(up, bool) else ((0, 1, 0) if up else (0, -1, 0)), float)
        turn = np.cross(P, np.roll(P, -1, 0)).sum(0) @ up
        self.add(mat, V, F, U, flip=turn < 0)

    # ---- round things

    def lathe(self, mat, prof, c=(0, 0, 0), n=16, sharp=35, axis='y', arc=(0, 2 * math.pi), ucount=None, squash=(1, 1)):
        """Turns a profile [(r, y), ...] (bottom to top, outside) about an upright axis."""
        P = np.asarray(prof, float)
        th = np.linspace(arc[0], arc[1], n + 1)
        segs = split_profile(P, sharp)
        for S in segs:
            k = len(S)
            V = np.zeros((k, n + 1, 3))
            V[..., 0] = S[:, 0, None] * np.cos(th) * squash[0]
            V[..., 1] = S[:, 1, None]
            V[..., 2] = S[:, 0, None] * np.sin(th) * squash[1]
            if axis == 'x':
                V = V[..., [1, 0, 2]] * A(1, -1, 1)
            elif axis == 'z':
                V = V[..., [0, 2, 1]] * A(1, 1, 1)
                V[..., 0] *= -1
            V = V + A(*c)
            rmax = max(P[:, 0].max(), 1e-3)
            L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S, axis=0), axis=1))])
            U = np.stack(np.broadcast_arrays(th[None, :] * rmax if ucount is None else th[None, :] / (2 * math.pi) * ucount, L[:, None]), -1)
            self.add(mat, V, gridfaces(k, n + 1), U)

    def tube(self, mat, path, r, n=6, closed=False, cap=False):
        """A tube along a path; r is a number or one per point."""
        P = np.asarray(path, float)
        k = len(P)
        r = np.broadcast_to(np.asarray(r, float), (k,))
        if closed:
            T = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0))
        else:
            T = unit(np.gradient(P, axis=0))
        # parallel transport
        N = np.zeros_like(P)
        ref = UP if abs(T[0][1]) < 0.9 else A(1, 0, 0)
        N[0] = unit(ref - T[0] * np.dot(ref, T[0]))
        for i in range(1, k):
            v = N[i - 1] - T[i] * np.dot(N[i - 1], T[i])
            N[i] = unit(v)
        B = np.cross(T, N)
        th = np.linspace(0, 2 * math.pi, n + 1)
        V = P[:, None] + r[:, None, None] * (np.cos(th)[None, :, None] * N[:, None] + np.sin(th)[None, :, None] * B[:, None])
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        U = np.stack(np.broadcast_arrays(th[None] / 6.28 * .1, L[:, None]), -1)
        if closed:
            V = np.concatenate([V, V[:1]])
            U = np.concatenate([U, U[:1] + A(0, L[-1])])
        # weld the seam so it shades smooth
        m = len(V)
        F = []
        idx = lambda i, j: i * n + j % n
        for i in range(m - 1):
            for j in range(n):
                F.append([idx(i, j), idx(i, j + 1), idx(i + 1, j + 1), idx(i + 1, j)])
        self.add(mat, V[:, :n], F, U[:, :n])
        if cap and not closed:
            for i, up in ((0, False), (m - 1, True)):
                c = P[i]
                W = np.vstack([c, V[i, :n]])
                self.add(mat, W, [[0, 1 + j, 1 + (j + 1) % n] for j in range(n)], None, flip=not up)

    def rod(self, mat, a, b, r, n=6, r2=None):
        self.tube(mat, [a, b], [r, r if r2 is None else r2], n)

    def sweep(self, mat, path, prof, up=UP, sharp=25, closed=False, closedprof=True, caps=False, vscale=1.0, side=None, swap=False):
        """Runs a section [(across, up), ...] along a path, kept upright. Across is to the right of the way you go
        (cross(up, t) in raw numbers). A closed section faces out; an open one faces cross(t, along the section)."""
        P = np.asarray(path, float)
        k = len(P)
        if closed:
            T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
        else:
            T = np.gradient(P, axis=0)
        H = T - np.outer(T @ up, up)
        S = unit(np.cross(up, unit(H))) if side is None else np.broadcast_to(side, P.shape)
        # mitre
        d = unit(np.diff(P - np.outer(P @ up, up), axis=0))
        if not closed and k > 2:
            m = np.ones(k)
            m[1:-1] = 1 / np.sqrt(np.clip((1 + np.sum(d[1:] * d[:-1], 1)) / 2, .25, 1))
            S = S * m[:, None]
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        if closed:
            P = np.vstack([P, P[:1]]); S = np.vstack([S, S[:1]]); L = np.append(L, L[-1] + np.linalg.norm(P[-1] - P[-2]))
            k += 1
        Q = np.asarray(prof, float)
        if closedprof:
            # a closed section always faces out, whichever way it was written
            if np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1]) > 0:
                Q = Q[::-1]
            Q = np.vstack([Q, Q[:1]])
        acc = 0
        for sg in split_profile(Q, sharp):
            l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(sg, axis=0), axis=1))])
            V = P[:, None] + sg[None, :, 0, None] * S[:, None] + sg[None, :, 1, None] * up
            U = np.stack(np.broadcast_arrays(acc + l[None], L[:, None]), -1) * vscale
            if swap:
                U = U[..., ::-1]
            self.add(mat, V, gridfaces(k, len(sg)), U, flip=False)
            acc += l[-1]
        if caps and not closed:
            q = Q[:-1] if closedprof else Q
            for i, up_ in ((0, True), (k - 1, False)):
                W = P[i] + q[:, 0, None] * S[i] + q[:, 1, None] * up
                c = W.mean(0)
                self.add(mat, np.vstack([c, W]), [[0, 1 + j, 1 + (j + 1) % len(q)] for j in range(len(q))], np.vstack([[0, 0], q]), flip=not up_)

    def sheet(self, mat, P, UV=None, flip=False):
        """A smooth surface through a grid of points (m, n, 3)."""
        P = np.asarray(P, float)
        m, n = P.shape[:2]
        if UV is None:
            lu = np.concatenate([np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)])
            lv = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
            UV = np.stack([lu, lv], -1)
        self.add(mat, P, gridfaces(m, n), UV, flip)

    def blob(self, mat, c, r, n=8, m=6, uv=None):
        """An ellipsoid with half sizes r."""
        c, r = A(*c), np.broadcast_to(np.asarray(r, float), (3,))
        ph = np.linspace(-math.pi / 2, math.pi / 2, m + 1)
        th = np.linspace(0, 2 * math.pi, n + 1)
        V = np.zeros((m + 1, n + 1, 3))
        V[..., 0] = np.cos(ph)[:, None] * np.cos(th)
        V[..., 1] = np.sin(ph)[:, None]
        V[..., 2] = np.cos(ph)[:, None] * np.sin(th)
        self.add(mat, V * r + c, gridfaces(m + 1, n + 1), np.stack(np.broadcast_arrays(th[None] / 6.28, (ph[:, None] / 3.14 + .5)), -1) if uv is None else uv)

    def merge(self, other, f=None, flip=False):
        """Adds another kit's parts here, each point moved by f."""
        for (g, m), ps in other.parts.items():
            for V, F, U in ps:
                self.add(m, V if f is None else f(V), F, U, flip)


def gridfaces(m, n):
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij')
    a = (i * n + j).ravel()
    return np.stack([a, a + n, a + n + 1, a + 1], 1)


def split_profile(P, sharp):
    """Cuts a polyline where it turns by more than `sharp` degrees."""
    P = np.asarray(P, float)
    out, cur = [], [P[0]]
    for i in range(1, len(P)):
        cur.append(P[i])
        if i + 1 < len(P):
            a, b = P[i] - P[i - 1], P[i + 1] - P[i]
            na, nb = np.linalg.norm(a), np.linalg.norm(b)
            if na < 1e-9 or nb < 1e-9:
                continue
            if math.degrees(math.acos(np.clip(a @ b / na / nb, -1, 1))) > sharp:
                out.append(np.array(cur))
                cur = [P[i]]
    out.append(np.array(cur))
    return [o for o in out if len(o) > 1]


def arc(cx, cy, r, a0, a1, n):
    """Points on an arc (degrees), as (x, y)."""
    t = np.radians(np.linspace(a0, a1, n + 1))
    ry = r if np.isscalar(r) else r[1]
    rx = r if np.isscalar(r) else r[0]
    return [(cx + rx * math.cos(x), cy + ry * math.sin(x)) for x in t]


def spiral(cx, cy, r0, r1, a0, a1, n):
    t = np.linspace(0, 1, n + 1)
    a = np.radians(a0 + (a1 - a0) * t)
    r = r0 + (r1 - r0) * t
    return [(cx + x * math.cos(y), cy + x * math.sin(y)) for x, y in zip(r, a)]


def resample(P, step):
    P = np.asarray(P, float)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    n = max(1, round(L[-1] / step))
    s = np.linspace(0, L[-1], n + 1)
    return np.stack([np.interp(s, L, P[:, i]) for i in range(P.shape[1])], 1)


# ---------------------------------------------------------------- Blender

def to_blender(kit, mats):
    """Makes one object per (group, material). mats: name -> dict(color, emit). Returns the objects."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = {}
    objs = []
    for (g, m), ps in kit.parts.items():
        o = 0
        Vs, Fs, Us = [], [], []
        for V, F, U in ps:
            Vs.append(V); Fs.append(F + o); Us.append(U); o += len(V)
        V, F, U = np.vstack(Vs), np.vstack(Fs), np.vstack(Us)
        used = np.unique(F)
        remap = np.full(len(V), -1); remap[used] = np.arange(len(used))
        V, U, F = V[used], U[used], remap[F]
        B = np.stack([-V[:, 0], -V[:, 2], V[:, 1]], 1)
        F = F[:, ::-1]
        me = bpy.data.meshes.new(f'{g}.{m}')
        me.vertices.add(len(B)); me.vertices.foreach_set('co', B.ravel())
        me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F)) * 3)
        me.update(calc_edges=True)
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        uv = me.uv_layers.new(name='UVMap')
        uv.data.foreach_set('uv', U[F.ravel()].ravel())
        if m not in made:
            mt = bpy.data.materials.new(m)
            mt.use_nodes = True
            mt.use_backface_culling = False
            b = mt.node_tree.nodes['Principled BSDF']
            d = mats.get(m, {})
            b.inputs['Base Color'].default_value = (*d.get('color', (.5, .5, .5)), 1)
            b.inputs['Roughness'].default_value = 1
            b.inputs['Specular IOR Level'].default_value = 0
            if d.get('emit'):
                b.inputs['Emission Color'].default_value = (*d['emit'][:3], 1)
                b.inputs['Emission Strength'].default_value = d['emit'][3]
            made[m] = mt
        me.materials.append(made[m])
        ob = bpy.data.objects.new(f'{g}.{m}', me)
        bpy.context.scene.collection.objects.link(ob)
        objs.append(ob)
    return objs


def cycles(samples):
    import bpy
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.device = 'CPU'      # Metal's shader cache crashes headless Blender here
    return sc


def bake_vertices(objs, kind='DIFFUSE', samples=128, name='Col'):
    """Bakes light onto the vertices; returns {object name: (n, 3)}."""
    import bpy
    sc = cycles(samples)
    out = {}
    for ob in objs:
        me = ob.data
        a = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = a
    bpy.ops.object.select_all(action='DESELECT')
    sc.render.bake.target = 'VERTEX_COLORS'
    sc.render.bake.use_pass_direct = True
    sc.render.bake.use_pass_indirect = True
    sc.render.bake.use_pass_color = False
    for ob in objs:
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type=kind)
        n = len(ob.data.vertices)
        buf = np.zeros(n * 4)
        ob.data.color_attributes[name].data.foreach_get('color', buf)
        out[ob.name] = buf.reshape(-1, 4)[:, :3].copy()
    return out


def set_colors(ob, rgba, name='Col'):
    me = ob.data
    a = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    c = np.ones((len(me.vertices), 4))
    c[:, :rgba.shape[1]] = rgba
    a.data.foreach_set('color', np.clip(c, 0, 1).ravel())
    me.color_attributes.active_color = a
    me.color_attributes.render_color_index = list(me.color_attributes).index(a)


def covered(objs, reach=.03):
    """Which vertices have something lying right on top of them: {name: mask}."""
    from mathutils.bvhtree import BVHTree
    Vs, Fs, o = [], [], 0
    for ob in objs:
        me = ob.data
        v = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', v); Vs.append(v.reshape(-1, 3))
        Fs += [tuple(i + o for i in p.vertices) for p in me.polygons]
        o += len(me.vertices)
    V = np.vstack(Vs)
    tree = BVHTree.FromPolygons(V.tolist(), Fs)
    out = {}
    for ob in objs:
        out[ob.name] = np.array([tree.ray_cast(v.co + v.normal * .0012, v.normal, reach)[0] is not None for v in ob.data.vertices])
    return out


def fill_buried(ob, col, low, also=None):
    """Points buried in something else bake black and would darken the faces round them: they take their
    neighbours' light instead."""
    me = ob.data
    n = len(me.vertices)
    col = col.copy()
    bad = col.mean(1) < low
    if also is not None:
        bad |= also
    if not bad.any() or bad.all():
        return col
    from mathutils.kdtree import KDTree
    co = np.zeros(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    good = np.flatnonzero(~bad)
    tree = KDTree(len(good))
    for i in good:
        tree.insert(co[i], int(i))
    tree.balance()
    out = col.copy()
    for i in np.flatnonzero(bad):
        near = tree.find_n(co[i], 5)
        if near and near[0][2] < 1.2:
            w = np.array([1 / (.02 + d) for _, _, d in near])
            out[i] = (col[[j for _, j, _ in near]] * w[:, None]).sum(0) / w.sum() * .85
    return out


def smooth_colors(ob, col, rounds=1):
    """Averages vertex colours with their neighbours along edges (takes the bake's noise down); split vertices at
    one place are joined first so hard edges don't show seams where the surface goes on."""
    me = ob.data
    n = len(me.vertices)
    e = np.zeros(len(me.edges) * 2, int); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    for _ in range(rounds):
        s = col.copy(); w = np.ones(n)
        np.add.at(s, e[:, 0], col[e[:, 1]]); np.add.at(s, e[:, 1], col[e[:, 0]])
        np.add.at(w, e[:, 0], 1); np.add.at(w, e[:, 1], 1)
        col = s / w[:, None]
    return col


def export(path, colors=True, qpos=16):
    import bpy
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_animations=False,
        export_materials='EXPORT', export_image_format='NONE', export_normals=True, export_tangents=False, export_texcoords=True,
        export_vertex_color='ACTIVE' if colors else 'NONE', export_all_vertex_colors=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=qpos, export_draco_normal_quantization=10, export_draco_texcoord_quantization=14, export_draco_color_quantization=10)
    import os
    print('wrote', path, os.path.getsize(path) // 1024, 'KB')

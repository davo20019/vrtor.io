"""Cloaks, blouses and skirts for /teno's people, hung on the standing body by Blender's cloth solver, and the light
that reaches each part of a dressed person (used by prepare_people.py).

A garment is cut as rings round the body from the neck (or waist) down, wider than the body so that it falls in folds,
settles on the body as it stands, and is then taken back to the rest pose through the skinning weights it will be worn
with, so that standing people wear exactly what the solver made."""
import math
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

METRES = 4.0        # a cloth's uvs are metres over this: along the cloth, and up from its hem


def pose_points(pos, wts, names, M):
    """Linear blend skinning: rest positions (n, 3) with weights (dicts) through M (bones, 4, 4)."""
    S = blend(wts, names, M)
    p = np.concatenate([np.asarray(pos, np.float64).reshape(-1, 3), np.ones((len(wts), 1))], 1)
    return np.einsum('nij,nj->ni', S, p)[:, :3]


def unpose_points(pos, wts, names, M):
    S = blend(wts, names, M)
    p = np.concatenate([pos, np.ones((len(wts), 1))], 1)
    return np.linalg.solve(S, p[..., None])[..., 0][:, :3]


def blend(wts, names, M):
    ix = {n: i for i, n in enumerate(names)}
    W = np.zeros((len(wts), len(names)))
    for i, w in enumerate(wts):
        for b, x in w.items():
            if b in ix: W[i, ix[b]] = x
    s = W.sum(1); none = s < 1e-6; W[none, 0] = 1; W /= W.sum(1, keepdims=True)
    return np.einsum('nb,bij->nij', W, M)


def mesh_object(name, V, F):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def rings(top, shoulder, hem, down, columns, step=0.022, slits=(), slit_from=0.3, corner=0.0, start=math.pi, wave=0.0):
    """Verts, quads, uvs (metres) and rows of a garment. top/shoulder/hem: ellipses (cx, cy, rx, ry, z); `down` the
    cloth's length from the shoulder ring to the hem. slits: angles where it is open from `slit_from` m below the
    shoulder ring; `corner` how much longer it is beside the first of them."""
    a = math.hypot(shoulder[2] - top[2], shoulder[4] - top[4]) if top else 0
    n0 = max(1, round(a / step)) if top else 0
    n1 = max(2, round(down / step))
    V, U, F = [], [], []
    per = 2 * math.pi * (hem[2] + hem[3]) / 2
    def at(i, k):
        an = start + 2 * math.pi * k / columns
        if i < n0: t = i / n0; e = [p + (q - p) * t for p, q in zip(top, shoulder)]
        else:
            t = (i - n0) / n1; e = [p + (q - p) * t for p, q in zip(shoulder, hem)]
            near = max(0.0, 1 - min(k, columns - k) / (columns * 0.13))
            e[4] -= corner * near * t
            r = 1 + wave * t * math.sin(an * 11 + 2 * math.sin(an * 3))
            e[2] *= r; e[3] *= r
        return (e[0] + math.cos(an) * e[2], e[1] + math.sin(an) * e[3], e[4])
    rows = n0 + n1 + 1
    # Each column of quads between two slits is a panel of its own below the slit's top.
    cut = [round(((s - start) % (2 * math.pi)) / (2 * math.pi) * columns) % columns for s in slits]
    first = n0 + max(1, round(slit_from / step))
    ids = {}
    def vid(i, k, side):
        kk = k % columns
        key = (i, kk, side if (i > first and kk in cut) else 0)
        if key not in ids:
            ids[key] = len(V); p = at(i, k)
            if i > first and kk in cut:       # a little apart to start with
                an = start + 2 * math.pi * (kk + (0.5 if side else -0.5)) / columns; q = at(i, kk + (0.5 if side else -0.5)); p = q
            V.append(p)
        return ids[key]
    for i in range(rows - 1):
        for k in range(columns):
            q = [(i, k, 1), (i + 1, k, 1), (i + 1, k + 1, 0), (i, k + 1, 0)]
            F.append([vid(*c) for c in q])
            U.append([((c[1] / columns) * per, (rows - 1 - c[0]) * step) for c in q])
    return np.array(V), F, U, rows, n0


def settle(V, F, body_V, body_F, pins, frames=70, thick=0.008, mass=0.35, bend=0.6):
    """The cloth V, F hung over the body; pins: vertex indices held."""
    sc = bpy.context.scene
    body = mesh_object('sim-body', body_V, body_F)
    body.modifiers.new('col', 'COLLISION')
    body.collision.thickness_outer = thick; body.collision.thickness_inner = 0.03
    body.collision.cloth_friction = 12; body.collision.damping = 0.5; body.collision.use_culling = False
    ob = mesh_object('sim-cloth', V, F)
    g = ob.vertex_groups.new(name='pin'); g.add([int(i) for i in pins], 1.0, 'REPLACE')
    m = ob.modifiers.new('cloth', 'CLOTH'); s = m.settings
    s.quality = 10; s.mass = mass; s.tension_stiffness = s.compression_stiffness = 25; s.shear_stiffness = 12
    s.bending_stiffness = bend; s.tension_damping = s.compression_damping = 8; s.shear_damping = 8; s.bending_damping = 0.6; s.air_damping = 3
    if len(pins): s.vertex_group_mass = 'pin'; s.pin_stiffness = 1
    c = m.collision_settings; c.use_collision = True; c.collision_quality = 4; c.distance_min = 0.006
    c.use_self_collision = True; c.self_distance_min = 0.006
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    sc.frame_start, sc.frame_end = 1, frames
    for f in range(1, frames + 1): sc.frame_set(f)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    out = np.array([v.co[:] for v in e.data.vertices])
    bpy.data.objects.remove(ob); bpy.data.objects.remove(body)
    if not np.isfinite(out).all() or np.abs(out - V).max() > 1.2: print('[cloth] blew up?', np.abs(out - V).max())
    return out


def smooth(V, F, n=2, hold=()):
    """Takes the solver's crumple out without shrinking it (a step in, a step back out)."""
    nb = [set() for _ in V]
    for f in F:
        for i, a in enumerate(f): nb[a].add(f[i - 1]); nb[f[i - 1]].add(a)
    nb = [list(s) for s in nb]
    for _ in range(n):
        for lam in (0.5, -0.52):
            V = V + lam * (np.array([V[s].mean(0) for s in nb]) - V)
    return V


def worn_weights(V, F, body_V, body_W, k=8, passes=14, keep=None):
    """Bone weights of a settled cloth: the nearest skin's, then smoothed over the cloth so that it moves as one."""
    kd = KDTree(len(body_V))
    for i, p in enumerate(body_V): kd.insert(p, i)
    kd.balance()
    names = sorted({b for w in body_W for b in w}); ix = {b: i for i, b in enumerate(names)}
    W = np.zeros((len(V), len(names)))
    for i, p in enumerate(V):
        for _, j, d in kd.find_n(p, k):
            f = 1 / (d + 0.015) ** 2
            for b, x in body_W[j].items(): W[i, ix[b]] += f * x
    if keep: W = W * np.array([keep(b) for b in names])
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    nb = [set() for _ in V]
    for f in F:
        for i, a in enumerate(f): nb[a].add(f[i - 1]); nb[f[i - 1]].add(a)
    nb = [list(s) for s in nb]
    for _ in range(passes): W = 0.4 * W + 0.6 * np.array([W[s].mean(0) for s in nb])
    out = []
    for w in W:
        top = np.argsort(-w)[:4]; t = w[top].sum()
        out.append({names[j]: float(w[j] / t) for j in top if w[j] / t > 0.01})
    return out


def openness(V, N, tris, V_all=None, rays=40, reach=0.45, seed=4):
    """How much of the sky's light reaches each point of the standing, dressed person: 0 deep in a fold, 1 open."""
    tree = BVHTree.FromPolygons([tuple(v) for v in (V if V_all is None else V_all)], [tuple(t) for t in tris])
    rng = np.random.default_rng(seed)
    d = rng.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
    out = np.ones(len(V))
    for i, (p, n) in enumerate(zip(V, N)):
        q = d + n * 1.02; q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-6)
        o = Vector(p) + Vector(n) * 0.004; a = 0.0
        for r in q:
            h = tree.ray_cast(o, Vector(r), reach)
            if h[0] is None: a += 1
            else: a += min(1.0, h[3] / reach) ** 1.5 * 0.7
        out[i] = a / rays
    return out


def vertex_normals(V, tris):
    V = np.asarray(V); T = np.asarray(tris); N = np.zeros_like(V)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3): np.add.at(N, T[:, k], f)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

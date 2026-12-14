"""Cutting and sewing the clothes, settled by Blender's cloth solver on the posed body.

Tunic (chiton, haluk): two woven rectangles, front and back, sewn along the shoulders either side of a neck slit and
down the sides below an arm opening; no set-in sleeves, the width falls over the upper arm. Girded at the waist with
a cord, the cloth pulled up a little through the belt (blousing). Cut sizes are real centimetres scaled to the figure.
"""
import math
import bpy
import bmesh
import numpy as np
from mathutils import Vector

import pose as P_

GRID = 0.022   # cloth mesh spacing (m, at Rocketbox scale)


def grid(name, w, h, origin, axis_u, axis_v, step=GRID):
    """A rectangular cloth panel; returns object, (nu, nv) and the vertex index grid."""
    nu, nv = max(2, round(w / step) + 1), max(2, round(h / step) + 1)
    o, U, V = Vector(origin), Vector(axis_u), Vector(axis_v)
    verts = [o + U * (w * i / (nu - 1)) + V * (h * j / (nv - 1)) for j in range(nv) for i in range(nu)]
    faces = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            uv.data[li].uv = ((vi % nu) / (nu - 1), (vi // nu) / (nv - 1))
    return ob, nu, nv


def cloth_settings(c, mass=0.3, tension=15, bending=0.5, shrink=0.0):
    s = c.settings
    s.quality = 8
    s.mass = mass
    s.tension_stiffness = s.compression_stiffness = tension
    s.shear_stiffness = 5
    s.bending_stiffness = bending
    s.tension_damping = s.compression_damping = 5
    s.shear_damping = 5
    s.bending_damping = 0.5
    s.air_damping = 1.0
    s.shrink_min = shrink
    cs = c.collision_settings
    cs.use_collision = True
    cs.collision_quality = 4
    cs.distance_min = 0.005
    cs.use_self_collision = False
    cs.self_distance_min = 0.004
    return s


def collider(body):
    m = body.modifiers.get('Collision') or body.modifiers.new('Collision', 'COLLISION')
    body.collision.thickness_outer = 0.006
    body.collision.thickness_inner = 0.02
    body.collision.cloth_friction = 8
    body.collision.damping = 0.6
    return m


def run(frames, start=1):
    import os
    import time
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = start, frames
    t0 = time.time()
    for f in range(start, frames + 1):
        sc.frame_set(f)
        if os.environ.get('PEOPLE_DEBUG'):
            print('FRAME', f, round(time.time() - t0, 1), flush=True)


def freeze(ob, name=None):
    """Applies modifiers of a simulated object at the current frame into a plain mesh object."""
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(e)
    new = bpy.data.objects.new(name or ob.name + '_set', me)
    new.matrix_world = ob.matrix_world
    for g in ob.vertex_groups:
        if g.name not in new.vertex_groups:
            new.vertex_groups.new(name=g.name)
    for k in ob.keys():
        if not k.startswith('_') and k != 'cycles':
            new[k] = ob[k]
    bpy.context.collection.objects.link(new)
    return new


def tunic(arm, body, k, spec):
    """Sews the tunic on the body in the T pose; returns the settled tunic object (world metres, Rocketbox scale).
    k: Rocketbox scale over real scale (cut sizes in real metres are multiplied by k)."""
    W = arm.matrix_world
    ph = lambda n: W @ arm.pose.bones[P_.P(arm) + n].head
    neck = ph('Neck')
    sh = ph('L UpperArm')
    waist = ph('Spine').z + 0.03
    top = sh.z + 0.05
    hem = spec['hem']             # height of the hem above the ground, belted (Rocketbox scale)
    half = spec['half_width'] * k
    blouse = spec.get('blouse', 0.05) * k
    belt_d = (top - waist) + blouse
    length = belt_d + (waist - hem)
    gap = 0.24
    cut = dict(width=2 * half / k, length=length / k)
    panels = []
    for side, y in (('front', -gap), ('back', gap)):
        ob, nu, nv = grid('tunic_' + side, 2 * half, length, (-half, y, top - length), (1, 0, 0), (0, 0, 1))
        mat = bpy.data.materials.get('tunic_' + side) or bpy.data.materials.new('tunic_' + side)
        ob.data.materials.append(mat)
        if side == 'back':
            # Normals out from the body on both panels (the collision side and the outside for push-out).
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bmesh.ops.reverse_faces(bm, faces=bm.faces, flip_multires=False)
            bm.to_mesh(ob.data)
            bm.free()
        panels.append((ob, nu, nv))
    # One mesh, two panels; seams as loose edges (sewing springs).
    bpy.ops.object.select_all(action='DESELECT')
    for ob, _, _ in panels:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = panels[0][0]
    bpy.ops.object.join()
    t = panels[0][0]
    t.name = 'tunic'
    _, nu, nv = panels[0]
    n0 = nu * nv
    idx = lambda i, j, b: b * n0 + j * nu + i
    me = t.data
    xs = np.array([-half + 2 * half * i / (nu - 1) for i in range(nu)])
    zs = np.array([top - length + length * j / (nv - 1) for j in range(nv)])
    neck_half = spec.get('neck', 0.135) * k
    arm_open = spec.get('armhole', 0.27) * k
    seams = []
    for i in range(nu):
        if abs(xs[i]) > neck_half:
            seams.append((idx(i, nv - 1, 0), idx(i, nv - 1, 1)))
    for j in range(nv):
        if zs[j] < top - arm_open:
            seams.append((idx(0, j, 0), idx(0, j, 1)))
            seams.append((idx(nu - 1, j, 0), idx(nu - 1, j, 1)))
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    for a, b in seams:
        bm.edges.new((bm.verts[a], bm.verts[b]))
    bm.to_mesh(me)
    bm.free()
    # The belt row: pinned, drawn in round the waist as the seams close.
    jb = int(round((nv - 1) * (length - belt_d) / length))
    belt = t.vertex_groups.new(name='pin')
    rows = [idx(i, jb, b) for b in (0, 1) for i in range(nu)]
    belt.add(rows, 1.0, 'REPLACE')
    pin_top = []
    t.shape_key_add(name='cut')
    key = t.shape_key_add(name='belt')
    # Waist ellipse from the body's own section at belt height.
    V = np.array([(body.matrix_world @ v.co)[:] for v in body.data.vertices]) if False else None
    dg = bpy.context.evaluated_depsgraph_get()
    eb = body.evaluated_get(dg)
    co = np.array([(eb.matrix_world @ v.co)[:] for v in eb.data.vertices])
    band = co[np.abs(co[:, 2] - waist) < 0.02]
    band = band[np.abs(band[:, 0]) < 0.25]
    cx, cy = band[:, 0].mean(), band[:, 1].mean()
    ax_ = (band[:, 0].max() - band[:, 0].min()) / 2 + 0.012
    ay_ = (band[:, 1].max() - band[:, 1].min()) / 2 + 0.012
    for b, sgn in ((0, -1), (1, 1)):
        for i in range(nu):
            ang = math.pi * i / (nu - 1)
            key.data[idx(i, jb, b)].co = (cx - ax_ * math.cos(ang), cy + sgn * ay_ * math.sin(ang), waist)
    # The shoulder seam: both top edges brought onto the line along the top of the shoulders and arms.
    nb = co[np.abs(co[:, 2] - (neck.z - 0.04)) < 0.015]
    nb = nb[np.abs(nb[:, 0]) < 0.1]
    ncx, ncy = nb[:, 0].mean(), nb[:, 1].mean()
    nax, nay = (nb[:, 0].max() - nb[:, 0].min()) / 2 + 0.01, (nb[:, 1].max() - nb[:, 1].min()) / 2 + 0.01
    for i in range(nu):
        x = xs[i]
        col = co[np.abs(co[:, 0] - x) < 0.02]
        col = col[col[:, 2] < neck.z + 0.02]
        if abs(x) <= neck_half:
            # Round the base of the neck: front edge in front, back edge behind.
            u = max(-1.0, min(1.0, (x - ncx) / max(nax, neck_half)))
            for b, sgn in ((0, -1), (1, 1)):
                y = ncy + sgn * nay * math.sqrt(max(0.0, 1 - u * u)) + sgn * 0.01
                zt = col[:, 2].max() if len(col) else neck.z - 0.04
                key.data[idx(i, nv - 1, b)].co = (x, y, max(zt, neck.z - 0.05) + 0.012)
                pin_top.append(idx(i, nv - 1, b))
        else:
            if len(col) == 0:
                continue
            zt = col[:, 2].max() + 0.014
            yc = col[col[:, 2] > zt - 0.05, 1].mean()
            for b, sgn in ((0, -1), (1, 1)):
                key.data[idx(i, nv - 1, b)].co = (x, yc + sgn * 0.004, zt)
                pin_top.append(idx(i, nv - 1, b))
    belt.add(pin_top, 1.0, 'REPLACE')
    key.value = 0
    key.keyframe_insert('value', frame=1)
    key.value = 1
    key.keyframe_insert('value', frame=24)
    c = t.modifiers.new('cloth', 'CLOTH')
    s = cloth_settings(c, bending=3.0)
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1
    s.use_sewing_springs = True
    s.sewing_force_max = 8
    s.effector_weights.gravity = 0.0
    t.keyframe_insert('modifiers["cloth"].settings.effector_weights.gravity', frame=20)
    s.effector_weights.gravity = 1.0
    t.keyframe_insert('modifiers["cloth"].settings.effector_weights.gravity', frame=34)
    c.point_cache.frame_start, c.point_cache.frame_end = 1, 70
    collider(body)
    run(70)
    out = freeze(t, 'tunic_T')
    bpy.data.objects.remove(t)
    # Groups that survive the welding below: the belt row and the shoulder seam near the neck.
    gb = out.vertex_groups.new(name='belt')
    gb.add([idx(i, jb, b) for b in (0, 1) for i in range(nu)], 1.0, 'REPLACE')
    gs = out.vertex_groups.new(name='shoulder')
    gs.add([idx(i, j, b) for b in (0, 1) for i in range(nu) for j in range(nv - 2, nv) if abs(xs[i]) < 0.2], 1.0, 'REPLACE')
    weld(out)
    out['belt_row'] = jb
    out['nu'], out['nv'] = nu, nv
    out['half'] = half
    out['cut'] = str(cut)
    return out


def skin_to(ob, body, arm, smooth=4):
    """Gives a settled garment the body's bone weights (nearest surface), smoothed, and an armature modifier."""
    for g in body.vertex_groups:
        if g.name not in ob.vertex_groups:
            ob.vertex_groups.new(name=g.name)
    dt = ob.modifiers.new('dt', 'DATA_TRANSFER')
    dt.object = body
    dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}
    dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'
    dt.layers_vgroup_select_dst = 'NAME'
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier='dt')
    if smooth:
        smooth_weights(ob, smooth)
    unpose(ob, arm)
    m = ob.modifiers.new('Armature', 'ARMATURE')
    m.object = arm
    return m


def unpose(ob, arm):
    """Takes a mesh made on the posed body back to the skeleton's rest shape (inverse of its linear blend skinning),
    so that an armature modifier in the same pose gives back exactly what was made."""
    bpy.context.view_layer.update()
    names, W = weights(ob)
    Aw = arm.matrix_world
    S = np.array([np.array(Aw @ arm.pose.bones[n].matrix @ arm.data.bones[n].matrix_local.inverted() @ Aw.inverted())
                  for n in names])
    Ow = np.array(ob.matrix_world)
    co = np.array([v.co[:] for v in ob.data.vertices])
    pw = co @ Ow[:3, :3].T + Ow[:3, 3]
    M = np.einsum('vb,bij->vij', W, S)
    none = W.sum(1) < 1e-6
    M[none] = np.eye(4)
    ph = np.concatenate([pw, np.ones((len(pw), 1))], 1)
    r = np.linalg.solve(M, ph[..., None])[..., 0][:, :3]
    Oi = np.linalg.inv(Ow)
    lo = r @ Oi[:3, :3].T + Oi[:3, 3]
    ob.data.vertices.foreach_set('co', lo.astype(np.float32).ravel())
    ob.data.update()


def keypose(arm, frame):
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.keyframe_insert('rotation_quaternion', frame=frame)
        pb.keyframe_insert('location', frame=frame)


def pin_group(ob, name, verts, w=1.0):
    g = ob.vertex_groups.get(name) or ob.vertex_groups.new(name=name)
    g.add(list(verts), w, 'REPLACE')
    return g


def group_verts(ob, *names):
    gi = {ob.vertex_groups[n].index for n in names if n in ob.vertex_groups}
    return [v.index for v in ob.data.vertices if any(g.group in gi and g.weight > 0.5 for g in v.groups)]


def tunic_pins(t):
    """Stage-two pins of a sewn tunic: the shoulder seam near the neck and the belt row."""
    return group_verts(t, 'belt', 'shoulder')


def weld(ob, dist=0.006):
    """Joins sewn edges: merges coincident vertices and drops the sewing threads (loose edges)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    bm.to_mesh(ob.data)
    bm.free()
    for p in ob.data.polygons:
        p.use_smooth = True


def dress_pose(arm, body, cloths, start, target, frames=(1, 26, 46)):
    """Moves the figure from pose spec `start` (frame 1) to `target` by frames[1]; the cloth follows and settles
    until frames[2]. cloths: list of (object, pin vertex list), inner first: each is simulated in its own pass, with
    the ones before it replayed as colliders. Returns the settled meshes (world metres, Rocketbox scale)."""
    import pose as P_
    sc = bpy.context.scene
    if arm.animation_data:
        arm.animation_data_clear()
    P_.apply(arm, start) if isinstance(start, dict) else start(arm)
    keypose(arm, frames[0])
    P_.apply(arm, target)
    keypose(arm, frames[1])
    sc.frame_set(frames[0])
    collider(body)
    done = []
    for ob, pins in cloths:
        skin_to(ob, body, arm)
        pin_group(ob, 'pin', pins)
    sc.frame_set(frames[0])
    out = []
    for n, (ob, pins) in enumerate(cloths):
        c = ob.modifiers.new('cloth', 'CLOTH')
        s = cloth_settings(c, mass=ob.get('mass', 0.3), bending=ob.get('bending', 0.5), tension=ob.get('tension', 15))
        s.vertex_group_mass = 'pin'
        s.pin_stiffness = 1
        c.point_cache.frame_start, c.point_cache.frame_end = frames[0], frames[2]
        track = []
        sc.frame_start, sc.frame_end = frames[0], frames[2]
        for f in range(frames[0], frames[2] + 1):
            sc.frame_set(f)
            e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
            co = np.empty(len(e.data.vertices) * 3, np.float32)
            e.data.vertices.foreach_get('co', co)
            track.append(co)
        f = freeze(ob, ob.name.replace('_T', '').replace('_stand', '') + '_posed')
        for p in f.data.polygons:
            p.use_smooth = True
        out.append(f)
        ob.hide_render = True
        ob.modifiers['cloth'].show_viewport = False
        ob.modifiers['cloth'].show_render = False
        # A stand-in that replays this cloth frame by frame, for the next layers to collide with.
        proxy = f.copy()
        proxy.data = f.data.copy()
        proxy.name = ob.name + '_proxy'
        sc.collection.objects.link(proxy)
        proxy.modifiers.new('Collision', 'COLLISION')
        proxy.collision.thickness_outer = 0.01
        proxy.collision.use_culling = False
        proxy.collision.cloth_friction = 10
        proxy.hide_render = True
        done.append((proxy, track))
        _install_replay(done, frames[0])
    bpy.app.handlers.frame_change_pre.clear()
    for proxy, _ in done:
        bpy.data.objects.remove(proxy)
    return out


def _install_replay(done, f0):
    bpy.app.handlers.frame_change_pre.clear()

    def replay(scene, *a):
        for proxy, track in done:
            k = min(max(scene.frame_current - f0, 0), len(track) - 1)
            proxy.data.vertices.foreach_set('co', track[k])
            proxy.data.update()
    bpy.app.handlers.frame_change_pre.append(replay)


def weights(ob):
    names = [g.name for g in ob.vertex_groups if g.name.startswith('Bip0')]
    gi = {ob.vertex_groups[n].index: k for k, n in enumerate(names)}
    W = np.zeros((len(ob.data.vertices), len(names)))
    for v in ob.data.vertices:
        for g in v.groups:
            if g.group in gi:
                W[v.index, gi[g.group]] = g.weight
    return names, W


def set_weights(ob, names, W, keep=4):
    W = W.copy()
    if keep:
        order = np.argsort(-W, axis=1)
        mask = np.zeros_like(W, bool)
        np.put_along_axis(mask, order[:, :keep], True, axis=1)
        W[~mask] = 0
    W[W < 0.01] = 0
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    for k, n in enumerate(names):
        g = ob.vertex_groups[n]
        g.remove(list(range(len(ob.data.vertices))))
        idx = np.nonzero(W[:, k])[0]
        for i in idx:
            g.add([int(i)], float(W[i, k]), 'REPLACE')


def smooth_weights(ob, iters):
    """Averages bone weights over the cloth's neighbours (loose sewing edges included), so it bends, not tears."""
    names, W = weights(ob)
    E = np.array([e.vertices[:] for e in ob.data.edges])
    n = len(W)
    for _ in range(iters):
        acc = W.copy()
        cnt = np.ones(n)
        np.add.at(acc, E[:, 0], W[E[:, 1]])
        np.add.at(acc, E[:, 1], W[E[:, 0]])
        np.add.at(cnt, E[:, 0], 1)
        np.add.at(cnt, E[:, 1], 1)
        W = acc / cnt[:, None]
    set_weights(ob, names, W)


def surface(objs):
    """BVH tree of evaluated objects in world space."""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    V, F = [], []
    for o in objs:
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        n = len(V)
        V += [e.matrix_world @ v.co for v in me.vertices]
        F += [[n + i for i in p.vertices] for p in me.polygons]
        e.to_mesh_clear()
    return BVHTree.FromPolygons(V, F), np.array([v[:] for v in V])


def heights(co):
    """Helpers over body points: top of a column at x, front and back at a height."""
    def zt(x, ylim=0.12, zmax=9.0):
        c = co[(np.abs(co[:, 0] - x) < 0.025) & (np.abs(co[:, 1]) < ylim) & (co[:, 2] < zmax)]
        return c[:, 2].max()

    def yf(z, xlim=0.2):
        c = co[(np.abs(co[:, 2] - z) < 0.03) & (np.abs(co[:, 0]) < xlim)]
        return c[:, 1].min()

    def yb(z, xlim=0.2):
        c = co[(np.abs(co[:, 2] - z) < 0.03) & (np.abs(co[:, 0]) < xlim)]
        return c[:, 1].max()
    return zt, yf, yb


def loft(rows, nu, nv):
    """rows: [(s, [(t, point)...])...] sorted by s. Returns (nv, nu, 3) points: s along u, t along v, Catmull-Rom in s."""
    S = np.array([r[0] for r in rows])
    K = []
    ts = np.linspace(0, 1, nv)
    for _, pts in rows:
        T = np.array([p[0] for p in pts])
        Q = np.array([p[1] for p in pts], float)
        K.append(np.stack([np.interp(ts, T, Q[:, d]) for d in range(3)], 1))
    K = np.array(K)  # (nk, nv, 3)
    out = np.zeros((nv, nu, 3))
    for i, s in enumerate(np.linspace(0, 1, nu)):
        j = min(max(np.searchsorted(S, s) - 1, 0), len(S) - 2)
        f = (s - S[j]) / (S[j + 1] - S[j])
        p0, p1, p2, p3 = K[max(j - 1, 0)], K[j], K[j + 1], K[min(j + 2, len(S) - 1)]
        f2, f3 = f * f, f * f * f
        out[:, i] = 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3)
    return out


def cloth_from(name, P, L, W, pins, frames=100, gravity_from=10, tension=15, bending=2.0, mass=0.35, colliders=(), selfcol=False):
    """A cloth L x W (rest, flat) starting at positions P (nv, nu, 3), pinned rows held where they start.
    pins: dict group -> list of (j, i) grid indices. Settles under gravity; returns the frozen object."""
    nv, nu = P.shape[:2]
    ob, _, _ = grid(name, L, W, (0, 0, 0), (1, 0, 0), (0, 1, 0), step=None) if False else (None, 0, 0)
    verts = [(L * i / (nu - 1), W * j / (nv - 1), 0) for j in range(nv) for i in range(nu)]
    faces = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            uv.data[li].uv = ((vi % nu) / (nu - 1), (vi // nu) / (nv - 1))
    basis = ob.shape_key_add(name='Basis')
    worn = ob.shape_key_add(name='worn')
    worn.data.foreach_set('co', P.reshape(-1).astype(np.float32))
    worn.value = 1.0
    for g, ji in pins.items():
        pin_group(ob, g, [j * nu + i for j, i in ji])
    allpins = sorted({j * nu + i for ji in pins.values() for j, i in ji})
    pin_group(ob, 'pin', allpins)
    c = ob.modifiers.new('cloth', 'CLOTH')
    s = cloth_settings(c, mass=mass, tension=tension, bending=bending)
    s.rest_shape_key = basis
    c.collision_settings.use_self_collision = selfcol
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1
    s.effector_weights.gravity = 0.0
    ob.keyframe_insert('modifiers["cloth"].settings.effector_weights.gravity', frame=gravity_from)
    s.effector_weights.gravity = 1.0
    ob.keyframe_insert('modifiers["cloth"].settings.effector_weights.gravity', frame=gravity_from + 15)
    c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    run(frames)
    out = freeze(ob, name + '_T')
    bpy.data.objects.remove(ob)
    for p in out.data.polygons:
        p.use_smooth = True
    for g in list(out.vertex_groups):
        if g.name == 'pin':
            out.vertex_groups.remove(g)
    out['nu'], out['nv'] = nu, nv
    return out


def push_out(P, tree, gap=0.022):
    """Moves points that are inside or too near a surface out along its normal."""
    Q = P.reshape(-1, 3).copy()
    for k, p in enumerate(Q):
        loc, nrm, _, d = tree.find_nearest(Vector(p))
        if loc is None:
            continue
        v = Vector(p) - loc
        if v.dot(nrm) < 0 or d < gap:
            Q[k] = loc + nrm * gap
    return Q.reshape(P.shape)


def mantle_wrap(arm, body, under, k, spec):
    """The mantle (himation, tallit) worn the usual way: one end hangs in front from the left shoulder, the cloth goes
    over that shoulder and upper arm, round the back, under the right arm, across the front and back over the left
    shoulder, the other end hanging behind. Built with the arms a little out from the body; returns the mantle."""
    tree, co = surface([body] + list(under))
    zt, yf, yb = heights(co)
    L, W = spec['length'] * k, spec['depth'] * k
    hem = spec.get('hem', 0.40)
    H = lambda n: arm.matrix_world @ arm.pose.bones[P_.P(arm) + n].head
    neck, sj, ej, rsj, rej = H('Neck'), H('L UpperArm'), H('L Forearm'), H('R UpperArm'), H('R Forearm')
    d = (ej - sj).normalized()
    up = Vector((-d.z, 0, d.x))
    atop = lambda f: sj + d * f + up * 0.065
    zn = neck.z + 0.01
    zs = lambda x: zt(x, zmax=zn) + 0.03
    rd = (rej - rsj).normalized()
    under_r = rsj + rd * 0.05 + Vector((rd.z, 0, -rd.x)).normalized() * -0.0
    ax_ = atop(0.27)
    # The part that goes round the body, from the first shoulder crossing to the second.
    inner = [
        ('p1', [(0, (0.08, 0.0, zs(0.08))), (0.4, tuple(atop(0.0))), (1, tuple(ax_))]),
        ('r3', [(0, (0.05, yb(1.36) + 0.05, 1.36)), (1, (ax_.x, yb(1.30) + 0.03, ax_.z - 0.08))]),
        ('r4', [(0, (0.00, yb(1.30) + 0.05, 1.30)), (1, (0.10, yb(0.7) + 0.07, 0.62))]),
        ('r5', [(0, (-0.19, 0.01, rsj.z - 0.17)), (0.3, (-0.21, 0.02, 1.02)), (1, (-0.21, 0.03, 0.62))]),
        ('r6', [(0, (0.00, yf(1.22) - 0.08, 1.22)), (1, (-0.02, yf(0.7) - 0.09, 0.62))]),
        ('p4', [(0, (0.07, -0.07, zs(0.07) + 0.045)), (0.5, tuple(atop(0.0) + Vector((0, -0.02, 0.04)))), (1, tuple(atop(0.16) + up * 0.04))]),
    ]
    mid = lambda r: np.array(r[1][0][1]) * 0.6 + np.array(r[1][-1][1]) * 0.4
    seg = [1.15 * np.linalg.norm(mid(inner[i + 1]) - mid(inner[i])) for i in range(len(inner) - 1)]
    spare = max(L - sum(seg), 0.5)
    ea, eb = 0.72 * spare, 0.28 * spare
    zp = zs(0.08)
    # The front end hangs from the shoulder; the back end falls behind it.
    hemA = max(zp - 0.08 - ea, 0.30)
    rowsA = [
        (0.0, [(0, (0.02, yf(0.6) - 0.07, hemA)), (1, (0.26, yf(0.6) - 0.07, hemA))]),
        (ea * 0.55, [(0, (0.02, yf(1.0) - 0.07, hemA + ea * 0.5)), (1, (0.27, yf(1.0) - 0.07, hemA + ea * 0.5))]),
        (ea * 0.88, [(0, (0.05, yf(1.36) - 0.05, 1.36)), (1, (ax_.x, yf(1.30) - 0.03, ax_.z - 0.08))]),
    ]
    rows = [(r[0] / L, r[1]) for r in rowsA]
    acc = ea
    for i, r in enumerate(inner):
        rows.append((acc / L, r[1]))
        if i < len(seg):
            acc += seg[i]
    zb = zs(0.07) - eb + 0.05
    rows.append((min((acc + eb * 0.5) / L, 0.985), [(0, (0.04, yb(1.25) + 0.08, zb + eb * 0.5)), (1, (0.28, yb(1.25) + 0.08, zb + eb * 0.5))]))
    rows.append((1.0, [(0, (0.03, yb(1.0) + 0.09, max(zb, 0.5))), (1, (0.30, yb(1.0) + 0.09, max(zb, 0.5)))]))
    sP1, sP4, sR5 = rows[3][0], rows[8][0], rows[6][0]
    nu, nv = round(L / 0.03) + 1, round(W / 0.03) + 1
    Pw = loft(rows, nu, nv)
    Pw = relax(Pw, tree, gap=0.03)
    col = lambda s: int(round(s * (nu - 1)))
    pins = {'shoulder': [(j, col(s)) for s in (sP1, sP4) for j in range(nv)],
            'side': [(j, col(sR5)) for j in range(int(nv * 0.2))]}
    print('WRAP', 'L %.2f inner %.2f ends %.2f %.2f' % (L, sum(seg), ea, eb), flush=True)
    m = cloth_from('mantle', Pw, L, W, pins, bending=spec.get('bending', 12.0), tension=30, mass=0.5, selfcol=True)
    m['kind'] = 'wrap'
    m['bending'], m['mass'], m['tension'] = spec.get('bending', 12.0), 0.5, 30
    return m


def relax(P, tree, gap=0.025, iters=6):
    """Pushes a lofted grid out of the body, smoothing between pushes so it stays a clean sheet."""
    for it in range(iters):
        P = push_out(P, tree, gap)
        Q = P.copy()
        Q[1:-1, 1:-1] = 0.5 * P[1:-1, 1:-1] + 0.125 * (P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:])
        Q[0, 1:-1] = 0.5 * P[0, 1:-1] + 0.25 * (P[0, :-2] + P[0, 2:])
        Q[-1, 1:-1] = 0.5 * P[-1, 1:-1] + 0.25 * (P[-1, :-2] + P[-1, 2:])
        P = Q
    return push_out(P, tree, gap)


def mantle_hood(arm, body, under, k, spec):
    """A mantle drawn over the head (women; and Jesus, drawn forward so the face stays in shadow): the middle of one
    long edge frames the face, the cloth falls over the head, shoulders and arms, the ends hang in front."""
    tree, co = surface([body] + list(under))
    zt, yf, yb = heights(co)
    L, W = spec['length'] * k, spec['depth'] * k
    fwd = spec.get('forward', 0.0)
    H = lambda n: arm.matrix_world @ arm.pose.bones[P_.P(arm) + n].head
    E = (H('REye') + H('LEye')) / 2
    sj = H('L UpperArm')
    neck = H('Neck')
    zs = lambda x: zt(x, zmax=neck.z + 0.01) + 0.03
    zend = spec.get('end', 0.62)
    fx = 0.068 if fwd else 0.078

    def side(sg, s):
        return [
            (s(0.00), [(0, (sg * 0.07, yf(0.9) - 0.06, zend)), (0.5, (sg * 0.30, 0.0, zend + 0.10)), (1, (sg * 0.20, yb(0.9) + 0.08, zend + 0.2))]),
            (s(0.20), [(0, (sg * 0.09, yf(1.2) - 0.05, 1.18)), (0.5, (sg * 0.33, 0.0, 1.12)), (1, (sg * 0.18, yb(1.1) + 0.07, 1.0))]),
            (s(0.32), [(0, (sg * 0.11, yf(1.38) - 0.04, 1.38)), (0.35, (sg * (sj.x + 0.06), 0.0, zs(sg * sj.x) + 0.02)),
                       (1, (sg * 0.17, yb(1.1) + 0.07, 0.98))]),
            (s(0.42), [(0, (sg * fx, E.y - 0.03 - fwd, E.z - 0.02)), (0.3, (sg * 0.10, E.y + 0.06, E.z + 0.02)),
                       (0.6, (sg * 0.09, E.y + 0.14, E.z - 0.09)), (1, (sg * 0.10, yb(1.15) + 0.06, 0.96))]),
        ]
    right = side(-1, lambda s: s)
    left = side(1, lambda s: 1 - s)
    mid = [(0.5, [(0, (0, E.y - 0.085 - fwd, E.z + 0.075)), (0.25, (0, E.y + 0.03, E.z + 0.145)),
                  (0.5, (0, E.y + 0.14, E.z + 0.02)), (1, (0, yb(1.15) + 0.07, 0.94))])]
    rows = right + mid + left[::-1]
    nu, nv = round(L / 0.03) + 1, round(W / 0.03) + 1
    Pw = loft(rows, nu, nv)
    Pw = relax(Pw, tree, gap=0.03)
    col = lambda s: int(round(s * (nu - 1)))
    head = [(j, i) for i in range(col(0.40), col(0.60) + 1) for j in range(int(nv * 0.35))]
    sh = [(int(nv * 0.35), col(s)) for s in (0.32, 0.68)]
    m = cloth_from('mantle', Pw, L, W, {'head': head, 'shoulder': sh}, bending=spec.get('bending', 10.0), tension=30, mass=0.45, selfcol=True)
    m['kind'] = 'hood'
    m['bending'], m['mass'], m['tension'] = spec.get('bending', 10.0), 0.45, 30
    return m


def ground(z=0.0, size=6.0):
    """A floor for cloth to land on."""
    if 'ground_col' in bpy.data.objects:
        return bpy.data.objects['ground_col']
    me = bpy.data.meshes.new('ground_col')
    me.from_pydata([(-size, -size, z), (size, -size, z), (size, size, z), (-size, size, z)], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new('ground_col', me)
    bpy.context.collection.objects.link(ob)
    ob.modifiers.new('Collision', 'COLLISION')
    ob.collision.thickness_outer = 0.01
    ob.collision.cloth_friction = 20
    ob.hide_render = True
    return ob


def drape(name, L, W, start, pins, moves=(), frames=90, bending=10.0, tension=30, mass=0.45, selfcol=True, step=0.03):
    """A flat L x W cloth laid out at start(s, t) -> point (s, t in 0..1 along length and depth), pinned grid points
    held, and some pinned points carried along waypoints: moves = [(group, [(frame, {(j, i): point})...])].
    Gravity does the rest. Returns the settled object with groups for the pins."""
    nu, nv = round(L / step) + 1, round(W / step) + 1
    S, T = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
    P0 = np.array([[start(S[j, i], T[j, i]) for i in range(nu)] for j in range(nv)], float)
    verts = [(L * i / (nu - 1), W * j / (nv - 1), 0) for j in range(nv) for i in range(nu)]
    faces = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            uv.data[li].uv = ((vi % nu) / (nu - 1), (vi // nu) / (nv - 1))
    basis = ob.shape_key_add(name='Basis')
    k0 = ob.shape_key_add(name='start')
    k0.data.foreach_set('co', P0.reshape(-1).astype(np.float32))
    k0.value = 1.0
    allp = set()
    for g, ji in pins.items():
        pin_group(ob, g, [j * nu + i for j, i in ji])
        allp |= {j * nu + i for j, i in ji}
    pin_group(ob, 'pin', sorted(allp))
    # Moving pins: one shape key per waypoint, blended in turn.
    for g, wps in moves:
        prev = None
        for n, (f, pts) in enumerate(wps):
            key = ob.shape_key_add(name=f'{g}{n}', from_mix=False)
            key.relative_key = k0
            co = P0.reshape(-1, 3).copy()
            for (j, i), p in pts.items():
                co[j * nu + i] = p
            key.data.foreach_set('co', co.reshape(-1).astype(np.float32))
            f0 = wps[n - 1][0] if n else 1
            key.value = 0.0
            key.keyframe_insert('value', frame=f0)
            key.value = 1.0
            key.keyframe_insert('value', frame=f)
            if n + 1 < len(wps):
                key.keyframe_insert('value', frame=f)
                key.value = 0.0
                key.keyframe_insert('value', frame=wps[n + 1][0])
    c = ob.modifiers.new('cloth', 'CLOTH')
    s = cloth_settings(c, mass=mass, tension=tension, bending=bending)
    s.rest_shape_key = basis
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1
    c.collision_settings.use_self_collision = selfcol
    c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    ground()
    run(frames)
    out = freeze(ob, name + '_T')
    bpy.data.objects.remove(ob)
    for p in out.data.polygons:
        p.use_smooth = True
    out['nu'], out['nv'] = nu, nv
    out['bending'], out['mass'], out['tension'] = bending, mass, tension
    return out


def hood_drop(arm, body, under, k, spec):
    """A mantle over the head: laid flat above the head with its front edge at the brow, let fall over head,
    shoulders and arms. For Jesus the front edge is drawn forward (spec forward) so the face stays in shadow."""
    L, W = spec['length'] * k, spec['depth'] * k
    fwd = spec.get('forward', 0.0)
    H = lambda n: arm.matrix_world @ arm.pose.bones[P_.P(arm) + n].head
    E = (H('REye') + H('LEye')) / 2
    top = E.z + 0.16
    y0 = E.y - (0.085 + fwd if fwd else 0.065)
    # Flat, level, 2 cm over the crown; long axis across the shoulders.
    start = lambda s, t: (L * (s - 0.5), y0 + W * t, top + 0.02 + 0.10 * (abs(s - 0.5) * 2) ** 2 * 0)
    nu, nv = round(L / 0.03) + 1, round(W / 0.03) + 1
    col = lambda s: int(round(s * (nu - 1)))
    row = lambda t: int(round(t * (nv - 1)))
    # The front edge over the brow is held there, bent round the forehead; the crown is held just above the head.
    brow = {}
    for i in range(col(0.44), col(0.56) + 1):
        x = L * (i / (nu - 1) - 0.5)
        ang = x / 0.10
        brow[(0, i)] = (0.10 * math.sin(ang), y0 + 0.10 * (1 - math.cos(ang)), E.z + (0.07 if fwd else 0.095))
    pins = {'head': list(brow)}
    moves = [('head', [(18, brow)])]
    m = drape('mantle', L, W, start, pins, moves, frames=110, bending=spec.get('bending', 9.0), mass=0.4)
    m['kind'] = 'hood'
    return m


def wrap_drop(arm, body, under, k, spec):
    """The mantle worn the usual way, made the way it is put on: laid over the left shoulder with one end hanging in
    front, then the long end behind is carried round under the right arm, across the front and up over the left
    shoulder, where it is left to hang behind."""
    L, W = spec['length'] * k, spec['depth'] * k
    H = lambda n: arm.matrix_world @ arm.pose.bones[P_.P(arm) + n].head
    tree, co = surface([body] + list(under))
    zt, yf, yb = heights(co)
    neck, sj, rsj = H('Neck'), H('L UpperArm'), H('R UpperArm')
    zs = lambda x: zt(x, zmax=neck.z + 0.01) + 0.03
    front = spec.get('front', 0.95) * k       # how much hangs in front
    fa = front / L
    xs0 = 0.075
    # Over the left shoulder, long axis front to back, the depth going out across the shoulder and down the arm.
    def start(s, t):
        y = (s - fa) * L
        x = xs0 + t * W
        return (x, y, zs(0.10) + 0.03 + 0.25 * max(t * W - 0.25, 0))
    nu, nv = round(L / 0.03) + 1, round(W / 0.03) + 1
    col = lambda s: int(round(s * (nu - 1)))
    row = lambda t: int(round(t * (nv - 1)))
    sh = [(j, i) for i in range(col(fa - 0.03), col(fa + 0.03) + 1) for j in range(row(0.0), row(0.22) + 1)]
    for (j, i) in sh:
        pass
    hold = {(j, i): (xs0 + (j / (nv - 1)) * W * 0.6, (i / (nu - 1) - fa) * L * 0.8, zs(xs0 + (j / (nv - 1)) * W * 0.6) + 0.005) for (j, i) in sh}
    # The far end: its upper half is carried round.
    end = [(j, i) for i in range(col(0.97), nu) for j in range(row(0.0), row(0.45) + 1)]
    def way(p):
        return {ji: tuple(np.array(p) + np.array([0.0, (ji[1] - (nu - 1)) * 0.012, -ji[0] * 0.012])) for ji in end}
    zr = rsj.z - 0.18
    wps = [
        (40, way((-0.05, yb(1.2) + 0.25, 1.05))),
        (60, way((-0.42, 0.05, zr - 0.05))),
        (75, way((-0.25, yf(1.2) - 0.25, zr))),
        (90, way((0.05, yf(1.3) - 0.12, zs(0.1) + 0.10))),
        (102, way((0.10, 0.10, zs(0.1) + 0.06))),
    ]
    pins = {'shoulder': sh, 'end': end}
    moves = [('shoulder', [(12, hold)]), ('end', wps)]
    m = drape('mantle', L, W, start, pins, moves, frames=140, bending=spec.get('bending', 10.0), mass=0.45)
    m['kind'] = 'wrap'
    return m

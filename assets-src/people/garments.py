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
    s.quality = 12
    s.mass = mass
    s.tension_stiffness = s.compression_stiffness = tension
    s.shear_stiffness = max(15, tension * 0.6)
    s.bending_stiffness = bending
    s.tension_damping = s.compression_damping = 5
    s.shear_damping = 5
    s.bending_damping = 0.5
    s.air_damping = 2.0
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
    s = cloth_settings(c, mass=0.4, bending=5.0)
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


def dress_pose(arm, body, cloths, start, target, frames=(1, 50, 90)):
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


def drape(name, L, W, start, pins, moves=(), frames=90, bending=10.0, tension=30, mass=0.45, selfcol=True, step=0.025):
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
    out['L'], out['W'] = L, W
    out['bending'], out['mass'], out['tension'] = bending, mass, tension
    return out


def hood_drop(arm, body, under, k, spec):
    """A mantle over the head: laid flat above the head with its front edge at the brow, let fall over head,
    shoulders and arms, then its two front edges are drawn together at the breastbone, as a mantle is held closed,
    so it falls close round the head and shoulders. spec forward: the edge drawn further forward over the brow."""
    L, W = spec['length'] * k, spec['depth'] * k
    fwd = spec.get('forward', 0.0)
    H = lambda n: arm.matrix_world @ arm.pose.bones[P_.P(arm) + n].head
    E = (H('REye') + H('LEye')) / 2
    top = E.z + 0.16
    y0 = E.y - (0.075 + fwd)
    start = lambda s, t: (L * (s - 0.5), y0 + W * t, top + 0.02)
    step = 0.025
    nu, nv = round(L / step) + 1, round(W / step) + 1
    col = lambda s: int(round(s * (nu - 1)))
    brow = {}
    for i in range(col(0.45), col(0.55) + 1):
        x = L * (i / (nu - 1) - 0.5)
        ang = x / 0.095
        brow[(0, i)] = (0.095 * math.sin(ang), y0 + 0.095 * (1 - math.cos(ang)), E.z + 0.085 - 0.02 * fwd / 0.08)
    # The front edge either side, gathered under the chin to the breastbone.
    neck = H('Neck')
    sj = H('L UpperArm')
    yc = neck.y - 0.13
    gather = {}
    for sgn, s0 in ((-1, 0.37), (1, 0.63)):
        for n, i in enumerate(range(col(s0) - 1, col(s0) + 2)):
            gather[(0, i)] = (sgn * (0.045 + 0.01 * n), yc, neck.z - 0.10 - 0.01 * n)
    pins = {'head': list(brow), 'chest': list(gather)}
    moves = [('head', [(18, brow)]), ('chest', [(30, {ji: start(ji[1] / (nu - 1), 0) for ji in gather}), (60, gather)])]
    if spec.get('hold', True):
        # Lower down, the two front edges are held together in front of the waist, as a mantle is held closed
        # by the hands under it: the mantle wraps the arms and falls in folds instead of standing out.
        pel = H('Pelvis')
        sp = H('Spine1')
        held = {}
        hs = spec.get('hold_at', 0.2)
        for sgn, s0 in ((-1, hs), (1, 1 - hs)):
            for n, i in enumerate(range(col(s0) - 1, col(s0) + 2)):
                held[(0, i)] = (sgn * (0.05 + 0.012 * n), sp.y - 0.17, (pel.z + sp.z) / 2 - 0.012 * n)
        pins['hold'] = list(held)
        moves.append(('hold', [(40, {ji: start(ji[1] / (nu - 1), 0) for ji in held}), (85, held)]))
    m = drape('mantle', L, W, start, pins, moves, frames=spec.get('frames', 150), bending=spec.get('bending', 1.0),
              mass=spec.get('mass', 0.8), tension=spec.get('tension', 30), step=step)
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
    m = drape('mantle', L, W, start, pins, moves, frames=150, bending=spec.get('bending', 14.0), mass=0.6)
    m['kind'] = 'wrap'
    return m



def wrap_shape(arm, body, under, k, spec):
    """The mantle (himation) put on as it was worn, built in place rather than dropped: one end hangs in front of the
    left shoulder, the cloth goes over the left shoulder, across the back, under the right arm, across the front and
    over the left shoulder again, its end hanging down the back. Where it lies on a shoulder its width is gathered in
    folds; elsewhere the width hangs down from the top edge. Built on the 'dress' pose, then left to settle."""
    L, W = spec['length'] * k, spec['depth'] * k
    H = lambda n: arm.matrix_world @ arm.pose.bones[P_.P(arm) + n].head
    tree, co = surface([body] + list(under))
    lsh, rsh, neck = H('L UpperArm'), H('R UpperArm'), H('Neck')
    zs = (lsh.z + rsh.z) / 2
    zr = rsh.z - 0.13                      # under the right arm
    cy = co[(np.abs(co[:, 0]) < 0.15) & (np.abs(co[:, 2] - (zs - 0.25)) < 0.05), 1].mean()
    near = lambda z, dz=0.035: co[np.abs(co[:, 2] - z) < dz]

    def radius(th, z, xlim):
        """Outermost body (or tunic) point at angle th (0 front, 90 the figure's left, 180 back) and height z."""
        c = near(z)
        c = c[np.abs(c[:, 0]) < xlim]
        if not len(c):
            return 0.15
        a = np.degrees(np.arctan2(c[:, 0], -(c[:, 1] - cy)))
        d = np.abs((a - th + 180) % 360 - 180)
        s = c[d < 14]
        if not len(s):
            s = c[d < 30]
        return float(np.hypot(s[:, 0], s[:, 1] - cy).max()) if len(s) else 0.15

    def around(th, z, gap, xlim=0.215):
        r = radius(th, z, xlim if z < zs - 0.06 else 0.26) + gap
        a = math.radians(th)
        return np.array([r * math.sin(a), cy - r * math.cos(a), z])

    def top(x):
        c = co[(np.abs(co[:, 0] - x) < 0.025) & (np.abs(co[:, 1] - cy) < 0.14) & (co[:, 2] < neck.z + 0.02)]
        return float(c[:, 2].max()) if len(c) else zs

    def fb(x, z, side):
        c = co[(np.abs(co[:, 0] - x) < 0.03) & (np.abs(co[:, 2] - z) < 0.03)]
        if not len(c):
            return cy + side * 0.13
        return float(c[:, 1].max() if side > 0 else c[:, 1].min())

    # Where the width is gathered on the shoulder and down the upper arm (the himation covers the left arm): N
    # rounded folds across x0..x1, deep enough to hold the width.
    x0, x1, nf = 0.045, 0.36, 10
    span = x1 - x0
    xx = np.linspace(0, 1, 400)

    def arc(A):
        y = A * 0.5 * (1 - np.cos(2 * math.pi * nf * xx))
        return np.sum(np.hypot(np.diff(xx) * span, np.diff(y)))
    lo_, hi_ = 0.0, W
    for _ in range(40):
        mid = (lo_ + hi_) / 2
        lo_, hi_ = (mid, hi_) if arc(mid) < W else (lo_, mid)
    depth = (lo_ + hi_) / 2
    yy = depth * 0.5 * (1 - np.cos(2 * math.pi * nf * xx))
    sl = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xx) * span, np.diff(yy)))])
    sl /= sl[-1]

    def pleat(t):
        """(x, depth out) across the gathered width: t is the distance along the cloth, so folds keep its length."""
        f = float(np.interp(t, sl, xx))
        return x0 + span * f, depth * 0.5 * (1 - math.cos(2 * math.pi * nf * f))

    g1, g2 = 0.022, 0.022 + depth + 0.025
    la = spec.get('front', 0.78) * k        # hanging in front
    lb = 0.34 * k                           # over the shoulder
    lc = 0.56 * k                           # across the back to under the right arm
    ld = 0.62 * k                           # across the front, up to the left shoulder
    le_sh = 0.36 * k                        # over the shoulder again, the rest hangs behind
    ua, ub, uc, ud = la, la + lb, la + lb + lc, la + lb + lc + ld
    zA = zs - 0.03

    def over(q, t, gap):
        """Over the left shoulder from front (q 0) to back (q 1), gathered."""
        x, dp = pleat(t)
        zt = top(x)
        yf, yb = fb(x, zA - 0.03, -1), fb(x, zA - 0.03, 1)
        yc, zc = (yf + yb) / 2, zA - 0.06
        ry = (yb - yf) / 2 + gap + dp
        rz = zt - zc + gap + dp
        ph = math.pi * q
        return np.array([x, yc - ry * math.cos(ph), zc + rz * math.sin(ph)])

    def hang(th, ztop, t, gap):
        z = ztop - t * W
        return around(th, max(z, 0.02), gap)

    def lerp_th(u, u0, u1, th0, th1):
        return th0 + (th1 - th0) * (u - u0) / (u1 - u0)

    def point(s, t):
        u = s * L
        if u <= ua:                                     # A: the end in front, gathered, hanging
            x, dp = pleat(t)
            z = zA - 0.06 - (ua - u)
            y = fb(x, max(z, 0.05), -1) - g1 - dp
            return np.array([x, y, z])
        if u <= ub:                                     # B: over the shoulder
            return over((u - ua) / lb, t, g1)
        if u <= uc:                                     # C: across the back, the width hanging
            q = (u - ub) / lc
            th = lerp_th(u, ub, uc, 155.0, 268.0)
            zt_ = zA - 0.10 + (zr - (zA - 0.10)) * q
            p = hang(th, zt_, t, g1 + (g2 - g1) * max(0.0, (q - 0.7) / 0.3))
            w = min(1.0, q / 0.35)
            w = w * w * (3 - 2 * w)
            return (1 - w) * over(1.0, t, g1) + w * p if w < 1 else p
        if u <= ud:                                     # D: across the front, rising to the left shoulder
            q = (u - uc) / ld
            th = lerp_th(u, uc, ud, 268.0, 378.0)
            zt_ = zr + (zA - 0.09 - zr) * q
            p = hang(th, zt_, t, g2)
            w = max(0.0, (q - 0.72) / 0.28)
            w = w * w * (3 - 2 * w)
            return (1 - w) * p + w * over(0.0, t, g2 - depth) if w > 0 else p
        # E: over the shoulder again, outside the first pass, and down the back.
        ue = u - ud
        if ue <= le_sh:
            return over(ue / le_sh, t, g2 - depth + 0.012)
        x, dp = pleat(t)
        z = zA - 0.06 - (ue - le_sh)
        y = fb(x, max(z, 0.05), 1) + g2 - depth + 0.012 + dp
        return np.array([x, y, z])

    start = lambda s, t: tuple(point(s, t))
    step = 0.02
    nu, nv = round(L / step) + 1, round(W / step) + 1
    col = lambda s: int(round(s * (nu - 1)))
    # Held on top of the shoulder only, the neck side of the width; the folds over the arm settle as they will.
    jn = int(0.55 * (nv - 1))
    sh = [(j, i) for i in range(col((ua + 0.4 * lb) / L), col((ua + 0.6 * lb) / L) + 1) for j in range(jn)]
    sh += [(j, i) for i in range(col((ud + 0.4 * le_sh) / L), col((ud + 0.6 * le_sh) / L) + 1) for j in range(jn)]
    m = drape('mantle', L, W, start, {'shoulder': sh}, (), frames=spec.get('frames', 90),
              bending=spec.get('bending', 5.0), mass=spec.get('mass', 0.6), tension=spec.get('tension', 30), step=step)
    m['kind'] = 'wrap'
    return m


# ---- After the solver: clean, even cloth for the headset ------------------------------------------------------

def smooth_cloth(co, F, iters=4, lam=0.5):
    """Laplacian smoothing that takes out the solver's small crumples; edges of the cloth only move along the edge."""
    n = len(co)
    E = set()
    bcount = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]):
            e = (min(a, b), max(a, b))
            bcount[e] = bcount.get(e, 0) + 1
            E.add(e)
    E = np.array(sorted(E))
    bnd = np.array([bcount[tuple(e)] == 1 for e in E])
    onb = np.zeros(n, bool)
    onb[E[bnd].ravel()] = True
    use = np.where(onb[E[:, 0]] | onb[E[:, 1]], bnd, True)
    Ee = E[use]
    co = co.copy()
    for _ in range(iters):
        acc = np.zeros_like(co)
        cnt = np.zeros(n)
        np.add.at(acc, Ee[:, 0], co[Ee[:, 1]])
        np.add.at(acc, Ee[:, 1], co[Ee[:, 0]])
        np.add.at(cnt, Ee[:, 0], 1)
        np.add.at(cnt, Ee[:, 1], 1)
        ok = cnt > 0
        co[ok] += lam * (acc[ok] / cnt[ok, None] - co[ok])
    return co


def resample(ob, spacing, calm=None):
    """Rebuilds a simulated cloth as an even quad grid in its own cloth coordinates (its UVs), one grid per panel
    (material), every `spacing` metres of cloth: clean straight-cut edges, soft folds. Returns a new object (world coordinates) with the same materials and UV meaning."""
    me = ob.data
    mw = ob.matrix_world
    co = np.array([(mw @ v.co)[:] for v in me.vertices])
    F = [list(p.vertices) for p in me.polygons]
    co = smooth_cloth(co, F)
    if calm is not None:
        # Over the head the solver leaves the cloth crumpled where it gathered: smoothed much harder there.
        c, r = np.array(calm[0]), calm[1]
        w = np.clip(1.5 - np.linalg.norm(co - c, axis=1) / r, 0, 1)
        w *= np.clip((co[:, 1] - c[1]) / 0.04 + 0.3, 0, 1)       # the back of the head only; the brow edge stays
        sm = smooth_cloth(co, F, iters=12, lam=0.5)
        co = co * (1 - w[:, None]) + sm * w[:, None]
    uvl = me.uv_layers.active.data
    mats = list(me.materials)
    V, Fo, UV, MI = [], [], [], []
    for mi in range(max(1, len(mats))):
        tris = []
        for p in me.polygons:
            if mats and p.material_index != mi:
                continue
            li = list(p.loop_indices)
            for a, b, c in [(li[0], li[i], li[i + 1]) for i in range(1, len(li) - 1)]:
                tris.append(([uvl[a].uv[:], uvl[b].uv[:], uvl[c].uv[:]],
                             [me.loops[a].vertex_index, me.loops[b].vertex_index, me.loops[c].vertex_index]))
        if not tris:
            continue
        # The panel's size in cloth metres, from how far apart its points are for their UV distance.
        su, sv = [], []
        for uvs, vi in tris:
            for a, b in ((0, 1), (1, 2), (2, 0)):
                du, dv = abs(uvs[a][0] - uvs[b][0]), abs(uvs[a][1] - uvs[b][1])
                dl = np.linalg.norm(co[vi[a]] - co[vi[b]])
                if du > 4 * dv and du > 0:
                    su.append(dl / du)
                elif dv > 4 * du and dv > 0:
                    sv.append(dl / dv)
        panel_size = (np.median(su) if su else 1.0, np.median(sv) if sv else 1.0)
        cu = max(2, int(round(panel_size[0] / spacing)) + 1)
        cv = max(2, int(round(panel_size[1] / spacing)) + 1)
        P = np.full((cv, cu, 3), np.nan)
        us, vs = np.linspace(0, 1, cu), np.linspace(0, 1, cv)
        for uvs, vi in tris:
            uv = np.array(uvs)
            # Triangles the solver stretched (cloth caught on a limb): left out, filled from around them below.
            st = max(np.linalg.norm(co[vi[a]] - co[vi[b]]) / max(math.hypot((uv[a, 0] - uv[b, 0]) * panel_size[0],
                                                                         (uv[a, 1] - uv[b, 1]) * panel_size[1]), 1e-6)
                     for a, b in ((0, 1), (1, 2), (2, 0)))
            if st > 1.7:
                continue
            (ax, ay), (bx, by), (cx, cy) = uv
            d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-14:
                continue
            i0 = np.searchsorted(us, uv[:, 0].min() - 1e-6)
            i1 = np.searchsorted(us, uv[:, 0].max() + 1e-6)
            j0 = np.searchsorted(vs, uv[:, 1].min() - 1e-6)
            j1 = np.searchsorted(vs, uv[:, 1].max() + 1e-6)
            if i1 <= i0 or j1 <= j0:
                continue
            X, Y = np.meshgrid(us[i0:i1], vs[j0:j1])
            l1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d
            l2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d
            l3 = 1 - l1 - l2
            ins = (l1 >= -1e-6) & (l2 >= -1e-6) & (l3 >= -1e-6)
            if not ins.any():
                continue
            pts = l1[..., None] * co[vi[0]] + l2[..., None] * co[vi[1]] + l3[..., None] * co[vi[2]]
            sub = P[j0:j1, i0:i1]
            sub[ins] = pts[ins]
        # Points the solver's welds left uncovered (cloth gathered tight, e.g. at the girdle): from their neighbours.
        for _ in range(60):
            bad = np.isnan(P[..., 0])
            if not bad.any():
                break
            acc = np.zeros_like(P)
            cnt = np.zeros(P.shape[:2])
            for dj, di in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                Q = np.roll(P, (dj, di), (0, 1))
                valid = ~np.isnan(Q[..., 0])
                if dj == 1:
                    valid[0] = False
                if dj == -1:
                    valid[-1] = False
                if di == 1:
                    valid[:, 0] = False
                if di == -1:
                    valid[:, -1] = False
                acc[valid] += Q[valid]
                cnt[valid] += 1
            fill = bad & (cnt >= 2)
            if not fill.any():
                break
            P[fill] = acc[fill] / cnt[fill, None]
        ok = ~np.isnan(P[..., 0])
        idx = -np.ones((cv, cu), int)
        for j in range(cv):
            for i in range(cu):
                if ok[j, i]:
                    idx[j, i] = len(V)
                    V.append(P[j, i])
                    UV.append((us[i], vs[j]))
        for j in range(cv - 1):
            for i in range(cu - 1):
                q = (idx[j, i], idx[j, i + 1], idx[j + 1, i + 1], idx[j + 1, i])
                if min(q) >= 0:
                    Fo.append(q)
                    MI.append(mi)
    nm = bpy.data.meshes.new(ob.name + '_rs')
    nm.from_pydata([tuple(v) for v in V], [], Fo)
    for m in mats:
        nm.materials.append(m)
    nm.polygons.foreach_set('material_index', MI)
    uv = nm.uv_layers.new(name='UVMap')
    for p in nm.polygons:
        p.use_smooth = True
        for li in p.loop_indices:
            uv.data[li].uv = UV[nm.loops[li].vertex_index]
    out = bpy.data.objects.new(ob.name + '_rs', nm)
    bpy.context.collection.objects.link(out)
    for k_ in ob.keys():
        if not k_.startswith('_') and k_ != 'cycles':
            out[k_] = ob[k_]
    # Panels share their sewn seams: one vertex there.
    bm = bmesh.new()
    bm.from_mesh(nm)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=spacing * 0.2)
    bm.to_mesh(nm)
    bm.free()
    return out


def push_clear(ob, tree, gap, near):
    """Moves cloth points that the smoothing sank into the body (or brought within gap of it) back out; only points
    within `near` of the body are looked at, so cloth hanging free is never pulled onto it."""
    co = np.array([v.co[:] for v in ob.data.vertices])
    for k_, p in enumerate(co):
        loc, nrm, _, d = tree.find_nearest(Vector(p), near)
        if loc is None:
            continue
        if (Vector(p) - loc).dot(nrm) < 0 or d < gap:
            co[k_] = loc + nrm * gap
    ob.data.vertices.foreach_set('co', co.astype(np.float32).ravel())
    ob.data.update()


def layer(outer, inner, tree, gap, near):
    """The tunic kept under the mantle: where the two solved through each other (seated, lying, crouched), tunic
    points standing out through the mantle go back in under it. The mantle's inner face is the one turned to the body
    over most of it; a tunic point counts only where the mantle lies straight over it, not beyond the mantle's edge.
    The pull is eased into the tunic around, which the mantle hides."""
    from mathutils.bvhtree import BVHTree
    mo = outer.data
    mt = BVHTree.FromPolygons([v.co for v in mo.vertices], [list(p.vertices) for p in mo.polygons])
    vote = 0.0
    for p in mo.polygons:
        bl, _, _, d = tree.find_nearest(p.center, 0.08)
        if bl is not None:
            vote += (p.center - bl).dot(p.normal)
    sgn = 1.0 if vote >= 0 else -1.0
    me = inner.data
    co = np.array([v.co[:] for v in me.vertices])
    nb = [[] for _ in co]
    for ed in me.edges:
        a, b = ed.vertices
        nb[a].append(b)
        nb[b].append(a)

    def pull(co):
        D = np.zeros_like(co)
        for i, q in enumerate(co):
            m, mn, _, _ = mt.find_nearest(Vector(q), near)
            if m is None:
                continue
            mn = mn * sgn
            h = (Vector(q) - m).dot(mn)
            if h > -gap and (Vector(q) - m - mn * h).length < 0.015:
                D[i] = -np.array(mn) * (h + gap)
        return D
    D = pull(co)
    for _ in range(4):
        D = 0.5 * D + 0.5 * np.array([D[n].mean(0) if n else D[i] for i, n in enumerate(nb)])
    co = co + D
    for _ in range(2):
        co = co + pull(co)
    me.vertices.foreach_set('co', co.astype(np.float32).ravel())
    me.update()


def rim(ob, thickness):
    """A thin rim along the cloth's cut edges: wool has thickness at the hem and the edges, not a paper edge."""
    m = ob.modifiers.new('rim', 'SOLIDIFY')
    m.thickness = thickness
    m.offset = 0.0
    m.use_rim = True
    m.use_rim_only = True
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier='rim')

"""Poses a dressed figure, lets its clothes settle, and writes the GLBs: Blender, run by build.sh.
    blender -b --factory-startup -P export.py -- <figure> <pose> [<pose> ...]
Writes out/<figure>__<pose>.glb (near, < 8000 triangles) and out/<figure>__<pose>.lo.glb (< 1500), each one mesh with
one material and one texture; work/<figure>__<pose>.json (manifest entry) and review renders in the notes folder."""
import sys
import os
import json
import math
from pathlib import Path
import numpy as np
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import garments as G
import pose as P
import kit
import look
from cast import FIGURES
from poses import POSES

WORK = HERE / 'work'
OUT = HERE / 'out'
PREVIEW = Path(os.environ.get('PEOPLE_PREVIEW', Path.home() / 'projects/vrtor-notes/people/previews2'))
SWATCH = ['leather', 'cord', 'linen', 'hair', 'palm', 'wood', 'tassel', 'clay']
NEAR, FAR = 7900, 1450
BODY_MAX, RIM = 3900, 500


def obj(name):
    return bpy.data.objects.get(name)


def evaluated_points(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    me = e.to_mesh()
    co = np.array([(e.matrix_world @ v.co)[:] for v in me.vertices])
    e.to_mesh_clear()
    return co


def plant(arm, body, spec):
    """Poses the armature, then moves it so the lowest point of the body rests at z = 0; returns the root shift."""
    P.apply(arm, spec)
    co = evaluated_points(body)
    dz = -co[:, 2].min() + spec.get('lift', 0.0)
    return (0.0, 0.0, dz)


def supports(arm, body, spec):
    """Colliders the clothes rest on in this pose (a thwart, a stool, a cushion, the ground), from the posed body."""
    made = [G.ground()]
    co = evaluated_points(body)
    pel = arm.matrix_world @ arm.pose.bones[P.P(arm) + 'Pelvis'].head
    extras = {}
    if spec.get('seat'):
        near = co[np.hypot(co[:, 0] - pel.x, co[:, 1] - pel.y) < 0.13]
        z = near[:, 2].min() - 0.004
        me = bpy.data.meshes.new('seat')
        w, d, hb = (tuple(spec['seat']) + (None,))[:3] if isinstance(spec['seat'], tuple) else (0.6, 0.28, None)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new('seat_col', me)
        hb = hb or z
        o.scale = (w, d, hb)
        o.location = (pel.x, pel.y + 0.02, z - hb / 2)
        bpy.context.collection.objects.link(o)
        o.modifiers.new('Collision', 'COLLISION')
        o.collision.thickness_outer = 0.006
        o.collision.cloth_friction = 10
        o.hide_render = True
        made.append(o)
        extras['seat'] = (pel.x, pel.y, z)
    return made, extras


def cull_hidden(body_ob, cover_obs):
    """Deletes body faces that cannot be seen: covered on every side by the clothes."""
    dg = bpy.context.evaluated_depsgraph_get()
    V, F = [], []
    for o in cover_obs:
        me = o.data
        n = len(V)
        V += [o.matrix_world @ v.co for v in me.vertices]
        F += [[n + i for i in p.vertices] for p in me.polygons]
    tree = BVHTree.FromPolygons(V, F)
    me = body_ob.data
    parts = [s.material.get('part', '') if s.material else '' for s in body_ob.material_slots]
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    gone = []
    for f in bm.faces:
        if parts[f.material_index] == 'head':
            continue
        c = body_ob.matrix_world @ f.calc_center_median()
        n = (body_ob.matrix_world.to_3x3() @ f.normal).normalized()
        a = n.orthogonal().normalized()
        b = n.cross(a)
        hidden = True
        for d in (n, (n + a * 0.8).normalized(), (n - a * 0.8).normalized(), (n + b * 0.8).normalized(), (n - b * 0.8).normalized()):
            hit = tree.ray_cast(c + n * 0.003, d, 0.35)
            if hit[0] is None:
                hidden = False
                break
        if hidden:
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(me)
    bm.free()


def set_uv(ob, fn):
    """fn(material part, u, v) -> (u, v)."""
    me = ob.data
    uv = me.uv_layers.active.data
    parts = [s.material.get('part', s.material.name) if s.material else '' for s in ob.material_slots] or ['']
    for p in me.polygons:
        part = parts[p.material_index] if parts else ''
        for li in p.loop_indices:
            u, v = uv[li].uv
            uv[li].uv = fn(part, u, v)


def mesh_from_part(name, part, arm=None, swatch_index=0):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in part.v], [], part.f)
    me.validate()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    uv = me.uv_layers.new(name='UVMap')
    cu = 0.5 + (swatch_index + 0.5) / 16
    rng = np.random.default_rng(len(part.v))
    for p in me.polygons:
        j = rng.random(2) * 0.02 - 0.01
        for li in p.loop_indices:
            uv.data[li].uv = (cu + j[0], 0.03125 + j[1])
    if arm is not None and part.w:
        for b, w in part.w.items():
            g = o.vertex_groups.new(name=b)
            for i, x in enumerate(w):
                if x > 0:
                    g.add([i], float(x), 'REPLACE')
        m = o.modifiers.new('Armature', 'ARMATURE')
        m.object = arm
    for p in me.polygons:
        p.use_smooth = True
    return o


def sandals_for(arm, body):
    """Sandals built on the rest-pose feet, skinned to them."""
    pre = P.P(arm)
    me = body.data
    groups = {g.index: g.name for g in body.vertex_groups}
    feet = {'L': [], 'R': []}
    mw = body.matrix_world
    for v in me.vertices:
        for g in v.groups:
            n = groups.get(g.group, '')
            if g.weight > 0.5 and (n.endswith(' Foot') or n.endswith(' Toe0')):
                feet[n.split(' ')[1]].append((mw @ v.co)[:])
    bones = {}
    for s in ('L', 'R'):
        for b in ('Foot', 'Toe0'):
            bones[f'{s} {b}'] = (arm.matrix_world @ arm.data.bones[pre + f'{s} {b}'].head_local)[:]
    part = kit.sandals({s: np.array(feet[s]) for s in feet}, bones, pre)
    o = mesh_from_part('sandals', part, arm, SWATCH.index('leather'))
    # Into the body's own space, so the armature moves it as it moves the feet.
    o.data.transform(body.matrix_world.inverted())
    o.matrix_world = body.matrix_world
    # Built in the rest pose: bind as such.
    return o


COLLIDING = ('cushion',)


def mount(name, k):
    """The animal the figure sits on, as saved by animals.py (with its saddle), scaled into the figure's units, as a
    collider. Its origin is the animal file's origin, so the two files line up when placed at the same spot."""
    path = WORK / f'{name}-rig.blend'
    with bpy.data.libraries.load(str(path)) as (src, dst):
        dst.objects = [n for n in src.objects if n == f'{name}_rig']
    o = dst.objects[0]
    bpy.context.collection.objects.link(o)
    o.matrix_world = Matrix.Scale(k, 4) @ o.matrix_world
    o.modifiers.new('Collision', 'COLLISION')
    o.collision.thickness_outer = 0.008
    o.collision.cloth_friction = 12
    o.hide_render = True
    return o


def cover(arm, body, under, mantle, how, k):
    """The mantle laid over a lying figure as a blanket: a sheet how['along'] metres along the body (the mantle
    folded) and the mantle's depth across it, laid along the top of the body (its middle line held there, as one
    pulls a blanket up and tucks it) and let fall over both sides."""
    for o in under:
        if not o.modifiers.get('Collision'):
            o.modifiers.new('Collision', 'COLLISION')
            o.collision.thickness_outer = 0.01
            o.collision.use_culling = False
            o.collision.cloth_friction = 12
    G.collider(body)
    body.collision.cloth_friction = 12
    co = np.vstack([evaluated_points(body)] + [np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices]) for o in under])
    pel = arm.matrix_world @ arm.pose.bones[P.P(arm) + 'Pelvis'].head
    along = np.array(how.get('axis', (1, 0, 0)), float)
    along /= np.linalg.norm(along)
    across = np.array([-along[1], along[0], 0.0])
    La, Wa = how['along'] * k, mantle['W']
    a0 = float(np.array(pel[:]) @ along) + how.get('shift', 0.0) * k
    pa, pc = co @ along, co @ across

    def ridge(x):
        sl = co[np.abs(pa - x) < 0.05]
        if not len(sl):
            sl = co
        i = np.argmax(sl[:, 2])
        return float(sl[i] @ across), float(sl[i, 2])
    xs = np.linspace(a0 - La / 2, a0 + La / 2, 41)
    R = np.array([ridge(x) for x in xs])
    R[:, 0] = np.convolve(np.pad(R[:, 0], 3, mode='edge'), np.ones(7) / 7, 'valid')
    R[:, 1] = np.convolve(np.pad(R[:, 1], 3, mode='edge'), np.ones(7) / 7, 'valid')

    def start(s_, t_):
        x = a0 + (s_ - 0.5) * La
        yc, zc = np.interp(x, xs, R[:, 0]), np.interp(x, xs, R[:, 1])
        p = along * x + across * (yc + (t_ - 0.5) * Wa)
        return (p[0], p[1], zc + 0.03)
    nu, nv = round(La / 0.025) + 1, round(Wa / 0.025) + 1
    mid = (nv - 1) // 2
    held = [(j, i) for j in (mid, mid + 1) for i in range(round(0.15 * (nu - 1)), round(0.85 * (nu - 1)) + 1)]
    m = G.drape('mantle', La, Wa, start, {'ridge': held}, (), frames=70, bending=4.0, mass=0.6, selfcol=False)
    return m


def build(fid, pname):
    spec = POSES[pname]
    fig = FIGURES[fid]
    bpy.ops.wm.open_mainfile(filepath=str(WORK / f'{fid}-dressed.blend'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = obj(fid)
    tunic, mantle = obj('tunic'), obj('mantle')
    import re
    for o in (tunic, mantle):
        if o:
            for g in [g for g in o.vertex_groups if re.search(r'\.\d\d\d$', g.name)]:
                o.vertex_groups.remove(g)
    k = arm['k']
    base = POSES[arm['dressed_pose']]
    if mantle and not spec.get('mantle', True):
        bpy.data.objects.remove(mantle)
        mantle = None
    # Beard volume for painted beards: the beard area stands a few millimetres off the skin.
    if isinstance(fig.get('beard'), tuple) and 'beard' in body.vertex_groups:
        gi = body.vertex_groups['beard'].index
        s_ = body.matrix_world.to_scale()[0]
        for v in body.data.vertices:
            for g in v.groups:
                if g.group == gi and g.weight > 0:
                    v.co += v.normal * (0.0045 * g.weight / s_)
    # Where the pose rests: on the ground at its lowest point, or on the donkey's saddle.
    tgt = dict(spec)
    if spec.get('mount'):
        rig = mount(spec['mount'], k)
        P.apply(arm, spec)
        co = evaluated_points(body)
        pel = arm.matrix_world @ arm.pose.bones[P.P(arm) + 'Pelvis'].head
        near = co[np.hypot(co[:, 0] - pel.x, co[:, 1] - pel.y) < 0.10]
        contact = Vector((pel.x, pel.y, near[:, 2].min()))
        seat = Vector(rig['seat_blender']) * k
        # Seat to pelvis: just behind the withers, as a rider without a saddle sits.
        tgt['root'] = tuple(seat - contact + Vector((0, 0, 0.012)))
    else:
        tgt['root'] = plant(arm, body, spec)
    P.apply(arm, tgt)
    cols, extras = supports(arm, body, tgt)
    if spec.get('mount'):
        extras['mount'] = spec['mount']
    for pr in spec.get('props', []):
        if pr in COLLIDING:
            o = prop(pr, arm, k)[0]
            o.modifiers.new('Collision', 'COLLISION')
            o.collision.thickness_outer = 0.006
            o.collision.cloth_friction = 10
    sand = sandals_for(arm, body) if spec.get('sandals', True) else None
    blanket = spec.get('blanket') and mantle is not None
    redrape = spec.get('redrape') and mantle is not None
    cl = []
    if tunic:
        cl.append((tunic, G.group_verts(tunic, 'belt', 'shoulder')))
    if mantle and not blanket and not redrape:
        cl.append((mantle, G.group_verts(mantle, 'shoulder', 'head', 'end', 'chest')))
    if spec is base or pname == arm['dressed_pose']:
        settled = []
        for o, _ in cl:
            settled.append(o)
        P.apply(arm, base)
    else:
        settled = G.dress_pose(arm, body, cl, base, tgt)
    if redrape:
        # Lifted onto the donkey, a mantle carried up with him slides off the head: it is put on afresh as he sits.
        if arm.animation_data:
            arm.animation_data_clear()
        P.apply(arm, tgt)
        for o in settled:
            if not o.modifiers.get('Collision'):
                o.modifiers.new('Collision', 'COLLISION')
                o.collision.thickness_outer = 0.012
                o.collision.use_culling = False
        for o in (tunic,):
            if o and o.modifiers.get('cloth'):
                o.modifiers.remove(o.modifiers['cloth'])
        from cast import cut
        m = G.hood_drop(arm, body, settled, k, dict(cut(fig)['mantle'], forward=0.05 if fig.get('hood') else 0.0))
        settled.append(m)
        bpy.data.objects.remove(mantle)
    if blanket:
        # The figure holds its pose while the blanket falls (the solver replays the frames from 1).
        if arm.animation_data:
            arm.animation_data_clear()
        P.apply(arm, tgt)
        settled.append(cover(arm, body, settled, mantle, spec['blanket'], k))
        bpy.data.objects.remove(mantle)
    bpy.context.view_layer.update()
    return arm, body, settled, sand, extras, k


def corners(m):
    nu, nv = m['nu'], m['nv']
    return [0, nu - 1, (nv - 1) * nu, nv * nu - 1]


def tuck(b, body, cloth, k, gap=0.008, reach=0.035):
    """Body points standing out through the clothes, or too close under them (a donor's shirt or shorts, a shoulder
    blade), are moved in under the cloth along their normal. Hands, forearms and the head are left as they are."""
    if not cloth:
        return
    V, F = [], []
    for o in cloth:
        n = len(V)
        V += [o.matrix_world @ v.co for v in o.data.vertices]
        F += [[n + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(V, F)
    skip = np.zeros(len(b.data.vertices), bool)
    src = b if len(b.vertex_groups) else body
    gi = {g.index for g in src.vertex_groups if any(s_ in g.name for s_ in ('Hand', 'Finger', 'Forearm', 'Head', 'Eye', 'Jaw'))}
    for v in src.data.vertices:
        if v.index < len(skip) and sum(g.weight for g in v.groups if g.group in gi) > 0.3:
            skip[v.index] = True
    parts = [s_.material['part'] for s_ in b.material_slots]
    mw = b.matrix_world
    hair = np.zeros(len(skip), bool)
    for p in b.data.polygons:
        if parts[p.material_index] == 'hair':
            hair[list(p.vertices)] = True
    # The close-cut hair under a mantle over the head goes in under it too; the face never moves.
    skip &= ~hair
    # The face never moves; the back of the head and the neck may go in under a mantle over the head.
    hc = None
    for o in (body,):
        a_ = next((m.object for m in o.modifiers if m.type == 'ARMATURE'), None)
        if a_ is not None:
            hc = a_.matrix_world @ a_.pose.bones[P.P(a_) + 'Head'].head
    for p in b.data.polygons:
        if parts[p.material_index] == 'head':
            for i in p.vertices:
                if hc is None or (mw @ b.data.vertices[i].co).y < hc.y + 0.01 * k:
                    skip[i] = True
    mw = b.matrix_world
    inv = mw.inverted()
    nm = mw.to_3x3().inverted().transposed()
    moved = 0
    for v in b.data.vertices:
        if skip[v.index]:
            continue
        p = mw @ v.co
        n = (nm @ v.normal).normalized()
        loc, _, _, d = tree.find_nearest(p, reach * k)
        if loc is None:
            continue
        out = (loc - p).dot(n)
        side = ((loc - p) - n * out).length
        if out < gap * k and side < 0.02 * k:
            v.co = inv @ (p + n * (out - gap * k))
            moved += 1
    b.data.update()
    print('TUCK', moved, flush=True)


def sink_scalp(b, hood, hc, k, gap=0.006):
    """Under a mantle over the head, the crown and the back of the head go in just under it: the mantle lies close
    there and the solver leaves the skull poking through at the top. The face is never moved."""
    from mathutils.bvhtree import BVHTree
    V, F = [], []
    for r in hood:
        o = len(V)
        V += [r.matrix_world @ v.co for v in r.data.vertices]
        F += [[o + i for i in p.vertices] for p in r.data.polygons]
    mt = BVHTree.FromPolygons(V, F)
    c = hc + Vector((0, 0.02 * k, 0.1 * k))
    mw, inv = b.matrix_world, b.matrix_world.inverted()
    n = 0
    for v in b.data.vertices:
        p = mw @ v.co
        if not (p.z > hc.z + 0.13 * k or (p.y > hc.y + 0.01 * k and p.z > hc.z - 0.02 * k)):
            continue
        if (p - c).length > 0.16 * k:
            continue
        m, mn, _, _ = mt.find_nearest(p, 0.05 * k)
        if m is None:
            continue
        if (m - c).dot(mn) < 0:
            mn = -mn
        h = (p - m).dot(mn)
        if h > -gap * k and (p - m - mn * h).length < 0.015 * k:
            v.co = inv @ (p - mn * (h + gap * k))
            n += 1
    b.data.update()
    print('SCALP', n, flush=True)


def finish(fid, pname, arm, body, settled, sand, extras, k):
    """Joins everything into one mesh with the atlas: the cloth rebuilt as an even grid with soft folds and a rim,
    the body culled where the clothes hide it, within the triangle budget."""
    spec = POSES[pname]
    keep = []
    if spec.get('eyes_closed'):
        for s_ in ('L', 'R'):
            pb = arm.pose.bones.get(P.P(arm) + f'{s_}EyeBlinkTop')
            if pb:
                pb.location = (0, 0.75, 0)
        bpy.context.view_layer.update()
    b = G.freeze(body, 'f_body')
    for s_ in body.material_slots:
        b.data.materials.append(s_.material)
    cloth = [o for o in settled]
    pr_objs = []
    for pr in spec.get('props', []):
        for o in prop(pr, arm, k):
            if o.name.startswith('mantle_g'):
                cloth.append(o)
            else:
                pr_objs.append(o)
    # Things worn, found on the simulated cloth.
    small = []
    tun = next((o for o in cloth if o.name.startswith('tunic')), None)
    if tun is not None and not spec.get('nobelt') and 'belt' in tun.vertex_groups:
        gi = tun.vertex_groups['belt'].index
        pts = np.array([(tun.matrix_world @ v.co)[:] for v in tun.data.vertices if any(g.group == gi and g.weight > 0.5 for g in v.groups)])
        if len(pts) > 8:
            small.append(mesh_from_part('girdle', kit.girdle(pts, pts.mean(0), 0.0065 * k), None, SWATCH.index('cord')))
    man = next((o for o in cloth if o.name.startswith('mantle')), None)
    if man is not None and man.get('nu'):
        co = np.array([(man.matrix_world @ v.co)[:] for v in man.data.vertices])
        cs = corners(man)
        small.append(mesh_from_part('tassels', kit.tassels(co[cs], [np.array([0, 0, -1.0])] * 4, 0.075 * k, 0.0055 * k, 0.0035 * k), None, SWATCH.index('tassel')))
    if sand is not None:
        small.append(G.freeze(sand, 'f_sandals'))
    small += pr_objs
    tuck(b, body, cloth, k)
    # The body: hidden parts go, then the head and body share what the clothes leave.
    tree = BVHTree.FromPolygons([b.matrix_world @ v.co for v in b.data.vertices], [list(p.vertices) for p in b.data.polygons])
    cull_hidden(b, cloth)
    hair = lambda u, v: (0.5 + (SWATCH.index('hair') + 0.1 + 0.8 * (u % 1)) / 16, 0.004 + 0.054 * (v % 1))
    set_uv(b, lambda part, u, v: (u * 0.5, 0.5 + v * 0.5) if part == 'head' else hair(u, v) if part == 'hair' else (0.5 + u * 0.5, 0.5 + v * 0.5))
    if tris(b) > BODY_MAX:
        # Only the body below the head gives way: faces stay as Rocketbox made them.
        parts = [s_.material['part'] for s_ in b.material_slots]
        g = b.vertex_groups.new(name='dec')
        g.add([i for p in b.data.polygons if parts[p.material_index] == 'body' for i in p.vertices], 1.0, 'REPLACE')
        d = b.modifiers.new('dec', 'DECIMATE')
        nb = sum(len(p.vertices) - 2 for p in b.data.polygons if parts[p.material_index] == 'body')
        # The ratio counts the whole mesh; only the body's faces can go, and never more than half of them.
        d.ratio = max(BODY_MAX, tris(b) - nb // 2) / tris(b)
        d.vertex_group = 'dec'
        d.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = b
        bpy.ops.object.modifier_apply(modifier='dec')
    n_small = sum(tris(o) for o in small)
    budget = NEAR - tris(b) - n_small - RIM
    area = sum(sum(p.area for p in o.data.polygons) * o.matrix_world.to_scale()[0] ** 2 for o in cloth)
    spacing = max(math.sqrt(2 * area / max(budget, 800)), 0.032 * k) if cloth else 0.05
    # The cloth, rebuilt clean.
    clean = []
    for o in cloth:
        for _ in range(4):
            hc = arm.matrix_world @ arm.pose.bones[P.P(arm) + 'Head'].head
            calm = ((hc.x, hc.y, hc.z + 0.09 * k), 0.15 * k) if o.name.startswith('mantle') else None
            r = G.resample(o, spacing, calm)
            if tris(r) <= budget * (tris(r) and 1) or len(cloth) > 1:
                break
        G.push_clear(r, tree, 0.004 * k, 0.05 * k)
        if r.name.startswith('tunic'):
            set_uv(r, lambda part, u, v: (u * 0.5, (0.25 if part == 'tunic_back' else 0.0) + v * 0.25))
        else:
            set_uv(r, lambda part, u, v: (0.5 + u * 0.5, 0.0625 + (1 - v) * 0.4375))
        clean.append(r)
    ctun = next((r for r in clean if r.name.startswith('tunic')), None)
    if ctun is not None:
        for r in clean:
            if r.name.startswith('mantle'):
                G.layer(r, ctun, tree, 0.012 * k, 0.1 * k)
    # The body once more under the finished cloth, and what that now hides goes.
    tuck(b, body, clean, k, gap=0.006)
    hood = [r for r in clean if r.name.startswith('mantle')]
    if hood:
        sink_scalp(b, hood, arm.matrix_world @ arm.pose.bones[P.P(arm) + 'Head'].head, k)
    cull_hidden(b, clean)
    for r in clean:
        G.rim(r, 0.0035 * k)
    keep = [b] + clean + small
    if os.environ.get('PEOPLE_DEBUG_BLEND'):
        bpy.ops.wm.save_as_mainfile(filepath=os.environ['PEOPLE_DEBUG_BLEND'], copy=True)
    # One mesh, in world space.
    for o in keep:
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        o.data.materials.clear()
        uvl = o.data.uv_layers
        act = uvl.active
        for l in [l for l in uvl if l != act]:
            uvl.remove(l)
        uvl.active.name = 'UVMap'
    bpy.ops.object.select_all(action='DESELECT')
    for o in keep:
        o.select_set(True)
        o.modifiers.clear()
    bpy.context.view_layer.objects.active = keep[0]
    bpy.ops.object.join()
    f = keep[0]
    f.name = f'{fid}__{pname}'
    for p in f.data.polygons:
        p.use_smooth = True
    f['hands'] = [list((arm.matrix_world @ (arm.pose.bones[P.P(arm) + f'{s_} Hand'].head + arm.pose.bones[P.P(arm) + f'{s_} Finger2'].head) / 2)[:]) for s_ in ('L', 'R')]
    for g in list(f.vertex_groups):
        f.vertex_groups.remove(g)
    print('PARTS', fid, pname, 'body', tris(b), 'small', n_small, 'spacing', round(spacing / k, 3), 'total', tris(f), flush=True)
    return f


def box(x0, x1, y0, y1, z0, z1):
    V = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    F = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return np.array(V), F


def pillow(cx, cy, w, d, h, n=10):
    """A stuffed leather cushion (the stern's ballast bag): rounded box, flat underneath."""
    V, F = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            u, v = i / n * 2 - 1, j / n * 2 - 1
            r = max(abs(u), abs(v))
            bulge = (1 - u * u) ** 0.35 * (1 - v * v) ** 0.35
            V.append((cx + u * w / 2, cy + v * d / 2, h * bulge))
    for j in range(n):
        for i in range(n):
            F.append((j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i))
    base = len(V)
    for j in range(n + 1):
        for i in range(n + 1):
            u, v = i / n * 2 - 1, j / n * 2 - 1
            V.append((cx + u * w / 2, cy + v * d / 2, 0.0))
    for j in range(n):
        for i in range(n):
            F.append(tuple(base + q for q in ((j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1, j * (n + 1) + i)))
    return np.array(V), F


def prop(name, arm, k):
    W = arm.matrix_world
    pb = arm.pose.bones
    pre = P.P(arm)
    hand = lambda s: W @ pb[pre + f'{s} Hand'].head
    fing = lambda s: W @ pb[pre + f'{s} Finger2'].head
    if name.startswith('palm'):
        s = 'R' if name.endswith('R') or name == 'palm' else 'L'
        grip = (hand(s) + fing(s)) / 2
        d = (fing(s) - hand(s)).normalized()
        up_ = Vector((0, 0, 1))
        return [mesh_from_part('palm', kit.palm(grip, up_ * 0.9 + d * 0.3, (1, 0, 0), 1.05 * k), None, SWATCH.index('palm'))]
    if name == 'table':
        hs = [hand('L'), hand('R')]
        top = min(h.z for h in hs) - 0.035
        c = (hs[0] + hs[1]) / 2
        w, d = 1.0 * k, 0.6 * k
        cy = c.y - d / 2 + 0.12
        part = kit.Part('wood')
        for (x0, x1, y0, y1, z0, z1) in [(-w / 2, w / 2, -d / 2, d / 2, top - 0.035, top)] + \
                [(sx * (w / 2 - 0.06) - 0.03, sx * (w / 2 - 0.06) + 0.03, sy * (d / 2 - 0.06) - 0.03, sy * (d / 2 - 0.06) + 0.03, 0, top - 0.035) for sx in (-1, 1) for sy in (-1, 1)]:
            part.add(*box(x0 + c.x, x1 + c.x, y0 + cy, y1 + cy, z0, z1))
        return [mesh_from_part('table', part, None, SWATCH.index('wood'))]
    if name == 'cushion':
        if obj('cushion'):
            return [obj('cushion')]
        co = evaluated_points(obj(arm['figure']))
        hd = W @ pb[pre + 'Head'].head
        near = co[np.linalg.norm(co - np.array(hd[:]), axis=1) < 0.14 * k]
        top = near[:, 2].min() + 0.01
        part = kit.Part('leather')
        part.add(*pillow(hd.x + 0.04, hd.y - 0.02, 0.56 * k, 0.36 * k, top))
        o = mesh_from_part('cushion', part, None, SWATCH.index('leather'))
        # Leather grain across the cushion, not one flat colour per face.
        cu = 0.5 + (SWATCH.index('leather') + 0.5) / 16
        for p_ in o.data.polygons:
            for li in p_.loop_indices:
                v_ = o.data.vertices[o.data.loops[li].vertex_index].co
                o.data.uv_layers.active.data[li].uv = (cu + ((v_.x + v_.z) / (0.5 * k) % 1 - 0.5) * 0.05,
                                                        0.03125 + ((v_.y + v_.z) / (0.5 * k) % 1 - 0.5) * 0.05)
        return [o]
    if name == 'mantle_ground':
        hs = [hand('L'), hand('R')]
        c = (hs[0] + hs[1]) / 2
        L, Wd = 2.6 * k, 1.05 * k
        y0 = c.y - 0.05
        st = lambda s_, t_: ((t_ - 0.5) * Wd + c.x, y0 - s_ * L * 0.92, 0.05 + 0.5 * max(0.0, 0.25 - s_) * 4 * (c.z - 0.1) * 0.5)
        nu, nv = round(L / 0.03) + 1, round(Wd / 0.03) + 1
        held = [(j, 0) for j in (round(nv * 0.15), round(nv * 0.15) + 1, nv - 2 - round(nv * 0.15), nv - 1 - round(nv * 0.15))]
        mv = {(j, i): (hs[0] if j > nv / 2 else hs[1]) + Vector((0, -0.02, -0.04)) for j, i in held}
        m = G.drape('mantle_g', L, Wd, st, {'hands': held}, [('hands', [(15, {ji: tuple(p) for ji, p in mv.items()})])], frames=80, selfcol=True)
        return [m]
    if name == 'bowl':
        grip = (hand('R') + fing('R')) / 2
        return [mesh_from_part('bowl', kit.bowl(grip + Vector((0, 0, -0.03)), (0, 0, 1), 0.085 * k, 0.055 * k), None, SWATCH.index('wood'))]
    return []


def atlas_material(f, fid, ao=True):
    img = bpy.data.images.load(str(WORK / f'{fid}-atlas.png'))
    m = bpy.data.materials.new(f.name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.88
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    m.use_backface_culling = False
    f.data.materials.clear()
    f.data.materials.append(m)
    return m, t, img


def bake_ao(f, fid, size=1024):
    """Ambient occlusion baked into the atlas (folds, armpits, the inside of the hood), so the cloth reads in VR light."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 48
    sc.cycles.device = 'CPU'
    for o in bpy.data.objects:
        if o.type == 'MESH' and o is not f:
            o.hide_render = True
    m, t, img = atlas_material(f, fid)
    ao = bpy.data.images.new('ao', size, size, float_buffer=False)
    ao.generated_color = (1, 1, 1, 1)
    n = m.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = ao
    m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    f.select_set(True)
    bpy.context.view_layer.objects.active = f
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.cycles.bake_type = 'AO'
    sc.render.bake.margin = 6
    sc.world.light_settings.distance = 0.35
    bpy.ops.object.bake(type='AO')
    a1 = np.array(ao.pixels[:]).reshape(size, size, 4)[..., 0]
    # Cloth is seen from both sides and its normals point either way: bake again flipped, keep the lighter.
    f.data.flip_normals()
    bpy.ops.object.bake(type='AO')
    f.data.flip_normals()
    a = np.maximum(a1, np.array(ao.pixels[:]).reshape(size, size, 4)[..., 0])
    base = np.array(img.pixels[:]).reshape(img.size[1], img.size[0], 4)
    if base.shape[0] != size:
        raise RuntimeError('atlas size')
    aa = np.clip(0.32 + 0.68 * a ** 0.85, 0, 1)
    aa[size // 2:, :] = np.clip(0.55 + 0.45 * a[size // 2:, :], 0, 1)       # skin: softer
    # Swatches (small worn things share pixels): no AO.
    aa[:64, 512:] = 1.0
    out = base.copy()
    out[..., :3] = base[..., :3] * aa[..., None]
    res = bpy.data.images.new(f.name + '-tex', size, size)
    res.pixels[:] = out.ravel()
    res.filepath_raw = str(WORK / f'{f.name}.png')
    res.file_format = 'PNG'
    res.save()
    t.image = res
    m.node_tree.nodes.remove(n)
    return m, res


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def decimate_to(o, target):
    n = tris(o)
    if n <= target:
        return
    if o.get('nu') or o.name.startswith('tunic'):
        # Cloth made on a grid: halve the grid first, which keeps its edges clean.
        while tris(o) > target * 1.6:
            before = tris(o)
            d = o.modifiers.new('un', 'DECIMATE')
            d.decimate_type = 'UNSUBDIV'
            d.iterations = 1
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='un')
            if tris(o) > before * 0.8:
                break
        n = tris(o)
        if n <= target:
            return
    d = o.modifiers.new('dec', 'DECIMATE')
    d.ratio = target / n * 0.985
    d.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='dec')


def place(f, k, extras, spec):
    """To real size, origin on what the figure rests on (between the feet when standing), facing -Y (glTF +Z)."""
    co = np.array([v.co[:] for v in f.data.vertices]) @ np.array(f.matrix_world)[:3, :3].T + np.array(f.matrix_world)[:3, 3]
    if spec.get('mount'):
        ox = oy = oz = 0.0
    elif 'seat' in extras:
        ox, oy, oz = extras['seat']
    elif spec.get('origin') == 'pelvis':
        ox, oy = co[:, 0].mean(), co[:, 1].mean()
        oz = co[:, 2].min()
    else:
        low = co[co[:, 2] < co[:, 2].min() + 0.03]
        ox, oy, oz = low[:, 0].mean(), low[:, 1].mean(), co[:, 2].min()
    f.data.transform(Matrix.Translation((-ox, -oy, -oz)))
    f.data.transform(Matrix.Scale(1.0 / k, 4))
    f.matrix_world = Matrix.Identity(4)
    floor = (co[:, 2].min() - oz) / k
    hands = [[round((h[0] - ox) / k, 3), round((h[2] - oz) / k, 3), round(-(h[1] - oy) / k, 3)] for h in f.get('hands', [])]
    return dict(hands=hands, floor=round(floor, 3), height=round((co[:, 2].max() - co[:, 2].min()) / k, 3))


def export_glb(f, path):
    bpy.ops.object.select_all(action='DESELECT')
    f.select_set(True)
    bpy.context.view_layer.objects.active = f
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_animations=False, export_skins=False, export_morph=False,
                              export_image_format='JPEG', export_image_quality=90, export_draco_mesh_compression_enable=True,
                              export_draco_mesh_compression_level=6, export_draco_position_quantization=14,
                              export_draco_normal_quantization=10, export_draco_texcoord_quantization=12,
                              export_materials='EXPORT', export_extras=False)


def previews(f, name, mount=None):
    """Front, side, back, and a 3/4 view from 2 m at eye height (1.6 m), the figure at real size."""
    PREVIEW.mkdir(parents=True, exist_ok=True)
    look.setup()
    for o in bpy.data.objects:
        if o.type == 'MESH' and o is not f:
            o.hide_render = o.name != 'floor'
    if mount:
        r = bpy.data.objects.get(f'{mount}_rig')
        if r:
            r.modifiers.clear()
            r.matrix_world = Matrix.Identity(4)
            r.hide_render = False
    co = np.array([v.co[:] for v in f.data.vertices])
    floor = bpy.data.objects['floor']
    floor.location.z = co[:, 2].min() if not mount else 0.0
    h = co[:, 2].max() - co[:, 2].min()
    c = (co.max(0) + co.min(0)) / 2
    look.shoot(str(PREVIEW / name), tuple(c), max(h, np.ptp(co[:, 0]), np.ptp(co[:, 1])) * 1.05, views=((0, 'front'), (90, 'side'), (180, 'back')))
    a = math.radians(35)
    base = floor.location.z
    eye = (c[0] + 2.0 * math.sin(a), c[1] - 2.0 * math.cos(a), base + 1.6)
    look.shoot_at(str(PREVIEW / f'{name}_34.png'), eye, (c[0], c[1], max(c[2], base + 0.5)))


def run(fid, pname):
    arm, body, settled, sand, extras, k = build(fid, pname)
    f = finish(fid, pname, arm, body, settled, sand, extras, k)
    # Budget: the clothes give way first.
    decimate_to(f, NEAR)
    info = place(f, k, extras, POSES[pname])
    m, tex = bake_ao(f, fid)
    OUT.mkdir(exist_ok=True)
    near = OUT / f'{f.name}.glb'
    export_glb(f, near)
    n_near = tris(f)
    previews(f, f.name, POSES[pname].get('mount'))
    # Far copy for crowds.
    lo = f.copy()
    lo.data = f.data.copy()
    lo.name = f.name + '.lo'
    bpy.context.collection.objects.link(lo)
    decimate_to(lo, FAR)
    small = tex.copy()
    small.scale(512, 512)
    lo.data.materials[0] = m.copy()
    lo.data.materials[0].node_tree.nodes['Image Texture'].image = small
    export_glb(lo, OUT / f'{f.name}.lo.glb')
    entry = dict(file=near.name, lo=f'{f.name}.lo.glb', figure=fid, pose=pname, triangles=n_near, lo_triangles=tris(lo),
                 **{k_: v for k_, v in info.items()}, extras=dict(POSES[pname].get('extras', {})))
    if 'seat' in extras:
        entry['extras']['surfaceHeight'] = round(-info['floor'], 3)
    mt = POSES[pname].get('mount')
    if mt:
        entry['extras']['mount'] = mt + '__stand'
        entry['extras']['alignment'] = 'origin and heading are those of ' + mt + '__stand: place both at the same point'
    (WORK / f'{f.name}.json').write_text(json.dumps(entry))
    print('EXPORTED', f.name, n_near, tris(lo), flush=True)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    for pn in a[1:]:
        run(a[0], pn)

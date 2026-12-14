"""Carter 22 and 29, the two guardian statues of Tutankhamun at the Burial Chamber door, as GLB.

    /opt/homebrew/bin/blender -b -P assets-src/tut/statues/build.py

Writes apps/tut/public/models/statues.glb (Draco) in room coordinates (Blender +X east, +Y north, +Z up, origin the
Antechamber's inner SW corner at floor level). Every size and where it comes from is in spec.md.

The figure is BodyParts3D's skin (DBCLS, CC BY 4.0; see spec.md), posed with an armature on BodyParts3D's own
skeleton (pose.py), slimmed and scaled to the cards, then dressed: headcloth, collar, pectoral, armlets, kilt with
its projecting apron, sandals, mace and staff, on a black base.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pose as rig  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, '../../..'))
OUT = os.path.join(REPO, 'apps/tut/public/models/statues.glb')
CACHE = os.environ.get('STATUES_CACHE', '/tmp/statues-posed.blend')

# ------------------------------------------------------------------------------------------------ numbers (spec.md)
POSE = dict(stride_deg=13.5, thigh_add=2, r_add=-3, r_flex=3, r_inrot=-60, r_elbow=0, r_pron=-30, r_wrist=0,
            l_add=8, l_flex=20, l_elbow=100, l_pron=-90, l_wrist=0, curl=[75, 95, 60], thumb=[15, 30, 30])
STATUES = {
    # card 22: base 99 x 33.5 x 16.5, figure 173.2, shoulders 45, kilt spread 55, staff ~169 (splice at 161), nemes
    'statue22': dict(card=22, base=(0.99, 0.335, 0.165), H=1.732, shoulders=0.45, kilt=0.55, staff=1.69, splice=1.61,
                     cloth='nemes', base_e=(2.51, 3.50), base_n=7.615, faces=-1),
    # card 29: base 99 x 34 x 17, figure 173, shoulders 47, kilt spread 54, staff 168, khat
    'statue29': dict(card=29, base=(0.99, 0.34, 0.17), H=1.73, shoulders=0.47, kilt=0.54, staff=1.68, splice=None,
                     cloth='khat', base_e=(0.34, 1.33), base_n=7.54, faces=+1),
}
TURN_OUT = 9.0       # deg, each figure turned towards the room on its square base (card 29-3); fitted on Burton 021
HEEL_BACK = 0.06     # back heel from the back end of the base (guess)
SANDAL = 0.012       # sole thickness
STAFF_R = 0.010      # 2 cm (cards)
STAFF_OUT = 0.07     # the staff foot stands on the floor this far beyond the base's front end (Burton 021)
MACE = dict(back=0.05, front=0.30, r=0.011, head_len=0.085, head_r=0.032, tilt=0)  # guess, see spec.md
COLLAR = dict(front=0.235, side=0.185, back=0.17)  # reach from the jugular notch (Burton 021, scaled)
ARMLET = dict(at=0.15, w=0.036)                   # below the shoulder joint, width (Burton 021)
EYE_C = (0.0298, -0.0504, 1.5962)  # BodyParts3D left sclera centre (FJ1317), m, rest frame
EYE_R = 0.0132
BROWS = 'FJ2812'


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def obj_from_bm(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def verts_np(ob):
    a = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def set_verts(ob, v):
    ob.data.vertices.foreach_set('co', v.reshape(-1))
    ob.data.update()


def apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------------------------------------ 1. posed body
def posed_body():
    """BodyParts3D skin, posed. Returns (body object, landmarks dict). Cached between runs."""
    if os.path.exists(CACHE) and os.environ.get('STATUES_REPOSE') != '1':
        bpy.ops.wm.open_mainfile(filepath=CACHE)
        body = bpy.data.objects['body']
        return body, {k: (Vector(v) if k != 'brows' else v) for k, v in json.loads(body['landmarks']).items()}
    reset()
    objs = rig._import_glb(rig.MODELS + '/body-skin.glb')
    body = [o for o in objs if o.name.startswith('FJ2810')][0]
    lips = [o for o in objs if o.name.startswith('FJ2814')][0]
    brows = [o for o in objs if o.name.startswith(BROWS)][0]
    brow_pts = [tuple(brows.matrix_world @ v.co) for v in brows.data.vertices]
    for o in objs:
        if o not in (body, lips):
            bpy.data.objects.remove(o, do_unlink=True)
    for o in (body, lips):
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    body.name = 'body'
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(body.data)
    bm.free()
    J = rig.joints()
    arm, J = rig.build_armature(J, 1.719)
    for o in (body, arm):
        o.scale = (10, 10, 10)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (body, arm):
        o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')  # bone heat; it needs the ×10 scale to converge
    rig.pose(arm, POSE)
    L = {}
    for pb in arm.pose.bones:
        L[pb.name + ':h'] = list((arm.matrix_world @ pb.head) / 10)
        L[pb.name + ':t'] = list((arm.matrix_world @ pb.tail) / 10)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.modifier_apply(modifier=body.modifiers[0].name)
    bpy.data.objects.remove(arm, do_unlink=True)
    body.scale = (0.1, 0.1, 0.1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    # the lips: the head is not posed, so they join as they are, with the head's weight
    vg = lips.vertex_groups.new(name='head')
    vg.add(list(range(len(lips.data.vertices))), 1.0, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT')
    lips.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    L['brows'] = brow_pts
    body['landmarks'] = json.dumps(L)
    bpy.ops.wm.save_as_mainfile(filepath=CACHE)
    return body, {k: Vector(v) if k != 'brows' else v for k, v in L.items()}


def dominant_groups(ob):
    """Per vertex: name of the group with the largest weight, and the summed arm weight."""
    names = {g.index: g.name for g in ob.vertex_groups}
    dom = []
    armw = np.zeros(len(ob.data.vertices))
    for v in ob.data.vertices:
        best, bw = None, -1
        for g in v.groups:
            n = names[g.group]
            if g.weight > bw:
                best, bw = n, g.weight
            if n.split('.')[0] in ('upper', 'fore1', 'fore2', 'hand') or n[:-2].rstrip('012') in (
                    'index', 'middle', 'ring', 'little', 'thumb'):
                armw[v.index] += g.weight
        dom.append(best or 'pelvis')
    return np.array(dom), np.clip(armw, 0, 1)


# ------------------------------------------------------------------------------------------------ 2. fit to the card
class Fit:
    """The body's map from posed BodyParts3D to the statue: ground, slim, scale. Applies to landmarks too."""

    def __init__(self, v, L, armw, S):
        feet = v[v[:, 2] < 0.05]
        self.z0 = feet[:, 2].min()
        self.y0 = 0.5 * (L['thigh.L:h'].y + L['thigh.R:h'].y)
        self.neck = L['neck:h'].z      # C7
        self.chin = L['neck:t'].z      # C2, about the jaw
        # shoulder breadth: the hanging right arm's outer edge, both sides alike
        band = v[(v[:, 2] > 1.26) & (v[:, 2] < 1.36)]
        bideltoid = 2 * abs(band[:, 0].min())
        self.kx = S['shoulders'] / bideltoid
        self.ky = 0.90
        self.bideltoid = bideltoid
        top = v[:, 2].max()
        self.s = 1.0
        self.armw_ref = armw
        crown = self.slim(np.array([[0, 0, top]]), np.zeros(1))[0, 2]
        # the headcloth adds CLOTH_TOP over the scalp; sandals lift the sole
        self.s = (S['H'] - CLOTH_TOP - SANDAL) / (crown - 0)

    def slim(self, p, armw):
        p = p.copy()
        p[:, 2] -= self.z0
        t = smoothstep(self.chin - self.z0, self.neck - self.z0, p[:, 2])  # 1 below the neck, 0 at the jaw
        kx = 1 - (1 - self.kx) * t
        ky = 1 - (1 - self.ky) * t * (1 - armw)
        p[:, 0] *= kx
        p[:, 1] = self.y0 + (p[:, 1] - self.y0) * ky
        p *= self.s
        p[:, 2] += SANDAL
        return p

    def pt(self, q, arm=0.0):
        return Vector(self.slim(np.array([list(q)]), np.array([arm]))[0])


CLOTH_TOP = 0.012


# ------------------------------------------------------------------------------------------------ helpers: shells
def shell_from_faces(body, face_mask, offset, thick, name, smooth=0):
    """Copy the masked body faces, push them out along the normals by offset(v, n) and give them thickness."""
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.faces.ensure_lookup_table()
    kill = [f for f in bm.faces if not face_mask[f.index]]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    if smooth:
        for _ in range(smooth):
            bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    P = np.array([v.co for v in bm.verts])
    N = np.array([v.normal for v in bm.verts])
    d = offset(P, N)
    for v, p, n, dd in zip(bm.verts, P, N, d):
        v.co = Vector(p + n * dd)
    ob = obj_from_bm(name, bm)
    if thick:
        m = ob.modifiers.new('s', 'SOLIDIFY')
        m.thickness = thick
        m.offset = -1
        m.use_even_offset = False
        apply_mods(ob)
    return ob


def face_centres(body):
    c = np.empty(len(body.data.polygons) * 3)
    body.data.polygons.foreach_get('center', c)
    return c.reshape(-1, 3)


def face_dom(body, dom):
    out = []
    for p in body.data.polygons:
        out.append(dom[p.vertices[0]])
    return np.array(out)



# ------------------------------------------------------------------------------------------------ helpers: surface grids
def bvh_of(ob):
    from mathutils.bvhtree import BVHTree
    return BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())


def grid_obj(name, P, closed_u=False, thick=0.0, uv=None):
    """Quad grid from P[i][j] (rows i, columns j), optional UVs uv[i][j], solidified inward by thick."""
    bm = bmesh.new()
    V = [[bm.verts.new(tuple(p)) for p in row] for row in P]
    ul = bm.loops.layers.uv.new('UVMap')
    nj = len(P[0])
    for i in range(len(P) - 1):
        for j in range(nj - (0 if closed_u else 1)):
            k = (j + 1) % nj
            f = bm.faces.new((V[i][j], V[i][k], V[i + 1][k], V[i + 1][j]))
            if uv is not None:
                for lp, (a, b) in zip(f.loops, ((i, j), (i, k), (i + 1, k), (i + 1, j))):
                    uu = uv[a][b]
                    if closed_u and b == 0 and j == nj - 1:
                        uu = (uv[a][0][0], uv[a][0][1] + uv[a][nj - 1][1] + (uv[a][1][1] - uv[a][0][1]))
                    lp[ul].uv = uu
    ob = obj_from_bm(name, bm)
    if thick:
        m = ob.modifiers.new('s', 'SOLIDIFY')
        m.thickness = thick
        m.offset = -1
        apply_mods(ob)
    return ob


def band(bvh, c, axis, width, offset, name, seg=18, thick=0.006, rows=2):
    """A ring band round a limb: rays from the bone axis out to the skin, pushed out by offset."""
    axis = Vector(axis).normalized()
    u = axis.orthogonal().normalized()
    w = axis.cross(u)
    P = []
    for t in np.linspace(-width / 2, width / 2, rows):
        pc = Vector(c) + axis * t
        row = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            d = u * math.cos(a) + w * math.sin(a)
            hit = bvh.ray_cast(pc, d, 0.2)
            if hit[0] is None:
                band.miss = getattr(band, 'miss', 0) + 1
            loc = hit[0] if hit[0] is not None else pc + d * 0.04
            row.append(loc + d * offset)
        P.append(row)
    return grid_obj(name, P, closed_u=True, thick=thick)


def on_surface(bvh, p, off):
    loc, n, _, _ = bvh.find_nearest(Vector(p))
    return loc + n * off


# ------------------------------------------------------------------------------------------------ 3. headcloths
def polar(v, cx, cy):
    th = np.arctan2(v[:, 0] - cx, -(v[:, 1] - cy))  # 0 = front (-Y), +pi/2 = the figure's left (+X)
    return th, np.hypot(v[:, 0] - cx, v[:, 1] - cy)


def skull_radius(v, cx, cy, z, nb=48, band=0.007):
    sel = v[np.abs(v[:, 2] - z) < band]
    r = np.full(nb, np.nan)
    if len(sel):
        th, rr = polar(sel, cx, cy)
        b = ((th + np.pi) / (2 * np.pi) * nb).astype(int) % nb
        for i in range(nb):
            if np.any(b == i):
                r[i] = rr[b == i].max()
    ok = ~np.isnan(r)
    if ok.sum() < 3:
        return None
    idx = np.arange(nb)
    r = np.interp(idx, idx[ok], r[ok], period=nb)
    r = 0.25 * np.roll(r, 1) + 0.5 * r + 0.25 * np.roll(r, -1)
    return r


def sample(rb, th):
    nb = len(rb)
    x = (th + np.pi) / (2 * np.pi) * nb - 0.5
    return np.interp(x, np.arange(nb), rb, period=nb)


def headcloth(v_head, H, kind, name):
    """Loft the headcloth ring by ring, from the crown down. H: head landmarks (cx, cy, crown, brow, eye, jaw,
    neck, shoulder). Rings above the brow band are closed; below it they open at the face."""
    cx, cy = H['cx'], H['cy']
    nring = 34
    zs = list(np.arange(H['crown'] - 0.004, H['brow'] + 0.0005, -0.011)) + [H['brow'] + 0.0002, H['brow']]
    if kind == 'khat':
        zs += list(np.linspace(H['brow'] - 0.006, H['jaw'], 9)) + list(np.linspace(H['jaw'] - 0.008, H['bag'], 5))
    else:
        zs += list(np.linspace(H['brow'] - 0.006, H['shoulder'], 16))
    rings = []
    last_rb = None
    r_jaw = None
    rb_neck = skull_radius(v_head, cx, cy, H['bag'])
    for z in zs:
        rb = skull_radius(v_head, cx, cy, z)
        if rb is None:
            rb = last_rb
        last_rb = rb
        if z > H['brow'] + 1e-4:
            th0 = 0.0
        elif kind == 'khat':
            th0 = math.radians(72 + 70 * smoothstep(H['jaw'], H['bag'], z))
        else:
            th0 = math.radians(76 + 6 * smoothstep(H['eye'], H['shoulder'], z))
        ths = np.linspace(th0, 2 * np.pi - th0, nring)
        ths = (ths + np.pi) % (2 * np.pi) - np.pi
        r = sample(rb, ths)
        side = smoothstep(1.3, 1.95, np.abs(ths))  # 0 at the face edge, 1 from the ears round the back
        back = smoothstep(1.7, 2.9, np.abs(ths))
        if kind == 'khat':
            low = smoothstep(H['brow'] + 0.025, H['eye'] - 0.03, z)
            # the bag: full at the sides and back from the temples down (Burton 021), gathered under at the nape
            off = 0.008 + 0.040 * side * low + 0.030 * back * low
            if z >= H['jaw']:
                r = r + off
                r_jaw = r
            else:
                k = smoothstep(H['jaw'], H['bag'], z)
                rn = sample(rb_neck, ths) + 0.006
                r = r_jaw * (1 - k ** 1.5) + rn * k ** 1.5
        else:
            low = smoothstep(H['eye'] + 0.01, H['shoulder'], z)
            off = 0.007 + 0.006 * side
            r = r + off
            # the wings: below the eyes the lappet wings stand away from the head and neck to the shoulders
            if z < H['eye'] + 0.01:
                half = H['wing0'] + (H['wing1'] - H['wing0']) * low   # half-width of the wings at this height
                xw = np.abs(np.sin(ths)) * half
                yb = H['back0'] + (H['back1'] - H['back0']) * low
                yw = -np.cos(ths) * np.where(np.abs(ths) > np.pi / 2, yb, H['front'])
                rw = np.hypot(xw, yw)
                r = (1 - low) * r + low * np.maximum(rw, r)
        pts = np.stack([cx + r * np.sin(ths), cy - r * np.cos(ths), np.full_like(ths, z)], 1)
        rings.append(pts)
    bm = bmesh.new()
    cap = bm.verts.new((cx, cy + 0.005, H['crown'] + CLOTH_TOP))
    prev = [bm.verts.new(p) for p in rings[0]]
    for i in range(nring - 1):
        bm.faces.new((cap, prev[i + 1], prev[i]))
    for ring in rings[1:]:
        cur = [bm.verts.new(p) for p in ring]
        for i in range(nring - 1):
            bm.faces.new((prev[i], prev[i + 1], cur[i + 1], cur[i]))
        prev = cur
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for _ in range(6 if kind == 'khat' else 2):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5,
                              use_axis_x=True, use_axis_y=True, use_axis_z=True)
    ob = obj_from_bm(name, bm)
    m = ob.modifiers.new('s', 'SOLIDIFY')
    m.thickness = 0.006
    m.offset = -1
    apply_mods(ob)
    return ob


def lappet(body_v, x0, x1, z0, z1, gap, name, thick=0.008, n=8):
    """A flat strip lying on the chest (nemes lappets): for each grid point, the body's front surface + gap."""
    bm = bmesh.new()
    grid = []
    for i in range(n + 1):
        z = z1 + (z0 - z1) * i / n
        row = []
        for x in (x0, x1):
            near = body_v[(np.abs(body_v[:, 2] - z) < 0.012) & (np.abs(body_v[:, 0] - x) < 0.02)
                          & (body_v[:, 1] < 0.05)]
            y = near[:, 1].min() - gap if len(near) else (row[-1].co.y if row else grid[-1][len(row)].co.y)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for i in range(n):
        bm.faces.new((grid[i][0], grid[i][1], grid[i + 1][1], grid[i + 1][0]))
    ob = obj_from_bm(name, bm)
    m = ob.modifiers.new('s', 'SOLIDIFY')
    m.thickness = thick
    m.offset = 1
    apply_mods(ob)
    return ob


# ------------------------------------------------------------------------------------------------ 4. kilt
def kilt(v, dom_v, S, K, name):
    """The wrap: rings round the hips and thighs (convex hull + ease), from the belt to the hem.
    The apron: a stiff trapezoid projecting forward, from the belt to the hem, as wide as the card's spread."""
    keep = np.isin(dom_v, ['pelvis', 'spine', 'thigh.L', 'thigh.R'])
    vv = v[keep]
    zs = np.linspace(K['hem'], K['belt'], 14)
    n = 40
    rings = []
    cx, cy = 0.0, K['cy']
    for z in zs:
        sel = vv[np.abs(vv[:, 2] - z) < 0.012]
        th, r = polar(sel, cx, cy)
        nb = n
        b = ((th + np.pi) / (2 * np.pi) * nb).astype(int) % nb
        rb = np.array([r[b == i].max() if np.any(b == i) else np.nan for i in range(nb)])
        ok = ~np.isnan(rb)
        rb = np.interp(np.arange(nb), np.arange(nb)[ok], rb[ok], period=nb)
        for _ in range(3):
            rb = np.maximum(rb, 0.25 * np.roll(rb, 1) + 0.5 * rb + 0.25 * np.roll(rb, -1))
        ease = 0.008 + 0.03 * smoothstep(K['belt'], K['hem'], z)
        rings.append(rb + ease)
    rings = np.array(rings)
    # monotone: the stiff linen never draws in below the hips
    for i in range(len(zs) - 2, -1, -1):
        hip = np.argmax(rings.mean(1))
        if i < hip:
            rings[i] = np.maximum(rings[i], rings[i + 1] * 0.99)
    bm = bmesh.new()
    ths = (np.arange(n) + 0.5) / n * 2 * np.pi - np.pi
    prev = None
    first = None
    for z, rb in zip(zs, rings):
        cur = [bm.verts.new((cx + r * math.sin(t), cy - r * math.cos(t), z)) for t, r in zip(ths, rb)]
        if prev:
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((prev[i], prev[j], cur[j], cur[i]))
        else:
            first = cur
        prev = cur
    ob = obj_from_bm(name, bm)
    m = ob.modifiers.new('s', 'SOLIDIFY')
    m.thickness = 0.008
    m.offset = -1
    apply_mods(ob)
    # the belt: a band a little proud of the wrap
    belt = []
    for z in (K['belt'] - K['belt_h'], K['belt']):
        rb = rings[-1] if z == K['belt'] else np.interp(z, zs, np.arange(len(zs)))
        if not isinstance(rb, np.ndarray):
            i = int(rb)
            rb = rings[i] + (rings[min(i + 1, len(zs) - 1)] - rings[i]) * (rb - i)
        belt.append([(cx + (r + 0.006) * math.sin(t), cy - (r + 0.006) * math.cos(t), z) for t, r in zip(ths, rb)])
    bm = bmesh.new()
    a = [bm.verts.new(p) for p in belt[0]]
    b = [bm.verts.new(p) for p in belt[1]]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bel = obj_from_bm(name + '_belt', bm)
    m = bel.modifiers.new('s', 'SOLIDIFY')
    m.thickness = 0.01
    m.offset = -1
    apply_mods(bel)
    # the apron: convex hull of its corners, then a little rounding of the edges
    front_hem = rings[0][np.argmin(np.abs(ths))]
    yb = cy - rings[-1][np.argmin(np.abs(ths))]    # belt front
    yh = cy - front_hem - K['apron_out']             # hem front
    W = S['kilt'] / 2
    zt, zh = K['belt'] - K['belt_h'], K['hem'] - 0.005
    pts = [(-K['apron_top'] / 2, yb + 0.004, zt), (K['apron_top'] / 2, yb + 0.004, zt),
           (-W, yh, zh), (W, yh, zh), (-W * 0.85, yh + K['apron_depth'], zh), (W * 0.85, yh + K['apron_depth'], zh),
           (-K['apron_top'] / 2 - 0.02, yb + 0.05, zt), (K['apron_top'] / 2 + 0.02, yb + 0.05, zt)]
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.004, segments=1, affect='EDGES')
    ap = obj_from_bm(name + '_apron', bm)
    # the sash down the middle of the apron, with a uraeus each side at the foot, and the leopard heads at the corners
    deco = []
    bm = bmesh.new()
    nrm = Vector((0, yh - yb, zh - zt)).cross(Vector((1, 0, 0))).normalized()
    if nrm.y > 0:
        nrm = -nrm
    for s in (0,):
        p0 = Vector((0, yb, zt))
        p1 = Vector((0, yh, zh))
        w0, w1 = 0.03, 0.045
        q = [p0 + Vector((-w0, 0, 0)) + nrm * 0.003, p0 + Vector((w0, 0, 0)) + nrm * 0.003,
             p1 + Vector((w1, 0, 0)) + nrm * 0.003, p1 + Vector((-w1, 0, 0)) + nrm * 0.003]
        f = bm.faces.new([bm.verts.new(x) for x in q])
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        for v in [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]:
            v.co -= nrm * 0.005
    sash = obj_from_bm(name + '_sash', bm)
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.028,
                                             location=(sx * (W - 0.03), yh + 0.012, zh + 0.025))
        o = bpy.context.active_object
        o.scale = (1, 0.6, 1)
        deco.append(o)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=0.014,
                                             location=(sx * 0.07, yh + 0.006 + (yb - yh) * 0.12, zh + (zt - zh) * 0.12))
        o = bpy.context.active_object
        o.scale = (0.7, 0.6, 1.6)
        deco.append(o)
    return ob, bel, ap, sash, deco


# ------------------------------------------------------------------------------------------------ 5. small parts
def tube(name, a, b, r, seg=10):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=(b - a).length, location=(a + b) / 2)
    o = bpy.context.active_object
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    o.name = name
    return o


def lathe(name, prof, a, b, seg=14):
    """Revolve [(t along a->b in m, radius)] about the line a->b."""
    a, b = Vector(a), Vector(b)
    ax = (b - a).normalized()
    u = ax.orthogonal().normalized()
    w = ax.cross(u)
    bm = bmesh.new()
    rings = []
    for t, r in prof:
        c = a + ax * t
        rings.append([bm.verts.new(c + (u * math.cos(k * 2 * math.pi / seg) + w * math.sin(k * 2 * math.pi / seg)) * r)
                      for k in range(seg)])
    for i in range(len(rings) - 1):
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm)


def uraeus(H, cloth, name):
    """Bronze cobra rising from the brow band: body up the band, the hood spread, the tail back over the crown."""
    cx, cy = H['cx'], H['cy']
    yf = H['brow_front']
    zb = H['brow'] + 0.012
    path = [(cx, yf + 0.002, zb - 0.008), (cx, yf - 0.008, zb + 0.008), (cx, yf - 0.013, zb + 0.026),
            (cx, yf - 0.011, zb + 0.044)]
    parts = []
    for i in range(len(path) - 1):
        parts.append(tube(name + f'_b{i}', path[i], path[i + 1], 0.0055, 8))
    hood = lathe(name + '_hood', [(0, 0.004), (0.010, 0.013), (0.026, 0.012), (0.036, 0.005), (0.040, 0.002)],
                 (cx, yf - 0.008, zb + 0.006), (cx, yf - 0.012, zb + 0.046), 10)
    hv = verts_np(hood)
    hc = hv.mean(0)
    hv[:, 1] = hc[1] + (hv[:, 1] - hc[1]) * 0.35
    set_verts(hood, hv)
    parts.append(hood)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=0.0065, location=(cx, yf - 0.017, zb + 0.047))
    o = bpy.context.active_object
    o.scale = (0.8, 1.3, 0.8)
    parts.append(o)
    # tail: along the top of the headcloth, winding a little, back towards the crown
    bvh = bvh_of(cloth)
    o0 = Vector((cx, cy, H['eye']))
    tail = []
    for k in range(8):
        t = k / 7
        ang = math.radians(28 + 52 * t)
        d = Vector((0.18 * math.sin(t * 7) * (1 - t), -math.cos(ang), math.sin(ang))).normalized()
        hit = bvh.ray_cast(o0 + d * 0.3, -d, 0.3)
        if hit[0] is not None:
            tail.append(hit[0] + hit[1] * 0.003)
    for i in range(len(tail) - 1):
        parts.append(tube(name + f'_t{i}', tail[i], tail[i + 1], 0.0045 * (1 - 0.5 * i / 7), 6))
    return parts


def hull2d(p):
    p = sorted(map(tuple, p))
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for q in p:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], q) <= 0:
            lo.pop()
        lo.append(q)
    for q in reversed(p):
        while len(up) >= 2 and cross(up[-2], up[-1], q) <= 0:
            up.pop()
        up.append(q)
    return np.array(lo[:-1] + up[:-1])


def sole(foot_pts, name, grow=0.008):
    h = hull2d(foot_pts[:, :2])
    c = h.mean(0)
    d = h - c
    h = h + d / np.linalg.norm(d, axis=1, keepdims=True) * grow
    bm = bmesh.new()
    top = [bm.verts.new((x, y, SANDAL)) for x, y in h]
    f = bm.faces.new(top)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z = 0.0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm)


# ------------------------------------------------------------------------------------------------ textures
def tex_collar(path, rows=8):
    """Broad collar: eight rows of beads, the outermost a row of drop pendants. u: across (inner 0 -> outer 1),
    v: round the neck."""
    W, Hh = 256, 64
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(Hh) + 0.5) / Hh
    U, V = np.meshgrid(u, v)
    row = np.minimum((U * rows).astype(int), rows - 1)
    fu = U * rows - row
    beads = np.where(row % 2 == 0, 22, 34)
    fv = (V * beads) % 1.0
    bead = np.sqrt(np.clip(1 - ((fu - 0.5) / 0.48) ** 2, 0, 1)) * np.sqrt(np.clip(1 - ((fv - 0.5) / 0.5) ** 2, 0, 1))
    last = row == rows - 1
    drop = np.sqrt(np.clip(1 - ((fv - 0.5) / (0.45 * (1 - fu * 0.6))) ** 2, 0, 1)) * (fu < 0.95)
    shade = np.where(last, drop, bead)
    gold = np.array([0.80, 0.60, 0.30])
    dark = np.array([0.25, 0.16, 0.06])
    col = dark + (gold - dark) * (0.25 + 0.75 * shade[..., None])
    img = np.concatenate([col, np.ones_like(col[..., :1])], -1)
    return save_png(path, img)


def tex_eye(path):
    """Inlaid eye on an equirectangular sphere map: calcite white, dark glass iris and pupil at the front, red at
    the corners."""
    W, Hh = 128, 64
    lon = ((np.arange(W) + 0.5) / W) * 2 * np.pi - np.pi
    lat = (0.5 - (np.arange(Hh) + 0.5) / Hh) * np.pi
    LO, LA = np.meshgrid(lon, lat)
    # front of the eyeball is lon = 0
    ang = np.arccos(np.clip(np.cos(LA) * np.cos(LO), -1, 1))
    col = np.ones(LO.shape + (3,)) * np.array([0.86, 0.84, 0.78])
    corner = np.exp(-((np.abs(LO) - 0.75) ** 2) / 0.02) * np.exp(-(LA ** 2) / 0.05)
    col = col * (1 - 0.6 * corner[..., None]) + np.array([0.55, 0.12, 0.08]) * 0.6 * corner[..., None]
    col[ang < 0.48] = (0.10, 0.07, 0.05)
    col[ang < 0.22] = (0.01, 0.01, 0.01)
    img = np.concatenate([col, np.ones_like(col[..., :1])], -1)
    return save_png(path, img)


def save_png(path, rgba):
    Hh, W = rgba.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), W, Hh, alpha=True)
    im.pixels.foreach_set(np.flipud(rgba).astype(np.float32).reshape(-1))
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    im.pack()
    return im


# ------------------------------------------------------------------------------------------------ materials
MATS = {
    'resin_black': dict(col=(0.018, 0.016, 0.014), rough=0.22, metal=0.0),
    'gilt': dict(col=(0.80, 0.60, 0.30), rough=0.38, metal=1.0),
    'gilt_dark': dict(col=(0.50, 0.33, 0.13), rough=0.5, metal=1.0),
    'bronze': dict(col=(0.40, 0.26, 0.15), rough=0.45, metal=1.0),
    'statues_eye': dict(col=(1, 1, 1), rough=0.15, metal=0.0, tex='eye'),
    'statues_collar': dict(col=(1, 1, 1), rough=0.40, metal=1.0, tex='collar'),
}


def material(name, images):
    m = bpy.data.materials.get(name)
    if m:
        return m
    spec = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*spec['col'], 1)
    bsdf.inputs['Roughness'].default_value = spec['rough']
    bsdf.inputs['Metallic'].default_value = spec['metal']
    if spec.get('tex'):
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = images[spec['tex']]
        m.node_tree.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    return m


def assign(ob, matname, images):
    ob.data.materials.clear()
    ob.data.materials.append(material(matname, images))


def uv_project(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.01)
    bpy.ops.object.mode_set(mode='OBJECT')


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


# ------------------------------------------------------------------------------------------------ main
def build():
    images = {}
    body0, L0 = posed_body()
    tmpdir = os.environ.get('STATUES_TMP', '/tmp')
    images['collar'] = tex_collar(os.path.join(tmpdir, 'statues_collar.png'))
    images['eye'] = tex_eye(os.path.join(tmpdir, 'statues_eye.png'))
    dom0, armw0 = dominant_groups(body0)
    v_rest = verts_np(body0)
    report = {}
    finals = []
    for key, S in STATUES.items():
        body = body0.copy()
        body.data = body0.data.copy()
        bpy.context.scene.collection.objects.link(body)
        body.name = key + '_flesh'
        F = Fit(v_rest, L0, armw0, S)
        v = F.slim(v_rest, armw0)
        # idealise a little: Egyptian royal statues are smoothed; keep the anatomy
        set_verts(body, v)
        bm = bmesh.new()
        bm.from_mesh(body.data)
        for _ in range(2):
            bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.to_mesh(body.data)
        bm.free()
        v = verts_np(body)
        L = {k: (F.pt(p, 1.0 if k.split('.')[0].split(':')[0].rstrip('012') in (
            'upper', 'fore', 'hand', 'index', 'middle', 'ring', 'little', 'thumb') else 0.0) if k != 'brows' else p)
             for k, p in L0.items()}
        parts = build_dress(body, v, dom0, L, F, S, key, images)
        finals.append((key, S, parts))
        report[key] = dict(bideltoid_bp3d=F.bideltoid, kx=F.kx, scale=F.s)
    bpy.data.objects.remove(body0, do_unlink=True)
    return finals, report


def build_dress(body, v, dom, L, F, S, key, images):
    """Everything worn and held, built over this statue's body. Returns {material: [objects]}."""
    parts = {k: [] for k in MATS}
    fc = face_centres(body)
    fdom = face_dom(body, dom)
    # ---- head landmarks
    head_sel = np.isin(dom, ['head', 'neck'])
    vh = v[head_sel]
    crown = v[:, 2].max()
    eye = F.pt(EYE_C)
    eyeR = F.pt((-EYE_C[0], EYE_C[1], EYE_C[2]))
    cx = 0.0
    top_band = vh[vh[:, 2] > crown - 0.04]
    cy = 0.5 * (vh[:, 1][vh[:, 2] > eye.z].min() + vh[:, 1][vh[:, 2] > eye.z].max())
    brow = eye.z + 0.033
    fr = vh[(np.abs(vh[:, 2] - brow) < 0.004) & (np.abs(vh[:, 0]) < 0.01)]
    H = dict(cx=cx, cy=cy, crown=crown, brow=brow, eye=eye.z, jaw=L['neck:t'].z - (0.03 if S['cloth'] == 'khat' else 0.005),
             bag=L['neck:h'].z + 0.02, shoulder=L['neck:h'].z - 0.015,
             brow_front=fr[:, 1].min() - 0.008, crown_r=0.5 * np.ptp(top_band[:, 1]) + 0.03,
             wing0=0.085, wing1=0.165, back0=0.11, back1=0.085, front=0.02)
    cloth = headcloth(vh, H, S['cloth'], key + '_cloth')
    parts['gilt'].append(cloth)
    if S['cloth'] == 'nemes':
        for sx in (-1, 1):
            torso_v = v[np.isin(dom, ['chest', 'chest2', 'clav.L', 'clav.R', 'spine', 'neck'])]
            parts['gilt'].append(lappet(torso_v, sx * 0.09, sx * 0.15, L['neck:h'].z - 0.16, L['neck:h'].z - 0.02,
                                        0.02, key + f'_lappet{sx}'))
        # the queue down the back
        parts['gilt'].append(lappet_back(v, L, key))
    parts['bronze'].extend(uraeus(H, cloth, key + '_uraeus'))
    # ---- eyes (inlaid), frames and brows
    for c in (eye, eyeR):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=EYE_R * F.s, location=c)
        o = bpy.context.active_object
        o.name = key + '_eye'
        o.rotation_euler = (0, 0, math.radians(-90))  # the UV seam to the back: lon 0 faces -Y
        parts['statues_eye'].append(o)
    mats_face = np.zeros(len(fc), int)  # 0 flesh, 1 gilt (unused now: frames and brows are inlaid pieces)
    for c in (eye, eyeR):
        # the gold frame: round the eye opening, where the lids meet the eyeball
        er = EYE_R * F.s
        d = np.linalg.norm(v - np.array(c), axis=1)
        rim = v[(d < er + 0.0016) & (v[:, 1] < c.y - 0.006)]
        if len(rim) > 8:
            ang = np.arctan2(rim[:, 2] - c.z, rim[:, 0] - c.x)
            nb_ = 20
            loop = []
            for k in range(nb_):
                a0 = -np.pi + 2 * np.pi * k / nb_
                sel = np.abs((ang - a0 + np.pi) % (2 * np.pi) - np.pi) < np.pi / nb_ * 1.5
                if sel.any():
                    q = rim[sel]
                    rr = np.hypot(q[:, 0] - c.x, q[:, 2] - c.z)
                    loop.append(q[rr.argmax()] + np.array([0, -0.0012, 0]))
            loop = np.array(loop)
            for _ in range(2):
                loop = 0.25 * np.roll(loop, 1, 0) + 0.5 * loop + 0.25 * np.roll(loop, -1, 0)
            for k in range(len(loop)):
                parts['gilt'].append(tube(key + '_frame', loop[k], loop[(k + 1) % len(loop)], 0.0018, 6))
            # cosmetic line from the outer corner back towards the temple
            sx = 1 if c.x > 0 else -1
            outer = loop[np.argmax(sx * (loop[:, 0] - c.x))]
            tip = outer + np.array([sx * 0.022, 0.016, -0.001])
            tip = np.array(on_surface(bvh_of(body), tip, 0.0012)) if False else tip
            parts['gilt'].append(tube(key + '_kohl', outer, tip, 0.0016, 6))
    # the brows: inlaid gold bars, arched over the eyes at the height of BodyParts3D's eyebrows
    bvh_b = bvh_of(body)
    brow_pts = F.slim(np.array(L['brows']), np.zeros(len(L['brows'])))
    for c in (eye, eyeR):
        sx = 1 if c.x > 0 else -1
        side = brow_pts[sx * brow_pts[:, 0] > 0.008]
        zb = np.median(side[:, 2])
        pts = []
        for t in np.linspace(0, 1, 8):
            x = sx * (0.011 + 0.042 * t)
            z = zb - 0.002 + 0.006 * math.sin(math.pi * min(t * 1.3, 1)) - 0.006 * max(t - 0.7, 0) / 0.3
            hit = bvh_b.ray_cast(Vector((x, c.y - 0.15, z)), Vector((0, 1, 0)), 0.3)
            if hit[0] is not None:
                pts.append(hit[0] + hit[1] * 0.0012)
        for k in range(len(pts) - 1):
            parts['gilt'].append(tube(key + '_brow', pts[k], pts[k + 1], 0.0026, 6))
    # ---- collar: eight rows, from the base of the neck over the shoulders and the upper chest (Burton 021)
    bvh = bvh_of(body)
    nb = Vector((0, L['neck:h'].y - 0.035, L['neck:h'].z + 0.005))  # jugular notch, about
    inner = 0.062

    def reach(phi):  # 0 = front
        c = math.cos(phi)
        return COLLAR['side'] + (COLLAR['front'] - COLLAR['side']) * max(c, 0) ** 2 - (
            COLLAR['side'] - COLLAR['back']) * max(-c, 0) ** 2

    nphi, nu = 64, 10
    c0 = nb + Vector((0, 0.06, -0.13))
    P, UV = [], []
    for i in range(nu):
        u = i / (nu - 1)
        row, uvr = [], []
        for j in range(nphi):
            phi = 2 * math.pi * j / nphi
            rho = inner + u * (reach(phi) - inner)
            d = Vector((math.sin(phi), -math.cos(phi), -0.55 - 0.4 * u)).normalized()
            T = nb + d * rho
            # a ray from inside the upper chest out through T: its first hit is the torso's own skin
            hit = bvh.ray_cast(c0, (T - c0).normalized(), 0.5)
            if hit[0] is None or hit[0].z > nb.z + 0.03:
                q, n, _, _ = bvh.find_nearest(T)
            else:
                q, n = hit[0], hit[1]
                if n.dot(T - c0) < 0:
                    n = -n
            p = q + n * 0.008
            # nothing of the body may stand proud of the collar (the raised deltoid): push out past the skin
            out = bvh.ray_cast(p + n * 0.06, -n, 0.07)
            if out[0] is not None and (out[0] - (p + n * 0.06)).length < 0.06 - 0.004:
                p = out[0] + n * 0.006
            row.append(p)
            uvr.append((u, j / nphi * 6))
        P.append(row)
        UV.append(uvr)
    collar = grid_obj(key + '_collar', P, closed_u=True, thick=0.009, uv=UV)
    parts['statues_collar'].append(collar)
    th, rh = polar(fc, 0.0, L['neck:h'].y - 0.01)
    d3 = np.linalg.norm(fc - np.array(nb), axis=1)
    reach_f = np.array([reach(t) for t in th])
    collar_mask = (d3 > inner + 0.012) & (d3 < reach_f - 0.015) & np.isin(
        fdom, ['chest', 'chest2', 'neck', 'clav.L', 'clav.R', 'spine'])
    # pectoral: a plaque on the breastbone at the foot of the collar, the scarab on it, three strings above
    pz = nb.z - COLLAR['front'] + 0.005
    chest_y = v[(np.abs(v[:, 0]) < 0.03) & (np.abs(v[:, 2] - pz) < 0.04) & (v[:, 1] < L['neck:h'].y)][:, 1].min()
    P = [[on_surface(bvh, (x, chest_y - 0.01, z), 0.012) for x in np.linspace(-0.03, 0.03, 4)]
         for z in np.linspace(pz + 0.04, pz - 0.035, 5)]
    for row in P:  # flat plaque: one depth per row
        y = min(p.y for p in row)
        for p in row:
            p.y = y
    parts['gilt'].append(grid_obj(key + '_pectoral', P, thick=0.006))
    pcen = P[2][1] * 0.5 + P[2][2] * 0.5
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.018, location=pcen + Vector((0, -0.004, 0)))
    o = bpy.context.active_object
    o.scale = (0.75, 0.4, 1.0)
    parts['gilt_dark'].append(o)
    # ---- armlets on the upper arms and bracelets at the wrists
    for s_ in 'LR':
        sh, el = L[f'upper.{s_}:h'], L[f'upper.{s_}:t']
        band.miss = 0
        pa = sh + (el - sh).normalized() * ARMLET['at']
        parts['gilt'].append(band(bvh, pa, el - sh, ARMLET['w'], 0.004, key + '_armlet'))
        print('ARMLET', key, s_, 'misses', band.miss, 'centre', tuple(round(x, 3) for x in pa),
              'nearest skin', round((bvh.find_nearest(pa)[0] - pa).length, 3))
        w_, el2 = L[f'hand.{s_}:h'], L[f'fore1.{s_}:h']
        ax = (w_ - el2).normalized()
        parts['gilt'].append(band(bvh, w_ - ax * 0.03, ax, 0.032, 0.004, key + '_bracelet'))
    # ---- kilt
    K = dict(belt=L['spine:h'].z - 0.015, belt_h=0.045, hem=L['thigh.L:t'].z + 0.115, cy=L['pelvis:h'].y,
             apron_out=0.07, apron_top=0.20, apron_depth=0.10)
    wrap, belt, apron, sash, deco = kilt(v, dom, S, K, key + '_kilt')
    parts['gilt'] += [wrap, belt, apron]
    parts['gilt_dark'] += [sash] + deco
    # ---- sandals: soles, a strap over the instep and the thong between the first two toes
    for s_ in 'LR':
        fv = v[(dom == f'foot.{s_}') & (v[:, 2] < SANDAL + 0.02)]
        parts['gilt'].append(sole(fv, key + f'_sole{s_}'))
        an, toe = L[f'foot.{s_}:h'], L[f'foot.{s_}:t']
        ax = Vector((toe.x - an.x, toe.y - an.y, 0)).normalized()
        p = Vector((an.x, an.y, SANDAL + 0.03)) + ax * 0.055
        parts['gilt'].append(band(bvh, p, ax, 0.016, 0.003, key + '_strap', seg=16, thick=0.004))
        top = on_surface(bvh, p + Vector((0, 0, 0.05)), 0.004)
        cleft = on_surface(bvh, Vector((toe.x, toe.y, SANDAL + 0.012)) + ax * 0.03, 0.002)
        parts['gilt'].append(tube(key + '_thong', cleft, top, 0.0035, 6))
    # ---- fists: mace in the right, staff in the left
    grips = {}
    for s in 'LR':
        i0, l0 = L[f'index0.{s}:h'], L[f'little0.{s}:h']
        cen = (L[f'index1.{s}:h'] + L[f'middle1.{s}:h'] + L[f'ring1.{s}:h'] + L[f'little1.{s}:h']) / 4
        knuck = (L[f'index0.{s}:h'] + L[f'middle0.{s}:h'] + L[f'ring0.{s}:h'] + L[f'little0.{s}:h']) / 4
        palm = (L[f'hand.{s}:h'] + knuck) / 2
        c = cen * 0.55 + palm * 0.25 + knuck * 0.2
        grips[s] = (c, (i0 - l0).normalized())
    c, ax = grips['R']
    a = c - ax * MACE['back']
    b = c + ax * MACE['front']
    parts['gilt'].append(tube(key + '_mace', a, b, MACE['r'], 10))
    parts['gilt'].append(lathe(key + '_macehead', [(0, MACE['r']), (0.02, MACE['head_r'] * 0.8),
                                                   (0.045, MACE['head_r']), (0.07, MACE['head_r'] * 0.8),
                                                   (MACE['head_len'], 0.006)], b, b + ax * MACE['head_len'], 12))
    # remove what is hidden: under the kilt, the headcloth and the collar (keeps the triangle budget for the face)
    hide = np.zeros(len(fc), bool)
    legs = np.isin(fdom, ['pelvis', 'spine', 'thigh.L', 'thigh.R'])
    hide |= legs & (fc[:, 2] > K['hem'] + 0.03) & (fc[:, 2] < K['belt'] - 0.012)
    th_h, _ = polar(fc, cx, cy)
    hide |= np.isin(fdom, ['head']) & (fc[:, 2] > H['brow'] + 0.012)
    hide |= np.isin(fdom, ['head']) & (np.abs(th_h) > math.radians(98)) & (fc[:, 2] > H['jaw'] + 0.01)
    return dict(parts=parts, hide=hide, mats_face=mats_face, grips=grips, H=H, K=K)


def lappet_back(v, L, key):
    """The nemes queue: a tapering strip down the back from the wings."""
    z1, z0 = L['neck:h'].z + 0.01, L['neck:h'].z - 0.13
    bm = bmesh.new()
    rows = []
    n = 6
    for i in range(n + 1):
        z = z1 + (z0 - z1) * i / n
        w = 0.05 - 0.03 * i / n
        row = []
        for x in (-w, w):
            near = v[(np.abs(v[:, 2] - z) < 0.01) & (np.abs(v[:, 0] - x) < 0.012)]
            row.append(bm.verts.new((x, near[:, 1].max() + 0.012, z)))
        rows.append(row)
    for i in range(n):
        bm.faces.new((rows[i][1], rows[i][0], rows[i + 1][0], rows[i + 1][1]))
    ob = obj_from_bm(key + '_queue', bm)
    m = ob.modifiers.new('s', 'SOLIDIFY')
    m.thickness = 0.008
    m.offset = 1
    apply_mods(ob)
    return ob


if __name__ == '__main__':
    import assemble  # noqa: E402
    assemble.main(build)

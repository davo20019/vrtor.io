"""The three ritual couches of the Antechamber (Carter 35 lion, 73 cow, 137 hippopotamus), as Burton found them.

  python3 assets-src/tut/couches/cams.py && python3 assets-src/tut/couches/profiles.py && \
  python3 assets-src/tut/couches/textures.py && \
  blender -b --factory-startup -P assets-src/tut/couches/build.py

Writes apps/tut/public/models/couches.glb (Draco) and out/couches.json (sizes, triangle counts, bed heights).

Frame: room coordinates in metres, X = east from the west wall, Y = north from the south wall, Z = up from the floor
(glTF: +Y up, the exporter's default). Each couch is one node (couch35, couch73, couch137) whose origin is the centre
of its pedestal on the floor; its parts are merged per material. Sizes and their sources: spec.md.

Every couch is built as it was made: an open pedestal of black resin, two animal sides (carved planks 12 cm thick,
heads in the round), and a bed frame with an imitation mesh and a foot panel at the south end, hooked between them.
The animals' side profiles are Burton's photos traced through solved cameras (profiles.py); the west animal is the
east one mirrored.
"""
import bpy
import bmesh
import json
import math
import os
import sys

from mathutils import Matrix, Vector, geometry

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT_GLB = os.path.join(REPO, 'apps', 'tut', 'public', 'models', 'couches.glb')
TEX = os.path.join(HERE, 'out')
PROF = json.load(open(os.path.join(HERE, 'profiles.json')))

PED_H = 0.09        # pedestal height (guess, spec.md)
PED_W = 0.14        # pedestal rail width (from the plan: the food boxes under the cow start 13-15 cm inside it)
HALF = 0.5225       # animal centre plane from the couch axis: bed 91.5 / 2 + 6 (half of 12) + 0.75 hook clearance
BED_W = 0.915       # card 35
BED_L = 1.81        # cards 35, 137
RAIL_T, RAIL_D = 0.12, 0.04   # card 35: "Thickness of frame 4: w. of frame 12": 12 wide in plan, 4 deep. 020 decides
                              # it: seen from below, nothing of the frame shows under the lion's belly (0.83 up)
BED_TOP = 0.92      # rail top above the pedestal at the ends: foot-panel tops in 009 (1.35 above the pedestal) - 43
SAG = 0.04          # the bed's dip at mid-length, "curved to receive occupant" (a guess: no photo shows it)
MESH_DROP = 0.015   # the mesh's top below the rails' top (guess)

COUCHES = {
    # pedestal centre from the plan i.G.11, size from the card where there is one; bed foot (south) from 009.
    # The cow couch sits 4.5 cm east of the plan's centre (the plan is good to +/- 5 cm): the lyre horns, which must
    # clear the 33 cm sun disc between them, would otherwise reach into the west wall.
    'couch35':  {'kind': 'lion',  'Ec': 0.665, 'Nc': 6.225, 'pw': 1.23, 'pl': 1.75, 'bed0': 5.467, 'panel': 0.43, 't': 0.12},
    'couch73':  {'kind': 'cow',   'Ec': 0.72, 'Nc': 4.025, 'pw': 1.28, 'pl': 1.78, 'bed0': 3.200, 'panel': 0.43, 't': 0.12},
    'couch137': {'kind': 'hippo', 'Ec': 0.660, 'Nc': 1.790, 'pw': 1.23, 'pl': 1.81, 'bed0': 0.975, 'panel': 0.445, 't': 0.137},
}


# ------------------------------------------------------------------------------------------------ mesh assembly
class Part:
    """Vertices in room coordinates, faces, per-loop UVs; one material."""

    def __init__(self, mat):
        self.mat, self.v, self.f, self.uv, self.bev = mat, [], [], [], []

    def add(self, verts, faces, uvs=None, bev=False):
        o = len(self.v)
        self.v += [tuple(p) for p in verts]
        for k, fc in enumerate(faces):
            self.f.append([o + i for i in fc])
            self.uv.append(uvs[k] if uvs else None)
            self.bev.append(bev)


def make_obj(name, part, bevel=0.0, seg=2, smooth=35, uvmode='box', uvscale=1.0, uvframe=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(part.v, [], part.f)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(MATS[part.mat])
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    flag = bm.faces.layers.int.new('bev')
    for f, b in zip(bm.faces, part.bev):
        f[flag] = int(b)
    if part.mat != 'couches_bedmesh':
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        edges = [e for e in bm.edges if e.is_manifold and all(f[flag] for f in e.link_faces)
                 and e.calc_face_angle(0) > math.radians(40)]
        bmesh.ops.bevel(bm, geom=edges + list({v for e in edges for v in e.verts}), offset=bevel, offset_type='OFFSET',
                        segments=seg, profile=0.5, affect='EDGES', clamp_overlap=False)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='EAR_CLIP')
    bm.to_mesh(ob.data)
    bm.free()
    box_uv(ob.data, uvscale, uvframe)
    for p in ob.data.polygons:
        p.use_smooth = True
    if smooth:
        ob.data.set_sharp_from_angle(angle=math.radians(smooth))
    return ob


def box_uv(me, scale, frame=None):
    """Planar UVs in metres / scale, projected along each face's dominant axis. frame=(n0, n1, z0, z1, zbase)
    maps the side projection onto one image covering that window (the hippo)."""
    uvl = me.uv_layers.new(name='UV') if not me.uv_layers else me.uv_layers[0]
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if frame and ax == 0:
                n0, n1, z0, z1, zb = frame
                u, v = (co.y - n0) / (n1 - n0), (co.z - zb - z0) / (z1 - z0)
            elif frame:
                n0, n1, z0, z1, zb = frame
                u, v = (co.y - n0) / (n1 - n0), (co.z - zb - z0) / (z1 - z0)
            elif ax == 0:
                u, v = co.y / scale, co.z / scale
            elif ax == 1:
                u, v = co.x / scale, co.z / scale
            else:
                u, v = co.y / scale, co.x / scale
            uvl.data[li].uv = (u, v)


# ------------------------------------------------------------------------------------------------ primitives
def extrude(part, poly, e0, e1):
    """A profile polygon [(N, Z)] extruded across E from e0 to e1: one n-gon cap each side and the walls."""
    poly = clean(poly)
    if signed_area(poly) < 0:
        poly = poly[::-1]
    n = len(poly)
    verts = [(e0, p[0], p[1]) for p in poly] + [(e1, p[0], p[1]) for p in poly]
    faces = [list(range(n))[::-1], [n + i for i in range(n)]]
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, n + j, n + i])
    # caps: the -E cap must face -E. poly is CCW in (N, Z); with E as the third axis (E, N, Z) is right-handed,
    # so CCW in (N, Z) faces +E. Only these carved planks get their edges softened (bev).
    part.add(verts, faces, bev=True)


def clean(poly):
    out = []
    for p in poly:
        if not out or (abs(p[0] - out[-1][0]) > 1e-4 or abs(p[1] - out[-1][1]) > 1e-4):
            out.append((p[0], p[1]))
    if len(out) > 2 and abs(out[0][0] - out[-1][0]) < 1e-4 and abs(out[0][1] - out[-1][1]) < 1e-4:
        out.pop()
    return out


def signed_area(poly):
    return 0.5 * sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))


def tube(part, pts, radius, seg=10, cap=True, squash=1.0):
    """A tube along pts [(E, N, Z)], radius(t) for t in 0..1; squash scales the section across the path's
    'side' axis (E for paths in an N-Z plane)."""
    pts = [Vector(p) for p in pts]
    L = [0.0]
    for i in range(1, len(pts)):
        L.append(L[-1] + (pts[i] - pts[i - 1]).length)
    rings = []
    prev_n = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = Vector((1, 0, 0))
        if abs(side.dot(t)) > 0.9:
            side = Vector((0, 0, 1))
        nrm = t.cross(side).normalized()
        sd = nrm.cross(t).normalized()
        r = radius(L[i] / L[-1]) if callable(radius) else radius
        rings.append([p + nrm * (r * math.cos(a)) + sd * (r * squash * math.sin(a))
                      for a in [2 * math.pi * k / seg for k in range(seg)]])
    verts, faces = [], []
    for ring in rings:
        verts += ring
    for i in range(len(rings) - 1):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            faces.append([a, a + seg, b + seg, b])
    if cap:
        faces.append(list(range(seg)))
        o = (len(rings) - 1) * seg
        faces.append([o + k for k in range(seg)][::-1])
    part.add(verts, faces)


def ellipsoid(part, c, r, seg=12, rings=8, rot=None):
    verts = []
    for i in range(1, rings):
        th = math.pi * i / rings
        for k in range(seg):
            ph = 2 * math.pi * k / seg
            v = Vector((r[0] * math.sin(th) * math.cos(ph), r[1] * math.sin(th) * math.sin(ph), r[2] * math.cos(th)))
            if rot:
                v = rot @ v
            verts.append(Vector(c) + v)
    top = Vector(c) + (rot @ Vector((0, 0, r[2])) if rot else Vector((0, 0, r[2])))
    bot = Vector(c) + (rot @ Vector((0, 0, -r[2])) if rot else Vector((0, 0, -r[2])))
    verts += [top, bot]
    it, ib = len(verts) - 2, len(verts) - 1
    faces = []
    for i in range(rings - 2):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            faces.append([a, b, b + seg, a + seg])
    for k in range(seg):
        faces.append([it, (k + 1) % seg, k])
        o = (rings - 2) * seg
        faces.append([ib, o + k, o + (k + 1) % seg])
    part.add(verts, faces)


def box(part, c, size):
    x, y, z = c
    a, b, h = size[0] / 2, size[1] / 2, size[2] / 2
    v = [(x - a, y - b, z - h), (x + a, y - b, z - h), (x + a, y + b, z - h), (x - a, y + b, z - h),
         (x - a, y - b, z + h), (x + a, y - b, z + h), (x + a, y + b, z + h), (x - a, y + b, z + h)]
    f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    part.add(v, f)


def loft(part, secs, ec, seg=16, p=2.6):
    """Head in the round: sections (N, zbot, ztop, half-width) across E about ec; superellipse exponent p."""
    verts, faces = [], []
    for (n, zb, zt, hw) in secs:
        zm, hz = (zb + zt) / 2, max((zt - zb) / 2, 1e-3)
        for k in range(seg):
            a = 2 * math.pi * k / seg
            ca, sa = math.cos(a), math.sin(a)
            e = math.copysign(abs(ca) ** (2 / p), ca) * hw
            z = math.copysign(abs(sa) ** (2 / p), sa) * hz
            verts.append((ec + e, n, zm + z))
    m = len(secs)
    for i in range(m - 1):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            faces.append([a, a + seg, b + seg, b])
    faces.append([k for k in range(seg)])
    faces.append([(m - 1) * seg + k for k in range(seg)][::-1])
    part.add(verts, faces)


def vext(poly, n, zmin=-9, clamp=False):
    """Lowest and highest crossing of the polygon with the vertical line at N = n, above zmin. With clamp, a
    single crossing above zmin (a neck, whose underside is lower) reaches down to zmin."""
    zs, low = [], False
    for i in range(len(poly)):
        (a, b), (c, d) = poly[i], poly[(i + 1) % len(poly)]
        if (a - n) * (c - n) <= 0 and a != c:
            z = b + (d - b) * (n - a) / (c - a)
            if z > zmin:
                zs.append(z)
            else:
                low = True
    if not zs:
        return None
    if clamp and (low or len(zs) == 1):
        return (zmin, max(zs))
    return (min(zs), max(zs))


def cut(poly, a, b):
    """Drop the run of points between the ones nearest a and b (going forward), joining a to b straight."""
    near = lambda q: min(range(len(poly)), key=lambda i: (poly[i][0] - q[0]) ** 2 + (poly[i][1] - q[1]) ** 2)
    i, j = near(a), near(b)
    if i <= j:
        return poly[:i + 1] + poly[j:]
    return poly[j:i + 1]


def interp(table, x):
    ks = sorted(table)
    if x <= ks[0]:
        return table[ks[0]]
    for a, b in zip(ks, ks[1:]):
        if x <= b:
            return table[a] + (table[b] - table[a]) * (x - a) / (b - a)
    return table[ks[-1]]


def NZ(key, dz=0.0, dn=0.0):
    return [(n + dn, z + dz) for n, z in PROF[key]['NZ']]


# ------------------------------------------------------------------------------------------------ the animals
def lion_profile():
    back = NZ('lion_plank@020')
    back = [p for p in back if p[1] <= 1.25]                     # the neck's back edge, up to the head
    head = [(7.11, 1.25), (7.115, 1.29), (7.125, 1.325), (7.14, 1.34), (7.16, 1.33), (7.19, 1.31), (7.24, 1.30),
            (7.30, 1.275), (7.36, 1.235), (7.41, 1.195), (7.44, 1.17), (7.452, 1.145), (7.446, 1.118),
            (7.425, 1.102), (7.40, 1.085), (7.36, 1.07), (7.30, 1.058), (7.24, 1.045), (7.20, 1.005),
            (7.175, 0.94), (7.16, 0.85), (7.145, 0.72), (7.135, 0.52), (7.13, 0.32), (7.13, 0.13),
            (7.155, 0.075), (7.19, 0.035), (7.20, 0.0)]
    belly = [(7.035, 0.0)] + NZ('lion_belly@020')
    return back + head + belly


def hippo_profile():
    P = NZ('hippo_plank@011')
    body_top = [p for p in P[7:18]]                             # N 0.73 .. 2.50 along the back (011)
    head = [(2.554, 1.136), (2.596, 1.183), (2.636, 1.234), (2.68, 1.287)] + [
        (2.714, 1.321), (2.729, 1.336), (2.752, 1.329), (2.787, 1.313), (2.837, 1.286), (2.891, 1.256),
        (2.941, 1.229), (2.975, 1.21), (2.987, 1.19), (2.96, 1.179), (2.883, 1.175), (2.814, 1.167),
        (2.798, 1.152), (2.864, 1.144), (2.929, 1.133), (2.979, 1.121), (2.983, 1.098), (2.921, 1.087),
        (2.845, 1.095), (2.775, 1.105)]                         # 009, square on
    front = [(2.75, 1.07), (2.742, 0.95), (2.735, 0.85), (2.725, 0.70), (2.718, 0.40), (2.715, 0.10),
             (2.77, 0.04), (2.775, 0.0),
             # the fore legs are a pair (032, 011): a slit between the two lower legs
             (2.655, 0.0), (2.652, 0.42), (2.638, 0.42), (2.635, 0.0),
             (2.53, 0.0), (2.538, 0.06), (2.54, 0.37), (2.543, 0.643), (2.543, 0.776), (2.538, 0.859),
             (2.516, 0.887), (2.357, 0.896), (1.793, 0.869), (1.278, 0.858), (1.10, 0.86)]
    # hind end: no photo shows it square; legs set symmetric on the pedestal, the shape of the fore legs mirrored
    hind = [(1.05, 0.80), (1.04, 0.60), (1.035, 0.30), (1.035, 0.08), (1.09, 0.035), (1.095, 0.0),
            (0.957, 0.0), (0.954, 0.42), (0.940, 0.42), (0.937, 0.0),
            (0.83, 0.0), (0.845, 0.06), (0.855, 0.25), (0.85, 0.45), (0.80, 0.65), (0.73, 0.80), (0.67, 0.90),
            (0.645, 0.96), (0.66, 0.995)]
    return body_top + head + front + hind


def animal(parts, c, side):
    """One animal side. side +1 east, -1 west (mirrored)."""
    kind, t = c['kind'], c['t']
    ea = c['Ec'] + side * HALF
    mir = lambda e: c['Ec'] + side * (e - c['Ec'])               # east-built E -> this side
    E = c['Ec'] + HALF
    body = {'lion': 'gilt', 'cow': 'couches_cow', 'hippo': 'couches_hippo'}[kind]
    P = parts.setdefault(body, Part(body))

    # the plank is the profile with the head cut off along a line from the poll to the throat; the head is
    # carved in the round (loft) from the full profile
    if kind == 'cow':
        prof = NZ('cow_plank@009')
        plank = cut(prof, (4.976, 1.256), (5.033, 1.01))
    elif kind == 'lion':
        prof = lion_profile()
        plank = cut(prof, (7.11, 1.25), (7.175, 0.94))
    else:
        prof = hippo_profile()
        plank = cut(prof, (2.68, 1.287), (2.75, 1.07))
    lift = lambda pts: [(n, z + PED_H) for n, z in pts]
    extrude(P, lift(plank), ea - t / 2, ea + t / 2)

    def head(n0, n1, widths, zcut, step=0.008, poly=None, p=2.2):
        secs = []
        n = n0
        while n <= n1 + 1e-6:
            ex = vext(poly or prof, n, zcut, clamp=poly is None)
            if ex and ex[1] - ex[0] > 0.004:
                secs.append((n, ex[0] + PED_H, ex[1] + PED_H, interp(widths, n)))
            n += step
        loft(P, secs, ea, seg=20, p=p)

    def tube_nz(part, pts, r, seg=10, squash=1.0, de=0.0):
        tube(part, [(ea + side * de, n, z + PED_H) for n, z in pts], r, seg, squash=squash)

    def blob(mat, n, z, de, r, rot=None):
        ellipsoid(parts.setdefault(mat, Part(mat)), (mir(E + de), n, z + PED_H), r, rot=rot)

    if kind == 'cow':
        head(4.94, 5.226, {4.94: 0.061, 4.99: 0.08, 5.07: 0.09, 5.15: 0.077, 5.2: 0.062, 5.226: 0.04}, 1.0)
        # lyre horns of blue paste, the tips 16 cm apart and 182 cm up (009); the spread is a guess
        B = parts.setdefault('blue_paste', Part('blue_paste'))
        for s in (-1, 1):
            pts = [(ea + s * e, 4.99, z + PED_H) for e, z in
                   [(0.04, 1.225), (0.10, 1.27), (0.16, 1.33), (0.181, 1.40), (0.179, 1.48), (0.165, 1.57),
                    (0.138, 1.66), (0.106, 1.75), (0.08, 1.822)]]
            tube(B, pts, lambda u: 0.019 - 0.010 * u, 10)
        # the sun disc between them (009: seen edge-on, 33 cm across, centre 139 cm up)
        G = parts.setdefault('gilt', Part('gilt'))
        tube(G, [(ea, 4.978, 1.39 + PED_H), (ea, 5.002, 1.39 + PED_H)], 0.16, 28)
        for s in (-1, 1):
            # ears, out and back from the poll (guess)
            ellipsoid(P, (ea + s * 0.11, 4.975, 1.205 + PED_H), (0.07, 0.03, 0.012),
                      rot=Matrix.Rotation(-s * 0.35, 3, 'Z') @ Matrix.Rotation(s * 0.25, 3, 'Y'))
            eye(parts, ea + s * 0.088, 5.075, 1.20 + PED_H, s, 'cow')
        # the tail, rising 45.8 above the body (card 73) in a loop, with its red-painted hair at the end
        tail = NZ('cow_tail@009', dz=-0.005)
        tube_nz(P, tail, lambda u: 0.021 - 0.005 * u, 10)
        n, z = tail[-1]
        tube(parts.setdefault('red', Part('red')),
             [(ea, n, z + PED_H + 0.01), (ea, n + 0.002, z + PED_H - 0.03), (ea, n + 0.006, z + PED_H - 0.07)],
             lambda u: 0.02 - 0.012 * u, 10)

    if kind == 'lion':
        head(7.09, 7.452, {7.09: 0.061, 7.13: 0.105, 7.17: 0.125, 7.21: 0.12, 7.25: 0.105, 7.31: 0.09,
                           7.37: 0.075, 7.42: 0.058, 7.452: 0.035}, 0.93)
        for s in (-1, 1):
            ellipsoid(P, (ea + s * 0.075, 7.135, 1.305 + PED_H), (0.03, 0.014, 0.035),
                      rot=Matrix.Rotation(s * 0.3, 3, 'Y'))
            eye(parts, ea + s * 0.083, 7.335, 1.225 + PED_H, s, 'lion')
        ellipsoid(parts.setdefault('blue_paste', Part('blue_paste')), (ea, 7.447, 1.148 + PED_H), (0.028, 0.012, 0.018))
        tail = NZ('lion_tail@009', dz=-0.015)
        tube_nz(P, tail, lambda u: 0.022 - 0.004 * u, 10)
        n, z = tail[-1]
        ellipsoid(P, (ea, n - 0.004, z + PED_H - 0.02), (0.022, 0.024, 0.032))

    if kind == 'hippo':
        top = [(2.70, 1.20), (2.714, 1.321), (2.729, 1.336), (2.752, 1.329), (2.787, 1.313), (2.837, 1.286),
               (2.891, 1.256), (2.941, 1.229), (2.975, 1.21), (2.987, 1.19), (2.96, 1.179), (2.883, 1.175),
               (2.814, 1.167), (2.75, 1.16), (2.70, 1.15)]
        low = [(2.76, 1.14), (2.864, 1.144), (2.929, 1.133), (2.979, 1.121), (2.983, 1.098), (2.921, 1.087),
               (2.845, 1.095), (2.76, 1.105)]
        head(2.70, 2.987, {2.70: 0.09, 2.74: 0.13, 2.80: 0.125, 2.88: 0.11, 2.95: 0.108, 2.987: 0.08}, 0.5,
             step=0.011, poly=top, p=2.4)
        head(2.765, 2.983, {2.765: 0.09, 2.85: 0.097, 2.95: 0.09, 2.983: 0.07}, 0.5, step=0.012, poly=low, p=2.4)
        I = parts.setdefault('ivory', Part('ivory'))
        for s in (-1, 1):
            for k, (n, w) in enumerate([(2.975, 0.06), (2.95, 0.085), (2.92, 0.095), (2.89, 0.1), (2.86, 0.1)]):
                zu = vext(top, n, 0.5)[0] + PED_H
                zl = vext(low, n, 0.5)[1] + PED_H
                ln = 0.03 if k == 0 else 0.018
                tube(I, [(ea + s * w, n, zu + 0.003), (ea + s * w, n, zu - ln)], lambda u: 0.009 * (1 - 0.85 * u), 6)
                tube(I, [(ea + s * w, n - 0.004, zl - 0.003), (ea + s * w, n - 0.004, zl + ln)],
                     lambda u: 0.009 * (1 - 0.85 * u), 6)
            eye(parts, ea + s * 0.118, 2.806, 1.246 + PED_H, s, 'hippo')
            ellipsoid(P, (ea + s * 0.08, 2.722, 1.318 + PED_H), (0.025, 0.018, 0.03))
            # the mane's two lappets, hanging behind the jaws (009, 011)
            box(parts.setdefault('gilt', Part('gilt')), (ea + s * 0.072, 2.76, 1.07 + PED_H), (0.02, 0.08, 0.31))
        # the tongue: ivory stained red (card 137)
        ellipsoid(parts.setdefault('red', Part('red')), (ea, 2.90, 1.142 + PED_H), (0.06, 0.07, 0.012))
        # crocodile tail hanging down behind the hind legs (card 137; course from 011, length from card L 236.5)
        tube_nz(P, [(0.70, 0.97), (0.675, 0.82), (0.66, 0.62), (0.663, 0.42), (0.675, 0.25), (0.695, 0.13)],
                lambda u: 0.036 - 0.022 * u, 10, squash=0.75)
    return parts


def eye(parts, e, n, z, s, kind):
    """Eyes set in the head's side. Lion: crystal in frames of dark blue glass, with tear marks. Cow: white with blue
    paste iris and frame. Hippo: black and white, red ducts (cards 35, 73, 137)."""
    rot = Matrix.Rotation(0.0, 3, 'Z')
    frame = 'blue_paste' if kind in ('lion', 'cow') else 'gilt_dark'
    ellipsoid(parts.setdefault(frame, Part(frame)), (e, n, z), (0.006, 0.026, 0.016))
    white = {'lion': 'crystal', 'cow': 'gesso_white', 'hippo': 'gesso_white'}[kind]
    ellipsoid(parts.setdefault(white, Part(white)), (e + s * 0.003, n, z), (0.006, 0.019, 0.011))
    iris = {'lion': 'crystal', 'cow': 'blue_paste', 'hippo': 'resin_black'}[kind]
    ellipsoid(parts.setdefault(iris, Part(iris)), (e + s * 0.0065, n + 0.002, z), (0.004, 0.0075, 0.0075))
    if kind in ('lion', 'cow'):
        tube(parts.setdefault('blue_paste', Part('blue_paste')), [(e + s * 0.002, n - 0.008, z - 0.012),
             (e + s * 0.002, n - 0.002, z - 0.04)], lambda u: 0.004, 6)
    else:
        ellipsoid(parts.setdefault('red', Part('red')), (e + s * 0.004, n - 0.02, z - 0.002), (0.004, 0.006, 0.004))


# ------------------------------------------------------------------------------------------------ pedestal, bed
def pedestal(parts, c):
    R = parts.setdefault('resin_black', Part('resin_black'))
    e0, e1 = c['Ec'] - c['pw'] / 2, c['Ec'] + c['pw'] / 2
    n0, n1 = c['Nc'] - c['pl'] / 2, c['Nc'] + c['pl'] / 2
    h = PED_H / 2
    box(R, (e0 + PED_W / 2, c['Nc'], h), (PED_W, c['pl'], PED_H))
    box(R, (e1 - PED_W / 2, c['Nc'], h), (PED_W, c['pl'], PED_H))
    box(R, (c['Ec'], n0 + PED_W / 2, h), (c['pw'] - 2 * PED_W, PED_W, PED_H))
    box(R, (c['Ec'], n1 - PED_W / 2, h), (c['pw'] - 2 * PED_W, PED_W, PED_H))


def sag(u):
    return -SAG * math.sin(math.pi * u)


def bed(parts, c):
    G = parts.setdefault('gilt', Part('gilt'))
    n0 = c['bed0']
    top = PED_H + BED_TOP
    steps = 16
    for s in (-1, 1):
        e = c['Ec'] + s * (BED_W / 2 - RAIL_T / 2)
        verts, faces = [], []
        for i in range(steps + 1):
            u = i / steps
            n = n0 + u * BED_L
            z = top + sag(u)
            for de, dz in ((-1, 0), (1, 0), (1, -1), (-1, -1)):
                verts.append((e + de * RAIL_T / 2, n, z + dz * RAIL_D))
        for i in range(steps):
            for k in range(4):
                a, b = i * 4 + k, i * 4 + (k + 1) % 4
                faces.append([a, b, b + 4, a + 4])
        faces.append([3, 2, 1, 0])
        o = steps * 4
        faces.append([o, o + 1, o + 2, o + 3])
        G.add(verts, faces)
    for n in (n0 + RAIL_T / 2, n0 + BED_L - RAIL_T / 2):
        box(G, (c['Ec'], n, top - RAIL_D / 2), (BED_W - 2 * RAIL_T, RAIL_T, RAIL_D))
    # the imitation mesh, sagging with the rails and a little across
    M = parts.setdefault('couches_bedmesh', Part('couches_bedmesh'))
    ni, ne = 10, 24
    verts, faces = [], []
    w = BED_W - 2 * RAIL_T
    for layer, dz in ((0, 0.0), (1, -0.015)):
        for j in range(ne + 1):
            u = j / ne
            for i in range(ni + 1):
                x = i / ni
                verts.append((c['Ec'] - w / 2 + x * w, n0 + RAIL_T + u * (BED_L - 2 * RAIL_T),
                              top - MESH_DROP + sag(u) - 0.01 * math.sin(math.pi * x) * math.sin(math.pi * u) + dz))
    L = (ne + 1) * (ni + 1)
    for j in range(ne):
        for i in range(ni):
            a = j * (ni + 1) + i
            faces.append([a, a + 1, a + ni + 2, a + ni + 1])
            faces.append([L + a, L + a + ni + 1, L + a + ni + 2, L + a + 1])
    M.add(verts, faces)
    # foot panel at the south end, standing on the end rail (card 35: 43 high, three inset panels of djed and tyet)
    F = parts.setdefault('couches_footpanel', Part('couches_footpanel'))
    box(F, (c['Ec'], n0 + 0.015, top + c['panel'] / 2), (BED_W, 0.03, c['panel']))


# ------------------------------------------------------------------------------------------------ materials
def material(name, color, metal=0.0, rough=0.5, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    if image:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(os.path.join(TEX, image))
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return m


MATS = {}


def make_materials():
    # linear base colours; gold leaf on gesso rubbed and dusty, not polished metal
    MATS['gilt'] = material('gilt', (0.72, 0.47, 0.20), 1.0, 0.42)
    MATS['gilt_dark'] = material('gilt_dark', (0.36, 0.21, 0.09), 1.0, 0.55)
    MATS['resin_black'] = material('resin_black', (0.012, 0.010, 0.008), 0.0, 0.18)
    MATS['blue_paste'] = material('blue_paste', (0.012, 0.022, 0.075), 0.0, 0.3)
    MATS['ivory'] = material('ivory', (0.74, 0.64, 0.46), 0.0, 0.45)
    MATS['red'] = material('red', (0.40, 0.05, 0.03), 0.0, 0.55)
    MATS['gesso_white'] = material('gesso_white', (0.80, 0.77, 0.68), 0.0, 0.7)
    MATS['crystal'] = material('crystal', (0.22, 0.12, 0.05), 0.0, 0.04)
    MATS['couches_cow'] = material('couches_cow', (1, 1, 1), 1.0, 0.45, 'cow.png')
    MATS['couches_hippo'] = material('couches_hippo', (1, 1, 1), 1.0, 0.48, 'hippo.png')
    MATS['couches_bedmesh'] = material('couches_bedmesh', (1, 1, 1), 1.0, 0.5, 'bedmesh.png')
    MATS['couches_footpanel'] = material('couches_footpanel', (1, 1, 1), 1.0, 0.45, 'footpanel.png')


UVS = {'couches_cow': (0.46, None), 'couches_bedmesh': (0.30, None), 'couches_footpanel': (None, None)}


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make_materials()
    report = {}
    for name, c in COUCHES.items():
        parts = {}
        pedestal(parts, c)
        for side in (1, -1):
            sub = {}
            animal(sub, c, 1)
            for mat, p in sub.items():
                if side == -1:
                    # mirror across the couch axis and turn the faces back outwards
                    p.v = [(2 * c['Ec'] - x, y, z) for x, y, z in p.v]
                    p.f = [f[::-1] for f in p.f]
                key = (mat, side)
                parts[key] = p
        bed(parts, c)
        objs = []
        for key, p in parts.items():
            mat = key[0] if isinstance(key, tuple) else key
            p.mat = mat
            # carved gesso over wood is soft-edged: bevel the animals' planks (only their parts are keyed by side)
            bev = 0.014 if isinstance(key, tuple) and mat in ('couches_cow', 'couches_hippo', 'gilt') else 0.0
            frame = (0.5, 3.0, 0.0, 1.4, PED_H) if mat == 'couches_hippo' else None
            ob = make_obj(f'{name}_{mat}', p, bevel=bev, uvscale=UVS.get(mat, (0.5, None))[0] or 1.0, uvframe=frame)
            if mat == 'couches_footpanel':
                footpanel_uv(ob, c)
            objs.append(ob)
        ob = join(objs, name)
        ob.location = (0, 0, 0)
        report[name] = {'tris': sum(len(p.vertices) - 2 for p in ob.data.polygons)}
    return report


def footpanel_uv(ob, c):
    me = ob.data
    uvl = me.uv_layers[0]
    z0 = PED_H + BED_TOP
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uvl.data[li].uv = ((co.x - (c['Ec'] - BED_W / 2)) / BED_W, (co.z - z0) / c['panel'])


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def set_origin(ob, c):
    """Origin at the pedestal's centre on the floor, so the app can read each couch's place from its node."""
    off = Vector((c['Ec'], c['Nc'], 0))
    ob.data.transform(Matrix.Translation(-off))
    ob.location = off


def main():
    report = build()
    for name, c in COUCHES.items():
        set_origin(bpy.data.objects[name], c)
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for name in COUCHES:
        bpy.data.objects[name].select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', use_selection=True, export_apply=True,
                              export_materials='EXPORT', export_image_format='AUTO',
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                              export_draco_position_quantization=14, export_draco_normal_quantization=10,
                              export_draco_texcoord_quantization=12)
    for name, c in COUCHES.items():
        ob = bpy.data.objects[name]
        bb = [ob.matrix_world @ Vector(v) for v in ob.bound_box]
        report[name]['bbox_min'] = [round(min(v[i] for v in bb), 3) for i in range(3)]
        report[name]['bbox_max'] = [round(max(v[i] for v in bb), 3) for i in range(3)]
        top = PED_H + BED_TOP - MESH_DROP
        report[name]['bed'] = {'E': [round(c['Ec'] - BED_W / 2 + RAIL_T, 3), round(c['Ec'] + BED_W / 2 - RAIL_T, 3)],
                               'N': [round(c['bed0'] + RAIL_T, 3), round(c['bed0'] + BED_L - RAIL_T, 3)],
                               'meshTopEnds': round(top, 3), 'meshTopMiddle': round(top - SAG - 0.01, 3),
                               'railTopEnds': round(PED_H + BED_TOP, 3), 'sag': SAG + 0.01,
                               'footPanelTop': round(PED_H + BED_TOP + c['panel'], 3)}
    report['_total_tris'] = sum(v['tris'] for k, v in report.items() if not k.startswith('_'))
    report['_glb_bytes'] = os.path.getsize(OUT_GLB)
    json.dump(report, open(os.path.join(TEX, 'couches.json'), 'w'), indent=1)
    print(json.dumps(report, indent=1))


main()

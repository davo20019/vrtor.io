"""The things the Sound Lab's words name: a ship, a sheep, a cat, scissors, a thin book, a bitten apple, a vest, a
trophy; a record for the words with no thing. Figurines made here, to stand on a 0.6 m stand. work/words.glb.

    blender -b --python words.py

Frame: x right, y away from you, z up from the stand's top.
"""
import math, os, sys, random
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix, Quaternion
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE, 'work')
bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = {}
def lin(h): return [(lambda x: x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)]
def mat(n, c, rough=.5, metal=0, coat=0, sheen=0, two=False):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(c), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
    m.use_backface_culling = not two; MAT[n] = m; return n
for a in (('wood', '#7c4a28', .5), ('wood_dark', '#3d2415', .5), ('wood_light', '#b9875a', .55), ('cream', '#efe4cd', .8, 0, 0, 0, True), ('brass', '#d2a354', .25, 1), ('steel', '#c9ccd0', .2, 1), ('black', '#171514', .45),
          ('sea', '#5fae9f', .4, 0, .4), ('coral', '#e0694b', .4, 0, .5), ('wool', '#f1e8d8', .95), ('face', '#2a2320', .6), ('eye', '#0b0a0a', .08), ('ginger', '#cf7f3c', .28, 0, 1), ('ivory', '#f3e7d2', .28, 0, 1),
          ('iris', '#7da24a', .1, 0, 1), ('nose', '#c4665f', .3), ('gold', '#e6b04a', .17, 1), ('marble', '#221f1f', .2), ('navy', '#2d4f86', .85, 0, 0, 0, True), ('navy2', '#243f6c', .85), ('satin', '#8d6a3a', .4, 0, 0, 0, True), ('linen', '#d9c9ab', .9),
          ('apple', '#b3231f', .22, 0, 1), ('flesh', '#f2e3b3', .55), ('leaf', '#4c7a35', .5, 0, 0, 0, True), ('stem', '#4a3018', .8), ('vinyl', '#100f10', .22), ('page', '#efe3c6', .8), ('book', '#e58f3b', .5), ('book2', '#4b3a35', .6), ('book3', '#5a655c', .6), ('paper', '#faf4e6', .8, 0, 0, 0, True)): mat(*a)
PARTS = {}
def obj(me, m, smooth=True, name='p'):
    if isinstance(me, bmesh.types.BMesh):
        d = bpy.data.meshes.new(name); me.to_mesh(d); me.free(); me = d
    for k in ([m] if isinstance(m, str) else m): me.materials.append(MAT[k])
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); CUR.append(o); return o
CUR = []
def ball(c, r, m, seg=20, rot=None):
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=seg * 2 // 3, radius=1); r = (r,) * 3 if np.isscalar(r) else r
    b.transform(Matrix.Translation(c) @ (rot.to_matrix().to_4x4() if rot else Matrix()) @ Matrix.Diagonal((*r, 1))); return obj(b, m)
def rod(a, b, r, m, r2=None, n=12, smooth=True):
    a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    bm.transform(Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); return obj(bm, m, smooth)
def box(c, s, m, rot=None, bevel=0):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); b.transform(Matrix.Diagonal((*s, 1)))
    if bevel: bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, segments=2, affect='EDGES', profile=.6)
    b.transform(Matrix.Translation(c) @ (rot.to_matrix().to_4x4() if rot else Matrix())); return obj(b, m, False)
def grid(fn, nu, nv, m, smooth=True, flip=False):
    """fn(u, v), both 0 to 1."""
    v = [fn(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)]; w = nv + 1
    f = [[i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1] for i in range(nu) for j in range(nv)]
    d = bpy.data.meshes.new('g'); d.from_pydata([tuple(p) for p in v], [], [q[::-1] for q in f] if flip else f); return obj(d, m, smooth)
def lathe(prof, m, seg=48, c=(0, 0, 0), smooth=True):
    n = len(prof) - 1
    return grid(lambda u, v: (c[0] + prof[round(v * n)][0] * math.cos(u * 2 * math.pi), c[1] + prof[round(v * n)][0] * math.sin(u * 2 * math.pi), c[2] + prof[round(v * n)][1]), seg, n, m, smooth)
def tube(path, r, m, n=10):
    p = [Vector(q) for q in path]; k = len(p); rr = [r] * k if np.isscalar(r) else list(r)
    if 2 < k < 12:                                   # few points: a smooth curve through them
        q, r2 = [], []
        for i in range(k - 1):
            a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, k - 1)]
            for j in range(5):
                t = j / 5; q.append(((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) / 2); r2.append(rr[i] + (rr[i + 1] - rr[i]) * t)
        p, rr = q + [p[-1]], r2 + [rr[-1]]; k = len(p)
    v, f = [], []; up = Vector((0, 0, 1))
    for i, q in enumerate(p):
        d = (p[min(i + 1, k - 1)] - p[max(i - 1, 0)]).normalized(); e1 = d.orthogonal() if abs(d.dot(up)) > .98 else d.cross(up); e1.normalize()
        if i and e1.dot(last) < 0: e1 = -e1
        last = e1; e2 = d.cross(e1)
        for j in range(n): a = 2 * math.pi * j / n; v.append(q + e1 * rr[i] * math.cos(a) + e2 * rr[i] * math.sin(a))
    for i in range(k - 1):
        for j in range(n): f.append([i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j])
    f += [list(range(n))[::-1], [(k - 1) * n + j for j in range(n)]]
    d = bpy.data.meshes.new('t'); d.from_pydata([tuple(q) for q in v], [], f); b = bmesh.new(); b.from_mesh(d); bmesh.ops.recalc_face_normals(b, faces=b.faces); return obj(b, m)
def melt(first, m, voxel=.006, smooth=4, tris=9000):
    """The parts made since `first`, melted into one skin."""
    parts = CUR[first:]; del CUR[first:]
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); o = parts[0]
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='r')
    if smooth: s = o.modifiers.new('s', 'SMOOTH'); s.iterations = smooth; s.factor = .5; bpy.ops.object.modifier_apply(modifier='s')
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; bpy.ops.object.modifier_apply(modifier='d')
    o.data.materials.clear(); o.data.materials.append(MAT[m])
    for p in o.data.polygons: p.use_smooth = True; p.material_index = 0
    CUR.append(o); return o
def done(name):
    for o in CUR:
        for p in o.data.polygons: pass
    bpy.ops.object.select_all(action='DESELECT')
    for o in CUR: o.select_set(True)
    bpy.context.view_layer.objects.active = CUR[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join()
    o = CUR[0]; o.name = name; o.data.name = name; CUR.clear(); PARTS[name] = o
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); c = [v.co for v in o.data.vertices]
    print(f'[words] {name}: {n} triangles, {[round(max(q[k] for q in c) - min(q[k] for q in c), 2) for k in range(3)]}')

# ---------------------------------------------------------------- ship: a wooden model, two masts, bound to the left
def ship():
    L = .27
    def beam(t): return .072 * max(0, 1 - abs(t) ** (2.4 if t > 0 else 5)) ** .7 * (1 if t > 0 else .96)
    def sheer(t): return .155 + .045 * t * t + (.02 if t < -.62 else 0)
    def hull(u, v):
        t = -1 + 2 * u; s = -1 + 2 * v; k = .045 + .012 * t * t + (.05 * max(0, t - .72) / .28)
        a = abs(s); w = beam(t) * (1 - (1 - a) ** 2.6) ** .75 * (1 + .10 * a); return (-t * L, math.copysign(w, s), k + (sheer(t) - k) * a ** 1.9)
    h = grid(hull, 44, 30, ['wood', 'wood_dark', 'cream'])
    for p in h.data.polygons:
        v = (p.index % 30 + .5) / 30; a = abs(2 * v - 1); p.material_index = 1 if a > .9 or a < .55 else 2 if .76 < a < .81 else 0
    grid(lambda u, v: (-(-1 + 2 * u) * L * .985, (2 * v - 1) * beam(-1 + 2 * u) * .97, sheer(-1 + 2 * u) - .018), 30, 4, 'wood_light', False)
    for s in (-1, 1): tube([(-t * L, s * (beam(t) * 1.1 + .001), sheer(t)) for t in np.linspace(-.98, .98, 24)], .0045, 'wood_dark', 6)
    box((L * .80, 0, .205), (.09, .105, .05), 'wood', bevel=.006); box((L * .80, 0, .233), (.1, .115, .006), 'wood_dark')
    for k in (-1, 0, 1): box((L * .985, k * .028, .205), (.004, .016, .02), 'gold')
    rod((-L * .86, 0, .20), (-L * 1.28, 0, .265), .007, 'wood', .003)
    def sail(x, z0, z1, w0, w1, bulge, m='cream'):
        grid(lambda u, v: (x - bulge * math.sin(math.pi * (.12 + .8 * v)) * (1 - (2 * u - 1) ** 4 * .35), (2 * u - 1) * (w0 + (w1 - w0) * v) / 2 * (1 - .05 * math.sin(math.pi * v)), z1 + (z0 - z1) * v + .012 * (1 - (2 * u - 1) ** 2) * -v * -1), 14, 12, m)
        rod((x, -w0 / 2 - .012, z1), (x, w0 / 2 + .012, z1), .0038, 'wood', n=8)
    for x, top, k in ((-.10, .60, 1), (.075, .64, 1.06)):
        rod((x, 0, .13), (x, 0, top), .0075, 'wood', .004)
        sail(x - .012, .235, .375, .19 * k, .24 * k, .052); sail(x - .010, .385, .495, .145 * k, .185 * k, .042); sail(x - .008, .505, .575, .10 * k, .14 * k, .03)
        for s in (-1, 1):
            for q in (-.03, 0, .03): rod((x + q, s * .07, .17), (x, 0, .40), .0011, 'wood_dark', n=5)
        lathe([(0, 0), (.02, .002), (.022, .016), (.0, .018)], 'wood_dark', 16, (x, 0, .392))
    grid(lambda u, v: (-.115 - .195 * u * (1 - v * .02), .012 * math.sin(math.pi * u) + .004, (.50 - .21 * u) * (1 - v) + (.27 - .02 * u) * v if True else 0), 10, 8, 'cream')
    grid(lambda u, v: (.115 + .13 * u, .03 * math.sin(math.pi * u), .255 + .22 * v * (1 - .5 * u)), 8, 8, 'cream'); rod((.11, 0, .25), (.255, 0, .25), .004, 'wood')
    rod((.175, 0, .2), (.175, 0, .48), .006, 'wood', .003)
    for x, z in ((-.10, .60), (.075, .64)): grid(lambda u, v: (x - .075 * u, .012 * math.sin(u * 5), z - .004 - .03 * v * (1 - u) - .015 * u + .015 * 0), 8, 3, 'sea')
    for s in (-1, 1): rod((-.27, 0, .27) if False else (-L * 1.25, 0, .262), (-.10, 0, .59), .001, 'wood_dark', n=4)
    rod((-.1, 0, .59), (.075, 0, .63), .001, 'wood_dark', n=4)
    for x in (-.12, .12): box((x, 0, .03), (.014, .12, .06), 'brass', bevel=.003)
    box((0, 0, .008), (.36, .13, .016), 'wood_dark', bevel=.004)
ship(); done('ship')

# ---------------------------------------------------------------- sheep, looking to the left
def sheep():
    r = random.Random(4)
    def wool(c, rad, n, cr, skip=None):
        for i in range(n):
            z = 1 - 2 * (i + .5) / n; a = i * 2.39996; d = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
            p = Vector(c) + Vector((d.x * rad[0], d.y * rad[1], d.z * rad[2]))
            if skip and skip(p): continue
            ball(p, cr * r.uniform(.8, 1.2), 'wool', 10)
    ball((.02, 0, .30), (.19, .125, .13), 'wool'); wool((.02, 0, .30), (.195, .13, .135), 150, .036)
    ball((-.17, 0, .40), (.07, .07, .09), 'wool'); wool((-.165, 0, .40), (.075, .075, .10), 34, .03, lambda p: p.x < -.2 and p.z < .46)
    wool((-.205, 0, .505), (.045, .05, .03), 16, .024)
    ball((.225, 0, .30), (.03, .028, .05), 'wool')
    melt(0, 'wool', .0055, 2, 14000)
    k = len(CUR)
    ball((-.235, 0, .455), (.062, .05, .062), 'face'); ball((-.285, 0, .425), (.06, .037, .04), 'face', rot=Quaternion((0, 1, 0), -.5)); ball((-.315, 0, .41), (.032, .032, .028), 'face')
    for s in (-1, 1): ball((-.215, s * .078, .468), (.022, .052, .014), 'face', rot=Quaternion((1, 0, 0), s * -.35) @ Quaternion((0, 0, 1), s * -.25))
    melt(k, 'face', .005, 5, 3000)
    for s in (-1, 1): ball((-.262, s * .043, .470), .0125, 'ivory', 14); ball((-.2675, s * .0485, .4715), .0082, 'eye', 12)
    for s in (-1, 1): ball((-.344, s * .011, .414), (.004, .005, .004), 'black', 8)
    for x in (-.10, .13):
        for s in (-1, 1): rod((x, s * .062, .02), (x + .004, s * .062, .24), .019, 'face', .026); ball((x - .004, s * .062, .017), (.026, .022, .02), 'black', 14)
sheep(); done('sheep')

# ---------------------------------------------------------------- cat, sitting, glazed, its head turned to you
def cat():
    P = lambda *c: c
    ball((.045, .0, .13), (.125, .115, .13), 'ginger'); ball((.01, 0, .235), (.092, .085, .125), 'ginger'); ball((-.035, -.01, .315), (.065, .06, .09), 'ginger')
    for s in (-1, 1): ball((.05, s * .085, .085), (.095, .05, .085), 'ginger'); ball((-.06, s * .095 if False else s * .085, .022), (.055, .03, .022), 'ginger')
    for s in (-1, 1): tube([(-.045, s * .042, .30), (-.075, s * .042, .18), (-.088, s * .040, .06), (-.09, s * .040, .02)], [.036, .028, .022, .024], 'ginger'); ball((-.105, s * .040, .018), (.036, .026, .02), 'ginger')
    h = Vector((-.06, -.02, .415)); q = Quaternion((0, 0, 1), .55)      # facing -x, turned toward you
    at = lambda x, y, z: tuple(h + q @ Vector((x, y, z)))
    ball(h, (.082, .088, .077), 'ginger', rot=q); ball(at(-.06, 0, -.022), (.04, .048, .033), 'ginger', rot=q)
    for s in (-1, 1): ball(at(-.035, s * .045, -.02), (.038, .034, .032), 'ginger', rot=q); rod(at(.004, s * .052, .045), at(.0, s * .066, .125), .036, 'ginger', .004)
    tube([(.14, .02, .03), (.155, -.07, .028), (.10, -.145, .027), (0, -.165, .026), (-.09, -.15, .025), (-.14, -.11, .026)], [.026, .027, .026, .024, .021, .015], 'ginger')
    o = melt(0, 'ginger', .0045, 7, 15000)
    # a white bib and muzzle, and stripes, painted on
    o.data.materials.append(MAT['ivory']); o.data.materials.append(MAT['wood'])
    qi = q.inverted()
    for p in o.data.polygons:
        c = p.center; l = qi @ (c - h); n = p.normal
        bib = c.z < .34 and c.z > .10 and n.x < -.35 and abs(c.y + .0) < .05 and c.x < -.03; paw = c.z < .038 and c.x < -.06; muz = l.x < -.058 and l.z < -.004 and abs(l.y) < .05
        if bib or paw or muz: p.material_index = 1
    for s in (-1, 1):
        e = at(-.067, s * .034, .014); ball(e, (.012, .0165, .0155), 'iris', 18, q); ball(at(-.0765, s * .0345, .014), (.005, .0048, .0125), 'eye', 12, q); ball(at(-.0795, s * .0345 - .004, .019), .0025, 'ivory', 8)
    ball(at(-.101, 0, -.010), (.008, .011, .008), 'nose', 12, q)
    for s in (-1, 1):
        tube([at(-.102, 0, -.018), at(-.1, s * .008, -.027), at(-.094, s * .018, -.028)], .0018, 'black', 6)
        for k in (-1, 0, 1): rod(at(-.085, s * .025, -.018 + k * .006), at(-.075, s * .105, -.012 + k * .018), .0011, 'cream', .0004, 5)
        rod(at(-.009, s * .0535, .062), at(-.006, s * .0645, .108), .019, 'nose', .002)
    grid(lambda u, v: (0, 0, 0), 1, 1, 'brass'); CUR.pop()
    tube([(h.x + .066 * math.cos(a) + .025, h.y + .062 * math.sin(a) + .012, .345 - .012 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 33)], .0075, 'sea', 8); ball((h.x - .045, h.y - .02, .326), .014, 'gold', 14)
cat(); done('cat')

# ---------------------------------------------------------------- scissors, upright and open, biting a sheet of paper
def scissors():
    def arm(s, y):
        ang = math.radians(16) * s; piv = Vector((0, y, .30)); Rm = Matrix.Rotation(ang, 4, 'Y')
        tr = lambda x, z, dy=0: tuple(piv + (Rm @ Vector((x, dy, z))))
        prof = [(-s * .004, .295), (-s * .032, .16), (-s * .034, .0), (-s * .022, -.05), (s * .0, -.07), (s * .014, -.02), (s * .016, .06), (s * .010, .20)]
        b = bmesh.new(); f = [b.verts.new(tr(x, z, -.004)) for x, z in prof]; g = [b.verts.new(tr(x, z, .004)) for x, z in prof]; n = len(prof)
        b.faces.new(f); b.faces.new(g[::-1])
        for i in range(n): b.faces.new([f[i], g[i], g[(i + 1) % n], f[(i + 1) % n]])
        bmesh.ops.recalc_face_normals(b, faces=b.faces); bmesh.ops.bevel(b, geom=b.edges[:], offset=.0012, segments=1, affect='EDGES'); obj(b, 'steel', False)
        tube([tr(-s * .006, -.03), tr(-s * .006, -.08), tr(-s * .012, -.125), tr(-s * .022, -.16)], [.016, .017, .016, .014], 'coral', 14)
        c = (-s * .030, -.222)
        tube([tr(c[0] + .043 * math.cos(a), c[1] + .064 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 41)], .0135, 'coral', 12)
    arm(1, -.005); arm(-1, .005)
    rod((0, -.016, .30), (0, .016, .30), .013, 'brass', n=24)
    for s in (-1, 1): box((s * .10, 0, .012), (.15, .10, .024), 'wood_dark', bevel=.004)
    # the sheet, cut as far as the blades reach
    def sheet(sd):
        return lambda u, v: (sd * (.002 + .05 * max(0, 1 - v * 1.9) ** 1.5 + u * .15), .022 + .012 * u, .36 + .24 * v + .0 * u)
    for sd in (-1, 1): grid(sheet(sd), 10, 12, 'paper', flip=sd < 0)
    for k in range(5): box((0, .018, .50 + k * .022), (.002, .002, .011), 'coral')
scissors(); done('scissors')

# ---------------------------------------------------------------- vest, on a tailor's form
def vest():
    top = [(-90, .30), (-62, .43), (-48, .545), (-32, .52), (-12, .40), (0, .375), (14, .40), (34, .52), (50, .545), (70, .505), (90, .50)]
    A = [q[0] for q in top]; Z = [q[1] for q in top]
    from bisect import bisect
    def ztop(th):                              # th in degrees, -90 the front
        a = ((th + 90) % 360) - 90; a = 180 - a if a > 90 else a; i = min(max(bisect(A, a) - 1, 0), len(A) - 2); k = (a - A[i]) / (A[i + 1] - A[i]); k = k * k * (3 - 2 * k); return Z[i] + (Z[i + 1] - Z[i]) * k
    def body(th, z, g=0):
        a, b = math.cos(math.radians(th)), math.sin(math.radians(th)); w = np.interp(z, [.06, .12, .22, .34, .42, .50, .55], [.150, .146, .132, .156, .158, .118, .088]); d = np.interp(z, [.06, .12, .22, .34, .42, .50, .55], [.10, .098, .088, .106, .094, .062, .026])
        e = .82; return ((w + g) * math.copysign(abs(a) ** e, a), (d + g) * math.copysign(abs(b) ** e, b), z)
    hem = lambda th: .10 - .035 * max(0, 1 - abs(((th + 90 + 180) % 360) - 180 - 0) / 26) if ((th + 270) % 360) < 180 or True else .1
    o = grid(lambda u, v: (lambda th: body(th, hem(th) + (ztop(th) - hem(th)) * v, .004))(-90.0 + 360 * u), 120, 26, 'navy')
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .007; s.offset = 1; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s')
    back = [body(0, 0)]
    # linen form inside, with a turned cap
    lathe([(0, .56), (.02, .575), (.032, .60), (.026, .625), (.0, .635)], 'wood', 32); lathe([(.07, .52), (.052, .545), (.04, .565), (.0, .568)], 'linen', 36)
    grid(lambda u, v: body(360 * u, .09 + .455 * v, -.005), 56, 16, 'linen'); grid(lambda u, v: tuple(Vector(body(360 * u, .09, -.005)) * 1 if v else Vector((0, 0, .09))), 40, 1, 'linen')
    rod((0, 0, .02), (0, 0, .10), .012, 'brass'); lathe([(0, .03), (.10, .022), (.12, .006), (.12, 0)], 'wood_dark', 40)
    for z in (.27, .222, .174, .128): p = body(-90, z, .012); ball(p, (.0085, .004, .0085), 'brass', 14)
    tube([body(-90, z, .0125) for z in np.linspace(.085, .298, 10)], .0016, 'navy2', 6)
    for s in (-1, 1):
        for sx in range(2): pass
        box(body(-90 + s * 33, .19, .013), (.058, .006, .013), 'navy2', Quaternion((0, 0, 1), s * .45), .002); tube([body(-90 + s * k, z, .012) for k, z in ((2, .302), (14, .36), (26, .42), (36, .50))], .0035, 'navy2', 6)
    ph = body(-90 + 34, .405, .014); grid(lambda u, v: (ph[0] - .018 + .036 * u, ph[1] - .004, ph[2] + .03 * v * (1 - abs(2 * u - 1)) + .004), 4, 2, 'coral')
vest(); done('vest')

# ---------------------------------------------------------------- trophy
def trophy():
    box((0, 0, .035), (.21, .21, .07), 'marble', bevel=.008); box((0, 0, .088), (.16, .16, .04), 'marble', bevel=.006)
    box((0, -.1065, .035), (.12, .003, .035), 'gold', bevel=.001)
    lathe([(0, .108), (.06, .108), (.058, .118), (.03, .13), (.016, .155), (.014, .185), (.026, .20), (.014, .215), (.018, .24), (.06, .26), (.105, .305), (.128, .37), (.132, .44), (.126, .49), (.134, .50), (.134, .506), (.124, .506), (.118, .49), (.122, .44), (.115, .37), (.09, .31), (.05, .28), (0, .274)], 'gold', 72)
    for k, z in ((.1345, .44), (.1285, .365)): lathe([(k - .004, z - .006), (k + .002, z), (k - .004, z + .006)], 'gold', 72)
    for s in (-1, 1): tube([(s * .124, 0, .475), (s * .16, 0, .492), (s * .20, 0, .478), (s * .217, 0, .435), (s * .203, 0, .385), (s * .165, 0, .35), (s * .135, 0, .325), (s * .10, 0, .30)], [.009, .011, .012, .012, .012, .011, .010, .009], 'gold', 12); ball((s * .222, 0, .468), .014, 'gold', 14)
    # a star on its front
    b = bmesh.new(); R = []; y = lambda z: -(np.interp(z, [.305, .37, .44], [.105, .128, .132]) + .004)
    for k in range(10): a = math.pi / 2 + k * math.pi / 5; r = .042 if k % 2 == 0 else .018; x, z = r * math.cos(a), .395 + r * math.sin(a); R.append(b.verts.new((x, y(z) * math.sqrt(max(0, 1 - (x / .13) ** 2)) - .002, z)))
    c = b.verts.new((0, -.146, .395))
    for k in range(10): b.faces.new([c, R[k], R[(k + 1) % 10]])
    bmesh.ops.recalc_face_normals(b, faces=b.faces); obj(b, 'gold', False)
trophy(); done('trophy')

# ---------------------------------------------------------------- a thin book, beside a fat one
def book(c, w, h, t, m, yaw=0):
    q = Quaternion((0, 0, 1), yaw); at = lambda x, y, z: tuple(Vector(c) + q @ Vector((x, y, z)))
    for s in (-1, 1): box(at(s * (t / 2 - .003), 0, h / 2), (.006, w, h), m, q, .002)
    box(at(0, -w / 2 + .003, h / 2), (t, .006, h), m, q, .0025); box(at(0, .004, h / 2), (t - .012, w - .022, h - .016), 'page', q)
    for z in (.12, .16, .84): box(at(0, -w / 2 - .0005, h * z), (t * 1.004, .006, .004), 'gold', q)
def thin():
    book((-.13, .02, 0), .25, .34, .115, 'book2'); book((-.045, .02, 0), .23, .30, .052, 'book3'); book((.022, .01, 0), .26, .37, .015, 'book')
    # what holds them up
    box((.085, .02, .006), (.11, .16, .012), 'brass', bevel=.002); box((.036, .02, .10), (.010, .14, .20), 'brass', bevel=.003); tube([(.042, .02, .03), (.075, .02, .05), (.10, .02, .09), (.085, .02, .135), (.045, .02, .155)], .007, 'brass')
    # a pair of fingers' worth: a caliper over the thin one
    for s in (-1, 1): rod((.022 + s * .016, -.03, .385), (.022 + s * .016, -.03, .44), .0022, 'coral'); rod((.022 + s * .016, -.03, .43), (.022 + s * .07, -.03, .43), .0022, 'coral'); rod((.022 + s * .018, -.03, .43), (.022 + s * .036, -.03, .43), 0.0, 'coral', .010)
thin(); done('thin')

# ---------------------------------------------------------------- sin: the apple, bitten
def apple():
    prof = []
    for k in range(49):
        a = -math.pi / 2 + math.pi * k / 48; x, z = math.cos(a), math.sin(a); prof.append((.19 * x * (1 + .06 * z), .19 * z * .93 + .045 * z - .055 * math.exp(-(x / .25) ** 2) * (1 if z > 0 else -.75)))
    o = grid(lambda u, v: (lambda th, p: (p[0] * (1 + .02 * math.cos(5 * th) * max(0, -p[1] / .19 + .2)) * math.cos(th), p[0] * (1 + .02 * math.cos(5 * th) * max(0, -p[1] / .19 + .2)) * math.sin(th), p[1] + .20 - .012 * math.cos(5 * th) * max(0, -p[1] / .19 - .5)))(2 * math.pi * u, prof[round(v * 48)]), 64, 48, 'apple')
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()
    k = len(CUR)
    for x, y, z, r in ((.185, -.09, .28, .068), (.20, -.075, .215, .07), (.175, -.11, .155, .06), (.135, -.15, .235, .05)): ball((x, y, z), r, 'flesh', 28)
    cut = melt(k, 'flesh', .006, 2, 6000); CUR.remove(cut)
    o.data.materials.append(MAT['flesh']); m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = cut; m.solver = 'EXACT'; m.material_mode = 'TRANSFER' if hasattr(m, 'material_mode') else m.material_mode
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(cut)
    for p in o.data.polygons:
        if o.data.materials[p.material_index].name == 'flesh': p.use_smooth = True
    tube([(0, 0, .355), (.004, 0, .40), (.018, 0, .44), (.036, 0, .465)], [.007, .006, .0065, .010], 'stem', 8)
    def leaf(u, v): w = .036 * math.sin(math.pi * u ** .8); s = 2 * v - 1; return (.02 - .13 * u, -.03 * u + s * w, .425 + .07 * math.sin(u * 2.4) - .05 * u + .014 * abs(s))
    grid(leaf, 14, 6, 'leaf')
    lathe([(0, .016), (.13, .014), (.14, .008), (.14, 0)], 'wood_dark', 48)
apple(); done('apple')

# ---------------------------------------------------------------- a record, upright, for words with no thing
def record():
    R0 = .24; c = Vector((0, 0, .285)); tilt = Matrix.Translation(c) @ Matrix.Rotation(math.radians(-9), 4, 'X') @ Matrix.Rotation(math.pi / 2, 4, 'X')
    prof = [(.084, .0030)]; r = .088
    while r < .232: prof += [(r, .0030), (r + .0016, .0022), (r + .0032, .0030)]; r += .0048 if not .150 < r < .156 else .009
    prof += [(.234, .0034), (R0, .0022), (R0, -.0022), (.234, -.0034), (.084, -.003)]
    o = lathe(prof, 'vinyl', 72, smooth=False); o.data.transform(tilt)
    b = bmesh.new(); bmesh.ops.create_circle(b, cap_ends=True, segments=48, radius=.085); bmesh.ops.reverse_faces(b, faces=b.faces) if False else None; b.transform(Matrix.Translation((0, 0, -.0032)) @ Matrix.Rotation(math.pi, 4, 'X')); b.transform(tilt); obj(b, 'vinyl', False)
    for s in (-1, 1): rod((s * .09, .065, .03), (s * .09, .01, .12), .006, 'brass'); rod((s * .09, -.05, .022), (s * .09, .07, .022), .007, 'brass'); rod((s * .09, -.045, .02), (s * .09, -.045, .055), .006, 'brass')
    rod((-.11, .06, .022), (.11, .06, .022), .006, 'brass'); rod((-.11, -.04, .022), (.11, -.04, .022), .006, 'brass')
record(); done('symbol')

# the soft dark where things meet, in their vertices
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; w = bpy.data.worlds.new('w'); sc.world = w
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); sc.cycles.device = 'GPU'
except Exception as e: print(e)
w.light_settings.distance = .16
g = bpy.data.meshes.new('gr'); g.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [[0, 1, 2, 3]]); go = bpy.data.objects.new('gr', g); sc.collection.objects.link(go)
for n, o in PARTS.items():
    for q in PARTS.values(): q.hide_render = q is not o
    ca = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    a = np.empty(len(o.data.vertices) * 4, np.float32); ca.data.foreach_get('color', a); a = a.reshape(-1, 4); a[:, :3] = .30 + .70 * a[:, :3] ** .9; a[:, 3] = 1; ca.data.foreach_set('color', a.ravel())
bpy.data.objects.remove(go)
for q in PARTS.values(): q.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(W, 'words.blend'))
bpy.ops.object.select_all(action='DESELECT')
out = os.path.join(W, 'words.glb'); bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_texcoords=False, export_animations=False)
print(f'[words] {os.path.getsize(out) / 1e6:.2f} MB')
# a contact sheet
import sys
if '--look' in sys.argv:
    for i, o in enumerate(PARTS.values()): o.location = ((i % 5) * .75 - 1.5, 0, -(i // 5) * .85)
    nt = None
    for m in bpy.data.materials:
        b = m.node_tree.nodes['Principled BSDF']; v = m.node_tree.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; mx = m.node_tree.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[6].default_value = b.inputs['Base Color'].default_value; m.node_tree.links.new(v.outputs[0], mx.inputs[7]); m.node_tree.links.new(mx.outputs[2], b.inputs['Base Color'])
    w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.3, .28, .26, 1)
    for x, y, z, e in ((-2, -3, 2.5, 160), (3, -1, 1.5, 70), (0, 2.5, 3, 80)):
        l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.size = 1.2; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (Vector((0, 0, -.2)) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = (0, -6, .7); co.rotation_euler = (Vector((0, 0, -.1)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.angle = math.radians(36)
    sc.render.resolution_x, sc.render.resolution_y = 1600, 800; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.render.filepath = os.path.join(W, 'words.png'); bpy.ops.render.render(write_still=True)

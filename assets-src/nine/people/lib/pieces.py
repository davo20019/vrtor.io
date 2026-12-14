"""Parametric garment and prop pieces. Every piece is a mesh object with:
- per-loop UVs in its own unit square (mapped later to a named swatch of the figure's tile),
- custom property 'swatch' naming the swatch,
- vertex groups for skinning (rigid pieces get one bone at weight 1)."""
import bpy, bmesh, math
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree


def make_mesh(name, verts, faces, uvs=None, swatch='misc', smooth=True):
    """faces: list of vertex index tuples; uvs: list (per face) of per-corner (u,v)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    if uvs is not None:
        uvl = me.uv_layers.new(name='UVMap')
        li = 0
        for p, fu in zip(me.polygons, uvs):
            for k, li_ in enumerate(p.loop_indices):
                uvl.data[li_].uv = fu[k]
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o['swatch'] = swatch
    return o


def grid_surface(name, P, closed_u=False, swatch='misc', uv_scale=(1, 1), flip=False):
    """P[i][j]: rows i (v direction) of points along u (j). Builds quads with uvs (j/(n-1), i/(m-1))."""
    m = len(P); n = len(P[0])
    verts = [p for row in P for p in row]
    faces = []; uvs = []
    nu = n if closed_u else n - 1
    for i in range(m - 1):
        for j in range(nu):
            j2 = (j + 1) % n
            a, b, c, d = i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j
            u0 = j / nu * uv_scale[0]; u1 = (j + 1) / nu * uv_scale[0]
            v0 = i / (m - 1) * uv_scale[1]; v1 = (i + 1) / (m - 1) * uv_scale[1]
            if flip:
                faces.append((a, d, c, b)); uvs.append([(u0, v0), (u0, v1), (u1, v1), (u1, v0)])
            else:
                faces.append((a, b, c, d)); uvs.append([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    return make_mesh(name, verts, faces, uvs, swatch)


def lathe(name, profile, segs=16, swatch='misc', cap_top=False, cap_bottom=False, axis_m=None, a0=0.0, a1=2 * math.pi):
    """profile: list of (r, z) from bottom to top. Revolved about local Z. Optional caps."""
    full = abs(a1 - a0 - 2 * math.pi) < 1e-6
    n = segs if full else segs + 1
    P = []
    for (r, z) in profile:
        row = []
        for j in range(n):
            a = a0 + (a1 - a0) * j / segs
            row.append(Vector((r * math.cos(a), r * math.sin(a), z)))
        P.append(row)
    o = grid_surface(name, P, closed_u=full, swatch=swatch, flip=True)
    me = o.data
    if cap_top or cap_bottom:
        bm = bmesh.new(); bm.from_mesh(me)
        uvl = bm.loops.layers.uv.active
        bm.verts.ensure_lookup_table()
        for cap, row in ((cap_bottom, 0), (cap_top, len(profile) - 1)):
            if not cap or profile[row][0] < 1e-6:
                continue
            vs = [bm.verts[row * n + j] for j in range(n)]
            if row == 0:
                vs = vs[::-1]
            f = bm.faces.new(vs)
            for l in f.loops:
                c = l.vert.co
                l[uvl].uv = (0.5 + 0.5 * c.x / profile[row][0], 0.5 + 0.5 * c.y / profile[row][0])
        bm.to_mesh(me); bm.free()
    if axis_m is not None:
        me.transform(axis_m)
    return o


def ellipsoid(name, center, radii, segs=10, rings=6, swatch='misc', m=None):
    prof = []
    for i in range(rings + 1):
        t = -math.pi / 2 + math.pi * i / rings
        prof.append((max(math.cos(t), 0.0) if 0 < i < rings else 0.0, math.sin(t)))
    o = lathe(name, prof, segs=segs, swatch=swatch)
    o.data.transform(Matrix.Diagonal((radii[0], radii[1], radii[2], 1)))
    if m is not None:
        o.data.transform(m)
    o.data.transform(Matrix.Translation(Vector(center)))
    _merge(o)
    return o


def _merge(o, d=1e-6):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=d)
    bm.to_mesh(o.data); bm.free()


def solidify(o, t):
    md = o.modifiers.new('sol', 'SOLIDIFY'); md.thickness = t; md.offset = 0
    md.use_even_offset = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.modifier_apply(modifier=md.name)


def rigid_weight(o, bone):
    vg = o.vertex_groups.new(name=bone)
    vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')


def weights_fn(o, fn):
    """fn(co) -> dict bone: weight"""
    groups = {}
    for v in o.data.vertices:
        for b, w in fn(v.co).items():
            if w <= 0:
                continue
            if b not in groups:
                groups[b] = o.vertex_groups.get(b) or o.vertex_groups.new(name=b)
            groups[b].add([v.index], w, 'REPLACE')


def transfer_weights(o, src):
    """Copy skin weights from the nearest surface of src (the body)."""
    for vg in src.vertex_groups:
        if not o.vertex_groups.get(vg.name):
            o.vertex_groups.new(name=vg.name)
    md = o.modifiers.new('dt', 'DATA_TRANSFER')
    md.object = src
    md.use_vert_data = True
    md.data_types_verts = {'VGROUP_WEIGHTS'}
    md.vert_mapping = 'POLYINTERP_NEAREST'
    md.layers_vgroup_select_src = 'ALL'
    md.layers_vgroup_select_dst = 'NAME'
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.modifier_apply(modifier=md.name)
    fill_weights(o)


def fill_weights(o, fallback='Bip01 Pelvis'):
    """Vertices left without skin weights collapse to the origin in a skinned glTF (the spike from the coat's
    hem to the floor): give each the weights of the nearest weighted vertex of the same piece, else the pelvis."""
    me = o.data
    tot = [sum(g.weight for g in v.groups) for v in me.vertices]
    bad = [i for i, t in enumerate(tot) if t < 1e-4]
    if not bad:
        return 0
    good = [i for i, t in enumerate(tot) if t >= 1e-4]
    names = {g.index: g.name for g in o.vertex_groups}
    for i in bad:
        co = me.vertices[i].co
        if good:
            j = min(good, key=lambda j: (me.vertices[j].co - co).length_squared)
            ws = [(names[g.group], g.weight) for g in me.vertices[j].groups if g.weight > 0]
        else:
            ws = [(fallback, 1.0)]
        for n, w in ws:
            vg = o.vertex_groups.get(n) or o.vertex_groups.new(name=n)
            vg.add([i], w, 'REPLACE')
    return len(bad)


def bvh_of(obj, deps=True):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg) if deps else obj
    me = ev.to_mesh()
    bm = bmesh.new(); bm.from_mesh(me)
    bm.transform(obj.matrix_world)
    t = BVHTree.FromBMesh(bm)
    bm.free(); ev.to_mesh_clear()
    return t


def tri_count(o):
    me = o.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)

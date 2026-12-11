"""The Terracotta Army's figures, out of two scans (CC BY; SOURCES.md): a body in armour without its head (th1ng), and a
head and shoulders whose back isn't there (pixelmitherer). The head's back, its hair and the robed body are made here.

    blender -b --factory-startup --python-exit-code 1 --python qin.py -- [--look]
      -> work/qin/<part>.glb (body, robe, head1..head4), each at three levels with one set of textures, and
         work/qin/<part>_{color,normal}.png
"""
import math
import os
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
RAW, OUT = os.path.join(HERE, 'raw', 'qin'), os.path.join(HERE, 'work', 'qin')
os.makedirs(OUT, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

bpy.ops.wm.read_factory_settings(use_empty=True)


def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o


def load(n):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(RAW, n + '.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    ms, empties = [o for o in new if o.type == 'MESH'], [o for o in new if o.type != 'MESH']
    for o in ms:
        m = o.matrix_world.copy(); o.parent = None; o.data.transform(m); o.matrix_world = Matrix()
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1:
        bpy.ops.object.join()
    for o in empties:
        bpy.data.objects.remove(o)
    o = bpy.context.view_layer.objects.active
    o.data.materials.clear()
    return o


def co(o):
    a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)


def put(o, a):
    o.data.vertices.foreach_set('co', np.asarray(a, np.float32).ravel()); o.data.update()


def mod(o, kind, **k):
    m = o.modifiers.new('m', kind)
    for a, v in k.items():
        setattr(m, a, v)
    active(o); bpy.ops.object.modifier_apply(modifier=m.name)


def remesh(o, size):
    mod(o, 'REMESH', mode='VOXEL', voxel_size=size, use_smooth_shade=True)


def join(*os_):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_:
        o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]; bpy.ops.object.join(); return os_[0]


def ball(c, r, seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=c); o = bpy.context.object; o.scale = r
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o


def rod(a, b, r0, r1=None, n=20):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r0, radius2=r0 if r1 is None else r1, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o


# ---------------------------------------------------------------- the bodies

def body():
    o = load('b')
    a = co(o)
    lo, hi = a.min(0), a.max(0)
    k = 1.66 / (hi[2] - lo[2])                              # plinth to collar (estimated from the figures' 1.8 to 1.9 m)
    mid = (lo + hi) / 2
    # the plinth's middle is the figure's place
    foot = a[a[:, 2] < lo[2] + .03 * (hi[2] - lo[2])]
    c = (foot.min(0) + foot.max(0)) / 2
    a = (a - [c[0], c[1], lo[2]]) * k
    put(o, a)
    remesh(o, .004)
    return o


def robe(src):
    """The unarmoured man: the same one with his armour worn smooth, crossed lapels and a belt over it."""
    o = src.copy(); o.data = src.data.copy(); bpy.context.collection.objects.link(o)
    remesh(o, .006)
    a = co(o)
    g = o.vertex_groups.new(name='w')
    w = np.clip((a[:, 2] - .62) / .06, 0, 1) * np.clip((1.50 - a[:, 2]) / .05, 0, 1)
    hands = (np.abs(a[:, 0]) > .20) & (a[:, 2] < .98)
    w[hands] = 0
    for i, x in enumerate(w):
        if x > 0:
            g.add([i], float(x), 'REPLACE')
    mod(o, 'SMOOTH', factor=.9, iterations=45, vertex_group='w')
    mod(o, 'LAPLACIANSMOOTH', iterations=6, lambda_factor=1.5, vertex_group='w')
    o.data.update()
    a = co(o); n = np.empty(len(a) * 3, np.float32); o.data.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
    d = np.zeros(len(a))
    front = a[:, 1] < -.02
    # the robe's edge: from his left shoulder across to his right hip, one side a finger's breadth over the other
    line = (a[:, 0] + .03) - (a[:, 2] - 1.10) * .42
    t = (a[:, 2] > .95) & (a[:, 2] < 1.5) & front & (np.abs(a[:, 0]) < .19)
    d += np.where(t, .006 * np.clip(line / .006 + .5, 0, 1), 0)
    # the belt, and the folds above and below it
    tor = np.abs(a[:, 0]) < .23
    z = a[:, 2] - .955
    d += np.where(tor, .012 * np.clip((.030 - np.abs(z)) / .006, 0, 1), 0)
    ph = np.arctan2(a[:, 1], a[:, 0])
    d += np.where(tor & (z > .03) & (z < .2), .004 * np.sin(ph * 14 + a[:, 2] * 22) * np.clip((.2 - z) / .15, 0, 1), 0)
    d += np.where((a[:, 2] > .55) & (z < -.03), .005 * np.sin(ph * 11 + 3 * np.sin(a[:, 2] * 5)) * np.clip((-.03 - z) / .1, 0, 1), 0)
    # sleeves: folds round the arms
    arm = (np.abs(a[:, 0]) > .20) & (a[:, 2] > .95) & (a[:, 2] < 1.4)
    d += np.where(arm, .0018 * np.sin(a[:, 2] * 120 + a[:, 1] * 60 + 2 * np.sin(a[:, 2] * 31)), 0)
    put(o, a + n * d[:, None])
    mod(o, 'SMOOTH', factor=.5, iterations=2)
    return o


# ---------------------------------------------------------------- the heads

def face():
    """The scan's face, full size, its middle (between the ears, at the eyes' height) at the origin, looking to -y."""
    o = load('a')
    a = co(o); lo = a.min(0)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    z = lambda v: v.co.z - lo[2]
    H0, H1 = 1.262, 1.655
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not (H0 < z(v) < H1 and abs(v.co.x - (a[:, 0].min() + a[:, 0].max()) / 2) < .19)], context='VERTS')
    # the collar's tips come up beside the neck: what isn't joined to the face goes
    bm.verts.ensure_lookup_table()
    seen, best = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        st, isl = [v], []
        seen.add(v)
        while st:
            u = st.pop(); isl.append(u)
            for e in u.link_edges:
                w = e.other_vert(u)
                if w not in seen:
                    seen.add(w); st.append(w)
        if len(isl) > 60:
            q = np.array([u.co for u in isl]); print('HEAD island', len(isl), (q.min(0) - [0, 0, lo[2]]).round(3), (q.max(0) - [0, 0, lo[2]]).round(3))
        if len(isl) > len(best):
            best = isl
    keep = set(best)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.data.update()
    return o


def head(base, kind):
    o = base.copy(); o.data = base.data.copy(); bpy.context.collection.objects.link(o)
    a = co(o); lo, hi = a.min(0), a.max(0)
    k = .268 / (hi[2] - lo[2])                              # chin to hair
    cx = (lo[0] + hi[0]) / 2
    a = (a - [cx, lo[1], lo[2]]) * k                        # nose at y = 0, chin at z = 0
    W = a[:, 0].max()
    fx, fz, jaw, nose = {1: (1, 1, 1, 1), 2: (1.06, .98, 1.10, 1.1), 3: (.95, 1.03, .9, .95), 4: (1.02, 1.0, 1.04, 1.18)}[kind]
    t = a[:, 2] / .268
    a[:, 0] *= fx * (1 + (jaw - 1) * np.clip(1 - t * 2.2, 0, 1))
    a[:, 2] *= fz
    near = np.exp(-(a[:, 0] / .022) ** 2) * np.exp(-((t - .42) / .13) ** 2)
    a[:, 1] -= near * (nose - 1) * .05
    put(o, a)
    bm = bmesh.new(); bm.from_mesh(o.data)                  # the collar's points, left and right of the chin
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < .075 and (abs(v.co.x) > .058 + v.co.z * .25 or v.co.z < .05 and v.co.y > .075) or v.co.y > .135 or v.co.z > .262 * fz], context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.data.update(); a = co(o)
    print('HEAD', kind, 'size', (a.max(0) - a.min(0)).round(3), 'tris', len(o.data.polygons))
    D = a[:, 1].max()
    mod(o, 'SOLIDIFY', thickness=.012, offset=-1)
    parts = [o]
    # a skull behind the face, the neck, the hair
    h = a[(a[:, 1] > .07) & (np.abs(a[:, 0]) < .082 * fx) & (a[:, 2] > .05)]      # the solid the rim of the scan closes round
    back = np.array([(.066 * fx * math.cos(t) * math.sin(p), .150 + .075 * math.sin(t) * math.sin(p), (.160 + .098 * math.cos(p)) * fz) for t in np.linspace(0, 2 * math.pi, 24) for p in np.linspace(.1, 2.7, 12)])
    bm = bmesh.new()
    for p in np.concatenate([h, back[back[:, 1] > .1]]):
        bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    hm = bpy.data.meshes.new('hull'); bm.to_mesh(hm); bm.free(); ho = bpy.data.objects.new('hull', hm); bpy.context.collection.objects.link(ho)
    remesh(ho, .004); mod(ho, 'SMOOTH', factor=.5, iterations=8)
    parts.append(ho)
    parts.append(ball((0, .138, .238 * fz), (.074 * fx, .078, .036)))
    parts.append(ball((0, .128, .10 * fz), (.060 * fx, .060, .09)))
    parts.append(rod((0, .115, -.12), (0, .105, .08), .060, .055))
    if kind in (1, 4):                                      # the knot, to the right of the crown, tied
        s = -1 if kind == 1 else 1
        parts.append(ball((s * .035, .105, .288), (.030, .032, .030)))
        parts.append(rod((s * .035, .105, .255), (s * .035, .105, .275), .024, .020))
        parts.append(ball((s * .05, .112, .318), (.021, .024, .023)))
    elif kind == 2:                                         # a plaited knot, flat against the back
        parts.append(ball((0, .195, .20), (.036, .024, .07)))
        parts.append(ball((0, .185, .265), (.028, .03, .03)))
    else:                                                   # a soft cap, tied
        parts.append(ball((0, .125, .225), (.083, .098, .062)))
        parts.append(ball((0, .165, .285), (.04, .045, .028)))
        parts.append(ball((.028, .19, .29), (.022, .028, .018)))
    if kind in (2, 4):                                      # a moustache
        def lip(x, z):
            m = np.hypot(a[:, 0] - x, a[:, 2] - z) < .012
            return a[m, 1].min() if m.any() else .03
        for s in (-1, 1):
            p = [(s * x, lip(s * x, z) + .002, z) for x, z in ((.003, .078), (.018, .074), (.032, .071), (.043, .078))]
            for q0, q1, r0, r1 in zip(p, p[1:], (.005, .0048, .004), (.0048, .004, .0015)):
                parts.append(rod(q0, q1, r0, r1, 8))
    o = join(*parts)
    remesh(o, .0026)
    mod(o, 'SMOOTH', factor=.5, iterations=2)
    # hair: combed strands over what is behind the hairline
    a = co(o); n = np.empty(len(a) * 3, np.float32); o.data.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
    hair = np.clip((a[:, 1] - .118) / .015, 0, 1) * np.clip((a[:, 2] - .06 + (a[:, 1] - .1) * .3) / .02, 0, 1)
    if kind == 3:
        hair *= .25
    ang = np.arctan2(a[:, 0], a[:, 2] - .12)
    d = hair * .0011 * np.sin(ang * 62 + 6 * np.sin(a[:, 1] * 30))
    put(o, a + n * d[:, None])
    return o


# ---------------------------------------------------------------- levels, textures

def unwrap(o):
    active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.004)
    bpy.ops.object.mode_set(mode='OBJECT')


def clay(o, seed):
    """Fired clay, grey with a little buff; earth left in the hollows and dust on what faces up; bits of old paint."""
    m = bpy.data.materials.new('clay'); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links
    b = N['Principled BSDF']; N.remove(b)
    em = N.new('ShaderNodeEmission'); L.new(em.outputs[0], N['Material Output'].inputs[0])
    tc = N.new('ShaderNodeTexCoord'); geo = N.new('ShaderNodeNewGeometry')
    def noisy(scale, detail, off):
        mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (off, off * 2, seed); L.new(tc.outputs['Object'], mp.inputs[0])
        t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; L.new(mp.outputs[0], t.inputs[0]); return t.outputs[0]
    def ramp(src, p0, p1, c0, c1):
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = p0; r.color_ramp.elements[1].position = p1
        r.color_ramp.elements[0].color = (*c0, 1); r.color_ramp.elements[1].color = (*c1, 1); L.new(src, r.inputs[0]); return r.outputs[0]
    def mix(f, a, c, mode='MIX'):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode
        if isinstance(f, float): x.inputs[0].default_value = f
        else: L.new(f, x.inputs[0])
        for s, v in ((6, a), (7, c)):
            if isinstance(v, tuple): x.inputs[s].default_value = (*v, 1)
            else: L.new(v, x.inputs[s])
        return x.outputs[2]
    s = lambda r, g, b: tuple(((v / 255 + .055) / 1.055) ** 2.4 for v in (r, g, b))
    base = mix(ramp(noisy(3.5, 5, 1), .35, .65, (0, 0, 0), (1, 1, 1)), s(140, 138, 138), s(172, 163, 153))
    base = mix(ramp(noisy(11, 6, 4), .42, .72, (0, 0, 0), (.5, .5, .5)), base, s(184, 160, 138))
    base = mix(ramp(noisy(60, 4, 7), .3, .7, (0, 0, 0), (.22, .22, .22)), base, s(90, 86, 84))
    red = ramp(noisy(7, 8, 11), .66, .72, (0, 0, 0), (.45, .45, .45))
    base = mix(red, base, s(138, 84, 66))
    a2 = N.new('ShaderNodeAmbientOcclusion'); a2.inputs['Distance'].default_value = .025; a2.samples = 12
    base = mix(1.0, base, ramp(a2.outputs['AO'], .55, .97, s(120, 110, 100), s(255, 255, 255)), 'MULTIPLY')   # earth left in the hollows
    sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'], sep.inputs[0])
    dust = ramp(sep.outputs[2], .45, .95, (0, 0, 0), (.55, .55, .55))
    base = mix(dust, base, s(196, 184, 168))
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .25; ao.samples = 16
    aoc = ramp(ao.outputs['AO'], .1, .95, (.16, .14, .13), (1, 1, 1))
    base = mix(1.0, base, aoc, 'MULTIPLY')
    L.new(base, em.inputs[0])
    o.data.materials.clear(); o.data.materials.append(m)
    return m


def bake(high, low, name, size):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
        for d in p.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        print(e)
    lm = bpy.data.materials.new('low'); lm.use_nodes = True
    low.data.materials.clear(); low.data.materials.append(lm)
    node = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = node
    for kind, what in (('color', 'EMIT'), ('normal', 'NORMAL')):
        im = bpy.data.images.new(f'{name}_{kind}', size, size, float_buffer=False)
        if kind == 'normal': im.colorspace_settings.name = 'Non-Color'
        node.image = im
        bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=what, use_selected_to_active=True, cage_extrusion=.012, max_ray_distance=.04, margin=8)
        im.filepath_raw = os.path.join(OUT, f'{name}_{kind}.png'); im.file_format = 'PNG'; im.save()
    low.data.materials.clear()


def levels(high, name, counts, size, seed):
    for q in bpy.data.objects:                              # alone: the others stand in the same place, and would shade it
        q.hide_render = q is not high
    high.location = (0, 0, 0)
    clay(high, seed)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48
    ca = high.data.color_attributes.new('clay', 'FLOAT_COLOR', 'POINT'); high.data.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); bpy.context.view_layer.objects.active = high
    bpy.ops.object.bake(type='EMIT', target='VERTEX_COLORS')
    m = bpy.data.materials.new('clay2'); m.use_nodes = True; nt = m.node_tree
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'clay'; em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(a.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs[0])
    high.data.materials.clear(); high.data.materials.append(m)
    low = high.copy(); low.data = high.data.copy(); bpy.context.collection.objects.link(low); low.name = name + '_0'; low.hide_render = False
    mod(low, 'DECIMATE', ratio=counts[0] / len(low.data.polygons) / (2 if len(low.data.polygons[0].vertices) == 4 else 1))
    mod(low, 'TRIANGULATE')
    unwrap(low)
    for p in low.data.polygons: p.use_smooth = True
    bake(high, low, name, size)
    out = [low]
    for i, c in enumerate(counts[1:], 1):
        q = low.copy(); q.data = low.data.copy(); bpy.context.collection.objects.link(q); q.hide_render = False; q.name = f'{name}_{i}'
        mod(q, 'DECIMATE', ratio=c / len(low.data.polygons))
        out.append(q)
    print('LEVELS', name, [len(q.data.polygons) for q in out], flush=True)
    bpy.ops.object.select_all(action='DESELECT')
    for q in out: q.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), use_selection=True, export_materials='NONE', export_yup=True, export_tangents=False, export_vertex_color='NONE')
    for q in out: bpy.data.objects.remove(q)
    return out


def horse():
    """A chariot horse (after photographs; sizes estimated): no scan of one is free to use."""
    p = [ball((0, 0, 1.04), (.275, .62, .28)), ball((0, -.50, 1.06), (.235, .27, .30)), ball((0, -.62, 1.02), (.17, .2, .2)), ball((0, .50, 1.09), (.26, .33, .29))]
    for i in range(9):                                  # the neck, deep and narrow, arched
        t = i / 8
        p.append(ball((0, -.52 - .34 * t ** .9, 1.16 + .43 * t ** 1.1), (.135 - .045 * t, .215 - .085 * t, .17 - .03 * t), 24))
    p += [ball((0, -.90, 1.58), (.088, .13, .115)), rod((0, -.93, 1.57), (0, -1.19, 1.24), .088, .062), ball((0, -1.20, 1.235), (.062, .07, .062)), ball((0, -1.17, 1.19), (.05, .055, .04))]
    for s in (-1, 1):
        p += [ball((s * .045, -.96, 1.465), (.05, .105, .105)), ball((s * .078, -1.0, 1.555), (.022, .035, .028)), ball((s * .052, -1.235, 1.245), (.02, .02, .022))]
        p += [rod((s * .05, -.86, 1.66), (s * .062, -.89, 1.80), .036, .012, 12), ball((s * .052, -.865, 1.70), (.03, .032, .05), 16)]
        p += [ball((s * .04, -.955, 1.665), (.035, .06, .025), 16)]         # the forelock, parted
        # forelegs
        p += [ball((s * .165, -.46, .98), (.10, .15, .24)), rod((s * .155, -.47, .95), (s * .15, -.48, .56), .092, .060), ball((s * .15, -.485, .545), (.062, .068, .075)),
              rod((s * .15, -.48, .53), (s * .15, -.475, .16), .048, .042), ball((s * .15, -.475, .145), (.052, .06, .055)), rod((s * .15, -.485, .13), (s * .15, -.51, .07), .045, .05), rod((s * .15, -.515, .08), (s * .15, -.53, 0), .055, .075)]
        # hind legs
        p += [ball((s * .165, .52, .92), (.115, .22, .28)), rod((s * .165, .52, .82), (s * .16, .67, .58), .115, .062), ball((s * .16, .69, .565), (.055, .075, .08)),
              rod((s * .16, .69, .54), (s * .155, .62, .16), .050, .044), ball((s * .155, .615, .145), (.052, .06, .055)), rod((s * .155, .605, .13), (s * .155, .575, .07), .045, .05), rod((s * .155, .57, .08), (s * .155, .555, 0), .055, .075)]
    # the mane, cropped; the tail, knotted up
    for i in range(14):
        t = i / 13
        p.append(ball((0, -.36 - .44 * t, 1.33 + .37 * t ** 1.05), (.022, .07, .055), 12))
    p += [rod((0, .78, 1.22), (0, .90, 1.08), .055, .06, 12), rod((0, .90, 1.10), (0, .92, .70), .06, .045, 12), ball((0, .92, .86), (.055, .06, .06), 16), ball((0, .92, .66), (.045, .05, .07), 16)]
    o = join(*p)
    remesh(o, .011)
    mod(o, 'SMOOTH', factor=.6, iterations=7)
    return o


def look(parts):
    """All of them beside each other."""
    w = bpy.data.worlds.new('w'); sc = bpy.context.scene; sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .36, .38, 1)
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 3; l.angle = .5; lo = bpy.data.objects.new('s', l); bpy.context.collection.objects.link(lo); lo.rotation_euler = (.7, .2, -.5)
    g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.35, .33, .31, 1); g.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .85
    x = 0
    for o, n in parts:
        o.data.materials.clear(); o.data.materials.append(g)
        o.location = (x, 0, 0 if n != 'head' else 1.0); x += .95 if n != 'head' else .4
        if n == 'head': o.location.x -= .1; o.rotation_euler.z = .0
    c = bpy.data.cameras.new('c'); co_ = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(co_); sc.camera = co_; c.type = 'ORTHO'; c.ortho_scale = 4.0
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.render.resolution_x, sc.render.resolution_y = 1500, 720
    for i, (p, r) in enumerate((((1.6, -8, .95), (math.pi / 2, 0, 0)), ((1.6, 8, .95), (math.pi / 2, 0, math.pi)))):
        co_.location = p; co_.rotation_euler = r; sc.render.filepath = os.path.join(OUT, f'look{i}.png'); bpy.ops.render.render(write_still=True)


B = body(); R = robe(B)
q = co(B); q = q[q[:, 2] > 1.58]; print('COLLAR', q.min(0).round(3), q.max(0).round(3))
f0 = face()
Hh = horse()
hs = [head(f0, k) for k in (1, 2, 3, 4)]
f0.hide_render = True; f0.location.z = -10
if '--look' in ARGS:
    B.hide_render = True
    look([(Hh, 'b'), (R, 'b')] + [(h, 'head') for h in hs])
else:
    levels(B, 'body', (9000, 1800, 260), 1024, 1)
    levels(R, 'robe', (8000, 1600, 240), 1024, 2)
    levels(Hh, 'horse', (7000, 1500, 260), 1024, 9)
    for i, h in enumerate(hs):
        levels(h, f'head{i + 1}', (4200, 700, 110), 512, 3 + i)

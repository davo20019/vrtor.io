"""Headless-Blender helpers for rooms.py: geometry in metres, baked light, glTF out.

Frame: x right, y into the wall the work is on (the wall's face at y = 0, you at y < 0), z up from the floor.
The app turns it to x right, y up, z into the wall (packages/gallery/src/room.js).

Materials named bk_* are lightmapped: every such mesh is joined into one, unwrapped once more for the light, and the
light that falls on it (bounces included, its own colour not) is baked by Cycles. em_* shine, pr_* are ordinary.
Objects named oc_* only cast shadow and colour into the bake; they aren't exported.
"""
import json
import math
import os

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, 'work')
PH = os.path.join(HERE, 'raw', 'ph')
MATS, SCALE = {}, {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear(); SCALE.clear()
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)


def lin(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def img(path, data=False):
    i = bpy.data.images.load(path)
    if data:
        i.colorspace_settings.name = 'Non-Color'
    return i


def mat(name, color=None, image=None, normal=None, rough=0.8, metal=0.0, emit=0.0, scale=1.0, nstr=1.0):
    """scale: metres one repeat of the texture covers (meshes without UVs of their own get them by it)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if color:
        b.inputs['Base Color'].default_value = (*lin(color), 1)
    if image:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(image)
        if emit:
            nt.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        else:
            nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(normal, True)
        n = nt.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = nstr
        nt.links.new(t.outputs['Color'], n.inputs['Color']); nt.links.new(n.outputs['Normal'], b.inputs['Normal'])
    if emit:
        if color:
            b.inputs['Emission Color'].default_value = (*lin(color), 1)
        b.inputs['Emission Strength'].default_value = emit
    MATS[name] = m; SCALE[name] = scale
    return name


def mesh(name, verts, faces, material, smooth=False, uvs=None):
    """faces: vertex index lists; material: a name or one per face; uvs: per face, per corner, or None for by-size."""
    names = [material] * len(faces) if isinstance(material, str) else list(material)
    slots = list(dict.fromkeys(names))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    for s in slots:
        me.materials.append(MATS[s])
    uv = me.uv_layers.new(name='UVMap')
    me.update()
    for k, p in enumerate(me.polygons):
        p.use_smooth = smooth
        p.material_index = slots.index(names[k])
        s = SCALE[names[k]]
        n = p.normal
        ax = max(range(3), key=lambda a: abs(n[a]))
        for c, li in enumerate(p.loop_indices):
            if uvs is not None and uvs[k] is not None:
                uv.data[li].uv = uvs[k][c]
            else:
                v = me.vertices[me.loops[li].vertex_index].co
                uv.data[li].uv = (v.y / s, v.z / s) if ax == 0 else (v.x / s, v.z / s) if ax == 1 else (v.x / s, v.y / s)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def box(name, x0, x1, y0, y1, z0, z1, material, skip=''):
    """A box; skip: faces left out, of 'xXyYzZ' (low and high sides)."""
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = {'x': [0, 1, 3, 2], 'X': [4, 6, 7, 5], 'y': [0, 4, 5, 1], 'Y': [2, 3, 7, 6], 'z': [0, 2, 6, 4], 'Z': [1, 5, 7, 3]}
    return mesh(name, v, [q for k, q in f.items() if k not in skip], material)


def quad(name, a, b, c, d, material, uv=None):
    return mesh(name, [a, b, c, d], [[0, 1, 2, 3]], material, uvs=[uv] if uv else None)


PIC = [(0, 0), (1, 0), (1, 1), (0, 1)]


def grid(name, fn, us, vs, material, smooth=True, flip=False, uvfn=None):
    """A surface fn(u, v) -> (x, y, z) over the lists us, vs."""
    vs_, fs, uvs = [], [], []
    for u in us:
        for v in vs:
            vs_.append(fn(u, v))
    n = len(vs)
    for i in range(len(us) - 1):
        for j in range(n - 1):
            q = [i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1]
            c = [(us[i], vs[j]), (us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), (us[i], vs[j + 1])]
            if flip:
                q, c = q[::-1], c[::-1]
            fs.append(q)
            uvs.append([uvfn(*p) for p in c] if uvfn else None)
    return mesh(name, vs_, fs, material, smooth, uvs)


def cuts(xs, more, least=1e-3):
    """The list xs with `more` cut into it; of xs, those that fall too near one of these are left out."""
    more = sorted(more)
    ends = (xs[0], xs[-1])
    gap = (xs[1] - xs[0]) * .3
    return sorted(more + [x for x in xs if (x in ends and all(abs(x - m) > least for m in more)) or all(abs(x - m) > gap for m in more)])


def relief(name, fn, us, vs, raised, h, material):
    """A surface fn(u, v, height) with parts of it, whole cells where raised(u, v) is true, standing out by h: one skin with
    the sides of what stands out. (A strip hung before a wall leaves dark wall behind it, and that dark leaks out from
    under its edges in the baked light, and in a headset you see behind it.)"""
    nu, nv = len(us) - 1, len(vs) - 1
    up = [[bool(raised((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) for j in range(nv)] for i in range(nu)]
    vid, vv, fs = {}, [], []
    def at(i, j, k):
        if (i, j, k) not in vid:
            vid[i, j, k] = len(vv); vv.append(fn(us[i], vs[j], h * k))
        return vid[i, j, k]
    for i in range(nu):
        for j in range(nv):
            k = int(up[i][j])
            fs.append([at(i, j, k), at(i + 1, j, k), at(i + 1, j + 1, k), at(i, j + 1, k)])
    top = mesh(name, vv, fs, material, True)
    sv, sf = [], []
    def wall_(a, b, flip):
        k = len(sv)
        sv.extend([fn(*a, 0), fn(*b, 0), fn(*b, h), fn(*a, h)])
        sf.append([k + 3, k + 2, k + 1, k] if flip else [k, k + 1, k + 2, k + 3])
    for i in range(nu):
        for j in range(nv):
            if i + 1 < nu and up[i][j] != up[i + 1][j]:
                wall_((us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), up[i][j])
            if j + 1 < nv and up[i][j] != up[i][j + 1]:
                wall_((us[i], vs[j + 1]), (us[i + 1], vs[j + 1]), not up[i][j])
    if sf:
        mesh(name + 'side', sv, sf, material)
    return top


def lathe(name, cx, cy, prof, material, a0=0.0, a1=2 * math.pi, seg=48, smooth=False, flip=False):
    """(radius, z) profile turned about the vertical through (cx, cy), from angle a0 to a1 (0 = +x, pi/2 = +y)."""
    n = max(2, round(seg * abs(a1 - a0) / (2 * math.pi)))
    return grid(name, lambda a, k: (cx + prof[int(k)][0] * math.cos(a), cy + prof[int(k)][0] * math.sin(a), prof[int(k)][1]),
                list(np.linspace(a0, a1, n + 1)), list(range(len(prof))), material, smooth, flip)


def frame(name, cx, cz, w, h, y, prof, parent_mat):
    """A mitred picture frame round an opening w x h centred on (cx, cz): prof is [(out, forward, material)], metres
    out from the opening and forward of y."""
    sg = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    vs, fs, ms, uvs = [], [], [], []
    for out, fwd, _ in prof:
        for sx, sz in sg:
            vs.append((cx + sx * (w / 2 + out), y - fwd, cz + sz * (h / 2 + out)))
    dist = 0
    for k in range(len(prof) - 1):
        d2 = dist + math.dist(prof[k][:2], prof[k + 1][:2])
        for c in range(4):
            c2 = (c + 1) % 4
            q = [k * 4 + c, k * 4 + c2, (k + 1) * 4 + c2, (k + 1) * 4 + c]
            fs.append(q[::-1]); ms.append(prof[k + 1][2] or parent_mat)
            L = lambda i: vs[i][0] if c in (0, 2) else vs[i][2]
            uv = [(L(q[0]) / .4, dist / .4), (L(q[1]) / .4, dist / .4), (L(q[2]) / .4, d2 / .4), (L(q[3]) / .4, d2 / .4)]
            uvs.append(uv[::-1])
        dist = d2
    return mesh(name, vs, fs, ms, False, uvs)


def area(x, y, z, look, w, h, watts, color='#ffffff', spread=math.pi):
    from mathutils import Vector
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = w; l.size_y = h
    l.energy = watts; l.color = lin(color); l.spread = spread
    o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o)
    o.location = (x, y, z)
    o.rotation_euler = (Vector(look) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
    return o


def spot(x, y, z, look, watts, angle, blend=0.5, radius=0.05, color='#fff1de'):
    from mathutils import Vector
    l = bpy.data.lights.new('s', 'SPOT'); l.energy = watts; l.spot_size = math.radians(angle); l.spot_blend = blend
    l.shadow_soft_size = radius; l.color = lin(color)
    o = bpy.data.objects.new('s', l); bpy.context.collection.objects.link(o)
    o.location = (x, y, z)
    o.rotation_euler = (Vector(look) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
    return o


def point(x, y, z, watts, radius=0.02, color='#ffb46b'):
    l = bpy.data.lights.new('p', 'POINT'); l.energy = watts; l.shadow_soft_size = radius; l.color = lin(color)
    o = bpy.data.objects.new('p', l); bpy.context.collection.objects.link(o)
    o.location = (x, y, z)
    return o


def gpu(samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 5
    sc.cycles.sample_clamp_indirect = 6
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'METAL'; p.get_devices()
        for d in p.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('[room] no GPU', e)


def face_in(room, others, eyes=()):
    """Turns round the faces that look out of the room: those from whose front rays escape that don't from their
    back, and those that look at the wall they lie on.
    (The bake lights a face's front, so one the wrong way round would be black.)
    Then those that the eyes, places a visitor can look from, see from behind more than from in front."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    vs, fs = [], []
    for o in [room] + others:
        k = len(vs)
        vs += [o.matrix_world @ v.co for v in o.data.vertices]
        fs += [[k + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(vs, fs)
    n = 24
    sphere = []
    for i in range(n):                      # a hemisphere about +z
        z = (i + .5) / n; r = math.sqrt(1 - z * z); a = i * 2.39996
        sphere.append((r * math.cos(a), r * math.sin(a), z))
    bm = bmesh.new(); bm.from_mesh(room.data); bm.normal_update()
    def out(c, d):
        """How many of the rays out of that side escape, and how far the others go (the middle one, to 5 m)."""
        u = d.orthogonal().normalized(); w = d.cross(u)
        hits = [tree.ray_cast(c + d * .004, u * x + w * y + d * z, 200)[3] for x, y, z in sphere]
        return sum(h is None for h in hits) / n, sorted(5 if h is None else min(h, 5) for h in hits)[n // 2]
    bad = []
    for f in bm.faces:
        if f.calc_area() < 1e-7:
            continue
        d = f.normal.copy()
        # at its middle and half way to each corner (some): a thing hung before its middle shouldn't turn a wall round
        mid = f.calc_center_median(); cs = [v.co for v in f.verts]
        pts = [mid] + [mid.lerp(v, .75) for v in cs[::max(1, len(cs) // 4)]]
        votes = 0
        for c in pts:
            e, far = out(c, d)
            if e > .3 or far < .5:
                e2, far2 = out(c, -d)
                # looking outside, or at the wall it lies on
                votes += e2 < e - .3 or (far < .5 and e2 < .3 and far2 > .4 and far2 > 3 * far)
        if votes > .6 * len(pts):
            bad.append(f)
    bmesh.ops.reverse_faces(bm, faces=bad)
    bm.normal_update()
    wrong = []
    for f in bm.faces if eyes else ():
        mid = f.calc_center_median(); d = f.normal; votes = 0
        for c in [mid] + [mid.lerp(v.co, .8) for v in f.verts]:
            for e in eyes:
                to = Vector(e) - c
                far = to.length; to /= far
                side = to.dot(d)
                if abs(side) < .03:
                    continue
                start = c + d * (.003 if side > 0 else -.003) + to * .001
                if tree.ray_cast(start, to, far - .004)[0] is None:
                    votes += 1 if side > 0 else -1
        if votes < 0:
            wrong.append(f)
    bmesh.ops.reverse_faces(bm, faces=wrong)
    bm.to_mesh(room.data); bm.free(); room.data.update()
    print(f'[room] turned {len(bad)} faces, then {len(wrong)} seen from behind')


def share(room, size, margin, weight, least=3.5):
    """Shares the light's picture out anew: weight(x, y, z) is how finely a place is drawn (1, or less for what is only
    seen from afar), and no piece is left thinner than `least` texels. (A face thinner than a texel gets no light of
    its own but some neighbour's, often a hidden one's: black stripes along thin mouldings.)"""
    from bpy_extras.bmesh_utils import bmesh_linked_uv_islands
    bm = bmesh.new(); bm.from_mesh(room.data)
    uv = bm.loops.layers.uv['Lightmap']
    isles = []
    for isle in bmesh_linked_uv_islands(bm, uv):
        loops = [l for f in isle for l in f.loops]
        p = np.array([l[uv].uv[:] for l in loops], float)
        a3 = sum(f.calc_area() for f in isle)
        a2 = 0.
        for f in isle:
            q = np.array([l[uv].uv[:] for l in f.loops]); r = np.roll(q, -1, 0)
            a2 += abs((q[:, 0] * r[:, 1] - q[:, 1] * r[:, 0]).sum()) / 2
        if a3 < 1e-9 or a2 < 1e-14:
            continue
        mid = np.mean([f.calc_center_median()[:] for f in isle], 0)
        p = (p - p.mean(0)) * math.sqrt(a3 / a2) * weight(*mid)      # in metres, as they count
        _, ax = np.linalg.eigh(np.cov(p.T)) if len(p) > 1 else (0, np.eye(2))
        p = p @ ax[:, ::-1]                                          # long side along u
        edge = 0.
        for f in isle:
            for l in f.loops:
                if l.link_loop_radial_next is l or l.link_loop_radial_next.face not in isle:
                    edge += l.edge.calc_length() * weight(*mid)
        isles.append([loops, p, a3 * weight(*mid) ** 2, edge])
    texel = math.sqrt(sum(i[2] for i in isles) / (.5 * size * size))
    for i in isles:
        loops, p, a, edge = i
        want = least * texel
        wide = a / max(edge / 2, 1e-6)                               # of a strip, its width
        box = np.ptp(p, axis=0)
        if box[1] < want * 1.5 or wide >= want:                      # straight: stretched across
            for k in range(2):
                p[:, k] *= max(1, want / max(box[k], 1e-6))
        else:                                                        # bent: all of it larger
            p *= min(3, want / wide)
        for l, (x, y) in zip(loops, p):
            l[uv].uv = (x * .02, y * .02)
    bm.to_mesh(room.data); bm.free()
    bpy.ops.object.select_all(action='DESELECT'); room.select_set(True); bpy.context.view_layer.objects.active = room
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    print(f'[room] light: {len(isles)} pieces, a texel about {texel * 100:.1f} cm where it counts')


def finish(name, size=2048, samples=512, margin=0.003, extra=None, eyes=(), alt=None, turn=True, weight=None):
    """Joins, unwraps, bakes and writes work/<name>_light.npy and work/<name>.glb. alt(), if given, changes the
    lights for a second bake (work/<name>_light2.npy)."""
    names = lambda o: [m.name for m in o.data.materials]
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    baked = [o for o in objs if names(o)[0].startswith('bk_')]
    bpy.ops.object.select_all(action='DESELECT')
    for o in baked:
        o.select_set(True)
    bpy.context.view_layer.objects.active = baked[0]
    bpy.ops.object.join()
    room = baked[0]; room.name = 'baked'
    if turn:
        face_in(room, [o for o in objs if o not in baked and not o.name.startswith(('oc_', 'vc_'))], eyes)
    lm = room.data.uv_layers.new(name='Lightmap'); room.data.uv_layers.active = lm
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    if weight:
        share(room, size, margin, weight)
    image = bpy.data.images.new('light', size, size, float_buffer=True, alpha=False)
    nodes = []
    for m in room.data.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = image
        # The colour textures keep the first UVs while the second are the bake's.
        u = m.node_tree.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'
        for t in m.node_tree.nodes:
            if t.type == 'TEX_IMAGE' and t is not n:
                m.node_tree.links.new(u.outputs['UV'], t.inputs['Vector'])
        for x in m.node_tree.nodes:
            x.select = False
        n.select = True; m.node_tree.nodes.active = n
        nodes.append((m, n))
    gpu(samples)
    bpy.ops.object.select_all(action='DESELECT'); room.select_set(True); bpy.context.view_layer.objects.active = room
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True)
    px = np.empty(size * size * 4, np.float32); image.pixels.foreach_get(px)
    np.save(os.path.join(WORK, f'{name}_light.npy'), px.reshape(size, size, 4)[::-1, :, :3].astype(np.float16))
    if alt:
        undo = alt()
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True)
        image.pixels.foreach_get(px)
        np.save(os.path.join(WORK, f'{name}_light2.npy'), px.reshape(size, size, 4)[::-1, :, :3].astype(np.float16))
        if undo:
            undo()
    # vc_*: statues, their light in their vertices (its square root, over 2: up to 4 times full light).
    vcs = [o for o in bpy.data.objects if o.name.startswith('vc_')]
    for o in vcs:
        ca = o.data.color_attributes.new('Light', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = ca
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
        a = np.empty(len(o.data.vertices) * 4, np.float32); ca.data.foreach_get('color', a)
        a = a.reshape(-1, 4); a[:, :3] = np.sqrt(np.clip(a[:, :3], 0, 4)) / 2; a[:, 3] = 1
        ca.data.foreach_set('color', a.ravel())
    for m, n in nodes:
        m.node_tree.nodes.remove(n)
    if extra:
        extra(room)
    room.data.uv_layers.active = room.data.uv_layers['UVMap']
    room.data.uv_layers['UVMap'].active_render = True
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA') or o.name.startswith('oc_'):
            bpy.data.objects.remove(o)
    out = os.path.join(WORK, f'{name}.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True, export_image_format='JPEG',
                              export_image_quality=85, export_vertex_color='ACTIVE' if vcs else 'NONE')
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
    print(f'[room] {name}: {tris} triangles, {os.path.getsize(out) / 1e6:.2f} MB')

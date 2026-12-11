"""Challenger's cabin: NASSP's mesh made light enough for a headset, lit, and written for the page.
    blender -b --factory-startup --python cabin.py -- WORK OUT [quick]      -> OUT/cabin.dat, OUT/cabin.json
Axes in the file: x right, y up, z forward (out of the windows), metres from NASSP's middle of the cabin.

A vertex is 28 bytes: position 3 x float32; normal 3 x int8, sheet uint8; uv 2 x uint16 (0 to 1); light 4 x uint8 (the day through
the windows, the day through the open hatch, the floodlights, all under sqrt; 255); control uint16, tint uint16 (565)."""
import gzip
import json
import math
import os
import re
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Vector

work, out = sys.argv[sys.argv.index('--') + 1:][:2]
quick = 'quick' in sys.argv
z = np.load(f'{work}/mesh.npz')
d = json.load(open(f'{work}/mesh.json'))
meta, colours = d['groups'], d['colours']
pack = json.load(open(f'{work}/pack.json'))
controls = json.load(open(f'{work}/controls.json'))
owner = {g: i + 1 for i, r in enumerate(controls) for g in r['groups']}

# Not wanted: the outside skin (the page has its own), and what's stowed or see-through.
DROP = re.compile(r'^(HullMain|HullSide|HullTop|RCS(nozzles|Mounts).*|COAS_.*ovhd|zzzCOAS.*|COAS_Reticle.*|LightsRail|HatchWall|Panel4_DSKY|WindowShade.*|Panel1_Tapemeter_.*)$')
# How much of each heavy part is kept.
THIN = [(r'^SwitchHolder', 0.16), (r'^Screws', 0.10), (r'^WindowsInner', 0.35), (r'^Switch_Guards', 0.25), (r'^TalkBacks_Frame', 0.35), (r'^OvhdMarkings|^LPD', 0.5),
        (r'^CB_', 0.3), (r'^FDAIBall_', 0.5), (r'^COAS', 0.5), (r'^TTCA_.*Body', 0.6), (r'^TW_', 0.4), (r'^Rot_', 0.55), (r'^ACA', 0.6), (r'^Water_Control', 0.7),
        (r'^Armrest|^ArmRest', 0.6), (r'^DSKY_Frame', 0.5), (r'^Sw_', 0.65), (r'^ORDEAL', 0.6)]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
images, mats = {}, {}


def material(tex, mat):
    k = tex or f'#{mat}'
    if k in mats:
        return mats[k]
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.8
    if tex:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(f'{work}/tex/{tex}.png')
        m.node_tree.links.new(n.outputs[0], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*tint(mat), 1)
    mats[k] = m
    return m


EXTRA = dict(WhiteDot=(0.93, 0.92, 0.88), GuardWhite=(0.90, 0.89, 0.86), GuardBlack=(0.10, 0.10, 0.11))


def tint(mat):
    c = colours.get(mat, [[0.6, 0.6, 0.6, 1]])[0][:3]
    if mat == 'HatchSkin':
        c = (0.42, 0.42, 0.40)
    if mat == 'LPD':
        c = (0.55, 0.40, 0.06)
    if mat == 'WindowsRim':
        c = (0.16, 0.16, 0.17)
    if re.match(r'L1[01]_', mat or ''):
        c = (0.16, 0.21, 0.30)
    elif re.match(r'L\d\d_', mat or ''):
        c = (0.18, 0.157, 0.141)
    if mat in EXTRA:
        c = EXTRA[mat]
    if mat == 'TempColor':
        c = (0.45, 0.43, 0.38)
    return tuple(c)


objs = []
for i, g in enumerate(meta):
    P, N, UV, T = (z[f'{i}{k}'] for k in ('P', 'N', 'UV', 'T'))
    n = g['name']
    if n == 'FwdHatch':
        g['tex'], g['mat'] = None, 'HatchSkin'
    if not len(T) or DROP.match(n):
        continue
    me = bpy.data.meshes.new(n)
    me.from_pydata(P[:, [0, 2, 1]].tolist(), [], T.tolist())
    idx = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get('vertex_index', idx)
    uv = me.uv_layers.new(name='uv')
    u = UV[idx].copy()
    if len(u):
        u[:, 1] = 1 - u[:, 1]
    uv.data.foreach_set('uv', u.ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.normals_split_custom_set_from_vertices(N[:, [0, 2, 1]].tolist())
    me.materials.append(material(g['tex'], g['mat']))
    o = bpy.data.objects.new(n, me)
    scene.collection.objects.link(o)
    o['control'] = owner.get(n, 0)
    o['tex'] = g['tex'] or ''
    o['mat'] = g['mat'] or ''
    keep = next((k for r, k in THIN if re.search(r, n)), 1)
    if keep < 1 and len(T) > 60:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(me)
        bm.free()
        mod = o.modifiers.new('thin', 'DECIMATE')
        mod.ratio = keep
        dg = bpy.context.evaluated_depsgraph_get()
        new = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        o.modifiers.clear()
        o.data = new
        # Hard edges again, where the faces turn sharply.
        bm = bmesh.new()
        bm.from_mesh(new)
        for e in bm.edges:
            e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(38))
        bm.to_mesh(new)
        bm.free()
        new.polygons.foreach_set('use_smooth', [True] * len(new.polygons))
    # The wide faces, cut up fine enough to hold the light.
    if not owner.get(n) or n in ('FwdHatchInner', 'UpperHatch'):
        bm = bmesh.new()
        bm.from_mesh(o.data)
        limit = 0.10 if n.startswith(('HullInterior', 'Lefthand', 'Righthand')) else 0.11
        for _ in range(6):
            long_ = [e for e in bm.edges if e.calc_length() > limit]
            if not long_:
                break
            bmesh.ops.subdivide_edges(bm, edges=long_, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        bm.to_mesh(o.data)
        bm.free()
    objs.append(o)

tris = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
print('triangles', tris)
if 'count' in sys.argv:
    from collections import Counter
    c = Counter()
    for o in objs:
        c[re.sub(r'[_\d].*', '', o.name)] += sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(c.most_common(40))
    sys.exit()

# ---------------------------------------------------------------- what else was aboard, from the photographs
pass

# ---------------------------------------------------------------- the light
pr = bpy.context.preferences.addons['cycles'].preferences
pr.compute_device_type = 'METAL'
pr.get_devices()
for dev in pr.devices:
    dev.use = True
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
scene.cycles.samples = 64 if quick else 900
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 5
scene.cycles.use_denoising = False
# A shell round the cabin, so light comes in only by the windows and the hatch.
shellm = bpy.data.materials.new('shell')
shellm.use_nodes = True
shellm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1)


def plane(name, pts, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(p[0], p[2], p[1]) for p in pts], [], [list(range(len(pts)))])
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


x0, x1, y0, y1, z0, z1 = -1.6, 1.6, -1.15, 1.75, -0.95, 1.2
for q in ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], [(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)],
          [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1 + 0.7), (x0, y1, z1 + 0.7)], [(x0, y0, z0), (x1, y0, z0), (x1, y0, 1.7), (x0, y0, 1.7)]):
    plane('shell', q, shellm)


def emitter(power, colour=(1, 1, 1)):
    m = bpy.data.materials.new('glow')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    e = t.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value = (*colour, 1)
    # The ground lights upward: what comes through a window comes from below the skyline.
    geo = t.nodes.new('ShaderNodeNewGeometry')
    sep = t.nodes.new('ShaderNodeSeparateXYZ')
    t.links.new(geo.outputs['Incoming'], sep.inputs[0])
    ramp = t.nodes.new('ShaderNodeMapRange')
    ramp.inputs['From Min'].default_value = -0.20
    ramp.inputs['From Max'].default_value = 0.05
    ramp.inputs['To Min'].default_value = 0.0
    ramp.inputs['To Max'].default_value = power
    t.links.new(sep.outputs['Z'], ramp.inputs['Value'])
    t.links.new(ramp.outputs[0], e.inputs[1])
    o = t.nodes.new('ShaderNodeOutputMaterial')
    t.links.new(e.outputs[0], o.inputs[0])
    return m


day = emitter(6.0)
windows = [plane('window', [(s * a, b, c) for a, b, c in ((0.44, 0.74, 1.99), (0.44, 0.22, 2.05), (0.92, 0.42, 1.60), (0.92, 0.74, 1.58))], day) for s in (-1, 1)]
hatchway = [plane('hatchway', [(-0.42, -0.95, 1.72), (0.39, -0.95, 1.72), (0.39, -0.2, 1.72), (-0.42, -0.2, 1.72)], day)]
lamps = []
for (px, py, pz), (tx, ty, tz), e, size in (((-0.36, 0.98, 0.98), (-0.4, 0.1, 1.3), 5, 0.35), ((0.36, 0.98, 0.98), (0.4, 0.1, 1.3), 5, 0.35),
                                            ((-0.28, 0.90, 1.35), (-0.3, 0.0, 1.4), 2.5, 0.25), ((0.28, 0.90, 1.35), (0.3, 0.0, 1.4), 2.5, 0.25),
                                            ((-0.74, 0.34, 1.05), (-1.02, 0.05, 1.2), 0.9, 0.35), ((0.74, 0.34, 1.05), (1.02, 0.05, 1.2), 0.9, 0.35), ((0, 0.93, 0.1), (0, -0.5, 0.2), 4, 0.6)):
    l = bpy.data.lights.new('lamp', 'AREA')
    l.energy, l.size = e, size
    o = bpy.data.objects.new('lamp', l)
    o.location = (px, pz, py)
    o.rotation_euler = (Vector((tx, tz, ty)) - Vector((px, pz, py))).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)
    lamps.append(o)
w = bpy.data.worlds.new('w')
scene.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[1].default_value = 0

# Joined in two (what's on the hatch, and all the rest), each face remembering what it was: one bake each, not six hundred.
kinds = sorted({(o['tex'], o['mat']) for o in objs})
for o in objs:
    n = len(o.data.polygons)
    a = o.data.attributes.new('ctl', 'INT', 'FACE')
    a.data.foreach_set('value', np.full(n, o['control'], np.int32))
    a = o.data.attributes.new('kind', 'INT', 'FACE')
    a.data.foreach_set('value', np.full(n, kinds.index((o['tex'], o['mat'])), np.int32))
on_door = [o for o in objs if o['control'] and controls[o['control'] - 1]['kind'] in ('hatch', 'hatchhandle', 'dump')]


def joined(some):
    bpy.ops.object.select_all(action='DESELECT')
    for o in some:
        o.select_set(True)
    bpy.context.view_layer.objects.active = some[0]
    bpy.ops.object.join()
    return some[0]


rest = [o for o in objs if o not in on_door]
objs = [joined(rest), joined(on_door)]
hatch = objs[1:]
_unused = lambda: [o for o in objs if o['control'] and controls[o['control'] - 1]['kind'] in ('hatch', 'hatchhandle', 'dump')]
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    for nm in ('day', 'door', 'flood'):
        if nm not in o.data.color_attributes:
            o.data.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT')


def bake(name, on):
    for o in windows + hatchway + lamps:
        o.hide_render = o not in on
    for o in hatch:
        o.hide_render = False
    if on is hatchway:
        for o in hatch:
            o.location.y = 40   # out of the way
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        o.data.color_attributes.active_color = o.data.color_attributes[name]
    bpy.context.view_layer.objects.active = objs[0]
    scene.render.bake.use_pass_direct = scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    for o in hatch:
        o.location.y = 0


for o in objs:
    o.hide_render = False
bake('day', windows)
bake('door', hatchway)
bake('flood', lamps)

# ---------------------------------------------------------------- written out
pos, nor, uvs, lit, ids, tints, shs, faces = [], [], [], [], [], [], [], []
base = 0
sheet_of = lambda t: 0 if t == 'LMVC' else 1 if t == 'LMVC_2' else 2
for o in objs:
    me = o.data
    me.calc_loop_triangles()
    n = len(me.loop_triangles) * 3
    if not n:
        continue
    loops = np.empty(n, np.int32)
    me.loop_triangles.foreach_get('loops', loops)
    vi = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', vi)
    v = vi[loops]
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    cn = np.empty(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', cn)
    cn = cn.reshape(-1, 3)
    u = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', u)
    u = u.reshape(-1, 2)[loops].copy()
    u[:, 1] = 1 - u[:, 1]
    poly = np.empty(len(me.loop_triangles), np.int32)
    me.loop_triangles.foreach_get('polygon_index', poly)
    ctl, kind = np.empty(len(me.polygons), np.int32), np.empty(len(me.polygons), np.int32)
    me.attributes['ctl'].data.foreach_get('value', ctl)
    me.attributes['kind'].data.foreach_get('value', kind)
    ctl, kind = np.repeat(ctl[poly], 3), np.repeat(kind[poly], 3)
    col, sh = np.empty(n, np.uint16), np.empty(n, np.uint8)
    for k, (t, mat) in enumerate(kinds):
        m = kind == k
        if not m.any():
            continue
        c = (1, 1, 1) if t else tint(mat)
        col[m] = (round(c[0] * 31) << 11) | (round(c[1] * 63) << 5) | round(c[2] * 31)
        sh[m] = 3 if t == 'zzzNet' else sheet_of(t) if t else 2
        if sheet_of(t) == 2 or not t:
            su, sv, ou, ov = pack[t or 'white']
            u[m] = (u[m] if t else 0.5) * np.array([su, sv]) + [ou, ov]
    L = []
    for nm in ('day', 'door', 'flood'):
        c = np.empty(len(me.vertices) * 4, np.float32)
        me.color_attributes[nm].data.foreach_get('color', c)
        L.append(c.reshape(-1, 4)[:, :3].mean(1)[v])
    pos.append(co[v][:, [0, 2, 1]])
    nor.append(cn[loops][:, [0, 2, 1]])
    uvs.append(u)
    lit.append(np.stack(L, 1))
    ids.append(ctl.astype(np.uint16))
    tints.append(col)
    shs.append(sh)
P, N, U, L, I, C, S = (np.concatenate(a) for a in (pos, nor, uvs, lit, ids, tints, shs))
# Evened out over each stretch of wall, so no corner of a big face shows as a spot or a point.
key = np.unique(np.round(np.concatenate([P * 2000, np.round(N * 4) * 100000 + I[:, None] * 0.5], 1)).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
n_ = key.max() + 1
sum_ = np.zeros((n_, 3)); cnt = np.zeros(n_)
np.add.at(sum_, key, L); np.add.at(cnt, key, 1)
W_ = sum_ / cnt[:, None]
T3 = key.reshape(-1, 3)
size_ = np.linalg.norm(P.reshape(-1, 3, 3)[:, [1, 2, 0]] - P.reshape(-1, 3, 3), axis=2).max(1)
big = size_ > 0.03
for _ in range(10):
    acc, w_ = W_ * 1.0, np.ones(n_)
    for a_, b_ in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
        np.add.at(acc, T3[big, a_], W_[T3[big, b_]] * 0.5)
        np.add.at(w_, T3[big, a_], 0.5)
    W_ = acc / w_[:, None]
L = W_[key]
print('light', [np.percentile(L[:, k], [5, 50, 95, 99.5]).round(3).tolist() for k in range(3)])
scale = [float(np.percentile(L[:, k], 99.5)) or 1 for k in range(3)]
rec = np.zeros(len(P), dtype=[('p', '<f4', 3), ('n', 'i1', 3), ('s', 'u1'), ('u', '<u2', 2), ('l', 'u1', 4), ('i', '<u2'), ('c', '<u2')])
rec['p'] = np.round(P * 16384) / 16384
rec['n'] = np.clip(np.round(N * 127), -127, 127)
rec['s'] = S
rec['u'] = np.clip(np.round(U * 65535), 0, 65535)
rec['l'][:, :3] = np.clip(np.sqrt(np.clip(L / scale, 0, 1)) * 255, 0, 255)
rec['l'][:, 3] = 255
rec['i'], rec['c'] = I, C
index_parts, verts = [], []
blob, inv = np.unique(rec.view(f'V{rec.itemsize}'), return_inverse=True)
# Triangles of the two panel sheets first, then the rest; degenerate ones left out.
tri = inv.reshape(-1, 3)
ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])
tri, st = tri[ok], S.reshape(-1, 3)[ok, 0]
# Blender's faces turn the other way once y and z change places.
order = np.argsort(st, kind='stable')
tri, st = tri[order], st[order]
first = {}
remap = np.full(len(blob), -1)
seq = tri.ravel()
_, f = np.unique(seq, return_index=True)
new = seq[np.sort(f)]
remap[new] = np.arange(len(new))
tri = remap[tri]
blob = blob[new]
counts = [int((st == k).sum() * 3) for k in range(4)]   # (3: the nets, on the third sheet, drawn see-through)
raw = blob.tobytes() + tri.astype('<u4').tobytes()
os.makedirs(out, exist_ok=True)
open(f'{out}/cabin.dat', 'wb').write(gzip.compress(raw, 9))
# Where the lit numbers are: the places on the panel's picture (NASSP's), found again on the panel itself.
def place(group, x0, y0, x1, y1):
    i = next(k for k, g in enumerate(meta) if g['name'] == group)
    Pm, Um, Tm = z[f'{i}P'], z[f'{i}UV'], z[f'{i}T']
    u0, v0, u1, v1 = [k / 2048 for k in (x0, y0, x1, y1)]
    mid = np.array([(u0 + u1) / 2, (v0 + v1) / 2])
    best = None
    for t in Tm:
        a, b, c_ = Um[t]
        m = np.array([b - a, c_ - a]).T
        if abs(np.linalg.det(m)) < 1e-9:
            continue
        s_ = np.linalg.solve(m, mid - a)
        miss = max(0, -s_[0], -s_[1], s_.sum() - 1)
        if best is None or miss < best[0]:
            best = miss, t, np.linalg.inv(m), a
    _, t, inv_, a = best
    p0, e1, e2 = Pm[t[0]], Pm[t[1]] - Pm[t[0]], Pm[t[2]] - Pm[t[0]]
    nrm = np.cross(e1, e2)
    nrm /= np.linalg.norm(nrm)
    if nrm[2] > 0 and group != 'x':
        nrm = -nrm
    out_ = []
    for uv_ in ((u0, v0), (u1, v0), (u1, v1), (u0, v1)):
        s_ = inv_ @ (np.array(uv_) - a)
        out_.append([round(float(k), 5) for k in p0 + e1 * s_[0] + e2 * s_[1] + nrm * 0.0008])
    return out_


displays = {'dsky': place('Panel4_DSKY', 309, 1520, 414, 1696), 'mission': place('Panel1_Numerics_Timer', 54, 259, 224, 284), 'event': place('Panel1_Numerics_Timer', 273, 259, 368, 284),
            'dedaValue': place('DEDA_Display', 1802, 97, 1945, 122), 'dedaAddress': place('DEDA_Display', 1824, 52, 1895, 78)}
# The middle of each control, and how big it is: what a finger or a ray finds.
for r in controls:
    Q = np.concatenate([z[f'{i}P'] for i, g in enumerate(meta) if g['name'] in r['groups'][:1]])
    lo_, hi_ = Q.min(0), Q.max(0)
    r['mid'] = [round(float(k), 4) for k in (lo_ + hi_) / 2]
    r['r'] = round(float(max(0.008, min(0.2, np.linalg.norm(hi_ - lo_) / 2))), 4)
    r.pop('groups', None)
    for k in ('range', 'cover', 'coverAxis'):
        if k == 'range' and r.get('range') is not None:
            r['range'] = round(float(r['range']), 4)
json.dump(dict(displays=displays, vertices=len(blob), counts=counts, light=scale, controls=controls), open(f'{out}/cabin.json', 'w'), separators=(',', ':'))
print('vertices', len(blob), 'triangles', len(tri), 'sheets', counts, 'MB', round(os.path.getsize(f'{out}/cabin.dat') / 1e6, 2))
bpy.ops.wm.save_as_mainfile(filepath=f'{work}/cabin.blend')

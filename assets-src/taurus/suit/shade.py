"""How open each corner is to the sky, then the model written out for the app; and, with --look, pictures of it.
    blender -b --factory-startup -P shade.py -- [--look]
"""
import json
import math
import struct
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).parent
WORK, APP = HERE / 'work', HERE / '../../../apps/taurus/public'
d = np.load(WORK / 'rest.npz')
R = d['rest'][:, [0, 2, 1]]                 # right, forward, up
F = d['F']
P = R[F]
g = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
tree = BVHTree.FromPolygons([tuple(p) for p in R], [tuple(int(i) for i in f) for f in F])
# Each corner's normal as it stands: from the faces round it, the way its own normal says.
N = np.zeros_like(R)
for k in range(3):
    np.add.at(N, F[:, k], g)
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
ga = math.pi * (3 - math.sqrt(5))
dirs = []
for i in range(96):
    y = 1 - 2 * (i + .5) / 96
    s = math.sqrt(1 - y * y)
    dirs.append((math.cos(ga * i) * s, y, math.sin(ga * i) * s))
D = np.array(dirs)
ao = np.ones(len(R))
for v in range(len(R)):
    n = N[v]
    q = D @ n
    o = Vector(R[v] + n * .006)
    hit = w = 0
    for k in np.nonzero(q > .05)[0]:
        w += q[k]
        loc, _, _, dist = tree.ray_cast(o, Vector(D[k]), .35)
        if loc is not None:
            hit += q[k] * (1 - dist / .35) ** .5
    ao[v] = 1 - hit / w if w else 1
print('SHADE open: mean %.2f, least %.2f' % (ao.mean(), ao.min()))

# ---- written out: 24 bytes a corner
rig = json.load(open(WORK / 'rig.json'))
loc, nrm, uv, col, kind, frame = (d[k] for k in ('loc', 'nrm', 'uv', 'col', 'kind', 'frame'))
span = float(np.abs(loc).max())
b = np.zeros(len(R), dtype=[('p', '<i2', 3), ('f', '<u2'), ('n', 'i1', 3), ('ao', 'u1'), ('uv', '<u2', 2), ('c', 'u1', 3), ('k', 'u1')])
b['p'] = np.round(loc / span * 32767)
b['f'] = np.round(frame * 512)
b['n'] = np.round(nrm * 127)
b['ao'] = np.round(ao * 255)
b['uv'] = np.round(np.clip(uv, 0, 1) * 65535)
b['c'] = np.round(np.sqrt(np.clip(col, 0, 1)) * 255)
b['k'] = kind
head = json.dumps(dict(v=len(R), i=int(F.size), span=span, **rig)).encode()
head += b' ' * (-(len(head) + 4) % 4)
out = struct.pack('<I', len(head)) + head + b.tobytes() + F.astype('<u2' if len(R) < 65536 else '<u4').tobytes()
(APP / 'models/suit.bin').write_bytes(out)
print('SHADE wrote', len(out) // 1024, 'KB', b.dtype.itemsize, 'bytes a corner')

if '--look' in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('suit')
    me.from_pydata(R.tolist(), [], F.tolist())
    uvl = me.uv_layers.new(name='uv')
    idx = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', idx)
    w = uv[idx].copy()
    w[:, 1] = 1 - w[:, 1]
    uvl.data.foreach_set('uv', w.ravel().astype(np.float32))
    ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).ravel().astype(np.float32))
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
    o = bpy.data.objects.new('suit', me)
    bpy.context.collection.objects.link(o)
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    bs.inputs['Roughness'].default_value = .85
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(str(WORK / 'suit-color.png'))
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'c'
    x = nt.nodes.new('ShaderNodeMix')
    x.data_type = 'RGBA'
    x.blend_type = 'MULTIPLY'
    x.inputs[0].default_value = 1
    nt.links.new(t.outputs['Color'], x.inputs[6])
    nt.links.new(a.outputs['Color'], x.inputs[7])
    nt.links.new(x.outputs[2], bs.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = bpy.data.images.load(str(WORK / 'suit-normal.png'))
    tn.image.colorspace_settings.name = 'Non-Color'
    # slope (right, down) to a tangent normal
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tn.outputs['Color'], sep.inputs[0])
    com = nt.nodes.new('ShaderNodeCombineColor')
    for k, sg in ((0, -1), (1, 1)):
        mr = nt.nodes.new('ShaderNodeMath')
        mr.operation = 'MULTIPLY_ADD'
        mr.inputs[1].default_value = sg
        mr.inputs[2].default_value = 1 if sg < 0 else 0
        nt.links.new(sep.outputs[k], mr.inputs[0])
        nt.links.new(mr.outputs[0], com.inputs[k])
    com.inputs[2].default_value = .82
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(com.outputs[0], nm.inputs['Color'])
    nt.links.new(nm.outputs[0], bs.inputs['Normal'])
    me.materials.append(m)
    sc = bpy.context.scene
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 4
    bpy.context.collection.objects.link(sun)
    wd = bpy.data.worlds.new('w')
    wd.use_nodes = True
    wd.node_tree.nodes['Background'].inputs[0].default_value = (.2, .2, .2, 1)
    sc.world = wd
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.view_settings.view_transform = 'Standard'

    def shot(name, eye, at, fov, w=700, h=1000, sundir=(-1, .9, 1.3)):
        sun.rotation_euler = Vector(sundir).to_track_quat('Z', 'Y').to_euler()
        e, t_ = Vector(eye), Vector(at)
        cam.location = e
        f = (t_ - e).normalized()
        cam.rotation_euler = f.to_track_quat('-Z', 'Y' if abs(f.z) < .9 else 'Y').to_euler()
        cam.data.angle = math.radians(fov)
        cam.data.clip_start = .01
        sc.render.resolution_x, sc.render.resolution_y = w, h
        sc.render.filepath = str(WORK / f'look-{name}.png')
        bpy.ops.render.render(write_still=True)
    shot('front', (0, 5, 1.4), (0, 0, .80), 24)
    shot('chest', (0, 2, 1.35), (0, 0, 1.12), 26, 1000, 800)
    shot('down', (0, .165, 1.55), (0, .42, .5), 85, 900, 900)
    shot('side', (3.5, 2.5, 1.3), (0, 0, .85), 30)

"""Build the Antechamber chariots group as Burton photographed it (south end and east side, late 1922).

  python3 textures.py && python3 solve.py          (once; writes parts/*.png and solved.json)
  blender -b -P build.py                           -> apps/tut/public/models/chariots.glb

Room coordinates: Blender +X = east, +Y = north, +Z = up, origin the Antechamber's inner SW corner at floor
level. Every size and placement, with its source or marked as a guess, is in spec.md.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import geom  # noqa: E402
from bodygeo import BODIES  # noqa: E402
from camlib import normal_from, project, ray  # noqa: E402

REPO = HERE.parents[2]
OUT = REPO / 'apps/tut/public/models/chariots.glb'
SOLVED = json.loads((HERE / 'solved.json').read_text())


# ------------------------------------------------------------------------------------------ helpers
def frame(ex, ey):
    ex = np.asarray(ex, float)
    ex /= np.linalg.norm(ex)
    ey = np.asarray(ey, float)
    ey = ey - np.dot(ey, ex) * ex
    ey /= np.linalg.norm(ey)
    return np.array([ex, ey, np.cross(ex, ey)]).T


def rot_about(axis, deg):
    a = np.asarray(axis, float) / np.linalg.norm(axis)
    t = math.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K


def wheel_R(n, spin_ref=None):
    """Rotation taking the wheel's local z (axle) to the world normal n."""
    n = np.asarray(n, float) / np.linalg.norm(n)
    a = np.cross([0, 0, 1.0], n)
    if np.linalg.norm(a) < 1e-6:
        return np.eye(3)
    return rot_about(a, math.degrees(math.acos(np.clip(n[2], -1, 1))))


# ------------------------------------------------------------------------------------------ layout
NODES = {}          # name -> geom.Mesh in room coordinates
NOTES = {}


def put(name, mesh, R, t):
    NODES[name] = geom.Mesh().merge(mesh, geom.xform(R, t))


# Wheels. D: 143 = 94 (card), 144/145 = 97 (card); the rest "the same type" as 143 (94).
W = SOLVED['wheels']
WHEEL = {
    # name: (centre, az, el, D, nave material, gold collars, spin deg)
    '131': (W['131']['c'], W['131']['az'], W['131']['el'], 0.94, 'gilt', True, 8),        # measured, 012 + 037
    '132': (W['132']['c'], W['132']['az'], W['132']['el'], 0.94, 'gilt', True, 25),       # measured, 012 + 037
    '133': (W['133']['c'], W['133']['az'], W['133']['el'], 0.94, 'gilt', True, 0),        # measured, 012 + 037
}
n133 = normal_from(W['133']['az'], W['133']['el'])
c133 = np.array(W['133']['c'])
# 134 and 136 stand behind 133 against the east wall (i.G.11 centres about N 2.82 and 2.47; lean and turn searched
# for the least overlap with 133, 122 and each other; guess). 134's nave still passes between 133's spokes.
WHEEL['134'] = ((c133 + [-0.04, -0.20, 0.0]).tolist(), 125.0, 30.0, 0.94, 'gilt', True, 17)
WHEEL['136'] = ((c133 + [0.0, -0.45, 0.0]).tolist(), W['133']['az'], 45.0, 0.94, 'gilt', True, 40)
# 143 leaning on chariot 120 (card): upright, its top tipped 12 deg west onto 120's side, in the one gap between
# 120 and 161 that holds a wheel (searched for no overlap; guess)
WHEEL['143'] = ([2.25, 1.20, 0.47], 0.0, 12.0, 0.94, 'gilt', True, 10)
# 144 and 145 (161's, D 97) one over the other by the east wall, i.G.11 ellipse 0.98 x 0.80 m -> 34 deg from
# the floor; 145 on 144 (guess from the plan's overlapping outlines)
n144 = normal_from(90, 56)
c144 = np.array([2.90, 1.35, 0.272])
WHEEL['144'] = (c144.tolist(), 90.0, 56.0, 0.97, None, False, 5)
WHEEL['145'] = ((c144 + [0, 0.15, 0] + 0.065 * n144).tolist(), 90.0, 56.0, 0.97, None, False, 33)

for name, (c, az, el, D, nave, collars, spin) in WHEEL.items():
    m = geom.wheel(D, nave_mat=nave, spin=math.radians(spin), gold_collars=collars)
    put('wheel' + name, m, wheel_R(normal_from(az, el)), np.array(c))
    if name in ('134', '136', '143'):           # guessed wheels stand on the floor
        V = np.concatenate([np.concatenate(p[0]) for p in NODES['wheel' + name].parts.values()])
        for p in NODES['wheel' + name].parts.values():
            p[0] = [v - [0, 0, V[:, 2].min()] for v in p[0]]


# Bodies (local frame in bodygeo.py).
def pole_tip_local(L):
    _, tip = geom.pole(L)
    return tip


# 122: solved from 012 and 037 (rear edge through the two triangulated points, turn fitted to both outlines)
B = SOLVED['body122']
R122, o122 = np.array(B['R']), np.array(B['o'])

# 161: its pole stands against the south wall, top measured in 012 and 037 (pole top); the body tipped up
# on its rear edge so the pole's front run is vertical; L 235 overall (card).
L161 = 2.35
tip161 = pole_tip_local(L161)
bend = math.radians(14.0)
R161 = frame([-1, 0, 0], [0, -math.sin(bend), math.cos(bend)])      # front run of the pole -> straight up
o161 = np.array(SOLVED['poleTop']) - R161 @ tip161

# 120: in front of the mannequin, over box 115 (card); its pole runs SE to the floor along i.G.11's red line
# (N 0.24 E 3.2 to N 0.69 E 1.88). Rear-edge centre and pitch: guess, pitch solved so the pole tip is on the floor.
o120 = np.array([1.50, 1.20, 0.45])
head = np.array([3.38 - 1.50, 0.15 - 1.20])
head /= np.linalg.norm(head)
L120 = 2.43     # not transcribed for 120; 121's pole length taken (guess)
for pitch in np.linspace(0, 40, 401):
    ey = np.array([head[0] * math.cos(math.radians(pitch)), head[1] * math.cos(math.radians(pitch)), -math.sin(math.radians(pitch))])
    ex = np.cross(ey, [0, 0, 1.0])
    R120 = frame(ex, ey)
    if (o120 + R120 @ pole_tip_local(L120))[2] < 0.035:
        break

# 121: open-sided body on its side against the east wall, resting on wheels 144/145 (guess; it fills the curved
# rails at the right edge of 037 under the "143" card)
R121 = frame([0, 0, -1], [0, -1, 0])
o121 = np.array([3.44, 1.56, 1.16])

BODY_POSE = {'120': (R120, o120, 0.48, 0.10), '122': (R122, o122, 0.07, 0.06),
             '121': (R121, o121, 0.05, 0.05), '161': (R161, o161, 0.12, 0.40)}
for name, (R, o, al, ar) in BODY_POSE.items():
    put('chariot' + name, geom.body(name, axle_l=al, axle_r=ar), R, o)

# Poles: 120 and 161 still under their bodies; 122 and 121 lie loose along the east wall (i.G.11 red line from
# the SE corner to N 2.0 for 122; 121 along the wall behind the wheels: guess). L 243 (card 121).
pm, _ = geom.pole(L120)
put('pole120', pm, R120, o120)
pm, _ = geom.pole(L161)
put('pole161', pm, R161, o161)
for name, rear, toward in (('122', [3.10, 2.33], [3.47, 0.06]), ("121", [3.45, 3.36], [3.46, 0.5])):
    pm, _ = geom.pole(2.43)
    d = np.array(toward) - rear
    d /= np.linalg.norm(d)
    R = frame([0, 0, -1], [d[0], d[1], 0])          # lying on its side, the bend flat on the floor, curving west
    put('pole' + name, pm, R, np.array([rear[0], rear[1], 0.0]))

# Yokes, L 95 (card 163). 166 under 161 (card); 163 by 161 (card); 159 behind wheels 144/145 (card, i.G.11
# label at N 0.78 E 3.2). Lying on the floor, bow up; exact lie a guess.
ym = geom.yoke(0.95)
put('yoke166', ym, frame([1, 0, 0], [0, 1, 0]), np.array([2.80, 0.20, 0.0]))
put('yoke163', ym, frame([0, 1, 0], [-1, 0, 0]), np.array([2.12, 0.62, 0.0]))
put('yoke159', ym, frame([0, 1, 0], [-1, 0, 0]), np.array([3.22, 0.74, 0.0]))

# The sawn-off piece of 122's axle (card 151) on the floor under wheels 131/132, where its card stands in 037
c37 = np.array(SOLVED['cameras']['037']['cam'])
o37 = c37[:3]
d37 = ray(c37, (540, 880), (716, 976))
p151 = o37 + (0.036 - o37[2]) / d37[2] * d37
am = geom.Mesh()
geom.tube(am, 'chariots_wood', np.array([[-0.22, 0, 0], [0.22, 0, 0]]), 0.036, sides=8)
put('axle151', am, frame([0.8, 0.6, 0], [-0.6, 0.8, 0]), p151)


# Resting contact and walls: nothing below the floor or through the walls. The fitted wheels' rims were fitted
# as circles; their felloes' thickness lifts them a few cm (printed below).
ROOM = dict(E=3.525, N0=0.005)
RESERVED = {'mannequin116': ((1.64, 0.18, 0.0), (1.86, 0.42, 0.80)), 'box115': ((1.15, 0.50, 0.0), (1.60, 0.90, 0.31))}
SHIFTS = {}
for name, mesh in NODES.items():
    V = np.concatenate([np.concatenate(p[0]) for p in mesh.parts.values()])
    d = np.zeros(3)
    d[2] = max(0.0, -V[:, 2].min())
    d[0] = -max(0.0, V[:, 0].max() - ROOM['E'])
    d[1] = max(0.0, ROOM['N0'] - V[:, 1].min())
    if np.any(np.abs(d) > 1e-4):
        SHIFTS[name] = np.round(d, 3).tolist()
        for p in mesh.parts.values():
            p[0] = [v + d for v in p[0]]


def _bvh(mesh):
    from mathutils.bvhtree import BVHTree
    V = np.concatenate([np.concatenate(p[0]) for p in mesh.parts.values()])
    F, base = [], 0
    for p in mesh.parts.values():
        n = sum(len(v) for v in p[0])
        F.append(np.concatenate(p[1]) + base)
        base += n
    return BVHTree.FromPolygons(V.tolist(), np.concatenate(F).tolist())


def _move(mesh, d):
    for p in mesh.parts.values():
        p[0] = [v + d for v in p[0]]


# Loose pieces whose lie is a guess are moved, a centimetre at a time, until they no longer pass through the
# measured or earlier-settled pieces: poles and yokes rise onto what they lie across, 143 and 136 slide off
# the bodies they lean on. Measured pieces (122, 161, 131, 132, 133) never move.
SETTLE = [('pole121', (0, 0, 1)), ('pole122', (0, 0, 1)), ('yoke166', (0, 0, 1)), ('yoke163', (0, 0, 1)),
          ('yoke159', (0, 0, 1)), ('wheel144', (0, 0, 1)), ('wheel145', (0, 0, 1)), ('chariot121', (0, 0, 1)),
          ('axle151', (-0.6, -0.8, 0))]
ATTACHED = {('chariot120', 'pole120'), ('chariot161', 'pole161')}
SETTLED = {}


def settle():
    fixed = [n for n in NODES if n not in dict(SETTLE)]
    for name, d in SETTLE:
        d = np.asarray(d, float) / np.linalg.norm(d) * 0.01
        me = NODES[name]
        total = np.zeros(3)
        for _ in range(80):
            t = _bvh(me)
            hit = [o for o in fixed if (o, name) not in ATTACHED and t.overlap(_bvh(NODES[o]))]
            if not hit:
                break
            _move(me, d)
            total += d
        SETTLED[name] = dict(moved=np.round(total, 3).tolist(), still_touching=hit)
        fixed.append(name)


def reserved_hits():
    hits = {}
    for name, mesh in NODES.items():
        V = np.concatenate([np.concatenate(p[0]) for p in mesh.parts.values()])
        for zone, (lo, hi) in RESERVED.items():
            k = int(np.sum(np.all((V > np.array(lo) - 0.01) & (V < np.array(hi) + 0.01), axis=1)))
            if k:
                hits[f'{name} in {zone}'] = k
    return hits


# ------------------------------------------------------------------------------------------ Blender
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, base, metal=0.0, rough=0.7, tex=None, normal=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*base, 1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    if tex:
        im = bpy.data.images.load(str(tex))
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = im
        m.node_tree.links.new(n.outputs['Color'], bsdf.inputs['Base Color'])
    if normal:
        im = bpy.data.images.load(str(normal))
        im.colorspace_settings.name = 'Non-Color'
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = im
        nm = m.node_tree.nodes.new('ShaderNodeNormalMap')
        m.node_tree.links.new(n.outputs['Color'], nm.inputs['Color'])
        m.node_tree.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m


def make_materials():
    P = HERE / 'parts'
    return {
        'gilt': material('gilt', (0.78, 0.56, 0.26), 1.0, 0.42),
        'gilt_dark': material('gilt_dark', (0.42, 0.28, 0.12), 0.8, 0.6),
        'chariots_relief': material('chariots_relief', (1, 1, 1), 0.85, 0.5, P / 'relief_albedo.png', P / 'relief_normal.png'),
        'chariots_wheel': material('chariots_wheel', (0.50, 0.42, 0.31), 0.0, 0.8),
        'chariots_wood': material('chariots_wood', (0.40, 0.28, 0.16), 0.0, 0.75),
        'chariots_leather': material('chariots_leather', (0.26, 0.19, 0.12), 0.0, 0.85),
        'chariots_hide': material('chariots_hide', (0.46, 0.34, 0.20), 0.0, 0.9),
    }


def make_object(name, mesh, mats):
    arr = mesh.arrays()
    allV = np.concatenate([a[0] for a in arr.values()])
    lo, hi = allV.min(0), allV.max(0)
    origin = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])
    verts, faces, uvs, fmat = [], [], [], []
    base = 0
    names = list(arr)
    for k, mat in enumerate(names):
        V, F, UV = arr[mat]
        verts.append(V - origin)
        faces.append(F + base)
        uvs.append(UV)
        fmat += [k] * len(F)
        base += len(V)
    V = np.concatenate(verts)
    F = np.concatenate(faces)
    UV = np.concatenate(uvs)
    me = bpy.data.meshes.new(name)
    me.from_pydata(V.tolist(), [], F.tolist())
    me.update()
    uvl = me.uv_layers.new(name='UVMap')
    loop_v = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', loop_v)
    uvl.data.foreach_set('uv', UV[loop_v].ravel())
    for mat in names:
        me.materials.append(mats[mat])
    me.polygons.foreach_set('material_index', fmat)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(55))
    me.validate()
    ob = bpy.data.objects.new(name, me)
    ob.location = origin.tolist()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def main():
    clear()
    settle()
    mats = make_materials()
    total = 0
    report = {}
    for name in sorted(NODES):
        ob = make_object(name, NODES[name], mats)
        t = NODES[name].tris()
        total += t
        bb = np.concatenate([a[0] for a in NODES[name].arrays().values()])
        report[name] = dict(tris=t, min=np.round(bb.min(0), 3).tolist(), max=np.round(bb.max(0), 3).tolist(),
                            materials=[m.name for m in ob.data.materials])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_draco_mesh_compression_enable=True,
                              export_draco_mesh_compression_level=6, export_apply=True, export_yup=True,
                              export_image_format='AUTO')
    (HERE / 'out').mkdir(exist_ok=True)
    (HERE / 'out' / 'nodes.json').write_text(json.dumps(dict(total_tris=total, shifts=SHIFTS, settled=SETTLED, nodes=report), indent=1))
    print('TOTAL TRIS', total, 'GLB', OUT, OUT.stat().st_size)
    print('SHIFTS', SHIFTS)
    print('SETTLED', SETTLED)
    print('RESERVED HITS', reserved_hits())
    for k, v in report.items():
        print(k, v['tris'], v['min'], v['max'])


if __name__ == '__main__':
    main()

"""The burial (John 19:38-42, Mark 15:46) and the empty tomb (John 20:5-7): Blender, run by build.sh.
    blender -b --factory-startup -P burial.py
Writes out/burial__body.glb (the body wound in linen: a shroud over head and body, bound with strips), out/burial__bier.glb
(the same on a wooden bier with two carrying poles, sized to the carry_front / carry_back figures' hands),
out/burial__cloths.glb (the linen lying collapsed on the burial bench, the body gone) and out/burial__headcloth.glb
(the face cloth rolled up, lying apart). The body under the linen is the Rocketbox Sports_Male_01 body."""
import sys
import json
import math
from pathlib import Path
import numpy as np
import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import body as B
import pose as P
import garments as G
import kit
import export as X
import animals as A
from poses import legs

WORK, OUT = HERE / 'work', HERE / 'out'
H_REAL = 1.66


def texture(rng):
    """1024 atlas: linen (u 0-1, v 0.25-1), the strips' linen (v 0.125-0.25), wood (v 0-0.125)."""
    n = 1024
    t = np.ones((n, n, 4), np.float32)
    # Plain weave: fine crossing threads, uneven yarn, a little yellowed, faint stains of the spices (John 19:39).
    y, x = np.mgrid[0:n, 0:n]
    weave = (np.sin(x * math.pi / 1.5) * np.sin(y * math.pi / 1.5)) * 0.03
    slub = A.blur(rng.normal(0, 1, (n, n)), 0.7, 0, True) * 0.05 + A.blur(rng.normal(0, 1, (n, n)), 0.7, 1, True) * 0.05
    stain = np.clip(A.blur(rng.normal(0, 1, (n // 8, n // 8)), 2.5) * 3.2 - 0.9, 0, 1)
    stain = np.repeat(np.repeat(stain, 8, 0), 8, 1)
    base = (np.array([222, 212, 188], np.float32) / 255) ** 2.2
    spice = (np.array([168, 140, 98], np.float32) / 255) ** 2.2
    col = base * (1 + weave + slub)[..., None]
    col = col * (1 - 0.35 * stain[..., None]) + spice * 0.35 * stain[..., None]
    t[..., :3] = np.clip(col, 0, 1)
    t[128:256, :, :3] *= 0.93
    wood = (np.array([118, 88, 58], np.float32) / 255) ** 2.2
    grain = A.blur(rng.normal(0, 1, (128, n)), 0.5, 0) * 0.0 + A.blur(rng.normal(0, 1, (128, n)), 12, 1) * 0.35
    t[:128, :, :3] = np.clip(wood * (1 + grain[..., None]), 0, 1)
    return t


def corpse():
    """The body laid out: legs together, arms along the sides with the hands over the groin. Standing frame."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, me = B.build('jesus')
    spec = dict(aims=legs((0.03, 0, -1), (0.0, 0.0, -1), (0.08, -0.5, -0.85)) +
                [('L UpperArm', (0.18, 0.02, -1)), ('L Forearm', (-0.55, -0.32, -0.75)), ('L Hand', (-0.75, -0.25, -0.6)),
                 ('R UpperArm', (-0.18, 0.02, -1)), ('R Forearm', (0.55, -0.32, -0.75)), ('R Hand', (0.75, -0.25, -0.6))])
    P.apply(arm, spec)
    co = X.evaluated_points(me)
    k = co[:, 2].max() / H_REAL
    return co / k, k


def envelope(co, dz=0.02, na=40, off=0.012):
    """The wound body's outer surface: per height slab a star-shaped outline round the slab's centre, smoothed."""
    zmin, zmax = co[:, 2].min(), co[:, 2].max()
    zs = np.linspace(zmin + 0.01, zmax - 0.01, int((zmax - zmin) / dz))
    ang = np.linspace(0, 2 * math.pi, na, endpoint=False)
    R = np.zeros((len(zs), na))
    C = np.zeros((len(zs), 2))
    for i, z in enumerate(zs):
        sl = co[np.abs(co[:, 2] - z) < dz * 0.9]
        if len(sl) < 4:
            sl = co[np.argsort(np.abs(co[:, 2] - z))[:12]]
        c = sl[:, :2].mean(0)
        C[i] = c
        d = sl[:, :2] - c
        a = np.arctan2(d[:, 1], d[:, 0])
        r = np.hypot(d[:, 0], d[:, 1])
        for j, t in enumerate(ang):
            w = np.cos(a - t)
            proj = r * w
            R[i, j] = max(proj.max(), 0.02)
    # Smooth round and along, then pad by the cloth's thickness.
    for _ in range(4):
        R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
    for _ in range(10):
        R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
    for _ in range(4):
        C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    R += off
    return zs, ang, R, C


def wrap_mesh(zs, ang, R, C, bands=(0.10, 0.45, 0.82, 1.12, 1.36, 1.56)):
    """Shroud tube with closed ends (u round, v along) and raised linen strips at the band heights."""
    m, na = len(zs), len(ang)
    V, F, UV = [], [], []
    for i in range(m):
        for j in range(na + 1):
            a = ang[j % na]
            V.append((C[i, 0] + R[i, j % na] * math.cos(a), C[i, 1] + R[i, j % na] * math.sin(a), zs[i]))
            UV.append((j / na, 0.25 + 0.75 * i / (m - 1)))
    for i in range(m - 1):
        for j in range(na):
            a, b = i * (na + 1) + j, i * (na + 1) + j + 1
            F.append((a, b, b + na + 1, a + na + 1))
    for end, zc in ((0, zs[0] - 0.01), (m - 1, zs[-1] + 0.01)):
        ci = len(V)
        V.append((C[end, 0], C[end, 1], zc))
        UV.append((0.5, 0.25 if end == 0 else 0.99))
        for j in range(na):
            a, b = end * (na + 1) + j, end * (na + 1) + j + 1
            F.append((b, a, ci) if end == 0 else (a, b, ci))
    part = kit.Part('linen')
    part.add(np.array(V), F)
    uvs = list(UV)
    for zb in bands:
        i = int(np.argmin(np.abs(zs - zb)))
        ring = []
        for dzb, pad in ((-0.03, 0.001), (-0.026, 0.0045), (0.026, 0.0045), (0.03, 0.001)):
            rr = []
            ii = min(max(i + int(round(dzb / (zs[1] - zs[0]))), 0), m - 1)
            for j in range(na + 1):
                a = ang[j % na]
                r = max(R[i, j % na], R[ii, j % na]) + pad
                rr.append((C[i, 0] + r * math.cos(a), C[i, 1] + r * math.sin(a), zs[i] + dzb))
            ring.append(rr)
        n0 = len(part.v)
        Vb = [p for rr in ring for p in rr]
        Fb = []
        for r in range(3):
            for j in range(na):
                a, b = r * (na + 1) + j, r * (na + 1) + j + 1
                Fb.append((a, b, b + na + 1, a + na + 1))
        part.add(np.array(Vb), Fb)
        uvs += [(j / na, 0.13 + 0.11 * r / 3) for r in range(4) for j in range(na + 1)]
    return part, uvs


def to_object(name, part, uvs):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in part.v], [], part.f)
    me.validate()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        p.use_smooth = True
        for li in p.loop_indices:
            uv.data[li].uv = uvs[me.loops[li].vertex_index]
    return o


def lay_down(o):
    """Standing frame to lying on the back: head towards -Y (glTF +Z), resting on z = 0."""
    o.data.transform(Matrix.Rotation(math.radians(90), 4, 'X'))
    co = np.array([v.co[:] for v in o.data.vertices])
    o.data.transform(Matrix.Translation((-co[:, 0].mean(), -(co[:, 1].max() + co[:, 1].min()) / 2, -co[:, 2].min())))


def bier(width, handle_h, length=2.7, board=(1.95, 0.56)):
    p = kit.Part('wood')
    for sx in (-1, 1):
        V, F = kit.tube([(sx * width / 2, -length / 2, handle_h), (sx * width / 2, length / 2, handle_h)], 0.024, 8)
        p.add(V, F)
    for y in np.linspace(-board[0] / 2 + 0.06, board[0] / 2 - 0.06, 5):
        p.add(*X.box(-width / 2, width / 2, y - 0.03, y + 0.03, handle_h + 0.02, handle_h + 0.05))
    p.add(*X.box(-board[1] / 2, board[1] / 2, -board[0] / 2, board[0] / 2, handle_h + 0.05, handle_h + 0.075))
    return p


def rolled_cloth(width=0.45, turns=2.6, r0=0.012, gap=0.0045, n=60):
    """The face cloth rolled up (John 20:7), lying flattened a little on its side."""
    V, F, uvs = [], [], []
    tmax = turns * 2 * math.pi
    ts = np.linspace(0, tmax, n)
    for i, t in enumerate(ts):
        r = r0 + gap * t / (2 * math.pi)
        for j, x in enumerate((-width / 2, width / 2)):
            V.append((x, r * math.cos(t), r * math.sin(t) * 0.72))
            uvs.append((i / (n - 1), 0.3 + 0.6 * j))
    for i in range(n - 1):
        a = 2 * i
        F.append((a, a + 2, a + 3, a + 1))
    p = kit.Part('linen')
    p.add(np.array(V), F)
    return p, uvs


def run():
    rng = np.random.default_rng(33)
    tex = texture(rng)
    co, k = corpse()
    zs, ang, R, C = envelope(co)
    part, uvs = wrap_mesh(zs, ang, R, C)
    w = to_object('wrapped', part, uvs)
    lay_down(w)
    # 1. The body alone.
    body = w.copy()
    body.data = w.data.copy()
    bpy.context.collection.objects.link(body)
    A.finish(body, 'burial', tex, extras=dict(length=round(float(np.ptp([v.co.y for v in body.data.vertices])), 3),
                                               note='lying on its back, head towards +Z, origin under the middle on the surface it lies on'),
             note='body')
    # 2. On the bier, the poles where the carriers' hands are.
    hands = []
    for f in ('man3__carry_front', 'man8__carry_back'):
        p = WORK / f'{f}.json'
        if p.exists():
            hands += json.loads(p.read_text()).get('hands', [])
    width = float(np.mean([abs(h[0]) for h in hands]) * 2) if hands else 0.50
    hh = float(np.mean([h[1] for h in hands])) if hands else 0.72
    width = max(width, 0.62)
    b = bier(width, hh)
    bo = X.mesh_from_part('bier', b, None, 0)
    for l in bo.data.uv_layers.active.data:
        l.uv = (rng.random() * 0.9 + 0.05, 0.02 + rng.random() * 0.09)
    on = w.copy()
    on.data = w.data.copy()
    bpy.context.collection.objects.link(on)
    on.data.transform(Matrix.Translation((0, 0, hh + 0.075)))
    bpy.ops.object.select_all(action='DESELECT')
    for o in (on, bo):
        o.select_set(True)
    bpy.context.view_layer.objects.active = on
    bpy.ops.object.join()
    A.finish(on, 'burial', tex, extras=dict(poleHeight=round(hh, 3), poleSpacing=round(width, 3), poleLength=2.7,
                                             note='poles along glTF Z; the front carrier stands at +Z between the pole ends facing +Z, the back carrier at -Z facing +Z'),
             note='bier')
    # 3. The cloths, the body gone: the shroud and strips fall in on themselves where they lay.
    cl = w.copy()
    cl.data = w.data.copy()
    bpy.context.collection.objects.link(cl)
    cl.data.transform(Matrix.Translation((0, 0, 0.004)))
    G.ground()
    c = cl.modifiers.new('cloth', 'CLOTH')
    s = G.cloth_settings(c, mass=0.15, tension=10, bending=0.3)
    s.shrink_min = 0.0
    c.collision_settings.use_self_collision = True
    c.collision_settings.self_distance_min = 0.004
    c.point_cache.frame_start, c.point_cache.frame_end = 1, 60
    G.run(60)
    f = G.freeze(cl, 'cloths_set')
    f.data.transform(f.matrix_world)
    f.matrix_world = Matrix.Identity(4)
    bpy.data.objects.remove(cl)
    co2 = np.array([v.co[:] for v in f.data.vertices])
    f.data.transform(Matrix.Translation((0, 0, -co2[:, 2].min())))
    A.finish(f, 'burial', tex, extras=dict(note='lying on the burial bench, origin on the bench top under the middle; head end towards +Z'),
             note='cloths')
    # 4. The face cloth, rolled up, apart.
    p, uvs = rolled_cloth()
    hc = to_object('headcloth', p, uvs)
    hc.data.transform(Matrix.Translation((0, 0, 0.04)))
    A.finish(hc, 'burial', tex, extras=dict(note='rolled face cloth (John 20:7), origin under its middle'), note='headcloth')


if __name__ == '__main__':
    run()

"""The animals and the dove cage: Blender, run by build.sh.
    blender -b --factory-startup -P animals.py
Writes out/donkey__stand.glb, out/colt__stand.glb (each with a folded mantle over its back as the saddle, Mark 11:7),
out/sheep__stand.glb, out/sheep__graze.glb and out/dovecage__stand.glb, with .lo copies, and work/<name>.json entries.
Rocketbox Donkey_Grey_01 and Sheep_White_01 (MIT), recoloured; the cage and doves are made here."""
import sys
import json
import math
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector, Matrix

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import rb
import garments as G
import masks
import kit
import export as X
import look

WORK, OUT = HERE / 'work', HERE / 'out'


def blur(a, sigma, axis=None, wrap=False):
    """Gaussian blur with numpy only (Blender's Python has no scipy)."""
    if sigma <= 0:
        return a
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    out = a
    for ax in ((0, 1) if axis is None else (axis,)):
        out = np.apply_along_axis(lambda m: np.convolve(np.pad(m, r, mode='wrap' if wrap else 'edge'), k, 'valid'), ax, out)
    return out


def tga(path):
    im = bpy.data.images.load(str(path))
    a = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4)
    return a


def to_image(name, a):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h)
    im.pixels[:] = a.ravel()
    return im


def resize(a, n):
    """Box-filter / nearest resize of a float image (bottom-up rows) to n x n."""
    h, w = a.shape[:2]
    if h % n == 0 and w % n == 0:
        return a.reshape(n, h // n, n, w // n, -1).mean((1, 3))
    ys = (np.arange(n) * h / n).astype(int)
    xs = (np.arange(n) * w / n).astype(int)
    return a[ys][:, xs]


def wool_patch(h, w, rgb, rng, marks=None):
    """A strip of the mantle's wool, linear values."""
    base = (np.array(rgb, np.float32) / 255) ** 2.2
    n = rng.normal(0, 1, (h, w)).astype(np.float32)
    n = blur(blur(n, 0.6, 0, True), 6, 1, True) * 0.09 + blur(rng.normal(0, 1, (h, w)), 8) * 0.12
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = np.clip(base * (1 + n[..., None]), 0, 1)
    if marks is not None:
        m = (np.array(marks, np.float32) / 255) ** 2.2
        bw, ln = max(h // 24, 2), w // 8
        for (y0, x0, sy, sx) in ((h // 10, w // 14, 1, 1), (h // 10, w - w // 14, 1, -1), (h - h // 10, w // 14, -1, 1), (h - h // 10, w - w // 14, -1, -1)):
            ys = sorted((y0, y0 + sy * ln))
            xs = sorted((x0, x0 + sx * bw))
            a[ys[0]:ys[1], xs[0]:xs[1], :3] = m
            ys = sorted((y0, y0 + sy * bw))
            xs = sorted((x0, x0 + sx * ln))
            a[ys[0]:ys[1], xs[0]:xs[1], :3] = m
    return a


def mesh_uv_remap(ob, fn):
    uv = ob.data.uv_layers.active.data
    for l in uv:
        l.uv = fn(*l.uv)


def finish(ob, name, tex, k=1.0, extras=None, note=''):
    """ob: one mesh in world metres, posed; tex: float image array (n, n, 4) bottom-up, linear. Writes the GLBs."""
    for o in bpy.data.objects:
        if o.type == 'MESH' and o is not ob:
            o.hide_render = True
    ob.modifiers.clear()
    img = to_image(name + '-tex', np.clip(tex, 0, 1))
    img.filepath_raw = str(WORK / f'{name}-atlas.png')
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)
    # export.atlas_material loads work/<fid>-atlas.png: reuse it by name.
    co = np.array([v.co[:] for v in ob.data.vertices])
    ob.data.transform(Matrix.Translation((-co[:, 0].mean(), -(co[:, 1].max() + co[:, 1].min()) / 2, -co[:, 2].min())))
    m, t, im = X.atlas_material(ob, name)
    X.decimate_to(ob, X.NEAR)
    OUT.mkdir(exist_ok=True)
    ob.name = f'{name}__{note or "stand"}' if '__' not in name else name
    X.export_glb(ob, OUT / f'{ob.name}.glb')
    n = X.tris(ob)
    lo = ob.copy()
    lo.data = ob.data.copy()
    bpy.context.collection.objects.link(lo)
    X.decimate_to(lo, X.FAR)
    small = t.image.copy()
    small.scale(512, 512)
    lo.data.materials[0] = m.copy()
    lo.data.materials[0].node_tree.nodes['Image Texture'].image = small
    X.export_glb(lo, OUT / f'{ob.name}.lo.glb')
    co = np.array([v.co[:] for v in ob.data.vertices])
    entry = dict(file=f'{ob.name}.glb', lo=f'{ob.name}.lo.glb', figure=ob.name.split('__')[0], pose=ob.name.split('__')[1],
                 triangles=n, lo_triangles=X.tris(lo), height=round(float(np.ptp(co[:, 2])), 3), extras=extras or {})
    (WORK / f'{ob.name}.json').write_text(json.dumps(entry))
    look.setup()
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.hide_render = o is not ob and o.name != 'floor'
    h = float(np.ptp(co[:, 2]))
    look.shoot(str(X.PREVIEW / ob.name), tuple((co.max(0) + co.min(0)) / 2), max(h, float(np.ptp(co[:, 1]))) * 1.1,
               views=((0, 'front'), (90, 'side'), (180, 'back')))
    bpy.data.objects.remove(lo)
    print('EXPORTED', ob.name, n, flush=True)


def baked(arm, mesh):
    """The posed mesh as a plain object in world space."""
    o = G.freeze(mesh, mesh.name + '_p')
    o.data.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)
    return o


def donkey(name, scale, rng):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, me = rb.load('Donkey_Grey_01')
    me.material_slots[0].material['part'] = 'grey'
    arm.scale = arm.scale * scale
    bpy.context.view_layer.update()
    co = np.array([(me.matrix_world @ v.co)[:] for v in me.data.vertices])
    # Grey-dun with the dark stripe along the back and the cross over the shoulders (the "donkey cross").
    top = np.zeros(len(co), np.float32)
    ys = co[:, 1]
    for i, p in enumerate(co):
        sl = co[np.abs(ys - p[1]) < 0.03 * scale]
        top[i] = sl[:, 2].max()
    back = (ys > -0.30 * scale) & (ys < 0.78 * scale)
    stripe = np.clip(1 - np.abs(co[:, 0]) / (0.028 * scale), 0, 1) * (co[:, 2] > top - 0.05 * scale) * back
    cross = (np.abs(ys + 0.20 * scale) < 0.028 * scale) & (co[:, 2] > 0.80 * scale) & (np.abs(co[:, 0]) < 0.25 * scale)
    mk = masks.raster(me, {'s': np.maximum(stripe, cross * 0.85).astype(np.float32)}, 1024, part='grey')
    src = next((rb.SRC / 'Donkey_Grey_01' / 'Textures').glob('*.tga'))
    a = resize(tga(src), 1024)
    lum = a[..., :3].mean(-1, keepdims=True)
    dun = np.array([0.95, 0.88, 0.78], np.float32)      # warm the grey a little towards dun
    a[..., :3] = a[..., :3] * 0.6 + lum * dun * 0.4
    s = blur(np.flipud(mk['s']), 2.0)[..., None]
    a[..., :3] = a[..., :3] * (1 - 0.62 * s)
    # The saddle: a mantle folded in four, laid over the back where the rider sits, left to settle.
    G.collider(me)
    c = Vector((0, 0.10 * scale, 0))
    sl = co[np.abs(co[:, 1] - c.y) < 0.05 * scale]
    zb = sl[:, 2].max()
    Lm, Wm = 1.30, 0.75
    st = lambda s_, t_: ((s_ - 0.5) * Lm, c.y + (t_ - 0.5) * Wm, zb + 0.06)
    cloth = G.drape('saddle', Lm, Wm, st, {}, (), frames=90, bending=14.0, mass=0.6, selfcol=False, step=0.03)
    nu, nv = cloth['nu'], cloth['nv']
    cc = np.array([(cloth.matrix_world @ v.co)[:] for v in cloth.data.vertices])
    corner_pts = cc[[0, nu - 1, (nv - 1) * nu, nv * nu - 1]]
    rs = G.resample(cloth, 0.035)
    bpy.data.objects.remove(cloth)
    cloth = rs
    G.rim(cloth, 0.0035)
    # Seat: the top of the folded mantle at the middle of the back.
    cc = np.array([v.co[:] for v in cloth.data.vertices])
    mid = cc[np.hypot(cc[:, 0], cc[:, 1] - c.y) < 0.06]
    seat = [0.0, float(mid[:, 2].max()), float(-c.y)]
    # Tassels at the folded mantle's corners.
    tas = X.mesh_from_part('tassels', kit.tassels(corner_pts, [np.array([0, 0, -1.0])] * 4, 0.075, 0.0055, 0.0035), None, 0)
    body = baked(arm, me)
    mesh_uv_remap(body, lambda u, v: (u, 0.25 + 0.75 * v))
    mesh_uv_remap(cloth, lambda u, v: (u * 0.96 + 0.02, 0.02 + v * 0.2))
    mesh_uv_remap(tas, lambda u, v: (0.985, 0.235))
    tex = np.ones((1024, 1024, 4), np.float32)
    tex[256:] = a[np.linspace(0, 1023, 768).astype(int)]
    tex[:256] = wool_patch(256, 1024, (150, 116, 84), rng, marks=(70, 52, 40))
    tex[232:250, 996:1014, :3] = (np.array([226, 220, 204]) / 255) ** 2.2
    for o in (cloth, tas):
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (body, cloth, tas):
        o.data.materials.clear()
        uvl = o.data.uv_layers
        for l in [l for l in uvl if l != uvl.active]:
            uvl.remove(l)
        uvl.active.name = 'UVMap'
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    co2 = np.array([v.co[:] for v in body.data.vertices])
    seat[2] = float(-(c.y - (co2[:, 1].max() + co2[:, 1].min()) / 2))
    withers = float(top[np.argmin(np.abs(ys + 0.10 * scale))])
    body.name = f'{name}__stand'
    finish(body, name, tex, extras=dict(seat=[round(x, 3) for x in seat], withers=round(withers, 3),
                                        note='seat is the top of the folded mantle, glTF x, y, z from the origin'))
    # The animal as it was written, for the figures that ride it (export.mount): same origin and heading.
    rig = body.copy()
    rig.data = body.data.copy()
    rig.name = f'{name}_rig'
    rig.data.materials.clear()
    rig['seat_blender'] = [seat[0], -seat[2], seat[1]]
    bpy.data.libraries.write(str(WORK / f'{name}-rig.blend'), {rig})


def sheep(rng, graze=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, me = rb.load('Sheep_White_01')
    if graze:
        import pose as P
        pre = 'sheep '
        for b, d in (('Neck', 28), ('Neck1', 22), ('Head', 18)):
            pb = arm.pose.bones[pre + b]
            bpy.context.view_layer.update()
            W = arm.matrix_world
            Mw = W @ pb.matrix
            cpt = Mw.to_translation()
            R = Matrix.Translation(cpt) @ Matrix.Rotation(math.radians(d), 4, 'X') @ Matrix.Translation(-cpt)
            pb.matrix = W.inverted() @ R @ Mw
        bpy.context.view_layer.update()
    src = next((rb.SRC / 'Sheep_White_01' / 'Textures').glob('*.tga'))
    a = resize(tga(src), 1024)
    # Unwashed fleece: a little darker and warmer than the model's white.
    a[..., :3] = a[..., :3] * np.array([0.86, 0.80, 0.70], np.float32)
    body = baked(arm, me)
    body.data.materials.clear()
    finish(body, 'sheep', a, note='graze' if graze else 'stand')


def dove(x, y, z, yaw, rng, part):
    """A rock dove, settled: body, head, beak and tail as small closed shapes."""
    def ell(c, r, n=8, m=6):
        V, F = [], []
        for i in range(m + 1):
            th = math.pi * i / m
            for j in range(n):
                ph = 2 * math.pi * j / n
                V.append((c[0] + r[0] * math.sin(th) * math.cos(ph), c[1] + r[1] * math.sin(th) * math.sin(ph), c[2] + r[2] * math.cos(th)))
        for i in range(m):
            for j in range(n):
                F.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
        return np.array(V), F
    R = np.array([[math.cos(yaw), -math.sin(yaw), 0], [math.sin(yaw), math.cos(yaw), 0], [0, 0, 1]])
    for c, r in (((0, 0, 0.055), (0.05, 0.085, 0.05)), ((0, -0.085, 0.105), (0.026, 0.03, 0.028)), ((0, 0.11, 0.06), (0.035, 0.06, 0.008))):
        V, F = ell(c, r)
        part.add(V @ R.T + np.array([x, y, z]), F)


def dovecage(rng):
    """A wicker cage of doves as sold in the Temple's outer court (Mark 11:15): round, about 45 cm across."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    wick = kit.Part('wood')
    rad, h = 0.23, 0.34
    for i in range(18):
        a = 2 * math.pi * i / 18
        path = [(rad * math.cos(a) * (1 - 0.25 * (t ** 3)), rad * math.sin(a) * (1 - 0.25 * (t ** 3)), 0.02 + h * t) for t in np.linspace(0, 1, 6)]
        V, F = kit.tube(path, 0.0045, 5)
        wick.add(V, F)
    for zr in (0.02, 0.12, 0.24, h * 0.97):
        f = 1 - 0.25 * (((zr - 0.02) / h) ** 3)
        path = [(rad * f * math.cos(a), rad * f * math.sin(a), zr) for a in np.linspace(0, 2 * math.pi, 25)[:-1]]
        V, F = kit.tube(path, 0.006, 5, close=True)
        wick.add(V, F)
    V, F = kit.tube([(0, 0, 0.0), (0, 0, 0.022)], rad + 0.006, 18)
    wick.add(V, F)
    birds = kit.Part('dove')
    dove(-0.07, 0.03, 0.022, 0.4, rng, birds)
    dove(0.08, -0.02, 0.022, 2.6, rng, birds)
    a = X.mesh_from_part('cage', wick, None, 0)
    b = X.mesh_from_part('doves', birds, None, 0)
    mesh_uv_remap(a, lambda u, v: (0.25, 0.5))
    mesh_uv_remap(b, lambda u, v: (0.75, 0.5))
    tex = np.ones((64, 64, 4), np.float32)
    tex[:, :32, :3] = (np.array([150, 118, 74]) / 255) ** 2.2     # willow
    tex[:, 32:, :3] = (np.array([128, 130, 138]) / 255) ** 2.2    # dove grey
    tex = np.repeat(np.repeat(tex, 4, 0), 4, 1)
    bpy.ops.object.select_all(action='DESELECT')
    a.select_set(True)
    b.select_set(True)
    bpy.context.view_layer.objects.active = a
    bpy.ops.object.join()
    a.name = 'dovecage__stand'
    finish(a, 'dovecage', tex)


if __name__ == '__main__':
    rng = np.random.default_rng(7)
    what = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['donkey', 'colt', 'sheep', 'dovecage']
    if 'donkey' in what:
        donkey('donkey', 1.0, rng)
    if 'colt' in what:
        donkey('colt', 0.78, rng)
    if 'sheep' in what:
        sheep(rng)
        sheep(rng, graze=True)
    if 'dovecage' in what:
        dovecage(rng)

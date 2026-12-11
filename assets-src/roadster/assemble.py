"""Assemble the Roadster from parts/ (skin.py, ext.py, cabin.py) into out/roadster.glb and out/roadster.json.
  blender -b --factory-startup --python assemble.py

The parts are in millimetres with the front on +z, up +y, +x on the car's left. Blender is z-up, so each is moved into its
frame as (x, -z, y); the glTF exporter turns it back, so the GLB stands y-up with its front on +z and every node has
identity rotation at rest. Each part carries its own normals (so highlights run unbroken over the panels) and a baked
ambient occlusion as vertex colour."""
import bpy, json, math
import numpy as np
from pathlib import Path
from mathutils import Vector

HERE = Path(__file__).resolve().parent
PARTS, OUT = HERE / 'parts', HERE / 'out'
OUT.mkdir(exist_ok=True)
R8 = HERE / 'measure/round8'
DOOR = json.loads((R8 / 'door.json').read_text()); WING = json.loads((R8 / 'wing.json').read_text())
HUB = dict(f=(825.0, 333.0, 1412.5), r=(815.0, 357.0, -1412.5))
R_F, R_R = 342.5, 367.2
WING_O = (0.0, 865.0, -2128.0)                             # the wing node's origin: its trailing edge

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
B = lambda v: Vector((v[0], -v[2], v[1]))

# ------------------------------------------------------------------ materials

def srgb(r, g, b): return tuple((c / 255) ** 2.2 for c in (r, g, b))
def image(name, rgb, data=False):
    h, w = rgb.shape[:2]; im = bpy.data.images.new(name, w, h); px = np.ones((h, w, 4), 'f4'); px[..., :3] = rgb; im.pixels.foreach_set(px.ravel())
    if data: im.colorspace_settings.name = 'Non-Color'
    im.pack(); return im
rng = np.random.default_rng(7)
def noise(n, s):
    """Smooth noise that tiles."""
    f = np.fft.fft2(rng.standard_normal((n, n))); k = np.hypot(*np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n))); a = np.real(np.fft.ifft2(f * np.exp(-(k * s) ** 2))); return (a - a.mean()) / a.std()
def twill(n=256, k=8):
    """2 x 2 twill carbon, k tows across: the tile's colour and normals."""
    y, x = np.mgrid[0:n, 0:n] * k / n; i, j = np.floor(x).astype(int), np.floor(y).astype(int); warp = ((i + j) % 4) < 2
    u, v = x % 1 - .5, y % 1 - .5; c = np.where(warp, 1 - (u * 2) ** 2 * .55, 1 - (v * 2) ** 2 * .55); col = np.where(warp, .20, .13) * c + noise(n, 3) * .006
    nx = np.where(warp, u * .9, 0); ny = np.where(warp, 0, v * .9); nz = np.ones_like(u); L = np.sqrt(nx * nx + ny * ny + 1)
    return np.clip(col, 0, 1)[..., None] * [1, 1.02, 1.06], np.stack([nx / L * .5 + .5, ny / L * .5 + .5, nz / L * .5 + .5], -1)
def perforated(n=256):
    a = np.full((n, n), .835) + noise(n, 6) * .006; y, x = np.mgrid[0:n, 0:n]; m = 16; keep = (noise(n // m, 1.2) > -.2)
    for i in range(n // m):
        for j in range(n // m):
            if keep[i, j]: a[(x - j * m - 8) ** 2 + (y - i * m - 8) ** 2 < 6] = .52
    return a[..., None] * [1, .995, .985]
def napped(v, n=256):
    a = v * (1 + noise(n, 14) * .035 + noise(n, 2) * .03); return np.clip(a, 0, 1)[..., None] * [1, 1, 1.02]
def ui(w=512, h=304):
    """The centre screen: a dark car outline over a road, figures and a red bar (drawn; no maker's marks)."""
    y, x = np.mgrid[0:h, 0:w]; a = np.zeros((h, w, 3)) + [.012, .014, .018]; a += (np.exp(-((y - 90) / 70) ** 2) * .035)[..., None]
    car = [(120, 120), (150, 150), (215, 190), (300, 196), (360, 168), (392, 150), (396, 118), (360, 108), (330, 108), (190, 108), (150, 108), (120, 120)]
    for (x0, y0), (x1, y1) in zip(car, car[1:]):
        d = np.hypot(x1 - x0, y1 - y0); t = np.clip(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / d ** 2, 0, 1); r = np.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0)); a += (np.exp(-(r / 1.4) ** 2) * .55)[..., None] * [.75, .85, 1]
    for cx in (185, 345): r = np.abs(np.hypot(x - cx, y - 108) - 19); a += (np.exp(-(r / 1.6) ** 2) * .5)[..., None] * [.75, .85, 1]
    a[44:47, 60:452] = [.10, .10, .11]; a[44:47, 60:300] = [.75, .03, .04]
    for cx in (80, 160, 256, 352, 432): a[18:28, cx - 9:cx + 9] = [.14, .15, .16]
    a[262:268, 30:110] = [.35, .36, .38]; a[262:268, 410:480] = [.2, .2, .22]
    return np.clip(a, 0, 1) ** (1 / 1.6)

def material(name, color, rough, metallic=0.0, coat=0.0, emit=None, strength=0.0, alpha=1.0, tex=None, normal=None, ns=1.0, coat_rough=.05, spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Metallic'].default_value = metallic; p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = spec
    p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = coat_rough
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = strength
    if alpha < 1: p.inputs['Alpha'].default_value = alpha; m.surface_render_method = 'BLENDED'
    m.use_backface_culling = name in ('tyre', 'glass', 'knit', 'seat')     # the rest are thin sheets, seen from either side
    if tex is not None:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = tex; nt.links.new(t.outputs[0], p.inputs['Base Color'])
        if emit: nt.links.new(t.outputs[0], p.inputs['Emission Color'])
    if normal is not None:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = normal; n = nt.nodes.new('ShaderNodeNormalMap'); n.inputs[0].default_value = ns; nt.links.new(t.outputs[0], n.inputs['Color']); nt.links.new(n.outputs[0], p.inputs['Normal'])
    return m
cc, cn = twill(); CC, CN = image('carbon', cc), image('carbon_n', cn, True)
M = {
    'paint': material('paint', (.70, .72, .74), .40, .25, .3, coat_rough=.25),
    'glass': material('glass', (.36, .335, .31), .02, .95, alpha=.68),
    'carbon': material('carbon', (1, 1, 1), .5, 0, .35, spec=.3, tex=CC, normal=CN, ns=.5, coat_rough=.12),
    'black': material('black', (.006, .006, .0065), .5, spec=.2), 'gloss': material('gloss', (.007, .007, .008), .07),
    'dark': material('dark', (.005, .005, .0055), .9, spec=.05), 'grille': material('grille', (.010, .010, .011), .7, spec=.15),
    'lining': material('lining', (.010, .010, .011), .85, spec=.1),
    'tyre': material('tyre', (.012, .012, .0125), .8, spec=.3), 'spoke': material('spoke', (.16, .162, .166), .30, 1.0), 'hub': material('hub', (.09, .091, .094), .32, 1.0),
    'disc': material('disc', (.74, .745, .75), .38, .15, .3, coat_rough=.2), 'bronze': material('bronze', (.43, .28, .13), .28, 1.0), 'caliper': material('caliper', (.42, .28, .14), .32, .9),
    'disc_brake': material('disc_brake', (.10, .10, .105), .4, 1.0), 'nozzle': material('nozzle', (.72, .69, .63), .22, 1.0), 'fan': material('fan', (.012, .012, .013), .5, spec=.2), 'chrome': material('chrome', (.72, .73, .74), .1, 1.0),
    'plate': material('plate', (.58, .59, .59), .42, .2), 'glass_dark': material('glass_dark', (.004, .004, .005), .04),
    'lamp_dark': material('lamp_dark', (.05, .008, .01), .15), 'reflector': material('reflector', (.40, .012, .018), .15, emit=(.5, .01, .015), strength=.25),
    'amber': material('amber', (.55, .13, .02), .2, emit=(1, .25, .02), strength=.5),
    'light_front': material('light_front', (1, 1, 1), .3, emit=(1, 1, 1), strength=4.0), 'headlamp': material('headlamp', (1, 1, 1), .3, emit=(.95, .97, 1), strength=6.0),
    'lens': material('lens', (.78, .80, .81), .06, .55, .0, emit=(.85, .92, 1), strength=.22),
    'light_rear': material('light_rear', (.8, .02, .03), .3, emit=(1, .015, .03), strength=3.0), 'red': material('red', (.8, .02, .03), .4, emit=(1, .02, .03), strength=1.6),
    'seat': material('seat', (.64, .63, .61), .6), 'knit': material('knit', (1, 1, 1), .75, spec=.12, tex=image('knit', perforated())), 'suede': material('suede', (1, 1, 1), .95, spec=.12, tex=image('suede', napped(.56))),
    'alcantara': material('alcantara', (1, 1, 1), .95, spec=.12, tex=image('alcantara', napped(.165))), 'screen': material('screen', (0, 0, 0), .08, emit=(1, 1, 1), strength=1.0, tex=image('screen', ui())),
}
TILE = {'carbon': 34.0, 'knit': 90.0, 'suede': 120.0, 'alcantara': 160.0}        # mm a tile

# ------------------------------------------------------------------ the parts, gathered by node and material

def load(fn):
    d = np.load(PARTS / fn)
    return {k: (d[k + '|V'].astype(float), d[k + '|N'].astype(float), d[k + '|F'].astype(int), str(d[k + '|M'])) for k in sorted({x.split('|')[0] for x in d.files})}
WHEEL = ('tyre', 'spokes', 'discs', 'blades', 'walls', 'ends', 'hub', 'lip', 'plate', 'barrel', 'back', 'brake', 'caliper')
group = {}                                                  # node -> material -> [(V, N, F)]
def put(node, mat, V, N, F, o=(0, 0, 0)): group.setdefault(node, {}).setdefault(mat, []).append((V - np.array(o, float), N, F))
mir = lambda V, N, F: (V * [-1, 1, 1], N * [-1, 1, 1], F[:, ::-1])
HINGE = np.array(DOOR['point'])
for fn in ('skin.npz', 'ext.npz', 'cabin.npz'):
    for k, (V, N, F, mat) in load(fn).items():
        base = k.split('.')[0]
        if fn == 'ext.npz' and k[-2:] in ('_f', '_r') and k[:-2] in WHEEL:
            part, ax = k[:-2], k[-1]
            for side, sg in (('l', 1), ('r', -1)):
                n = ('steer_' if part in ('tyre', 'brake', 'caliper') else 'wheel_') + ax + side
                put(n, mat, *((V, N, F) if sg > 0 else mir(V, N, F)))
        elif base in ('wing', 'wing_side', 'wing_under', 'wing_gap', 'wing_side_gap'): put('wing', mat, V, N, F, WING_O)
        elif base.startswith(('door_l', 'door_r', 'glass_door', 'glass_roof_', 'divider_', 'seal_l', 'seal_r', 'door_lining', 'door_card')):
            s = 'l' if V[:, 0].mean() > 0 else 'r'
            put('door_' + s, mat, V, N, F, HINGE * ([1, 1, 1] if s == 'l' else [-1, 1, 1]))
        else: put('body', mat, V, N, F)

def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None); sc.collection.objects.link(e); e.location = B(loc); e.parent = parent; return e
root = empty('roadster')
NODE = {'body': empty('body', parent=root), 'wing': empty('wing', WING_O, root), 'door_l': empty('door_l', HINGE, root), 'door_r': empty('door_r', HINGE * [-1, 1, 1], root)}
WHEELS = {}
for ax in 'fr':
    for side, sg in (('l', 1), ('r', -1)):
        c = np.array(HUB[ax]) * [sg, 1, 1]; WHEELS[ax + side] = c
        NODE[f'steer_{ax}{side}'] = empty(f'steer_{ax}{side}', c, root); NODE[f'wheel_{ax}{side}'] = empty(f'wheel_{ax}{side}', (0, 0, 0), NODE[f'steer_{ax}{side}'])

def mesh(name, V, N, F, mat, parent):
    me = bpy.data.meshes.new(name); me.from_pydata([(v[0], -v[2], v[1]) for v in V], [], F.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    n = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    at = me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.c_[n[:, 0], -n[:, 2], n[:, 1]].astype('f4').ravel())
    if mat in TILE or mat == 'screen':
        uv = me.uv_layers.new(name='UVMap'); t = np.array(F).ravel(); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
        if mat == 'screen': lo, hi = V.min(0), V.max(0); q = np.c_[1 - (V[:, 0] - lo[0]) / (hi[0] - lo[0]), (V[:, 1] - lo[1]) / (hi[1] - lo[1])][t]
        else:
            # each vertex by its own normal's main direction, so a triangle's three corners mostly agree
            ax = np.abs(N).argmax(1); q = np.where((ax == 0)[:, None], V[:, [2, 1]], np.where((ax == 1)[:, None], V[:, [0, 2]], V[:, [0, 1]]))
            fa = np.repeat(np.abs(fn).argmax(1), 3); W = V[t]; q = np.where((fa == 0)[:, None], W[:, [2, 1]], np.where((fa == 1)[:, None], W[:, [0, 2]], W[:, [0, 1]])) / TILE[mat]
        uv.data.foreach_set('uv', q.astype('f4').ravel())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(M[mat]); o.parent = parent; return o
objs = []
for n, mats in group.items():
    for mat, l in mats.items():
        k = np.cumsum([0] + [len(x[0]) for x in l[:-1]]); V = np.vstack([x[0] for x in l]); N = np.vstack([x[1] for x in l]); F = np.vstack([x[2] + q for x, q in zip(l, k)])
        o = mesh(f'{n}__{mat}', V, N, F, mat, NODE[n]); objs.append((o, mat))

# the wing's links: a blade each, along its node's +y, as long as the unit; the app stands each between its two ends
LINKS = []
for sg, s in ((1, 'l'), (-1, 'r')):
    for i, (f, p) in enumerate((((425, 830, -1985), (425, 872, -1905)), ((425, 832, -2080), (425, 856, -2015)))):
        f, p = np.array(f, float) * [sg, 1, 1], np.array(p, float) * [sg, 1, 1]
        a = np.linspace(0, 2 * np.pi, 12, endpoint=False); ring = lambda y, k: np.c_[7 * k * np.cos(a), np.full(12, y), 17 * k * np.sin(a)]
        V = np.vstack([ring(0, 1), ring(1, 1)]); F = np.array([t for j in range(12) for t in ((j, 12 + j, (j + 1) % 12), ((j + 1) % 12, 12 + j, 12 + (j + 1) % 12))])
        N = np.c_[np.cos(a), 0 * a, np.sin(a)]; N = np.vstack([N, N]); name = f'wing_link_{s}{i}'
        NODE[name] = empty(name, f, root); objs.append((mesh(name + '__black', V, N, F, 'black', NODE[name]), 'black')); LINKS.append(dict(node=name, foot=(f / 1000).tolist(), head=((p - np.array(WING_O)) / 1000).tolist()))

# ------------------------------------------------------------------ ambient occlusion, baked into the vertices

root.scale = (.001,) * 3
bpy.context.view_layer.update()
bpy.ops.mesh.primitive_plane_add(size=30); floor = bpy.context.object
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .7
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(x, 'use', True) for x in pr.devices]; sc.cycles.device = 'GPU'
except Exception: pass
for o, mat in objs:
    if mat == 'glass' or '_link_' in o.name: o.hide_render = True
SKIP = ('glass', 'light_front', 'light_rear', 'headlamp', 'red', 'screen', 'amber', 'glass_dark')
sc.render.bake.target = 'VERTEX_COLORS'
for o, mat in objs:
    if mat in SKIP or '_link_' in o.name: continue
    me = o.data; c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = c
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO')
    a = np.empty(len(me.vertices) * 4, 'f4'); c.data.foreach_get('color', a); a = a.reshape(-1, 4); v = np.clip(a[:, 0], 0, 1)
    lo = .55 if mat in ('paint', 'disc') else .30
    v = np.clip(v * 1.25, 0, 1) ** .9; v = lo + (1 - lo) * v; a[:, :3] = v[:, None]; a[:, 3] = 1; c.data.foreach_set('color', a.ravel())
# the car's soft shadow on the studio's floor: how much of a soft light overhead each point of it misses
SHADOW = (5, 8)                                             # metres across, along (studio.js)
bpy.data.objects.remove(floor)
bpy.ops.mesh.primitive_plane_add(size=1); pl = bpy.context.object; pl.scale = (SHADOW[0], SHADOW[1], 1); bpy.ops.object.transform_apply(scale=True)
im = bpy.data.images.new('shadow', 400, 640, float_buffer=True); m = bpy.data.materials.new('shadow'); m.use_nodes = True
t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; pl.data.materials.append(m)
sc.world.light_settings.distance = 4.0; sc.cycles.samples = 512; sc.render.bake.target = 'IMAGE_TEXTURES'
bpy.ops.object.select_all(action='DESELECT'); pl.select_set(True); bpy.context.view_layer.objects.active = pl
for o, mat in objs: o.hide_render = False
bpy.ops.object.bake(type='AO')
px = np.empty(400 * 640 * 4, 'f4'); im.pixels.foreach_get(px); g = 1 - np.clip(px.reshape(640, 400, 4)[..., 0], 0, 1)
# fade to nothing at the patch's edge
e = np.minimum.outer(np.minimum(np.arange(640), np.arange(640)[::-1]), np.full(400, 999)); e = np.minimum(e, np.minimum(np.arange(400), np.arange(400)[::-1])[None]); e = np.clip(e / 70, 0, 1); g *= e * e * (3 - 2 * e)
np.save(OUT / 'shadow.npy', g[::-1])                        # top row: the plane's +y, the car's rear
bpy.data.objects.remove(pl)

bpy.context.view_layer.update()
tris = sum(len(p.vertices) - 2 for o in sc.objects if o.type == 'MESH' for p in o.data.polygons)
for o, _ in objs: o.hide_render = False
bpy.ops.export_scene.gltf(filepath=str(OUT / 'roadster.glb'), export_format='GLB', export_cameras=False, export_lights=False, export_apply=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=False)
v3 = lambda a: [float(q) for q in a]
hp, ha, deg = np.array(DOOR['point']) / 1000, np.array(DOOR['axis']), DOOR['deg'][0]
ha, deg = (-ha, -deg) if deg < 0 else (ha, deg)
info = {
    'units': "metres; glTF frame: up +y, front +z, +x the car's left; origin on the ground midway between the axles",
    'wheels': {k: {'centre': v3(c / 1000)} for k, c in WHEELS.items()},
    'spin': {'nodes': [f'wheel_{k}' for k in WHEELS], 'axis': [1, 0, 0], 'note': f'wheel_*.rotation.x += distance_m / radius_m (front {R_F / 1000:.4f} m, rear {R_R / 1000:.4f} m); the tyres stand on their flattened patch under steer_* and do not spin'},
    'steer': {'nodes': ['steer_fl', 'steer_fr'], 'axis': [0, 1, 0], 'note': 'steer_*.rotation.y = angle'},
    'doors': {f'door_{s}': {'pivot': v3(hp * [k, 1, 1]), 'axis': v3(ha * ([1, 1, 1] if k > 0 else [1, -1, -1])), 'openDeg': round(deg if k > 0 else deg, 2)} for s, k in (('l', 1), ('r', -1))},
    'doorsNote': 'quaternion from axis-angle: 0 shut, openDeg open. The hinge is measured: one axis carries the shut door onto the open one in Roadster_78 and Roadster_96 (4.3 px rms).',
    'wing': {'node': 'wing', 'pivot': v3(np.array(WING_O) / 1000), 'axis': [1, 0, 0], 'links': LINKS,
             'poses': [{'name': 'stowed', 'deg': 0, 'shift': [0, 0]}, {'name': 'long tail', 'deg': WING['long']['deg'], 'shift': v3(np.array(WING['long']['shift']) / 1000)}, {'name': 'downforce', 'deg': WING['down']['deg'], 'shift': v3(np.array(WING['down']['shift']) / 1000)}],
             'note': 'the node turns by deg about +x and moves by shift (y, z) from its pivot. Both raised poses are measured (Roadster_99 and 91; Roadster_76); the path between them is not seen.'},
    'triangles': tris,
}
(OUT / 'roadster.json').write_text(json.dumps(info, indent=2))
print('assemble: wrote', OUT / 'roadster.glb', tris, 'triangles', len(objs), 'meshes')

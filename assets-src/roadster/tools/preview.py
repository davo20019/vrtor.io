"""Render parts/skin.npz (and the GLB's details, once built) through round 8's photo cameras, beside the photos.
  blender -b --factory-startup --python tools/preview.py -- <outdir> <glb or skin> <photo names or look:ex,ey,ez,tx,ty,tz,fov ...>"""
import bpy, sys, json, math
import numpy as np
from pathlib import Path
from mathutils import Matrix, Vector
H = Path(__file__).resolve().parent.parent
a = sys.argv[sys.argv.index('--') + 1:]; out = Path(a[0]); out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
TB = Matrix.Rotation(math.pi / 2, 4, 'X')
def mat(n, c, r, m=0, coat=0, em=0, al=1):
    x = bpy.data.materials.new(n); x.use_nodes = True; p = x.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = r; p.inputs['Metallic'].default_value = m; p.inputs['Coat Weight'].default_value = coat
    if em: p.inputs['Emission Color'].default_value = (*c, 1); p.inputs['Emission Strength'].default_value = em
    return x
MT = dict(paint=mat('p', (.62, .63, .64), .32, 0, .6), glass=mat('g', (.035, .024, .016), .04, .0, 1), black=mat('b', (.01, .01, .012), .35), amber=mat('a', (.5, .12, .02), .3), lens=mat('l', (.6, .61, .62), .2), tyre=mat('t', (.015, .015, .016), .8), carbon=mat('c', (.02, .021, .023), .35))
if a[1] == 'skin':
    COL = dict(gloss=((.006, .006, .007), .08, 0, 1), grille=((.02, .02, .02), .6), dark=((.008, .008, .009), .8), light_front=((1, 1, 1), .3, 0, 0, 5), headlamp=((1, 1, 1), .3, 0, 0, 8), light_rear=((1, .01, .02), .3, 0, 0, 4), lamp_dark=((.06, .01, .01), .2), glass_dark=((.0, .0, .0), .03, 0, 1),
               plate=((.55, .56, .56), .4, .3), reflector=((.35, .01, .015), .15, 0, 1), nozzle=((.75, .72, .66), .25, 1), bronze=((.42, .27, .12), .3, 1), fan=((.03, .03, .032), .4, .4), spoke=((.33, .34, .35), .3, 1), disc=((.62, .63, .64), .3, 0, .5), hub=((.14, .145, .15), .3, 1), disc_brake=((.22, .22, .23), .35, 1), caliper=((.40, .26, .12), .3, .9),
               seat=((.62, .61, .59), .7), suede=((.27, .27, .28), .95), alcantara=((.02, .02, .022), .95), lining=((.012, .012, .013), .8), screen=((.01, .012, .016), .05, 0, 1), red=((1, .02, .03), .4, 0, 0, 2.5), chrome=((.7, .7, .7), .1, 1), knit=((.55, .55, .54), .8))
    for k, v in COL.items():
        if k not in MT: MT[k] = mat(k, *v)
    for x in MT.values():                                  # a face seen from behind shows magenta: the GLB will not draw it
        if x.name in ('g', 'glass'): continue
        nt = x.node_tree; o = nt.nodes['Material Output']; p = nt.nodes['Principled BSDF']; ms = nt.nodes.new('ShaderNodeMixShader'); e = nt.nodes.new('ShaderNodeEmission'); g = nt.nodes.new('ShaderNodeNewGeometry'); lp = nt.nodes.new('ShaderNodeLightPath'); mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'
        e.inputs[0].default_value = (1, 0, 1, 1); nt.links.new(g.outputs['Backfacing'], mu.inputs[0]); nt.links.new(lp.outputs['Is Camera Ray'], mu.inputs[1]); nt.links.new(mu.outputs[0], ms.inputs[0]); nt.links.new(p.outputs[0], ms.inputs[1]); nt.links.new(e.outputs[0], ms.inputs[2]); nt.links.new(ms.outputs[0], o.inputs[0])
    if '--clear' in a:                                     # see-through glass
        g = MT['glass'].node_tree.nodes['Principled BSDF']; g.inputs['Alpha'].default_value = .35
    HUB = dict(f=(.825, .333, 1.4125), r=(.815, .357, -1.4125)); WH = ('tyre', 'spokes', 'discs', 'blades', 'walls', 'ends', 'hub', 'lip', 'plate', 'barrel', 'back', 'brake', 'caliper')
    hide = [x[7:].split(',') for x in a if x.startswith('--hide=')]; hide = hide[0] if hide else []
    for fn in ('skin', 'ext', 'cabin'):
        if not (H / f'parts/{fn}.npz').exists(): continue
        d = np.load(H / f'parts/{fn}.npz')
        for k in sorted({x.split('|')[0] for x in d.files}):
            if any(k.startswith(q) for q in hide): continue
            V, N, F = d[k + '|V'], d[k + '|N'], d[k + '|F']
            w = k[-1] if k[:-2] in WH and k[-2] == '_' and k[-1] in 'fr' and fn == 'ext' else None
            for sg in ((1, -1) if w else (1,)):
                v, n, f = V * .001, N, F
                if w:
                    if sg < 0: v, n, f = v * [-1, 1, 1], n * [-1, 1, 1], f[:, ::-1]
                    v = v + np.array(HUB[w]) * [sg, 1, 1]
                me = bpy.data.meshes.new(k); me.from_pydata([(q[0], -q[2], q[1]) for q in v], [], f.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
                at = me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.c_[n[:, 0], -n[:, 2], n[:, 1]].astype('f4').ravel())
                o = bpy.data.objects.new(k, me); bpy.context.scene.collection.objects.link(o); me.materials.append(MT[str(d[k + '|M'])])
    a = [x for x in a if not x.startswith('--')]
else:
    bpy.ops.import_scene.gltf(filepath=a[1])
sc = bpy.context.scene
bpy.ops.mesh.primitive_plane_add(size=60); fl = bpy.context.object; fl.data.materials.append(mat('f', (.10, .10, .105), .6))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .53, .58, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
def area(loc, size, sy, e, to=(0, 0, .5)):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = size; l.size_y = sy; l.energy = e
    o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
area((0, 0, 5), 4, 8, 420); area((6, -3, 3), 3, 2, 160); area((-6, 4, 3), 3, 2, 120)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(x, 'use', True) for x in pr.devices]; sc.cycles.device = 'GPU'
except Exception as ex: print(ex)
sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = .3
cams = json.load(open(H / 'measure/round8/cams.json'))
PH = dict(side='refs/news/ek-roadster-02-pilot-tesla-roadster-2026.jpg', q34='refs/press/Roadster_90.jpg', top='refs/press/Roadster_92.jpg', front_q34='refs/press/tesla-Roadster-08-End-Desktop.jpg', front='refs/news/ek-roadster-03-carousel-slide-1-tesla-roadster-2026.jpg', r91='refs/press/Roadster_91.jpg', rear_high='refs/press/Roadster_77.jpg')
BOX = dict(side=(1250, 260, 3440, 900), q34=(1400, 660, 3300, 1340), top=(1200, 920, 2620, 1620), front_q34=(420, 780, 2400, 1560), front=(540, 210, 1680, 860), r91=(850, 800, 3000, 2100), rear_high=(1050, 560, 2800, 2060))
for nm in a[2:]:
    cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); sc.collection.objects.link(co); sc.camera = co; cd.clip_start = .02; cd.clip_end = 200
    if nm.startswith('look'):
        v = [float(t) for t in nm.split(':')[1].split(',')]; e = Vector((v[0], -v[2], v[1])); t = Vector((v[3], -v[5], v[4]))
        co.location = e; co.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); cd.angle = math.radians(v[6]); sc.render.resolution_x, sc.render.resolution_y = 1500, 900; sc.render.resolution_percentage = 100
        fn = out / (nm.split(':')[2] + '.png')
    else:
        c = cams[nm]; R = np.array(c['R']); x0, y0, x1, y1 = BOX[nm]; W, Hh = x1 - x0, y1 - y0
        RB = np.array([R[0], -R[1], -R[2]])                        # camera axes (x right, y up, z back) in model frame
        T = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]])
        A = (T @ RB.T); e = T @ np.array(c['eye']) * .001
        m = Matrix.Identity(4)
        for i in range(3):
            for j in range(3): m[i][j] = A[i, j]
            m[i][3] = e[i]
        co.matrix_world = m; cd.sensor_fit = 'HORIZONTAL'; cd.sensor_width = 36; cd.lens = c['f'] / W * 36
        cd.shift_x = ((x0 + x1) / 2 - c['pp'][0]) / W; cd.shift_y = -((y0 + y1) / 2 - c['pp'][1]) / W
        sc.render.resolution_x, sc.render.resolution_y = W, Hh; sc.render.resolution_percentage = int(100 * 1500 / W); fn = out / f'{nm}.png'
        fl.hide_render = nm in ('r91',)
    sc.render.filepath = str(fn); bpy.ops.render.render(write_still=True)
json.dump(dict(PH=PH, BOX=BOX), open(out / 'meta.json', 'w'))

"""Builds apps/nine/public/people/audience.glb: the 1824 audience of the Kaerntnertortheater.
Run: blender -b --factory-startup --python build_audience.py [-- --review]
Every variant is a static mesh node facing +Z (glTF), with _waveA/_waveB arm-raised poses and
_lod1 versions of each. Seated: origin on the floor below the front edge of a 0.45 m seat.
Standing: origin on the floor between the feet."""
import bpy, sys, os, json, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'lib'))
import rbx, figure as FG, tilepaint as TP, paint as PT, posed as PO, poses as PS, matl, export as EX, pieces as P, review
from mathutils import Vector, Matrix

OUT = os.path.join(HERE, '..', '..', '..', 'apps', 'nine', 'public', 'people')
WORK = os.path.join(HERE, 'work'); REV = os.path.join(HERE, 'review')
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True); os.makedirs(REV, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

# Colours are sRGB. Sources: people.md (Wien Museum plates 48706, 48708, 48713, 48117, 48125, 55090;
# Met 678885, 90816; V&A measurements).
NAVY = (0.06, 0.08, 0.2); BLACK = (0.035, 0.035, 0.04); GREEN = (0.08, 0.17, 0.11); BROWN = (0.26, 0.15, 0.08)
CLARET = (0.36, 0.07, 0.09); GREY = (0.33, 0.34, 0.35)
CREAM = (0.9, 0.86, 0.74); WHITE = (0.93, 0.92, 0.88); BUFF = (0.78, 0.7, 0.54); YELLOW = (0.86, 0.74, 0.38)
GLOVE = (0.93, 0.91, 0.85)

MEN_SEATED = [
    dict(id='man_seated_1', avatar='Business_Male_01', height=1.66, hair=dict(inflate=0.012, whiskers=0.45),
         coat=dict(color=NAVY, buttons=(0.82, 0.64, 0.3)), waistcoat=CREAM, legs=dict(kind='pantaloons', color=BUFF), frame=120),
    dict(id='man_seated_2', avatar='Male_Adult_14', height=1.64, hair=dict(inflate=0.01, grey=0.6),
         coat=dict(color=BLACK, buttons=(0.12, 0.12, 0.12)), waistcoat=WHITE,
         legs=dict(kind='breeches', color=BLACK, stockings=(0.9, 0.9, 0.87)), frame=400),
    dict(id='man_seated_3', avatar='Male_Adult_08', height=1.68, hair=dict(inflate=0.012, whiskers=0.6),
         coat=dict(color=GREEN, buttons=(0.8, 0.62, 0.3)), waistcoat=YELLOW, legs=dict(kind='pantaloons', color=(0.5, 0.5, 0.48)), frame=700),
    dict(id='man_seated_4', avatar='Business_Male_07', height=1.63, hair=dict(inflate=0.008, grey=0.5),
         coat=dict(color=BROWN, buttons=(0.25, 0.15, 0.08)), waistcoat=WHITE, legs=dict(kind='pantaloons', color=(0.16, 0.15, 0.14)), frame=900),
]
WOMEN_SEATED = [
    dict(id='woman_seated_1', avatar='Female_Party_02', height=1.55, hair=dict(color=(0.12, 0.08, 0.05)),
         dress=dict(color=(0.93, 0.91, 0.85), trim=(0.85, 0.7, 0.35), band=(0.85, 0.7, 0.35), hem='rouleaux', sheen=0.06),
         gloves=GLOVE, necklace=(0.95, 0.93, 0.88),
         headwear=dict(kind='turban', color=(0.94, 0.92, 0.86), stripe=(0.85, 0.68, 0.3)), trim_color=(0.85, 0.68, 0.3), frame=150),
    dict(id='woman_seated_2', avatar='Business_Female_04', height=1.53, hair=dict(color=(0.3, 0.2, 0.12)),
         dress=dict(color=(0.92, 0.72, 0.72), trim=(0.95, 0.94, 0.9), band=(0.8, 0.5, 0.52), hem='flounce'),
         gloves=GLOVE, headwear=dict(kind='cap', color=(0.95, 0.94, 0.9)), frame=500),
    dict(id='woman_seated_3', avatar='Female_Adult_17', height=1.56, hair=dict(color=(0.42, 0.3, 0.17)),
         dress=dict(color=(0.55, 0.68, 0.85), trim=(0.95, 0.94, 0.9), band=(0.4, 0.5, 0.7), hem='vandyke'),
         gloves=GLOVE, necklace=(0.9, 0.75, 0.4),
         headwear=dict(kind='beret', color=(0.5, 0.06, 0.1), feather=(0.96, 0.96, 0.94), feathers=3), frame=800),
    dict(id='woman_seated_4', avatar='Female_Adult_08', height=1.54, hair=dict(color=(0.16, 0.1, 0.06)),
         dress=dict(color=(0.6, 0.08, 0.12), trim=(0.6, 0.08, 0.12), band=(0.5, 0.06, 0.1), hem='flounce'),
         gloves=GLOVE, necklace=(0.95, 0.93, 0.88),
         headwear=dict(kind='toque', color=(0.06, 0.05, 0.06), feather=(0.95, 0.95, 0.93), feathers=1), frame=1000),
]
MEN_STANDING = [
    dict(id='man_standing_1', avatar='Male_Adult_07', height=1.67, hair=dict(inflate=0.012, whiskers=0.5),
         coat=dict(color=CLARET, buttons=(0.82, 0.64, 0.3)), waistcoat=WHITE, legs=dict(kind='pantaloons', color=(0.85, 0.83, 0.76)), frame=40),
    dict(id='man_standing_2', avatar='Male_Adult_11', height=1.65, hair=dict(inflate=0.012),
         coat=dict(color=NAVY, buttons=(0.82, 0.64, 0.3), closed=True), waistcoat=CREAM, legs=dict(kind='pantaloons', color=(0.22, 0.22, 0.24)), frame=200, clip='m_idle_neutral_03'),
    dict(id='man_standing_3', avatar='Male_Adult_02', height=1.62, hair=dict(inflate=0.01, whiskers=0.4),
         coat=dict(color=GREY, buttons=(0.2, 0.2, 0.2)), waistcoat=(0.1, 0.1, 0.1), legs=dict(kind='pantaloons', color=BLACK), frame=300),
]
WOMEN_STANDING = [
    dict(id='woman_standing_1', avatar='Female_Adult_05', height=1.53, hair=dict(color=(0.25, 0.16, 0.09)),
         dress=dict(color=(0.6, 0.5, 0.68), trim=(0.6, 0.5, 0.68), band=(0.45, 0.35, 0.52), hem='band', sleeves='long', neckline='high'),
         shawl=dict(color=(0.16, 0.3, 0.18), border=(0.65, 0.2, 0.12)),
         headwear=dict(kind='bonnet', color=(0.82, 0.72, 0.48)), trim_color=(0.45, 0.25, 0.35), frame=60),
    dict(id='woman_standing_2', avatar='Female_Adult_14', height=1.56, hair=dict(color=(0.35, 0.22, 0.12)),
         dress=dict(color=(0.88, 0.8, 0.52), trim=(0.88, 0.8, 0.52), band=(0.7, 0.6, 0.35), hem='rouleaux', sleeves='long', neckline='high'),
         shawl=dict(color=(0.6, 0.1, 0.1), border=(0.2, 0.12, 0.05)),
         headwear=dict(kind='cap', color=(0.95, 0.94, 0.9)), frame=250, clip='f_idle_neutral_03'),
    dict(id='woman_standing_3', avatar='Female_Adult_09', height=1.52, hair=dict(color=(0.2, 0.13, 0.08)),
         dress=dict(color=(0.16, 0.13, 0.12), trim=(0.16, 0.13, 0.12), band=(0.1, 0.08, 0.07), hem='band', sleeves='long', neckline='high'),
         shawl=dict(color=(0.86, 0.82, 0.72), border=(0.5, 0.3, 0.15)),
         headwear=dict(kind='bonnet', color=(0.18, 0.14, 0.12)), trim_color=(0.5, 0.3, 0.15), frame=400),
]
OFFICERS = [
    dict(id='officer_1', avatar='Male_Adult_06', height=1.70, hair=dict(inflate=0.01, whiskers=0.7),
         coat=dict(kind='officer', color=(0.9, 0.89, 0.85), collar_color=(0.62, 0.08, 0.1), cuff_color=(0.62, 0.08, 0.1)),
         legs=dict(kind='pantaloons', color=(0.42, 0.46, 0.5)), frame=100, officer=True),
    dict(id='officer_2', avatar='Business_Male_03', height=1.66, hair=dict(inflate=0.01, whiskers=0.5),
         coat=dict(kind='officer', color=(0.9, 0.89, 0.85), collar_color=(0.45, 0.62, 0.8), cuff_color=(0.45, 0.62, 0.8)),
         legs=dict(kind='pantaloons', color=(0.42, 0.46, 0.5)), frame=500, officer=True, seated=True),
]


def prep(spec, sex, seated):
    s = dict(spec); s['sex'] = sex; s['seated'] = spec.get('seated', seated)
    s['seed'] = abs(hash(spec['id'])) % 1000
    if sex == 'f':
        s['posed_swatches'] = ['skirt', 'petticoat', 'hankie'] + (['shawl'] if spec.get('shawl') else [])
    if sex == 'm':
        s['posed_swatches'] = ['tails', 'shako' if spec.get('officer') else 'hat']
    return s


ALL = [prep(s, 'm', True) for s in MEN_SEATED] + [prep(s, 'f', True) for s in WOMEN_SEATED] + \
      [prep(s, 'm', False) for s in MEN_STANDING] + [prep(s, 'f', False) for s in WOMEN_STANDING] + \
      [prep(s, 'm', False) for s in OFFICERS]

LOD0_AVATAR = {'m': 2000, 'f': 1240}
LOD1 = 760


def base_pose(fig):
    sp = fig.spec
    if sp['seated']:
        PS.seated(fig, frame=sp.get('frame', 120), clip=sp.get('clip'))
    else:
        PS.standing(fig, frame=sp.get('frame', 60), clip=sp.get('clip'))
    rng = random.Random(sp['seed'])
    rbx.rot_world(fig.arm, 'Head', (0, 0, 1), rng.uniform(-12, 12))


def extras(fig, wave):
    sp = fig.spec; out = []
    pc = PO.posed_points(fig, fig.proxy)
    if sp['sex'] == 'f':
        out += PO.skirt(fig, pc, seated=sp['seated'])[0]
        if sp.get('shawl'):
            out += PO.shawl(fig, pc)
        if wave:
            hk = PO.handkerchief(phase=0.0 if wave == 'A' else 2.2)
            out.append(PO.hold_hankie(hk, fig, 'R'))
    else:
        if not sp['seated']:
            out += PO.tails(fig, pc)
        hat = PO.shako(k=fig.k) if sp.get('officer') else PO.top_hat(k=fig.k)
        if wave:
            out.append(PO.hold_hat_wave(hat, fig, 'R'))
        elif sp['seated']:
            kl = rbx.head(fig.arm, 'L Calf'); kr = rbx.head(fig.arm, 'R Calf'); hl = rbx.head(fig.arm, 'L Thigh')
            hat.data.transform(Matrix.Translation(((kl.x + kr.x) / 2, (kl.y + kr.y) / 2 * 0.6 + hl.y * 0.4, kl.z + 0.07)))
            out.append(hat)
        else:
            out.append(PO.hold_hat_side(hat, fig, 'L'))
    return out


def main():
    rbx.reset()
    atlas = EX.Atlas(2048, 512)
    variants = []; meta = []
    for sp in ALL:
        fig = FG.build(sp, decimate=LOD0_AVATAR[sp['sex']])
        tile = TP.paint_tile(fig, 512)
        off = atlas.place(tile)
        for wave in (None, 'A', 'B'):
            base_pose(fig)
            if wave:
                PS.wave(fig, wave, 'R')
                PS.grip(fig, 'R', 50 if sp['sex'] == 'm' else 65)
            elif sp['sex'] == 'm' and not sp['seated']:
                PS.grip(fig, 'L', 45)
            name = sp['id'] + ('' if not wave else '_wave' + wave)
            o = PO.static_copy(fig, name, extras(fig, wave))
            EX.remap_uv(o, off)
            o1 = EX.decimate_static(o, LOD1, name + '_lod1')
            variants += [o, o1]
            meta.append(dict(name=name, lod0=P.tri_count(o), lod1=P.tri_count(o1)))
        fig.mesh.hide_set(True); fig.proxy.hide_set(True); fig.arm.hide_set(True)
        fig.mesh.hide_render = True; fig.arm.hide_render = True
        sp['_fig'] = fig
        print('built', sp['id'], meta[-3:])
    img = PT.save_image_np(atlas.img, os.path.join(WORK, 'audience_atlas.png'), 'audience_atlas')
    m = matl.atlas_material('audience', img, uv='TILE')
    for o in variants:
        matl.set_material(o, m)
    if '--review' in ARGS:
        for sfx in ('', '_waveA', '_waveB', '_lod1'):
            review_render(variants, sfx)
        close_render(variants)
        for o in variants:
            o.hide_render = False
    for o in variants:
        EX.finalize(o, o.name)
    EX.export_glb(variants, os.path.join(WORK, 'audience_raw.glb'))
    info = []
    for sp in ALL:
        fig = sp['_fig']
        info.append(dict(id=sp['id'], avatar=sp['avatar'], sex=sp['sex'], height=sp['height'],
                         pose='seated' if sp['seated'] else 'standing', seat_height=PS.SEAT_H if sp['seated'] else None,
                         right_hand=('shako' if sp.get('officer') else 'top hat') if sp['sex'] == 'm' else 'white handkerchief',
                         wave_hand='right', variants=[x for x in meta if x['name'].startswith(sp['id'])]))
    json.dump(info, open(os.path.join(WORK, 'audience_meta.json'), 'w'), indent=1)


def close_render(variants):
    review.setup_scene(res=(1600, 900))
    pick = ['man_seated_1', 'woman_seated_1', 'woman_seated_3', 'man_standing_1', 'woman_standing_2', 'officer_1']
    objs = [bpy.data.objects[n] for n in pick]
    for o in variants:
        o.hide_render = o not in objs
    for i, o in enumerate(objs):
        o.location = ((i % 3) * 0.75 - 0.75, (i // 3) * 1.6, 0)
    for lname in ('flat', 'candle'):
        (review.light_flat if lname == 'flat' else review.light_candle)((0, 0, 1))
        cam = review._cam('c', (0.9, -3.2, 1.55), (0, 0.6, 1.15), lens=50)
        bpy.context.scene.camera = cam
        bpy.context.scene.render.filepath = os.path.join(REV, f'audience_close_{lname}.png')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam)
    for o in objs:
        o.location = (0, 0, 0)


def review_render(variants, suffix='', res=(2400, 900)):
    review.setup_scene(res=res)
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.dimensions.length > 3:
            print('BIG', o.name, tuple(o.dimensions))
    if suffix == '_lod1':
        sel = lambda o: o.name.endswith('_lod1') and '_wave' not in o.name
    else:
        sel = lambda o: (not o.name.endswith('_lod1')) and ((suffix == '' and '_wave' not in o.name) or (suffix and o.name.endswith(suffix)))
    for o in variants:
        o.hide_render = not sel(o)
    objs = [o for o in variants if sel(o)]
    x = -len(objs) * 0.35
    for o in objs:
        o.location.x = x; x += 0.75
    review.scale_bar(x=x + 0.1)
    for lname in ('flat', 'candle'):
        for v, ang in (('front', 0), ('q34', 30)):
            (review.light_flat if lname == 'flat' else review.light_candle)((0, 0, 1))
            a = math.radians(ang)
            cam = review._cam('c', (math.sin(a) * 14, -math.cos(a) * 14, 1.6), (0, 0, 0.9), lens=50)
            cam.data.type = 'ORTHO'; cam.data.ortho_scale = 12.5
            bpy.context.scene.camera = cam
            bpy.context.scene.render.filepath = os.path.join(REV, f'audience{suffix or "_base"}_{lname}_{v}.png')
            bpy.ops.render.render(write_still=True)
            bpy.data.objects.remove(cam)
    for o in objs:
        o.location.x = 0


main()

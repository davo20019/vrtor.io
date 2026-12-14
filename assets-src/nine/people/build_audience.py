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

import cast as CA

# Identities come from lib/cast.py (heads, ages, hair, clothes varied per person). Colours are sRGB; sources in
# the research notes (Wien Museum plates 48706, 48708, 48713, 48117, 48125, 55090; Met 678885, 90816; V&A).
N = dict(man_seated=8, woman_seated=8, man_standing=6, woman_standing=3)


def _people():
    out = []
    for k in range(1, N['man_seated'] + 1):
        sp = CA.man(100 + k * 3, 'audience', seed=7); sp.update(id=f'man_seated_{k}', frame=120 + 97 * k); out.append((sp, 'm', True))
    for k in range(1, N['woman_seated'] + 1):
        sp = CA.woman(k, 'audience', seed=3, seated=True); sp.update(id=f'woman_seated_{k}', frame=150 + 113 * k); out.append((sp, 'f', True))
    for k in range(1, N['man_standing'] + 1):
        sp = CA.man(200 + k * 5, 'audience', seed=19); sp.update(id=f'man_standing_{k}', frame=40 + 61 * k)
        if k % 2 == 0:
            sp['clip'] = 'm_idle_neutral_03'
        out.append((sp, 'm', False))
    for k in range(1, N['woman_standing'] + 1):
        sp = CA.woman(20 + k, 'audience', seed=5, seated=False); sp.update(id=f'woman_standing_{k}', frame=60 + 170 * k)
        if k == 2:
            sp['clip'] = 'f_idle_neutral_03'
        out.append((sp, 'f', False))
    # Austrian officers: an artillery officer in the brown coat with red facings, and a Jaeger officer in pike
    # grey with green; black stock, gold and black sash, sword, shako in the hand (a white infantry coat read as a
    # waiter's jacket at a distance)
    o1 = CA.man(300, 'audience', seed=1)
    o1.update(id='officer_1', head='Male_Adult_11', height=1.70, frame=100, officer=True, neckcloth='plain',
              hair=dict(style='crop', color=(0.12, 0.08, 0.05), whiskers=0.7),
              coat=dict(kind='officer', color=(0.3, 0.2, 0.12), collar_color=(0.62, 0.08, 0.1), cuff_color=(0.62, 0.08, 0.1),
                        buttons=(0.85, 0.68, 0.32)),
              legs=dict(kind='pantaloons', color=(0.42, 0.46, 0.5)))
    o2 = CA.man(301, 'audience', seed=2)
    o2.update(id='officer_2', head='Business_Male_03', height=1.66, frame=500, officer=True, seated=True, neckcloth='plain',
              hair=dict(style='swept', color=(0.2, 0.13, 0.08), whiskers=0.5),
              coat=dict(kind='officer', color=(0.42, 0.45, 0.47), collar_color=(0.1, 0.26, 0.14), cuff_color=(0.1, 0.26, 0.14),
                        buttons=(0.85, 0.68, 0.32)),
              legs=dict(kind='pantaloons', color=(0.38, 0.41, 0.43)))
    out += [(o1, 'm', False), (o2, 'm', True)]
    return out


def prep(spec, sex, seated):
    s = dict(spec); s['sex'] = sex; s['seated'] = spec.get('seated', seated)
    s.setdefault('seed', sum(map(ord, spec['id'])) * 7)
    s['detail'] = 1
    if sex == 'f':
        s['posed_swatches'] = ['skirt', 'petticoat', 'hankie'] + (['shawl'] if spec.get('shawl') else [])
    if sex == 'm':
        s['posed_swatches'] = ['tails', 'shako' if spec.get('officer') else 'hat']
    return s


ALL = [prep(s, sex, seated) for s, sex, seated in _people()]

LOD0_AVATAR = {'m': 2150, 'f': 1600}
LOD0_MAX = 3990
LOD1 = 880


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
    atlas = EX.Atlas(4096, 680)
    variants = []; meta = []
    only = ARGS[ARGS.index('--only') + 1].split(',') if '--only' in ARGS else None
    todo = [sp for sp in ALL if not only or sp['id'] in only]
    for sp in todo:
        fig = FG.build(sp, decimate=LOD0_AVATAR[sp['sex']])
        tile = TP.paint_tile(fig, 680)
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
            n0 = P.tri_count(o)
            if n0 > LOD0_MAX:
                md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = LOD0_MAX / n0; md.use_collapse_triangulate = True
                bpy.context.view_layer.objects.active = o
                bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
                bpy.ops.object.modifier_apply(modifier='dec')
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
    EX.export_glb(variants, os.path.join(WORK, 'audience_raw.glb' if not only else 'audience_part.glb'), jpeg_quality=85)
    if only:
        return
    info = []
    for sp in ALL:
        fig = sp['_fig']
        info.append(dict(id=sp['id'], head=sp.get('head'), body=sp.get('body'), age=sp.get('age'), sex=sp['sex'], height=sp['height'],
                         pose='seated' if sp['seated'] else 'standing', seat_height=PS.SEAT_H if sp['seated'] else None,
                         right_hand=('shako' if sp.get('officer') else 'top hat') if sp['sex'] == 'm' else 'white handkerchief',
                         wave_hand='right', variants=[x for x in meta if x['name'].startswith(sp['id'])]))
    json.dump(info, open(os.path.join(WORK, 'audience_meta.json'), 'w'), indent=1)


def close_render(variants):
    review.setup_scene(res=(1600, 900))
    pick = ['man_seated_1', 'woman_seated_1', 'woman_seated_3', 'man_standing_1', 'woman_standing_2', 'officer_1']
    if '--only' in ARGS:
        pick = [n for n in pick if n in bpy.data.objects]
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

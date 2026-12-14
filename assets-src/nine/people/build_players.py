"""Builds apps/nine/public/people/players.glb: the orchestra with its 1824 instruments in playing
position, the chorus holding their parts, Conradin Kreutzer at a Viennese grand, and a chair.
Run: blender -b --factory-startup --python build_players.py [-- --review]
Seated players: origin on the floor below the front edge of a 0.45 m seat (chair not included:
use prop_chair at the same origin). Standing: origin between the feet. All face +Z (glTF)."""
import bpy, sys, os, json, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'lib'))
import rbx, figure as FG, tilepaint as TP, paint as PT, posed as PO, poses as PS, matl, export as EX, pieces as P, review
import instruments as IN, play as PL
import numpy as np
from mathutils import Vector, Matrix

WORK = os.path.join(HERE, 'work'); REV = os.path.join(HERE, 'review')
os.makedirs(WORK, exist_ok=True); os.makedirs(REV, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

BLACK = (0.035, 0.035, 0.04); NAVY = (0.06, 0.08, 0.2); BROWN = (0.22, 0.13, 0.07); GREEN = (0.07, 0.14, 0.09)
WHITE = (0.93, 0.92, 0.88); CREAM = (0.9, 0.86, 0.74)
GLOVE = (0.93, 0.91, 0.85)

IDS = {
    'P1': dict(avatar='Male_Adult_13', height=1.66, hair=dict(inflate=0.012, whiskers=0.5), coat=dict(color=BLACK, buttons=(0.12, 0.12, 0.12)),
               waistcoat=WHITE, legs=dict(kind='pantaloons', color=BLACK)),
    'P2': dict(avatar='Male_Adult_16', height=1.64, hair=dict(inflate=0.012, color=(0.45, 0.33, 0.2)), coat=dict(color=NAVY, buttons=(0.8, 0.62, 0.3)),
               waistcoat=CREAM, legs=dict(kind='pantaloons', color=(0.35, 0.35, 0.36))),
    'P3': dict(avatar='Male_Adult_20', height=1.67, hair=dict(inflate=0.012, whiskers=0.4), coat=dict(color=BROWN, buttons=(0.2, 0.12, 0.06)),
               waistcoat=WHITE, legs=dict(kind='pantaloons', color=BLACK)),
    'P4': dict(avatar='Male_Adult_08', height=1.68, hair=dict(inflate=0.01, grey=0.35, whiskers=0.6), coat=dict(color=BLACK, buttons=(0.12, 0.12, 0.12)),
               waistcoat=(0.1, 0.1, 0.1), legs=dict(kind='breeches', color=BLACK, stockings=(0.08, 0.08, 0.08))),
    'P5': dict(avatar='Business_Male_06', height=1.65, hair=dict(inflate=0.008), coat=dict(color=GREEN, buttons=(0.8, 0.62, 0.3)),
               waistcoat=WHITE, legs=dict(kind='pantaloons', color=(0.25, 0.25, 0.26))),
    'P6': dict(avatar='Male_Adult_01', height=1.63, hair=dict(inflate=0.012), coat=dict(color=BLACK, buttons=(0.12, 0.12, 0.12)),
               waistcoat=CREAM, legs=dict(kind='pantaloons', color=BLACK)),
    'C1': dict(avatar='Male_Adult_07', height=1.67, hair=dict(inflate=0.012, whiskers=0.5), coat=dict(color=BLACK), waistcoat=WHITE,
               legs=dict(kind='pantaloons', color=BLACK)),
    'C2': dict(avatar='Male_Adult_11', height=1.64, hair=dict(inflate=0.012), coat=dict(color=NAVY, buttons=(0.8, 0.62, 0.3)), waistcoat=WHITE,
               legs=dict(kind='pantaloons', color=(0.2, 0.2, 0.22))),
    'C3': dict(avatar='Business_Male_07', height=1.62, hair=dict(inflate=0.008, grey=0.5), coat=dict(color=BLACK), waistcoat=(0.1, 0.1, 0.1),
               legs=dict(kind='pantaloons', color=BLACK)),
    'W1': dict(avatar='Female_Adult_01', height=1.55, sex='f', hair=dict(color=(0.3, 0.2, 0.11)),
               dress=dict(color=(0.93, 0.92, 0.87), trim=(0.93, 0.92, 0.87), band=(0.85, 0.83, 0.78), hem='flounce'), gloves=GLOVE,
               shawl=dict(color=(0.62, 0.12, 0.12), border=(0.15, 0.1, 0.06)), headwear=dict(kind='none')),
    'W2': dict(avatar='Female_Adult_04', height=1.53, sex='f', hair=dict(color=(0.2, 0.13, 0.08)),
               dress=dict(color=(0.72, 0.8, 0.9), trim=(0.95, 0.94, 0.9), band=(0.5, 0.6, 0.75), hem='rouleaux'), gloves=GLOVE,
               shawl=dict(color=(0.93, 0.91, 0.85), border=(0.6, 0.45, 0.2)), headwear=dict(kind='none')),
    'W3': dict(avatar='Female_Adult_15', height=1.56, sex='f', hair=dict(color=(0.4, 0.28, 0.15)),
               dress=dict(color=(0.9, 0.84, 0.78), trim=(0.9, 0.84, 0.78), band=(0.7, 0.55, 0.45), hem='band'), gloves=GLOVE,
               shawl=dict(color=(0.2, 0.28, 0.4), border=(0.75, 0.6, 0.3)), headwear=dict(kind='none')),
    # boys of the theatre chorus in skeleton suits (short jacket buttoned to high trousers, open white collar)
    'B1': dict(avatar='Male_Child_01', height=1.42, hair=dict(inflate=0.01), coat=dict(color=(0.12, 0.16, 0.3), buttons=(0.8, 0.62, 0.3), closed=True),
               waistcoat=(0.12, 0.16, 0.3), legs=dict(kind='pantaloons', color=(0.12, 0.16, 0.3)), cravat=False, collar=False, boy=True),
    'K': dict(avatar='Business_Male_04', height=1.66, hair=dict(inflate=0.006, grey=0.3, whiskers=0.4), coat=dict(color=BLACK, buttons=(0.12, 0.12, 0.12)),
              waistcoat=WHITE, legs=dict(kind='pantaloons', color=BLACK)),
}

# name, identity, posture, builder
ITEMS = [
    ('player_violin_A', 'P1', 'seated', lambda f: PL.bowed(f, 'violin', 'A')),
    ('player_violin_B', 'P1', 'seated', lambda f: PL.bowed(f, 'violin', 'B')),
    ('player_viola_A', 'P2', 'seated', lambda f: PL.bowed(f, 'viola', 'A')),
    ('player_viola_B', 'P2', 'seated', lambda f: PL.bowed(f, 'viola', 'B')),
    ('player_cello_A', 'P3', 'seated', lambda f: PL.bowed(f, 'cello', 'A')),
    ('player_cello_B', 'P3', 'seated', lambda f: PL.bowed(f, 'cello', 'B')),
    ('player_bass_A', 'P4', 'standing', lambda f: PL.bowed(f, 'bass', 'A')),
    ('player_bass_B', 'P4', 'standing', lambda f: PL.bowed(f, 'bass', 'B')),
    ('player_flute', 'P5', 'seated', lambda f: PL.wind(f, 'flute')),
    ('player_oboe', 'P6', 'seated', lambda f: PL.wind(f, 'oboe')),
    ('player_clarinet', 'P1', 'seated', lambda f: PL.wind(f, 'clarinet')),
    ('player_bassoon', 'P2', 'seated', lambda f: PL.wind(f, 'bassoon')),
    ('player_contrabassoon', 'P3', 'standing', lambda f: PL.wind(f, 'contrabassoon')),
    ('player_horn', 'P5', 'seated', lambda f: PL.brass(f, 'horn')),
    ('player_trumpet', 'P6', 'seated', lambda f: PL.brass(f, 'trumpet')),
    ('player_trombone', 'P4', 'standing', lambda f: PL.brass(f, 'trombone')),
    ('player_timpani', 'P1', 'standing', lambda f: PL.percussion(f, 'timpani')),
    ('player_triangle', 'P2', 'standing', lambda f: PL.percussion(f, 'triangle')),
    ('player_cymbals', 'P3', 'standing', lambda f: PL.percussion(f, 'cymbals')),
    ('player_bassdrum', 'P6', 'standing', lambda f: PL.percussion(f, 'bassdrum')),
    ('chorus_man_1', 'C1', 'standing', PL.chorus_music),
    ('chorus_man_2', 'C2', 'standing', PL.chorus_music),
    ('chorus_man_3', 'C3', 'standing', PL.chorus_music),
    ('chorus_woman_1', 'W1', 'standing', PL.chorus_music),
    ('chorus_woman_2', 'W2', 'standing', PL.chorus_music),
    ('chorus_woman_3', 'W3', 'standing', PL.chorus_music),
    ('chorus_boy_1', 'B1', 'standing', PL.chorus_music),
    ('pianist_kreutzer', 'K', 'seated', lambda f: PL.at_piano(f)),
]
DEC = {'m': 1900, 'f': 1300}


def prep(key):
    s = dict(IDS[key]); s['id'] = key; s.setdefault('sex', 'm'); s['seed'] = sum(map(ord, key)) * 7
    if s['sex'] == 'f':
        s['posed_swatches'] = ['skirt', 'petticoat', 'shawl']
    else:
        s['posed_swatches'] = ['tails']
    return s


def props_tile(S=512):
    tile = np.zeros((S, S, 3), np.float32)
    rects = {}
    n = 4
    for i, name in enumerate(IN.PROP_SW):
        c = i % n; r = i // n
        x0, y0 = c * S // n, r * S // n
        w = S // n
        u = (np.arange(w) + 0.5) / w; U, V = np.meshgrid(u, u)
        nz = PT.noise2(w, w, 6, seed=i); fine = PT.noise2(w, w, 1.5, seed=i + 9, octaves=1)
        tile[y0:y0 + w, x0:x0 + w] = TP.paint_material(name, U, V, nz, fine, i)
        rects[name] = (c / n, r / n, (c + 1) / n, (r + 1) / n)
    return tile, rects


def to_atlas_rects(rects, off):
    u0, v0, s = off
    return {k: (u0 + r[0] * s, v0 + r[1] * s, u0 + r[2] * s, v0 + r[3] * s) for k, r in rects.items()}


def main():
    rbx.reset()
    atlas = EX.Atlas(2048, 512)
    ptile, prects = props_tile(512)
    poff = atlas.place(ptile)
    arects = to_atlas_rects(prects, poff)
    figs = {}; offs = {}
    out = []; meta = []
    only = None
    if '--only' in ARGS:
        only = ARGS[ARGS.index('--only') + 1].split(',')
    for name, key, posture, fn in ITEMS:
        if only and name not in only:
            continue
        if key not in figs:
            sp = prep(key)
            figs[key] = FG.build(sp, decimate=DEC[sp['sex']])
            offs[key] = atlas.place(TP.paint_tile(figs[key], 512))
            print('identity', key)
        fig = figs[key]; sp = fig.spec
        if posture == 'seated':
            PS.seated(fig, frame=120 + (hash(name) % 5) * 40)
        else:
            clip = 'm_idle_neutral_01' if sp['sex'] == 'm' else 'f_idle_neutral_01'
            PS.standing(fig, clip=clip, frame=60)
        PL.DEBUG.clear()
        props = fn(fig)
        if PL.DEBUG:
            print('IKMISS', name, PL.DEBUG)
        if '--debug' in ARGS:
            for p in props:
                bb = [p.matrix_world @ v.co for v in p.data.vertices]
                print('DBG', name, p.name, 'min', [round(min(c[i] for c in bb), 3) for i in range(3)], 'max', [round(max(c[i] for c in bb), 3) for i in range(3)], 'mouth', PL.mouth(fig))
        pc = PO.posed_points(fig, fig.proxy)
        ex = []
        if sp['sex'] == 'f':
            ex += PO.skirt(fig, pc)[0]
            if sp.get('shawl'):
                ex += PO.shawl(fig, pc)
        elif posture == 'standing' and not sp.get('boy'):
            ex += PO.tails(fig, pc)
        o = PO.static_copy(fig, name, ex)
        EX.remap_uv(o, offs[key])
        for p in props:
            IN.prop_uv(p, arects)
            # props carry only the TILE layer at join time
            for uv in list(p.data.uv_layers):
                if uv.name != 'TILE':
                    p.data.uv_layers.remove(uv)
        if props:
            for uv in list(o.data.uv_layers):
                if uv.name != 'TILE':
                    o.data.uv_layers.remove(uv)
            bpy.ops.object.select_all(action='DESELECT')
            for p in props:
                p.select_set(True)
            o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.join()
        out.append(o)
        o1 = EX.decimate_static(o, 900, name + '_lod1')
        out.append(o1)
        meta.append(dict(name=name, identity=key, avatar=sp['avatar'], posture=posture, lod0=P.tri_count(o), lod1=P.tri_count(o1), height=sp['height']))
        print('item', name, P.tri_count(o), P.tri_count(o1))
    for f in figs.values():
        f.mesh.hide_set(True); f.proxy.hide_set(True); f.arm.hide_set(True)
        f.mesh.hide_render = True; f.arm.hide_render = True
    # piano and chair
    pianist = PL
    pno = IN.piano()
    pno.data.transform(Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation((0, 0, 0)))
    pno.data.transform(Matrix.Translation((0, -0.34, 0)))  # key fronts 0.14 m in front of the seat edge
    IN.prop_uv(pno, arects)
    pno.name = 'prop_piano'
    ch = IN.chair(); IN.prop_uv(ch, arects)
    out += [pno, ch]
    meta.append(dict(name='prop_piano', lod0=P.tri_count(pno), note='same origin and rotation as pianist_kreutzer'))
    meta.append(dict(name='prop_chair', lod0=P.tri_count(ch), note='origin on the floor below the seat front edge, seat 0.45 m'))
    img = PT.save_image_np(atlas.img, os.path.join(WORK, 'players_atlas.png'), 'players_atlas')
    m = matl.atlas_material('players', img, uv='TILE')
    for o in out:
        matl.set_material(o, m)
    if '--review' in ARGS:
        lod1s = [o for o in out if o.name.endswith('_lod1')]
        for o in lod1s:
            o.hide_render = True
        review_render([o for o in out if not o.name.endswith('_lod1')])
        for o in lod1s:
            o.hide_render = False
    if '--close' in ARGS:
        review.setup_scene(res=(900, 1100))
        for o in out:
            for p in out:
                p.hide_render = p is not o
            for v, d in (('front', (0, -1, 0.15)), ('side', (-1, -0.6, 0.2))):
                review.render_close(os.path.join(REV, f'close_{o.name}_{v}.png'), (0, -0.1, 0.95), d, dist=3.0, lens=50, light='flat')
        for p in out:
            p.hide_render = False
    for o in out:
        EX.finalize(o, o.name)
    EX.export_glb(out, os.path.join(WORK, 'players_raw.glb'))
    json.dump(meta, open(os.path.join(WORK, 'players_meta.json'), 'w'), indent=1)


def review_render(objs):
    review.setup_scene(res=(2400, 1300))
    n = len(objs)
    cols = 10
    for i, o in enumerate(objs):
        o.location = ((i % cols) * 1.0 - cols / 2, (i // cols) * 2.2, 0)
    review.scale_bar(x=cols / 2 + 0.2)
    for lname in ('flat', 'candle'):
        for v, ang in (('front', 0), ('q34', 35)):
            (review.light_flat if lname == 'flat' else review.light_candle)((0, 2, 1))
            a = math.radians(ang)
            cam = review._cam('c', (math.sin(a) * 30, -math.cos(a) * 30 + 2, 7), (0, 2.2, 0.8), lens=50)
            cam.data.type = 'ORTHO'; cam.data.ortho_scale = 11.5
            bpy.context.scene.camera = cam
            bpy.context.scene.render.filepath = os.path.join(REV, f'players_{lname}_{v}.png')
            bpy.ops.render.render(write_still=True)
            bpy.data.objects.remove(cam)
    # close pages: seven at a time, three-quarter from the front
    for pg in range(0, n, 7):
        grp = objs[pg:pg + 7]
        for o in objs:
            o.hide_render = o not in grp
        for i, o in enumerate(grp):
            o.location = (i * 1.25 - 3.75, 0, 0)
        review.light_flat((0, 0, 1))
        cam = review._cam('c', (-6, -22, 5), (0, 0, 0.85), lens=50)
        cam.data.type = 'ORTHO'; cam.data.ortho_scale = 9.2
        bpy.context.scene.camera = cam
        bpy.context.scene.render.filepath = os.path.join(REV, f'players_page{pg // 7}.png')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam)
    for o in objs:
        o.location = (0, 0, 0); o.hide_render = False


main()

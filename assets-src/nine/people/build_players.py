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

import cast as CA

# parts: (part, variants K, posture, builder(fig, k, phase))
STRINGS = [('violin', 6, 'seated'), ('viola', 4, 'seated'), ('cello', 4, 'seated'), ('bass', 4, 'standing')]
WINDS = [('flute', 3, 'seated'), ('oboe', 3, 'seated'), ('clarinet', 3, 'seated'), ('bassoon', 3, 'seated'), ('contrabassoon', 1, 'standing')]
BRASS = [('horn', 4, 'seated'), ('trumpet', 2, 'seated'), ('trombone', 3, 'standing')]
PERC = [('timpani', 1, 'standing'), ('triangle', 1, 'standing'), ('cymbals', 1, 'standing'), ('bassdrum', 1, 'standing')]
CHORUS = [('man', 6), ('woman', 6), ('boy', 3)]
TROMBONE_KIND = {1: 'alto', 2: 'tenor', 3: 'bass'}
N_MEN = 46
MEN = [CA.man(i, 'player') for i in range(N_MEN)]
WOMEN = [CA.woman(i, 'chorus', seed=11, seated=False) for i in range(6)]
BOYS = [CA.boy(i) for i in range(3)]
KREUTZER = dict(CA.man(3, 'player', seed=500), id='K', head='Business_Male_04', age=44,
                hair=dict(style='swept', color=(0.2, 0.13, 0.08), grey=0.3, whiskers=0.4))


def _items():
    """(name, identity spec, posture, builder) for every variant, men taken in turn from the pool."""
    out = []; cur = [0]
    def next_man():
        sp = MEN[cur[0] % N_MEN]; cur[0] += 1
        return sp
    for part, K, posture in STRINGS:
        for k in range(1, K + 1):
            sp = next_man()
            for ph in ('A', 'B'):
                out.append((f'player_{part}_{k}_{ph}', sp, posture, (lambda f, part=part, ph=ph: PL.bowed(f, part, ph))))
    for part, K, posture in WINDS:
        for k in range(1, K + 1):
            out.append((f'player_{part}_{k}', next_man(), posture, (lambda f, part=part: PL.wind(f, part))))
    for part, K, posture in BRASS:
        for k in range(1, K + 1):
            kind = part if part != 'trombone' else ('trombone', TROMBONE_KIND[k])
            out.append((f'player_{part}_{k}', next_man(), posture, (lambda f, kind=kind: PL.brass(f, kind))))
    for part, K, posture in PERC:
        for k in range(1, K + 1):
            out.append((f'player_{part}_{k}', next_man(), posture, (lambda f, part=part: PL.percussion(f, part))))
    for k in range(1, 7):
        out.append((f'chorus_man_{k}', next_man(), 'standing', PL.chorus_music))
    for k in range(1, 7):
        out.append((f'chorus_woman_{k}', WOMEN[k - 1], 'standing', PL.chorus_music))
    for k in range(1, 4):
        out.append((f'chorus_boy_{k}', BOYS[k - 1], 'standing', PL.chorus_music))
    out.append(('pianist_kreutzer', KREUTZER, 'seated', lambda f: PL.at_piano(f)))
    return out


ITEMS = _items()
DEC = {'m': 1750, 'f': 1300}
LOD0_MAX = 4480; LOD1_MAX = 1180


def prep(sp):
    s = dict(sp); s.setdefault('sex', 'm'); s['detail'] = 1
    if s['sex'] == 'f':
        s['posed_swatches'] = ['skirt', 'petticoat'] + (['shawl'] if s.get('shawl') else [])
    else:
        s['posed_swatches'] = ['tails']
    return s


def props_tile(S=1024):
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


class Cells:
    """Free 512 cells of the 4096 atlas; the props take a 2x2 block in the last corner."""
    def __init__(self, atlas):
        self.a = atlas; n = atlas.n
        self.free = [(c, r) for r in range(n) for c in range(n) if not (c >= n - 2 and r >= n - 2)]

    def place(self, img):
        c, r = self.free.pop(0)
        return self.a.place_at(img, c, r)


def pose(fig, name, posture):
    sp = fig.spec
    if posture == 'seated':
        PS.seated(fig, frame=120 + (sum(map(ord, name)) % 5) * 40)
    else:
        clip = 'm_idle_neutral_01' if sp['sex'] == 'm' else 'f_idle_neutral_01'
        PS.standing(fig, clip=clip, frame=60)


def strip_uv(o):
    for uv in list(o.data.uv_layers):
        if uv.name != 'TILE':
            o.data.uv_layers.remove(uv)


def attach(o, props, arects):
    if not props:
        return o
    for p in props:
        IN.prop_uv(p, arects)
        strip_uv(p)
    strip_uv(o)
    bpy.ops.object.select_all(action='DESELECT')
    for p in props:
        p.select_set(True)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()
    return o


def fit(o, target):
    n = P.tri_count(o)
    if n <= target:
        return o
    md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = target / n; md.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='dec')
    return o


def main():
    rbx.reset()
    atlas = EX.Atlas(4096, 512)
    cells = Cells(atlas)
    ptile, prects = props_tile(1024)
    poff = atlas.place_at(ptile, atlas.n - 2, atlas.n - 2)
    arects = to_atlas_rects(prects, poff)
    figs = {}; offs = {}
    out = []; meta = []
    only = None
    if '--only' in ARGS:
        only = ARGS[ARGS.index('--only') + 1].split(',')
    for name, ident, posture, fn in ITEMS:
        if only and not any(name.startswith(x) for x in only):
            continue
        key = ident['id']
        if key not in figs:
            sp = prep(ident)
            figs[key] = FG.build(sp, decimate=DEC[sp['sex']])
            offs[key] = cells.place(TP.paint_tile(figs[key], 512))
            print('identity', key, sp.get('head'), flush=True)
        fig = figs[key]; sp = fig.spec
        pose(fig, name, posture)
        PL.DEBUG.clear()
        IN.LOD = 0
        props = fn(fig)
        if PL.DEBUG:
            print('IKMISS', name, PL.DEBUG)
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
        ptris = sum(P.tri_count(p) for p in props)
        fit(o, LOD0_MAX - ptris)
        # LOD1: the body decimated on its own and a low-detail instrument built in the same pose
        o1 = EX.decimate_static(o, 10 ** 9, name + '_lod1')
        for p in props:
            p.name = 'tmp'
        attach(o, props, arects)
        pose(fig, name, posture)
        IN.LOD = 1
        props1 = fn(fig)
        IN.LOD = 0
        p1 = sum(P.tri_count(p) for p in props1)
        fit(o1, max(LOD1_MAX - p1, 520))
        attach(o1, props1, arects)
        out += [o, o1]
        meta.append(dict(name=name, identity=key, head=sp.get('head'), body=sp.get('body'), age=sp.get('age'), posture=posture,
                         lod0=P.tri_count(o), lod1=P.tri_count(o1), height=sp['height']))
        print('item', name, P.tri_count(o), P.tri_count(o1), flush=True)
    for f in figs.values():
        f.mesh.hide_set(True); f.proxy.hide_set(True); f.arm.hide_set(True)
        f.mesh.hide_render = True; f.arm.hide_render = True
    # piano and chair
    IN.LOD = 0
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
        lod0 = [o for o in out if not o.name.endswith('_lod1')]
        for o in out:
            o.hide_render = o not in lod0
        review_render(lod0)
        lod1 = [o for o in out if o.name.endswith('_lod1')]
        for o in out:
            o.hide_render = o not in lod1
        review_render(lod1, prefix='players_lod1')
        for o in out:
            o.hide_render = False
    for o in out:
        EX.finalize(o, o.name)
    EX.export_glb(out, os.path.join(WORK, 'players_raw.glb' if not only else 'players_part.glb'), jpeg_quality=85)
    if not only:
        variants = {}
        for x in meta:
            n = x['name']
            if n.startswith('player_'):
                part = n[7:].rsplit('_', 2 if n.endswith(('_A', '_B')) else 1)[0]
                variants[part] = max(variants.get(part, 0), int(n.split('_')[-2 if n.endswith(('_A', '_B')) else -1]))
            elif n.startswith('chorus_'):
                part = n.rsplit('_', 1)[0]
                variants[part] = max(variants.get(part, 0), int(n.rsplit('_', 1)[1]))
        json.dump(dict(items=meta, variants=variants), open(os.path.join(WORK, 'players_meta.json'), 'w'), indent=1)


def review_render(objs, prefix='players'):
    """Pages of eight, three-quarter from the front in flat light and front in candle light; then backs."""
    review.setup_scene(res=(2400, 1100))
    for pg in range(0, len(objs), 8):
        grp = objs[pg:pg + 8]
        for o in objs:
            o.hide_render = o not in grp
        for i, o in enumerate(grp):
            o.location = (i * 1.3 - 4.55, 0, 0)
        for lname, ang, tag in (('flat', 20, 'q34'), ('candle', 0, 'front'), ('flat', 180, 'back')):
            (review.light_flat if lname == 'flat' else review.light_candle)((0, 0, 1))
            a = math.radians(ang)
            cam = review._cam('c', (math.sin(a) * -22, -math.cos(a) * 22, 4), (0, 0, 0.85), lens=50)
            cam.data.type = 'ORTHO'; cam.data.ortho_scale = 10.6
            bpy.context.scene.camera = cam
            bpy.context.scene.render.filepath = os.path.join(REV, f'{prefix}_p{pg // 8:02d}_{lname}_{tag}.png')
            bpy.ops.render.render(write_still=True)
            bpy.data.objects.remove(cam)
    for o in objs:
        o.location = (0, 0, 0); o.hide_render = False


main()

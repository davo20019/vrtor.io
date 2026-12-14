"""The horses of /teno: "The horse" by Carlos Villalba (CC BY 4.0, sketchfab.com/3d-models/the-horse-1483a55c785d4379a25441681153cfce,
fetched from the Objaverse copy on Hugging Face), brought to 1.50 m at the withers (the Andalusian and Barb-blooded
horses Cortés's men brought from Cuba; Díaz, ch. 23, lists them one by one), given a skeleton here, a Spanish saddle
and saddle cloth, and a four-beat walk (lateral sequence: left hind, left fore, right hind, right fore) and a stand.

Needs the model at ~/vrtor-data/teno/dl/horse-carlosvillalba/1483a55c785d4379a25441681153cfce.glb; then
  BLENDER_USER_RESOURCES=~/vrtor-data/teno/blender-user PEOPLE_LIB=1 blender -b -P assets-src/teno/prepare_horse.py
Writes apps/teno/public/people/horse.bin.gz, horse.vat.gz, horse.webp and adds the horse to people.json.
"""
import gzip, json, math, os, struct, sys
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.environ['PEOPLE_LIB'] = '1'
import prepare_people as PP  # noqa: E402

SRC = os.path.expanduser('~/vrtor-data/teno/dl/horse-carlosvillalba/1483a55c785d4379a25441681153cfce.glb')
WITHERS = 1.50
FPS = 30

# Joints in the model's own units (it faces -y, z up), read off orthographic views and slices of the mesh. The left
# fore is lifted in the model; the walk below sets every bone's direction, so it comes down.
J = {
    'Body': [(0.25, 4.0, 0.5), (0.25, -5.0, 0.5)],
    'Neck': [(0.3, -6.2, 1.0), (0.4, -8.8, 6.0)],
    'Head': [(0.4, -8.8, 6.0), (0.4, -9.9, 3.8)],
    'Tail': [(0.45, 7.7, 1.8), (0.6, 9.3, -3.0)],
}
LEGS = {
    'RF': [(-0.7, -6.4, -0.9), (-0.6, -5.6, -2.4), (-0.29, -5.0, -4.9), (-0.31, -4.75, -7.0), (-0.26, -4.95, -8.0)],
    # The left fore mirrors the right (the model's own is lifted; it is replaced, see build()).
    'LF': [(1.2, -6.4, -0.9), (1.1, -5.6, -2.4), (0.79, -5.0, -4.9), (0.81, -4.75, -7.0), (0.76, -4.95, -8.0)],
    'LH': [(1.1, 3.6, -0.2), (1.3, 1.2, -2.2), (1.1, 2.75, -4.5), (1.05, 1.95, -7.0), (1.08, 1.64, -7.9)],
    'RH': [(-1.0, 3.6, -0.2), (-1.0, 2.0, -2.3), (-1.0, 4.25, -4.4), (-0.93, 4.78, -7.0), (-0.93, 4.52, -7.9)],
}
SEG = ['1', '2', '3', '4']
RADII = {'Body': 2.8, 'Neck': 1.5, 'Head': 1.1, 'Tail': 0.7, '1': 1.0, '2': 0.6, '3': 0.36, '4': 0.36}


def load():
    PP.clean_scene()
    bpy.ops.import_scene.gltf(filepath=SRC)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    return meshes


def angle_curves():
    """Each leg segment's angle from the vertical (degrees, + = its lower end forward) through one stride, phase 0..1
    from the hoof's landing; stance to 0.62, then the swing."""
    def stance_swing(a_strike, a_off, peak):
        def f(p):
            if p < 0.62: return a_strike + (a_off - a_strike) * (p / 0.62)
            t = (p - 0.62) / 0.38
            return a_off + (a_strike - a_off) * (0.5 - 0.5 * math.cos(math.pi * t)) + peak * math.sin(math.pi * t)
        return f
    fore = [stance_swing(-17, -37, 6), stance_swing(12, -22, 22), None, None]
    hind = [stance_swing(60, 38, 8), stance_swing(-25, -45, -10), stance_swing(15, -20, 12), None]
    def cannon_fore(p):
        a = fore[1](p)
        if p > 0.62: a -= 85 * math.sin(math.pi * (p - 0.62) / 0.38) ** 1.2
        return a
    def pastern(p, leg):
        base = (cannon_fore(p) if leg == 'F' else hind[2](p))
        if p < 0.62: return base + 38 + 22 * (p / 0.62) ** 3
        return base - 25 * math.sin(math.pi * (p - 0.62) / 0.38)
    return {
        'F': [fore[0], fore[1], cannon_fore, lambda p: pastern(p, 'F')],
        'H': [hind[0], hind[1], hind[2], lambda p: pastern(p, 'H')],
    }


STAND = {'F': [-27, -4, -4, 38], 'H': [48, -34, -4, 40]}
PHASE = {'LH': 0.0, 'LF': 0.25, 'RH': 0.5, 'RF': 0.75}


def build():
    meshes = load()
    # Units to metres, hooves on the ground, centred.
    allv = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
    ground = min(v.z for v in allv)
    withers = 2.1
    s = WITHERS / (withers - ground)
    T = Matrix.Scale(s, 4) @ Matrix.Translation((-0.25, 0, -ground))
    P = lambda q: T @ Vector(q)
    # The skeleton.
    arm = bpy.data.armatures.new('horse'); rig = bpy.data.objects.new('horse', arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.edit_bones
    def bone(name, a, b, parent=None, connect=False):
        e = eb.new(name); e.head = P(a); e.tail = P(b)
        if parent: e.parent = eb[parent]; e.use_connect = connect
        return e
    bone('Body', *J['Body'])
    bone('Neck', *J['Neck'], 'Body'); bone('Head', *J['Head'], 'Neck', True); bone('Tail', *J['Tail'], 'Body')
    for leg, pts in LEGS.items():
        for k in range(4):
            bone(f'{leg}{SEG[k]}', pts[k], pts[k + 1], 'Body' if k == 0 else f'{leg}{SEG[k - 1]}', k > 0)
    bpy.ops.object.mode_set(mode='OBJECT')
    bones = [b.name for b in arm.bones]
    segs = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm.bones}
    # Weights: each vertex to its nearest bones, by distance over each bone's thickness.
    rad = {n: (RADII[n] if n in RADII else RADII[n[-1]]) * s for n in bones}
    def weights(q):
        ds = []
        for n, (a, b) in segs.items():
            ab = b - a; t = max(0, min(1, (q - a).dot(ab) / ab.length_squared))
            d = (q - (a + ab * t)).length / rad[n]
            ds.append((1 / (d ** 4 + 0.02), n))
        ds.sort(reverse=True)
        ds = ds[:4]; tot = sum(w for w, _ in ds)
        return {n: w / tot for w, n in ds if w / tot > 0.01}
    # Atlas: the coat at the left, mane and tail top right, saddle swatches below them.
    AW, AH = PP.AW, PP.AH
    RECT = {'coat': (0, 0, 1024, 1024), 'hair': (1024, 0, 512, 512)}
    SW = ['cloth', 'leather', 'iron']
    for i, n in enumerate(SW): RECT[n] = (1536 + (i % 4) * 128, 512 + (i // 4) * 128, 128, 128)
    parts = []
    for o in meshes:
        e, m = PP.eval_mesh(o)
        m.calc_loop_triangles()
        mat = o.data.materials[0].name if o.data.materials else ''
        key = 'coat' if 'blinn' in mat else 'hair'
        x0, y0, w, h = RECT[key]
        part = PP.Part()
        for v in m.vertices:
            q = T @ (o.matrix_world @ v.co)
            part.vert(q, weights(q))
        uvl = m.uv_layers.active.data
        for t in m.loop_triangles:
            uvs = [((x0 + (uvl[li].uv[0] % 1.0001) * w) / AW, (y0 + (1 - (uvl[li].uv[1] % 1.0001)) * h) / AH) for li in t.loops]
            part.tri(*t.vertices, uvs, (255, 255) if key == 'coat' else (0, 254))
        parts.append((key, part))
        e.to_mesh_clear()
    # The lifted left fore goes; the right fore, mirrored across the horse's middle, stands in its place.
    Ti = T.inverted()
    def in_lf(q):
        u = Ti @ q; return u.x > 0.6 and ((u.y < -7.9 and u.z < -0.6) or (u.z < -2.2 and u.y < -5.0))
    def in_rf(q):
        u = Ti @ q; return u.x < 0.25 and u.z < -2.2 and -7.6 < u.y < -3.8
    fixed = []
    for key, part in parts:
        out = PP.Part()
        keep = {}
        for t, (a, b, c) in enumerate(part.tris):
            if any(in_lf(part.pos[i]) for i in (a, b, c)): continue
            ids = []
            for i in (a, b, c):
                if i not in keep: keep[i] = out.vert(part.pos[i], part.wts[i])
                ids.append(keep[i])
            out.tri(*ids, part.uv[t], part.flag[t])
        mir = {}
        for t, (a, b, c) in enumerate(part.tris):
            if not all(in_rf(part.pos[i]) for i in (a, b, c)): continue
            ids = []
            for i in (a, b, c):
                if i not in mir:
                    q = part.pos[i]
                    mir[i] = out.vert(Vector((-q.x, q.y, q.z)), {n.replace('RF', 'LF'): w for n, w in part.wts[i].items()})
                ids.append(mir[i])
            out.tri(ids[0], ids[2], ids[1], [part.uv[t][0], part.uv[t][2], part.uv[t][1]], part.flag[t])
        fixed.append((key, out))
    parts = fixed
    coat = next(p for k, p in parts if k == 'coat')
    # Saddle cloth and saddle: the coat over the back, lifted off it.
    def uvsw(name, a, b):
        x0, y0, w, h = RECT[name]; return ((x0 + (0.05 + 0.9 * a) * w) / AW, (y0 + (0.05 + 0.9 * b) * h) / AH)
    def shell(sel, off, sw, flag):
        nrm = [Vector() for _ in coat.pos]
        for (a, b, c) in coat.tris:
            n = (coat.pos[b] - coat.pos[a]).cross(coat.pos[c] - coat.pos[a])
            for i in (a, b, c): nrm[i] += n
        out = PP.Part(); remap = {}
        for (a, b, c) in coat.tris:
            cen = (coat.pos[a] + coat.pos[b] + coat.pos[c]) / 3
            if not sel(cen): continue
            ids = []
            for i in (a, b, c):
                if i not in remap: remap[i] = out.vert(coat.pos[i] + nrm[i].normalized() * off(coat.pos[i]), coat.wts[i])
                ids.append(remap[i])
            out.tri(*ids, [uvsw(sw, (coat.pos[i].y * 3) % 1, (coat.pos[i].z * 3) % 1) for i in (a, b, c)], flag)
        return out
    tops = {}
    for p in coat.pos:
        if abs(p.x) < 0.3: k = round(p.y / 0.05); tops[k] = max(tops.get(k, -9), p.z)
    top = lambda y: max(tops.get(round(y / 0.05) + d, -9) for d in (-1, 0, 1))
    back_y0, back_y1 = P((0, -4.4, 0)).y, P((0, 0.6, 0)).y
    cloth = shell(lambda c: back_y0 < c.y < back_y1 and c.z > top(c.y) - 0.42, lambda q: 0.012, 'cloth', (0, 255))
    sad_y0, sad_y1 = P((0, -3.6, 0)).y, P((0, -0.4, 0)).y
    saddle = shell(lambda c: sad_y0 < c.y < sad_y1 and c.z > top(c.y) - 0.22, lambda q: 0.05, 'leather', (0, 255))
    whole = PP.merge(*[p for _, p in parts], cloth, saddle)
    # Textures.
    from PIL import Image
    atlas = np.zeros((AH, AW, 4), np.float32)
    imgs = {i.name: i for i in bpy.data.images}
    def img(name):
        i = imgs[name]; w, h = i.size
        a = np.array(i.pixels[:], np.float32).reshape(h, w, 4)[::-1] * 255
        return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    def put(key, im, alpha=None):
        x0, y0, w, h = RECT[key]
        a = np.asarray(im.convert('RGBA').resize((w, h), Image.LANCZOS)).astype(np.float32)
        if alpha is not None: a[..., 3] = np.asarray(alpha.convert('L').resize((w, h), Image.LANCZOS))
        atlas[y0:y0 + h, x0:x0 + w] = a
    put('coat', img('Image_2'))
    put('hair', img('Image_0'), img('Image_1'))
    atlas[RECT['coat'][1]:RECT['coat'][1] + 1024, 0:1024, 3] = 255
    for n, col in (('cloth', (150, 36, 30)), ('leather', (88, 58, 36)), ('iron', (90, 90, 92))):
        x0, y0, w, h = RECT[n]
        f = PP.noise((h, w), 4, 3)[..., None]
        atlas[y0:y0 + h, x0:x0 + w, :3] = np.asarray(col, np.float32) * (0.8 + 0.35 * f)
        atlas[y0:y0 + h, x0:x0 + w, 3] = 255
    # Mesh LODs.
    obj = PP.to_blender_obj(whole, 'horse-whole', rig)
    lods = []
    for r in [0.5, 0.2, 0.06, 0.02]:
        o = PP.decimated(obj, r)
        lods.append(PP.arrays(o, rig, 1.0))
    # Motion: the walk and the stand, each bone turned to its direction for the phase.
    curves = angle_curves()
    scene = bpy.context.scene
    rest = {n: (rig.matrix_world @ arm.bones[n].matrix_local).to_quaternion() for n in bones}
    restdir = {n: (segs[n][1] - segs[n][0]).normalized() for n in bones}
    order = ['Body', 'Neck', 'Head', 'Tail'] + [f'{l}{k}' for l in LEGS for k in SEG]
    for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
    def direction(deg, side_x=0.0):
        a = math.radians(deg); return Vector((side_x, -math.sin(a), -math.cos(a))).normalized()
    def pose(t, walking):
        for pb in rig.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
        bpy.context.view_layer.update()
        # The back rises and falls twice a stride; the head nods with the fore feet.
        bob = 0.018 * math.cos(4 * math.pi * t) if walking else 0.004 * math.sin(2 * math.pi * t)
        nod = (4 * math.sin(4 * math.pi * t + 0.6) if walking else 2.5 * math.sin(2 * math.pi * t * 1.0))
        tail = 5 * math.sin(2 * math.pi * t)
        target = {'Neck': restdir['Neck'], 'Head': Quaternion((1, 0, 0), math.radians(nod)) @ restdir['Head'],
                  'Tail': Quaternion((0, 1, 0), math.radians(tail)) @ restdir['Tail']}
        for leg in LEGS:
            kind = leg[1]
            for k in range(4):
                deg = curves[kind][k]((t + PHASE[leg]) % 1) if walking else STAND[kind][k]
                target[f'{leg}{SEG[k]}'] = direction(deg, 0.02 * (1 if leg[0] == 'L' else -1) * (k == 0))
        for n in order:
            pb = rig.pose.bones[n]
            if n == 'Body':
                pb.location = (0, 0, 0)
                M = Matrix.LocRotScale(segs['Body'][0] + Vector((0, 0, bob)), rest['Body'], Vector((1, 1, 1)))
            else:
                head = (rig.matrix_world @ pb.matrix).translation
                q = restdir[n].rotation_difference(target[n]) @ rest[n]
                M = Matrix.LocRotScale(head, q, Vector((1, 1, 1)))
            pb.matrix = rig.matrix_world.inverted() @ M
            bpy.context.view_layer.update()
    def clip(name, frames, walking):
        act = bpy.data.actions.new(name)
        rig.animation_data_create(); rig.animation_data.action = act
        for f in range(frames + 1):
            pose(f / frames, walking)
            for n in bones:
                pb = rig.pose.bones[n]
                pb.keyframe_insert('rotation_quaternion', frame=f)
                if n == 'Body': pb.keyframe_insert('location', frame=f)
        act.use_fake_user = True
        return act
    period, speed = 1.25, 1.2
    clips = {'walk': (clip('walk', round(period * FPS), True), round(period * FPS), speed),
             'idle': (clip('idle', 120, False), 120, 0.0)}
    vat, frames, cinfo = PP.bake_vat(rig, clips, 1.0)
    OUT = PP.OUT
    with gzip.open(os.path.join(OUT, 'horse.vat.gz'), 'wb', 9) as fo: fo.write(vat.tobytes())
    bufs, meta = [], dict(lods=[])
    for V, I in lods:
        b, n, ni = PP.pack_lod(V, I)
        meta['lods'].append(dict(vertices=n, indices=ni, big=n >= 65536)); bufs += b
    head = json.dumps(meta).encode(); head += b' ' * ((4 - len(head) % 4) % 4)
    with gzip.open(os.path.join(OUT, 'horse.bin.gz'), 'wb', 9) as fo:
        fo.write(struct.pack('<I', len(head))); fo.write(head)
        for b in bufs: fo.write(b); fo.write(b'\0' * ((4 - len(b) % 4) % 4))
    Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'horse.webp'), quality=82, method=6)
    path = os.path.join(OUT, 'people.json')
    man = json.load(open(path)) if os.path.exists(path) else {'types': {}, 'bodies': {}}
    man['types']['horse'] = dict(atlas='horse', body='horse', height=WITHERS)
    man['bodies']['horse'] = dict(bones=len(bones), frames=frames, clips=cinfo)
    json.dump(man, open(path, 'w'), indent=1)
    print('[horse]', [m['indices'] // 3 for m in meta['lods']], 'tris;', frames, 'frames')
    if os.environ.get('HORSE_PREVIEW'):
        bpy.ops.wm.save_as_mainfile(filepath=os.environ['HORSE_PREVIEW'])


build()

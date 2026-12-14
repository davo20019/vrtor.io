"""The people of /teno: Mexica men, women and lords, Tlaxcalans and Cortés's men, as rigged MakeHuman bodies dressed
from the codices, walking and standing with CMU motion capture.

Bodies, skins, eyes, eyebrows and hair: MakeHuman 1.x system assets through MPFB 2 (CC0). Motion: CMU Graphics Lab
Motion Capture Database (35_01 walk, 77_02 standing, 79_95 rowing), in Bruce Hahne's BVH conversion. Clothes, arms and
armour are made here from the bodies themselves.

Dress (Florentine Codex books 8 and 10, Codex Mendoza, Lienzo de Tlaxcala; Anawalt, Indian Clothing Before Cortés):
  Mexica commoner: maxtlatl (loincloth) and a maguey-fibre tilmatli knotted at the shoulder, above the knee; barefoot;
    hair to the neck with a fringe.
  Mexica woman: huipil to the hips over a cueitl (wrap skirt) to the calf; long hair.
  Lord: a fine cotton tilmatli to the ankle; sandals. Moctezuma: the blue-green mantle and the turquoise diadem
    (xiuhuitzolli) of the tlatoani.
  Tlaxcalan: ichcahuipilli (quilted cotton armour), the red and white twisted headband, spear and round shield.
  Spaniard: open helmet, breastplate or quilted cotton, doublet, hose and boots, beard; sword and round shield, pike or
    crossbow.

Needs Blender 5 with MPFB 2 and MakeHuman's system assets installed in a separate Blender user folder, and the BVH
clips; then:
  BLENDER_USER_RESOURCES=~/vrtor-data/teno/blender-user blender -b -P assets-src/teno/prepare_people.py
Writes apps/teno/public/people/<type>.bin.gz, <body>.vat.gz, <atlas>.webp (one per body and painted dress) and people.json.
"""
import gzip, json, math, os, random, struct, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
# Pillow for Blender's own Python: pip install --target ~/vrtor-data/teno/pylib pillow
sys.path.insert(0, os.path.expanduser('~/vrtor-data/teno/pylib'))
import people_rig as P  # noqa: E402

REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(REPO, 'apps/teno/public/people')
BVH = os.path.expanduser('~/vrtor-data/teno/dl/cmu-mocap-bvh')
WORK = os.path.expanduser('~/vrtor-data/teno/people')
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)

AMER = {'asian': 0.85, 'caucasian': 0.05, 'african': 0.1}
IBER = {'asian': 0.0, 'caucasian': 0.95, 'african': 0.05}
# Bodies: heights from skeletons (Mexica men about 1.60 m, women 1.50 m; Spaniards about 1.65 m).
BODIES = {
    'mex-m': dict(gender=1, age=0.42, muscle=0.62, weight=0.42, height=0.3, proportions=0.6, race=AMER, proxy='male1591', hair='bob02', brows='eyebrow001', tall=1.60),
    'mex-f': dict(gender=0, age=0.4, muscle=0.5, weight=0.5, height=0.3, proportions=0.6, race=AMER, proxy='female1605', hair='braid01', brows='eyebrow002', tall=1.50),
    'sp': dict(gender=1, age=0.5, muscle=0.6, weight=0.5, height=0.45, proportions=0.6, race=IBER, proxy='male1591', hair='short02', brows='eyebrow001', tall=1.66),
}
SKIN = {'mex-m': 'young_asian_male', 'mex-f': 'young_asian_female', 'sp': 'middleage_caucasian_male'}
# Skin tones (sRGB) the textures are brought to: Indigenous Mexican skin; a campaign-browned Castilian.
TONE = {'mex-m': (128, 92, 70), 'mex-f': (136, 98, 76), 'sp': (186, 142, 118)}
HAIR = {'mex-m': (14, 11, 9), 'mex-f': (14, 11, 9), 'sp': (52, 36, 24)}

# Each type: its body, what it wears and carries, its clips.
TYPES = {
    'man': dict(body='mex-m', wear=['maxtlatl', 'tilma'], clips=['walk', 'idle']),
    # Cortés: the two hundred lords who came with Moctezuma were barefoot; he alone was shod.
    'lord': dict(body='mex-m', wear=['maxtlatl', 'tilma-long', 'jewels'], clips=['walk', 'idle']),
    'moctezuma': dict(body='mex-m', wear=['maxtlatl', 'tilma-long', 'sandals', 'diadem', 'jewels'], clips=['idle']),
    'tlax': dict(body='mex-m', wear=['maxtlatl', 'ichcahuipilli', 'headband', 'spear', 'shield'], clips=['walk', 'idle']),
    'paddler': dict(body='mex-m', wear=['maxtlatl', 'paddle'], clips=['paddle']),
    'woman': dict(body='mex-f', wear=['cueitl', 'huipil'], clips=['walk', 'idle']),
    'sword': dict(body='sp', wear=['hose', 'boots', 'doublet', 'cuirass', 'helmet', 'beard', 'sword', 'rodela'], clips=['walk', 'idle', 'ride']),
    'pike': dict(body='sp', wear=['hose', 'boots', 'doublet', 'escaupil', 'helmet', 'beard', 'pike'], clips=['walk', 'idle']),
    'bow': dict(body='sp', wear=['hose', 'boots', 'doublet', 'escaupil', 'helmet', 'beard', 'crossbow'], clips=['walk', 'idle']),
    'cortes': dict(body='sp', wear=['hose', 'boots', 'doublet', 'beard', 'sword'], clips=['idle']),
}
def ride(rot):
    """In the saddle (a la jineta, short stirrups): thighs forward, knees bent, feet level; forearms forward to the
    reins. Rotations are each bone's turn away from the T-pose, in Blender's frame (the body faces -y)."""
    from mathutils import Quaternion
    R = lambda axis, deg: Quaternion(axis, math.radians(deg))
    hips = rot['Hips']
    yaw = Quaternion((0, 0, 1), hips.to_euler('XYZ').z)
    for side, s in (('Left', 1), ('Right', -1)):
        out = R((0, 1, 0), -14 * s)
        rot[f'{side}UpLeg'] = yaw @ out @ R((1, 0, 0), -72)
        rot[f'{side}Leg'] = yaw @ out @ R((1, 0, 0), 12)
        rot[f'{side}Foot'] = yaw @ out
        rot[f'{side}ToeBase'] = yaw @ out
        fore = Vector((s, 0, 0)).rotation_difference(Vector((0.18 * s, -0.75, -0.62)).normalized())
        upper = Vector((s, 0, 0)).rotation_difference(Vector((0.12 * s, -0.1, -1)).normalized())
        rot[f'{side}Arm'] = yaw @ upper
        rot[f'{side}ForeArm'] = yaw @ fore
        rot[f'{side}Hand'] = yaw @ fore
    for n in ('LHipJoint', 'RHipJoint'): rot[n] = yaw


CLIPS = {
    'walk': dict(file='35_01', loop=(100, 170), after=40),
    'idle': dict(file='77_02', loop=(420, 600), after=100, fade=10, head_keep=0.6),
    'ride': dict(file='77_02', loop=(420, 600), after=100, fade=10, head_keep=0.6, pose=ride),
    'paddle': dict(file='79_95', loop=(100, 260), after=100, fade=6, head_keep=0.4),
}
FPS = 30
LODS = [1.0, 0.3, 0.12, 0.05, 0.022]

# --- Atlas: 2048 x 1024. Skin on the left half; hair, eyes, brows and cloth swatches on the right. ---
AW, AH = 2048, 1024
RECT = {'skin': (0, 0, 1024, 1024), 'hair': (1024, 0, 512, 512), 'eyes': (1536, 0, 256, 256), 'brows': (1792, 0, 256, 256)}
SWATCHES = ['cotton', 'maguey', 'quilted', 'twist', 'steel', 'leather', 'wool', 'wood', 'obsidian', 'shieldT', 'shieldS', 'turquoise', 'gold', 'velvet', 'feather', 'iron']
for i, s in enumerate(SWATCHES):
    RECT[s] = (1024 + (i % 8) * 128, 512 + (i // 8) * 128, 128, 128)
# Swatches that take the instance's colour (cloth that varies from one person to the next).
TINTED = {'cotton', 'maguey', 'wool', 'velvet', 'quilted'}


def clean_scene():
    bpy.ops.wm.read_homefile(use_empty=True)
    import addon_utils
    addon_utils.enable('io_anim_bvh')


# ---------- Geometry gathered as plain arrays ----------
class Part:
    """Triangles with per-corner uv and flags, per-vertex position and bone weights (dict name -> w)."""
    def __init__(self):
        self.pos, self.wts, self.tris, self.uv, self.flag = [], [], [], [], []

    def vert(self, p, w):
        self.pos.append(Vector(p)); self.wts.append(dict(w)); return len(self.pos) - 1

    def tri(self, a, b, c, uvs, flag):
        self.tris.append((a, b, c)); self.uv.append(uvs); self.flag.append(flag)


def eval_mesh(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    e = obj.evaluated_get(dg)
    m = e.to_mesh()
    return e, m


def mesh_part(obj, rect, flag=(0, 255), region=None):
    """A Part from a (rest-pose) mesh object, its uvs mapped into the atlas rect."""
    e, m = eval_mesh(obj)
    m.calc_loop_triangles()
    names = [g.name for g in obj.vertex_groups]
    part = Part()
    for v in m.vertices:
        part.vert(obj.matrix_world @ v.co, {names[g.group]: g.weight for g in v.groups if g.weight > 0.001})
    uvl = m.uv_layers.active.data
    x0, y0, w, h = rect
    for t in m.loop_triangles:
        uvs = []
        for li in t.loops:
            u, v = uvl[li].uv
            uvs.append(((x0 + (u % 1.0001) * w) / AW, (y0 + (1 - (v % 1.0001)) * h) / AH))
        part.tri(*t.vertices, uvs, flag)
    e.to_mesh_clear()
    return part


ARMS = ('LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LThumb', 'LeftFingerBase', 'LeftHandFinger1',
        'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'RThumb', 'RightFingerBase', 'RightHandFinger1')
LEGS = ('LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LHipJoint', 'RHipJoint')


def armness(w): return sum(w.get(b, 0) for b in ARMS)


LOWER_ARM = ('LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LThumb', 'RThumb', 'LeftFingerBase', 'RightFingerBase',
             'LeftHandFinger1', 'RightHandFinger1')


def huipil_top(H, sh, margin=0.0):
    """The huipil over the shoulders and the upper arms, as a skin-tight shell: which body points it covers."""
    def sel(c, w):
        return (0.48 * H + margin < c.z < sh + 0.09 - margin and w.get('Neck', 0) + w.get('Neck1', 0) + w.get('Head', 0) < 0.25 - margin * 3
                and sum(w.get(b, 0) for b in LOWER_ARM) < 0.15 - margin * 3)
    return sel


def tilma_top(H, sh, cy, margin=0.0):
    """The tilma where it lies on the body: over both shoulders and down the back to the waist."""
    def sel(c, w):
        return (0.5 * H + margin < c.z < sh + 0.09 - margin and (c.y > cy + 0.01 + margin or c.z > sh - 0.04 + margin)
                and w.get('Neck', 0) + w.get('Neck1', 0) + w.get('Head', 0) < 0.25 - margin * 3
                and sum(w.get(b, 0) for b in LOWER_ARM) < 0.1 - margin * 2
                and w.get('LeftArm', 0) + w.get('RightArm', 0) < 0.5 - margin * 5)
    return sel


class Body:
    """The body's rest-pose vertices and weights, for fitting clothes to it."""
    def __init__(self, part, H):
        self.p, self.H = part, H
        self.kd = KDTree(len(part.pos))
        for i, q in enumerate(part.pos): self.kd.insert(q, i)
        self.kd.balance()
        self.trunk = [i for i, w in enumerate(part.wts) if armness(w) < 0.25]
        self.kdt = KDTree(len(self.trunk))
        for j, i in enumerate(self.trunk): self.kdt.insert(part.pos[i], j)
        self.kdt.balance()

    def weights_at(self, q, k=6, trunk=True, rigid=0.0, rigid_bone='Hips'):
        """Bone weights for a point: inverse-distance mix of the nearest body vertices (not the arms', if trunk)."""
        kd, ids = (self.kdt, self.trunk) if trunk else (self.kd, None)
        acc = {}
        tot = 0
        for co, j, d in kd.find_n(q, k):
            i = ids[j] if ids else j
            f = 1 / (d + 0.01) ** 2
            tot += f
            for b, w in self.p.wts[i].items(): acc[b] = acc.get(b, 0) + w * f
        acc = {b: w / tot for b, w in acc.items()}
        if rigid > 0:
            acc = {b: w * (1 - rigid) for b, w in acc.items()}
            acc[rigid_bone] = acc.get(rigid_bone, 0) + rigid
        return acc

    def ring(self, z, dz, n, pred=None):
        """Outline of the body (trunk, not arms) at height z as n radii round the axis, by angle; and its centre."""
        pts = [self.p.pos[i] for i in self.trunk if abs(self.p.pos[i].z - z) < dz and (pred is None or pred(self.p.pos[i]))]
        if not pts: return None, None
        cx = sum(p.x for p in pts) / len(pts); cy = sum(p.y for p in pts) / len(pts)
        r = [0.0] * n
        for p in pts:
            a = math.atan2(p.y - cy, p.x - cx)
            k = int(((a + math.pi) / (2 * math.pi)) * n) % n
            r[k] = max(r[k], math.hypot(p.x - cx, p.y - cy))
        # Convex-ish: fill gaps and smooth.
        for _ in range(3):
            r = [max(r[k], 0.5 * (r[k - 1] + r[(k + 1) % n])) for k in range(n)]
        r = [(r[k - 1] + 2 * r[k] + r[(k + 1) % n]) / 4 for k in range(n)]
        return (cx, cy), r


def swatch_uv(rect, s, t):
    x0, y0, w, h = RECT[rect]
    s = min(max(s, 0.02), 0.98); t = min(max(t, 0.02), 0.98)
    return ((x0 + s * w) / AW, (y0 + t * h) / AH)


def tube(body, z_top, z_bot, rings, seg, off, swatch, a0=-math.pi, a1=math.pi, flare=0.0, rigid=0.3, rigid_bone='Hips',
         ring_from=None, closed=True, flag=None, tile=(2, 3), folds=0.0):
    """Cloth round the body from z_top down to z_bot: each ring the body's outline there (or at ring_from(z)), pushed out
    by off and flared towards the bottom; angles a0..a1 (0 = the body's left, pi/2 = its back)."""
    part = Part()
    grid = []
    zs = [z_top + (z_bot - z_top) * i / (rings - 1) for i in range(rings)]
    prev = None
    for i, z in enumerate(zs):
        zz = ring_from(z) if ring_from else z
        c, r = body.ring(zz, 0.025, 48)
        if c is None: c, r = prev
        prev = (c, r)
        t = i / (rings - 1)
        row = []
        for k in range(seg + 1):
            a = a0 + (a1 - a0) * k / seg
            kk = int(((a + math.pi) / (2 * math.pi)) * 48) % 48
            # Cloth hangs in folds that open out towards the hem, and the hem itself is not quite level.
            fold = folds * t * (0.5 + 0.5 * math.sin(a * 9 + 1.7 * math.sin(a * 3))) if folds else 0.0
            rad = r[kk] + off + flare * t * t + fold
            hem = folds * 0.6 * t * t * math.sin(a * 5 + 0.8) if folds else 0.0
            q = Vector((c[0] + math.cos(a) * rad, c[1] + math.sin(a) * rad, z + hem))
            w = body.weights_at(q, rigid=rigid * (0.4 + 0.6 * t), rigid_bone=rigid_bone)
            row.append(part.vert(q, w))
        grid.append(row)
    fl = flag or ((255 if swatch in TINTED else 0), 255)
    L = (a1 - a0) / (2 * math.pi)
    for i in range(rings - 1):
        for k in range(seg):
            a, b, c2, d = grid[i][k], grid[i][k + 1], grid[i + 1][k + 1], grid[i + 1][k]
            uv = lambda ii, kk: swatch_uv(swatch, ((kk / seg) * L * tile[0]) % 1, ((ii / (rings - 1)) * tile[1]) % 1)
            # Outward faces (counter-clockwise seen from outside).
            part.tri(a, d, c2, [uv(i, k), uv(i + 1, k), uv(i + 1, k + 1)], fl)
            part.tri(a, c2, b, [uv(i, k), uv(i + 1, k + 1), uv(i, k + 1)], fl)
    return part


def shell(body, sel, off, swatch, flag=None):
    """Body triangles chosen by sel(centroid, weights) copied out along their normals by off."""
    src = body.p
    nrm = [Vector() for _ in src.pos]
    for (a, b, c) in src.tris:
        n = (src.pos[b] - src.pos[a]).cross(src.pos[c] - src.pos[a])
        for i in (a, b, c): nrm[i] += n
    part = Part(); remap = {}
    fl = flag or ((255 if swatch in TINTED else 0), 255)
    x0, y0, w, h = RECT[swatch]
    for (a, b, c), uvs in zip(src.tris, src.uv):
        cen = (src.pos[a] + src.pos[b] + src.pos[c]) / 3
        if not sel(cen, src.wts[a]): continue
        ids = []
        for i in (a, b, c):
            if i not in remap:
                remap[i] = part.vert(src.pos[i] + nrm[i].normalized() * off, src.wts[i])
            ids.append(remap[i])
        # The skin's own uvs, squeezed into the swatch: the cloth's weave follows the body.
        uv2 = [((x0 + ((u * AW) % 64) / 64 * w * 0.96 + 2) / AW, (y0 + ((v * AH) % 64) / 64 * h * 0.96 + 2) / AH) for (u, v) in uvs]
        part.tri(*ids, uv2, fl)
    return part


def box_part(center, size, swatch, bone, rot=Matrix.Identity(3), flag=None):
    part = Part(); cx = Vector(center); sx, sy, sz = [s / 2 for s in size]
    fl = flag or ((255 if swatch in TINTED else 0), 255)
    corners = [Vector((x, y, z)) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    ids = [part.vert(cx + rot @ c, {bone: 1}) for c in corners]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    for f in faces:
        a, b, c, d = [ids[i] for i in f]
        part.tri(a, b, c, [swatch_uv(swatch, 0, 0), swatch_uv(swatch, 1, 0), swatch_uv(swatch, 1, 1)], fl)
        part.tri(a, c, d, [swatch_uv(swatch, 0, 0), swatch_uv(swatch, 1, 1), swatch_uv(swatch, 0, 1)], fl)
    return part


def cyl_part(p0, p1, r0, r1, seg, swatch, bone, cap=True, flag=None, weights=None):
    part = Part(); a, b = Vector(p0), Vector(p1); ax = (b - a).normalized()
    u = ax.orthogonal().normalized(); v = ax.cross(u)
    fl = flag or ((255 if swatch in TINTED else 0), 255)
    w = weights or {bone: 1}
    ra = [part.vert(a + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * r0, w) for k in range(seg)]
    rb = [part.vert(b + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * r1, w) for k in range(seg)]
    for k in range(seg):
        k2 = (k + 1) % seg
        s0, s1 = k / seg, (k + 1) / seg
        part.tri(ra[k], ra[k2], rb[k2], [swatch_uv(swatch, s0, 0), swatch_uv(swatch, s1, 0), swatch_uv(swatch, s1, 1)], fl)
        part.tri(ra[k], rb[k2], rb[k], [swatch_uv(swatch, s0, 0), swatch_uv(swatch, s1, 1), swatch_uv(swatch, s0, 1)], fl)
    if cap and r1 > 0:
        cb = part.vert(b, w)
        for k in range(seg): part.tri(rb[k], rb[(k + 1) % seg], cb, [swatch_uv(swatch, 0.5, 0.5)] * 3, fl)
    return part


def disc_part(center, normal, radius, seg, swatch, bone, thick=0.02, flag=None):
    part = Part(); c = Vector(center); n = Vector(normal).normalized()
    u = n.orthogonal().normalized(); v = n.cross(u)
    fl = flag or ((255 if swatch in TINTED else 0), 255)
    for side in (1, -1):
        cc = part.vert(c + n * thick * 0.5 * side, {bone: 1})
        ring = [part.vert(c + n * thick * 0.5 * side + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * radius, {bone: 1}) for k in range(seg)]
        for k in range(seg):
            k2 = (k + 1) % seg
            uv = [swatch_uv(swatch, 0.5, 0.5), swatch_uv(swatch, 0.5 + 0.5 * math.cos(2 * math.pi * k / seg), 0.5 + 0.5 * math.sin(2 * math.pi * k / seg)),
                  swatch_uv(swatch, 0.5 + 0.5 * math.cos(2 * math.pi * k2 / seg), 0.5 + 0.5 * math.sin(2 * math.pi * k2 / seg))]
            if side > 0: part.tri(cc, ring[k], ring[k2], uv, fl)
            else: part.tri(cc, ring[k2], ring[k], [uv[0], uv[2], uv[1]], fl)
    return part


def bone_head(rig, name): return rig.matrix_world @ rig.data.bones[name].head_local
def bone_tail(rig, name): return rig.matrix_world @ rig.data.bones[name].tail_local


# ---------- What they wear ----------
def dress(kind, body, rig, H, wear=()):
    """Parts for one item of dress or kit, fitted to this body."""
    z = lambda f: f * H
    hips = bone_head(rig, 'Hips')
    head_top = max(p.z for p in body.p.pos)
    hd = [p for p, w in zip(body.p.pos, body.p.wts) if w.get('Head', 0) > 0.5]
    hc = Vector((sum(p.x for p in hd) / len(hd), sum(p.y for p in hd) / len(hd), sum(p.z for p in hd) / len(hd)))
    hr = max(math.hypot(p.x - hc.x, p.y - hc.y) for p in hd if p.z > hc.z)
    rh = bone_head(rig, 'RightHand'); lh = bone_head(rig, 'LeftHand'); lf = bone_head(rig, 'LeftForeArm')
    sh = bone_head(rig, 'RightArm').z
    if kind == 'maxtlatl':
        # The loincloth: a band round the hips and between the legs, its ends hanging before and behind.
        p = shell(body, lambda c, w: z(0.43) < c.z < z(0.54) and armness(w) < 0.3 and abs(c.x) < 0.17, 0.008, 'cotton', flag=(0, 255))
        # Under a cloak the end behind is hidden by it (and would stand out through it), so it is left off.
        for side in ((-1,) if 'tilma' in wear or 'tilma-long' in wear else (-1, 1)):
            y = side * 0.13 if side > 0 else -0.115
            q = Part()
            top, bot = z(0.535), z(0.36 if side < 0 else 0.38)
            pts = [(-0.085, top), (0.085, top), (0.075, bot), (-0.075, bot)]
            ids = [q.vert((x, (y if True else 0) - 0.0 + (0.012 if side > 0 else -0.012) * (1 - (zz - bot) / (top - bot)), zz), body.weights_at(Vector((x, y, zz)), rigid=0.7)) for x, zz in pts]
            uvq = [swatch_uv('cotton', 0, 0), swatch_uv('cotton', 1, 0), swatch_uv('cotton', 1, 1), swatch_uv('cotton', 0, 1)]
            # One-sided (the page draws both sides); a second, reversed copy would cancel the smoothed normals.
            q.tri(ids[0], ids[1], ids[2], uvq[:3], (0, 255)); q.tri(ids[0], ids[2], ids[3], [uvq[0], uvq[2], uvq[3]], (0, 255))
            p = merge(p, q)
        return p
    if kind in ('tilma', 'tilma-long'):
        # A cloak knotted at the shoulder: it lies over both shoulders and the back, and hangs from the shoulder blades.
        bot = z(0.33) if kind == 'tilma' else z(0.07)
        cy = body.ring(z(0.7), 0.025, 48)[0][1]
        sw = 'maguey' if kind == 'tilma' else 'cotton'
        top = shell(body, tilma_top(H, sh, cy), 0.018, sw)
        hang = tube(body, z(0.6), bot, 12 if kind == 'tilma' else 16, 36, 0.03, sw,
                    a0=-0.12 * math.pi, a1=1.12 * math.pi, flare=0.06 if kind == 'tilma' else 0.12, rigid=0.6, rigid_bone='Spine1',
                    ring_from=lambda zz: max(zz, z(0.66)), folds=0.035)
        return merge(top, hang)
    if kind == 'huipil':
        # Woven in one piece, doubled over the shoulders: it covers them and the upper arms, and hangs to the hips.
        top = shell(body, huipil_top(H, sh), 0.016, 'cotton')
        hem = tube(body, z(0.54), z(0.41), 6, 36, 0.03, 'cotton', flare=0.05, rigid=0.5, rigid_bone='Hips', folds=0.03)
        return merge(top, hem)
    if kind == 'cueitl':
        return tube(body, z(0.57), z(0.12), 12, 36, 0.012, 'cotton', flare=0.07, rigid=0.55, ring_from=lambda zz: max(zz, z(0.46)), flag=(255, 255), folds=0.03)
    if kind == 'ichcahuipilli':
        return tube(body, sh + 0.005, z(0.45), 10, 26, 0.03, 'quilted', flare=0.03, rigid=0.35, rigid_bone='Spine', flag=(0, 255))
    if kind == 'escaupil':
        return tube(body, sh + 0.005, z(0.46), 10, 26, 0.03, 'quilted', flare=0.03, rigid=0.35, rigid_bone='Spine', flag=(0, 255))
    if kind == 'cuirass':
        return shell(body, lambda c, w: z(0.54) < c.z < sh - 0.02 and armness(w) < 0.2, 0.028, 'steel')
    if kind == 'doublet':
        # Painted on the skin (see paint_body); nothing to add.
        return None
    if kind in ('hose', 'boots', 'beard', 'sandals'):
        return None
    if kind == 'helmet':
        # An open helmet (capacete): a round skull with a narrow brim.
        q = Part()
        c = Vector((hc.x, hc.y, head_top - hr * 0.95))
        rings, seg = 7, 18
        grid = []
        for i in range(rings + 1):
            t = i / rings; el = (math.pi / 2) * (1 - t)
            row = []
            for k in range(seg):
                a = 2 * math.pi * k / seg
                r = (hr + 0.018) * math.cos(el) if i < rings else 0
                row.append(q.vert(c + Vector((math.cos(a) * r * 1.0, math.sin(a) * r * 1.08, math.sin(el) * (hr + 0.03) + (0.012 if i < rings else 0))), {'Head': 1}))
            grid.append(row)
        for i in range(rings):
            for k in range(seg):
                k2 = (k + 1) % seg
                a, b, cc, d = grid[i][k], grid[i][k2], grid[i + 1][k2], grid[i + 1][k]
                q.tri(a, b, cc, [swatch_uv('steel', k / seg, i / rings), swatch_uv('steel', k2 / seg, i / rings), swatch_uv('steel', k2 / seg, (i + 1) / rings)], (0, 255))
                q.tri(a, cc, d, [swatch_uv('steel', k / seg, i / rings), swatch_uv('steel', k2 / seg, (i + 1) / rings), swatch_uv('steel', k / seg, (i + 1) / rings)], (0, 255))
        brim = Part()
        inner = [brim.vert(c + Vector((math.cos(2 * math.pi * k / seg) * (hr + 0.018), math.sin(2 * math.pi * k / seg) * (hr + 0.018) * 1.08, 0)), {'Head': 1}) for k in range(seg)]
        outer = [brim.vert(c + Vector((math.cos(2 * math.pi * k / seg) * (hr + 0.07), math.sin(2 * math.pi * k / seg) * (hr + 0.07) * 1.08, -0.02)), {'Head': 1}) for k in range(seg)]
        for k in range(seg):
            k2 = (k + 1) % seg
            uv = [swatch_uv('steel', 0.2, 0.2), swatch_uv('steel', 0.8, 0.2), swatch_uv('steel', 0.8, 0.8)]
            brim.tri(inner[k], outer[k], outer[k2], uv, (0, 255)); brim.tri(inner[k], outer[k2], inner[k2], uv, (0, 255))
        return merge(q, brim)
    if kind in ('headband', 'diadem'):
        zb = head_top - hr * (0.55 if kind == 'headband' else 0.5)
        sw = 'twist' if kind == 'headband' else 'turquoise'
        q = tube(body, zb + (0.025 if kind == 'headband' else 0.04), zb - 0.015, 2, 20, 0.012, sw, rigid=1.0, rigid_bone='Head', ring_from=lambda zz: zb, tile=(4, 1), flag=(0, 255))
        if kind == 'diadem':
            # The xiuhuitzolli rises to a point over the forehead.
            front = Vector((hc.x, hc.y - hr - 0.02, zb))
            pk = Part()
            ids = [pk.vert(front + Vector((-0.05, 0, 0.03)), {'Head': 1}), pk.vert(front + Vector((0.05, 0, 0.03)), {'Head': 1}), pk.vert(front + Vector((0, 0.01, 0.13)), {'Head': 1})]
            uv = [swatch_uv('turquoise', 0, 0), swatch_uv('turquoise', 1, 0), swatch_uv('turquoise', 0.5, 1)]
            pk.tri(*ids, uv, (0, 255))
            q = merge(q, pk)
        return q
    if kind == 'jewels':
        # A lord's ear spools of gold and his lip plug (Codex Mendoza; Sahagún, Book 8).
        hv = [(q, w) for q, w in zip(body.p.pos, body.p.wts) if w.get('Head', 0) > 0.5]
        lobe = [q for q, w in hv if hc.z - 0.06 < q.z < hc.z - 0.02]
        right = max(lobe, key=lambda q: q.x); left = min(lobe, key=lambda q: q.x)
        mouth = [q for q, w in hv if abs(q.x - hc.x) < 0.012 and hc.z - 0.105 < q.z < hc.z - 0.07]
        lip = min(mouth, key=lambda q: q.y) if mouth else Vector((hc.x, hc.y - hr, hc.z - 0.085))
        return merge(disc_part(right + Vector((0.004, 0.004, -0.004)), (1, 0, 0), 0.016, 10, 'gold', 'Head', thick=0.008),
                     disc_part(left + Vector((-0.004, 0.004, -0.004)), (-1, 0, 0), 0.016, 10, 'gold', 'Head', thick=0.008),
                     disc_part(lip + Vector((0, -0.004, -0.004)), (0, -1, 0), 0.007, 8, 'gold', 'Head', thick=0.008))
    if kind == 'spear':
        # Held upright in the right hand: a 2.2 m shaft with an obsidian-edged head.
        base = rh + Vector((0, 0, -0.75)); tip = base + Vector((0, 0, 2.2))
        return merge(cyl_part(base, tip, 0.016, 0.014, 6, 'wood', 'RightHand', cap=False),
                     cyl_part(tip, tip + Vector((0, 0, 0.32)), 0.03, 0.0, 4, 'obsidian', 'RightHand'))
    if kind == 'pike':
        base = rh + Vector((0, 0, -0.6)); tip = base + Vector((0, 0, 4.6))
        return merge(cyl_part(base, tip, 0.018, 0.015, 6, 'wood', 'RightHand', cap=False),
                     cyl_part(tip, tip + Vector((0, 0, 0.3)), 0.025, 0.0, 4, 'iron', 'RightHand'))
    if kind == 'paddle':
        base = rh + Vector((0, -0.05, -0.9)); top = rh + Vector((0, 0, 0.55))
        blade = box_part(base + Vector((0, 0, 0.18)), (0.02, 0.13, 0.42), 'wood', 'RightHand')
        return merge(cyl_part(base, top, 0.016, 0.016, 6, 'wood', 'RightHand', cap=True), blade)
    if kind == 'shield':
        # The chimalli on the left forearm, facing out.
        c = (lf + lh) / 2 + Vector((0.09, 0, 0))
        return disc_part(c, (1, 0, 0), 0.3, 20, 'shieldT', 'LeftForeArm', 0.02)
    if kind == 'rodela':
        # The round shield slung on the back.
        c = Vector((0, 0.17, z(0.66)))
        return disc_part(c, (0, 1, 0.15), 0.27, 20, 'shieldS', 'Spine1', 0.02)
    if kind == 'sword':
        # In its scabbard on the left hip, hanging back at a slant.
        a = Vector((0.2, -0.02, z(0.55))); b = a + Vector((0.03, 0.48, -0.72))
        hilt = cyl_part(a, a + (a - b).normalized() * 0.2, 0.012, 0.012, 5, 'iron', 'Hips')
        return merge(cyl_part(a, b, 0.02, 0.015, 6, 'leather', 'Hips', weights={'Hips': 0.6, 'LeftUpLeg': 0.4}), hilt)
    if kind == 'crossbow':
        c = Vector((0, 0.2, z(0.68)))
        stock = cyl_part(c + Vector((-0.2, 0, -0.25)), c + Vector((0.2, 0, 0.3)), 0.025, 0.02, 6, 'wood', 'Spine1')
        bow = cyl_part(c + Vector((-0.05, 0.03, 0.42)), c + Vector((0.42, 0.03, 0.1)), 0.012, 0.012, 5, 'iron', 'Spine1')
        return merge(stock, bow)
    raise ValueError(kind)


def merge(*parts):
    out = Part()
    for p in parts:
        if p is None: continue
        base = len(out.pos)
        out.pos += p.pos; out.wts += p.wts
        out.tris += [(a + base, b + base, c + base) for a, b, c in p.tris]
        out.uv += p.uv; out.flag += p.flag
    return out


# ---------- Textures ----------
def load_rgb(path, size):
    from PIL import Image
    return Image.open(path).convert('RGBA').resize(size, Image.LANCZOS)


def toned(img, target):
    """Bring a skin texture's mean colour to target (sRGB), keeping its detail."""
    a = np.asarray(img).astype(np.float32)
    rgb = a[..., :3]
    mask = rgb.sum(-1) > 30
    mean = rgb[mask].mean(0)
    lin = lambda c: (np.asarray(c, np.float32) / 255) ** 2.2
    k = lin(target) / lin(mean)
    out = ((rgb / 255) ** 2.2 * k) ** (1 / 2.2) * 255
    a[..., :3] = np.clip(out, 0, 255)
    return a


def noise(shape, scale, seed):
    rng = np.random.default_rng(seed)
    h, w = shape
    small = rng.random((max(2, h // scale), max(2, w // scale))).astype(np.float32)
    from PIL import Image
    return np.asarray(Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255


def swatch_img(name, seed):
    """A 128 px tile of cloth, metal or wood, near-white where the instance's colour is laid over it."""
    n = 128
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    f = noise((n, n), 8, seed) * 0.5 + noise((n, n), 2, seed + 1) * 0.5
    weave = (np.sin(x * math.pi / 1.5) * np.sin(y * math.pi / 1.5)) * 0.5 + 0.5
    def rgb(c, v): return np.stack([np.clip(c[i] * v, 0, 255) for i in range(3)], -1)
    # Plain weave you can see: cotton fine and even, with a thread or two thicker here and there and a woven border
    # stripe; maguey (ayate) coarse and open, its fibres uneven.
    warp = 0.5 + 0.5 * np.sin(x * math.pi / 2.0); weft = 0.5 + 0.5 * np.sin(y * math.pi / 2.0)
    slub = noise((n, n), 24, seed + 5)
    if name == 'cotton':
        img = rgb((238, 234, 224), 0.84 + 0.07 * warp * weft + 0.05 * (warp + weft) * 0.5 + 0.05 * slub + 0.05 * f)
        img = np.where(((y % 64) < 5)[..., None], img * 0.88, img)
    elif name == 'maguey':
        open_ = (0.5 + 0.5 * np.sin(x * math.pi / 3.0)) * (0.5 + 0.5 * np.sin(y * math.pi / 3.0))
        img = rgb((232, 224, 204), 0.66 + 0.2 * open_ + 0.12 * noise((n, n), 1, seed + 3) + 0.1 * slub)
    elif name == 'quilted':
        q = np.minimum(np.abs(((x + y) % 21) - 10.5), np.abs(((x - y) % 21) - 10.5)) / 10.5
        img = rgb((238, 234, 224), 0.72 + 0.26 * np.clip(q * 2, 0, 1) + 0.05 * f)
    elif name == 'twist':
        band = ((x + y * 0.6) % 24) < 12
        img = np.where(band[..., None], rgb((178, 34, 30), 0.9 + 0.1 * f), rgb((232, 226, 214), 0.9 + 0.1 * f))
    elif name == 'steel': img = rgb((150, 152, 156), 0.75 + 0.35 * noise((n, n), 16, seed) + 0.05 * f)
    elif name == 'iron': img = rgb((90, 90, 92), 0.8 + 0.3 * f)
    elif name == 'leather': img = rgb((92, 60, 38), 0.8 + 0.3 * f)
    elif name == 'wool': img = rgb((236, 236, 236), 0.86 + 0.12 * f + 0.04 * weave)
    elif name == 'velvet': img = rgb((236, 236, 236), 0.75 + 0.25 * noise((n, n), 4, seed))
    elif name == 'wood': img = rgb((128, 96, 62), 0.8 + 0.25 * np.sin(x * 0.3 + 4 * f) * 0.5 + 0.1 * f)
    elif name == 'obsidian': img = rgb((28, 28, 32), 0.8 + 0.4 * f)
    elif name == 'turquoise': img = rgb((40, 150, 140), 0.75 + 0.35 * noise((n, n), 6, seed))
    elif name == 'gold': img = rgb((200, 160, 70), 0.8 + 0.3 * f)
    elif name == 'feather': img = rgb((40, 120, 70), 0.75 + 0.4 * noise((n, n), 3, seed))
    elif name in ('shieldT', 'shieldS'):
        r = np.hypot(x - n / 2, y - n / 2) / (n / 2)
        if name == 'shieldT':
            # Tlaxcalan shield: white field, red rim and a red band across (Lienzo de Tlaxcala).
            red = (r > 0.82) | ((np.abs(y - n / 2) < 12) & (r < 0.82))
            img = np.where(red[..., None], rgb((170, 32, 28), 0.9 + 0.1 * f), rgb((236, 230, 218), 0.88 + 0.1 * f))
        else:
            # A leather rodela, its rim and boss.
            img = rgb((110, 74, 44), 0.75 + 0.25 * f)
            img = np.where(((r > 0.9) | (r < 0.18))[..., None], rgb((120, 120, 124), 0.85 + 0.2 * f), img)
    else: raise ValueError(name)
    return np.concatenate([img, np.full((n, n, 1), 255, np.float32)], -1)


def paint_tris(atlas, tris, fill):
    """Fills the atlas under each skin triangle (uvs in 0..1 atlas space) with fill(rgba array region)."""
    from PIL import Image, ImageDraw
    mask = Image.new('L', (AW, AH), 0)
    d = ImageDraw.Draw(mask)
    for uvs in tris: d.polygon([(u * AW, v * AH) for u, v in uvs], fill=255)
    from PIL import ImageFilter
    m = np.asarray(mask.filter(ImageFilter.MaxFilter(5))).astype(np.float32)[..., None] / 255
    atlas[:] = atlas * (1 - m) + fill * m


def build_atlas(group, body_part, body_obj_parts, rig, H):
    from PIL import Image
    D = P.DATA
    atlas = np.zeros((AH, AW, 4), np.float32)
    skin_dir = os.path.join(D, 'skins', SKIN[group])
    tex = [f for f in os.listdir(skin_dir) if f.endswith('.png') and 'diffuse' in f][0]
    x0, y0, w, h = RECT['skin']
    atlas[y0:y0 + h, x0:x0 + w] = toned(load_rgb(os.path.join(skin_dir, tex), (w, h)), TONE[group])
    atlas[y0:y0 + h, x0:x0 + w, 3] = 255
    def put(key, path, tint=None):
        x0, y0, w, h = RECT[key]
        a = np.asarray(load_rgb(path, (w, h))).astype(np.float32)
        if tint is not None:
            l = (a[..., :3].mean(-1, keepdims=True) / 255) ** 1.2
            a[..., :3] = np.clip(np.asarray(tint, np.float32) * (0.55 + 0.9 * l), 0, 255)
        atlas[y0:y0 + h, x0:x0 + w] = a
    spec = BODIES[group]
    hair_dir = os.path.join(D, 'hair', spec['hair'])
    put('hair', os.path.join(hair_dir, [f for f in os.listdir(hair_dir) if f.endswith('diffuse.png')][0]), HAIR[group])
    put('eyes', os.path.join(D, 'eyes/materials/brown_eye.png'))
    put('brows', os.path.join(D, f"eyebrows/{spec['brows']}/{spec['brows']}.png"), HAIR[group])
    for i, s in enumerate(SWATCHES):
        x0, y0, w, h = RECT[s]
        atlas[y0:y0 + h, x0:x0 + w] = swatch_img(s, i * 7 + 3)
    # The scalp under the hair, dark; and for the Spaniards a short beard.
    bp = body_part
    sel = lambda f: [bp.uv[t] for t, (a, b, c) in enumerate(bp.tris) if f((bp.pos[a] + bp.pos[b] + bp.pos[c]) / 3, bp.wts[a])]
    hd = [p for p, w in zip(bp.pos, bp.wts) if w.get('Head', 0) > 0.5]
    top = max(p.z for p in hd); front = min(p.y for p in hd)
    hcol = np.array(HAIR[group] + (255,), np.float32)
    nz = noise((AH, AW), 3, 5)[..., None]
    hair_fill = np.concatenate([np.clip(hcol[:3] * (0.7 + 0.6 * nz), 0, 255), np.full((AH, AW, 1), 255, np.float32)], -1)
    paint_tris(atlas, sel(lambda c, w: w.get('Head', 0) > 0.5 and c.z > top - 0.09 and c.y > front + 0.035), hair_fill)
    return atlas


def paint_body(atlas, bp, wear, H, rig):
    """Doublet, hose, boots and beard painted on the skin where the cloth is tight to it."""
    z = lambda f: f * H
    sel = lambda f: [bp.uv[t] for t, (a, b, c) in enumerate(bp.tris) if f((bp.pos[a] + bp.pos[b] + bp.pos[c]) / 3, bp.wts[a])]
    sh = bone_head(rig, 'RightArm').z
    tints = []
    def cloth(sw):
        x0, y0, w, h = RECT[sw]
        tile = atlas[y0:y0 + h, x0:x0 + w]
        reps = (AH // h + 1, AW // w + 1, 1)
        return np.tile(tile, reps)[:AH, :AW]
    if 'hose' in wear:
        f = lambda c, w: sum(w.get(b, 0) for b in LEGS) > 0.5 and c.z > z(0.1)
        paint_tris(atlas, sel(f), cloth('wool') * np.array([0.36, 0.3, 0.25, 1], np.float32))
    if 'boots' in wear:
        f = lambda c, w: c.z < z(0.3)
        paint_tris(atlas, sel(f), cloth('leather'))
    if 'sandals' in wear:
        f = lambda c, w: c.z < z(0.012)
        paint_tris(atlas, sel(f), cloth('leather'))
    if 'doublet' in wear:
        neck = lambda w: w.get('Head', 0) + w.get('Neck1', 0) + w.get('Neck', 0)
        f = lambda c, w: c.z > z(0.5) and c.z < sh + 0.08 and neck(w) < 0.4 and w.get('LeftHand', 0) + w.get('RightHand', 0) + w.get('LThumb', 0) + w.get('RThumb', 0) + w.get('LeftFingerBase', 0) + w.get('RightFingerBase', 0) + w.get('LeftHandFinger1', 0) + w.get('RightHandFinger1', 0) < 0.3
        paint_tris(atlas, sel(f), cloth('wool')); tints.append(f)
    if 'beard' in wear:
        hd = [p for p, w in zip(bp.pos, bp.wts) if w.get('Head', 0) > 0.5]
        front = min(p.y for p in hd); chin = min(p.z for p in hd)
        mouth = chin + 0.045
        f = lambda c, w: w.get('Head', 0) + w.get('Neck1', 0) > 0.5 and c.y < front + 0.06 and c.z < mouth + 0.012 and c.z > chin - 0.02
        col = np.array(HAIR['sp'], np.float32)
        nz = noise((AH, AW), 2, 9)[..., None]
        paint_tris(atlas, sel(f), np.concatenate([np.clip(col * (0.6 + 0.8 * nz), 0, 255), np.full((AH, AW, 1), 255, np.float32)], -1))
    return tints


# ---------- Writing ----------
def to_blender_obj(part, name, rig):
    """The Part as a Blender mesh object (uvs, flags and weights as attributes), for decimating."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in part.pos], [], [tuple(t) for t in part.tris])
    uvl = me.uv_layers.new(name='UVMap')
    col = me.color_attributes.new('flag', 'BYTE_COLOR', 'CORNER')
    for t, poly in enumerate(me.polygons):
        for k, li in enumerate(poly.loop_indices):
            uvl.data[li].uv = part.uv[t][k]
            col.data[li].color = (part.flag[t][0] / 255, part.flag[t][1] / 255, 0, 1)
    me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    groups = {}
    for b in rig.data.bones: groups[b.name] = ob.vertex_groups.new(name=b.name)
    for i, w in enumerate(part.wts):
        for b, x in w.items():
            if b in groups and x > 0.002: groups[b].add([i], x, 'REPLACE')
    return ob


def decimated(ob, ratio, keep=None):
    if ratio >= 1: return ob
    c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c)
    mod = c.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = c
    bpy.ops.object.select_all(action='DESELECT'); c.select_set(True)
    bpy.ops.object.modifier_apply(modifier='dec')
    return c


# Blender (x, y, z), facing -y, to Babylon (left-handed, y up), facing +z: (-x, z, -y).
C = Matrix(((-1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))


def arrays(ob, rig, scale):
    """Vertex and index arrays (Babylon space, split per corner) of a triangulated object."""
    me = ob.data
    me.calc_loop_triangles()
    bones = [b.name for b in rig.data.bones]
    gi = {g.index: bones.index(g.name) for g in ob.vertex_groups if g.name in bones}
    uvl = me.uv_layers['UVMap'].data
    col = me.color_attributes['flag'].data
    me.calc_normals_split() if hasattr(me, 'calc_normals_split') else None
    nrm = me.corner_normals if hasattr(me, 'corner_normals') else None
    key = {}
    V = []; I = []
    for t in me.loop_triangles:
        tri = []
        for li, vi in zip(t.loops, t.vertices):
            v = me.vertices[vi]
            u = tuple(round(x, 5) for x in uvl[li].uv)
            c = tuple(round(x * 255) for x in col[li].color[:2])
            n = (nrm[li].vector if nrm is not None else v.normal)
            k = (vi, u, c, tuple(round(x, 2) for x in n))
            if k not in key:
                ws = sorted(((g.weight, gi[g.group]) for g in v.groups if g.group in gi and g.weight > 0.003), reverse=True)[:4]
                tot = sum(w for w, _ in ws) or 1
                ws = [(w / tot, j) for w, j in ws] + [(0, 0)] * (4 - len(ws))
                p = C @ (v.co * scale).to_4d()
                nn = (C.to_3x3() @ n).normalized()
                key[k] = len(V)
                V.append((p.x, p.y, p.z, nn.x, nn.y, nn.z, u[0], u[1], c[0], c[1], [j for _, j in ws], [w for w, _ in ws]))
            tri.append(key[k])
        # The mirror flips the winding; put it back.
        I += [tri[0], tri[2], tri[1]]
    return V, I


def pack_lod(V, I):
    n = len(V)
    pos = np.array([v[:3] for v in V], np.float32)
    q = np.clip(np.round(pos * 4000), -32767, 32767).astype(np.int16)
    nr = np.clip(np.round(np.array([v[3:6] for v in V]) * 127), -127, 127).astype(np.int8)
    nr = np.concatenate([nr, np.zeros((n, 1), np.int8)], 1)
    uv = np.clip(np.round(np.array([v[6:8] for v in V]) * 65535), 0, 65535).astype(np.uint16)
    fl = np.array([[v[8], v[9], 0, 0] for v in V], np.uint8)
    jo = np.array([v[10] for v in V], np.uint8)
    wq = np.array([v[11] for v in V], np.float32)
    wb = np.round(wq * 255).astype(np.int32)
    wb[:, 0] += 255 - wb.sum(1)
    wb = np.clip(wb, 0, 255).astype(np.uint8)
    idx = np.array(I, np.uint16 if n < 65536 else np.uint32)
    return [q.tobytes(), nr.tobytes(), uv.tobytes(), fl.tobytes(), jo.tobytes(), wb.tobytes(), idx.tobytes()], n, len(I)


def bake_vat(rig, clips, scale):
    """Skinning matrices per frame per bone (3 rows of 4, Babylon space), for every clip back to back."""
    bones = [b.name for b in rig.data.bones]
    S = Matrix.Scale(scale, 4)
    rows = []
    info = {}
    frame0 = 0
    scene = bpy.context.scene
    for name, (act, n, speed) in clips.items():
        rig.animation_data.action = act
        info[name] = dict(start=frame0, frames=n, fps=FPS, speed=round(speed * scale, 4))
        for f in range(n):
            scene.frame_set(f)
            for b in bones:
                pb = rig.pose.bones[b]
                M = rig.matrix_world @ pb.matrix @ rig.data.bones[b].matrix_local.inverted() @ rig.matrix_world.inverted()
                Mb = C @ S @ M @ S.inverted() @ C.inverted()
                for r in range(3): rows.append([Mb[r][0], Mb[r][1], Mb[r][2], Mb[r][3]])
        frame0 += n
    return np.array(rows, np.float16), frame0, info


def build_type(name, spec, vats):
    clean_scene()
    group = spec['body']
    bspec = BODIES[group]
    base, rig, parts = P.human(bspec)
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    body = mesh_part(parts['body'], RECT['skin'])
    H = max(p.z for p in body.pos)
    scale = bspec['tall'] / H
    B = Body(body, H)
    eyes = mesh_part(parts['eyes'], RECT['eyes'])
    brows = mesh_part(parts['brows'], RECT['brows'], flag=(0, 254))
    hair = mesh_part(parts['hair'], RECT['hair'], flag=(0, 254))
    wear = spec['wear']
    worn = [dress(k, B, rig, H, wear) for k in wear]
    # The atlas for this body (shared by all its types; each type paints its own tight clothes into its own copy).
    atlas = build_atlas(group, body, parts, rig, H)
    tints = paint_body(atlas, body, wear, H, rig)
    # Body triangles under painted cloth take the instance's colour.
    for t, (a, b, c) in enumerate(body.tris):
        cen = (body.pos[a] + body.pos[b] + body.pos[c]) / 3
        if any(f(cen, body.wts[a]) for f in tints): body.flag[t] = (255, 255)
        else: body.flag[t] = (0, 128)  # skin: alpha 128 marks it, so the instance's skin tone can vary it
    # Skin wholly under a closed garment goes, so it never shows through the cloth when the body moves.
    sh = bone_head(rig, 'RightArm').z
    under = {'ichcahuipilli': (0.48 * H, sh - 0.05), 'escaupil': (0.49 * H, sh - 0.05),
             'cueitl': (0.16 * H, 0.55 * H)}
    spans = [under[k] for k in wear if k in under]
    covered = huipil_top(H, sh, margin=0.02) if 'huipil' in wear else None
    if 'tilma' in wear or 'tilma-long' in wear:
        cy = B.ring(0.7 * H, 0.025, 48)[0][1]
        covered = tilma_top(H, sh, cy, margin=0.02)
    if spans or covered:
        keep = []
        for t, (a, b, c) in enumerate(body.tris):
            hide = all(any(lo < body.pos[i].z < hi for lo, hi in spans) and armness(body.wts[i]) < 0.1 for i in (a, b, c))
            if covered and all(covered(body.pos[i], body.wts[i]) for i in (a, b, c)): hide = True
            keep.append(not hide)
        body.tris = [t for t, k in zip(body.tris, keep) if k]
        body.uv = [u for u, k in zip(body.uv, keep) if k]
        body.flag = [f for f, k in zip(body.flag, keep) if k]
    whole = merge(body, eyes, *[w for w in worn if w is not None])
    obj = to_blender_obj(whole, f'{name}-whole', rig)
    hob = to_blender_obj(merge(hair, brows), f'{name}-hair', rig)
    lods = []
    for k, r in enumerate(LODS):
        o = decimated(obj, r)
        V, I = arrays(o, rig, scale)
        if k < 3:
            hv, hi = arrays(decimated(hob, (0.6, 0.6, 0.1)[k]), rig, scale)  # (the braid falls apart below 0.6)
            I += [i + len(V) for i in hi]; V += hv
        lods.append((V, I))
    # Motion, once per body: every clip its types use, back to back in one texture of skinning matrices.
    if group not in vats:
        rig.data.pose_position = 'POSE'
        clips = {}
        for c in [c for t in TYPES.values() if t['body'] == group for c in t['clips']]:
            if c in clips: continue
            cs = CLIPS[c]
            f = os.path.join(BVH, cs['file'] + '.bvh')
            loop = P.find_loop(f, *cs['loop'], after=cs['after'])
            clips[c] = P.retarget(rig, f, c, loop[0], loop[1], fps_out=FPS, fade=cs.get('fade', 0), head_keep=cs.get('head_keep', 0.25), pose_fn=cs.get('pose'))
        vat, frames, cinfo = bake_vat(rig, clips, scale)
        with gzip.open(os.path.join(OUT, f'{group}.vat.gz'), 'wb', 9) as fo: fo.write(vat.tobytes())
        vats[group] = dict(bones=len(rig.data.bones), frames=frames, clips=cinfo)
    # Write.
    bufs, meta = [], dict(lods=[])
    for V, I in lods:
        b, n, ni = pack_lod(V, I)
        meta['lods'].append(dict(vertices=n, indices=ni, big=n >= 65536))
        bufs += b
    head = json.dumps(meta).encode()
    head += b' ' * ((4 - len(head) % 4) % 4)
    with gzip.open(os.path.join(OUT, f'{name}.bin.gz'), 'wb', 9) as fo:
        fo.write(struct.pack('<I', len(head))); fo.write(head)
        for b in bufs:
            fo.write(b); fo.write(b'\0' * ((4 - len(b) % 4) % 4))
    print(f'[people] {name}: lods {[m["indices"] // 3 for m in meta["lods"]]} tris, {[m["vertices"] for m in meta["lods"]]} vertices')
    return atlas, meta


def main():
    from PIL import Image
    only = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
    vats = {}
    path = os.path.join(OUT, 'people.json')
    manifest = json.load(open(path)) if os.path.exists(path) else {}
    manifest.setdefault('types', {}); manifest.setdefault('bodies', {})
    for name, spec in TYPES.items():
        if only and name not in only: continue
        atlas, meta = build_type(name, spec, vats)
        painted = sorted(set(spec['wear']) & {'hose', 'boots', 'doublet', 'beard', 'sandals'})
        aname = '-'.join([spec['body']] + painted)
        img = Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8), 'RGBA')
        img.save(os.path.join(OUT, f'{aname}.webp'), quality=82, method=6)
        manifest['types'][name] = dict(atlas=aname, body=spec['body'], height=BODIES[spec['body']]['tall'])
    manifest['bodies'].update(vats)
    json.dump(manifest, open(path, 'w'), indent=1)


if __name__ == '__main__' and not os.environ.get('PEOPLE_LIB'):
    main()

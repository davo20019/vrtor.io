"""Builds the named, rigged figures of the premiere (apps/nine/public/people/<name>.glb):
Beethoven, Umlauf, Unger, Sontag, Haizinger, Seipelt, Schuppanzigh.
Each GLB: one skinned mesh on the Rocketbox biped skeleton, named glTF animations, origin between
the feet (Schuppanzigh: on the floor below the front edge of a 0.45 m seat), facing +Z.
Run: blender -b --factory-startup --python build_named.py -- [names,comma,separated] [--review]"""
import bpy, sys, os, json, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'lib'))
import numpy as np
from mathutils import Vector, Matrix, Quaternion
import rbx, figure as FG, tilepaint as TP, paint as PT, posed as PO, poses as PS, matl, export as EX, pieces as P, review
import instruments as IN, play as PL

WORK = os.path.join(HERE, 'work'); REV = os.path.join(HERE, 'review')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FPS = 30
STEP = 2            # keys every second frame (15 per second); glTF interpolates linearly

BLACK = (0.035, 0.035, 0.04)
WHITE = (0.93, 0.92, 0.88)
GLOVE = (0.93, 0.91, 0.85)

# Beethoven's face from the Klein life mask (1812, Wien Museum 136437, photos CC BY 4.0) and Decker (1824):
# displacements (centre, radii, move) in metres from the midpoint of the eyes; +x his left, -y forward, +z up.
# Measured on the frontal photo (eye distance as the scale): cheekbones 134 mm across, nose 38 mm wide at the
# wings and short (eye line to its base 43 mm), mouth 53 mm wide, eye line to mouth 64 mm, jaw 98 mm across at the
# chin's level, forehead high; in profile the lower lip and the chin come forward.
BEETHOVEN_FACE = [
    ((0.056, -0.004, -0.03), (0.024, 0.03, 0.028), (0.006, -0.002, 0.0)),     # broad cheekbones
    ((0.05, 0.006, -0.088), (0.028, 0.04, 0.03), (0.008, -0.002, 0.003)),     # square, broad jaw
    ((0.0, -0.05, -0.038), (0.011, 0.02, 0.014), (0.0, 0.003, 0.004)),        # short nose, tip up and in
    ((0.014, -0.036, -0.046), (0.01, 0.014, 0.011), (0.004, 0.0, 0.0)),       # broad nostril wings
    ((0.026, -0.03, -0.072), (0.012, 0.015, 0.012), (0.004, 0.0, 0.002)),     # wide mouth
    ((0.0, -0.042, -0.083), (0.02, 0.012, 0.007), (0.0, -0.004, 0.0), False), # lower lip forward
    ((0.0, -0.032, -0.108), (0.03, 0.02, 0.02), (0.0, -0.006, 0.001), False), # strong chin forward
    ((0.0, -0.045, -0.108), (0.0045, 0.01, 0.012), (0.0, 0.0025, 0.0), False),# cleft chin
    ((0.0, -0.01, -0.095), (0.07, 0.07, 0.035), (0.0, 0.0, 0.004), False),    # shorter lower face
    ((0.0, -0.02, 0.055), (0.055, 0.035, 0.03), (0.0, -0.003, 0.005), False), # high, broad forehead
    ((0.026, -0.03, 0.014), (0.02, 0.012, 0.008), (0.0, -0.003, -0.0015)),    # heavy brows, the frown
    # second pass, against Decker's drawing of May 1824 and the mask in three-quarter view:
    ((0.025, -0.032, -0.076), (0.012, 0.014, 0.011), (0.0, 0.002, -0.008)),  # the mouth's corners turned down
    ((0.0, -0.04, -0.068), (0.012, 0.01, 0.005), (0.0, 0.0015, -0.001), False),  # upper lip set firm, not smiling
    ((0.03, -0.034, 0.008), (0.018, 0.012, 0.008), (0.0, -0.006, -0.0035)),   # brows lower and further over the eyes
    ((0.0, -0.04, 0.01), (0.012, 0.01, 0.01), (0.0, 0.002, -0.001), False),  # the knit between the brows
    ((0.062, 0.0, -0.045), (0.02, 0.035, 0.035), (0.004, 0.0, 0.0)),          # broad face below the cheekbones
]

SPECS = {
    # Thalberg: black dress coat, white neckcloth and waistcoat, black satin knee breeches, black silk
    # stockings, shoes with buckles. Grey thick hair, freshly cut, over the ears; stocky, about 1.64 m.
    'beethoven': dict(body='Male_Adult_08', head='Male_Adult_03', age=53, height=1.64, sex='m', texres=2048, tile=2048,
                      hair=dict(style='bushy', color=(0.14, 0.11, 0.09), grey=0.55, thick=1.0),
                      coat=dict(color=BLACK, buttons=(0.06, 0.06, 0.06)), waistcoat=WHITE, neckcloth='knot', points=0.9,
                      legs=dict(kind='breeches', color=(0.03, 0.03, 0.035), stockings=(0.05, 0.05, 0.055)), buckles=True,
                      girth=1.1, belly=0.025, coat_material=True,
                      skin=dict(tint=(1.0, 0.91, 0.87), sat=0.9, pits=0.09), face=BEETHOVEN_FACE),
    'umlauf': dict(body='Business_Male_06', head='Male_Adult_20', age=42, height=1.68, sex='m', texres=2048, tile=2048,
                   hair=dict(style='swept', color=(0.14, 0.09, 0.06), grey=0.15, whiskers=0.45), coat=dict(color=BLACK, buttons=(0.08, 0.08, 0.08)),
                   waistcoat=WHITE, legs=dict(kind='pantaloons', color=BLACK), prop='roll', neckcloth='bow',
                   skin=dict(tint=(1.0, 0.96, 0.93), sat=0.86)),
    'haizinger': dict(body='Business_Male_06', head='Male_Adult_16', age=28, height=1.69, sex='m', tile=1024,
                      hair=dict(style='crop', color=(0.33, 0.22, 0.13), whiskers=0.35), coat=dict(color=BLACK, buttons=(0.08, 0.08, 0.08)),
                      waistcoat=WHITE, legs=dict(kind='pantaloons', color=BLACK), prop='music', neckcloth='bow',
                      skin=dict(tint=(1.0, 0.97, 0.95), sat=0.86)),
    'seipelt': dict(body='Male_Adult_08', head='Male_Adult_13', age=36, height=1.68, sex='m', tile=1024,
                    hair=dict(style='swept', color=(0.1, 0.07, 0.05), whiskers=0.55), coat=dict(color=BLACK, buttons=(0.08, 0.08, 0.08)),
                    waistcoat=(0.9, 0.88, 0.8), legs=dict(kind='pantaloons', color=BLACK), prop='music', neckcloth='knot',
                    skin=dict(tint=(1.0, 0.96, 0.93), sat=0.86)),
    'schuppanzigh': dict(body='Male_Adult_08', head='Business_Male_01', age=47, height=1.66, sex='m', tile=1024,
                         hair=dict(style='crop', color=(0.22, 0.15, 0.09), grey=0.3, whiskers=0.4),
                         coat=dict(color=(0.1, 0.09, 0.08), buttons=(0.1, 0.09, 0.08)), neckcloth='knot',
                         waistcoat=WHITE, legs=dict(kind='pantaloons', color=BLACK), girth=1.14, belly=0.075,
                         seated=True, prop='violin', skin=dict(tint=(1.04, 0.93, 0.88), sat=0.9)),
    # Unger, 20, contralto: white evening dress, dark hair dressed up with curls at the temples
    'unger': dict(body='Female_Adult_03', head='Female_Adult_07', age=20, height=1.56, sex='f', texres=2048, tile=2048,
                  hair=dict(style='dressed', color=(0.11, 0.07, 0.045), knot='apollo', n_ringlets=4, ringlet_len=0.055),
                  dress=dict(color=(0.94, 0.93, 0.89), trim=(0.94, 0.93, 0.89), band=(0.86, 0.84, 0.78), hem='flounce'),
                  gloves=GLOVE, headwear=dict(kind='none'), prop='music',
                  skin=dict(tint=(1.02, 0.97, 0.96), sat=0.9),
                  face=[((0.0, -0.01, -0.1), (0.06, 0.06, 0.035), (0.0, 0.0, 0.005), False),      # shorter, younger chin
                        ((0.048, 0.0, -0.06), (0.03, 0.03, 0.03), (-0.003, -0.003, 0.0)),         # rounder cheeks, softer jaw
                        ((0.05, 0.02, -0.095), (0.03, 0.03, 0.025), (-0.004, 0.0, 0.003))]),
    # Sontag, 18, soprano: fair hair, light dress
    'sontag': dict(body='Female_Adult_03', head='Female_Adult_13', age=18, height=1.54, sex='f', tile=1024,
                   hair=dict(style='dressed', color=(0.62, 0.48, 0.28), knot='knot', n_ringlets=3),
                   dress=dict(color=(0.95, 0.88, 0.86), trim=(0.97, 0.95, 0.92), band=(0.85, 0.7, 0.7), hem='rouleaux'),
                   gloves=GLOVE, headwear=dict(kind='none'), prop='music', skin=dict(tint=(1.02, 0.98, 0.97), sat=0.88)),
}

ANIMS = {
    'beethoven': ['idle', 'beat', 'beat_loud', 'beat_soft', 'turn_bow', 'still_after'],
    'umlauf': ['idle', 'beat'],
    'unger': ['idle', 'sing', 'tug_point'],
    'sontag': ['idle', 'sing'],
    'haizinger': ['idle', 'sing'],
    'seipelt': ['idle', 'sing'],
    'schuppanzigh': ['idle', 'play'],
}

# Beethoven's desk for idle (the app builds the desk): top surface and front edge, Blender coords
DESK = dict(top=1.04, front_y=-0.3)
# Unger's sleeve target: 0.6 m front-left of her start at about elbow height (Blender coords)
SLEEVE = Vector((0.6 / math.sqrt(2), -0.6 / math.sqrt(2), 1.02))


# ----------------------------------------------------------------------------- figure
def girth(fig, g, belly):
    """Stockier trunk: widen the torso and thighs, push the belly forward. Applied to body and proxy."""
    L = fig.L; k = fig.k
    waist = L['waist_z']; neck = L['neck_z']
    for o in (fig.mesh, fig.proxy):
        for v in o.data.vertices:
            c = v.co
            if c.z > neck + 0.02 or c.z < L['knee_z']:
                continue
            if abs(c.x) > 0.19 * k and c.z > waist:   # arms
                continue
            t = 1.0 - abs(c.z - (waist + 0.02)) / (neck - L['knee_z'])
            s = 1.0 + (g - 1.0) * max(0.0, min(1.0, t * 1.6))
            c.x *= s
            c.y = L['yc'] + (c.y - L['yc']) * (1.0 + (s - 1.0) * 0.8)
            if c.y < L['yc']:
                bz = math.exp(-((c.z - (waist + 0.01)) / (0.13 * k)) ** 2)
                bx = math.exp(-(c.x / (0.13 * k)) ** 2)
                c.y -= belly * bz * bx
    fig.proxy_rest = np.array([v.co[:] for v in fig.proxy.data.vertices], np.float32)


def build_figure(name):
    sp = dict(SPECS[name]); sp['id'] = name; sp['seed'] = sum(map(ord, name)) * 13
    extra = []
    if sp['sex'] == 'f':
        extra = ['skirt', 'petticoat']
    elif not sp.get('seated'):
        extra = ['tails']
    if sp.get('prop') in ('music',):
        extra += ['paper']
    if sp.get('prop') == 'roll':
        extra += ['paper']
    if sp.get('prop') == 'violin':
        extra += ['wood', 'wood_dark', 'ebony', 'ivory', 'vtop', 'maple']
    sp['posed_swatches'] = extra
    fig = FG.build(sp, decimate=None)
    return fig


def rest_garments(fig):
    """Skirt / tails built on the rest pose and weighted so they follow the hips and thighs."""
    sp = fig.spec; L = fig.L
    rbx.clear_pose(fig.arm)
    pc = PO.posed_points(fig, fig.proxy)
    out = []
    if sp['sex'] == 'f':
        sk = PO.skirt(fig, pc, seated=False)[0]
        zc = L['waist_z']; zh = 0.05
        for o in sk:
            P.weights_fn(o, lambda co: cloth_w(co, zc, zh))
        out += sk
    elif not sp.get('seated'):
        tl = PO.tails(fig, pc)
        zc = L['waist_z']; zh = L['knee_z']
        for o in tl:
            P.weights_fn(o, lambda co: cloth_w(co, zc, zh, back=True))
        out += tl
    return out


def cloth_w(co, ztop, zbot, back=False):
    h = max(0.0, min(1.0, (ztop - co.z) / max(ztop - zbot, 0.05)))
    s = 0.5 + 0.5 * max(-1.0, min(1.0, co.x / 0.09))  # 1 = figure's left
    thigh = (0.55 if not back else 0.45) * h
    return {'Bip01 Pelvis': 1.0 - thigh, 'Bip01 L Thigh': thigh * s, 'Bip01 R Thigh': thigh * (1 - s)}


# ----------------------------------------------------------------------------- props bound to a hand
class Bound:
    pass


def bind(fig, obj, bone):
    """obj is placed in world for the current pose; re-express it at rest and weight it to bone.
    Returns G = hand^-1 @ prop so the hand can later be solved from a wanted prop placement."""
    arm = fig.arm
    pb = rbx.pbone(arm, bone)
    Mp = arm.matrix_world @ pb.matrix
    Mr = arm.matrix_world @ pb.bone.matrix_local
    obj.data.transform(Mr @ Mp.inverted())
    P.rigid_weight(obj, pb.name)
    b = Bound(); b.obj = obj; b.bone = bone
    b.G = Mp.inverted()      # prop local frame == world frame at bind time; G maps prop-world to hand-local
    return b


def place_hand_for(fig, b, side, W, pole):
    """Move the hand so the bound prop lands at world transform W (W = wanted world matrix of the
    prop's bind-time world frame)."""
    H = W @ b.G.inverted()
    arm = fig.arm
    rbx.arm_ik(arm, side, H.translation, pole)
    pb = rbx.pbone(arm, f'{side} Hand')
    loc = pb.matrix.translation.copy()
    M = arm.matrix_world.inverted() @ H
    M.translation = loc
    pb.matrix = M
    rbx.upd()


def music_frame(fig, low=0.0, side_shift=0.0):
    """Wanted world frame of a held part: in front of the chest, tilted back, following Spine2."""
    arm = fig.arm; k = fig.k
    sp2 = rbx.pbone(arm, 'Spine2')
    M2 = arm.matrix_world @ sp2.matrix
    return M2 @ fig.music_C @ Matrix.Translation((side_shift, 0, -low))


def music_rest_C(fig):
    """Constant offset of the music frame from Spine2 at the neutral reference pose."""
    arm = fig.arm; k = fig.k
    sh = (rbx.head(arm, 'L UpperArm') + rbx.head(arm, 'R UpperArm')) / 2
    p = sh + Vector((0, -0.3 * k, -0.24 * k))
    Z = Vector((0, -0.5, 0.86)).normalized(); X = Vector((1, 0, 0)); Y = Z.cross(X)
    W = Matrix((X, Y, Z)).transposed().to_4x4(); W.translation = p
    sp2 = rbx.pbone(arm, 'Spine2')
    M2 = arm.matrix_world @ sp2.matrix
    return M2.inverted() @ W


MUSIC_W = 0.2; MUSIC_H = 0.28; MUSIC_OPEN = 150


def music_grip(side):
    a = math.radians((180 - MUSIC_OPEN) / 2)
    s = 1 if side == 'L' else -1
    return Vector((s * MUSIC_W * math.cos(a) * 0.92, MUSIC_W * math.sin(a) * 0.92, 0.07))


def hold_music(fig, W, both=True):
    """Right hand carries the bound part; left hand at the left leaf unless busy."""
    arm = fig.arm
    SL = rbx.head(arm, 'L UpperArm'); SR = rbx.head(arm, 'R UpperArm')
    place_hand_for(fig, fig.prop, 'R', W, SR + Vector((-0.35, 0.15, -0.35)))
    if both:
        Z = W.to_3x3() @ Vector((0, 0, 1)); Y = W.to_3x3() @ Vector((0, 1, 0))
        rbx.arm_ik(arm, 'L', W @ music_grip('L'), SL + Vector((0.35, 0.15, -0.35)), hand_forward=Z, palm=Y)
        PS.grip(fig, 'L', 30)


# ----------------------------------------------------------------------------- base motion
class Base:
    """Rocketbox clip played forward then backward (a seamless loop), grounded once."""
    def __init__(self, fig, clip, f0, secs, seated=False):
        self.fig = fig; self.clip = clip; self.f0 = f0; self.secs = secs; self.seated = seated
        rbx.clear_pose(fig.arm)
        rbx.apply_clip(fig.arm, clip, f0)
        a = fig.arm
        if seated:
            z = PS.seat_contact(fig)
            d1 = Vector((0, 0, PS.SEAT_H + 0.005 - z))
            PS.move_root(a, d1)
            hl = rbx.head(a, 'L Thigh'); hr = rbx.head(a, 'R Thigh'); kl = rbx.head(a, 'L Calf'); kr = rbx.head(a, 'R Calf')
            yh = (hl.y + hr.y) / 2; yk = (kl.y + kr.y) / 2
            self.off = d1 + Vector((-(hl.x + hr.x) / 2, -(yh + 0.7 * (yk - yh)), 0))
        else:
            l = rbx.head(a, 'L Foot'); r = rbx.head(a, 'R Foot')
            self.off = Vector((-(l.x + r.x) / 2, -(l.y + r.y) / 2, fig.L['ankle_z'] - min(l.z, r.z)))
        rbx.clear_pose(a); rbx.apply_clip(a, clip, f0); PS.move_root(a, self.off)
        self.feet = {s: rbx.head(a, f'{s} Foot').copy() for s in 'LR'}
        self.toes = {s: rbx.head(a, f'{s} Toe0').copy() for s in 'LR'}
        for s in 'LR':
            self.feet[s].z = fig.L['ankle_z']

    def at(self, t, period=None):
        """Pose at time t; the clip runs forward over half the period and back."""
        period = period or 2 * self.secs
        u = (t % period) / period
        u = 2 * u if u < 0.5 else 2 * (1 - u)
        f = self.f0 + u * self.secs * FPS
        a = self.fig.arm
        rbx.clear_pose(a)
        rbx.apply_clip(a, self.clip, f)
        PS.move_root(a, self.off)
        self.plant()

    def plant(self, feet=None, lift=None):
        """Keep the feet where they stood (or at given targets)."""
        a = self.fig.arm
        for s in 'LR':
            tgt = (feet or self.feet)[s]
            kn = rbx.head(a, f'{s} Calf')
            fwd = (self.toes[s] - self.feet[s]); fwd.z = 0
            if feet is not None and hasattr(self, 'yaw'):
                fwd = Matrix.Rotation(self.yaw_s[s], 3, 'Z') @ fwd
            rbx.leg_ik(a, s, tgt + Vector((0, 0, (lift or {}).get(s, 0.0))), kn + fwd.normalized() * 0.5 + Vector((0, 0, 0.1)))
            ft = rbx.head(a, f'{s} Foot')
            d = fwd.normalized() * 0.13 * self.fig.k
            d.z = -(self.fig.L['ankle_z'] - 0.012) + (lift or {}).get(s, 0.0) * 0.3
            rbx.aim(a, f'{s} Foot', d, child=f'{s} Toe0')


def smooth(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def lean(fig, deg, facing=Vector((0, -1, 0)), parts=(('Spine', 0.6), ('Spine1', 0.4))):
    ax = Vector((0, 0, 1)).cross(facing).normalized()
    for b, w in parts:
        rbx.rot_world(fig.arm, b, ax, deg * w)


def jaw(fig, open_deg):
    """Open the mouth: MJaw about the head's left-right axis."""
    a = fig.arm
    hb = rbx.pbone(a, 'Head')
    ax = (a.matrix_world @ hb.matrix).to_3x3() @ Vector((1, 0, 0))
    ax = (a.matrix_world @ hb.matrix).to_3x3().col[2] if False else ax
    rbx.rot_world(a, 'MJaw', Vector((1, 0, 0)), open_deg)


# ----------------------------------------------------------------------------- recording
def key_all(arm, f, prev):
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        q = pb.rotation_quaternion.copy()
        if pb.name in prev and prev[pb.name].dot(q) < 0:
            q.negate(); pb.rotation_quaternion = q
        prev[pb.name] = q
        pb.keyframe_insert('rotation_quaternion', frame=f)
        pb.keyframe_insert('location', frame=f)


def record(fig, name, secs, pose_fn):
    arm = fig.arm
    act = bpy.data.actions.new(name)
    arm.animation_data_create()
    arm.animation_data.action = act
    n = int(round(secs * FPS))
    prev = {}
    for f in range(0, n + 1, STEP):
        pose_fn(f / FPS)
        key_all(arm, f, prev)
    for fc in fcurves_of(act):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
    tr = arm.animation_data.nla_tracks.new(); tr.name = name
    st = tr.strips.new(name, 0, act)
    if hasattr(st, 'action_slot') and getattr(act, 'slots', None):
        try:
            st.action_slot = act.slots[0]
        except Exception:
            pass
    tr.mute = False
    arm.animation_data.action = None
    print('anim', fig.spec['id'], name, n, 'frames')
    return act


def fcurves_of(act):
    if hasattr(act, 'fcurves') and len(getattr(act, 'fcurves', [])):
        return list(act.fcurves)
    out = []
    for layer in getattr(act, 'layers', []):
        for strip in layer.strips:
            for cb in strip.channelbags:
                out += list(cb.fcurves)
    return out


# ----------------------------------------------------------------------------- conducting
def beat_path(t, per=2.0, nb=4):
    """4-beat pattern for the right hand, in (x, y, z) unit space; x<0 is outward for the right hand.
    Hand falls into each beat (ictus) and rebounds."""
    pts = [(-0.05, 0.0, 0.0), (0.55, 0.05, 0.45), (-0.85, 0.0, 0.45), (-0.25, 0.0, 1.0)]  # 1 down, 2 in, 3 out, 4 up
    u = (t % per) / per * nb
    i = int(u) % nb; f = u - int(u)
    a = Vector(pts[(i - 1) % nb]); b = Vector(pts[i])
    # ease-in toward the beat point, rebound just after it
    g = f ** 1.8
    p = a.lerp(b, g)
    reb = math.sin(math.pi * min(f * 3.0, 1.0)) * (1 - min(f * 3.0, 1.0)) * 0.0
    p.z += 0.18 * math.sin(math.pi * f) * (1 if i in (1, 2) else 0.6)  # arc between beats
    return p, i, f


def conduct(fig, base, t, amp, low, high, crouch, lean_deg, arms='both', per=2.0, body_bob=0.0):
    a = fig.arm; k = fig.k
    base.at(t, period=per)
    # crouch: lower the pelvis, keep feet planted
    rise = 0.0
    p, i, f = beat_path(t, per)
    if body_bob:
        rise = body_bob * (p.z - 0.4)
    PS.move_root(a, (0, 0, -crouch + rise))
    lean(fig, lean_deg)
    base.plant()
    if crouch > 0.05:
        rbx.rot_world(a, 'Head', (1, 0, 0), -lean_deg * 0.7)
    SL = rbx.head(a, 'L UpperArm'); SR = rbx.head(a, 'R UpperArm')
    for s in (('R', 'L') if arms == 'both' else ('R',)):
        sx = 1 if s == 'L' else -1
        S0 = SL if s == 'L' else SR
        # outward is -x for the right hand, +x for the left
        xo = (-p.x) * amp * 0.45 * (-1 if s == 'R' else 1)
        z = low + (high - low) * p.z
        tgt = Vector((S0.x + xo + sx * 0.05, S0.y - 0.36 * k - 0.05 * p.y, z))
        pole = S0 + Vector((sx * 0.5, 0.25, -0.3))
        fwd = (Vector((sx * 0.15, -1, 0.25 + 0.5 * (p.z - 0.5)))).normalized()
        rbx.arm_ik(a, s, tgt, pole, hand_forward=fwd, palm=Vector((0, 0.3, -1)))
        PS.grip(fig, s, 25 if s == 'R' else 15)
    # a nod into each downbeat
    rbx.rot_world(a, 'Head', (1, 0, 0), 6 * math.sin(math.pi * f) * (1 if i == 0 else 0.4))


# ----------------------------------------------------------------------------- per figure animations
def anims_beethoven(fig):
    a = fig.arm; k = fig.k
    base = Base(fig, 'm_idle_neutral_01', 40, 4.0)
    fwd = Vector((0, -1, 0))

    def idle(t):
        base.at(t, period=8.0)
        lean(fig, 9)
        base.plant()
        rbx.rot_world(a, 'Neck', (1, 0, 0), 12)
        rbx.rot_world(a, 'Head', (1, 0, 0), 16)
        SL = rbx.head(a, 'L UpperArm'); SR = rbx.head(a, 'R UpperArm')
        zt = DESK['top'] + 0.035; yf = DESK['front_y'] - 0.06
        lw = Vector((0.2 * k, yf, zt)); rw = Vector((-0.2 * k, yf, zt))
        # page turn between 4.6 s and 6.6 s: right hand lifts, crosses to the left page, turns it back
        u = (t - 4.6) / 2.0
        if 0 <= u <= 1:
            path = [rw, rw + Vector((0.05, -0.04, 0.05)), Vector((0.13, yf - 0.1, zt + 0.02)), Vector((0.0, yf - 0.1, zt + 0.12)), rw + Vector((0.0, -0.02, 0.02)), rw]
            x = u * (len(path) - 1); j = min(int(x), len(path) - 2); g = smooth(x - j)
            rw = path[j].lerp(path[j + 1], g)
            rbx.rot_world(a, 'Head', (0, 0, 1), 6 * math.sin(math.pi * u))
        rbx.arm_ik(a, 'L', lw, SL + Vector((0.4, 0.2, -0.2)), hand_forward=Vector((-0.2, -1, -0.25)), palm=Vector((0, 0, -1)))
        rbx.arm_ik(a, 'R', rw, SR + Vector((-0.4, 0.2, -0.2)), hand_forward=Vector((0.2, -1, -0.25)), palm=Vector((0, 0, -1)))
        PS.grip(fig, 'L', 18); PS.grip(fig, 'R', 18)
    record(fig, 'idle', 8.0, idle)

    record(fig, 'beat_loud', 2.0, lambda t: conduct(fig, base, t, amp=1.0, low=1.0, high=2.02, crouch=0.0, lean_deg=-3, body_bob=0.05))
    record(fig, 'beat', 2.0, lambda t: conduct(fig, base, t, amp=0.7, low=0.98, high=1.6, crouch=0.04, lean_deg=4, body_bob=0.02))
    record(fig, 'beat_soft', 2.0, lambda t: conduct(fig, base, t, amp=0.35, low=0.52, high=0.78, crouch=0.3, lean_deg=28))
    record(fig, 'still_after', 4.0, lambda t: conduct(fig, base, t, amp=0.25, low=0.62, high=0.82, crouch=0.18, lean_deg=20, per=4.0))

    def turn_bow(t):
        base.at(0.0)
        yaw = 180.0 * smooth((t - 0.3) / 2.0)
        # four small steps, left foot first (he turns to his left)
        steps = [('L', 0.3, 0.8), ('R', 0.8, 1.3), ('L', 1.3, 1.8), ('R', 1.8, 2.3)]
        foot_yaw = {'L': 0.0, 'R': 0.0}; lift = {'L': 0.0, 'R': 0.0}
        for s, t0, t1 in steps:
            target = 180.0 * smooth((t1 - 0.3) / 2.0)
            start = 180.0 * smooth((t0 - 0.3) / 2.0)
            if t >= t1:
                foot_yaw[s] = target
            elif t > t0:
                g = smooth((t - t0) / (t1 - t0))
                foot_yaw[s] = start + (target - start) * g
                lift[s] = 0.06 * math.sin(math.pi * (t - t0) / (t1 - t0))
            else:
                foot_yaw[s] = min(foot_yaw[s], start) if foot_yaw[s] else (start if t0 < t else foot_yaw[s])
        # the foot that has not yet moved keeps the yaw of its last step
        for s in 'LR':
            done = [st for st in steps if st[0] == s and st[2] <= t]
            cur = [st for st in steps if st[0] == s and st[1] < t < st[2]]
            if not cur:
                foot_yaw[s] = 180.0 * smooth((done[-1][2] - 0.3) / 2.0) if done else 0.0
        R = Matrix.Rotation(math.radians(yaw), 4, 'Z')
        pel = rbx.pbone(a, 'Pelvis')
        rbx.rot_world(a, 'Pelvis', (0, 0, 1), yaw, pivot=Vector((0, 0, 0)))
        feet = {s: Matrix.Rotation(math.radians(foot_yaw[s]), 3, 'Z') @ base.feet[s] for s in 'LR'}
        base.yaw = yaw; base.yaw_s = {s: math.radians(foot_yaw[s]) for s in 'LR'}
        base.plant(feet, lift)
        facing = R.to_3x3() @ Vector((0, -1, 0))
        # bow 2.6 to 3.6 s, back up by 4.0 s
        b = smooth((t - 2.5) / 0.6) * (1 - smooth((t - 3.5) / 0.5))
        if b > 0:
            lean(fig, 32 * b, facing)
            base.plant(feet, lift)
            ax = Vector((0, 0, 1)).cross(facing).normalized()
            rbx.rot_world(a, 'Head', ax, 12 * b)
            # right hand toward the heart as he bows
            SR = rbx.head(a, 'R UpperArm')
            chest = rbx.head(a, 'Spine2') + facing * 0.17 * k + Vector((0, 0, 0.02))
            left = Vector((0, 0, 1)).cross(facing) * -1
            rbx.arm_ik(a, 'R', chest + left * 0.02, SR + facing * 0.1 - left * 0.4 - Vector((0, 0, 0.3)))
    record(fig, 'turn_bow', 4.0, turn_bow)
    base.yaw = None
    if hasattr(base, 'yaw'):
        del base.yaw


def anims_umlauf(fig):
    a = fig.arm; k = fig.k
    base = Base(fig, 'm_idle_neutral_01', 40, 4.0)

    def idle(t):
        base.at(t, period=8.0)
        PS.grip(fig, 'R', 55)
    record(fig, 'idle', 8.0, idle)
    record(fig, 'beat', 2.0, lambda t: (conduct(fig, base, t, amp=0.55, low=1.12, high=1.5, crouch=0.0, lean_deg=2, arms='right'),
                                       PS.grip(fig, 'R', 55)))


def anims_singer(fig, tug=False):
    a = fig.arm; k = fig.k
    clip = 'f_idle_neutral_01' if fig.spec['sex'] == 'f' else 'm_idle_neutral_01'
    base = Base(fig, clip, 40, 4.0)

    def idle(t):
        base.at(t, period=8.0)
        rbx.rot_world(a, 'Head', (1, 0, 0), -10)
        hold_music(fig, music_frame(fig))
    record(fig, 'idle', 8.0, idle)

    def sing(t):
        base.at(t, period=8.0)
        # breath and phrasing: chest lifts on the inhale, head rises a little through the phrase
        ph = (t % 4.0) / 4.0
        rbx.rot_world(a, 'Spine2', (1, 0, 0), -3 * math.sin(2 * math.pi * ph))
        rbx.rot_world(a, 'Head', (1, 0, 0), -6 + 5 * math.sin(math.pi * ph))
        hold_music(fig, music_frame(fig, low=-0.03))
        syl = 0.5 + 0.5 * math.sin(2 * math.pi * 2.6 * t + 0.8 * math.sin(2 * math.pi * 0.7 * t))
        open_deg = (4 + 13 * syl) * (0.15 if ph > 0.9 else 1.0)
        jaw(fig, open_deg)
    record(fig, 'sing', 8.0, sing)

    if tug:
        def tug_point(t):
            base.at(t * 0.6, period=8.0)
            # walk two steps toward the man's sleeve, turning 40 degrees to her left
            g = smooth((t - 0.3) / 1.3)
            dirv = SLEEVE.copy(); dirv.z = 0; dist = dirv.length; dirv.normalize()
            travel = dirv * (dist - 0.36) * g
            yaw = 40.0 * g
            rbx.rot_world(a, 'Pelvis', (0, 0, 1), yaw, pivot=Vector((0, 0, 0)))
            PS.move_root(a, travel)
            # feet: left steps first, then right
            fy = {}; feet = {}; lift = {}
            for s, t0, t1 in (('L', 0.3, 0.95), ('R', 0.95, 1.6)):
                gs = smooth((t - t0) / (t1 - t0))
                fy[s] = math.radians(40.0 * gs)
                lift[s] = 0.05 * math.sin(math.pi * max(0.0, min(1.0, (t - t0) / (t1 - t0))))
                feet[s] = Matrix.Rotation(fy[s], 3, 'Z') @ base.feet[s] + dirv * (dist - 0.36) * gs
            base.yaw = yaw; base.yaw_s = fy
            base.plant(feet, lift)
            facing = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Vector((0, -1, 0))
            left = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Vector((1, 0, 0))
            SL = rbx.head(a, 'L UpperArm')
            # music stays in the right hand, lowered to the waist once she reaches out
            hold_music(fig, music_frame(fig, low=0.16 * smooth((t - 1.2) / 0.5)), both=t < 1.3)
            if t >= 1.3:
                # reach (1.3-2.0), two tugs (2.0-2.7), turn and point to the audience (2.8-3.6), hold, ease (4.6-5)
                grab = SLEEVE + Vector((0.0, 0.03, 0.0))
                rest_l = SL + facing * 0.25 + Vector((0, 0, -0.35))
                r = smooth((t - 1.3) / 0.7)
                tug_off = -facing * 0.07 * max(0.0, math.sin(2 * math.pi * (t - 2.0) / 0.35)) if 2.0 <= t <= 2.7 else Vector()
                w = rest_l.lerp(grab, r) + tug_off
                pnt = smooth((t - 2.8) / 0.8)
                if pnt > 0:
                    # point forward (+Z in glTF, where the audience is when she starts) at shoulder height
                    aim_pt = SL + Vector((0.25, -0.62, 0.12))
                    w = w.lerp(aim_pt, pnt)
                    rbx.rot_world(a, 'Spine1', (0, 0, 1), -18 * pnt)
                    rbx.rot_world(a, 'Head', (0, 0, 1), -25 * pnt)
                    SL = rbx.head(a, 'L UpperArm')
                ease = smooth((t - 4.6) / 0.4)
                if ease > 0:
                    w = w.lerp(w + Vector((0, 0.05, -0.12)), ease)
                rbx.arm_ik(a, 'L', w, SL + left * 0.45 + Vector((0, 0.1, -0.35)),
                           hand_forward=(w - SL).normalized(), palm=Vector((0, 0, -1)) if pnt < 0.5 else -left)
                PS.grip(fig, 'L', 70 * (1 - pnt) + 15)
                if pnt > 0:
                    rbx.curl_fingers(a, 'L', -(70 * (1 - pnt) + 15) * pnt, fingers=(1,))
        record(fig, 'tug_point', 5.0, tug_point)
        base.yaw = None


def anims_schuppanzigh(fig):
    a = fig.arm; k = fig.k
    base = Base(fig, 'm_sit_chair_idle_neutral_01', 120, 4.0, seated=True)
    vi = fig.vio; bw = fig.bow

    def violin_frame():
        SL = rbx.head(a, 'L UpperArm'); N = rbx.head(a, 'Neck')
        P0 = (N + SL) / 2 + Vector((0.01, -0.075, 0.0)) * k
        return PL.frame(P0, Vector((0.55, -0.82, 0.12)), Vector((-0.42, -0.05, 1)))

    def idle(t):
        base.at(t, period=8.0)
        # violin upright on the left thigh, held by the neck; bow resting across the right thigh
        kl = rbx.head(a, 'L Calf'); hl = rbx.head(a, 'L Thigh')
        p = hl.lerp(kl, 0.75) + Vector((0.02, 0.0, 0.07))
        V = PL.frame(p, Vector((0.08, 0.15, 1)), Vector((0, -1, 0.1)))
        SL = rbx.head(a, 'L UpperArm'); SR = rbx.head(a, 'R UpperArm')
        place_hand_for(fig, vi, 'L', V @ fig.vio_ref.inverted(), SL + Vector((0.4, 0.1, -0.3)))
        kr = rbx.head(a, 'R Calf'); hr = rbx.head(a, 'R Thigh')
        q = hr.lerp(kr, 0.45) + Vector((-0.04, -0.02, 0.1))
        xa = Vector((0.35, -1, -0.05)).normalized(); za = Vector((0, 0, 1)); za = (za - xa * za.dot(xa)).normalized(); ya = za.cross(xa)
        B = Matrix((xa, ya, za)).transposed().to_4x4(); B.translation = q
        place_hand_for(fig, bw, 'R', B @ fig.bow_ref.inverted(), SR + Vector((-0.4, 0.1, -0.3)))
    record(fig, 'idle', 8.0, idle)

    def play(t):
        base.at(t, period=8.0)
        rbx.rot_world(a, 'Head', (0, 0, 1), 18)
        rbx.rot_world(a, 'Head', (0, 1, 0), -14)
        M = violin_frame()
        SL = rbx.head(a, 'L UpperArm'); SR = rbx.head(a, 'R UpperArm')
        place_hand_for(fig, vi, 'L', M @ fig.vio_ref.inverted(), SL + Vector((-0.1, -0.15, -0.45)))
        # bow strokes: down-bow 0.8 s, up-bow 0.8 s
        u = (t % 1.6) / 1.6
        s = 0.1 + 0.45 * (smooth(u * 2) if u < 0.5 else 1 - smooth((u - 0.5) * 2))
        C = M @ fig.vio_contact
        zt = (M.to_3x3() @ Vector((0, 0, 1))).normalized(); yt = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
        right = zt.cross(yt).normalized()
        if right.x > 0:
            right = -right
        right = (right + Vector((0, 0, -0.18))).normalized()
        frog = C + right * s
        xa = (C - right * 0.3 - frog).normalized(); za = (zt - xa * zt.dot(xa)).normalized(); ya = za.cross(xa)
        B = Matrix((xa, ya, za)).transposed().to_4x4(); B.translation = frog - xa * 0.02
        place_hand_for(fig, bw, 'R', B @ fig.bow_ref.inverted(), SR + Vector((-0.45, 0.1, -0.25)))
    record(fig, 'play', 4.8, play)


# ----------------------------------------------------------------------------- props
def make_props(fig):
    """Create the held props in a reference pose, bind them to a hand. Returns objects to join."""
    sp = fig.spec; a = fig.arm; k = fig.k
    out = []
    kind = sp.get('prop')
    if kind == 'music':
        Base(fig, 'f_idle_neutral_01' if sp['sex'] == 'f' else 'm_idle_neutral_01', 40, 4.0).at(0.0)
        fig.music_C = music_rest_C(fig)
        W = music_frame(fig)
        m = IN.music('music', MUSIC_W, MUSIC_H, MUSIC_OPEN)
        m.data.transform(W)
        # right hand onto the right leaf, then bind the part to it
        SR = rbx.head(a, 'R UpperArm')
        Z = W.to_3x3() @ Vector((0, 0, 1)); Y = W.to_3x3() @ Vector((0, 1, 0))
        rbx.arm_ik(a, 'R', W @ music_grip('R'), SR + Vector((-0.35, 0.15, -0.35)), hand_forward=Z, palm=Y)
        PS.grip(fig, 'R', 30)
        b = bind(fig, m, 'R Hand')
        # G maps the music's bind-time world frame W: keep G relative to the music's own frame
        b.G = b.G @ W
        fig.prop = b
        out.append(m)
    elif kind == 'roll':
        Base(fig, 'm_idle_neutral_01', 40, 4.0).at(0.0)
        PS.grip(fig, 'R', 55)
        p, d, n = PL.palm_frame_simple(fig, 'R')
        across = d.cross(n).normalized()
        roll = IN.tube('roll', [p - across * 0.13, p + across * 0.17], 0.013, segs=8, swatch='paper')
        b = bind(fig, roll, 'R Hand')
        out.append(roll)
    elif kind == 'violin':
        Base(fig, 'm_sit_chair_idle_neutral_01', 120, 4.0, seated=True).at(0.0)
        vi, an = IN.fiddle('violin'); bw, bl = IN.bow('violin')
        SL = rbx.head(a, 'L UpperArm'); N = rbx.head(a, 'Neck')
        P0 = (N + SL) / 2 + Vector((0.01, -0.075, 0.0)) * k
        M = PL.frame(P0, Vector((0.55, -0.82, 0.12)), Vector((-0.42, -0.05, 1)))
        vi.data.transform(M)
        nh = M @ (an['neck_hand'] + Vector((0, -0.01, -0.035)))
        rbx.arm_ik(a, 'L', nh, SL + Vector((-0.1, -0.15, -0.45)), hand_forward=(M.to_3x3() @ Vector((0, 0.2, 1))))
        PS.grip(fig, 'L', 60)
        fig.vio_contact = an['contact']
        fig.vio = bind(fig, vi, 'L Hand'); fig.vio.G = fig.vio.G @ M; fig.vio_ref = Matrix.Identity(4)
        # bow at the frog in the right hand
        C = M @ an['contact']
        zt = (M.to_3x3() @ Vector((0, 0, 1))).normalized(); yt = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
        right = zt.cross(yt).normalized()
        if right.x > 0:
            right = -right
        right = (right + Vector((0, 0, -0.18))).normalized()
        frog = C + right * 0.12
        SR = rbx.head(a, 'R UpperArm')
        xa = (C - right * 0.3 - frog).normalized(); za = (zt - xa * zt.dot(xa)).normalized(); ya = za.cross(xa)
        rbx.arm_ik(a, 'R', frog + right * 0.035 + za * 0.055, SR + Vector((-0.45, 0.1, -0.25)), hand_forward=(-right + za * 0.2 - Vector((0, 0.3, 0))).normalized())
        PS.grip(fig, 'R', 45)
        p, d, n = PL.palm_frame_simple(fig, 'R')
        B = Matrix((xa, ya, za)).transposed().to_4x4(); B.translation = p + n * 0.012 - xa * 0.02
        bw.data.transform(B)
        fig.bow = bind(fig, bw, 'R Hand'); fig.bow.G = fig.bow.G @ B; fig.bow_ref = Matrix.Identity(4)
        out += [vi, bw]
    rbx.clear_pose(a)
    return out


def prop_tile_uv(fig, objs):
    """Single-swatch props: TILE uv from their swatch; violin/bow: per-face swatches."""
    rects = {n: fig.swatches[n] for n in fig.swatch_names}
    for o in objs:
        o.data.uv_layers[0].name = 'UVChannel_1'
        if 'psw' in o.data.attributes or o.name in ('violin', 'bow'):
            sub = {k: rects.get(k, rects.get('wood')) for k in IN.PROP_SW}
            IN.prop_uv(o, sub)
            a = o.data.attributes.get('src') or o.data.attributes.new('src', 'INT', 'FACE')
            for p in o.data.polygons:
                a.data[p.index].value = 10
        else:
            finish_keep(o, fig)


# ----------------------------------------------------------------------------- coat material
def split_coat(fig, tile, S):
    """Faces of the dress coat go to a second material 'coat' whose texels are neutral grey; the
    material's baseColorFactor carries the colour (black by default, the app may set dark green)."""
    me = fig.mesh.data
    me.calc_loop_triangles()
    src = me.attributes['src'].data
    uvt = me.uv_layers['TILE'].data
    rp = fig._body_rp; cm = fig._coat_mask
    H, W = cm.shape
    coat_sw = [n for n in fig.swatch_names if n in ('tails', 'coat', 'collar', 'lapel')]
    is_coat = np.zeros(len(me.polygons), bool)
    # body faces: raster each triangle in the body rect, count coat texels
    tris = [t for t in me.loop_triangles if src[t.polygon_index].value == 0]
    tuv = np.array([[uvt[l].uv[:] for l in t.loops] for t in tris], np.float32)
    x0, y0, x1, y1 = rp
    loc = (tuv * S - np.array([x0, y0], np.float32)) / np.array([x1 - x0, y1 - y0], np.float32)
    tid, bar = PT.raster(np.clip(loc, 0, 1), None, rp)
    cnt = np.zeros((len(tris), 2), np.int32)
    ok = tid >= 0
    np.add.at(cnt, (tid[ok], cm[ok].astype(np.int32)), 1)
    tri_coat = cnt[:, 1] >= 0.9 * (cnt[:, 0] + cnt[:, 1])
    poly_votes = {}
    for i, t in enumerate(tris):
        v = poly_votes.setdefault(t.polygon_index, [0, 0]); v[int(tri_coat[i])] += 1
    for pi, v in poly_votes.items():
        is_coat[pi] = v[0] == 0 and v[1] > 0
    for p in me.polygons:
        sv = src[p.index].value
        if sv >= 10 and fig.swatch_names[sv - 10] in coat_sw:
            is_coat[p.index] = True
    # texels of coat triangles -> neutral grey carrying the fold and weave detail
    tri_is = np.array([is_coat[t.polygon_index] for t in tris])
    body = tile[y0:y1, x0:x1]
    orig = body.copy()
    lin = body ** 2.2
    lum = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    sel = ok.copy(); sel[ok] = tri_is[tid[ok]]
    ref = np.median(lin[sel & cm], 0)
    ref_l = float(ref @ np.array([0.2126, 0.7152, 0.0722])) + 1e-4
    g = np.clip(lum / ref_l * 0.5, 0, 1) ** (1 / 2.2)
    body[sel] = g[sel][:, None]
    # texels the non-coat faces sample (with a one-texel margin for filtering) keep their own colours
    nc = [i for i in range(len(tris)) if not tri_is[i]]
    tid2, _ = PT.raster(np.clip(loc[nc], 0, 1), None, rp)
    keep = tid2 >= 0
    for _ in range(2):
        keep = keep | np.roll(keep, 1, 0) | np.roll(keep, -1, 0) | np.roll(keep, 1, 1) | np.roll(keep, -1, 1)
    body[keep] = orig[keep]
    tile[y0:y1, x0:x1] = body
    for n in coat_sw:
        r = fig.swatches[n]
        a0, b0, a1, b1 = [int(round(v * S)) for v in r]
        sw = tile[b0:b1, a0:a1] ** 2.2
        sl = sw @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        tile[b0:b1, a0:a1] = (np.clip(sl / ref_l * 0.5, 0, 1) ** (1 / 2.2))[..., None]
    factor = [float(c) / 0.5 for c in ref] + [1.0]
    return is_coat, factor


def coat_material(img, factor):
    m = matl.atlas_material('coat', img, uv='TILE')
    nt = m.node_tree
    bs = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    tx = [n for n in nt.nodes if n.type == 'TEX_IMAGE'][0]
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
    mx.inputs['Factor'].default_value = 1.0
    mx.inputs[7].default_value = factor
    nt.links.new(tx.outputs[0], mx.inputs[6]); nt.links.new(mx.outputs[2], bs.inputs['Base Color'])
    return m


# ----------------------------------------------------------------------------- main
def build(name):
    rbx.reset()
    fig = build_figure(name)
    sp = fig.spec; S = sp.get('tile', 1024)
    a = fig.arm
    garments = rest_garments(fig)
    props = make_props(fig)
    # painting uses the rest-pose mesh; pieces get their TILE uv
    tile = TP.paint_tile(fig, S)
    for o in garments:
        o.data.uv_layers[0].name = 'UVChannel_1'
        finish_keep(o, fig)
    prop_tile_uv(fig, props)
    # join everything into the skinned body
    bpy.ops.object.select_all(action='DESELECT')
    for o in garments + props:
        o.select_set(True)
    fig.mesh.select_set(True)
    bpy.context.view_layer.objects.active = fig.mesh
    bpy.ops.object.join()
    me = fig.mesh.data
    me.validate(verbose=False, clean_customdata=False)
    mats = []
    if sp.get('coat_material'):
        is_coat, factor = split_coat(fig, tile, S)
    img = PT.save_image_np(np.clip(tile, 0, 1), os.path.join(WORK, f'{name}_atlas.png'), f'{name}_atlas')
    body_m = matl.atlas_material(name, img, uv='TILE')
    me.materials.clear(); me.materials.append(body_m)
    for p in me.polygons:
        p.material_index = 0
    if sp.get('coat_material'):
        me.materials.append(coat_material(img, factor))
        for p in me.polygons:
            if is_coat[p.index]:
                p.material_index = 1
        fig.coat_factor = factor
    # armature modifier must point at the rig (join keeps it); remove the draping proxy
    for o in list(bpy.data.objects):
        if o.name.startswith('clip_'):
            pass
    # animations
    {'beethoven': anims_beethoven, 'umlauf': anims_umlauf, 'unger': lambda f: anims_singer(f, tug=True),
     'sontag': anims_singer, 'haizinger': anims_singer, 'seipelt': anims_singer,
     'schuppanzigh': anims_schuppanzigh}[name](fig)
    rbx.clear_pose(a)
    bpy.data.objects.remove(fig.proxy)
    if '--review' in ARGS:
        review_named(fig, name)
    tris = P.tri_count(fig.mesh)
    EX.finalize(fig.mesh, name + '_mesh')
    a.name = name; a.data.name = name + '_skeleton'
    export(fig, os.path.join(WORK, f'{name}_raw.glb'))
    meta = dict(name=name, triangles=tris, height=sp['height'], avatar=sp['avatar'], head=sp.get('head'), body=sp.get('body'),
                animations=[t.name for t in a.animation_data.nla_tracks],
                materials=[m.name for m in me.materials])
    if sp.get('coat_material'):
        meta['coat_factor_default'] = [round(x, 4) for x in fig.coat_factor]
    json.dump(meta, open(os.path.join(WORK, f'{name}_meta.json'), 'w'), indent=1)
    print('built', name, tris)


def finish_keep(o, fig):
    me = o.data
    a = me.attributes.get('src') or me.attributes.new('src', 'INT', 'FACE')
    sid = 10 + fig.swatch_names.index(o['swatch'])
    for p in me.polygons:
        a.data[p.index].value = sid
    FG.make_tile_uv(o, fig.swatches, fig.swatch_names)


def export(fig, path):
    a = fig.arm
    for o in bpy.data.objects:
        o.select_set(False)
    for tr in a.animation_data.nla_tracks:
        tr.mute = False
    a.select_set(True); fig.mesh.select_set(True)
    bpy.context.view_layer.objects.active = a
    bpy.context.scene.frame_set(0)
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
              export_texcoords=True, export_normals=True, export_yup=True,
              export_image_format='JPEG', export_jpeg_quality=88,
              export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True,
              export_frame_step=STEP, export_force_sampling=True, export_optimize_animation_size=True,
              export_morph=False, export_extras=False, export_def_bones=False, export_reset_pose_bones=True)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError as e:
        print('export option fallback', e)
        for key in ('export_reset_pose_bones', 'export_optimize_animation_size', 'export_jpeg_quality'):
            kw.pop(key, None)
        bpy.ops.export_scene.gltf(**kw)


def review_named(fig, name):
    """Still frames of each animation, flat and candle light, beside the 1.7 m bar."""
    a = fig.arm
    review.setup_scene(res=(1100, 1300))
    review.scale_bar(x=0.7)
    tracks = list(a.animation_data.nla_tracks)
    for tr in tracks:
        tr.mute = True
    for tr in tracks:
        tr.mute = False
        st = tr.strips[0]
        n = int(st.frame_end)
        for fr in sorted(set([0, n // 3, (2 * n) // 3])):
            bpy.context.scene.frame_set(fr)
            for lname in ('flat', 'candle'):
                if lname == 'candle' and fr != n // 3:
                    continue
                for v, d in (('front', (0, -1, 0.12)), ('q34', (-0.7, -0.75, 0.15))):
                    review.render_close(os.path.join(REV, f'{name}_{tr.name}_{fr:03d}_{lname}_{v}.png'), (0.15, -0.1, 1.0 if not fig.spec.get('seated') else 0.75),
                                        d, dist=3.4, lens=50, light=lname)
        tr.mute = True
    for tr in tracks:
        tr.mute = False
    bpy.context.scene.frame_set(0)


if __name__ == '__main__':
    names = [x for x in ARGS if not x.startswith('--')]
    names = names[0].split(',') if names else list(SPECS)
    for n in names:
        build(n)

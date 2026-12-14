"""Playing positions: places each instrument against the posed body and drives the arms to it."""
import math
from mathutils import Vector, Matrix
import rbx, poses as PS, instruments as IN


def bone_point(fig, bone, rest_pt):
    pb = rbx.pbone(fig.arm, bone)
    return fig.arm.matrix_world @ (pb.matrix @ pb.bone.matrix_local.inverted() @ Vector(rest_pt))


def mouth(fig):
    L = fig.L; k = fig.k
    e = (L['eyeL'] + L['eyeR']) / 2
    return bone_point(fig, 'Head', e + Vector((0, -0.018, -0.074)) * k)


def frame(origin, y_axis, z_axis):
    y = Vector(y_axis).normalized(); z = Vector(z_axis)
    z = (z - y * z.dot(y)).normalized(); x = y.cross(z)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = Vector(origin)
    return M


def align(la, lb, wa, wb, ln, wn):
    """Rigid transform taking local points la->wa, direction (lb-la)->(wb-wa), local normal ln -> about wn."""
    ld = (Vector(lb) - Vector(la)).normalized(); wd = (Vector(wb) - Vector(wa)).normalized()
    lnn = Vector(ln); lnn = (lnn - ld * lnn.dot(ld)).normalized()
    wnn = Vector(wn); wnn = (wnn - wd * wnn.dot(wd)).normalized()
    Lm = Matrix((ld, lnn, ld.cross(lnn))).transposed()
    Wm = Matrix((wd, wnn, wd.cross(wnn))).transposed()
    R = Wm @ Lm.inverted()
    M = R.to_4x4()
    M.translation = Vector(wa) - R @ Vector(la)
    return M


def place(obj, M):
    obj.data.transform(M)
    return obj


DEBUG = []


def hand_to(fig, side, wrist, pole, fingers=None, palm=None):
    rbx.arm_ik(fig.arm, side, wrist, pole, hand_forward=fingers, palm=palm)
    rbx.upd()
    got = rbx.head(fig.arm, f'{side} Hand')
    if (got - Vector(wrist)).length > 0.03:
        DEBUG.append((side, tuple(round(c, 3) for c in wrist), tuple(round(c, 3) for c in got)))


def lean(fig, deg):
    """Lean the trunk forward from the waist (both spine joints share it)."""
    rbx.rot_world(fig.arm, 'Spine', (1, 0, 0), deg * 0.6)
    rbx.rot_world(fig.arm, 'Spine1', (1, 0, 0), deg * 0.4)
    rbx.rot_world(fig.arm, 'Head', (1, 0, 0), -deg * 0.6)
    rbx.upd()


def _shoulders(fig):
    a = fig.arm
    return rbx.head(a, 'L UpperArm'), rbx.head(a, 'R UpperArm'), rbx.head(a, 'Neck')


# ----------------------------------------------------------------------------- strings
def bowed(fig, kind, phase='A'):
    """Violin/viola (seated, under the chin), cello (seated, between the knees), bass (standing)."""
    arm = fig.arm; k = fig.k
    if kind in ('cello', 'bass'):
        lean(fig, 12)
    inst, an = IN.fiddle(kind)
    bw, bl = IN.bow(kind)
    SL, SR, N = _shoulders(fig)
    if kind in ('violin', 'viola'):
        P0 = (N + SL) / 2 + Vector((0.01, -0.075, 0.0)) * k
        y = Vector((0.55, -0.82, 0.12)); z = Vector((-0.42, -0.05, 1))
        M = frame(P0, y, z)
        rbx.rot_world(arm, 'Head', (0, 0, 1), 18)
        rbx.rot_world(arm, 'Head', (0, 1, 0), -14)
        s = 0.1 if phase == 'A' else 0.52
        if kind == 'viola':
            s *= 0.98
        nh = M @ (an['neck_hand'] + Vector((0, -0.01, -0.035)))
        hand_to(fig, 'L', nh, SL + Vector((-0.1, -0.15, -0.45)), fingers=(M.to_3x3() @ Vector((0, 0.2, 1))), palm=None)
        C = M @ an['contact']
        zt = (M.to_3x3() @ Vector((0, 0, 1))).normalized(); yt = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
        right = zt.cross(yt).normalized()
        if right.x > 0:
            right = -right
        right = (right + Vector((0, 0, -0.18))).normalized()
    elif kind == 'cello':
        # no endpin in 1824: the cello is held between the calves, its bottom a hand's width off the floor
        rbx.rot_world(arm, 'L Thigh', (0, 0, 1), 14); rbx.rot_world(arm, 'R Thigh', (0, 0, 1), -14)
        kl = rbx.head(arm, 'L Calf'); kr = rbx.head(arm, 'R Calf')
        P0 = Vector(((kl.x + kr.x) / 2, (kl.y + kr.y) / 2 + 0.02 * k, 0.2))
        y = Vector((0.08, 0.3, 1)); z = Vector((-0.12, -1, 0.3))
        M = frame(P0, y, z)
        s = 0.12 if phase == 'A' else 0.5
        nh = M @ (an['neck_hand'] + Vector((0.01, -0.06, -0.03)))
        hand_to(fig, 'L', nh, SL + Vector((0.35, -0.1, -0.15)), fingers=Vector((-0.6, -0.3, 0.3)))
        C = M @ an['contact']
        right = Vector((-1, 0.15, -0.12)).normalized()
        rbx.rot_world(arm, 'Head', (0, 0, 1), 8)
    else:  # bass, standing
        P0 = Vector((0.12 * k, -0.36 * k, 0.24))   # short peg
        y = Vector((0.16, 0.3, 1)); z = Vector((-0.2, -1, 0.25))
        M = frame(P0, y, z)
        s = 0.12 if phase == 'A' else 0.46
        nh = M @ (an['neck_hand'] + Vector((0.03, -0.22, -0.05)))
        hand_to(fig, 'L', nh, SL + Vector((0.45, 0.1, -0.1)), fingers=Vector((-0.7, -0.4, 0.1)))
        C = M @ an['contact']
        right = Vector((-1, 0.2, -0.05)).normalized()
    place(inst, M)
    F = C + right * s
    up = (M.to_3x3() @ Vector((0, 0, 1))).normalized() if kind in ('violin', 'viola') else Vector((0, 0, 1))
    xa = (-right).normalized(); za = (up - xa * up.dot(xa)).normalized()
    wrist = F + right * 0.035 + za * 0.055
    pole = SR + Vector((-0.45, 0.1, -0.25)) if kind in ('violin', 'viola') else SR + Vector((-0.4, 0.2, -0.3))
    hand_to(fig, 'R', wrist, pole, fingers=(-right + za * 0.2 - Vector((0, 0.3, 0))).normalized())
    PS.grip(fig, 'R', 45); PS.grip(fig, 'L', 60)
    rbx.upd()
    # the bow sits in the hand as it landed and passes over the strings at the contact point
    p, d, n = palm_frame_simple(fig, 'R')
    frog = p + n * 0.012
    xa = (C + Vector((0, 0, 0.004)) - right * 0.3 - frog).normalized()
    za = (up - xa * up.dot(xa)).normalized(); ya = za.cross(xa)
    BM = Matrix((xa, ya, za)).transposed().to_4x4(); BM.translation = frog - xa * 0.02
    place(bw, BM)
    return [inst, bw]


# ----------------------------------------------------------------------------- winds
def wind(fig, kind):
    arm = fig.arm; k = fig.k
    SL, SR, N = _shoulders(fig)
    Mo = mouth(fig)
    fwd = Vector((0, -1, 0))
    if kind == 'flute':
        inst, an = IN.flute()
        M = align(an['mouth'], an['mouth'] + Vector((0, 1, 0)), Mo + Vector((0, -0.006, -0.008)),
                  Mo + Vector((-1, -0.25, -0.22)), Vector((0, 0, 1)), Vector((0, -0.3, 1)))
        rbx.rot_world(arm, 'Head', (0, 0, 1), 12)
        Mo = mouth(fig)
        M = align(an['mouth'], an['mouth'] + Vector((0, 1, 0)), Mo + Vector((0, -0.006, -0.008)),
                  Mo + Vector((-1, -0.25, -0.22)), Vector((0, 0, 1)), Vector((0, -0.3, 1)))
        lp = SL + Vector((-0.05, -0.3, -0.35)); rp = SR + Vector((-0.25, -0.05, -0.45))
    elif kind in ('oboe', 'clarinet'):
        inst, an = (IN.oboe() if kind == 'oboe' else IN.clarinet())
        M = align(an['mouth'], an['mouth'] + Vector((0, 1, 0)), Mo, Mo + Vector((0, -0.6, -0.8)), Vector((0, 0, 1)), Vector((0, -0.8, 0.6)))
        lp = SL + Vector((0.3, 0.1, -0.35)); rp = SR + Vector((-0.3, 0.1, -0.35))
    elif kind in ('bassoon', 'contrabassoon'):
        inst, an = (IN.bassoon() if kind == 'bassoon' else IN.contrabassoon())
        # held across the body: butt by the right thigh, the top leaning up past the left shoulder,
        # wing joint toward the player; slid along so the reed meets the lips
        u = Vector((0.42, -0.12, 1)) if kind == 'bassoon' else Vector((0.25, -0.15, 1))
        M = frame(Vector((0, 0, 0)), u, Vector((0, 1, 0)))
        M.translation = Mo - M.to_3x3() @ an['mouth']
        lp = SL + Vector((0.2, -0.1, -0.35)); rp = SR + Vector((-0.3, 0.0, -0.35))
    place(inst, M)
    lh = M @ (an['lh'] + Vector((0.02, 0, -0.03)))
    rh = M @ (an['rh'] + Vector((-0.02, 0, -0.03)))
    ax = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    hand_to(fig, 'L', lh, lp, fingers=(Vector((0, 0, 1)) - ax * 0.3 + Vector((-0.4, 0, 0))).normalized())
    hand_to(fig, 'R', rh, rp, fingers=(Vector((0, 0, 1)) - ax * 0.3 + Vector((0.4, 0, 0))).normalized())
    PS.grip(fig, 'L', 35); PS.grip(fig, 'R', 35)
    return [inst]


def brass(fig, kind):
    arm = fig.arm; k = fig.k
    SL, SR, N = _shoulders(fig)
    Mo = mouth(fig)
    if kind == 'horn':
        inst, an = IN.horn()
        hr = rbx.head(arm, 'R Thigh'); kr = rbx.head(arm, 'R Calf')
        # bell rim resting on the right thigh, opening back and to the right, right hand in the bell
        bell = hr * 0.45 + kr * 0.55 + Vector((-0.1 * k, 0.0, 0.1 * k))
        M = align(an['mouth'], an['bell'], Mo, bell, Vector((0, 0, 1)), Vector((1, 0.2, 0)))
        place(inst, M)
        lh = M @ an['lh']
        hand_to(fig, 'L', lh, SL + Vector((0.3, -0.1, -0.35)), fingers=Vector((-0.4, 0, 1)))
        hand_to(fig, 'R', M @ (an['bell'] + Vector((0, 0.06, 0))), SR + Vector((-0.4, 0.1, -0.2)), fingers=(M.to_3x3() @ Vector((0, 1, 0))))
    elif kind == 'trumpet':
        inst, an = IN.trumpet()
        M = align(an['mouth'], Vector((0, 1, 0)), Mo, Mo + Vector((0.0, -1, -0.15)), Vector((0, 0, -1)), Vector((0, 0, -1)))
        place(inst, M)
        hand_to(fig, 'R', M @ (an['rh'] + Vector((0, 0, -0.03))), SR + Vector((-0.3, 0, -0.4)), fingers=Vector((0.3, -0.2, 0.6)))
        hand_to(fig, 'L', M @ (an['lh'] + Vector((0, 0, -0.03))), SL + Vector((0.3, 0, -0.4)), fingers=Vector((-0.3, -0.2, 0.6)))
    else:  # trombone, standing
        inst, an = IN.trombone(kind[1] if isinstance(kind, tuple) else 'tenor')
        M = align(an['mouth'], Vector((0, 1, 0)), Mo, Mo + Vector((0.02, -1, -0.45)), Vector((0, 0, -1)), Vector((1, 0, 0.3)))
        place(inst, M)
        hand_to(fig, 'L', M @ (an['lh'] + Vector((0.03, 0, 0))), SL + Vector((0.3, 0.05, -0.4)), fingers=Vector((0, -0.4, 1)))
        hand_to(fig, 'R', M @ (an['rh'] + Vector((-0.03, 0, -0.02))), SR + Vector((-0.35, 0.1, -0.3)), fingers=Vector((0.2, -0.8, 0.4)))
    PS.grip(fig, 'L', 50); PS.grip(fig, 'R', 40)
    return [inst]


def percussion(fig, kind):
    arm = fig.arm; k = fig.k
    SL, SR, N = _shoulders(fig)
    out = []
    if kind == 'timpani':
        t = IN.timpani(); t.data.transform(Matrix.Translation((0, -0.55 * k, 0))); out.append(t)
        for side, x in (('L', 0.3), ('R', -0.3)):
            w = Vector((x * k, -0.38 * k, 0.98 * k))
            hand_to(fig, side, w, (SL if side == 'L' else SR) + Vector((0.3 if side == 'L' else -0.3, 0.2, -0.3)), fingers=Vector((0, -1, -0.3)))
            PS.grip(fig, side, 70)
            p, d, n = palm_frame_simple(fig, side)
            st = IN.stick('stick_' + side, 0.36, 0.02)
            st.data.transform(frame_x(p, (d + Vector((0, -0.4, -0.5))).normalized()))
            out.append(st)
    elif kind == 'triangle':
        tri = IN.triangle()
        hl = Vector((0.12 * k, -0.35 * k, 1.12 * k))
        hand_to(fig, 'L', hl, SL + Vector((0.3, 0.1, -0.3)), fingers=Vector((0, -0.3, 1)))
        tri.data.transform(Matrix.Translation(hl + Vector((-0.02, -0.06, -0.2))))
        out.append(tri)
        hand_to(fig, 'R', hl + Vector((-0.2, -0.02, -0.1)), SR + Vector((-0.3, 0.1, -0.3)), fingers=Vector((0.5, -0.5, 0.3)))
        PS.grip(fig, 'R', 60); PS.grip(fig, 'L', 50)
        p, d, n = palm_frame_simple(fig, 'R')
        b = IN.tube('beater', [p, p + (Vector((0.6, -0.4, 0.4))).normalized() * 0.2], 0.003, segs=4, swatch='metal')
        out.append(b)
    elif kind == 'cymbals':
        for side, x in (('L', 0.14), ('R', -0.14)):
            w = Vector((x * k, -0.38 * k, 1.05 * k))
            hand_to(fig, side, w, (SL if side == 'L' else SR) + Vector((0.4 if side == 'L' else -0.4, 0.1, -0.3)), fingers=Vector((0, -0.3, 1)))
            PS.grip(fig, side, 60)
            c = IN.cymbal('cymbal_' + side)
            nrm = Vector((-1 if side == 'L' else 1, 0, 0))
            c.data.transform(frame_z(w + Vector((-0.04 if side == 'L' else 0.04, -0.06, 0.04)), nrm))
            out.append(c)
    elif kind == 'bassdrum':
        d = IN.bass_drum(); c = Vector((0.0, -0.36 * k, 0.92 * k))
        d.data.transform(Matrix.Translation(c)); out.append(d)
        strap = IN.tube('strap', [c + Vector((0.18, 0.0, 0.28)), N + Vector((0.08, 0.02, 0.02)), N + Vector((-0.08, 0.02, 0.02)), c + Vector((-0.18, 0.0, 0.28))], 0.012, segs=4, swatch='leather')
        out.append(strap)
        wr = c + Vector((-0.32 * k, -0.02, 0.12))
        hand_to(fig, 'R', wr, SR + Vector((-0.4, 0.1, -0.2)), fingers=Vector((0.2, -0.5, 0.5)))
        PS.grip(fig, 'R', 70)
        p, dd, n = palm_frame_simple(fig, 'R')
        st = IN.stick('beater', 0.3, 0.045, swatch_ball='leather')
        st.data.transform(frame_x(p, (Vector((0.6, -0.3, -0.2))).normalized()))
        out.append(st)
        hand_to(fig, 'L', c + Vector((0.3 * k, -0.02, 0.18)), SL + Vector((0.4, 0.1, -0.2)), fingers=Vector((0, -0.6, -0.4)))
    return out


def palm_frame_simple(fig, side):
    a = fig.arm
    h = rbx.head(a, f'{side} Hand'); d = rbx.hand_dir(a, side); n = rbx.palm_normal(a, side)
    return h + d * 0.07 * fig.k, d, n


def frame_x(origin, xdir):
    x = Vector(xdir).normalized(); up = Vector((0, 0, 1)) if abs(x.z) < 0.9 else Vector((0, 1, 0))
    y = up.cross(x).normalized(); z = x.cross(y)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = Vector(origin)
    return M


def frame_z(origin, zdir):
    z = Vector(zdir).normalized(); up = Vector((0, 0, 1)) if abs(z.z) < 0.9 else Vector((0, 1, 0))
    x = up.cross(z).normalized(); y = z.cross(x)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = Vector(origin)
    return M


# ----------------------------------------------------------------------------- chorus and piano
def chorus_music(fig):
    """Both hands hold an open part at chest height, about 0.4 m in front of the eyes."""
    arm = fig.arm; k = fig.k
    SL, SR, N = _shoulders(fig)
    c = N + Vector((0, -0.33 * k, -0.2 * k))
    m = IN.music()
    m.data.transform(frame(c + Vector((0, 0, -0.16)), Vector((0, 0.45, 1)), Vector((0, -1, 0.45))) @ Matrix.Rotation(math.radians(-90), 4, 'X'))
    m.data.transform(Matrix.Identity(4))
    hand_to(fig, 'L', c + Vector((0.15 * k, 0.03, -0.12)), SL + Vector((0.35, 0.1, -0.35)), fingers=Vector((0.1, -0.3, 1)))
    hand_to(fig, 'R', c + Vector((-0.15 * k, 0.03, -0.12)), SR + Vector((-0.35, 0.1, -0.35)), fingers=Vector((-0.1, -0.3, 1)))
    PS.grip(fig, 'L', 25); PS.grip(fig, 'R', 25)
    rbx.rot_world(arm, 'Head', (1, 0, 0), 10)
    return [m]


def at_piano(fig, kb_y=-0.19, kb_z=0.735):
    arm = fig.arm; k = fig.k
    lean(fig, 14)
    SL, SR, N = _shoulders(fig)
    hand_to(fig, 'L', Vector((0.16, kb_y - 0.03, kb_z + 0.05)), SL + Vector((0.35, 0.2, -0.3)), fingers=Vector((0.05, -1, -0.5)))
    hand_to(fig, 'R', Vector((-0.2, kb_y - 0.03, kb_z + 0.05)), SR + Vector((-0.35, 0.2, -0.3)), fingers=Vector((-0.05, -1, -0.5)))
    PS.grip(fig, 'L', 30); PS.grip(fig, 'R', 30)
    rbx.rot_world(arm, 'Head', (1, 0, 0), 12)
    return []

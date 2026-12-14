"""Static poses for audience, players and chorus: Rocketbox motion-capture bases plus
world-space adjustments (waving arms, instruments)."""
import math
import numpy as np
from mathutils import Vector, Matrix
import rbx, posed

SEAT_H = 0.45


def move_root(arm, delta):
    pb = rbx.pbone(arm, 'Pelvis')
    pb.matrix = Matrix.Translation(Vector(delta)) @ pb.matrix
    rbx.upd()


def seated(fig, clip=None, frame=120, seat=SEAT_H):
    arm = fig.arm
    rbx.clear_pose(arm)
    clip = clip or ('m_sit_chair_idle_neutral_01' if fig.spec['sex'] == 'm' else 'f_sit_chair_idle_neutral_01')
    rbx.apply_clip(arm, clip, frame)
    settle_seat(fig, seat)


def seat_contact(fig):
    """Lowest point under the buttocks and thighs (posed), and the hip/knee positions."""
    co = posed.posed_points(fig, fig.proxy)
    W = fig.proxyW; import figure as FG
    ci = {c: FG.CAT_NAMES.index(c) for c in FG.CAT_NAMES}
    zr = fig.proxy_rest[:, 2]
    sel = ((W[:, ci['thigh']] + W[:, ci['torso']]) > 0.5) & (zr < fig.L['hip_z'] + 0.02) & (zr > fig.L['knee_z'] + 0.08)
    return co[sel][:, 2].min()


def settle_seat(fig, seat=SEAT_H):
    arm = fig.arm; k = fig.k
    z = seat_contact(fig)
    move_root(arm, (0, 0, seat + 0.005 - z))
    # feet flat on the floor, knees forward
    for s in ('L', 'R'):
        a = rbx.head(arm, f'{s} Foot')
        kn = rbx.head(arm, f'{s} Calf')
        rest_ank = fig.L['ankle_z']
        tgt = Vector((a.x, a.y - 0.02, rest_ank))
        rbx.leg_ik(arm, s, tgt, kn + Vector((0, -0.5, 0.1)))
        # foot level
        toe = rbx.head(arm, f'{s} Toe0'); f = rbx.head(arm, f'{s} Foot')
        d = toe - f
        want = Vector((d.x, d.y, -(fig.L['ankle_z'] - 0.01)))
        rbx.aim(arm, f'{s} Foot', want, child=f'{s} Toe0')
    # origin: on the floor below the front edge of the seat
    hl = rbx.head(arm, 'L Thigh'); hr = rbx.head(arm, 'R Thigh')
    kl = rbx.head(arm, 'L Calf'); kr = rbx.head(arm, 'R Calf')
    yh = (hl.y + hr.y) / 2; yk = (kl.y + kr.y) / 2
    front = yh + 0.7 * (yk - yh)
    xc = (hl.x + hr.x) / 2
    move_root(arm, (-xc, -front, 0))
    fig.seat_front = 0.0


def standing(fig, clip=None, frame=60):
    arm = fig.arm
    rbx.clear_pose(arm)
    clip = clip or ('m_idle_neutral_01' if fig.spec['sex'] == 'm' else 'f_idle_neutral_01')
    rbx.apply_clip(arm, clip, frame)
    ground(fig)


def ground(fig):
    arm = fig.arm
    a = rbx.head(arm, 'L Foot'); b = rbx.head(arm, 'R Foot')
    lowest = min(a.z, b.z)
    move_root(arm, (-(a.x + b.x) / 2, -(a.y + b.y) / 2, fig.L['ankle_z'] - lowest))


def wave(fig, phase, side='R', high=True):
    """One arm raised high; phase 'A' out to the side, 'B' swung in over the head."""
    arm = fig.arm; k = fig.k
    sx = -1 if side == 'R' else 1
    sh = rbx.head(arm, f'{side} UpperArm')
    if phase == 'A':
        tgt = sh + Vector((sx * 0.26, -0.06, 0.56)) * k
    else:
        tgt = sh + Vector((sx * (0.0 if fig.spec['sex'] == 'm' else 0.08), -0.1, 0.6)) * k
    pole = sh + Vector((sx * 0.6, 0.3, -0.1))
    rbx.arm_ik(arm, side, tgt, pole)
    fwd = (tgt - rbx.head(arm, f'{side} Forearm')).normalized()
    rbx.aim(arm, f'{side} Hand', fwd + Vector((sx * (0.25 if phase == 'A' else -0.3), 0, 0)), child=f'{side} Finger2',
            up_fn=lambda: rbx.palm_normal(arm, side), target_up=Vector((0, -1, 0)))
    rbx.rot_world(arm, 'Head', (1, 0, 0), -8)


def grip(fig, side, amount=55):
    rbx.curl_fingers(fig.arm, side, amount, thumb_deg=20)

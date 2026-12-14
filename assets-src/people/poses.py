"""The poses, as limb directions (see pose.py). Standing poses are in the figure frame: +X the figure's left, -Y
forward, +Z up. Lying and reclining poses first turn the whole body ('turns_first' on the Pelvis), and their
directions are then in the world: noted on each.

Keys besides the bone moves: seat (the figure sits on a box the cloth may rest on: True or (width, depth)), back (a
wall behind the back, for sitting against a tree), mantle (False: worn mantle taken off), props (things held or by
the figure: palm, bowl, mantle_ground, table, cushion), origin ('ground': between the feet; 'seat': on the seat top;
'pelvis': on the surface the body lies on), note (one line for the manifest)."""


def arms_down(l=(0.16, 0.02, -1), lf=(0.05, -0.14, -1), r=None, rf=None):
    r = r or (-l[0], l[1], l[2])
    rf = rf or (-lf[0], lf[1], lf[2])
    return [('L UpperArm', l), ('L Forearm', lf), ('L Hand', lf), ('R UpperArm', r), ('R Forearm', rf), ('R Hand', rf)]


def arms(l, lf, r, rf, lh=None, rh=None):
    return [('L UpperArm', l), ('L Forearm', lf), ('L Hand', lh or lf), ('R UpperArm', r), ('R Forearm', rf), ('R Hand', rh or rf)]


def legs(lt, lc, lfoot, rt=None, rc=None, rfoot=None):
    m = lambda v: (-v[0], v[1], v[2])
    return [('L Thigh', lt), ('L Calf', lc), ('L Foot', lfoot),
            ('R Thigh', rt or m(lt)), ('R Calf', rc or m(lc)), ('R Foot', rfoot or m(lfoot))]


def spine(*dirs):
    names = ['Spine', 'Spine1', 'Spine2', 'Neck']
    return [(n, d) for n, d in zip(names, dirs)]


STAND_LEGS = legs((0.06, -0.02, -1), (0.0, 0.03, -1), (0.12, -0.75, -0.55))
SIT_LEGS = legs((0.12, -1, 0.02), (0.03, 0.08, -1), (0.12, -0.8, -0.55))
KNEEL_LEGS = legs((0.1, -0.05, -1), (0.0, 1, -0.06), (0.0, 0.25, -1))       # upright on the knees, toes tucked
HEELS_LEGS = legs((0.13, -1, -0.32), (0.0, 1, -0.12), (0.0, 0.9, -0.3))     # sitting back on the heels

STAND = arms_down() + STAND_LEGS

POSES = {
    # Base poses the clothes are made in.
    'stand': dict(aims=arms_down(), note='standing, arms at the sides'),
    'dress': dict(aims=arms_down(l=(0.62, 0.0, -1), lf=(0.62, -0.05, -1))),

    # Galilee: in the boat.
    'sit_thwart': dict(aims=SIT_LEGS + arms((0.12, -0.3, -1), (0.0, -1, -0.3), (-0.12, -0.3, -1), (0.0, -1, -0.3)),
                       seat=True, origin='seat', note='seated on a thwart, hands on the knees'),
    'sit_work': dict(aims=SIT_LEGS + arms((0.12, -0.3, -1), (0.0, -1, -0.3), (-0.12, -0.3, -1), (0.0, -1, -0.3)),
                     seat=True, origin='seat', mantle=False, note='seated on a thwart, mantle off'),
    'grip_gunwale': dict(aims=spine((0, 0, 1), (0.22, -0.1, 1), (0.25, -0.15, 1)) + SIT_LEGS +
                         arms((0.85, -0.15, -0.5), (0.7, -0.2, -0.7), (0.35, -0.75, -0.45), (0.95, -0.25, -0.2)),
                         turns=[('Head', (0, 1, 0), 12), ('Head', (1, 0, 0), -10)], seat=True, origin='seat',
                         note='seated, leaning and gripping the gunwale on his left with both hands'),
    'bail': dict(aims=spine((0, -0.35, 1), (0, -0.8, 1), (0, -0.9, 0.6)) + SIT_LEGS +
                 arms((0.05, -0.35, -1), (-0.05, -1, -0.15), (-0.25, -0.45, -1), (-0.1, -0.7, -0.7)),
                 seat=True, origin='seat', props=['bowl'], mantle=False, note='seated, bent over, scooping water with a wooden bowl; mantle off'),
    'haul_sail': dict(aims=spine((0, 0.08, 1), (0, 0.18, 1)) +
                      legs((0.16, -0.16, -1), (0.0, 0.05, -1), (0.12, -0.75, -0.55), (-0.12, 0.2, -1), (0.0, 0.25, -1), (-0.1, -0.7, -0.6)) +
                      arms((0.12, -0.5, 0.9), (0.04, -0.25, 1), (-0.14, -0.65, 0.5), (-0.05, -0.55, 0.85)),
                      turns=[('Head', (1, 0, 0), 14)], mantle=False, note='standing, hauling on a halyard with both hands overhead; mantle off'),
    'helmsman': dict(aims=STAND_LEGS + arms((0.05, -0.4, -0.9), (-0.55, -0.82, -0.1), (-0.3, -0.25, -0.95), (-0.35, -0.85, -0.25)),
                     turns=[('Head', (0, 0, 1), 15)], mantle=False, note='standing at the stern, both hands on the steering oar loom at his right; mantle off'),
    'cower': dict(aims=spine((0, -0.3, 0.95), (0, -0.5, 0.86), (0, -0.6, 0.8), (0, -0.55, 0.83)) + HEELS_LEGS +
                  arms((0.3, -0.85, -0.2), (-0.55, -0.45, 0.7), (-0.3, -0.85, -0.2), (0.55, -0.45, 0.7)),
                  turns=[('Head', (1, 0, 0), 25)], note='kneeling, hunched forward in fear, forearms up before the face'),
    'kneel': dict(aims=KNEEL_LEGS + arms((0.12, -0.15, -1), (-0.55, -0.8, -0.1), (-0.12, -0.15, -1), (0.55, -0.8, -0.1)),
                  note='kneeling upright, hands together'),

    # Jerusalem.
    'watch': dict(aims=arms((0.1, -0.15, -1), (-0.6, -0.75, -0.1), (-0.1, -0.15, -1), (0.6, -0.75, -0.1)),
                  turns=[('Head', (1, 0, 0), 8)], note='standing still, hands clasped in front, watching'),
    'palm_raised': dict(aims=arms_down() + [('R UpperArm', (-0.3, -0.3, 0.9)), ('R Forearm', (-0.12, -0.15, 1)), ('R Hand', (-0.05, -0.1, 1))],
                        turns=[('Head', (1, 0, 0), -6)], props=['palm'], note='standing, a palm branch raised in the right hand'),
    'spread_mantle': dict(aims=spine((0, -0.75, 0.65), (0, -0.85, 0.45), (0, -0.9, 0.3)) +
                          legs((0.1, 0.12, -1), (0.0, 0.25, -1), (0.12, -0.8, -0.55)) +
                          arms((0.25, -0.35, -1), (0.15, -0.6, -0.8), (-0.25, -0.35, -1), (-0.15, -0.6, -0.8)),
                          turns=[('Head', (1, 0, 0), -20)], mantle=False, props=['mantle_ground'],
                          note='bent over, laying his mantle on the road'),
    'money_changer': dict(aims=SIT_LEGS + arms((0.25, -0.55, -0.8), (-0.25, -1, 0.05), (-0.25, -0.55, -0.8), (0.3, -1, 0.05)),
                          turns=[('Head', (1, 0, 0), 12)], seat=(0.5, 0.36), origin='seat', props=['table'],
                          note='seated on a stool at his table, hands on the table top'),
    'carry_front': dict(aims=arms((0.28, 0.12, -1), (0.12, 0.15, -1), (-0.28, 0.12, -1), (-0.12, 0.15, -1)),
                        note='walking ahead, carrying the bier by its poles behind him'),
    'carry_back': dict(aims=arms((0.26, -0.25, -1), (0.12, -0.55, -0.85), (-0.26, -0.25, -1), (-0.12, -0.55, -0.85)),
                       turns=[('Head', (1, 0, 0), 10)], note='walking behind, carrying the bier by its poles in front'),
    # On the left side, propped on the left elbow: body along +X (head end), facing -Y. World directions.
    'recline': dict(turns_first=[('Pelvis', (0, 1, 0), 90)],
                    aims=spine((0.85, 0, 0.5), (0.75, -0.05, 0.65), (0.65, -0.1, 0.75), (0.5, -0.1, 0.85)) +
                    legs((-0.75, -0.55, -0.15), (-0.55, 0.83, -0.05), (-0.6, -0.4, -0.5), (-0.8, -0.35, 0.05), (-0.6, 0.8, -0.02), (-0.6, -0.4, -0.5)) +
                    arms((0.05, -0.3, -1), (0.5, -0.86, 0.0), (0.25, -0.55, -0.55), (0.55, -0.83, 0.02)),
                    origin='pelvis', note='reclining at the meal on his left side, propped on the left elbow, head towards +X'),
    # On the back, head towards +Y. World directions.
    'asleep_lying': dict(turns_first=[('Pelvis', (1, 0, 0), -90)],
                         aims=spine((0, 1, 0.02), (0, 1, 0.03), (0, 1, 0.06), (0, 1, 0.12)) +
                         legs((0.12, -1, 0.02), (0.06, -1, 0.0), (0.2, -0.45, 0.9)) +
                         arms((0.25, -1, -0.15), (0.2, -0.95, 0.25), (-0.25, -1, -0.15), (-0.3, -0.7, 0.6)),
                         turns=[('Head', (0, 1, 0), 20)], origin='pelvis', eyes_closed=True, blanket=dict(axis=(0, 1, 0), along=1.3, shift=-0.2),
                         note='asleep on his back on the ground, head towards +Y, his mantle over him'),
    'asleep_tree': dict(aims=spine((0, 0.4, 1), (0, 0.28, 1), (0, 0.1, 1), (0.1, -0.2, 1)) +
                        legs((0.14, -1, 0.04), (0.12, -1, -0.03), (0.18, -0.35, 0.9), (-0.1, -0.8, 0.58), (-0.05, 0.55, -1), (-0.1, -0.6, -0.8)) +
                        arms((0.15, -0.2, -1), (-0.3, -0.95, -0.05), (-0.18, -0.1, -1), (0.1, -0.8, -0.6)),
                        turns=[('Head', (0, 1, 0), -22), ('Head', (1, 0, 0), 22)], back=True, eyes_closed=True,
                        note='asleep sitting on the ground, his back against a tree, head fallen to one side'),

    # Jesus.
    'asleep_stern': dict(turns_first=[('Pelvis', (0, 1, 0), 90)],
                         aims=spine((1, -0.45, 0.02), (1, -0.62, 0.03), (1, -0.72, 0.05), (1, -0.85, 0.1)) +
                         legs((0.45, -0.89, -0.04), (-0.75, 0.66, -0.04), (-0.9, -0.3, -0.3), (0.4, -0.92, 0.1), (-0.72, 0.69, 0.08), (-0.9, -0.3, -0.2)) +
                         arms((0.1, -1, -0.15), (0.45, -0.88, 0.1), (-0.85, -0.45, 0.1), (0.2, -0.9, -0.35)),
                         origin='pelvis', props=['cushion'], eyes_closed=True, blanket=dict(axis=(1, 0, 0), along=1.0, shift=0.0),
                         note='asleep on his left side in the stern, knees drawn up, head on the leather cushion, his mantle over him'),
    'calm_storm': dict(aims=legs((0.12, -0.1, -1), (0.0, 0.05, -1), (0.12, -0.75, -0.55), (-0.1, 0.12, -1), (0.0, 0.15, -1), (-0.12, -0.75, -0.55)) +
                       arms((0.16, 0.02, -1), (0.05, -0.14, -1), (-0.4, -0.85, 0.22), (-0.22, -0.9, 0.32), rh=(-0.1, -0.88, 0.48)),
                       note='standing in the boat, right arm stretched out towards the wind and the sea; meant to be seen from behind or the side'),
    'on_donkey': dict(aims=legs((0.55, -0.62, -0.45), (0.12, 0.1, -1), (0.12, -0.7, -0.65)) +
                      arms((0.12, -0.3, -1), (0.05, -0.92, -0.35), (-0.12, -0.3, -1), (-0.05, -0.92, -0.35)),
                      mount='donkey', redrape=True, note='astride the donkey on the garments laid over it, hands forward on its neck'),
    'pray': dict(aims=KNEEL_LEGS + arms((0.45, -0.38, 0.28), (0.25, -0.35, 1), (-0.45, -0.38, 0.28), (-0.25, -0.35, 1)),
                 turns=[('Head', (1, 0, 0), -14)], note='kneeling in prayer, both hands raised, palms up'),
}

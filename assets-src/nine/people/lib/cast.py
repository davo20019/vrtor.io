"""The people of 1824: a deterministic pool of distinct identities built from Rocketbox heads on two body donors,
with ages, hair of the period, heights, girths, skins and clothes varied so that no two neighbours match."""
import random
import face as FC

# usable adult heads (clean-shaven, Central European looks; bearded, veiled and others left out) and a rough age for each
MALE_HEADS = {
    'Male_Adult_01': 28, 'Male_Adult_02': 30, 'Male_Adult_07': 32,     'Male_Adult_11': 27, 'Male_Adult_16': 24, 'Male_Adult_20': 29, 'Business_Male_06': 31,     'Business_Male_01': 42, 'Business_Male_03': 38, 'Male_Adult_08': 44, 'Male_Adult_13': 40, 'Male_Adult_14': 46,
    'Male_Adult_03': 58, 'Business_Male_04': 62, 'Business_Male_07': 60,
}
FEMALE_HEADS = {
    'Female_Adult_13': 22, 'Female_Adult_08': 28, 'Female_Adult_01': 30, 'Female_Adult_04': 27,
    'Female_Adult_05': 34, 'Female_Adult_07': 26, 'Female_Adult_09': 36,     'Female_Adult_14': 40, 'Female_Adult_15': 32, 'Female_Adult_17': 38, 'Female_Adult_02': 45,
    'Business_Female_02': 33, 'Business_Female_03': 42, 'Business_Female_04': 48,
}
MALE_BODIES = ['Business_Male_06', 'Male_Adult_08']
FEMALE_BODY = 'Female_Adult_03'

BLACK = (0.035, 0.035, 0.04); NAVY = (0.05, 0.07, 0.18); BROWN = (0.2, 0.12, 0.065); GREEN = (0.06, 0.12, 0.08)
DARKBLUE = (0.07, 0.09, 0.15); CLARET = (0.3, 0.06, 0.08); OLIVE = (0.17, 0.16, 0.09)
WHITE = (0.93, 0.92, 0.88); CREAM = (0.9, 0.86, 0.74); BUFF = (0.78, 0.68, 0.5); VBLACK = (0.06, 0.06, 0.065)
YELLOW = (0.85, 0.74, 0.42); GLOVE = (0.93, 0.91, 0.85)
GILT = (0.82, 0.64, 0.3)

HAIR_COL = [(0.05, 0.04, 0.03), (0.1, 0.068, 0.045), (0.16, 0.1, 0.06), (0.24, 0.15, 0.085), (0.34, 0.2, 0.1),
            (0.46, 0.33, 0.18), (0.13, 0.09, 0.06)]


def _pick(r, items, weights):
    return r.choices(items, weights=weights, k=1)[0]


def man(i, role='player', seed=0):
    """role: player (evening dress for the orchestra), chorus, audience."""
    r = random.Random(1000 + i * 7919 + seed)
    heads = list(MALE_HEADS)
    head = heads[(i * 7 + seed) % len(heads)]
    age = MALE_HEADS[head] + r.randint(-4, 6)
    old = age >= 52; mid = 38 <= age < 52
    if old:
        style = _pick(r, ['bald', 'queue', 'swept', 'crop', 'wig'], [4, 3, 2, 1, 1 if role == 'audience' else 0.3])
    elif mid:
        style = _pick(r, ['crop', 'swept', 'long', 'bald'], [3, 3, 1.5, 1.5])
    else:
        style = _pick(r, ['crop', 'swept', 'long'], [4, 3, 2])
    col = r.choice(HAIR_COL)
    grey = 0.0
    if old:
        grey = r.uniform(0.55, 0.9)
    elif mid:
        grey = r.uniform(0.1, 0.4)
    hair = dict(style=style, color=col, grey=grey)
    if style in ('queue', 'wig') and (old and r.random() < 0.6 or style == 'wig'):
        hair['powder'] = True
    if style in ('crop', 'swept', 'long', 'bald') and r.random() < 0.6:
        hair['whiskers'] = r.uniform(0.3, 0.7)
    coat = _pick(r, [BLACK, NAVY, BROWN, GREEN, DARKBLUE, OLIVE, CLARET], [7, 2.5, 1.5, 1.5, 1, 0.6 if role == 'audience' else 0.2,
                                                                          0.6 if role == 'audience' else 0])
    buttons = GILT if coat in (NAVY, GREEN, CLARET) and r.random() < 0.7 else tuple(c * 1.6 for c in coat)
    wc = _pick(r, [WHITE, CREAM, BUFF, VBLACK, YELLOW], [5, 2, 1, 1.5 if old else 0.8, 0.5 if role == 'audience' else 0])
    if old and r.random() < 0.6 or (role == 'player' and r.random() < 0.15):
        legs = dict(kind='breeches', color=_pick(r, [BLACK, VBLACK, BUFF], [3, 1, 1]),
                    stockings=_pick(r, [(0.88, 0.87, 0.83), (0.07, 0.07, 0.07)], [1, 1]))
    else:
        legs = dict(kind='pantaloons', color=_pick(r, [BLACK, (0.24, 0.24, 0.25), (0.13, 0.12, 0.12), BUFF, (0.82, 0.8, 0.74)],
                                                   [5, 1.5, 1.5, 0.8 if role == 'audience' else 0.2, 0.5 if role == 'audience' else 0]))
    tint = (1.0 + r.uniform(-0.03, 0.05), 0.97 + r.uniform(-0.03, 0.02), 0.94 + r.uniform(-0.04, 0.02))
    if old:
        tint = (tint[0] * 1.02, tint[1] * 0.97, tint[2] * 0.95)
    return dict(id=f'm{i}', sex='m', body=MALE_BODIES[(i // 2) % 2] if r.random() < 0.85 else MALE_BODIES[0], head=head, age=age,
                height=round(r.uniform(1.60, 1.72), 3), girth=round(r.uniform(0.96, 1.1) + (0.04 if mid or old else 0), 3),
                belly=round(r.uniform(0.0, 0.02) + (0.015 if old else 0), 3),
                hair=hair, coat=dict(color=coat, buttons=buttons), waistcoat=wc, legs=legs,
                neckcloth=_pick(r, ['knot', 'bow', 'ends'], [3, 2, 1.5]), points=r.uniform(0.6, 1.1),
                skin=dict(tint=tint, sat=r.uniform(0.8, 0.9)),
                face=FC.random_bumps(2000 + i * 31 + seed, amount=1.0, age=min(1.0, age / 70)), seed=i * 37 + seed)


DRESS_EVENING = [(0.93, 0.91, 0.85), (0.72, 0.8, 0.9), (0.92, 0.74, 0.74), (0.88, 0.8, 0.52), (0.72, 0.64, 0.8),
                 (0.55, 0.08, 0.12), (0.12, 0.2, 0.16), (0.16, 0.13, 0.12), (0.85, 0.85, 0.8)]
TRIM = [(0.95, 0.94, 0.9), (0.85, 0.7, 0.35)]


def woman(i, role='audience', seed=0, seated=True):
    r = random.Random(5000 + i * 104729 + seed)
    heads = list(FEMALE_HEADS)
    head = heads[(i * 5 + seed) % len(heads)]
    age = FEMALE_HEADS[head] + r.randint(-3, 5)
    dc = r.choice(DRESS_EVENING[:7] if age < 40 else DRESS_EVENING[3:])
    dark = sum(dc) < 1.0
    hw = dict(kind='none')
    if role == 'audience':
        if age >= 38:
            hw = r.choice([dict(kind='turban', color=(0.94, 0.92, 0.86), stripe=(0.85, 0.68, 0.3)),
                           dict(kind='cap', color=(0.95, 0.94, 0.9)),
                           dict(kind='toque', color=(0.06, 0.05, 0.06), feather=(0.95, 0.95, 0.93), feathers=1)])
        elif not seated:
            hw = r.choice([dict(kind='bonnet', color=(0.82, 0.72, 0.48)), dict(kind='bonnet', color=(0.18, 0.14, 0.12)),
                           dict(kind='cap', color=(0.95, 0.94, 0.9))])
        elif r.random() < 0.45:
            hw = r.choice([dict(kind='beret', color=(0.5, 0.06, 0.1), feather=(0.96, 0.96, 0.94), feathers=3),
                           dict(kind='turban', color=(0.9, 0.88, 0.82), stripe=(0.6, 0.12, 0.12))])
    elif role == 'chorus' and age >= 34:
        hw = dict(kind='cap', color=(0.95, 0.94, 0.9))
    evening = role == 'audience' and seated or role == 'chorus' and r.random() < 0.5
    dress = dict(color=dc, trim=dc if dark or r.random() < 0.4 else r.choice(TRIM),
                 band=tuple(c * 0.85 for c in dc), hem=r.choice(['rouleaux', 'flounce', 'band', 'vandyke']), sheen=0.05)
    if not evening:
        dress.update(sleeves='long', neckline='high')
    hcol = r.choice(HAIR_COL)
    hair = dict(style='dressed', color=hcol, grey=r.uniform(0.2, 0.5) if age > 44 else 0.0,
                knot=r.choice(['knot', 'apollo', 'knot']), ringlets=True, n_ringlets=r.choice([2, 3, 3, 4]),
                ringlet_len=r.uniform(0.035, 0.06))
    sp = dict(id=f'f{i}', sex='f', body=FEMALE_BODY, head=head, age=age, height=round(r.uniform(1.5, 1.6), 3),
              hair=hair, dress=dress, gloves=GLOVE if evening else None, headwear=hw,
              skin=dict(tint=(1.0 + r.uniform(-0.02, 0.04), 0.97 + r.uniform(-0.02, 0.02), 0.95 + r.uniform(-0.03, 0.02)),
                        sat=r.uniform(0.8, 0.9)),
              face=FC.random_bumps(7000 + i * 13 + seed, amount=0.6, age=min(1.0, age / 70)), seed=i * 41 + seed + 3)
    if evening and r.random() < 0.5:
        sp['necklace'] = r.choice([(0.95, 0.93, 0.88), (0.9, 0.75, 0.4)])
    if role == 'audience' and (not evening or r.random() < 0.3):
        sp['shawl'] = dict(color=r.choice([(0.62, 0.12, 0.12), (0.93, 0.91, 0.85), (0.2, 0.28, 0.4), (0.16, 0.3, 0.18), (0.86, 0.82, 0.72)]),
                           border=r.choice([(0.15, 0.1, 0.06), (0.6, 0.45, 0.2), (0.65, 0.2, 0.12)]))
    if sp['gloves'] is None:
        del sp['gloves']
    return sp


def boy(i, seed=0):
    r = random.Random(9000 + i * 17 + seed)
    head = ['Male_Child_01', 'Female_Child_01', 'Male_Child_01'][i % 3]
    col = r.choice([(0.12, 0.16, 0.3), (0.2, 0.13, 0.07), (0.1, 0.18, 0.12)])
    return dict(id=f'b{i}', sex='m', body='Male_Child_01', head=head, age=11, height=round(1.36 + 0.05 * i, 3),
                hair=dict(style='boy', color=r.choice(HAIR_COL[1:6])),
                coat=dict(color=col, buttons=GILT, closed=True), waistcoat=col, legs=dict(kind='pantaloons', color=col),
                cravat=False, collar=False, boy=True, skin=dict(tint=(1.02, 0.98, 0.96), sat=0.88),
                face=FC.random_bumps(9100 + i, amount=0.4, age=0.1), seed=900 + i * 7 + seed)

"""Instruments of the Kaerntnertor orchestra in 1824, built from published sizes.
Local frames: strings have the end button at the origin, +Y toward the scroll, +Z out of the top plate.
Winds have the mouthpiece at the origin and the bore along +Y.
Sizes: violin body 356 mm (Stradivari pattern), viola 400 mm, cello body 750 mm, Viennese double bass
body about 1.1 m; flute about 0.62 m; oboe 0.57 m; clarinet 0.66 m; bassoon 1.3 m; contrabassoon
1.62 m tall (Met 500880, J. T. Uhlmann, Vienna 1825-33); natural horn hoop about 0.32 m, bell 0.28 m;
natural trumpet in D about 0.7 m folded once; tenor trombone about 1.1 m; timpani 0.56 and 0.6 m heads;
grand piano 2.35 m long (Graf/Streicher pattern, 1820s)."""
import bpy, bmesh, math
from mathutils import Vector, Matrix
import pieces as P

VIOLIN_W = [(0.0, 0.03), (0.04, 0.075), (0.1, 0.097), (0.2, 0.104), (0.32, 0.096), (0.42, 0.074), (0.48, 0.058),
            (0.53, 0.055), (0.6, 0.064), (0.7, 0.08), (0.8, 0.084), (0.9, 0.072), (0.96, 0.048), (1.0, 0.012)]
BASS_W = [(0.0, 0.03), (0.04, 0.075), (0.1, 0.097), (0.2, 0.104), (0.32, 0.096), (0.42, 0.074), (0.5, 0.06),
          (0.56, 0.058), (0.64, 0.066), (0.74, 0.07), (0.84, 0.058), (0.93, 0.035), (1.0, 0.012)]


def _wf(tbl, t):
    for i in range(len(tbl) - 1):
        a, b = tbl[i], tbl[i + 1]
        if a[0] <= t <= b[0]:
            f = (t - a[0]) / (b[0] - a[0])
            f = f * f * (3 - 2 * f)
            return a[1] + (b[1] - a[1]) * f
    return tbl[-1][1]


def fiddle_body(name, L, wscale, rib, arch, tbl=VIOLIN_W, nt=16, swatch='wood'):
    """Closed body: outline from the width table, ribs of height rib, plates arched by arch."""
    sec = [(1.0, 0.0), (0.85, 0.6), (0.45, 1.0), (0.0, 1.12), (-0.45, 1.0), (-0.85, 0.6), (-1.0, 0.0),
           (-0.85, -0.6), (-0.45, -1.0), (0.0, -1.1), (0.45, -1.0), (0.85, -0.6)]
    rows = []
    for i in range(nt + 1):
        t = i / nt
        w = max(_wf(tbl, t) * wscale, 0.002)
        row = []
        for (sx, sz) in sec:
            hz = rib / 2 + arch * max(0.0, abs(sz) - 0.6) / 0.52 * (1 - (2 * t - 1) ** 4)
            row.append(Vector((sx * w, t * L, sz / max(abs(sz), 1e-6) * min(abs(sz), 1.0) * hz if sz else 0.0)))
        rows.append(row)
    o = P.grid_surface(name, rows, closed_u=True, swatch=swatch, flip=True)
    return o


def box(name, c, size, swatch, m=None):
    sx, sy, sz = [s / 2 for s in size]
    v = [Vector((x, y, z)) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    uv = [[(0, 0), (1, 0), (1, 1), (0, 1)]] * 6
    o = P.make_mesh(name, v, f, uv, swatch, smooth=False)
    if m is not None:
        o.data.transform(m)
    o.data.transform(Matrix.Translation(Vector(c)))
    return o


def tube(name, pts, r, segs=6, swatch='brass', radii=None, closed=False):
    """Sweep a circle along a polyline."""
    pts = [Vector(p) for p in pts]
    rows = []
    n = len(pts)
    prev_x = None
    for i, p in enumerate(pts):
        if closed:
            t = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        else:
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        x = t.cross(up).normalized()
        if prev_x is not None and x.dot(prev_x) < 0:
            x = -x
        prev_x = x
        y = t.cross(x)
        rr = radii[i] if radii else r
        rows.append([p + (x * math.cos(2 * math.pi * j / segs) + y * math.sin(2 * math.pi * j / segs)) * rr for j in range(segs)])
    if closed:
        rows.append(rows[0])
    return P.grid_surface(name, rows, closed_u=True, swatch=swatch, flip=True)


PROP_SW = ['wood', 'wood_dark', 'brass', 'metal', 'ebony', 'ivory', 'drumhead', 'paper', 'veneer', 'gold', 'leather', 'chair']


def tag(o):
    """Store the swatch per face so it survives joins."""
    me = o.data
    if 'psw' in me.attributes:
        return o
    a = me.attributes.new('psw', 'INT', 'FACE')
    i = PROP_SW.index(o.get('swatch', 'wood'))
    for p in me.polygons:
        a.data[p.index].value = i
    return o


def prop_uv(o, rects):
    """Write the atlas UV layer 'TILE' from each face's swatch rect and its local UV."""
    tag(o)
    me = o.data
    if 'TILE' not in me.uv_layers:
        me.uv_layers.new(name='TILE')
    src = me.uv_layers[0].data if me.uv_layers[0].name != 'TILE' else me.uv_layers[1].data
    dst = me.uv_layers['TILE'].data
    a = me.attributes['psw'].data
    for p in me.polygons:
        r = rects[PROP_SW[a[p.index].value]]
        for li in p.loop_indices:
            u, v = src[li].uv
            u = min(max(u, 0.0), 1.0); v = min(max(v, 0.0), 1.0)
            dst[li].uv = (r[0] + (r[2] - r[0]) * (0.05 + 0.9 * u), r[1] + (r[3] - r[1]) * (0.05 + 0.9 * v))
    return o


def join(objs, name):
    for o in objs:
        tag(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


# ----------------------------------------------------------------------------- bowed strings
def fiddle(kind):
    """Returns (obj, anchors) for violin, viola, cello, bass."""
    spec = {
        'violin': dict(L=0.356, ws=1.0, rib=0.031, arch=0.016, neck=0.13, scroll=0.1, fb=0.27, tbl=VIOLIN_W, nw=0.023),
        'viola': dict(L=0.405, ws=1.14, rib=0.037, arch=0.018, neck=0.15, scroll=0.11, fb=0.3, tbl=VIOLIN_W, nw=0.026),
        'cello': dict(L=0.75, ws=2.12, rib=0.12, arch=0.025, neck=0.29, scroll=0.2, fb=0.58, tbl=VIOLIN_W, nw=0.035),
        'bass': dict(L=1.1, ws=3.0, rib=0.19, arch=0.03, neck=0.42, scroll=0.26, fb=0.85, tbl=BASS_W, nw=0.045),
    }[kind]
    L = spec['L']; parts = []
    body = fiddle_body(kind, L, spec['ws'], spec['rib'], spec['arch'], spec['tbl'])
    parts.append(body)
    top = spec['rib'] / 2 + spec['arch']
    nw = spec['nw']
    parts.append(box('neck', (0, L + spec['neck'] / 2, top * 0.5), (nw, spec['neck'], top), 'wood'))
    parts.append(box('pegbox', (0, L + spec['neck'] + spec['scroll'] * 0.4, top * 0.5), (nw * 0.9, spec['scroll'] * 0.8, top * 0.9), 'wood'))
    sc = P.ellipsoid('scroll', (0, L + spec['neck'] + spec['scroll'] * 0.85, top * 0.55), (nw * 0.55, spec['scroll'] * 0.18, top * 0.75), segs=6, rings=4, swatch='wood')
    parts.append(sc)
    fbm = Matrix.Rotation(math.radians(-3.5), 4, 'X')
    parts.append(box('fingerboard', (0, L + spec['neck'] - spec['fb'] / 2, top + 0.008 + 0.015 * L), (nw * 1.15, spec['fb'], 0.008), 'ebony', fbm))
    parts.append(box('tailpiece', (0, L * 0.12, top + 0.006), (nw * 1.6, L * 0.16, 0.006), 'ebony'))
    parts.append(box('bridge', (0, L * 0.42, top + 0.012 * L / 0.356), (nw * 1.9, 0.004, 0.024 * L / 0.356), 'wood_dark'))
    o = join(parts, kind)
    anchors = {
        'neck_hand': Vector((0, L + spec['neck'] * 0.75, top * 0.3)),   # left hand around the neck
        'contact': Vector((0, L * (0.38 if L < 0.5 else 0.44), top + 0.01)),                   # bow on the strings
        'bottom': Vector((0, 0, 0)), 'top': top, 'L': L,
    }
    return o, anchors


def bow(kind):
    """Bow with its frog at the origin and the stick along +X. Violin bow 0.75 m, cello 0.72 m, bass 0.68 m."""
    ln = {'violin': 0.75, 'viola': 0.74, 'cello': 0.72, 'bass': 0.68}[kind]
    r = {'violin': 0.0045, 'viola': 0.005, 'cello': 0.0055, 'bass': 0.007}[kind]
    stick = tube('bowstick', [(0, 0, 0.02), (ln * 0.5, 0, 0.026), (ln, 0, 0.018)], r, segs=5, swatch='wood_dark')
    hair = box('bowhair', (ln / 2, 0, 0.0), (ln * 0.96, 0.009, 0.002), 'ivory')
    frog = box('frog', (0.01, 0, 0.01), (0.045, 0.012, 0.022), 'ebony')
    o = join([stick, hair, frog], 'bow')
    return o, ln


# ----------------------------------------------------------------------------- winds
def lathe_y(name, prof, segs=8, swatch='wood'):
    o = P.lathe(name, [(r, z) for z, r in prof], segs=segs, swatch=swatch)
    o.data.transform(Matrix.Rotation(math.radians(-90), 4, 'X'))  # z -> y
    return o


def flute():
    o = lathe_y('flute', [(-0.03, 0.009), (0.0, 0.0115), (0.18, 0.0115), (0.19, 0.013), (0.2, 0.011), (0.42, 0.0105),
                          (0.43, 0.012), (0.44, 0.0095), (0.6, 0.009), (0.62, 0.0105)], swatch='wood')
    return o, {'mouth': Vector((0, 0.0, 0.012)), 'lh': Vector((0, 0.17, -0.01)), 'rh': Vector((0, 0.38, -0.01))}


def oboe():
    o = lathe_y('oboe', [(0.0, 0.003), (0.05, 0.004), (0.06, 0.009), (0.25, 0.0115), (0.26, 0.013), (0.27, 0.0115),
                         (0.47, 0.0135), (0.5, 0.016), (0.56, 0.026), (0.57, 0.028)], swatch='wood')
    return o, {'mouth': Vector((0, 0, 0)), 'lh': Vector((0, 0.16, -0.012)), 'rh': Vector((0, 0.36, -0.014))}


def clarinet():
    o = lathe_y('clarinet', [(0.0, 0.006), (0.08, 0.012), (0.09, 0.016), (0.14, 0.016), (0.15, 0.0135), (0.5, 0.0135),
                             (0.55, 0.017), (0.63, 0.03), (0.66, 0.034)], swatch='wood')
    return o, {'mouth': Vector((0, 0, 0)), 'lh': Vector((0, 0.2, -0.015)), 'rh': Vector((0, 0.42, -0.015))}


def bassoon(scale=1.0, name='bassoon'):
    """Butt joint at the origin (bottom), the long joint and bell up +Y, the wing joint beside it with the bocal."""
    H = 1.3 * scale
    r1 = 0.021 * scale; r2 = 0.018 * scale
    long_j = lathe_y('long', [(0.0, r1 * 1.4), (0.3 * scale, r1 * 1.2), (0.32 * scale, r1 * 1.0), (H - 0.05, r1), (H, r1 * 1.25)], segs=8)
    wing = lathe_y('wing', [(0.0, r2 * 1.4), (0.32 * scale, r2 * 1.3), (0.33 * scale, r2), (0.82 * scale, r2 * 1.1)], segs=8)
    wing.data.transform(Matrix.Translation((0.0, 0.0, 0.035 * scale)))
    boot = box('boot', (0, 0.15 * scale, 0.017 * scale), (0.07 * scale, 0.3 * scale, 0.08 * scale), 'wood')
    top = Vector((0, 0.82 * scale, 0.035 * scale))
    bocal = tube('bocal', [top, top + Vector((0, 0.06, 0.03)) * scale, top + Vector((0, 0.1, 0.12)) * scale, top + Vector((0, 0.06, 0.24)) * scale], 0.004 * scale, segs=5, swatch='brass')
    o = join([long_j, wing, boot, bocal], name)
    return o, {'mouth': top + Vector((0, 0.06, 0.24)) * scale, 'lh': Vector((0, 0.68 * scale, 0.03 * scale)), 'rh': Vector((0, 0.4 * scale, 0.03 * scale))}


def contrabassoon():
    return bassoon(1.25, 'contrabassoon')


def horn():
    """Natural horn: hoop of about 0.32 m in the local XY plane round the origin, mouthpipe from the top of
    the hoop to the mouthpiece, bell (rim 0.28 m) leaving the hoop on the +X side and flaring toward -Y."""
    R = 0.15; parts = []
    for i, rr in enumerate((R, R - 0.016)):
        pts = [(rr * math.cos(2 * math.pi * j / 20), rr * math.sin(2 * math.pi * j / 20), 0.012 * i - 0.006) for j in range(20)]
        parts.append(tube('hoop', pts, 0.0075, segs=5, swatch='brass', closed=True))
    bell = lathe_y('bell', [(0.0, 0.14), (0.04, 0.075), (0.1, 0.035), (0.2, 0.018), (0.3, 0.012)], segs=12, swatch='brass')
    bell.data.transform(Matrix.Translation((R * 0.75, -0.24, 0.0)))   # rim at y=-0.24, narrow end up at the hoop
    parts.append(bell)
    mp = tube('mouthpipe', [(0.0, R, 0.0), (-0.05, R + 0.08, 0.0), (-0.07, R + 0.17, 0.0)], 0.005, segs=5)
    parts.append(mp)
    o = join(parts, 'horn')
    return o, {'mouth': Vector((-0.07, R + 0.17, 0.0)), 'bell': Vector((R * 0.75, -0.24, 0.0)), 'lh': Vector((-R * 0.95, 0.05, 0.0))}


def trumpet():
    """Natural trumpet folded once: two straight yards about 0.6 m, bell 0.11 m, mouthpiece at the origin, +Y forward."""
    a = 0.06
    pts = [(0, 0, 0), (0, 0.55, 0), (0, 0.6, -a / 2), (0, 0.55, -a), (0, 0.1, -a), (0, 0.05, -a - 0.03), (0, 0.1, -a - 0.06)]
    t1 = tube('trp', pts, 0.0055, segs=5)
    bell = lathe_y('trpbell', [(0.1, 0.006), (0.45, 0.012), (0.58, 0.03), (0.62, 0.055)], segs=10, swatch='brass')
    bell.data.transform(Matrix.Translation((0, 0.0, -a - 0.06)))
    o = join([t1, bell], 'trumpet')
    return o, {'mouth': Vector((0, 0, 0)), 'rh': Vector((0, 0.3, -a / 2)), 'lh': Vector((0, 0.45, -a / 2))}


def trombone():
    """Tenor trombone: mouthpiece at the origin, slide forward +Y (0.7 m), bell section back over the shoulder."""
    sl = 0.7; g = 0.06
    slide = tube('slide', [(0, 0, 0), (0, sl, 0), (0, sl + 0.03, -g / 2), (0, sl, -g), (0, 0.05, -g)], 0.0065, segs=5)
    back = tube('bellsec', [(0, 0.05, -g), (0, -0.05, -g - 0.02), (0, -0.25, -g - 0.04), (0, -0.3, -g - 0.09), (0, -0.25, -g - 0.14), (0, 0.1, -g - 0.14)], 0.0065, segs=5)
    bell = lathe_y('tbbell', [(0.1, 0.007), (0.4, 0.016), (0.5, 0.045), (0.53, 0.075)], segs=10, swatch='brass')
    bell.data.transform(Matrix.Translation((0, 0, -g - 0.14)))
    o = join([slide, back, bell], 'trombone')
    return o, {'mouth': Vector((0, 0, 0)), 'lh': Vector((0, 0.02, -g - 0.05)), 'rh': Vector((0, sl * 0.55, -g / 2))}


# ----------------------------------------------------------------------------- percussion
def kettle(r, name):
    parts = []
    bowl = P.lathe(name, [(0.0, 0.0), (r * 0.45, 0.02), (r * 0.88, 0.17), (r * 1.02, 0.39)], segs=12, swatch='brass')
    parts.append(bowl)
    head = P.lathe(name + '_head', [(r * 1.02, 0.405), (0.0, 0.405)], segs=12, swatch='drumhead')
    parts.append(head)
    hoop = P.lathe(name + '_hoop', [(r * 1.05, 0.39), (r * 1.05, 0.42)], segs=12, swatch='metal')
    parts.append(hoop)
    for i in range(6):
        a = 2 * math.pi * (i + 0.5) / 6
        c = Vector((math.cos(a) * r * 1.08, math.sin(a) * r * 1.08, 0.39))
        parts.append(tube('screw', [c + Vector((0, 0, -0.06)), c + Vector((0, 0, 0.06))], 0.005, segs=3, swatch='metal'))
        parts.append(tube('tee', [c + Vector((-math.sin(a), math.cos(a), 0)) * 0.03 + Vector((0, 0, 0.06)),
                                   c + Vector((math.sin(a), -math.cos(a), 0)) * 0.03 + Vector((0, 0, 0.06))], 0.004, segs=3, swatch='metal'))
    for i in range(3):
        a = 2 * math.pi * i / 3 + 0.5
        parts.append(tube('leg', [(math.cos(a) * r * 0.5, math.sin(a) * r * 0.5, 0.05), (math.cos(a) * r * 0.95, math.sin(a) * r * 0.95, -0.36)], 0.014, segs=3, swatch='wood_dark'))
    o = join(parts, name)
    o.data.transform(Matrix.Translation((0, 0, 0.36)))
    return o


def timpani():
    """Pair of hand-screw kettledrums on wooden cradles, heads about 0.56 and 0.6 m, at 0.78 m."""
    a = kettle(0.3, 'timp_big'); b = kettle(0.28, 'timp_small')
    a.data.transform(Matrix.Translation((0.34, 0, 0)))
    b.data.transform(Matrix.Translation((-0.33, 0, 0)))
    return join([a, b], 'timpani')


def stick(name, ln=0.36, ball=0.018, swatch_ball='leather'):
    s = tube(name, [(0, 0, 0), (ln, 0, 0)], 0.006, segs=4, swatch='wood')
    h = P.ellipsoid(name + '_head', (ln, 0, 0), (ball, ball, ball), segs=6, rings=4, swatch=swatch_ball)
    return join([s, h], name)


def bass_drum():
    """Turkish bass drum carried on a strap: about 0.6 m across, 0.45 m deep."""
    sh = P.lathe('bassdrum', [(0.3, -0.22), (0.3, 0.22)], segs=16, swatch='wood')
    heads = [P.lathe('bd_head', [(0.3, z), (0.0, z)], segs=16, swatch='drumhead') for z in (0.225, -0.225)]
    hoops = [P.lathe('bd_hoop', [(0.31, z - 0.02), (0.31, z + 0.02)], segs=16, swatch='wood_dark') for z in (0.21, -0.21)]
    o = join([sh] + heads + hoops, 'bassdrum')
    o.data.transform(Matrix.Rotation(math.radians(90), 4, 'Y'))  # axis along X (heads left and right)
    return o


def cymbal(name):
    return P.lathe(name, [(0.0, 0.025), (0.04, 0.02), (0.06, 0.008), (0.2, 0.0)], segs=14, swatch='brass')


def triangle():
    s = 0.18; h = s * math.sqrt(3) / 2
    pts = [(-s / 2 + 0.02, 0, 0), (0, 0, h), (s / 2, 0, 0), (-s / 2, 0, 0)]
    return tube('triangle', pts, 0.004, segs=4, swatch='metal')


# ----------------------------------------------------------------------------- music, piano, chair
def music(name='music', w=0.24, h=0.32, open_angle=150):
    """An open part (two leaves) held in the hands; origin at the spine bottom, pages face -Y."""
    a = math.radians((180 - open_angle) / 2)
    pts = []
    for s in (-1, 1):
        pts.append([Vector((s * w * math.cos(a), w * math.sin(a), 0)), Vector((0, 0, 0)), Vector((0, 0, h)), Vector((s * w * math.cos(a), w * math.sin(a), h))])
    faces = [(0, 1, 2, 3), (4, 5, 6, 7)]
    v = pts[0] + pts[1]
    uv = [[(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 0), (1, 0), (1, 1), (0, 1)]]
    o = P.make_mesh(name, v, [(0, 1, 2, 3), (7, 6, 5, 4)], uv, 'paper', smooth=False)
    P.solidify(o, 0.003)
    return o


def piano():
    """Viennese grand of the 1820s (Graf/Streicher pattern): 2.35 m long, 1.24 m wide at the keyboard,
    straight spine, bentside to a narrow tail, closed lid, six and a half octaves, three legs, lyre pedals.
    Origin on the floor below the middle of the keyboard front, keyboard toward -Y (toward the player)."""
    Lc = 2.35; Wc = 1.24; tail = 0.32
    z0 = 0.58; zc = 0.3  # case underside height, case depth
    out = []
    for i in range(13):
        t = i / 12
        # bentside from the treble cheek at the front to the tail
        x = -Wc / 2 + (Wc - tail) * (1 - (1 - t) ** 2.2) * 1.0
        out.append((Wc / 2 - (Wc - tail) * (t ** 1.6), t))
    poly = [(-Wc / 2, 0.0), (-Wc / 2, Lc)] + [(Wc / 2 - (Wc - tail) * (1 - math.cos(t * math.pi / 2)) ** 0.9, Lc - Lc * 0.85 * (1 - t) - 0.0) for t in [i / 10 for i in range(11)][::-1]]
    # simple outline: spine (left, x=-W/2) straight; tail at y=L; bentside curve back to the treble cheek (x=+W/2, y=0.45)
    poly = [(-Wc / 2, 0.0), (-Wc / 2, Lc), (-Wc / 2 + tail, Lc)]
    for i in range(1, 10):
        t = i / 10
        x = -Wc / 2 + tail + (Wc - tail) * (1 - (1 - t) ** 2)
        y = Lc - (Lc - 0.45) * t ** 1.3
        poly.append((x, y))
    poly += [(Wc / 2, 0.45), (Wc / 2, 0.0)]
    bm = bmesh.new()
    vb = [bm.verts.new((x, y, z0)) for x, y in poly]
    vt = [bm.verts.new((x, y, z0 + zc)) for x, y in poly]
    bm.faces.new(vb[::-1]); bm.faces.new(vt)
    n = len(poly)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vb[i], vb[j], vt[j], vt[i]))
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for l in f.loops:
            c = l.vert.co
            l[uvl].uv = ((c.x + c.y) / 3.0 % 1.0, (c.z + c.y * 0.3) % 1.0)
    me = bpy.data.meshes.new('prop_piano'); bm.to_mesh(me); bm.free()
    case = bpy.data.objects.new('prop_piano', me); bpy.context.scene.collection.objects.link(case)
    case['swatch'] = 'veneer'
    parts = [case]
    # keyboard well cut-in: a key bed in front of the case
    kw = 1.06
    parts.append(box('keybed', (0, -0.11, z0 + 0.1), (Wc, 0.24, 0.08), 'veneer'))
    parts.append(box('naturals', (0, -0.1, z0 + 0.145), (kw, 0.2, 0.014), 'ivory'))
    for i in range(45):
        x = -kw / 2 + (i + 0.5) * kw / 45
        if i % 7 in (2, 6):
            continue
        parts.append(box('sharp', (x + kw / 90, -0.06, z0 + 0.158), (0.009, 0.1, 0.012), 'ebony'))
    parts.append(box('cheekL', (-kw / 2 - 0.04, -0.1, z0 + 0.16), (0.08, 0.22, 0.04), 'veneer'))
    parts.append(box('cheekR', (kw / 2 + 0.04, -0.1, z0 + 0.16), (0.08, 0.22, 0.04), 'veneer'))
    parts.append(box('nameboard', (0, 0.01, z0 + 0.2), (kw, 0.02, 0.1), 'veneer'))
    parts.append(box('desk', (0, 0.3, z0 + zc + 0.15), (0.6, 0.02, 0.3), 'veneer', Matrix.Rotation(math.radians(-15), 4, 'X')))
    for (x, y) in ((-Wc / 2 + 0.08, 0.1), (Wc / 2 - 0.08, 0.1), (-Wc / 2 + tail * 0.6, Lc - 0.15)):
        parts.append(P.lathe('leg', [(0.05, 0.0), (0.04, 0.12), (0.055, 0.2), (0.045, 0.45), (0.06, 0.55), (0.06, z0)], segs=8, swatch='veneer'))
        parts[-1].data.transform(Matrix.Translation((x, y, 0)))
    # lyre with pedals
    parts.append(box('lyre', (0, 0.25, 0.3), (0.22, 0.04, 0.56), 'veneer'))
    for i in range(5):
        parts.append(box('pedal', (-0.08 + i * 0.04, 0.15, 0.05), (0.022, 0.18, 0.015), 'gold'))
    o = join(parts, 'prop_piano')
    return o


def chair():
    """Plain Viennese side chair: seat 0.45 m high, 0.42 x 0.4 m; origin on the floor below the seat front edge, facing -Y."""
    parts = [box('seat', (0, 0.2, 0.43), (0.42, 0.4, 0.04), 'chair')]
    for x in (-0.18, 0.18):
        for y in (0.03, 0.37):
            parts.append(box('leg', (x, y, 0.21), (0.035, 0.035, 0.42), 'chair'))
        parts.append(box('stile', (x, 0.39, 0.67), (0.035, 0.03, 0.46), 'chair', Matrix.Rotation(math.radians(-6), 4, 'X')))
    parts.append(box('rail', (0, 0.42, 0.85), (0.42, 0.03, 0.1), 'chair'))
    parts.append(box('rail2', (0, 0.41, 0.64), (0.38, 0.02, 0.05), 'chair'))
    return join(parts, 'prop_chair')

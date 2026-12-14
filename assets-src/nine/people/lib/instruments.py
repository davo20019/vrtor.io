"""Instruments of the Kaerntnertor orchestra in 1824, built from measured sizes of surviving instruments
(the table is in the research notes, second-pass.md). Set LOD = 1 before building for the low-detail copies.
Local frames: strings have the end button at the origin, +Y toward the scroll, +Z out of the top plate.
Winds have the mouthpiece at the origin and the bore along +Y.
Bowed strings: violin body 356 mm (bouts 168/112/208), viola 405, cello 755 (bouts 345/235/440, no endpin),
Viennese five-string violone 1115 (sloping shoulders, 490/330/630, ribs 215, frets).
Bows: violin 728 mm, viola 720, cello 695, bass 680. Winds: flute 700 (few keys), oboe 553, boxwood clarinet 656,
bassoon 1278 with a 230 mm bocal, contrabassoon 1.62 m (Uhlmann, Vienna). Brass: natural horn (coil 315 mm,
bell 288 mm, crook), natural trumpet 699 mm folded once (bell 120 mm), alto, tenor (1155 mm, bell 117 mm) and
bass (1260 mm, bell 229 mm) trombones. Timpani 605 and 560 mm heads, eight T-screws, kettles on their own legs;
bass drum 580 x 530 mm with ropes; cymbals 26 cm; triangle 28 cm with jingle rings; grand piano 2.35 m."""
import bpy, bmesh, math
from mathutils import Vector, Matrix
import pieces as P

LOD = 0

PROP_SW = ['wood', 'wood_dark', 'brass', 'metal', 'ebony', 'ivory', 'drumhead', 'paper', 'veneer', 'gold', 'leather', 'chair',
           'vtop', 'boxwood', 'maple', 'copper']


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


def taper_box(name, y0, y1, w0, w1, z0b, z0t, z1b, z1t, swatch, x=0.0):
    """Box along Y from y0 to y1, half-width w0->w1, bottom/top z at each end (a neck, a fingerboard)."""
    v = []
    for (y, w, zb, zt) in ((y0, w0, z0b, z0t), (y1, w1, z1b, z1t)):
        v += [Vector((x - w, y, zb)), Vector((x + w, y, zb)), Vector((x + w, y, zt)), Vector((x - w, y, zt))]
    f = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    uv = [[(0, 0), (1, 0), (1, 1), (0, 1)]] * 6
    return P.make_mesh(name, v, f, uv, swatch, smooth=False)


def tube(name, pts, r, segs=6, swatch='brass', radii=None, closed=False):
    """Sweep a circle along a polyline (parallel-transported frame, so it does not twist)."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    rows = []
    x = None
    for i, p in enumerate(pts):
        if closed:
            t = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        else:
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if x is None:
            up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            x = t.cross(up).normalized()
        else:
            x = (x - t * x.dot(t))
            if x.length < 1e-6:
                up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
                x = t.cross(up)
            x = x.normalized()
        y = t.cross(x)
        rr = radii[i] if radii else r
        rows.append([p + (x * math.cos(2 * math.pi * j / segs) + y * math.sin(2 * math.pi * j / segs)) * rr for j in range(segs)])
    if closed:
        rows.append(rows[0])
    return P.grid_surface(name, rows, closed_u=True, swatch=swatch, flip=True)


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
            dst[li].uv = (r[0] + (r[2] - r[0]) * (0.03 + 0.94 * u), r[1] + (r[3] - r[1]) * (0.03 + 0.94 * v))
    return o


def join(objs, name):
    objs = [o for o in objs if o is not None]
    for o in objs:
        tag(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def lathe_y(name, prof, segs=8, swatch='wood'):
    """prof: (y, r) pairs along the bore."""
    o = P.lathe(name, [(r, z) for z, r in prof], segs=segs, swatch=swatch)
    o.data.transform(Matrix.Rotation(math.radians(-90), 4, 'X'))  # z -> y
    return o


def ring(name, y, r, h, segs=8, swatch='ivory'):
    """A short collar (ferrule) round a bore at y."""
    return lathe_y(name, [(y - h / 2, r * 0.97), (y - h / 2, r), (y + h / 2, r), (y + h / 2, r * 0.97)], segs=segs, swatch=swatch)


def S(n0, n1):
    """Resolution by LOD."""
    return n0 if LOD == 0 else n1


# ----------------------------------------------------------------------------- bowed strings
# half-width of the outline / half the lower bout, against t from the end button (0) to the neck (1).
# Corners are kept sharp by linear interpolation between dense keys.
VIOLIN_W = [(0.0, 0.0), (0.012, 0.36), (0.035, 0.6), (0.07, 0.78), (0.12, 0.91), (0.18, 0.98), (0.235, 1.0),
            (0.29, 0.97), (0.335, 0.92), (0.365, 0.89), (0.38, 0.86), (0.39, 0.7), (0.42, 0.6), (0.46, 0.555),
            (0.5, 0.54), (0.55, 0.555), (0.59, 0.6), (0.615, 0.68), (0.625, 0.79), (0.64, 0.775), (0.69, 0.79),
            (0.75, 0.81), (0.8, 0.8), (0.86, 0.75), (0.91, 0.65), (0.95, 0.5), (0.98, 0.31), (0.995, 0.15), (1.0, 0.0)]
# Viennese violone: gamba-like sloping shoulders running into the neck, shallow corners below
BASS_W = [(0.0, 0.0), (0.012, 0.36), (0.035, 0.6), (0.07, 0.78), (0.12, 0.91), (0.18, 0.98), (0.24, 1.0),
          (0.3, 0.97), (0.35, 0.91), (0.385, 0.85), (0.4, 0.72), (0.44, 0.58), (0.5, 0.53), (0.56, 0.56),
          (0.6, 0.66), (0.63, 0.75), (0.68, 0.78), (0.74, 0.76), (0.8, 0.69), (0.86, 0.56), (0.91, 0.42),
          (0.95, 0.3), (0.98, 0.2), (1.0, 0.13)]

FIDDLES = {
    # L body, hw lower half-bout, rib, arch top/back, neck, pegbox, fingerboard, nut half-width, bridge height, strings
    'violin': dict(L=0.356, hw=0.104, rib=0.031, arch=0.016, archb=0.015, neck=0.13, pegbox=0.075, fb=0.27, nw=0.012, br=0.033, ns=4, tbl=VIOLIN_W),
    'viola': dict(L=0.405, hw=0.12, rib=0.038, arch=0.018, archb=0.017, neck=0.15, pegbox=0.085, fb=0.3, nw=0.0125, br=0.037, ns=4, tbl=VIOLIN_W),
    'cello': dict(L=0.755, hw=0.22, rib=0.12, arch=0.026, archb=0.024, neck=0.28, pegbox=0.15, fb=0.58, nw=0.0155, br=0.09, ns=4, tbl=VIOLIN_W),
    'bass': dict(L=1.115, hw=0.315, rib=0.215, arch=0.032, archb=0.0, neck=0.42, pegbox=0.24, fb=0.86, nw=0.024, br=0.16, ns=5, tbl=BASS_W),
}


def _wf(tbl, t):
    for i in range(len(tbl) - 1):
        a, b = tbl[i], tbl[i + 1]
        if a[0] <= t <= b[0]:
            return a[1] + (b[1] - a[1]) * (t - a[0]) / max(b[0] - a[0], 1e-9)
    return tbl[-1][1]


def _arch(s):
    s = min(abs(s), 1.0)
    return (1 - s * s) ** 1.4 * (1 - 0.25 * math.exp(-((s - 0.88) / 0.06) ** 2))   # the scoop inside the edge


def fiddle_body(kind, sp):
    L, hw, rib = sp['L'], sp['hw'], sp['rib']
    if LOD == 0:
        ts = sorted(set([k for k, _ in sp['tbl']] + [(sp['tbl'][i][0] + sp['tbl'][i + 1][0]) / 2 for i in range(len(sp['tbl']) - 1)
                                                      if sp['tbl'][i + 1][0] - sp['tbl'][i][0] > 0.05]))
        ss_top = [1.0, 0.8, 0.5, 0.18, -0.18, -0.5, -0.8, -1.0]
        ss_back = [-1.0, -0.7, -0.25, 0.25, 0.7, 1.0]
    else:
        ts = [0.0, 0.06, 0.18, 0.3, 0.38, 0.45, 0.55, 0.62, 0.72, 0.85, 0.95, 1.0]
        ss_top = [1.0, 0.5, 0.0, -0.5, -1.0]
        ss_back = [-1.0, 0.0, 1.0]
    def g(t):
        return max(0.0, 1 - abs(2 * t - 1) ** 3.5)
    top_rows, back_rows = [], []
    for t in ts:
        w = max(_wf(sp['tbl'], t) * hw, 0.0015)
        y = t * L
        top_rows.append([Vector((s * w, y, rib / 2 + sp['arch'] * _arch(s) * g(t))) for s in ss_top])
        row = [Vector((-w, y, rib / 2))]
        row += [Vector((s * w, y, -rib / 2 - sp['archb'] * _arch(s) * g(t))) for s in ss_back]
        row += [Vector((w, y, rib / 2))]
        back_rows.append(row)
    top = P.grid_surface(kind + '_top', top_rows, swatch='vtop', flip=True)
    # planar UV for the top: u across the local width (outline at 0 and 1), v along the body
    me = top.data
    uvl = me.uv_layers[0].data
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            w = max(_wf(sp['tbl'], co.y / L) * hw, 0.0015)
            uvl[li].uv = (0.5 + 0.5 * max(-1, min(1, co.x / w)), co.y / L)
    back = P.grid_surface(kind + '_back', back_rows, swatch='wood', flip=True)
    return [top, back]


def scroll(name, y0, zc, s, width):
    """Volute: a tube winding 1.75 turns inward, seen from the side as the carved scroll."""
    n = S(18, 7)
    rad = [width * (1.0 - 0.45 * i / n) for i in range(n + 1)]
    # start at the top of the pegbox end, going forward and round
    pts = [Vector((0, y0 + s - s * math.sin(2 * math.pi * 1.75 * i / n) * (1.0 - 0.72 * i / n),
                    zc + s * math.cos(2 * math.pi * 1.75 * i / n) * (1.0 - 0.72 * i / n))) for i in range(n + 1)]
    return tube(name, pts, 0, segs=S(6, 4), swatch='maple', radii=rad)


def fiddle(kind):
    """Returns (obj, anchors) for violin, viola, cello, bass."""
    sp = FIDDLES[kind]
    L, hw, rib = sp['L'], sp['hw'], sp['rib']
    k = L / 0.356
    parts = fiddle_body(kind, sp)
    ztop_edge = rib / 2
    ztop = rib / 2 + sp['arch']
    yb = 0.452 * L                                   # the bridge stands between the f-hole notches
    zb = ztop + sp['br']                             # top of the bridge
    ynut = L + sp['neck']
    znut = ztop_edge + 0.072 * L                     # fingerboard top at the nut
    def zstr(y):                                     # the string line from bridge to nut
        return zb + (znut + 0.001 - zb) * (y - yb) / (ynut - yb)
    yfe = ynut - sp['fb']                            # fingerboard end over the body
    nw = sp['nw']
    # neck: from the heel at the body to the nut, under the fingerboard
    parts.append(taper_box('neck', L - 0.01 * k, ynut, nw * 1.05, nw * 0.95, ztop_edge - 0.004 * k, zstr(L) - 0.004 * k - 0.006 * k,
                           znut - 0.02 * k, znut - 0.006 * k, 'maple'))
    # fingerboard: ebony wedge, 0.006 under the strings at the far end
    fb_t = 0.006 * k
    def zfb(y):
        return zstr(y) - 0.0008 - 0.0035 * k * (ynut - y) / sp['fb']
    parts.append(taper_box('fingerboard', yfe, ynut, nw * 1.75, nw, zfb(yfe) - fb_t, zfb(yfe), zfb(ynut) - fb_t, zfb(ynut), 'ebony'))
    # pegbox and scroll
    pb = sp['pegbox']
    parts.append(taper_box('pegbox', ynut, ynut + pb, nw * 0.95, nw * 0.8, znut - 0.026 * k, znut - 0.002, znut - 0.03 * k, znut - 0.004 * k, 'maple'))
    sc_r = 0.018 * k
    parts.append(scroll('scroll', ynut + pb - 0.004 * k, znut - 0.012 * k, sc_r, nw * 0.75))
    if LOD == 0:
        for i in range(sp['ns']):
            side = 1 if i % 2 == 0 else -1
            yp = ynut + pb * (0.2 + 0.65 * i / max(sp['ns'] - 1, 1))
            zp = znut - 0.014 * k
            parts.append(tube('peg', [(-side * nw * 0.9, yp, zp), (side * nw * 2.4, yp, zp)], 0.0032 * k ** 0.7, segs=4, swatch='ebony'))
            parts.append(box('pegHead', (side * nw * 2.9, yp, zp), (0.004 * k ** 0.7, 0.016 * k ** 0.8, 0.02 * k ** 0.8), 'ebony'))
        # nut and saddle
        parts.append(box('nut', (0, ynut, znut + 0.001), (nw * 2.0, 0.004 * k, 0.004 * k), 'ebony'))
    # bridge: maple, feet on the arch, slightly narrower at the top
    bw = nw * 3.4
    parts.append(taper_box('bridge', yb - 0.0022 * k, yb + 0.0022 * k, bw * 0.5, bw * 0.5, ztop - 0.002 * k, zb, ztop - 0.002 * k, zb, 'maple'))
    # tailpiece: ebony, from the saddle at the bottom to the after-length behind the bridge
    yt0 = 0.015 * L; yt1 = yb - 0.155 * L
    ztp = ztop_edge + sp['arch'] * 0.55
    parts.append(taper_box('tailpiece', yt0, yt1, nw * 0.5, nw * 1.45, ztop_edge + 0.002 * k, ztop_edge + 0.009 * k, ztp + 0.006 * k, ztp + 0.012 * k, 'ebony'))
    if kind != 'cello' and kind != 'bass':
        parts.append(P.ellipsoid('chinrest_button', (0, 0, 0), (0.004, 0.006, 0.004), segs=5, rings=3, swatch='ebony'))
    # strings: gut, over the bridge to the nut
    if True:
        ns = sp['ns']
        r = (0.00045 if kind in ('violin', 'viola') else 0.0008 if kind == 'cello' else 0.0012)
        for i in range(ns):
            f = (i / (ns - 1) - 0.5)
            p0 = Vector((f * nw * 1.4, yt1, ztp + 0.012 * k))
            p1 = Vector((f * bw * 0.75, yb, zb + 0.0005))
            p2 = Vector((f * nw * 1.5, ynut, znut + 0.0015))
            p3 = Vector((f * nw * 0.6, ynut + pb * (0.2 + 0.65 * i / max(ns - 1, 1)), znut - 0.012 * k))
            parts.append(tube('string', [p0, p1, p2, p3] if LOD == 0 else [p0, p1, p2], r, segs=3, swatch='ivory'))
    if kind == 'bass' and LOD == 0:
        # gut frets tied round the neck of the Viennese violone
        for i in range(7):
            y = ynut - 0.035 * (i + 1) * (1 - 0.04 * i)
            z = zfb(y)
            parts.append(tube('fret', [(-nw * 1.3, y, z - 0.003), (-nw * 1.3, y, z + 0.0008), (nw * 1.3, y, z + 0.0008), (nw * 1.3, y, z - 0.003)],
                              0.0011, segs=3, swatch='ivory'))
    o = join(parts, kind)
    yc = yb + (yfe - yb) * 0.38
    anchors = {
        'neck_hand': Vector((0, ynut - 0.035 * k, (zfb(ynut) + znut - 0.02 * k) / 2)),   # the left hand round the neck
        'contact': Vector((0, yc, zstr(yc))),                                             # the bow on the strings
        'bottom': Vector((0, 0, 0)), 'top': ztop, 'L': L,
    }
    return o, anchors


BOWS = {'violin': (0.728, 0.649, 0.0042, 0.0105), 'viola': (0.72, 0.64, 0.0045, 0.011),
        'cello': (0.695, 0.598, 0.0055, 0.013), 'bass': (0.68, 0.56, 0.0065, 0.016)}


def bow(kind):
    """Bow with the frog at the origin and the stick along +X, the hair at z 0 under it (Tourte pattern)."""
    ln, hl, r, hw = BOWS[kind]
    x0 = -0.03; xh0 = 0.012; xh1 = xh0 + hl
    n = S(9, 4)
    pts = []; rad = []
    for i in range(n + 1):
        t = i / n
        x = x0 + (ln - 0.012) * t
        camber = 0.009 * math.sin(math.pi * min(1, max(0, (x - xh0) / (xh1 - xh0))))
        pts.append(Vector((x, 0, 0.019 * (1 - 0.15 * t) - camber)))
        rad.append(r * (1 - 0.42 * t))
    parts = [tube('bowstick', pts, 0, segs=S(5, 3), swatch='wood_dark', radii=rad)]
    tip = pts[-1]
    parts.append(box('bowhead', (tip.x - 0.003, 0, (tip.z + 0.001) / 2), (0.011, r * 1.2, tip.z + 0.004), 'ivory'))
    hair = box('bowhair', ((xh0 + xh1) / 2, 0, 0.0), (hl, hw, 0.0012), 'ivory')
    parts.append(hair)
    parts.append(box('frog', (0.012, 0, 0.009), (0.045 * (r / 0.0042) ** 0.4, 0.011 * (r / 0.0042) ** 0.5, 0.02), 'ebony'))
    if LOD == 0:
        parts.append(box('button', (x0 - 0.006, 0, pts[0].z), (0.014, 0.007, 0.007), 'ivory'))
    o = join(parts, 'bow')
    return o, ln


def _x_along(o):
    """taper_box builds along Y; turn a piece so it runs along X."""
    o.data.transform(Matrix.Rotation(math.radians(-90), 4, 'Z'))
    return o


# ----------------------------------------------------------------------------- woodwinds
def _keys(parts, ys, r, side=1, swatch='brass'):
    """Small closed keys: a flap and its lever lying on the bore."""
    if LOD:
        return
    for y in ys:
        parts.append(box('key', (side * r * 0.55, y, -r * 0.92), (0.007, 0.03, 0.0025), swatch))
        parts.append(box('keypad', (side * r * 0.55, y + 0.013, -r * 1.02), (0.009, 0.009, 0.003), swatch))


def _holes(parts, ys, r, swatch='ebony'):
    if LOD:
        return
    for y in ys:
        parts.append(box('hole', (0, y, r * 0.985), (r * 0.45, r * 0.45, 0.0012), swatch))


def flute():
    """Viennese flute of the Koch type, about 700 mm, boxwood with ivory rings and a few silver keys.
    Embouchure at the origin, finger holes on top (+Z), foot at +Y."""
    sg = S(10, 6)
    parts = [lathe_y('flute', [(-0.05, 0.0), (-0.05, 0.012), (-0.03, 0.0125), (0.16, 0.0118), (0.17, 0.0128), (0.18, 0.0118),
                               (0.36, 0.0108), (0.37, 0.012), (0.38, 0.0105), (0.52, 0.0098), (0.53, 0.0112), (0.54, 0.0098),
                               (0.65, 0.0098), (0.65, 0.0)], segs=sg, swatch='boxwood')]
    if LOD == 0:
        for y, rr in ((-0.05, 0.013), (0.17, 0.0132), (0.37, 0.0124), (0.53, 0.0116), (0.645, 0.0105)):
            parts.append(ring('ring', y, rr, 0.012, segs=sg))
        parts.append(box('embouchure', (0, 0, 0.0122), (0.007, 0.009, 0.0012), 'ebony'))
    _holes(parts, [0.2, 0.235, 0.27, 0.4, 0.435, 0.47], 0.0112)
    _keys(parts, [0.3, 0.5, 0.58], 0.0105, swatch='metal')
    o = join(parts, 'flute')
    return o, {'mouth': Vector((0, 0.0, 0.012)), 'lh': Vector((0, 0.21, -0.01)), 'rh': Vector((0, 0.42, -0.01))}


def oboe():
    """Viennese oboe, 553 mm with the reed: boxwood, an onion top, ivory rings, two keys."""
    sg = S(10, 6)
    parts = [lathe_y('oboe', [(0.055, 0.0), (0.055, 0.0085), (0.075, 0.012), (0.09, 0.0105), (0.11, 0.0095), (0.24, 0.0105),
                              (0.25, 0.0125), (0.26, 0.011), (0.43, 0.0125), (0.45, 0.0145), (0.49, 0.016), (0.515, 0.024),
                              (0.528, 0.025), (0.53, 0.019)], segs=sg, swatch='boxwood')]
    parts.append(lathe_y('reed', [(0.0, 0.0035), (0.03, 0.0028), (0.055, 0.003)], segs=S(5, 4), swatch='maple'))
    if LOD == 0:
        parts.append(ring('ring', 0.25, 0.0128, 0.01, segs=sg))
        parts.append(ring('ring', 0.45, 0.015, 0.01, segs=sg))
        parts.append(ring('ring', 0.525, 0.0255, 0.01, segs=sg))
    _holes(parts, [0.15, 0.18, 0.21, 0.3, 0.33, 0.36], 0.0105)
    _keys(parts, [0.38, 0.42], 0.012)
    o = join(parts, 'oboe')
    return o, {'mouth': Vector((0, 0, 0)), 'lh': Vector((0, 0.17, -0.012)), 'rh': Vector((0, 0.33, -0.013))}


def clarinet():
    """Boxwood clarinet of about 656 mm: ebony mouthpiece, barrel, two joints, bell, ivory rings, brass keys."""
    sg = S(10, 6)
    parts = [lathe_y('mouthpiece', [(0.0, 0.004), (0.02, 0.009), (0.07, 0.0115), (0.075, 0.0115)], segs=sg, swatch='ebony'),
             lathe_y('clarinet', [(0.075, 0.0135), (0.08, 0.0155), (0.135, 0.0155), (0.14, 0.013), (0.36, 0.0128), (0.37, 0.0152),
                                  (0.38, 0.013), (0.58, 0.0132), (0.59, 0.016), (0.62, 0.022), (0.645, 0.031), (0.656, 0.034),
                                  (0.656, 0.03)], segs=sg, swatch='boxwood')]
    if LOD == 0:
        for y, rr in ((0.08, 0.016), (0.135, 0.016), (0.37, 0.0156), (0.59, 0.0165), (0.652, 0.0345)):
            parts.append(ring('ring', y, rr, 0.008, segs=sg))
    _holes(parts, [0.2, 0.235, 0.27, 0.42, 0.455, 0.49], 0.013)
    _keys(parts, [0.3, 0.52, 0.55], 0.013)
    o = join(parts, 'clarinet')
    return o, {'mouth': Vector((0, 0, 0)), 'lh': Vector((0, 0.24, -0.015)), 'rh': Vector((0, 0.46, -0.015))}


def bassoon(scale=1.0, name='bassoon'):
    """Bassoon of 1278 mm: butt (boot) joint at the origin, the long joint and bell up +Y, the wing joint beside it
    toward +Z with the 230 mm bocal and reed. Maple stained brown, ivory rings, brass keys."""
    sg = S(10, 6)
    H = 1.278 * scale; rb = 0.021 * scale; rw = 0.0175 * scale
    long_j = lathe_y('long', [(0.0, 0.0), (0.0, rb * 1.45), (0.32 * scale, rb * 1.45), (0.33 * scale, rb * 1.1), (H - 0.2 * scale, rb * 1.05),
                              (H - 0.19 * scale, rb * 1.3), (H - 0.18 * scale, rb * 1.15), (H - 0.01, rb * 1.2), (H, rb * 1.35), (H, rb * 0.9)],
                     segs=sg, swatch='wood')
    wing = lathe_y('wing', [(0.0, rw * 1.5), (0.32 * scale, rw * 1.5), (0.33 * scale, rw * 1.15), (0.8 * scale, rw * 1.2), (0.82 * scale, rw * 1.35),
                            (0.83 * scale, 0.0)], segs=sg, swatch='wood')
    wing.data.transform(Matrix.Translation((0.0, 0.0, 0.037 * scale)))
    boot = box('boot', (0, 0.15 * scale, 0.018 * scale), (0.064 * scale, 0.3 * scale, 0.082 * scale), 'wood')
    parts = [long_j, wing, boot]
    if LOD == 0:
        parts.append(ring('ring', 0.325 * scale, rb * 1.5, 0.012, segs=sg))
        parts.append(ring('ring', H - 0.19 * scale, rb * 1.36, 0.014, segs=sg))
        parts.append(ring('ring', H - 0.004, rb * 1.4, 0.008, segs=sg))
        w2 = ring('ring', 0.81 * scale, rw * 1.4, 0.012, segs=sg); w2.data.transform(Matrix.Translation((0, 0, 0.037 * scale))); parts.append(w2)
        parts.append(box('boot_cap', (0, 0.004, 0.018 * scale), (0.068 * scale, 0.01, 0.086 * scale), 'metal'))
        for y in (0.42, 0.5, 0.6):
            parts.append(box('key', (0.016 * scale, y * scale, 0.05 * scale), (0.004, 0.06, 0.006), 'brass'))
        parts.append(box('key', (-0.02 * scale, 0.24 * scale, 0.0), (0.004, 0.09, 0.007), 'brass'))
    top = Vector((0, 0.83 * scale, 0.037 * scale))
    bl = [top, top + Vector((0, 0.05, 0.015)) * scale, top + Vector((0, 0.09, 0.07)) * scale, top + Vector((0, 0.08, 0.15)) * scale,
          top + Vector((0, 0.04, 0.21)) * scale]
    parts.append(tube('bocal', bl, 0.0045 * scale, segs=S(5, 3), swatch='brass',
                      radii=[0.0055 * scale, 0.005 * scale, 0.0042 * scale, 0.0036 * scale, 0.003 * scale]))
    mouth = bl[-1] + Vector((0, -0.01, 0.025)) * scale
    parts.append(tube('reed', [bl[-1], mouth], 0.004, segs=4, swatch='maple'))
    if scale > 1.1:
        # the Viennese contrabassoon ends in a brass bell
        parts.append(lathe_y('cbell', [(H, rb * 1.3), (H + 0.08, rb * 2.2), (H + 0.13, rb * 3.6), (H + 0.135, rb * 3.4)], segs=sg, swatch='brass'))
    o = join(parts, name)
    return o, {'mouth': mouth, 'lh': Vector((0, 0.68 * scale, 0.03 * scale)), 'rh': Vector((0, 0.4 * scale, 0.03 * scale))}


def contrabassoon():
    return bassoon(1.27, 'contrabassoon')


# ----------------------------------------------------------------------------- brass
def horn():
    """Natural horn: hoop of about 0.315 m (two turns) in the local XY plane round the origin, a crook with its own
    loop, the mouthpipe from the top of the hoop to the mouthpiece, and the bell (rim 0.288 m) leaving the hoop on
    the +X side and flaring toward -Y."""
    R = 0.15
    parts = []
    n = S(52, 18)
    pts = []; rad = []
    for i in range(n + 1):
        t = i / n
        a = math.pi / 2 - 2 * math.pi * 2.25 * t          # from the top (mouthpipe), clockwise, to the +X side
        rr = R - 0.012 * (1 - t)
        pts.append(Vector((rr * math.cos(a), rr * math.sin(a), -0.009 + 0.018 * t)))
        rad.append(0.0055 + 0.0045 * t ** 2)
    parts.append(tube('hoop', pts, 0, segs=S(6, 4), swatch='brass', radii=rad))
    # bell: tangent to the hoop on +X, flaring down -Y; horn bells widen late and fast
    end = pts[-1]
    prof = [(0.0, 0.010), (0.08, 0.014), (0.16, 0.02), (0.22, 0.03), (0.27, 0.05), (0.3, 0.08), (0.315, 0.11), (0.322, 0.144), (0.318, 0.146)]
    bell = lathe_y('bell', [(-y, r) for y, r in prof][::-1], segs=S(16, 10), swatch='brass')
    bell.data.transform(Matrix.Translation((end.x, end.y, end.z)))
    parts.append(bell)
    # crook: a loop of smaller tubing set into the mouthpipe end, and the mouthpipe
    if LOD == 0:
        c = Vector((-0.02, 0.05, 0.022)); rc = 0.075
        cp = [c + Vector((rc * math.cos(a), rc * math.sin(a), 0.006 * a / 6.3)) for a in [math.pi / 2 + 2 * math.pi * i / 16 for i in range(17)]]
        parts.append(tube('crook', cp, 0.0045, segs=5, swatch='brass'))
        parts.append(tube('crook_join', [pts[0], c + Vector((0, rc, 0))], 0.0048, segs=5, swatch='brass'))
        # tuning slide, a U inside the hoop
        parts.append(tube('slide', [(0.05, -0.02, -0.006), (0.05, -0.1, -0.006), (0.08, -0.12, -0.006), (0.11, -0.1, -0.006), (0.11, -0.02, -0.006)], 0.005, segs=5))
    top = c + Vector((0, rc, 0)) if LOD == 0 else pts[0]
    mpp = [top, top + Vector((-0.04, 0.07, 0.0)), top + Vector((-0.07, 0.16, 0.0))]
    parts.append(tube('mouthpipe', mpp, 0.0042, segs=S(5, 4), radii=[0.0045, 0.004, 0.0035]))
    mouth = mpp[-1]
    parts.append(lathe_y('mouthpiece', [(0.0, 0.009), (0.008, 0.0095), (0.012, 0.005), (0.06, 0.004)], segs=S(6, 4), swatch='brass'))
    d = (mpp[-1] - mpp[-2]).normalized()
    M = d.to_track_quat('-Y', 'Z').to_matrix().to_4x4(); M.translation = mouth
    parts[-1].data.transform(M)
    o = join(parts, 'horn')
    bell_pt = end + Vector((0, -0.322, 0))
    return o, {'mouth': mouth, 'bell': bell_pt, 'lh': Vector((-R * 0.95, 0.05, 0.0))}


def trumpet():
    """Natural trumpet folded once, 699 mm overall, bell 120 mm with a garland and a boss on the bell yard.
    Mouthpiece at the origin, +Y forward."""
    a = 0.055; Lt = 0.58
    sg = S(6, 4)
    pts = [(0, 0, 0), (0, Lt, 0)]
    for i in range(1, S(6, 2)):
        th = math.pi * i / S(6, 2)
        pts.append((0, Lt + 0.04 * math.sin(th), -a / 2 + a / 2 * math.cos(th)))
    pts += [(0, Lt, -a), (0, 0.12, -a)]
    for i in range(1, S(6, 2)):
        th = math.pi * i / S(6, 2)
        pts.append((0, 0.12 - 0.04 * math.sin(th), -a - a / 2 + a / 2 * math.cos(th)))
    pts.append((0, 0.12, -2 * a))
    parts = [tube('trp', pts, 0.0055, segs=sg)]
    bell = lathe_y('trpbell', [(0.12, 0.0058), (0.4, 0.008), (0.5, 0.012), (0.56, 0.02), (0.6, 0.036), (0.615, 0.06), (0.618, 0.058)],
                   segs=S(12, 8), swatch='brass')
    bell.data.transform(Matrix.Translation((0, 0.0, -2 * a)))
    parts.append(bell)
    if LOD == 0:
        parts.append(ring('garland', 0.585, 0.03, 0.03, segs=10, swatch='gold'))
        parts[-1].data.transform(Matrix.Translation((0, 0, -2 * a)))
        b = P.ellipsoid('boss', (0, 0.3, -2 * a), (0.011, 0.016, 0.011), segs=8, rings=4, swatch='brass'); parts.append(b)
        parts.append(box('stay', (0, 0.3, -a), (0.005, 0.012, a), 'brass'))
        parts.append(lathe_y('mouthpiece', [(-0.06, 0.0), (-0.06, 0.012), (-0.055, 0.009), (-0.045, 0.005), (0.0, 0.0055)], segs=6, swatch='brass'))
    o = join(parts, 'trumpet')
    return o, {'mouth': Vector((0, -0.06 if LOD == 0 else 0, 0)), 'rh': Vector((0, 0.3, -a / 2)), 'lh': Vector((0, 0.45, -a / 2))}


TROMBONES = {'alto': (0.58, 0.95, 0.05), 'tenor': (0.70, 1.155, 0.0585), 'bass': (0.84, 1.26, 0.1145)}


def trombone(kind='tenor'):
    """Trombone: mouthpiece at the origin, slide forward +Y, bell yard back over the shoulder and the bell beside the
    slide facing forward. Overall lengths: alto 0.95 m, tenor 1.155 m, bass 1.26 m; bell rims 100, 117, 229 mm."""
    sl, overall, rim = TROMBONES[kind]
    g = 0.06 if kind != 'bass' else 0.07
    gb = g + 0.06 + rim * 0.6
    back = sl - overall
    sg = S(6, 4)
    bend = [(0, sl + 0.035 * math.sin(math.pi * i / S(6, 2)), -g / 2 + g / 2 * math.cos(math.pi * i / S(6, 2))) for i in range(1, S(6, 2))]
    slide = tube('slide', [(0, 0, 0), (0, sl, 0)] + bend + [(0, sl, -g), (0, 0.04, -g)], 0.0068, segs=sg)
    bbend = [(0, back - 0.05 * math.sin(math.pi * i / S(6, 2)), -g - (gb - g) / 2 + (gb - g) / 2 * math.cos(math.pi * i / S(6, 2))) for i in range(1, S(6, 2))]
    yard = tube('bellsec', [(0, 0.04, -g), (0, back, -g)] + bbend + [(0, back, -gb), (0, 0.0, -gb)], 0.0068, segs=sg)
    ry = overall * 0.47
    bell = lathe_y('tbbell', [(0.0, 0.0075), (ry * 0.6, 0.011), (ry * 0.85, 0.02), (ry * 0.95, rim * 0.5), (ry, rim), (ry - 0.003, rim * 0.96)],
                   segs=S(12, 8), swatch='brass')
    bell.data.transform(Matrix.Translation((0, 0, -gb)))
    parts = [slide, yard, bell]
    if LOD == 0:
        parts.append(box('stay', (0, 0.03, -g / 2), (0.006, 0.014, g), 'brass'))
        parts.append(box('stay', (0, sl * 0.55, -g / 2), (0.006, 0.014, g), 'brass'))
        parts.append(box('stay', (0, -0.05, -(g + gb) / 2), (0.006, 0.014, gb - g), 'brass'))
        parts.append(lathe_y('mouthpiece', [(-0.07, 0.0), (-0.07, 0.014), (-0.064, 0.011), (-0.05, 0.006), (0.0, 0.0068)], segs=6, swatch='brass'))
        parts.append(ring('garland', ry - 0.04, rim * 0.62 if kind != 'bass' else rim * 0.5, 0.025, segs=10, swatch='gold'))
        parts[-1].data.transform(Matrix.Translation((0, 0, -gb)))
    o = join(parts, 'trombone')
    return o, {'mouth': Vector((0, -0.07 if LOD == 0 else 0, 0)), 'lh': Vector((0, 0.02, -g - 0.05)), 'rh': Vector((0, sl * 0.55, -g / 2))}


# ----------------------------------------------------------------------------- percussion
def kettle(r, name):
    """Hand-screw kettledrum on its own three legs: copper bowl, calfskin head, iron counter-hoop, eight T-screws."""
    sg = S(16, 10)
    parts = []
    parts.append(P.lathe(name, [(0.0, 0.0), (r * 0.42, 0.015), (r * 0.78, 0.1), (r * 0.97, 0.25), (r * 1.0, 0.36), (r * 1.0, 0.39)], segs=sg, swatch='copper'))
    parts.append(P.lathe(name + '_head', [(r * 1.02, 0.392), (r * 0.6, 0.4), (0.0, 0.401)], segs=sg, swatch='drumhead'))
    parts.append(P.lathe(name + '_hoop', [(r * 1.0, 0.37), (r * 1.045, 0.37), (r * 1.045, 0.405), (r * 1.0, 0.405)], segs=sg, swatch='ebony'))
    nscr = S(8, 4)
    for i in range(nscr):
        a = 2 * math.pi * (i + 0.5) / nscr
        c = Vector((math.cos(a) * r * 1.075, math.sin(a) * r * 1.075, 0.33))
        tg = Vector((-math.sin(a), math.cos(a), 0))
        parts.append(tube('screw', [c, c + Vector((0, 0, 0.1))], 0.0045, segs=3, swatch='metal'))
        parts.append(tube('tee', [c + tg * 0.03 + Vector((0, 0, 0.1)), c - tg * 0.03 + Vector((0, 0, 0.1))], 0.0045, segs=3, swatch='metal'))
        if LOD == 0:
            parts.append(box('lug', (c.x * 0.985, c.y * 0.985, 0.3), (0.018, 0.018, 0.05), 'metal',
                             m=Matrix.Rotation(a, 4, 'Z')))
    for i in range(3):
        a = 2 * math.pi * i / 3 + 0.5
        parts.append(tube('leg', [(math.cos(a) * r * 0.75, math.sin(a) * r * 0.75, 0.12), (math.cos(a) * r * 1.02, math.sin(a) * r * 1.02, -0.37)],
                          0.012, segs=S(4, 3), swatch='metal'))
    o = join(parts, name)
    o.data.transform(Matrix.Translation((0, 0, 0.37)))
    return o


def timpani():
    """Pair of hand-screw kettledrums, heads 0.605 and 0.56 m, at about 0.77 m."""
    a = kettle(0.3025, 'timp_big'); b = kettle(0.28, 'timp_small')
    a.data.transform(Matrix.Translation((0.34, 0, 0)))
    b.data.transform(Matrix.Translation((-0.33, 0, 0)))
    return join([a, b], 'timpani')


def stick(name, ln=0.36, ball=0.018, swatch_ball='leather'):
    s = tube(name, [(0, 0, 0), (ln, 0, 0)], 0.006, segs=4, swatch='wood')
    h = P.ellipsoid(name + '_head', (ln, 0, 0), (ball, ball, ball), segs=S(6, 4), rings=S(4, 3), swatch=swatch_ball)
    return join([s, h], name)


def bass_drum():
    """Turkish bass drum, 580 mm across and 530 mm deep, rope-tensioned between wooden hoops; axis along X."""
    sg = S(16, 10)
    R = 0.29; D = 0.265
    parts = [P.lathe('bassdrum', [(R, -D), (R, D)], segs=sg, swatch='veneer')]
    for z in (D, -D):
        parts.append(P.lathe('bd_head', [(R, z), (0.0, z)] if z > 0 else [(0.0, z), (R, z)], segs=sg, swatch='drumhead'))
        parts.append(P.lathe('bd_hoop', [(R * 1.0, z - 0.03), (R * 1.04, z - 0.03), (R * 1.04, z + 0.008), (R * 1.0, z + 0.008)], segs=sg, swatch='wood_dark'))
    nr = S(12, 6)
    pts = []
    for i in range(nr * 2 + 1):
        a = 2 * math.pi * i / (nr * 2)
        z = (D - 0.03) * (1 if i % 2 == 0 else -1)
        pts.append((R * 1.045 * math.cos(a), R * 1.045 * math.sin(a), z))
    parts.append(tube('ropes', pts, 0.004, segs=3, swatch='ivory'))
    if LOD == 0:
        for i in range(nr):
            a = 2 * math.pi * (i + 0.5) / nr
            parts.append(box('ear', (R * 1.05 * math.cos(a), R * 1.05 * math.sin(a), D * 0.45), (0.02, 0.02, 0.05), 'leather', m=Matrix.Rotation(a, 4, 'Z')))
    o = join(parts, 'bassdrum')
    o.data.transform(Matrix.Rotation(math.radians(90), 4, 'Y'))  # heads left and right
    return o


def cymbal(name):
    """A 26 cm Turkish cymbal with its dome and a leather hand strap; normal along +Z (the outside)."""
    sg = S(16, 10)
    prof = [(0.0, 0.026), (0.02, 0.024), (0.035, 0.016), (0.045, 0.01), (0.13, 0.0), (0.13, -0.002), (0.045, 0.008), (0.035, 0.013), (0.02, 0.021), (0.0, 0.023)]
    o = P.lathe(name, prof, segs=sg, swatch='brass')
    P._merge(o)
    st = tube(name + '_strap', [(-0.025, 0, 0.026), (-0.012, 0, 0.05), (0.012, 0, 0.05), (0.025, 0, 0.026)], 0.006, segs=3, swatch='leather')
    return join([o, st], name)


def triangle():
    """Triangle of steel rod, sides about 0.28 m, open at one corner, with three jingle rings on the lower bar."""
    s = 0.28; h = s * math.sqrt(3) / 2
    pts = [(-s / 2 + 0.02, 0, 0.04), (0, 0, h), (s / 2, 0, 0), (-s / 2 + 0.03, 0, 0)]
    parts = [tube('triangle', pts, 0.0045, segs=S(5, 3), swatch='metal')]
    if LOD == 0:
        for i in range(3):
            x = -s / 4 + s / 4 * i
            rp = [(x + 0.012 * math.cos(2 * math.pi * j / 6), 0.0, -0.012 + 0.012 * math.sin(2 * math.pi * j / 6)) for j in range(6)]
            parts.append(tube('jingle', rp, 0.0018, segs=3, swatch='metal', closed=True))
        parts.append(tube('cord', [(0, 0, h), (0, 0, h + 0.06)], 0.002, segs=3, swatch='ivory'))
    return join(parts, 'triangle')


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

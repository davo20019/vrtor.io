"""The houses of the crooked block. Outlines from OpenStreetMap, heights from the laser survey, fronts measured in photos."""
import sys, json, numpy as np, mapbox_earcut as earcut
from shapely.geometry import Polygon, box, LineString
from shapely.ops import unary_union

WHITE, IRON = (.90, .89, .86), (.05, .05, .055)

class Wall:
    """One wall from a to b (plan x, z), outward normal n. Openings are cut out of it and set back with frames and glass."""
    def __init__(s, m, a, b, inside, y0, y1, col, mat='stucco'):
        s.m, s.a, s.b, s.col, s.mat, s.y0, s.y1 = m, np.array(a, 'f8'), np.array(b, 'f8'), col, mat, y0, y1; s.L = np.hypot(*(s.b - s.a)); s.d = (s.b - s.a) / s.L; s.n = np.array([-s.d[1], s.d[0]])
        if (np.array(inside) - (s.a + s.b) / 2) @ s.n > 0: s.n = -s.n
        s.holes = []
    def P(s, u, y, o=0): p = s.a + s.d * u + s.n * o; return (p[0], y, p[1])
    def face(s, mat, u0, u1, y0, y1, o, col, tile=1): s.m.add(mat, [s.P(u0, y0, o), s.P(u1, y0, o), s.P(u1, y1, o), s.P(u0, y1, o)], [[0, 1, 2], [0, 2, 3]], np.array([(u0, y0), (u1, y0), (u1, y1), (u0, y1)]) / tile, np.array(col), np.tile([s.n[0], 0, s.n[1]], (4, 1)))
    def bar(s, mat, u0, u1, y0, y1, o0, o1, col):
        """A block standing on the wall from depth o0 to o1."""
        s.face(mat, u0, u1, y0, y1, o1, col); D = np.array([s.d[0], 0, s.d[1]])
        for u, n in ((u0, -D), (u1, D)): s.m.add(mat, [s.P(u, y0, o0), s.P(u, y0, o1), s.P(u, y1, o1), s.P(u, y1, o0)], [[0, 1, 2], [0, 2, 3]], ((o0, y0), (o1, y0), (o1, y1), (o0, y1)), np.array(col), np.tile(n, (4, 1)))
        for y, n in ((y0, -1), (y1, 1)): s.m.add(mat, [s.P(u0, y, o0), s.P(u1, y, o0), s.P(u1, y, o1), s.P(u0, y, o1)], [[0, 1, 2], [0, 2, 3]], ((u0, o0), (u1, o0), (u1, o1), (u0, o1)), np.array(col), np.tile([0, float(n), 0], (4, 1)))
    def reveal(s, u0, u1, y0, y1, dep, col):
        D = np.array([s.d[0], 0, s.d[1]])
        for u, n in ((u0, D), (u1, -D)): s.m.add(s.mat, [s.P(u, y0, 0), s.P(u, y0, -dep), s.P(u, y1, -dep), s.P(u, y1, 0)], [[0, 1, 2], [0, 2, 3]], ((0, y0), (dep, y0), (dep, y1), (0, y1)), np.array(col), np.tile(n, (4, 1)))
        for y, n in ((y0, 1.), (y1, -1.)): s.m.add(s.mat, [s.P(u0, y, 0), s.P(u1, y, 0), s.P(u1, y, -dep), s.P(u0, y, -dep)], [[0, 1, 2], [0, 2, 3]], ((u0, 0), (u1, 0), (u1, dep), (u0, dep)), np.array(col), np.tile([0, n, 0], (4, 1)))
    def window(s, u, y, w, h, grid=(1, 1), panes=1, trim=.09, frame=WHITE, sill=True, arch=False, blind=0, shutters=None, dep=.11):
        """Centre u, sill height y. `panes` sashes side by side, each with grid (across, up) glazing bars."""
        u0, u1 = u - w / 2, u + w / 2
        if u0 < .05 or u1 > s.L - .05: return
        s.holes.append((u0, u1, y, y + h, arch)); s.reveal(u0, u1, y, y + h, dep, np.array(s.col) * .95); f = .05
        s.face('glass', u0, u1, y, y + h, -dep, (.55, .6, .62))
        if blind: s.face('blind', u0 + f, u1 - f, y + h * (1 - blind), y + h - f, -dep + .004, (.82, .80, .75))
        for a, b, c, d in ((u0, u1, y, y + f), (u0, u1, y + h - f, y + h), (u0, u0 + f, y + f, y + h - f), (u1 - f, u1, y + f, y + h - f)): s.bar('paint', a, b, c, d, -dep, -dep + .05, frame)
        pw = w / panes
        for i in range(1, panes): s.bar('paint', u0 + i * pw - .035, u0 + i * pw + .035, y + f, y + h - f, -dep, -dep + .05, frame)
        for i in range(panes):
            for j in range(1, grid[0]): c = u0 + pw * (i + j / grid[0]); s.bar('paint', c - .014, c + .014, y + f, y + h - f, -dep, -dep + .03, frame)
        for j in range(1, grid[1]): c = y + h * j / grid[1]; s.bar('paint', u0 + f, u1 - f, c - .014, c + .014, -dep, -dep + .028, frame)
        if trim:
            for a, b, c, d in ((u0 - trim, u1 + trim, y + h, y + h + trim), (u0 - trim, u0, y, y + h), (u1, u1 + trim, y, y + h)): s.bar('paint', a, b, c, d, 0, .035, frame)
        if sill: s.bar('paint', u0 - trim - .03, u1 + trim + .03, y - .08, y, 0, .09, frame)
        if arch: s.fan(u, y + h, w, frame)
        if shutters:
            for a in (u0 - trim - w * .36, u1 + trim):
                s.bar('paint', a, a + w * .36, y - .02, y + h + .04, 0, .045, shutters)
                for q in np.arange(y + .08, y + h - .05, .09): s.bar('paint', a + .05, a + w * .36 - .05, q, q + .03, .045, .058, np.array(shutters) * 1.25)
    def fan(s, u, y, w, frame):
        t = np.linspace(0, np.pi, 13); r = w / 2; c = s.P(u, y, .012)
        s.m.add('glass', [c] + [s.P(u + r * np.cos(a), y + r * np.sin(a), .012) for a in t], [[0, i, i + 1] for i in range(1, 13)], None, (.5, .55, .57), np.tile([s.n[0], 0, s.n[1]], (14, 1)))
        for a0, a1 in zip(t[:-1], t[1:]): s.m.tube('paint', [s.P(u + (r + .04) * np.cos(a0), y + (r + .04) * np.sin(a0), .03), s.P(u + (r + .04) * np.cos(a1), y + (r + .04) * np.sin(a1), .03)], .05, 6, frame)
        for a in t[3:-3:3]: s.m.tube('paint', [s.P(u, y, .03), s.P(u + r * np.cos(a), y + r * np.sin(a), .03)], .015, 4, frame)
    def garage(s, u, y, w, h, col, cols=4, rows=4, dep=.18):
        u0, u1 = u - w / 2, u + w / 2; s.holes.append((u0, u1, y, y + h, False)); s.reveal(u0, u1, y, y + h, dep, np.array(s.col) * .9); s.face('paint', u0, u1, y, y + h, -dep, np.array(col) * .8); g = .05
        for i in range(cols):
            for j in range(rows): s.bar('paint', u0 + w * i / cols + g, u0 + w * (i + 1) / cols - g, y + h * j / rows + g * .7, y + h * (j + 1) / rows - g * .7, -dep, -dep + .03, col)
    def door(s, u, y, w, h, col, glazed=False, frame=WHITE):
        if glazed: return s.window(u, y, w, h, (3, 5), 1, .1, frame, False)
        s.garage(u, y, w, h, col, 2, 3, .16)
        for a, b, c, d in ((u - w / 2 - .11, u + w / 2 + .11, y + h, y + h + .11), (u - w / 2 - .11, u - w / 2, y, y + h), (u + w / 2, u + w / 2 + .11, y, y + h)): s.bar('paint', a, b, c, d, 0, .05, frame)
        s.m.box('metal', s.P(u + w * .36, y + 1.0, -.1), (.06, .06, .06), 0, (.7, .6, .35))
    def band(s, y, h, o, col, u0=0, u1=None): s.bar('paint', u0, s.L if u1 is None else u1, y, y + h, 0, o, col)
    def balcony(s, u, y, w, dep, col, rail='solid', h=1.0):
        s.bar(s.mat, u - w / 2, u + w / 2, y - .2, y, 0, dep, col)
        if rail == 'solid':
            for a, b, o0, o1 in ((u - w / 2, u + w / 2, dep - .1, dep), (u - w / 2, u - w / 2 + .1, 0, dep - .1), (u + w / 2 - .1, u + w / 2, 0, dep - .1)): s.bar(s.mat, a, b, y, y + h, o0, o1, col); s.bar(s.mat, a, b, y, y + h, o1, o0, col) if False else None
        else:
            R = [s.P(u - w / 2, y + h, 0), s.P(u - w / 2, y + h, dep), s.P(u + w / 2, y + h, dep), s.P(u + w / 2, y + h, 0)]; s.m.tube('metal', R, .022, 6, rail)
            for a, b in zip(R[:-1], R[1:]):
                a, b = np.array(a), np.array(b)
                for t in np.arange(0, 1, .20 / np.linalg.norm(b - a)): p = a + (b - a) * t; s.m.tube('metal', [p - (0, h, 0), p], .014, 4, rail)
    def close(s):
        """The wall itself, with its openings cut out, in half-metre rows so baked light has somewhere to fall."""
        g = box(0, s.y0, s.L, s.y1).difference(unary_union([box(a, c, b, d) for a, b, c, d, _ in s.holes]) if s.holes else Polygon())
        for i in np.arange(0, s.L, 1.0):
            for j in np.arange(s.y0, s.y1, 1.0):
                q = g.intersection(box(i, j, i + 1, j + 1))
                for r in getattr(q, 'geoms', [q]):
                    if r.geom_type != 'Polygon' or r.area < 1e-5: continue
                    R = [np.array(r.exterior.coords)[:-1]] + [np.array(e.coords)[:-1] for e in r.interiors]; v = np.concatenate(R); t = earcut.triangulate_float64(v, np.cumsum([len(e) for e in R]).astype('u4')).reshape(-1, 3).astype('i8')
                    s.m.add(s.mat, [s.P(a, b) for a, b in v], t, v, np.array(s.col), np.tile([s.n[0], 0, s.n[1]], (len(v), 1)))

def outlines(D):
    sys.path.insert(0, D + '/tools'); from local import OSM, L
    return {e['id'] % 10000: np.array([L(q['lon'], q['lat']) for q in e['geometry']], 'f8')[:-1] for e in OSM if e['type'] == 'way' and e.get('tags', {}).get('building')}

# key: roof height, base colour, material, roof colour, parapet, storey height; `fronts` picks the edges worked out by hand below.
SPEC = {
    2506: dict(roof=98.6, col=(.63, .62, .60), rc=(.42, .41, .39), st=3.0), 2510: dict(roof=89.8, col=(.88, .87, .84), rc=(.42, .44, .47), st=2.95), 2543: dict(roof=81.5, col=(.45, .40, .35), rc=(.45, .44, .42), st=2.9),
    2532: dict(roof=78.2, col=(.70, .67, .58), rc=(.55, .55, .54), st=2.9), 2519: dict(roof=79.6, col=(.70, .67, .58), rc=(.60, .60, .58), st=2.95), 2561: dict(roof=75.1, col=(.60, .34, .25), rc=(.48, .46, .42), st=2.8, mat='siding'),
    2539: dict(roof=74.8, col=(.78, .50, .42), rc=(.35, .27, .22), st=2.95), 2553: dict(roof=73.1, col=(.64, .62, .60), rc=(.56, .57, .59), st=2.9), 2557: dict(roof=68.0, col=(.68, .70, .61), rc=(.80, .80, .80), st=2.85), 2541: dict(roof=65.7, col=(.68, .70, .61), rc=(.82, .82, .82), st=2.85),
    699: dict(roof=95.0, col=(.33, .28, .24), rc=(.85, .85, .84), st=3.1, mat='siding'), 702: dict(roof=87.1, col=(.52, .52, .51), rc=(.45, .46, .46), st=3.0), 707: dict(roof=84.7, col=(.86, .86, .85), rc=(.52, .56, .60), st=2.9),
    8814: dict(roof=80.2, col=(.70, .56, .34), rc=(.88, .88, .87), st=3.0), 8811: dict(roof=79.0, col=(.42, .60, .72), rc=(.80, .72, .60), st=3.0), 8810: dict(roof=74.9, col=(.78, .71, .60), rc=(.25, .25, .26), st=2.95),
    8808: dict(roof=73.9, col=(.86, .85, .82), rc=(.78, .78, .79), st=2.9), 8809: dict(roof=71.3, col=(.50, .39, .33), rc=(.86, .86, .86), st=2.95), 8815: dict(roof=69.5, col=(.85, .84, .80), rc=(.80, .81, .83), st=2.9)}

def generic(w, st, hs, rng, style):
    """A plausible window rhythm where no photo shows the wall: used on sides and backs only."""
    n = max(1, int(w.L // 3.2)); lo = max(hs)
    for y in np.arange(w.y1 - st + .85, lo + .6, -st):
        for k in range(n):
            if w.L > 1.6 and rng.random() < .86: w.window((k + .5) * w.L / n, y, min(1.35, w.L / n * .55), 1.35, **style)

def build(D, m, h):
    B = outlines(D); rng = np.random.default_rng(7); done = []
    for k, s in SPEC.items():
        p = B[k]; pg = Polygon(p).buffer(0); done.append(pg); c = pg.representative_point().coords[0]; top = s['roof']; walls = {}
        for i in range(len(p)):
            a, b = p[i], p[(i + 1) % len(p)]
            if np.hypot(*(b - a)) < .12: continue
            hs = h(np.linspace(a[0], b[0], 9), np.linspace(a[1], b[1], 9)); q = (a + b) / 2; d = (b - a) / np.hypot(*(b - a)); n = np.array([-d[1], d[0]]); inside = q - n * .3 if pg.contains(LineString([q - n * .3, q - n * .31])) else q + n * .3
            walls[i] = (Wall(m, a, b, inside, float(hs.min()) - .6, top, s['col'], s.get('mat', 'stucco')), hs)
        FRONT.get(k, lambda *_: None)(m, walls, h, top)
        for i, (w, hs) in walls.items():
            if not w.holes and not getattr(w, 'blank', False): generic(w, s['st'], hs, rng, dict(grid=(2, 2), blind=float(rng.choice([0, .3, .5]))))
            w.close(); w.bar('paint', -.04, w.L + .04, top, top + .22, -.22, .05, np.minimum(1, np.array(s['col']) * 1.12))
        m.floor('roof', pg.buffer(-.18), lambda x, z: np.full(np.shape(x), top + .06), 3.0, col=s['rc'])
    # The brick footing beside the north steps at the top of the block.
    for x in np.arange(-67, -48.5, 1.): z = -3.2; e = [q for q in done if q.contains(LineString([(x, 4), (x, 4.1)]))]; z = min([q.intersection(LineString([(x, -9), (x, 4)])).bounds[1] for q in e if not q.intersection(LineString([(x, -9), (x, 4)])).is_empty] or [z]); y = float(h(x, z - .4)); m.box('stepbrick', (x, y + .9, z - .1), (1.0, 3.4, .16), 0, (1, 1, 1))
    return done

FRONT = {}
def front(k):
    def f(g): FRONT[k] = g; return g
    return f

def edge(W, side):
    """The walls facing one way ('n', 's', 'e'), longest first."""
    v = dict(n=(0, 1), s=(0, -1), e=(1, 0), w=(-1, 0))[side]; r = [w for w, _ in W.values() if w.n @ np.array(v) > .8]; return sorted(r, key=lambda w: -w.L)

def flip(w, u):
    """Metres from the wall's west (or south) end, whichever way its outline was drawn."""
    return u if w.d[np.abs(w.d).argmax()] > 0 else w.L - u

@front(2541)  # the sage-green flats at Leavenworth: downhill wall measured from the air (metres from its south end)
def _(m, W, h, top):
    w = edge(W, 'e')[0]; g = (.10, .17, .13)
    for y in (62.9, 59.9, 57.0): w.window(flip(w, 1.9), y, 3.0, 1.75, (1, 1), 3); w.band(y - .42, .22, .45, (.55, .57, .48), *sorted((flip(w, .1), flip(w, 3.8))))
    for y in (63.1, 60.1, 57.1): w.window(flip(w, 10.4), y, 2.4, 1.5, (1, 1), 2)
    w.window(flip(w, 4.9), 57.0, 1.0, 1.7, (3, 4)); w.window(flip(w, 6.9), 56.9, 1.5, 1.9, (1, 1), 2)
    for u, l in ((1.4, 2.6), (4.8, 2.7), (9.4, 5.0)): w.garage(flip(w, u if u > 1.4 else 1.5), 53.7, l, 2.3, g, 6, 3)
    n = edge(W, 'n')[0]
    for y in (63.4, 60.4, 57.4):
        n.window(flip(n, 2.6), y, 1.5, 1.5, (1, 1), 2); n.window(flip(n, 6.6), y + .3, .8, 1.0); n.window(flip(n, 10.0), y, 2.0, 1.5, (1, 1), 2); n.band(y + 1.75, .14, .75, (.50, .50, .44), *sorted((flip(n, 1.4), flip(n, 4.0))))
    for y in (63.2, 60.1): n.balcony(flip(n, 10.0), y, 3.0, 1.5, n.col)

@front(2557)
def _(m, W, h, top):
    n = edge(W, 'n')[0]
    for y in (65.4, 62.4, 59.4):
        for u in (2.2, 6.6, 11.0): n.window(flip(n, u), y, 1.9, 1.45, (1, 1), 2); n.band(y + 1.7, .14, .8, (.50, .50, .44), *sorted((flip(n, u - 1.4), flip(n, u + 1.4))))
    n.balcony(flip(n, 13.2), 62.0, 2.6, 1.5, n.col)

@front(2553)  # grey flats, 1025: three full-height bays of big windows
def _(m, W, h, top):
    for n in edge(W, 'n'):
        for y in (70.6, 67.6, 64.6):
            for u in np.arange(1.5, n.L - 1, 2.8): n.window(u, y, 2.0, 1.55, (1, 1), 2, blind=.4)
        n.band(top - .35, .3, .5, (.86, .85, .83))
    e = edge(W, 'e')[0]
    for u, l in ((13.0, 1.5), (15.1, 2.0), (17.3, 1.5)): e.window(flip(e, u), 71.9 - .2, l, 1.3, blind=.95)

@front(2539)  # 1033 to 1037: pink stucco, tiled eave, arched stair window, tower of small bays
def _(m, W, h, top):
    n = edge(W, 'n')[0]; x = n.L / 10.4; tile(m, n, top)
    n.window(flip(n, 3.0 * x), 68.4, 1.0, 2.7, (3, 5), arch=True)
    for y in (71.3, 68.0, 65.0): n.window(flip(n, 5.6 * x), y, 1.35, 1.2, (3, 3), arch=y != 68.0); n.window(flip(n, 7.8 * x), y, .8, 1.35, (2, 3)); n.window(flip(n, 9.2 * x), y, 1.2, 1.35)
    y = float(h(*n.P(flip(n, 2.9 * x), 0, .4)[::2])); n.door(flip(n, 2.9 * x), y + .3, 1.0, 2.1, (.12, .08, .06), frame=(.9, .85, .78)); n.fan(flip(n, 2.9 * x), y + 2.4, 1.0, (.9, .85, .78))

def tile(m, w, top, depth=1.5, rise=.75):
    """A skirt of clay barrel tiles along a wall head."""
    for u in np.arange(.1, w.L, .24):
        t = np.random.default_rng(int(u * 100)).random(); c = np.array((.62, .27, .15)) * (.75 + .5 * t); m.tube('tile', [w.P(u, top - .12, .42), w.P(u, top + rise, -depth + .4)], .115, 7, c)
    a, b = w.P(0, top - .14, .4), w.P(w.L, top - .14, .4); c, d = w.P(w.L, top + rise - .02, -depth + .4), w.P(0, top + rise - .02, -depth + .4); m.add('tile', [a, b, c, d], [[0, 1, 2], [0, 2, 3]], None, (.35, .16, .1), np.tile([w.n[0] * .4, .9, w.n[1] * .4], (4, 1)))

@front(2561)  # 1047 and 1049: redwood red, long strips of white windows under a deep white fascia
def _(m, W, h, top):
    n = edge(W, 'n')[0]
    for y in (72.3, 69.2): n.window(flip(n, n.L * .30), y, 3.6, 1.5, (1, 1), 4); n.window(flip(n, n.L * .76), y, 3.0, 1.5, (1, 1), 3)
    n.band(top - .3, .4, .6, WHITE)

@front(2519)  # 1055 and 1057: cream stucco with gridded windows, a garage and a glazed door
def _(m, W, h, top):
    for n in edge(W, 'n')[:3]:
        for y in (76.6, 73.5): n.window(n.L / 2, y, min(3.2, n.L - .5), 1.75, (4, 4), 2 if n.L > 2.4 else 1, trim=.05, blind=.6)
    n = edge(W, 'n')[0]; y = float(h(*n.P(n.L / 2, 0, .5)[::2])); n.garage(n.L / 2, y + .02, min(2.6, n.L - .4), 2.1, WHITE, 1, 5)

@front(2532)
def _(m, W, h, top):
    n = edge(W, 'n')[0]; n.window(flip(n, 2.2), 75.3, 2.6, 1.6, (5, 4), blind=.7); n.window(flip(n, 5.0), 75.3, 1.2, 1.6, (3, 4)); y = float(h(*n.P(n.L / 2, 0, .5)[::2])); n.door(flip(n, 4.6), y + .1, 1.4, 2.3, None, True)

@front(8811)  # 1040: pale blue half-timbering, casements, a wide garage, an iron-railed roof terrace
def _(m, W, h, top):
    n = edge(W, 's')[0]; t = (.055, .09, .15); y0 = float(h(*n.P(n.L / 2, 0, .6)[::2])); f = lambda u: flip(n, u)
    n.garage(f(5.6), y0 + .05, 3.0, 2.15, (.42, .60, .72), 4, 4); n.door(f(9.4), y0 + .1, .95, 2.1, None, True); n.door(f(2.3), y0 + 1.0, 1.1, 2.2, (.08, .05, .04), frame=t)
    n.window(f(5.4), y0 + 3.3, 3.9, 1.3, (2, 4), 5, frame=WHITE, blind=.9, trim=.12); n.window(f(5.8), y0 + 6.3, 3.0, 1.25, (2, 4), 3, trim=.12); n.window(f(9.3), y0 + 6.0, .85, 1.25, (2, 4), 1); n.window(f(9.3), y0 + 3.4, .85, 1.1, (2, 3))
    for y in (y0 + 2.75, y0 + 5.0, y0 + 8.0, y0 + 9.0, top - .25): n.band(y, .16, .05, t)
    for u in np.arange(.1, n.L, 1.12): n.bar('paint', u, u + .13, y0 + 8.0, y0 + 9.0, 0, .045, t)
    for u in (.05, 3.4, 7.9, n.L - .2): n.bar('paint', f(u) - .08, f(u) + .08, y0, top, 0, .05, t)
    for u, a, b, s in ((4.2, 5.2, 6.1, 1), (7.0, 5.2, 6.1, -1), (3.9, 2.0, 2.75, 1), (7.2, 2.0, 2.75, -1), (8.5, 7.3, 9.0, 1), (10.2, 7.3, 9.0, -1), (4.4, 8.1, 9.0, 1), (5.5, 8.1, 9.0, -1), (6.7, 8.1, 9.0, 1)):
        d = (b - a) * .8 * s / 2; m.tube('paint', [n.P(f(u) - d, y0 + a, .02), n.P(f(u) + d, y0 + b, .02)], .06, 4, t)
    n.balcony(n.L / 2, y0 + 9.15, n.L - .3, 1.3, np.array(n.col), IRON, 1.0)

@front(8810)  # 1028 and 1030: cream moderne with two solid terraces
def _(m, W, h, top):
    n = edge(W, 's')[0]; y0 = float(h(*n.P(n.L / 2, 0, .6)[::2]))
    n.garage(flip(n, 2.6), y0 + .05, 3.0, 2.1, (.80, .74, .64), 4, 4); n.window(n.L / 2, y0 + 3.6, n.L - 1.2, 1.7, (1, 1), 8); n.window(flip(n, 2.4), y0 + 6.9, 2.6, 1.7, (1, 1), 3); n.window(flip(n, 5.8), y0 + 6.7, 1.4, 1.9, (1, 1), 2)
    n.balcony(n.L / 2, y0 + 6.2, n.L, 1.4, n.col); n.band(top - .3, .25, .8, WHITE)

@front(8808)  # 1016 and 1018: white, corner glazing under a thin overhanging roof
def _(m, W, h, top):
    n = edge(W, 's')[0]
    for y in (71.4, 68.3): n.window(n.L / 2, y, n.L - 1.2, 1.55, (1, 1), 4, frame=(.45, .48, .42))
    n.band(top - .2, .2, .9, WHITE); e = edge(W, 'e')[0]
    for y in (71.4, 68.4): e.window(flip(e, 2.3), y, 3.4, 1.6, (1, 1), 2, frame=(.45, .48, .42)); e.window(flip(e, 8.4), y, 1.2, 1.4, frame=(.45, .48, .42)); e.window(flip(e, 11.8), y + .2, .9, 1.0, frame=(.45, .48, .42))

@front(8809)  # 1010: brown Mediterranean; its east wall measured from the air
def _(m, W, h, top):
    e = edge(W, 'e')[0]; b = (.10, .11, .14); c = (.86, .80, .70); tile(m, e, top)
    for u in (2.9, 5.5): e.window(flip(e, u), 70.1 - .1, 1.15, 1.45 - .5, (3, 3), frame=c, shutters=b)
    for u in (2.05, 3.4): e.window(flip(e, u), 66.6, 1.0, 1.75, (3, 4), frame=b, trim=.05, arch=True, sill=False)
    e.balcony(flip(e, 2.7), 66.4, 2.8, .7, e.col, IRON, .85); e.window(flip(e, 2.9), 63.7, 1.5, 2.2, (2, 4), 2, frame=b, trim=.06, sill=False); e.window(flip(e, 8.9), 69.5, .95, 1.35, (2, 4), frame=c); e.window(flip(e, 9.0), 66.3, 1.1, 1.6, (2, 4), frame=c)
    for n in edge(W, 's')[:2]:
        tile(m, n, top)
        for u in np.arange(1.3, n.L - .6, 2.1): n.window(u, 69.3, .95, 1.4, (3, 4), frame=c, shutters=b if n.L > 4 else None); n.window(u, 66.0, 1.0, 1.7, (3, 4), frame=c, arch=True)

@front(8814)  # 4 Montclair Terrace: ochre walls under a slate mansard with arched dormers
def _(m, W, h, top):
    dk = (.06, .055, .055)
    for d in 'sew':
        for n in edge(W, d)[:1]:
            for u in np.arange(1.7, n.L - .9, 2.45): n.window(u, top - 5.6, 1.05, 1.9, (2, 3), frame=dk, trim=.1); n.window(u, top - 8.6, 1.05, 1.7, (2, 3), frame=dk, trim=.1)
            n.band(top - 2.9, .32, .42, dk)
            for u in np.arange(.5, n.L, 1.2): n.bar('paint', u - .08, u + .08, top - 3.2, top - 2.9, 0, .36, dk)
            a, b, c_, e = n.P(0, top - 2.55, .3), n.P(n.L, top - 2.55, .3), n.P(n.L, top + .05, .06), n.P(0, top + .05, .06); m.add('slate', [a, b, c_, e], [[0, 1, 2], [0, 2, 3]], ((0, 0), (n.L, 0), (n.L, 2.7), (0, 2.7)), (.42, .43, .45), np.tile([n.n[0], .1, n.n[1]], (4, 1)))

@front(699)  # 2310 Hyde: brown boards, wide bronze-framed glass
def _(m, W, h, top):
    for d in 'se':
        for n in edge(W, d)[:2]:
            for y in np.arange(top - 2.6, max(n.y0 + 1.4, top - 12), -3.1):
                for u in np.arange(1.9, n.L - 1.2, 3.6): n.window(u, y, 2.7, 1.9, (1, 1), 2, frame=(.12, .10, .09), trim=.05)

@front(2506)  # the tall corner at Hyde
def _(m, W, h, top):
    for n in edge(W, 'n')[:2]:
        for y in np.arange(top - 2.1, n.y0 + 6, -3.0):
            for u in np.arange(1.5, n.L - .8, 2.7): n.window(u, y, 1.5, 1.6, (1, 2), 2, blind=.4)

@front(2510)  # 1075 and 1079
def _(m, W, h, top):
    for n in edge(W, 'n')[:4] + edge(W, 'e')[:1]:
        for y in np.arange(top - 2.3, n.y0 + 3.2, -2.95):
            for u in np.arange(1.2, n.L - .5, 2.4): n.window(u, y, 1.45, 1.6, (2, 3), 1 if n.L < 2.6 else 2, blind=.35)

if __name__ == '__main__':
    from mesh import Mesh; from ground import load; D = sys.argv[1]
    m = Mesh(); build(D, m, load(D)); q = m.merged(); t = {}
    for k, v in q.items(): t[k[0]] = t.get(k[0], 0) + len(v[4])
    print('house triangles', t, sum(t.values()))

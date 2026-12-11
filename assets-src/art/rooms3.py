"""The two biggest rooms: the Terracotta Army's Pit 1 and the Sistine Chapel.

    blender -b --factory-startup --python-exit-code 1 --python rooms3.py -- qin [--fast|--look]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rooms import *  # noqa: F403
from rooms import run
from mathutils import noise as mnoise, Vector as Vec

LOOKS = {
    'sistine': [((0, -38, 1.6), (0, -5, 8), 95), ((0, -14, 1.6), (0, 0, 8), 80), ((0, -22, 1.6), (.1, -19, 18), 100), ((-3, -8, 1.6), (6, -30, 6), 85), ((0, -20, 16), (0, -2, 13), 85)],
    'qin': [((0, -1.5, 6.7), (0, 22, 1.0), 75), ((0, .9, 1.6), (2, 8, 1.6), 75), ((5.7, 20, 1.7), (5.2, 40, 1.6), 75), ((32, 20, 6.7), (-5, 40, 2), 75)],
}


# ---------------------------------------------------------------- the Terracotta Army

def faces_to(o, want):
    """Turns round the faces of o whose normal is against want(middle) -> a direction."""
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.dot(Vec(want(f.calc_center_median()))) < 0])
    bm.to_mesh(me); bm.free(); me.update()
    return o


def weld(o):
    """Joins the faces' shared corners, so that a wall built in pieces is one for the light."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(o.data); bm.free(); o.data.update()
    return o


def qin():
    """Pit 1 after plans and photographs: 230 x 62 m over all, about 5 m deep, ten walls of rammed earth 2.5 m thick
    between corridors 3.2 m wide. The walls' worn shapes, the hall's height and its trusses are estimates."""
    from qin_layout import ENDS, FRONT, HALF, PITCH, WALL, army
    wall = mat('bk_wall', image=tex('qin_wall.jpg'), scale=3.1); top = mat('bk_top', image=tex('qin_top.jpg'), scale=1.9)
    soil = mat('bk_soil', image=tex('qin_soil.jpg'), scale=2.3); brick = mat('bk_floor_pit', image=tex('qin_brick.jpg'), scale=1.12, rough=.95)
    dust = mat('bk_floor_dust', image=tex('qin_dust.jpg'), scale=2.2, rough=.95); pav = mat('bk_floor_walk', image=tex('qin_paving.jpg'), scale=2, rough=.8)
    white = mat('bk_white', '#d9d9d4'); steel = mat('bk_steel', '#8f9290'); dark = mat('em_truss', '#2c2b2b', emit=1)
    roof = mat('em_roof', image=tex('qin_roof.jpg'), emit=.95, scale=3); glass = mat('em_glass', image=tex('qin_glass.jpg'), emit=1.0, scale=2.4)
    win = mat('em_window', image=tex('qin_window.jpg'), emit=.9, scale=2); small = mat('em_small', '#9fd6c4', emit=1)
    mat('oc_clay', '#95908c'); mat('oc_roof', '#1d1412')
    L, HX, Y0, Y1, G = 196.0, 36.0, -14.0, 212.0, 5.0         # the pit's far end, the hall's side, its ends; the ground over the pit's floor

    def n(x, y, f=1.0, seed=0):
        return mnoise.noise(Vec((x * f, y * f, seed * 7.3)))

    # ---- the walls, worn, with the roof's logs printed in their tops
    ys = list(np.arange(FRONT, 38, .15)) + list(np.arange(38, 60, .5)) + list(np.arange(60, L + .1, 2.0))
    across = [(-1.36, 0), (-1.27, .95), (-1.20, 1.9), (-1.02, 2.55), (-.72, 2.86), (0, 3.0), (.72, 2.86), (1.02, 2.55), (1.20, 1.9), (1.27, .95), (1.36, 0)]
    def wall_mesh(cx, seed):
        vs, fs, ms = [], [], []
        m = len(across)
        for y in ys:
            worn = max(0, n(cx, y, .16, seed)) * .9 + .25 * n(cx, y, .5, seed + 1)
            if y > 60: worn = worn * .5 + .1
            end = min(1, max(0, (y - FRONT) / .5)) ** .5
            for k, (dx, z) in enumerate(across):
                z2 = z * (1 - .16 * max(0, worn) * (z / 3))
                if z > 2.5:
                    z2 += .075 * abs(math.sin(y * math.pi / .6)) * max(0, min(1, .7 + n(cx + dx, y, .35, seed + 2) * 1.6)) * (y < 60) + .05 * n(cx + dx, y, 1.6, seed + 3)
                x2 = cx + dx * (1 - .12 * max(0, worn) * (z / 3)) + (.05 * n(y, z, 1.1, seed + 4 + k) + .04 * n(y, z * 3, 3.3, seed + k)) * (z > 0)
                vs.append((x2, y + (0 if end > .9 else .1 * n(dx, z, 2, seed)), z2 * end))
        for i in range(len(ys) - 1):
            for k in range(m - 1):
                fs.append([i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k][::-1]); ms.append(top if 3 <= k <= 6 and ys[i] > FRONT + .8 else wall)
        o = mesh('wall', vs, fs, ms, True, [[((vs[j][0] / 3.1, vs[j][2] / 3.1) if q == wall and f[0] < 5 * m else (vs[j][1] / 3.1, (vs[j][0] * .6 + vs[j][2]) / 3.1) if q == wall else (vs[j][0] / 1.9, vs[j][1] / 1.9)) for j in f] for f, q in zip(fs, ms)])
        faces_to(o, lambda c: (c.x - cx, -1 if c.y < FRONT + .2 else 0, c.z - 1.6))
    for w in range(10):
        wall_mesh((w - 4.5) * PITCH, w)

    # ---- the floors, and beyond the men the corridors still full of earth
    F = FRONT + .1
    quad('front', (-HALF, 0, 0), (HALF, 0, 0), (HALF, F, 0), (-HALF, F, 0), brick)
    lanes = [((c - 4) * PITCH - 1.62, (c - 4) * PITCH + 1.62, ENDS[c] + 2) for c in range(9)] + [(-HALF, -26.85, 46), (26.85, HALF, 46)]
    for k, (x0, x1, e) in enumerate(lanes):
        quad('lane', (x0, F, 0), (x1, F, 0), (x1, e, 0), (x0, e, 0), brick)
        yy = list(np.arange(e, e + 8, .4)) + list(np.arange(e + 8, L + .1, 2.0))
        def fill(x, y, x0=x0, x1=x1, e=e, k=k):
            t = min(1, (y - e) / 7.5)
            h = t * t * (3 - 2 * t) * (1.1 + .5 * n(x, y, .12, k + 30)) + min(1, t) * (.22 * n(x, y, .7, k) + .12 * n(x, y, 2.1, k + 9)) * min(1, (y - e) / 1.5)
            h += 1.2 * min(1, max(0, (y - 75 - 6 * k % 11) / 12))
            return (x, y, max(0, h))
        faces_to(grid('fill', fill, list(np.linspace(x0, x1, 6)), yy, soil, True), lambda c: (0, 0, 1))

    # ---- the pit's sides: cut earth, to the ground
    def side(p, q, seed):
        p, q = Vec(p), Vec(q); d = (q - p); k = max(2, int(d.length / 1.2)); nrm = Vec((-d.y, d.x, 0)).normalized()
        faces_to(grid('side', lambda u, z: tuple(p + d * u + nrm * ((.10 * n(u * d.length, z, .6, seed) + .18) * min(1, (G - z) / .6)) + Vec((0, 0, z))), list(np.linspace(0, 1, k + 1)), [0, .6, 1.4, 2.4, 3.4, 4.3, 4.85, G], wall, True, True), lambda c: (-c.x if abs(c.x) > HALF - 1.5 else 0, 80 - c.y if c.y < 1.5 or c.y > L - 1.5 else 0, 0))
    side((-HALF, L, 0), (-HALF, 0, 0), 1); side((-HALF, 0, 0), (HALF, 0, 0), 2); side((HALF, 0, 0), (HALF, L, 0), 3); side((HALF, L, 0), (-HALF, L, 0), 4)

    # ---- round it, the ground: a strip of earth, the rail, the paving
    e = 1.1
    for x0, x1, y0, y1, m in ((-HALF - e, HALF + e, -e, 0, soil), (-HALF - e, -HALF, 0, L, soil), (HALF, HALF + e, 0, L, soil), (-HALF, HALF, L, L + e, soil),
                              (-HX, HX, Y0, -e, pav), (-HX, -HALF - e, -e, Y1, pav), (HALF + e, HX, -e, Y1, pav), (-HALF - e, HALF + e, L + e, Y1, pav)):
        quad('ground', (x0, y0, G), (x1, y0, G), (x1, y1, G), (x0, y1, G), m)
    def rail(p, q):
        p, q = Vec(p), Vec(q); d = q - p; k = max(1, round(d.length / 2.2))
        ax = abs(d.x) > abs(d.y)
        for z, r in ((1.08, .035), (.72, .016), (.36, .016)):
            (x0, x1), (y0, y1) = sorted((p.x, q.x)), sorted((p.y, q.y))
            box('bar', x0 - (0 if ax else r), x1 + (0 if ax else r), y0 - (r if ax else 0), y1 + (r if ax else 0), G + z - r, G + z + r, steel)
        for i in range(k + 1):
            c = p + d * (i / k)
            if c.y < 110:
                box('post', c.x - .03, c.x + .03, c.y - .03, c.y + .03, G, G + 1.05, steel, skip='zZ')
    X = HALF + e
    rail((-X, -e, 0), (X, -e, 0)); rail((-X, -e, 0), (-X, L + e, 0)); rail((X, -e, 0), (X, L + e, 0))

    # ---- the hall: white walls, a band of windows, the arched roof on its trusses
    EZ, CZ = 10.2, 22.5
    R = ((CZ - EZ) ** 2 + HX ** 2) / (2 * (CZ - EZ))
    arc = lambda x, off=0: (x * (R - off) / R, CZ - R + math.sqrt(R * R - x * x) * (R - off) / R)      # (x, z)
    for s in (-1, 1):
        a, b = (Y0, Y1) if s > 0 else (Y1, Y0)
        quad('hw', (s * HX, a, G), (s * HX, b, G), (s * HX, b, 7.4), (s * HX, a, 7.4), white)
        quad('hb', (s * HX, a, 7.4), (s * HX, b, 7.4), (s * HX, b, 9.8), (s * HX, a, 9.8), win)
        quad('he', (s * HX, a, 9.8), (s * HX, b, 9.8), (s * HX, b, EZ), (s * HX, a, EZ), white)
    xs = [-36, -31, -26, -21, -16, -11, -6, -2.2, 2.2, 6, 11, 16, 21, 26, 31, 36]
    for a, b in zip(xs, xs[1:]):
        (xa, za), (xb, zb) = arc(a), arc(b)
        m = glass if a == -2.2 else roof
        run0, run1 = a, b
        quad('roof', (xa, Y1, za), (xb, Y1, zb), (xb, Y0, zb), (xa, Y0, za), m, uv=[(run0 / 3, Y1 / 3), (run1 / 3, Y1 / 3), (run1 / 3, Y0 / 3), (run0 / 3, Y0 / 3)] if m == roof else [(0, Y1 / 2.4), (2, Y1 / 2.4), (2, Y0 / 2.4), (0, Y0 / 2.4)])
    for x in (-23.5, -13, 13, 23.5):
        for i, y in enumerate(np.arange(Y0 + 8, Y1 - 4, 13.6)):
            if abs(x) > 20: y += 6.8
            for dx in (-.75, .75):
                (xa, za), (xb, zb) = arc(x + dx - .55, .06), arc(x + dx + .55, .06)
                quad('small', (xa, y + 2.7, za), (xb, y + 2.7, zb), (xb, y, zb), (xa, y, za), small)
    def bar(p, q, w):
        """A thin square bar (three sides: what is seen from below)."""
        p, q = Vec(p), Vec(q); d = (q - p).normalized(); u = d.cross(Vec((0, 1, 0)) if abs(d.y) < .9 else Vec((1, 0, 0))).normalized() * w; v = d.cross(u).normalized() * w
        c = [u + v, v - u, -u - v, u - v]
        mesh('bar', [p + k for k in c] + [q + k for k in c], [[i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4] for i in range(4)], dark)
    N = 22
    xx = np.linspace(-35.4, 35.4, N + 1)
    for y in np.arange(Y0 + 6.8, Y1, 13.6):
        for off in (.35, 1.75):
            pts = [arc(x, off) for x in xx]
            for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
                bar((x0, y, z0), (x1, y, z1), .085)
        for i in range(N):
            a, b = (arc(xx[i], .35), arc(xx[i + 1], 1.75)) if i % 2 else (arc(xx[i], 1.75), arc(xx[i + 1], .35))
            bar((a[0], y, a[1]), (b[0], y, b[1]), .05)
    for x in (-30, -24, -18, -12, -6.2, 6.2, 12, 18, 24, 30):
        a, b = arc(x, .4), arc(x, 1.5)
        bar((a[0], Y0, a[1]), (a[0], Y1, a[1]), .06)
    # the gables: a white wall, a great arched window
    for y, sgn in ((Y1, 1), (Y0, -1)):
        gx = np.linspace(-HX, HX, 37)
        for a, b in zip(gx, gx[1:]):
            m_ = (a + b) / 2
            za, zb = arc(a)[1], arc(b)[1]
            wb = lambda x: 9.0 + 9.4 * math.sqrt(max(0, 1 - (x / 19) ** 2))
            f = lambda p: p[::sgn]
            if abs(m_) < 18.9:
                t0, t1 = wb(a), wb(b)
                quad('gw', *f([(a, y, G), (b, y, G), (b, y, 9), (a, y, 9)]), white)
                quad('gg', *f([(a, y, 9), (b, y, 9), (b, y, t1), (a, y, t0)]), glass)
                quad('gw', *f([(a, y, t0), (b, y, t1), (b, y, zb), (a, y, za)]), white)
            else:
                quad('gw', *f([(a, y, G), (b, y, G), (b, y, zb), (a, y, za)]), white)

    for o in bpy.data.objects:                             # the hall's walls face the pit
        if o.name.startswith(('hw', 'he')):
            faces_to(o, lambda c: (-c.x, 0, 0))
        if o.name.startswith('gw'):
            faces_to(o, lambda c: (0, 90 - c.y, 0))
    # ---- the men, for the shadows they cast
    bpy.ops.import_scene.gltf(filepath=os.path.join(WORK, 'qin', 'body.glb'))
    lows = {o.name: o for o in bpy.context.selected_objects}
    b = next(o for k, o in lows.items() if k.startswith('body_2'))
    b.data.transform(b.matrix_world); me = b.data
    for o in list(lows.values()):
        bpy.data.objects.remove(o)
    me.materials.clear(); me.materials.append(MATS['oc_clay'])
    for x, y, turn, kind, head, s, t in army():
        o = bpy.data.objects.new('oc_man', me); bpy.context.collection.objects.link(o)
        o.location = (x, y, 0); o.rotation_euler.z = math.radians(turn)

    # ---- daylight, from the ridge, the eaves and the gables
    LY = Y1 - Y0; MY = (Y0 + Y1) / 2
    area(0, MY, CZ - .6, (0, MY, 0), LY, 4.2, 26000, '#eef6f6').rotation_euler = (0, 0, pi / 2)
    for s in (-1, 1):
        area(s * 35.5, MY, 8.6, (0, MY, 4), LY, 2.2, 7000, '#eef5f2')
    area(0, Y0 + .5, 13, (0, 60, 0), 34, 8, 9000, '#f2f6fa'); area(0, Y1 - .5, 13, (0, 100, 0), 34, 8, 6000, '#f2f6fa')
    w = bpy.context.scene.world.node_tree.nodes['Background']
    w.inputs[0].default_value = (0, 0, 0, 1)


# ---------------------------------------------------------------- the Sistine Chapel

def vault_z(x, y):
    """The vault's height over (x, y): a barrel, a cove at each end, and the cells over the windows and the ends' lunettes."""
    d = -y; W = 6.7; e = min(d, 40.9 - d)
    f = lambda t: (max(0, 1 - min(1, abs(t)) ** 2.2)) ** (1 / 2.2)
    main = 14.1 + 5.5 * f(x / W)
    cove = 14.1 + 5.5 * f(1 - min(1, max(0, e) / 5))
    z = min(main, cove)
    k = min(5, max(0, round((d - 3.75) / 6.66))); dy = d - (3.75 + 6.66 * k); inw = W - abs(x)
    if abs(dy) < 3.2 and inw < 3.2:
        z = max(z, 14.1 + (17.3 + 1.65 * max(0, inw) / 3.2 - 14.1) * math.sqrt(1 - (dy / 3.2) ** 2))
    a = abs(x)
    line = 16.3 + 1.1 * math.sqrt(max(0, 1 - ((3.6 - a) / 3.6) ** 2)) if a < 3.6 else 14.1 + 3.3 * math.sqrt(max(0, 1 - ((a - 3.6) / 3.1) ** 2))
    return max(z, min(main, line + .55 * max(0, e)))


def sistine():
    """The Sistine Chapel: 40.9 x 13.4 m, 20.7 high to the vault (here 19.6 over the old floor's level), after
    published sizes; the heights of cornices, windows and cells are measured off photographs. Its paintings are the
    photographs sistine.py put together; here small copies, which the app changes for the sharp ones by material name."""
    W, LEN, TOPZ = 6.7, 40.9, 17.6
    sx = lambda n: tex(f'sx_{n}.jpg')
    for s in ('south', 'north'):
        for k in range(4): mat(f'bk_t_{s}{k}', image=sx(f'{s}{k}'))
    for n in ('door', 'judge0', 'judge1'): mat(f'bk_t_{n}', image=sx(n))
    for r in range(2):
        mat(f'bk_floor_t_floor{r}', image=sx(f'floor{r}'), rough=.35)
        for k in range(4): mat(f'bk_t_vault{r}{k}', image=sx(f'vault{r}{k}'))
    marble = mat('bk_marble', image=sx('marble'), scale=1.2); step = mat('bk_floor_step', image=sx('marble'), scale=1.5, rough=.4)
    stone = mat('bk_stone', '#b7aa94'); dado = mat('bk_dado', image=sx('dado')); doorm = mat('bk_door2', image=sx('door2')); altar = mat('bk_altar', image=sx('altar'))
    rel = [mat('bk_relief0', image=sx('relief0')), mat('bk_relief1', image=sx('relief1'))]; pil = mat('bk_pil', image=sx('pil')); wood = mat('bk_wood', '#3b2415')
    pane = mat('em_window', '#8f9aa0', emit=1); iron = mat('em_iron', '#2b2118', emit=1); wax = mat('bk_wax', '#e9e2cf'); bronze = mat('em_bronze', '#2a2016', emit=1); flesh = mat('bk_flesh', '#a5794f'); darkm = mat('em_dark', '#0d0a08', emit=1)
    AX = [3.75 + 6.66 * k for k in range(6)]; SILL, SPR, HW = 10.0, 14.1, 1.1
    crown = lambda dy: SPR + math.sqrt(max(0, HW * HW - dy * dy))

    # where the vault's rows and the walls' columns are: shared, so that nothing gapes
    ds = set(np.linspace(0, LEN, 206))
    for c in AX: ds |= set(c + HW * math.sin(t) for t in np.linspace(-pi / 2, pi / 2, 13)) | {c - 3.2, c + 3.2, c}
    cuts = {10.24, 20.48, 30.72, LEN - 10.24, LEN - 20.48, LEN - 30.72} | {LEN - (.865 + .25 * k * .985 * LEN) for k in (1, 2, 3)} | {20.9, 25.5}
    ds = sorted(d for d in ds | cuts if 0 <= d <= LEN)
    ds = [d for i, d in enumerate(ds) if i == 0 or d - ds[i - 1] > 1e-4]
    xs = sorted({float(W * math.sin(t)) for t in np.linspace(-pi / 2, pi / 2, 61)} | {0.0, 1.3, -1.3})
    xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > 1e-4]; xs[0], xs[-1] = -W, W

    # ---- the vault
    qs = np.linspace(0, 7.6, 400); ps = qs - .65 * (np.maximum(0, qs - 3.3) / 4.05) ** 2
    def vuv(x, y):
        q = math.copysign(float(np.interp(abs(x), ps, qs)), x)
        return (LEN + y - .865) / (.985 * LEN), (7.35 - q) / 14.7
    vs, fs, ms, uv = [], [], [], []
    nx = len(xs)
    for d in ds:
        for x in xs: vs.append((x, -d, vault_z(x, -d)))
    for i in range(len(ds) - 1):
        for j in range(nx - 1):
            q = [i * nx + j, i * nx + j + 1, (i + 1) * nx + j + 1, (i + 1) * nx + j]
            mu, mv = vuv((xs[j] + xs[j + 1]) / 2, -(ds[i] + ds[i + 1]) / 2)
            k, r = min(3, max(0, int(mu * 4))), min(1, max(0, int(mv * 2)))
            fs.append(q); ms.append(f'bk_t_vault{r}{k}')
            c = []
            for n in q:
                u, v = vuv(vs[n][0], vs[n][1]); c.append((u * 4 - k, 1 - (v * 2 - r)))
            uv.append(c)
    faces_to(mesh('vault', vs, fs, ms, True, uv), lambda c: (0, 0, -1) if abs(c.x) < 6.2 else (-c.x, 0, -2))

    # ---- the long walls: every level (height, how far it stands out), the windows left open
    LV = [(0, 0), (1.0, 0), (3.0, 0), (4.95, 0), (5.0, .09), (5.16, .10), (5.36, .16), (5.40, .16), (5.42, 0), (7.2, 0), (9.36, 0), (9.40, .10), (9.60, .16), (9.84, .34), (9.96, .36), (9.97, .34), (9.97, 0)]
    UP = [9.97, 10.0, 12.0, 14.1]
    for s, side in ((-1, 'south'), (1, 'north')):
        vs, fs, ms, uv = [], [], [], []
        def put(pts, mid):
            """pts: (d, z, out)"""
            u_ = lambda d: (LEN - d) / 40.96 if s < 0 else d / 40.96
            k = min(3, int(u_(mid) * 4)); b = len(vs)
            vs.extend((s * (W - o), -d, z) for d, z, o in pts); fs.append(list(range(b, b + len(pts)))); ms.append(f'bk_t_{side}{k}')
            uv.append([(u_(d) * 4 - k, min(1, z / TOPZ)) for d, z, o in pts])
        for d0, d1 in zip(ds, ds[1:]):
            m = (d0 + d1) / 2
            for (z0, o0), (z1, o1) in zip(LV, LV[1:]):
                if side == 'north' and 20.9 < m < 25.5 and 3.0 <= z0 < 4.95: continue
                put([(d0, z0, o0), (d1, z0, o0), (d1, z1, o1), (d0, z1, o1)], m)
            t0, t1 = vault_z(s * W, -d0), vault_z(s * W, -d1)
            c = min(AX, key=lambda a: abs(a - m))
            if abs(m - c) < HW:
                put([(d0, 9.97, 0), (d1, 9.97, 0), (d1, SILL, 0), (d0, SILL, 0)], m)
                a0, a1 = crown(d0 - c), crown(d1 - c)
                put([(d0, a0, 0), (d1, a1, 0), (d1, t1, 0), (d0, t0, 0)], m)
            else:
                for z0, z1 in zip(UP, UP[1:]): put([(d0, z0, 0), (d1, z0, 0), (d1, z1, 0), (d0, z1, 0)], m)
                if max(t0, t1) > 14.11: put([(d0, 14.1, 0), (d1, 14.1, 0), (d1, t1, 0), (d0, t0, 0)], m)
        faces_to(weld(mesh('wall', vs, fs, ms, False, uv)), lambda c, s=s: (-s, 0, 0))
        # the windows: their reveals, splayed, the glass, and daylight
        for c in AX:
            out = [(c - HW, SILL)] + [(c + HW * math.sin(t), SPR + HW * math.cos(t)) for t in np.linspace(-pi / 2, pi / 2, 13)] + [(c + HW, SILL)]
            inn = [(c + (d - c) * .82, SILL + (z - SILL) * .97) for d, z in out]
            n = len(out)
            v2 = [(s * W, -d, z) for d, z in out] + [(s * 7.9, -d, z) for d, z in inn]
            faces_to(weld(mesh('rev', v2, [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)], stone)), lambda p, c=c: (0, -c - p.y, 12.2 - p.z))
            faces_to(mesh('pane', [(s * 7.88, -d, z) for d, z in inn], [list(range(n))], pane), lambda p, s=s: (-s, 0, 0))
            for t in np.linspace(-.82, .82, 5):
                box('mull', s * 7.8 - .03, s * 7.8 + .03, -c + t * HW * .82 - .02, -c + t * HW * .82 + .02, SILL, SPR + .6, iron, skip='zZ')
            for z in np.arange(SILL + .7, SPR + .7, .7):
                box('mull', s * 7.8 - .03, s * 7.8 + .03, -c - HW * .82, -c + HW * .82, z - .015, z + .015, iron, skip='yY')
            area(s * 7.7, -c, 12.4, (0, -c, 9), 1.5, 3.8, 110, '#dfe9f2')
        # the gallery's rail, the bench along the wall
        for z in (10.95, 10.5): box('rail', s * 6.42 - .012, s * 6.42 + .012, -LEN, 0, z - .012, z + .012, iron, skip='yY')
        for y in np.arange(-LEN + 1.1, -.5, 2.22): box('rail', s * 6.42 - .012, s * 6.42 + .012, y - .012, y + .012, 9.97, 10.95, iron, skip='zZ')
        x0, x1 = sorted((s * W, s * (W - .48)))
        for a, b in ((-LEN, -27.4), (-26.9, -7.0)): box('bench', x0, x1, a, b, 0, .47, marble, skip='z')

    # the singers' gallery, in the north wall
    for q in ([(W, -25.5, 3.0), (W, -20.9, 3.0), (8.4, -20.9, 3.0), (8.4, -25.5, 3.0)], [(8.4, -25.5, 3.0), (8.4, -20.9, 3.0), (8.4, -20.9, 4.95), (8.4, -25.5, 4.95)], [(W, -25.5, 4.95), (W, -20.9, 4.95), (8.4, -20.9, 4.95), (8.4, -25.5, 4.95)],
              [(W, -25.5, 3.0), (8.4, -25.5, 3.0), (8.4, -25.5, 4.95), (W, -25.5, 4.95)], [(W, -20.9, 3.0), (8.4, -20.9, 3.0), (8.4, -20.9, 4.95), (W, -20.9, 4.95)]):
        faces_to(quad('cant', *q, stone), lambda c: (7.5 - c.x, -23.2 - c.y, 4 - c.z))
    box('cant', 6.1, W, -25.7, -20.7, 2.75, 3.0, marble, skip='X'); box('cant', 6.1, 6.22, -25.7, -20.7, 3.85, 3.97, marble)
    for k in range(6):
        y = -25.6 + k * 4.8 / 5; quad('cantr', (6.16, y + .9, 3.0), (6.16, y, 3.0), (6.16, y, 3.85), (6.16, y + .9, 3.85), rel[k % 2], PIC) if k < 5 else None
        box('cant', 6.1, 6.22, y - .05, y + .05, 3.0, 3.85, marble, skip='zZ')
    for y in (-25.2, -23.2, -21.2): box('cant', 6.35, W, y - .12, y + .12, 2.25, 2.75, marble, skip='XZ')

    # ---- the wall over the door, and the Last Judgment's
    JZ = 3.3
    def endwall(y, sgn):
        vs, fs, ms, uv = [], [], [], []
        zs = [z for z, o in LV] if sgn > 0 else [JZ, 6, 9, 12, 14.1]
        for x0, x1 in zip(xs, xs[1:]):
            t0, t1 = vault_z(x0, y), vault_z(x1, y); m = (x0 + x1) / 2
            rows = [((x0, a, oa), (x1, a, oa), (x1, b, ob), (x0, b, ob)) for (a, oa), (b, ob) in (zip(LV, LV[1:]) if sgn > 0 else zip([(z, 0) for z in zs], [(z, 0) for z in zs[1:]]))]
            rows.append(((x0, 9.97 if sgn > 0 else 14.1, 0), (x1, 9.97 if sgn > 0 else 14.1, 0), (x1, t1, 0), (x0, t0, 0)))
            for q in rows:
                if sgn > 0 and abs(m) < 1.3 and q[2][1] < 3.1: continue
                b = len(vs); vs.extend((x, y + o * sgn, z) for x, z, o in q); fs.append([b, b + 1, b + 2, b + 3])
                if sgn > 0:
                    ms.append('bk_t_door'); uv.append([((W - x) / (2 * W), min(1, z / TOPZ)) for x, z, o in q])
                else:
                    k = int(m > 0); ms.append(f'bk_t_judge{k}'); uv.append([((x + W) / W - k, (z - JZ) / (TOPZ - JZ)) for x, z, o in q])
        faces_to(weld(mesh('end', vs, fs, ms, False, uv)), lambda c: (0, sgn, 0))
    endwall(0, -1); endwall(-LEN, 1)
    # the great door
    for x in (-1.3, 1.3): box('jamb', x - .22, x + .22, -LEN - .3, -LEN + .12, 0, 3.1, marble, skip='z')
    box('jamb', -1.6, 1.6, -LEN - .3, -LEN + .16, 3.0, 3.35, marble)
    faces_to(quad('leaf', (-1.1, -LEN - .2, 0), (1.1, -LEN - .2, 0), (1.1, -LEN - .2, 3.0), (-1.1, -LEN - .2, 3.0), wood), lambda c: (0, 1, 0))
    for x in (-.55, .55):
        for z in (.5, 1.35, 2.2): box('panel', x - .42, x + .42, -LEN - .2, -LEN - .16, z - .32, z + .34, wood, skip='y')

    # ---- the altar's wall, below: panels of dark marble, the two doors
    P0 = .7
    for k in range(3):
        a = -4.86 + k * 3.24
        quad('dado', (a, 0, P0 + .35), (a + 3.24, 0, P0 + .35), (a + 3.24, 0, JZ), (a, 0, JZ), dado, PIC)
    box('dadob', -4.86, 4.86, -.06, 0, P0, P0 + .35, wood, skip='Yz'); box('dadot', -W, W, -.12, 0, JZ - .08, JZ + .03, wood, skip='Y')
    for s in (-1, 1):
        x0, x1 = sorted((s * 4.9, s * 6.6))
        quad('door', (x0, -.10, P0), (x1, -.10, P0), (x1, -.10, JZ - .04), (x0, -.10, JZ - .04), doorm, PIC)
        box('door', x0, x1, -.10, 0, P0, JZ - .04, marble, skip='yY')
        a, b = sorted((s * 6.6, s * W)); quad('fill', (a, 0, P0), (b, 0, P0), (b, 0, JZ), (a, 0, JZ), stone)

    # ---- the floor, and the steps up to the altar
    def plan(x0, x1, y0, y1, z, st=False):
        """A floor of the inlaid pattern at z."""
        cut = [y for y in (y0, -LEN / 2, y1) if y0 <= y <= y1]
        for a, b in zip(cut, cut[1:]):
            if b - a < 1e-6: continue
            r = int((a + b) / 2 < -LEN / 2)
            u = lambda x, y: ((x + W) / (2 * W), 1 - (-y / LEN * 2 - r))
            quad('floor', (x0, a, z), (x1, a, z), (x1, b, z), (x0, b, z), f'bk_floor_t_floor{r}', [u(x0, a), u(x1, a), u(x1, b), u(x0, b)])
    YS = -6.6
    plan(-W, W, -LEN, YS, 0)
    for k in range(4): box('step', -W, W, YS + .36 * k, YS + .36 * (k + 1) if k < 3 else 0 - 5.1, 0 if k == 0 else .175 * k, .175 * (k + 1), step, skip='zxXY')
    plan(-W, W, -5.1, 0, .7)
    for k, (hx, y) in enumerate(((3.3, -4.0), (2.95, -3.6), (2.6, -3.2))): box('astep', -hx, hx, y, -.5, .7 + .15 * k, .85 + .15 * k, step, skip='z')
    # the altar
    A0 = 1.15
    v = quad('altarf', (-2.2, -2.3, A0), (2.2, -2.3, A0), (2.2, -2.3, A0 + 1.12), (-2.2, -2.3, A0 + 1.12), altar, PIC)
    quad('altarb', (2.2, -.9, A0), (-2.2, -.9, A0), (-2.2, -.9, A0 + 1.12), (2.2, -.9, A0 + 1.12), altar, PIC)
    box('altars', -2.2, 2.2, -2.3, -.9, A0, A0 + 1.12, marble, skip='yYz'); box('altart', -2.28, 2.28, -2.38, -.85, A0 + 1.06, A0 + 1.13, marble)
    box('shelf', -2.2, 2.2, -1.15, -.75, A0 + 1.13, A0 + 1.38, marble, skip='z')
    ZS = A0 + 1.38
    def candlestick(x, y, z, h, m, candle=.8):
        r = h / 1.0
        lathe('cs', x, y, [(.10 * r, z), (.11 * r, z + .04 * r), (.05 * r, z + .09 * r), (.03 * r, z + .16 * r), (.055 * r, z + .24 * r), (.03 * r, z + .30 * r), (.022 * r, z + .5 * r), (.045 * r, z + .58 * r), (.022 * r, z + .64 * r), (.03 * r, z + .9 * r), (.09 * r, z + .97 * r), (.09 * r, z + h)], m, seg=14, smooth=True, flip=True)
        if candle: lathe('wx', x, y, [(.028, z + h), (.028, z + h + candle), (0.001, z + h + candle)], wax, seg=10, smooth=True, flip=True)
    for x in (-1.75, -1.18, -.6, .6, 1.18, 1.75): candlestick(x, -.95, ZS, .95, bronze, .78)
    # the crucifix
    box('cross', -.035, .035, -.98, -.92, ZS, ZS + 2.25, bronze, skip='z'); box('cross', -.62, .62, -.98, -.92, ZS + 1.78, ZS + 1.85, bronze)
    def limb(p, q, r0, r1):
        p, q = Vec(p), Vec(q); d = (q - p).normalized(); u = d.cross(Vec((0, 1, 0))).normalized(); w = d.cross(u); n = 8
        c = [(u * math.cos(2 * pi * k / n) + w * math.sin(2 * pi * k / n)) for k in range(n)]
        mesh('corpus', [p + k * r0 for k in c] + [q + k * r1 for k in c], [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)] + [list(range(n))[::-1], list(range(n, 2 * n))], flesh, True)
    zz = ZS + 1.8; yy = -1.03
    limb((0, yy, zz - .10), (0, yy - .02, zz - .42), .10, .075); limb((0, yy - .02, zz - .42), (0, yy, zz - .60), .085, .10)
    for s in (-1, 1):
        limb((s * .09, yy, zz - .13), (s * .34, yy, zz - .04), .042, .032); limb((s * .34, yy, zz - .04), (s * .57, yy, zz + .03), .032, .022)
        limb((s * .05, yy, zz - .56), (s * .045, yy - .10, zz - .92), .06, .042); limb((s * .045, yy - .10, zz - .92), (s * .015, yy, zz - 1.28), .042, .026)
    limb((.0, yy - .02, zz - .08), (.02, yy - .06, zz + .03), .04, .04); limb((.02, yy - .05, zz), (.03, yy - .07, zz + .12), .075, .06)
    box('cloth', -.11, .11, yy - .11, yy + .06, zz - .68, zz - .5, wax)

    # ---- the marble screen
    SY = -27.15; px = [-6.66, -4.75, -2.88, -.96, .96, 2.88, 4.75, 6.66]
    for x in px:
        a, b = max(-W, x - .12), min(W, x + .12)
        box('scr', a, b, SY - .16, SY + .16, 0, 1.36, marble, skip='zZ')
        for sg in (-1, 1):
            y = SY + sg * .13; q = [(a, y, 1.36), (b, y, 1.36), (b, y, 3.4), (a, y, 3.4)]
            quad('scrp', *(q if sg < 0 else [(q[1]), q[0], q[3], q[2]]), pil, PIC)
        box('scrp', a, b, SY - .13, SY + .13, 1.36, 3.4, marble, skip='yYzZ')
        if abs(x) < 6.6:
            lathe('cst', x, SY, [(.14, 3.68), (.14, 3.76), (.06, 3.82), (.10, 3.95), (.05, 4.05), (.045, 4.22), (.09, 4.30), (.05, 4.36), (.06, 4.46), (.19, 4.54), (.19, 4.58), (.001, 4.58)], marble, seg=14, smooth=True, flip=True)
    box('scr', -W, W, SY - .2, SY + .2, 3.4, 3.68, marble)
    for k, (a, b) in enumerate(zip(px, px[1:])):
        if k == 3: continue
        box('scr', a + .12, b - .12, SY - .11, SY + .11, 0, .22, marble, skip='zxX'); box('scr', a + .12, b - .12, SY - .13, SY + .13, 1.24, 1.36, marble, skip='xX')
        for sg in (-1, 1):
            y = SY + sg * .08; p, q = a + .12, b - .12
            quad('rel', *([(p, y, .22), (q, y, .22), (q, y, 1.24), (p, y, 1.24)] if sg < 0 else [(q, y, .22), (p, y, .22), (p, y, 1.24), (q, y, 1.24)]), rel[int(k in (2, 4))], PIC)
        for x in np.linspace(a + .12, b - .12, 14)[1:-1]: box('bar', x - .009, x + .009, SY - .009, SY + .009, 1.36, 3.4, iron, skip='zZ')
        for z in np.linspace(1.36, 3.4, 15)[1:-1]: box('bar', a + .12, b - .12, SY - .009, SY + .009, z - .009, z + .009, iron, skip='xX')

    # ---- light: the lamps hidden on the cornice, up at the vault and down at the floor
    for s in (-1, 1):
        area(s * 6.2, -LEN / 2, 10.1, (-s * 2.5, -LEN / 2, 19), 40, .25, 1900, '#fff3e2').rotation_euler.z += 0
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT' and o.data.size == 40]:
        s = 1 if o.location.x > 0 else -1
        o.rotation_euler = Vec((-s * 8.7, 0, 8.9)).to_track_quat('-Z', 'X').to_euler()
        d2 = o.copy(); d2.data = o.data.copy(); bpy.context.collection.objects.link(d2)
        d2.location.z = 9.6; d2.location.x = s * 6.05; d2.data.energy = 3000; d2.data.size, d2.data.size_y = o.data.size, .25
        d2.rotation_euler = Vec((-s * 10, 0, -5.5)).to_track_quat('-Z', 'X').to_euler()
    area(0, -8, 17.0, (0, 0, 9), 9, 2, 420, '#fff3e2')                # the Last Judgment's own
    area(0, -33, 17.0, (0, -LEN, 8), 9, 2, 260, '#fff3e2')


if __name__ == '__main__':
    run(globals(), LOOKS, how={'qin': dict(size=4096, samples=256, margin=.0008, turn=False), 'sistine': dict(size=4096, samples=512, margin=.0015)})

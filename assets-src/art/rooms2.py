"""More rooms, made as those in rooms.py are: the Girl with a Pearl Earring, the Garden of Earthly Delights, Saturn, the
Bayeux Tapestry, the Sistine Chapel, the Terracotta Army.

    blender -b --factory-startup --python-exit-code 1 --python rooms2.py -- pearl [--fast|--look]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rooms import *  # noqa: F403
from rooms import run

LOOKS = {
    'bayeux': [((20, -1.6, 1.6), (34, .3, 1.4), 70), ((4, -1.2, 1.6), (4.5, 0, 1.5), 75), ((36, -2, 1.6), (34, 1, 1.4), 75), ((-3, 2, 1.6), (12, -2, 1.5), 80), ((15, 7, 1.7), (3, 4, 1.4), 80)],
    'saturn': [((0, -7.4, 1.6), (0, 0, 1.5), 80), ((.6, -2.2, 1.6), (1.2, 0, 1.7), 75), ((0, -1.2, 1.6), (-.4, -9, 1.4), 80), ((1.6, -3.0, 1.6), (-2.2, -5, 1.4), 85)],
    'bosch': [((-9, -7, 1.7), (2, -2.5, 1.6), 80), ((0, -4.2, 1.6), (0, 0, 1.7), 75), ((-5, -2.5, 1.7), (3, -8, 1.5), 85), ((4, -7, 1.7), (-6, -1.5, 1.6), 80)],
    'pearl': [((0, -2.6, 1.6), (.2, 0, 1.5), 75), ((1.6, -5.6, 1.6), (-.6, 0, 1.5), 75), ((-.5, -1.2, 1.6), (-1, -6, 1.4), 85), ((.15, -.75, 1.62), (0, 0, 1.6), 50)],
}


def run_along(name, a, b, z0, prof, material, ends=True):
    """A moulding along y = 0 from x = a to b: prof is (out, z); its ends are mitred for inside corners."""
    return grid(name, lambda u, k: ((a + prof[int(k)][0] if u == 0 else b - prof[int(k)][0]) if ends else (a if u == 0 else b), -prof[int(k)][0], z0 + prof[int(k)][1]),
                [0, 1], list(range(len(prof))), material, False, True)


def carved(name, cx, cz, w, h, fw, material, prof, y=0.0, rep=.6, whole=False):
    """A carved frame, its moulding a photograph of a real one (or, whole, the frame a photograph of it): prof is (how
    far out of fw, forward) from the opening."""
    sg = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    vs = [(cx + sx * (w / 2 + o * fw), y - f, cz + sz * (h / 2 + o * fw)) for o, f in prof for sx, sz in sg]
    fs, uvs = [], []
    for k in range(len(prof) - 1):
        for c in range(4):
            c2 = (c + 1) % 4
            q = [k * 4 + c, (k + 1) * 4 + c, (k + 1) * 4 + c2, k * 4 + c2]
            L = lambda i: ((vs[i][0] - cx) if c in (0, 2) else (vs[i][2] - cz)) / rep
            o0, o1 = min(1, max(0, prof[k][0])), min(1, max(0, prof[k + 1][0]))
            fs.append(q)
            if whole:
                uvs.append([((vs[i][0] - cx) / (w + 2 * fw) + .5, (vs[i][2] - cz) / (h + 2 * fw) + .5) for i in q])
                continue
            uvs.append([(L(q[0]), 1 - o0), (L(q[1]), 1 - o1), (L(q[2]), 1 - o1), (L(q[3]), 1 - o0)])
    return mesh(name, vs, fs, material, False, uvs)


def tube(name, pts, r, material, n=10):
    """A round bar along pts; r a number or one per point."""
    from mathutils import Vector
    P = [Vector(p) for p in pts]; rs = r if isinstance(r, (list, tuple)) else [r] * len(P)
    vs, fs, up = [], [], None
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        u = (up - d * up.dot(d)).normalized() if up and (up - d * up.dot(d)).length > 1e-4 else d.orthogonal().normalized()
        w = d.cross(u); up = u
        vs += [tuple(p + (u * math.cos(2 * pi * k / n) + w * math.sin(2 * pi * k / n)) * rs[i]) for k in range(n)]
    for i in range(len(P) - 1):
        fs += [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for k in range(n)]
    fs += [list(range(n))[::-1], [len(vs) - n + k for k in range(n)]]
    return mesh(name, vs, fs, material, True)


# ---------------------------------------------------------------- the Mauritshuis

DEEP = [(-.04, .02), (0, .035), (.10, .055), (.13, .045), (.16, .05), (.30, .058), (.36, .055), (.62, .095), (.85, .125), (.93, .135), (1, .12), (1, 0)]
EASY = [(-.04, .012), (0, .02), (.12, .035), (.16, .026), (.36, .032), (.6, .05), (.9, .07), (1, .06), (1, 0)]


def pearl():
    """Room 15 of the Mauritshuis, The Hague, after photographs: the damask's pattern, the Pearl's panel and its frame
    are measured off one; the room's width, depth and height are estimated."""
    wood = mat('bk_wood', image=tex('pearl_wood.jpg'), scale=.9)
    dark = mat('bk_wood2', '#2b170d')
    dam = mat('bk_damask', image=tex('damask.jpg'))
    plaster = mat('bk_plaster', image=tex('pearl_plaster.jpg'), scale=2)
    floor = mat('bk_floor', image=tex('pearl_floor.jpg'), normal=ph('oak_wood_planks', 'nor_gl'), scale=2.2, rough=.4, nstr=.5)
    gold = mat('bk_gold', image=tex('gold.jpg')); goldv = mat('bk_goldv', image=tex('pearl_frame.jpg'))
    mat('pr_brass', '#b58a3c', rough=.3, metal=1); mat('pr_dark', '#24140c', rough=.35); mat('pr_wire', '#8a8676', rough=.4, metal=1)
    X0, X1, D, H, WZ, CZ = -3.2, 2.9, 6.6, 4.4, .86, 1.63
    CORN = .5

    def wall(L, put, doors, u0=0.0):
        """One wall, L wide, built at y = 0 about x = 0 and then put in its place."""
        before = set(bpy.data.objects)
        a, b = -L / 2, L / 2
        cuts = [a] + [v for d in doors for v in d] + [b]
        for x0, x1 in zip(cuts[::2], cuts[1::2]):
            quad('damask', (x0, 0, WZ), (x1, 0, WZ), (x1, 0, H - CORN), (x0, 0, H - CORN), dam,
                 [((x - u0) / 1.422, (z - WZ) / 1.33) for x, z in ((x0, WZ), (x1, WZ), (x1, H - CORN), (x0, H - CORN))])
            quad('wains', (x0, -.012, 0), (x1, -.012, 0), (x1, -.012, WZ), (x0, -.012, WZ), wood)
            run_along('skirt', x0, x1, 0, [(.04, 0), (.04, .12), (.03, .14), (.022, .15), (.012, .16)], wood, False)
            run_along('cap', x0, x1, WZ, [(.012, -.07), (.03, -.06), (.035, -.035), (.06, -.025), (.065, 0), (0, 0)], wood, False)
            n = max(1, round((x1 - x0) / .85)); pw = (x1 - x0) / n
            for k in range(n):
                frame('panel', x0 + (k + .5) * pw, .475, pw - .2, .4, -.012, [(0, .0, None), (.012, .014, wood), (.03, .018, wood), (.04, .004, wood), (.046, 0, wood)], wood)
        for x0, x1 in doors:
            m, w, h = (x0 + x1) / 2, x1 - x0, 2.35
            quad('damask', (x0, 0, h), (x1, 0, h), (x1, 0, H - CORN), (x0, 0, H - CORN), dam, [((x - u0) / 1.422, (z - WZ) / 1.33) for x, z in ((x0, h), (x1, h), (x1, H - CORN), (x0, H - CORN))])
            for s in (-1, 1):
                quad('leaf', *((lambda p, q: ((p, .03, 0), (q, .03, 0), (q, .03, h), (p, .03, h)))(*sorted((m, m + s * w / 2)))), wood)
                for z0, z1 in ((.2, .82), (.96, 2.12)):
                    frame('leafpanel', m + s * w / 4, (z0 + z1) / 2, w / 2 - .22, z1 - z0, .03, [(0, 0, None), (.012, .012, wood), (.03, .015, wood), (.042, 0, wood)], wood)
            for x, s in ((x0, -1), (x1, 1)):
                q = sorted((x, x + s * .13))
                box('arch', q[0], q[1], -.045, .03, 0, h + .13, wood)
                box('arch2', q[0] + .03, q[1] - .03, -.065, -.045, 0, h + .10, wood)
            box('archtop', x0, x1, -.045, .03, h, h + .13, wood); box('archtop2', x0 - .16, x1 + .16, -.10, 0, h + .13, h + .18, wood)
        run_along('cornice', a, b, H - CORN, [(0, 0), (.03, .01), (.03, .05), (.05, .06), (.06, .10), (.085, .115), (.09, .15), (.12, .22), (.17, .30), (.25, .37), (.34, .41), (.36, .42), (.36, .45), (.40, .46), (.40, .5)], plaster)
        for o in set(bpy.data.objects) - before:
            if put:
                turned(o, *put)

    mx, my = (X0 + X1) / 2, -D / 2
    turned_f = lambda: None
    wall(X1 - X0, None, [(-2.55 , -1.35)], .6 - mx)
    # the front wall was built about x = 0: over to its place
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        for v in o.data.vertices:
            v.co.x += mx
    wall(D, ('r', (X1, my)), [(.9, 2.2)])
    wall(X1 - X0, ('b', (mx, -D)), [])
    wall(D, ('l', (X0, my)), [])
    quad('floor', (X0, -D, 0), (X1, -D, 0), (X1, 0, 0), (X0, 0, 0), floor)
    quad('ceiling', (X0, 0, H), (X1, 0, H), (X1, -D, H), (X0, -D, H), plaster)
    o = frame('ceilpanel', mx, my, X1 - X0 - 2.2, D - 2.2, 0, [(0, 0, None), (.02, .04, plaster), (.08, .05, plaster), (.14, .03, plaster), (.16, 0, plaster)], plaster)
    for v in o.data.vertices:
        x, y, z = v.co; v.co = (x, z, H + y)
    ro = lathe('rose', mx, my, [(.001, H - .05), (.12, H - .06), (.2, H - .035), (.45, H - .03), (.5, H - .05), (.55, H)], plaster, seg=40)
    # a brass line let into the boards, along the walls
    mat('bk_line', '#a5843e')
    for q in ((X0 + .75, X1 - .75, -.755, -.745), (X0 + .75, X1 - .75, -D + .745, -D + .755), (X0 + .745, X0 + .755, -D + .75, -.75), (X1 - .755, X1 - .745, -D + .75, -.75)):
        quad('line', (q[0], q[2], .002), (q[1], q[2], .002), (q[1], q[3], .002), (q[0], q[3], .002), 'bk_line')
    # --- the Pearl: a panel of plain silk hung on wires before the wall, her frame on it
    pan = mat('bk_silk', image=tex('pearl_panel.jpg'), scale=.8)
    pz = CZ + .06
    box('panel', -.497, .497, -.045, -.02, pz - .58, pz + .58, pan)
    for x in (-.43, .40):
        tube('wire', [(x, -.03, pz + .58), (x, -.03, H - CORN)], .0013, 'pr_wire', 5)
    carved('pearlframe', 0, CZ, .376, .445, .147, goldv, DEEP, -.045, whole=True)
    picture('pearl', 0, CZ, .376, .445, -.065, os.path.join(WORK, 'pearl', 'preview.png'))
    label('label_pearl', .61, 1.42, .133, .36, tex('label_pearl.jpg'))
    # the rail that curves before her
    for z, ww, hh in ((.82, .05, .035), (.14, .035, .03)):
        vs, fs = [], []
        n = 28
        for k in range(n + 1):
            t = math.radians(205 + 130 * k / n); r = 1.0
            for rr, zz in ((r - ww / 2, z - hh / 2), (r + ww / 2, z - hh / 2), (r + ww / 2, z + hh / 2), (r - ww / 2, z + hh / 2)):
                vs.append((rr * math.cos(t), rr * math.sin(t) * .95 + .05, zz))
        for k in range(n):
            for j in range(4):
                fs.append([k * 4 + j, (k + 1) * 4 + j, (k + 1) * 4 + (j + 1) % 4, k * 4 + (j + 1) % 4])
        fs += [[0, 3, 2, 1][::-1], [n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3]]
        mesh('rail', vs, fs, 'pr_dark', False)
    for deg in (207, 248, 292, 333):
        t = math.radians(deg); x, y = math.cos(t), .95 * math.sin(t) + .05
        tube('post', [(x, y, 0), (x, y, .81)], .013, 'pr_dark', 8)
        lathe('foot', x, y, [(.001, .015), (.07, .012), (.075, 0)], 'pr_dark', seg=20)
    # --- the other pictures, where photographs show them
    blk = [(-.004, .004, None), (0, .02, None), (.02, .03, None), (.03, .026, None), (.085, .04, None), (.095, .032, None), (.13, .05, None), (.13, 0, None)]
    mat('bk_ebony', '#17120f')

    def hang_(name, w, h, cx, cz, where=None, fw=.11, ebony=False):
        before = set(bpy.data.objects)
        mat(f'bk_p_{name}', image=tex(f'pl_{name}.jpg'), rough=.6)
        quad(name, (cx - w / 2, -.03, cz - h / 2), (cx + w / 2, -.03, cz - h / 2), (cx + w / 2, -.03, cz + h / 2), (cx - w / 2, -.03, cz + h / 2), f'bk_p_{name}', PIC)
        if ebony:
            frame(f'{name}_f', cx, cz, w, h, -.012, [(o * fw / .13, t, 'bk_ebony') for o, t, m in blk], 'bk_ebony')
        else:
            carved(f'{name}_f', cx, cz, w, h, fw, gold, EASY, -.012, .9)
        for x in (-.3 * w, .3 * w):
            tube('wire', [(cx + x, -.02, cz + h / 2 + fw * .8), (cx + x, -.02, H - CORN)], .0012, 'pr_wire', 4)
        if where:
            for o in set(bpy.data.objects) - before:
                turned(o, *where)

    hang_('venus', .608, .74, mx - 1.95, 3.12, None, .1, True)
    hang_('lice', .29, .335, -1.0, CZ)
    hang_('letter', .279, .383, 1.35, CZ)
    R = ('r', (X1, my)); hang_('oyster', .208, .272, -2.35, CZ, R, .09); hang_('news', .595, .667, -1.15, 1.72, R)
    hang_('diana', 1.046, .978, -.6, 1.85, ('l', (X0, my)), .12, True)
    B = ('b', (mx, -D)); hang_('delft', 1.157, .965, 0, 1.85, B, .2, True); hang_('maria', 1.39, 1.105, -1.95, 1.85, B, .11, True); hang_('cunera', .688, .5, 1.7, 1.75, B, .11, True)
    # --- the window in the left-hand wall, its silk curtains drawn back
    cur = mat('bk_curtain', image=tex('pearl_panel.jpg'), scale=.8); sash = mat('bk_sash', '#e6e0d0'); mat('em_day', '#e9ece0', emit=.55)
    wy = my + 1.9
    for o in [box('sill', -.62, .62, -.06, 0, .9, .94, sash), quad('day', (-.55, -.012, .95), (.55, -.012, .95), (.55, -.012, 3.4), (-.55, -.012, 3.4), 'em_day')] + \
            [box('bar', x - .02, x + .02, -.035, -.01, .95, 3.4, sash) for x in (-.56, -.28, 0, .28, .56)] + [box('bar', -.56, .56, -.033, -.01, z - .015, z + .015, sash) for z in (1.35, 1.75, 2.15, 2.6, 3.0)] + \
            [grid('curtain', lambda u, z, s=s: (s * (.42 + .42 * u + .08 * abs(math.sin(z * 1.1))), -.10 - .035 * math.sin(u * 38) * (1 - .25 * z / 3.5), z), list(np.linspace(0, 1, 40)), list(np.linspace(.3, 3.6, 14)), cur) for s in (-1, 1)] + \
            [box('pelmet', -1.0, 1.0, -.2, 0, 3.5, 3.72, wood)]:
        turned(o, 'l', (X0, wy))
    # --- the round seat, the chandelier
    lea = mat('bk_leather', image=tex('pearl_leather.jpg'), scale=.6)
    lathe('seat', mx, my, [(.50, .02), (.50, .10), (.56, .12), (.60, .20), (.60, .40), (.57, .45), (.50, .47), (.001, .475)], lea, seg=48, smooth=True)
    mat('pr_glass', '#e8ece6', rough=.08); MATS['pr_glass'].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .42
    MATS['pr_glass'].surface_render_method = 'BLENDED'
    mat('em_candle', '#ffe0ae', emit=5)
    cz = 3.05
    lathe('stem', mx, my, [(.001, cz - .35), (.03, cz - .33), (.05, cz - .28), (.02, cz - .22), (.07, cz - .15), (.09, cz - .08), (.03, cz - .02), (.12, cz + .04), (.05, cz + .08), (.03, cz + .25), (.06, cz + .33), (.025, cz + .4), (.02, cz + .65), (.07, cz + .72), (.012, cz + .78)], 'pr_glass', seg=20, smooth=True)
    tube('chain', [(mx, my, cz + .78), (mx, my, H)], .006, 'pr_wire', 6)
    for tier, (nn, rad, zz) in enumerate(((10, .62, 0), (6, .36, .38))):
        for k in range(nn):
            t = 2 * pi * k / nn + tier * .3; c, s = math.cos(t), math.sin(t)
            pts = [(mx + c * rad * u, my + s * rad * u, cz + zz - .16 * math.sin(pi * u) + .12 * u * u) for u in np.linspace(.08, 1, 12)]
            tube('arm', pts, [.011] * 12, 'pr_glass', 7)
            ex, ey, ez = pts[-1]
            lathe('cup', ex, ey, [(.008, ez - .03), (.03, ez), (.06, ez + .012), (.062, ez + .018), (.02, ez + .01), (.018, ez + .05)], 'pr_glass', seg=14, smooth=True)
            lathe('flame', ex, ey, [(.009, ez + .04), (.010, ez + .09), (.013, ez + .105), (.009, ez + .125), (.001, ez + .145)], 'em_candle', seg=8, smooth=True)
            if tier == 0 and k % 2 == 0:
                lathe('drop', (mx + ex) / 2, (my + ey) / 2, [(.001, ez - .30), (.014, ez - .27), (.004, ez - .22), (.001, ez - .21)], 'pr_glass', seg=8, smooth=True)
    # --- the light: the pictures', from lamps at the cornice; a soft glow of the chandelier
    warm = '#ffe9cb'
    area(mx, my, 3.0, (mx, my, 0), .8, .8, 34, warm); area(mx, my, 3.3, (mx, my, 5), .8, .8, 26, warm)
    def lit(x, y, z, px, py, pz, w, ang=40):
        spot(px, py, pz, (x, y, z), w, ang, .9, .05, warm)
    lit(0, 0, CZ, .15, -2.5, H - .55, 330, 26)
    for x in (-1.0, 1.35):
        lit(x, 0, CZ, x, -2.3, H - .55, 150, 30)
    lit(-2.2, 0, 2.6, -2, -2.3, H - .5, 70, 45)
    for y, w in ((my + 2.35, 130), (my + 1.15, 190), (my - 1.5, 60)):
        lit(X1, y, 1.65, X1 - 2.2, y, H - .55, w, 36)
    for x, w in ((mx, 300), (mx + 1.95, 220), (mx - 1.7, 130)):
        lit(x, -D, 1.8, x, -D + 2.3, H - .55, w, 42)
    lit(X0, my - .6, 1.8, X0 + 2.3, my - .6, H - .55, 220, 40)


# ---------------------------------------------------------------- the Prado

def poly(name, pts, put, material, size):
    """A flat outline (x, z) with the picture over it, placed by put(x, z) -> (x, y, z); size the picture's (w, h)."""
    c = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
    n = len(pts)
    vs = [put(*c)] + [put(*p) for p in pts]
    uv = [(x / size[0], z / size[1]) for x, z in [c] + pts]
    fs = [[0, 1 + k, 1 + (k + 1) % n] for k in range(n)]
    return mesh(name, vs, fs, material, False, [[uv[i] for i in f] for f in fs])


def stand(put, w, h, wp, dp):
    """The Prado's support for a triptych: a low platform, a pedestal with a sloping face, both grey metal."""
    out = [box('platform', -wp / 2, wp / 2, -dp, .35, .06, .2, 'bk_metal'), box('platfoot', -wp / 2 + .12, wp / 2 - .12, -dp + .12, .3, 0, .06, 'bk_dark')]
    b, t = w / 2, w / 2 - .12
    v = [(-b, -.38, .2), (b, -.38, .2), (b, .2, .2), (-b, .2, .2), (-t, -.10, h), (t, -.10, h), (t, .14, h), (-t, .14, h)]
    out.append(mesh('pedestal', v, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]], 'bk_metal'))
    for o in out:
        put(o)


def bosch():
    """Room 56A of the Prado, Madrid, as it was hung again in 2020, after a press photograph: what stands where, the
    colours and the stone. Its length, breadth and height are estimated from the triptych's known size."""
    wall = mat('bk_wall', image=tex('bosch_wall.jpg'), scale=3)
    stone = mat('bk_stone', image=tex('bosch_stone.jpg'), scale=1.3)
    floor = mat('bk_floor', image=tex('bosch_floor.jpg'), scale=1.0, rough=.22)
    border = mat('bk_floorb', image=tex('bosch_stone.jpg'), scale=1.1, rough=.4)
    ceil = mat('bk_ceiling', image=tex('bosch_ceil.jpg'), scale=2)
    mat('bk_metal', '#4c4f50'); mat('bk_dark', '#131313'); mat('bk_black', '#1a1817'); mat('pr_post', '#3a3026', rough=.4, metal=.6); mat('bk_gold', '#8b6b34'); mat('bk_bwood', '#1d1712')
    X0, X1, D, H, HC, DADO = -10.8, 8.2, 9.0, 4.8, 6.0, .62
    G = -.95                                            # the Garden's plane, in front of its wall

    def portal(x, w, h, put):
        """A stone doorway."""
        for s in (-1, 1):
            q = sorted((x + s * w / 2, x + s * (w / 2 + .42)))
            put(box('jamb', q[0], q[1], -.09, .5, 0, h + .42, stone)); put(box('jamb2', q[0] + (.05 if s > 0 else .12), q[1] - (.12 if s > 0 else .05), -.12, -.09, 0, h + .32, stone))
        put(box('lintel', x - w / 2, x + w / 2, -.09, .5, h, h + .42, stone))

    def wall_(L, put, doors=()):
        a, b = -L / 2, L / 2
        cuts = [a] + [v for d in doors for v in (d[0] - d[1] / 2 - .4, d[0] + d[1] / 2 + .4)] + [b]
        for x0, x1 in zip(cuts[::2], cuts[1::2]):
            put(quad('wall', (x0, 0, DADO), (x1, 0, DADO), (x1, 0, H), (x0, 0, H), wall))
            put(quad('dado', (x0, -.05, 0), (x1, -.05, 0), (x1, -.05, DADO), (x0, -.05, DADO), stone))
            put(quad('dadotop', (x0, -.05, DADO), (x1, -.05, DADO), (x1, 0, DADO), (x0, 0, DADO), stone))
            put(box('base', x0, x1, -.075, -.05, 0, .14, stone))
            n = max(1, round((x1 - x0) / 1.6))
            for k in range(1, n):
                xj = x0 + (x1 - x0) * k / n
                put(quad('joint', (xj - .003, -.0512, 0), (xj + .003, -.0512, 0), (xj + .003, -.0512, DADO), (xj - .003, -.0512, DADO), mat('bk_joint', '#a89d8b') if 'bk_joint' not in MATS else 'bk_joint'))
        for x, w, h in doors:
            put(quad('wall', (x - w / 2 - .4, 0, h + .4), (x + w / 2 + .4, 0, h + .4), (x + w / 2 + .4, 0, H), (x - w / 2 - .4, 0, H), wall))
            portal(x, w, h, put)
            # the room beyond
            for q in (((x - 3, .5, 0), (x + 3, .5, 0), (x + 3, 6, 0), (x - 3, 6, 0), floor), ((x - 3, 6, 0), (x + 3, 6, 0), (x + 3, 6, H), (x - 3, 6, H), 'bk_white'),
                      ((x - 3, .5, 0), (x - 3, 6, 0), (x - 3, 6, H), (x - 3, .5, H), 'bk_white'), ((x + 3, 6, 0), (x + 3, .5, 0), (x + 3, .5, H), (x + 3, 6, H), 'bk_white'),
                      ((x - 3, 6, H), (x + 3, 6, H), (x + 3, .5, H), (x - 3, .5, H), ceil)):
                put(quad('beyond', *q))
        # cornice and cove
        put(run_along('cornice', a, b, H, [(0, -.22), (.05, -.2), (.05, -.12), (.12, -.08), (.16, 0), (.24, .03), (.24, .10), (.2, .13)], stone))
        prof = [(.2, .13)] + [(.2 + 1.3 * (1 - math.cos(t)), .13 + (HC - H - .13) * math.sin(t)) for t in np.linspace(0, pi / 2, 10)][1:]
        o = run_along('cove', a, b, H, prof, ceil)
        for p in o.data.polygons:
            p.use_smooth = True
        put(o)

    mat('bk_white', '#b9c0c2')
    mx, my = (X0 + X1) / 2, -D / 2

    def front(o):
        for v in o.data.vertices:
            v.co.x += mx
        o.data.update()
    back = lambda o: turned(o, 'b', (mx, -D))
    right = lambda o: turned(o, 'r', (X1, my))
    left = lambda o: turned(o, 'l', (X0, my))
    wall_(X1 - X0, front); wall_(X1 - X0, back)
    wall_(D, right, [(2.6, 1.8, 3.1)]); wall_(D, left, [(-2.6, 1.8, 3.1)])
    B = .75
    quad('floor', (X0 + B, -D + B, 0), (X1 - B, -D + B, 0), (X1 - B, -B, 0), (X0 + B, -B, 0), floor)
    for a, b, c, d in ((X0, X1, -B, 0), (X0, X1, -D, -D + B), (X0, X0 + B, -D + B, -B), (X1 - B, X1, -D + B, -B)):
        quad('border', (a, c, 0), (b, c, 0), (b, d, 0), (a, d, 0), border)
    c = 1.5
    quad('ceiling', (X0 + c, -c, HC), (X1 - c, -c, HC), (X1 - c, -D + c, HC), (X0 + c, -D + c, HC), ceil)
    # --- the Garden's own support, label and cord (the triptych itself is the app's)
    def at_garden(o):
        for v in o.data.vertices:
            v.co.y += G
        o.data.update()
    stand(at_garden, 2.7, .9, 4.7, 1.35)
    tube('strut', [(-.8, G + .1, .88), (-.8, G + .12, 2.6)], .03, 'pr_post', 8); tube('strut', [(.8, G + .1, .88), (.8, G + .12, 2.6)], .03, 'pr_post', 8)
    mat('oc_paint', image=os.path.join(WORK, 'bosch_c', 'preview.png')); mat('oc_frame', '#15120f')
    box('oc_back', -.96, .96, G + .012, G + .06, .9, 2.955, 'oc_frame')
    quad('oc_c', (-.8625, G + .01, .999), (.8625, G + .01, .999), (.8625, G + .01, 2.857), (-.8625, G + .01, 2.857), 'oc_paint', PIC)
    for s, n in ((-1, 'l'), (1, 'r')):
        a = math.radians(25); p = (s * .9615, G); q = (s * (.9615 + .963 * math.cos(a)), G - .963 * math.sin(a))
        mat(f'oc_p{n}', image=os.path.join(WORK, f'bosch_{n}', 'preview.png'))
        (p0, q0) = (q, p) if s < 0 else (p, q)
        quad(f'oc_{n}', (p0[0], p0[1], .9), (q0[0], q0[1], .9), (q0[0], q0[1], 2.955), (p0[0], p0[1], 2.955), f'oc_p{n}', PIC)
    label('label_bosch', -3.6, 1.55, .9, .64, tex('label_bosch.jpg'))
    posts = [(-3.0, -1.2), (-2.9, -2.75), (-1.45, -3.0), (0, -3.05), (1.45, -3.0), (2.9, -2.75), (3.0, -1.2)]

    def cord(pts):
        for k, (x, y) in enumerate(pts):
            tube('post', [(x, y, 0), (x, y, .9)], .012, 'pr_post', 10); lathe('postfoot', x, y, [(.001, .03), (.05, .025), (.14, .012), (.145, 0)], 'pr_post', seg=24)
            if k:
                (x0, y0) = pts[k - 1]
                tube('cord', [(x0 + (x - x0) * u, y0 + (y - y0) * u, .86 - .28 * u * (1 - u)) for u in np.linspace(0, 1, 9)], .004, 'pr_post', 5)
    cord(posts)
    # --- the Haywain, on the far wall; the Magi, on the long wall opposite; the Sins' table
    hay = mat('bk_hay', image=tex('bo_haywain.jpg'))
    def at_hay(o):
        for v in o.data.vertices:
            v.co.y -= .8; v.co.x -= 1.2
        right(o)
    stand(at_hay, 1.7, .95, 3.0, 1.2)
    W, Z0, Z1 = 2.12, .95, 2.37
    u = lambda px: px / 595
    for x0, x1, s in ((7, 152, -1), (152, 442, 0), (442, 588, 1)):
        w = (x1 - x0) / 581 * W; hc = (442 - 152) / 581 * W / 2; a = math.radians(18)
        p, q = {0: ((-hc, 0), (hc, 0)), -1: ((-hc - w * math.cos(a), -w * math.sin(a)), (-hc, 0)), 1: ((hc, 0), (hc + w * math.cos(a), -w * math.sin(a)))}[s]
        at_hay(quad('hay', (*p, Z0), (*q, Z0), (*q, Z1), (*p, Z1), hay, [(u(x0), .02), (u(x1), .02), (u(x1), .98), (u(x0), .98)]))
        at_hay(quad('hayback', (q[0], q[1] + .04, Z0), (p[0], p[1] + .04, Z0), (p[0], p[1] + .04, Z1), (q[0], q[1] + .04, Z1), 'bk_bwood'))
        for (pp, qq) in ((p, p), (q, q)):
            at_hay(quad('hayedge', (pp[0], pp[1], Z0), (pp[0], pp[1] + .04, Z0), (pp[0], pp[1] + .04, Z1), (pp[0], pp[1], Z1), 'bk_bwood'))
        at_hay(quad('haytop', (p[0], p[1], Z1), (q[0], q[1], Z1), (q[0], q[1] + .04, Z1), (p[0], p[1] + .04, Z1), 'bk_bwood'))
    magi = mat('bk_magi', image=tex('bo_magi.jpg'))
    MX = -1.5 - mx
    def at_magi(o):
        for v in o.data.vertices:
            v.co.y -= .8; v.co.x -= MX
        back(o)
    stand(at_magi, 1.4, .95, 2.6, 1.2)
    k = 1.686 / 594; IW, IH = 595 * k, 518 * k
    half = [(148, 517), (148, 167), (172, 163), (186, 140), (189, 100), (192, 70), (205, 40), (230, 17), (262, 7), (296, 4)]
    cen = half + [(592 - x, y) for x, y in half[-2::-1]]
    wl = [(0, 517), (0, 4), (35, 8), (70, 22), (96, 45), (108, 75), (112, 110), (118, 140), (132, 162), (147, 168), (147, 517)]
    wr = [(594 - x, y) for x, y in wl[::-1]]
    for pts, s, hx in ((cen, 0, 0), (wl, -1, 147), (wr, 1, 447)):
        P = [(x * k, (518 - y) * k) for x, y in pts]
        a = math.radians(22)
        def put(x, z, off=0.0):
            d = x - hx * k; X = hx * k - IW / 2 + (d * math.cos(a) if s else d); Y = -abs(d) * math.sin(a) if s else 0
            return (X, Y + off, .95 + z)
        at_magi(poly('magi', P, put, magi, (IW, IH)))
        at_magi(poly('magib', P[::-1], lambda x, z: put(x, z, .04), 'bk_bwood', (IW, IH)))
        at_magi(mesh('magie', [put(*p) for p in P] + [put(*p, .04) for p in P], [[i, (i + 1) % len(P), len(P) + (i + 1) % len(P), len(P) + i] for i in range(len(P))], 'bk_bwood'))
    for n, w, h, x in (('anthony', .525, .73, 2.6), ('stone', .345, .485, 4.2)):
        hung(n, tex(f'bo_{n}.jpg'), w, h, mx - x, 1.6, ('b', mx, -D), [(-.004, .006, None), (0, .012, 'bk_gold'), (.015, .018, 'bk_gold'), (.018, .014, 'bk_bwood'), (.07, .03, 'bk_bwood'), (.075, .036, 'bk_gold'), (.085, .036, 'bk_gold'), (.085, 0, 'bk_bwood')])
    tx, ty = -6.6, -2.9
    box('plinth', tx - .55, tx + .55, ty - .5, ty + .5, 0, .68, 'bk_black'); box('case', tx - .85, tx + .85, ty - .75, ty + .75, .68, .93, 'bk_black')
    mat('bk_sins', image=tex('bo_sins.jpg'))
    quad('sins', (tx - .6975, ty - .5975, .935), (tx + .6975, ty - .5975, .935), (tx + .6975, ty + .5975, .935), (tx - .6975, ty + .5975, .935), 'bk_sins', PIC)
    # --- track lights, hung in a ring under the ceiling
    mat('pr_rail', '#1d1d1d', rough=.5); mat('em_spot', '#fff0d8', emit=4); mat('bk_rail', '#1d1d1d')
    Z = 5.1; r = 1.7
    ring = [(X0 + r, -r, Z), (X1 - r, -r, Z), (X1 - r, -D + r, Z), (X0 + r, -D + r, Z)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        tube('rail', [a, b], .022, 'pr_rail', 6)
        n = max(2, round(math.dist(a, b) / 2.2))
        for k2 in range(n):
            p = [a[i] + (b[i] - a[i]) * (k2 + .5) / n for i in range(3)]
            tube('head', [(p[0], p[1], Z - .05), (p[0], p[1], Z - .22)], .045, 'pr_rail', 10); lathe('lamp', p[0], p[1], [(.001, Z - .225), (.035, Z - .223)], 'em_spot', seg=12)
            tube('rod', [(p[0], p[1], Z), (p[0], p[1], HC)], .006, 'pr_rail', 5)
    w = '#fff0dc'
    def lit(x, y, z, px, py, watts, ang=36):
        spot(px, py, Z - .25, (x, y, z), watts, ang, .8, .05, w)
    for x in (-1.5, -.5, .5, 1.5):
        lit(x, G, 1.95, x * 1.25, -4.4, 270, 34)
    lit(0, 0, 2.2, 0, -.5, 60, 120)                       # behind it, on the wall and the wings' backs
    for x, y, watts in ((-8.5, -.02, 90), (-5, -.02, 90), (5, -.02, 100), (7, -.02, 70), (-8, -D, 80), (1, -D, 120), (4.6, -D, 130), (7, -D, 60)):
        lit(x, y, 1.9, x, -r if y > -1 else -D + r, watts, 70)
    lit(X1 - .8, my + 1.2, 1.7, X1 - 3.4, my + 1.2, 420, 40); lit(-1.5, -D + .8, 1.7, -1.5, -D + 3.3, 420, 40)
    lit(tx, ty, .9, tx + .4, ty - .5, 190, 34)
    lit(X0, my + 1.5, 1.7, X0 + 2.6, my + 1.5, 120, 60)
    for x in np.linspace(X0 + 2.5, X1 - 2.5, 4):
        area(x, my, HC - .1, (x, my, 0), 2.5, 3, 45, '#f3f4ff')
        area(x, my, 4.6, (x, my, 9), 2.0, 3, 45, '#f6f3ea')
    for xx, yy in ((X1 + 3, my - 2.6), (X0 - 3, my - 2.6)):
        area(xx, yy, H - .1, (xx, yy, 0), 2, 2, 160, '#f4f2ea')


# ---------------------------------------------------------------- Goya's house

def night_saturn():
    """The Quinta by candles: what the day gave goes, the flames on the table are lit."""
    for o in bpy.data.objects:
        if o.type == 'LIGHT':
            o.data.energy *= o.get('night', 0.0)
    for x, y, z in FLAMES:
        point(x, y, z + .03, 9)
    e = bpy.data.materials['em_sky'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
    was, e.default_value = e.default_value, .004

    def undo():
        e.default_value = was
    return undo


FLAMES = []


def saturn():
    """The ground floor of the Quinta del Sordo (pulled down in 1909), 9 x 4.5 x 3 m. What hung where: Yriarte (1867) as
    Glendinning reads him; scholars differ. How the walls were dressed: Laurent's photographs of 1874, whose mouldings
    and frieze these are. The colours of the paper, the floor, the windows and the furniture are guesses."""
    FLAMES.clear()
    paper = mat('bk_paper', image=tex('quinta_paper.jpg'), scale=1.1)
    darkm = mat('bk_darkband', image=tex('quinta_dark.jpg'), scale=.8)
    mould = mat('bk_mould', image=tex('quinta_mould.jpg')); frieze = mat('bk_frieze', image=tex('quinta_frieze.jpg'))
    plaster = mat('bk_plaster', image=tex('quinta_plaster.jpg'), scale=1.5)
    floor = mat('bk_floor', image=tex('quinta_floor.jpg'), normal=ph('terracotta_floor_tiles', 'nor_gl'), scale=1.6, rough=.75)
    wood = mat('bk_wood', image=tex('quinta_wood.jpg'), scale=.8); mah = mat('bk_mahogany', image=tex('quinta_mahogany.jpg'), scale=1.0)
    mat('em_sky', '#dfe8f2', emit=1.6); rush = mat('bk_rush', '#8d7446'); mat('bk_brass', '#9a7838'); mat('bk_candle', '#e8dcc0', rough=.6); mat('em_flame', '#ffc46e', emit=6); mat('pr_lead', '#6d6a60', rough=.5)
    W, D, H = 4.5, 9.0, 3.0
    M, B, Z0, ZT = .084, .072, .80, 2.63                 # the mouldings' and the bands' breadth; the rail, the top band
    flat = [(0, .004), (1, .004)]

    def strip_(put, x0, z0, x1, z1, inner, material=mould, rep=2.0, off=.005, v=(0, 1)):
        """A run of printed moulding x0..x1, z0..z1; inner: which side its beads are on ('l', 'r', 'b' or 't')."""
        a = [(x0, -off, z0), (x1, -off, z0), (x1, -off, z1), (x0, -off, z1)]
        lo, hi = v
        uv = {'t': lambda p: (p[0] / rep, lo if p[2] == z0 else hi), 'b': lambda p: (p[0] / rep, hi if p[2] == z0 else lo),
              'l': lambda p: (p[2] / rep, hi if p[0] == x0 else lo), 'r': lambda p: (p[2] / rep, lo if p[0] == x0 else hi)}[inner]
        put(quad('strip', *a, material, [uv(p) for p in a]))

    def wall(L, put, pics, opens):
        """pics: (name, x, w, h, z of its foot, image); opens: (x, w, z0, z1), windows and the door."""
        a, b = -L / 2, L / 2
        xs = [a]
        for x, w, z0, z1 in sorted(opens):
            xs += [x - w / 2, x + w / 2]
        xs.append(b)
        for x0, x1 in zip(xs[::2], xs[1::2]):
            put(quad('paper', (x0, 0, 0), (x1, 0, 0), (x1, 0, H), (x0, 0, H), paper))
        for x, w, z0, z1 in opens:
            if z0 > 0:
                put(quad('paper', (x - w / 2, 0, 0), (x + w / 2, 0, 0), (x + w / 2, 0, z0), (x - w / 2, 0, z0), paper))
            put(quad('paper', (x - w / 2, 0, z1), (x + w / 2, 0, z1), (x + w / 2, 0, H), (x - w / 2, 0, H), paper))
        doors = [o for o in opens if o[2] == 0]
        clear = []                                        # where the rail along the wall is broken
        for x, w, z0, z1 in opens:
            if z0 < Z0 + M:
                clear.append((x - w / 2, x + w / 2))
        seg, x = [], a
        for c0, c1 in sorted(clear) + [(b, b)]:
            seg.append((x, c0)); x = c1
        for x0, x1 in seg:
            strip_(put, x0, Z0, x1, Z0 + M, 't')
        # along the top: a dark band, the printed cornice, plain plaster to the ceiling
        put(quad('band', (a, -.003, ZT - B), (b, -.003, ZT - B), (b, -.003, ZT), (a, -.003, ZT), darkm))
        put(quad('frieze', (a, -.012, ZT), (b, -.012, ZT), (b, -.012, ZT + .16), (a, -.012, ZT + .16), frieze, [(a / 1.38, 0), (b / 1.38, 0), (b / 1.38, 1), (a / 1.38, 1)]))
        put(quad('friezeu', (a, 0, ZT), (b, 0, ZT), (b, -.012, ZT), (a, -.012, ZT), darkm))
        put(quad('plas', (a, -.004, ZT + .16), (b, -.004, ZT + .16), (b, -.004, H), (a, -.004, H), plaster))
        for name, x, w, h, z, image in pics:
            x0, x1, z1 = x - w / 2, x + w / 2, z + h
            small = z > 1.5
            k = .55 if small else 1.0
            m = M * k
            o = x0 - m - B * k, x1 + m + B * k
            put(quad('surround', (o[0], -.003, (z - m - B * k) if small else Z0 + M), (o[1], -.003, (z - m - B * k) if small else Z0 + M), (o[1], -.003, ZT - B), (o[0], -.003, ZT - B), darkm))
            if not small:
                for s, xx in ((-1, o[0]), (1, o[1])):
                    strip_(put, min(xx, xx + s * M), Z0 + M, max(xx, xx + s * M), ZT - B, 'r' if s < 0 else 'l')
            f = carved('mould', x, z + h / 2, w, h, m, mould, flat, -.002, 2.0); put(f)
            if image:
                mat(f'bk_p_{name}', image=image)
                put(quad(name, (x0, -.005, z), (x1, -.005, z), (x1, -.005, z1), (x0, -.005, z1), f'bk_p_{name}', PIC))
        for x, w, z0, z1 in opens:                        # a deep opening in the adobe, plastered
            x0, x1, T = x - w / 2, x + w / 2, .45
            put(quad('reveal', (x0, 0, z0), (x0, T, z0), (x0, T, z1), (x0, 0, z1), plaster)); put(quad('reveal', (x1, T, z0), (x1, 0, z0), (x1, 0, z1), (x1, T, z1), plaster))
            put(quad('reveal', (x0, 0, z1), (x0, T, z1), (x1, T, z1), (x1, 0, z1), plaster)); put(quad('sill', (x0, T, z0), (x0, 0, z0), (x1, 0, z0), (x1, T, z0), wood if z0 else floor))
            for xx, s in ((x0, -1), (x1, 1)):
                q = sorted((xx, xx + s * .07)); put(box('arch', q[0], q[1], -.02, 0, max(z0 - .07, 0), z1 + .07, wood))
            put(box('arch', x0, x1, -.02, 0, z1, z1 + .07, wood))
            if z0:
                put(box('arch', x0 - .07, x1 + .07, -.04, 0, z0 - .07, z0, wood))
                # a casement with small panes, its inside shutters folded back
                for xx in (x0, x - .025, x1 - .05):
                    put(box('sash', xx, xx + .05, T - .07, T - .03, z0, z1, wood))
                for k in range(5):
                    zz = z0 + (z1 - z0 - .04) * k / 4
                    put(box('sash', x0, x1, T - .065, T - .035, zz, zz + .04, wood))
                for xx in (x0 + w * .25 + .0125, x0 + w * .75 - .0125):
                    put(box('sash', xx - .012, xx + .012, T - .06, T - .04, z0, z1, wood))
                put(quad('sky', (x0 - .6, T + .5, z0 - .6), (x1 + .6, T + .5, z0 - .6), (x1 + .6, T + .5, z1 + .6), (x0 - .6, T + .5, z1 + .6), 'em_sky'))
                for s in (-1, 1):
                    e = x + s * (w / 2)
                    put(box('shutter', min(e - s * .03, e), max(e - s * .03, e), -.02 - .0, .40, z0 + .03, z1 - .03, wood))
                    for za, zb in ((z0 + .12, (z0 + z1) / 2 - .05), ((z0 + z1) / 2 + .05, z1 - .12)):
                        put(box('shutterp', min(e - s * .04, e - s * .03), max(e - s * .04, e - s * .03), .06, .33, za, zb, wood))
            else:
                for s in (-1, 1):                          # two leaves, shut
                    q = sorted((x, x + s * w / 2))
                    put(box('leaf', q[0] + .002, q[1] - .002, .02, .06, 0, z1, wood))
                    for za, zb in ((.15, .85), (1.0, z1 - .15)):
                        put(frame('leafp', x + s * w / 4, (za + zb) / 2, w / 2 - .18, zb - za, .02, [(0, .0, None), (.01, .012, wood), (.03, .012, wood), (.04, 0, wood)], wood))
                lathe_ = None

    G = lambda n: tex(f'go_{n}.jpg')
    F = Z0 + M + B + M                                    # the pictures' foot
    noop = lambda o: o
    wall(W, noop, [('judith', -1.35, .814, 1.435, F, G('judith')), ('saturn', 1.35, .814, 1.435, F, None)], [(0, 1.0, 1.0, 2.5)])
    wall(W, lambda o: turned(o, 'b', (0, -D)), [('leocadia', 1.385, 1.294, 1.457, F, G('leocadia')), ('oldmen', -1.35, .656, 1.425, F, G('oldmen')), ('eating', 0, .834, .493, 2.02, G('eating'))], [(0, 1.0, 0, 1.92)])
    wall(D, lambda o: turned(o, 'l', (-W / 2, -D / 2)), [('sabbath', 0, 4.357, 1.405, F, G('sabbath'))], [(3.45, 1.0, 1.0, 2.5)])
    wall(D, lambda o: turned(o, 'r', (W / 2, -D / 2)), [('romeria', 0, 4.36, 1.385, F, G('romeria'))], [(3.45, 1.0, 1.0, 2.5)])
    picture('saturn', 1.35, F + 1.435 / 2, .814, 1.435, -.005, os.path.join(WORK, 'saturn', 'preview.png'))
    quad('floor', (-W / 2, -D, 0), (W / 2, -D, 0), (W / 2, 0, 0), (-W / 2, 0, 0), floor)
    for x0, x1, y0, y1 in ((-.5, .5, -D - .45, -D),):
        quad('floor2', (x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0), floor)
    quad('ceiling', (-W / 2, 0, H), (W / 2, 0, H), (W / 2, -D, H), (-W / 2, -D, H), plaster)
    for x0, x1, y0, y1 in ((-W / 2, W / 2, -.015, 0), (-W / 2, W / 2, -D, -D + .015), (-W / 2, -W / 2 + .015, -D, 0), (W / 2 - .015, W / 2, -D, 0)):
        if y0 == -D and x1 == W / 2 and x0 == -W / 2:
            for a, b in ((-W / 2, -.57), (.57, W / 2)):
                box('skirt', a, b, y0, y1, 0, .13, wood)
        else:
            box('skirt', x0, x1, y0, y1, 0, .13, wood)
    # --- the table, its chairs, its candles
    TY = -5.1
    rbox('tabletop', -.6, .6, TY - 1.5, TY + 1.5, .73, .765, mah, .008)
    box('apron', -.5, .5, TY - 1.38, TY + 1.38, .64, .73, mah)
    for x in (-.5, .5):
        for y in (TY - 1.35, TY + 1.35):
            lathe('leg', x, y, [(.022, 0), (.03, .03), (.02, .06), (.032, .35), (.04, .58), (.04, .7)], mah, seg=12, smooth=True)

    def chair(cx, cy, ang):
        parts = []
        for x, y, h in ((-.2, -.18, .44), (.2, -.18, .44), (-.18, .2, .98), (.18, .2, .98)):
            parts.append(tube('cleg', [(x, y, 0), (x, y * (1.05 if h > .5 else 1), h)], .018, wood, 8))
        parts.append(rbox('seat', -.22, .22, -.2, .2, .42, .46, rush, .012))
        for z in (.6, .75, .9):
            parts.append(box('slat', -.17, .17, .195, .213, z, z + .07, wood))
        for x in (-.19, .19):
            parts.append(tube('rung', [(x, -.18, .2), (x, .2, .2)], .011, wood, 6))
        parts.append(tube('rung', [(-.2, -.18, .28), (.2, -.18, .28)], .011, wood, 6))
        c, s = math.cos(ang), math.sin(ang)
        for o in parts:
            for v in o.data.vertices:
                x, y, z = v.co; v.co = (cx + c * x - s * y, cy + s * x + c * y, z)
            o.data.update()
    for y, t in ((TY - .95, .06), (TY, -.05), (TY + .95, .04)):
        chair(-.78, y, pi / 2 + t); chair(.78, y, -pi / 2 - t)
    chair(1.75, -8.2, pi * .9)
    for y in (TY - .75, TY + .8):
        z = .765
        lathe('stick', 0, y, [(.075, z), (.075, z + .012), (.03, z + .03), (.014, z + .06), (.022, z + .12), (.012, z + .16), (.018, z + .24), (.012, z + .27), (.02, z + .28)], 'bk_brass', seg=20, smooth=True)
        for dx, dz in ((-.13, 0), (0, .06), (.13, 0)):
            if dx:
                tube('arm', [(0, y, z + .24), (dx * .5, y, z + .21), (dx, y, z + .23), (dx, y, z + .27)], .007, 'bk_brass', 7)
            lathe('cup', dx, y, [(.008, z + .26 + dz), (.024, z + .275 + dz), (.016, z + .285 + dz), (.016, z + .30 + dz)], 'bk_brass', seg=12, smooth=True)
            lathe('candle', dx, y, [(.011, z + .29 + dz), (.011, z + .44 + dz), (.001, z + .442 + dz)], 'bk_candle', seg=10, smooth=True)
            lathe('flame', dx, y, [(.002, z + .445 + dz), (.007, z + .462 + dz), (.004, z + .485 + dz), (.0005, z + .505 + dz)], 'em_flame', seg=8, smooth=True)
            FLAMES.append((dx, y, z + .46 + dz))
    # --- daylight, from the three windows
    sun = '#e8eefc'
    for x, y, lx, ly, w in ((0, .42, 0, -3, 130), (-W / 2 - .42, -1.05, 0, -1.6, 110), (W / 2 + .42, -7.95, 0, -7.2, 150)):
        area(x, y, 1.75, (lx, ly, .9), 1.0 if abs(x) < 1 else 1.0, 1.5, w, sun)
    area(0, -4.5, 2.9, (0, -4.5, 0), 3, 7, 16, '#f1e6d2')


# ---------------------------------------------------------------- the Bayeux Tapestry's gallery

BAY = dict(L=68.39, A=33.9, R=2.0)                        # the cloth's length; where the bend begins, and its radius


def bay(s):
    """A point of the cloth, s metres from its start: (x, y), and the way out to the visitor."""
    A, R = BAY['A'], BAY['R']
    if s <= A:
        return (s, 0.0), (0.0, -1.0)
    f = (s - A) / R
    if f <= pi:
        c, n = math.cos(f - pi / 2), math.sin(f - pi / 2)
        return (A + R * c, R + R * n), (c, n)
    return (A - (s - A - pi * R), 2 * R), (0.0, 1.0)


def bayeux():
    """The gallery the Tapestry hung in from 1983 to 2025, in Bayeux, after photographs: the case, its lights, the boards
    over it and the rail. The U's bend comes at the crossing, as in the photographs; its radius, the passage's breadth
    and the room's height are estimates."""
    black = mat('bk_black', '#0c0b0b', rough=.6); wall = mat('bk_wall', '#141315'); floor = mat('bk_floor', '#1d1c1f', rough=.9)
    board = mat('bk_board', image=tex('bay_board.jpg'), scale=1.4); sill = mat('bk_sill', image=tex('bay_sill.jpg'), scale=1.2)
    inner = mat('bk_inner', '#060504'); pane = mat('bk_pane', '#d9c9a6'); steel = mat('bk_steel', '#3a3836')
    mat('em_tube', '#ffe3b0', emit=9); mat('em_lit', '#ffdca2', emit=.55); mat('pr_joint', '#9fb3a6', rough=.2)
    mat('oc_linen', image=tex('bay_linen.jpg')); mat('em_exit', '#2fbf6a', emit=.8); mat('em_far', '#ffd9a0', emit=.5)
    L = BAY['L']
    S0, S1 = -.45, L + .45
    ss = [S0] + [x for x in [k * 1.5 for k in range(1, 23)] if x < BAY['A'] - .3] + [BAY['A'] + BAY['R'] * pi * k / 28 for k in range(29)]
    x = ss[-1] + 1.2
    while x < S1 - .4:
        ss.append(x); x += 1.5
    ss.append(S1)

    def at(s, d, z):
        (px, py), (nx, ny) = bay(s)
        return (px + nx * d, py + ny * d, z)

    def sweep(name, prof, material, sm=False, st=None, rep=None):
        pts = st or ss
        vs = [at(s, d, z) for s in pts for d, z in prof]
        n = len(prof); fs, uv = [], []
        run_ = [0.0]
        for k in range(1, n):
            run_.append(run_[-1] + math.dist(prof[k], prof[k - 1]))
        for i in range(len(pts) - 1):
            for k in range(n - 1):
                fs.append([i * n + k, (i + 1) * n + k, (i + 1) * n + k + 1, i * n + k + 1])
                uv.append([(pts[i] / (rep or 1), run_[k] / (rep or 1)), (pts[i + 1] / (rep or 1), run_[k] / (rep or 1)), (pts[i + 1] / (rep or 1), run_[k + 1] / (rep or 1)), (pts[i] / (rep or 1), run_[k + 1] / (rep or 1))])
        return mesh(name, vs, fs, material, sm, uv if rep else None)

    H = 3.3
    sweep('above', [(.30, H), (.30, 2.38)], black)
    sweep('board', [(.30, 2.39), (.60, 2.39), (.46, 2.07), (.36, 2.04)], board, rep=1.4)
    sweep('head', [(.36, 2.04), (.36, 1.97), (.27, 1.97), (.27, 2.01)], sill, rep=1.2)
    sweep('lid', [(.27, 2.01), (-.02, 2.01)], inner)
    sweep('tubes', [(.25, 2.005), (.25, 1.975), (.19, 1.975), (.19, 2.005)], 'em_tube')
    sweep('tube2', [(.13, 2.005), (.13, 1.99), (.11, 1.99), (.11, 2.005)], 'em_tube')
    sweep('back', [(-.02, 2.01), (-.02, 1.02)], inner)
    sweep('bed', [(-.02, 1.02), (.04, 1.00)], inner)
    sweep('lit', [(.04, 1.00), (.27, .985)], 'em_lit')
    sweep('sill', [(.27, .985), (.27, 1.05), (.36, 1.05), (.39, 1.03), (.53, .965), (.54, .93), (.50, .91)], sill, rep=1.2)
    sweep('front', [(.50, .91), (.42, .86), (.42, .10), (.47, .10), (.47, 0)], black)
    o = sweep('oc_cloth', [(0, 1.149), (0, 1.854)], 'oc_linen')
    # the panes' joints, the boards' brackets, the rail
    s = .9
    while s < L:
        for d in (.30,):
            sweep('joint', [(d, 1.05), (d, 1.97)], 'pr_joint', st=[s - .003, s + .003])
        s += 3.3
    s = .4
    while s < L:
        (px, py), (nx, ny) = bay(s); tx, ty = -ny, nx
        p = lambda a, d, z: (px + tx * a + nx * d, py + ty * a + ny * d, z)
        for a0, a1, d0, z0, d1, z1 in ((-.05, .05, .604, 2.395, .575, 2.33),):
            put = [p(a0, d0, z0), p(a1, d0, z0), p(a1, d1 + .006, z1), p(a0, d1 + .006, z1)]
            quad('bracket', *put, steel)
        tube('bolt', [p(0, .585, 2.36), p(0, .612, 2.355)], .009, steel, 6)
        tube('hanger', [p(0, .55, 2.39), p(0, .31, 2.67)], .012, steel, 6)
        s += 1.15
    pts = [at(s, .86, .93) for s in ss]
    tube('rail', pts, .019, steel, 10)
    s = .2
    while s < L:
        tube('post', [at(s, .86, .93), at(s, .86, .02)], .014, steel, 8)
        a = at(s, .86, 0)
        lathe('foot', a[0], a[1], [(.05, 0), (.05, .012), (.0, .014)], steel, seg=12)
        s += 1.9
    # the island's blunt end, and the case's
    xe, R2 = at(S1, 0, 0)[0], 2 * BAY['R']
    quad('end', (S0, .02, 0), (S0, -.50, 0), (S0, -.50, 2.39), (S0, .02, 2.39), black)
    quad('end', (xe, R2 + .50, 0), (xe, R2 - .02, 0), (xe, R2 - .02, 2.39), (xe, R2 + .50, 2.39), black)
    quad('end', (S0, R2 / 2, 0), (S0, -.30, 0), (S0, -.30, H), (S0, R2 / 2, H), wall)
    quad('end', (xe, R2 / 2, 0), (S0, R2 / 2, 0), (S0, R2 / 2, H), (xe, R2 / 2, H), wall)
    quad('end', (xe, R2 + .30, 0), (xe, R2 / 2, 0), (xe, R2 / 2, H), (xe, R2 + .30, H), wall)
    # the room
    X0, X1, Y0, Y1 = -5.0, BAY['A'] + BAY['R'] + 3.6, -3.6, R2 + 3.6
    e, F = .95, BAY['A'] + BAY['R'] + .95                  # where you can stand; the rest is out of reach
    for x0, x1, y0, y1, m in ((X0, X1, Y0, -e, floor), (X0, X1, R2 + e, Y1, floor), (F, X1, -e, R2 + e, floor), (X0, -.9, -e, R2 + e, floor), (-.9, F, -e, R2 + e, mat('bk_under', '#1d1c1f', rough=.9))):
        quad('floor', (x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0), m)
    quad('ceiling', (X0, Y1, H), (X1, Y1, H), (X1, Y0, H), (X0, Y0, H), black)
    quad('wn', (X0, Y0, 0), (X0, Y0, H), (X1, Y0, H), (X1, Y0, 0), wall); quad('ws', (X1, Y1, 0), (X1, Y1, H), (X0, Y1, H), (X0, Y1, 0), wall)
    quad('we', (X1, Y0, 0), (X1, Y0, H), (X1, Y1, H), (X1, Y1, 0), wall); quad('ww', (X0, Y1, 0), (X0, Y1, H), (X0, Y0, H), (X0, Y0, 0), wall)
    for y0 in (-2.5, R2 + 1.2):                           # the way in and the way out
        quad('door', (X0 + .01, y0, 0), (X0 + .01, y0 + 1.4, 0), (X0 + .01, y0 + 1.4, 2.2), (X0 + .01, y0, 2.2), 'em_far')
        for a, b in ((y0 - .08, y0), (y0 + 1.4, y0 + 1.48)):
            box('jamb', X0, X0 + .05, a, b, 0, 2.28, black)
        box('jamb', X0, X0 + .05, y0 - .08, y0 + 1.48, 2.2, 2.28, black)
        box('exit', X0, X0 + .03, y0 + .5, y0 + .9, 2.45, 2.62, 'em_exit')


if __name__ == '__main__':
    run(globals(), LOOKS, alts={'saturn': night_saturn})

"""The rooms the works are shown in, built and lit: work/<name>.glb and work/<name>_light.npy.

    blender -b --factory-startup --python-exit-code 1 --python rooms.py -- starry|scream|wave|cena|david [--fast]

What is measured on photographs and what is estimated: spec.md. textures.py draws or prepares the pictures in work/tex.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roomlib import *  # noqa: F403

TEX = os.path.join(WORK, 'tex')
pi = math.pi


def tex(n):
    return os.path.join(TEX, n)


def ph(n, kind='diff'):
    return os.path.join(PH, f'{n}_{kind}_1k.jpg'.replace('_1k', ''))


def shell(w, d, h, wall, floor, ceil, back=None):
    """A plain room: the work's wall at y = 0, open to y = -d."""
    quad('wall_front', (-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h), wall)
    quad('wall_back', (w / 2, -d, 0), (-w / 2, -d, 0), (-w / 2, -d, h), (w / 2, -d, h), back or wall)
    quad('wall_l', (-w / 2, -d, 0), (-w / 2, 0, 0), (-w / 2, 0, h), (-w / 2, -d, h), back or wall)
    quad('wall_r', (w / 2, 0, 0), (w / 2, -d, 0), (w / 2, -d, h), (w / 2, 0, h), back or wall)
    quad('floor', (-w / 2, -d, 0), (w / 2, -d, 0), (w / 2, 0, 0), (-w / 2, 0, 0), floor)
    quad('ceiling', (-w / 2, 0, h), (w / 2, 0, h), (w / 2, -d, h), (-w / 2, -d, h), ceil)


def picture(name, cx, cz, w, h, y, image):
    """The work itself, for the light it throws back into the room and its shadow; the app draws the real one."""
    mat(f'oc_{name}', image=image, rough=.6)
    o = quad(f'oc_{name}', (cx - w / 2, y, cz - h / 2), (cx + w / 2, y, cz - h / 2), (cx + w / 2, y, cz + h / 2), (cx - w / 2, y, cz + h / 2), f'oc_{name}', PIC)
    return o


def label(name, x, z, w, h, image):
    mat(f'bk_{name}', image=image, rough=.7)
    quad(name, (x - w / 2, -.006, z - h / 2), (x + w / 2, -.006, z - h / 2), (x + w / 2, -.006, z + h / 2), (x - w / 2, -.006, z + h / 2), f'bk_{name}', PIC)


def track(x0, x1, y, z, heads):
    """A lighting track under the ceiling, its lamp heads turned to what they light."""
    from mathutils import Vector
    mat('pr_track', '#d8d6d0', rough=.5)
    mat('em_lamp', '#fff3df', emit=3)
    box('track', x0, x1, y - .018, y + .018, z - .04, z, 'pr_track')
    for k, (x, look) in enumerate(heads):
        p = Vector((x, y, z - .16)); d = (Vector(look) - p).normalized()
        q = d.to_track_quat('Z', 'Y')
        n = 20
        ring = lambda r, t: [tuple(p + q @ Vector((r * math.cos(2 * pi * i / n), r * math.sin(2 * pi * i / n), t))) for i in range(n)]
        vs = ring(.02, -.1) + ring(.05, -.09) + ring(.05, .08) + ring(.044, .08) + ring(.044, .03)
        fs = [[r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i] for r in range(4) for i in range(n)]
        mesh(f'head{k}', vs, fs, 'pr_track', True)
        mesh(f'lens{k}', ring(.044, .03), [list(range(n))], 'em_lamp')
        box(f'stem{k}', x - .006, x + .006, y - .006, y + .006, z - .16, z - .03, 'pr_track')


def turned(o, wall, at):
    """Moves an object built against the work's wall (y = 0) onto a side wall: 'l' at x = at[0], its middle at y = at[1]
    (or 'r', or 'b' the wall behind you at y = at[1])."""
    for v in o.data.vertices:
        x, y, z = v.co
        v.co = {'l': (at[0] - y, at[1] + x, z), 'r': (at[0] + y, at[1] - x, z), 'b': (at[0] - x, at[1] - y, z)}[wall]
    o.data.update()
    return o


GILT = [(-.004, .004, None), (0, .012, 'bk_gilt_lo'), (.014, .016, 'bk_gilt'), (.018, .012, 'bk_gilt_lo'), (.03, .026, 'bk_gilt'), (.05, .03, 'bk_gilt'),
        (.06, .02, 'bk_gilt_lo'), (.075, .026, 'bk_gilt'), (.10, .046, 'bk_gilt'), (.108, .046, 'bk_gilt'), (.112, .034, 'bk_gilt'), (.112, 0, 'bk_gilt_lo')]


def hung(name, image, w, h, cx, cz, wall=None, prof=GILT, width=1.0):
    """Another picture of the room, w x h, in a frame, its light baked with the room's."""
    mat(f'bk_p_{name}', image=image, rough=.6)
    p = quad(name, (cx - w / 2, -.03, cz - h / 2), (cx + w / 2, -.03, cz - h / 2), (cx + w / 2, -.03, cz + h / 2), (cx - w / 2, -.03, cz + h / 2), f'bk_p_{name}', PIC)
    f = frame(f'{name}_frame', cx, cz, w, h, -.02, [(o * width, t, m) for o, t, m in prof], 'bk_gilt')
    if wall:
        for o in (p, f):
            turned(o, wall[0], wall[1:])


def rbox(name, x0, x1, y0, y1, z0, z1, material, r=.04):
    o = box(name, x0, x1, y0, y1, z0, z1, material)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges], offset=r, segments=3, profile=.5, affect='EDGES')
    bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def gilts():
    mat('bk_gilt', image=tex('gilt.jpg')); mat('bk_gilt_lo', '#5e3f1a')


def starry():
    """MoMA, floor 5: the painting on a white wall with a black slot along its foot, pale oak, a wire on thin posts, a
    Cezanne on the wall to the right (photographs of 2019, 2020 and 2026). The room's depth and height are estimated."""
    wall = mat('bk_wall', image=tex('wall_moma.jpg'), scale=2)
    floor = mat('bk_floor', image=tex('floor_moma.jpg'), normal=ph('laminate_floor_02', 'nor_gl'), scale=1.9, rough=.45)
    ceil = mat('bk_ceiling', '#e9e7e2')
    slot = mat('bk_slot', '#1b1a19')
    X0, X1, D, H = -3.4, 3.6, 9.5, 4.2
    quad('floor', (X0 - 6, -D, 0), (X1, -D, 0), (X1, 0, 0), (X0 - 6, 0, 0), floor)
    quad('ceiling', (X0 - 6, 0, H), (X1, 0, H), (X1, -D, H), (X0 - 6, -D, H), ceil)
    g = .022                                             # the slot's height
    quad('wall_front', (X0, 0, g), (X1, 0, g), (X1, 0, H), (X0, 0, H), wall)
    quad('wall_r', (X1, 0, g), (X1, -D, g), (X1, -D, H), (X1, 0, H), wall)
    # On the left the wall stops 4 m out, and the next room shows past its end; behind you a doorway.
    LW, T = 4.2, .35
    quad('wall_l', (X0, -LW, g), (X0, 0, g), (X0, 0, H), (X0, -LW, H), wall)
    quad('wall_le', (X0 - T, -LW, g), (X0, -LW, g), (X0, -LW, H), (X0 - T, -LW, H), wall)
    quad('wall_lb', (X0 - T, 0, g), (X0 - T, -LW, g), (X0 - T, -LW, H), (X0 - T, 0, H), wall)
    quad('next_f', (X0 - 6, 0, g), (X0 - T, 0, g), (X0 - T, 0, H), (X0 - 6, 0, H), wall)
    quad('next_l', (X0 - 6, -D, g), (X0 - 6, 0, g), (X0 - 6, 0, H), (X0 - 6, -D, H), wall)
    dx0, dx1, dh = -1.4, 1.0, 3.2
    quad('wall_b1', (X1, -D, g), (dx1, -D, g), (dx1, -D, H), (X1, -D, H), wall)
    quad('wall_b2', (dx0, -D, g), (X0 - 6, -D, g), (X0 - 6, -D, H), (dx0, -D, H), wall)
    quad('wall_b3', (dx1, -D, dh), (dx0, -D, dh), (dx0, -D, H), (dx1, -D, H), wall)
    quad('beyond_floor', (dx0 - 2, -D - 4, 0), (dx1 + 2, -D - 4, 0), (dx1 + 2, -D, 0), (dx0 - 2, -D, 0), floor)
    quad('beyond', (dx1 + 2, -D - 4, 0), (dx0 - 2, -D - 4, 0), (dx0 - 2, -D - 4, H), (dx1 + 2, -D - 4, H), wall)
    quad('beyond_c', (dx0 - 2, -D, H), (dx1 + 2, -D, H), (dx1 + 2, -D - 4, H), (dx0 - 2, -D - 4, H), ceil)
    for x, s in ((dx0, 1), (dx1, -1)):
        quad('jamb', *([(x, -D - T, 0), (x, -D, 0), (x, -D, dh), (x, -D - T, dh)][::s]), wall)
    for q in (((X0, .004, 0), (X1, .004, 0), (X1, .004, g), (X0, .004, g)), ((X1 + .004, 0, 0), (X1 + .004, -D, 0), (X1 + .004, -D, g), (X1 + .004, 0, g)),
              ((X0 - .004, -LW, 0), (X0 - .004, 0, 0), (X0 - .004, 0, g), (X0 - .004, -LW, g)), ((X1, -D - .004, 0), (dx1, -D - .004, 0), (dx1, -D - .004, g), (X1, -D - .004, g)),
              ((X0 - T, -LW + .004, 0), (X0, -LW + .004, 0), (X0, -LW + .004, g), (X0 - T, -LW + .004, g)),
              ((dx0, -D - .004, 0), (X0 - 6, -D - .004, 0), (X0 - 6, -D - .004, g), (dx0, -D - .004, g))):
        quad('slot', *q, slot)
    cz, w, h, y = 1.52, .905, .721, -.035
    picture('face', 0, cz, .921, .737, y, os.path.join(WORK, 'starry', 'preview.png'))
    mat('pr_black', image=tex('frame_black.jpg'), rough=.42)
    mat('pr_liner', '#c59a52', rough=.38, metal=.9)
    mat('pr_ridge', '#4a4c52', rough=.4)
    mat('pr_dark', '#141210', rough=.9)
    prof = [(-.004, .002, None), (-.004, .012, 'pr_liner'), (.004, .017, 'pr_liner'), (.011, .013, 'pr_liner'), (.013, .016, 'pr_dark'),
            (.013, .030, 'pr_black'), (.017, .034, 'pr_ridge'), (.021, .031, 'pr_ridge'), (.026, .034, 'pr_ridge'), (.031, .030, 'pr_black'),
            (.036, .024, 'pr_black'), (.062, .020, 'pr_black'), (.066, .026, 'pr_black'), (.071, .030, 'pr_black'), (.079, .044, 'pr_black'),
            (.084, .047, 'pr_black'), (.094, .047, 'pr_black'), (.098, .042, 'pr_black'), (.098, -.033, 'pr_black'), (.05, -.033, 'pr_dark')]
    frame('frame', 0, cz, w, h, y, prof, 'pr_black')
    label('label', -.86, 1.28, .16, .12, tex('label_starry.jpg'))
    gilts()
    plain = [(-.004, .004, None), (0, .012, 'bk_gilt'), (.02, .016, 'bk_gilt'), (.024, .010, 'bk_gilt_lo'), (.10, .022, 'bk_gilt'), (.106, .034, 'bk_gilt'), (.12, .036, 'bk_gilt'), (.12, 0, 'bk_gilt_lo')]
    hung('pines', tex('nb_pines.jpg'), .654, .813, 0, 1.52, ('r', X1, -1.75), plain)
    lb = quad('label_p', (.55, -.006, 1.2), (.69, -.006, 1.2), (.69, -.006, 1.31), (.55, -.006, 1.31), mat('bk_lab2', '#f1efea'), PIC)
    turned(lb, 'r', (X1, -1.75))
    # the wire that keeps you off: thin posts 0.75 m out
    mat('pr_post', '#8f9092', rough=.35, metal=.9)
    for x in (-1.35, 0, 1.35):
        lathe('post', x, -.75, [(.006, .0), (.006, .44), (.0005, .441)], 'pr_post', seg=10, smooth=True)
        lathe('foot', x, -.75, [(.06, 0), (.06, .006), (.006, .010)], 'pr_post', seg=24)
    box('wire', -1.35, 1.35, -.7515, -.7485, .425, .428, 'pr_post')
    track(-3.0, 3.2, -2.3, H, [(-1.0, (-.25, 0, cz)), (1.0, (.25, 0, cz)), (-2.6, (-3.4, -1.4, 1.5)), (2.4, (X1, -1.75, 1.5)), (0.1, (0, 0, 2.2))])
    for x, tx in ((-1.0, -.2), (1.0, .2)):
        spot(x, -2.3, H - .2, (tx, 0, cz), 150, 40, .8, .04, '#fff6ec')
    spot(2.4, -2.3, H - .2, (X1, -1.75, 1.5), 60, 50, .8, .04, '#fff6ec')
    for x, yy in ((-2.0, -3.2), (1.8, -3.2), (-1.8, -6.6), (1.6, -6.6), (-6.4, -2.5), (-6.4, -6.5)):
        area(x, yy, H - .06, (x, yy, 0), 1.2, .2, 60, '#fff7ee')
    for x in (-2.4, 2.4):
        area(x, -1.6, H - .06, (x * .9, 0, 1.6), 1.4, .15, 22, '#fff7ee')
    area(-.2, -D - 2, H - .05, (-.2, -D - 2, 0), 3, 3, 120, '#fff7ee')


def scream():
    """The National Museum's Munch room (2022), off the museum's own photograph of it: navy walls, 13.4 m of it and
    4.9 m high, the pictures in their order and places, the gridded ceiling, pale oak, two long felt benches. Its depth
    (15 m) is estimated. The Scream hangs at x = 0."""
    wall = mat('bk_wall', image=tex('wall_munch.jpg'), scale=2)
    floor = mat('bk_floor', image=tex('floor_munch.jpg'), normal=ph('oak_wood_planks', 'nor_gl'), scale=2.6, rough=.5)
    ceil = mat('bk_ceiling', '#d9d4cd')
    panel = mat('bk_panel', '#cfc9c2')
    black = mat('bk_black', '#121214')
    X0, X1, D, H = -9.4, 4.0, 15.0, 4.95
    quad('floor', (X0, -D, 0), (X1, -D, 0), (X1, 0, 0), (X0, 0, 0), floor)
    g = .03
    quad('wall_front', (X0, 0, g), (X1, 0, g), (X1, 0, H), (X0, 0, H), wall)
    quad('wall_r', (X1, 0, g), (X1, -D, g), (X1, -D, H), (X1, 0, H), wall)
    quad('wall_l', (X0, -D, g), (X0, 0, g), (X0, 0, H), (X0, -D, H), wall)
    dx0, dx1, dh = -4.2, -1.2, 3.4
    quad('wall_b1', (X1, -D, g), (dx1, -D, g), (dx1, -D, H), (X1, -D, H), wall)
    quad('wall_b2', (dx0, -D, g), (X0, -D, g), (X0, -D, H), (dx0, -D, H), wall)
    quad('wall_b3', (dx1, -D, dh), (dx0, -D, dh), (dx0, -D, H), (dx1, -D, H), wall)
    quad('beyond_floor', (dx0 - 1, -D - 4, 0), (dx1 + 1, -D - 4, 0), (dx1 + 1, -D, 0), (dx0 - 1, -D, 0), floor)
    pale = mat('bk_pale', '#8f9299')
    quad('beyond', (dx1 + 1, -D - 4, 0), (dx0 - 1, -D - 4, 0), (dx0 - 1, -D - 4, H), (dx1 + 1, -D - 4, H), pale)
    for x, s in ((dx0, 1), (dx1, -1)):
        quad('jamb', *([(x, -D - .4, 0), (x, -D, 0), (x, -D, dh), (x, -D - .4, dh)][::s]), wall)
    for q in (((X0, .004, 0), (X1, .004, 0), (X1, .004, g), (X0, .004, g)), ((X1 + .004, 0, 0), (X1 + .004, -D, 0), (X1 + .004, -D, g), (X1 + .004, 0, g)),
              ((X0 - .004, -D, 0), (X0 - .004, 0, 0), (X0 - .004, 0, g), (X0 - .004, -D, g))):
        quad('slot', *q, black)
    # the ceiling: a plain border, then panels 1.4 x 1.6 m between black channels, set a little higher
    cx0, cx1, cy0, cy1, up = X0 + 1.8, X1 - 1.8, -D + 1.8, -2.0, .12
    for q in ((X0, X1, cy1, 0), (X0, X1, -D, cy0), (X0, cx0, cy0, cy1), (cx1, X1, cy0, cy1)):
        quad('ceiling', (q[0], q[3], H), (q[1], q[3], H), (q[1], q[2], H), (q[0], q[2], H), ceil)
    quad('panels', (cx0, cy1, H + up), (cx1, cy1, H + up), (cx1, cy0, H + up), (cx0, cy0, H + up), panel)
    for q in (((cx0, cy1), (cx1, cy1)), ((cx1, cy1), (cx1, cy0)), ((cx1, cy0), (cx0, cy0)), ((cx0, cy0), (cx0, cy1))):
        (ax, ay_), (bx_, by) = q
        quad('lip', (ax, ay_, H), (bx_, by, H), (bx_, by, H + up), (ax, ay_, H + up), ceil)
    nx, ny = 7, 7
    for i in range(nx + 1):
        x = cx0 + (cx1 - cx0) * i / nx
        box('line', x - .035, x + .035, cy0, cy1, H + up - .05, H + up, black, 'Z')
    for j in range(ny + 1):
        yy = cy0 + (cy1 - cy0) * j / ny
        box('line', cx0, cx1, yy - .03, yy + .03, H + up - .045, H + up, black, 'Z')
    cz, w, h, y = 1.55, .727, .902, -.03
    picture('face', 0, cz, .735, .910, y, os.path.join(WORK, 'scream', 'preview.png'))
    scream_frame(cz, w, h, y)
    # --- the pictures round it, in the photograph's places: (from the Scream, width, height)
    gilts()
    for nm, cx, pw, ph_ in (('ashes', -7.1, 1.41, 1.205), ('madonna', -4.85, .705, .905), ('dance', -2.42, 1.91, 1.25), ('sickroom', 2.25, 1.60, 1.34)):
        hung(nm, tex(f'nb_{nm}.jpg'), pw, ph_, cx, 1.55)
    hung('melancholy', tex('nb_melancholy.jpg'), .96, .64, 0, 1.55, ('r', X1, -2.2))
    hung('girls', tex('nb_girls.jpg'), 1.255, 1.36, 0, 1.55, ('r', X1, -5.1))
    hung('moonlight', tex('nb_moonlight.jpg'), 1.10, .93, 0, 1.55, ('l', X0, -2.6))
    lab = mat('bk_navylabel', image=tex('label_munch.jpg'))
    for x in (-6.0, -4.2, -1.1, .66, 3.3):
        quad('lab', (x - .07, -.005, 1.02), (x + .07, -.005, 1.02), (x + .07, -.005, 1.28), (x - .07, -.005, 1.28), lab, PIC)
    # --- two long benches of dark felt, bent-ash arms across them
    felt = mat('bk_felt', image=tex('felt.jpg'), scale=.6)
    ash = mat('bk_ash', image=ph('oak_veneer_01'), scale=1)
    for x0, x1, y0, y1 in ((-5.5, -4.3, -10.6, -5.6), (-.47, .73, -11.2, -6.4)):
        n = 3
        for k in range(n):
            a, b = y0 + (y1 - y0) * k / n, y0 + (y1 - y0) * (k + 1) / n
            rbox('bench', x0, x1, a + .006, b - .006, .03, .5, felt, .07)
        for k in (1, 2):
            yy = y0 + (y1 - y0) * k / n
            for xx in (x0 - .012, x1 - .002):
                box('arm', xx, xx + .014, yy - .03, yy + .03, .1, .72, ash)
            box('arm', x0 - .012, x1 + .012, yy - .03, yy + .03, .706, .72, ash)
    # --- light
    for x, w_, tx in ((-7.1, 1000, -7.1), (-4.85, 750, -4.85), (-2.42, 1150, -2.42), (0, 700, 0), (2.25, 1050, 2.25)):
        spot(x, -2.9, H - .2, (tx, 0, 1.6), w_, 34, .9, .04, '#fff1e0')
    for yy, w_ in ((-2.2, 750), (-5.1, 1050)):
        spot(X1 - 2.9, yy, H - .2, (X1, yy, 1.6), w_, 40, .9, .04, '#fff1e0')
    for yy in (-2.6, -5.1):
        spot(X0 + 2.9, yy, H - .2, (X0, yy, 1.6), 800, 36, .9, .04, '#fff1e0')
    for tx0, tx1, yy, hs in ((-8.8, 3.4, -2.6, [(-7.1, (-7.1, 0, 1.6)), (-4.85, (-4.85, 0, 1.6)), (-2.42, (-2.42, 0, 1.6)), (-.5, (0, 0, 1.6)), (.5, (0, 0, 1.6)), (2.25, (2.25, 0, 1.6))]),):
        track(tx0, tx1, yy + .5, H, hs)
    for x, yy in ((-6, -4.5), (0, -4.5), (-6, -10.5), (0, -10.5)):
        area(x, yy, 3.4, (x, yy, 9), 4, 4, 55, '#ffeee2')
        area(x, yy, H - .1, (x, yy, 0), 3, 3, 62, '#ffeede')
    area(-2.7, -D - 2, 4.5, (-2.7, -D - 2, 0), 2, 2, 60, '#fff1e6')


def scream_frame(cz, w, h, y):
    """Its gilt frame: lobed and beaded, off a photograph of 2007; the one it hangs in now is the same."""
    mat('pr_gilt', image=tex('gilt.jpg'), rough=.36, metal=.85)
    mat('pr_gilt_hi', '#e3b866', rough=.3, metal=.9)
    mat('pr_gilt_lo', '#8a5a24', rough=.5, metal=.7)
    prof = [(-.004, .002, None), (0, .010, 'pr_gilt_lo'), (.012, .014, 'pr_gilt'), (.015, .011, 'pr_gilt_lo'), (.018, .012, 'pr_gilt_lo'),
            (.024, .022, 'pr_gilt'), (.034, .029, 'pr_gilt'), (.046, .026, 'pr_gilt'), (.054, .018, 'pr_gilt'), (.057, .014, 'pr_gilt_lo'),
            (.061, .020, 'pr_gilt'), (.070, .024, 'pr_gilt'), (.082, .034, 'pr_gilt'), (.085, .031, 'pr_gilt_lo'), (.088, .034, 'pr_gilt'),
            (.093, .038, 'pr_gilt'), (.099, .036, 'pr_gilt'), (.104, .028, 'pr_gilt'), (.104, -.028, 'pr_gilt_lo'), (.05, -.028, 'pr_gilt_lo')]
    frame('frame', 0, cz, w, h, y, prof, 'pr_gilt')
    # The gadroons: slanted lobes round the frame, 54 mm apart, leaning away from each side's middle; and the outer
    # edge's beads, two between each pair of long reels.
    vs, fs = [], []

    def blob(c, ax, r1, r2, r3, nu=10, nv=7):
        """Half an ellipsoid lying on the frame: long axis ax in the frame's plane, r3 tall."""
        k0 = len(vs)
        px, pz = ax; qx, qz = -pz, px
        for i in range(nu):
            for j in range(nv):
                a, b = 2 * pi * i / nu, (pi / 2) * j / (nv - 1)
                u, v, t = r1 * math.cos(a) * math.cos(b), r2 * math.sin(a) * math.cos(b), r3 * math.sin(b)
                vs.append((c[0] + u * px + v * qx, c[1] - t, c[2] + u * pz + v * qz))
        for i in range(nu):
            for j in range(nv - 1):
                a, b = k0 + i * nv + j, k0 + ((i + 1) % nu) * nv + j
                fs.append([a, b, b + 1, a + 1][::-1])
    for horizontal, length, sign in ((True, w, 1), (True, w, -1), (False, h, 1), (False, h, -1)):
        off = (h if horizontal else w) / 2
        n = round((length + .06) / .054)
        for i in range(n):
            t = (i - (n - 1) / 2) * (length + .06) / n
            lean = math.copysign(1, t) if abs(t) > 1e-6 else 1
            r = sign * (off + .036)
            ax = (math.cos(.75), lean * sign * math.sin(.75)) if horizontal else (sign * lean * math.sin(.75), math.cos(.75))
            c = (t, y - .022, cz + r) if horizontal else (r, y - .022, cz + t)
            blob(c, ax, .026, .0105, .013)
        m = round(length / .036)
        for i in range(m):
            t = (i - (m - 1) / 2) * (length + .17) / m
            r = sign * (off + .096)
            long = i % 3 == 0
            ax = (1, 0) if horizontal else (0, 1)
            c = (t, y - .033, cz + r) if horizontal else (r, y - .033, cz + t)
            blob(c, ax, .019 if long else .008, .006 if long else .008, .009, 8, 5)
    mesh('frame_lobes', vs, fs, 'pr_gilt_hi', True)
    mat('pr_plate', image=tex('plate_scream.jpg'), rough=.35, metal=.5)
    quad('frame_plate', (-.062, y - .0335, cz - h / 2 - .062), (.062, y - .0335, cz - h / 2 - .062), (.062, y - .0335, cz - h / 2 - .012), (-.062, y - .0335, cz - h / 2 - .012), 'pr_plate', PIC)
    box('frame_plate_edge', -.062, .062, y - .033, y - .02, cz - h / 2 - .062, cz - h / 2 - .012, 'pr_gilt_lo')


def wave():
    """As the Met shows its prints in the Japanese galleries: dim, the sheet matted and framed on a grey wall between two
    others of the set; along the left wall a glazed case like those galleries', Korin's screens in it (photographs of
    other screens in the cases). Which wall, and the room's size, are made up."""
    wall = mat('bk_wall', image=tex('wall_met.jpg'), scale=2)
    floor = mat('bk_floor', image=tex('floor_met.jpg'), scale=1.6, rough=.5)
    ceil = mat('bk_ceiling', '#3a3835')
    X0, X1, D, H = -3.6, 4.0, 8.5, 3.5
    quad('floor', (X0 - 1.5, -D, 0), (X1, -D, 0), (X1, 0, 0), (X0 - 1.5, 0, 0), floor)
    quad('ceiling', (X0 - 1.5, 0, H), (X1, 0, H), (X1, -D, H), (X0 - 1.5, -D, H), ceil)
    base = mat('bk_base', '#2b2723')
    quad('wall_front', (X0 - 1.5, 0, 0), (X1, 0, 0), (X1, 0, H), (X0 - 1.5, 0, H), wall)
    quad('wall_r', (X1, 0, 0), (X1, -D, 0), (X1, -D, H), (X1, 0, H), wall)
    quad('wall_b', (X1, -D, 0), (X0 - 1.5, -D, 0), (X0 - 1.5, -D, H), (X1, -D, H), wall)
    box('skirt', X0, X1, -.015, 0, 0, .1, base, 'z'); box('skirt', X1 - .015, X1, -D, 0, 0, .1, base, 'z'); box('skirt', X0, X1, -D, -D + .015, 0, .1, base, 'z')
    # --- the case, the length of the left wall: base, white deck, olive back, dark head, glass in four panes
    olive = mat('bk_olive', '#a39c86'); deck = mat('bk_deck', '#e2ddd0'); dark = mat('bk_casedark', '#3d3a33')
    y0, y1, xb, zd, zt = -8.1, -.35, X0 - 1.2, .55, 2.75
    quad('case_front', (X0, y0 - .4, .08), (X0, y1 + .35, .08), (X0, y1 + .35, zd), (X0, y0 - .4, zd), dark)
    quad('case_kick', (X0 - .05, y0 - .4, 0), (X0 - .05, y1 + .35, 0), (X0 - .05, y1 + .35, .08), (X0 - .05, y0 - .4, .08), base)
    quad('case_deck', (xb, y0, zd), (X0, y0, zd), (X0, y1, zd), (xb, y1, zd), deck)
    quad('case_back', (xb, y0, zd), (xb, y1, zd), (xb, y1, zt), (xb, y0, zt), olive)
    quad('case_s0', (X0, y0, zd), (xb, y0, zd), (xb, y0, zt), (X0, y0, zt), olive)
    quad('case_s1', (xb, y1, zd), (X0, y1, zd), (X0, y1, zt), (xb, y1, zt), olive)
    quad('case_top', (xb, y1, zt), (X0, y1, zt), (X0, y0, zt), (xb, y0, zt), deck)
    quad('case_head', (X0, y0 - .4, zt), (X0, y1 + .35, zt), (X0, y1 + .35, H), (X0, y0 - .4, H), dark)
    for a, b in ((y0 - .4, y0), (y1, y1 + .35)):
        quad('case_cheek', (X0, a, zd), (X0, b, zd), (X0, b, zt), (X0, a, zt), dark)
    mat('pr_case', '#26241f', rough=.5)
    for k in range(5):
        yy = y0 + (y1 - y0) * k / 4
        box('joint', X0 - .004, X0 + .002, yy - .003, yy + .003, zd, zt, 'pr_case')
    # --- the screens: six panels each, 1.637 x 3.524 m, standing folded (the right-hand one nearer the print wall)
    sc = mat('bk_screenedge', '#1d1510')
    for nm, yc in (('irises_r', -2.35), ('irises_l', -6.1)):
        m = mat(f'bk_{nm}', image=tex(f'{nm}.jpg'))
        pw, sh, ang = 3.524 / 6, 1.637, math.radians(19)
        yy, xx = yc - 3 * pw * math.cos(ang), X0 - .78
        for k in range(6):
            s = 1 if k % 2 == 0 else -1
            p = (xx, yy); q = (xx + s * pw * math.sin(ang), yy + pw * math.cos(ang))
            quad('panel', (p[0], p[1], zd + .01), (q[0], q[1], zd + .01), (q[0], q[1], zd + .01 + sh), (p[0], p[1], zd + .01 + sh), m, [(k / 6, 0), ((k + 1) / 6, 0), ((k + 1) / 6, 1), (k / 6, 1)])
            quad('panelback', (q[0] - .015, q[1], zd), (p[0] - .015, p[1], zd), (p[0] - .015, p[1], zd + .01 + sh), (q[0] - .015, q[1], zd + .01 + sh), sc)
            quad('paneltop', (p[0], p[1], zd + .01 + sh), (q[0], q[1], zd + .01 + sh), (q[0] - .015, q[1], zd + .01 + sh), (p[0] - .015, p[1], zd + .01 + sh), sc)
            xx, yy = q
    # --- the prints: mat 56 x 41 cm, a thin frame of pale wood; the Great Wave's own sheet is the app's
    wood = mat('bk_wood', image=ph('oak_veneer_01'), scale=.5)
    cream = mat('bk_mat', '#ece5d5'); bevel = mat('bk_bevel', '#f7f3ea'); back = mat('bk_backing', '#d8cfbb')
    cz, mw, mh = 1.5, .56, .41
    for cx, sw, sh, pic in ((-1.15, .378, .257, 'nb_storm.jpg'), (0, .379, .257, None), (1.15, .378, .257, 'nb_redfuji.jpg')):
        f = -.016                                        # the mat's face
        a, b = sw / 2 + .004, sh / 2 + .004
        for x0, x1, z0, z1 in ((-mw / 2, mw / 2, b, mh / 2), (-mw / 2, mw / 2, -mh / 2, -b), (-mw / 2, -a, -b, b), (a, mw / 2, -b, b)):
            quad('mat', (cx + x0, f, cz + z0), (cx + x1, f, cz + z0), (cx + x1, f, cz + z1), (cx + x0, f, cz + z1), cream)
        for x0, z0, x1, z1 in ((-a, -b, a, -b), (a, -b, a, b), (a, b, -a, b), (-a, b, -a, -b)):
            quad('bevel', (cx + x0, f, cz + z0), (cx + x1, f, cz + z1), (cx + x1 * .993, f + .002, cz + z1 * .99), (cx + x0 * .993, f + .002, cz + z0 * .99), bevel)
        m = back
        if pic:
            m = mat(f'bk_{pic[:-4]}', image=tex(pic))
        quad('sheet', (cx - a, f + .0025, cz - b), (cx + a, f + .0025, cz - b), (cx + a, f + .0025, cz + b), (cx - a, f + .0025, cz + b), m, PIC)
        frame('printframe', cx, cz, mw - .006, mh - .006, 0, [(0, .016, None), (0, .027, wood), (.014, .027, wood), (.016, .025, wood), (.016, 0, wood)], wood)
        label_ = mat(f'bk_l{pic}', image=tex('label_wave.jpg') if not pic else tex('label_small.jpg'))
        quad('label', (cx + .34, -.006, 1.24), (cx + .48, -.006, 1.24), (cx + .48, -.006, 1.40), (cx + .34, -.006, 1.40), label_, PIC)
    mat('oc_print', image=os.path.join(WORK, 'wave', 'preview.png'))
    quad('oc_print', (-.1895, -.0145, cz - .1285), (.1895, -.0145, cz - .1285), (.1895, -.0145, cz + .1285), (-.1895, -.0145, cz + .1285), 'oc_print', PIC)
    rbox('bench', -.8, .8, -4.6, -4.05, .06, .45, mat('bk_seat', '#23211f'), .03)
    # --- light, low: the prints', the case's own along its head, very little else
    for cx in (-1.15, 0, 1.15):
        spot(cx, -1.9, H - .1, (cx, 0, 1.5), 170, 36, .9, .05, '#ffefdc')
    area(X0 - .25, (y0 + y1) / 2, zt - .02, (xb + .25, (y0 + y1) / 2, zd + .6), 7.4, .12, 42, '#ffecd2').rotation_euler.z += 0
    for yy in (-2.2, -4.2, -6.4):
        area(X0 - .35, yy, zt - .03, (X0 - .8, yy, zd), .3, 1.6, 17, '#ffecd2')
        spot(1.2, yy, H - .1, (1.6, yy, 0), 120, 90, .9, .08, '#ffeedd')
    track(-1.8, 1.8, -1.9, H, [(-1.15, (-1.15, 0, 1.5)), (0, (0, 0, 1.5)), (1.15, (1.15, 0, 1.5))])


def cena():
    """The refectory of Santa Maria delle Grazie: 8.85 x 35.5 m. The wall's bottom, the windows' bays and the painted
    frieze from photographs; the vault's heights estimated from them."""
    W, D, PB, PH_, PW = 8.85, 35.5, 2.44, 4.887, 8.8       # the painting's bottom, height and width
    ZS = PB + PH_                                          # the vault springs level with the painting's top
    hw = W / 2
    BAYS = 12
    bay = D / BAYS
    plaster = mat('bk_plaster', image=tex('plaster_cena.jpg'), scale=3)
    white = mat('bk_vault', '#e9e5dc')
    floor = mat('bk_floor', image=tex('floor_cena.jpg'), normal=ph('terracotta_floor_tiles', 'nor_gl'), scale=2.4)
    # --- the vault: a barrel along the hall, drawn down at both ends, cut by a lunette over each bay and three at each end
    ends = [(-hw + 1.13, 1.17, 1.42), (0.0, 1.78, 1.88), (hw - 1.22, 1.22, 1.38)]   # (centre, half width, height), off the lunettes' photograph

    def vault(x, y):
        dx = min(1, abs(x) / hw)
        barrel = ZS + 2.75 * math.sqrt(max(0, 1 - dx * dx))
        e = min(-y, D + y)                                  # from the nearer end
        cove = ZS + 2.75 * math.sqrt(max(0, 1 - max(0, 1 - e / 3.4) ** 2))
        z = min(barrel, cove)
        b = (-y / bay) % 1 - .5
        # each bay's cell: an arch on the wall, narrowing and rising to a point as it runs in under the barrel
        t = min(1, (hw - abs(x)) / 3.0)
        q = b / (.47 * (1 - .8 * t))
        if abs(q) < 1:
            z = max(z, ZS + (1.75 + .75 * t) * math.sqrt(1 - q * q))
        for c, half, hgt in ends:
            xx = x if y > -D / 2 else -x
            t = min(1, e / 3.0)
            q = (xx - c) / (half * (1 - .8 * t))
            if abs(q) < 1 and t < 1:
                z = max(z, ZS + (hgt + (.4 * t if c == 0 else 0)) * math.sqrt(1 - q * q))
        return z
    # The grid follows the arches: its lines crowd where they meet the walls upright.
    arc = lambda n: [math.sin(pi * (i / n - .5)) for i in range(n + 1)]
    xs = sorted({round(v, 4) for v in [hw * u for u in arc(56)] + [m * (c + half * u) for m in (-1, 1) for c, half, _ in ends for u in arc(14) if abs(c + half * u) < hw]})
    ys = sorted({round(v, 4) for k in range(BAYS) for v in [-(k + .5 + .47 * u) * bay for u in arc(26)] + [-k * bay, -(k + 1) * bay]} | {-round(.06 * i, 4) for i in range(40)} | {round(-D + .06 * i, 4) for i in range(40)}, reverse=True)
    ys = [y for k, y in enumerate(ys) if k == 0 or ys[k - 1] - y > .004]
    grid('vault', lambda x, y: (x, y, vault(x, y)), xs, ys, white, True)
    # --- side walls up to the vault's edge: one face under each bay's arch
    for side in (-1, 1):
        for k in range(BAYS):
            q = [(side * hw, y, vault(side * hw, y)) for y in ys if -(k + 1) * bay - 1e-4 <= y <= -k * bay + 1e-4]
            q = [p for p in q if p[2] > ZS + .001]
            q = [(side * hw, q[0][1] + .001, ZS)] + q + [(side * hw, q[-1][1] - .001, ZS)]
            mesh('lunette', q, [list(range(len(q)))[::-side]], white)
    quad('wall_r', (hw, 0, 0), (hw, -D, 0), (hw, -D, ZS), (hw, 0, ZS), plaster)
    quad('wall_l_low', (-hw, -D, 0), (-hw, 0, 0), (-hw, 0, 4.1), (-hw, -D, 4.1), plaster)
    # The left wall's painted band: the surviving stretches by each end, from a photograph; plain plaster between.
    deco = mat('bk_decor', image=tex('decor_cena.jpg'))
    for k in range(BAYS):
        y1, y0 = -k * bay, -(k + 1) * bay                    # k counts from the Last Supper
        z0, z1 = 4.1, 8.37
        painted = k < 2 or k > 8
        zt = ZS
        u0 = ((BAYS - 1 - k) % 3) / 3
        uv = [(u0, 0), (u0 + 1 / 3, 0), (u0 + 1 / 3, (zt - z0) / (z1 - z0)), (u0, (zt - z0) / (z1 - z0))]
        quad('wall_l', (-hw, y0, z0), (-hw, y1, z0), (-hw, y1, zt), (-hw, y0, zt), deco if painted else plaster, uv if painted else None)
        if painted:
            lun = [(-hw + .004, y0 + .02, zt), (-hw + .004, y1 - .02, zt)]
            n = 16
            arc = [(-hw + .004, (y0 + y1) / 2 + .44 * bay * math.cos(pi * i / n), min(8.36, ZS + 1.70 * math.sin(pi * i / n))) for i in range(n + 1)]
            f = lambda p: (u0 + (p[1] - y0) / (y1 - y0) / 3, (p[2] - z0) / (z1 - z0))
            mesh('lun_l', arc, [list(range(n + 1))], deco, uvs=[[f(p) for p in arc]])
    # The other bays' windows: the photographed one again, its painted stonework round it.
    win = mat('bk_window', image=tex('window_cena.jpg'))
    for k in range(2, 9):
        yc, x = -(k + .5) * bay, -hw + .006
        quad('window', (x, yc - .785, 5.06), (x, yc + .785, 5.06), (x, yc + .785, 8.05), (x, yc - .785, 8.05), win, PIC)
    # --- the Last Supper's wall: below it, beside it, the door, the lunettes
    quad('low', (-hw, 0, 0), (hw, 0, 0), (hw, 0, PB), (-hw, 0, PB), plaster)
    for s in (-1, 1):
        a, b = sorted((s * hw, s * PW / 2))
        quad('edge', (a, 0, PB), (b, 0, PB), (b, 0, ZS), (a, 0, ZS), plaster)
    lun = mat('bk_lunettes', image=tex('lunettes.jpg'))
    LH = 1.9
    quad('lunettes', (-hw, -.001, ZS), (hw, -.001, ZS), (hw, -.001, ZS + LH), (-hw, -.001, ZS + LH), lun, PIC)
    quad('end_top', (-hw, 0, ZS + LH), (hw, 0, ZS + LH), (hw, 0, ZS + 3), (-hw, 0, ZS + 3), white)
    # the door cut through the painting in 1652, walled up: its fill, below the picture (above it, it's in the photograph)
    dx0, dx1 = (0.394 - .5) * PW, (0.612 - .5) * PW          # measured on the photograph
    mat('bk_doorfill', '#7a7365'); mat('bk_doorside', '#b9ad95')
    quad('door', (dx0 + .05, -.002, 0), (dx1 - .05, -.002, 0), (dx1 - .05, -.002, PB), (dx0 + .05, -.002, PB), 'bk_doorfill')
    for a, b in ((dx0 - .2, dx0 + .05), (dx1 - .05, dx1 + .2)):
        quad('doorside', (a, -.003, 0), (b, -.003, 0), (b, -.003, PB), (a, -.003, PB), 'bk_doorside')
    mat('oc_face', image=os.path.join(WORK, 'cena', 'preview.png'), rough=.9)
    quad('oc_face', (-PW / 2, 0, PB), (PW / 2, 0, PB), (PW / 2, 0, ZS), (-PW / 2, 0, ZS), 'oc_face', PIC)
    # --- the far wall: Montorfano's Crucifixion
    mon = mat('bk_montorfano', image=tex('montorfano.jpg'))
    mw, mh, mz = 8.6, 7.31, 1.75
    quad('far', (hw, -D, 0), (-hw, -D, 0), (-hw, -D, ZS + 3), (hw, -D, ZS + 3), plaster)
    quad('montorfano', (mw / 2, -D + .004, mz), (-mw / 2, -D + .004, mz), (-mw / 2, -D + .004, mz + mh), (mw / 2, -D + .004, mz + mh), mon, PIC)
    quad('floor', (-hw, -D, 0), (hw, -D, 0), (hw, 0, 0), (-hw, 0, 0), floor)
    # tie rods across the vault (the dark bars in the photographs), a rail before the wall, a bench
    mat('pr_iron', '#2a2624', rough=.6, metal=.4)
    for k in range(1, 11, 2):
        yy = -(k + 1) * bay
        box('tie', -hw, hw, yy - .02, yy + .02, ZS + .42, ZS + .46, 'pr_iron')
    mat('pr_rail', '#33302c', rough=.45, metal=.6)
    for x in [-3.6 + 1.2 * i for i in range(7)]:
        box('post', x - .012, x + .012, -2.212, -2.188, 0, .9, 'pr_rail')
        box('foot', x - .09, x + .09, -2.26, -2.14, 0, .008, 'pr_rail')
    for z in (.86, .5):
        box('rail', -3.6, 3.6, -2.208, -2.192, z, z + .025, 'pr_rail')
    mat('bk_bench', image=ph('wood_table_001'), scale=1.2)
    box('bench', -1.3, 1.3, -11.2, -10.75, .4, .46, 'bk_bench')
    for x in (-1.2, 1.12):
        box('leg', x, x + .08, -11.18, -10.77, 0, .4, 'bk_bench', 'zZ')
    # Light: the painting washed softly from lamps on the floor and wall either side, the hall dim behind.
    for x in (-3.9, 3.9):
        area(x, -3.4, 3.0, (0, 0, 4.9), .5, 2.4, 150, '#ffe9cc', math.radians(120))
    area(0, -5.2, 8.9, (0, 0, 4.4), 4.5, .5, 200, '#fff0dc', math.radians(110))
    for yy in (-9, -16, -23):
        area(0, yy, 8.2, (0, yy, 11), 2.2, 3, 230, '#fff0dd')
    for x in (-3.8, 3.8):
        area(x, -D + 3.4, 2.8, (0, -D, 5), .4, 2, 160, '#ffe9cc', math.radians(120))


# where a visitor can look from in the Tribune and its halls (the crossing's middle is y = -4.75)
DAVID_EYES = ([(x, -4.75 + y, z) for x in (-3.4, 0, 3.4) for y in (-3.4, 0, 3.4) for z in (.3, 1.7, 4.5, 7.5)]
              + [(x, y, z) for z in (1.7, 4.5) for x, y in ((-2.2, 1.6), (0, 2.6), (2.2, 1.6), (-8.5, -4.75), (8.5, -4.75), (-14, -4.75),
                 (14, -4.75), (0, -13.5), (0, -20), (0, -28), (-2.5, -16), (2.5, -16))])


def david():
    """The Accademia's Tribune (De Fabris, 1873 to 1882), read off a 2022 photograph with the statue's 5.17 m as the
    scale: opening 7.7 m, the arches springing at 7.3 m, the ring under the glass dome at about 12 m."""
    R, ZI, PR = 3.85, 7.3, .9                        # half the opening, the springing, the pier's face
    S = R + PR                                       # half the crossing
    cy = -S                                          # the crossing's centre; the statue stands under the far arch, y = 0
    ZR = ZI + S                                      # the ring
    wall = mat('bk_wall', image=tex('wall_david.jpg'), scale=2.5)
    grey = mat('bk_grey', image=tex('serena.jpg'), scale=1.6)
    floor = mat('bk_floor', image=tex('floor_david.jpg'))
    floor2 = mat('bk_floor2', image=tex('floor_david2.jpg'), scale=4)
    wood = mat('bk_wains', image=ph('wood_table_001'), normal=ph('wood_table_001', 'nor_gl'), scale=1.4)
    marb = mat('bk_marble', image=tex('marble_white.jpg'), scale=1.6)
    porph = mat('bk_porphyry', image=tex('porphyry.jpg'), scale=1)
    A = lambda n, a0=0, a1=pi: list(np.linspace(a0, a1, n + 1))
    # --- the apse: half a cylinder and a quarter sphere, with raised ribs
    ay = 1.1                                         # the apse's centre: behind the arch's thickness
    AR = R + .12
    grid('apse', lambda a, z: (AR * math.cos(a), ay + AR * math.sin(a), z), A(48), [0, ZI], wall)
    grid('semidome', lambda a, e: (AR * math.cos(a) * math.cos(e), ay + AR * math.sin(a) * math.cos(e), ZI + AR * math.sin(e)), A(48), A(20, 0, pi / 2), wall)
    ribs = 8
    for k in range(ribs + 1):
        a = pi * k / ribs
        da = .05
        rr = AR - .035
        grid('rib', lambda t, z: (rr * math.cos(a + t), ay + rr * math.sin(a + t), z), [-da, 0, da], [1.80, ZI - .35], wall, False)
        for sgn in (-1, 1):
            grid('ribside', lambda r, z: (r * math.cos(a + sgn * da), ay + r * math.sin(a + sgn * da), z), [rr, AR], [1.80, ZI - .35], wall, False, sgn < 0)
        grid('drib', lambda t, e: (rr * math.cos(a + t) * math.cos(e), ay + rr * math.sin(a + t) * math.cos(e), ZI + rr * math.sin(e)), [-da, 0, da], A(16, .02, pi / 2 - .28), wall)
    for e0, e1 in ((.40, .46), (.80, .86), (pi / 2 - .30, pi / 2 - .22)):
        rr = AR - .035
        grid('dband', lambda a, e: (rr * math.cos(a) * math.cos(e), ay + rr * math.sin(a) * math.cos(e), ZI + rr * math.sin(e)), A(48), [e0, e1], wall)
    lathe('wains', 0, ay, [(AR - .04, 0), (AR - .04, 1.75), (AR - .07, 1.78), (AR - .07, 1.84), (AR, 1.86)], wood, 0, pi, 96)
    lathe('cornice_apse', 0, ay, [(AR, ZI - .62), (AR - .05, ZI - .60), (AR - .05, ZI - .36), (AR - .12, ZI - .30), (AR - .26, ZI - .12), (AR - .26, ZI - .04), (AR, ZI)], wall, 0, pi, 96)
    cor = [(AR, ZI - .62), (AR - .05, ZI - .60), (AR - .05, ZI - .36), (AR - .12, ZI - .30), (AR - .26, ZI - .12), (AR - .26, ZI - .04), (AR, ZI)]
    for s in (-1, 1):                                  # its ends
        mesh('cornice_end', [(s * r, ay, z) for r, z in cor], [list(range(len(cor)))[::s]], wall)
    for s in (-1, 1):                                  # the arch's jambs down to the floor
        quad('jamb', *(((s * R, 0, 0), (s * R, ay, 0), (s * R, ay, ZI), (s * R, 0, ZI))[::s]), wall)
        quad('jambstep', *(((s * R, ay, 0), (s * AR, ay, 0), (s * AR, ay, ZI), (s * R, ay, ZI))[::s]), wall)

    cream = mat('bk_cream', image=tex('wall_arm.jpg'), scale=2.5)
    vaultm = mat('bk_vault', '#e6e1d3')
    red = mat('bk_floor_red', image=tex('floor_red.jpg'), scale=2, rough=.4)
    gry = mat('bk_floor_grey', image=tex('floor_grey.jpg'), scale=2, rough=.45)
    velvet = mat('bk_velvet', '#4a1518')

    def arm(T, q):
        """What opens off the crossing through arch q: the arch's thickness, a pair of columns carrying a second, lower
        arch, and a hall behind (q 2: the Hall of the Prisoners, longer). Photographs of 2014, 2016 and 2022."""
        LEN = 26 if q == 2 else 13
        W0, W1, HW = 2.0, 2.9, R + .25                  # the arch's back, the columns' back, half the hall
        R2 = R - .8                                     # the second arch
        N = 40
        def qd(nm, pts, m, uv=None):
            quad(nm, *[T(*p) for p in pts], m, uv)
        def bx(nm, u0, u1, w0, w1, z0, z1, m):
            vv = [T(u, w, z) for u in (u0, u1) for w in (w0, w1) for z in (z0, z1)]
            mesh(nm, vv, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], m)
        for s in (-1, 1):
            qd('jamb', [(s * R, 0, 0), (s * R, W1, 0), (s * R, W1, ZI), (s * R, 0, ZI)][::-s], wall)
            # the pilaster behind, the column before it, and the block of entablature they carry
            lo, hi = sorted((s * (R - .16), s * (R + .1)))
            bx('pil', lo, hi, W0 - .05, W1 - .05, 0, ZI - 1.0, grey)
            cu, cw = s * (R - .62), (W0 + W1) / 2 + .1
            cx, cy_, _ = T(cu, cw, 0)
            lathe('column', cx, cy_, [(.40, .22), (.415, .26), (.41, .32), (.37, .36), (.37, .40), (.365, 2.2), (.355, 3.8), (.33, 5.2), (.31, ZI - 1.36), (.335, ZI - 1.33), (.335, ZI - 1.29), (.31, ZI - 1.26), (.31, ZI - 1.14), (.40, ZI - 1.06)], grey, seg=32, smooth=True)
            lo, hi = sorted((s * (R - .62 - .42), s * (R - .62 + .42)))
            bx('plinth', lo, hi, cw - .42, cw + .42, 0, .22, grey)
            bx('abacus', lo, hi, cw - .42, cw + .42, ZI - 1.06, ZI - .95, grey)
            for z0, z1, g in ((ZI - .95, ZI - .72, 0), (ZI - .72, ZI - .42, .03), (ZI - .42, ZI - .2, .09), (ZI - .2, ZI, .18)):
                lo, hi = sorted((s * (R - 1.0 - g), s * (R + .3)))
                bx('entab', lo, hi, W0 - .06 - g, W1 + .06 + g, z0, z1, grey)
        # the second arch: its wall on both faces, a grey archivolt on each, its soffit
        for w, fl in ((W0, False), (W1, True)):
            grid('arch2', lambda a, k: T((R2 + .5, R + .02)[int(k)] * math.cos(a), w, ZI + (R2 + .5, R + .02)[int(k)] * math.sin(a)), A(N), [0, 1], wall, False, fl)
            d = -.05 if not fl else .05
            rs = [(R2, w), (R2, w + d), (R2 + .42, w + d), (R2 + .42, w + 2 * d), (R2 + .52, w + 2 * d), (R2 + .52, w)]
            grid('archivolt2', lambda a, k: T(rs[int(k)][0] * math.cos(a), rs[int(k)][1], ZI + rs[int(k)][0] * math.sin(a)), A(N), list(range(len(rs))), grey, False, not fl)
        grid('soffit2', lambda a, w: T(R2 * math.cos(a), w, ZI + R2 * math.sin(a)), A(N), [W0, W1], wall)
        # the hall: cream walls, a grey cornice, a flat vault, the end wall with its grey lunette and doorway
        rise, E = 3.75, W1 + LEN
        VC = lambda a, w: T(HW * math.cos(a), w, ZI + rise * math.sin(a))
        grid('hallvault', VC, A(24), [W1, E], vaultm)
        # over the arch on the hall's side, up to the vault
        va = [T(HW * math.cos(a), W1, ZI + rise * math.sin(a)) for a in A(24)]
        grid('hallend', lambda a, k: T(((R - .02) * (1 - k) + HW * k) * math.cos(a), W1 + .002, ZI + ((R - .02) * (1 - k) + rise * k) * math.sin(a)), A(24), [0, 1], cream)
        for s in (-1, 1):
            qd('hallwall', [(s * HW, W1, 0), (s * HW, E, 0), (s * HW, E, ZI), (s * HW, W1, ZI)][::-s], cream)
            qd('hallreturn', [(s * R, W1, 0), (s * HW, W1, 0), (s * HW, W1, ZI), (s * R, W1, ZI)][::s], cream)
            for z0, z1, g in ((ZI - .5, ZI - .36, .05), (ZI - .36, ZI - .14, .10), (ZI - .14, ZI, .24)):
                lo, hi = sorted((s * (HW - g), s * (HW + .02)))
                bx('cornice', lo, hi, W1, E, z0, z1, grey)
            lo, hi = sorted((s * (HW - .05), s * HW))
            if q == 2:
                bx('wains', lo, hi, W1, E, 0, 1.35, wood)
                lo, hi = sorted((s * (HW - .5), s * HW))
                bx('settle', lo, hi, W1 + 1.5, E - 2, .42, .47, wood)
            else:
                lo, hi = sorted((s * (HW - .5), s * HW))
                bx('desk', lo, hi, W1 + .8, E - 1, .55, 1.0, mat('bk_desk', '#3b3a38') if 'bk_desk' not in MATS else 'bk_desk')
        bk = [(-HW, E, 0), (HW, E, 0)] + [(HW * math.cos(a), E, ZI + rise * math.sin(a)) for a in A(24)]
        mesh('hallback', [T(*p_) for p_ in bk], [list(range(len(bk)))], cream)
        for s in (-1, 1):
            lo, hi = sorted((s * (HW - .5), s * HW)); bx('antis', lo, hi, E - .1, E, 0, ZI - .5, grey)
            lo, hi = sorted((s * 1.75, s * 2.75)); bx('velvet', lo, hi, E - .04, E, .0, 5.6, velvet)
            lo, hi = sorted((s * .95, s * 1.4)); bx('doorframe', lo, hi, E - .14, E, 0, 4.3, grey)
        bx('cornice_e', -HW, HW, E - .2, E, ZI - .5, ZI, grey)
        bx('doorhead', -1.5, 1.5, E - .16, E, 4.0, 4.5, grey); bx('doorcap', -1.75, 1.75, E - .34, E, 4.5, 4.72, grey)
        bx('door', -.95, .95, E - .03, E, 0, 4.0, 'bk_vault')
        grid('lunring', lambda a, k: T((HW - .5 * k) * math.cos(a), E - .06, ZI + (rise - .5 * k) * math.sin(a)), A(24), [0, 1], grey, False, True)
        # the floor: red, with grey borders along the walls
        for u0, u1, m in ((-R, -R + .6, gry), (-R + .6, -R + 1.0, red), (-R + 1.0, -R + 1.3, gry), (-R + 1.3, R - 1.3, red), (R - 1.3, R - 1.0, gry), (R - 1.0, R - .6, red), (R - .6, R, gry)):
            qd('hallfloor', [(u0, W1, 0), (u1, W1, 0), (u1, E, 0), (u0, E, 0)], m)
        for s in (-1, 1):
            a_, b_ = sorted((s * R, s * HW)); qd('hallfloor', [(a_, W1, 0), (b_, W1, 0), (b_, E, 0), (a_, E, 0)], gry)
        qd('hallfloor', [(-R, 0, 0), (R, 0, 0), (R, .5, 0), (-R, .5, 0)], gry)
        qd('hallfloor', [(-R, .5, 0), (R, .5, 0), (R, 2.4, 0), (-R, 2.4, 0)], red)
        qd('hallfloor', [(-R, 2.4, 0), (R, 2.4, 0), (R, W1, 0), (-R, W1, 0)], gry)
        # its light: hidden along the cornices, thrown up at the vault
        for w in ((W1 + 3.2, W1 + 9.6) if q != 2 else (W1 + 3.2, W1 + 9.6, W1 + 16, W1 + 22.4)):
            x_, y_, _ = T(0, w, 0)
            area(x_, y_, ZI - .4, (x_, y_, 20), 4.5, 4.5, 270 if q == 2 else 180, '#fff4e2')
            area(x_, y_, ZI + 1.6, (x_, y_, 0), 3, 3, 110 if q == 2 else 70, '#fff0dc')

    # --- the crossing: on each side an arch (grey archivolt, panelled soffit), piers with pilasters at the corners
    def side(q):
        """q: 0 far (the apse), 1 right, 2 near, 3 left. Local (u along, w outward, z) to the room's frame."""
        ca, sa = round(math.cos(q * pi / 2)), round(math.sin(q * pi / 2))
        def T(u, w, z):
            x, yy = u, S + w
            return (x * ca + yy * sa, cy - x * sa + yy * ca, z)
        depth = ay if q == 0 else 2.0
        n = 48
        # archivolt: flat ring in three fasciae stepping forward as they go out
        rs = [(R, 0), (R + .22, 0), (R + .22, -.04), (R + .46, -.04), (R + .46, -.08), (R + .62, -.08), (R + .70, -.16), (R + .70, 0), (S, 0)]
        grid('archivolt', lambda a, k: T(rs[int(k)][0] * math.cos(a), rs[int(k)][1], ZI + rs[int(k)][0] * math.sin(a)), A(n), list(range(len(rs))), grey, False, True)
        grid('soffit', lambda a, w: T(R * math.cos(a), w, ZI + R * math.sin(a)), A(n), [0, depth], wall)
        # sunk panels on the soffit, each in a raised edge
        wa, wb = (.18, 1.1 - .18) if q == 0 else (.45, 1.55)
        for kk in range(9):
            a0, a1 = pi * (kk + .14) / 9, pi * (kk + .86) / 9
            rr, e_, ew = R - .035, .035 / R * 2, .07
            P = lambda a, w: T(rr * math.cos(a), w, ZI + rr * math.sin(a))
            for x0, x1, y0, y1 in ((a0, a1, wa, wa + ew), (a0, a1, wb - ew, wb), (a0, a0 + e_, wa + ew, wb - ew), (a1 - e_, a1, wa + ew, wb - ew)):
                grid('panel', P, A(6, x0, x1), [y0, y1], wall)
                for ww, fl in ((y0, False), (y1, True)):
                    grid('panelside', lambda a, r: T(r * math.cos(a), ww, ZI + r * math.sin(a)), A(6, x0, x1), [rr, R], wall, False, fl)
                for aa in (x0, x1):
                    grid('panelend', lambda w, r: T(r * math.cos(aa), w, ZI + r * math.sin(aa)), [y0, y1], [rr, R], wall)
        for s in (-1, 1):
            f = s > 0
            # pilaster on the crossing's face, its base and the entablature block that the arch springs from
            def bx(nm, u0, u1, w0, w1, z0, z1, m):
                a, b = sorted((s * u0, s * u1))
                vv = [T(u, w, z) for u in (a, b) for w in (w0, w1) for z in (z0, z1)]
                mesh(nm, vv, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], m)
            bx('pilaster', R - .02, S - .02, -.16, .02, .55, ZI - 1.0, grey)
            for z0, z1, g in ((0, .34, .12), (.34, .44, .08), (.44, .55, .04), (ZI - 1.0, ZI - .9, .03), (ZI - .9, ZI - .78, .0), (ZI - .78, ZI - .62, .06), (ZI - .62, ZI - .34, .0), (ZI - .34, ZI - .2, .10), (ZI - .2, ZI, .2)):
                bx('pstep', R - .02 - g, S, -.16 - g, .02 + (0 if q == 0 else .3), z0, z1, grey)
        if q != 0:
            arm(T, q)
        # pendentives: the sphere round the crossing between this arch and the next
    for q in range(4):
        side(q)
    sr = S * math.sqrt(2)
    for q in range(4):
        a0 = pi / 4 + q * pi / 2
        def pend(t, f):
            """t -1..1 across the corner, f 0..1 up: between the two arches' edges, on the sphere."""
            z = S * f
            rho = math.sqrt(max(0, sr * sr - z * z))
            half = pi / 4 - math.acos(min(1, S / rho))
            a = a0 + t * half
            return (rho * math.cos(a), cy + rho * math.sin(a), ZI + z)
        grid('pendentive', pend, list(np.linspace(-1, 1, 13)), list(np.linspace(0, 1, 25)), wall, True, True)
    # --- ring, drum, glass dome
    lathe('ring', 0, cy, [(S + .02, ZR - .03), (S - .10, ZR - .02), (S - .10, ZR + .10), (S - .22, ZR + .16), (S - .22, ZR + .24)], grey, seg=96)
    lathe('drum', 0, cy, [(S - .22, ZR + .24), (S - .22, ZR + 1.0)], wall, seg=96, smooth=True)
    lathe('drum_cornice', 0, cy, [(S - .22, ZR + 1.0), (S - .30, ZR + 1.02), (S - .30, ZR + 1.16), (S - .58, ZR + 1.30), (S - .62, ZR + 1.30), (S - .62, ZR + 1.42), (S - .2, ZR + 1.44)], grey, seg=96)
    for k in range(72):                                 # dentils
        a = 2 * pi * k / 72
        r0, r1, da = S - .52, S - .30, .02
        p = lambda r, t, z: (r * math.cos(a + t), cy + r * math.sin(a + t), z)
        vv = [p(r, t, z) for r in (r0, r1) for t in (-da, da) for z in (ZR + 1.10, ZR + 1.24)]
        mesh('dentil', vv, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4]], grey)
    DR, DZ, rise = S - .62, ZR + 1.42, 1.15
    gl = mat('em_sky', '#f2f7ff', emit=2.2)
    dome = lambda r: DZ + rise * (1 - (r / DR) ** 2)
    grid('skydome', lambda a, r: (r * math.cos(a), cy + r * math.sin(a), dome(r)), A(64, 0, 2 * pi), list(np.linspace(.02, DR, 9)), gl, True, False)
    mat('pr_lead', '#4a4d50', rough=.7)
    for k in range(12):
        for d in (-.10, .10):
            a = 2 * pi * k / 12
            nx, nyy = -math.sin(a), math.cos(a)
            pts = [(r * math.cos(a) + d * nx, cy + r * math.sin(a) + d * nyy, dome(r) - .03) for r in np.linspace(.35, DR, 8)]
            vv = [(p_[0] + e * nx, p_[1] + e * nyy, p_[2]) for p_ in pts for e in (-.022, .022)]
            mesh('bar', vv, [[2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1] for i in range(7)], 'pr_lead')
    for r in (.9, 1.75, 2.6, 3.4):
        for d in ((0,) if r != 2.6 else (-.08, .08)):
            lathe('hoop', 0, cy, [(r + d - .022, dome(r) - .032), (r + d + .022, dome(r) - .032)], 'pr_lead', seg=64, flip=True)
    # --- floor of the crossing and the apse
    quad('floor', (-S, -2 * S, 0), (S, -2 * S, 0), (S, 0, 0), (-S, 0, 0), floor, PIC)
    nn = 32
    ap = [(R, 0, 0), (R, ay, 0)] + [(AR * math.cos(a), ay + AR * math.sin(a), 0) for a in A(nn)] + [(-R, ay, 0), (-R, 0, 0)]
    mesh('apsefloor', ap, [list(range(len(ap)))], floor2)
    # --- the pedestal (measured on the same photograph): step, plinth, die with its porphyry panel, cornice
    for hwid, z0, z1, m in ((1.12, 0, .13, grey), (.98, .13, .26, marb), (.92, .26, .34, marb), (.83, .34, 1.62, marb), (.87, 1.62, 1.68, marb), (.93, 1.68, 1.80, marb), (.97, 1.80, 1.92, marb), (.88, 1.92, 2.05, marb)):
        box('pedestal', -hwid, hwid, -hwid, hwid, z0, z1, m)
    for (x0, x1, y0, y1) in ((-.52, .52, -.845, -.835), (-.52, .52, .835, .845), (-.845, -.835, -.52, .52), (.835, .845, -.52, .52)):
        box('panel', x0, x1, y0, y1, .58, 1.28, porph)
    # --- the railing round it
    mat('pr_rail', '#3a3b3c', rough=.4, metal=.7)
    rx, ry = 2.9, 2.5
    posts = [(-rx, -ry), (-rx / 3, -ry), (rx / 3, -ry), (rx, -ry), (rx, -ry / 3), (rx, ry / 3), (rx, ry), (-rx, -ry / 3), (-rx, ry / 3), (-rx, ry), (-rx / 3, ry), (rx / 3, ry)]
    for x, yy in posts:
        box('post', x - .015, x + .015, yy - .015, yy + .015, 0, 1.0, 'pr_rail')
        box('foot', x - .12, x + .12, yy - .12, yy + .12, 0, .012, 'pr_rail')
    for z in (.97, .62):
        for x0, x1, y0, y1 in ((-rx, rx, -ry - .01, -ry + .01), (-rx, rx, ry - .01, ry + .01), (-rx - .01, -rx + .01, -ry, ry), (rx - .01, rx + .01, -ry, ry)):
            box('rail', x0, x1, y0, y1, z, z + .02, 'pr_rail')
    # --- the Bearded Slave in the hall before him, on the right as you come in, facing the aisle
    bpy.ops.wm.ply_import(filepath=os.path.join(WORK, 'slave.ply'))
    o = bpy.context.selected_objects[0]; o.name = 'vc_slave'
    mat('vc_stone', '#cfc5b2', rough=.7)
    o.data.materials.clear(); o.data.materials.append(MATS['vc_stone'])
    for p_ in o.data.polygons:
        p_.use_smooth = True
    sx, sy = 2.75, cy - S - 9.0
    o.matrix_world = __import__('mathutils').Matrix.Translation((sx, sy, .95)) @ __import__('mathutils').Matrix.Rotation(math.radians(-70), 4, 'Z')
    for hwid, z0, z1 in ((.62, 0, .12), (.56, .12, .84), (.6, .84, .95)):
        box('slaveped', sx - hwid, sx + hwid, sy - hwid, sy + hwid, z0, z1, grey, 'z')
    spot(0, sy + .5, ZI + .6, (sx, sy, 2.2), 420, 30, .8, .1, '#fff0dc')
    # --- the statue, for its shadow and its light
    bpy.ops.wm.ply_import(filepath=os.path.join(WORK, 'david_low.ply'))
    o = bpy.context.selected_objects[0]; o.name = 'oc_david'
    mat('oc_stone', '#cfc5b2', rough=.7)
    o.data.materials.clear(); o.data.materials.append(MATS['oc_stone'])
    o.location.z = 2.05
    # --- light: the sky through the dome (the glass also shines), warm lamps on the arches, some light from the arms
    area(0, cy, DZ - .1, (0, cy, 0), DR * 1.7, DR * 1.7, 1500, '#f1f6ff')
    for x, w in ((-3.9, 1500), (3.6, 200)):
        spot(x, -2 * S + .4, ZI + .5, (0, 0, 4.6), w, 34, .8, .12, '#ffe9cf')
    area(0, ay + 2.6, ZI - .2, (0, ay + 3.6, 9), 3.5, .4, 40, '#ffedd6')


LOOKS = {                                      # (from, at, field of view): quick pictures of a room, for --look
    'starry': [((-.6, -4.2, 1.6), (.5, 0, 1.6), 80), ((.35, -1.2, 1.4), (0, 0, 1.5), 60), ((0, -1.5, 1.6), (-2, -9, 1.7), 90)],
    'scream': [((-3.57, -14.6, 1.4), (-3.0, 0, 2.1), 72), ((.2, -2.6, 1.5), (0, 0, 1.6), 75), ((0, -2, 1.6), (2, -14, 1.8), 85)],
    'wave': [((0, -2.6, 1.55), (0, 0, 1.5), 75), ((1.8, -2.6, 1.55), (-3.6, -4, 1.4), 80), ((0, -.75, 1.5), (0, 0, 1.5), 65)],
    'cena': [((0, -9, 1.65), (0, 0, 4.6), 80), ((1.5, -20, 1.65), (-1, 0, 4.5), 80), ((0, -14, 1.65), (0, -35, 4.5), 80)],
    'david': [((0, -9.5, 1.65), (0, 0, 5.4), 95), ((-2, -6, 1.65), (9, -4.7, 3.6), 85), ((0, -2.6, 1.65), (0, -24, 3.4), 80), ((0, -24, 1.65), (0, 0, 4.2), 60)],
}


def look(name, looks):
    from mathutils import Vector
    gpu(64)
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 1000, 750
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'AgX'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.clip_start = .02; cam.data.clip_end = 600
    for k, (at, to, fov) in enumerate(looks[name]):
        cam.location = at
        cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle = math.radians(fov)
        sc.render.filepath = os.path.join(WORK, f'look_{name}_{k}.png')
        bpy.ops.render.render(write_still=True)


def run(rooms, looks, eyes=None, alts=None, how=None):
    """What the command line asks for: rooms by name, their look renders (--look), a rough bake (--fast) or a full one."""
    args = sys.argv[sys.argv.index('--') + 1:]
    fast = '--fast' in args
    for n in [a for a in args if not a.startswith('--')]:
        reset()
        rooms[n]()
        if '--look' in args:
            look(n, looks)
        else:
            e = (eyes or {}).get(n, ())
            h = (how or {}).get(n, {})
            finish(n, 1024 if fast else h.get('size', 2048), 48 if fast else h.get('samples', 700), h.get('margin', .0015 if e else .003), eyes=e, turn=h.get('turn', True), alt=(alts or {}).get(n))


if __name__ == '__main__':
    run(globals(), LOOKS, {'david': DAVID_EYES})

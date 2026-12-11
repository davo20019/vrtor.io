"""The Sound Lab's recording studio: geometry and baked light, with the galleries' helpers (assets-src/art/roomlib.py).

    blender -b --python room.py [-- fast]

Frame: x right, y into the room (the app's z), z up; you start near the origin looking at +y. Materials bk_* carry
baked light; em_* shine; pr_* are lit in the app. Nothing here copies a real studio.
"""
import math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'art'))
import bpy, bmesh
import roomlib as R
from roomlib import mat, box, quad, grid, lathe, mesh, area, spot
R.WORK = os.path.join(HERE, 'work'); T = os.path.join(R.WORK, 'tex')
FAST = 'fast' in sys.argv
R.reset()
t = lambda n: os.path.join(T, n)
mat('bk_floor', image=t('oak.jpg'), rough=.38, scale=1.9)
mat('bk_walnut', image=t('walnut.jpg'), rough=.5, scale=1.1)
mat('bk_dark', image=t('dark.jpg'), rough=.95, scale=.5)
mat('bk_felt', image=t('felt.jpg'), rough=.95, scale=.5)
mat('bk_wool', image=t('wool.jpg'), normal=t('wool_normal.jpg'), rough=1, scale=.45)
for n, c in (('rust', '#a65f44'), ('green', '#56705f'), ('sand', '#b8ab95')): mat('bk_' + n, c, rough=.95)
mat('bk_ceiling', '#3a332d', rough=.95); mat('bk_plaster', '#8c7c68', rough=.9); mat('bk_stone', '#cfc4b0', rough=.7)
mat('em_warm', '#ffe0b8', emit=9); mat('em_soft', '#ffe6c6', emit=3)
mat('pr_brass', '#c9974c', rough=.28, metal=1); mat('pr_black', '#141312', rough=.55); mat('pr_cone', '#1d1b1a', rough=.75); mat('pr_steel', '#b9b7b2', rough=.3, metal=1)
mat('pr_grille', '#8d8a85', rough=.42, metal=1)

X0, X1, Y0, Y1, H = -5.6, 5.6, -4.6, 5.2, 4.1

# ---------------------------------------------------------------- shell
box('floor', X0, X1, Y0, Y1, -.1, 0, 'bk_floor', skip='xXyYz')
quad('ceiling', (X0, Y0, H), (X0, Y1, H), (X1, Y1, H), (X1, Y0, H), 'bk_ceiling')
quad('back', (X0, Y1, 0), (X1, Y1, 0), (X1, Y1, H), (X0, Y1, H), 'bk_dark')
quad('front', (X0, Y0, 0), (X0, Y0, H), (X1, Y0, H), (X1, Y0, 0), 'bk_plaster')
quad('left', (X0, Y0, 0), (X0, Y1, 0), (X0, Y1, H), (X0, Y0, H), 'bk_plaster')
quad('right', (X1, Y0, 0), (X1, Y0, H), (X1, Y1, H), (X1, Y1, 0), 'bk_plaster')
for nm, a, b, c, d in (('sk1', X0, X0 + .03, Y0, Y1), ('sk2', X1 - .03, X1, Y0, Y1)): box(nm, a, b, c, d, 0, .16, 'bk_walnut', skip='z')

# the back wall: walnut slats, in and out like a wave, lit from a cove above and a strip at the foot; the sound wall among them
SW = (-4.55, .75, .95, 3.05)                       # the sound wall: x0, x1, z0, z1
rng = np.random.default_rng(3)
def slat(x, z0, z1, d): box('slat', x - .032, x + .032, Y1 - .05 - d, Y1 - .05, z0, z1, 'bk_walnut', skip='Y')
x = X0 + .1
while x < X1 - .05:
    d = .10 + .055 * math.sin(x * 2.1) + .035 * math.sin(x * 5.3 + 1)
    if SW[0] - .12 < x < SW[1] + .12:
        slat(x, .22, SW[2] - .12, d); slat(x, SW[3] + .12, 3.72, d)
    else: slat(x, .22, 3.72, d)
    x += .118
# the sound wall's frame
fx0, fx1, fz0, fz1 = SW[0] - .12, SW[1] + .12, SW[2] - .12, SW[3] + .12; fy = Y1 - .26
for a, b, c, d in ((fx0, fx1, fz0, SW[2]), (fx0, fx1, SW[3], fz1), (fx0, SW[0], SW[2], SW[3]), (SW[1], fx1, SW[2], SW[3])): box('frame', a, b, fy, Y1 - .04, c, d, 'bk_walnut', skip='Y')
quad('screenbed', (SW[0], Y1 - .16, SW[2]), (SW[1], Y1 - .16, SW[2]), (SW[1], Y1 - .16, SW[3]), (SW[0], Y1 - .16, SW[3]), 'bk_dark')
# cove, and the strip at the foot
box('cove', X0, X1, Y1 - .5, Y1 - .42, 3.66, 3.9, 'bk_walnut'); box('covetop', X0, X1, Y1 - .42, Y1, 3.96, 4.0, 'bk_ceiling', skip='Y')
quad('covelamp', (X0, Y1 - .40, 3.95), (X0, Y1 - .30, 3.95), (X1, Y1 - .30, 3.95), (X1, Y1 - .40, 3.95), 'em_warm')
box('plinth', X0, X1, Y1 - .36, Y1 - .30, 0, .16, 'bk_walnut', skip='z')
quad('footlamp', (X0, Y1 - .29, .05), (X1, Y1 - .29, .05), (X1, Y1 - .20, .05), (X0, Y1 - .20, .05), 'em_warm')

# the side walls: upholstered panels, plump, in a grid
def pad(side, y, z, w, h, m):
    s = 1 if side == 'L' else -1; x = X0 if side == 'L' else X1; n = 9
    u = list(np.linspace(-1, 1, n))
    def f(a, b): return (x + s * (.05 + .07 * (max(0, 1 - abs(a) ** 6) * max(0, 1 - abs(b) ** 6)) ** .5), y + a * w / 2, z + b * h / 2)
    grid('pad', f, u, u, m, True, flip=side == 'L')
cols = ['bk_sand', 'bk_green', 'bk_sand', 'bk_rust', 'bk_sand', 'bk_green', 'bk_sand']
for side in 'LR':
    k = 0 if side == 'L' else 3
    for i, y in enumerate(np.arange(-3.85, 4.8, 1.23)):
        for j, (z, h) in enumerate(((.95, 1.2), (2.2, 1.2), (3.28, .86))):
            pad(side, y, z, 1.17, h, cols[(i * 2 + j * 3 + k) % 7])
# behind you: walnut panelling and a door
for i, x in enumerate(np.arange(X0 + .5, X1, 1.02)): box('panel', x - .47, x + .47, Y0, Y0 + .04, .2, 3.6, 'bk_walnut', skip='y')

# ---------------------------------------------------------------- overhead: felt clouds, and the ring lamp over the words
def cloud(x, y, w, d, z):
    box('cloud', x - w / 2, x + w / 2, y - d / 2, y + d / 2, z, z + .09, 'bk_sand')
    quad('cl', (x - w / 2 + .12, y - d / 2 + .12, z + .13), (x + w / 2 - .12, y - d / 2 + .12, z + .13), (x + w / 2 - .12, y + d / 2 - .12, z + .13), (x - w / 2 + .12, y + d / 2 - .12, z + .13), 'em_soft')
for x, y in ((-3.6, 2.6), (3.6, 2.6), (-3.6, -1.6), (3.6, -1.6)): cloud(x, y, 2.4, 2.8, 3.55)
def torus(name, x, y, z, r, w, h, m, seg=72):
    prof = [(r - w, z), (r + w, z), (r + w, z + h), (r - w, z + h), (r - w, z)]
    return lathe(name, x, y, prof, m, seg=seg)
torus('ringshade', 0, -.6, 2.86, 1.32, .055, .07, 'pr_brass'); torus('ring', 0, -.6, 2.85, 1.32, .042, .012, 'em_warm')
for a in (0.5, 2.6, 4.7): box('wire', 1.32 * math.cos(a) - .003, 1.32 * math.cos(a) + .003, -.6 + 1.32 * math.sin(a) - .003, -.6 + 1.32 * math.sin(a) + .003, 2.93, H, 'pr_black')

# ---------------------------------------------------------------- what stands on the floor
lathe('rug', 0, -.9, [(0, .016), (2.15, .016), (2.19, .012), (2.2, 0)], 'bk_wool', seg=80)
def column(x, y, r, z, n=36):
    """A stand: a stone drum between a walnut foot and cap. (No flutes: they cut the baked light into slivers.)"""
    lathe('drum', x, y, [(r, .06), (r, z - .06)], 'bk_stone', seg=96, smooth=True)
    lathe('foot', x, y, [(r + .03, 0), (r + .03, .06), (r - .02, .06)], 'bk_walnut', seg=64)
    lathe('cap', x, y, [(r - .02, z - .06), (r + .025, z - .06), (r + .025, z - .004), (r + .02, z), (0, z)], 'bk_walnut', seg=64)
    lathe('band', x, y, [(r + .028, z - .05), (r + .028, z - .035)], 'pr_brass', seg=64)
column(-.86, -.45, .31, .86); column(.86, -.45, .31, .86)          # the two words
column(0, -.98, .27, .80)                                              # where the answer goes
# the head's plinth
lathe('plinth1', 3.12, 3.28, [(1.0, 0), (1.0, .14), (.97, .16), (.80, .16)], 'bk_walnut', seg=80)
lathe('plinth2', 3.12, 3.28, [(.80, .16), (.80, .40), (.78, .42), (0, .42)], 'bk_stone', seg=80)
lathe('plinthband', 3.12, 3.28, [(1.004, .07), (1.004, .09)], 'pr_brass', seg=80)
# speakers either side of the sound wall
def speaker(x, y):
    box('stand', x - .03, x + .03, y + .10, y + .16, .02, .72, 'pr_black'); box('standfoot', x - .18, x + .18, y - .05, y + .31, 0, .025, 'pr_black')
    box('cab', x - .17, x + .17, y, y + .32, .72, 1.28, 'bk_walnut'); box('baffle', x - .155, x + .155, y - .012, y, .735, 1.265, 'pr_black')
    for z, r in ((.91, .115), (1.15, .052)):
        def f(a, k, r=r, z=z):
            rr, dy = [(1.12, -.02), (1.06, -.034), (.96, -.026), (.45, .018), (.42, .005), (.0, -.008)][int(k)]
            return (x + r * rr * math.cos(a), y + dy, z + r * rr * math.sin(a))
        grid('cone', f, list(np.linspace(0, 2 * math.pi, 41)), list(range(6)), 'pr_cone', True)
        def f2(a, k): rr, dy = [(1.16, -.014), (1.14, -.03), (1.06, -.034)][int(k)]; return (x + r * rr * math.cos(a), y + dy, z + r * rr * math.sin(a))
        grid('trim', f2, list(np.linspace(0, 2 * math.pi, 41)), list(range(3)), 'pr_brass', True)
speaker(-4.95, 4.35); speaker(1.3, 4.35)
# the microphone, on its stand, at the speaking station
MX, MY, MZ = -2.95, 1.55, 1.42
lathe('micfoot', MX, MY + .12, [(0, .035), (.17, .03), (.19, .0)], 'pr_black', seg=40)
def rod(name, a, b, r, m, n=14):
    from mathutils import Vector
    a, b = Vector(a), Vector(b); d = (b - a); q = d.to_track_quat('Z', 'Y')
    return grid(name, lambda u, k: tuple(a + q @ Vector((r * math.cos(u), r * math.sin(u), d.length * k))), list(np.linspace(0, 2 * math.pi, n + 1)), [0, 1], m, True, flip=True)
rod('pole', (MX, MY + .12, .03), (MX, MY + .12, 1.22), .012, 'pr_steel'); rod('pole2', (MX, MY + .12, 1.18), (MX, MY + .06, 1.36), .009, 'pr_brass')
box('clutch', MX - .02, MX + .02, MY + .10, MY + .14, .72, .80, 'pr_black')
lathe('micbody', MX, MY, [(0, MZ - .165), (.026, MZ - .165), (.031, MZ - .155), (.031, MZ + .01), (.034, MZ + .012)], 'pr_brass', seg=36, smooth=True)
lathe('micring', MX, MY, [(.036, MZ + .01), (.038, MZ + .012), (.038, MZ + .026), (.034, MZ + .028)], 'pr_steel', seg=36)
lathe('micgrille', MX, MY, [(.034, MZ + .026), (.037, MZ + .035), (.037, MZ + .10), (.033, MZ + .125), (.022, MZ + .14), (0, MZ + .145)], 'pr_grille', seg=36, smooth=True)
for z in (MZ - .13, MZ - .02): lathe('shock', MX, MY, [(.062, z - .005), (.068, z), (.062, z + .005), (.056, z), (.062, z - .005)], 'pr_black', seg=40, smooth=True)
for k in range(6):
    a = k * math.pi / 3
    rod('cord', (MX + .03 * math.cos(a), MY + .03 * math.sin(a), MZ - .075), (MX + .062 * math.cos(a), MY + .062 * math.sin(a), MZ - .13), .0025, 'pr_black', 5); rod('cord', (MX + .03 * math.cos(a), MY + .03 * math.sin(a), MZ - .075), (MX + .062 * math.cos(a), MY + .062 * math.sin(a), MZ - .02), .0025, 'pr_black', 5)
# its pop filter
rod('neck', (MX - .07, MY + .12, 1.1), (MX - .05, MY - .115, MZ - .02), .004, 'pr_steel', 8)
def pf(a, b, r=.075, w=.005):
    rr = r + w * math.cos(b); return (MX + rr * math.cos(a), MY - .12 + w * math.sin(b), MZ + .07 + rr * math.sin(a))
grid('pop', pf, list(np.linspace(0, 2 * math.pi, 41)), list(np.linspace(0, 2 * math.pi, 9)), 'pr_black', True)
# a music stand, for the words to say (the app writes them)
SX, SY = -2.35, 1.5
rod('mpole', (SX, SY + .04, .03), (SX, SY + .04, 1.12), .011, 'pr_black'); lathe('mfoot', SX, SY + .04, [(0, .03), (.16, .025), (.18, 0)], 'pr_black', seg=32)
a = math.radians(62); dz, dy = math.sin(a), math.cos(a); yaw = .5
def desk(u, v): # u across, v up the slope, at the stand's yaw
    px, py = u, v * dy; c, s = math.cos(yaw), math.sin(yaw); return (SX + px * c - py * -s * 0 + py * s * 0 + (px * 0) + py * s, SY + px * -s * 1 + py * c, 1.08 + v * dz)
mesh('desk', [desk(-.25, -.02), desk(.25, -.02), desk(.25, .36), desk(-.25, .36)], [[0, 1, 2, 3]], 'pr_black')
def desk2(u, v, o):
    c, s = math.cos(yaw), math.sin(yaw); py = v * dy - o * dz; return (SX + u * c + py * s, SY - u * s + py * c, 1.08 + v * dz + o * dy)
mesh('lip', [desk2(-.25, -.02, 0), desk2(.25, -.02, 0), desk2(.25, -.02, .04), desk2(-.25, -.02, .04)], [[0, 1, 2, 3]], 'pr_brass')
rod('cable', (MX, MY + .02, MZ - .16), (MX, MY + .1, 1.0), .003, 'pr_black', 6)

# ---------------------------------------------------------------- light
WARM, NEUT = '#ffe2c0', '#fff4e6'
area(0, Y1 - .35, 3.9, (0, Y1 - .12, 0), 11, .08, 150, WARM, math.radians(120))
area(0, Y1 - .25, .08, (0, Y1 - .22, 2), 11, .05, 34, WARM, math.radians(120))
for x, y in ((-3.6, 2.6), (3.6, 2.6), (-3.6, -1.6), (3.6, -1.6)): area(x, y, 3.70, (x, y, 5), 2.1, 2.5, 46, WARM)
for k in range(12):
    q = k * math.pi / 6; area(1.32 * math.cos(q), -.6 + 1.32 * math.sin(q), 2.84, (1.1 * math.cos(q), -.6 + 1.1 * math.sin(q), 0), .5, .1, 8, '#ffecd4')
for x in (-.86, .86): spot(x * 1.2, -2.0, 3.9, (x, -.45, .95), 150, 22, .6, .06, NEUT)
spot(0, -2.6, 3.9, (0, -.98, .85), 90, 20, .7, .06, NEUT)
spot(2.4, -.4, 3.9, (3.0, 3.1, 1.5), 420, 44, .7, .12, NEUT); spot(5.1, .6, 3.8, (3.3, 3.3, 1.4), 160, 44, .8, .12, WARM)
spot(-2.2, -.6, 3.9, (-2.9, 1.5, 1.2), 160, 30, .8, .1, NEUT)
for s in (-1, 1):                                      # along the side walls, from above
    for y in (-3.2, -.75, 1.7, 4.1): spot(s * 4.95, y, 3.98, (s * 5.5, y, 1.2), 120, 62, .9, .1, WARM)
for x in (-3, 0, 3): spot(x, Y0 + .7, 3.98, (x, Y0, 1.2), 50, 64, .9, .1, WARM)
area(0, -.5, 4.0, (0, -.5, 0), 6, 6, 90, WARM)
# stand-ins for what the app puts here, so that they cast their shadows
bpy.ops.import_scene.gltf(filepath=os.path.join(R.WORK, 'head.glb'))
for o in list(bpy.context.selected_objects):
    o.name = 'oc_' + o.name
    if o.parent is None: o.rotation_mode = 'XYZ'; o.rotation_euler = (o.rotation_euler.x, o.rotation_euler.y, math.pi); o.location = (3.0, 3.0, .42)
for o in bpy.data.objects:
    if o.name.startswith('oc_') and o.type == 'MESH' and not o.data.materials: o.data.materials.append(R.MATS['pr_black'])
R.finish('room', size=1024 if FAST else 2048, samples=64 if FAST else 900, margin=.0015, eyes=[(0, -2.4, 1.6), (3, .2, 1.6), (-3, .2, 1.6), (0, 2, 1.6), (-4.5, -3.5, 1.6), (4.5, -3.5, 1.6), (0, 0, .5), (-4, 3, 1), (4.8, 2.5, 3)])
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(R.WORK, 'room.blend'))

"""The objects on, under and in front of the three couches along the Antechamber's west wall, as Burton found them
(Carter numbers 32-101; sizes and sources in spec.md).

  python3 assets-src/tut/objects_west/textures.py && blender -b --factory-startup -P assets-src/tut/objects_west/build.py

Writes apps/tut/public/models/objects_west.glb (Draco) and out/objects_west.json (nodes, triangles, boxes).

Frame: room coordinates in metres, X = east from the west wall, Y = north from the south wall, Z = up from the floor
(glTF +Y up, the exporter's default). One node per Carter number (obj80, obj91, ...), parts merged per material; each
node's origin is the object's base point in the room (see PLACE). couches.glb is imported as context only, to rest
objects on the couches' real beds and keep clear of their pedestals; it is not exported.
"""
import bpy
import bmesh
import json
import math
import os
import sys

from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from geo import (Obj, T, Rx, Ry, Rz, S, box, boxz, tube, cyl, lathe, ell, prism, quad, feline_leg)  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT_GLB = os.path.join(REPO, 'apps', 'tut', 'public', 'models', 'objects_west.glb')
COUCHES = os.path.join(REPO, 'apps', 'tut', 'public', 'models', 'couches.glb')
TEX = os.path.join(HERE, 'out')
CJ = json.load(open(os.path.join(HERE, '..', 'couches', 'out', 'couches.json')))

# ------------------------------------------------------------------------------------------------ the couches
# Bed mesh surface (couches build): top(u, x) = 0.995 - 0.04 sin(pi u) - 0.01 sin(pi u) sin(pi x); rails 12 cm wide
# outside the mesh, top 1.01; foot panels at the south ends, top 1.44 (lion, cow) / 1.455 (hippo), 3 cm thick.
BEDS = {k: (CJ[c]['bed']['E'], CJ[c]['bed']['N']) for k, c in (('lion', 'couch35'), ('cow', 'couch73'), ('hippo', 'couch137'))}
RAIL_TOP = 1.01
PED = {'lion': (0.665, 6.225, 1.23, 1.75), 'cow': (0.72, 4.025, 1.28, 1.78), 'hippo': (0.66, 1.79, 1.23, 1.81)}


def ped_e1(k):          # east edge of a couch's pedestal
    return PED[k][0] + PED[k][2] / 2


def bed_top(k, E, N):
    (e0, e1), (n0, n1) = BEDS[k]
    if not (e0 <= E <= e1) or not (n0 <= N <= n1):
        return RAIL_TOP
    u, x = (N - n0) / (n1 - n0), (E - e0) / (e1 - e0)
    return 0.995 - 0.04 * math.sin(math.pi * u) - 0.01 * math.sin(math.pi * u) * math.sin(math.pi * x)


def rest_z(k, E, N, hx, hy, yaw=0.0):
    """Height an object with a footprint of half-sizes hx, hy (turned by yaw) rests at on a couch's bed: the highest
    point of the bed surface under its corners and centre."""
    c, s_ = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    pts = [(0, 0)] + [(a * hx, b * hy) for a in (-1, 1) for b in (-1, 1)] + [(a * hx, 0) for a in (-1, 1)] + [(0, b * hy) for b in (-1, 1)]
    return max(bed_top(k, E + x * c - y * s_, N + x * s_ + y * c) for x, y in pts) + 0.002


OBJS = []


def new(name, what):
    o = Obj(name, what)
    OBJS.append(o)
    return o


# ------------------------------------------------------------------------------------------------ shared builders
def framed_box(o, L, W, H, legs=0.0, post=0.025, inset=0.006, frame='ebony', panel='wood_red', foot=None,
               panels=True, top=True, band=None):
    """A box as Egyptian joiners made them: four corner posts running down into short feet, rails top and bottom,
    panels set in from the frame. Local: x across (W), y along (L), z up; body from legs to H."""
    z0 = legs
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxz(o, foot or frame, sx * W / 2 - (sx > 0) * post, sx * W / 2 + (sx < 0) * post,
                 sy * L / 2 - (sy > 0) * post, sy * L / 2 + (sy < 0) * post, 0, H)
    r = post * 0.9
    for z in (z0, H - r):
        for sx in (-1, 1):
            boxz(o, frame, sx * W / 2 - (sx > 0) * post, sx * W / 2 + (sx < 0) * post, -L / 2 + post, L / 2 - post, z, z + r)
        for sy in (-1, 1):
            boxz(o, frame, -W / 2 + post, W / 2 - post, sy * L / 2 - (sy > 0) * post, sy * L / 2 + (sy < 0) * post, z, z + r)
    if panels:
        # panels set in by `inset` from the frame's face
        boxz(o, panel, -W / 2 + inset, W / 2 - inset, -L / 2 + post, L / 2 - post, z0 + r, H - r)
        boxz(o, panel, -W / 2 + post, W / 2 - post, -L / 2 + inset, L / 2 - inset, z0 + r, H - r)
    if band:
        # an ivory and ebony check band round the panels, just inside the frame
        for sx in (-1, 1):
            boxz(o, band, sx * (W / 2 - inset * 0.6) - 0.001, sx * (W / 2 - inset * 0.6) + 0.001, -L / 2 + post,
                 L / 2 - post, H - r - 0.014, H - r - 0.002)
        for sy in (-1, 1):
            boxz(o, band, -W / 2 + post, W / 2 - post, sy * (L / 2 - inset * 0.6) - 0.001, sy * (L / 2 - inset * 0.6) + 0.001,
                 H - r - 0.014, H - r - 0.002)
    if top:
        boxz(o, panel, -W / 2 + post, W / 2 - post, -L / 2 + post, L / 2 - post, H - 0.012, H - 0.002)
    if legs > 0:
        boxz(o, panel, -W / 2 + post, W / 2 - post, -L / 2 + post, L / 2 - post, z0, z0 + 0.008)


def knob(o, mat, p, axis, r=0.025, proj=0.012):
    d = Vector(axis).normalized()
    p = Vector(p)
    cyl(o, mat, p, p + d * proj * 0.4, r * 0.35, r * 0.35, seg=6)
    lathe_knob = [(0.0, 0.0), (r, proj * 0.4), (r * 0.9, proj * 0.8), (0.0, proj)]
    o.push(Matrix.Translation(p) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    lathe(o, mat, lathe_knob, seg=8)
    o.pop()


def gable_lid(o, mat, L, W, z, rise, over=0.01, axis='y'):
    """A gabled (shrine-roof) lid: ridge along y (the box's length) from z to z + rise."""
    a, b = W / 2 + over, L / 2 + over
    prism(o, mat, [(-a, z), (a, z), (a, z + 0.012), (0, z + rise), (-a, z + 0.012)], -b, b, axis='y')


def vault_lid(o, mat, L, W, z, rise, seg=8, over=0.008):
    """A round-topped (vaulted) lid: curved across x, straight along y; with end boards."""
    a, b = W / 2 + over, L / 2 + over
    poly = [(-a, z)] + [(-a * math.cos(math.pi * k / seg), z + rise * math.sin(math.pi * k / seg)) for k in range(seg + 1)] + [(a, z)]
    poly = [poly[0]] + poly[1:-1]
    prism(o, mat, [(a, z)] + [(x, zz) for x, zz in reversed(poly)], -b, b, axis='y')


def stool(o, W, L, H, Hc, mat, seat_mat=None, slats=True, struts=True, r=0.014):
    """A stool with a dished seat (H at the ends, Hc in the middle), straight legs, stretchers and the diagonal
    struts of Egyptian stools (cards 78, 81, 84). Local: x across (W), y along (L)."""
    seat_mat = seat_mat or mat
    lx, ly = W / 2 - r, L / 2 - r
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxz(o, mat, sx * lx - r, sx * lx + r, sy * ly - r, sy * ly + r, 0, H - 0.02)
    zs = 0.09 * H / 0.3
    for sx in (-1, 1):
        boxz(o, mat, sx * lx - r * 0.7, sx * lx + r * 0.7, -ly, ly, zs, zs + r * 1.2)
    for sy in (-1, 1):
        boxz(o, mat, -lx, lx, sy * ly - r * 0.7, sy * ly + r * 0.7, zs, zs + r * 1.2)
    if struts:
        for sx in (-1, 1):
            for sy in (-1, 1):
                tube(o, mat, [(sx * lx, sy * ly * 0.35, zs + r), (sx * lx, sy * ly, H * 0.72)], r * 0.55, seg=4)
    # dished seat: side rails curve down to Hc; cross rails at the ends
    n = 6
    for sx in (-1, 1):
        pts = [(sx * lx, -L / 2 + L * k / n, Hc + (H - Hc) * (2 * k / n - 1) ** 2 - 0.01) for k in range(n + 1)]
        tube(o, seat_mat, pts, r * 1.05, seg=5)
    for sy in (-1, 1):
        boxz(o, seat_mat, -lx, lx, sy * ly - r, sy * ly + r, H - 0.025, H)
    if slats:
        k = 5
        for i in range(k):
            x = -lx + (i + 0.5) * 2 * lx / k
            pts = [(x, -ly + 2 * ly * j / n, Hc + (H - Hc) * (2 * j / n - 1) ** 2 - 0.016) for j in range(n + 1)]
            tube(o, seat_mat, pts, 0.007, seg=4, squash=0.4, up=(0, 0, 1))


def chair(o, W, D, Hs, Hb, frame, seat, back_mat=None, back_rake=12, legs='lion', r=0.017, arms=None, leg_mat=None):
    """A chair: four lion legs on drums (paws forward, +y), seat frame at Hs, a raked back from the rear rail to Hb.
    Local: x across, y front (+) to back (-), z up. Returns the back's top centre."""
    back_mat = back_mat or seat
    lx, ly = W / 2 - r * 1.3, D / 2 - r * 1.3
    for sx in (-1, 1):
        for sy in (-1, 1):
            feline_leg(o, leg_mat or frame, sx * lx, sy * ly, Hs - 0.02, r=r, fwd=(0, 1), drum=0.03)
    # seat frame and seat
    for sx in (-1, 1):
        boxz(o, frame, sx * lx - r, sx * lx + r, -ly - r, ly + r, Hs - 0.035, Hs)
    for sy in (-1, 1):
        boxz(o, frame, -lx, lx, sy * ly - r, sy * ly + r, Hs - 0.035, Hs)
    boxz(o, seat, -lx + r, lx - r, -ly + r, ly - r, Hs - 0.022, Hs - 0.008)
    # stretchers
    for sx in (-1, 1):
        boxz(o, frame, sx * lx - r * 0.6, sx * lx + r * 0.6, -ly, ly, 0.10, 0.12)
    for sy in (-1, 1):
        boxz(o, frame, -lx, lx, sy * ly - r * 0.6, sy * ly + r * 0.6, 0.10, 0.12)
    # back: raked panel from the rear rail up to Hb, with two stiles
    t = math.radians(back_rake)
    hb = Hb - Hs
    y0 = -ly - r
    top = (0, y0 - hb * math.tan(t), Hb)
    o.push(T(0, y0, Hs) @ Rx(back_rake))
    boxz(o, back_mat, -lx, lx, -0.012, 0.0, 0, hb / math.cos(t))
    for sx in (-1, 1):
        boxz(o, frame, sx * lx - r, sx * lx + r, -0.02, 0.004, 0, hb / math.cos(t))
    boxz(o, frame, -lx - r, lx + r, -0.02, 0.004, hb / math.cos(t) - 0.03, hb / math.cos(t))
    o.pop()
    # back braces from the seat's rear rail to the back
    for sx in (-0.6, 0.0, 0.6):
        tube(o, frame, [(sx * lx, -ly + 0.05, Hs), (sx * lx, y0 - 0.5 * hb * math.tan(t) + 0.01, Hs + 0.5 * hb)], 0.007, seg=4)
    if arms:
        for sx in (-1, 1):
            boxz(o, arms, sx * (W / 2) - 0.015, sx * (W / 2) + 0.015, -ly, ly, Hs, Hs + 0.20)
    return top


def bed(o, L, W, rail, foot_h, mat, web='linen', leg_mat=None, foot_panel=None, head_rise=0.0, r_leg=0.026,
        rail_w=0.045):
    """An Egyptian bed: side rails at height `rail` (rising by head_rise to the head end), lion legs on drums at
    the corners with paws toward the head (+y), a webbed mattress, and a footboard at the foot (y = 0) rising to
    foot_h. Local: x across, y from foot (0) to head (L)."""
    a = W / 2 - rail_w / 2

    def rz(y):
        return rail + head_rise * (y / L) ** 2
    n = 6
    for sx in (-1, 1):
        pts = [(sx * a, 0.0 + L * k / n, rz(L * k / n) - rail_w / 2) for k in range(n + 1)]
        tube(o, mat, pts, rail_w / 2, seg=6, squash=1.0)
    for y in (0.035, L - 0.02):
        boxz(o, mat, -a, a, y - 0.018, y + 0.018, rz(y) - rail_w * 0.9, rz(y) - rail_w * 0.1)
    # webbing (cord), sagging a little between the rails
    pts = [(0, 0.05 + (L - 0.1) * k / n, rz(0.05 + (L - 0.1) * k / n) - rail_w * 0.55) for k in range(n + 1)]
    tube(o, web, pts, a - 0.015, seg=4, squash=0.06, up=(0, 0, 1))
    for sx in (-1, 1):
        for y in (0.06, L - 0.06):
            feline_leg(o, leg_mat or mat, sx * (a - 0.01), y, rz(y) - rail_w * 0.8, r=r_leg, fwd=(0, 1), drum=0.035)
    if foot_h:
        # footboard: two stiles, a top rail and three panels between struts
        boxz(o, mat, -W / 2, W / 2, -0.01, 0.015, rail - rail_w, rail - rail_w + 0.03)
        for sx in (-1, 1):
            boxz(o, mat, sx * a - 0.022, sx * a + 0.022, -0.012, 0.018, rail - rail_w, foot_h)
        boxz(o, mat, -a, a, -0.012, 0.018, foot_h - 0.04, foot_h)
        boxz(o, foot_panel or mat, -a, a, -0.004, 0.008, rail - 0.01, foot_h - 0.04)
        for sx in (-1 / 3, 1 / 3):
            boxz(o, mat, sx * a - 0.012, sx * a + 0.012, -0.01, 0.016, rail - 0.01, foot_h - 0.04)


# ------------------------------------------------------------------------------------------------ the objects
# ----- On the cow couch (73): bed 80 tilted steeply, chair 82 and stools 78, 81 on and under it, box 79 at its edge
BED80 = dict(L=1.815, W=0.68, H=0.631, rail=0.34, tilt=22.0, Ec=0.80, Nfoot=3.64)


def obj80():
    o = new('obj80', 'Bed 80, white-painted wood, lion legs, footboard; tilted, its foot on the cow couch and its head '
                     'end propped high against the foot of bed 47 on the lion couch (card 80: "obviously not in original position")')
    b = BED80
    zf = bed_top('cow', b['Ec'] + 0.30, b['Nfoot'])
    M = T(b['Ec'], b['Nfoot'], zf) @ Rx(b['tilt']) @ T(0, -0.06, 0)
    o.push(M)
    bed(o, b['L'], b['W'], b['rail'], b['H'], 'gesso_white', web='linen', r_leg=0.024)
    o.pop()
    o.origin = M @ Vector((0, 0.06, 0))
    b['M'] = M
    return o


def on_bed80(y, x=0.0, z=0.0):
    """A point in bed 80's frame: y from its foot, x across, z above its rail-top plane."""
    return BED80['M'] @ T(x, y, BED80['rail'] + z)


def obj82():
    """Chair 82, ebony framework bound with papyrus, its legs braced by papyrus-bound diagonal struts: lying on its
    back on bed 80's foot end, the back along the bed toward its head, the legs pointing south (009, 012).
    Card 82: W 48, seat 50, H 101, depth 50 / 56 (its sketch numbers)."""
    o = new('obj82', 'Chair 82, ebony framework bound and upholstered with papyrus; lying on its back on bed 80')
    W, D, Hs, Hb, rake = 0.48, 0.50, 0.50, 1.01, 5.0
    lx, ly, r = W / 2 - 0.02, D / 2 - 0.02, 0.016
    tz = ly + r + (Hb - Hs) * math.tan(math.radians(rake))
    M = on_bed80(0.13, x=-0.02, z=-0.02) @ T(0, 0, tz) @ Rz(180) @ Rx(90)
    o.push(M)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl(o, 'ebony', (sx * lx, sy * ly, 0.0), (sx * lx, sy * ly, Hs), r, r * 0.9, seg=6)
            ell(o, 'ebony', (sx * lx, sy * ly, 0.0), (r * 1.4, r * 1.4, r * 1.4), seg=6, rings=4)   # knobbed feet
    for z in (0.12, Hs - 0.02):
        for sx in (-1, 1):
            cyl(o, 'ebony', (sx * lx, -ly, z), (sx * lx, ly, z), r * 0.8, seg=5)
        for sy in (-1, 1):
            cyl(o, 'ebony', (-lx, sy * ly, z), (lx, sy * ly, z), r * 0.8, seg=5)
    # papyrus-bound diagonal struts between the legs (009: the lattice)
    for sx in (-1, 1):
        for d in (-1, 1):
            cyl(o, 'reed', (sx * lx, -d * ly, 0.13), (sx * lx, d * ly, Hs - 0.03), 0.008, seg=4)
    for sy in (-1, 1):
        for d in (-1, 1):
            cyl(o, 'reed', (-d * lx, sy * ly, 0.13), (d * lx, sy * ly, Hs - 0.03), 0.008, seg=4)
    boxz(o, 'reed', -lx, lx, -ly, ly, Hs - 0.02, Hs - 0.005)          # papyrus seat sheet with its linen web
    # the back: papyrus sheet on an ebony frame, from the seat's rear rail up to Hb
    o.push(T(0, -ly, Hs) @ Rx(rake))
    boxz(o, 'reed', -lx, lx, -0.012, 0.0, 0, Hb - Hs)
    for sx in (-1, 1):
        cyl(o, 'ebony', (sx * lx, -0.006, 0), (sx * lx, -0.006, Hb - Hs), r * 0.9, seg=5)
    cyl(o, 'ebony', (-lx, -0.006, Hb - Hs), (lx, -0.006, Hb - Hs), r * 0.9, seg=5)
    o.pop()
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj78():
    o = new('obj78', 'Stool 78, wood, dished seat on slats; on the cow couch under bed 80 (card 78, i.G.13)')
    E, N = 0.66, 4.02
    M = T(E, N, bed_top('cow', E, N)) @ Rz(-8)
    o.push(M)
    stool(o, 0.338, 0.345, 0.298, 0.25, 'wood_red', seat_mat='wood_red')
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj81():
    o = new('obj81', 'Stool 81, wood with ivory and ebony slips; upside down on bed 80 (card 81)')
    M = on_bed80(0.78, x=-0.12, z=-0.02) @ Rz(20) @ Rx(180) @ T(0, 0, -0.30)
    o.push(M)
    stool(o, 0.275, 0.32, 0.30, 0.269, 'ebony', seat_mat='ivory')
    o.pop()
    o.origin = M @ Vector((0, 0, 0.30))


def obj79():
    o = new('obj79', 'Rounded box 79, ebony and red wood veneer with ivory; on the near (east) edge of the cow couch, '
                     'rounded side outwards (card 79; 009)')
    E, N = 0.905, 3.92
    M = T(E, N, RAIL_TOP + 0.002) @ Rz(0)
    o.push(M)
    # D-shaped plan: flat back to the west, a half-round front to the east; 42 wide (N), 30 high, 25 deep (009)
    R, d, H = 0.21, 0.25, 0.30
    k = 10
    poly = [(0.0, -R), (0.0, R)] + [(d * math.sin(math.pi * i / k) + 0.0, R * math.cos(math.pi * i / k)) for i in range(1, k)]
    poly = [(0.0, R)] + [(d * math.sin(math.pi * i / k), R * math.cos(math.pi * i / k)) for i in range(1, k)] + [(0.0, -R)]
    prism(o, 'wood_red', poly, 0.02, H - 0.03)
    prism(o, 'ebony', [(x * 1.03 - 0.004, y * 1.03) for x, y in poly], 0.0, 0.02)
    prism(o, 'ebony', [(x * 1.03 - 0.004, y * 1.03) for x, y in poly], H - 0.03, H)
    prism(o, 'ivory', [(x * 1.012 - 0.001, y * 1.012) for x, y in poly], H * 0.45, H * 0.52)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


# ----- On the lion couch (35): ebony bed 47 with staves and bows 48; under it casket 44, box 43, torch-holders 41
BED47 = dict(L=1.845, W=0.90, rail_head=0.50, rail=0.39, foot=0.755, Ec=0.665, Nfoot=5.235)


def obj47():
    o = new('obj47', 'Ebony bed 47, lion legs, footboard with gods in thin gold; on the lion couch, its frame resting on '
                     "the couch's foot panel, head legs on the couch's side rails (card 47; i.G.12; 009, 021)")
    b = BED47
    L = b['L']
    # Solve the tilt: head legs (y = L - 0.06, z = 0) on the lion's side rails (z = 1.01); frame underside at the
    # foot panel (N 5.467 to 5.497, top 1.44) touching it.
    yp = 5.482 - b['Nfoot']
    zp = b['rail'] - 0.045
    best = None
    for k in range(-200, 201):
        th = k * 0.02
        M = Rx(th)
        h = (M @ Vector((0, L - 0.06, 0)))
        p = (M @ Vector((0, yp, zp)))
        # translate so the head paws sit at 1.01
        dz = RAIL_TOP - h.z
        err = abs(p.z + dz - 1.44)
        if best is None or err < best[0]:
            best = (err, th, dz)
    _, th, dz = best
    M = T(b['Ec'], b['Nfoot'], dz) @ Rx(th)
    b['M'], b['tilt'] = M, th
    o.push(M)
    bed(o, L, b['W'], b['rail'], b['foot'], 'ebony', web='reed', head_rise=b['rail_head'] - b['rail'], foot_panel='gilt_dark',
        r_leg=0.028)
    # the footboard's gods in thin sheet gold: two figures in raised gilt on the panel's face
    for sx in (-0.5, 0.5):
        boxz(o, 'gilt', sx * 0.3 - 0.05, sx * 0.3 + 0.05, -0.008, -0.004, b['rail'] + 0.03, b['foot'] - 0.07)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def on_bed47(y, x=0.0, z=0.0):
    b = BED47
    L = b['L']
    zr = b['rail'] + (b['rail_head'] - b['rail']) * (y / L) ** 2
    return b['M'] @ T(x, y, zr + z)


def obj48():
    """Staves and bows 48 laid criss-cross on bed 47: four staves with captive figures as crooks (a-d), three tied
    together near the lower end; a straight stick with a gilt top (e); a double compound bow, bandaged (f); more
    bows. Card 48 gives no lengths: staves 1.1 to 1.3 m, bows 1.2 m (guess, from their span on the bed in 021)."""
    o = new('obj48', 'Staves and bows 48, criss-cross on bed 47 (card 48; 021, 022)')
    o.push(on_bed47(0.0, z=0.0))
    o.pop()
    items = [  # (y0, x0, y1, x1, radius, kind)
        (0.25, -0.30, 1.55, -0.12, 0.012, 'staff'), (0.30, -0.22, 1.50, -0.05, 0.012, 'staff'),
        (0.35, -0.10, 1.55, 0.06, 0.012, 'staff'), (0.20, 0.05, 1.45, 0.30, 0.013, 'staff'),
        (0.40, 0.28, 1.65, 0.02, 0.010, 'gilt'), (0.15, 0.20, 1.40, -0.30, 0.011, 'bow'),
        (0.50, -0.32, 1.70, 0.20, 0.010, 'bow'), (0.60, 0.33, 1.60, 0.30, 0.009, 'stick'),
    ]
    for i, (y0, x0, y1, x1, r, kind) in enumerate(items):
        lift = 0.012 + 0.018 * (i % 4)
        p0 = on_bed47(y0, x0, lift).to_translation()
        p1 = on_bed47(y1, x1, lift + 0.01 * (i % 2)).to_translation()
        if kind == 'bow':
            mid = (p0 + p1) / 2 + Vector((0.06 if i % 2 else -0.06, 0, 0.0))
            pts = [p0, (p0 + mid) / 2 + Vector((0.01, 0, 0)), mid, (mid + p1) / 2 + Vector((0.01, 0, 0)), p1]
            tube(o, 'wood_red', pts, lambda t, r=r: r * (0.6 + 0.6 * math.sin(math.pi * t)), seg=5)
            for t in (0.35, 0.5, 0.65):    # the bandaging
                q = p0.lerp(p1, t) + (mid - (p0 + p1) / 2) * math.sin(math.pi * t)
                d = (p1 - p0).normalized() * 0.03
                cyl(o, 'linen', q - d, q + d, r * 1.6, seg=5)
        else:
            mat = 'ebony' if kind in ('staff', 'stick') else 'wood_red'
            tube(o, mat, [p0, p1], r, seg=5)
            if kind == 'staff':      # the crook end, a captive figure (simplified to the bent crook and a gilt head)
                d = (p1 - p0).normalized()
                q = p1 + d * 0.05 + Vector((0, 0, 0.04))
                tube(o, mat, [p1, p1 + d * 0.04 + Vector((0, 0, 0.02)), q], r, seg=5)
                ell(o, 'gilt', q, (0.02, 0.02, 0.028), seg=6, rings=4)
            if kind == 'gilt':
                d = (p1 - p0).normalized()
                cyl(o, 'gilt', p1, p1 + d * 0.12, r * 1.3, r * 1.1, seg=6)
    # the strip of cloth binding three staves near their lower ends
    q = on_bed47(0.45, -0.15, 0.04).to_translation()
    cyl(o, 'linen', q - Vector((0.13, 0, 0)), q + Vector((0.13, 0, 0)), 0.03, seg=6)
    o.origin = on_bed47(0.9, 0, 0).to_translation()


def obj44():
    """Casket 44: gilt, with inlaid faience panels; 48.8 x 33.9 x 32.6 incl. cornice and legs, bottom 8.3 above the
    floor; lid askew (card 44). On the lion couch under bed 47, its long side to the east: 009 and 020 agree on its
    east face at E 1.0, N 5.75-6.25 (48.8 cm wide in both)."""
    o = new('obj44', 'Casket 44, gilt and inlaid with faience; under bed 47 on the lion couch, lid askew')
    E, N = 0.83, 6.00
    M = T(E, N, rest_z('lion', E, N, 0.244, 0.17, 84)) @ Rz(84)
    o.push(M)
    L, W, H, z0 = 0.488, 0.339, 0.326, 0.083
    Hb = H - 0.035                       # box body to the cornice; the lid is 3.5 cm
    framed_box(o, W - 0.02, L - 0.02, Hb, legs=z0, post=0.03, frame='gilt', panel='objects_west_frieze', top=False)
    # cornice
    boxz(o, 'gilt', -L / 2, L / 2, -W / 2, W / 2, Hb - 0.02, Hb)
    o.pop()
    # lid, askew: slid 7 cm east and turned 14 deg
    o.push(M @ T(0.04, 0.05, Hb) @ Rz(14) @ Ry(-3))
    boxz(o, 'gilt', -L / 2 + 0.005, L / 2 - 0.005, -W / 2 + 0.005, W / 2 - 0.005, 0.0, 0.03)
    boxz(o, 'faience_blue', -L / 2 + 0.03, L / 2 - 0.03, -W / 2 + 0.03, W / 2 - 0.03, 0.03, 0.036)
    knob(o, 'gilt', (0.12, 0, 0.036), (0, 0, 1), r=0.02, proj=0.015)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj43():
    o = new('obj43', 'Box 43, ivory, ebony and red wood, metal feet 2 cm, lid missing (card 43); behind casket 44')
    E, N = 0.50, 6.12
    M = T(E, N, rest_z('lion', E, N, 0.165, 0.15, 4)) @ Rz(4)
    o.push(M)
    framed_box(o, 0.295, 0.33, 0.17, legs=0.02, post=0.02, frame='ebony', panel='wood_red', foot='bronze', top=False,
               band='objects_west_inlay')
    knob(o, 'ivory', (0.1475, 0, 0.10), (1, 0, 0), r=0.019, proj=0.005)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj41():
    """Torch-holders 41a-d: an ankh of bronze with gilt details whose arms hold the torch, on a black wooden base
    29 x 16 (i.G.13). Ankh 20 cm high, base 5 cm: scaled against casket 44 in 022 (no card sizes). 41a still holds
    its torch of twisted linen (022)."""
    o = new('obj41', 'Torch-holders 41a-d, bronze ankhs on black bases, one with its twisted linen torch; on the lion '
                     'couch under bed 47 (i.G.13; 022)')
    spots = [(0.79, 6.40, 87, True), (1.00, 6.45, 84, False), (0.60, 6.36, 88, False), (0.40, 5.86, 80, False)]
    for E, N, yaw, torch in spots:
        M = T(E, N, rest_z('lion', E, N, 0.08, 0.115, yaw)) @ Rz(yaw)
        o.push(M)
        boxz(o, 'resin_black', -0.08, 0.08, -0.115, 0.115, 0, 0.05)
        cyl(o, 'bronze', (0, 0, 0.05), (0, 0, 0.17), 0.011, 0.009, seg=6)
        tube(o, 'bronze', [(0, 0, 0.17)] + [(0, 0.035 * math.sin(2 * math.pi * k / 8), 0.205 + 0.035 * math.cos(math.pi + 2 * math.pi * k / 8) + 0.0)
                                            for k in range(9)], 0.007, seg=5, cap=False)
        cyl(o, 'bronze', (0, -0.05, 0.16), (0, 0.05, 0.16), 0.008, seg=5)
        cyl(o, 'gilt', (0, -0.06, 0.16), (0, -0.05, 0.16), 0.01, seg=5)
        if torch:
            tube(o, 'linen', [(0, 0.045, 0.10), (0.0, 0.05, 0.22), (0.005, 0.05, 0.33)], lambda t: 0.012 - 0.004 * t, seg=6)
        o.pop()
    o.origin = Vector((0.79, 6.40, bed_top('lion', 0.79, 6.40)))


# ----- Under the lion couch: chest 32 with stand 33, shrines 37 and 38, child's chair 39 on box 40
def obj32():
    """Chest 32: ebony frame, ivory and ebony check bands, red wood panels, gabled lid, ivory knob on the east end;
    83 x 60.5 x 63.5 with lid (card 32). i.G.15: N 6.456-7.02, E 0.16-0.98, long axis E-W, knob end to the door."""
    o = new('obj32', 'Chest 32, ebony, ivory and red wood, gabled lid; under the lion couch, knob end east (card 32; i.G.15; 020)')
    E, N = 0.60, 6.665
    M = T(E, N, 0) @ Rz(90)               # local y (length 83) along E, knob end at local +y = east
    o.push(M)
    L, W, H = 0.83, 0.605, 0.635
    Hb = 0.50
    framed_box(o, L, W, Hb, legs=0.05, post=0.035, frame='ebony', panel='wood_red', band='objects_west_inlay', top=False)
    gable_lid(o, 'ebony', L, W, Hb, H - Hb, over=0.012)
    # the lid's ends painted with the frieze
    for sy in (-1, 1):
        prism(o, 'objects_west_frieze', [(-W / 2 + 0.03, Hb + 0.012), (W / 2 - 0.03, Hb + 0.012), (0, Hb + 0.1)],
              sy * (L / 2 + 0.012) - 0.001 * (sy < 0), sy * (L / 2 + 0.012) + 0.001 * (sy > 0) + 0.002 * sy, axis='y')
    knob(o, 'ivory', (0, L / 2, 0.30), (0, 1, 0), r=0.035, proj=0.02)
    knob(o, 'ivory', (0, L / 2 + 0.01, Hb + 0.05), (0, 1, 0), r=0.02, proj=0.012)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))
    return M


def obj33(M32):
    """Stand 33 on the lid of chest 32 (card: L 36.2, heights to 25.3, "seat recessed 2 mm"): a low seat-like
    stand with a rail at the back (020); yellow-painted. Its legs stand on the lid's slopes either side of the ridge."""
    o = new('obj33', "Stand 33, yellow-painted wood; on chest 32's lid (card 33; i.G.15; 020)")
    E, N = 0.581, 6.652
    M = T(E, N, 0.598)
    o.push(M)
    L, W = 0.362, 0.26
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxz(o, 'objects_west_yellow', sx * (L / 2 - 0.02) - 0.01, sx * (L / 2 - 0.02) + 0.01,
                 sy * (W / 2 - 0.02) - 0.01, sy * (W / 2 - 0.02) + 0.01, 0.0, 0.235)
    boxz(o, 'objects_west_yellow', -L / 2, L / 2, -W / 2, W / 2, 0.235, 0.253)
    boxz(o, 'objects_west_yellow', -L / 2, L / 2, W / 2 - 0.02, W / 2, 0.253, 0.253 + 0.07)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def shrine(o, name, W, D, H, Hmin, sled, open_door):
    """A black resin shrine (per-wer) on a sled: walls, a cavetto cornice and a roof falling to the back; double
    doors on the east face. Local: x across (W, along N), y depth (D, front = +y = east). W is the card's overall
    width, over the cornice and roof."""
    sl, sw, st = sled
    W = W - 0.04
    # sled runners with up-curved fronts, and cross bars
    for sx in (-1, 1):
        pts = [(sx * (sw / 2 - 0.02), -sl / 2, st / 2), (sx * (sw / 2 - 0.02), sl / 2 - 0.06, st / 2),
               (sx * (sw / 2 - 0.02), sl / 2 - 0.01, st / 2 + 0.03)]
        tube(o, 'resin_black', pts, st / 2, seg=4)
    for y in (-sl / 2 + 0.06, 0, sl / 2 - 0.12):
        boxz(o, 'resin_black', -sw / 2 + 0.02, sw / 2 - 0.02, y - 0.02, y + 0.02, st * 0.6, st)
    z0 = st
    hw = H - z0
    hb = Hmin - z0
    boxz(o, 'resin_black', -W / 2, W / 2, -D / 2, D / 2, z0, z0 + hb - 0.06)
    # cornice (gorge) and roof, the roof falling from front to back by H - Hmin
    boxz(o, 'resin_black', -W / 2 - 0.012, W / 2 + 0.012, -D / 2 - 0.012, D / 2 + 0.012, z0 + hb - 0.06, z0 + hb - 0.04)
    prism(o, 'resin_black', [(-D / 2 - 0.02, z0 + hb - 0.04), (D / 2 + 0.02, z0 + hb - 0.04), (D / 2 + 0.02, z0 + hw),
                             (-D / 2 - 0.02, z0 + hb)], -W / 2 - 0.02, W / 2 + 0.02, axis='x')
    # door frame and doors on the front (+y) face
    dw, dh = W - 0.05, hb - 0.12
    boxz(o, 'gilt_dark', -dw / 2 - 0.006, dw / 2 + 0.006, D / 2, D / 2 + 0.004, z0 + 0.04, z0 + 0.06 + dh)
    if open_door:
        # the doorway dark, one leaf swung open; the gilt snake standard inside peeps out
        boxz(o, 'resin_black', -dw / 2, dw / 2, D / 2 - 0.004, D / 2 + 0.006, z0 + 0.05, z0 + 0.05 + dh)
        o.push(T(dw / 2, D / 2 + 0.006, z0 + 0.05) @ Rz(-100))
        boxz(o, 'resin_black', -dw / 2, 0, 0, 0.012, 0, dh)
        o.pop()
        cyl(o, 'gilt', (0, D / 2 - 0.08, z0 + 0.06), (0, D / 2 - 0.08, z0 + dh * 0.7), 0.008, seg=5)
        tube(o, 'gilt', [(0, D / 2 - 0.08, z0 + dh * 0.7), (0, D / 2 - 0.05, z0 + dh * 0.78), (0, D / 2 - 0.02, z0 + dh * 0.8)],
             0.012, seg=6)
    else:
        for sx in (-1, 1):
            boxz(o, 'resin_black', sx * 0.002 if sx > 0 else -dw / 2, dw / 2 if sx > 0 else -0.002, D / 2 + 0.004, D / 2 + 0.012,
                 z0 + 0.05, z0 + 0.05 + dh)
        ell(o, 'gilt', (0, D / 2 + 0.016, z0 + 0.05 + dh * 0.5), (0.008, 0.006, 0.008), seg=6, rings=3)


def obj37():
    o = new('obj37', 'Black shrine-shaped box 37 on a sled, door facing east, open, the gilt snake inside (card 37; i.G.15; 020)')
    M = T(0.615, 6.207, 0) @ Rz(-90)
    o.push(M)
    shrine(o, 'obj37', 0.318, 0.65, 0.81, 0.79, (0.82, 0.29, 0.056), True)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj38():
    o = new('obj38', 'Black shrine-shaped box 38 on a sled, doors closed, facing east (card 38; i.G.15; 020)')
    M = T(0.62, 5.894, 0) @ Rz(-90)
    o.push(M)
    shrine(o, 'obj38', 0.225, 0.62, 0.85, 0.83, (0.85, 0.285, 0.033), False)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj39():
    """Child's chair 39, solid ebony with ivory: H 71, D 39, W 37 (card). Legs where i.G.15 draws them (E 0.67-0.95,
    N 5.42-5.81). The card's "front legs 9 cms higher than hind legs": they stand on the pedestal's south rail, so it
    faces south. 020 looks as if it faces east; that does not fit between the couch's rails, its south-east leg and
    shrine 38 (spec, Unknowns). Its back is set upright (rake guessed) so it clears shrine 38."""
    o = new('obj39', "Child's chair 39, ebony and ivory, facing south, front legs up on the pedestal's south rail, over box 40 (card 39; i.G.15)")
    D, r = 0.39, 0.014
    ly = D / 2 - r * 1.3
    th = math.degrees(math.asin(0.09 / (2 * ly)))
    # rear legs on the floor at N 5.69, front legs (south) up on the pedestal's south rail (top 0.09, N 5.35-5.50)
    M = T(0.795, 5.69, 0) @ Rz(180) @ Rx(th) @ T(0, ly, 0)
    o.push(M)
    chair(o, 0.37, D, 0.30, 0.71, 'ebony', 'ebony', back_mat='objects_west_stripes', back_rake=-th - 8, r=r)
    o.pop()
    o.origin = M @ Vector((0, -ly, 0))


def obj40():
    o = new('obj40', 'Painted calcite box 40 under chair 39, its lid away (card 40; i.G.15)')
    M = T(0.795, 5.597, 0) @ Rz(90)
    o.push(M)
    L, W, H = 0.33, 0.174, 0.188
    boxz(o, 'calcite', -W / 2, W / 2, -L / 2, L / 2, 0, 0.012)
    for sx in (-1, 1):
        boxz(o, 'calcite', sx * W / 2 - 0.006 * (sx + 1), sx * W / 2 - 0.006 * (sx - 1), -L / 2, L / 2, 0, H)
    for sy in (-1, 1):
        boxz(o, 'calcite', -W / 2, W / 2, sy * L / 2 - 0.008 * (sy + 1), sy * L / 2 - 0.008 * (sy - 1), 0, H)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


# ----- In front of the lion couch: long hinged box 50
def obj50():
    """Hinged box 50: L 136, W 36, H 49 overall, legs 18.8 (card); ebony frame with white panels, on a red lattice
    stand; lying N-S, knobs on the west side, djed signs on the east; "not square with other objects". 009 gives the
    south end at N 5.16 and a skew of 3 deg; E kept clear of the lion couch's pedestal (east edge 1.28)."""
    o = new('obj50', 'Long hinged box 50, ebony and white on a red lattice stand; in front of the lion couch (card 50; 009)')
    L, W, H, legs = 1.36, 0.36, 0.49, 0.188
    yaw = 3.0
    M = T(1.29 + W / 2 + 0.01, 5.16 + L / 2, 0) @ Rz(-yaw)
    o.push(M)
    # lattice stand: legs, top and bottom rails, red diagonal lattice on the long sides
    for sx in (-1, 1):
        for sy in (-1, 0, 1):
            boxz(o, 'ebony', sx * W / 2 - 0.02 * (sx + 1) / 2 - 0.0, sx * W / 2 + 0.02 * (1 - sx) / 2,
                 sy * (L / 2 - 0.02) - 0.015, sy * (L / 2 - 0.02) + 0.015, 0, legs)
        boxz(o, 'red', sx * W / 2 - 0.016 * (sx + 1) / 2, sx * W / 2 + 0.016 * (1 - sx) / 2, -L / 2, L / 2, 0.02, 0.04)
        for k in range(8):
            y0 = -L / 2 + 0.04 + k * (L - 0.08) / 8
            y1 = y0 + (L - 0.08) / 8
            for a, b in ((y0, y1), (y1, y0)):
                tube(o, 'red', [(sx * (W / 2 - 0.008), a, 0.045), (sx * (W / 2 - 0.008), b, legs - 0.01)], 0.006, seg=4)
    for sy in (-1, 1):
        boxz(o, 'red', -W / 2, W / 2, sy * L / 2 - 0.016 * (sy + 1) / 2, sy * L / 2 + 0.016 * (1 - sy) / 2, 0.02, 0.04)
    o.push(T(0, 0, legs))
    framed_box(o, L, W, H - legs - 0.03, post=0.03, frame='ebony', panel='gesso_white', top=False)
    # the hinged lid, panelled
    boxz(o, 'ebony', -W / 2 - 0.005, W / 2 + 0.005, -L / 2 - 0.005, L / 2 + 0.005, H - legs - 0.03, H - legs - 0.012)
    boxz(o, 'gesso_white', -W / 2 + 0.03, W / 2 - 0.03, -L / 2 + 0.03, L / 2 - 0.03, H - legs - 0.012, H - legs - 0.006)
    boxz(o, 'ebony', -W / 2 + 0.03, W / 2 - 0.03, -0.015, 0.015, H - legs - 0.012, H - legs - 0.004)
    # the djed signs on the east side, knobs on the west
    for y in (-0.45, -0.15, 0.15, 0.45):
        boxz(o, 'ebony', W / 2, W / 2 + 0.004, y - 0.03, y + 0.03, 0.06, 0.20)
    for y in (-0.4, 0.4):
        knob(o, 'ebony', (-W / 2, y, 0.15), (-1, 0, 0), r=0.02, proj=0.015)
        knob(o, 'ebony', (-W / 2 - 0.005, y, H - legs - 0.02), (-1, 0, 0), r=0.018, proj=0.012)
    o.pop()
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


# ----- Between the lion and cow couches: carved calcite vases 57-61, box 56, jar 55
def openwork(o, mat, x0, x1, zb, zt, y=0.0, arches=3, r=0.006, seg=4):
    """Openwork side ornament of a calcite vase: papyrus and lily stems rising from a base bar and arching out,
    in the plane y; spans x0 (at the vase) to x1 (outer edge), zb to zt."""
    boxz(o, mat, min(x0, x1), max(x0, x1), y - r, y + r, zb, zb + 2 * r)
    for k in range(arches):
        f = (k + 1) / arches
        xa = x0 + (x1 - x0) * f
        h = zt - (zt - zb) * 0.25 * (1 - f) - zb
        pts = [(xa, y, zb), (xa, y, zb + h * 0.75), (xa - (x1 - x0) * 0.25, y, zb + h * 0.95),
               (xa - (x1 - x0) * 0.5 / arches, y, zb + h)]
        tube(o, mat, pts, r, seg=seg)
        ell(o, mat, (xa, y, zb + h * 0.8), (r * 2.4, r * 1.2, r * 3.5), seg=seg, rings=3)


def vase_body(o, H, D, neck=0.45, foot=0.35, lip=0.55, seg=14, c=(0, 0, 0)):
    """A calcite vase by its card height H and width D: foot, swelling body, a neck and a flaring lip."""
    R = D / 2
    prof = [(0.0, 0.0), (R * foot, 0.0), (R * foot * 0.8, 0.03 * H / 0.36), (R * 0.75, 0.18 * H), (R, 0.38 * H), (R * 0.85, 0.55 * H),
            (R * neck, 0.70 * H), (R * neck * 0.9, 0.88 * H), (R * lip, 0.97 * H), (R * lip, H), (0.0, H)]
    lathe(o, 'calcite', prof, seg=seg, c=c)


def table_stand(o, mat, W, Dp, H, spread=None, r=0.012, lattice=True):
    """A small trellis table: four legs, a top W x Dp at H, stretchers and X bracing (025)."""
    s = spread or W
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl(o, mat, (sx * s / 2, sy * Dp / 2, 0), (sx * (W / 2 - r), sy * (Dp / 2 - r), H - 0.02), r, r * 0.8, seg=4)
    boxz(o, mat, -W / 2, W / 2, -Dp / 2, Dp / 2, H - 0.02, H)
    if lattice:
        for sy in (-1, 1):
            cyl(o, mat, (-s / 2, sy * Dp / 2, 0.03), (s / 2 * 0.9, sy * Dp / 2, H - 0.03), r * 0.5, seg=4)
            cyl(o, mat, (s / 2, sy * Dp / 2, 0.03), (-s / 2 * 0.9, sy * Dp / 2, H - 0.03), r * 0.5, seg=4)


VASES = {
    # name: (E, N, total H, vase H, vase W, stand H, stand kind, ornament)   cards 57-61; plan i.G.11; 025
    'obj57': (0.68, 5.245, 0.529, 0.362, 0.27, 0.167, 'trellis', 'handles'),
    'obj58': (0.341, 5.27, 0.655, 0.355, 0.304, 0.30, 'table', 'wings'),
    'obj60': (0.29, 5.02, 0.502, 0.31, 0.32, 0.19, 'base', 'wings'),
    'obj61': (0.165, 5.135, 0.61, 0.365, 0.255, 0.24, 'base', 'wings'),
}


def objvase(name):
    E, N, Ht, Hv, Wv, Hs, kind, orn = VASES[name]
    num = name[3:]
    what = {'57': 'Calcite unguent vase 57 on its trellis table stand', '58': 'Calcite unguent vase 58 with openwork '
            'lily and papyrus wings, on its table-stand', '60': 'Calcite unguent vase 60 in an openwork frame, on its '
            'ornamental stand', '61': 'Calcite unguent vase 61 in an openwork frame, on its ornamental stand'}[num]
    o = new(name, what + f' (card {num}; i.G.11; 025)')
    M = T(E, N, 0)                    # openwork spreads along E: 025, looking north, sees the frames face-on
    o.push(M)
    if kind == 'trellis':
        table_stand(o, 'calcite', 0.277, 0.17, Hs, r=0.014)
    elif kind == 'table':
        table_stand(o, 'calcite', 0.275, 0.115, Hs, spread=0.225, r=0.013)
    else:
        # an ornamental stand: a calcite plinth with an openwork band
        lathe(o, 'calcite', [(0.0, 0.0), (0.074, 0.0), (0.074, 0.03), (0.05, 0.05), (0.045, Hs - 0.04), (0.07, Hs - 0.02),
                             (0.07, Hs), (0.0, Hs)], seg=12)
    body_h = Hv * (0.82 if orn != 'handles' else 0.9)
    bw = 0.17 if orn == 'wings' else Wv * 0.72
    vase_body(o, body_h, bw, c=(0, 0, Hs))
    if orn == 'handles':
        for sx in (-1, 1):
            tube(o, 'calcite', [(sx * bw * 0.35, 0, Hs + body_h * 0.85), (sx * Wv / 2, 0, Hs + body_h * 0.8),
                                (sx * Wv / 2, 0, Hs + body_h * 0.45), (sx * bw * 0.45, 0, Hs + body_h * 0.3)], 0.01, seg=5)
        # a lid on top
        lathe(o, 'calcite', [(0.0, 0.0), (bw * 0.3, 0.0), (bw * 0.28, 0.02), (0.0, 0.04)], seg=10, c=(0, 0, Hs + body_h))
    else:
        for sx in (-1, 1):
            openwork(o, 'calcite', sx * bw * 0.4, sx * Wv / 2, Hs + 0.01, Hs + Hv, arches=3)
        if name == 'obj58':
            # the lotus petals round 58's body and its stem foot: a lid-like cap and a tall neck
            lathe(o, 'calcite', [(0.0, 0.0), (0.03, 0.0), (0.03, 0.04), (0.0, 0.05)], seg=8, c=(0, 0, Hs + body_h))
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj59():
    o = new('obj59', 'Calcite bast vase 59, no lid: H 36.9, lip 28.1, foot 21 (card 59; i.G.11)')
    M = T(0.59, 5.01, 0)
    o.push(M)
    lathe(o, 'calcite', [(0.0, 0.0), (0.105, 0.0), (0.10, 0.02), (0.085, 0.06), (0.11, 0.17), (0.105, 0.26), (0.075, 0.31),
                         (0.08, 0.34), (0.1405, 0.36), (0.14, 0.369), (0.07, 0.369), (0.07, 0.32), (0.0, 0.32)], seg=14)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj56():
    """Box 56, ebony and red wood with ivory, on legs: 32.5 x 27.0 (i.G.18), body 19.5 high, 45.1 overall (card 56);
    between the couches in front of the vases, turned 11 deg (i.G.18)."""
    o = new('obj56', 'Box 56, ebony and red wood on legs; between the lion and cow couches (card 56; i.G.18; 020)')
    M = T(1.0, 5.155, 0) @ Rz(101)
    o.push(M)
    L, W, H, legs = 0.325, 0.27, 0.451, 0.235
    framed_box(o, W, L, H - 0.02, legs=legs, post=0.022, frame='ebony', panel='wood_red', band='objects_west_inlay', top=False)
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxz(o, 'ebony', sx * (L / 2 - 0.011) - 0.011, sx * (L / 2 - 0.011) + 0.011, -0.0 + sy * (W / 2 - 0.011) - 0.011,
                 sy * (W / 2 - 0.011) + 0.011, 0.06, 0.08)
    boxz(o, 'ebony', -L / 2 - 0.004, L / 2 + 0.004, -W / 2 - 0.004, W / 2 + 0.004, H - 0.02, H)
    knob(o, 'ivory', (0, -W / 2, H - 0.1), (0, -1, 0), r=0.018, proj=0.01)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj55():
    o = new('obj55', 'Cylindrical calcite jar 55, H 19.7, 15 across; by the cow couch\'s north-east leg (card 55; i.G.18)')
    M = T(1.22, 5.129, 0)
    o.push(M)
    lathe(o, 'calcite', [(0.0, 0.0), (0.07, 0.0), (0.072, 0.01), (0.07, 0.17), (0.075, 0.185), (0.075, 0.197), (0.0, 0.197)], seg=14)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


# ----- In front of the cow couch: stool 83, box 68, stool 66, box 54 with collar 53
def obj83():
    """Stool 83, ebony and ivory, seat imitating leopard skin: top 46.5 x 30, base 40 x 31.5, H 34.5 (card).
    A rigid stool in the form of a folding stool: crossed legs ending in duck heads set into floor bars that run
    along its length (N), the seat dished along its length. Plan i.G.11: N 2.64-3.10, E 1.37-1.69."""
    o = new('obj83', 'Stool 83, ebony and ivory with a seat imitating leopard skin; in front of the hippo couch (card 83; 009, 011)')
    M = T(1.53, 2.87, 0) @ Rz(0)
    o.push(M)
    Lt, Wt, Lb, Wb, H = 0.465, 0.30, 0.40, 0.315, 0.345
    for sx in (-1, 1):
        x = sx * (Wb / 2 - 0.015)
        boxz(o, 'ebony', x - 0.015, x + 0.015, -Lb / 2, Lb / 2, 0, 0.03)                       # floor bar
        for d in (-1, 1):
            tube(o, 'ebony', [(x, d * Lb / 2 * 0.8, 0.03), (x, 0, H * 0.5), (x, -d * Lt / 2 * 0.78, H - 0.04)], 0.012, seg=5)
            ell(o, 'ivory', (x, d * Lb / 2 * 0.83, 0.04), (0.012, 0.03, 0.014), seg=5, rings=3)   # duck heads
        cyl(o, 'ivory', (x - 0.012, 0, H * 0.5), (x + 0.012, 0, H * 0.5), 0.012, seg=6)
    # the dished seat, ends up, imitating a leopard skin
    n = 8
    rows = []
    for k in range(n + 1):
        y = -Lt / 2 + Lt * k / n
        z = H - 0.065 + 0.065 * (2 * k / n - 1) ** 2
        rows.append(y)
    verts, faces = [], []
    for k, y in enumerate(rows):
        z = H - 0.065 + 0.065 * (2 * k / n - 1) ** 2
        verts += [(-Wt / 2, y, z), (Wt / 2, y, z), (Wt / 2, y, z - 0.02), (-Wt / 2, y, z - 0.02)]
    for k in range(n):
        a = 4 * k
        for i in range(4):
            j = (i + 1) % 4
            faces.append([a + i, a + j, a + 4 + j, a + 4 + i][::-1] if i in (0, 2) else [a + i, a + j, a + 4 + j, a + 4 + i])
    faces.append([0, 1, 2, 3])
    faces.append([4 * n + 3, 4 * n + 2, 4 * n + 1, 4 * n])
    o.add('leopard', verts, faces)
    for sx in (-1, 1):
        tube(o, 'ebony', [(sx * Wt / 2, rows[k], H - 0.065 + 0.065 * (2 * k / n - 1) ** 2 - 0.012) for k in range(n + 1)], 0.014, seg=5)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj68():
    """Box 68, white-painted wood: 30 long (the face to the door, with the knob), 24 deep, 31 high to the top of its
    curved lid ends (card 68: side 30, end 24, corner posts 2.2, knob 4; height from 009, scaled by the 30 cm face).
    009 puts its face at N 3.235-3.535; set against the cow couch's pedestal (E 1.36), knob side east."""
    o = new('obj68', 'Box 68, white-painted wood, knob to the door; in front of the cow couch (card 68; 009, 012)')
    M = T(1.36 + 0.12 + 0.002, 3.385, 0) @ Rz(0)
    o.push(M)
    L, W, H = 0.30, 0.24, 0.26
    framed_box(o, L, W, H, legs=0.02, post=0.022, frame='gesso_white', panel='gesso_white', top=False)
    # curved pieces above the ends to take the lid, and the lid
    for sy in (-1, 1):
        prism(o, 'gesso_white', [(-W / 2, H), (W / 2, H), (W / 2, H + 0.02), (0, H + 0.05), (-W / 2, H + 0.02)],
              sy * L / 2 - 0.012 * (sy + 1) / 2, sy * L / 2 + 0.012 * (1 - sy) / 2, axis='y')
    vault_lid(o, 'gesso_white', L - 0.03, W, H - 0.005, 0.045, seg=6, over=0.0)
    knob(o, 'gesso_white', (W / 2, 0, H * 0.55), (1, 0, 0), r=0.02, proj=0.01)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj66():
    """Stool 66, wood and papyrus: L 50 at the bottom, 45 at the top; W 44 / 41; H 38 at the ends, 30 in the middle
    (card). Its legs and struts are sticks bound with papyrus; seat of papyrus. 009: N 3.92-4.40."""
    o = new('obj66', 'Stool 66, wood and papyrus; in front of the cow couch, before the food boxes (card 66; 009, 029)')
    M = T(1.36 + 0.25 + 0.012, 4.16, 0) @ Rz(90)
    o.push(M)
    Lb, Lt, Wb, Wt, H, Hc = 0.50, 0.45, 0.44, 0.41, 0.38, 0.30
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube(o, 'reed', [(sx * Wb / 2, sy * Lb / 2, 0), (sx * Wt / 2, sy * Lt / 2, H)], 0.014, seg=5)
    for z in (0.08, 0.2):
        for sx in (-1, 1):
            w = Wb + (Wt - Wb) * z / H
            l = Lb + (Lt - Lb) * z / H
            tube(o, 'reed', [(sx * w / 2, -l / 2, z), (sx * w / 2, l / 2, z)], 0.009, seg=4)
        for sy in (-1, 1):
            w = Wb + (Wt - Wb) * z / H
            l = Lb + (Lt - Lb) * z / H
            tube(o, 'reed', [(-w / 2, sy * l / 2, z), (w / 2, sy * l / 2, z)], 0.009, seg=4)
    for sx in (-1, 1):
        for d in (-1, 1):
            tube(o, 'reed', [(sx * Wb / 2 * 0.98, d * Lb / 2 * 0.95, 0.08), (sx * Wb / 2 * 0.95, -d * Lb * 0.1, 0.2)], 0.007, seg=4)
    n = 6
    for sx in (-1, 1):
        tube(o, 'reed', [(sx * Wt / 2, -Lt / 2 + Lt * k / n, Hc + (H - Hc) * (2 * k / n - 1) ** 2) for k in range(n + 1)], 0.016, seg=5)
    for sy in (-1, 1):
        tube(o, 'reed', [(-Wt / 2, sy * Lt / 2, H), (Wt / 2, sy * Lt / 2, H)], 0.016, seg=5)
    pts = [(0, -Lt / 2 + Lt * k / n, Hc + (H - Hc) * (2 * k / n - 1) ** 2 - 0.004) for k in range(n + 1)]
    tube(o, 'reed', pts, Wt / 2 - 0.01, seg=4, squash=0.04, up=(0, 0, 1))
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj54():
    """Box 54, ebony and red-painted wood: L 55.5, W 39, H 39 overall; frame 3 wide, wood 1 thick, knobs 5 (box)
    and 5.5 (lid), feet 10 below the box (card). Running N-S, knob end north. 009: N 4.42-4.97; its back set
    against the cow couch (see spec, Unknowns)."""
    o = new('obj54', 'Box 54, ebony and red-painted wood, knob end north; in front of the cow couch (card 54; 009)')
    W = 0.39
    M = T(1.362 + W / 2, 4.695, 0)
    o.push(M)
    L, H, legs = 0.555, 0.39, 0.10
    framed_box(o, L, W, H - 0.02, legs=legs, post=0.03, frame='ebony', panel='red', top=False)
    boxz(o, 'ebony', -W / 2 - 0.005, W / 2 + 0.005, -L / 2 - 0.005, L / 2 + 0.005, H - 0.02, H)
    knob(o, 'ebony', (0, L / 2, legs + 0.12), (0, 1, 0), r=0.025, proj=0.015)
    knob(o, 'ebony', (0, L / 2 + 0.005, H - 0.012), (0, 1, 0), r=0.0275, proj=0.015)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))
    return M


def obj53(M54):
    """Collar 53 of coloured glaze beads and amulets with its pads, lying on box 54's lid under decayed cloth (card 53;
    009). Collar size not on the card: a broad collar about 30 cm across (guess)."""
    o = new('obj53', "Glazed bead collar 53 and its pads, with decayed cloth, on box 54's lid (card 53; 009)")
    o.push(M54 @ T(0.0, 0.02, 0.394))
    k = 12
    R0, R1 = 0.07, 0.15
    verts, faces = [], []
    for i in range(k + 1):
        a = math.pi * 1.1 * i / k - 0.05
        for R in (R0, R1):
            verts.append((R * math.cos(a), R * math.sin(a) - 0.05, 0.004 + 0.004 * math.sin(3 * a)))
    for i in range(k):
        faces.append([2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2])
    o.add('faience_blue', verts, faces)
    o.add('faience_blue', [(x, y, z - 0.003) for x, y, z in verts], [f[::-1] for f in faces])
    for (x, y) in ((-0.12, 0.12), (0.1, 0.16)):
        ell(o, 'linen', (x, y, 0.012), (0.06, 0.04, 0.014), seg=6, rings=3)
    ell(o, 'linen', (0.02, -0.12, 0.01), (0.09, 0.05, 0.012), seg=6, rings=3)
    o.pop()
    o.origin = M54 @ Vector((0, 0, 0.39))


# ----- Between the cow and hippo couches: chair 87 lying on its side, footstool 88 on it
def obj87():
    """Carved cedar chair 87: H 96, W 47.5, D 51 (card); lying on its side between the cow and hippo couches, legs
    pointing east, back toward the west wall (i.G.11 red outline N 2.64-3.24, E 0.02-0.93; 011). Its lower side
    rests across the two pedestals' end rails (9 cm up), which the 51 cm depth just spans."""
    o = new('obj87', 'Carved cedar chair 87, lying on its side between the cow and hippo couches (card 87; i.G.11; 009, 011, 032)')
    W, D, Hs, Hb = 0.475, 0.51, 0.45, 0.96
    # upright chair: x across, y front(+), z up. Lay it on its left side (x -> down), legs toward +E (room x):
    # chair up (z) -> room -X (west), chair x -> room -Z ... i.e. rotate about the room N axis.
    M = T(0.53, 3.006, 0) @ Rz(-9) @ T(0.475, 0, 0.095 + W / 2) @ Ry(-90)
    o.push(M @ T(0, 0, 0))
    top = chair(o, W, D, Hs, Hb, 'cedar_wood', 'cedar_wood', back_rake=4, r=0.018, arms=None, leg_mat='cedar_wood')
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj88():
    o = new('obj88', 'Footstool 88 of chair 87, 51 x 28.2 x 11; lying on chair 87 (card 88; i.G.11)')
    M = T(0.47, 2.976, 0.095 + 0.475 + 0.005) @ Rz(-20)
    o.push(M)
    L, W, H = 0.51, 0.282, 0.11
    boxz(o, 'cedar_wood', -L / 2, L / 2, -W / 2, W / 2, H - 0.025, H)
    for sx in (-1, 1):
        boxz(o, 'cedar_wood', sx * L / 2 - 0.02 * (sx + 1) / 2, sx * L / 2 + 0.02 * (1 - sx) / 2, -W / 2, W / 2, 0, H - 0.025)
    for sy in (-1, 1):
        boxz(o, 'cedar_wood', -L / 2 + 0.02, L / 2 - 0.02, sy * W / 2 - 0.015 * (sy + 1) / 2, sy * W / 2 + 0.015 * (1 - sy) / 2, 0.03, H - 0.025)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


# ----- The hippo couch (137): chest 101 on top; under its head end throne 91 with footstool 90; stool 84
def obj101():
    """Round-topped chest 101, ebony frame and white-painted panels: L 84.7 (90 over the knob), W 63, H 77 (card 101
    side and end views; 009 gives the top at 1.76 = 77 above the couch); lying E-W, knob end east (card), at
    N 1.48-2.11, E 0.29-1.11 (i.G.12; checked in 011)."""
    o = new('obj101', 'Round-topped chest 101, ebony and white-painted wood, knob end east; on the hippo couch (card 101; i.G.12; 009, 011)')
    E, N = 0.68, 1.795
    z = min(bed_top('hippo', E + dx, N + dy) for dx in (-0.4, 0.4) for dy in (-0.3, 0.3))
    M = T(E, N, z) @ Rz(90)
    o.push(M)
    L, W, H, Hw = 0.847, 0.63, 0.77, 0.58
    framed_box(o, L, W, Hw, legs=0.05, post=0.04, frame='ebony', panel='gesso_white', top=False)
    vault_lid(o, 'ebony', L, W, Hw, H - Hw, seg=8, over=0.006)
    vault_lid(o, 'gesso_white', L - 0.08, W + 0.004, Hw + 0.004, H - Hw - 0.004, seg=8, over=0.0)
    # the end boards' vertical ebony bars (011)
    for sy in (-1, 1):
        for sx in (-0.18, 0.18):
            boxz(o, 'ebony', sx - 0.02, sx + 0.02, sy * L / 2 - 0.006 * (sy < 0), sy * L / 2 + 0.006 * (sy > 0), 0.06, Hw)
    knob(o, 'ebony', (0, L / 2, Hw * 0.6), (0, 1, 0), r=0.03, proj=0.027)
    knob(o, 'ebony', (0, L / 2 + 0.006, Hw + 0.05), (0, 1, 0), r=0.025, proj=0.02)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


THRONE = {}


def obj91():
    """The golden throne 91: H 104, W 53, L 64.5, seat 51.7 (card). Under the hippo couch's head end facing east,
    leaning backwards: front paws raised onto the pedestal's east rail (011: 13 cm up at the near front leg), back
    toward the west wall; plan outline including the tilt N 1.90-2.56, E 0.47-1.28 (i.G.11). The tilt is the least
    that keeps its back under the couch's bed. Linen wrapped round the back."""
    o = new('obj91', 'The golden throne 91, gilt with inlays, lion legs, winged serpents on the arms, linen round its '
                     'back; under the hippo couch, leaning backwards, its footstool on the arms (card 91; i.G.11; 011, 032)')
    W, D, Hs, Hb, rake, r = 0.53, 0.50, 0.517, 1.04, 8.0, 0.022
    ly = D / 2 - r * 1.3
    Ef, N = 1.21, 2.28            # front paws (east) and centre line
    for k in range(0, 80):
        th = 0.5 * k
        M = T(Ef - 2 * ly * math.cos(math.radians(th)), N, 0) @ Rz(-90) @ Rx(th) @ T(0, ly, 0)
        ok = True
        for x in (-W / 2, 0, W / 2):
            top = M @ Vector((x, -ly - r - (Hb - Hs) * math.tan(math.radians(rake)), Hb))
            if top.z > bed_top('hippo', top.x, top.y) - 0.035:
                ok = False
        if ok:
            break
    THRONE['tilt'], THRONE['M'], THRONE['ly'] = th, M, ly
    o.push(M)
    chair(o, W, D, Hs, Hb, 'gilt', 'gilt', back_mat='gilt', back_rake=rake, r=r, arms=None)
    # armrests with winged serpents: solid side panels from the seat to the arm top (front 22, back 28 above the seat)
    for sx in (-1, 1):
        prism(o, 'gilt', [(-ly, Hs), (ly + 0.01, Hs), (ly + 0.01, Hs + 0.22), (-ly, Hs + 0.28)],
              sx * (W / 2) - 0.018 * (sx > 0), sx * (W / 2) + 0.018 * (sx < 0), axis='x')
        prism(o, 'blue_paste', [(-ly + 0.05, Hs + 0.05), (ly - 0.04, Hs + 0.05), (ly - 0.04, Hs + 0.17), (-ly + 0.05, Hs + 0.21)],
              sx * (W / 2) - 0.003 * (sx < 0), sx * (W / 2) + 0.003 * (sx > 0), axis='x')
        # the lion heads at the front of the arms
        ell(o, 'gilt', (sx * (W / 2 - 0.02), ly + 0.03, Hs + 0.04), (0.035, 0.05, 0.055), seg=7, rings=4)
    # linen strips round the back
    for z in (0.66, 0.80, 0.92):
        yb = -ly - r - (z - Hs) * math.tan(math.radians(rake))
        boxz(o, 'linen', -W / 2 + 0.01, W / 2 - 0.01, yb - 0.03, yb + 0.012, z, z + 0.06)
    o.pop()
    o.origin = M @ Vector((0, -ly, 0))


def obj90():
    """Footstool 90 of the throne: L 63.5, W 37, H 13 (card; H "1" read as 13). "Resting on the seat" (task brief);
    being wider than the seat between the arms, it lies across the armrests, right way up: 032, from below, sees
    its hollow underside; 011, from above, its top."""
    o = new('obj90', "Footstool 90 of the throne, lying across the throne's arms (card 90; 011, 032)")
    Hs = 0.517
    M = THRONE['M'] @ T(0, 0.02, Hs + 0.25) @ Rz(4)
    o.push(M)
    L, Wd, H = 0.635, 0.37, 0.13
    boxz(o, 'gilt', -L / 2, L / 2, -Wd / 2, Wd / 2, H - 0.02, H)
    boxz(o, 'blue_paste', -L / 2 + 0.03, L / 2 - 0.03, -Wd / 2 + 0.03, Wd / 2 - 0.03, H, H + 0.003)
    for sx in (-1, 1):
        boxz(o, 'gilt', sx * L / 2 - 0.02 * (sx + 1) / 2, sx * L / 2 + 0.02 * (1 - sx) / 2, -Wd / 2, Wd / 2, 0, H - 0.02)
    for sy in (-1, 1):
        boxz(o, 'gilt', -L / 2, L / 2, sy * Wd / 2 - 0.02 * (sy + 1) / 2, sy * Wd / 2 + 0.02 * (1 - sy) / 2, 0.02, H - 0.02)
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


def obj84():
    o = new('obj84', 'Stool 84, white-painted wood, dished seat; at the north-east corner of the hippo couch (card 84; i.G.11; 011, 012)')
    M = T(1.51, 2.41, 0) @ Rz(0)
    o.push(M)
    stool(o, 0.30, 0.33, 0.33, 0.295, 'gesso_white')
    o.pop()
    o.origin = M @ Vector((0, 0, 0))


# ------------------------------------------------------------------------------------------------ materials
MATDEF = {
    # linear base colours, roughness, metallic
    'gilt': ((0.72, 0.47, 0.20), 0.42, 1.0),
    'gilt_dark': ((0.36, 0.21, 0.09), 0.55, 1.0),
    'resin_black': ((0.012, 0.010, 0.008), 0.18, 0.0),
    'blue_paste': ((0.012, 0.022, 0.075), 0.3, 0.0),
    'ivory': ((0.74, 0.64, 0.46), 0.45, 0.0),
    'red': ((0.40, 0.05, 0.03), 0.55, 0.0),
    'gesso_white': ((0.80, 0.77, 0.68), 0.7, 0.0),
    'wood_red': ((0.16, 0.035, 0.012), 0.55, 0.0),
    'ebony': ((0.008, 0.005, 0.003), 0.4, 0.0),
    'bronze': ((0.44, 0.20, 0.06), 0.45, 1.0),
    'calcite': ((0.85, 0.79, 0.65), 0.3, 0.0),
    'reed': ((0.33, 0.22, 0.08), 0.95, 0.0),
    'linen': ((0.48, 0.40, 0.25), 1.0, 0.0),
    'leopard': ((1, 1, 1), 0.5, 0.0),
    'faience_blue': ((0.02, 0.12, 0.22), 0.25, 0.0),
    'cedar_wood': ((0.30, 0.13, 0.05), 0.6, 0.0),
    'objects_west_yellow': ((0.69, 0.38, 0.05), 0.6, 0.0),
    'objects_west_inlay': ((1, 1, 1), 0.5, 0.0),
    'objects_west_frieze': ((1, 1, 1), 0.45, 0.0),
    'objects_west_stripes': ((1, 1, 1), 0.45, 0.0),
}
IMAGES = {'leopard': ('leopard.png', 0.22), 'objects_west_inlay': ('inlay.png', 0.10),
          'objects_west_frieze': ('frieze.png', 0.12), 'objects_west_stripes': ('stripes.png', 0.10)}
RENAME = {'cedar_wood': 'objects_west_cedar'}
MATS = {}


def make_materials():
    for name, (col, rough, metal) in MATDEF.items():
        nm = RENAME.get(name, name)
        m = bpy.data.materials.new(nm)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*col, 1)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
        if name in IMAGES:
            tex = m.node_tree.nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(os.path.join(TEX, IMAGES[name][0]))
            m.node_tree.links.new(tex.outputs['Color'], b.inputs['Base Color'])
        MATS[name] = m


def box_uv(me, scale):
    uvl = me.uv_layers.new(name='UV') if not me.uv_layers else me.uv_layers[0]
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if ax == 0:
                u, v = co.y / scale, co.z / scale
            elif ax == 1:
                u, v = co.x / scale, co.z / scale
            else:
                u, v = co.x / scale, co.y / scale
            uvl.data[li].uv = (u, v)


def to_blender(o):
    objs = []
    for mat, (V, F) in o.parts.items():
        if not F:
            continue
        me = bpy.data.meshes.new(f'{o.name}_{mat}')
        me.from_pydata(V, [], F)
        me.validate(clean_customdata=False)
        ob = bpy.data.objects.new(f'{o.name}_{mat}', me)
        bpy.context.scene.collection.objects.link(ob)
        ob.data.materials.append(MATS[mat])
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='EAR_CLIP')
        bm.to_mesh(me)
        bm.free()
        box_uv(me, IMAGES[mat][1] if mat in IMAGES else 0.5)
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(40))
        objs.append(ob)
    bpy.ops.object.select_all(action='DESELECT')
    for x in objs:
        x.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = o.name
    ob.data.name = o.name
    org = Vector(o.origin) if o.origin is not None else Vector((0, 0, 0))
    if not isinstance(org, Vector) or len(org) == 4:
        org = Vector(org[:3])
    ob.data.transform(Matrix.Translation(-org))
    ob.location = org
    return ob


def build_all():
    obj80()
    obj82()
    obj78()
    obj81()
    obj79()
    obj47()
    obj48()
    obj44()
    obj43()
    obj41()
    M32 = obj32()
    obj33(M32)
    obj37()
    obj38()
    obj39()
    obj40()
    obj50()
    for v in VASES:
        objvase(v)
    obj59()
    obj56()
    obj55()
    obj83()
    obj68()
    obj66()
    M54 = obj54()
    obj53(M54)
    obj87()
    obj88()
    obj101()
    obj91()
    obj90()
    obj84()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make_materials()
    build_all()
    nodes = [to_blender(o) for o in OBJS]
    # context: the couches, imported for checks only (not exported)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=COUCHES)
    ctx = [x for x in bpy.data.objects if x not in before]
    report = check(nodes, ctx)
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for n in nodes:
        n.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', use_selection=True, export_apply=True,
                              export_materials='EXPORT', export_image_format='AUTO',
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                              export_draco_position_quantization=14, export_draco_normal_quantization=10,
                              export_draco_texcoord_quantization=12)
    report['_glb_bytes'] = os.path.getsize(OUT_GLB)
    os.makedirs(TEX, exist_ok=True)
    json.dump(report, open(os.path.join(TEX, 'objects_west.json'), 'w'), indent=1)
    print(json.dumps({k: v for k, v in report.items() if k.startswith('_')}, indent=1))
    for k, v in report.items():
        if not k.startswith('_') and v.get('hits'):
            print('HIT', k, v['hits'])


def check(nodes, ctx):
    """Triangles and boxes per node; overlaps with the couches (BVH) and with the food-box space."""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()

    def bvh(ob):
        bm = bmesh.new()
        bm.from_object(ob, dg)
        bm.transform(ob.matrix_world)
        t = BVHTree.FromBMesh(bm)
        bm.free()
        return t
    ctree = [(c.name, bvh(c)) for c in ctx if c.type == 'MESH']
    own = {n.name: bvh(n) for n in nodes}

    def box(n):
        bb = [n.matrix_world @ Vector(v) for v in n.bound_box]
        return [min(v[i] for v in bb) for i in range(3)], [max(v[i] for v in bb) for i in range(3)]
    boxes = {n.name: box(n) for n in nodes}
    rep, total = {}, 0
    for n in nodes:
        tris = len(n.data.polygons)
        total += tris
        bb = [n.matrix_world @ Vector(v) for v in n.bound_box]
        mn = [round(min(v[i] for v in bb), 3) for i in range(3)]
        mx = [round(max(v[i] for v in bb), 3) for i in range(3)]
        hits = {}
        me = n.data
        pts = []
        W = [n.matrix_world @ v.co for v in me.vertices]
        for e in me.edges:
            p0, p1 = W[e.vertices[0]], W[e.vertices[1]]
            k = max(1, int((p1 - p0).length / 0.03))
            pts += [p0.lerp(p1, i / k) for i in range(k + 1)]
        a0, a1 = boxes[n.name]
        others = [(m, own[m]) for m, (b0, b1) in boxes.items() if m != n.name
                  and all(a0[i] < b1[i] and b0[i] < a1[i] for i in range(3))]
        for p in pts:
            for cn, ct in ctree + others:
                loc, nrm, idx, dist = ct.find_nearest(p, 0.3)
                if loc is not None and 0.012 < dist < 0.08 and (p - loc).dot(nrm) < 0 and dist > hits.get(cn, [0])[0]:
                    hits[cn] = [round(dist, 3), [round(c, 2) for c in p]]
        food = mn[0] < 1.2 and mx[0] > 0.2 and mn[1] < 4.87 and mx[1] > 3.25 and mn[2] < 0.86
        o = next(x for x in OBJS if x.name == n.name)
        rep[n.name] = {'what': o.what, 'tris': tris, 'min': mn, 'max': mx, 'origin': [round(c, 3) for c in n.location],
                       'hits': hits, 'food_box_space': food}
    rep['_total_tris'] = total
    rep['_bed80_tilt'] = BED80['tilt']
    rep['_bed47_tilt'] = round(BED47['tilt'], 2)
    rep['_throne_tilt'] = THRONE['tilt']
    return rep


main()

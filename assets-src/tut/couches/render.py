"""Review renders: the GLB seen through Burton's solved cameras (cams.json), lit by one strong lamp beside the
camera as his flash was, inside a plain box the size of the Antechamber (7.86 x 3.55 x 2.75 m, TMP).

  blender -b --factory-startup -P assets-src/tut/couches/render.py -- <outdir> [cam ...]

Writes <outdir>/render_<cam>.png at the photo's size. The side-by-side sheets are made by sheet.py.
"""
import bpy
import json
import math
import os
import sys

from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GLB = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'apps', 'tut', 'public', 'models', 'couches.glb'))
CAMS = json.load(open(os.path.join(HERE, 'cams.json')))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(HERE, 'out')
NAMES = argv[1:] or list(CAMS)


def basis(yaw, pitch, roll):
    y, p, r = map(math.radians, (yaw, pitch, roll))
    fwd = Vector((math.cos(p) * math.cos(y), math.cos(p) * math.sin(y), math.sin(p)))
    right = Vector((math.sin(y), -math.cos(y), 0.0))
    up = right.cross(fwd)
    c, s = math.cos(r), math.sin(r)
    return fwd, c * right + s * up, -s * right + c * up


def room():
    mat = bpy.data.materials.new('room')
    mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.55, 0.50, 0.42, 1)
    b.inputs['Roughness'].default_value = 0.95
    # floor, ceiling, west, south and north walls; the east wall is left out (009 is shot from inside its doorway)
    X, Y, Z = 3.55, 7.86, 2.75
    quads = [((0, 0, 0), (X, 0, 0), (X, Y, 0), (0, Y, 0)), ((0, 0, Z), (0, Y, Z), (X, Y, Z), (X, 0, Z)),
             ((0, 0, 0), (0, Y, 0), (0, Y, Z), (0, 0, Z)), ((0, 0, 0), (0, 0, Z), (X, 0, Z), (X, 0, 0)),
             ((0, Y, 0), (X, Y, 0), (X, Y, Z), (0, Y, Z))]
    v, f = [], []
    for q in quads:
        f.append([len(v) + i for i in range(4)])
        v += q
    me = bpy.data.meshes.new('room')
    me.from_pydata(v, [], f)
    ob = bpy.data.objects.new('room', me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(mat)


VIEWS = {   # close-ups from inside the room, not photo-matched: for looking at the heads and the beds
    'q_cow': ([2.6, 5.9, 1.7], [0.7, 4.6, 1.15], 900),
    'q_lion': ([2.4, 7.6, 1.6], [0.7, 6.9, 1.15], 900),
    'q_hippo': ([2.4, 3.4, 1.5], [0.7, 2.4, 1.05], 900),
    'q_top': ([2.2, 4.0, 2.6], [0.6, 4.0, 0.9], 700),
}


def view_cam(eye, look, f, W=1000, H=740):
    d = Vector(look) - Vector(eye)
    yaw = math.degrees(math.atan2(d.y, d.x))
    pitch = math.degrees(math.atan2(d.z, math.hypot(d.x, d.y)))
    return {'pos': eye, 'yaw': yaw, 'pitch': pitch, 'roll': 0.0, 'f': f, 'cx': W / 2, 'cy': H / 2, 'size': [W, H]}


for k, (e, l, f) in VIEWS.items():
    CAMS[k] = view_cam(e, l, f)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=GLB)
    room()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 48; sc.cycles.device = 'CPU'
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
    cam_ob = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam_ob)
    sc.camera = cam_ob
    lamp = bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'POINT'))
    sc.collection.objects.link(lamp)
    lamp.data.energy = 450
    lamp.data.shadow_soft_size = 0.12
    fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'POINT'))
    sc.collection.objects.link(fill)
    fill.data.energy = 60
    fill.data.shadow_soft_size = 1.0
    for name in NAMES:
        c = CAMS[name]
        W, H = c['size']
        sc.render.resolution_x, sc.render.resolution_y = W, H
        fwd, right, up = basis(c['yaw'], c['pitch'], c['roll'])
        M = Matrix((right, up, -fwd)).transposed()
        cam_ob.matrix_world = Matrix.Translation(Vector(c['pos'])) @ M.to_4x4()
        cd = cam_ob.data
        cd.sensor_fit = 'HORIZONTAL'
        cd.sensor_width = 36
        cd.lens = c['f'] * 36 / W
        cd.shift_x = (W / 2 - c['cx']) / max(W, H)
        cd.shift_y = (c['cy'] - H / 2) / max(W, H)
        cd.clip_start = 0.05
        lamp.location = Vector(c['pos']) + right * -0.25 + up * 0.35
        fill.location = Vector(c['pos']) + fwd * 1.0 + up * 0.8
        sc.render.filepath = os.path.join(OUT, f'render_{name}.png')
        bpy.ops.render.render(write_still=True)
        # the couches' silhouette alone, for the outline on the sheet
        room_ob = bpy.data.objects['room']
        room_ob.hide_render, sc.render.film_transparent, sc.cycles.samples = True, True, 1
        sc.render.filepath = os.path.join(OUT, f'mask_{name}.png')
        bpy.ops.render.render(write_still=True)
        room_ob.hide_render, sc.render.film_transparent, sc.cycles.samples = False, False, 48


main()

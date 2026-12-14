"""Review renders: objects_west.glb with couches.glb (context) seen through Burton's solved cameras
(../couches/cams.json; cams_extra.json overrides 020's focal length and hides what was gone by then), one strong lamp beside the camera as his flash was, inside a plain box the size of the
Antechamber (7.86 x 3.55 x 2.75 m, TMP).

  blender -b --factory-startup -P assets-src/tut/objects_west/render.py -- <outdir> [cam ...]

Writes <outdir>/render_<cam>.png at the photo's size and mask_<cam>.png (this group's objects only, with the couches
as holdout so hidden parts stay hidden). The side-by-side sheets are made by sheet.py.
"""
import bpy
import json
import math
import os
import sys

from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'apps', 'tut', 'public', 'models'))
CAMS = json.load(open(os.path.join(HERE, '..', 'couches', 'cams.json')))
EXTRA = os.path.join(HERE, 'cams_extra.json')
if os.path.exists(EXTRA):
    CAMS.update(json.load(open(EXTRA)))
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
    return ob


def load(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, name + '.glb'))
    return [o for o in bpy.data.objects if o not in before]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    couches = load('couches')
    mine = load('objects_west')
    rm = room()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 40
    sc.cycles.device = 'CPU'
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
        for o in mine:
            o.hide_render = any(o.name == h or o.name.startswith(h + '.') for h in c.get('hide', []))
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
        sc.render.film_transparent = False
        bpy.ops.render.render(write_still=True)
        # this group's silhouette, couches as holdout
        rm.hide_render = True
        for o in couches:
            o.is_holdout = True
        sc.render.film_transparent, sc.cycles.samples = True, 1
        sc.render.filepath = os.path.join(OUT, f'mask_{name}.png')
        bpy.ops.render.render(write_still=True)
        rm.hide_render = False
        for o in couches:
            o.is_holdout = False
        sc.cycles.samples = 40


main()

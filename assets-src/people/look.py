"""Review renders: front, side and back of what is in the scene, and a 3/4 view from 2 m at eye height, in warm
low sunlight (EEVEE)."""
import math
import bpy
from mathutils import Vector


def setup(res=(520, 760)):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.62, 0.66, 0.72, 1)
    bg.inputs[1].default_value = 0.9
    if 'sun' not in bpy.data.objects:
        L = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        L.data.energy = 4.0
        L.data.color = (1.0, 0.88, 0.72)
        L.data.angle = 0.02
        L.rotation_euler = (math.radians(55), 0, math.radians(40))
        sc.collection.objects.link(L)
    if 'cam' not in bpy.data.objects:
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        sc.collection.objects.link(cam)
        sc.camera = cam
    if 'floor' not in bpy.data.objects:
        me = bpy.data.meshes.new('floor')
        me.from_pydata([(-5, -5, 0), (5, -5, 0), (5, 5, 0), (-5, 5, 0)], [], [(0, 1, 2, 3)])
        f = bpy.data.objects.new('floor', me)
        m = bpy.data.materials.new('floor')
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.32, 0.29, 0.25, 1)
        me.materials.append(m)
        sc.collection.objects.link(f)


def shoot(path, target, height, views=((0, 'front'), (90, 'side'), (180, 'back')), lens=60, fill=1.25, elev=8):
    """target: point to look at (Blender world, figure faces -Y). Writes path_<view>.png for each view."""
    sc = bpy.context.scene
    cam = sc.camera
    cam.data.lens = lens
    dist = height * fill / (2 * math.tan(cam.data.angle_y / 2)) if False else height * fill * lens / 24.0 * (760 / 520) * 0.5
    out = []
    for az, name in views:
        a = math.radians(az)
        e = math.radians(elev)
        d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        cam.location = Vector(target) + d * dist
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{path}_{name}.png'
        bpy.ops.render.render(write_still=True)
        out.append(sc.render.filepath)
    return out


def tint(ob, rgb, rough=0.9):
    m = bpy.data.materials.new(ob.name + '-tint')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[c / 255 for c in rgb], 1)
    b.inputs['Roughness'].default_value = rough
    ob.data.materials.clear()
    ob.data.materials.append(m)


def shoot_at(path, eye, target, lens=32):
    """One view from a point: eye and target in Blender world metres."""
    sc = bpy.context.scene
    cam = sc.camera
    cam.data.lens = lens
    cam.location = Vector(eye)
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path

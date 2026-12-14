"""Review renders: warm candle-like light and flat light, front and three-quarter, beside a 1.7 m bar."""
import bpy, math
from mathutils import Vector


def _cam(name, loc, target, lens=50, ortho=None):
    cam = bpy.data.cameras.new(name)
    if ortho:
        cam.type = 'ORTHO'; cam.ortho_scale = ortho
    cam.lens = lens
    o = bpy.data.objects.new(name, cam)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o


def scale_bar(x=0.6, y=0.0):
    """1.7 m bar with 10 cm ticks, black and white."""
    objs = []
    for i in range(17):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, 0.05 + i * 0.1))
        o = bpy.context.object
        o.scale = (0.03, 0.03, 0.1)
        o.name = f'bar{i}'
        m = bpy.data.materials.get('bar_w' if i % 2 else 'bar_k') or bpy.data.materials.new('bar_w' if i % 2 else 'bar_k')
        m.diffuse_color = (0.9, 0.9, 0.9, 1) if i % 2 else (0.02, 0.02, 0.02, 1)
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = m.diffuse_color
        o.data.materials.append(m)
        objs.append(o)
    return objs


def setup_scene(engine='BLENDER_EEVEE', res=(900, 1200)):
    sc = bpy.context.scene
    sc.render.engine = engine
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = False
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    sc.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
    if engine == 'CYCLES':
        sc.cycles.samples = 48
        sc.cycles.use_denoising = True


def _clear_lights():
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'):
            bpy.data.objects.remove(o)


def light_flat(center=None):
    _clear_lights()
    w = bpy.context.scene.world
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.8, 0.8, 0.8, 1)
    bg.inputs['Strength'].default_value = 1.0
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 2.0
    o = bpy.data.objects.new('sun', l); bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = (math.radians(50), 0, math.radians(-30))


def light_candle(center=(0, 0, 1.0)):
    _clear_lights()
    w = bpy.context.scene.world
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.03, 0.022, 0.015, 1)
    bg.inputs['Strength'].default_value = 1.0
    cx, cy, cz = center
    for i, (dx, dy, dz, e) in enumerate([(-2.5, -3.5, 2.5, 140), (2.0, -2.0, 1.2, 50), (0.5, 3.0, 3.5, 60)]):
        l = bpy.data.lights.new(f'candle{i}', 'POINT')
        l.energy = e; l.color = (1.0, 0.62, 0.32); l.shadow_soft_size = 0.4
        o = bpy.data.objects.new(f'candle{i}', l); bpy.context.scene.collection.objects.link(o)
        o.location = (cx + dx, cy + dy, cz + dz)


def render_views(path_prefix, center, height=1.8, lights=('flat', 'candle'), views=('front', 'q34'), dist=None):
    """Front (-Y) and three-quarter views. The figure faces -Y."""
    cx, cy, cz = center
    dist = dist or max(3.2, height * 2.0)
    out = []
    for lname in lights:
        (light_flat if lname == 'flat' else light_candle)(center)
        for v in views:
            ang = {'front': 0, 'q34': 35, 'side': 90, 'back': 180}[v]
            a = math.radians(ang)
            loc = (cx + math.sin(a) * dist, cy - math.cos(a) * dist, cz + 0.1)
            cam = _cam('cam', loc, (cx, cy, cz), lens=50 * dist / 3.2 * 1.0)
            bpy.context.scene.camera = cam
            p = f'{path_prefix}_{lname}_{v}.png'
            bpy.context.scene.render.filepath = p
            bpy.ops.render.render(write_still=True)
            bpy.data.objects.remove(cam)
            out.append(p)
    return out


def render_close(path, target, from_dir=(0, -1, 0), dist=0.9, lens=85, light='flat', center=None):
    (light_flat if light == 'flat' else light_candle)(center or target)
    t = Vector(target); d = Vector(from_dir).normalized()
    cam = _cam('camc', t + d * dist, t, lens=lens)
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
    return path

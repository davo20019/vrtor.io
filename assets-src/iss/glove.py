"""NASA's astronaut glove -> glove.glb: smoothed, in metres, with a closed-fist shape.

  blender -b --python glove.py -- glove.glb out.glb

A left hand: the wrist at the origin, fingers along +Z, the back of the hand up (glTF axes). The app mirrors it for the right.
"""
import bpy, sys, math
from mathutils import Vector, Matrix
src, dst = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
o = [x for x in bpy.data.objects if x.type == 'MESH'][0]
bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for x in list(bpy.data.objects):
    if x is not o: bpy.data.objects.remove(x)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.01)
bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
m = o.modifiers.new('s', 'SUBSURF'); m.levels = 1
bpy.ops.object.modifier_apply(modifier='s')
for p in o.data.polygons: p.use_smooth = True
# the cuff narrower, as the real one is
for v in o.data.vertices:
    if v.co.x < 0.4:
        k = 0.80
        v.co.y *= k + (1 - k) * max(0, min(1, (v.co.x + 0.4) / 0.8)); 
tips = o.data.materials[0].name, o.data.materials[1].name
import collections
cnt = collections.Counter((p.material_index, round(p.center.x)) for p in o.data.polygons)
print('GLV', tips, sorted(cnt.items()))
# the fist: fingers fold at the knuckles and the middle joints, the thumb across
o.shape_key_add(name='Basis'); k = o.shape_key_add(name='grip')
def rot(p, c, ang):
    x, z = p.x - c[0], p.z - c[1]
    return Vector((c[0] + x * math.cos(ang) + z * math.sin(ang), p.y, c[1] - x * math.sin(ang) + z * math.cos(ang)))
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
for i, v in enumerate(o.data.vertices):
    p = v.co.copy()
    thumb = p.y < -1.0 and p.x < 4.2 and p.z < 0.2 and p.x > 1.5
    if thumb:
        w = sm(0.2, -2.6, p.z)
        p.y += 1.3 * w; p.x += 0.7 * w; p.z += 0.5 * w
    else:
        w = sm(0.2, -1.2, p.z) * sm(3.0, 4.6, p.x) if p.x > 3 else 0
        w2 = sm(-1.2, -2.4, p.z) * (1 if p.x > 3 else 0)
        p = rot(p, (5.4, -0.2), 0.75 * w); 
        if w2 > 0: p = rot(p, (5.0, -1.6), 0.55 * w2)
    k.data[i].co = p
S = 0.0265
bpy.ops.object.mode_set(mode='OBJECT')
M = Matrix.Rotation(math.radians(90), 4, 'Z')      # fingers (+x) to Blender +y, which exports as -z
wrist = Vector((0.4, 0, 0.3))
T = Matrix.Scale(S, 4) @ M @ Matrix.Translation(-wrist)
for kb in o.data.shape_keys.key_blocks:
    for d in kb.data: d.co = T @ d.co
for v in o.data.vertices: v.co = T @ v.co
for nm, i in (('fabric', 0), ('tips', 1)):
    o.data.materials[i].name = nm
o.data.uv_layers.remove(o.data.uv_layers[0])
o.name = 'glove'
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_morph=True, export_morph_normal=True, export_yup=True)
s = bpy.context.scene; s.render.engine = 'BLENDER_WORKBENCH'; s.render.resolution_x = s.render.resolution_y = 450
s.display.shading.color_type = 'MATERIAL'; o.data.materials[1].diffuse_color = (0.2, 0.3, 0.6, 1)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.42
for val in (0, 1):
    k.value = val
    for n, d in (('side', (1, 0, 0)), ('other', (-1, 0, 0)), ('under', (0.2, 0.4, -1))):
        d = Vector(d).normalized(); cam.location = Vector((0, 0.02, 0)) + d * 3; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        s.render.filepath = f'/private/tmp/claude-501/s/195089469948/scratchpad/look/gg-{val}-{n}.png'; bpy.ops.render.render(write_still=True)

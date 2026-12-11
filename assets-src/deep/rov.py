"""MBARI's model of its robot Doc Ricketts -> one mesh with one picture.
  blender -b -P rov.py -- <rov.glb> <out folder>
Writes rov.bin (counts; vertices: place, normal, uv; triangles) and rov_c.png, for pack.mjs."""
import bpy, sys
import numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
for o in bpy.data.objects: o.animation_data_clear()
obs = [o for o in bpy.data.objects if o.type == 'MESH']
for o in obs:
    print('ROV', o.name, len(o.data.polygons), [round(x, 1) for x in o.matrix_world.translation], [round(x, 1) for x in o.dimensions], [m.name if m else None for m in o.data.materials])
bpy.ops.object.select_all(action='DESELECT')
for o in obs: o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.make_single_user(type='SELECTED_OBJECTS', object=True, obdata=True)
bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
n = len(o.data.vertices); P = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
print('ROV box', P.min(0), P.max(0))
o.data.uv_layers.new(name='bake'); o.data.uv_layers['bake'].active = True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.001, area_weight=0.3)
bpy.ops.object.mode_set(mode='OBJECT')
img = bpy.data.images.new('c', 2048, 2048, alpha=False)
for m in o.data.materials:
    nt = m.node_tree; b = [x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED']
    e = nt.nodes.new('ShaderNodeEmission'); outn = [x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'][0]
    if b:
        c = b[0].inputs['Base Color']
        if c.is_linked: nt.links.new(c.links[0].from_socket, e.inputs['Color'])
        else: e.inputs['Color'].default_value = c.default_value
        em = b[0].inputs['Emission Color']
        print('ROV mat', m.name, 'tex' if c.is_linked else tuple(round(x, 2) for x in c.default_value), 'alpha', b[0].inputs['Alpha'].default_value)
    nt.links.new(e.outputs[0], outn.inputs['Surface'])
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.nodes.active = t
sc.render.engine = 'CYCLES'; sc.cycles.samples = 4; sc.render.bake.margin = 6
# the materials' own pictures use the first uv map; say so before baking to the other
for m in o.data.materials:
    nt = m.node_tree
    for x in list(nt.nodes):
        if x.type == 'TEX_IMAGE' and x.image is not img and not x.inputs['Vector'].is_linked:
            u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = o.data.uv_layers[0].name; nt.links.new(u.outputs[0], x.inputs['Vector'])
bpy.ops.object.bake(type='EMIT')
img.filepath_raw = f'{out}/rov_c.png'; img.file_format = 'PNG'; img.save()
d = o.data; d.calc_loop_triangles()
t = np.array([x.loops for x in d.loop_triangles]).reshape(-1)
lv = np.array([l.vertex_index for l in d.loops]); N = np.array([x.vector for x in d.corner_normals]); U = np.array([x.uv for x in d.uv_layers['bake'].data])
Q = np.c_[P[lv[t]].round(4), U[t].round(5), N[t].round(2)]
u, inv = np.unique(Q, axis=0, return_inverse=True); inv = inv.reshape(-1)
# in the app's axes: x right, y up, z back (its front is towards -z); 0.9: to the real one's 1.8 m wide
A = np.c_[u[:, [0, 2, 1]] * 0.9, u[:, [5, 7, 6]], u[:, 3], 1 - u[:, 4]].astype(np.float32)
with open(f'{out}/rov.bin', 'wb') as f: f.write(np.array([len(u), len(inv)], np.uint32).tobytes() + A.tobytes() + inv.astype(np.uint32).tobytes())
print('ROV verts', len(u), 'tris', len(inv) // 3)

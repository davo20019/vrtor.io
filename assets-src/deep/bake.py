"""One of MBARI's seafloor scans -> a lighter mesh with one picture and one normal map.
  blender -b -P bake.py -- <site> <scan.glb> <out folder> [--quick]
Writes <site>.npz (positions in metres, x y z with z up; normals, uv, triangles), <site>_color.png (sRGB),
<site>_normal.png (tangent space, OpenGL) and <site>_ao.png."""
import bpy, bmesh, sys, time
import numpy as np
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
site, src, out = a[:3]
QUICK = '--quick' in a
SITES = {
    # scale: scan units to metres (spec.md says how each was found). tris: how many to keep.
    'garden': dict(scale=1.0, tris=230000, keep=lambda p: np.ones(len(p), bool), island=3000, cage=0.03),
    'whale': dict(scale=0.92, tris=230000, keep=lambda p: ~((p[:, 0] > 2.0) & (p[:, 1] > -4.6)), island=3000, cage=0.02),
}
S = SITES[site]
SIZE = 1024 if QUICK else 4096
t0 = time.time()
def say(*x): print('BAKE', round(time.time() - t0), *x, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src, merge_vertices=False)
obs = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in obs: o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.join()
high = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.data.objects):
    if o is not high: bpy.data.objects.remove(o)
me = high.data
say('joined', len(me.vertices), len(me.polygons))

# weld the 65k pieces back together, drop what isn't wanted and loose scraps
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
P = np.array([v.co for v in bm.verts])
bad = ~S['keep'](P)
bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(bad)[0]], context='VERTS')
bm.verts.ensure_lookup_table(); bm.verts.index_update()
seen = np.zeros(len(bm.verts), bool); dead = []
for v in bm.verts:
    if seen[v.index]: continue
    stack = [v]; seen[v.index] = True; isl = [v]
    while stack:
        q = stack.pop()
        for e in q.link_edges:
            w = e.other_vert(q)
            if not seen[w.index]: seen[w.index] = True; stack.append(w); isl.append(w)
    if len(isl) < S['island']:
        dead += isl
    else: say('island', len(isl), [round(sum(x.co[i] for x in isl) / len(isl), 2) for i in range(3)])
bmesh.ops.delete(bm, geom=dead, context='VERTS')
bm.to_mesh(me); bm.free()
me.transform(__import__('mathutils').Matrix.Scale(S['scale'], 4))
say('cleaned', len(me.vertices), len(me.polygons))

low = high.copy(); low.data = me.copy(); bpy.context.collection.objects.link(low)
bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); bpy.context.view_layer.objects.active = low
tris = S['tris'] // (4 if QUICK else 1)
m = low.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(low.data.polygons); m.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier='d')
say('decimated', len(low.data.vertices), len(low.data.polygons))
while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
low.data.uv_layers.new(name='uv')
# the picture's pieces are cut on a smoothed copy of the shape, so there are few of them
keep = np.empty(len(low.data.vertices) * 3, np.float32); low.data.vertices.foreach_get('co', keep)
sm = low.modifiers.new('s', 'SMOOTH'); sm.factor = 0.5; sm.iterations = 60
bpy.ops.object.modifier_apply(modifier='s')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.0006, area_weight=0.6, correct_aspect=False, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
low.data.vertices.foreach_set('co', keep); low.data.update()
bpy.ops.object.shade_smooth()
say('unwrapped')

# the scan's own pictures, unlit
for mat in me.materials:
    nt = mat.node_tree; tex = [n for n in nt.nodes if n.type == 'TEX_IMAGE']
    outn = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
    em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(tex[0].outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], outn.inputs['Surface'])
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
low.data.materials.clear()
mat = bpy.data.materials.new('low'); mat.use_nodes = True; low.data.materials.append(mat)
node = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = node
sc.render.bake.use_selected_to_active = True
sc.render.bake.cage_extrusion = S['cage']; sc.render.bake.max_ray_distance = S['cage'] * 2.2
sc.render.bake.margin = 8
bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
def bake(kind, name, size, samples, space):
    img = bpy.data.images.new(name, size, size, alpha=False); img.colorspace_settings.name = space
    node.image = img; sc.cycles.samples = samples
    bpy.ops.object.bake(type=kind)
    img.filepath_raw = f'{out}/{site}_{name}.png'; img.file_format = 'PNG'; img.save(); say(name)
bake('EMIT', 'color', SIZE, 1, 'sRGB')
bake('NORMAL', 'normal', SIZE // 2, 1, 'Non-Color')
if not QUICK:
    sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.6
    sc.render.bake.use_selected_to_active = True
    bake('AO', 'ao', SIZE // 2, 24, 'Non-Color')
d = low.data
n = len(d.vertices); P = np.empty(n * 3, np.float32); d.vertices.foreach_get('co', P)
L = len(d.loops); lv = np.empty(L, np.int32); d.loops.foreach_get('vertex_index', lv)
ln = np.empty(L * 3, np.float32); d.corner_normals.foreach_get('vector', ln)
uv = np.empty(L * 2, np.float32); d.uv_layers[0].uv.foreach_get('vector', uv)
np.savez_compressed(f'{out}/{site}.npz', P=P.reshape(-1, 3), tri=lv.reshape(-1, 3), N=ln.reshape(-1, 3), uv=uv.reshape(-1, 2))
say('done', P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0))

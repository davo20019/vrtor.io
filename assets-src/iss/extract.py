"""Blender: NASA's station model (station.glb) -> raw arrays in metres, in the app's frame.

  blender -b --python extract.py -- <station.glb> <out folder>

The file's root, SSREF_IGOAL, is NASA's Space Station Reference frame in inches (x forward, y starboard, z nadir),
but it carries a negative scale, which shows the whole station mirror-image (the NASA logo backwards, Kibo to
starboard). So the root is dropped and the frame under it used: X starboard, Y zenith, Z forward (left-handed, as
Babylon is), origin at the middle of the S0 truss.
"""
import bpy, sys, os, json
import numpy as np

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(out + '/tex', exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
root = bpy.data.objects['SSREF_IGOAL']
inv = np.array(root.matrix_world.inverted())
IN = 0.0254
mats = {m.name: i for i, m in enumerate(bpy.data.materials)}
P, N, U, M, O, names = [], [], [], [], [], []
for o in sorted(bpy.data.objects, key=lambda o: o.name):
    if o.type != 'MESH':
        continue
    me = o.data
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    if not nt:
        continue
    li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
    vi = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', vi)
    mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    if me.uv_layers:
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    else:
        uv = np.zeros((len(me.loops), 2), np.float32)
    T = inv @ np.array(o.matrix_world)
    p = co[vi] @ T[:3, :3].T + T[:3, 3]
    n = cn[li] @ np.linalg.inv(T[:3, :3])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    if np.linalg.det(T[:3, :3]) < 0:
        print('FLIPPED UNDER ROOT', o.name)
    slot = np.array([mats[s.material.name] if s.material else -1 for s in o.material_slots] or [-1])
    P.append((p[:, [1, 2, 0]] * [1, -1, 1] * IN).astype(np.float32))
    N.append((n[:, [1, 2, 0]] * [1, -1, 1]).astype(np.float32))
    U.append(uv[li]); M.append(slot[np.clip(mi, 0, len(slot) - 1)].astype(np.int16)); O.append(np.full(nt, len(names), np.int16))
    names.append(o.name)
P, N, U, M, O = (np.concatenate(x) for x in (P, N, U, M, O))
np.savez(out + '/raw.npz', P=P, N=N, U=U, M=M, O=O)

info = []
for m in bpy.data.materials:
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
    d = dict(name=m.name, color=list(b.inputs['Base Color'].default_value) if b else None, metal=b.inputs['Metallic'].default_value if b else 0,
             rough=b.inputs['Roughness'].default_value if b else 1, emit=list(b.inputs['Emission Color'].default_value) if b else None,
             emitStrength=b.inputs['Emission Strength'].default_value if b else 0, alpha=b.inputs['Alpha'].default_value if b else 1, tex=[n.image.name for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image] if m.node_tree else [])
    if b:
        for k in ('Base Color', 'Metallic', 'Roughness', 'Normal', 'Alpha', 'Emission Color'):
            l = b.inputs[k].links
            if l:
                x, seen = l[0].from_node, 0
                while x.type != 'TEX_IMAGE' and seen < 6:
                    nx = [i.links[0].from_node for i in x.inputs if i.links]
                    if not nx: break
                    x = nx[0]; seen += 1
                d['map_' + k] = x.image.name if x.type == 'TEX_IMAGE' and x.image else x.type
    info.append(d)
for im in bpy.data.images:
    if im.size[0]:
        try:
            im.file_format = 'PNG'; im.filepath_raw = f"{out}/tex/{im.name.replace('/', '_')}.png"; im.save()
        except Exception as e:
            print('IMG FAIL', im.name, e)
json.dump(dict(objects=names, materials=info), open(out + '/raw.json', 'w'), indent=1)
print('DONE', P.shape, P.min(0), P.max(0))

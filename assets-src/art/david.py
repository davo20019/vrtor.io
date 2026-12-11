"""Michelangelo's David for the web: the scan (Scan the World, CC BY-SA 4.0) at its real height, reduced, with the full
scan's normals and the Tribune's light baked into its vertices.

    python david.py mesh                                       work/david.npz, work/david_low.ply (for the room's bake)
    blender -b ... --python david.py -- bake                   work/david_light.npz
    python light.py david                                      ../../apps/david/public/models/david.glb
    node order.mjs                                             its triangles put in order
"""
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
W = os.path.join(HERE, 'work')
HEIGHT = 5.17                 # with its rocky base (Galleria dell'Accademia)
PED = 2.05                    # the top of the pedestal in the room (rooms.py)
TRIS = 420_000


def make():
    import fast_simplification
    import trimesh
    m = trimesh.load(os.path.join(HERE, 'raw', 'david.stl'))
    m.merge_vertices()
    lo, hi = m.bounds
    k = HEIGHT / (hi[2] - lo[2])
    v = (m.vertices - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * k
    f = m.faces
    print('full', len(v), len(f), 'scale', k)
    full = trimesh.Trimesh(v, f, process=False)
    # The base sits in the middle of the pedestal, not the whole figure's box.
    foot = v[v[:, 2] < .25]
    c = [(foot[:, 0].min() + foot[:, 0].max()) / 2, (foot[:, 1].min() + foot[:, 1].max()) / 2, 0]
    print('base', np.ptp(foot, axis=0), 'centre', c)
    v = v - c; full.vertices = v
    for name, tris in (('david', TRIS), ('david_low', 60_000)):
        lv, lf = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=tris)
        lm = trimesh.Trimesh(lv, lf, process=True)
        lm.update_faces(lm.nondegenerate_faces()); lm.remove_unreferenced_vertices()
        if name == 'david_low':
            lm.export(os.path.join(W, 'david_low.ply'))
            continue
        from scipy.spatial import cKDTree
        # Normals of the full scan, the few vertices nearest each kept one averaged, those facing another way left out.
        tree = cKDTree(full.vertices)
        _, idx = tree.query(lm.vertices, 5)
        n = full.vertex_normals[idx]
        own = lm.vertex_normals
        w = np.clip((n * own[:, None]).sum(2), 0, 1)
        n = (n * w[..., None]).sum(1) + own * 1e-3
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        np.savez(os.path.join(W, 'david.npz'), v=lm.vertices.astype(np.float32), f=lm.faces.astype(np.uint32), n=n.astype(np.float32))
        print('reduced', len(lm.vertices), len(lm.faces), 'bounds', lm.bounds)


def bake():
    """In Blender: the Tribune built as rooms.py does, the statue in it, its light baked to its vertices."""
    sys.path.insert(0, HERE)
    import bpy
    import rooms
    from roomlib import gpu, reset
    reset()
    rooms.david()
    old = bpy.data.objects['oc_david']
    mat = old.data.materials[0]
    bpy.data.objects.remove(old)
    d = np.load(os.path.join(W, 'david.npz'))
    me = bpy.data.meshes.new('d')
    me.from_pydata(d['v'].tolist(), [], d['f'].tolist())
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)
    o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o)
    o.location.z = PED
    ca = me.color_attributes.new('L', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = ca
    gpu(int(os.environ.get('SAMPLES', 400)))
    sc = bpy.context.scene
    sc.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    out = {}
    for what in ('light', 'ao'):
        if what == 'light':
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
        else:
            sc.world.light_settings.distance = .35
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        a = np.empty(len(me.vertices) * 4, np.float32)
        ca.data.foreach_get('color', a)
        out[what] = a.reshape(-1, 4)[:, :3].copy()
        print('[david]', what, out[what].mean(0), np.percentile(out[what], [1, 50, 99]))
    np.savez(os.path.join(W, 'david_light.npz'), **out)


if 'bake' in sys.argv:
    bake()
elif 'mesh' in sys.argv:
    make()

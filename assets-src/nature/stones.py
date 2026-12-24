"""Two photo-scanned boulders for any place (packages/nature/src/stones.json, stones.webp), from Jerusalem's copies of
Poly Haven's boulder_01 (Rico Cilliers) and rock_09 (Jenelle van Heerden), CC0. Their light and shade only: each place
gives its own stone's colour.
  blender -b --factory-startup -P assets-src/nature/stones.py     shapes
  python3 assets-src/nature/stones.py                              maps, side by side"""
import json, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
OUT = os.path.join(ROOT, 'packages/nature/src')
if 'bpy' in sys.modules or 'lender' in sys.executable or any(a.endswith('blender') for a in sys.argv[:1]):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'apps/jerusalem/public/models/rocks.glb'))
    out = {}
    for k, o in enumerate(sorted((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: o.name)):
        m = o.data; m.calc_loop_triangles(); W = o.matrix_world; key = {}; p, n, u, ix = [], [], [], []
        uv = m.uv_layers[0].data
        for t in m.loop_triangles:
            for l in t.loops:
                v = m.vertices[m.loops[l].vertex_index]; a = (v.index, round(uv[l].uv[0], 4), round(uv[l].uv[1], 4))
                if a not in key:
                    key[a] = len(p) // 3; c = W @ v.co; q = (W.to_3x3() @ m.loops[l].normal).normalized()
                    p += [round(c.x, 4), round(c.z, 4), round(c.y, 4)]; n += [round(q.x, 3), round(q.z, 3), round(q.y, 3)]
                    u += [round((uv[l].uv[0] % 1 + k) / 2, 4), round(uv[l].uv[1] % 1, 4)]
                ix.append(key[a])
        out[o.name] = dict(p=p, n=n, u=u, i=ix); print(o.name, len(ix) // 3)
    json.dump(out, open(os.path.join(OUT, 'stones.json'), 'w'), separators=(',', ':'))
else:
    import numpy as np
    from PIL import Image
    s = np.zeros((512, 1024))
    for k, name in enumerate(('rockA', 'rockB')):
        a = np.asarray(Image.open(os.path.join(ROOT, f'apps/jerusalem/public/tex/{name}_albedo.jpg')).convert('L').resize((512, 512))).astype(float) / 255
        s[:, k * 512:(k + 1) * 512] = np.clip((a / np.median(a)) ** 1.5 * .5, 0, 1)      # .5 is the stone's own colour
    Image.fromarray((s * 255).astype('uint8')).convert('RGB').save(os.path.join(OUT, 'stones.webp'), quality=84)

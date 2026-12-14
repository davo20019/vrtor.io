"""Jerusalem (/jerusalem): limestone outcrops and loose stones from photo-scanned rocks (Poly Haven, CC0).

Two scans: boulder_01 (Rico Cilliers) and rock_09 (Jenelle van Heerden), from https://polyhaven.com, CC0, the 1k glTF
downloads kept outside the repo in ~/projects/vrtor-notes/jerusalem/raw/polyhaven/<name>/ (RAW below).

Two steps, one file:
  blender -b -P assets-src/jerusalem/rocks.py        the shapes: each scan decimated to 120 and 80 triangles, scaled to
                                                     1 m across, its foot at 0; apps/jerusalem/public/models/rocks.glb
                                                     with meshes 'rockA' and 'rockB' (their UVs kept for the maps)
  uv run --with numpy --with pillow assets-src/jerusalem/rocks.py
                                                     the maps: the scans' own normal maps, and their colour maps turned to
                                                     the Judean hills' limestone (the meleke and mizzi weather grey-white
                                                     with darker pits and lichen; the scans are brown sandstone and
                                                     dolerite, so only their light and shade is kept), 512 px:
                                                     apps/jerusalem/public/tex/rockA_albedo.jpg, rockA_normal.jpg, ...
"""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.expanduser('~/projects/vrtor-notes/jerusalem/raw/polyhaven')
PUB = os.path.join(HERE, '../../apps/jerusalem/public')
SCANS = [('rockA', 'boulder_01', 120), ('rockB', 'rock_09', 80)]   # triangles: the normal maps carry the rest

if 'bpy' in sys.modules or os.path.basename(sys.argv[0]).lower().startswith('blender'):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    out = []
    for name, scan, tris in SCANS:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(RAW, scan, f'{scan}_1k.gltf'))
        objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = name; o.parent = None
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        m = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
        m = o.modifiers.new('w', 'WELD'); m.merge_threshold = 0.0005; bpy.ops.object.modifier_apply(modifier='w')   # scans come in UV islands
        for _ in range(6):                                      # collapse stops short on a scan's seams: repeat
            if len(o.data.polygons) <= tris * 1.1: break
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(o.data.polygons); m.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier='d')
        # 1 m across its widest, its foot at 0 (z up here; the exporter turns it y up), centred.
        xs = [v.co.x for v in o.data.vertices]; ys = [v.co.y for v in o.data.vertices]; zs = [v.co.z for v in o.data.vertices]
        s = 1.0 / max(max(xs) - min(xs), max(ys) - min(ys))
        cx, cy, z0 = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, min(zs)
        for v in o.data.vertices: v.co.x, v.co.y, v.co.z = (v.co.x - cx) * s, (v.co.y - cy) * s, (v.co.z - z0) * s
        for p in o.data.polygons: p.use_smooth = True
        o.data.materials.clear(); o.data.materials.append(bpy.data.materials.new(name))
        print(name, len(o.data.polygons), 'faces, height', round((max(zs) - z0) * s, 2))
        out.append(o)
    for o in list(bpy.data.objects):
        if o not in out: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='SELECT')
    path = os.path.join(PUB, 'models/rocks.glb')
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_draco_mesh_compression_enable=True,
                              export_normals=True, export_texcoords=True, export_materials='EXPORT', export_apply=True)
    print('wrote', path, os.path.getsize(path))
else:
    import numpy as np
    from PIL import Image
    for name, scan, _ in SCANS:
        d = np.asarray(Image.open(os.path.join(RAW, scan, 'textures', f'{scan}_diff_1k.jpg')).convert('RGB')).astype(np.float32) / 255
        lum = d @ np.array([0.3, 0.55, 0.15])
        lo, hi = np.percentile(lum, 3), np.percentile(lum, 97)
        t = np.clip((lum - lo) / (hi - lo), 0, 1)[..., None]
        # Pits and cracks dark grey, faces pale grey-cream (photographs of the outcrops on the Mount of Olives' slopes).
        dark, light = np.array([92, 88, 80]), np.array([206, 200, 186])
        rgb = dark + (light - dark) * t ** 0.8
        Image.fromarray(rgb.astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(os.path.join(PUB, f'tex/{name}_albedo.jpg'), quality=86)
        n = Image.open(os.path.join(RAW, scan, 'textures', f'{scan}_nor_gl_1k.jpg')).convert('RGB').resize((512, 512), Image.LANCZOS)
        n.save(os.path.join(PUB, f'tex/{name}_normal.jpg'), quality=90)
        print('wrote', name)

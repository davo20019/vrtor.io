"""Atlas assembly and GLB export."""
import bpy, os, json
import numpy as np
import paint as PT, matl, pieces as P


class Atlas:
    def __init__(self, size=2048, tile=512):
        self.size = size; self.tile = tile; self.n = size // tile
        self.img = np.zeros((size, size, 3), np.float32) + 0.25
        self.used = 0

    def place(self, tile_img, cells=1):
        """Put a tile (cells x cells tiles) and return its (u0,v0,scale) in atlas uv."""
        n = self.n
        i = self.used
        c = i % n; r = i // n
        t = self.tile
        h = tile_img.shape[0]
        self.img[r * t:r * t + h, c * t:c * t + h] = tile_img
        self.used += cells
        return (c * t / self.size, r * t / self.size, (h / self.size))

    def place_at(self, tile_img, col, row):
        t = self.tile; h, w = tile_img.shape[:2]
        self.img[row * t:row * t + h, col * t:col * t + w] = tile_img
        return (col * t / self.size, row * t / self.size, h / self.size)


def remap_uv(obj, off):
    u0, v0, s = off
    me = obj.data
    uvt = me.uv_layers['TILE']
    for l in uvt.data:
        l.uv = (u0 + l.uv[0] * s, v0 + l.uv[1] * s)


def finalize(obj, name):
    """Keep only the atlas UV, triangulate, drop helper attributes."""
    me = obj.data
    for uv in list(me.uv_layers):
        if uv.name != 'TILE':
            me.uv_layers.remove(uv)
    me.uv_layers['TILE'].name = 'UVMap'
    for a in list(me.attributes):
        if a.name in ('src',):
            me.attributes.remove(a)
    # stray vertices at the exact origin (a piece row that failed to place) would draw spikes to the floor
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me)
    bad = [v for v in bm.verts if v.co.length < 1e-5]
    if bad:
        print('finalize: removed', len(bad), 'vertices at the origin from', name)
        bmesh.ops.delete(bm, geom=bad, context='VERTS')
        bm.to_mesh(me)
    bm.free()
    obj.name = name; me.name = name
    return obj


def decimate_static(obj, target, name):
    o = obj.copy(); o.data = obj.data.copy(); o.name = name
    bpy.context.scene.collection.objects.link(o)
    n = P.tri_count(o)
    if n > target:
        md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = target / n
        md.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.ops.object.modifier_apply(modifier='dec')
    o.data.validate(verbose=False, clean_customdata=False)
    return o


def export_glb(objs, path, extra_select=(), animations=False, jpeg_quality=88):
    bpy.ops.object.select_all(action='DESELECT')
    for o in list(objs) + list(extra_select):
        o.hide_set(False); o.hide_render = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
              export_texcoords=True, export_normals=True, export_yup=True,
              export_image_format='JPEG', export_jpeg_quality=jpeg_quality,
              export_animations=animations, export_skins=animations or any(o.type == 'ARMATURE' for o in extra_select),
              export_morph=False, export_extras=False)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError:
        kw.pop('export_jpeg_quality', None)
        bpy.ops.export_scene.gltf(**kw)

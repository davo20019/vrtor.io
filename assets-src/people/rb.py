"""Loading Microsoft Rocketbox avatars (MIT) into Blender with their colour textures."""
import os
from pathlib import Path
try:
    import bpy
except ImportError:      # atlas.py only needs SRC
    bpy = None

SRC = Path(os.environ.get('PEOPLE_SRC', Path.home() / 'projects/vrtor-notes/people/src')) / 'rb'


def load(name):
    """Imports Assets/.../<name>/Export/<name>.fbx; returns (armature, mesh). Mesh materials get their *_color.tga."""
    before = set(bpy.data.objects)
    fbx = next((SRC / name / 'Export').glob('*.fbx'))
    bpy.ops.import_scene.fbx(filepath=str(fbx), use_anim=False)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type == 'EMPTY':
            bpy.data.objects.remove(o)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    mesh = next(o for o in new if o.type == 'MESH')
    tex = SRC / name / 'Textures'
    for slot in mesh.material_slots:
        part = slot.material.name.split('_')[-1]
        f = next((p for p in tex.glob('*_color*.tga') if p.stem.split('_')[1] == part), None)
        m = bpy.data.materials.new(f'{name}-{part}')
        m.use_nodes = True
        nt = m.node_tree
        b = nt.nodes['Principled BSDF']
        b.inputs['Roughness'].default_value = 0.7
        if f:
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(str(f), check_existing=True)
            nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
            if part == 'opacity':
                nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
        m['part'] = part
        m['image'] = str(f) if f else ''
        slot.material = m
    return arm, mesh

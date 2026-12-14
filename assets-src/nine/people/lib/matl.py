"""One material per GLB: base colour atlas, rough cloth/skin."""
import bpy


def atlas_material(name, img, uv='TILE', rough=0.78, alpha_clip=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img
    uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = uv
    nt.links.new(uvn.outputs[0], tx.inputs[0])
    nt.links.new(tx.outputs[0], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = 0.0
    if 'Specular IOR Level' in bs.inputs:
        bs.inputs['Specular IOR Level'].default_value = 0.35
    nt.links.new(bs.outputs[0], out.inputs[0])
    if alpha_clip:
        nt.links.new(tx.outputs[1], bs.inputs['Alpha'])
        try:
            m.blend_method = 'CLIP'
        except Exception:
            pass
    return m


def set_material(obj, m):
    obj.data.materials.clear()
    obj.data.materials.append(m)
    for p in obj.data.polygons:
        p.material_index = 0

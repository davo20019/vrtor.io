import bpy,sys
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; D,pre,out=a[:3]
bpy.ops.wm.open_mainfile(filepath=f'{D}/{pre}_low.blend'); s=bpy.context.scene
m=bpy.data.materials.new('t'); m.use_nodes=True; nt=m.node_tree; p=nt.nodes['Principled BSDF']; p.inputs['Roughness'].default_value=.7
def tx(n,c): t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'{D}/{pre}_{n}.png'); t.image.colorspace_settings.name=c; return t
c=tx('col','sRGB'); o=tx('ao','Non-Color'); mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.8; nt.links.new(c.outputs[0],mx.inputs[6]); nt.links.new(o.outputs[0],mx.inputs[7]); nt.links.new(mx.outputs[2],p.inputs['Base Color'])
nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tx('nor','Non-Color').outputs[0],nm.inputs['Color']); nt.links.new(nm.outputs[0],p.inputs['Normal'])
for ob in s.objects:
    if ob.type=='MESH' and ob.name=='lo': ob.data.materials.clear(); ob.data.materials.append(m)
s.render.engine='BLENDER_EEVEE'; w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.62,.8,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
L=bpy.data.lights.new('s','SUN'); L.energy=4.5; L.color=(1,.9,.75); L.angle=.02; lo=bpy.data.objects.new('s',L); s.collection.objects.link(lo); lo.rotation_euler=(.95,.0,.75)
me=bpy.data.meshes.new('g'); me.from_pydata([(-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0)],[],[(0,1,2,3)]); ob=bpy.data.objects.new('g',me); s.collection.objects.link(ob); g=bpy.data.materials.new('g'); g.use_nodes=True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.12,.10,.06,1); me.materials.append(g)
cd=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cd); s.collection.objects.link(co); s.camera=co; s.render.resolution_x=1100; s.render.resolution_y=760; s.view_settings.view_transform='AgX'
B=lambda p:Vector((p[0],-p[2],p[1]))
for sp in a[3:]:
    q=sp.split(':'); e=B(list(map(float,q[1].split(',')))); t=B(list(map(float,q[2].split(',')))); cd.lens=float(q[3]) if len(q)>3 else 40
    co.location=e; co.rotation_euler=(t-e).to_track_quat('-Z','Y').to_euler(); s.render.filepath=f'{out}-{q[0]}.png'; bpy.ops.render.render(write_still=True)

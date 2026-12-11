# The mammoth scan has shape but no colour, so its colour is ours: old brown bone, paler worn edges, yellow-brown ivory.
import bpy,sys,numpy as np
D=sys.argv[sys.argv.index('--')+1]; bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
d=np.load(D+'/mam_posed.npz'); V,F=d['V'],d['F']; U=np.load(D+'/woolly.npz')['U']; B=np.stack([V[:,0],-V[:,2],V[:,1]],1)
me=bpy.data.meshes.new('m'); me.vertices.add(len(B)); me.vertices.foreach_set('co',B.astype('f4').ravel()); me.loops.add(len(F)*3); me.loops.foreach_set('vertex_index',F.astype('i4').ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,len(F)*3,3,dtype='i4')); uv=me.uv_layers.new(name='u'); q=U[F.ravel()].copy(); q[:,1]=1-q[:,1]; uv.data.foreach_set('uv',q.astype('f4').ravel()); me.update()
o=bpy.data.objects.new('m',me); s.collection.objects.link(o); c=V[F].mean(1); tk=(((c[:,1]<2.36)&(c[:,2]>1.0)&(abs(c[:,0])>.12))|(c[:,2]>1.36)).astype('f4')
at=me.attributes.new('tk','FLOAT','FACE'); at.data.foreach_set('value',tk)
m=bpy.data.materials.new('b'); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; N.clear(); L=nt.links; me.materials.append(m)
def nd(t,**k):
    n=N.new(t)
    for a,v in k.items(): setattr(n,a,v)
    return n
tc=nd('ShaderNodeTexCoord')
def noise(sc,det=5,vec=None): n=nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=sc; n.inputs['Detail'].default_value=det; L.new(vec or tc.outputs['Object'],n.inputs['Vector']); return n.outputs['Fac']
def ramp(x,*st):
    r=nd('ShaderNodeValToRGB'); L.new(x,r.inputs[0]); e=r.color_ramp.elements
    while len(e)<len(st): e.new(.5)
    for i,(p,col) in enumerate(st): e[i].position=p; e[i].color=(*[((v/255+.055)/1.055)**2.4 for v in col],1)
    return r.outputs[0]
def mix(f,a,b,mode='MIX'):
    n=nd('ShaderNodeMix',data_type='RGBA',blend_type=mode)
    if isinstance(f,float): n.inputs[0].default_value=f
    else: L.new(f,n.inputs[0])
    L.new(a,n.inputs[6]); L.new(b,n.inputs[7]); return n.outputs[2]
im=bpy.data.images.load(D+'/woolly-0.jpeg'); im.colorspace_settings.name='Non-Color'; ao=nd('ShaderNodeTexImage'); ao.image=im; um=nd('ShaderNodeUVMap',uv_map='u'); L.new(um.outputs[0],ao.inputs[0])
sep=nd('ShaderNodeSeparateColor'); L.new(ao.outputs[0],sep.inputs[0]); A=sep.outputs[0]
bone=ramp(noise(2.2),(.25,(116,88,60)),(.5,(150,120,86)),(.75,(176,148,112))); spot=ramp(noise(16,6),(.35,(120,96,72)),(.65,(200,190,176))); bone=mix(.35,bone,spot,'OVERLAY')
mp=nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(26,26,26); L.new(tc.outputs['Object'],mp.inputs[0]); iv=ramp(noise(1,6,mp.outputs[0]),(.3,(188,164,124)),(.5,(200,178,138)),(.7,(212,194,156))); iv2=ramp(noise(1.6,3),(.35,(206,182,146)),(.65,(236,222,196))); iv=mix(.5,iv,iv2,'MULTIPLY'); g=nd('ShaderNodeGamma'); L.new(iv,g.inputs[0]); g.inputs[1].default_value=.72; iv=g.outputs[0]
t=nd('ShaderNodeAttribute',attribute_name='tk'); col=mix(t.outputs['Fac'],bone,iv); aor=ramp(A,(.15,(70,46,30)),(.55,(206,190,172)),(.9,(255,250,242))); col=mix(1.0,col,aor,'MULTIPLY')
em=nd('ShaderNodeEmission'); L.new(col,em.inputs[0]); out=nd('ShaderNodeOutputMaterial'); L.new(em.outputs[0],out.inputs[0])
ti=nd('ShaderNodeTexImage'); img=bpy.data.images.new('o',4096,4096); ti.image=img; N.active=ti; s.render.engine='CYCLES'; s.cycles.samples=2; s.render.bake.margin=8; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.bake(type='EMIT'); img.filepath_raw=D+'/mam_bone_col.png'; img.file_format='PNG'; img.save()

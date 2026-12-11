# The Triceratops' skin: high mesh -> light mesh (half, mirrored), procedural scales and colour baked to textures.
import bpy, sys, numpy as np, time
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; D=a[0]; RES=int(a[1]) if len(a)>1 else 2048
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; col=s.collection
d=np.load(D+'/mam_flesh.npz'); V=d['V']; F=d['F']
def mk(n,V,F):
    B=np.stack([V[:,0],-V[:,2],V[:,1]],1); me=bpy.data.meshes.new(n); me.vertices.add(len(B)); me.vertices.foreach_set('co',B.astype('f4').ravel()); me.loops.add(len(F)*3); me.loops.foreach_set('vertex_index',F.astype('i4').ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,len(F)*3,3,dtype='i4')); me.update(); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); o=bpy.data.objects.new(n,me); col.objects.link(o); return o
hi=mk('hi',V,F)
for n in('head','trunkt'):
    at=hi.data.attributes.new(n,'FLOAT','POINT'); at.data.foreach_set('value',d[n].astype('f4'))
hi.data.update()
def sel(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for x in o: x.select_set(True)
    bpy.context.view_layer.objects.active=o[-1]
# ---- smooth the high mesh a little
sel(hi); m=hi.modifiers.new('s','SMOOTH'); m.iterations=4; m.factor=.5; bpy.ops.object.modifier_apply(modifier='s')
# ---- light mesh: cut in half, thin out (denser on the head), unwrap, mirror
lo=hi.copy(); lo.data=hi.data.copy(); lo.name='lo'; col.objects.link(lo); sel(lo)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.object.mode_set(mode='OBJECT')
vg=lo.vertex_groups.new(name='w'); hd=np.zeros(len(lo.data.vertices),'f4'); lo.data.attributes['head'].data.foreach_get('value',hd); co=np.zeros(len(hd)*3,'f4'); lo.data.vertices.foreach_get('co',co); co=co.reshape(-1,3)
w=np.clip(1-.8*hd,0.12,1)
for q in np.unique(np.round(w,2)): vg.add(np.where(np.round(w,2)==q)[0].tolist(),float(q),'REPLACE')
dm=lo.modifiers.new('d','DECIMATE'); dm.ratio=26000/len(lo.data.polygons); dm.vertex_group='w'; dm.vertex_group_factor=.9; bpy.ops.object.modifier_apply(modifier='d')
for at in list(lo.data.attributes):
    if at.name in('head','trunkt'): lo.data.attributes.remove(at)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0005); bpy.ops.uv.smart_project(angle_limit=1.22,island_margin=.0015,area_weight=.3,scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0012,rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
print('LOW tris',len(lo.data.polygons),'uv area')
# ---- procedural skin on the high mesh
mat=bpy.data.materials.new('skin'); mat.use_nodes=True; nt=mat.node_tree; N=nt.nodes; N.clear(); L=nt.links
def nd(t,**k):
    n=N.new(t)
    for q,v in k.items():
        if q.startswith('i_'): n.inputs[q[2:].replace('_',' ')].default_value=v
        else: setattr(n,q,v)
    return n
def M(op,x,y=None,z=None,clamp=False):
    n=N.new('ShaderNodeMath'); n.operation=op; n.use_clamp=clamp
    for i,v in enumerate((x,y,z)):
        if v is None: continue
        if hasattr(v,'is_output') or isinstance(v,bpy.types.NodeSocket): L.new(v,n.inputs[i])
        else: n.inputs[i].default_value=v
    return n.outputs[0]
def ramp(x,lo_,hi_): n=N.new('ShaderNodeMapRange'); n.interpolation_type='SMOOTHSTEP'; L.new(x,n.inputs[0]); n.inputs[1].default_value=lo_; n.inputs[2].default_value=hi_; return n.outputs[0]
def mix(f,a_,b_):
    n=N.new('ShaderNodeMix'); n.data_type='RGBA'
    if isinstance(f,bpy.types.NodeSocket): L.new(f,n.inputs[0])
    else: n.inputs[0].default_value=f
    for i,v in((6,a_),(7,b_)):
        if isinstance(v,bpy.types.NodeSocket): L.new(v,n.inputs[i])
        else: n.inputs[i].default_value=(*[((c/255)/12.92 if c<=10 else ((c/255+.055)/1.055)**2.4) for c in v],1)
    return n.outputs[2]
def attr(n_): n=nd('ShaderNodeAttribute',attribute_name=n_); return n.outputs['Fac']
geo=nd('ShaderNodeTexCoord'); P=geo.outputs['Object']; sx=nd('ShaderNodeSeparateXYZ'); L.new(P,sx.inputs[0]); X=M('ABSOLUTE',sx.outputs[0]); Yf=M('MULTIPLY',sx.outputs[1],-1); Zu=sx.outputs[2]
def noise(scale,detail=4,rough=.55,vec=None,out='Fac'): n=nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail; n.inputs['Roughness'].default_value=rough; L.new(vec or P,n.inputs['Vector']); return n.outputs[out]
def warp(amount,scale):
    nn=noise(scale,2,out='Color'); s1=N.new('ShaderNodeVectorMath'); s1.operation='SUBTRACT'; L.new(nn,s1.inputs[0]); s1.inputs[1].default_value=(.5,.5,.5); s2=N.new('ShaderNodeVectorMath'); s2.operation='SCALE'; L.new(s1.outputs[0],s2.inputs[0]); s2.inputs['Scale'].default_value=amount; s3=N.new('ShaderNodeVectorMath'); s3.operation='ADD'; L.new(P,s3.inputs[0]); L.new(s2.outputs[0],s3.inputs[1]); return s3.outputs[0]
def voro(scale,vec,feature='DISTANCE_TO_EDGE',out='Distance',rnd=.85): n=nd('ShaderNodeTexVoronoi',feature=feature); n.inputs['Scale'].default_value=scale; n.inputs['Randomness'].default_value=rnd; L.new(vec,n.inputs['Vector']); return n.outputs[out]
head,trunkt=[attr(x) for x in('head','trunkt')]
W=warp(.04,5)
def strands(sx_,sy_,sz_,amt): 
    mp=nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(sx_,sy_,sz_); L.new(warp(amt,3),mp.inputs[0]); n=nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1; n.inputs['Detail'].default_value=3; L.new(mp.outputs[0],n.inputs['Vector']); return n.outputs['Fac']
st=strands(95,95,7,.14); clump=strands(16,16,2.2,.25)
skin=M('MAXIMUM',ramp(trunkt,.86,.97),M('SUBTRACT',1,ramp(Zu,.05,.13)))
wr=nd('ShaderNodeMapping'); wr.inputs['Scale'].default_value=(5,5,40); L.new(P,wr.inputs[0]); wn=nd('ShaderNodeTexNoise'); wn.inputs['Scale'].default_value=1; L.new(wr.outputs[0],wn.inputs['Vector']); ring=M('MULTIPLY',ramp(wn.outputs['Fac'],.35,.6),ramp(trunkt,.05,.2))
hgt=M('ADD',M('MULTIPLY',st,.010),M('MULTIPLY',clump,.045)); hgt=M('MULTIPLY',hgt,M('SUBTRACT',1,M('MULTIPLY',skin,.8))); hgt=M('ADD',hgt,M('MULTIPLY',ring,.012)); hgt=M('ADD',hgt,M('MULTIPLY',voro(60,W),.004))
bump=nd('ShaderNodeBump'); bump.inputs['Strength'].default_value=1; bump.inputs['Distance'].default_value=1; L.new(hgt,bump.inputs['Height'])
blot=noise(1.3,4)
c=mix(ramp(blot,.3,.7),(76,56,38),(88,66,46)); c=mix(M('MULTIPLY',ramp(st,.4,.65),.5),c,(112,85,58)); c=mix(M('MULTIPLY',M('SUBTRACT',1,ramp(clump,.3,.5)),.45),c,(58,43,30))   # the under-coat: hair-coloured, so that a gap in the long hair is still hair
c=mix(skin,c,(74,62,54)); c=mix(M('MULTIPLY',M('SUBTRACT',1,ramp(M('ADD',Zu,M('MULTIPLY',noise(6,3),.3)),.1,.4)),.6),c,(104,88,66))
eyep=nd('ShaderNodeVectorMath',operation='DISTANCE'); X2=M('ABSOLUTE',M('SUBTRACT',sx.outputs[0],.05)); cm=nd('ShaderNodeCombineXYZ'); L.new(X2,cm.inputs[0]); L.new(sx.outputs[1],cm.inputs[1]); L.new(Zu,cm.inputs[2]); L.new(cm.outputs[0],eyep.inputs[0]); eyep.inputs[1].default_value=(.36,-1.06,2.935); c=mix(M('MULTIPLY',M('SUBTRACT',1,ramp(eyep.outputs['Value'],.05,.12)),.85),c,(44,34,28))
em=nd('ShaderNodeEmission'); L.new(c,em.inputs[0]); bs=nd('ShaderNodeBsdfPrincipled'); L.new(bump.outputs[0],bs.inputs['Normal']); out=nd('ShaderNodeOutputMaterial')
hi.data.materials.append(mat)
# ---- bake
s.render.engine='CYCLES'; s.cycles.samples=6; s.cycles.use_denoising=False
try:
    pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(x,'use',True) for x in pr.devices]; s.cycles.device='GPU'
except Exception as e: print('cpu',e)
bk=s.render.bake; bk.use_selected_to_active=True; bk.cage_extrusion=.035; bk.max_ray_distance=.09; bk.margin=12; bk.margin_type='EXTEND'
lm=bpy.data.materials.new('low'); lm.use_nodes=True; lo.data.materials.clear(); lo.data.materials.append(lm); ti=lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active=ti
def bake(n,kind,srgb,samples):
    im=bpy.data.images.new(n,RES,RES,alpha=False,float_buffer=False); im.colorspace_settings.name='sRGB' if srgb else 'Non-Color'; ti.image=im; sel(hi,lo); s.cycles.samples=samples; t=time.time(); bpy.ops.object.bake(type=kind); im.filepath_raw=f'{D}/mam_{n}.png'; im.file_format='PNG'; im.save(); print('BAKE',n,round(time.time()-t))
L.new(em.outputs[0],out.inputs[0]); bake('col','EMIT',True,4)
L.new(bs.outputs[0],out.inputs[0]); bake('nor','NORMAL',False,6)
bake('ao','AO',False,24)
# ---- whole again
sel(lo); 
bpy.data.objects.remove(hi); bpy.ops.wm.save_as_mainfile(filepath=D+'/mam_low.blend'); print('FULL',len(lo.data.polygons),len(lo.data.vertices))

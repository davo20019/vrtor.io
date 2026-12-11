# The Triceratops' skin: high mesh -> light mesh (half, mirrored), procedural scales and colour baked to textures.
import bpy, sys, numpy as np, time
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; D=a[0]; RES=int(a[1]) if len(a)>1 else 2048
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; col=s.collection
d=np.load(D+'/tri_flesh.npz'); V=d['V']; F=d['F']
def mk(n,V,F):
    B=np.stack([V[:,0],-V[:,2],V[:,1]],1); me=bpy.data.meshes.new(n); me.vertices.add(len(B)); me.vertices.foreach_set('co',B.astype('f4').ravel()); me.loops.add(len(F)*3); me.loops.foreach_set('vertex_index',F.astype('i4').ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,len(F)*3,3,dtype='i4')); me.update(); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); o=bpy.data.objects.new(n,me); col.objects.link(o); return o
hi=mk('hi',V,F)
for n in('horn','hornt','beak','hoof','frill','rim','head'):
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
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.bisect(plane_co=(0,0,0),plane_no=(1,0,0),clear_inner=True); bpy.ops.object.mode_set(mode='OBJECT')
vg=lo.vertex_groups.new(name='w'); hd=np.zeros(len(lo.data.vertices),'f4'); lo.data.attributes['head'].data.foreach_get('value',hd); co=np.zeros(len(hd)*3,'f4'); lo.data.vertices.foreach_get('co',co); co=co.reshape(-1,3)
w=np.clip(1-.72*hd-.35*(co[:,2]<.25),0.12,1)
for q in np.unique(np.round(w,2)): vg.add(np.where(np.round(w,2)==q)[0].tolist(),float(q),'REPLACE')
dm=lo.modifiers.new('d','DECIMATE'); dm.ratio=17500/len(lo.data.polygons); dm.vertex_group='w'; dm.vertex_group_factor=.9; bpy.ops.object.modifier_apply(modifier='d')
for at in list(lo.data.attributes):
    if at.name in('horn','hornt','beak','hoof','frill','rim','head'): lo.data.attributes.remove(at)
# snap the cut to the middle plane
for v in lo.data.vertices:
    if abs(v.co.x)<.004: v.co.x=0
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
horn,hornt,beak,hoof,frill,rim,head=[attr(x) for x in('horn','hornt','beak','hoof','frill','rim','head')]
ker=M('MAXIMUM',M('MAXIMUM',horn,beak),hoof)
W=warp(.05,5)
# three sizes of scale: pebbles on the head and limbs, polygons on the trunk, big knobbed scales scattered among them
trunk=M('MULTIPLY',ramp(Zu,.75,1.35),M('SUBTRACT',1,head)); trunk=M('MULTIPLY',trunk,ramp(noise(1.3,2),.25,.55))
def cell(scale,edge): e=voro(scale,W); return ramp(e,0,edge)
small=cell(70,.22); med=cell(34,.2); big=cell(21,.18)
body=M('ADD',M('MULTIPLY',small,M('SUBTRACT',1,trunk)),M('MULTIPLY',M('ADD',M('MULTIPLY',big,.65),M('MULTIPLY',med,.35)),trunk))
feat=voro(3.7,warp(.12,2),'F1','Distance',.8); featm=M('MULTIPLY',M('SUBTRACT',1,ramp(feat,.20,.23)),M('MULTIPLY',ramp(Zu,1.3,1.55),M('SUBTRACT',1,head)))
fsel=nd('ShaderNodeSeparateColor'); L.new(voro(3.7,warp(.12,2),'F1','Color',.8),fsel.inputs[0]); fsel=ramp(fsel.outputs[0],.22,.24); featm=M('MULTIPLY',featm,fsel)
knob=M('ADD',M('MULTIPLY',M('SUBTRACT',1,ramp(feat,.0,.22)),.45),M('MULTIPLY',M('SUBTRACT',1,ramp(feat,.0,.085)),.75)); ring=M('MULTIPLY',M('MULTIPLY',ramp(feat,.19,.215),M('SUBTRACT',1,ramp(feat,.225,.255))),fsel)
# frill: smaller scales, with long shallow grooves running out to the rim
# wrinkles: where skin folds at the joints, neck and tail root
wv=noise(3.2,5,.6); 
def fold(scale,axis_stretch): 
    mp=nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value=axis_stretch; L.new(P,mp.inputs[0]); n=nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=3; n.inputs['Distortion'].default_value=.6; L.new(mp.outputs[0],n.inputs['Vector']); x=M('ABSOLUTE',M('SUBTRACT',n.outputs['Fac'],.5)); return ramp(x,0,.10)
limb=fold(3.0,(1.2,1.2,5.5)); side=fold(2.6,(1,4.5,1.2))
lowleg=M('SUBTRACT',1,ramp(Zu,.9,1.25)); nk=M('MULTIPLY',ramp(Yf,1.75,2.05),M('SUBTRACT',1,head)); tl=M('SUBTRACT',1,ramp(Yf,-.7,-.2)); arm=M('MULTIPLY',ramp(Yf,1.0,1.25),M('SUBTRACT',1,ramp(Yf,1.75,2.0)))
hgt=M('MULTIPLY',M('MULTIPLY',body,.006),M('SUBTRACT',1,featm))
hgt=M('ADD',hgt,M('MULTIPLY',M('MULTIPLY',knob,featm),.05)); hgt=M('SUBTRACT',hgt,M('MULTIPLY',M('MULTIPLY',ring,M('SUBTRACT',1,head)),M('MULTIPLY',ramp(Zu,1.3,1.55),.004)))
hgt=M('ADD',hgt,M('MULTIPLY',M('MULTIPLY',limb,lowleg),.012)); hgt=M('ADD',hgt,M('MULTIPLY',M('MULTIPLY',side,M('MAXIMUM',M('MAXIMUM',nk,tl),M('MULTIPLY',arm,.8))),.012))
hgt=M('ADD',hgt,M('MULTIPLY',noise(2.2,4),.016))
# horn, beak and hoof: fine growth lines along their length instead of scales
mp=nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(60,4,60); L.new(P,mp.inputs[0]); fib=noise(1,4,.6,mp.outputs[0]); hk=M('ADD',M('MULTIPLY',fib,.006),M('MULTIPLY',noise(9,3),.006))
hgt=M('ADD',M('MULTIPLY',hgt,M('SUBTRACT',1,ker)),M('MULTIPLY',hk,ker)); hgt=M('ADD',hgt,M('MULTIPLY',M('MAXIMUM',beak,hoof),.012))
bump=nd('ShaderNodeBump'); bump.inputs['Strength'].default_value=1; bump.inputs['Distance'].default_value=1; L.new(hgt,bump.inputs['Height'])
# colour (ours): dark above, pale below, rusty frill, dark horn
blot=noise(1.1,5,.6); up=M('ADD',Zu,M('MULTIPLY',M('SUBTRACT',blot,.5),1.1))
c=mix(ramp(up,.85,1.7),(150,128,98),(112,92,66)); c=mix(ramp(up,1.75,2.6),c,(70,56,42))
bands=ramp(M('ADD',M('SINE',M('ADD',M('MULTIPLY',Yf,7.5),M('MULTIPLY',noise(.9,3),9))),M('MULTIPLY',M('SUBTRACT',blot,.5),2.4)),.35,1.0); c=mix(M('MULTIPLY',M('MULTIPLY',bands,.42),M('MULTIPLY',ramp(Zu,1.2,1.9),M('SUBTRACT',1,head))),c,(58,46,36))
c=mix(M('MULTIPLY',head,.55),c,(104,80,56)); fr=M('MULTIPLY',frill,ramp(noise(2.6,4),.3,.65)); c=mix(M('MULTIPLY',fr,.75),c,(134,72,42)); c=mix(M('MULTIPLY',rim,.6),c,(62,44,34))
eyep=nd('ShaderNodeVectorMath',operation='DISTANCE'); cm=nd('ShaderNodeCombineXYZ'); L.new(X,cm.inputs[0]); L.new(sx.outputs[1],cm.inputs[1]); L.new(Zu,cm.inputs[2]); L.new(cm.outputs[0],eyep.inputs[0]); eyep.inputs[1].default_value=(.34,-3.32,1.76); c=mix(M('MULTIPLY',M('SUBTRACT',1,ramp(eyep.outputs['Value'],.07,.17)),.6),c,(48,38,32))
tone=voro(21,W,'F1','Color'); tsep=nd('ShaderNodeSeparateColor'); L.new(tone,tsep.inputs[0]); tone2=voro(70,W,'F1','Color'); ts2=nd('ShaderNodeSeparateColor'); L.new(tone2,ts2.inputs[0])
val=M('ADD',1.08,M('MULTIPLY',tsep.outputs[0],.2)); val=M('ADD',val,M('MULTIPLY',ts2.outputs[1],.14)); val=M('MULTIPLY',val,M('ADD',.62,M('MULTIPLY',body,.42))); val=M('MULTIPLY',val,M('ADD',.82,M('MULTIPLY',noise(14,3),.36)))
val=M('MULTIPLY',val,M('SUBTRACT',1,M('MULTIPLY',M('SUBTRACT',M('MULTIPLY',M('MULTIPLY',ring,ramp(Zu,1.3,1.55)),M('SUBTRACT',1,head)),M('MULTIPLY',featm,M('MULTIPLY',knob,.9))),.3)))
hs=nd('ShaderNodeVectorMath',operation='SCALE'); L.new(c,hs.inputs[0]); L.new(val,hs.inputs['Scale']); c=hs.outputs[0]
mud=M('MULTIPLY',M('SUBTRACT',1,ramp(M('ADD',Zu,M('MULTIPLY',M('SUBTRACT',noise(5,4),.5),.9)),.08,.62)),.75); c=mix(mud,c,(108,92,72))
kc=mix(ramp(hornt,.25,.95),(96,82,64),(40,34,30)); kc=mix(M('MULTIPLY',ramp(fib,.35,.65),.35),kc,(128,112,88)); kc=mix(hoof,kc,(58,50,42)); kc=mix(M('MULTIPLY',beak,.8),kc,(70,60,48)); c=mix(ker,c,kc)
mouth=None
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
    im=bpy.data.images.new(n,RES,RES,alpha=False,float_buffer=False); im.colorspace_settings.name='sRGB' if srgb else 'Non-Color'; ti.image=im; sel(hi,lo); s.cycles.samples=samples; t=time.time(); bpy.ops.object.bake(type=kind); im.filepath_raw=f'{D}/tri_{n}.png'; im.file_format='PNG'; im.save(); print('BAKE',n,round(time.time()-t))
L.new(em.outputs[0],out.inputs[0]); bake('col','EMIT',True,4)
L.new(bs.outputs[0],out.inputs[0]); bake('nor','NORMAL',False,6)
bake('ao','AO',False,24)
# ---- whole again
sel(lo); m=lo.modifiers.new('m','MIRROR'); m.use_axis=(True,False,False); m.use_clip=True; m.merge_threshold=.001; bpy.ops.object.modifier_apply(modifier='m')
bpy.data.objects.remove(hi); bpy.ops.wm.save_as_mainfile(filepath=D+'/tri_low.blend'); print('FULL',len(lo.data.polygons),len(lo.data.vertices))

# How light falls on the ground of a world, baked: the sun and sky through all its plants (<world>_light.png, 48 m
# across), and under the animal (<world>_shade.png, 18 m across: red under the bones, green under the body).
import bpy,sys,json,numpy as np
from mathutils import Vector,Matrix
a=sys.argv[sys.argv.index('--')+1:]; D,world,animal=a[0],a[1],a[2]; sun=np.array([float(x) for x in a[3].split(',')]); only=a[4] if len(a)>4 else 'both'
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.use_denoising=False
    try:
        pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(x,'use',True) for x in pr.devices]; s.cycles.device='GPU'
    except Exception as e: print('cpu',e)
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.87,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
    L=bpy.data.lights.new('s','SUN'); L.energy=3.4; L.angle=.02; L.color=(1,.95,.88); lo=bpy.data.objects.new('s',L); s.collection.objects.link(lo); d=Vector((sun[0],-sun[2],sun[1])).normalized(); lo.rotation_euler=d.to_track_quat('Z','Y').to_euler(); return s
def plane(s,half,n,h=None):
    xs=np.linspace(-half,half,n); X,Z=np.meshgrid(xs,xs); Y=h(X,Z) if h else 0*X; V=np.stack([X,-Z,Y],-1).reshape(-1,3); F=[(i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j)[::-1] for i in range(n-1) for j in range(n-1)]
    me=bpy.data.meshes.new('p'); me.from_pydata(V.tolist(),[],F); uv=me.uv_layers.new(); co=np.array([V[l.vertex_index] for l in me.loops]); u=np.stack([co[:,0]/(2*half)+.5,-co[:,1]/(2*half)+.5],1); uv.data.foreach_set('uv',u.astype('f4').ravel()); o=bpy.data.objects.new('p',me); s.collection.objects.link(o); m=bpy.data.materials.new('p'); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.5,.5,.5,1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=1; me.materials.append(m); t=m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active=t; return o,t
def bake(s,o,t,res,samples):
    im=bpy.data.images.new('b',res,res,float_buffer=True); t.image=im; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; s.cycles.samples=samples; s.render.bake.use_pass_color=False; s.render.bake.use_pass_direct=True; s.render.bake.use_pass_indirect=True; s.render.bake.margin=2; bpy.ops.object.bake(type='DIFFUSE'); p=np.empty(res*res*4,'f4'); im.pixels.foreach_get(p); return p.reshape(res,res,4)[:,:,:3]
def npz(s,V,F):
    B=np.stack([V[:,0],-V[:,2],V[:,1]],1); me=bpy.data.meshes.new('m'); me.vertices.add(len(B)); me.vertices.foreach_set('co',B.astype('f4').ravel()); me.loops.add(len(F)*3); me.loops.foreach_set('vertex_index',F.astype('i4').ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,len(F)*3,3,dtype='i4')); me.update(); o=bpy.data.objects.new('m',me); s.collection.objects.link(o); return o
def save(a,f):
    h,w=a.shape[:2]; q=np.ones((h,w,4),'f4'); q[:,:,:3]=a; i=bpy.data.images.new('o',w,h,alpha=False); i.colorspace_settings.name='Non-Color'; i.pixels.foreach_set(q.ravel()); i.filepath_raw=f; i.file_format='PNG'; i.save()
def blur(a,k=1):
    for _ in range(k): a=(a+np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/5
    return a
if only in('both','shade'):
    out=[]
    s=fresh(); o,t=plane(s,9,2); base=bake(s,o,t,256,64).mean((0,1))
    for k in('bones','skin'):
        s=fresh(); o,t=plane(s,9,2)
        if k=='bones': d=np.load(f'{D}/{animal}_posed.npz'); npz(s,d['V'],d['F'])
        else:
            d=np.load(f'{D}/{animal}_flesh.npz'); npz(s,d['V'],d['F'])
            if animal=='mam': d=np.load(f'{D}/mam_tusks_posed.npz'); npz(s,d['V'],d['F'])
        p=bake(s,o,t,1024,160)/base; out.append(blur(p.mean(2),2)); print('shade',k,p.min(),p.mean())
    save(np.stack([np.clip(out[0],0,1),np.clip(out[1],0,1),0*out[0]],-1),f'{D}/{world}_shade.png')
if only in('both','light'):
    s=fresh(); o,t=plane(s,24,2); base=bake(s,o,t,64,128).mean((0,1))
    s=fresh(); bpy.ops.import_scene.gltf(filepath=f'{D}/{world}.glb'); src={o.name:o for o in bpy.data.objects if o.type=='MESH'}; inst=json.load(open(f'{D}/{world}.json'))
    mats={}
    for ob in src.values():
        for m in ob.data.materials:
            if m and m.name.startswith('plant') and m.name not in mats:
                mats[m.name]=1; m.use_nodes=True; nt=m.node_tree; b=nt.nodes.get('Principled BSDF'); im=nt.nodes.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(f'{D}/{world}_plants.png'); nt.links.new(im.outputs['Alpha'],b.inputs['Alpha']); nt.links.new(im.outputs['Color'],b.inputs['Base Color'])
    for n,rows in inst.items():
        so=src[n]
        for x,y,z,ry,k,tint in rows:
            c=bpy.data.objects.new(n,so.data); s.collection.objects.link(c); c.rotation_mode='XYZ'; c.location=(x,-z,y); c.rotation_euler=(0,0,ry); c.scale=(k,)*3
            if abs(so.rotation_euler.x)>.1: print('rotated source',n)
    gm=src.pop('ground') if 'ground' in src else None
    for ob in src.values(): ob.hide_render=True
    import importlib.util
    hs=json.load(open(f'{D}/{world}_h.json')); n=len(hs); H=np.array(hs)
    def h(X,Z): from_=(X+24)/48*(n-1); 
    n2=n; o,t=plane(s,24,n,lambda X,Z:H)
    if gm: gm.hide_render=True
    p=bake(s,o,t,2048,96)/base; p=p/1.25; print('light',p.min((0,1)),p.mean((0,1)),np.percentile(p,98)); save(np.clip(blur(p,1),0,1),f'{D}/{world}_light.png')

# quick look at npz meshes (V,F in x-left y-up z-forward): blender -b --factory-startup -P prev.py -- out.png[,out2...] file.npz view ...
import bpy,sys,numpy as np
from mathutils import Vector,Matrix
a=sys.argv[sys.argv.index('--')+1:]; out=a[0]; files=a[1].split(','); specs=a[2:]
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
cols={'body':(.30,.24,.17,1),'bones':(.8,.74,.6,1)}
for f in files:
    d=np.load(f); V=d['V']; F=d['F']; B=np.stack([V[:,0],-V[:,2],V[:,1]],1)
    me=bpy.data.meshes.new(f); me.vertices.add(len(B)); me.vertices.foreach_set('co',B.astype('f4').ravel()); me.loops.add(len(F)*3); me.loops.foreach_set('vertex_index',F.astype('i4').ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,len(F)*3,3,dtype='i4')); me.update(); me.validate()
    me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool))
    o=bpy.data.objects.new(f,me); s.collection.objects.link(o); m=bpy.data.materials.new(f); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=cols['bones' if 'posed' in f else 'body']; p.inputs['Roughness'].default_value=.75; o.data.materials.append(m)
s.render.engine='BLENDER_EEVEE'
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.65,.8,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
L=bpy.data.lights.new('s','SUN'); L.energy=3.2; L.angle=.02; lo=bpy.data.objects.new('s',L); s.collection.objects.link(lo); lo.rotation_euler=(.8,.25,.6)
L2=bpy.data.lights.new('s2','SUN'); L2.energy=.8; lo=bpy.data.objects.new('s2',L2); s.collection.objects.link(lo); lo.rotation_euler=(.9,0,-2.4)
me=bpy.data.meshes.new('g'); me.from_pydata([(-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0)],[],[(0,1,2,3)]); o=bpy.data.objects.new('g',me); s.collection.objects.link(o); m=bpy.data.materials.new('g'); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.2,.19,.15,1); o.data.materials.append(m)
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); s.collection.objects.link(co); s.camera=co; c.lens=40
s.render.resolution_x=1000; s.render.resolution_y=720; s.view_settings.view_transform='AgX'
B=lambda p:Vector((p[0],-p[2],p[1]))
for sp in specs: # name:ex,ey,ez:tx,ty,tz[:lens]
    q=sp.split(':'); e=B(list(map(float,q[1].split(',')))); t=B(list(map(float,q[2].split(',')))); c.lens=float(q[3]) if len(q)>3 else 40
    co.location=e; co.rotation_euler=(t-e).to_track_quat('-Z','Y').to_euler(); s.render.filepath=f'{out}-{q[0]}.png'; bpy.ops.render.render(write_still=True)

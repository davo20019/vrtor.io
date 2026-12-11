import bpy,sys,numpy as np
a=sys.argv[sys.argv.index('--')+1:]
for pre in a[1:]:
    bpy.ops.wm.open_mainfile(filepath=f'{a[0]}/{pre}_low.blend'); me=bpy.data.objects['lo'].data; n=len(me.loops)
    vi=np.zeros(n,'i4'); me.loops.foreach_get('vertex_index',vi); co=np.zeros(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',co); no=np.zeros(len(me.vertices)*3,'f4'); me.vertices.foreach_get('normal',no); uv=np.zeros(n*2,'f4'); me.uv_layers.active.data.foreach_get('uv',uv)
    q=lambda x:np.stack([x[:,0],x[:,2],-x[:,1]],1); P=q(co.reshape(-1,3)); N=q(no.reshape(-1,3)); uv=uv.reshape(-1,2)
    ls=np.zeros(len(me.polygons),'i4'); me.polygons.foreach_get('loop_start',ls); assert all(p.loop_total==3 for p in me.polygons)
    key=np.concatenate([vi[:,None].astype('f8'),np.round(uv*1e5)],1); u,idx,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    F=np.stack([inv[ls],inv[ls+1],inv[ls+2]],1); np.savez(f'{a[0]}/{pre}_lowmesh.npz',V=P[vi[idx]],N=N[vi[idx]],U=uv[idx],F=F,vi=vi[idx]); print(pre,len(idx),len(F))

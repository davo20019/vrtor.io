import numpy as np, json,struct,sys
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
for f in sys.argv[1:]:
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[20+n+8:]
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; o=bv.get('byteOffset',0)+a.get('byteOffset',0)
        k={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]; t={5126:'f4',5125:'u4',5123:'u2'}[a['componentType']]
        return np.frombuffer(B,t,a['count']*k,o).reshape(-1,k)
    p=j['meshes'][0]['primitives'][0]; P=acc(p['attributes']['POSITION']); N=acc(p['attributes']['NORMAL']); U=acc(p['attributes']['TEXCOORD_0']); T=acc(p['indices']).reshape(-1,3).astype(int)
    q,inv=np.unique(np.round(P*1e5).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); W=inv[T]
    e=np.concatenate([W[:,[0,1]],W[:,[1,2]]]); nc,lab=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(q),)*2),directed=False)
    tl=lab[W[:,0]]; cnt=np.bincount(tl,minlength=nc)
    print(f,len(q),'comps',nc,'with>30 tris',(cnt>30).sum())
    name=f.split('/')[-1][:6]; np.savez(name+'.npz',P=P,N=N,U=U,T=T,lab=lab[inv],tl=tl)
    a=P[T]; area=np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1)/2; u=U[T]; ua=abs((u[:,1,0]-u[:,0,0])*(u[:,2,1]-u[:,0,1])-(u[:,1,1]-u[:,0,1])*(u[:,2,0]-u[:,0,0]))/2
    print('area',area.sum(),'uv',ua.sum(),'mm/texel',np.sqrt(area.sum()/(ua.sum()*4096**2))*1000)
    for c in np.argsort(-cnt)[:90]:
        if cnt[c]<30: break
        v=q[lab==c]/1e5; print(c,cnt[c],v.min(0).round(2),v.max(0).round(2))

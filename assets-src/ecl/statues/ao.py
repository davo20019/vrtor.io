# per-vertex open sky: 60 directions over the sphere; depth maps of the statue on its ground
import numpy as np
from rend import normals
def ao(v,f,vn,ground=-.05,n=90,res=420):
    k=np.arange(n)+.5;ph=np.arccos(1-2*k/n);th=np.pi*(1+5**.5)*k;D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)
    c=(v.max(0)+v.min(0))/2;rad=np.linalg.norm(v-c,axis=1).max();acc=np.zeros(len(v));tot=np.zeros(len(v))
    B=[(a/3,b/3) for a in range(4) for b in range(4-a)]
    for d in D:
        if d[1]<.02: continue
        x=np.cross([0,0,1] if abs(d[2])<.9 else [1,0,0],d);x/=np.linalg.norm(x);y=np.cross(d,x)
        Z=np.full(res*res,-1e9)
        for a,b in B:
            p=v[f[:,0]]*(1-a-b)+v[f[:,1]]*a+v[f[:,2]]*b;q=p-c;xi=((q@x/rad*.5+.5)*(res-1)).astype(int);yi=((q@y/rad*.5+.5)*(res-1)).astype(int);np.maximum.at(Z,yi*res+xi,q@d)
        q=v+vn*.12-c;xi=((q@x/rad*.5+.5)*(res-1)).clip(0,res-1).astype(int);yi=((q@y/rad*.5+.5)*(res-1)).clip(0,res-1).astype(int)
        vis=(q@d)>Z[yi*res+xi]-.14
        w=np.clip(vn@d*.6+.4,0,1);acc+=w*vis;tot+=w
    return acc/np.maximum(tot,1e-6)

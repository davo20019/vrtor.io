import numpy as np
d=np.load('raw_mm.npz');X=d['v'].astype(float);F=d['f']
n=np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]);A=np.linalg.norm(n,axis=1);n/=A[:,None]+1e-9
c=X[F].mean(1)
# mode seeking on normals
def mode(seed,sub,w=0.03):
    v=np.array(seed,float);v/=np.linalg.norm(v)
    for i in range(60):
        k=A*sub*np.exp((n@v-1)/w**2*(1 if i>25 else .1)); v2=(n*k[:,None]).sum(0);v2/=np.linalg.norm(v2)
        if np.abs(v2-v).max()<1e-7:break
        v=v2
    return v,k.sum()/1e6
z=c[:,2]
low=(z>3500)&(z<9500)
for s in [(1,0,0),(-1,0,0),(0,-1,0),(0,-1,.2),(0,-.2,1)]: print(s,mode(s,low if s!=(0,-.2,1) else (z>3000)&(z<7000)))

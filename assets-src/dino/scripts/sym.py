import numpy as np
from scipy.spatial import cKDTree
from scipy.optimize import minimize
def symplane(P,n0,it=3):
    rng=np.random.default_rng(1); S=P[rng.choice(len(P),min(len(P),1500),replace=False)]; t=cKDTree(P); n0=np.array(n0,float)/np.linalg.norm(n0); c=P.mean(0)
    a=np.linalg.svd(n0[None])[2][1:]
    def f(v,ret=False):
        n=n0+v[0]*a[0]+v[1]*a[1]; n/=np.linalg.norm(n); R=S-2*((S-c)@n-v[2])[:,None]*n; D=t.query(R)[0]
        if ret: return n,c+n*v[2]
        return np.mean(np.minimum(D,.15))
    best=None
    for s in [(x,y,z) for x in(-.4,0,.4) for y in(-.4,0,.4) for z in(-.1,.1)]:
        r=minimize(f,s,method='Nelder-Mead',options=dict(maxiter=150,xatol=1e-3,fatol=1e-5))
        if best is None or r.fun<best.fun: best=r
    n,p=f(best.x,True); return n,p,best.fun
if __name__=='__main__':
    from wrender import load_tri
    V,d=load_tri(); l=np.load('tri_seg.npz')['lbl']
    ax=l==0
    for nm,m,n0 in(('skull',l==15,(1,.6,-.3)),('pelvis',ax&(V[:,2]<-.35)&(V[:,2]>-1.5)&(V[:,1]>.6),(1,0,0)),('thoraxF',ax&(V[:,2]>.2)&(V[:,2]<.9)&(V[:,1]>.1),(1,0,0)),('thoraxB',ax&(V[:,2]>-.3)&(V[:,2]<.3)&(V[:,1]>.5),(1,0,0)),('neck',ax&(V[:,2]>.9),(1,0,0))):
        n,p,e=symplane(V[m],n0); print(nm,m.sum(),'n',n.round(3),'p',p.round(3),'err %.4f'%e)

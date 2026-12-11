# Building blocks for the two worlds: a mesh that grows, value noise, scattering, and packing.
import numpy as np, json
from glb import *
class B:
    def __init__(s): s.V=[];s.N=[];s.U=[];s.C=[];s.F=[];s.n=0
    def add(s,V,N,U,F,C=None):
        V=np.asarray(V,float).reshape(-1,3); k=len(V); C=np.ones((k,4)) if C is None else np.broadcast_to(np.asarray(C,float),(k,4)) if np.ndim(C)<2 else np.asarray(C,float)
        s.V.append(V); s.N.append(np.broadcast_to(np.asarray(N,float).reshape(-1,3),(k,3))); s.U.append(np.asarray(U,float).reshape(-1,2)); s.C.append(C); s.F.append(np.asarray(F).reshape(-1,3)+s.n); s.n+=k
    def strip(s,pts,side,width,uv,n,c0=(1,1,1,1),c1=(1,1,1,1)):
        """a ribbon along pts (k,3), `side` unit vector(s), widths, atlas box uv=(u0,v0,u1,v1) from root (v1) to tip (v0)"""
        pts=np.asarray(pts,float); k=len(pts); side=np.broadcast_to(np.asarray(side,float),(k,3)); w=np.broadcast_to(np.asarray(width,float),(k,))[:,None]/2; t=np.linspace(0,1,k)
        V=np.stack([pts-side*w,pts+side*w],1).reshape(-1,3); u0,v0,u1,v1=uv; U=np.stack([np.stack([np.full(k,u0),v1+(v0-v1)*t],1),np.stack([np.full(k,u1),v1+(v0-v1)*t],1)],1).reshape(-1,2)
        F=[]; 
        for i in range(k-1): a=2*i; F+=[(a,a+1,a+2),(a+1,a+3,a+2)]
        c0,c1=np.array(c0,float),np.array(c1,float); C=np.repeat(c0[None]*(1-t[:,None])+c1[None]*t[:,None],2,0); N=np.repeat(np.broadcast_to(np.asarray(n,float),(k,3)),2,0)
        s.add(V,N,U,F,C)
    def tube(s,pts,rad,sides,uv,rep=1,c0=(1,1,1,1),c1=(1,1,1,1),lobes=None):
        pts=np.asarray(pts,float); k=len(pts); rad=np.broadcast_to(np.asarray(rad,float),(k,)); a=np.linspace(0,2*np.pi,sides+1); u0,v0,u1,v1=uv; t=np.linspace(0,1,k); ring=np.stack([np.cos(a),0*a,np.sin(a)],1)
        rr=rad[:,None]*np.ones(sides+1) if lobes is None else rad[:,None]*lobes(t[:,None],a[None])
        V=(pts[:,None]+ring[None]*rr[:,:,None]).reshape(-1,3); N=np.repeat(ring[None],k,0).reshape(-1,3); U=np.stack([np.repeat((u0+(u1-u0)*np.linspace(0,rep,sides+1)%1.0001)[None],k,0),np.repeat((v1+(v0-v1)*t)[:,None],sides+1,1)],-1).reshape(-1,2)
        F=[]
        for i in range(k-1):
            for j in range(sides): q=i*(sides+1)+j; F+=[(q,q+sides+1,q+1),(q+1,q+sides+1,q+sides+2)]
        c0,c1=np.array(c0,float),np.array(c1,float); C=np.repeat(c0[None]*(1-t[:,None])+c1[None]*t[:,None],sides+1,0); s.add(V,N,U,F,C)
    def arr(s): N=np.concatenate(s.N); N=N/(np.linalg.norm(N,axis=1)[:,None]+1e-9); return np.concatenate(s.V),N,np.concatenate(s.U),np.concatenate(s.C),np.concatenate(s.F)
def vnoise(x,z,s,seed=0):
    x=np.asarray(x)/s+seed*17.3; z=np.asarray(z)/s-seed*9.1; xi,zi=np.floor(x).astype(int),np.floor(z).astype(int); fx,fz=x-xi,z-zi; fx=fx*fx*(3-2*fx); fz=fz*fz*(3-2*fz)
    h=lambda a,b:(np.sin(a*127.1+b*311.7+seed*74.7)*43758.5453)%1
    return (h(xi,zi)*(1-fx)+h(xi+1,zi)*fx)*(1-fz)+(h(xi,zi+1)*(1-fx)+h(xi+1,zi+1)*fx)*fz
def fbm(x,z,s,o=4,seed=0): return sum(vnoise(x,z,s/2**i,seed+i)*.5**i for i in range(o))/sum(.5**i for i in range(o))
def ss(a,b,q): t=np.clip((q-a)/(b-a),0,1); return t*t*(3-2*t)
def scatter(rng,n,place,dens,gap):
    """n tries at `place(n)`->(x,z); kept with chance dens(x,z); no two nearer than gap"""
    x,z=place(n); k=rng.random(n)<dens(x,z); x,z=x[k],z[k]; from scipy.spatial import cKDTree
    t=cKDTree(np.stack([x,z],1)); dead=np.zeros(len(x),bool); o=[]
    for i in range(len(x)):
        if dead[i]: continue
        o.append(i); dead[t.query_ball_point((x[i],z[i]),gap)]=True
    return x[o],z[o]
def disc(rng,r0,r1): return lambda n:(lambda r,a:(r*np.cos(a),r*np.sin(a)))(np.sqrt(rng.uniform(r0*r0,r1*r1,n)),rng.uniform(0,2*np.pi,n))
def polar(hf,rmax,rings,segs,grow=2.2):
    r=rmax*np.linspace(0,1,rings+1)[1:]**grow; a=np.linspace(0,2*np.pi,segs,endpoint=False); X=np.concatenate([[0],(r[:,None]*np.cos(a)).ravel()]); Z=np.concatenate([[0],(r[:,None]*np.sin(a)).ravel()]); V=np.stack([X,hf(X,Z),Z],1); F=[(0,1+(j+1)%segs,1+j) for j in range(segs)]
    for i in range(rings-1):
        for j in range(segs): q=1+i*segs; a_,b=q+j,q+(j+1)%segs; F+=[(a_,b,a_+segs),(b,b+segs,a_+segs)]
    F=np.array(F); n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); 
    if n[:,1].mean()<0: F=F[:,::-1]; n=-n
    N=np.zeros_like(V); [np.add.at(N,F[:,k],n) for k in range(3)]; N/=np.linalg.norm(N,axis=1)[:,None]; return V,N,F
def rows(x,y,z,ry,s,tint): return np.stack([x,y,z,ry,s,tint],1).round(3).tolist()

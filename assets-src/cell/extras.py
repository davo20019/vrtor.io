# What the scan doesn't trace, drawn to fit round what it does: the cytoskeleton's fibres and the peroxisomes.
import sys; sys.path.insert(0,'tools')
import numpy as np, scipy.ndimage as nd, json
from skimage.graph import MCP_Geometric
src=open('tools/extract.py').read().split('M={}; O3')[0]; exec(src); O3=org(L3,3)
head=json.load(open('out/raw/head.json')); rng=np.random.default_rng(3)
nb=np.load('vol/nucbox.npz'); o=nb['o']; s=nb['m']; nuc=np.zeros_like(solid); nuc[o[0]:o[0]+s.shape[0],o[1]:o[1]+s.shape[1],o[2]:o[2]+s.shape[2]]=s
nuc=nd.binary_closing(nuc,iterations=6)
k=4; sol=solid[::k,::k,::k].copy(); nu=nd.binary_dilation(nuc[::k,::k,::k],iterations=1); sol[:,:CUT//k+1]=False
ok=sol&~nu; d=nd.distance_transform_edt(sol,sampling=VX3*k); ok&=d>60
def sc(i): return scene((np.asarray(i,float)*k+.5)*VX3+O3)
def vx(p): nm=-np.asarray(p)/S; return np.array([(nm[0]+CZ-O3[0])/VX3[0],(nm[2]+CY-O3[1])/VX3[1],(nm[1]+CX-O3[2])/VX3[2]])/k
def relax(p,n=40):
    p=p.copy()
    for _ in range(n):
        q=p.copy(); q[1:-1]=.5*p[1:-1]+.25*(p[2:]+p[:-2]); i=np.clip(vxs(q),0,np.array(ok.shape)-1); good=ok[i[:,0],i[:,1],i[:,2]]; p[good]=q[good]
    return p
def vxs(P): return np.array([vx(p) for p in P]).astype(int)
def resample(p,step):
    l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; n=max(3,int(l[-1]/step)); t=np.linspace(0,l[-1],n); return np.column_stack([np.interp(t,l,p[:,j]) for j in range(3)])
def routes(start,ends,step):
    cost=np.where(ok,1.0,-1); a=tuple(vx(start).round().astype(int)); cost[a]=1
    m=MCP_Geometric(cost,sampling=tuple(float(x) for x in VX3*k)); c,_=m.find_costs([a]); out=[]
    for e in ends:
        if not np.isfinite(c[tuple(e)]): continue
        p=sc(m.traceback(tuple(e)))
        if len(p)<6: continue
        out.append(np.round(resample(relax(p),step),4).tolist())
    return out
rim=np.argwhere(ok&(d<190)); cen=np.array(head['centrosome'])
mt=[]
for e in rim[rng.permutation(len(rim))]:
    b=sc([e])[0]; d0=b-cen; L=np.linalg.norm(d0)
    if L<.5: continue
    bend=rng.standard_normal(3); bend-=bend@d0*d0/L**2; bend*=L*.05/np.linalg.norm(bend); t=np.linspace(0,1,max(5,int(L/.08)))[:,None]
    p=cen+d0*t+bend*np.sin(np.pi*t)+.3*bend[[1,2,0]]*np.sin(2*np.pi*t); i=np.clip(vxs(p[1:]),0,np.array(ok.shape)-1)
    if ok[i[:,0],i[:,1],i[:,2]].all(): mt.append(np.round(p,4).tolist())
    if len(mt)>=34: break
mt+=routes(cen,rim[rng.permutation(len(rim))[:6]],.07); head['mt']=mt
near=np.argwhere(ok&nd.binary_dilation(nu,iterations=2)); inf=[]
for _ in range(26):
    a=near[rng.integers(len(near))]; pa=sc([a])[0]; P=sc(rim); dd=np.linalg.norm(P-pa,axis=1); c=np.argsort(dd)[rng.integers(5,260)]
    r=routes(pa,[rim[c]],.06)
    if r: inf.append(r[0])
head['if']=inf
D=nd.distance_transform_edt(solid,sampling=VX3); sh=np.argwhere((D>60)&(D<110)&(np.arange(solid.shape[1])>CUT+3)[None,:,None]); g=np.gradient(nd.gaussian_filter(D[::2,::2,::2],1)); act=[]
for i in sh[rng.permutation(len(sh))[:900]]:
    n=np.array([q[tuple(np.minimum(i//2,np.array(q.shape)-1))] for q in g]); n=n/(np.linalg.norm(n)+1e-9); t=np.cross(n,rng.standard_normal(3)); t/=np.linalg.norm(t)+1e-9
    L=rng.uniform(9,17); j=(i+t*L).astype(int)
    if np.any(j<0) or np.any(j>=np.array(solid.shape)) or not (25<D[tuple(j)]<320): continue
    act.append(np.round(scene((np.array([i,j])+.5)*VX3+O3),4).tolist())
head['actin']=act[:620]
taken=[np.array(q['c']) for q in head['parts']['mito']+head['parts']['lyso']]; per=[]
cyt=np.argwhere(ok&(d>500)); 
for i in cyt[rng.permutation(len(cyt))]:
    p=sc([i])[0]
    if p[2]<-.2 or p[2]>-.05 or any(np.linalg.norm(p-q)<.17 for q in taken): continue
    per.append(np.round(p,4).tolist()); taken.append(p)
    if len(per)>=7: break
head['perox']=per
print(len(mt),len(inf),len(head['actin']),len(per)); json.dump(head,open('out/raw/head.json','w'),separators=(',',':'))

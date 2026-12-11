import sys; sys.path.insert(0,'tools')
from n5 import *; import scipy.ndimage as nd, pickle, time, gc
from skimage.measure import marching_cubes
import fast_simplification as fs
ds='jrc_macrophage-2'; T=time.time()
def log(*a): print(f'{time.time()-T:.0f}s',*a,flush=True)
CUT=80                       # s3 y where the cell is cut; y < CUT is taken away
L3=(250,0,140); H3=(1060,250,1260)
VX3=np.array([26.88,32,32]); VX2=VX3/2   # nm, (z,y,x)
S=1.5e-4                     # scene metres per nm
z=np.load('vol/solid.npz'); solid=np.unpackbits(z['solid']).reshape(z['shape']).astype(bool)
# centre of the cell on the cut face
zz,xx=np.nonzero(solid[:,CUT]); CZ=(zz.mean()+L3[2])*VX3[0]; CX=(xx.mean()+L3[0])*VX3[2]; CY=CUT*VX3[1]
def scene(nm):               # (z,y,x) nm -> scene (X,Y,Z)
    return np.column_stack([-(nm[:,0]-CZ),-(nm[:,2]-CX),-(nm[:,1]-CY)])*S
def smooth(v,f,n=6,lam=.5,mu=-.53):
    import scipy.sparse as sp
    N=len(v); e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); A=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(N,N)).tocsr(); A.data[:]=1
    d=np.asarray(A.sum(1)).ravel(); d[d==0]=1; D=sp.diags(1/d)@A
    v=v.astype(np.float64)
    for i in range(n):
        v=v+lam*(D@v-v); v=v+mu*(D@v-v)
    return v
def mesh(vol,vx,origin,target=None,level=.5,sm=4,agg=5):
    """marching cubes of a float/bool volume (padded), in scene metres; origin: nm of voxel 0 (z,y,x)"""
    vol=np.pad(vol.astype(np.float32),1)
    if vol.max()<=level: return None
    v,f,_,_=marching_cubes(vol,level); v=(v-1+.5)*vx+origin
    if sm: v=smooth(v,f,sm)
    p=scene(v).astype(np.float32); f=f.astype(np.int32)
    if target and len(f)>target: p,f=fs.simplify(p,f,target_count=int(target),agg=agg)
    f=np.asarray(f)
    a=p[f[:,1]]-p[f[:,0]]; b=p[f[:,2]]-p[f[:,0]]; c=np.cross(a,b).astype(np.float64)
    if (p[f[:,0]]*np.cross(p[f[:,1]],p[f[:,2]])).sum()<0: f=f[:,::-1]; c=-c
    n=np.zeros(p.shape); 
    for k in range(3): np.add.at(n,f[:,k],c)
    n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-20
    return dict(p=p.astype(np.float32),n=n.astype(np.float32),f=f)
def org(lo,s): # nm origin (z,y,x) of a crop at scale s
    vx=VX3*2.0**(s-3); return np.array([lo[2],lo[1],lo[0]])*vx
def big(m,minv):
    lab,n=nd.label(m); c=np.bincount(lab.ravel()); c[0]=0; return (c>=minv)[lab]
M={}; O3=org(L3,3)
# --- membrane
G=nd.gaussian_filter
inner=nd.distance_transform_edt(solid,sampling=VX3)>150
sh=solid&~inner; sh[:,:CUT]=False
M['membrane']=mesh(G(sh.astype(np.float32),.6)*(np.arange(sh.shape[1])>=CUT)[None,:,None],VX3,O3,110000,sm=3); log('membrane',len(M['membrane']['f']))
lid=solid.copy(); lid=nd.binary_opening(lid,iterations=4)
lg=G(lid[::2,::2,::2].astype(np.float32),1.6); lg=lg[:, :CUT//2+1]; 
M['membrane-lid']=mesh(lg,VX3*2,O3,26000,sm=8); log('lid',len(M['membrane-lid']['f']))
hw=solid&~(nd.distance_transform_edt(solid)>3)
# --- nucleus
nb=np.load('vol/nucbox.npz'); e=nb['e'].astype(np.float32); m=nb['m']; o=nb['o']; m=big(m,1000)
m=nd.binary_closing(np.pad(m,4),iterations=2)[4:-4,4:-4,4:-4]
for k in range(m.shape[1]):   # specks inside, not the folds
    f=nd.binary_fill_holes(m[:,k]); h=f&~m[:,k]; l,n=nd.label(h)
    if n: c=np.bincount(l.ravel()); c[0]=0; m[:,k]|=(c<60)[l]&h
m=G(m.astype(np.float32),1.2)>.5
ON=np.array([o[0]+L3[2],o[1]+L3[1],o[2]+L3[0]])*VX3; cutn=CUT-o[1]
d=nd.distance_transform_edt(np.pad(m,1),sampling=VX3)[1:-1,1:-1,1:-1]
env=(m&(d<125)).astype(np.float32); env[:,:cutn]=0
M['envelope']=mesh(env,VX3,ON,60000,sm=6); log('envelope',len(M['envelope']['f']))
full=m.copy()
M['envelope-lid']=mesh(G(m[:,:cutn+1].astype(np.float32),.8),VX3,ON,16000,sm=6)
sm=G(e,1.2); ins=d>135
nuo=G(((sm>24400)&(sm<26400)&ins).astype(np.float32),3.5)>.6; nuo=big(nuo,4000); l,n=nd.label(nuo); c=np.bincount(l.ravel()); print('nucleoli',sorted(c[1:])[::-1])
keep=np.argsort(-c[1:])[:2]+1; nuo=np.isin(l,keep); cz=nd.center_of_mass(nuo); print('nucleolus at',cz,'cut',cutn)
g=G(nuo.astype(np.float32),1); g[:,:cutn]=0; M['nucleolus']=mesh(g,VX3,ON,9000,sm=5)
het=(G(e,.7)>26700)&ins&~nd.binary_dilation(nuo,iterations=1); het=big(het,40); het[:,:cutn]=False
M['chromatin']=mesh(G(het.astype(np.float32),.5),VX3,ON,60000,level=.42,sm=2); log('het',len(M['chromatin']['f']))
np.savez_compressed('vol/nuc_in.npz',ins=np.packbits(ins&~nuo&~het),shape=ins.shape,ON=ON,cutn=cutn)
# --- s2 organelles, the kept side only
lo2=[L3[0]*2,CUT*2,L3[2]*2]; hi2=[H3[0]*2,430,H3[2]*2]; O2=org(lo2,2)
sol2=lambda: np.repeat(np.repeat(np.repeat(solid[:,CUT:215],2,0),2,1),2,2)
occ=np.zeros((solid.shape[0],solid.shape[1],solid.shape[2]),np.float32)   # for shading
occ[sh]=1; 
nn=np.zeros_like(solid); nn[o[0]:o[0]+m.shape[0],o[1]:o[1]+m.shape[1],o[2]:o[2]+m.shape[2]]=d<125
nn[o[0]:o[0]+m.shape[0],o[1]:o[1]+m.shape[1],o[2]:o[2]+m.shape[2]]&=m
occ[nn]=1
def down(v): z,y,x=(np.array(v.shape)//2)*2; return v[:z,:y,:x].reshape(z//2,2,y//2,2,x//2,2).mean((1,3,5))
def addocc(v,w=1): q=down(v.astype(np.float32)); occ[:q.shape[0],CUT:CUT+q.shape[1],:q.shape[2]]=np.maximum(occ[:q.shape[0],CUT:CUT+q.shape[1],:q.shape[2]],q*w)
er=load(ds,'er_seg',2,lo2,hi2)[0]>0; s2=sol2(); er&=s2[:er.shape[0],:er.shape[1],:er.shape[2]]; er=big(er,400); addocc(er); log('er vox',er.sum())
r=mesh(G(er.astype(np.float32),.8),VX2,O2,None,level=.4,sm=2) ; log('er raw tris',len(r['f']))
for t in (300000,200000): 
    v2,f2=fs.simplify(r['p'],r['f'].astype(np.int32),target_count=t,agg=6); log('er',t,len(f2))
pickle.dump((v2,f2),open('vol/er.pkl','wb'))
n2=np.zeros(v2.shape); c2=np.cross(v2[f2[:,1]]-v2[f2[:,0]],v2[f2[:,2]]-v2[f2[:,0]])
for k in range(3): np.add.at(n2,f2[:,k],c2)
n2/=np.linalg.norm(n2,axis=1,keepdims=True)+1e-20
M['er']=dict(p=v2,f=f2,n=n2.astype(np.float32)); del r; gc.collect()
gg=load(ds,'golgi_seg',2,lo2,hi2)[0]>0; gg=big(gg,1500); addocc(gg); M['golgi']=mesh(G(gg.astype(np.float32),.7),VX2,O2,70000,level=.42,sm=3); log('golgi',len(M['golgi']['f']))
del er,gg; gc.collect()
def instances(label,minv,maxn,tri,sm=3,y0=CUT*2-30,grow=.6):
    lo=[lo2[0],y0,lo2[2]]; v=load(ds,label,2,lo,hi2)[0]; Osb=org(lo,2); cut=CUT*2-y0
    c=np.bincount(v.ravel()); c[0]=0; out=[]
    ob=nd.find_objects(v)
    for i in np.argsort(-c):
        if c[i]<minv or len(out)>=maxn: break
        s=ob[i-1]; w=v[s]==i; com=nd.center_of_mass(w); cy=com[1]+s[1].start
        if cy<cut+2: continue
        gl=[int((com[0]+s[0].start)/2),int((cy+y0)/2),int((com[2]+s[2].start)/2)]
        if not solid[min(gl[0],solid.shape[0]-1),min(gl[1],solid.shape[1]-1),min(gl[2],solid.shape[2]-1)]: continue
        w2=G(np.pad(w,2).astype(np.float32),1.0)
        k=mesh(w2,VX2,Osb+np.array([s[0].start-2,s[1].start-2,s[2].start-2])*VX2,tri(c[i]),sm=sm,agg=4,level=.45)
        if k: k['vox']=int(c[i]); k['id']=int(i); k['o']=(Osb+np.array([s[0].start,s[1].start,s[2].start])*VX2); k['mask']=np.packbits(w); k['ms']=w.shape; out.append(k)
    a=(v[:,cut:]>0); addocc(a); log(label,len(out),sum(len(k['f']) for k in out)); return out
M['mito']=instances('mito_seg',4000,200,lambda n:min(1600,max(300,n//60)))
M['lyso']=instances('lyso_seg',900,150,lambda n:160)
M['endo']=instances('endo_seg',900,200,lambda n:160)
M['ld']=instances('ld_seg',600,60,lambda n:160)
M['vesicle']=instances('vesicle_seg',100,400,lambda n:60,sm=2)
np.savez_compressed('vol/occ.npz',occ=(occ*255).astype(np.uint8))
pickle.dump(dict(M=M,CZ=CZ,CX=CX,CY=CY),open('vol/meshes.pkl','wb')); log('done',CZ,CX,CY)

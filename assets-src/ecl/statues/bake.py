import numpy as np,pickle,sys
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt, gaussian_filter
from rend import proj,raster,normals
from buildN_noise import fbm
Image.MAX_IMAGE_PIXELS=None
n=sys.argv[1];R=int(sys.argv[2])
d=np.load(n+'_uv.npz');v=d['v'].astype(float);f=d['f'];uv=d['uv']
fn,fa=normals(v,f)
# smooth normals over shared positions
u,inv=np.unique(np.round(v*1e4).astype(np.int64),axis=0,return_inverse=True);inv=inv.ravel()
vn=np.zeros((len(u),3));
for k in range(3): np.add.at(vn,inv[f[:,k]],fn*fa[:,None])
vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-12;vn=vn[inv]
np.savez(n+'_n.npz',vn=vn)
pos=np.zeros((R,R,3),np.float32);nor=np.zeros((R,R,3),np.float32);mask=np.zeros((R,R),bool)
p=uv*R
for t in f:
    a,b,c=p[t];x0,y0=np.floor(np.minimum(np.minimum(a,b),c)-.5).astype(int);x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)+.5).astype(int)
    x0=max(x0,0);y0=max(y0,0);x1=min(x1,R);y1=min(y1,R)
    D=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if D==0 or x1<=x0 or y1<=y0: continue
    xs=np.arange(x0,x1)+.5;ys=np.arange(y0,y1)+.5
    l0=((b[1]-c[1])*(xs[None]-c[0])+(c[0]-b[0])*(ys[:,None]-c[1]))/D;l1=((c[1]-a[1])*(xs[None]-c[0])+(a[0]-c[0])*(ys[:,None]-c[1]))/D;l2=1-l0-l1
    e=-1e-4;k=(l0>=e)&(l1>=e)&(l2>=e)
    if not k.any(): continue
    yy,xx=np.nonzero(k);L=np.stack([l0[k],l1[k],l2[k]],1)
    pos[yy+y0,xx+x0]=L@v[t];nor[yy+y0,xx+x0]=L@vn[t];mask[yy+y0,xx+x0]=True
P=pos[mask].astype(float);N=nor[mask].astype(float);N/=np.linalg.norm(N,axis=1)[:,None]+1e-9;print('texels',len(P),R*R)
B='ph2/Colosos_de_Memnon_Luxor_Egipto_2022-04-03_DD_'
cs=pickle.load(open('cams.pkl','rb'))
if n=='S': use=[(cs['133'],B+'133.jpg',1.3),(pickle.load(open('cam135.pkl','rb')),B+'135.jpg',1.0),(cs['132'],B+'132.jpg',1.1),(cs['131'],B+'131.jpg',.25)]
else:
    cn=pickle.load(open('camsN.pkl','rb'));use=[(cn['131N'],B+'131.jpg',2.0),(cn['135N'],B+'135.jpg',.35)]
col=np.zeros((len(P),3));wt=np.zeros(len(P))
for C,fnm,pr in use:
    C=dict(C);im=np.asarray(Image.open('ph2/131full.jpg' if '131' in fnm else fnm).convert('RGB')).astype(np.float32)/255
    s=im.shape[1]/C['W'];
    # depth at a reduced size
    q=dict(C);r=900/C['W'];q.update(f=C['f']*r,cx=C['cx']*r,cy=C['cy']*r,W=900,H=int(C['H']*r));Z,_=raster(q,v,f,sub=5)
    from scipy.ndimage import minimum_filter
    x,y,z=proj(q,P);xi=np.clip(x.astype(int),0,899);yi=np.clip(y.astype(int),0,q['H']-1);inn=(x>2)&(x<897)&(y>2)&(y<q['H']-2)
    vis=inn&(z<Z[yi,xi]+.22)
    dirv=C['eye']-P;dirv/=np.linalg.norm(dirv,axis=1)[:,None];cosv=np.clip((N*dirv).sum(1),0,1)
    w=np.where(vis,pr*np.clip((cosv-.12)/.6,0,1)**1.5,0)
    X=x*C['W']/900*s;Y=y*C['W']/900*s
    X=np.clip(X,0,im.shape[1]-2);Y=np.clip(Y,0,im.shape[0]-2);i=X.astype(int);j=Y.astype(int);a=(X-i)[:,None];b=(Y-j)[:,None]
    c=(im[j,i]*(1-a)+im[j,i+1]*a)*(1-b)+(im[j+1,i]*(1-a)+im[j+1,i+1]*a)*b
    c=c**2.2
    # not the sky: blue or very bright
    bad=(c[:,2]>c[:,0]*.68)|(c[:,1]>c[:,0]*.86);w[bad]=0
    w=w**2
    # level each photo to the same mean
    m=np.average(c,axis=0,weights=w+1e-9);print(fnm[-8:],m.round(3),(w>0).mean().round(3));c=c/m*np.array([.40,.27,.155])
    col+=c*w[:,None];wt+=w
seen=wt>1e-4;col[seen]/=wt[seen,None];print('seen',seen.mean())
# take the sunlight and shade out, mostly: luminance flattened over about a metre
key=np.round(P/.12).astype(np.int64);uu,iv=np.unique(key,axis=0,return_inverse=True);iv=iv.ravel()
lum=col@[.3,.6,.1];g=np.zeros(len(uu));cn_=np.zeros(len(uu));np.add.at(g,iv[seen],np.log(lum[seen]+.01));np.add.at(cn_,iv[seen],1)
ok=cn_>0;cent=uu*.12;nk=np.zeros((len(uu),3));np.add.at(nk,iv,N);nk/=np.linalg.norm(nk,axis=1)[:,None]+1e-9
T=cKDTree(np.c_[cent[ok],nk[ok]*.5]);gv=(g[ok]/cn_[ok])
ds,ix=T.query(np.c_[cent,nk*.5],k=60);sm=gv[ix].mean(1)
L=sm[iv];mid=np.median(L[seen])
col[seen]*=np.exp(-.72*(L[seen]-mid))[:,None]
# what no photograph shows: the colour of what they do show nearby or on the other side, and grain
si=np.nonzero(seen)[0];rng=np.random.default_rng(1);si=rng.choice(si,min(400000,len(si)),replace=False)
T2=cKDTree(np.c_[P[si],N[si]*.8])
un=np.nonzero(~seen)[0];Q=P[un].copy();Nq=N[un].copy()
_,i1=T2.query(np.c_[Q,Nq*.8],k=24,workers=-1);Q[:,0]*=-1;Nq[:,0]*=-1;_,i2=T2.query(np.c_[Q,Nq*.8],k=24,workers=-1)
base=.5*col[si][i1].mean(1)+.5*col[si][i2].mean(1)
s=P[un]*[1,1.6,1];grain=fbm(s,.7,3)*.22+fbm(s,.12,7)*.20+fbm(P[un]*[.25,2,.25],.25,11)*.16-.12
col[un]=(.65*base+.35*np.median(col[si],axis=0))*np.exp(grain)[:,None]
# soft edge between the two
img=np.zeros((R,R,3),np.float32);img[mask]=np.clip(col,0,1)**(1/2.2)
idx=distance_transform_edt(~mask,return_distances=False,return_indices=True);img=img[idx[0],idx[1]]
Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8)).save(n+'_tex.png');print(img.mean((0,1)))

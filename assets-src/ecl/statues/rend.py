import numpy as np
from PIL import Image
def normals(v,f):
    n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);l=np.linalg.norm(n,axis=1);return n/(l[:,None]+1e-12),l/2
def cam(eye,at,fov,W,H):
    eye=np.array(eye,float);z=np.array(at,float)-eye;z/=np.linalg.norm(z);x=np.cross([0,1,0],z);x/=np.linalg.norm(x);y=np.cross(z,x)
    fl=H/2/np.tan(np.radians(fov)/2)
    return dict(R=np.stack([x,-y,z]),t=-np.stack([x,-y,z])@eye,f=fl,cx=W/2,cy=H/2,W=W,H=H,eye=eye)
def proj(C,p):
    q=p@C['R'].T+C['t'];return C['f']*q[:,0]/q[:,2]+C['cx'],C['f']*q[:,1]/q[:,2]+C['cy'],q[:,2]
def raster(C,v,f,sub=1):
    """point-splat depth + face id"""
    P=[];I=[]
    tri=v[f]
    B=[(a/sub,b/sub) for a in range(sub+1) for b in range(sub+1-a)] if sub>0 else [(1/3,1/3)]
    W,H=C['W'],C['H'];Z=np.full(W*H,1e9);ID=np.full(W*H,-1)
    for a,b in B:
        p=tri[:,0]*(1-a-b)+tri[:,1]*a+tri[:,2]*b
        x,y,z=proj(C,p);xi=np.floor(x).astype(int);yi=np.floor(y).astype(int);k=(xi>=0)&(xi<W)&(yi>=0)&(yi<H)&(z>.1)
        idx=yi[k]*W+xi[k];zz=z[k];ids=np.nonzero(k)[0];o=np.argsort(-zz);idx=idx[o];zz=zz[o];ids=ids[o]
        tmpZ=np.full(W*H,1e9);tmpI=np.full(W*H,-1);tmpZ[idx]=zz;tmpI[idx]=ids
        m=tmpZ<Z;Z[m]=tmpZ[m];ID[m]=tmpI[m]
    return Z.reshape(H,W),ID.reshape(H,W)
def shade(C,v,f,L=(.4,.8,.45)):
    n,_=normals(v,f);Z,ID=raster(C,v,f);L=np.array(L)/np.linalg.norm(L)
    im=np.zeros(ID.shape);k=ID>=0;im[k]=40+200*np.clip(n[ID[k]]@L,0,1);return im.astype(np.uint8),Z

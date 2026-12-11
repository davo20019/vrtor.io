# Signed-distance modelling on a voxel grid: muscle masses as tapered capsules and ellipsoids, joined softly, around the real bones.
import numpy as np
from scipy import ndimage as ndi
class Vol:
    def __init__(s,lo,hi,h):
        s.lo=np.array(lo,float); s.h=h; s.n=np.ceil((np.array(hi)-lo)/h).astype(int); s.d=np.full(s.n,9.,np.float32)
        s.ax=[(s.lo[i]+h*np.arange(s.n[i])).astype(np.float32) for i in range(3)]
    def box(s,lo,hi):
        i0=np.clip(np.floor((np.array(lo)-s.lo)/s.h).astype(int),0,s.n); i1=np.clip(np.ceil((np.array(hi)-s.lo)/s.h).astype(int)+1,0,s.n)
        sl=tuple(slice(a,b) for a,b in zip(i0,i1)); return sl,[s.ax[k][sl[k]].reshape([-1 if j==k else 1 for j in range(3)]) for k in range(3)]
    def smin(s,sl,d,k):
        a=s.d[sl]
        if k<=0: np.minimum(a,d,out=a); return
        h=np.maximum(k-np.abs(a-d),0)/k; s.d[sl]=np.minimum(a,d)-h*h*h*k/6
    def smax(s,sl,d,k):
        a=s.d[sl]; h=np.maximum(k-np.abs(a-d),0)/k; s.d[sl]=np.maximum(a,d)+h*h*h*k/6
    def _rc(s,g,a,b,ra,rb,sq=None):
        a=np.array(a,np.float32); ab=np.array(b,np.float32)-a; L=float(ab@ab)+1e-9
        p=[g[k]-a[k] for k in range(3)]; t=np.clip((p[0]*ab[0]+p[1]*ab[1]+p[2]*ab[2])/L,0,1)
        q=[p[k]-t*ab[k] for k in range(3)]
        if sq is not None: q=[q[k]/sq[k] for k in range(3)]
        return np.sqrt(q[0]**2+q[1]**2+q[2]**2)-(ra+t*(rb-ra))
    def cone(s,a,b,ra,rb,k=.1,sub=False,sq=None):
        a=np.array(a,float); b=np.array(b,float); m=max(ra,rb)*(max(sq) if sq is not None else 1)+k+.06
        sl,g=s.box(np.minimum(a,b)-m,np.maximum(a,b)+m); d=s._rc(g,a,b,ra,rb,sq)
        s.smax(sl,-d,k) if sub else s.smin(sl,d,k)
    def ell(s,c,r,k=.1,sub=False,rot=None):
        c=np.array(c,float); r=np.array(r,float); m=r.max()+k+.06; sl,g=s.box(c-m,c+m); q=[g[i]-c[i] for i in range(3)]
        if rot is not None: q=[q[0]*rot[0][i]+q[1]*rot[1][i]+q[2]*rot[2][i] for i in range(3)]
        n=np.sqrt(sum((q[i]/r[i])**2 for i in range(3))); n2=np.sqrt(sum((q[i]/r[i]**2)**2 for i in range(3)))
        d=n*(n-1)/np.maximum(n2,1e-6); s.smax(sl,-d,k) if sub else s.smin(sl,d,k)
    def chain(s,pts,k=.1,**kw):
        for (a,ra),(b,rb) in zip(pts[:-1],pts[1:]): s.cone(a,b,ra,rb,k,**kw)
    def loft(s,st,k=.1,wide=.45,e_top=2.,e_bot=2.4):
        """st rows: z, top y, bottom y, half width."""
        from scipy.interpolate import PchipInterpolator as PC
        st=np.array(sorted(st),float); z=s.ax[2]; i=np.where((z>=st[0,0])&(z<=st[-1,0]))[0]; zz=z[i]
        top,bot,hw=[PC(st[:,0],st[:,c])(zz).astype(np.float32) for c in(1,2,3)]
        sl=(slice(None),slice(None),slice(i[0],i[-1]+1)); yc=bot+(top-bot)*wide
        y=s.ax[1].reshape(1,-1,1)-yc.reshape(1,1,-1); ru=(top-yc).reshape(1,1,-1); rd=(yc-bot).reshape(1,1,-1); x=np.abs(s.ax[0]).reshape(-1,1,1)/hw.reshape(1,1,-1)
        up=y>0; yn=np.abs(np.where(up,y/ru,y/rd)); e=np.where(up,e_top,e_bot)
        n=(x**e+yn**e)**(1/e); rmin=np.minimum(np.minimum(ru,rd),hw.reshape(1,1,-1)); s.smin(sl,((n-1)*rmin).astype(np.float32),k)
    def voxels(s,V,F,step=None):
        """Boolean shell of a triangle mesh."""
        step=step or s.h*.6; t=V[F]; l=np.max([np.linalg.norm(t[:,i]-t[:,j],axis=1) for i,j in((0,1),(1,2),(2,0))],0); out=np.zeros(s.n,bool)
        for m in np.unique(np.ceil(l/step).astype(int).clip(1,60)):
            tt=t[np.ceil(l/step).astype(int).clip(1,60)==m]
            for i in range(m+1):
                for j in range(m+1-i):
                    p=tt[:,0]*(1-(i+j)/m)+tt[:,1]*(i/m)+tt[:,2]*(j/m); q=np.round((p-s.lo)/s.h).astype(int); ok=((q>=0)&(q<s.n)).all(1); q=q[ok]; out[q[:,0],q[:,1],q[:,2]]=True
        return out
    def dist(s,occ): # signed distance of a boolean solid (m)
        return ((ndi.distance_transform_edt(~occ)-ndi.distance_transform_edt(occ)+.5*occ-.5*(~occ))*s.h).astype(np.float32)
    def mesh(s,iso=0,smooth=1.0,d=None):
        from skimage.measure import marching_cubes
        d=s.d if d is None else d
        if smooth: d=ndi.gaussian_filter(d,smooth)
        v,f,n,_=marching_cubes(d,iso,gradient_direction='ascent'); return v*s.h+s.lo,f[:,::-1]
def closing(v,occ,r):
    """Fills gaps narrower than 2r and any hollow inside; returns a solid."""
    a=ndi.distance_transform_edt(~occ)*v.h<r; a=ndi.binary_fill_holes(a); return ndi.distance_transform_edt(a)*v.h>r
def biggest(v,f):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n,l=connected_components(coo_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,1]],np.r_[f[:,1],f[:,2]])),shape=(len(v),)*2),directed=False); k=np.bincount(l).argmax(); m=l==k; idx=np.cumsum(m)-1; return v[m],idx[f[m[f[:,0]]]]

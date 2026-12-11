# renders an npz mesh in W frame (x left, y up, z fwd) orthographically with a labelled grid. numpy z-buffer splat of triangles (fast enough).
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFont
FONT=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',15)
def render(V,F,right,up,center,scale,size=1100,color=None,grid=.2,out='o.png',marks=()):
    right=np.array(right,float); up=np.array(up,float); d=np.cross(right,up)  # towards viewer
    C=np.array(center,float); u=(V-C)@right; v=(V-C)@up; w=(V-C)@d
    k=size/scale; px=size/2+u*k; py=size/2-v*k
    tri=V[F]; n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]); nl=np.linalg.norm(n,axis=1)+1e-12; n/=nl[:,None]
    sh=np.clip(n@(d*.75+up*.5+right*.3)/np.linalg.norm(d*.75+up*.5+right*.3),0,1)*.8+.2
    col=np.full((len(F),3),200.) if color is None else np.asarray(color,float)
    # sample points on triangles
    a=np.stack([px,py],1)[F]; A=np.abs(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]))/2
    ns=np.clip(np.ceil(A*2.2),1,4000).astype(int); idx=np.repeat(np.arange(len(F)),ns)
    rng=np.random.default_rng(0); r=rng.random((len(idx),2)); s=np.sqrt(r[:,0]); b=np.stack([1-s,s*(1-r[:,1]),s*r[:,1]],1)
    X=(a[idx]*b[:,:,None]).sum(1); Z=(w[F][idx]*b).sum(1)
    xi=X[:,0].astype(int); yi=X[:,1].astype(int); ok=(xi>=0)&(xi<size)&(yi>=0)&(yi<size)
    xi,yi,Z,idx=xi[ok],yi[ok],Z[ok],idx[ok]; o=np.argsort(Z); img=np.zeros((size,size,3))+[25,32,45]
    img[yi[o],xi[o]]=(col[idx]*sh[idx][:,None])[o]
    im=Image.fromarray(img.astype('u1')); dr=ImageDraw.Draw(im)
    nm='xyz'
    for ax,vec,hor in((right,right,1),(up,up,0)):
        i=int(np.argmax(abs(vec))); sg=np.sign(vec[i])
        lo=C[i]-scale/2; hi=C[i]+scale/2
        for g in np.arange(np.ceil(lo/grid)*grid,hi,grid):
            t=size/2+(g-C[i])*sg*k*(1 if hor else -1)
            if hor: dr.line([(t,0),(t,size)],fill=(70,90,120),width=1); dr.text((t+2,2),f'{nm[i]}{g:.1f}',fill=(255,230,120),font=FONT)
            else: dr.line([(0,t),(size,t)],fill=(70,90,120),width=1); dr.text((2,t+1),f'{nm[i]}{g:.1f}',fill=(255,230,120),font=FONT)
    for name,p in marks:
        p=np.array(p); m=((p-C)@right*k+size/2,size/2-(p-C)@up*k); dr.ellipse([m[0]-5,m[1]-5,m[0]+5,m[1]+5],outline=(255,60,60),width=2); dr.text((m[0]+6,m[1]-8),name,fill=(255,120,120),font=FONT)
    im.save(out)
VIEWS={'L':((0,0,-1),(0,1,0)),'R':((0,0,1),(0,1,0)),'T':((-1,0,0),(0,0,1)),'B':((1,0,0),(0,0,1)),'F':((1,0,0),(0,1,0)),'K':((-1,0,0),(0,1,0))}
def load_tri():
    d=np.load('Tricer.npz'); P=d['P']; V=np.stack([-P[:,1],P[:,0],P[:,2]],1); return V,d
if __name__=='__main__':
    V,d=load_tri(); F=d['T']
    for spec in sys.argv[1:]:
        n,c,s=spec.split(':'); c=list(map(float,c.split(',')))
        render(V,F,*VIEWS[n[0]],c,float(s),out=f'w-{n}.png',grid=.1)

# The living mammoth's body under its coat, built round the Smithsonian's bones (woolly.npz).
import numpy as np, json
from vol import *
from mam import V,d
F=d['T']; h=.018
v=Vol((-1.26,-.108,-3.0),(1.26+h*.4,3.9,2.0),h); ALL=tuple(slice(None) for _ in range(3)); print(v.n)
L=lambda x,y,z:np.array([x,y,z],float)
# trunk: hump over the shoulders, back falling to the hips
v.loft([(-2.35,2.50,1.95,.30),(-2.15,2.72,1.80,.46),(-1.85,2.92,1.62,.62),(-1.5,3.08,1.46,.78),(-1.1,3.24,1.38,.87),(-.7,3.36,1.36,.88),(-.3,3.44,1.38,.83),(.05,3.42,1.48,.74),(.3,3.32,1.72,.58),(.55,3.22,2.12,.44),(.8,3.15,2.4,.34)],k=.02,wide=.45,e_top=1.95,e_bot=2.4)
LEGS={'FL':[(.42,2.25,.12),(.42,1.25,.17),(.29,.5,.40),(.25,.10,.48)],'FR':[(-.40,2.25,.08),(-.36,1.28,-.03),(-.26,.5,-.16),(-.26,.10,-.14)],'HL':[(.40,2.05,-1.85),(.42,1.05,-1.76),(.41,.38,-1.77),(.40,.10,-1.69)],'HR':[(-.36,2.05,-1.93),(-.32,1.05,-2.02),(-.31,.38,-2.36),(-.34,.10,-2.30)]}
for n,(a,b,c,f) in LEGS.items():
    a,b,c,f=map(lambda q:L(*q),(a,b,c,f)); s=np.sign(a[0])
    if n[0]=='F':
        v.cone(L(s*.40,2.85,-.02),a+[s*.05,0,0],.26,.34,.2,sq=(.8,1,1)); v.cone(a+[s*.03,0,0],b,.32,.215,.16); v.cone(L(s*.46,2.4,-.28),b+[0,.15,-.12],.24,.18,.16); v.cone(b,c,.21,.165,.1)
    else:
        v.cone(L(s*.42,2.45,-1.65),b+[0,.25,.03],.40,.24,.2); v.cone(L(s*.30,2.25,-2.15),b+[0,.1,-.08],.28,.19,.16); v.cone(b,c,.205,.165,.1)
    v.cone(c,f+[0,-.02,.0],.165,.205,.08); v.cone(f+[0,-.04,.02],f+[0,-.06,.05],.215,.22,.05)
# neck, throat, head hump
v.cone((.0,2.95,.15),(0,2.95,.80),.44,.36,.2); v.cone((0,2.45,.3),(0,2.55,.95),.32,.26,.16)
v.ell((0,2.0,-.75),(.86,.62,1.0),.2); v.ell((0,1.75,-.1),(.45,.35,.6),.2)
v.d=ndi.gaussian_filter(v.d,2.2)
# bones under at least this much flesh; the tusks and feet stay out
P=V[F].mean(1); tusk=((P[:,1]<2.36)&(P[:,2]>1.0)&(abs(P[:,0])>.12))|(P[:,2]>1.36)
keep=~tusk&(P[:,1]>.42)&~((P[:,2]<-2.05)&(abs(P[:,0])<.2)&(P[:,1]<2.35))
head=(P[:,2]>.56)&~tusk
occ=v.voxels(V,F[keep&~head]); D=ndi.distance_transform_edt(~occ).astype(np.float32)*h; v.smin(ALL,D-.045,.2)
hk=v.voxels(V,F[head]); solid=closing(v,hk,.09); hd=ndi.gaussian_filter(v.dist(solid)-.035,1.2)
v2=Vol(v.lo,v.lo+v.n*h,h); v2.n=v.n; v2.ax=v.ax; v2.d=np.minimum(hd,(hd+hd[::-1])/2).astype(np.float32)
c0=.05 # the skull sits a little to the left
v2.ell((c0,3.46,.78),(.25,.16,.22),.16); v2.ell((c0,3.2,.72),(.40,.34,.28),.16)     # fat and hair pad on the dome
for k in(1,-1):
    v2.ell((c0+k*.27,2.72,.92),(.15,.28,.24),.12); v2.ell((c0+k*.30,2.93,1.02),(.09,.10,.11),.06); v2.chain([((c0+k*.14,2.75,1.2),.15),((c0+k*.19,2.5,1.27),.135),((c0+k*.22,2.32,1.33),.11)],.08)   # cheeks, brow, the sheaths the tusks come out of
for q in ([(.22,2.32,1.22,.14),(.26,2.24,1.29,.14),(.33,2.14,1.37,.135),(.41,2.05,1.44,.12),(.50,1.99,1.53,.105),(.575,1.97,1.60,.092)],[(-.12,2.32,1.22,.14),(-.16,2.26,1.29,.14),(-.22,2.15,1.37,.135),(-.29,2.05,1.44,.12),(-.38,1.985,1.515,.105),(-.46,1.95,1.585,.092)]): v2.chain([(p[:3],p[3]) for p in q],.05)
v2.chain([((c0,2.35,.95),.14),((c0,2.28,1.12),.07)],.12)   # lower lip
# trunk: down, a little forward, tip curled in, two lips
T=np.array([(c0,3.02,1.16),(c0,2.78,1.30),(c0,2.45,1.40),(c0,2.05,1.44),(c0,1.65,1.42),(c0,1.28,1.37),(c0,.95,1.34),(c0,.70,1.40),(c0,.56,1.53),(c0,.56,1.66)]); R=np.array([.24,.22,.195,.17,.148,.13,.112,.10,.088,.078])
from scipy.interpolate import CubicSpline
t=np.linspace(0,len(T)-1,50); Tc=CubicSpline(np.arange(len(T)),T)(t); Rc=np.interp(t,np.arange(len(T)),R); Rc=Rc*(1+.012*np.sin(np.arange(50)*2.2)*(t>2))
v2.chain([(p,r) for p,r in zip(Tc,Rc)],.04)
v2.cone(Tc[-1],Tc[-1]+[0,.055,.06],.055,.028,.03); v2.cone(Tc[-1],Tc[-1]+[0,-.05,.04],.06,.045,.03)
for k in(1,-1): v2.ell((c0+k*.028,.565,1.735),(.02,.022,.05),.02,sub=True); v2.ell((c0+k*.355,2.935,1.06),(.04,.036,.05),.025,sub=True)
# ears: small, against the side of the head
for k in(1,-1):
    e=np.array([c0+k*.415,2.80,.70]); a=np.radians(30); rot=[np.array([np.cos(a),0,-k*np.sin(a)]),np.array([0,1.,0]),np.array([k*np.sin(a),0,np.cos(a)])]
    v2.ell(e+[k*.03,-.02,-.06],(.032,.17,.12),.05,rot=rot); v2.ell(e+[0,.05,.02],(.09,.12,.1),.08)
v.smin(ALL,v2.d,.06)
# tail: short, with the flap at its root
v.chain([((0,2.45,-2.28),.15),((0.01,2.15,-2.42),.085),((.02,1.75,-2.47),.055),((.02,1.45,-2.47),.035)],.06)
v.d=np.maximum(v.d,-v.ax[1].reshape(1,-1,1))
VV,FF=v.mesh(smooth=.6); VV,FF=biggest(VV,FF); VV[:,1]=np.maximum(VV[:,1],0); print(len(VV),len(FF))

from scipy.ndimage import map_coordinates
hq=map_coordinates(v2.d,((VV-v.lo)/h).T,order=1); head_=1-np.clip(hq/.06,0,1)
dt=np.min(np.stack([np.linalg.norm(VV-p,axis=1)-r for p,r in zip(Tc,Rc)]),0); it=np.argmin(np.stack([np.linalg.norm(VV-p,axis=1) for p in Tc]),0)/49.; trunk_=np.where(dt<.06,it,0)
np.savez('mam_flesh.npz',V=VV.astype('f4'),F=FF,trunk=Tc,trunkr=Rc,head=head_,trunkt=trunk_); json.dump({k:[list(q) for q in p] for k,p in LEGS.items()},open('mam_legs.json','w'))
m=d['tl']; np.savez('mam_posed.npz',V=V,F=F)
np.savez('mam_tusks_posed.npz',V=V,F=F[tusk])
np.savez('mam_sdf.npz',d=ndi.gaussian_filter(v.d,.6).astype('f2'),lo=v.lo,h=h)

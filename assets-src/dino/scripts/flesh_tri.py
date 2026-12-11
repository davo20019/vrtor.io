# The living Triceratops: a body built round the Smithsonian's bones (tri_posed.npz). Left and right alike.
import numpy as np, json, time
from vol import *
d=np.load('tri_posed.npz'); V,F,l=d['V'],d['F'],d['l']; fl=l[F[:,0]]
J0={k:np.array(v) for k,v in json.load(open('tri_joints.json')).items()}
J={}
for n in('hip','knee','ank','sho','elb','wri'):
    m=(J0[n+'L']+J0[n+'R']*[-1,1,1])/2; J[n]=m
print({k:v.round(3).tolist() for k,v in J.items()}); json.dump({k:v.tolist() for k,v in J.items()},open('tri_j.json','w'))
h=.016
v=Vol((-1.2,-.112,-2.8),(1.2+h*.5,3.0,4.6),h)
ALL=tuple(slice(None) for _ in range(3)); v.n[0]=151
v=Vol((-1.2,-.112,-2.8),(1.2+h*.4,3.0,4.6),h); print(v.n, v.ax[0][[0,-1]])
v.loft([(-2.66,1.40,1.35,.02),(-2.3,1.6,1.42,.065),(-1.8,1.94,1.58,.135),(-1.3,2.25,1.66,.22),(-.95,2.43,1.46,.31),(-.65,2.56,1.28,.44),(-.25,2.68,1.12,.60),(.1,2.75,1.02,.70),(.4,2.78,.90,.79),(.75,2.76,.80,.85),(1.1,2.69,.80,.83),(1.5,2.57,.89,.70),(1.9,2.43,1.02,.56),(2.2,2.28,1.13,.47),(2.55,2.14,1.24,.40),(2.85,1.95,1.32,.30)],k=.02,wide=.46,e_top=1.85,e_bot=2.5)
for k in(1,-1):
    M=np.array([k,1,1.]); X=lambda x,y,z:np.array([k*x,y,z]); hip,kn,an,sh,el,wr=[J[n]*M for n in('hip','knee','ank','sho','elb','wri')]
    # rump over the hip blade, thigh, muscle from the tail, calf, ankle, foot
    v.chain([(X(.48,2.40,.85),.2),(X(.46,2.38,.4),.28),(X(.36,2.34,-.1),.30),(X(.22,2.2,-.6),.26)],.28)
    v.cone(X(.46,2.15,.30),kn+X(.0,.14,.0),.37,.225,.16,sq=(.8,1,1.0)); v.cone(X(.40,2.05,-.10),kn+X(0,.06,-.14),.30,.17,.14)
    v.cone(X(.16,2.05,-1.0),X(.46,1.60,-.02),.20,.22,.18); v.cone(X(.44,2.2,.6),kn+X(0,.16,.06),.24,.2,.16)
    v.cone(kn+X(0,0,.02),kn*.5+an*.5+X(0,.04,-.03),.205,.185,.1); v.cone(kn+X(0,-.08,-.12),an+X(0,.14,-.05),.17,.12,.1); v.cone(kn*.5+an*.5,an+X(0,.02,.01),.175,.155,.08)
    ft=X(.54,.12,.30); v.cone(an,ft,.155,.17,.08); v.cone(ft+X(0,-.02,-.02),X(.54,.04,.27),.19,.19,.06)
    # shoulder, upper arm, triceps, chest, forearm, hand
    v.cone(X(.47,2.02,1.45),sh+X(.08,.02,.02),.20,.29,.18,sq=(.8,1,1)); v.cone(sh+X(.07,-.02,.0),el+X(0,.05,.03),.27,.2,.14); v.cone(X(.52,1.62,1.42),el+X(0,.06,-.10),.24,.17,.14)
    v.cone(sh+X(-.1,-.1,.06),X(.22,1.10,1.75),.23,.22,.16); v.cone(X(.2,1.2,1.75),X(.22,1.5,2.2),.26,.24,.16)
    v.cone(el+X(0,.02,-.04),el*.45+wr*.55,.195,.165,.1); v.cone(el*.45+wr*.55,wr+X(0,.02,0),.165,.135,.08)
    hf=X(.55,.12,1.52); v.cone(wr+X(0,.0,0),hf,.14,.155,.07); v.cone(hf+X(0,-.02,-.02),X(.55,.04,1.49),.17,.17,.05)
v.cone((0,2.05,1.7),(0,1.98,2.55),.37,.30,.2); v.cone((0,1.55,2.1),(0,1.47,2.95),.36,.24,.16); v.ell((0,1.24,.72),(.86,.46,1.0),.2)
for k in(1,-1): v.cone((k*.2,1.85,1.8),(k*.28,1.85,2.65),.33,.24,.16)
v.d=ndi.gaussian_filter(v.d,2.6)
TOES=[]
for k in(1,-1):
    X=lambda x,y,z:np.array([k*x,y,z])
    for base,fan in((X(.54,.115,.32),((-30,.062,.20),(-9,.072,.235),(13,.072,.23),(35,.058,.19))),(X(.55,.11,1.54),((-40,.054,.165),(-13,.062,.195),(16,.062,.19),(48,.046,.16)))):
        for a,r,e in fan:
            a=np.radians(a); D=X(np.sin(a),0,np.cos(a)); kn_=base+D*e*.55+X(0,.0,0); tip=base+D*e+X(0,-.055,0)
            v.cone(base-D*.02,kn_,r*1.2,r*1.12,.05); v.cone(kn_,tip,r*1.12,r*.95,.02)
            TOES.append((tip,D,r,k))
# bones under at least this much flesh, on both sides alike (feet apart: their flesh is modelled on the living animal's)
occ=v.voxels(V,F[np.isin(fl,[0,1,2,3,4,5,6,9,10,11,12])&(V[F[:,0],1]>.5)]); occ|=occ[::-1]; D=ndi.distance_transform_edt(~occ).astype(np.float32)*h
v.smin(ALL,D-.03,.12); v.d=ndi.gaussian_filter(v.d,.9)
# ---- head: the real skull, evened out left to right, hollows closed, with skin, cheeks and muscle
sk=v.voxels(V,F[np.isin(fl,[15,16])]); X_,Y_,Z_=np.meshgrid(*v.ax,indexing='ij',sparse=True)
sk&=~((Z_>3.46)&(Y_>1.86)&(abs(X_)>.16))
solid=closing(v,sk,.06); hd=v.dist(solid); hd=(hd+hd[::-1])/2-.006
v2=Vol(v.lo,v.lo+v.n*h,h); v2.n=v.n; v2.d=hd.astype(np.float32); v2.ax=v.ax
for k in(1,-1):
    X=lambda x,y,z:np.array([k*x,y,z])
    v2.chain([(X(.12,1.50,3.46),.13),(X(.10,1.43,3.70),.14),(X(.075,1.33,3.86),.10)],.06); v2.ell(X(.06,1.52,3.84),(.08,.10,.12),.06)   # fleshy nose
    v2.chain([(X(.25,1.38,3.15),.13),(X(.215,1.27,3.42),.11),(X(.15,1.18,3.66),.085),(X(.09,1.13,3.84),.055)],.09); v2.ell(X(.30,1.50,3.02),(.16,.2,.2),.1)  # cheek, jaw muscle
    v2.ell(X(.30,1.73,3.31),(.075,.11,.12),.06)                                   # round the eye
    # brow horn in its sheath, a smooth taper
    t=np.linspace(0,1,14)[:,None]; B0,B1,B2,B3=[np.array(p) for p in((.265,1.93,3.28),(.37,2.10,3.62),(.46,2.06,4.0),(.50,2.28,4.42))]
    c=(1-t)**3*B0+3*(1-t)**2*t*B1+3*(1-t)*t*t*B2+t**3*B3; r=.135*(1-t[:,0]**1.35)**.8+.008
    v2.chain([(p*[k,1,1],q) for p,q in zip(c,r)],.03)
v2.chain([((0,1.50,3.74),.12),((0,1.60,3.83),.09),((0,1.72,3.90),.05),((0,1.81,3.93),.016)],.05)   # nose horn
v2.ell((0,1.18,3.35),(.17,.10,.35),.08)
# knobs round the frill's edge
ii=np.argwhere((hd<0)); P=v.lo+ii*h; P=P[(P[:,2]<2.95)&(P[:,0]>=-1e-6)&(P[:,1]>1.45)]; c0=np.array([0,1.95]); ang=np.degrees(np.arctan2(P[:,1]-c0[1],P[:,0])); rad=np.hypot(P[:,0],P[:,1]-c0[1])
for a in(-26,-13,0,13,26,39,52,65,78,90):
    s=abs(ang-a)<4; i=np.argsort(rad[s])[-14:]; p=P[s][i].mean(0)
    if a==90: p[0]=0
    o=np.array([np.cos(np.radians(a)),np.sin(np.radians(a)),-.1]); o/=np.linalg.norm(o); tg=np.cross(o,[0,0,1.]); tg/=np.linalg.norm(tg); nn=np.cross(o,tg)
    for k in((1,-1) if a<90 else (1,)): M=np.array([k,1,1.]); v2.ell((p-o*.004)*M,(.08,.06,.034),.03,rot=[tg*M,o*M,nn*M])
v2.d=ndi.gaussian_filter(v2.d,.8)
for k in(1,-1):
    v2.ell((k*.165,1.44,3.80),(.06,.03,.055),.03,sub=True); v2.ell((k*.325,1.77,3.325),(.05,.052,.07),.03,sub=True)  # nostril, eye socket
v2.chain([((.5*k*0,0,0),0)]*0+[]) if False else None
# ear opening, mouth line
for k in(1,-1):
    P_=[(k*.07,1.085,3.93),(k*.15,1.12,3.75),(k*.215,1.185,3.55),(k*.27,1.27,3.36)]
    v2.chain([(p,.012) for p in P_],.02,sub=True)
v.smin(ALL,v2.d,.04)
v.d=np.maximum(v.d,-Y_)
VV,FF=v.mesh(smooth=.6); VV,FF=biggest(VV,FF); VV[:,1]=np.maximum(VV[:,1],0); print(len(VV),len(FF))
# ---- what each part of the skin is
x,y,z=abs(VV[:,0]),VV[:,1],VV[:,2]; ss=lambda a,b,q:np.clip((q-a)/(b-a),0,1)**2*(3-2*np.clip((q-a)/(b-a),0,1))
Pq=np.stack([x,y,z],1); dh=np.min(np.stack([np.linalg.norm(Pq-p,axis=1)-q for p,q in zip(c[2:],r[2:])],1),1)
tt=np.linspace(0,1,120)[:,None]; cc=(1-tt)**3*B0+3*(1-tt)**2*tt*B1+3*(1-tt)*tt*tt*B2+tt**3*B3; from scipy.spatial import cKDTree
dq,iq=cKDTree(cc).query(Pq); hornt=iq/119.; rq=.135*(1-hornt**1.35)**.8+.008; horn=(1-ss(.012,.03,dq-rq))*ss(.0,.10,hornt+.02*np.sin(z*40+y*31)+.02*np.sin(x*70))
nh=ss(1.6,1.65,y)*ss(3.74,3.78,z)*(abs(x)<.14)*(y<1.95); horn=np.maximum(horn,nh); hornt=np.where(nh>.5,ss(1.6,1.85,y),hornt)
beak=ss(0,.03,z-(3.55+(y-.98)*.86))*(y<1.43)*(z>3.5)
hoof=np.zeros(len(VV))
for tip,D,rr,k in TOES:
    if k<0: continue
    q=Pq-tip; hoof=np.maximum(hoof,ss(-rr*.35,-rr*.15,q@D)*(np.linalg.norm(q,axis=1)<rr*1.9)*(y<.15))
frill=ss(3.12,2.8,z)*ss(1.5,1.6,y)*ss(2.2,2.35,z); frill=np.where((hd.min()<9)&(z<3.2),frill,0)
# frill only where the head is
from scipy.ndimage import map_coordinates
hq=map_coordinates(v2.d,((VV-v.lo)/h).T,order=1); head=1-ss(0.,.05,hq); frill*=head
rim=frill*ss(.60,.74,np.hypot(x,y-1.95))
np.savez('tri_flesh.npz',V=VV.astype('f4'),F=FF,horn=horn,hornt=hornt,beak=beak,hoof=hoof,frill=frill,rim=rim,head=head)

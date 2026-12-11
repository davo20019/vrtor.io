import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from wrender import *
import seg_tri as st
NAMES=st.NAMES
V,d=load_tri(); F=d['T']; N0=d['N']; N=np.stack([-N0[:,1],N0[:,0],N0[:,2]],1); l=np.load('tri_seg.npz')['lbl']
nz=lambda v:np.array(v,float)/np.linalg.norm(v)
def frame(t,left):  # columns left, up, fwd
    t=nz(t); u=nz(np.cross(t,left)); lf=np.cross(u,t); return np.stack([lf,u,t],1)
# ---------- spine stations, tail to head: source centre, target pitch (deg), left vector
ST=[((.7,-.35,-2.9),20),((.68,.1,-2.5),22),((.58,.25,-2.36),22),((.39,.46,-2.25),22),((.23,.7,-2.09),21),((.12,.87,-1.78),17),((.045,.97,-1.4),8),((.027,.985,-1.0),0),((.012,.94,-.7),-1),((.0,.85,-.39),-6),((.0,.72,0.),-12),((.03,.48,.39),-17),((.097,.27,.70),-18),((.155,.04,.97),-12),((.185,-.1,1.16),-6),((.195,-.24,1.33),-3),((.2,-.35,1.55),-2)]
LEFT=[None]*5+[(.994,.088,.07)]*3+[(.994,.088,.07),(.99,.12,.08),(.983,.159,.094),(.984,.17,.05),(.984,.175,.025),(.975,.22,.01)]+[(.971,.241,.005)]*3
C=np.array([s[0] for s in ST]); th=np.radians([s[1] for s in ST]); n=len(ST)
T=np.array([nz(C[min(i+1,n-1)]-C[max(i-1,0)]) for i in range(n)])
Fs=[None]*n; lf=np.array([.994,.088,.07])
for i in range(5,n): Fs[i]=frame(T[i],LEFT[i])
for i in range(4,-1,-1): # parallel transport down the tail
    lf=Fs[i+1][:,0]; lf=lf-T[i]*(lf@T[i]); Fs[i]=frame(T[i],nz(lf))
# the sacrum moves as one piece
for i in (6,7,8): Fs[i]=Fs[7]
th[6]=th[8]=th[7]
Ft=[np.stack([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]],1) for a in th]
Ct=np.zeros((n,3)); Ct[7]=[0,0,0]
for i in range(8,n): L=np.linalg.norm(C[i]-C[i-1]); a=(th[i]+th[i-1])/2; Ct[i]=Ct[i-1]+L*np.array([0,np.sin(a),np.cos(a)])
for i in range(6,-1,-1): L=np.linalg.norm(C[i]-C[i+1]); a=(th[i]+th[i+1])/2; Ct[i]=Ct[i+1]-L*np.array([0,np.sin(a),np.cos(a)])
for i in (6,8): Ct[i]=Ct[7]+Ft[7]@Fs[7].T@(C[i]-C[7])
for i in range(9,n): L=np.linalg.norm(C[i]-C[i-1]); a=(th[i]+th[i-1])/2; Ct[i]=Ct[i-1]+L*np.array([0,np.sin(a),np.cos(a)])
for i in range(5,-1,-1): L=np.linalg.norm(C[i]-C[i+1]); a=(th[i]+th[i+1])/2; Ct[i]=Ct[i+1]-L*np.array([0,np.sin(a),np.cos(a)])
R=[Ft[i]@Fs[i].T for i in range(n)]
# fine stations
from scipy.spatial.transform import Rotation as Ro, Slerp
arc=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]); sl=Slerp(arc,Ro.from_matrix(np.array(R)))
from scipy.interpolate import PchipInterpolator as PC
cS=PC(arc,C); cT=PC(arc,Ct)
ss=np.linspace(0,arc[-1],400); cs=cS(ss)
# each axial vertex takes the s of the spine vertex nearest along the bone surface
W,T3,inv,G=st.W,st.T,st.inv,st.G
lw=np.zeros(len(W),int); lw[inv]=l
axw=np.where(lw==0)[0]; tk=cKDTree(cs); dist,ii=tk.query(W[axw]); seeds=axw[dist<.13]; sseed=ss[ii[dist<.13]]
# plain-length graph inside the axial label
e=st.e; m=(lw[e[:,0]]==0)&(lw[e[:,1]]==0); ee=e[m]; LL=np.linalg.norm(W[ee[:,0]]-W[ee[:,1]],axis=1)*(1+8*st.conc[m]**2)+1e-9
Ga=coo_matrix((LL,(ee[:,0],ee[:,1])),shape=(len(W),)*2).tocsr(); Ga=Ga+Ga.T
D,_,src=dijkstra(Ga,directed=False,indices=seeds,min_only=True,return_predecessors=True)
sv=np.zeros(len(W)); sm=dict(zip(seeds,sseed)); ok=np.isfinite(D)&(src>=0); sv[ok]=[sm[x] for x in src[ok]]
bad=(lw==0)&~ok; print('unreached axial',bad.sum())
if bad.any(): good=np.where((lw==0)&ok)[0]; sv[bad]=sv[good[cKDTree(W[good]).query(W[bad])[1]]]
# the hip bones belong to the sacrum
hip=(lw==0)&(((W[:,2]<-.62)&(W[:,2]>-1.75)&(abs(W[:,0]-.03)>.13)&(sv>arc[5]-.1))|((W[:,2]<-.7)&(W[:,2]>-1.9)&(W[:,1]<.84)&(abs(W[:,0])<.6)&(sv>arc[4])))
hip|=(lw==0)&(W[:,2]<-.2)&(W[:,2]>-.75)&(abs(W[:,0])>.3)&(W[:,1]>1.0)&(W[:,1]>1.0)
sv[hip]=arc[7]
# smooth within a rib: average s over neighbours near in space is not needed; vertebra quantise: none
def axial(P,s,vec=False):
    rot=sl(np.clip(s,0,arc[-1])); 
    return rot.apply(P) if vec else cT(s)+rot.apply(P-cS(s))
out=V.copy(); No=N.copy(); sV=sv[inv]
a=l==0; out[a]=axial(V[a],sV[a]); No[a]=axial(N[a],sV[a],True)
# ---------- shoulder blades ride on the ribcage
def rigid(i,s): 
    m=l==NAMES.index(i); out[m]=axial(V[m],np.full(m.sum(),s)); No[m]=axial(N[m],np.full(m.sum(),s),True)
sc=arc[11]+.12
TUNE=dict(scapdown=(0,0,0))
def place(m,Rm,p0,p1): out[m]=(V[m]-p0)@Rm.T+p1; No[m]=N[m]@Rm.T
def bone(nm,a,b,hinge,ta,tdir,thinge):
    """nm: source joint a (near), b (far), hinge ~ the animal's left; to joint ta, pointing tdir."""
    ds=nz(np.array(b)-a); dt=nz(tdir); Fs_=frame(ds,hinge); Ft_=frame(dt,thinge); Rm=Ft_@Fs_.T
    m=l==NAMES.index(nm); place(m,Rm,np.array(a),np.array(ta)); return np.array(ta)+dt*np.linalg.norm(np.array(b)-a)
def dirp(deg,out_=0):  # in the side plane: 0 = straight down, + = forward; out_ = towards left
    a=np.radians(deg); o=np.radians(out_); return np.array([np.sin(o),-np.cos(a)*np.cos(o),np.sin(a)*np.cos(o)])
J={}
def tov(p,s): return axial(np.array([p],float),np.array([s]))[0]
cen=lambda nm,f: V[l==NAMES.index(nm)][f(V[l==NAMES.index(nm)])].mean(0)
POSE=dict(fem=14,shin=-16,foot=40,hum=-36,fore=9,hand=38,jaw=-17)
if __name__=='__main__':
    import sys
    # hind legs. source joints
    H={'R':(np.array([-.43,.9,-.9]),np.array([.02,-.06,-.97]),np.array([.37,-.5,-1.50]),np.array([.47,-.74,-1.8])),
       'L':(np.array([.5,.93,-.86]),np.array([.56,.03,-1.1]),np.array([.55,.13,-1.86]),np.array([.55,.13,-2.28]))}
    for sd,k in(('R',-1),('L',1)):
        h,kn,an,to=H[sd]; hinge=nz(np.cross(kn-h,an-kn)); print(sd,'hinge',hinge.round(2),'fem %.2f shin %.2f'%(np.linalg.norm(kn-h),np.linalg.norm(an-kn)))
        hp=tov(h,arc[7]); J['hip'+sd]=hp
        kp=bone('fem'+sd,h,kn,hinge,hp,dirp(POSE['fem'],k*3),(1,0,0)); J['knee'+sd]=kp
        ap=bone('shin'+sd,kn,an,hinge,kp,dirp(POSE['shin'],k*0),(1,0,0)); J['ank'+sd]=ap
        m=l==NAMES.index('foot'+sd); p=V[m]; c=p.mean(0); vt=np.linalg.svd(p-c,full_matrices=False)[2]; nrm=vt[2]
        # toes' direction and the top of the foot
        dt=to-an; dorsal=nrm*np.sign(nrm@(kn-an))*(1); left=np.cross(dorsal,nz(dt)); tp=bone('foot'+sd,an,to,left,ap,dirp(POSE['foot'],k*6),(1,0,0)); J['toe'+sd]=tp
    # the tail's own bones back onto the middle line
    t_=(l==0)&(sV<arc[6]); b=np.round(sV[t_]/.06).astype(int); xs=out[t_,0]
    cnt=np.bincount(b); mx=np.array([np.median(xs[b==i]) if cnt[i]>3 else np.nan for i in range(len(cnt))]); ok_=np.isfinite(mx); mx=np.interp(np.arange(len(cnt)),np.where(ok_)[0],mx[ok_]); mx=np.convolve(np.pad(mx,2,'edge'),np.ones(5)/5,'valid')
    w_=np.clip((arc[6]-sV[t_])/.25,0,1); out[t_,0]-=np.interp(sV[t_]/.06,np.arange(len(mx)),mx)*w_
    for sd in 'RL': rigid('scap'+sd,sc)
    G_={'R':(np.array([-.25,-.25,.48]),np.array([.14,-.56,-.06]),np.array([.50,-.93,-.17]),np.array([.68,-1.08,-.2])),
        'L':(np.array([.6,-.1,.47]),np.array([.69,-.5,-.02]),np.array([.66,-.97,.18]),np.array([.62,-1.3,.2]))}
    for sd,k in(('R',-1),('L',1)):
        s,el,w,fi=G_[sd]; hinge=-nz(np.cross(el-s,w-el)); print(sd,'elbow hinge',hinge.round(2),'hum %.2f fore %.2f'%(np.linalg.norm(el-s),np.linalg.norm(w-el)))
        sp=tov(s,sc); sp[0]=k*abs(sp[0]); J['sho'+sd]=sp
        ep=bone('hum'+sd,s,el,hinge,sp,dirp(POSE['hum'],k*12),(1,0,0)); J['elb'+sd]=ep
        wp=bone('fore'+sd,el,w,hinge,ep,dirp(POSE['fore'],-k*3),(1,0,0)); J['wri'+sd]=wp
        m=l==NAMES.index('hand'+sd); p=V[m]; c=p.mean(0); vt=np.linalg.svd(p-c,full_matrices=False)[2]; nrm=vt[2]; print('hand n',nrm.round(2))
        dt=fi-w; J['_n'+sd]=nrm
        dorsal=nrm*(1 if sd=='R' else 1); left=np.cross(dorsal,nz(dt)); bone('hand'+sd,w,fi,left,wp,dirp(POSE['hand'],0),(1,0,0))
    # skull
    from sym import symplane
    sn=np.array([.873,.277,-.401]); con=np.array([.2,-.33,1.7]); tip=np.array([.72,-.93,2.55]); f=nz(tip-con); f=f-sn*(f@sn)
    Fs_=frame(f,sn); a=np.radians(-33); Ft_=np.stack([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]],1); Rm=Ft_@Fs_.T
    cp=cT(arc[-1])+Ft[-1]@np.array([0,0,.12]); cp[0]=0
    # put the skull's own mid-plane on x = 0
    m=l==15; place(m,Rm,con,cp); mid=((np.array([.204,-.183,1.774])-con)@Rm.T)[0]; out[m,0]-=mid; print('skull off',mid)
    m2=l==16; place(m2,Rm,con,cp); out[m2,0]-=mid
    # close the jaw about its joint
    q=out[m2]; jq=q[q[:,2]<q[:,2].min()+.12].mean(0); a_=np.radians(POSE['jaw']); Rj=np.array([[1,0,0],[0,np.cos(a_),-np.sin(a_)],[0,np.sin(a_),np.cos(a_)]]); jq[1]+=.1; out[m2]=(q-jq)@Rj.T+jq; No[m2]=No[m2]@Rj.T
    J['jaw']=jq; J['condyle']=cp
    g=min(out[l==NAMES.index(x)][:,1].min() for x in('footL','footR')); g2=min(out[l==NAMES.index(x)][:,1].min() for x in('handL','handR')); print('feet',g,'hands',g2)
    out[:,1]-=g
    for k_,v in J.items(): print(k_,(np.array(v)-[0,0 if k_[0]=='_' else g,0]).round(2))
    print('bbox',out.min(0).round(2),out.max(0).round(2))
    e0=np.max([np.linalg.norm(V[F[:,i]]-V[F[:,j]],axis=1) for i,j in((0,1),(1,2),(2,0))],0); e1=np.max([np.linalg.norm(out[F[:,i]]-out[F[:,j]],axis=1) for i,j in((0,1),(1,2),(2,0))],0)
    keep=(e1<1.6*e0+.015); print('cut',(~keep).sum()); F=F[keep]
    import json; json.dump({k:[float(v[0]),float(v[1]-g),float(v[2])] for k,v in J.items() if k[0]!='_'},open('tri_joints.json','w')); json.dump([[float(a) for a in (cT(x)-np.array([0,g,0]))] for x in np.linspace(0,arc[-1],60)],open('tri_spine.json','w'))
    np.savez('tri_posed.npz',V=out,N=No,F=F,U=d['U'],l=l,sV=sV)
    import colorsys
    pal=np.array([[c*255 for c in colorsys.hsv_to_rgb(i*.618%1,.35,.95)] for i in range(len(NAMES))]); pal[0]=(200,195,185)
    ct=[0,1.4,0]
    for nm,s in(('L',7),('R',3),('F',3),('K',3),('L2',3),('L3',3)): 
        c={'L':[0,1.4,.8],'R':[0,1.4,1],'F':[0,1.4,0],'K':[0,1.4,0],'L2':[0,1.4,3],'L3':[0,1.2,.6]}[nm]; render(out,F,*VIEWS[nm[0]],c,s,out=f'p-{nm}.png',color=pal[l[F[:,0]]],grid=.5)

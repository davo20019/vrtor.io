import numpy as np,pickle
from scipy.optimize import least_squares
from rend import *
from solve import mk
from npts import local
v=np.load('N_geo.npz')['v'].astype(float)
def X(px): return local(px,400,1.1)[0]
h=v[(v[:,1]>12.95)&(v[:,1]<13.2)];hl=h[h[:,0].argmax()];hr=h[h[:,0].argmin()]
t=v[(v[:,1]>15.0)&(v[:,1]<15.3)];tl=t[t[:,0].argmax()];tr=t[t[:,0].argmin()]
M=dict(nemesL=hl,nemesR=hr,head=tl,headR=tr,elbow=[X(1741),7.8,1.1],shL=[X(1738),11.49,.9],shR=[X(2166),10.29,1.15],plR=[v[v[:,1]<1.8][:,0].min(),1.95,8.0],toeL=[1.0,2.05,6.0],toeR=[-1.05,2.05,6.0],r4=[X(2166),8.45,1.3],r1=[X(2166),12.8,.95],l1=[X(1730),12.8,1.0])
k=1380/1400
c=lambda x,y:((x-1662)*k+2534,y*k+254)
o=lambda x,y:(x*2,y*2+500)
P131=dict(nemesL=c(1790,305),nemesR=c(2130,305),head=c(1845,115),headR=c(2090,115),elbow=c(1741,690),shL=c(1735,412),shR=c(2166,500),plR=c(2365,1160),toeL=c(2045,1140),toeR=c(2235,1135),r4=c(2165,640),r1=c(2165,325),l1=c(1735,328))
P135=dict(nemesL=o(1317,262),nemesR=o(1533,255),head=o(1372,158),headR=o(1508,150),elbow=o(1290,475),shL=o(1283,318),shR=o(1562,370),plR=o(1862,712),toeL=o(1557,700),toeR=o(1727,700),r4=o(1562,412),r1=o(1550,268),l1=o(1290,272))
cams={}
for n,P,W,H,g,f in (('131N',P131,3840,1816,(6,4,66),5000),('135N',P135,3840,2560,(9,1.6,24),2000)):
    A=np.array([P[i] for i in P]);B=np.array([M[i] for i in P],float)
    def res(p):
        x,y,z=proj(mk(p,W,H),B);return np.r_[x-A[:,0],y-A[:,1],p[5]*200,p[7]*.02,p[8]*.02,(p[6]-np.log(f))*60,(p[1]-1.6)*(60 if n=='135N' else 0)]
    g=np.array(g,float);d=np.array([0,8,1])-g;d/=np.linalg.norm(d)
    q0=[*g,np.arctan2(d[0],d[2]),0,0,np.log(f),A[:,0].mean()-W/2,0] if n=='131N' else [8.5,1.6,24,3.2,0,0,np.log(f),224,630]
    r=least_squares(res,q0,loss='soft_l1',f_scale=15,max_nfev=8000)
    cm=mk(r.x,W,H);x,y,z=proj(cm,B);print(n,np.round(r.x,2));print({i:(int(a),int(b)) for i,a,b in zip(P,x-A[:,0],y-A[:,1])})
    cams[n]=cm
pickle.dump(cams,open('camsN.pkl','wb'))

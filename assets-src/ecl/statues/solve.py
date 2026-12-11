import numpy as np,pickle
from scipy.optimize import least_squares
from rend import *
rv=pickle.load(open('rv.pkl','rb'))
def unproj(C,Z,x,y):
    xi,yi=int(round(x)),int(round(y));w=Z[max(0,yi-4):yi+5,max(0,xi-4):xi+5];z=w[w<1e8]
    if len(z)==0: return None
    z=np.percentile(z,30);q=np.array([(x-C['cx'])/C['f']*z,(y-C['cy'])/C['f']*z,z]);return C['R'].T@(q-C['t'])
k=1380/1400
P={
'131':dict(view='a131',W=3840,H=1816,ox=662,ph=lambda x,y:(x*k+883,y*k+254),guess=(2,3,70,24),pts=[
((170,270),(983,312)),((533,292),(1327,335)),((250,165),(1060,215)),((243,645),(1063,650)),((400,655),(1230,648)),((262,965),(1105,975)),((130,740),(960,752)),((40,1150),(898,1150)),((487,1155),(1375,1150)),((145,1180),(1022,1180)),((572,497),(1362,515)),((117,572),(940,597)),((235,92),(1040,140)),((465,92),(1262,145))]),
'133':dict(view='a133',W=1920,H=2880,ox=933,ph=lambda x,y:(x*1920/933,y*2880/1400),guess=(9,1.6,20,48),pts=[
((120,298),(1135,285)),((409,392),(1420,380)),((200,232),(1211,222)),((100,520),(1127,545)),((147,550),(1186,607)),((240,850),(1282,905)),((563,1080),(1590,1135)),((820,1040),(1803,1108)),((455,720),(1480,782)),((527,540),(1548,603)),((68,655),(1053,652)),((562,895),(1573,945)),((78,1062),(1062,1108)),((285,140),(1300,143))]),
'132':dict(view='a132',W=1920,H=2031,ox=1323,ph=lambda x,y:(x*1920/1323,y*2031/1400),guess=(17,1.6,15,48),pts=[
((305,205),(1643,222)),((275,600),(1625,590)),((285,525),(1637,520)),((410,632),(1752,612)),((170,1095),(1497,1095)),((350,1120),(1695,1093)),((487,945),(1825,920)),((118,655),(1462,628)),((112,925),(1450,907)),((212,1125),(1551,1100)),((362,1130),(1700,1097)),((683,690),(1998,650)),((683,795),(2003,760))])}
def mk(p,W,H):
    dcx,dcy=(p[7],p[8]) if len(p)>7 else (0,0)
    p=p[:7]
    ex,ey,ez,yaw,pit,rol,lf=p
    z=np.array([np.sin(yaw)*np.cos(pit),np.sin(pit),np.cos(yaw)*np.cos(pit)]);x=np.cross([0,1,0],z);x/=np.linalg.norm(x);y=np.cross(z,x)
    c,s=np.cos(rol),np.sin(rol);x,y=c*x+s*y,-s*x+c*y
    R=np.stack([x,-y,z]);e=np.array([ex,ey,ez]);return dict(R=R,t=-R@e,f=np.exp(lf),cx=W/2+dcx,cy=H/2+dcy,W=W,H=H,eye=e)
cams={}
for n,d in P.items():
    C,Z=rv[d['view']];A=[];B=[]
    for a,b in d['pts']:
        q=unproj(C,Z,b[0]-d['ox'],b[1])
        if q is None: print('miss',n,b);continue
        A.append(d['ph'](*a));B.append(q)
    A=np.array(A);B=np.array(B);W,H=d['W'],d['H']
    g=d['guess'];dirv=np.array([0,7.5,1])-np.array(g[:3]);dirv/=np.linalg.norm(dirv)
    p0=[*g[:3],np.arctan2(dirv[0],dirv[2]),np.arcsin(dirv[1]),0,np.log(H/2/np.tan(np.radians(g[3])/2)*(1.2 if n=='131' else 1)),0,0]
    def res(p):
        x,y,z=proj(mk(p,W,H),B);return np.r_[(x-A[:,0]),(y-A[:,1]), (p[5])*300,p[7]*.05,p[8]*.03,(p[1]-1.6)*(0 if n=='131' else 60)]
    r=least_squares(res,p0,loss='soft_l1',f_scale=10,max_nfev=4000)
    x,y,z=proj(mk(r.x,W,H),B);print(n,np.round(r.x,3),'f',np.exp(r.x[6]));print(np.c_[np.round(x-A[:,0]),np.round(y-A[:,1])].astype(int).tolist())
    cams[n]=mk(r.x,W,H);cams[n]['p']=r.x
pickle.dump(cams,open('cams.pkl','wb'))

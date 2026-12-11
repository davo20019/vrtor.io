import numpy as np,pickle
from scipy.optimize import least_squares
from rend import *
from solve import unproj,mk
C,Z=pickle.load(open('rv135.pkl','rb'))
pts=[((562,287),(1376,349)),((927,320),(1680,325)),((972,483),(1719,482)),((383,545),(1255,606)),((945,620),(1706,620)),((690,64),(1503,139)),((400,882),(1270,930)),((800,632),(1580,652)),((948,737),(1714,738)),((945,1085),(1718,1125)),((627,148),(1428,196)),((878,1088),(1667,1130)),((560,405),(1373,465)),((735,580),(1570,598))]
W,H=3840,2560;A=[];B=[]
for a,b in pts:
    q=unproj(C,Z,b[0]-1060,b[1])
    if q is None: print('miss',b);continue
    A.append((a[0]*1250/1060,a[1]*1650/1400+650));B.append(q)
A=np.array(A);B=np.array(B)
def res(p):
    x,y,z=proj(mk(p,W,H),B);return np.r_[x-A[:,0],y-A[:,1],p[5]*300,p[7]*.05,p[8]*.03,(p[1]-1.6)*30]
g=np.array([-11,1.6,26.]);d=np.array([-11,8.5,1])-g;d/=np.linalg.norm(d)
r=least_squares(res,[*g,np.arctan2(d[0],d[2]),np.arcsin(d[1])*.5,0,np.log(3600),0,200],loss='soft_l1',f_scale=12,max_nfev=6000)
x,y,z=proj(mk(r.x,W,H),B);print(np.round(r.x,2));print(np.c_[x-A[:,0],y-A[:,1]].round().astype(int).tolist())
cam=mk(r.x,W,H);pickle.dump(cam,open('cam135.pkl','wb'))
p=pickle.load(open('N.pkl','rb'));v=np.load('N_geo.npz')['v'].astype(float);c,s=np.cos(p[3]),np.sin(p[3])
X=np.stack([c*v[:,0]+s*v[:,2]+p[0],v[:,1]+p[1],-s*v[:,0]+c*v[:,2]+p[2]],1)
im=np.array(Image.open('ph2/Colosos_de_Memnon_Luxor_Egipto_2022-04-03_DD_135.jpg'))
for Y,col in ((X,(255,0,0)),(np.load('S_geo.npz')['v'].astype(float),(0,255,0))):
    x,y,z=proj(cam,Y);k=(x>1)&(x<W-2)&(y>1)&(y<H-2)&(z>0);im[y[k].astype(int),x[k].astype(int)]=col;im[y[k].astype(int)+1,x[k].astype(int)]=col
Image.fromarray(im[500:2450]).resize((1920,975)).save('ov135.jpg')

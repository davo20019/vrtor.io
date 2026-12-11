import numpy as np
from wrender import *
d=np.load('woolly.npz'); V=d['P'].astype(float); g=V[:,1].min(); V[:,1]-=g; V[:,0]-=0
if __name__=='__main__':
    print(V.min(0),V.max(0))
    render(V,d['T'],*VIEWS['L'],[0,1.75,0],5.4,size=1600,out='m-L.png',grid=.2)
    render(V,d['T'],*VIEWS['F'],[0,1.75,0],3.6,size=900,out='m-F.png',grid=.2); render(V,d['T'],*VIEWS['K'],[0,1.75,0],3.6,size=900,out='m-K.png',grid=.2)

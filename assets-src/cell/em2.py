import sys; sys.path.insert(0,'tools')
import n5; from n5 import *; from PIL import Image
ds='jrc_macrophage-2'
n5.load.__globals__  # noqa
def em(s,lo,hi): return load(ds,'../em/fibsem-uint16',s,lo,hi)
lo,hi=(250,0,140),(1060,250,1260)
v,_=em(3,lo,hi); print(v.shape,np.percentile(v[v>0],[1,50,99]))
np.save('vol/em_s3.npy',v)
p1,p2=np.percentile(v[v>0],[0.5,99.5])
for y in (70,90):
    im=255-np.clip((v[:,y].astype(float)-p1)/(p2-p1)*255,0,255)
    Image.fromarray(im.astype(np.uint8)).save(f'img/em_y{y}.png')

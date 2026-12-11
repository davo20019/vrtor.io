import sys; sys.path.insert(0,'tools')
from n5 import *; import scipy.ndimage as nd; from PIL import Image
ds='jrc_macrophage-2'; LO=(250,0,140); HI=(1060,250,1260)
g=lambda l: load(ds,l,3,LO,HI)[0]
pm=g('pm_seg')>0; ecs=g('ecs_seg'); print('ecs',np.unique(ecs)[:5],(ecs>0).mean())
nuc=g('nucleus_seg')>0
inn=nuc.copy()
for l in ('er_seg','mito_seg','golgi_seg','lyso_seg','ld_seg'): inn|=g(l)>0
Z,Y,X=pm.shape
# closing by distance, at half res
def closing(m,r):
    d=nd.distance_transform_edt(~m)<=r
    return nd.distance_transform_edt(d)>r
h=inn[::2,::2,::2]|inn[1::2,1::2,1::2]
core=closing(np.pad(h,12),9)[12:-12,12:-12,12:-12]
core=np.repeat(np.repeat(np.repeat(core,2,0),2,1),2,2)[:Z,:Y,:X]
solid=core|pm
solid=closing(np.pad(solid,6),3)[6:-6,6:-6,6:-6]
for y in range(Y): solid[:,y]=nd.binary_fill_holes(solid[:,y])
solid=nd.binary_opening(solid,iterations=2)
lab,n=nd.label(solid); sz=np.bincount(lab.ravel()); sz[0]=0; solid=lab==sz.argmax(); print('comps',n,sz.max())
np.savez_compressed('vol/solid.npz',solid=np.packbits(solid),shape=solid.shape)
for y in range(0,250,15): print(y,int(solid[:,y].sum()*.032*.02688),'um2 nuc',int(nuc[:,y].sum()*.032*.02688))
em=np.load('vol/em_s3.npy'); p1,p2=np.percentile(em[em>0],[.5,99.5])
ims=[]
for y in (50,60,70,90,130,160):
    im=(255-np.clip((em[:,y].astype(float)-p1)/(p2-p1)*255,0,255)).astype(np.uint8)
    rgb=np.stack([im]*3,-1); e=solid[:,y]^nd.binary_erosion(solid[:,y],iterations=2); rgb[e]=(255,60,60); rgb[ecs[:,y]>0]=rgb[ecs[:,y]>0]//2+np.array([0,60,0],np.uint8)
    ims.append(Image.fromarray(rgb).resize((405,560)))
W=Image.new('RGB',(1215,1120))
for i,im in enumerate(ims): W.paste(im,(405*(i%3),560*(i//3)))
W.save('img/solid.png')

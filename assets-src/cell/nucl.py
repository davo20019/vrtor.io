import sys; sys.path.insert(0,'tools')
from n5 import *; import scipy.ndimage as nd; from PIL import Image
em=np.load('vol/em_s3.npy').astype(np.float32); LO=(250,0,140); HI=(1060,250,1260)
nuc=load('jrc_macrophage-2','nucleus_seg',3,LO,HI)[0]>0
lab,n=nd.label(nuc); s=np.bincount(lab.ravel()); s[0]=0; nuc=lab==s.argmax()
ob=nd.find_objects(nuc.astype(np.uint8))[0]; print(ob)
e=em[ob]; m=nuc[ob]; me=nd.binary_erosion(m,iterations=4)
print('pct in nucleus',np.percentile(e[me],[1,5,10,25,50,75,85,90,95,99]))
k=160-80 # y
y=90-ob[1].start
sm=nd.gaussian_filter(e,1.2)
box=(330-ob[0].start,270-ob[2].start)
print('nucleolus sample',np.percentile(sm[box[0]-30:box[0]+30,y,box[1]-30:box[1]+30],[5,25,50,75,95])); 
print('euchr sample',np.percentile(sm[560-ob[0].start-20:560-ob[0].start+20,y,230-ob[2].start:270-ob[2].start],[5,25,50,75,95]))
np.savez_compressed('vol/nucbox.npz',e=e.astype(np.uint16),m=m,o=[ob[0].start,ob[1].start,ob[2].start])

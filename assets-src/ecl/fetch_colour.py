import numpy as np,rasterio
from rasterio.windows import from_bounds
from rasterio.warp import Resampling
from PIL import Image
X,Y=460920.756,2844788.128
B='/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/36/R/VP/2026/8/S2C_36RVP_20260802_0_L2A/'
out={}
for b in ('B04','B03','B02'):
    with rasterio.open(B+b+'.tif') as s:
        for n,half,px in (('near',4096,1024),('far',28672,1434)):
            w=from_bounds(X-half,Y-half,X+half,Y+half,s.transform);out.setdefault(n,[]).append(s.read(1,window=w,out_shape=(px,px),boundless=True,resampling=Resampling.average if n=='far' else Resampling.cubic).astype(np.float32))
for n,a in out.items():
    a=np.stack(a,-1);print(n,a.shape,np.percentile(a,[0,1,10,50,90,99,100],axis=(0,1)).round());np.save(f'refl_{n}.npy',a.astype(np.float32))

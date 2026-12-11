import numpy as np,rasterio,sys
from rasterio.windows import from_bounds
from rasterio.warp import transform, reproject, Resampling
from rasterio.transform import from_origin
from PIL import Image
LAT,LON=25.72049,32.61043
X,Y=transform('EPSG:4326','EPSG:32636',[LON],[LAT]);X=X[0];Y=Y[0];print(X,Y)
U='/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/36/R/VP/2026/8/S2C_36RVP_20260802_0_L2A/TCI.tif'
with rasterio.open(U) as s:
    print(s.bounds,s.overviews(1))
    for n,half,px in (('near',4096,1024),('far',28672,1434)):
        w=from_bounds(X-half,Y-half,X+half,Y+half,s.transform);a=s.read(window=w,out_shape=(3,px,px),boundless=True,resampling=Resampling.average if n=='far' else Resampling.cubic);Image.fromarray(a.transpose(1,2,0)).save(f'sat_{n}.png')
D='/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N25_00_E032_00_DEM/Copernicus_DSM_COG_10_N25_00_E032_00_DEM.tif'
with rasterio.open(D) as s:
    for n,half,step in (('near',4200,30),('far',30000,300)):
        m=int(2*half/step)+1;T=from_origin(X-half-step/2,Y+half+step/2,step,step);o=np.zeros((m,m),np.float32)
        reproject(rasterio.band(s,1),o,dst_transform=T,dst_crs='EPSG:32636',resampling=Resampling.bilinear if n=='near' else Resampling.average,dst_nodata=-999);np.save(f'dem_{n}.npy',o);print(n,o.shape,o.min(),o.max(),o[m//2-2:m//2+3,m//2-2:m//2+3])

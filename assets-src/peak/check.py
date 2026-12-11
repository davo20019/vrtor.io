import numpy as np
from common import *
P=[('Everest',27.98807,86.92502,8848.86),('Lhotse',27.9617,86.9333,8516),('Nuptse',27.9664,86.8900,7861),('Makalu',27.8897,87.0886,8485),('Cho Oyu',28.0942,86.6608,8188),('Shishapangma',28.3528,85.7797,8027),('Kangchenjunga',27.7025,88.1475,8586),('Changtse',28.0250,86.9142,7543),('Pumori',28.0147,86.8281,7161),('Gyachung Kang',28.0978,86.7422,7952),('Chomo Lonzo',27.9306,87.1078,7804),('Ama Dablam',27.8617,86.8612,6812),('Baruntse',27.8719,86.9797,7162),('Gaurishankar',27.955,86.336,7134),('Jannu',27.6819,88.0450,7710),('Kangtega',27.795,86.818,6782),('Cholatse',27.9181,86.7661,6440),('Melungtse',27.975,86.4333,7181),('South Col',27.9733,86.9306,7906),('North Col',28.0278,86.9247,7020),('Kala Patthar',27.9956,86.8285,5644),('Base Camp',28.0043,86.8557,5364),('Rongbuk BC',28.1417,86.8515,5150)]
H={r:np.load(WORK/f'h{r}.npy',mmap_mode='r') for r in (0,1,2)}
for n,la,lo,h in P:
    x,y=project(la,lo); s=f'{n:14s} x{x:9.0f} y{y:9.0f} d{np.hypot(x,y)/1000:6.1f}km survey {h}'
    for r in (0,1,2):
        g=RINGS[r]; x0,y0,_,_=box(r); c=g['cell']; w=int(max(2,700/c)); i,j=round((y-y0)/c),round((x-x0)/c)
        if 0<=i<=g['n'] and 0<=j<=g['n']:
            a0=max(0,i-w);b0=max(0,j-w);a=H[r][a0:i+w+1,b0:j+w+1]; k=np.unravel_index(a.argmax(),a.shape); s+=f' | r{r} at {H[r][i,j]:.0f} max {a.max():.0f} ({x0+(b0+k[1])*c:.0f},{y0+(a0+k[0])*c:.0f})'
    print(s)
a=H[0]; x0,y0,_,_=box(0)
i,j=int(-y0/4),int(-x0/4)
for k in range(i+14,i-36,-2): print(int(y0+k*4), ' '.join(f'{v-8848.86:5.0f}' for v in a[k,j-16:j+17:1]))

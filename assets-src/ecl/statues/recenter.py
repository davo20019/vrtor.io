import numpy as np
for n in ('statue_hi','statue_400k'):
    d=np.load(n+'.npz');v=d['v'].copy();v[:,2]-=14.0;np.savez(n+'.npz',v=v,f=d['f']);print(v.min(0),v.max(0))

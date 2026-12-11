import numpy as np,os
from ao import ao
from pack import pack
O=os.path.expanduser('~/projects/vrtor-seven/apps/ecl/public/models');os.makedirs(O,exist_ok=True)
for n,o in (('S','south'),('N','north')):
    d=np.load(n+'_uv.npz');v=d['v'].astype(float);f=d['f'];vn=np.load(n+'_n.npz')['vn']
    a=ao(v,f,vn);print(n,a.min(),a.mean(),len(v),len(f));pack(f'{O}/{o}.bin',v,vn,d['uv'],a,f)

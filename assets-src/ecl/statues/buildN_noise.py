import numpy as np
def vnoise(p,s,seed):
    # value noise, trilinear
    q=p/s;i=np.floor(q).astype(int);t=q-i;t=t*t*(3-2*t)
    def h(a): 
        n=(a[:,0]*73856093)^(a[:,1]*19349663)^(a[:,2]*83492791)^(seed*2654435)
        n=(n^(n>>13))*1274126177 & 0xffffffff
        return ((n^(n>>16))&0xffff)/32768-1
    o=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1):
                w=(t[:,0] if a else 1-t[:,0])*(t[:,1] if b else 1-t[:,1])*(t[:,2] if c else 1-t[:,2]);o=o+w*h(i+[a,b,c])
    return o
def fbm(p,s,seed): return sum(vnoise(p,s/2**k,seed+k)/2**k for k in range(4))

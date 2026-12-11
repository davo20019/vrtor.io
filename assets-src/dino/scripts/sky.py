# Poly Haven skies (HDR) to pictures: the top half of the sphere, turned so the sun stands at u = 0.5.
import bpy,sys,numpy as np
a=sys.argv[sys.argv.index('--')+1:]; R,O=a[0],a[1]
for spec in a[2:]:
    n,out,ex=spec.split(':'); im=bpy.data.images.load(f'{R}/{n}.hdr'); w,h=im.size; p=np.empty(w*h*4,'f4'); im.pixels.foreach_get(p); p=p.reshape(h,w,4)[::-1,:,:3]
    L=p.sum(2); L2=L[:h//2]; y,x=np.unravel_index(L2.argmax(),L2.shape); print(n,'sun az u',x/w,'elev',90-180*y/h,'max',L.max()); p=np.roll(p,w//2-x,1)
    t=p[:h//2+8]; print('horizon mean',t[h//2-20:h//2-4].mean((0,1)),'zenith',t[:60].mean((0,1)),'near sun horizon',t[h//2-20:h//2-4,w//2-200:w//2+200].mean((0,1)),'anti',t[h//2-20:h//2-4,:200].mean((0,1)))
    c=t*float(ex); c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); c=np.clip(c,0,1); c=np.where(c<.0031308,c*12.92,1.055*c**(1/2.4)-.055)
    i=bpy.data.images.new(out,w,t.shape[0],alpha=False); q=np.ones((t.shape[0],w,4),'f4'); q[:,:,:3]=c[::-1]; i.colorspace_settings.name='Non-Color'; i.pixels.foreach_set(q.ravel()); i.filepath_raw=f'{O}/sky_{out}.png'; i.file_format='PNG'; i.save()

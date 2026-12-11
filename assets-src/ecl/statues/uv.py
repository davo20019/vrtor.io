import numpy as np,xatlas,time,sys
for n in sys.argv[1:]:
    d=np.load(n+'_geo.npz');v,f=d['v'],d['f'].astype(np.uint32)
    t=time.time();a=xatlas.Atlas();a.add_mesh(v,f)
    co=xatlas.ChartOptions();co.max_iterations=1;co.max_cost=6;co.normal_deviation_weight=1.0
    po=xatlas.PackOptions();po.resolution=4096;po.padding=3;po.bilinear=True;po.bruteForce=False
    a.generate(co,po);vm,fi,uv=a[0];print(n,time.time()-t,a.width,a.height,a.chart_count,a.utilization,len(vm))
    np.savez(n+'_uv.npz',v=v[vm],f=fi.astype(np.int32),uv=uv)

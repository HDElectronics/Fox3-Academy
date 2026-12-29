"""Hercules: split flight deck windows, ramp, anti-glare nose and striped blade ends."""
import sys
import numpy as np
from paint import Canvas, hexc, smooth
from finish import panels_and_tracks, glazing, crew, pod_paint, usa, export
from markings import stencil

key,src,out,size = sys.argv[1:5]
c = Canvas(src,int(size))
x,y,z = c.P.T
nx,ny,nz = c.N.T
edges = panels_and_tracks(c,[(1.175,11.52,16.45),(6.59,11.644,16.4),(20.205,12.499,14.53)],
    [(.204,24.546,29.032),(7.58,26.143,28.146),(8.031,26.701,27.803)],
    [(1.849,22.85,29.194),(8.426,25.746,27.986),(9.027,26.55,27.594)],
    [1.61,3.232,4.628,5.968,7.437,8.971,10.68,12.273,13.667,15.527,16.846,18.447,20.235,21.596,22.986,24.457,26.039,27.52],
    [(-1.352,3.42,19.641),(-.722,2.031,20.784),(.085,3.614,22.413),(1.281,3.31,24.74)],'#929caa','#a0a9b1')
body = c.on('Body')
c.col[body & (y<1.697-.227*z)] = hexc('#444a50')
c.col[c.on('Fin main')&(z>8.461)] = hexc('#64717b')
c.col[c.on('Spinner')] = hexc('#444548')
glazing(c,[(1.64,2.287,.716,1.245,.427,.274),(2.346,2.728,.716,1.248,.278,.147),
        (2.801,3.172,.716,1.248,.131,0),(2.462,3.043,1.311,1.527,.279,.047),
        (1.728,1.911,.089,.526,.071,0),(2.04,2.299,-.291,.343,0,0),(2.374,2.648,-.291,.343,0,0)])
crew(c,[(3.853,-1.736,.997,1.889),(16.932,-1.402,1.039,1.993)],
     [(4.351,-.236,.167),(5.361,-.535,.179),(6.478,-.535,.179),(7.564,-.535,.179),
      (17.459,.084,.192),(19.235,.181,.153)])
pod_paint(c,[(12.003,15.1,4.7)])
usa(c,(20.16,.884),(26.215,6.613),(15.645,13.515))
for a in [9.571,10.257,11.091,12.367,13.647]: c.frame(c.on('Cowling'),a,rivets=.066)
for a in [10.529,12.212,14.899,16.344]: c.frame(c.on('Tank'),a,rivets=.051)
for s in [-1,1]:
    side = body & (nx*s>.43)
    stencil(c,side,(1,2),(7.281,.744),'MARINES',.573,hexc('#42494d'),flip=s>0)
    c.seg(side,(1,2),[(18.136,-1.618),(21.74,-.041),(24.33,1.094)],width=.042,depth=1.22)
    c.panel(c.on('Sponson')&(nz<-.43),(1,0),10.89,s*2.084-.33,14.66,s*2.084+.33,r=.244,depth=1.31)
    for a in [11.554,13.821]:
        c.panel(c.on('Sponson')&(s*nx>.5),(1,2),a,-1.447,a+.96,-.896,r=.111,tone=-.046)
c.seg(body & (nz<-.47),(1,0),[(18.518,-1.326),(18.518,1.326),(23.94,1.326),
      (23.94,-1.326)],closed=True,width=.039,rivets=.071,depth=1.38)
under = c.on('Wing') & (nz<-.38)
for t in [10.162515,4.951225]:
    b = c.on('Blade') & (abs(abs(x)-t)<2.11)
    r = np.hypot(abs(x)-t,z-1.42)
    c.col[b] = hexc('#343639')
    c.col[b & (r>1.832)] = hexc('#d1d0c7')
    c.col[b & (r>1.956)] = hexc('#d6a74b')
    c.col[b & (r<.447)] = hexc('#68696b')
    c.col[under] *= (1-.135*smooth(.881,.217,abs(abs(x[under])-t)))[:,None]
export(c,f'{out}/{key}',29.79,40.41,edges)

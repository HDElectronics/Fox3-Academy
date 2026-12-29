"""Ivory nose, light grey lacquer, rolled stencils and worn dark fins."""
import sys
import numpy as np
from paint import Canvas, hexc, save_model, smooth
from markings import stencil
from stains import materials, weather

key, work, out, size = sys.argv[1:]
c = Canvas(work, int(size))
x,y,z = c.P.T
body = c.on('Body')
c.col[:] = hexc('#b8bec2')
c.rough[:] = .48
materials(c)
c.col[c.on('Body nose')] = hexc('#e4dfd4')
for k, (a,b) in enumerate([(.61,.642), (1.616,1.66), (2.18,2.22), (3.06,3.10)]):
    c.col[body & (y>a) & (y<b)] = hexc('#d1a537' if k<2 else '#89462c')
for v in (.47,.49,.89,1.37,1.75,2.235,2.88,3.31,3.586):
    c.frame(body,v,rivets=.026,offset=.009,tint=.54,depth=.69)
# Unroll around each broadside with the same lettering direction as the observer.
original = c.P
ink = hexc('#232527')
for side in (-1,1):
    c.P = np.stack([-side*y,.089*np.arctan2(z,side*x),x],1)
    region = body & (x*side>0)
    for v, title, subtitle in [(.778,'NO LIFT','CAUTION'), (1.105,'AIM-120C','TRAINING'),
                               (1.498,'NO STEP',''),(2.557,'AIM-120C','HANDLE WITH CARE'),(2.969,'NO LIFT','')]:
        stencil(c, region, (0,1), (-side*v,.012), title, .026, ink, alpha=.92)
        if subtitle:
            stencil(c, region, (0,1), (-side*v,-.022), subtitle, .014, ink, alpha=.88)
    for v in (1.306, 2.785, 3.197):
        c.panel(region,(0,1),-side*v-.046,-.037,-side*v+.046,.037,r=.009,screws=.028,tone=-.08)
        for i in range(4):
            c.seg(region,(0,1),[(-side*v-.024,.012-.008*i),(-side*v+.021,.012-.008*i)],depth=.55,width=.002)
c.P = original
r = np.hypot(x,z)
fin = c.on(mat='fin')
c.metal[fin] = .46
c.col[fin] = hexc('#55575b')
c.col[fin & (r<.107)] = hexc('#7d7d7b')
c.col[c.on('Rim')] = hexc('#635e57')
weather(c, .32, .67, edges=fin*smooth(.216,.223,r))
save_model(f'{out}/{key}.glb', c.d, c.save(f'{out}/{key}', q=92), length=3.66)

"""Two greys, charcoal nose and low-contrast Pakistani roundels."""
import sys
import numpy as np
from PIL import Image, ImageDraw
from paint import Canvas, save_model, hexc, smooth
from sprays import spray, seams, foils, finish, service
from markings import stencil

key,src,out,size = sys.argv[1:5]
c = Canvas(src,int(size))
x,y,z = c.P.T
nx,ny,nz = c.N.T
ax = abs(x)
body = c.on('Body')
spray(c,['#b3b9bd','#909ba4','#6a7683'],[[(-.49,4.47,.63,1.34,-.35),
      (.191,7.144,.861,1.41,.285),(-1.429,9.131,1.03,1.77,.53),(-3.63,10.67,1.224,.631,.186),
      (.133,11.19,1.02,1.286,-.34),(2.3,10.17,.639,1.42,-.831),(.411,13.874,1.47,.717,.4)]],
      level=.127,softness=.122,seed=49)
c.col[body & (y<3.007-.21*z)] = hexc('#424951')
c.col[body & (y>3.007-.21*z) & (y<4) & (ax<.252)&(nz>.4)] = hexc('#495461')
c.col[c.on('Fin cap','Vent','Probe')] = hexc('#575c5e')
c.col[c.on('Pylon','Launcher','Rail')] = hexc('#a9afb4')
c.col[c.on('Intake bump')] = hexc('#919ba2')
seams(c,'Body',[3,3.547,4.19,4.986,5.662,6.452,7.314,8.341,9.515,10.564,11.511,12.136,12.942,13.29],
      [(-.195,3.08,6.6),(.072,3,5.767),(.36,3.67,7.18),(.714,6.39,12.5)],
      doors=[(3.118,-.144,.306,.167),(3.601,.126,.351,.162),(4.334,-.126,.416,.129),
             (4.556,.118,.315,.181),(5.149,.177,.391,.124),(6.73,.594,.51,.201),
             (7.646,.722,.53,.143),(11.673,.418,.293,.18),(12.43,.313,.31,.192)])
seams(c,'Intake',[5.961,6.731,7.21,8.011,9.311,10.574,11.048,12.121],
      [(-.236,5.774,11.438),(.082,5.697,12.03)],doors=[(6.202,-.147,.379,.112),
      (7.424,-.16,.344,.181),(8.292,-.169,.425,.184),(9.688,-.13,.531,.18)])
edges = foils(c,'Wing',[(.772,7.464,11.656),(1.37,8.014,11.53),(4.554,10.955,11.36)],
              [1.37,1.93,2.503,3.204,3.83,4.273],flap=.74)
foils(c,'Tailplane',[(.556,11.748,14.063),(.821,12.105,14.131),(2.726,14.087,14.461)],
      [.921,1.268,1.92,2.23])
foils(c,'Fin main',[(.718,10.741,14.247),(1.266,11.711,14.218),(3.226,13.579,14.111)],
      [1.33,1.872,2.46,2.832],vertical=True,flap=.768)
roundel = Image.new('RGBA',(300,300))
d = ImageDraw.Draw(roundel)
for a,color in [(3,'#576568'),(11,'#c1c8c5'),(47,'#425552')]: d.ellipse((a,a,300-a,300-a),fill=color)
flag = Image.new('RGBA',(420,270),'#344f4a')
d = ImageDraw.Draw(flag)
d.rectangle((0,0,97,270),fill='#d8d8c9')
d.ellipse((162,41,344,223),fill='#d8d8c9')
d.ellipse((194,31,349,186),fill='#344f4a')
d.polygon([(288+(27 if i%2==0 else 11)*np.sin(i*np.pi/5),88-(27 if i%2==0 else 11)*np.cos(i*np.pi/5))
           for i in range(10)],fill='#d8d8c9')
for s in [-1,1]:
    c.stamp(c.on('Fin main')&(s*nx>.7),(1,2),(13.556,2.535),(.592,.383),flag,flip=s>0)
    c.stamp(c.on('Wing'),(0,1),(s*2.956,10.631),(.729,.729),roundel,alpha=.871)
    c.stamp(c.on('Intake')&(s*nx>.71)&(s*x>.89),(1,2),(6.442,-.068),(.428,.428),roundel,alpha=.88)
    c.seg(body & (nz>.32),(1,0),[(6.26,s*.283),(8.4,s*.406),(11.77,s*.36)],rivets=.035)
    for j in range(8):
        a = 7.46+j*.06
        c.seg(body & (nx*s>.3),(1,2),[(a,.491),(a-.039,.67)],width=.02,depth=1.15)
    for a in [6.5,8.575,9.854]:
        c.panel(body & (nz>.67),(1,0),a,s*.131-.072,a+.319,s*.131+.072,r=.045,tone=-.08)
    stencil(c,c.on('Fin main')&(s*nx>.7),(1,2),(13.293,1.772),'JF-17',.191,hexc('#374247'),flip=s>0)
service(c,4.691,.438,.14)
finish(c,edges,.96,.925)
stem = f'{out}/{key}'
save_model(stem+'.glb',c.d,c.save(stem,q=90,qh=85,qo=81),14.9,9.45,lift=.05,
           nozzles=[(0,14.9,.161,.436)])

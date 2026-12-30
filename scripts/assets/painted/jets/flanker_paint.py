"""Soft blue fields, naval blues and J-11A greys on the Flanker family."""
import sys
import numpy as np
from paint import Canvas, save_model, hexc, smooth
from sprays import spray, seams, foils, finish, service, insignia
from markings import stencil

key,src,out,size = sys.argv[1:5]
c = Canvas(src,int(size))
x,y,z = c.P.T
nx,ny,nz = c.N.T
ax = abs(x)
naval, china = key=='su33', key=='j11a'
length = 21.2 if naval else 21.9
palette = {'su27':['#b5c9ce','#9bb9cc','#688fae','#c4ced0'],
           'su33':['#a9c3ce','#7daac7','#486b8c','#b4cacf'],
           'j11a':['#b2babe','#999fa4','#848d95','#acb4b8']}[key]
# Sweeping fields across the shoulders break up into smaller islands at tips and fins.
spray(c,palette,[[(-.41,4.52,1.27,1.55,.33),(1.32,8.75,1.21,2.1,-.4),
    (-1.53,11.57,1.81,1.25,-.38),(-3.42,13.12,1.33,1.51,.11),(-5.21,15.42,1.18,1.81,-.81),
    (3.13,14.22,1.34,2.08,.77),(4.98,15.85,1.52,.77,.38),(6.8,14.63,1.34,1.33,0),
    (-.11,15.67,1.84,1.65,-.59),(-3.46,19.56,1.2,.9,.1),(2.48,18.58,1.61,1.32,.1)],
    [(.04,6.73,.74,.88,.32),(-1.5,8.43,.85,1.58,-.6),(.21,12.17,1.35,2,.3),
     (3.36,11.8,1.11,1.37,-.21),(5.33,14.48,.91,1.38,-.4),(6.36,17.22,1.23,1.03,.46),
     (-2.96,15.23,1.44,.81,.11),(-5.61,13.67,.92,.63,.12),(-1.94,17.93,1.11,1.55,.59),
     (3.13,20.45,1.02,1.83,1.34)]],softness=.12 if naval else .19)
body = c.on('Body')
fin = c.on('Fin ')
rad = '#545b61' if china else '#e3dfd2'
c.col[body & (y<3.03-.125*z)] = hexc(rad)
c.col[body & (y>3.03-.125*z) & (y<4.4) & (ax<.29) & (nz>.58)] = hexc('#505d62')
c.col[fin & (z>3.26)] = hexc(rad)
c.col[fin & (abs(z-3.25)<.026)] = hexc('#434e53')
c.col[c.on('Sting') & (y>length-.73)] = hexc(rad)
c.col[c.on('Rail','Pylon','Launcher')] = hexc(palette[0])
# A band of overlapping sheets, changing hue at the aft hoops.
metal = (c.on('Nacelle',mat='skin') & (y>14.62+.32*nz)) | (body & (ax>.62)&(ax<1.72)&(y>15.78))
idx = np.nonzero(metal)[0]
phase = np.arctan2(z[idx]+.2,ax[idx]-1.13)
heat = smooth(15,19,y[idx])
c.col[idx] = hexc('#a69b8f') + (hexc('#5e606b')-hexc('#a69b8f'))*heat[:,None]
c.col[idx] *= (1+.104*np.cos(phase*10)+.097*np.sin(y[idx]*10)+.03*np.cos(phase*32))[:,None]
c.metal[idx], c.rough[idx] = .72,.31+.11*np.cos(phase*4)**2
seams(c,'Body',[3,3.63,4.49,5.27,6.4,7.65,8.29,9.4,10.32,11.5,12.8,13.97,15.18,16.6,17.52,18.26],
      [(-.07,3,6.4),(.22,3,5.27),(.67,3,7.65),(.98,4.5,6.4)],doors=[
      (3.18,.31,.36,.27),(3.13,.01,.31,.17),(3.75,.07,.49,.19),(4.61,.39,.46,.19),
      (5.64,.43,.66,.15),(6.58,.65,.57,.21),(7.14,.48,.33,.29)])
seams(c,'Nacelle',[10.23,10.6,11.8,12.53,13.52,14.59,15.57,16.91,17.17,18.07,18.72],
      [(-.65,10.17,18.51),(-.25,9.3,18.87)],doors=[(10.91,-.56,.65,.21),(12.84,-.53,.42,.23),
      (13.72,-.62,.66,.27),(15.86,-.54,.46,.25),(17.21,-.52,.32,.19)])
for a in [17.88,18.86,19.3,length-.79,length-.46]: c.frame(c.on('Sting'),a,rivets=.04)
for a in [14.34,15.64,16.49,17.75,18.85,19.56]: c.frame(c.on('Boom'),a)
wing = [(1.82,9.8,15.49),(2.35,10.34,15.62),(4.24,12.17,16.28),(5.35,13.23,16.64),(7.21,15.03,17.21)]
if naval:
    wing = [(1.82,9.68,15.73),(2.35,10.22,15.86),(3.53,11.44,16.25),(5.35,13.15,16.65),(7.21,14.91,16.94)]
    edges = foils(c,'Wing',wing,[2.35,2.94,3.53,4.24,4.85,5.35,5.96,6.54,7.03],fold=3.53)
    edges += foils(c,'Tailplane',[(1.89,16.78,19.97),(2.18,16.93,20.07),(3.34,18.20,20.27),
                   (4.27,19.14,20.4),(4.79,19.68,19.83)],[2.26,2.92,3.34,3.91,4.23],fold=3.34)
else:
    edges = foils(c,'Wing',wing,[2.35,2.94,3.66,4.24,4.85,5.35,5.96,6.54,7.03])
    edges += foils(c,'Tailplane',[(1.95,16.79,19.99),(4.16,19.09,20.4),(4.66,19.64,19.73)],
                   [2.26,2.92,3.48,3.91,4.23])
foils(c,'Fin ',[(.39,15.08,18.52),(2.93,17.06,18.66),(3.51,17.5,18.7),(3.92,17.84,17.99)],
      [.79,1.13,1.68,2.45,2.93,3.25],vertical=True,flap=.73)
if naval: foils(c,'Canard',[(1.12,6.88,8.93),(3.23,8.21,8.94)],[1.54,2.16,2.74])
for s in [-1,1]:
    top = body & (nz>.34) & (s*x>0)
    for t in [.28,.66,1.24,1.81]:
        c.seg(top,(1,0),[(7.12,s*t*.67),(11,s*t),(16.45,s*t)],rivets=.036,depth=.68)
    for j in range(7):
        a = 8.59+j*.089
        c.seg(c.on('Nacelle') & (nx*s>.62),(1,2),[(a,-.006),(a+.046,-.233)],width=.044,depth=1.4)
    for a,b,w,h in [(7.94,.47,.58,.226),(10.51,.12,.46,.132),(11.83,.79,.81,.26),
                    (13.12,.81,.69,.37),(14.75,.19,.31,.18),(15.36,1.21,.44,.26)]:
        c.panel(top,(1,0),a,min(s*b,s*(b+h)),a+w,max(s*b,s*(b+h)),r=.067,tone=-.064)
    for a in [9.74,11.52,13.29]:
        c.panel(c.on('Nacelle') & (nz<-.5),(1,0),a,s*1.12-.22,a+1.16,s*1.12+.22,r=.08)
    stencil(c,body & (s*nx>.5),(1,2),(4.01,.536),'NO PUSH',.053,hexc('#41484a'),flip=s>0)
    c.seg(fin & (s*x>0),(1,2),[(15.69,.77),(17.65,.77),(18.1,2.92),(18.6,2.92)],width=.011,depth=1.12)
    # Edge of the non-slip shoulder and the row of small vents behind the brake.
    c.seg(top,(1,0),[(7.73,s*.59),(9.5,s*.81),(12.87,s*.99),(14.76,s*.79)],depth=.74,width=.014)
    for j in range(9):
        a = 10.56+j*.049
        c.seg(top,(1,0),[(a,s*.39),(a+.03,s*.58)],width=.022,depth=.87)
    for a,b in [(3.74,.441),(6.85,.767),(7.5,.604)]:
        stencil(c,body & (nx*s>.34),(1,2),(a,b),'ДОСТУП',.049,hexc('#484b46'),flip=s>0)
    for a in (16.28,17.01,17.59,18.05):
        c.frame(c.on('Boom') & (x*s>0),a,depth=.57)
c.panel(body & (nz<-.5),(1,0),6.06,-.26,7.87,.26,r=.054,depth=1.25)
service(c,5.16,.909)
insignia(c,(17.54,2.07,.89 if not china else .69),(5.59,15.32,1.16 if not china else .88),china)
finish(c,edges,1.17,.97)
if naval:
    # The spread AO bake sees the two mating faces in contact. Paint the exposed ends
    # separately: a dark recessed band, a pale lip and a row of fasteners.
    ends = (abs(nx)>.99) & ((c.on('Wing') & (abs(ax-3.53)<.003)) |
                            (c.on('Tailplane') & (abs(ax-3.34)<.003)))
    c.ao[ends], c.h[ends] = .84, 0
    c.col[ends] = hexc('#bbc7c7')
    for a,b,z0,w in [(11.58,16.14,.154,.05),(18.32,20.15,.001,.027)]:
        c.seg(ends,(1,2),[(a,z0),(b,z0)],width=w,depth=1.1,rivets=.12,size=.014,offset=w)
        for y0 in np.arange(a+.38,b-.18,.46):
            strip = ends & (abs(y-y0)<.036) & (abs(z-z0)<w*1.6)
            c.col[strip] = hexc('#68747e')
            c.col[strip & (abs(z-z0)<.017)] = hexc('#dae2df')
    c.col[c.on('Fold pad')] = hexc('#7992a0')
    hinges = c.on('Fold hinge')
    c.col[hinges], c.ao[hinges] = hexc('#9daab1'), .91
    for y0 in (12.18,12.77,13.65,14.63,15.02,18.79,19.58):
        c.col[hinges & (abs(y-y0)<(.062 if y0<16 else .039))] = hexc('#576368')
stem = f'{out}/{key}'
save_model(stem+'.glb',c.d,c.save(stem,q=90,qh=85,qo=81),length,14.7,lift=-.2,
           nozzles=[(s*1.13,20.16,-.12,.471) for s in (-1,1)])

"""French two-tone blue-grey, plain tricolour roundels, no squadron markings."""
import sys
import numpy as np
from m2000c import WING, FIN, EXITS
from livery import Livery, PLAN, SIDE, smooth, hexc

key,src,out,size = sys.argv[1:]
c = Livery(src,size,'#a5b5bc','#a6b4bc','#bdc3c7')
x,y,z,nx,nz = c.x,c.y,c.z,c.nx,c.nz
# Broad connected patches run across the fuselage and onto the delta.
pattern = np.full_like(x,-2)
for a,b,w,h,slope in [(-.426,3.458,.692,1.359,.285),(.308,4.949,.86,1.122,-.523),
                      (-.617,6.721,.832,1.045,.15),(-1.268,7.744,.974,1.045,-.431),
                      (-1.726,9.059,.886,1.164,.352),(-2.973,10.552,1.357,.902,-.416),
                      (-4.221,11.684,.882,.627,.076),(-.191,10.27,1.363,1.349,-.396),
                      (.342,11.913,.682,1.494,.339),(1.016,7.676,1.245,1.053,.293),
                      (1.609,9.44,.738,1.953,.489),(2.803,11.582,1.074,.85,-.24)]:
    pattern = np.maximum(pattern,1-((x-a-slope*(y-b))/w)**2-((y-b)/h)**2)
fin = c.on('Fin ')
pattern[fin] = (.21 + .72*np.sin(1.8*y[fin]+2.1*z[fin]) + .26*np.sin(z[fin]*6))
c.mix('#627f9b',smooth(.012,.18,pattern+.379*c.fade)*smooth(-.44,.02,nz+.24*c.fade))
c.hull([1.97,2.627,3.336,4.296,4.994,5.881,6.681,7.554,8.489,9.67,10.611,11.453,12.386,13.312],
       [-.102,.077,.316,.576],[(.194,5.21,13.479),(.452,6.2,12.659),(.703,6.69,10.76)],
       [(2.303,.188,.437,.152),(2.963,.204,.487,.146),(3.832,.199,.635,.166),
        (4.634,.201,.451,.156),(5.356,.442,.539,.187),(6.256,.437,.461,.168),
        (7.163,.208,.54,.168),(9.043,.437,.534,.157),(10.114,.197,.638,.133),
        (11.086,.437,.419,.175),(11.879,.433,.553,.168),(12.786,.443,.351,.176)],
       [(.317,5.641,.18,.269),(.346,7.053,.177,.53),(.572,7.973,.172,.499),
        (.319,9.228,.159,.353),(.343,11.105,.141,.377)],1.97,'#606976')
chord = c.foil('Wing',WING,[1.156,1.719,2.22,2.788,3.38,3.914],.85,step_label='NE PAS MARCHER',
               hatches=[(1.46,.618,.194,.29),(2.012,.469,.248,.18),(2.529,.617,.247,.153)])
c.foil('Fin ',FIN,[1.492,1.935,2.433,2.925,3.32],.751,True,cut=[1.443,2.871])
c.panel(c.body & (nz<-.42),PLAN,-.213,3.509,.21,4.892,r=.048,depth=1.4)
for s in (-1,1):
    wing = c.on('Wing') & (x*s>0)
    c.seg(wing,PLAN,[(s*.854,11.316),(s*2.787,11.389),(s*4.4,11.447)],width=.015,depth=1.5,rivets=.028)
    for q in (1.241,2.787,4.093): c.seg(wing,PLAN,[(s*q,11.336),(s*q,12.177)],width=.012,depth=1.34)
    c.seg(wing,PLAN,[(s*1.31,6.598),(s*3.58,10.253),(s*4.141,11.139)],width=.013,depth=1.15)
    c.panel(wing & (nz<-.45),PLAN,s*1.499-.341,8.424,s*1.499+.341,9.611,r=.13,depth=1.32)
    c.vent(c.body & (nx*s>.469),(2,1),.422,7.88,8,.185,.037,.008)
    c.vent(c.body & (nz<-.44),PLAN,s*.296,9.949,7,.22,.044)
    c.vent(c.on('Brake') & (x*s>0),PLAN,s*1.522,8.053,5,.347,.056,0)
c.finish_skin(chord,EXITS,4.821)
c.rescue(3.628,.511,french=True)
c.col[c.on('Cone')] = hexc('#4d5862')
c.col[c.on('Fin bump')] = hexc('#657582')
c.col[c.on('Lamp') & (x<0)] = hexc('#b03528')
c.col[c.on('Lamp') & (x>0)] = hexc('#207658')
c.col[c.on('Fin ') & (z>3.43)] = hexc('#445365')
for mask,distance in [(c.on('Wing'),np.hypot(c.ax-3.212,y-10.659)/.298),
                      (c.on('Intake') & (x*nx>0),np.hypot(y-6.135,z-.272)/.176)]:
    for r,ink in [(1,'#aa3e37'),(.674,'#e2dfce'),(.35,'#334d7a')]:
        c.mix(ink,mask*smooth(r+.019,r-.019,distance)*.947)
c.export(out+'/'+key,14.4,9.13,EXITS)

"""Two soft greys with scalloped edges and a heat-stained metal afterbody."""
import sys
import numpy as np
from f15c import WING, FIN, TAIL, EXITS
from livery import Livery, SIDE, PLAN, INK, smooth, hexc, fbm

key,src,out,size = sys.argv[1:]
c = Livery(src,size,'#8d9bac','#929eaf','#a8b1bd')
x,y,z,nx,nz = c.x,c.y,c.z,c.nx,c.nz
patch = np.zeros_like(y)
for a,b,w,h in [(0,4.8,.76,2.17),(-.65,7.6,.81,1.96),(.1,9.7,1.47,1.33),
                (-2.45,10.58,1.48,1.66),(-4.49,12.19,1.61,.896),(-2.93,13.28,1.21,1.23),
                (.36,12.91,1.674,2.24),(2.41,12.52,1.82,1.51),(4.47,13.71,1.36,1.01),
                (3.61,14.57,.65,.89),(2.53,17.36,.95,.92),(-2.84,17.84,1.119,.782)]:
    patch = np.maximum(patch,1-((x-a)/w)**2-((y-b)/h)**2)
c.mix('#566982',smooth(.018,.56,patch+.83*c.fade)*smooth(-.18,.64,nz))
c.mix('#526076',c.on('Fin ')*smooth(-.23,.12,1.48-z+.27*np.cos(4*y)+.76*c.fade))
c.hull([2.51,3.26,4.14,5.13,6.38,7.39,8.22,9.14,10.25,11.27,12.28,13.18,14.13,15.13,16.05,16.83],
       [-.289,.063,.41,.637],[(.22,6.82,16.97),(.69,7.62,17.32),(1.26,8.22,16.16),(1.64,9.22,15.74)],
       [(2.93,.234,.59,.218),(3.53,-.119,.364,.193),(4.63,-.111,.754,.204),
        (5.73,.254,.96,.251),(8.67,.221,.58,.245),(9.63,-.119,.647,.221),
        (10.68,.228,.522,.202),(11.88,.223,.522,.19),(13.66,-.102,.52,.231)],
       [(.15,10.74,.17,.56),(.446,11.71,.26,.635),(.849,8.67,.24,.56),(1.57,12.63,.357,.485),
        (1.02,13.72,.22,.36),(.424,14.54,.241,.588)],2.51,'#777e87')
chord = c.foil('Wing',WING,[2.143,2.72,3.34,4.03,4.62,5.23,5.89],.811,
               hatches=[(2.42,.38,.392,.275),(3.69,.555,.291,.24),(4.96,.374,.252,.161)],cut=[2.06,4.03,5.89])
c.foil('Tailplane',TAIL,[2.21,2.91,3.64,4.02],.854)
c.foil('Fin ',FIN,[.92,1.55,2.23,2.86,3.37],.774,True,cut=[.93,3.37])
c.panel(c.on('Brake'),PLAN,-.329,7.62,.329,9.53,r=.092,depth=.81,tone=-.044)
c.panel(c.body & (nz<-.52),PLAN,-.259,5.42,.28,7.23,r=.05,depth=1.21)
for s in (-1,1):
    shoulder = c.on('Ramp shoulder') & (nz>0) & (s*x>0)
    c.panel(shoulder,PLAN,s*1.137-.323,6.01,s*1.137+.323,7.47,r=.034,depth=1.26)
    c.vent(shoulder,PLAN,s*1.137,6.966,8,.537,.046,0)
    c.vent(c.body & (nz>.36),PLAN,s*.998,11.315,8,.4,.061)
    c.vent(c.body & (nz<-.6),PLAN,s*.965,12.41)
    c.seg(c.on('Deck') & (nz>.4),PLAN,[(s*.75,8.36),(s*.812,10.77),(s*1.68,11.74),
                                       (s*1.68,14.75)],width=.024,depth=.873)
    c.panel(c.body & (nz<-.373),PLAN,s*1.04-.34,9.93,s*1.04+.34,11.929,r=.122,depth=1.38)
    c.strip_light(c.body & (s*nx>.48),3.651,.589,.634)
    c.strip_light(c.on('Fin ') & (nx*s>.55) & (x*s>0),17.15,1.117,.756)
    c.strip_light(c.on('Intake') & (s*nx>.44),12.766,.369,.819)
    c.col[c.on('Navigation lamp') & (s*x>0)] = hexc('#a22a26' if s<0 else '#237c63')
# Satin metal panels with a broken paint boundary and lengthwise brush marks.
bare = c.on('Deck','Intake','Fuselage') & (c.ax<1.445) & (y>14.72+.32*(c.ax>1.21)+.34*(c.ax<.336))
c.col[bare] = hexc('#aba6a1')
c.sheets(bare,(y,[15.13,16.05,16.83]),(c.ax,[.184,.529,.816,1.13]),(x,[0]),variation=.13)
c.col[bare] *= (1+.41*(fbm(c.P[bare],(69,2,69),3,16)-.5))[:,None]
c.metal[bare] = .755
c.rough[bare] = .326
for a in (14.72,15.13,16.05,16.83,17.14): c.frame(bare,a,rivets=.039)
c.finish_skin(chord,EXITS,5.78)
c.american('047',(17.76,2.396,.945,.579),('Fuselage',4.14,.248,.921),(4.732,13.769,1.04))
c.rescue(4.463,.72)
c.col[c.on('Crown') | (c.on('Fin ') & (z>3.438))] = hexc('#2b3747')
c.col[c.on('Fin ') & (abs(z-3.427)<.032)] = hexc('#caaa66')
c.export(out+'/'+key,19.4,13.1,EXITS)

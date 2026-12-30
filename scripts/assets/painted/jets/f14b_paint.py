"""Tomcat in worn fleet greys with sweeping abrasion marks at the wing roots."""
import sys
import numpy as np
from f14b import WING, FIN, TAIL, GLOVE, EXITS
from livery import Livery, PLAN, SIDE, INK, smooth, hexc, stencil

key,src,out,size = sys.argv[1:]
c = Livery(src,size,'#788795','#97a4b1','#b7bfc6')
x,y,z,nx,nz = c.x,c.y,c.z,c.nx,c.nz
c.hull([2.225,2.982,3.61,4.21,5.27,6.29,7.18,8.27,9.16,10.12,11.63,12.52,13.57,14.36,15.45,16.72,17.32],
       [-.148,.133,.416,.696,.871],[(.227,7.79,18.55),(.611,9.08,17.71),(.957,9.81,16.81),
       (1.35,9.431,17.29),(1.834,10.31,16.96)],
       [(2.62,.287,.523,.182),(3.27,.296,.454,.173),(3.907,.563,.395,.179),
        (4.704,.564,.72,.179),(5.781,.574,.665,.164),(6.779,.521,.504,.115),
        (9.666,.271,.616,.159),(11.079,-.017,.491,.138),(12.071,-.038,.529,.177),
        (14.876,.229,.689,.172),(16.104,.238,.728,.121)],
       [(.125,8.72,.17,.41),(.419,10.74,.34,.502),(.733,12.394,.18,.191),
        (.451,13.922,.293,.535),(.361,17.779,.182,.226)],2.225,'#939494')
c.mix('#363e43',c.on('Fuselage')*(nz>.37)*smooth(.446,.419,c.ax)*(y>2.226)*(y<4.052))
chord = c.foil('Wing',WING,[3.61,4.32,5.109,5.923,6.726,7.542,8.34,9.181],.756,
               cut=[3.52,8.34],hatches=[(4.58,.39,.326,.178),(5.53,.395,.251,.125),(7.474,.424,.194,.113)])
c.foil('Glove',GLOVE,[1.732,2.381,2.947,3.267],.859)
c.foil('Fin ',FIN,[.86,1.46,2.04,2.63,3.139],.733,True,cut=[.89,3.12])
c.foil('Tailplane',TAIL,[2.59,3.32,4.016,4.711],.828)
r = np.hypot(c.ax-2.75,y-11.5)
scuff = (1+np.sin(61*r)*.23+np.sin(117*r)*.127)*smooth(3.64,1.084,r)*c.on('Wing')
c.mix('#464d54',.676*scuff)
c.rough -= .166*scuff
c.col[c.on('Seal')] = hexc('#4b515a')
for a in [12.12,12.268,12.411,12.569,12.724,12.906,13.095,13.33,13.55,13.807]:
    c.frame(c.on('Seal'),a,depth=1.243,rivets=0)
for s in (-1,1):
    deck = c.body & (nz>.4)
    c.vent(deck,PLAN,s*.891,10.413,7,.264,.046)
    c.vent(c.on('Glove') & (nz>.4),PLAN,s*1.411,9.335,8,.54,.052,0)
    c.vent(c.body & (nz<-.43),PLAN,s*1.31,10.449,9,.397,.062)
    c.seg(deck,PLAN,[(s*.278,8.441),(s*.453,10.02),(s*.53,11.97),(s*.271,14.943)],width=.024,depth=.94)
    c.panel(c.on('Glove') & (nz<-.38),PLAN,s*2.344-.371,11.698,s*2.344+.371,13.203,r=.114,depth=1.211)
    c.seg(c.on('Wing'),PLAN,[(s*3.52,12.887),(s*8.34,13.668)],width=.014,depth=1.43,rivets=.03)
    c.strip_light(c.on('Fuselage') & (s*nx>.4),3.223,.714,.58)
    c.strip_light(c.on('Intake') & (s*nx>.42),14.94,.361,.892)
    c.strip_light(c.on('Fin ') & (s*nx>.43) & (x*s>0),18.327,2.946,.655)
c.panel(c.body & (nz<-.45),PLAN,-.25,4.731,.25,6.524,r=.064,depth=1.33)
c.vent(c.on('Fuselage') & (nx<-.43),(2,1),.047,3.771,7,.198,.069,.05)
c.finish_skin(chord,EXITS,6.455)
c.american('014',(17.604,2.066,.823,.522),('Fuselage',5.859,.212,.97),(7.023,12.987,.881),'NAVY')
for a in [4.494,6.023]: c.rescue(a,.867)
for s in (-1,1):
    stencil(c,c.on('Intake') & (nx*s>.47),SIDE,(15.188,.058),'NAVY',.289,INK,width=1.147,flip=s>0)
    stencil(c,c.on('Fuselage') & (nx*s>.43),SIDE,(3.31,.26),'014',.212,INK,width=.549,flip=s>0)
c.col[c.on('Fin ') & (z>3.102)] = hexc('#2d3843')
c.col[c.on('Fin ') & (abs(z-3.102)<.029)] = hexc('#d3ad61')
c.export(out+'/'+key,19.1,19.55,EXITS,lift=.05)

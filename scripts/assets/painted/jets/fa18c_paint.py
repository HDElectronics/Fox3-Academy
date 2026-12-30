"""Weathered gull greys, darker non-slip strips and subdued fleet lettering."""
import sys
from fa18c import WING, FIN, TAIL, EXITS, FOLD
from livery import Livery, PLAN, SIDE, INK, hexc, smooth, stencil

key,src,out,size = sys.argv[1:]
c = Livery(src,size,'#818e9b','#9ea9b3','#b6bfc6')
x,y,z,nx,nz = c.x,c.y,c.z,c.nx,c.nz
c.hull([1.76,2.47,3.36,4.41,5.58,6.53,7.18,8.26,9.57,10.39,11.31,12.42,13.35,14.55,15.57],
       [-.36,.024,.284],[(.234,6.79,15.55),(.51,9.8,15.7),(.81,9.61,14.57)],
       [(2.09,-.149,.48,.285),(2.87,.14,.54,.17),(3.86,-.18,.79,.245),(4.96,-.18,.94,.24),
        (6.04,-.18,.66,.252),(9.96,-.17,.54,.25),(11.81,-.23,.66,.22),(14.0,-.12,.84,.28)],
       [(.12,7.71,.18,.6),(.35,9.05,.15,.48),(.67,10.88,.21,.48),(.39,12.98,.18,.34)],1.76,'#90908d')
c.mix('#494e54',c.on('Fuselage')*(nz>.38)*(y<3.89)*smooth(2.35,2.62,y)*smooth(.37,.33,c.ax))
x0,front,back,height,half = FOLD
chord = c.foil('Wing',WING,[1.63,2.16,2.77,3.32,3.79,x0,4.82,5.38],
               cut=[1.58,3.79],hatches=[(2.43,.387,.31,.19),(3.57,.526,.244,.153),(4.5,.38,.235,.141)])
c.foil('Fin ',FIN,[.68,1.07,1.58,2.06,2.42],.703,True,cut=[.68,2.06])
c.foil('Tailplane',TAIL,[1.27,1.78,2.25,2.77],.82)
lex = c.on('Extension')
for a in (4.55,5.51,6.43,7.21,8.58,9.65,10.57,11.68): c.frame(lex,a,depth=.73)
for s in (-1,1):
    root = lex & (s*x>0)
    for u in (.71,.92,1.24): c.seg(root,PLAN,[(s*u,3.76),(s*u,12.69)],rivets=.033,depth=.76)
    c.mix('#525c65',.82*root*(nz>0)*smooth(.625,.65,c.ax)*smooth(.98,.96,c.ax)*smooth(6.3,6.5,y)*smooth(11.97,11.88,y))
    c.vent(root & (nz>0),PLAN,s*.812,9.1)
    c.seg(c.on('Wing'),PLAN,[(s*x0,front),(s*x0,back)],depth=1.56,width=.018,rivets=.045)
    c.panel(c.body & (nz<-.38),PLAN,s*.79-.24,10.07,s*.79+.24,11.71,r=.095,depth=1.32)
    c.vent(c.body & (nz<-.37),PLAN,s*.665,12.68)
    c.strip_light(c.on('Fuselage') & (s*nx>.3),2.965,.314)
    c.strip_light(c.on('Fin ') & (s*nx>.43) & (x*s>0),14.34,2.335,.733)
    c.strip_light(c.on('Intake') & (s*nx>.3),14.07,.132)
    for a,b in [(2.4,.28),(3.57,-.10),(12.02,-.17)]:
        stencil(c,c.body & (s*nx>.31),SIDE,(a,b),'NO STEP',.049,INK,flip=s>0)
c.panel(c.body & (nz<-.45),PLAN,-.257,5.02,.257,6.86,r=.055,depth=1.28)
c.panel(c.body & (nz>.4),PLAN,-.118,7.17,.118,7.404,r=.116,fill=hexc('#59616a'))
c.finish_skin(chord,EXITS,8.81)
c.american('026',(13.77,1.77,.762,.441),('Fuselage',3.7,.188,.687),(4.64,11.79,.84),'NAVY')
c.rescue(4.25,.535)
for s in (-1,1):
    stencil(c,c.on('Intake') & (nx*s>.4),SIDE,(12.96,-.16),'NAVY',.252,INK,width=.929,flip=s>0)
    stencil(c,c.on('Fuselage') & (nx*s>.38),SIDE,(2.918,-.122),'026',.206,INK,width=.508,flip=s>0)
c.col[c.on('Fin ') & (z>2.481)] = hexc('#374653')
c.col[c.on('Fin ') & (abs(z-2.487)<.021)] = hexc('#bd9e60')
store = c.on(mat='store')
c.col[store] = hexc('#c4c8ca')
c.col[store & (y<9.59)] = hexc('#454847')
for a,tint in [(9.64,'#96938b'),(10.06,'#c19a49'),(10.97,'#794735'),(11.84,'#464951')]:
    c.col[store & (abs(y-a)<.028)] = hexc(tint)
c.col[c.on('Aft vane')] = hexc('#b3b5b5')
# The caps touch during the spread bake; give the revealed faces their own lighter paint.
ends = c.on('Wing') & (abs(nx)>.99) & (abs(c.ax-x0)<.003)
c.ao[ends], c.h[ends], c.col[ends] = .89, 0, hexc('#d1d2cc')
c.seg(ends,SIDE,[(front+.06,height),(back-.06,height)],width=.036,depth=1.18,rivets=.086,offset=.033,size=.009)
for y0 in (10.47,10.93,11.50,11.93):
    cap = ends & (abs(y-y0)<.076)
    c.col[cap] = hexc('#78838c')
    c.col[cap & (abs(y-y0)<.036)] = hexc('#b3b6b4')
    c.col[c.on('Fold lug') & (abs(y-y0)<.052)] = hexc('#596066')
c.export(out+'/'+key,17.1,12.3,EXITS)

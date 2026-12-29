"""Two cool greys, faded leading edges, scuffed pylons and sooty cowl bands."""
import sys
import numpy as np
from a10c import WING, FIN, TAIL, LABELS, EXITS
from livery import Livery, PLAN, SIDE, INK, hexc, smooth, stencil

key,src,out,size = sys.argv[1:]
c = Livery(src,size,'#828f9d','#a1acb5','#bbc3c8')
x,y,z,nx,nz = c.x,c.y,c.z,c.nx,c.nz
c.mix('#75828f',c.on('Fuselage','Cowl')*smooth(.275,.445,z+.115*np.sin(y*1.79)+c.fade*.46))
c.hull([.578,1.57,2.126,3.254,3.773,4.363,5.01,5.67,6.16,7.24,8.87,10.24,11.28,12.65,13.87,14.88,15.62],
       [-.644,-.319,.023,.225,.438],[(.218,4.91,14.42),(.487,5.12,12.96)],
       [(1.02,-.154,.44,.278),(2.659,-.472,.951,.192),(3.49,-.131,.302,.189),
        (4.063,.332,.42,.15),(4.681,-.473,.439,.212),(5.324,-.133,.492,.21),
        (5.921,-.458,.298,.22),(6.692,.11,.597,.132),(8.191,.117,.866,.13),
        (13.224,-.173,.378,.182)],[(.168,5.35,.227,.363),(.393,6.774,.209,.351),
        (.152,9.607,.191,.497),(.332,10.832,.213,.357),(.126,12.071,.135,.29)])
chord = c.foil('Wing',WING,[1.03,1.66,2.317,3.06,3.661,4.402,5.1,5.788,6.417,7.371,8.02,8.397],
               .6,hatches=[(1.98,.321,.237,.24),(3.435,.383,.23,.181),(4.32,.381,.227,.184),
                            (5.693,.438,.187,.134),(6.416,.46,.199,.126)],cut=[1.02,2.66,3.05,5.02,5.13,8.02])
c.foil('Fin ',FIN,[-.426,.086,.579,1.002,1.58,1.923],.732,True,cut=[-.426,1.923])
c.foil('Tailplane',TAIL,[.87,1.412,2.14,2.584],.625)
cowl = c.on('Cowl') & c.on(mat='skin')
pod = c.on('Wheel pod')
frames = [9.958,10.544,10.613,11.329,11.396,12.093,12.571]
c.sheets(cowl,(y,frames),(nz,[-.55,0,.61]),(x,[0]),variation=.071)
for a in frames: c.frame(cowl,a,rivets=.039)
for a in (6.114,6.951,7.712,8.56): c.frame(pod,a)
for a in (.826,1.184): c.seg(c.body & (nz>.55),PLAN,[(-.266,a),(.266,a)],depth=1.5,width=.04,tint=.87)
c.seg(c.body & (nz>.55),PLAN,[(0,.821),(0,1.18)],width=.042,tint=.89)
c.panel(c.body & (nz>.55),PLAN,-.174,1.261,.174,1.538,r=.038,fill=hexc('#5d6468'))
c.panel(c.body & (nz<-.54),PLAN,.048,2.381,.502,3.923,r=.072,depth=1.38)
for s in (-1,1):
    shell = cowl & (s*nx>.43)
    for level in (.327,.793,1.117):
        c.seg(shell,SIDE,[(9.954,level),(12.71,level-.117)],rivets=.033,depth=.965)
    c.doors(shell,SIDE,[(10.289,.539,.37,.21),(10.934,.86,.377,.17),(11.895,.951,.213,.192)])
    c.vent(shell,(2,1),.477,11.579,7,.24,.046)
    c.vent(c.body & (nx*s>.45),(2,1),-.131,4.566,6,.202,.05,0)
    c.seg(cowl & (nz>.4),PLAN,[(s*1.324,9.962),(s*1.324,12.57)],rivets=.041)
    c.seg(pod & (s*x>0),SIDE,[(6.21,-.769),(9.062,-.523)],rivets=.031)
    c.seg(c.on('Wing brake') & (s*x>0),PLAN,[(s*5.13,9.176),(s*8.02,9.039)],rivets=.036)
    c.strip_light(c.on('Fin ') & (nx*s>.6) & (x*s>0),14.899,1.653,.672)
c.finish_skin(chord,EXITS,9.653)
c.american('071',(14.81,1.118,.716,.429),('Fuselage',5.539,.433,.759),(6.894,8.198,.854))
c.rescue(2.647,.308)
for s in (-1,1):
    stencil(c,c.body & (s*nx>.36),SIDE,(1.10,-.133),'071',.214,INK,width=.491,flip=s>0)
c.col[c.on('Fin ') & (z>1.872)] = hexc('#354350')
c.col[c.on('Fin ') & (abs(z-1.872)<.023)] = hexc('#d0a556')
c.col[c.on('Post')] = hexc('#49525a')
c.col[c.on('Cowl throat')] = hexc('#646569')
face = c.on('Cowl face')
a = np.arctan2(z[face]-.771,c.ax[face]-1.447)
r = np.hypot(z[face]-.771,c.ax[face]-1.447)
c.col[face] = (.198+.32*((a*3.5+r*.54)%1))[:,None]
c.metal[face] = .21
c.ao[face] = np.maximum(c.ao[face],.52)
c.rough[face] = .42
c.col[c.on('Cowl exit','Rim')] *= .61
cap = c.on('Chin cap') & (c.ny<-.8)
for a in np.arange(7)*np.pi*2/7:
    c.col[cap & (np.hypot(x+.09-.068*np.cos(a),z+.727-.068*np.sin(a))<.022)] = hexc('#131416')
for a in (7.582,8.218,8.712): c.frame(c.on('Pylon'),a,depth=.955)
c.export(out+'/'+key,16.26,17.53,EXITS,labels=LABELS)

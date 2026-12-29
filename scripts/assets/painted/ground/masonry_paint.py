"""Board-form concrete: courses, tie holes, runoff streaks and darkening at the foot."""
from finish import FieldPaint, smooth, fbm
import numpy as np


def concrete(c,spacing):
    x,y,z=c.P.T
    nx,ny,nz=c.N.T
    wall=c.on(mat='stone')|c.on(mat='base')
    vertical=wall & (abs(nz)<.66)
    u=np.where(abs(nx)>abs(ny),y,x)
    broad=c.field(lambda p: fbm(p,(.66,.66,.28),4,8))
    run=c.field(lambda p: fbm(p,(4.8,4.8,.426),4,12))
    c.mix('#bcb6a1',c.on(mat='stone')*.93)
    c.mix('#8d8877',c.on(mat='base')*.94)
    c.mix('#514e41',wall*smooth(.53,.736,run*.52+broad*.48)*.86)
    c.mix('#6c6047',vertical*smooth(1.41,.22,z+run-.4)*.73)
    c.mix('#434833',wall*smooth(.45,.711,c.wash*.4+broad*.6)*.54)
    c.col *= (1+wall*(.264*(c.grain-.5)+.42*(broad-.5)))[:,None]
    line=np.minimum(abs((z+spacing/2)%spacing-spacing/2),abs((u+spacing)%(spacing*2)-spacing))
    seam=vertical*smooth(.046,.009,line)
    holes=vertical*smooth(.075,.037,np.hypot((u+.1)%spacing-spacing/2,(z+.237)%spacing-spacing/2))
    c.col *= (1-.34*seam-.68*holes)[:,None]
    c.h += wall*(c.grain-.5)*.003-.004*(seam+holes)
    c.rough[wall]=.937
    c.weather(.44)

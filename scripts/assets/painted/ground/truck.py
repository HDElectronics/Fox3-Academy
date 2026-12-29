"""Covered cargo bed: tension over five bows, a loose skirt, separate rolled rear flap."""
IDS = ['truck']
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from coachwork import Exterior, X, Y, Z, SIDES, np, sin, cos, tau
from lorry import cab

m = Exterior('truck', 8.02)
cab(m)
m.remote.append(('box','Plank',(0,5.891,1.711),(2.369,4.109,.723)))
m.block('Bed',(0,5.858,1.379),(2.439,4.27,.17),'olive')
for x in (-.82,.82):
    m.box('Bearer',(x,5.838,1.149),(.131,4.129,.304),'steel')
for s in SIDES:
    for i in range(4):
        m.box('Plank',(s*1.182,5.891,1.521+i*.162),(.065,4.158,.155),'olive',.012)
    for i in range(5):
        y = 3.86+1.006*i
        m.box('Stake',(s*1.226,y,1.727),(.075,.091,.709),'skin',.011)
        m.box('Keeper',(s*1.235,y,1.437),(.087,.198,.113),'steel',.012)
        m.grip((s*1.252,y,1.772),Y*.093,X*.046*s,.012)
    for y in np.linspace(3.94,7.77,12):
        m.pipe([(s*1.227,y-.12,2.01),(s*1.239,y,1.801),(s*1.227,y+.12,2.01)],.011,'canvas')
for i in range(4):
    m.box('Tailgate',(0,7.93,1.521+i*.162),(2.351,.088,.152),'skin',.011)
for x in (-1,-.423,.423,1):
    m.box('Gate strap',(x,7.977,1.723),(.082,.053,.64),'steel')
    m.rod('Pin',(x-.112,7.978,1.427),(x+.112,7.978,1.427),.041,seg=8)


def section(y, ripple):
    u=(y-3.86)/1.006
    d=sin(u*tau/2)**2*ripple
    def half(s):
        pts=[]
        for j in range(12):
            v=j/11
            fold=.028*sin(17*u+7*v)+.013*sin(37*u-13*v)-.047*v
            pts.append((s*(1.234+d*fold+.018*(1-v)),y,1.94+v*1.041-.059*d*(1-v)))
        pts.extend([(s*1.175,y,3.066-.036*d),(s*.866,y,3.223-.037*d),
                    (s*.406,y,3.267-.048*d),(s*.103,y,3.272-.056*d)])
        return pts
    return half(-1)+half(1)[::-1]+[(1.17,y,1.931),(-1.17,y,1.931)]

bows=[section(y,1) for y in np.linspace(3.801,7.942,82)]
m.grid('Canvas',bows,True,'canvas',52,outside='axis')
for ring,s in zip((bows[0],bows[-1]),SIDES):
    m.strip('Fly',ring,'canvas',s*Y)
m.remote.append(('solid','Canvas',[[ring[i] for i in [0,11,12,13,15,18,19,20,31]] for ring in [bows[0],bows[-1]]]))
m.rod('Roll',(-1.109,7.918,2.994),(1.109,7.918,2.994),.084,seg=14,mat='canvas')
for x in (-.856,-.43,.43,.856):
    m.rod('Tape',(x-.03,7.918,2.994),(x+.03,7.918,2.994),.092,seg=14,mat='olive')
    m.box('Tie',(x,7.96,2.378),(.047,.019,1.123),'olive')
m.build()

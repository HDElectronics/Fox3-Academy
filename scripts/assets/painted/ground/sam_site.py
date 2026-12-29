"""Generic raised twin tubes on the cargo lorry's longer wheelbase."""
IDS = ['sam-site']
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from coachwork import Exterior, X, Y, Z, SIDES, rx, np
from lorry import cab
m=Exterior('sam-site',9)
cab(m)
m.block('Bed',(0,6.255,1.371),(2.454,5.331,.172),'olive')
for s in SIDES:
    m.box('Bearer',(s*.855,6.154,1.131),(.164,5.39,.354),'steel')
    m.remote.append(('box','Bin',(s*.639,4.303,1.861),(1.073,1.166,.788)))
    m.locker(s*.639,4.303,1.861,1.073,1.166,.788)
    for y in (4.714,8.402):
        m.box('Foot arm',(s*1.192,y,1.163),(.389,.322,.377),'olive',.03)
        m.round('Jack',(s*1.292,y,.08),(s*1.292,y,1.41),.104,seg=12,mat='steel')
        m.rod('Foot',(s*1.292,y,.013),(s*1.292,y,.11),.233,.19,14)
    for y in (5.43,6.75,8.07):
        m.grip((s*1.159,y,1.433),Y*.852,Z*.192,.023)
m.turn('launcher',6.733,1.412)
m.round('Ring',(0,6.733,1.42),(0,6.733,1.782),1.03,.83,'olive',28,12)
m.block('Saddle',(0,6.787,2.116),(1.324,1.325,.812))
R=rx(-.596)
for s in SIDES:
    a=np.array([s*.519,8.645,1.887]); f=R@-Y; up=R@Z
    m.round('Tube',a,a+f*4.309,.372,mat='store',seg=28,far=12)
    m.box('Cradle',a+f*2-up*.389,(.31,3.73,.147),'olive',.021,R)
    for j in (.115,.356,1.488,2.901,4.011,4.174):
        m.rod('Band',a+f*j,a+f*(j+.096),.398,seg=24,mat='olive')
        m.box('Band catch',a+f*j+s*.396*X,(.069,.121,.117),'steel',.015,R)
    m.rod('Lid',a+f*4.296,a+f*4.365,.406,.362,28,'skin')
    m.rod('Lid boss',a+f*4.361,a+f*4.395,.22,.2,24,'olive')
    m.rod('Arm',(s*.783,5.78,1.625),(s*.783,6.239,3.212),.077,seg=10,mat='steel')
m.build()

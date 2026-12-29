"""Truck-borne Flap Lid: broad angled panel on the forward van, service body behind."""
IDS = ['sa10-tr']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior,SIDES,X,Y,Z,rx
from tractor import tractor,jacks,van
from faces import array
m=Exterior('sa10-tr',13.02)
tractor(m)
jacks(m,1.683,(3.226,7.146))
van(m,'Station',5.658,3.84,1.543,3.587,door=True)
van(m,'Rear van',10.337,5.124,1.531,3.649,3.033,True)
m.block('Beam',(0,11.841,1.286),(2.625,2.283,.422),'olive')
m.lamps(1.101,13,1.299,True,False)
m.tow(.78,12.828,1.163,True)
for s in SIDES:
    m.pipe([(s*1.427,7.414,3.47),(s*1.564,7.414,3.661),(s*1.639,7.414,.617)],.034)
    for i in range(7):
        m.grip((s*1.433,7.36,.798+.391*i),Y*.488,X*s*.217,.027)
    m.hatch(s*.713,8.424,3.647,.404)
m.round('Whip',(1.416,3.34,1.561),(1.416,3.34,6.988),.062,.031,'olive',10)
m.box('Back door',(0,12.916,2.487),(1.147,.089,1.733),'olive',.044)
m.grip((.376,12.917,2.463),Z*.322,Y*.086)
for s in SIDES:
    m.box('Tail panel',(s*1.048,12.896,2.567),(.544,.06,1.351),'olive',.027)
    m.grip((s*1.207,11.91,3.639),Y*.842,Z*.104)
m.turn('antenna',5.45,3.6)
m.round('Base',(0,5.45,3.561),(0,5.45,3.93),1.046,.859,'olive',24)
array(m,5.51,5.767,2.94,4.013,.356,.46,.35,'store')
m.block('Neck',(0,5.354,4.142),(1.554,1.273,.772),'olive',.119)
for s in SIDES:
    m.round('Back stay',(s*.713,6.071,3.83),(s*.716,6.071,6.347),.073,mat='steel',seg=10)
    for z in (4.867,6.529):
        y=5.51+(z-5.767)*.495
        m.rod('Cover',(s*1.067,y+.165,z),(s*1.067,y+.381,z-.08),.198,seg=14,mat='olive')
for z in (-1.037,0,1.037):
    r=rx(-.46)
    m.box('Joint',r@[0,-.219,z]+[0,5.51,5.767],(2.735,.049,.037),'linen',rot=r)
m.build()

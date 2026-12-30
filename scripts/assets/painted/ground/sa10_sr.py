"""Big Bird: short tractor, swan-neck trailer and turning two-sided screen."""
IDS = ['sa10-sr']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior,SIDES,X,Y,Z,np
from tractor import tractor,jacks,van,wheels
from faces import array
m=Exterior('sa10-sr',20.2)
tractor(m,True)
van(m,'Tractor van',4.694,1.764,1.565,2.81,2.747)
m.round('Coupling',(0,7.571,1.558),(0,7.571,1.973),.708,mat='steel')
m.slab('Gooseneck',[(6.417,1.749),(6.417,2.124),(9.163,2.367),(9.773,2.201),(10.634,1.144),
                    (10.984,.621),(10.276,.621),(9.969,1.411),(9.342,1.84)],-.817,.817,'olive')
m.block('Trailer',(0,15.229,.864),(2.229,9.751,.519),'steel')
wheels(m,[17.01,18.779],16)
jacks(m,1.807,(10.943,15.95))
for s in SIDES:
    for y in (11.714,13.515,15.311):
        m.locker(s*1.213,y,.923,.558,1.624,.603)
    m.grip((s*.793,8.026,2.15),Y*2.489,Z*.158,.034)
    for y in (16.725,19.111):
        m.box('Bracket',(s*.71,y,1.335),(.313,.29,.577),'olive')
van(m,'Rear van',17.997,3.426,1.553,3.586,2.96)
m.block('Bumper',(0,20.013,1.141),(2.868,.368,.346),'olive')
m.lamps(1.002,20.137,1.147,True,False)
m.box('Rear door',(0,19.71,2.451),(.875,.102,1.517),'olive',.024)
m.grip((.315,19.723,2.504),Z*.353,Y*.141)
m.round('Base',(0,13.201,1.088),(0,13.201,1.512),1.18,mat='olive',seg=20)
for s in SIDES:
    m.grip((s*1.382,17.748,3.566),Y*1.927,Z*.147,.027)
    m.grip((s*1.482,18.173,1.522),Y*.734,-Z*.403,.032)
m.turn('antenna',13.201,1.37)
van(m,'Head van',13.234,4.741,1.432,3.362,2.738,True)
m.block('Neck',(0,11.401,3.802),(2.425,.764,1.146),'skin',.126)
array(m,11.281,6.157,5.75,4.315,.264,0,.716,'face',True)
m.block('Crown',(0,11.281,8.445),(.73,.394,.422),'olive')
for s in SIDES:
    m.round('Top arm',(0,11.281,8.542),(0,11.281+s*4.914,8.182),.075,.055,'steel',8,6)
    m.block('End cap',(0,11.281+s*4.913,8.067),(.364,.33,.293),'olive',.058)
    for k in SIDES:
        m.box('Joint',(k*1.461,11.281+s*.171,6.157),(.078,.123,4.284),'olive')
        m.pipe([(k*.286,11.281,8.456),(0,11.281+s*2.466,8.351)],.043)
    for z in np.linspace(-2.029,2.029,27):
        w=min(5.664,5.664-2*(abs(z)-1.362))
        m.box('Slat',(0,11.281+s*.192,6.157+z),(w,.112,.058),'store')
    m.round('Stay',(s*1.037,12.653,3.212),(s*1.037,11.671,4.243),.097,seg=10)
for s in SIDES:
    for i in range(3):
        m.pipe([(s*.392,10.922,2.309+i*.422),(s*.74,10.675,2.576+i*.422),(s*1.059,11.069,2.944+i*.422)],.044)
m.build()

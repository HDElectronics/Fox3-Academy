"""Raised Snow Drift with a raised strip above the large square panel."""
IDS = ['sa11-sr']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior, SIDES, X, Y, Z, rx
from buk import lower,cabin
from faces import array
m=Exterior('sa11-sr',9.59)
lower(m,1.929)
cabin(m,4.112,2.994)
for s in SIDES:
    m.locker(s*1.136,8.689,2.184,.655,1.071,.549)
    m.box('Cover',(s*1.021,3.643,2.989),(.648,.48,.142),'olive',.027)
    m.pipe([(s*1.303,4.168,1.927),(s*1.303,4.168,2.653),(s*1.303,5.274,2.668),(s*1.303,5.321,1.927)])
m.round('Post',(-1.312,3.464,2.627),(-1.312,3.464,6.64),.074,.042,'olive',14)
for z in (3.146,4.351,5.832):
    m.rod('Sleeve',(-1.312,3.464,z),(-1.312,3.464,z+.299),.119,seg=12)
m.turn('antenna',5.757,1.92)
m.round('Base',(0,5.757,1.908),(0,5.757,2.303),1.142,1.064,'steel',28,12)
m.block('Swivel',(0,5.921,2.529),(1.984,1.942,.711),'skin',.115)
m.block('Neck',(0,5.872,3.217),(1.236,1.114,1.267),'olive',.149)
array(m,5.598,4.82,3.118,3.618,.278,.191,.103,'store')
array(m,6.034,7.053,2.993,.44,.231,.12,.046,'store')
for s in SIDES:
    m.rod('Pivot',(s*.732,5.795,3.364),(s*1.347,5.795,3.364),.299,seg=16)
    m.locker(s*.834,6.537,2.874,.864,.849,.632)
    m.round('Stay',(s*1.06,6.547,2.712),(s*1.038,5.895,5.33),.073,seg=10)
    m.round('Bridge',(s*1.077,5.866,5.794),(s*1.084,6.074,7.019),.053,seg=8,far=6)
    for i in range(8):
        m.box('Side clamp',(s*1.563,5.598+(i-3.5)*.08,4.82+(i-3.5)*.413),(.097,.416,.072),'olive',rot=rx(-.191))
m.build()

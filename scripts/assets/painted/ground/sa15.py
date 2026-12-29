"""Tor: compact tracked chassis, drum turret and open rotating roof screen."""
IDS = ['sa15']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior, SIDES, X, Y, Z, rx, np
from crawler import chassis, driver, skirt
from faces import array
m=Exterior('sa15',7.5)
chassis(m,3.264,1.624,6,1.339,6.091,.383)
skirt(m,3.264,1.624,1.424,7.148,5)
driver(m,1.376,1.597)
for s in SIDES:
    m.vent(s*.717,6.598,1.627,1.103,.907)
    m.locker(s*1.244,1.75,1.777,.443,.865,.351)
    m.grip((s*1.41,6.496,1.604),Y*.895,Z*.182)
m.turn('turret',4,1.62)
m.round('Plinth',(0,4,1.605),(0,4,1.99),1.393,1.284,'steel',28,12)
m.round('Drum',(0,4,1.922),(0,4,3.004),1.294,1.204,'skin',36,14)
m.block('Turret',(0,3.99,2.534),(2.432,2.61,1.298),'skin',.182)
array(m,2.564,2.522,1.866,1.264,.234,.115,.129,'store')
for s in SIDES:
    m.locker(s*1.272,3.195,2.573,.347,1.164,.97)
    m.locker(s*1.272,4.785,2.573,.347,1.38,.97)
    m.round('Hinge',(s*1.073,2.691,2.477),(s*1.376,2.691,2.477),.259,seg=18)
    m.grip((s*1.028,3.271,3.16),Y*.686,Z*.109)
    m.vent(s*.624,3.412,3.181,.631,.59,6)
    for i in range(4):
        m.box('Hatch',(s*.719,4.201+i*.243,3.182),(.684,.231,.067),'olive',.016)
    m.pipe([(s*1.237,4.891,3.016),(s*1.259,5.351,3.125),(s*1.259,5.501,2.398),(s*1.002,5.222,2.278)])
m.block('Rear box',(0,5.299,2.581),(1.984,.565,.774),'olive',.081)
for s in SIDES:
    m.grip((s*1.436,3.195,2.654),Y*.56,s*.077*X)
    for i in range(5):
        m.box('Inlet',(s*1.447,3.166,2.258+.061*i),(.045,.843,.034),'steel')
    m.remote.append(('box','Bin',(s*1.274,3.991,2.483),(.307,2.523,.892)))
m.turn('search' ,5.05,3.2,'turret')
m.round('Ring',(0,5.05,3.16),(0,5.05,3.368),.478,.356,'olive',20,10)
m.block('Neck',(0,5.159,3.544),(.473,.243,.475))
# Horizontal openwork ribs sit between the slotted screen's edge rails.
r=rx(-.24)
for i in range(12):
    c=np.array([0,4.951,3.875])+r@[0,0,(i-5.5)*.0698]
    m.block('Slat',c,(2.495,.099,.044),'olive',.009,r)
for x in np.linspace(-1.239,1.239,7):
    m.block('Upright',(x,4.994,3.861),(.061,.114,.811),'skin',.01,r)
for s in SIDES:
    m.pipe([(0,5.123,3.467),(s*1.119,5.109,4.174)],.029)
m.build()

"""Kub launcher with three rails and exposed hand guards."""
IDS = ['sa6-tel']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior, SIDES, X, Z
from crawler import chassis, driver, skirt
from rack import rails
m=Exterior('sa6-tel',7.39)
chassis(m,3.175,1.798,6,1.521,6.057,.38,.269)
skirt(m,3.175,1.798,1.623,7.098,5)
driver(m,1.889,1.79)
for s in SIDES:
    m.vent(s*.612,6.568,1.797,1.027,.821)
    m.grip((s*1.203,6.55,1.776),Z*.019+X*.387,Z*.167)
m.block('Deck',(0,3.479,1.887),(2.337,2.583,.263),'olive',.068)
m.turn('launcher',3.476,2.02)
m.round('Turntable',(0,3.476,1.997),(0,3.476,2.206),1.06,1.002,'skin',28,12)
m.block('Saddle',(0,3.861,2.294),(1.893,1.452,.416),'olive',.065)
rails(m,3,5.758,2.717,5.795,.124,.911)
for s in SIDES:
    m.round('Brace',(s*.724,3.347,2.207),(s*.724,2.329,2.751),.081,seg=12)
    m.round('Brace',(s*.724,4.31,2.217),(s*.724,4.603,2.495),.091,seg=12)
m.build()

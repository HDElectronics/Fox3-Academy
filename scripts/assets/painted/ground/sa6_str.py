"""Straight Flush: a wide curved lower antenna and a circular upper dish on one swivel."""
IDS = ['sa6-str']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior, SIDES, X, Y, Z, np
from crawler import chassis, driver, skirt
from faces import reflector
m=Exterior('sa6-str',7.38)
chassis(m,3.17,1.81,6,1.256,5.975,.38)
skirt(m,3.17,1.81,1.142,7.091,5)
driver(m,1.454,1.789)
m.block('Box',(0.727,1.476,2.014),(1.218,1.111,.514))
m.round('Drum',(.235,1.56,2.386),(1.221,1.56,2.386),.188)
m.round('Base',(0,3.42,1.795),(0,3.42,2.899),.994,.874,'olive',32,12)
for s in SIDES:
    m.grip((s*1.415,1.724,1.793),Y*1.443,Z*.593,.025)
    m.rod('Whip',(s*1.388,.978,1.527),(s*1.388,1.044,2.985),.015,.007,7,'steel')
    m.locker(s*.995,6.453,2.019,.752,1.135,.459)
    m.locker(s*1.163,4.935,2.014,.479,1.389,.408,'canvas')
    m.vent(s*.524,5.488,1.814,.82,.766)
    for i in range(4):
        a=i*.77
        m.box('Base rib',(s*.925*np.cos(a),3.42+.925*np.sin(a),2.353),(.206,.222,.699),'skin',.026)
m.turn('turret',3.42,2.87)
m.round('Drum',(0,3.42,2.839),(0,3.42,3.985),.713,.619,'skin',26,12)
m.block('Rear bin',(0,4.02,3.383),(.977,.536,.855))
m.block('Yoke',(0,2.756,3.555),(.789,.486,.467),'olive',.057)
reflector(m,2.521,3.554,1.865,.63,.477,.47,.06)
for s in SIDES:
    m.pipe([(s*.806,2.26,3.171),(s*.33,1.425,3.045),(s*.211,1.372,3.634)],.032)
    m.pipe([(s*.086,2.163,2.99),(s*.313,1.425,3.045)],.026)
    m.round('Fork',(s*.41,3.42,3.877),(s*.41,3.685,4.726),.151,mat='olive',seg=12)
m.block('Box front',(0,1.354,3.617),(.551,.162,.493),'olive',.051)
m.block('Cabinet',(0,3.768,4.863),(1.214,.969,1.029),'skin',.197)
m.vent(0,3.792,5.37,.781,.42,6)
reflector(m,3.164,4.845,.998,.99,.223,lean=.123)
for x,h in [(-.53,.31),(.53,.31),(0,-.684)]:
    m.pipe([(x,3.053,4.891+h),(0,2.35,4.982)],.023)
m.rod('Boss',(0,2.278,4.991),(0,2.418,4.976),.13,.18,16,'steel')
for s in SIDES:
    m.pipe([(s*.481,3.744,3.133),(s*.799,3.822,3.465),(s*.732,3.723,3.794)],.035)
    m.grip((s*1.22,2.12,1.791),Y*.477,Z*.192)
m.build()

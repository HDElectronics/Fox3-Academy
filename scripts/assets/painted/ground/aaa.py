"""Low tracked target with a broad slab turret, grouped barrels and a raised circular dish."""
IDS = ['aaa']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior, SIDES, X, Y, Z, rx, np
from crawler import chassis, driver
from faces import reflector
m=Exterior('aaa',6.5)
chassis(m,3.12,1.41,6,1.225,5.255,.351,short=True)
driver(m,1.096,1.363)
for s in SIDES:
    m.vent(s*.604,5.812,1.413,.951,.829)
    m.locker(s*1.292,5.624,1.532,.386,1.115,.311)
    m.locker(s*1.329,1.351,1.459,.363,1.144,.244)
m.turn('turret',3.405,1.401)
m.round('Ring',(0,3.405,1.381),(0,3.405,1.588),1.113,mat='steel',seg=28)
m.shell('Turret',[(1.851,.842,1.507,1.01,1.864,.833,2.43),(2.592,1.231,1.493,1.286,1.877,1.153,2.517),
                  (4.49,1.276,1.493,1.285,1.871,1.158,2.517),(5.124,.998,1.547,1.156,1.867,.981,2.304)])
m.block('Cradle',(0,1.893,2.012),(.967,.806,.856),'olive',.081,rx(-.247))
for s in SIDES:
    m.hatch(s*.77,3.36,2.512,.314)
    m.locker(s*1.286,4.253,2.082,.247,1.049,.62)
    m.grip((s*1.22,3.014,2.231),Y*.702,s*.119*X)
    for y in (2.44,2.702,3.944):
        m.box('Periscope',(s*.914,y,2.517),(.232,.185,.198),'skin',.029)
        m.box('Window',(s*.914,y-.095,2.561),(.154,.016,.074),'pane')
    for i in range(2):
        p=np.array([s*(.223+.055*i),1.823,1.851+i*.322]); f=rx(-.293)@-Y
        m.round('Barrel',p,p+f*1.88,.048,mat='steel',seg=14,far=6)
        for a,b,r in ((0,.548,.094),(.56,.668,.074),(1.328,1.396,.067),(1.766,1.897,.065)):
            m.rod('Sleeve',p+f*a,p+f*b,r,seg=12,mat='dark' if a>1.6 else 'olive')
    m.pipe([(s*.47,1.643,1.821),(s*.47,1.477,2.489),(s*.47,2.847,2.521)],.024)
    m.round('Arm',(s*.44,4.114,2.336),(s*.33,4.993,3.04),.078,seg=10,far=6)
m.round('Pivot',(-.61,4.958,3.078),(.61,4.958,3.078),.156,seg=14)
m.block('Pack',(0,4.997,3.243),(.671,.566,.655),'olive',.087)
reflector(m,4.579,3.292,.77,.771,.163,lean=.29)
for s in SIDES:
    m.pipe([(s*.474,4.405,3.028),(0,3.912,3.489)],.023)
m.rod('Boss',(0,3.84,3.508),(0,4.015,3.472),.083,seg=12,mat='steel')
for s in SIDES:
    m.grip((s*.403,3.57,2.504),Y*.44,Z*.126)
    m.pipe([(s*.797,2.08,2.408),(s*.69,1.83,2.545),(s*.66,2.53,2.595),(s*.631,2.651,2.482)],.021)
    for i in range(4):
        m.box('Lid',(s*.282,3.104+i*.264,2.533),(.451,.242,.056),'olive',.014)
m.build()

"""Buk TELAR with separate front cover, four raised rails and turret side cases."""
IDS = ['sa11']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior, SIDES, X, Y, Z, rx, np, tau
from buk import lower
from crawler import driver
from rack import rails
m=Exterior('sa11',9.3)
lower(m,1.699)
driver(m,1.458,1.691)
m.turn('turret',4.75,1.7)
m.round('Plinth',(0,4.75,1.675),(0,4.75,1.948),1.248,1.163,'steel',28,12)
m.block('Cabinet',(0,4.951,2.236),(2.471,3.975,.861),'skin',.137)
for s in SIDES:
    for i in range(4):
        m.locker(s*1.286,3.572+.917*i,2.234,.423,.882,.779)
    m.box('Rear screen',(s*.73,6.996,2.236),(1.299,.158,.743),'olive',.047)
    m.pipe([(s*1.147,6.841,2.598),(s*1.289,7.482,2.666),(s*1.289,7.482,2.352),(s*1.147,6.841,2.307)])
    m.round('Brace',(s*.681,4.851,2.53),(s*.681,4.266,3.045),.096,seg=12)
# A rounded oblong cap, wider at the bottom.
rows=[]
for y,w,h in [(2.537,.11,.041),(2.584,.574,.243),(2.741,1.011,.404),(2.896,1.191,.436),(3.314,1.212,.44)]:
    rows.append([(w*np.sign(np.cos(a))*abs(np.cos(a))**.59,y,2.27+h*np.sign(np.sin(a))*abs(np.sin(a))**.69) for a in np.arange(32)*tau/32])
m.grid('Cover',rows,True,'store',48,outside='axis',caps=('store','store'))
m.remote.append(('solid','Cover',[r[::4] for r in rows[::2]]))
m.block('Cradle',(0,5.435,2.827),(2.673,2.918,.388),'olive',.051,rx(-.139))
rails(m,4,8.392,2.928,5.733,.145,.713)
for s in SIDES:
    m.grip((s*1.256,2.368,1.681),Y*.459,Z*.119)
    m.box('Cradle foot',(s*.578,5.491,2.651),(.586,1.432,.362),'olive',.035)
    m.pipe([(s*1.165,3.297,2.343),(s*1.319,3.07,2.41),(s*1.303,2.938,2.003),(s*1.166,3.309,1.97)])
m.build()

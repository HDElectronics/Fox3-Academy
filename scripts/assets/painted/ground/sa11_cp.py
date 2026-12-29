"""Command post: high armoured van with rear platform and star-tipped mast."""
IDS = ['sa11-cp']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior, SIDES, X, Y, Z, np, tau
from buk import lower, cabin
m=Exterior('sa11-cp',9.3)
lower(m)
cabin(m,7.374,3.149)
for s in SIDES:
    m.box('Door seal',(s*1.431,6.185,2.398),(.047,1.408,1.174),'rubber',.015)
    for i in SIDES:
        m.box('Door',(s*1.471,6.185+i*.346,2.408),(.074,.658,1.134),'skin',.032)
        m.grip((s*1.492,6.185+i*.102,2.356),Z*.226,s*.072*X)
        for z in (2.052,2.643):
            m.box('Knuckle',(s*1.509,6.185+i*.631,z),(.058,.081,.179),'olive')
    m.locker(s*.836,7.835,2.249,1.035,.986,.928)
    m.vent(s*.669,6.543,3.15,.934,.798)
    m.box('Back panel',(s*.657,7.347,2.41),(.986,.112,1.086),'olive',.049)
    m.pipe([(s*1.331,7.294,2.48),(s*1.336,8.609,2.48),(s*1.33,8.714,1.769)])
    m.rod('Vane',(s*1.313,3.12,3.124),(s*1.311,3.23,4.756),.024,.009,7,'steel')
m.block('Roof cover',(0,4.187,3.195),(1.915,1.432,.156),'olive',.059)
m.round('Plinth',(0,5.543,3.135),(0,5.543,3.557),.397,.235)
m.round('Mast',(0,5.543,3.499),(0,5.543,6.152),.048,.024,'steel',12,6)
for z in (3.775,4.689,5.59):
    m.rod('Collar',(0,5.543,z),(0,5.543,z+.106),.072,seg=12)
for a in np.arange(8)*tau/8:
    m.pipe([(0,5.543,5.838),(.464*np.cos(a),5.543+.464*np.sin(a),6.024)],.013)
for s in SIDES:
    for y in (2.981,5.104):
        m.box('Strip',(s*1.449,y,2.423),(.049,.076,1.033),'olive',.012)
    m.grip((s*1.128,4.131,3.134),Y*1.183,Z*.164)
    for y in (5.824,6.426):
        m.pipe([(s*1.539,y,1.65),(s*1.604,y,1.65),(s*1.604,y,.713)],.024)
    for j in range(3):
        m.grip((s*1.586,6.125,.744+j*.259),Y*.601,X*s*.029)
m.build()

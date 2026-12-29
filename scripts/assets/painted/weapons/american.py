"""US air-to-air family. Full span B, Sparrow, two Sidewinders and two Phoenix finishes."""
IDS = ['aim120b', 'aim7m', 'aim9m', 'aim9x', 'aim54a', 'aim54c']
import sys
from pathlib import Path
sys.path[:0] = [str(Path(__file__).resolve().parents[2]/'kit'), str(Path(__file__).resolve().parent)]
from shells import Shell, taper, dome, CROSS, point

SIZES = {'aim120b': (3.66,.178), 'aim7m': (3.66,.203), 'aim9m': (2.87,.127),
         'aim9x': (3.02,.127), 'aim54a': (3.96,.38), 'aim54c': (3.96,.38)}
key, work = sys.argv[sys.argv.index('--')+1:][:2]
m = Shell(key,*SIZES[key])
r = m.r
if key == 'aim120b':
    m.skin([*taper(.47,r,.9),(3.57,r),(3.63,.087),(3.66,.083)],40)
    m.blades('Wing',[(.079,1.68,2.01),(.2665,1.984,2.018)],.011)
    m.blades('Tail',[(.078,3.33,3.655),(.125,3.37,3.655),(.3175,3.52,3.655)],.012)
    m.hubs(3.50,.025)
    m.rail(1.4,3.60,.028,.014)
    m.rail(1.68,2.02,.024,.011,CROSS,'metal')
    m.shoes(1.90,2.36,3.20)
elif key == 'aim7m':
    m.skin([*taper(.46,r,.82),(3.44,r),(3.60,.095),(3.66,.091)],40)
    m.blades('Wing',[(.08,1.55,2.02),(.48,1.965,2.035),(.51,2.,2.035)],.021)
    m.blades('Tail',[(.08,3.14,3.62),(.385,3.545,3.655),(.405,3.575,3.655)],.014)
    m.hubs(1.83,.041)
    m.rail(.78,1.5,.052,.016,(90,))
    m.rail(3.14,3.63,.032,.012,CROSS)
    m.shoes(2.42,3.02,scale=1.12)
elif key == 'aim9m':
    m.skin([*dome(.050,.036),(.058,.042),(.34,r),(2.80,r),(2.87,.061)])
    m.blades('Canard',[(.05,.335,.592),(.19,.535,.607),(.28,.605,.612)],.009,'fin')
    m.blades('Wing',[(.05,2.30,2.865),(.315,2.474,2.865)],.008)
    m.hubs(.49,.020)
    for a in CROSS:
        m.plate('Tip block',[point(a,d,y) for d,y in [(.26,2.765),(.316,2.716),(.316,2.858),(.26,2.858)]],
                .018, point(a+90,1,0), 'metal', .002)
        m.rod('Tip disc',point(a,.298,2.834,-.011),point(a,.298,2.834,.011),.021,seg=12,mat='steel')
    m.rail(2.3,2.855,.022,.009,CROSS)
    m.shoes(.80,1.66,2.56,scale=.81)
elif key == 'aim9x':
    m.skin([*dome(.045,.034),(.060,.042),(.115,.060),(.16,r),(2.82,r),(3.02,.060)])
    m.blades('Canard',[(.05,.255,.474),(.1765,.464,.476)],.010,'fin')
    m.blades('Tail',[(.05,2.73,2.945),(.2225,2.862,2.95)],.010)
    m.rail(2.60,3.,.032,.012,CROSS)
    m.rail(.48,2.72,.036,.016)
    m.hubs(2.87,.021)
    m.shoes(.72,1.60,2.32,scale=.84)
else:
    m.skin([*taper(.98,r,1.14),(3.88,r),(3.96,.184)],44)
    m.blades('Wing',[(.175,1.99,3.39),(.4625,3.33,3.42)],.018)
    m.blades('Tail',[(.17,3.57,3.90),(.4625,3.60,3.925)],.016)
    m.rail(2.,3.39,.046,.014,CROSS)
    m.hubs(3.72,.045)
    m.shoes(1.42,3.20,scale=1.55)
    if key == 'aim54c':
        for a in (22,68,112,158,202,248,292,338):
            m.plate('Waist plate',[point(a,r,y,t) for y,t in [(1.64,-.027),(1.76,-.027),(1.76,.027),(1.64,.027)]],
                    .006,point(a,1,0),'ivory')
m.export(work)

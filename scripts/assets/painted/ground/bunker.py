"""Low cast-concrete shelter with raked walls, deep front slot and recessed rear entry."""
IDS = ['bunker']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from masonry import Structure, X, Y, Z, SIDES
m=Structure('bunker',14)
m.block('Foundation',(0,7,.184),(16.2,14,.368),'base',.065)
m.block('Floor',(0,6.96,.438),(13.88,11.713,.239),'stone',.059)
for s in SIDES:
    m.slab('Wall',[(.117,.354),(1.068,3.535),(12.899,3.535),(13.847,.354)],*sorted([s*5.651,s*6.816]),'stone')
    m.plate('Cheek',[(s*6.337,7,.31),(s*7.998,7,.31),(s*6.772,7,3.511),(s*6.337,7,3.511)],
            12.77,Y,'stone',.079)
    m.block('Pier',(s*4.874,1.571,2.116),(2.291,1.244,2.867),'stone',.071)
    m.block('Rear wall',(s*3.517,12.519,1.912),(5.388,1.063,3.261),'stone',.047)
    for i in range(4):
        y=2.013+i*3.279
        m.plate('Buttress',[(s*6.729,y,.259),(s*8.064,y,.259),(s*7.245,y,3.139),
                           (s*6.788,y,3.139)],.537,Y,'base',.065)
    m.block('Return',(s*1.289,12.916,1.786),(.297,1.16,2.917),'stone',.058)
    m.grip((s*1.211,13.376,1.459),Z*1.223,Y*.313,.047)
# Deep embrasure: separate wall courses with a dark setback and a projecting lip.
m.slab('Sill',[(.108,.328),(.473,1.869),(2.458,1.869),(2.458,.328)],-5.888,5.888,'stone')
m.block('Reveal',(0,2.381,2.212),(8.318,.469,1.115),'dark')
m.block('Lintel',(0,1.512,3.086),(12.502,1.755,1.034),'stone',.091)
m.block('Lip',(0,.639,2.734),(8.875,1.153,.287),'base',.062)
m.block('Sill cap',(0,.971,1.842),(8.719,1.371,.221),'base',.035)
m.block('Back lintel',(0,12.523,3.192),(2.384,1.082,.762),'stone',.045)
m.door(0,12.316,.529,1.69,2.254,True)
for i in range(3):
    m.box('Step',(0,13.722-i*.341,.408+.065*i),(2.26,.445,.093),'stone',.024)
for x in (-1.9,1.9):
    m.box('Slot post',(x,1.736,2.276),(.192,.769,.764),'steel',.023)
for s in SIDES:
    for y in (3.22,10.116):
        m.pipe([(s*6.781,y,3.472),(s*7.433,y,2.469),(s*8.073,y,.358)],.087,'steel','Drain')
    for i in range(9):
        m.grip((s*4.298,12.918,.716+i*.353),X*.697,Y*.381,.039)
m.box('Shadow well',(0,7,.582),(11.77,9.597,.103),'dark')
# Longitudinal joints; alternate the supported ends to break up the skyline.
for i in range(6):
    x=(i-2.5)*2.362
    if 0<i<5:
        rear=i%2==0
        m.section('slab'+str(i),(x,12.856 if rear else 1.012,3.471),X,(-1 if rear else 1)*[0,.113,.228,.207,.168,0][i])
    m.block('Cap',(x,7,3.867),(2.359,12.591,.719),'stone',.059)
    m.box('Coping',(x,7,4.229),(2.345,12.585,.102),'base',.026)
    if i in (1,4):
        m.stack(x,9.617,4.251,.857,.347)
    if i==3:
        m.box('Roof hatch',(x,4.88,4.307),(1.58,1.67,.164),'olive',.059)
        for dx in (-.49,.49):
            m.grip((x+dx,4.918,4.356),Y*.71,Z*.171,.041)
    for y in (1.264,12.744):
        m.grip((x,y,4.245),X*.324,Z*.163,.037)
    m.on=None
m.build()

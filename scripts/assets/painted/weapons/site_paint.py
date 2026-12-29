"""Markings around the three site missile silhouettes."""
from finish import Paint, WHITE, IVORY, STEEL, BLACK, GRAPHITE

c = Paint()
y,z = c.y,c.z
if c.key=='sa10-missile':
    c.coat('#a3aca5','#929e99')
    c.bands((0,1.18,IVORY),(1.18,1.21,GRAPHITE),(2.60,2.66,BLACK),(5.60,5.66,BLACK),(6.87,7.,STEEL))
    c.seams(1.195,1.9,2.68,3.53,4.10,5.32,5.83,6.42,6.82)
    c.print('С-300',3.048,lang='ru',height=.064,lift=.125,marks=[(2.15,2),(4.649,3),(6.215,2)],plates=[1.628,3.86,5.065])
elif c.key=='sa11-missile':
    c.coat('#4d694d','#50684b')
    c.bands((0,.70,WHITE),(.70,.74,GRAPHITE),(3.10,3.13,GRAPHITE),(5.40,5.5,STEEL))
    c.seams(.74,1.12,1.96,2.12,2.37,3.1,3.91,4.55,5.35)
    c.print('БУК',1.487,ink=IVORY,lang='ru',marks=[(2.789,2),(4.201,3)],plates=[1.812,2.266,3.544,4.786])
else:
    c.coat('#95a5ae','#96a2a6')
    c.bands((0,.10,WHITE),(.10,.42,'#393c47'),(.425,.45,STEEL),(2.40,2.43,GRAPHITE),(2.933,3.,STEEL))
    c.fill(c.body & (y>1.02)&(y<1.32)&(abs(z)<.02),'#bf7028')
    c.seams(.445,.74,.996,1.36,1.80,2.118,2.47,2.881)
    c.print('ТОР',1.949,lang='ru',marks=[(.864,2),(2.29,3)],plates=[1.553,2.632])
c.export()

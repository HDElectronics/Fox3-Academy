"""Strike stores: contrasting nose caps, rolled legends, inspection covers and banding."""
from finish import Paint, WHITE, IVORY, GREY, BLACK, STEEL, GRAPHITE, RED, GOLD, YELLOW, BROWN

c = Paint()
y,z,r = c.y,c.z,c.rad
if c.key=='vikhr':
    c.coat('#849099')
    c.bands((0,.035,STEEL),(.035,.34,'#858263'),(.345,.404,STEEL),(1.50,1.54,GRAPHITE),
            (2.40,2.47,'#485358'),(2.697,2.8,STEEL))
    c.seams(.44,.73,.98,1.511,1.77,2.30,2.48,2.69)
    c.print('ВИХРЬ',1.152,lang='ru',marks=[(.543,2),(2.02,3)],plates=[.865,1.66,2.201])
elif c.key=='kh25ml':
    c.coat(WHITE)
    c.glass(.075)
    c.bands((.086,.17,STEEL),(.72,.803,BLACK),(1.86,1.99,BLACK),(2.212,2.269,BLACK),(3.592,3.70,STEEL))
    c.seams(.325,.72,1.16,1.82,2.24,2.81,3.245,3.49)
    oval = ((y-3.356)/.176)**2+(z/.050)**2
    c.fill(c.body & (oval<1.1),STEEL)
    c.fill(c.body & (oval<.88),BLACK)
    c.print('Х-25МЛ',1.396,lang='ru',marks=[(.53,2),(2.83,3)],plates=[1.685,2.532])
elif c.key in ('kh29t','kh29l'):
    c.coat('#d4d5d1')
    blunt = c.key=='kh29t'
    c.glass(.125 if blunt else .10,'#354143' if blunt else '#373a41')
    c.bands((1.25,1.334,BLACK),(1.95,2.036,BLACK),(2.49,2.565,BLACK),(3.768,3.875,STEEL))
    c.seams(.55 if blunt else .38,1.1,1.25,1.31,1.90,2.16,2.50,3.397,3.72)
    c.fill(c.on('Tab'),'#adb3b2')
    c.fill(c.on('Canard')&(r>.348),STEEL)
    c.print('Х-29Т' if blunt else 'Х-29Л',2.865,lang='ru',marks=[(1.7,2),(3.204,3)],plates=[.881,1.499,2.332])
elif c.key=='kh58':
    c.coat('#a0aab0')
    c.bands((0,.06,STEEL),(.06,1.06,'#484e58'),(1.067,1.099,STEEL),(4.621,4.80,STEEL))
    c.seams(1.07,1.62,2.24,2.91,3.90,4.46)
    c.fill(c.on('Spine'),'#959b9d')
    c.print('Х-58',1.36,lang='ru',height=.046,marks=[(2.516,3),(3.28,2)],plates=[1.949,3.61],lift=.083)
elif c.key=='agm65':
    c.coat('#686445','#686749')
    c.glass(.062,'#293f45')
    c.bands((.076,.092,BROWN),(.555,.605,BLACK),(.735,.775,YELLOW),(2.19,2.245,BROWN))
    c.seams(.102,.56,.657,.804,1.28,1.699,2.18,2.421)
    c.fill(c.on('Tail') & (r>.31),'#817e67')
    c.print('AGM-65',1.043,ink=GOLD,marks=[(.376,2),(1.89,0)],plates=[1.49])
else:
    c.coat(WHITE)
    c.bands((0,.20,GREY),(.765,.83,YELLOW),(2.115,2.16,BROWN),(3.70,3.725,RED),(4.134,4.17,STEEL))
    c.seams(.205,.64,1.28,1.67,2.076,2.62,3.29,3.72,4.12)
    c.fill(c.body & (y>1.74) & (y<2.06) & (abs(abs(z)-.067)<.0035),RED)
    c.print('AGM-88C',1.039,marks=[(1.90,0),(2.814,2),(3.578,3)],plates=[1.473,2.396,3.078,3.916])
c.export()

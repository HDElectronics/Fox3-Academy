"""Cast olive shells and yellow legends, contrasting kits and two Soviet greys."""
from finish import Paint, OLIVE, GOLD, GREY, STEEL, BLACK, GRAPHITE, RED, YELLOW

c = Paint()
y,z = c.y,c.z
if c.key=='mk82':
    c.coat(OLIVE,'#78785e')
    c.bands((0,.10,STEEL),(.26,.305,YELLOW),(1.61,2.21,'#777860'))
    c.seams(.093,.134,1.613,1.66,2.154)
    c.print('MK 82',.625,ink=GOLD,marks=[(1.056,3),(1.421,2)])
elif c.key=='cbu97':
    c.coat('#616445','#777858')
    c.bands((0,.103,STEEL),(.40,.46,YELLOW),(1.877,1.918,GRAPHITE),(2.18,2.34,'#777858'))
    c.seams(.111,.27,.323,1.846,1.88,2.19)
    c.print('CBU-97',.86,ink=GOLD,lift=.081,height=.048,marks=[(1.51,2)])
    c.fill(c.body & (abs(z+.066)<.006)&(y>.37)&(y<1.82),'#373828')
elif c.key=='gbu12':
    c.coat(OLIVE,'#797b59')
    c.bands((0,.032,'#233034'),(.032,.131,STEEL),(.131,.42,GREY),(.42,1.33,'#585c3e'),
            (.96,1.20,'#86462e'),(1.62,1.706,YELLOW),(2.86,3.33,'#787b5c'))
    c.seams(.124,.429,.68,.87,1.21,1.33,1.49,2.844,3.28)
    c.fill(c.on('Canard'),'#575b43')
    c.fill(c.on('Tail box'),'#606146')
    c.fill(c.on('Wing')&(c.rad>.612),STEEL)
    c.print('GBU-12',1.999,ink=GOLD,marks=[(.786,2),(2.563,3)],plates=[2.33])
elif c.key=='gbu38':
    c.coat(OLIVE,GREY)
    c.bands((0,.05,GRAPHITE),(.05,.30,GREY),(.36,.407,YELLOW),(1.60,2.35,GREY))
    c.seams(.061,.282,.305,1.538,1.601,1.67,1.944,2.277)
    c.fill(c.on('Spine'),'#939ca3')
    c.print('GBU-38',.666,ink=GOLD,marks=[(1.225,3)],plates=[1.816])
elif c.key=='fab250':
    c.coat('#8c9598','#7d8688')
    c.bands((0,.035,STEEL),(.23,.246,GRAPHITE),(.774,.791,GRAPHITE),(1.18,1.90,'#80898c'))
    c.seams(.141,.242,.78,1.07,1.345,1.742)
    c.print('ФАБ-250',.486,lang='ru',marks=[(.929,2)])
else:
    c.coat('#959ca1','#a3a8a9')
    c.glass(.155)
    c.bands((.178,.204,GRAPHITE),(1.20,1.25,BLACK),(1.98,2.03,BLACK),(2.123,2.16,STEEL))
    c.seams(.232,.56,1.06,1.20,1.99,2.12,2.716,2.98)
    c.fill(c.on('Tab'),'#757e84')
    c.fill(c.body & (y>1.09)&(y<1.14)&(abs(z)<.025),RED)
    c.print('КАБ-500Кр',1.546,lang='ru',marks=[(.82,2),(2.463,3)],plates=[.42,1.834,2.87])
c.export(soot=False)

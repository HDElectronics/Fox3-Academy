"""Grey-green paint behind polished caps, dark bands and blades."""
from finish import Paint, STEEL, GREY, BLACK, GRAPHITE

c = Paint()
c.coat('#92998b' if c.key=='s8' else '#8b938e')
if c.key=='s8':
    c.bands((0,.028,STEEL),(.226,.292,GREY),(.42,.50,GRAPHITE),(1.396,1.57,STEEL))
    c.seams(.033,.228,.299,.518,.72,1.09,1.396,1.457)
    c.print('С-8',.806,lang='ru',marks=[(.606,2),(1.212,3)],plates=[.977])
else:
    c.bands((0,.05,STEEL),(.345,.598,'#777d77'),(.86,.92,BLACK),(2.766,2.97,STEEL))
    c.seams(.058,.348,.603,.932,1.37,1.888,2.451,2.794)
    c.print('С-13',1.15,lang='ru',marks=[(.727,2),(1.728,3),(2.26,2)],plates=[1.49,2.612])
c.fill(c.on('Blade')&(c.rad>.162),GRAPHITE,.39,.48)
c.export()

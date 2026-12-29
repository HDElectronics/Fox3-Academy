"""French and Chinese legends on the four export finishes."""
from finish import Paint, WHITE, IVORY, GREY, STEEL, GRAPHITE, YELLOW, BROWN

c = Paint()
y,z = c.y,c.z
if c.key == 's530d':
    c.coat('#b3babc','#929ca1')
    c.bands((0,.70,IVORY),(.70,.721,STEEL),(1.42,1.47,YELLOW),(3.309,3.361,BROWN))
    c.seams(.72,1.08,1.70,2.27,2.85,3.30,3.70)
    c.fill(c.on('Spine'),'#8a9094')
    c.fill(c.on('Tail') & (c.rad>.421),STEEL)
    c.print('SUPER 530 D',1.249,height=.030,lang='fr',marks=[(2.621,2),(3.569,3)],plates=[1.895,3.054],lift=.056)
elif c.key == 'magic2':
    c.coat(WHITE,'#d3d4cd')
    c.glass(.08,'#514946')
    c.bands((.095,.113,STEEL),(.98,1.02,YELLOW),(1.40,1.44,BROWN),(2.665,2.708,GRAPHITE))
    c.seams(.20,.66,.94,1.36,1.78,1.953,2.616)
    c.fill(c.on('Wing') & (c.rad>.304),'#afb1ad')
    c.print('MAGIC 2',1.188,lang='fr',marks=[(.817,2),(1.60,3),(2.45,0)],plates=[1.883,2.21])
elif c.key == 'sd10':
    aft = '#94a5b2'
    c.coat(WHITE,aft)
    c.bands((0,.016,STEEL),(.52,.54,GREY),(1.733,1.75,GRAPHITE),(1.75,3.9,aft))
    c.fill(c.on('Spine'),aft)
    c.seams(.52,.825,1.12,1.735,2.034,2.62,3.44,3.82)
    c.print('SD-10',1.296,lang='zh',marks=[(.931,2),(2.90,3),(3.32,0)],plates=[.68,1.92,2.493,3.10])
else:
    c.coat(WHITE)
    c.glass(.048,'#424846')
    c.bands((.052,.074,STEEL),(.524,.549,GREY),(1.95,1.973,STEEL),(2.83,2.89,STEEL))
    c.seams(.30,.52,.83,1.10,1.82,1.96,2.29,2.766)
    c.print('PL-5E',1.244,lang='zh',marks=[(.697,2),(1.68,3),(2.56,0)],plates=[.996,1.49,2.116])
c.export()

"""US air-to-air paint variants, from grey lacquer to the white early Phoenix."""
from finish import Paint, WHITE, IVORY, GREY, STEEL, BLACK, GRAPHITE, YELLOW, BROWN

c = Paint()
y,z = c.y,c.z
if c.key == 'aim120b':
    c.coat(GREY,GRAPHITE)
    c.bands((0,.47,IVORY),(1.614,1.667,YELLOW),(2.175,2.226,BROWN),(3.053,3.105,BROWN))
    c.fill(c.on('Wing','Tail') & (c.rad<.105),STEEL,.39,.53)
    c.seams(.47,.49,.89,1.37,1.75,2.235,2.88,3.31,3.586)
    c.print('AIM-120B',2.552,marks=[(.72,2),(1.49,0),(2.97,3)],plates=[1.10,2.78,3.20])
elif c.key == 'aim7m':
    c.coat('#bfc4c5','#636568')
    c.bands((0,.333,IVORY),(1.36,1.40,YELLOW),(2.50,2.55,BROWN))
    c.fill(c.body & (abs(z)<.012) & (y>.56) & (y<1.26),'#793d29')
    c.fill(c.on('Wing','Tail') & (y>2.) & (y<2.035),STEEL)
    c.seams(.335,.49,.92,1.5,2.06,2.8,3.13,3.53)
    c.print('AIM-7M',2.248,marks=[(1.63,0),(2.96,3)],plates=[.433,2.67,3.28])
elif c.key == 'aim9m':
    c.coat(GREY)
    c.bands((0,.60,'#424645'),(.60,.623,STEEL),(.86,.90,YELLOW),(1.02,1.055,BROWN))
    c.glass(.05)
    c.fill(c.on('Canard'),'#454949',.38,.42)
    c.seams(.15,.34,.60,.80,.98,1.82,2.265,2.79)
    c.print('AIM-9M',1.23,marks=[(.716,2),(1.96,0),(2.46,3)],plates=[1.44,2.135,2.64])
elif c.key == 'aim9x':
    c.coat(GREY)
    c.bands((0,.50,'#797f80'),(.50,.60,STEEL),(.74,.79,YELLOW),(2.06,2.10,BROWN))
    c.glass(.045,'#514836')
    c.seams(.118,.50,.60,.72,1.04,1.82,2.40,2.705,2.98)
    c.print('AIM-9X',1.23,marks=[(.931,2),(1.95,0),(2.565,3)],plates=[.19,1.54,2.31])
else:
    newer = c.key == 'aim54c'
    c.coat(GREY if newer else WHITE)
    c.bands((0,.885,IVORY),(.885,.902,BLACK),(1.50,1.56,YELLOW),
            (1.86,1.92,YELLOW if newer else BROWN),(2.42,2.47,BROWN))
    c.seams(.89,1.30,1.348,1.806,1.978,2.55,3.14,3.34,3.515,3.80)
    c.fill(c.body & (abs(z)<.036) & (((y>2.51)&(y<2.605)) | ((y>3.28)&(y<3.36))),GRAPHITE)
    c.print('AIM-54C' if newer else 'AIM-54A',1.108,height=.047,marks=[(2.208,2),(3.65,3)],plates=[2.88])
c.export()

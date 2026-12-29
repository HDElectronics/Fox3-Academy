"""Cyrillic lettering, satin white skins, charcoal panels and contrasting Alamo paddles."""
import numpy as np
from finish import Paint, WHITE, IVORY, GREY, STEEL, BLACK, GRAPHITE

c = Paint()
y,z,r = c.y,c.z,c.rad
c.coat(WHITE)
if c.key.startswith('r27'):
    short = c.key.endswith('t')
    s = -.30 if short else 0
    L = c.L
    if short:
        c.glass(.085,'#394248')
        c.bands((.104,.134,STEEL),(.134,.196,GREY))
    else:
        c.bands((0,.526,IVORY),(.526,.544,GRAPHITE))
    c.seams(.66+s,1.27+s,1.32+s,1.66+s,1.84+s,L-1.15,L-.81,L-.11)
    c.bands((1.835+s,1.858+s,STEEL),(L-.049,L,STEEL))
    # Four charcoal panels around the neck and a pale strip on the paddle leading edge.
    panel = (y>1.32+s)&(y<1.646+s)&(np.minimum(abs(c.x),abs(z))<.038)
    c.fill(panel & c.body,'#393a39',.39,.28)
    c.fill(c.on('Paddle'), '#434544' if not short else '#929899', .41,.38)
    c.fill(c.on('Paddle') & (y<1.735+s-.189*(r-.11)),IVORY)
    c.fill(c.on('Tail'), '#737473' if not short else '#b0b2ac',.39,.4)
    c.fill(c.on('Tail') & (y>L-.07),STEEL)
    name = {'r27r':'Р-27Р','r27er':'Р-27ЭР','r27t':'Р-27Т','r27et':'Р-27ЭТ'}[c.key]
    c.print(name,2.31+s,lang='ru',marks=[(.91+s,2),(L-1.32,3)],plates=[1.163+s,L-.485])
elif c.key == 'r73':
    c.glass(.05)
    c.bands((1.57,1.65,BLACK),(1.715,1.795,BLACK),(1.86,1.94,BLACK),(2.794,2.90,STEEL))
    c.seams(.24,.325,.55,.83,1.34,1.478,1.996,2.385,2.747)
    c.fill(c.on('Tab'),'#b4b6af')
    c.print('Р-73',1.045,lang='ru',marks=[(.69,3),(2.185,2)],plates=[1.238,2.516])
elif c.key == 'r60':
    c.glass(.034)
    c.bands((.043,.123,STEEL),(.124,.207,'#babbb3'),(1.10,1.15,BLACK),(2.031,2.095,STEEL))
    c.seams(.265,.36,.53,.96,1.32,1.56,2.015)
    c.print('Р-60',.672,lang='ru',marks=[(.866,3),(1.69,2)],plates=[1.243,1.87])
else:
    c.bands((0,.49,IVORY),(.49,.505,STEEL),(1.30,1.34,GRAPHITE),(3.458,3.6,STEEL))
    c.seams(.508,.57,.99,1.51,1.73,1.99,2.81,3.13,3.302,3.45)
    c.fill(c.on('Grid'),'#5f5f5d',.37,.48)
    c.fill(c.on('Grid') & (abs(c.N[:,1])>.91),'#a7a099',.36,.52)
    c.fill(c.on('Wing') & (r<.11),STEEL)
    c.print('Р-77',1.16,lang='ru',marks=[(.695,2),(1.84,3),(2.96,2)],plates=[.893,1.625,2.222,2.61])
c.export()

"""Carriage pod lettering, dark rubbed rims and a graphite Litening ball with two windows."""
import numpy as np
from finish import Paint, GREY, GRAPHITE, STEEL, BLACK, RED, YELLOW

c = Paint()
y,x,z,r = c.y,c.x,c.z,c.rad
if c.key=='apkws':
    c.coat('#b8bdb9')
    c.fill(c.on('Plate'),'#8f908a',.41,.46)
    c.fill(c.on('Cap'),'#6d6a50',.43,.24)
    c.fill(c.on('Cap') & (y<.006),'#938574',.36,.53)
    c.fill(c.on('Tube opening') & (y<.037),STEEL)
    c.bands((.029,.082,STEEL),(.082,.114,GREY),(.294,.325,'#858883'),(1.273,1.304,'#858883'),(1.49,1.55,STEEL))
    c.seams(.086,.291,.323,.531,.983,1.27,1.302,1.49)
    c.print('LAU-131',.687,height=.035,marks=[(.201,2),(.904,3),(1.418,0)],plates=[.421,1.118])
    c.fill(c.body & (z<0) & (abs(x)<.005) & (y>.116)&(y<1.488),GRAPHITE)
    c.export(labels=[f'Tube opening {i}' for i in range(7)])
else:
    c.coat('#858e96')
    c.bands((.18,.23,BLACK),(.23,.474,'#747d86'),(.478,.491,GRAPHITE),
            (1.60,1.709,BLACK),(1.709,1.86,'#788088'),(2.137,2.2,STEEL))
    c.fill(c.on('Ball'),'#6e7881',.38,.27)
    c.fill(c.on('Bezel'),'#858582',.31,.66)
    c.fill(c.on('Wide window'),'#214154',.09,.47)
    c.fill(c.on('Narrow window'),'#543d36',.095,.54)
    # Vary the tint diagonally across the two coated panes; keep the glint in the material.
    panes = c.on(mat='window')
    tint = np.clip((z[panes]+.076+.4*x[panes])/.123,0,1)
    c.col[panes] *= (.68+1.06*tint**2)[:,None]
    c.rough[panes] = .17-.09*tint
    c.fill(c.on('Window plate'),'#373a40',.51,.36)
    c.seams(.245,.446,.492,.86,1.24,1.584,1.722,1.865,2.136)
    c.print('LITENING',.681,height=.041,marks=[(1.056,2),(1.435,3)],plates=[.35,1.84])
    # Ribs in the recessed band; latches at the corners of each removable panel.
    angle = np.arctan2(z,x)
    c.fill(c.body & (y>1.606)&(y<1.70)&(np.cos(44*angle)>.36),STEEL,.36,.51)
    for at in (.93,1.145,1.334,1.51):
        mask = c.body & (abs(abs(z)-.11)<.018) & (abs(y-at)<.027)
        c.fill(mask,GRAPHITE)
        c.fill(mask & (abs(abs(z)-.11)<.012)&(abs(y-at)<.017),STEEL,.33,.54)
    c.fill(c.body & (y>.53)&(y<.603)&(abs(z+.091)<.024),RED)
    c.fill(c.body & (y>.535)&(y<.598)&(abs(z+.091)<.007),YELLOW)
    c.fill(c.on('Body back')&(r<.113),BLACK)
    c.fill(c.on('Body back')&(r<.113)&(np.cos(z*440)>.48),STEEL)
    c.export(soot=False)

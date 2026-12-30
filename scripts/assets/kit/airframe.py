"""Airframe fittings in the drawing frame. Positive span stations for either side."""
from math import pi, radians
import numpy as np
from shapes import ellipse, monotone
from flying import canopy, cockpit
from running import gear

SIDES = ((-1, 'port'), (1, 'starboard'))


def fuselage(m, sections, glass, bows, seats, recess, step=.20):
    """Round forebody with an inset tub. Sections: aft, half breadth, keel, crown,
    optional waist height and upper/lower roundness. recess: front, back, floor."""
    a, b, floor = recess
    table = np.array(glass)
    stations = []
    for section in sections:
        y, ring = ellipse(*section)
        if a <= y <= b:
            w, _, sill = monotone(table[:, 0], table[:, 1:], np.array([y]))[0]
            ring[:3] = [(0, floor), (.81*w, floor+.01), (w*.99, sill)]
        stations.append((y, ring))
    edge = [(a-.12, 0), (a, 1), (b, 1), (b+.12, 0)]
    m.body('Fuselage', stations, around=3, step=step, sharp={1: edge, 2: edge}, caps=('skin','skin'))
    canopy(m, glass, bows, steps=36)
    for y, z, scale in seats:
        cockpit(m, (0,y,z), scale)


def duct(m, s, sections, lean=0, skew=0, lip=.046, count=32, depth=1.2):
    """A swept intake with a rolled lip and a shaded recess. Stations are
    (aft, lateral centre, height centre, half width, half height, roundness).
    lean is the set-back at the bottom, skew the side offset at the top."""
    keys = np.array(sections)
    start = keys[0,0]
    angles = np.arange(count)*2*pi/count - pi/2
    def ring(y, row, inset=0, aft=0, sweep=1):
        x,z,w,h,p = row
        u,v = [np.sign(q)*abs(q)**p for q in (np.cos(angles), np.sin(angles))]
        return list(zip(s*(x+(w-inset)*u+skew*v*sweep), y+aft+lean*(1-v)*.5*sweep, z+(h-inset)*v))
    ys = np.linspace(start+.08,keys[-1,0],max(4,round((keys[-1,0]-start)/.23)))
    rolls = [(1,.14),(.95,.048),(.72,.009),(.44,0),(.13,.009),(0,.034)]
    rim = [ring(start,keys[0,1:],k*lip,d) for k,d in rolls]
    body = [ring(y,row,sweep=max(0,1-(y-start)/max(1.5,2*abs(lean))))
            for y,row in zip(ys,monotone(keys[:,0],keys[:,1:],ys))]
    m.grid('Intake',rim+body,True,outside='axis',angle=55,caps=(None,'steel'))
    inside = [rim[0],ring(start,keys[0,1:],lip*1.35,depth,.5)]
    m.grid('Recess',inside,True,'dark',60,False,outside='inward')
    m.cap('Shadow',inside[-1],'dark',(0,-1,0))


def flap_wing(m, s, side, wing, start, end, cut=.76, degrees=36, parent=None):
    """Cut the flap between two station indices and hinge it along its leading edge."""
    m.on = parent
    m.foil('Wing',wing,s,gap=.36,cut=(0,cut))
    for fixed in (wing[:start+1],wing[end:]):
        if len(fixed)>1:
            m.foil('Wing fixed',fixed,s,gap=.36,cut=(cut,1))
    def hinge(row):
        x, fore, aft, z, _ = row
        return np.array([s*x,fore+(aft-fore)*cut,z])
    a,b = hinge(wing[start]),hinge(wing[end])
    m.on = 'flap.'+side
    m.pivot(m.on,'flaps',a,b-a,radians(degrees),down=True,on=parent)
    m.foil('Wing flap',wing[start:end+1],s,gap=.36,cut=(cut+.002,1))
    m.on = None


def carrier(m, nose, hook):
    """Twin nose wheels, launch bar and striped hook, all carried by the game hinges."""
    y, belly, ground, radius = nose
    gear(m,'nose',(0,y-.20,belly+.10),(0,y,ground+radius),radius,.18,1.76,twins=True,
         brace=(0,y+.91,belly+.06),door=[(.29,y-.38,belly+.04),(.29,y+.52,belly+.04),
                                         (.37,y+.52,belly-.42),(.37,y-.38,belly-.42)])
    m.on = 'gear.nose'
    foot = ground+radius
    for s in (-1,1):
        m.rod('Fork',(s*.075,y-.07,foot+.39),(s*.038,y,foot),.044,mat='hub')
        m.rod('Bar',(s*.074,y-.07,foot+.27),(s*.052,y-.87,foot-.10),.03,mat='steel')
    m.rod('Bar end',(-.13,y-.87,foot-.10),(.13,y-.87,foot-.10),.035,mat='hub')
    m.tube('Landing light',[(y-.27, .089),(y-.10,.077)],14,'hub',caps=('chrome',None),z=foot+.62)
    y0,z0,y1,z1,angle = hook
    m.on = 'hook.arrestor'
    m.pivot(m.on,'hook',(0,y0,z0),(1,0,0),radians(angle))
    m.rod('Hook shaft',(0,y0,z0),(0,y1,z1),.063,.041,12,'hub')
    for s in (-1,1):
        m.rod('Hook fork',(s*.14,y0,z0+.09),(0,y0+.42,z0),.05,mat='hub')
    m.plate('Claw',[(0,y1-.15,z1+.04),(0,y1+.10,z1+.045),(0,y1+.15,z1-.10),
                    (0,y1-.06,z1-.11),(0,y1-.11,z1-.07),(0,y1,z1-.04)],.105,(1,0,0),'steel',.01)
    m.on = None

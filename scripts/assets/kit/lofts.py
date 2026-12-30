"""Exterior fittings shared by the painted airframes, in drawing coordinates."""
from math import cos, sin, tau
import numpy as np
from shapes import monotone
from flying import canopy, cockpit, oval

SIDES = ((-1, 'port'), (1, 'starboard'))


def shell(m, name, stations, side=1, n=28, step=.42, intake=0, caps=('skin','skin'), mat='skin'):
    """Offset loft: aft, lateral centre, z, radii, roundness, lower lip setback.
    Give a depth for a rounded intake rim and recessed dark interior instead of the fore cap.
    """
    def ring(y, x, z, w, h, power, lean, grow=0):
        def exp(a): return np.sign(a)*abs(a)**power
        return [(side*(x+(w+grow)*exp(cos(a))), y+lean*(1-exp(sin(a)))/2,
                 z+(h+grow)*exp(sin(a))) for a in np.arange(n)*tau/n-tau/4]
    ys = [a[0] for a in stations]
    at = [y for a,b in zip(ys,ys[1:]) for y in np.linspace(a,b,max(1,round((b-a)/step)), endpoint=False)] + ys[-1:]
    table = monotone(ys, [p[1:] for p in stations], np.array(at))
    rows = [ring(y,*v) for y,v in zip(at,table)]
    if intake:
        y, *v = stations[0]
        r = min(v[2:4])*.095
        lip = [ring(y+d*r,*v,grow=k*r) for d,k in [(2,-1.2),(.18,-1),(-.25,-.54),(-.18,-.2)]]
        rows = lip + rows
        throat = [lip[0], ring(y+intake,*v,grow=-r*1.6)]
        m.grid(name+' recess',throat,True,'dark',60,False,outside='inward')
        m.cap(name+' shadow', throat[-1], 'dark', (0,-1,0))
        caps = (None, caps[1])
    m.grid(name,rows,True,mat,angle=50,outside='axis',caps=caps)


def flight_deck(m, stations, bows, pilot, scale=1, ball=None):
    canopy(m, stations, bows, steps=33)
    cockpit(m, (0,*pilot), scale)
    if ball:
        x,y,z,r = ball
        oval(m,'Optical fairing',(x,y+r*.8,z-r*.38),(r*1.18,2*r,r*1.15),'skin',20)
        oval(m,'Optical ball',(x,y,z),(r,r,r),'visor',24,12)
        m.tube('Optical rim',[(y-.022,r*1.015),(y+.02,r*1.03)],24,'steel',x=x,z=z)


def tub(stations, y, floor, other):
    """First three knots of a half section: cockpit floor and the lip under the glass."""
    w,_,z = monotone([p[0] for p in stations], [p[1:] for p in stations], np.array([y]))[0]
    return y, [(0,floor),(.78*w,floor),(.98*w,z),*other]


def wing(m, side, word, stations, first, last, cut=.77, angle=.55, fold=None):
    """Continuous leading section, with the flap rotating about its swept hinge line.
    first and last index the two flap ends. A deck fold splits the outer panel at a station.
    """
    def part(rows, lo, hi, label):
        if len(rows)>1: m.foil('Wing '+label+' '+word,rows,side,cut=(lo,hi),gap=.38)
    if fold is None:
        part(stations,0,cut,'box')
    else:
        part(stations[:fold+1],0,cut,'box')
        part(stations[fold:],0,cut,'outer')
    part(stations[:first+1],cut,1,'root')
    part(stations[last:],cut,1,'aileron')
    def hinge(a):
        x,le,te,z,_ = a
        return np.array((side*x,le+(te-le)*cut,z))
    a,b = hinge(stations[first]),hinge(stations[last])
    m.on = 'flap.'+word
    m.pivot(m.on,'flaps',a,b-a,side*angle,down=True)
    part(stations[first:last+1],cut+.002,1,'flap')
    m.on = None


def blade(m, y, z, length, height, x=0):
    m.plate('Aerial',[(x,y,z),(x,y+.36*length,z+height),(x,y+.82*length,z+height),
                      (x,y+length,z)],.022,(1,0,0),bevel=.005)

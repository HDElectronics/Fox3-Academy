"""Reusable aircraft and store fittings. Model coordinates in metres: right, aft, up."""
from math import cos, sin, pi, tau
import numpy as np
from shapes import monotone


def fins(m, name, sections, thickness, *, angles=(45,135,225,315), centre=(0,0), mat='fin'):
    """sections = (radius, front station, aft station); angles in degrees from +x toward +z."""
    for i, a in enumerate(np.radians(angles)):
        d = np.array([cos(a), 0, sin(a)])
        n = np.array([-sin(a), 0, cos(a)])
        rows = []
        for j, (r, front, aft) in enumerate(sections):
            t = thickness*.5*(1-.45*j/(len(sections)-1))
            rows.append([tuple(r*d + [centre[0], front+f*(aft-front), centre[1]] + n*t*h)
                         for f,h in [(0,0),(.16,1),(.88,1),(1,0),(.88,-1),(.16,-1)]])
        m.grid(f'{name} {i}', rows, True, mat, 7, False, outside='centre')
        m.strip(f'{name} tip {i}', rows[-1], mat, tuple(d))


def pylon(m, x, fore, aft, top, bottom, width=.095, rail=0):
    length = aft - fore
    m.plate('Pylon', [(x,fore+.16*length,top), (x,fore,bottom+.03), (x,fore+.05*length,bottom),
                      (x,aft-.17*length,bottom), (x,aft,top)], width, (1,0,0), bevel=.014)
    if rail:
        m.box('Launcher', (x, (fore+aft)/2, bottom-.026), (width,rail,.08), bevel=.014)


def nozzle(m, x, z, start, end, radius, rim, petals=15):
    """Shingled metal and luminous opening. Return a rim tuple for save_model(nozzles=...)."""
    def pt(t, a, offset=0):
        r = radius + (rim-radius)*max(0, (t-.36)/.64) + offset
        return (x+r*cos(a), start+t*(end-start), z+r*sin(a))
    m.tube('Collar', [(start, radius), (start+.026, radius+.005), (start+.31*(end-start), radius)],
           petals*3, 'metal', x=x, z=z)
    for i in range(petals):
        def row(t, w, delta):
            return [pt(t,(i+j*w)*tau/petals, delta) for j in (-1,0,1)]
        m.grid('Petal', [row(.29,.42,.006), row(.4,.44,.012), row(.98,.43,.006), row(1,.43,0)],
               False, 'metal', 24, False, outside=lambda p: (p[0]-x,0,p[2]-z))
    m.tube('Petal joint', [(start+.29*(end-start),radius-.008), (start+.36*(end-start),radius-.008),
                            (end,rim-.012)], petals*3, 'steel', x=x,z=z, solid=False)
    m.tube('Hot rim', [(end-.13,rim*.91), (end,rim-.012)], petals*3, 'hot',
           caps=(None,'hot'), x=x,z=z, inward=True, solid=False)
    return x,end,z,rim-.012


def canopy(m, stations, bows, x=0, steps=28):
    """Stations: aft, half-width, arch height, sill height. Bows: aft, width, lean aft at crown."""
    def arch(y, lean=0, offset=0):
        angle = np.linspace(0, pi, 27)
        ys = y + lean*np.sin(angle)
        w,h,z = monotone([p[0] for p in stations], [p[1:] for p in stations], ys).T
        return list(zip(x+(w+offset)*np.cos(angle), ys, z+(h+offset)*np.sin(angle)))
    rows = [arch(y) for y in np.linspace(stations[0][0], stations[-1][0], steps)]
    outside = lambda p: (p[0]-x, 0, p[2]-stations[0][3])
    m.grid('Canopy glass', rows, False, 'glass', 80, False, outside=outside)
    for y,width,lean in bows:
        m.grid('Canopy bow', [arch(y+width*t, lean, d) for t,d in [(-.5,-.013),(-.5,.014),(.5,.014),(.5,-.013)]],
               False, 'skin', 40, False, outside=outside)
        m.grid('Bow seal', [arch(y+width*t,lean,-.013) for t in (-.5,.5)], False, 'pit', 50, False,
               outside=lambda p: tuple(-a for a in outside(p)))
    for side in (-1,1):
        sill = [row[0 if side>0 else -1] for row in rows]
        m.grid('Canopy sill', [[(u+side*dx,y,z+dz) for dx,dz in [(-.035,.029),(.02,.026),(.027,-.06),(-.06,-.11)]]
                               for u,y,z in sill], False, 'skin', 38, False, outside=lambda p: (side,0,.3))


def oval(m, name, centre, radii, mat, n=16, steps=9):
    rows = [[np.array(centre) + np.array(radii)*(sin(a)*cos(b),sin(a)*sin(b),cos(a))
             for b in np.arange(n)*tau/n] for a in np.linspace(.006, pi-.006, steps)]
    m.grid(name, rows, True, mat, 65, False, outside='centre')


def cockpit(m, head, scale=1):
    """One seat, pilot and coaming, positioned by helmet centre; repeat for tandem layouts."""
    def at(x,y,z): return np.array(head) + scale*np.array((x,y,z))
    def box(name, p, size, mat='pit', tilt=0):
        c,s = cos(tilt), sin(tilt)
        m.box(name, at(*p), np.array(size)*scale, mat, .015*scale, [[1,0,0],[0,c,s],[0,-s,c]])
    def blob(name, p, r, mat): oval(m, name, at(*p), np.array(r)*scale, mat)
    def rod(name, a,b,r,mat): m.rod(name,at(*a),at(*b),scale*r,seg=8,mat=mat)
    box('Seat', (0,.254,-.39), (.49,.18,.85), tilt=.28)
    box('Head box', (0,.298,.012), (.35,.23,.292), tilt=.28)
    box('Coaming', (0,-.71,-.368), (.59,.51,.21), tilt=-.16)
    box('Sight', (0,-.59,-.18), (.19,.028,.18), 'visor', .37)
    blob('Suit', (0,.017,-.32), (.236,.196,.304), 'suit')
    blob('Helmet', (0,0,0), (.153,.18,.158), 'helmet')
    blob('Visor', (0,-.116,.008), (.151,.11,.093), 'visor')
    blob('Mask', (0,-.171,-.105), (.078,.082,.084), 'suit')
    rod('Hose', (0,-.2,-.14), (.117,-.277,-.239), .028, 'pit')
    rod('Hose', (.117,-.277,-.239), (.19,-.15,-.33), .028, 'pit')
    for s in (-1,1):
        box('Seat rail', (s*.21,.26,-.26), (.055,.135,.59), tilt=.28)
        rod('Arm', (s*.184,0,-.228), (s*.253,-.211,-.49), .072, 'suit')
        rod('Strap', (s*.108,.04,-.09), (s*.134,-.178,-.41), .038, 'strap')
        box('Latch', (s*.13,-.172,-.341), (.082,.042,.055), 'metal')

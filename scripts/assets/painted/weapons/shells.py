"""Common exterior fittings; dimensions in metres, stations aft of the nose."""
import json
from math import cos, sin, radians, ceil, pi
from pathlib import Path
import numpy as np
from shapes import Model
from flying import fins

CROSS = (45, 135, 225, 315)


def taper(length, radius, fullness=1):
    return [(length*t, radius*(.033 + .967*(2*t-t*t)**fullness))
            for t in (0, .025, .08, .18, .32, .48, .65, .82, 1)]


def dome(length, radius):
    return [(length*u, radius*v) for u, v in [(0,.10),(.03,.27),(.13,.50),(.30,.72),(.53,.89),(.77,.975),(1,1)]]


def point(angle, distance, y, across=0):
    a = radians(angle)
    return distance*cos(a)-across*sin(a), y, distance*sin(a)+across*cos(a)


class Shell(Model):
    def __init__(self, key, length, diameter):
        super().__init__(key, length)
        self.r = diameter/2
        self.plan = dict(fins=[], rings=[])

    def radius(self, y):
        return float(np.interp(y, *zip(*self.profile)))

    def skin(self, profile, n=36, *, lip=True, front='skin', back='dark'):
        """Split long straight runs into charts without splitting the curves at either end."""
        self.profile = profile
        self.plan['profile'] = profile
        chunk = self.length*.31
        rows = [profile[0]]
        for (y0,r0),(y1,r1) in zip(profile, profile[1:]):
            count = ceil((y1-y0)/chunk)
            for i in range(1,count+1):
                y, r = y0+(y1-y0)*i/count, r0+(r1-r0)*i/count
                if y-rows[0][0] > chunk and len(rows)>1 and abs(r-r0)<.00001:
                    self.tube('Body', rows, n, caps=(front,None))
                    front, rows = None, [rows[-1]]
                rows.append((y,r))
        self.tube('Body', rows, n, caps=(front,None if lip else back))
        if lip:
            y,r = profile[-1]
            self.tube('Rim', [(y,r),(y,r*.84),(y-r*.055,r*.76),(y-r*.32,r*.70)], n,
                      'metal', inward=True, caps=(None,back), angle=25)

    def blades(self, name, outline, thick, mat='blade', angles=CROSS):
        fins(self, name, outline, thick, angles=angles, mat=mat)
        self.plan['fins'].append((name,outline,thick,angles))

    def hubs(self, at, radius, mat='metal', angles=CROSS):
        for a in angles:
            r = self.radius(at)
            self.rod('Fin socket', point(a,r*.93,at), point(a,r+radius*.46,at), radius, radius*.84, 12, mat)

    def rail(self, start, end, width, rise, angles=(270,), mat='skin'):
        ramp = min((end-start)*.23, 3*width)
        for a in angles:
            rows = []
            for y, k in [(start,0),(start+ramp,1),(end-ramp,1),(end,0)]:
                r = self.radius(y)
                rows.append([point(a, r+rise*h*k-r*.045*(1-h*k), y, width*t)
                             for t,h in [(-.5,0),(-.45,.7),(-.26,1),(.26,1),(.45,.7),(.5,0)]])
            self.grid('Spine',rows,True,mat,angle=30,outside='centre')

    def shoes(self, *stations, scale=1):
        for y in stations:
            r = self.radius(y)
            self.box('Foot', (0,y,r), (.042*scale,.096*scale,.018*scale), 'steel', .003*scale)
            self.box('Hanger', (0,y,r+.015*scale), (.027*scale,.068*scale,.022*scale), 'metal', .004*scale)

    def eyes(self, *stations):
        for y in stations:
            r = self.radius(y)
            self.box('Lug foot', (0,y,r-.002), (.039,.083,.023), 'steel', .004)
            rows = []
            for i in range(11):
                a = pi*i/10
                rows.append([(x,y+w*cos(a),r+.007+w*sin(a)) for x,w in [(-.009,.032),(.009,.032),(.009,.016),(-.009,.016)]])
            self.grid('Lug',rows,True,'metal',angle=32,outside='centre')

    def hoop(self, name, start, end, radius, width, mat='metal', n=32):
        self.tube(name,[(start,radius-width),(start,radius),(end,radius),(end,radius-width),(start,radius-width)],n,mat)
        self.plan['rings'].append((name,start,end,radius))

    def export(self, work):
        self.finish(work, texels=1024, margin=.0038, ao=704, ao_dist=min(.23,self.r*1.5), far=0, cull=False)
        Path(work,'outline.json').write_text(json.dumps(self.plan))

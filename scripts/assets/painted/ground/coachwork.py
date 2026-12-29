"""Ground art in metres. Record the large closed shapes for a separate far pass."""
import sys
import json
from math import sin, cos, tau
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
from shapes import Model
from running import wheel, tracks

SIDES = (-1, 1)
X, Y, Z = np.eye(3)


def rx(a):
    return np.array([X, [0, cos(a), -sin(a)], [0, sin(a), cos(a)]])


def rz(a):
    return np.array([[cos(a), -sin(a), 0], [sin(a), cos(a), 0], Z])


class Exterior(Model):
    def __init__(self, key, length):
        super().__init__(key, length)
        self.remote = []

    def turn(self, name, y, z, parent=None):
        self.pivot(name, 'turn', (0, y, z), Z, tau, on=parent)
        self.on = name

    def block(self, name, centre, size, mat='skin', bevel=.025, rot=None):
        self.box(name, centre, size, mat, bevel, rot)
        r = np.eye(3) if rot is None else rot
        self.remote.append(('solid', name, [[centre + r @ (np.array(size) * (x, y, z))
                            for x, y in [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]] for z in (-.5, .5)]))

    def round(self, name, a, b, r, end=None, mat='skin', seg=20, far=8):
        self.rod(name, a, b, r, end, seg, mat)
        if far:
            self.remote.append(('tube', name, a, b, r if end is None else (r+end)/2, far))

    def slab(self, name, profile, left, right, mat='skin', far=True):
        rings = [[(x, y, z) for y, z in profile] for x in (left, right)]
        self.grid(name, rings, True, mat, 18, outside='centre')
        for ring, s in zip(rings, SIDES):
            self.strip(name + ' side', ring, mat, s*X)
        if far:
            self.remote.append(('solid', name, rings))

    def shell(self, name, stations, mat='skin', far=True):
        """Transverse sections (aft, half beam at base, bottom, half beam at shoulder, shoulder, half roof, top)."""
        rings = [[(s*w, y, z) for s in SIDES for w, z in ([(a,b),(d,h),(e,t)][:: -s])]
                 for y, a, b, d, h, e, t in stations]
        self.grid(name, rings, True, mat, 16, outside='centre')
        self.strip(name+' nose', rings[0], mat, -Y)
        self.strip(name+' stern', rings[-1], mat, Y)
        if far:
            self.remote.append(('solid', name, rings))

    def pipe(self, pts, r=.018, mat='steel', name='Handrail'):
        for a, b in zip(pts, pts[1:]):
            self.rod(name, a, b, r, seg=6, mat=mat, caps=False)

    def grip(self, centre, along, offset, r=.015, mat='steel'):
        a, b = centre-along/2, centre+along/2
        self.pipe([a, a+offset, b+offset, b], r, mat)

    def hatch(self, x, y, z, r=.33):
        self.rod('Hatch gasket', (x,y,z-.032), (x,y,z+.02), r, seg=20, mat='rubber')
        self.rod('Hatch lid', (x,y,z+.014), (x,y,z+.063), r, r*.93, 20)
        self.grip((x,y-.42*r,z+.05), X*r*.63, Z*.064)
        self.box('Hinge', (x,y+.92*r,z+.045), (r*.75,.09,.08), 'olive', .014)

    def locker(self, x, y, z, w, d, h, mat='skin'):
        s = 1 if x > 0 else -1
        self.box('Bin', (x,y,z), (w,d,h), mat, .026)
        self.box('Bin lip', (x,y,z+h*.43), (w+.022,d+.024,.045), 'olive', .009)
        for k in SIDES:
            self.box('Clasp', (x+s*(w/2+.01),y+d*.34*k,z+h*.28), (.036,.056,.108), 'steel', .009)

    def vent(self, x, y, z, w, d, n=9):
        self.box('Vent well', (x,y,z), (w,d,.04), 'dark', .01)
        for i in range(n):
            self.box('Louvre', (x,y-d/2+(i+.5)*d/n,z+.027), (w-.035,d/n*.71,.027), 'olive', rot=rx(.35))
        for s in SIDES:
            self.box('Vent lip', (x+s*w*.5,y,z+.018), (.044,d+.03,.06))

    def lamps(self, x, y, z, rear=False, guards=True):
        for s in SIDES:
            p = np.array([x*s,y,z]); f = Y if rear else -Y
            self.rod('Lamp case', p-f*.12, p, .085, .106, 14, 'steel')
            self.rod('Lamp', p, p+f*.014, .087, .08, 14, 'red' if rear else 'lamp')
            self.rod('Marker', p+s*.155*X-f*.072, p+s*.155*X, .046, seg=10, mat='amber')
            if guards:
                for j in (-1,0,1):
                    q = p+j*.11*X
                    self.pipe([q-f*.1-.115*Z, q+f*.053-.105*Z, q+f*.053+.108*Z, q-f*.105+.115*Z], .011)
                self.pipe([p-.125*X+f*.055, p+.125*X+f*.055], .011)

    def tow(self, x, y, z, rear=False):
        for s in SIDES:
            p = np.array([x*s,y,z]); f = Y if rear else -Y
            self.box('Clevis', p, (.16,.16,.14), 'olive', .018)
            self.pipe([p+.046*X, p+.057*X+f*.115, p+f*.153-.022*Z,
                       p-.057*X+f*.115, p-.046*X], .024, 'steel', 'Shackle')

    def tyres(self, x, stations, r, w, cleats=26):
        for y in stations:
            self.rod('Axle', (-x,y,r), (x,y,r), .105, seg=10, mat='steel')
            self.box('Axle case', (0,y,r), (.47,.4,.37), 'steel', .08)
            for s in SIDES:
                p = np.array([s*x,y,r]); face = p + s*w*.5*X
                wheel(self, p, r, w, rim='olive', segments=24)
                self.remote.append(('tube','Tyre',p-X*w/2,p+X*w/2,r,14))
                self.remote.append(('tube','Hub',face-s*.02*X,face+s*.02*X,r*.53,10))
                self.rod('Hub cap', face-s*w*.2*X, face+s*.043*X, r*.226, r*.195, 14)
                for a in np.arange(8)*tau/8:
                    centre = face + r*.32*(Y*cos(a)+Z*sin(a)) - s*w*.16*X
                    self.share, self.slot = 'nut', 0
                    self.box('Stud', centre, (w*.14,.04,.04), 'steel')
                for a in np.arange(cleats)*tau/cleats:
                    for k in SIDES:
                        self.share, self.slot = 'block', 0
                        q = p + rx(a) @ [w*.19*k,0,r-.012]
                        self.box('Tread lug', q, (w*.52, r*.12, .045), 'rubber', rot=rx(a) @ rz(k*.49))
                self.share = None

    def build(self):
        folder = Path(sys.argv[sys.argv.index('--')+2])
        preview = 'preview' in sys.argv
        (folder/'distant.json').write_text(json.dumps(self.remote, default=lambda v: v.tolist()))
        self.finish(folder, texels=2048, margin=.00215, ao=768 if preview else 2048,
                    ao_dist=1.35, ground=True, cull=False, far=0)

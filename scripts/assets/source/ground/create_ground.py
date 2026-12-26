"""Original vehicles and structures for Fox3's ranges and SAM sites, recognition-level exteriors only.
blender --background --threads 2 --python create_ground.py -- --out REVIEW [--only tank sa11 ...]

Triangles go to the hull and the turret. Tracks are one ridged band and tyres one ring each, with the links and the
tread painted in, because these models are mostly seen from kilometres away. Frame and helpers: ../aircraft/jetkit.py
(x right, y metres aft of the front, z up); everything stands on z = 0.
"""
import math
import sys
from contextlib import contextmanager
from math import cos, pi, sin
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'aircraft'))
from jetkit import Jet, blobs, mix, output_folder, sec, smooth  # noqa: E402

GENERIC = 'Explicitly generic game target; not a named real vehicle.'
COMMON = 'Exterior proportions and details are artist approximations from photographs and published overall sizes; no internals, no engineering data.'
STILL = 'No moving wheels, tracks, turret or radar; no damage state.'
OLIVE = (.185, .225, .140)


def olive(kind, p, n):
    x, y, z = p
    c = mix((1, 1, 1), (.52, .60, .52), smooth(-.06, .06, blobs(p, 2.1, 1.1)))
    c = mix(c, (.88, .80, .62), smooth(-.05, .05, blobs(p, 5.3, 1.3) - .32))
    # Road dust near the ground, sun-worn top faces.
    c = mix(c, (1, .94, .80), .30 * smooth(.9, .1, z) * smooth(.75, .2, abs(n[2])))
    return mix(c, (1, 1, 1), .18 * smooth(.5, 1, n[2]))


class Vehicle(Jet):
    def __init__(self, key, name, length, width, caveats, references=()):
        super().__init__(key, name, length, width, OLIVE, olive, list(references), caveats + [COMMON, STILL])
        self.ground, self.riders, self.carrier = True, [], None
        self.material('rubber', 'rubber dark', (.060, .058, .054), 0, .9)
        self.material('glass', 'smoked glass', (.035, .05, .06), .3, .15)
        self.material('steel', 'dark exterior metal', (.11, .11, .105), .5, .5)

    @contextmanager
    def turns(self, name, at):
        """Everything made inside turns about the vertical through `at`, on an empty the app finds by its name (drive
        'turn', a full circle of travel). One turning part may carry another: an antenna on a turret."""
        self.pivot(name, 'turn', at, (0, 0, 1), 2 * pi, on=self.carrier)
        before, self.carrier = self.carrier, name
        yield
        self.carrier = before

    def mesh(self, *args, **kw):
        ob = super().mesh(*args, **kw)
        if self.carrier:
            self.riders.append((ob, self.carrier))
        return ob

    def paint(self):
        # Turning parts are measured, shaded and shade the hull like the rest: they hang on their pivots only after the paint.
        super().paint()
        for ob, name in self.riders:
            ob['pivot'] = name

    def tone(self, kind, p, n, i):
        if kind == 'link':
            return (1, 1, 1) if i // 4 % 2 else (.48, .45, .42)
        if kind == 'tread':
            return (.95, .92, .86) if i % 2 else (.50, .48, .46)
        if kind == 'plain':
            return (1, 1, 1)
        if kind == 'rib':
            return (1, 1, 1) if i // 3 % 2 else (.72, .73, .74)
        if kind == 'ribs':
            return tuple(c * (1 if (i - 4) // 4 % 4 in (1, 2) else .70) for c in super().tone('skin', p, n, i))
        if kind == 'wall':
            # Weathered concrete: broad stains, darker toward the ground.
            k = .90 + .10 * blobs(p, 3.1, 2.4) + .05 * blobs(p, 7.0, .6)
            return tuple(c * k for c in mix((.80, .77, .70), (1, .99, .96), smooth(0, 2.2, p[2])))
        return super().tone(kind, p, n, i)

    def hull(self, name, stations, mat='paint', tone='skin'):
        """A plated body: stations (y, [(x, z) ...]) list one side from bottom to top; the other side mirrors it."""
        rings = [[(x, y, z) for x, z in side] + [(-x, y, z) for x, z in reversed(side)] for y, side in stations]
        n = len(rings[0])
        faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]
        faces += [tuple(range(n)), tuple((len(rings) - 1) * n + j for j in range(n))]
        return self.mesh(name, [p for r in rings for p in r], faces, mat, tone)

    def block(self, name, x, y, z, w, l, h, mat='paint', tone='skin', slope=0.0):
        """A box by its centre; slope pulls the top edges in by that many metres."""
        a, b, c = w / 2, l / 2, h / 2
        return self.hull_free(name, [(x + sx * (a - (slope if sz > 0 else 0)), y + sy * (b - (slope if sz > 0 else 0)), z + sz * c)
                                     for sz in (-1, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], mat, tone)

    def hull_free(self, name, v, mat, tone):
        return self.mesh(name, v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, tone)

    def lathe(self, name, centre, rows, seg=18, mat='paint', tone='skin', axis='x'):
        """A turned shape about an axis: rows (offset along it, radius)."""
        verts = []
        for off, r in rows:
            for j in range(seg):
                a, b = r * cos(2 * pi * j / seg), r * sin(2 * pi * j / seg)
                d = {'x': (off, a, b), 'y': (a, off, b), 'z': (a, b, off)}[axis]
                verts.append(tuple(c + e for c, e in zip(centre, d)))
        m = len(rows)
        faces = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(m - 1) for j in range(seg)]
        faces += [tuple(range(seg)), tuple((m - 1) * seg + j for j in range(seg))]
        return self.mesh(name, verts, faces, mat, tone)

    def wheel(self, x, y, r, w, seg=20):
        s = math.copysign(1, x)
        self.lathe('Tyre', (x, y, r), [(-.5 * w, .70 * r), (-.5 * w, .88 * r), (-.36 * w, r), (.36 * w, r), (.5 * w, .88 * r), (.5 * w, .70 * r)], seg, 'rubber', 'tread')
        self.lathe('Rim', (x, y, r), [(s * .30 * w, .60 * r), (s * .53 * w, .60 * r), (s * .53 * w, .50 * r), (s * .34 * w, .40 * r), (s * .34 * w, .22 * r), (s * .56 * w, .20 * r), (s * .56 * w, .06 * r)], round(seg * .7))

    def track(self, x, w, front, rear, wheels, r, seg=13, first=0):
        """One track: front / rear are (y, z, radius) of the end wheels, wheels the road wheel positions, r their radius.
        first=1 leaves out the lip on the hidden inner face of the wheels."""
        s = math.copysign(1, x)
        (fy, fz, fr), (ry, rz, rr) = front, rear
        path = [(fy + fr * cos(a), fz + fr * sin(a)) for a in [pi / 2 + k * pi / 7 for k in range(0, 6)]]        # over the front, down
        path += [(wheels[0] - r * .25, 0), (wheels[-1] + r * .25, 0)]
        path += [(ry + rr * cos(a), rz + rr * sin(a)) for a in [-pi / 2 + pi * 2 / 7 + k * pi / 7 for k in range(0, 6)]]
        # Even links along the closed path; every second one stands proud.
        legs = [(Vector(a), Vector(b)) for a, b in zip(path, path[1:] + path[:1])]
        total = sum((b - a).length for a, b in legs)
        links = 2 * round(total / .42)
        points, step, run = [], total / links, 0.0
        for a, b in legs:
            size = (b - a).length
            while run < size - 1e-9:
                points.append(a + (b - a) * run / size)
                run += step
            run -= size
        links = len(points)
        mid = Vector((sum(p[0] for p in points) / links, sum(p[1] for p in points) / links))
        verts = []
        for i, p in enumerate(points):
            d = (points[(i + 1) % links] - points[i - 1]).normalized()
            out = Vector((d[1], -d[0]))
            if out.dot(p - mid) < 0:
                out = -out
            outer, inner = p + out * (.0 if i % 2 else -.028), p - out * .085
            for px, q in ((-w / 2, outer), (w / 2, outer), (w / 2, inner), (-w / 2, inner)):
                verts.append((x + px, q[0], max(0, q[1])))
        faces = [(i * 4 + k, i * 4 + (k + 1) % 4, (i + 1) % links * 4 + (k + 1) % 4, (i + 1) % links * 4 + k) for i in range(links) for k in range(4)]
        self.mesh('Track', verts, faces, 'rubber', 'link')
        dish = lambda y, z, q, m=13: self.lathe('Road wheel', (x, y, z), ([(-.42 * w, q * .6), (-.42 * w, q), (.44 * w, q), (.44 * w, q * .84), (s * .44 * w if s > 0 else .44 * w, q * .84), (.36 * w, q * .74), (.36 * w, q * .30), (.50 * w, q * .24), (.50 * w, q * .05)] if s > 0
                                               else [(.42 * w, q * .6), (.42 * w, q), (-.44 * w, q), (-.44 * w, q * .84), (-.36 * w, q * .74), (-.36 * w, q * .30), (-.50 * w, q * .24), (-.50 * w, q * .05)])[first:], m)
        for y in wheels:
            dish(y, r + .06, r, seg)
        dish(fy, fz, fr - .09, seg - 1)
        dish(ry, rz, rr - .09, seg - 1)

    def hatch(self, x, y, z, r=.29):
        self.lathe('Hatch', (x, y, z), [(-.05, r * 1.08), (.05, r * 1.08), (.05, r * .94), (.09, r * .80), (.09, .01)], 14, axis='z')

    def lamp(self, x, y, z):
        self.block('Lamp', x, y, z, .20, .14, .17, tone='frame')
        self.block('Lamp glass', x, y - .075, z, .14, .02, .11, 'glass', '')


def tank(v):
    """A low modern tank: round flat turret with armour blocks on its face, long gun, fuel drums on the tail."""
    y0 = 2.55   # the gun reaches this far ahead of the hull
    side = lambda y, zb, zt, w: (y0 + y, [(1.0, zb), (1.05, zb + .1), (w, zt - .18), (w, zt)])
    v.hull('Hull', [side(.10, .72, .98, 1.05), side(.75, .42, 1.12, 1.2), side(1.75, .40, 1.36, 1.25), side(5.6, .40, 1.36, 1.25), side(6.75, .52, 1.30, 1.25), side(6.9, .85, 1.22, 1.2)])
    v.block('Lower hull', 0, y0 + 3.5, .72, 2.1, 6.3, .66, 'steel', 'plain')
    for s in (-1, 1):
        v.track(s * 1.47, .58, (y0 + .52, .74, .36), (y0 + 6.42, .78, .40), [y0 + 1.25 + k * .92 for k in range(6)], .375)
        v.hull_free('Fender', [(s * a, y0 + b, c) for c in (1.14, 1.24) for a, b in ((1.05, .35), (1.80, .35), (1.80, 6.85), (1.05, 6.85))], 'paint', 'skin')
        v.hull_free('Mudguard', [(s * a, y0 + b, c) for a, b, c in ((1.12, .05, .92), (1.78, .05, .92), (1.78, .38, 1.14), (1.12, .38, 1.14), (1.12, .05, .97), (1.78, .05, .97), (1.78, .38, 1.24), (1.12, .38, 1.24))], 'paint', 'skin')
        for k in range(4):
            v.block('Skirt', s * 1.795, y0 + 1.35 + k * 1.42, 1.0, .04, 1.36, .44)
        v.block('Fender bin', s * 1.48, y0 + 3.0, 1.35, .56, 1.7, .24, slope=.03)
        v.block('Fender tank', s * 1.48, y0 + 5.2, 1.34, .56, 2.1, .22, slope=.05)
        v.lamp(s * .80, y0 + .92, 1.24)
        v.lathe('Fuel drum', (s * .72, y0 + 7.0, 1.33), [(-.62, .20), (-.60, .26), (.60, .26), (.62, .20)], 14)
    c = y0 + 3.05
    v.lathe('Turret ring', (0, c, 1.30), [(0, 1.12), (.12, 1.12)], 24, axis='z', tone='frame')
    levels = [(1.36, 1.14, 1.20, .0), (1.46, 1.32, 1.42, -.03), (1.68, 1.36, 1.46, -.02), (1.92, 1.16, 1.24, .10), (2.10, .80, .86, .16), (2.16, .40, .42, .18)]
    seg, verts = 24, []
    for z, a, b, off in levels:
        for j in range(seg):
            t = 2 * pi * j / seg
            verts.append((a * math.copysign(abs(sin(t)) ** .92, sin(t)), c + off - b * math.copysign(abs(cos(t)) ** .92, cos(t)), z))
    m = len(levels)
    v.mesh('Turret', verts, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(m - 1) for j in range(seg)] + [tuple(range(seg)), tuple((m - 1) * seg + j for j in range(seg))])
    for k in range(-4, 5):
        if k == 0:
            continue
        a = k * .27
        ax, ay = sin(a), -cos(a)
        at = lambda d, t, z: (ax * d + ay * -t, c + ay * d + ax * t, z)
        v.hull_free('Armour block', [at(1.30, -.17, 1.44), at(1.30, .17, 1.44), at(1.60, .17, 1.52), at(1.60, -.17, 1.52), at(1.20, -.17, 1.86), at(1.20, .17, 1.86), at(1.48, .17, 1.78), at(1.48, -.17, 1.78)], 'paint', 'skin')
    v.block('Mantlet', 0, c - 1.42, 1.72, .46, .42, .38, tone='frame', slope=.05)
    gun = lambda y, r: (y - (c - 1.4), r)
    v.lathe('Gun', (0, c - 1.4, 1.72), [gun(c - 1.4, .125), gun(2.0, .115), gun(1.98, .155), gun(1.25, .155), gun(1.22, .105), gun(.04, .085), gun(0, .085), gun(0, .055), gun(.20, .05)], 14, axis='y')
    v.hatch(-.50, c + .15, 2.08)
    v.lathe('Cupola', (.48, c + .20, 2.02), [(-.1, .40), (.14, .38), (.16, .30), (.24, .27), (.24, .01)], 16, axis='z')
    v.tube('Roof gun', [(.48, c - .15, 2.40), (.48, c - 1.05, 2.42)], .035, 'steel', 'plain', 6)
    v.block('Roof gun mount', .48, c + .02, 2.36, .16, .50, .16, 'steel', 'plain')
    v.block('Sight', -.32, c - .72, 2.10, .30, .34, .20, tone='frame')
    v.block('Infrared lamp', -.55, c - 1.52, 1.82, .26, .16, .26, 'steel', 'plain')
    v.block('Turret bin', 0, c + 1.52, 1.72, 1.7, .46, .36, slope=.05)
    for s in (-1, 1):
        for k in range(4):
            v.tube('Smoke tube', [(s * (.98 + k * .10), c - .72 + k * .20, 1.86), (s * (1.10 + k * .11), c - .98 + k * .18, 2.00)], .045, 'steel', 'plain', 6)
    v.tube('Aerial', [(-.75, c + .95, 1.95), (-.75, c + 1.0, 2.9)], .012, 'steel', 'plain', 5)
    v.tube('Log', [(-1.15, y0 + 6.98, .98), (1.15, y0 + 6.98, .98)], .10, 'steel', (.9, .75, .55), 8)
    for k in range(4):
        v.block('Engine grille', 0, y0 + 5.5 + k * .24, 1.37, 1.7, .13, .04, 'steel', 'plain')


def apc(v):
    """An eight-wheeled carrier with a boat hull, side doors between the axles and a small cone turret."""
    side = lambda y, zb, zm, zt, wb, wm, wt: (y, [(wb, zb), (wm, zm), (wm, zm + .12), (wt, zt)])
    v.hull('Hull', [side(0, .92, 1.02, 1.30, .85, .95, .85), side(.85, .58, 1.06, 1.62, .85, 1.22, .98), side(1.30, .52, 1.10, 1.98, .85, 1.42, 1.0), side(5.9, .52, 1.10, 1.98, .85, 1.42, 1.0),
                    side(7.1, .60, 1.10, 1.82, .85, 1.38, .95), side(7.5, .95, 1.12, 1.45, .8, 1.25, .9)])
    for s in (-1, 1):
        for y in (1.42, 2.72, 4.92, 6.20):
            v.wheel(s * 1.24, y, .57, .36)
        v.hull_free('Wheel arch', [(s * a, b, c) for c in (1.16, 1.24) for a, b in ((1.05, .9), (1.45, .9), (1.45, 6.85), (1.05, 6.85))], 'paint', 'frame')
        v.block('Window', s * .42, 1.12, 1.82, .56, .05, .22, 'glass', '')
        v.hull_free('Window shield', [(s * (.42 + a), b, c) for a, b, c in ((-.33, .98, 2.0), (.33, .98, 2.0), (.33, 1.26, 2.02), (-.33, 1.26, 2.02), (-.33, .98, 2.03), (.33, .98, 2.03), (.33, 1.26, 2.05), (-.33, 1.26, 2.05))], 'paint', 'frame')
        v.hull_free('Side door', [(s * a, b, c) for a, b, c in ((1.445, 3.55, 1.15), (1.445, 4.15, 1.15), (1.055, 4.15, 1.95), (1.055, 3.55, 1.95), (1.465, 3.55, 1.17), (1.465, 4.15, 1.17), (1.075, 4.15, 1.97), (1.075, 3.55, 1.97))], 'paint', 'frame')
        v.tube('Exhaust', [(s * 1.25, 6.0, 1.62), (s * 1.25, 7.2, 1.55)], .12, 'steel', 'plain', 10)
        v.lamp(s * .72, .22, 1.36)
        for k in range(3):
            v.block('Vision block', s * 1.10, 2.35 + k * .42, 1.86, .06, .20, .10, 'glass', '')
    v.lathe('Turret', (0, 2.95, 1.98), [(-.05, .78), (.06, .76), (.42, .46), (.46, .40), (.46, .01)], 18, axis='z')
    v.tube('Turret gun', [(0, 2.45, 2.24), (0, 1.05, 2.30)], .045, 'steel', 'plain', 8)
    v.block('Turret sight', .30, 2.68, 2.40, .18, .22, .22, tone='frame')
    for s in (-1, 1):
        v.hatch(s * .45, 1.65, 1.99, .24)
        v.hatch(s * .45, 4.75, 1.99, .30)
    for k in range(3):
        v.block('Engine grille', 0, 6.0 + k * .28, 1.955 - k * .035, 1.3, .16, .04, 'steel', 'plain')
    v.block('Trim board', 0, .42, 1.36, 1.5, .5, .05, tone='frame')
    v.tube('Aerial', [(-.8, 5.6, 1.95), (-.8, 5.7, 3.15)], .012, 'steel', 'plain', 5)


def truck_front(v, wide=2.42):
    """Bonnet, cab, bumper and front wheels of a military lorry."""
    a = wide / 2
    v.hull('Bonnet', [(.32, [(.50, .95), (.56, 1.45), (.44, 1.66)]), (.85, [(.58, .92), (.66, 1.52), (.52, 1.76)]), (1.95, [(.70, .9), (.80, 1.60), (.64, 1.86)])])
    v.hull('Cab', [(1.85, [(.95, .95), (1.08, 1.70), (.98, 1.78)]), (2.08, [(1.02, .92), (1.12, 1.80), (.95, 2.52)]), (2.35, [(1.05, .9), (1.13, 1.82), (.96, 2.62)]), (3.42, [(1.05, .9), (1.13, 1.82), (.98, 2.60)]), (3.50, [(1.0, .95), (1.08, 1.8), (.94, 2.52)])])
    for s in (-1, 1):
        v.hull_free('Windscreen', [(s * p, q, r) for p, q, r in ((.05, 1.865, 1.84), (.92, 1.875, 1.84), (.84, 2.045, 2.44), (.05, 2.035, 2.44), (.05, 1.90, 1.84), (.92, 1.91, 1.84), (.84, 2.08, 2.44), (.05, 2.07, 2.44))], 'glass', '')
        v.hull_free('Side window', [(s * p, q, r) for p, q, r in ((1.135, 2.25, 1.88), (1.135, 3.05, 1.88), (1.010, 3.05, 2.42), (1.030, 2.42, 2.42), (1.115, 2.25, 1.88), (1.115, 3.05, 1.88), (.990, 3.05, 2.42), (1.010, 2.42, 2.42))], 'glass', '')
        v.slab('Wing', [(s * .98, .62, 1.10), (s * .98, .98, 1.32), (s * .98, 1.72, 1.32), (s * .98, 2.10, 1.02), (s * .98, 1.98, 1.02), (s * .98, 1.66, 1.24), (s * .98, 1.02, 1.24), (s * .98, .70, 1.04)], .50)
        v.wheel(s * 1.0, 1.35, .60, .36)
        v.lamp(s * .84, .50, 1.22)
        v.tube('Mirror arm', [(s * 1.08, 2.05, 1.95), (s * 1.34, 1.92, 2.05)], .018, 'steel', 'plain', 5)
        v.block('Mirror', s * 1.36, 1.92, 2.10, .16, .05, .34, 'steel', 'plain')
        v.block('Step', s * .98, 2.65, .80, .34, .70, .22, 'steel', 'plain')
    v.block('Grille', 0, .315, 1.28, .84, .05, .56, 'steel', 'plain')
    for k in range(5):
        v.block('Grille bar', -.32 + k * .16, .285, 1.28, .05, .03, .54)
    v.block('Bumper', 0, .13, .86, wide - .1, .22, .24, 'steel', 'plain')
    for s in (-1, 1):
        v.block('Bumper bracket', s * .42, .45, .84, .14, .60, .16, 'steel', 'plain')


def truck(v):
    """A three-axle military lorry with a long bonnet and a canvas-covered bed."""
    truck_front(v)
    v.block('Frame', 0, 4.3, .84, .95, 7.0, .24, 'steel', 'plain')
    v.block('Bed floor', 0, 5.8, 1.22, 2.42, 4.4, .16)
    for s in (-1, 1):
        v.block('Sideboard', s * 1.20, 5.8, 1.58, .06, 4.4, .58)
        for k in range(5):
            v.block('Board rib', s * 1.245, 3.85 + k * .97, 1.58, .05, .08, .60, tone='frame')
        for y in (5.05, 6.45):
            v.wheel(s * 1.0, y, .60, .36)
        v.block('Rear guard', s * 1.0, 5.75, 1.24, .42, 2.5, .05, tone='frame')
    v.block('Tailgate', 0, 8.0, 1.58, 2.40, .06, .58)
    arch = lambda y, sag: (y, [(1.19, 1.62), (1.17, 2.30 - sag), (.92, 2.72 - sag), (.45, 2.92 - sag)])
    rows = []
    for k in range(9):
        rows.append(arch(3.68 + k * .5375, 0 if k % 2 == 0 else .045))
    v.hull('Canvas', rows, 'canvas', 'canvas')
    v.lathe('Fuel tank', (.92, 3.95, .82), [(-.42, .24), (-.40, .28), (.40, .28), (.42, .24)], 14, axis='y')
    v.lathe('Spare wheel', (-.35, 3.60, 1.62), [(-.14, .42), (-.14, .54), (.14, .54), (.14, .42)], 18, 'rubber', 'tread', axis='y')


def tracked_carrier(v, length, w, deck, wheels=6, front=0.0, slope=1.1):
    """A low tracked chassis with a sloped nose, shared by the tracked air-defence vehicles."""
    a, y1 = w / 2, front + length
    side = lambda y, zb, zm, zt, wt: (y, [(a - .62, zb), (a - .60, zm), (wt, zm + .06), (wt - .04, zt)])
    v.hull('Hull', [side(front, .72, .92, 1.02, a - .10), side(front + .45, .46, .95, 1.22, a - .06), side(front + slope, .42, 1.0, deck, a - .04), side(y1 - .5, .42, 1.0, deck, a - .04), side(y1, .66, .98, deck - .14, a - .08)])
    r = .33
    gap = (length - 2.0) / (wheels - 1)
    for s in (-1, 1):
        v.track(s * (a - .24), .42, (front + .50, .70, .31), (y1 - .48, .70, .31), [front + 1.02 + k * gap for k in range(wheels)], r)
        v.lamp(s * (a - .45), front + .30, 1.24)


def aaa(v):
    """A tracked four-gun vehicle: wide flat turret, guns in two pairs, radar dish at the turret's back."""
    tracked_carrier(v, 6.5, 3.12, 1.50)
    v.hull('Turret', [(1.65, [(.42, 1.50), (.62, 1.72), (.55, 2.05)]), (2.05, [(1.18, 1.50), (1.32, 1.80), (1.10, 2.24)]), (4.6, [(1.30, 1.50), (1.38, 1.80), (1.12, 2.30)]), (5.35, [(1.05, 1.50), (1.15, 1.78), (.92, 2.16)])])
    v.lathe('Turret ring', (0, 3.4, 1.46), [(0, 1.25), (.10, 1.25)], 24, axis='z', tone='frame')
    v.block('Gun cradle', 0, 1.75, 1.98, .86, .75, .48, 'steel', 'plain', slope=.06)
    for x in (-.30, -.12, .12, .30):
        for up in (0, .26):
            if up and abs(x) < .2:
                continue
            a, b = Vector((x, 1.55, 2.0 + up)), Vector((x, .10, 2.62 + up))
            v.tube('Barrel', [tuple(a), tuple(a.lerp(b, .62))], .050, 'steel', 'plain', 8)
            v.tube('Barrel end', [tuple(a.lerp(b, .58)), tuple(b)], .028, 'steel', 'plain', 6)
    v.lathe('Radar mount', (0, 4.55, 2.26), [(0, .34), (.18, .30), (.30, .14), (.48, .12)], 14, axis='z', tone='frame')
    v.block('Radar yoke', 0, 4.58, 2.86, .74, .16, .22, tone='frame')
    v.lathe('Radar dish', (0, 4.52, 3.05), [(-.30, .52), (-.27, .54), (.02, .30), (.16, .12)], 20, axis='y')
    v.lathe('Radar horn', (0, 4.52, 3.05), [(-.46, .05), (-.20, .05)], 8, 'steel', 'plain', axis='y')
    v.hatch(-.65, 3.3, 2.28, .30)
    v.hatch(.62, 3.7, 2.28, .26)
    for s in (-1, 1):
        v.block('Side panel', s * 1.42, 3.3, 1.78, .06, 1.9, .26, tone='frame')


def sa15(v):
    """A tracked short-range system: tall turret box, square tracking array on its face, bar-shaped search radar on top."""
    tracked_carrier(v, 7.5, 3.30, 1.55, 7, slope=1.35)
    v.lathe('Turret ring', (0, 4.0, 1.50), [(0, 1.32), (.14, 1.32)], 24, axis='z', tone='frame')
    with v.turns('turret', (0, 4.0, 1.62)):
        v.hull('Turret', [(2.45, [(1.02, 1.64), (1.12, 1.95), (1.02, 3.10)]), (2.75, [(1.22, 1.64), (1.30, 1.90), (1.18, 3.24)]), (5.0, [(1.22, 1.64), (1.30, 1.90), (1.18, 3.24)]), (5.6, [(1.05, 1.64), (1.15, 1.95), (1.0, 3.05)])])
        v.lathe('Tracking array', (0, 2.42, 2.52), [(-.16, .60), (-.14, .68), (.06, .72)], 24, 'radome', 'plain', axis='y')
        v.block('Array frame', 0, 2.44, 2.50, 1.66, .12, 1.36, tone='frame')
        v.block('Camera', .84, 2.45, 3.32, .34, .46, .30, tone='frame', slope=.03)
        for s in (-1, 1):
            v.block('Turret pack', s * 1.34, 3.9, 2.45, .18, 1.9, .95, slope=.03)
            for y in (3.35, 4.25):
                v.block('Launch cover', s * .48, y, 3.255, .84, .80, .05, tone='frame')
        with v.turns('search', (0, 5.05, 3.2)):
            v.lathe('Search mast', (0, 5.05, 3.2), [(0, .30), (.22, .24), (.42, .16)], 14, axis='z', tone='frame')
            v.hull_free('Search radar', [(x, y, z) for x, y, z in ((-1.42, 5.18, 3.66), (1.42, 5.18, 3.66), (1.42, 5.30, 3.60), (-1.42, 5.30, 3.60), (-1.30, 4.94, 4.24), (1.30, 4.94, 4.24), (1.30, 5.08, 4.28), (-1.30, 5.08, 4.28))], 'radome', 'plain')
            for x in (-.95, -.32, .32, .95):
                v.tube('Search strut', [(x * .4, 5.12, 3.56), (x, 5.22, 3.95)], .03, 'steel', 'plain', 5)
    for s in (-1, 1):
        v.hatch(s * .72, 1.55, 1.57, .27)


def sa11(v):
    """A tracked launcher whose turret nose is the radar: round radome in front, four long missiles on rails above it."""
    tracked_carrier(v, 9.3, 3.25, 1.58, 6, slope=1.6)
    c = 4.75
    v.lathe('Turret ring', (0, c, 1.54), [(0, 1.42), (.16, 1.42)], 26, axis='z', tone='frame')
    with v.turns('turret', (0, c, 1.70)):
        v.hull('Turret', [(c - 1.75, [(.96, 1.72), (1.12, 2.0), (1.02, 2.62)]), (c - 1.35, [(1.12, 1.70), (1.24, 2.0), (1.12, 2.74)]), (c + 1.5, [(1.16, 1.70), (1.28, 2.0), (1.12, 2.66)]), (c + 2.05, [(1.0, 1.72), (1.10, 1.95), (.95, 2.42)])])
        # The radome closes the front of the turret and turns with it.
        v.loft('Radome', [sec(c - 2.62, .30, 2.02, 2.42, up=.9, dn=.9), sec(c - 2.50, .66, 1.86, 2.62, up=.85, dn=.85), sec(c - 2.18, .92, 1.76, 2.76, up=.8, dn=.8), sec(c - 1.72, 1.03, 1.72, 2.80, up=.75, dn=.75), sec(c - 1.40, 1.03, 1.72, 2.78, up=.75, dn=.75)],
               'radome', 'plain', steps=1, seg=24)
        for s in (-1, 1):
            v.block('Equipment pack', s * 1.36, c + .35, 2.12, .22, 2.1, .52, slope=.03)
            v.block('Launcher arm', s * .62, c + .75, 2.86, .18, 1.5, .50, tone='frame')
        v.block('Launcher beam', 0, c + .95, 3.02, 2.55, .34, .22, tone='frame')
        v.block('Camera', .95, c - 1.15, 2.86, .26, .40, .24, tone='frame')
        rise = .17
        for x in (-1.05, -.36, .36, 1.05):
            a, d = Vector((x, c + 3.05, 2.86)), Vector((0, -cos(rise), sin(rise)))
            side = Vector((1, 0, 0))
            up = Vector((0, sin(rise), cos(rise)))
            at = lambda t, q, r: a + d * t + side * q + up * r
            v.tube('Rail', [tuple(at(.2, 0, -.26)), tuple(at(4.3, 0, -.26))], .065, 'steel', 'plain', 6)
            # As the missile file: green, a slim front under a white nose, long low wings, grey tail fins.
            seg = 8
            for part, body, paint in (('Missile', [(0, .17), (.12, .20), (3.25, .20), (3.45, .168), (4.35, .168), (4.72, .130)], (.09, .25, .11)),
                                      ('Missile nose', [(4.72, .130), (5.12, .076), (5.42, .015)], (1.05, 1.05, 1.02))):
                verts = [tuple(at(t, r * cos(2 * pi * j / seg), r * sin(2 * pi * j / seg))) for t, r in body for j in range(seg)]
                n = len(body)
                v.mesh(part, verts, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)] + [tuple(range(seg)), tuple((n - 1) * seg + j for j in range(seg))], 'radome', paint)
            for q, r in ((.707, .707), (-.707, .707), (.707, -.707), (-.707, -.707)):
                for t0, t1, t2, reach, paint in ((.18, .42, .55, .40, (.24, .27, .27)), (1.02, 2.62, 3.05, .33, (.09, .25, .11))):
                    v.slab('Missile fin', [tuple(at(t0, q * .14, r * .14)), tuple(at(t0, q * reach, r * reach)), tuple(at(t1, q * reach, r * reach)), tuple(at(t2, q * .14, r * .14))], .018, 'radome', paint, normal=tuple(side * r - up * q))
    v.hatch(-.80, 1.95, 1.59, .27)
    for k in range(4):
        v.block('Engine grille', 0, 8.1 + k * .22, 1.585, 1.7, .12, .04, 'steel', 'plain')
    v.tube('Aerial', [(1.2, 8.5, 1.55), (1.2, 8.6, 2.7)], .012, 'steel', 'plain', 5)


def heavy_chassis(v, length, axles, seg=20):
    """An eight-wheeled heavy truck: two narrow cabs either side of the engine, long flat frame."""
    v.block('Frame', 0, length / 2 + .2, 1.12, 1.15, length - .5, .34, 'steel', 'plain')
    for s in (-1, 1):
        v.hull_free('Cab', [(s * a, b, c) for a, b, c in ((.48, .10, .98), (1.52, .10, .98), (1.52, 2.55, .98), (.48, 2.55, .98), (.56, .42, 2.62), (1.42, .42, 2.62), (1.46, 2.42, 2.62), (.56, 2.42, 2.62))], 'paint', 'skin')
        v.hull_free('Windscreen', [(s * a, b, c) for a, b, c in ((.60, .235, 1.86), (1.44, .235, 1.86), (1.38, .375, 2.48), (.62, .375, 2.48), (.60, .30, 1.86), (1.44, .30, 1.86), (1.38, .43, 2.48), (.62, .43, 2.48))], 'glass', '')
        v.hull_free('Cab window', [(s * a, b, c) for a, b, c in ((1.505, .62, 1.86), (1.505, 1.45, 1.86), (1.445, 1.45, 2.44), (1.440, .74, 2.44), (1.47, .62, 1.86), (1.47, 1.45, 1.86), (1.41, 1.45, 2.44), (1.41, .74, 2.44))], 'glass', '')
        for y in axles:
            v.wheel(s * 1.28, y, .72, .48, seg)
        v.hull_free('Running board', [(s * a, b, c) for c in (1.50, 1.58) for a, b in ((1.05, 2.6), (1.56, 2.6), (1.56, length), (1.05, length))], 'paint', 'frame')
        v.lamp(s * 1.0, .12, 1.22)
    v.block('Engine cover', 0, 1.75, 1.70, .92, 2.9, 1.05, slope=.05)
    v.block('Bumper', 0, .06, .92, 3.0, .20, .30, 'steel', 'plain')
    v.block('Deck', 0, length / 2 + 1.55, 1.46, 3.0, length - 3.2, .14)


def sa10(v):
    """A heavy eight-wheeled launcher with its four tall canisters raised behind the last axle."""
    heavy_chassis(v, 11.6, [1.95, 4.05, 8.1, 9.9])
    v.block('Equipment cabin', 0, 5.0, 2.36, 2.86, 2.3, 1.66, slope=.04)
    for s in (-1, 1):
        v.block('Cabin panel', s * 1.44, 5.0, 2.36, .04, 1.7, 1.1, tone='frame')
        for y in (3.4, 10.9):
            v.block('Outrigger', s * 1.60, y, 1.20, .60, .24, .20, 'steel', 'plain')
            v.tube('Jack', [(s * 1.84, y, 1.24), (s * 1.84, y, .10)], .08, 'steel', 'plain', 8)
            v.lathe('Jack foot', (s * 1.84, y, .0), [(0, .28), (.08, .26), (.12, .10)], 10, 'steel', 'plain', axis='z')
    v.block('Erector', 0, 10.55, 2.05, 1.9, 1.3, 1.1, tone='frame', slope=.1)
    for x in (-.56, .56):
        for y in (11.30, 12.36):
            top = [(0, .47), (.10, .53), (.34, .53), (.34, .49), (2.3, .49), (2.3, .53), (2.5, .53), (2.5, .49), (5.0, .49), (5.0, .53), (5.2, .53), (5.2, .49), (7.35, .49), (7.35, .53), (7.65, .53), (7.72, .44), (7.72, .02)]
            v.lathe('Canister', (x, y, .85), top, 18, axis='z')
    for z in (2.2, 4.6, 7.2):
        v.block('Canister clamp', 0, 11.83, z, 2.28, 1.0, .16, tone='frame')


def sam_site(v):
    """A light launcher: the lorry with a turntable and two canisters."""
    truck_front(v)
    v.block('Frame', 0, 4.9, .84, .95, 8.0, .24, 'steel', 'plain')
    v.block('Deck', 0, 6.25, 1.24, 2.42, 5.3, .16)
    for s in (-1, 1):
        for y in (5.65, 7.05):
            v.wheel(s * 1.0, y, .60, .36)
        v.block('Rear guard', s * 1.0, 6.35, 1.13, .42, 2.5, .05, tone='frame')
        v.block('Locker', s * .98, 4.25, 1.0, .40, .9, .5, tone='frame')
    v.lathe('Turntable', (0, 6.6, 1.30), [(0, .92), (.16, .92), (.18, .80), (.42, .74)], 22, axis='z', tone='frame')
    v.block('Yoke', 0, 6.75, 2.0, 1.1, .9, .7, slope=.06)
    tilt = .60
    for x in (-.52, .52):
        a, d, up = Vector((x, 8.7, 1.75)), Vector((0, -cos(tilt), sin(tilt))), Vector((0, sin(tilt), cos(tilt)))
        seg, rows = 16, [(0, .32), (.06, .38), (.25, .38), (.25, .34), (1.9, .34), (1.9, .37), (2.05, .37), (2.05, .34), (4.0, .34), (4.0, .38), (4.2, .38), (4.26, .30)]
        verts = [tuple(a + d * t + Vector((1, 0, 0)) * r * cos(2 * pi * j / seg) + up * r * sin(2 * pi * j / seg)) for t, r in rows for j in range(seg)]
        n = len(rows)
        v.mesh('Canister', verts, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)] + [tuple(range(seg)), tuple((n - 1) * seg + j for j in range(seg))])


def bunker(v):
    """A low concrete bunker with sloped walls, a firing slit under a lintel and an earth-worn roof slab."""
    v.hull_free('Walls', [(x * k, y, z) for z, k, y0, y1 in ((0, 1, 0, 14.0), (3.35, .815, 1.2, 12.8)) for x, y in ((-8.1, y0), (8.1, y0), (8.1, y1), (-8.1, y1))], 'paint', 'wall')
    v.block('Roof slab', 0, 7.0, 3.68, 13.9, 12.6, .72, tone='wall', slope=.22)
    v.block('Slit', 0, .70, 2.02, 5.4, .30, .55, 'dark', '')
    v.block('Lintel', 0, .72, 2.52, 6.4, .80, .32, tone='wall')
    v.block('Sill', 0, .42, 1.55, 6.3, .80, .26, tone='wall')
    for s in (-1, 1):
        v.block('Pier', s * 2.95, .55, 2.0, .5, .60, .85, tone='wall')
        for k in range(4):
            v.block('Buttress', s * 7.45, 2.6 + k * 2.95, 1.2, 1.3, .55, 2.4, tone='wall', slope=.25)
    v.block('Rear door', 0, 13.62, 1.15, 1.3, .10, 2.3, 'steel', 'plain')
    v.lathe('Vent', (3.1, 9.8, 4.0), [(0, .24), (.72, .24), (.72, .44), (.90, .40), (1.0, .10)], 14, 'steel', 'plain', axis='z')


def building(v):
    """An industrial hall: ribbed metal roof, two rows of windows, roller doors on the front."""
    v.hull('Walls', [(y, [(11.6, .30), (11.6, 5.3), (11.6, 10.4)]) for y in (.6, 10.3, 20.0, 29.7, 39.4)], tone='wall')
    v.block('Footing', 0, 20, .22, 23.7, 39.4, .44, tone='wall')
    ribs = 40
    verts = [(s * x, k * 40 / ribs, z) for k in range(ribs + 1) for s, x, z in ((-1, 11.8, 10.35), (-1, 0, 13.35), (1, 11.8, 10.35))]
    lower = [(x, y, z - .22) for x, y, z in verts]
    n = len(verts)
    top = [(k * 3 + j, k * 3 + j + 1, k * 3 + j + 4, k * 3 + j + 3) for k in range(ribs) for j in (0, 1)]
    v.mesh('Roof', verts + lower, top + [tuple(i + n for i in f) for f in top] + [(k * 3 + j, k * 3 + 3 + j, k * 3 + 3 + j + n, k * 3 + j + n) for k in range(ribs) for j in (0, 2)]
           + [(j, j + 1, j + 1 + n, j + n) for j in (0, 1)] + [(ribs * 3 + j, ribs * 3 + j + 1, ribs * 3 + j + 1 + n, ribs * 3 + j + n) for j in (0, 1)], 'steel', 'rib')
    for y in (.62, 39.38):
        v.mesh('Gable', [(-11.6, y, 10.4), (11.6, y, 10.4), (0, y, 13.2), (-11.6, y + .1, 10.4), (11.6, y + .1, 10.4), (0, y + .1, 13.2)], [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'paint', 'wall')
    for s in (-1, 1):
        for k in range(6):
            v.block('Pilaster', s * 11.68, 1.0 + k * 7.6, 5.3, .30, .50, 10.2, tone='wall')
        for k in range(5):
            for z in (3.6, 7.6):
                y = 4.8 + k * 7.6
                v.block('Window', s * 11.63, y, z, .12, 3.6, 1.9, 'glass', '')
                for dy in (-1.8, 0, 1.8):
                    v.block('Window bar', s * 11.70, y + dy, z, .10, .12, 2.0, 'steel', 'plain')
                for dz in (-1.0, 1.0):
                    v.block('Window rail', s * 11.70, y, z + dz, .12, 3.8, .14, tone='wall')
    for x in (-5.6, 5.6):
        v.block('Door frame', x, .55, 3.35, 7.6, .30, 6.7, tone='wall')
        for k in range(9):
            v.block('Door slat', x, .38, .55 + k * .70, 6.8, .10, .62, 'steel', 'plain', slope=.03)
    v.block('Entry door', 0, .50, 1.5, 1.4, .16, 2.4, 'steel', 'plain')
    v.block('Entry canopy', 0, .1, 3.0, 2.4, 1.2, .16, 'steel', 'plain')
    for y in (9.5, 29.5):
        v.block('Roof vent', 0, y, 13.45, 1.9, 4.2, .85, 'steel', 'plain', slope=.12)


BUK = {'url': 'https://en.wikipedia.org/wiki/Buk_missile_system', 'use': 'layout: the launcher vehicle is a turret with the radar at the front and four missiles on top'}
S300 = {'url': 'https://kpopov.ru/travel/avtovaz_pvo_12.htm', 'use': 'exterior photograph: launcher family layout'}
TOR = {'url': 'https://pvo.guns.ru/expo/mvsv2008.htm', 'use': 'exterior photograph: turret, tracking array and search radar layout'}
SHILKA = {'url': 'https://commons.wikimedia.org/wiki/Category:ZSU-23-4', 'use': 'exterior photographs: turret, gun and radar layout'}
# id: name, build, length, width, caveats, references
VEHICLES = {
    'tank': ('Generic main battle tank', tank, 9.55, 3.63, [GENERIC], []),
    'apc': ('Generic 8-wheel APC', apc, 7.5, 2.95, [GENERIC], []),
    'truck': ('Generic 6-wheel cargo truck', truck, 8.02, 2.88, [GENERIC], []),
    'sam-site': ('Generic mobile SAM launcher', sam_site, 9.0, 2.88, [GENERIC], []),
    'aaa': ('Generic tracked anti-aircraft vehicle', aaa, 6.5, 3.12, [GENERIC], [SHILKA]),
    'bunker': ('Generic concrete bunker', bunker, 14.0, 16.2, [GENERIC], []),
    'building': ('Generic industrial building', building, 40.0, 23.7, [GENERIC], []),
    'sa10': ('SA-10 / S-300PS-family launcher', sa10, 12.93, 4.24, ['One launcher with its canisters raised, not a complete battery and not a precise subvariant.'], [S300]),
    'sa11': ('SA-11 / Buk-M1-family TELAR', sa11, 9.3, 3.25, ['Radar on the turret nose with four missiles above it; radome curve, rails and fittings are simplified.'], [BUK]),
    'sa15': ('SA-15 / Tor-family vehicle', sa15, 7.5, 3.30, ['Tracking array and search radar outlines are simplified.'], [TOR]),
}


def build(out, key, table=VEHICLES, script='../create_ground.py'):
    name, make, length, width, caveats, references = table[key]
    v = Vehicle(key, name, length, width, caveats, references)
    if key in ('bunker', 'building'):
        v.material('paint', 'concrete paint', (.42, .41, .37), 0, .95)
        v.material('steel', 'dark exterior metal', (.20, .21, .21), .4, .6)
    v.material('radome', 'radome cover', (.30, .32, .24), 0, .7)
    v.material('canvas', 'canvas cover', (.27, .27, .19), 0, .95)
    v.material('nose', 'pale nose paint', (.50, .51, .46), 0, .7)
    v.palette = v.tones
    v.tones = lambda kind, p, n: (tuple(c * (1 + .10 * blobs(p, 1.0, .5)) * .93 for c in (1, 1, 1)) if kind == 'canvas' else v.palette(kind, p, n))
    make(v)
    if v.pivots:
        v.caveats[-1] = 'The turret or antenna turns; no moving wheels or tracks, no damage state.'
    v.finish(out / key, script)


if __name__ == '__main__':
    folder, ids = output_folder(list(VEHICLES))
    for one in ids:
        build(folder, one)

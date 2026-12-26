"""The other vehicles of the HARM lessons' SAM batteries, recognition-level exteriors only: who carries the antenna and who
does not. Same family as create_ground.py (hulls, tracks, wheels, olive paint), so all ten stand side by side.
blender --background --threads 2 --python create_sam_vehicles.py -- --out REVIEW [--only sa8 ...]

Antenna faces wear the lighter 'radome' cover on every vehicle: that is what the lesson asks the player to look for.
Turning parts are empties (Vehicle.turns): 'turret', 'search', 'launcher', 'antenna'. At rest they look ahead (-y).
"""
import math
import sys
from math import cos, pi, sin
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from create_ground import VEHICLES as GROUND, build, heavy_chassis  # noqa: E402
from jetkit import digits, output_folder, squash  # noqa: E402

FACE = (.40, .42, .32)           # antenna faces and missiles: a step lighter than the hull, so they read from the lesson's camera
COVER = (.98, .84, .62)          # tan antenna covers of the 9A33, on that
NUMBER = (.50, .51, .46)


def leaning(centre, lean):
    """Local (x, aft, up) of a plate leaning back by `lean` radians to the author frame; it faces forward and a little up."""
    cx, cy, cz = centre
    return lambda x, d, z: (cx + x, cy + z * sin(lean) + d * cos(lean), cz + z * cos(lean) - d * sin(lean))


def plate(v, name, at, outline, d0, d1, mat='paint', tone='skin'):
    """A flat piece with an outline [(x, up)] between two depths."""
    m = len(outline)
    verts = [at(x, d, z) for d in (d0, d1) for x, z in outline]
    return v.mesh(name, verts, [tuple(range(m)), tuple(range(m, 2 * m))] + [(j, (j + 1) % m, (j + 1) % m + m, j + m) for j in range(m)], mat, tone)


def clipped(w, h, c):
    """A rectangle with its corners cut by c."""
    a, b = w / 2, h / 2
    return [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]


def slats(v, name, at, w, h, n, face, clip=0.0, sink=.05, mat='radome'):
    """An antenna face of n horizontal slats, as the photographs show it: every second row stands proud and lighter.
    face is the side it looks to: -1 ahead, 1 aft."""
    verts, faces, cols = [], [], 3
    for k in range(2 * n):
        z = -h / 2 + h * (k + .5 * (k % 2)) / (2 * n - .5)
        a = w / 2 - max(0, clip - (h / 2 - abs(z)))
        verts += [at(a * (2 * i / (cols - 1) - 1), face * (0 if k % 2 else -sink), z) for i in range(cols)]
        if k:
            faces += [((k - 1) * cols + i, (k - 1) * cols + i + 1, k * cols + i + 1, k * cols + i) for i in range(cols - 1)]
    look = Vector(at(0, face, 0)) - Vector(at(0, 0, 0))
    return v.mesh(name, verts, faces, mat, 'rib', lambda c: tuple(look))


def dish(v, name, at, a, b, curve, lift, square=1.0, seg=28, rings=3, thick=.05, tone='plain'):
    """A reflector: half width a, half height b, bent forward by `curve` at its sides and `lift` at top and bottom."""
    rows = []
    for back in (0, 1):
        for i in range(1, rings + 1):
            r = i / rings
            for j in range(seg):
                t = 2 * pi * j / seg
                x, z = r * squash(cos(t), square), r * squash(sin(t), square)
                rows.append(at(a * x, thick * back - curve * x * x - lift * z * z, b * z))
    n = rings * seg
    ring = lambda base: [(base + i * seg + j, base + i * seg + (j + 1) % seg, base + (i + 1) * seg + (j + 1) % seg, base + (i + 1) * seg + j) for i in range(rings - 1) for j in range(seg)]
    fan = lambda base, hub: [(hub, base + j, base + (j + 1) % seg) for j in range(seg)]
    ahead = Vector(at(0, -1, 0)) - Vector(at(0, 0, 0))
    v.mesh(name + ' face', rows[:n] + [at(0, 0, 0)], ring(0) + fan(0, n), 'radome', tone, lambda c: tuple(ahead))
    rim = [(n - seg + j, n - seg + (j + 1) % seg, 2 * n - seg + (j + 1) % seg, 2 * n - seg + j) for j in range(seg)]
    mid = Vector(at(0, 0, 0))
    edge = {tuple(round(q, 4) for q in p) for p in rows[n - seg:n]}
    v.mesh(name + ' back', rows + [at(0, thick, 0)], ring(n) + fan(n, 2 * n) + rim, 'paint', 'skin', lambda c: tuple(-ahead * .4 + (Vector(c) - mid) * (.8 if edge else 0)))


def number(v, text, y, z, host='Hull', h=.42):
    for s in (-1, 1):
        for stroke in digits(text, h, NUMBER):
            v.decal('Number', host, (s * 1.2, y, z), (-s, 0, 0), (0, 0, 1), [stroke])


def hoop(v, points, r=.028):
    v.tube('Rail', points, r, 'paint', 'frame', 5)


def panels(v, ys, side):
    """Upright joints between the side panels of a hull, along its outline [(x, z)] there."""
    for s in (-1, 1):
        for y in ys:
            for (x0, z0), (x1, z1) in zip(side, side[1:]):
                v.hull_free('Panel joint', [(s * (x + dx), y + dy, z) for x, z in ((x0, z0), (x1, z1)) for dx, dy in ((-.02, -.012), (.007, -.012), (.007, .012), (-.02, .012))], 'paint', 'seam')


def missile(v, at, length, r, nose, wings):
    """A missile outline along at(t, right, up), t from the tail. wings: (t0, t1, t2, reach) in an X."""
    seg = 10
    point = lambda t, q: [tuple(at(t, q * cos(2 * pi * j / seg), q * sin(2 * pi * j / seg))) for j in range(seg)]
    tube = lambda rows: ([p for t, q in rows for p in point(t, q)], [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(len(rows) - 1) for j in range(seg)]
                         + [tuple(range(seg)), tuple((len(rows) - 1) * seg + j for j in range(seg))])
    body = length - nose
    v.mesh('Missile', *tube([(0, r * .72), (.10, r), (body, r)]), 'radome', (.80, .84, .74))
    v.mesh('Missile nose', *tube([(body - .01, r), (body + nose * .3, r * .88), (body + nose * .62, r * .58), (body + nose * .9, r * .2), (length, .012)]), 'nose', 'plain')
    side, up = Vector(at(0, 1, 0)) - Vector(at(0, 0, 0)), Vector(at(0, 0, 1)) - Vector(at(0, 0, 0))
    for q, w in ((.707, .707), (-.707, .707), (.707, -.707), (-.707, -.707)):
        for t0, t1, t2, reach in wings:
            v.slab('Missile fin', [tuple(at(t0, q * r * .8, w * r * .8)), tuple(at(t0, q * reach, w * reach)), tuple(at(t1, q * reach, w * reach)), tuple(at(t2, q * r * .8, w * r * .8))],
                   .02, 'radome', (.68, .72, .64), normal=tuple(side * w - up * q))


# ------------------------------------------------------------------------------------------ SA-6

def kub_hull(v, f, tail, lip):
    """The low hull both SA-6 vehicles share: sloped nose with two hatches, side boxes over the tracks. f = front, y aft;
    lip = lowest point of the stern plate."""
    top = [(1.15, .42), (1.17, .99), (1.51, 1.03), (1.53, 1.20), (1.50, 1.80)]
    v.hull('Hull', [(f + .06, [(1.10, .90), (1.12, .95), (1.46, .98), (1.48, 1.02), (1.44, 1.08)]), (f + .42, [(1.12, .54), (1.14, .98), (1.49, 1.02), (1.51, 1.14), (1.46, 1.34)]),
                    (f + 1.10, top), (tail - .90, top), (tail - .34, [(1.1, .98), (1.14, 1.0), (1.48, 1.04), (1.51, 1.20), (1.48, 1.77)]), (tail, [(1.0, lip), (1.05, lip + .02), (1.40, lip + .04), (1.44, lip + .12), (1.42, 1.68)])])
    for s in (-1, 1):
        v.track(s * 1.40, .38, (f + .62, .64, .31), (f + 6.22, .64, .29), [f + y for y in (1.51, 2.36, 3.17, 3.98, 4.79, 5.58)], .35, 12, 1)
        v.hull_free('Mudguard', [(s * x, f + y, z) for x, y, z in ((1.14, 0, .86), (1.60, 0, .86), (1.60, .40, .98), (1.14, .40, .98), (1.14, 0, 1.12), (1.60, 0, 1.12), (1.60, .46, 1.12), (1.14, .46, 1.12))], 'paint', 'frame')
        nose = leaning((s * .52, f + .70, 1.52), .96)
        plate(v, 'Hatch glass', nose, [(-.34, -.24), (.34, -.24), (.26, .22), (-.26, .22)], -.012, .05, 'glass', '')
        plate(v, 'Hatch cover', nose, [(-.40, .24), (.40, .24), (.36, .34), (-.36, .34)], -.16, .04, tone='frame')
        v.lamp(s * 1.20, f + .60, 1.56)
        v.tube('Side handle', [(s * 1.53, f + 5.0, 1.42), (s * 1.565, f + 5.1, 1.36), (s * 1.565, f + 6.0, 1.36), (s * 1.53, f + 6.1, 1.42)], .03, 'paint', 'frame', 5)
        v.lathe('Side cap', (s * 1.52, f + 4.80, 1.50), [(0, .14), (s * .04, .13), (s * .05, .10)], 12, tone='frame')
    panels(v, [f + y for y in (1.55, 2.25, 2.95, 3.65)], ((1.515, 1.08), (1.53, 1.20), (1.502, 1.77)))
    for k in range(3):
        v.block('Engine grille', .55, f + 5.35 + k * .22, 1.81, 1.2, .12, .04, 'steel', 'plain')


def sa6_str(v):
    """The battery's radar: a tall drum with a wide curved reflector low in front and a round dish on top."""
    kub_hull(v, 0, 7.38, 1.40)
    c = 3.42
    v.lathe('Turret base', (0, c, 1.78), [(0, .88), (1.02, .86), (1.02, .96), (1.08, .96)], 22, axis='z')
    for a in (-.9, .9, 2.4, 3.9):
        v.block('Base vent', .80 * sin(a), c - .80 * cos(a), 2.42, .26, .26, .34, 'steel', 'plain')
    v.block('Generator box', .72, 1.78, 2.06, 1.25, 1.35, .55, slope=.06)
    v.lathe('Exhaust drum', (.72, 1.62, 2.42), [(-.45, .16), (-.42, .20), (.42, .20), (.45, .16)], 12, tone='frame')
    v.block('Driver hood', -.75, 1.55, 1.92, .95, .75, .24, tone='frame', slope=.06)
    v.block('Crate', 1.0, 6.68, 2.02, .80, .50, .46, tone='frame')
    v.block('Rear cover', -.35, 6.1, 1.90, 1.5, 1.2, .20, 'canvas', 'canvas', slope=.08)
    for s in (-1, 1):
        hoop(v, [(s * 1.40, .95, 1.80), (s * 1.42, 1.02, 2.40), (s * 1.42, 2.35, 2.40), (s * 1.42, 2.72, 1.80)])
        v.tube('Aerial', [(s * 1.38, .80, 1.62), (s * 1.40, .82, 3.0)], .012, 'steel', 'plain', 5)
    hoop(v, [(-1.42, 1.02, 2.40), (1.42, 1.02, 2.40)])
    with v.turns('turret', (0, c, 2.87)):
        v.lathe('Turret drum', (0, c, 2.86), [(0, .90), (.07, .90), (.08, .68), (.98, .66), (1.02, .60)], 20, axis='z')
        v.block('Turret cabinet', 0, c + .52, 3.42, 1.0, .50, .80, slope=.03)
        for s in (-1, 1):
            v.block('Turret fitting', s * .70, c - .05, 3.36, .16, .56, .64, tone='frame', slope=.02)
        # Lower antenna: the wide reflector with ribs on its back and the feed out in front of it.
        low = leaning((0, c - .80, 3.52), .06)
        dish(v, 'Search reflector', low, 1.865, .64, .72, .05, .52, 32)
        for x in (-1.5, -.95, .95, 1.5):
            back = .05 - .72 * (x / 1.865) ** 2
            plate(v, 'Reflector rib', low, [(x - .03, -.52), (x + .03, -.52), (x + .03, .52), (x - .03, .52)], back - .015, back + .09, tone='frame')
        plate(v, 'Reflector spine', low, [(-.62, -.10), (.62, -.10), (.62, .10), (-.62, .10)], .0, .22, tone='frame')
        for s in (-1, 1):
            v.tube('Feed boom', [low(s * .55, .02, -.52), low(s * .30, -1.28, -.42), low(s * .22, -1.30, .28)], .035, 'steel', 'plain', 6)
            v.tube('Feed brace', [low(s * .95, -.18, -.50), low(s * .30, -1.28, -.42)], .025, 'steel', 'plain', 5)
        v.block('Search feed', 0, c - 2.12, 3.52, .62, .16, .56, 'radome', COVER)
        # Upper antenna: the round dish, its housing behind and the camera beside it.
        v.lathe('Elbow joint', (0, c + .42, 4.02), [(-.62, .17), (-.56, .22), (.56, .22), (.62, .17)], 14, tone='frame')
        for s in (-1, 1):
            v.slab('Head arm', [(s * .50, c + .25, 3.92), (s * .50, c + .62, 3.92), (s * .50, c + .45, 4.55), (s * .50, c + .05, 4.55)], .14, 'paint', 'frame')
        v.hull('Head housing', [(c - .17, [(.40, 4.42), (.52, 4.62), (.52, 5.10), (.40, 5.34)]), (c - .02, [(.50, 4.30), (.62, 4.52), (.62, 5.20), (.48, 5.46)]), (c + .42, [(.48, 4.32), (.60, 4.55), (.60, 5.14), (.46, 5.36)]), (c + .60, [(.36, 4.48), (.46, 4.62), (.46, 5.0), (.34, 5.16)])])
        v.block('Head pack', 0, c + .20, 5.44, .62, .46, .20, 'steel', 'plain', slope=.05)
        high = leaning((0, c - .26, 4.88), .02)
        dish(v, 'Track dish', high, 1.0, .995, .20, .20, 1.0, 28)
        for a in (.5, 2.6, 4.7):
            v.tube('Dish feed strut', [high(.62 * cos(a), -.08, .62 * sin(a)), high(.05 * cos(a), -.86, .05 * sin(a))], .022, 'steel', 'plain', 5)
        v.lathe('Dish feed', (0, c - 1.12, 4.90), [(-.05, .10), (-.04, .17), (.02, .17), (.05, .08)], 12, 'steel', 'plain', axis='y')
        v.block('Camera', -.86, c - .02, 4.26, .26, .62, .30, tone='frame', slope=.02)
        v.block('Camera lens', -.86, c - .34, 4.26, .16, .03, .16, 'glass', '')
    number(v, '410', 4.14, 1.50, h=.38)


def sa6_tel(v):
    """The launcher beside it: the same hull, three long missiles on a turntable and no antenna anywhere."""
    f = .30
    kub_hull(v, f, 7.36, 1.12)
    c = f + 3.15
    v.block('Driver hood', -.62, f + 1.62, 1.92, 1.05, .95, .26, tone='frame', slope=.08)
    v.lathe('Filter drum', (1.02, f + 1.42, 1.78), [(0, .19), (.40, .19), (.44, .15), (.44, .01)], 14, axis='z', tone='frame')
    v.block('Deck box', 0, c, 1.90, 2.35, 2.7, .26, tone='frame', slope=.10)
    v.tube('Aerial', [(1.36, f + 1.3, 1.80), (1.36, f + 1.3, 3.3)], .012, 'steel', 'plain', 5)
    with v.turns('launcher', (0, c, 2.02)):
        v.lathe('Turntable', (0, c, 1.98), [(0, 1.05), (.12, 1.05), (.16, .92), (.24, .92)], 22, axis='z', tone='frame')
        v.block('Cradle', 0, c + .30, 2.24, 2.16, 1.1, .30, slope=.05)
        rise = .10
        at = lambda t, q, r, x=0.0: Vector((x + q, c + 2.27 - t * cos(rise) + r * sin(rise), 2.44 + t * sin(rise) + r * cos(rise)))
        for t in (.75, 2.75):
            v.hull_free('Cross beam', [tuple(at(t + dt, q, r)) for r in (-.30, -.10) for q, dt in ((-1.12, 0), (1.12, 0), (1.12, .30), (-1.12, .30))], 'paint', 'frame')
        v.tube('Lift arm', [tuple(at(3.1, 0, -.25)), (0, c - .35, 2.10)], .07, 'steel', 'plain', 8)
        for x in (-.90, 0, .90):
            v.hull_free('Rail', [tuple(at(t, q, r, x)) for t, low in ((.15, -.22), (3.95, -.16)) for q, r in ((-.09, low), (.09, low), (.09, .10), (-.09, .10))], 'paint', 'frame')
            missile(v, lambda t, q, r, x=x: at(t, q, r + .30, x), 5.80, .168, 1.42, ((.02, .42, .70, .44), (2.35, 2.72, 3.35, .56)))
            for q, r in ((.17, .0), (-.17, .0), (0, .17), (0, -.17)):
                v.tube('Missile duct', [tuple(at(t, q, r + .30, x)) for t in (.15, 2.35, 2.62)], .062, 'radome', (.72, .76, .66), 5, end=.02)
        for s in (-1, 1):
            for t0, t1 in ((-.05, .85), (3.0, 3.95)):
                hoop(v, [tuple(at(t0, s * 1.30, -.12)), tuple(at(t0 - .02, s * 1.40, .62)), tuple(at(t1, s * 1.40, .62)), tuple(at(t1, s * 1.30, -.12)), tuple(at(t0, s * 1.30, -.12))])
    number(v, '417', f + 4.14, 1.50, h=.38)


# ------------------------------------------------------------------------------------------ SA-8

def sa8(v):
    """One vehicle does it all: six wheels, boat hull, tan antenna faces up front, two raised missile boxes, search antenna on top."""
    side = lambda y, a, b, c, d, e: (y, [a, b, c, d, e])
    body = ((.95, .44), (1.02, .78), (1.36, .92), (1.40, 1.25))
    v.hull('Hull', [side(0, (1.10, 1.08), (1.16, 1.11), (1.28, 1.13), (1.30, 1.17), (1.26, 1.26)), side(.42, (1.0, .74), (1.10, .88), (1.34, .98), (1.37, 1.14), (1.32, 1.33)), side(1.02, (.95, .45), (1.04, .78), (1.36, .92), (1.40, 1.22), (1.34, 1.42)),
                    side(1.52, *body, (1.24, 2.02)), side(2.70, *body, (1.26, 1.98)), side(3.0, *body, (1.36, 1.80)), side(8.55, *body, (1.36, 1.80)), side(9.02, (.95, .74), (1.02, .86), (1.32, .98), (1.36, 1.28), (1.32, 1.72)), side(9.14, (.90, .98), (1.0, 1.0), (1.28, 1.05), (1.32, 1.28), (1.28, 1.66))])
    wheels = (1.92, 4.62, 7.32)
    for s in (-1, 1):
        for y in wheels:
            v.wheel(s * 1.18, y, .55, .38)
        for y0, y1 in ((2.52, 4.02), (5.22, 6.72)):
            v.slab('Side skirt', [(s * 1.335, y0, .96), (s * 1.335, y0 + .22, .52), (s * 1.335, y1 - .22, .52), (s * 1.335, y1, .96)], .12)
        v.slab('Tail skirt', [(s * 1.32, 7.95, .96), (s * 1.32, 8.15, .56), (s * 1.32, 8.45, .56), (s * 1.32, 8.95, .96)], .10)
        for z, x in ((1.02, 1.385), (1.27, 1.40), (1.52, 1.385)):
            v.hull_free('Side rib', [(s * (x + q), y, z + r) for r in (-.02, .02) for q, y in ((-.02, 1.6), (.012, 1.6), (.012, 8.5), (-.02, 8.5))], 'paint', 'frame')
        # Windscreen, side window and the lamps in the corner of the nose.
        v.hull_free('Windscreen', [(s * x, y, z) for x, y, z in ((.06, 1.03, 1.46), (1.22, 1.03, 1.46), (1.14, 1.40, 1.90), (.06, 1.40, 1.90), (.06, 1.12, 1.44), (1.22, 1.12, 1.44), (1.14, 1.49, 1.88), (.06, 1.49, 1.88))], 'glass', '')
        v.mesh('Side window', [(s * x, y, z) for q in (.012, -.03) for x, y, z in ((1.365 + q, 1.28, 1.48), (1.365 + q, 2.05, 1.48), (1.275 + q, 2.05, 1.86), (1.275 + q, 1.60, 1.86))], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'glass', '')
        v.lamp(s * 1.12, .36, 1.20)
        v.block('Roof box', s * .80, 2.85, 1.96, .60, .90, .22, tone='frame', slope=.06)
    v.block('Sun visor', 0, 1.42, 2.04, 2.30, .34, .04, tone='frame')
    v.hull_free('Trim board', [(x, y, z + d) for d in (0, .05) for x, y, z in ((-1.10, .10, 1.29), (1.10, .10, 1.29), (1.10, .86, 1.405), (-1.10, .86, 1.405))], 'paint', 'frame')
    for k in range(4):
        v.block('Engine grille', 0, 7.75 + k * .20, 1.81, 1.9, .12, .04, 'steel', 'plain')
    v.tube('Aerial', [(-1.20, 8.6, 1.78), (-1.20, 8.7, 3.4)], .012, 'steel', 'plain', 5)
    c = 4.90
    with v.turns('turret', (0, c, 1.80)):
        v.lathe('Turret skirt', (0, c, 1.78), [(0, 1.32), (.14, 1.32), (.42, 1.12), (.46, .98)], 10, axis='z')
        v.block('Turret deck', 0, c - .15, 2.42, 1.50, 2.3, .44, tone='frame', slope=.05)
        # The tracking head: one large notched cover between two small round ones.
        face = leaning((0, c - 1.92, 2.98), -.02)
        big = [(-.40, -.74), (.40, -.74), (.63, -.50), (.63, .34), (.44, .40), (.44, .62), (.26, .76), (-.26, .76), (-.44, .62), (-.44, .40), (-.63, .34), (-.63, -.50)]
        plate(v, 'Track antenna', face, big, 0, .10, 'radome', COVER)
        plate(v, 'Track antenna rim', face, [(x * 1.05, z * 1.04) for x, z in big], .06, .34, tone='frame')
        v.hull('Tracker housing', [(c - 1.62, [(.46, 2.34), (.52, 2.60), (.52, 3.40), (.40, 3.62)]), (c - .62, [(.50, 2.34), (.56, 2.60), (.56, 3.30), (.42, 3.50)]), (c - .35, [(.40, 2.40), (.46, 2.6), (.46, 3.05), (.34, 3.2)])])
        for s in (-1, 1):
            small = leaning((s * .96, c - 1.52, 2.90), -.02)
            plate(v, 'Guide antenna', small, [(.29 * cos(2 * pi * j / 16), .38 * sin(2 * pi * j / 16)) for j in range(16)], 0, .08, 'radome', COVER)
            plate(v, 'Guide rim', small, [(.32 * cos(2 * pi * j / 16), .41 * sin(2 * pi * j / 16)) for j in range(16)], .05, .30, tone='frame')
            v.block('Guide housing', s * .90, c - .98, 2.86, .42, .56, .56, slope=.03)
            v.lathe('Guide joint', (s * .60, c - 1.0, 2.84), [(-.16, .16), (.16, .16)], 10, 'steel', 'plain')
        # Two ribbed boxes of three, nose up, open air between them for the mast.
        rise = .47
        for s in (-1, 1):
            at = lambda t, q, r: (s * .90 + q, c + 2.42 - t * cos(rise) + r * sin(rise), 2.10 + t * sin(rise) + r * cos(rise))
            # Square ribs all round: each one four rings, low, high, high, low.
            steps = [(0, 0)] + [(t, g) for k in range(12) for t, g in ((.10 + k * .275, 0), (.11 + k * .275, .022), (.22 + k * .275, .022), (.23 + k * .275, 0))] + [(3.42, 0)]
            rows, n = [at(t, q * (.465 + g), r * (.20 + g)) for t, g in steps for q, r in ((-1, -1), (1, -1), (1, 1), (-1, 1))], len(steps)
            v.mesh('Missile box', rows, [(i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) * 4 + (j + 1) % 4, (i + 1) * 4 + j) for i in range(n - 1) for j in range(4)] + [(0, 1, 2, 3), (4 * n - 4, 4 * n - 3, 4 * n - 2, 4 * n - 1)], 'paint', 'ribs')
            for q in (-.30, 0, .30):
                for t, d in ((3.42, .03), (0, -.03)):
                    ring = [(q + .135 * cos(2 * pi * j / 12), .145 * sin(2 * pi * j / 12)) for j in range(12)]
                    v.mesh('Box cap', [at(t + e, a, b) for e in (0, d) for a, b in ring], [tuple(range(12)), tuple(range(12, 24))] + [(j, (j + 1) % 12, (j + 1) % 12 + 12, j + 12) for j in range(12)], 'radome', (.80, .84, .76))
            for t in (.9, 2.5):
                v.tube('Box strut', [at(t, 0, -.20), (s * .62, c + .55 - (t - .9) * .5, 2.30)], .055, 'steel', 'plain', 6)
        v.block('Mast foot', 0, c + .62, 2.80, .46, .60, .90, tone='frame', slope=.06)
        with v.turns('search', (0, c + .62, 3.22)):
            v.lathe('Search mast', (0, c + .62, 3.20), [(0, .24), (.10, .22), (.34, .13), (.80, .11)], 12, axis='z', tone='frame')
            v.block('Search gearbox', 0, c + .60, 3.86, .42, .34, .30, tone='frame', slope=.03)
            low = leaning((0, c + .46, 4.10), .10)
            dish(v, 'Search reflector', low, 1.06, .33, .34, .03, .45, 28, 2, .04, (.80, .84, .74))
            high = leaning((0, c + .56, 4.62), .22)
            dish(v, 'Upper reflector', high, .54, .23, .12, .02, .45, 24, 2, .04, (.80, .84, .74))
            for x in (-.80, -.40, .40, .80):
                back = .04 - .34 * (x / 1.06) ** 2
                plate(v, 'Reflector rib', low, [(x - .02, -.28), (x + .02, -.28), (x + .02, .28), (x - .02, .28)], back - .01, back + .05, tone='frame')
            v.tube('Reflector post', [low(0, .10, -.30), low(0, .12, .30), high(0, .08, .16)], .045, 'steel', 'plain', 6)
            v.tube('Search feed arm', [low(0, .05, -.26), low(0, -.62, -.30), low(0, -.66, -.02)], .028, 'steel', 'plain', 5)
            v.block('Search feed', 0, c - .20, 4.12, .30, .10, .16, 'steel', 'plain')
    number(v, '145', 6.0, 1.395, h=.20)


# ------------------------------------------------------------------------------------------ SA-11

def buk_hull(v, length, stations, deck):
    """The heavy tracked chassis of the battery's radar and command post: a chin like a boat's under a sloped front."""
    v.hull('Hull', stations)
    gap = (length - 2.35) / 5
    for s in (-1, 1):
        v.track(s * 1.385, .44, (.62, .74, .33), (length - .52, .74, .33), [1.30 + k * gap for k in range(6)], .37, 12, 1)
        v.hull_free('Track guard', [(s * a, y, z) for z in (1.04, 1.12) for a, y in ((1.40, .70), (1.625, .70), (1.625, length - .1), (1.40, length - .1))], 'rubber', 'plain')
        v.block('Lamp hood', s * 1.22, .52, 1.88, .46, .42, .05, tone='frame')
        for dx in (-.10, .12):
            v.lathe('Lamp', (s * (1.22 + dx), .44, 1.75), [(0, .085), (.16, .07)], 10, 'steel', 'plain', axis='y')
            v.lathe('Lamp glass', (s * (1.22 + dx), .42, 1.75), [(0, .07), (.03, .07)], 10, 'nose', 'plain', axis='y')
        v.tube('Tow eye', [(s * .55, .20, 1.16), (s * .55, .02, 1.12), (s * .55, .10, 1.02)], .035, 'steel', 'plain', 5)
        v.block('Rear lamp', s * 1.35, length - .02, 1.5, .16, .05, .12, 'steel', 'plain')
    for k in range(4):
        v.block('Engine grille', 0, length - 1.55 + k * .24, deck + .015, 1.9, .14, .05, 'steel', 'plain')


def nose_hatches(v, centre, lean, w=.76):
    """The two pressed hatches of driver and commander with a vision block above each."""
    for s in (-1, 1):
        at = leaning((s * .47, *centre), lean)
        a = w / 2
        plate(v, 'Crew hatch', at, [(-a, -.30), (a, -.30), (a * .86, .28), (-a * .86, .28)], -.06, .05, tone='frame')
        plate(v, 'Hatch press', at, [(-a * .74, -.22), (a * .74, -.22), (0, .16)], -.085, 0, tone=(.95, .97, .92))
        plate(v, 'Vision block', at, [(-.20, .40), (.20, .40), (.18, .52), (-.18, .52)], -.05, .05, 'glass', '')


def sa11_sr(v):
    """The battery's search radar: a tall slatted panel with a second strip above it, turning behind the crew cabin."""
    low = [(1.0, .44), (1.02, .97), (1.56, 1.03), (1.60, 1.26)]
    L = 9.59
    buk_hull(v, L, [(0, [(1.02, 1.26), (1.04, 1.28), (1.46, 1.30), (1.48, 1.36), (1.46, 1.44), (1.42, 1.50)]), (.72, [(1.0, .52), (1.02, .97), (1.55, 1.03), (1.60, 1.24), (1.58, 1.62), (1.40, 1.74)]),
                    (2.02, [*low, (1.54, 2.10), (1.22, 2.48)]), (3.55, [*low, (1.54, 2.10), (1.24, 2.48)]), (3.62, [*low, (1.56, 1.74), (1.46, 1.84)]), (L - .5, [*low, (1.56, 1.74), (1.46, 1.84)]), (L, [(.98, .80), (1.0, 1.0), (1.50, 1.06), (1.54, 1.26), (1.52, 1.66), (1.42, 1.74)])], 1.84)
    nose_hatches(v, (1.14, 2.05), .98)
    v.tube('Tow cable', [(-1.05, .02, 1.44), (-.80, .01, 1.30), (-.40, .14, 1.10), (0, .19, 1.03), (.40, .14, 1.10), (.80, .01, 1.30), (1.05, .02, 1.44)], .035, 'nose', (.70, .66, .58), 5)
    for s in (-1, 1):
        v.block('Roof cabinet', s * .56, 2.75, 2.80, .98, 1.0, .62, slope=.09)
        for k in (0, 1):
            v.block('Cabinet rib', s * .56, 2.25, 2.70 + k * .20, .80, .03, .05, tone='frame')
        v.block('Side door', s * 1.585, 4.6, 1.44, .05, .95, .52, tone='frame')
        v.block('Side locker', s * 1.585, 6.2, 1.44, .05, 1.5, .50, tone='frame')
    v.lathe('Fan cover', (1.33, 2.20, 2.42), [(-.10, .16), (.0, .20), (.10, .12)], 12, tone='frame', axis='y')
    # The radio mast at the right front corner, clear of the turning panel.
    v.block('Mast foot', 1.30, 1.55, 2.02, .36, .40, .62, tone='frame')
    v.tube('Mast', [(1.30, 1.55, 2.0), (1.30, 1.55, 4.6)], .085, 'paint', 'frame', 8)
    v.tube('Mast top', [(1.30, 1.55, 4.55), (1.30, 1.55, 6.3)], .055, 'nose', (.62, .66, .56), 7)
    for a in (.4, 1.45, 2.5):
        v.tube('Mast aerial', [(1.30 - .30 * cos(a), 1.55 - .45 * sin(a), 5.7), (1.30 + .30 * cos(a), 1.55 + .45 * sin(a), 5.7)], .012, 'steel', 'plain', 4)
    v.tube('Aerial', [(-1.35, 3.3, 2.3), (-1.35, 3.35, 4.2)], .012, 'steel', 'plain', 5)
    c = 5.75
    v.lathe('Turntable ring', (0, c, 1.80), [(0, 1.22), (.14, 1.22)], 24, axis='z', tone='frame')
    with v.turns('antenna', (0, c, 1.92)):
        v.lathe('Turntable', (0, c, 1.90), [(0, 1.12), (.16, 1.08), (.22, .96)], 22, axis='z', tone='frame')
        v.block('Antenna cabinet', 0, c + .20, 2.62, 1.80, 1.50, 1.10, slope=.06)
        for s in (-1, 1):
            v.block('Cabinet cover', s * .91, c + .20, 2.62, .05, 1.05, .74, tone='frame')
            v.lathe('Tilt joint', (s * .98, c - .42, 3.18), [(-.13, .19), (.13, .19)], 12, 'steel', 'plain')
        at = leaning((0, c - .18, 4.78), .17)
        w, h = 2.72, 2.95
        plate(v, 'Antenna frame', at, clipped(w, h, .02), .02, .20)
        slats(v, 'Antenna face', at, w - .12, h - .10, 26, -1)
        for x in (-1.0, -.35, .35, 1.0):
            plate(v, 'Frame rib', at, [(x - .05, -1.4), (x + .05, -1.4), (x + .05, 1.4), (x - .05, 1.4)], .18, .36, tone='frame')
        for z in (-1.0, 0, 1.0):
            plate(v, 'Frame bar', at, [(-1.25, z - .05), (1.25, z - .05), (1.25, z + .05), (-1.25, z + .05)], .18, .32, tone='frame')
        plate(v, 'Upper strip', at, [(-w / 2, 1.66), (w / 2, 1.66), (w / 2, 2.52), (-w / 2, 2.52)], -.20, -.04, 'radome', 'plain')
        plate(v, 'Upper strip rim', at, [(-w / 2 - .03, 1.63), (w / 2 + .03, 1.63), (w / 2 + .03, 2.55), (-w / 2 - .03, 2.55)], -.12, -.02, tone='frame')
        for x in (-.95, 0, .95):
            v.tube('Strip bracket', [at(x, .16, 1.38), at(x, .02, 1.95)], .045, 'steel', 'plain', 6)
        for s in (-1, 1):
            v.tube('Back stay', [at(s * .82, .26, .35), (s * .72, c + .80, 3.10)], .06, 'steel', 'plain', 7)
    number(v, '710', 7.95, 1.52, h=.36)


def sa11_cp(v):
    """The command post: the same chassis under one tall closed body. Whip aerials and a radio mast, no antenna panel."""
    low = [(1.0, .44), (1.02, .97), (1.56, 1.03), (1.60, 1.26)]
    L = 9.3
    roof = [*low, (1.57, 2.02), (1.04, 3.02)]
    buk_hull(v, L, [(0, [(1.02, 1.26), (1.04, 1.28), (1.46, 1.30), (1.48, 1.36), (1.46, 1.44), (1.42, 1.50)]), (.72, [(1.0, .52), (1.02, .97), (1.55, 1.03), (1.60, 1.24), (1.58, 1.62), (1.44, 1.78)]),
                    (2.35, roof), (5.25, roof), (6.35, [*low, (1.56, 1.76), (1.46, 1.90)]), (L - .5, [*low, (1.56, 1.76), (1.46, 1.90)]), (L, [(.98, .80), (1.0, 1.0), (1.50, 1.06), (1.54, 1.26), (1.52, 1.66), (1.42, 1.76)])], 1.90)
    nose_hatches(v, (1.24, 2.20), .93, .82)
    for s in (-1, 1):
        hoop(v, [(s * 1.35, 6.15, 2.05), (s * 1.38, 6.45, 2.50), (s * 1.38, 7.8, 2.50), (s * 1.38, 7.9, 1.90)])
        v.block('Side door', s * 1.585, 5.75, 1.46, .05, .80, .50, tone='frame')
        v.block('Side locker', s * 1.585, 7.4, 1.46, .05, 1.6, .50, tone='frame')
        # Intake louvres on the sloped shoulder.
        for y in (3.0, 3.6):
            v.slab('Shoulder louvre', [(s * 1.49, y - .22, 2.20), (s * 1.49, y + .22, 2.20), (s * 1.24, y + .22, 2.67), (s * 1.24, y - .22, 2.67)], .06, 'steel', 'plain', normal=(s * 1.0, 0, .53))
        v.tube('Aerial', [(s * 1.38, 1.30, 2.05), (s * 1.38, 1.30, 2.30)], .05, 'paint', 'frame', 7)
        v.tube('Aerial whip', [(s * 1.38, 1.30, 2.28), (s * 1.39, 1.36, 4.6)], .014, 'steel', 'plain', 5)
        v.hatch(s * .55, 2.85, 3.04, .30)
    v.block('Roof canopy', 0, 4.35, 3.12, 1.70, 1.35, .22, tone='frame', slope=.10)
    v.block('Roof box', -.35, 3.55, 3.16, .62, .50, .30, slope=.03)
    v.lathe('Roof vent', (.55, 3.62, 3.02), [(0, .16), (.16, .16), (.20, .10)], 12, 'steel', 'plain', axis='z')
    v.block('Mast foot', 0, 5.30, 2.95, .40, .40, .50, tone='frame')
    v.tube('Mast', [(0, 5.30, 2.9), (0, 5.30, 4.7)], .075, 'paint', 'frame', 8)
    v.tube('Mast top', [(0, 5.30, 4.65), (0, 5.30, 6.15)], .045, 'nose', (.62, .66, .56), 7)
    v.lathe('Mast cap', (0, 5.30, 6.13), [(0, .10), (.05, .10)], 10, 'steel', 'plain', axis='z')
    for k in range(4):
        a = pi / 4 + k * pi / 2
        v.tube('Mast aerial', [(0, 5.30, 5.45), (.55 * cos(a), 5.30 + .55 * sin(a), 4.95 if k % 2 else 5.62)], .014, 'steel', 'plain', 4)
    number(v, '700', 4.35, 1.62)


# ------------------------------------------------------------------------------------------ SA-10

def van(v, name, y, z, w, l, h):
    """A box body with cut roof edges, a door and joints."""
    a, b = w / 2, h / 2
    ring = [(a - .10, z - b), (a, z - b + .06), (a, z + b - .22), (a - .22, z + b)]
    small = [(p - .05, q) for p, q in ring]
    v.hull(name, [(y - l / 2, small), (y - l / 2 + .06, ring), (y + l / 2 - .06, ring), (y + l / 2, small)])


def sa10_sr(v):
    """The long-range radar: a very large flat antenna turning on a trailer behind its eight-wheeled tractor."""
    heavy_chassis(v, 9.3, [2.35, 4.35, 6.85, 8.45], 16)
    v.block('Tractor box', 0, 4.70, 2.10, 2.70, 1.45, 1.15, slope=.05)
    v.block('Engine deck', 0, 3.28, 2.02, 2.50, 1.36, 1.0, tone='frame', slope=.08)
    for s in (-1, 1):
        v.block('Engine louvre', s * 1.24, 3.28, 2.02, .06, .90, .50, 'steel', 'plain')
    v.lathe('Coupling', (0, 7.65, 1.50), [(0, .70), (.18, .62)], 18, 'steel', 'plain', axis='z')
    v.slab('Gooseneck', [(0, 6.3, 1.70), (0, 6.4, 2.02), (0, 8.9, 2.24), (0, 9.6, 2.20), (0, 10.2, 1.84), (0, 10.62, 1.25), (0, 10.75, .50), (0, 10.35, .50), (0, 10.0, 1.25), (0, 9.55, 1.80), (0, 8.9, 1.92)], 1.70)
    for s in (-1, 1):
        v.block('Gooseneck rail', s * .90, 7.9, 2.05, .06, 2.6, .12, tone='frame')
    v.block('Trailer bed', 0, 15.0, .80, 2.30, 8.8, .54, 'steel', 'plain')
    for s in (-1, 1):
        for y, l in ((11.75, 1.5), (13.55, 1.5), (15.2, 1.3)):
            v.block('Bed locker', s * 1.26, y, .84, .46, l, .58, tone='frame', slope=.03)
        for y in (10.85, 16.05):
            v.block('Outrigger', s * 1.62, y, 1.02, .44, .24, .22, 'steel', 'plain')
            v.tube('Jack', [(s * 1.80, y, 1.35), (s * 1.80, y, .10)], .09, 'steel', 'plain', 8)
            v.lathe('Jack foot', (s * 1.80, y, 0), [(0, .30), (.08, .28), (.12, .10)], 10, 'steel', 'plain', axis='z')
        for y in (17.0, 18.75):
            v.wheel(s * 1.24, y, .72, .50, 16)
        v.hull_free('Trailer guard', [(s * a, y, z) for z in (1.50, 1.56) for a, y in ((.98, 16.15), (1.52, 16.15), (1.52, 19.75), (.98, 19.75))], 'paint', 'frame')
    van(v, 'Equipment van', 17.95, 2.52, 2.96, 3.35, 1.95)
    panels(v, (16.95, 17.85, 18.75), ((1.48, 1.65), (1.48, 3.24)))
    v.block('Van door', 0, 19.64, 2.45, .90, .04, 1.45, tone='frame')
    v.block('Rear bumper', 0, 20.0, 1.10, 2.8, .40, .36, 'steel', 'plain')
    for s in (-1, 1):
        v.block('Van louvre', s * 1.49, 19.1, 2.75, .04, .55, .50, 'steel', 'plain')
    c = 13.2
    v.lathe('Trailer ring', (0, c, 1.05), [(0, 1.05), (.32, 1.0)], 24, axis='z', tone='frame')
    with v.turns('antenna', (0, c, 1.37)):
        v.lathe('Turntable', (0, c, 1.36), [(0, .96), (.24, .96)], 24, 'steel', 'plain', axis='z')
        van(v, 'Antenna cabin', c + .05, 2.50, 2.72, 4.85, 1.85)
        panels(v, (c - 1.2, c + .2, c + 1.4), ((1.36, 1.68), (1.36, 3.18)))
        for s in (-1, 1):
            v.block('Cabin panel', s * 1.365, c - 1.80, 2.45, .05, .80, 1.05, tone='frame')
        y = c - 1.92
        v.hull('Antenna neck', [(y - .32, [(1.30, 2.6), (1.30, 3.30), (1.10, 4.30)]), (y + .42, [(1.30, 2.6), (1.30, 3.45), (1.10, 4.30)])])
        for s in (-1, 1):
            v.slab('Neck brace', [(s * 1.0, y + .40, 3.35), (s * 1.0, y + 1.5, 3.40), (s * 1.0, y + .30, 4.20)], .10, 'paint', 'frame')
        at = leaning((0, y, 6.16), 0)
        w, h = 5.75, 4.28
        plate(v, 'Antenna rim', at, clipped(w, h, .80), -.10, .10, tone='frame')
        for f in (-1, 1):
            slats(v, 'Antenna face', lambda x, d, z, f=f: at(x, d + f * .18, z), w - .10, h - .10, 26, f, .80, .07)
            # The plain middle strip and the two joints of the folding wings.
            for x in (-1.36, 1.36):
                plate(v, 'Wing joint', at, [(x - .045, -h / 2 + .1), (x + .045, -h / 2 + .1), (x + .045, h / 2 - .1), (x - .045, h / 2 - .1)], *sorted((f * .10, f * .205)), tone='frame')
        # The two long arms fore and aft over the top edge, each with its small horn.
        v.block('Arm hinge', 0, y, 8.46, .70, .44, .40, tone='frame', slope=.04)
        for f in (-1, 1):
            v.tube('Horn arm', [(0, y + f * .15, 8.56), (0, y + f * 4.85, 8.18)], .075, 'steel', 'plain', 7, end=.05)
            for s in (-1, 1):
                v.tube('Horn arm brace', [(s * .28, y + f * .15, 8.50), (0, y + f * 2.2, 8.40)], .035, 'steel', 'plain', 5)
            v.block('Horn', 0, y + f * 4.90, 8.04, .34, .30, .30, 'radome', COVER, slope=.05)
    number(v, '507', 17.4, 2.42, 'Equipment van', .50)


def sa10_tr(v):
    """The tracking radar: one flat antenna leaning back on the roof of an eight-wheeled truck, crew van behind."""
    heavy_chassis(v, 13.0, [1.95, 4.05, 8.1, 9.9])
    van(v, 'Antenna cabin', 5.65, 2.55, 2.94, 3.80, 2.02)
    panels(v, (4.55, 5.55, 6.55), ((1.47, 1.66), (1.47, 3.30)))
    van(v, 'Crew van', 10.35, 2.66, 3.04, 5.10, 2.18)
    panels(v, (8.9, 10.2, 11.5), ((1.52, 1.68), (1.52, 3.50)))
    for s in (-1, 1):
        v.block('Cabin door', s * 1.475, 6.95, 2.40, .04, .56, 1.40, tone='frame')
        v.block('Van door', s * 1.525, 8.35, 2.45, .04, .60, 1.50, tone='frame')
        v.block('Van louvre', s * 1.53, 12.2, 2.9, .04, .80, .50, 'steel', 'plain')
        for k in range(4):
            v.block('Ladder rung', s * 1.60, 7.60, 1.75 + k * .36, .05, .34, .04, 'steel', 'plain')
        for y in (3.35, 7.05):
            v.block('Outrigger', s * 1.60, y, 1.20, .40, .24, .20, 'steel', 'plain')
            v.tube('Jack', [(s * 1.72, y, 1.30), (s * 1.72, y, .10)], .08, 'steel', 'plain', 8)
            v.lathe('Jack foot', (s * 1.72, y, 0), [(0, .26), (.08, .24), (.12, .10)], 10, 'steel', 'plain', axis='z')
    v.block('Rear bumper', 0, 13.0, 1.18, 2.8, .16, .30, 'steel', 'plain')
    v.block('Mast foot', 1.32, 3.45, 2.45, .30, .34, 1.70, tone='frame')
    v.tube('Mast', [(1.32, 3.45, 3.2), (1.32, 3.45, 5.2)], .075, 'paint', 'frame', 8)
    v.tube('Mast top', [(1.32, 3.45, 5.15), (1.32, 3.45, 7.0)], .045, 'nose', (.62, .66, .56), 7)
    c = 5.45
    with v.turns('antenna', (0, c, 3.60)):
        v.lathe('Turntable', (0, c, 3.54), [(0, .98), (.22, .92), (.26, .80)], 22, axis='z', tone='frame')
        lean = .46
        w, h = 2.86, 4.15
        at = leaning((0, c + .10, 5.78), lean)
        plate(v, 'Antenna body', at, clipped(w, h, .30), .02, .34)
        plate(v, 'Antenna cover', at, clipped(w - .16, h - .16, .28), -.045, .05, 'radome', 'plain')
        for z in (-1.2, 0, 1.2):
            plate(v, 'Cover joint', at, [(-w / 2 + .14, z - .02), (w / 2 - .14, z - .02), (w / 2 - .14, z + .02), (-w / 2 + .14, z + .02)], -.054, 0, 'radome', (.62, .64, .58))
        for x in (-.85, .85):
            plate(v, 'Back rib', at, [(x - .07, -1.8), (x + .07, -1.8), (x + .07, 1.7), (x - .07, 1.7)], .30, .48, tone='frame')
            for z in (-.3, 1.35):
                plate(v, 'Back fitting', at, [(x + .22 * cos(2 * pi * j / 10), z + .22 * sin(2 * pi * j / 10)) for j in range(10)], .32, .56, 'steel', 'plain')
        plate(v, 'Antenna foot', at, [(-.95, -2.06), (.95, -2.06), (.80, -1.30), (-.80, -1.30)], .28, .85, tone='frame')
        for s in (-1, 1):
            v.tube('Back stay', [at(s * .85, .44, .55), (s * .62, c + .72, 3.74)], .065, 'steel', 'plain', 8)
    number(v, '504', 11.0, 2.75, 'Crew van', .50)


KUB = [{'url': 'https://www.ausairpower.net/APA-Engagement-Fire-Control.html', 'use': 'exterior photographs of the 1S91: outline of both antennas, hull side, front'},
       {'url': 'https://tank-afv.com/coldwar/ussr/1s91.php', 'use': 'side profile illustration: proportions read off at the published length'}]
KUB_TEL = [{'url': 'https://www.ausairpower.net/APA-Legacy-SAM-TEL-TL.html', 'use': 'exterior photographs of the 2P25: hull, rails, missile outline'},
           {'url': 'https://tank-afv.com/coldwar/ussr/2K12-Kub.php', 'use': 'side profile illustration: proportions read off at the published length'}]
OSA = [{'url': 'https://www.ausairpower.net/APA-9K33-Osa.html', 'use': 'exterior photographs: hull, wheels, turret, antenna covers and missile boxes from four sides'}]
BUK = [{'url': 'https://www.ausairpower.net/APA-9K37-Buk.html', 'use': 'exterior photographs of the 9S18M1 and the 9S470 command post'}]
S300 = [{'url': 'https://www.ausairpower.net/APA-Grumble-Gargoyle.html', 'use': 'exterior photographs of the 64N6 and 30N6 vehicles and an outline drawing of the 64N6E train'}]
# id: name, build, length, width, caveats, references
VEHICLES = {
    'sa6-str': ('1S91 Straight Flush (SA-6 radar)', sa6_str, 7.38, 3.73, ['Both antennas turn together here; fittings and rails are simplified.'], KUB),
    'sa6-tel': ('2P25 launcher (SA-6)', sa6_tel, 7.389, 3.20, ['Missiles sit a little further back than in photographs, so the vehicle keeps its published overall length.'], KUB_TEL),
    'sa8': ('9A33 Osa (SA-8)', sa8, 9.14, 2.80, ['Drawn with the search antenna raised; its open lattice is a closed shell here.'], OSA),
    'sa11-sr': ('9S18M1 Snow Drift (SA-11 search radar)', sa11_sr, 9.59, 3.25, ['Drawn from photographs of the front and one side; the rear deck and the height of the raised antenna are estimates.'], BUK),
    'sa11-cp': ('9S470M1 command post (SA-11)', sa11_cp, 9.3, 3.25, ['Radio mast shortened; the rear deck is an estimate.'], BUK),
    'sa10-sr': ('64N6E Big Bird (SA-10 search radar)', sa10_sr, 20.2, 5.75, ['Antenna raised for use. Tractor and trailer proportions are read off one outline drawing and fitted to the published overall size.'], S300),
    'sa10-tr': ('30N6 Flap Lid (SA-10 tracking radar)', sa10_tr, 13.02, 3.92, ['The truck-mounted version, not the one on a tall mast. Only the antenna turns here; overall length is an estimate from photographs.'], S300),
}
assert not set(VEHICLES) & set(GROUND)


def lighter(make):
    def run(v):
        v.material('radome', 'antenna cover', FACE, 0, .7)
        make(v)
    return run


if __name__ == '__main__':
    folder, ids = output_folder(list(VEHICLES))
    table = {key: (name, lighter(make), *rest) for key, (name, make, *rest) in VEHICLES.items()}
    for one in ids:
        build(folder, one, table, '../create_sam_vehicles.py')

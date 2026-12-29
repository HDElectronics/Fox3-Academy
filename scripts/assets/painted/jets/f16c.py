"""F-16C exterior."""
IDS = ['f16c']
import sys
from math import cos, pi, sin, radians
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
import numpy as np
from shapes import Model, ellipse, lerp, monotone

ID, OUT = sys.argv[sys.argv.index('--') + 1:][:2]; out = Path(OUT)
m = Model('f16c', 15.1)
E = lambda y, w, zb, zt: ellipse(y, w, zb, zt, zm=(zb + zt) / 2 - .02)
# Canopy: (y, half width, height, sill z). The bubble, its bow and the fixed rear pane share these.
CAN = [(2.70, .02, .015, .628), (2.90, .19, .135, .637), (3.20, .325, .32, .648), (3.60, .415, .53, .660), (4.10, .455, .695, .675), (4.60, .460, .745, .690), (5.10, .445, .70, .715), (5.60, .40, .555, .765), (6.00, .33, .365, .83), (6.36, .235, .165, .905)]
can = lambda y: monotone([c[0] for c in CAN], [c[1:] for c in CAN], np.atleast_1d(y))[0]
def tub(y, floor, rest):
    w, h, s = can(y); return (y, [(0, floor), (w * .80, floor + .01), (w * .985, s), *rest])
low = lambda a: a
m.body('Fuselage', [
    E(.50, .010, -.010, .010), E(.56, .052, -.050, .056), E(.75, .148, -.136, .160), E(1.05, .262, -.232, .285), E(1.40, .358, -.298, .392), E(1.75, .430, -.336, .478), E(2.30, .512, -.362, .578), E(2.90, .570, -.370, .636),
    tub(3.12, .60, [(.565, .40), (.592, .14), (.545, -.10), (.40, -.27), (.20, -.36), (0, -.372)]),
    tub(3.22, .22, [(.570, .40), (.602, .14), (.550, -.10), (.41, -.27), (.21, -.36), (0, -.373)]),
    tub(4.10, .16, [(.612, .37), (.690, .135), (.600, -.03), (.455, -.24), (.24, -.352), (0, -.372)]),
    tub(4.80, .16, [(.655, .36), (.785, .130), (.640, .005), (.490, -.21), (.26, -.342), (0, -.368)]),
    tub(5.36, .16, [(.700, .36), (.880, .125), (.690, .02), (.515, -.20), (.27, -.342), (0, -.370)]),
    tub(5.46, .72, [(.710, .36), (.900, .125), (.700, .02), (.520, -.20), (.275, -.343), (0, -.372)]),
    (6.05, [(0, .86), (.21, .855), (.335, .80), (.775, .35), (1.02, .118), (.790, .03), (.560, -.205), (.30, -.36), (0, -.39)]),
    (6.42, [(0, 1.03), (.20, .985), (.42, .78), (.830, .345), (1.10, .112), (.850, .01), (.595, -.23), (.32, -.39), (0, -.42)]),
    (6.90, [(0, 1.015), (.22, .965), (.50, .73), (.890, .335), (1.20, .105), (.920, -.01), (.635, -.27), (.34, -.43), (0, -.46)]),
    (7.60, [(0, .975), (.23, .925), (.565, .685), (.960, .322), (1.31, .092), (1.01, -.04), (.70, -.32), (.365, -.50), (0, -.53)]),
    (8.60, [(0, .930), (.235, .880), (.605, .662), (1.00, .310), (1.33, .080), (1.05, -.06), (.74, -.355), (.385, -.535), (0, -.57)]),
    (9.80, [(0, .880), (.235, .832), (.602, .632), (.985, .295), (1.31, .070), (1.03, -.07), (.725, -.375), (.375, -.55), (0, -.585)]),
    (11.0, [(0, .815), (.235, .768), (.565, .585), (.905, .275), (1.22, .068), (.955, -.07), (.675, -.38), (.352, -.55), (0, -.59)]),
    (11.7, [(0, .765), (.232, .722), (.530, .548), (.800, .255), (1.08, .066), (.840, -.075), (.625, -.38), (.332, -.548), (0, -.588)]),
    (12.3, [(0, .715), (.228, .675), (.495, .508), (.675, .245), (.86, .060), (.700, -.10), (.565, -.37), (.305, -.538), (0, -.582)]),
    (13.0, [(0, .660), (.225, .620), (.455, .460), (.600, .240), (.655, .040), (.600, -.15), (.475, -.36), (.255, -.520), (0, -.570)]),
    (13.8, [(0, .610), (.222, .568), (.415, .425), (.540, .232), (.580, .030), (.538, -.18), (.412, -.375), (.222, -.508), (0, -.550)]),
], around=7, step=.11, sharp={4: [(3.2, 0), (4.4, 1), (12.0, 1), (12.9, 0)], 2: [(3.0, 0), (3.12, 1), (5.5, 1), (6.05, 0)], 1: [(3.0, 0), (3.12, 1), (5.5, 1), (6.05, 0)]})

# Radome seam ring and nose probe.
m.tube('Nose probe', [(-.0, .006), (.05, .010), (.22, .013), (.30, .019), (.52, .028)], 12, caps=('skin', None))

# Belly intake: outer skin, a round lip, a long dark duct with the fan face at its end.
IN = [(4.22, .560, -1.030, -.472, .74), (4.55, .590, -1.058, -.430, .74), (5.2, .620, -1.072, -.36, .72), (6.4, .632, -1.060, -.30, .70), (7.6, .632, -1.015, -.26, .70), (8.8, .622, -.945, -.24, .72), (10.0, .590, -.835, -.22, .78), (11.0, .520, -.715, -.22, .86), (11.9, .380, -.610, -.24, 1), (12.4, .20, -.575, -.30, 1)]
def oval(y, w, zb, zt, p, grow=0.0, lean=.17, n=44, dy=0.0):
    out = []
    zm = (zb + zt) / 2 + .03
    for j in range(n):
        a = 2 * pi * j / n - pi / 2; s, c = sin(a), cos(a); q = p if s < 0 else .86
        x = (w + grow) * np.sign(c) * abs(c) ** q; z = zm + ((zt - zm + grow) if s > 0 else (zm - zb + grow)) * np.sign(s) * abs(s) ** q
        out.append((x, y + dy + lean * (zt - z) / (zt - zb), z))
    return out
ys = np.concatenate([np.linspace(4.24, 4.9, 7), np.linspace(5.05, 12.4, 46)]); tab = monotone([s[0] for s in IN], [s[1:] for s in IN], ys)
lean = lambda y: .17 * max(0, 1 - (y - 4.22) / 1.6)
lipn = [(-.050, .16), (-.046, .06), (-.036, .018), (-.020, .0), (-.006, .004)]
first = tuple(IN[0][1:])
m.grid('Intake', [oval(4.22, *first, grow=g, dy=d) for g, d in lipn] + [oval(y, *t, lean=lean(y)) for y, t in zip(ys, tab)], True, outside='axis', angle=50)
duct = []
for k in range(12):
    t = k / 11; y = 4.36 + 2.5 * t; w, zb, zt = lerp(.512, .43, t), lerp(-.984, -.80, t), lerp(-.518, .02, t) if t > .3 else lerp(-.518, -.46, t / .3) * 1.0
    duct.append(oval(y, w, zb, zt if t <= .3 else lerp(-.46, -.02, (t - .3) / .7), .74 + .26 * t, lean=.17 * (1 - t)))
m.grid('Intake duct', duct, True, 'dark', 60, False, outside='inward'); m.cap('Intake fan', duct[-1], 'dark', (0, -1, 0))
m.box('Intake strut', (0, 5.0, -.74), (.05, 1.1, .60), 'dark', .02)
m.plate('Splitter', [(-.50, 4.06, -.448), (.50, 4.06, -.448), (.56, 4.9, -.43), (-.56, 4.9, -.43)], .016, (0, 0, 1), bevel=.004)
m.box('Diverter', (0, 4.75, -.40), (.70, .9, .09), 'dark', .02)

# Wing: 40 degree leading edge, straight trailing edge, short tip.
lead = lambda x: 10.42 - (4.57 - x) * .839
wing = [(1.02, lead(1.02), 11.55, .070, .095), (1.30, lead(1.30), 11.55, .067, .090), (2.2, lead(2.2), 11.545, .057, .070), (3.4, lead(3.4), 11.54, .043, .046), (4.57, lead(4.57), 11.53, .030, .026)]
for s, w in ((-1, 'port'), (1, 'starboard')):
    m.foil('Wing ' + w, wing, s, gap=.30)
    # Root fairing: the upper skin sweeps from the shoulder onto the wing.
    m.box('Tip rail ' + w, (s * 4.625, 10.55, .030), (.085, 2.45, .075), bevel=.022)
    m.plate('Tip rail nose ' + w, [(s * 4.625, 9.325, .065), (s * 4.625, 9.05, .030), (s * 4.625, 9.325, -.005)], .07, (1, 0, 0), bevel=.02)
    # Tail: ten degrees of droop.
    drop = .176
    tp = [(.80, 11.98, 14.52, .03, .062), (.97, 12.13, 14.56, .0, .058), (2.62, 13.50, 14.60, -.29, .022), (2.80, 13.70, 14.42, -.322, .016)]
    m.foil('Tailplane ' + w, tp, s, gap=.30)
    # Shelf with the split speedbrake at its end.
    def slab(y, x0, x1, z0, z1, r=.03, n=5):
        pts = []
        for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, pi / 2), (x0 + r, z0 + r, pi), (x1 - r, z0 + r, 3 * pi / 2)):
            for k in range(n): a = a0 + pi / 2 * k / (n - 1); pts.append((s * (cx + r * cos(a)), y, cz + r * sin(a)))
        return pts
    shelf = [(11.75, .52, .98, -.02, .15, .03), (12.2, .52, .965, -.075, .185, .05), (12.9, .52, .945, -.10, .195, .055), (13.5, .54, .925, -.095, .185, .05), (14.1, .565, .895, -.06, .145, .035), (14.62, .59, .86, .015, .060, .015)]
    m.grid('Shelf ' + w, [slab(*[lerp(p, q, k / 4) for p, q in zip(a, b)]) for a, b in zip(shelf, shelf[1:]) for k in range(4)] + [slab(*shelf[-1])], True, outside='axis', caps=('skin', 'skin'), angle=45)
    m.foil('Ventral ' + w, [(0, 10.95, 12.72, 0, .028), (.70, 11.62, 12.62, 0, .016)], 1, upright=True, gap=.35)
    # Lay the ventral fin out at 15 degrees from the belly corner.
    for part in m.parts:
        if part['name'].startswith('Ventral ' + w) and not part.get('laid'):
            part['laid'] = True; a = radians(15)
            part['v'] = [(s * (.44 + p[2] * sin(a) + p[0] * cos(a)), p[1], -.44 - p[2] * cos(a) + p[0] * sin(a) * -1) for p in part['v']]; o = part['flip']
            if callable(o):
                d = o((0, 0, 0)); part['flip'] = lambda p, d=d, a=a, s=s: (s * (d[0] * cos(a) + d[2] * sin(a)), d[1], -d[2] * cos(a) - d[0] * sin(a))
    # Small fittings a pilot knows: launcher pylons, chine lights, warning antennas, vents.
    for x, y0, y1, z1 in ((3.05, 9.05, 10.75, -.27),):
        m.plate(f'Pylon {w}', [(s * x, y0 + .28, .02), (s * x, y0, z1 + .05), (s * x, y0 + .12, z1), (s * x, y1 - .15, z1), (s * x, y1 + .25, .0)], .085, (1, 0, 0), bevel=.024)
        m.box(f'Launcher {w}', (s * x, 9.95, z1 - .045), (.09, 2.35, .095), bevel=.025)
    m.rod('Air data probe ' + w, (s * .335, 1.36, .02), (s * .40, 1.40, .02), .022, .009, 10)
    for y, z in ((1.98, .52), (2.10, .555)):                                   # interrogator blades ahead of the canopy
        x = .15; m.plate(f'Blade {w} {y}', [(s * x, y, z - .01), (s * x, y + .06, z + .10), (s * x, y + .13, z + .10), (s * x, y + .17, z - .01)], .014, (1, 0, 0), bevel=.004)
    m.rod('Warning antenna ' + w, (s * 4.02, lead(4.02) - .05, .035), (s * 4.02, lead(4.02) + .35, .035), .035, .055, 12)
    m.box('Intake light ' + w, (s * .628, 5.35, -.70), (.035, .16, .05), bevel=.014)

# Gun port trough on the left shoulder.
m.box('Gun fairing', (-.80, 5.95, .305), (.16, 1.0, .10), bevel=.045)

# Fin on its long root fairing.
fin = [(.70, 10.42, 13.98, 0, .085), (1.02, 10.80, 13.99, 0, .078), (2.4, 12.27, 14.31, 0, .048), (3.30, 13.23, 14.52, 0, .030), (3.42, 13.42, 14.50, 0, .020)]
m.foil('Fin', fin, 1, upright=True, gap=.30)
root = [(9.55, .035, .74, .895, 1), (10.2, .12, .66, .955, 1), (11.0, .165, .58, .985, .8), (12.4, .175, .52, .985, .75), (13.6, .175, .50, .975, .75), (14.25, .165, .54, .950, .75), (14.52, .150, .60, .920, .8)]
m.body('Fin root', [ellipse(y, w, zb, zt, up=p, dn=p) for y, w, zb, zt, p in root], around=3, step=.22, caps=(None, 'dark'))
m.rod('Tail light', (0, 14.50, .76), (0, 14.58, .76), .035, .02, 12)
m.box('Fin antenna', (0, 14.46, 3.05), (.055, .26, .11), bevel=.02)
m.rod('Spine antenna', (0, 7.25, .97), (0, 7.45, 1.0), .05, .05, 8)
m.plate('Spine blade', [(0, 7.55, .94), (0, 7.68, 1.17), (0, 7.80, 1.17), (0, 7.88, .94)], .022, (1, 0, 0), bevel=.006)
m.plate('Chin blade', [(0, 3.35, -.36), (0, 3.45, -.52), (0, 3.56, -.52), (0, 3.62, -.36)], .020, (1, 0, 0), bevel=.005)

# Exhaust: petals with gaps, a thick lip, the hot inside.
seg = 72; petals = 18
def petal(y, r, gap):
    ring = []
    for j in range(seg):
        a = 2 * pi * j / seg; k = (j % 4); rr = r * (1 - (gap if k == 0 else 0)); ring.append((rr * cos(a), y, .03 + rr * sin(a)))
    return ring
m.grid('Exhaust collar', [petal(y, r, 0) for y, r in ((13.55, .60), (13.72, .604), (13.80, .600), (13.86, .588))], True, 'metal', outside='axis')
m.grid('Exhaust petals', [petal(y, r, g) for y, r, g in ((13.83, .585, .0), (13.90, .583, .03), (14.12, .572, .035), (14.36, .545, .035), (14.58, .508, .035), (14.76, .474, .03), (14.80, .466, .02))], True, 'metal', 14, outside='axis')
m.grid('Exhaust lip', [petal(14.80, .466, .02), petal(14.803, .452, 0), petal(14.76, .442, 0)], True, 'metal', 60, outside=lambda p: (0, 1, 0), solid=False)
m.grid('Exhaust inside', [petal(y, r, g) for y, r, g in ((14.76, .442, .0), (14.5, .455, .04), (14.2, .475, .04), (13.9, .500, .04), (13.7, .50, 0), (13.3, .49, 0), (12.9, .48, 0))], True, 'hot', 40, False, outside='inward')
m.grid('Flame holder', [petal(12.92, .48, 0), petal(12.90, .30, 0), petal(12.98, .27, 0), petal(12.98, .16, 0), petal(12.90, .13, 0), petal(12.90, .01, 0)], True, 'hot', 25, False, outside=lambda p: (0, 1, 0))

# Cockpit: seat, pilot, panel, sight glass, consoles, sill and bow.
def frame(y, lean=0.0, grow=.0, n=28):
    pts = []
    for j in range(n + 1):
        a = pi * j / n; k = sin(a); w, h, z = can(y + lean * k); pts.append(((w + grow) * cos(a), y + lean * k, z + (h + grow) * k))
    return pts
rows = [frame(y) for y in np.concatenate([np.linspace(2.702, 3.2, 8), np.linspace(3.29, 6.36, 34)])]
gl = [r for r in rows]
m.grid('Canopy glass', gl, False, 'glass', 80, False, outside=lambda p: (p[0], 0, p[2] - .5))
def band(name, y, width, lean, lift=.010, mat='skin'):
    a, b, c, d = frame(y - width / 2, lean, 0), frame(y - width / 2, lean, lift), frame(y + width / 2, lean, lift), frame(y + width / 2, lean, 0)
    m.grid(name, [a, b, c, d], False, mat, 30, False, outside=lambda p: (p[0], (p[1] - y) * .1, p[2] - .5))
    i0, i1 = frame(y - width / 2, lean, -.012), frame(y + width / 2, lean, -.012)
    m.grid(name + ' inside', [i0, i1], False, 'pit', 30, False, outside=lambda p: (-p[0], 0, .5 - p[2]))
band('Canopy bow', 5.18, .10, .06)
band('Canopy end', 6.33, .06, 0)
for s in (-1, 1):
    ysl = np.linspace(2.72, 6.34, 44); q = [can(y) for y in ysl]
    m.grid('Canopy sill', [[(s * (w - .018), y, z + .045), (s * (w + .010), y, z + .043), (s * (w + .016), y, z - .035)] for y, (w, h, z) in zip(ysl, q)], False, 'skin', 60, False, outside=lambda p, s=s: (s, 0, .4))
    m.box('Console', (s * .315, 4.30, .40), (.19, 1.35, .10), 'pit', .012)
    m.box('Console switches', (s * .315, 4.25, .457), (.15, 1.05, .016), 'pit', .004)
m.plate('Panel', [(-.36, 3.70, .34), (.36, 3.70, .34), (.34, 3.60, .72), (.21, 3.58, .80), (-.21, 3.58, .80), (-.34, 3.60, .72)], .04, (0, 1, .22), 'pit', .008)
m.plate('Glare shield', [(-.36, 3.64, .725), (-.23, 3.66, .822), (.23, 3.66, .822), (.36, 3.64, .725), (.30, 3.22, .69), (-.30, 3.22, .69)], .02, (0, -.25, 1), 'pit', .006)
m.box('Sight box', (0, 3.52, .835), (.16, .28, .07), 'pit', .012)
m.plate('Sight glass', [(-.08, 3.46, .86), (.08, 3.46, .86), (.08, 3.63, 1.055), (-.08, 3.63, 1.055)], .008, (0, .76, -.65), 'glass')
for s in (-1, 1): m.rod('Sight post', (s * .085, 3.47, .85), (s * .085, 3.64, 1.055), .006, seg=6, mat='pit')
R = lambda a: [[1, 0, 0], [0, cos(a), sin(a)], [0, -sin(a), cos(a)]]           # tips the top aft
rec = radians(30)
m.box('Seat pan', (0, 4.20, .40), (.42, .46, .16), 'pit', .03)
m.box('Seat back', (0, 4.62, .76), (.44, .13, .95), 'pit', .03, R(rec))
m.box('Head box', (0, 4.86, 1.215), (.34, .13, .22), 'pit', .03, R(rec))
for s in (-1, 1): m.box('Seat side', (s * .215, 4.57, .72), (.03, .20, .86), 'pit', .01, R(rec))
def blob(name, c, r, mat, n=(18, 12), k=None):
    rows = []
    for i in range(n[1] + 1):
        a = pi * i / n[1]; ring = []
        for j in range(n[0]):
            b = 2 * pi * j / n[0]; p = np.array([sin(a) * cos(b), sin(a) * sin(b), cos(a)]); p = k(p) if k else p; ring.append(tuple(np.array(c) + p * r))
        rows.append(ring)
    m.grid(name, rows, True, mat, 60, True, outside='centre')
blob('Helmet', (0, 4.70, 1.185), (.130, .155, .150), 'helmet')
blob('Visor', (0, 4.655, 1.180), (.122, .145, .092), 'visor')
m.rod('Mask', (0, 4.53, 1.115), (0, 4.60, 1.135), .045, .065, 12, 'pit')
m.rod('Hose', (0, 4.53, 1.10), (-.10, 4.40, .84), .018, seg=8, mat='pit')
blob('Torso', (0, 4.56, .84), (.215, .15, .26), 'suit')
for s in (-1, 1):
    m.rod('Upper arm', (s * .215, 4.60, .98), (s * .275, 4.40, .70), .062, .052, 10, 'suit'); m.rod('Forearm', (s * .275, 4.40, .70), (s * .27, 4.12, .60), .050, .038, 10, 'suit'); blob('Glove', (s * .27, 4.07, .59), (.045, .055, .04), 'suit', (10, 6))
    m.rod('Thigh', (s * .10, 4.40, .56), (s * .13, 3.88, .60), .085, .07, 10, 'suit'); m.rod('Shin', (s * .13, 3.88, .60), (s * .12, 3.56, .30), .06, .05, 10, 'suit')

if 'dry' in sys.argv: sys.exit()
m.finish(out, texels=4096, hide=('Canopy glass', 'Exhaust inside', 'Exhaust inside', 'Flame holder', 'Exhaust lip', 'Intake duct', 'Intake fan'))
if 'preview' in sys.argv:
    m.preview(str(out / 'p'), [(38, 16, 21, (0, 8, .3), 36), (90, 3, 26, (0, 7.6, .6), 34), (180, 89.9, 30, (0, 7.6, 0), 32), (140, 12, 15, (0, 5.5, .3), 36), (205, -28, 20, (0, 7, 0), 36), (0, 6, 12, (0, 13, .4), 40), (120, 20, 5.2, (0, 4.4, .8), 40), (20, 18, 7.5, (0, 12.8, .5), 40)])

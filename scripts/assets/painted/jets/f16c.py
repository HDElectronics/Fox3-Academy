"""F-16C exterior."""
IDS = ['f16c']
import sys
from math import cos, pi, sin, radians
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
import numpy as np
from shapes import Model, ellipse, lerp, monotone
from flying import cockpit, canopy, pylon, fins, nozzle
from running import gear

ID, OUT = sys.argv[sys.argv.index('--') + 1:][:2]; out = Path(OUT)
m = Model('f16c', 15.1)
E = lambda y, w, zb, zt: ellipse(y, w, zb, zt, zm=(zb + zt) / 2 - .02)
# Canopy: (y, half width, height, sill z). The bubble, its bow and the fixed rear pane share these.
CAN = [(2.70, .02, .015, .628), (2.90, .19, .135, .637), (3.20, .325, .32, .648), (3.60, .415, .53, .660), (4.10, .455, .695, .675), (4.60, .460, .745, .690), (5.10, .445, .70, .715), (5.60, .40, .555, .765), (6.00, .33, .365, .83), (6.36, .235, .165, .905)]
can = lambda y: monotone([c[0] for c in CAN], [c[1:] for c in CAN], np.atleast_1d(y))[0]
def tub(y, floor, rest):
    w, h, s = can(y); return (y, [(0, floor), (w * .80, floor + .01), (w * .985, s), *rest])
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
], around=4, step=.148, sharp={4: [(3.2, 0), (4.4, 1), (12.0, 1), (12.9, 0)], 2: [(3.0, 0), (3.12, 1), (5.5, 1), (6.05, 0)], 1: [(3.0, 0), (3.12, 1), (5.5, 1), (6.05, 0)]})

# Radome seam ring and nose probe.
m.tube('Nose probe', [(-.0, .006), (.05, .010), (.22, .013), (.30, .019), (.52, .028)], 12, caps=('skin', None))

# Belly intake: outer skin, a round lip, a dark recess.
IN = [(4.22, .560, -1.030, -.472, .74), (4.55, .590, -1.058, -.430, .74), (5.2, .620, -1.072, -.36, .72), (6.4, .632, -1.060, -.30, .70), (7.6, .632, -1.015, -.26, .70), (8.8, .622, -.945, -.24, .72), (10.0, .590, -.835, -.22, .78), (11.0, .520, -.715, -.22, .86), (11.9, .380, -.610, -.24, 1), (12.4, .20, -.575, -.30, 1)]
def oval(y, w, zb, zt, p, grow=0.0, lean=.17, n=44, dy=0.0):
    out = []
    zm = (zb + zt) / 2 + .03
    for j in range(n):
        a = 2 * pi * j / n - pi / 2; s, c = sin(a), cos(a); q = p if s < 0 else .86
        x = (w + grow) * np.sign(c) * abs(c) ** q; z = zm + ((zt - zm + grow) if s > 0 else (zm - zb + grow)) * np.sign(s) * abs(s) ** q
        out.append((x, y + dy + lean * (zt - z) / (zt - zb), z))
    return out
ys = np.concatenate([np.linspace(4.24, 4.9, 7), np.linspace(5.05, 12.4, 22)]); tab = monotone([s[0] for s in IN], [s[1:] for s in IN], ys)
lean = lambda y: .17 * max(0, 1 - (y - 4.22) / 1.6)
lipn = [(-.050, .16), (-.046, .06), (-.036, .018), (-.020, .0), (-.006, .004)]
first = tuple(IN[0][1:])
m.grid('Intake', [oval(4.22, *first, grow=g, dy=d) for g, d in lipn] + [oval(y, *t, lean=lean(y)) for y, t in zip(ys, tab)], True, outside='axis', angle=50)
duct = []
for k in range(12):
    t = k / 11; y = 4.36 + 2.5 * t; w, zb, zt = lerp(.512, .43, t), lerp(-.984, -.80, t), lerp(-.518, .02, t) if t > .3 else lerp(-.518, -.46, t / .3) * 1.0
    duct.append(oval(y, w, zb, zt if t <= .3 else lerp(-.46, -.02, (t - .3) / .7), .74 + .26 * t, lean=.17 * (1 - t)))
m.grid('Intake duct', duct, True, 'dark', 60, False, outside='inward'); m.cap('Intake shadow', duct[-1], 'dark', (0, -1, 0))
m.box('Intake strut', (0, 5.0, -.74), (.05, 1.1, .60), 'dark', .02)
m.plate('Splitter', [(-.50, 4.06, -.448), (.50, 4.06, -.448), (.56, 4.9, -.43), (-.56, 4.9, -.43)], .016, (0, 0, 1), bevel=.004)
m.box('Diverter', (0, 4.75, -.40), (.70, .9, .09), 'dark', .02)

# Wing: 40 degree leading edge, straight trailing edge, short tip.
lead = lambda x: 9.47 - (4.68 - x)*.839
wing = [(1.02, lead(1.02), 11.55, .07, .114), (1.42, lead(1.42), 11.55, .067, .095),
        (2.2, lead(2.2), 11.545, .057, .073), (3.70, lead(3.70), 11.54, .036, .044),
        (4.68, lead(4.68), 11.53, .030, .026)]
for s, w in ((-1, 'port'), (1, 'starboard')):
    m.foil('Wing ' + w, wing, s, gap=.32, cut=(0,.79))
    for i in [0,3]:
        m.foil('Wing end ' + w, wing[i:i+2], s, gap=.32, cut=(.79,1))
    m.on = 'flap.' + w
    m.pivot(m.on, 'flaps', (s*1.42, 10.54, .067), (s*.98607,.16578,-.01365), s*.43633)
    m.foil('Wing flap ' + w, wing[1:4], s, gap=.32, cut=(.792,1))
    for x in [1.58,2.46,3.56]:
        m.tube('Flap fairing', [(10.89,.014),(11.08,.057),(11.43,.036),(11.58,.007)], 8, x=s*x,z=-.004)
    m.on = None
    m.box('Tip rail ' + w, (s*4.708,10.29,.03), (.124,2.54,.136), bevel=.021)
    tx = s*4.822
    m.tube('Store', [(8.18,.004),(8.25,.032),(8.43,.065),(8.69,.088),(11.81,.088),(11.84,.077)],
           18, 'store', caps=(None,'dark'), x=tx, z=.03)
    for y0 in (9.86,11.48):
        fins(m,'Store fin', [(.078,y0,y0+.32),(.221,y0+.167,y0+.32)], .012, centre=(tx,.03))
    for x in (3.9,4.25,4.5):
        m.rod('Wick',(s*x,11.5,.03),(s*x,11.75,.03),.007,seg=5,mat='dark')
    # Show a small symmetric stabilator droop with landing flaps.
    m.on = 'tailplane.' + w
    m.pivot(m.on, 'flaps', (s*.89,13.12,.02), (1,0,0), .152)
    tp = [(.83,11.63,14.99,.03,.083), (1.03,11.78,15.06,.014,.075),
          (2.62,13.31,15.1,-.13,.039), (2.90,13.59,14.82,-.16,.02)]
    m.foil('Tailplane ' + w, tp, s, gap=.27)
    m.on = None
    # Shelf with the split speedbrake at its end.
    def slab(y, x0, x1, z0, z1, r=.03, n=5):
        pts = []
        for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, pi / 2), (x0 + r, z0 + r, pi), (x1 - r, z0 + r, 3 * pi / 2)):
            for k in range(n): a = a0 + pi / 2 * k / (n - 1); pts.append((s * (cx + r * cos(a)), y, cz + r * sin(a)))
        return pts
    shelf = [(11.75, .52, .98, -.02, .15, .03), (12.2, .52, .965, -.075, .185, .05), (12.9, .52, .945, -.10, .195, .055), (13.53, .54, .935, -.075, .155, .04)]
    m.grid('Shelf ' + w, [slab(*[lerp(p, q, k / 4) for p, q in zip(a, b)]) for a, b in zip(shelf, shelf[1:]) for k in range(4)] + [slab(*shelf[-1])], True, outside='axis', caps=('skin', 'skin'), angle=45)
    for up, label in [(1,'upper'),(-1,'lower')]:
        m.on = 'speedbrake.' + w + '.' + label
        z = .04 + up*.073
        m.pivot(m.on, 'speedbrake', (s*.64,13.53,z), (1,0,0), up*.85)
        m.plate('Shelf brake', [(s*.56,13.53,z),(s*.93,13.53,z),(s*.84,14.62,z-up*.044),
                                (s*.586,14.69,z-up*.044)], .044, (0,0,1), bevel=.01)
        m.on = None
    m.foil('Ventral ' + w, [(0, 10.95, 12.72, 0, .028), (.70, 11.62, 12.62, 0, .016)], 1, upright=True, gap=.35)
    # Lay the ventral fin out at 15 degrees from the belly corner.
    for part in m.parts:
        if part['name'].startswith('Ventral ' + w) and not part.get('laid'):
            part['laid'] = True; a = radians(15)
            part['v'] = [(s * (.44 + p[2] * sin(a) + p[0] * cos(a)), p[1], -.44 - p[2] * cos(a) + p[0] * sin(a) * -1) for p in part['v']]; o = part['flip']
            if callable(o):
                d = o((0, 0, 0)); part['flip'] = lambda p, d=d, a=a, s=s: (s * (d[0] * cos(a) + d[2] * sin(a)), d[1], -d[2] * cos(a) - d[0] * sin(a))
    # Small fittings a pilot knows: launcher pylons, chine lights, warning antennas, vents.
    pylon(m,s*3.19,8.79,10.82,.03,-.248,rail=2.35)
    gear(m,w,(s*.45,8.45,-.82),(s*1.18,8.85,-1.78),.35,.22,1.69297,
         brace=(s*.4,9.4,-.8),door=[(s*.58,7.58,-.69),(s*.58,8.56,-.69),
                                   (s*.85,8.56,-1.42),(s*.85,7.58,-1.42)])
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
m.tube('Fin cap', [(13.13,.012),(13.32,.078),(14.53,.06),(14.72,.033)], 16, z=3.37, caps=(None,'dark'))
m.rod('Spine antenna', (0, 7.25, .97), (0, 7.45, 1.0), .05, .05, 8)
m.plate('Spine blade', [(0, 7.55, .94), (0, 7.68, 1.17), (0, 7.80, 1.17), (0, 7.88, .94)], .022, (1, 0, 0), bevel=.006)
m.plate('Chin blade', [(0, 3.35, -.36), (0, 3.45, -.52), (0, 3.56, -.52), (0, 3.62, -.36)], .020, (1, 0, 0), bevel=.005)

gear(m,'nose',(0,4.9,-1.0),(0,4.85,-1.89),.24,.15,-1.71042,brace=(0,5.55,-1),
     door=[(.21,4.65,-1.02),(.21,5.85,-1.02),(.305,5.85,-1.41),(.305,4.65,-1.41)])
nozzle(m,0,.03,13.62,14.8,.60,.467)
canopy(m,CAN,[(5.18,.103,.06),(6.31,.08,0)],steps=42)
cockpit(m,(0,4.24,1.149))
m.finish(out, texels=3072, margin=.002, ao=1536, ao_dist=.6, cull=False, far=2350)

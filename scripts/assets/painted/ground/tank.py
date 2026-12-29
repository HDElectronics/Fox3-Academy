"""A generic main battle tank of the Eastern pattern, outside only. Parts named 'T ...' sit on the hinge 'turret'."""
IDS = ['tank']
import sys
from math import cos, pi, sin, radians, atan2, hypot
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
import random
import numpy as np
from shapes import Model, lerp
ID, OUT = sys.argv[sys.argv.index('--') + 1:][:2]; out = Path(OUT); m = Model('tank', 9.55); rnd = random.Random(4)
m.pivot('turret', 'turn', (0, 5.95, 1.40), (0, 0, 1), 6.28319)
_add = m.add
def add(name, *a, **k): m.on = 'turret' if name.startswith('T ') else None; _add(name, *a, **k)
m.add = add
RX = lambda a: np.array([[1, 0, 0], [0, cos(a), -sin(a)], [0, sin(a), cos(a)]]); RZ = lambda a: np.array([[cos(a), -sin(a), 0], [sin(a), cos(a), 0], [0, 0, 1]]); RY = lambda a: np.array([[cos(a), 0, sin(a)], [0, 1, 0], [-sin(a), 0, cos(a)]])

def prism(name, prof, x0, x1, mat='skin', bevel=.0):
    """Side profile [(y, z)] pulled across from x0 to x1."""
    m.grid(name, [[(x, y, z) for y, z in prof] for x in (x0, x1)], True, mat, 20, True, outside='centre')
    m.strip(name + ' a', [(x0, y, z) for y, z in prof], mat, (-1, 0, 0)); m.strip(name + ' b', [(x1, y, z) for y, z in prof], mat, (1, 0, 0))

# Hull: narrow tub between the tracks, wide upper box over them.
prism('Tub', [(3.02, .62), (3.35, .43), (8.75, .43), (9.42, .80), (9.42, 1.10), (2.70, 1.10), (2.62, .92)], -1.08, 1.08)
prism('Upper hull', [(2.66, .98), (2.70, 1.02), (4.42, 1.40), (4.70, 1.42), (7.35, 1.42), (9.36, 1.36), (9.45, 1.28), (9.45, 1.02)], -1.10, 1.10)
for s in (-1, 1):
    prism(f'Sponson {s}', [(4.10, 1.10), (4.25, 1.335), (4.55, 1.41), (7.3, 1.41), (9.30, 1.35), (9.38, 1.10)], *sorted((s * 1.08, s * 1.62)))
    prism(f'Fender {s}', [(2.72, 1.06), (2.95, 1.105), (9.45, 1.105), (9.62 - .07, 1.02), (9.62 - .09, 1.0), (9.43, 1.085), (2.96, 1.085), (2.74, 1.035)], *sorted((s * 1.08, s * 1.765)))
    m.plate(f'Mud flap {s}', [(s * 1.14, 2.74, 1.05), (s * 1.74, 2.74, 1.05), (s * 1.72, 2.60, .72), (s * 1.16, 2.60, .72)], .018, (0, -1, .4), 'rubber', .004)
    m.plate(f'Rear flap {s}', [(s * 1.14, 9.53, 1.02), (s * 1.74, 9.53, 1.02), (s * 1.72, 9.55, .66), (s * 1.16, 9.55, .66)], .018, (0, 1, 0), 'rubber', .004)
    # Skirts in panels with a wavy rubber hem.
    ys = [2.98, 4.05, 5.15, 6.25, 7.35, 8.40, 9.38]
    for a, b in zip(ys, ys[1:]):
        m.plate(f'Skirt {s}', [(s * 1.775, a + .012, 1.09), (s * 1.775, b - .012, 1.09), (s * 1.785, b - .012, .74), (s * 1.785, a + .012, .74)], .022, (1, 0, 0), 'skin', .006)
        hem = [(s * 1.783, lerp(a + .015, b - .015, k / 8), .52 + .025 * sin(k * 1.9 + a * 5) + .02 * rnd.random()) for k in range(9)]
        m.plate(f'Hem {s}', [(s * 1.783, a + .015, .765), (s * 1.783, b - .015, .765)] + hem[::-1], .014, (1, 0, 0), 'rubber', .003)
    for y in np.arange(4.1, 8.3, .52): m.box(f'Side brick {s}', (s * 1.815, y + .24, .93), (.075, .44, .27), 'skin', .014)
    # Bins and drums along the fender.
    for a, b, h in ((4.62, 5.70, .26), (5.74, 6.80, .26), (6.84, 7.9, .24)): m.box(f'Bin {s}', (s * 1.42, (a + b) / 2, 1.105 + h / 2 + .30 * 0), (.60, b - a, h + .36), 'skin', .03)
    m.box(f'Exhaust {s}', (s * 1.70, 8.35, 1.24), (.16, .82, .20), 'skin', .03) if s < 0 else m.box(f'Tool box {s}', (s * 1.42, 8.45, 1.24), (.56, .95, .26), 'skin', .025)
    # Wheels
    X = s * 1.42
    def shared(word): m.share, m.slot = word, 0
    for y in (3.98, 4.83, 5.68, 6.53, 7.38, 8.23):
        for dx in (-.155, .155):
            shared('tyre')
            m.grid(f'Tyre {s}', [[(X + dx + o, y + r * cos(2 * pi * j / 40), .43 + r * sin(2 * pi * j / 40)) for j in range(40)] for o, r in ((-.085, .300), (-.085, .355), (-.070, .375), (.070, .375), (.085, .355), (.085, .300))], True, 'rubber', 40, False, outside='centre')
        o = s * .245; shared('wheel')
        disc = [(o - s * .015, .305), (o - s * .012, .285), (o - s * .075, .255), (o - s * .085, .150), (o - s * .045, .120), (o + s * .015, .105), (o + s * .030, .085), (o + s * .030, .012)]
        m.grid(f'Wheel {s}', [[(X + dx, y + r * cos(2 * pi * j / 40), .43 + r * sin(2 * pi * j / 40)) for j in range(40)] for dx, r in disc], True, 'skin', 35, False, outside=lambda p, s=s: (s, 0, 0))
        for k in range(8): a = 2 * pi * k / 8 + .2; m.box(f'Rib {s}', (X + o - s * .062, y + .20 * cos(a), .43 + .20 * sin(a)), (.05, .12, .022), 'skin', 0, RX(a))
        m.share = None; m.rod(f'Arm {s}', (s * 1.05, y - .30, .60), (s * 1.18, y, .43), .07, .06, 10)
    for y, z, r, teeth in ((3.24, .70, .27, 0), (8.96, .72, .29, 14)):
        m.grid(f'End wheel {s}', [[(X + s * dx, y + q * cos(2 * pi * j / 28), z + q * sin(2 * pi * j / 28)) for j in range(28)] for dx, q in ((-.26, .05), (-.26, r), (-.19, r), (-.18, r * .72), (.18, r * .72), (.19, r), (.26, r), (.27, r * .85), (.22, r * .6), (.24, r * .35), (.30, r * .28), (.30, .01))], True, 'skin', 30, False, outside='centre')
        for k in range(teeth):
            a = 2 * pi * k / teeth
            for dx in (-.22, .22): shared('tooth'); m.box(f'Tooth {s}', (X + dx, y + (r + .02) * cos(a), z + (r + .02) * sin(a)), (.05, .075, .06), 'steel', .01, RX(a)); m.share = None
    # Track: every link round the loop.
    def hull(pts):
        pts = sorted(set(pts)); lo, hi = [], []
        for seq, store in ((pts, lo), (pts[::-1], hi)):
            for p in seq:
                while len(store) > 1 and (store[-1][0] - store[-2][0]) * (p[1] - store[-2][1]) - (store[-1][1] - store[-2][1]) * (p[0] - store[-2][0]) <= 0: store.pop()
                store.append(p)
        return lo[:-1] + hi[:-1]
    loop = hull([(cy + r * cos(2 * pi * j / 60), cz + r * sin(2 * pi * j / 60)) for cy, cz, r in ((3.98, .43, .402), (8.23, .43, .402), (3.24, .70, .315), (8.96, .72, .335)) for j in range(60)])
    P = np.array(loop + loop[:1]); seg = np.hypot(*np.diff(P, axis=0).T); D = np.concatenate([[0], np.cumsum(seg)]); n = round(D[-1] / .137)
    for k in range(n):
        d = (k + .5) / n * D[-1]; y, z = (np.interp(d, D, P[:, i]) for i in (0, 1)); y2, z2 = (np.interp((d + .02) % D[-1], D, P[:, i]) for i in (0, 1)); a = atan2(z2 - z, y2 - y)
        if z > .85: z -= .055 * sin(pi * np.clip((y - 3.3) / 5.6, 0, 1))
        o = np.array([sin(a), -cos(a)])            # outward from the loop
        shared('link' + str(k % 6)); m.box(f'Link {s}', (X, y + o[0] * .0, z + o[1] * .0), (.56, .118, .040), 'steel', .008, RX(a))
        for dx in (-.15, .15): m.box(f'Pad {s}', (X + dx, y + o[0] * .024, z + o[1] * .024), (.24, .050, .024), 'pad', .006, RX(a))
        m.box(f'Horn {s}', (X, y - o[0] * .045, z - o[1] * .045), (.045, .06, .07), 'steel', 0, RX(a))
        for dx in (-.292, .292): m.box(f'Pin {s}', (X + dx, y, z), (.035, .045, .045), 'steel', 0, RX(a))
        m.share = None
# Front plate: bricks, lamps, hooks, wave board.
sl = atan2(1.40 - 1.02, 4.42 - 2.70); R = RX(sl)
for row in range(5):
    for col in range(7):
        x = (col - 3) * .292; d = .30 + row * .262
        if row == 0 and abs(col - 3) == 3: continue
        c = np.array([x, 2.70 + d * cos(sl), 1.02 + d * sin(sl)]) + R @ np.array([0, 0, .045]); m.box('Front brick', c, (.268, .238, .075), 'skin', .012, R)
for s in (-1, 1):
    c = np.array([s * .92, 2.70 + .12 * cos(sl), 1.02 + .12 * sin(sl) + .13]); m.rod(f'Lamp {s}', c + [0, .10, 0], c, .070, .095, 18); m.cap(f'Lamp glass {s}', [(c[0] + .086 * cos(2 * pi * j / 18), c[1] - .004, c[2] + .086 * sin(2 * pi * j / 18)) for j in range(18)], 'lamp', (0, -1, 0))
    for q in (-.13, 0, .13): m.rod(f'Lamp guard {s}', c + [q, -.09, -.13], c + [q * .8, -.07, .15], .010, seg=6)
    m.rod(f'Lamp guard top {s}', c + [-.13, -.07, .15], c + [.13, -.07, .15], .010, seg=6)
    m.box(f'Tow hook {s}', (s * .62, 2.68, .78), (.09, .16, .20), 'skin', .03); m.box(f'Rear hook {s}', (s * .70, 9.48, .72), (.09, .14, .18), 'skin', .03)
    m.plate(f'Wave board {s}', [(0, 4.10, 1.36), (s * 1.02, 4.42, 1.42), (s * 1.02, 4.44, 1.55), (0, 4.12, 1.52)], .018, (0, -1, .2), 'skin', .004)
m.box('Driver hatch', (0, 4.62, 1.45), (.52, .44, .06), 'skin', .02); m.box('Driver periscope', (0, 4.40, 1.475), (.24, .09, .09), 'skin', .01); m.box('Periscope glass', (0, 4.352, 1.480), (.19, .01, .05), 'glass', 0)
# Engine deck: grilles, covers, drums, log.
for y, w, d in ((7.62, 1.70, .34), (8.05, 1.70, .34), (8.48, 1.70, .34)):
    m.box('Grille frame', (0, y, 1.425 - (y - 7.35) * .03), (w, d, .05), 'skin', .012)
    for k in range(9): m.box('Grille slat', (0, y - .13 + k * .0325, 1.452 - (y - 7.35) * .03), (w - .10, .012, .02), 'skin', 0, RX(.5))
m.box('Deck cover', (0, 7.22, 1.43), (1.7, .30, .035), 'skin', .01)
for s in (-1, 1):
    x0, x1 = s * .10, s * .98
    m.grid(f'Drum {s}', [[(lerp(x0, x1, u), 9.62 - .02 + r * cos(2 * pi * j / 28) * 1.0 - .02, 1.36 + r * sin(2 * pi * j / 28)) for j in range(28)] for u, r in ((0, .02), (0, .245), (.02, .262), (.30, .262), (.32, .272), (.34, .262), (.66, .262), (.68, .272), (.70, .262), (.98, .262), (1, .245), (1, .02))], True, 'skin', 35, True, outside='centre')
    for u in (.2, .8): x = lerp(x0, x1, u); m.box(f'Drum cradle {s}', (x, 9.50, 1.16), (.05, .30, .22), 'skin', .012); m.grid(f'Drum strap {s}', [[(x + o, 9.58 + .272 * cos(2 * pi * j / 28), 1.36 + .272 * sin(2 * pi * j / 28)) for j in range(28)] for o in (-.018, .018)], True, 'steel', 40, False, outside=lambda p: (0, p[1] - 9.58, p[2] - 1.36))
m.rod('Log', (-1.35, 9.60, .93), (1.35, 9.60, .93), .125, .115, 16, 'wood')
def cable(name, pts, r=.016):
    P = np.array(pts, float); t = np.linspace(0, 1, 26); k = np.linspace(0, 1, len(P)); C = np.stack([np.interp(t, k, P[:, i]) for i in range(3)], 1)
    for _ in range(3): C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    rows = []
    for i, c in enumerate(C): d = C[min(25, i + 1)] - C[max(0, i - 1)]; d /= np.linalg.norm(d); u = np.cross(d, [0, 0, 1]); u /= max(1e-6, np.linalg.norm(u)); w = np.cross(d, u); rows.append([tuple(c + (u * cos(2 * pi * j / 7) + w * sin(2 * pi * j / 7)) * r) for j in range(7)])
    cc = C; m.grid(name, rows, True, 'steel', 60, False, outside=lambda p, cc=cc: np.array(p) - cc[np.argmin(np.linalg.norm(cc - np.array(p), axis=1))])
cable('Tow cable', [(-1.02, 4.7, 1.47), (-1.03, 6.0, 1.45), (-1.02, 7.2, 1.45), (-.95, 8.6, 1.41), (-.55, 9.1, 1.40)])

# Turret: a cast dome, wider than long at the front, thinner behind.
C = (0, 5.95)
def slab(z, w, f, b, p=.86, n=56):
    pts = []
    for j in range(n): a = 2 * pi * j / n; c, s = cos(a), sin(a); y = s * (b if s > 0 else f); pts.append((w * np.sign(c) * abs(c) ** p, C[1] + np.sign(y) * abs(y) * abs(s) ** (p - 1) if s else C[1], z))
    return pts
m.grid('T Ring', [slab(z, 1.10, 1.10, 1.10, 1) for z in (1.40, 1.47)], True, outside=lambda p: (p[0], p[1] - C[1], 0)); m.cap('T Floor', slab(1.402, 1.09, 1.09, 1.09, 1), 'skin', (0, 0, -1)); m.cap('T Belly', slab(1.462, 1.12, 1.24, 1.18), 'skin', (0, 0, -1))
levels = [(1.455, 1.10, 1.22, 1.16), (1.47, 1.26, 1.44, 1.30), (1.52, 1.34, 1.56, 1.38), (1.62, 1.36, 1.60, 1.42), (1.74, 1.33, 1.56, 1.40), (1.86, 1.25, 1.44, 1.32), (1.97, 1.12, 1.26, 1.18), (2.06, .95, 1.03, 1.00), (2.13, .72, .76, .76), (2.17, .45, .46, .46), (2.185, .15, .15, .15), (2.186, .01, .01, .01)]
m.grid('T Dome', [slab(*l) for l in levels], True, outside=lambda p: (p[0], p[1] - C[1], (p[2] - 1.5) * 1.5), angle=50)
def on_dome(ang, z, lift=0.0):
    i = [l[0] for l in levels]; w, f, b = (np.interp(z, i, [l[k] for l in levels]) for k in (1, 2, 3)); c, s = cos(ang), sin(ang); y = s * (b if s > 0 else f); return np.array([(w + lift) * np.sign(c) * abs(c) ** .86, C[1] + (y + np.sign(s) * lift) * abs(s) ** -.14 if abs(s) > 1e-3 else C[1], z])
# Bricks in a chevron round the front, two rows, and on the roof.
for s in (-1, 1):
    for row, z, tilt in ((0, 1.62, .10), (1, 1.83, .45)):
        for k in range(6):
            a = -pi / 2 + s * (.30 + k * .215); p = on_dome(a, z, .055 + .02 * (row == 0)); t = on_dome(a + .02, z) - on_dome(a - .02, z); yaw = atan2(t[1], t[0]); m.box('T Brick', p, (.285, .085, .20), 'skin', .014, RZ(yaw) @ RX(-tilt * (1 if cos(yaw) > 0 else -1)))
    for k in range(3):
        for q in range(2): x = s * (.40 + .28 * q); m.box('T Roof brick', (x, 5.02 + .26 * k + .06 * q, 2.045 + .035 * k - .07 * q), (.26, .235, .06), 'skin', .012, RY(s * .22) @ RX(.18))
    # Smoke launchers
    for k in range(4 if s < 0 else 3): a = pi / 2 - s * (.95 + k * .16); p = on_dome(a + pi if False else -pi / 2 + s * (1.62 + k * .13), 1.72, .10); d = np.array([s * (.45 + .08 * k), -.80, .42]); d /= np.linalg.norm(d); m.rod('T Smoke tube', p - d * .10, p + d * .16, .052, .052, 14); m.cap('T Smoke mouth', [tuple(p + d * .161 + (np.cross(d, [0, 0, 1]) * cos(2 * pi * j / 12) + np.cross(d, np.cross(d, [0, 0, 1])) * sin(2 * pi * j / 12)) * .042) for j in range(12)], 'dark', tuple(d))
    # Bins behind
    for k in range(2): a = pi / 2 - s * (.40 + k * .62); p = on_dome(a, 1.72, .20); t = on_dome(a + .02, 1.72) - on_dome(a - .02, 1.72); m.box('T Bin', p, (.80, .34, .40), 'skin', .03, RZ(atan2(t[1], t[0])))
# Gun: mantlet, sleeve in sections, bore evacuator.
GZ = 1.74; ax = lambda y0, r0, y1, r1, name, mat='skin', seg=26: m.rod(name, (0, y0, GZ), (0, y1, GZ), r0, r1, seg, mat)
m.box('T Mantlet', (0, 4.47, GZ), (.52, .42, .46), 'canvas', .10); m.box('T Mantlet frame', (0, 4.62, GZ), (.66, .20, .56), 'skin', .06)
m.tube('T Barrel', [(0, .074), (.02, .080), (.35, .080), (.36, .086), (1.20, .088), (1.21, .096), (1.24, .096), (1.25, .088), (2.02, .090), (2.04, .098), (2.07, .098), (2.08, .094)], 26, z=GZ, caps=(None, None))
m.tube('T Evacuator', [(2.08, .094), (2.16, .128), (2.20, .132), (2.72, .132), (2.76, .128), (2.84, .096)], 26, z=GZ)
m.tube('T Barrel rear', [(2.84, .096), (3.40, .100), (3.41, .108), (3.44, .108), (3.45, .102), (4.05, .106), (4.06, .118), (4.45, .125)], 26, z=GZ)
m.tube('T Bore', [(.0, .074), (.004, .0625), (.30, .0625), (.9, .0625)], 26, 'dark', z=GZ, solid=False, inward=True)
# Searchlight, sights, hatches, machine gun, snorkel, aerial.
m.rod('T Searchlight', (.55, 4.72, 1.93), (.55, 4.46, 1.93), .17, .20, 24); m.cap('T Searchlight glass', [(.55 + .185 * cos(2 * pi * j / 24), 4.455, 1.93 + .185 * sin(2 * pi * j / 24)) for j in range(24)], 'lamp', (0, -1, 0)); m.box('T Searchlight arm', (.55, 4.72, 1.80), (.10, .22, .16), 'skin', .02)
m.box('T Sight', (-.62, 5.22, 2.10), (.30, .40, .24), 'skin', .03); m.box('T Sight glass', (-.62, 5.015, 2.12), (.20, .012, .13), 'glass', 0); m.box('T Sight hood', (-.62, 5.10, 2.235), (.34, .34, .02), 'skin', .006)
def ringpart(name, c, rows, seg=32, mat='skin', angle=35): m.grid(name, [[(c[0] + r * cos(2 * pi * j / seg), c[1] + r * sin(2 * pi * j / seg), z) for j in range(seg)] for z, r in rows], True, mat, angle, True, outside='centre')
cu = (.52, 6.05); ringpart('T Cupola', cu, [(2.02, .40), (2.20, .40), (2.22, .385), (2.225, .30)]); ringpart('T Cupola hatch', cu, [(2.22, .305), (2.255, .30), (2.275, .26), (2.285, .10), (2.286, .01)])
for k in range(5): a = -pi / 2 + (k - 2) * .55; m.box('T Periscope', (cu[0] + .36 * cos(a), cu[1] + .36 * sin(a), 2.235), (.15, .09, .10), 'skin', .012, RZ(a + pi / 2)); m.box('T Periscope glass', (cu[0] + .407 * cos(a), cu[1] + .407 * sin(a), 2.245), (.115, .006, .055), 'glass', 0, RZ(a + pi / 2))
lo = (-.50, 6.10); ringpart('T Loader ring', lo, [(2.03, .34), (2.15, .34), (2.16, .32)]); ringpart('T Loader hatch', lo, [(2.15, .325), (2.185, .32), (2.205, .27), (2.21, .01)]); m.box('T Hatch handle', (lo[0], lo[1], 2.225), (.16, .025, .03), 'skin', .008)
g = np.array([cu[0] - .02, 5.55, 2.50]); m.box('T Gun receiver', g + [0, .18, 0], (.10, .52, .13), 'steel', .015); m.rod('T Gun barrel', g + [0, -.08, .02], g + [0, -1.10, .10], .022, .016, 10, 'steel'); m.rod('T Gun muzzle', g + [0, -1.08, .098], g + [0, -1.22, .11], .026, .026, 10, 'steel'); m.box('T Gun ammo', g + [.17, .15, -.03], (.20, .30, .20), 'skin', .02); m.rod('T Gun post', g + [0, .20, -.06], (cu[0], 5.75, 2.22), .035, .05, 10); m.box('T Gun grips', g + [0, .47, -.02], (.16, .05, .10), 'steel', .015)
m.rod('T Snorkel', (-1.05, 7.32, 1.80), (1.02, 7.36, 1.80), .105, .105, 20); m.rod('T Aerial base', (-.80, 6.72, 1.98), (-.80, 6.74, 2.10), .045, .03, 10); m.rod('T Aerial', (-.80, 6.74, 2.10), (-.82, 6.98, 3.35), .010, .004, 6, 'steel')
for s in (-1, 1):
    for k in range(3): p0 = on_dome(-pi / 2 + s * (1.95 + k * .12), 1.60, .035); m.rod('T Grab rail', p0, on_dome(-pi / 2 + s * (1.95 + k * .12 + .11), 1.60, .035), .010, seg=6)
cable('T Cable', [(-1.10, 7.0, 1.54), (-.6, 7.30, 1.53), (.1, 7.46, 1.52), (.7, 7.28, 1.53), (1.12, 6.95, 1.54)], .013)
if 'dry' in sys.argv: sys.exit()
m.finish(out, texels=2048, margin=.0022, ao_dist=.7, ground=True, far=2200)
if 'preview' in sys.argv: m.preview(str(out / 'p'), [(146, 17, 15.5, (0, 5.2, 1.1), 36), (34, 24, 15.5, (0, 5.2, 1.0), 36), (90, 4, 15.5, (0, 5.0, 1.1), 36), (165, 30, 7.5, (0, 5, 1.6), 40)])

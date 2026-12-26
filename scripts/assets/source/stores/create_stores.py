"""Original exteriors of the bombs, rockets and pods in the lessons, recognition-level outline and paint only.
blender --background --threads 2 --python create_stores.py -- --out REVIEW [--only gbu12 tgp ...]

Frame and helpers: ../weaponkit.py (x right, y metres aft of the nose, z up).
"""
import math
import sys
from math import cos, pi, sin
from pathlib import Path

from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weaponkit import BLACK, DARK_GREY, YELLOW, Weapon, dome, ogive, output_folder  # noqa: E402

OLIVE, KIT, SOVIET = (.112, .118, .068), (.34, .36, .37), (.30, .325, .33)
DULL, SLATE = (.21, .215, .175), (.115, .12, .125)
DS = 'https://designation-systems.net/dusrm/app5/'
CO = 'https://commons.wikimedia.org/wiki/File:'


def src(*pairs):
    return [{'url': u, 'use': f'{use}; outside view only, no image or mesh included'} for u, use in pairs]


# The slim 500 lb bomb body that the Mk 82, GBU-12 and GBU-38 share, from its nose ring to its tail ring.
SLIM = [(0, .062), (.10, .086), (.24, .108), (.42, .126), (.66, .1365), (1.04, .1365), (1.24, .131), (1.50, .106)]


def slim(y):
    return [(y + a, r) for a, r in SLIM]


def mk82(w):
    w.body([(0, .030), (.012, .036), (.085, .036), (.10, .062), *slim(.10)[1:], (1.62, .110), (2.05, .064), (2.21, .050)], seg=26,
           bands=[(0, .10, None, 'metal'), (.26, .30, YELLOW), (1.61, 2.21, DULL)], joints=(1.66,), end=(.6, .04))
    w.fins('Tail fin', [(.045, 1.70, 2.19), (.10, 1.80, 2.20), (.19, 1.95, 2.21)], thick=.012, colour=DULL)
    for y in (.80, 1.156):
        w.eye(y)
    w.stencil(.52, rows=((.16,), (.10, .06)), tall=.018, colour=YELLOW)


def cbu97(w):
    """The closed canister: a straight tube with a blunt front, a short tail cone and four long swept fins."""
    r = .198
    w.body([(0, .050), (.03, .064), (.10, .064), (.105, .105), (.14, .150), (.19, .183), (.26, r), (1.88, r), (1.98, .172), (2.20, .108), (2.34, .100)], seg=26,
           bands=[(0, .105, None, 'metal'), (.40, .46, YELLOW)], joints=(.27, 1.88), end=(.7, .06))
    w.fins('Tail fin', [(.09, 1.96, 2.17), (.20, 1.98, 2.20), (.53, 2.14, 2.335)], thick=.018)
    for a in (90, 270):
        w.patch('Side seam', .52, 1.80, a - 1.6, a + 1.6, BLACK)
        w.stencil(.62, (a + 14 if a < 180 else a - 14,), rows=((.16,), (.12, .08)), tall=.018, colour=YELLOW)
    for y in (.86, 1.216):
        w.eye(y)


def gbu12(w):
    """A small ring-tailed probe in front, a pointed olive section with four fins, the bomb, and wings that open behind."""
    w.body([(0, .034), (.02, .048), (.13, .048), (.135, .036), (.40, .034), (.42, .040), (.60, .083), (.68, .092), (1.28, .092), (1.33, .070), (1.40, .078), *slim(1.36)[1:], (2.92, .112), (3.33, .108)],
           bands=[(0, .13, None, 'metal'), (.42, 1.33, OLIVE), (.96, 1.20, (.155, .070, .038)), (1.62, 1.70, YELLOW), (2.86, 3.33, OLIVE)], seg=22, end=(.74, .06))
    w.ring('Probe ring', .20, .36, .078, .070, seg=14, mat='mark', colour=(.55, .57, .57))
    w.fins('Probe web', [(.02, .24, .35), (.074, .24, .35)], thick=.004, tip=1, mat='mark', colour=(.45, .47, .47), bevel=(.05, .05))
    w.fins('Forward fin', [(.075, 1.00, 1.28), (.225, 1.20, 1.33)], thick=.010, colour=OLIVE)
    w.fins('Tail box', [(.09, 2.70, 3.32), (.16, 2.86, 3.33), (.205, 2.98, 3.33)], thick=.024, colour=OLIVE, tip=.8, bevel=(.10, .02))
    w.fins('Open wing', [(.15, 2.80, 2.98), (.66, 2.97, 3.13)], thick=.013, colour=OLIVE, tip=.6)
    for y in (2.16, 2.516):
        w.eye(y)
    w.stencil(1.98, rows=((.16,), (.10, .06)), tall=.018, colour=YELLOW)


def gbu38(w):
    """The same bomb with a light grey tail cone and fins, and a grey collar with four small strakes at its nose."""
    w.body([*dome(.05, .046, 3), (.06, .068), *slim(.06)[1:-1], (1.60, .1325), (1.665, .131), (2.02, .086), (2.35, .062)], seg=24,
           bands=[(0, .05, (.10, .11, .11)), (.05, .30, KIT), (.36, .40, YELLOW), (1.60, 2.35, KIT)], joints=(1.61,), end=(.7, .05))
    w.fins('Nose strake', [(.05, .06, .30), (.150, .10, .30), (.165, .12, .29)], thick=.010, mat='mark', colour=KIT)
    w.fins('Tail fin', [(.05, 1.93, 2.25), (.16, 1.96, 2.27), (.25, 2.04, 2.29)], thick=.012, mat='mark', colour=KIT)
    w.fairing('Cable cover', 1.50, 1.74, 0, .022, .014, ramp=.04, mat='mark', colour=KIT)
    for y in (.76, 1.116):
        w.eye(y)
    w.stencil(.52, rows=((.16,), (.10, .06)), tall=.018, colour=YELLOW)
    w.stencil(1.72, rows=((.10,), (.05,)), tall=.014)


def fab250(w):
    """The slim M62 shape: a smooth body tapering to a tube, four fins and a ring round their tips."""
    w.body([(0, .030), (.012, .046), (.05, .076), (.11, .108), (.19, .135), (.30, .154), (.42, .1625), (.80, .1625), (1.00, .146), (1.20, .108), (1.38, .078), (1.60, .064), (1.90, .060)], seg=26,
           joints=(.24, .78, 1.07), end=(.7, .04))
    w.fins('Tail fin', [(.055, 1.36, 1.90), (.165, 1.50, 1.90)], thick=.010)
    w.ring('Tail ring', 1.80, 1.92, .170, .163, seg=26)
    for y in (.35, .60):
        w.eye(y, wide=.040, tall=.040, colour=SOVIET)
    w.stencil(.30, rows=((.16,), (.09,)), tall=.026)


def kab500kr(w):
    """Blunt glass nose on a slightly thinner head, four stub fins near the front, broad clipped fins on the tail section."""
    r = .175
    w.body([*dome(.155, .150, 5), (.17, .155), (.23, .160), (.56, r), (2.10, r), (2.16, .165), (3.05, .165)], seg=26,
           bands=[(0, .155, None, 'glass'), (.155, .18, DARK_GREY), *((y, y + .05, BLACK) for y in (1.20, 1.98))], joints=(.56, 1.06, 2.12), end=(.80, .03))
    w.fins('Stub fin', [(.15, .70, .94), (.25, .78, .94)], thick=.016)
    w.fins('Tail fin', [(.14, 2.16, 2.76), (.425, 2.42, 2.80)], thick=.020)
    w.fins('Tail flap', [(.17, 2.79, 2.97), (.425, 2.83, 2.99)], thick=.015)
    for y in (1.40, 1.65):
        w.eye(y, colour=SLATE)
    for y in (1.28, 1.80):
        w.hanger(y, .12, .030, .055, colour=SLATE)
    w.patch('Red plug', 1.09, 1.14, -8, 8, (.36, .022, .014))
    w.stencil(.74, rows=((.18,), (.10, .06)), tall=.020)


def rocket(w, r, nose, blades, spread, chord, first, colour):
    """An unguided rocket in flight: a slim tube with its thin tail blades sprung open."""
    end = w.length
    w.body([*nose, (end - .06, r), (end, r * .94)], seg=16, bands=[(0, nose[1][0], None, 'metal'), *first], joints=(end * .46,), end=(.66, .03))
    w.fins('Open blade', [(r * .8, end - chord - .02, end - .02), (spread, end - chord * .55, end)],
           angles=[360 * (i + .5) / blades for i in range(blades)], thick=.006, tip=.7, colour=colour, most=.02)


def s8(w):
    rocket(w, .040, [(0, .008), (.02, .012), (.10, .024), (.23, .040)], 6, .19, .055, [(.42, .50, DARK_GREY)], BLACK)
    w.stencil(.80, rows=((.14,), (.08,)), tall=.007)


def s13(w):
    rocket(w, .061, [(0, .010), (.03, .018), (.16, .042), (.34, .061)], 4, .235, .090, [(.86, .92, BLACK)], BLACK)
    w.stencil(1.05, rows=((.20,), (.10, .06)), tall=.010)


def apkws(w):
    """The seven-tube LAU-131 pod with the rounded rocket noses showing inside its open tubes."""
    r, front, end, hole, seg = .128, .03, w.length, .0350, 12
    centres = [(0, 0)] + [(.080 * sin(pi * k / 3), .080 * cos(pi * k / 3)) for k in range(6)]
    w.rows, w.seg = [(0, r), (end, r)], 26
    circle = lambda c, q, n, y: [(c[0] + q * sin(2 * pi * (j + .5) / n), y, c[1] + q * cos(2 * pi * (j + .5) / n)) for j in range(n)]
    rows = [(front, r * .955), (front + .014, r), (front + .05, r), (end - .05, r), (end - .010, r), (end, r * .955)]
    skin = [p for y, q in rows for p in circle((0, 0), q, 26, y)]
    faces = [(i * 26 + j, (i + 1) * 26 + j, (i + 1) * 26 + (j + 1) % 26, i * 26 + (j + 1) % 26) for i in range(len(rows) - 1) for j in range(26)]
    rim = [None if i == 2 else KIT for i in range(len(rows) - 1) for _ in range(26)]
    w.shell('Pod skin', skin, faces, colours=rim, outward=lambda p: (p[0], 0, p[2]))
    # The front plate is one sheet with seven real holes in it.
    points, edges = [], []
    for loop in [circle((0, 0), r * .955, 26, front)] + [circle(c, hole, seg, front) for c in centres]:
        n = len(points)
        points += [Vector((p[0], p[2])) for p in loop]
        edges += [(n + j, n + (j + 1) % len(loop)) for j in range(len(loop))]
    flat, _, tris, *_ = delaunay_2d_cdt(points, edges, [], 0, 1e-6)
    middle = lambda t: sum((flat[i] for i in t), Vector((0, 0))) / 3
    keep = [tuple(t) for t in tris if all((middle(t) - Vector(c)).length > hole * cos(pi / seg) for c in centres)]
    w.shell('Front plate', [(p[0], front, p[1]) for p in flat], keep, colours=[KIT] * len(keep), outward=lambda p: (0, -1, 0))
    walls = [(j, (j + 1) % seg, (j + 1) % seg + seg, j + seg) for j in range(seg)] + [tuple(range(seg, 2 * seg))]
    deep = front + .16
    w.shell('Back plate', circle((0, 0), r * .955, 26, end), [tuple(range(26))], colours=[KIT], outward=lambda p: (0, 1, 0))
    for k, c in enumerate(centres):
        w.shell(f'Tube opening {k}', circle(c, hole, seg, front) + circle(c, hole, seg, deep), walls, 'dark',
                outward=lambda p, c=c: (0, -1, 0) if abs(p[1] - deep) < 1e-6 else (c[0] - p[0], 0, c[1] - p[2]), label=True)
        w.turn('Rocket nose', [(0, .012), (.006, .0205), (.020, .0275), (.17, .031)], seg=11, centre=c, colour_all=(.13, .135, .10))
        w.shell('Tube back', circle(c, hole, seg, end + .0012), [tuple(range(seg))], 'dark', outward=lambda p: (0, 1, 0))
    for s in (.58, .936):
        w.eye(s, wide=.04, tall=.036)
    w.hanger(.758, .13, .016, .040, colour=SLATE)
    w.stencil(.44, rows=((.18,), (.12, .08), (.10,)), tall=.014)


def tgp(w):
    """Litening family: a round head that turns, with a flat window in it, on a long tube with cooling slots and a blunt tail."""
    r, end = .203, w.length
    w.body([(.190, .175), (.205, .190), (.215, r), (1.60, r), (1.605, r * .90), (1.70, r * .90), (1.705, r), (1.86, r * .99), (end, .150)], seg=28,
           bands=[(.190, .215, BLACK), (1.605, 1.70, BLACK)], joints=(.47, .86, 1.24), end=(.72, .05))
    # The head: a ball cut flat where the window sits, looking ahead and a little down.
    ball, tilt, middle = .200, math.radians(6), (.176, 0)
    cut = math.acos(.165 / ball)
    rows = [(ball * cos(a), ball * sin(a)) for a in [cut + (pi - .62 - cut) * i / 6 for i in range(7)]]
    n = 24
    verts = [((q * sin(2 * pi * (j + .5) / n)), middle[0] - (d * cos(tilt) + q * cos(2 * pi * (j + .5) / n) * sin(tilt)),
              middle[1] - d * sin(tilt) + q * cos(2 * pi * (j + .5) / n) * cos(tilt)) for d, q in rows for j in range(n)]
    faces = [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(6) for j in range(n)]
    w.shell('Turning head', verts, faces, colours=[(.30, .315, .325)] * len(faces), outward=lambda p: (p[0], p[1] - middle[0], p[2] - middle[1]))
    face = lambda u, v, d: (u, middle[0] - (d * cos(tilt) + v * sin(tilt)), middle[1] - d * sin(tilt) + v * cos(tilt))
    disc = rows[0][1]
    look = lambda p: (0, -cos(tilt), -sin(tilt))
    w.shell('Window frame', [face(disc * sin(2 * pi * (j + .5) / n), disc * cos(2 * pi * (j + .5) / n), .165) for j in range(n)], [tuple(range(n))], colours=[(.10, .105, .11)], outward=look)
    # One large window and a small one beside it, both flat, with clipped corners.
    for name, x0, x1, z0, z1 in (('Large window', -.084, .034, -.068, .068), ('Small window', .046, .094, -.034, .034)):
        c = .020
        outline = [(x0 + c, z0), (x1 - c, z0), (x1, z0 + c), (x1, z1 - c), (x1 - c, z1), (x0 + c, z1), (x0, z1 - c), (x0, z0 + c)]
        w.shell(name, [face(x, z, .1665) for x, z in outline], [tuple(range(8))], 'glass', outward=look)
    for a in (90, 270):
        w.stencil(.66, (a,), rows=((.12,), (.08, .05), (.10,)), tall=.014)
        for y in (.94, 1.08, 1.32, 1.46):
            w.patch('Latch', y, y + .055, a - 30, a - 24, DARK_GREY)
            w.patch('Latch', y, y + .055, a + 24, a + 30, DARK_GREY)
    w.patch('Danger plate', .52, .60, 60, 72, (.36, .022, .014))
    w.patch('Danger plate', .52, .60, 288, 300, (.36, .022, .014))
    for y in (.95, 1.306):
        w.eye(y, wide=.05, tall=.05)
    w.hanger(1.13, .22, .030, .045, colour=SLATE)


SLIM_SRC = (CO + '500LB.jpg', 'bomb body and tail cone')
MODELS = {
    'fab250': ('FAB-250 M62', 1.92, SOVIET, fab250, src((CO + 'FAB-250-M62.JPG', 'side view: outline and paint')), ('Drawn as the slim M62; which FAB-250 the DCS stores list means is not verified.',)),
    'mk82': ('Mk 82', 2.21, OLIVE, mk82, src(SLIM_SRC, ('https://en.wikipedia.org/wiki/Mark_82_bomb', 'overall sizes')), ()),
    'cbu97': ('CBU-97', 2.34, OLIVE, cbu97, src((DS + 'wcmd.html', 'overall sizes, photographs of the closed canister')), ()),
    'gbu12': ('GBU-12 Paveway II', 3.33, DULL, gbu12, src((DS + 'paveway-2.html', 'side photograph, family poster, overall sizes')), ()),
    'gbu38': ('GBU-38 JDAM', 2.35, OLIVE, gbu38, src((DS + 'jdam.html', 'overall sizes, photograph of the tail'), (CO + '500lbJDAM_GAB001.jpg', 'side view with the nose strakes')), ()),
    'kab500kr': ('KAB-500Kr', 3.05, (.24, .245, .25), kab500kr, src((CO + 'KAB-500Kr_aerial_bomb_in_Park_Patriot_01.jpg', 'front and fins'), (CO + 'KAB-500Kr_aerial_bomb_in_Park_Patriot_03.jpg', 'tail')), ()),
    's8': ('S-8 rocket', 1.57, (.235, .25, .235), s8, src((CO + 'S-8_KOM.jpg', 'side view: outline, paint and tail blades')), ()),
    's13': ('S-13 rocket', 2.97, (.235, .25, .235), s13, src(('https://en.wikipedia.org/wiki/S-13_rocket', 'overall sizes')), ('The outline follows the S-8 at the published S-13 length and body diameter; nose and blades are an estimate.',)),
    'apkws': ('LAU-131 rocket pod', 1.55, (.44, .45, .43), apkws, src(('https://arnolddefense.com/product/lau-131-a/', 'overall sizes, photograph of the pod'), ('https://en.wikipedia.org/wiki/Hydra_70', 'photographs of seven-tube pods')), ()),
    'tgp': ('Litening pod', 2.20, (.20, .21, .22), tgp, src((CO + 'A-10_Warthog_-_Litening_(Balikatan_2016).JPG', 'tube, slots and tail'), (CO + 'ANAAQ-28_LITENING.JPG', 'side view: outline and paint')), ('The window is an estimate: in the photographs the head is turned away and hides it.',)),
}

if __name__ == '__main__':
    folder, only = output_folder(MODELS)
    for key in only:
        name, length, paint, build, references, caveats = MODELS[key]
        weapon = Weapon(key, name, length, paint, references, caveats)
        build(weapon)
        weapon.finish(folder / key, 'stores/create_stores.py')

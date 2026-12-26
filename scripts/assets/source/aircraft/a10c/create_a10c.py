"""Original A-10C II exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_a10c.py -- --out REVIEW [--only a10c]

What the silhouette has to say, read off the public three-view in REFERENCES: a blunt slab-sided nose with the gun muzzle
under it, a high bubble canopy, a thick straight wing with drooped tips and two gear pods whose wheels never quite fold
away, two big round engines high on the back of the body, and a wide tailplane between two square fins.
See ../jetkit.py for the frame and the helpers.
"""
import sys
from math import cos, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import FX, Jet, blobs, digits, insignia, mix, output_folder, sec, smooth  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:Fairchild_Republic_A-10_Thunderbolt_II_3-view.svg', 'use': 'Three-view (CC BY-SA 3.0): plan, side and front outlines measured as a size reference; no lines or geometry imported'},
    {'url': 'https://commons.wikimedia.org/wiki/File:A-10C_Thunderbolt_II.jpg', 'use': 'Photograph (public domain): two-tone grey, wheels, markings; not used as a texture'},
    {'url': 'https://commons.wikimedia.org/wiki/File:A-10C_Thunderbolt_(19945086211).jpg', 'use': 'Photograph of the nose (CC BY 2.0): muzzle face, windshield frame, fan face and nose lines as seen from outside'},
    {'url': 'https://www.digitalcombatsimulator.com/en/products/planes/tank_killer/', 'use': 'DCS A-10C II variant identity'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines follow a public A-10 three-view fitted to 16.26 m length and 17.53 m span, not survey measurements.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail. The gun is a plain muzzle outline; the engines show a plain fan face.',
    'Eleven empty pylons, no stores, no targeting pod.',
    'Two-tone grey paint, number, tail code and insignia are generic, not a real unit. Panel lines are illustrative.',
    'Gear, flaps and the split ailerons that serve as speedbrakes move on single hinges to show their position; no real linkage or sequence.',
]
TOP, BLACK = (.47, .52, .56), (.10, .11, .12)


def tones(kind, p, n):
    x, y, z = p
    if kind == 'gun':
        return (1.3, 1.35, 1.4)
    c = (1, 1, 1)
    # Darker grey on the back, the wings and the engine tops, light grey below: the edge wanders.
    c = mix(c, TOP, smooth(.05, .45, n[2] + .16 * blobs(p, 2.6, 1.6)))
    # The painted false canopy under the nose, and the black tips of the gear pods.
    if n[2] < -.3 and z < -.55 and abs(x) < .62:
        c = mix(c, (.36, .38, .40), smooth(2.0, 2.25, y) * smooth(4.7, 4.45, y) * smooth(.62, .40, abs(x)))
    if 2.2 < abs(x) < 3 and z < -.4:
        c = mix(BLACK, c, smooth(6.06, 6.20, y))
    k = 1 + .045 * blobs(p, 3.9, .7)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('a10c', 'A-10C II Tank Killer', 16.26, 17.53, (.41, .435, .455), tones, REFERENCES, CAVEATS)
    j.loft('Fuselage', [
        sec(.20, .035, -.425, -.355), sec(.215, .10, -.49, -.285), sec(.27, .19, -.55, -.195), sec(.42, .31, -.61, -.05), sec(.70, .44, -.68, .115, -.25, .95, .85), sec(1.10, .55, -.755, .265, -.22, .9, .7), sec(1.75, .645, -.825, .455, -.17, .83, .52),
        sec(3.0, .685, -.84, .58, -.12, .72, .45), sec(4.0, .685, -.83, .69, -.1, .75, .45), sec(4.6, .685, -.825, .81, -.08, .78, .45), sec(4.95, .685, -.82, .97, -.08, .8, .45), sec(6.0, .685, -.80, .935, -.05, .8, .45),
        sec(8.0, .685, -.745, .83, -.05, .75, .5), sec(10.2, .67, -.645, .70, -.02, .76, .6), sec(13.0, .525, -.51, .54, 0, .85, .8), sec(14.2, .46, -.45, .475, 0, .9, .9),
        sec(15.5, .365, -.385, .36, 0, 1, 1), sec(16.07, .17, -.21, .17), sec(16.2, .05, -.07, .05)], steps=2, seg=32)
    j.tube('Tail light', [(0, 16.15, -.01), (0, 16.26, -.01)], .03, tone='frame', seg=6)
    # The gun: fairing under the chin a hand left of the centre line, barrel cluster and seven muzzles on its face.
    gx, gz = -.09, -.735
    j.loft('Gun fairing', [sec(.25, .135, -.86, -.60, x=gx), sec(.62, .175, -.875, -.52, x=gx), sec(1.1, .22, -.905, -.45, x=gx), sec(1.7, .22, -.90, -.45, x=gx), sec(2.35, .12, -.84, -.5, x=gx)], steps=1, seg=14)
    ring = lambda y, r, m=14: [(gx + r * cos(2 * pi * k / m), y, gz + r * sin(2 * pi * k / m)) for k in range(m)]
    j.mesh('Gun muzzle', ring(.28, .112) + ring(.03, .112) + ring(.008, .095) + ring(.008, .03), [(a * 14 + k, a * 14 + (k + 1) % 14, (a + 1) * 14 + (k + 1) % 14, (a + 1) * 14 + k) for a in range(3) for k in range(14)] + [tuple(range(42, 56))],
           'metal', 'gun', lambda c: (c[0] - gx, -.05 if c[1] > .02 else -9, c[2] - gz))
    for i in range(7):
        a = 2 * pi * i / 7
        cx, cz = gx + .066 * cos(a), gz + .066 * sin(a)
        j.mesh(f'Muzzle {i}', [(cx + .021 * cos(2 * pi * k / 8), .002, cz + .021 * sin(2 * pi * k / 8)) for k in range(8)], [tuple(range(8))], 'dark', '', lambda c: (0, -1, 0))
    j.canopy([(1.61, .20, .03, .40), (1.72, .31, .12, .405), (2.05, .39, .375, .435), (2.45, .445, .665, .49), (2.72, .465, .81, .53), (3.1, .47, .815, .575), (3.6, .46, .715, .655), (4.1, .43, .52, .76), (4.55, .385, .27, .855), (4.85, .34, .08, .92)],
             bows=[(2.90, -.24), (4.79, 0)], pilot=[3.12], seg=18, steps=3)
    for s in (-1, 1):
        j.drape('Canopy glass', 'Windshield post %d' % s, [(s * .20, 1.70, 3), (s * .215, 2.60, 3)], (0, 0, -1), width=.075, lift=.012, tone='frame', every=.2)
    j.drape('Fuselage', 'Nose line front', [(-.30, .82, 3), (.30, .82, 3)], (0, 0, -1), width=.04, tone=BLACK, every=.08)
    j.drape('Fuselage', 'Nose line back', [(-.27, 1.18, 3), (.27, 1.18, 3)], (0, 0, -1), width=.04, tone=BLACK, every=.08)
    j.drape('Fuselage', 'Nose line mid', [(0, .84, 3), (0, 1.16, 3)], (0, 0, -1), width=.04, tone=BLACK, every=.1)
    j.drape('Fuselage', 'Receptacle', [(-.17, 1.38, 3), (.17, 1.38, 3)], (0, 0, -1), width=.26, tone='seam', every=.1)

    wing = [(.45, 6.87, 9.93, -.48, .275), (2.60, 6.87, 9.93, -.48, .275), (2.95, 6.97, 9.93, -.455, .27), (8.38, 7.52, 9.59, .175, .165), (8.58, 7.63, 9.575, .15, .135), (8.71, 7.86, 9.57, .07, .10), (8.78, 8.25, 9.56, -.04, .055), (8.80, 8.70, 9.54, -.12, .018)]
    j.wing('Wing', wing, (1.02, 2.66), cut=.60, droop=30, gap=.5, outer=(3.06, 5.02), split=(5.13, 8.02))
    for n, x in enumerate((-5.90, -4.80, -3.62, -1.63, -.60, 0, .60, 1.63, 3.62, 4.80, 5.90), 1):
        r = abs(x)
        front, under, foot = (6.98, -.70, -1.06) if r < 2 else (6.80 + .10 * (r - 3), -.70 + .116 * (r - 2.95), -.95 + .115 * (r - 3.62))
        if r < 1:
            front, under = 7.35, -.72
        j.slab(f'Pylon {n}', [(x, front, foot + .13), (x, front + .12, foot), (x, front + 1.95, foot), (x, front + 2.10, foot + .10), (x, front + 2.05, under), (x, front + .30, under)], .13 if 5 > r > 1 else .11)
        j.labels.append(f'Pylon {n}')

    for s, word in ((-1, 'port'), (1, 'starboard')):
        ex = s * 1.447
        j.intake('Engine ' + word, [sec(9.655, .60, .19, 1.385, x=ex), sec(9.74, .69, .10, 1.465, x=ex), sec(9.95, .757, .03, 1.525, x=ex), sec(10.8, .762, -.005, 1.485, x=ex), sec(12.1, .745, -.08, 1.39, x=ex), sec(12.55, .675, -.045, 1.29, x=ex), sec(12.98, .505, .12, 1.115, x=ex)],
                 lip=.055, depth=.62, seg=30, steps=2, back=False)
        fan(j, word, ex, 10.02, .775)
        # The open rear: a dark ring round the core pipe.
        rim = lambda y, r: [(ex + r * cos(2 * pi * k / 30), y, .6175 + r * sin(2 * pi * k / 30)) for k in range(30)]
        quad = lambda a: [(a * 30 + k, a * 30 + (k + 1) % 30, (a + 1) * 30 + (k + 1) % 30, (a + 1) * 30 + k) for k in range(30)]
        j.mesh('Engine rear lip ' + word, rim(12.98, .4985) + rim(12.965, .465), quad(0), 'metal', 'burnt', lambda c: (0, 1, 0))
        j.mesh('Engine rear ' + word, rim(12.965, .465) + rim(12.6, .44), quad(0) + [tuple(range(30, 60))], 'dark', '', lambda c: (ex - c[0], .4, .6175 - c[2]))
        j.nozzle('Exhaust ' + word, ex, .63, 12.55, 13.17, .335, .215, petals=10, bend=.4)
        j.loft('Engine pylon ' + word, [sec(9.95, .06, .42, .60, x=s * .74), sec(10.7, .24, .26, .70, x=s * .70), sec(12.2, .27, .20, .66, x=s * .64), sec(13.0, .17, .28, .56, x=s * .52), sec(13.7, .02, .38, .43, x=s * .42)], steps=2, seg=10)
        j.loft('Gear pod ' + word, [sec(5.86, .05, -.93, -.80, x=s * 2.595), sec(5.98, .16, -1.02, -.70, x=s * 2.595), sec(6.14, .23, -1.07, -.59, x=s * 2.595), sec(6.4, .29, -1.11, -.47, x=s * 2.595), sec(6.95, .325, -1.12, -.335, x=s * 2.595), sec(7.8, .33, -1.04, -.32, x=s * 2.595),
                                    sec(8.7, .29, -.86, -.34, x=s * 2.595), sec(9.35, .17, -.70, -.42, x=s * 2.595), sec(9.62, .03, -.62, -.56, x=s * 2.595)], steps=1, seg=18)
        j.slab('Wing root fillet ' + word, [(s * .60, 8.1, -.34), (s * 1.12, 9.70, -.42), (s * .60, 10.6, -.42)], .16, normal=(0, 0, 1))
        j.foil('Tailplane ' + word, [(.25, 14.10, 15.98, -.15, .10), (2.80, 14.10, 15.98, -.15, .09)], s, gap=.7)
        fin = [(-.86, 14.20, 14.42, 2.865, .02), (-.80, 14.04, 14.62, 2.865, .05), (-.62, 13.91, 15.22, 2.865, .10), (-.40, 13.86, 16.02, 2.865, .145), (1.88, 14.24, 15.64, 2.845, .07)]
        j.foil('Fin ' + word, fin, s, upright=True, gap=.45)
        j.foil('Fin tip ' + word, [fin[-1], (2.05, 14.32, 15.61, 2.843, .058), (2.14, 14.45, 15.60, 2.842, .042), (2.18, 14.72, 15.50, 2.842, .018)], s, upright=True, mat='side')
        j.drape('Fin ' + word, 'Rudder ' + word, [(s * 5, 15.36, -.45), (s * 5, 15.18, 1.85)], (-s, 0, 0), every=.6)
        j.drape('Tailplane', 'Elevator ' + word, [(s * .5, 15.27, 2), (s * 2.6, 15.27, 2)], (0, 0, -1), every=.7)
        j.drape('Wing ', 'Slat ' + word, [(s * 3.05, 7.40, 2), (s * 8.3, 7.88, 2)], (0, 0, -1), every=.8)
        j.drape('Engine ' + word, 'Cowl front ' + word, [(ex, 9.97, 3), (ex + s * .55, 9.95, 3), (ex + s * .72, 9.95, 3)], (0, 0, -1), every=.12)
        for y in (10.72, 11.52):
            j.drape('Engine ' + word, f'Cowl {y} ' + word, [(s * 5, y + .02, 1.36), (s * 5, y, .1)], (-s, 0, 0), every=.12)
        for y in (2.1, 5.0, 6.15, 8.82):
            j.drape('Fuselage', f'Frame {y} ' + word, [(s * 3, y, .40 if y < 3 else .72), (s * 3, y, -.60)], (-s, 0, 0), every=.14)
        j.drape('Fuselage', 'Side seam ' + word, [(s * 3, 3.0, .02), (s * 3, 3.7, .02), (s * 3, 3.75, .2), (s * 3, 6.1, .21)], (-s, 0, 0), every=.3)
        for y, z in ((3.9, .52), (4.55, .33), (5.3, -.1), (5.95, .12)):
            j.drape('Fuselage', f'Hatch {y} ' + word, [(s * 3, y - .08, z), (s * 3, y + .08, z)], (-s, 0, 0), width=.11, every=.1)
        j.drape('Fuselage', 'Nose light ' + word, [(s * 3, .83, -.24), (s * 3, .90, -.24)], (-s, 0, 0), width=.08, tone='slot')
        # The wheel stays half out of the pod when it is up.
        j.gear_leg(word, (s * 2.62, 8.26, -1.94), (s * 2.62, 8.10, -.50), .48, .26, ('x', 77), stays=True)
        j.decal('Insignia', 'Fuselage', (s * 3, 5.62, .42), (-s, 0, 0), (0, 0, 1), insignia(.24), step=.014)
        j.decal('Number', 'Fuselage', (s * 3, 1.32, -.22), (-s, 0, 0), (0, 0, 1), digits('642', .23, (.05, .055, .06)))
        j.decal('Tail code', 'Fin', (s * 5, 14.72, 1.05), (-s, 0, 0), (0, 0, 1), FX(.46, (.06, .065, .07)))
    j.gear_leg('nose', (.35, 3.08, -2.075), (.31, 3.2, -.80), .345, .22, ('x', 98), drag=(.31, 2.3, -.82), door=[(.08, 2.45, -.84), (.02, 2.45, -1.20), (.02, 3.3, -1.20), (.08, 3.3, -.84)])
    j.slab('Dorsal aerial', [(0, 6.24, .92), (0, 6.30, 1.18), (0, 6.42, 1.18), (0, 6.46, .92)], .05, tone='frame')
    for n, (y, h, w) in enumerate(((12.38, .46, .20), (12.72, .34, .16), (13.12, .42, .16))):
        j.slab(f'Belly aerial {n}', [(0, y - .06, -.48), (0, y + .10 * n, -.52 - h), (0, y + .10 * n + w, -.52 - h), (0, y + w, -.48)], .03, tone='frame')
    j.decal('Insignia wing', 'Wing ', (-6.9, 8.1, 3), (0, 0, -1), (0, -1, 0), insignia(.33))
    j.decal('Insignia wing', 'Wing ', (6.9, 8.1, -3), (0, 0, 1), (0, -1, 0), insignia(.33))
    j.finish(out / 'a10c', '../create_a10c.py')


def fan(j, word, x, y, z):
    """The fan face a player sees looking into the engine: plain flat blades round a light hub."""
    verts, faces, n = [], [], 22
    for k in range(n):
        a, b = 2 * pi * k / n, 2 * pi * (k + .62) / n
        verts += [(x + .15 * cos(a), y, z + .15 * sin(a)), (x + .52 * cos(a), y, z + .52 * sin(a)), (x + .52 * cos(b), y + .07, z + .52 * sin(b)), (x + .15 * cos(b), y + .07, z + .15 * sin(b))]
        faces.append(tuple(range(4 * k, 4 * k + 4)))
    j.mesh('Fan ' + word, verts, faces, 'gear', (.17, .18, .19), lambda c: (0, -1, 0))
    j.loft('Fan hub ' + word, [sec(y - .28, .03, z - .03, z + .03, x=x), sec(y - .20, .11, z - .11, z + .11, x=x), sec(y + .02, .165, z - .165, z + .165, x=x)], steps=1, seg=12, tone='frame')


if __name__ == '__main__':
    folder, _ = output_folder(['a10c'])
    build(folder)

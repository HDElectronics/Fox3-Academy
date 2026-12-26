"""Original JF-17 exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_jf17.py -- --out REVIEW [--only jf17]

What the silhouette has to say: a small single-engine jet with half-moon cheek intakes and their bumps under short
root extensions, a trapezoid wing with tip missiles, one tall fin that leans back under a long tip fairing, and two
ventral fins below the exhaust. No free three-view was found, so the outlines are estimates from published length and
span and from photographs; the manifest says so. See ../jetkit.py for the frame and the helpers.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import Jet, blobs, digits, mix, output_folder, sec, smooth  # noqa: E402

REFERENCES = [
    {'url': 'https://www.pac.org.pk/jf-17', 'use': 'manufacturer page: length and span; outlines are artist estimates, no drawing was measured'},
    {'url': 'https://www.digitalcombatsimulator.com/en/products/planes/jf-17/', 'use': 'DCS variant identity'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial, fitted to 14.9 m length and 9.45 m span over the wingtip rails. No public three-view was measured: outlines are estimates.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail, empty wingtip rails, no refuelling probe.',
    'Two-tone grey paint and the number are generic, not a real aircraft; no national marking. Panel lines are illustrative.',
    'Gear, flaps and speedbrakes move on single hinges to show their position; no real linkage or sequence.',
]
TOP = (.56, .62, .68)


def tones(kind, p, n):
    x, y, z = p
    up = smooth(-.10, .45, n[2] + .12 * blobs(p, 6.1, 1.4))
    c = mix((1, 1, 1), TOP, up)
    c = mix(c, (.40, .45, .50), up * smooth(-.05, .05, blobs((abs(x), y, z), 4.4, 2.2) - .12))
    if y < 1.95 and abs(x) < .55:
        c = (.50, .53, .55)
    if 2.0 < y < 3.0 and abs(x) < .24 and z > .3:
        c = mix(c, (.24, .26, .28), .85)
    k = 1 + .04 * blobs(p, 9.3, .7)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('jf17', 'JF-17 Thunder', 14.9, 9.45, (.40, .425, .44), tones, REFERENCES, CAVEATS, rise=.05)
    j.loft('Forebody', [
        sec(0, .012, -.012, .012), sec(.30, .035, -.035, .035), sec(.42, .10, -.09, .10), sec(.85, .235, -.20, .25), sec(1.4, .36, -.31, .38), sec(1.95, .45, -.39, .47), sec(2.7, .53, -.45, .60, .05),
        sec(3.6, .575, -.49, .66, .06, .9, .9), sec(4.6, .60, -.52, .72, .06, .85, .85), sec(5.6, .62, -.54, .92, .08, .9, .8), sec(6.6, .62, -.55, 1.00, .1, 1, .75)], steps=2, seg=32)
    j.loft('Body', [sec(5.0, .52, -.52, .52, .05, .8, .7), sec(6.0, .86, -.55, .66, .05, .7, .65), sec(7.4, .98, -.56, .70, .05, .75, .65), sec(9.0, .92, -.56, .70, .06, .8, .7), sec(10.8, .78, -.54, .68, .06, .9, .8),
                    sec(12.4, .62, -.50, .62, .05, 1, .95), sec(13.85, .515, -.47, .55, .04, 1, 1)], steps=2, seg=32)
    j.loft('Spine', [sec(5.2, .22, .6, 1.10, .85), sec(5.9, .40, .5, 1.17, .82), sec(7.2, .38, .5, 1.08, .78), sec(8.8, .30, .5, .98, .74), sec(10.4, .22, .5, .90, .7), sec(12.6, .14, .4, .74, .6)], steps=2, seg=18)
    j.canopy([(2.75, .03, .02, .60), (3.1, .29, .24, .61), (3.6, .425, .49, .63), (4.1, .465, .63, .65), (4.6, .455, .61, .69), (5.05, .39, .50, .76), (5.4, .25, .33, .85), (5.6, .08, .08, 1.06)],
             bows=[(3.55, .14), (5.12, .0)], pilot=[4.15], seg=20)
    j.nozzle('Exhaust', 0, .04, 13.82, 14.88, .505, .375, petals=15)
    j.foil('Fin', [(.62, 9.3, 13.35, 0, .05), (.80, 10.15, 13.38, 0, .085), (1.15, 10.6, 13.44, 0, .08), (2.75, 12.15, 13.74, 0, .045)], 1, upright=True, gap=.4)
    j.foil('Fin tip', [(2.75, 12.15, 13.74, 0, .045), (3.20, 12.58, 13.82, 0, .03)], 1, upright=True, mat='side')
    j.loft('Fin tip fairing', [sec(12.1, .02, 3.18, 3.25), sec(12.4, .085, 3.12, 3.33), sec(13.95, .09, 3.12, 3.33), sec(14.22, .05, 3.17, 3.29)], steps=1, seg=12, tone='frame')
    j.drape('Fin', 'Rudder', [(5, 12.95, .95), (5, 13.36, 2.65)], (-1, 0, 0), every=.5)
    root = [(.55, 4.75, 11.45, .30, .02), (.80, 5.25, 11.45, .28, .035), (1.02, 6.05, 11.45, .23, .05), (1.22, 6.95, 11.45, .16, .07), (1.32, 7.3, 11.45, .12, .09)]
    wing = [(.80, 6.85, 11.52, .10, .13), (1.32, 7.32, 11.46, .09, .12), (4.30, 9.86, 11.10, .0, .045), (4.56, 10.10, 11.06, -.01, .035)]
    j.wing('Wing', wing, (1.45, 3.35), cut=.78, droop=25, gap=.26)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.foil('Root extension ' + word, root, s, gap=.45)
        j.intake('Intake ' + word, [sec(4.62, .30, -.50, .44, -.02, .85, .85, s * .80, .22), sec(5.4, .36, -.53, .50, -.02, .8, .8, s * .78), sec(6.8, .36, -.55, .50, -.02, .75, .75, s * .70), sec(8.6, .22, -.50, .40, -.02, .8, .8, s * .68)], seg=26, steps=2, depth=.8, lip=.035)
        j.loft('Intake bump ' + word, [sec(3.75, .02, -.10, .02, x=s * .56), sec(4.3, .13, -.34, .28, x=s * .54), sec(4.8, .18, -.42, .36, x=s * .55), sec(5.3, .14, -.36, .30, x=s * .56)], steps=2, seg=16)
        j.foil('Tailplane ' + word, [(.45, 11.35, 14.35, -.02, .08), (.70, 11.70, 14.42, -.03, .075), (2.45, 13.42, 14.45, -.10, .03), (2.70, 13.72, 14.38, -.11, .018)], s, gap=.45)
        j.slab('Ventral fin ' + word, [(s * .38, 10.9, -.44), (s * .60, 11.55, -1.02), (s * .60, 12.55, -.98), (s * .38, 13.0, -.40)], .045, normal=(1, 0, .35 * s))
        j.tube('Wingtip rail ' + word, [(s * 4.63, 9.25, -.02), (s * 4.63, 9.5, -.02), (s * 4.63, 11.7, -.02)], .075, tone='frame', seg=8)
        j.drape('Wing ', 'Slat ' + word, [(s * 1.5, 7.95, 2), (s * 4.4, 10.15, 2)], (0, 0, -1), every=.7)
        j.drape('Wing ', 'Aileron ' + word, [(s * 3.4, 10.75, 2), (s * 4.4, 10.85, 2)], (0, 0, -1), every=.5)
        j.drape('Forebody', 'Frame 1.95 ' + word, [(s * 3, 1.95, .38), (s * 3, 1.95, -.30)], (-s, 0, 0), every=.12)
        j.drape('Body', 'Frame 9.4 ' + word, [(s * 3, 9.4, .6), (s * 3, 9.4, .25)], (-s, 0, 0), every=.12)
        j.gear_leg(word, (s * 1.30, 8.6, -1.22), (s * .85, 8.2, -.42), .36, .22, ('x', 97), drag=(s * .75, 9.1, -.5), door=[(s * 1.05, 8.0, -.50), (s * 1.22, 8.0, -.95), (s * 1.22, 8.8, -.95), (s * 1.05, 8.8, -.50)])
        name = 'speedbrake.' + word
        j.pivot(name, 'speedbrake', (s * .60, 12.0, .10), (0, 0, 1), -s * .85)
        j.slab(name, [(s * .595, 12.0, -.18), (s * .595, 12.0, .36), (s * .47, 13.05, .30), (s * .47, 13.05, -.14)], .03, pivot=name)
        j.decal('Number', 'Forebody', (s * 3, 2.75, .06), (-s, 0, 0), (0, 0, 1), digits('17', .30, (.13, .15, .17)))
    j.gear_leg('nose', (0, 3.75, -1.36), (0, 3.6, -.42), .22, .16, ('x', -98), drag=(0, 2.9, -.42), door=[(.24, 3.3, -.46), (.30, 3.3, -.80), (.30, 4.2, -.80), (.24, 4.2, -.46)])
    j.finish(out / 'jf17', '../create_jf17.py')


if __name__ == '__main__':
    folder, _ = output_folder(['jf17'])
    build(folder)

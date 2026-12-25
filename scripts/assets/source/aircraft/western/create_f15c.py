"""Original F-15C exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_f15c.py -- --out REVIEW [--only f15c]

What the silhouette has to say, read off the public three-view in REFERENCES: two tall narrow upright fins with tip
pods on booms outside the engines, notched tailplanes reaching behind the nozzles, a broad wing whose rear edge runs
straight and then sweeps back to a raked tip, boxy intakes with the upper lip far ahead of the lower one, a big
domed canopy running into a long humped back. See ../jetkit.py for the frame and the helpers.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import FX, Jet, blobs, insignia, mix, output_folder, sec, smooth  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:McDonnell_Douglas_F-15_Eagle_3-view.svg', 'use': 'US Army recognition drawing (public domain): plan, side and front outlines measured as a size reference; no lines or geometry imported. It shows the two-seat canopy; the single-seat canopy is an artist estimate'},
    {'url': 'https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104501/f-15-eagle/', 'use': 'length, span and height'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines follow a public three-view fitted to 19.4 m length and 13.1 m span, not survey measurements.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail, no stores.',
    'Two-tone grey paint and markings are generic, not a real unit. Panel lines are illustrative.',
    'Gear, flaps and speedbrake move on single hinges to show their position; no real linkage or sequence.',
]
DARK = (.50, .53, .56)


def tones(kind, p, n):
    x, y, z = p
    c = (1, 1, 1)
    patch = smooth(-.05, .05, blobs((abs(x) * .8, y, z * .6), 2.9, 2.6) - .02 + .12 * n[2])
    c = mix(c, DARK, patch * smooth(-.35, .15, n[2] + .1))
    if y < 1.62 and abs(x) < .6:
        c = (.60, .63, .66)
    if 2.1 < y < 3.45 and abs(x) < .34 and z > .5:
        c = mix(c, (.26, .28, .30), .85)
    # Bare hot metal around the engines, below the deck between the booms.
    hot = smooth(15.3, 16.3, y) * smooth(.60, .45, z) * smooth(1.62, 1.45, abs(x))
    c = mix(c, (.34, .32, .30), hot * .9)
    k = 1 + .04 * blobs(p, 5.1, .7)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('f15c', 'F-15C Eagle', 19.4, 13.1, (.355, .375, .39), tones, REFERENCES, CAVEATS)
    j.loft('Forebody', [
        sec(0, .012, -.012, .012), sec(.12, .13, -.06, .09), sec(.35, .27, -.12, .19), sec(.75, .405, -.21, .36), sec(1.25, .505, -.305, .53), sec(1.62, .55, -.355, .63),
        sec(2.4, .62, -.42, .81, .12, .95, .92), sec(3.2, .67, -.45, .95, .16, .9, .85), sec(4.2, .73, -.46, 1.0, .18, .8, .8), sec(5.4, .75, -.475, 1.0, .2, .75, .75),
        sec(6.6, .74, -.49, .98, .2, .7, .7), sec(8.2, .70, -.5, .90, .2, .7, .7)], steps=2, seg=36, back=True)
    j.loft('Back', [sec(5.7, .20, .8, 1.10, .9), sec(6.3, .47, .75, 1.44, .95, .95), sec(7.0, .56, .7, 1.51, .95, .95), sec(8.2, .54, .6, 1.40, .88, .95), sec(9.6, .43, .6, 1.25, .84), sec(11.0, .30, .6, 1.06, .82), sec(12.9, .03, .7, .86, .8)], steps=2, seg=20)
    j.loft('Centre body', [sec(7.2, 1.15, .66, .75), sec(7.85, 1.80, .30, .79, .5, .45, .7), sec(9.3, 1.93, -.15, .85, .42, .42, .7), sec(12.0, 1.98, -.2, .87, .42, .42, .7),
                           sec(14.6, 1.98, -.2, .87, .42, .42, .7), sec(16.0, 1.72, -.2, .84, .38, .5, .8), sec(17.1, 1.25, -.1, .66, .3, .6, .9), sec(17.7, .75, .0, .40, .2, .8, 1)], steps=2, seg=32)
    j.canopy([(3.22, .03, .02, .945), (3.55, .33, .27, .95), (4.05, .50, .575, .965), (4.6, .57, .80, .98), (5.1, .585, .83, .99), (5.7, .56, .72, 1.0), (6.25, .47, .50, 1.02), (6.55, .36, .33, 1.05), (6.72, .20, .14, 1.12)],
             bows=[(4.02, .12), (6.18, .05)], pilot=[4.72], seg=22)
    wing = [(1.75, 9.23, 15.17, .60, .16), (4.06, 11.53, 15.17, .42, .115), (5.97, 13.43, 15.63, .25, .065), (6.45, 13.91, 14.80, .20, .035), (6.60, 14.07, 14.50, .19, .02)]
    j.wing('Wing', wing, (1.95, 4.02), cut=.81, droop=35, gap=.24)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.intake('Intake ' + word, [sec(5.72, .43, -.60, .70, .1, .30, .30, s * 1.09, 2.0), sec(8.1, .46, -.70, .74, 0, .32, .32, s * 1.12), sec(10.0, .53, -.72, .70, 0, .42, .42, s * 1.06),
                                    sec(13.0, .60, -.70, .66, 0, .6, .6, s * .96), sec(15.6, .60, -.62, .62, 0, .85, .85, s * .84), sec(17.0, .555, -.555, .555, 0, 1, 1, s * .79)], seg=32, steps=2, depth=.9)
        j.nozzle('Exhaust ' + word, s * .79, 0, 16.98, 18.42, .55, .40, petals=15)
        j.loft('Tail boom ' + word, [sec(12.6, .06, .30, .60, x=s * 1.90), sec(14.2, .23, -.12, .72, .35, .8, .8, s * 1.86), sec(16.4, .235, -.16, .66, .3, .8, .8, s * 1.83), sec(17.7, .17, -.12, .44, .2, .8, .9, s * 1.80), sec(18.75, .02, -.03, .06, x=s * 1.79)], steps=2, seg=16)
        # Fins: tall and narrow, rear edge almost upright, each with its pod on top.
        root, top = (.55, 15.45, 18.55, 1.70, .10), (3.45, 17.87, 18.79, 1.66, .035)
        cap = j.station_at([root, top], 3.0)
        j.foil('Fin ' + word, [root, cap], s, upright=True, gap=.45)
        j.foil('Fin tip ' + word, [cap, top, (3.70, 18.07, 18.80, 1.655, .03)], s, upright=True, mat='side')
        j.loft('Fin pod ' + word, [sec(17.55, .012, 3.735, 3.76, x=s * 1.655), sec(17.72, .055, 3.69, 3.80, x=s * 1.655), sec(18.55, .06, 3.685, 3.805, x=s * 1.655), sec(18.98, .03, 3.715, 3.775, x=s * 1.655)], steps=1, seg=10, tone='frame')
        j.foil('Tailplane ' + word, [(1.70, 15.92, 18.62, .02, .085), (1.86, 16.04, 18.97, .015, .08), (2.96, 16.90, 19.17, -.03, .06), (2.97, 17.24, 19.17, -.03, .055), (4.07, 18.40, 19.42, -.09, .03),
                                     (4.36, 18.70, 19.24, -.105, .02), (4.44, 18.84, 19.08, -.11, .012)], s, gap=.5)
        j.drape('Wing ', 'Aileron ' + word, [(s * 4.12, 14.35, 2), (s * 5.9, 14.95, 2)], (0, 0, -1))
        j.drape('Wing ', 'Wing rib ' + word, [(s * 4.06, 11.9, 2), (s * 4.06, 15.05, 2)], (0, 0, -1))
        j.drape('Wing ', 'Spar ' + word, [(s * 2.1, 10.6, 2), (s * 5.9, 13.9, 2)], (0, 0, -1), every=.6)
        j.drape('Fin ' + word, 'Rudder ' + word, [(s * 4, 17.75, 1.15), (s * 4, 18.32, 2.92)], (-s, 0, 0))
        for y in (1.62, 3.0):
            j.drape('Forebody', f'Frame {y} ' + word, [(s * 3, y, .45 if y < 2 else .75), (s * 3, y, -.28)], (-s, 0, 0), every=.12)
        for k in range(5):
            j.drape('Centre', f'Louvre {word} {k}', [(s * .85, 11.2 + k * .16, 3), (s * 1.25, 11.2 + k * .16, 3)], (0, 0, -1), width=.05, tone='slot')
        j.gear_leg(word, (s * 1.38, 11.35, -1.42), (s * 1.30, 11.35, -.45), .44, .25, ('x', 97), drag=(s * 1.25, 12.35, -.55),
                   door=[(s * 1.58, 10.95, -.55), (s * 1.66, 10.95, -1.10), (s * 1.66, 11.75, -1.10), (s * 1.58, 11.75, -.55)])
    j.gear_leg('nose', (0, 5.95, -1.57), (0, 5.85, -.42), .29, .20, ('x', 98), drag=(0, 6.9, -.45), door=[(.26, 5.4, -.48), (.34, 5.4, -.92), (.34, 6.5, -.92), (.26, 6.5, -.48)])
    j.pivot('speedbrake.dorsal', 'speedbrake', (0, 7.35, 1.47), (1, 0, 0), .75)
    j.slab('Speedbrake', [(-.34, 7.36, 1.41), (.34, 7.36, 1.41), (.28, 9.75, 1.16), (-.28, 9.75, 1.16)], .04, pivot='speedbrake.dorsal', normal=(0, .1, 1))
    for s in (-1, 1):
        j.decal('Forward insignia', 'Forebody', (s * 3, 4.1, .30), (-s, 0, 0), (0, 0, 1), insignia(.24))
        j.decal('Tail code', 'Fin', (s * 4, 17.62, 2.1), (-s, 0, 0), (0, 0, 1), FX(.42))
    j.decal('Insignia wing', 'Wing ', (-4.75, 13.6, 3), (0, 0, -1), (0, -1, 0), insignia(.46))
    j.decal('Insignia wing', 'Wing ', (4.75, 13.6, -3), (0, 0, 1), (0, -1, 0), insignia(.46))
    j.finish(out / 'f15c', '../create_f15c.py')


if __name__ == '__main__':
    folder, _ = output_folder(['f15c'])
    build(folder)

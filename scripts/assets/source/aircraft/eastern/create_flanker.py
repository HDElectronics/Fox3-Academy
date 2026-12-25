"""Original Su-27, J-11A and Su-33 exteriors for Fox3, recognition-level shape only. One airframe, three finishes.
blender --background --threads 2 --python create_flanker.py -- --out REVIEW [--only su27 j11a su33]

What the silhouette has to say, read off the public three-view in REFERENCES: a full drooping radome, a raised
cockpit whose back falls in one long hump to a flat tail, root extensions that swell smoothly into the wing, slanted
wedge intakes slung well below it, a wing whose rear edge sweeps back to the tip rails, upright fins on booms outside
the engines, and the long tail cone between the nozzles. See ../jetkit.py for the frame and the helpers.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import Jet, bar, blobs, digits, mix, output_folder, sec, smooth, star  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:Sukhoi_Su-27_3-view_line_drawing.svg', 'use': 'US recognition drawing (public domain): plan, side and front outlines measured as a size reference; no lines or geometry imported'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Su-27_05.jpg', 'use': 'US Department of Defense photo (public domain): fin, hump and marking placement'},
    {'url': 'https://www.digitalcombatsimulator.com/en/products/flaming_cliffs/', 'use': 'DCS variant identity'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines follow a public Su-27 three-view fitted to the app length and 14.7 m span, not survey measurements.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail, no stores, wingtip rails empty.',
    'Camouflage, numbers and stars are generic, not a real aircraft. Panel lines are illustrative.',
    'Gear, flaps and speedbrake move on single hinges to show their position; no real linkage or sequence.',
]
RED, WHITE, YELLOW = (.42, .02, .018), (.75, .76, .76), (.72, .50, .05)


def scheme(kind):
    """Camouflage as shares of the base paint: Su-27 two blues, Su-33 deeper sea blues, J-11A greys."""
    mid, deep, nose, seed = {
        'su27': ((.58, .68, .76), (.40, .52, .62), (1, .93, .86), 1.3),
        'su33': ((.62, .74, .80), (.36, .50, .58), (.98, .95, .90), 3.1),
        'j11a': ((.74, .77, .80), (.58, .62, .66), (.36, .38, .40), 5.2)}[kind]

    def tones(what, p, n):
        x, y, z = p
        c = (1, 1, 1)
        up = smooth(-.30, .15, n[2])
        c = mix(c, mid, up * smooth(-.05, .05, blobs((abs(x), y, z), seed, 2.4) + .05))
        c = mix(c, deep, up * smooth(-.05, .05, blobs((abs(x), y, z), seed + 2.4, 2.1) - .22))
        if y < 2.05 and abs(x) < .8:
            c = nose
        if 2.4 < y < 4.2 and abs(x) < .22 and z > .8:
            c = mix(c, (.30, .33, .35), .85)
        hot = smooth(16.6, 18.0, y) * smooth(.30, .10, z) * smooth(1.85, 1.6, abs(x))
        c = mix(c, (.40, .36, .32), hot * .85)
        k = 1 + .04 * blobs(p, 6.0, .7)
        return tuple(v * k for v in c)
    return tones


def build(out, kind):
    naval = kind == 'su33'
    name, length, paint = {'su27': ('Su-27', 21.9, (.36, .455, .52)), 'su33': ('Su-33', 21.2, (.33, .44, .50)), 'j11a': ('J-11A', 21.9, (.36, .385, .40))}[kind]
    caveats = CAVEATS + ({'su33': ['Su-33 cues: canards, wing fold line, tailhook, twin nose wheels, shorter tail cone; the wing outline is the Su-27 one.'],
                          'j11a': ['The J-11A uses the Su-27 outer shape in its own greys; antenna and production differences are not verified.']}.get(kind, []))
    j = Jet(kind, name, length, 14.7, paint, scheme(kind), REFERENCES, caveats, rise=-.20)
    tail = length - 21.9   # the Su-33 tail cone ends earlier

    j.loft('Forebody', [
        sec(0, .012, -.012, .012), sec(.12, .10, -.07, .11), sec(.35, .215, -.14, .25), sec(.75, .385, -.245, .45), sec(1.3, .53, -.33, .68), sec(2.0, .625, -.385, .87),
        sec(2.7, .655, -.41, 1.01, .28), sec(3.4, .665, -.41, 1.11, .32, .95), sec(4.3, .67, -.38, 1.12, .34, .85, .95), sec(5.4, .68, -.32, 1.17, .34, .85, .95), sec(6.6, .70, -.24, 1.24, .32, .85, .95),
        sec(7.6, .72, -.17, 1.10, .3, .9, 1), sec(8.8, .70, -.08, .9, .3, 1, 1)], steps=2, seg=36)
    # The blended body, thin at the edges and flat between the booms, with one long rounded hump on the centre line.
    j.loft('Body', [sec(6.4, .55, .05, .90, .4, 1, 1), sec(7.2, .90, -.05, .92, .32, 1.1, 1.2), sec(8.2, 1.24, -.12, .90, .27, 1.3, 1.2), sec(9.4, 1.64, -.16, .84, .25, 1.35, 1.1), sec(10.6, 2.02, -.18, .78, .24, 1.35, .9),
                    sec(12.0, 2.14, -.2, .70, .22, 1.2, .7), sec(13.4, 2.14, -.2, .63, .2, 1, .6), sec(14.8, 2.12, -.2, .58, .18, .8, .55), sec(16.4, 2.05, -.2, .555, .15, .7, .6), sec(18.0, 1.75, -.18, .53, .12, .7, .7),
                    sec(18.9, 1.05, -.12, .46, .12, .8, .8), sec(19.3, .30, .0, .30, .15)], steps=2, seg=36)
    j.loft('Hump', [sec(6.5, .60, .3, 1.60, .75), sec(7.3, .78, .25, 1.80, .62), sec(8.3, .92, .2, 1.68, .5), sec(9.6, .98, .15, 1.555, .42), sec(11.0, .98, .1, 1.35, .36), sec(12.4, .92, .1, 1.11, .32), sec(13.8, .80, .1, .845, .3),
                    sec(15.2, .60, .1, .63, .3), sec(16.4, .30, .1, .52, .3)], steps=2, seg=28)
    j.canopy([(3.98, .03, .02, 1.12), (4.35, .33, .26, 1.115), (4.85, .485, .565, 1.12), (5.45, .53, .76, 1.14), (6.05, .53, .80, 1.17), (6.6, .485, .70, 1.21), (7.05, .40, .52, 1.25), (7.45, .22, .30, 1.36), (7.62, .06, .06, 1.52)],
             bows=[(4.75, .30), (6.75, .05)], pilot=[5.55], seg=22)
    ball = .20 if naval else 0
    j.loft('Sensor fairing', [sec(3.22, .10, .95, 1.10, x=ball), sec(3.42, .17, .98, 1.31, x=ball), sec(3.75, .16, 1.0, 1.29, x=ball), sec(4.15, .05, 1.05, 1.16, x=ball)], steps=1, seg=12, tone='frame')
    j.ball('Sensor ball', (ball, 3.40, 1.20), (.125, .125, .125), 'dark')
    j.loft('Tail cone', [sec(16.4, .06, .2, .52, .4), sec(17.6, .22, -.10, .585, .25), sec(19.2 + tail * .4, .25, -.25, .545, .15), sec(20.4 + tail, .19, -.20, .37, .10), sec(21.3 + tail, .10, -.11, .19, .04), sec(21.82 + tail, .035, -.035, .045), sec(21.9 + tail, .01, -.01, .02)], steps=2, seg=18)

    root = [(.60, 3.35, 15.9, .30, .03), (.72, 4.3, 15.9, .30, .045), (.80, 5.25, 15.9, .295, .055), (.93, 6.25, 15.9, .29, .07), (1.10, 7.25, 15.9, .28, .085), (1.33, 8.25, 15.9, .275, .10), (1.63, 9.25, 15.9, .265, .115), (2.04, 10.25, 15.9, .25, .13)]
    wing = [(1.9, 10.05, 15.72, .255, .135), (2.14, 10.40, 15.80, .25, .13), (7.0, 14.93, 17.32, -.02, .04), (7.14, 15.10, 17.32, -.03, .03)]
    j.wing('Wing', wing, (2.25, 5.0), cut=.76, droop=30, gap=.25)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.foil('Root extension ' + word, root, s, gap=.45)
        j.intake('Intake ' + word, [sec(8.62, .42, -1.05, .10, -.45, .35, .35, s * .93, 1.62), sec(10.6, .48, -1.09, .16, -.45, .42, .42, s * 1.17), sec(13.0, .53, -1.17, .14, -.48, .6, .6, s * 1.20),
                                    sec(15.6, .555, -1.07, .18, -.42, .8, .8, s * 1.18), sec(17.6, .56, -.88, .26, -.31, .95, .95, s * 1.15), sec(19.15, .50, -.62, .38, -.12, 1, 1, s * 1.13)], seg=30, steps=2, depth=.9)
        j.nozzle('Exhaust ' + word, s * 1.13, -.12, 19.12, 20.12, .495, .385, petals=16)
        j.loft('Tail boom ' + word, [sec(12.8, .05, .15, .35, x=s * 2.10), sec(14.4, .20, -.05, .56, .22, x=s * 2.08), sec(17.6, .23, -.12, .56, .18, x=s * 2.02), sec(19.2, .17, -.10, .38, .12, x=s * 1.92), sec(20.3, .03, .0, .12, x=s * 1.84)], steps=2, seg=16)
        base, top = (.45, 15.18, 18.40, 2.12, .085), (3.45, 17.33, 18.60, 2.16, .032)
        cap = j.station_at([base, top], 3.02)
        j.foil('Fin ' + word, [base, cap], s, upright=True, gap=.45)
        j.foil('Fin tip ' + word, [cap, top, (3.92, 17.69, 17.78, 2.165, .012)], s, upright=True, mat='side')
        j.tube('Fin spike ' + word, [(s * 2.15, 16.35, 2.94), (s * 2.15, 16.6, 2.94), (s * 2.15, 18.75, 2.96)], .045, tone='frame', seg=6)
        j.slab('Fin root scoop ' + word, [(s * 2.12, 14.9, .50), (s * 2.12, 15.0, .95), (s * 2.12, 15.6, 1.05), (s * 2.12, 16.0, .5)], .14, tone='skin')
        j.slab('Belly strake ' + word, [(s * 2.10, 15.8, .0), (s * 2.16, 16.55, -1.25), (s * 2.16, 17.7, -1.02), (s * 2.10, 17.9, .0)], .045)
        j.foil('Tailplane ' + word, [(1.95, 16.75, 20.0, .03, .085), (2.15, 16.92, 20.10, .02, .08), (4.20, 19.12, 20.40, -.06, .035), (4.55, 19.50, 19.92, -.075, .02), (4.69, 19.66, 19.72, -.08, .012)], s, gap=.5)
        j.tube('Wingtip rail ' + word, [(s * 7.235, 14.0, -.03), (s * 7.235, 14.3, -.03), (s * 7.235, 17.25, -.03)], .105, tone='frame', seg=8)
        j.drape('Wing ', 'Slat ' + word, [(s * 2.3, 11.1, 2), (s * 6.8, 15.3, 2)], (0, 0, -1), every=.6)
        j.drape('Wing ', 'Aileron ' + word, [(s * 5.05, 15.75, 2), (s * 6.85, 16.75, 2)], (0, 0, -1), every=.6)
        j.drape('Fin ' + word, 'Rudder ' + word, [(s * 5, 17.35, .8), (s * 5, 18.02, 2.9)], (-s, 0, 0), every=.5)
        for y in (2.05, 4.9, 6.9):
            j.drape('Forebody', f'Frame {y} ' + word, [(s * 3, y, .80), (s * 3, y, -.2)], (-s, 0, 0), every=.14)
        if naval:
            j.foil('Canard ' + word, [(.95, 6.75, 8.85, .30, .06), (1.35, 6.95, 8.80, .30, .055), (3.05, 8.15, 8.95, .26, .028), (3.20, 8.32, 8.90, .255, .015)], s, gap=.5)
            j.drape('Wing ', 'Fold ' + word, [(s * 4.25, 12.75, 2), (s * 4.25, 15.9, 2)], (0, 0, -1), width=.05)
        j.gear_leg(word, (s * 2.17, 12.9, -1.485), (s * 1.98, 12.55, -.10), .515, .33, ('x', 97), drag=(s * 1.95, 13.7, -.1),
                   door=[(s * 2.38, 12.3, -.25), (s * 2.52, 12.3, -.95), (s * 2.52, 13.4, -.95), (s * 2.38, 13.4, -.25)])
    j.gear_leg('nose', (0, 7.0, -1.66), (0, 6.75, -.30), .34, .20 if naval else .24, ('x', 98), twin=naval, drag=(0, 7.9, -.25), door=[(.30, 6.2, -.36), (.38, 6.2, -.82), (.38, 7.4, -.82), (.30, 7.4, -.36)])
    j.pivot('speedbrake.dorsal', 'speedbrake', (0, 7.95, 1.66), (1, 0, 0), .85)
    j.slab('Speedbrake', [(-.30, 7.96, 1.62), (.30, 7.96, 1.62), (.36, 10.1, 1.41), (-.36, 10.1, 1.41)], .04, pivot='speedbrake.dorsal', normal=(0, .09, 1))
    if naval:
        j.pivot('hook.arrestor', 'hook', (0, 18.3, -.16), (1, 0, 0), .95, down=True)
        j.tube('Hook', [(0, 18.3, -.16), (0, 20.5, -.27), (0, 20.75, -.36)], .05, 'gear', 'strut', 8, 'hook.arrestor')
    marks(j, kind)
    j.finish(out / kind, '../create_flanker.py')


def marks(j, kind):
    soviet = lambda r: [(RED, star(r * 1.22)), (WHITE, star(r * 1.08)), (RED, star(r * .90))]
    china = lambda r: [(YELLOW, bar(-1.75 * r, -.26 * r, 1.75 * r, .26 * r)), (RED, bar(-1.75 * r, -.19 * r, 1.75 * r, .19 * r)), (YELLOW, star(r * 1.12)), (RED, star(r * .92))]
    mark = china if kind == 'j11a' else soviet
    for s in (-1, 1):
        j.decal('Star fin', 'Fin', (s * 5, 17.35, 2.05), (-s, 0, 0), (0, 0, 1), mark(.30))
        j.decal('Number', 'Forebody', (s * 3, 3.05, .30), (-s, 0, 0), (0, 0, 1), digits({'su27': '27', 'su33': '62', 'j11a': '11'}[kind], .46, RED))
        j.decal('Star wing', 'Wing ', (s * 5.55, 15.15, 3), (0, 0, -1), (0, -1, 0), mark(.42))
        j.decal('Star wing low', 'Wing ', (s * 5.55, 15.15, -3), (0, 0, 1), (0, -1, 0), mark(.42))


if __name__ == '__main__':
    folder, ids = output_folder(['su27', 'j11a', 'su33'])
    for one in ids:
        build(folder, one)

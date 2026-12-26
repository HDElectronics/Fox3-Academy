"""Original MiG-29S (9-13) exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_mig29s.py -- --out REVIEW [--only mig29s]

What the silhouette has to say, read off the public three-view in REFERENCES: a slim drooping nose with a long probe, a
raised cockpit running into the fat 9-13 back, root extensions that widen in one curve to a mid wing, two round engines
hung well apart under them behind raked wedge intakes, fins on the outer booms with a long low fillet, tailplanes set
outside the nozzles and a flat tail with the airbrakes between them. See ../jetkit.py for the frame and the helpers.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import Jet, blobs, digits, mix, output_folder, sec, smooth, star  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:Mikoyan_MiG-29_3-view.svg', 'use': 'Three-view of the basic 9-12 (CC BY-SA 3.0): plan, side and front outlines measured as a size reference; no lines or geometry imported'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Mikoyan-Gurevich_MiG-29_Fulcrum-C_LSide_EASM_4Feb2010_(14404358840).jpg', 'use': 'Photograph of a parked 9-13 (CC BY 2.0): height and shape of the fat back, place of the number, two-tone grey scheme; not used as a texture'},
    {'url': 'https://www.digitalcombatsimulator.com/en/products/flaming_cliffs/', 'use': 'DCS variant identity'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines follow a public MiG-29 three-view fitted to the app length of 17.3 m (probe tip to tailplane tip) and 11.4 m span, not survey measurements.',
    'The drawing shows the 9-12: the fuller 9-13 back is an estimate from a side photograph.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail, no stores or pylons.',
    'Camouflage, number and stars are generic, not a real aircraft. Panel lines are illustrative.',
    'Gear, flaps and the split tail airbrake move on single hinges to show their position; no real linkage or sequence.',
]
RED, WHITE = (.42, .02, .018), (.75, .76, .76)
BLUE = (.025, .055, .20)
GREEN, NOSE = (.40, .48, .43), (.86, .88, .87)


def tones(kind, p, n):
    x, y, z = p
    c = (1, 1, 1)
    # Light grey all over, large grey-green fields sprayed on everything that faces up or sideways.
    up = smooth(-.35, .05, n[2])
    c = mix(c, GREEN, up * smooth(-.05, .05, blobs((x, y, z), 2.2, 2.0) + .02))
    if y < 2.9 and abs(x) < .6:
        c = NOSE
    if 2.9 < y < 4.1 and abs(x) < .20 and z > .4:
        c = mix(c, (.30, .33, .33), .85)
    # The skin round the engines is bare and heat-stained.
    hot = smooth(13.9, 14.9, y) * smooth(1.5, 1.35, abs(x)) * smooth(.25, .12, z)
    c = mix(c, (.40, .37, .33), hot * .85)
    k = 1 + .04 * blobs(p, 6.0, .7)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('mig29s', 'MiG-29S', 17.3, 11.4, (.355, .395, .395), tones, REFERENCES, CAVEATS, rise=-.17)
    j.tube('Probe', [(0, 0, -.345), (0, .66, -.275)], .014, tone='frame', seg=6)
    j.tube('Probe root', [(0, .64, -.278), (0, 1.0, -.24), (0, 1.25, -.215)], .032, tone='frame', seg=8, end=.05)
    j.loft('Forebody', [
        sec(1.08, .03, -.255, -.19), sec(1.5, .165, -.34, .0), sec(1.9, .285, -.425, .17), sec(2.3, .365, -.462, .285), sec(2.9, .43, -.475, .41, -.03), sec(3.4, .447, -.49, .53, .02, .97, 1),
        sec(4.0, .46, -.43, .68, .12, .95, .95), sec(4.6, .475, -.385, .74, .22, .82, .9), sec(5.4, .48, -.36, .81, .27, .78, .85), sec(6.4, .47, -.345, .90, .30, .8, .85),
        sec(7.4, .43, -.34, .80, .25, .9, .85), sec(8.8, .34, -.34, .55, .2, 1, .8), sec(10.2, .20, -.20, .2)], steps=2, seg=36)
    # The lifting body: sharp root extensions, flat over the engines, open between the fin booms at the back.
    j.loft('Body', [sec(4.2, .44, .06, .30, .19), sec(4.8, .645, -.10, .345, .16, 1.15, 1.1), sec(5.6, .885, -.22, .375, .12, 1.3, 1.1), sec(6.4, 1.13, -.26, .385, .10, 1.35, 1.05), sec(7.2, 1.345, -.27, .375, .08, 1.35, 1),
                    sec(8.0, 1.525, -.27, .355, .06, 1.3, 1), sec(8.8, 1.645, -.27, .33, .05, 1.2, .95), sec(9.8, 1.70, -.26, .31, .04, 1.05, .9), sec(11.4, 1.71, -.24, .28, .03, .95, .85), sec(13.0, 1.66, -.20, .25, .02, .8, .8),
                    sec(14.0, 1.52, -.14, .215, .02, .7, .7), sec(14.5, 1.36, -.08, .18, .03, .7, .7), sec(14.62, 1.20, .0, .12, .05)], steps=2, seg=36)
    j.loft('Back', [sec(6.36, .30, .3, 1.165, .80, .9), sec(6.9, .42, .25, 1.16, .66, .85), sec(7.6, .50, .2, 1.115, .52, .85), sec(8.6, .54, .15, 1.01, .45, .85), sec(9.8, .54, .1, .83, .38, .85), sec(11.0, .50, .1, .62, .32, .9),
                    sec(12.2, .42, .05, .435, .25, .95), sec(13.3, .33, .05, .30, .2)], steps=2, seg=28)
    j.canopy([(4.02, .03, .02, .69), (4.28, .27, .17, .665), (4.6, .375, .345, .685), (4.9, .415, .445, .735), (5.2, .425, .495, .765), (5.55, .42, .50, .785), (6.0, .395, .43, .82), (6.36, .35, .345, .85), (6.46, .33, .315, .865)],
             bows=[(4.98, -.13), (6.43, 0)], pilot=[5.42], seg=22)
    j.loft('Sensor fairing', [sec(3.62, .06, .54, .66, x=.17), sec(3.72, .13, .55, .77, x=.17), sec(3.98, .12, .6, .76, x=.17), sec(4.2, .04, .66, .72, x=.17)], steps=1, seg=12, tone='frame')
    j.ball('Sensor ball', (.17, 3.73, .665), (.10, .10, .10), 'dark')
    j.loft('Tail deck', [sec(13.2, .33, -.24, .24, 0, .6, .6), sec(14.4, .375, -.21, .185, 0, .5, .5), sec(15.1, .36, -.13, .085, -.02, .45, .45), sec(15.34, .335, -.085, .04, -.02, .45, .45)], steps=1, seg=20)
    j.tube('Chute canister', [(0, 14.9, -.03), (0, 15.40, -.03), (0, 15.50, -.03)], .105, tone='frame', seg=12, end=.06)
    j.slab('Dorsal aerial', [(0, 7.45, 1.10), (0, 7.62, 1.48), (0, 7.74, 1.48), (0, 7.66, 1.10)], .025, tone='frame')

    wing = [(1.40, 8.63, 12.98, .035, .135), (1.66, 8.88, 13.03, .025, .13), (4.90, 11.84, 13.60, -.115, .052), (5.33, 12.22, 13.69, -.135, .036), (5.52, 12.48, 13.73, -.143, .026), (5.63, 12.80, 13.64, -.148, .015)]
    j.wing('Wing', wing, (1.92, 3.60), cut=.82, droop=25, gap=.25)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.intake('Intake ' + word, [sec(6.72, .335, -.965, -.19, -.58, .32, .32, s * .69, 1.24), sec(8.7, .45, -1.08, .0, -.55, .55, .6, s * .775), sec(10.2, .525, -1.04, .05, -.48, .8, .85, s * .845),
                                    sec(12.0, .53, -.945, .10, -.42, .9, .95, s * .86), sec(13.6, .505, -.875, .14, -.36, 1, 1, s * .87), sec(14.52, .478, -.80, .16, -.32, 1, 1, s * .88)], seg=30, steps=2, depth=.9, lip=.035)
        j.nozzle('Exhaust ' + word, s * .885, -.32, 14.50, 15.77, .462, .405, petals=16, bend=.5)
        j.loft('Tail boom ' + word, [sec(12.2, .06, -.05, .15, x=s * 1.66), sec(13.2, .20, -.14, .17, x=s * 1.57), sec(14.4, .245, -.16, .15, x=s * 1.63), sec(15.2, .225, -.15, .11, x=s * 1.71), sec(15.82, .05, -.06, .03, x=s * 1.85)], steps=2, seg=16)
        # The low box ahead of each fin runs into its long fillet.
        fin = [(.08, 9.95, 15.77, 1.735, .085), (.36, 10.12, 15.71, 1.745, .08), (.385, 11.9, 15.70, 1.75, .078), (.70, 13.08, 15.79, 1.775, .07), (.97, 13.40, 15.83, 1.795, .062), (2.26, 14.80, 15.80, 1.892, .036)]
        cap = [fin[-1], (2.49, 15.05, 15.85, 1.91, .03), (2.70, 15.28, 15.37, 1.926, .012)]
        j.foil('Fin ' + word, fin, s, upright=True, gap=.4)
        j.foil('Fin tip ' + word, cap, s, upright=True, mat='side')
        j.tube('Fin pod ' + word, [(s * 1.878, 15.1, 2.05), (s * 1.878, 15.3, 2.05), (s * 1.878, 15.98, 2.05)], .05, tone='frame', seg=6, end=.02)
        j.foil('Tailplane ' + word, [(1.70, 13.84, 16.26, -.05, .08), (1.90, 14.06, 16.36, -.058, .078), (3.60, 16.06, 17.30, -.17, .034), (3.73, 16.24, 16.86, -.178, .02), (3.80, 16.42, 16.60, -.182, .012)], s, gap=.45)
        j.drape('Wing ', 'Slat ' + word, [(s * 1.80, 9.62, 2), (s * 4.86, 12.06, 2)], (0, 0, -1), every=.6)
        j.drape('Wing ', 'Aileron ' + word, [(s * 3.68, 12.88, 2), (s * 4.86, 13.24, 2), (s * 4.90, 13.55, 2)], (0, 0, -1), every=.5)
        j.drape('Fin ' + word, 'Rudder ' + word, [(s * 5, 15.10, .55), (s * 5, 15.36, 1.75), (s * 5, 15.72, 1.76)], (-s, 0, 0), every=.5)
        j.drape('Tailplane', 'Tail spar ' + word, [(s * 2.0, 15.15, 2), (s * 3.55, 16.55, 2)], (0, 0, -1), every=.6)
        for y in (2.93, 4.28):
            j.drape('Forebody', f'Frame {y} ' + word, [(s * 3, y, .40), (s * 3, y, -.35)], (-s, 0, 0), every=.12)
        j.drape('Body', 'Deck line ' + word, [(s * 1.45, 8.6, 2), (s * 1.45, 9.2, 2), (s * .7, 9.2, 2)], (0, 0, -1), every=.3)
        j.drape('Body', 'Deck line aft ' + word, [(s * 1.4, 11.65, 2), (s * .62, 11.65, 2)], (0, 0, -1), every=.3)
        # Slotted upper intakes on the root extension.
        for i in range(5):
            j.drape('Body', f'Louvre {i} ' + word, [(s * .60, 7.06 + i * .22, 2), (s * 1.0, 7.06 + i * .22, 2)], (0, 0, -1), width=.10, every=.2, tone='slot')
        j.gear_leg(word, (s * 1.53, 10.82, -1.58), (s * 1.50, 11.1, -.12), .40, .29, ('x', 97), drag=(s * 1.42, 10.2, -.2),
                   door=[(s * 1.68, 10.3, -.16), (s * 1.80, 10.3, -.78), (s * 1.80, 11.3, -.78), (s * 1.68, 11.3, -.16)])
        mark = lambda r: [(RED, star(r * 1.22)), (WHITE, star(r * 1.08)), (RED, star(r * .90))]
        j.decal('Star fin', 'Fin', (s * 5, 14.72, 1.45), (-s, 0, 0), (0, 0, 1), mark(.27))
        j.decal('Number', 'Intake ', (s * 3, 8.18, -.46), (-s, 0, 0), (0, 0, 1), digits('29', .46, BLUE))
        j.decal('Star wing', 'Wing ', (s * 4.35, 12.45, 3), (0, 0, -1), (0, -1, 0), mark(.36))
        j.decal('Star wing low', 'Wing ', (s * 4.35, 12.45, -3), (0, 0, 1), (0, -1, 0), mark(.36))
    # Gun port and cooling vents on the port root extension.
    j.drape('Body', 'Gun port', [(-.78, 5.55, 2), (-.78, 5.95, 2)], (0, 0, -1), width=.09, every=.2, tone='slot')
    for i in range(3):
        j.drape('Body', f'Vent {i}', [(-.64, 6.15 + i * .2, 2), (-.76, 6.15 + i * .2, 2)], (0, 0, -1), width=.10, every=.2, tone='slot')
    j.gear_leg('nose', (0, 7.21, -1.70), (0, 6.95, -.34), .28, .14, ('x', -98), twin=True, drag=(0, 6.2, -.35), door=[(.26, 6.6, -.36), (.32, 6.6, -.72), (.32, 7.7, -.72), (.26, 7.7, -.36)])
    for name, z0, z1, tilt in (('upper', .20, .10, .90), ('lower', -.225, -.14, -.90)):
        node = 'speedbrake.' + name
        j.pivot(node, 'speedbrake', (0, 14.36, z0), (1, 0, 0), tilt)
        j.slab('Airbrake ' + name, [(-.33, 14.37, z0), (.33, 14.37, z0), (.31, 15.12, z1), (-.31, 15.12, z1)], .03, pivot=node, normal=(0, .1, 1 if z0 > 0 else -1))
    j.finish(out / 'mig29s', '../create_mig29s.py')


if __name__ == '__main__':
    folder, _ = output_folder(['mig29s'])
    build(folder)

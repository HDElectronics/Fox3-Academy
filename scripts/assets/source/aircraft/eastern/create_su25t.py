"""Original Su-25T exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_su25t.py -- --out REVIEW [--only su25t]

What the silhouette has to say, read off the drawing and photographs in REFERENCES: a deep short nose cut off by a flat
raked window under two long probes, a cockpit that runs straight into the T's fat back, slab-sided engines with oval
intakes tight against the body, a straight-edged shoulder wing with a step in its front edge and blunt pods on its tips,
one tall fin over a slim tail. See ../jetkit.py for the frame and the helpers.
"""
import sys
from math import cos, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import Jet, blobs, digits, mix, outlined, output_folder, sec, smooth, star  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:Suchoi_Su-25.svg', 'use': 'Three-view of the basic Su-25 (CC BY-SA 3.0): wing, engine, tail and front proportions measured as a size reference; no lines or geometry imported'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Su-25T5.jpg', 'use': 'Side photograph of a parked Su-25T (GFDL 1.2): nose window, back, taller fin and brown-green-blue scheme; not used as a texture'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Sukhoi_Su-25TM_%E2%80%9911_red%E2%80%99_(24267294888).jpg', 'use': 'Photograph of the sister Su-25TM (CC BY-SA): tail, wingtip pod and camouflage from behind; not used as a texture'},
    {'url': 'https://www.digitalcombatsimulator.com/en/products/world/', 'use': 'DCS variant identity: the Su-25T attack jet included with DCS World'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines follow a public three-view of the basic Su-25 fitted to 15.3 m length and 14.4 m span, not survey measurements.',
    'No free three-view of the T was found: nose, back, fin height and tail pods are read off a side photograph and are good to about 10 cm.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail; the nose window is a plain pane. Ten empty wing pylons, no stores.',
    'Camouflage, number and stars are generic, not a real aircraft. Panel lines are illustrative.',
    'The real jet stands slightly nose high; here it stands level. Gear, flaps and the split wingtip airbrakes move on single hinges to show their position; no real linkage or sequence.',
]
RED, WHITE = (.42, .02, .018), (.75, .76, .76)
PAINT = (.40, .50, .56)
share = lambda c: tuple(a / b for a, b in zip(c, PAINT))
BLUE, GREEN, BROWN, SAND, TIP = share((.27, .43, .52)), share((.145, .175, .108)), share((.150, .118, .094)), share((.32, .272, .20)), share((.115, .185, .095))


def tones(kind, p, n):
    x, y, z = p
    w = (x + .6 * abs(x), y, z)   # the two sides differ a little, as on the sprayed jets
    c = mix(GREEN, BROWN, smooth(-.05, .05, blobs(w, 1.9, 1.75) - .04))
    c = mix(c, SAND, smooth(-.05, .05, blobs(w, 4.4, 1.55) - .43))
    # Light blue below: a wavy line along the sides, the undersides of wings and tailplanes.
    line = -.64 + .42 * smooth(1.2, 6.8, y) + .12 * blobs(p, 3.3, 1.1) + .55 * smooth(11.0, 13.0, y)
    side = smooth(line + .05, line - .05, z) if abs(x) < 1.6 else 0
    c = mix(c, BLUE, max(side, smooth(-.15, -.5, n[2])))
    if y > 14.62 or (z > 2.92 and abs(x) < .3):
        c = TIP
    if z < .3:
        hot = smooth(11.15, 11.4, y) * smooth(1.2, 1.0, abs(x)) * smooth(.4, .55, abs(x))
        c = mix(c, (.40, .30, .24), hot * .8)
    k = 1 + .05 * blobs(p, 6.0, .7)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('su25t', 'Su-25T', 15.3, 14.4, PAINT, tones, REFERENCES, CAVEATS)
    face = sec(1.05, .27, -.94, -.585, None, .62, .62, 0, .42)
    j.loft('Fuselage', [
        face, sec(1.62, .345, -.97, -.30, -.62, .62, .55, 0, .06), sec(2.1, .41, -.975, -.13, -.55, .68, .5), sec(2.6, .455, -.98, .0, -.45, .74, .45), sec(3.1, .48, -.985, .085, -.4, .74, .42), sec(4.0, .485, -.985, .155, -.35, .6, .42),
        sec(4.8, .485, -.985, .36, -.3, .6, .42), sec(5.6, .485, -.98, .72, -.2, .7, .42), sec(7.6, .485, -.965, .76, -.1, .7, .42), sec(9.3, .43, -.94, .77, 0, .75, .5), sec(10.4, .385, -.77, .775, .1, .8, .65),
        sec(11.5, .345, -.44, .78, .2, .85, .8), sec(12.6, .30, -.13, .78, .35, .9, .9), sec(13.7, .25, .18, .78, .48, .9, .9), sec(14.62, .22, .38, .78, .58, .8, .8), sec(14.92, .17, .43, .72, .58, .8, .8), sec(15.05, .06, .53, .64, .585)], steps=2, seg=32)
    # The flat window: a plain blue-grey pane in a frame just proud of the cut nose.
    pane = lambda k, d: [((p[0]) * k, p[1] + d, -.77 + (p[2] + .77) * k) for p in j.ring(face, 24)]
    j.mesh('Nose window', pane(.86, -.012), [tuple(range(24))], 'gear', (.21, .37, .43), lambda c: (0, -1, -.8))
    j.ribbon('Nose window frame', pane(.89, -.004) + pane(.89, -.004)[:1], .035, lambda p: (0, -1, -.84), lift=.014, tone='frame')
    for s in (-1, 1):
        j.tube('Nose probe %d' % s, [(s * .26, 0 if s < 0 else .12, -.375), (s * .26, .62, -.375)], .014, tone='frame', seg=6)
        j.tube('Nose probe root %d' % s, [(s * .26, .60, -.375), (s * .26, 1.75, -.375)], .027, tone='frame', seg=8)
    j.loft('Back', [sec(4.95, .425, -.2, 1.045, .38, .8), sec(5.35, .455, -.2, 1.125, .35, .82), sec(6.0, .47, -.2, 1.14, .32, .85), sec(7.2, .465, -.2, 1.075, .3, .88), sec(8.4, .445, -.15, .965, .3, .9), sec(9.6, .405, -.1, .865, .3, .9),
                    sec(10.8, .35, 0, .815, .35, .95), sec(12.2, .25, .2, .79, .45)], steps=2, seg=26)
    j.canopy([(2.94, .03, .02, .07), (3.12, .28, .115, .085), (3.45, .385, .335, .105), (3.85, .43, .565, .135), (4.3, .445, .665, .205), (4.7, .45, .70, .285), (4.95, .45, .715, .335), (5.03, .445, .715, .35)],
             bows=[(4.07, -.24), (4.95, .05)], pilot=[4.28], seg=20, steps=3, frame=.06)
    for s in (-1, 1):
        j.drape('Canopy glass', 'Windshield post %d' % s, [(s * .20, 3.02, 3), (s * .185, 3.78, 3)], (0, 0, -1), width=.08, lift=.012, tone='frame', every=.2)
        j.drape('Canopy glass', 'Canopy rail %d' % s, [(s * 3, 3.98, .67), (s * 3, 4.93, .93)], (-s, 0, 0), width=.07, lift=.012, tone='frame', every=.24)

    j.foil('Fin', [(.62, 10.72, 14.0, 0, .10), (1.0, 11.02, 13.95, 0, .10), (2.92, 12.44, 13.65, 0, .055)], 1, upright=True, gap=.4)
    j.foil('Fin tip', [(2.92, 12.44, 13.65, 0, .055), (3.32, 12.74, 13.585, 0, .045), (3.44, 12.92, 13.565, 0, .035), (3.48, 13.12, 13.50, 0, .015)], 1, upright=True, mat='side')
    j.tube('Dorsal intake', [(0, 10.72, .88), (0, 11.4, .88)], .06, tone='frame', seg=8)
    j.slab('Whip aerial', [(0, 8.12, .96), (0, 8.42, 1.40), (0, 8.46, 1.40), (0, 8.20, .96)], .02, tone='frame')
    for z, y0 in ((2.62, 13.45), (2.44, 13.40), (1.55, 13.52)):
        j.tube(f'Fin rod {z}', [(0, y0, z), (0, y0 + .5, z)], .035, tone='frame', seg=6)
    for s in (-1, 1):
        j.drape('Fin', 'Rudder %d' % s, [(s * 5, 13.92, 1.12), (s * 5, 13.16, 1.12), (s * 5, 13.14, 2.42), (s * 5, 13.7, 2.42)], (-s, 0, 0), every=.6)
        j.loft('Flare pod %d' % s, [sec(12.85, .02, .98, 1.02, x=s * .235), sec(13.02, .10, .90, 1.10, x=s * .235), sec(13.4, .135, .865, 1.135, x=s * .235), sec(14.66, .135, .865, 1.135, x=s * .235)], steps=1, seg=12)

    wing = [(.42, 6.68, 9.99, .335, .20), (1.34, 7.02, 9.99, .32, .195), (3.84, 7.95, 9.99, .205, .14), (3.86, 7.84, 9.99, .205, .14), (6.75, 8.96, 9.99, .055, .075)]
    j.wing('Wing', wing, (1.42, 4.36), cut=.80, droop=35, gap=.24)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.intake('Engine ' + word, [sec(5.64, .34, -.66, .185, x=s * .945, up=.72, dn=.75, lean=.08), sec(6.1, .35, -.84, .30, x=s * .94, up=.7, dn=.75), sec(6.9, .375, -.955, .44, x=s * .905, up=.6, dn=.62), sec(7.8, .40, -.965, .465, x=s * .88, up=.55, dn=.6),
                                    sec(9.3, .40, -.94, .375, x=s * .88, up=.6, dn=.62), sec(10.4, .38, -.81, .22, x=s * .87, up=.75, dn=.75), sec(11.1, .325, -.67, .07, x=s * .81, up=.95, dn=.95), sec(11.46, .285, -.595, -.025, x=s * .77)],
                 lip=.045, depth=.7, seg=30, steps=2, back=False)
        rear(j, word, s * .77, 11.46, -.31, .285)
        j.nozzle('Exhaust ' + word, s * .77, -.31, 11.05, 11.66, .20, .135, petals=9, bend=.7)
        j.foil('Tailplane ' + word, [(.15, 12.28, 14.10, .60, .09), (.36, 12.37, 14.12, .615, .085), (2.20, 13.17, 13.94, .775, .038), (2.31, 13.34, 13.88, .785, .016)], s, gap=.4)
        tip_pod(j, word, s * 6.965, .05)
        for n, (x, front, foot) in enumerate(((2.06, 6.74, -.23), (2.84, 7.02, -.26), (3.61, 7.27, -.30), (4.38, 7.52, -.34), (5.14, 8.10, -.22)), 1):
            under, reach = .16 - .027 * (x - 1.3), 2.35 if n < 5 else 1.35
            j.slab(f'Pylon {n} ' + word, [(s * x, front, foot + .10), (s * x, front + .10, foot), (s * x, front + reach, foot), (s * x, front + reach + .25, under), (s * x, front + .42, under)], .14 if n < 5 else .11, tone=BLUE)
        j.drape('Wing ', 'Slat ' + word, [(s * 1.45, 7.36, 2), (s * 6.6, 9.10, 2)], (0, 0, -1), every=.7)
        j.drape('Wing ', 'Aileron ' + word, [(s * 4.45, 9.60, 2), (s * 6.45, 9.80, 2), (s * 6.47, 9.95, 2)], (0, 0, -1), every=.7)
        j.drape('Tailplane', 'Elevator ' + word, [(s * .45, 13.52, 2), (s * 2.1, 13.68, 2)], (0, 0, -1), every=.7)
        for y in (1.98, 3.16):
            j.drape('Fuselage', f'Frame {y} ' + word, [(s * 3, y, -.15 if y < 3 else .02), (s * 3, y, -.88)], (-s, 0, 0), every=.12)
        j.drape('Back', 'Back frame ' + word, [(s * 3, 5.45, 1.0), (s * 3, 5.45, .45)], (-s, 0, 0), every=.12)
        j.drape('Back', 'Back seam ' + word, [(s * 3, 5.45, .5), (s * 3, 6.6, .62), (s * 3, 9.0, .60)], (-s, 0, 0), every=.4)
        for y in (6.7, 8.7, 10.45):
            j.drape('Engine ' + word, f'Engine frame {y} ' + word, [(s * 5, y, .05), (s * 5, y, -.72)], (-s, 0, 0), every=.12)
        j.gear_leg(word, (s * 1.22, 8.33, -1.48), (s * 1.02, 8.0, -.70), .42, .30, ('x', 97), drag=(s * .95, 7.3, -.75), door=[(s * 1.22, 7.5, -.86), (s * 1.34, 7.5, -1.24), (s * 1.34, 8.3, -1.24), (s * 1.22, 8.3, -.86)])
        mark = lambda r: [(WHITE, star(r * 1.2)), (RED, star(r * .98))]
        j.decal('Star fin', 'Fin', (s * 5, 12.95, 2.2), (-s, 0, 0), (0, 0, 1), mark(.36))
        j.decal('Number', 'Fuselage', (s * 3, 3.72, -.30), (-s, 0, 0), (0, 0, 1), outlined(digits('08', .50, RED), .022, WHITE), lift=.012, step=.018)
        j.decal('Star wing', 'Wing ', (s * 5.5, 9.18, 3), (0, 0, -1), (0, -1, 0), mark(.34))
        j.decal('Star wing low', 'Wing ', (s * 5.7, 9.22, -3), (0, 0, 1), (0, -1, 0), mark(.34))
    j.gear_leg('nose', (0, 4.85, -1.59), (0, 4.55, -.90), .31, .20, ('x', 98), drag=(0, 5.2, -.92), door=[(.20, 4.2, -.96), (.24, 4.2, -1.24), (.24, 5.0, -1.24), (.20, 5.0, -.96)])
    j.finish(out / 'su25t', '../create_su25t.py')


def rear(j, word, x, y, z, r):
    """The open end of an engine body: a thin bright edge and a dark hollow round the exhaust pipe."""
    rim = lambda d, q: [(x + q * cos(2 * pi * k / 30), y + d, z + q * sin(2 * pi * k / 30)) for k in range(30)]
    quad = [(k, (k + 1) % 30, 30 + (k + 1) % 30, 30 + k) for k in range(30)]
    j.mesh('Engine rear lip ' + word, rim(0, r - .004) + rim(-.01, r - .035), quad, 'metal', 'burnt', lambda c: (0, 1, 0))
    j.mesh('Engine rear ' + word, rim(-.01, r - .035) + rim(-.35, r - .06), quad + [tuple(range(30, 60))], 'dark', '', lambda c: (x - c[0], .4, z - c[2]))


def tip_pod(j, word, x, z):
    """The blunt pod on each wingtip; its tail splits into an upper and a lower airbrake."""
    row = lambda y, w, h: sec(y, w, z - h, z + h, x=x, up=.75, dn=.75)
    j.loft('Tip pod ' + word, [row(8.34, .02, .015), row(8.42, .11, .06), row(8.62, .19, .10), row(8.95, .235, .125), row(9.99, .24, .125)], steps=1, seg=20)
    for part, way in (('upper', 1), ('lower', -1)):
        node = f'speedbrake.{word}.{part}'
        j.pivot(node, 'speedbrake', (x, 9.99, z), (1, 0, 0), way * .95)
        half = lambda y, w, h: sec(y, w, z if way > 0 else z - h, z + h if way > 0 else z, z, .75, .75, x)
        j.loft(f'Tip brake {part} ' + word, [half(9.98, .239, .1245), half(10.45, .225, .10), half(10.82, .17, .05)], steps=1, seg=20, pivot=node)


if __name__ == '__main__':
    folder, _ = output_folder(['su25t'])
    build(folder)

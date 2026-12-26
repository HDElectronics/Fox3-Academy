"""Original IL-78M exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_il78m.py -- --out REVIEW [--only il78m]

What the silhouette has to say: a fat round body with a glazed chin and a radome under it, a high wing that droops,
four slim nacelles far ahead of it on long struts, fat wheel pods low on the flanks, a tail that sweeps up to a tall
T-tail with a long bullet, and three hose pods: one under each outer wing, one on a beam at the left rear flank.
`hose.port` marks where the hose leaves the left wing pod (src/render/flightOps/tanker.ts).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tankerkit import Tanker, on_axis, sec  # noqa: E402
from jetkit import blobs, digits, mix, output_folder, smooth, star  # noqa: E402

LENGTH, SPAN = 46.59, 50.5
REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:Ilyushin_Il-76.svg', 'use': 'three-view of the transport it is based on (CC BY-SA 3.0): side, plan and front outline read off by eye; no lines copied'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Ilyushin_Il-78_Midas_two-view_silhouette.png', 'use': 'silhouette (public domain): place of the three hose pods'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Ilyushin_Il-78M,_Russia_-_Air_Force_AN2094719.jpg', 'use': 'photo from behind: tail end, nozzles, squared pod ends and the beam of the third pod; look only'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Ilyushin_Il-78M_(36_blue).jpg', 'use': 'photo: paint, chin glazing, nacelles; look only'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines are read off public drawings and photos and fitted to 46.59 m length and 50.5 m span.',
    'The wing pods hang 14 m from the centreline, where the trainer puts the hose; photos show them about 17 m out. The pylons are drawn to reach that place.',
    'Hose pod shape and paint are estimates from photos. Off-white and grey paint and markings are generic, not a real unit.',
    'Panel lines, stains and window frames are illustrative. Gear doors closed; nothing moves on this file.',
]
POD = (14.0, 24.75, .62)
WHITE, GREY, UNDER = (1.0, 1.0, .985), (.50, .535, .57), (.56, .58, .60)


def tones(kind, p, n):
    x, y, z = p
    if kind == 'grey':
        c = GREY
    elif kind == 'metal':
        c = (.52, .52, .51)
    elif kind == 'radome':
        c = (.42, .44, .46)
    elif abs(x) > 24.75 or z > 9 and abs(x) > 8.5:
        c = (.72, .10, .07)
    else:
        # Off-white back, grey flanks and belly; the line climbs toward the tail.
        edge = .35 + .035 * max(0, y - 9) + .20 * max(0, min(1, (3 - y) / 3))
        c = mix(WHITE, GREY, smooth(edge + .10, edge - .20, z)) if abs(x) < 2.7 and z < 4 and y < 42.5 else WHITE
        c = mix(c, UNDER, smooth(-.2, -.8, n[2]))
        if y < 1.05 and abs(x) < 1.1:
            c = (.40, .42, .44)
        if n[2] < -.3 and abs(x) < 2.2 and y > 27:
            c = mix(c, (.42, .41, .40), .5 * smooth(28, 30, y) * smooth(41, 31, y) * (.6 + .5 * blobs((x * 5, y * .3, 0), 2.7, 1.0)))
    k = 1 + .035 * blobs(p, 6.1, 1.9) + .02 * blobs(p, 3.3, .6)
    return tuple(v * k for v in c)


def nacelle(j, word, s, x, y, z):
    x *= s
    j.intake('Nacelle ' + word, on_axis([(y, .80), (y + .10, .88), (y + .55, .93), (y + 2.8, .93), (y + 4.6, .835), (y + 6.1, .66)], x, z), lip=.08, depth=.9, seg=16, steps=1, back=False)
    j.spinner('Fan hub ' + word, x, y + .30, z, .24, .5, 'gear', (1.1, .82, .12), seg=9)
    j.tunnel('Nozzle ' + word, x, y + 6.1, z, .66, .60, 1.1, 'grey', seg=16)
    # The two reverser shells show as a joint round the last metre and a cut along each side.
    j.band('Shell joint ' + word, x, z, [(y + 4.56, .850), (y + 4.63, .843)], (.10, .10, .11), 16)
    j.spinner('Plug ' + word, x, y + 6.25, z, .22, -.9, 'metal', (1, .95, .9), seg=7)


def pod(j, word, x, y1, z):
    """Hose pod: pointed nose, bare metal barrel, a drogue housing that is deep at the waist and squared at the end."""
    j.loft('Pod front ' + word, on_axis([(y1 - 5.6, .02), (y1 - 4.6, .29), (y1 - 4.05, .334), (y1 - 1.9, .34)], x, z), tone='metal', steps=1, seg=12, back=False)
    j.loft('Pod housing ' + word, [sec(y1 - 2.2, .33, z - .33, z + .33, x=x), sec(y1 - 1.55, .37, z - .47, z + .33, up=.8, dn=.75, x=x), sec(y1 - .9, .37, z - .46, z + .32, up=.55, dn=.55, x=x), sec(y1, .33, z - .34, z + .30, up=.4, dn=.4, x=x)], tone='metal', steps=1, seg=12, back=False)
    j.tunnel('Pod end ' + word, x, y1, z - .015, .325, .275, .8, 'metal', flat=.42, seg=12)
    j.band('Pod band ' + word, x, z, [(y1 - 4.05, .338), (y1 - 3.75, .345)], (.40, .06, .05), 12)
    for s in (-1, 1) if word != 'flank' else ():
        j.slab(f'Pod strake {word} {s}', [(x + s * .32, y1 - 2.6, z), (x + s * .44, y1 - 2.2, z), (x + s * .42, y1 - 1.6, z), (x + s * .34, y1 - 1.2, z)], .05, tone='metal', normal=(0, 0, 1))


def build(out):
    j = Tanker('il78m', 'IL-78M tanker', LENGTH, SPAN, (.60, .62, .635), tones, REFERENCES, CAVEATS)
    j.body('Fuselage', [
        sec(0, .03, -.40, -.32), sec(.12, .28, -.66, -.06, -.36), sec(.45, .60, -.88, .26, -.36), sec(1.0, .97, -1.32, .60, -.36), sec(1.5, 1.23, -1.68, .86, -.34), sec(2.0, 1.45, -1.98, 1.14, -.30), sec(2.5, 1.63, -2.10, 1.50, -.25),
        sec(3.0, 1.80, -2.20, 1.92, -.2), sec(3.6, 1.96, -2.26, 2.22, -.15), sec(4.5, 2.13, -2.32, 2.37, -.1), sec(6.0, 2.30, -2.38, 2.40, -.05), sec(9.0, 2.42, -2.45, 2.40), sec(17, 2.42, -2.52, 2.38), sec(24, 2.42, -2.52, 2.30),
        sec(27.0, 2.42, -2.45, 2.24), sec(29.5, 2.40, -2.22, 2.30), sec(32.0, 2.33, -1.80, 2.45, .15), sec(34.5, 2.12, -1.16, 2.70, .45), sec(37.0, 1.84, -.46, 2.95, .85), sec(39.0, 1.58, .16, 3.05, 1.25), sec(40.6, 1.32, .72, 3.00, 1.6), sec(42.0, .98, 1.14, 2.84, 1.85), sec(42.72, .42, 1.55, 2.36, 1.95)], seg=26)
    j.loft('Chin radome', [sec(1.95, .5, -2.0, -1.3), sec(2.3, .92, -2.26, -1.3), sec(3.0, 1.12, -2.55, -1.3), sec(4.0, 1.12, -2.71, -1.4), sec(4.9, .85, -2.58, -1.6), sec(5.6, .3, -2.36, -2.0)], tone='radome', steps=1, seg=16)
    j.loft('Wing hump', [sec(9.1, .2, 2.0, 2.42), sec(10.2, 1.35, 1.2, 2.68), sec(12.2, 2.20, 1.2, 3.02, up=.8), sec(14.5, 2.44, 1.2, 3.24, up=.75), sec(17.0, 2.45, 1.2, 3.26, up=.75), sec(20.5, 2.44, 1.2, 3.02, up=.8), sec(23.4, 2.38, 1.2, 2.62, up=.85), sec(26.4, 1.8, 1.4, 2.22)], steps=1, seg=16)
    j.loft('Belly fairing', [sec(16.0, .8, -2.6, -1.9), sec(17.1, 1.5, -3.0, -1.9, dn=.7), sec(18.5, 1.74, -3.2, -1.9, dn=.6), sec(24.0, 1.74, -3.24, -1.9, dn=.6), sec(26.8, 1.5, -2.88, -1.8, dn=.75), sec(29.0, .7, -2.32, -1.7)], steps=1, seg=14)
    j.foil('Fin', [(2.3, 29.0, 41.4, 0, .08), (2.75, 31.2, 41.7, 0, .30), (3.35, 32.9, 42.05, 0, .40), (4.1, 34.35, 42.45, 0, .42), (4.8, 35.2, 42.85, 0, .42), (9.2, 39.2, 45.35, 0, .33), (10.2, 40.1, 45.85, 0, .30)], 1, upright=True, gap=2.4)
    j.loft('Tail bullet', [sec(36.85, .05, 10.27, 10.37), sec(37.5, .32, 9.98, 10.66), sec(39.0, .44, 9.85, 10.79), sec(43.5, .43, 9.86, 10.66), sec(45.6, .28, 9.96, 10.50), sec(46.59, .04, 10.12, 10.26)], steps=1, seg=12)
    for s in (-1, 1):
        j.drape('Fin', 'Rudder', [(s * 5, 40.25, 4.0), (s * 5, 43.35, 9.4)], (-s, 0, 0), .06, .012, every=1.8)
    # Tail end: the cabin with its window and the round fairings above and behind it.
    j.loft('Tail cabin', [sec(41.4, .62, 1.9, 3.5, up=.7, dn=.7), sec(42.1, .56, 1.9, 3.42, up=.7, dn=.7), sec(42.72, .40, 1.8, 2.3, up=.7, dn=.7)], steps=1, seg=12)
    j.cast('Tail window', 'Tail cabin', [(-.27, 60, 2.62), (.27, 60, 2.62), (.31, 60, 3.12), (-.31, 60, 3.12)], (0, -1, 0), n=(2, 1), lift=.045)
    for s in (-1, 1):
        j.cast(f'Tail side window {s}', 'Tail cabin', [(s * 9, 41.55, 2.74), (s * 9, 42.02, 2.74), (s * 9, 42.02, 3.08), (s * 9, 41.55, 3.08)], (-s, 0, 0), n=(1, 1), lift=.03)
    j.ball('Tail dome', (0, 42.72, 1.95), (.40, .40, .40), 'paint', 'grey', 9, 5)
    j.ball('Fin foot dome', (0, 42.45, 3.68), (.30, .34, .28), 'paint', 'grey', 8, 5)
    wing = [(1.2, 13.35, 23.4, 2.60, .55), (2.45, 13.9, 23.42, 2.60, .55), (3.4, 14.4, 23.56, 2.52, .52), (6.4, 16.0, 24.03, 2.30, .44), (11.7, 18.83, 24.86, 1.95, .33), (18.0, 22.19, 26.7, 1.52, .21), (24.7, 25.76, 28.68, 1.05, .10), (24.76, 25.82, 28.70, 1.05, .098), (25.25, 26.5, 28.9, 1.02, .03)]
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.foil('Wing ' + word, wing, s, gap=2.4)
        j.foil('Tailplane ' + word, [(.1, 38.7, 43.55, 10.47, .20), (1.4, 39.5, 43.95, 10.46, .19), (7.9, 43.88, 46.18, 10.38, .08), (8.48, 44.65, 46.37, 10.37, .055), (8.53, 44.72, 46.39, 10.37, .05), (8.8, 45.5, 46.5, 10.37, .02)], s, gap=2.4)
        nacelle(j, 'inner ' + word, s, 6.38, 11.55, .13)
        nacelle(j, 'outer ' + word, s, 10.62, 13.75, -.18)
        j.pylon('Pylon inner ' + word, 6.38, (.80, 12.6, 18.4), (2.10, 15.6, 20.8), .15, s)
        j.pylon('Pylon outer ' + word, 10.62, (.50, 14.8, 20.4), (1.85, 17.8, 22.8), .15, s)
        j.loft('Wheel pod ' + word, [sec(13.15, .05, -1.60, -1.45, x=s * 2.15), sec(14.2, .68, -2.05, -1.02, x=s * 2.2), sec(16.4, 1.11, -2.40, -.76, x=s * 2.25), sec(19.4, 1.20, -2.50, -.68, x=s * 2.25), sec(24.0, 1.20, -2.50, -.72, x=s * 2.25), sec(27.4, .85, -2.24, -.95, x=s * 2.12), sec(29.8, .05, -1.5, -1.4, x=s * 1.95)], tone='skin', steps=1, seg=14)
        for look, z in (((0, 0, 1), -6), ((0, 0, -1), 6)):
            j.drape('Wing ', f'Flap line {word} {z}', [(s * 2.8, 21.0, z), (s * 11.6, 23.0, z), (s * 18.2, 25.6, z), (s * 24.3, 27.7, z)], look, .055, .012, every=2.4)
            j.drape('Wing ', f'Spar {word} {z}', [(s * 2.9, 15.6, z), (s * 24.3, 26.4, z)], look, .045, .012, every=2.4)
            for x, y0, y1 in ((2.8, 21.05, 23.35), (11.7, 23.05, 24.7), (18.3, 25.65, 26.65)):
                j.drape('Wing ', f'Flap end {word} {x} {z}', [(s * x, y0, z), (s * x, y1, z)], look, .055, .012, every=2)
        # The big flap track fairings hang well below the wing.
        for x, y, z in ((3.05, 23.5, 2.02), (8.5, 24.35, 1.78), (12.5, 25.1, 1.58), (15.2, 25.85, 1.44), (17.6, 26.55, 1.30)):
            j.loft(f'Track {word} {x}', [sec(y - 2.5, .03, z - .02, z + .10, x=s * x), sec(y - 1.6, .14, z - .38, z + .10, x=s * x), sec(y - .5, .13, z - .45, z + .10, x=s * x), sec(y + .35, .02, z - .16, z - .02, x=s * x)], tone='grey', steps=1, seg=6)
        # Flight deck glazing, then the navigator's panes round the chin.
        for k, q in enumerate(([(2.28, 1.10), (2.72, 1.10), (3.18, 1.72), (2.86, 1.72)], [(2.80, 1.10), (3.16, 1.10), (3.48, 1.66), (3.26, 1.70)], [(3.24, 1.10), (3.60, 1.10), (3.82, 1.60), (3.56, 1.64)], [(3.68, 1.10), (4.08, 1.10), (4.08, 1.52), (3.90, 1.57)])):
            j.patch(f'Pane {k} {word}', q, s)
        for k, (y0, y1) in enumerate(((.62, 1.0), (1.06, 1.44), (1.50, 1.88))):
            for m, (z0, z1) in enumerate(((-.62, -.46), (-.98, -.66), (-1.34, -1.02))):
                low = [max(z, self_z) for z, self_z in ((z0, j.row(y0)[2] + .10), (z0, j.row(y1)[2] + .10))]
                if min(z1 - low[0], z1 - low[1]) > .08:
                    j.patch(f'Chin pane {k} {m} {word}', [(y0, low[0]), (y1, low[1]), (y1, z1), (y0, z1)], s, n=(2, 2))
        j.patch('Side pane ' + word, [(1.96, -.78), (2.42, -.80), (2.42, -.46), (1.96, -.46)], s)
        j.line('Crew door ' + word, [(7.6, -1.45), (7.6, .5), (8.75, .5), (8.75, -1.45), (7.6, -1.45)], s)
        j.patch('Rear window ' + word, [(27.9, 1.05), (27.9, 1.40), (28.25, 1.40), (28.25, 1.05)], s, n=(1, 2))
        # Cargo doors under the tail.
        j.line('Ramp edge ' + word, [(29.6, -1.55), (32.3, -.86), (36.6, .52), (40.3, 1.32)], s, .05)
        x = s * POD[0]
        pod(j, word, x, POD[1], POD[2])
        j.pivot('hose.' + word, 'hose', (x, POD[1], POD[2]), (0, 0, 1), 0)
        j.pylon('Pod pylon ' + word, POD[0], (POD[2] + .25, 20.9, 23.6), (1.75, 21.3, 24.1), .11, s)
        j.decal('Star ' + word, 'Fin', (s * 5, 41.2, 6.9), (-s, 0, 0), (0, 0, 1), [((.42, .43, .44), star(.80)), ((.40, .055, .05), star(.62))])
        j.decal('Number ' + word, 'Fuselage', (s * 5, 29.95, .95), (-s, 0, 0), (0, 0, 1), digits('36', .95, (.05, .11, .30)), .03)
        j.decal('Star wing ' + word, 'Wing ', (s * 20.8, 25.4, -6), (0, 0, 1), (0, -1, 0), [((.42, .43, .44), star(.95)), ((.40, .055, .05), star(.74))])
    # The third pod on its beam, left rear flank.
    pod(j, 'flank', -3.05, 39.4, .95)
    j.slab('Flank beam', [(-1.2, 35.6, 2.05), (-3.35, 36.0, 2.05), (-3.35, 38.0, 2.05), (-1.2, 38.4, 2.05)], .20, normal=(0, 0, 1))
    j.pylon('Flank pylon', 3.05, (1.10, 36.0, 38.2), (2.05, 36.0, 38.0), .09, -1)
    for y in (9.2, 31.6, 36.2):
        j.frame(y, width=.04, low=-.985)
    j.line('Ramp split', [(30.2, 0), (36.0, 0)], 'belly', .05)
    j.line('Ramp sill', [(32.3, -1.55), (32.3, 1.55)], 'belly', .05)
    for x in (-.55, .55):
        j.drape('Belly fairing', f'Gear door {x}', [(x, 17.6, -6), (x, 26.4, -6)], (0, 0, 1), .05, .024, every=2)
    for y in (19.9, 22.1, 24.3):
        j.drape('Belly fairing', f'Gear door {y}', [(-1.5, y, -6), (1.5, y, -6)], (0, 0, 1), .05, .024, every=.5)
    for y in (4.9, 7.2):
        j.slab(f'Aerial {y}', [(0, y - .25, 2.35), (0, y - .05, 2.75), (0, y + .15, 2.75), (0, y + .12, 2.35)], .05, tone='grey')
    j.finish(out / 'il78m', '../create_il78m.py')


if __name__ == '__main__':
    folder, _ = output_folder(['il78m'])
    build(folder)

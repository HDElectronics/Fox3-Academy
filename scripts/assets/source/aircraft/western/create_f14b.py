"""Original F-14B exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_f14b.py -- --out REVIEW [--only f14b]

What the silhouette has to say, read off the public drawings in REFERENCES: a slim nose with a long two-seat canopy,
two nacelles set wide apart with a flat back between them, raked box intakes, a fixed glove whose edge carries on into
the swept wing, long narrow swing wings, two fins leaning back on the nacelles, big tailplanes, ventral fins and the
flat tail between the exhausts. Wings are drawn spread at 20 degrees. See ../jetkit.py for the frame and the helpers.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import FX, Jet, blobs, insignia, mix, output_folder, sec, smooth  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:F-14D.jpg', 'use': 'Five-view line drawing (CC BY 3.0): nose, nacelle, fin and tail outlines measured as a size reference; no lines or geometry imported. The B shares its engines and outer shape'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Grumman_F-14_Tomcat.png', 'use': 'Recognition drawing (public domain): wing outline spread at 20 degrees'},
    {'url': 'https://www.history.navy.mil/content/history/museums/nnam/explore/collections/aircraft/f/f-14a-tomcat.html', 'use': 'family identification'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines follow public drawings fitted to 19.1 m length and 19.55 m spread span, not survey measurements.',
    'Closed two-seat canopy with plain crew and seat outlines, no cockpit detail, no stores.',
    'Two-tone grey paint and markings are generic, not a real unit. Panel lines are illustrative.',
    'Wings turn on an estimated pivot (shown 20 to 68 degrees). Gear, flaps, speedbrakes and hook move on single hinges to show their position.',
]
TOP, SIDE = (.54, .59, .66), (.80, .83, .86)


def tones(kind, p, n):
    x, y, z = p
    c = mix((1, 1, 1), SIDE, smooth(-.75, -.1, n[2]))
    c = mix(c, TOP, smooth(.18, .62, n[2] + .10 * blobs(p, 3.3, 1.5)))
    if y < 1.95 and abs(x) < .7:
        c = (.62, .62, .60)
    if 2.0 < y < 3.7 and abs(x) < .30 and z > .5:
        c = mix(c, (.20, .22, .24), .9)
    hot = smooth(16.2, 17.2, y) * smooth(.75, .95, abs(x)) * smooth(2.25, 2.05, abs(x)) * smooth(.85, .7, z)
    c = mix(c, (.36, .34, .32), hot * .85)
    k = 1 + .05 * blobs(p, 7.7, .8)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('f14b', 'F-14B Tomcat', 19.1, 19.55, (.40, .425, .445), tones, REFERENCES, CAVEATS, rise=.05)
    j.tube('Nose boom', [(0, 0, 0), (0, .12, 0), (0, .50, 0)], .022, tone='frame', seg=6)
    j.loft('Forebody', [
        sec(.36, .03, -.03, .035), sec(.55, .125, -.11, .15), sec(.8, .24, -.19, .29), sec(1.2, .405, -.27, .47), sec(1.6, .52, -.33, .62), sec(1.95, .59, -.36, .72), sec(2.6, .68, -.38, .88, .12),
        sec(3.4, .745, -.37, 1.03, .16, .95), sec(4.4, .80, -.33, 1.06, .2, .85, .9), sec(5.8, .81, -.275, 1.09, .22, .8, .85), sec(7.2, .79, -.225, 1.13, .24, .8, .8), sec(8.4, .74, -.19, 1.10, .26, .9, .75), sec(10.0, .60, -.1, .95, .3, 1, .7)], steps=2, seg=36)
    j.loft('Chin pod', [sec(1.95, .04, -.52, -.42), sec(2.12, .125, -.62, -.36), sec(2.9, .13, -.70, -.34), sec(3.25, .05, -.60, -.34)], steps=1, seg=12, tone='frame')
    # The back: a rounded spine behind the canopy that flattens into the wide deck between the nacelles.
    j.loft('Spine', [sec(7.4, .46, .8, 1.50, 1.0), sec(8.2, .60, .7, 1.57, .92), sec(9.2, .74, .6, 1.40, .82), sec(10.5, .86, .5, 1.18, .74), sec(12.0, .90, .4, 1.07, .68), sec(13.6, .82, .4, .91, .62), sec(15.2, .60, .4, .78, .6)], steps=2, seg=24)
    j.loft('Deck', [sec(8.6, .95, -.05, .60, .35, .6, .6), sec(9.8, 1.75, -.08, .74, .38, .55, .6), sec(12.0, 2.05, -.08, .78, .38, .5, .6), sec(14.2, 1.95, -.05, .76, .38, .5, .6), sec(15.8, 1.45, .0, .66, .36, .5, .6), sec(17.0, .62, .04, .46, .25, .45, .5), sec(18.6, .56, .10, .32, .2, .4, .4), sec(19.02, .50, .16, .24, .2, .5, .5)], steps=2, seg=28)
    j.canopy([(3.28, .03, .02, 1.02), (3.65, .32, .22, 1.03), (4.15, .47, .47, 1.05), (4.8, .54, .66, 1.07), (5.6, .56, .74, 1.08), (6.4, .555, .71, 1.095), (7.1, .52, .61, 1.115), (7.7, .43, .50, 1.14), (8.1, .28, .40, 1.17), (8.3, .12, .20, 1.33)],
             bows=[(4.12, .16), (5.82, .06), (7.72, .0)], pilot=[4.98, 6.62], seg=20)
    glove = [(1.55, 6.65, 14.4, .36, .10), (2.00, 7.45, 14.3, .36, .12), (2.61, 9.0, 14.0, .36, .125), (3.05, 10.15, 13.6, .35, .12), (3.28, 10.72, 12.6, .345, .105), (3.42, 11.2, 11.9, .34, .06)]
    wing = [(2.62, 10.70, 13.94, .343, .10), (3.40, 10.92, 13.965, .335, .095), (6.6, 12.03, 14.08, .27, .066), (9.20, 12.95, 14.17, .20, .036), (9.62, 13.32, 14.19, .185, .024), (9.775, 13.80, 14.20, .18, .010)]
    j.wing('Wing', wing, (3.55, 8.3), cut=.77, droop=33, gap=.45, swing=(2.75, 11.5, .33))
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.foil('Glove ' + word, glove, s, gap=.5)
        j.intake('Intake ' + word, [sec(6.32, .40, -.42, .44, .0, .28, .28, s * 1.30, 2.55), sec(8.9, .46, -.44, .50, .0, .34, .34, s * 1.36), sec(10.8, .58, -.60, .58, -.05, .55, .6, s * 1.42),
                                    sec(13.0, .68, -.72, .64, -.05, .85, .9, s * 1.46), sec(15.4, .71, -.76, .68, -.04, 1, 1, s * 1.47), sec(17.35, .63, -.60, .66, .03, 1, 1, s * 1.47)], seg=30, steps=2, depth=1.0)
        j.nozzle('Exhaust ' + word, s * 1.47, .05, 17.32, 18.85, .63, .45, petals=16)
        root, top = (.62, 14.92, 18.36, 1.47, .10), (3.40, 18.0, 19.03, 1.68, .032)
        cap = j.station_at([root, top], 2.95)
        j.foil('Fin ' + word, [root, cap], s, upright=True, gap=.45)
        j.foil('Fin tip ' + word, [cap, top, (3.45, 18.12, 19.02, 1.684, .02)], s, upright=True, mat='side')
        j.loft('Fin fairing ' + word, [sec(13.9, .03, .58, .70, x=s * 1.47), sec(14.8, .14, .5, .80, x=s * 1.47), sec(17.6, .15, .5, .82, x=s * 1.47), sec(18.7, .05, .55, .70, x=s * 1.47)], steps=1, seg=12)
        j.slab('Ventral fin ' + word, [(s * 1.42, 14.0, -.60), (s * 1.36, 14.75, -1.04), (s * 1.38, 16.4, -.86), (s * 1.44, 17.0, -.55)], .05)
        j.foil('Tailplane ' + word, [(1.85, 14.75, 18.05, .08, .09), (2.55, 15.50, 18.98, .06, .075), (4.68, 17.86, 19.22, -.06, .032), (4.98, 18.22, 18.98, -.075, .02), (5.08, 18.45, 18.72, -.08, .012)], s, gap=.5)
        on = 'wing.swing.' + word
        j.drape('Wing ', 'Slat ' + word, [(s * 3.7, 11.45, 2), (s * 9.1, 13.25, 2)], (0, 0, -1), every=.8, pivot=on)
        j.drape('Wing ', 'Spoiler ' + word, [(s * 3.8, 12.95, 2), (s * 8.2, 13.5, 2)], (0, 0, -1), every=.8, pivot=on)
        j.drape('Fin ' + word, 'Rudder ' + word, [(s * 5, 17.35, .95), (s * 5, 18.45, 2.75)], (-s, 0, 0), every=.5)
        for y in (1.95, 3.3, 7.9):
            j.drape('Forebody', f'Frame {y} ' + word, [(s * 3, y, .62 if y < 3 else .85), (s * 3, y, -.25 if y < 3 else -.1)], (-s, 0, 0), every=.13)
        for k in range(5):
            j.drape('Forebody', f'Gun vent {word} {k}', [(s * 3, 3.95 + k * .12, .10), (s * 3, 3.95 + k * .12, -.05)], (-s, 0, 0), width=.045, tone='slot') if s < 0 else None
        j.gear_leg(word, (s * 2.45, 12.35, -1.13), (s * 2.12, 12.0, .10), .47, .30, ('x', 97), drag=(s * 2.1, 13.2, .12), door=[(s * 2.62, 11.9, .10), (s * 2.72, 11.9, -.45), (s * 2.72, 12.8, -.45), (s * 2.62, 12.8, .10)])
    j.gear_leg('nose', (0, 5.35, -1.32), (0, 5.15, -.25), .28, .16, ('x', 98), twin=True, drag=(0, 6.3, -.25), door=[(.30, 4.7, -.31), (.40, 4.7, -.74), (.40, 5.8, -.74), (.30, 5.8, -.31)])
    j.pivot('speedbrake.upper', 'speedbrake', (0, 15.4, .60), (1, 0, 0), 1.0)
    j.slab('Speedbrake upper', [(-.52, 15.42, .60), (.52, 15.42, .60), (.48, 16.7, .42), (-.48, 16.7, .42)], .04, pivot='speedbrake.upper', normal=(0, .14, 1))
    j.pivot('speedbrake.lower', 'speedbrake', (0, 15.4, .08), (1, 0, 0), .9, down=True)
    j.slab('Speedbrake lower', [(-.45, 15.42, .08), (.45, 15.42, .08), (.45, 16.6, .10), (-.45, 16.6, .10)], .04, pivot='speedbrake.lower', normal=(0, 0, 1))
    j.pivot('hook.arrestor', 'hook', (0, 16.6, .0), (1, 0, 0), .95, down=True)
    j.tube('Hook', [(0, 16.6, .0), (0, 18.5, .02), (0, 18.72, -.07)], .05, 'gear', 'strut', 8, 'hook.arrestor')
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.decal('Forward insignia', 'Forebody', (s * 3, 6.0, .22), (-s, 0, 0), (0, 0, 1), insignia(.26))
        j.decal('Tail code', 'Fin', (s * 5, 17.55, 1.95), (-s, 0, 0), (0, 0, 1), FX(.42))
    j.decal('Insignia wing', 'Wing ', (-7.0, 12.95, 3), (0, 0, -1), (0, -1, 0), insignia(.38), pivot='wing.swing.port')
    j.finish(out / 'f14b', '../create_f14b.py')


if __name__ == '__main__':
    folder, _ = output_folder(['f14b'])
    build(folder)

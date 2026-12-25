"""Original Mirage 2000C exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_m2000c.py -- --out REVIEW [--only m2000c]

What the silhouette has to say, read off the public three-view in REFERENCES: a tailless delta with cropped tips, one
tall fin that grows out of the back in a curve and leans past the short exhaust, half-round cheek intakes with shock
cones, a slim pointed nose and a small canopy close to it. See ../jetkit.py for the frame and the helpers.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import Jet, blobs, disc, mix, output_folder, sec, smooth  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:Dassault_Mirage_2000C_3-view_line_drawing.gif', 'use': 'Three-view line drawing: plan, side and front outlines and wheel positions measured as a size reference; no lines or geometry imported'},
    {'url': 'https://www.dassault-aviation.com/fr/defense/soutien-militaire/avions-soutenus/mirage-2000/', 'use': 'family identification'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines follow a public three-view fitted to 14.4 m length and 9.13 m span, not survey measurements.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail, no stores, no refuelling probe on the file.',
    'Two-tone blue-grey paint and roundels are generic, not a real unit. Panel lines are illustrative.',
    'Gear and airbrakes move on single hinges to show their position; no real linkage or sequence. No flaps: the delta has elevons.',
]
LIGHT, DEEP = (.70, .77, .83), (.38, .47, .57)


def tones(kind, p, n):
    x, y, z = p
    up = smooth(-.30, .20, n[2])
    c = mix((1, 1, 1), LIGHT, up)
    c = mix(c, DEEP, up * smooth(-.05, .05, blobs((abs(x), y, z), 2.2, 2.0) + .02))
    if y < 1.95 and abs(x) < .5:
        c = (.34, .36, .38)
    if 1.95 < y < 2.75 and abs(x) < .24 and z > .4:
        c = mix(c, (.28, .30, .32), .85)
    k = 1 + .04 * blobs(p, 8.8, .7)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('m2000c', 'Mirage 2000C', 14.4, 9.13, (.40, .44, .465), tones, REFERENCES, CAVEATS)
    j.loft('Forebody', [
        sec(0, .012, -.012, .012), sec(.30, .035, -.03, .04), sec(.42, .10, -.08, .12), sec(.9, .245, -.18, .29), sec(1.45, .36, -.26, .42), sec(1.95, .43, -.31, .53), sec(2.6, .485, -.33, .70, .1),
        sec(3.4, .52, -.335, .79, .12, .9, .95), sec(4.4, .54, -.33, .86, .14, .9, .9), sec(5.4, .56, -.32, 1.02, .16, .95, .85), sec(6.4, .56, -.31, 1.13, .2, 1, .8)], steps=2, seg=32)
    j.loft('Body', [sec(5.0, .50, -.25, .72, .3), sec(5.9, .80, -.31, 1.00, .3, .95, .75), sec(7.2, .97, -.33, 1.12, .32, 1.05, .7), sec(8.8, .92, -.35, 1.08, .34, 1.05, .75), sec(10.6, .78, -.35, 1.06, .38, 1, .85),
                    sec(12.2, .645, -.22, 1.08, .46, 1, .95), sec(13.62, .565, -.02, 1.12, .55, 1, 1)], steps=2, seg=36)
    j.loft('Spine', [sec(4.9, .20, .8, 1.20, 1.0), sec(5.6, .34, .8, 1.25, 1.0), sec(7.0, .33, .8, 1.20, .98), sec(8.6, .26, .8, 1.13, .96), sec(10.2, .18, .8, 1.12, .96), sec(12.0, .12, .8, 1.14, .98)], steps=2, seg=16)
    j.canopy([(2.62, .03, .02, .70), (2.95, .26, .22, .715), (3.45, .40, .46, .74), (3.95, .445, .59, .77), (4.45, .425, .545, .82), (4.85, .34, .41, .89), (5.12, .20, .27, .98), (5.28, .06, .06, 1.16)],
             bows=[(3.42, .16), (4.9, .0)], pilot=[4.02], seg=20)
    j.nozzle('Exhaust', 0, .55, 13.60, 14.40, .555, .44, petals=15)
    fin = [(1.00, 8.9, 13.50, 0, .06), (1.10, 9.75, 13.52, 0, .075), (1.36, 10.45, 13.57, 0, .08), (1.80, 11.10, 13.66, 0, .07), (2.80, 12.30, 13.89, 0, .045)]
    j.foil('Fin', fin, 1, upright=True, gap=.4)
    j.foil('Fin tip', [(2.80, 12.30, 13.89, 0, .045), (3.25, 12.84, 13.99, 0, .032), (3.48, 13.18, 14.03, 0, .024), (3.58, 13.55, 13.99, 0, .014)], 1, upright=True, mat='side')
    j.loft('Fin mid fairing', [sec(12.05, .015, 2.86, 2.90), sec(12.35, .06, 2.81, 2.94), sec(13.9, .065, 2.81, 2.94), sec(14.18, .03, 2.84, 2.91)], steps=1, seg=10, tone='frame')
    j.loft('Fin root fairing', [sec(11.3, .02, 1.20, 1.28), sec(11.8, .11, 1.12, 1.36), sec(13.7, .12, 1.12, 1.36), sec(14.12, .05, 1.19, 1.31)], steps=1, seg=12, tone='frame')
    j.drape('Fin', 'Rudder', [(5, 13.0, 1.45), (5, 13.52, 2.72)], (-1, 0, 0), every=.5)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.intake('Intake ' + word, [sec(4.80, .325, -.27, .69, .21, .95, .95, s * .675, .06), sec(5.5, .36, -.30, .72, .21, .95, .95, s * .665), sec(6.6, .38, -.31, .68, .19, .9, .9, s * .62), sec(8.6, .25, -.26, .50, .14, .9, .9, s * .60)], seg=26, steps=2, depth=.8, lip=.03)
        j.loft('Shock cone ' + word, [sec(4.36, .008, .20, .216, x=s * .60), sec(4.75, .105, .10, .32, x=s * .60), sec(5.2, .19, -.02, .44, x=s * .60), sec(5.55, .19, -.02, .44, x=s * .60)], steps=1, seg=14, tone='frame')
        j.foil('Intake strake ' + word, [(.92, 5.45, 6.75, .42, .02), (1.42, 6.2, 6.62, .47, .010)], s)
        delta = [(.70, 5.15, 12.25, .03, .15), (1.19, 5.88, 12.21, .0, .15), (2.75, 8.42, 12.10, -.115, .10), (4.32, 10.98, 12.0, -.235, .045), (4.50, 11.35, 11.985, -.25, .025), (4.565, 11.75, 11.98, -.255, .010)]
        j.foil('Wing ' + word, delta, s, gap=.26)
        j.drape('Wing ', 'Elevon ' + word, [(s * 1.25, 11.35, 2), (s * 4.3, 11.45, 2)], (0, 0, -1), every=.6)
        j.drape('Wing ', 'Elevon split ' + word, [(s * 2.75, 11.42, 2), (s * 2.75, 12.05, 2)], (0, 0, -1))
        j.drape('Wing ', 'Slat ' + word, [(s * 1.5, 6.95, 2), (s * 4.3, 11.3, 2)], (0, 0, -1), every=.7)
        for y in (1.95, 5.05):
            j.drape('Forebody', f'Frame {y} ' + word, [(s * 3, y, .42 if y < 3 else .8), (s * 3, y, -.2)], (-s, 0, 0), every=.12) if y < 3 else None
        j.drape('Body', 'Frame 9.6 ' + word, [(s * 3, 9.6, .95), (s * 3, 9.6, .25)], (-s, 0, 0), every=.12)
        j.gear_leg(word, (s * 1.74, 9.0, -1.24), (s * 1.55, 8.9, -.10), .40, .22, ('z', -s * 88), drag=(s * 1.0, 8.9, -.25), door=[(s * 1.93, 8.6, -.22), (s * 1.98, 8.6, -.85), (s * 1.98, 9.4, -.85), (s * 1.93, 9.4, -.22)])
        for up, tilt in ((1, .9), (-1, -.9)):
            word2 = f'speedbrake.{word}.' + ('upper' if up > 0 else 'lower')
            z = .085 if up > 0 else -.115
            j.pivot(word2, 'speedbrake', (s * 1.32, 8.2, z), (1, 0, 0), tilt)
            j.slab(word2, [(s * 1.08, 8.2, z), (s * 1.56, 8.2, z - .02), (s * 1.56, 8.95, z - .02), (s * 1.08, 8.95, z)], .03, pivot=word2, normal=(0, 0, 1))
        roundel = lambda r: [((.34, .03, .03), disc(r, 20)), ((.72, .73, .74), disc(r * .70, 18)), ((.03, .06, .20), disc(r * .38, 14))]
        j.decal('Roundel body', 'Intake', (s * 3, 6.1, .18), (-s, 0, 0), (0, 0, 1), roundel(.17))
        j.decal('Roundel wing', 'Wing ', (s * 3.2, 11.0, 3), (0, 0, -1), (0, -1, 0), roundel(.30))
        j.decal('Roundel wing low', 'Wing ', (s * 3.2, 11.0, -3), (0, 0, 1), (0, -1, 0), roundel(.30))
    j.gear_leg('nose', (0, 3.9, -1.45), (0, 3.7, -.26), .19, .13, ('x', -98), twin=True, drag=(0, 3.0, -.28), door=[(.26, 3.5, -.33), (.32, 3.5, -.68), (.32, 4.4, -.68), (.26, 4.4, -.33)])
    j.finish(out / 'm2000c', '../create_m2000c.py')


if __name__ == '__main__':
    folder, _ = output_folder(['m2000c'])
    build(folder)

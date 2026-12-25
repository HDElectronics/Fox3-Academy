"""Original F/A-18C exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_fa18c.py -- --out REVIEW [--only fa18c]

What the silhouette has to say, read off the public three-views in REFERENCES: long root extensions from the
windscreen to a nearly straight wing, two canted fins standing well ahead of the tailplanes with the rear edge
leaning back, round-ended tailplanes behind the nozzles, D-shaped intakes under the root extensions, missiles on
the wingtips (the app's 12.3 m span counts them). See ../jetkit.py for the frame and the helpers.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import FX, Jet, blobs, insignia, mix, output_folder, sec, smooth  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:%D0%9F%D1%80%D0%BE%D0%B5%D0%BA%D1%86%D0%B8%D0%B8_F_A_18_hornet.gif', 'use': 'Three-view line drawing: plan, side and front outlines measured as a size reference; no lines or geometry imported'},
    {'url': 'https://commons.wikimedia.org/wiki/File:F-18_HARV_3_view.gif', 'use': 'NASA line drawing (public domain): second check of the outlines and the wheel positions'},
    {'url': 'https://commons.wikimedia.org/wiki/File:McDonnell_Douglas_F-A-18_Hornet_3-view_line_drawing.png', 'use': 'NASA line drawing (public domain): fin and wing outlines'},
    {'url': 'https://www.navair.navy.mil/product/FA-18-D-Hornet', 'use': 'variant identification only'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines follow a public three-view fitted to 17.1 m length and 12.3 m span over the wingtip missiles, not survey measurements.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail. Wingtip Sidewinder shapes are part of the airframe file; no other stores.',
    'Two-tone grey paint and markings are generic, not a real unit. Panel lines are illustrative.',
    'Gear, flaps, speedbrake and hook move on single hinges to show their position; no real linkage or sequence.',
]
TOP, SIDE, NOSE = (.50, .57, .66), (.80, .84, .88), (.72, .76, .80)


def tones(kind, p, n):
    x, y, z = p
    c = mix((1, 1, 1), SIDE, smooth(-.75, -.1, n[2]))
    c = mix(c, TOP, smooth(.18, .62, n[2] + .10 * blobs(p, 1.7, 1.3)))
    if kind == 'radome' or (y < 1.73 and abs(x) < .5):
        c = tuple(a * b for a, b in zip(c, NOSE))
    if 2.05 < y < 3.7 and abs(x) < .30 and z > .3:
        c = mix(c, (.26, .28, .30), .9)
    if y > 14.9 and abs(x) < 1.02:
        c = tuple(v * .86 for v in c)
    k = 1 + .05 * blobs(p, 4.2, .7)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('fa18c', 'F/A-18C Hornet', 17.1, 12.3, (.40, .425, .445), tones, REFERENCES, CAVEATS)
    # Forebody, cockpit and the spine that thins out between the engines.
    j.loft('Forebody', [
        sec(0, .015, -.315, -.285), sec(.18, .115, -.40, -.18), sec(.6, .245, -.50, -.02), sec(1.15, .36, -.575, .155), sec(1.75, .455, -.62, .315),
        sec(2.6, .53, -.63, .52, 0, .95, .9), sec(3.46, .565, -.62, .69, 0, .95, .85), sec(4.5, .575, -.61, .66, 0, .9, .8), sec(5.5, .575, -.60, .80, 0, .95, .8),
        sec(6.75, .56, -.58, 1.075, 0, 1, .8), sec(8.2, .52, -.55, 1.065, 0, 1.05, .8), sec(10.0, .43, -.5, .99, 0, 1.15, .8), sec(12.0, .32, -.5, .85, 0, 1.2, .8),
        sec(14.0, .20, -.4, .60, 0, 1.2, .8), sec(15.5, .07, -.1, .44, 0, 1.1, 1)], steps=2, seg=36)
    j.loft('Centre body', [sec(7.6, .30, -.55, .30, up=.8, dn=.7), sec(8.6, .62, -.58, .40, .1, .8, .7), sec(10.2, .96, -.62, .46, .15, .62, .7), sec(12.4, .99, -.66, .50, .1, .62, .7),
                           sec(14.2, .93, -.58, .52, .05, .7, .8), sec(15.4, .66, -.42, .44, .02, .8, .9)], steps=2, seg=28)
    j.canopy([(3.42, .02, .015, .69), (3.75, .30, .22, .685), (4.2, .435, .475, .68), (4.62, .475, .655, .70), (5.05, .485, .70, .735), (5.6, .47, .60, .80), (6.15, .42, .40, .90), (6.6, .31, .19, 1.0), (6.85, .05, .03, 1.06)],
             bows=[(4.52, .16)], pilot=[5.05])
    root = [(.48, 3.47, 12.7, .43, .03), (.70, 3.66, 12.7, .42, .05), (.82, 3.98, 12.7, .41, .06), (.91, 4.55, 12.7, .40, .065), (.96, 5.46, 12.7, .385, .07),
            (1.09, 6.40, 12.7, .355, .08), (1.22, 7.18, 12.7, .32, .09), (1.35, 7.80, 12.7, .275, .10), (1.42, 8.74, 12.7, .235, .11)]
    wing = [(1.42, 8.79, 12.70, .235, .11), (3.80, 10.0, 12.68, .075, .075), (5.52, 10.86, 12.66, -.055, .042), (5.66, 11.02, 12.66, -.065, .036)]
    j.wing('Wing', wing, (1.55, 3.76), cut=.79, droop=40)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.foil('Root extension ' + word, root, s, gap=.5)
        j.intake('Intake ' + word, [sec(8.80, .315, -.77, -.03, -.36, .80, .85, s * .86, .10), sec(9.5, .345, -.79, .05, -.34, .75, .75, s * .83), sec(10.8, .44, -.79, .28, -.25, .7, .7, s * .66),
                                    sec(12.8, .475, -.73, .47, -.12, .75, .8, s * .535), sec(14.5, .485, -.60, .505, -.05, .9, .95, s * .475), sec(15.95, .445, -.465, .425, -.02, 1, 1, s * .465)], seg=28, steps=2)
        j.nozzle('Exhaust ' + word, s * .465, -.03, 15.93, 16.52, .445, .285, petals=12)
        fin = [(.40, 11.55, 14.33, 1.00, .075), (.62, 11.85, 14.40, 1.075, .07), (2.38, 13.46, 14.90, 1.635, .034)]
        tip = [(2.38, 13.46, 14.90, 1.635, .034), (2.74, 13.79, 15.0, 1.75, .026)]
        j.foil('Fin ' + word, fin, s, upright=True, gap=.4)
        j.foil('Fin tip ' + word, tip, s, upright=True, mat='side')
        j.foil('Tailplane ' + word, [(.80, 13.15, 15.95, -.10, .07), (.95, 13.35, 16.02, -.105, .066), (1.79, 14.36, 16.48, -.12, .05), (2.70, 15.49, 16.97, -.135, .03), (2.95, 15.80, 17.09, -.14, .024),
                                     (3.10, 16.0, 17.03, -.14, .02), (3.18, 16.2, 16.82, -.14, .014)], s, gap=.45)
        j.tube('Wingtip rail ' + word, [(s * 5.72, 9.86, -.07), (s * 5.72, 10.05, -.07), (s * 5.72, 12.78, -.07)], .062, tone='frame', seg=8)
        missile(j, s, word)
        # Fence on the root extension, flap hinge line, wing fold, fin rudder.
        j.slab('Fence ' + word, [(s * 1.05, 7.75, .33), (s * 1.05, 7.95, .60), (s * 1.05, 8.5, .60), (s * 1.05, 8.62, .33)], .02, tone='frame')
        j.drape('Wing ', 'Fold ' + word, [(s * 3.81, 10.1, 2), (s * 3.81, 12.6, 2)], (0, 0, -1))
        j.drape('Wing ', 'Slat ' + word, [(s * 1.5, 9.75, 2), (s * 5.4, 11.35, 2)], (0, 0, -1))
        j.drape('Wing ', 'Aileron ' + word, [(s * 3.9, 12.06, 2), (s * 5.45, 12.2, 2)], (0, 0, -1))
        j.drape('Fin ' + word, 'Rudder ' + word, [(s * 4, 13.55, .72), (s * 4, 14.42, 2.0), (s * 4, 14.86, 2.0)], (-s, 0, 0))
        for y in (1.75, 7.1, 9.6):
            j.drape('Forebody', f'Frame {y} ' + word, [(s * 3, y, .28 if y < 3 else .9), (s * 3, y, -.45 if y < 9 else .6)], (-s, 0, 0), every=.12)
        j.gear_leg(word, (s * 1.545, 11.07, -1.625), (s * .95, 10.35, -.55), .375, .27, ('x', -98), drag=(s * .7, 11.6, -.6),
                   door=[(s * 1.25, 10.3, -.66), (s * 1.42, 10.4, -1.2), (s * 1.42, 10.8, -1.2), (s * 1.25, 10.85, -.66)])
    j.gear_leg('nose', (0, 5.55, -1.74), (0, 5.25, -.5), .26, .17, ('x', 100), twin=True, drag=(0, 6.5, -.55), door=[(.30, 5.05, -.60), (.36, 5.05, -.90), (.36, 5.75, -.90), (.30, 5.75, -.60)])
    j.pivot('speedbrake.dorsal', 'speedbrake', (0, 13.35, .575), (1, 0, 0), 1.0)
    j.slab('Speedbrake', [(-.40, 13.36, .575), (.40, 13.36, .575), (.36, 14.75, .56), (-.36, 14.75, .56)], .05, tone='skin', pivot='speedbrake.dorsal', normal=(0, 0, 1))
    j.pivot('hook.arrestor', 'hook', (0, 13.9, -.60), (1, 0, 0), .85, down=True)
    j.tube('Hook', [(0, 13.9, -.60), (0, 15.95, -.62), (0, 16.15, -.70)], .045, 'gear', 'strut', 8, 'hook.arrestor')
    marks(j)
    j.finish(out / 'fa18c', '../create_fa18c.py')


def missile(j, s, word):
    x, z = s * 5.915, -.07
    j.loft('Tip missile ' + word, [sec(9.28, .01, z - .01, z + .01, x=x), sec(9.36, .045, z - .045, z + .045, x=x), sec(9.5, .0635, z - .0635, z + .0635, x=x), sec(12.12, .0635, z - .0635, z + .0635, x=x)], 'gear', 'white', steps=1, seg=12)
    for a, (y0, y1, y2, r) in {'canard': (9.75, 9.93, 10.05, .20), 'fin': (11.55, 11.8, 12.1, .32)}.items():
        for ux, uz in ((.707, .707), (.707, -.707), (-.707, .707), (-.707, -.707)):
            j.slab(f'Tip missile {a} {word}', [(x + ux * .05, y0, z + uz * .05), (x + ux * r, y1, z + uz * r), (x + ux * r, y2, z + uz * r), (x + ux * .05, y2, z + uz * .05)], .012, 'gear', 'white', normal=(uz, 0, -ux))


def marks(j):
    for s in (-1, 1):
        j.decal('Fuselage insignia', 'Intake', (s * 3, 11.9, -.12), (-s, 0, 0), (0, 0, 1), insignia(.27))
        j.decal('Tail code', 'Fin', (s * 4, 13.62, 1.72), (-s, 0, 0), (0, 0, 1), FX(.38))
    j.decal('Insignia wing', 'Wing ', (-4.45, 11.65, 3), (0, 0, -1), (0, -1, 0), insignia(.40))
    j.decal('Insignia wing', 'Wing ', (4.45, 11.65, -3), (0, 0, 1), (0, -1, 0), insignia(.40))


if __name__ == '__main__':
    folder, _ = output_folder(['fa18c'])
    build(folder)

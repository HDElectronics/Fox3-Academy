"""Original F-16C exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_f16c.py -- --out REVIEW [--only f16c]

What the silhouette has to say: one belly intake under a one-piece bubble canopy, forebody strakes that blend into a
cropped delta wing with missiles on its tips, one tall fin that leans back over the exhaust from a long root, flat
tailplanes and two ventral fins. See ../jetkit.py for the frame and the helpers.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from jetkit import FX, Jet, blobs, insignia, mix, output_folder, sec, smooth  # noqa: E402

REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:An_air-to-air_right_side_view_of,_from_foreground-_an_F-16C_Fighting_Falcon_aircraft_armed_with_AIM-9_Sidewinder_missiles,_an_F-111A_aircraft,_an_F-15C_Eagle_aircraft_and_an_A-10A_Thunderbolt_II_aircraft_armed_DF-ST-89-04163.jpg', 'use': 'US Air Force photo (public domain): fin, canopy and intake placement read off the side view; not traced or used as a texture'},
    {'url': 'https://www.jba.af.mil/About/Fact-Sheets/Display/Article/4282145/f-16c-fighting-falcon/', 'use': 'length, span and height'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines are read off a public side photo and the published size, fitted to 15.1 m length and 9.96 m span over the wingtip missiles.',
    'Closed canopy with a plain pilot and seat outline, no cockpit detail. Wingtip Sidewinder shapes are part of the airframe file; no other stores.',
    'Two-tone grey paint and markings are generic, not a real unit. Panel lines are illustrative; block-specific fittings are not shown.',
    'Gear, flaps and speedbrakes move on single hinges to show their position; no real linkage or sequence.',
]
TOP, SIDE = (.50, .55, .60), (.82, .85, .88)


def tones(kind, p, n):
    x, y, z = p
    c = mix((1, 1, 1), SIDE, smooth(-.75, -.1, n[2]))
    # Dark back and nose top, light outer wings and tail: the usual two-tone scheme.
    back = smooth(.05, .50, n[2] + .08 * blobs(p, 2.6, 1.2)) * smooth(11.6, 10.4, y + .6 * abs(x) + .5 * blobs(p, 5.0, 1.5))
    c = mix(c, TOP, back)
    if y < 1.75 and abs(x) < .5:
        c = (.52, .55, .58)
    if 1.8 < y < 2.75 and abs(x) < .26 and z > .4:
        c = mix(c, (.24, .26, .28), .85)
    k = 1 + .04 * blobs(p, 3.9, .7)
    return tuple(v * k for v in c)


def build(out):
    j = Jet('f16c', 'F-16C Fighting Falcon', 15.1, 9.96, (.39, .41, .425), tones, REFERENCES, CAVEATS, rise=.10)
    j.loft('Forebody', [
        sec(0, .012, -.012, .012), sec(.40, .03, -.03, .03), sec(.50, .10, -.10, .12), sec(.9, .245, -.22, .28), sec(1.35, .36, -.29, .42), sec(1.75, .44, -.33, .52), sec(2.6, .55, -.36, .64, .1, .95, .95),
        sec(3.6, .63, -.36, .68, .12, .9, .95), sec(4.8, .69, -.34, .76, .12, .95, .95), sec(5.9, .72, -.34, .92, .12, 1.05, .95)], steps=2, seg=32)
    j.loft('Body', [sec(4.6, .50, -.30, .60, .12), sec(5.8, .90, -.38, .80, .10, 1.2, 1.1), sec(7.4, 1.00, -.50, .80, .06, 1.25, .95), sec(9.4, 1.00, -.54, .74, .04, 1.2, .9), sec(11.2, .90, -.54, .66, .03, 1.05, .95),
                    sec(12.6, .72, -.54, .60, .03, 1, 1), sec(13.75, .575, -.54, .60, .03, 1, 1)], steps=2, seg=36)
    j.loft('Spine', [sec(5.5, .34, .6, 1.12, .84), sec(6.4, .42, .5, 1.10, .80), sec(8.0, .34, .5, .98, .74), sec(9.8, .24, .5, .90, .7), sec(11.4, .15, .5, .82, .66)], steps=2, seg=18)
    j.canopy([(2.45, .03, .02, .655), (2.8, .31, .26, .665), (3.3, .455, .54, .675), (3.85, .52, .74, .69), (4.4, .52, .78, .71), (4.95, .475, .69, .75), (5.45, .38, .50, .80), (5.85, .22, .29, .87), (6.0, .06, .06, 1.05)],
             bows=[(4.95, .10)], pilot=[3.85], seg=24)
    j.intake('Belly intake', [sec(4.25, .50, -1.10, -.42, -.72, .75, .95, 0, .18), sec(5.2, .57, -1.10, -.30, -.70, .7, .95), sec(7.2, .60, -1.04, -.25, -.64, .75, .95), sec(9.4, .56, -.88, -.2, -.52, .85, 1), sec(11.8, .34, -.62, -.2, -.42)], seg=30, steps=2, depth=.8, lip=.05)
    j.slab('Intake post', [(0, 4.45, -.45), (0, 4.45, -1.02), (0, 5.3, -1.02), (0, 5.3, -.45)], .035, 'dark', '')
    j.nozzle('Exhaust', 0, .03, 13.72, 14.72, .56, .43, petals=15)
    j.foil('Fin', [(.60, 9.2, 13.70, 0, .06), (.78, 10.35, 13.74, 0, .10), (1.10, 10.85, 13.82, 0, .09), (2.95, 12.62, 14.33, 0, .045)], 1, upright=True, gap=.4)
    j.foil('Fin tip', [(2.95, 12.62, 14.33, 0, .045), (3.42, 13.07, 14.46, 0, .032)], 1, upright=True, mat='side')
    j.loft('Fin root fairing', [sec(10.4, .03, .55, .78, .62), sec(11.4, .20, .4, .90, .62), sec(13.4, .20, .4, .90, .62), sec(14.55, .14, .56, .84, .70), sec(14.72, .04, .64, .76, .70)], steps=2, seg=16)
    j.drape('Fin', 'Rudder', [(5, 13.18, 1.05), (5, 13.86, 2.85)], (-1, 0, 0), every=.5)
    strake = [(.50, 3.75, 9.5, .15, .02), (.66, 4.35, 9.5, .145, .035), (.86, 5.25, 9.5, .135, .05), (1.05, 6.05, 9.5, .12, .06), (1.20, 6.65, 9.5, .10, .07)]
    wing = [(.85, 6.5, 11.55, .07, .13), (1.30, 6.93, 11.55, .065, .12), (4.55, 9.72, 11.50, .02, .035), (4.63, 9.82, 11.48, .02, .028)]
    j.wing('Wing', wing, (1.42, 3.70), cut=.79, droop=25, gap=.26)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.foil('Strake ' + word, strake, s, gap=.45)
        j.loft('Tail shelf ' + word, [sec(10.8, .10, -.10, .20, x=s * .82), sec(12.0, .24, -.16, .22, x=s * .72), sec(13.9, .20, -.14, .20, x=s * .62), sec(14.55, .06, -.06, .12, x=s * .58)], steps=1, seg=14)
        j.foil('Tailplane ' + word, [(.62, 11.55, 14.62, .0, .08), (.90, 11.92, 14.64, -.02, .075), (2.62, 13.55, 14.66, -.14, .03), (2.80, 13.78, 14.52, -.155, .018)], s, gap=.45)
        j.slab('Ventral fin ' + word, [(s * .46, 10.75, -.42), (s * .72, 11.35, -1.10), (s * .72, 12.35, -1.05), (s * .46, 12.75, -.42)], .045, normal=(1, 0, .38 * s))
        j.tube('Wingtip rail ' + word, [(s * 4.66, 9.30, .02), (s * 4.66, 9.5, .02), (s * 4.66, 11.85, .02)], .055, tone='frame', seg=8)
        j.tip_missile(word, s * 4.752, 8.95, .02)
        j.drape('Wing ', 'Slat ' + word, [(s * 1.5, 7.6, 2), (s * 4.4, 10.0, 2)], (0, 0, -1), every=.7)
        for y in (1.75,):
            j.drape('Forebody', f'Frame {y} ' + word, [(s * 3, y, .40), (s * 3, y, -.25)], (-s, 0, 0), every=.12)
        j.drape('Body', 'Frame 8.6 ' + word, [(s * 3, 8.6, .62), (s * 3, 8.6, .2)], (-s, 0, 0), every=.12)
        j.drape('Body', 'Frame 11.6 ' + word, [(s * 3, 11.6, .55), (s * 3, 11.6, -.35)], (-s, 0, 0), every=.14)
        j.gear_leg(word, (s * 1.18, 8.85, -1.78), (s * .45, 8.35, -.82), .35, .22, ('x', 97), drag=(s * .4, 9.4, -.8), door=[(s * .80, 8.1, -.90), (s * .98, 8.1, -1.35), (s * .98, 9.1, -1.35), (s * .80, 9.1, -.90)])
        for up, tilt in ((1, .85), (-1, -.85)):
            name = f'speedbrake.{word}.' + ('upper' if up > 0 else 'lower')
            z = .10 if up > 0 else -.03
            j.pivot(name, 'speedbrake', (s * .64, 13.35, z), (1, 0, 0), tilt)
            j.slab(name, [(s * .50, 13.36, z), (s * .80, 13.36, z), (s * .66, 14.45, z - .02 * up), (s * .54, 14.45, z - .02 * up)], .03, pivot=name, normal=(0, 0, 1))
        j.decal('Forward insignia', 'Forebody', (s * 3, 3.1, .20), (-s, 0, 0), (0, 0, 1), insignia(.17))
        j.decal('Tail code', 'Fin', (s * 5, 13.0, 1.95), (-s, 0, 0), (0, 0, 1), FX(.40))
    j.gear_leg('nose', (0, 4.85, -1.89), (0, 4.9, -1.0), .24, .15, ('x', -98), drag=(0, 5.6, -1.0), door=[(.24, 4.5, -1.06), (.30, 4.5, -1.40), (.30, 5.4, -1.40), (.24, 5.4, -1.06)])
    j.decal('Insignia wing', 'Wing ', (-3.75, 10.45, 3), (0, 0, -1), (0, -1, 0), insignia(.30))
    j.decal('Insignia wing', 'Wing ', (3.75, 10.45, -3), (0, 0, 1), (0, -1, 0), insignia(.30))
    j.finish(out / 'f16c', '../create_f16c.py')


if __name__ == '__main__':
    folder, _ = output_folder(['f16c'])
    build(folder)

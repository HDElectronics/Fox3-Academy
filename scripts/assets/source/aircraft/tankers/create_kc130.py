"""Original KC-130 exterior for Fox3, recognition-level shape only.
blender --background --threads 2 --python create_kc130.py -- --out REVIEW [--only kc130]

What the silhouette has to say: a deep round body with a blunt dark nose and a wall of flight deck windows, a straight
high wing, four slim turboprop nacelles with their discs, fuel tanks between the engines and a hose pod outboard of them,
wheel fairings low on the flanks, and a belly that ramps up to a broad tailplane under one tall square fin.
Nodes for src/render/flightOps/tanker.ts: `propeller.1` to `propeller.4` turn about their own axis, `hose.port` marks
where the hose leaves the left pod.
"""
import sys
from math import cos, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tankerkit import Tanker, on_axis, sec  # noqa: E402
from jetkit import blobs, digits, insignia, mix, output_folder, smooth  # noqa: E402

LENGTH, SPAN = 29.79, 40.41
REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:C130H.JPG', 'use': 'side drawing of the C-130H: fuselage, wing, nacelle and fin outline read off by eye; no lines copied'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Lockheed_C-130H_Hercules_Line_Drawing.svg', 'use': 'plan and front view: wing, tail and engine spacing read off by eye; no lines copied'},
    {'url': 'https://commons.wikimedia.org/wiki/File:US_Navy_050811-F-6655M-343_Two_U.S._Navy_F-A-18_Hornets_assigned_Strike_Fighter_Squadron_One_Five_One_(VFA-151)_conducts_aerial_refueling_with_a_Marine_Corps_KC-130_over_Oregon_during_exercise_Sentry_Eagle_2005.jpg', 'use': 'US Navy photo (public domain): the view from below, pods, tanks and paint; look only'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Lockheed_KC-130H_Hercules_na_Cruzex_2024.jpg', 'use': 'photo: pod and tank shape and place under the wing; look only'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines are read off public drawings and photos and fitted to 29.79 m length and 40.41 m span.',
    'An older four-blade KC-130 (F/R/H/T look), not the six-blade KC-130J.',
    'Hose pods hang 12 m from the centreline, where the trainer puts the hose; that agrees with photos by eye.',
    'Propellers are faint discs with blurred blades. Gear doors closed. Overall light grey paint and markings are generic, not a real unit; panel lines are illustrative.',
]
POD = (12.0, 15.1, .80)
PROP_R = 2.06


def tones(kind, p, n):
    x, y, z = p
    c = (1, 1, 1)
    if y < 1.655 and abs(x) < 1.3:
        c = (.27, .28, .30)
    elif kind == 'skin':
        c = mix(c, (.84, .86, .88), smooth(.1, .8, n[2]))
        if n[2] < -.2 and abs(x) < 2.4:
            # Oil and exhaust: a darker belly behind the wheels, dirt along the ramp.
            c = mix(c, (.62, .61, .59), .6 * smooth(12, 15, y) * smooth(27, 18, y) * (.6 + .5 * blobs((x * 5, y * .4, 0), 3.7, 1.0)))
        if abs(x) > 3.2 and n[2] < -.3 and y > 12.6:
            soot = max(smooth(1.1, .2, abs(abs(x) - e)) for e in (4.95, 10.16))
            c = mix(c, (.45, .44, .43), .55 * soot)
    elif kind == 'nacelle':
        c = mix(c, (.50, .49, .48), smooth(11.2, 13.4, y) * smooth(1.6, .9, z))
    k = 1 + .035 * blobs(p, 5.2, 1.7) + .02 * blobs(p, 2.4, .6)
    return tuple(v * k for v in c)


def engine(j, number, x):
    n = str(number)
    side = -1 if x < 0 else 1
    j.loft('Nacelle ' + n, [sec(9.38, .44, .62, 1.86, 1.40, x=x), sec(9.45, .48, .58, 1.90, 1.40, x=x), sec(10.2, .54, .54, 2.02, 1.35, x=x), sec(11.2, .57, .56, 2.16, 1.4, x=x), sec(12.2, .55, .78, 2.2, 1.55, x=x), sec(13.2, .46, 1.12, 2.15, 1.7, x=x), sec(14.6, .20, 1.58, 2.1, 1.85, x=x)], tone='nacelle', steps=1, seg=20)
    j.spinner('Spinner ' + n, x, 8.62, 1.42, .42, .80, 'gear', (.07, .07, .075), seg=14)
    j.mesh('Chin intake ' + n, [(x - .26, 9.36, .68), (x + .26, 9.36, .68), (x + .33, 9.36, .92), (x - .33, 9.36, .92)], [(0, 1, 2, 3)], 'dark', '', lambda c: (0, -1, 0))
    # The short exhaust pipe under the wing.
    j.loft('Exhaust ' + n, [sec(12.6, .24, .92, 1.36, x=x), sec(13.35, .22, .98, 1.38, x=x)], 'metal', (.8, .7, .62), steps=1, seg=12)
    j.disc('Exhaust end ' + n, (x, 13.36, 1.18), .18, 1, seg=10)
    # Turning propeller: one faint disc and four blurred blades on top of it.
    node = 'propeller.' + n
    c = (x, 9.03, 1.42)
    j.pivot(node, 'propeller', c, (0, 1, 0), side)
    fan = lambda r, a0, a1, k, dy: [(c[0], c[1] + dy, c[2])] + [(c[0] + r * cos(a0 + (a1 - a0) * i / k), c[1] + dy, c[2] + r * sin(a0 + (a1 - a0) * i / k)) for i in range(k + 1)]
    j.mesh('Prop disc ' + n, fan(PROP_R, 0, 2 * pi, 24, 0), [(0, i + 1, i + 2) for i in range(24)], 'blur', (1, 1, 1), lambda q: (0, 1, 0), node)
    for b in range(4):
        for wide, dy in ((.30, -.012), (.16, -.024)):
            a = b * pi / 2
            j.mesh(f'Prop blade {n} {b} {wide}', fan(PROP_R, a - wide, a + wide, 2, dy), [(0, 1, 2), (0, 2, 3)], 'blur', (1, 1, 1), lambda q: (0, 1, 0), node)


def build(out):
    j = Tanker('kc130', 'KC-130 tanker', LENGTH, SPAN, (.435, .455, .47), tones, REFERENCES, CAVEATS)
    j.material('blur', 'propeller blur', (.10, .10, .11), 0, .8, alpha=.13)
    j.mats['blur'].use_backface_culling = False
    j.body('Fuselage', [
        sec(0, .04, -.52, -.42), sec(.10, .27, -.78, -.18, -.47), sec(.35, .50, -1.03, .02, -.47), sec(.75, .74, -1.27, .17, -.45), sec(1.2, .95, -1.48, .28, -.42), sec(1.65, 1.12, -1.68, .62, -.38), sec(1.66, 1.12, -1.685, .63, -.38), sec(2.05, 1.32, -1.84, 1.14, -.3),
        sec(2.5, 1.56, -1.95, 1.58, -.2), sec(3.0, 1.77, -2.02, 1.82, -.1), sec(3.6, 1.95, -2.05, 1.98, -.03), sec(4.6, 2.10, -2.06, 2.07), sec(6.0, 2.16, -2.06, 2.08), sec(9, 2.16, -2.06, 2.08), sec(12, 2.16, -2.06, 2.08), sec(15, 2.16, -2.06, 2.08), sec(17.7, 2.16, -2.0, 2.09),
        sec(19.0, 2.13, -1.66, 2.11, .1), sec(20.4, 2.04, -1.10, 2.13, .3), sec(21.8, 1.90, -.44, 2.16, .55), sec(23.2, 1.68, .30, 2.20, .95), sec(24.4, 1.40, .98, 2.24, 1.4), sec(25.3, 1.15, 1.44, 2.27, 1.75), sec(26.8, .78, 1.58, 2.30, 1.95), sec(28.2, .42, 1.82, 2.33, 2.1), sec(29.2, .16, 2.10, 2.36, 2.24), sec(29.79, .03, 2.26, 2.34, 2.3)], seg=28)
    j.loft('Wing fairing', [sec(10.5, .3, 1.7, 2.09), sec(11.5, 1.75, 1.3, 2.26), sec(12.8, 2.1, 1.2, 2.34, up=.8), sec(15.4, 2.1, 1.2, 2.32, up=.8), sec(16.8, 1.8, 1.4, 2.22), sec(18.4, .5, 1.7, 2.10)], steps=1, seg=20)
    j.loft('Dorsal fillet', [sec(17.6, .04, 1.9, 2.10), sec(20.4, .17, 1.9, 2.60), sec(23.4, .27, 1.9, 3.16), sec(24.4, .15, 1.9, 3.2)], steps=1, seg=12)
    j.foil('Fin', [(1.9, 22.8, 29.15, 0, .22), (2.5, 23.05, 29.05, 0, .30), (3.3, 23.42, 28.92, 0, .30), (8.3, 25.68, 28.02, 0, .15), (8.75, 25.92, 27.83, 0, .125), (9.08, 26.16, 27.60, 0, .09), (9.27, 26.55, 27.2, 0, .04)], 1, upright=True, gap=2.4)
    wing = [(1.2, 11.55, 16.45, 1.80, .42), (2.3, 11.57, 16.45, 1.82, .42), (6.6, 11.66, 16.40, 1.94, .37), (19.6, 11.93, 14.95, 2.32, .13), (20.0, 12.12, 14.85, 2.33, .09), (20.2, 12.5, 14.6, 2.34, .03)]
    for number, x in enumerate((-10.16, -4.95, 4.95, 10.16), 1):
        engine(j, number, x)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.foil('Wing ' + word, wing, s, gap=2.4)
        j.foil('Tailplane ' + word, [(.2, 24.55, 29.0, 2.02, .26), (1.1, 24.9, 28.92, 2.03, .25), (7.55, 26.15, 28.12, 2.10, .10), (7.9, 26.35, 28.0, 2.10, .06), (8.03, 26.7, 27.8, 2.10, .02)], s, gap=2.4)
        j.drape('Fin', 'Rudder ' + word, [(s * 5, 27.6, 2.45), (s * 5, 27.35, 8.7)], (-s, 0, 0), .05, .012, every=1.6)
        j.loft('Wheel fairing ' + word, [sec(9.0, .06, -1.3, -1.0, x=s * 1.85), sec(9.35, .48, -1.62, -.68, x=s * 1.88), sec(10.3, .80, -1.86, -.27, x=s * 1.9), sec(11.8, .86, -1.96, -.02, x=s * 1.9, up=.75, dn=.65), sec(15.2, .86, -1.96, 0, x=s * 1.9, up=.75, dn=.65), sec(16.5, .68, -1.72, -.12, x=s * 1.85, up=.8, dn=.8), sec(17.2, .22, -1.2, -.5, x=s * 1.8)], steps=1, seg=16)
        # External tank between the engines.
        j.loft('Tank ' + word, on_axis([(10.0, .03), (10.35, .24), (11.0, .42), (12.1, .54), (14.2, .55), (15.8, .42), (17.0, .18), (17.4, .03)], s * 7.55, .42), steps=1, seg=16)
        j.pylon('Tank pylon ' + word, 7.55, (.80, 11.9, 14.9), (1.68, 11.9, 15.2), .11, s)
        # Hose pod.
        x, y1, z = s * POD[0], POD[1], POD[2]
        j.loft('Pod ' + word, on_axis([(y1 - 4.7, .03), (y1 - 4.5, .20), (y1 - 4.0, .37), (y1 - 3.2, .48), (y1 - 1.3, .49), (y1 - .5, .42), (y1, .31)], x, z), steps=1, seg=18, back=False)
        j.tunnel('Pod end ' + word, x, y1, z, .31, .26, .8, 'frame', seg=18)
        j.pivot('hose.' + word, 'hose', (x, y1, z), (0, 0, 1), 0)
        j.pylon('Pod pylon ' + word, POD[0], (z + .30, y1 - 3.3, y1 - .9), (1.90, y1 - 3.0, y1 - .5), .10, s)
        j.band('Pod band ' + word, x, z, [(y1 - 3.24, .488), (y1 - 3.17, .493)], (.10, .10, .11), 18)
        for look, z in (((0, 0, 1), -6), ((0, 0, -1), 6)):
            j.drape('Wing ', f'Flap line {word} {z}', [(s * 2.5, 15.2, z), (s * 6.6, 15.2, z), (s * 12.9, 14.55, z), (s * 19.4, 13.95, z)], look, .05, .012, every=2.2)
            j.drape('Wing ', f'Spar {word} {z}', [(s * 2.5, 12.3, z), (s * 19.4, 12.45, z)], look, .04, .012, every=2.2)
            for q, y0, y1b in ((2.5, 15.2, 16.4), (12.9, 14.5, 15.65)):
                j.drape('Wing ', f'Flap end {word} {q} {z}', [(s * q, y0, z), (s * q, y1b, z)], look, .05, .012, every=2)
        j.drape('Tailplane', 'Elevator ' + word, [(s * 1.4, 27.55, -6), (s * 7.5, 27.35, -6)], (0, 0, 1), .05, .012, every=2)
        # Flight deck glazing: side panes in two rows and the low windows by the pilots' feet.
        for k, q in enumerate(([(2.02, .80), (2.36, .80), (2.60, 1.26), (2.32, 1.22)], [(2.42, .80), (2.74, .80), (2.90, 1.26), (2.66, 1.26)], [(2.80, .80), (3.12, .80), (3.12, 1.26), (2.96, 1.26)], [(2.44, 1.32), (2.98, 1.32), (3.08, 1.50), (2.72, 1.50)], [(2.0, -.25), (2.28, -.25), (2.28, .30), (2.0, .30)], [(2.36, -.25), (2.64, -.25), (2.64, .30), (2.36, .30)], [(1.70, .08), (1.90, .08), (1.90, .55), (1.80, .48)])):
            j.patch(f'Pane {k} {word}', q, s)
        for y, z in ((6.1, -.70), (7.15, -.70), (8.25, -.70), (17.35, .22), (18.3, .35)):
            j.porthole(f'Porthole {y} {word}', y, z, s, .16)
        j.line('Rear door ' + word, [(16.95, -1.4), (16.95, .5), (17.75, .5), (17.75, -1.4)], s)
        j.line('Tail joint ' + word, [(17.75, -.85), (19.5, -.62), (21.5, .15), (24.2, 1.36)], s, .045)
        j.decal('Insignia side', 'Fuselage', (s * 5, 19.6, .75), (-s, 0, 0), (0, 0, 1), insignia(.50, (.17, .18, .20), (.50, .52, .54)), .035)
        j.decal('Number', 'Fin', (s * 5, 26.2, 5.2), (-s, 0, 0), (0, 0, 1), digits('130', .60, (.10, .105, .115)))
    j.patch('Windscreen', [(1.86, -.62), (1.86, .62), (2.22, .60), (2.22, -.60)], 'top', n=(6, 2))
    j.line('Crew door', [(4.5, -1.62), (4.5, -.36), (5.35, -.36), (5.35, -1.62), (4.5, -1.62)], -1)
    for y in (5.5, 9.4, 20.6, 22.4):
        j.frame(y)
    # Ramp and cargo door under the tail, nose wheel doors, belly joints.
    for x in (-1.25, 1.25):
        j.line(f'Ramp edge {x}', [(17.8, x), (22.6, x * .92)], 'belly', .05)
    for y in (17.8, 20.9):
        j.line(f'Ramp sill {y}', [(y, -1.3), (y, 1.3)], 'belly', .05)
    j.line('Nose gear door', [(2.7, -.38), (4.3, -.38), (4.3, .38), (2.7, .38), (2.7, -.38)], 'belly')
    j.line('Nose gear split', [(2.7, 0), (4.3, 0)], 'belly')
    j.slab('Belly aerial', [(0, 7.75, -2.0), (0, 7.85, -2.35), (0, 8.0, -2.35), (0, 7.98, -2.0)], .05, tone='frame')
    j.slab('Back aerial', [(0, 6.4, 2.0), (0, 6.6, 2.42), (0, 7.05, 2.42), (0, 7.3, 2.0)], .09, tone='frame')
    j.decal('Insignia wing', 'Wing ', (-16.2, 13.7, 6), (0, 0, -1), (0, -1, 0), insignia(.60, (.17, .18, .20), (.50, .52, .54)))
    j.decal('Insignia wing', 'Wing ', (16.2, 13.6, -6), (0, 0, 1), (0, -1, 0), insignia(.60, (.17, .18, .20), (.50, .52, .54)))
    j.finish(out / 'kc130', '../create_kc130.py')


if __name__ == '__main__':
    folder, _ = output_folder(['kc130'])
    build(folder)

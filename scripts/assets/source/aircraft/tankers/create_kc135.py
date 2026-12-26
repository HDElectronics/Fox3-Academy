"""Original KC-135R exterior for Fox3, recognition-level shape only; the same file is the KC-135 MPRS.
blender --background --threads 2 --python create_kc135.py -- --out REVIEW [--only kc135]

What the silhouette has to say: a narrow tube with a dark nose, a low wing swept 35 degrees with four fat fan nacelles
well ahead of it, a tall fin with its long aerial pointing forward, and under the tail the operator's bulge and the
boom with its V of two vanes. The player looks up at it from behind, so belly and tail carry the detail.
Moving nodes, driven by src/render/flightOps/tanker.ts: `boom` (its rest direction and length are its axis and travel),
`boom.inner` slides along it, `pods.mprs` is shown on the MPRS only, `hose.port` marks where the hose leaves the pod.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tankerkit import Tanker, on_axis, sec  # noqa: E402
from jetkit import bar, blobs, digits, insignia, mix, output_folder, smooth  # noqa: E402

LENGTH, SPAN = 41.15, 39.88
REFERENCES = [
    {'url': 'https://commons.wikimedia.org/wiki/File:Boeing_KC-135A_Stratotanker_3-view_line_drawing.png', 'use': 'US Air Force drawing (public domain): side, plan and front outline, boom and engine stations; read off by eye, not traced'},
    {'url': 'https://commons.wikimedia.org/wiki/File:Boeing_KC-135_Stratotanker_line_drawing_-_USAF_medium_res.png', 'use': 'US Air Force drawing (public domain): taller fin with its forward aerial'},
    {'url': 'https://commons.wikimedia.org/wiki/File:An_air-to-air_rear_view_of_a_KC-135A_Stratotanker_aircraft_with_the_Advanced_Aerial_Refueling_Boom_extended_-_DPLA_-_f5bca1b7b381b0ce182e40e8adda050a.jpeg', 'use': 'US Air Force photo (public domain): the belly, tail and boom from behind and below; look only'},
    {'url': 'https://www.twz.com/air/kc-135-refueling-pods-have-been-converted-into-flying-communication-nodes', 'use': 'published US Air Force photos: paint, fan nacelles, MPRS pod shape and place under the wing; look only'},
]
CAVEATS = [
    'Original artist approximation for a game tutorial; outlines are read off public three-view drawings and photos and fitted to 41.15 m without the boom and 39.88 m span.',
    'KC-135R look: the nacelles are drawn by eye from photos, the drawings show older engines. The fin height is between the drawings and the photos.',
    'The wing pods are the MPRS fit: the app hides them for the boom KC-135. They hang where the trainer puts the hose, 17 m from the centreline.',
    'The boom is authored stowed and shows position only. Director light strips on the belly are painted, not working lights.',
    'Overall grey paint and markings are generic, not a real unit. Panel lines and stains are illustrative.',
]
BRONZE = (1.9, 1.35, .85)
BOOM = (0, 33.2, -.90)
TIP = (0, 41.45, .90)
POD = (17.0, 27.4, -.62)   # tail end of the pod: here the hose leaves


def tones(kind, p, n):
    x, y, z = p
    c = (1, 1, 1)
    if kind == 'skin':
        # Radome, then wear: a slightly darker spine, streaks behind the wheel wells and round the boom.
        if y < 1.62 and abs(x) < 1.2:
            return (.17, .175, .185)
        c = mix(c, (.88, .89, .91), .6 * smooth(.3, .9, n[2]))
        if n[2] < -.2 and abs(x) < 2.3:
            c = mix(c, (.74, .73, .71), .55 * smooth(20.5, 22, y) * smooth(33, 25, y) * (.6 + .4 * blobs((x * 5, y * .3, 0), 1.7, 1.0)))
            c = mix(c, (1.10, 1.10, 1.09), .5 * smooth(13, 9, y))
    elif kind == 'light':
        c = (1.55, 1.55, 1.52)
    k = 1 + .035 * blobs(p, 4.4, 1.9) + .02 * blobs(p, 1.2, .6)
    return tuple(v * k for v in c)


def nacelle(j, word, s, x, y, z):
    """Fan nacelle: short fat cowl, dark fan ring, bronze core and plug."""
    x *= s
    cowl = [(0, .93, 0), (.12, 1.03, 0), (.6, 1.14, .01), (1.8, 1.15, .03), (2.9, 1.02, .06), (3.75, .84, .10)]
    j.intake('Nacelle ' + word, [sec(y + d, r * .98, z + up - r * .96, z + up + r, x=x) for d, r, up in cowl], lip=.09, depth=.95, seg=20, steps=1, back=False)
    j.spinner('Fan hub ' + word, x, y + .45, z, .26, .5, 'gear', (.62, .62, .62), seg=9)
    j.tunnel('Fan exit ' + word, x, y + 3.75, z + .10, .84, .79, .5, seg=20)
    j.loft('Core ' + word, on_axis([(y + 3.0, .66), (y + 3.9, .60), (y + 4.75, .43)], x, z + .10), 'metal', BRONZE, steps=1, seg=16, front=False, back=False)
    j.disc('Core exit ' + word, (x, y + 4.76, z + .10), .38, 1)
    j.spinner('Plug ' + word, x, y + 5.5, z + .10, .30, -.95, 'metal', BRONZE, seg=10)


def build(out):
    j = Tanker('kc135', 'KC-135 tanker', LENGTH, SPAN, (.255, .275, .288), tones, REFERENCES, CAVEATS)
    S = 1.055   # the drawing's height scale against its length scale

    def st(y, w, zb, zt, zm=None, **kw):
        return sec(y, w, zb * S, zt * S, None if zm is None else zm * S, **kw)
    j.body('Fuselage', [
        st(0, .03, -.47, -.43), st(.10, .24, -.70, -.20, -.45), st(.30, .42, -.84, -.02, -.44), st(.7, .60, -1.03, .20, -.40), st(1.15, .80, -1.26, .38, -.35), st(1.60, .97, -1.44, .53, -.30),
        st(1.62, .98, -1.45, .54, -.30), st(2.05, 1.12, -1.60, .99, -.20), st(2.5, 1.26, -1.71, 1.23, -.12), st(3.1, 1.42, -1.83, 1.44, -.05), st(4.4, 1.67, -1.99, 1.75, .03),
        st(6.6, 1.83, -2.08, 1.95, .05), st(12.0, 1.83, -2.08, 1.96, .05), st(19, 1.83, -2.08, 1.95, .05), st(24, 1.83, -2.06, 1.94, .05), st(26, 1.83, -1.95, 1.94, .06),
        st(27.6, 1.82, -1.68, 1.94, .10), st(29.4, 1.79, -1.30, 1.94, .18), st(31, 1.70, -.98, 1.93, .30), st(32.6, 1.52, -.72, 1.90, .42), st(34.2, 1.20, -.45, 1.87, .55), st(35.8, .84, -.16, 1.83, .70), st(37.2, .52, .12, 1.80, .85),
        st(38.4, .27, .36, 1.74, .98), st(39.15, .09, .62, 1.55, 1.05)], seg=28)
    # Operator's bulge under the tail, ending where the boom hangs.
    j.loft('Boom bulge', [st(27.0, .10, -1.86, -1.70), st(27.7, .62, -1.86, -1.2), st(28.8, .86, -1.80, -1.0), st(30.0, .88, -1.64, -.8), st(31.2, .80, -1.36, -.5), st(32.0, .64, -1.12, -.3), st(32.9, .44, -1.06, -.2), st(33.35, .33, -1.02, -.25), st(34.4, .10, -.72, -.3)], steps=1, seg=16)
    j.loft('Wing box', [sec(10.6, .5, -2.1, -1.3), sec(12.6, 1.75, -2.21, -.6), sec(15, 2.12, -2.25, -.4, up=.8, dn=.78), sec(19.5, 2.16, -2.25, -.4, up=.8, dn=.78), sec(21.8, 2.0, -2.23, -.5, up=.85, dn=.85), sec(23.8, 1.5, -2.17, -.9), sec(25.6, .5, -2.06, -1.3)], steps=1, seg=16)
    wing = [(1.0, 11.0, 21.25, -1.02, .60), (1.83, 11.65, 21.05, -.94, .56), (2.7, 12.33, 20.66, -.86, .50), (3.5, 12.96, 20.62, -.79, .45), (8.28, 16.73, 22.97, -.40, .30), (14.05, 21.27, 25.80, .10, .19), (19.4, 25.49, 28.42, .60, .09), (19.94, 26.15, 28.60, .65, .03)]
    fin = [(1.55, 30.6, 38.5, 0, .10), (1.95, 31.2, 38.5, 0, .22), (2.45, 32.2, 38.58, 0, .24), (3.3, 33.35, 38.73, 0, .24), (4.4, 34.28, 38.95, 0, .22), (8.55, 37.32, 39.82, 0, .12), (8.95, 37.55, 39.88, 0, .09)]
    j.foil('Fin', fin, 1, upright=True, gap=2.4)
    j.tube('Fin aerial', [(0, 38.0, 8.93), (0, 36.9, 8.97), (0, 35.35, 8.97)], .075, seg=8, end=.03)
    j.drape('Fin', 'Rudder', [(5, 36.55, 2.1), (5, 38.45, 7.75), (5, 39.6, 7.75)], (-1, 0, 0), .05, .012, every=1.5)
    j.drape('Fin', 'Rudder', [(-5, 36.55, 2.1), (-5, 38.45, 7.75), (-5, 39.6, 7.75)], (1, 0, 0), .05, .012, every=1.5)
    for s, word in ((-1, 'port'), (1, 'starboard')):
        j.foil('Wing ' + word, wing, s, gap=2.4)
        j.foil('Tailplane ' + word, [(.15, 33.85, 38.95, .82, .20), (1.1, 34.6, 39.35, .93, .18), (5.75, 38.42, 41.02, 1.43, .07), (6.05, 38.85, 41.15, 1.46, .03)], s, gap=2.4)
        nacelle(j, 'inner ' + word, s, 8.28, 13.0, -1.60)
        nacelle(j, 'outer ' + word, s, 14.05, 17.6, -1.02)
        j.pylon('Pylon inner ' + word, 8.28, (-.75, 14.3, 18.9), (-.42, 16.0, 19.6), .13, s)
        j.pylon('Pylon outer ' + word, 14.05, (-.18, 18.9, 23.2), (.08, 20.5, 23.9), .12, s)
        # Spar joints on both faces, then the trailing edge: flaps and aileron as joints, track fairings as small pods.
        for z, look in ((-6, (0, 0, 1)), (6, (0, 0, -1))):
            j.drape('Wing', f'Spar {word} {z}', [(s * 2.6, 13.9, z), (s * 19.2, 25.95, z)], look, .04, .012, every=2.4)
        for look, z in (((0, 0, 1), -6), ((0, 0, -1), 6)):
            j.drape('Wing', f'Flap line {word} {z}', [(s * 2.75, 19.0, z), (s * 3.5, 19.15, z), (s * 8.7, 21.75, z), (s * 13.4, 24.25, z), (s * 17.9, 26.75, z), (s * 18.4, 27.9, z)], look, .05, .012, every=1.9)
            for x, y0, y1 in ((3.5, 19.1, 20.6), (7.2, 21.0, 22.4), (9.2, 22.0, 23.35), (13.2, 24.15, 25.35)):
                j.drape('Wing', f'Flap end {word} {x} {z}', [(s * x, y0, z), (s * x, y1, z)], look, .05, .012, every=2)
        for x, y, z in ((5.0, 20.7, -.98), (10.9, 23.7, -.40), (12.6, 24.5, -.23)):
            j.loft(f'Track {word} {x}', [sec(y - .9, .03, z - .02, z + .10, x=s * x), sec(y - .1, .11, z - .15, z + .12, x=s * x), sec(y + .95, .02, z + .05, z + .12, x=s * x)], tone='frame', steps=1, seg=6)
        j.decal('Insignia side', 'Fuselage', (s * 5, 24.2, .35), (-s, 0, 0), (0, 0, 1), insignia(.52, (.10, .11, .12), (.36, .38, .40)), .03)
        j.decal('Number', 'Fin', (s * 5, 36.9, 5.1), (-s, 0, 0), (0, 0, 1), digits('135', .55, (.05, .055, .06)))
        # Flight deck: windscreen panes, side panes and the two eyebrow windows.
        for k, q in enumerate(([(1.68, .06), (2.02, .06), (2.36, .48), (2.13, .78)], [(2.10, .02), (2.52, .01), (2.70, .52), (2.44, .52)], [(2.58, .01), (3.05, .06), (3.05, .56), (2.76, .54)], [(2.20, .84), (2.52, .60), (2.72, .60), (2.62, .95)])):
            j.patch(f'Pane {k} {word}', [(y, z * .95 + .42) for y, z in q], s)
        j.line('Cargo door ' + word, [(7.45, -.32), (7.45, 1.62), (10.4, 1.62), (10.4, -.32), (7.45, -.32)], s) if s < 0 else None
        j.patch('Exit ' + word, [(15.55, .45), (15.55, .78), (15.82, .78), (15.82, .45)], s, n=(1, 1))
        # Wheel wells and director light strips on the belly; the strips are paint.
        j.patch('Light strip ' + word, [(6.3, s * .50), (6.3, s * .82), (11.2, s * .82), (11.2, s * .50)], 'belly', 'gear', (.045, .05, .055), (4, 1), .016)
        for k in range(9):
            y = 6.55 + k * .52
            j.patch(f'Light {k} {word}', [(y, s * .56), (y, s * .76), (y + .30, s * .76), (y + .30, s * .56)], 'belly', 'gear', (.24, .25, .24) if k != 4 else (.36, .37, .35), (1, 1), .022)
    j.patch('Windscreen', [(1.80, -.34), (1.80, .34), (2.12, .30), (2.12, -.30)], 'top', n=(2, 5))
    for y in (6.0, 24.6, 28.0, 31.2):
        j.frame(y)
    j.line('Nose gear door', [(4.6, 0), (4.6, .42), (6.0, .42), (6.0, 0)], 'belly')
    j.line('Nose gear door port', [(4.6, 0), (4.6, -.42), (6.0, -.42), (6.0, 0)], 'belly')
    j.drape('Wing box', 'Main gear doors', [(-1.75, 17.2, -6), (-1.75, 21.0, -6), (1.75, 21.0, -6), (1.75, 17.2, -6), (-1.75, 17.2, -6)], (0, 0, 1), .05, .022, every=.3)
    j.drape('Wing box', 'Main gear doors', [(0, 17.2, -6), (0, 21.0, -6)], (0, 0, 1), .05, .014, every=1)
    # The operator's window looks aft and down from the back of the bulge.
    for x0, x1 in ((-.27, .27), (-.60, -.33), (.33, .60)):
        j.cast(f'Operator window {x0}', 'Boom bulge', [(x0, 30.45, -9), (x1, 30.45, -9), (x1 * .9, 31.25, -9), (x0 * .9, 31.25, -9)], (0, 0, 1), n=(3, 3), lift=.03)
    j.decal('Insignia wing', 'Wing', (-16.2, 25.0, 6), (0, 0, -1), (0, -1, 0), insignia(.62, (.10, .11, .12), (.36, .38, .40)))
    j.decal('Insignia wing', 'Wing', (11.3, 21.3, -6), (0, 0, 1), (0, -1, 0), insignia(.62, (.10, .11, .12), (.36, .38, .40)))

    # The boom: outer tube with two vanes, inner tube with the nozzle. Authored stowed along the tail.
    a, b = BOOM, TIP
    length = sum((q - p) ** 2 for p, q in zip(a, b)) ** .5
    d = [(q - p) / length for p, q in zip(a, b)]
    along = lambda t, up=0.0, x=0.0: (a[0] + x, a[1] + d[1] * t - d[2] * up, a[2] + d[2] * t + d[1] * up)
    j.pivot('boom', 'boom', a, tuple(d), length)
    j.pivot('boom.inner', 'boom.inner', a, tuple(d), 0, on='boom')
    j.tube('Boom root', [along(-.35), along(.55)], .34, tone='light', seg=16, pivot='boom')
    j.tube('Boom tube', [along(.4), along(6.9), along(7.15)], .235, tone='light', seg=20, pivot='boom', end=.20)
    j.tube('Boom collar', [along(6.15), along(7.0)], .275, tone='frame', seg=20, pivot='boom')
    for s, word in ((-1, 'port'), (1, 'starboard')):
        r = [(.17, .15, 6.02, 6.98, .055), (1.25, 1.12, 6.32, 7.08, .035), (1.40, 1.25, 6.45, 7.10, .015)]
        verts = []
        # Vane: a small tapered blade raised about 42 degrees.
        for x, up, t0, t1, h in r:
            nx, nu = -.67 * h * s, .74 * h
            verts += [along(t0, up, s * x), along(t0 + (t1 - t0) * .3, up + nu, s * x + nx), along(t1, up, s * x), along(t0 + (t1 - t0) * .3, up - nu, s * x - nx)]
        faces = [(i * 4 + k, i * 4 + (k + 1) % 4, (i + 1) * 4 + (k + 1) % 4, (i + 1) * 4 + k) for i in range(2) for k in range(4)] + [(0, 1, 2, 3), (8, 9, 10, 11)]
        j.mesh('Boom vane ' + word, verts, faces, 'paint', (.34, .35, .37), pivot='boom')
    j.tube('Boom inner', [along(.6), along(length - .75)], .125, 'gear', (.62, .63, .62), seg=16, pivot='boom.inner')
    j.tube('Boom nozzle', [along(length - .8), along(length - .5), along(length - .12), along(length)], .155, 'gear', (.09, .09, .10), seg=14, pivot='boom.inner', end=.09)

    # MPRS pods.
    j.pivot('pods.mprs', 'pods', (0, POD[1], POD[2]), (0, 0, 1), 0)
    x0, y1, z0 = POD
    for s, word in ((-1, 'port'), (1, 'starboard')):
        x = s * x0
        j.pivot('hose.' + word, 'hose', (x, y1, z0), (0, 0, 1), 0)
        j.loft('Pod ' + word, on_axis([(y1 - 5.35, .02), (y1 - 4.95, .22), (y1 - 4.0, .46), (y1 - 3.3, .52), (y1 - 1.0, .52), (y1 - .35, .49), (y1, .44)], x, z0), steps=1, seg=14, back=False, pivot='pods.mprs')
        j.tunnel('Pod end ' + word, x, y1, z0, .44, .38, .9, 'frame', 14, 'pods.mprs')
        j.pylon('Pod pylon ' + word, x0, (z0 + .35, y1 - 4.1, y1 - .5), (.40, y1 - 3.5, y1 - .7), .11, s, pivot='pods.mprs')
        for y in (y1 - 3.3, y1 - 1.35):
            j.band(f'Pod band {word} {y}', x, z0, [(y - .035, .528), (y + .035, .528)], (.05, .05, .055), 14, 'pods.mprs')
        for k in (0, 1):
            j.slab(f'Pod turbine {word} {k}', [(x + (.30 if k else -.30), y1 - 5.18, z0), (x, y1 - 5.18, z0 + .05), (x + (-.30 if k else .30), y1 - 5.14, z0), (x, y1 - 5.14, z0 - .05)] if k else [(x, y1 - 5.18, z0 + .30), (x + .05, y1 - 5.18, z0), (x, y1 - 5.14, z0 - .30), (x - .05, y1 - 5.14, z0)], .02, 'gear', (.25, .25, .26), 'pods.mprs', (0, 1, 0))
    j.finish(out / 'kc135', '../create_kc135.py')


if __name__ == '__main__':
    folder, _ = output_folder(['kc135'])
    build(folder)

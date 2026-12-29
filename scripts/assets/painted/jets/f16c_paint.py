"""Paint for f16c.py: three greys, joints, fasteners, wear and invented markings."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
import numpy as np
from paint import Canvas, fbm, noise, smooth, hexc, text, star_bar, save_model
from PIL import Image, ImageDraw
ID, src, out = sys.argv[1:4]; S = int(sys.argv[4]); t0 = time.time()
c = Canvas(src, S); x, y, z = c.P.T; ax = np.abs(x); nx, ny, nz = c.N.T; rng = np.random.default_rng(3)
skin = c.on(mat='skin'); fus = c.on('Fuselage'); spine = c.on('Fin root'); inl = c.on('Intake') & skin; wing = c.on('Wing '); tail = c.on('Tailplane'); fin = c.on('Fin '); shelf = c.on('Shelf'); vent = c.on('Ventral'); up = nz > 0
body = fus | inl | spine | shelf

# ---- greys
DARK, MID, LIGHT = hexc('#5a6166'), hexc('#7e8487'), hexc('#969b9e')
edge = c.field(lambda P: fbm(P, 1.6, 3, 1)) - .5
top = smooth(.10, .55, nz + .5 * edge)
c.col[:] = LIGHT
side = smooth(-.62, -.28, nz + .35 * edge); c.col += (MID - c.col) * side[:, None]
# Dark back: behind the cockpit to the fin, and the wings on top; the nose, fin and tail stay medium.
back = top * smooth(5.0, 5.9, y + .9 * ax + 1.3 * edge) * smooth(13.4, 12.3, y + .8 * edge) * (fus | wing | spine | shelf | c.on('Gun'))
back = np.maximum(back, top * (c.on('Tip rail', 'Warning')) * 1.0); back = np.where(wing & up, smooth(-.1, .1, nz), back)
c.col += (DARK - c.col) * back[:, None]
under = (wing | tail) & ~up; c.col[under] = LIGHT
c.col[tail & up] = MID; c.col[fin] = MID; c.col[vent] = MID
# Anti-glare panel ahead of the canopy, radome in its own duller grey.
glare = fus * smooth(.30, .24, ax - .03 * (y - 1.8)) * smooth(1.80, 1.86, y) * smooth(3.3, 3.2, y) * smooth(.3, .6, nz); c.col += (hexc('#4d5357') - c.col) * glare[:, None]
rad = fus & (y < 1.76); c.col[rad] = hexc('#6d7173')

# ---- every panel its own shade and gloss: cells between the joints
TOPV = dict(turn=np.pi, flip=True)
def cells(m, *cuts, amount=.05, seed=0):
    k = np.zeros(m.sum(), 'i8')
    for v, at in cuts: k = k * 41 + np.searchsorted(np.sort(at), v[m])
    r = np.random.default_rng(seed).random(4099)[k * 7919 % 4099]; c.col[m] *= (1 + amount * (r - .5) * 2)[:, None]; c.rough[m] += (np.random.default_rng(seed + 9).random(4099)[k * 7919 % 4099] - .5) * .14
FR = [1.76, 2.62, 3.62, 4.72, 5.72, 6.62, 7.42, 8.22, 9.12, 10.02, 10.92, 11.72, 12.62, 13.42]
ZS = [-.28, .02, .30, .56]; WS = [1.55, 2.05, 2.62, 3.20, 3.82, 4.30]; chord = lambda q: (y - (10.42 - (4.57 - ax) * .839)) / np.maximum(.3, 11.545 - (10.42 - (4.57 - ax) * .839))
u = chord(ax); WU = [.155, .30, .46, .62, .775]
cells(fus, (y, FR), (np.where(nz > .55, ax, z + 9), [.24, *[9 + q for q in ZS]]), (x, [0]), amount=.05, seed=1)
cells(inl, (y, [5.0, 5.9, 6.9, 7.9, 9.0, 10.1, 11.2]), (nz, [-.6, 0]), (x, [0]), amount=.05, seed=2)
cells(wing, (ax, WS), (u, WU), (nz, [0]), (x, [0]), amount=.055, seed=3)
cells(tail, (ax, [1.35, 1.95, 2.5]), (y, [12.9, 13.6, 14.2]), (nz, [0]), (x, [0]), amount=.045, seed=4)
cells(fin, (z, [1.55, 2.2, 2.85, 3.18]), (y - .97 * z, [10.2, 10.9, 11.6]), (nx, [0]), amount=.045, seed=5)

# ---- joints and fasteners
F = lambda y0, **k: c.frame(fus | (c.on('Gun') & False), y0, **k)
for y0 in FR: F(y0, depth=1.0 if y0 in (1.76, 5.72, 9.12, 11.72) else .8, rivets=.028)
for y0 in (2.18, 3.12, 4.2, 5.25, 6.2, 7.0, 7.82, 8.65, 9.58, 10.48, 11.3, 12.2, 13.0): c.frame(fus, y0, depth=.0, rivets=.030, offset=.008)
for y0 in (5.0, 5.9, 6.9, 7.9, 9.0, 10.1, 11.2): c.frame(inl, y0, depth=.85, rivets=.030)
c.frame(inl, 4.47, depth=.9, rivets=.026)
c.frame(spine, 11.3, depth=.8); c.frame(spine, 12.6, depth=.8); c.frame(spine, 13.7, depth=.9)
for s in (-1, 1):
    m = fus & (x * s > 0) & (np.abs(nx) > .25); b = fus & (x * s > 0) & (nz > .35); lo = (fus | inl) & (x * s > 0) & (nz < -.4)
    c.seg(m, (1, 2), [(1.76, .10), (3.62, .08), (4.72, .02)], rivets=.03); c.seg(m, (1, 2), [(1.76, .36), (2.62, .42)], rivets=.03)
    c.seg(m, (1, 2), [(5.72, .56), (7.42, .56), (9.12, .53), (10.92, .48), (12.62, .40), (13.6, .36)], rivets=.03)
    c.seg(b, (1, 0), [(6.4, s * .24), (8.2, s * .245), (9.4, s * .24)], rivets=.028); c.seg(b, (1, 0), [(9.4, s * .30), (11.6, s * .29), (13.4, s * .26)], rivets=.03)
    c.seg(b, (1, 0), [(6.62, s * .78), (8.22, s * .92), (10.02, s * .93), (11.72, s * .78)], rivets=.03)
    # doors along the sides: electronics bays, gun bay, vents, engine
    for a0, z0, a1, z1 in ((1.92, .13, 2.50, .34), (2.74, .12, 3.5, .36), (2.0, -.20, 2.5, .05), (2.7, -.22, 3.52, .05), (3.8, -.16, 4.5, .02), (12.0, .26, 12.5, .36), (12.75, .24, 13.3, .36)): c.panel(m, (1, 2), a0, z0, a1, z1, tone=rng.uniform(-.05, .05))
    for a0, x0, a1, x1 in ((6.75, .34, 7.3, .70), (7.55, .40, 8.1, .84), (8.35, .42, 9.0, .86), (9.3, .42, 9.9, .84), (10.15, .40, 10.8, .78), (11.0, .36, 11.6, .66), (11.85, .30, 12.5, .52)): c.panel(b, (1, 0), a0, min(s * x0, s * x1), a1, max(s * x0, s * x1), tone=rng.uniform(-.06, .04))
    # Main wheel doors, saw-toothed joint, belly doors
    c.panel(lo, (1, 0), 7.55, min(s * .03, s * .50), 9.55, max(s * .03, s * .50), r=.05, screws=0, depth=1.25); c.seg(lo, (1, 0), [(7.6, s * .26), (9.5, s * .26)], depth=.6, rivets=.03)
    for a0, x0, a1, x1 in ((9.8, .08, 10.5, .36), (10.7, .05, 11.4, .30), (11.6, .05, 12.3, .30), (6.6, .10, 7.3, .40)): c.panel(lo, (1, 0), a0, min(s * x0, s * x1), a1, max(s * x0, s * x1), tone=rng.uniform(-.05, .05))
    si = inl & (x * s > 0) & (np.abs(nx) > .5)
    for a0, z0, a1, z1 in ((5.1, -.92, 5.7, -.62), (6.05, -.90, 6.7, -.55), (7.1, -.86, 7.7, -.55), (8.1, -.80, 8.8, -.52), (9.3, -.68, 9.9, -.45)): c.panel(si, (1, 2), a0, z0, a1, z1, tone=rng.uniform(-.05, .05))
    c.seg(si, (1, 2), [(4.5, -.44), (9.8, -.40)], rivets=.03)
    # ---- wing: leading edge flap, flaperon, spars, ribs
    lead = lambda q: 10.42 - (4.57 - q) * .839; at = lambda q, k: (s * q, lead(q) + (11.545 - lead(q)) * k)
    for m2, nose in ((wing & (x * s > 0) & up, 1), (wing & (x * s > 0) & ~up, 0)):
        c.seg(m2, (0, 1), [at(1.25, .150), at(4.55, .20)], depth=1.35, rivets=.028); c.seg(m2, (0, 1), [at(1.25, .775), at(3.98, .755)], depth=1.5, rivets=.03); c.seg(m2, (0, 1), [at(3.98, .755), at(3.98, 1.0)], depth=1.5)
        for k0, k1 in ((.30, .33), (.46, .47), (.62, .61)): c.seg(m2, (0, 1), [at(1.25, k0), at(4.52, k1)], depth=.75, rivets=.026)
        for q in WS: c.seg(m2, (0, 1), [at(q, .16), at(q, .77)], depth=.8, rivets=.026)
        for q in (1.38, 1.80, 2.33, 2.90, 3.50, 4.06): c.rows(m2, (0, 1), [at(q, .17), at(q, .76)], .028)
        for q in (1.7, 2.4, 3.1, 3.7): c.rows(m2, (0, 1), [at(q, .80), at(q, .985)], .03)
        for k in (.225, .385, .54, .695): c.rows(m2, (0, 1), [at(1.28, k), at(4.5, k)], .030, strength=.8)
        for q, k, w, h in ((1.8, .38, .17, .11), (2.35, .54, .15, .10), (2.9, .39, .13, .09), (3.5, .53, .12, .07)): a = at(q, k); c.panel(m2, (0, 1), a[0] - w, a[1] - h, a[0] + w, a[1] + h, r=.05, screws=.036, tone=rng.uniform(-.05, .05))
    # tail
    for m2 in (tail & (x * s > 0) & up, tail & (x * s > 0) & ~up):
        T = lambda q, k: (s * q, (12.13 + (q - .97) * .83) + (14.57 - (12.13 + (q - .97) * .83)) * k)
        for k in (.10, .34, .62, .86): c.seg(m2, (0, 1), [T(.9, k), T(2.72, k)], depth=.8, rivets=.03)
        for q in (1.35, 1.95, 2.5): c.seg(m2, (0, 1), [T(q, .10), T(q, 1)], depth=.75, rivets=.03)
        for q in (1.12, 1.65, 2.2): c.rows(m2, (0, 1), [T(q, .12), T(q, .98)], .030)
    f = fin & (nx * s > 0); FL = lambda h: 10.80 + (h - 1.02) * 1.063; FT = lambda h: 13.99 + (h - 1.02) * .232; at2 = lambda h, k: (FL(h) + (FT(h) - FL(h)) * k, h)
    c.seg(f, (1, 2), [at2(1.10, .775), at2(3.16, .70)], depth=1.5, rivets=.03); c.seg(f, (1, 2), [at2(3.16, .70), at2(3.16, 1)], depth=1.4); c.seg(f, (1, 2), [at2(1.0, .09), at2(3.38, .16)], depth=.8, rivets=.03)
    for h in (1.55, 2.2, 2.85, 3.18): c.seg(f, (1, 2), [at2(h, .03), at2(h, .74)], depth=.8, rivets=.028)
    for k in (.27, .45, .62): c.seg(f, (1, 2), [at2(1.0, k), at2(3.15, k)], depth=.6, rivets=.028)
    for h in (1.28, 1.88, 2.52): c.rows(f, (1, 2), [at2(h, .05), at2(h, .74)], .03)
    c.seg(vent & (x * s > 0), (1, 2), [(11.3, -.62), (12.65, -.62)], depth=.7, rivets=.03)
    sh = shelf & (x * s > 0)
    c.seg(sh & (np.abs(nz) > .5), (1, 0), [(12.95, s * .52), (12.95, s * .95)], depth=1.4, rivets=.028); c.seg(sh & (np.abs(nx) > .5), (1, 2), [(12.95, .05), (14.6, .035)], depth=1.8)
    c.rows(sh & (np.abs(nz) > .5), (1, 0), [(13.0, s * .60), (14.4, s * .64)], .03); c.rows(sh & (np.abs(nz) > .5), (1, 0), [(13.0, s * .88), (14.4, s * .84)], .03)
c.panel(inl & (nz < -.4), (1, 0), 5.25, -.23, 6.45, .23, r=.05, screws=0, depth=1.2); c.panel(fus & (nz > .5), (1, 0), 1.95, -.17, 2.55, .17, screws=.045)

# ---- wear: grime in the joints, streaks along the airflow, chipped edges, stains
c.line = np.clip(c.line, 0, 1.3); fine = c.field(lambda P: fbm(P, 9, 4, 3)); big = c.field(lambda P: fbm(P, 2.2, 4, 4)); grain = c.field(lambda P: noise(P, 60, 6), 1)
streak = c.field(lambda P: fbm(P, (26, 1.3, 26), 3, 7)); dirt = c.soft(c.line, .018); wide = c.soft(c.line, .06)
c.col *= (1 - .34 * np.clip(dirt * 1.5, 0, 1) * smooth(.30, .70, fine))[:, None]
c.col *= (1 - .13 * np.clip(wide * 2.2, 0, 1) * smooth(.35, .75, big))[:, None]
flow = np.zeros(c.n, 'f4')
for y0 in FR: d = y - y0; flow = np.maximum(flow, np.where(fus & (d > 0), np.exp(-d / .28), 0))
for k in (.15, .775): d = (u - k) * (11.545 - (10.42 - (4.57 - ax) * .839)); flow = np.maximum(flow, np.where(wing & (d > 0), np.exp(-d / .20), 0))
c.col *= (1 - .22 * flow * smooth(.50, .78, streak))[:, None]
c.col *= (1 + .085 * (big - .5) * 2 + .05 * (streak - .5) * 2 + .03 * (grain - .5))[:, None]
c.col += ((c.col.mean(1, keepdims=True) * 1.10) - c.col) * (.35 * smooth(.45, .75, big))[:, None]          # sun-bleached patches lose their blue
under_s = smooth(-.2, -.8, nz) * (fus | inl); oil = smooth(.58, .82, streak) * under_s * smooth(7.0, 9.5, y); c.col *= (1 - .34 * oil)[:, None]; c.rough -= .10 * oil
soot = smooth(12.9, 14.2, y) * (fus | spine | shelf) * smooth(.35, .7, fine); c.col *= (1 - .24 * soot)[:, None]
gun = smooth(-.55, -.75, x) * smooth(6.35, 6.6, y) * np.exp(-np.maximum(0, y - 6.5) / .55) * smooth(.05, .22, z) * smooth(.62, .40, z) * (x < 0) * fus; c.col *= (1 - .55 * gun * (.5 + .5 * streak))[:, None]
# Bare metal where hands, boots and the airstream rub: leading edges, fasteners, door rims.
lead_edge = np.where(wing, smooth(.018, .004, u), 0); lead_edge = np.maximum(lead_edge, np.where(inl, smooth(4.40, 4.28, y + .17 * (z + .47) / .56), 0)); lead_edge = np.maximum(lead_edge, np.where(fin, smooth(.03, .0, y - (10.80 + (z - 1.02) * 1.063)), 0)); lead_edge = np.maximum(lead_edge, np.where(tail, smooth(.03, 0, y - (12.13 + (ax - .97) * .83)), 0))
chip = np.clip(lead_edge * smooth(.55, .66, fine) + c.wear * smooth(.60, .74, big) * .75 + (c.soft(c.line, .008) > .30) * smooth(.66, .74, c.field(lambda P: fbm(P, 22, 3, 12))) * .8, 0, 1) * skin
c.col += (hexc('#a4a6a5') - c.col) * (chip * .75)[:, None]; c.metal = np.maximum(c.metal, chip * .75); c.rough = np.where(chip > .3, .38, c.rough)
scuff = back * smooth(.60, .80, c.field(lambda P: fbm(P, 14, 4, 15))) * smooth(2.6, 1.0, ax) * smooth(6.2, 7.0, y) * smooth(11.5, 10.5, y); c.col += (MID * 1.06 - c.col) * (scuff * .30)[:, None]     # boot traffic on the wing roots
# Touch-up paint: a few squares that do not quite match.
for k in range(16):
    s = rng.choice([-1, 1]); a = (rng.uniform(6.8, 11.2), s * rng.uniform(.35, .85)); h = rng.uniform(.05, .16, 2); c.panel(fus & (nz > .4) & (x * s > 0), (1, 0), a[0] - h[0], a[1] - h[1] * .7, a[0] + h[0], a[1] + h[1] * .7, r=.02, screws=0, depth=0, tone=rng.choice([-.11, .10, .14]))

# ---- markings (all invented)
ink = hexc('#454b50'); pale = hexc('#a9aeb1')
for s in (-1, 1):
    fl = s < 0; f = fin & (nx * s > 0)
    im, r = text('FX', 400, spacing=40); c.stamp(f, (1, 2), (12.95, 2.22), (.62 * r, .62), im, ink, .9, flip=not fl)
    im, r = text('AF', 90); c.stamp(f, (1, 2), (12.46 if fl else 13.66, 1.72), (.15 * r, .15), im, ink, .85, flip=not fl); im, r = text('26 003', 160, spacing=14); c.stamp(f, (1, 2), (13.14 if fl else 12.98, 1.74), (.22 * r, .22), im, ink, .85, flip=not fl)
    c.col[f & (z > 3.20)] = c.col[f & (z > 3.20)] * .4 + ink * .6
    m = fus & (x * s > 0) & (np.abs(nx) > .3); star = star_bar(); c.stamp(m, (1, 2), (12.18, .16 + .16), (.86, .43), star, alpha=.0, flip=not fl)
    c.stamp((inl) & (x * s > 0) & (np.abs(nx) > .5), (1, 2), (7.35, -.62), (.80, .40), star, alpha=.92, flip=not fl)
    sill = fus & (x * s > 0) & (np.abs(nx) > .3)
    im, r = text('RESCUE', 120, spacing=6); c.stamp(sill, (1, 2), (3.55, .50), (.055 * r, .055), im, pale, .9, flip=not fl)
    ar = Image.new('L', (400, 120), 0); d = ImageDraw.Draw(ar); d.polygon([(0, 35), (270, 35), (270, 0), (399, 60), (270, 119), (270, 85), (0, 85)], fill=255); c.stamp(sill, (1, 2), (3.88, .50), (.24, .07), ar, pale, .9, flip=fl)
    tr = Image.new('RGBA', (300, 270), (0, 0, 0, 0)); d = ImageDraw.Draw(tr); d.polygon([(150, 4), (296, 266), (4, 266)], fill=(170, 172, 172, 255)); d.polygon([(150, 34), (270, 250), (30, 250)], fill=(120, 60, 52, 255)); d.polygon([(150, 80), (236, 234), (64, 234)], fill=(170, 172, 172, 255)); c.stamp(sill, (1, 2), (4.30, .52), (.13, .117), tr, alpha=.9, flip=fl)
    im, r = text('MAJ V. REYES' if fl else 'SSGT K. OSEI', 110, spacing=6); c.stamp(sill, (1, 2), (4.95, .63), (.048 * r, .048), im, ink, .9, flip=not fl)
    # formation light strips
    for reg, a, b, w, h in ((fus, 2.98, .245, .62, .055), (f, 11.88, 1.22, .55, .06)):
        k = reg & (x * s >= -.01) & (np.abs(y - a) < w / 2) & (np.abs(z - b) < h / 2) & (np.abs(nx) > .3); c.col[k] = hexc('#a3a78a'); c.rough[k] = .35; c.panel(reg & (x * s >= -.01) & (np.abs(nx) > .3), (1, 2), a - w / 2, b - h / 2, a + w / 2, b + h / 2, r=.01, screws=0, depth=1)
    # walkway edge and stencils on the wing root
    wt = wing & up & (x * s > 0) & (np.abs(ax - 2.02) < .012) & (u > .2) & (u < .77); c.col[wt] = c.col[wt] * .45 + hexc('#30363a') * .55
    for q, k in ((2.10, .30), (3.0, .45), (1.55, .86), (3.2, .87), (2.4, .10)):
        im, r = text('NO STEP', 90, spacing=6); a = (s * q, 10.42 - (4.57 - q) * .839 + (11.545 - (10.42 - (4.57 - q) * .839)) * k); c.stamp(wing & up & (x * s > 0), (0, 1), a, (.045 * r, .045), im, hexc('#343a3e'), .85, **TOPV)
    for a, b, words in ((2.2, .20, 'NO PUSH'), (3.1, -.10, 'GROUND HERE'), (12.24, .31, 'HYD FLUID'), (13.0, .30, 'NO HAND HOLD'), (5.5, -.40, '')):
        if words: im, r = text(words, 90, spacing=6); c.stamp(sill, (1, 2), (a, b), (.026 * r, .026), im, ink, .85, flip=not fl)
c.stamp(wing & up & (x < 0), (0, 1), (-3.25, 10.62), (.92, .46), star_bar(dark=(58, 64, 69), light=(132, 138, 142)), alpha=.9, **TOPV); c.stamp(wing & ~up & (x > 0), (0, 1), (3.25, 10.62), (.92, .46), star_bar(dark=(96, 102, 106), light=(176, 180, 182)), alpha=.9, turn=np.pi)
im, r = text('USAF', 200, spacing=20); c.stamp(wing & up & (x > 0), (0, 1), (3.1, 10.62), (.34 * r, .34), im, hexc('#3f454a'), .85, **TOPV); c.stamp(wing & ~up & (x < 0), (0, 1), (-3.1, 10.62), (.34 * r, .34), im, hexc('#73797d'), .85, turn=np.pi)
# refuelling door with its guide lines
rf = fus & (nz > .5); c.panel(rf, (1, 0), 7.62, -.14, 8.12, .14, r=.03, screws=.04, depth=1.2)
for xx in (-.17, .17): k = rf & (np.abs(x - xx) < .010) & (y > 7.2) & (y < 8.3); c.col[k] = c.col[k] * .3 + pale * .7

# ---- other materials
mt = c.on(mat='metal'); a = np.arctan2(z - .03, x); pet = np.abs((a / (2 * np.pi) * 18) % 1 - .5); heat = smooth(13.8, 14.8, y)
base = np.array([.30, .285, .27]) * (1 - heat[:, None] * .35) + np.array([.10, .075, .055]) * heat[:, None]; tintb = c.field(lambda P: fbm(P, (14, 3, 14), 4, 21))
c.col[mt] = (base * (.85 + .35 * tintb[:, None]) + np.array([.02, .03, .07]) * (smooth(.55, .8, tintb) * heat)[:, None])[mt]; c.metal[mt] = .82; c.rough[mt] = (.34 + .26 * tintb)[mt]
gap = np.exp(-(pet / .035) ** 2) * mt; c.h -= gap * .004; c.col *= (1 - .75 * gap)[:, None]; mid = np.exp(-((pet - .5) / .05) ** 2) * mt; c.h += mid * .0015
for y0 in (13.92, 14.30): c.frame(mt, y0, depth=.9, rivets=.05)
col = c.on('Exhaust collar'); c.col[col] = c.col[col] * .5 + np.array([.20, .19, .18]) * .5
hot = c.on(mat='hot'); c.col[hot] = (np.array([.16, .13, .11]) * (.5 + tintb[:, None]))[hot]; c.metal[hot] = .3; c.rough[hot] = .7; c.h -= np.exp(-(pet / .03) ** 2) * hot * .004
dk = c.on(mat='dark'); c.col[dk] = .035; c.rough[dk] = .8
duct = c.on('Intake duct'); w = smooth(5.6, 4.5, y)[duct]; c.col[duct] = (np.array([.62, .63, .62]) * w[:, None] + .03 * (1 - w[:, None])); c.rough[duct] = .5
fan = c.on('Intake fan'); a = np.arctan2(z + .41, x); r = np.hypot(x, z + .41); c.col[fan] = ((.05 + .10 * (np.abs((a / (2 * np.pi) * 22 + r * .8) % 1 - .5) > .25) * (r > .1))[:, None] * np.ones(3))[fan]
pit = c.on(mat='pit'); c.col[pit] = hexc('#3a3e40'); c.rough[pit] = .75; k = pit & c.on('Panel') ; c.col[k] = hexc('#1b1d1f')
for px_, pz, h in ((-.17, .60, .055), (.17, .60, .055)):
    k = c.on('Panel') & (np.abs(x - px_) < h) & (np.abs(z - pz) < h) & (ny > .3); c.col[k] = hexc('#0d2a1a'); c.rough[k] = .15
for k0 in range(9): kx, kz = (-.28 + .07 * k0), .70; k = c.on('Panel') & (np.hypot(x - kx, z - kz) < .022); c.col[k] = hexc('#c9ccc4')
sw = c.on('Console switches'); c.col[sw] = np.where(noise(c.P, 42, 31)[:, None] > .62, .62, .10)[sw]
seat = c.on('Seat', 'Head box'); c.col[seat] = hexc('#4a4e46'); c.col[c.on('Head box')] = hexc('#35382f'); k = c.on('Seat back') & (ny < -.3); c.col[k] = hexc('#5b5f49')
suit = c.on(mat='suit'); c.col[suit] = hexc('#4d5540') * .9; c.rough[suit] = .9; c.col[c.on('Glove')] = hexc('#3c4132'); k = c.on('Torso') & (ax > .06) & (ax < .11); c.col[k] = hexc('#2c2f27')
c.col[suit] *= (.8 + .4 * c.field(lambda P: fbm(P, 30, 3, 40)))[suit][:, None]
hl = c.on(mat='helmet'); c.col[hl] = hexc('#8d9191'); c.rough[hl] = .35; vs = c.on(mat='visor'); c.col[vs] = hexc('#0c0d0e'); c.rough[vs] = .06; c.metal[vs] = .4
c.rough[skin] += (.10 * (fine - .5) * 2 + .10 * np.clip(dirt * 1.5, 0, 1) - .06 * scuff)[skin]; c.rough = np.clip(c.rough, .05, .95)
c.ao = np.where(hot | duct, np.maximum(c.ao, .4), c.ao ** 1.15); c.col[skin] *= (.80 + .20 * c.ao[skin])[:, None]
print('painted', round(time.time() - t0), 's', flush=True)

save_model(f'{out}/{ID}.glb', c.d, c.save(f'{out}/{ID}'), length=15.1, nozzles=[(0, 14.8, .03, .466)]); print('done', round(time.time() - t0), 's')

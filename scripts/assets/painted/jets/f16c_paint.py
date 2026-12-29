"""Paint for f16c.py: three greys, joints, fasteners, wear and invented markings."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
import numpy as np
from paint import Canvas, fbm, noise, smooth, hexc, text, star_bar, save_model
from PIL import Image, ImageDraw
from stains import materials, weather
ID, src, out = sys.argv[1:4]; S = int(sys.argv[4]); t0 = time.time()
c = Canvas(src, S); x, y, z = c.P.T; ax = np.abs(x); nx, ny, nz = c.N.T; rng = np.random.default_rng(3)
skin = c.on(mat='skin'); fus = c.on('Fuselage'); spine = c.on('Fin root'); inl = c.on('Intake') & skin; wing = c.on('Wing '); tail = c.on('Tailplane'); fin = c.on('Fin '); shelf = c.on('Shelf'); vent = c.on('Ventral'); up = nz > 0
body = fus | inl | spine | shelf

# ---- greys
DARK, MID, LIGHT = hexc('#646f7e'), hexc('#989fa8'), hexc('#b2bac2')
edge = c.field(lambda P: fbm(P, 1.6, 3, 1)) - .5
top = smooth(.10, .55, nz + .5 * edge)
c.col[:] = LIGHT
side = smooth(-.62, -.28, nz + .35 * edge); c.col += (MID - c.col) * side[:, None]
# Dark back: behind the cockpit to the fin, and the wings on top; the nose, fin and tail stay medium.
back = top * smooth(5.0, 5.9, y + .9 * ax + 1.3 * edge) * smooth(13.4, 12.3, y + .8 * edge) * (fus | wing | spine | shelf | c.on('Gun'))
back = np.maximum(back, top * (c.on('Tip rail', 'Warning')) * 1.0); back = np.where(wing & up, smooth(-.1, .1, nz), back)
c.col += (DARK - c.col) * back[:, None]
under = (wing | tail) & ~up; c.col[under] = LIGHT
c.col[tail & up] = DARK; c.col[fin] = MID; c.col[vent] = MID
# Anti-glare panel ahead of the canopy, radome in its own duller grey.
glare = fus * smooth(.30, .24, ax - .03 * (y - 1.8)) * smooth(1.80, 1.86, y) * smooth(3.3, 3.2, y) * smooth(.3, .6, nz); c.col += (hexc('#4d5357') - c.col) * glare[:, None]
rad = fus & (y < 1.96); c.col[rad] = hexc('#6d7173')

# ---- every panel its own shade and gloss: cells between the joints
TOPV = dict(turn=np.pi, flip=True)
def cells(m, *cuts, amount=.05, seed=0):
    k = np.zeros(m.sum(), 'i8')
    for v, at in cuts: k = k * 41 + np.searchsorted(np.sort(at), v[m])
    r = np.random.default_rng(seed).random(4099)[k * 7919 % 4099]; c.col[m] *= (1 + amount * (r - .5) * 2)[:, None]; c.rough[m] += (np.random.default_rng(seed + 9).random(4099)[k * 7919 % 4099] - .5) * .14
FR = [1.96, 2.62, 3.62, 4.72, 5.72, 6.62, 7.42, 8.22, 9.12, 10.02, 10.92, 11.72, 12.62, 13.42]
ZS = [-.28, .02, .30, .56]; WS = [1.55, 2.05, 2.62, 3.20, 3.82, 4.30]; chord = lambda q: (y - (9.47 - (4.68 - ax) * .839)) / np.maximum(.3, 11.545 - (9.47 - (4.68 - ax) * .839))
u = chord(ax); WU = [.155, .30, .46, .62, .775]
cells(fus, (y, FR), (np.where(nz > .55, ax, z + 9), [.24, *[9 + q for q in ZS]]), (x, [0]), amount=.05, seed=1)
cells(inl, (y, [5.0, 5.9, 6.9, 7.9, 9.0, 10.1, 11.2]), (nz, [-.6, 0]), (x, [0]), amount=.05, seed=2)
cells(wing, (ax, WS), (u, WU), (nz, [0]), (x, [0]), amount=.055, seed=3)
cells(tail, (ax, [1.35, 1.95, 2.5]), (y, [12.9, 13.6, 14.2]), (nz, [0]), (x, [0]), amount=.045, seed=4)
cells(fin, (z, [1.55, 2.2, 2.85, 3.18]), (y - .97 * z, [10.2, 10.9, 11.6]), (nx, [0]), amount=.045, seed=5)

# ---- joints and fasteners
F = lambda y0, **k: c.frame(fus, y0, **k)
for y0 in FR: F(y0, depth=1.0 if y0 in (1.96, 5.72, 9.12, 11.72) else .8, rivets=.028)
for y0 in (2.18, 3.12, 4.2, 5.25, 6.2, 7.0, 7.82, 8.65, 9.58, 10.48, 11.3, 12.2, 13.0): c.frame(fus, y0, depth=.0, rivets=.030, offset=.008)
for y0 in (5.0, 5.9, 6.9, 7.9, 9.0, 10.1, 11.2): c.frame(inl, y0, depth=.85, rivets=.030)
c.frame(inl, 4.47, depth=.9, rivets=.026)
c.frame(spine, 11.3, depth=.8); c.frame(spine, 12.6, depth=.8); c.frame(spine, 13.7, depth=.9)
for s in (-1, 1):
    m = fus & (x * s > 0) & (np.abs(nx) > .25); b = fus & (x * s > 0) & (nz > .35); lo = (fus | inl) & (x * s > 0) & (nz < -.4)
    c.seg(m, (1, 2), [(1.96, .10), (3.62, .08), (4.72, .02)], rivets=.03); c.seg(m, (1, 2), [(1.96, .36), (2.62, .42)], rivets=.03)
    c.seg(m, (1, 2), [(5.72, .56), (7.42, .56), (9.12, .53), (10.92, .48), (12.62, .40), (13.6, .36)], rivets=.03)
    c.seg(b, (1, 0), [(6.4, s * .24), (8.2, s * .245), (9.4, s * .24)], rivets=.028); c.seg(b, (1, 0), [(9.4, s * .30), (11.6, s * .29), (13.4, s * .26)], rivets=.03)
    c.seg(b, (1, 0), [(6.62, s * .78), (8.22, s * .92), (10.02, s * .93), (11.72, s * .78)], rivets=.03)
    # doors along the sides: electronics bays, gun bay, vents, engine
    for a0, z0, a1, z1 in ((1.92, .13, 2.50, .34), (2.74, .12, 3.5, .36), (2.0, -.20, 2.5, .05), (2.7, -.22, 3.52, .05), (3.8, -.16, 4.5, .02), (12.0, .26, 12.5, .36), (12.75, .24, 13.3, .36)): c.panel(m, (1, 2), a0, z0, a1, z1, tone=rng.uniform(-.05, .05))
    for a0, x0, a1, x1 in ((6.16, .36, 6.53, .55), (7.66, .41, 7.96, .63), (9.3, .35, 9.61, .49), (11.22, .39, 11.59, .58)): c.panel(b, (1, 0), a0, min(s * x0, s * x1), a1, max(s * x0, s * x1), tone=rng.uniform(-.06, .04))
    # Main wheel doors, saw-toothed joint, belly doors
    c.panel(lo, (1, 0), 7.55, min(s * .03, s * .50), 9.55, max(s * .03, s * .50), r=.05, screws=0, depth=1.25); c.seg(lo, (1, 0), [(7.6, s * .26), (9.5, s * .26)], depth=.6, rivets=.03)
    for a0, x0, a1, x1 in ((9.8, .08, 10.5, .36), (10.7, .05, 11.4, .30), (11.6, .05, 12.3, .30), (6.6, .10, 7.3, .40)): c.panel(lo, (1, 0), a0, min(s * x0, s * x1), a1, max(s * x0, s * x1), tone=rng.uniform(-.05, .05))
    si = inl & (x * s > 0) & (np.abs(nx) > .5)
    for a0, z0, a1, z1 in ((5.1, -.92, 5.7, -.62), (6.15, -.87, 6.49, -.65), (8.24, -.80, 8.61, -.54), (9.3, -.68, 9.9, -.45)): c.panel(si, (1, 2), a0, z0, a1, z1, tone=rng.uniform(-.05, .05))
    c.seg(si, (1, 2), [(4.5, -.44), (9.8, -.40)], rivets=.03)
    # ---- wing: leading edge flap, flaperon, spars, ribs
    lead = lambda q: 9.47 - (4.68 - q) * .839; at = lambda q, k: (s * q, lead(q) + (11.545 - lead(q)) * k)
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
        T = lambda q, k: (s * q, (11.78 + (q - 1.03) * .96) + (15.06 - (11.78 + (q - 1.03) * .96)) * k)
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

# Airflow streaks and wash, touched bare leading edges and grime under the belly.
edge = wing*smooth(.017,.003,u) + inl*smooth(4.38,4.24,y)
weather(c, 1.1, .94, edges=edge)
streak = c.field(lambda P: fbm(P, (22,1.5,22), 4, 7))
oil = smooth(.51,.81,streak) * smooth(6.,10.,y) * (fus|inl) * smooth(-.3,-.83,nz)
c.col *= (1-.33*oil)[:,None]
c.rough -= .13*oil
c.col *= (1-.15*smooth(12.8,14.,y)*(fus|shelf|spine))[:,None]

# ---- markings (all invented)
ink = hexc('#202632'); pale = hexc('#a9aeb1')
for s in (-1, 1):
    fl = s < 0; f = fin & (nx * s > 0)
    im, r = text('FX', 400, spacing=40); c.stamp(f, (1, 2), (13.21, 2.32), (.93, .55), im, ink, .9, flip=not fl)
    for letters, h in [('AF',1.828),('26',1.676)]:
        im, r = text(letters, 90)
        c.stamp(f,(1,2),(12.62 if fl else 13.57,h),(.219,.127),im,ink,.94,flip=not fl)
    im, r = text('003', 160, spacing=10)
    c.stamp(f, (1,2), (13.16 if fl else 13.01,1.745), (.712,.262), im,ink,.94,flip=not fl)
    c.col[f & (z > 3.20)] = c.col[f & (z > 3.20)] * .14 + ink * .86
    c.col[f & (z>3.165) & (z<3.202)] = hexc('#d9a84e')
    m = fus & (x * s > 0) & (np.abs(nx) > .3); star = star_bar()
    c.stamp((inl) & (x * s > 0) & (np.abs(nx) > .5), (1, 2), (7.35, -.62), (.80, .40), star, alpha=.92, flip=not fl)
    sill = fus & (x * s > 0) & (np.abs(nx) > .3)
    im, r = text('RESCUE', 120, spacing=6); c.stamp(sill, (1, 2), (3.55, .50), (.055 * r, .055), im, pale, .9, flip=not fl)
    ar = Image.new('L', (400, 120), 0); d = ImageDraw.Draw(ar); d.polygon([(0, 35), (270, 35), (270, 0), (399, 60), (270, 119), (270, 85), (0, 85)], fill=255); c.stamp(sill, (1, 2), (3.88, .50), (.24, .07), ar, pale, .9, flip=fl)
    tr = Image.new('RGBA', (300, 270), (0, 0, 0, 0)); d = ImageDraw.Draw(tr); d.polygon([(150, 4), (296, 266), (4, 266)], fill=(170, 172, 172, 255)); d.polygon([(150, 34), (270, 250), (30, 250)], fill=(120, 60, 52, 255)); d.polygon([(150, 80), (236, 234), (64, 234)], fill=(170, 172, 172, 255)); c.stamp(sill, (1, 2), (4.30, .52), (.13, .117), tr, alpha=.9, flip=fl)
    # formation light strips
    for reg, a, b, w, h in ((fus, 2.98, .245, .62, .055), (f, 11.88, 1.22, .55, .06)):
        k = reg & (x * s >= -.01) & (np.abs(y - a) < w / 2) & (np.abs(z - b) < h / 2) & (np.abs(nx) > .3); c.col[k] = hexc('#a3a78a'); c.rough[k] = .35; c.panel(reg & (x * s >= -.01) & (np.abs(nx) > .3), (1, 2), a - w / 2, b - h / 2, a + w / 2, b + h / 2, r=.01, screws=0, depth=1)
    # walkway edge and stencils on the wing root
    wt = wing & up & (x * s > 0) & (np.abs(ax - 2.02) < .012) & (u > .2) & (u < .77); c.col[wt] = c.col[wt] * .45 + hexc('#30363a') * .55
    for q, k in ((2.10, .30), (3.0, .45), (1.55, .86), (3.2, .87), (2.4, .10)):
        im, r = text('NO STEP', 90, spacing=6); a = (s * q, 9.47 - (4.68 - q) * .839 + (11.545 - (9.47 - (4.68 - q) * .839)) * k); c.stamp(wing & up & (x * s > 0), (0, 1), a, (.045 * r, .045), im, hexc('#343a3e'), .85, **TOPV)
    for a, b, words in ((2.2, .20, 'NO PUSH'), (3.1, -.10, 'GROUND HERE'), (12.24, .31, 'HYD FLUID'), (13.0, .30, 'NO HAND HOLD'), (5.5, -.40, '')):
        if words: im, r = text(words, 90, spacing=6); c.stamp(sill, (1, 2), (a, b), (.026 * r, .026), im, ink, .85, flip=not fl)
c.stamp(wing & up & (x < 0), (0, 1), (-3.25, 10.62), (.92, .46), star_bar(dark=(58, 64, 69), light=(132, 138, 142)), alpha=.9, **TOPV); c.stamp(wing & ~up & (x > 0), (0, 1), (3.25, 10.62), (.92, .46), star_bar(dark=(96, 102, 106), light=(176, 180, 182)), alpha=.9, turn=np.pi)
im, r = text('USAF', 200, spacing=20); c.stamp(wing & up & (x > 0), (0, 1), (3.1, 10.62), (.34 * r, .34), im, hexc('#3f454a'), .85, **TOPV); c.stamp(wing & ~up & (x < 0), (0, 1), (-3.1, 10.62), (.34 * r, .34), im, hexc('#73797d'), .85, turn=np.pi)
# refuelling door with its guide lines
rf = fus & (nz > .5); c.panel(rf, (1, 0), 7.62, -.14, 8.12, .14, r=.03, screws=.04, depth=1.2)
for xx in (-.17, .17): k = rf & (np.abs(x - xx) < .010) & (y > 7.2) & (y < 8.3); c.col[k] = c.col[k] * .3 + pale * .7

# Metal, cockpit and gear. Lightly blue the ends of alternating exhaust petals.
materials(c)
mt = c.on('Petal', 'Collar')
phi = np.arctan2(z-.03,x)*15/(2*np.pi)
tint = np.cos(np.round(phi)*2*np.pi/3)*.08
c.col[mt] *= (1+tint[mt,None])
heat = smooth(13.9,14.8,y)*mt
c.col += (hexc('#554e52')-c.col)*heat[:,None]*.64
c.frame(mt,13.87,rivets=.056)
c.frame(mt,13.73,rivets=0)
c.col[c.on('Intake duct')] = (.03+.49*smooth(5.4,4.42,y[c.on('Intake duct')]))[:,None]
c.col[c.on('Intake light') & (x<0)] = hexc('#a21c19')
c.col[c.on('Intake light') & (x>0)] = hexc('#127557')
store = c.on(mat='store')
c.col[store] = hexc('#bac0c4')
c.col[store & (y<8.7)] = hexc('#e0dcd0')
for v, color in [(8.71,'#514c48'),(9.74,'#d3a53c'),(10.32,'#87513b'),(11.28,'#87513b'),(11.8,'#45403e')]:
    c.col[store & (abs(y-v)<.027)] = hexc(color)
c.col[c.on('Fin cap')] = hexc('#383e47')
c.col[c.on('Canopy bow', 'Canopy sill')] = hexc('#72787d')
c.col[c.on('Petal')] *= 1.24
for s in (-1,1):
    # Broken walkway and vent louvers on the upper shoulders.
    m = fus & (s*x>0) & (nz>.26)
    c.seg(m,(1,0),[(6.64,s*.61),(7.4,s*.7),(10.72,s*.73),(11.32,s*.67)], width=.014, depth=.61)
    for q in range(7):
        y0 = 8.62+q*.036
        c.seg(m,(1,0),[(y0,s*.39),(y0+.022,s*.58)],width=.015,depth=.84)
    c.seg(fin & (nx*s>0),(1,2),[(11.94,1.18),(13.45,1.18),(14.045,3.14),(13.3,3.14)],width=.011,depth=1.27)
    c.seg(wing & (x*s>0),(0,1),[(s*1.42,10.54),(s*3.70,10.94),(s*3.70,11.54)],width=.012,depth=1.35)

c.ao = np.clip(c.ao,.23,1.)
heights = c.save(f'{out}/{ID}', q=92, qh=87, qo=82)
save_model(f'{out}/{ID}.glb', c.d, heights, length=15.1, span=9.96, lift=.10,
           nozzles=[(0,14.8,.03,.455)])
print('done',round(time.time()-t0),'s')

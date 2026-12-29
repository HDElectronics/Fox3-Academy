"""Paint for tank.py: sun-bleached green over primer and steel, dust from the tracks up."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
import numpy as np
from distant import Distant
from paint import Canvas, fbm, noise, smooth, hexc, text, save_model
ID, src, out = sys.argv[1:4]; S = int(sys.argv[4]); t0 = time.time(); c = Canvas(src, S); x, y, z = c.P.T; nx, ny, nz = c.N.T; ax = np.abs(x); rng = np.random.default_rng(8)
skin, steel, rubber, pad = (c.on(mat=k) for k in ('skin', 'steel', 'rubber', 'pad')); tur = np.array([n.startswith('T ') for n in c.names])[c.part]
fine = c.field(lambda P: fbm(P, 11, 4, 1), 1); mid = c.field(lambda P: fbm(P, 3.2, 4, 2)); big = c.field(lambda P: fbm(P, .9, 3, 3)); grit = c.field(lambda P: fbm(P, 45, 3, 4), 1); run = c.field(lambda P: fbm(P, (17, 17, 1.4), 3, 5))

# ---- three-tone camouflage with soft brushed edges
GREEN, DARK, SAND = hexc('#696a4c'), hexc('#44472f'), hexc('#a49068'); w = fbm(c.P, .62, 2, 21) + .05 * (fine - .5); v = fbm(c.P + 40, .55, 2, 33) + .05 * (fine - .5)
c.col[:] = GREEN; k = smooth(.535, .555, w); c.col += (DARK - c.col) * k[:, None]; k = smooth(.565, .585, v) * (1 - k); c.col += (SAND - c.col) * k[:, None]; c.rough[:] = .68
r = np.random.default_rng(5).random(len(c.names)); brick = c.on('Front brick', 'T Brick', 'T Roof brick', 'Side brick', 'Bin', 'T Bin', 'Tool box'); c.col[brick] *= (1 + .16 * (r[c.part] - .5))[brick][:, None]

# ---- joints, welds, bolts
def bolt(px, py, pz, rad=.017, h=.004, m=None):
    d = np.sqrt((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2); s = smooth(rad, rad * .72, d) * (m if m is not None else 1); c.h += s * h; c.col[:] *= (1 - .35 * np.exp(-((d - rad * 1.15) / (rad * .3)) ** 2) * (d < rad * 3) * (m if m is not None else 1))[:, None]
hull = c.on('Upper hull', 'Sponson', 'Tub'); fen = c.on('Fender'); dome = c.on('T Dome')
for y0 in (4.36, 7.05, 7.40, 8.72): c.seg(hull & (nz > .5), (0, 1), [(-1.62, y0), (1.62, y0)], width=.007, depth=1.2, rivets=.11, size=.009, offset=.03)
for s in (-1, 1): c.seg(hull & (nz > .5), (0, 1), [(s * .9, 7.4), (s * .9, 9.3)], width=.007, rivets=.11, size=.009, offset=.03); c.rows(fen & (nz > .5), (0, 1), [(s * 1.72, 2.9), (s * 1.72, 9.4)], .16, .010); c.rows(c.on('Skirt') & (x * s > 0), (1, 2), [(3.0, 1.06), (9.36, 1.06)], .17, .012); c.rows(c.on('Skirt') & (x * s > 0), (1, 2), [(3.0, .765), (9.36, .765)], .12, .009)
for z0 in (1.545,): c.frame(dome, z0, depth=.6, rivets=0, axis=2)
lump = c.field(lambda P: fbm(P, 26, 3, 9), 1); c.h += dome * (lump - .5) * .0035; c.col[dome] *= (1 + .10 * (lump - .5))[dome][:, None]     # rough casting
# Every box and brick: two bolt heads on its broad face
import collections
for i, n in enumerate(c.names):
    if n in ('Front brick', 'T Brick', 'T Roof brick') or n.startswith('Side brick'):
        m = c.part == i
        if m.sum() < 60: continue
        P = c.P[m]; q = P.mean(0); up = c.N[m]; face = up[np.argmax(up @ (up.mean(0) if np.linalg.norm(up.mean(0)) > .05 else np.array([0, 0, 1.])))]
        dirs = np.linalg.svd(P[::max(1, len(P) // 400)] - q, full_matrices=False)[2][0]; half = np.abs((P - q) @ dirs).max()
        for sgn in (-1, 1):
            p = q + dirs * half * .72 * sgn; d = P - p; n_ = np.linalg.svd(P[::max(1, len(P) // 400)] - q, full_matrices=False)[2][2]; rr = np.linalg.norm(d - (d @ n_)[:, None] * n_, axis=1); f = np.abs(up @ n_) > .8; a = smooth(.017, .012, rr) * f; idx = np.nonzero(m)[0]; c.h[idx] += a * .004; c.col[idx] *= (1 - .4 * np.exp(-((rr - .020) / .005) ** 2) * f)[:, None]
for k in range(16): a = 2 * np.pi * k / 16; bolt(.52 + .36 * np.cos(a), 6.05 + .36 * np.sin(a), 2.225, .014)
for k in range(10): a = 2 * np.pi * k / 10; bolt(-.50 + .29 * np.cos(a), 6.10 + .29 * np.sin(a), 2.18, .013)
for i, n in enumerate(c.names):                    # lids and latches on the bins
    if n.startswith('Bin') or n in ('T Bin',) or n.startswith('Tool box'):
        m = c.part == i; zt = z[m].max() if m.any() else 0; idx = np.nonzero(m & (np.abs(nz) < .5))[0]; l = np.exp(-((z[idx] - (zt - .075)) / .006) ** 2); c.h[idx] -= l * .002; c.col[idx] *= (1 - .5 * l)[:, None]; c.line[idx] = np.maximum(c.line[idx], l)

# ---- materials
c.col[steel] = (hexc('#4b423a') * (.65 + .7 * fine[:, None]))[steel]; c.metal[steel] = .55; c.rough[steel] = .62
c.col[rubber] = (hexc('#1d1d1c') * (.8 + .5 * fine[:, None]))[rubber]; c.rough[rubber] = .88
c.col[pad] = (hexc('#8b8478') * (.7 + .5 * grit[:, None]))[pad]; c.metal[pad] = .85; c.rough[pad] = .34
wood = c.on(mat='wood'); g = noise(np.stack([x * 3, (y - 9.6) * 60, (z - .93) * 60], 1), 1, 3); c.col[wood] = (hexc('#5a4632') * (.55 + .8 * g[:, None]))[wood]; c.rough[wood] = .9; c.h += wood * (g - .5) * .006
cv = c.on(mat='canvas'); fold = c.field(lambda P: fbm(P, (9, 5, 16), 3, 8), 1); c.col[cv] = (hexc('#3f4130') * (.6 + .8 * fold[:, None]))[cv]; c.rough[cv] = .95; c.h += cv * (fold - .5) * .012
lamp = c.on(mat='lamp'); c.col[lamp] = hexc('#9fa4a0'); c.rough[lamp] = .08; c.metal[lamp] = .6; gl = c.on(mat='glass'); c.col[gl] = hexc('#10181a'); c.rough[gl] = .06; c.metal[gl] = .2; dk = c.on(mat='dark'); c.col[dk] = .015; c.rough[dk] = .9
c.col[c.on('T Searchlight glass')] = hexc('#434946')
sleeve = c.on('T Barrel', 'T Barrel rear'); band = np.minimum.reduce([np.abs(y - q) for q in (.36, 1.20, 2.04, 3.41)]); c.h -= sleeve * np.exp(-(band / .008) ** 2) * .002; c.col[sleeve & (band < .02)] *= .7

# ---- wear
c.line = np.clip(c.line, 0, 1.3); dirt = c.soft(c.line, .02); shade = 1 - c.ao
c.col *= (1 + .16 * (mid - .5) * 2 + .10 * (big - .5) * 2 + .06 * (grit - .5) * 2)[:, None]
top = smooth(.5, .95, nz) * skin; fade = top * smooth(.35, .75, mid) * .30; lum = c.col.mean(1, keepdims=True); c.col += (lum * np.array([1.30, 1.24, 1.0]) - c.col) * fade[:, None]
c.col *= (1 - .45 * np.clip(dirt * 1.5, 0, 1) * smooth(.25, .6, fine))[:, None]
# Rubbed edges: box corners and rims show steel, with a rim of primer.
g3 = np.abs(c.N).max(1); boxy = brick | c.on('Skirt', 'Fender', 'T Mantlet frame', 'T Periscope', 'T Sight', 'Exhaust', 'Driver', 'Lamp', 'Wheel', 'End wheel', 'T Cupola', 'T Loader', 'Drum', 'Wave', 'T Smoke', 'Rib', 'Grille', 'Deck')
edge = np.where(boxy, smooth(.985, .90, g3), 0); edge = np.maximum(edge, c.on('Wheel', 'End wheel', 'T Cupola', 'T Loader', 'Drum') * smooth(.45, .75, c.soft(edge, .01)))
n1 = smooth(.50, .60, fine * .6 + grit * .4); chip = np.clip(edge * smooth(.40, .62, fine * .55 + grit * .45), 0, 1); spots = smooth(.655, .70, grit * .5 + fine * .3 + mid * .2) * skin; walk = top * tur * smooth(.60, .68, fine * .5 + grit * .3 + big * .2); chip = np.clip(np.maximum(chip, np.maximum(spots * .9, walk * .7)), 0, 1) * skin
primer = np.clip(c.soft(chip, .006) * 2.2, 0, 1) * skin * (1 - chip); c.col += (hexc('#5b3a28') - c.col) * (primer * .55)[:, None]; c.col += (hexc('#6f6b63') - c.col) * (chip * .85)[:, None]; c.metal = np.maximum(c.metal, chip * .75); c.rough = np.where(chip > .4, .42, c.rough); c.h -= chip * .0006
# Rust and wash runs down the sides, soot by the exhaust, oil round the engine deck.
side = smooth(.6, .2, np.abs(nz)); runs = side * smooth(.58, .76, run) * smooth(.3, .6, mid) * skin; c.col += (hexc('#4a3322') - c.col) * (runs * .34)[:, None]
soot = np.exp(-(((x + 1.70) / .22) ** 2 + ((y - 8.85) / .55) ** 2 + ((z - 1.25) / .28) ** 2)); c.col *= (1 - .85 * np.clip(soot * 1.4, 0, 1))[:, None]; oil = smooth(.60, .74, mid) * (hull & (y > 7.2) & (nz > .4)); c.col *= (1 - .40 * oil)[:, None]; c.rough -= .28 * oil
bore = np.exp(-(y / .22) ** 2) * c.on('T Barrel'); c.col *= (1 - .7 * bore)[:, None]
# Dust: thick low down and on level ledges, thrown up by the tracks; wet mud at the bottom.
DUST, MUD = hexc('#b59e7d'), hexc('#4d3c29'); low = smooth(1.35, .35, z + .30 * (mid - .5)); ledge = smooth(.55, .95, nz) * (.35 + .35 * smooth(.35, .7, mid)); d = np.clip(.75 * low * (.45 + .75 * fine) + .50 * ledge * (.3 + fine) + .30 * np.clip(shade * 1.6, 0, 1) * smooth(.3, .7, mid), 0, .86); d *= ~(gl | lamp | dk); d = np.where(pad, d * .25, d); d = np.where(tur, d * .55, d)
c.col += (DUST * (.86 + .28 * grit[:, None]) - c.col) * d[:, None]; c.rough += (.93 - c.rough) * d; c.metal *= 1 - d * .9
mud = np.clip(smooth(.80, .22, z + .35 * (fine - .5)) * smooth(.42, .62, fine * .6 + mid * .4) * 1.1, 0, .92) * (~pad); splash = smooth(.67, .73, fine * .55 + grit * .45) * smooth(1.5, .6, z) * skin * .8; mud = np.maximum(mud, splash); c.col += (MUD * (.75 + .5 * grit[:, None]) - c.col) * mud[:, None]; c.rough += (.80 - c.rough) * mud; c.metal *= 1 - mud; c.h += mud * (.4 + grit) * .004

# ---- number on the turret side (invented)
im, r_ = text('037', 220, spacing=22)
for s in (-1, 1): c.stamp(c.on('T Bin') & (x * s > 0) & (np.abs(nx) > .4), (1, 2), (7.02, 1.74), (.24 * r_, .24), im, hexc('#c9c6b8'), .85, flip=s > 0)
shared = np.isin(c.part, [i for i, n in enumerate(c.names) if n.startswith(('Track', 'Tread', 'Rib'))]); c.ao = np.where(shared, .62, c.ao); c.col *= (.81 + .19 * c.ao)[:, None]; c.rough = np.clip(c.rough, .05, .97)
# Closed proxy for small targets: collapsing hundreds of separate track links leaves holes.
proxy = Distant(c)
proxy.box('Tub',(0,6.1,.81),(2.21,6.57,.83))
proxy.solid('Upper hull', [[(x,y,z) for y,z in [(2.61,.85),(4.38,1.41),(9.48,1.4),(9.48,.85)]]
                           for x in (-1.69,1.69)])
for s in (-1,1):
    proxy.belt(s*1.42,.58,[3.98,4.83,5.68,6.53,7.38,8.23],.375,3.24,8.96)
    proxy.box('Skirt',(s*1.749,6.12,.83),(.085,6.39,.51))
    proxy.box('Bin',(s*1.42,6.3,1.34),(.61,3.34,.48))
    proxy.tube('Drum',(s*.09,9.58,1.36),(s*.99,9.58,1.36),.269,10)
    proxy.tube('T Cupola',(s*.52,6.05,2.08),(s*.52,6.05,2.26),.34,10)
    for i in range(7):
        proxy.box('Side brick',(s*1.8,4.26+i*.58,.93),(.094,.522,.29))
proxy.solid('T Dome', [[(w*np.cos(a),5.95+d*np.sin(a),z) for a in np.arange(16)*np.pi/8]
                       for z,w,d in [(1.4,1.14,1.35),(1.62,1.39,1.61),(1.94,1.23,1.19),(2.15,.82,.83)]])
proxy.box('T Mantlet',(0,4.45,1.74),(.59,.54,.47))
proxy.tube('T Barrel',(0,0,1.74),(0,4.5,1.74),.098)
proxy.tube('T Evacuator',(0,2.1,1.74),(0,2.77,1.74),.135)
proxy.box('T Gun',(.52,5.73,2.38),(.17,.51,.34))
proxy.tube('T Gun',(.52,5.67,2.48),(.52,4.34,2.61),.033,5)
save_model(f'{out}/{ID}.glb', proxy.apply(), c.save(f'{out}/{ID}', lo=-.006, hi=.010, q=85, qh=79, qo=78), length=9.85, ground=True); print('done', round(time.time() - t0), 's')

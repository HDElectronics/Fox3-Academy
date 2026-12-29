"""Paint for amraam.py."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
import numpy as np
from paint import Canvas, fbm, noise, smooth, hexc, text, save_model
ID, src, out = sys.argv[1:4]; S = int(sys.argv[4]); c = Canvas(src, S); x, y, z = c.P.T; a = np.arctan2(z, x); body = c.on('Body'); fins = c.on('Wing', 'Fin')
GREY = hexc('#a7abac'); c.col[:] = GREY; c.rough[:] = .42
nose = body & (y < .595); c.col[nose] = hexc('#b9b8b0'); c.rough[nose] = .36; c.col[body & (y < .020)] = hexc('#77797a')
c.col[c.on('Wing', 'Fin') & ~c.on('Fin hub')] = hexc('#a0a4a6')
# Bands
for y0, y1, h in ((.985, 1.035, '#b08a22'), (1.895, 1.925, '#5e4430'), (2.66, 2.69, '#5e4430')): k = body & (y > y0) & (y < y1); c.col[k] = hexc(h) * .92
def ring(y0, depth=1.0, rivets=.030): c.frame(body, y0, depth=depth, rivets=rivets, offset=.010, tint=.6)
for y0 in (.60, .90, 1.32, 1.80, 3.18): ring(y0)
ring(3.40, .8, 0); ring(.745, .5, 0); ring(1.56, .5, 0)
for y0 in (.625, .875, 1.345, 1.775, 3.16): c.frame(body, y0, depth=0, rivets=.047, offset=.0)
an = (a * .089); q = np.stack([an, y], 1)
P = c.P.copy(); c.P = np.stack([an, y, z], 1).astype('f4')          # unrolled round the body for doors and words
for x0, y0, x1, y1 in ((-.05, .66, .01, .80), (.06, 1.40, .12, 1.52), (-.16, 1.38, -.10, 1.50), (.02, 1.10, .07, 1.17), (-.03, 3.22, .03, 3.30)): c.panel(body, (0, 1), x0, y0, x1, y1, r=.008, screws=.018, depth=.8)
for turn, x0 in ((np.pi / 2, .02), (np.pi / 2, -.15), (np.pi / 2, .16)):
    for y0, words, h in ((1.12, 'GUIDED MISSILE INTERCEPT', .011), (1.145, 'AIM-120C', .020), (1.60, 'NO LIFT', .014), (2.45, 'ROCKET MOTOR', .013), (2.80, 'LIFT HERE', .013), (.72, 'DO NOT TOUCH', .010), (2.10, 'NO STEP', .012)):
        im, r = text(words, 90, spacing=5); c.stamp(body, (0, 1), (x0 + (.022 if words == 'AIM-120C' else 0), y0 + .14), (h * r, h), im, hexc('#35393b'), .9, turn=turn)
c.P = P
for k in range(4):
    r = np.hypot(x, z); f = c.on(f'Wing {k}', f'Fin {k}'); c.h -= np.exp(-((r - .105) / .0016) ** 2) * f * .0005; c.col[f] *= (1 - .35 * np.exp(-((r - .105) / .002) ** 2))[f][:, None]
fine = c.field(lambda P: fbm(P, 40, 4, 3)); big = c.field(lambda P: fbm(P, 7, 4, 5)); streak = c.field(lambda P: fbm(P, (90, 4, 90), 3, 8)); dirt = c.soft(np.clip(c.line, 0, 1), .006)
c.col *= (1 - .32 * np.clip(dirt * 1.6, 0, 1) * smooth(.3, .7, fine))[:, None]; c.col *= (1 + .10 * (big - .5) * 2 + .07 * (streak - .5) * 2)[:, None]
scuff = smooth(.64, .74, c.field(lambda P: fbm(P, (60, 14, 60), 4, 11))); c.col *= (1 - .18 * scuff)[:, None]; edge = np.zeros(c.n, 'f4'); r = np.hypot(x, z); edge = np.where(fins, smooth(.214, .2215, r), 0) * smooth(.45, .6, fine)
chip = np.clip(edge + c.wear * smooth(.55, .7, big) * .8, 0, 1); c.col += (hexc('#8f908e') - c.col) * (chip * .8)[:, None]; c.metal = chip * .7
soot = smooth(3.20, 3.70, y) * (.45 + .55 * smooth(.3, .7, big)); c.col *= (1 - .42 * soot)[:, None]; mt = c.on('Nozzle ring'); c.col[mt] = hexc('#5a5148'); c.metal[mt] = .8; c.rough[mt] = .45; dk = c.on(mat='dark') ; c.col[dk] = .02; c.rough[dk] = .9
c.rough += .16 * (fine - .5) + .12 * np.clip(dirt, 0, 1); c.col *= (.82 + .18 * c.ao)[:, None];
save_model(f'{out}/{ID}.glb', c.d, c.save(f'{out}/{ID}'), length=3.66)

"""AIM-120B and C exterior: outside shape only."""
IDS = ['aim120b', 'aim120c']
import sys
from math import cos, pi, sin, radians
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
import numpy as np
from shapes import Model
ID, OUT = sys.argv[sys.argv.index('--') + 1:][:2]; out = Path(OUT); m = Model(ID, 3.66); R = .089
nose = [(0, .004), (.004, .010), (.02, .0185), (.05, .029), (.10, .0425), (.17, .0555), (.26, .068), (.36, .0785), (.46, .0855), (.54, .0885), (.60, R)]
m.tube('Body front', nose + [(y, R) for y in (.9, 1.15)], 48)
m.tube('Body middle', [(y, R) for y in (1.15, 1.5, 1.9, 2.3)], 48)
m.tube('Body back', [(y, R) for y in (2.3, 2.7, 3.1)] + [(3.40, R), (3.42, .0885), (3.60, .080), (3.645, .077), (3.655, .074)], 48)
m.tube('Nozzle ring', [(3.655, .074), (3.657, .064), (3.64, .060)], 48, 'metal', solid=False, angle=60, inward=False)
m.tube('Nozzle', [(3.64, .060), (3.56, .050), (3.50, .030), (3.47, .026)], 48, 'dark', solid=False, inward=True, angle=60); m.cap('Nozzle floor', [(.026 * cos(2 * pi * j / 24), 3.47, .026 * sin(2 * pi * j / 24)) for j in range(24)], 'dark', (0, 1, 0))
for k in range(4):
    a = radians(45 + 90 * k); d = np.array([cos(a), 0, sin(a)]); n = np.array([-sin(a), 0, cos(a)]); at = lambda r, y: tuple(d * r + [0, y, 0])
    def blade(name, pts, thick, sharp=.012):
        # A slab with chamfered front and back edges, thinner at the tip.
        c = [np.array(p) for p in pts]; mid = sum(c) / len(c); top, low = [], []
        for s, store in ((1, top), (-1, low)):
            for i, p in enumerate(c): store.append(p)
        root_f, tip_f, tip_b, root_b = c; t0, t1 = thick / 2, thick / 2 * .6
        def row(f, b, t):
            u = (b - f) / np.linalg.norm(b - f); e = .16 * np.linalg.norm(b - f); return [f, f + u * e + n * t, b - u * e * .55 + n * t, b, b - u * e * .55 - n * t, f + u * e - n * t]
        rows = [row(root_f, root_b, t0), row(tip_f, tip_b, t1)]
        m.grid(name, [[tuple(p) for p in r] for r in rows], True, outside='centre', angle=8); m.strip(name + ' tip', [tuple(p) for p in rows[1]], 'skin', tuple(d))
    blade(f'Wing {k}', [at(R - .004, 1.955), at(.222, 2.165), at(.222, 2.262), at(R - .004, 2.262)], .013)
    blade(f'Fin {k}', [at(.080, 3.255), at(.222, 3.400), at(.222, 3.515), at(.080, 3.560)], .013)
    m.rod(f'Fin hub {k}', at(.080, 3.43), at(.098, 3.43), .030, .027, 14)
for y in (1.18, 2.02, 2.74): m.box('Hanger', (0, y, R + .008), (.040, .085, .022), bevel=.006)
m.box('Cable cover', (0, 2.38, R + .004), (.030, .62, .013), bevel=.005)
m.finish(out, texels=1024, margin=.004, ao=512, ao_dist=.12, far=240, hide=('Nozzle', 'Nozzle ring', 'Nozzle floor'))
if 'preview' in sys.argv: m.preview(str(out / 'p'), [(52, 14, 6.4, (0, 1.9, 0), 34), (30, 20, 2.0, (0, 3.2, 0), 36)])

"""AIM-120C exterior, clipped planform. Stations read from the existing sourced side outline."""
IDS = ['aim120c']
import sys
from math import cos, sin, radians
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
from shapes import Model
from flying import fins

key, folder = sys.argv[sys.argv.index('--') + 1:][:2]
m = Model(key, 3.66)
r = .089
m.tube('Body nose', [(0,.002), (.007,.009), (.04,.022), (.10,.041), (.18,.06),
                     (.26,.074), (.34,.083), (.41,.087), (.47,r)], 44, caps=('skin',None))
# Divide the cylinder into short charts to keep the lettering sharp.
for a,b in [(.47,1.43), (1.43,2.47), (2.47,3.57)]:
    m.tube('Body', [(a,r), (b,r)], 44)
m.tube('Body tail', [(3.57,r), (3.615,.088), (3.646,.084), (3.66,.083)], 44, caps=(None,'dark'))
m.tube('Rim', [(3.624,.088), (3.648,.087), (3.66,.084)], 44, 'metal')
fins(m, 'Wing', [(.079,1.68,2.01), (.2235,1.93,2.022)], .011)
fins(m, 'Tail', [(.078,3.33,3.655), (.125,3.36,3.655), (.2235,3.45,3.655)], .012)
for a in (45,135,225,315):
    def point(radius, station): return radius*cos(radians(a)), station, radius*sin(radians(a))
    m.rod('Fin hub', point(.086,3.50), point(.102,3.50), .026, .022, 12, 'metal')
    m.rod('Fairing', point(.086,1.69), point(.086,2.005), .013, seg=8, mat='metal')
for y in (1.90,2.36,3.20):
    m.box('Hanger', (0,y,r+.008), (.03,.078,.023), 'metal', .005)
m.box('Cover', (0,2.50,-r), (.026,2.20,.017), bevel=.003)
m.finish(folder, texels=1024, margin=.004, ao=704, ao_dist=.13, far=300, cull=False)

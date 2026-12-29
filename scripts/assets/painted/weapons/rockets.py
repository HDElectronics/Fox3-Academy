"""Two slim rocket silhouettes with distinct fins and machined collars."""
IDS = ['s8','s13']
import sys
from pathlib import Path
sys.path[:0] = [str(Path(__file__).resolve().parents[2]/'kit'), str(Path(__file__).resolve().parent)]
from shells import Shell, point

SIZES = {'s8':(1.57,.08),'s13':(2.97,.122)}
key,work = sys.argv[sys.argv.index('--')+1:][:2]
m = Shell(key,*SIZES[key])
r,L = m.r,m.length
if key=='s8':
    shape = [(0,.008),(.02,.012),(.10,.024),(.23,r),(.285,r),(.293,.038),(.51,.038),(.522,r)]
    count,span,chord = 6,.19,.055
else:
    shape = [(0,.010),(.03,.018),(.16,.042),(.34,r),(.59,r),(.603,.059),(.632,r)]
    count,span,chord = 4,.235,.09
angles = [360*(i+.5)/count for i in range(count)]
m.skin([*shape,(L-.16,r),(L-.14,r*.96),(L-.125,r),(L-.06,r),(L,r*.94)],40)
m.blades('Blade',[(r*.80,L-chord-.02,L-.02),(r*1.37,L-chord-.018,L-.016),
                  (span*.90,L-chord*.7,L),(span,L-chord*.55,L)],.006,'steel',angles)
m.rail(L-.128,L-.013,r*.32,r*.19,angles,'metal')
for a in angles:
    m.rod('Pin',point(a,r*1.13,L-.047,-.01),point(a,r*1.13,L-.047,.01),.007,seg=10,mat='metal')
m.export(work)

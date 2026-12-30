"""Three site exteriors: plain taper, stepped green shell, blue-grey cropped fins."""
IDS = ['sa10-missile','sa11-missile','sa15-missile']
import sys
from pathlib import Path
sys.path[:0] = [str(Path(__file__).resolve().parents[2]/'kit'), str(Path(__file__).resolve().parent)]
from shells import Shell, taper, CROSS

SIZES = {'sa10-missile':(7.,.508),'sa11-missile':(5.5,.4),'sa15-missile':(3.,.235)}
key,work = sys.argv[sys.argv.index('--')+1:][:2]
m = Shell(key,*SIZES[key])
r = m.r
if key=='sa10-missile':
    m.skin([*taper(1.62,r,1.11),(6.86,r),(6.94,.246),(7.,.234)],44)
    m.blades('Tail',[(.22,6.46,6.95),(.56,6.70,6.985)],.024)
    m.hubs(6.764,.071)
    m.rail(1.95,6.40,.068,.022,(0,180))
    m.rail(6.35,6.938,.085,.025,CROSS,'metal')
elif key=='sa11-missile':
    m.skin([*taper(1.10,.168,.94),(1.95,.168),(2.12,r),(5.30,r),(5.5,.192)],40)
    m.blades('Wing',[(.17,2.42,4.43),(.43,2.78,4.43),(.46,2.82,4.43)],.020)
    m.blades('Tail',[(.17,4.88,5.18),(.50,5.00,5.22)],.018,'fin')
    m.hubs(5.075,.055)
    m.rail(1.20,2.36,.058,.016,(90,270))
    m.rail(2.44,4.45,.062,.021,CROSS)
else:
    m.skin([*taper(.66,r,1.15),(2.86,r),(3.,.11)],40)
    m.blades('Canard',[(.09,.48,.74),(.235,.60,.80),(.27,.645,.80)],.013)
    m.hubs(.652,.032)
    m.blades('Tail',[(.09,2.52,2.92),(.325,2.72,2.985)],.013)
    m.rail(2.47,2.94,.033,.018,CROSS,'metal')
    m.shoes(1.50,2.30)
m.export(work)

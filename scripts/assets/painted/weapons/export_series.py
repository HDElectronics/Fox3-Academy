"""French and Chinese air-to-air exteriors."""
IDS = ['s530d','magic2','sd10','pl5e']
import sys
from pathlib import Path
sys.path[:0] = [str(Path(__file__).resolve().parents[2]/'kit'), str(Path(__file__).resolve().parent)]
from shells import Shell, taper, dome, CROSS

SIZES = {'s530d':(3.8,.263),'magic2':(2.75,.157),'sd10':(3.9,.203),'pl5e':(2.89,.127)}
key,work = sys.argv[sys.argv.index('--')+1:][:2]
m = Shell(key,*SIZES[key])
r = m.r
if key == 's530d':
    m.skin([*taper(.84,r,.92),(3.74,r),(3.8,.119)])
    m.blades('Wing',[(.11,1.70,3.21),(.20,1.755,3.21),(.27,1.83,3.21),(.315,1.94,3.21)],.014)
    m.blades('Tail',[(.11,3.40,3.745),(.41,3.405,3.70),(.45,3.44,3.67)],.018)
    m.hubs(3.58,.044)
    m.rail(1.,3.36,.041,.014,(0,90,180,270))
    m.shoes(1.62,2.75,scale=1.34)
elif key == 'magic2':
    m.skin([*dome(.08,.066),(.13,.073),(.19,r),(2.68,r),(2.75,.072)])
    m.blades('Fore',[(.06,.27,.44),(.165,.35,.44)],.009)
    m.blades('Canard',[(.06,.47,.60),(.13,.52,.665),(.215,.605,.70)],.011)
    m.hubs(.548,.022)
    m.blades('Wing',[(.06,1.99,2.67),(.33,2.25,2.70)],.012)
    m.rail(2.015,2.68,.021,.011,CROSS,'metal')
    m.shoes(.82,1.70,scale=.9)
elif key == 'sd10':
    m.skin([*taper(.62,r,.90),(3.86,r),(3.90,.096)],40)
    m.blades('Wing',[(.085,2.04,2.42),(.31,2.375,2.425),(.335,2.41,2.428)],.013)
    m.blades('Tail',[(.085,3.51,3.745),(.12,3.52,3.80),(.335,3.79,3.895)],.013)
    m.rail(1.80,3.80,.032,.014)
    m.rail(2.035,2.43,.031,.012,CROSS)
    m.hubs(3.653,.027)
    m.shoes(1.98,2.70,3.36)
else:
    m.skin([*dome(.048,.036),(.058,.042),(.29,r),(2.82,r),(2.89,.060)])
    m.blades('Canard',[(.05,.285,.47),(.25,.545,.575),(.27,.568,.584)],.010)
    m.hubs(.389,.020)
    m.blades('Wing',[(.05,2.23,2.83),(.309,2.54,2.885)],.009)
    m.rail(2.34,2.80,.024,.012,CROSS)
    m.shoes(.80,1.66,2.10,scale=.8)
m.export(work)

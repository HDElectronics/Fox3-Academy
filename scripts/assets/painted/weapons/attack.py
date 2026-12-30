"""Strike exteriors. One Maverick shell for D, H and L, two distinct Kh-29 forebodies."""
IDS = ['vikhr','kh25ml','kh29l','kh29t','kh58','agm65','agm88c']
import sys
from pathlib import Path
sys.path[:0] = [str(Path(__file__).resolve().parents[2]/'kit'), str(Path(__file__).resolve().parent)]
from shells import Shell, taper, dome, CROSS, point

SIZES = {'vikhr':(2.8,.125),'kh25ml':(3.7,.275),'kh29l':(3.875,.38),'kh29t':(3.875,.38),
         'kh58':(4.8,.38),'agm65':(2.49,.305),'agm88c':(4.17,.254)}


def vikhr(m):
    m.skin([*taper(.40,m.r,.88),(1.52,m.r),(1.54,.0585),(2.72,.0585),(2.80,.052)])
    m.blades('Canard',[(.045,.60,.72),(.17,.70,.78)],.007,'metal')
    m.hubs(.678,.014)
    for a in (0,90,180,270):
        rows = []
        for r,y,t in [(.05,2.52,0),(.094,2.55,.003),(.121,2.57,.010),(.135,2.58,.022)]:
            rows.append([point(a,r,y+s,t+d) for s,d in [(0,0),(.015,.003),(.105,.003),(.12,0),(.105,-.003),(.015,-.003)]])
        m.grid('Curled blade',rows,True,'fin',angle=20,outside='centre')
        m.strip('Blade tip',rows[-1],'fin',point(a,1,0))
    m.plan['fins'].append(('Curled blade',[(.045,2.52,2.66),(.135,2.58,2.70)],.006,[0,90,180,270]))
    m.rail(.74,1.0,.012,.004,CROSS,'steel')
    m.shoes(1.30,1.86,scale=.73)


def kh25(m):
    m.skin([*dome(.075,.078),(.17,.094),(.40,.118),(.68,.134),(.80,m.r),(3.28,m.r),
            (3.52,.118),(3.65,.092),(3.70,.070)])
    m.blades('Canard',[(.12,.80,1.10),(.27,.99,1.12)],.013)
    m.hubs(.998,.031)
    m.blades('Wing',[(.12,2.31,3.09),(.38,2.82,3.09),(.40,2.84,3.09)],.015)
    m.blades('Tab',[(.13,3.10,3.19),(.30,3.10,3.18)],.010)
    m.rail(2.3,3.196,.035,.014,CROSS)
    m.shoes(1.40,2.05,scale=1.35)


def kh29(m):
    if m.key=='kh29t':
        nose = [*dome(.125,.15),(.18,.166),(.32,m.r)]
        fore = [(.16,.29,.53),(.30,.36,.56)]
        shoulder = [(.17,.66,1.),(.37,.87,1.)]
    else:
        nose = [*dome(.10,.064),(.17,.072),(.36,.088),(.385,.10),(.57,m.r)]
        fore = [(.06,.17,.36),(.13,.23,.375),(.185,.27,.37)]
        shoulder = [(.17,.56,.90),(.37,.76,.90)]
    m.skin([*nose,(3.68,.19),(3.74,.178),(3.875,.138)])
    m.blades('Nose fin',fore,.012)
    m.blades('Canard',shoulder,.016)
    m.hubs(shoulder[0][-1]-.117,.048)
    m.blades('Wing',[(.17,2.19,3.43),(.53,3.16,3.43),(.55,3.20,3.43)],.020)
    m.blades('Tab',[(.175,3.44,3.665),(.55,3.44,3.665)],.015)
    m.rail(3.316,3.667,.050,.022,CROSS,'metal')
    m.shoes(1.4,2.6,scale=1.65)


def kh58(m):
    m.skin([*taper(1.12,m.r),(4.46,m.r),(4.62,.176),(4.8,.150)],40)
    m.blades('Wing',[(.17,2.34,3.72),(.555,3.36,3.80),(.585,3.46,3.80)],.019)
    m.blades('Tail',[(.16,4.02,4.58),(.40,4.38,4.72)],.015)
    m.hubs(4.39,.041)
    m.rail(1.66,4.30,.08,.030,(0,180))
    m.shoes(1.90,2.90,scale=1.65)


def maverick(m):
    m.skin([*dome(.062,.098),(.073,.108),(.10,.120),(.17,.141),(.26,m.r),(2.44,m.r),(2.49,.148)],40)
    m.blades('Wing',[(.13,.76,2.165),(.345,2.10,2.165),(.36,2.115,2.165)],.016)
    m.blades('Tail',[(.13,2.26,2.42),(.355,2.28,2.43)],.014)
    m.hubs(2.345,.036)
    m.rail(.64,.90,.105,.034,(90,))
    m.rail(1.30,2.12,.092,.026,(90,))
    m.rail(.77,2.14,.026,.012,CROSS,'metal')
    m.shoes(1.02,scale=1.4)


def harm(m):
    m.skin([*taper(.74,m.r,.86),(3.86,m.r),(4.17,.121)],40)
    m.blades('Wing',[(.10,1.69,2.10),(.18,1.77,2.10),(.30,1.876,2.10),(.56,2.025,2.10)],.017)
    m.blades('Tail',[(.10,3.72,4.165),(.315,3.86,4.165)],.014)
    m.hubs(1.937,.045)
    m.rail(3.72,4.16,.033,.013,CROSS)
    m.shoes(2.20,3.10,scale=1.27)


key,work = sys.argv[sys.argv.index('--')+1:][:2]
m = Shell(key,*SIZES[key])
{'vikhr':vikhr,'kh25ml':kh25,'kh29l':kh29,'kh29t':kh29,'kh58':kh58,'agm65':maverick,'agm88c':harm}[key](m)
m.export(work)

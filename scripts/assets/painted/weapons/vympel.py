"""R-series exteriors. The four Alamo variants share stations measured from the shoulder."""
IDS = ['r27r','r27er','r27t','r27et','r73','r60','r77']
import sys
from pathlib import Path
sys.path[:0] = [str(Path(__file__).resolve().parents[2]/'kit'), str(Path(__file__).resolve().parent)]
from shells import Shell, taper, dome, point, CROSS

SIZES = {'r27r':(4.,.23),'r27er':(4.78,.26),'r27t':(3.7,.23),'r27et':(4.5,.26),
         'r77':(3.6,.19),'r73':(2.9,.17),'r60':(2.095,.12)}


def alamo(m):
    short = m.key.endswith('t')
    s = -.30 if short else 0
    r, end = m.r,m.length
    nose = [*dome(.085,.081),(.096,.09),(.19,.10),(.36,.115)] if short else taper(.62,.115,.95)
    shoulder = [(1.88+s,.115),(1.975+s,r)] if r>.12 else []
    m.skin([*nose,*shoulder,(end-.053,r),(end-.015,r*.98),(end,r*.94)])
    m.blades('Strake',[(.097,.69+s,1.12+s),(.175,.80+s,1.10+s),(.19,.83+s,1.09+s)],.010)
    m.blades('Paddle',[(.098,1.675+s,1.80+s),(.445,1.605+s,1.935+s),(.486,1.76+s,1.96+s)],.017)
    m.hubs(1.742+s,.045)
    m.blades('Tail',[(r*.8,end-1.10,end-.06),(.245,end-.90,end-.035),(.375,end-.34,end-.012),(.385,end-.30,end)],.013)
    m.rail(end-1.10,end-.044,.045,.016,CROSS,'metal')
    m.shoes(2.05+s,end-1.18,scale=1.28)


def archer(m):
    m.skin([*dome(.05,.040),(.060,.046),(.12,.067),(.20,.079),(.30,.085),(2.79,.085),(2.80,.079),(2.9,.06)])
    m.blades('Vane',[(.061,.125,.153),(.102,.11,.122)],.006,'metal')
    m.blades('Strake',[(.052,.165,.315),(.104,.185,.315),(.112,.20,.312)],.008)
    m.blades('Canard',[(.06,.335,.50),(.195,.475,.515)],.009)
    m.hubs(.428,.018)
    m.blades('Wing',[(.07,2.01,2.645),(.255,2.11,2.645)],.010)
    m.blades('Tab',[(.07,2.65,2.735),(.255,2.65,2.735)],.007)
    m.rail(2.015,2.77,.018,.014,CROSS)
    m.shoes(.86,1.36,2.10,scale=.95)


def aphid(m):
    m.skin([*dome(.034,.028),(.07,.042),(.145,.056),(.22,.06),(2.02,.06),(2.095,.054)])
    m.blades('Strake',[(.04,.105,.255),(.105,.12,.245),(.112,.135,.235)],.006)
    m.blades('Canard',[(.045,.40,.527),(.148,.475,.527)],.007)
    m.hubs(.463,.018)
    m.blades('Wing',[(.045,1.32,2.09),(.195,1.85,2.09)],.009)
    for a in CROSS:
        m.plate('Tab',[point(a,d,y) for d,y in [(.15,2.04),(.20,2.045),(.20,2.092),(.15,2.092)]],.016,point(a+90,1,0),'steel',.002)
    m.rail(1.20,1.98,.023,.01)
    m.shoes(.80,1.72,1.98,scale=.72)


def adder(m):
    m.skin([*taper(.60,.095,.80),(3.55,.095),(3.6,.090)],32)
    m.blades('Wing',[(.08,2.,2.76),(.22,2.065,2.70)],.010)
    m.rail(1.40,3.52,.032,.016)
    m.shoes(1.72,1.96,3.09,scale=.93)
    m.hubs(3.405,.041,'steel')
    # Open grids with thickness so the cross pieces still read straight on.
    for a in CROSS:
        def web(start,end,edge=False):
            dy = .025 if edge else .019
            r,t = start
            u,v = end
            n = point(a,t-v,0,u-r)
            corners = [point(a,d,3.405+s*dy,b) for d,b,s in [(r,t,-1),(u,v,-1),(u,v,1),(r,t,1)]]
            m.plate('Grid frame' if edge else 'Grid web',corners,.006 if edge else .0035,n,'steel')
        for t in (-.068,.068):web((.11,t),(.37,t),True)
        for r in (.11,.37):web((r,-.068),(r,.068),True)
        for i in range(1,7):web((.11+i*.26/7,-.068),(.11+i*.26/7,.068))
        for t in (-.034,0,.034):web((.11,t),(.37,t))
    m.plan['fins'].append(('Grid frame',[(.085,3.38,3.43),(.37,3.38,3.43)],.113,CROSS))


key, work = sys.argv[sys.argv.index('--')+1:][:2]
m = Shell(key,*SIZES[key])
{'r73':archer,'r60':aphid,'r77':adder}.get(key,alamo)(m)
m.export(work)

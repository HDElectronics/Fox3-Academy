"""A-10C II with forward-folding mains, divided flaps and split outer panels."""
IDS = ['a10c']
import sys
from pathlib import Path
from math import sin, cos, tau, radians

WING = [(.47,6.867,9.93,-.48,.275),(1.02,6.867,9.93,-.48,.275),
        (2.66,6.867,9.93,-.48,.275),(3.05,6.986,9.922,-.447,.271),
        (5.02,7.18,9.798,-.212,.235),(5.13,7.191,9.791,-.2,.231),
        (8.02,7.482,9.612,.136,.172),(8.391,7.52,9.59,.178,.166),
        (8.57,7.615,9.577,.151,.135),(8.709,7.861,9.57,.07,.102),
        (8.75,8.25,9.551,-.038,.051),(8.765,8.722,9.542,-.115,.021)]
FIN = [(-.85,14.177,14.42,2.865,.031),(-.742,13.984,14.81,2.865,.071),
       (-.451,13.843,16.011,2.865,.143),(1.886,14.23,15.625,2.844,.066),
       (2.046,14.304,15.59,2.841,.056),(2.14,14.47,15.565,2.841,.045),
       (2.176,14.711,15.501,2.841,.02)]
TAIL = [(.247,14.102,15.972,-.152,.113),(2.856,14.102,15.972,-.152,.094)]
PYLONS = [-5.90,-4.80,-3.62,-1.63,-.60,0,.60,1.63,3.62,4.80,5.90]
LABELS = [f'Pylon {n+1}' for n in range(len(PYLONS))]
EXITS = [(s*1.447,13.17,.622,.22) for s in (-1,1)]


def wing(m,s,side):
    m.foil('Wing',WING,s,cut=(0,.6),gap=.423)
    for i in [0,2,4,6]:
        m.foil('Wing fixed',WING[i:i+2 if i<6 else None],s,cut=(.6,1),gap=.42)
    for i,name in [(1,'flap.'),(3,'flap.outer.'),(5,'deceleron.')]:
        pair = WING[i:i+2]
        def point(station):
            x,y,end,z,_ = station
            return (s*x,.4*y+.6*end,z)
        a,b = map(point,pair)
        axis = tuple(q-p for p,q in zip(a,b))
        if i<5:
            m.on = name+side
            m.pivot(m.on,'flaps',a,axis,radians(32),down=True)
            m.foil('Wing flap',pair,s,cut=(.602,1),gap=.372)
        else:
            # Give each half its own flat inner face and a rounded leading edge.
            for word,d in [('upper',1),('lower',-1)]:
                m.on = name+side+'.'+word
                m.pivot(m.on,'speedbrake',a,axis,-s*d*radians(57))
                rows = []
                for k in range(10):
                    x,fore,aft,z,h = (p+(q-p)*k/9 for p,q in zip(*pair))
                    rows.append([(s*x,fore+(aft-fore)*u,z+d*(.003+h*t)) for u,t in
                                 [(.603,.09),(.607,.735),(.644,.777),(.79,.5),(.905,.243),
                                  (1,.045),(1,0),(.623,0)]])
                m.grid('Wing brake',rows,True,outside='centre',angle=34)
                for row,sign in [(rows[0],-s),(rows[-1],s)]:
                    m.strip('Wing brake end',row,'skin',(sign,0,0))
        m.on = None
    for x,y,z in [(1.09,9.06,-.66),(2.799,9.06,-.653),(5.073,9,-.367)]:
        m.tube('Flap fairing',[(y-.76,.021),(y-.25,.084),(y+.12,.083),(y+.67,.031)],12,x=s*x,z=z)


def nacelle(m,s):
    x = s*1.447
    def ring(y,z,r): return [(x+r*cos(tau*i/40),y,z+r*sin(tau*i/40)) for i in range(40)]
    m.grid('Cowl',[ring(*p) for p in [(9.806,.785,.53),(9.709,.785,.539),(9.662,.785,.564),
           (9.649,.785,.604),(9.687,.784,.661),(9.783,.779,.724),(9.947,.771,.758),
           (10.381,.756,.765),(11.01,.715,.76),(12.054,.661,.744),(12.316,.637,.715),
           (12.562,.625,.661),(12.824,.621,.569),(12.971,.618,.506)]],True,outside='axis',angle=61)
    m.grid('Cowl throat',[ring(9.806,.785,.53),ring(10.13,.771,.518)],True,'steel',outside='inward')
    m.cap('Cowl face',ring(10.13,.771,.519),'dark',(0,-1,0))
    m.tube('Hub fairing',[(9.816,.022),(9.885,.099),(10.061,.164),(10.146,.165)],18,'metal',x=x,z=.771)
    m.grid('Rim',[ring(12.971,.618,.506),ring(12.976,.618,.461),ring(12.74,.621,.453)],
           True,'metal',outside='inward',caps=(None,'dark'))
    m.tube('Cowl exit',[(12.708,.321),(12.941,.305),(13.17,.223)],26,'metal',x=x,z=.622,caps=(None,'dark'))
    m.foil('Mount',[(.368,9.959,13.74,.38,.104),(.659,10.06,13.045,.421,.205),
                    (.995,10.421,12.24,.512,.124)],s)


if __name__ == '__main__':
    sys.path.insert(0,str(Path(__file__).resolve().parents[2] / 'kit'))
    from shapes import Model,monotone
    from running import gear
    from airframe import SIDES, fuselage
    import numpy as np
    m = Model('a10c',16.26)
    glass = [(1.577,.177,.041,.395),(1.811,.338,.197,.417),(2.22,.411,.513,.456),
             (2.666,.463,.795,.524),(2.97,.478,.837,.569),(3.381,.476,.761,.621),
             (3.843,.455,.635,.706),(4.391,.419,.351,.824),(4.818,.356,.095,.905)]
    fuselage(m,[(.19,.034,-.418,-.344),(.23,.134,-.504,-.234),(.369,.288,-.595,-.075),
                (.701,.431,-.682,.109,-.244,.927,.84),(1.149,.566,-.76,.271,-.211,.89,.69),
                (1.699,.629,-.826,.449,-.173,.832,.51),(1.942,.651,-.838,.466,-.15,.776,.48),
                (2.091,.662,-.84,.488,-.14,.726,.451),(3.098,.685,-.841,.58,-.12,.72,.45),
                (3.874,.685,-.834,.679,-.11,.737,.45),(4.023,.685,-.828,.731,-.1,.75,.45),
                (4.591,.685,-.825,.839,-.08,.78,.45),(4.961,.685,-.82,.973,-.08,.8,.45),
                (6.01,.685,-.801,.933,-.054,.8,.45),(8.01,.685,-.744,.827,-.051,.75,.5),
                (10.29,.671,-.642,.696,-.021,.76,.6),(12.88,.537,-.519,.546,0,.85,.8),
                (14.26,.452,-.446,.473),(15.48,.366,-.386,.364),(16.07,.169,-.213,.171),
                (16.191,.049,-.069,.051)],glass,[(2.865,.111,-.226),(4.731,.105,0)],
              [(3.122,1.138,.97)],(2.091,3.874,.061))
    m.tube('Tail light',[(16.141,.047),(16.26,.033)],10,'chrome',caps=(None,'steel'))
    m.tube('Chin fairing',[(.201,.13),(.563,.173),(1.13,.218),(1.739,.203),(2.33,.119)],20,
           x=-.09,z=-.699,caps=('steel',None))
    m.tube('Chin cap',[(0,.103),(.025,.116),(.35,.112)],24,'steel',x=-.09,z=-.727,caps=('steel',None))
    for name,x in zip(LABELS,PYLONS):
        r = abs(x)
        front = 7.35 if r<1 else 6.97 if r<2 else 6.796+.10*(r-3)
        top = -.638 if r<2 else -.62+.115*(r-2.95)
        foot = -1.062 if r<2 else -.968+.115*(r-3.62)
        m.plate(name,[(x,front,foot+.121),(x,front+.122,foot),(x,front+1.949,foot),
                      (x,front+2.108,foot+.115),(x,front+2.04,top),(x,front+.325,top)],.123,(1,0,0),bevel=.016)
        m.box('Shoe',(x,front+1.012,foot+.003),(.154,1.574,.037),'steel',.008)
        for y in (front+.492,front+1.568):
            m.box('Lug',(x,y,foot+.052),(.223,.14,.097),'metal',.011)
    for s,side in SIDES:
        wing(m,s,side)
        nacelle(m,s)
        m.foil('Fin',FIN,s,upright=True,gap=.317)
        m.foil('Tailplane',TAIL,s,gap=.32)
        m.plate('Fillet',[(s*.566,8.132,-.345),(s*1.124,9.714,-.412),
                          (s*.561,10.641,-.423)],.154,(0,0,1),bevel=.031)
        m.tube('Fin fairing',[(14.051,.026),(14.43,.104),(15.493,.055)],14,x=s*2.84,z=-.14)
        # A post follows each edge of the flat central windscreen.
        ys = np.linspace(1.73,2.699,10)
        tab = np.array(glass)
        for y0,(w,h,z),y1,(w1,h1,z1) in zip(ys,monotone(tab[:,0],tab[:,1:],ys),ys[1:],monotone(tab[:,0],tab[:,1:],ys[1:])):
            m.rod('Post',(s*.204,y0,z+h*(1-(.204/w)**2)**.5),
                  (s*.204,y1,z1+h1*(1-(.204/w1)**2)**.5),.03,seg=8,caps=False)
        pod = [(5.851,.054,-.854,.054),(5.987,.172,-.858,.171),(6.19,.241,-.824,.269),
               (6.53,.303,-.785,.337),(6.938,.327,-.726,.391),(7.85,.326,-.687,.359),
               (8.704,.286,-.601,.26),(9.34,.169,-.561,.141),(9.61,.034,-.583,.038)]
        m.grid('Wheel pod',[[(s*2.595+w*cos(i*tau/28),y,z+h*sin(i*tau/28)) for i in range(28)]
                           for y,w,z,h in pod],True,angle=57,outside='axis',caps=('skin','skin'))
        gear(m,side,(s*2.62,8.10,-.50),(s*2.62,8.26,-1.94),.48,.26,radians(77),stays=True)
        m.on = 'gear.'+side
        m.rod('Scissor',(s*2.44,8.15,-.76),(s*2.44,8.04,-1.31),.046,mat='hub')
        m.rod('Scissor',(s*2.44,8.04,-1.31),(s*2.44,8.26,-1.80),.046,mat='hub')
        m.on = None
    gear(m,'nose',(.31,3.203,-.776),(.35,3.08,-2.075),.345,.22,1.71,brace=(.31,2.29,-.791),
         door=[(.099,2.439,-.819),(.099,3.33,-.819),(.017,3.33,-1.191),(.017,2.439,-1.191)])
    for y,z,h in [(6.22,.893,.29),(12.37,-.46,-.49),(12.74,-.48,-.38),(13.106,-.45,-.497)]:
        m.plate('Blade',[(0,y,z),(0,y+.101,z+h),(0,y+.251,z+h),(0,y+.263,z)],.032,(1,0,0),bevel=.007)
    m.finish(sys.argv[-1],texels=3072,margin=.00188,ao=1440,ao_dist=.75,cull=False,far=2860)

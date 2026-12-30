"""LAU-131 carriage pod and Litening exterior."""
IDS = ['apkws','tgp']
import sys
from math import sin,cos,tau,pi,radians,sqrt
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
sys.path[:0] = [str(Path(__file__).resolve().parents[2]/'kit'), str(Path(__file__).resolve().parent)]
from shells import Shell

SIZES = {'apkws': (1.55,.256), 'tgp': (2.20,.406)}


def carriage(m):
    # Constrained triangulation keeps the seven loops cut right through the plate.
    front, hole, deep = .03,.0355,.198
    m.skin([(front,.122),(.044,.128),(.082,.128),(1.493,.128),(1.537,.128),(1.55,.122)],
           36,lip=False,front=None,back='metal')
    centres = [(.080*sin(k*pi/3),.080*cos(k*pi/3)) for k in range(6)]+[(0,0)]
    vertices,edges = [],[]
    for (x,z),r,n in [((0,0),.122,36)]+[(c,hole,16) for c in centres]:
        start = len(vertices)
        vertices.extend(Vector((x+r*sin(tau*i/n),z-r*cos(tau*i/n))) for i in range(n))
        edges.extend((start+i,start+(i+1)%n) for i in range(n))
    flat,_,triangles,*_ = delaunay_2d_cdt(vertices,edges,[],0,1e-6)
    outside = []
    for triangle in triangles:
        mid = sum((flat[i] for i in triangle), Vector((0,0)))/3
        if all((mid-Vector(c)).length>hole*cos(pi/16) for c in centres):outside.append(triangle)
    m.add('Plate',[(x,front,z) for x,z in flat],outside,[[tuple(flat[i]) for i in f] for f in outside],
          'metal',flip=lambda p:(0,-1,0))
    for i,(x,z) in enumerate(centres):
        m.share,m.slot = 'tube',0
        m.tube(f'Tube opening {i}',[(front,hole),(front+.006,.0348),(deep,.0348)],16,'dark',
               caps=(None,'dark'),x=x,z=z,inward=True)
        m.tube('Cap',[(0,.011),(.004,.018),(.014,.025),(.031,.028),(.178,.030)],12,'cap',
               caps=('cap',None),x=x,z=z)
        m.tube('Rear socket',[(1.55,.036),(1.552,.033),(1.551,.03)],14,'steel',caps=(None,'dark'),x=x,z=z)
        m.share = None
    m.eyes(.58,.936)
    m.shoes(.758,scale=1.16)
    m.plan.update(open=deep,end='Tube opening',centres=centres)


def litening(m):
    # Head tilted down; circular bezel around two flat windows with clipped corners.
    m.skin([(.183,.179),(.217,.188),(.229,.201),(.472,.203),(.493,.201),(.508,.203),
            (1.6,.203),(1.612,.185),(1.697,.185),(1.709,.203),(1.86,.201),(2.12,.175),(2.2,.15)],
           36,lip=False,back='steel')
    tilt = radians(10)
    def face(x,z,d):return (x,.192-d*cos(tilt)-z*sin(tilt),z*cos(tilt)-d*sin(tilt))
    normal = (0,-cos(tilt),-sin(tilt))
    def ring(d,r):return [face(r*sin(i*pi/16),r*cos(i*pi/16),d) for i in range(32)]
    rows = [ring(d,sqrt(.199**2-d*d)) for d in (.163,.143,.115,.079,.041,0,-.044,-.085,-.14)]
    m.grid('Ball',rows,True,'skin',outside=lambda p:(p[0],p[1]-.192,p[2]))
    m.grid('Bezel',[rows[0],ring(.171,.105),ring(.171,.098),ring(.167,.094)],True,'metal',
           angle=27,outside=lambda p:normal)
    m.cap('Window plate',ring(.167,.094),'steel',normal)
    for name,x0,x1,z0,z1,b in [('Wide',-.081,.028,-.059,.059,.017),('Narrow',.039,.084,-.034,.034,.010)]:
        cut = [(x0+b,z0),(x1-b,z0),(x1,z0+b),(x1,z1-b),(x1-b,z1),(x0+b,z1),(x0,z1-b),(x0,z0+b)]
        m.plate(name+' seal',[face(x,z,.168) for x,z in cut],.004,normal,'rubber')
        m.plate(name+' window',[face(.88*x+.06*(x0+x1),.88*z,.17) for x,z in cut],.003,normal,'window')
    for s in (-1,1):
        m.rod('Trunnion',(s*.183,.194,0),(s*.203,.194,0),.052,.043,20,'metal')
        m.rod('Button',(s*.20,.194,0),(s*.205,.194,0),.026,seg=14,mat='steel')
    m.eyes(.95,1.306)
    m.shoes(1.13,scale=1.37)
    m.plan.update(end='Body back',ball=True)


key,work = sys.argv[sys.argv.index('--')+1:][:2]
m = Shell(key,*SIZES[key])
(carriage if key=='apkws' else litening)(m)
m.export(work)

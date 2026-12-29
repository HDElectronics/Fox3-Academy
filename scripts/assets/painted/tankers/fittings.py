"""Tanker exterior kit. The tail plane of each wing pod is also the lesson's hose origin."""
import numpy as np
from airframe import SIDES
from shapes import ellipse


def fuselage(m,sections):
    m.body('Body',[ellipse(*a) for a in sections],around=4,step=.421,caps=('skin','skin'))


def lifting(m,wing,tail,fin,tracks):
    m.foil('Fin main',fin,upright=True,gap=.581)
    for s,word in SIDES:
        m.foil('Wing '+word,wing,s,gap=.751)
        m.foil('Tailplane '+word,tail,s,gap=.602)
        for x in tracks:
            y,z,h = [np.interp(x,[a[0] for a in wing],[a[k] for a in wing]) for k in (2,3,4)]
            m.tube('Track',[(y-2.47,.024),(y-1.48,.128),(y-.49,.156),(y+.29,.041)],
                   12,x=s*x,z=z-h*.64,squash_=1.34,caps=('skin','skin'))
        x,y,_,z,_ = wing[-1]
        m.tube('Nav light',[(y,.026),(y+.12,.081),(y+.39,.072)],10,x=s*(x-.062),z=z,
               caps=('skin','skin'))


def mount(m,x,y,z,top,w=.27,length=2.12):
    m.plate('Mount',[(x,y,z),(x,y+length,z),(x,y+length+.43,top),(x,y+.39,top)],
            w,(1,0,0),bevel=.052)


def pod(m,x,end,z,top,word=None,length=4.87,r=.467):
    m.tube('Pod',[(end-length*a,r*v) for a,v in [(1,.053),(.977,.453),(.92,.783),
           (.82,.939),(.68,1),(.243,1),(.122,.923),(.041,.764),(.018,.703),(0,.702)]],
           30,x=x,z=z,caps=('skin',None))
    m.tube('Socket',[(end-.33,r*.659),(end-.052,r*.71),(end+.018,r*.702)],28,'metal',x=x,z=z)
    m.tube('Socket shadow',[(end-.542,r*.434),(end-.234,r*.523),(end+.018,r*.653)],28,
           'dark',caps=('dark',None),x=x,z=z,inward=True,solid=False)
    m.tube('Socket rim',[(end+.018,r*.702),(end+.022,r*.65)],28,'steel',x=x,z=z)
    mount(m,x,end-.746*length,z+.55*r,top,.206,.482*length)
    if word: m.pivot('hose.'+word,'hose',(x,end,z),(0,0,1),0)


def nacelle(m,x,y,z,top,r,short=False):
    def band(name,rows,mat='skin',**kw):
        m.tube(name,[(y+a*r,k*r) for a,k in rows],36,mat,x=x,z=z,**kw)
    band('Rim',[(.264,.843),(.07,.864),(0,.896),(-.015,.931),(.027,.967),(.16,.995),(.32,1.016)],'metal')
    band('Inlet',[(.212,.86),(.58,.817),(.92,.77)],'dark',inward=True)
    band('Inlet shadow',[(.914,.779),(.97,.779)],'dark',caps=('dark',None))
    end = 2.882 if short else 4.18
    band('Cowling',[(.271,1.015),(.71,1.043),(1.212,1.053),(end-.661,1.011),
                     (end-.097,.889),(end,.882)])
    band('Skirt',[(end-.048,.887),(end+.07,.869),(end+.141,.812)],'steel')
    band('Skirt lining',[(end-.65,.782),(end+.141,.811)],'dark',inward=True,caps=('dark',None))
    band('Exhaust',[(end-.708,.517),(end+.13,.54),(end+.75,.441),(end+1.02,.413)],'metal')
    band('Recess',[(end+.18,.35),(end+1.02,.414)],'dark',inward=True,caps=('dark',None))
    band('Plug',[(end+.18,.225),(end+1.01,.194),(end+1.35,.026)],'steel',caps=(None,'steel'))
    m.plate('Mount',[(x,y+1.31*r,z+.79*r),(x,y+2.01*r,z+1.06*r),(x,y+3.18*r,top),
            (x,y+6.41*r,top),(x,y+3.5*r,z+.54*r)],.328,(1,0,0),bevel=.067)

"""Shared surface details for the three large aircraft."""
import numpy as np
from paint import hexc, smooth, save_model, star_bar
from sprays import foils, seams
from stains import materials, weather
from markings import stencil


def panels_and_tracks(c,wing,tail,fin,frames,bands,base,belly):
    x,y,z = c.P.T
    nx,ny,nz = c.N.T
    c.col[:] = hexc(base)
    c.col += (hexc(belly)-c.col)*smooth(-.06,-.84,nz)[:,None]
    seams(c,'Body',frames,bands,scale=2.37)
    edges = np.zeros_like(x)
    for name,rows,step in [('Wing',wing,1.687),('Fin main',fin,1.267),('Tailplane',tail,1.256)]:
        ribs = np.arange(rows[0][0]+.521,rows[-1][0]-.345,step)
        edges += foils(c,name,rows,ribs,vertical=name=='Fin main',scale=2.34,flap=.72)
    for name in ['Sponson','Belly','Saddle','Tail bullet','Fin root','Tail cabin']:
        a = c.on(name)
        if a.any():
            for t in np.arange(y[a].min()+.63,y[a].max(),1.63): c.frame(a,t,depth=.742,rivets=.083)
    for s in [-1,1]:
        top = c.on('Body') & (nz>.51)
        low = c.on('Body','Belly') & (nz<-.51)
        for b in [.48,1.13]:
            c.seg(top,(1,0),[(frames[1],s*b),(frames[-3],s*b)],depth=.56,rivets=.072)
            c.seg(low,(1,0),[(frames[1],s*b),(frames[-4],s*b)],depth=.56,rivets=.072)
        for t in frames[3:-4:2]:
            c.panel(low,(1,0),t+.11,s*.721-.154,t+.726,s*.721+.154,r=.082,tone=-.043)
    materials(c)
    c.col[c.on('Nav light') & (x<0)] = hexc('#a22b25')
    c.col[c.on('Nav light') & (x>0)] = hexc('#227d63')
    return edges


def glazing(c,rects):
    """Project windows by transverse station and height to wrap around the nose.
    Each tuple gives relative aft stations at the sill, height range, and lean at each post.
    """
    x,y,z = c.P.T
    a = c.on('Body') & (abs(x)>.046)
    for y0,y1,z0,z1,l,r in rects:
        f = (z-z0)/(z1-z0)
        d = np.minimum(np.minimum(y-y0-l*f,y1+r*f-y),np.minimum(z-z0,z1-z))
        frame = a & (d>-.029)
        pane = a & (d>=0)
        c.col[frame] = hexc('#464c4e')
        c.col[pane] = hexc('#15232c') + f[pane,None]*hexc('#223642')
        c.rough[pane] = .124
        c.metal[pane] = .43
        c.h[frame] -= .0022


def crew(c,doors,ports):
    x,y,z = c.P.T
    side = c.on('Body') & (abs(c.N[:,0])>.45)
    for a,b,w,h in doors:
        c.panel(side,(1,2),a,b,a+w,b+h,r=.157,depth=1.36,tone=-.035,screws=0)
        c.panel(side,(1,2),a+.073,b+.48*h,a+.227,b+.48*h+.07,r=.032,screws=0,fill=hexc('#494947'))
        for t in [.18,.48,.86]:
            c.panel(side,(1,2),a+w-.113,b+h*t,a+w+.05,b+h*t+.073,r=.021,tone=-.23)
    for a,b,r in ports:
        lens = np.hypot(y-a,z-b)
        c.col[side & (lens<r+.032)] = hexc('#595c5e')
        c.col[side & (lens<r)] = hexc('#222c31')
        c.rough[side & (lens<r)] = .177


def pod_paint(c,ends):
    x,y,z = c.P.T
    for x0,end,length in ends:
        a = c.on('Pod') & (abs(abs(x)-x0)<.72)
        for k in (.044,.117,.34,.57,.85): c.frame(a,end-length*k,rivets=.07)
        c.col[a & (abs(y-end+.697*length)<.058)] = hexc('#515459')
        c.col[a & (abs(y-end+.193*length)<.037)] = hexc('#e2d6ab')
        c.col[a & (y>end-.119)] = hexc('#414346')
        c.seg(a & (c.N[:,2]<-.5),(1,0),[(end-3.41,x0),(end-.32,x0)],depth=1.1,rivets=.073)


def cowls(c,engines):
    x,y,z = c.P.T
    for xx,a,b,r in engines:
        cowling = c.on('Cowling') & (abs(abs(x)-xx)<r*1.2)
        for k in [.359,.72,1.517,2.188,2.641,3.961]: c.frame(cowling,a+k*r,rivets=.067)
        for h in [-.67,.067,.57]:
            c.seg(cowling,(1,2),[(a+.37*r,b+h*r),(a+4.1*r,b+h*r)],depth=.81,rivets=.062)
        c.panel(cowling,(1,2),a+.831*r,b-.49*r,a+1.274*r,b-.146*r,r=.087,tone=-.063)
        c.col[cowling & (abs(y-a-.397*r)<.029)] = hexc('#913f39')
    c.col[c.on('Rim')] = hexc('#bdbcb8')
    c.col[c.on('Exhaust')] = hexc('#716962')


def usa(c,side,flag,wing):
    x,y,z = c.P.T
    ink = hexc('#333d42')
    for s in [-1,1]:
        m = c.on('Body') & (c.N[:,0]*s>.41)
        c.stamp(m,(1,2),side,(2.62,1.31),star_bar(),flip=s>0)
        f = c.on('Fin main') & (c.N[:,0]*s>.65)
        stencil(c,f,(1,2),flag,'FX',.84,ink,flip=s>0)
        stencil(c,f,(1,2),(flag[0]-.184,flag[1]-.772),'AIR REFUELING',.158,ink,flip=s>0)
    a = c.on('Wing') & (x*c.N[:,2]<0)
    for s in [-1,1]: c.stamp(a,(0,1),(s*wing[0],wing[1]),(3.012,1.506),star_bar(),turn=np.pi)


def export(c,stem,length,span,edges):
    c.line *= .57
    weather(c,2.65,.832,edges=edges)
    c.ao = np.clip(c.ao,.23,1)
    save_model(stem+'.glb',c.d,c.save(stem,q=90,qh=84,qo=81),length,span)

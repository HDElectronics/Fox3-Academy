"""Airframe paint: sprayed fields in drawing space, fastened skins and markings."""
from math import sin, cos, pi
import numpy as np
from PIL import Image, ImageDraw
from paint import hexc, smooth, fbm
from markings import stencil
from stains import weather, materials


def national(china=False):
    red, gold, white = '#b62d29','#e3b73d','#efe7d4'
    im = Image.new('RGBA',(768 if china else 384,384))
    d = ImageDraw.Draw(im)
    cx = im.width//2
    if china:
        d.rectangle((14,151,754,237),fill=gold)
        d.rectangle((22,161,746,227),fill=red)
    for r,color in ([(182,gold),(156,red)] if china else [(184,red),(170,white),(141,red)]):
        d.polygon([(cx+r*k*sin(i*pi/5),201-r*k*cos(i*pi/5)) for i in range(10)
                   for k in [1 if i%2==0 else .382]], fill=color)
    if china:
        for line in [[(369,173),(364,201),(345,220)],[(387,170),(399,202),(418,221)],[(348,243),(417,243)]]:
            d.line(line, fill=gold,width=9)
    return im


def spray(c, palette, fields, level=.12, softness=.16, seed=4):
    """Overlapping soft-edged lobes, perturbed in 3D so patches wrap around seams."""
    x,y,z = c.P.T
    c.col[:] = hexc(palette[0])
    jitter = c.field(lambda p: fbm(p,.82,4,seed))-.5
    top = smooth(level-.22, level+.05, z+.47*c.N[:,2]+.32*jitter)
    top[c.on('Wing','Tailplane','Canard')] = smooth(-.24,.24,c.N[c.on('Wing','Tailplane','Canard'),2])
    for i,color in enumerate(palette[1:]):
        a = np.ones_like(x) if i==0 else np.zeros_like(x)
        if i:
            for cx,cy,w,h,angle in fields[i-1]:
                co,si = cos(angle),sin(angle)
                idx = (abs(x-cx)<w+h+1)&(abs(y-cy)<w+h+1)
                u,v = x[idx]-cx,y[idx]-cy
                dist = (np.hypot((u*co-v*si)/w,(v*co+u*si)/h)-1)*min(w,h)
                a[idx] = np.maximum(a[idx],smooth(softness,-softness,dist+jitter[idx]*1.37))
        c.col += (hexc(color)-c.col)*(a*top)[:,None]


def panels(c, mask, cuts, spread=.045, seed=71):
    sub = np.flatnonzero(mask)
    key = np.zeros(len(sub),'i4')
    for coord, breaks in cuts:
        key = (key*43 + np.searchsorted(breaks,coord[sub]))%4093
    rng = np.random.default_rng(seed)
    c.col[sub] *= 1+rng.uniform(-spread,spread,4093)[key,None]
    c.rough[sub] += rng.uniform(-.075,.075,4093)[key]


def foils(c, name, sections, ribs, *, vertical=False, flap=.77, fold=None, scale=1):
    """Rib joints, hinge lines, hatches and double fasteners, following the actual taper."""
    mask = c.on(name)
    x,y,z = c.P.T
    v = z if vertical else abs(x)
    q,le,te = zip(*sections)
    def edge(t,values): return np.interp(t,q,values)
    u = np.zeros_like(y)
    base = edge(v[mask],le)
    u[mask] = (y[mask]-base)/np.maximum(.04,edge(v[mask],te)-base)
    axes = (2,1) if vertical else (0,1)
    strips = [.115,.32,.535,flap]
    panels(c,mask,[(x,[0]),(v,ribs),(u,strips),(c.N[:,2 if not vertical else 0],[0])],.047)
    for s in ((1,) if vertical else (-1,1)):
        a = mask if vertical else mask & (s*x>0)
        def pt(t,k): return (s*t, edge(t,le)*(1-k)+edge(t,te)*k)
        def along(k): return [pt(t,k) for t in q]
        for k in strips:
            c.seg(a,axes,along(k),depth=1.25 if k in (.115,flap) else .63,
                  width=(.012 if k==flap else .006)*scale,rivets=.034*scale,size=.0035*scale)
        for k in (.21,.428,.658,.891): c.rows(a,axes,along(k),.031*scale,size=.0032*scale)
        for j,t in enumerate(ribs):
            hard = t==fold
            c.seg(a,axes,[pt(t,0 if hard else .116),pt(t,1 if hard or j==len(ribs)-2 else flap)],
                  depth=1.43 if hard else .71,width=(.026 if hard else .006)*scale,rivets=.035*scale)
            if j and not vertical:
                r = (t+ribs[j-1])*.5
                c.rows(a,axes,[pt(r,.12),pt(r,.985)],.033*scale)
                if j%2:
                    xx,yy = pt(r,.413 if j%4==1 else .64)
                    w = min(.14*scale,(t-ribs[j-1])*.31)
                    c.panel(a,axes,xx-w,yy-.105*scale,xx+w,yy+.105*scale,r=.055*scale,tone=-.052)
        if name=='Wing':
            for t,k in [(ribs[1],.88),(ribs[-2],.885),(ribs[2],.067)]:
                stencil(c,a & (c.N[:,2]>.5),axes,pt(t,k),'NO STEP',.058*scale,
                        hexc('#36444a'),turn=pi,flip=True,alpha=.8)
    return mask*smooth(.023,.003,u)


def seams(c, name, frames, bands, *, doors=(), scale=1):
    skin = c.on(name,mat='skin')
    x,y,z = c.P.T
    panels(c,skin,[(y,frames),(z,[h for h,a,b in bands]),(x,[0])],.039)
    for j,a in enumerate(frames):
        c.frame(skin,a,depth=.95 if j%3==0 else .68,rivets=.032*scale)
        if j: c.frame(skin,(a+frames[j-1])/2,depth=0,rivets=.035*scale,offset=.01*scale)
    side = skin & (abs(c.N[:,0])>.38)
    for h,a,b in bands:
        c.seg(side,(1,2),[(a,h),(b,h)],width=.006*scale,depth=.73,rivets=.035*scale)
    for i,(a,h,w,d) in enumerate(doors):
        c.panel(side,(1,2),a,h,a+w,h+d,r=.045*scale,tone=.045*(-1)**i)


def service(c, y, z, width=.17):
    """Sill warning, rescue arrow and a maintenance stencil, oriented on each side."""
    im = Image.new('RGBA',(200,175))
    d = ImageDraw.Draw(im)
    for a,col in [(0,'#e9dbba'),(12,'#b53326'),(37,'#dfcba4')]:
        d.polygon([(a,171-a*.5),(199-a,171-a*.5),(100,a*1.25)],fill=col)
    arrow = Image.new('L',(240,60))
    ImageDraw.Draw(arrow).polygon([(0,30),(71,0),(71,18),(235,18),(235,42),(71,42),(71,60)],fill=255)
    for s in [-1,1]:
        a = c.on('Body') & (c.P[:,0]*s>0) & (abs(c.N[:,0])>.35)
        c.stamp(a,(1,2),(y,z),(width,width*.87),im,alpha=.93)
        c.stamp(a,(1,2),(y-.36,z),(.31,.09),arrow,hexc('#e6b942'))
        stencil(c,a,(1,2),(y-.37,z-.10),'RESCUE',.042,hexc('#353a3a'),flip=s>0)


def insignia(c, fin, wing, china=False):
    symbol = national(china)
    for name,axes,(u,v,r) in [('Fin ',(1,2),fin),('Wing',(0,1),wing)]:
        for s in [-1,1]:
            m = c.on(name) & (s*c.P[:,0]>0)
            if name=='Fin ': m &= c.N[:,0]*s>.5
            c.stamp(m,axes,(u if name=='Fin ' else u*s,v),(2*r if china else r,r),symbol,
                    alpha=.95,turn=0 if name=='Fin ' else pi,flip=s>0)


def finish(c, edges, scale=1, strength=1):
    x,y,z = c.P.T
    materials(c)
    c.col[c.on('Nav light') & (x<0)] = hexc('#ae221e')
    c.col[c.on('Nav light') & (x>0)] = hexc('#137859')
    c.col[c.on('Petal')] *= 1.31
    c.col[c.on('Petal joint')] *= .59
    c.col[c.on('Canopy bow','Canopy sill')] *= .78
    c.col[c.on('Optical ball')] = hexc('#344548')
    c.col[c.on(mat='hub')] = hexc('#557361')
    # Keep the wash lighter than the hardware, especially at reduced resolutions.
    c.line *= .74
    weather(c,scale,strength,edges=edges)
    dirty = c.field(lambda p: fbm(p,(18/scale,1.55/scale,18/scale),4,14))
    grime = smooth(.49,.81,dirty)*smooth(-.1,-.81,c.N[:,2])*smooth(4*scale,10*scale,y)
    c.col *= (1-.32*grime)[:,None]
    c.rough -= .14*grime
    c.ao = np.clip(c.ao,.22,1)

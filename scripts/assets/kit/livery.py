"""Paint in airframe coordinates. Panel courses follow the edges of the actual foils."""
import numpy as np
from PIL import Image, ImageDraw
from markings import stencil, star_bar
from paint import Canvas, fbm, hexc, smooth, save_model
from stains import materials, weather

PLAN, SIDE = (0,1), (1,2)
TOP = dict(turn=np.pi, flip=True)
INK = hexc('#29323c')


class Livery(Canvas):
    def __init__(self, src, size, top, middle, bottom):
        super().__init__(src,int(size))
        self.x,self.y,self.z = self.P.T
        self.nx,self.ny,self.nz = self.N.T
        self.ax = abs(self.x)
        self.body = self.on('Fuselage','Deck','Intake','Boom','Spine') & self.on(mat='skin')
        self.rng = np.random.default_rng(19)
        self.fade = self.field(lambda p: fbm(p,1.3,3,23))-.5
        self.col[:] = hexc(bottom)
        self.mix(middle,smooth(-.72,-.23,self.nz+self.fade*.42))
        self.mix(top,smooth(.12,.54,self.nz+self.fade*.64))

    def mix(self, colour, mask):
        self.col += (hexc(colour)-self.col)*mask[:,None]

    def sheets(self, mask, *cuts, variation=.046):
        keys = np.zeros(mask.sum(), 'i4')
        for axis, joints in cuts:
            keys = keys*61 + np.searchsorted(joints,axis[mask]).astype('i4')
        idx = keys%4099
        self.col[mask] *= (1+self.rng.uniform(-variation,variation,4099).astype('f4')[idx,None])
        self.rough[mask] += self.rng.uniform(-.074,.074,4099).astype('f4')[idx]

    def hull(self, frames, levels, stringers, doors, lid, nose=0, cone='#767a7d'):
        """Fuselage panels, side doors and top hatches. Door tuples are centre and size."""
        main = self.body & (self.y>=nose)
        self.col[self.on('Fuselage') & ~main] = hexc(cone)
        self.sheets(main,(self.y,frames),(self.z,levels),(self.x,[0]))
        for a in frames:
            self.frame(self.body,a,depth=1.06 if a==nose else .84,rivets=.032)
        for a,b in zip(frames,frames[1:]):
            self.frame(self.body,(a+b)*.5,depth=0,rivets=.033)
        for s in (-1,1):
            side = main & (s*self.nx>.48) & (s*self.x>0)
            for z in levels:
                self.seg(side,SIDE,[(frames[0],z),(frames[-1],z)],depth=.83,rivets=.03)
            self.doors(side,SIDE,doors)
            for up in (-1,1):
                face = main & (up*self.nz>.52) & (s*self.x>0)
                for x,y0,y1 in stringers:
                    self.seg(face,PLAN,[(s*x,y0),(s*x,y1)],depth=.75,rivets=.032)
                if up==1:
                    self.doors(face,PLAN,[(s*x,y,w,h) for x,y,w,h in lid])
                else:
                    self.doors(face,PLAN,[(s*x,y,w,h) for x,y,w,h in lid[1::2]])

    def doors(self, face, axes, doors):
        for a,b,w,h in doors:
            self.panel(face,axes,a-w/2,b-h/2,a+w/2,b+h/2,tone=self.rng.uniform(-.065,.055))

    def foil(self, name, stations, ribs, hinge=.76, vertical=False, hatches=(), cut=None,
             step_label='NO STEP'):
        mask = self.on(name)
        span,fore,aft,*_ = np.array(stations).T
        q = self.z if vertical else self.ax
        at = q[mask]
        start = np.interp(at,span,fore)
        u = np.zeros_like(q)
        u[mask] = (self.y[mask]-start)/np.maximum(.06,np.interp(at,span,aft)-start)
        courses = [.135,.306,.466,.621,hinge]
        self.sheets(mask,(q,ribs),(u,courses),(self.x,[0]),variation=.052)
        axes = (2,1) if vertical else PLAN
        for s in (-1,1):
            face = mask & (self.x*s>0)
            def pt(a,k):
                lead = np.interp(a,span,fore)
                return (a if vertical else a*s,lead+(np.interp(a,span,aft)-lead)*k)
            def course(k,abc): return [pt(a,k) for a in abc]
            for i,k in enumerate(courses):
                hard = i==4 or (i==0 and name=='Wing')
                self.seg(face,axes,course(k,span),depth=1.32 if hard else .72,
                         width=.013 if hard else .005,rivets=.032)
            for k in (.22,.385,.545,.69,.9): self.rows(face,axes,course(k,span),.032)
            for i,a in enumerate(ribs):
                self.seg(face,axes,[pt(a,.134),pt(a,hinge)],depth=.83,rivets=.029)
                self.rows(face,axes,[pt(a,.79),pt(a,.985)],.032)
                b = (a+(ribs[i-1] if i else span[0]))*.5
                self.rows(face,axes,[pt(b,.15),pt(b,.75)],.03)
            if cut:
                for a in cut: self.seg(face,axes,[pt(a,hinge),pt(a,1)],depth=1.4,width=.014)
            self.doors(face,axes,[(*pt(a,k),w,h) for a,k,w,h in hatches])
            if name=='Wing':
                for a in ribs[::2]:
                    for k in (.09,.845):
                        stencil(self,face & (self.nz>0),PLAN,pt(a+.06,k),step_label,.055,INK,alpha=.78,**TOP)
        return u

    def vent(self, mask, axes, a, b, count=7, width=.24, pitch=.043, rake=.024):
        for i in range(count):
            y = b+i*pitch
            self.seg(mask,axes,[(a-width/2,y),(a+width/2,y+rake)],width=pitch*.53,depth=1.2,tint=.82)

    def strip_light(self, mask, y, z, length=.61):
        self.panel(mask,SIDE,y-length/2,z-.037,y+length/2,z+.037,r=.01,
                   depth=1.23,screws=0,fill=hexc('#bbb990'))

    def finish_skin(self, chord, exits, mouth=None):
        edge = self.on('Wing')*smooth(.018,.002,chord)
        if mouth: edge += self.on('Intake')*smooth(mouth+.21,mouth,self.y)
        weather(self,1.15,.94,edges=edge)
        wash = self.field(lambda p: fbm(p,(19,1.2,19),4,12))
        grime = smooth(.48,.82,wash)*smooth(-.3,-.85,self.nz)*self.body
        self.col *= (1-.32*grime)[:,None]
        self.rough -= .145*grime
        materials(self)
        self.col[self.on('Hook shaft') & (self.y%.42<.21)] = hexc('#21242a')
        self.col[self.on('Canopy sill','Canopy bow')] *= .76
        if mouth:
            inside = self.on('Recess')
            self.col[inside] = (.045+.53*smooth(mouth+1.24,mouth+.08,self.y[inside]))[:,None]
        for x,y,z,_ in exits:
            mt = self.on('Petal','Collar')
            if x: mt &= self.x*x>0
            angle = np.arctan2(self.z[mt]-z,self.x[mt]-x)
            t = smooth(y-.68,y,self.y[mt])
            self.col[mt] *= (1.18+.125*np.cos(5*angle)-.39*t)[:,None]
            self.col[mt] += (hexc('#504e60')-self.col[mt])*t[:,None]*.36
            self.frame(mt,y-.58,rivets=.052)
            self.frame(mt,y-.64,rivets=0)
        self.ao = np.clip(self.ao,.23,1.)

    def rescue(self, y, z, french=False):
        arrow = Image.new('L',(400,120))
        ImageDraw.Draw(arrow).polygon([(0,34),(268,34),(268,0),(399,59),(268,119),(268,85),(0,85)],255)
        tri = Image.new('RGBA',(160,142))
        draw = ImageDraw.Draw(tri)
        for d,colour in [(1,'#ddd8c4'),(8,'#983e32'),(23,'#dcceac')]:
            draw.polygon([(80,d),(159-d,141-d//2),(d,141-d//2)],colour)
        for s in (-1,1):
            wall = self.on('Fuselage') & (self.nx*s>.25)
            self.stamp(wall,SIDE,(y,z),(.27,.084),arrow,hexc('#dcba5a'),flip=s<0)
            stencil(self,wall,SIDE,(y-.02,z-.083),'SAUVETAGE' if french else 'RESCUE',.049,INK,flip=s>0)
            self.stamp(wall,SIDE,(y+.47,z),(.154,.141),tri)
            for dy,label in [(-.74,'NE PAS POUSSER' if french else 'NO PUSH'),(.97,'DANGER')]:
                stencil(self,wall,SIDE,(y+dy,z-.12),label,.041,INK,flip=s>0,alpha=.78)

    def american(self, code, tail, insignia, badge, branch='USAF', shade=INK):
        """FX and an invented inventory number. Place side print by outward normal."""
        a,b,w,h = tail
        region,y,z,size = insignia
        x0,y0,width = badge
        star = star_bar(256,dark=(58,65,74),light=(154,163,171))
        for s in (-1,1):
            fin = self.on('Fin ') & (self.nx*s>.5) & (self.x*s>0)
            stencil(self,fin,SIDE,(a,b),'FX',h,shade,width=w,flip=s>0)
            stencil(self,fin,SIDE,(a-.13,b-h*.91),code,h*.419,shade,width=w*.77,flip=s>0)
            side = self.on(region) & (self.nx*s>.49)
            self.stamp(side,SIDE,(y,z),(size,size*.5),star,alpha=.92,flip=s>0)
            plan = self.on('Wing') & (self.nz*s>.35)
            opts = TOP if s>0 else dict(turn=np.pi)
            self.stamp(plan,PLAN,(-s*x0,y0),(width,width*.5),star,alpha=.91,**opts)
            stencil(self,plan,PLAN,(s*x0,y0),branch,width*.316,shade,width=width,alpha=.89,**opts)

    def export(self, stem, length, span, exits, lift=0, labels=()):
        heights = self.save(stem,q=90,qh=85,qo=80)
        save_model(stem+'.glb',self.d,heights,length,span,lift,nozzles=exits,labels=labels)

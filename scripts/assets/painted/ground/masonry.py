"""Architectural fittings and separate roof sections for the charred pose."""
from coachwork import Exterior, X, Y, Z, SIDES, np


class Structure(Exterior):
    def section(self,name,at,axis,angle):
        self.pivot(name,'collapse',at,axis,angle)
        self.on=name

    def door(self,x,y,z,w,h,rear=False):
        f=1 if rear else -1
        p=np.array([x,y,z+h/2])
        self.block('Recess',p,(w+.19,.241,h+.17),'dark',.04)
        self.block('Door',p+f*.102*Y,(w,.147,h),'olive',.04)
        for s in SIDES:
            self.box('Frame',p+s*(w/2+.089)*X,(.128,.468,h+.217),'steel',.027)
        self.box('Lintel',p+h*.5*Z+.163*Z,(w+.48,.574,.237),'stone',.029)
        self.box('Threshold',(x,y+f*.187,z+.026),(w+.42,.843,.108),'stone',.035)
        for k in (-.31,0,.31):
            self.box('Hinge',p+h*k*Z-X*(w*.5)+.178*f*Y,(.33,.085,.1),'steel',.018)
        self.grip(p+w*.311*X+.157*f*Y,Z*.39,Y*.122*f,.036)
        self.box('Porch light',p+(h*.5+.464)*Z,(.44,.467,.211),'steel',.04)
        self.box('Lamp',p+(h*.5+.432)*Z+f*.252*Y,(.321,.062,.136),'lamp',.02)

    def stack(self,x,y,z,h,r):
        self.box('Curb',(x,y,z+.031),(r*3.25,r*3.25,.191),'steel',.037)
        self.round('Stack',(x,y,z),(x,y,z+h),r,mat='steel',seg=20)
        self.rod('Soot',(x,y,z+h-.103),(x,y,z+h+.091),r*1.05,seg=20,mat='dark')
        self.round('Hood',(x,y,z+h+.074),(x,y,z+h+.268),r*1.42,r*.464,'roof',18)
        for i in range(4):
            self.rod('Collar',(x,y,z+h*i/4),(x,y,z+h*i/4+.049),r+.031,seg=16,mat='roof')

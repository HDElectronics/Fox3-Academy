"""Raised rail groups for the two tracked launcher silhouettes."""
from coachwork import X, Y, Z, rx, SIDES, np


def rails(m, count, aft, z, length, slope, spacing):
    rot=rx(-slope)
    f,up=rot@-Y,rot@Z
    base=np.array([0,aft,z])
    for j in (.197,.592):
        m.block('Cross tie',base+length*j*f-up*.424,(spacing*count,.23,.202),'olive',.026,rot)
        for s in SIDES:
            c=base+length*j*f+X*s*spacing*count*.49
            m.pipe([c-up*.442,c+up*.213,c+up*.213+f*.683,c-up*.411+f*.683],.023)
    for i in range(count):
        p=base+X*(i-(count-1)*.5)*spacing
        m.block('Rail',p+.392*length*f-.262*up,(.189,length*.702,.177),'skin',.019,rot)
        m.round('Store',p,p+f*length*.793,.174,mat='store',seg=18)
        m.round('Nose',p+f*length*.79,p+f*length,.174,.012,'linen',18,0)
        m.remote.append(('solid','Nose',[[p+f*t*length+r*(X*np.cos(a)+up*np.sin(a)) for a in np.arange(8)*np.pi/4]
                                         for t,r in ((.79,.174),(1,.004))]))
        for t in (.019,.278,.566,.762):
            m.rod('Band',p+f*length*t,p+f*(length*t+.041),.182,seg=18,mat='olive')
        for t0,t1,span in ((.027,.16,.38),(.398,.593,.435)):
            for s in SIDES:
                for k in SIDES:
                    radial=(s*X+k*up)*.707
                    outline=[p+f*length*t+radial*r for t,r in [(t0,.15),(t0,span),((t0+t1)/2,span),(t1,.15)]]
                    m.plate('Vane',outline,.029,np.cross(f,radial),'store')

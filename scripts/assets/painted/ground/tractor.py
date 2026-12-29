"""Eight-wheel tractors: split cab above a boxed grille, pierced steps, jack feet and vans."""
from coachwork import SIDES, X, Y, Z, np, rx


def wheels(m,stations,n):
    m.tyres(1.236,stations,.714,.517,n)
    for s in SIDES:
        for y in stations:
            m.box('Fender',(s*1.236,y,1.511),(.627,1.611,.103),'olive',.016)
            m.box('Flap',(s*1.243,y+.816,1.096),(.58,.053,.838),'rubber',rot=rx(-.069))


def tractor(m,short=False):
    end=9.28 if short else 11.042
    stations=[2.291,4.357,6.71,8.397] if short else [2.04,4.013,8.079,9.945]
    wheels(m,stations,16 if short else 22)
    for s in SIDES:
        m.block('Frame',(s*.537,end*.5,1.019),(.296,end-.139,.448),'steel',.049)
        m.box('Step',(s*1.383,1.036,.834),(.372,1.088,.092),'steel')
        m.grip((s*1.481,1.018,.824),Y*.603,-Z*.261,.026)
        m.slab('Cab',[(.041,1.182),(.127,1.792),(.541,2.648),(.719,2.712),(2.484,2.712),
                      (2.814,2.341),(2.814,1.545),(1.525,1.545),(1.161,.927),(.526,.927)],
               *sorted((s*.456,s*1.489)))
        m.block('Seal',(s*.977,.314,2.232),(.918,.087,.771),'rubber',.042,rx(-.454))
        m.block('Windscreen',(s*.977,.272,2.248),(.838,.032,.696),'pane',.015,rx(-.454))
        m.box('Brow',(s*.977,.55,2.656),(1.009,.263,.066),'skin',.02,rx(.111))
        m.box('Door',(s*1.495,1.144,1.728),(.058,1.076,1.413),'skin',.026)
        m.block('Side glass',(s*1.531,1.146,2.21),(.027,.968,.687),'pane',.013)
        m.box('Quarter post',(s*1.55,.907,2.21),(.028,.038,.701),'olive')
        m.box('Quarter light',(s*1.493,2.161,2.21),(.031,.579,.65),'pane',.01)
        m.grip((s*1.511,1.437,1.706),Y*.206,s*.065*X)
        m.pipe([(s*1.491,.856,2.579),(s*1.761,.565,2.422),(s*1.753,.524,1.927),(s*1.493,.688,1.856)])
        m.box('Mirror',(s*1.752,.547,2.186),(.142,.065,.337),'steel',.024)
        m.box('Lamp plate',(s*1.198,.131,1.463),(.525,.123,.344),'olive',.034)
        m.pipe([(s*.728,.101,1.926),(s*1.286,.299,2.322)],.019,'rubber')
        m.pipe([(s*1.213,.211,2.147),(s*1.286,.299,2.322)],.019,'rubber')
        m.box('Seam',(s*1.504,1.761,1.998),(.05,.045,1.158),'olive')
        m.grip((s*.879,1.712,2.697),Y*1.106,Z*.126)
        m.locker(s*1.204,3.264,1.967,.606,.798,.886)
        if not short:
            m.locker(s*1.037,6.059,.948,.723,2.005,.647)
            m.remote.append(('box','Bin',(s*1.037,6.059,.948),(.723,2.005,.647)))
    m.block('Bumper',(0,.189,1.025),(3.001,.239,.277),'steel')
    m.block('Bonnet',(0,1.931,1.482),(.944,3.639,1.084),'olive',.064)
    m.block('Grille',(0,.113,1.572),(1.2,.107,.721),'dark')
    for x in np.linspace(-.569,.569,13):
        m.box('Bar',(x,.066,1.579),(.044,.074,.688),'olive')
    m.lamps(1.196,.056,1.462,guards=False)
    m.tow(.757,.164,1.012)
    m.vent(0,1.365,2.018,.751,1.812,15)
    for y in stations:
        m.box('Cross beam',(0,y,.961),(2.377,.257,.238),'steel')
    m.block('Deck',(0,(end+2.752)/2,1.448),(2.849,end-2.752,.247),'skin',.041)
    m.block('Motor box',(0,3.168,1.964),(1.772,1.066,.948),'skin',.116)
    m.vent(0,3.162,2.429,1.437,.74,7)


def jacks(m,x,stations):
    for s in SIDES:
        for y in stations:
            m.box('Arm',(s*1.356,y,1.259),(1.171,.345,.236),'olive',.034)
            m.round('Jack',(s*x,y,.071),(s*x,y,1.502),.102,mat='steel',seg=10,far=6)
            m.rod('Shroud',(s*x,y,.57),(s*x,y,1.461),.147,seg=12)
            m.round('Foot',(s*x,y,0),(s*x,y,.123),.278,.219,seg=12,far=6)
            m.grip((s*x,y,1.442),Y*.193,Z*.15)


def van(m,name,y,d,base,top,w=2.931,door=False):
    z=(base+top)/2
    m.block(name,(0,y,z),(w,d,top-base),'skin',.102)
    for s in SIDES:
        for h in (base+.123,top-.129):
            m.box('Skirting',(s*w/2,y,h),(.058,d-.175,.114),'olive')
        for a in (y-d*.444,y-d*.232,y+d*.232,y+d*.444):
            m.box('Flange',(s*w/2,a,z),(.067,.062,top-base-.181),'olive')
        if door:
            a=y-.313*d
            m.box('Door',(s*w/2,a,z),(.115,.788,top-base-.326),'olive',.048)
            m.grip((s*(w/2+.044),a+.265,z),Z*.254,s*X*.086)
            for h in [z-.538,z+.538]:
                m.box('Hinge',(s*(w/2+.058),a-.365,h),(.084,.096,.182),'steel')
        for i in range(6):
            m.box('Van louvre',(s*(w/2+.022),y+.344*d,z+.067*i-.157),(.051,.574,.037),'steel')
        m.vent(s*.723,y,top,1.095,d*.491,9)

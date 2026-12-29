"""Running gear, tapered bow, inspection lids and field fittings of the tracked families."""
from coachwork import np, tau, sin, cos, rx, X, Y, Z, SIDES, tracks


def chassis(m, width, deck, wheels, first, last, radius, start=.025, end=None, short=False):
    end = end or m.length-.12
    w = width/2
    track = w-.302
    stations = np.linspace(first,last,wheels)
    z = 1.08 if short else 1.155
    f = (first-.712,z-.42,.317)
    b = (last+.712,z-.42,.317)
    m.slab('Tub',[(start,.974),(start+.87,.368),(end-.73,.368),(end,.849),(end,z),(start,z)],-track+.23,track-.23)
    m.slab('Upper hull',[(start,.968),(start+.024,z),(start+1.018,deck-.09),(start+1.47,deck),
                          (end-.147,deck),(end,deck-.208),(end,z-.122)],-w+.116,w-.116)
    m.tow(.76,start+.184,.96)
    m.tow(.76,end-.068,.932,True)
    m.lamps(w-.446,start+.437,z+.26)
    m.lamps(w-.445,end+.069,z+.147,True,False)
    for s in SIDES:
        m.box('Lamp brow',(s*(w-.439),start+.541,z+.143),(.407,.295,.351),'olive',.035)
        tracks(m, s*track, stations, radius, .498, front=f, rear=b, pitch=.165)
        path=[(first,0),(last,0),(b[0]+.34,b[1]-.132),(b[0]+.34,z-.068),
              (f[0]-.34,z-.068),(f[0]-.34,f[1]-.132)]
        m.remote.append(('solid','Track',[[(s*track+dx,y,h) for y,h in path] for dx in (-.25,.25)]))
        for y in stations:
            p = np.array([s*track,y,radius+.065])
            m.remote.append(('tube','Hub',p-.26*X,p+.26*X,radius,10))
            for a in np.arange(8)*tau/8:
                m.share, m.slot = 'spoke',0
                m.box('Rib wheel',p+rx(a)@[s*.161,radius*.482,0],(.038,radius*.4,.031),rot=rx(a))
            m.share=None
            m.rod('Hub plug',p+.183*s*X,p+.234*s*X,radius*.259,radius*.221,12)
            m.rod('Link arm',p-.188*s*X,p-.322*s*X+Y*.247+Z*.154,.082,seg=8,mat='steel')
        for y in np.linspace(first+.21,last-.19,4):
            m.rod('Return',(s*(track-.32),y,z-.205),(s*(track+.13),y,z-.205),.112,seg=10,mat='steel')
        m.block('Fender',(s*(w-.315),(start+end)/2,z),(.63,end-start,.068),'olive',.013)
        for y,sign in [(start+.112,-1),(end-.095,1)]:
            m.box('Flap',(s*track,y,z-.185),(.543,.046,.382),'rubber',.009,rx(sign*.22))
            m.box('Flap pin',(s*track,y,z+.021),(.586,.082,.082),'steel',.01)
        for y in np.linspace(start+.716,end-.71,11):
            m.box('Brace',(s*(w-.086),y,z+.103),(.119,.055,.169),rot=[[.86,0,-s*.51],[0,1,0],[s*.51,0,.86]])
        for y in (start+1.243,end-1.172):
            m.grip((s*(w-.136),y,deck-.209),Y*.392,s*.097*X)
        for y in np.linspace(first,last,4):
            m.box('Belly cover',(s*.473,y,.372),(.785,.964,.039),'olive',.01)
    m.pipe([(-.69,start+.07,1.007),(-.41,start+.014,.998),(.09,start+.044,1.04),(.7,start+.061,1.012)],.026)
    m.box('Rear sill',(0,end+.029,1.083),(1.912,.141,.152),'olive',.018)


def driver(m,y,z):
    m.box('Driver hood',(-.639,y,z),(.994,.781,.197),'skin',.064)
    m.hatch(-.64,y+.031,z+.083,.337)
    for i in range(3):
        x=-.876+i*.239
        m.box('Brow',(x,y-.351,z+.093),(.223,.163,.16),'olive',.019)
        m.box('Vision',(x,y-.437,z+.116),(.185,.023,.077),'pane')
    m.box('Deck lip',(.683,y,z-.079),(1.073,.741,.148),'olive',.024)
    m.vent(.683,y,z,.977,.603)


def skirt(m,w,deck,a,b,count):
    d=(b-a)/count
    h=deck-1.195
    for s in SIDES:
        for i in range(count):
            y=a+d*(i+.5)
            m.box('Panel',(s*(w/2-.076),y,deck-h/2),(.113,d-.028,h-.021),'skin',.02)
            for k in SIDES:
                m.box('Hinge',(s*(w/2-.014),y+k*d*.344,deck-.056),(.028,.141,.075),'steel')
            m.grip((s*(w/2-.038),y,deck-.181),Y*.21,s*X*.044,.013)

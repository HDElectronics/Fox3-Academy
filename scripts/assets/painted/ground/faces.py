"""Dished, flat and openwork silhouettes, all facing the nose in the resting pose."""
from coachwork import np, tau, sin, cos, rx, X, Y, Z, SIDES


def reflector(m, y, z, w, h, depth, exponent=1, lean=.12, mat='skin'):
    def point(a,r,d=0):
        x,t = cos(a),sin(a)
        return np.array([0,y,z])+rx(-lean)@[w*r*np.sign(x)*abs(x)**exponent,d-depth*r*r,h*r*np.sign(t)*abs(t)**exponent]
    def ring(r,d=0):
        return [point(a,r,d) for a in np.arange(32)*tau/32]
    rows=[ring(r) for r in (.075,.27,.52,.73,.91,1)]
    m.grid('Dish face',rows,True,mat,58,False,outside=lambda p:-Y)
    m.cap('Dish face',rows[0],mat,-Y)
    back=[ring(r,.072) for r in (.075,.28,.57,.8,1)]
    m.grid('Dish back',back,True,'olive',58,False,outside=lambda p:Y)
    m.cap('Dish back',back[0],'olive',Y)
    m.grid('Rim',[rows[-1],back[-1]],True,'steel',outside='centre')
    m.remote.append(('solid','Dish face',[r[::2] for r in (rows[-1],back[-1])]))
    for a in np.arange(10)*tau/10:
        m.pipe([point(a,t,.086) for t in (.1,.46,.76,.995)],.024,'skin','Rib')


def array(m,y,z,w,h,d,lean=0,cut=.16,mat='face',double=False):
    r=rx(-lean)
    def at(x,b,t):return np.array([0,y,z])+r@[x,b,t]
    for shift,k,thick,name,colour in [(0,0,d,'Panel body','olive'),(-d/2,.07,.049,'Antenna face',mat)]:
        a,b=w/2-k,h/2-k
        outline=[(-a+cut,b),(a-cut,b),(a,b-cut),(a,-b+cut),(a-cut,-b),(-a+cut,-b),(-a,-b+cut),(-a,b-cut)]
        sides=SIDES if double and shift else (1,)
        for s in sides:
            m.plate(name,[at(x,s*shift,t) for x,t in outline],thick,r@Y,colour,.014)
        if not shift:
            m.remote.append(('solid','Antenna face',[[at(x,j*d/2,t) for x,t in outline] for j in SIDES]))
    if not double:
        for x in np.linspace(-w*.37,w*.37,5):
            m.box('Rib',at(x,d*.55,0),(.069,.14,h*.891),'skin',.012,r)
    for side in SIDES:
        m.box('Joint',at(side*w*.49,0,0),(.09,d+.046,h-cut*2),'steel',.018,r)
        for i in range(3):
            m.box('Clip',at(side*w*.488,0,(i-1)*h*.27),(.108,d+.084,.084),'skin')

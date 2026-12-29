"""Small silhouettes with continuous body paint across short UV charts."""
from math import cos, sin, radians, tau
import numpy as np
from distant import Distant


def miniature(canvas, plan):
    tiny = Distant(canvas)
    d = canvas.d
    names, parts, pos, uv = d['names'], np.repeat(d['part'],3), d['pos'], d['uv']
    charts = []
    for k in np.flatnonzero(names=='Body'):
        p = pos[parts==k]
        charts.append((p,uv[parts==k]))
    rings = np.array(plan['profile'])
    # Keep chart boundaries, then fit the largest remaining changes in the silhouette.
    ys = {float(v) for p,_ in charts for v in (p[:,1].min(),p[:,1].max())}
    ys = sorted(ys)
    for _ in range(5):
        y,r = rings.T
        err = abs(np.interp(y,ys,np.interp(ys,y,r))-r)
        if max(err)<.02*max(r): break
        ys.append(y[np.argmax(err)])
        ys.sort()
    for name,outline,thick,angles in plan['fins']:
        for angle in angles:
            a = radians(angle)
            def vertex(r,y,h): return (r*cos(a)-h*sin(a), y, r*sin(a)+h*cos(a))
            tiny.solid(name,[[vertex(r,y,t*thick) for y,t in [(fore,-.42),(aft,-.42),(aft,.42),(fore,.42)]]
                             for r,fore,aft in (outline[0],outline[-1])])
    for name,fore,aft,r in plan['rings']:
        # Leave ring tails open between the fins.
        for i in range(12):
            for flip in (1,-1):
                for j in [0,1,2,2,3,0]:
                    a = tau*(i+(j in (1,2)))/12
                    tiny.positions.append((r*cos(a),fore if j<2 else aft,r*sin(a)))
                    tiny.normals.append((flip*cos(a),0,flip*sin(a)))
                    tiny.uv.append(tiny.swatch(name))
    open_front = bool(plan.get('open'))
    # Leave room for the turret or the perforated plate on the two carriage pods.
    reserve = 90 if plan.get('ball') else 152 if open_front else 0
    sides = min(14,(400-reserve-len(tiny.positions)//3)//(2*len(ys)))
    assert sides>=8, 'too many details in far silhouette'
    angles = np.linspace(0,tau,sides+1)
    normal = np.stack([np.sin(angles),np.zeros_like(angles),-np.cos(angles)],1)
    def station(y):
        r = np.interp(y,*rings.T)
        return normal*r + [0,y,0]
    def strip(y, p, tex):
        # Two copies of the bottom seam: recover their order from their neighbour's angle.
        angle = np.arctan2(p[:,0],-p[:,2]) % tau
        angle[np.isclose(angle,tau)] = 0
        end = np.repeat(angle.reshape(-1,3).max(1)>1.5*np.pi,3)
        angle[(angle<1e-5)&end] = tau
        row = np.isclose(p[:,1],y,atol=1e-6)
        order = np.argsort(angle[row])
        return np.stack([np.interp(angles,angle[row][order],axis[order]) for axis in tex[row].T],1)
    def uv_row(y,p,tex):
        rows = np.unique(p[:,1])
        lo = rows[rows<=y+1e-6][-1]
        hi = rows[rows>=y-1e-6][0]
        if hi<=lo: return strip(lo,p,tex)
        return strip(lo,p,tex)*((hi-y)/(hi-lo))+strip(hi,p,tex)*((y-lo)/(hi-lo))
    for a,b in zip(ys,ys[1:]):
        p,tex = next((p,t) for p,t in charts if p[:,1].min() <= (a+b)/2 <= p[:,1].max())
        points = [station(a),station(b)]
        coords = [uv_row(y,p,tex) for y in (a,b)]
        slope = (points[1][0,2]-points[0][0,2])/(b-a)
        for j in range(sides):
            for k,i in ((0,j),(0,j+1),(1,j+1),(1,j+1),(1,j),(0,j)):
                tiny.positions.append(points[k][i])
                tiny.normals.append(normal[i]+[0,slope,0])
                tiny.uv.append(coords[k][i])
    if open_front:
        # Copy the perforated plate, with a shadow-coloured backing behind the holes.
        mask = names[parts]=='Plate'
        tiny.positions.extend(pos[mask])
        tiny.normals.extend([(0,-1,0)]*mask.sum())
        tiny.uv.extend(uv[mask])
    if plan.get('ball'):
        tiny.solid('Ball',[[ (r*cos(a),y,r*sin(a)) for a in angles[:-1]]
                           for y,r in [(.014,.107),(.065,.157),(.148,.197),(.222,.198)]])
    for y,axis in [(ys[0],-1),(ys[-1],1)]:
        if axis==-1 and plan.get('ball'): continue
        if axis==-1 and open_front: y=plan['open']
        ring = station(y)
        for i in range(sides):
            tiny.positions.extend(([0,y,0],ring[i],ring[i+1]))
            tiny.normals.extend([(0,axis,0)]*3)
            tiny.uv.extend([tiny.swatch('Body' if axis==-1 and not open_front else plan.get('end','Rim'))]*3)
    assert len(tiny.positions)<=1200
    return tiny.apply()

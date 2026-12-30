"""Common wheels, landing legs, doors and tracked running gear. Metres, right/aft/up."""
from math import cos, sin, tau, atan2, hypot
import numpy as np


def wheel(m, centre, radius, width, rim='hub', segments=20, tyre='rubber', hub=.56):
    """Axle along x; tyre shoulders and dished metal faces on both sides."""
    x, y, z = centre
    def ring(dx, k):
        return [(x + dx * width, y + radius*k*cos(tau*i/segments), z + radius*k*sin(tau*i/segments))
                for i in range(segments)]
    m.grid('Tyre', [ring(dx, r) for dx, r in [(-.5, hub), (-.5, .85), (-.33, 1),
                                               (.33, 1), (.5, .85), (.5, hub)]],
           True, tyre, angle=65, solid=False, outside='centre')
    for s in (-1, 1):
        rows = [ring(s*dx, hub*r) for dx, r in [(.49, 1.03), (.5, .91), (.32, .77),
                                                (.32, .43), (.53, .34), (.53, .01)]]
        m.grid('Hub', rows, True, rim, angle=32, solid=False, outside=lambda p, s=s: (s, 0, 0))


def gear(m, name, at, centre, radius, width, travel, *, door=(), brace=None,
         axis=(1, 0, 0), stays=False, twins=False):
    """Down pose. Travel in radians to stow. Door moves with the leg and is hidden when up."""
    previous = m.on
    m.on = 'gear.' + name
    m.pivot(m.on, 'gear', at, axis, travel, stays=stays)
    a, c = np.array(at), np.array(centre)
    side = 1 if c[0] >= 0 else -1
    foot = c - (0 if twins else side * .72 * width) * np.array([1, 0, 0])
    for dx in ((-.57, .57) if twins else (0,)):
        wheel(m, c + [dx * width, 0, 0], radius, width)
    m.rod('Axle', foot, c + [side * .58 * width, 0, 0], radius * .18, mat='hub')
    elbow = a*.27 + foot*.73
    m.rod('Strut', a, elbow, radius*.21, radius*.17, mat='hub')
    m.rod('Chrome', elbow, foot, radius*.12, mat='chrome')
    m.rod('Cuff', elbow, elbow*.85 + a*.15, radius*.22, mat='hub')
    if brace is not None:
        m.rod('Brace', brace, elbow, radius*.105, mat='hub')
    if door:
        m.plate('Gear door', door, .032, (side, 0, 0), 'door', .006)
        for t in (.18, .76):
            d, e, f, g = np.array(door)
            m.rod('Door rib', d*(1-t)+g*t, e*(1-t)+f*t, .021, seg=6, mat='hub')
    m.on = previous


def tracks(m, x, centres, radius, width, *, front, rear, pitch=.16, thickness=.065):
    """One belt, road wheels, raised end wheels. Centres are aft stations; front/rear are (aft, up, r)."""
    z = radius + thickness
    for y in centres:
        wheel(m, (x, y, z), radius, width*.78, rim='skin', segments=16, hub=.78)
    for y, h, r in (front, rear):
        wheel(m, (x, y, h), r, width*.83, rim='steel', segments=14, tyre='steel')
    path = [(centres[0], thickness/2), (centres[-1], thickness/2)]
    for (y, h, r), start in ((rear, -.92), (front, tau/4)):
        for t in np.linspace(start, start + 2.49, 10):
            path.append((y + (r+thickness/2)*cos(t), h + (r+thickness/2)*sin(t)))
    length = [hypot(b-y, c-h) for (y,h),(b,c) in zip(path, path[1:]+path[:1])]
    def point(d):
        for i, segment in enumerate(length):
            if d <= segment:
                a, b = path[i], path[(i+1) % len(path)]
                return np.array(a) + (np.array(b)-a) * d/segment
            d -= segment
        return np.array(path[0])
    count = round(sum(length)/pitch)
    for i in range(count):
        a, b = [point(sum(length)*j/count) for j in (i, i+1)]
        y, h = (a+b)/2
        dy, dh = b-a
        angle = atan2(dh, dy)
        c, s = cos(angle), sin(angle)
        rot = [[1,0,0], [0,c,-s], [0,s,c]]
        m.share, m.slot = 'link', 0
        m.box('Track', (x,y,h), (width, pitch*.96, thickness), 'steel', rot=rot)
        m.box('Tread', (x,y+s*thickness*.5,h-c*thickness*.5), (width*.82,pitch*.29,thickness*.42), 'pad', rot=rot)
        m.share = None

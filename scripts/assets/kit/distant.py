"""Optional hand-built distant mesh for vehicles with many disconnected parts.
Use the same axes as shapes.Model. Each primitive samples a swatch of the real paint by part prefix.
"""
from math import sin, cos, tau
import numpy as np


class Distant:
    def __init__(self, canvas):
        self.c = canvas
        self.positions, self.normals, self.uv = [], [], []
        self.swatches = {}

    def swatch(self, name):
        if name not in self.swatches:
            c = self.c
            idx = np.flatnonzero(c.on(name))
            if not len(idx): raise ValueError(f'No paint on {name}')
            # Avoid borders, deep shadow and isolated weathering marks.
            target = np.median(c.col[idx], axis=0)
            loss = np.linalg.norm(c.col[idx]-target, axis=1) + abs(c.ao[idx]-.83)*.45
            k = idx[np.argmin(loss)]
            self.swatches[name] = ((c.at[1][k]+.5)/c.S, 1-(c.at[0][k]+.5)/c.S)
        return self.swatches[name]

    def solid(self, name, rows):
        """Convex rings in order. A flat colour per primitive keeps the silhouette intact at coarse mip levels."""
        rows = np.asarray(rows)
        centre = rows.mean(axis=(0,1))
        uv = self.swatch(name)
        def face(a,b,c):
            n = np.cross(b-a, c-a)
            length = np.linalg.norm(n)
            if length < 1e-9: return
            if n @ ((a+b+c)/3-centre) < 0: n,b,c = -n,c,b
            self.positions.extend((a,b,c))
            self.normals.extend([n/length]*3)
            self.uv.extend([uv]*3)
        for a,b in zip(rows,rows[1:]):
            for k in range(len(a)):
                face(a[k-1],a[k],b[k]); face(a[k-1],b[k],b[k-1])
        for r in (rows[0],rows[-1]):
            for j in range(2,len(r)): face(r[0],r[j-1],r[j])

    def box(self, name, centre, size):
        self.solid(name, [[np.array(centre)+np.array(size)*(x,y,z) for x,y in
                           [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]] for z in (-.5,.5)])

    def tube(self, name, a, b, radius, steps=8):
        d = np.array(b)-a
        d = d/np.linalg.norm(d)
        u = np.cross(d, np.eye(3)[np.argmin(abs(d))]); u /= np.linalg.norm(u)
        v = np.cross(d,u)
        self.solid(name, [[np.array(p)+radius*(cos(t)*u+sin(t)*v) for t in np.arange(steps)*tau/steps]
                          for p in [a,b]])

    def belt(self, x, width, stations, radius, front, rear):
        path = [(stations[0],0), (stations[-1],0), (rear+.3,.51), (rear+.3,.95), (front-.3,.95), (front-.3,.51)]
        self.solid('Track', [[(x+dx,y,z) for y,z in path] for dx in (-width/2,width/2)])
        for y in stations:
            self.tube('Hub', (x-width*.53,y,radius+.05), (x+width*.53,y,radius+.05),radius,10)

    def apply(self):
        return dict(self.c.d, far_pos=np.array(self.positions,'f4'), far_nor=np.array(self.normals,'f4'),
                    far_uv=np.array(self.uv,'f4'))

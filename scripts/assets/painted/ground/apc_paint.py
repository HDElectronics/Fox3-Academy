"""Faded forest green with a broken earth stripe and a white side number."""
from finish import FieldPaint

c = FieldPaint('#505636','#756346',12)
x,y,z = c.P.T
nx,ny,nz = c.N.T
c.rows(c.on('Hull') & (abs(nx)>.6), (1,2), [(1.55,1.345),(7.24,1.345)], .15, .011)
c.panel(c.on('Door foot'), (1,2), 3.5,.54,4.19,1.16, screws=.13)
c.seg(c.on('Hull') & (nz>.6), (0,1), [(-1,5.08),(1,5.08)], rivets=.096)
c.number('Hull','286',2.43,1.493,.202)
c.weather()
c.export()

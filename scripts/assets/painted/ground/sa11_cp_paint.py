"""Command van with a large side stencil and sealed service seams."""
from finish import FieldPaint
c=FieldPaint('#4f563b',seed=19)
c.number('Van body','583',4.03,2.384,.436)
c.panel(c.on('Van body side'),(1,2),2.846,1.894,5.15,2.886,screws=.212)
c.rows(c.on('Van body side'),(1,2),[(1.745,2.955),(7.182,2.955)],.151,.014)
c.weather()
c.export()

"""Dark tractor with pale grey-green tubes, scuffed bands and a numbered van."""
from finish import FieldPaint
c=FieldPaint('#495038',seed=24)
c.number('Van','381',4.99,2.488,.389)
c.mix('#a1a494',c.on('Tube')*.69)
c.rows(c.on('Van'),(1,2),[(3.843,1.798),(6.033,1.798)],.207,.018)
c.weather()
c.export()

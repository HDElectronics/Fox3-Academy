"""Deep olive with a dusty sage screen and lighter sunward hatches."""
from finish import FieldPaint
c=FieldPaint('#485538',seed=8)
c.number('Bin','731',4.785,2.531,.371)
c.mix('#888b67',c.on('Slat')*.67)
c.rows(c.on('Panel'),(1,2),[(1.459,1.256),(7.081,1.256)],.167,.012)
c.weather()
c.export()

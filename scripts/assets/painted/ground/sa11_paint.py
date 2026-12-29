"""Broken greens over ochre primer and a faded fibreglass nose."""
from finish import FieldPaint
c=FieldPaint('#4f5739','#706242',5)
c.number('Bin','649',4.489,2.214,.317)
c.rows(c.on('Panel'),(1,2),[(1.581,1.219),(8.938,1.219)],.151,.014)
c.mix('#83825e',c.on('Cover')*.54)
c.weather()
c.export()

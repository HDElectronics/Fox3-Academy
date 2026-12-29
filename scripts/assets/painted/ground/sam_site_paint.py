"""Brown and green lorry, olive cases, dusty over-centre clips."""
from finish import FieldPaint
c=FieldPaint('#464e36','#736143',13)
c.number('Door','719',2.64,1.64,.342)
c.rows(c.on('Bed'),(1,2),[(3.714,1.371),(8.914,1.371)],.165,.014)
c.weather(.95)
c.export()

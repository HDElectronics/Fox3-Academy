"""Olive steel with lighter interiors in the two reflectors."""
from finish import FieldPaint
c=FieldPaint('#52583e',seed=4)
c.number('Panel','325',4.122,1.482,.316)
c.mix('#999d75',c.on('Dish face')*.61)
c.rows(c.on('Panel'),(1,2),[(1.194,1.244),(7,1.244)],.184,.013)
c.weather()
c.export()

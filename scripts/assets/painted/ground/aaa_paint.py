"""Olive enamel, chalky roof, wiped lower skirt."""
from finish import FieldPaint
c=FieldPaint('#50583b',seed=16)
c.number('Turret','862',3.144,1.936,.343)
c.rows(c.on('Turret'),(1,2),[(2.516,1.578),(4.401,1.578)],.143,.011)
c.weather()
c.export()

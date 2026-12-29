"""Plain green carrier with pale nose covers."""
from finish import FieldPaint
c=FieldPaint('#545839',seed=7)
c.number('Panel','463',4.361,1.463,.31)
c.rows(c.on('Panel'),(1,2),[(1.684,1.231),(7.051,1.231)],.182,.012)
c.weather()
c.export()

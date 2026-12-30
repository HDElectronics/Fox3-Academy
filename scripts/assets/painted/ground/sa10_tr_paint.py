"""Faded olive cover with bands of field paint along the cabin sides."""
from finish import FieldPaint
c=FieldPaint('#55593e','#726345',14)
c.number('Rear van','275',10.348,2.56,.492)
c.rows(c.on('Station','Rear van'),(1,2),[(3.804,3.318),(12.743,3.318)],.247,.021)
c.mix('#9a9676',c.on('Antenna face')*.61)
c.weather()
c.export()

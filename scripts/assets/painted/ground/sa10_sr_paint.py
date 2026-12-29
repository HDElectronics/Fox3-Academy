"""Dusty trailer, olive tractor and continuous slats across the folding screen."""
from finish import FieldPaint
c=FieldPaint('#525639',seed=10)
c.number('Rear van','817',17.994,2.501,.424)
c.mix('#817c51',c.on('Slat')*.62)
c.rows(c.on('Rear van','Head van'),(1,2),[(10.971,3.013),(19.552,3.013)],.292,.023)
c.weather()
c.export((79,68,69))

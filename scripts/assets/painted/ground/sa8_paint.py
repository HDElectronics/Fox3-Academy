"""Light green banks and earthy hull with a low stencil visible below the racks."""
from finish import FieldPaint
c=FieldPaint('#50593b','#796342',2)
c.number('Hull','926',3.384,1.362,.225)
c.rows(c.on('Hull'),(1,2),[(3.03,1.574),(8.31,1.574)],.19,.012)
c.mix('#76825e',c.on('Case')*.45)
c.weather()
c.export()

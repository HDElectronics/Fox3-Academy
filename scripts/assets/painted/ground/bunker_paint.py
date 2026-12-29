"""Dark water marks on the low parapet and dirt washed across the coping."""
from masonry_paint import FieldPaint, concrete, smooth
c=FieldPaint('#9f9988',seed=3)
x,y,z=c.P.T
c.mix('#343120',c.on('Lip','Pier','Sill')*smooth(.25,.65,c.runs)*.65)
concrete(c,.746)
c.export((76,54,67))

"""Darker double seams and patches on faded khaki duck."""
import numpy as np
from finish import FieldPaint, smooth
c=FieldPaint('#525939',seed=9)
x,y,z=c.P.T
cloth=c.on('Canvas','Fly')
seam=np.abs((y-3.86+.503)%1.006-.503)
c.mix('#3c402c', cloth*(.46*smooth(.038,.023,seam)+.22*smooth(2.04,1.95,z)))
c.h += cloth*(.003*smooth(.025,.018,seam)+.007*(c.fine-.5))
c.rows(c.on('Plank'),(1,2),[(3.84,1.773),(7.9,1.773)],.182,.012)
c.number('Door','504',2.628,1.65,.334)
c.weather(1.06)
c.export()

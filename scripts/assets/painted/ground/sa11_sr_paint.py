"""Flecked green-brown hull; lighter perforated front screen."""
from finish import FieldPaint, smooth
import numpy as np
c=FieldPaint('#565d42','#887453',11)
c.number('Van body','574',3.189,2.398,.363)
x,y,z=c.P.T
pattern=(np.cos(x*112)+np.cos(z*128))*.5
face=c.on('Antenna face')
c.col *= (1-.47*face*smooth(.13,.65,pattern))[:,None]
c.h -= face*pattern*.002
c.weather()
c.export()

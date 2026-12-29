"""Weathered galvanised bays, rain-stained columns and a fictional hall number."""
from masonry_paint import FieldPaint,concrete,smooth
from paint import text,hexc
import numpy as np
c=FieldPaint('#736d5c',seed=28)
x,y,z=c.P.T
nx,ny,nz=c.N.T
roof=c.on('Roof','Ridge')
c.mix('#824727',roof*smooth(.535,.752,.6*c.wash+.4*c.fine)*.673)
c.mix('#b5b5a2',c.on('Skylight')*.401)
c.mix('#60574b',c.on('Shutter')*smooth(2.369,.139,z))
concrete(c,1.54)
image,ratio=text('24',96,spacing=11)
for s in (-1,1):
    c.stamp(c.on('Sign') & (ny*s>.9),(0,2),(0,6.794),(ratio*1.079,1.079),image,hexc('#ded7b9'),flip=s<0)
# Limit sub-texel grain on the sheet metal and concrete, keeping the panel joints.
c.h *= .45
c.export((72,41,63))

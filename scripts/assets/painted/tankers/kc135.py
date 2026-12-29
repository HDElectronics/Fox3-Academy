"""KC-135 with an articulated boom and the selectable MPRS fit."""
IDS = ['kc135']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'kit'))
sys.path.insert(0,str(Path(__file__).resolve().parent))
import numpy as np
from shapes import Model, ellipse
from airframe import SIDES, blade
from fittings import fuselage, lifting, nacelle, pod

key,out = sys.argv[sys.argv.index('--')+1:][:2]
m = Model(key,41.15)
fuselage(m,[(0,.045,-.564,-.488),(.127,.242,-.748,-.316),(.452,.489,-.988,-.087),
    (1.029,.787,-1.271,.248),(1.62,.978,-1.451,.553),(2.142,1.139,-1.639,1.061),
    (2.645,1.29,-1.739,1.294),(3.501,1.514,-1.889,1.58),(5.58,1.784,-2.048,1.87),
    (7.12,1.83,-2.08,1.953),(16.1,1.83,-2.079,1.95),(23.934,1.828,-2.067,1.943),
    (26.246,1.823,-1.919,1.94),(28.013,1.818,-1.598,1.938),(31.15,1.702,-.95,1.918),
    (32.68,1.508,-.704,1.901),(34.786,1.062,-.344,1.854),(36.742,.627,.037,1.818),
    (38.28,.314,.347,1.746),(39.25,.043,.832,1.469)])
m.body('Operator',[ellipse(*a,dn=.694) for a in [(26.94,.179,-1.829,-1.65),(28.78,.852,-1.796,-.868),
       (30.191,.873,-1.599,-.671),(31.56,.743,-1.263,-.446),(33.22,.392,-1.076,-.236),
       (34.366,.074,-.634,-.284)]],around=2,step=.32,caps=('skin','skin'))
m.body('Belly',[ellipse(*a,dn=.647) for a in [(10.561,.585,-2.057,-1.07),(12.794,1.835,-2.21,-.522),
       (15.238,2.137,-2.263,-.373),(19.431,2.144,-2.251,-.394),(21.883,1.972,-2.233,-.51),
       (24.126,1.391,-2.16,-.942),(25.822,.339,-2.028,-1.348)]],around=2,step=.556,caps=('skin','skin'))
lifting(m,[(1.031,11.047,21.203,-1.03,.592),(3.491,12.943,20.632,-.801,.46),
           (8.28,16.73,22.97,-.409,.319),(14.05,21.276,25.802,.106,.197),
           (19.47,25.55,28.47,.612,.094),(19.94,26.142,28.612,.65,.04)],
          [(.139,33.856,38.981,.826,.218),(1.19,34.641,39.37,.949,.186),
           (5.748,38.403,41.017,1.423,.083),(6.05,38.84,41.15,1.46,.045)],
          [(1.427,29.634,38.508,0,.174),(2.311,31.948,38.567,0,.264),
           (3.561,33.64,38.78,0,.228),(8.932,37.55,39.89,0,.1)],[5.41,7.19,10.78,12.646,15.381])
m.tube('Fin aerial',[(35.324,.043),(37.451,.077),(39.841,.077)],14,z=8.908,caps=('skin','skin'))
for s,word in SIDES:
    nacelle(m,s*8.28,13,-1.64,-.391,1.124,True)
    nacelle(m,s*14.05,17.6,-1.099,.115,1.127,True)
for y,z,h in [(7.64,1.904,.441),(23.01,1.918,.393),(8.4,-2.044,-.449)]: blade(m,y,z,.536,h)
# The lesson rotates both sections around a common pivot and slides the inner along this axis.
origin = np.array((0,33.2,-.9))
delta = np.array((0,41.45,.9))-origin
length = np.linalg.norm(delta)
axis = delta/length

def at(t,x=0,h=0):
    return origin+axis*t+np.array((x,-axis[2]*h,axis[1]*h))

m.pivot('boom','boom',origin,axis,length)
m.pivot('boom.inner','boom.inner',origin,axis,0,on='boom')
m.on = 'boom'
m.rod('Boom pivot',at(-.276),at(.584),.349,.311,24)
m.rod('Boom shroud',at(.395),at(7.151),.253,.205,24)
for a in [.62,1.282,4.31,6.29,6.941]: m.rod('Boom band',at(a),at(a+.124),.266,.261,18,'steel')
for s,word in SIDES:
    m.plate('Vane',[at(6.03,s*.123,.11),at(6.34,s*1.262,1.136),at(6.46,s*1.416,1.249),
            at(7.094,s*1.416,1.249),at(6.98,s*.12,.107)],.079,(-s*.67,-.153,.723),bevel=.019)
m.on = 'boom.inner'
m.rod('Slide',at(.6),at(length-.659),.125,.125,20,'chrome')
m.rod('Tip',at(length-.76),at(length-.132),.156,.143,18,'steel')
m.rod('Tip collar',at(length-.147),at(length),.141,.09,18,'metal')
m.pivot('pods.mprs','pods',(0,27.4,-.62),(0,0,1),0)
m.on = 'pods.mprs'
for s,word in SIDES: pod(m,s*17,27.4,-.62,.411,word,4.31,.393)
m.on = None
m.finish(out,texels=3072,margin=.002,ao=1280,ao_dist=1.614,cull=False,far=2840)

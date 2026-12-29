"""Split cab and upright group of four cylindrical covers on a jack-supported frame."""
IDS = ['sa10']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from coachwork import Exterior,SIDES,X,Y,Z
from tractor import tractor,jacks,van
m=Exterior('sa10',12.93)
tractor(m)
jacks(m,1.84,(3.213,10.879))
van(m,'Van',4.974,2.566,1.517,3.356)
m.block('Frame bed',(0,11.601,1.036),(2.38,2.424,.318),'olive')
m.block('Pivot',(0,10.398,1.958),(1.93,1.163,1.033),'olive',.134)
for s in SIDES:
    m.round('Stay',(s*.73,7.194,1.539),(s*.713,10.732,4.822),.112,mat='steel',seg=12)
    m.rod('Ram',(s*.73,7.194,1.539),(s*.717,9.561,3.743),.173,seg=14)
    m.box('Upright',(s*.409,10.763,4.254),(.183,.157,5.569),'olive',.029)
    for y in (11.291,12.38):
        x=s*.579
        m.round('Tube',(x,y,1.139),(x,y,8.359),.514,mat='store',seg=24,far=12)
        for z in (1.18,1.506,2.995,4.647,6.265,7.866,8.203):
            m.rod('Band',(x,y,z),(x,y,z+.106),.547,seg=20,mat='olive')
            m.box('Catch',(x+s*.536,y,z+.05),(.078,.186,.131),'steel')
        m.rod('Crown',(x,y,8.342),(x,y,8.528),.514,.409,24)
        m.rod('Lid',(x,y,8.522),(x,y,8.562),.394,seg=24,mat='olive')
        m.grip((x,y,8.528),X*.344,Z*.041)
    for z in (2.418,4.715,6.983):
        m.box('Strap',(s*1.063,11.827,z),(.106,1.301,.126),'olive',.02)
for s in SIDES:
    m.rod('Cable drum',(s*.964,6.873,1.782),(s*1.36,6.873,1.782),.224,seg=14,mat='steel')
    for y in (7.827,9.267):
        m.grip((s*1.376,y,1.568),Y*1.144,Z*.211,.029)
    m.pipe([(s*.835,10.953,1.369),(s*.974,10.487,1.712),(s*1.254,9.386,1.614)],.048)
    for i in range(5):
        m.box('Grille',(s*1.492,5.864,2.351+i*.067),(.026,.435,.039),'steel')
m.build()

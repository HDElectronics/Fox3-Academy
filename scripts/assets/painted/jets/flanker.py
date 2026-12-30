"""Flanker family, including the shorter naval airframe with folding wings and stabilators."""
IDS = ['su27', 'su33', 'j11a']
import sys
from math import radians
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'kit'))
from shapes import Model, ellipse
from lofts import shell, SIDES, tub, flight_deck, wing, blade
from flying import nozzle, pylon
from running import gear

key, out = sys.argv[sys.argv.index('--')+1:][:2]
naval = key == 'su33'
length = 21.2 if naval else 21.9
m = Model(key,length)


def knuckles(s, x, z, stations, radius):
    """Short painted shoulders meeting the silver collars at the fold."""
    for y,base in stations:
        w = radius
        m.box('Fold pad',(s*(x-w),y,(z+base)/2),(2.6*w,4.7*w,z-base+w),bevel=.28*w)
        m.tube('Fold hinge',[(y+d*w,r*w) for d,r in [(-3,.7),(-2.65,1),(-1.37,1),
               (-1.32,.85),(1.32,.85),(1.37,1),(2.65,1),(3,.7)]],10,x=s*x,z=z,caps=('skin','skin'))


can = [(3.94,.04,.04,1.06),(4.35,.32,.32,1.08),(4.93,.48,.64,1.10),
       (5.56,.525,.79,1.13),(6.15,.51,.78,1.17),(6.7,.455,.63,1.21),
       (7.1,.34,.44,1.31),(7.46,.12,.18,1.52)]
# Blend the drooped forebody into a sharp chine and a flat centre tunnel.
body = [ellipse(*a) for a in [(.02,.02,-.02,.02),(.14,.105,-.09,.12),(.44,.25,-.18,.31),
        (.92,.437,-.29,.55),(1.6,.575,-.37,.80),(2.4,.65,-.41,.99),(3.25,.674,-.41,1.09),
        (3.96,.68,-.4,1.105)]]
body += [tub(can,y,h,[(.63,.81),(w,.32),(.645,.06),(.50,-.18),(.28,b+.04),(0,b)])
         for y,h,w,b in [(4.35,1.02,.72,-.39),(4.47,.55,.73,-.38),(5.48,.44,.85,-.33),
                         (6.38,.47,1,-.26),(6.56,1.3,1.04,-.25)]]
for y,w,z,b,e in [(7.12,1.14,1.72,-.21,1.31),(7.72,1.25,1.70,-.18,1.42),
                  (8.8,1.55,1.59,-.15,1.27),(9.8,1.86,1.48,-.16,1.13),
                  (10.7,2.22,1.33,-.17,.99),(12.5,2.34,1.05,-.18,.78),
                  (14,2.32,.8,-.19,.66),(15.7,2.24,.61,-.18,.55),(17.3,2.05,.52,-.15,.48),
                  (18.2,1.66,.44,-.12,.42),(18.68,.98,.33,-.07,.32),(19.05,.27,.24,.04,.22)]:
    if naval and y<10.7: w += min(.33,(y-6.6)*.2)
    body.append((y,[(0,z),(.23*w,z*.91+.035),(.43*w,e),(.72*w,.47 if y<17 else .28),
                    (w,.25 if y<17 else .15),(.74*w,.025),(.51*w,b+.06),(.26*w,b+.014),(0,b)]))
m.body('Body',body,around=3,step=.19,sharp={4:[(3.9,0),(5,1),(16,1),(18,0)],
       2:[(4,0),(4.35,1),(6.6,1),(7,0)],1:[(4,0),(4.35,1),(6.6,1),(7,0)]},caps=('skin','skin'))
flight_deck(m,can,[(4.77,.078,.34),(6.63,.111,.04),(7.11,.09,0)],(5.64,1.629),
            ball=(.265 if naval else 0,3.76,1.20,.157))
m.rod('Probe',(0,0,0),(0,.32,.055),.011,.023,10,'metal')
blade(m,6.92,1.66,.25,.17)
# Dorsal brake conforms to the long spine; ribbing is visible when raised.
m.on = 'speedbrake.dorsal'
m.pivot(m.on,'speedbrake',(0,7.7,1.7),(1,0,0),-.88)
for k,d in enumerate([0,-.047]):
    rows = [[(a*w,y,z-dz*a*a+d) for a in (-1,-.72,-.4,0,.4,.72,1)] for y,w,z,dz in
            [(7.65,.36,1.74,.16),(8.6,.5,1.65,.18),(9.9,.535,1.50,.15),(10.24,.39,1.443,.075)]]
    m.grid('Brake' if not k else 'Brake lining',rows,False,'skin' if not k else 'door',outside=lambda p,k=k:(0,0,1-2*k))
m.on = None
m.body('Sting',[ellipse(*a) for a in [(16.3,.11,.24,.55),(17.65,.35,-.17,.62),
       (18.86,.415,-.28,.54),(length-1.27,.32,-.23,.41),(length-.38,.149,-.10,.20),
       (length,.026,.02,.07)]],around=2,step=.255,caps=('skin','skin'))
for s,word in SIDES:
    sections = [(1.82,9.8,15.49,.255,.18),(2.35,10.34,15.62,.22,.145),
                (4.24,12.17,16.28,.115,.096),(5.35,13.23,16.64,.059,.066),
                (7.21,15.03,17.21,-.044,.037)]
    if naval:
        # The deck joint is roughly halfway to the tip, well inboard of the land jet's rib.
        sections = [(1.82,9.68,15.73,.255,.18),(2.35,10.22,15.86,.22,.145),
                    (3.53,11.44,16.25,.154,.112)]
        m.foil('Canard',[(1,6.8,8.99,.34,.07),(1.44,7,8.86,.365,.064),
                         (3.18,8.14,8.93,.27,.029),(3.25,8.26,8.91,.26,.016)],s,gap=.38)
        wing(m,s,word,sections,1,2)
        # Collinear knuckles just above the upper skin. Both halves have their own end faces.
        knuckles(s,3.53,.267,[(12.18,.23),(12.77,.25),(13.65,.25),(14.63,.22),(15.02,.20)],.047)
        m.on = 'wing.fold.'+word
        m.pivot(m.on,'fold',(s*3.53,11.44,.267),(0,1,0),s*radians(120))
        # Small overlap at the cut survives separate position quantisation in the GLB.
        m.foil('Wing outer '+word,[(3.529,11.44,16.25,.154,.112),
               (5.35,13.15,16.65,.059,.066),(7.21,14.91,16.94,-.044,.037)],s,gap=.38)
    else:
        wing(m,s,word,sections,1,3)
    m.box('Rail',(s*7.26,15.34 if naval else 15.76,-.043),(.18,3.34,.163),bevel=.035)
    m.box('Nav light',(s*7.334,14.27,-.043),(.03,.21,.097),bevel=.013)
    for x,y,z in [(3.05,11.58,.13),(4.96,13.26,.055),(6.22,14.7,-.03)]:
        if naval: m.on = 'wing.fold.'+word if x>3.53 else None
        pylon(m,s*x,y,y+1.83,z,z-.29,rail=2.04)
    m.on = None
    # Recessed, raked mouths change from squared to circular sections ahead of the metal collars.
    shell(m,'Nacelle',[(8.54,1.04,-.46,.493,.57,.29,1.51),(10.68,1.13,-.43,.535,.68,.37,.22),
          (12.03,1.15,-.41,.593,.745,.59,0),(13.93,1.14,-.34,.63,.78,.82,0),
          (15.86,1.13,-.26,.643,.74,.93,0),(17.24,1.13,-.186,.635,.69,1,0),
          (18.61,1.13,-.126,.594,.60,1,0),(18.92,1.13,-.12,.557,.557,1,0)],s,n=36,intake=1.07)
    nozzle(m,s*1.13,-.12,18.81,20.16,.579,.483,16)
    m.plate('Splitter',[(s*.527,8.36,.136),(s*1.53,8.36,.136),(s*1.6,10.7,.18),
                       (s*.54,10.7,.18)],.039,(0,0,1),bevel=.008)
    shell(m,'Boom',[(12.64,2.01,.26,.1,.10,1,0),(14.5,2.04,.24,.238,.339,.74,0),
          (17.52,2.055,.20,.255,.39,.8,0),(19.27,1.999,.135,.204,.253,.92,0),
          (20.14,1.97,.073,.05,.067,1,0)],s,n=20)
    m.foil('Fin '+word,[(.32,15.01,18.51,2.08,.127),(.89,15.46,18.54,2.10,.101),
           (2.93,17.06,18.66,2.14,.053),(3.51,17.5,18.70,2.16,.037),
           (3.92,17.84,17.99,2.19,.021)],s,upright=True,gap=.32)
    m.tube('Fin aerial',[(16.37,.012),(16.66,.057),(18.66,.052),(18.78,.021)],12,x=s*2.14,z=2.935,caps=('skin','skin'))
    shell(m,'Fin scoop',[(14.94,2.08,.675,.081,.114,.65,0),(15.48,2.08,.674,.129,.167,.75,0),
          (16.62,2.08,.56,.06,.08,1,0)],s,n=14,intake=.27)
    m.foil('Ventral',[(-1.27,16.61,16.76,2.23,.018),(-1.02,16.46,17.69,2.2,.027),
           (.12,15.69,17.92,2.06,.064)],s,upright=True,gap=.33)
    tp = [(1.89,16.78,19.97,.067,.111),(2.18,16.93,20.07,.052,.101),
          (4.16,19.09,20.4,-.036,.041),(4.66,19.64,19.73,-.056,.012)]
    if naval:
        m.foil('Tailplane root '+word,tp[:2]+[(3.34,18.20,20.27,.001,.067)],s,gap=.345)
        knuckles(s,3.34,.068,[(18.79,.056),(19.58,.037)],.029)
        m.on = 'tailplane.fold.'+word
        m.pivot(m.on,'fold',(s*3.34,18.20,.068),(0,1,0),s*radians(96))
        m.foil('Tailplane tip '+word,[(3.339,18.20,20.27,.001,.067),
               (4.27,19.14,20.4,-.036,.041),(4.79,19.68,19.83,-.056,.014)],s,gap=.345)
        m.on = None
    else:
        m.foil('Tailplane '+word,tp,s,gap=.345)
    gear(m,word,(s*1.837,12.51,.04),(s*2.19,12.93,-1.49),.51,.326,1.65,
         brace=(s*1.72,13.71,.02),door=[(s*2.09,12.12,.08),(s*2.09,13.42,.08),
                                        (s*2.46,13.41,-.91),(s*2.46,12.33,-.91)])
    m.rod('Side probe',(s*.59,3.49,.68),(s*.833,3.12,.64),.037,.013,9,'metal')
gear(m,'nose',(0,6.68,-.21),(0,6.92,-1.66),.34,.185 if naval else .24,1.69,twins=naval,
     brace=(0,7.73,-.117),door=[(.29,6.15,-.21),(.29,7.5,-.21),(.4,7.5,-.71),(.4,6.15,-.71)])
if naval:
    m.on = 'hook.arrestor'
    m.pivot(m.on,'hook',(0,18.25,-.22),(1,0,0),.91)
    m.rod('Hook shank',(0,18.25,-.22),(0,20.51,-.34),.074,.045,12,'steel')
    m.rod('Hook foot',(0,20.49,-.34),(0,20.61,-.45),.087,.074,10,'metal')
    m.on = None
m.finish(out,texels=3072,margin=.002,ao=1280,ao_dist=.8,cull=False,far=2680)

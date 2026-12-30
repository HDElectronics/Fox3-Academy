"""Industrial repair hall with a steel clerestory, skylights and paired shutter doors."""
IDS = ['building']
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from masonry import Structure, X, Y, Z, SIDES, np
from coachwork import rx
m=Structure('building',40)
m.block('Footing',(0,20,.164),(23.714,39.552,.327),'base',.086)
m.box('Shadow floor',(0,20,.341),(22.723,38.952,.051),'dark')
for s in SIDES:
    x=s*11.472
    m.block('Wall',(x,20,5.214),(.312,38.993,10.192),'stone',.077)
    m.block('Base course',(x,20,1.004),(.487,39.046,1.566),'base')
    for y in np.linspace(1.083,38.917,7):
        m.box('Column',(x,y,5.271),(.687,.543,10.162),'stone',.064)
    for y in np.linspace(4.24,35.76,6):
        for z in (3.886,7.895):
            m.block('Pane',(s*11.649,y,z),(.104,4.814,2.134),'pane',.03)
            for dy in np.linspace(-2.374,2.374,6):
                m.box('Mullion',(s*11.712,y+dy,z),(.119,.091,2.221),'steel')
            for dz in (1.053,.317,-1.053):
                m.box('Transom',(s*11.729,y,z+dz),(.145,4.833,.089),'roof')
            m.box('Sill',(s*11.74,y,z-1.166),(.419,5.004,.161),'stone',.037)
        m.box('Flashing',(s*11.679,y,5.827),(.182,5.996,.12),'roof')
    m.block('Gutter',(s*11.858,20,10.236),(.257,39.743,.237),'steel')
    for y in (1.081,13.698,26.306,38.917):
        m.pipe([(s*11.815,y,10.269),(s*11.947,y,9.477),(s*11.947,y,.777),(s*12.226,y,.321)],.118,'roof','Drain')
        for z in (1.831,5.163,8.656):
            m.box('Pipe clip',(s*11.894,y,z),(.377,.334,.121),'steel')
    # Two transverse end walls. Real lintels, raised channels and deep reveals for the roller doors.
    y=20+s*19.311
    m.block('End wall',(0,y,5.31),(23.273,.398,10.184),'stone',.042)
    gable=[(-11.665,y,10.223),(11.665,y,10.223),(0,y,13.269)]
    m.plate('Gable',gable,.433,Y,'stone',.041)
    m.remote.append(('solid','Gable',[[np.array(p)+dy*Y for p in gable] for dy in (-.19,.19)]))
    m.box('Cornice',(0,y,10.121),(23.592,.6,.31),'base',.057)
    for x in (-5.912,5.912):
        m.block('Opening',(x,y+s*.222,3.483),(6.884,.309,6.457),'dark',.042)
        m.block('Shutter',(x,y+s*.348,3.487),(6.524,.147,6.247),'olive',.033)
        m.box('Hood',(x,y+s*.331,6.912),(7.404,.609,.637),'roof',.061)
        for k in SIDES:
            m.box('Guide',(x+k*3.413,y+s*.324,3.504),(.178,.421,6.494),'steel',.031)
            m.box('Pier',(x+k*3.772,y,5.166),(.511,.824,10.249),'stone',.061)
            m.rod('Post',(x+k*3.687,y+s*.532,.24),(x+k*3.687,y+s*.532,1.517),.127,seg=10,mat='amber')
        for i in range(14):
            m.box('Shutter seam',(x,y+s*.425,.583+i*.434),(6.506,.073,.061),'steel')
        m.block('Sky band',(x,y+s*.233,8.398),(6.757,.093,1.533),'pane')
        for dx in np.linspace(-3.317,3.317,7):
            m.box('Transom',(x+dx,y+s*.304,8.398),(.117,.119,1.618),'steel')
    m.door(0,y+s*.227,.361,1.471,2.473,s>0)
    m.box('Sign',(0,y+s*.221,6.794),(3.217,.198,1.611),'roof',.073)
    for j in range(9):
        m.box('Grille',(0,y+s*.267,10.621+j*.154),(3.219,.233,.097),'steel')
# Roof panels rotate inward around opposite eaves. Separate purlins show through after collapse.
for y in np.linspace(1,39,7):
    m.box('Purlin',(0,y,10.019),(22.952,.331,.372),'steel')
    for s in SIDES:
        m.pipe([(s*11.544,y,9.999),(s*7.423,y,11.133),(0,y,12.925)],.137)
for s in SIDES:
    rot=np.array([[.969,0,s*.247],[0,1,0],[-s*.247,0,.969]])
    for i in range(5):
        y=4+8*i
        if 0<i<4:
            angle=[0,.393,.848,.514,0][i] if s==1 else [0,.616,.453,.827,0][i]
            m.section('roof'+str(s)+'_'+str(i),(s*11.644,y,10.239),Y,s*angle)
        centre=np.array([s*5.923,y,11.789])
        m.block('Roof',centre,(12.274,7.999,.22),'roof',.033,rot)
        for j in range(10):
            m.box('Seam',centre+rot@[0,-3.943+j*.8,.131],(12.242,.073,.123),'steel',rot=rot)
        if i in (1,2,3):
            m.box('Skylight rim',centre+rot@[0,0,.203],(3.813,4.456,.198),'steel',.033,rot)
            m.block('Skylight',centre+rot@[0,0,.332],(3.609,4.211,.085),'pane',.03,rot)
            for dy in (-1.055,0,1.055):
                m.box('Bar',centre+rot@[0,dy,.394],(3.752,.071,.083),'roof',rot=rot)
            m.box('Spine',centre+rot@[0,0,.394],(.108,4.211,.097),'roof',rot=rot)
        else:
            m.stack(s*7.73,y,11.413,1.049,.473)
        if s>0:
            m.box('Ridge',(0,y,13.367),(.507,7.986,.228),'steel',.094)
        m.on=None
m.build()

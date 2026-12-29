"""Long six-wheel tracked family: shared deck, shutters and roof furniture."""
from coachwork import SIDES, X, Y, Z, rx
from crawler import chassis, skirt


def lower(m, deck=1.78):
    chassis(m,3.207,deck,6,1.698,7.561,.407)
    skirt(m,3.207,deck,1.517,8.993,6)
    for s in SIDES:
        m.vent(s*.655,8.405,deck,.992,.997)
        m.grip((s*1.246,1.741,deck-.009),Y*.622,Z*.084)
        m.grip((s*1.267,8.412,deck-.009),Y*.548,Z*.124)
    m.pipe([(-1.228,.555,1.441),(-.678,.429,1.409),(.729,.429,1.409),(1.228,.555,1.441)],.022)


def cabin(m,end,top):
    m.slab('Van body',[(.789,1.597),(2.006,top-.194),(2.356,top),(end-.194,top),
                    (end,top-.311),(end,1.636)],-1.435,1.435)
    for s in SIDES:
        m.block('Visor',(s*.518,1.608,top-.576),(.939,.126,.711),'rubber',.045,rx(-.81))
        m.box('Window',(s*.518,1.566,top-.524),(.794,.043,.579),'pane',.014,rx(-.81))
        m.box('Shade',(s*.518,1.792,top-.236),(.919,.557,.056),'skin',.016,rx(.197))
        m.hatch(s*.739,2.754,top,.353)
        m.grip((s*1.434,2.34,top-.467),Y*.498,X*s*.097)
        for y in (2.382,end-.293):
            m.rod('Tie down',(s*1.286,y,top-.044),(s*1.286,y,top+.098),.075,seg=10)
        m.box('Drip lip',(s*1.438,(end+2.25)/2,top-.183),(.066,end-2.267,.068),'olive')
    for x in (-.205,.205):
        m.pipe([(x,.139,.673),(x,.139,1.097),(x,.664,1.574),(x,.889,1.669)])
    for y,z in ((.139,.715),(.139,1.09),(.449,1.379)):
        m.pipe([(-.205,y,z),(.205,y,z)])

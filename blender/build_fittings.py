"""Blender -b --factory-startup --python blender/build_fittings.py
Additional fittings for the four stations, in the coordinate system of build_lab.
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import box, cyl, mat, reset, join, export_glb, link
import bpy

reset()
rng = random.Random(28)
steel = mat('Titanium', (.25,.33,.38), .31, .78)
rim = mat('Pearl', (.68,.75,.78), .33, .38)
ink = mat('Carbon', (.017,.033,.052), .44, .23)
orange = mat('Enamel', (.91,.16,.034), .32, .25)
lit = mat('Ice', (.1,.58,.8), .26, 0, (.25,.83,1), 2)
leaf = mat('Basil', (.065,.29,.053), .55)
lime = mat('Seedling', (.27,.56,.065), .52)
pieces = []
def block(size, pos, m=steel, b=0, angle=0):
    obj = box('panel',size,pos,m,b,1)
    obj.rotation_euler.y = angle
    pieces.append(obj)

def disc(r,h,pos,m,axis='z',n=16):
    obj = cyl('ferrule',r,h,pos,m,n)
    if axis == 'x': obj.rotation_euler.y = math.pi/2
    if axis == 'y': obj.rotation_euler.x = math.pi/2
    pieces.append(obj)

# A recessed service rail, continuous luminaire and two vented hatches
block((2.27,.017,.264),(0,1.722,.867),ink,.006)
block((2.28,.03,.022),(0,1.625,1.003),steel,.005)
block((2.22,.014,.006),(0,1.609,1.003),lit)
block((2.28,.024,.024),(0,1.694,.735),steel,.004)
for s in (-1,1):
    for x,w in [(.94,.36),(.548,.39)]:
        block((w,.025,.211),(s*x,1.701,.865),steel,.01)
        for dx in (-1,1):
            for z in (.778,.952):
                disc(.006,.004,(s*x+dx*(w/2-.02),1.687,z),ink,'y',8)
    for k in range(14):
        block((.011,.005,.084),(s*(.426+.019*k),1.686,.866),ink,.002,.28)
    block((.21,.024,.056),(s*.94,1.687,.86),ink,.006)
    for i in range(3):
        disc(.015,.018,(s*(.88+i*.06),1.667,.86),rim,'y')
        disc(.011,.021,(s*(.88+i*.06),1.666,.86),ink,'y')
    block((.026,.025,.21),(s*.315,1.696,.865),orange,.005)
    block((.014,.009,.126),(s*.315,1.679,.865),ink,.002)
    for k in range(3):
        block((.009,.006,.018),(s*.315,1.672,.9-k*.03),lit)
    for x in (1,.8 if s==-1 else .85):
        disc(.036,.026,(s*x,1.73,1.16),ink)
        disc(.037,.008,(s*x,1.73,1.143),orange)
        disc(.0356,.046,(s*x,1.73,1.094),rim)
        disc(.039,.007,(s*x,1.73,1.037),steel)
    for x in (1.018,1.116):
        block((.022,.017,.23),(s*x,1.022,.52),ink,.005)
    # Window compression posts and segmented mullion joints
    block((.086,.08,1.8),(s*2.055,2.76,1.85),ink,.009)
    for z in (1.16,2.53):
        block((.125,.095,.23),(s*2.055,2.735,z),steel,.01)
        block((.115,.026,.04),(s*2.055,2.68,z),orange,.003)
    block((.013,.012,1.1),(s*2.029,2.713,1.847),lit)
for x in (-1,0,1):
    for z in (1.05,2.65):
        block((.081,.12,.20),(x,3,z),ink,.012)
        block((.084,.124,.018),(x,3,z+(.067 if z<2 else -.067)),steel,.004)

# Curled double-sided leaves with a raised midrib
for s in (-1,1):
    for clump in range(4):
        for i in range(12):
            a = i*2.4+clump
            reach = rng.uniform(.065,.145)
            h = rng.uniform(.1,.32)
            width = rng.uniform(.022,.046)
            verts, faces = [], []
            for j in range(6):
                t = j/5
                radius = reach*t**1.65
                for side in (-1,0,1):
                    lateral = side*width*(.008+math.sin(math.pi*t)**.8)
                    verts.append((s*(1.56+clump*.118)+radius*math.cos(a)-lateral*math.sin(a),
                                  2.816+radius*math.sin(a)+lateral*math.cos(a),
                                  1.042+h*math.sin(t*1.96)-abs(lateral)*.44))
                if j:
                    for k in (0,1):
                        p = 3*j+k
                        faces.append((p-3,p-2,p+1,p))
            me=bpy.data.meshes.new('sprout')
            me.from_pydata(verts,[],faces)
            o=link(bpy.data.objects.new('leaf',me))
            me.materials.append(lime if i%3==1 else leaf)
            pieces.append(o)

# West wall: emergency equipment locker, tank cooling fins and insulated supply lines
for s in (-1,1):
    block((.12,.06,.89),(-3.80,-2+s*.481,1.47),steel,.012)
    block((.021,.038,.21),(-3.731,-2+s*.481,1.35),orange,.006)
    for z in (1.11,1.57):
        disc(.016,.05,(-3.822,-2+s*.386,z),ink,'x',10)
    for k in range(6):
        block((.012,.015,.09),(-3.842,-2+s*(.222+k*.023),1.22),ink,.003)
    block((.12,.12,1.88),(-3.89,1+s*1.06,1.55),ink,.01)
    block((.014,.022,1.23),(-3.823,1+s*1.06,1.55),lit)
    for z in (.79,2.32):
        block((.17,.163,.14),(-3.89,1+s*1.06,z),steel,.014)
        block((.012,.128,.04),(-3.8,1+s*1.06,z),orange,.003)
    for k in range(3):
        x,y = -5.47+k*.19,1+s*.80
        disc(.07,2.95,(x,y,1.5),[steel,orange,ink][k])
        for z in (.78,1.03,1.9,2.15):
            disc(.085,.065,(x,y,z),rim)
    block((.055,.042,2.24),(-5.86,1+s*.55,1.44),lit)
block((.125,1.02,.05),(-3.80,-2,1.014),ink,.01)
block((.08,.84,.02),(-3.74,-2,1.635),lit,.005)
block((.145,1.02,.044),(-3.79,-2,1.668),steel,.006)
for z,r,m in ((.19,.525,orange),(.23,.504,steel),(.265,.48,lit),(.94,.5,ink),(1.048,.49,ink),(1.715,.5,steel),(1.75,.527,orange),(1.93,.541,ink)):
    disc(r,.031,(-5,1,z),m,n=56)
for i in range(36):
    a=i*math.tau/36
    disc(.017,.094,(-5+.518*math.cos(a),1+.518*math.sin(a),1.842),rim,n=8)
for i in range(13):
    block((.014,.067 if i%3==0 else .036,.009),(-4.535,.94,.45+i*.09),rim)

# Repeated floor and ceiling services, electronics by graph wall
for s in (-1,1):
    for z in (.23,2.70):
        block((.05,5.82,.046),(s*3.858,0,z),steel,.007)
    for y in (-2.5,-1.5,-.5,.5,1.5,2.5):
        for z in (.36,2.59):
            for dy in (-.405,.405):
                disc(.016,.016,(s*3.883,y+dy,z),ink,'x',8)
    for y in [1.25*s+.1]:
        block((6.28,.048,.05),(0,y,2.94),ink,.006)
    for i in range(6):
        block((.052,.24,.02),(s*3.8,-1.55, .32+i*.061),steel,.004)
    block((.064,.034,1.36),(3.81,-1.55+s*1.17,1.55),steel,.009)
    block((.017,.017,.55),(3.771,-1.55+s*1.17,1.55),lit)
block((.055,1.44,.044),(2.58,.55,.643),ink,.008)
for s in (-1,1):
    block((.75,.012,.008),(0,s*2.86,.164),lit)
for i in range(4):
    block((.018,1.58,.055),(3.53,2, .316+i*.5),ink,.003)
    block((.012,1.42,.012),(3.512,2, .316+i*.5),lit)
block((.015,1.22,.012),(2.549,.55,.643),lit)
export_glb(os.path.join(os.path.dirname(__file__),'../assets/fittings.glb'), [join(pieces,'Fittings')])

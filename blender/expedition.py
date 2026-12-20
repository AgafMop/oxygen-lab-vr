"""Blender 5.1. Rig, in metres, with local pivots for two-link IK.
Run with -b --factory-startup --python blender/expedition.py
"""
import os,sys,math
sys.path.insert(0,os.path.dirname(__file__))
from common import *

white=(.81,.84,.83)
fabric=(.52,.59,.61)
rubber=(.018,.028,.043)
graphite=(.065,.095,.12)
titanium=(.25,.32,.37)
orange=(.96,.165,.034)
ice=(.06,.87,1)
def build(doctor):
    reset()
    accent=orange if doctor else (.038,.21,.34)
    suit=mat('M_suit',(1,1,1),.54,.12)
    nt=suit.node_tree
    color=nt.nodes.new('ShaderNodeVertexColor')
    color.layer_name='Cloth'
    nt.links.new(color.outputs['Color'],nt.nodes['Principled BSDF'].inputs['Base Color'])
    visor=mat('M_visor',(.018,.038,.052),.14,.76)
    pending=[]
    parts=[]
    def add(o,tint):
        if tint:
            c=o.data.color_attributes.new(name='Cloth',type='BYTE_COLOR',domain='POINT')
            for v in o.data.vertices:
                ao=.8+.2*max(-1,min(1,v.normal.z))
                c.data[v.index].color=(*[x*ao for x in tint],1)
            o.data.color_attributes.active_color=c
        pending.append(o)
        return o
    def B(pos,size,t=white,b=.009):
        return add(box('P',size,pos,suit,min(b,min(size)*.45),2),t)
    def D(pos,r,h,t,axis='z'):
        o=add(cyl('D',r,h,pos,suit,20),t)
        if axis=='x': o.rotation_euler.y=math.pi/2
        if axis=='y': o.rotation_euler.x=math.pi/2
        return o
    def S(pos,scale,t):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1,location=pos,segments=24,ring_count=14)
        o=bpy.context.object
        o.scale=scale
        o.data.materials.append(suit if t else visor)
        smooth(o)
        return add(o,t)
    def shell(x,z,profile,t=white,depth=1):
        o=add(lathe('shell',[(r,u) for u,r in profile],(x,0,z),suit,24),t)
        o.scale.y=depth
        return o
    def joint(name,point,parent):
        o=join(pending,'C_'+name)
        pending.clear()
        bpy.context.scene.cursor.location=point
        bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
        bpy.context.view_layer.update()
        o.parent=parent
        o.matrix_parent_inverse=parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        parts.append(o)
        return o
    root=empty('C_root',(0,0,0))
    parts.append(root)
    w=.204 if doctor else .222
    shell(0,0,[(.84,0),(.864,.149),(.93,.19),(.98,.186),(1.03,.154),(1.11,.156),(1.17,.17),(1.31,w),(1.378,w),(1.427,.154),(1.46,.11),(1.46,0)],white,.72)
    for i in range(5):
        D((0,0,1.026+i*.024),.162,.018,graphite if i==0 else fabric).scale.y=.75
    D((0,0,.99),.185,.061,rubber).scale.y=.76
    B((0,-.144,.99),(.103,.032,.058),titanium)
    B((0,-.164,.99),(.066,.009,.032),accent)
    B((0,.165,1.235),(.30,.16,.43),graphite,.034)
    B((0,.254,1.239),(.263,.062,.35),white,.025)
    for i in range(5): B((0,.288,1.138+i*.017),(.172,.01,.009),rubber)
    for s in (-1,1):
        B((s*.14,-.088,1.303),(.039,.045,.247),graphite).rotation_euler.y=s*.112
        B((s*.136,-.114,1.245),(.05,.026,.056),titanium)
        B((s*.141,-.109,.99),(.078,.064,.101),graphite)
        B((s*.141,-.144,1.01),(.08,.016,.03),fabric)
        D((s*.17,.19,1.244),.037,.274,titanium)
        for z in (1.123,1.36): D((s*.17,.19,z),.042,.03,accent)
    B((0,-.137,1.308),(.242,.065,.17),white,.024)
    B((0,-.171,1.29),(.184,.02,.1),graphite)
    B((-.023,-.183,1.29),(.105,.007,.058),rubber)
    for j in range(4): B((-.059+j*.023,-.188,1.286),(.012,.005,.023+.006*j),ice)
    D((.058,-.185,1.29),.024,.017,accent,'y')
    B((0,-.174,1.371),(.19,.011,.015),accent)
    for z,r,h,t in [(1.435,.145,.044,graphite),(1.461,.161,.016,titanium),(1.477,.154,.013,accent),(1.495,.141,.028,rubber)]:
        D((0,0,z),r,h,t)
    torso=joint('torso',(0,0,.95),root)
    S((0,.004,1.633),(.169,.167,.181),white)
    S((0,-.064,1.636),(.165,.147,.143),rubber)
    for s in (-1,1):
        x=.168*s
        D((x,0,1.637),.069,.035,graphite,'x')
        D((x+s*.02,0,1.637),.054,.014,white,'x')
        D((x+s*.029,0,1.637),.036,.007,accent,'x')
        B((s*.102,-.134,1.747),(.048,.04,.028),graphite)
        B((s*.102,-.156,1.747),(.037,.007,.014),ice)
    B((0,-.152,1.512),(.11,.04,.032),fabric)
    for j in range(6): B((-.035+j*.014,-.174,1.513),(.007,.005,.017),rubber)
    S((0,-.084,1.641),(.154,.142,.124),None)
    joint('head',(0,0,1.495),torso)
    for side,s in [('L',-1),('R',1)]:
        x=s*(.229 if doctor else .245)
        S((x,0,1.362),(.085,.093,.093),fabric)
        shell(x,1.372,[(-.29,.056),(-.264,.068),(-.246,.065),(-.23,.072),(-.187,.068),(-.103,.077),(-.06,.081),(0,.081),(.036,.071),(.065,.045),(.069,0)])
        D((x,0,1.305),.082,.04,accent)
        D((x,0,1.277),.08,.01,rubber)
        B((x+s*.072,0,1.197),(.018,.091,.092),graphite)
        D((x+s*.085,0,1.203),.032,.009,accent,'x')
        joint('arm'+side,(x,0,1.37),torso)
        S((x,0,1.08),(.067,.07,.068),graphite)
        shell(x,1.08,[(-.26,.046),(-.20,.055),(-.165,.061),(-.141,.059),(-.083,.071),(-.055,.069),(-.036,.061)])
        for i in range(3): D((x,0,1.058-i*.015),.068,.008,titanium)
        D((x,0,.857),.059,.045,graphite)
        D((x,0,.868),.061,.016,accent)
        B((x,-.055,.931),(.079,.026,.076),graphite)
        B((x,-.071,.931),(.051,.008,.042),ice)
        joint('elbow'+side,(x,0,1.08),parts[-1])
        S((x,0,.796),(.05,.057,.065),white)
        for j in range(4):
            B((x-s*.01,-.038+j*.024,.736+abs(1-j)*.006),(.054,.022,.07),rubber,.009).rotation_euler.y=s*.28
        S((x-s*.035,-.045,.785),(.022,.025,.046),graphite).rotation_euler.x=-.48
        joint('hand'+side,(x,0,.837),parts[-1])
        x=s*.105
        shell(x,.92,[(-.416,.076),(-.36,.091),(-.34,.084),(-.313,.093),(-.202,.098),(-.10,.105),(-.004,.093),(.018,0)],white,1.14)
        B((x+s*.075,-.039,.722),(.052,.141,.182),fabric,.018)
        B((x+s*.097,-.039,.765),(.022,.145,.065),white)
        D((x,0,.621),.096,.03,graphite).scale.y=1.12
        joint('leg'+side,(x,0,.92),root)
        S((x,0,.51),(.089,.093,.09),graphite)
        B((x,-.083,.505),(.128,.066,.118),titanium,.03)
        B((x,-.114,.506),(.096,.013,.064),fabric)
        shell(x,.51,[(-.38,.067),(-.26,.078),(-.225,.084),(-.168,.092),(-.102,.091),(-.059,.081)],white,1.06)
        for i in range(4): D((x,0,.235-i*.018),.079,.012,fabric)
        D((x,0,.167),.081,.035,accent)
        joint('knee'+side,(x,0,.51),parts[-1])
        B((x,-.049,.076),(.173,.27,.123),graphite,.036)
        B((x,-.05,.026),(.184,.278,.05),rubber,.019)
        B((x,-.039,.118),(.163,.177,.073),fabric,.022)
        joint('boot'+side,(x,0,.122),parts[-1])
    export_glb(os.path.join(CACHE,'crew_f_raw.glb' if doctor else 'crew_raw.glb'),parts)

for doctor in (True,False):
    build(doctor)

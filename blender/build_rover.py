"""Six-wheel Tamar survey vehicle, metres, nose +X. Build with Blender 5.1:
blender -b --factory-startup --python blender/build_rover.py
node tools/optimize.mjs blender/cache/rover_raw.glb assets/rover.glb
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import CACHE, box, cyl, export_glb, join, lathe, link, mat, reset

reset()
paint = mat('Ceramic', (1, 1, 1), .51, .32)
glass = mat('Polarized', (.018, .063, .094), .16, .69)
lamp = mat('Floodlights', (1, .83, .51), emit=(1, .78, .48), emit_strength=4)
signal = mat('Position', (1, .14, .008), emit=(1, .095, .001), emit_strength=2)
node = paint.node_tree.nodes.new('ShaderNodeVertexColor')
node.layer_name = 'Finish'
paint.node_tree.links.new(node.outputs['Color'], paint.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
ivory = (.84, .79, .68)
steel = (.34, .36, .34)
carbon = (.024, .028, .032)
iron = (.105, .108, .102)
orange = (.91, .155, .021)
rubber = (.029, .023, .021)
sand = (.095, .066, .05)
parts = []


def add(o, color):
    if isinstance(color, tuple):
        attr = o.data.color_attributes.new(name='Finish', domain='POINT', type='BYTE_COLOR')
        attr.data.foreach_set('color', (*color, 1)*len(o.data.vertices))
        o.data.color_attributes.active_color = attr
    parts.append(o)
    return o


def material(c):
    return paint if isinstance(c, tuple) else c


def panel(p, size, c, bevel=0, angle=0):
    o = box('plate', size, p, material(c), bevel, 2)
    o.rotation_euler.y = angle
    return add(o, c)


def rod(a, b, r, c, sides=10):
    a, b = Vector(a), Vector(b)
    o = cyl('strut', r, (b-a).length, (a+b)*.5, material(c), sides)
    o.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
    return add(o, c)


def shell(outline, width, c, center=0, bevel=.02):
    # Extruded side profile with folded edges.
    pts = [(x, center+s*width/2, z) for s in (-1, 1) for x,z in outline]
    n = len(outline)
    faces = [list(range(n)), list(reversed(range(n, n*2)))]
    faces += [(j, j+n, (j+1)%n+n, (j+1)%n) for j in range(n)]
    mesh = bpy.data.meshes.new('shell')
    mesh.from_pydata(pts, [], faces)
    mesh.materials.append(material(c))
    o = link(bpy.data.objects.new('casting',mesh))
    if bevel:
        mod = o.modifiers.new('Edge', 'BEVEL')
        mod.width, mod.segments = bevel, 2
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return add(o,c)


def finish(name):
    o = join(parts, name)
    bpy.context.scene.cursor.location = (0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    parts.clear()
    return o


# One reusable wheel. Its axle becomes +Z in Three.js. Outer rolling radius .48.
tire = lathe('Tire', [(.23,-.16),(.345,-.175),(.417,-.15),(.455,-.112),
                      (.455,.112),(.428,.15),(.38,.175),(.276,.182),(.23,.15),
                      (.23,-.16)], (0,0,0), paint, 36)
tire.rotation_euler.x = math.pi/2
add(tire,rubber)
for j in range(26):
    a = j*math.tau/26
    for s in (-1,1):
        tread=panel((.458*math.sin(a),s*.076,.458*math.cos(a)),(.066,.164,.044),sand)
        tread.rotation_euler.order='YXZ'
        tread.rotation_euler.y=a
        tread.rotation_euler.z=s*.27
    if j%2==0:
        panel((.374*math.sin(a),-.161,.374*math.cos(a)),(.043,.028,.09),sand,0,a)
for radius, depth, color in [(.278,.16,iron),(.246,.18,steel),(.204,.19,carbon),(.096,.207,orange),(.064,.226,steel)]:
    rod((0,-depth,0),(0,.14,0),radius,color,28)
for i in range(7):
    a=i*math.tau/7
    panel((.145*math.sin(a),-.194,.145*math.cos(a)),(.051,.027,.123),steel,0,a+.21)
    x,z=.221*math.sin(a),.221*math.cos(a)
    rod((x,-.18,z),(x,-.196,z),.014,carbon,6)
panel((0,-.183,.321),(.059,.011,.071),ivory)
wheel=finish('Axle')

# Inset hull and chamfered pressurised cabin.
panel((0,0,.715),(3.87,1.11,.39),iron,.082)
panel((-.07,0,.962),(4.16,1.58,.21),carbon,.062)
shell([(.06,.99),(1.95,.99),(2.08,1.18),(2.08,1.48),(1.61,2.19),
       (1.46,2.26),(.25,2.26),(.06,2.04)],1.55,ivory,bevel=.078)
shell([(.32,1.54),(2.07,1.54),(1.64,2.165),(.32,2.165)],1.565,carbon)
panel((1.863,0,1.858),(.046,1.39,.692),glass,.019,-.594)
for y in [-.68,0,.68]:
    panel((1.891,y,1.86),(.047,.042,.736),iron,.009,-.594)
panel((1.015,0,2.265),(1.49,1.64,.079),steel,.032)
panel((1.57,0,2.36),(.19,1.31,.144),carbon,.024)
for j in range(8):
    panel((1.674,-.54+.155*j,2.365),(.022,.119,.073),lamp)
# Rear equipment trunk, shielding, cargo, thermal radiator and telemetry mast.
panel((-1.02,0,1.332),(1.94,1.47,.64),ivory,.078)
panel((-1.06,0,1.68),(1.99,1.52,.092),iron,.02)
for x in [-1.61,-.89]:
    panel((x,0,1.89),(.66,1.29,.42),steel,.055)
    panel((x,0,2.084),(.68,1.33,.083),ivory,.02)
    for dx in [-.208,.208]:
        panel((x+dx,0,1.92),(.06,1.348,.421),carbon,.012)
rod((-.29,0,1.65),(-.29,0,2.68),.051,steel)
rod((-.29,0,1.65),(-.29,0,2.16),.1,iron)
panel((-.29,0,2.66),(.36,.76,.205),ivory,.049)
for s in [-1,1]:
    rod((-.13,s*.231,2.66),(-.033,s*.231,2.66),.084,carbon,20)
    rod((-.04,s*.231,2.66),(-.022,s*.231,2.66),.056,glass,20)
    rod((-1.965,s*.601,1.63),(-2.07,s*.601,2.75),.013,carbon)
    rod((-1.965,s*.601,1.63),(-2,s*.601,2),.034,steel)
    panel((-1.02,.748*s,1.398),(1.75,.076,.416),iron,.018)
    for i in range(16):
        panel((-1.77+i*.098,s*.796,1.39),(.036,.038,.338),steel,0,-.13)
    panel((-.349,s*.817,1.392),(.34,.073,.431),orange,.017)
    panel((.846,s*.797,1.298),(1.51,.044,.452),iron,.018)
    panel((.846,s*.829,1.298),(1.46,.027,.4),ivory,.011)
    panel((.84,s*.85,1.196),(1.47,.017,.102),orange)
    panel((.54,s*.849,1.418),(.176,.03,.035),carbon)
    for x in [.21,1.41]:
        panel((x,s*.851,1.368),(.052,.025,.18),steel)
    shell([(.445,1.62),(.938,1.62),(.938,2.083),(.445,2.083)],.028,glass,.794*s,.009)
    shell([(1.018,1.62),(1.914,1.62),(1.583,2.083),(1.018,2.083)],.028,glass,.794*s,.009)
    for x in [.372,.978]:
        panel((x,s*.815,1.859),(.042,.035,.58),steel,.009)
    for x in [-1.97,.054]:
        panel((x,s*.786,1.332),(.082,.071,.58),steel,.012)
    for x in [-1.49,0,1.49]:
        # Exposed trailing links and shock absorbers. The fender clears the tread.
        rod((x-.48,s*.618,.84),(x,s*.76,.48),.053,steel)
        rod((x+.32,s*.637,.94),(x,s*.747,.48),.047,orange)
        rod((x,0,.48),(x,s*.83,.48),.119,iron)
        panel((x,s*.878,1.059),(.845,.464,.074),steel,.024)
        for dx in [-1,1]:
            panel((x+dx*.493,s*.881,.981),(.255,.447,.062),iron,.016,dx*.602)
    panel((2.046,s*.536,1.321),(.155,.355,.181),carbon,.029)
    panel((2.129,s*.536,1.332),(.034,.263,.089),lamp,.013)
    panel((-2.012,s*.677,1.442),(.066,.133,.118),signal,.016)
    rod((-2.076,s*.93,1.019),(-2.076,s*.93,1.724),.026,steel)
    rod((-2.076,s*.93,1.724),(-.12,s*.93,1.724),.026,steel)
    for x in [-1.35,-.47]:
        rod((x,s*.93,1.058),(x,s*.93,1.724),.019,steel)
panel((2.107,0,1.348),(.084,.52,.203),iron,.013)
for i in range(6):
    panel((2.158,-.2+i*.08,1.35),(.022,.037,.155),carbon)
panel((2.1,0,.878),(.19,1.82,.145),steel,.036)
rod((.53,0,2.28),(.53,0,2.4),.113,iron)
rod((.53,0,2.4),(.53,0,2.535),.091,signal,18)
body=finish('Surveyor')
export_glb(os.path.join(CACHE,'rover_raw.glb'),[body,wheel])

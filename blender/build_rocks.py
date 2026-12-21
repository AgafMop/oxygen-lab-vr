"""Mars rock field. Run with Blender -b --factory-startup --python blender/build_rocks.py
then node tools/optimize.mjs blender/cache/rocks_raw.glb assets/rocks.glb
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import convex_hull_2d

sys.path.insert(0, os.path.dirname(__file__))
from common import CACHE, reset

reset()
rng = random.Random(7381)
uniform = rng.uniform
tau = math.tau
# In Blender coordinates the window is at y=3, the rover travels along y=10.
sun = Vector((.52, 1, .31)).normalized()
verts, faces, albedo, shadows = [], [], [], []
templates = {}
for level in range(1, 6):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=level, radius=1)
    bm.verts.index_update()
    templates[level] = ([v.co.copy() for v in bm.verts],
                        [tuple(v.index for v in f.verts) for f in bm.faces])
    bm.free()


def projected_shadow(points, x, y, size):
    # Project the actual outline away from the low sun, onto the ground atlas.
    if size < .075:
        return
    pts = [Vector((p.x - sun.x*p.z/sun.z, -p.y + sun.y*p.z/sun.z))
           for p in points if p.z >= 0]
    if len(pts) < 3:
        return
    hull = convex_hull_2d(pts)
    shadows.extend((round(x, 3), round(-y, 3), round(size, 3), len(hull)))
    for j in hull:
        shadows.extend(round(q, 3) for q in pts[j])


def stone(x, y, size, height, yaw):
    # More silhouette detail on near outcrops. Discard the buried underside.
    angle = size / max(2, math.hypot(x, y-2.5))
    level = 5 if angle > .111 else 4 if angle > .05 else 3 if angle > .018 else 2 if angle > .006 else 1
    unit, triangles = templates[level]
    stretch = Vector((size, size*uniform(.54, .9), size*height))
    rot = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(uniform(-.32, .32), 3, 'Y')
    shift = Vector((x, y, -size*height*uniform(.08, .31)))
    seed = Vector([uniform(-30, 30) for _ in range(3)])
    # Intersect slanted fracture planes with a rounded core. These cuts and
    # bedding planes are local to each fragment, before it settled in the sand.
    planes = [(Vector((uniform(-.35,.35), uniform(-.3,.3), 1)), uniform(.63,.97))]
    for k in range(7):
        a = tau * (k + uniform(-.3,.3)) / 7
        planes.append((Vector((math.cos(a), math.sin(a), uniform(-.29,.49))), uniform(.66,1.06)))
    tone = uniform(.65, 1.24)
    tint = Vector(rng.choice([(.235,.085,.042), (.142,.068,.048), (.27,.11,.061), (.121,.06,.045)]))*tone
    local, colors = [], []
    for n in unit:
        radius = 1/max(1, *(n.dot(normal)/d for normal,d in planes))
        p = n*radius
        if level >= 3:
            q = seed + p
            warp = noise.noise(q*2.8)
            rough = noise.noise(q*8.9)
            bed = p.z*19 + 1.4*warp + .37*rough
            groove = max(0, math.cos(bed))**5
            fissure = max(0, 1-abs(p.x+.31*p.y+.12*warp)*13)
            p *= 1 + .16*warp + .063*rough - .056*groove - .11*fissure
            p.z += .043*noise.noise(q*5.7)
            shade = (1+.26*warp+.33*rough)*(1-.32*groove-.46*fissure)
        else:
            p *= uniform(.8,1.12)
            shade = uniform(.75,1.15)
        local.append(shift + rot @ Vector([p[i]*stretch[i] for i in range(3)]))
        colors.append(tint*shade)
    projected_shadow(local,x,y,size)
    used = {}
    for tri in triangles:
        if all(local[j].z < 0 for j in tri):
            continue
        for j in tri:
            if j not in used:
                used[j] = len(verts)
                verts.append(local[j])
                albedo.append(colors[j])
        faces.append(tuple(used[j] for j in tri))


def clear(x,y,r):
    return (y-r > 3.35 and abs(y-10) > 1.15+r
            and (y+r < 20 or abs(x)>17)
            and not (abs(x)>10 and 12 < y < 20))


def outcrop(x,y,size,height,yaw):
    stone(x,y,size,height,yaw)
    # Splinters collect along the foot of the larger exposure.
    for j in range(24):
        a = uniform(0,tau)
        distance = size*uniform(.79, 1.44 if j<5 else 2.75)
        u,v = x + distance*math.cos(a), y + distance*math.sin(a)
        r = size*(uniform(.19,.48) if j<4 else uniform(.03,.14))
        if clear(u,v,r):
            stone(u,v,r,uniform(.34,.88),yaw+uniform(-.9,.9))


for cluster in [(-2.23,7.65,1.11,1.43,-.26), (3.20,7.58,1.21,1.29,.25),
                (.45,8.4,.39,.58,-.35), (-.65,5.89,.51,.54,.34),
                (6.46,6.1,1.37,1.13,.83), (-7.77,5.26,1.23,.76,.4),
                (-5.65,12.98,1.21,.78,-.37), (1.82,14.07,.98,.96,.52),
                (8.13,16.91,1.56,.62,-.05), (-1.48,17.96,.72,.51,.32)]:
    outcrop(*cluster)
for i in range(1200):
    x,y = uniform(-39,39), uniform(3.5,39)
    r = .047 + rng.random()**4*(.24 if abs(x)<9 else .77)
    if clear(x,y,r):
        stone(x,y,r,uniform(.28,1.12),uniform(0,tau))
for i in range(570):
    x,y = uniform(-12,12),uniform(4,18)
    r = uniform(.026,.13)
    if clear(x,y,r):
        stone(x,y,r,uniform(.22,.74),uniform(0,tau))

mesh = bpy.data.meshes.new('TamarRockField')
mesh.from_pydata(verts, [], faces)
mesh.update()
mesh.polygons.foreach_set('use_smooth', [True]*len(faces))
field = bpy.data.objects.new(mesh.name, mesh)
bpy.context.collection.objects.link(field)
field['groundShadows'] = shadows
# Bake sky occlusion, local bounce and sunlight into the static surface.
# The result needs no per-frame shadow map in stereo.
bvh = BVHTree.FromPolygons(verts,faces,all_triangles=True)
rays = []
for j in range(16):
    z = (j+.5)/8-1
    h = math.sqrt(1-z*z)
    rays.append(Vector((math.cos(j*2.4)*h,math.sin(j*2.4)*h,z)))
colors = []
for v in mesh.vertices:
    p, n = v.co, v.normal
    origin = p+n*.002
    visible = sum(1 for ray in rays if ray.dot(n)>.04 and ray.z>-.18
                  and bvh.ray_cast(origin,ray,.43)[0] is None)
    sky = .25 + .105*visible
    contact = .34 + .66*min(1,max(0,p.z*9))**.55
    sunlit = max(0,n.dot(sun)) if bvh.ray_cast(origin,sun,6)[0] is None else 0
    base = albedo[v.index]
    rgb = [(sky*a + sunlit*b)*base[k]*contact for k,(a,b) in
           enumerate(((.65,3.5),(.58,2.15),(.61,1.35)))]
    colors.extend((*rgb,1))
color = mesh.color_attributes.new(name='Rock',type='BYTE_COLOR',domain='POINT')
color.data.foreach_set('color',colors)
mesh.color_attributes.active_color = color
print('Rock field',len(verts),'vertices',len(faces),'faces')
os.makedirs(CACHE,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(CACHE,'rocks_raw.glb'),
                         export_format='GLB', export_yup=True, export_extras=True,
                         export_vertex_color='ACTIVE',export_materials='NONE',
                         export_normals=False)

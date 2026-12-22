"""Hero 2.0 – muotoiltu pää ja kaula, mitat millimetreinä.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_face.py -- preview
"""
from pathlib import Path
from math import sin, cos, pi, tau, exp, sqrt
import sys
import bpy
import numpy as np
from mathutils import Vector
ROOT = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).parent))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/characters.glb'))
rig = bpy.data.objects['char_hero_base'].find_armature()
for o in list(bpy.data.objects):
    if o != rig:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.outliner.orphans_purge(do_recursive=True)

def smooth(a,b,x):
    t = min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)

def g(x, width):
    return exp(-(x/width)**2)

verts, uvs, colors, polygons, slots, weights = [],[],[],[],[],[]
def vert(x,y,z,shade=1,uv=None,neck=False):
    verts.append((x*.001,y*.001,z*.001))
    # Ohjaa niska ihokartan reunalle ja kaula parran alapuolelle.
    u = (80+.17*x if x>0 else -80+.17*x) if y>-35 else x
    v = 1360+.49*(z-1360) if neck else z
    uvs.append(uv or ((u+100)/200,(v-1350)/350))
    colors.append((shade,shade,shade,1))
    if neck:
        h = smooth(1440,1510,z)
        c = smooth(1455,1390,z)
        weights.append({'head':h, 'neck':(1-h)*(1-c), 'chest':c})
    else:
        weights.append({'head':1})
    return len(verts)-1

def quad(a,b,c,d,slot=0):
    polygons.append((a,b,c,d))
    slots.append(slot)

def loft(rows,n,fn):
    for j,row in enumerate(rows):
        start = len(verts)
        for k in range(n):
            fn(row,tau*k/n-pi)
        if j:
            for k in range(n):
                i,l = start+k,start+(k+1)%n
                quad(i-n,l-n,l,i)

def neck_shape(row,a):
    z,w,cy,ry = row
    muscle = g(abs(a)-.45-(z-1400)*.007,.17)*3+g(a,.17)*4*g(z-1437,15)
    vert((w+muscle)*sin(a),cy-(ry+muscle)*cos(a),z,.7+.3*smooth(1400,1430,z),neck=True)

loft([(1360,80,2,68),(1390,77,0,66),(1415,72,-6,65),(1430,65,-15,63),
      (1445,60,-24,60),(1460,58,-32,58),(1485,58,-40,59),(1520,55,-42,55)],42,neck_shape)

# Poikkileikkaukset: korkeus, puolileveys, kasvojen ja takaraivon syvyys.
profile = np.array([(1447,3,-127,-120),(1450,25,-139,-86),(1456,42,-144,-61),
        (1468,57,-145,-38),(1485,63,-143,-8),(1500,65,-146,10),
        (1520,70,-143,28),(1540,74,-140,40),(1565,75,-137,50),
        (1580,75,-142,54),(1600,76,-142,57),(1620,75,-138,58),
        (1640,70,-127,51),(1660,58,-112,35),(1675,40,-92,12),
        (1683,26,-76,-8),(1687,2,-44,-38)]).T

def eye_shape(dx):
    t = dx/13
    d = max(0,1-t*t)
    return 1567 + .55*t - 3.55*d, 1567 + .55*t + 3.25*d*(1-.12*t)

def lip(x):
    return 1497 - .003*x*x - 1.5*g(x,4)

def face_depth(x,z):
    # Poskipäät, silmäkuopat ja otsan lihakset.
    a=abs(x)
    dx=a-32
    d = 13*g(a-44,21)*g(z-1541,22) - 5*g(a-53,15)*g(z-1510,16)
    d -= 8*g(dx,20)*g(z-1567,11)
    d += 10*g(dx,25)*g(z-1579-.16*dx,7)
    d += 6*g(a-11,6)*g(z-1583,13) - 2.4*g(a-5-.11*(z-1591),2.3)*g(z-1592,11)
    bottom,top=eye_shape(dx)
    d += g(dx,14)*(3.1*g(z-top-1,2.4)+2.7*g(z-bottom+1,2.8))
    d -= g(dx,17)*(.95*g(z-top-5,1.5)+1.4*g(z-bottom+6,1.7))
    # Nenänvarsi, sieraimet ja kärki.
    d += (8*g(z-1574,17)+22*g(z-1546,24))*g(a,8+.09*max(0,1565-z))
    d += 11*g(z-1533,10)*g(a,12)
    d += 16*g(a-13,6.5)*g(z-1530,7.2)
    d -= 4*g(a-10,3.2)*g(z-1524,2.1)
    d += 8*g(z-1524,5)*g(a,4)
    d += (2.5*g(a-4,2)-.7*g(a,3))*g(z-1512,8)
    d -= 2.8*g(a-18-.47*(1526-z),3.7)*g(z-1510,17)
    # Huulet ja leuka.
    r=z-lip(a)
    d += 3*g(a,26)*g(r,12)
    d += g(a,21)*(5*g(r-3.5,3.2)+6*g(r+4.3,4.2)-3*g(r,1.4))
    d -= 2.4*g(a-25,5)*g(r,3)
    d += 4*g(a,20)*g(z-1466,10)-3*g(a,16)*g(z-1483,5)
    return d

def head_shape(row,a):
    z,w,front,back=row
    cy=(front+back)*.5
    x=w*sin(a)
    # Leveämpi etukaari kuin ellipsissä.
    y=cy+(front-cy)*cos(a)
    ao=1
    if cos(a)>0:
        y -= cos(a)*(12*sin(a)**2+face_depth(x,z))
        ao -= .42*g(abs(x)-10,3.6)*g(z-1524,2.5)+.46*g(z-lip(x),1.2)*g(x,25)
    vert(x,y,z,ao)

rows = [1447,1450,1456,1462,1468,1474,1480,*range(1484,1544,2),1548,1552,
        *range(1555,1587,2),1590,1595,1601,1610,1620,1630,1640,1650,1660,1668,1675,1680,1683,1687]
# Tihein näytteistys kasvojen keskellä.
angles=np.interp(np.linspace(-1,1,113),[-1,-.82,-.67,-.36,0,.36,.67,.82,1],
                 [-pi,-2,-1.05,-.55,0,.55,1.05,2,pi])
loft([(z,*[np.interp(z,profile[0],r) for r in profile[1:]]) for z in rows],112,
     lambda row,a: head_shape(row,angles[round((a+pi)*112/tau)]))


def surface(x,z):
    w,front,back = (np.interp(z,profile[0],r) for r in profile[1:])
    c = sqrt(max(0,1-(x/w)**2))
    return (front+back)*.5+(front-back)*.5*c-c*(12*(x/w)**2+face_depth(x,z))

lens=set()
for sign in [-1,1]:
    # Kaareva sarveiskalvo, pehmeä silmäluomi sekä tumma ripsiraja.
    for j in range(25):
        dx=(j/12-1)*12.9
        x=sign*(32+dx)
        low,high=eye_shape(dx)
        start=len(verts)
        for k in range(17):
            t=max(0,min(1,(k-4)/8))
            z=low+t*(high-low)
            y=surface(x,1567)+.8-5.8*(1-(dx/13)**2)+.026*(z-1567)**2
            uv=(.5+sign*dx/30,.5+(z-1567)/30)
            r=max(0,4-k,k-12)
            ao=1
            if r:
                z += (-1 if k<4 else 1)*[0,.35,1.3,3.8,6][r]
                y += (-1 if r<3 else 0)*.8
                y += (surface(x,z)+1-y)*smooth(1,4,r)
                ao=(.98 if k<4 else .63) if r==1 else 1
                uv=None
            vert(x,y,z,ao,uv)
            if not r:
                lens.add(len(verts)-1)
            if j and k:
                i=start+k
                f=(i-18,i-1,i,i-17)
                quad(*(f if sign>0 else f[::-1]),slot=int(4<k<=12))
    # Korvalehti ja korvan kuoppa.
    for j,(r,d) in enumerate([(0.01,0),(.33,1),(.48,7),(.65,4),(.83,10),(.97,9),(1,4),(.85,-2),(.01,-4)]):
        start=len(verts)
        for k in range(32):
            a=tau*k/32
            u=r*cos(a)*(13+3*sin(a))
            z=1543+28*r*sin(a)
            x=sign*(75+u*.74+d*.72+(z-1543)*.14)
            y=-47+u*.66-d*.85
            i=vert(x,y,z,.42+.58*r,uv=(.92+(u*.003), (z-1350)/350))
            if j:
                p=start+(k-1)%32
                f=(p-32,p,i,i-32)
                quad(*(f if sign>0 else f[::-1]))

def mesh_object():
    mesh = bpy.data.meshes.new("hero_face")
    mesh.from_pydata(verts,[],polygons)
    mesh.update()
    obj = bpy.data.objects.new(mesh.name,mesh)
    bpy.context.collection.objects.link(obj)
    for bone in rig.data.bones:
        obj.vertex_groups.new(name=bone.name)
    for i,w in enumerate(weights):
        for name,value in w.items():
            if value>0:
                obj.vertex_groups[name].add([i],value,'REPLACE')
    obj.parent=rig
    obj.modifiers.new('Skin','ARMATURE').object=rig
    return obj

face = mesh_object()
bpy.context.preferences.filepaths.save_version = 0

from hero_skin import materials
from hero_hair import build_hair
mesh=face.data
for m in materials():
    if m.name=='Hero_eyes':
        # Hillitse kirkasta pintakiiltoa, jotta iiris pysyy luettavana myös sivuvalossa.
        m.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=.18
    mesh.materials.append(m)
layer=mesh.uv_layers.new()
for p,slot in zip(mesh.polygons,slots):
    p.material_index=slot
    p.use_smooth=True
    for i in p.loop_indices:
        vi=mesh.loops[i].vertex_index
        uv=uvs[vi]
        if slot==0 and vi in lens:
            x,y,z=verts[vi]
            uv=((x*1000+100)/200,(z*1000-1350)/350)
        layer.data[i].uv=uv
attr=mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
attr.data.foreach_set('color',np.asarray(colors,dtype=np.float32).ravel())
hair=build_hair(rig,face)
bpy.context.view_layer.objects.active=face
bpy.ops.object.select_all(action='SELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/hero_face.blend'),compress=True)
out=ROOT/'assets/hero_face.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True,
                          export_image_format='WEBP', export_image_quality=90,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=True)
print('FACE',len(mesh.loop_triangles),out.stat().st_size)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))
for key in ('hero_face','hero_hair'):
    obj=bpy.data.objects[key]
    assert obj.find_armature() and all(v.groups for v in obj.data.vertices)
    print(key, [m.name for m in obj.data.materials])
if "preview" in sys.argv:
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/hero_tunic.glb'))
    bpy.data.objects['hero_strap'].hide_render=True
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=6
    scene.cycles.use_denoising=True
    scene.render.resolution_x=640
    scene.render.resolution_y=720
    scene.world=bpy.data.worlds.new("Sky")
    scene.world.color=(.17,.135,.11)
    target=Vector((0,-.045,1.54))
    for xyz,power in [((-.48,-.64,.52),14),((.6,-.46,.13),4),((-.4,.45,.36),14)]:
        bpy.ops.object.light_add(type='AREA',location=target+Vector(xyz))
        lamp=bpy.context.object
        lamp.rotation_euler=(-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy=power
        lamp.data.size=.4
    bpy.ops.object.camera_add()
    cam=scene.camera=bpy.context.object
    cam.data.lens=108
    folder=ROOT/'assets-src/cards'
    folder.mkdir(exist_ok=True)
    for name,a in [('portrait',0),('portrait_side',1.45),('portrait_angle',.72),('portrait_back',pi)]:
        cam.location=target+Vector((1.09*sin(a),-1.09*cos(a),.024))
        cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(folder/(name+'.png'))
        bpy.ops.render.render(write_still=True)

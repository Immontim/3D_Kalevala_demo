"""Hero 2.0 villatunika. Millimetrit, etu -Y. Aja tyhjästä Blenderistä:
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_tunic.py -- preview
Sama lepoasento kuin characters.glb. Korvaa C_Linen ja C_Trim_diamond ilman rengaspaitaa.
"""
from pathlib import Path
import math,sys
from math import sin, cos, exp, pi, tau
import bpy
import numpy as np
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).parent))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/characters.glb'))
body=bpy.data.objects['char_hero_base']
rig=body.find_armature()

from hero_wool import materials

# Käytä vyön todellista kaavaa. Ylä- ja alareunan uloimmat näytteet ovat 5 mm kaavan ulkopuolella.
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/hero_belt.glb'))
belt = bpy.data.objects['hero_belt']
belt.location = rig.data.bones['hips'].head_local
profile = sorted({(round(math.atan2(v.co.x,-v.co.y)/tau % 1, 5), round(math.hypot(v.co.x,v.co.y)*1000,3))
                  for v in belt.data.vertices if abs(v.co.z-.073)<.00001})
# Remmin poikkileikkauksen sisempi piste (-3 mm) jää kankaan sisään.
def beltpoint(i):
    angle = tau*i/96
    r = min(r for t,r in profile if abs(t-i/96)<.00002)+1
    return r*sin(angle), 20-r*cos(angle)

verts, weights, colors, faces, uv, slots = [], [], [], [], [], []
def smooth(a,b,x):
    t = min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)

def pulse(x, w):
    return exp(-(x/w)**2)

def ring(count, fn):
    start = len(verts)
    for k in range(count):
        pos, w, shade = fn(k*tau/count-pi, k)
        verts.append(Vector(pos)*.001)
        weights.append(w)
        colors.append((*shade,1) if isinstance(shade, tuple) else (shade,shade,shade,1))
    return start

def join(n, lo, hi, u, v1, v2, trim=False, shift=0):
    for k in range(n):
        j = (k+1)%n
        faces.append((lo+k,lo+j,hi+j,hi+k))
        slots.append(int(trim))
        x,y = u*k/n+shift,u*(k+1)/n+shift
        uv.extend([(x,v1),(y,v1),(y,v2),(x,v2)])

def lerp(a,b,t):
    return a+(b-a)*t

# Helmassa syvät laskokset vyön alta, alempana leveämpi laine. Jalkojen liike sulautuu etu- ja takakiilassa.
def skirt(z, inset):
    def point(a,k):
        t = (980-z)/500
        p = a+.023*sin(5*a+2*t)+.049*t*sin(3*a+.4)
        gathers = sin(17*p+1.5*sin(5*p))*.65 + sin(23*p+.7)*.35
        fold = gathers*(19-13*t) + sin(10*p+.75*sin(4*p))*(16-6*t) + 5*sin(5*p+3*t) - 6*pulse(sin(6*p+.5),.4)
        r = fold + inset
        x,y = (191+78*t**.8+r)*sin(a), 6+13*t-(158+52*t**.65+r)*cos(a)
        # Selän puolella vyö on matalampi kuin takamus. Loiva kaari estää hyllyn vyön alla.
        b = smooth(980,920-113*smooth(.25,-.9,cos(a)),z)
        bx,by = beltpoint((k+48)%96)
        x,y = lerp(bx,x,b),lerp(by,y,b)
        z1 = z+t*(4*sin(5*p)+6*sin(3*p+2)+5*sin(p))
        follow = .78*smooth(952,772,z)
        left = smooth(-105,105,x)
        w = {'hips':1-follow,'thigh_L':follow*left,'thigh_R':follow*(1-left)}
        shade = (.4+.6*smooth(980,915,z))*(.72+.012*fold)
        return (x,y,z1),w,(shade,shade*(1-.09*t*t),shade*(1-.22*t*t))
    return ring(96,point)

rows = [(492,-9),(476,-6),(475,-2),(478,0),(482,1),(484,3),(517,3),(519,1),(521,0),
        *[(z,0) for z in range(540,941,35)],(956,0),(972,0),(980,0)]
for j,(z,r) in enumerate(rows):
    new = skirt(z,r)
    if j:
        trim = z==517
        join(96,last,new,11 if trim else 2.5,0 if trim else old/600,1 if trim else z/600,trim)
    last,old = new,z

# Vartalo. Eri suuntiin viettävät poimut päättyvät kainaloihin.
shape = [(1033,183,146,-24),(1050,196,155,-23),(1110,184,145,-20),
         (1170,185,144,-18),(1250,208,148,-12),(1310,218,131,-4),(1355,217,109,3),
         (1380,211,97,5),(1400,196,87,5),(1425,142,75,-2),(1436,84,66,-9),
         (1439,80,63,-9),(1438,75,60,-9),(1410,60,48,-9)]
def chest(z,idx):
    rx,ry,cy = [np.interp(z,[r[0] for r in shape[:-2]],[r[i] for r in shape[:-2]])
                for i in (1,2,3)] if idx<2 else shape[idx-4][1:]
    def point(a,k):
        h = z + 11*sin(3*a+z*.019)+14*sin(2*a-z*.014)+6*cos(5*a+.6)
        fold = (9*pulse(h-1065,17)-10*pulse(h-1086,11)+6*pulse(h-1106,17)
                - 7*pulse(h-1145,11)*sin(2*a+.5)**2)
        p = a + .17*sin(z*.013+3*a)
        fold += (5*sin(11*p)+3*sin(16*p+2)+2*sin(22*p))*smooth(1410,1320,z)
        fold += 6*sin(6*p)*pulse(z-1260,100)
        x,y = (rx+fold)*sin(a), cy-(ry+fold)*cos(a)
        b = smooth(1033,1055,z)
        bx,by = beltpoint((k+48)%96)
        x,y = lerp(bx,x,b),lerp(by,y,b)
        z1 = z + (3*sin(3*a)+2*cos(5*a))*b
        z1 -= (20*max(0,cos(a))**4+25*pulse(a,.105))*smooth(1385,1435,z)
        # Niskan laskos peittää myös kaulan kääntöliikkeen. Kiinnitä kauluksen takareuna osittain kaulaluuhun.
        back = smooth(.25,-.72,cos(a))
        collar = smooth(1335,1425,z)*back
        z1 += 15*collar
        y += 24*collar
        x += 10*sin(a)*collar
        neck = .42*collar*smooth(1370,1436,z)
        s,c = smooth(1050,1150,z),smooth(1130,1260,z)
        arm = .44*smooth(135,211,abs(x))*smooth(1200,1370,z)
        w = {'hips':1-s,'spine':s*(1-c),'neck':neck,'chest':s*c-arm-neck,'upper_arm_L' if x>0 else 'upper_arm_R':arm}
        return (x,y,z1),w,(.61+.39*b)*(.72+.013*fold)*(.7 if idx==2 else 1)
    return ring(96,point)

for z in [1005,1033,*range(1040,1150,7),*range(1150,1371,15),1385,1400,1413,1425,1431,1436,1439,1438,1410]:
    idx = 2 if z==1438 else 3 if z==1410 else 0
    new = chest(z,idx)
    join(96,last,new,2,old/600,z/600,shift=.37)
    last,old = new,z
chest_end = len(verts)
# Hiha ranteesta olalle, kierretään kudetta käsivarren kaartuessa.
for side, sign in [('L',1),('R',-1)]:
    upper, fore = 'upper_arm_'+side,'forearm_'+side
    shoulder, elbow, hand = [rig.data.bones[name].head_local*1000 for name in (upper,fore,'hand_'+side)]
    lower = (elbow-hand).normalized()
    top = (shoulder-elbow).normalized()
    def sleeve(d,r):
        t = smooth(-70,70,d)
        axis = lower.lerp(top,t).normalized()
        center = elbow + axis*d - Vector((sign*18,0,9))*smooth(240,338,d)
        ex = Vector((0,-1,0))
        ey = axis.cross(ex).normalized()
        ex = ey.cross(axis)
        def point(a,k):
            h = d+12*sin(2*a+d*.018+sign)+8*sin(3*a+sign*2)
            fold = (7*sin(h*.103)+2*sin(h*.21+1))*pulse(d+20,110)
            fold += (3*sin(7*a+d*.017)+2*sin(10*a+.3))*smooth(325,240,d)
            b = smooth(-169,-132,d)
            rad = r+fold*b+7*pulse(d+94,64)
            pt = center + float(rad)*(cos(a)*ex+sin(a)*ey)
            torso = .65*smooth(218,338,d)*smooth(230,110,abs(pt.x))
            return pt, {fore:1-t,upper:t-torso,'chest':torso},(.72+.017*fold)
        return ring(32,point)
    rows = [(-187,40),(-209,51),(-208,58),(-203,59),(-197,58),(-195,60),(-166,62),(-164,60)]
    rows += [(d,np.interp(d,[-160,-98,-10,70,145,240,278,303,325,338],[60,65,68,70,76,80,73,55,35,2])) for d in range(-160,331,9)]
    rows.append((338,1))
    for j,(d,r) in enumerate(rows):
        new = sleeve(d,r)
        if j:
            trim = d==-166
            join(32,last,new,3 if trim else 1,0 if trim else old/600,1 if trim else d/600,trim,.53 if side=="R" and not trim else 0)
        last,old = new,d

    # Housut näkyvät polven kohdalla säärikääreen päällä. Työnnä pää kääreen sisään.
    thigh,shin = 'thigh_'+side,'shin_'+side
    hip,knee = [rig.data.bones[name].head_local*1000 for name in (thigh,shin)]
    for j,(z,r) in enumerate([(430,50),(452,62),(458,80),(468,85),(500,84),(562,93),(735,75),(900,54)]):
        def leg(a,k):
            center = knee.lerp(hip,(z-knee.z)/(hip.z-knee.z))
            center += Vector((sign*11,11,0))*smooth(506,450,z)
            t = smooth(450,530,z)
            rad = r+3*sin(8*a+z*.035)
            return center+Vector((rad*sin(a),-rad*cos(a),0)),{thigh:t,shin:1-t},(.58,.52,.45)
        new = ring(24,leg)
        if j:
            join(24,last,new,1,old/600,z/600)
        last,old = new,z

mesh = bpy.data.meshes.new('hero_tunic')
mesh.from_pydata(verts,[],faces)
obj = bpy.data.objects.new('hero_tunic',mesh)
bpy.context.collection.objects.link(obj)
for mat in materials():
    mesh.materials.append(mat)
layer = mesh.uv_layers.new()
layer.data.foreach_set('uv',np.asarray(uv,dtype=np.float32).ravel())
attr = mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
attr.data.foreach_set('color',np.asarray(colors,dtype=np.float32).ravel())
for face,slot in zip(mesh.polygons,slots):
    face.use_smooth = True
    face.material_index = slot
for bone in rig.data.bones:
    obj.vertex_groups.new(name=bone.name)
for i,w in enumerate(weights):
    assert abs(sum(w.values())-1)<.0001 and min(w.values())>=0, w
    for name,value in w.items():
        if value>0:
            obj.vertex_groups[name].add([i],value,'REPLACE')
obj.parent = rig
obj.modifiers.new('Skin','ARMATURE').object = rig
# Sovita kilven kantohihna rinnan pintaan. Käytä pelissä vanhaa nahkamateriaalia.
# Rajaa osumapinta vartaloon, jotta hihna ei tartu hihoihin.
from mathutils.bvhtree import BVHTree
strap = bpy.data.objects['char_hero_hihna']
strap.name = 'hero_strap'
strap.data.materials.clear()
chest_bvh = BVHTree.FromPolygons(verts, [f for f in faces if max(f)<chest_end])
for v in strap.data.vertices:
    x,y,z = v.co
    if y > -.04 or z > 1.41:
        continue
    direction = Vector((max(0, x-.04)*5, -1, 0)).normalized()
    hit, normal, _, _ = chest_bvh.ray_cast(v.co+direction*.1, -direction, .18)
    if hit is not None:
        v.co = v.co.lerp(hit + normal*(.012+.011*smooth(.025,.105,x)), smooth(-.04,-.13,y)*smooth(1.41,1.35,z))
strap.data.update()
for o in list(bpy.context.scene.objects):
    if o not in [obj,rig,strap]:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.context.view_layer.objects.active = obj
bpy.ops.object.select_all(action='SELECT')
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/hero_tunic.blend'))
out = ROOT/'assets/hero_tunic.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True,
                          export_image_format='WEBP', export_image_quality=90,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=True)
print('TUNIC',len(mesh.loop_triangles),out.stat().st_size)

if "preview" in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(out))
    obj = bpy.data.objects['hero_tunic']
    bpy.data.objects['hero_strap'].hide_render = True
    assert len(obj.data.materials)==2 and len(obj.data.color_attributes)>0
    assert obj.find_armature() and all(v.groups for v in obj.data.vertices)
    for m in obj.data.materials:
        assert sum(n.type=='TEX_IMAGE' for n in m.node_tree.nodes)==3
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/hero_belt.glb'))
    bpy.data.objects['hero_belt'].location = (0,.02,.96)
    wraps = ROOT/'assets/hero_wraps.glb'
    if wraps.exists():
        bpy.ops.import_scene.gltf(filepath=str(wraps))
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 5
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 820
    scene.render.resolution_y = 1030
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (.19,.17,.15)
    target = Vector((0,0,.955))
    for xyz, power in [((-.9,-1.2,1.3),115), ((1.2,-1,.6),48), ((1.1,.9,1.1),135)]:
        bpy.ops.object.light_add(type='AREA',location=target+Vector(xyz))
        lamp = bpy.context.object
        lamp.rotation_euler = (-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy = power
        lamp.data.size = .8
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1.18
    cam.location = (.36,-3,1.25)
    cam.rotation_euler = (target-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath = str(ROOT/'assets-src/cards/tunic.png')
    bpy.ops.render.render(write_still=True)
    if wraps.exists():
        cam.data.ortho_scale = 1.46
        cam.rotation_euler = (Vector((0,0,.76))-cam.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath = str(ROOT/'assets-src/cards/tunic_wraps.png')
        bpy.ops.render.render(write_still=True)
    # Kiinnitystarkistus ilman hiuksia ja kantohihnaa.
    import bmesh
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/characters.glb'))
    for o in bpy.context.selected_objects:
        if o.name != 'char_hero_base':
            o.hide_render = True
    man = bpy.data.objects['char_hero_base']
    bm = bmesh.new()
    bm.from_mesh(man.data)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if man.data.materials[f.material_index].name != 'C_Skin'],context='FACES')
    bm.to_mesh(man.data)
    bm.free()
    cam.data.ortho_scale = .81
    for name,y in [('front',-3),('back',3)]:
        cam.location = (.2,y,1.67)
        cam.rotation_euler = (Vector((0,0,1.22))-cam.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath = str(ROOT/f'assets-src/cards/tunic_{name}.png')
        bpy.ops.render.render(write_still=True)

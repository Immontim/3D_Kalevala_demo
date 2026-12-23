"""Fists on the stock hero skin: hero_grip.glb (right, sword) and hero_grip_shield.glb (both, left mirrored). Blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_grip.py"""
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/characters.glb'))
obj = bpy.data.objects['char_hero_base']
rig = obj.find_armature()
obj.name = 'hero_grip'
p = V((-.383, -.112, .795))
d = V((.31, -.95, -.06)).normalized()
w = rig.data.bones['hand_R'].head_local
u = (w-p-d*(w-p).dot(d)).normalized()
x = u.cross(d)
# Local millimetres. +z toward the guard, +y from grip toward wrist, +x toward palm.
skin = (.723,.468,.328)
MIRROR = 1      # -1 = left hand. All sculpting happens in right-hand space.
def flip(q):
    return V((q[0]*MIRROR,q[1],q[2]))
def local(q):
    return V([(flip(q)-p).dot(a)*1000 for a in (x,u,d)])
def world(q):
    return flip(p+(x*q[0]+u*q[1]+d*q[2])*.001)
def dist(v):
    return (flip(v.co)-p).length

def sculpt(side):
    global MIRROR
    MIRROR = -1 if side == 'L' else 1

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if obj.data.materials[f.material_index].name != 'C_Skin'],context='FACES')
    bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if dist(v)<.16],dist=.00001)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if dist(v)<.18 and local(v.co).y<70],context='VERTS')
    ring = [v for v in bm.verts if v.is_boundary and dist(v)<.11]
    assert 14 < len(ring) < 34, len(ring)
    arm = bm.verts.layers.deform.active
    colors = bm.loops.layers.color.active
    def vert(q):
        v = bm.verts.new(world(q))
        v[arm][obj.vertex_groups['hand_'+side].index]=1.
        return v
    new = []
    def face(verts, value=1.):
        f = bm.faces.new(verts)
        f.smooth = True
        new.append(f)
        for loop in f.loops:
            loop[colors] = (*[1.055*(v*value)**(1/2.4)-.055 for v in skin],1)
    def join(a,b,value=1.):
        for i in range(len(a)):
            face([a[i-1],a[i],b[i],b[i-1]],value)

    # Continuous wrist to metacarpals, hollow facing the leather cylinder.
    def angle(v):
        q = local(v.co)
        return math.atan2(q.z+46,q.x-2)
    chain=[ring[0]]
    while len(chain)<3 or not bm.edges.get((chain[-1],chain[0])):
        assert len(chain)<60
        chain.append(next(e.other_vert(chain[-1]) for e in chain[-1].link_edges if e.is_boundary and e.other_vert(chain[-1]) not in chain))
    assert 18 <= len(chain) <= 28
    ring=chain
    sign=1 if math.sin(angle(ring[1])-angle(ring[0]))>0 else -1
    steps=[sign*math.tau*i/len(ring) for i in range(len(ring))]
    phase=sum(math.remainder(angle(v)-step,math.tau) for v,step in zip(ring,steps))/len(ring)
    angles=[phase+step for step in steps]
    assert all(bm.edges.get((ring[i-1],ring[i])) for i in range(len(ring)))
    for y,cx,cz,rx,rz in [(63,1,-38,24,36),(51,0,-28,27,40),(33,-3,-12,28,43),
                         (21,-7,-5,27,45),(12,-17,-3,20,45),(2,-24,-2,14,44),
                         (-9,-24,-2,12,43),(-15,-23,-2,7,40)]:
        pts=[]
        for a in angles:
            xx=cx+rx*math.cos(a)
            zz=cz+rz*math.sin(a)
            if y<=12: xx=min(xx,-math.sqrt(max(0,13**2-y*y)))
            pts.append(vert((xx,y,zz)))
        if y>40:
            for v,base in zip(pts,chain):
                a=base[arm].get(obj.vertex_groups['forearm_'+side].index,0)*(.57 if y>55 else .2)
                v[arm][obj.vertex_groups['forearm_'+side].index]=a
                v[arm][obj.vertex_groups['hand_'+side].index]=1-a
        join(ring,pts)
        ring=pts
    face(ring)
    transition=[v for v in bm.verts if dist(v)<.13 and 48<local(v.co).y<98]
    for _ in range(4):
        bmesh.ops.smooth_vert(bm,verts=transition,factor=.55,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    # Each finger has its own joints, tapered tip and a slight cant toward the pommel.
    def tube(points):
        prev=None
        for i,(xx,yy,zz,r) in enumerate(points):
            tangent=(V(points[min(i+1,len(points)-1)][:3])-V(points[max(i-1,0)][:3])).normalized()
            a=tangent.cross(V((0,0,1))).normalized()
            b=tangent.cross(a)
            row=[]
            for j in range(12):
                phi=math.tau*j/12
                row.append(vert(V((xx,yy,zz)) + (a*math.cos(phi) + b*math.sin(phi)*.96)*r))
            if prev: join(prev,row,.91 if i in (4,8) else 1.)
            else: face(row)
            prev=row
        face(prev)
    for z,r,k in [(32,10.8,1.),(11,11.3,1.),(-10,10.8,.93),(-30,9.9,.76)]:
        tube([(-25,1,z,10),(-26,-9,z,r+1),(-23,-16,z,r),(-15,-21,z,r),
              (-5,-24,z,r-.5),(3,-24,z,r),(10,-22,z,r+.1),(18,-17,z-1,r-.6),
              (23,-10,z-2,r-.8),(24,-3,z-3,r-.7),(23,7*k,z-4,r-1),
              (21,14*k,z-4,r-1.6),(18,18*k,z-4,r-3),(16,20*k,z-4,3)])
    # Thumb crosses the proximal index and rests over the second finger, below the guard.
    tube([(-11,34,11,13),(-4,30,18,14),(6,26,24,14),(15,21,29,13),(23,14,31,12),
          (30,6,29,11),(34,0,24,11),(36,-4,17,10),(36,-6,10,9),(35,-7,5,6),(34,-7,3,3)])
    bmesh.ops.recalc_face_normals(bm, faces=new)
    print('RING',sum(e.is_contiguous for e in [bm.edges.get((chain[i-1],chain[i])) for i in range(len(chain))]))
    assert all(bm.edges.get((chain[i-1],chain[i])).is_contiguous for i in range(len(chain)))
    bm.to_mesh(obj.data)
    bm.free()

sculpt('R')
bpy.context.view_layer.objects.active=obj
bpy.ops.object.material_slot_remove_unused()
for o in list(bpy.context.scene.objects):
    if o not in [obj,rig]:
        bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.object.select_all(action='SELECT')
def export(name):
    obj.name = name
    out=ROOT/f'assets/{name}.glb'
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=True)
    print('GRIP',name,len(obj.data.loop_triangles),out.stat().st_size)
export('hero_grip')
sculpt('L')
export('hero_grip_shield')
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/hero_grip.blend'))

for name,sides in (('hero_grip','R'),('hero_grip_shield','RL')):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/f'assets/{name}.glb'))
    obj=bpy.data.objects[name]
    assert obj.find_armature() and all(v.groups for v in obj.data.vertices)
    assert len(obj.data.materials)==1 and len(obj.data.color_attributes)>0
    colors=obj.data.color_attributes[0]
    for side in sides:
        MIRROR = -1 if side == 'L' else 1
        near=[v for v in obj.data.vertices if dist(v)<.06]
        assert near and all(local(v.co).z<46 for v in near)
        group=obj.vertex_groups['hand_'+side].index
        assert all(any(g.group==group and g.weight>.99 for g in v.groups) for v in near if dist(v)<.04)
        values=[colors.data[loop.index if colors.domain=='CORNER' else loop.vertex_index].color[0] for loop in obj.data.loops if dist(obj.data.vertices[loop.vertex_index])<.048]
        print('GRIP color',name,side,min(values),max(values))
        assert abs(max(values)-skin[0])<.025

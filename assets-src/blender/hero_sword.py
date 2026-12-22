"""Hero 2.0 – miekka, nahkahuotra ja pronssihelat. Mitat millimetreinä.
Blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_sword.py -- preview
hero_sword ja hero_sheath vanhan sword-solmun koordinaateissa, ote origossa.
Terä Blender −Y / glTF +Z, tyvi 65 mm, kärki 805 mm. Molemmat mount_huotra-solmun lapsiksi.
"""
import math
from pathlib import Path
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from hero_surfaces import material, tile_maps, gouges, field

bpy.ops.wm.read_factory_settings(use_empty=True)


def surface(kind, name, tint, relief, finish):
    rgb, height, rough = tile_maps(kind)
    scars = gouges(256, np.random.default_rng(108))
    grain = field(256, np.random.default_rng(42))
    worn = np.maximum(0, grain(30, 55) * .32 + grain(180) * .48 + scars * 2 - .87)
    base = rgb*tint
    if name == "sheath":
        base += worn[..., None] * [83, 68, 42]
        base -= np.maximum(0, grain(12) * 7)[..., None]
    else:
        base -= worn[..., None] * 38
    mat = material(name, (base, height*relief - .28*worn, rough + finish))
    if kind == "iron":
        mat.node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value = .88
    return mat


bronze = surface("iron", "bronze", [1.49, 1.13, .68], .75, -.08)
iron = surface("iron", "blade", [1.50, 1.63, 1.84], .26, -.21)
hide = surface("leather", "sheath", [.83, .8, .74], .8, -.045)
grip = surface("leather", "wrap", [.61, .57, .61], .7, -.1)


class Part:
    def __init__(self):
        self.vertices, self.faces, self.surfaces = [], [], []

    def loft(self, mat, sections, closed=False):
        # Yhdistä peräkkäiset profiilit. Suljettu kierto tekee onton kuoren.
        rings = []
        for section in sections:
            rings.append(list(range(len(self.vertices), len(self.vertices)+len(section))))
            self.vertices.extend(Vector(v)*.001 for v in section)
        for a,b in zip(rings, rings[1:] + rings[:int(closed)]):
            for i in range(len(a)):
                self.faces.append((a[i-1], a[i], b[i], b[i-1]))
                self.surfaces.append(mat)
        if not closed:
            self.faces.extend((rings[0], rings[-1]))
            self.surfaces.extend([mat, mat])

    def turn(self, mat, dims, n=16, power=1, closed=False):
        def shape(v):
            return math.copysign(abs(v)**power, v)
        angles = [math.tau*i/n for i in range(n)]
        self.loft(mat, [[(w*shape(math.cos(a)), -t, h*shape(math.sin(a)))
                        for a in angles] for t,w,h in dims], closed)

    def pin(self, x, t, z, r):
        self.loft(bronze, [[(x+r*m*math.cos(i*math.pi/4), -t+r*m*math.sin(i*math.pi/4), z+v*r)
                           for i in range(8)] for m,v in [(1,-.45),(1,.1),(.62,.54)]])

    def finish(self, name):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        slots = list(dict.fromkeys(self.surfaces))
        for mat in slots:
            data.materials.append(mat)
        for face, mat in zip(data.polygons, self.surfaces):
            face.material_index = slots.index(mat)
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert all(e.is_manifold for e in bm.edges)
        bm.to_mesh(data)
        bm.free()
        data.update()
        uv = data.uv_layers.new()
        for face in data.polygons:
            for i in face.loop_indices:
                x,y,z = data.vertices[data.loops[i].vertex_index].co
                uv.data[i].uv = (.47+6*(x+.48*z), .52+5.23*(y+.28*z))
        data.set_sharp_from_angle(angle=math.radians(38))
        for face in data.polygons:
            face.use_smooth = slots[face.material_index] != iron
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        return obj


sword = Part()
# Harjanteiden välissä kovera veriura. Teroitusviiste lähestyy kärkeä.
blade = [(1,0),(.91,.34),(.34,1),(.21,.76),(0,.70),(-.21,.76),(-.34,1),(-.91,.34)]
blade += [(-x,-z) for x,z in blade]
sword.loft(iron, [[(x*w, -t, z*h) for x,z in blade] for t,w,h in
                  [(65,26,4),(107,26,4),(490,23,3.8),(698,20,3.4),
                   (747,17,3.2),(777,10,2.5),(805,.22,.16)]])
sword.turn(bronze, [(48,49,10),(50,53,13),(65,53,13),(67,49,10)], 20, .32)
for x in (-40,-21,0,21,40):
    sword.pin(x,57.5,12.7 if abs(x)<25 else 11.6,2.6)
sword.turn(grip, [(-56,13,12),(-33,13.5,12),(11,14,13),(50,14,13)])
for t in (-52,46):
    sword.turn(bronze, [(t-2,14,13),(t-1,15,14),(t+1,15,14),(t+2,14,13)])
# Nahkahihnan limitys näkyy matalana kierteenä.
sword.loft(grip, [[((14.2+r)*math.cos(a), -t-d, (13.2+r)*math.sin(a))
                   for d,r in [(-1,-2),(-1,.35),(.3,.55),(1,-2)]]
                  for i in range(113) for a,t in [(math.tau*i/16, -50+96*i/112)]])
sword.turn(bronze, [(-98,5,5),(-96,12,11),(-91,19,17),(-83,25,22),(-76,27,24),
                    (-74,26,23),(-72,27,24),(-65,25,22),(-59,20,17),(-54,15,14)], 24)
sword.turn(grip, [(-75.5,26.9,23.9),(-72.5,26.9,23.9)], 24)
sword_obj = sword.finish('hero_sword')

case = Part()
# Tuppi kaartuu suun yli sisäpuolelle ja sulkeutuu kärkeen.
case.turn(hide, [(67.6,34,11),(72,35,12),(475,32,11),(724,28,10),(777,23,9),
                 (811,12,8),(819,3,3),(811,2,2),(785,15,6),(732,24,7),
                 (470,27,7),(70,30,7),(67.6,31,8)], 20, .46, True)
case.turn(hide, [(69,35,12),(71,37,14),(111,37,14),(113,35,12),
                 (111,33,10),(71,33,10)], 20, .46, True)
for x in (-26,26):
    for t in (78,104):
        case.pin(x,t,13,2.3)
# Metallikenkä V-muotoisin sivuin.
case.loft(bronze, [[(w*math.cos(a), -t-cut*(1-abs(math.cos(a))), h*math.sin(a))
                   for i in range(24) for a in [math.tau*i/24]]
                  for t,w,h,cut in [(765,26,11,22),(772,27,13,22),(798,22,12,0),
                                    (818,14,9,0),(831,4,4,0),(824,2,2,0),(815,10,6,0),
                                    (799,17,8,0),(765,23,8,22)]], True)
case.pin(0,797,12,3.1)
sheath_obj = case.finish("hero_sheath")

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/hero_sword.blend'),compress=True)
out = ROOT/'assets/hero_sword.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_image_format='WEBP',
                          export_image_quality=90, export_yup=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))


def check(name):
    obj = bpy.data.objects[name]
    assert obj.location.length < 1e-6
    mesh = obj.data
    for mat in mesh.materials:
        assert len([n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE']) == 3
    print(name, obj.dimensions[:], len(mesh.loop_triangles))
    return BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])


overlaps = check('hero_sword').overlap(check('hero_sheath'))
print("CONTACTS", len(overlaps), out.stat().st_size)
if "preview" in sys.argv:
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 560
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (.23,.21,.19)
    for name,x in [('hero_sword',-.1),('hero_sheath',.1)]:
        obj = bpy.data.objects[name]
        obj.location.x = x
        obj.rotation_euler.y = .2
    for xyz,power,size in [((-.4,-.23,1.3),35,.65),((.6,-.6,.56),15,.38)]:
        bpy.ops.object.light_add(type='AREA',location=xyz)
        lamp = bpy.context.object
        lamp.rotation_euler = (Vector((0,-.36,0))-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy = power
        lamp.data.size = size
    bpy.ops.object.camera_add(location=(0,-.365,2))
    cam = scene.camera = bpy.context.object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1.02
    scene.render.filepath = str(ROOT/'_sword.png')
    bpy.ops.render.render(write_still=True)
assert not overlaps

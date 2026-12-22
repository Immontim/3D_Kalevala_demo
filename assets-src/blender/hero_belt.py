"""Hero 2.0 miessankarin vyö, keskikohta 45 mm hips-luun yläpuolella.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_belt.py -- preview
Korvaa characters.glb:n char_hero_base-vyön ja sen C_Metal-soljen. Lapsi hips-luulle ilman lisäsiirtoa.
"""
import math
import sys
from pathlib import Path
import bpy
import bmesh
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from hero_surfaces import tile_maps, material

bpy.ops.wm.read_factory_settings(use_empty=True)
rgb, height, rough = tile_maps("leather", seed=433)
v, u = np.indices(height.shape) / 256
# Kulumaa ja tiheä ommel reunoille. Vuodan sauma jää remmin sisäpuolelle.
dist = np.abs(np.abs(v-.5)-.361)
stitch = np.exp(-(dist*104)**2) * np.clip(2 - np.abs(u*21%1 - .5)*5, 0, 1)
edge = np.exp(-(np.abs(np.abs(v-.5)-.415)*46)**2)
rgb = rgb * [.75,.79,.80] + (stitch*47 + edge*19)[...,None]
leather = material('Belt', (rgb, height + stitch*.63 + edge*.18, rough))
rgb, height, rough = tile_maps("iron", seed=329)
bronze = material('Buckle', (rgb * [1.50, 1.18, .77], height, rough*.89))
bronze.node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value = .83

objects = []


def part(name, verts, faces, mat, uv):
    me = bpy.data.meshes.new(name)
    me.from_pydata([Vector(x)*.001 for x in verts], [], faces)
    me.materials.append(mat)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    assert all(e.is_manifold for e in bm.edges)
    bm.to_mesh(me)
    bm.free()
    layer = me.uv_layers.new()
    for face in me.polygons:
        for i in face.loop_indices:
            layer.data[i].uv = uv(me.loops[i].vertex_index, face)
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    objects.append(obj)


# Mitatut ympärysmitat ylhäältä katsottuna, mm. Selässä annetaan tilaa rengaspaidalle.
profile = [(25,-193),(75,-180),(120,-157),(160,-122),(185,-76),(188,-25),
           (171,22),(137,57),(96,74),(62,80),(35,84),(14,99),(-16,100),
           (-42,94),(-62,80),(-92,71),(-128,53),(-166,22),(-189,-25),
           (-185,-76),(-159,-122),(-120,-157),(-75,-180),(-25,-193)]
radii = [math.hypot(*p) for p in profile]


def radius(t):
    q = (t*24-.5) % 24
    k = int(q)
    f = q-k
    a,b,c,d = [radii[i%24] for i in range(k-1,k+3)]
    return .5*(2*b + (-a+c)*f + (2*a-5*b+4*c-d)*f*f + (-a+3*b-3*c+d)*f**3)


def band(name, ts, section, loop=False):
    vs, fs = [], []
    n, m = len(ts), len(section)
    for i, t in enumerate(ts):
        for j, (dr,h) in enumerate(section):
            r = radius(t)+dr
            vs.append((math.sin(t*math.tau)*r, -math.cos(t*math.tau)*r, 45+h))
            k = (j+1)%m
            if loop or i<n-1:
                b = ((i+1)%n)*m
                fs.append((i*m+j, i*m+k, b+k, b+j))
    if not loop:
        fs.extend([list(range(m)), list(range((n-1)*m,n*m))])

    def uv(index, face):
        i,j = divmod(index,m)
        t = ts[i]
        if loop and i == 0 and any(v//m==n-1 for v in face.vertices):
            t += 1
        dr,h = section[j]
        return t*9+.5, h/73 + .5 + max(0,7-dr)*.006*(1 if h < 0 else -1)

    part(name, vs, fs, leather, uv)


band("strap", [i/96 for i in range(96)],
     [(-36,-12),(-3,-28), (5,-28), (7,-26), (7,26), (5,28), (-3,28),(-36,12)], True)
band("tip", [i/192 for i in range(-4,19)],
     [(5,-24),(11,-24),(13,-22),(13,22),(11,24),(5,24)])
for t in (.056, .198):
    band("keeper", [t-.008,t,t+.008],
         [(-6,-31),(15,-31),(18,-28),(18,28),(15,31),(-6,31)])


def box(name, pos, size, bevel, mat=bronze, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=Vector(pos)*.001)
    o = bpy.context.object
    o.name = name
    o.dimensions = Vector(size)*.001
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler.z = angle
    o.data.materials.append(mat)
    mod = o.modifiers.new("edge", "BEVEL")
    mod.width = bevel*.001
    mod.segments = 3
    bpy.ops.object.modifier_apply(modifier=mod.name)
    objects.append(o)


# Taottu solki, pyöristetty reuna ja kieli.
for s in (-1,1):
    box("frame", (0,-211,s*31+45), (67,9,10), 4)
    box("frame", (s*30,-211,45), (10,9,65), 4)
box("pin", (-12,-213,45), (49,6,6), 2)
box("hinge", (-29,-211,45), (13,13,16), 3)
for t in (.075, .155):
    r = radius(t)+13
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, radius=.004,
        location=Vector((math.sin(t*math.tau)*r,-math.cos(t*math.tau)*r,45))*.001)
    bpy.context.object.data.materials.append(bronze)
    objects.append(bpy.context.object)

# Huotraan kiertyvän vahvikerenkaan ja vyölenkin välinen nahkainen ripustin.
box("hanger", (192,-53,18), (12,30,61), 3, leather, .22)
box("band", (194,-53,20), (14,33,8), 3, bronze, .22)
box("bridge", (204,-58,-4), (27,23,15), 3, leather, -.24)

# Painaumat säätöreikien kohdalla. Tumma nahka ja reiän kulunut reunus samassa kartassa.
for t in (-.039, -.058, -.077, -.096, -.115):
    r = radius(t) + 7
    a = t * math.tau
    disk = [(r*math.sin(a),-r*math.cos(a),45)]
    for radius_mm, dr in [(3.1,.8),(4.1,.1)]:
        for i in range(10):
            ang = math.tau*i/10
            disk.append(((r+dr)*math.sin(a)+radius_mm*math.cos(ang)*math.cos(a),
                         -(r+dr)*math.cos(a)+radius_mm*math.cos(ang)*math.sin(a),
                         45+radius_mm*math.sin(ang)))
    disk.append(((r-2)*math.sin(a),-(r-2)*math.cos(a),45))
    faces = []
    for j in range(10):
        k = (j+1)%10
        faces.extend([(0,j+1,k+1),(j+1,k+1,k+11,j+11),(21,k+11,j+11)])
    part('punch', disk, faces, leather, lambda i,p: (0,.5) if i<=10 else (.08,.11))

bpy.ops.object.select_all(action='DESELECT')
for obj in objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = objects[0]
bpy.ops.object.join()
obj = bpy.context.object
obj.name = obj.data.name = "hero_belt"
bpy.ops.object.material_slot_remove_unused()
bpy.ops.object.shade_smooth_by_angle(angle=.6)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/hero_belt.blend'),compress=True)
out = ROOT/'assets/hero_belt.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True,
                          export_image_format='WEBP', export_image_quality=90)
print("BELT", obj.dimensions[:], len(obj.data.loop_triangles), out.stat().st_size)

if "preview" in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(out))
    belt = bpy.data.objects["hero_belt"]
    assert len(belt.data.materials) == 2
    for m in belt.data.materials:
        assert len([n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']) == 3
    # Tarkista vapaa väli miekkaan, jos saman vaiheen GLB on jo tuotettu.
    sword = ROOT/'assets/hero_sword.glb'
    if sword.exists():
        from mathutils.bvhtree import BVHTree
        from mathutils import Matrix
        bpy.ops.import_scene.gltf(filepath=str(sword))
        d = Vector((.1,.35,-.93)).normalized()
        pose = Matrix.Translation(Vector((.19,-.05,.025))-d*.06) @ (
            d.to_track_quat('Z','Y').to_matrix() @ Matrix(((1,0,0),(0,0,1),(0,-1,0)))).to_4x4()
        def tree(o, mat):
            return BVHTree.FromPolygons([mat @ v.co for v in o.data.vertices],
                                        [list(p.vertices) for p in o.data.polygons])
        body = tree(belt, Matrix.Identity(4))
        pose = pose @ Matrix.Translation(Vector((-.03846,.002628,-.006715))) @ Matrix.Rotation(-math.pi/2,4,'Y')
        for name in ('hero_sword','hero_sheath'):
            ob = bpy.data.objects[name]
            pairs = body.overlap(tree(ob,pose))
            print(name, 'contacts',len(pairs),
                  [tuple(round(x*1000) for x in belt.data.polygons[p[0]].center) for p in pairs[:6]])
            if name == 'hero_sword':
                assert not pairs, "Miekka osuu vyöhön"
            else:
                assert pairs, "Huotra ei osu kannattimeen"
                assert all(max(belt.data.vertices[v].co.x for v in belt.data.polygons[i].vertices) > .21
                           for i, _ in pairs), "Huotra leikkaa varsinaista vyötä"
            ob.hide_render = True
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 850
    scene.render.resolution_y = 440
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (.19,.17,.15)
    for xyz, power in [((-.3,-.6,.6),14), ((.6,-.4,.4),9), ((.4,.6,.7),17)]:
        bpy.ops.object.light_add(type='AREA',location=xyz)
        lamp = bpy.context.object
        lamp.rotation_euler = (-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy = power
        lamp.data.size = .4
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = .48
    cam.location = (.44,-1.7,.58)
    cam.rotation_euler = (Vector((0,-.04,.045))-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath = str(ROOT/'_belt.png')
    bpy.ops.render.render(write_still=True)

"""Blender-tarkistus GLB:stä. Käynnistyy hero_shield.py:n valinnalla -- preview."""
from pathlib import Path
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root / 'assets/hero_shield.glb'))
model = bpy.data.objects['shield_hero']
assert len(model.data.materials) == 5
assert max(abs(i-.76) for i in [model.dimensions.x, model.dimensions.z]) < .001
for mat in model.data.materials:
    maps = [n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE']
    print("MAPS", mat.name, [m.size[0] for m in maps])
    assert len(maps) == 3

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 600
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new("Sky")
scene.world.color = (.23,.21,.19)
for xyz, power, size in [((-1,-1.2,1.4),70,1.1), ((.65,1,1),50,.8), ((1,-.8,-.4),16,.6)]:
    bpy.ops.object.light_add(type='AREA', location=xyz)
    lamp = bpy.context.object
    lamp.rotation_euler = (-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
    lamp.data.energy = power
    lamp.data.size = size
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = .84
for name, xyz in [('front',(0,-2,0)),('rear',(.5,2,.25)),('side',(2,.22,0)),('angle',(-1,-1.4,.75))]:
    cam.location = xyz
    cam.rotation_euler = (-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath = str(root / ('_shield_'+name+'.png'))
    bpy.ops.render.render(write_still=True)

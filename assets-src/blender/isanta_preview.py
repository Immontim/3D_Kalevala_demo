"""Vertailukuvat: Vanha Isäntä ja Hero 2.0 samalla kameralla ja valolla (assets-src/cards/, ei Gitissä).
blender --background --factory-startup --python assets-src/blender/isanta_preview.py -- isanta|hero [näkymät] [eteen|ylös|sivulle]
Asento nostaa molemmat olkavarret: liivin kädentien ja reunusten pitää kestää se.
"""
from math import cos, pi, sin
from pathlib import Path
import sys
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
VIEWS = {
    'face': ((0, -.045, 1.53), 1.09, 0, 108, (640, 720)), 'face_angle': ((0, -.045, 1.53), 1.09, .72, 108, (640, 720)),
    'face_side': ((0, -.045, 1.53), 1.09, 1.45, 108, (640, 720)), 'face_back': ((0, -.045, 1.53), 1.09, pi, 108, (640, 720)),
    'body': ((0, 0, .87), 4.2, 0, 75, (620, 1000)), 'body_angle': ((0, 0, .87), 4.2, .7, 75, (620, 1000)),
    'body_side': ((0, 0, .87), 4.2, 1.57, 75, (620, 1000)), 'body_back': ((0, 0, .87), 4.2, pi, 75, (620, 1000)),
    'torso': ((0, 0, 1.22), 2.0, .35, 80, (720, 720)),
}


def hero():
    """Hero 2.0 pelin osista: pää, tukka, tunika, kääreet, vyö, kengät ja kädet."""
    for f in ('hero_face', 'hero_tunic', 'hero_wraps', 'hero_belt', 'shoes', 'characters'):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT/f'assets/{f}.glb'))
        for o in set(bpy.data.objects)-before:
            if o.type != 'MESH':
                continue
            base = o.name.split('.')[0]
            o.hide_render = base not in ('hero_face', 'hero_hair', 'hero_tunic', 'hero_wraps', 'hero_belt', 'kengat_hero', 'char_hero_base')
            if base == 'hero_belt':
                o.location = (0, .02, .96)
            if base == 'char_hero_base':
                import bmesh
                bm = bmesh.new()
                bm.from_mesh(o.data)
                names = [m.name for m in o.data.materials]
                bmesh.ops.delete(bm, geom=[p for p in bm.faces if names[p.material_index].split('.')[0] != 'C_Skin'
                                           or p.calc_center_median().z > 1.2], context='FACES')
                bm.to_mesh(o.data)


def shoot(name, views=None, folder=None):
    folder = Path(folder) if folder else ROOT/'assets-src/cards'
    folder.mkdir(parents=True, exist_ok=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 12
    s.cycles.use_denoising = True
    s.world = bpy.data.worlds.new('Sky')
    s.world.color = (.20, .18, .16)
    for xyz, power in [((-1.5, -2.0, 2.6), 150), ((1.8, -1.4, 1.5), 55), ((-1.0, 1.8, 2.4), 120)]:
        bpy.ops.object.light_add(type='AREA', location=xyz)
        lamp = bpy.context.object
        lamp.rotation_euler = (Vector((0, 0, 1.2))-Vector(xyz)).to_track_quat('-Z', 'Y').to_euler()
        lamp.data.energy, lamp.data.size = power, .8
    bpy.ops.object.camera_add()
    cam = s.camera = bpy.context.object
    for key, (at, dist, a, lens, size) in VIEWS.items():
        if views and key not in views:
            continue
        at = Vector(at)
        cam.data.lens = lens
        s.render.resolution_x, s.render.resolution_y = size
        cam.location = at + Vector((dist*sin(a), -dist*cos(a), .03*dist))
        cam.rotation_euler = (at-cam.location).to_track_quat('-Z', 'Y').to_euler()
        s.render.filepath = str(folder/f'{name}_{key}.png')
        bpy.ops.render.render(write_still=True)


POSES = {'eteen': (0, -1, -.15), 'ylös': (0, -.75, .65), 'sivulle': (1, -.25, 0)}


def pose(aim):
    """Kääntää olkavarret suuntaan `aim` (x peilataan) ja kyynärvarret puoliksi eteen."""
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    rig.data.pose_position = 'POSE'
    for side, sign in (('L', 1), ('R', -1)):
        b, tip = rig.pose.bones['upper_arm_'+side], rig.pose.bones['forearm_'+side]
        turn = (tip.head-b.head).normalized().rotation_difference(Vector((aim[0]*sign, aim[1], aim[2])).normalized())
        m = turn.to_matrix().to_4x4() @ b.matrix
        m.translation = b.head
        b.matrix = m
        bpy.context.view_layer.update()


if __name__ == '__main__':
    who, *rest = sys.argv[sys.argv.index('--')+1:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if who == 'hero':
        hero()
    else:
        bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/isanta.glb'))
    stance = next((v for v in rest if v in POSES), None)
    if stance:
        pose(POSES[stance])
    shoot(f'{who}_{stance}' if stance else who, views=[v for v in rest if v not in POSES] or None)

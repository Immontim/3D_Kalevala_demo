"""Kuvat keihässoturista vietyjen GLB-tiedostojen pohjalta (assets-src/cards/keihas_*.png, ei Gitissä).
blender --background --factory-startup --python assets-src/blender/keihassoturi_preview.py -- <ajo> [<ajo> ...]
Ajo = nimi:osat:näkymät[:asento[:nyrkit]], esim. "a:tunika,parta,hius_pitka:body,face:guard:RL". Asennot pohja_poses.json (pelin omat),
ja vain luiden kierrot käytetään. nyrkit = kädet, joissa on nyrkki; oikeassa nyrkissä on lehtikeihäs. hero=1 ei tuettu.
"""
import json
import sys
from math import cos, pi, sin
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
PRE = 'char_keihas_'
H = 1.60
VIEWS = {
    'face': ((0, -.045, H), 1.15, 0, 108, (560, 640)), 'face_angle': ((0, -.045, H), 1.15, .75, 108, (560, 640)),
    'face_side': ((0, -.03, H), 1.15, 1.5, 108, (560, 640)), 'face_back': ((0, -.02, H-.02), 1.25, pi-.4, 108, (560, 640)),
    'body': ((0, 0, .9), 4.5, 0, 75, (560, 940)), 'body_angle': ((0, 0, .9), 4.5, .7, 75, (560, 940)),
    'body_side': ((0, 0, .9), 4.5, 1.57, 75, (560, 940)), 'body_back': ((0, 0, .9), 4.5, pi, 75, (560, 940)),
    'wide': ((0, -.1, .95), 7, -.75, 75, (1000, 800)), 'wide_side': ((0, -.3, .95), 7, -1.5, 75, (1100, 800)),
    'torso': ((0, 0, 1.24), 2.1, .3, 80, (720, 760)), 'torso_side': ((0, 0, 1.24), 2.1, 1.45, 80, (720, 760)),
    'torso_back': ((0, 0, 1.24), 2.1, pi-.35, 80, (720, 760)), 'legs': ((0, 0, .32), 1.9, .45, 80, (620, 640)),
    'hand': ((-.40, -.10, .92), .95, -.5, 80, (620, 620)), 'hand_out': ((-.40, -.10, .92), .95, -1.7, 80, (620, 620)),
    'hand_in': ((-.40, -.10, .92), .95, .7, 80, (620, 620)),
}


def pose(rig, name):
    M = json.loads((ROOT/'assets-src/blender/pohja_poses.json').read_text())['pohja'][name]
    rig.data.pose_position = 'POSE'
    head = {}
    for b in rig.data.bones:                               # vanhemmat ensin
        if b.name not in M:
            continue
        m = M[b.name]
        R = Matrix([m[0:3], m[4:7], m[8:11]]).to_quaternion().to_matrix()
        if b.parent:
            h = head[b.parent.name][0]+head[b.parent.name][1] @ (b.head_local-b.parent.head_local)
        else:
            h = Matrix([m[0:4], m[4:8], m[8:12], m[12:16]]) @ b.head_local
        head[b.name] = (h, R)
        rig.pose.bones[b.name].matrix = Matrix.Translation(h) @ (R @ b.matrix_local.to_3x3()).to_4x4()
        bpy.context.view_layer.update()
    low = 9
    dg = bpy.context.evaluated_depsgraph_get()
    o = bpy.data.objects[PRE+'base'].evaluated_get(dg)
    low = min((o.matrix_world @ v.co).z for v in o.data.vertices)
    rig.location.z -= low


def stage():
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 14
    s.cycles.use_denoising = True
    s.world = bpy.data.worlds.new('Sky')
    s.world.color = (.24, .22, .20)
    for xyz, power in [((-1.6, -2.2, 2.8), 190), ((2, -1.5, 1.6), 70), ((-1.0, 1.9, 2.6), 150)]:
        bpy.ops.object.light_add(type='AREA', location=xyz)
        lamp = bpy.context.object
        lamp.rotation_euler = (Vector((0, 0, 1.1))-Vector(xyz)).to_track_quat('-Z', 'Y').to_euler()
        lamp.data.energy, lamp.data.size = power, .9
    bpy.ops.mesh.primitive_plane_add(size=12)
    m = bpy.data.materials.new('floor')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.16, .13, .115, 1)
    bpy.context.object.data.materials.append(m)
    bpy.ops.object.camera_add()
    s.camera = bpy.context.object


def run(job):
    name, show, views, *rest = job.split(':')
    stance = rest[0] if rest and rest[0] else None
    fists = rest[1] if len(rest) > 1 else ''
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/keihassoturi.glb'))
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    want = {'base', *show.split(','), *(f"{'nyrkki' if s in fists else 'kasi'}_{s}" for s in 'LR')}
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.hide_render = not (o.name.startswith(PRE) and o.name[len(PRE):] in want)
    if stance:
        pose(rig, stance)
    bpy.context.view_layer.update()
    if 'R' in fists and (ROOT/'assets/lehtikeihas.glb').exists():
        mount = bpy.data.objects['mount_ote_R'].matrix_world.copy()
        bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/lehtikeihas.glb'))
        spear = next(o for o in bpy.context.selected_objects if o.name.startswith('lehtikeihas'))
        # Keihään kärki on -Y, kanava kiinnikkeen paikallinen +Z (glTF +Y).
        spear.matrix_world = mount @ Matrix.Rotation(-pi/2, 4, 'X')
    stage()
    s = bpy.context.scene
    hips = rig.matrix_world @ rig.pose.bones['hips'].head if stance else None
    for key in views.split(','):
        at, dist, a, lens, size = VIEWS[key]
        at = Vector(at)
        if stance and key.startswith(('body', 'wide')):
            at.x, at.y = hips.x, hips.y-.15*key.startswith('wide')
        if stance and key.startswith(('torso', 'face')):
            b = rig.pose.bones['chest' if key.startswith('torso') else 'head']
            at = rig.matrix_world @ b.head+Vector((0, 0, .0 if key.startswith('torso') else .06))
        if stance and key.startswith('hand'):
            at = rig.matrix_world @ rig.pose.bones['hand_R'].head
        s.camera.data.lens = lens
        s.render.resolution_x, s.render.resolution_y = size
        s.camera.location = at+Vector((dist*sin(a), -dist*cos(a), .04*dist))
        s.camera.rotation_euler = (at-s.camera.location).to_track_quat('-Z', 'Y').to_euler()
        s.render.filepath = str(ROOT/f'assets-src/cards/keihas_{name}_{key}.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    for job in sys.argv[sys.argv.index('--')+1:]:
        run(job)

"""Karhu peliin: ladattu Sketchfab-malli → assets/animals/karhu.glb.

Lähde: "Realistic Animated Bear 3D Model" (WildMesh_3D, CC-BY 4.0), ladattuna tiedostoon
assets-src/_downloads/animals/karhu/realistic_animated_bear_3d_model.glb (ei Gitissä).

Mitä skripti tekee:
- poistaa irrallisen Icosphere-apuverkon ja käyttämättömät materiaalit,
- pienentää kodiakin kokoisen mallin suomalaiseksi ruskeakarhuksi (skaala 0,75 ylimpään solmuun:
  pituus noin 1,9 m, takajaloillaan noin 2,3 m),
- pitää 81 leikkeestä vain pelin tarvitsemat ja antaa niille lyhyet nimet (CLIPS),
- poistaa liikkumisleikkeistä juuriluun (RigRoot_01) siirtymän: peli liikuttaa karhua itse,
- nostaa karheuden (mustat jalat kiilsivät) ja vie tekstuurit WebP-muodossa,
- tulostaa lyöntien osumaruudut (käpälän nopein liike) ja liikkumisleikkeiden alkuperäiset nopeudet.

Ajo:
  blender --background --factory-startup --python assets-src/blender/karhu.py -- <lähde.glb>
Ympäristömuuttuja KALEVALA_ASSETS_OUT korvaa vientikansion (oletus: repo/assets).
"""
import bpy
import os
import sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(REPO, "assets"))
SRC = os.path.join(REPO, "assets-src", "_downloads", "animals", "karhu", "realistic_animated_bear_3d_model.glb")

SCALE = 0.75
FPS = 24

# pelin nimi -> lähdeleike
CLIPS = {
    "idle": "Stand_Idle_01",
    "breath": "Stand_Breathing_01",
    "walk": "Walk",
    "walkSlow": "WalkSlow",
    "trot": "Trot",
    "run": "Run",
    "sprint": "Sprint",
    "sprintStart": "Trans_Stand_to_Sprint",
    "charge": "Attack_Run_01_AttackF",
    "angryIn": "Trans_Stand_to_StandAngry",
    "angry": "StandAngry_Breathing_01",
    "angryOut": "Trans_StandAngry_to_Stand",
    "swipe": "Attack_StandAngry_01_High",
    "swipe2": "Attack_StandAngry_02_High",
    "swipeLow": "Attack_StandAngry_01_Low",
    "rearUp": "Trans_Stand_to_StandHind",
    "rear": "StandHind_Idle_01",
    "rearDown": "Trans_StandHind_to_Stand",
    "hit": "Hit_Stand_F01",
    "hitRear": "Hit_StandHind_F01",
    "death": "Death_Stand_R01",
    "deathRear": "Death_StandHind_F01",
    "lie": "Lying_Idle_01",
    "wake": "Trans_Lying_to_Stand",
}
# Leikkeet, joissa juuriluu kulkee eteenpäin (−Y): siirtymä poistetaan.
ROOT_MOTION = {"walk", "walkSlow", "trot", "run", "sprint", "sprintStart", "charge"}
ROOT_BONE = "RigRoot_01"
PAWS = ("RigLFLegAnkle_017", "RigRFLegAnkle_032")


def fcurves(action):
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                yield bag, list(bag.fcurves)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    src = argv[0] if argv else SRC
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=src)
    scene = bpy.context.scene
    scene.render.fps = FPS

    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:      # Icosphere-apuverkko
            bpy.data.objects.remove(o, do_unlink=True)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    top = arm
    while top.parent:
        top = top.parent
    top.scale = (SCALE, SCALE, SCALE)

    # Leikkeet: mitataan ennen juuriliikkeen poistoa (nopeus) ja osumaruudut käpälistä.
    keep = {}
    for game, name in CLIPS.items():
        ac = bpy.data.actions.get(name)
        if ac is None:
            raise RuntimeError(f"Leike puuttuu: {name}")
        keep[game] = ac
    report = []
    for game, ac in keep.items():
        arm.animation_data.action = ac
        f0, f1 = int(round(ac.frame_range[0])), int(round(ac.frame_range[1]))
        bpy.context.view_layer.update()
        scene.frame_set(f0)
        r0 = (arm.matrix_world @ arm.pose.bones[ROOT_BONE].head).copy()
        scene.frame_set(f1)
        r1 = (arm.matrix_world @ arm.pose.bones[ROOT_BONE].head).copy()
        dur = (f1 - f0) / FPS
        line = f"{game:12s} {ac.name:28s} {dur:5.2f} s"
        if game in ROOT_MOTION:
            line += f"  nopeus {(r1 - r0).length / max(dur, 1e-6):5.2f} m/s"
        if game.startswith("swipe") or game in ("charge", "rearUp"):
            best = (0.0, f0, "")
            prev = {}
            top_z = (0.0, f0)
            for f in range(f0, f1 + 1):
                scene.frame_set(f)
                for paw in PAWS:
                    p = (arm.matrix_world @ arm.pose.bones[paw].head).copy()
                    if paw in prev:
                        v = (p - prev[paw]).length * FPS
                        if v > best[0]:
                            best = (v, f, paw)
                    prev[paw] = p
                    if p.z > top_z[0]:
                        top_z = (p.z, f)
                head = arm.matrix_world @ arm.pose.bones["RigHead_021"].head
            line += f"  käpälä nopein {best[1] / FPS:4.2f} s ({best[2][3:5]}, {best[0]:4.1f} m/s), korkein {top_z[1] / FPS:4.2f} s z {top_z[0]:4.2f}"
        report.append(line)

    for game, ac in keep.items():
        if game in ROOT_MOTION:
            for bag, curves in fcurves(ac):
                for fc in curves:
                    if fc.data_path == f'pose.bones["{ROOT_BONE}"].location':
                        bag.fcurves.remove(fc)
        ac.name = game
        ac.use_fake_user = False
    for ac in list(bpy.data.actions):
        if ac not in keep.values():
            bpy.data.actions.remove(ac)
    # Viedään kaikki jäljelle jääneet toiminnot (Blender 5: yksi slotti armatuurille).
    arm.animation_data.action = keep["idle"]
    scene.frame_set(0)

    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
            continue
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == "BSDF_PRINCIPLED":
                    n.inputs["Roughness"].default_value = 0.88
                    n.inputs["Metallic"].default_value = 0.0
                    spec = n.inputs.get("Specular IOR Level")
                    if spec is not None:
                        spec.default_value = 0.25

    os.makedirs(os.path.join(OUT, "animals"), exist_ok=True)
    path = os.path.join(OUT, "animals", "karhu.glb")
    bpy.ops.object.select_all(action="DESELECT")
    for o in bpy.data.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_yup=True,
        export_apply=False, export_cameras=False, export_lights=False,
        export_skins=True, export_all_influences=False, export_def_bones=False,
        export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
        export_frame_step=1, export_optimize_animation_size=True,
        export_anim_single_armature=True, export_reset_pose_bones=True, export_morph=False,
        export_image_format="WEBP", export_image_quality=82, export_materials="EXPORT")
    print("KARHU", path, f"{os.path.getsize(path) / 1e6:.2f} MB")
    for line in report:
        print("KARHU", line)


if __name__ == "__main__":
    main()

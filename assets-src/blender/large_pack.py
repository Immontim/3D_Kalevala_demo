"""Kulkukauppiaan iso tuohikontti markkinoille, staattinen, noin 45 × 66 × 39 cm.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/large_pack.py
Lähde assets/kulkukauppias.glb (char_travel.py), tulos assets/large_pack.glb.
Origo pohjan korkeudella, keskellä ulkomittoja. Läppä ja pata pelissä kohti +Z.
"""
import math
import os
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector


ASSETS = Path(__file__).resolve().parents[2] / "assets"
OUT = ASSETS / "large_pack.glb"
NAME = "iso_tuohikontti"


def remove_straps(obj):
    # travel_gear.shoulder_straps antaa hihnojen päille samat painot kuin kontille.
    # Etene siis vartaloon painotetuista kohdista hihnojen päihin myös UV-saumojen yli.
    pack = obj.vertex_groups["reppu"].index
    me = obj.data
    start = {v.index for v in me.vertices if not any(g.group == pack and g.weight > 0.99 for g in v.groups)}
    bm = bmesh.new()
    bm.from_mesh(me)
    same = {}
    for v in bm.verts:
        same.setdefault(tuple(v.co), []).append(v)
    todo = [v for v in bm.verts if v.index in start]
    removed = set()
    while todo:
        v = todo.pop()
        if v in removed:
            continue
        removed.add(v)
        todo.extend(same[tuple(v.co)])
        todo.extend(e.other_vert(v) for e in v.link_edges)
    assert removed and all(me.materials[f.material_index].name == "T_Nahka" for v in removed for f in v.link_faces)
    bmesh.ops.delete(bm, geom=list(removed), context='VERTS')
    bm.to_mesh(me)
    bm.free()
    obj.vertex_groups.clear()


def stand_upright(me):
    # Alkuperäinen kontti nojaa kantajan selkään. Oikaise pohjan normaali alas.
    bark = [p for p in me.polygons if me.materials[p.material_index].name == "T_Tuohi"]
    floor = min(bark, key=lambda p: p.center.z)
    assert floor.normal.z < -0.99
    level = floor.normal.rotation_difference(Vector((0, 0, -1))).to_matrix().to_4x4()
    me.transform(Matrix.Rotation(math.pi, 4, 'Z') @ level)
    me.update()
    bottom = min(me.vertices[i].co.z for p in bark for i in p.vertices)
    # Matkavarustuksessa pata leikkaa konttia. Nosta sanka irti tuohesta
    # ja pidennä sen ripustuslenkkiä. Vedä turkisten sidontanauha kiinni konttiin
    # ja lyhennä kärkiä, jotta kontin paino lepää pohjalla.
    for mat in ("T_Metalli", "T_Nahka", "V_Turkis"):
        indices = {i for p in me.polygons if me.materials[p.material_index].name == mat for i in p.vertices}
        for i in indices:
            c = me.vertices[i].co
            h = c.z - bottom
            if mat == "T_Metalli" or (mat == "T_Nahka" and -0.09 < c.x < -0.07 and 0.19 < h < 0.21):
                c.y -= 0.029
            elif mat == "V_Turkis":
                c.y += 0.022 * max(0, (h - 0.135) / 0.05)
                if h < 0.08:
                    c.z = bottom + 0.08 + (h - 0.08) * 0.6
            elif 0.035 < c.x < 0.14 and 0.178 < h < 0.191:
                c.y += 0.026
            elif 0.12 < abs(c.x) < 0.16 and h < 0.229:
                # Pystynahat tuohen pintaan myös kapenevan pohjan kohdalla.
                c.y += 0.004 + 0.008 * max(0, (0.08 - h) / 0.065)
    center = [(min(v.co[k] for v in me.vertices) + max(v.co[k] for v in me.vertices)) / 2 for k in (0, 1)]
    me.transform(Matrix.Translation((-center[0], -center[1], -bottom)))
    me.update()


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ASSETS / "kulkukauppias.glb"))
    obj = bpy.data.objects["char_kulkukauppias_kontti"]
    obj.parent = None
    obj.modifiers.clear()
    obj.matrix_world = Matrix.Identity(4)
    obj.name = obj.data.name = NAME
    remove_straps(obj)
    stand_upright(obj.data)
    for mat in obj.data.materials:
        for node in mat.node_tree.nodes:
            if node.type == 'TEX_IMAGE':
                img = node.image
                limit = 512 if mat.name == "T_Tuohi" else 128
                if max(img.size) > limit:
                    img.scale(*(round(n * limit / max(img.size)) for n in img.size))
    for other in list(bpy.data.objects):
        if other != obj:
            bpy.data.objects.remove(other, do_unlink=True)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True,
                              export_animations=False, export_skins=False, export_morph=False,
                              export_image_format='WEBP', export_image_quality=85, export_yup=True)


def verify():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(OUT))
    obj, = bpy.context.scene.objects
    assert obj.name == NAME and not obj.modifiers and not obj.vertex_groups
    me = obj.data
    assert not me.shape_keys and not bpy.data.actions and me.color_attributes
    assert abs(min(v.co.z for v in me.vertices)) < 1e-5
    print("PACK", OUT.stat().st_size, len(me.polygons), obj.dimensions[:], list(me.materials.keys()))
    print("TEXTURES", [(i.name, i.size[:]) for i in bpy.data.images])


def preview(folder):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4
    scene.render.resolution_x = scene.render.resolution_y = 420
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.50, 0.53, 0.60)
    bpy.ops.mesh.primitive_plane_add(size=10)
    bpy.ops.object.light_add(type='AREA', location=(-1, -2, 2.5))
    light = bpy.context.object
    light.data.energy = 190
    light.data.size = 2
    light.rotation_euler = (-light.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.object.camera_add()
    camera = scene.camera = bpy.context.object
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 0.85
    for i, pos in enumerate(((0, -2, 0.55), (2, 0, 0.55), (0, 2, 0.55), (-1, -2, 1.5))):
        camera.location = pos
        camera.rotation_euler = (Vector((0, 0, 0.33)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(Path(folder) / f"large_pack_{i}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    build()
    verify()
    if folder := os.getenv("KALEVALA_PREVIEW"):
        preview(folder)

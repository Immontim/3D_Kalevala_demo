"""Unisienet, 0,85 m leveä mätäs suon heinikkoon. Blender --background --factory-startup --python assets-src/blender/unisienet.py"""
import math
from pathlib import Path
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, colors = [], [], []
cream = (0.77, 0.53, 0.32)
red = (0.71, 0.07, 0.025)
# Lakki ja jalka ovat yhtenäistä pintaa. Heltat ja itiöpöly näkyvät vaaleina.
for x, y, h, lean in [(0, 0, 0.45, 0.04), (-0.25, 0.08, 0.34, -0.07),
                      (0.26, 0.15, 0.29, 0.08), (-0.11, -0.23, 0.32, -0.05),
                      (0.21, -0.18, 0.23, 0.04), (-0.32, -0.12, 0.2, -0.06)]:
    first = len(verts)
    n = 20
    for j, (z, r, color) in enumerate([
        (-0.24, 0.09, cream), (0.12, 0.15, cream), (0.5, 0.084, cream),
        (0.6, 0.14, cream), (0.67, 0.07, cream), (0.64, 0.35, cream),
        (0.68, 0.41, (0.9, 0.27, 0.07)), (0.75, 0.39, red),
        (0.92, 0.26, red), (1.0, 0.095, (0.49, 0.026, 0.012))]):
        for i in range(n):
            angle = i * math.tau / n
            radius = h * r * (1 + 0.045 * math.sin(angle * 3 + x))
            height = h * z + (0.013 * math.sin(angle * 2 + x) if j in (5, 6, 7) else 0)
            verts.append((x + lean*z + radius * math.cos(angle), y + radius * math.sin(angle), height))
            brightness = (0.55 if i % 2 and j == 5 else 0.95 + 0.08 * math.sin(angle + x)) * min(1, max(0.35, 0.5 + z))
            colors.append(tuple(v * brightness for v in color))
            if j:
                a = first + j*n + i
                b = first + j*n + (i+1) % n
                faces.append((a-n, b-n, b, a))
    faces.extend([tuple(reversed(range(first, first+n))), tuple(range(len(verts)-n, len(verts)))])
mesh = bpy.data.meshes.new("unisienet")
mesh.from_pydata(verts, [], faces)
mesh.update()
layer = mesh.color_attributes.new("Color", 'BYTE_COLOR', 'POINT')
for datum, color in zip(layer.data, colors):
    datum.color = (*color, 1)
for face in mesh.polygons:
    face.use_smooth = True
material = bpy.data.materials.new("Unisienet")
material.use_nodes = True
material.use_backface_culling = True
bsdf = material.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Roughness"].default_value = 0.52
attribute = material.node_tree.nodes.new("ShaderNodeVertexColor")
attribute.layer_name = "Color"
material.node_tree.links.new(attribute.outputs[0], bsdf.inputs["Base Color"])
mesh.materials.append(material)
obj = bpy.data.objects.new("unisienet", mesh)
bpy.context.scene.collection.objects.link(obj)
obj.select_set(True)
path = str(Path(__file__).resolve().parents[2] / "assets" / "unisienet.glb")
bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_animations=False, export_yup=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
imported = next(o for o in bpy.context.scene.objects if o.type == "MESH")
assert len(imported.data.materials) == 1 and len(imported.data.color_attributes) == 1
assert 0.54 < imported.dimensions.z < 0.57
print("Unisienet", imported.dimensions, len(imported.data.polygons), "triangles")

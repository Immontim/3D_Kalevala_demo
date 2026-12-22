"""Hero 2.0 – säärikääreet, 90–455 mm. characters.glb antaa luut ja nivelpainot.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_wraps.py
"""
from math import sin, cos, tau
from pathlib import Path
import sys
import bpy
import numpy as np
from mathutils.kdtree import KDTree

ROOT = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from hero_surfaces import field, material


def linen():
    n = 256
    noise = field(n, np.random.default_rng(4135))
    v, u = np.indices((n, n)) / n
    warp = np.sin(tau * 67 * u + .3*noise(48, 9))
    weft = np.sin(tau * 62 * v + .3*noise(7, 48))
    grain = warp * weft + .45 * noise(n) + .25 * noise(11, 155)
    dirt = np.maximum(0, noise(6) + .5 * noise(25) - .8)
    shade = 22*grain + 8*noise(16) - 21*dirt
    mat = material("flax", ([182, 153, 120] + shade[..., None], .28*grain, .88+.05*grain))
    mat.use_backface_culling = True
    return mat


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/characters.glb'))
body = bpy.data.objects['char_hero_base']
rig = body.parent
indices = {i for p in body.data.polygons if body.material_slots[p.material_index].name == 'C_Jersey'
           for i in p.vertices}
tree = KDTree(len(indices))
for i in indices:
    tree.insert(body.data.vertices[i].co, i)
tree.balance()

# Säären poikkileikkaukset millimetreinä (korkeus, keskipiste x/y, säteet).
profile = np.array([(90,173,55,31,33), (110,173,56,37,42), (125,172,56,45,49), (155,169,60,47,52),
                    (205,165,60,56,59), (255,161,57,62,64), (315,157,53,69,71),
                    (350,154,49,68,71), (390,151,41,68,73), (425,144,28,69,75),
                    (455,140,21,66,72)]).T
verts, faces, uv, shade = [], [], [], []
steps = 20
for side in (-1, 1):
    # Yhtenäinen pinta. Koholla oleva reuna taittuu seuraavan kierroksen alle.
    levels = [(i+t, r, k) for i in range(9) for t, r, k in
              [(0, -1, .52), (.07, 3.2, 1), (.20, 2.2, .92), (.69, 0, .89), (.94, 1, .81)]]
    levels += [(9, 0, .68), (9.04, -8, .46)]
    for j, (h, offset, light) in enumerate(levels):
        for i in range(steps+1):
            a = tau*i/steps
            # Reuna viettää säären poikki, suunnanvaihdokset epäsäännöllisiä.
            tilt = 12*sin(a+.45*h+side) + 6*sin(2*a+.78*h) + 2*sin(4*a-h)
            z = 90 + 40.3*h + tilt*min(1, h, 9.04-h)
            x, y, rx, ry = (np.interp(z, profile[0], row) for row in profile[1:])
            d = offset + 1.3*sin(5*a+2*h) + 1.2*sin(3*a-h)
            verts.append(((side*x + (rx+d)*sin(a))*.001, (y+(ry+d)*cos(a))*.001, z*.001))
            uv.append((i*3/steps, h*.32))
            shade.append(light * (.62 + .38 * min(1, h/3, (10-h)/2)))
            if i and j:
                k = len(verts)-1
                faces.append((k-steps-2, k-1, k, k-steps-1))

mesh = bpy.data.meshes.new("hero_wraps")
mesh.from_pydata(verts, [], faces)
mesh.update()
obj = bpy.data.objects.new(mesh.name, mesh)
bpy.context.collection.objects.link(obj)
obj.parent = rig
obj.modifiers.new("Rig", "ARMATURE").object = rig
mesh.materials.append(linen())
layer = mesh.uv_layers.new()
for p in mesh.polygons:
    p.use_smooth = True
    for i in p.loop_indices:
        layer.data[i].uv = uv[mesh.loops[i].vertex_index]
colors = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
groups = [obj.vertex_groups.new(name=g.name) for g in body.vertex_groups]
for v in mesh.vertices:
    colors.data[v.index].color = (shade[v.index],)*3+(1,)
    weights = {}
    for _, i, dist in tree.find_n(v.co, 6):
        for g in body.data.vertices[i].groups:
            weights[g.group] = weights.get(g.group, 0) + g.weight / (.003 + dist)
    total = sum(weights.values())
    for i, w in weights.items():
        groups[i].add([v.index], w/total, 'REPLACE')

for other in list(bpy.data.objects):
    if other not in (obj, rig):
        bpy.data.objects.remove(other, do_unlink=True)
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/hero_wraps.blend'), compress=True)
out = ROOT/'assets/hero_wraps.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_image_format='WEBP',
                          export_animations=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))
obj = bpy.data.objects['hero_wraps']
assert len(obj.vertex_groups) == 23 and all(v.groups for v in obj.data.vertices)
assert len(obj.data.color_attributes) and len([n for n in obj.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE']) == 3
print(len(obj.data.loop_triangles), out.stat().st_size)

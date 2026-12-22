"""Hero 2.0. Ø 760 mm, etu -Y, kahvan keskipiste (0, 30, 0) mm kuten vanhassa.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_shield.py
Tuottaa pakatun .blend-lähteen, GLB:n ja valinnalla -- preview neljä tarkistuskuvaa.
"""
import math
import sys
from pathlib import Path
import bpy
import bmesh


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from hero_surfaces import build_materials

bpy.ops.wm.read_factory_settings(use_empty=True)
mats = build_materials()
parts = []
tau = math.tau


def mesh(name, verts, faces, mat, uv, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mats[mat])
    data.update()
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    assert all(e.is_manifold for e in bm.edges), name
    bm.to_mesh(data)
    bm.free()
    layer = data.uv_layers.new()
    for poly in data.polygons:
        poly.use_smooth = smooth
        for i in poly.loop_indices:
            layer.data[i].uv = uv(data.loops[i].vertex_index, poly)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    parts.append(obj)
    return obj


def lathe(name, profile, mat, n, x=0, z=0, repeats=1, scale=1, horizontal=False):
    # Suljettu profiili (säde, syvyys). Nollasäteen päät sulkevat akselin.
    verts, faces, coords, rings = [], [], [], []
    d = 0
    for j, (r, y) in enumerate(profile):
        if j:
            d += math.dist(profile[j-1], (r, y))
        ring = []
        for i in range(n if r else 1):
            a = tau*i/n
            u, v = r*math.cos(a), r*math.sin(a)
            ring.append(len(verts))
            verts.append((y, .03+u, v) if horizontal else (x+u, y, z+v))
            coords.append((i, d))
        rings.append(ring if r else ring*n)
    for left, right in zip(rings, rings[1:] + ([] if not profile[0][0] else rings[:1])):
        for i in range(n):
            k = (i+1) % n
            faces.append(list(dict.fromkeys([left[i], left[k], right[k], right[i]])))

    def uv(index, p):
        i, dist = coords[index]
        if i == 0 and any(coords[k][0] == n-1 for k in p.vertices):
            i = n
        if horizontal:
            return dist*scale, i/n
        if name == "boss":
            px, py, pz = verts[index]
            return px*scale+.5, pz*scale+.5
        if name != "rim":
            px, py, pz = verts[index]
            return (px-x)*scale+.5, (pz-z+py*.35)*scale+.5
        if not dist and any(coords[k][1] == d for k in p.vertices):
            dist = d + math.dist(profile[0], profile[-1])
        return repeats*i/n, dist*scale
    return mesh(name, verts, faces, mat, uv)


def bevel(obj, width):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("edge", "BEVEL")
    mod.width = width
    mod.segments = 1
    mod.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier=mod.name)


# Aito läpireikä kupuran alla. Leikkaa yhtenäinen rengas seitsemäksi lankuksi.
disc = lathe("planks", [(.073, -.018), (.369, -.018), (.369, 0), (.073, 0)],
             "back", 48)
boards = []
for k in range(7):
    plank = disc.copy()
    plank.data = disc.data.copy()
    bpy.context.collection.objects.link(plank)
    bpy.ops.mesh.primitive_cube_add(size=1, location=((k-3)*.76/7, 0, 0))
    cutter = bpy.context.object
    # Kymmenesosamillin limitys viisteen alla sulkee nuolisäteiden hiusraot.
    cutter.dimensions = (.76/7 + .0001, .2, 1)
    bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active = plank
    mod = plank.modifiers.new("cut", "BOOLEAN")
    mod.operation = 'INTERSECT'
    mod.object = cutter
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
    bevel(plank, .00075)
    data = plank.data
    data.materials.clear()
    data.materials.append(mats['back'])
    data.materials.append(mats['front'])
    for p in data.polygons:
        p.use_smooth = False
        p.material_index = int(p.normal.y < -.5)
        for i in p.loop_indices:
            x, y, z = data.vertices[data.loops[i].vertex_index].co
            data.uv_layers.active.data[i].uv = (.5+(x+y*abs(p.normal.x))/.76,
                                               .5+(z+y*abs(p.normal.z))/.76)
    boards.append(plank)
parts.remove(disc)
bpy.data.objects.remove(disc, do_unlink=True)
parts.extend(boards)

lathe("rim", [(.351,-.018),(.355,-.023),(.369,-.023),
              (.377,-.020),(.380,-.013),(.380,-.005),(.377,.002),
              (.369,.005),(.355,.005),(.351,0),(.370,0),(.370,-.018)],
      "leather", 72, repeats=4, scale=7)
lathe("boss", [(0,-.106),(.020,-.104),(.039,-.097),(.056,-.084),(.068,-.066),
               (.075,-.045),(.077,-.029),(.080,-.025),(.102,-.024),(.106,-.022),
               (.106,-.017),(.076,-.017),(.073,-.025),(.071,-.046),(.063,-.065),
               (.052,-.081),(.036,-.093),(.018,-.100),(0,-.102)], "iron", 36, scale=5)


def rivet(x, z, y, radius, sign=-1):
    profile = [(0, -.16), (1, -.16), (.86, .46), (0, .74)]
    lathe("pin", [(r*radius, y+sign*h*radius) for r,h in profile], "iron", 7, x, z, scale=22)


for n, radius, depth, width in [(28,.365,-.023,.0055), (10,.092,-.024,.006)]:
    for j in range(n):
        a = tau*(j+.5)/n
        x, z = radius*math.cos(a), radius*math.sin(a)
        rivet(x, z, depth, width)
        rivet(x, z, .005 if radius>.3 else 0, width*.84, 1)

lathe("grip", [(0,-.138),(.017,-.138),(.018,-.127),(.016,-.095),
               (.014,0),(.016,.095),(.018,.127),(.017,.138),(0,.138)],
      "wood", 16, horizontal=True, scale=4)
for s in (-1, 1):
    for y, dims in [(.008,(.035,.018,.105)), (.031,(.035,.035,.042))]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(s*.126, y, 0))
        obj = bpy.context.object
        obj.dimensions = dims
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.data.materials.append(mats["iron"])
        bevel(obj, .005)
        parts.append(obj)
    for z in (-.038, .038):
        rivet(s*.126, z, .017, .006, 1)

bpy.ops.object.select_all(action='DESELECT')
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = boards[0]
bpy.ops.object.join()
shield = bpy.context.object
shield.name = shield.data.name = 'shield_hero'
bpy.ops.object.material_slot_remove_unused()
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/hero_shield.blend'), compress=True)
out = ROOT/'assets/hero_shield.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True,
                          export_image_format='WEBP', export_image_quality=90, export_yup=True)
print("SHIELD", shield.dimensions[:], len(shield.data.loop_triangles), out.stat().st_size)
if "preview" in sys.argv:
    exec((HERE/'hero_check.py').read_text(encoding="utf-8"))

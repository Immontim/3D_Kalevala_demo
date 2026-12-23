"""Suonsilmän suopursu: matala varpu, kapeat tummanvihreät lehdet ja valkoiset kukintokerät. Vie assets/suopursu.glb.

Kaikki on yhtä verkkoa verteksivärein (yksi piirtokutsu, ei tekstuureja). Origo tyvellä, korkeus noin 0,75 m.
    blender --background --factory-startup --python assets-src/blender/suopursu.py
"""
import bpy, os, math, random
from mathutils import Vector as V

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(HERE, "..", "..", "assets"))
PREVIEW = os.environ.get("KALEVALA_PREVIEW")
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(17)
verts, faces, cols = [], [], []


def tri(ps, c):
    n = len(verts)
    verts.extend(ps)
    faces.append(tuple(range(n, n + len(ps))))
    cols.append(c)


def perp(d):
    a = d.cross(V((0, 0, 1)))
    return a.normalized() if a.length > 0.05 else V((1, 0, 0))


def tube(a, b, r0, r1, c):
    d = (b - a).normalized()
    x = perp(d)
    y = d.cross(x)
    ring = lambda p, r: [p + (x * math.cos(t) + y * math.sin(t)) * r for t in (0, 2.094, 4.189)]
    A, B = ring(a, r0), ring(b, r1)
    for i in range(3):
        tri([A[i], A[(i + 1) % 3], B[(i + 1) % 3], B[i]], c)


def leaf(p, d, L, w, tone):
    side = perp(d) * w
    drop = V((0, 0, -1))
    mid, tip = p + d * L * 0.5 + drop * L * 0.03, p + d * L + drop * L * 0.18
    top = tuple(x * tone for x in (0.055, 0.115, 0.035))
    tri([p, mid + side, tip], top)
    tri([p, tip, mid - side], tuple(x * 0.75 for x in top))


def flower(p, up, r):
    x = perp(up)
    y = up.cross(x)
    a0 = rng.uniform(0, 6)
    for i in range(5):
        a = a0 + i * math.tau / 5
        q = lambda t, s, h: p + (x * math.cos(t) + y * math.sin(t)) * r * s + up * r * h
        tri([p, q(a - 0.42, 0.75, 0.25), q(a, 1.15, 0.12), q(a + 0.42, 0.75, 0.25)], (0.86, 0.86, 0.78))
    tri([p + up * r * 0.3 + x * r * 0.2, p + up * r * 0.3 + y * r * 0.2, p + up * r * 0.3 - (x + y) * r * 0.16], (0.5, 0.52, 0.2))


for s in range(15):
    a = s * 2.4 + rng.uniform(-0.3, 0.3)
    lean = 0.15 + 0.5 * (s / 15) ** 0.8
    p = V((math.cos(a), math.sin(a), 0)) * rng.uniform(0.01, 0.10) - V((0, 0, 0.04))
    d = V((math.cos(a) * lean, math.sin(a) * lean, 1)).normalized()
    H = rng.uniform(0.52, 0.78) * (1 - 0.25 * s / 15)
    n = 9
    for i in range(n):
        q = p + d * (H / n)
        k = i / n
        tube(p, q, 0.0065 * (1 - k * 0.5), 0.0065 * (1 - (k + 0.11) * 0.5), (0.085, 0.05, 0.03))
        if i >= 1:
            tone = rng.uniform(0.75, 1.25)
            for j in range(8):
                t = i * 1.1 + j * math.tau / 8 + rng.uniform(-0.3, 0.3)
                out = V((math.cos(t), math.sin(t), rng.uniform(0.15, 0.75))).normalized()
                leaf(p.lerp(q, j / 8), out, rng.uniform(0.06, 0.095), 0.0085, tone)
        p = q
        d = (d + V((rng.uniform(-0.09, 0.09), rng.uniform(-0.09, 0.09), 0.05))).normalized()
    if s % 5 != 4:
        for j in range(17):
            y = 1 - 0.95 * (j + 0.5) / 17
            r = math.sqrt(1 - y * y)
            t = j * 2.39996
            up = V((math.cos(t) * r, math.sin(t) * r, y)).normalized()
            tip = p + up * 0.038
            flower(tip, up, 0.0125)

me = bpy.data.meshes.new("suopursu")
me.from_pydata(verts, [], faces)
layer = me.color_attributes.new("Color", 'BYTE_COLOR', 'CORNER')
k = 0
for f, c in zip(faces, cols):
    for _ in f:
        layer.data[k].color = (*c, 1)
        k += 1
# Lehvästö valaistaan kuin pensas: normaalit ulos ja ylös, jolloin ohuet lehdet eivät välky.
ns = [(V((v.co.x * 1.6, v.co.y * 1.6, 0.55))).normalized() for v in me.vertices]
me.normals_split_custom_set_from_vertices(ns)
m = bpy.data.materials.new("Suopursu")
m.use_nodes = True
m.use_backface_culling = False
b = m.node_tree.nodes["Principled BSDF"]
b.inputs["Roughness"].default_value = 0.8
a = m.node_tree.nodes.new("ShaderNodeVertexColor")
a.layer_name = "Color"
m.node_tree.links.new(a.outputs[0], b.inputs["Base Color"])
me.materials.append(m)
ob = bpy.data.objects.new("suopursu", me)
bpy.context.scene.collection.objects.link(ob)
ob.select_set(True)
print("SUOPURSU kolmioita", sum(len(f) - 2 for f in faces), [round(x, 2) for x in ob.dimensions])
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "suopursu.glb"), export_format='GLB', use_selection=True, export_animations=False, export_yup=True)
if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.color_type = 'VERTEX'
    sc.display.shading.light = 'FLAT'
    sc.render.resolution_x, sc.render.resolution_y = 560, 640
    sc.display.shading.background_type = 'VIEWPORT'
    sc.display.shading.background_color = (0.45, 0.5, 0.4)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    dr = V((0.4, -1, 0.35)).normalized()
    cam.location = V((0, 0, 0.36)) + dr * 1.5
    cam.rotation_euler = (-dr).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(PREVIEW, "suopursu.png")
    bpy.ops.render.render(write_still=True)

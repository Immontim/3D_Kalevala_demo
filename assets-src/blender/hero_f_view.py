"""Naissankarin katselu: kokoaa pelin GLB:t (assets/) ja renderöi ne pelin omissa asennoissa. Ei kirjoita assetteja.
blender --background --factory-startup --python assets-src/blender/hero_f_view.py -- out=nimi [pose=rest,s_guard] [view=0,45,90,180]
   [cam=kasvo|lahi|koko|x,y,z,etäisyys,linssi] [ilman=hero_f_cape] [kohde=vanha]
Asennot hero_f_poses.json: luiden matrixWorld * boneInverse hahmon juuren suhteen (4x4 riveittäin, metriä, Blenderin akselit).
Nimet: s = miekka ja kilpi, m = pelkkä miekka, k = keihäs; numero on kuva 60 fps:n iskussa. `rest` ilman etuliitettä on mallin lepoasento.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
ARGS = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--")+1:])
FOLDER = ROOT/"assets-src/cards/hero_f"
FOLDER.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
OLD = ARGS.get("kohde") == "vanha"
WANT = {"villagers_f.glb": ["char_jousineito_base"], "shoes.glb": ["kengat_f"], "hero_f_face.glb": None, "hero_f_dress.glb": None, "hero_f_grip.glb": None}
if OLD:
    WANT = {"villagers_f.glb": ["char_jousineito_base", "char_jousineito_shoes"]}
skip = ARGS.get("ilman", "").split(",")
meshes, heads = [], {}
for f, names in WANT.items():
    if not (ROOT/"assets"/f).exists():
        continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/"assets"/f))
    for o in [o for o in bpy.data.objects if o not in before]:
        n = o.name.split(".")[0]
        if o.type == "ARMATURE" and "hand_L" in o.data.bones and f == "villagers_f.glb":
            heads = {b.name: b.head_local.copy() for b in o.data.bones}
        if o.type == "MESH" and (names is None or n in names) and n not in skip and o.vertex_groups:
            meshes.append((n, o))
        else:
            o.hide_render = True
GRIP = any(n.startswith("hero_f_grip") for n, _ in meshes)


def tinted(m):
    """glTF:n verteksiväri kerrotaan väriin kuten pelissä."""
    if m.get("tint"):
        return
    m["tint"] = 1
    nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    mx, va = nt.nodes.new("ShaderNodeMix"), nt.nodes.new("ShaderNodeVertexColor")
    mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
    mx.inputs[0].default_value = 1
    link = bs.inputs["Base Color"].links
    if link:
        nt.links.new(link[0].from_socket, mx.inputs[6])
    else:
        mx.inputs[6].default_value = bs.inputs["Base Color"].default_value
    nt.links.new(va.outputs[0], mx.inputs[7])
    nt.links.new(mx.outputs[2], bs.inputs["Base Color"])


DATA = []
for n, o in meshes:
    me = o.data
    if n == "char_jousineito_base" and not OLD:                  # pelissä jäljellä vain kädet; nyrkki korvaa ne aseen kanssa
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        sk = [i for i, m in enumerate(me.materials) if m.name.split(".")[0] == "C_Skin"]
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in sk or f.calc_center_median().z > 1.2 or f.calc_center_median().z < .6 or GRIP], context="FACES")
        bm.to_mesh(me)
        bm.free()
    if len(me.color_attributes):
        for m in me.materials:
            tinted(m)
    names = [g.name for g in o.vertex_groups]
    V = np.array([v.co for v in me.vertices]).reshape(-1, 3)
    V = np.c_[V, np.ones(len(V))]
    W = [[(names[g.group], g.weight) for g in v.groups if g.weight > 0] for v in me.vertices]
    bones = sorted({b for w in W for b, _ in w})
    G = np.zeros((len(V), len(bones)))
    for i, w in enumerate(W):
        for b, x in w:
            G[i, bones.index(b)] += x
    G /= np.maximum(G.sum(1, keepdims=True), 1e-9)
    o.modifiers.clear()
    o.parent = None
    o.matrix_world = Matrix()
    DATA.append((o, V, bones, G))
POSES = json.loads((Path(__file__).parent/"hero_f_poses.json").read_text())


def matrices(name):
    if name == "rest":
        return {}
    M = {k: Matrix(np.array(v).reshape(4, 4).tolist()) for k, v in POSES[name].items()}
    for s in "LR":
        D = M["chest"].inverted() @ M["upper_arm_"+s]
        p = heads["upper_arm_"+s]
        M["upper_arm_half_"+s] = M["chest"] @ Matrix.Translation(D @ p) @ Quaternion().slerp(D.to_quaternion(), .5).to_matrix().to_4x4() @ Matrix.Translation(-p)
    return M


def apply(name):
    M = matrices(name)
    for o, V, bones, G in DATA:
        T = np.array([np.array(M.get(b, Matrix())) for b in bones]).reshape(-1, 4, 4)
        X = np.einsum("nb,bij,nj->ni", G, T, V)[:, :3]
        o.data.vertices.foreach_set("co", X.astype(np.float32).ravel())
        o.data.update()


sc = bpy.context.scene
sc.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
    try:
        pr.compute_device_type = kind
        pr.refresh_devices()
        if any(d.type == kind for d in pr.devices):
            for d in pr.devices:
                d.use = True
            sc.cycles.device = "GPU"
            break
    except TypeError:
        pass
sc.cycles.samples = 24
sc.cycles.use_denoising = True
sc.view_settings.view_transform = "Standard"
world = sc.world = bpy.data.worlds.new("w")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value, bg.inputs[1].default_value = (.42, .37, .34, 1), .75
for rot, e, a in (((-.6, -.8, .9), 2.6, .5), ((.9, -.5, .4), .8, 1.), ((.3, .9, .7), 1.4, .6)):
    bpy.ops.object.light_add(type="SUN")
    s = bpy.context.object
    s.data.energy, s.data.angle = e, a
    s.rotation_euler = Vector(rot).to_track_quat("Z", "Y").to_euler()
bpy.ops.object.camera_add()
cam = sc.camera = bpy.context.object
CAMS = dict(koko=((0, 0, .85), 4.2, 78, 500, 900), lahi=((0, -.02, 1.38), 2.2, 90, 640, 640), kasvo=((0, -.05, 1.565), 1.5, 135, 640, 720), jalat=((0, 0, .38), 2.4, 85, 560, 640), vyo=((0, -.05, 1.0), 2.2, 110, 640, 560))
c = ARGS.get("cam", "koko")
if c in CAMS:
    ctr, dist, lens, w, h = CAMS[c]
else:
    x, y, z, dist, lens = map(float, c.split(","))
    ctr, w, h = (x, y, z), 640, 640
sc.render.resolution_x, sc.render.resolution_y = w, h
cam.data.lens = lens
tiles = []
for p in ARGS.get("pose", "rest").split(","):
    apply(p)
    off = Vector()
    if p != "rest" and c != "koko" or p != "rest":
        m = matrices(p)["chest"] @ heads["chest"]
        off = Vector((m.x, m.y, 0))
        if c in ("lahi", "kasvo"):
            off = (matrices(p)["head"] @ heads["head"])-heads["head"]
    for v in map(float, ARGS.get("view", "0,45,90,180").split(",")):
        a = math.radians(v)
        t = Vector(ctr)+off
        cam.location = t+Vector((math.sin(a)*dist, -math.cos(a)*dist, .06))
        cam.rotation_euler = (t-cam.location).to_track_quat("-Z", "Y").to_euler()
        f = FOLDER/f"_{ARGS['out']}_{len(tiles)}.png"
        sc.render.filepath = str(f)
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(str(f))
        px = np.zeros(w*h*4, np.float32)
        im.pixels.foreach_get(px)
        tiles.append(px.reshape(h, w, 4)[..., :3])
        bpy.data.images.remove(im)
        f.unlink()
n = int(ARGS.get("rivi", len(ARGS.get("view", "0,45,90,180").split(","))))
while len(tiles) % n:
    tiles.append(np.zeros((h, w, 3), np.float32))
A = np.concatenate([np.concatenate(tiles[i:i+n], 1) for i in range(0, len(tiles), n)][::-1], 0)
im = bpy.data.images.new("s", A.shape[1], A.shape[0])
im.pixels.foreach_set(np.concatenate([A, np.ones(A.shape[:2]+(1,), np.float32)], 2).astype(np.float32).ravel())
im.filepath_raw, im.file_format = str(FOLDER/(ARGS["out"]+".png")), "PNG"
im.save()
print("NF kuva", FOLDER/(ARGS["out"]+".png"), A.shape)

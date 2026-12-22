"""Kalman kyy: suon käärme. Vie assets/animals/kyy.glb.

Lähde: "Snake model" (dercruz926, CC BY 4.0), assets-src/_downloads/animals/snake/snake_model.glb. Lähteessä ei ole luurankoa,
joten asennot tehdään keskiviivasta: jokainen verteksi saa matkan kuonosta häntään (geodeettinen) ja paikan keskiviivan
kehyksessä, ja uusi asento on uusi keskiviiva. Peli sekoittaa asennot muotoavaimina:
  perusmuoto = valpas (pää koholla kerän päällä), lepo = pää alhaalla, isku = kaula suorana eteen, kuollut = suorana maassa.
Kuvio on oma: noen musta selkä, tuhkanharmaa sahalaita ja vaaleampi vatsa. Silmä meripihkaa.
Suunta: isku kohti -Y (pelissä +Z), origo kerän keskellä maassa. Pituus LENGTH metriä.

    blender --background --factory-startup --python assets-src/blender/kyy.py
Ympäristö: KALEVALA_ASSETS_OUT vaihtaa vientikansion, KALEVALA_PREVIEW=<kansio> renderöi asennot.
"""
import bpy, bmesh, os, math, heapq
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(HERE, "..", "..", "assets"))
PREVIEW = os.environ.get("KALEVALA_PREVIEW")
SRC = r"C:\Data\3D Kalevala\assets-src\_downloads\animals\snake\snake_model.glb"
LENGTH, TRIS, BINS = 2.3, 5200, 110

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
body, eyes = (next(o for o in bpy.data.objects if o.type == 'MESH' and o.data.materials[0].name == m) for m in ("normal", "textojos"))


def bake(o):
    m = o.matrix_world.copy()
    o.parent = None
    o.data.transform(m)
    o.matrix_world.identity()


for o in (body, eyes):
    bake(o)
for o in [o for o in bpy.data.objects if o not in (body, eyes)]:
    bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active = body
bm = bmesh.new()
bm.from_mesh(body.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(body.data)
bm.free()


def simplify(o, tris):
    n = len(o.data.polygons)
    mod = o.modifiers.new("d", 'DECIMATE')
    mod.ratio = min(1.0, tris / n)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me


simplify(body, TRIS)
simplify(eyes, 160)


# ---------- matka kuonosta häntään ----------
def coords(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


P = coords(body.data)
E = coords(eyes.data)
nb = [[] for _ in P]
for e in body.data.edges:
    a, b = e.vertices
    d = float(np.linalg.norm(P[a] - P[b]))
    nb[a].append((b, d)); nb[b].append((a, d))


def geodesic(starts):
    dist = np.full(len(P), np.inf)
    q = []
    for s in starts:
        dist[s] = 0; heapq.heappush(q, (0.0, s))
    while q:
        d, i = heapq.heappop(q)
        if d > dist[i]:
            continue
        for j, w in nb[i]:
            if d + w < dist[j]:
                dist[j] = d + w; heapq.heappush(q, (d + w, j))
    return dist


near_eye = int(np.argmin(np.linalg.norm(P - E.mean(0), axis=1)))
tail = int(np.argmax(np.where(np.isfinite(d0 := geodesic([near_eye])), d0, -1)))
from_tail = geodesic([tail])
ok = np.isfinite(from_tail)
print("KYY irrallisia verteksejä", int((~ok).sum()), "/", len(P))
snout = int(np.argmax(np.where(ok, from_tail, -1)))
S = geodesic([snout])
S[~ok] = S[near_eye]
total = S.max()
S = S / total

# Keskiviiva: verteksien keskiarvo lokeroittain, silotettuna.
centre = np.zeros((BINS, 3))
ts = (np.arange(BINS) + 0.5) / BINS
for i, t in enumerate(ts):
    w = np.exp(-((S - t) / (0.75 / BINS)) ** 2)
    centre[i] = (P * w[:, None]).sum(0) / w.sum()
for _ in range(3):
    centre[1:-1] = (centre[:-2] + 2 * centre[1:-1] + centre[2:]) / 4


def sample(line, s):
    x = np.clip(s * BINS - 0.5, 0, BINS - 1)
    return np.stack([np.interp(x, np.arange(BINS), line[:, k]) for k in range(3)], 1)


def frames(line, s):
    """Kehys: T hännän suuntaan, N ylöspäin (vatsa jää alas), B sivulle."""
    h = 0.7 / BINS
    T = sample(line, s + h) - sample(line, s - h)
    T /= np.linalg.norm(T, axis=1)[:, None]
    up = np.array([0, 0, 1.0])
    N = up - (T @ up)[:, None] * T
    N /= np.maximum(1e-6, np.linalg.norm(N, axis=1))[:, None]
    return T, N, np.cross(T, N)


ALL = np.concatenate([P, E])
Sall = np.concatenate([S, np.array([S[np.argmin(np.linalg.norm(P - e, axis=1))] for e in E])])
# Silmät yhtenä kappaleena: sama matka kullekin silmälle.
side = E[:, 0] > E[:, 0].mean()
for m in (side, ~side):
    Sall[len(P):][m] = Sall[len(P):][m].mean()
# Matka korjataan kohtisuoraksi keskiviivaan nähden, muuten mutkien viistot renkaat näkyvät kuhmuina suorana ruumiina.
_len = np.linalg.norm(np.diff(centre, axis=0), axis=1).sum()
for _ in range(3):
    T0 = frames(centre, Sall)[0]
    fix = np.clip(((ALL - sample(centre, Sall)) * T0).sum(1) / _len, -0.012, 0.012) * ((Sall > 0.04) & (Sall < 0.97))
    even = np.array([(fix[i] + sum(fix[j] for j, _ in nb[i])) / (1 + len(nb[i])) for i in range(len(P))])
    fix[:len(P)] = even                                               # tasoitus: naapurit liikkuvat yhdessä
    fix[len(P):] = 0
    Sall = Sall + 0.3 * fix
T0, N0, B0 = frames(centre, Sall)
off = ALL - sample(centre, Sall)
loc = np.stack([(off * T0).sum(1), (off * N0).sum(1), (off * B0).sum(1)], 1)


def pose(line, roll=0.0):
    T, N, B = frames(line, Sall)
    a = roll * np.ones(len(Sall))
    N2 = N * np.cos(a)[:, None] + B * np.sin(a)[:, None]
    B2 = B * np.cos(a)[:, None] - N * np.sin(a)[:, None]
    return sample(line, Sall) + T * loc[:, :1] + N2 * loc[:, 1:2] + B2 * loc[:, 2:3]


seg = np.linalg.norm(np.diff(centre, axis=0), axis=1)
arc = np.concatenate([[0], np.cumsum(seg)])
scale = LENGTH / arc[-1]
# Kaulan tyvi: kuinka pitkä osa etupäästä nousee kerästä.
floor = np.percentile(centre[:, 2], 30)
neck = next(i for i in range(8, BINS) if centre[i, 2] < floor + 0.12 * (centre[:, 2].max() - floor))
print("KYY pituus", arc[-1], "kaula", neck, "/", BINS)

# lepo: kaula ja pää laskeutuvat kerän päälle
rest = centre.copy()
k = 1 - np.clip(np.arange(BINS) / neck, 0, 1) ** 2
rest[:, 2] = centre[:, 2] - k * (centre[:, 2] - floor) * 0.42
# isku: kaula suoristuu eteen (-Y) loivassa kaaressa
strike = centre.copy()
base = centre[neck]
reach = arc[neck]
for i in range(neck + 1):
    u = 1 - arc[i] / reach                                            # 0 = tyvi, 1 = kuono
    d = reach * 0.94 * (1 - arc[i] / reach)
    line = np.array([base[0] * (1 - u), base[1] - d, base[2] + math.sin(u * math.pi * 0.62) * reach * 0.17])
    blend = min(1.0, u / 0.2)
    strike[i] = (centre[i] * (1 - blend) + line * blend) if u < 0.2 else line
for _ in range(4):
    strike[1:-1] = (strike[:-2] + 2 * strike[1:-1] + strike[2:]) / 4
# kuollut: mutkitteleva viiva maassa
rad = np.array([np.sqrt((loc[:len(P)][np.abs(S - t) < 1 / BINS, 1:] ** 2).sum(1)).mean() if (np.abs(S - t) < 1 / BINS).any() else 0.05 for t in ts])
dead = np.zeros((BINS, 3))
ang = 0.75 * np.sin(arc / arc[-1] * math.pi * 4.6 + 0.4)
xy = np.array([0.0, 0.0])
for i in range(BINS):
    if i:
        step = arc[i] - arc[i - 1]
        xy = xy + step * np.array([math.cos(ang[i]), math.sin(ang[i])])
    dead[i, :2] = xy
dead[:, :2] -= dead[:, :2].mean(0)
ground = min(ALL[:, 2])
dead[:, 2] = ground + rad * 0.92

centre_xy = np.array([*(centre[neck:, :2].min(0) + centre[neck:, :2].max(0)) / 2, ground])
shapes = {"lepo": pose(rest), "isku": pose(strike), "kuollut": pose(dead, 1.1)}
basis = ALL.copy()
# Kaikki asennot pysyvät maan päällä.
place = lambda a: (np.maximum(a, [-1e9, -1e9, ground]) - centre_xy) * scale


# ---------- verkko, UV ja materiaalit ----------
bm = bmesh.new()
bv = [bm.verts.new(v) for v in place(basis)]
uv = bm.loops.layers.uv.new("UVMap")
angle = np.arctan2(loc[:, 2], loc[:, 1]) / (2 * math.pi) + 0.5        # 0,5 = selkä, 0 ja 1 = vatsa
for me, first, slot in ((body.data, 0, 0), (eyes.data, len(P), 1)):
    for p in me.polygons:
        ids = [first + v for v in p.vertices]
        try:
            f = bm.faces.new([bv[i] for i in ids])
        except ValueError:
            continue
        f.material_index = slot
        f.smooth = True
        a = [angle[i] for i in ids]
        for l, i, x in zip(f.loops, ids, a):
            l[uv].uv = (Sall[i], x + (1 if max(a) - min(a) > 0.5 and x < 0.5 else 0))
bm.normal_update()
me = bpy.data.meshes.new("kyy")
bm.to_mesh(me)
bm.free()
ob = bpy.data.objects.new("kyy", me)
bpy.context.scene.collection.objects.link(ob)
ob.shape_key_add(name="Basis")
for name, a in shapes.items():
    key = ob.shape_key_add(name=name)
    key.data.foreach_set("co", place(a).ravel())
    key.value = 0

W, H = 1024, 128
u, v = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H)
d = np.abs(v - 0.5) * 2                                               # 0 selkä, 1 vatsa
zig = np.abs(((u * 30) % 1) * 2 - 1)
mid = (v - 0.5) * 2 - (zig - 0.5) * 0.24
band = np.clip((0.135 - np.abs(mid)) / 0.03, 0, 1) * (u > 0.07) * (u < 0.93)
rng = np.random.default_rng(3)
scales = 0.86 + 0.14 * np.sin(u * W * 0.55 + np.floor(v * 40) * math.pi) * np.sin(v * 40 * math.pi) + rng.normal(0, 0.03, u.shape)
black, ash, belly = np.array([0.045, 0.04, 0.038]), np.array([0.44, 0.41, 0.36]), np.array([0.20, 0.17, 0.14])
bl = np.clip((d - 0.7) / 0.2, 0, 1)[..., None]
col = (black * (1 - bl) + belly * bl) * (1 - band[..., None]) + ash * band[..., None]
col = np.clip(col * scales[..., None], 0, 1)
img = bpy.data.images.new("kyy_kuvio", W, H)
img.pixels.foreach_set(np.concatenate([col, np.ones((H, W, 1))], 2).astype(np.float32).ravel())
img.pack()


def mat(name, colour, rough, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    if image:
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = image
        m.node_tree.links.new(n.outputs[0], b.inputs["Base Color"])
    me.materials.append(m)


mat("Kyy", (1, 1, 1), 0.42, img)
mat("KyySilma", (0.75, 0.32, 0.03), 0.15)
bpy.data.objects.remove(body)
bpy.data.objects.remove(eyes)
print("KYY kolmioita", len(me.polygons), "mitat", [round(x, 2) for x in ob.dimensions])
bpy.ops.object.select_all(action='DESELECT')
ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "animals", "kyy.glb"), export_format='GLB', use_selection=True, export_morph=True,
                          export_morph_normal=True, export_animations=False, export_image_format='WEBP', export_yup=True)

if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x, sc.render.resolution_y = 560, 420
    sc.render.film_transparent = False
    sc.display.shading.background_type = 'VIEWPORT'
    sc.display.shading.background_color = (0.45, 0.5, 0.4)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    for name in ("Basis", *shapes):
        for kb in me.shape_keys.key_blocks[1:]:
            kb.value = 1.0 if kb.name == name else 0.0
        at = Vector((0, -0.12, 0.08))
        dr = Vector((0.75, -1, 0.7)).normalized()
        cam.location = at + dr * (1.9 if name == "kuollut" else 1.35)
        cam.rotation_euler = (-dr).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PREVIEW, f"kyy_{name}.png")
        bpy.ops.render.render(write_still=True)

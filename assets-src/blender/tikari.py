"""Matkamiehen pitkä puukko eli tikari (omistajan toive 2026-12-18): rautakautinen yksiteräinen veitsi.

Puukkomainen, ei koristeellinen taisteluveitsi: suora selkä, terä kaartuu kärkeen selän linjan tuntumaan,
kiila-/skandihionta (selkä 4,5 mm), tummahko takorauta. Ei ristikkoa: rautainen helaholkki terän tyvessä,
soikea koivukahva, kolme tummaa nahkarengasta ja rautainen päätyhela. Ei tekstuureja, kolme materiaalia:
  K_Rauta  terä, hela ja päätyhela (metallic 1,0: peli hehkuttaa metalliosat iskun nostossa)
  K_Puu    koivukahva (metallic 0)
  K_Nahka  kahvan renkaat (metallic 0)

Koordinaatit (Blender, Z ylös) = kirveiden ja miekan kehys (kirveet.glb, characters.glb:n sword):
  tikari  yksi kappale, origo = nyrkin otekohta kahvan keskellä, terä -Y:hen (pelissä +Z), terän särmä +X:ään
          (kuten kirveen terä), lappeet ±Z. Kahva y = +0,075 (päätyhela) ... -0,055, hela -0,054 ... -0,064,
          terä -0,064 ... -0,300 (0,236 m), leveys tyvessä 0,028 m. Kokonaispituus 0,375 m.
Peli kloonaa solmun, nollaa sijainnin ja liittää sen käden asekiinnitykseen kuten kirveen.

Tyhjästä tiedostosta:
    blender --background --factory-startup --python assets-src/blender/tikari.py [-- <esikatselukansio>]
Vie assets/tikari.glb (polku tämän tiedoston sijainnista). Esikatselukansio antaa kuvat tikari_preview.png ja
tikari_vs_axe.png (jälkimmäinen lataa assets/kirveet.glb:n vertailuksi).
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector as V

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender"
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "assets", "tikari.glb")

# --- mitat (m) ---
Y_CAP_END = 0.075            # päätyhelan pää
Y_CAP = 0.067                # päätyhelan ja puun raja
Y_BOLSTER = -0.054           # kahvan ja helan raja
Y_BLADE = -0.064             # helan etupinta = terän näkyvä tyvi
Y_TIP = -0.300
BLADE_ROOT = -0.058          # terä alkaa helan sisältä
SPINE_X = -0.011             # selkä (särmä +X:ssä)
EDGE_X = 0.017               # särmä tyvessä: leveys 0,028
TIP_X = -0.0075              # kärki hieman selän alapuolella
SPINE_T = 0.00225            # selän puolipaksuus (4,5 mm)
BELLY_FROM = 0.40            # osuus terästä, josta särmä alkaa kaartua kärkeen
N_RING = 10                  # kahvan poikkileikkauksen kärjet


def mat(name, rgb, metal, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    return m


def loft(bm, rings, cap_start=True, cap_end=True, mi=0, smooth=True):
    """Yhdistää samankokoiset suljetut renkaat; päät tasokansilla tai yhdeksi kärjeksi (rengas, jossa 1 kärki)."""
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    faces = []
    for a, b in zip(vs, vs[1:]):
        if len(a) == 1 or len(b) == 1:
            tip, ring = (a[0], b) if len(a) == 1 else (b[0], a)
            n = len(ring)
            for k in range(n):
                f = (ring[k], ring[(k + 1) % n], tip) if len(a) != 1 else (tip, ring[(k + 1) % n], ring[k])
                faces.append(bm.faces.new(f))
            continue
        n = len(a)
        for k in range(n):
            faces.append(bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])))
    if cap_start and len(vs[0]) > 2:
        faces.append(bm.faces.new(list(reversed(vs[0]))))
    if cap_end and len(vs[-1]) > 2:
        faces.append(bm.faces.new(vs[-1]))
    for f in faces:
        f.material_index = mi
        f.smooth = smooth
    return faces


def oval(y, rx, rz, cx=0.0, n=N_RING):
    return [V((cx + rx * math.cos(2 * math.pi * k / n), y, rz * math.sin(2 * math.pi * k / n))) for k in range(n)]


def blade_section(t):
    """Terän poikkileikkaus kohdassa t (0 tyvi, 1 kärki): selkä ±z, hiontaraja ±z, särmä."""
    xs = SPINE_X if t < 0.8 else SPINE_X + (TIP_X - SPINE_X) * ((t - 0.8) / 0.2) ** 1.6
    w0 = EDGE_X - SPINE_X
    w_straight = w0 * (1.0 - 0.1 * min(t, BELLY_FROM) / BELLY_FROM)     # loiva kapeneminen ennen vatsaa
    if t <= BELLY_FROM:
        xe = SPINE_X + w_straight
    else:
        s = (t - BELLY_FROM) / (1.0 - BELLY_FROM)
        x0 = SPINE_X + w0 * 0.9
        xe = TIP_X + (x0 - TIP_X) * max(0.0, 1.0 - s * s) ** 0.7       # vatsa kaartuu kärkeen
    h = SPINE_T * (1.0 - 0.55 * t ** 1.4)
    xg = xe - 0.42 * (xe - xs)                                        # skandihionnan raja
    hg = h * 0.88
    return [V((xs, 0, h)), V((xg, 0, hg)), V((xe, 0, 0)), V((xg, 0, -hg)), V((xs, 0, -h))]


def build():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    mats = [mat("K_Rauta", (0.33, 0.32, 0.31), 1.0, 0.45),
            mat("K_Puu", (0.40, 0.25, 0.12), 0.0, 0.75),
            mat("K_Nahka", (0.16, 0.10, 0.07), 0.0, 0.8)]
    bm = bmesh.new()

    # --- terä: tyvi helan sisällä, ellipsikaari kärkeen, kärki yhdeksi kärjeksi
    ts = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.78, 0.85, 0.9, 0.94, 0.97]
    rings = []
    for i, t in enumerate(ts):
        y = Y_BLADE + (Y_TIP - Y_BLADE) * t
        if i == 0:
            y = BLADE_ROOT
        rings.append([p + V((0, y, 0)) for p in blade_section(t)])
    rings.append([V((TIP_X, Y_TIP, 0))])
    loft(bm, rings, cap_start=True, cap_end=False, mi=0, smooth=False)

    # --- helaholkki: soikea, viistetyt päät, keskitetty terän leveydelle
    cx = (SPINE_X + EDGE_X) / 2 - 0.001
    bol = [(Y_BOLSTER + 0.0015, 0.0128, 0.0084), (Y_BOLSTER, 0.0140, 0.0092), (Y_BLADE + 0.0015, 0.0148, 0.0090),
           (Y_BLADE, 0.0138, 0.0078)]
    loft(bm, [oval(y, rx, rz, cx * (1 if y < Y_BOLSTER + 0.001 else 0.5), n=12) for y, rx, rz in bol], mi=0)

    # --- kahva: soikea koivu, paisuu keskeltä ja perästä, kolme nahkarengasta
    prof = [(Y_BOLSTER + 0.001, 0.0118, 0.0094), (-0.035, 0.0128, 0.0103), (-0.005, 0.0136, 0.0110),
            (0.030, 0.0130, 0.0106), (0.055, 0.0137, 0.0112), (Y_CAP, 0.0133, 0.0109)]

    def r_at(y):
        for (y0, a0, b0), (y1, a1, b1) in zip(prof, prof[1:]):
            if y <= y1:
                f = (y - y0) / (y1 - y0)
                return a0 + (a1 - a0) * f, b0 + (b1 - b0) * f
        return prof[-1][1], prof[-1][2]

    bands = [(-0.050, -0.044), (-0.041, -0.037), (0.058, Y_CAP)]       # nahkarenkaat (y alku, loppu)
    cuts = sorted({p[0] for p in prof} | {b for band in bands for b in band})
    segs = []                                                          # (y0, y1, materiaali)
    for a, b in zip(cuts, cuts[1:]):
        mid = (a + b) / 2
        segs.append((a, b, 2 if any(b0 <= mid <= b1 for b0, b1 in bands) else 1))
    for a, b, mi in segs:
        ra, rb = r_at(a), r_at(b)
        loft(bm, [oval(a, *ra), oval(b, *rb)],                       # renkaat tasan puun kanssa
             cap_start=False, cap_end=False, mi=mi)
    # kahvan tyvi helan sisällä kiinni (piilossa) ja päätyhela
    loft(bm, [oval(Y_BOLSTER + 0.001, *r_at(Y_BOLSTER + 0.001))], cap_start=True, cap_end=False, mi=1)
    cap = [(Y_CAP - 0.001, 0.0136, 0.0112), (Y_CAP + 0.002, 0.0139, 0.0114), (0.072, 0.0128, 0.0104),
           (Y_CAP_END, 0.0095, 0.0076)]
    loft(bm, [oval(y, rx, rz) for y, rx, rz in cap], cap_start=False, cap_end=True, mi=0)
    # päätyhelan kupera pää: yksi kärki keskelle
    loft(bm, [oval(Y_CAP_END, 0.0095, 0.0076), [V((0, Y_CAP_END + 0.0022, 0))]], cap_start=False, cap_end=False, mi=0)

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("tikari")
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    me.set_sharp_from_angle(angle=math.radians(35))
    ob = bpy.data.objects.new("tikari", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def export(ob, path=OUT):
    for o in bpy.data.objects:
        o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
                              export_yup=True, export_skins=False, export_animations=False,
                              export_cameras=False, export_lights=False)
    return os.path.getsize(path)


# --- esikatselu ---
def _setup_render(sc, w, h):
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.film_transparent = False
    if sc.world is None:
        sc.world = bpy.data.worlds.new("W")
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.55, 0.58, 0.62, 1)
    bg.inputs[1].default_value = 1.0
    sc.view_settings.view_transform = 'Standard'
    if not bpy.data.objects.get("PV_Sun"):
        sun = bpy.data.objects.new("PV_Sun", bpy.data.lights.new("PV_Sun", 'SUN'))
        sun.data.energy = 3.5
        sun.rotation_euler = (math.radians(40), math.radians(15), math.radians(30))
        sc.collection.objects.link(sun)
        fill = bpy.data.objects.new("PV_Fill", bpy.data.lights.new("PV_Fill", 'SUN'))
        fill.data.energy = 1.2
        fill.rotation_euler = (math.radians(-60), 0, math.radians(200))
        sc.collection.objects.link(fill)
    cam = bpy.data.objects.get("PV_Cam")
    if not cam:
        cam = bpy.data.objects.new("PV_Cam", bpy.data.cameras.new("PV_Cam"))
        sc.collection.objects.link(cam)
    sc.camera = cam
    return cam


def _look(cam, loc, at, ortho=None):
    cam.location = loc
    cam.rotation_euler = (V(at) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    if ortho:
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = ortho
    else:
        cam.data.type = 'PERSP'
        cam.data.lens = 50


def _render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def _stitch(paths, out):
    imgs = [bpy.data.images.load(p) for p in paths]
    w = sum(i.size[0] for i in imgs)
    h = max(i.size[1] for i in imgs)
    res = bpy.data.images.new("stitch", w, h)
    px = [0.0] * (w * h * 4)
    x0 = 0
    for im in imgs:
        iw, ih = im.size
        src = list(im.pixels)
        for y in range(ih):
            px[(y * w + x0) * 4:(y * w + x0 + iw) * 4] = src[y * iw * 4:(y + 1) * iw * 4]
        x0 += iw
    res.pixels = px
    res.filepath_raw = out
    res.file_format = 'PNG'
    res.save()
    for p in paths:
        os.remove(p)


def previews(ob, pdir):
    sc = bpy.context.scene
    cam = _setup_render(sc, 1100, 600)
    # 1) sivukuva (lape kohti kameraa, terä vaakaan) ja 3/4-kuva
    _look(cam, (0.003, -0.112, 0.6), (0.003, -0.112, 0.0), ortho=0.42)
    cam.rotation_euler = (0, 0, math.pi / 2)                          # kahva oikealla, särmä alas
    a = os.path.join(pdir, "_t_side.png"); _render(a)
    sc.render.resolution_x = 800
    _look(cam, (0.45, 0.22, 0.40), (0.0, -0.112, 0.0), ortho=0.34)
    b = os.path.join(pdir, "_t_34.png"); _render(b)
    _stitch([a, b], os.path.join(pdir, "tikari_preview.png"))
    # 2) samaan kehykseen kirves_parta (molemmat origossa, siirretty vain X:ssä vierekkäin)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "assets", "kirveet.glb"))
    for o in set(bpy.data.objects) - before:
        if o.name.startswith("kirves_parta"):
            o.location = (0.25, 0, 0)
        else:
            bpy.data.objects.remove(o, do_unlink=True)
    # origon merkki: pieni pallo kummankin origoon
    for x in (0.0, 0.25):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.006, location=(x, 0, 0.03))
    sc.render.resolution_x, sc.render.resolution_y = 900, 1100
    _look(cam, (0.13, -0.27, 1.0), (0.13, -0.27, 0.0), ortho=0.85)
    _render(os.path.join(pdir, "tikari_vs_axe.png"))


if __name__ == "__main__":
    ob = build()
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    size = export(ob)
    print("TIKARI tris", tris, "glb bytes", size, "->", OUT)
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if argv:
        previews(ob, argv[0])
        print("TIKARI previews ->", argv[0])

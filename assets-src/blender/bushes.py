"""Pensaat harjulle ja metsiin: lehtipensas ja katajikko, kaksi muunnelmaa kummastakin. Vie assets/bushes.glb.

Rakenne on sama kuin pelin puilla (trees.py): oikeat varret ja lehvästö alfaleikatuista oksakorteista, joiden normaalit
osoittavat latvuksesta ulospäin. Oksakortit mallinnetaan tässä lehti ja neulanen kerrallaan ja renderöidään atlakseen.

Solmut (Z ylös, origo tyvellä maan tasolla; alin lehvästö ulottuu hieman maan alle rinteitä varten):
  pensas_a   898 kolmiota, korkeus 2,0 m, leveys noin 3 m      pensas_b   614, korkeus 1,5 m, leveys noin 2,4 m
  kataja_a   1 322, korkeus 2,35 m, leveys noin 2,2 m          kataja_b   820, korkeus 1,45 m, leveys noin 2 m
  <nimi>_lod1   24 kolmiota: kolme kuvakorttia 60 asteen välein, sama nimeämistapa kuin forest_lod.glb:ssä
Materiaalit: M_BushBark, M_BushFoliage (atlas 1024) ja M_BushFoliageFar (atlas 1024). Kaukomateriaalin nimessä ei ole sanaa
FoliageLOD, koska peli tummentaisi sen puille viritetyllä kertoimella (LOD_TINT).

Aja taustalla tyhjässä tiedostossa:
    blender --background --factory-startup --python assets-src/blender/bushes.py
Ympäristö: KALEVALA_ASSETS_OUT vaihtaa vientikansion, KALEVALA_PREVIEW=<kansio> renderöi tarkistuskuvat ja
KALEVALA_TEXDIR välikuvien kansion.
"""
import bpy, bmesh, os, math, random, json, struct, tempfile
import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(REPO, "assets"))
PREVIEW = os.environ.get("KALEVALA_PREVIEW")
TMP = os.environ.get("KALEVALA_TEXDIR") or tempfile.mkdtemp(prefix="bushes_")
for _f in ("cards.py", "sprigs.py", "trees.py"):
    exec(open(os.path.join(HERE, _f), encoding="utf-8").read())
_src = open(os.path.join(HERE, "forest_lod.py"), encoding="utf-8").read()
LOD = {"__file__": os.path.join(HERE, "forest_lod.py"), "__name__": "forest_lod"}
exec(_src[:_src.rindex(chr(10) + "run()")], LOD)                   # kaukokorttien kuvausfunktiot ilman ajoa, omaan nimiavaruuteen
CARDS = TEXDIR = TMP
CELL = 512


# ---------- oksat korttien lähteeksi ----------
def leafy_twig(name, seed, col):
    """Lehtevä oksa: tyvi (0,0,0), kasvaa ylös noin 0,65 m ja haarautuu viuhkaksi."""
    s = Sprig(name, seed)
    rng = s.rng
    greens = [(0.20, 0.34, 0.05), (0.26, 0.42, 0.06), (0.32, 0.47, 0.08), (0.23, 0.38, 0.07), (0.38, 0.50, 0.10)]
    yellow, stem = (0.72, 0.58, 0.08), (0.17, 0.12, 0.06)

    def shoot(p, d, length, depth):
        pts, n = [p.copy()], max(4, int(length / 0.028))
        sg = rng.choice((-1, 1))
        tone = rng.uniform(0.68, 1.15)                      # verso kerrallaan: rakenne erottuu kauempaakin
        for i in range(n):
            d = (d + V((rng.uniform(-0.13, 0.13), rng.uniform(-0.08, 0.08), 0.03))).normalized()
            p = p + d * (length / n)
            pts.append(p.copy())
            sg = -sg
            for side in ((sg,) if rng.random() < 0.35 else (-1, 1)):
                perp = V((d.z, 0, -d.x)) * side
                ld = (d * rng.uniform(0.25, 0.8) + perp * rng.uniform(0.6, 1.0) + V((0, rng.uniform(-0.5, 0.5), -0.12))).normalized()
                L = rng.uniform(0.040, 0.066) * (0.75 + 0.25 * (1 - i / n))
                c = mix(rng.choice(greens), yellow, rng.uniform(0.3, 0.9)) if rng.random() < 0.11 else rng.choice(greens)
                c = tuple(x * tone for x in c)
                s.leaf(p + ld * 0.006, ld, L, L * rng.uniform(0.58, 0.72), c, facing=V((rng.uniform(-0.7, 0.7), -1, rng.uniform(-0.2, 0.9))))
            if depth and 0 < i < n - 1 and rng.random() < 0.42:
                side = rng.choice((-1, 1))
                sd = (d + V((d.z, 0, -d.x)) * side * rng.uniform(0.55, 1.0) + V((0, rng.uniform(-0.3, 0.3), 0))).normalized()
                shoot(p.copy(), sd, length * rng.uniform(0.40, 0.62) * (1 - 0.4 * i / n), depth - 1)
        s.leaf(p, d, 0.05, 0.03, rng.choice(greens))
        s.tube(pts, 0.0038 if depth > 1 else 0.0022, 0.001, stem, 3)

    for k in range(3):
        shoot(V((0, 0, 0)), V((-0.55 + 0.55 * k + rng.uniform(-0.12, 0.12), 0, 1)).normalized(), rng.uniform(0.5, 0.64), 2)
    return s.finish(col)


def depth_droop(depth):
    return 1.0 if depth > 1 else 1.6


def juniper_spray(name, seed, col):
    """Katajan oksa: tyvi (0,0,0), pystyhkö verso ja tiheät piikkiset sivuversot, kärki hieman nuokkuva."""
    s = Sprig(name, seed)
    rng = s.rng
    old = [(0.24, 0.34, 0.11), (0.28, 0.38, 0.12), (0.21, 0.32, 0.13)]
    new = [(0.46, 0.57, 0.18), (0.54, 0.62, 0.21), (0.42, 0.53, 0.20)]
    stem = (0.20, 0.12, 0.06)

    def twig(p, d, length, depth, age):
        pts, n = [p.copy()], max(5, int(length / 0.0065))
        tone = rng.uniform(0.60, 1.20)
        for i in range(n):
            t = i / n
            d = (d + V((rng.uniform(-0.05, 0.05), rng.uniform(-0.04, 0.04), 0.012 - 0.05 * t * t * depth_droop(depth)))).normalized()
            p = p + d * (length / n)
            pts.append(p.copy())
            perp = V((d.z, 0, -d.x))
            for k in range(5):                              # neulaskiehkurat
                a = rng.uniform(0, 2 * math.pi)
                nd = (d * rng.uniform(0.55, 1.0) + perp * math.cos(a) + V((0, math.sin(a), 0))).normalized()
                L = rng.uniform(0.019, 0.031) * (1.1 - 0.3 * t)
                c = mix(rng.choice(old), rng.choice(new), min(1.0, max(0.0, t * 1.2 - 0.25 + age)))
                c = tuple(x * tone * rng.uniform(0.7, 1.2) for x in c)
                s.leaf(p, nd, L, 0.0043, c, shape="needle", facing=V((rng.uniform(-0.6, 0.6), -1, rng.uniform(-0.4, 0.6))))
            if depth and i > 2 and t < 0.9 and rng.random() < (0.21 if depth > 1 else 0.12):
                side = rng.choice((-1, 1))
                sd = (d + perp * side * rng.uniform(0.5, 0.95) + V((0, rng.uniform(-0.35, 0.35), 0.05))).normalized()
                twig(p.copy(), sd, length * rng.uniform(0.34, 0.62) * (1.05 - 0.6 * t), depth - 1, age + 0.12)
        s.tube(pts, 0.004 if depth > 1 else 0.0018, 0.0008, stem, 3)

    twig(V((0, 0, 0)), V((rng.uniform(-0.08, 0.08), 0, 1)).normalized(), 0.60, 2, 0.0)
    for side in (-1, 1):
        twig(V((0, 0, 0.02)), V((side * rng.uniform(0.35, 0.55), 0, 1)).normalized(), rng.uniform(0.34, 0.44), 1, 0.05)
    return s.finish(col)


CELLS4 = {"lehti1": (leafy_twig, 3, 0, 0), "lehti2": (leafy_twig, 8, 1, 0), "kataja1": (juniper_spray, 5, 0, 1), "kataja2": (juniper_spray, 14, 1, 1)}


def make_atlas():
    col = get_col("SRC_OKSAT")
    atlas, meta = np.zeros((CELL * 2, CELL * 2, 4), dtype=np.float32), {}
    for i, (key, (fn, seed, cx, cy)) in enumerate(CELLS4.items()):
        ob = fn("oksa_" + key, seed, col)
        ob.location = (3 * i, 30, 0)
        bpy.context.view_layer.update()
        r = render_card([ob.name], "cell_" + key, "side", CELL, CELL)
        px = load_px(r["path"])
        px[..., :3] = np.clip(px[..., :3] * 1.12, 0, 1)
        atlas[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL] = px
        e = 2 / (CELL * 2)
        bb = [Vector(c) for c in ob.bound_box]              # oksan tyven paikka solussa (0..1)
        bx = 0.5 - (min(c.x for c in bb) + max(c.x for c in bb)) / 2 / r["world_w"]
        bz = 0.5 - (min(c.z for c in bb) + max(c.z for c in bb)) / 2 / r["world_w"]
        meta[key] = {"uv": (cx / 2 + e, cy / 2 + e, (cx + 1) / 2 - e, (cy + 1) / 2 - e), "size": r["world_w"], "base": (bx, bz)}
        print("SOLU", key, r["world_w"], "peitto", round(float((px[..., 3] > 0.42).mean()), 2))
        ob.hide_render = True
    atlas = dilate_rgba(atlas, 24)
    im = save_px(atlas, os.path.join(TMP, "bush_atlas.png"), "bush_atlas")
    im.pack()
    return im, meta


def get_col(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


# ---------- materiaalit ----------
def mask_material(name, im, vcol):
    """Alfaleikattu kaksipuolinen lehvästö (glTF MASK). Nimessä Foliage, joten pelin prepareMaterials tunnistaa sen."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.8
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = im
    if vcol:
        vc = nt.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Col"
        mul = nt.nodes.new("ShaderNodeMix")
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs[0].default_value = 1.0
        nt.links.new(tex.outputs["Color"], mul.inputs[6])
        nt.links.new(vc.outputs["Color"], mul.inputs[7])
        nt.links.new(mul.outputs[2], bsdf.inputs["Base Color"])
    else:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    rnd = nt.nodes.new("ShaderNodeMath")
    rnd.operation = 'ROUND'
    nt.links.new(tex.outputs["Alpha"], rnd.inputs[0])
    nt.links.new(rnd.outputs[0], bsdf.inputs["Alpha"])
    m.use_backface_culling = False
    return m


def bark_px(w=64, h=128):
    """Hento, pitkittäin säikeinen kuori; väri tulee verteksiväreistä."""
    rs = np.random.RandomState(4)
    x = np.convolve(np.tile(rs.uniform(-1, 1, w), 3), np.ones(3) / 3, "same")[w:2 * w]
    y = np.convolve(np.tile(rs.uniform(-1, 1, h), 3), np.ones(9) / 9, "same")[h:2 * h]
    v = 0.80 + 0.16 * x[None, :] + 0.10 * y[:, None] + rs.uniform(-0.04, 0.04, (h, w))
    return np.repeat(np.clip(v, 0, 1)[..., None], 3, -1).astype(np.float32)


# ---------- pensaat ----------
def twig_card(b, key, p, d, hint, size, **kw):
    """Oksakortti niin, että oksan tyvi osuu pisteeseen p."""
    c = A[key]
    d = d.normalized()
    side = d.cross(hint).normalized()
    L = c["size"] * size
    b.card(p - d * (c["base"][1] * L) + side * ((0.5 - c["base"][0]) * L), d, hint, L, L, c["uv"], **kw)


def hint_for(rng, d, out):
    """Kortin normaali: enimmäkseen ulospäin (leveä puoli katsojaan), osa vinossa syvyyden vuoksi."""
    n = out + V((rng.uniform(-0.55, 0.55), rng.uniform(-0.55, 0.55), rng.uniform(-0.3, 0.3)))
    n = n - d * n.dot(d)
    return n.normalized() if n.length > 1e-3 else d.orthogonal().normalized()


def stem(b, p, d, length, r0, color, bend, segs=4, sides=4):
    pts = [p.copy()]
    for i in range(segs):
        d = (d + bend + V((b.rng.uniform(-0.12, 0.12), b.rng.uniform(-0.12, 0.12), 0))).normalized()
        p = p + d * (length / segs)
        pts.append(p.copy())
    b.tube(pts, [r0 * (1 - 0.8 * i / segs) for i in range(segs + 1)], sides, "bark", vtile=0.4, color=color)
    return pts


def build_leafy(name, seed, col, rad, h, shell_n, low_n, inner_n, stems):
    """Leveä lehtipensas: varret viuhkana maasta, lehvästö kuprulla maahan asti."""
    b = Builder(name, seed, ["bark", "foliage"])
    rng = b.rng
    ctr = V((0, 0, h * 0.30))
    lumps = [(V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.0, 1.0))).normalized(), rng.uniform(-0.16, 0.22)) for _ in range(9)]
    def radius(u):                                          # epätasainen kupu
        k = 1.0 + sum(a * max(0.0, u.dot(c)) ** 6 for c, a in lumps)
        return V((u.x * rad * k, u.y * rad * 0.86 * k, u.z * (h - ctr.z) * k if u.z > 0 else u.z * ctr.z))
    for i in range(stems):
        a = i * 2.4 + rng.uniform(-0.3, 0.3)
        lean = 0.15 + 0.85 * (i + 0.5) / stems
        out = V((math.cos(a), math.sin(a), 0))
        d = (out * lean * 0.75 + UP).normalized()
        stem(b, V((out.x * 0.16 * lean, out.y * 0.16 * lean, -0.08)), d, h * rng.uniform(0.55, 0.75), rng.uniform(0.012, 0.018),
             (0.20, 0.14, 0.085), out * 0.08 * lean, segs=3, sides=3)                  # näkyvät vain tyvestä ja aukoista
    total = shell_n + low_n
    for i in range(total + inner_n):
        inner, low = i >= total, shell_n <= i < total
        z = rng.uniform(-0.9, -0.1) if low else rng.uniform(-0.2, 0.75) if inner else 1 - (i + 0.5) / shell_n * 1.05
        a = i * 2.39996 + rng.uniform(-0.25, 0.25)
        q = math.sqrt(max(0.0, 1 - min(1, abs(z)) ** 2))
        if low:
            q = max(q, 0.75)
        u = V((q * math.cos(a), q * math.sin(a), z))
        out = V((math.cos(a), math.sin(a), 0))
        e = radius(u)
        s = rng.uniform(0.48, 0.66) if not inner else rng.uniform(0.8, 1.0)
        # kortti nousee pintaa pitkin ja sen leveä puoli on ulospäin; joka kolmas törröttää ulos siluetiksi
        stick = not inner and not low and rng.random() < 0.16
        t = V((rng.uniform(-0.38, 0.38), rng.uniform(-0.38, 0.38), 0))
        d = ((u * 0.9 + UP * 0.45 + t) if stick else (UP * (1.0 - 0.55 * max(0.0, z)) + out * (0.30 + 0.55 * max(0.0, z)) + t)).normalized()
        p = ctr + e * (0.55 if inner else 0.97) - d * (s * (0.52 if stick else 0.40))
        p.z = max(p.z, -0.02)
        k = (0.42 if inner else 1.0) * (0.62 + 0.38 * smooth01(p.z / (h * 0.55)))
        face = (out * (1.0 - 0.6 * max(0.0, z)) + UP * (0.15 + 0.6 * max(0.0, z)))
        twig_card(b, rng.choice(("lehti1", "lehti2")), p, d, hint_for(rng, d, face), s, segs=2, tint=k * rng.uniform(0.84, 1.08), shade_root=0.62,
                  bend=lambda q, o=out, s=s: (o * 0.16 - UP * 0.05) * (q * q * s), center=V((0, 0, h * 0.12)))
    return b.finish(col)


def smooth01(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def build_juniper(name, seed, col, heights, spread, lean):
    """Katajikko: useita eri korkuisia pystyjä latvuksia samasta juuresta, tyvessä näkyvät punaruskeat varret."""
    b = Builder(name, seed, ["bark", "foliage"])
    rng = b.rng
    for i, h in enumerate(heights):
        a = i * 2.4 + rng.uniform(-0.4, 0.4)
        out = V((math.cos(a), math.sin(a), 0))
        r = 0.0 if i == 0 else spread * rng.uniform(0.55, 1.0)
        base = V((out.x * r * 0.45, out.y * r * 0.45, -0.08))
        d = (UP + out * (0.04 if i == 0 else lean * rng.uniform(0.6, 1.1))).normalized()
        pts = stem(b, base, d, h + 0.02, 0.011 + 0.006 * h, (0.24, 0.15, 0.10), UP * 0.10, 5, 3)
        if h > 1.2:                                         # toinen runko samasta tyvestä
            stem(b, base + V((0.05, 0.03, 0)), (d + V((rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), 0))).normalized(), h * 0.6, 0.014, (0.26, 0.17, 0.11), UP * 0.08, 3, 3)
        n = int(14 + 17 * h)
        width = 0.22 + 0.10 * h
        for j in range(n):
            t = (j + rng.uniform(0.1, 0.9)) / n
            z = 0.03 + 0.90 * h * t
            c = at_height(pts, z)
            an = j * 2.39996 + rng.uniform(-0.5, 0.5)
            o = V((math.cos(an), math.sin(an), 0))
            w = width * (0.55 + 0.45 * math.sin(min(1.0, t * 2.2) * math.pi / 2)) * (1 - 0.75 * t ** 1.6)
            s = (0.90 - 0.30 * t) * rng.uniform(0.7, 1.15)
            dd = (o * rng.uniform(0.45, 1.0) * (1 - 0.5 * t) + UP * rng.uniform(0.45, 1.0)).normalized()
            p = c + o * w * rng.uniform(0.0, 0.5)
            k = 0.70 + 0.30 * smooth01(t * 2.0)
            twig_card(b, rng.choice(("kataja1", "kataja2")), p, dd, hint_for(rng, dd, o), s, segs=2, tint=k * rng.uniform(0.85, 1.08), shade_root=0.62,
                      bend=lambda q, o=o, s=s: (o * 0.07 - UP * 0.13) * (q * q * s), center=V((c.x, c.y, c.z - 0.25)))
        for j in range(int(3 + 3.5 * h)):                   # pystyt sisäoksat peittävät rungon
            c = at_height(pts, 0.02 + h * 0.80 * (j + rng.random() * 0.6) / int(3 + 3.5 * h))
            an = j * 1.9 + rng.uniform(-0.4, 0.4)
            o = V((math.cos(an), math.sin(an), 0))
            dd = (UP + V((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 0))).normalized()
            twig_card(b, rng.choice(("kataja1", "kataja2")), c + o * 0.05 - UP * 0.04, dd, o, rng.uniform(0.75, 1.0), segs=1, tint=rng.uniform(0.6, 0.85), shade_root=0.75, center=c - o * 0.2)
        for j in range(3):                                  # latva
            o = V((math.cos(j * 1.05), math.sin(j * 1.05), 0))
            twig_card(b, "kataja1", pts[-1] - UP * 0.30, (UP + V((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0))).normalized(), o, 0.62 + 0.1 * rng.random(),
                      segs=2, tint=1.05, shade_root=0.7, center=pts[-1] - UP * 0.4)
    return b.finish(col)


# ---------- kaukoversiot ----------
LOD_PX, VIEWS3 = 256, 3


def build_lods(objs, col):
    """<nimi>_lod1: kolme pystykorttia 60 asteen välein, kuvina pensas itse samasta suunnasta (valaisematon kuten puilla)."""
    W, H = LOD_PX * VIEWS3, LOD_PX * len(objs)
    W = 1024
    atlas = np.zeros((H, W, 4), dtype=np.float32)
    LOD["setup_render"](LOD_PX, LOD_PX)
    cam = LOD["ortho_camera"]()
    plans = {}
    for r, ob in enumerate(objs):
        for o in bpy.data.objects:
            o.hide_render = o is not ob
        saved = LOD["swap_bake"](ob)
        co = [v.co for v in ob.data.vertices]
        z1 = max(c.z for c in co)
        S = 1.04 * max(z1, 2 * max(math.hypot(c.x, c.y) for c in co) * 0.98)
        cam.data.ortho_scale = S
        cards = []
        for k in range(VIEWS3):
            a = k * math.pi / VIEWS3
            right = LOD["aim"](cam, V((-math.sin(a), math.cos(a), 0)), V((ob.location.x, ob.location.y, S / 2 - 0.02)), 20)
            px = LOD["render_to"](os.path.join(TMP, "lod_%s_%d.png" % (ob.name, k)))
            atlas[r * LOD_PX:(r + 1) * LOD_PX, k * LOD_PX:(k + 1) * LOD_PX] = px
            e = 1.0
            cards.append((right.copy(), ((k * LOD_PX + e) / W, (r * LOD_PX + e) / H, ((k + 1) * LOD_PX - e) / W, ((r + 1) * LOD_PX - e) / H)))
        LOD["restore"](ob, saved)
        plans[ob.name] = (S, cards, min(1.0, (z1 + 0.04) / S))
    bpy.data.objects.remove(cam, do_unlink=True)
    atlas = LOD["bleed"](atlas)
    im = save_px(atlas, os.path.join(TMP, "bush_lod_atlas.png"), "bush_lod_atlas")
    im.pack()
    mat = mask_material("M_BushFoliageFar", im, False)
    out = []
    for name, (S, cards, top) in plans.items():
        bm = bmesh.new()
        uvl = bm.loops.layers.uv.new("UVMap")
        nrm = {}
        for right, (u0, v0, u1, v1) in cards:
            g = []
            for i in range(3):
                line = []
                for j in range(3):
                    x, z = (j / 2 - 0.5) * S, i / 2 * S * top - 0.02
                    v = bm.verts.new(right * x + UP * z)
                    nrm[v] = (right * (j - 1) * 0.8 + UP * 0.6).normalized()
                    line.append((v, (u0 + (u1 - u0) * j / 2, v0 + (v1 - v0) * i / 2 * top)))
                g.append(line)
            for i in range(2):
                for j in range(2):
                    q = [g[i][j], g[i][j + 1], g[i + 1][j + 1], g[i + 1][j]]
                    f = bm.faces.new([a for a, _ in q])
                    f.smooth = True
                    for l, (_, uv) in zip(f.loops, q):
                        l[uvl].uv = uv
        bm.verts.index_update()
        ns = {v.index: n for v, n in nrm.items()}
        me = bpy.data.meshes.new(name + "_lod1")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat)
        me.normals_split_custom_set_from_vertices([tuple(ns[i]) for i in range(len(me.vertices))])
        o = bpy.data.objects.new(me.name, me)
        col.objects.link(o)
        out.append(o)
    return out


# ---------- kuvat ----------
def shot(objs, path, target, dist, yaw=0.0, pitch=0.12, w=900, h=700, lens=50):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.film_transparent = False
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.view_settings.view_transform = 'Standard'
    bg = sc.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.62, 0.70, 0.78, 1), 0.7
    for o in bpy.data.objects:
        o.hide_render = o not in objs
    sun = bpy.data.objects.get("_sun") or bpy.data.objects.new("_sun", bpy.data.lights.new("_sun", 'SUN'))
    if not sun.users_collection:
        sc.collection.objects.link(sun)
    sun.data.energy, sun.hide_render = 3.2, False
    sun.rotation_euler = (math.radians(48), 0, math.radians(35))
    cd = bpy.data.cameras.new("_cam")
    cd.lens = lens
    cam = bpy.data.objects.new("_cam", cd)
    sc.collection.objects.link(cam)
    d = V((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    cam.location = V(target) + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)


def flat(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs[0].default_value = (*color, 1)
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    return m


def one_normal(m):
    """Peli valaisee kortin molemmat puolet samalla normaalilla; Blender kääntäisi takapuolen."""
    nt = m.node_tree
    geo, neg, mixn = nt.nodes.new("ShaderNodeNewGeometry"), nt.nodes.new("ShaderNodeVectorMath"), nt.nodes.new("ShaderNodeMix")
    neg.operation = 'SCALE'
    neg.inputs["Scale"].default_value = -1.0
    mixn.data_type = 'VECTOR'
    nt.links.new(geo.outputs["Normal"], neg.inputs[0])
    nt.links.new(geo.outputs["Backfacing"], mixn.inputs[0])
    nt.links.new(geo.outputs["Normal"], mixn.inputs[4])
    nt.links.new(neg.outputs[0], mixn.inputs[5])
    nt.links.new(mixn.outputs[1], nt.nodes["Principled BSDF"].inputs["Normal"])


def previews(full, lods):
    sc = bpy.context.scene
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, "assets", "forest.glb"))
    forest = {o.name.split(".")[0]: o for o in set(bpy.data.objects) - before}
    for m in bpy.data.materials:
        if "Foliage" in m.name and m.node_tree and "Principled BSDF" in m.node_tree.nodes:
            one_normal(m)
    bpy.ops.mesh.primitive_plane_add(size=80)
    ground = bpy.context.object
    ground.data.materials.append(flat("_g", (0.10, 0.12, 0.05)))
    bpy.ops.mesh.primitive_cylinder_add(radius=0.16, depth=1.7, location=(0, 0, 0.85))
    man = bpy.context.object
    man.data.materials.append(flat("_m", (0.45, 0.30, 0.2)))
    for i, o in enumerate(full):
        o.location = (0, 0, 0)
        for k, y in enumerate((0.0, 1.9)):
            shot([o, ground], os.path.join(PREVIEW, "%s_%d.png" % (o.name, k)), (0, 0, 0.85), 5.6, yaw=y)
    for i, o in enumerate(full):
        o.location = (-4.2 + 2.9 * i, 0, 0)
    man.location.x = -6.2
    shot(full + [man, ground], os.path.join(PREVIEW, "rivi.png"), (0, 0, 0.9), 13, w=1500, h=560, lens=42)
    old = []
    for key, x, y, k in (("birch_a", -3.6, 0, .2), ("birch_b", -2.9, .5, .24), ("birch_a", -2.5, -.4, .16), ("birch_b", -3.3, .9, .18), ("spruce_young", 0.4, 0, .3), ("spruce_young", 2.2, .3, .24)):
        c = forest[key].copy()
        sc.collection.objects.link(c)
        c.parent, c.location, c.scale = None, (x, y, 0), (k, k, k)
        old.append(c)
    shot(old + [man, ground], os.path.join(PREVIEW, "rivi_vanha.png"), (0, 0, 0.9), 13, w=1500, h=560, lens=42)
    for o, l in zip(full, lods):
        l.location = o.location
    shot(lods + [man, ground], os.path.join(PREVIEW, "rivi_lod.png"), (0, 0, 0.9), 13, w=1500, h=560, lens=42)
    for o in old:
        bpy.data.objects.remove(o, do_unlink=True)
    esker_scene(full, lods, forest, ground)


def esker_scene(full, lods, forest, ground):
    """Harjun tunnelma: sama paikka nykyisillä taimilla ja pensailla, hirvi mittakaavana. Lisäksi vaihto kaukoversioon."""
    sc = bpy.context.scene
    rng = random.Random(12)
    ground.data.materials[0] = flat("_sora", (0.17, 0.15, 0.085))
    src = {o.name: o for o in full + lods}
    src.update(forest)
    def put(key, x, y, k=1.0, rz=None):
        c = src[key].copy()
        sc.collection.objects.link(c)
        c.parent, c.rotation_mode = None, 'XYZ'
        c.location, c.scale, c.rotation_euler = (x, y, 0), (k, k, k), (0, 0, rng.uniform(0, 6.28) if rz is None else rz)
        return c
    base = [ground]
    for _ in range(16):
        x, y = rng.uniform(-15, 15), rng.uniform(6, 34)
        base.append(put(rng.choice(("pine_a", "pine_b", "pine_c", "birch_a")), x, y, rng.uniform(0.85, 1.1)))
    for _ in range(330):
        x, y = rng.uniform(-9, 9), rng.uniform(-6, 12)
        base.append(put(rng.choice(("heather_patch", "lingon_patch", "lingon_patch", "bilberry_patch")), x, y, rng.uniform(0.8, 1.3)))
    for x, y, k in ((-1.2, 1.0, .45), (4.6, 2.6, .7), (-5.2, 4.5, .8)):
        base.append(put("rock_%d" % rng.randint(1, 6), x, y, k))
    pre = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, "assets", "animals", "hirvi_naaras.glb"))
    moose = [o for o in set(bpy.data.objects) - pre]
    root = next(o for o in moose if o.parent is None)
    root.rotation_mode = 'XYZ'
    root.location, root.rotation_euler = (1.5, 5.2, 0), (0, 0, math.radians(-75))
    base += [o for o in moose if o.type == 'MESH' and "Icosphere" not in o.name]
    spots = [(-2.9, 3.2, "pensas_a", 1.0), (-4.7, 1.4, "pensas_b", 0.95), (4.4, 5.0, "pensas_b", 1.1), (2.9, 1.2, "kataja_a", 0.95), (0.4, 8.5, "kataja_a", 1.05),
             (4.3, 0.1, "kataja_b", 0.9), (-0.4, 2.5, "kataja_b", 0.8), (-6.8, 6.5, "kataja_a", 1.0), (7.5, 8.0, "pensas_a", 1.0)]
    new = [put(k, x, y, sc_) for x, y, k, sc_ in spots]
    shot(base + new, os.path.join(PREVIEW, "harju_uusi.png"), (0, 3, 1.1), 11.5, yaw=0.1, pitch=0.07, w=1500, h=760, lens=32)
    was = []
    for x, y, k, _ in spots:
        if k.startswith("pensas"):
            was += [put(rng.choice(("birch_a", "birch_b")), x + rng.uniform(-1, 1), y + rng.uniform(-1, 1), rng.uniform(.15, .26)) for _ in range(5)]
        else:
            was.append(put("spruce_young", x, y, rng.uniform(.22, .36)))
    shot(base + was, os.path.join(PREVIEW, "harju_vanha.png"), (0, 3, 1.1), 11.5, yaw=0.1, pitch=0.07, w=1500, h=760, lens=32)
    # vaihto: sama rivi täytenä ja kaukoversiona 35 metristä
    for tag in ("", "_lod1"):
        row = [put(k + tag, -4.5 + 3 * i, 0, 1.0, 0.4) for i, k in enumerate(("pensas_a", "pensas_b", "kataja_a", "kataja_b"))]
        shot(row + [ground], os.path.join(PREVIEW, "kauko%s.png" % tag), (0, 0, 1.0), 35, w=1000, h=300, lens=85, pitch=0.04)


# ---------- ajo ----------
def run_bushes():
    global A, MATS
    LOD["reset"]()
    im, A = make_atlas()
    white = img_from_px(bark_px(), "bush_bark")
    MATS = {"foliage": mask_material("M_BushFoliage", im, True), "bark": pbr("M_BushBark", white, rough=0.95)}
    col = get_col("GAME")
    full = [build_leafy("pensas_a", 4, col, 1.15, 1.55, 130, 34, 20, 9), build_leafy("pensas_b", 9, col, 0.82, 1.15, 84, 24, 14, 7),
            build_juniper("kataja_a", 6, col, (2.10, 1.75, 1.60, 1.30, 1.05, 0.80), 0.95, 0.30), build_juniper("kataja_b", 21, col, (1.15, 0.95, 0.85, 0.65, 0.55), 0.85, 0.50)]
    lods = build_lods(full, col)
    for o in full + lods:
        co = [v.co for v in o.data.vertices]
        print("MALLI", o.name, "kolmiot", sum(len(p.vertices) - 2 for p in o.data.polygons), "koko",
              [round(max(c[k] for c in co) - min(c[k] for c in co), 2) for k in range(3)], "z", round(min(c.z for c in co), 2))
    for o in list(bpy.data.objects):
        o.select_set(False)
    for o in col.objects:
        o.hide_render = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = full[0]
    path = os.path.join(OUT, "bushes.glb")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=82,
        export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
        export_apply=True, export_animations=False, export_yup=True, export_cameras=False, export_lights=False)
    print("GLB", round(os.path.getsize(path) / 1e6, 2), "Mt")
    if PREVIEW:
        previews(full, lods)


if __name__ == "__main__":
    run_bushes()

"""Rantapolun mallit (kohtaus `shore`): kallistuneet rantamännyt ja -koivu, penkan reunapalat
sekä ruoko ja kaisla. Vie tiedoston assets/shore.glb; peli sijoittelee mallit nimen mukaan.

Käyttää trees.py:n puuputkea (Builder, oksakorttiatlas, kaarnat) omassa nimiavaruudessaan
kuten cairnfield.py, ja lakeside.py:n ruokoja (blade, build_reeds), jotka tuovat mukanaan
homestead.py:n ja household.py:n apurit (HB, HH, stone, pbr, save_px). Aja taustalla:

    blender --background --factory-startup --python assets-src/blender/shore.py

Vientikansio: KALEVALA_ASSETS_OUT (oletus: tämän työpuun assets/). Välitekstuurit:
KALEVALA_TEXDIR (oletus: väliaikainen kansio). Esikatselukuvat: KALEVALA_PREVIEW=<kansio>.
Lähteet: oksakorttiatlas ja kaarnat pääkansiosta (trees.py:n ROOT), maatekstuurit
työpuun kansiosta assets/ground/ (moss, dirt).

Koordinaatit: Z ylös, veden puoli -Y (pelissä +Z), mitat metreinä. Kaikki origot maan tasossa.
- rantamanty_a: mänty penkan reunalla. Runko lähtee noin 36 asteen kulmassa veden ylle 3 m:n
  matkan, kaartuu 4 m:n matkalla lähes pystyyn. Latva noin 14 m, latvus painottuu veden
  puolelle, latvuksen keskikohta noin 3,6 m origosta -Y:hen. Origo rungon tyvellä.
  Törmäys: ympyrä, säde 0,30 m origossa.
- rantamanty_b: matalampi ja kaltevampi mänty (noin 56 astetta ensimmäiset 3 m), noin 10 m,
  latvus noin 5 m veden yllä. Törmäys: ympyrä, säde 0,28 m origossa (runko nousee
  0,5 m:n korkeuteen jo 0,6 m:n päässä origosta, joten sen alle ei mahdu kulkemaan).
- rantakoivu_a: koivu, kallistus noin 30 astetta, noin 10 m, toinen ohuempi runko samasta
  tyvestä (+X:n puolelle). Törmäys: ympyrä, säde 0,20 m origossa.
  Puiden juuret: +Y:n ja sivujen puolella pintajuuret maahan noin 0,9 m:n säteelle. -Y:n
  puolella 3-5 juurta kulkee turvereunan yli ja roikkuu penkan pintaa pitkin z = -1,0 ... -1,3
  asti. Juuret olettavat, että penkan ylälinja (rantatorman y = 0) on BANK_BACK = 0,4 m puun
  origon edessä (-Y) ja turvereuna noin 0,27 m sen edessä. Pelissä puu sijoitetaan siis noin
  0,4 m penkan ylälinjan taakse. Puun alin kohta on noin z = -1,3 (juuret) ja -0,45 (runko).
- rantatorma_a (pituus X:n suunnassa 3,0 m) ja rantatorma_b (2,5 m): penkan reunapala.
  Origo palan keskellä penkan ylälinjalla (y = 0, z = 0). Sammalpintainen turvereuna z = 0:ssa
  ulottuu 0,8 m taaksepäin (+Y, upotetaan maastoon, takareuna z = -0,12) ja ulkonee
  -Y:hen 0,2-0,35 m rosoisena. Reunan alla kovertunut, kerroksellinen hiekkapinta
  (humus, valkea huuhtoutumiskerros, ruskea rikastumiskerros, hiekka) laskee z = -1,6:een,
  kallistuen alaosastaan noin 0,3 m ulospäin; jalka z = -1,8 kohdassa y = -0,6.
  Muutama roikkuva juuri ja kivi. Päissä (0,4 m) ulkonema pienenee ja pinta vetäytyy 7 cm
  maastoon: palat rivitetään X:n suuntaan 0,25-0,6 m:n limityksellä. Ei törmäystä:
  maaston askel ja vesi rajaavat kulun.
- rantatorma_paa_o ja rantatorma_paa_v: penkan päätypala, sama poikkileikkaus. Origo on palan
  avoimessa alkupäässä ylälinjalla. Reuna kulkee 0,7 m +X:n (o) tai -X:n (v) suuntaan, kaartuu
  1,3 m:n säteellä 105 astetta maalle päin (+Y) ja painuu lopuksi 0,5 m maaston sisään. Kolme
  kiveä nurkan juurella vesirajassa. Alkupää limitetään viimeisen rantatorman kanssa.
- ruoko_a, ruoko_b ja kaisla: samat kuin lakeside.glb:ssä (lakeside.py:n build_reeds samoilla
  siemenillä), origo tyvellä.
Materiaalit: M_BarkPine, M_BarkBirch ja M_Foliage (samat nimet ja kuvat kuin forest.glb:ssä),
M_ShoreMoss ja M_ShoreSoil (penkka), M_HH_Plain (juuret, kivet, ruoko kuten lakeside.glb).
"""
import bpy, bmesh, math, os, random, json, tempfile
import numpy as np
from mathutils import Vector, Matrix

_HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender"
# lakeside.py ilman pääohjelmaa (viimeinen __main__-lohko; tiedoston sisällä on toinenkin merkkijonona):
# tuo myös homestead.py:n ja household.py:n apurit
exec(open(os.path.join(_HERE, "lakeside.py"), encoding="utf-8").read().rsplit('\nif __name__ == "__main__":', 1)[0])

REPO = os.path.dirname(os.path.dirname(_HERE))                 # tämän työpuun juuri
OUT = os.environ.get("KALEVALA_ASSETS_OUT") or os.path.join(REPO, "assets")
TEXDIR = os.environ.get("KALEVALA_TEXDIR") or tempfile.mkdtemp(prefix="shore_tex_")
GROUND = os.path.join(REPO, "assets", "ground")

BANK_BACK = 0.40        # puun origo penkan ylälinjan takana (+Y)
LIP = 0.27              # turvereunan tyypillinen ulkonema ylälinjan edessä (-Y)


def smooth01(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mix(a, b, k):
    return tuple(a[i] * (1 - k) + b[i] * k for i in range(3))


# ---------- materiaalit ----------
def load_trees():
    """trees.py omaan nimiavaruuteensa; välikuvat KALEVALA_TEXDIR-kansioon, ei pääkansioon."""
    ns = {"__name__": "trees_ns"}
    exec(open(os.path.join(_HERE, "trees.py"), encoding="utf-8").read(), ns)
    ns["TEXDIR"] = TEXDIR
    with open(os.path.join(ns["ROOT"], "cards", "atlas.json")) as f:
        ns["ATLAS"] = json.load(f)
    for nm in ("pine_bark_diff", "pine_bark_nor", "pine_bark_warm_diff", "foliage_atlas", "birch_bark_diff",
               "spruce_bark_diff", "spruce_bark_nor", "spruce_bark_light_diff"):
        im = bpy.data.images.get(nm)
        if im:
            bpy.data.images.remove(im)
    ns["MATS"] = ns["make_materials"]()
    return ns


def make_shore_materials(T):
    MATS.clear()
    # ruo'ot, juuret ja kivet: sama valkoinen pintamateriaali kuin lakeside.glb:ssä (värit verteksiväreistä)
    MATS["plain"] = pbr("M_HH_Plain", save_px(np.ones((8, 8, 3), dtype=np.float32), "hh_plain"), rough=0.9)
    # turvereuna: pelin maaston sammal sellaisenaan (ilman normaalikarttaa: tiedostokoko)
    md = load_px(os.path.join(GROUND, "moss_diff.webp"), 512)
    MATS["moss"] = pbr("M_ShoreMoss", save_px(md, "sh_moss_diff"), rough=1.0)
    # penkan pinta: metsämullasta vaalea neutraali hiekka; kerrosten sävy tulee verteksiväreistä
    dd = load_px(os.path.join(GROUND, "dirt_diff.webp"), 512)
    lum = dd.mean(axis=-1, keepdims=True)
    lum = np.clip(0.80 + (lum - lum.mean()) * 1.6, 0, 1)
    sd = np.clip(lum * np.array([1.0, 0.97, 0.92], dtype=np.float32), 0, 1)
    dn = load_px(os.path.join(GROUND, "dirt_nor.webp"), 256)
    MATS["soil"] = pbr("M_ShoreSoil", save_px(sd, "sh_soil_diff"), save_px(dn, "sh_soil_nor", "Non-Color"), rough=1.0)
    # puiden materiaalit trees.py:stä samoilla nimillä kuin forest.glb:ssä
    for k in ("pine", "birch", "foliage"):
        MATS[k] = T["MATS"][k]
    crop_atlas(T)
    # männyn kaarna 512:ksi (forest.glb:ssä 1024): tiedosto pienenee noin 0,4 Mt
    for n in T["MATS"]["pine"].node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image.size[0] > 512:
            cs = n.image.colorspace_settings.name
            n.image = half_img(T, n.image, "shore_" + n.image.name, cs)


def half_img(T, im, name, colorspace):
    px = T["get_px"](im)[..., :3]
    h, w = px.shape[:2]
    px = px.reshape(h // 2, 2, w // 2, 2, 3).mean(axis=(1, 3))
    return T["img_from_px"](px, name, colorspace)


def crop_atlas(T):
    """Oksakorttiatlaksesta vain männyn ja koivun solut (u, v = 0,25 ... 1) täydellä tarkkuudella omaksi
    kuvakseen; kuusen kortin osa tyhjennetään. Solujen UV:t muunnetaan samaan alueeseen."""
    tex = next(n for n in T["MATS"]["foliage"].node_tree.nodes if n.type == 'TEX_IMAGE')
    px = T["get_px"](tex.image)                          # rivi 0 = v 0
    h, w = px.shape[:2]
    c = px[h // 4:, w // 4:].copy()
    cut = int(round((T["ATLAS"]["pine_side"]["uv"][0] - 0.25) * w))
    c[h // 4:, :cut, 3] = 0.0                            # fir_side: v 0,5 ... 1, u 0 ... 0,333
    tex.image = T["img_from_px"](c, "shore_foliage_atlas")
    for cell in T["ATLAS"].values():
        cell["uv"] = [(t - 0.25) / 0.75 for t in cell["uv"]]


# ---------- kallistunut runko ----------
def bent_spine(rng, height, lean0, s1, s2, lean1, step=0.5, wobble=0.012, yaw=0.0, straighten=0.5):
    """Runko kaaren pituuden mukaan: kulma pystystä lean0 ensimmäiset s1 m, kaartuu s2 m:n matkalla
    kulmaan lean1 ja oikenee latvaa kohti (straighten). Kallistus -Y:hen, yaw kiertää sitä Z:n ympäri.
    Palauttaa pisteet ja kunkin kaaripituuden; ensimmäinen piste on maan alla tyven takana."""
    R = Matrix.Rotation(yaw, 3, 'Z')
    th0 = math.radians(lean0)
    d0 = R @ V((0, -math.sin(th0), math.cos(th0)))
    under = -(d0 + UP * 1.5).normalized() * 0.45
    pts, ss = [under, V((0, 0, 0))], [-0.45, 0.0]
    p, s, wx = V((0, 0, 0)), 0.0, 0.0
    while p.z < height:
        if s < s1:
            th = th0
        elif s < s1 + s2:
            k = smooth01(0, 1, (s - s1) / s2)
            th = th0 + (math.radians(lean1) - th0) * k
        else:
            th = math.radians(lean1) * (1 - straighten * smooth01(0, 1, p.z / height))
        wx = max(-0.08, min(0.08, wx + rng.uniform(-wobble, wobble)))
        d = R @ V((wx, -math.sin(th), math.cos(th))).normalized()
        st = step if s < s1 + s2 + 1 else 1.0
        p = p + d * st
        s += st
        pts.append(p.copy())
        ss.append(s)
    return pts, ss


def arc_radii(ss, r0, power=0.8, flare=0.5, tip=0.03):
    S = ss[-1]
    out = []
    for s in ss:
        t = min(1, max(0, s / S))
        r = tip + (r0 - tip) * (1 - t) ** power
        r *= 1 + flare * math.exp(-max(0, s + 0.1) / 0.35)
        out.append(r)
    return out


def at_height(pts, z):
    return at_z(pts, [0.0] * len(pts), z)[0]


def at_z(pts, vals, z):
    """Rungon piste ja säde korkeudella z (rungon z kasvaa aina)."""
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        if a.z <= z <= b.z:
            t = (z - a.z) / max(1e-6, b.z - a.z)
            return a.lerp(b, t), vals[i] + (vals[i + 1] - vals[i]) * t
    return pts[-1].copy(), vals[-1]


def bark_colors(pts, height, low, warm, lo=0.30, span=0.30):
    cols = []
    for p in pts:
        k = min(1, max(0, (p.z - height * lo) / (height * span)))
        k = k * k * (3 - 2 * k)
        cols.append(tuple(V(low).lerp(V(warm), k)))
    return cols


def tree_roots(b, rng, mat, pts_t, r0, n_hang, color, depth=(1.0, 1.3)):
    """Pintajuuret maahan (+Y ja sivut) sekä roikkuvat juuret penkan reunan yli (-Y)."""
    # pintajuuret: rungosta ulos ja maan alle, kuin juurenniskan tukijalat
    for k in range(4):
        ang = math.radians(90 + (-75, -25, 25, 75)[k] + rng.uniform(-15, 15))     # maan puolelle ja sivuille
        o = V((math.cos(ang), math.sin(ang), 0))
        L = rng.uniform(0.7, 1.1)
        rr = r0 * rng.uniform(0.32, 0.42)
        c0 = at_height(pts_t, 0.45)                     # alkaa rungon sisältä (runko on kallellaan)
        b.tube([c0 + o * r0 * 0.3, o * (r0 * 0.9) + V((0, 0, 0.12)), o * (r0 + L * 0.45) + V((0, 0, 0.0)),
                o * (r0 + L) + V((0, 0, -0.14))], [rr, rr * 0.8, rr * 0.5, rr * 0.25], 6, mat, vtile=0.6, color=color)
    # roikkuvat juuret: turvereunan yli ja penkan pintaa pitkin alas
    edge = BANK_BACK + LIP
    span = 0.35 + 0.12 * n_hang
    for k in range(n_hang):
        xo = -span / 2 + span * (k + rng.uniform(0.25, 0.75)) / n_hang
        zend = -rng.uniform(*depth)
        rr = rng.uniform(0.022, 0.034)
        sw = rng.uniform(-0.12, 0.12)
        pts = [at_height(pts_t, 0.3) + V((xo * 0.25, 0, 0)), V((xo * 0.6, -(r0 + 0.1), 0.04)), V((xo * 0.9, -(BANK_BACK + 0.05), 0.0)),
               V((xo, -(edge - 0.03), 0.015)), V((xo + sw * 0.1, -(edge + 0.05), -0.07))]
        n = 5
        for i in range(1, n + 1):
            t = i / n
            z = -0.07 + (zend + 0.07) * t
            # juuri roikkuu ensin turvereunasta ja painuu alempana penkan pintaa vasten
            yf = -BANK_BACK - 0.012 - 0.30 * max(0.0, (-z - 0.165) / 1.455) ** 1.6 - 0.05
            y = -(edge + 0.05) + (yf + edge + 0.05) * smooth01(0.0, 0.7, t)
            pts.append(V((xo + sw * t + 0.04 * math.sin(t * 7 + k), y, z)))
        radii = [rr * 2.0, rr * 1.5, rr * 1.15, rr * 1.0, rr * 0.95] + [rr * (0.8 - 0.6 * i / n) + 0.004 for i in range(1, n + 1)]
        b.tube(pts, radii, 5, mat, vtile=0.5, color=color)


# ---------- rantamännyt ----------
def build_shore_pine(T, col, name, seed, height, r0, lean0, s1, s2, lean1, crown=0.56, bias=0.45, lscale=1.0, n_hang=4):
    b = T["Builder"](name, seed, ["pine", "foliage"])
    rng = b.rng
    A = T["ATLAS"]
    pts, ss = bent_spine(rng, height - 0.8, lean0, s1, s2, lean1, yaw=rng.uniform(-0.08, 0.08))
    radii = arc_radii(ss, r0, 0.75, 0.45, tip=0.035)
    b.tube(pts, radii, 9, "pine", vtile=1.4, colors=bark_colors(pts, height, (0.66, 0.72, 0.78), (1, 1, 1)))
    tree_roots(b, rng, "pine", pts, r0, n_hang, (0.3, 0.27, 0.25))
    top = pts[-1]
    zc = height * crown
    ctr = at_z(pts, radii, (zc + top.z) / 2)[0] + V((0, -bias * 0.9, 0.4))
    nb = rng.randint(11, 14)
    for i in range(nb):
        t = (i + rng.random() * 0.6) / nb
        z = zc + (top.z - 0.4 - zc) * t
        ang = i * 2.4 + rng.uniform(-0.4, 0.4)
        out = V((math.cos(ang), math.sin(ang), 0))
        wside = -out.y                                       # 1 = veden puoli (valo)
        L = (3.6 - 2.2 * t) * rng.uniform(0.75, 1.15) * lscale * (1 + bias * wside)
        if wside < -0.4:
            L *= 1 - 0.5 * bias                              # metsän puolella oksat jäävät lyhyiksi
        rise = 0.15 + 0.7 * t + rng.uniform(-0.1, 0.15) - 0.25 * bias * max(0.0, wside)
        base, rz = at_z(pts, radii, z)
        bp = [base]
        d = (out + UP * rise * 0.5).normalized()
        segs = 4
        for s in range(segs):
            d = (d + UP * 0.16 + V((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0))).normalized()
            bp.append(bp[-1] + d * (L / segs))
        rb = max(0.03, rz * 0.55)
        b.tube(bp, [rb * (1 - 0.8 * s / segs) for s in range(segs + 1)], 5, "pine", vtile=0.8)
        # neulastupsut oksan ulkopuoliskolle
        for s in range(2, segs + 1):
            for _ in range(5 if s < segs else 6):
                p = bp[s - 1].lerp(bp[s], rng.random())
                td = (d * 0.5 + V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.2, 1.0)))).normalized()
                cell = A[rng.choice(["pine_side", "pine_side2"])]["uv"]
                sz = rng.uniform(1.3, 2.0)
                b.cross(p, td, d, sz, sz * 0.67, cell, segs=2, tint=rng.uniform(0.8, 1.0), shade_root=0.65, center=ctr)
        tip = bp[-1]
        b.card(tip - V((0.9, 0, 0.1)), V((1, 0, 0)), UP, 1.8, 1.8, A["pine_top"]["uv"], segs=1, tint=0.75, shade_root=1.0, center=ctr)
    # latva
    for _ in range(5):
        td = V((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), 1)).normalized()
        b.cross(top - UP * 0.4, td, V((1, 0, 0)), 1.6, 1.1, A["pine_side"]["uv"], segs=2, tint=0.95, shade_root=0.6, center=ctr)
    # kuivia oksantynkiä rungossa latvuksen alla
    for _ in range(5):
        z = rng.uniform(height * 0.35, zc)
        ang = rng.uniform(0, 6.28)
        base, rz = at_z(pts, radii, z)
        d = V((math.cos(ang), math.sin(ang), rng.uniform(-0.25, 0.1))).normalized()
        L = rng.uniform(0.4, 1.3)
        base = base + d * rz * 0.5
        b.tube([base, base + d * L * 0.5, base + d * L + V((0, 0, -0.08 * L))], [0.03, 0.02, 0.006], 4, "pine", vtile=0.6, color=(0.6, 0.66, 0.72))
    return b.finish(col)


# ---------- rantakoivu ----------
def birch_crown(b, T, rng, pts, radii, height, z0, nb, bias, lscale, ctr):
    A = T["ATLAS"]
    top = pts[-1]
    for i in range(nb):
        t = (i + rng.random() * 0.5) / nb
        z = z0 + (top.z - 0.3 - z0) * t
        ang = i * 2.4 + rng.uniform(-0.5, 0.5)
        out = V((math.cos(ang), math.sin(ang), 0))
        wside = -out.y
        L = (3.4 - 2.0 * t) * rng.uniform(0.75, 1.1) * lscale * (1 + bias * wside)
        if wside < -0.4:
            L *= 1 - 0.5 * bias
        d = (out * 0.75 + UP * (0.8 - 0.3 * bias * max(0.0, wside))).normalized()     # koivun oksat nousevat jyrkästi
        bp = [at_z(pts, radii, z)[0]]
        segs = 4
        for s in range(segs):
            d = (d + out * 0.12 - UP * 0.10 + V((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), 0))).normalized()
            bp.append(bp[-1] + d * (L / segs))
        b.tube(bp, [0.045 * (1 - 0.85 * s / segs) * (1 - 0.5 * t) + 0.004 for s in range(segs + 1)], 4, "birch",
               vtile=0.8, color=(0.45, 0.4, 0.37))
        for s in range(1, segs + 1):
            for _ in range(2):
                p = bp[s - 1].lerp(bp[s], rng.random()) + V((0, 0, 0.1))
                yaw = rng.uniform(0, 6.28)
                hint = V((math.cos(yaw), math.sin(yaw), 0))
                key = rng.choice(["birch", "birch2"])
                sz = rng.uniform(1.25, 1.9)
                dd = (V((0, 0, -1)) + out * 0.15).normalized()
                b.card(p, dd, hint, sz, sz, A[key]["uv"], segs=2, flip_v=True,
                       tint=rng.uniform(0.85, 1.0), shade_root=0.85, center=ctr)
    for _ in range(4):
        yaw = rng.uniform(0, 6.28)
        hint = V((math.cos(yaw), math.sin(yaw), 0))
        b.card(top + UP * 0.6, V((0, 0, -1)), hint, 1.7, 1.7, A["birch"]["uv"], segs=2, flip_v=True, tint=1.05, shade_root=0.9, center=ctr)


def build_shore_birch(T, col, name, seed, height, r0, lean0, s1, s2, lean1, bias=0.5, n_hang=3):
    b = T["Builder"](name, seed, ["birch", "foliage"])
    rng = b.rng
    # päärunko
    pts, ss = bent_spine(rng, height - 1.0, lean0, s1, s2, lean1, wobble=0.02, yaw=rng.uniform(-0.1, 0.1), straighten=0.3)
    radii = arc_radii(ss, r0, 0.9, 0.4, tip=0.02)
    # tyvi tummaa ja rosoista, ylempänä valkoinen tuohi (verteksivärit lineaarisina)
    b.tube(pts, radii, 8, "birch", vtile=1.6, colors=bark_colors(pts, height, (0.16, 0.15, 0.14), (1, 1, 1), lo=0.0, span=0.2))
    tree_roots(b, rng, "birch", pts, r0, n_hang, (0.12, 0.1, 0.09))
    top = pts[-1]
    ctr = at_z(pts, radii, height * 0.68)[0] + V((0, -bias * 0.8, 0))
    birch_crown(b, T, rng, pts, radii, height, height * 0.38, rng.randint(13, 15), bias, 1.0, ctr)
    # toinen, ohuempi runko samasta tyvestä (+X:n puolelle, kallistuu vähemmän)
    h2 = height * 0.74
    p2, s2_ = bent_spine(rng, h2 - 0.8, lean0 * 0.55, 2.0, 3.0, lean1 * 0.6, wobble=0.02, yaw=math.radians(38), straighten=0.3)
    p2 = [p + V((0.07, 0.04, 0)) for p in p2]
    r2 = arc_radii(s2_, r0 * 0.6, 0.9, 0.2, tip=0.018)
    b.tube(p2, r2, 7, "birch", vtile=1.6, colors=bark_colors(p2, h2, (0.16, 0.15, 0.14), (1, 1, 1), lo=0.04, span=0.2))
    c2 = at_z(p2, r2, h2 * 0.7)[0] + V((0, -bias * 0.5, 0))
    birch_crown(b, T, rng, p2, r2, h2, h2 * 0.45, 7, bias * 0.7, 0.75, c2)
    return b.finish(col)


# ---------- penkan reunapala ----------
class SB(HH):
    """Penkan rakentaja: UV tahkon normaalin mukaan (laatikkoprojektio), värit sRGB:nä (HH)."""

    def quad(self, vs, mat, color, tile):
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.mi(mat)
        f.smooth = True
        f.normal_update()
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            p = l.vert.co
            if az >= ax and az >= ay:
                uv = (p.x / tile, p.y / tile)
            elif ax >= ay:
                uv = (p.y / tile + 0.37, p.z / tile)
            else:
                uv = (p.x / tile + 0.61, p.z / tile)
            l[self.uv].uv = uv
            l[self.col] = self._c(color, p)
        return f


def rock(b, c, R, seed):
    """household.py:n stone() kevyempänä ja lämpimän harmaana (graniitti)."""
    c = V(c)

    def fn(u, v):
        a, t = u * math.tau, (v - 0.5) * math.pi
        d = V((math.cos(a) * math.cos(t), math.sin(a) * math.cos(t), math.sin(t)))
        r = R * (1 + 0.28 * nz(d, 1.6, seed) + 0.08 * nz(d, 5.0, seed))
        return c + V((d.x * r, d.y * r, d.z * r * 0.72))

    def colr(p):
        k = 0.4 + 0.08 * nz(p, 14.0, seed)
        return (k * 1.05, k * 0.97, k * 0.9)
    b.grid(fn, 8, 5, "plain", colr, uvfn=lambda u, v: (u * 1.5, v * 0.8))


FACE_Z = [-0.165, -0.26, -0.40, -0.62, -0.90, -1.20, -1.45, -1.62]


def torma_shape(x, L, sd, slumps):
    """Palan muoto kohdassa x: päiden kerroin e, vetäytyminen ja turvereunan ulkonema."""
    e = smooth01(0.0, 0.4, L / 2 - abs(x))
    back = (1 - e) * 0.07
    ov = LIP + 0.075 * nz((x * 1.3, 0.2, 0.4), 1.0, sd) + 0.035 * nz((x * 5.0, 0.7, 0.1), 1.0, sd + 3)
    for xs, w, dep in slumps:                            # lohjenneet kohdat: reuna on pudonnut
        ov -= dep * math.exp(-((x - xs) / w) ** 2)
    ov = max(0.06, ov) * (0.6 + 0.4 * e)
    return e, back, ov


def face_y(x, z, L, sd, slumps):
    """Penkan pinnan y korkeudella z (z = -0,165 ... -1,62)."""
    e, back, ov = torma_shape(x, L, sd, slumps)
    t = (-z - 0.165) / 1.455
    y = -0.012 - 0.30 * t ** 1.6                          # alaosa kallistuu ulos (valunut hiekka)
    y += 0.045 * nz((x * 1.4, z * 1.8, 0.3), 1.0, sd + 7) + 0.02 * nz((x * 4.0, z * 4.0, 0.9), 1.0, sd + 9)
    for xs, w, dep in slumps:                            # lohjennut kohta: koverrus ylhäällä, kasa alhaalla
        g = math.exp(-((x - xs) / w) ** 2)
        y += dep * 0.4 * g * (1 - t) - dep * 0.5 * g * smooth01(0.55, 1.0, t)
    return y + back


def torma_rows(x, L, sd, slumps):
    e, back, ov = torma_shape(x, L, sd, slumps)
    lz = 0.02 * nz((x * 3.1, 1.3, 0.2), 1.0, sd + 5)
    rows = [
        (0.80, -0.12, "top"), (0.50, -0.035, "top"), (0.22, -0.005, "top"), (-0.03, 0.012 + lz * 0.5, "top"),
        (-ov + 0.07, 0.02 + lz, "edge"), (-ov, -0.035 + lz, "lip"), (-ov + 0.06, -0.125, "under"),
    ]
    rows = [(y + back, z, k) for y, z, k in rows]
    for z in FACE_Z:
        rows.append((face_y(x, z, L, sd, slumps), z, "face"))
    rows.append((face_y(x, -1.62, L, sd, slumps) - 0.26, -1.82, "face"))
    return rows


def soil_color(sd):
    """Podsolimaannoksen kerrokset: humus, valkea huuhtoutumiskerros, ruskea rikastumiskerros, hiekka."""
    def fn(p):
        x, z = p[0], p[2] + 0.04 * nz((p[0] * 2.5, 0.3, 0.0), 1.0, sd + 11)
        hum = (0.24, 0.17, 0.11)
        ble = (0.64, 0.62, 0.57)
        rust = (0.66, 0.45, 0.25)
        sand = (0.80, 0.69, 0.52)
        c = mix(hum, ble, smooth01(-0.19, -0.25, z))
        c = mix(c, rust, smooth01(-0.30, -0.40, z))
        c = mix(c, sand, smooth01(-0.55, -0.85, z))
        c = mix(c, (0.52, 0.43, 0.32), smooth01(-1.25, -1.6, z))          # kostea tyvi
        k = 0.92 + 0.1 * nz(p, 3.0, sd + 13)
        return tuple(min(1.0, v * k) for v in c)
    return fn


def moss_color(sd, dark=1.0):
    def fn(p):
        k = (0.9 + 0.12 * nz(p, 2.2, sd)) * dark
        c = (k, k, k * 0.95)
        needles = smooth01(0.25, 0.55, nz(p, 1.6, sd + 4))                 # neulaskarikelaikkuja
        return mix(c, (0.95 * dark, 0.78 * dark, 0.6 * dark), needles * 0.6)
    return fn


def corner_warp(L, side):
    """Päätypalan taivutus: suoran palan x on matka penkan reunaa pitkin. Reuna kulkee ensin PAA_STRAIGHT
    suoraan, kaartuu PAA_R-säteellä PAA_ANGLE verran maalle päin (+Y) ja jatkaa sinne suorana. Yläpinta
    painuu kaarteessa PAA_DROP verran, jolloin palan loppu jää maaston sisään. side = -1 peilaa x:n."""
    arc = PAA_R * PAA_ANGLE

    def warp(p):
        s = p.x + L / 2
        a = max(0.0, min(PAA_ANGLE, (s - PAA_STRAIGHT) / PAA_R))
        cx, cy = min(s, PAA_STRAIGHT) + PAA_R * math.sin(a), PAA_R * (1 - math.cos(a))
        t = max(0.0, s - PAA_STRAIGHT - arc)
        cx, cy = cx + t * math.cos(PAA_ANGLE), cy + t * math.sin(PAA_ANGLE)
        nx, ny = -math.sin(a), math.cos(a)                 # maalle päin
        z = p.z - PAA_DROP * smooth01(PAA_STRAIGHT + 0.2, PAA_STRAIGHT + arc * 0.9, s)
        y = p.y
        if p.z > -0.15 and y < -0.02:                      # turvereunan ulkonema häipyy kaarteessa penkan pintaan
            y += (-0.02 - y) * smooth01(PAA_STRAIGHT - 0.2, PAA_STRAIGHT + arc * 0.6, s)
        return V((side * (cx + nx * y), cy + ny * y, z))
    return warp


def build_torma(col, name, seed, L, slumps, roots, stones, corner=0):
    b = SB(name, seed)
    rng = b.rng
    sd = seed * 0.37
    nu = int(round(L / 0.125))
    P = []
    for i in range(nu + 1):
        x = -L / 2 + L * i / nu
        if 0 < i < nu:
            x += rng.uniform(-0.02, 0.02)
        P.append([(V((x, y, z)), k) for y, z, k in torma_rows(x, L, sd, slumps)])
    B = [[b.bm.verts.new(p) for p, k in col_] for col_ in P]
    nr = len(P[0])
    cm, cm_dark, cs = moss_color(sd), moss_color(sd, 0.72), soil_color(sd)
    humus = lambda p: (0.2, 0.14, 0.1)
    for i in range(nu):
        for j in range(nr - 1):
            k = P[i][j + 1][1]
            if k in ("top", "edge"):
                mat, c, tile = "moss", cm, 1.5
            elif k == "lip":
                mat, c, tile = "moss", cm_dark, 1.5
            elif k == "under":
                mat, c, tile = "soil", humus, 1.2
            else:
                mat, c, tile = "soil", (humus if j == 6 else cs), 1.2
            b.quad([B[i][j], B[i][j + 1], B[i + 1][j + 1], B[i + 1][j]], mat, c, tile)
    # roikkuvat juuret turvereunan alta
    for k in range(roots):
        x = -L / 2 + 0.45 + (L - 0.9) * (k + rng.uniform(0.2, 0.8)) / roots
        ln = rng.uniform(0.35, 0.95)
        pts = []
        n = 6
        for s in range(n + 1):
            z = -0.1 - ln * s / n
            off = 0.035 + 0.02 * math.sin(s * 1.7 + k)
            xx = x + 0.05 * math.sin(s * 1.3 + k * 2.1)
            zz = max(-1.6, z)
            pts.append(V((xx, face_y(xx, min(-0.165, zz), L, sd, slumps) - off - (0.03 if s == 0 else 0), z)))
        r = rng.uniform(0.01, 0.016)
        b.tube(pts, [r * (1 - 0.6 * s / n) + 0.003 for s in range(n + 1)], "plain", 4, (0.3, 0.22, 0.15), vtile=0.3, caps=False)
    # kiviä penkan pinnassa ja tyvellä
    for k, (xf, z, R) in enumerate(stones):
        x = xf * L / 2
        y = face_y(x, max(-1.62, z), L, sd, slumps) + R * 0.35
        if z < -1.62:
            y -= 0.2
        rock(b, (x, y, z), R, seed + k * 5.1)
    if corner:
        b.quad([B[nu][j] for j in range(nr)], "soil", humus, 1.2)          # maan alle jäävä pää kiinni
        warp = corner_warp(L, corner)
        for v in b.bm.verts:
            v.co = warp(v.co)
        if corner < 0:
            bmesh.ops.reverse_faces(b.bm, faces=list(b.bm.faces))
    return b.finish(col)


# Päätypala: suora alku, kaarre maalle päin ja maan sisään painuva loppu
PAA_STRAIGHT, PAA_R, PAA_ANGLE, PAA_DROP, PAA_TAIL = 0.7, 1.3, math.radians(105), 0.5, 0.9
PAA_L = PAA_STRAIGHT + PAA_R * PAA_ANGLE + PAA_TAIL
PAA_STONES = [(-0.12, -0.98, 0.40), (0.14, -0.9, 0.27), (-0.42, -1.2, 0.22)]
TORMAT = [
    ("rantatorma_a", 501, 3.0, [(0.55, 0.3, 0.12)], 4, [(-0.55, -1.7, 0.17), (0.2, -1.75, 0.13), (-0.1, -0.95, 0.14)]),
    ("rantatorma_b", 502, 2.5, [(-0.45, 0.25, 0.1)], 3, [(0.45, -1.72, 0.15), (0.6, -0.7, 0.12)]),
    ("rantatorma_paa_o", 503, PAA_L, [(-0.3, 0.35, 0.1)], 5, PAA_STONES, 1),
    ("rantatorma_paa_v", 504, PAA_L, [(-0.5, 0.35, 0.1)], 5, PAA_STONES, -1),
]


# ---------- kokonaisuus ----------
def build_shore(export=True):
    col = bpy.data.collections.get("GAME")
    if not col:
        col = bpy.data.collections.new("GAME")
        bpy.context.scene.collection.children.link(col)
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    T = load_trees()
    make_shore_materials(T)
    T["MATS"].update(MATS)
    obs = [
        build_shore_pine(T, col, "rantamanty_a", 211, 12.8, 0.25, 36, 3.0, 4.0, 6, crown=0.56, bias=0.45, lscale=1.0, n_hang=4),
        build_shore_pine(T, col, "rantamanty_b", 223, 8.6, 0.23, 56, 3.0, 4.0, 8, crown=0.5, bias=0.6, lscale=0.85, n_hang=5),
        build_shore_birch(T, col, "rantakoivu_a", 233, 10.0, 0.15, 30, 4.0, 5.0, 14, bias=0.35, n_hang=3),
    ]
    for nm, sd, L, slumps, roots, stones, *corner in TORMAT:
        obs.append(build_torma(col, nm, sd, L, slumps, roots, stones, *corner))
    obs.append(build_reeds(col, "ruoko_a", 161, 20, 1.2, 2.0, True))
    obs.append(build_reeds(col, "ruoko_b", 171, 14, 1.0, 1.6, True))
    obs.append(build_reeds(col, "kaisla", 181, 10, 1.2, 1.7, True))
    bpy.context.view_layer.update()
    out = {o.name: {"tris": sum(len(p.vertices) - 2 for p in o.data.polygons), "dim": [round(d, 2) for d in o.dimensions]} for o in obs}
    for o in obs[:3]:                                    # latvuksen painopiste (lehvästön verteksit)
        me = o.data
        fi = [i for i, m in enumerate(me.materials) if "Foliage" in m.name][0]
        vs = {v for p in me.polygons if p.material_index == fi for v in p.vertices}
        c = sum((me.vertices[v].co for v in vs), V((0, 0, 0))) / len(vs)
        out[o.name]["crown_center"] = [round(c.x, 2), round(c.y, 2), round(c.z, 2)]
    if export:
        out["glb_mb"] = export_shore()
    return out


def export_shore():
    col = bpy.data.collections["GAME"]
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    objs = list(col.objects)
    locs = {o.name: (o.location.copy(), o.rotation_euler.copy()) for o in objs if o.parent is None}
    for o in objs:
        if o.parent is None:
            o.location = (0, 0, 0)
            o.rotation_euler = (0, 0, 0)
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "shore.glb")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_image_format='WEBP', export_image_quality=82,
        export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
        export_apply=True, export_animations=False, export_yup=True,
        export_cameras=False, export_lights=False,
    )
    for o in objs:
        if o.parent is None:
            o.location, o.rotation_euler = locs[o.name]
    compact_colors(path)
    return round(os.path.getsize(path) / 1e6, 2)


def compact_colors(path):
    """Verteksivärit 16-bittisistä tavuiksi (normalisoitu, glTF:n perusominaisuus) ja puskuri uudelleen
    (travel_export.py:n compact ilman painoja)."""
    import struct
    data = open(path, "rb").read()
    n = struct.unpack_from("<I", data, 12)[0]
    js = json.loads(data[20:20 + n])
    b0 = 20 + n
    buf = data[b0 + 8:b0 + 8 + struct.unpack_from("<I", data, b0)[0]]
    views = [bytes(buf[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]) for v in js["bufferViews"]]
    for i in {p["attributes"]["COLOR_0"] for m in js["meshes"] for p in m["primitives"] if "COLOR_0" in p["attributes"]}:
        acc = js["accessors"][i]
        if acc["componentType"] != 5123:
            continue
        k = 4 if acc["type"] == "VEC4" else 3
        x = np.frombuffer(views[acc["bufferView"]], dtype=np.uint16).reshape(acc["count"], k) / 65535.0
        q = np.rint(x * 255).astype(np.uint8)
        if k == 3:                                       # tavuina rivin pitää olla neljällä jaollinen
            q = np.concatenate([q, np.full((len(q), 1), 255, np.uint8)], axis=1)
            acc["type"] = "VEC4"
        views[acc["bufferView"]] = q.tobytes()
        acc.update({"componentType": 5121, "normalized": True})
        acc.pop("min", None), acc.pop("max", None)
    out = bytearray()
    for v, b in zip(js["bufferViews"], views):
        while len(out) % 4:
            out.append(0)
        v["byteOffset"], v["byteLength"] = len(out), len(b)
        v.pop("byteStride", None)
        out += b
    while len(out) % 4:
        out.append(0)
    js["buffers"][0]["byteLength"] = len(out)
    j = json.dumps(js, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    j += b" " * (-len(j) % 4)
    with open(path, "wb") as fh:
        fh.write(b"glTF" + struct.pack("<II", 2, 12 + 8 + len(j) + 8 + len(out)) + struct.pack("<I", len(j)) + b"JSON" + j
                 + struct.pack("<I", len(out)) + b"BIN\0" + bytes(out))


# ---------- esikatselu ----------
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


def preview_shore(folder):
    """Esikatselu: maaston askel (ylälinja y = 0), vesi z = -1,45. Ensin koko ranta, sitten jokainen
    malli yksin sivulta (katse +X:n suuntaan, ortografinen) ja viistosta veden puolelta."""
    os.makedirs(folder, exist_ok=True)
    sc = bpy.context.scene
    obs = {o.name: o for o in bpy.data.collections["GAME"].objects}
    one_normal(bpy.data.materials["M_Foliage"])
    mesh = bpy.data.meshes.new("pv_ground")
    bm = bmesh.new()
    prof = [(40, -0.03), (0.35, -0.03), (-0.2, -1.7), (-2.5, -1.95), (-40, -2.2)]      # askel tormapalojen takana
    for (y0, z0), (y1, z1) in zip(prof, prof[1:]):
        bm.faces.new([bm.verts.new(p) for p in ((-40, y0, z0), (-40, y1, z1), (40, y1, z1), (40, y0, z0))])
    bm.to_mesh(mesh)
    gm = bpy.data.materials.new("pv_g")
    gm.diffuse_color = (0.12, 0.16, 0.07, 1)
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.1, 0.13, 0.05, 1)
    mesh.materials.append(gm)
    sc.collection.objects.link(bpy.data.objects.new("pv_ground", mesh))
    wm = bpy.data.meshes.new("pv_water")
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in ((-40, -40, -1.45), (40, -40, -1.45), (40, -0.2, -1.45), (-40, -0.2, -1.45))])
    bm.to_mesh(wm)
    wmat = bpy.data.materials.new("pv_w")
    wmat.use_nodes = True
    wb = wmat.node_tree.nodes["Principled BSDF"]
    wb.inputs["Base Color"].default_value = (0.03, 0.05, 0.05, 1)
    wb.inputs["Roughness"].default_value = 0.08
    wm.materials.append(wmat)
    water = bpy.data.objects.new("pv_water", wm)
    sc.collection.objects.link(water)
    sun = bpy.data.objects.new("pv_sun", bpy.data.lights.new("pv_sun", 'SUN'))
    sun.data.energy = 4
    sun.rotation_euler = (0.85, 0.15, -2.6)
    sc.collection.objects.link(sun)
    wd = bpy.data.worlds.new("pv_world")
    wd.use_nodes = True
    wd.node_tree.nodes["Background"].inputs[0].default_value = (0.7, 0.78, 0.85, 1)
    wd.node_tree.nodes["Background"].inputs[1].default_value = 1.2
    sc.world = wd
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'
    try:
        sc.eevee.taa_render_samples = 24
    except Exception:
        pass

    def shoot(fname, tgt, pos, lens=None, ortho=None, res=(1400, 900)):
        sc.render.resolution_x, sc.render.resolution_y = res
        cam.location = V(pos)
        cam.rotation_euler = (V(tgt) - V(pos)).to_track_quat('-Z', 'Y').to_euler()
        if ortho:
            cam.data.type = 'ORTHO'
            cam.data.ortho_scale = ortho
        else:
            cam.data.type = 'PERSP'
            cam.data.lens = lens
        cam.data.clip_end = 300
        sc.render.filepath = os.path.join(folder, fname + ".png")
        bpy.ops.render.render(write_still=True)

    # koko ranta: palat rivissä 0,3 m:n limityksellä, puut 0,4 m ylälinjan takana
    x = -10.0
    names = ["rantatorma_a", "rantatorma_b"]
    rows = []
    k = 0
    while x < 10.0:
        nm = names[k % 2]
        Lp = 3.0 if nm.endswith("a") else 2.5
        rows.append((nm, x + Lp / 2))
        x += Lp - 0.3
        k += 1
    extra = []
    for i, (nm, xc) in enumerate(rows):
        if i < 2:
            obs[nm].location = (xc, 0, 0)
        else:
            o = obs[nm].copy()
            sc.collection.objects.link(o)
            o.location = (xc, 0, 0)
            extra.append(o)
    place = {"rantamanty_a": (-6.0, BANK_BACK, 0), "rantakoivu_a": (0.5, BANK_BACK, 0), "rantamanty_b": (6.5, BANK_BACK, 0),
             "ruoko_a": (-3.0, -3.0, -1.95), "ruoko_b": (-1.8, -3.8, -1.95), "kaisla": (3.0, -3.4, -1.95)}
    for nm, loc in place.items():
        obs[nm].location = loc
    shoot("scene_water", (0, 0, 4.0), (6.0, -26.0, 3.0), 30)
    shoot("scene_side", (0, -2.0, 4.5), (-40.0, -2.0, 4.5), ortho=20)
    shoot("scene_bank", (-3.0, 0.0, -0.8), (-1.0, -6.0, 0.2), 32)
    shoot("scene_path", (0.0, -2.0, 4.0), (4.0, 14.0, 1.7), 26)
    for o in extra:
        bpy.data.objects.remove(o, do_unlink=True)

    # jokainen malli yksin: sivulta (ortografinen) ja viistosta
    for nm, o in obs.items():
        o.hide_render = True
    for nm, o in obs.items():
        o.hide_render = False
        if nm.startswith("ranta") and "torma" not in nm:
            o.location = (0, BANK_BACK, 0)
            tm = obs["rantatorma_a"]
            tm.location, tm.hide_render = (0, 0, 0), False          # penkan profiili ja juuret sen reunaa vasten
            dims = o.dimensions
            zc = dims.z * 0.45
            shoot(nm + "_side", (0, -2.5, zc), (-60, -2.5, zc), ortho=max(dims.z, dims.y) * 1.1, res=(1000, 1000))
            shoot(nm + "_34", (0, -2.0, zc), (-11, -16, zc - 0.5), 24, res=(1000, 1000))
            shoot(nm + "_base", (0, 0.0, -0.4), (-2.6, -4.2, 0.8), 30, res=(1200, 900))
            shoot(nm + "_land", (0, 0.3, 0.6), (2.0, 5.5, 1.6), 30, res=(1200, 900))
            tm.hide_render = True
        elif "torma" in nm:
            o.location = (0, 0, 0)
            shoot(nm + "_side", (0, -0.2, -0.8), (-60, -0.2, -0.8), ortho=3.0, res=(1000, 1000))
            shoot(nm + "_34", (0, -0.2, -0.8), (-2.5, -4.6, 0.3), 32, res=(1200, 900))
        else:
            o.location = (0, -3.0, -1.95)
            shoot(nm + "_side", (0, -3.0, -1.0), (-20, -3.0, -1.0), ortho=3.0, res=(1000, 1000))
            shoot(nm + "_34", (0, -3.0, -1.0), (-2.5, -7.5, 0.0), 35, res=(1000, 1000))
        o.hide_render = True


if __name__ == "__main__":
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    try:
        res = build_shore(export=os.environ.get("KALEVALA_NO_EXPORT") is None)
        pv = os.environ.get("KALEVALA_PREVIEW")
        if pv:
            preview_shore(pv)
        print("RESULT_JSON " + json.dumps(res))
    except Exception:
        import traceback
        traceback.print_exc()
        print("RESULT_JSON " + json.dumps({"error": traceback.format_exc()}))

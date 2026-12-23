"""Kylän miesten vaatteet: urho, tietäjä, seppä, sälli, lapsi, kauppias ja torin miehet.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/folk_dress.py -- [vain urho ...] [kuvat] [koe] [silti]
  vain X Y   rakenna vain nämä hahmot (ilman sitä kaikki); GLB:n muut hahmot jäävät silloin pois, joten käytä koe-lipun kanssa
  kuvat      renderöi katselmuskuvat kansioon assets-src/cards/kyla/blender (asennot | lahi | asento=nimi rajaa)
  koe        älä kirjoita pelin tiedostoja      silti   rajarikko ei kaada ajoa      asennot   päivitä folk_poses.json

Rakenne tulee pohja_dress.py:stä (P): pinta S(c, s), kädentiet, hihat, ARAP-kaava, painot ja läpäisymittaus.
Uusi hahmo: rivi FOLK-tauluun (vartalo, mitat, värit, nauharivit, piilotettavat osat) ja oma lisäosafunktio
`def hahmo(B, T, parts): ...`, joka palauttaa {nimi: Part}. Mitat ovat aikuisen vartalon millimetrejä: lapsi rakennetaan
suurennettuna (scale) ja pienennetään viennissä, joten kudos ja nauhat pysyvät oikean kokoisina.
Hahmon värit ovat verteksivärejä (lineaarinen kerroin), koska kaikki hahmot jakavat samat materiaalit.
"""
import json
import math
import os
import sys
from pathlib import Path
from types import SimpleNamespace as NS

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import pohja_dress as P
from pohja_dress import PI, TAU, lerp, pose, pulse, smooth, tree_of, unit, wave
from hero_surfaces import clamp, field, tile_maps

ROOT = HERE.parents[1]
OUT, META = ROOT / "assets/kyla_dress_m.glb", ROOT / "assets/kyla_dress.json"
CARDS = ROOT / "assets-src/cards/kyla/blender"
POSES = HERE / "folk_poses.json"
ARGS = P.ARGS
WOOL, LINEN, TRIM, LEATHER, BRONZE, WRAPS, BARK = MATS = (
    "Kyla_wool", "Kyla_linen", "Kyla_trim", "Kyla_leather", "Kyla_bronze", "Kyla_wraps", "Kyla_tuohi")
TILE = {WOOL: 600., LINEN: 300., LEATHER: 260., WRAPS: 260., BARK: 160.}      # mm / kuvan leveys. Villa kuten hero_wool.
BAND = 26.                                                        # nauhan korkeus mm; kuvan leveys on 8 korkeutta
HALF = ("upper_arm_half_L", "upper_arm_half_R")               # vaatteen apuluut; peli kääntää ne puolet olkaluun kulmasta (dressParts.ts)
ROWS = 8                                                          # nauha-atlaksen rivit alhaalta ylös: 6 nauhaa ja 2 rivin korkuinen neulos

# Nauharivit
SIKSAK, NELIO, KULTA, PELLAVA, SINI, RAITA = range(6)

# wool/linen/...: lineaarinen kerroin materiaalin päälle. hem: helman korkeus. drop: vanhat irtokappaleet
# (materiaali, rajauslaatikon keskipiste mm Blenderin akseleissa); varpaat lisätään itse, kun shoes on tosi.
FOLK = {
    "urho": dict(
        file="characters.glb", base="char_urho", zb=1005, sx=1.0, sy=1.0, belt=(171, 137, -27), hem=598, seed=52,
        sleeve=("C_Hessian", "C_Trim_tri"), poses=("kyla", "pohja"),
        tint=dict(wool=(.248, .186, .130), linen=(.78, .69, .55), wraps=(.52, .46, .36), belt=(.23, .175, .165), hat=(.255, .195, .140)),
        trim=SIKSAK, extra="urho",
        hide=["C_Hessian", "C_Wool", "C_Jersey", "C_Trim_tri"],
        drop=[("C_Leather", (0, -16, 1005)), ("C_Leather", (-100, -150, 885)), ("C_Metal", (0, -155, 1005)), ("C_Wood", (-95, -150, 1030))],
        shoes="kengat_hero"),
    "tietaja": dict(
        file="villagers.glb", base="char_tietaja", hem=566, seed=71, own=("C_Hessian", "C_Trim_diamond"), tris=16000,
        tint=dict(wool=(.200, .182, .092), linen=(1., .87, .66), pants=(.56, .49, .38), wraps=(.64, .57, .46), belt=(.23, .175, .165), hat=(.17, .165, .12), cloak=(.245, .237, .225)),
        trim=NELIO, hemtrim=NELIO, underhem=44, blouse=.9, extra="tietaja", sash=True,
        hide=["C_Hessian", "C_Trim_diamond", "C_Wool", "C_Jersey", "C_Plain"],
        drop=[("C_Leather", (-110, -165, 880)), ("C_Wood", (-105, -165, 1025)), ("C_Leather", (-113, 42, 1426)),
              ("F_Weave", (41, 280, 1158)), ("C_Leather", (-85, 263, 1315)), ("C_Leather", (30, 278, 1165)), ("C_Leather", (145, 292, 1015))]),
    "seppa": dict(
        file="smithfolk.glb", base="char_seppa", hem=640, seed=83, own=("C_Wool",), cuff="kaaro", flat=.17, blouse=1.1,
        tint=dict(wool=(.135, .115, .100), linen=(.62, .54, .42), edge=(.10, .085, .075), pants=(.17, .135, .105), wraps=(.30, .25, .20), belt=(.23, .175, .165), apron=(.205, .175, .155)),
        extra="seppa", over=(.187, 5.), pants=WOOL, hide=["C_Wool", "C_Jersey"],
        drop=[("C_Leather", (0, -43, 1600)), ("C_Leather", (0, -15, 1005)), ("C_Leather", (0, -195, 912)), ("C_Leather", (0, -258, 470)), ("C_Leather", (-152, -177, 913)), ("C_Leather", (152, -177, 913)),
              ("C_Leather", (0, 43, 1070)), ("C_Leather", (54, -23, 1422)), ("C_Leather", (-54, -23, 1421)), ("C_Metal", (0, -155, 1005))]),
    "salli": dict(
        file="smithfolk.glb", base="char_salli", hem=676, seed=94, own=("C_Wool",), longer=26, flat=.15, blouse=.75,
        tint=dict(wool=(.135, .170, .215), linen=(.74, .66, .53), edge=(.085, .108, .14), pants=(.20, .155, .115), wraps=(.46, .41, .33), belt=(.23, .175, .165), apron=(.215, .185, .165)),
        extra="salli", clear=10, over=(.158, 5.), pants=WOOL, hide=["C_Wool", "C_Jersey"],
        drop=[("C_Leather", (0, -15, 1005)), ("C_Leather", (0, -193, 770)), ("C_Leather", (0, -238, 550)), ("C_Leather", (-157, -175, 770)), ("C_Leather", (158, -175, 770)), ("C_Metal", (0, -155, 1005))]),
    "lapsi": dict(
        file="smithfolk_child.glb", base="char_lapsi", scale=.756, hem=640, seed=105, own=("C_Wool",), longer=26, sleeve=("C_Wool",), flat=.13, blouse=.8,
        tint=dict(wool=(.37, .36, .27), linen=(.74, .66, .53), edge=(.24, .235, .18), pants=(.34, .29, .23), wraps=(.44, .38, .30), belt=(.23, .175, .165), apron=(.215, .185, .165)),
        extra="lapsi", clear=11, over=(.135, 5.), hide=["C_Wool", "C_Jersey"],
        drop=[("C_Leather", (0, -4, 761)), ("C_Leather", (0, -125, 605)), ("C_Leather", (0, -153, 460)), ("C_Leather", (-103, -114, 605)), ("C_Leather", (103, -114, 605)), ("C_Metal", (0, -101, 760))]),
    "kauppias": dict(
        file="marketfolk.glb", base="char_kauppias", hem=842, seed=116, own=("C_Wool", "M_MK_Trim_kp"), flare=(60, 52), belt=(189, 154, -15), zb=1000, blouse=.8,
        tint=dict(wool=(.25, .050, .048), linen=(.74, .66, .53), under=(.075, .125, .31), pants=(.15, .125, .11), belt=(.23, .175, .165), boot=(.27, .20, .175)),
        trim=KULTA, hemtrim=KULTA, collar="rengas", extra="kauppias", pants=WOOL, boots=True, leg="C_Leather",
        hide=["C_Linen", "C_Wool", "M_MK_Trim_pk", "M_MK_Trim_kp"], drop=[]),
    "salli_markkina": dict(
        file="marketfolk.glb", base="char_salli_markkina", hem=650, seed=127, own=("C_Jersey",), longer=26, cloth=LINEN, blouse=1.15,
        tint=dict(wool=(.80, .73, .60), linen=(.66, .58, .46), edge=(.60, .54, .43), pants=(.22, .155, .105), wraps=(.40, .31, .22), belt=(.23, .175, .165)),
        extra="salli_markkina", pants=WOOL, hide=["C_Jersey"],
        drop=[("C_Wool", (0, -17, 717)), ("C_Leather", (0, -15, 1005)), ("C_Leather", (23, -12, 1242)), ("C_Metal", (0, -174, 1005))]),
    "seppa_markkina": dict(
        file="marketfolk.glb", base="char_seppa_markkina", hem=590, seed=138, own=("C_Wool", "M_MK_Trim_pk"), blouse=1.05,
        tint=dict(wool=(.080, .130, .285), linen=(.74, .66, .53), pants=(.21, .20, .19), wraps=(.42, .35, .27), belt=(.23, .175, .165), cloak=(.095, .098, .115)),
        trim=RAITA, extra="seppa_markkina", pants=WOOL, hide=["C_Wool", "M_MK_Trim_pk", "C_Jersey", "C_Plain"],
        drop=[("C_Leather", (0, -43, 1600)), ("C_Leather", (0, -15, 1005)), ("C_Leather", (-157, -148, 920)), ("C_Metal", (0, -178, 1005)), ("C_Metal", (-149, -156, 843)), ("C_Metal", (-165, -141, 1001)), ("C_Metal", (-176, -73, 1449)), ("C_Metal", (-177, -74, 1449)), ("C_Wood", (-170, -136, 1041))]),
}
# Aikuisilla on sama luuranko ja vartalo, joten hihan säteet ja vyötärö ovat urhon; oma vanha hiha antaa vain pituuden.
SAME = dict(zb=1005, sx=1., sy=1., belt=(171, 137, -27), sleeve=("C_Hessian", "C_Trim_tri"), poses=("kyla",), shoes="kengat_hero", trim=None, cloth=WOOL, pants=LINEN, leg="C_Jersey")
FOLK = {h: SAME | c for h, c in FOLK.items()}


# ---------- tekstuurit ----------
def image(name, data, color):
    h, w = data.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.colorspace_settings.name = "sRGB" if color else "Non-Color"
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = clamp(data)
    im.pixels.foreach_set(px.ravel())
    im.update()
    im.pack()
    return im


def material(name, rgb, height, rough, metal=0., strength=1.):
    """Väri sRGB-tavuina ja korkeus pikseleinä. Karheus on vakio: kaksi kuvaa materiaalia kohti riittää."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    bs = t.nodes["Principled BSDF"]
    dx, dy = [(np.roll(height, 1, a) - np.roll(height, -1, a)) * .5 * strength for a in (1, 0)]
    N = np.stack((dx, dy, np.ones_like(height)), -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    for key, data, col in (("Color", rgb / 255, True), ("Normal", N * .5 + .5, False)):
        node = t.nodes.new("ShaderNodeTexImage")
        node.image = image(f"{name}_{key}", data, col)
        if col:
            t.links.new(node.outputs[0], bs.inputs["Base Color"])
        else:
            nm = t.nodes.new("ShaderNodeNormalMap")
            t.links.new(node.outputs[0], nm.inputs["Color"])
            t.links.new(nm.outputs[0], bs.inputs["Normal"])
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    m.use_backface_culling = False
    return m


def weave(n, threads, seed, twill):
    """Lankakudos: jokaisella langalla oma sävy ja paksuus. Palauttaa korkeuden 0..1, lankojen sävyn ja kohinafunktion."""
    rng = np.random.default_rng(seed)
    noise = field(n, rng)
    v, u = (np.indices((n, n), dtype=np.float32) + .5) / n
    x = threads * u + .16 * noise(17, 7) + .07 * noise(83, 35)
    y = threads * v + .16 * noise(7, 17) + .07 * noise(35, 83)
    i, j = np.floor(x).astype(int) % threads, np.floor(y).astype(int) % threads
    fx, fy = x % 1 - .5, y % 1 - .5
    if twill:                                                 # 2/2-toimikas, vako vaihtaa suuntaa 16 langan välein
        k = np.where((i // 16) % 2 == 0, i + j, i - j) % 4
        over = k < 2
        edge = np.where((k == 0) | (k == 2), 1, -1)
    else:
        over, edge = (i + j) % 2 == 0, 0 * i
    wx, wy = np.sqrt(np.maximum(0, 1 - (fx * 1.92) ** 2)), np.sqrt(np.maximum(0, 1 - (fy * 1.92) ** 2))
    bend_w, bend_f = 1 - .34 * (fy * 1.7) ** 2, 1 - .34 * (fx * 1.7) ** 2
    h = np.where(over, wx * bend_w, wy * bend_f)
    tw, tf = rng.normal(0, 1, threads), rng.normal(0, 1, threads)
    # Langan sävy vaihtuu matkan varrella: koko kuvan läpi jatkuva sävy näyttäisi ruutukankaalta.
    tone = np.where(over, .3 * tw[i] + noise(threads, 9), .3 * tf[j] + noise(9, threads))
    ply = np.where(over, np.sin(TAU * (y * 1.5 + fx * .9)), np.sin(TAU * (x * 1.5 + fy * .9)))
    return h, tone, ply, noise


def wool():
    """Karkea harmaantuva villa, 160 lankaa / 600 mm (toimikkaan vako kuten hero_wool). Vaaleampia ja tummempia kuituja, jotta tummakin sävy elää."""
    n = 1024
    h, tone, ply, noise = weave(n, 160, 451, True)
    fuzz, fuzz2 = noise(n), noise(n // 2)
    fibre = clamp(noise(300, 90) + .8 * fuzz - 1.5) + clamp(noise(90, 300) + .8 * fuzz - 1.5)
    dark = clamp(noise(260, 70) + .7 * fuzz2 - 1.5) + clamp(noise(70, 260) + .7 * fuzz2 - 1.5)
    dye = noise(6) + .7 * noise(18) + .55 * noise(47)
    k = .74 + .27 * h + .05 * tone + .03 * ply + .07 * fuzz + .024 * dye + .40 * fibre - .22 * dark
    rgb = 201 * (k / k.mean())[..., None] ** .82 * np.array([1., .995, .985])
    return rgb, 1.15 * h + .16 * ply + .26 * fuzz + .55 * fibre


def linen():
    n = 512
    h, tone, ply, noise = weave(n, 90, 61, False)
    slub = np.maximum(clamp(noise(12, 90) - 1.2), clamp(noise(90, 12) - 1.2))
    k = .76 + .27 * h + .05 * tone + .03 * noise(n) + .035 * noise(6) + .10 * slub
    return 214 * (k / k.mean())[..., None] ** .8 * np.array([1., .985, .95]), 1.0 * h + .12 * noise(n) + .4 * slub


def wrap_maps():
    """Kääreen villapalttina: kaistaleen suuntaisia (u) vetopoimuja ja hapsuinen reunalanka joka kierroksella."""
    n = 512
    h, tone, ply, noise = weave(n, 72, 62, False)
    crease = noise(4, 17) + .5 * noise(7, 33)
    k = .74 + .30 * h + .06 * tone + .035 * noise(n) + .045 * noise(7) + .012 * crease
    return 212 * (k / k.mean())[..., None] ** .8 * np.array([1., .98, .93]), .95 * h + .12 * noise(n) + .22 * crease


def bark_maps():
    """Tuohipunos: vinot, noin 28 mm leveät tuohiliuskat vuoroin päällä ja alla. Liuskojen välissä on tumma rako."""
    n = 512
    noise = field(n, np.random.default_rng(77))
    v, u = (np.indices((n, n)) + .5) / n
    p, q = 4 * (u + v), 4 * (u - v)                            # kokonaisluvut: kuvio jatkuu saumatta
    i, j = np.floor(p).astype(int), np.floor(q).astype(int)
    over = (i + j) % 2 == 0
    across, along = np.where(over, q % 1, p % 1) - .5, np.where(over, p % 1, q % 1) - .5
    edge = clamp((.5 - np.abs(across)) / .10) * clamp((.5 - np.abs(along)) / .06)
    tone = np.random.default_rng(8).uniform(-1, 1, (2, 4))[over.astype(int), np.where(over, j, i) % 4]
    streak = np.where(over, noise(9, 120), noise(120, 9))      # tuohen vaakajuovat liuskan suunnassa
    k = (.42 + .58 * edge) * (1 + .13 * tone + .05 * streak + .04 * noise(12)) * (1 - .25 * along ** 2)
    return 225 * np.clip(k, .1, 1.12)[..., None] * np.array([1., .93, .80]), 5 * edge * (1 - .5 * (2 * along) ** 2) + .15 * streak


def leather():
    """Vaalea nahan pohja: vyö, tuppi, kahva ja esiliina saavat ruskeansa verteksiväristä."""
    rgb, h, _ = tile_maps("leather", 512, seed=433)
    v, u = np.indices((512, 512)) / 512                       # hero_surfaces piirtää jatkosauman: tässä se näkyisi viiruna esiliinassa
    seam = np.exp(-np.abs((u - .08 * np.sin(6.283 * v) + .5) % 1 - .5) * 170)
    rgb, h = rgb + 54 * seam[..., None], h + .8 * seam
    lum = rgb.mean(-1, keepdims=True) / rgb.mean()
    noise = field(512, np.random.default_rng(5))
    scuff = clamp(noise(40, 190) + .5 * noise(512) - 1.5)[..., None]
    return np.array([205, 160, 122]) * np.clip(lum, .45, 1.5) ** .45 + 38 * scuff, h * 1.6


def trim_atlas():
    """Lautanauhat ja neulos, 1024 x 1024: kuusi nauhariviä, U = 8 nauhan korkeutta, 32 lankaa korkeudella. Kuvio lasketaan langoittain."""
    W, H, q = 1024, 1024, 32
    v, u = (np.indices((H, W)) + .5) / [[[H]], [[W]]]
    noise = field(1024, np.random.default_rng(77))
    crop = lambda a: a[:H, :W]
    fuzz, blot = crop(noise(1024)), crop(noise(37, 11))
    row = np.floor(v * ROWS).astype(int)
    y = (v * ROWS % 1 - .5) / .94
    x = u * 8
    xs, ys = (np.floor(x * q) + .5) / q, (np.floor(y * q) + .5) / q
    red, deep, flax = np.array([128, 33, 27.]), np.array([92, 24, 22.]), np.array([214, 199, 164.])
    ochre, blue, brown, green = np.array([196, 138, 52.]), np.array([44, 62, 92.]), np.array([74, 52, 38.]), np.array([62, 74, 48.])
    ay = np.abs(ys)
    on = lambda m: m.astype(float)
    per = lambda n, o=0.: np.abs((xs * n / 8 + o) % 1 - .5) * 2 # 0..1..0, n toistoa kuvassa
    out = np.zeros((H, W, 3))
    relief = np.zeros((H, W))

    def put(r, ground, layers):
        m = row == r
        c = np.broadcast_to(ground, (H, W, 3)).copy()
        e = np.zeros((H, W))
        for mask, colour in layers:
            c[mask > 0] = colour
            e = np.where(mask > 0, 1, e)
        out[m], relief[m] = c[m], e[m]
    # 0 urho: punainen, luonnonvalkoinen siksak ja kolmioiden sisällä piste; reunoissa vaalea lanka.
    t = per(12)
    zig = np.abs(ys - (t - .5) * .46)
    dots = (np.abs(per(12) - 1) < .20) & (np.abs(ys + .19) < .05) | (per(12) < .20) & (np.abs(ys - .19) < .05)
    put(SIKSAK, red, [(on(zig < .062), flax), (on(dots), flax), (on(np.abs(ay - .385) < .028), flax), (on(ay > .44), deep)])
    # 1 tietäjä: punainen, vaaleat sisäkkäiset vinoneliöt ja vinoristit välissä.
    d = per(10) * .42 + ay * 1.0
    put(NELIO, red, [(on((d > .17) & (d < .29)), flax), (on(d < .07), flax), (on((1 - per(10)) * .42 + ay < .10), flax),
                     (on(np.abs(ay - .39) < .03), flax), (on(ay > .44), deep)])
    # 2 kauppias: kultakeltainen, tummanpunaiset vinoneliöt.
    d = per(8) * .55 + ay
    put(KULTA, ochre * 1.08, [(on((d > .17) & (d < .30)), deep), (on(d < .07), deep), (on(np.abs(ay - .375) < .03), brown), (on(ay > .455), brown)])
    # 3 luonnonvalkoinen, punaiset vinoneliöt.
    d = per(12) * .40 + ay
    put(PELLAVA, flax * .97, [(on((d > .12) & (d < .27)), red), (on((1 - per(12)) * .40 + ay < .08), red), (on(np.abs(ay - .38) < .04), red), (on(ay > .45), flax * .8)])
    # 4 sälli ja lapsi: sininen, vaalea katkosiksak.
    put(SINI, blue, [(on(np.abs(ys - (per(16) - .5) * .34) < .07), flax), (on(np.abs(ay - .34) < .03), red), (on(ay > .42), blue * .7)])
    # 5 seppä: kapeita ruskean ja okran raitoja, vino lankakuvio.
    put(RAITA, brown * 1.25, [(on(ay < .05), ochre), (on((np.abs(ay - .2) < .05) & (per(32) > .5)), flax * .85), (on(np.abs(ay - .36) < .04), red), (on(ay > .44), brown)])
    fx, fy = x * q % 1 - .5, y * q % 1 - .5
    slant = np.where(np.floor(y * q) % 2 == 0, 1, -1)
    th = np.sqrt(np.maximum(0, 1 - (1.85 * (fy)) ** 2)) * (.78 + .22 * np.cos(TAU * (fx + slant * fy * .8)))
    wear = 1 - .10 * clamp(blot - .4)
    rgb = out * ((.70 + .40 * th + .05 * fuzz) * wear)[..., None]
    # Neulos: joustinneule, 12 silmukkaa kuvassa (kaksi oikein, yksi syvä nurja väli) ja V:n muotoiset silmukat.
    knit = v * ROWS >= 6
    cx = u * 48 % 1 - .5
    rib = np.where((np.floor(u * 48) % 3) == 2, .0, 1.)
    sy = (v * ROWS - 6) * 11 - np.abs(cx) * 1.1
    loop = np.sqrt(np.maximum(0, 1 - (1.75 * (np.abs(cx) - .25) * 2) ** 2)) * (.55 + .45 * np.cos(TAU * sy))
    kh = np.where(rib > 0, .45 + .55 * loop, .18 + .16 * np.cos(TAU * (sy + .5)))
    lin = .60 + .42 * kh + .05 * fuzz + .03 * blot
    rgb = np.where(knit[..., None], 205 * lin[..., None] * np.array([1., .99, .97]), rgb)
    return rgb, np.where(knit, 3.4 * kh + .3 * fuzz, 1.1 * th + .55 * relief + .12 * fuzz)


def bronze():
    rgb, h, _ = tile_maps("iron", 256, seed=329)
    lum = rgb.mean(-1, keepdims=True) / rgb.mean()
    return np.array([203, 152, 84]) * np.clip(lum, .5, 1.4) ** .7, h * .7


def materials():
    m = {WOOL: material(WOOL, *wool(), .93), LINEN: material(LINEN, *linen(), .92), TRIM: material(TRIM, *trim_atlas(), .88),
         LEATHER: material(LEATHER, *leather(), .62), BRONZE: material(BRONZE, *bronze(), .40, 1.), WRAPS: material(WRAPS, *wrap_maps(), .93),
         BARK: material(BARK, *bark_maps(), .75)}
    return m


def linear_mean(mat):
    im = bpy.data.images[mat + "_Color"]
    a = np.zeros(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(-1, 4)[:, :3]
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).mean(0)


# ---------- verkko ----------
class Part(P.Part):
    """pohja_dress-osa, jossa jokaisella verteksillä on lisäksi hahmon oma väri."""

    def __init__(self, tint=(1, 1, 1)):
        super().__init__()
        self.tint, self.K, self.rings = tint, [], {}

    def verts(self, Q, W, C):
        b = super().verts(Q, W, C)
        self.C[-1] = np.array(self.C[-1])                      # cavity muuttaa sävyä jälkikäteen
        self.K.append(np.broadcast_to(np.asarray(self.tint, float), (self.n - b, 3)))
        return b

    def colour(self):
        return np.concatenate(self.K) * np.clip(self.arrays()[2], .6, 1)[:, None]


def band(part, Q, W, C, row, closed, flip=False, rev=False, width=None, v=None):
    """Koristenauha atlaksen riviltä. Kuvio säilyttää mittasuhteensa: U = matka / (8 x nauhan korkeus)."""
    old = part.tint
    part.tint = (1, 1, 1) if row is not None else part.plain[0]
    R = np.concatenate([Q, Q[:, :1]], 1) if closed else Q
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=1), axis=-1).mean(0))]
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=-1).mean(1))]
    if row is None:                                           # sileä reunakaitale omasta kankaasta
        t = TILE[part.plain[1]]
        part.grid(Q, W, C, part.plain[1], lambda i, j: (u[j] / t, d[i] / t), closed, flip, "kaitale")
        part.tint = old
        return
    if v is None:
        v = d / d[-1]
    u = u / ((width or d[-1]) * 8)
    if closed:                                                # tasan täysiä kuvioita ympäri
        u *= max(1, round(u[-1] * 12)) / 12 / u[-1]
    v = np.asarray(v, float)
    v = 1 - v if rev else v
    v = (row + .03 + .94 * v) / ROWS
    part.grid(Q, W, C, TRIM, lambda i, j: (u[j], v[i]), closed, flip, "nauha")
    part.tint = old


def rings(part, Q, W, C, mat, tile, seams, iters=60, tag="helma", flip=False):
    W = np.broadcast_to(W, Q.shape[:2] + (len(P.BONES),))
    P.ring_quads(part, Q, W, C, mat, tile, seams, iters, tag, flip)


class FolkArm(P.Arm):
    def sample(self):
        self.ds = np.arange(0, self.Lu + self.Lf + 60, 8.)
        self.th = np.arange(24) / 24
        self.R, self.end = self.rays(self.body.woolob, self.body.cfg["sleeve"], 8)
        if "own" in self.body.cfg:
            self.end = self.rays(self.body.base, self.body.cfg["own"], 8)[1] + self.body.cfg.get("longer", 0)
        self.K, _ = self.rays(self.body.base, ("C_Skin",), 20, outer=True)

    def drape(self, th, d):
        """Olkavarren kaksi pitkää loivaa vinoa poimua: kapea harja, leveä laakso. Ei renkaita käsivarren ympäri."""
        th, d = np.broadcast_arrays(np.asarray(th, float), np.asarray(d, float))
        r = np.zeros(th.shape)
        # (kulma olalla, kulma kyynärpäässä, alku, loppu, korkeus): 0 kainalo, .25 edessä, .5 ulkona, .75 takana
        for a0, a1, d0, d1, h in ((.44, .20, 60, self.Lu - 25, 7.), (.62, .86, 95, self.Lu + 5, 6.)):
            f = np.clip((d - d0) / (d1 - d0), 0, 1)
            x = ((th - lerp(a0, a1, f) + .5) % 1 - .5) * TAU * 62
            r += h * (pulse(x, 13) - .28 * pulse(np.abs(x) - 34, 20)) * smooth(0, .22, f) * smooth(1, .75, f)
        return r

    def folds(self, th, d, cuff):
        """Terävähköt vinot rypyt vain kyynärtaipeen sisäpuolella ja matala epätasainen kasauma ranteen yllä."""
        th, d = np.broadcast_arrays(np.asarray(th, float), np.asarray(d, float))
        r = self.drape(th, d)
        long = float(smooth(90, 170, cuff - self.Lu))
        m = .0 if self.sg > 0 else .045                       # puolet eivät ole peilikuvia
        # (paikka kyynärpäästä, vinous mm / kierros, keskikulma, kaaren puolileveys, korkeus)
        for x0, slope, mid, wide, h in ((-30, 150, .20, .17, 8.5), (6, -115, .30, .15, 9.5), (37, 95, .19, .13, 6.5)):
            q = (th - mid - m + .5) % 1 - .5
            x = d - self.Lu - x0 - self.sg * 6 * m / .045 - slope * q
            r += h * (pulse(x, 9.5) - .25 * pulse(np.abs(x) - 24, 14)) * smooth(wide, wide * .35, np.abs(q))
        for x0, slope, mid, wide, h in ((-78, -80, .55, .30, 4.5), (-50, 70, .12, .34, 5.5)):
            q = (th - mid + 2 * m + .5) % 1 - .5
            x = d - cuff - x0 - slope * q
            r += long * h * (pulse(x, 11) - .2 * pulse(np.abs(x) - 26, 14)) * smooth(wide, wide * .4, np.abs(q))
        return r + long * 3.5 * pulse(d - cuff + 50, 26) * (.7 + .3 * np.sin(TAU * th + 1))


P.Arm = FolkArm


class Folk(P.Body):
    """Vartalo, jossa villanuttu on päällimmäisenä: painava karkea kangas laskeutuu hartioilta ja pussittaa vyön yli."""

    def torso_w(self, c, s_):
        """Etumus: lantion ja selkärangan välinen siirtymä tasaisesti rintaan asti, ettei kangas käänny kumarruksessa päällekkäin."""
        W = super().torso_w(c, s_)
        c, s_ = np.broadcast_arrays(np.asarray(c, float), np.asarray(s_, float))
        z = self.S(c, s_)[..., 2]
        ch, sp = self.b["chest"][2], self.b["spine"][2]
        hi, si, ci = [P.BONES.index(x) for x in ("hips", "spine", "chest")]
        a = np.clip((z - self.zb - 8) / (1.15 * (ch - self.zb)), 0, 1)
        b = np.clip((z - sp - .1 * (ch - sp)) / (ch + 75 * self.k - sp), 0, 1)
        m = W[..., hi] + W[..., si] + W[..., ci]
        f = smooth(.30, .14, np.abs((c + .5) % 1 - .5))
        for q, v in ((hi, 1 - a), (si, a * (1 - b)), (ci, a * b)):
            W[..., q] = lerp(W[..., q], m * v, f)
        # Hartia: käsivarren osuus alkaa läheltä kaulaa ja kasvaa 14 cm:n matkalla, jotta nouseva käsi ei taita kangasta levyksi.
        p = self.S(c, s_)
        sh = self.b["upper_arm_L"]
        a = .5 * smooth(.30, 1.20, np.abs(p[..., 0]) / sh[0]) * smooth(sh[2] - 250 * self.k, sh[2] - 40 * self.k, z) * (1 - self.bil(self.sk_a, c, s_)[..., 0])
        for s1, side in (("L", p[..., 0] > 0), ("R", p[..., 0] <= 0)):
            i = P.BONES.index("upper_arm_" + s1)
            add = np.maximum(a - W[..., i], 0) * side
            W = W * (1 - add / np.maximum(1 - W[..., i], 1e-6))[..., None]
            W[..., i] = np.where(add > 0, a, W[..., i])
        return W

    def pleats(self):
        if not hasattr(self, "pl"):
            rng = np.random.default_rng(self.cfg["seed"] + 6)
            n = 12
            gap = rng.uniform(.62, 1.5, n)
            x = np.cumsum(gap) / gap.sum()
            self.pl = dict(n=n, x=np.r_[0, x], amp=rng.uniform(.55, 1.15, n), drift=rng.uniform(-.012, .012, n), end=rng.uniform(.25, 1, n))
        return self.pl

    def pleat_cols(self, t=0.):
        """Helman sarakkeet korkeudella t: pohja, kylki ja harja osuvat verteksiin myös, kun laskos vaeltaa sivulle."""
        p = self.pleats()
        x = p["x"] + np.r_[p["drift"], p["drift"][0]] * t
        return np.concatenate([a + (b - a) * np.array([0, .13, .30, .5, .70, .87]) for a, b in zip(x, x[1:])])

    def fold(self, c, t, soft=.8):
        """Laskosten korkeus -1..1 (harja leveä, pohja kapea). Osa laskoksista kuolee ennen helmaa."""
        p = self.pleats()
        c, t = np.broadcast_arrays(np.asarray(c, float), np.asarray(t, float))
        out = np.zeros(c.shape)
        x0 = p["x"][:-1] - p["x"][0]
        for i in range(p["n"]):
            a = x0[i] + p["drift"][i] * t
            j = (i + 1) % p["n"]
            b = x0[j] + (1 if j == 0 else 0) + p["drift"][j] * t
            q = (c - a) % 1
            w = b - a
            m = q < w
            f = np.sin(PI * np.clip(q / w, 0, 1))
            f = (np.sqrt(f * f + .035) - .187) / .83
            f = f ** soft                                      # pohja pyöristyy: villa ei taitu veitsenteräksi
            live = p["amp"][i] * (1 - .75 * smooth(p["end"][i] * .55, p["end"][i] + .2, t) * (p["end"][i] < .8))
            out = np.where(m, (1.75 * f - 1) * np.minimum(live * np.clip(w * p["n"], .6, 1.3), .92), out)
        return out

    def skirt(self, c, z, inset=0, seed=0, wool=0.):
        c, z = np.broadcast_arrays(np.asarray(c, float), np.asarray(z, float))
        cfg = self.cfg
        zt = self.zb - 20
        t = np.clip((zt - z) / (zt - cfg["hem"]), 0, 1.05)
        W0, D0, y0 = cfg["belt"]
        flare = cfg.get("flare", (70, 60))
        e = t ** .62
        W, D = W0 + 2 + e * flare[0] * cfg["sx"], D0 + 2 + e * flare[1] * cfg["sy"]
        cy = y0 + 38 * cfg["sy"] * t ** .8
        flat = np.stack([W.ravel(), D.ravel(), cy.ravel()], -1)
        U, inv = np.unique(np.round(flat, 4), axis=0, return_inverse=True)
        inv, cr = inv.ravel(), c.ravel()
        PP, T = np.zeros((len(cr), 2)), np.zeros((len(cr), 2))
        for k, (w, d, y) in enumerate(U):
            m = inv == k
            PP[m] = P.section(cr[m], w, d, y, 2.25)[0]
            T[m] = P.section(cr[m] + 1e-3, w, d, y, 2.25)[0] - P.section(cr[m] - 1e-3, w, d, y, 2.25)[0]
        T = unit(T).reshape(c.shape + (2,))
        n = np.stack([T[..., 1], -T[..., 0]], -1)
        f = self.fold(c, t)
        self.crease = f
        r = f * lerp(13, 17, t) * smooth(-.02, .12, t) + 7 * smooth(0, .12, t)
        r = r + 7 * smooth(.2, 1, t) * wave(c, cfg["seed"] + 8, (2, 3, 5), (.5, .5, .3))
        r = r - np.asarray(inset, float)
        p = PP.reshape(c.shape + (2,)) + n * r[..., None]
        zz = z + t * (4.0 * np.sin(TAU * (2 * c + .2)) + 3.0 * np.sin(TAU * (3 * c + .6)) - 2.2 * f)
        return np.concatenate([p, zz[..., None]], -1)

    def drape(self, c, seed):
        ov, bul = super().drape(c, seed)
        c = np.asarray(c, float)
        side, back = np.sin(TAU * c) ** 2, np.maximum(0, -np.cos(TAU * c))
        g = self.cfg.get("blouse", 1.)
        return ov * g + 4 * side + 4 * back, (bul + 1 + 4 * side + 5 * back) * g

    def waist(self, c, i, seed, off=0, wool=0.):
        """Esiliinan alla (|c| < flat) nuttu ei pussita: nahka painaa sen vyötä vasten."""
        p = super().waist(c, i, seed, off, wool)
        if "flat" in self.cfg:
            c = np.asarray(c, float)
            q = np.abs((c + .5) % 1 - .5)
            p0, n = self.belt(c, 0)
            r = ((p[..., :2] - p0) * n).sum(-1)
            p[..., :2] -= n * (np.maximum(r, 0) * .97 * smooth(self.cfg["flat"] + .05, self.cfg["flat"] - .03, q))[..., None]
        return p

    def bodice(self, c, s, seed, off=0, wool=0.):
        """Lisää pohjan pintaan vyöstä nousevat poimut, kainaloiden vedot ja hartialta laskeutuvan kankaan."""
        p = super().bodice(c, s, seed, off, wool)
        c, s = np.broadcast_arrays(np.asarray(c, float), np.asarray(s, float))
        h = (self.bil(self.SP, c, s)[..., 2] - self.zb) / self.k
        n = unit(self.bil(self.SN, c, s))
        front, back = np.maximum(0, np.cos(TAU * c)), np.maximum(0, -np.cos(TAU * c))
        side = np.abs(np.sin(TAU * c))
        g = self.fold(c + .03 * np.sin(TAU * 2 * c + 1) * h / 200, .2 + 0 * h)
        d = 14 * g * smooth(38, 75, h) * smooth(300, 110, h)
        # Kolme vinoa vetoa kummastakin kainalosta kohti vyön keskustaa, edessä ja takana eri paikoissa.
        x = np.where(((c + .5) % 1 - .5) > 0, 1, -1) * 1.
        q = side
        for k_, (h0, sl, am, wd) in enumerate(((268, 150, 16., 28), (200, 175, 14., 28))):
            for face, fs, sh in ((front, 1, 0), (back, 1, 22)):
                line = h - (h0 + sh + 13 * x * (k_ - .5)) + sl * (1 - q)
                d += am * (pulse(line, wd) - .5 * pulse(line - 1.8 * wd, wd)) * smooth(.08, .45, q) * smooth(1.0, .82, q) * (face > .02)
        return p + n * d[..., None]


# ---------- lähtöaineisto ----------
def components(ob, V):
    """Vanhan mallin irtokappaleet materiaaleittain samoin kuin peli ne laskee (sama paikka 1e-4 m)."""
    me = ob.data
    names = [m.name.split(".")[0] for m in me.materials]
    out = []
    for mi, nm in enumerate(names):
        F = [p for p in me.polygons if p.material_index == mi]
        ids, up = {}, []
        at = {}
        for p in F:
            for i in p.vertices:
                k = tuple(int(round(x * 10)) for x in V[i])
                if k not in ids:
                    ids[k] = len(up)
                    up.append(len(up))
                at[i] = ids[k]

        def top(i):
            while up[i] != i:
                up[i] = up[up[i]]
                i = up[i]
            return i
        for p in F:
            for i in p.vertices[1:]:
                up[top(at[i])] = top(at[p.vertices[0]])
        groups = {}
        for p in F:
            groups.setdefault(top(at[p.vertices[0]]), []).append(p.index)
        for g in groups.values():
            q = V[sorted({i for f in g for i in me.polygons[f].vertices})]
            out.append(NS(mat=nm, faces=g, lo=q.min(0), hi=q.max(0), mid=(q.min(0) + q.max(0)) / 2))
    return out


def weights_of(ob, names):
    gi = [names.index(g.name.split(".")[0]) if g.name.split(".")[0] in names else -1 for g in ob.vertex_groups]
    W = np.zeros((len(ob.data.vertices), len(names)))
    for v in ob.data.vertices:
        for g in v.groups:
            if gi[g.group] >= 0:
                W[v.index, gi[g.group]] += g.weight
    return W / np.maximum(W.sum(1, keepdims=True), 1e-6)


def with_halves(M, joints):
    """Lisää apuluiden matriisit: puolet olkaluun kierrosta rintakehän suhteen, sama nivel. M (23, 4, 4) metreinä."""
    ch, out = M[P.BONES.index("chest")], [M]
    for s in "LR":
        D = np.linalg.inv(ch) @ M[P.BONES.index("upper_arm_" + s)]
        q = Matrix(D[:3, :3].tolist()).to_quaternion()
        R = np.eye(4)
        R[:3, :3] = np.array(Quaternion().slerp(q, .5).to_matrix())
        a = joints["upper_arm_" + s] * .001
        moved = D[:3, :3] @ a + D[:3, 3]                      # nivel itse ei juuri liiku, mutta pieni siirtymä seuraa mukana
        R[:3, 3] = moved - R[:3, :3] @ a
        out.append((ch @ R)[None])
    return np.concatenate(out)


def split_shoulder(W, X, joints):
    """Käsivarren osuus a jaetaan ketjuun rintakehä - apuluu - käsivarsi: a = 0,5 on kokonaan apuluun. Etuolka
    puristuu, kun käsi nousee: siellä noin puolet pysyy suorana sekoituksena, joka painuu niveltä kohti eikä taitu levyksi."""
    arms = [[P.BONES.index(n + s) for n in ("upper_arm_", "forearm_", "hand_")] for s in "LR"]
    a = [W[:, i].sum(1) for i in arms]
    t = np.maximum(a[0], a[1])
    out = W * (np.maximum(0, 1 - 2 * t) / np.maximum(1 - t, 1e-6))[:, None]
    for k, i in enumerate(arms):
        own = a[k] >= a[1 - k]
        out[:, i] = W[:, i] * (np.maximum(0, 2 * a[k] - 1) / np.maximum(a[k], 1e-6) * own)[:, None]
        out[:, P.BONES.index(HALF[k])] = (1 - np.abs(2 * a[k] - 1)) * own
    y, z = X[:, 1] - joints["upper_arm_L"][1], X[:, 2] - joints["upper_arm_L"][2]
    h = 1 - np.maximum(.55 * smooth(-15, -60, y) * smooth(-190, -90, z), .10 * smooth(10, 60, z))[:, None]
    out = h * out + (1 - h) * W
    return out / out.sum(1, keepdims=True)


def load(which):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    files, folk = {}, {}
    own = json.loads(POSES.read_text()) if POSES.exists() else {}
    fight = json.loads((HERE / "pohja_poses.json").read_text())
    for f in sorted({FOLK[h]["file"] for h in which} | {"shoes.glb", "characters.glb"}):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / "assets" / f))
        files[f] = [o for o in bpy.data.objects if o not in before]
    for h in which:
        cfg = FOLK[h]
        base = next(o for o in files[cfg["file"]] if o.name.split(".")[0] == cfg["base"])
        k = 1 / cfg.get("scale", 1.)
        if k != 1:
            base.data.transform(Matrix.Scale(k, 4))
        src = base.find_armature()
        P.BONES[:] = [b.name for b in src.data.bones]
        assert len(P.BONES) == 23, h
        P.BONES.extend(HALF)
        rig = NS(data=NS(bones=[NS(name=b.name, head_local=np.array(b.head_local) * k) for b in src.data.bones]))
        cfg = dict(cfg, mail=None)
        model = next(o for o in files["characters.glb"] if o.name.split(".")[0] == "char_urho") if k == 1 else base
        B = Folk(h, rig, (base, model, base), cfg)
        B.src, B.files, B.kk = src, files, 1 / k
        B.slit = B.S(np.array(0.), np.array(B.S1))[2] - 118 * B.k
        B.baseP = np.array([v.co for v in base.data.vertices]) * 1000
        B.baseW = weights_of(base, P.BONES)
        B.comps = components(base, B.baseP)
        B.poses = {}
        for key in cfg["poses"]:
            data = fight["pohja"] if key == "pohja" else own.get(h, {})
            for n, v in data.items():
                M = np.array([np.array(v[b]).reshape(4, 4) for b in P.BONES[:23]])
                M[:, :3, 3] *= k
                M = with_halves(M, B.b)
                B.poses[n if key == "pohja" else "k_" + n] = M
        B.drop = []
        for mat, mid in cfg["drop"]:
            mid = np.array(mid) * k
            c = min((c for c in B.comps if c.mat == mat), key=lambda c: np.linalg.norm(c.mid - mid))
            assert np.linalg.norm(c.mid - mid) < 6, (h, mat, mid, c.mid)
            B.drop.append(c)
        if cfg.get("shoes"):
            B.drop += [c for c in B.comps if c.mat == "C_Leather" and (c.hi[2] < 160 and c.lo[2] < 10 or cfg.get("boots") and c.hi[2] < 335)]
        me = base.data
        names = [m.name.split(".")[0] for m in me.materials]
        skin = sorted({i for p in me.polygons if names[p.material_index] == "C_Skin" for i in p.vertices})
        B.skinF = [tuple(p.vertices) for p in me.polygons if names[p.material_index] == "C_Skin"]
        B.skin_arm = {}
        for s, sg in (("L", 1), ("R", -1)):
            a = B.arms[s]
            q = [i for i in skin if B.baseP[i, 0] * sg > B.b["upper_arm_L"][0] and B.baseP[i, 2] < B.b["upper_arm_L"][2] and
                 (B.baseP[i] - a.B) @ a.f < a.end - a.Lu - 3]
            B.skin_arm[s] = (B.baseP[q], B.baseW[q])
        B.shoe = shoe_shaft(B) if cfg.get("shoes") else None
        folk[h] = B
    return folk


# ---------- vaatteet ----------
def tunic(B, T):
    """Nuttu yhtenä pintana: vartalo, kädentiet, hihat ja helma, sitten kirjaillut nauhat."""
    cfg, row, cloth = B.cfg, B.cfg["trim"], B.cfg["cloth"]
    part = Part(T["wool"])
    part.plain = (T.get("edge", T["wool"]), cloth)
    sd = cfg["seed"]
    n = 60
    n_torso = n
    c = np.arange(n) / n
    ring = lambda c: B.S1 - 26 * np.maximum(0, np.cos(TAU * np.asarray(c))) ** 4 * B.k + 0 * np.asarray(c)
    band_h = BAND * .95

    def sleeve(side):
        arm = B.arms[side]
        cuff = arm.end - 1

        def rad(th, d):
            th, d = np.broadcast_arrays(np.asarray(th, float), np.asarray(d, float))
            old = arm.radius(th, d)
            mean = arm.radius(np.arange(24) / 24, d[..., None]).mean(-1)
            hang = 5 * np.maximum(0, np.cos(TAU * th)) * smooth(60, 160, d)     # hiha roikkuu alapuolella väljempänä
            r = lerp(mean, old, .7) - 2.5 + hang + arm.folds(th, d, cuff)
            r = np.maximum(r, arm.skin(th, d) + 5)
            return lerp(r, old, smooth(cuff - 46, cuff - band_h - 2, d))
        return arm, arm.Lu - 118, cuff, rad

    def upper_drape(Q, th, t, arm):
        """Pitkät poimut alkavat hihan juuresta samasta kaavasta, jota alempi hiha jatkaa."""
        Q = Q.copy()
        for i in range(1, len(t) - 1):
            d = np.maximum((Q[i] - arm.A) @ arm.u, 0)
            Q[i] += unit(Q[i] - Q[i].mean(0)) * (arm.drape(th, d) * smooth(0, .5, t[i]))[:, None]
        return Q

    def upper(out, store=None, fix=None):
        loops = P.torso_part(B, out, cloth, n, ring(c), sd, 0., 1., (6, 3), TILE[cloth], edge=4., store=store, fix=fix)
        ends = {}
        for side in "LR":
            arm, ds, cuff, rad = sleeve(side)
            n0 = out.n
            ends[side] = P.sleeve_top(B, out, side, loops[side], cloth, ds, rad, 5, TILE[cloth], extra=lambda Q, th, t, arm=arm: upper_drape(Q, th, t, arm), store=store, fix=fix)
            out.rings[side] = [np.arange(n0 + i * len(loops[side][0]), n0 + (i + 1) * len(loops[side][0])) for i in range(6)]
        return ends
    st = {}
    upper(Part(), store=st)
    fx = P.soften(st, 4, 5, it=60, itw=150, lock=True)
    ends = upper(part, fix=fx)
    torso_n = len(part.F)
    for side in "LR":
        arm, ds, cuff, rad = sleeve(side)
        Pt, Wt = ends[side]
        m = Pt.shape[1]
        th = np.arange(m) / m
        d = np.r_[ds, ds + 32, np.linspace(arm.Lu - 56, arm.Lu + 60, 12)]
        last = cuff - band_h
        if cuff > arm.Lu + 150:
            d = np.r_[d, np.linspace(arm.Lu + 60, cuff - 88, 4)[1:-1], np.linspace(cuff - 88, last, 5)]
        else:                                                  # puolihiha
            d = d[d < last - 8]
            d = np.r_[d, np.linspace(d[-1], last, 1 + max(1, round((last - d[-1]) / 24)))[1:]]
        Q = np.array([arm.point(th, x, rad(th, np.full(m, x))) for x in d])
        gap = Pt[-1] - Q[0]                                     # silotetun ylähihan ja laskoskaavan ero häviää 60 mm:n matkalla
        Q += gap[None] * smooth(ds + 58, ds, d)[:, None, None]
        Q[0], W0 = Pt[-1], Wt[-1]
        W = np.array([arm.weights(np.full(m, x)) for x in d])
        W[0], W[1] = W0, lerp(W0, W[1], .6)
        f = np.array([arm.folds(th, np.full(m, x), cuff) for x in d])
        cav = np.clip(.95 + .030 * f, .66, 1)
        fl = side == "L"
        rings(part, Q, W, cav, cloth, TILE[cloth], [0], 30, "hiha", flip=fl)
        # Hihansuu: nauha hieman koholla, paksu reuna ja vuori, joka kapenee ranteen ympärille.
        rr = lambda x, o: arm.point(th, x, rad(th, np.full(m, x)) + o)
        x0 = cuff - band_h
        Q = np.array([rr(x0 - .5, -.5), rr(x0, 2.2), rr(cuff - band_h / 2, 2.4), rr(cuff, 2.0)])
        W = np.array([arm.weights(np.full(m, x)) for x in (x0, x0, cuff - band_h / 2, cuff)])
        if cfg.get("cuff") == "kaaro":                          # hiha kääritty kahdesti ylös: kaksi paksua makkaraa, vino yläreuna
            tilt = 7 * np.sin(TAU * th + 1.1 * arm.sg)
            prof = ((-52, .3), (-51, 7), (-43, 12), (-31, 12.5), (-22, 9), (-19, 7.5), (-15, 11), (-7, 12.5), (1, 11), (4, 6), (3, .5))
            Q = np.array([rr(cuff + x + tilt * float(smooth(0, -45, x)), o + .9 * np.sin(TAU * 3 * th + x * .1)) for x, o in prof])
            W = np.array([arm.weights(np.full(m, cuff + x)) for x, _ in prof])
            part.tint = tuple(min(1, 1.18 * x) for x in T["wool"])
            rings(part, Q, W, np.array([.62, .8, .98, 1, .85, .64, .86, 1, 1, .85, .7])[:, None], cloth, TILE[cloth], [0], 20, "kaaro", flip=fl)
            part.tint = T["wool"]
            Q, W = Q[-4:], W[-4:]
        else:
            band(part, Q, W, np.array([[.7], [1], [1], [1]]), row, True, flip=fl, rev=True, width=band_h, v=[0, .02, .5, 1])
        inner = lambda x, k_: arm.point(th, x, lerp(rad(th, np.full(m, cuff)) - 2.5, arm.skin(th, np.full(m, x)) + 1.5, k_))
        Q = np.array([Q[-1], rr(cuff + 1.5, .2), inner(cuff - 52, .9)])
        W = np.concatenate([np.repeat(W[-1:], 2, 0), arm.weights(np.full(m, cuff - 52))[None]])
        rings(part, Q, W, np.array([[1], [.85], [.6]]), cloth, TILE[cloth], [0], 5, "vuori", flip=fl)
    # Helma: laskokset vyön alta, käännetty ja ommeltu reuna ilman nauhaa.
    c = B.pleat_cols()
    n = len(c)
    seams = [int(np.argmin(np.abs(c - x))) for x in (.25, .75)]
    hem, top = cfg["hem"], B.zb - 20
    at = lambda z: B.pleat_cols(float(np.clip((top - z) / (top - hem), 0, 1.05)))
    wt = lambda z: B.skirt_w(B.skirt(at(max(z, hem)), np.full(n, max(float(z), hem)), 0))
    zs = np.r_[hem + 24, np.linspace(hem + 24, top - 30, 7)[1:], top - 10, top + 8]
    Q, C = [], []
    for z in zs:
        Q.append(B.skirt(at(z), np.full(n, z)))
        C.append(np.clip(.90 + .13 * B.crease, .66, 1) * lerp(.64, 1, smooth(-10, 60, top - z)))
    rings(part, np.array(Q), np.array([wt(z) for z in zs]), np.array(C), cloth, TILE[cloth], seams, 40)
    s = lambda z, i: B.skirt(at(z), np.full(n, float(z)), i)
    Q = np.array([s(hem - 1, 5.), s(hem - 3, 1.), s(hem + 1, -2.), s(hem + 20, -2.), s(hem + 24, .3)])
    cr = np.clip(.88 + .17 * B.crease, .7, 1)
    rings(part, Q, np.array([wt(hem)] * 3 + [wt(hem + 20), wt(hem + 24)]), np.array([.6, .85, 1, 1, .62])[:, None] * cr, cloth, TILE[cloth],
               seams, 10, "reuna")
    if cfg.get("hemtrim") is not None:                         # nauha helman alareunassa, laskosten mukana
        Q = np.array([s(z, i) for z, i in ((hem + BAND + 1, -.2), (hem + BAND, -2.4), (hem + BAND / 2, -2.8), (hem + .5, -2.4), (hem - 1, 3.))])
        band(part, Q, np.array([wt(hem + BAND), wt(hem + BAND), wt(hem + BAND / 2), wt(hem), wt(hem)]), np.array([.7, 1, 1, 1, .8])[:, None] * cr, cfg["hemtrim"], True, flip=True, rev=True,
             width=BAND, v=[0, .02, .5, .98, 1])
    if cfg.get("underhem"):                                     # luonnonvalkoinen pellavahelma pilkistää alta
        low = hem - cfg["underhem"]
        ruf = 3.5 * np.sin(TAU * 19 * c + 2 * np.sin(TAU * 3 * c))
        sag = lambda P_, z: P_ - np.array([0, 0, 1.]) * (max(0, hem - z) * (1 + .10 * np.sin(TAU * 2 * c + 1)) + 0 * c)[:, None]
        Q = np.array([sag(s(max(z, hem), i + k_ * ruf), z) for z, i, k_ in ((hem + 30, 9, .3), (hem - 8, 7, 1), (low + 5, 4, 1.4), (low, 3.8, 1.5), (low + 8, 8, 1.4))])
        part.tint = T["linen"]
        rings(part, Q, wt(hem), np.array([.6, .72, 1, .95, .62])[:, None] * np.clip(.95 - .03 * ruf, .7, 1), LINEN, TILE[LINEN], seams, 20, "alushelma")
        part.tint = T["wool"]
    recut(part, n_torso)
    cavity(part, cloth)
    n0 = part.n
    collar(B, T, part, ring, row, torso_n)
    part.collar = (n0, part.n)
    return part


def recut(part, n):
    """Vartalon kaava uudelleen olkasaumasta leikattuna: etu- ja takakappale erikseen, jolloin hartia ei veny."""
    X, tile = part.arrays()[0], TILE[part.plain[1]]
    idx = [i for i, (t, q) in enumerate(zip(part.T, part.S)) if q == "runko" and t in ("runko", "hartia")]
    col = lambda i: min(part.F[i][0] % n, part.F[i][1] % n) if abs(part.F[i][0] % n - part.F[i][1] % n) == 1 else n - 1
    front = [i for i in idx if not n // 4 <= col(i) < 3 * n // 4]
    for own in (front, [i for i in idx if i not in set(front)]):
        uv0 = np.zeros((len(X), 2))
        for i in own:
            uv0[list(part.F[i])] = part.U[i] * tile
        uv = P.island(X, [part.F[i] for i in own], uv0, 200)
        q = P.quad_stretch(X, [part.F[i] for i in own], [uv[list(part.F[i])] / tile for i in own], tile)
        uv *= math.sqrt(np.percentile(q, 2.5) * np.percentile(q, 97.5)) / tile
        for i in own:
            part.U[i] = uv[list(part.F[i])]


def cavity(part, mat, gain=.075):
    """Laskosten varjo: verteksi, joka jää naapuriensa tason alle, tummuu ja harja vaalenee hieman."""
    X = part.arrays()[0]
    _, inv = np.unique(np.round(X, 1), axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    k = inv.max() + 1
    Y = np.zeros((k, 3))
    Y[inv] = X
    F = np.array([f for f, m in zip(part.F, part.M) if m == mat and len(f) == 4])
    E = np.unique(np.sort(np.concatenate([inv[F[:, [a, (a + 1) % 4]]] for a in range(4)]), 1), axis=0)
    E = E[E[:, 0] != E[:, 1]]
    E = np.concatenate([E, E[:, ::-1]])
    deg = np.maximum(np.bincount(E[:, 0], minlength=k), 1)[:, None]
    mean = lambda A: (lambda S: (np.add.at(S, E[:, 0], A[E[:, 1]]), S / deg)[1])(np.zeros_like(A))
    N = P.welded_normals([part])[0]
    M = np.zeros((k, 3))
    M[inv] = N
    d = ((mean(mean(Y)) - Y) * M).sum(1)
    d = d - np.median(d)
    d = .6 * d + .4 * mean(d[:, None])[:, 0]
    f = np.clip(1 - gain * d, .66, 1.12)[inv]
    n0 = 0
    for c in part.C:
        c[:] = c * f[n0:n0 + len(c)]
        n0 += len(c)


def collar(B, T, part, ring, row, torso_n):
    """V-halkio: nauha kiertää kaula-aukon ja halkion reunat, alhaalla nauhat kohtaavat. Aukossa näkyy pellavapaita."""
    X, WX = part.arrays()[0], part.arrays()[1]
    F = [f for f, t in zip(part.F[:torso_n], part.T[:torso_n]) if t in ("runko", "hartia")]
    tree = tree_of(X, F)
    mid = np.array([0, -10, B.b["chest"][2]])

    def on(p, lift):
        q, nn, i, _ = tree.find_nearest(Vector(p))
        q, nn = np.array(q), np.array(nn)
        nn = nn * (1 if nn @ (q - mid) > 0 else -1)
        f = list(F[i])
        w = 1 / np.maximum(np.linalg.norm(X[f] - q, axis=1), 1.) ** 2
        return q + nn * lift, nn, w @ WX[f] / w.sum()
    w = BAND
    zt = B.S(np.array(0.), np.array(ring(0.)))[2]
    tip = B.slit
    gap = lambda z: 1.2 + 19 * np.clip((z - tip) / (zt - tip), 0, 1) ** .85
    cr = np.r_[np.linspace(.5, .14, 14), .11, .085, .06, .04]
    cr = cr[(cr > .25) | (np.abs(B.S(cr, ring(cr))[:, 0]) > gap(zt) + 5 * (cr < .2))]     # niskassa kaikki pisteet: harva väli oikaisi kankaan läpi
    neck = B.S(cr, ring(cr))
    zs = np.r_[neck[-1, 2] - 9, np.linspace(neck[-1, 2] - 26, tip, 6), tip - 13, tip - 26]
    slit = np.array([on([gap(z), np.interp(z, [1300, 1440], [-170, -90]), z], 0)[0] for z in zs])
    slit[:, 0], slit[:, 2] = gap(zs), zs
    if B.cfg.get("collar") == "rengas":                        # umpinainen pyöreä kaula-aukko
        n = 36
        c = np.arange(n) / n
        p0 = B.S(c, ring(c))
        nr = np.array([on(p, 0)[1] for p in p0])
        aw = unit(np.cross(nr, unit(np.roll(p0, -1, 0) - np.roll(p0, 1, 0))))
        aw *= np.where(aw[:, 2:] > 0, -1, 1)
        g = [[on(p + a_ * w * f_, l_) for p, a_ in zip(p0, aw)] for f_, l_ in ((0, .2), (.02, 2.8), (.5, 3.2), (.97, 2.6), (1.0, .2))]
        Q, W = np.array([[x[0] for x in q_] for q_ in g]), np.array([[x[2] for x in q_] for q_ in g])
        fl = np.cross(Q[1, 1] - Q[1, 0], Q[3, 0] - Q[1, 0]) @ nr[0] < 0
        band(part, Q, W, np.array([[.7], [1], [1], [1], [.7]]), row, True, flip=bool(fl), width=w, v=[0, .02, .5, .98, 1])
        shirt_edge(B, T, part, ring, on)
        return
    path = np.concatenate([neck, slit])
    path = np.concatenate([path[::-1], path[1:] * [-1, 1, 1]])
    nn = np.array([on(p, 0)[1] for p in path])
    tan = unit(np.gradient(path, axis=0))
    away = unit(np.cross(nn, tan))
    k = len(slit) + len(neck) - 1                              # niska: ulospäin on alaspäin
    away *= -1 if away[k][2] > 0 else 1
    away[1:-1] = unit(away[:-2] + 2 * away[1:-1] + away[2:])
    away[0], away[-1] = [1, 0, 0], [-1, 0, 0]
    Q, W = [], []
    for f, lift in ((0, .2), (.02, 2.8), (.5, 3.2), (.97, 2.6), (1.0, .2)):
        r = [on(p + a * w * f, lift) for p, a in zip(path, away)]
        Q.append([x[0] for x in r]), W.append([x[2] for x in r])
    Q, W = np.array(Q), np.array(W)
    for i in range(3):                                         # sisäreuna pysyy tarkasti halkion linjassa
        Q[i, :, 0] = np.where(np.abs(path[:, 0]) < 30, path[:, 0] + away[:, 0] * w * (0, .02, .5)[i], Q[i, :, 0])
    fl = np.cross(Q[1, 1] - Q[1, 0], Q[3, 0] - Q[1, 0]) @ nn[0] < 0
    band(part, Q, W, np.array([[.7], [1], [1], [1], [.7]]), row, False, flip=bool(fl), width=w, v=[0, .02, .5, .98, 1])
    # Poikkinauha sulkee halkion alapään ja peittää pystynauhojen katkaistut päät.
    x = np.linspace(-(w + 2.5), w + 2.5, 7)
    Q, W = [], []
    for z, lift in ((tip + 2, 2.2), (tip + 1, 5.6), (tip - 13, 6.0), (tip - 27, 5.4), (tip - 28, .2)):
        r = [on([q, np.interp(z, [1300, 1440], [-170, -90]), z], lift) for q in x]
        Q.append([[q, k_[0][1], z] for q, k_ in zip(x, r)]), W.append([k_[2] for k_ in r])
    band(part, np.array(Q), np.array(W), np.array([[.7], [1], [1], [1], [.7]]), row, False, flip=True, rev=True, width=w, v=[0, .02, .5, .98, 1])
    # Pellavapaita halkiossa.
    part.tint = T["linen"]
    zz = np.linspace(zt + 2, tip, 7)
    f = np.linspace(-1, 1, 5)
    G, V, C = [], [], []
    for z in zz:
        g = gap(z) + 1
        r = [on([x * g, np.interp(z, [1300, 1440], [-170, -90]), z], .9) for x in f]
        G.append([[x * g, q[0][1], q[0][2]] for x, q in zip(f, r)]), V.append([q[2] for q in r]), C.append([.62, .86, .74, .86, .62])
    G = np.array(G)
    part.grid(G, np.array(V), np.array(C), LINEN, lambda i, j: (1.03 * G[i, j, 0] / TILE[LINEN], 1.03 * G[i, j, 2] / TILE[LINEN]), False, True, "pellava")
    shirt_edge(B, T, part, ring, on)


def shirt_edge(B, T, part, ring, on):
    """Paidan pystyreuna kaula-aukon sisällä."""
    part.tint = T["linen"]
    m = 28
    c = np.arange(m) / m
    base = B.S(c, ring(c) - 2)
    r = np.array([on(p, 0)[2] for p in base])
    ctr = base.mean(0) * [1, 1, 0]
    inw = unit((ctr - base) * [1, 1, 0])
    dip = 7 * np.maximum(0, np.cos(TAU * c)) ** 8
    G = np.array([base + inw * 2 - [0, 0, 6], base + inw * 4.5 + [0, 0, 1] * (6.5 - dip)[:, None], base + inw * 7 + [0, 0, 1] * (6 - dip)[:, None],
                  base + inw * 9 - [0, 0, 16]])
    rings(part, G, np.repeat(r[None], 4, 0), np.array([[.65], [1], [.9], [.6]]), LINEN, TILE[LINEN] / (1.04 if B.cfg.get("scale") else 1), [m // 2], 10, "pellava")


def shoe_shaft(B):
    """Pelin liittämän kengän varren säteet ja painot kääreen alareunaa varten.
    Lapsen kenkä on sama kenkä kertoimella `scale` (rakennus tehdään aikuisen mitoissa)."""
    ob = next(o for o in B.files["shoes.glb"] if o.name.split(".")[0] == B.cfg["shoes"])
    V, W = np.array([v.co for v in ob.data.vertices]) * 1000, weights_of(ob, P.BONES)
    F = [tuple(p.vertices) for p in ob.data.polygons]
    tree, out = tree_of(V, F), {}
    for side, sg in (("L", 1), ("R", -1)):
        K, A = B.b["shin_" + side], B.b["foot_" + side]
        m = V[:, 0] * sg > 0
        z = np.arange(98, 134, 3.)
        th = TAU * np.arange(16) / 16
        r = np.full((len(z), 16), np.nan)
        for i, zi in enumerate(z):
            o = A + (K - A) * ((zi - A[2]) / (K[2] - A[2]))
            for j, a in enumerate(th):
                d = Vector((math.sin(a) * sg, math.cos(a), 0))
                h = tree.ray_cast(Vector(o), d, 150)            # sisäpinta akselilta katsottuna
                if h[0]:
                    r[i, j] = h[3]
        for j in range(16):
            q = np.isfinite(r[:, j])
            r[:, j] = np.interp(z, z[q], r[q, j]) if q.any() else 60
        up = m & (V[:, 2] > 95)
        out[side] = NS(z=z, r=r, top=float(V[m, 2].max()) - 4, v=V[up], w=W[up])
    return out


def legs(B, T):
    """Karkeat pellavahousut pussittavat polven alle, ja villakääre kiertää säären yhtenä limittyvänä nauhana."""
    pt, pm = T.get("pants", T["linen"]), B.cfg["pants"]
    part = Part(pt)
    knee, hip = B.b["shin_L"], B.b["thigh_L"]
    ob = B.base
    names = [m.name.split(".")[0] for m in ob.data.materials]
    F = [tuple(p.vertices) for p in ob.data.polygons if names[p.material_index] == B.cfg["leg"] and p.center.z * 1000 * (1 if B.cfg["leg"] == "C_Jersey" else 1.6) < 500]
    tree = tree_of(B.baseP, F)
    zk = knee[2]
    for side, sg in (("L", 1), ("R", -1)):
        rng = np.random.default_rng(B.cfg["seed"] + (3 if sg > 0 else 4))
        K, A, H = B.b["shin_" + side], B.b["foot_" + side], B.b["thigh_" + side]
        axis = lambda z: K + (H - K) * ((z - K[2]) / (H[2] - K[2])) if z > K[2] else A + (K - A) * ((z - A[2]) / (K[2] - A[2]))
        n = 16
        th = np.arange(n) / n
        dirs = np.stack([np.sin(TAU * th) * sg, np.cos(TAU * th), 0 * th], -1)        # 0 takana: sauma sinne
        zz = np.linspace(96, zk - 78, 16)
        R = np.full((16, n), np.nan)
        for i, z in enumerate(zz):
            for j in range(n):
                h = tree.ray_cast(Vector(axis(z) + dirs[j] * 130), Vector(-dirs[j]), 130)
                if h[0]:
                    R[i, j] = 130 - h[3]
        for j in range(n):
            m = np.isfinite(R[:, j])
            R[:, j] = np.interp(zz, zz[m], R[m, j])
        R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
        # Kääre: 65 mm leveä kaista kiertää vinosti ylös. Jokaisen kierroksen alareuna on oma särmänsä edellisen päällä.
        z0, z1, turns = 104, zk - 66, 5.5
        shoe = B.shoe[side] if B.shoe else None                 # kengän varsi: kääre menee sen sisään
        pitch = (z1 - z0) / turns
        th3 = np.arange(n + 1) / n
        a = TAU * th3
        d3 = np.concatenate([dirs, dirs[:1]])
        part.tint = T.get("wraps", pt)
        jit = rng.uniform(-1, 1, (9, 3))

        def rows(x, o):
            """Kierukan piste: x = kierroksia alusta. Kaista nousee edessä vinosti ulkosyrjää kohti."""
            k_ = np.arange(9) - 1
            am, p_ = 21 + 3 * np.interp(x, k_, jit[:, 0]), .30 * np.interp(x, k_, jit[:, 1])
            z = z0 + pitch * x - am * np.sin(a + .25 + p_) * smooth(-.1, .5, x) * smooth(turns + .6, turns - .3, x)
            r = np.array([np.interp(zi, zz, R[:, q % n]) for q, zi in enumerate(z)]) + 2.2 + o - 16 * smooth(zk - 90, zk - 66, z)      # yläpää painuu lahkeen sisään
            if shoe:
                for q, zi in enumerate(z):
                    r[q] = lerp(r[q], min(r[q], np.interp(zi, shoe.z, shoe.r[:, q % n]) - 9), float(smooth(shoe.top + 7, shoe.top - 1, zi)))
            return np.array([axis(zi) for zi in z]) + d3 * r[:, None]

        def skin(Q):
            t = smooth(zk - 55, zk + 55, Q[..., 2])[..., None]
            ft = smooth(112, 86, Q[..., 2])[..., None] * .35
            W = t * P.bone(**{"thigh_" + side: 1}) + (1 - t) * ((1 - ft) * P.bone(**{"shin_" + side: 1}) + ft * P.bone(**{"foot_" + side: 1}))
            if shoe:
                near = np.array([[shoe.w[int(np.argmin(((shoe.v - p) ** 2).sum(1)))] for p in row_] for row_ in Q])
                W = lerp(W, near, smooth(shoe.top + 45, shoe.top + 8, Q[..., 2])[..., None])
            return W
        if B.cfg.get("boots"):
            boot(B, T, part, side, sg, axis, zz, R, dirs, shoe, skin)
        for i in range(-1, 6 if "wraps" in T else -1):
            x = i + th3
            top_ = .72 + .28 * smooth(-.2, 1.2, turns - x)
            Q = np.array([rows(np.clip(x + t, -.35, turns + .4), o) for t, o in ((0, 3.6), (.80, 1.2), (1.06, -.3))])
            u = np.cumsum(np.r_[0, np.linalg.norm(np.diff(Q[1], axis=0), axis=-1)]) + 90 * i
            hz = Q[..., 2] - Q[0][:, 2]
            flat = lambda i_, j: np.ptp(Q[i_:i_ + 2, j:j + 2, 2]) < 2.5
            w_ = n + 1
            quads = [[i_ * w_ + j, i_ * w_ + j + 1, (i_ + 1) * w_ + j + 1, (i_ + 1) * w_ + j] for i_ in range(2) for j in range(n) if not flat(i_, j)]
            uv1 = P.island(Q.reshape(-1, 3), quads, np.stack([np.broadcast_to(u, hz.shape), hz], -1).reshape(-1, 2), 40) / TILE[WRAPS]
            uv = lambda i_, j: tuple(uv1[i_ * w_ + j])
            part.grid(Q, skin(Q), np.array([[1.], [.93], [.52]]) * top_, WRAPS, uv, False, sg > 0, "kaare", skip=flat)
            # Reuna omina vertekseinään: särmä pysyy terävänä.
            E = np.array([rows(np.clip(x + .015, -.35, turns + .4), -.2), Q[0]])
            v2 = [0, .02]
            part.grid(E, skin(E), np.array([[.6], [.8]]) * top_, WRAPS, lambda i_, j: (u[j] / TILE[WRAPS], v2[i_]), False, sg > 0, "reuna",
                      skip=lambda i_, j: x[j] < -.35)
        # Housut
        part.tint = pt
        m = 24
        shp = [(-74, 61, .60), (-94, 68, .62), (-98, 77, .78), (-84, 88, .95), (-54, 94, 1), (-14, 91, 1), (34, 86, 1), (84, 83, 1), (134, 80, 1),
               (185, 76, .9), (240, 70, .8), (hip[2] - zk - 95, 62, .7)]
        if B.cfg.get("boots"):                                  # lahje saappaan varteen, pussitus varren suun yllä
            shp = [(-236, 50, .6), (-206, 57, .62), (-196, 66, .74), (-176, 74, .92), (-140, 76, 1), (-90, 74, 1), (-30, 78, 1), (30, 80, 1), (90, 80, 1),
                   (150, 77, .95), (230, 70, .8), (hip[2] - zk - 95, 62, .7)]
        # Kuusi pitkää ryppyä valuu vinosti kohti polvea. Sarakkeet kulkevat ryppyjen mukana: harja, juuri ja leveä laakso.
        x = np.cumsum(rng.uniform(.72, 1.3, 6))
        x = np.r_[0, x] / x[-1]
        cols = np.concatenate([p + (q - p) * np.array([0, .17, .5, .83]) for p, q in zip(x, x[1:])]) * TAU + rng.uniform(0, 1)
        hh, lo, hi = np.array([19, 7, 15, 5, 17, 8]) * rng.uniform(.85, 1.1, 6), rng.uniform(-95, -60, 6), rng.uniform(130, 230, 6)
        Q, C, Z = [], [], []
        e = [rng.uniform(0, TAU) for _ in range(6)]
        for dz, r, sh in shp:
            b = cols + sg * .0032 * dz + .10 * np.sin(dz * .021 + e[0])
            f = np.zeros(m)
            for i in range(6):
                live = hh[i] * float(smooth(lo[i] - 22, lo[i] + 22, dz) * smooth(hi[i] + 40, hi[i] - 40, dz))
                f[4 * i] += live
                f[(4 * i + 2) % m] -= .32 * live
            d2 = np.stack([np.sin(b) * sg, np.cos(b), 0 * b], -1)
            c0 = axis(zk + dz) + np.array([sg * 3, 5 * smooth(60, -40, dz), 0])
            p = c0 + d2 * (r + f + 2.5 * np.sin(2 * b + e[1]) * smooth(-80, -40, dz))[:, None]
            sag = 8 * np.sin(b + e[5]) + 6 * np.sin(2 * b + e[1])
            p[:, 2] = zk + dz + sag * (smooth(-95, -40, dz) * .6 + .4) * (dz < 100) * (.4 if B.cfg.get("boots") else 1)
            Q.append(p), C.append(np.clip(sh * (.93 + .020 * f), .6, 1)), Z.append(zk + dz)
        Q = np.array(Q)
        t = smooth(zk - 65, zk + 65, Q[..., 2])[..., None]
        W = t * P.bone(**{"thigh_" + side: 1}) + (1 - t) * P.bone(**{"shin_" + side: 1})
        rings(part, Q, W, np.array(C), pm, TILE[pm], [0, m // 3, 2 * m // 3], 60, "housut", flip=sg > 0)
    cavity(part, pm)
    return part


def flat_uv(Q, tile):
    """UV todellisista matkoista (mm) avoimelle nauhamaiselle ruudukolle."""
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=-1).mean(0))]
    v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=-1).mean(1))]
    return lambda i, j: (u[j] / tile, v[i] / tile)


def belt(B, T, width=20., ring_c=-.012):
    """Nahkavyö: kiinni oleva hihna, pyöreä pronssisolki, limittyvä pää ja nahkalenkki."""
    part = Part(T["belt"])
    w0, zb = P.bone(hips=1), B.zb
    over = B.cfg.get("over")                                    # (puolileveys c, mm): vyö kulkee esiliinan päältä
    out = lambda c: over[1] * smooth(over[0] + .035, over[0] - .005, np.abs((np.asarray(c, float) + .5) % 1 - .5)) if over else 0 * np.asarray(c, float)

    def strap(cs, sec, closed, shade, dz=0.):
        Q = np.array([[*B.belt(np.array(cs), r + out(cs))[0].T, np.full(len(cs), zb + h) + dz] for r, h in sec]).transpose(0, 2, 1)
        R = np.concatenate([Q, Q[:, :1]], 1) if closed else Q
        part.grid(Q, w0, np.array(shade)[:, None], LEATHER, flat_uv(R, TILE[LEATHER]), closed, False, "vyo")
    n = 34
    w = width
    strap(np.arange(n) / n, [(-2, -w + 1), (3, -w), (5.6, -w + 2.4), (5, 0), (5.6, w - 2.4), (3, w), (-2, w - 1)], True, [.62, .8, 1, .94, .9, .68, .6])
    cs = np.linspace(-.006, .135, 10)
    dz = -5.5 * smooth(.02, .135, cs)
    strap(cs, [(4, -w + 2.5), (8.6, -w + 2), (10, -w + 4), (9.4, 0), (10, w - 4), (8.6, w - 2), (4, w - 2.5)], False, [.7, .9, 1, .96, .95, .85, .62], dz)
    # Hihnan pään suippo kärki.
    Q = np.array([[*B.belt(np.array([.135, .1395, .1425]), r + out([.135, .1395, .1425]))[0].T, np.array([zb + h, zb + h * .72, zb + h * .1]) + dz[-1]] for r, h in
                  [(5, -w + 4), (9.6, -w + 4), (9.4, 0), (9.6, w - 4), (5, w - 4)]]).transpose(0, 2, 1)
    part.grid(Q, w0, np.array([.7, 1, 1, .95, .7])[:, None], LEATHER, flat_uv(Q, TILE[LEATHER]), False, False, "vyo")

    def frame(c, off, z=0.):
        p, nn = B.belt(np.array([c]), off + out([c]))
        nn = np.array([*nn[0], 0])
        return np.array([*p[0], zb + z]), nn, np.cross([0, 0, 1.], nn)

    def loop(c, half, off, wd, z):                             # kapea lenkki hihnan ympäri
        p, nn, tt = frame(c, 0, z)
        s = [(off - 6, -half), (off, -half), (off + 1.5, -half + 3), (off + 1.5, half - 3), (off, half), (off - 6, half)]
        Q = np.array([[p + tt * x + nn * r + np.array([0, 0, h]) for r, h in s] for x in (-wd, -wd * .7, wd * .7, wd)])
        Q[0] -= nn * 1.2
        Q[-1] -= nn * 1.2
        part.grid(Q, w0, np.array([.7, 1, 1, .7])[:, None], LEATHER, flat_uv(Q, TILE[LEATHER]), False, True, "vyo")
    loop(.055, w + 1.5, 11, 6, -.8)
    part.tint = (1, 1, 1)
    p, nn, tt = frame(ring_c, 11.5)

    def tube(ctr, R, r, m, k, sq=1.):
        a, b = np.arange(m) / m * TAU, np.arange(k + 1) / k * TAU
        d = np.cos(a)[:, None] * tt + np.sin(a)[:, None] * np.array([0, 0, 1.])
        Q = np.array([[ctr + d[i] * (R + r * math.cos(x)) + nn * r * sq * math.sin(x) for i in range(m)] for x in b])
        part.grid(Q, w0, 1., BRONZE, lambda i, j: (j / m * .8, i / k * .12), True, False, "solki")
    tube(p, w + 1.5, 3.4, 18, 5)
    # Kieli: kapeneva sauva renkaan poikki, tyvessä paksunnos.
    Q = []
    for x, h, r in ((-w - 5, 1.5, 2.2), (-w - 1, 5.5, 3.6), (-w + 5, 4.5, 2.7), (0, 2.5, 2.4), (w - 2, 5.2, 2.1), (w + 6, 5.0, 1.1)):
        o = p + tt * x + nn * h
        Q.append([o + np.array([0, 0, 1.]) * r * math.cos(g) + nn * r * math.sin(g) for g in np.arange(5) / 5 * TAU])
    part.grid(np.array(Q), w0, 1., BRONZE, lambda i, j: (i * .05, j * .02), True, True, "solki")
    return part


def knife(B, T, tun, c0=-.088):
    """Puukko tupessa vyön etuoikealla. Suora linja sovitetaan nutun valmiin pinnan päälle: pussitus jää kahvan taakse."""
    part = Part(T["belt"])
    zb, w0 = B.zb, P.bone(hips=1)
    bp, bn = B.belt(np.array([c0]), 0)
    nn = np.array([*bn[0], 0])
    tt = np.cross([0, 0, 1.], nn)
    foot = np.array([*bp[0], 0])
    lean = .10                                                 # kärki hieman kylkeä kohti
    X = tun.arrays()[0]
    tree = tree_of(X, tun.F)
    zz = np.arange(-190, 96, 6.)

    def surf(z):
        """Kankaan (tai vyön) uloin etäisyys puukon leveydellä."""
        d = [10.5 if abs(z) < 21 else -20.]
        for x in (-15, 0, 15):
            h = tree.ray_cast(Vector(foot + tt * (x + z * lean) + nn * 160 + np.array([0, 0, zb + z])), Vector(-nn), 260)
            if h[0]:
                d.append(160 - h[3])
        return max(d)
    sf = np.array([surf(z) for z in zz]) + 1.5
    best = min(((np.sum(a_ + b_ * zz - sf), a_, b_) for b_ in np.linspace(-.35, .35, 71) for a_ in [np.max(sf - b_ * zz)]))
    off = lambda z: best[1] + best[2] * z
    ctr = lambda z: foot + tt * (z * lean) + nn * off(z) + np.array([0, 0, zb + z])
    rowW = lambda z: w0 if z > -45 else lerp(w0, B.skirt_w(foot + np.array([0, 0, zb + z])), float(smooth(-45, -110, z)))
    # Tuppi: litteä selkä, kupera etupuoli, ommeltu reuna ulkosyrjällä.
    x_ = np.array([-1., -.93, -.5, .1, .62, .93, 1.12, 1.12])
    dep = np.array([0, .55, .95, 1., .82, .40, .36, .1])
    Q, W = [], []
    M0 = 2.                                                     # tupen suu
    for z, w, h in ((M0, 15, 9), (-22, 16, 10), (-62, 15.5, 9.5), (-112, 13, 8.5), (-150, 9.5, 7), (-174, 5, 5), (-181, 1.5, 3)):
        Q.append([ctr(z) + tt * (w * x) + nn * h * y for x, y in zip(x_, dep)]), W.append([rowW(z)] * 8)
    Q, W = np.array(Q), np.array(W)
    part.grid(Q, W, np.array([.72, .95, 1, 1, 1, .72, .95, .75]) * np.ones((7, 1)), LEATHER, flat_uv(Q, TILE[LEATHER]), False, True, "tuppi")
    # Suun vahvike ja lenkki, joka nousee tupen selästä vyön yli.
    R = [Q[0] + nn * -1, Q[0] + (Q[0] - Q[0].mean(0)) * .10 + nn * 1.6, lerp(Q[0], Q[1], .62)]
    R[2] = R[2] + (R[2] - R[2].mean(0)) * .10 + nn * 1.6
    R = np.array(R + [lerp(Q[0], Q[1], .66)])
    part.grid(R, w0, np.array([[.65], [1], [1], [.62]]), LEATHER, flat_uv(R, TILE[LEATHER]), False, True, "tuppi")
    L = []
    for z, o in ((-26, off(-26) + 1), (-6, off(-6) + .8), (12, max(12, off(12) - 1)), (21.5, 12), (23, 6), (21, 0)):
        o_ = foot + tt * (z * lean) + nn * o + np.array([0, 0, zb + z])
        L.append([o_ - tt * 9 - nn, o_ - tt * 8 + nn * .8, o_ + tt * 8 + nn * .8, o_ + tt * 9 - nn])
    L = np.array(L)
    part.grid(L, w0, np.array([.7, .9, .9, .7]), LEATHER, flat_uv(L, TILE[LEATHER]), False, True, "tuppi")
    # Kahva: visakoivu, soikea poikkileikkaus, paksuin keskeltä.
    part.tint = T.get("handle", (.66, .62, .56))
    Q = []
    for z, w, h in ((-8, 8.5, 5), (M0 + 1, 10, 6), (M0 + 9, 11.5, 7.5), (M0 + 38, 12.5, 8.5), (M0 + 64, 11, 7.5), (M0 + 80, 12.5, 8), (M0 + 87, 9.5, 6), (M0 + 89, 2, 1.5)):
        o_ = ctr(z) + nn * 8.7
        Q.append([o_ + tt * w * math.cos(g) + nn * h * math.sin(g) for g in np.arange(8) / 8 * TAU])
    part.grid(np.array(Q), w0, np.array([.6, .7, 1, 1, .95, 1, 1, .95])[:, None], LEATHER, lambda i, j: (.3 + j * .02, .3 + i * .06), True, True, "kahva")
    return part


def knit(part, Q, W, C, v0, span_, tag):
    """Neulos atlaksen kahdelta ylimmältä riviltä: silmukkapystyt kulkevat kuvun lakea kohti ja kapenevat siellä."""
    m, n = Q.shape[:2]
    v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=-1).mean(1))]
    v = np.minimum((v0 - 6 + v / 62), 1.96) if tag == "resori" else .04 + 1.9 * v / v[-1]
    around = 24 / 48 * 3                                       # 72 silmukkaa kierroksella
    part.grid(Q, np.broadcast_to(W, (m, n, len(P.BONES))), np.broadcast_to(C, (m, n)), TRIM,
              lambda i, j: (around * j / n, (6 + min(max(v[i], .03), 1.96)) / ROWS), True, False, tag)


def hat(B, T, comp_mat="C_Hessian"):
    """Neulottu lakki vanhan lakin kohdalle: resori käännettynä ylös, kupu hieman lysähtänyt. Hiukset jäävät alle."""
    part = Part(T["hat"])
    old = next(c for c in B.comps if c.mat == comp_mat and c.lo[2] > B.b["head"][2])
    me = B.base.data
    names = [m.name.split(".")[0] for m in me.materials]
    F = [tuple(me.polygons[i].vertices) for i in old.faces]
    rim = B.baseP[sorted({i for f in F for i in f})]
    F += [tuple(p.vertices) for p in me.polygons if names[p.material_index] in ("C_Hair", "C_Skin") and p.center.z * 1000 > old.lo[2] - 4]
    tree = tree_of(B.baseP, F)
    ctr = np.array([*old.mid[:2], old.lo[2] + 12.])
    n = 40
    a = TAU * np.arange(n) / n
    d = np.stack([np.sin(a), -np.cos(a)], -1)
    # Vanhan lakin alareunan korkeus joka suunnassa.
    ra = np.arctan2(rim[:, 0] - ctr[0], -(rim[:, 1] - ctr[1]))
    low = []
    for x in a:
        m = np.abs((ra - x + PI) % TAU - PI) < .16
        low.append(rim[m, 2].min())
    low = np.array(low)
    for _ in range(12):
        low = (np.roll(low, 1) + 2 * low + np.roll(low, -1)) / 4

    low = low - 9 - 7 * smooth(.2, -.6, np.cos(a))             # hieman vanhaa alempana: peittää hiusrajan ja korvien yläosan

    bare = tree_of(B.baseP, F[len(old.faces):])                 # pelkkä tukka ja iho

    def shell(el, tree=tree):
        """Uloin vanha pinta (lakki, tukka, iho) korkeuskulmassa el."""
        v = np.concatenate([d * math.cos(el), np.full((n, 1), math.sin(el))], -1)
        r = np.array([max([190 - h[3] for h in [tree.ray_cast(Vector(ctr + x * 190), Vector(-x), 190)] if h[0]] or [np.nan]) for x in v])
        m = np.isfinite(r)
        r = np.interp(np.arange(n), np.arange(n)[m], r[m], period=n) if m.any() else np.full(n, 95.)
        r = np.max([np.roll(r, k) for k in (-1, 0, 1)], 0)
        for _ in range(3):
            r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4
        return ctr + v * r[:, None], v
    w0 = P.bone(head=1)
    rib = np.cos(a * 20) * .5                                  # joka toinen sarake koholla: oikein-nurin-neulos
    wob = wave(a / TAU, B.cfg["seed"] + 9, (2, 3, 5), (.5, .5, .4))
    at = lambda z, o: np.concatenate([(lambda q: q[:, :2])(side(z)) + d * o[:, None], z[:, None]], 1)

    grid_el = np.linspace(-.35, 1.5, 24)
    S = [shell(e) for e in grid_el]
    SZ, SR = np.array([s[0][:, 2] for s in S]), np.array([np.linalg.norm(s[0][:, :2] - ctr[:2], axis=1) for s in S])
    SZ = np.maximum.accumulate(SZ, 0)

    def side(z):
        r = np.max([[np.interp(z[j] + e, SZ[:, (j + k) % n], SR[:, (j + k) % n]) for j in range(n)] for e in (-9, 0, 9) for k in (-1, 0, 1)], 0)
        r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4 + .5
        return np.concatenate([ctr[:2] + d * r[:, None], z[:, None]], 1)
    BS = [shell(e, bare)[0] for e in np.linspace(-.6, .9, 16)]
    BZ, BR = np.maximum.accumulate(np.array([q[:, 2] for q in BS]), 0), np.array([np.linalg.norm(q[:, :2] - ctr[:2], axis=1) for q in BS])

    def snug(z, o):
        """Reuna lepää tukan ja ohimon päällä, ei vanhan lakin leveydellä."""
        r = np.max([[np.interp(z[j] + e, BZ[:, (j + k) % n], BR[:, (j + k) % n]) for j in range(n)] for e in (-9, 0, 9) for k in (-1, 0, 1)], 0)
        r = np.minimum(r, np.linalg.norm(side(z)[:, :2] - ctr[:2], axis=1))
        return np.concatenate([ctr[:2] + d * (r + o)[:, None], z[:, None]], 1)
    H = 43 + 4 * wob
    rows = [(snug(low + 10, 0 * rib - 9), .7), (snug(low, .3 * rib + .5), .85), (snug(low - 1, .6 * rib + 4), 1),
            (snug(low + .5 * H, rib + 6.8), 1), (at(low + H - 4, rib + 7.2), 1), (at(low + H + 1, .6 * rib + 5), .9), (at(low + H - 5, .2 * rib + 2.8), .62)]
    Q, C = np.array([r[0] for r in rows]), np.array([r[1] for r in rows])[:, None] * np.ones((1, n))
    knit(part, Q, w0, C, 7., 1.55, "resori")
    # Kupu
    m = 20
    ix = np.arange(m) * 2
    base = at(low + H - 5, 0 * rib + 2.8)[ix]
    Q, C = [base], [np.full(m, .62)]
    aa = a[ix]
    for i, f in enumerate((.10, .28, .48, .66, .82, .93)):
        el = lerp(.42, 1.5, f)
        v = np.concatenate([d[ix] * math.cos(el), np.full((m, 1), math.sin(el))], -1)
        r = np.array([np.linalg.norm([np.interp(el, grid_el, SR[:, j]), np.interp(el, grid_el, SZ[:, j]) - ctr[2]]) for j in ix])
        slump = 5.5 * np.sin(2 * aa + 3.2 * f + 1) + 4 * np.sin(3 * aa - 5 * f)
        r = r + 6 + 10 * f + .8 * slump * math.sin(PI * min(1, f * 1.15)) + 1.2 * np.cos(aa * 10)
        p = ctr + v * r[:, None]
        if i == 0:
            p[:, 2] = np.maximum(p[:, 2], base[:, 2] + 7)
        Q.append(p), C.append(np.clip(.93 + .012 * slump, .75, 1))
    Q.append(np.repeat((Q[-1].mean(0) + [0, 0, 2.5])[None], m, 0) + (Q[-1] - Q[-1].mean(0)) * .12)
    C.append(np.full(m, .85))
    knit(part, np.array(Q), w0, np.array(C), 6.2, 1.96, "kupu")
    b = part.verts(Q[-1], w0, .85)                             # kuvun keskus
    ct = part.verts(Q[-1].mean(0)[None] + [0, 0, .5], w0, .85)
    part.faces([(b + 2 * j, b + 2 * j + 1, b + (2 * j + 2) % m, ct) for j in range(m // 2)],
               [[(.01, .98), (.02, .98), (.02, .985), (.01, .985)]] * (m // 2), TRIM, "kupu")
    return part


# ---------- hahmojen lisäosat ----------
class Skin:
    """Valmiiden osien yhteinen pinta: säde ulkoa sisään tai lähin piste, painot osuman neliöstä."""

    def __init__(self, *sel):
        X, W, self.F, n = [], [], [], 0
        for part, tags in sel:
            a = part.arrays()
            X.append(a[0]), W.append(a[1])
            self.F += [tuple(i + n for i in f) for f, t in zip(part.F, part.T) if tags is None or t in tags]
            n += part.n
        self.X, self.W = np.concatenate(X), np.concatenate(W)
        self.tree = tree_of(self.X, self.F)

    @classmethod
    def body(cls, B, mats):
        nm = [m.name.split(".")[0] for m in B.base.data.materials]
        F = [tuple(p.vertices) for p in B.base.data.polygons if nm[p.material_index] in mats]
        return cls((NS(arrays=lambda: (B.baseP, B.baseW), F=F, T=F, n=0), None))

    def weights(self, q, i):
        f = list(self.F[i])
        w = 1 / np.maximum(np.linalg.norm(self.X[f] - q, axis=1), 1.) ** 2
        return w @ self.W[f] / w.sum()

    def ray(self, p, d, far=600):
        h = self.tree.ray_cast(Vector(p), Vector(d), far)
        return (h[3], self.weights(np.array(h[0]), h[2])) if h[0] else (None, None)

    def near(self, p, mid):
        q, nn, i, _ = self.tree.find_nearest(Vector(p))
        q, nn = np.array(q), np.array(nn)
        nn = nn * (1 if nn @ (q - mid) > 0 else -1)
        return q, nn, self.weights(q, i)


def blur(A, k=1, axis=0):
    for _ in range(k):
        pad = np.concatenate([A.take([0], axis), A, A.take([-1], axis)], axis)
        n = A.shape[axis]
        A = (pad.take(range(n), axis) + 2 * A + pad.take(range(2, n + 2), axis)) / 4
    return A


def fill(A):
    """Tyhjät (nan) lähimmästä rivistä samassa sarakkeessa."""
    for j in range(A.shape[1]):
        q = np.isfinite(A[:, j])
        A[:, j] = np.interp(np.arange(len(A)), np.flatnonzero(q), A[q, j]) if q.any() else np.nan
    return A


def ribbon(part, S, path, width, lift, mat, shade=1., mid=(0, -10, 1150), tag="hihna", thick=2.6, smoothen=2, row=None, free=0, carry=None, wrap=0):
    """Hihna tai nauha pintaa pitkin: polku painetaan pinnalle ja silotetaan, reunat kääntyvät kankaaseen."""
    path, mid = np.array(path, float), np.array(mid, float)
    r = [S.near(p, mid) for p in path]
    q, nn, W = [np.array([x[k] for x in r]) for k in range(3)]
    nn = unit(blur(nn, 2))
    h = ((q - path) * nn).sum(1)
    c = path + nn * (np.maximum(blur(h, smoothen), h) + lift)[:, None]
    side = lambda c: unit(np.cross(nn, unit(np.gradient(c, axis=0))))
    for k in range(5):                                         # työnnä keskilinja ulos, kunnes molemmat reunatkin ovat pinnan päällä
        ss = side(c)
        push = np.zeros(len(c))
        for x in (-.5, 0, .5):
            for i, p in enumerate(c + ss * width * x):
                a_, b_, _ = S.near(p, mid)
                push[i] = max(push[i], lift - (p - a_) @ b_)
        push = np.minimum(push, 25)
        c = c + nn * (push if k == 4 else np.maximum(blur(push, 2), push))[:, None]
        c = c if k == 4 else blur(c, 1)
    if free:                                                   # päät kiinnittyvät varusteeseen irti kankaasta
        t = np.zeros(len(c))
        t[:free], t[-free:] = np.linspace(1, 1 / free, free), np.linspace(1 / free, 1, free)
        c = lerp(c, path, smooth(0, 1, t)[:, None])
        if carry:                                              # päät liikkuvat varusteen mukana
            W = lerp(W, np.array([carry.near(p, mid)[2] for p in path]), smooth(0, .8, t)[:, None])
    ss = side(c)
    prof = ((-1., -lift - 1), (-1., thick * .5), (-.86, thick), (0, thick * 1.05), (.86, thick), (1., thick * .5), (1., -lift - 1))
    Q = np.array([c + ss * (x * width / 2) + nn * o for x, o in prof])
    sh = np.array([.62, .85, 1, .95, 1, .85, .62])[:, None] * shade
    W = np.broadcast_to(blur(W, 2)[None], (7,) + W.shape)
    if wrap:                                                   # suljettu kierros
        Q, W = Q[:, wrap:-wrap - 1], W[:, wrap:-wrap - 1]
    if row is None:
        part.grid(Q, W, sh, mat, flat_uv(Q, TILE[mat]), False, True, tag)
    else:
        band(part, Q, W, np.clip(sh * 1.05, 0, 1), row, bool(wrap), True, width=width, v=[0, .01, .06, .5, .94, .99, 1])
    return c, nn, W


def apron(B, T, tun, top, low, waist, bib=None, seed=1, holes=()):
    """Paksu nahkaesiliina nutun päällä: jäykkiä leveitä taitteita, ommeltu reuna, kulumat ja palojäljet, takana paksuus.
    waist: puolileveys (mm) vyöllä, bib: puolileveys ylhäällä. Vyö kulkee päältä (cfg over)."""
    part = Part(T["apron"])
    zb = B.zb
    S = Skin((tun, ("runko", "hartia", "helma", "reuna", "nauha", "kaitale")))
    per = 970.
    x = np.r_[-1, -.965, -.94, -.90, np.linspace(-.76, .76, 11), .90, .94, .965, 1]
    up = [z for z in (zb + 20, zb + 32, zb + 60, zb + 105, zb + 155, zb + 210, zb + 265, zb + 310) if z < top - 22]
    zs = np.r_[low, low + 5, low + 9, low + 16, np.linspace(low + 45, zb - 62, max(5, round((zb - low) / 48))), zb - 36, zb - 21, zb, up if bib else [zb + 20], ([top - 16, top - 9, top - 5, top] if bib else [zb + 27])]
    m, n = len(zs), len(x)
    f = np.clip((zs - zb) / max(top - zb, 1), 0, 1)
    half = waist + (lerp(0, bib - waist, smooth(.05, .95, f)) if bib else 0)
    half = half + 12 * np.clip((zb - zs) / (zb - low), 0, 1)
    round_ = lambda z: 1 - .06 * smooth(low + 34, low, z)
    C = np.array([x * h * round_(z) / per for z, h in zip(zs, half)])
    p0, nn = B.belt(C, 0)
    hem = B.cfg["hem"]
    R, W = np.full((m, n), np.nan), np.zeros((m, n, len(P.BONES)))
    for i in range(m):
        for j in range(n):
            z = max(zs[i], hem + 4)
            h, w = S.ray(np.array([*(p0[i, j] + nn[i, j] * 260), z]), np.array([*-nn[i, j], 0]), 420)
            if h is not None:
                R[i, j], W[i, j] = 260 - h, w
    full = np.flatnonzero((W.sum(-1) > 0).any(1))
    for i in range(m):                                          # tyhjät painot viereisestä rivistä ja sarakkeesta
        if i not in full:
            W[i] = W[full[np.abs(full - i).argmin()]]
        ok = np.flatnonzero(W[i].sum(1) > 0)
        W[i] = W[i, ok[np.abs(np.arange(n)[:, None] - ok).argmin(1)]]
    R = fill(R)
    env = np.max([np.roll(np.pad(R, 1, mode="edge"), (a, b), (0, 1))[1:-1, 1:-1] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0)
    env = np.maximum(blur(blur(env, 2), 2, 1), env - 6) + B.cfg.get("clear", 6)
    s = (zb - zs) / (zb - low)
    t = np.clip(s, 0, 1)[:, None]
    xx = C * per
    w1, w2 = np.sin(seed), np.cos(seed)
    rng = np.random.default_rng(seed)
    crease = np.zeros((m, n))
    # Kolme leveää jäykkää taitetta vyöltä alas, eri suuntiin; laaksot kapeat, harjat leveät.
    for a, b, am, wd in ((-.55, -.76, 24, 34), (.08, -.14, 26, 38), (.52, .70, 22, 32)):
        c0 = lerp((a + .10 * w1) * waist, (b + .08 * w2) * (waist + 12), t)
        crease += am * (pulse(xx - c0, wd) - .45 * pulse(np.abs(xx - c0) - 1.6 * wd, wd * .7)) * smooth(.02, .22, t) * (1 - .25 * smooth(.7, 1, t))
    # Rintaosassa vinot painumat vyötä kohti ja yksi poikittainen taite.
    if bib:
        u = np.clip((zs - zb) / (top - zb), 0, 1)[:, None]
        for a, sl, am in ((.26, .5, 11), (.50, -.4, 12)):
            crease += am * pulse((u - a) * (top - zb) - sl * xx, 17) * (u > 0) * smooth(1, .8, np.abs(x))[None]
    crease += 2.2 * wave(C * 2 + .13 * zs[:, None] / 100, seed + 3, (3, 5, 7), (.5, .4, .3)) * smooth(0, .1, np.abs(s))[:, None]
    sway = 6 * t ** 1.5 * np.sin(PI * xx / waist + w1)
    r = env + np.maximum(crease + 5 * smooth(0, .3, t) + sway * .5, -1.5 + 0 * crease)
    wb = np.exp(-(np.maximum(np.abs(zs - zb) - 22, 0) / 14) ** 2)[:, None]     # vyö painaa nahan litteäksi
    r = lerp(r, 2.6, wb)
    r = np.where(np.abs(zs - zb)[:, None] < 23, 2.6, np.maximum(r, np.minimum(R + 2.5, r + 30)))
    Q = np.concatenate([p0 + nn * r[..., None], np.broadcast_to(zs[:, None, None], (m, n, 1))], -1)
    Q[..., 2] += (7 * np.sin(PI * xx / waist * .9 + seed) - 10 * np.abs(x)[None] ** 3) * smooth(low + 200, low, zs)[:, None]
    if bib:
        Q[..., 2] -= 9 * np.cos(PI * .5 * x)[None] * smooth(top - 70, top, zs)[:, None]
    lay = blur(blur(crease, 1), 1, 1)
    C_ = np.clip(.93 + .020 * lay, .66, 1.12) * lerp(1, .72, np.exp(-((np.abs(zs - zb) - 27) / 12) ** 2))[:, None]
    edge = np.array([.80, 1.02, .62, 1.0])                     # reuna, pykälä ja ommel
    C_[:, :4] *= edge
    C_[:, -4:] *= edge[::-1]
    C_[:4] *= edge[:, None]
    if bib:
        C_[-4:] *= edge[::-1][:, None]
    # Jäykkä nahka ei seuraa jokaista poimua: painot silotetaan.
    W = blur(blur(W, 1), 1, 1)
    b0 = part.n
    uv = island_uv(Q, TILE[LEATHER])
    part.grid(Q, W, C_, LEATHER, uv, False, False, "ulko")
    K = np.array(part.K[-1]).reshape(m, n, 3)
    P3 = Q
    for hx, hz, rad, dark in holes:                             # palojäljet
        d = np.hypot(xx - hx, zs[:, None] - hz)
        i, j = np.unravel_index(d.argmin(), d.shape)
        d = np.hypot(xx - xx[i, j], zs[:, None] - zs[i])
        K *= (1 - dark * np.exp(-(d / rad) ** 2))[..., None]
    wear = np.exp(-((np.abs(xx) - waist * .45) / 60) ** 2) * np.exp(-((zs[:, None] - lerp(low, zb, .55)) / 90) ** 2)
    K *= (1 + .22 * wear * smooth(-4, 6, lay))[..., None]
    part.K[-1] = K.reshape(-1, 3)
    # Reunan paksuus ja kääntyvä takapinta.
    loop = [(i, 0) for i in range(m)] + [(m - 1, j) for j in range(1, n)] + [(i, n - 1) for i in range(m - 2, -1, -1)] + [(0, j) for j in range(n - 2, 0, -1)]
    a, b = np.array(loop).T
    E, We, Ne = Q[a, b], W[a, b], np.concatenate([nn, np.zeros((m, n, 1))], -1)[a, b]
    ctr = np.stack([xx[a, b] * 0, Q[a, b][:, 1] * 0, 0 * zs[a]], -1)
    ins = np.zeros((len(a), 3))
    tan = np.stack([-nn[a, b][:, 1], nn[a, b][:, 0], 0 * zs[a]], -1)
    ins += tan * np.where(b == 0, 1, np.where(b == n - 1, -1, 0))[:, None]
    ins[:, 2] += np.where(a == 0, 1, np.where(a == m - 1, -1, 0))
    G = np.array([E, E - Ne * 4.2 + ins * .5, E - Ne * 3.6 + ins * 16])
    part.tint = tuple(.8 * x_ for x_ in T["apron"])
    part.grid(G, We[None], np.array([[.8], [.9], [.62]]), LEATHER, flat_uv(np.concatenate([G, G[:, :1]], 1), TILE[LEATHER]), True, True, "reunus")
    part.tint = T["apron"]
    return part, NS(Q=Q, nn=nn, S=S, zs=zs)


def island_uv(Q, tile, it=80):
    m, n = Q.shape[:2]
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=-1).mean(0))]
    v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=-1).mean(1))]
    uv0 = np.stack(np.broadcast_arrays(u[None] - u[-1] / 2, v[:, None]), -1).reshape(-1, 2)
    F = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(m - 1) for j in range(n - 1)]
    uv = P.island(Q.reshape(-1, 3), F, uv0, it).reshape(m, n, 2) / tile
    return lambda i, j: tuple(uv[i, j])


def seppa(B, T, parts):
    a, g = apron(B, T, parts["tunic"], 1345, 492, 178, 104, 3, ((70, 740, 20, .7), (-95, 640, 15, .75), (20, 610, 14, .75), (-40, 1180, 16, .65)))
    # Niskahihna esiliinan yläkulmista kaulan taakse.
    n0 = len(a.F)
    top = [g.Q[-3, 1], g.Q[-3, -2]]
    S = Skin((parts["tunic"], ("runko", "hartia", "nauha", "kaitale")))
    nk = B.b["neck"]
    p1, p2 = top[1], top[0]
    path = catmull([p1 + [-9, 0, -14], p1 + [-9, 2, 12], [88, -62, 1425], [84, 12, 1462], [55, 66, 1448], [0, 84, 1436], [-55, 66, 1448], [-84, 12, 1462], [-88, -62, 1425], p2 + [9, 2, 12], p2 + [9, 0, -14]], 34)
    ribbon(a, S, path, 21, 2.2, LEATHER, .95)
    return dict(apron=a, headband=headband(B, T))


def headband(B, T, mat=LEATHER, z=1598, width=21):
    """Otsanauha tukan päällä: seuraa päätä eikä leiju sen ympärillä."""
    part = Part(T["belt"])
    S = Skin.body(B, ("C_Hair", "C_Skin"))
    a = PI + np.linspace(-.04, TAU + .04, 34)
    o = np.array([0, -42, z])
    d = np.stack([np.sin(a), -np.cos(a), 0 * a], -1)
    rr = np.array([max([150 - (S.ray(o + v * 150 + [0, 0, k], -v, 150)[0] or 150) for k in (-9, 0, 9)]) for v in d])
    rr = np.maximum(blur(rr, 4), rr - 2)
    path = o + d * rr[:, None] + np.array([0, 0, 1.]) * (5 * np.cos(a))[:, None]
    path[-3:] += d[-3:] * 2.6
    nn, tt = d, unit(np.gradient(path, axis=0))
    w = width / 2
    prof = ((-1, -4), (-1, 1), (-.8, 3), (.8, 3), (1, 1), (1, -4))
    Q = np.array([path + nn * h + np.array([0, 0, 1.]) * w * x for x, h in prof])
    part.grid(Q, P.bone(head=1), np.array([.62, .85, 1, 1, .85, .62])[:, None], mat, flat_uv(Q, TILE[mat]), False, False, "otsanauha")
    return part


def cape(B, T, S, hem, ta, tb, seed, folds, trim=None, n=46, m=20, plane=None, turn=(.05, .30), turn_a=None, body=None, arm=None):
    """Viitta: villa laskeutuu kaulalta hartioiden yli ja riippuu niiden uloimmasta kohdasta. hem: {kulma: helman korkeus},
    ta/tb: (ylhäällä, alhaalla) reunojen kulmat asteina (0 edessä, + vasen, 180 selkä). folds: (kulma ylhäällä, kulma alhaalla, mm, leveys mm)."""
    part = Part(T["cloak"])
    part.plain = (tuple(.72 * x for x in T["cloak"]), WOOL)
    G = 72
    an = TAU * np.arange(G) / G
    d = np.stack([np.sin(an), -np.cos(an), 0 * an], -1)
    o = np.array([0, 8, 0.])
    c = np.arange(200) / 200
    ring = B.S(c, np.full(200, B.S1)) - o
    ra = np.arctan2(ring[:, 0], -ring[:, 1]) % TAU
    i = np.argsort(ra)
    r0, z0 = [np.interp(an, ra[i], v[i], period=TAU) for v in (np.hypot(ring[:, 0], ring[:, 1]), ring[:, 2])]
    z0 = z0 - 10 * np.maximum(0, np.cos(an))
    zz = np.arange(1490, 540, -7.)
    raw = np.zeros((G, len(zz)))
    for k in range(G):
        for q, z in enumerate(zz):
            h = S.ray(o + d[k] * 560 + [0, 0, max(z, B.cfg["hem"] + 6)], -d[k], 560)[0]
            raw[k, q] = 0 if h is None else 560 - h
    if arm:                                                    # oikea käsi on vapaa: viitta kulkee sen takaa vartaloa pitkin
        for k in range(G):
            a_ = math.degrees(an[k])
            if 205 < a_ < 335:
                for q, z in enumerate(zz):
                    h = body.ray(o + d[k] * 560 + [0, 0, max(z, B.cfg["hem"] + 6)], -d[k], 560)[0]
                    raw[k, q] = lerp(0 if h is None else 560 - h, raw[k, q], float(smooth(1335, 1395, z)))
    env = np.maximum.accumulate(raw, 1)
    for _ in range(5):
        env = np.maximum((np.roll(env, 1, 0) + 2 * env + np.roll(env, -1, 0)) / 4, raw)
    env = np.maximum(blur(env, 18 if arm else 3, 1), raw) + (11 if arm else 18)
    ss_ = np.arange(0, 1500, 6.)
    PT = np.zeros((G, len(ss_), 2))
    for k in range(G):
        z1 = z0[k] + 4
        q = zz < z1
        pr = np.concatenate([[r0[k] + 1, r0[k] + 4, r0[k] + 8], np.maximum(env[k][q], r0[k] + 6)])
        pz = np.concatenate([[z1 + 2, z1 + 12, z1 + 9], zz[q]])
        L = np.r_[0, np.cumsum(np.hypot(np.diff(pr), np.diff(pz)))]
        PT[k] = np.stack([np.interp(ss_, L, pr), np.interp(ss_, L, pz)], -1)
    # hem: helman korkeus kulmittain, kulmat jatkuvina (etureuna negatiivinen), joten soljen kohdalla on kaksi eri pituutta
    kd = np.arange(-90, 361, 3.)
    hk = np.array(sorted(hem.items()), float)
    hz = np.interp(kd, hk[:, 0], hk[:, 1])
    LT = np.array([ss_[3:][np.argmax(PT[int(round(x / 5)) % G, 3:, 1] <= z)] for x, z in zip(kd, hz)])
    LT = blur(LT, 2)
    v = np.r_[0, .012, .03, np.linspace(.06, 1, m - 3) ** 1.05]
    u = np.linspace(0, 1, n)
    sa, sw = smooth(*(turn_a or turn), v)[:, None], smooth(*turn, v)[:, None]
    if isinstance(ta, dict):                                   # reunan kulma etäisyyden mukaan: sileä kaari soljelta alas
        ea, eb = [blur(np.interp(v, list(e), list(e.values())), 2)[:, None] for e in (ta, tb)]
    else:
        ea, eb = lerp(ta[0], ta[1], sa), lerp(tb[0], tb[1], sw)
    th = np.radians(ea * (1 - u) + eb * u)
    g = th / TAU * G
    a, f = np.floor(g).astype(int), (g % 1)[..., None]
    J = v[:, None] * np.interp(np.degrees(th), kd, LT) / 6
    j0 = np.clip(J.astype(int), 0, len(ss_) - 2)
    fj = (J - j0)[..., None]
    at_ = lambda a: PT[a % G, j0] * (1 - fj) + PT[a % G, j0 + 1] * fj
    RZ = at_(a) * (1 - f) + at_(a + 1) * f
    r, z = RZ[..., 0], RZ[..., 1]
    deg, V = np.degrees(th), v[:, None]
    fo = np.zeros((m, n))
    per = np.radians(1) * np.maximum(r, 120)
    for a0, a1, am, wd in folds:
        x = (deg - lerp(a0, a1, V)) * per
        fo += am * (pulse(x, wd) - .55 * pulse(np.abs(x) - 1.7 * wd, wd * .75)) * smooth(.04, .55, V)
    fo += 5 * wave(deg / 360, seed, (4, 7, 11), (.5, .4, .3)) * smooth(.1, .9, V)
    dn = np.stack([np.sin(th), -np.cos(th), 0 * th], -1)
    Q = o + dn * r[..., None] + np.array([0, 0, 1.]) * z[..., None]
    if arm:                                                    # alaosa riippuu siinä, missä käsi on pelin perusasennossa, ei lepoasennon levällään olevan käden alla
        Q1 = pose(Q.reshape(-1, 3), np.broadcast_to(P.bone(upper_arm_L=1), (m * n, len(P.BONES))), B.poses["k_idle"]).reshape(Q.shape)
        ch = pose(Q.reshape(-1, 3), np.broadcast_to(P.bone(chest=1), (m * n, len(P.BONES))), B.poses["k_idle"]).reshape(Q.shape)
        k = smooth(arm[0], arm[1], Q[..., 2]) * smooth(150, 105, deg) * .40
        Q0, Q = Q, Q + ((Q1 - ch) * [1, 1, 0]) * k[..., None]
        Q = Q0 + blur(blur(Q - Q0, 2), 2, 1)
        full_ = smooth(62, 98, deg) * smooth(188, 150, deg) * smooth(1100, 960, Q[..., 2]) * 96        # tilaa taakse heilahtavalle kädelle
        elbow = 30 * smooth(5, 35, deg) * smooth(150, 120, deg) * smooth(980, 1060, Q[..., 2]) * smooth(1330, 1250, Q[..., 2])
        breast = 9 * smooth(-10, 20, deg) * smooth(80, 50, deg) * smooth(1100, 1180, Q[..., 2]) * smooth(1420, 1360, Q[..., 2])
        Q = Q + dn * (full_ + elbow + breast)[..., None]
        for i_ in range(m):                                    # ei kuitenkaan helman sisään
            for j in range(n):
                if Q[i_, j, 2] < 1000 and i_ > 3:
                    v_ = unit((Q[i_, j] - o) * [1, 1, 0])
                    t_ = np.array([-v_[1], v_[0], 0])
                    h = [body.ray(o * [1, 1, 0] + (v_ + t_ * x_) * 560 + [0, 0, max(Q[i_, j, 2] + z_, B.cfg["hem"] + 6)], -v_, 560)[0] for x_, z_ in ((0, 0), (-.03, 0), (.03, 0), (0, 25))]
                    h = [x_ for x_ in h if x_ is not None]
                    r_ = np.hypot(*(Q[i_, j] - o)[:2])
                    if h and r_ < 560 - min(h) + 25:
                        Q[i_, j, :2] += v_[:2] * (560 - min(h) + 25 - r_)
    N = np.cross(np.gradient(Q, axis=1), np.gradient(Q, axis=0))
    N = unit(N * np.where((N * (dn + [0, 0, .5])).sum(-1) > 0, 1, -1)[..., None])
    N = blur(blur(N, 2), 2, 1)
    lift = np.maximum(fo + 5 * smooth(.1, .6, V), -2)
    lift = lift + 6 * smooth(.10, 0, u)[None] * smooth(.02, .1, V)       # etureuna on takareunan päällä soljen alla
    Q = Q + unit(N) * lift[..., None]
    Q[..., 2] += (5 * np.sin(np.radians(deg) * 3 + seed) + .30 * fo) * smooth(.5, 1, V)
    if plane:                                                  # selässä kannettava esine painaa viitan tasoa vasten
        y1 = plane[0] + plane[1] * (1420 - Q[..., 2])
        lim = smooth(plane[2] - 90, plane[2], Q[..., 2])
        over = np.maximum(Q[..., 1] - y1, 0) * lim
        Q[..., 1] -= over
    mid = lambda p: np.array([0, 0, min(p[2], 1330)])
    W = np.array([[S.near(p, mid(p))[2] for p in row_] for row_ in Q])
    if body:                                                   # käsivarren vieressä viitta seuraa vartaloa, vain käsivarren kohdalla hihaa
        WB = np.array([[body.near(p, mid(p))[2] for p in row_] for row_ in Q])
        if arm:                                                # vasen kylki seuraa olkavartta, alaosa lantiota ja reisiä
            e = [P.BONES.index(b) for b in ("upper_arm_L", "forearm_L", "hand_L")]
            W[..., e[0]] = W[..., e].sum(-1)
            W[..., e[1:]] = 0
            flap = .36 * smooth(-8, 32, deg) * smooth(120, 80, deg) * smooth(1410, 1300, Q[..., 2])      # etuliepeen reuna nousee ojentuvan käden mukana
            W = lerp(W, P.bone(upper_arm_L=1), flap[..., None])
            k = np.maximum(smooth(arm[0], arm[1], Q[..., 2]), smooth(0, 32, deg - arm[2] + 34 * smooth(1190, 1060, Q[..., 2])) * smooth(1430, 1340, Q[..., 2]))
        else:
            k = smooth(96, 122, deg) * smooth(264, 238, deg) * smooth(1430, 1340, Q[..., 2])
        W = lerp(W, WB, k[..., None])
    W = blur(blur(W, 1), 1, 1)
    C = np.clip(.92 + .016 * fo, .62, 1.08) * lerp(.8, 1, smooth(0, .03, V))
    part.grid(Q, W, C, WOOL, island_uv(Q, TILE[WOOL], 160), False, True, "ulko")
    # Reunanauha: etureuna alas, helma, takareuna ylös. Kääntyy reunan yli nurjalle.
    lp = [(i_, 0) for i_ in range(3, m)] + [(m - 1, j) for j in range(1, n)] + [(i_, n - 1) for i_ in range(m - 2, 2, -1)]
    wd = 16. if trim is not None else 11.
    E, Wn, We, Cn = [], [], [], []
    for i_, j in lp:
        dv = (0 if j in (0, n - 1) and i_ < m - 1 else -1) if i_ == m - 1 else 0
        di = -1 if i_ == m - 1 else 0
        dj = 1 if j == 0 else -1 if j == n - 1 else 0
        w_ = unit(sum(unit(Q[i_ + a_, j + b_] - Q[i_, j]) for a_, b_ in ((di, 0), (0, dj)) if a_ or b_))
        k = 1.35 if di and dj else 1.
        E.append((Q[i_, j], w_ * k)), Wn.append(unit(N[i_, j])), We.append(W[i_, j]), Cn.append(C[i_, j])
    e, w_, nn, We, Cn = np.array([x[0] for x in E]), np.array([x[1] for x in E]), np.array(Wn), np.array(We), np.array(Cn)
    X = np.array([e + w_ * a_ + nn * b_ for a_, b_ in ((wd * .8, -2.4), (-.8, -2.2), (-.8, 2.6), (wd, 2.4), (wd + .6, -1))])
    k0 = np.cross(X[2, 1] - X[2, 0], X[3, 0] - X[2, 0]) @ nn[0] < 0
    band(part, X, np.broadcast_to(We, (5,) + We.shape), np.array([.62, .8, 1, .97, .7])[:, None] * np.clip(Cn, .8, 1), trim, False, bool(k0), width=wd, v=[.4, 0, .02, .98, 1])
    return part, NS(Q=Q, N=unit(N), W=W, v=v)


def brooch(part, p, nn, up, W, R=21.):
    """Pyöreä pronssisolki ja neula viitan reunojen päällä."""
    nn = unit(nn)
    tt = unit(np.cross(up, nn))
    uu = np.cross(nn, tt)
    old, part.tint = part.tint, (1, 1, 1)
    a, b = TAU * np.arange(18) / 18, TAU * np.arange(6) / 5
    Q = np.array([[p + (tt * math.cos(x) + uu * math.sin(x)) * (R + 3.2 * math.cos(y)) + nn * 3.2 * math.sin(y) for x in a] for y in b])
    part.grid(Q, W, 1., BRONZE, lambda i, j: (j / 18 * .8, i / 5 * .12), True, False, "solki")
    Q = np.array([[p + tt * x + nn * h + uu * k_ * math.cos(g) + nn * k_ * math.sin(g) for g in TAU * np.arange(5) / 5] for x, h, k_ in ((-R - 6, 2, 1.8), (-R, 5, 3.2), (0, 3, 2.2), (R + 2, 5, 2), (R + 9, 3, .8))])
    part.grid(Q, W, 1., BRONZE, lambda i, j: (i * .05, j * .02), True, True, "solki")
    part.tint = old


def slim(B, tun, cover, rim, most=8.):
    """Vasen hiha kapenee viitan alla; reunan lähellä se palaa omaan väljyyteensä."""
    arm, S, n0 = B.arms["L"], Skin((cover, ("ulko",))), 0
    N = P.welded_normals([tun])[0]
    live = {i for f, t in zip(tun.F, tun.T) if t == "hiha" for i in f}
    for part_ in tun.P:
        for i, p in enumerate(part_):
            if n0 + i not in live or p[0] < 0 or S.ray(p, unit(N[n0 + i]), 120)[0] is None:
                continue
            x = (p - arm.A) @ arm.u
            a = arm.A + arm.u * x if x < arm.Lu else None
            if a is None:
                f = unit(B.b["hand_L"] - arm.B)
                a = arm.B + f * max(0, (p - arm.B) @ f)
            v = p - a
            r = np.linalg.norm(v)
            k = float(smooth(20, 90, math.sqrt(((rim - p) ** 2).sum(1).min())) * smooth(0, 60, x))
            part_[i] = a + v * max(1 - most * k / r, .8)
        n0 += len(part_)


def kantele(part, g, S):
    """Tuohinen kantelekotelo makaa viitan selkää vasten: vanhan mallin mitat, mutta kallistus ja etäisyys viitan tasosta."""
    e0, e1 = unit(np.array([.61, .0435, -.79])), np.array([.7928, 0, .6095])
    e1 = unit(e1 - e0 * (e1 @ e0))
    e2 = np.cross(e0, e1)
    e2 = e2 * np.sign(e2[1])
    n = 12
    a = TAU * np.arange(n) / n
    cs, sn = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .75, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .6
    T_, Wd, Dp = [-298, -296, -279, -178, 178, 276, 297, 299], [2, 34, 60, 76, 105, 87, 40, 2], [2, 28, 34, 37, 41, 38, 28, 2]
    c = np.array([32., 0, 1167.])
    ringq = lambda t, w, h: c + e0 * t + e1 * (cs * w)[:, None] + e2 * (sn * h)[:, None]
    for tilt in np.linspace(-.02, .20, 12):                    # kallistus, jolla kotelo pääsee lähimmäs selkää
        q = unit(np.array([.61, tilt, -.79]))
        e1_ = unit(np.array([.7928, 0, .6095]) - q * (q @ np.array([.7928, 0, .6095])))
        c[1] = 260
        r_ = unit(np.cross(q, e1_))
        r_ = r_ * np.sign(r_[1])
        X = np.concatenate([c + q * t + e1_ * (cs * w)[:, None] + r_ * (sn * h)[:, None] for t, w, h in list(zip(T_, Wd, Dp))[2:-2]])
        gap = [h for h in (S.ray(p + [0, 300, 0], np.array([0, -1., 0]), 700)[0] for p in X) if h is not None]
        gap = min(gap) - 300
        if tilt < -.019 or gap > best[0]:
            best = (gap, tilt, q, e1_, r_)
    gap, tilt, e0, e1, e2 = best
    c[1] = 260 - gap + 2
    print("kotelo: kallistus", round(tilt, 3), "keskikohta", c.round())
    W = g.W[np.unravel_index(((g.Q - (c - e2 * 40)) ** 2).sum(-1).argmin(), g.Q.shape[:2])]
    old, part.tint = part.tint, (.60, .43, .245)
    Q = np.array([ringq(*x) for x in zip(T_, Wd, Dp)])
    fl = np.cross(Q[3, 1] - Q[3, 0], Q[4, 0] - Q[3, 0]) @ (Q[3, 0] - c - e0 * -178) < 0
    s_ = np.r_[0, np.cumsum(np.linalg.norm(np.roll(Q[3], -1, 0) - Q[3], axis=1))]
    part.grid(Q, W, np.array([.8, .85, 1, 1, 1, 1, .8, .7])[:, None] * np.where(sn < -.5, .7, 1), BARK, lambda i, j: (s_[j] / TILE[BARK], T_[i] / TILE[BARK]), True, bool(fl), "kotelo")
    part.tint = old
    for t in (-190, 0, 190):
        w, h = np.interp(t, T_, Wd), np.interp(t, T_, Dp)
        Q = np.array([ringq(t + x, w + o_, h + o_ * np.where(sn < 0, .35, 1)) for x, o_ in ((-7, -1), (0, 5.5), (7, -1))])
        part.grid(Q, W, np.array([.8, 1, .8])[:, None], LEATHER, lambda i, j: (s_[j] / TILE[LEATHER], i * 9 / TILE[LEATHER]), True, bool(fl), "vanne")


def cull(tun, cover, rim, dist=70., far=70., upto=None):
    """Poista nutun neliöt, jotka jäävät kauas viitan reunoista sen alle: niitä ei näe mistään asennosta."""
    X = tun.arrays()[0]
    S = Skin((cover, ("ulko",)))
    N = P.welded_normals([tun])[0]
    keep = []
    for i, (f, t) in enumerate(zip(tun.F, tun.T)):
        c = X[list(f)].mean(0)
        hide = t in ("runko", "helma", "hiha", "vyo") and (upto is None or upto(c, t)) and np.min(((rim - c) ** 2).sum(1)) > dist ** 2 and S.ray(c, unit(N[list(f)].mean(0)), far)[0] is not None
        if not hide:
            keep.append(i)
    for k in ("F", "U", "M", "T"):
        a = getattr(tun, k)
        a[:] = [a[i] for i in keep]


def sash(B, T, width=42.):
    """Kudottu nauhavyö: kierros vyötärön ympäri, solmu ja kaksi hapsuista päätä nutun etuosan päällä."""
    part = Part(T["linen"])
    w0, zb, w = P.bone(hips=1), B.zb, width / 2
    n = 40
    c = np.arange(n) / n
    wav = 1.5 * np.sin(TAU * 3 * c + 1)
    Q = np.array([[*B.belt(c, r_)[0].T, zb + h + wav] for r_, h in ((-2, -w + 1), (4, -w), (5.5, -w + 3), (4.4, 0), (5.5, w - 3), (4, w), (-2, w - 1))]).transpose(0, 2, 1)
    m0 = len(part.F)
    band(part, Q, w0, np.array([.62, .85, 1, .93, .95, .8, .62])[:, None], NELIO, True, width=width, v=[0, .01, .07, .5, .93, .99, 1])
    for i in range(m0, len(part.F)):
        part.T[i] = "vyo"
    p, nn = B.belt(np.array([.045]), 5.)
    p, nn = np.array([*p[0], zb]), np.array([*nn[0], 0])
    tt = np.cross([0, 0, 1.], nn)
    a = TAU * np.arange(10) / 10                              # solmu: nauha kiertää poikki
    K = np.array([[p + tt * (x * (1 + .12 * math.cos(q))) + np.array([0, 0, 1.]) * h * math.sin(q) + nn * (5 + 9.5 * math.cos(q)) for q in a] for x, h in ((-13, 17), (-11, 21), (0, 22.5), (11, 21), (13, 17))])
    band(part, K.transpose(0, 1, 2), w0, np.array([.65, .9, 1, .9, .65])[:, None], NELIO, True, True, width=30, v=[0, .1, .5, .9, 1])
    return part


def tails(B, T, part, S, ends=((.050, 268, .10), (.092, 216, .55)), width=32.):
    """Vyön päät: roikkuvat solmusta helman laskosten päällä, alareunassa kierretyt hapsut."""
    zb = B.zb
    for c0, L, ph in ends:
        zs = zb - np.linspace(8, L, 11)
        cx = c0 + .004 * np.sin(np.linspace(0, 5, 11) + ph * 6)
        path = []
        for z, c_ in zip(zs, cx):
            p, nn = B.belt(np.array([c_]), 220)
            h = [S.ray(np.array([*(p[0] + np.array([-nn[0][1], nn[0][0]]) * q), z]), np.array([*-nn[0], 0]), 300)[0] for q in (-width / 2, 0, width / 2)]
            h = min([x for x in h if x is not None] or [213.])
            path.append(np.array([*(p[0] - nn[0] * h), z]))
        path = np.array(path)
        path[0] = [*B.belt(np.array([.045]), 11)[0][0], zb - 8]
        path[1:, :2] = blur(path[:, :2], 1)[1:]
        nn = np.array([[*B.belt(np.array([c_]), 0)[1][0], 0] for c_ in cx])
        tt = np.cross([0, 0, 1.], nn)
        tw = 3 * np.sin(np.linspace(0, 6, 11) + ph * 5)
        prof = ((-1, -1), (-1, 2.), (-.5, 3.4), (.5, 3.4), (1, 2.), (1, -1))
        Q = np.array([path + tt * (x * width / 2) + nn * (h + 3 + x * tw)[:, None] for x, h in prof])
        W = blur(np.array([S.near(p, (0, 0, p[2]))[2] for p in path]), 2)
        W[0] = P.bone(hips=1)
        band(part, Q, np.broadcast_to(W, (6,) + W.shape), np.array([.65, .9, 1, 1, .9, .65])[:, None], NELIO, False, True, width=width, v=[0, .02, .24, .76, .98, 1])
        e, n1, t1 = path[-1], nn[-1], tt[-1]
        for k in range(6):
            x = (k - 2.5) / 2.5 * (width / 2 - 2.5)
            ln = 40 + 7 * math.sin(k * 2.3 + ph * 9)
            F = np.array([[e + t1 * (x * (1 + .15 * f) + s_ * (2.7 - 1.0 * f)) + n1 * (5.5 + o_ + 2 * math.sin(k + 3 * f)) - np.array([0, 0, ln * f - 3]) for s_, o_ in ((-1, -1), (0, 1.6), (1, -1))] for f in (0, .5, 1)])
            part.tint = (.36, .055, .045) if k % 2 else T["linen"]
            part.grid(F, W[-1], np.array([[.7], [1], [.85]]), LINEN, flat_uv(F, TILE[LINEN]), False, False, "hapsu")
        part.tint = T["linen"]


def tietaja(B, T, parts):
    tun = parts["tunic"]
    S = Skin((tun, None))
    cl, g = cape(B, T, S, {-90: 640, 60: 610, 90: 575, 120: 580, 150: 620, 180: 700, 210: 780, 235: 860, 262: 960, 285: 1120, 302: 1240},
                 {0: -80, .08: -76, .15: -78, .20: -60, .25: -24, .31: 14, .37: 40, .46: 58, .60: 70, 1: 80}, {0: 302, .10: 299, .16: 295, .24: 281, .33: 259, .42: 247, .60: 243, 1: 238}, 5,
                 ((-62, 66, 14, 17), (-48, 80, 17, 19), (-20, 90, 19, 21), (20, 102, 17, 22), (62, 116, 13, 21), (105, 134, 20, 24), (128, 152, 25, 25), (152, 171, 18, 21), (172, 192, 26, 25), (205, 211, 21, 23), (235, 230, 14, 17)),
                 body=Skin((tun, ("runko", "hartia", "helma"))), trim=NELIO, n=38, m=23, plane=(212, .055, 900), arm=(1070, 740, 126))
    rim = np.concatenate([g.Q[2:, 0], g.Q[-1], g.Q[2:, -1]])
    tails(B, T, parts["belt"], S)
    h = hat(B, T)
    SH = Skin((h, ("resori",)))
    z = h.arrays()[0][:, 2]
    a = PI + TAU * np.arange(-4, 33) / 28                      # neljän pisteen limitys: silotus ei näe saumaa
    lo = np.array([h.arrays()[0][np.abs((np.arctan2(h.arrays()[0][:, 0], -(h.arrays()[0][:, 1] + 42)) - x + PI) % TAU - PI) < .2][:, 2].min() for x in a])
    rr = np.array([160 - (SH.ray(np.array([0, -42, zz + 29]) + 160 * np.array([math.sin(x), -math.cos(x), 0]), np.array([-math.sin(x), math.cos(x), 0]), 160)[0] or 60) for x, zz in zip(a, lo)])
    path = np.stack([np.sin(a) * rr, -42 - np.cos(a) * rr, blur(lo, 3) + 29], -1)
    ribbon(h, SH, path, 22, 2.2, TRIM, mid=(0, -42, 1610), row=NELIO, smoothen=4, wrap=4)
    st = Part(T["belt"])                                       # kantelekotelon kantohihna: olan yli ja kainalon ali
    kantele(st, g, Skin((cl, ("ulko",))))
    S2 = Skin((tun, None), (cl, None))
    yk = lambda x, z: st.arrays()[0][np.abs(st.arrays()[0] - [x, 0, z])[:, [0, 2]].sum(1).argsort()[:6], 1].min() + 12
    pth = catmull([[-72, yk(-72, 1352), 1352], [-100, 175, 1420], [-112, 60, 1478], [-116, -30, 1478], [-128, -110, 1400], [-150, -140, 1310], [-190, -90, 1215], [-195, 0, 1165], [-165, 100, 1140], [-70, 185, 1135], [14, yk(14, 1165), 1165]], 24)
    ribbon(st, S2, pth, 24, 2.5, LEATHER, smoothen=4, free=5, carry=Skin((st, ("kotelo",))))
    slim(B, tun, cl, rim)
    side_ = lambda c, t: math.degrees(math.atan2(c[0], 8 - c[1])) % 360 > (66 if 1000 < c[2] < 1200 else 98 if c[2] < 1000 else 74)
    arm = B.arms["L"]
    back_ = lambda c: (lambda v: v[1] > 0 and v[0] > -20)(c - arm.A - arm.u * ((c - arm.A) @ arm.u))      # vain hihan takaosa: etuosa näkyy, kun käsi ojentuu
    cull(parts["belt"], cl, rim, 70, 230, side_)
    cull(tun, cl, rim, 65, 230, lambda c, t: (c - B.arms["L"].A) @ B.arms["L"].u < B.arms["L"].Lu - 70 and (c[2] > 1390 or back_(c)) if t == "hiha" else c[2] > 1330 or c[2] > 1215 and c[0] > 25 or side_(c, t))
    return dict(cloak=cl, hat=h, knife=knife(B, T, tun), strap=st)


def seppa_markkina(B, T, parts):
    tun = parts["tunic"]
    S = Skin((tun, None))
    cl, g = cape(B, T, S, {-90: 1235, -44: 1215, 0: 1185, 45: 1200, 90: 1215, 135: 1180, 180: 1160, 225: 1185, 270: 1225, 302: 1240}, (-66, -44), (302, 288), 9,
                 ((-30, -14, 13, 18), (0, 12, 12, 19), (32, 38, 13, 18), (62, 60, 9, 18), (92, 100, 10, 20), (128, 122, 14, 20), (150, 152, 15, 20), (180, 185, 17, 22), (212, 214, 13, 20), (240, 242, 11, 20), (270, 268, 9, 20)),
                 n=47, m=14, turn=(.16, .95))
    i = int(np.argmin(np.abs(g.v - .20)))
    p = (g.Q[i, 0] + g.Q[i, -1]) / 2
    q, nn, w = Skin((cl, ("ulko", "nauha", "kaitale"))).near(p, p * [.5, .5, 1] - [0, 0, 60])
    brooch(cl, q + nn * 6, nn, np.array([.2, 0, 1.]), w)
    return dict(cloak=cl, knife=knife(B, T, tun), headband=headband(B, T))


def salli_markkina(B, T, parts):
    st = Part(T["belt"])
    S = Skin((parts["tunic"], ("runko", "hartia", "helma", "nauha", "kaitale")), (parts["belt"], None))
    pth = catmull([[34, 204, 1072], [26, 180, 1100], [-45, 160, 1220], [-92, 120, 1350], [-112, 50, 1460], [-112, -30, 1462], [-88, -120, 1370], [-30, -170, 1260], [50, -165, 1150], [135, -120, 1062], [190, -30, 1030], [186, 60, 1045], [146, 176, 1074], [140, 204, 1068]], 52)
    ribbon(st, S, pth, 34, 2.5, LEATHER, smoothen=4, free=5, carry=Skin((NS(arrays=lambda: (B.baseP, B.baseW), F=[tuple(B.base.data.polygons[i].vertices) for c in B.comps if c.mat == "C_Leather" and c.lo[1] > 100 for i in c.faces], T=[None] * 9999, n=0), None)))
    return dict(strap=st)


def lapsi(B, T, parts):
    return dict(apron=apron(B, T, parts["tunic"], 1030, 575, 128, None, 11, ())[0])


def kauppias(B, T, parts):
    """Varakkaan kauppiaan sininen alusnuttu lyhythihaisen päällystakin alla ja vino kultanauhainen etureuna."""
    tun, old = parts["tunic"], B.cfg
    un = Part(T["under"])
    un.plain = (T["under"], WOOL)
    B.cfg = dict(old, hem=604, flare=(66, 56), seed=old["seed"] + 5)
    del B.pl
    hem, top = 604, B.zb - 20
    n = len(B.pleat_cols())
    at = lambda z: B.pleat_cols(float(np.clip((top - z) / (top - hem), 0, 1.05)))
    s_ = lambda z, i: B.skirt(at(z), np.full(n, float(z)), i)
    seams = [int(np.argmin(np.abs(at(top) - x))) for x in (.25, .75)]
    zs = np.r_[hem + 24, np.linspace(hem + 24, old["hem"] - 45, 6)[1:], old["hem"] - 18, old["hem"] + 2, old["hem"] + 40]
    Q, C, W = [], [], []
    for z in zs:
        Q.append(s_(z, 24 * float(smooth(old["hem"] - 45, old["hem"] - 2, z)))), C.append(np.clip(.90 + .13 * B.crease, .66, 1) * lerp(1, .6, smooth(old["hem"] - 40, old["hem"] + 10, z))), W.append(B.skirt_w(Q[-1]))
    rings(un, np.array(Q), np.array(W), np.array(C), WOOL, TILE[WOOL], seams, 40)
    s_(hem, 0)
    cr = np.clip(.88 + .17 * B.crease, .7, 1)
    Q = np.array([s_(z, i) for z, i in ((hem - 1, 5.), (hem - 3, 1.), (hem + 1, -2.), (hem + 20, -2.), (hem + 24, .3))])
    rings(un, Q, B.skirt_w(Q), np.array([.6, .85, 1, 1, .62])[:, None] * cr, WOOL, TILE[WOOL], seams, 10, "reuna")
    B.cfg = old
    del B.pl
    for side in "LR":
        arm = B.arms[side]
        cuff = arm.rays(B.base, ("C_Linen", "M_MK_Trim_pk"), 8)[1] - 1
        m, bh = 24, BAND * .95
        th = np.arange(m) / m
        coat = arm.end
        rad = lambda x: np.maximum(np.minimum(lerp(arm.radius(th, np.full(m, x)).mean(), arm.radius(th, np.full(m, x)), .7) - 4 + arm.folds(th, np.full(m, x), cuff) * smooth(coat - 5, coat + 45, x),
                                              arm.radius(th, np.full(m, x)) + lerp(-8, 30, float(smooth(coat - 5, coat + 45, x)))), arm.skin(th, np.full(m, x)) + 4)
        d = np.r_[np.linspace(coat - 34, cuff - bh, 9)]
        fl = side == "L"
        Q, W = np.array([arm.point(th, x, rad(x)) for x in d]), np.array([arm.weights(np.full(m, x)) for x in d])
        f = np.array([arm.folds(th, np.full(m, x), cuff) for x in d])
        rings(un, Q, W, np.clip(.95 + .03 * f, .66, 1) * lerp(.6, 1, smooth(coat - 10, coat + 24, d))[:, None], WOOL, TILE[WOOL], [0], 30, "hiha", flip=fl)
        dd = (cuff - bh - .5, cuff - bh, cuff - bh / 2, cuff)
        Q, W = np.array([arm.point(th, x, rad(x) + o_) for x, o_ in zip(dd, (-.5, 2.2, 2.4, 2.))]), np.array([arm.weights(np.full(m, x)) for x in dd])
        band(un, Q, W, np.array([[.7], [1], [1], [1]]), NELIO, True, flip=fl, rev=True, width=bh, v=[0, .02, .5, 1])
        Q = np.array([Q[-1], arm.point(th, cuff + 1.5, rad(cuff) + .2), arm.point(th, cuff - 40, lerp(rad(cuff) - 2.5, arm.skin(th, np.full(m, cuff - 40)) + 1.5, .9))])
        rings(un, Q, np.concatenate([W[-1:], W[-1:], arm.weights(np.full(m, cuff - 40))[None]]), np.array([[1], [.85], [.6]]), WOOL, TILE[WOOL], [0], 5, "vuori", flip=fl)
    cavity(un, WOOL)
    # Vino etureuna kaulalta vasemmalle lantiolle, katkeamatta vyön ali.
    S = Skin((tun, None))
    zs = np.r_[np.linspace(1392, B.zb + 34, 17), B.zb + 24, B.zb + 14, B.zb, B.zb - 14, B.zb - 24, np.linspace(B.zb - 34, old["hem"] - 1, 7)]
    cx = np.interp(zs, [old["hem"], B.zb, 1200, 1392], [.100, .088, .030, -.058])
    path, W = [], []
    for z, c_ in zip(zs, cx):
        p, nn = B.belt(np.array([c_]), 0)
        nv = np.array([*nn[0], 0])
        h, w_ = S.ray(np.array([*p[0], z]) + nv * 250, -nv, 420)
        rr = 1.5 if h is None or abs(z - B.zb) < 23 else 250 - h
        path.append(np.array([*p[0], z]) + nv * rr), W.append(P.bone(hips=1) if w_ is None else w_)
    path, W = np.array(path), blur(np.array(W), 1)
    tt = unit(np.gradient(path, axis=0))
    nn = np.array([[*B.belt(np.array([c_]), 0)[1][0], 0] for c_ in cx])
    ss = unit(np.cross(nn, tt))
    nn = unit(np.cross(tt, ss))
    sg = 1 if ss[0][0] > 0 else -1
    Q = np.array([path + ss * sg * x + nn * o_ for x, o_ in ((-14, -3), (-13.6, 3.4), (0, 4.4), (12.6, 4.8), (14, 3.2), (14, -5))])
    fl = np.cross(Q[2, 1] - Q[2, 0], Q[3, 0] - Q[2, 0]) @ nn[0] < 0
    band(tun, Q, np.broadcast_to(W, (6,) + W.shape), np.array([.65, 1, 1, 1, .85, .6])[:, None], KULTA, False, bool(fl), width=BAND, v=[0, .02, .5, .97, .99, 1])
    return dict(under=un)


def boot(B, T, part, side, sg, axis, zz, R, dirs, shoe, skin):
    """Saapasvarsi pelin kengän jatkoksi: pehmeä nahka rypyttyy nilkassa, kolme hihnaa ja käännetty suu."""
    part.tint = T["boot"]
    n = len(dirs)
    th = np.arange(n) / n
    top = 296.
    base = lambda z: np.array([np.interp(z, zz, R[:, j]) for j in range(n)])
    sm = lambda z: lerp(base(z), base(z).mean(), .35)

    def ringr(z, o, wob=0.):
        r = sm(z) + o + wob
        lim = np.array([np.interp(z, shoe.z, shoe.r[:, j]) for j in range(n)]) - 5
        return lerp(r, np.minimum(r, lim), float(smooth(shoe.top + 6, shoe.top - 1, z)))
    pt = lambda z, r: axis(z) + dirs * r[:, None]
    rows = [(104, 0, .6), (118, 0, .62), (shoe.top + 2, 1, .66), (shoe.top + 12, 7, .95), (156, 2, .78), (170, 8, 1), (188, 2.5, .8), (206, 7, 1), (232, 5, .95), (262, 6.5, 1), (284, 7.5, 1), (top - 2, 9, 1), (top, 7, .9), (top - 2, 4, .7), (top - 30, 1, .6)]
    Q = np.array([pt(z, ringr(z, o, 2.4 * np.sin(TAU * (2 * th + z * .013)) * smooth(140, 160, z) * smooth(280, 250, z))) + np.array([0, 0, 1.]) * (5 * np.sin(TAU * th + z * .05) * float(smooth(140, 160, z) * smooth(250, 215, z)))[:, None] for z, o, _ in rows])
    rings(part, Q, skin(Q), np.array([r_[2] for r_ in rows])[:, None], LEATHER, TILE[LEATHER], [0], 30, "saapas", flip=sg > 0)
    part.tint = T["belt"]
    for z, tilt in ((170, 5), (216, -6), (268, 4)):
        w = 7.5
        dz = tilt * np.sin(TAU * th + 1)
        Q = np.array([pt(z + h, ringr(z + h, o)) + np.array([0, 0, 1.]) * dz[:, None] for h, o in ((-w, 5), (-w, 10.8), (-w + 2, 12.4), (w - 2, 12.4), (w, 10.8), (w, 5))])
        part.grid(Q, skin(Q), np.array([.6, .85, 1, 1, .85, .6])[:, None], LEATHER, flat_uv(np.concatenate([Q, Q[:, :1]], 1), TILE[LEATHER]), True, sg > 0, "saapas")
        j = 11 if z != 216 else 12                              # pronssinasta ulkosyrjällä
        c0 = axis(z) + dirs[j] * (ringr(z, 12.4)[j]) + np.array([0, 0, dz[j]])
        tt = np.cross([0, 0, 1.], dirs[j])
        a = TAU * np.arange(8) / 8
        K = np.array([[c0 + (tt * math.cos(q) + np.array([0, 0, 1.]) * math.sin(q)) * r_ + dirs[j] * h for q in a] for r_, h in ((6.5, -1), (6, 2), (.4, 3.4))])
        part.tint = (1, 1, 1)
        part.grid(K, skin(K), 1., BRONZE, lambda i, q: (i * .1, q * .03), True, False, "nasta")
        part.tint = T["belt"]


def catmull(p, n):
    p = np.array(p, float)
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for x in np.linspace(0, len(p) - 1.0001, n):
        i, t = int(x), x % 1
        a, b, c, d = q[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def salli(B, T, parts):
    return dict(apron=apron(B, T, parts["tunic"], 1030, 575, 150, None, 7, ((55, 700, 14, .5),))[0])


def urho(B, T, parts):
    return dict(hat=hat(B, T), knife=knife(B, T, parts["tunic"]))


# ---------- kokoaminen ----------
def stick(tun):
    """Kauluksen nauha liikkuu täsmälleen sen kolmion mukana, jonka päällä se on."""
    X, W = tun.arrays()[0], tun.finalW
    F = [q for f, t in zip(tun.F, tun.T) if t in ("runko", "hartia") for q in ([f] if len(f) == 3 else [(f[0], f[1], f[2]), (f[0], f[2], f[3])])]
    tree = tree_of(X, F)
    for i in range(*tun.collar):
        q, _, k, _ = tree.find_nearest(Vector(X[i]))
        f = list(F[k])
        a = np.array([np.linalg.norm(np.cross(X[f[(j + 1) % 3]] - q, X[f[(j + 2) % 3]] - q)) for j in range(3)])
        w = a @ W[f] / a.sum()
        w[np.argsort(-w)[4:]] = 0
        tun.finalW[i] = w / w.sum()


def build(folk):
    out = {}
    for h, B in folk.items():
        T = B.cfg["tint"]
        parts = dict(tunic=tunic(B, T), legs=legs(B, T))
        if not B.cfg.get("boots"):                               # kauppiaan heloitettu vyö säilyy vanhasta mallista
            parts["belt"] = sash(B, T) if B.cfg.get("sash") else belt(B, T)
        parts.update(globals()[B.cfg["extra"]](B, T, parts))
        for p in parts.values():
            p.N = P.welded_normals([p])[0]
            W = split_shoulder(p.arrays()[1], p.arrays()[0], B.b)
            W = np.where(W < .004, 0, W)
            np.put_along_axis(W, np.argsort(-W, 1)[:, 4:], 0, 1)
            p.finalW = W / W.sum(1, keepdims=True)
        stick(parts["tunic"])
        out[h] = parts
    return out


def to_object(h, B, parts, mats):
    """Hahmon kaikki osat yhdeksi solmuksi `<hahmo>_asu`: yksi piirtokutsu materiaalia kohti."""
    P_, F, U, M, n0 = [], [], [], [], 0
    for p in parts.values():
        P_.append(p.arrays()[0])
        F += [tuple(i + n0 for i in f) for f in p.F]
        U += p.U
        M += p.M
        n0 += p.n
    name = h + "_asu"
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in np.concatenate(P_) * .001 * B.kk], [], F)
    used = [m for m in MATS if m in M]
    for m in used:
        me.materials.append(mats[m])
    me.polygons.foreach_set("material_index", [used.index(m) for m in M])
    s = B.kk                                                   # lapsen kudos on yhtä karkeaa kuin aikuisen
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate([np.asarray(u).ravel() * (1 if m == TRIM else s) for u, m in zip(U, M)]).astype(np.float32))
    K = np.concatenate([p.colour() for p in parts.values()])
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate([K, np.ones((n0, 1))], 1).astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(F))
    assert len(me.polygons) == len(F)
    me.normals_split_custom_set_from_vertices([tuple(n) for p in parts.values() for n in p.N])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    W = np.concatenate([p.finalW for p in parts.values()])
    for b, bn in enumerate(P.BONES):
        g = ob.vertex_groups.new(name=bn)
        for i in np.nonzero(W[:, b])[0]:
            g.add([int(i)], float(W[i, b]), "REPLACE")
    rig = B.src.copy()
    rig.data = B.src.data.copy()
    rig.name = rig.data.name = "RIG_kyla_" + h
    rig.animation_data_clear()
    bpy.context.scene.collection.objects.link(rig)
    for b in rig.pose.bones:                                    # lepoasento
        b.matrix_basis = Matrix()
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for n in HALF:
        a = rig.data.edit_bones[n.replace("_half", "")]
        b = rig.data.edit_bones.new(n)
        b.head, b.tail, b.roll, b.parent, b.use_connect = a.head, a.tail, a.roll, a.parent, False
        for k in a.keys():
            if k != "name":
                b[k] = a[k]
    bpy.ops.object.mode_set(mode="OBJECT")
    ob.parent = rig
    ob.modifiers.new("Armature", "ARMATURE").object = rig
    return ob, rig


def export(keep):
    main_scene, sc = bpy.context.window.scene, bpy.data.scenes.new("vienti")      # lähteiden tyhjät solmut eivät tule mukaan
    for o in keep:
        sc.collection.objects.link(o)
    bpy.context.window.scene = sc
    for o in keep:
        o.select_set(True)
    tmp = OUT.with_name("kyla_dress_m.tmp.glb")
    bpy.ops.export_scene.gltf(
        filepath=str(tmp), export_format="GLB", use_selection=True, use_active_scene=True, export_image_format="WEBP", export_image_quality=84,
        export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_apply=False,
        export_skins=True, export_animations=False, export_morph=False, export_yup=True, export_cameras=False, export_lights=False,
        export_extras=True)
    bpy.context.window.scene = main_scene
    size = tmp.stat().st_size
    if "koe" in ARGS:
        tmp.unlink()
    else:
        os.replace(tmp, OUT)
    return size


def write_meta(folk):
    """Pelin ohje: mitä liitetään ja mitä vanhasta piilotetaan. Muiden (naisten) rivit jäävät ennalleen."""
    data = json.loads(META.read_text(encoding="utf8")) if META.exists() else {}
    for h, B in folk.items():
        mid = lambda c: [c.mat] + [round(float(x) * .001 * B.kk, 4) + 0. for x in (c.mid[0], c.mid[2], -c.mid[1])]
        data[h] = dict(parts=[h + "_asu"], hide=B.cfg["hide"], drop=[mid(c) for c in B.drop], shoes=B.cfg.get("scale", bool(B.cfg.get("shoes"))))
    META.write_text("{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in data.items()) + "\n}\n", encoding="utf8")


# ---------- mittaukset ----------
def calm(name):
    return name == "rest" or name.startswith(("kavely", "k_idle", "k_kavely", "k_rest", "guard", "keihas_guard"))


def collisions(B, parts):
    tun, leg, blt = parts["tunic"], parts["legs"], parts.get("belt")
    low = "under" if "under" in parts else "tunic"
    lo = parts[low]
    X = {k: p.arrays()[0] for k, p in parts.items()}
    T0 = X["tunic"]
    hemF = [f for f, t in zip(tun.F, tun.T) if t in ("helma", "reuna") and T0[list(f), 2].max() < B.zb + 5]
    L0 = X[low]
    lowF = [f for f, t in zip(lo.F, lo.T) if t in ("helma", "reuna") and L0[list(f), 2].max() < B.zb + 5]
    lowF = [f for f in lowF if np.cross(L0[f[2]] - L0[f[0]], L0[f[3]] - L0[f[1]]) @ ((L0[list(f)].mean(0) - [0, -5, 0]) * [1, 1, 0]) > 0]
    hemF = [f for f in hemF if np.cross(T0[f[2]] - T0[f[0]], T0[f[3]] - T0[f[1]]) @ ((T0[list(f)].mean(0) - [0, -5, 0]) * [1, 1, 0]) > 0]
    trF = P.pick(leg, ["housut"])
    wrF = P.pick(leg, ["kaare"])
    out = {}
    for name, M in B.poses.items():
        Q = {k: pose(X[k], p.finalW, M) for k, p in parts.items()}
        lim = 3 if calm(name) else 10
        r = out[name] = {}

        def note(key, d):
            d = np.asarray(d)
            r[key] = (round(float(d.max()), 1) if len(d) else 0., round(float((d > lim).mean()) * 100, 2) if len(d) else 0.)
        note("housut>nuttu", P.outside(Q["legs"], trF, Q[low], lowF))
        for s, sg in (("L", 1), ("R", -1)):
            arm = B.arms[s]
            ax = [pose(B.b[n + "_" + s][None], P.bone(**{b + "_" + s: 1})[None], M)[0] for n, b in
                  (("upper_arm", "upper_arm"), ("forearm", "forearm"), ("hand", "forearm"))]
            sk = B.skin_arm[s]
            sl = [f for f, t in zip(lo.F, lo.T) if t in ("hiha", "nauha", "hartia", "kaitale", "kaaro") and L0[f[0], 0] * sg > B.b["upper_arm_L"][0]]
            note("iho>hiha " + s, P.outside_arm(pose(*sk, M), ax, Q[low], sl, ((sk[0] - arm.B) @ arm.f > 0).astype(int)))
        if "under" in parts:
            note("alus>takki", P.outside(Q["under"], [f for f, t in zip(lo.F, lo.T) if t == "helma" and L0[list(f), 2].min() > B.cfg["hem"] + 4], Q["tunic"], hemF, 40))
        bf = [f for f in tun.F if abs(T0[list(f), 2].mean() - B.zb) < 24]
        bf = [f for f in bf if P.belt_gap(B, T0[list(f)].mean(0)) < 4]      # vyön yli pussittava kangas kuuluu ulkopuolelle
        assert len(bf) > 40, (B.h, len(bf))
        if blt:
            note("nuttu>vyo", P.outside(Q["tunic"], bf, Q["belt"], P.pick(blt, ["vyo"]), 30))
        # Kaulan ja rinnan iho nutun yläosan läpi.
        body = [f for f, t in zip(tun.F, tun.T) if t in ("runko", "hartia")]
        BP = pose(B.baseP, B.baseW, M)
        sf = [f for f in B.skinF[::3] if B.baseP[f[0], 2] < B.b["neck"][2] - 10 and abs(B.baseP[f[0], 0]) < 140]
        tr = tree_of(Q["tunic"], body)
        d = []
        for f in sf:
            q = BP[list(f)]
            nn = np.cross(q[1] - q[0], q[2] - q[0])
            L = np.linalg.norm(nn)
            if L < 1e-3:
                continue
            nn = Vector(nn / L)
            h, g = tr.ray_cast(Vector(q.mean(0)), -nn, 40), tr.ray_cast(Vector(q.mean(0)), nn, 200)
            d.append(h[3] if h[0] and not g[0] and h[1].dot(nn) > .1 else 0)
        note("iho>kaulus", d or [0])
        for k in ("apron", "cloak", "coat"):                    # nuttu ja housut uloimman kerroksen läpi, ja uloin kerros varusteiden läpi
            if k not in parts:
                continue
            of = [f for f, t in zip(parts[k].F, parts[k].T) if t == "ulko"]
            if k != "coat":                                    # vyön kohdalla nuttu pussittaa esiliinan kulman yli: se on oikein
                note("nuttu>" + k, P.outside(Q["tunic"], [f for f, t in zip(tun.F, tun.T) if t in ("runko", "helma", "reuna", "nauha") and len(f) == 4 and (k != "apron" or abs(T0[list(f), 2].mean() - B.zb) > 24)], Q[k], of, 30))
            note("housut>" + k, P.outside(Q["legs"], trF, Q[k], of, 60))
            if k == "cloak":                                   # hihan ja hartian neliöt, jotka ovat levossa yli 25 mm viitan reunan sisäpuolella
                if not hasattr(B, "underF"):
                    I = {q: pose(X[q], parts[q].finalW, B.poses["k_idle"]) for q in (k, "tunic")}
                    PS = lambda q: NS(arrays=lambda: (I[q], parts[q].finalW, None), F=parts[q].F, T=parts[q].T, n=parts[q].n)
                    SC, N0, T1 = Skin((PS(k), ("ulko",))), P.welded_normals([PS("tunic")])[0], I["tunic"]
                    rim = I[k][[i for f, t in zip(parts[k].F, parts[k].T) if t in ("nauha", "kaitale") for i in f]]
                    B.underF = [f for f, t in zip(tun.F, tun.T) if t in ("hiha", "hartia") and len(f) == 4 and ((rim - T1[list(f)].mean(0)) ** 2).sum(1).min() > 625
                                and any(SC.ray(T1[list(f)].mean(0), sg_ * unit(N0[list(f)].mean(0)), far_)[0] is not None for sg_, far_ in ((1, 90), (-1, 40)))]
                    fore = lambda f: any(sg_ * T0[f[0], 0] > 100 and (T0[list(f)].mean(0) - B.arms[s_].A) @ B.arms[s_].u > B.arms[s_].Lu - 50 for s_, sg_ in (("L", 1), ("R", -1)))
                    B.foreF = [f for f in B.underF if fore(f)]
                    B.underF = [f for f in B.underF if not fore(f)]
                note("hiha>cloak", P.outside(Q["tunic"], B.underF, Q[k], of, 60))
                if B.foreF:                                    # kohotettu kyynärvarsi tulee oikeasti ulos etureunan alta: raja vain levossa ja kävelyssä
                    d = P.outside(Q["tunic"], B.foreF, Q[k], of, 60)
                    if calm(name):
                        note("kyynärvarsi>cloak", d)
                    else:
                        B.fore = {**getattr(B, "fore", {}), name: round(float(d.max()), 1)}
        if "knife" in parts:
            kf = [f for f, t in zip(parts["knife"].F, parts["knife"].T) if t == "tuppi"]
            note("nuttu>tuppi", P.outside(Q["tunic"], hemF, Q["knife"], kf, 25))
        if "hat" in parts:                                     # tukka lakin läpi
            me = B.base.data
            if not hasattr(B, "hairF"):
                nm = [m.name.split(".")[0] for m in me.materials]
                B.hairF = [tuple(p.vertices) for p in me.polygons if nm[p.material_index] == "C_Hair"]
            H = Q["hat"]
            th = tree_of(H, parts["hat"].F)
            c = pose((X["hat"].min(0) + X["hat"].max(0))[None] / 2, P.bone(head=1)[None], M)[0]
            d = []
            for f in B.hairF[::2]:
                q = BP[list(f)].mean(0)
                v = Vector(q - c)
                L = v.length
                h = th.ray_cast(Vector(c), v / L, L)
                far = h
                while far[0]:                                  # uloin osuma ennen hiusta
                    last = far[0]
                    far = th.ray_cast(last + v / L * .2, v / L, max(0.01, L - (last - Vector(c)).length - .2))
                    h = (last,)
                beyond = th.ray_cast(Vector(q) + v / L * .05, v / L, 60)
                d.append((Vector(q) - h[0]).length if h[0] and not beyond[0] else 0)
            note("tukka>lakki", d)
    return out


LIFT = .65                                                    # hihan tyven pienin halkaisija asennossa / levossa


def sleeve_root(B, part):
    """Kuoren oma kuroutuma: kädentien ja ylähihan jokaisen renkaan kapeampi pääakseli asennossa / levossa."""
    X, W = part.arrays()[0], part.finalW

    def thin(Y):
        s = np.linalg.svd(Y - Y.mean(0), compute_uv=False)
        return s[1]
    out = {}
    for n, M in B.poses.items():
        for s, R in part.rings.items():
            up = float((M[P.BONES.index("upper_arm_" + s)][:3, :3] @ B.arms[s].u)[2])
            for i, idx in enumerate(R):
                k = thin(pose(X[idx], W[idx], M)) / thin(X[idx])
                if n not in out or k < out[n][0]:
                    out[n] = (round(float(k), 2), s, i, round(up, 2))
    return out


def uv_report(B, parts):
    res = {}
    for m, tile in TILE.items():
        s = []
        for p in parts.values():
            idx = [i for i, (x, t) in enumerate(zip(p.M, p.T)) if x == m and t not in ("huuli", "vuori")]
            if idx:
                X = p.arrays()[0]
                s.append(P.quad_stretch(X, [p.F[i] for i in idx], [p.U[i] for i in idx], tile).ravel())
        if s:
            s = np.concatenate(s)
            res[m] = [round(float(x), 3) for x in (*np.percentile(s, [2.5, 97.5]), s.min(), s.max())]
    t = parts["tunic"]
    for key, tags in (("runko", ["runko"]), ("hartia", ["hartia"]), ("hiha", ["hiha"]), ("helma", ["helma"])):
        idx = [i for i, x in enumerate(t.T) if x in tags]
        s = P.quad_stretch(t.arrays()[0], [t.F[i] for i in idx], [t.U[i] for i in idx], TILE[B.cfg["cloth"]]).ravel()
        res["nuttu/" + key] = [round(float(x), 3) for x in (*np.percentile(s, [2.5, 97.5]), s.min(), s.max())]
    for m, k, tag in ((B.cfg["pants"], "legs", "housut"), (WRAPS, "legs", "kaare"), (LINEN, "tunic", "pellava"), (LEATHER, "belt", "vyo")):
        q = parts.get(k)
        if q is None or tag not in q.T or tag == "vyo" and B.cfg.get("sash"):   # kudottu vyö on nauha-atlaksessa
            continue
        X = q.arrays()[0]                                      # limityksen 4 mm:n porras ei ole näkyvää kangasta
        idx = [i for i, x in enumerate(q.T) if x == tag and (tag != "kaare" or np.linalg.norm(X[q.F[i][3]] - X[q.F[i][0]]) > 12 and np.linalg.norm(X[q.F[i][2]] - X[q.F[i][1]]) > 12)]
        s = P.quad_stretch(q.arrays()[0], [q.F[i] for i in idx], [q.U[i] for i in idx], TILE[m]).ravel()
        res[tag] = [round(float(x), 3) for x in (*np.percentile(s, [2.5, 97.5]), s.min(), s.max())]
    return res


def report(folk, parts, size):
    fail = []
    lum = np.array([.2126, .7152, .0722])
    lin = {m: linear_mean(m) for m in MATS}
    print("KYLA Mt", round(size / 1e6, 2), "lineaariset keskiarvot", {k: v.round(3).tolist() for k, v in lin.items()})
    if size > 7e6:
        fail.append("GLB yli 7 Mt")
    for h, B in folk.items():
        n = {k: p.tris() for k, p in parts[h].items()}
        print("KYLA", h, "kolmiot", sum(n.values()), n)
        if sum(n.values()) > B.cfg.get("tris", 14000):
            fail.append(f"{h}: {sum(n.values())} kolmiota")
        alb = {k: round(float(lin[LEATHER if k in ("belt", "handle", "apron", "boot") else LINEN if k == "linen" or B.cfg["cloth"] == LINEN and k in ("wool", "edge") or k == "pants" and B.cfg["pants"] == LINEN else WRAPS if k == "wraps" else WOOL] * np.array(v) @ lum), 3)
               for k, v in B.cfg["tint"].items()}
        print("KYLA", h, "albedot", alb)
        if "loki" in ARGS:
            for k, p in parts[h].items():
                print("  SUUNTA", k, {t: P.facing(p, t) for t in sorted(set(p.T))})
        fail += [f"{h} {k}: albedo {v}" for k, v in alb.items() if v < (.06 if k in ("belt", "apron", "boot") else .03)]
        uv = uv_report(B, parts[h])
        print("KYLA", h, "UV [2.5 %, 97.5 %, min, max]", json.dumps(uv))
        fail += [f"{h} UV {k}: {v}" for k, v in uv.items() if (v[0] < .87 or v[1] > 1.15) and k not in (LEATHER, WRAPS)]
        col = collisions(B, parts[h])
        if hasattr(B, "fore"):
            print("KYLA", h, "kyynärvarsi viitan ulkopuolella (ei rajaa)", B.fore)
        worst = {}
        for name, r in col.items():
            for pair, (mm, pc) in r.items():
                key = ("rauha " if calm(name) else "muu ") + pair
                if mm > worst.get(key, (-1,))[0]:
                    worst[key] = (mm, name, pc)
                if mm > (3 if calm(name) else 10):
                    fail.append(f"{h} {name} {pair}: {mm} mm ({pc} % pisteistä)")
        for k, v in sorted(worst.items()):
            print("KYLA", h, "läpäisy", k, v)
        hf = max(((k, v) for k, v in P.hem_fold(B, NS(arrays=parts[h]["tunic"].arrays, F=parts[h]["tunic"].F, T=parts[h]["tunic"].T), parts[h]["tunic"].finalW,
                 [k for k in B.poses if "kavely" in k or "juoksu" in k]).items()), key=lambda x: x[1])
        sr = sleeve_root(B, parts[h]["tunic"])
        print("KYLA", h, "hihan tyvi / lepo", {n: v[0] for n, v in sorted(sr.items(), key=lambda x: x[1][0])[:3]}, "nostot", {n: v[0] for n, v in sr.items() if v[3] > -.3 or n in ("windup", "heavyWindup", "slashWindup", "k_chop0", "k_chop1", "k_chop2", "k_sing", "k_sing2")})
        fail += [f"{h} {n}: hihan tyvi {v[0]} x lepo ({v[1]}, rengas {v[2]})" for n, v in sr.items() if v[0] < LIFT]
        P0 = parts[h]["tunic"]
        rest = P.hem_fold(B, NS(arrays=P0.arrays, F=P0.F, T=P0.T), P0.finalW, [hf[0], next(iter(B.poses))])
        print("KYLA", h, "helman jyrkin taite", hf, "ensimmäisessä asennossa", rest)
    print("RAJARIKOT", len(fail))
    for f in fail if "loki" in ARGS else fail[:12]:
        print("  RAJA", f)
    return fail


# ---------- katselmuskuvat ----------
def preview(folk, parts, mats):
    CARDS.mkdir(parents=True, exist_ok=True)
    sc = bpy.context.scene
    for o in list(sc.objects):
        o.hide_render = True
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
    sc.cycles.samples = 20
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.exposure = .1
    world = sc.world = bpy.data.worlds.new("Sky")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value, bg.inputs[1].default_value = (.62, .72, .85, 1), .5
    bpy.ops.object.light_add(type="SUN")
    sun = bpy.context.object
    sun.data.angle, sun.data.color, sun.data.energy = .01, (1, .93, .82), 4.2
    sun.rotation_euler = Vector((-.55, -.75, .75)).to_track_quat("Z", "Y").to_euler()
    bpy.ops.object.camera_add()
    cam = sc.camera = bpy.context.object
    bpy.ops.mesh.primitive_plane_add(size=8)
    gm = bpy.data.materials.new("maa")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.16, .12, .08, 1)
    bpy.context.object.data.materials.append(gm)

    def tinted(m):
        m = m.copy()
        nt = m.node_tree
        bs = nt.nodes["Principled BSDF"]
        va, mx = nt.nodes.new("ShaderNodeVertexColor"), nt.nodes.new("ShaderNodeMix")
        va.layer_name = "Color"
        mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
        mx.inputs[0].default_value = 1
        nt.links.new(bs.inputs["Base Color"].links[0].from_socket, mx.inputs[6])
        nt.links.new(va.outputs[0], mx.inputs[7])
        nt.links.new(mx.outputs[2], bs.inputs["Base Color"])
        return m
    look = {k: tinted(m) for k, m in mats.items()}
    made = []

    def mesh(X, F, U, M, table, N=None, K=None, corner=None):
        me = bpy.data.meshes.new("k")
        me.from_pydata([tuple(p) for p in X * .001], [], F)
        names = list(dict.fromkeys(M))
        for m in names:
            me.materials.append(table[m])
        me.polygons.foreach_set("material_index", [names.index(m) for m in M])
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate([np.asarray(u).ravel() for u in U]).astype(np.float32))
        me.polygons.foreach_set("use_smooth", [True] * len(F))
        if K is not None:
            me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate([K, np.ones((len(K), 1))], 1).astype(np.float32).ravel())
        if corner is not None:
            me.color_attributes.new(corner[0], "FLOAT_COLOR", "CORNER").data.foreach_set("color", np.array(corner[1], np.float32).ravel())
        if N is not None:
            me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
        o = bpy.data.objects.new("k", me)
        sc.collection.objects.link(o)
        made.append(o)

    def old(ob, X, skip=()):
        me = ob.data
        uvl, a = me.uv_layers.active.data, me.color_attributes[0] if len(me.color_attributes) else None
        keep = [p for p in me.polygons if p.index not in skip]
        col = None
        if a:
            col = (a.name, [a.data[i if a.domain == "CORNER" else me.loops[i].vertex_index].color[:] for p in keep for i in p.loop_indices])
        mesh(X, [tuple(p.vertices) for p in keep], [[uvl[i].uv[:] for i in p.loop_indices] for p in keep],
             [me.materials[p.material_index].name for p in keep], bpy.data.materials, corner=col)

    def dress(h, name):
        for o in made:
            bpy.data.objects.remove(o, do_unlink=True)
        made.clear()
        B, M = folk[h], folk[h].poses[name]
        skip = {f for c in B.comps if c.mat in B.cfg["hide"] or any(c is d for d in B.drop) for f in c.faces}
        old(B.base, pose(B.baseP, B.baseW, M), skip)
        if B.cfg.get("shoes"):
            s = next(o for o in B.files["shoes.glb"] if o.name.split(".")[0] == B.cfg["shoes"])
            old(s, pose(np.array([v.co for v in s.data.vertices]) * 1000, weights_of(s, P.BONES), M))
        for p in parts[h].values():
            N = np.einsum("nb,bij,nj->ni", p.finalW, M[:, :3, :3], p.N)
            mesh(pose(p.arrays()[0], p.finalW, M), p.F, p.U, p.M, look, unit(N), p.colour())
        return lambda b: pose(B.b[b][None], P.bone(**{b: 1})[None], M)[0] * .001

    def shot(target, direc, dist, lens=50, res=(480, 640)):
        cam.data.lens = lens
        cam.location = Vector(target) + Vector(direc).normalized() * dist
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.resolution_x, sc.render.resolution_y = res
        f = CARDS / f"_tmp{os.getpid()}.png"
        sc.render.filepath = str(f)
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(str(f))
        a = np.zeros(im.size[0] * im.size[1] * 4, np.float32)
        im.pixels.foreach_get(a)
        a = a.reshape(im.size[1], im.size[0], 4)
        bpy.data.images.remove(im)
        f.unlink()
        return a

    def sheet(name, tiles, cols):
        h, w = tiles[0].shape[:2]
        rows = -(-len(tiles) // cols)
        A = np.ones((rows * h, cols * w, 4), np.float32) * .2
        for i, t in enumerate(tiles):
            y = (rows - 1 - i // cols) * h
            A[y:y + h, (i % cols) * w:(i % cols) * w + w] = t
        im = bpy.data.images.new(name, A.shape[1], A.shape[0])
        im.pixels.foreach_set(A.ravel())
        im.filepath_raw = str(CARDS / f"{name}.png")
        im.file_format = "PNG"
        im.save()
    views = [(-.15, -1, .12), (-.8, -.9, .2), (1, -.1, .15), (.3, 1, .2)]
    if "olka" in ARGS:
        views = [(-.15, -1, .12), (-1, -.5, .2), (-1, .3, .15), (.1, 1, .2)]
    only = [a[7:] for a in ARGS if a.startswith("asento=")]
    both = not {"lahi", "kokokuvat"} & set(ARGS)
    for h, B in folk.items():
        k = B.kk
        first = next(n for n in ("k_idle", "guard") if n in B.poses)
        if "kokokuvat" in ARGS or both and not any(a.startswith("zoom=") for a in ARGS) or only:
            T = []
            for p in only or [n for n in ("k_idle", "k_kavely2", "k_bend", "guard", "strike", "kavely2") if n in B.poses]:
                ref = dress(h, p)
                c = ref("hips")
                T += [shot((c[0], c[1], (.88 + (c[2] - .96) * .6) + .45 * ("olka" in ARGS)), v, 2.6 if "olka" in ARGS else 3.3, 50) for v in views]
            sheet(h + ("_olka" if "olka" in ARGS else "_asento" if only else "_asennot"), T, 4)
        T = []
        for a in [a[5:] for a in ARGS if a.startswith("zoom=")]:   # zoom=asento:luu:dx,dy,dz:suunta x,y,z:matka (m)
            p, b, off, d, m = a.split(":")
            T.append(shot(dress(h, p)(b) + [float(x) for x in off.split(",")], [float(x) for x in d.split(",")], float(m), 60, (560, 560)))
        if T:
            sheet(h + "_zoom", T, 4)
        if "lahi" in ARGS or both and not T:
            ref = dress(h, first)
            hp, ch, hd = ref("hips"), ref("chest"), ref("head")
            R = (560, 560)
            T = [shot(hd + [0, 0, .08], (-.45, -1, .1), 1.05, 60, R), shot(hd + [0, .02, .06], (.6, 1, .2), .95, 60, R),
                 shot(ref("forearm_L"), (.5, -1, .3), .6, 60, R), shot(ch + [0, 0, .05], (-.7, -.8, .25), 1.25, 60, R),
                 shot(hp + [0, 0, .04], (-.3, -1, .1), 1.05, 60, R), shot(hp + [0, 0, .06], (.5, 1, .2), 1.3, 60, R),
                 shot(ref("hand_L") + [0, 0, .06], (.5, -1, .25), .75, 60, R), shot(hp + [0, 0, -.26], (-.5, -1, .1), 1.2, 60, R),
                 shot(ref("upper_arm_L") + [0, 0, -.08], (.8, -.7, .4), 1.0, 60, R), shot(ref("shin_L") * .5 + ref("shin_R") * .5 - [0, 0, .12], (-.4, -1, .1), 1.3, 60, R),
                 shot(ref("shin_L") * .5 + ref("shin_R") * .5 - [0, 0, .12], (.4, 1, .1), 1.3, 60, R), shot(hp + [-.05, 0, -.03], (-.75, -.8, .1), .8, 60, R),
                 shot(hd + [0, .02, .14], (1, .3, .3), .55, 60, R), shot(ch + [0, 0, .2], (.1, -1, .3), .5, 60, R),
                 shot(ref("foot_L") + [0, 0, .05], (.6, 1, .3), .55, 60, R), shot(hp + [0, 0, -.33], (.2, -1, .05), .7, 60, R)]
            sheet(h + "_lahi", T, 4)


def copy_poses():
    """Pelin asennot Gitissä pysyvään tiedostoon, 4 desimaalia."""
    src = json.loads((ROOT / "assets-src/cards/kyla/P/kyla_poses.json").read_text())
    data = {h: {p: {b: [round(x, 4) for x in m] for b, m in bones.items()} for p, bones in ps.items()} for h, ps in src.items() if h in FOLK}
    chop = json.loads((ROOT / "assets-src/cards/kyla/P/urho_chop.json").read_text())      # vanha chop oli sama kuin bend
    data["urho"] = {p: v for p, v in data["urho"].items() if p != "chop"} | {p: {b: [round(x, 4) for x in m] for b, m in v.items()} for p, v in chop.items()}
    POSES.write_text(json.dumps(data, separators=(",", ":")))
    print("ASENNOT", {h: list(p) for h, p in data.items()})


def main():
    if "asennot" in ARGS:
        copy_poses()
    which = [a for a in ARGS if a in FOLK] if "vain" in ARGS else list(FOLK)
    folk = load(which)
    mats = materials()
    parts = build(folk)
    keep = [o for h, B in folk.items() for o in to_object(h, B, parts[h], mats)]
    size = export(keep)
    fail = report(folk, parts, size) if "mittaamatta" not in ARGS else []
    if "koe" not in ARGS:
        write_meta(folk)
    if "kuvat" in ARGS:
        preview(folk, parts, mats)
    if fail and "silti" not in ARGS:
        raise RuntimeError(f"{len(fail)} rajaa rikki")


if __name__ == "__main__":
    main()

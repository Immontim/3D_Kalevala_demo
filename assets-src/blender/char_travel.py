"""Matkaväki: kulkukauppias, matkamies ja matkanainen (satunnaiset kohtaamiset poluilla, pihoilla ja markkinoilla).

Hahmot kootaan vakiovartalon mitoissa (BODY tai BODY_F) irrallisista osista ja muunnetaan omiin mittasuhteisiinsa
(reshape_to): samat 23 luuta, nimet ja kierrot kuin muilla sekä heiluvien varusteiden luut (EXTRA). Osat:
- travel_parts.py   materiaalit, kasvot, vaatteet, hiukset, parrat, päähineet
- travel_gear.py    kontti, säkki, nyytti, vyö, pussit, puukko, sauva, kori, verijälki
- travel_anim.py    kävely, seisominen, kuolinasento, helman simulointi, varusteiden ja käsien väistö
- travel_check.py   läpimenomittaus jokaisesta ruudusta
- travel_export.py  asut (OUTFITS, DYES), GLB ja matkavaki.json

Tulos: assets/kulkukauppias.glb (1,65 m), matkamies.glb (1,77 m), matkanainen.glb (1,63 m) ja matkavaki.json. Origo maassa,
kasvot -Y (pelissä +Z). Solmut, leikkeet ja käyttö pelissä: docs/TRAVELLERS_INTEGRATION.md.

Aja taustalla characters.blendin KOPIOLLA, yksi hahmo kerrallaan (noin minuutti; lähdetiedostoa ei muuteta):
    blender --background kopio.blend --python ajo.py
    ajo.py: import os; os.environ["KALEVALA_TEXDIR"] = r"<oma kansio>"   (sinne hh_weave_diff.png ja hh_weave_nor.png)
            FOLK_DIR = r"...\\assets-src\\blender"
            exec(open(FOLK_DIR + r"\\char_travel.py", encoding="utf-8").read())
            print(run_travel("matkamies", out_dir=r"<kohde>", blend=r"...\\assets-src\\matkavaki_matkamies.blend"))
Kun kaikki kolme on ajettu samaan kohdekansioon: merge_outfits(r"<kohde>") kokoaa matkavaki.json:in.
"""
import os, io, contextlib, traceback, math, random, json, struct

_TB = globals().get("FOLK_DIR") or (os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender")
FOLK_DIR = _TB
for _f in ("char_market.py", "char_runolaulaja.py", "travel_parts.py", "travel_gear.py", "travel_anim.py", "travel_check.py", "travel_export.py"):
    exec(open(os.path.join(_TB, _f), encoding="utf-8").read().rsplit(chr(10) + "if __name__ ==", 1)[0])
TEXDIR = os.environ.get("KALEVALA_TEXDIR", TEXDIR)
CARDS = os.environ.get("KALEVALA_TEXDIR", CARDS)

# ---------- hahmot ----------
_RED, _NAT, _BLUE, _OCH = (0.46, 0.05, 0.035), (0.66, 0.56, 0.40), (0.055, 0.10, 0.20), (0.62, 0.38, 0.09)
_HLM = ([0, 25, 45, 60, 75, 90, 110, 130, 180], [45, 47, 43, 22, -4, 2, -16, -38, -52])
_HLF = ([0, 25, 45, 60, 75, 90, 110, 130, 180], [41, 41, 33, 10, -10, 2, -20, -44, -56])

PEOPLE = {
    "kulkukauppias": {
        "sukupuoli": "m", "seed": 31, "kanava": True,
        "mitat": {"hips": (0.98, 1.10), "spine": (0.98, 1.13), "chest": (0.98, 1.08), "neck": (0.90, 1.12), "head": (1.0, 1.05),
                  "upper_arm": (0.97, 1.08), "forearm": (0.97, 1.06), "hand": (1.0, 1.05), "finger1": (1.0, 1.05), "finger2": (1.0, 1.05), "finger3": (1.0, 1.05),
                  "thigh": (0.96, 1.06), "shin": (0.96, 1.05), "foot": (1.0, 1.05)},
        "muoto": {"vatsa": 0.030, "leuka": 1.07, "kallo": 1.02, "pullistukset": [
            ((0.0, -0.150, 1.543), (0.016, 0.03, 0.016), (0.004, -0.007, -0.003)),      # iso nenänpää
            ((0.0, -0.140, 1.566), (0.008, 0.03, 0.013), (0.0015, -0.005, 0.0)),        # nenänvarren kyhmy
            ((0.052, -0.085, 1.532), (0.020, 0.04, 0.020), (0.006, -0.004, 0.0)),       # posket
            ((0.0, -0.13, 1.470), (0.03, 0.03, 0.016), (0.003, -0.005, 0.0)),
            ((0.080, -0.03, 1.55), (0.012, 0.03, 0.04), (0.004, 0.0, 0.0))]},
        "kasvot": {"ika": 0.85, "puna": 0.55, "sanki": 0.5, "seed": 5, "huulet": (0.84, 0.67, 0.64)},
        "silmat": (0.10, 0.13, 0.11), "hiusraja": _HLM, "lakkikangas": "nahka",
        "varit": {"iho": (0.64, 0.39, 0.265), "hius": (0.29, 0.165, 0.09), "paita": (0.70, 0.60, 0.43), "paallys": (0.125, 0.185, 0.225),
                  "housut": (0.27, 0.19, 0.125), "kaareet": (0.56, 0.48, 0.35), "lakki": (0.29, 0.165, 0.09), "turkis": (0.50, 0.36, 0.24)},
        "nauhat": [("vinonelio", _RED, _NAT), ("lintu", _RED, _NAT), ("aalto", _BLUE, _NAT), ("sile", _NAT, _NAT)],
    },
    "matkamies": {
        "sukupuoli": "m", "seed": 47, "kanava": True,
        "mitat": {"hips": (1.02, 0.99), "spine": (1.03, 0.98), "chest": (1.03, 0.99), "neck": (1.06, 0.98), "head": (1.02, 0.98),
                  "upper_arm": (1.04, 0.98), "forearm": (1.04, 0.98), "hand": (1.03, 1.0), "finger1": (1.03, 1.0), "finger2": (1.03, 1.0), "finger3": (1.03, 1.0),
                  "thigh": (1.045, 0.99), "shin": (1.045, 0.98), "foot": (1.02, 1.0)},
        "muoto": {"leuka": 0.95, "kallo": 0.985, "pullistukset": [
            ((0.0, -0.145, 1.548), (0.010, 0.03, 0.022), (-0.001, -0.004, 0.0)),        # suora kapea nenä
            ((0.058, -0.07, 1.535), (0.016, 0.04, 0.016), (-0.005, 0.005, 0.0)),        # kuopalla olevat posket
            ((0.0, -0.13, 1.458), (0.022, 0.03, 0.016), (0.0, -0.004, -0.005)),
            ((0.030, -0.12, 1.600), (0.022, 0.03, 0.008), (0.0, -0.003, 0.0))]},
        "kasvot": {"ika": 0.30, "puna": 0.45, "sanki": 0.25, "seed": 11, "pisamat": 0.35},
        "silmat": (0.12, 0.22, 0.32), "hiusraja": _HLM,
        "varit": {"iho": (0.69, 0.445, 0.31), "hius": (0.56, 0.38, 0.18), "paita": (0.72, 0.64, 0.49), "paallys": (0.36, 0.145, 0.075),
                  "housut": (0.21, 0.205, 0.195), "kaareet": (0.40, 0.385, 0.34), "lakki": (0.17, 0.20, 0.24), "turkis": (0.62, 0.55, 0.45)},
        "nauhat": [("aalto", _OCH, _BLUE), ("kuusi", _NAT, (0.10, 0.17, 0.09)), ("vinonelio", _OCH, _RED), ("sile", _NAT, _NAT)],
    },
    "matkanainen": {
        "sukupuoli": "f", "seed": 53, "kanava": False,
        "mitat": {"hips": (0.965, 1.01), "spine": (0.965, 1.02), "chest": (0.965, 0.99), "neck": (0.97, 0.98), "head": (1.0, 1.0),
                  "upper_arm": (0.955, 0.99), "forearm": (0.955, 0.98), "hand": (0.96, 0.97), "finger1": (0.96, 0.97), "finger2": (0.96, 0.97), "finger3": (0.96, 0.97),
                  "thigh": (0.95, 1.0), "shin": (0.95, 0.99), "foot": (0.95, 0.97)},
        "muoto": {"leuka": 1.02, "pullistukset": [
            ((0.0, -0.150, 1.546), (0.010, 0.03, 0.014), (0.0, 0.005, 0.003)),          # lyhyempi nenä
            ((0.047, -0.10, 1.534), (0.020, 0.04, 0.018), (0.005, -0.005, 0.0)),        # pyöreät posket
            ((0.026, -0.14, 1.505), (0.009, 0.03, 0.007), (0.0015, 0.001, 0.0028)),     # suupielet ylös
            ((0.0, -0.160, 1.512), (0.016, 0.03, 0.008), (0.0, 0.003, 0.0)),
            ((0.0, -0.125, 1.462), (0.024, 0.03, 0.012), (0.0, 0.002, 0.003))]},
        "kasvot": {"ika": 0.08, "puna": 0.6, "seed": 17, "pisamat": 0.55, "dz": 0.003, "huulet": (0.90, 0.66, 0.64), "luomi": 0.35},
        "silmat": (0.15, 0.17, 0.09), "hiusraja": _HLF, "lakkikangas": "pellava",
        "varit": {"iho": (0.72, 0.48, 0.355), "hius": (0.23, 0.115, 0.05), "paita": (0.76, 0.68, 0.53), "paallys": (0.20, 0.225, 0.095),
                  "housut": (0.3, 0.3, 0.3), "kaareet": (0.50, 0.34, 0.24), "lakki": (0.78, 0.69, 0.53), "turkis": (0.5, 0.4, 0.3)},
        "nauhat": [("kuusi", (0.80, 0.62, 0.25), (0.36, 0.05, 0.04)), ("vinonelio", _RED, _NAT), ("lintu", _NAT, _BLUE), ("sile", _NAT, _NAT)],
    },
}


def clamp_parts(parts):
    for p in parts:
        p.faces = [(f[0], f[1], f[2], tuple(min(1.0, max(0.0, x)) for x in f[3]), f[4]) for f in p.faces]
    return parts


def person_ctx(S, name):
    if S["sukupuoli"] == "f":
        shape_copy(FEM["body"], "BODY_" + name.upper(), S["muoto"])
        return Ctx("BODY_" + name.upper(), FEM["src"], FEM["rig"], FEM_P, fem_xf())
    shape_copy("BODY", "BODY_" + name.upper(), S["muoto"])
    return Ctx("BODY_" + name.upper())


def waist_of(sk, info, row=1):
    n = info["n"]
    top = [math.hypot(c.x, c.y - 0.02) for c in sk.co[row * n:(row + 1) * n]]
    return lambda a: float(np.interp(((a - math.pi) / (2 * math.pi) * n) % n, range(n + 1), top + top[:1]))


class Build:
    """Hahmon osat solmuittain (nimi -> osat) sekä simuloinnin ja animaation tarvitsemat tiedot."""
    def __init__(self, name):
        self.name, self.S = name, PEOPLE[name]
        self.nodes, self.piv, self.layers, self.info = {}, {}, {}, None

    def add(self, key, parts, flip=False):
        parts = parts if isinstance(parts, list) else [parts]
        if flip:
            for p in parts:
                face_out(p)
        self.nodes.setdefault(key, []).extend(parts)
        return parts


def common_body(B, C, hairs, brow):
    S = B.S
    head, hands, eyes = body_skin(C, S, 0.84)
    sc = Scalp(head, S["hiusraja"])
    made = {k: fn(C, sc) for k, fn in hairs.items()}
    prune(head, lambda c: c.z < 1.385 or (c.z > 1.50 and sc.above(c, 16) and not EAR(c)))
    B.add("vartalo", [head, hands, eyes, brows(sc, S["seed"], **brow)])
    for k, ps in made.items():
        B.add("tukka_" + k, ps)
    hats = [BVHTree.FromPolygons(*_crown(ps)) for ps in made.values()] + [sc.b]
    return sc, hats


def _crown(ps):
    """Tukan verteksit, joiden yli päähineen pitää ulottua (solmut, hännät ja palmikot eivät kuulu tähän)."""
    q = Part()
    for p in ps:
        q.extend(p)
    ok = lambda c: c.z > 1.53 and (c - HC).length < 0.142
    return [tuple(c) for c in q.co], [f[0] for f in q.faces if all(ok(q.co[i]) for i in f[0])]


def legs(B, C, **kw):
    tr, wr, shoes = leg_parts(C, **kw)
    if B.S["sukupuoli"] == "m":
        B.add("housut", tr, True)
    B.add("kaareet", wr, True)
    B.add("kengat", shoes + shoe_laces(C, shoes), True)
    B.add("jalat", bare_legs(C, 0.56))


def build_kulkukauppias(B, C):
    W = 1.0
    sc, hats = common_body(B, C, {
        "a": lambda C, sc: hair_back(C, sc, 5, bot=1.435),
        "b": lambda C, sc: hair_bowl(C, sc, 7),
        "c": lambda C, sc: hair_tied(C, sc, 9, tail=1.40)}, {"thick": 1.35})
    B.add("parta_a", beard(sc, {"pituus": (0.062, 0.030), "rivit": 7, "n": 24, "viikset": 0.052, "paksuus": 0.006}, 3))
    B.add("parta_b", beard(sc, {"pituus": (0.026, 0.016), "rivit": 8, "n": 25, "viikset": 0.040, "r": 0.0085}, 5))
    B.add("parta_c", beard(sc, {"pituus": (0.135, 0.045), "rivit": 8, "n": 24, "viikset": 0.062, "paksuus": 0.010, "r": 0.0115}, 8))
    B.add("lakki", fur_hat(hats))
    sk, info = skirt_grid(C, {"mat": "paita", "waist": W, "z": 0.555, "hem": (0.262, 0.222), "n": 56, "rivit": 13, "nauha": 0.042, "laatta": 0.12, "ulos": 0.015})
    paita = top_parts(C, {"mat": "paita", "waist": W, "ulos": 0.014, "hiha": 0.985, "vali": 0.022, "nauhat": [(0.885, 0.965)], "kaulus": (1.412, 0.40),
                          "kaulusnauha": 0.020, "halkio": (0.052, 1.235, 1.41), "laatta": 0.12}, waist_of(sk, info))
    B.add("paita", paita, True)
    B.add("paita", collar_roll2(paita, 1.34, 0.0042, "paita", (0.9,) * 3))
    B.add("helma", sk, True)
    B.info, B.skirt = info, sk
    ww = waist_of(sk, info)
    liivi = top_parts(C, {"mat": "paallys", "waist": W, "ulos": 0.026, "kaulus": (1.405, 0.22), "auki": 0.040, "auki_kalte": 0.14, "laatta": 0.14, "olka": 0.180, "pussi": 0.015},
                      lambda a: ww(a) + 0.011)
    lv, pairs = skirt_layer(sk, info, (0, 7), lambda a: abs(a) > 0.155, 0.011, "paallys")
    push_out(C, [liivi], [paita], gap=0.013, iters=3, maxd=0.05, body_gap=0.004)
    B.add("liivi", liivi, True)
    B.add("liivi", edge_roll(liivi, lambda c: c.z > W + 0.005, 0.0075, "turkis", (0.75,) * 3))
    B.add("liivi_helma", lv, True)
    B.layers["liivi_helma"] = (pairs, 0.011)
    legs(B, C, baggy=0.034)
    under = [paita, sk, liivi, lv]
    B.add("vyo", runo_belt(C, under))
    surf = part_bvh(no_arms(under) + B.nodes["vyo"])
    skb = part_bvh([sk, lv])
    for bone, a, zs, fn in (("pussi_1", 0.52, (0.97, 0.93, 0.89, 0.85), lambda f, b: flap_pouch(f, b)),
                            ("pussi_2", -0.55, (0.97, 0.94, 0.90, 0.86), lambda f, b: purse(f, b)),
                            ("puukko", -1.52, (0.97, 0.92, 0.86, 0.80), lambda f, b: puukko(f, b))):
        fr, O, d = hip_frame(surf, a, W, out=0.001 + max(0.0, clear_out(skb, a, zs, 0.0)) * 0.6)
        B.add("puukko" if bone == "puukko" else "pussit", fn(fr, bone))
        B.piv[bone] = O
    cl = [paita, liivi]
    parts, fr = kontti(V((0, back_y([paita, liivi, *B.nodes["vyo"]], 0.16, 1.0, 1.42) + 0.004, 0.985)), -0.02, 0.205, 0.215, 0.47,
                       rolls=[(0.088, 0.050, 0.052, 0.190, ((0.36, 0.06, 0.045), (0.62, 0.40, 0.12)), 1), (0.178, 0.046, 0.046, 0.180, ((0.07, 0.12, 0.22), (0.55, 0.52, 0.42)), 2), (0.131, 0.125, 0.044, 0.170, ((0.50, 0.44, 0.30), (0.20, 0.22, 0.10)), 3)],
                       extras=(kettle, pelts))
    B.add("kontti", parts + shoulder_straps(C, cl, fr, 0.205, 0.47))
    parts, fr = sakki(V((0, back_y([paita, liivi, *B.nodes["vyo"]], 0.14, 1.0, 1.42) + 0.002, 0.975)), -0.02, 0.185, 0.25, 0.56)
    B.add("sakki", parts + shoulder_straps(C, cl, fr, 0.185, 0.50, z_top=0.84, width=0.030, col=(0.62, 0.50, 0.38)))
    B.piv["reppu"] = V((0, 0.13, 1.40))
    B.add("veri", blood_patch(paita, (0.045, 0, 1.20), 0.15))
    B.torso = paita


def collar_roll2(torso, zmin, r, mat, col):
    return edge_roll(torso, lambda c: c.z > zmin and abs(c.x) < 0.145, r, mat, col, step=0.014, sides=5)


def build_matkamies(B, C):
    W = 1.0
    sc, hats = common_body(B, C, {
        "a": lambda C, sc: hair_bowl(C, sc, 17, fringe=22, sides=-30, back=-47),
        "b": lambda C, sc: hair_back(C, sc, 15, bot=1.395, wave=0.004),
        "c": lambda C, sc: hair_tied(C, sc, 19, tail=1.33)}, {"thick": 1.0, "arch": 0.0055})
    B.add("parta_a", beard(sc, {"pituus": (0.024, 0.013), "rivit": 8, "n": 25, "viikset": 0.032, "r": 0.0080, "raja": -14}, 13))
    B.add("parta_b", beard(sc, {"pituus": (0.052, 0.012), "rivit": 6, "n": 18, "leveys": 40, "viikset": 0.040, "r": 0.0090, "raja": -24, "nousu": 4}, 15))
    B.add("lakki", felt_hat(hats))
    sk, info = skirt_grid(C, {"mat": "paallys", "waist": W, "z": 0.50, "hem": (0.272, 0.232), "n": 56, "rivit": 14, "nauha": 0.036, "ulos": 0.017})
    paita = top_parts(C, {"mat": "paallys", "waist": W, "ulos": 0.017, "hiha": 0.955, "vali": 0.024, "nauhat": [(0.865, 0.955)], "kaulus": (1.418, 0.30),
                          "kaulusnauha": 0.024, "halkio": (0.040, 1.29, 1.41), "laatta": 0.14}, waist_of(sk, info))
    alus = top_parts(C, {"mat": "paita", "waist": W, "ulos": 0.007, "hiha": 1.0, "vali": 0.015, "kaula": 0.003, "kaulus": (1.436, 0.24), "laatta": 0.10, "silotus": 6}, waist_of(sk, info))
    prune(alus, lambda c: not (C.arm_t(c) > 0.86 and abs(c.x) > 0.25) and c.z < 1.385)
    B.add("paita", paita, True)
    B.add("paita", alus, True)
    B.add("paita", edge_roll(alus, lambda c: c.z > 1.40 and abs(c.x) < 0.14, 0.0040, "paita", (0.95,) * 3, step=0.014, sides=5))
    B.add("helma", sk, True)
    B.info, B.skirt, B.torso = info, sk, paita
    legs(B, C, baggy=0.020, wrap_top=0.44)
    under = [paita, sk]
    B.add("vyo", runo_belt(C, under))
    surf, skb = part_bvh(no_arms(under) + B.nodes["vyo"]), part_bvh([sk])
    for bone, a, zs, fn in (("pussi_1", 0.56, (0.97, 0.93, 0.89, 0.86), lambda f, b: flap_pouch(f, b, w=0.098, h=0.098, d=0.042, col=(0.52, 0.42, 0.34))),
                            ("puukko", -1.42, (0.97, 0.92, 0.86, 0.80), lambda f, b: puukko(f, b, blade=0.150, handle=0.105, k=0.94, col=(0.50, 0.36, 0.28), wood=(0.80, 0.62, 0.42)))):
        fr, O, d = hip_frame(surf, a, W, out=0.001 + max(0.0, clear_out(skb, a, zs, 0.0)) * 0.6)
        B.add("puukko" if bone == "puukko" else "pussit", fn(fr, bone))
        B.piv[bone] = O
    parts, fr = kontti(V((0, back_y([paita], 0.13, 1.03, 1.42) + 0.004, 1.03)), -0.02, 0.160, 0.170, 0.40, rolls=[(0.085, 0.046, 0.050, 0.205, ((0.34, 0.33, 0.30), (0.16, 0.16, 0.16)), 4)])
    B.add("kontti", parts + shoulder_straps(C, [paita], fr, 0.160, 0.40, z_low=0.20, width=0.030, col=(0.60, 0.46, 0.36), lo=1.14))
    B.piv["reppu"] = V((0, 0.12, 1.40))
    B.add("veri", blood_patch(paita, (-0.05, 0, 1.19), 0.15))


def build_matkanainen(B, C):
    W = 1.04
    gb = lambda s: (0.0, 0.092, 1.532)
    gf = lambda s: (s * 0.070, 0.048, 1.495)
    def braids(C, sc, side):
        ps = hair_part(C, sc, gf if side == 0 else (lambda s: (0.070, 0.048, 1.495) if s > 0 else (0.062, 0.058, 1.500)), 33)
        return ps
    sc, hats = common_body(B, C, {"a": lambda C, sc: hair_part(C, sc, gb, 31) + bun((0.0, 0.086, 1.528), 0.033),
                                  "b": lambda C, sc: braids(C, sc, 0), "c": lambda C, sc: braids(C, sc, 1)}, {"thick": 0.7, "arch": 0.0050, "z": 1.5985})
    B.add("lakki", kerchief(hats))
    sk, info = skirt_grid(C, {"mat": "paallys", "waist": W, "z": 0.205, "hem": (0.345, 0.325), "n": 64, "rivit": 19, "nauha": 0.040, "reuna": 0.016, "ulos": 0.018, "alus": 0.055, "saari": 0.40, "laskos": 0.055})
    mekko = top_parts(C, {"mat": "paallys", "waist": W, "ulos": 0.016, "hiha": 0.90, "vali": 0.026, "nauhat": [(0.825, 0.90)], "kaulus": (1.385, 0.42),
                          "kaulusnauha": 0.024, "laatta": 0.14, "silotus": 10, "pussi": 0.010}, waist_of(sk, info))
    alus = top_parts(C, {"mat": "paita", "waist": W, "ulos": 0.006, "hiha": 0.985, "vali": 0.016, "kaula": 0.003, "kaulus": (1.425, 0.36), "laatta": 0.10, "silotus": 6}, waist_of(sk, info))
    prune(alus, lambda c: not (C.arm_t(c) > 0.80 and abs(c.x) > 0.25) and c.z < (1.335 if c.y < -0.02 else 1.385))
    B.add("paita", mekko, True)
    B.add("paita", alus, True)
    B.add("paita", edge_roll(alus, lambda c: c.z > 1.36 and abs(c.x) < 0.14, 0.0040, "paita", (0.95,) * 3, step=0.014, sides=5))
    B.add("helma", sk, True)
    B.info, B.skirt, B.torso = info, sk, mekko
    ap, pairs = skirt_layer(sk, info, (1, 18), lambda a: abs(a) < 0.80, 0.013, "paita", laatta=0.10, nauha=True)
    B.add("esiliina", ap, True)
    B.layers["esiliina"] = (pairs, 0.013)
    legs(B, C, baggy=0.0, wrap_top=0.50)
    under = [mekko, sk, ap]
    B.add("vyo", woven_waist(C, under, W))
    surf, skb = part_bvh(no_arms(under) + B.nodes["vyo"]), part_bvh([sk, ap])
    for bone, a, zs, fn in (("pussi_1", 1.02, (1.0, 0.96, 0.92, 0.88), lambda f, b: purse(f, b, r=0.034, h=0.084, col=(0.80, 0.62, 0.48))),
                            ("puukko", -1.15, (1.0, 0.95, 0.90, 0.86), lambda f, b: puukko(f, b, blade=0.105, handle=0.085, k=0.78, col=(0.62, 0.44, 0.33), wood=(0.90, 0.76, 0.56)))):
        fr, O, d = hip_frame(surf, a, W, out=0.001 + max(0.0, clear_out(skb, a, zs, 0.0)) * 0.6)
        B.add("puukko" if bone == "puukko" else "pussit", fn(fr, bone))
        B.piv[bone] = O
    ms = part_bvh([mekko, alus])
    nw = NearW([mekko, alus], noarm=True)
    h = ms.ray_cast(V((0.0, -0.6, 1.318)), V((0, 1, 0)))
    B.add("korut", ring_brooch(h[0], h[1], 0.016, nw(h[0])) + beads(C, part_bvh([mekko, alus, B.nodes["vartalo"][0]]), nw))
    parts, fr = nyytti(V((0.01, back_y([mekko], 0.15, 1.14, 1.34) - 0.004, 1.135)), -0.03, 0.215, 0.100, 0.175)
    sf = part_bvh([mekko, alus])
    nws = NearW([mekko, alus])
    def wfn(c, t):
        k = max(smoothstep(0.14, 0.02, t), smoothstep(0.86, 0.98, t))
        w = {g: x * (1 - k) for g, x in nws(c, 4).items()}
        w["reppu"] = k
        return w
    ctrl = [fr(-0.085, 0.010, 0.165), V((-0.098, 0.085, 1.43)), V((-0.106, 0.015, 1.475)), V((-0.098, -0.07, 1.42)), V((-0.040, -0.15, 1.29)), V((0.045, -0.16, 1.185)), V((0.125, -0.10, 1.12)), V((0.165, 0.0, 1.10)), V((0.160, 0.09, 1.125)), fr(0.135, 0.012, 0.060)]
    B.add("nyytti", parts + [ribbon(ctrl, 0.050, 0.004, "nauha", (1, 1, 1), wfn, surf=sf, off=0.003, n=38, nauha=True, snap=(0.14, 0.88))])
    B.piv["reppu"] = V((0, 0.10, 1.36))
    # palmikot vartalon etupuolelle olkapäiden yli
    bs = part_bvh([mekko, alus, B.nodes["vartalo"][0], *B.nodes["korut"]])
    def over_shoulder(s, seed):
        pts = [V((s * 0.066, 0.050, 1.507)), V((s * 0.083, 0.034, 1.475))]
        for x, y, z in ((0.096, 0.0, 1.452), (0.102, -0.045, 1.425), (0.098, -0.095, 1.385), (0.092, -0.14, 1.335), (0.088, -0.17, 1.28), (0.086, -0.17, 1.22), (0.085, -0.17, 1.165)):
            q = V((s * x, y, z))
            hh, nn, _, dd = bs.find_nearest(q)
            pts.append(hh + nn * 0.0145 if z < 1.46 else q)
        def w(c):
            t = smoothstep(1.50, 1.43, c.z)
            return {"head": 1 - t, "neck": t * 0.2, "chest": t * 0.8} if t < 1 else {"chest": 1.0}
        return braid(pts, 0.0150, 0.0105, w, lambda c: bs.find_nearest(c)[1])
    B.add("tukka_b", over_shoulder(1, 1) + over_shoulder(-1, 2))
    B.add("tukka_c", over_shoulder(1, 1))
    B.add("veri", blood_patch(mekko, (0.04, 0, 1.20), 0.14))
    B.piv["kori"] = V((0.385, -0.058, 0.769))


def woven_waist(C, under, z, width=0.046):
    """Kudottu nauhavyö (runo_beltin muotoinen hull), solmu vasemmalla edessä."""
    global WAIST
    old, WAIST = WAIST, z
    b = runo_belt(C, under)[0]
    WAIST = old
    n = len(b.co) // 4
    for j in (0, 1, 2, 3):
        for k in range(n):
            b.co[j * n + k].z = z + (-width / 2 if j < 2 else width / 2)
    b.faces = [(f[0], "nauha", [nauha_uv(u / 5 * 1.15 / width, 0.02 + 0.96 * v) for u, v in f[2]], (1, 1, 1) if f[4] else (0.6,) * 3, f[4]) for f in b.faces]
    return [b]


def reshape_to(B, C, objs, col):
    """Muuntaa verkot hahmon mittasuhteisiin, tekee oman luurangon ja lisää heiluvien osien luut."""
    S, src = B.S, bpy.data.objects[C.rig]
    rn = "RIG_" + B.name.upper()
    remove_obj(rn)
    rig = src.copy()
    rig.data = src.data.copy()
    rig.name = rn
    get_col(col).objects.link(rig)
    T, heads, tails = bone_transforms(src, S["mitat"])
    for g, par in EXTRA.items():
        T[g] = T[par]
    body = bpy.data.objects[C.body.name]
    for ob in objs + [body]:
        lbs(ob, T)
    shoe = next(o for o in objs if o.name.endswith("_kengat"))
    dz = -min(v.co.z for v in shoe.data.vertices)
    off = V((0, 0, dz))
    for ob in objs + [body]:
        for v in ob.data.vertices:
            v.co.z += dz
        ob.data.update()
        ob.parent = rig
        for m in ob.modifiers:
            if m.type == 'ARMATURE':
                m.object = rig
    bpy.context.view_layer.objects.active = rig
    for o in bpy.context.view_layer.objects:
        o.select_set(o is rig)
    bpy.ops.object.mode_set(mode='EDIT')
    for eb in rig.data.edit_bones:
        roll = eb.roll
        eb.head, eb.tail = heads[eb.name] + off, tails[eb.name] + off
        eb.roll = roll
    for g, piv in B.piv.items():
        eb = rig.data.edit_bones.new(g)
        eb.head = T[EXTRA[g]] @ piv + off
        eb.tail = eb.head + V((0, 0, 0.1))
        eb.roll = 0
        eb.parent = rig.data.edit_bones[EXTRA[g]]
        eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    B.T, B.dz, B.rig = T, dz, rig
    return rig


def add_prop(B, name, parts, col):
    ob, st = assemble(name, clamp_parts(parts), col_name=col, rig=False)
    ob.hide_render = False
    return ob


def build_person(name):
    B = Build(name)
    S, col = B.S, "MATKA_" + name.upper()
    if col in bpy.data.collections:
        for o in list(bpy.data.collections[col].objects):
            bpy.data.objects.remove(o, do_unlink=True)
    travel_materials(S)
    C = person_ctx(S, name)
    B.C = C
    globals()["build_" + name](B, C)
    tris, objs = {}, []
    for key, parts in B.nodes.items():
        ob, st = assemble(f"char_{name}_{key}", clamp_parts(parts), col_name=col, rig_name=C.rig)
        tris[key] = (st["tris"], st["mats"])
        never = lambda v: False
        rule = {"vartalo": (0.62, lambda v: abs(v.co.x) > 0.2 or v.co.z > 1.452), "paita": (0.55, never), "liivi": (0.5, never), "jalat": (0.35, never), "kengat": (0.62, never)}.get(key)
        if rule:
            tris[key] = (thin(ob, *rule), st["mats"])
        objs.append(ob)
    B.objs = {o.name.split("_", 2)[2]: o for o in objs}
    rig = reshape_to(B, C, objs, col)
    off = V((0, 0, B.dz))
    B.props, B.mounts = {}, {}
    def mounted(prop, bone, parts, M0):
        ob = add_prop(B, prop, parts, col)
        hb = {"kori": "hand_L"}.get(bone, bone)
        R = (B.T[hb].to_3x3() @ M0.to_3x3())
        z = R.col[2].normalized()
        x = (R.col[0] - z * R.col[0].dot(z)).normalized()
        M = Matrix((x, z.cross(x), z)).transposed().to_4x4()
        M.translation = B.T[hb] @ M0.translation + off
        mn = f"mount_{prop}"
        add_mount(mn, rig, bone, M, col)
        B.props[prop], B.mounts[prop] = ob, M
        tris[prop] = (sum(len(p.vertices) - 2 for p in ob.data.polygons), len(ob.data.materials))
    if S["sukupuoli"] == "m":
        mounted("kavelysauva", "hand_R", staff_parts(*((1.02, 0.44) if name == "kulkukauppias" else (1.08, 0.46))), grip_frame(C, "R"))
    elif "kori" in B.piv:
        M0 = grip_frame(C, "L", V((0.385, -0.058, 0.769)), V((0.283, -0.795, -0.537)))
        # kori riippuu pystyssä: kiinnityspiste on kori-luussa, jonka leike pitää pystyssä
        mounted("kasikori", "kori", basket_parts(), M0)
    B.tris = tris
    B.height = round(max(v.co.z for k in ("tukka_a",) for v in B.objs[k].data.vertices), 3)
    return B


def default_set(B):
    """Oletusasu: yksi tukka ja parta, ei vaihtoehtoisia varusteita."""
    skip = {"tukka_b", "tukka_c", "parta_b", "parta_c", "sakki", "jalat", "veri"}
    return [o.name for k, o in B.objs.items() if k not in skip]


def run_travel(name, out_dir=None, blend=None, checks=True):
    """Yksi hahmo alusta loppuun. Palauttaa mittaukset; asut kirjoitetaan tiedostoon <out_dir>/matkavaki_<nimi>.json,
    josta merge_outfits() kokoaa matkavaki.json:in."""
    B = build_person(name)
    r = {"pituus": B.height, "kolmiot": {k: v[0] for k, v in B.tris.items()}, "liike": animate(B)}
    vis = {o for o in default_set(B)}
    r["oletusasu"] = sum(v[0] for k, v in B.tris.items() if f"char_{name}_{k}" in vis or k in B.props)
    if checks:
        r["lapimenot"] = travel_checks(B)
    if out_dir:
        r["glb"] = export_person(B, out_dir)
        with open(os.path.join(out_dir, f"matkavaki_{name}.json"), "w", encoding="utf-8") as fh:
            json.dump(outfits_json(B), fh, ensure_ascii=False)
    if blend:
        r["blend_mt"] = save_person(B, blend)
    return r


def merge_outfits(out_dir):
    """Yhdistää hahmojen asutiedot yhdeksi matkavaki.json:iksi ja poistaa välitiedostot."""
    d = {"hahmot": {}}
    for n in PEOPLE:
        p = os.path.join(out_dir, f"matkavaki_{n}.json")
        h = json.load(open(p, encoding="utf-8"))
        d["varikartta"] = h.pop("varikartta")
        d["hahmot"][n] = h
        os.remove(p)
    with open(os.path.join(out_dir, "matkavaki.json"), "w", encoding="utf-8") as fh:
        json.dump(d, fh, ensure_ascii=False, indent=1)

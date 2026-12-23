"""Muori: sankarin äidin äidin sisko, erakkona elävä rohtovaimo (kohtaus `muori`).

Matkaväen putki (char_travel.py) omalla hahmokuvauksella: sama naisvartalo ja samat 23 luuta, omat kasvot, mittasuhteet
ja vaatteet. Tummanruskea mekko, harmahtava pellavaesiliina, raidoitettu kolmiohuivi hartioilla, mataranpunainen huivi päässä,
rohtopussit ja yrttinippu vyöllä sekä kaulanauha, jossa on eläinten hampaita.

Tulos: assets/muori.glb. Solmut char_muori_<osa>; piilotettavat vaihtoehdot: jalat, veri. Origo maassa, kasvot -Y
(pelissä +Z). Leikkeet kavely, seisoo ja kuollut kuten matkaväellä (peli liikuttaa muoria omalla rutiinillaan).

Aja taustalla characters.blendin KOPIOLLA (lähdetiedostoa ei muuteta), KALEVALA_TEXDIR omana kansiona
(sinne hh_weave_diff.png ja hh_weave_nor.png):
    blender --background kopio.blend --python ajo.py
    ajo.py: FOLK_DIR = r"...\\assets-src\\blender"
            exec(open(FOLK_DIR + r"\\char_muori.py", encoding="utf-8").read())
            print(run_travel("muori", out_dir=r"<kohde>"))
"""
import os
_MB = globals().get("FOLK_DIR") or (os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender")
FOLK_DIR = _MB
exec(open(os.path.join(_MB, "char_travel.py"), encoding="utf-8").read())

PEOPLE["muori"] = {
    "sukupuoli": "f", "seed": 71, "kanava": False,
    "mitat": {"hips": (0.90, 1.07), "spine": (0.88, 1.09), "chest": (0.90, 1.04), "neck": (0.80, 1.00), "head": (1.0, 1.02),
              "upper_arm": (0.93, 0.98), "forearm": (0.93, 0.96), "hand": (0.98, 0.98), "finger1": (0.98, 0.98), "finger2": (0.98, 0.98), "finger3": (0.98, 0.98),
              "thigh": (0.88, 1.0), "shin": (0.88, 0.99), "foot": (0.95, 0.99)},
    "muoto": {"leuka": 1.03, "vatsa": 0.018, "pullistukset": [
        ((0.0, -0.150, 1.541), (0.012, 0.03, 0.013), (0.0, -0.009, -0.005)),        # koukkuinen nenänpää
        ((0.0, -0.140, 1.566), (0.007, 0.03, 0.012), (0.0, -0.004, 0.0)),           # nenänvarren kyhmy
        ((0.056, -0.085, 1.542), (0.016, 0.04, 0.012), (0.005, -0.006, 0.0)),       # poskipäät
        ((0.052, -0.080, 1.515), (0.014, 0.04, 0.012), (-0.007, 0.006, 0.0)),       # painuneet posket
        ((0.050, -0.070, 1.492), (0.014, 0.04, 0.010), (0.005, -0.001, -0.004)),    # riippuva leukalinja
        ((0.0, -0.160, 1.507), (0.024, 0.03, 0.010), (0.0, 0.007, 0.0)),            # hampaaton suu
        ((0.024, -0.14, 1.507), (0.009, 0.03, 0.007), (0.001, 0.0, 0.0022)),        # hymynkare
        ((0.0, -0.130, 1.466), (0.020, 0.03, 0.013), (0.0, -0.009, 0.002))]},       # esiin työntyvä leuka
    "kasvot": {"ika": 1.15, "puna": 0.55, "seed": 29, "dz": 0.002, "huulet": (0.86, 0.68, 0.64), "luomi": 0.15},
    "silmat": (0.20, 0.27, 0.30), "hiusraja": _HLF, "lakkikangas": "pellava",
    "varit": {"iho": (0.62, 0.40, 0.29), "hius": (0.60, 0.53, 0.43), "paita": (0.40, 0.325, 0.21), "paallys": (0.135, 0.095, 0.065),
              "housut": (0.3, 0.3, 0.3), "kaareet": (0.33, 0.30, 0.25), "lakki": (0.27, 0.075, 0.045), "turkis": (0.45, 0.38, 0.30)},
    "nauhat": [("kuusi", _OCH, (0.10, 0.17, 0.09)), ("vinonelio", _RED, _NAT), ("lintu", _NAT, _BLUE), ("sile", _NAT, _NAT)],
}
WALKS["muori"] = {"nopeus": 0.72, "n": 34, "nojaus": 0.16, "keinu": 0.022, "yaw": 0.070, "heilu": 0.14, "leveys": 0.082}
OUTFITS["muori"] = [("oletus", {}, 0, {})]


def split_part(p, co, no, keep_below=True):
    """Leikkaa osan tasolla. Molemmat puolet jäävät, ellei keep_below=False (silloin normaalin takapuoli poistuu)."""
    co, no = V(co), V(no).normalized()
    d = [(c - co).dot(no) for c in p.co]
    mid, faces = {}, []

    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in mid:
            t = d[k[0]] / (d[k[0]] - d[k[1]])
            w = {}
            for i, q in ((k[0], 1 - t), (k[1], t)):
                for g, x in p.w[i].items():
                    w[g] = w.get(g, 0) + x * q
            mid[k] = (p.v(p.co[k[0]].lerp(p.co[k[1]], t), w), t)
        return mid[k][0]
    for idx, mat, uvs, col, sm in p.faces:
        for sg in (1, -1):
            if sg < 0 and not keep_below:
                continue
            ids, uv = [], []
            for i in range(len(idx)):
                a, b = idx[i], idx[(i + 1) % len(idx)]
                if d[a] * sg >= 0:
                    ids.append(a)
                    uv.append(uvs[i] if uvs else (0, 0))
                if (d[a] >= 0) != (d[b] >= 0):
                    t = d[a] / (d[a] - d[b])
                    ua, ub = (uvs[i], uvs[(i + 1) % len(idx)]) if uvs else ((0, 0), (0, 0))
                    ids.append(cut(a, b))
                    uv.append((ua[0] + (ub[0] - ua[0]) * t, ua[1] + (ub[1] - ua[1]) * t))
            if len(set(ids)) > 2:
                faces.append((tuple(ids), mat, uv if uvs else None, col, sm))
    p.faces = faces
    prune(p, lambda c: False)
    return p


SHAWL_K, SHAWL_Z = 0.62, 1.115          # kolmiohuivin reunan jyrkkyys ja kärjen korkeus


def shawl(C, under, waist_r):
    """Villainen kolmiohuivi hartioilla: kärki edessä ja takana, reunassa raidat ja hapsut, solki rinnalla."""
    s = top_parts(C, {"mat": "kangas", "waist": 1.04, "ulos": 0.032, "kaulus": (1.418, 0.30), "laatta": 0.14, "olka": 0.238, "silotus": 12, "kaula": 0.0, "pussi": 0.004}, waist_r)
    for sx in (1, -1):
        split_part(s, (0, 0, SHAWL_Z), (sx * -SHAWL_K, 0, 1), False)
    bands = [(0.018, 0.034), (0.052, 0.060), (0.076, 0.092)]
    for q in [x for b in bands for x in b]:
        for sx in (1, -1):
            split_part(s, (0, 0, SHAWL_Z + q), (sx * -SHAWL_K, 0, 1))
    base, dark, ochre = (0.20, 0.225, 0.12), (0.07, 0.065, 0.05), (0.50, 0.30, 0.08)
    out = []
    for idx, mat, uvs, col, sm in s.faces:
        c = sum((s.co[i] for i in idx), V()) / len(idx)
        h = c.z - SHAWL_K * abs(c.x) - SHAWL_Z
        k = next((i for i, (a, b) in enumerate(bands) if a < h < b), None)
        out.append((idx, mat, uvs, base if k is None else ochre if k == 1 else dark, sm))
    s.faces = out
    push_out(C, [s], under, gap=0.012, iters=3, maxd=0.05, body_gap=0.006)
    parts = [s]
    rng = random.Random(4)
    hem = lambda c: c.z - SHAWL_K * abs(c.x) < SHAWL_Z + 0.012
    parts += edge_roll(s, hem, 0.0045, "kangas", dark, step=0.02, sides=5)
    parts += edge_roll(s, lambda c: c.z > 1.33 and abs(c.x) < 0.15, 0.0070, "kangas", tuple(x * 0.85 for x in base), step=0.02, sides=6)
    for ch, closed in boundary_loops(s, hem):              # hapsut
        last = None
        for i in ch:
            c = s.co[i]
            if last is not None and (c - last).length < 0.027:
                continue
            last = c.copy()
            o = V((c.x, c.y - 0.02, 0)).normalized()
            pts = [c + o * 0.002, c + o * 0.005 + V((rng.uniform(-.004, .004), 0, -0.022)), c + o * 0.003 + V((rng.uniform(-.006, .006), 0, -0.042))]
            parts.append(tube_part(pts, [0.0036, 0.0032, 0.0014], 3, "kangas", dict(s.w[i]), tuple(x * rng.uniform(.8, 1.3) for x in (ochre if rng.random() < .3 else base))))
    return s, parts


def tooth_string(C, surf, nw):
    """Nahkanauha, jossa on karhun ja suden hampaita sekä kaksi punaista helmeä."""
    parts, pts = [], []
    for i in range(25):
        a = -1 + 2 * i / 24
        x = 0.086 * math.sin(a * 1.5)
        z = 1.428 - 0.158 * (1 - abs(a) ** 2.2)
        h = surf.ray_cast(V((x, -0.6, z)), V((0, 1, 0)))
        if h[0] is not None:
            pts.append((h[0] + V((0, -0.005, 0)), x))
    parts.append(tube_part([q for q, _ in pts], [0.0021] * len(pts), 4, "leather", {"chest": 1.0}, (0.5, 0.38, 0.28), cap=False))
    n = len(pts)
    for k, ln in ((n // 2, 0.040), (n // 2 - 3, 0.030), (n // 2 + 3, 0.033), (n // 2 - 6, 0.024), (n // 2 + 6, 0.022)):
        q = pts[k][0]
        w = nw(q)
        parts.append(tube_part([q, q + V((0.001, -0.007, -ln * 0.5)), q + V((0.004, -0.002, -ln))], [0.0052, 0.0046, 0.0008], 6, "plain", w, (0.74, 0.66, 0.48)))
    for k in (n // 2 - 1, n // 2 + 1):
        q = pts[k][0]
        parts.append(tube_part([q + V((-0.004, -0.002, 0)), q + V((0.004, -0.002, 0))], [0.0052, 0.0052], 6, "plain", nw(q), (0.42, 0.06, 0.04)))
    return parts


def herb_bunch(fr, bone, seed=3):
    """Pää alaspäin riippuva yrttinippu vyöllä: varret, lehdet ja kuivuneet kukinnot."""
    rng, W, parts = random.Random(seed), {bone: 1.0}, []
    p = Part()
    for i in range(15):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(0.008, 0.030)
        ln = rng.uniform(0.13, 0.19)
        a0, a1 = fr(math.cos(a) * 0.004, 0.016 + math.sin(a) * 0.004, 0.0), fr(math.cos(a) * r, 0.022 + abs(math.sin(a)) * r, -ln)
        parts.append(tube_part([a0, a0.lerp(a1, 0.5), a1], [0.0016, 0.0014, 0.0008], 3, "plain", W, (0.20, 0.19, 0.08)))
        for t in (0.35, 0.5, 0.65, 0.8, 0.92, 1.0):
            c = a0.lerp(a1, t)
            d = V((rng.uniform(-1, 1), rng.uniform(-1, 0.2), rng.uniform(-1, 0))).normalized() * 0.018
            sd = d.cross(V((0, 0, 1))).normalized() * 0.005
            bloom = t > 0.85 and i % 3 != 0
            cc = (0.50, 0.40, 0.12) if bloom and i % 2 else (0.36, 0.20, 0.30) if bloom else (0.15 + 0.06 * rng.random(), 0.21, 0.08)
            p.f([p.v(c, W), p.v(c + d * 0.5 + sd, W), p.v(c + d, W), p.v(c + d * 0.5 - sd, W)], "plain", None, cc)
    parts.append(p)
    parts.append(tube_part([fr(math.cos(q) * 0.0075, 0.016 + math.sin(q) * 0.0075, -0.018) for q in [2 * math.pi * i / 8 for i in range(9)]], [0.0028] * 9, 4, "leather", W, (0.5, 0.36, 0.26), cap=False))
    return parts


def build_muori(B, C):
    W = 1.04
    sc, hats = common_body(B, C, {"a": lambda C, sc: hair_part(C, sc, lambda s: (0.0, 0.092, 1.532), 41, n=(20, 17), r=0.0185, puff=0.007) + bun((0.0, 0.086, 1.524), 0.031)},
                           {"thick": 0.8, "arch": 0.0048, "z": 1.5960})
    B.add("lakki", kerchief(hats))
    sk, info = skirt_grid(C, {"mat": "paallys", "waist": W, "z": 0.175, "hem": (0.335, 0.315), "n": 64, "rivit": 19, "nauha": 0.036, "reuna": 0.016, "ulos": 0.018, "alus": 0.055, "saari": 0.40, "laskos": 0.055})
    mekko = top_parts(C, {"mat": "paallys", "waist": W, "ulos": 0.016, "hiha": 0.93, "vali": 0.026, "nauhat": [(0.86, 0.93)], "kaulus": (1.385, 0.42),
                          "kaulusnauha": 0.024, "laatta": 0.14, "silotus": 10, "pussi": 0.012}, waist_of(sk, info))
    alus = top_parts(C, {"mat": "paita", "waist": W, "ulos": 0.006, "hiha": 0.99, "vali": 0.016, "kaula": 0.003, "kaulus": (1.430, 0.32), "laatta": 0.10, "silotus": 6}, waist_of(sk, info))
    prune(alus, lambda c: not (C.arm_t(c) > 0.80 and abs(c.x) > 0.25) and c.z < (1.335 if c.y < -0.02 else 1.385))
    B.add("paita", mekko, True)
    B.add("paita", alus, True)
    B.add("paita", edge_roll(alus, lambda c: c.z > 1.36 and abs(c.x) < 0.14, 0.0040, "paita", (0.95,) * 3, step=0.014, sides=5))
    B.add("helma", sk, True)
    B.info, B.skirt, B.torso = info, sk, mekko
    ap, pairs = skirt_layer(sk, info, (1, 17), lambda a: abs(a) < 0.80, 0.013, "paita", laatta=0.10, nauha=True)
    B.add("esiliina", ap, True)
    B.layers["esiliina"] = (pairs, 0.013)
    legs(B, C, baggy=0.0, wrap_top=0.50)
    under = [mekko, sk, ap]
    B.add("vyo", woven_waist(C, under, W))
    surf, skb = part_bvh(no_arms(under) + B.nodes["vyo"]), part_bvh([sk, ap])
    zs = (1.0, 0.96, 0.92, 0.88)
    for bone, a, fn in (("pussi_1", 0.98, lambda f, b: flap_pouch(f, b, w=0.108, h=0.100, d=0.044, col=(0.62, 0.48, 0.36))),
                        ("pussi_2", -0.62, lambda f, b: purse(f, b, r=0.034, h=0.084, col=(0.80, 0.62, 0.48)) + herb_bunch(lambda x, y, z: f(x + 0.075, y, z), b)),
                        ("puukko", -1.35, lambda f, b: puukko(f, b, blade=0.105, handle=0.085, k=0.78, col=(0.50, 0.36, 0.28), wood=(0.70, 0.55, 0.38)))):
        fr, O, d = hip_frame(surf, a, W, out=0.001 + max(0.0, clear_out(skb, a, zs, 0.0)) * 0.6)
        B.add("puukko" if bone == "puukko" else "pussit", fn(fr, bone))
        B.piv[bone] = O
    B.piv["reppu"] = V((0, 0.10, 1.36))      # ei kantamusta, mutta matkaväen leikkeet odottavat luuta
    sh, parts = shawl(C, [mekko, alus], waist_of(sk, info))
    B.add("huivi", parts[:1], True)
    B.add("huivi", parts[1:])
    ss, nw = part_bvh([sh, mekko]), NearW([sh], noarm=True)
    B.add("korut", tooth_string(C, ss, nw))
    h = ss.ray_cast(V((0.0, -0.6, 1.215)), V((0, 1, 0)))
    B.add("korut", ring_brooch(h[0], h[1], 0.019, nw(h[0])))
    # kanervanoksa päähuivin alla ohimolla
    p, rng = Part(), random.Random(6)
    hb = part_bvh(B.nodes["lakki"])
    b0 = hb.find_nearest(V((0.085, -0.055, 1.600)))[0]
    tip = b0 + V((0.022, -0.012, 0.075))
    B.add("korut", tube_part([b0 - V((0.004, 0, 0.03)), b0, tip], [0.0018, 0.0016, 0.0008], 4, "plain", {"head": 1.0}, (0.20, 0.14, 0.08)))
    for i in range(34):
        c = b0.lerp(tip, rng.uniform(0.05, 1.0))
        d = V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-.2, 1))).normalized() * 0.011
        sd = d.cross(V((0.3, 1, 0.2))).normalized() * 0.0035
        p.f([p.v(c, HW(c)), p.v(c + d * .5 + sd, HW(c)), p.v(c + d, HW(c)), p.v(c + d * .5 - sd, HW(c))], "plain", None, (0.42, 0.17, 0.32) if i % 3 else (0.16, 0.22, 0.09))
    B.add("korut", p)
    B.add("veri", blood_patch(mekko, (0.04, 0, 1.20), 0.14))

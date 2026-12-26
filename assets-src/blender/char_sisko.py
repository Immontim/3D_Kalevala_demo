"""Sisko: sankarin noin 10-vuotias pikkusisko, Pohjolan pääleirin vanki (kohtaus `paaleiri` ja loppukohtaus muorin luona).

1,34 m, lapsen mittasuhteet (sama vartalo ja samat 23 luuta kuin muilla, luukohtainen mitoitus). Pitkä vaalea, hajonnut letti
vasemmalla olalla, kulunut vaalea villamekko säären puoliväliin (paikka helmassa), punainen kudottu vyö, paljaat likaiset
jalat, nokitahra poskessa. Väsynyt mutta vahingoittumaton: ei verta eikä haavoja.

Tulos: assets/sisko.glb. Origo maassa seisovan tytön kohdalla, kasvot -Y (pelissä +Z), oma RIG.
  char_sisko   koko hahmo
  koydet       köydet ranteissa ja paalun ympärillä, oma skinattu solmu RIG:n alla. Näkyy vain leikkeessä sidottu:
               piilota, kun vapautuu alkaa. Paalun keskikohta on Blenderissä (0, 0.556)
               eli pelissä paikallinen z = -0,556, säde 0,085 m, köysi korkeudella 0,19–0,24 m (run_sisko tulostaa arvon paalu_y).
Muotoavaimet (char_sisko) `istuu`: helma laskeutuu polvien yli maahan. Avaimet nousu1..7: helma jalkojen päällä
nousun aikana. Leikkeissä sidottu ja vapautuu on näiden raita, muissa arvot ovat 0.
Leikkeet, 30 fps, juuri paikallaan:
  sidottu    5,0 s  silmukka  istuu polvillaan paalun edessä, ranteet sidottuina sylissä, hengittää ja vilkaisee sivulle
  vapautuu   5,2 s  kerta     hieroo ranteitaan, nousee ylös; loppu = seisoo, ruutu 0
  seisoo     5,0 s  silmukka
  kavely     askelpari NOPEUS m/s, ei liukua, kun juuri liikkuu tällä nopeudella
  halaa      2,6 s  kerta     ojentaa kädet eteen ja kietoo ne eteensä (halattavan keskikohta noin 0,24 m edessä)

Aja taustalla characters.blendin KOPIOLLA (lähdetiedostoa ei muuteta), KALEVALA_TEXDIR omana kansiona
(sinne hh_weave_diff.png ja hh_weave_nor.png):
    blender --background kopio.blend --python ajo.py
    ajo.py: import os; os.environ["KALEVALA_TEXDIR"] = r"<oma kansio>"
            FOLK_DIR = r"...\\assets-src\\blender"
            exec(open(FOLK_DIR + r"\\char_sisko.py", encoding="utf-8").read())
            print(run_sisko(out_dir=r"<kohde>", preview=r"<kuvakansio>"))
"""
import os
NOPEUS = 0.70                        # m/s, leikkeen kavely nopeus
KAVELY_N = 26                        # ruutua askelparissa (30 fps)
_SB = globals().get("FOLK_DIR") or (os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender")
FOLK_DIR = _SB
for _f in ("char_travel.py", "camp_folk.py"):
    exec(open(os.path.join(_SB, _f), encoding="utf-8").read())
FC = {"__name__": "folk_clips_lib"}
exec(open(os.path.join(_SB, "folk_clips.py"), encoding="utf-8").read(), FC)

SISKO = {
    "sukupuoli": "m", "seed": 13, "kanava": False,
    "mitat": {"hips": (0.755, 0.70), "spine": (0.755, 0.665), "chest": (0.755, 0.625), "neck": (0.76, 0.62), "head": (0.90, 0.90),
              "upper_arm": (0.765, 0.62), "forearm": (0.765, 0.62), "hand": (0.77, 0.74), "finger1": (0.77, 0.74), "finger2": (0.77, 0.74), "finger3": (0.77, 0.74),
              "thigh": (0.785, 0.66), "shin": (0.785, 0.65), "foot": (0.77, 0.76)},
    "muoto": {"leuka": 0.90, "kallo": 1.02, "pullistukset": [
        ((0.0, -0.152, 1.545), (0.013, 0.03, 0.016), (0.0, 0.009, 0.005)),          # lyhyt pysty nenä
        ((0.0, -0.140, 1.570), (0.010, 0.03, 0.014), (0.0, 0.005, 0.0)),
        ((0.014, -0.135, 1.541), (0.008, 0.02, 0.009), (-0.0035, 0.004, 0.001)),    # kapeat sieraimet
        ((0.047, -0.092, 1.524), (0.021, 0.04, 0.022), (0.0075, -0.009, 0.0)),       # pyöreät posket
        ((0.028, -0.120, 1.602), (0.028, 0.03, 0.011), (0.0, 0.006, 0.0)),          # sileä kulmaluu
        ((0.0, -0.130, 1.462), (0.024, 0.03, 0.014), (0.0, 0.006, 0.005)),          # pieni leuka
        ((0.062, -0.040, 1.478), (0.020, 0.05, 0.022), (-0.008, 0.0, 0.005)),       # pehmeä leukakulma
        ((0.0, -0.160, 1.508), (0.017, 0.03, 0.009), (0.0, -0.002, 0.0))]},
    "kasvot": {"ika": 0.0, "puna": 0.34, "seed": 23, "pisamat": 0.45, "huulet": (0.96, 0.80, 0.78), "suu": 0.0225, "luomi": 0.40},
    "silmat": (0.11, 0.20, 0.30), "hiusraja": _HLF, "lakkikangas": "pellava",
    "varit": {"iho": (0.72, 0.485, 0.365), "hius": (0.66, 0.48, 0.255), "paita": (0.60, 0.51, 0.37), "paallys": (0.58, 0.50, 0.375),
              "housut": (0.3, 0.3, 0.3), "kaareet": (0.3, 0.3, 0.3), "lakki": (0.3, 0.3, 0.3), "turkis": (0.5, 0.4, 0.3)},
    "nauhat": [("vinonelio", (0.70, 0.60, 0.42), (0.42, 0.045, 0.03)), ("kuusi", _NAT, _RED), ("aalto", _NAT, _RED), ("sile", _NAT, _NAT)],
}
NOKI_S = [([(0.031, 1.545), (0.040, 1.536), (0.052, 1.530)], 0.0085, 0.50), ([(0.044, 1.533), (0.060, 1.529)], 0.0050, 0.34),
          ([(-0.012, 1.479), (-0.020, 1.482)], 0.0034, 0.26)]
W = 1.04                             # vyötärö vakiovartalon mitoissa
RUNKO = 0.755                        # käsien kohteiden mittakaava aikuisesta
TAAKSE = 0.160                       # istuessa lantio tämän verran seisomapaikan takana
PAALU = (0.0, 0.0)                   # paalun keskikohta (x, y), sovita_istuminen laskee


# ---------- vaate ----------
def skirt_w(c, hz, kz):
    """Pitkä helma: reidet vievät yläosan ja sääret alaosan, vasen/oikea liukuvasti, joten istuessa kangas peittää polvet."""
    ss = lambda a, b, x: smoothstep(0, 1, (x - a) / (b - a))
    a = 0.96 * ss(hz + 0.055, hz - 0.13, c.z)
    L = ss(-0.105, 0.105, c.x)
    s = 0.34 * ss(kz + 0.085, kz - 0.085, c.z)      # takahelma ei potkaise askeleessa ylös
    return {"hips": 1 - a, "thigh_L": a * L * (1 - s), "thigh_R": a * (1 - L) * (1 - s), "shin_L": a * L * s, "shin_R": a * (1 - L) * s}


def pinta_nauha(surf, a0, z0, z1, wd, off, wfn, sway=0.0, col=(1, 1, 1), n=9):
    """Vyön roikkuva pää helman pintaa pitkin, päässä hapsut."""
    p, rows = Part(), []
    for j in range(n + 1):
        t = j / n
        z = z0 + (z1 - z0) * t
        q, d = surface_out(surf, a0 + sway * t * t, z)
        s = V((-d.y, d.x, 0))
        w = wfn(q)
        c = q + d * (off + 0.002 * math.sin(t * 7))
        rows.append([p.v(c - s * wd / 2, w), p.v(c + s * wd / 2, w)])
    for j in range(n):
        u0, u1 = abs(z1 - z0) * j / n / wd, abs(z1 - z0) * (j + 1) / n / wd
        p.f([rows[j][0], rows[j][1], rows[j + 1][1], rows[j + 1][0]], "nauha", [nauha_uv(u0, 0), nauha_uv(u0, 1), nauha_uv(u1, 1), nauha_uv(u1, 0)], col)
    b0, b1 = p.co[rows[-1][0]], p.co[rows[-1][1]]
    w, parts = p.w[rows[-1][0]], [outward(p, V((0, 0.02, (z0 + z1) / 2)))]
    for i in range(5):
        c = b0.lerp(b1, (i + 0.5) / 5)
        parts.append(tube_part([c, c + V((0.002 * (i - 2), -0.001, -0.016)), c + V((0.004 * (i - 2), 0, -0.032))], [0.0030, 0.0028, 0.0012], 3, "kangas", w, (0.42, 0.045, 0.03)))
    return parts


def paikka(sk, info, surf, a, z, w, h, wfn, tilt, col, rng):
    """Paikkatilkku helmassa ja harvat pistot sen reunoissa."""
    p, g, n, m = Part(), [], 5, 5
    pt = lambda u, v: surface_out(surf, a + (u * math.cos(tilt) - v * math.sin(tilt)) / 0.27, z + u * math.sin(tilt) + v * math.cos(tilt))
    for j in range(m + 1):
        r = []
        for i in range(n + 1):
            u, v = (i / n - 0.5) * w * (1 + 0.06 * math.sin(j)), (0.5 - j / m) * h * (1 + 0.05 * math.sin(i * 1.7))
            q, d = pt(u, v)
            r.append(p.v(q + d * (0.0045 if 0 < i < n and 0 < j < m else 0.0028), wfn(q)))
        g.append(r)
    for j in range(m):
        for i in range(n):
            p.f([g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]], "kangas", [(i * .16, j * .16), (i * .16 + .16, j * .16), (i * .16 + .16, j * .16 + .16), (i * .16, j * .16 + .16)], col)
    parts = [outward(p, V((0, 0.02, z)))]
    per = [((i + 0.5) / 5 - 0.5, 0.5) for i in range(5)] + [(0.5, 0.5 - (i + 0.5) / 5) for i in range(5)] + [(0.5 - (i + 0.5) / 5, -0.5) for i in range(5)] + [(-0.5, (i + 0.5) / 5 - 0.5) for i in range(5)]
    for x, y in per:
        q0, d = pt(x * w * 0.90, y * h * 0.90)
        q1, _ = pt(x * w * 1.10 + rng.uniform(-.002, .002), y * h * 1.10)
        parts.append(tube_part([q0 + d * 0.0045, q0.lerp(q1, 0.5) + d * 0.0062, q1 + d * 0.0015], [0.0013] * 3, 3, "kangas", wfn(q0), (0.62, 0.52, 0.36)))
    return parts


def hiukset(C, sc, bs):
    """Keskijakaus, niskasta vasemman olan yli tuotu löysä, purkautuva letti ja karanneita suortuvia."""
    rng = random.Random(5)
    # molemmat puolet kootaan niskaan vasemmalle
    G = V((0.040, 0.072, 1.492))
    parts = hair_part(C, sc, lambda s: tuple(G), 33, n=(24, 20), r=0.0165, puff=0.008)
    pts = [V((0.050, 0.070, 1.497)), V((0.078, 0.052, 1.468))]
    for x, y, z in ((0.100, 0.012, 1.447), (0.108, -0.040, 1.420), (0.106, -0.095, 1.375), (0.100, -0.14, 1.320), (0.094, -0.17, 1.255), (0.090, -0.17, 1.190), (0.088, -0.17, 1.125), (0.088, -0.17, 1.070)):
        hh, nn, _, _ = bs.find_nearest(V((x, y, z)))
        pts.append(hh + nn * 0.024)
    def w(c):
        t = smoothstep(1.51, 1.42, c.z)
        lo = smoothstep(1.17, 1.05, c.z)
        return {"head": 1 - t, "neck": t * 0.2 * (1 - t), "chest": t * (1 - lo * 0.5), "spine": t * lo * 0.5}
    out = lambda c: bs.find_nearest(c)[1]
    parts += braid(pts, 0.0245, 0.0150, w, out, tie=(0.42, 0.045, 0.03), sides=4, tail=0.115)
    p = Part()
    for i in range(16):                                        # letistä karanneet
        t = rng.uniform(0.12, 0.95)
        k = min(int(t * (len(pts) - 1)), len(pts) - 2)
        c = pts[k].lerp(pts[k + 1], t * (len(pts) - 1) - k)
        n = out(c)
        s = V((rng.choice((-1, 1)) * rng.uniform(0.6, 1), 0, 0))
        a = c + s * 0.012 + n * 0.006
        ln = rng.uniform(0.05, 0.10)
        path = [a, a + s * 0.018 + n * 0.008 + V((0, 0, -ln * .3)), a + s * 0.026 + n * 0.007 + V((0, 0, -ln * .7)), a + s * rng.uniform(0.012, 0.030) + n * 0.003 + V((0, 0, -ln))]
        strand(p, path, 0.0055, "hius", shade_of(rng, 0.85, 1.05), w, lambda q, n=n: n, flat=0.5, sides=2, shade=0.1, blunt=0.5)
    for s in (1, -1):                                          # kasvojen vierellä riippuvat suortuvat
        for i in range(6):
            az = s * math.radians(30 + 9 * i + rng.uniform(-3, 3))
            a = sc.at(dirv(az, sc.line(az) + math.radians(12)), 0.013)
            b = sc.at(dirv(s * math.radians(62 + 5 * i), math.radians(12 - 2 * i)), 0.017 + 0.002 * (i % 2))
            e = 1.475 - 0.030 * (i % 3) + rng.uniform(-0.012, 0.012)
            wv, ph = rng.uniform(0.003, 0.007), rng.uniform(0, 6)
            path = [a, sc.at(((a - HC).normalized() + (b - HC).normalized()).normalized(), 0.021), b]
            for t in (0.25, 0.5, 0.75, 1.0):
                path.append(V((b.x * (1 - 0.05 * t) + wv * math.sin(ph + t * 7), b.y - 0.008 * t + wv * math.cos(ph + t * 6), b.z + (e - b.z) * t)))
            strand(p, path, rng.uniform(0.0055, 0.0085), "hius", shade_of(rng, 0.85, 1.05), HW, lambda c: V((c.x, c.y + 0.03, 0)), flat=0.45, sides=2, shade=0.1, blunt=0.6)
    for i in range(14):                                        # pörrö päälaella
        az, el = rng.uniform(-2.6, 2.6), math.radians(rng.uniform(48, 82))
        d0, d1 = dirv(az, el), dirv(az + rng.uniform(-.25, .25), el - math.radians(rng.uniform(18, 32)))
        path = [sc.at(d0, 0.010), sc.at((d0 * 2 + d1).normalized(), 0.020), sc.at((d0 + d1 * 2).normalized(), 0.023), sc.at(d1, 0.017)]
        strand(p, path, 0.0042, "hius", shade_of(rng, 0.9, 1.08), HW, lambda c: c - HC, flat=0.5, sides=2, shade=0.05, blunt=0.4)
    for q in parts:                                            # letin side samaa kangasta kuin vyö (ei omaa nahkatekstuuria)
        q.faces = [(f[0], "kangas" if f[1] == "leather" else f[1], *f[2:]) for f in q.faces]
    return parts + [p]


def build_sisko():
    S, col = SISKO, "SISKO"
    clear_col(col)
    travel_materials(S)
    c, n = kasvo_px(S["kasvot"])
    own_material("iho", "V_Iho", add_soot(c, NOKI_S, (0.10, 0.145, 0.19), seed=8, rough=0.55), n, 0.62, False, S["varit"]["iho"])
    C = person_ctx(S, "sisko")
    head, hands, eyes = body_skin(C, S, 0.80)
    sc = Scalp(head, S["hiusraja"])
    b = bpy.data.objects["RIG"].data.bones
    hz, kz = b["thigh_L"].head_local.z, b["shin_L"].head_local.z
    skw = lambda q: skirt_w(q, hz, kz)
    # mekko
    sk, info = skirt_grid(C, {"mat": "paallys", "waist": W, "z": 0.265, "hem": (0.335, 0.310), "n": 56, "rivit": 22, "ulos": 0.020, "laskos": 0.060})
    sk.w = [skw(q) for q in sk.co]
    rng = random.Random(3)
    k = info["n"]
    for i in range(k):                                         # kulunut, epätasainen helma
        sk.co[(info["rivit"] - 1) * k + i].z += 0.010 * math.sin(i * 0.9) * math.sin(i * 0.37 + 1) + rng.uniform(-0.004, 0.004)
    ww = waist_of(sk, info)
    mekko = top_parts(C, {"mat": "paallys", "waist": W, "ulos": 0.019, "hiha": 0.915, "vali": 0.030, "kaulus": (1.408, 0.34), "laatta": 0.14, "silotus": 12, "pussi": 0.018}, ww)
    te = C.arm_t(C.L["elbow"])
    nrm = [V() for _ in mekko.co]
    for f in mekko.faces:
        a = [mekko.co[i] for i in f[0]]
        for i in f[0]:
            nrm[i] += (a[1] - a[0]).cross(a[2] - a[0])
    for i, c in enumerate(mekko.co):                           # väljän villan poimut: kyynärtaive, hihansuu ja vyön yläpuoli
        d = nrm[i].normalized() if nrm[i].length > 1e-12 else V((0, 0, 0))
        if abs(c.x) > 0.2 and C.arm_t(c) > 0.2:
            t, side = C.arm_t(c), 1 if c.x > 0 else -1
            h = 0.0052 * math.sin(t * 62 + 2.2 * math.sin(c.y * 45 + side) + side) * max(math.exp(-((t - te) / 0.13) ** 2), 0.75 * smoothstep(0.72, 0.84, t) * smoothstep(0.91, 0.88, t))
        else:
            a = math.atan2(c.x, -(c.y - 0.02))
            h = 0.0060 * math.sin(a * 13 + 1.5 * math.sin(a * 3 + c.z * 14)) * smoothstep(1.27, 1.12, c.z) * smoothstep(W + 0.004, W + 0.04, c.z)
        mekko.co[i] = c + d * h
    face_out(sk)
    face_out(mekko)
    hem = lambda c: c.z < 0.35
    rolls = edge_roll(mekko, lambda c: c.z > 1.34 and abs(c.x) < 0.145, 0.0070, "paallys", (0.80,) * 3, step=0.020, sides=5)
    rolls += edge_roll(mekko, lambda c: abs(c.x) > 0.24 and C.arm_t(c) > 0.86, 0.0062, "paallys", (0.82,) * 3, step=0.020, sides=5)
    legs = bare_legs(C, 0.60)
    face_out(legs)
    under = [mekko, sk]
    belt = woven_waist(C, under, W, width=0.050)
    um = max(u[0] for f in belt[0].faces if f[1] == "nauha" for u in f[2])
    kk = round(um * 8 * 0.60) / 8 / um                          # kuvio samassa mittakaavassa kuin vyön päissä
    belt[0].faces = [(f[0], f[1], [(u * kk, v) for u, v in f[2]], f[3], f[4]) for f in belt[0].faces]
    surf = part_bvh(no_arms(under) + belt)
    skb = part_bvh([sk])
    ends = pinta_nauha(skb, 0.34, W - 0.012, 0.735, 0.042, 0.010, skw, 0.10) + pinta_nauha(skb, 0.20, W - 0.012, 0.790, 0.042, 0.013, skw, -0.06)
    q, d = surface_out(surf, 0.27, W)
    s = V((-d.y, d.x, 0))
    knot = lathe(q + d * 0.012, [(0.001, -0.022), (0.014, -0.019), (0.017, 0.0), (0.014, 0.019), (0.001, 0.022)], 8, "kangas", {"hips": 0.75, "spine": 0.25}, (0.26, 0.030, 0.022), sx=1.25, sy=0.55)
    tilkut = paikka(sk, info, skb, -0.55, 0.640, 0.110, 0.115, skw, 0.10, (0.215, 0.165, 0.115), rng) + paikka(sk, info, skb, 2.35, 0.640, 0.090, 0.080, skw, -0.15, (0.26, 0.20, 0.13), rng)
    bs = part_bvh([mekko, head, *belt])
    hair = hiukset(C, sc, bs)
    prune(head, lambda c: c.z < 1.385 or (c.z > 1.50 and sc.above(c, 16) and not EAR(c)))
    brow = brows(sc, S["seed"], thick=0.80, z=1.5945, arch=0.0045)
    for q in brow.co:                                          # hieman huolestunut ilme: sisäpää ylempänä
        q.z -= (abs(q.x) - 0.024) * 0.10
    if os.environ.get("ERITTELY"):
        for nm in ("head", "hands", "eyes", "brow", "hair", "sk", "mekko", "rolls", "legs", "belt", "ends", "tilkut"):
            q = locals()[nm]
            print("OSA", nm, sum(len(f[0]) - 2 for t in (q if isinstance(q, (list, tuple)) else [q]) for f in t.faces))
    face = lambda v: v.co.y < -0.045 and abs(v.co.x) < 0.062 and 1.475 < v.co.z < 1.625
    ryhmat = {"iho": ([head], 0.62, face), "silmat": ([eyes], 0.30, lambda v, y=min(q.y for q in eyes.co): v.co.y < y + 0.0045), "mekko": ([mekko], 0.80, lambda v: False), "jalat": ([legs], 0.45, lambda v: False),
              "muu": ([hands, brow, *hair, *rolls, sk, *belt, *ends, knot, *tilkut], None, None)}
    obs, tris = [], {}
    for key, (ps, ratio, protect) in ryhmat.items():
        o, st = assemble("_s_" + key, clamp_parts(ps), col_name=col)
        tris[key] = thin(o, ratio, protect) if ratio else st["tris"]
        obs.append(o)
    for o in bpy.context.view_layer.objects:
        o.select_set(o in obs)
    ob = obs[-1]
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()
    ob.name = ob.data.name = "char_sisko"
    me = ob.data
    me.color_attributes.active_color = me.color_attributes["Col"]
    me.color_attributes.render_color_index = list(me.color_attributes).index(me.color_attributes["Col"])
    kd = kdtree.KDTree(len(sk.co))
    rad, val = [math.hypot(c.x, c.y - 0.02) for c in sk.co], []
    for i, c in enumerate(sk.co):
        j, m = divmod(i, k)
        near = [rad[j * k + (m + q) % k] for q in (-3, -2, 2, 3)]
        val.append(max(-1.0, min(1.0, (rad[i] - sum(near) / 4) / 0.014)))
        kd.insert(c, i)
    kd.balance()
    def dirt(c, m, w):
        if m == "V_Iho" and c.z < 0.62 and abs(c.x) < 0.4:     # likaiset jalat
            t = 0.66 * smoothstep(0.15, 0.0, c.z) + 0.30 * smoothstep(0.44, 0.10, c.z) * (0.55 + 0.45 * noise3(c, 38))
            t = max(0.0, min(0.88, t + 0.20 * noise3(c, 70) * smoothstep(0.4, 0.05, c.z)))
            return tuple(1 - t * (1 - q) for q in (0.26, 0.24, 0.22))
        if m == "V_Iho" and abs(c.x) > 0.2 and c.z < 1.0:
            t = 0.16 + 0.12 * noise3(c, 55)
            return tuple(1 - t * (1 - q) for q in (0.45, 0.40, 0.36))
        if m == "V_Paallys":
            q = 1 + 0.05 * noise3(c, 13) + 0.03 * noise3(c, 31)
            if c.z < W and abs(c.x) < 0.42 and not any(g.startswith(("hand", "forearm")) for g in w):
                q *= 1 + 0.17 * smoothstep(W, W - 0.2, c.z) * val[kd.find(c)[1]]
                t = smoothstep(0.52, 0.25, c.z + 0.05 * noise3(c, 17)) * 0.62
                return tuple(q * (1 - t * (1 - x)) for x in (0.50, 0.44, 0.38))
            t = 0.30 * max(0.0, noise3(c, 21)) * smoothstep(1.30, 1.05, c.z)
            return tuple(q * (1 - t * (1 - x)) for x in (0.62, 0.56, 0.50))
        return None
    paint(ob, dirt)
    child_face(ob)
    names = [g.name for g in ob.vertex_groups]
    mn = [m.name for m in me.materials]
    helma = {}                                                 # verteksi -> (kulma, osuus vyöstä helmaan, etäisyys kankaasta)
    for p in me.polygons:
        if mn[p.material_index] in ("V_Iho", "V_Hius"):
            continue
        for i in p.vertices:
            c = me.vertices[i].co
            if i in helma or c.z > W - 0.004 or any(names[g.group].startswith(("hand", "forearm", "finger", "upper")) for g in me.vertices[i].groups):
                continue
            a = math.atan2(c.x, -(c.y - 0.02))
            q, d = surface_out(skb, a, max(c.z, 0.285))
            helma[i] = (a, min(1.0, (W - c.z) / (W - 0.265)), max(-0.004, min(0.05, (c - q).dot(d))) if c.z > 0.285 else 0.0)
    HELMA["v"] = helma
    T, dz = reshape([ob], S["mitat"], "RIG_SISKO", col, 0.0, ob)
    rig = bpy.data.objects["RIG_SISKO"]
    return ob, rig, {"kolmiot": sum(len(p.vertices) - 2 for p in me.polygons), "osat": tris}


# ---------- asennot ----------
def H(w, fingers, palm, elbow, opn, frame="chest"):
    return {"frame": frame, "w": tuple(x * RUNKO for x in w) if frame != "world" else w, "fingers": fingers, "palm": palm, "elbow": elbow, "open": opn}


def riippuva(sw=0.0, out=0.090):
    return H((out, 0.035 + sw, -0.515), (0.05, 0.16, -1), (-1, 0.15, 0), (0.22, -1.0, -0.1), (0.55, 0.60, 0.5), "shoulder")


def seisoo(t, sex=None):
    a = 2 * math.pi * t
    w, br = math.sin(a), math.sin(2 * a)
    P = {"knee": 0.12, "polvi": 0.0, "hips": (0.014 * w, 0.0, -0.004 * w * w), "hrot": (0.0, 0.03 * w, -0.030 * w), "spine": (0.03 + 0.004 * br, 0.0, 0.022 * w), "chest": (0.045 - 0.012 * br, -0.02 * w, 0.012 * w),
         "neck": (0.03, 0.05 * math.sin(a + 1.2) - 0.05 * math.sin(1.2), 0.0), "head": (0.02 + 0.02 * math.sin(2 * a), 0.08 * math.sin(a), -0.02 * w)}
    P["arm_L"], P["arm_R"] = [(1.0, riippuva(0.006 * w))], [(1.0, riippuva(-0.006 * w))]
    return P


ISTU, HELMA = {}, {}                                          # lantion korkeus istuessa ja helman verteksit
AVAIN = {}                                                     # leike -> muotoavaimen "istuu" arvo joka ruudulla


def asento(rig, P):
    """folk_clipsin pose, mutta jalat ratkaistaan uudelleen: polvillaan polvi osoittaa eteen ja alas ("polvi" 0..1)."""
    _pose(rig, P)
    k = P.get("polvi", 0.0)
    if k > 1e-4:
        pbs, bones = rig.pose.bones, rig.data.bones
        for s, sg in (("L", 1), ("R", -1)):
            f, o = bones["foot_" + s], P["foot_" + s]
            an = f.head_local + V((o[0] * sg, -o[1], o[2]))
            d1, d2 = FC["ik"](rig, "thigh_" + s, "shin_" + s, an, V((P.get("knee", 0.12) * sg, -1, 0.05 * (1 - k))))
            FC["aim"](pbs["thigh_" + s], d1)
            FC["aim"](pbs["shin_" + s], d2)
            fd = f.tail_local - f.head_local                   # taakse ojennettuna varpaat kääntyvät hieman sisäänpäin
            yaw = 1.00 * math.atan2(fd.x, -fd.y) * min(1.0, max(0.0, o[3] / NILKKA))
            FC["turn"](pbs["foot_" + s], Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(-o[3], 3, 'X') @ f.matrix_local.to_3x3())
        FC["upd"]()


_pose = FC["pose"]
FC["pose"] = asento


def istuu(br=0.0, look=0.0, nod=0.0):
    """Istuu polvillaan kantapäidensä päällä paalun edessä; sidotut ranteet lepäävät sylissä."""
    P = {"hips": (0.0, -TAAKSE, ISTU["z"]), "hrot": (-0.12, 0.0, 0.0), "spine": (0.10, 0.0, 0.0), "chest": (0.16 - 0.014 * br, 0.0, 0.0),
         "neck": (0.10 + nod * 0.4, look * 0.35, 0.0), "head": (0.10 + nod * 0.6, look * 0.65, 0.03),
         "foot_L": (-0.030, -TAAKSE - 0.010, ISTU["nilkka"], NILKKA), "foot_R": (-0.030, -TAAKSE - 0.014, ISTU["nilkka"], NILKKA), "knee": 0.10, "polvi": 1.0}
    for s, z, f in (("L", 0.0, 0.0), ("R", -0.004, 0.008)):
        P["arm_" + s] = [(1.0, H((0.024, KASI[0] + f, KASI[1] + z), (-0.22, 1.0, -0.30), (-1.0, -0.15, -0.20), (0.30, -0.8, -0.75), (0.55, 0.60, 0.45), "world"))]
    return P


NILKKA = 3.35                                                  # jalkaterä ojennettuna taakse, jalkapohja ylöspäin
KASI = (0.030, 0.262)                                         # sidottujen ranteiden paikka (eteen, ylös) sylissä


def sidottu(t, sex=None):
    a = 2 * math.pi * t
    look = 0.34 * FC["bump"](t, 0.42, 0.52, 0.66, 0.80)
    return istuu(math.sin(2 * a), look, 0.05 * math.sin(a) - 0.06 * FC["bump"](t, 0.42, 0.52, 0.66, 0.80))


def hierova(t, base):
    """Kädet hierovat vuorotellen toista rannetta rinnan edessä."""
    a = 2 * math.pi * 3 * t
    P = dict(base)
    d = 0.028 * math.sin(a)
    f, z = KASI[0] - 0.005, KASI[1] + 0.045
    P["arm_L"] = [(1.0, H((0.030, f, z - 0.028), (-0.85, 0.55, 0.05), (-0.2, -0.5, -0.8), (0.9, -0.3, -0.6), (0.7, 0.7, 0.6), "world"))]
    P["arm_R"] = [(1.0, H((0.062 + d, f + 0.030, z + 0.022 + 0.2 * d), (-0.85, 0.20, -0.30), (0.05, -0.35, -0.95), (0.9, -0.2, -0.5), (0.30 + 0.06 * math.sin(a), 0.35, 0.3), "world"))]
    return P


def vapautuu(t, sex=None):
    """0–0,42 hieroo ranteita istuen, 0,42–0,62 nousee polviseisontaan ja astuu oikealla eteen, 0,60–0,86 ponnistaa ylös, loppu asettuu."""
    ease, mix, bump_ = FC["ease"], FC["mix"], FC["bump"]
    s0, s1 = istuu(0.0), seisoo(0.0)
    rub = hierova(t * 1.6, istuu(0.0, 0.0, 0.05))
    kr = ease(t / 0.10)
    P = mix(s0, rub, kr) if kr < 1 else rub
    a, b = ease((t - 0.42) / 0.19), ease((t - 0.60) / 0.25)
    if a <= 0:
        return P
    P = mix(P, s1, ease((t - 0.44) / 0.38))
    P["polvi"] = 1.0 - ease((t - 0.80) / 0.12)
    # lantio: ylös ja eteen polviseisontaan, sitten seisomaan
    z0, zk = ISTU["z"], ISTU["polviseisonta"]
    P["hips"] = (0.012 * a * (1 - b), -TAAKSE + (TAAKSE - 0.035) * a + 0.035 * b, z0 + (zk - z0) * a - zk * b)
    f, g = math.sin(math.pi * a), math.sin(math.pi * b)
    P["hrot"] = tuple(x + y for x, y in zip(P["hrot"], (0.30 * f + 0.38 * g, 0.0, 0.0)))
    P["spine"] = tuple(x + y for x, y in zip(P["spine"], (0.10 * f + 0.14 * g, 0.0, 0.0)))
    P["head"] = tuple(x + y for x, y in zip(P["head"], (-0.12 * f - 0.24 * g, 0.0, 0.0)))
    n0 = ISTU["nilkka"]
    def jalka(q, y0, out0, y1, lift):                          # nilkka taakse ojennettuna -> jalkapohja maahan
        e = ease(q)
        return (out0 * (1 - e) - 0.022 * math.sin(math.pi * min(1.0, q)), y0 + (y1 - y0) * e, n0 * (1 - e) + lift * math.sin(math.pi * min(1.0, q)), NILKKA * (1 - ease(q * 1.15)))
    P["foot_R"] = jalka(max(0.0, (t - 0.46) / 0.15), -TAAKSE - 0.014, -0.030, 0.0, 0.050)
    P["foot_L"] = jalka(max(0.0, (t - 0.64) / 0.19), -TAAKSE - 0.010, -0.030, 0.0, 0.055)
    P["knee"] = 0.10 + 0.02 * b
    wk = bump_(t, 0.46, 0.60, 0.68, 0.82)                       # oikea käsi polveen, vasen tasapainoon
    kR = H((-0.02, 0.36, -0.36), (-0.10, 0.80, -0.60), (0.0, -0.45, -0.9), (0.9, -0.5, 0.1), (0.85, 0.85, 0.8))
    kL = H((0.10, 0.20, -0.42), (0.10, 0.75, -0.65), (-0.6, -0.2, -0.7), (0.8, -0.6, 0.0), (0.75, 0.75, 0.7))
    for s, h in (("R", kR), ("L", kL)):
        P["arm_" + s] = [(w * (1 - wk), q) for w, q in P["arm_" + s]] + [(wk, h)]
    return P


def halaa(t, sex=None):
    ease, mix = FC["ease"], FC["mix"]
    P0, a = seisoo(0.0), dict(seisoo(0.0))
    a.update({"hips": (0.0, 0.015, -0.004), "hrot": (0.05, 0.0, 0.0), "spine": (0.05, 0.0, 0.0), "chest": (0.03, 0.0, 0.0), "neck": (-0.10, 0.0, 0.0), "head": (-0.20, 0.0, 0.0)})
    b = dict(a)
    b.update({"hips": (0.0, 0.030, -0.006), "hrot": (0.08, 0.0, 0.0), "spine": (0.07, 0.0, 0.0), "chest": (0.05, 0.0, 0.0), "neck": (0.03, 0.16, 0.0), "head": (0.02, 0.38, 0.10)})
    for s, up in (("L", 0.0), ("R", -0.055)):
        a["arm_" + s] = [(1.0, H((0.085, 0.46, -0.020 + up), (0.10, 1.0, 0.12), (-0.90, 0.10, 0.10), (0.8, -0.3, -0.6), (0.95, 0.95, 0.85)))]
        b["arm_" + s] = [(1.0, H((-0.045, 0.440, -0.045 + up), (-0.95, 0.20, 0.05), (0.10, -1.0, 0.0), (1.0, 0.1, -0.35), (0.72, 0.72, 0.65)))]
    k1, k2 = ease(t / 0.36), ease((t - 0.34) / 0.38)
    P = mix(P0, a, k1)
    return mix(P, b, k2) if k2 > 0 else P


class _B:                                                      # travel_anim.sole tarvitsee vain luurangon ja jalkaterän verteksit
    pass


def jalka_mitat(ob, rig):
    B = _B()
    B.rig = rig
    fb = rig.data.bones["foot_L"]
    h, d = fb.head_local, fb.tail_local - fb.head_local
    Rz = Matrix.Rotation(-math.atan2(d.x, -d.y), 3, 'Z')
    nm = [g.name for g in ob.vertex_groups]
    pts = [Rz @ (v.co - h) for v in ob.data.vertices if v.co.x > 0 and v.co.z < 0.07 and any(nm[g.group] == "foot_L" and g.weight > 0.5 for g in v.groups)]
    B.sole_pts = np.array([(p.y, p.z) for p in pts])
    return B


def kavely_pose(B, ph):
    """Väsynyt, hieman laahaava lapsen askel. Tukijalka liikkuu tasan juuren nopeutta vastaan, joten jalka ei liu'u."""
    rig, n = B.rig, KAVELY_N
    FC["reset"](rig)
    stride = NOPEUS * n / 30                                   # askelparin pituus
    duty = 0.62
    a = 2 * math.pi * ph
    z = -0.022 - 0.007 * math.cos(2 * a)
    set_hips(rig, (0.012 * math.sin(a + 0.6), 0.0, z), FC["rot"](0.03, 0.07 * math.sin(a + 1.57), -0.025 * math.sin(a + 0.6)))
    pb = rig.pose.bones
    for nm, r in (("spine", (0.05, -0.05 * math.sin(a + 1.57), 0.02 * math.sin(a + 0.6))), ("chest", (0.06, -0.09 * math.sin(a + 1.57), 0.0)), ("neck", (0.05, 0.04 * math.sin(a + 1.57), 0.0)),
                  ("head", (0.05 + 0.012 * math.cos(2 * a), 0.03 * math.sin(a + 1.57), 0.0))):
        FC["turn"](pb[nm], FC["rot"](*r) @ pb[nm].matrix.to_3x3())
    for s, off, sg in (("L", 0.0, 1), ("R", 0.5, -1)):
        q = (ph + off) % 1.0
        fwd, lift, u = foot_cycle(q, duty)
        pitch = foot_pitch(q) * 0.80
        sz, sy = sole(B, pitch)
        h = rig.data.bones["foot_" + s].head_local
        an = V((h.x * 0.80, h.y - fwd * stride * duty, 0.0))
        an.z = 0.002 - sz + 0.030 * lift
        z0, y0 = sole(B, 0.0)
        set_leg(rig, s, an, pitch, 0.10)
        sw = -math.cos(2 * math.pi * q)
        swing_arm(rig, s, -0.03 + 0.20 * sw, 0.17, 0.26 + 0.09 * sw)
        open_fingers(rig, s, (0.5, 0.55, 0.5))
    FC["upd"]()


def kavely_action(B, name="kavely"):
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    B.rig.animation_data_create().action = act
    prev = {}
    for fr in range(KAVELY_N + 1):
        kavely_pose(B, (fr % KAVELY_N) / KAVELY_N)
        key_pose(B.rig, fr, prev)
    B.rig.animation_data.action = None
    return act


def avaimet():
    n = {k: round(v[1] * 30) for k, v in LEIKKEET.items()}
    AVAIN.clear()
    m = 1 + len(NOUSU)
    AVAIN["sidottu"] = [[1.0] + [0.0] * (m - 1)] * (n["sidottu"] + 1)
    solmut, rata = [NOUSU_ALKU, *NOUSU, NOUSU_LOPPU], []         # avaimet vuorottelevat: kunkin huippu omassa ruudussaan
    for i in range(n["vapautuu"] + 1):
        w = [0.0] * (m + 1)
        j = max(0, min(m - 1, sum(i >= q for q in solmut) - 1))
        f = min(1.0, max(0.0, (i - solmut[j]) / (solmut[j + 1] - solmut[j])))
        w[j], w[j + 1] = 1.0 - f, f
        rata.append([round(x, 4) for x in w[:m]])
    AVAIN["vapautuu"] = rata


NOUSU_ALKU, NOUSU, NOUSU_LOPPU = 65, (70, 76, 82, 88, 104, 110, 113), 128   # vapautuu-leikkeen ruudut: helman omat avaimet


def istumahelma(ob, rig, avain="istuu"):
    """Muotoavain (oletus "istuu"; "nousu1".. = helma leikkeen vapautuu nykyisessä ruudussa): helma laskeutuu reisien ja polvien yli maahan ja jää laskoksille. Kangas on kireä kupera kuori
    reisien, polvien ja lantion ympärillä; rest-paikka = käänteinen skinnaus istuma-asennosta."""
    istuin = avain == "istuu"
    if istuin:
        FC["pose"](rig, istuu())
    elif ob.data.shape_keys:
        for q in ob.data.shape_keys.key_blocks[1:]:
            q.value = 0.0
    P = skinned(ob)
    pb = rig.pose.bones
    M = {b.name: pb[b.name].matrix @ b.matrix_local.inverted() for b in rig.data.bones}
    cen = pb["hips"].matrix @ rig.data.bones["hips"].matrix_local.inverted() @ V((0, rig.data.bones["hips"].head_local.y, 0.8))
    v = HELMA["v"]
    ring = [i for i, (a, t, o) in v.items() if t < 0.05 and abs(o) < 0.006]
    cx, cy = 0.0, sum(P[i].y for i in ring) / len(ring)
    pallot = []
    for s in "LR":
        h, k, n = pb["thigh_" + s].head, pb["shin_" + s].head, pb["foot_" + s].head
        for i in range(9):
            pallot.append((h.lerp(k, i / 8), 0.074 - 0.018 * i / 8))
            pallot.append((k.lerp(n, i / 8), 0.050 - 0.010 * i / 8))
        pallot.append((h + V((0, 0.030, 0.0)), 0.078))
        kv = pb["foot_" + s].tail - n                          # helma peittää myös taakse ojennetut jalkaterät
        pallot += [(n + kv * (i * 0.22), 0.054 - 0.002 * i) for i in range(6)]
    NA, NS = 72, 40
    L = (W - 0.265) * 0.785
    zw = sum(P[i].z for i in ring) / len(ring)
    if not istuin:                                             # helman alle jäävä sääri ja jalkaterä eivät levitä kangasta
        pallot = [(c, R + 0.014) for c, R in pallot if c.z + R > zw - L - 0.01]
    rows = []
    for ia in range(NA):
        a = 2 * math.pi * ia / NA
        d, sd = V((math.sin(a), -math.cos(a), 0)), V((math.cos(a), math.sin(a), 0))
        near = sorted(ring, key=lambda i: abs((v[i][0] - a + math.pi) % (2 * math.pi) - math.pi))[:4]
        r0 = sum(math.hypot(P[i].x - cx, P[i].y - cy) for i in near) / len(near)
        z0 = sum(P[i].z for i in near) / len(near)
        pts = [(r0, z0)]
        for c, R in pallot:
            R += 0.013
            q = V((c.x - cx, c.y - cy, 0))
            lat, rc = q.dot(sd), q.dot(d)
            if abs(lat) < R and rc > -0.02:
                rr = math.sqrt(R * R - lat * lat)
                pts += [(rc + rr * math.cos(f * math.pi / 12), c.z + rr * math.sin(f * math.pi / 12)) for f in range(7)]
        pts = [p for p in pts if p[0] >= r0 - 1e-6 and p[1] <= z0 + 1e-6]
        if zw - L > 0.0:                                       # seisova helma levenee itsestään
            pts.append((max(r0 + 0.02, 0.215 * min(1.0, (zw - L) / 0.12) + r0 * (1 - min(1.0, (zw - L) / 0.12))), zw - L))
        rm = max(p[0] for p in pts) + 0.006
        pts.append((rm, 0.008))
        path, cur = [(r0, z0)], (r0, z0)                       # ylempi kupera kuori vyöstä maahan
        while cur[0] < rm - 1e-6:
            cand = [p for p in pts if p[0] > cur[0] + 1e-6]
            cur = max(cand, key=lambda p: ((p[1] - cur[1]) / (p[0] - cur[0]), p[0]))
            path.append(cur)
        ln = [0.0]
        for p, q in zip(path, path[1:]):
            ln.append(ln[-1] + math.hypot(q[0] - p[0], q[1] - p[1]))
        row = []
        for j in range(NS + 1):
            u = L * j / NS
            if u >= ln[-1]:
                e = u - ln[-1]
                row.append((rm + (0.50 + 0.34 * min(0.0, math.cos(a))) * e, 0.008))   # takana lyhyt laskos, paalu on lähellä
            else:
                k = next(i for i in range(1, len(ln)) if ln[i] >= u)
                f = (u - ln[k - 1]) / max(1e-9, ln[k] - ln[k - 1])
                row.append(tuple(path[k - 1][m] + (path[k][m] - path[k - 1][m]) * f for m in (0, 1)))
        rows.append(row)
    for _ in range(3):                                         # pehmennys kulman ja pituuden yli, vyö pysyy paikallaan
        new = []
        for ia in range(NA):
            A, B, C = rows[ia - 1], rows[ia], rows[(ia + 1) % NA]
            row = []
            for j in range(NS + 1):
                m0, m1 = B[max(0, j - 1)], B[min(NS, j + 1)]
                row.append(tuple((A[j][m] + C[j][m] + 2 * B[j][m] + m0[m] + m1[m]) / 6 for m in (0, 1)) if j else B[0])
            new.append(row)
        rows = new
    def helma(a, t, o):
        fa, fs = (a / (2 * math.pi) % 1.0) * NA, t * NS
        i, j = int(fa) % NA, min(NS - 1, int(fs))
        fa, fs = fa - int(fa), fs - j
        g = lambda jj: [rows[i][jj][m] * (1 - fa) + rows[(i + 1) % NA][jj][m] * fa for m in (0, 1)]
        p, q = g(j), g(j + 1)
        r, z = p[0] + (q[0] - p[0]) * fs, p[1] + (q[1] - p[1]) * fs
        tr, tz = q[0] - p[0], q[1] - p[1]
        n = math.hypot(tr, tz) or 1.0
        nr, nz = -tz / n, tr / n
        fold = smoothstep(0.30, 0.85, t)                       # laskokset levenevät helmaa kohti
        w = math.sin(a * 11 + 1.3 * math.sin(a * 3)) + 0.5 * math.sin(a * 23 + 1)
        r += fold * 0.012 * w + nr * o
        z = max(0.004 + 0.4 * max(0.0, o), z + fold * 0.008 * (w + 1.0) * smoothstep(0.10, 0.0, z) + nz * o)
        return V((cx + math.sin(a) * r, cy - math.cos(a) * r, z))
    if ob.data.shape_keys is None:
        ob.shape_key_add(name="Basis")
    sk = ob.data.shape_keys.key_blocks.get(avain) or ob.shape_key_add(name=avain, from_mix=False)
    nm = [g.name for g in ob.vertex_groups]
    worst = 9.0
    for i, (a, t, o) in v.items():
        k = smoothstep(0.0, 0.10, t)
        c = P[i].lerp(helma(a, t, o), k)
        acc = Matrix(((0,) * 4,) * 4)
        for g in ob.data.vertices[i].groups:
            acc = acc + M[nm[g.group]] * g.weight
        worst = min(worst, acc.to_3x3().determinant())
        sk.data[i].co = acc.inverted() @ c
    HELMA["reuna"] = rows
    HELMA["keski"] = (cx, cy, L)
    sk.slider_min = 0
    sk.value = 1.0 if istuin else 0.0
    return {"pienin_det": round(worst, 3)}


LEIKKEET = {"sidottu": (sidottu, 5.0, True), "vapautuu": (vapautuu, 5.2, False), "seisoo": (seisoo, 5.0, True), "kavely": (None, KAVELY_N / 30, True), "halaa": (halaa, 2.6, False)}


def sovita_istuminen(ob, rig):
    """Lantion ja nilkkojen korkeus kantapäiden päällä istuessa, helman muotoavain sekä paalun paikka jalkaterien takana."""
    global PAALU
    b = rig.data.bones
    ISTU["z"] = 0.180 - b["thigh_L"].head_local.z
    ISTU["nilkka"] = 0.046 - b["foot_L"].head_local.z
    ISTU["polviseisonta"] = 0.050 + (b["shin_L"].head_local - b["thigh_L"].head_local).length - b["thigh_L"].head_local.z
    r = istumahelma(ob, rig)
    pts = skinned(ob)
    back = max(c.y for c in pts if abs(c.x) < 0.10 and c.z < 0.5)
    PAALU = (0.0, round(back + 0.085 + 0.004, 3))
    r.update({"lantio_dz": round(ISTU["z"], 3), "paalu_y": PAALU[1], "polvi_z": round(rig.pose.bones["shin_L"].head.z, 3), "alin": round(min(c.z for c in pts), 3)})
    return r


def build_koydet(ob, rig):
    """Köydet istuma-asennossa: kaksi lenkkiä ranteiden ympäri, sidelenkki välissä ja köysi vyötärön sivuitse paalun ympäri."""
    FC["pose"](rig, istuu())
    pb = rig.pose.bones
    M = {b.name: pb[b.name].matrix @ b.matrix_local.inverted() for b in rig.data.bones}
    wl, wr = pb["hand_L"].head.copy(), pb["hand_R"].head.copy()
    fl, fr = (pb["forearm_L"].tail - pb["forearm_L"].head).normalized(), (pb["forearm_R"].tail - pb["forearm_R"].head).normalized()
    parts, col = [], (0.56, 0.43, 0.27)
    skin = [c for c in skinned(ob)]
    def koysi(pts, r, wfn, tile=0.05):
        """Kierretty köysi: kolme säiettä keskiviivan ympäri; rest = käänteinen skinnaus."""
        ln = 0.0
        out = []
        for k in range(3):
            path, acc = [], 0.0
            for i, c in enumerate(pts):
                d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
                a = d.orthogonal().normalized()
                b = d.cross(a)
                if i:
                    acc += (c - pts[i - 1]).length
                th = acc / (r * 13) * 2 * math.pi + k * 2.094
                path.append(c + (a * math.cos(th) + b * math.sin(th)) * r * 0.48)
            out.append(tube_part(path, [r * 0.62] * len(path), 3, "kangas", {}, tuple(x * (0.86 + 0.09 * k) for x in col), cap=True))
        for q in out:
            q.w = [wfn(c) for c in q.co]
            for i, c in enumerate(q.co):
                acc = Matrix(((0,) * 4,) * 4)
                for g, x in q.w[i].items():
                    acc = acc + M[g] * x
                q.co[i] = acc.inverted() @ c
        return out
    def smooth_path(pts, step, closed=False):
        res = []
        for i in range(len(pts) - 1):
            p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
            m = max(1, round((p2 - p1).length / step))
            for j in range(m):
                t = j / m
                res.append(((p1 * 2) + (p2 - p0) * t + (p0 * 2 - p1 * 5 + p2 * 4 - p3) * t * t + (p1 * 3 - p0 - p2 * 3 + p3) * t ** 3) * 0.5)
        return res + [pts[-1]]
    side = (wl - wr).normalized()
    ax = (fl + fr).normalized()
    ax = (ax - side * ax.dot(side)).normalized()
    upv = side.cross(ax)
    if upv.z < 0:
        upv = -upv
    mid = (wl + wr) / 2
    hw = (wl - wr).length / 2
    def wr_w(c):
        L = smoothstep(-0.012, 0.012, (c - mid).dot(side))
        return {"forearm_L": L, "forearm_R": 1 - L}
    r = 0.0058
    nm = [g.name for g in ob.vertex_groups]
    iho = {i for p in ob.data.polygons if ob.data.materials[p.material_index].name == "V_Iho" for i in p.vertices}
    arm_pts = [skin[v.index] for v in ob.data.vertices if v.index in iho and any(nm[g.group].startswith(("forearm", "hand")) and g.weight > 0.4 for g in v.groups)]
    arm_pts = [c for c in arm_pts if min((c - wl).length, (c - wr).length) < 0.055]   # vain ranteet
    for lk in range(3):                                        # neljä kierrosta molempien ranteiden ympäri, pinnasta mitattuna
        off = 0.010 - 0.0125 * lk
        c0 = mid + ax * off
        near = [((c - c0).dot(side), (c - c0).dot(upv)) for c in arm_pts if abs((c - c0).dot(ax)) < 0.009]
        loop = []
        for i in range(25):
            a = 2 * math.pi * i / 24
            dx, dz = math.cos(a), math.sin(a)
            h = max([x * dx + z * dz for x, z in near] + [0.02]) + r * 0.7   # tukifunktio: kupera kuori
            loop.append((dx, dz, h))
        pts = []
        for i in range(24):                                    # kuoren piste kahden tukisuoran leikkauksesta
            (ax0, az0, h0), (ax1, az1, h1) = loop[i], loop[i + 1]
            det = ax0 * az1 - az0 * ax1
            pts.append(c0 + side * ((h0 * az1 - az0 * h1) / det) + upv * ((ax0 * h1 - h0 * ax1) / det) + ax * (0.0125 * (i / 24 - 0.5) * -1))
        parts += koysi(smooth_path((pts + [pts[0] - ax * 0.0125])[::2], 0.026), r, wr_w)
    c0 = mid - ax * 0.004                                      # solmu ja sidelenkki ranteiden välissä
    parts += koysi(smooth_path([c0 + upv * 0.031 + ax * 0.024, c0 + upv * 0.036, c0 + upv * 0.029 - ax * 0.030, c0 - upv * 0.030 - ax * 0.032, c0 - upv * 0.035, c0 - upv * 0.030 + ax * 0.024], 0.020), r, wr_w)
    # köysi paaluun: ranteista vasemman kyljen ohi taakse
    skb = BVHTree.FromPolygons([tuple(c) for c in skin], [tuple(p.vertices) for p in ob.data.polygons])
    hy = pb["hips"].head
    start = c0 - upv * 0.030 + side * 0.010
    ctrl = [start, start + side * 0.055 - upv * 0.030]
    zp = 0.235
    for x, y, z in ((0.170, hy.y - 0.05, 0.255), (0.200, hy.y + 0.04, 0.265), (0.165, hy.y + 0.16, 0.245), (0.125, PAALU[1] - 0.060, zp + 0.004), (0.098, PAALU[1] - 0.010, zp)):
        c = V((x, y, z))
        q, n, _, dd = skb.find_nearest(c)
        if (c - q).dot(n) < 0.012 and dd < 0.2:
            c = q + n * 0.012
        ctrl.append(c)
    rp = 0.085 + r * 0.9
    for i in range(1, 27):                                     # kaksi ja puoli kierrosta paalun ympäri
        a = 2 * math.pi * i / 10.4
        ctrl.append(V((math.cos(a) * rp, PAALU[1] + math.sin(a) * rp, zp - 0.0125 * a / (2 * math.pi))))
    path = smooth_path(ctrl, 0.034)
    Ls = [0.0]
    for a, b in zip(path, path[1:]):
        Ls.append(Ls[-1] + (b - a).length)
    def ww(c):
        i = min(range(len(path)), key=lambda q: (path[q] - c).length_squared)
        t = smoothstep(0.0, 0.16, Ls[i])
        w = {"hips": t}
        for g, x in wr_w(c).items():
            w[g] = x * (1 - t)
        return {g: x for g, x in w.items() if x > 1e-4}
    parts += koysi(path, 0.0072, ww)
    FC["reset"](rig)
    o, st = assemble("koydet", clamp_parts(parts), col_name="SISKO", rig_name=rig.name)
    return o, st["tris"]


def aseta(rig, name, fr):
    """Leikkeen ruutu esikatseluun."""
    act = bpy.data.actions[name]
    ad = rig.animation_data_create()
    ad.action = act
    ad.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(fr))
    kb = bpy.data.objects["char_sisko"].data.shape_keys.key_blocks[1:]
    for q, x in zip(kb, AVAIN[name][int(fr)] if name in AVAIN else [0.0] * len(kb)):
        q.value = x
    bpy.context.view_layer.update()


def tarkista(ob, koy, rig):
    """Leikkeiden mittaukset: alin kohta, jalan liuku, sauma ja loppuruutu."""
    r = {}
    nm = [g.name for g in ob.vertex_groups]
    me = ob.data
    mats = [m.name for m in me.materials]
    pol = lambda key, ok: [p for p in me.polygons if mats[p.material_index] == key and ok(p)]
    top = lambda p: max((sum(g.weight for g in me.vertices[p.vertices[0]].groups if nm[g.group].rsplit("_", 1)[0] in ("thigh", "shin")), 0))
    dress = [tuple(p.vertices) for p in pol("V_Paallys", lambda p: top(p) > 0.3)]
    leg = sorted({i for p in pol("V_Iho", lambda p: top(p) > 0.3) for i in p.vertices})
    zh = {i: me.vertices[i].co.z for i in leg}
    hz = min(me.vertices[i].co.z for f in dress for i in f)
    leg = [i for i in leg if zh[i] > hz + 0.03]
    for name, (_, sec, loop) in LEIKKEET.items():
        n = round(sec * 30)
        low, pene, slip, prev = [], [], [], None
        for fr in range(0, n + 1, 1 if name == "kavely" else 6):
            aseta(rig, name, fr)
            co = skinned(ob)
            low.append(min(c.z for c in co))
            t = BVHTree.FromPolygons([tuple(c) for c in co], dress)
            w = 0.0
            for i in leg:
                q, nn, _, d = t.find_nearest(co[i])
                if q is not None and d < 0.06 and (co[i] - q).dot(nn) > 0.6 * d:
                    w = max(w, d)
            pene.append(w)
            if name == "kavely":
                h = {s: rig.pose.bones["foot_" + s].tail.copy() for s in "LR"}
                if prev:
                    for s, o in (("L", 0.0), ("R", 0.5)):
                        q = (fr - 0.5) / n + o
                        if 0.16 < q % 1.0 < 0.38:
                            slip.append((h[s].y - prev[s].y) * 30)
                prev = h
        r[name] = {"alin_mm": [round(min(low) * 1000, 1), round(max(low) * 1000, 1)], "jalka_ulkona_mm": round(max(pene) * 1000, 1)}
        if slip:
            r[name]["tukijalan_nopeus"] = [round(min(slip), 3), round(max(slip), 3)]
    def P(name, fr):
        aseta(rig, name, fr)
        return {b.name: b.matrix.copy() for b in rig.pose.bones}
    diff = lambda A, B: round(max((A[k].translation - B[k].translation).length for k in A) * 1000, 2)
    r["loppu_vs_seisoo_mm"] = diff(P("vapautuu", round(5.2 * 30)), P("seisoo", 0))
    r["alku_vs_sidottu_mm"] = diff(P("vapautuu", 0), P("sidottu", 0))
    r["halaa_alku_mm"] = diff(P("halaa", 0), P("seisoo", 0))
    for k in ("sidottu", "seisoo", "kavely"):
        r["silmukka_" + k] = diff(P(k, 0), P(k, round(LEIKKEET[k][1] * 30)))
    rig.animation_data.action = None
    return r


def preview_sisko(ob, koy, rig, out):
    os.makedirs(out, exist_ok=True)
    P = lambda n: os.path.join(out, n + ".png")
    if "ground_pv" not in bpy.data.objects:
        me = bpy.data.meshes.new("ground_pv")
        me.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
        g = bpy.data.objects.new("ground_pv", me)
        get_col("PV").objects.link(g)
        m = bpy.data.materials.new("PV_maa")
        m.use_nodes = True
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.10, 0.10, 0.07, 1)
        me.materials.append(m)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.085, depth=1.9, location=(PAALU[0], PAALU[1], 0.95))
        o = bpy.context.object
        o.name = "paalu_pv"
        o.data.materials.append(bpy.data.materials["T_Puu"])
    N = [ob.name, "ground_pv"]
    aseta(rig, "seisoo", 0)
    strip([shot(N, P(f"_a{i}"), (0, 0, 0.70), 3.5, y, 0.05, 560, 900, 70) for i, y in enumerate((0, 0.8, math.pi / 2, math.pi, -0.8, -math.pi / 2))], P("vartalo"))
    hd = rig.pose.bones["head"].head + V((0, -0.04, 0.10))
    strip([shot(N, P(f"_f{i}"), hd, 0.85, y, pt, 800, 800, 70) for i, (y, pt) in enumerate(((0, 0.0), (0.75, 0.08), (-0.6, 0.0)))], P("kasvot"))
    strip([shot(N, P(f"_z{i}"), t, d, y, pt, 800, 700, 70) for i, (t, d, y, pt) in enumerate((((0, 0, 0.12), 0.9, 0.4, 0.25), ((0, 0, 0.72), 1.1, 0.25, 0.1), ((0.22, 0, 0.62), 0.6, 1.0, 0.1), ((0, 0.05, 1.05), 1.0, 2.5, 0.2)))], P("lahi"), 2)
    K = N + ["paalu_pv"]
    q = []
    for i, (fr, y, pt, dist) in enumerate(((0, 0.6, 0.15, 2.6), (0, -0.9, 0.15, 2.6), (0, 0.1, 0.35, 2.0), (88, 0.5, 0.1, 2.2), (0, math.pi / 2, 0.05, 2.4), (0, 2.3, 0.2, 2.6))):
        aseta(rig, "sidottu", fr)
        q.append(shot(K + [koy.name], P(f"_i{i}"), (0, 0.15, 0.42), dist, y, pt, 760, 700, 60))
    strip(q, P("sidottu"), 3)
    aseta(rig, "sidottu", 0)
    h = rig.pose.bones["hand_L"].head
    strip([shot(K + [koy.name], P(f"_k{i}"), h, 0.55, y, pt, 800, 700, 70) for i, (y, pt) in enumerate(((0.3, 0.5), (-0.6, 0.3), (1.4, 0.25)))], P("koydet"))
    q = []
    for i in range(12):
        aseta(rig, "vapautuu", round(156 * i / 11))
        q.append(shot(K, P(f"_v{i}"), (0, 0.05, 0.62), 3.4, 0.75, 0.12, 520, 700, 60))
    strip(q, P("vapautuu"), 6)
    q = []
    for i in range(8):
        aseta(rig, "kavely", round(KAVELY_N * i / 8))
        q.append(shot(N, P(f"_w{i}"), (0, 0, 0.66), 3.3, (math.pi / 2, 0.6)[i % 2], 0.08, 480, 700, 60))
    strip(q, P("kavely"), 8)
    q = []
    for i, fr in enumerate((0, 16, 28, 44, 60, 78)):
        aseta(rig, "halaa", fr)
        q.append(shot(N, P(f"_h{i}"), (0, -0.05, 0.72), 3.0, 0.6, 0.12, 520, 700, 60))
    strip(q, P("halaa"))
    rig.animation_data.action = None


def run_sisko(out_dir=None, preview=None, checks=True):
    bpy.context.scene.render.fps = 30
    pose_arms(False)
    reset_pose(bpy.data.objects["RIG"])
    ob, rig, r = build_sisko()
    me = ob.data
    hi = max(v.co.z for p in me.polygons if me.materials[p.material_index].name == "V_Hius" for v in (me.vertices[i] for i in p.vertices))
    r["pituus"] = round(hi, 3)
    FC["measure"](rig)
    measure_hands(rig)
    r["istuu"] = sovita_istuminen(ob, rig)
    koy, r["koydet_kolmiot"] = build_koydet(ob, rig)
    B = jalka_mitat(ob, rig)
    avaimet()
    for name, (fn, sec, loop) in LEIKKEET.items():
        if fn is None:
            kavely_action(B)
        else:
            FC["bake"](rig, name, fn, sec, loop, 2 if name in ("vapautuu", "halaa") else 5, "f")
    for i, fr in enumerate(NOUSU):
        aseta(rig, "vapautuu", fr)
        r[f"nousu{i + 1}"] = istumahelma(ob, rig, f"nousu{i + 1}")
    if checks:
        r["leikkeet"] = tarkista(ob, koy, rig)
    if preview:
        with contextlib.redirect_stdout(io.StringIO()):
            preview_sisko(ob, koy, rig, preview)
    if out_dir:
        FC["reset"](rig)
        r["glb"] = export_camp(os.path.join(out_dir, "sisko.glb"), rig, [ob, koy], {k: v[2] for k, v in LEIKKEET.items()}, ("char_sisko", AVAIN))
    return r

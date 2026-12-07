"""Runolaulaja: toinen tietäjä, joka istuu ja soittaa kanteletta (vain assetti, ei vielä pelissä).

Lyhyempi ja tanakampi vanhus kuin char_tietaja, lyhyt mutta leveä harmaantuva parta, ei viittaa eikä lakkia.
Luonnonvaalea pellavanuttu, jossa punainen kirjonta (runo_kirjonta.py): iso kuvio rinnuksilla, kapea ja
leveä nauha helmassa ja hihansuissa.

Hahmo kootaan vakiomiehen (BODY, RIG) mittoihin ja muunnetaan omiin mittasuhteisiinsa samalla reshape-
funktiolla kuin Pohjan soturit: samat 23 luuta, nimet ja kierrot, oma lepoasento -> oma tiedosto.

Istuminen: nutun helma on tiheä ruudukko, joka seuraa reisiä (seisova lepoasento), ja istuvaa asentoa varten
kangas simuloidaan syliin ja polville ja tallennetaan muotoavaimeksi `istuu` (glTF morph target). Leikkeet
`istuu`, `soitto` ja `kuuntelee` asettavat avaimen arvoon 1; ilman sitä helma venyisi reisien välissä.

Tulos: assets/runolaulaja.glb ja assets-src/runolaulaja.blend (ei Gitissä)
- RIG, char_runolaulaja: 32 031 kolmiota, 1,55 m (char_tietaja 1,71 m). Origo maassa lantion alla, kasvot -Y (pelissä +Z).
- kantele: 864 kolmiota, 0,64 x 0,17 m, oma solmunsa (ei luurankoa), origo pohjan keskellä.
- mount_kantele (lantioluun lapsi): kantele tämän lapseksi nollasijaintiin ja -kiertoon = sylissä.
- Leikkeet 4 s, silmukka, hahmo paikallaan: istuu (kädet reisillä, EI kanteletta sylissä), soitto (näppäilee) ja
  kuuntelee (kantele sylissä, kädet lepäävät kielillä, katse edessä).
- Istuinpinta SEAT 0,38 m (lakeside.glb:n istuinhirsi), keskilinja hahmon origossa. Muulla korkeudella siirrä hahmoa.

Aja taustalla characters.blendin KOPIOLLA (noin 45 s; lähdetiedostoa ei muuteta):
    blender --background kopio.blend --python ajo.py
    ajo.py: FOLK_DIR = r"...\\assets-src\\blender"
            exec(open(FOLK_DIR + r"\\char_runolaulaja.py", encoding="utf-8").read())
            print(run_runo(out_dir=r"...\\assets", blend=r"...\\assets-src\\runolaulaja.blend"))
KALEVALA_TEXDIR ohjaa välitekstuurit omaan kansioon (kopioi sinne hh_weave_diff.png ja hh_weave_nor.png).
"""
import os, io, contextlib, traceback, math, random, json, struct

_RB = globals().get("FOLK_DIR") or (os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender")
FOLK_DIR = _RB
exec(open(os.path.join(_RB, "char_pohja.py"), encoding="utf-8").read())
exec(open(os.path.join(_RB, "runo_kirjonta.py"), encoding="utf-8").read())
TEXDIR = os.environ.get("KALEVALA_TEXDIR", TEXDIR)
CARDS = os.environ.get("KALEVALA_TEXDIR", CARDS)

COL_R, RIG_R, CHAR = "RUNOLAULAJA", "RIG_RUNO", "char_runolaulaja"
RUNO_SCALE = {          # (pituus, poikittain) vakiomieheen (1,70 m) verrattuna
    "hips": (0.92, 1.08), "spine": (0.92, 1.12), "chest": (0.93, 1.08), "neck": (0.82, 1.12), "head": (0.98, 1.05),
    "upper_arm": (0.92, 1.06), "forearm": (0.92, 1.05), "hand": (0.97, 1.03),
    "finger1": (0.97, 1.03), "finger2": (0.97, 1.03), "finger3": (0.97, 1.03),
    "thigh": (0.89, 1.05), "shin": (0.89, 1.05), "foot": (0.95, 1.04),
}
SKIN = (0.68, 0.45, 0.34)
HAIR = (0.42, 0.345, 0.27)               # harmaantuva ruskea; tietäjä on valkoinen
CLOTH_T = 0.12                          # pellavatekstuurin laatta metreinä
WAIST = 1.0
RR = {}                                 # osa -> (ensimmäinen verteksi, määrä) kootussa verkossa


def runo_materials():
    folk_materials()
    src = load_img(os.path.join(DL, "tex_rough_linen", "rough_linen_diff_1k.jpg"), "linen_diff", 512)
    px = get_px(src)[..., :3]
    lum = px.mean(axis=-1, keepdims=True)
    lum = 1 + (lum / max(1e-4, float(lum.mean())) - 1) * 1.7
    cloth = np.clip(lum * CLOTH, 0, 1)
    nor = load_img(os.path.join(DL, "tex_rough_linen", "rough_linen_nor_1k.jpg"), "linen_nor", 512, "Non-Color")
    CM["nuttu"] = pbr("R_Nuttu", img_from_px(cloth, "runo_nuttu_diff"), nor, rough=0.95, twosided=True)
    c, n = kirjonta_px()
    CM["kirj"] = pbr("R_Kirjonta", img_from_px(c, "runo_kirjonta_diff"), img_from_px(n[::2, ::2], "runo_kirjonta_nor", "Non-Color"), rough=0.85, twosided=True)
    for key, name, fn in (("kasvo", "R_Iho", face_px), ("hius", "R_Hius", hair_px), ("kaare", "R_Kaare", wrap_px), ("kantele", "R_KantelePuu", alder_px)):
        c, n = fn()
        CM[key] = pbr(name, img_from_px(c, name.lower() + "_diff"), img_from_px(n, name.lower() + "_nor", "Non-Color"), rough={"kasvo": 0.65, "kantele": 0.55}.get(key, 0.85), twosided=key in ("hius", "kaare"))
    return CM


# ---------- nuttu ----------
def band_uv(key, u, t):
    """Kirjontanauhan uv: u = kuviokertoina, t = 0 alareuna .. 1 yläreuna."""
    v0, v1 = KIRJONTA_V[key]
    return (u / KIRJONTA_REPEAT[key], v0 + (v1 - v0) * t)


# hihan vyöhykkeet käsivarren mitalla t (0 olkapää, 1 ranne): (alku, loppu, kuvio)
SLEEVE_END = 0.985
SLEEVE = [(0.79, 0.832, "kape"), (0.862, 0.945, "leve")]
PANEL_W, PANEL_Z = 0.27, (1.168, 1.338)          # rinnuksen kuvio (vakiomiehen mitoissa)
PANEL_B = (1.122, 1.150)                         # kapea nauha sen alla


def nuttu_torso(C, waist_r):
    """Nutun runko ja hihat vartalon pinnasta. Kirjonnan rajat leikataan verkkoon (bisect), joten kuvio on osa
    kangasta: ei erillistä kerrosta, joka voisi puhjeta läpi asennoissa."""
    L = C.L
    names = [g.name for g in C.body.vertex_groups]
    bm = bmesh.new()
    bm.from_mesh(C.body.data)
    bm.verts.ensure_lookup_table()
    dl = bm.verts.layers.deform.verify()
    orig = bm.verts.layers.int.new("orig")
    for v in bm.verts:
        v[orig] = v.index
    def sel(i, c):
        if C.arm_frac[i] > 0.5:
            return C.arm_t(c) < 1.06
        if c.z > 1.465 or c.z < 0.93 or C.leg_frac[i] > 0.75:
            return False
        return C.w[i].get("head", 0) < 0.3
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not sel(v.index, C.co[v.index])], context='VERTS')
    for _ in range(9):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for v in bm.verts:
        c, i = C.co[v[orig]], v[orig]
        if C.arm_frac[i] > 0.5:
            t = C.arm_t(c)
            out = 0.5 + 0.5 * v.normal.x * (1 if c.x > 0 else -1)           # hiha väljenee kämmenselän puolelle, ei syliin
            infl = 0.013 + (0.003 + 0.028 * out) * smoothstep(0.3, 0.95, t)
        else:
            infl = 0.018 + 0.018 * smoothstep(1.28, 1.08, c.z) - 0.018 * smoothstep(1.06, 1.0, c.z)
            infl -= 0.008 * smoothstep(1.38, 1.44, c.z)
        v.co += v.normal * infl
    for v in bm.verts:                          # runko pussittaa vyön päälle: säde vähintään helman yläreunan verran
        if C.arm_frac[v[orig]] < 0.3 and v.co.z < 1.16 and abs(v.co.x) < 0.24:
            d = V((v.co.x, v.co.y - 0.02, 0))
            k = smoothstep(1.15, 1.05, v.co.z)
            want = waist_r(math.atan2(d.x, -d.y)) + 0.018 * smoothstep(1.018, 1.05, v.co.z) - 0.004
            r = d.length + max(0.0, want - d.length) * k
            v.co.x, v.co.y = d.x / d.length * r, 0.02 + d.y / d.length * r
    is_arm = lambda f: abs(f.calc_center_median().x) > 0.2 and C.arm_t(f.calc_center_median()) > 0.5
    def cut(pred, co, no, clear=False):
        fs = [f for f in bm.faces if pred(f)]
        geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=co, plane_no=no, clear_outer=clear)
    ax = {}
    for s in (1, -1):
        sh, wr = V((L["shoulder"].x * s, L["shoulder"].y, L["shoulder"].z)), V((L["wrist"].x * s, L["wrist"].y, L["wrist"].z))
        a = wr - sh
        ax[s] = (sh, a)
        side = lambda f, s=s: f.calc_center_median().x * s > 0 and is_arm(f)
        cut(side, sh + a * SLEEVE_END, a.normalized(), True)
        for t0, t1, _ in SLEEVE:
            cut(side, sh + a * t0, a.normalized())
            cut(side, sh + a * t1, a.normalized())
    neck_co, neck_no = V((0, -0.06, 1.408)), V((0, -0.42, 1)).normalized()
    cut(lambda f: abs(f.calc_center_median().x) < 0.14 and f.calc_center_median().z > 1.34, neck_co, neck_no, True)
    cut(lambda f: not is_arm(f) and f.calc_center_median().z < 1.1 and abs(f.calc_center_median().x) < 0.24, V((0, 0, WAIST - 0.02)), V((0, 0, -1)), True)
    front = lambda f: f.normal.y < -0.15 and abs(f.calc_center_median().x) < 0.2 and 1.06 < f.calc_center_median().z < 1.40
    bm.normal_update()
    for z in PANEL_Z + PANEL_B:
        cut(front, V((0, 0, z)), V((0, 0, 1)))
    # kuvion leveys mitataan kankaan pintaa pitkin
    bvh = BVHTree.FromBMesh(bm)
    xs, arc, prev = [], [], None
    for k in range(61):
        x = k * 0.003
        h = bvh.ray_cast(V((x, -0.6, 1.25)), V((0, 1, 0)))[0]
        arc.append(0.0 if prev is None else arc[-1] + (h - prev).length)
        xs.append(x)
        prev = h
    s_of = lambda x: math.copysign(float(np.interp(abs(x), xs, arc)), x)
    xw = float(np.interp(PANEL_W / 2, arc, xs))
    for s in (1, -1):
        cut(front, V((xw * s, 0, 0)), V((1, 0, 0)))
    bm.normal_update()
    p, idx = Part(), {}
    for v in bm.verts:
        w = {names[g]: x for g, x in v[dl].items() if x > 0.005}
        for g in [g for g in w if g.startswith(("hand_", "finger"))]:      # hihansuu on väljä: seuraa kyynärvartta, ei kättä
            w["forearm_" + g[-1]] = w.get("forearm_" + g[-1], 0) + w.pop(g)
        for sd in "LR":                          # kyynärtaive laajalle alueelle, ettei hiha taitu teräväksi
            ua, fa = w.get("upper_arm_" + sd, 0), w.get("forearm_" + sd, 0)
            t, te = C.arm_t(v.co), C.arm_t(L["elbow"])
            if fa > 0 or (ua > 0.5 and t > te - 0.16):
                k = smoothstep(te - 0.15, te + 0.15, t)
                w["upper_arm_" + sd], w["forearm_" + sd] = (ua + fa) * (1 - k), (ua + fa) * k
        k = smoothstep(1.12, 1.03, v.co.z) if abs(v.co.x) < 0.24 and sum(x for g, x in w.items() if g.rsplit("_", 1)[0] in ARM) < 0.3 else 0.0
        if k:                                    # vyötärö liikkuu vyön mukana, ei reisien
            t = sum(w.values())
            w = {g: x / t * (1 - k) for g, x in w.items()}
            w["hips"], w["spine"] = w.get("hips", 0) + 0.75 * k, w.get("spine", 0) + 0.25 * k
        idx[v] = p.v(v.co, w)
    for f in bm.faces:
        pts, c = [v.co for v in f.verts], f.calc_center_median()
        ids = [idx[v] for v in f.verts]
        mat, uv = "nuttu", None
        if is_arm(f):
            s = 1 if c.x > 0 else -1
            sh, a = ax[s]
            t = (c - sh).dot(a) / a.length_squared
            for t0, t1, key in SLEEVE:
                if t0 < t < t1:
                    n = a.normalized()
                    e1 = (V((0, -1, 0)) - n * n.dot(V((0, -1, 0)))).normalized()
                    e2 = n.cross(e1)
                    key_c = (s, t0)
                    if key_c not in ax:
                        ring = [q.co for q in bm.verts if abs((q.co - sh).dot(n) - t0 * a.length) < 1e-4 and q.co.x * s > 0.2]
                        ax[key_c] = sum(ring, V()) / len(ring)
                    ctr = ax[key_c]
                    ang = [math.atan2((q - ctr).dot(e2), (q - ctr).dot(e1)) / (2 * math.pi) for q in pts]
                    if max(ang) - min(ang) > 0.5:
                        ang = [g + 1 if g < 0 else g for g in ang]
                    reps = 3 if key == "leve" else 5
                    mat, uv = "kirj", [band_uv(key, g * reps, 1 - ((q - sh).dot(a) / a.length_squared - t0) / (t1 - t0)) for g, q in zip(ang, pts)]
        elif front(f) and abs(c.x) < xw:
            if PANEL_Z[0] < c.z < PANEL_Z[1]:
                mat, uv = "kirj", [band_uv("panel", s_of(q.x) / PANEL_W + 0.5, (q.z - PANEL_Z[0]) / (PANEL_Z[1] - PANEL_Z[0])) for q in pts]
            elif PANEL_B[0] < c.z < PANEL_B[1]:
                mat, uv = "kirj", [band_uv("kape", (s_of(q.x) / PANEL_W + 0.5) * 3, (q.z - PANEL_B[0]) / (PANEL_B[1] - PANEL_B[0])) for q in pts]
        if uv is None:
            uv = cyl_uvs(pts, C.seg_frame(p.w[ids[0]], c), CLOTH_T)
        p.f(ids, mat, uv)
    bm.free()
    return p


HEM = (0.315, 0.27)
HEM_Z = 0.340                            # seisoessa polven alle; istuessa helma laskeutuu polvien yli
SK_N = 72
_B = {"kape": (0.441, 0.467), "leve": (0.377, 0.422)}
SK_ZS = [WAIST + 0.012, 0.985] + [0.96 - 0.0246 * i for i in range(20)] + [0.467, 0.441, 0.422, 0.3995, 0.377, 0.3585, HEM_Z]
SK_BANDS = {22: "kape", 24: "leve", 25: "leve"}       # rivi j (zs[j] -> zs[j+1]) -> kuvio


def nuttu_skirt(C):
    """Helma: tasavälinen ruudukko (rivit x SK_N), jossa kirjontanauhat ovat omia rivejään. Painot siirtyvät
    lantiolta reisille, joten helma seuraa jalkoja; istuva muoto tulee muotoavaimesta."""
    ax, ref = V((0, 0, 1)), V((0, -1, 0))
    keep = lambda i, c: abs(c.x) < 0.24 and C.arm_frac[i] < 0.3
    n = SK_N
    rad0, e1, e2 = ring_profile(C, V((0, 0.02, WAIST)), ax, ref, 36, keep=keep)
    p, rings, prev = Part(), [], None
    for z in SK_ZS:
        s = min(1.0, max(0.0, (WAIST - z) / (WAIST - HEM_Z)))
        body, _, _ = ring_profile(C, V((0, 0.02, z)), ax, ref, 36, slab=0.03, keep=keep)
        ring, cur = [], []
        for k in range(n):
            a = k / n * 2 * math.pi + math.pi             # tekstuurisauma takana istuimen alla
            r_h = 1.0 / math.sqrt((math.cos(a) / HEM[1]) ** 2 + (math.sin(a) / HEM[0]) ** 2)
            r = (_interp(rad0, a) + 0.016) * (1 - s ** 0.8) + r_h * s ** 0.8
            if z > 0.76:
                r = max(r, _interp(body, a) + 0.016 + 0.012 * smoothstep(0.0, 0.15, s))
            if prev:
                r = max(r, prev[k] - 0.002)
            cur.append(r)
            r *= 1 + (0.048 * math.sin(a * 9 + 0.6) + 0.018 * math.sin(a * 16 + 2)) * smoothstep(0.05, 1.0, s)
            pt = V((0, 0.02, z)) + (e1 * math.cos(a) + e2 * math.sin(a)) * r
            g = smoothstep(WAIST - 0.03, WAIST - 0.24, z)
            left = smoothstep(-0.10, 0.10, pt.x)
            sp = 0.25 * smoothstep(WAIST - 0.06, WAIST - 0.015, z)
            ring.append(p.v(pt, {"hips": max(0.0, 1 - g) * (1 - sp), "spine": max(0.0, 1 - g) * sp, "thigh_L": g * left, "thigh_R": g * (1 - left)}))
        prev = cur
        rings.append(ring)
    circ = 1.70
    for j in range(len(SK_ZS) - 1):
        za, zb = SK_ZS[j], SK_ZS[j + 1]
        key = SK_BANDS.get(j)
        for k in range(n):
            k2 = (k + 1) % n
            q = [rings[j][k], rings[j][k2], rings[j + 1][k2], rings[j + 1][k]]
            if key:
                z0, z1 = _B[key]
                reps = 15 if key == "leve" else 21
                t = lambda z: (z - z0) / (z1 - z0)
                u0, u1 = k / n * reps, (k + 1) / n * reps
                p.f(q, "kirj", [band_uv(key, u0, t(za)), band_uv(key, u1, t(za)), band_uv(key, u1, t(zb)), band_uv(key, u0, t(zb))])
            else:
                u0, u1 = k / n * circ / CLOTH_T, (k + 1) / n * circ / CLOTH_T
                p.f(q, "nuttu", [(u0, za / CLOTH_T), (u1, za / CLOTH_T), (u1, zb / CLOTH_T), (u0, zb / CLOTH_T)])
    return p


def runo_belt(C, under):
    """Kapea nahkavyö nutun päällä, pronssinen rengassolki edessä."""
    z, width = WAIST, 0.036
    pts = [c for p in under for c, w in zip(p.co, p.w) if abs(c.z - z) < 0.016 and abs(c.x) < 0.23 and sum(v for k, v in w.items() if k.rsplit("_", 1)[0] in ARM) < 0.4]
    n, prof = 40, None
    prof, e1, e2 = [0.0] * n, V((0, -1, 0)), V((1, 0, 0))
    for c in pts:
        d = c - V((0, 0.02, z))
        k = int(((math.atan2(d.x, -d.y) + 2 * math.pi) % (2 * math.pi)) / (2 * math.pi) * n) % n
        prof[k] = max(prof[k], math.hypot(d.x, d.y))
    prof = [prof[k] or max(prof[k - 1], prof[(k + 1) % n]) for k in range(n)]
    prof = [(prof[k - 1] + 2 * prof[k] + prof[(k + 1) % n]) / 4 for k in range(n)]
    p, rings = Part(), []
    for dz, ex in ((-width / 2, -0.012), (-width / 2, 0.005), (width / 2, 0.005), (width / 2, -0.012)):
        ring = []
        for k in range(n):
            a = (k + 0.5) / n * 2 * math.pi
            pt = V((0, 0.02, z + dz)) + (e1 * math.cos(a) + e2 * math.sin(a)) * (prof[k] + ex)
            ring.append(p.v(pt, {"hips": 0.75, "spine": 0.25}))
        rings.append(ring)
    col = (0.62, 0.45, 0.33)
    for j in range(3):
        for k in range(n):
            k2 = (k + 1) % n
            p.f([rings[j][k], rings[j][k2], rings[j + 1][k2], rings[j + 1][k]], "leather",
                [(k / n * 5, j / 3), ((k + 1) / n * 5, j / 3), ((k + 1) / n * 5, (j + 1) / 3), (k / n * 5, (j + 1) / 3)], col if j == 1 else tuple(x * 0.7 for x in col), j == 1)
    y = 0.02 - prof[0] - 0.009
    w = {"hips": 0.75, "spine": 0.25}
    ring = [V((math.cos(i / 14 * 2 * math.pi) * 0.024, y, z + math.sin(i / 14 * 2 * math.pi) * 0.024)) for i in range(15)]
    b = (0.62, 0.42, 0.14)
    return [p, tube_part(ring, [0.0042] * 15, 6, "metal", w, b, cap=False),
            tube_part([V((-0.026, y - 0.004, z)), V((0.022, y - 0.004, z))], [0.0028] * 2, 5, "metal", w, b)]


def collar_roll(C, torso):
    """Kaula-aukon päärme: punaisella langalla huoliteltu reuna nutun avoimen yläreunan päällä."""
    used = {}
    for idx, *_ in torso.faces:
        for a, b in zip(idx, idx[1:] + idx[:1]):
            used[(a, b)] = 1
    ids = {i for a, b in used if (b, a) not in used for i in (a, b) if abs(torso.co[i].x) < 0.14 and torso.co[i].z > 1.34}
    ctr = sum((torso.co[i] for i in ids), V()) / len(ids)
    ring = sorted(ids, key=lambda i: math.atan2(torso.co[i].x - ctr.x, -(torso.co[i].y - ctr.y)))
    pts = [torso.co[i] for i in ring]
    n = len(pts)
    pts = [(pts[i - 1] + pts[i] * 2 + pts[(i + 1) % n]) / 4 for i in range(n)][::2]
    ws = [torso.w[i] for i in ring][::2]
    p = tube_part(pts + [pts[0]], [0.0062] * (len(pts) + 1), 6, "plain", {}, (0.42, 0.016, 0.012), cap=False)
    for i in range(len(pts) + 1):
        for k in range(6):
            p.w[i * 6 + k] = dict(ws[i % len(ws)])
    return p


# ---------- kasvot, parta ja hiukset ----------
FACE_UV = (0.11, 1.45, 0.25)            # kasvotekstuurin puolileveys, alareuna z ja korkeus (vakiomiehen mitoissa)


def _curve_d(X, Z, pts):
    d = np.full(X.shape, 9.0, dtype=np.float32)
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        dx, dz = x1 - x0, z1 - z0
        t = np.clip(((X - x0) * dx + (Z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
        d = np.minimum(d, np.hypot(X - x0 - t * dx, Z - z0 - t * dz) + 0.0006 * np.abs(t - 0.5))
    return d


def face_px(n=512):
    """Vanhan miehen iho: otsarypyt, kulmien välin poimut, naurunrypyt ja silmäpussit (väri ja normaalikartta)."""
    hw, z0, hz = FACE_UV
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    X, Z = (xx / n * 2 - 1) * hw, z0 + yy / n * hz
    A = np.abs(X)
    h = np.zeros((n, n), dtype=np.float32)
    def groove(pts, depth, width):
        nonlocal h
        d = _curve_d(A, Z, pts)
        h -= depth * np.exp(-(d / width) ** 2)
        h += 0.35 * depth * np.exp(-((d - width * 2) / (width * 1.2)) ** 2)
    for z, w, k in ((1.618, .040, .8), (1.628, .046, 1.0), (1.639, .042, .8), (1.650, .030, .5)):
        groove([(0, z - 0.0015), (w * 0.35, z + 0.001), (w * 0.7, z + 0.0005), (w, z - 0.004)], k, 0.0011)
    groove([(0.0045, 1.588), (0.0055, 1.598), (0.0048, 1.608)], 0.9, 0.0011)
    for dz, l in ((0.006, 0.010), (0.0005, 0.013), (-0.006, 0.011)):
        groove([(0.056, 1.573 + dz * 0.5), (0.056 + l, 1.574 + dz * 1.9)], 0.7, 0.0010)
    groove([(0.020, 1.5625), (0.030, 1.5575), (0.042, 1.5590), (0.050, 1.565)], 0.8, 0.0014)
    groove([(0.022, 1.5560), (0.034, 1.5500), (0.047, 1.5535)], 0.45, 0.0016)
    groove([(0.0185, 1.537), (0.027, 1.524), (0.035, 1.508), (0.039, 1.495)], 1.1, 0.0018)
    rs = np.random.RandomState(3)
    def noise(m):
        g = rs.uniform(-1, 1, (m + 1, m + 1))
        i = np.linspace(0, m, n, endpoint=False)
        k = i.astype(int)
        t = (i - k) ** 2 * (3 - 2 * (i - k))
        gx = g[:, k] * (1 - t) + g[:, k + 1] * t
        return (gx[k] * (1 - t)[:, None] + gx[k + 1] * t[:, None]).astype(np.float32)
    col = np.ones((n, n, 3), dtype=np.float32) * 0.93
    col *= (1 + 0.035 * noise(14) + 0.02 * noise(60))[..., None]
    dark = np.clip(-h, 0, 1)[..., None]
    col *= 1 - dark * np.array([0.15, 0.22, 0.24], dtype=np.float32)
    blush = np.exp(-((A - 0.043) / 0.02) ** 2 - ((Z - 1.540) / 0.016) ** 2) + 0.9 * np.exp(-(A / 0.014) ** 2 - ((Z - 1.541) / 0.012) ** 2)
    sock = np.exp(-((A - 0.033) / 0.018) ** 2 - ((Z - 1.566) / 0.011) ** 2)
    col *= 1 - blush[..., None] * np.array([0.0, 0.13, 0.12], dtype=np.float32) - sock[..., None] * np.array([0.13, 0.16, 0.13], dtype=np.float32)
    gy, gx = np.gradient(h)
    nr = np.stack([-gx * 1.5, -gy * 1.5, np.ones_like(h)], axis=-1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.clip(col, 0, 1), nr * 0.5 + 0.5


def hair_px(n=256):
    """Hiuskuidut pystysuunnassa; toistuu vaakasuunnassa."""
    rs = np.random.RandomState(8)
    x = np.arange(n)
    k = np.zeros(n)
    for f, a in ((5, .10), (11, .12), (23, .16), (41, .18), (67, .16)):
        k += a * np.sin(2 * np.pi * (f * x / n + rs.rand()))
    k += rs.uniform(-0.28, 0.28, n)
    y = np.arange(n)[:, None] / n
    sh = np.stack([np.interp((x + 5 * np.sin(2 * np.pi * yy)) % n, x, k, period=n) for yy in y[:, 0]])
    v = 0.80 + 0.28 * sh
    gx = np.gradient(sh, axis=1)
    nr = np.stack([-gx * 1.6, np.zeros_like(gx), np.ones_like(gx)], axis=-1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.repeat(np.clip(v, 0.2, 1)[..., None], 3, -1).astype(np.float32), (nr * 0.5 + 0.5).astype(np.float32)


def wrap_px(n=256, turns=4):
    """Säärikääre: vino villanauha, jonka jokainen kierros limittyy edellisen päälle."""
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    t = (yy / n * turns + xx / n) % 1.0
    h = np.where(t < 0.10, t / 0.10, 1.0) * 1.2
    tw = 0.94 + 0.06 * np.sin((xx + yy * 2) * 2 * np.pi * 32 / n)
    v = (0.60 + 0.40 * np.clip(t / 0.16, 0, 1) ** 0.6) * tw
    gy, gx = np.gradient(h)
    nr = np.stack([-np.clip(gx, -0.3, 0.3) * 2, -np.clip(gy, -0.3, 0.3) * 2, np.ones_like(h)], axis=-1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.repeat(np.clip(v, 0, 1)[..., None], 3, -1), nr * 0.5 + 0.5


def alder_px(w=256, h=512):
    """Yhdestä puusta veistetty leppä: syyt kuvan pystysuunnassa, muutama soikea kuvio, ei saumoja."""
    rs = np.random.RandomState(12)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx / w, yy / h
    warp = 0.035 * np.sin(2 * np.pi * (y + 0.2)) + 0.018 * np.sin(2 * np.pi * (2 * y + x))
    r = (x - 0.5 + warp) * (1 + 0.25 * np.cos(2 * np.pi * y))
    rings = 0.5 + 0.5 * np.sin(2 * np.pi * (9 * np.abs(r) ** 0.8 * 2))
    fib = np.interp(((x + warp * 0.5) * w) % w, np.arange(w), rs.uniform(-1, 1, w), period=w)
    v = 0.84 + 0.11 * rings ** 2 + 0.035 * fib
    col = np.clip(v[..., None] * np.array([0.93, 0.83, 0.70], dtype=np.float32) ** (1.6 - 0.8 * rings[..., None]), 0, 1)
    gx = np.gradient(v, axis=1)
    nr = np.stack([-gx * 2.0, np.zeros_like(gx), np.ones_like(gx)], axis=-1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return col.astype(np.float32), (nr * 0.5 + 0.5).astype(np.float32)


def lock(p, path, r0, col, wfn, flat=0.55, sides=3, shade=0.3, outfn=None, blunt=0.35):
    """Suortuva: kupera, kärkeen kapeneva nauha (avoin takaa) polkua pitkin; tyvi tummempi, kuidut tekstuurista."""
    n = len(path)
    rings = []
    u0 = (path[0].x * 37.7 + path[-1].x * 91.3) % 1.0
    du = min(0.6, r0 / 0.012 * 0.26)
    for i, c in enumerate(path):
        s = i / (n - 1)
        d = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        out = outfn(c) if outfn else V((c.x, c.y + 0.03, 0))
        out = (out - d * out.dot(d)).normalized()
        sd = d.cross(out)
        r = r0 * (blunt + (1 - blunt) * math.sin(min(1.0, s * 2.5) * math.pi / 2)) * (1 - 0.94 * max(0.0, (s - 0.35) / 0.65) ** 1.8)
        rings.append([p.v(c + (sd * math.cos(math.pi * k / sides) + out * (math.sin(math.pi * k / sides) * flat)) * r, wfn(c)) for k in range(sides + 1)])
    ln = [0.0]
    for a, b in zip(path, path[1:]):
        ln.append(ln[-1] + (b - a).length / 0.12)
    for i in range(n - 1):
        g = (1 - shade) + shade * min(1.0, (i + 0.5) / (n - 1) * 1.8)
        for k in range(sides):
            p.f([rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1]], "hius",
                [(u0 + du * k / sides, ln[i]), (u0 + du * k / sides, ln[i + 1]), (u0 + du * (k + 1) / sides, ln[i + 1]), (u0 + du * (k + 1) / sides, ln[i])], tuple(x * g for x in col))


def tint(rng, base, white=0.0):
    k = rng.uniform(0.80, 1.10)
    return tuple(min(1.0, (x + (0.72 - x) * white) * k) for x in base)


BEARD_BOT = 1.325


def beard_surface(u, s):
    """Leveän parran pinta: u -1..1 korvasta korvaan, s 0 (leukaluu) .. 1 (alareuna)."""
    au = abs(u)
    top = V((0.077 * math.sin(u * 1.45) / math.sin(1.45), -0.131 + 0.100 * au ** 2.1, 1.485 + 0.062 * au ** 1.9))
    w = 0.118 * (1 - 0.10 * s)                                    # leveys alhaalla
    bot = V((w * math.sin(u * 1.3) / math.sin(1.3), -0.172 + 0.072 * au ** 2, BEARD_BOT + 0.070 * au ** 2.2))
    c = top.lerp(bot, s)
    c.y -= 0.030 * math.sin(math.pi * min(1.0, s * 1.15)) * (1 - 0.45 * au)
    c.x *= 1 + 0.10 * math.sin(math.pi * s)
    return c


def beard_w(c):
    h = 0.55 + 0.45 * smoothstep(1.33, 1.45, c.z)
    return {"head": h, "chest": 1 - h}


def wide_beard(C):
    rng = random.Random(17)
    p = Part()
    cols, rows = 14, 6                                             # tiivis pohja, jottei iho näy suortuvien välistä
    grid = []
    for side in (0, 1):
        g = []
        for j in range(rows + 1):
            s = j / rows * 0.90
            row = []
            for k in range(cols + 1):
                c = beard_surface(-1 + 2 * k / cols, s)
                row.append(p.v(c + V((0, 0.006 if side == 0 else 0.045 * math.sin(math.pi * min(0.97, 0.15 + s * 0.8)), 0)), beard_w(c)))
            g.append(row)
        grid.append(g)
    dk = tuple(x * 0.66 for x in HAIR)
    for side, g in enumerate(grid):
        for j in range(rows):
            for k in range(cols):
                q = [(j, k), (j, k + 1), (j + 1, k + 1), (j + 1, k)]
                p.f([g[a][b] for a, b in (q if side == 0 else q[::-1])], "hius", [(b * 0.3, a * 0.25) for a, b in (q if side == 0 else q[::-1])], dk)
    for k in range(cols):
        p.f([grid[0][rows][k], grid[0][rows][k + 1], grid[1][rows][k + 1], grid[1][rows][k]], "hius", None, dk)
    for layer, (n, s0, s1, r) in enumerate(((19, 0.34, 1.08, 0.0150), (19, 0.14, 0.98, 0.0150), (19, -0.02, 0.80, 0.0135), (14, -0.03, 0.50, 0.0115))):
        for i in range(n):
            u = -0.98 + 1.96 * (i + 0.5 * (layer % 2) + rng.uniform(-0.25, 0.25)) / (n - 0.5)
            u = max(-0.98, min(0.98, u))
            drift, ph, amp = rng.uniform(-0.07, 0.07) + u * 0.04, rng.uniform(0, 6.28), rng.uniform(0.001, 0.0035)
            end = s1 + rng.uniform(-0.14, 0.06)
            path = []
            for q in range(6):
                t = q / 5
                c = beard_surface(max(-1, min(1, u + drift * t)), s0 + (end - s0) * t)
                path.append(c + V((amp * math.sin(ph + t * 4.5), 0.001 - 0.0028 * layer + 0.002 * math.sin(ph * 2 + t * 4), 0)))
            white = 0.6 * smoothstep(0.6, 0.0, abs(u)) * rng.uniform(0.3, 1.0)      # leuan harmaa juova
            lock(p, path, r * rng.uniform(0.85, 1.25), tint(rng, HAIR, white), beard_w, flat=0.5)
    # viikset: nenän alta suupielien yli partaan
    for s in (1, -1):
        for i in range(6):
            o = i * 0.0030
            path = [V((s * -0.002, -0.1480, 1.5150 - o)), V((s * 0.016, -0.1490, 1.513 - o * 1.2)), V((s * 0.031, -0.1415, 1.502 - o * 1.5)),
                    V((s * 0.044, -0.1350, 1.483 - o * 1.5)), V((s * (0.052 + o * 0.6), -0.1420, 1.458 - o * 1.2))]
            lock(p, [c + V((0, -0.0015 * (i % 2), 0)) for c in path], 0.0075, tint(rng, HAIR, 0.45 * rng.random()), lambda c: {"head": 1.0}, flat=0.6, shade=0.15, blunt=0.55)
    return p


HC = V((0, -0.02, 1.585))               # pään keskipiste hiusten suunnille
_HL = ([0, 22, 42, 62, 80, 98, 125, 180], [47, 52, 58, 42, 18, 12, 0, -30])       # hiusraja: suunta edestä (ast) -> korkeuskulma


def above_hairline(c, m=0.0):
    d = c - HC
    az = math.degrees(math.atan2(abs(d.x), -d.y))
    return math.degrees(math.atan2(d.z, math.hypot(d.x, d.y))) > np.interp(az, *_HL) + m


def runo_hair(C, head):
    """Korkea otsa ja ohimolahdet, taakse kammattu puolipitkä tukka hartioille."""
    rng = random.Random(23)
    hb = BVHTree.FromPolygons([tuple(c) for c in head.co], [f[0] for f in head.faces])
    ear = lambda c: abs(c.x) > 0.077 and 1.505 < c.z < 1.595 and -0.08 < c.y < 0.0
    dk = tuple(x * 0.72 for x in HAIR)
    cap = shell(C, lambda i, c: c.z > 1.455 and C.arm_frac[i] < 0.2 and not ear(c) and above_hairline(c, 3), lambda c: 0.006, "hius", tile=0.25, smooth=2, col=dk)
    p = Part()
    dirv = lambda az, el: V((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))      # az 0 = edessä
    def surf(d, off):
        h = hb.ray_cast(HC, d, 0.4)
        return HC + d * ((h[3] if h[0] is not None else 0.1) + off)
    hw = lambda c: {"head": 1.0} if c.z > 1.49 else {"head": 0.6, "neck": 0.15, "chest": 0.25}
    for layer, (n, off) in enumerate(((46, 0.008), (40, 0.0145))):
        for i in range(n):
            q = -1 + 2 * (i + rng.uniform(-0.3, 0.3) + 0.5 * layer) / (n - 1)
            q = max(-1, min(1, q))
            fr = abs(q)
            az0 = math.copysign(math.radians(108) * fr, q)
            el0 = math.radians(float(np.interp(math.degrees(abs(az0)), *_HL)) + 2 + (0 if layer == 0 else rng.uniform(4, 30) * (1 - 0.6 * fr)))
            d0 = dirv(az0, el0)
            az1 = math.copysign(math.pi - math.radians(88) * (fr ** 0.9), q)
            d1 = dirv(az1 if fr > 0.02 else math.pi, math.radians(-8))
            path = [surf(d0.slerp(d1, t), off * min(1.0, 0.35 + t * 3)) for t in (0, 0.14, 0.3, 0.48, 0.66, 0.84, 1.0)]
            last = path[-1]
            r_end = math.hypot(last.x, last.y + 0.02)
            d = V((last.x, last.y + 0.02, 0)).normalized()
            bot = 1.402 + 0.035 * fr ** 2 + rng.uniform(-0.012, 0.03)
            wob = rng.uniform(-0.004, 0.005)
            for t in (0.5, 1.0):
                path.append(V((0, -0.02, last.z + (bot - last.z) * t)) + d * (max(r_end, 0.094) + 0.010 * t * t + wob))
            lock(p, path, 0.0150 * rng.uniform(0.85, 1.25), tint(rng, HAIR, 0.5 * fr * rng.random() + 0.15 * rng.random()), hw, flat=0.36, outfn=lambda c: c - HC, shade=0.12, blunt=0.6)
    # alusverho: peittää niskan suortuvien välissä
    cols, rows, grid = 18, 4, []
    for j in range(rows + 1):
        z = 1.535 + (1.42 - 1.535) * j / rows
        grid.append([p.v(V((0, -0.02, z)) + V((math.sin(a) * 0.076, math.cos(a) * (0.083 + 0.004 * j / rows), 0)), hw(V((0, 0, z)))) for a in (math.radians(-84 + 168 * k / cols) for k in range(cols + 1))])
    for j in range(rows):
        for k in range(cols):
            p.f([grid[j][k], grid[j][k + 1], grid[j + 1][k + 1], grid[j + 1][k]], "hius", [(k * .25, j * .3), (k * .25 + .25, j * .3), (k * .25 + .25, j * .3 + .3), (k * .25, j * .3 + .3)], dk)
    # tuuheat kulmakarvat
    for s in (1, -1):
        for i in range(8):
            x, path = 0.012 + i * 0.0056, []
            z = 1.5925 + 0.0065 * math.sin(i / 7 * math.pi * 0.9)
            for q in range(4):
                h = hb.ray_cast(V((s * (x + q * 0.005), -0.4, z + 0.0035 * math.sin(q * 0.9) - 0.0022 * q * (i / 7))), V((0, 1, 0)))[0]
                path.append(h + V((0, -0.0012 - 0.0016 * math.sin(q), 0)))
            lock(p, path, 0.0042, tint(rng, HAIR, 0.3 * rng.random()), lambda c: {"head": 1.0}, flat=0.7, sides=2, outfn=lambda c: V((0, -1, 0.2)))
    return [cap, p]


def face_uv(head):
    """Kasvojen tasoprojektio face_px-tekstuuriin; muu iho saa tekstuurin tasaisen reunan."""
    hw, z0, hz = FACE_UV
    out = []
    for idx, mat, uvs, col, sm in head.faces:
        uv = [(min(0.99, max(0.01, (head.co[i].x / hw + 1) / 2)), min(0.99, max(0.01, (head.co[i].z - z0) / hz))) for i in idx]
        out.append((idx, "kasvo", uv, col, sm))
    head.faces = out


def prune(p, drop):
    """Poistaa tahkot, joiden kaikki verteksit täyttävät drop(co): toisen osan alle jäävä iho."""
    p.faces = [f for f in p.faces if not all(drop(p.co[i]) for i in f[0])]
    used = sorted({i for f in p.faces for i in f[0]})
    m = {o: n for n, o in enumerate(used)}
    p.co, p.w = [p.co[i] for i in used], [p.w[i] for i in used]
    p.faces = [(tuple(m[i] for i in f[0]),) + f[1:] for f in p.faces]


def runo_legs(C):
    is_leg = _is_leg(C)
    tr = shell(C, lambda i, c: is_leg(i, c) and 0.40 < c.z < 0.80, lambda c: 0.011 + 0.010 * smoothstep(0.41, 0.47, c.z) * (1 - smoothstep(0.60, 0.70, c.z)), "wool", smooth=4, col=(1.0, 0.86, 0.68))
    wr = shell(C, lambda i, c: is_leg(i, c) and 0.10 < c.z < 0.46, lambda c: 0.017, "kaare", tile=0.1, smooth=3, col=(0.62, 0.55, 0.44))
    L = C.L
    for n, (idx, mat, uvs, col, sm) in enumerate(wr.faces):
        pts = [wr.co[i] for i in idx]
        s = 1 if pts[0].x > 0 else -1
        kn, an = V((L["knee"].x * s, L["knee"].y, L["knee"].z)), V((L["ankle"].x * s, L["ankle"].y, L["ankle"].z))
        ang = []
        for q in pts:
            c = kn.lerp(an, (kn.z - q.z) / (kn.z - an.z))
            ang.append(math.atan2((q.x - c.x) * s, -(q.y - c.y)) / (2 * math.pi))
        if max(ang) - min(ang) > 0.5:
            ang = [g + 1 if g < 0 else g for g in ang]
        wr.faces[n] = (idx, mat, [(g, q.z / 0.145) for g, q in zip(ang, pts)], col, sm)
    # kenkä: jalan kuori + kuperaksi täytetty kärki sulautetaan vokseliverkoksi ja silotetaan (ei varpaita)
    raw = shell(C, lambda i, c: is_leg(i, c) and c.z < 0.19, lambda c: 0.013 + 0.014 * smoothstep(0.07, 0.13, c.z), "leather", smooth=4)
    shoe = Part()
    for s in (1, -1):
        fwd, o = V((0.052 * s, -0.184, 0)).normalized(), V((L["ankle"].x * s, L["ankle"].y, 0))
        bm = bmesh.new()
        m = {i: bm.verts.new(c) for i, c in enumerate(raw.co) if c.x * s > 0}
        for idx, *_ in raw.faces:
            if idx[0] in m:
                bm.faces.new([m[i] for i in idx])
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
        toe = [bm.verts.new(v.co) for v in list(bm.verts) if (v.co - o).dot(fwd) > 0.07]
        h = bmesh.ops.convex_hull(bm, input=toe)
        bmesh.ops.delete(bm, geom=[v for v in h["geom_interior"] if isinstance(v, bmesh.types.BMVert)], context='VERTS')
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new("_shoe")
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new("_shoe", me)
        bpy.context.scene.collection.objects.link(ob)
        md = ob.modifiers.new("r", 'REMESH')
        md.mode, md.voxel_size = 'VOXEL', 0.005
        sm = ob.modifiers.new("s", 'SMOOTH')
        sm.factor, sm.iterations = 0.5, 14
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        bm = bmesh.new()
        bm.from_mesh(ev.to_mesh())
        ev.to_mesh_clear()
        bpy.data.objects.remove(ob, do_unlink=True)
        bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), dist=1e-5, plane_co=(0, 0, 0.145), plane_no=(0, 0, 1), clear_outer=True)
        m = {v: shoe.v(v.co, {}) for v in bm.verts}
        for fc in bm.faces:
            shoe.f([m[v] for v in fc.verts], "leather")
        bm.free()
    for c in shoe.co:
        c.z = max(c.z, 0.0)
    parts = [decimate_runo(C, shoe, 1500 / max(1, sum(len(q[0]) - 2 for q in shoe.faces)))]
    for s in (1, -1):                        # varren suun nauha
        ring = [i for i, c in enumerate(shoe.co) if c.x * s > 0 and 0.128 < c.z < 0.150]
        ctr = sum((shoe.co[i] for i in ring), V()) / len(ring)
        n, rad = 16, [0.0] * 16
        for i in ring:
            d = shoe.co[i] - ctr
            k = int((math.atan2(d.x, -d.y) / (2 * math.pi) % 1.0) * n) % n
            rad[k] = max(rad[k], math.hypot(d.x, d.y))
        rad = [r or max(rad[k - 1], rad[(k + 1) % n]) for k, r in enumerate(rad)]
        pts = [ctr + V((math.sin((k + .5) / n * 2 * math.pi), -math.cos((k + .5) / n * 2 * math.pi), 0)) * (rad[k % n] + 0.001) for k in range(n + 1)]
        sfx = "L" if s > 0 else "R"
        parts.append(tube_part(pts, [0.006] * (n + 1), 5, "leather", {"shin_" + sfx: 0.75, "foot_" + sfx: 0.25}, (0.5, 0.38, 0.28), cap=False))
    return [tr, wr], parts


def face_out(p):
    """Kääntää osan tahkot ulospäin, jos enemmistö osoittaa sisään. Blender näyttää kaksipuolisen kankaan oikein
    kummin päin vain, mutta pelissä väärä suunta tekee pinnasta harmaan."""
    s = 0.0
    for sg in (1, -1):                        # puolet erikseen: jalat ja hihat ovat omia putkiaan
        fs = [f for f in p.faces if p.co[f[0][0]].x * sg >= 0]
        for idx, *_ in fs:
            a = [p.co[i] for i in idx]
            c = sum(a, V()) / len(a)
            near = [p.co[g[0][0]] for g in fs[:: max(1, len(fs) // 60)] if abs(p.co[g[0][0]].z - c.z) < 0.04]
            o = sum(near, V()) / len(near) if near and max(abs(q.x) for q in p.co) > 0.02 else V((0, 0, c.z))
            if abs(c.x) < 0.3 and p.co[idx[0]].z > 0.45:
                o = V((0, 0.02, c.z))
            s += (a[1] - a[0]).cross(a[2] - a[0]).dot(c - o)
    if s < 0:
        p.faces = [(f[0][::-1], f[1], f[2][::-1], f[3], f[4]) for f in p.faces]


def build_runo():
    """Kokoaa hahmon vakiomitoissa ja muuntaa sen omiin mittasuhteisiin luurangolle RIG_RUNO."""
    if COL_R in bpy.data.collections:
        for o in list(bpy.data.collections[COL_R].objects):
            bpy.data.objects.remove(o, do_unlink=True)
    C = Ctx()
    parts, RR_ = [], {}
    def add(key, ps):
        ps = ps if isinstance(ps, list) else [ps]
        if key in ("helma", "vyo", "kaulus", "kengat", "jalat", "runko"):
            for q in ps:
                face_out(q)
        RR_[key] = (sum(len(q.co) for q in parts), sum(len(q.co) for q in ps))
        parts.extend(ps)
        return ps
    sk = skin_parts(C, 0.80, HAIR, skin=SKIN, lips=(0.50, 0.29, 0.25), carve=False)
    sk[0].faces = [(i, m, u, SKIN if c == tuple(x * 0.55 for x in HAIR) else c, s) for i, m, u, c, s in sk[0].faces]   # kulmakarvat suortuvina
    ear = lambda c: abs(c.x) > 0.070 and 1.49 < c.z < 1.61 and -0.09 < c.y < 0.01
    thr = lambda c: c.z < 1.385 or (c.z < 1.468 and c.y < -0.02 and abs(c.x) < 0.07) or (c.z > 1.50 and above_hairline(c, 12) and not ear(c))      # nutun, parran ja tukan alla
    hair = runo_hair(C, sk[0])
    face_uv(sk[0])
    prune(sk[0], thr)
    prune(sk[1], lambda c: C.arm_t(c) < 0.9)
    eye_y = sum(c.y for c in sk[2].co) / len(sk[2].co)
    prune(sk[2], lambda c: c.y > eye_y - 0.001)          # silmämunan takaosa
    add("iho", sk)
    add("parta", wide_beard(C))
    add("tukka", hair)
    skirt_p = add("helma", nuttu_skirt(C))[0]
    top = [math.hypot(c.x, c.y - 0.02) for c in skirt_p.co[SK_N:2 * SK_N]]
    torso = add("runko", nuttu_torso(C, lambda a: float(np.interp(((a - math.pi) / (2 * math.pi) * SK_N) % SK_N, range(SK_N + 1), top + top[:1]))))[0]
    add("kaulus", collar_roll(C, torso))
    add("vyo", runo_belt(C, [torso, skirt_p]))
    legs, shoes = runo_legs(C)
    add("jalat", legs)
    add("kengat", shoes)
    ob, st = assemble(CHAR, parts, col_name=COL_R)
    RR.clear()
    RR.update(RR_)
    z_floor = min(v.co.z for v in ob.data.vertices)
    T, dz = reshape([ob], RUNO_SCALE, RIG_R, COL_R, z_floor, ob)
    tris = {}
    for pl in ob.data.polygons:
        for k, (a, n) in RR.items():
            if a <= pl.vertices[0] < a + n:
                tris[k] = tris.get(k, 0) + len(pl.vertices) - 2
                break
    return {"tris": st["tris"], "osat": tris, "T": T, "dz": dz, "height": round(max(v.co.z for v in ob.data.vertices) - z_floor, 3)}


def decimate_runo(C, part, ratio):
    """Kevennetty kenkäkuori (kuten char_market.decimate_part)."""
    me = bpy.data.meshes.new("_dec")
    me.from_pydata([tuple(c) for c in part.co], [], [list(f[0]) for f in part.faces])
    ob = bpy.data.objects.new("_dec", me)
    bpy.context.scene.collection.objects.link(ob)
    ob.modifiers.new("dec", 'DECIMATE').ratio = ratio
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m2, p = ev.to_mesh(), Part()
    for v in m2.vertices:
        p.v(v.co.copy(), C.near_w(v.co))
    for pl in m2.polygons:
        pts = [p.co[i] for i in pl.vertices]
        p.f(list(pl.vertices), "leather", cyl_uvs(pts, C.seg_frame(p.w[pl.vertices[0]], sum(pts, V()) / len(pts)), 0.2), (0.9, 0.78, 0.66))
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob, do_unlink=True)
    return p


# ---------- asennot ----------
SEAT = 0.38                             # istuinpinnan korkeus = lakeside.glb:n istuinhirsi
FPS = 30
TIPS = {}                               # käsi -> sormenpään paikka luun finger3 pään suhteen (mitataan verkosta)


def _turn(pb, R3):
    """Asettaa luun kierron (luurangon koordinaatit), pää pysyy paikallaan."""
    pb.matrix = Matrix.Translation(pb.head.copy()) @ R3.to_4x4()
    bpy.context.view_layer.update()


def _aim(pb, d, twist=0.0):
    """Kääntää luun suuntaan d lyhintä tietä lepoasennosta; twist = kierto luun ympäri."""
    b = pb.bone
    rest = (b.tail_local - b.head_local).normalized()
    _turn(pb, Matrix.Rotation(twist, 3, d) @ rest.rotation_difference(d).to_matrix() @ b.matrix_local.to_3x3())


def _ik(rig, up, low, target, pole):
    """Kahden luun IK: up + low niin, että low:n kärki osuu kohteeseen; nivel taipuu poleen päin."""
    a, b = rig.pose.bones[up], rig.pose.bones[low]
    A = a.head.copy()
    l1, l2 = a.bone.length, b.bone.length
    d = target - A
    L = min(d.length, (l1 + l2) * 0.999)
    d.normalize()
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    p = (pole - d * pole.dot(d)).normalized()
    J = A + d * x + p * math.sqrt(max(0.0, l1 * l1 - x * x))
    return (J - A).normalized(), (A + d * L - J).normalized()


def _pitch(rig, name, ang, yaw=0.0, roll=0.0):
    pb = rig.pose.bones[name]
    _turn(pb, Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(roll, 3, 'Y') @ Matrix.Rotation(ang, 3, 'X') @ pb.matrix.to_3x3())


def hand_frame(rest, fingers, palm):
    """Käden kierto: luun suunta (ranteesta rystysiin) fingers, kämmenen puoli palm."""
    b = rest
    a = (b.tail_local - b.head_local).normalized()
    n = PALM[b.name[-1]]
    n = (n - a * n.dot(a)).normalized()
    f = fingers.normalized()
    q = (palm - f * palm.dot(f)).normalized()
    M0 = Matrix((a, n, a.cross(n))).transposed()
    M1 = Matrix((f, q, f.cross(q))).transposed()
    return M1 @ M0.transposed() @ b.matrix_local.to_3x3()


PALM = {}


def measure_hands(rig):
    """Kämmenen normaalit lepoasennosta: nyrkkiin koukistetut sormet ovat kämmenen puolella."""
    for s in "LR":
        h, f = rig.data.bones["hand_" + s], rig.data.bones["finger2_" + s]
        a = (h.tail_local - h.head_local).normalized()
        n = f.tail_local - h.tail_local
        PALM[s] = (n - a * n.dot(a)).normalized()


def apply_pose(rig, P):
    """P: hips (y, z), pitch {luu: kulma}, jalat ja kädet. Kädet: tip = sormenpäiden paikka, fingers, palm,
    open = sormien avaus (0 nyrkki .. 1 suora), elbow = kyynärpään suunta."""
    reset_pose(rig)
    pb = rig.pose.bones
    hb = rig.data.bones["hips"]
    pb["hips"].matrix = Matrix.Translation(V((0, P["hips"][0], P["hips"][1])) + hb.head_local) @ Matrix.Rotation(P["pitch"]["hips"], 4, 'X') @ hb.matrix_local.to_3x3().to_4x4()
    bpy.context.view_layer.update()
    for n in ("spine", "chest", "neck", "head"):
        v = P["pitch"].get(n, 0.0)
        _pitch(rig, n, *(v if isinstance(v, tuple) else (v,)))
    for s, sg in (("L", 1), ("R", -1)):
        foot = rig.data.bones["foot_" + s]
        an = V((P["ankle"][0] * sg, P["ankle"][1], foot.head_local.z))
        d1, d2 = _ik(rig, "thigh_" + s, "shin_" + s, an, V((0.25 * sg, -1, 0.9)))
        _aim(pb["thigh_" + s], d1)
        _aim(pb["shin_" + s], d2)
        _turn(pb["foot_" + s], foot.matrix_local.to_3x3())
        H = P["hand_" + s]
        for i, a in enumerate((1.25, 1.5, 0.9)):
            o = H["open"][i] if isinstance(H["open"], tuple) else H["open"]
            pb[f"finger{i + 1}_{s}"].rotation_quaternion = Matrix.Rotation(a * o, 3, 'Z').to_quaternion()
        hand = pb["hand_" + s]
        R = hand_frame(hand.bone, H["fingers"], H["palm"])
        _turn(hand, R)
        tip = pb["finger3_" + s].matrix @ TIPS[s]
        wrist = V(H["tip"]) - (tip - hand.head)
        for _ in range(2):
            d1, d2 = _ik(rig, "upper_arm_" + s, "forearm_" + s, wrist, V(H["elbow"]))
            _aim(pb["upper_arm_" + s], d1)
            fb = pb["forearm_" + s]
            _aim(fb, d2)
            rel = fb.bone.matrix_local.to_3x3().transposed() @ hand.bone.matrix_local.to_3x3()          # lepoasennon ero
            q = (R @ (fb.matrix.to_3x3() @ rel).transposed()).to_quaternion()
            tw = 2 * math.atan2(V((q.x, q.y, q.z)).dot(d2), q.w)                                               # käden kierto kyynärvarren ympäri
            tw = (tw + math.pi) % (2 * math.pi) - math.pi
            _aim(fb, d2, tw * 0.55)
            _turn(hand, R)
    bpy.context.view_layer.update()


def skinned(ob, shape=None):
    """Verteksit luurangon asennossa (maailmakoordinaatit)."""
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    out = [ob.matrix_world @ v.co for v in me.vertices]
    ev.to_mesh_clear()
    return out


def measure_tips(ob, rig):
    """Sormenpäät: finger3-luun painottamien verteksien kärki luun omassa kehyksessä (keski- ja etusormi)."""
    for s in "LR":
        g = ob.vertex_groups["finger3_" + s].index
        M = rig.data.bones["finger3_" + s].matrix_local.inverted()
        pts = [M @ v.co for v in ob.data.vertices for e in v.groups if e.group == g and e.weight > 0.9]
        ymax = max(p.y for p in pts)
        top = [p for p in pts if p.y > ymax - 0.012]
        TIPS[s] = sum(top, V()) / len(top)


LEGS = {"hips": (0.0, None), "ankle": (0.172, -0.395)}


def sit_spec(lift=0.0, breath=0.0):
    """Istuu: selkä suorana, kämmenet reisien päällä lähellä polvia."""
    P = {"hips": (0.0, HIPS_DZ), "ankle": LEGS["ankle"],
         "pitch": {"hips": -0.10, "spine": 0.10 + 0.006 * breath, "chest": 0.06 - 0.012 * breath, "neck": 0.02, "head": -0.04 + 0.01 * breath}}
    for s, sg in (("L", 1), ("R", -1)):
        P["hand_" + s] = {"tip": (HAND_X * sg, HAND_Y, LAP_Z[s]), "fingers": V((-0.10 * sg, -0.90, -0.40)), "palm": V((-0.10 * sg, 0.25, -1)),
                          "open": (0.80, 0.80, 0.80), "elbow": V((0.85 * sg, 0.45, -0.30))}
    return P


def listen_spec(t=0.0):
    """Kuuntelee: kantele sylissä, kädet lepäävät kielillä (sammuttavat ne), katse edessä olevassa puhujassa."""
    P = play_spec(t, still=True)
    br = math.sin(2 * math.pi * t)
    P["pitch"].update({"spine": 0.12 + 0.006 * br, "chest": 0.08 - 0.010 * br, "neck": 0.0, "head": (-0.06 + 0.01 * br, 0.02 * math.sin(2 * math.pi * t + 1), 0.0)})
    return P


def play_spec(t=0.0, still=False):
    """Soittaa: katse kanteleessa, sormenpäät kielillä. t = leikkeen vaihe 0..1 (silmukka)."""
    w = 2 * math.pi
    br = math.sin(w * t)
    P = {"hips": (0.0, HIPS_DZ), "ankle": LEGS["ankle"],
         "pitch": {"hips": -0.10, "spine": 0.17 + 0.006 * br, "chest": 0.13 - 0.010 * br, "neck": 0.07, "head": (0.09 + 0.02 * math.sin(w * t + 1), 0.05 * math.sin(w * t), 0.0)}}
    M = KANTELE_M
    for s, sg, x, y0, ph in (("L", 1, 0.085, 0.010, 0.0), ("R", -1, -0.095, -0.004, 0.125)):
        c = (4 * t + ph * 4) % 1.0                                  # neljä näppäystä kierroksessa, kädet vuorotellen
        up = math.sin(math.pi * min(1.0, c / 0.55)) if c < 0.55 and not still else 0.0
        y = y0 + (0.0 if still else 0.012 * math.sin(w * (t + ph)))
        tip = M @ V((x, y, STRING_Z + 0.001 + 0.011 * up))
        P["hand_" + s] = {"tip": tip, "fingers": V((-0.34 * sg, -0.90, -0.10 - 0.05 * up)), "palm": V((-0.18 * sg, -0.10, -1)),
                          "open": (0.74 + 0.05 * up, 0.60 - 0.10 * up, 0.62), "elbow": V((0.85 * sg, 0.40, -0.45))}
    return P


HIPS_DZ = -0.358                        # lantion siirto seisovasta istuvaan
HAND_X, HAND_Y = 0.168, -0.435           # sormenpäät istuessa reiden päällä
LAP_Z = {"L": 0.57, "R": 0.57}          # kankaan korkeus käden kohdalla; mitataan simuloinnin jälkeen
KANTELE_M = Matrix.Identity(4)          # kanteleen paikka sylissä (maailma = luurangon koordinaatit)


# ---------- helman istuva muoto ----------
def drape_sit(ob, rig, T, dz, frames=150):
    """Simuloi nutun helman istuvaan asentoon ja palauttaa sen verteksit. Lepomitat ovat seisovasta helmasta;
    vyötärö on kiinni, istumisen alle jäävä takahelma litistetty istuinta vasten."""
    a0, n0 = RR["helma"]
    posed = skinned(ob)[a0:a0 + n0]
    rest = [ob.data.vertices[a0 + i].co.copy() for i in range(n0)]
    body = reshaped_body(T, dz, rig, "BODY_RUNO")
    bco = skinned(body)
    names = {g.index: g.name.rsplit("_", 1)[0] for g in body.vertex_groups}
    arm = [sum(e.weight for e in v.groups if names[e.group] in ARM) > 0.35 or bco[v.index].z > 0.95 for v in body.data.vertices]
    bm = bmesh.new()
    vs = [bm.verts.new(c) for c in bco]
    for pl in body.data.polygons:
        if not any(arm[i] for i in pl.vertices):
            bm.faces.new([vs[i] for i in pl.vertices])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * 0.012
    allv = skinned(ob)                                      # oikeat housut ja kääreet
    j0, jn = RR["jalat"]
    jm = {}
    for pl in ob.data.polygons:
        if j0 <= pl.vertices[0] < j0 + jn:
            for i in pl.vertices:
                if i not in jm:
                    jm[i] = bm.verts.new(allv[i])
            bm.faces.new([jm[i] for i in pl.vertices])
    bm.normal_update()
    cm = bpy.data.meshes.new("_coll")
    bm.to_mesh(cm)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    coll = bpy.data.objects.new("_coll", cm)
    box = bpy.data.objects.new("_seat", bpy.data.meshes.new("_seat"))
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0.12, SEAT / 2 - 0.01)) @ Matrix.Diagonal((1.6, 0.60, SEAT - 0.02, 1)))
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=6, use_grid_fill=True)
    bm.to_mesh(box.data)
    bm.free()
    sc = bpy.context.scene
    for o in (coll, box):
        sc.collection.objects.link(o)
        o.modifiers.new("c", 'COLLISION')
        o.collision.thickness_outer, o.collision.cloth_friction = 0.006, 12
    n, start, pin = SK_N, [], []
    for i, c in enumerate(posed):
        row, k = divmod(i, n)
        ang = k / n * 2 * math.pi + math.pi
        back = math.cos(ang) < -0.10
        c = c.copy()
        under = back and row >= 7
        if back:
            c.z = max(c.z, SEAT + 0.004)
            if under and bvh.ray_cast(c + V((0, 0, 0.001)), V((0, 0, 1)), 0.5)[0] is not None or (under and c.z < SEAT + 0.02):
                c.z = SEAT + 0.004 + 0.0004 * (row - 7)
        for _ in range(3):
            q, nn, _, d = bvh.find_nearest(c)
            if (c - q).dot(nn) < 0.006 and not under and row > 2:
                c = q + nn * 0.007
        start.append(c)
        pin.append(1.0 if row <= 2 or under and abs(c.x) < 0.25 and c.z < SEAT + 0.03 else 0.0)
    me = bpy.data.meshes.new("_cloth")
    rows = n0 // n
    me.from_pydata(start, [], [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(rows - 1) for k in range(n)])
    co = bpy.data.objects.new("_cloth", me)
    sc.collection.objects.link(co)
    co.shape_key_add(name="Basis")
    kb = co.shape_key_add(name="rest")
    for i, c in enumerate(rest):
        kb.data[i].co = c
    kb.value = 0.0
    co.active_shape_key_index = 0
    vg = co.vertex_groups.new(name="pin")
    for i, w in enumerate(pin):
        if w:
            vg.add([i], w, 'REPLACE')
    md = co.modifiers.new("cloth", 'CLOTH')
    st, cs = md.settings, md.collision_settings
    st.quality, st.mass, st.air_damping = 12, 0.35, 2.0
    st.tension_stiffness = st.compression_stiffness = 25
    st.shear_stiffness, st.bending_stiffness = 6, 0.12
    st.vertex_group_mass, st.pin_stiffness = "pin", 5.0
    st.rest_shape_key = kb
    cs.collision_quality, cs.distance_min = 5, 0.004
    cs.use_self_collision, cs.self_distance_min = True, 0.004
    sc.frame_start, sc.frame_end = 1, frames
    md.point_cache.frame_start, md.point_cache.frame_end = 1, frames
    for fr in range(1, frames + 1):
        sc.frame_set(fr)
    out = skinned(co)
    adj = [[] for _ in out]
    for e in me.edges:
        adj[e.vertices[0]].append(e.vertices[1])
        adj[e.vertices[1]].append(e.vertices[0])
    for _ in range(2):
        out = [c if pin[i] else c.lerp(sum((out[j] for j in adj[i]), V()) / len(adj[i]), 0.35) for i, c in enumerate(out)]
    lap = max(c.z for c in allv[j0:j0 + jn] if -0.36 < c.y < -0.18) + 0.010        # vatsan eteen kasautuva kangas sylin tasolle
    for i, c in enumerate(out):
        if not pin[i] and c.y < 0.02 and c.z > lap:
            c.z = lap + 0.012 * (1 - math.exp(-(c.z - lap) / 0.06))
    for _ in range(3):
        out = [c if pin[i] or c.z < lap - 0.02 or c.y < -0.30 else c.lerp(sum((out[j] for j in adj[i]), V()) / len(adj[i]), 0.5) for i, c in enumerate(out)]
    for i, c in enumerate(out):
        q, nn, _, d = bvh.find_nearest(c)
        if not pin[i] and (c - q).dot(nn) < 0.006 and d < 0.04:
            out[i] = q + nn * 0.006
    for nme in ("_cloth", "_coll", "_seat"):
        remove_obj(nme)
    sc.frame_set(1)
    return out


def store_key(ob, rig, first, target):
    """Tallentaa tavoitepaikat muotoavaimeen `istuu` luurangon nykyisessä asennossa (käänteinen painotus)."""
    if not ob.data.shape_keys:
        ob.shape_key_add(name="Basis")
    kb = ob.data.shape_keys.key_blocks.get("istuu") or ob.shape_key_add(name="istuu")
    names = [g.name for g in ob.vertex_groups]
    M = {b.name: rig.pose.bones[b.name].matrix @ b.matrix_local.inverted() for b in rig.data.bones}
    for k, c in enumerate(target):
        v = ob.data.vertices[first + k]
        acc, s = Matrix(((0,) * 4,) * 4), 0.0
        for e in v.groups:
            acc = acc + M[names[e.group]] * e.weight
            s += e.weight
        kb.data[first + k].co = (acc * (1 / s)).inverted() @ c
    kb.value = 1.0
    return kb


# ---------- kantele ----------
STRING_Z = 0.052                        # kielten korkeus kanteleen pohjasta
K_FAR = [(-0.300, -0.030), (-0.235, -0.050), (0.0, -0.068), (0.325, -0.090)]
K_NEAR = [(0.185, 0.078), (0.0, 0.058), (-0.235, 0.042), (-0.300, 0.026)]


def build_kantele():
    """Viisikielinen kantele yhdestä puusta koverrettuna. Origo pohjan keskellä, Z ylös, X pituussuunta:
    ponsi ja varras -X:ssä (kapea pää), viisi puutappia +X:ssä (viisto leveä pää), lyhin kieli +Y:ssä eli
    soittajan puolella. Pituus 0,64 m, leveys 0,17 m."""
    W, p = {}, Part()
    base = K_FAR + K_NEAR
    out = []                                                        # ääriviiva, kulmat pyöristetty
    m = len(base)
    for i, q in enumerate(base):
        a, b, c = V((*base[i - 1], 0)), V((*q, 0)), V((*base[(i + 1) % m], 0))
        r = 0.022
        u, v = (a - b).normalized(), (c - b).normalized()
        if u.dot(v) < -0.97:
            out.append(b)
            continue
        for t in (0, 0.33, 0.67, 1):
            out.append((b + u * r).lerp(b, t).lerp(b.lerp(b + v * r, t), t))
    n = len(out)
    ctr = V((0, -0.005, 0))
    def ring(inset, z):
        res = []
        for i, c in enumerate(out):
            e = (out[(i + 1) % n] - out[i - 1]).normalized()
            nr = V((-e.y, e.x, 0))
            if nr.dot(ctr - c) < 0:
                nr = -nr
            res.append(p.v(c + nr * inset + V((0, 0, z)), W))
        return res
    wood, dark = (0.95, 0.70, 0.43), (0.50, 0.32, 0.18)
    H = 0.040
    prof = [(0.010, 0.0), (0.005, 0.004), (0.001, 0.013), (0.0, 0.024), (0.0025, 0.0245), (0.0025, 0.0285), (0.0, 0.029), (0.0, H - 0.003), (0.003, H)]
    R = [ring(i, z) for i, z in prof]
    per = [0.0]
    for i in range(n):
        per.append(per[-1] + (out[(i + 1) % n] - out[i]).length)
    for j in range(len(R) - 1):
        col = dark if prof[j][0] == 0.0025 or prof[j + 1][0] == 0.0025 and prof[j][1] < 0.0246 else wood
        for i in range(n):
            i2 = (i + 1) % n
            q = [R[j][i], R[j][i2], R[j + 1][i2], R[j + 1][i]]
            p.f(q, "kantele", [(prof[j][1] * 3, per[i] * 1.5), (prof[j][1] * 3, per[i + 1] * 1.5), (prof[j + 1][1] * 3, per[i + 1] * 1.5), (prof[j + 1][1] * 3, per[i] * 1.5)], col)
    pl = lambda ids: [(p.co[i].y * 3 + 0.5, p.co[i].x * 1.5) for i in ids]
    p.f(R[-1], "kantele", pl(R[-1]), wood, False)
    p.f(R[0][::-1], "kantele", pl(R[0][::-1]), tuple(x * 0.8 for x in wood), False)
    def disc(x, y, r, col, z=H + 0.0004, k=14):
        ids = [p.v(V((x + math.cos(2 * math.pi * i / k) * r, y + math.sin(2 * math.pi * i / k) * r, z)), W) for i in range(k)]
        p.f(ids, "plain", None, col, False)
    disc(0.015, -0.004, 0.0165, (0.30, 0.17, 0.085))
    disc(0.015, -0.004, 0.0135, (0.012, 0.008, 0.006), H + 0.0008)
    for k in range(8):                                              # poltetut pisteet kaikuaukon ympärillä
        disc(0.015 + math.cos(k * math.pi / 4) * 0.025, -0.004 + math.sin(k * math.pi / 4) * 0.025, 0.0026, (0.07, 0.035, 0.02), k=6)
    # ponsi: kaksi korvaketta ja niiden väliin jäävä pronssivarras
    vx = -0.232
    for y in (-0.034, 0.028):
        p.extend(box_part(V((vx, y, H + 0.008)), (0.030, 0.011, 0.018), "kantele", W, tuple(x * 0.85 for x in wood)))
        p.extend(box_part(V((vx, y, H + 0.0185)), (0.018, 0.011, 0.005), "kantele", W, tuple(x * 0.85 for x in wood)))
    bronze = (0.62, 0.42, 0.14)
    p.extend(tube_part([V((vx, -0.041, STRING_Z)), V((vx, 0.035, STRING_Z))], [0.0034] * 2, 7, "metal", W, bronze))
    ys = [-0.024, -0.0135, -0.003, 0.0075, 0.018]
    pegs = [V((0.287 - 0.034 * i, -0.068 + 0.031 * i, 0)) for i in range(5)]
    for y, g in zip(ys, pegs):
        tp = [V((g.x, g.y, H - 0.004)), V((g.x, g.y, H + 0.016)), V((g.x, g.y, H + 0.018)), V((g.x, g.y, H + 0.036))]
        p.extend(tube_part(tp, [0.0056, 0.0050, 0.0068, 0.0062], 7, "kantele", W, (0.62, 0.42, 0.25), tile=0.1))
        a, b = V((vx, y, STRING_Z + 0.003)), V((g.x - 0.004, g.y - 0.003, STRING_Z))
        p.extend(tube_part([a, b], [0.0008] * 2, 4, "metal", W, (0.80, 0.62, 0.30), cap=False))
        p.extend(tube_part([V((g.x, g.y, STRING_Z - 0.003)), V((g.x, g.y, STRING_Z + 0.003))], [0.0062] * 2, 8, "metal", W, (0.80, 0.62, 0.30), cap=False))
    ob, st = assemble("kantele", [p], col_name=COL_R, rig=False)
    bmesh_tri(ob)
    return st


def bmesh_tri(ob):
    """Kolmioi koverat kannet heti, jotta vienti ja pelin varjostus ovat samat kuin Blenderissä."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(ob.data)
    bm.free()


def string_y(x, i):
    """Kielen i (0 = pisin, kaukana soittajasta) y-paikka kohdassa x."""
    y0, g = [-0.024, -0.0135, -0.003, 0.0075, 0.018][i], (0.287 - 0.034 * i, -0.068 + 0.031 * i)
    return y0 + (g[1] - y0) * (x + 0.232) / (g[0] + 0.232)


# ---------- kuvat ----------
def shot(names, path, target, dist, yaw=0.0, pitch=0.1, w=700, h=900, lens=50, sun=2.6, sky=0.55):
    """Perspektiivikuva: yaw 0 = edestä (-Y), pi/2 = hahmon vasemmalta (+X)."""
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.film_transparent = False
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform, sc.view_settings.look = 'Standard', 'None'
    wd = sc.world or bpy.data.worlds.new("W")
    sc.world = wd
    wd.use_nodes = True
    bg = wd.node_tree.nodes.get("Background")
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.62, 0.68, 0.75, 1), sky
    show = set(names)
    old = {o.name: o.hide_render for o in bpy.data.objects}
    for o in bpy.data.objects:
        o.hide_render = o.name not in show
    sn = _sun()
    sn.data.energy = sun
    sn.data.angle = 0.1
    sn.rotation_euler = (math.radians(50), 0, yaw + math.radians(38))
    sn.hide_render = False
    cd = bpy.data.cameras.new("_cam")
    cd.lens, cd.clip_start = lens, 0.02
    cam = bpy.data.objects.new("_cam", cd)
    sc.collection.objects.link(cam)
    d = V((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    cam.location = V(target) + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)
    for o in bpy.data.objects:
        if o.name in old:
            o.hide_render = old[o.name]
    return path


# ---------- kantele syliin, leikkeet ja vienti ----------
KANTELE_POS, KANTELE_YAW = (0.0, -0.302), 0.06      # keskikohta ylhäältä katsottuna ja kääntö (viisto pää hieman eteen)


def place_kantele(ob):
    """Laskee kanteleen reisien päälle: kallistus syliin nojaavan kankaan mukaan, korkeus tukipisteistä. Painaa alle
    jäävän kankaan pohjan muotoon ja palauttaa kankaan."""
    global KANTELE_M
    a0, n0 = RR["helma"]
    allv = skinned(ob)
    tree = BVHTree.FromPolygons(allv, [tuple(pl.vertices) for pl in ob.data.polygons if a0 <= pl.vertices[0] < a0 + n0])
    def top(x, y):
        h = tree.ray_cast(V((x, y, 1.0)), V((0, 0, -1)))[0]
        return h.z if h is not None else 0.0
    cx, cy = KANTELE_POS
    ys = (cy - 0.065, cy + 0.065)
    far, near = (max(top(sg * x, y) for sg in (1, -1) for x in (0.09, 0.12, 0.15)) for y in ys)
    tilt = max(-0.05, min(0.17, math.atan2(near - far, ys[1] - ys[0])))
    R0 = Matrix.Rotation(KANTELE_YAW, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
    ex = lambda q, m: -0.30 - m < q.x < 0.30 + m and -0.052 - 0.05 * (q.x + 0.3) / 0.6 - m < q.y < 0.034 + 0.05 * (q.x + 0.3) / 0.6 + m
    inv = (Matrix.Translation((cx, cy, 0.5)) @ R0).inverted()
    hs = sorted((inv @ V((x, y, top(x, y)))).z for x in np.linspace(-0.26, 0.26, 40) for y in np.linspace(cy - 0.08, cy + 0.08, 14) if ex(inv @ V((x, y, top(x, y))), 0))
    z = hs[int(len(hs) * 0.97)]
    KANTELE_M = Matrix.Translation((cx, cy, 0.5)) @ R0 @ Matrix.Translation((0, 0, z))
    inv, moved, pts = KANTELE_M.inverted(), 0, allv[a0:a0 + n0]
    deep = 0.0
    for i, c in enumerate(pts):
        q = inv @ c
        if ex(q, 0.016) and -0.002 < q.z < 0.04:
            deep = max(deep, q.z)
            pts[i] = KANTELE_M @ V((q.x, q.y, -0.002))
            moved += 1
    return pts, {"paikka": [round(x, 4) for x in KANTELE_M.translation], "kallistus": round(tilt, 3), "painettu": moved, "painuma_mm": round(deep * 1000, 1)}


def settle_hands(ob, rig, gap=0.0015):
    """Laskee istuvan kädet kankaalle: alin kohta jää gap metriä helman pinnan yläpuolelle."""
    a0, n0 = RR["helma"]
    names = [g.name for g in ob.vertex_groups]
    hv = {s: [v.index for v in ob.data.vertices if sum(e.weight for e in v.groups if names[e.group] in ("hand_" + s, "finger1_" + s, "finger2_" + s, "finger3_" + s)) > 0.9 and v.index < RR["iho"][1]] for s in "LR"}
    polys = [tuple(pl.vertices) for pl in ob.data.polygons if a0 <= pl.vertices[0] < a0 + n0]
    for _ in range(4):
        apply_pose(rig, sit_spec())
        co = skinned(ob)
        t = BVHTree.FromPolygons(co, polys)
        for s in "LR":
            d = []
            for i in hv[s]:
                h = t.ray_cast(V((co[i].x, co[i].y, 1.0)), V((0, 0, -1)))[0]
                if h is not None:
                    d.append(co[i].z - h.z)
            LAP_Z[s] -= min(d) - gap
    return {s: round(LAP_Z[s], 4) for s in "LR"}


def make_clips(ob, rig, seconds=4, step=4):
    """Leikkeet istuu, soitto ja kuuntelee (30 fps, silmukka). Kädet ratkaistaan joka avainruudussa kohteistaan, joten ne
    pysyvät reisillä ja kielillä, vaikka rinta hengittää. Jokainen asettaa muotoavaimen istuu = 1."""
    key = ob.data.shape_keys
    n = int(seconds * FPS)
    bpy.context.scene.render.fps = FPS
    acts = []
    for name, spec in (("istuu", lambda t: sit_spec(breath=math.sin(2 * math.pi * t))), ("soitto", play_spec), ("kuuntelee", listen_spec)):
        old = bpy.data.actions.get(name)
        if old:
            bpy.data.actions.remove(old)
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        rig.animation_data_create().action = act
        prev = {}
        for fr in range(0, n + 1, step):
            apply_pose(rig, spec((fr % n) / n))
            for pb in rig.pose.bones:
                q = pb.rotation_quaternion.copy()
                if pb.name in prev and prev[pb.name].dot(q) < 0:
                    q.negate()
                    pb.rotation_quaternion = q
                prev[pb.name] = q
                pb.keyframe_insert("rotation_quaternion", frame=fr)
            rig.pose.bones["hips"].keyframe_insert("location", frame=fr)
        key.animation_data_create().action = act
        for fr in (0, n):
            key.key_blocks["istuu"].value = 1.0
            key.key_blocks["istuu"].keyframe_insert("value", frame=fr)
        acts.append(act)
    return acts


def use_clip(ob, rig, name, frame=0):
    act = bpy.data.actions[name]
    for idb in (rig, ob.data.shape_keys):
        ad = idb.animation_data_create()
        ad.action = act
        ad.action_slot = next(s for s in act.slots if s.target_id_type == ('KEY' if idb is not rig else 'OBJECT'))
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()


def clear_clip(ob, rig):
    for idb in (rig, ob.data.shape_keys):
        if idb.animation_data:
            idb.animation_data.action = None
    ob.data.shape_keys.key_blocks["istuu"].value = 0.0
    reset_pose(rig)


def build_all_runo():
    """Koko hahmo: verkko, istuva helma, kantele, kiinnityspiste ja leikkeet. Palauttaa mitat."""
    runo_materials()
    r = build_runo()
    ob, rig = bpy.data.objects[CHAR], bpy.data.objects[RIG_R]
    r["kantele"] = build_kantele()["tris"]
    measure_hands(rig)
    measure_tips(ob, rig)
    apply_pose(rig, sit_spec())
    a0 = RR["helma"][0]
    store_key(ob, rig, a0, drape_sit(ob, rig, r["T"], r["dz"]))
    pts, r["syli"] = place_kantele(ob)
    store_key(ob, rig, a0, pts)
    r["kadet"] = settle_hands(ob, rig)
    apply_pose(rig, sit_spec())
    r["mount"] = add_mount("mount_kantele", rig, "hips", KANTELE_M, COL_R)
    make_clips(ob, rig)
    return r


def contact_checks(ob, rig, frames=range(0, 120, 6)):
    """Mitattu kosketus leikkeittäin: sormenpäät / kielet, käsi / kanteleen kansi, kantele / vaatteet ja parta."""
    names = [g.name for g in ob.vertex_groups]
    i0, i1 = RR["iho"]
    def grp(pred):
        return [v.index for v in ob.data.vertices if i0 <= v.index < i0 + i1 and sum(e.weight for e in v.groups if pred(names[e.group])) > 0.9]
    hands = {s: grp(lambda n, s=s: n in ("hand_" + s, "finger1_" + s, "finger2_" + s, "finger3_" + s)) for s in "LR"}
    kan = bpy.data.objects["kantele"]
    kv = [v.co.copy() for v in kan.data.vertices]
    ktree = BVHTree.FromPolygons(kv, [tuple(p.vertices) for p in kan.data.polygons])
    strings = [(V((-0.232, string_y(-0.232, i), STRING_Z + 0.003)), V((0.283 - 0.034 * i, string_y(0.283 - 0.034 * i, i), STRING_Z))) for i in range(5)]
    def sd(q):                                        # etäisyys lähimmän kielen pintaan
        best = 1.0
        for a, b in strings:
            t = max(0.0, min(1.0, (q - a).dot(b - a) / (b - a).length_squared))
            best = min(best, (q - a.lerp(b, t)).length)
        return best - 0.0008
    res = {}
    for clip in ("istuu", "soitto", "kuuntelee"):
        near, low, cloth_in, hand_in = {"L": [], "R": []}, 1.0, 0, {}
        for fr in frames:
            use_clip(ob, rig, clip, fr)
            co = skinned(ob)
            M = bpy.data.objects["mount_kantele"].matrix_world
            inv = M.inverted()
            if clip != "istuu":
                for s in "LR":
                    near[s].append(min(sd(inv @ co[i]) for i in hands[s] if (inv @ co[i]).z < STRING_Z + 0.03))
                    for i in hands[s]:
                        q = inv @ co[i]
                        if abs(q.x) < 0.25 and -0.05 < q.y < 0.05:
                            low = min(low, q.z - 0.040)
                for key in ("helma", "runko", "parta", "jalat"):
                    a, n = RR[key]
                    c = 0
                    for i in range(a, a + n):
                        q = inv @ co[i]
                        if abs(q.x) < 0.32 and abs(q.y) < 0.09 and 0.001 < q.z < 0.039:
                            hit, nn, _, d = ktree.find_nearest(q)
                            c += (q - hit).dot(nn) < -0.001
                    if c:
                        hand_in[key + ">kantele"] = max(hand_in.get(key + ">kantele", 0), c)
            for s in "LR":                              # käsi vaatteiden sisällä (helma, rinta)
                for key in ("helma",):
                    a, n = RR[key]
                    t = BVHTree.FromPolygons(co, [tuple(p.vertices) for p in ob.data.polygons if a <= p.vertices[0] < a + n])
                    c = 0
                    for i in hands[s]:
                        h = t.ray_cast(V((co[i].x, co[i].y, 1.0)), V((0, 0, -1)))[0]
                        c += h is not None and co[i].z < h.z - 0.001
                    if c:
                        hand_in["kasi_" + s + ">" + key] = max(hand_in.get("kasi_" + s + ">" + key, 0), c)
        res[clip] = {"lapi": hand_in}
        if clip != "istuu":
            res[clip].update({"kieli_mm_min": {s: round(min(v) * 1000, 1) for s, v in near.items()}, "kieli_mm_max": {s: round(max(v) * 1000, 1) for s, v in near.items()}, "kansi_mm": round(low * 1000, 1)})
    return res


def share_morph_track(path):
    """Blenderin viejä kirjoittaa muotoavaimen kanavan vain yhteen leikkeeseen. Kaikilla leikkeillä on sama vakioarvo
    ja kesto, joten puuttuviin lisätään viittaus samaan dataan."""
    data = open(path, "rb").read()
    n = struct.unpack_from("<I", data, 12)[0]
    js, rest = json.loads(data[20:20 + n]), data[20 + n:]
    src = next(((a["samplers"][c["sampler"]], c["target"]) for a in js["animations"] for c in a["channels"] if c["target"]["path"] == "weights"), None)
    assert src, "muotoavaimen kanava puuttuu viennistä"
    for a in js["animations"]:
        if not any(c["target"]["path"] == "weights" for c in a["channels"]):
            a["samplers"].append(dict(src[0]))
            a["channels"].append({"sampler": len(a["samplers"]) - 1, "target": dict(src[1])})
    for m in js["meshes"]:                                    # ilman leikettä hahmo seisoo
        if "weights" in m:
            m["weights"] = [0.0] * len(m["weights"])
    out = json.dumps(js, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    out += b" " * (-len(out) % 4)
    with open(path, "wb") as fh:
        fh.write(data[:8] + struct.pack("<I", 20 + len(out) + len(rest)) + struct.pack("<I", len(out)) + b"JSON" + out + rest)


def export_runo(out_dir):
    """Vie assets/runolaulaja.glb: RIG (leikkeet), char_runolaulaja (muotoavain istuu), kantele, mount_kantele."""
    ob, rig = bpy.data.objects[CHAR], bpy.data.objects[RIG_R]
    clear_clip(ob, rig)
    bpy.data.objects["kantele"].matrix_world = Matrix.Identity(4)
    for a in list(bpy.data.actions):
        if a.name not in ("istuu", "soitto", "kuuntelee"):
            bpy.data.actions.remove(a)
    other = bpy.data.objects.get("RIG")
    if other is not None:
        other.name = "RIG__tmp"
    rig.name = "RIG"
    path = os.path.join(out_dir, "runolaulaja.glb")
    try:
        for o in bpy.context.view_layer.objects:
            o.select_set(False)
        for n in ("RIG", CHAR, "kantele", "mount_kantele"):
            o = bpy.data.objects[n]
            o.hide_set(False)
            o.select_set(True)
        bpy.context.view_layer.objects.active = rig
        use_clip(ob, rig, "istuu")
        ob.data.shape_keys.key_blocks["istuu"].value = 0.0
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=85,
            export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
            export_apply=False, export_skins=True, export_yup=True, export_cameras=False, export_lights=False,
            export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=2,
            export_optimize_animation_size=True, export_reset_pose_bones=True,
            export_morph=True, export_morph_normal=True, export_morph_animation=True, export_try_sparse_sk=True)
    finally:
        rig.name = RIG_R
        if other is not None:
            other.name = "RIG"
        clear_clip(ob, rig)
    share_morph_track(path)
    data = open(path, "rb").read()
    js = json.loads(data[20:20 + struct.unpack_from("<I", data, 12)[0]])
    return {"mt": round(len(data) / 1e6, 2), "solmut": [n.get("name") for n in js["nodes"] if "mesh" in n or n.get("name", "").startswith(("RIG", "mount"))],
            "leikkeet": {a["name"]: {"kanavia": len(a["channels"]), "morph": sum(c["target"]["path"] == "weights" for c in a["channels"])} for a in js.get("animations", [])},
            "luita": len(js["skins"][0]["joints"]), "materiaalit": [m["name"] for m in js["materials"]],
            "kuvat": [(i.get("name"), js["bufferViews"][i["bufferView"]]["byteLength"]) for i in js.get("images", [])]}


def save_blend(path):
    """Tallentaa oman lähdetiedoston: vain runolaulajan kokoelma ja sen käyttämä data."""
    keep = set(bpy.data.collections[COL_R].objects)
    for o in list(bpy.data.objects):
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.collections):
        if c.name != COL_R:
            bpy.data.collections.remove(c)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True, copy=False)
    return round(os.path.getsize(path) / 1e6, 1)


def run_runo(out_dir=None, blend=None, checks=True):
    """Koko ajo characters.blendin KOPIOLLA. blend = oma lähdetiedosto (muut hahmot poistetaan siitä), out_dir = GLB."""
    r = build_all_runo()
    r.pop("T")
    ob, rig = bpy.data.objects[CHAR], bpy.data.objects[RIG_R]
    if checks:
        r["kosketus"] = contact_checks(ob, rig)
    clear_clip(ob, rig)
    if blend:
        r["blend_mt"] = save_blend(blend)
    if out_dir:
        r["glb"] = export_runo(out_dir)
    return r

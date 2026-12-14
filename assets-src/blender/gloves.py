"""Nahkaiset taisteluhansikkaat: kyynärvarsisuoja ristinyöreineen, kämmenselän tikattu läppä ja peukalolenkki.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/gloves.py
Lähteet ovat valmiit hahmotiedostot (characters.glb, villagers_f.glb, pohja_tanakka.glb, pohja_hoikka.glb); niitä ei
muuteta. Tulos assets/gloves.glb: jokaiselle vartalolle oma skinnattu kappale `hanskat_<avain>`:
  hero (char_hero_base), pohja (vanha char_pohja), f (char_jousineito_base), tanakka, hoikka.
Kappaleet ovat luurankojen RIG_characters / RIG_f / RIG_tanakka / RIG_hoikka alla; luiden nimet ovat samat kuin
vartalotiedostossa. Peli sitoo kappaleen vartalon luurankoon nimen mukaan ja käyttää vartalon omia käänteisiä
sitomismatriiseja (fighter.ts: attachGloves). Jos vartalon lepoasento muuttuu, aja tämä uudelleen.

Rajat (omistaja 2026-12-14): sormet ja kämmen jäävät paljaiksi, ote ei saa muuttua. Siksi kappaleella ei ole
sormiluiden painoja, läppä on kokonaan kämmenselän puolella ja loppuu ennen rystysiä, eikä mikään osa mene
otekanavaan (GRIP_P/GRIP_D, char_build.py). verify_geometry() keskeyttää, jos raja rikkoutuu.

Värit: tiedostossa ruskea (G_Nahka = hahmojen nahkatekstuuri). Musta tehdään pelissä baseColorFactorilla
(fighter.ts: GLOVE_TINT); sama luku on alla vakiossa BLACK, jota esikatselu käyttää.
KALEVALA_PREVIEW=<kansio>: esikatselukuvat (molemmat värit, kädet lähelle, otekanavat sylintereinä).
"""
import json
import math
import os
import struct
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

ASSETS = Path(__file__).resolve().parents[2] / "assets"
OUT = Path(os.environ.get("KALEVALA_GLOVES_OUT", ASSETS / "gloves.glb"))
PREVIEW = os.environ.get("KALEVALA_PREVIEW")

BLACK = (0.13, 0.12, 0.12)          # pelin musta: G_Nahkan baseColorFactor (fighter.ts GLOVE_TINT.black)
TILE = 0.25                         # nahkatekstuurin ruutu metreinä, kuten hahmoilla

# Vartalot. s = osuus kyynärvarren luusta (0 kyynärpää, 1 ranne). free = mistä alkaen säde mitataan kaikista
# kerroksista; sitä ennen vain ihosta (suoja menee hihansuun alle). s1 < 1: hihansuu jää suojan ja käden väliin.
FILES = {
    "characters.glb": ("RIG_characters", [
        ("hero", ["char_hero_base", "char_hero_mail"], dict(s0=0.47, s1=1.0, free=0.60)),
        ("pohja", ["char_pohja"], dict(s0=0.32, s1=0.98, free=0.0)),
    ]),
    "villagers_f.glb": ("RIG_f", [
        # plate_end: läppä loppuu näin kauas ennen rystysiä. Naisella jousen kahvakääre on rystysten kohdalla
        # (tarkastus 2026-12-14: kahva kulkee pelissä kämmenselän läpi), joten läppä peittää vain ranteen puoleisen osan.
        ("f", ["char_jousineito_base", "char_jousineito_mail"], dict(s0=0.30, s1=0.82, free=0.0, plate_end=0.040)),
    ]),
    "pohja_tanakka.glb": ("RIG_tanakka", [
        ("tanakka", ["char_tanakka_base", "char_tanakka_mail", "char_tanakka_nuttu_tumma", "char_tanakka_nuttu_vaalea"],
         dict(s0=0.50, s1=1.0, free=0.60)),
    ]),
    "pohja_hoikka.glb": ("RIG_hoikka", [
        ("hoikka", ["char_hoikka_base", "char_hoikka_mail", "char_hoikka_nuttu_tumma", "char_hoikka_nuttu_vaalea"],
         dict(s0=0.50, s1=1.0, free=0.60)),
    ]),
}

# Otekanava miehen oikeassa kädessä (char_build.py GRIP_P/GRIP_D); muille vartaloille se siirretään käsiluun mukana.
GRIP_P = V((-0.383, -0.112, 0.795))
GRIP_D = V((0.31, -0.95, -0.06)).normalized()
GRIP_F_L = (V((0.385, -0.058, 0.769)), V((-0.283, -0.795, -0.537)).normalized())   # BLENDER_HANDOFF: naisen arvio
# Pohjan vartaloiden mitattu kanava oikeassa kädessä (fighter.ts GRIP_CHANNEL_POHJA, pelin x, y, z -> Blender x, -z, y).
GRIP_POHJA_R = {"tanakka": (V((-0.4026, -0.0981, 0.7364)), V((0.3324, -0.9431, -0.0135)).normalized()),
                "hoikka": (V((-0.3855, -0.1277, 0.884)), V((0.2781, -0.9528, -0.1217)).normalized())}
GRIP_R = 0.0145                     # keihään varren säde; miekan kahva ja kirveen varsi ovat ohuempia
GRIP_HALF = 0.09                    # kanavan puolipituus nyrkin molemmin puolin

NS = 18                             # suojan kehän jako
GAP = 0.0035                        # väli ihoon tai hihaan
THICK = 0.003                       # nahan paksuus


class Part:
    def __init__(self):
        self.co, self.w, self.col = [], [], []
        self.faces, self.mats, self.uvs, self.sheet = [], [], [], []

    def v(self, p, w, col=1.0):
        self.co.append(V(p))
        self.w.append(w)
        self.col.append(col)
        return len(self.co) - 1

    def f(self, idx, mat, uv=None, sheet=False):
        """sheet: yksinkertainen kaksipuolinen nahka, kiertosuunta asetettu käsin (ei normaalien laskentaa)."""
        self.sheet.append(sheet)
        self.faces.append(list(idx))
        self.mats.append(mat)
        self.uvs.append(uv or [(0.0, 0.0)] * len(idx))


def grid_faces(P, ids, uvf, mat, flip=False, wrap=False):
    """ids[i][j] -> neliöt. wrap: j kiertää ympäri. uvf(i, j), j voi olla len(ids[0]) saumassa."""
    ni, nj = len(ids), len(ids[0])
    for i in range(ni - 1):
        for j in range(nj if wrap else nj - 1):
            q = [ids[i][j], ids[i + 1][j], ids[i + 1][(j + 1) % nj], ids[i][(j + 1) % nj]]
            uq = [uvf(i, j), uvf(i + 1, j), uvf(i + 1, j + 1), uvf(i, j + 1)]
            if flip:
                q.reverse()
                uq.reverse()
            P.f(q, mat, uq, sheet=True)


def smooth_ring(r, it=2):
    n = len(r)
    for _ in range(it):
        r = [(r[(k - 1) % n] + 2 * r[k] + r[(k + 1) % n]) / 4 for k in range(n)]
    return r


# ---------- lähdevartalo ----------
def arm_bvh(objs, side, skin_only=False, hand_only=False):
    """Käsivarren pinnat (yli puolet painosta saman puolen käsivarren luilla; hand_only: käsiluulla)."""
    arm = {f"upper_arm_{side}", f"forearm_{side}", f"hand_{side}"} | {f"finger{i}_{side}" for i in (1, 2, 3)}
    co, polys = [], []
    for ob in objs:
        me = ob.data
        gi = {g.index: g.name for g in ob.vertex_groups}
        want = {f"hand_{side}"} if hand_only else arm
        ok = [sum(g.weight for g in v.groups if gi[g.group] in want) > 0.5 for v in me.vertices]
        base = len(co)
        co += [ob.matrix_world @ v.co for v in me.vertices]
        for p in me.polygons:
            if skin_only and not me.materials[p.material_index].name.startswith("C_Skin"):
                continue
            if all(ok[i] for i in p.vertices):
                polys.append(tuple(base + i for i in p.vertices))
    return BVHTree.FromPolygons(co, polys)


def weight_source(body, side):
    """Painot lähimmistä vartalon käsivarren verteksistä; sormien osuus siirtyy kädelle."""
    keep = {f"upper_arm_{side}", f"forearm_{side}", f"hand_{side}"}
    fing = {f"finger{i}_{side}" for i in (1, 2, 3)}
    gi = {g.index: g.name for g in body.vertex_groups}
    pts, ws = [], []
    for v in body.data.vertices:
        w = {gi[g.group]: g.weight for g in v.groups}
        if sum(x for k, x in w.items() if k in keep | fing) < 0.95:
            continue
        w2 = {k: x for k, x in w.items() if k in keep}
        w2[f"hand_{side}"] = w2.get(f"hand_{side}", 0.0) + sum(x for k, x in w.items() if k in fing)
        pts.append(body.matrix_world @ v.co)
        ws.append(w2)
    kd = KDTree(len(pts))
    for i, p in enumerate(pts):
        kd.insert(p, i)
    kd.balance()

    def at(p, k=6):
        acc, tot = {}, 0.0
        for _, i, d in kd.find_n(p, k):
            f = 1.0 / max(d, 1e-4) ** 2
            tot += f
            for b, x in ws[i].items():
                acc[b] = acc.get(b, 0.0) + x * f
        s = sum(acc.values()) or 1.0
        out = {b: x / s for b, x in acc.items() if x / s > 0.01}
        s = sum(out.values())
        return {b: x / s for b, x in out.items()}
    return at


def frames(rig, side):
    M = rig.matrix_world
    B = rig.data.bones
    E = M @ B[f"forearm_{side}"].head_local
    W = M @ B[f"hand_{side}"].head_local
    K = M @ B[f"finger1_{side}"].head_local
    f1 = (M @ B[f"finger1_{side}"].tail_local - K).normalized()
    a = (K - W).normalized()
    palm = (f1 - a * f1.dot(a)).normalized()       # sormet koukistuvat kämmenen puolelle
    dorsal = -palm
    across = a.cross(dorsal).normalized()
    u = (W - E).normalized()
    ed = (dorsal - u * dorsal.dot(u)).normalized()
    es = u.cross(ed).normalized()
    return dict(E=E, W=W, K=K, a=a, dorsal=dorsal, across=across, u=u, ed=ed, es=es)


def grip_channel(key, rig, side, hero_hand):
    """Otekanava (piste, suunta) tämän vartalon kädessä."""
    if key == "f":
        p, d = GRIP_F_L
        return (p, d) if side == "L" else (V((-p.x, p.y, p.z)), V((-d.x, d.y, d.z)))
    p, d = (GRIP_P, GRIP_D) if side == "R" else (V((-GRIP_P.x, GRIP_P.y, GRIP_P.z)), V((-GRIP_D.x, GRIP_D.y, GRIP_D.z)))
    if key in ("hero", "pohja"):
        return p, d
    if key in GRIP_POHJA_R:
        p, d = GRIP_POHJA_R[key]
        return (p, d) if side == "R" else (V((-p.x, p.y, p.z)), V((-d.x, d.y, d.z)))
    T = (rig.matrix_world @ rig.data.bones[f"hand_{side}"].matrix_local) @ hero_hand[side].inverted()
    return T @ p, (T.to_3x3() @ d).normalized()


# ---------- osat ----------
def bracer(P, Fr, bvh_all, bvh_skin, wsrc, cfg):
    """Kyynärvarsisuoja: putki kyynärvarren ympärillä, reunarullat, hihna pronssinastalla ja ristinyörit selkäpuolella."""
    E, W, u, ed, es = Fr["E"], Fr["W"], Fr["u"], Fr["ed"], Fr["es"]
    L = (W - E).length
    s0, s1, free = cfg["s0"], cfg["s1"], cfg["free"]
    NL = 9
    ss = [s0 + (s1 - s0) * i / (NL - 1) for i in range(NL)]
    dirs = [ed * math.cos(2 * math.pi * k / NS) + es * math.sin(2 * math.pi * k / NS) for k in range(NS)]

    def radius(s, k, bvh):
        h = bvh.ray_cast(E + (W - E) * s + dirs[k] * 0.16, -dirs[k], 0.16)
        return None if h[0] is None else 0.16 - h[3]

    R = []
    for s in ss:
        bvh = bvh_skin if s < free else bvh_all
        ring = [radius(s, k, bvh) for k in range(NS)]
        known = [r for r in ring if r is not None]
        fill = max(known) if known else 0.04
        ring = [r if r is not None else fill for r in ring]
        R.append([max(a, b) for a, b in zip(ring, smooth_ring(ring, 3))])
    for _ in range(2):              # pituussuunnassa: tasoita, mutta älä painu mitatun pinnan alle
        R = [[max(R[i][k], (R[max(0, i - 1)][k] + 2 * R[i][k] + R[min(NL - 1, i + 1)][k]) / 4) for k in range(NS)]
             for i in range(NL)]
    first_free = next((i for i, s in enumerate(ss) if s >= free), 0)
    for i in range(first_free):     # hihansuun alle menevä alku ei pullistu
        R[i] = [min(R[i][k], R[first_free][k] * 1.04) for k in range(NS)]
    for i in range(NL):             # kyynärpään pää levenee hieman, kuten esikuvassa
        t = i / (NL - 1)
        R[i] = [r + GAP + 0.005 * (1 - t) ** 2 for r in R[i]]

    def pt(i, k, extra):
        return E + (W - E) * ss[i] + dirs[k % NS] * (R[i][k % NS] + extra)

    circ = sum(R[NL // 2]) / NS * 2 * math.pi
    uvf = lambda i, k: (k / NS * circ / TILE, (ss[i] - s0) * L / TILE)
    # yksi kaksipuolinen nahkapinta; reunarullat peittävät päät (pituus × kehä -suunnan normaali osoittaa sisään)
    outer = [[P.v(pt(i, k, THICK), wsrc(pt(i, k, 0))) for k in range(NS)] for i in range(NL)]
    grid_faces(P, outer, uvf, 0, flip=True, wrap=True)

    for i, sgn in ((0, 1), (NL - 1, -1)):      # reunarullat (tumma nahka) molemmissa päissä
        roll = []
        for k in range(NS):
            c = pt(i, k, THICK * 0.5)
            w = wsrc(pt(i, k, 0))
            roll.append([P.v(c + dirs[k] * (0.0028 * math.cos(a)) + u * (0.0034 * math.sin(a) + sgn * 0.0012), w)
                         for a in (2 * math.pi * j / 5 for j in range(5))])
        for k in range(NS):
            k2 = (k + 1) % NS
            for j in range(5):
                j2 = (j + 1) % 5
                P.f([roll[k][j], roll[k2][j], roll[k2][j2], roll[k][j2]], 1)

    def surf(sl, th, extra):
        """Ulkopinnan piste: sl = osuus suojan pituudesta, th = kulma (rad, 0 = selkäpuoli)."""
        x = sl * (NL - 1)
        i = min(NL - 2, int(x))
        f = x - i
        kk = (th / (2 * math.pi) * NS) % NS
        k = int(kk)
        g = kk - k
        k2 = (k + 1) % NS
        r = (R[i][k] * (1 - g) + R[i][k2] * g) * (1 - f) + (R[i + 1][k] * (1 - g) + R[i + 1][k2] * g) * f
        d = (ed * math.cos(th) + es * math.sin(th)).normalized()
        return E + (W - E) * (ss[i] + (ss[i + 1] - ss[i]) * f) + d * (r + THICK + extra), d

    def ribbon(path, width, height, mat):
        """Kapea nauha pinnan päällä pisteistä (sl, th)."""
        pts = [surf(sl, th, 0.0004) for sl, th in path]
        ids = []
        for j, (p, n) in enumerate(pts):
            t = (pts[min(j + 1, len(pts) - 1)][0] - pts[max(j - 1, 0)][0]).normalized()
            sv = n.cross(t).normalized() * (width / 2)
            w = wsrc(p)
            ids.append([P.v(p - sv, w), P.v(p + sv, w), P.v(p + sv + n * height, w), P.v(p - sv + n * height, w)])
        for j in range(len(ids) - 1):
            a, b = ids[j], ids[j + 1]
            for m in range(4):
                P.f([a[m], b[m], b[(m + 1) % 4], a[(m + 1) % 4]], mat)
        P.f(ids[0][::-1], mat)
        P.f(ids[-1], mat)

    band = []                       # hihna kyynärpään puolella
    for sl in (0.10, 0.22):
        row = []
        for k in range(NS):
            p, n = surf(sl, 2 * math.pi * k / NS, 0.0)
            w = wsrc(p)
            row.append((P.v(p + n * 0.0003, w, 0.72), P.v(p + n * 0.0026, w, 0.72)))
        band.append(row)
    a, b = band
    for k in range(NS):
        k2 = (k + 1) % NS
        P.f([a[k][1], b[k][1], b[k2][1], a[k2][1]], 0)
        P.f([a[k2][0], b[k2][0], b[k][0], a[k][0]], 0)
        P.f([a[k][0], a[k][1], a[k2][1], a[k2][0]], 0)
        P.f([b[k2][0], b[k2][1], b[k][1], b[k][0]], 0)
    c, n = surf(0.16, math.radians(38), 0.0026)
    stud(P, c, n, 0.0042, wsrc(c))

    # ristinyörit: sauma selkäpuolella ja kolme ristiä
    ribbon([(0.30 + 0.62 * j / 8, 0.0) for j in range(9)], 0.0024, 0.0005, 1)
    for x in range(3):
        a0 = 0.33 + 0.19 * x
        a1 = a0 + 0.15
        for sgn in (1, -1):
            ribbon([(a0 + (a1 - a0) * j / 3, sgn * (0.26 - 0.52 * j / 3)) for j in range(4)], 0.0030, 0.0013, 1)


def stud(P, c, n, r, w):
    """Pronssinasta: matala kupu."""
    t1 = n.orthogonal().normalized()
    t2 = n.cross(t1)
    rings = []
    for a in (0.0, 0.5, 0.9):
        rr = r * math.cos(a * math.pi / 2)
        h = r * 0.55 * math.sin(a * math.pi / 2)
        rings.append([P.v(c + (t1 * math.cos(b) + t2 * math.sin(b)) * rr + n * h, w)
                      for b in (2 * math.pi * j / 10 for j in range(10))])
    top = P.v(c + n * r * 0.55, w)
    for i in range(2):
        for j in range(10):
            j2 = (j + 1) % 10
            P.f([rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j]], 2)
    for j in range(10):
        P.f([rings[2][j], rings[2][(j + 1) % 10], top], 2)
    P.f(rings[0][::-1], 2)


def hand_plate(P, Fr, bvh_hand, hand_w, thumb_sign, plate_end=0.004):
    """Kämmenselän läppä ranteesta rystysiin; kolme tikattua rullaa rystysten puolella. Vain käsiluun paino."""
    W, K, a, dorsal, across = Fr["W"], Fr["K"], Fr["a"], Fr["dorsal"], Fr["across"]
    Lh = (K - W).length
    NV, NU = 10, 10
    vs = [-0.010 + (Lh - plate_end + 0.010) * i / (NV - 1) for i in range(NV)]
    phi_t, phi_p = math.radians(42), math.radians(66)      # peukalon puolelle vähemmän: peukalo jää vapaaksi
    phis = [-phi_p + (phi_t + phi_p) * j / (NU - 1) for j in range(NU)]
    dirs = [(dorsal * math.cos(ph) + across * thumb_sign * math.sin(ph)).normalized() for ph in phis]
    H = []
    for v in vs:
        c = W + a * v
        row = []
        for d in dirs:
            h = bvh_hand.ray_cast(c + d * 0.09, -d, 0.09)
            row.append((0.09 - h[3]) if h[0] is not None else None)
        known = [r for r in row if r is not None]
        H.append([r if r is not None else (max(known) if known else 0.03) for r in row])
    for _ in range(3):              # tasoitus, ei mitatun pinnan alle
        H = [[max(H[i][j], (H[max(i - 1, 0)][j] + H[min(i + 1, NV - 1)][j] + H[i][max(j - 1, 0)]
                            + H[i][min(j + 1, NU - 1)] + 4 * H[i][j]) / 8) for j in range(NU)] for i in range(NV)]
    # Reunat eivät saa taittua jyrkästi (säde muuttuu enintään 3 mm sarakkeelta toiselle keskeltä ulospäin).
    # Rajattu reuna painuu tarvittaessa hieman ihoon, mikä piilottaa nahan reunan.
    j0 = min(range(NU), key=lambda j: abs(phis[j]))
    for i in range(NV // 2 + 1, NV):                       # myös pituussuunnassa rystysiä kohti
        for j in range(NU):
            H[i][j] = min(H[i][j], H[i - 1][j] + 0.003)
    for i in range(NV):
        for j in range(j0 + 1, NU):
            H[i][j] = min(H[i][j], H[i][j - 1] + 0.003)
        for j in range(j0 - 1, -1, -1):
            H[i][j] = min(H[i][j], H[i][j + 1] + 0.003)

    def quilt(i, j):
        tv, tu = i / (NV - 1), j / (NU - 1)
        if tv < 0.42:
            return 0.0006, 1.0
        k = abs(math.sin(math.pi * 3 * tu)) ** 0.7                 # kolme rullaa poikittain
        return 0.0026 * k * min(1.0, (tv - 0.42) / 0.12), 0.62 + 0.38 * k

    def pt(i, j, extra):
        return W + a * vs[i] + dirs[j] * (H[i][j] + extra)

    width = sum(H[NV // 2]) / NU * (phi_t + phi_p)
    uvf = lambda i, j: (j / (NU - 1) * width / TILE, i / (NV - 1) * (Lh + 0.006) / TILE)
    w = {hand_w: 1.0}
    top = []
    for i in range(NV):
        trow = []
        for j in range(NU):
            q, col = quilt(i, j)
            if i in (0, NV - 1) or j in (0, NU - 1):
                col = 0.78                                      # reunatikkaus
            elif i == 3:
                col = 0.80                                      # poikkisauma
            trow.append(P.v(pt(i, j, GAP + THICK + q), w, col))
        top.append(trow)
    # yksi kaksipuolinen pinta; kiertosuunta ulospäin (pituus × poikittaissuunta = -dorsal, jos peukalo on +across)
    grid_faces(P, top, uvf, 0, flip=thumb_sign > 0)
    # tumma reunus koko läpän ympäri (piilottaa yksinkertaisen nahan reunan)
    ring = [(0, j) for j in range(NU)] + [(i, NU - 1) for i in range(1, NV)] + \
           [(NV - 1, j) for j in range(NU - 2, -1, -1)] + [(i, 0) for i in range(NV - 2, 0, -1)]
    pts = [(pt(i, j, GAP + THICK), dirs[j]) for i, j in ring]
    tube = []
    for m, (p, n) in enumerate(pts):
        t = (pts[(m + 1) % len(pts)][0] - pts[m - 1][0]).normalized()
        b = t.cross(n).normalized()
        n2 = b.cross(t).normalized()
        tube.append([P.v(p + n2 * (0.0017 * math.cos(x)) + b * (0.0017 * math.sin(x)), w)
                     for x in (math.pi * 0.5 * q for q in range(4))])
    for m in range(len(tube)):
        a_, b_ = tube[m], tube[(m + 1) % len(tube)]
        for q in range(4):
            P.f([a_[q], b_[q], b_[(q + 1) % 4], a_[(q + 1) % 4]], 1)


def thumb_info(body, Fr, side):
    """Peukalon puoli, verteksit (käsiluun painot, sivussa rystysten takana) ja akseli."""
    import numpy as np
    K, a, across = Fr["K"], Fr["a"], Fr["across"]
    gi = {g.index: g.name for g in body.vertex_groups}
    pts = []
    for v in body.data.vertices:
        if any(gi[g.group] == f"hand_{side}" and g.weight > 0.9 for g in v.groups):
            pts.append(body.matrix_world @ v.co)
    off = [(p - K).dot(across) for p in pts]
    d = [(p - K).dot(a) for p in pts]
    back = [o for o, dd in zip(off, d) if dd < -0.03]
    sign = 1 if max(back) > -min(back) else -1
    th = [p for p, o, dd in zip(pts, off, d) if o * sign > 0.034 and dd < 0.03]
    arr = np.array([p[:] for p in th])
    c = arr.mean(axis=0)
    _, vec = np.linalg.eigh((arr - c).T @ (arr - c))
    ax = V(vec[:, 2]).normalized()
    if ax.dot(a) < 0:
        ax = -ax
    return sign, th, V(c), ax


def thumb_loop(P, bvh_hand, hand_w, th_c, th_ax, thumb_pts, q=0.42):
    """Peukalolenkki: kapea nahkarengas peukalon tyven ympäri. q = kohta peukalon verteksijakaumassa (0 = tyvi)."""
    ts = sorted((p - th_c).dot(th_ax) for p in thumb_pts)
    c = th_c + th_ax * ts[int((len(ts) - 1) * q)]
    e1 = th_ax.orthogonal().normalized()
    e2 = th_ax.cross(e1)
    N = 12
    dirs = [e1 * math.cos(2 * math.pi * k / N) + e2 * math.sin(2 * math.pi * k / N) for k in range(N)]
    R = []
    for d in dirs:
        h = bvh_hand.ray_cast(c + d * 0.05, -d, 0.05)
        R.append(0.05 - h[3] if h[0] is not None else None)
    known = [r for r in R if r is not None] or [0.012]
    R = [r if r is not None else max(known) for r in R]
    R = [max(a, b) for a, b in zip(R, smooth_ring(R, 2))]
    w = {hand_w: 1.0}
    rows = []
    for off in (-0.006, 0.006):
        row = []
        for k, d in enumerate(dirs):
            base = c + th_ax * off + d * (R[k] + 0.0012)
            row.append((P.v(base, w, 0.85), P.v(base + d * 0.0024, w, 0.85)))
        rows.append(row)
    a, b = rows
    for k in range(N):
        k2 = (k + 1) % N
        P.f([a[k][1], b[k][1], b[k2][1], a[k2][1]], 0)
        P.f([a[k2][0], b[k2][0], b[k][0], a[k][0]], 0)
        P.f([a[k][0], a[k][1], a[k2][1], a[k2][0]], 0)
        P.f([b[k2][0], b[k2][1], b[k][1], b[k][0]], 0)


# ---------- materiaalit ja kappale ----------
def materials(src_leather):
    m = src_leather.copy()
    m.name = "G_Nahka"

    def flat(name, col, rough, metal=0.0):
        mt = bpy.data.materials.new(name)
        mt.use_nodes = True
        bsdf = mt.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        return mt
    return [m, flat("G_Reuna", (0.045, 0.032, 0.024), 0.8), flat("G_Pronssi", (0.62, 0.40, 0.18), 0.35, 1.0)]


def to_object(P, name, rig, mats):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(c) for c in P.co], [], P.faces)
    for p, m in zip(me.polygons, P.mats):
        p.material_index = m
    for m in mats:
        me.materials.append(m)
    uv = me.uv_layers.new(name="UVMap")
    for p, uvs in zip(me.polygons, P.uvs):
        for k in range(p.loop_total):
            uv.data[p.loop_start + k].uv = uvs[k]
    col = me.color_attributes.new("Color", 'BYTE_COLOR', 'CORNER')     # nimi kuten tuoduissa hahmomateriaaleissa
    for p in me.polygons:
        for li in range(p.loop_start, p.loop_start + p.loop_total):
            c = P.col[me.loops[li].vertex_index]
            col.data[li].color = (c, c * 0.97, c * 0.95, 1.0)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.recalc_face_normals(bm, faces=[f for f, sh in zip(bm.faces, P.sheet) if not sh])
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(100))   # rullat ja nyörit pyöreinä, vähemmän jaettuja verteksejä
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    groups = {}
    for i, w in enumerate(P.w):
        for b, x in w.items():
            if b not in groups:
                groups[b] = ob.vertex_groups.new(name=b)
            groups[b].add([i], x, 'REPLACE')
    ob.parent = rig
    ob.matrix_parent_inverse = rig.matrix_world.inverted()
    mod = ob.modifiers.new("Armature", 'ARMATURE')
    mod.object = rig
    return ob


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    keep, report, checks = [], {}, {}
    mats = hero_hand = None
    for fname, (rig_name, bodies) in FILES.items():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ASSETS / fname))
        new = [o for o in bpy.data.objects if o not in before]
        rig = next(o for o in new if o.type == 'ARMATURE')
        rig.name = rig.data.name = rig_name
        if hero_hand is None:
            hero_hand = {s: rig.matrix_world @ rig.data.bones[f"hand_{s}"].matrix_local for s in ("L", "R")}
        if mats is None:
            mats = materials(next(m for m in bpy.data.materials if m.name.startswith("C_Leather")))
        for key, mesh_names, cfg in bodies:
            objs = [o for o in new if o.type == 'MESH' and o.name.split(".")[0] in mesh_names]
            objs.sort(key=lambda o: mesh_names.index(o.name.split(".")[0]))
            body = objs[0]
            P = Part()
            info = {}
            for side in ("L", "R"):
                Fr = frames(rig, side)
                bvh_all = arm_bvh(objs, side)
                bvh_skin = arm_bvh([body], side, skin_only=True)
                bvh_hand = arm_bvh([body], side, skin_only=True, hand_only=True)
                wsrc = weight_source(body, side)
                sign, th_pts, th_c, th_ax = thumb_info(body, Fr, side)
                n0 = len(P.co)
                bracer(P, Fr, bvh_all, bvh_skin, wsrc, cfg)
                n1 = len(P.co)
                hand_plate(P, Fr, bvh_hand, f"hand_{side}", sign, cfg.get("plate_end", 0.004))
                n2 = len(P.co)
                grip = grip_channel(key, rig, side, hero_hand)
                # Lenkki saa olla vain peukalon tyvellä, jos peukalo ei kierry kahvan yli (naisen nyrkki ei ole koverrettu).
                loop_q = None
                for q in (0.42, 0.3, 0.2, 0.1, 0.0):
                    T = Part()
                    thumb_loop(T, bvh_hand, f"hand_{side}", th_c, th_ax, th_pts, q)
                    if min(seg_dist(c, grip[0], grip[1], GRIP_HALF) for c in T.co) > GRIP_R + 0.002:
                        thumb_loop(P, bvh_hand, f"hand_{side}", th_c, th_ax, th_pts, q)
                        loop_q = q
                        break
                info[side] = dict(Fr=Fr, range=(n0, len(P.co)), plate=(n1, n2), grip=grip, loop_q=loop_q)
            ob = to_object(P, f"hanskat_{key}", rig, mats)
            keep.append(ob)
            checks[key] = (ob, info)
            report[key] = {"tris": sum(len(p.vertices) - 2 for p in ob.data.polygons), "verts": len(ob.data.vertices)}
        keep.append(rig)
        for o in new:
            if o is not rig:
                bpy.data.objects.remove(o, do_unlink=True)
    verify_geometry(checks)
    return keep, report, checks


def seg_dist(p, a, d, half):
    t = max(-half, min(half, (p - a).dot(d)))
    return (p - (a + d * t)).length


def verify_geometry(checks):
    """Omistajan rajat: ei sormipainoja, ei otekanavaan, läppä kämmenselän puolella ennen rystysiä."""
    fail = []
    for key, (ob, info) in checks.items():
        bad = [g.name for g in ob.vertex_groups if g.name.startswith("finger")]
        if bad:
            fail.append(f"{key}: sormiluiden painoja {bad}")
        co = [ob.matrix_world @ v.co for v in ob.data.vertices]
        for side, d in info.items():
            p0, dg = d["grip"]
            lo, hi = d["range"]
            m = min(seg_dist(co[i], p0, dg, GRIP_HALF) for i in range(lo, hi))
            d["grip_clear_mm"] = round((m - GRIP_R) * 1000, 1)
            if m < GRIP_R + 0.001:
                fail.append(f"{key} {side}: hanska otekanavassa ({d['grip_clear_mm']} mm)")
            Fr = d["Fr"]
            p_lo, p_hi = d["plate"]
            d["plate_past_knuckle_mm"] = round(max((co[i] - Fr["K"]).dot(Fr["a"]) for i in range(p_lo, p_hi)) * 1000, 1)
            d["plate_min_dorsal_mm"] = round(min((co[i] - (Fr["W"] + Fr["a"] * (co[i] - Fr["W"]).dot(Fr["a"]))).dot(Fr["dorsal"])
                                                 for i in range(p_lo, p_hi)) * 1000, 1)
            if d["plate_past_knuckle_mm"] > 0:
                fail.append(f"{key} {side}: läppä ulottuu rystysten yli")
            if d["plate_min_dorsal_mm"] < -2:
                fail.append(f"{key} {side}: läppä menee kämmenen puolelle ({d['plate_min_dorsal_mm']} mm)")
    if fail:
        raise RuntimeError("Hanskat rikkovat rajan: " + "; ".join(fail))


def export(keep):
    for o in bpy.context.scene.objects:
        o.select_set(o in keep)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT), export_format='GLB', use_selection=True,
        export_image_format='WEBP', export_image_quality=85,
        export_vertex_color='NAME', export_vertex_color_name='Color', export_all_vertex_colors=False,
        export_apply=False, export_skins=True, export_animations=False, export_morph=False, export_yup=True,
        export_cameras=False, export_lights=False,
    )


def ibms(path):
    """Luiden käänteiset sitomismatriisit nimen mukaan jokaisesta skinistä."""
    b = Path(path).read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    bin_ = b[20 + n + 8:]
    out = {}
    for sk in j.get("skins", []):
        acc = j["accessors"][sk["inverseBindMatrices"]]
        bv = j["bufferViews"][acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        for k, node in enumerate(sk["joints"]):
            out.setdefault(j["nodes"][node]["name"], []).append(struct.unpack_from("<16f", bin_, off + 64 * k))
    return j, out


def verify_glb(report):
    """Tiedoston solmut ja se, että luiden lepoasennot vastaavat vartalotiedostoja (peli sitoo nimen mukaan)."""
    j, g = ibms(OUT)
    names = [n["name"] for n in j["nodes"]]
    for key in ("hero", "pohja", "f", "tanakka", "hoikka"):
        assert f"hanskat_{key}" in names, key
    worst = 0.0
    for fname in FILES:
        _, b = ibms(ASSETS / fname)
        for bone, ms in b.items():
            if bone in g:
                worst = max(worst, min(max(abs(x - y) for x, y in zip(ms[0], m)) for m in g[bone]))
    report["ibm_max_diff"] = worst
    report["glb_kb"] = round(OUT.stat().st_size / 1024)
    report["materials"] = [m["name"] for m in j["materials"]]
    if worst > 1e-3:
        raise RuntimeError(f"Luiden lepoasento poikkeaa vartalotiedostosta ({worst})")


# ---------- esikatselu ----------
def preview(checks, folder):
    os.makedirs(folder, exist_ok=True)
    sc = bpy.context.scene
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items}
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x = sc.render.resolution_y = 800
    sc.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.58, 0.62, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.7
    sc.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", 'SUN'))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(40), math.radians(10), math.radians(30))
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 60
    sc.collection.objects.link(cam)
    sc.camera = cam
    shown = {}
    for fname, (rig_name, bodies) in FILES.items():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ASSETS / fname))
        new = [o for o in bpy.data.objects if o not in before]
        for key, mesh_names, _ in bodies:
            shown[key] = [o for o in new if o.type == 'MESH' and o.name.split(".")[0] in mesh_names[:1]]
        for o in new:
            o.hide_render = True
    black = bpy.data.materials["G_Nahka"].copy()
    black.name = "G_Nahka_musta"
    for n in list(black.node_tree.nodes):
        if n.type == 'BSDF_PRINCIPLED' and n.inputs["Base Color"].is_linked:
            mix = black.node_tree.nodes.new("ShaderNodeMix")
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1.0
            black.node_tree.links.new(n.inputs["Base Color"].links[0].from_socket, mix.inputs[6])
            mix.inputs[7].default_value = (*BLACK, 1)
            black.node_tree.links.new(mix.outputs[2], n.inputs["Base Color"])
    nahka = bpy.data.materials["G_Nahka"]
    for key, (ob, info) in checks.items():
        for o2, _ in checks.values():
            o2.hide_render = o2 is not ob
        for o in shown[key]:
            o.hide_render = False
        caps = []
        for side, d in info.items():
            p0, dg = d["grip"]
            bpy.ops.mesh.primitive_cylinder_add(radius=GRIP_R, depth=2 * GRIP_HALF, location=p0,
                                                rotation=dg.to_track_quat('Z', 'Y').to_euler())
            caps.append(bpy.context.object)
        for mat, label in ((nahka, "ruskea"), (black, "musta")):
            ob.data.materials[0] = mat
            for side, d in info.items():
                Fr = d["Fr"]
                tgt = Fr["W"] * 0.7 + Fr["E"] * 0.3
                out = (Fr["dorsal"] + V((0, 0, 0.1))).normalized()
                hand = (Fr["W"] + Fr["K"]) * 0.5
                views = {"selka": (tgt, out, 0.42), "edesta": (tgt, V((0, -1, 0.15)).normalized(), 0.42)}
                if label == "ruskea":
                    views["alta"] = (hand, V((0, -0.55, -1)).normalized(), 0.30)
                    views["kasi"] = (hand, (out + Fr["a"] * 0.35).normalized(), 0.24)
                for vn, (tg, vd, dist) in views.items():
                    cam.location = tg + vd * dist
                    tgt_ = tg
                    cam.rotation_euler = (tgt_ - cam.location).to_track_quat('-Z', 'Y').to_euler()
                    sc.render.filepath = str(Path(folder) / f"{key}_{side}_{label}_{vn}.png")
                    bpy.ops.render.render(write_still=True)
        ob.data.materials[0] = nahka
        for o in shown[key]:
            o.hide_render = True
        for c in caps:
            bpy.data.objects.remove(c, do_unlink=True)


def main():
    keep, report, checks = build()
    export(keep)
    verify_glb(report)
    for key, (ob, info) in checks.items():
        report[key].update({s: {k: d[k] for k in ("grip_clear_mm", "plate_past_knuckle_mm", "plate_min_dorsal_mm", "loop_q")}
                            for s, d in info.items()})
    print("GLOVES " + json.dumps(report))
    if PREVIEW:
        preview(checks, PREVIEW)


if not os.environ.get("KALEVALA_GLOVES_LIB"):
    main()

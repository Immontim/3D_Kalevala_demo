"""Nahkakengät sankareille: nilkkaan ulottuva kääntökenkä, rypytetty kärkisauma, pohjasauma, varsi säärikääreiden päällä
ja nilkkanauha solmuineen.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/shoes.py
Lähteet ovat valmiit hahmotiedostot (characters.glb, villagers_f.glb); niitä ei muuteta. Tulos assets/shoes.glb:
jokaiselle vartalolle oma skinnattu kappale `kengat_<avain>`: hero (char_hero_base) ja f (char_jousineito_base).
Kappaleet ovat luurankojen RIG_characters / RIG_f alla, luiden nimet samat kuin vartalotiedostossa, joten peli voi
sitoa kappaleen vartalon luurankoon kuten hansikkaat (fighter.ts: attachGloves). Kappale korvaa vanhan ohuen kuoren
`char_<hahmo>_shoes` (paljaan jalan muotoinen, varpaat näkyvät). Jos vartalon lepoasento muuttuu, aja tämä uudelleen.

Muoto: jalkaterän (z < FOOT_TOP) ja nilkan (ANKLE_Z) kuperat kuoret ihosta ja säärikääreistä, vokseliverkoksi
yhdistettynä ja silotettuna; varpaat ja jalkaholvi täyttyvät. Pohja painuu SOLE_Z:aan (hieman maan alle kuten vanha
kenkä). Varsi leikataan kaltevalla tasolla (takana COLLAR_BACK, edessä COLLAR_FRONT), joten se peittää kääreiden
alareunan (z 0,085). Yksi materiaali K_Nahka (hahmojen C_Leather × verteksiväri); sauma, nauha ja reunat ovat tummempia
verteksivärejä. SHOES-rivi: kolmiot, ihon väli ja läpimenot (iho / kääre) lepo- ja ääriasennoissa.
KALEVALA_PREVIEW=<kansio>: esikatselukuvat.

Tulos 2026-12-14 (noin minuutti): 702 kt, kengat_hero ja kengat_f kumpikin 5 551 kolmiota/pari, luiden lepoasento
vartalotiedostojen mukainen (ero 1e-5). Lepo ja kävely: 0 läpimenoa, iho vähintään 0,8 mm (nainen) / 1,2 mm (mies)
kengän sisällä. Miehellä nilkka ylös: kääre nousee varren etureunan yli enintään 14 mm; nilkka alas ja syöksy: 2–3
ihoverteksiä nilkan takana kääreen alla (ei näy). Nainen: 0 kaikissa asennoissa.
"""
import json
import math
import os
import struct
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

ASSETS = Path(__file__).resolve().parents[2] / "assets"
OUT = Path(os.environ.get("KALEVALA_SHOES_OUT", ASSETS / "shoes.glb"))
PREVIEW = os.environ.get("KALEVALA_PREVIEW")

FILES = {
    "characters.glb": ("RIG_characters", [("hero", "char_hero_base")]),
    "villagers_f.glb": ("RIG_f", [("f", "char_jousineito_base")]),
}

TILE = 0.2              # nahkatekstuurin ruutu metreinä (vanha kenkä 0,2)
FOOT_TOP = 0.088        # jalkaterän kuori: pinnat tämän alla
ANKLE_Z = (0.05, 0.15)  # nilkan kuori (iho ja säärikääreet)
VOXEL = 0.0035
GAP = 0.0035            # nahan etäisyys ihosta / kääreistä
MIN_GAP = 0.0025        # tarkistuksen alaraja lepoasennossa
SOLE_Z = -0.005         # pohja maan alla kuten vanhassa kengässä
TOE_PUSH = 0.012        # kärkeä venytetään eteen, ettei kenkä ole varpaiden muotoinen
TOE_SPRING = 0.006      # kärjen nousu maasta
COLLAR_BACK = 0.135     # varren yläreuna kantapään takana
COLLAR_FRONT = 0.118    # ja nilkan edessä
TRIS_SHOE = 1150
        # kuoren kolmiot / kenkä

COL_BODY, COL_SOLE, COL_WELT, COL_ROLL, COL_SEAM, COL_PLEAT, COL_LACE = 0.86, 0.48, 0.50, 0.58, 0.62, 0.80, 0.30

POSES = {               # char_modular_check.py:n kävely + nilkka. Pelissä jalkaterä kääntyy säären suhteen noin ±0,4 rad
                        # (fighter.ts: foot = slerp(sääri, lepo, 0,7)).
    "rest": [],
    "walk": [("thigh_L", "X", -0.6), ("shin_L", "X", 0.4), ("thigh_R", "X", 0.45), ("shin_R", "X", 0.7)],
    "toe_up": [("foot_L", "X", -0.35), ("foot_R", "X", -0.35)],
    "toe_down": [("foot_L", "X", 0.45), ("foot_R", "X", 0.45)],
    "lunge": [("thigh_L", "X", -1.0), ("shin_L", "X", 1.1), ("foot_L", "X", -0.3), ("thigh_R", "X", 0.5),
              ("shin_R", "X", 0.3), ("foot_R", "X", 0.5)],
}
AX = {"X": V((1, 0, 0)), "Y": V((0, 1, 0)), "Z": V((0, 0, 1))}


class Part:
    def __init__(self):
        self.co, self.w, self.col, self.faces, self.uvs = [], [], [], [], []

    def v(self, p, w, col):
        self.co.append(V(p))
        self.w.append(w)
        self.col.append(col)
        return len(self.co) - 1

    def f(self, idx, uv):
        self.faces.append(list(idx))
        self.uvs.append(uv)


# ---------- lähdevartalo ----------
def leg_data(body, side):
    """Saman puolen jalan verteksit (maailma), painot ja pinnat alle 0,2 m:n korkeudelta."""
    s = 1 if side == "L" else -1
    leg = {f"thigh_{side}", f"shin_{side}", f"foot_{side}"}
    gi = {g.index: g.name for g in body.vertex_groups}
    me = body.data
    mw = body.matrix_world
    co = [mw @ v.co for v in me.vertices]
    ws = []
    ok = []
    for v, c in zip(me.vertices, co):
        w = {gi[g.group]: g.weight for g in v.groups if g.weight > 0}
        ws.append(w)
        ok.append(c.z < 0.2 and c.x * s > 0.02 and sum(x for b, x in w.items() if b in leg) > 0.5)
    polys = [tuple(p.vertices) for p in me.polygons if all(ok[i] for i in p.vertices)]
    skin = [False] * len(co)
    for p in me.polygons:
        if me.materials[p.material_index].name.startswith("C_Skin"):
            for i in p.vertices:
                skin[i] = True
    return co, ws, ok, polys, skin


def weight_source(co, ws, polys):
    """Painot lähimmästä vartalon pinnasta (iho tai kääre), pinnan kulmien painoista interpoloituna. Kenkä seuraa
    silloin täsmälleen sitä pintaa, jonka päällä se on. Kokeiltu ja hylätty (2026-12-14): k-lähimmät verteksit, varren
    paino sääreen tai jalkaterään (jäykkä kenkä) – kaikki lisäsivät läpimenoja nilkan ääriasennoissa."""
    bvh = BVHTree.FromPolygons(co, polys)

    def at(p):
        hit, _, fi, _ = bvh.find_nearest(p)
        idx = polys[fi]
        bary = poly_3d_calc([co[i] for i in idx], hit)
        acc = {}
        for i, f in zip(idx, bary):
            for b, x in ws[i].items():
                acc[b] = acc.get(b, 0.0) + x * f
        acc = {b: x for b, x in acc.items() if x > 0.01}
        s = sum(acc.values()) or 1.0
        return {b: x / s for b, x in acc.items()}
    return at


# ---------- kuori ----------
def hull_into(bm, pts):
    vs = [bm.verts.new(p) for p in pts]
    res = bmesh.ops.convex_hull(bm, input=vs)
    drop = {v for v in res["geom_interior"] + res["geom_unused"] if isinstance(v, bmesh.types.BMVert)}
    bmesh.ops.delete(bm, geom=list(drop), context='VERTS')


def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)


def shell(co, ok, polys, side):
    """Jalkaterän ja nilkan kuperista kuorista yhtenäinen, silotettu kenkä (suljettu, ennen vartta)."""
    pts = [co[i] for i in range(len(co)) if ok[i]]
    foot = [p for p in pts if p.z < FOOT_TOP]
    ankle = [p for p in pts if ANKLE_Z[0] < p.z < ANKLE_Z[1]]
    bm = bmesh.new()
    hull_into(bm, foot)
    hull_into(bm, ankle)
    me = bpy.data.meshes.new("kuori")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("kuori", me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("vox", 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = VOXEL
    m = ob.modifiers.new("sile", 'SMOOTH')
    m.factor = 0.6
    m.iterations = 8
    apply_mods(ob)

    # Kärjen venytys eteen (-Y), kärjen nousu ja nahan väli. Kärki = etummaiset 30 % jalkaterästä.
    me = ob.data
    ys = [v.co.y for v in me.vertices]
    y0, y1 = min(ys), max(ys)
    for v in me.vertices:
        t = max(0.0, (y0 + 0.3 * (y1 - y0) - v.co.y) / (0.3 * (y1 - y0)))
        v.co.y -= TOE_PUSH * t * t
        v.co += v.normal * GAP
    for v in me.vertices:
        v.co.z = max(v.co.z, SOLE_Z)
    # Kärjen nousu vain varpaiden edessä, jotta varpaat eivät tule pohjan läpi.
    toe_y = min(p.y for p in foot)
    for v in me.vertices:
        t = max(0.0, (toe_y - v.co.y) / max(toe_y - (y0 - TOE_PUSH), 1e-3))
        v.co.z += TOE_SPRING * min(1.0, t) ** 2
    # Varsi: kalteva leikkaus, edestä matalampi.
    s = 1 if side == "L" else -1
    xs = [v.co.x for v in me.vertices]
    cx = (min(xs) + max(xs)) / 2
    ay0 = min(p.y for p in ankle)
    ay1 = max(p.y for p in ankle)
    slope = (COLLAR_BACK - COLLAR_FRONT) / max(ay1 - ay0, 0.05)
    nrm = V((0, -slope, 1)).normalized()
    p0 = V((cx, ay1, COLLAR_BACK))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p0, plane_no=nrm, clear_outer=True)
    bm.to_mesh(me)
    bm.free()
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    m = ob.modifiers.new("dec", 'DECIMATE')
    m.ratio = min(1.0, TRIS_SHOE / max(tris, 1))
    m.use_collapse_triangulate = True
    apply_mods(ob)
    # Väli ihoon ja kääreisiin vasta karsitusta verkosta: liian lähellä tai sisällä oleva verteksi työnnetään ulos.
    me = ob.data
    bvh = BVHTree.FromPolygons(co, polys)
    for _ in range(2):
        for v in me.vertices:
            if v.co.z < SOLE_Z + 0.002:
                continue
            hit, n, _, d = bvh.find_nearest(v.co)
            if hit is None:
                continue
            out = (v.co - hit).dot(n)
            if out < MIN_GAP + 0.0007:
                v.co += n * (MIN_GAP + 0.0007 - out)
        me.update()
    return ob, (p0, nrm), s


def chain_loops(bm, edges):
    """Reunat järjestettyinä silmukoiksi (pisin ensin)."""
    adj = {}
    for e in edges:
        a, b = e.verts
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)
    seen, loops = set(), []
    for start in adj:
        if start in seen:
            continue
        loop, prev, cur = [start], None, start
        seen.add(start)
        while True:
            nxt = [x for x in adj[cur] if x is not prev and x not in seen]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
            seen.add(cur)
            loop.append(cur)
        loops.append([v.co.copy() for v in loop])
    loops.sort(key=len, reverse=True)
    return loops


def resample(loop, n, smooth=2):
    L = len(loop)
    seg = [(loop[(i + 1) % L] - loop[i]).length for i in range(L)]
    tot = sum(seg)
    out, acc, i = [], 0.0, 0
    for k in range(n):
        target = tot * k / n
        while acc + seg[i] < target:
            acc += seg[i]
            i += 1
        f = (target - acc) / max(seg[i], 1e-9)
        out.append(loop[i].lerp(loop[(i + 1) % L], f))
    for _ in range(smooth):
        out = [(out[k - 1] + out[k] * 2 + out[(k + 1) % n]) / 4 for k in range(n)]
    return out


def ring_dir(pts):
    """Kierto vastapäivään ylhäältä katsottuna (+Z)."""
    a = sum(pts[k].x * pts[(k + 1) % len(pts)].y - pts[(k + 1) % len(pts)].x * pts[k].y for k in range(len(pts)))
    return pts if a > 0 else pts[::-1]


# ---------- yksityiskohdat ----------
def tube(P, path, rad, col, wsrc, closed, outward=None, sides=6, flat=1.0, caps=True):
    """Putki pisteiden kautta. outward(i) antaa poikkileikkauksen 'ylös'-suunnan (litteä nauha); muuten satunnainen."""
    n = len(path)
    rings = []
    uvlen = [0.0]
    for i in range(1, n):
        uvlen.append(uvlen[-1] + (path[i] - path[i - 1]).length)
    for i, p in enumerate(path):
        if closed:
            t = (path[(i + 1) % n] - path[i - 1]).normalized()
        else:
            t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        up = outward(i) if outward else V((0, 0, 1))
        n1 = (up - t * up.dot(t))
        n1 = n1.normalized() if n1.length > 1e-6 else t.orthogonal().normalized()
        n2 = t.cross(n1)
        w = wsrc(p)
        rings.append([P.v(p + n1 * (rad * flat * math.cos(a)) + n2 * (rad * math.sin(a)), w, col)
                      for a in (2 * math.pi * k / sides for k in range(sides))])
    segs = n if closed else n - 1
    for i in range(segs):
        a, b = rings[i], rings[(i + 1) % n]
        va, vb = uvlen[i] / TILE, (uvlen[i] + (path[(i + 1) % n] - path[i]).length) / TILE
        for k in range(sides):
            k2 = (k + 1) % sides
            # kiertosuunta ulospäin: (a[k2] - a[k]) × (b[k] - a[k]) = kehän suunta × putken suunta = säde
            P.f([a[k], a[k2], b[k2], b[k]], [(k / sides * 0.1, va), (k2 / sides * 0.1, va), (k2 / sides * 0.1, vb),
                                              (k / sides * 0.1, vb)])
    if not closed and caps:
        c0 = P.v(path[0] - (path[1] - path[0]).normalized() * rad * 0.4, wsrc(path[0]), col)
        c1 = P.v(path[-1] + (path[-1] - path[-2]).normalized() * rad * 0.4, wsrc(path[-1]), col)
        for k in range(sides):
            k2 = (k + 1) % sides
            P.f([rings[0][k2], rings[0][k], c0], [(0, 0)] * 3)
            P.f([rings[-1][k], rings[-1][k2], c1], [(0, 0)] * 3)


def surface_point(bvh, origin, direction, lift):
    hit, n, _, _ = bvh.ray_cast(origin, direction, 1.0)
    if hit is None:
        return None, None
    return hit + n * lift, n


def details(P, shoe_me, side, wsrc, cut):
    """Varren reunarulla, pohjasauma, kärkisauma rypytyksineen ja nilkkanauha solmuineen."""
    s = 1 if side == "L" else -1
    bvh = BVHTree.FromPolygons([v.co for v in shoe_me.vertices], [tuple(p.vertices) for p in shoe_me.polygons])
    cos = [v.co for v in shoe_me.vertices]
    bm = bmesh.new()
    bm.from_mesh(shoe_me)
    # 1) varren reunarulla
    collar = ring_dir(resample(chain_loops(bm, [e for e in bm.edges if e.is_boundary])[0], 36, 2))
    ctr = sum(collar, V()) / len(collar)
    tube(P, collar, 0.0032, COL_ROLL, wsrc, True, outward=lambda i: (collar[i] - ctr).normalized(), flat=0.8, sides=5)
    # 2) pohjasauma: poikkileikkaus z = SOLE_Z + 0.009
    zc = SOLE_Z + 0.009
    res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=V((0, 0, zc)), plane_no=V((0, 0, 1)))
    cut_e = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
    welt = ring_dir(resample(chain_loops(bm, cut_e)[0], 40, 1))
    wc = sum(welt, V()) / len(welt)
    welt = [p + (p - wc).normalized() * 0.0012 for p in welt]
    tube(P, welt, 0.0028, COL_WELT, wsrc, True, outward=lambda i: V((0, 0, 1)), flat=1.0, sides=4)
    bm.free()
    # Jalan akseli: kantapää -> kärki (ylhäältä katsottuna)
    toe = min(cos, key=lambda c: c.y)
    heel = max(cos, key=lambda c: c.y)
    fwd = V((toe.x - heel.x, toe.y - heel.y, 0)).normalized()
    across = V((0, 0, 1)).cross(fwd).normalized()       # vasemmalle jalan suunnasta katsottuna
    length = (V((toe.x, toe.y, 0)) - V((heel.x, heel.y, 0))).length
    axis_x = lambda t: V((heel.x, heel.y, 0)) + fwd * (length * t)
    # 3) kärkisauma: kärjestä pohjasaumalta päälle ja nilkkaa kohti, rypytetty. Keskilinja = kengän leveyden keskikohta.
    def mid(t):
        c = axis_x(t)
        sl = [p for p in cos if abs((V((p.x, p.y, 0)) - c).dot(fwd)) < 0.007 and p.z > zc]
        if not sl:
            return c
        ds = [(V((p.x, p.y, 0)) - c).dot(across) for p in sl]
        return c + across * ((min(ds) + max(ds)) / 2)
    seam = []
    tip = mid(0.97)
    for z in (zc + 0.006, zc + 0.017):
        o = tip + fwd * 0.08 + V((0, 0, z))
        p, _ = surface_point(bvh, o, -fwd, 0.0008)
        if p:
            seam.append(p)
    top_t = []
    for k in range(11):
        t = 0.975 - 0.36 * k / 10
        c = mid(t)
        p, _ = surface_point(bvh, c + V((0, 0, 0.3)), V((0, 0, -1)), 0.0008)
        if p:
            top_t.append((t, c, p))
    seam += [p for _, _, p in top_t]
    seam = [seam[0]] + [(seam[i - 1] + seam[i] * 2 + seam[i + 1]) / 4 for i in range(1, len(seam) - 1)] + [seam[-1]]
    tube(P, seam, 0.0022, COL_SEAM, wsrc, False, flat=0.7, sides=5)
    # rypytys: lyhyet viistot pullistumat sauman molemmin puolin kärjen yläpinnalla
    for t, c, _ in top_t[1:-2]:
        for sgn in (1, -1):
            pts = []
            for j in range(3):
                off = sgn * (0.004 + 0.012 * j / 2)
                p, _ = surface_point(bvh, c - fwd * (0.010 * j / 2) + across * off + V((0, 0, 0.3)), V((0, 0, -1)), 0.0004)
                if p:
                    pts.append(p)
            if len(pts) == 3:
                tube(P, pts, 0.0019, COL_PLEAT, wsrc, False, flat=0.6, sides=4)
    # 4) nilkkanauha: kiertää varren alla, solmu nilkan ulkosivulla edessä, kaksi roikkuvaa päätä
    p0, nrm = cut
    ring = []
    N = 36
    for k in range(N):
        a = 2 * math.pi * k / N
        d = V((math.cos(a), math.sin(a), 0))
        # korkeus seuraa vartta 2,2 cm reunan alla
        base = V((ctr.x, ctr.y, 0))
        tmp = base + d * 0.06
        zcut = p0.z - ((tmp.x - p0.x) * nrm.x + (tmp.y - p0.y) * nrm.y) / nrm.z
        o = base + d * 0.2 + V((0, 0, zcut - 0.022))
        p, n = surface_point(bvh, o, -d, 0.0016)
        if p:
            ring.append(p)
    ring = ring_dir(resample(ring, 32, 2))
    tube(P, ring, 0.0032, COL_LACE, wsrc, True, outward=lambda i: (ring[i] - V((ctr.x, ctr.y, ring[i].z))).normalized(),
         flat=0.55, sides=4)
    # solmu: nauhan piste, joka on edessä ulkosivulla (−Y ja ulos x:n suuntaan)
    want = V((0.55 * s, -0.83, 0)).normalized()
    kp = max(ring, key=lambda p: (p - V((ctr.x, ctr.y, p.z))).normalized().dot(want))
    kout = (kp - V((ctr.x, ctr.y, kp.z))).normalized()
    knot = kp + kout * 0.003
    bm2 = bmesh.new()
    bmesh.ops.create_uvsphere(bm2, u_segments=8, v_segments=5, radius=0.0052,
                              matrix=Matrix.Translation(knot) @ Matrix.Diagonal((1.0, 1.0, 0.8, 1.0)))
    base_i = len(P.co)
    for v in bm2.verts:
        P.v(v.co, wsrc(v.co), COL_LACE)
    for f in bm2.faces:
        P.f([base_i + v.index for v in f.verts], [(0, 0)] * len(f.verts))
    bm2.free()
    # roikkuvat päät: lähtevät solmusta, kaartuvat alas kengän pintaa myöten
    for spread, ln in ((0.45, 0.055), (-0.35, 0.045)):
        side_dir = V((0, 0, 1)).cross(kout).normalized()
        pts = [knot + kout * 0.003]
        for j in range(1, 7):
            f = j / 6
            guess = knot + side_dir * (spread * 0.02 * f) + V((0, 0, -ln * f)) + kout * 0.02
            p, _ = surface_point(bvh, guess, -kout, 0.0024)
            if p is None:
                p = knot + side_dir * (spread * 0.02 * f) + V((0, 0, -ln * f)) + kout * 0.004
            pts.append(p)
        pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
        tube(P, pts, 0.0028, COL_LACE, wsrc, False, flat=0.55, sides=4,
             outward=lambda i, pts=pts: kout)
    return dict(toe=toe, heel=heel, collar_z=(min(c.z for c in collar), max(c.z for c in collar)))


def shell_to_part(P, me, wsrc):
    base = len(P.co)
    for v in me.vertices:
        P.v(v.co, wsrc(v.co), COL_SOLE if v.co.z < SOLE_Z + 0.003 else COL_BODY)
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [i for i in range(3) if i != ax]
        P.f([base + i for i in p.vertices], [(me.vertices[i].co[a] / TILE, me.vertices[i].co[b] / TILE) for i in p.vertices])


# ---------- materiaali ja kappale ----------
def to_object(P, name, rig, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(c) for c in P.co], [], P.faces)
    me.materials.append(mat)
    uv = me.uv_layers.new(name="UVMap")
    for p, uvs in zip(me.polygons, P.uvs):
        for k in range(p.loop_total):
            uv.data[p.loop_start + k].uv = uvs[k]
    col = me.color_attributes.new("Color", 'BYTE_COLOR', 'CORNER')
    for p in me.polygons:
        for li in range(p.loop_start, p.loop_start + p.loop_total):
            c = P.col[me.loops[li].vertex_index]
            col.data[li].color = (c, c * 0.96, c * 0.93, 1.0)
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(70))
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


# ---------- tarkistus ----------
def set_pose(rig, name):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
    for bone, ax, ang in POSES[name]:
        pb = rig.pose.bones[bone]
        head = pb.head.copy()
        pb.matrix = Matrix.Translation(head) @ Matrix.Rotation(ang, 4, AX[ax]) @ Matrix.Translation(-head) @ pb.matrix
        bpy.context.view_layer.update()


def evaluated(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    me = e.to_mesh()
    co = [e.matrix_world @ v.co for v in me.vertices]
    polys = [tuple(p.vertices) for p in me.polygons]
    e.to_mesh_clear()
    return co, polys


def check(rig, body, shoe, shell_count, side_masks, cut_info):
    """Vartalon jalkaverteksit, jotka jäävät kengän ulkopuolelle varren alla (läpimeno), ja ihon pienin väli."""
    out = {}
    for pose in POSES:
        set_pose(rig, pose)
        sco, spolys = evaluated(shoe)
        shell_polys = [p for p in spolys if max(p) < shell_count]
        bvh = BVHTree.FromPolygons(sco, shell_polys)
        bco, _ = evaluated(body)
        poke, worst, mind, where = {True: 0, False: 0}, {True: 0.0, False: 0.0}, 1.0, []
        for side, mask in side_masks.items():
            # Säteet sääriluun kehyksessä: varren suu on auki säären suuntaan, muihin suuntiin kenkä on umpinainen.
            pb = rig.pose.bones[f"shin_{side}"]
            down = (rig.matrix_world @ pb.tail - rig.matrix_world @ pb.head).normalized()
            e1 = down.orthogonal().normalized()
            e2 = down.cross(e1)
            rays = [down] + [e1 * math.cos(a) + e2 * math.sin(a) for a in (k * math.pi / 4 for k in range(8))]
            # kantaverteksit, jotka ovat lepoasennossa vähintään 1 cm varren reunan alapuolella
            for i, is_skin in mask:
                p = bco[i]
                hit, n, _, d = bvh.find_nearest(p)
                if hit is None:
                    continue
                # Sisällä, jos säde osuu kenkään alaspäin ja joka vaakasuuntaan (varsi on auki vain ylös).
                inside = all(bvh.ray_cast(p, r, 1.0)[0] is not None for r in rays)
                if inside:
                    if is_skin:
                        mind = min(mind, d)
                else:
                    poke[is_skin] += 1
                    worst[is_skin] = max(worst[is_skin], d)
                    if len(where) < 4:
                        where.append(("iho" if is_skin else "kaare", [round(x, 3) for x in p]))
        out[pose] = {"iho_lapi": poke[True], "iho_mm": round(worst[True] * 1000, 1), "kaare_lapi": poke[False],
                     "kaare_mm": round(worst[False] * 1000, 1), "pienin_vali_mm": round(mind * 1000, 1)}
        if where:
            out[pose]["missa"] = where
    set_pose(rig, "rest")
    return out


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    keep, report, objs = [], {}, {}
    mat = None
    for fname, (rig_name, bodies) in FILES.items():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ASSETS / fname))
        new = [o for o in bpy.data.objects if o not in before]
        rig = next(o for o in new if o.type == 'ARMATURE' and len(o.data.bones) > 10)
        rig.name = rig.data.name = rig_name
        if mat is None:
            mat = next(m for m in bpy.data.materials if m.name.startswith("C_Leather")).copy()
            mat.name = "K_Nahka"
        for key, body_name in bodies:
            body = next(o for o in new if o.type == 'MESH' and o.name.split(".")[0] == body_name)
            set_pose(rig, "rest")
            P = Part()
            masks, info = {}, {}
            shells = []
            for side in ("L", "R"):
                co, ws, ok, polys, skin = leg_data(body, side)
                wsrc = weight_source(co, ws, polys)
                sh, cut, _ = shell(co, ok, polys, side)
                shells.append((side, sh, cut, wsrc, co, ok, skin))
            # kuoret ensin (tarkistus mittaa vain niitä), sitten yksityiskohdat
            for side, sh, cut, wsrc, co, ok, skin in shells:
                shell_to_part(P, sh.data, wsrc)
            shell_count = len(P.co)
            for side, sh, cut, wsrc, co, ok, skin in shells:
                info[side] = details(P, sh.data, side, wsrc, cut)
                p0, nrm = cut
                masks[side] = [(i, skin[i]) for i in range(len(co)) if ok[i] and (co[i] - p0).dot(nrm) < -0.012 and co[i].z > SOLE_Z + 0.004]
                bpy.data.objects.remove(sh, do_unlink=True)
            ob = to_object(P, f"kengat_{key}", rig, mat)
            keep.append(ob)
            objs[key] = (ob, body, rig, info)
            report[key] = {"tris": sum(len(p.vertices) - 2 for p in ob.data.polygons), "verts": len(ob.data.vertices),
                           "pose": check(rig, body, ob, shell_count, masks, info),
                           "kauluri_z": {s: [round(x, 3) for x in d["collar_z"]] for s, d in info.items()}}
        keep.append(rig)
        for o in new:
            if o is not rig and o.name.split(".")[0] != (bodies[0][1]):
                bpy.data.objects.remove(o, do_unlink=True)
    return keep, report, objs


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
    j, g = ibms(OUT)
    names = [n["name"] for n in j["nodes"]]
    for fname, (_, bodies) in FILES.items():
        for key, _ in bodies:
            assert f"kengat_{key}" in names, key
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
def preview(objs, folder):
    os.makedirs(folder, exist_ok=True)
    sc = bpy.context.scene
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items}
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x = sc.render.resolution_y = 700
    sc.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.58, 0.62, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sc.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", 'SUN'))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(40), math.radians(10), math.radians(30))
    sc.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=4)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 50
    sc.collection.objects.link(cam)
    sc.camera = cam
    views = {"etu": ((0.6, -1.3, 0.55), (0.12, -0.02, 0.10)), "sivu": ((1.5, -0.25, 0.32), (0.2, -0.03, 0.08)),
             "taka": ((0.5, 1.4, 0.5), (0.12, 0.0, 0.10)), "ylha": ((0.35, -0.55, 0.9), (0.15, -0.04, 0.05)),
             "sisa": ((-0.9, -0.9, 0.3), (0.0, -0.03, 0.08)), "koko": ((0.9, -3.6, 1.2), (0, 0, 0.85))}
    keys = list(objs)
    for key in keys:
        for k2 in keys:
            ob2, body2, _, _ = objs[k2]
            ob2.hide_render = body2.hide_render = k2 != key
        ob, body, rig, _ = objs[key]
        for pose in ("rest", "walk", "toe_up", "toe_down"):
            set_pose(rig, pose)
            for vn, (p, t) in views.items():
                if pose != "rest" and vn not in ("sivu", "taka", "etu"):
                    continue
                cam.location = V(p)
                cam.rotation_euler = (V(t) - V(p)).to_track_quat('-Z', 'Y').to_euler()
                sc.render.filepath = str(Path(folder) / f"{key}_{pose}_{vn}.png")
                bpy.ops.render.render(write_still=True)
        set_pose(rig, "rest")


def main():
    keep, report, objs = build()
    export(keep)
    verify_glb(report)
    print("SHOES " + json.dumps(report))
    if PREVIEW:
        preview(objs, PREVIEW)


if not os.environ.get("KALEVALA_SHOES_LIB"):
    main()

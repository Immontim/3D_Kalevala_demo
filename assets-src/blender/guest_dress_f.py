"""Muorin ja matkanaisen kankaat uusiksi: paita, helma, esiliina, vyö, säärikääreet ja muorin hartiahuivi.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/guest_dress_f.py -- [muori] [matkanainen] [vie] [kuvat] [asennot]
  vie      kirjoittaa assets/<hahmo>.glb (muuten tulos jää korttikansioon)
  kuvat    katselmuskuvat valmiista GLB:stä; asento=k_idle, asu=2, ryostetty, zoom=asento:luu:dx,dy,dz:suunta:matka, kansio=
  asennot  kopioi pelistä luetut asennot tiedostoon guest_poses_f.json

Pohja on aina GLB ennen uusia vaatteita (git e96681e, assets-src/cards/kyla/pohja). Vaateosat rakennetaan kylän naisten
työkaluilla (folk_dress_f.py = F), viedään väliaikaiseen GLB:hen ja vaihdetaan pohjan solmuihin (glb_splice.py). Vartalo, esineet,
luut ja leikkeet eivät muutu. Hameen ja esiliinan 14 muotoavainta lasketaan vanhan hameen liikkeestä: uusi kangas kulkee
leikkeissä samaa rataa. Kudokset ovat harmaita ja niiden keskikirkkaus on sama kuin vanhoilla, koska peli värjää materiaalit.
Millimetrit, etu -Y, hahmon vasen +X.
"""
import json
import math
import os
import struct
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace as NS

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import folk_dress as K
import folk_dress_f as F
import glb_splice
import pohja_dress as P
from folk_dress import LINEN, TRIM, WOOL, WRAPS, Part, rings
from pohja_dress import PI, TAU, lerp, pose, smooth, unit, wave

ROOT = HERE.parents[1]
CARD = ROOT / "assets-src/cards/kyla"
ARGS = P.ARGS
OUT = Path(next((a[7:] for a in ARGS if a.startswith("kansio=")), CARD / "blender_mvf"))
POSES = HERE / "guest_poses_f.json"
BASE_COMMIT = "e96681e"

# Vartalon poikkileikkaukset: korkeus, puolileveys, etupinnan y, takapinnan y (vanhasta mekosta mitattu, vyötäröltä kavennettu).
GUEST = {
    "muori": dict(
        zb=925, belt=(152, 163, -17), hem=175, low=118, wide=(334, -298, 332), pleats=11, seed=131, bright=1.28, heel=.36,
        shape=[(925, 151, -180, 128), (985, 155, -188, 122), (1040, 157, -184, 98), (1085, 161, -175, 90), (1130, 165, -152, 92), (1170, 166, -124, 92),
               (1205, 162, -101, 88), (1230, 152, -91, 82), (1250, 134, -85, 72), (1268, 107, -81, 60), (1282, 86, -78, 50), (1289, 76, -76, 44)]),
    "matkanainen": dict(
        zb=991, belt=(144, 146, -11), hem=205, low=150, wide=(342, -308, 340), pleats=13, seed=157, bright=1., heel=.8, kick=330, dent=(120, 110),
        shape=[(991, 145, -156, 120), (1050, 151, -166, 118), (1110, 148, -167, 92), (1165, 155, -165, 85), (1210, 162, -148, 88), (1250, 165, -124, 88),
               (1290, 161, -99, 84), (1318, 150, -88, 78), (1338, 133, -84, 70), (1355, 106, -80, 59), (1368, 85, -77, 49), (1376, 75, -75, 43)]),
}
NODES = {"muori": ("paita", "helma", "esiliina", "vyo", "kaareet", "huivi"), "matkanainen": ("paita", "helma", "esiliina", "vyo", "kaareet")}
NAMES = {WOOL: "V_Paallys", LINEN: "V_Paita", WRAPS: "V_Kaareet", TRIM: "T_Nauha"}
OLD_MEAN = {"V_Paallys": .609, "V_Paita": .676, "V_Kaareet": .832}      # vanhojen karttojen lineaarinen keskiarvo
FIGHT = ("rest", "guard", "windup", "strike", "block", "stagger", "rooted")
K.TILE[WOOL] = 360.


# ---------- nauha: pohjan oma kuva, rivi 0; peli siirtää riviä asun mukaan ----------
def band(part, Q, W, C, row, closed, flip=False, rev=False, width=None, v=None):
    R = np.concatenate([Q, Q[:, :1]], 1) if closed else Q
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=1), axis=-1).mean(0))]
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=-1).mean(1))]
    v = d / d[-1] if v is None else np.asarray(v, float)
    u = u / ((width or d[-1]) * 5.333)
    if closed:                                                 # rivien kuviot toistuvat kahdeksasosan välein
        u *= max(1, round(u[-1] * 8)) / 8 / u[-1]
    v = .035 + .18 * (1 - v if rev else v)
    part.grid(Q, W, C, TRIM, lambda i, j: (u[j], v[i]), closed, flip, "nauha")


F.band = K.band = band


# ---------- kudokset ----------
def wool_maps():
    """Kylän karkea toimikas 512 pikselissä: 96 lankaa / 360 mm, neutraali harmaa."""
    n = 512
    h, tone, ply, noise = K.weave(n, 96, 451, True)
    fuzz = noise(n)
    fibre = K.clamp(noise(180, 54) + .8 * fuzz - 1.5) + K.clamp(noise(54, 180) + .8 * fuzz - 1.5)
    dark = K.clamp(noise(156, 42) + .7 * noise(n // 2) - 1.5)
    k = .70 + .32 * h + .06 * tone + .035 * ply + .07 * fuzz + .03 * noise(9) + .30 * fibre - .12 * dark
    return np.repeat((k / k.mean())[..., None], 3, 2), 1.2 * h + .16 * ply + .26 * fuzz + .5 * fibre


def neutral(maps):
    rgb, h = maps
    return np.repeat((rgb.mean(-1) / rgb.mean())[..., None], 3, 2), h


def level(rgb, mean):
    """Kirkkaus niin, että lineaarinen keskiarvo on annettu. Palauttaa sRGB-tavut."""
    lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
    lo, hi = .2, 2.
    for _ in range(30):
        g = (lo + hi) / 2
        lo, hi = (g, hi) if lin(np.clip(rgb * g, 0, 1)).mean() < mean else (lo, g)
    return np.clip(rgb * g, 0, 1) * 255


SHAWL = dict(base=(.205, .232, .122), dark=(.062, .058, .046), ochre=(.50, .305, .085))
STRIPES = [(17, 33, "dark"), (49, 57, "ochre"), (72, 88, "dark"), (94, 97, "ochre")]      # mm reunasta


def shawl_maps():
    """Muorin huivi: raidat on kudottu kankaaseen. Kuvan v = matka huivin reunasta (360 mm)."""
    rgb, h = wool_maps()
    n = len(rgb)
    lin = rgb[..., 0] ** 2.0
    d = (np.arange(n) + .5) / n * 360
    thread = np.floor(d / 3.75) * 3.75 + 1.9                    # raita vaihtuu langan kohdalla
    col = np.array([SHAWL["base"]] * n)
    for a, b, c in STRIPES:
        col[(thread > a) & (thread < b)] = SHAWL[c]
    c = np.clip(lin[..., None] * col[:, None] * .60, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055) * 255, h


def materials(h):
    gain = GUEST[h]["bright"]
    m = {}
    for key, maps, rough in ((WOOL, wool_maps(), .95), (LINEN, neutral(K.linen()), .95), (WRAPS, neutral(K.wrap_maps()), .95)):
        name = NAMES[key]
        # Laskosten varjo on verteksiväreissä, jotka tummentavat keskimäärin 6 %: kartta kompensoi sen.
        mean = min(OLD_MEAN[name] * 1.06 * (gain if key == WOOL else 1), .86)
        m[name] = K.material(name, level(maps[0], mean), maps[1], rough)
    m["T_Nauha"] = bpy.data.materials.new("T_Nauha")            # pohjan oma jää voimaan (keep)
    if h == "muori":
        m["T_Kangas"] = K.material("T_Kangas", *shawl_maps(), .95)
    return m


# ---------- glTF: leikkeiden asennot ja muotoavainten hetket ----------
class Clips:
    """Lukee leikkeen luumatriisit suoraan GLB:stä, Blenderin akseleissa metreinä."""

    def __init__(self, path, names):
        self.js, self.bin = glb_splice.read(path)
        self.names = names
        J = self.js
        self.up = {c: i for i, n in enumerate(J["nodes"]) for c in n.get("children", [])}
        skin = J["skins"][0]
        self.joint = {J["nodes"][j]["name"]: j for j in skin["joints"]}
        ib = self.acc(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        self.ib = {J["nodes"][j]["name"]: ib[k] for k, j in enumerate(skin["joints"])}
        self.anim = {a["name"]: a for a in J["animations"]}
        self.C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])

    def acc(self, i):
        a = self.js["accessors"][i]
        v = self.js["bufferViews"][a["bufferView"]]
        n = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
        o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(self.bin, np.float32, a["count"] * n, o).reshape(a["count"], n).astype(float)

    def matrices(self, clip, t):
        J, S = self.js, {}
        A = self.anim[clip]
        for c in A["channels"]:
            p = c["target"]["path"]
            if p == "weights":
                continue
            s = A["samplers"][c["sampler"]]
            T, V = self.acc(s["input"])[:, 0], self.acc(s["output"])
            k = int(np.clip(np.searchsorted(T, t) - 1, 0, max(0, len(T) - 2)))
            f = np.clip((t - T[k]) / max(T[min(k + 1, len(T) - 1)] - T[k], 1e-9), 0, 1)
            a, b = V[k], V[min(k + 1, len(V) - 1)]
            if p == "rotation" and a @ b < 0:
                b = -b
            q = a + (b - a) * f
            S[c["target"]["node"], p] = q / np.linalg.norm(q) if p == "rotation" else q

        def local(i):
            n = J["nodes"][i]
            if "matrix" in n:
                return np.array(n["matrix"], float).reshape(4, 4).T
            x, y, z, w = S.get((i, "rotation"), n.get("rotation", (0, 0, 0, 1)))
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            M = np.eye(4)
            M[:3, :3] = R * np.array(S.get((i, "scale"), n.get("scale", (1, 1, 1))))
            M[:3, 3] = S.get((i, "translation"), n.get("translation", (0, 0, 0)))
            return M
        memo = {}

        def world(i):
            if i not in memo:
                memo[i] = (world(self.up[i]) if i in self.up else np.eye(4)) @ local(i)
            return memo[i]
        return np.array([self.C @ world(self.joint[b]) @ self.ib[b] @ self.C.T for b in self.names])

    def targets(self, node):
        """Muotoavaimen nimi -> (leike, hetki), jolla avain on täysillä."""
        n = next(i for i, x in enumerate(self.js["nodes"]) if x["name"] == node)
        names = self.js["meshes"][self.js["nodes"][n]["mesh"]]["extras"]["targetNames"]
        out = {}
        for clip, a in self.anim.items():
            for c in a["channels"]:
                if c["target"]["node"] == n and c["target"]["path"] == "weights":
                    s = a["samplers"][c["sampler"]]
                    T, V = self.acc(s["input"])[:, 0], self.acc(s["output"]).reshape(-1, len(names))
                    for k in range(len(T)):
                        i = int(np.argmax(V[k]))
                        if V[k, i] > .99:
                            out.setdefault(names[i], (clip, float(T[k])))
        assert list(sorted(out)) == sorted(names), out
        return [(q, *out[q]) for q in names]


# ---------- lähtöaineisto ----------
class Guest(F.Woman):
    """Kylän naisen vartalo, mutta vyöstä nousevat poimut ja painumat ovat selvempiä: matkaväen mekko on väljempi."""

    def dents(self, c, h, seed):
        return .65 * P.Body.dents(self, c, h, seed)

    def bodice(self, c, s, seed, off=0, wool=0.):
        return lerp(P.Body.bodice(self, c, s, seed, off, wool), K.Folk.bodice(self, c, s, seed, off, wool), .82)

    gain, tuck = 1., 0.

    def fold(self, c, t, soft=.8):
        return self.gain * super().fold(c, t, soft)

    def row(self, c, z, inset=0., ripple=0.):
        self.gain = 1.3                                        # syvemmät laskokset hameeseen, mekon yläosa ennallaan
        try:
            return super().row(c, z, inset + self.tuck, ripple)
        finally:
            self.gain = 1.

    def skirt_w(self, Q):
        """Taistelun pitkä askel: helma seuraa reisiä kylän hameita tiiviimmin ja takana oman puolen säärtä, joka koukistuu taakse."""
        x, y, z = Q[..., 0], Q[..., 1], Q[..., 2]
        a = .80 * smooth(self.zb - 30, self.zb * .56, z)
        L = smooth(-190, 190, x)
        s = self.cfg["heel"] * smooth(0, 210, np.abs(x)) * smooth(-120, 130, y) * smooth(self.b["shin_L"][2] + 200, self.cfg["hem"] + 10, z)
        kick = self.cfg.get("kick")
        if kick:                                               # takapotku: takahelma seuraa säärtä myös keskellä, puolet vaihtuvat leveällä vyöhykkeellä
            s = smooth(-120, 130, y) * smooth(self.b["shin_L"][2] + 260, self.cfg["hem"] - 40, z)
            half = 190 + (kick - 190) * s
            L, s = smooth(-1, 1, x / half), s * self.cfg["heel"]
        W = np.zeros(Q.shape[:-1] + (len(P.BONES),))
        W[..., P.BONES.index("hips")] = 1 - a
        for side, q in (("L", L), ("R", 1 - L)):
            k = s if kick else s * (x > 0 if side == "L" else x <= 0)
            W[..., P.BONES.index("thigh_" + side)] = a * q * (1 - k)
            W[..., P.BONES.index("shin_" + side)] = a * q * k
        if kick:                                               # viisi luuta neljään ilman hyppyä: pienin paino vähennetään kaikista
            W = np.maximum(0, W - np.sort(W, -1)[..., -5:-4])
            W /= W.sum(-1, keepdims=True)
        return W


def base_file(h):
    f = CARD / "pohja" / f"{h}.glb"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(subprocess.run(["git", "show", f"{BASE_COMMIT}:assets/{h}.glb"], cwd=ROOT, check=True, capture_output=True).stdout)
    return f


def coords(ob):
    a = np.zeros(len(ob.data.vertices) * 3, np.float32)
    (ob.data.shape_keys.key_blocks[0].data if ob.data.shape_keys else ob.data.vertices).foreach_get("co", a)
    return a.reshape(-1, 3).astype(float) * 1000


def load(h):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(base_file(h)))
    old = {}
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name.startswith(f"char_{h}_"):
            old[o.name.split(f"char_{h}_")[1].split(".")[0]] = o
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    rig.data.pose_position = "REST"
    for m in bpy.data.materials:
        m.name = {"V_Iho": "C_Skin", "V_Hius": "C_Hair"}.get(m.name, "old_" + m.name)
    for o in bpy.data.objects:
        if o is not rig:
            o.name = "old_" + o.name
    P.BONES[:] = [b.name for b in rig.data.bones]
    assert len(P.BONES) == 27
    cfg = dict(GUEST[h], sx=1., sy=1., mail=None, sleeve=("old_V_Paallys", "old_T_Nauha"), shoes=old["kengat"].name.split(".")[0], tint={}, pants=LINEN, leg="C_Skin")
    ns = NS(data=NS(bones=[NS(name=b.name, head_local=np.array(b.head_local)) for b in rig.data.bones]))
    skin = old["vartalo"]
    B = Guest(h, ns, (skin, old["paita"], skin), cfg)
    B.src, B.old, B.files, B.kk, B.cuffd = rig, old, {"shoes.glb": [old["kengat"]]}, 1., 0
    B.baseP, B.baseW = coords(skin), K.weights_of(skin, P.BONES)
    B.skin_arm = {}
    for s, sg in (("L", 1), ("R", -1)):
        q = np.nonzero((B.baseP[:, 0] * sg > 168) & (B.baseP[:, 2] < B.b["forearm_L"][2]))[0]
        B.skin_arm[s] = (B.baseP[q], B.baseW[q])
    B.shoe = K.shoe_shaft(B)
    B.clips = Clips(base_file(h), P.BONES)
    B.poses = {}
    for n, v in json.loads(POSES.read_text())[h].items():
        B.poses[n] = np.array([np.array(v[b]).reshape(4, 4) for b in P.BONES])
    return B


def item(B, node, mats=None):
    """Pohjan osan pinta puuna: paikat ja kolmiot."""
    o = B.old[node]
    names = [m.name for m in o.data.materials]
    X = coords(o)
    return X, [tuple(p.vertices) for p in o.data.polygons if not mats or names[p.material_index] in mats]


def press(B, part, items, gap=2., deep=30., reach=17., tags=None):
    """Kangas painuu hihnan, korun ja palmikon alle: verteksi siirtyy sisään esineen sisäpinnan taakse, ympäristö loivasti mukana.
    Kaksi kierrosta, koska normaalit kääntyvät."""
    for _ in range(2):
        X, N = part.arrays()[0], P.welded_normals([part])[0]
        N[:, 2] *= .5                                          # kangas painuu enimmäkseen vaakaan
        N = unit(N)
        use = np.ones(len(X), bool)
        if tags:
            use[:] = False
            use[[i for f, t in zip(part.F, part.T) if t in tags for i in f]] = True
        d = np.zeros(len(X))
        for V, Fs in items:
            t = BVHTree.FromPolygons(V.tolist(), Fs)
            for i in np.nonzero(use)[0]:
                o, n, s = Vector(X[i] + N[i] * gap), Vector(-N[i]), 0.
                while s < deep:                                # viimeinen osuma = esineen sisäpinta
                    q = t.ray_cast(o + n * (s + .05), n, deep - s)
                    if q[0] is None:
                        break
                    s += q[3] + .05
                    d[i] = max(d[i], s)
        k = np.nonzero(d > 0)[0]
        if len(k):
            r2 = ((X[:, None] - X[k][None]) ** 2).sum(-1)
            d = np.maximum(d, (d[k] * np.exp(-r2 / reach ** 2)).max(1)) * use
        i = 0
        for q in part.P:
            q -= N[i:i + len(q)] * d[i:i + len(q), None]
            i += len(q)
    return part


def blood(B):
    """Ryöstetyn veritahran yläosa. Alareunan pisarat jäävät pussituksen alle, jotta tahra ei litistä sitä."""
    X, Fs = item(B, "veri")
    return X, [f for f in Fs if X[list(f), 2].min() > B.zb + 105]


def stick(B, part, node, mats, reach, tags):
    """Kangas hihnan alla saa hihnan painot (ilman repun luuta), joten ne liikkuvat yhdessä."""
    o = B.old[node]
    X, Fs = blood(B) if node == "veri" else item(B, node, mats)
    W = K.weights_of(o, P.BONES)
    U = F.Under().raw(X, W, Fs)
    U.ready()
    rep = P.BONES.index("reppu")
    arm = [i for i, b in enumerate(P.BONES) if b.startswith(("upper_arm", "forearm", "hand"))]
    use = {i for f, t in zip(part.F, part.T) if t in tags for i in f}
    Z = part.arrays()[0]
    seam = Z[sorted({i for f, t in zip(part.F, part.T) if t == "hiha" for i in f})]      # hihan sauma pysyy kiinni
    i = 0
    part.W = [np.array(w) for w in part.W]
    for q, w in zip(part.P, part.W):
        for j in range(len(q)):
            if i + j in use:
                p, _, f, r = U.tree.find_nearest(Vector(q[j]))
                v = U.at(f, np.array(p))
                a = float(smooth(reach, reach * .35, r)) * (1 - min(1, 2 * v[rep]))
                v[rep] = 0
                a *= float(smooth(4, 20 if node == "veri" else 45, np.sqrt(((seam - q[j]) ** 2).sum(1).min())))
                if node != "veri":                             # hihnan käteen sidottu pää ei saa vetää mekon kylkeä mukaansa
                    a *= 1 - min(1, 2 * v[arm].sum())
                    v[arm] = 0
                else:
                    a *= float(smooth(.32, .16, v[arm].sum())) * float(smooth(135, 105, q[j][0]) * smooth(30, 0, q[j][1]))
                if a > 0 and v.sum() > 0:
                    w[j] = lerp(w[j], v / v.sum(), a)
        i += len(q)


def bed(part, V, gap, cap=40., wide=30., tags=None, rounds=5):
    """Kangas painuu korun alle pintanormaalin suuntaan. Harvakin verkko väistää, koska mitta otetaan korun pisteistä kolmioihin."""
    Fs = [f for f, t in zip(part.F, part.T) if not tags or t in tags]
    use = np.zeros(part.n)
    use[sorted({i for f in Fs for i in f})] = 1
    for _ in range(rounds):
        X, N = part.arrays()[0], P.welded_normals([part])[0]
        t = BVHTree.FromPolygons(X.tolist(), Fs)
        S, D = [], []
        for v in V:
            p, _, f, r = t.find_nearest(Vector(v))
            n = unit(N[list(Fs[f])].mean(0))
            need = gap - (v - np.array(p)) @ n
            if 0 < need < cap:
                S.append(np.array(p)), D.append(need)
        if not S:
            break
        u = np.maximum(0, np.linalg.norm(X[:, None] - np.array(S)[None], axis=-1) / wide - .5)
        m = (np.array(D) * np.exp(-(1.6 * u) ** 2)).max(1) * use
        i = 0
        for q in part.P:
            q -= N[i:i + len(q)] * m[i:i + len(q), None]
            i += len(q)


def yield_to(B, cloths, V, W, poses, bone, gap, cap, tags, wide=(55, 95), rounds=3, cy=0., most=None, low=None):
    """Kangas väistää esteen (käsi, hihansuu, hihna) kaikissa annetuissa asennoissa: este ja kangas viedään luun lepokehykseen, uloin
    pinta mitataan esteen kohdalta ja kangas painuu akselia kohti laajana, loivana painumana. Kaikki kerrokset saavat saman siirtymän."""
    b = P.BONES.index(bone)
    c = np.array([0, cy, 0.])
    for _ in range(rounds):
        X = np.concatenate([p.arrays()[0] for p in cloths])
        Wc = np.concatenate([p.arrays()[1] for p in cloths])
        Fs, n = [], 0
        for p in cloths:
            Fs += [tuple(i + n for i in f) for f, t in zip(p.F, p.T) if t in tags]
            n += p.n
        S, D = [], []
        for name in poses:
            M = B.poses[name]
            R, t = M[b][:3, :3], M[b][:3, 3] * 1000
            Y, H = (pose(X, Wc, M) - t) @ R, (pose(V, W, M) - t) @ R
            tree = BVHTree.FromPolygons(Y.tolist(), Fs)
            for h in H:
                d = (h - c) * [1, 1, 0]
                r = np.linalg.norm(d)
                d /= r
                o = Vector(c + [0, 0, h[2]] + d * 600)
                q = tree.ray_cast(o, Vector(-d), 600)
                if q[0] is not None and 0 < 600 - q[3] - r + gap < cap:
                    f = Fs[q[2]]
                    k = 1 / (np.linalg.norm(Y[list(f)] - np.array(q[0]), axis=1) + 1)
                    S.append((X[list(f)] * k[:, None]).sum(0) / k.sum()), D.append(600 - q[3] - r + gap)
        if not S:
            break
        S, D = np.array(S), np.array(D)
        if most:
            D = np.minimum(D, most)
        E = X[:, None] - S[None]
        u = np.maximum(0, np.hypot(np.hypot(E[..., 0], E[..., 1]) / wide[0], E[..., 2] / wide[1]) - .45)
        m = (D * np.exp(-(1.3 * u) ** 2)).max(1)
        if low:
            m = m * smooth(*low, X[:, 2])
        N = unit((X - c) * [1, 1, 0])
        i = 0
        for p in cloths:
            for q in p.P:
                q -= N[i:i + len(q)] * m[i:i + len(q), None]
                i += len(q)


def give_way(B, lin, cloths, room=0.):
    """Hame ja esiliina litteämmiksi käsien kohdalta. Ensin hame (room = tila esiliinalle), esiliina rakennetaan sen päälle suoraksi."""
    X, W, _ = lin.arrays()
    ix = sorted({i for f, t in zip(lin.F, lin.T) if t in ("pellava", "vuori") for i in f})
    V = [B.skin_arm[s][0][::2] for s in "LR"] + [X[ix][::2]]
    W = [B.skin_arm[s][1][::2] for s in "LR"] + [W[ix][::2]]
    V, W = np.concatenate(V), np.concatenate(W)
    calm = ["k_idle", "k_bend", "k_present"] + [f"k_kavely{i}" for i in range(8)]
    tags = ("helma", "esiliina")
    wide = B.cfg.get("dent", (55, 95))
    low = (400, 560)                                           # helmanauhat pysyvät suorina
    yield_to(B, cloths, V, W, [f"k_juoksu{i}" for i in range(8)], "hips", 2. + room, 130., tags, wide, rounds=1, most=70., low=low)
    yield_to(B, cloths, V, W, calm, "hips", 12. + room, 130., tags, wide, rounds=4, low=low)
    # Painuman jälkeen hame takaisin esiliinan alle, myös reunojen ja nauhan kohdalla.
    if len(cloths) < 2:
        return
    sk, ap = cloths
    V = ap.arrays()[0]
    bed(sk, V[V[:, 2] < B.zb - 25], 2.5, 45., 45., ("helma",), 6)


# ---------- varusteet uuteen paikkaan ----------
# Ryhmä: solmu, luu, valitseva x-väli (irrallisen palan keskikohta; None = saman luun loput, yrttikimppu), kulma vyöllä asteina (0 edessä, + hahmon vasemmalle).
CARRY = {"muori": [("pussit", "pussi_1", (-999, 999), 140), ("pussit", "pussi_2", (-999, -118), -122), ("pussit", "pussi_2", None, -11), ("puukko", "puukko", (-999, 999), -156)],
         "matkanainen": [("pussit", "pussi_1", (-999, 999), 132), ("puukko", "puukko", (-999, 999), -142)]}


def pieces(X, Fs):
    """Verteksin irrallisen palan numero (saumakaksoiskappaleet yhdistetään)."""
    k = np.unique(np.round(X, 1), axis=0, return_inverse=True)[1].ravel()
    up = list(range(k.max() + 1))

    def root(a):
        while up[a] != a:
            up[a] = up[up[a]]
            a = up[a]
        return a
    for f in Fs:
        for v in f[1:]:
            up[root(k[v])] = root(k[f[0]])
    return np.array([root(a) for a in k])


def group(B, node, bone, span):
    if span is None:
        W = K.weights_of(B.old[node], P.BONES)[:, P.BONES.index(bone)] > .5
        return W & ~group(B, node, bone, (-999, -118))
    X, Fs = item(B, node)
    c = pieces(X, Fs)
    W = K.weights_of(B.old[node], P.BONES)[:, P.BONES.index(bone)] > .5
    leather = np.zeros(len(X), bool)
    names = [m.name for m in B.old[node].data.materials]
    for p in B.old[node].data.polygons:
        leather[list(p.vertices)] |= names[p.material_index] != "old_C_Plain"
    keep = np.zeros(len(X), bool)
    for q in np.unique(c):
        m = c == q
        if W[m].all() and span[0] < X[m, 0].mean() < span[1] and (span[0] == -999 and span[1] == 999 or leather[m].all()):
            keep |= m
    return keep


def rot(axis, a):
    from mathutils import Matrix
    return np.array(Matrix.Rotation(a, 3, Vector(axis)))


def orbit(B, V, angle, cloth):
    """Jäykkä siirto (R, t): esine kiertää vyötä pitkin, kääntyy pinnan suuntaan, kallistuu hameen mukaan ja lepää kankaan päällä."""
    rx, ry, cy = B.cfg["belt"]
    c = np.array([0, cy, 0.])
    nrm = lambda p: unit(np.array([p[0] / rx ** 2, (p[1] - cy) / ry ** 2, 0]))
    m0 = V.mean(0)
    th = math.radians(angle)
    ray = np.array([math.sin(th), -math.cos(th), 0])
    on = c + ray / math.sqrt((ray[0] / rx) ** 2 + (ray[1] / ry) ** 2)
    n0, n1 = nrm(m0), nrm(on)
    turn = rot((0, 0, 1), math.atan2(n1[1], n1[0]) - math.atan2(n0[1], n0[0]))
    tan = np.cross([0, 0, 1.], n1)
    piv = np.array([m0[0], m0[1], B.zb])
    best = None
    for tilt in range(-16, 25, 2):
        R = rot(tan, -math.radians(tilt)) @ turn
        Y = (V - piv) @ R.T + [on[0], on[1], B.zb]
        need = []
        for p in Y:
            h = cloth.ray_cast(Vector(p + n1 * (400 - (p - on) @ n1)), Vector(-n1), 500)
            if h[0] is not None:
                g = (np.array(h[0]) - p) @ n1
                need.append(g + (-3 if abs(p[2] - B.zb) < 16 else 2.5))
        need = np.array(need)
        push = need.max()
        cost = (push - need).mean()
        if best is None or cost < best[0]:
            best = cost, R, np.array([on[0], on[1], B.zb]) + n1 * push - R @ piv
    return best[1:]


def carry(B, *cloths):
    """Siirtää vyöllä riippuvat esineet pois käsien tieltä; talteen jää verteksikohtainen siirto GLB:n paikkaukseen."""
    X, Fs, n = [], [], 0
    for p in cloths:
        X.append(p.arrays()[0])
        Fs += [tuple(i + n for i in f) for f, t in zip(p.F, p.T) if t not in ("hiha", "vuori", "nauha")]
        n += p.n
    cloth = BVHTree.FromPolygons(np.concatenate(X).tolist(), Fs)
    B.moves, B.start = [], {}
    for node, bone, span, angle in CARRY[B.h]:
        X = B.start.setdefault(node, item(B, node)[0])
        k = group(B, node, bone, span)
        R, t = orbit(B, X[k], angle, cloth)
        B.moves.append((node, k, R, t))
    for node, X in B.start.items():
        Y = X.copy()
        for q, k, R, t in B.moves:
            if q == node:
                Y[k] = X[k] @ R.T + t
        me = B.old[node].data
        (me.shape_keys.key_blocks[0].data if me.shape_keys else me.vertices).foreach_set("co", (Y * .001).astype(np.float32).ravel())


def patch(B, path):
    """Kirjoittaa siirrot valmiiseen GLB:hen: vain paikat ja normaalit muuttuvat."""
    J, b = glb_splice.read(path)
    b = bytearray(b)
    C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]])          # glTF -> Blender
    for node, X in B.start.items():
        side = {}
        for i, p in enumerate(np.round(X, 1)):
            side.setdefault(tuple(p), i)
        n = next(q for q in J["nodes"] if q.get("name") == f"char_{B.h}_{node}")
        for prim in J["meshes"][n["mesh"]]["primitives"]:
            at = {}
            for sem in ("POSITION", "NORMAL"):
                a = J["accessors"][prim["attributes"][sem]]
                v = J["bufferViews"][a["bufferView"]]
                assert a["componentType"] == 5126 and not v.get("byteStride")
                o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
                at[sem] = a, o, np.frombuffer(bytes(b[o:o + a["count"] * 12]), np.float32).reshape(-1, 3).astype(float) @ C.T
            Q, N = at["POSITION"][2] * 1000, at["NORMAL"][2]
            ix = np.array([side.get(tuple(p), -1) for p in np.round(Q, 1)])
            for i in np.nonzero(ix < 0)[0]:
                ix[i] = np.argmin(((X - Q[i]) ** 2).sum(1))
            assert np.abs(X[ix] - Q).max() < .2
            for q, k, R, t in B.moves:
                if q == node:
                    m = k[ix]
                    Q[m], N[m] = Q[m] @ R.T + t, N[m] @ R.T
            for sem, D in (("POSITION", Q * .001), ("NORMAL", N)):
                a, o, _ = at[sem]
                D = (D @ C).astype(np.float32)
                b[o:o + a["count"] * 12] = D.tobytes()
                if sem == "POSITION":
                    a["min"], a["max"] = [float(x) for x in D.min(0)], [float(x) for x in D.max(0)]
    text = json.dumps(J, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(b)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(b), b"BIN\0") + bytes(b))


# ---------- osat ----------
def body_part(B, cuff, rad, ring, out, bw, items, neck=True):
    """Mekon yläosa ja hihat, nauhat ja paidan pellava samaan solmuun."""
    part = Part()
    ends, _ = F.upper(B, part, WOOL, ring, rad)
    for s in "LR":
        th, fl = F.sleeve(B, part, s, ends[s], rad, cuff[s], WOOL)
        F.mouth(B, part, s, th, fl, rad, cuff[s], WOOL, 0, bw)
    if items:
        press(B, part, items, 3., 40., 24., ("runko", "hartia"))
    K.cavity(part, WOOL, .05)
    lin = Part()
    for s in "LR":
        F.undersleeve(B, lin, s, (1, 1, 1), cuff[s] - 12, out, 42, 41)
    U = F.Under(part)
    if neck:                                                   # muorilla huivi peittää kauluksen
        F.neckband(B, lin, U, ring, 0, 21)
        press(B, lin, [item(B, "korut")], 1., 25., 12., ("nauha",))
        stick(B, part, "nyytti", ("old_T_Nauha",), 60., ("runko", "hartia"))
        stick(B, part, "veri", None, 80., ("runko", "hartia"))    # ryöstetyn veritahra pysyy kankaan pinnalla
        # Kantonauha pysyy kankaan päällä myös kumarruksessa ja ojennuksessa; käteen sidottu pätkä jätetään pois.
        X, Fs = item(B, "nyytti", ("old_T_Nauha",))
        W = K.weights_of(B.old["nyytti"], P.BONES)
        ix = [i for i in sorted({i for f in Fs for i in f}) if W[i, [j for j, b in enumerate(P.BONES) if "arm" in b or "hand" in b]].sum() < .3]
        yield_to(B, [part], X[ix], W[ix], ["k_idle", "k_kavely3", "k_kavely7", "k_bend", "k_present"], "chest", 2., 40., ("runko", "hartia"), (26, 26), cy=-15.)
        bed(part, item(B, "korut")[0], -5., 25., 22., ("runko", "hartia"), 3)
        U = F.Under(part)
    F.standing(B, lin, U, ring if neck else lambda c: B.S1 - 6 - 12 * np.maximum(0, np.cos(TAU * np.asarray(c))) ** 4, (1, 1, 1), 6)
    return part, lin


def skirt(B, trim):
    """Hame vyön alta helmaan, kirjailtu nauha, käänne ja alushameen helma. Yläreuna jatkuu mekon pussituksen sisään: ehjä myös ilman vyötä."""
    part = Part()
    hem, top = B.cfg["hem"], B.zb - 8
    g = lambda z: float(np.clip((top - z) / (top - hem), 0, 1))
    seams = [int(np.argmin(np.abs(B.pleat_cols() - x))) for x in (.12, .38, .62, .88)]
    zs = np.r_[F.skirt_rows(B), top + 20, top + 34]
    inset = np.r_[np.zeros(len(zs) - 2), 2, 3]
    Q, C, W = [], [], []
    for z, i in zip(zs, inset):
        Q.append(B.row(B.pleat_cols(g(z)), z, i))
        C.append(np.clip(.89 + .15 * B.crease, .66, 1) * lerp(.66, 1, smooth(-8, 55, top - z)))
        W.append(B.skirt_w(Q[-1]))
    Q = np.array(Q)
    rings(part, Q, np.array(W), np.array(C), WOOL, K.TILE[WOOL], seams, 40)
    N = lambda i: unit(np.cross(np.roll(Q[i], -1, 0) - np.roll(Q[i], 1, 0), Q[i + 1] - Q[i]))
    h = np.linalg.norm(Q[1] - Q[0], axis=1).mean()
    G = np.array([lerp(Q[0], Q[1], m / h) + N(0) * o for m, o in ((.5, -.5), (.8, 2.4), (trim, 2.4), (trim + 1, .1))])
    W01 = lambda m: lerp(W[0], W[1], m / h)                    # painot samoista riveistä kuin paikat: kerrokset taipuvat yhdessä
    band(part, G, np.array([W01(m) for m in (.5, .8, trim, trim + 1)]), np.array([.7, 1, 1, .7])[:, None], 0, True, width=trim, v=[0, .02, .98, 1])
    e, up = Q[0], lerp(Q[0], Q[1], 22 / h)
    n = N(0) * [1, 1, 0]
    n *= np.sign((n * (e - [0, 15, 0])).sum(1).mean())
    n = unit(n + np.roll(n, 1, 0) + np.roll(n, -1, 0))
    G = np.array([up - n * 7, e - n * 4 - [0, 0, 1], e])
    rings(part, G, np.array([W01(22), W[0], W[0]]), np.array([.6, .8, 1])[:, None], WOOL, K.TILE[WOOL], seams, 8, "reuna")
    petticoat(B, part, B.cfg["low"], hem + 88)
    return part


def petticoat(B, part, low, high):
    """Alushameen helma: piilossa hameen sisällä, mutta näkyvä reuna levenee hameen tasalle, jotta aurinko osuu siihen eikä se jää
    helman varjoon siniharmaaksi."""
    n, hem = 88, B.cfg["hem"]
    c = np.arange(n) / n
    Q, C = [], []
    mid = [(lerp(high, hem + 6, k), lerp(31, 24, k), 1.2 * k, lerp(.6, .7, k)) for k in (.35, .7)] if B.cfg.get("kick") else []   # taipuu samassa kohdassa kuin hame
    for z, i, r, sh in ((high, 31, 0, .6), *mid, (hem + 6, 24, 1.2, .7), (hem - 8, 9, 2.4, .92), (lerp(hem, low, .6), 1, 3.6, 1), (low, -2, 4.6, 1), (low + 18, 5, 3, .6)):
        Q.append(B.row(c, z, i, r))
        C.append(sh * np.clip(.97 + .06 * B.crease, .8, 1))
    Q = np.array(Q)
    rings(part, Q, B.skirt_w(Q), np.array(C), LINEN, K.TILE[LINEN], [0, 22, 44, 66], 25, "pellavahelma")


def apron(B, U, bottom, waves, seed, trim):
    part, zb = Part(), B.zb
    low = [z for z in F.skirt_rows(B)[::-1] if bottom < z < zb - 12]
    zs = np.r_[zb + 6, zb - 3, low]
    half = lambda z: np.interp(z, [low[-1], lerp(low[-1], zb, .5), zb], [212, 164, 104])
    f = lambda u, z: 8 * smooth(zb - 30, zb - 300, z) * (.5 + .5 * np.sin(TAU * (waves * u + seed + .12 * np.sin(z * .007)))) + 3 * K.pulse(z - zb + 40, 30) * np.cos(TAU * 5 * u) - 5 * smooth(.72, 1, np.abs(u)) * smooth(zb - 110, zb - 40, z)
    s = F.panel(U, zs, half, -1, 6, folds=f)
    s.cloth(part, LINEN, 1., "esiliina", "lrb", 60)
    for e in "lr":
        F.hemmed(part, s, e, 11)
    s.trim(part, "b", trim, 0, lift=4.2)
    K.cavity(part, LINEN)
    return part


def sash(B, layers, tails):
    """Vyö ja solmu. Roikkuvat päät kuuluvat esiliinan solmuun, koska vain sillä on leikkeiden muotoavaimet: päät myötäilevät
    kaatunuttakin hametta ja jäävät pois esiliinan mukana."""
    part = Part()
    F.girdle(B, part, F.waist(*layers), 21, TRIM, 0, n=44)
    U = F.Under(*layers, part)
    for i, (x0, x1, z1) in enumerate(tails):
        F.tail(B, layers[-1], U, x0, x1, B.zb - 6, z1, 13, 0, rows=8, seed=i + 1)
    F.knot(B, layers[-1], math.atan2((tails[0][0] + tails[1][0]) / 2, 175), 15.)
    return part


def wraps(B):
    """Kiedotut kääreet pohjan paljaan jalan mitoista (K.legs), housut jätetään pois."""
    o = B.old["jalat"]
    fake = NS(b=B.b, base=o, baseP=coords(o), cfg=B.cfg, shoe=B.shoe, kk=1., zb=B.zb, k=B.k)
    return compact(K.legs(fake, dict(linen=(1, 1, 1), wraps=(1, 1, 1))), ("kaare", "reuna"))


def compact(part, tags):
    X, W, C = part.arrays()
    ix = [i for i, t in enumerate(part.T) if t in tags]
    ids = np.array(sorted({v for i in ix for v in part.F[i]}))
    at = {v: k for k, v in enumerate(ids)}
    new = Part()
    new.verts(X[ids], W[ids], C[ids])
    for i in ix:
        new.faces([tuple(at[v] for v in part.F[i])], [part.U[i]], part.M[i], part.T[i])
    return new


def muori(B):
    L = B.arms["L"].Lu
    cuff = dict(L=L + 203, R=L + 200)
    rad = F.cuffed(B, cuff, wide=51)
    ring = lambda c: B.S1 - 18 - 44 * np.maximum(0, np.cos(TAU * np.asarray(c))) ** 2     # huivin alla
    X, Fs = item(B, "huivi")
    front = [f for f in Fs if X[list(f), 1].max() < -20 and X[list(f), 2].min() > 1010]
    top, lin = body_part(B, cuff, rad, ring, L + 232, 24, [(X, front)], False)
    sk = skirt(B, 34)
    give_way(B, lin, [sk], 16.)
    ap = apron(B, F.Under(top, sk), 330, 2.7, .15, 30)
    give_way(B, lin, [sk, ap])
    wrap = shawl(B, F.Under(top, lin))
    press(B, top, [(wrap.arrays()[0], [f for f, t in zip(wrap.F, wrap.T) if t == "viitta"])], 9., 34., 22., ("runko", "hartia", "hiha"))
    follow(top, wrap)
    belt = sash(B, (top, sk, ap), ((20, 12, 690), (46, 56, 735)))
    carry(B, top, sk, ap, belt)
    return dict(paita=[covered(top, wrap), lin], helma=[sk], esiliina=[ap], vyo=[belt], kaareet=[wraps(B)], huivi=[wrap])


def follow(part, over):
    """Mekko huivin alla saa huivin painot, joten se ei nouse huivin läpi kumartuessa eikä kaatuneena; reunan ulkopuolella vaikutus häipyy."""
    Y, W, _ = over.arrays()
    F_ = [f for f, t in zip(over.F, over.T) if t == "viitta"]
    U = F.Under().raw(Y, W, F_)
    U.ready()
    r = BVHTree.FromPolygons(Y.tolist(), [f for f, g in zip(over.F, over.T) if g == "reuna"])
    part.W = [np.array(w) for w in part.W]
    for q, w in zip(part.P, part.W):
        for j, p in enumerate(q):
            at, _, f, d = U.tree.find_nearest(Vector(p))
            e = r.find_nearest(Vector(p))[3]
            inside = d < e - 4                                 # lähin kohta on huivin pinnalla eikä sen reunassa
            a = float(smooth(-60, 45, e if inside else -e)) * float(smooth(60, 35, d if inside else 0))
            if a > 0:
                v = U.at(f, np.array(at))
                w[j] = lerp(w[j], v / v.sum(), a)


def covered(part, over, edge=62.):
    """Mekon selkä ja hartiat aina päällä olevan huivin alta pois: kangas ei voi puhkaista huivia. Etupuoli jää, koska huivi irtoaa
    kumarruksessa rinnasta."""
    X = part.arrays()[0]
    Y, F_ = over.arrays()[0], [f for f, t in zip(over.F, over.T) if t == "viitta"]
    t = BVHTree.FromPolygons(Y.tolist(), F_)
    rim = [f for f, g in zip(over.F, over.T) if g == "reuna"]
    r = BVHTree.FromPolygons(Y.tolist(), rim)
    hide = np.zeros(len(X), bool)
    for i, p in enumerate(X):
        if p[1] > -38 and p[2] > 1040:
            q = t.find_nearest(Vector(p), 45)
            hide[i] = q[0] is not None and r.find_nearest(Vector(p))[3] > edge
    for i, f in reversed(list(enumerate(part.F))):
        if hide[list(f)].all():
            for a in (part.F, part.U, part.M, part.T, part.S):
                del a[i]
    return part


def matkanainen(B):
    L = B.arms["L"].Lu
    cuff = dict(L=L + 196, R=L + 193)
    rad = F.cuffed(B, cuff, wide=52)
    ring = lambda c: B.S1 - 8 - 24 * np.maximum(0, np.cos(TAU * np.asarray(c))) ** 4
    top, lin = body_part(B, cuff, rad, ring, L + 236, 24, [item(B, "nyytti", ("old_T_Nauha",)), item(B, "nyytti", ("old_T_Kangas",)), item(B, "korut"), item(B, "tukka_b"), blood(B)])
    sk = skirt(B, 38)
    give_way(B, lin, [sk], 16.)
    ap = apron(B, F.Under(top, sk), 345, 2.5, .4, 32)
    give_way(B, lin, [sk, ap])
    belt = sash(B, (top, sk, ap), ((-34, -44, 750), (-60, -76, 800)))
    carry(B, top, sk, ap, belt)
    return dict(paita=[top, lin], helma=[sk], esiliina=[ap], vyo=[belt], kaareet=[wraps(B)])


def shawl(B, U):
    """Kolmiohuivi: kärki edessä ja takana, sivut olkavarsilla. Rivit kulkevat reunan suuntaisesti, joten raidat seuraavat sitä."""
    sh = B.b["upper_arm_L"][2]
    Fn = F.Fan(U, (0, 8), B.S(np.array(.5), np.array(B.S1))[2] + 16, 930, step=5., lift=6., bridge=2, it=3)
    ix = P.BONES.index
    hit = {s: Fn.W[..., ix("upper_arm_" + s)] + Fn.W[..., ix("forearm_" + s)] for s in "LR"}
    Fn.W[:] = 0
    for s, fr in (("L", 90 - Fn.a), ("R", Fn.a - 270)):
        q = smooth(sh + 45, sh - 62, Fn.z)[:, None] * (smooth(-52, 2, fr) * smooth(92, 28, fr))[None]
        q = F.blur(F.blur(np.maximum(q, hit[s] * (np.abs(fr) < 70)), 1), 2, axis=0)
        Fn.W[..., ix("upper_arm_" + s)] = q
    Fn.W[..., ix("chest")] = 1 - Fn.W.sum(-1)
    # Kaulan juuressa huivi seuraa mekon painoja.
    n = 48
    a = np.arange(n) * 360 / n
    c = np.radians(a)
    top = np.interp(np.cos(c), [-1, 1], [B.S(np.array(.5), np.array(B.S1 - 6))[2] + 5, B.S(np.array(0.), np.array(B.S1 - 20))[2] + 3])
    tip, slope = 1004., .60
    hem = np.full(n, tip + 40.)
    for _ in range(12):
        x = np.sin(c) * Fn.look(Fn.R, a, hem)
        hem = .5 * hem + .5 * (tip + slope * np.sqrt(x * x + 14 ** 2) - slope * 14 + 5 * np.sin(3 * c + 1))
    rng = np.random.default_rng(B.cfg["seed"])
    ph = np.cumsum(rng.uniform(.6, 1.5, n))
    ph = ph / ph[-1] * 9 * TAU
    edge = np.array([0, 17, 41, 65, 92.])
    Q, W, V = [], [], []
    # Edessä huivi ei nouse vanhaa ulommas: kaulanauha, hampaat ja solki lepäävät sen päällä.
    G = [f for f in item(B, "huivi")[1]]
    G = BVHTree.FromPolygons(item(B, "huivi")[0].tolist(), G)

    def cap(j, zz, rr):
        d = np.array([math.sin(c[j]), -math.cos(c[j]), 0])
        for i, z_ in enumerate(zz):
            h = G.ray_cast(Vector(np.array([0, 8, z_]) + d * 500), Vector(-d), 500) if math.cos(c[j]) > -.05 else (None,)
            if h[0] is not None:
                rr[i] = lerp(rr[i], min(rr[i], 500 - h[3] - 1.5), float(smooth(-.05, .15, math.cos(c[j]))))
        return rr
    for j in range(n):
        z = np.linspace(hem[j], top[j], 120)
        r = Fn.look(Fn.R, np.full(120, a[j]), z)
        s = np.r_[0, np.cumsum(np.hypot(np.diff(r), np.diff(z)))]
        t = np.r_[edge * min(1, .55 * s[-1] / 92), np.linspace(min(92, .55 * s[-1]), s[-1], 6)[1:]]
        zz = np.interp(t, s, z)
        f = 11 * smooth(s[-1] * .92, s[-1] * .25, t) * (.5 + .5 * np.sin(ph[j] + .3 * np.sin(t * .02)))
        rr = cap(j, zz, Fn.look(Fn.R, np.full(len(t), a[j]), zz) + f)
        Q.append(np.stack([math.sin(c[j]) * rr, 8 - math.cos(c[j]) * rr, zz], -1)), W.append(Fn.look(Fn.W, np.full(len(t), a[j]), zz)), V.append(t)
    Q, W, V = (np.array(x).swapaxes(0, 1)[::-1] for x in (Q, W, V))
    part = Part()
    m = len(Q)
    sh_ = np.clip(.93 + .09 * np.sin(ph)[None] * np.linspace(0, 1, m)[:, None], .66, 1)
    # Neljä kaitaletta: kudos mitataan kunkin keskeltä, joten se vinoutuu vähemmän hartioiden kaarella.
    for k in range(4):
        cols = np.arange(k * n // 4 - n // 8, (k + 1) * n // 4 - n // 8 + 1)
        q = Q[:, cols % n]
        u = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.diff(q, axis=1), axis=-1), 1)], 1)
        u = (u - u[:, u.shape[1] // 2:][:, :1]) * .93
        v = V[:, cols % n]
        part.grid(q, W[:, cols % n], sh_[:, cols % n], WOOL, lambda i, j: (u[i, j] / 360 + .13 * k, .002 + v[i, j] * .88 / 360), False, F.outward(q, (0, 8)), "viitta")
    bed(part, item(B, "korut")[0], .5)
    X = part.arrays()[0]
    U2 = F.Under(part)
    # Pääntien pyöreä kääntö ja reunan paksuus.
    G = lambda i: Q[i]
    ctr = np.array([0, 8, 0.])
    o = unit((G(0) - ctr) * [1, 1, 0])
    R = np.array([G(0) + o * a_ + np.array([0, 0, b_]) for a_, b_ in ((0, 0), (2.5, 6), (-2, 11), (-7, 8), (-9, -6))])
    part.grid(R[::-1], np.repeat(W[:1], 5, 0), np.array([.62, .8, 1, 1, .9])[:, None], WOOL, lambda i, j: (j * .045, .62 + i * .02), True, not F.outward(R, (0, 8)), "kaulus")
    e = np.array([U2.on(p, 0)[0] for p in Q[-1]])
    o = np.array([U2.on(p, 0)[1] for p in Q[-1]])
    R = np.array([e, e - o * 2.5 - [0, 0, 2.5], e - o * 5 + [0, 0, 7]])
    part.grid(R, np.repeat(W[-1:], 3, 0), np.array([1, .85, .6])[:, None], WOOL, lambda i, j: (j * .08, .004 + i * .008), True, F.outward(R, (0, 8)), "reuna")
    line, lw = np.concatenate([e, e[:1]]), np.concatenate([W[-1], W[-1, :1]])
    tassels(part, line, lw, 40, 9)
    K.cavity(part, WOOL, .04)
    return part


def tassels(part, line, W, length, seed, step=14.):
    """Kierretyt hapsukimput reunassa: joka neljäs okraa, muut huivin väriä."""
    rng = np.random.default_rng(seed)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    for n, x in enumerate(np.arange(3, s[-1] - 3, step)):
        j = int(np.clip(np.searchsorted(s, x), 1, len(line) - 1))
        f = (x - s[j - 1]) / (s[j] - s[j - 1])
        p, w = lerp(line[j - 1], line[j], f), lerp(W[j - 1], W[j], f)
        t = unit((line[j] - line[j - 1]) * [1, 1, 0])
        o = np.array([t[1], -t[0], 0])
        o = o * np.sign(o @ (p - [0, 8, p[2]]))
        L, sw = length * rng.uniform(.82, 1.12), rng.uniform(-5, 5)
        v0 = (53 if n % 4 == 1 else 8) / 360 * .88
        q = np.array([[p + t * (a * 3.6 * k + sw * g) + o * (1 + 1.6 * (1 - abs(a)) + 2 * g) - np.array([0, 0, L * g]) for a in (-1, 0, 1)] for g, k in ((-.08, .9), (.45, 1.25), (1, .45))])
        c = rng.uniform(.86, 1)
        part.grid(q, w, np.array([.75, 1, .85])[:, None] * c, WOOL, lambda i, j_: (x * .004 + j_ * .006, v0 + (i % 2) * .004), False, F.outward(q, (0, 8)), "hapsu")


# ---------- muotoavaimet ----------
class OldSkirt:
    """Vanhan hameen liike: missä kohdassa uutta kangasta vastaava vanha pinta on kussakin leikkeen asennossa."""

    def __init__(self, B):
        o = B.old["helma"]
        names = [m.name for m in o.data.materials]
        self.X, self.W = coords(o), K.weights_of(o, P.BONES)
        self.F = []
        for p in o.data.polygons:
            if names[p.material_index] in ("old_V_Paallys", "old_T_Nauha"):
                v = tuple(p.vertices)
                self.F += [(v[0], v[k], v[k + 1]) for k in range(1, len(v) - 1)]
        self.t = BVHTree.FromPolygons(self.X.tolist(), self.F)
        used = self.X[sorted({i for f in self.F for i in f})]
        self.z0, self.z1 = used[:, 2].min() + 4, used[:, 2].max() - 6
        self.D = {}
        for k in o.data.shape_keys.key_blocks[1:]:
            a = np.zeros(len(self.X) * 3, np.float32)
            k.data.foreach_get("co", a)
            self.D[k.name] = a.reshape(-1, 3).astype(float) * 1000 - self.X
        self.times = B.clips.targets(f"char_{B.h}_helma")
        # Vanhan hameen kaksoisverteksit samaksi: kankaan paikallinen kierto lasketaan niiden yli.
        self.same = np.unique(np.round(self.X, 1), axis=0, return_inverse=True)[1].ravel()

    def frames(self, Y):
        """Kankaan paikallinen muodonmuutos (3 x 3) vanhan hameen vertekseissä: kerrosten välit kääntyvät pinnan mukana."""
        T = np.array(self.F)

        def basis(X):
            e, f = X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]
            n = np.cross(e, f)
            return np.stack([e, f, n / np.sqrt(np.maximum(np.linalg.norm(n, axis=1), 1e-6))[:, None]], -1), np.linalg.norm(n, axis=1)
        (A, a), (C, _) = basis(self.X), basis(Y)
        ok = a > 1
        G = C[ok] @ np.linalg.inv(A[ok])
        S, w = np.zeros((self.same.max() + 1, 3, 3)), np.zeros(self.same.max() + 1)
        for k in range(3):
            np.add.at(S, self.same[T[ok, k]], G * a[ok, None, None])
            np.add.at(w, self.same[T[ok, k]], a[ok])
        S = S / np.maximum(w, 1e-6)[:, None, None]
        U, s_, V = np.linalg.svd(S)
        d = np.sign(np.linalg.det(U @ V))
        U[..., -1] *= d[:, None]
        return (U @ V)[self.same]                              # pelkkä kierto: litistynyt hame ei litistä laskoksia olemattomiin

    def follow(self, X, W, B):
        """Uuden verkon {avain: (siirtymä, paikka asennossa)}."""
        ix, bc = np.zeros((len(X), 3), int), np.zeros((len(X), 3))
        for i, p in enumerate(X):
            z = float(np.clip(p[2], self.z0, self.z1))
            o = np.array([0, 20, z])
            d = unit(np.array([p[0], p[1] - 20, 0]))
            h = self.t.ray_cast(Vector(o + d * 600), Vector(-d), 600)
            f = self.F[h[2]]
            a, b, c = self.X[list(f)]
            q = np.array(h[0])
            M = np.stack([b - a, c - a], -1)
            u = np.linalg.lstsq(M, q - a, rcond=None)[0]
            k = np.clip([1 - u.sum(), *u], 0, 1)
            ix[i], bc[i] = f, k / k.sum()
        Wo = (self.W[ix] * bc[..., None]).sum(1)
        P0 = (self.X[ix] * bc[..., None]).sum(1)
        out = {}
        for name, clip, t in self.times:
            M = B.clips.matrices(clip, t)
            Yo = pose(self.X + self.D[name], self.W, M)
            R = (self.frames(Yo)[ix] * bc[..., None, None]).sum(1)
            Y = (Yo[ix] * bc[..., None]).sum(1) + np.einsum("nij,nj->ni", R, X - P0)
            A = np.einsum("nb,bij->nij", W, M)
            out[name] = (np.linalg.solve(A[:, :3, :3], (Y * .001 - A[:, :3, 3])[..., None])[..., 0] * 1000 - X, Y)
        return out


# ---------- kokoaminen ----------
def limit(W):
    W = np.where(W < .004, 0, W)
    np.put_along_axis(W, np.argsort(-W, 1)[:, 4:], 0, 1)
    return W / W.sum(1, keepdims=True)


def build(B):
    parts = globals()[B.h](B)
    for ps in parts.values():
        for p in ps:
            p.N = P.welded_normals([p])[0]
            p.finalW = limit(p.arrays()[1])
    B.keys = {}
    follow = OldSkirt(B)
    for node in ("helma", "esiliina"):
        for p in parts[node]:
            p.keys = follow.follow(p.arrays()[0], p.finalW, B)
    return parts


def to_object(B, node, parts, mats):
    n0, X, Fs, U, M = 0, [], [], [], []
    for p in parts:
        X.append(p.arrays()[0])
        Fs += [tuple(i + n0 for i in f) for f in p.F]
        U += p.U
        M += ["T_Kangas" if node == "huivi" else NAMES[m] for m in p.M]
        n0 += p.n
    X = np.concatenate(X)
    name = f"char_{B.h}_{node}"
    me = bpy.data.meshes.new(name)
    me.from_pydata((X * .001).tolist(), [], Fs)
    used = [m for m in mats if m in M]
    for m in used:
        me.materials.append(mats[m])
    assert len(me.polygons) == len(Fs)
    me.polygons.foreach_set("material_index", [used.index(m) for m in M])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate([np.asarray(u).ravel() for u in U]).astype(np.float32))
    C = np.concatenate([np.clip(p.arrays()[2], .6, 1) for p in parts])
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.stack([C, C, C, np.ones(n0)], 1).astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(Fs))
    me.normals_split_custom_set_from_vertices([tuple(n) for p in parts for n in p.N])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    W = np.concatenate([p.finalW for p in parts])
    for b, bn in enumerate(P.BONES):
        g = ob.vertex_groups.new(name=bn)
        for i in np.nonzero(W[:, b])[0]:
            g.add([int(i)], float(W[i, b]), "REPLACE")
    if hasattr(parts[0], "keys"):
        ob.shape_key_add(name="Basis")
        for k in parts[0].keys:
            Y = X + np.concatenate([p.keys[k][0] for p in parts])
            key = ob.shape_key_add(name=k)
            key.value = 0.
            key.data.foreach_set("co", (Y * .001).astype(np.float32).ravel())
    ob.parent = B.src
    ob.modifiers.new("Armature", "ARMATURE").object = B.src
    return ob


def export(B, objs, path):
    for o in bpy.data.objects:
        o.select_set(False)
    rig = B.src
    rig.animation_data_clear()
    for o in [rig, *objs]:
        o.hide_set(False)
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True, export_image_format="WEBP", export_image_quality=86,
        export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_apply=False,
        export_skins=True, export_animations=False, export_morph=True, export_morph_normal=True, export_try_sparse_sk=False,
        export_yup=True, export_cameras=False, export_lights=False, export_extras=False)


def verify(B, path):
    """Leikkeet, solmut, luut ja muut osat ovat tavulleen samat kuin pohjassa."""
    A, a = glb_splice.read(base_file(B.h))
    C, c = glb_splice.read(path)
    swapped = {f"char_{B.h}_{n}" for n in NODES[B.h]}

    def raw(J, b, i):
        q = J["accessors"][i]
        v = J["bufferViews"][q["bufferView"]]
        return q["count"], q["type"], q["componentType"], b[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
    strip = lambda J: [{k: v for k, v in n.items() if k != "mesh"} for n in J["nodes"]]
    assert strip(A) == strip(C), "solmut"
    assert A["skins"][0]["joints"] == C["skins"][0]["joints"] and A["scenes"] == C["scenes"], "luut"
    for x, y in zip(A["animations"], C["animations"]):
        assert (x["name"], x["channels"]) == (y["name"], y["channels"]), "leike"
        for s, t in zip(x["samplers"], y["samplers"]):
            assert all(raw(A, a, s[k]) == raw(C, c, t[k]) for k in ("input", "output")), "leikkeen data"
    mats = lambda J, m: {p["material"] for p in m["primitives"]}
    for x, y in zip(A["nodes"], C["nodes"]):
        if "mesh" not in x:
            continue
        m, n = A["meshes"][x["mesh"]], C["meshes"][y["mesh"]]
        assert m.get("extras") == n.get("extras") and m.get("weights") == n.get("weights"), x["name"]
        nm = lambda J, q: {J["materials"][i]["name"] for i in mats(J, q)}
        if x["name"] in swapped:
            assert nm(C, n) <= nm(A, m), (x["name"], nm(C, n), nm(A, m))
            assert m["name"] == n["name"]
            continue
        for p, q in zip(m["primitives"], n["primitives"]):
            moved = x["name"].split("_")[-1] in B.start        # siirretyistä esineistä vain paikka ja normaali saavat muuttua
            assert all(raw(A, a, p["attributes"][k]) == raw(C, c, q["attributes"][k]) for k in p["attributes"] if not (moved and k in ("POSITION", "NORMAL"))), x["name"]
            assert raw(A, a, p["indices"]) == raw(C, c, q["indices"])
    f = lambda J: {m["name"]: m.get("pbrMetallicRoughness", {}).get("baseColorFactor") for m in J["materials"]}
    assert f(A) == f(C), "perusvärit"
    print("VIERAS", B.h, "tarkistus: solmut, luut, leikkeet, perusvärit ja muut osat samat kuin pohjassa")


# ---------- mittaukset ----------
def surface(*parts, tags=None):
    """Osat yhtenä mittausosana."""
    n, X, W, Fs, T = 0, [], [], [], []
    for p in parts:
        X.append(p.arrays()[0]), W.append(p.finalW)
        Fs += [tuple(i + n for i in f) for f in p.F]
        T += p.T
        n += p.n
    X, W = np.concatenate(X), np.concatenate(W)
    return NS(arrays=lambda: (X, W, None), F=Fs, T=T, finalW=W, n=n)


def sunk(V, cloth, axis, far=600):
    """Kuinka syvällä kankaan sisällä esineen pisteet ovat (vaakasäde akselilta, mm)."""
    out = []
    for p in V:
        d = unit((p - axis) * [1, 1, 0])
        o = np.array([axis[0], axis[1], p[2]])
        h = cloth.ray_cast(Vector(o + d * far), Vector(-d), far)
        out.append(max(0, far - h[3] - np.linalg.norm((p - o)[:2])) if h[0] else 0)
    return np.array(out)


def report(B, parts):
    count = {n: sum(p.tris() for p in ps) for n, ps in parts.items()}
    print("VIERAS", B.h, "kolmiot", sum(count.values()), count)
    assert sum(count.values()) <= 13000
    top, lin = parts["paita"]
    d = dict(dress=surface(top, parts["helma"][0]), linen=surface(lin, parts["helma"][0]), apron=parts["esiliina"][0], legs=parts["kaareet"][0])
    if "huivi" in parts:
        d["cape"] = parts["huivi"][0]
    for k, v in sorted(F.measure(B, d).items()):
        print("VIERAS", B.h, "läpäisy", k, v)
    o = B.old["helma"]
    Xo, Fo = item(B, "helma")
    old = NS(arrays=lambda: (Xo, None, None), finalW=K.weights_of(o, P.BONES), F=Fo, T=["helma"] * len(Fo))
    res = F.measure(B, dict(dress=old, legs=parts["kaareet"][0]))
    print("VIERAS", B.h, "vertailu: vanha hame", {k: v for k, v in res.items() if "jalka" in k})
    # Leikkeissä hame ja esiliina kulkevat muotoavaimilla.
    sk, ap, leg = parts["helma"][0], parts["esiliina"][0], parts["kaareet"][0]
    I = np.tile(np.eye(4), (len(P.BONES), 1, 1))
    worst = {}
    for name, clip, t in B.old_times:
        at = lambda p: NS(arrays=lambda: (p.keys[name][1], None, None), F=p.F, T=p.T, finalW=p.finalW)
        x = F.buried(at(sk), at(ap), [f for f, g in zip(sk.F, sk.T) if g == "helma" and len(f) == 4], [f for f, g in zip(ap.F, ap.T) if g == "esiliina" and len(f) == 4], I)
        worst.setdefault(clip, []).append(max(x))
    print("VIERAS", B.h, "leikkeet: hame > esiliina", {k: round(float(max(v)), 1) for k, v in worst.items()})
    cloth = {"huivi" if "huivi" in parts else "": None}
    new = P.tree_of(*(lambda s: (s.arrays()[0], s.F))(surface(*[p for ps in parts.values() for p in ps])))
    n, X, Fs = 0, [], []
    for q in NODES[B.h]:
        V, G = item(B, q)
        X.append(V)
        Fs += [tuple(i + n for i in f) for f in G]
        n += len(V)
    old = BVHTree.FromPolygons(np.concatenate(X).tolist(), Fs)
    ax = np.array([0, -15, 0.])
    for q in ("korut", "pussit", "puukko", "nyytti", "tukka_b"):
        if q in B.old:
            V = item(B, q)[0]
            V = V[V[:, 2] < B.b["head"][2]]
            a, b = sunk(V, old, ax), sunk(V, new, ax)
            r = lambda x: f"yli 2 mm {(x > 2).mean() * 100:.0f} %, syvin {x.max():.0f}"
            print("  esine", q, "vanhassa", r(a), "| uudessa", r(b))


# ---------- katselmus valmiista GLB:stä ----------
OUTFITS = json.loads((ROOT / "assets/matkavaki.json").read_text(encoding="utf8"))["hahmot"]


def look_of(h, n, robbed):
    """Näkyvät osat, materiaalien värit ja nauhan rivi samoin kuin travellerOutfit.ts."""
    if h == "muori":
        return {"jalat", "veri"}, {}, 0
    m, pre = OUTFITS[h], f"char_{h}_"
    a = m["asut"][n]
    hide = {x[len(pre):] for x in m["piilossa_oletuksena"]}
    for g, c in a["osat"].items():
        v = [x[len(pre):] for x in m["vaihtoehdot"].get(g, [])]
        if not v:
            hide |= {g} if c is None else set()
        for x in v:
            (hide.discard if c and x in (c, f"{g}_{c}") else hide.add)(x)
    if robbed:
        hide |= {x[len(pre):] for x in m["ryostetty"]["piiloon"] if x.startswith(pre)}
        hide -= {x[len(pre):] for x in m["ryostetty"]["esiin"]}
    return hide, {**m["oletusvarit"], **a["varit"]}, a["nauha"]


def preview(B, path):
    h = B.h
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    bpy.ops.import_scene.gltf(filepath=str(path))
    sc = bpy.context.scene
    src = {o.name.split(f"char_{h}_")[1].split(".")[0]: o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(f"char_{h}_")}
    for o in bpy.data.objects:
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
    sc.cycles.samples, sc.cycles.use_denoising = 20, True
    sc.view_settings.view_transform, sc.view_settings.exposure = "AgX", .1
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
    js = glb_splice.read(path)[0]
    factor = {m["name"]: m["pbrMetallicRoughness"].get("baseColorFactor", (1, 1, 1, 1)) for m in js["materials"]}
    asu = int(next((a[4:] for a in ARGS if a.startswith("asu=")), 0))
    robbed = "ryostetty" in ARGS
    hide, colors, row = look_of(h, asu, robbed)
    table = {}

    def material(m):
        """Kuvat glTF-materiaalista, väri asusta ja verteksivärit kertojina kuten pelissä."""
        nm = m.name.split(".")[0]
        if nm in table:
            return table[nm]
        images = {}
        for nd in m.node_tree.nodes:
            if nd.type == "TEX_IMAGE":
                images["n" if nd.image.colorspace_settings.name == "Non-Color" else "c"] = nd.image
        q = table[nm] = bpy.data.materials.new("k_" + nm)
        q.use_nodes = True
        t = q.node_tree
        bs = t.nodes["Principled BSDF"]
        old = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bs.inputs["Roughness"].default_value = old.inputs["Roughness"].default_value
        bs.inputs["Metallic"].default_value = old.inputs["Metallic"].default_value
        uv, mp = t.nodes.new("ShaderNodeUVMap"), t.nodes.new("ShaderNodeMapping")
        t.links.new(uv.outputs[0], mp.inputs[0])
        mp.inputs["Location"].default_value[1] = -row / 4 if nm == "T_Nauha" else 0      # glTF:n v kasvaa alaspäin
        c = factor[nm][:3]
        if nm in colors:
            s = np.array([int(colors[nm][i:i + 2], 16) for i in (1, 3, 5)]) / 255
            c = np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
        va = t.nodes.new("ShaderNodeVertexColor")
        va.layer_name = "Color"
        out = va.outputs[0]
        for src_ in ([images["c"]] if "c" in images else []) + [tuple(c)]:
            mx = t.nodes.new("ShaderNodeMix")
            mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
            mx.inputs[0].default_value = 1
            t.links.new(out, mx.inputs[6])
            if isinstance(src_, tuple):
                mx.inputs[7].default_value = (*src_, 1)
            else:
                nd = t.nodes.new("ShaderNodeTexImage")
                nd.image = src_
                t.links.new(mp.outputs[0], nd.inputs[0])
                t.links.new(nd.outputs[0], mx.inputs[7])
            out = mx.outputs[2]
        t.links.new(out, bs.inputs["Base Color"])
        if "n" in images:
            nd, nn = t.nodes.new("ShaderNodeTexImage"), t.nodes.new("ShaderNodeNormalMap")
            nd.image = images["n"]
            t.links.new(mp.outputs[0], nd.inputs[0]), t.links.new(nd.outputs[0], nn.inputs[1]), t.links.new(nn.outputs[0], bs.inputs["Normal"])
        if nm == "T_Veri":
            t.links.new(next(n for n in t.nodes if n.type == "TEX_IMAGE").outputs[1], bs.inputs["Alpha"])
        return q
    data = {}
    for n, o in src.items():
        if n in hide:
            continue
        me = o.data
        N = np.zeros((len(me.vertices), 3))
        N[[l.vertex_index for l in me.loops]] = [tuple(c.vector) for c in me.corner_normals]
        ca = me.color_attributes[0]
        col = np.array([c.color[:] for c in ca.data], np.float32)
        keys = {}
        if me.shape_keys:
            for k in me.shape_keys.key_blocks[1:]:
                a = np.zeros(len(me.vertices) * 3, np.float32)
                k.data.foreach_get("co", a)
                keys[k.name] = a.reshape(-1, 3) * 1000.
        data[n] = NS(X=coords(o), W=K.weights_of(o, P.BONES), N=N, F=[tuple(p.vertices) for p in me.polygons], uv=[x for l in me.uv_layers[0].data for x in l.uv],
                     mi=[p.material_index for p in me.polygons], mats=[material(m) for m in me.materials], col=col, dom=ca.domain, keys=keys)
    made = []

    def dress(name):
        for o in made:
            bpy.data.objects.remove(o, do_unlink=True)
        made.clear()
        key = None
        if name in {x[0] for x in B.old_times}:
            key, clip, t = next(x for x in B.old_times if x[0] == name)
            M = B.clips.matrices(clip, t)
        else:
            M = B.poses[name]
        for d in data.values():
            X = d.keys[key] if key and d.keys else d.X
            me = bpy.data.meshes.new("k")
            me.from_pydata((pose(X, d.W, M) * .001).tolist(), [], d.F)
            for m in d.mats:
                me.materials.append(m)
            me.polygons.foreach_set("material_index", d.mi)
            me.uv_layers.new(name="UVMap").data.foreach_set("uv", d.uv)
            me.color_attributes.new("Color", "FLOAT_COLOR", d.dom).data.foreach_set("color", d.col.ravel())
            me.polygons.foreach_set("use_smooth", [True] * len(d.F))
            if not (key and d.keys):
                me.normals_split_custom_set_from_vertices([tuple(x) for x in unit(np.einsum("nb,bij,nj->ni", d.W, M[:, :3, :3], d.N))])
            o = bpy.data.objects.new("k", me)
            sc.collection.objects.link(o)
            made.append(o)
        return lambda b: pose(B.b[b][None], P.bone(**{b: 1})[None], M)[0] * .001

    def shot(target, direc, dist, lens=50, res=(480, 640)):
        cam.data.lens = lens
        cam.location = Vector(target) + Vector(direc).normalized() * dist
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.resolution_x, sc.render.resolution_y = res
        f = OUT / f"_tmp{os.getpid()}.png"
        sc.render.filepath = str(f)
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(str(f))
        a = np.zeros(im.size[0] * im.size[1] * 4, np.float32)
        im.pixels.foreach_get(a)
        a = a.reshape(im.size[1], im.size[0], 4)
        bpy.data.images.remove(im)
        f.unlink()
        return a

    def sheet(name, T, cols=4):
        y0, x0 = T[0].shape[:2]
        rows = -(-len(T) // cols)
        A = np.ones((rows * y0, cols * x0, 4), np.float32) * .2
        for i, t in enumerate(T):
            y = (rows - 1 - i // cols) * y0
            A[y:y + y0, (i % cols) * x0:(i % cols) * x0 + x0] = t
        im = bpy.data.images.new(name, A.shape[1], A.shape[0])
        im.pixels.foreach_set(A.ravel())
        im.filepath_raw, im.file_format = str(OUT / f"{name}.png"), "PNG"
        im.save()
        print("KUVA", OUT / f"{name}.png")
    views = [(-.15, -1, .12), (-.8, -.9, .2), (1, -.1, .15), (.3, 1, .2)]
    tag = h + ("_vanha" if "vanha" in ARGS else "") + (f"_asu{asu}" if asu else "") + ("_ryostetty" if robbed else "")
    zoom = [a[5:] for a in ARGS if a.startswith("zoom=")]
    T = []
    for a in zoom:
        p, b, off, d, m = a.split(":")
        T.append(shot(dress(p)(b) + [float(x) for x in off.split(",")], [float(x) for x in d.split(",")], float(m), 60, (560, 560)))
    if T:
        sheet(tag + "_zoom", T)
        return
    T = []
    for p in [a[7:] for a in ARGS if a.startswith("asento=")] or ["k_idle", "k_kavely2", "k_bend"]:
        c = dress(p)("hips")
        z = .80 + (c[2] - B.b["hips"][2] * .001) * .6 if c[2] > .5 else .2
        T += [shot((c[0], c[1], z), v, 2.9, 50) for v in views]
    sheet(tag + ("_asento" if any(a.startswith("asento=") for a in ARGS) else "_asennot"), T)


def copy_poses():
    data = {}
    walk = json.loads((CARD / "P/matkavaki.json").read_text())
    for h in GUEST:
        data[h] = {"k_" + p: v for p, v in walk[h].items()}
        if h == "matkanainen":
            data[h].update({"t_" + p: v for p, v in json.loads((CARD / f"P/taisto_{h}.json").read_text()).items() if p in FIGHT})
    POSES.write_text(json.dumps({h: {p: {b: [round(x, 4) for x in m] for b, m in v.items()} for p, v in q.items()} for h, q in data.items()}, separators=(",", ":")))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    if "asennot" in ARGS or not POSES.exists():
        copy_poses()
    for h in [a for a in ARGS if a in GUEST] or list(GUEST):
        B = load(h)
        B.old_times = B.clips.targets(f"char_{h}_helma")
        path = OUT / f"{h}.glb"
        if "vain_kuvat" not in ARGS:
            parts = build(B)
            mats = materials(h)
            tmp = OUT / f"_osat_{h}.glb"
            export(B, [to_object(B, n, ps, mats) for n, ps in parts.items()], tmp)
            size = glb_splice.splice(str(base_file(h)), str(tmp), str(path), [f"char_{h}_{n}" for n in NODES[h]], keep=("T_Nauha",))
            tmp.unlink()
            patch(B, path)
            print("VIERAS", h, "Mt", round(base_file(h).stat().st_size / 1e6, 2), "->", round(size / 1e6, 2))
            assert size <= base_file(h).stat().st_size + 1.5e6
            verify(B, path)
            if "mittaamatta" not in ARGS:
                report(B, parts)
        if "vie" in ARGS:
            (ROOT / "assets" / f"{h}.glb").write_bytes(path.read_bytes())
            print("VIERAS viety", ROOT / "assets" / f"{h}.glb")
        if "kuvat" in ARGS:
            preview(B, base_file(h) if "vanha" in ARGS else path)


if __name__ == "__main__":
    main()

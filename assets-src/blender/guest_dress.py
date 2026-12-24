"""Matkaväen miesten kankaat: matkamies, kulkukauppias ja runolaulaja.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/guest_dress.py -- [vain matkamies ...] [vie] [kuvat] [silti]
  vain X Y   vain nämä hahmot            vie     kirjoita assets/<hahmo>.glb (muuten tulos jää kansioon cards/kyla/blender_mv)
  kuvat      katselmuskuvat (asennot=a,b  asut=0,2  ryostetty  lahi rajaavat)      silti   rajarikko ei kaada ajoa
  poses      päivitä guest_poses_m.json pelistä kaapatuista asennoista (cards/kyla/P)

Pohja on commitin e96681e GLB. Leikkaus, painot ja muotoavaimet ovat hyvät, joten vanha vaatepinta tihennetään ja siihen lasketaan
siirtymäkenttä: pussitus vyön yllä, helman laskokset, kainalon vedot ja hihan rypyt (kaavat folk_dress.py:stä). Kenttä riippuu vain
paikasta ja pinnan suunnasta, joten nauhat, liivi, paita ja kirjonta liikkuvat yhdessä. Painot ja muotoavainten siirtymät
interpoloituvat särmiä pitkin. Hihnojen, vyön ja pussien alla kenttä puristuu niin, ettei kangas nouse niiden läpi.
Housut ja kierretyt kääreet tulevat folk_dress.legs-funktiosta. glb_splice.py vaihtaa osat pohjan GLB:hen; väri tulee pohjasta,
joten kangaskartat ovat harmaita ja yhtä kirkkaita (lineaarinen keskiarvo) kuin vanhat.
"""
import json
import math
import struct
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace as NS

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import folk_dress as F
import pohja_dress as P
from glb_splice import splice
from pohja_dress import TAU, lerp, pulse, smooth, unit, wave

ROOT = HERE.parents[1]
KYLA = ROOT / "assets-src/cards/kyla"
CARDS, BASES, POSES = KYLA / "blender_mv", KYLA / "pohja", HERE / "guest_poses_m.json"
BASE_REV = "e96681e"
ARGS = P.ARGS

# belt: vyön ala- ja yläreuna (mm). edge: tavoitesärmä (perus, vyötärö, kyynärpää). fold: laskosten korkeus. pants: housujen väljyys.
GUESTS = {
    "matkamies": dict(belt=(1022, 1059), hem=520, seed=52, shell="V_Paallys", edge=(33, 21, 25), fold=1.0, blouse=1.0, pants=1.04,
                      layers=["paita", "helma"], gear=["kontti", "vyo", "pussit", "puukko"],
                      cloth={"V_Paallys": "villa", "V_Paita": "pellava", "V_Housut": "villa_hieno", "V_Kaareet": "kaare"}),
    "kulkukauppias": dict(belt=(950, 986), hem=538, seed=116, shell="V_Paita", edge=(39, 23, 25), fold=.9, blouse=.85, pants=1.07, straight=True,
                          layers=["paita", "helma", "liivi", "liivi_helma"], gear=["kontti", "sakki", "vyo", "pussit", "puukko"],
                          cloth={"V_Paallys": "villa", "V_Paita": "pellava", "V_Housut": "villa_hieno", "V_Kaareet": "kaare"}),
    "runolaulaja": dict(belt=(884, 920), hem=310, seed=71, shell="R_Nuttu", edge=(30, 21, 25), fold=1.3, blouse=.95, pants=None, straight=True, flat_back=.45,
                        layers=[""], gear=["C_Leather", "C_Metal", "R_Hius"], keep_prims=True,
                        cloth={"R_Nuttu": "palttina", "R_Kaare": "kaare"}, wraps="R_Kaare"),
}
TILE = dict(villa=340., villa_hieno=300., pellava=300., palttina=300., kaare=260.)
OVERLAY = ("T_Nauha", "V_Turkis", "V_Paita", "R_Kirjonta")


# ---------- GLB: luku ja kirjoitus ----------
DT = {5120: "i1", 5121: "u1", 5122: "i2", 5123: "u2", 5125: "u4", 5126: "f4"}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
to_z = lambda X: np.stack([X[:, 0], -X[:, 2], X[:, 1]], 1)      # glTF:n Y ylös -> Blenderin Z ylös
stack = lambda L, n: np.array(L).reshape(len(L), n, 3)          # muotoavaimet: (avaimia, verteksejä, 3), myös tyhjänä
to_y = lambda X: np.stack([X[:, 0], X[:, 2], -X[:, 1]], 1)


class Glb:
    def __init__(self, path):
        d = Path(path).read_bytes()
        n = struct.unpack_from("<I", d, 12)[0]
        self.j, self.b = json.loads(d[20:20 + n]), d[28 + n:]
        j = self.j
        s = j["skins"][0]
        self.bones = [j["nodes"][k]["name"] for k in s["joints"]]
        inv = self.acc(s["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        self.head = {b: to_z(np.linalg.inv(m)[None, :3, 3])[0] * 1000 for b, m in zip(self.bones, inv)}
        self.nodes = {}
        for nd in j["nodes"]:
            if "mesh" in nd and "skin" in nd:
                m = j["meshes"][nd["mesh"]]
                self.nodes[nd["name"]] = [self.prim(p) for p in m["primitives"]]

    def acc(self, i):
        j, b, a = self.j, self.b, self.j["accessors"][i]
        n, dt, c = NC[a["type"]], np.dtype("<" + DT[a["componentType"]]), a["count"]
        if "bufferView" in a:
            v = j["bufferViews"][a["bufferView"]]
            o, st = v.get("byteOffset", 0) + a.get("byteOffset", 0), v.get("byteStride", n * dt.itemsize)
            r = np.lib.stride_tricks.as_strided(np.frombuffer(b[o:o + st * (c - 1) + n * dt.itemsize], dt), (c, n), (st, dt.itemsize)).copy()
        else:
            r = np.zeros((c, n), dt)
        if "sparse" in a:
            s = a["sparse"]
            vi, vv = [j["bufferViews"][s[k]["bufferView"]] for k in ("indices", "values")]
            ix = np.frombuffer(b, "<" + DT[s["indices"]["componentType"]], s["count"], vi.get("byteOffset", 0) + s["indices"].get("byteOffset", 0))
            r[ix] = np.frombuffer(b, dt, s["count"] * n, vv.get("byteOffset", 0) + s["values"].get("byteOffset", 0)).reshape(-1, n)
        return r / np.iinfo(dt).max if a.get("normalized") else r

    def prim(self, p):
        A = {k: self.acc(i) for k, i in p["attributes"].items()}
        W = np.zeros((len(A["POSITION"]), len(self.bones)))
        w = A["WEIGHTS_0"] / np.maximum(A["WEIGHTS_0"].sum(1, keepdims=True), 1e-6)
        for k in range(4):
            np.add.at(W, (np.arange(len(W)), A["JOINTS_0"][:, k].astype(int)), w[:, k])
        T = [to_z(self.acc(t["POSITION"])) * 1000 for t in p.get("targets", [])]
        return NS(mat=self.j["materials"][p["material"]]["name"], X=to_z(A["POSITION"].astype(float)) * 1000, N=to_z(A["NORMAL"].astype(float)), U=A["TEXCOORD_0"].astype(float),
                  C=A["COLOR_0"][:, :3].astype(float), W=W, F=self.acc(p["indices"]).reshape(-1, 3).astype(int), D=stack(T, len(W)), old=True,
                  DN=stack([to_z(self.acc(t["NORMAL"])) for t in p.get("targets", [])], len(W)))


def write_glb(path, bones, nodes, maps):
    """Vain osat: solmut, luuranko nimillä ja kankaiden kartat. Muut materiaalit ovat nimiä, joita splice pitää pohjasta."""
    blob, views, accs = bytearray(), [], []

    def view(raw, target=None):
        blob.extend(b"\0" * (-len(blob) % 4))
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(raw)} | ({"target": target} if target else {}))
        blob.extend(raw)
        return len(views) - 1

    def acc(a, kind, target=34962, norm=False, bounds=False):
        ct = {"f": 5126, "B": 5121, "H": 5123, "I": 5125}[a.dtype.char.replace("L", "I")]
        q = {"bufferView": view(a.tobytes(), target), "componentType": ct, "count": len(a), "type": kind}
        if norm:
            q["normalized"] = True
        if bounds:
            q |= {"min": a.min(0).tolist(), "max": a.max(0).tolist()}
        accs.append(q)
        return len(accs) - 1
    mats = list(dict.fromkeys(p.mat for ps in nodes.values() for p in ps))
    J = {"asset": {"version": "2.0"}, "scene": 0, "extensionsUsed": ["EXT_texture_webp"], "materials": [], "textures": [], "images": [], "meshes": [],
         "samplers": [{"magFilter": 9729, "minFilter": 9987}], "nodes": [{"name": b} for b in bones], "skins": [{"joints": list(range(len(bones)))}]}
    for m in mats:
        q = {"name": m, "doubleSided": True, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": .95}}
        if m in maps:
            for raw, key in zip(maps[m], ("normalTexture", "baseColorTexture")):
                J["images"].append({"bufferView": view(raw), "mimeType": "image/webp", "name": f"{m.lower()}_{'nor' if key[0] == 'n' else 'vari'}_kudos"})
                J["textures"].append({"sampler": 0, "extensions": {"EXT_texture_webp": {"source": len(J["images"]) - 1}}})
                (q if key[0] == "n" else q["pbrMetallicRoughness"])[key] = {"index": len(J["textures"]) - 1}
        J["materials"].append(q)
    f4 = lambda a: np.ascontiguousarray(a, np.float32)
    for name, ps in nodes.items():
        out = []
        for p in ps:
            order = np.argsort(-p.W, 1)[:, :4]
            w = np.take_along_axis(p.W, order, 1)
            w = w / w.sum(1, keepdims=True)
            wi = np.floor(w * 255).astype(int)
            wi[:, 0] += 255 - wi.sum(1)
            order = np.where(wi > 0, order, 0)
            col = np.concatenate([np.clip(p.C, 0, 1), np.ones((len(p.C), 1))], 1)
            at = {"POSITION": acc(f4(to_y(p.X) * .001), "VEC3", bounds=True), "NORMAL": acc(f4(to_y(p.N)), "VEC3"), "TEXCOORD_0": acc(f4(p.U), "VEC2"),
                  "COLOR_0": acc(np.round(col * 65535).astype(np.uint16) if p.old else np.round(col * 255).astype(np.uint8), "VEC4", norm=True),
                  "JOINTS_0": acc(order.astype(np.uint8), "VEC4"), "WEIGHTS_0": acc(wi.astype(np.uint8), "VEC4", norm=True)}
            idx = p.F.astype(np.uint16 if len(p.X) < 65535 else np.uint32).ravel()
            q = {"attributes": at, "indices": acc(idx, "SCALAR", 34963), "material": mats.index(p.mat)}
            if len(p.D):
                q["targets"] = [{"POSITION": acc(f4(to_y(d) * .001), "VEC3", bounds=True), "NORMAL": acc(f4(to_y(n)), "VEC3")} for d, n in zip(p.D, p.DN)]
            out.append(q)
        n_t = len(ps[0].D)
        J["meshes"].append({"name": name, "primitives": out} | ({"weights": [0.] * n_t} if n_t else {}))
        J["nodes"].append({"name": name, "mesh": len(J["meshes"]) - 1, "skin": 0})
    J["scenes"] = [{"nodes": list(range(len(J["nodes"])))}]
    blob.extend(b"\0" * (-len(blob) % 4))
    J |= {"buffers": [{"byteLength": len(blob)}], "bufferViews": views, "accessors": accs}
    text = json.dumps(J, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    Path(path).write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text +
                           struct.pack("<I4s", len(blob), b"BIN\0") + blob)


# ---------- kankaat ----------
def grey(k, mean):
    """Harmaa kartta (sRGB 0..255), jonka lineaarinen keskiarvo on `mean`."""
    a, b = 1., 1.
    k = k / k.mean()
    for _ in range(40):
        lin = np.clip(mean * a * k, 0, 1)
        a *= mean / lin.mean()
    lin = np.clip(mean * a * k, 0, 1)
    return 255 * np.where(lin <= .0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - .055)


def cloth_px(kind):
    """Kudoksen suhteellinen kirkkaus (lineaarinen) ja korkeus pikseleinä, 512 x 512."""
    n = 512
    if kind == "kaare":
        rgb, h = F.wrap_maps()
        return (rgb.mean(-1) / rgb.mean()) ** 2.2, h
    twill = kind.startswith("villa")
    threads, seed = {"villa": (96, 451), "villa_hieno": (96, 452), "pellava": (90, 61), "palttina": (62, 63)}[kind]
    h, tone, ply, noise = F.weave(n, threads, seed, twill)
    clamp = F.clamp
    if twill:                                                 # harmaantuvaa villaa: vaaleita ja tummia kuituja, ettei tumma sävy puuroudu
        fuzz, fuzz2 = noise(n), noise(n // 2)
        fibre = clamp(noise(150, 45) + .8 * fuzz - 1.5) + clamp(noise(45, 150) + .8 * fuzz - 1.5)
        dark = clamp(noise(130, 35) + .7 * fuzz2 - 1.5) + clamp(noise(35, 130) + .7 * fuzz2 - 1.5)
        k = .60 + .44 * h + .08 * tone + .05 * ply + .09 * fuzz + .035 * (noise(5) + .7 * noise(15)) + .50 * fibre - .28 * dark
        return np.maximum(k, .08), 1.25 * h + .18 * ply + .26 * fuzz + .5 * fibre
    slub = np.maximum(clamp(noise(12, 90) - 1.2), clamp(noise(90, 12) - 1.2))
    if kind == "pellava":
        return .62 + .42 * h + .08 * tone + .05 * noise(n) + .05 * noise(6) + .14 * slub, 1.1 * h + .12 * noise(n) + .4 * slub
    return .44 + .62 * h + .11 * tone + .06 * noise(n) + .06 * noise(6) + .20 * slub, 1.9 * h + .15 * noise(n) + .7 * slub      # karkea palttina näkyy auringossakin


def cloth_maps(kind, mean):
    """(normaalikartta, värikartta) WebP-tavuina."""
    k, h = cloth_px(kind)
    rgb = np.stack([grey(k, m) for m in mean], -1)
    m = F.material("tmp", rgb, h, .95)
    out = []
    for key, q in (("Normal", 84), ("Color", 80)):
        im = bpy.data.images[f"tmp_{key}"]
        f = CARDS / f"_{kind}_{key}.webp"
        im.filepath_raw, im.file_format = str(f), "WEBP"
        im.save(quality=q)
        out.append(f.read_bytes())
        f.unlink()
        bpy.data.images.remove(im)
    bpy.data.materials.remove(m)
    return out


def old_means(g):
    """Vanhojen karttojen lineaariset keskiarvot materiaaleittain (Blender purkaa WebP:n)."""
    out = {}
    for m in g.j["materials"]:
        t = m["pbrMetallicRoughness"].get("baseColorTexture")
        if not t:
            continue
        t = g.j["textures"][t["index"]]
        src = t["extensions"]["EXT_texture_webp"]["source"] if "extensions" in t else t["source"]
        v = g.j["bufferViews"][g.j["images"][src]["bufferView"]]
        f = CARDS / "_vanha.webp"
        f.write_bytes(g.b[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]])
        im = bpy.data.images.load(str(f))
        a = np.zeros(im.size[0] * im.size[1] * 4, np.float32)
        im.pixels.foreach_get(a)
        a = a.reshape(-1, 4)[:, :3]
        out[m["name"]] = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).mean(0)
        bpy.data.images.remove(im)
        f.unlink()
    return out


# ---------- pinta ----------
def weld(ps):
    """Yhteinen numerointi kaikkien annettujen palojen samoille pisteille."""
    X = np.concatenate([p.X for p in ps])
    _, first, inv = np.unique(np.round(X, 1), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    at = np.cumsum([0] + [len(p.X) for p in ps])
    return X[first], [inv[a:b] for a, b in zip(at, at[1:])]


def normals_of(X, T):
    n = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
    N = np.zeros_like(X)
    for k in range(3):
        np.add.at(N, T[:, k], n)
    return unit(N)


def weld_normals(ps):
    X, inv = weld(ps)
    N = normals_of(X, np.concatenate([i[p.F] for p, i in zip(ps, inv)]))
    return [N[i] for i in inv]


def refine(ps, limit):
    """Halkaisee tavoitetta pidemmät särmät; päätös riippuu vain särmän päiden paikoista, joten saumat pysyvät kiinni."""
    for _ in range(4):
        Ns, split = weld_normals(ps), 0
        for p, N in zip(ps, Ns):
            E = np.sort(np.concatenate([p.F[:, [k, (k + 1) % 3]] for k in range(3)]), 1)
            E, inv = np.unique(E, axis=0, return_inverse=True)
            inv = inv.reshape(3, -1).T
            a, b = E.T
            A, B, na, nb = p.X[a], p.X[b], N[a], N[b]
            mid = (A + B) / 2
            cut = np.linalg.norm(A - B, axis=1) > limit(mid) * 1.18
            split += cut.sum()
            new = np.full(len(E), -1)
            new[cut] = len(p.X) + np.arange(cut.sum())
            bend = -(((mid - A) * na).sum(1)[:, None] * na + ((mid - B) * nb).sum(1)[:, None] * nb) / 2      # Phong-pyöristys
            bend *= ((na * nb).sum(1) > .6)[:, None] * .8
            q = lambda V: np.concatenate([V, ((V[a] + V[b]) / 2)[cut]])
            X = np.concatenate([p.X, (mid + bend)[cut]])
            p.U, p.C, p.W, p.N = q(p.U), q(p.C), q(p.W), unit(q(p.N))
            p.D = stack([q(d) for d in p.D], len(X))
            p.X = X
            tri = []
            for f, m in zip(p.F.tolist(), new[inv].tolist()):
                on = [k for k in range(3) if m[k] >= 0]
                if not on:
                    tri.append(f)
                elif len(on) == 3:
                    tri += [[f[0], m[0], m[2]], [m[0], f[1], m[1]], [m[2], m[1], f[2]], [m[0], m[1], m[2]]]
                elif len(on) == 1:
                    k = on[0]
                    tri += [[f[k], m[k], f[(k + 2) % 3]], [m[k], f[(k + 1) % 3], f[(k + 2) % 3]]]
                else:
                    k = next(k for k in range(3) if m[k] < 0)   # ehjä särmä k..k+1
                    u, v, w, r, s = f[k], f[(k + 1) % 3], f[(k + 2) % 3], m[(k + 1) % 3], m[(k + 2) % 3]
                    tri.append([s, r, w])
                    if ((X[u] - X[r]) ** 2).sum() < ((X[v] - X[s]) ** 2).sum():
                        tri += [[u, v, r], [u, r, s]]
                    else:
                        tri += [[u, v, s], [v, r, s]]
            p.F = np.array(tri)
        if not split:
            break


def trim(p, keep):
    """Jättää kolmiot, joille keep on tosi, ja pudottaa turhat verteksit."""
    p.F = p.F[keep]
    used, inv = np.unique(p.F, return_inverse=True)
    p.F = inv.reshape(-1, 3)
    p.X, p.N, p.U, p.C, p.W, p.D = p.X[used], p.N[used], p.U[used], p.C[used], p.W[used], p.D[:, used]


def flatten(X, T, uv0, iters=45):
    """ARAP-kaava kolmioille (P.arap olettaa nelikulmiot): uv mm:nä, suunta vanhasta kaavasta."""
    e1, e2 = X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]
    x1 = np.maximum(np.linalg.norm(e1, axis=1), 1e-3)
    x2 = (e1 * e2).sum(1) / x1
    y2 = np.sqrt(np.maximum((e2 ** 2).sum(1) - x2 ** 2, 1e-4))
    Q = np.stack([np.zeros((len(T), 2)), np.stack([x1, 0 * x1], -1), np.stack([x2, y2], -1)], 1)
    d1, d2 = uv0[T[:, 1]] - uv0[T[:, 0]], uv0[T[:, 2]] - uv0[T[:, 0]]
    if (d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() < 0:
        Q[..., 1] *= -1
    n = len(X)
    L, cot = np.zeros((n, n)), []
    for k in range(3):
        a, b = Q[:, (k + 1) % 3] - Q[:, k], Q[:, (k + 2) % 3] - Q[:, k]
        w = np.clip((a * b).sum(1) / np.maximum(np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]), 1e-3), .05, 20)
        cot.append(w)
        i, j = T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        np.add.at(L, (i, j), -w), np.add.at(L, (j, i), -w), np.add.at(L, (i, i), w), np.add.at(L, (j, j), w)
    L[np.arange(n), np.arange(n)] += 1e-6
    Li, uv = np.linalg.inv(L), uv0.copy()
    for _ in range(iters):
        S = sum(cot[k][:, None, None] * np.einsum("ni,nj->nij", uv[T[:, (k + 1) % 3]] - uv[T[:, (k + 2) % 3]], Q[:, (k + 1) % 3] - Q[:, (k + 2) % 3]) for k in range(3))
        A, _, B = np.linalg.svd(S)
        A[:, :, 1] *= np.sign(np.linalg.det(A @ B))[:, None]
        R, rhs = A @ B, np.zeros((n, 2))
        for k in range(3):
            i, j = (k + 1) % 3, (k + 2) % 3
            d = cot[k][:, None] * np.einsum("nij,nj->ni", R, Q[:, i] - Q[:, j])
            np.add.at(rhs, T[:, i], d), np.add.at(rhs, T[:, j], -d)
        uv = Li @ rhs
    a, b = uv - uv.mean(0), uv0 - uv0.mean(0)
    t = -math.atan2((b[:, 0] * a[:, 1] - b[:, 1] * a[:, 0]).sum(), (a * b).sum())
    return a @ np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]]).T + uv0.mean(0)


def lip(p, below):
    """Kankaan paksuus: reunan sisäpuolelle kääntyy tumma 9 mm kaistale."""
    _, w = np.unique(np.round(p.X, 1), axis=0, return_inverse=True)
    w = w.ravel()
    E = np.concatenate([p.F[:, [k, (k + 1) % 3]] for k in range(3)])
    key, inv, n = np.unique(np.sort(w[E], 1), axis=0, return_inverse=True, return_counts=True)
    E = E[(n[inv.ravel()] == 1)]
    E = E[(p.X[E, 2] < below).all(1)]
    v, i = np.unique(E, return_inverse=True)
    i = i.reshape(-1, 2) + len(p.X)
    p.X[v] += p.N[v] * 3
    a = len(p.X) + len(v)
    inner = p.X[v] - p.N[v] * 10 + [0, 0, 3]
    p.F = np.concatenate([p.F, np.stack([i[:, 1], i[:, 0], i[:, 0] + len(v)], 1), np.stack([i[:, 1], i[:, 0] + len(v), i[:, 1] + len(v)], 1)])
    dark = p.C[v] * [.62, .62, .62, 1][:p.C.shape[1]]
    down = np.tile([0., 0., -1.], (len(v), 1))
    p.X, p.N, p.U = np.concatenate([p.X, p.X[v], inner]), np.concatenate([p.N, down, down]), np.concatenate([p.U, p.U[v], p.U[v]])
    p.C, p.W, p.D, p.DN = np.concatenate([p.C, dark, dark]), np.concatenate([p.W, p.W[v], p.W[v]]), np.concatenate([p.D, p.D[:, v], p.D[:, v]], 1), np.concatenate([p.DN, p.DN[:, v], p.DN[:, v]], 1)


def split_back(p, cy):
    """Etu- ja takakappale erilleen (sivusauma), jotta kudos kulkee pystyyn kummassakin."""
    back = p.X[p.F, 1].mean(1) > cy
    both = np.intersect1d(p.F[back], p.F[~back])
    new = np.arange(len(p.X))
    new[both] = len(p.X) + np.arange(len(both))
    p.F = np.where(back[:, None], new[p.F], p.F)
    for k in ("X", "N", "U", "C", "W"):
        setattr(p, k, np.concatenate([getattr(p, k), getattr(p, k)[both]]))
    p.U[np.unique(p.F[back])] += 50          # eri kaava
    p.D, p.DN = [np.concatenate([d, d[:, both]], 1) for d in (p.D, p.DN)]


def unwrap(p, tile, arm=None):
    """Uusi mittakaavainen kaava vanhan saumoilla."""
    _, w = np.unique(np.concatenate([np.round(p.X, 1), np.round(p.U, 4)], 1), axis=0, return_inverse=True)
    w = w.ravel()
    k = w.max() + 1
    up = np.arange(k)
    T = w[p.F]
    while True:                                               # kappaleet: pienin numero leviää kolmioita pitkin
        m = up[T].min(1)
        new = up.copy()
        for c in range(3):
            np.minimum.at(new, T[:, c], m)
        if (new == up).all():
            break
        up = new
    X, U = np.zeros((k, 3)), np.zeros((k, 2))
    X[w], U[w] = p.X, p.U
    e = np.linalg.norm(X[T[:, 0]] - X[T[:, 1]], axis=1) / np.maximum(np.linalg.norm(U[T[:, 0]] - U[T[:, 1]], axis=1), 1e-6)
    U = U * np.median(e)
    if arm is not None:
        arm_w = np.zeros(k)
        arm_w[w] = arm
    for r in np.unique(up[T[:, 0]]):
        t = T[up[T[:, 0]] == r]
        used, inv = np.unique(t, return_inverse=True)
        if len(used) > 3:
            U[used] = flatten(X[used], inv.reshape(-1, 3), U[used])
            if arm is not None and (arm_w[used][inv.reshape(-1, 3)].mean(1) < .1).mean() > .15:      # loimi pystyyn: kaavaa kierretään lähimpään suoraan
                t = inv.reshape(-1, 3)
                x, y = X[used][t], U[used][t]
                e, u = np.stack([x[:, 1] - x[:, 0], x[:, 2] - x[:, 0]], 1), np.stack([y[:, 1] - y[:, 0], y[:, 2] - y[:, 0]], 1)
                det = np.linalg.det(u)
                ok = (np.abs(det) > 8) & (arm_w[used][t].mean(1) < .1)
                grad = np.linalg.solve(u[ok], e[ok][:, :, 2:])[:, :, 0]
                s = (grad * np.abs(det[ok])[:, None]).sum(0)
                an = math.atan2(s[1], s[0])
                t = round(an / (math.pi / 2)) * math.pi / 2 - an
                print(f"   kaava {len(used)} pistettä: kierto {math.degrees(t):.0f} astetta")
                U[used] = U[used] @ np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]]).T
    p.U = U[w] / tile


def uv_scale(p, tile):
    """Kudoksen venymä kolmioittain (pinnan mitta / kuvion mitta) molempiin suuntiin."""
    e = np.stack([p.X[p.F[:, 1]] - p.X[p.F[:, 0]], p.X[p.F[:, 2]] - p.X[p.F[:, 0]]], -1)
    u = np.stack([p.U[p.F[:, 1]] - p.U[p.F[:, 0]], p.U[p.F[:, 2]] - p.U[p.F[:, 0]]], -1) * tile
    ok = np.abs(np.linalg.det(u)) > 8
    J = e[ok] @ np.linalg.inv(u[ok])
    return np.linalg.svd(J, compute_uv=False)


# ---------- laskokset ----------
class Drape:
    """Siirtymäkenttä D(paikka, normaali, käsivarren osuus). Mitat mm."""

    def __init__(self, g, cfg, shell):
        self.cfg, self.b = cfg, g.head
        self.lo, self.hi = cfg["belt"]
        self.k = (self.b["neck"][2] - (self.lo + self.hi) / 2) / 445
        self.pl = F.Folk.__new__(F.Folk)
        self.pl.cfg = dict(seed=cfg["seed"])
        X = np.concatenate([p.X for p in shell])
        # Kierron paikka c kaarenpituutena helman yläosan renkaasta, jotta laskosten väli on tasainen kapealla kyljelläkin.
        ring = X[np.abs(X[:, 2] - (self.lo - 60)) < 45]
        self.cy = (ring[:, 1].min() + ring[:, 1].max()) / 2
        a = np.arctan2(ring[:, 0], -(ring[:, 1] - self.cy)) / TAU % 1
        r = np.hypot(ring[:, 0], ring[:, 1] - self.cy)
        q = np.linspace(0, 1, 73)
        rr = np.array([np.median(r[np.abs((a - x + .5) % 1 - .5) < .03]) for x in q])
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(np.stack([rr * np.sin(TAU * q), rr * np.cos(TAU * q)]), axis=1)))]
        self.q, self.s = q, s / s[-1]
        self.y_at = np.polyfit(*np.array([(z, (lambda y: (y.min() + y.max()) / 2)(X[(np.abs(X[:, 2] - z) < 30) & (np.abs(X[:, 0]) < 120), 1]))
                                          for z in np.linspace(cfg["hem"] + 35, self.lo - 20, 8)]).T, 1)
        self.arms = {}
        for s_, sg in (("L", 1), ("R", -1)):
            m = F.FolkArm.__new__(F.FolkArm)
            m.A, m.B, m.C = [self.b[n + "_" + s_] for n in ("upper_arm", "forearm", "hand")]
            m.sg, m.side, m.Lu, m.Lf = sg, s_, np.linalg.norm(m.B - m.A), np.linalg.norm(m.C - m.B)
            m.u, m.f = unit(m.B - m.A), unit(m.C - m.B)
            self.arms[s_] = m
        for m in self.arms.values():
            Y = np.concatenate([p.X[self.arm_share(p, g.bones) > .9] for p in shell])
            Y = Y[Y[:, 0] * m.sg > 0]
            m.cuff = np.percentile(self.on_arm(m, Y)[1], 99.7)

    @staticmethod
    def arm_share(p, bones):
        return p.W[:, [i for i, b in enumerate(bones) if b.startswith(("upper_arm", "forearm", "hand", "finger"))]].sum(1)

    def turn(self, X):
        cy = np.where(X[:, 2] < self.lo, np.polyval(self.y_at, X[:, 2]), self.cy)
        return np.interp(np.arctan2(X[:, 0], -(X[:, 1] - cy)) / TAU % 1, self.q, self.s)

    @staticmethod
    def on_arm(m, X):
        du, df = (X - m.A) @ m.u, (X - m.B) @ m.f
        t = smooth(-45, 45, (du - m.Lu + df) / 2)
        d = np.where(t < .5, np.minimum(du, m.Lu + df * (df > 0) + (du - m.Lu) * (df <= 0)), m.Lu + df)
        c, ax, e1, e2 = m.frame(d)
        v = X - c
        return np.arctan2((v * e2).sum(1), (v * e1).sum(1)) / TAU % 1, d

    def body(self, X, N):
        """Yläosa: pussitus vyön yli, vyöstä nousevat poimut ja kainaloiden vedot."""
        cfg, sd, k = self.cfg, self.cfg["seed"], self.k
        c, h = self.turn(X), (X[:, 2] - self.hi)
        hk = h / k
        side, front, back = np.abs(np.sin(TAU * c)), np.maximum(0, np.cos(TAU * c)), np.maximum(0, -np.cos(TAU * c))
        u = .5 + .5 * np.clip(wave(c, sd, (3, 4, 7, 2), (.42, .40, .26, .20)) / .8, -1, 1)
        bul = (19 + 8 * u + 5 * back + 3 * side) * cfg["blouse"] * (1 - cfg.get("flat_back", 0) * np.sqrt(back))
        out = bul * smooth(-5, 15, h) * (1 - smooth(34, 185 * k, h))
        out += wave(c + .004 * np.sin(TAU * 3 * c), sd + 2, (13, 17, 9), (.5, .35, .4)) * 5 * smooth(0, 14, h) * smooth(75, 25, h)
        out -= .75 * P.Body.dents(None, c, np.maximum(h, 0), sd) * smooth(4, 26, h)
        g = self.pl.fold(c + .03 * np.sin(TAU * 2 * c + 1) * hk / 200, .2 + 0 * h)
        out += 11 * g * smooth(25, 65, hk) * smooth(300, 110, hk)
        x = np.where(((c + .5) % 1 - .5) > 0, 1., -1.)
        for q, (h0, sl, am, wd) in enumerate(((268, 150, 13., 27), (200, 175, 12., 27))):
            for face, sh in ((front, 0), (back, 22)):
                line = hk - (h0 + sh + 13 * x * (q - .5)) + sl * (1 - side)
                out += am * (pulse(line, wd) - .5 * pulse(line - 1.8 * wd, wd)) * smooth(.08, .45, side) * smooth(1., .82, side) * (face > .02)
        n = unit(N * [1, 1, .35])
        D = n * out[:, None]
        D[:, 2] -= (8 + 8 * u) * cfg["blouse"] * smooth(-5, 7, h) * smooth(62, 14, h) * (1 - .6 * pulse((c + .5) % 1 - .5, .035))
        return D * (h > -6)[:, None]

    def skirt(self, X, N):
        cfg = self.cfg
        t = np.clip((self.lo + 4 - X[:, 2]) / (self.lo + 4 - cfg["hem"]), 0, 1.05)
        c = self.turn(X)
        f = self.pl.fold(c, t)
        out = f * lerp(16, 21, t) * cfg["fold"] * smooth(0, .11, t) + 9 * smooth(0, .12, t) + 5 * smooth(.2, 1, t) * wave(c, cfg["seed"] + 8, (2, 3, 5), (.5, .5, .3))
        D = unit(N * [1, 1, 0]) * out[:, None]
        D[:, 2] += t * (3 * np.sin(TAU * (3 * c + .6)) - 2 * f)
        return D

    def sleeve(self, X, N):
        D = np.zeros_like(X)
        for m in self.arms.values():
            q = X[:, 0] * m.sg > 0
            th, d = self.on_arm(m, X[q])
            calm = smooth(m.cuff - 26, m.cuff - 42, d)
            r = 1.35 * m.folds(th, d, m.cuff) * calm
            r += (3 + 7 * np.maximum(0, np.cos(TAU * th))) * smooth(70, 170, d) * calm        # väljyys, joka roikkuu alapuolella
            r += 6 * pulse(d - m.cuff + 52, 24) * (.6 + .4 * np.sin(TAU * th + 2))
            D[q] = N[q] * r[:, None]
        return D

    def __call__(self, X, N, arm, low):
        """low: 1 helma, 0 yläosa."""
        a = smooth(.35, .7, arm)[:, None]
        D = np.where((np.asarray(low) > .5)[:, None], self.skirt(X, N), self.body(X, N))
        return D * (1 - a) + self.sleeve(X, N) * a


def rays(tree, X, V, back, far):
    """Etäisyys pinnasta suuntaan V ensimmäiseen osumaan; back mm takaa aloitettuna. inf = ei osumaa."""
    out = np.full(len(X), np.inf)
    for i, (x, v) in enumerate(zip(X - V * back, V)):
        h = tree.ray_cast(Vector(x), Vector(v), back + far)
        if h[0]:
            out[i] = h[3] - back
    return out


def cavity(X, T, N):
    E = np.unique(np.sort(np.concatenate([T[:, [k, (k + 1) % 3]] for k in range(3)]), 1), axis=0)
    E = np.concatenate([E, E[:, ::-1]])
    deg = np.maximum(np.bincount(E[:, 0], minlength=len(X)), 1)[:, None]

    def mean(A):
        S = np.zeros_like(A)
        np.add.at(S, E[:, 0], A[E[:, 1]])
        return S / deg
    d = ((mean(mean(mean(X))) - X) * N).sum(1)
    d -= np.median(d)
    d = .6 * d + .4 * mean(d[:, None])[:, 0]
    return np.clip(1 - .062 * d, .6, 1.12)


def dress(h, g):
    """Palauttaa {solmu: [palat]}: tihennetyt ja laskostetut kankaat."""
    cfg = GUESTS[h]
    pre = f"char_{h}"
    lo, hi = cfg["belt"]
    runo = cfg.get("keep_prims")
    copy = lambda p: NS(**{k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in vars(p).items()})
    layers = {l: [copy(p) for p in g.nodes[pre + ("_" + l if l else "")]] for l in cfg["layers"]}
    if runo:
        rest = [p for p in layers[""] if p.mat not in (cfg["shell"], "R_Kirjonta")]
        layers = {"": [p for p in layers[""] if p.mat in (cfg["shell"], "R_Kirjonta")]}
        gear = [p for p in rest if p.mat in cfg["gear"]]
    else:
        gear = [p for l in cfg["gear"] for p in g.nodes[f"{pre}_{l}"]]
    top = [p for l in ("paita", "helma", "") if l in layers for p in layers[l] if p.mat == cfg["shell"]]
    dr = Drape(g, cfg, top)
    e0, e1, e2 = cfg["edge"]

    def limit(X):
        z, x = X[:, 2] - hi, np.abs(X[:, 0])
        L = np.full(len(X), float(e0))
        L = np.where((z > -12) & (z < 60) & (x < dr.b["forearm_L"][0] - 45), e1, L)
        for m in dr.arms.values():
            th, d = dr.on_arm(m, X)
            L = np.where((X[:, 0] * m.sg > dr.b["upper_arm_L"][0]) & (np.abs(d - m.Lu) < 75), e2, L)
        return L
    out = {}
    # Liivin kädentie: vanhassa sen pohja seurasi olkavartta 75-prosenttisesti ja kiertyi kainaloon. Nyt se seuraa kylkeä
    # ja aukko on alareunasta väljempi; paidan peittyvä kylki saa painonsa samasta pinnasta (under).
    J = {b: i for i, b in enumerate(g.bones)}
    straps = np.concatenate([p.X for l in ("kontti", "sakki") if pre + "_" + l in g.nodes for p in g.nodes[f"{pre}_{l}"]]) if "liivi" in layers else None
    for p in layers.get("liivi", []):
        z = p.X[:, 2]
        # Kantohihna seuraa vanhoja painoja, joten sen alla liivi pitää ne.
        free = smooth(10, 65, np.array([np.sqrt(((straps - x) ** 2).sum(1).min()) for x in p.X]))
        for s_, sg in (("L", 1), ("R", -1)):
            a = J["upper_arm_" + s_]
            give = p.W[:, a] * (1 - lerp(.12, .85, smooth(1215, 1385, z))) * free
            up = smooth(1080, 1230, z)
            p.W[:, a] -= give
            p.W[:, J["chest"]] += give * lerp(.45, 1, up)
            p.W[:, J["spine"]] += give * lerp(.55, 0, up)
            rim = smooth(120, 175, p.X[:, 0] * sg) * smooth(1262, 1185, z) * smooth(1060, 1150, z)
            p.X[:, 2] -= 20 * rim

    def under(l):
        """Paidan pisteille: kuinka syvällä liivin alla (0 reunalla, 1 yli 20 mm reunasta) ja liivin painot samassa kohdassa."""
        v = vests[l]
        X, (inv,) = weld([v])
        T = inv[v.F]
        E, n = np.unique(np.sort(np.concatenate([T[:, [k, (k + 1) % 3]] for k in range(3)]), 1), axis=0, return_counts=True)
        rim = E[n == 1]
        rim = np.concatenate([X[rim[:, 0]] * (1 - q) + X[rim[:, 1]] * q for q in (0, .33, .67)])
        rim = rim[np.abs(rim[:, 2] - (lo + hi) / 2) > 75]     # vyön kohdalla liivi jatkuu helmaksi
        tree, WX = BVHTree.FromPolygons([Vector(x) for x in X], [tuple(f) for f in T]), np.zeros((len(X), v.W.shape[1]))
        WX[inv] = v.W
        VN = unit(np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]))

        def f(P_, weights=False):
            c, w, near = np.zeros(len(P_)), np.zeros((len(P_), WX.shape[1])), np.zeros(len(P_))
            for i, x in enumerate(P_):
                q, _, k, d = tree.find_nearest(Vector(x), 45)
                if q is None:
                    continue
                v = x - np.array(q)
                up = v @ VN[k]
                if up > 4:                                     # hiha riippuu liivin ulkopuolella
                    continue
                side = np.linalg.norm(v - VN[k] * up)          # > 0: piste on liivin reunan ohi
                c[i] = smooth(0, 20, np.sqrt(((rim - np.array(q)) ** 2).sum(1).min())) * smooth(9, 3, side)
                near[i] = smooth(42, 12, side)                 # kädentien suulla hihan juuri seuraa liivin reunaa
                e = 1 / np.maximum(np.linalg.norm(X[T[k]] - np.array(q), axis=1), 1.) ** 2
                w[i] = e @ WX[T[k]] / e.sum()
            return (near, w) if weights else c
        return f
    vests = {l: copy([p for p in layers[l] if p.mat == "V_Paallys"][0]) for l in layers if l.startswith("liivi")}

    def tree_for(ps):
        at = np.cumsum([0] + [len(p.X) for p in ps])
        return BVHTree.FromPolygons([Vector(x) for p in ps for x in p.X], [tuple(f + a) for p, a in zip(ps, at) for f in p.F])
    # Hihna ja vyö painavat kangasta; riippuva pussi ja puukko heiluvat, joten niiden takana kangas jää vanhalle paikalleen.
    loose = [] if runo else [p for l in ("pussit", "puukko") for p in g.nodes[f"{pre}_{l}"]]
    gear_trees = [(tree_for([p for p in gear if not any(p is q for q in loose)]), 4.)] + ([(tree_for(loose), 10.)] if loose else [])
    for l, ps in layers.items():
        vest = {"paita": "liivi", "helma": "liivi_helma"}.get(l)
        if vest in layers:
            cover = under(vest)
            for p in ps:
                c, w = cover(p.X, True)
                c = c[:, None]
                p.W = p.W * (1 - c) + w * c
            X, inv = weld(ps)                                  # painot tasoittuvat liivin alta hihaan ilman jyrkkää rajaa
            W, keep = np.zeros((len(X), ps[0].W.shape[1])), np.zeros(len(X))
            for p, i in zip(ps, inv):
                W[i] = p.W
            T = np.concatenate([i[p.F] for p, i in zip(ps, inv)])
            E = np.unique(np.sort(np.concatenate([T[:, [k, (k + 1) % 3]] for k in range(3)]), 1), axis=0)
            E = np.concatenate([E, E[:, ::-1]])
            deg = np.maximum(np.bincount(E[:, 0], minlength=len(X)), 1)[:, None]
            m = (smooth(105, 135, np.abs(X[:, 0])) * smooth(330, 280, np.abs(X[:, 0])) * smooth(1040, 1090, X[:, 2]) * (1 - .75 * cover(X, True)[0]))[:, None]
            for _ in range(8):
                Q = np.zeros_like(W)
                np.add.at(Q, E[:, 0], W[E[:, 1]])
                W += m * .5 * (Q / deg - W)
            for p, i in zip(ps, inv):
                p.W = W[i]
            hide = lambda X, cover=cover: np.where(cover(X) > .6, 52., 0.)
        else:
            hide = lambda X: np.zeros(len(X))
        if l in ("paita", "liivi"):                           # vyön alla riittää lyhyt limitys helman kanssa
            for p in ps:
                if p.X[:, 2].min() < lo - 14:
                    arm = dr.arm_share(p, g.bones) > .5
                    trim(p, (p.X[p.F, 2].max(1) > lo - 14) | arm[p.F].any(1))
        main = [p for p in ps if p.mat != "V_Turkis"]
        refine(main, lambda X: np.maximum(limit(X), hide(X)))
        if len(main) < len(ps):
            refine([p for p in ps if p.mat == "V_Turkis"], lambda X: np.full(len(X), 50.))
        shell = [p for p in ps if p.mat == cfg["shell"] or l.startswith("liivi") and p.mat == "V_Paallys"]
        for p in ps:
            p.old = p.mat not in cfg["cloth"]
        N = weld_normals(ps)
        SX, sinv = weld(shell)
        ST = np.concatenate([i[p.F] for p, i in zip(shell, sinv)])
        SN = normals_of(SX, ST)
        stree = BVHTree.FromPolygons([Vector(x) for x in SX], [tuple(f) for f in ST])
        known = {tuple(x) for x in np.round(SX, 1)}
        X, inv = weld(ps)
        W = np.zeros((len(X), 2))                             # pinnan normaali ja käsivarren osuus yhteisille pisteille
        NN, near = np.zeros_like(X), np.zeros(len(X))
        for p, i, n in zip(ps, inv, N):
            NN[i], W[i, 0] = n, dr.arm_share(p, g.bones)
        for i, x in enumerate(np.round(X, 1)):                # päällä kulkeva nauha tai reunus: kankaan normaali alta
            if tuple(x) not in known:
                q, _, f, dist = stree.find_nearest(Vector(X[i]))
                NN[i], near[i] = unit(SN[ST[f]].mean(0)), dist
        low = np.full(len(X), float("helma" in l)) if l else (X[:, 2] < (lo + hi) / 2).astype(float)
        D = dr(X, NN, W[:, 0], low) * smooth(45, 22, near)[:, None]
        # Puristus varusteiden alla.
        lim = np.min([rays(t, X, NN, 12, 60) - m for t, m in gear_trees], 0)
        if vest in layers:                                    # paita ei saa nousta liivin läpi: molemmat puristuvat yhtä paljon
            vp = vests[vest]
            gap = rays(BVHTree.FromPolygons([Vector(x) for x in vp.X], [tuple(f) for f in vp.F]), X, NN, 0, 40)
            m = np.isfinite(gap) & np.isfinite(lim)
            lim[m] -= gap[m]
        lim = np.maximum(lim, -7.)
        q = np.flatnonzero(np.isfinite(lim))
        soft = np.full(len(X), np.inf)
        for a in range(0, len(X), 512):
            dist = np.linalg.norm(X[a:a + 512, None] - X[q][None], axis=2)
            soft[a:a + 512] = np.where(dist < 70, np.minimum(lim[q], 30)[None] + np.maximum(dist - 22, 0) * .7, np.inf).min(1)
        # Hihan ja vartalon raja: tasoitetaan kenttää, ettei kainaloon synny terävää liepettä.
        T = np.concatenate([i[p.F] for p, i in zip(ps, inv)])
        E = np.unique(np.sort(np.concatenate([T[:, [k, (k + 1) % 3]] for k in range(3)]), 1), axis=0)
        E = np.concatenate([E, E[:, ::-1]])
        deg = np.maximum(np.bincount(E[:, 0], minlength=len(X)), 1)[:, None]
        mix = (smooth(.02, .2, W[:, 0]) * smooth(.999, .93, W[:, 0]))[:, None]
        for _ in range(8):
            S = np.zeros_like(D)
            np.add.at(S, E[:, 0], D[E[:, 1]])
            D += mix * .6 * (S / deg - D)
        if vest in layers:                                    # liivin alla paita pussittaa vähemmän, on 9 mm syvemmällä ja seuraa liivin luita
            c = cover(X)[:, None]
            D = D * (1 - .6 * c) - NN * 9 * c
        dn = (D * NN).sum(1)
        over = np.maximum(dn - soft, 0)
        D -= NN * over[:, None]
        D[:, 2] *= np.clip(1 - over / 18, 0, 1)
        if vest in layers:                                    # iho ei saa tulla läpi, kun liivi on riisuttu
            room = rays(tree_for(g.nodes[pre + "_vartalo"]), X, -NN, 4, 40) - 7
            dn = (D * NN).sum(1)
            D += NN * np.where(np.isfinite(room), np.maximum(-np.maximum(room, 0) - dn, 0), 0)[:, None]
        Y = X + D
        if l == "paita" and vest in layers:                   # ihon pisteet, jotka jäisivät ulkopuolelle, työntävät kangasta
            B = np.concatenate([p.X for p in g.nodes[pre + "_vartalo"]])
            B = B[(np.abs(B[:, 0]) < 230) & (B[:, 2] > lo) & (B[:, 2] < dr.b["neck"][2] - 28)]
            for _ in range(4):
                tree, FN, push = BVHTree.FromPolygons([Vector(x) for x in Y], [tuple(f) for f in T]), unit(np.cross(Y[T[:, 1]] - Y[T[:, 0]], Y[T[:, 2]] - Y[T[:, 0]])), np.zeros(len(Y))
                for x in B:
                    q, _, k, d = tree.find_nearest(Vector(x), 25)
                    if q is not None:
                        need = (x - np.array(q)) @ FN[k] + 5
                        if need > 0:
                            push[T[k]] = np.maximum(push[T[k]], min(need, 14))
                Y += NN * (push * smooth(dr.b["neck"][2] - 10, dr.b["neck"][2] - 28, X[:, 2]))[:, None]
        YN = normals_of(Y, T)
        cav = cavity(Y, T, YN)
        if low.any():                                         # vyön ja pussituksen varjo helman yläreunassa
            cav = np.where(low > .5, cav * lerp(.70, 1, smooth(-6, 60, lo - X[:, 2])), cav)
        h_ = X[:, 2] - hi
        cav = np.where((low < .5) & (W[:, 0] < .5), cav * lerp(.72, 1, smooth(0, 16, h_)), cav)
        for p, i in zip(ps, inv):
            p.X = Y[i]
            new = YN[i]
            thick = (p.N * N[ps.index(p)]).sum(1) < .5       # ohuen reunan taite ja nurja puoli pitävät vanhan suuntansa
            p.N = np.where(thick[:, None], p.N, new)
            p.C = np.maximum(p.C * np.clip(cav[i], .6, 1)[:, None], .6) if not p.old else np.minimum(p.C, 1) * np.clip(.35 + .65 * cav[i], .6, 1)[:, None]
            dn_ = []
            for d in p.D:
                full = np.zeros_like(Y)
                full[i] = d
                for r, j in zip(ps, inv):
                    full[j] = r.D[len(dn_)]
                dn_.append((normals_of(Y + full, T) - YN)[i] * (~thick)[:, None])
            p.DN = stack(dn_, len(p.X))
        for p in ps:
            if p.mat in cfg["cloth"]:
                if cfg.get("straight") and p.mat == cfg["shell"]:
                    split_back(p, dr.cy)
                unwrap(p, TILE[cfg["cloth"][p.mat]], dr.arm_share(p, g.bones) if cfg.get("straight") else None)
            if l == "liivi_helma" and p.mat == "V_Paallys":
                lip(p, lo - 40)
        if l == "paita":                                      # ryöstetyn veritahra on kankaan pinnalla: se seuraa pussitusta
            tree, W4 = BVHTree.FromPolygons([Vector(x) for x in X], [tuple(f) for f in T]), np.zeros((len(X), ps[0].W.shape[1]))
            for p, i in zip(ps, inv):
                W4[i] = p.W[:len(i)]                          # saumakopiot ovat lopussa
            blood = [copy(p) for p in g.nodes[pre + "_veri"]]
            for p in blood:
                for i, x in enumerate(p.X):
                    q, _, k, _ = tree.find_nearest(Vector(x))
                    A = np.vstack([X[T[k]].T, np.ones(3)])
                    b = np.clip(np.linalg.lstsq(A, np.append(np.array(q), 1), rcond=None)[0], 0, 1)
                    b /= b.sum()
                    n = unit(b @ YN[T[k]])
                    p.X[i] = b @ Y[T[k]] + n * max(np.linalg.norm(x - np.array(q)), 5.5 if vest in layers else 2.)
                    p.N[i], p.W[i] = n, b @ W4[T[k]]
            out[pre + "_veri"] = blood
        out[pre + ("_" + l if l else "")] = ps + (rest if runo else [])
    legs(h, g, cfg, out)
    if runo:                                                  # materiaalien järjestys kuten pohjassa
        order = [p.mat for p in g.nodes[pre]]
        out[pre].sort(key=lambda p: order.index(p.mat))
    return out


def legs(h, g, cfg, out):
    """Housut ja kierretyt kääreet folk_dress.legs-funktiolla hahmon omista sääristä."""
    pre = f"char_{h}"
    find = lambda node, mat: next(p for p in g.nodes[node] if p.mat == mat)
    if cfg.get("keep_prims"):
        wrap = find(pre, cfg["wraps"])
        shoes = next(p for p in g.nodes[pre] if p.mat == "C_Leather")
        low = shoes.X[shoes.F, 2].max(1) < 170
        shoes = NS(X=shoes.X, F=shoes.F[low], W=shoes.W)
    else:
        wrap, shoes = find(pre + "_kaareet", "V_Kaareet"), find(pre + "_kengat", "T_Nahka")
    fake = lambda p, nm: NS(name="kenka", W=p.W, data=NS(vertices=[NS(co=x * .001) for x in p.X], materials=[NS(name=nm)],
                                                       polygons=[NS(vertices=tuple(f), material_index=0, center=NS(z=p.X[f, 2].mean() * .001)) for f in p.F]))
    B = NS(b=g.head, base=fake(wrap, "C_Jersey"), baseP=wrap.X, cfg=dict(seed=cfg["seed"], pants=F.LINEN, leg="C_Jersey", shoes="kenka"))
    keep = F.weights_of
    F.weights_of = lambda ob, names: ob.W
    try:
        used = np.unique(shoes.F)
        inv = np.full(len(shoes.X), -1)
        inv[used] = np.arange(len(used))
        B.files = {"shoes.glb": [fake(NS(X=shoes.X[used], F=inv[shoes.F], W=shoes.W[used]), "k")]}
        B.shoe = F.shoe_shaft(B)
    finally:
        F.weights_of = keep
    part = F.legs(B, dict(linen=(1, 1, 1), wraps=(1, 1, 1)))
    X, W, _ = part.arrays()
    C, N = part.colour(), P.welded_normals([part])[0]
    wrapped = wrap.mat
    for mat, tags, node, kind in ((wrapped, ("kaare", "reuna"), "kaareet", F.WRAPS), ("V_Housut", ("housut",), "housut", F.LINEN)):
        if mat == "V_Housut" and cfg["pants"] is None:
            continue
        idx = [i for i, m in enumerate(part.M) if m == kind]
        key, F3, vs, us = {}, [], [], []
        for i in idx:                                         # kulmakohtaiset UV:t verteksikohtaisiksi
            r = []
            for v, u in zip(part.F[i], part.U[i]):
                k = (v, round(float(u[0]), 5), round(float(u[1]), 5))
                if k not in key:
                    key[k] = len(vs)
                    vs.append(v), us.append(u)
                r.append(key[k])
            F3 += [[r[0], r[1], r[2]], [r[0], r[2], r[3]]] if len(r) == 4 else [r]
        vs, F3 = np.array(vs), np.array(F3)
        Y = X[vs].copy()
        if mat == "V_Housut" and cfg["pants"] != 1:
            for s, sg in (("L", 1), ("R", -1)):
                q = Y[:, 0] * sg > 0
                K, H, A = [g.head[n + s] for n in ("shin_", "thigh_", "foot_")]
                z = Y[q, 2:3]
                ax = np.where(z > K[2], K + (H - K) * ((z - K[2]) / (H[2] - K[2])), A + (K - A) * ((z - A[2]) / (K[2] - A[2])))
                Y[q, :2] = ax[:, :2] + (Y[q, :2] - ax[:, :2]) * (1 + (cfg["pants"] - 1) * smooth(K[2] - 90, K[2] - 30, z))
        base = wrap.C.mean(0) if mat == "R_Kaare" else np.ones(3)
        nd = len(wrap.D)
        new = NS(mat=mat, X=Y, N=N[vs], U=np.array(us) * F.TILE[kind] / TILE[cfg["cloth"][mat]], C=C[vs] * base, W=W[vs], F=F3, D=np.zeros((nd, len(vs), 3)),
                 DN=np.zeros((nd, len(vs), 3)), old=False)
        if cfg.get("keep_prims"):
            out[pre] = [new if p.mat == mat else p for p in out[pre]]
        else:
            out[f"{pre}_{node}"] = [new]


# ---------- tarkistus ----------
def skin(p, M):
    H = np.concatenate([p.X * .001, np.ones((len(p.X), 1))], 1)
    return np.einsum("nb,bij,nj->ni", p.W, M, H)[:, :3] * 1000


def load_poses(h, bones):
    data = json.loads(POSES.read_text())[h]
    return {n: np.array([np.array(v[b]).reshape(4, 4) for b in bones]) for n, v in data.items()}


def copy_poses():
    rnd = lambda ps: {p: {b: [round(x, 4) for x in m] for b, m in v.items()} for p, v in ps.items()}
    src = lambda n: json.loads((KYLA / f"P/{n}.json").read_text())
    walk = src("matkavaki")
    fight = ("guard", "windup", "strike", "block", "stagger", "heavyWindup", "heavyStrike", "slashWindup", "slashStrike", "thrustWindup", "thrustStrike", "blockSide", "waveUp")
    out = {h: rnd(walk[h]) for h in GUESTS if h in walk}
    for h in ("matkamies", "kulkukauppias"):
        t = src(f"taisto_{h}")
        out[h] |= rnd({"t_" + k: t[k] for k in fight})
    out["runolaulaja"] = out.get("runolaulaja", {}) | rnd(src("runo_istuu"))
    POSES.write_text(json.dumps(out, separators=(",", ":")))
    print("ASENNOT", {h: list(v) for h, v in out.items()})


def ranked(h, nodes):
    """Oletusasun palat kerroksittain: 0 iho, 1 kääre, 2 housut, 3 paita ja helma, 4 liivi, 5 varusteet. Käsi ja hiha saavat olla kankaan edessä."""
    pre, out = f"char_{h}", []
    names = [("vartalo", 0), ("kaareet", 1), ("housut", 2), ("paita", 3), ("helma", 3), ("liivi", 4), ("liivi_helma", 4), ("kontti", 5), ("vyo", 5), ("pussit", 5), ("puukko", 5)]
    prims = {"R_Iho": 0, "C_Skin": 0, "R_Kaare": 1, "C_Wool": 2, "R_Nuttu": 3, "R_Kirjonta": 3, "C_Leather": 5, "C_Metal": 5}
    src = [(p, prims.get(p.mat)) for p in nodes[pre]] if GUESTS[h].get("keep_prims") else [(p, k) for n, k in names for p in nodes.get(f"{pre}_{n}", [])]
    for p, k in src:
        if k is not None:
            arm = Drape.arm_share(p, BONES_) > .5
            out.append((p, k, arm[p.F].any(1) if k < 5 else np.zeros(len(p.F), bool)))
    return out


def pokes(h, nodes, M, sit=0, step=11.):
    """Säteitä kymmenestä suunnasta: jos ensin osuu sisempi kerros ja heti sen alla ulompi, kerros on puhjennut. Palauttaa {pari: (cm2, mm)}."""
    X, T, K, A, n = [], [], [], [], 0
    for p, k, arm in ranked(h, nodes):
        q = NS(X=p.X + (p.D[0] * sit if len(p.D) and sit else 0), W=p.W)
        X.append(skin(q, M)), T.append(p.F + n), K.append(np.full(len(p.F), k)), A.append(arm)
        n += len(p.X)
    X, T, K, A = [np.concatenate(q) for q in (X, T, K, A)]
    FN = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
    tree = BVHTree.FromPolygons([Vector(x) for x in X], [tuple(f) for f in T])
    mid, out = (X.min(0) + X.max(0)) / 2, {}
    for i in range(10):
        a, e = TAU * i / 8 + .2, .12 if i < 8 else (.9 if i == 8 else -.6)
        d = -np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
        u = unit(np.cross(d, [0, 0, 1.]))
        v = np.cross(u, d)
        pu, pv = (X - mid) @ u, (X - mid) @ v
        for y in np.arange(pv.min(), pv.max(), step):
            for x in np.arange(pu.min(), pu.max(), step):
                o = Vector(mid + u * x + v * y - d * 1500)
                D = Vector(d)
                p, _, f, t = tree.ray_cast(o, D, 3000)
                if p is None or A[f] or K[f] == 5:
                    continue
                k, t0, best = K[f], t, None
                for _ in range(5):                            # seuraavat pinnat 45 mm:n matkalla
                    p, _, g, dt = tree.ray_cast(p + D * .05, D, 45)
                    if p is None:
                        break
                    t += dt
                    if t - t0 > 45:
                        break
                    if K[g] > k and not A[g] and FN[g] @ d < 0:
                        best = (int(k), int(K[g]), t - t0)
                        break
                if best:
                    q = out.setdefault(best[:2], [0, 0.])
                    q[0] += step * step / 1000                # cm2 / 10 suuntaa
                    q[1] = max(q[1], best[2])
    return out


BONES_ = []
LAYER = ("iho", "kääre", "housut", "paita", "liivi", "varuste")


def check(h, g, new, size):
    cfg, pre, bad = GUESTS[h], f"char_{h}", []
    old, now = g.nodes, {**g.nodes, **new}
    BONES_[:] = g.bones
    tri = lambda ns: sum(len(p.F) for n in new for p in ns[n] if p.mat != "T_Veri" and not cfg.get("keep_prims") or p.mat in cfg["cloth"] or p.mat == "R_Kirjonta")
    base = (BASES / f"{h}.glb").stat().st_size
    print(f"## {h}: vaihdetut osat {tri(old)} -> {tri(now)} kolmiota, GLB {base / 1e6:.2f} -> {size / 1e6:.2f} Mt")
    print("  ", {n[len(pre):]: {p.mat: len(p.F) for p in ps if p.mat not in ("R_Iho", "C_Skin", "R_Hius")} for n, ps in new.items()})
    if tri(now) > 13000:
        bad.append(f"kolmioita {tri(now)}")
    if size - base > 1.5e6:
        bad.append(f"koko +{(size - base) / 1e6:.2f} Mt")
    for n, ps in new.items():
        for p in ps:
            if p.mat in cfg["cloth"]:
                s = uv_scale(p, TILE[cfg["cloth"][p.mat]])
                print(f"   UV {n[len(pre):]} {p.mat}: 5-95 % {np.percentile(s, 5):.2f}-{np.percentile(s, 95):.2f}, sävy {p.C.mean():.2f} (alin {p.C.min():.2f})")
    poses = load_poses(h, g.bones)
    if cfg.get("keep_prims"):
        poses = {k: v for k, v in poses.items() if k in ("idle", "kavely1", "kavely5", "bend", "sing", "play", "listen", "singHips")}
    for name, M in poses.items():
        sit = float(name in ("play", "listen"))
        a, b = pokes(h, old, M, sit), pokes(h, now, M, sit)
        row = []
        for k in sorted({*a, *b}):
            (ca, ma), (cb, mb) = a.get(k, (0, 0)), b.get(k, (0, 0))
            if max(ca, cb) >= .5:
                row.append(f"{LAYER[k[0]]}>{LAYER[k[1]]} {ca:.0f}->{cb:.0f} cm2 ({ma:.0f}->{mb:.0f} mm)")
            if cb > max(2., 1.3 * ca):
                bad.append(f"{name} {LAYER[k[0]]}>{LAYER[k[1]]} {cb:.1f} cm2, {mb:.0f} mm (vanha {ca:.1f} cm2)")
        print(f"   {name}: " + ", ".join(row))
    for b in bad:
        print("   RAJA", h, b)
    return bad


def same_rest(h, out):
    """Leikkeet, solmut, extras ja koskemattomat osat ovat samat kuin pohjassa."""
    a, b = Glb(BASES / f"{h}.glb"), Glb(out)
    strip = lambda j: [{k: v for k, v in n.items() if k != "mesh"} for n in j["nodes"]]
    assert strip(a.j) == strip(b.j), "solmut"
    assert [(m["name"], m["pbrMetallicRoughness"].get("baseColorFactor")) for m in a.j["materials"]] == [(m["name"], m["pbrMetallicRoughness"].get("baseColorFactor")) for m in b.j["materials"]], "materiaalit"
    for x, y in zip(a.j["animations"], b.j["animations"], strict=True):
        assert x["name"] == y["name"] and x["channels"] == y["channels"] and x.get("extras") == y.get("extras"), x["name"]
        for s, t in zip(x["samplers"], y["samplers"], strict=True):
            assert np.array_equal(a.acc(s["input"]), b.acc(t["input"])) and np.array_equal(a.acc(s["output"]), b.acc(t["output"])), x["name"]
    n = 0
    for name, ps in a.nodes.items():
        for p, q in zip(ps, b.nodes[name]):
            if q.mat == p.mat and len(q.X) == len(p.X) and np.allclose(p.X, q.X, atol=.01) and np.array_equal(p.F, q.F) and np.allclose(p.W, q.W, atol=.004):
                n += 1
        assert [p.mat for p in ps] and {p.mat for p in ps} == {p.mat for p in b.nodes[name]}, name
        assert len(ps[0].D) == len(b.nodes[name][0].D), name
    print(f"   {h}: solmut, leikkeet, extras ja materiaalit kuten pohjassa; {n} palaa koskematta")


# ---------- kuvat ----------
def preview(h, path):
    """Valmis GLB Blenderin tuojalla: värit asusta, asento luihin, kuvat Cyclesillä."""
    flags = set(ARGS)
    opt = {a.split("=")[0]: a.split("=")[1].split(",") for a in flags if "=" in a}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    look = json.loads((ROOT / "assets/matkavaki.json").read_text())["hahmot"].get(h)
    pre = f"char_{h}"
    obs = {o.name.split(".")[0]: o for o in bpy.data.objects if o.type == "MESH"}
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    ribbon = []
    for m in bpy.data.materials:                              # verteksivärit mukaan
        nt = m.node_tree
        if not nt or not (bs := next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)) or not bs.inputs["Base Color"].links:
            continue
        if m.name == "T_Nauha":                               # nauharivi: pelin offset.y = k / 4
            for n in [n for n in nt.nodes if n.type == "TEX_IMAGE"]:
                mp = nt.nodes.new("ShaderNodeMapping")
                nt.links.new(nt.nodes.new("ShaderNodeUVMap").outputs[0], mp.inputs[0]), nt.links.new(mp.outputs[0], n.inputs[0])
                ribbon.append(mp.inputs[1])
        if not any(n.type in ("VERTEX_COLOR", "ATTRIBUTE") for n in nt.nodes):
            va, mx = nt.nodes.new("ShaderNodeVertexColor"), nt.nodes.new("ShaderNodeMix")
            mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
            mx.inputs[0].default_value = 1
            src = bs.inputs["Base Color"].links[0].from_socket
            nt.links.new(src, mx.inputs[6]), nt.links.new(va.outputs[0], mx.inputs[7]), nt.links.new(mx.outputs[2], bs.inputs["Base Color"])
    sc = bpy.context.scene
    keep, F.CARDS, F.ARGS = (F.CARDS, F.ARGS), CARDS, []
    F.preview({}, {}, {})                                      # valot, kamera ja maa samoin kuin kylän miehillä
    F.CARDS, F.ARGS = keep
    for o in bpy.data.objects:
        o.hide_render = False
    cam = sc.camera
    poses = load_poses(h, [b.name for b in rig.data.bones])
    tint = {}
    for m in bpy.data.materials:
        for n in m.node_tree.nodes if m.node_tree else []:
            if n.type == "MIX" and n.blend_type == "MULTIPLY":
                for i in (6, 7):
                    if not n.inputs[i].is_linked:
                        tint[m.name] = n.inputs[i]
    lin = lambda s: [(lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)(int(s[i:i + 2], 16) / 255) for i in (1, 3, 5)] + [1]

    def wear(i, robbed=False):
        for n, o in obs.items():
            o.hide_render = not n.startswith(pre)
        if not look:
            return
        hide, a = set(look["piilossa_oletuksena"]), look["asut"][i]
        for grp, ch in a["osat"].items():
            var = look["vaihtoehdot"].get(grp, [f"{pre}_{grp}"])
            hide |= set(var)
            hide -= {v for v in var if ch and v in (f"{pre}_{ch}", f"{pre}_{grp}_{ch}")}
        if robbed:
            hide = (hide | set(look["ryostetty"]["piiloon"])) - set(look["ryostetty"]["esiin"])
        for n, o in obs.items():
            o.hide_render = n in hide or not n.startswith(pre)
        for q in ribbon:
            q.default_value = (0, -a["nauha"] / 4, 0)
        for m, c in {**look["oletusvarit"], **a["varit"]}.items():
            if m in tint:
                tint[m].default_value = lin(c)

    def act(name):
        rig.animation_data_clear()
        for o in obs.values():
            if o.data.shape_keys:
                o.data.shape_keys.animation_data_clear()
                for k in o.data.shape_keys.key_blocks[1:]:
                    k.value = float(k.name == "istuu" and name in ("play", "listen"))
        if name.startswith("leike_"):                          # GLB:n oma leike: leike_kavely@0.5
            n, t = name[6:].split("@")
            for ob, ad in [(rig, rig)] + [(o, o.data.shape_keys) for o in obs.values() if o.data.shape_keys]:
                for tr in CLIPS.get(ad.name, []):
                    if tr[0] == n:
                        ad.animation_data_create().action = tr[1]
                        if tr[2]:
                            ad.animation_data.action_slot = tr[2]
                        lo_, hi_ = tr[1].frame_range
                        sc.frame_set(int(lerp(lo_, hi_, float(t))))
            bpy.context.view_layer.update()
            return
        M = poses[name]
        for b, m in zip(rig.data.bones, M):
            rig.pose.bones[b.name].matrix = Matrix(m.tolist()) @ b.matrix_local
            bpy.context.view_layer.update()
    CLIPS = {}
    for ad in [rig] + [o.data.shape_keys for o in obs.values() if o.data.shape_keys]:
        if ad.animation_data:
            CLIPS[ad.name] = [(t.name.split(".")[0], t.strips[0].action, getattr(t.strips[0], "action_slot", None)) for t in ad.animation_data.nla_tracks]
    wh = lambda b: np.array(rig.matrix_world @ rig.pose.bones[b].head)

    def shot(target, direc, dist, lens=50, res=(480, 640)):
        cam.data.lens = lens
        cam.location = Vector(target) + Vector(direc).normalized() * dist
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.resolution_x, sc.render.resolution_y = res
        f = CARDS / f"_{h}.png"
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
        hh, w = tiles[0].shape[:2]
        rows = -(-len(tiles) // cols)
        A = np.ones((rows * hh, cols * w, 4), np.float32) * .2
        for i, t in enumerate(tiles):
            y = (rows - 1 - i // cols) * hh
            A[y:y + hh, (i % cols) * w:(i % cols) * w + w] = t
        im = bpy.data.images.new(name, A.shape[1], A.shape[0])
        im.pixels.foreach_set(A.ravel())
        im.filepath_raw, im.file_format = str(CARDS / f"{name}.png"), "PNG"
        im.save()
    views = [(-.15, -1, .12), (-.8, -.9, .2), (1, -.1, .15), (.3, 1, .2)]
    suits = [int(x) for x in opt.get("asut", ["0"])]
    tag = opt.get("nimi", [""])[0]
    if "zoom" in opt:                                         # zoom=asento:luu:suunta x/y/z:matka,...
        T = []
        for z in opt["zoom"]:
            p, b, d, m = z.split(":")
            wear(suits[0], "ryostetty" in flags)
            act(p)
            T.append(shot(wh(b), [float(x) for x in d.split("/")], float(m), 60, (640, 640)))
        sheet(f"{h}_zoom{tag}", T, 4)
    if ("lahi" not in flags and "zoom" not in opt) or "asennot" in opt:
        T = []
        for i, p in enumerate(opt.get("asennot", ["idle", "kavely2", "bend", "t_strike"] if look else ["singHips", "play", "listen"])):
            wear(suits[i % len(suits)], "ryostetty" in flags)
            act(p)
            c = wh("hips")
            T += [shot((c[0], c[1], c[2] - .06 if c[2] > .5 else c[2] + .1), v, 3.3) for v in views]
        sheet(f"{h}_asennot{tag}", T, 4)
    if "lahi" in flags:
        wear(suits[0], "ryostetty" in flags)
        act(opt.get("lahiasento", ["idle" if look else "singHips"])[0])
        R, hp, ch, hd = (560, 560), wh("hips"), wh("chest"), wh("head")
        kn = (wh("shin_L") + wh("shin_R")) / 2
        T = [shot(ch + [0, 0, .08], (-.35, -1, .15), 1.25, 60, R), shot(hp + [0, 0, .04], (-.4, -1, .1), 1.05, 60, R), shot(hp + [0, 0, -.28], (-.5, -1, .1), 1.2, 60, R),
             shot(kn - [0, 0, .10], (-.5, -1, .1), 1.2, 60, R), shot(ch + [0, 0, .05], (1, -.5, .2), 1.25, 60, R), shot(wh("forearm_L"), (.6, -1, .3), .75, 60, R),
             shot(hp + [0, 0, .05], (.8, .9, .2), 1.3, 60, R), shot(kn - [0, 0, .08], (.5, 1, .1), 1.2, 60, R)]
        sheet(f"{h}_lahi{tag}", T, 4)


def main():
    CARDS.mkdir(parents=True, exist_ok=True)
    BASES.mkdir(parents=True, exist_ok=True)
    if "poses" in ARGS or not POSES.exists():
        copy_poses()
    which = [h for h in GUESTS if h in ARGS] or list(GUESTS)
    flags, bad = list(ARGS), []
    for h in which:
        if not (BASES / f"{h}.glb").exists():
            (BASES / f"{h}.glb").write_bytes(subprocess.run(["git", "show", f"{BASE_REV}:assets/{h}.glb"], cwd=ROOT, capture_output=True, check=True).stdout)
        out = CARDS / f"{h}.glb"
        if "vainkuvat" not in flags:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            g = Glb(BASES / f"{h}.glb")
            P.BONES[:] = g.bones
            cfg = GUESTS[h]
            new = dress(h, g)
            mean = old_means(g)
            maps = {m: cloth_maps(kind, mean[m]) for m, kind in cfg["cloth"].items()}
            parts = CARDS / f"_{h}_osat.glb"
            write_glb(parts, g.bones, new, maps)
            mats = {p.mat for ps in new.values() for p in ps}
            size = splice(str(BASES / f"{h}.glb"), str(parts), str(out), list(new), keep=mats - set(maps))
            parts.unlink()
            same_rest(h, out)
            if "mittaamatta" not in flags:
                bad += check(h, g, new, size)
            else:
                print(h, size, sum(len(p.F) for ps in new.values() for p in ps))
        if "kuvat" in flags:
            ARGS[:] = flags
            preview(h, BASES / f"{h}.glb" if "vanha" in flags else out)
            ARGS[:] = flags
    if bad and "silti" not in flags:
        raise SystemExit(f"{len(bad)} rajarikkoa")
    if "vie" in flags:
        for h in which:
            (ROOT / f"assets/{h}.glb").write_bytes((CARDS / f"{h}.glb").read_bytes())
            print("VIETY", h)


main()

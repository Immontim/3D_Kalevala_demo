"""Naissankarin helma seuraa reisiä: painottaa valmiin villagers_f.glb:n hameen uudelleen ja kaventaa housut helman alla.

Ajo (ei tarvitse Blenderiä, vain numpyn; noin 2 min):  python assets-src/blender/jousi_skirt.py [tulos.glb] [--mittaa]
Pohja haetaan aina commitista BASE, joten ajo on toistettava. Jos char_folk.py vie tiedoston uudelleen, vaihda BASE ja aja tämä perään.
--mittaa tulostaa läpäisyt kaikissa asennoissa ennen ja jälkeen (useita minuutteja lisää).

Muuttuvat vain solmut char_jousineito_base ja char_jousineito_mail; muiden solmujen, materiaalien, kuvien ja luuston samuus
tarkistetaan ajon lopussa.

- Helma: jokaisen sarakkeen ja rivin painot (hips, thigh_L, thigh_R) haetaan pelin omista asennoista (jousi_poses.json) niin, että
  kangas pysyy reiden ulkopuolella, ei veny eikä taitu ja roikkuu muuten lantiosta. Lepomuoto ja vyön rivin painot ovat ennallaan.
- Koristenauha, alushelma, rengashelma ja vyöllä roikkuva puukko lukevat saman painokentän, joten kerrokset kulkevat yhdessä.
- Housut: polvesta puolireiteen uusi lahje (LEG_ROWS). Vanhassa kuoressa pussitus oli helmaa leveämpi ja lahkeet sulaneet polvista yhteen.
- Hihan nauha istuu hihan suussa ja seuraa kyynärvartta. Rengaspaidan vyöstä poistettiin käsivarren painot (nauha venyi piikeiksi).

jousi_poses.json: luiden matrixWorld * boneInverse hahmon juuren suhteen (3x4 riveittäin), viety väliaikaisella Vitest-testillä
Fighter.animatesta (3D_QUALITY_WORKFLOW.md, kohta 8): valmius, askeleet, torjunnat, iskut, väistöt, juoksu ja rauhan liikkeet.
"""
import json
import os
import struct
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.dirname(os.path.dirname(HERE))
BASE = "66005e6"
NAMES = ("hips", "thigh_L", "thigh_R")
ROWS = np.r_[np.linspace(1.05, 0.62, 10), 0.585, 0.52]     # helman rivit, koristenauhan alareuna ja alushelman alareuna
COLS = 28
TYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class Glb:
    def __init__(self, data):
        size = struct.unpack_from("<I", data, 12)[0]
        self.js, self.bin = json.loads(data[20:20 + size]), bytearray(data[28 + size:])
        self.joints = [self.js["nodes"][i]["name"] for i in self.js["skins"][0]["joints"]]

    def acc(self, i):
        a = self.js["accessors"][i]
        v, t, k = self.js["bufferViews"][a["bufferView"]], TYPES[a["componentType"]], WIDTH[a["type"]]
        assert "byteStride" not in v or v["byteStride"] == np.dtype(t).itemsize * k
        return np.frombuffer(self.bin, t, a["count"] * k, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, k)

    def prims(self, node):
        mesh = next(n["mesh"] for n in self.js["nodes"] if n.get("name") == node)
        for p in self.js["meshes"][mesh]["primitives"]:
            yield self.js["materials"][p["material"]]["name"], p["attributes"], self.acc(p["indices"]).reshape(-1, 3).astype(int)

    def weights(self, attrs):
        j, w = self.acc(attrs["JOINTS_0"]), self.acc(attrs["WEIGHTS_0"])
        full = np.zeros((len(j), len(self.joints)))
        for k in range(4):
            np.add.at(full, (np.arange(len(j)), j[:, k]), w[:, k])
        return full

    def store(self, attrs, pos, nor, full):
        order = np.argsort(-full, 1)[:, :4]
        w = np.take_along_axis(full, order, 1)
        w[w < 1e-4] = 0
        order[w == 0] = 0
        w /= w.sum(1, keepdims=True)
        for key, data in (("POSITION", pos), ("NORMAL", nor), ("JOINTS_0", order), ("WEIGHTS_0", w)):
            view = self.acc(attrs[key])
            view[:] = data.astype(view.dtype)
        a = self.js["accessors"][attrs["POSITION"]]
        p = self.acc(attrs["POSITION"])
        a["min"], a["max"] = [float(x) for x in p.min(0)], [float(x) for x in p.max(0)]

    def add(self, i, data):
        """Uusi versio puskurista i tiedoston loppuun: vienti jakaa saman pintaluettelon NPC-jousineidon kanssa, joten vanhaa ei kirjoiteta yli."""
        a = dict(self.js["accessors"][i])
        raw = data.astype(TYPES[a["componentType"]]).tobytes()
        self.bin = self.bin[:self.js["buffers"][0]["byteLength"]]
        self.bin += b"\0" * (-len(self.bin) % 4)
        self.js["bufferViews"].append(dict(self.js["bufferViews"][a["bufferView"]], byteOffset=len(self.bin), byteLength=len(raw)))
        a.update(bufferView=len(self.js["bufferViews"]) - 1, byteOffset=0, count=data.size // WIDTH[a["type"]])
        self.js["accessors"].append(a)
        self.bin += raw + b"\0" * (-len(raw) % 4)
        self.js["buffers"][0]["byteLength"] = len(self.bin)
        return len(self.js["accessors"]) - 1

    def grow(self, prim, faces, src):
        """Uudet pintaindeksit ja verteksit; src = vanha verteksi, jonka UV ja väri kopioidaan."""
        prim["indices"] = self.add(prim["indices"], faces.reshape(-1))
        for k, i in list(prim["attributes"].items()):
            prim["attributes"][k] = self.add(i, self.acc(i)[src])

    def compact(self):
        """Käyttämättömiksi jääneet puskurit pois (glb_splice.py)."""
        import glb_splice as gs
        gs._prune(self.js)
        blob, kept, moved = bytearray(), [], {}
        for i in gs._used_views(self.js):
            v = dict(self.js["bufferViews"][i])
            blob += b"\0" * (-len(blob) % 4)
            moved[i] = len(kept)
            kept.append(dict(v, byteOffset=len(blob)))
            blob += self.bin[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        gs._each_view(self.js, lambda i: moved[i])
        self.js["bufferViews"], self.bin = kept, blob + b"\0" * (-len(blob) % 4)
        self.js["buffers"] = [{"byteLength": len(self.bin)}]

    def save(self, path):
        text = json.dumps(self.js, ensure_ascii=False, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        with open(path, "wb") as fh:
            fh.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(self.bin)))
            fh.write(struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(self.bin), b"BIN\0") + self.bin)


def shells(pos, faces):
    """Yhtenäiset pinnat: verteksin pinnan numero (samassa paikassa olevat verteksit ovat samaa pintaa)."""
    _, inv = np.unique(np.round(pos, 5), axis=0, return_inverse=True)
    inv = inv.ravel()
    f, lab = inv[faces], np.arange(inv.max() + 1)
    while True:
        low = lab[f].min(1)
        new = lab.copy()
        np.minimum.at(new, f.ravel(), np.repeat(low, 3))
        if (new == lab).all():
            return lab[inv]
        lab = new


def normals(pos, faces):
    _, inv = np.unique(np.round(pos, 5), axis=0, return_inverse=True)
    inv = inv.ravel()
    fn = np.cross(pos[faces[:, 1]] - pos[faces[:, 0]], pos[faces[:, 2]] - pos[faces[:, 0]])
    n = np.zeros((inv.max() + 1, 3))
    for k in range(3):
        np.add.at(n, inv[faces[:, k]], fn)
    n = n[inv]
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def angle(p):
    """Sarakkeen paikka 0..COLS hameen keskiakselin ympäri, eteen = 0."""
    return (np.arctan2(p[:, 0], p[:, 2] + 0.02) / (2 * np.pi) * COLS) % COLS


# ---------- housut ----------
def slim_trousers(P, full, joint, bone):
    """Reiden yläosa (piilossa helman alla) lähemmäs lahkeen akselia ja haaran alla irti toisen jalan luusta."""
    P, full = P.copy(), full.copy()
    for side in "LR":
        m = (P[:, 0] >= 0) == (side == "L")
        hip, knee = joint["thigh_" + side], joint["shin_" + side]
        ax = hip + (knee - hip) * np.clip((P[m, 1] - hip[1]) / (knee[1] - hip[1]), 0, 1)[:, None]
        q = P[m]
        y = q[:, 1]
        q[:, [0, 2]] = (ax + (q - ax) * np.interp(y, [0.66, 0.76, 0.84, 0.90, 1.02], [0.88, 0.84, 0.82, 0.78, 0.78])[:, None])[:, [0, 2]]
        P[m] = q
        other = "R" if side == "L" else "L"
        free = 1 - smooth(0.78, 0.92, y)
        w = full[m]
        for part in ("thigh_", "shin_"):
            give = w[:, bone[part + other]] * free
            w[:, bone[part + other]] -= give
            w[:, bone[part + side]] += give
        full[m] = w
    return P, full


# lahkeen alaosa: korkeus, säde (levossa helman alta näkyvä pussi kuten ennen, helman alla reiden mittainen)
LEG_ROWS = np.array([[0.412, 0.062], [0.428, 0.080], [0.446, 0.098], [0.470, 0.106], [0.496, 0.104], [0.525, 0.095], [0.560, 0.084],
                     [0.600, 0.077], [0.645, 0.075], [0.695, 0.075], [0.750, 0.076]])
LEG_CUT = 0.735
LEG_N = 24


def lower_leg(side, joint, bone, n_bones):
    """Uusi lahje polvelta puolireiteen: vanhassa kuoressa lahkeet olivat sulaneet polvista yhteen ja repesivät askeleessa."""
    s = 1 if side == "L" else -1
    hip, knee = joint["thigh_" + side], joint["shin_" + side]
    a = np.arange(LEG_N + 1) / LEG_N * 2 * np.pi
    P, UV, W = [], [], []
    for y, r in LEG_ROWS:
        c = hip + (knee - hip) * np.clip((y - hip[1]) / (knee[1] - hip[1]), 0, 1.0)
        inner = np.maximum(-s * np.sin(a) * 0.8 + np.cos(a) * 0.6, 0)                # sisä- ja etureisi: helma jää sieltä juostessa taakse
        k = 1 - 0.30 * inner * smooth(0.50, 0.58, y)
        fold = 1 + 0.022 * np.sin(a * 9 + s) * smooth(0.42, 0.45, y) * (1 - smooth(0.56, 0.62, y))
        P.append(np.c_[c[0] + s * 0.005 + np.sin(a) * r * k * fold, np.full(LEG_N + 1, y), c[2] + 0.002 + np.cos(a) * r * k * fold])
        UV.append(np.c_[a / (2 * np.pi) * 2.0, np.full(LEG_N + 1, y / 0.25)])
        w = np.zeros((LEG_N + 1, n_bones))
        kw = 1 - smooth(0.46, 0.61, y)
        w[:, bone["shin_" + side]], w[:, bone["thigh_" + side]] = kw, 1 - kw
        W.append(w)
    n = LEG_N + 1
    F = [t for j in range(len(LEG_ROWS) - 1) for i in range(LEG_N)
         for t in ((j * n + i, j * n + i + 1, (j + 1) * n + i + 1), (j * n + i, (j + 1) * n + i + 1, (j + 1) * n + i))]
    return np.concatenate(P), np.concatenate(UV), np.concatenate(W), np.array(F)


def fit_cuffs(Z, zfull, sleeve, sleeve_w, joint, bone):
    """Hihan koristenauha hihan suulle: samat painot kuin hihalla ja 3 mm sen pinnan ulkopuolella. Ennen se seurasi kämmentä irti ranteesta."""
    for s, side in ((1, "L"), (-1, "R")):
        m = Z[:, 0] * s > 0.29
        el, d = joint["forearm_" + side], joint["hand_" + side] - joint["forearm_" + side]
        size = np.linalg.norm(d)
        d = d / size
        e1 = np.cross(d, [0, 0, 1])
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(d, e1)
        def polar(p):
            t = (p - el) @ d
            v = p - el - t[:, None] * d
            return t, v @ e1, v @ e2
        near = (sleeve[:, 0] * s > 0.2)
        t, a, b = polar(sleeve[near])
        w = sleeve_w[near]
        end = np.sort(t)[-12:].mean()
        zt = polar(Z[m])[0]
        low = zt < np.median(zt)
        # nauhan kehä: kulma vanhasta, säde hihasta, leveys 3 cm hihan suuhun
        ta = np.where(low, end - 0.028, end + 0.002)
        za, zb = polar(Z[m])[1:]
        za, zb = za - za.mean(), zb - zb.mean()
        mouth = t > end - 0.035
        ca, cb = a[mouth].mean(), b[mouth].mean()
        ang, sang = np.arctan2(zb, za), np.arctan2(b[mouth] - cb, a[mouth] - ca)
        sr = np.hypot(b[mouth] - cb, a[mouth] - ca)
        q = np.zeros((m.sum(), 3))
        for i in range(len(q)):
            turn = abs((sang - ang[i] + np.pi) % (2 * np.pi) - np.pi)
            rad = sr[turn < 0.45].max() + 0.003
            q[i] = el + d * ta[i] + e1 * (ca + np.cos(ang[i]) * rad) + e2 * (cb + np.sin(ang[i]) * rad)
        Z[m] = q
        zfull[m] = w[mouth].mean(0)


# ---------- helman painot ----------
class Leg:
    """Lahkeen säde (korkeus, kulma) luun lepokehyksessä: kertoo, kuinka kaukana kankaan piste on housun pinnasta."""
    NY, NA = 26, 24

    def __init__(self, pts, a, b, lo, hi):
        self.a, self.b, self.lo, self.hi = a, b, lo, hi
        r, y, ang, _ = self.polar(pts)
        t = np.zeros((self.NY, self.NA))
        iy = np.clip((y - lo) / (hi - lo) * (self.NY - 1), 0, self.NY - 1)
        ia = ang / (2 * np.pi) * self.NA
        for dy in (-1, 0, 1):
            for da in (-1, 0, 1):
                np.maximum.at(t, (np.clip(np.round(iy).astype(int) + dy, 0, self.NY - 1), (np.round(ia).astype(int) + da) % self.NA), r)
        self.t = t

    def polar(self, p):
        d = self.b - self.a
        k = (p[..., 1] - self.a[1]) / d[1]
        v = p - (self.a + d * k[..., None])
        r = np.sqrt(v[..., 0] ** 2 + v[..., 2] ** 2)
        return r, p[..., 1], np.arctan2(v[..., 0], v[..., 2]) % (2 * np.pi), v

    def gap(self, p):
        """Etäisyys pinnasta ja suunta ulos (lepokehyksessä). Luun päiden ulkopuolella pinta loppuu pehmeästi."""
        r, y, ang, v = self.polar(p)
        fy = np.clip((y - self.lo) / (self.hi - self.lo) * (self.NY - 1), 0, self.NY - 1.001)
        fa = ang / (2 * np.pi) * self.NA % self.NA
        i, j = fy.astype(int), fa.astype(int) % self.NA
        u, w = fy - i, fa - fa.astype(int)
        j2 = (j + 1) % self.NA
        R = (self.t[i, j] * (1 - w) + self.t[i, j2] * w) * (1 - u) + (self.t[i + 1, j] * (1 - w) + self.t[i + 1, j2] * w) * u
        over = np.maximum(np.maximum(y - self.hi, self.lo - y), 0)
        return r - R + over * 2, v / np.maximum(r, 1e-6)[..., None]


def fit_weights(grid, first, legs, poses, rounds=400, margin=0.012, log=print):
    """grid (R, C, 3) helman lepopisteet, first (R, C, 3) lähtöpainot. Palauttaa painot (R, C, 3), rivi 0 ennallaan."""
    R, C, _ = grid.shape
    V = grid.reshape(-1, 3)
    names = sorted(poses, key=lambda n: (n.split("/")[0], int(n.split("/")[1])))[::2]
    B = np.array([[poses[n][b] for b in NAMES] for n in names]).reshape(len(names), 3, 3, 4)
    Q = np.einsum("pbij,vj->pvbi", B[..., :3], V) + B[:, None, :, :, 3]             # piste jokaisen luun mukana
    idx = np.arange(R * C).reshape(R, C)
    right, down = np.roll(idx, -1, 1), np.r_[idx[1:], idx[-1:]]
    E = np.concatenate([np.c_[idx.ravel(), right.ravel()], np.c_[idx[:-1].ravel(), idx[1:].ravel()],
                        np.c_[idx[:-1].ravel(), right[1:].ravel()], np.c_[right[:-1].ravel(), idx[1:].ravel()]])
    L0 = np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1)
    # testipisteet: verteksit, vaaka- ja pystysivujen keskikohdat sekä ruutujen keskikohdat
    S = np.concatenate([np.c_[idx.ravel(), idx.ravel(), idx.ravel(), idx.ravel()], np.c_[idx.ravel(), right.ravel(), idx.ravel(), right.ravel()],
                        np.c_[idx.ravel(), down.ravel(), idx.ravel(), down.ravel()], np.c_[idx[:-1].ravel(), right[:-1].ravel(), idx[1:].ravel(), right[1:].ravel()]])
    pick = np.zeros((len(S), R * C))                                                # testipisteet ja sivut matriiseina: nopea liukuma takaisin
    np.add.at(pick, (np.arange(len(S))[:, None], S), 0.25)
    edge = np.zeros((len(E), R * C))
    edge[np.arange(len(E)), E[:, 0]], edge[np.arange(len(E)), E[:, 1]] = 1, -1
    apply = lambda A, x: np.moveaxis(np.tensordot(A, x, (1, 1)), 0, 1)
    frames = [(leg, np.array([poses[n][b] for n in names]).reshape(-1, 3, 4)) for leg, b in legs]
    heavy = np.array([6.0 if n.startswith(("run", "peace")) else 1.0 for n in names])[:, None, None]   # vasen jalka edessä vain juostessa
    z = np.log(np.maximum(first, 0.02)).reshape(-1, 3)
    fixed = np.arange(R * C) < C
    m1, m2 = np.zeros_like(z), np.zeros_like(z)
    y = grid[..., 1].reshape(-1)
    for it in range(rounds):
        w = np.exp(z - z.max(1, keepdims=True))
        w /= w.sum(1, keepdims=True)
        w[fixed] = first.reshape(-1, 3)[fixed]
        X = np.einsum("vb,pvbi->pvi", w, Q)
        T, GT = apply(pick, X), 0
        worst, spot = 0.0, (0, 0)
        for leg, M in frames:
            local = np.einsum("pji,pvj->pvi", M[:, :, :3], T - M[:, None, :, 3])
            d, n = leg.gap(local)
            pen = np.maximum(margin - d, 0)
            if -d.min() > worst:
                worst, spot = float(-d.min()), np.unravel_index(d.argmin(), d.shape)
            GT = GT - np.einsum("pij,pvj->pvi", M[:, :, :3], n) * (pen * 2 * 250)[..., None] * heavy
        G = apply(pick.T, GT)
        e = X[:, E[:, 0]] - X[:, E[:, 1]]
        ln = np.linalg.norm(e, axis=2)
        r = ln / L0
        gs = (np.maximum(r - 1.35, 0) * 2 * 0.05 - np.maximum(0.6 - r, 0) * 2 * 0.03) / L0
        ge = e / np.maximum(ln, 1e-6)[..., None] * gs[..., None]
        G += apply(edge.T, ge)
        gw = np.einsum("pvi,pvbi->vb", G, Q)
        W = w.reshape(R, C, 3)
        lap = np.zeros_like(W)
        for a, b, k in ((W, np.roll(W, -1, 1), 1.0), (W, np.r_[W[1:], W[-1:]], 0.6)):
            d = (a - b) * k
            lap += d
            if k == 1.0:
                lap -= np.roll(d, 1, 1)
            else:
                lap[1:] -= d[:-1]
        gw += lap.reshape(-1, 3) * 2 * 0.9
        gw[:, 0] -= 0.12                                                            # muuten kangas roikkuu lantiosta
        gz = w * (gw - (gw * w).sum(1, keepdims=True))
        gz[fixed] = 0
        m1 = 0.9 * m1 + 0.1 * gz
        m2 = 0.99 * m2 + 0.01 * gz ** 2
        rate = 0.05 * (1 if it < rounds * 0.6 else 0.25)
        z -= rate * (m1 / (1 - 0.9 ** (it + 1))) / (np.sqrt(m2 / (1 - 0.99 ** (it + 1))) + 1e-6)
        z = np.clip(z - z.max(1, keepdims=True), -7, 0)
        if log and (it % 100 == 0 or it == rounds - 1):
            log(f"  {it}: läpi enintään {worst * 100:.1f} cm, venymä {r.max():.2f}, {names[spot[0]]} {T[0, spot[1]].round(2)} rivi {S[spot[1], 0] // C} sarake {S[spot[1], 0] % C}")
    return w.reshape(R, C, 3)


def sample(field, p):
    """Painot kohdasta (korkeus, kulma)."""
    fy = np.interp(-p[:, 1], -ROWS, np.arange(len(ROWS)))
    fa = (angle(p) - 0.5) % COLS                                                    # sarakkeet kulmissa k + 0,5
    i, j = np.minimum(fy.astype(int), len(ROWS) - 2), fa.astype(int) % COLS
    u, v, j2 = (fy - i)[:, None], (fa - fa.astype(int))[:, None], (j + 1) % COLS
    return (field[i, j] * (1 - v) + field[i, j2] * v) * (1 - u) + (field[i + 1, j] * (1 - v) + field[i + 1, j2] * v) * u


def ring(pts, y):
    """Rivin 28 pistettä kulmajärjestyksessä (sauman kaksoispiste pois)."""
    r = pts[abs(pts[:, 1] - y) < 0.004]
    out = np.zeros((COLS, 3))
    out[np.floor(angle(r)).astype(int)] = r
    assert (out[:, 1] > 0).all(), y
    return out


# ---------- läpäisyn mittaus ----------
def crossings(a, b, tri):
    """Montako kolmiota jana a->b läpäisee."""
    d = b - a
    e1, e2 = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    h = np.cross(d[:, None], e2[None])
    det = np.einsum("ti,vti->vt", e1, h)
    f = 1 / np.where(abs(det) < 1e-12, np.inf, det)
    s = a[:, None] - tri[None, :, 0]
    u = f * np.einsum("vti,vti->vt", s, h)
    q = np.cross(s, e1[None])
    v = f * np.einsum("vi,vti->vt", d, q)
    t = f * np.einsum("ti,vti->vt", e2, q)
    return ((u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0) & (t < 1)).sum(1)


def distance(p, tri):
    """Pisteen etäisyys kolmioista (tiheä otos riittää: ruudut noin 5 cm)."""
    g = [(i / 6, j / 6) for i in range(7) for j in range(7 - i)]
    s = np.concatenate([tri[:, 0] + (tri[:, 1] - tri[:, 0]) * u + (tri[:, 2] - tri[:, 0]) * v for u, v in g])
    return np.sqrt(((p[:, None] - s[None]) ** 2).sum(2)).min(1)


def measure(g, poses, mail=False):
    """Pahin läpäisy (m) ja näkyvien läpäisevien verteksien määrä asennoittain: housut, kääreet ja vartalo hameen (tai rengashelman) läpi.

    Reitti lantiosta lahkeen akselia pitkin ja siitä pintaan: pariton määrä helman leikkauksia = pinta on kankaan ulkopuolella."""
    bone = {n: i for i, n in enumerate(g.joints)}
    ib = g.acc(g.js["skins"][0]["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
    joint = {n: np.linalg.inv(ib[i])[:3, 3] for n, i in bone.items()}
    use = ("hips", "spine", "chest", "thigh_L", "thigh_R", "shin_L", "shin_R", "foot_L", "foot_R")
    prim = {m: (g.acc(a["POSITION"]).astype(float), g.weights(a)[:, [bone[b] for b in use]], f, shells(g.acc(a["POSITION"]), f))
            for m, a, f in g.prims("char_jousineito_base")}
    P, W, F, lab = prim["C_Wool"]
    lo = {l: (P[lab == l, 1].min(), P[lab == l, 1].max()) for l in np.unique(lab)}
    sk = next(l for l, (a, b) in lo.items() if abs(a - 0.62) < 0.004 and abs(b - 1.05) < 0.004)
    tr = [l for l, (a, b) in lo.items() if 0.40 < a < 0.43 or 0.6 < a < 0.8 and 0.95 < b < 1.03]   # lahkeet yhtenä tai kahtena pintana
    cloth = [(P, W, F[lab[F[:, 0]] == sk])]
    Pz, Wz, Fz, _ = prim["C_Trim_zigzag"]
    if mail:
        for m, a, f in g.prims("char_jousineito_mail"):
            if m == "C_Mail":
                p = g.acc(a["POSITION"]).astype(float)
                cl = shells(p, f)
                k = next(l for l in np.unique(cl) if p[cl == l, 1].min() < 0.7)
                tunic = cloth
                cloth = [(p, g.weights(a)[:, [bone[b] for b in use]], f[cl[f[:, 0]] == k])]
    else:
        cloth.append((Pz, Wz, Fz[Pz[Fz[:, 0], 1] < 0.7]))
    leg = np.isin(lab, tr)
    Pj, Wj = prim["C_Jersey"][:2]
    Q, QW = np.r_[P[leg], Pj[Pj[:, 1] > 0.3]], np.r_[W[leg], Wj[Pj[:, 1] > 0.3]]
    if mail:                                                                         # tunikan helma rengashelman läpi
        e = np.unique(tunic[0][2])
        Q, QW = np.r_[Q, P[e]], np.r_[QW, W[e]]
    n_leg = len(Q) - (len(e) if mail else 0)
    out = {}
    for name, pose in poses.items():
        M = np.array([pose[b] for b in use]).reshape(-1, 3, 4)
        move = lambda p, w: np.einsum("vb,bij,vj->vi", w, M[:, :, :3], p) + w @ M[:, :, 3]
        tri = np.concatenate([move(p, w)[f] for p, w, f in cloth])
        q, mid = move(Q, QW), np.zeros((len(Q), 3))
        J = {b: M[use.index(b)] @ np.r_[joint[b], 1] for b in use[3:]}
        for s, side in ((1, "L"), (-1, "R")):
            m = (Q[:, 0] * s > 0)
            a, k, f = J["thigh_" + side], J["shin_" + side], J["foot_" + side]
            up = np.clip((joint["thigh_L"][1] - Q[m, 1]) / (joint["thigh_L"][1] - joint["shin_L"][1]), 0, 1)[:, None]
            dn = np.clip((joint["shin_L"][1] - Q[m, 1]) / (joint["shin_L"][1] - joint["foot_L"][1]), 0, 1)[:, None]
            mid[m] = a + (k - a) * up + (f - k) * dn
            start = np.repeat(a[None], m.sum(), 0)
            knee = np.repeat(k[None], m.sum(), 0)
            c = np.where(dn[:, 0] > 0, crossings(start, knee, tri) + crossings(knee, mid[m], tri), crossings(start, mid[m], tri))
            idx = np.where(m)[0]
            odd = (c + crossings(mid[m], q[m], tri)) % 2 == 1
            mid[idx] = np.where(odd[:, None], 1.0, 0.0)
        res = []
        for part in (slice(0, n_leg), slice(n_leg, None)):
            bad = mid[part][:, 0] > 0.5
            d = distance(q[part][bad], tri) if bad.any() else np.zeros(0)
            res.append((float(d.max()) if len(d) else 0.0, int((d > 0.003).sum())))
        out[name] = res
    return out


def table(rows, title):
    group = {}
    for name, res in rows.items():
        group.setdefault(name.split("/")[0], []).append((name, res))
    print(title)
    for k, v in group.items():
        n, r = max(v, key=lambda x: x[1][0][0])
        print(f"  {k:15s} jalka {r[0][0] * 100:5.1f} cm ({r[0][1]:3d} pistettä, ruutu {n.split('/')[1]})   tunika rengashelmasta {max(x[1][1][0] for x in v) * 100:4.1f} cm")


def main(out, rounds=400):
    raw = subprocess.run(["git", "show", f"{BASE}:assets/villagers_f.glb"], cwd=ROOT, capture_output=True, check=True).stdout
    g, old = Glb(raw), Glb(raw)
    poses = json.load(open(os.path.join(HERE, "jousi_poses.json")))
    bone = {n: i for i, n in enumerate(g.joints)}
    ib = g.acc(g.js["skins"][0]["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
    joint = {n: np.linalg.inv(ib[i])[:3, 3] for n, i in bone.items()}
    base = {m: (a, f) for m, a, f in g.prims("char_jousineito_base")}
    mail = {m: (a, f) for m, a, f in g.prims("char_jousineito_mail")}

    wool, wf = base["C_Wool"]
    P, full, lab = g.acc(wool["POSITION"]).astype(float), g.weights(wool), shells(g.acc(wool["POSITION"]), wf)
    N = g.acc(wool["NORMAL"]).astype(float)
    def pick(p, l, top, bot):
        return l == next(k for k in np.unique(l) if abs(p[l == k, 1].max() - top) < 0.004 and abs(p[l == k, 1].min() - bot) < 0.004)
    skirt, under, legs = pick(P, lab, 1.05, 0.62), pick(P, lab, 0.72, 0.52), pick(P, lab, 1.017, 0.418)
    zig, zf = base["C_Trim_zigzag"]
    Z, zfull = g.acc(zig["POSITION"]).astype(float), g.weights(zig)
    hem = (Z[:, 1] < 0.7)

    count, n_old, UV = len(wf), len(P), g.acc(wool["TEXCOORD_0"]).astype(float)
    P[legs], full[legs] = slim_trousers(P[legs], full[legs], joint, bone)
    wf = wf[~(legs[wf[:, 0]] & (P[wf, 1].max(1) < LEG_CUT))]
    src = np.r_[np.arange(n_old), np.full(2 * len(LEG_ROWS) * (LEG_N + 1), np.where(legs)[0][0])]       # mistä vanhasta verteksistä väri kopioidaan
    for side in "LR":
        p, uv, w, f = lower_leg(side, joint, bone, full.shape[1])
        wf, P, UV, full, N = np.r_[wf, f + len(P)], np.r_[P, p], np.r_[UV, uv], np.r_[full, w], np.r_[N, p * 0]
    # vanhan lahkeen poistetut verteksit pois tiedostosta
    used = np.unique(wf)
    new = np.full(len(P), -1)
    new[used] = np.arange(len(used))
    wf, P, UV, full, N, src = new[wf], P[used], UV[used], full[used], N[used], src[used]
    lab, skirt, under, legs = lab[src], skirt[src], under[src], legs[src]
    print(f"villakangas: kolmioita {count} -> {len(wf)}, verteksejä {n_old} -> {len(P)}")
    grid = np.array([ring(P[skirt], y) for y in ROWS[:10]] + [ring(Z[hem], ROWS[10]), ring(P[under], ROWS[11])])
    three = [bone[b] for b in NAMES]
    top = full[skirt][abs(P[skirt][:, 1] - ROWS[0]) < 0.004]
    first = np.zeros(grid.shape)
    side = np.clip(grid[..., 0] / 0.1 * 0.5 + 0.5, 0, 1)
    first[..., 0], first[..., 1], first[..., 2] = 0.2, 0.8 * side, 0.8 * (1 - side)
    waist = np.zeros((COLS, full.shape[1]))
    waist[np.floor(angle(P[skirt][abs(P[skirt][:, 1] - ROWS[0]) < 0.004])).astype(int)] = top
    first[0] = waist[:, three] + np.eye(3)[0] * (1 - waist[:, three].sum(1, keepdims=True))
    down = [(Leg(P[legs][(P[legs][:, 0] * s > 0) & (P[legs][:, 1] > 0.50)], joint["thigh_" + b], joint["shin_" + b], 0.50, 0.93), "thigh_" + b)
            for s, b in ((1, "L"), (-1, "R"))]
    field = fit_weights(grid, first, down, poses, rounds)

    def put(p, w, m):
        w[m] = 0
        w[np.ix_(np.where(m)[0], three)] = sample(field, p[m])

    # vyön rivi pitää vanhat painot (myös spine), muuten vyö ja helma erkanevat
    keep = skirt & (abs(P[:, 1] - ROWS[0]) < 0.004)
    was = full[keep]
    put(P, full, skirt)
    full[keep] = was
    # alushelman piilossa olevat rivit hieman sisemmäs: harva rivijako ei seuraa hametta tarkasti
    hid = under & (P[:, 1] > 0.6)
    P[hid, 1] = np.where(P[hid, 1] > 0.7, 0.655, 0.62)
    P[hid, 0] *= 0.965
    P[hid, 2] = (P[hid, 2] + 0.02) * 0.965 - 0.02
    put(P, full, under)
    put(Z, zfull, hem)
    fresh = normals(P, wf)
    N[legs] = fresh[legs]
    prim = next(p for n in g.js["nodes"] if n.get("name") == "char_jousineito_base" for p in g.js["meshes"][n["mesh"]]["primitives"] if p["attributes"] is wool)
    g.grow(prim, wf, src)
    fit_cuffs(Z, zfull, P[lab == lab[np.argmax(P[:, 0])]], full[lab == lab[np.argmax(P[:, 0])]], joint, bone)
    g.store(zig, Z, g.acc(zig["NORMAL"]).astype(float), zfull)
    g.store(wool, P, N, full)
    g.acc(wool["TEXCOORD_0"])[:] = UV.astype(np.float32)
    # puukon tuppi roikkuu helman päällä: sama kenttä yhdestä sarakkeesta
    lea, lf = base["C_Leather"]
    L, lfull, ll = g.acc(lea["POSITION"]).astype(float), g.weights(lea), shells(g.acc(lea["POSITION"]), lf)
    knife = pick(L, ll, 1.016, 0.844)
    at = L[knife].copy()
    at[:, [0, 2]] = at[:, [0, 2]].mean(0)
    lfull[knife] = 0
    lfull[np.ix_(np.where(knife)[0], three)] = sample(field, at)
    g.store(lea, L, g.acc(lea["NORMAL"]).astype(float), lfull)
    # rengashelma: samat kulmat ja rivit, 1,2 cm ulompana
    ring_, rf = mail["C_Mail"]
    R, rfull = g.acc(ring_["POSITION"]).astype(float), g.weights(ring_)
    rs = pick(R, shells(g.acc(ring_["POSITION"]), rf), 1.05, 0.62)
    keep = rs & (abs(R[:, 1] - ROWS[0]) < 0.004)
    was = rfull[keep]
    put(R, rfull, rs)
    rfull[keep] = was
    g.store(ring_, R, g.acc(ring_["NORMAL"]).astype(float), rfull)

    # rengaspaidan vyö: osa nauhasta seurasi käsivartta ja venyi piikeiksi
    lea, lf = mail["C_Leather"]
    L, lfull = g.acc(lea["POSITION"]).astype(float), g.weights(lea)
    arm = lfull[:, [i for n, i in bone.items() if "arm" in n or "hand" in n]].sum(1) > 0.01
    for i in np.where(arm)[0]:
        ok = np.where(~arm & (abs(L[:, 1] - L[i, 1]) < 0.01))[0]
        lfull[i] = lfull[ok[np.argsort(np.linalg.norm(L[ok] - L[i], axis=1))[:2]]].mean(0)
    g.store(lea, L, g.acc(lea["NORMAL"]).astype(float), lfull)

    g.compact()
    g.save(out)
    new = Glb(open(out, "rb").read())
    for node in [n["name"] for n in new.js["nodes"] if "mesh" in n]:
        for (m, a, f), (m0, a0, f0) in zip(new.prims(node), old.prims(node)):
            diff = [k for k in a if new.acc(a[k]).tobytes() != old.acc(a0[k]).tobytes()] + ([] if f.shape == f0.shape and (f == f0).all() else ["indices"])
            assert m == m0 and a.keys() == a0.keys()
            if diff:
                assert node in ("char_jousineito_base", "char_jousineito_mail"), node
                print("  muuttui", node, m, diff)
    assert [n for n in new.js["nodes"]] == [n for n in old.js["nodes"]] and new.js["materials"] == old.js["materials"]
    view = lambda q, i: bytes(q.bin[q.js["bufferViews"][i].get("byteOffset", 0):][:q.js["bufferViews"][i]["byteLength"]])
    assert [view(new, i["bufferView"]) for i in new.js["images"]] == [view(old, i["bufferView"]) for i in old.js["images"]]
    assert all((new.acc(a["inverseBindMatrices"]) == old.acc(b["inverseBindMatrices"])).all() for a, b in zip(new.js["skins"], old.js["skins"]))
    print("muut solmut, materiaalit ja kuvat samat;", os.path.getsize(out), "tavua, ennen", len(raw))
    if "--mittaa" in sys.argv:
        for name, m in (("perusasu", False), ("rengaspaita", True)):
            table(measure(old, poses, m), f"ENNEN, {name}")
            table(measure(new, poses, m), f"JÄLKEEN, {name}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    main(args[0] if args else os.path.join(ROOT, "assets", "villagers_f.glb"))

"""Pohjan soturien vaatteet: rengaspaita, nuttu, housut, kääreet ja vyö kolmelle vartalolle.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/pohja_dress.py [-- preview [vartalo ...]]

Millimetrit, etu -Y, z ylös. Vartalon muoto: pinta S(c, s), jossa c kiertää keskeltä edestä hahmon vasemman kyljen
kautta (0 edessä, .25 vasen kylki, .5 selkä) ja s kulkee vyöltä hartian yli kaulaan. Rengaspaita on tämä pinta, nutun
kerrokset sen sisäpuolella. Hihat jatkavat kädentien reunasilmukkaa, joten hartiassa ei ole leikkaavia putkia.
UV lasketaan kaavana (ARAP): jokainen neliö saa oikean kokonsa, sauma on kyljessä kainalon alla ja hihan alla.
Asennot (pohja_poses.json) ovat pelin omat; läpäisyt mitataan niissä, ja skripti kaatuu, jos raja rikkoutuu.
"""
import json
import math
import os
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
from hero_surfaces import clamp, field, material, tile_maps
from hero_wool import wool_maps

OUT = ROOT / "assets/pohja_dress.glb"
CARDS = ROOT / "assets-src/cards/pohja"
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PI, TAU = math.pi, math.tau
MAIL, WOOL, TRIM, TROUSERS, WRAPS, LEATHER, BRONZE = (
    "Pohja_mail", "Pohja_wool", "Pohja_trim", "Pohja_trousers", "Pohja_wraps", "Pohja_leather", "Pohja_bronze")
MAIL_TILE, WOOL_TILE = 128.0, 430.0
LIMITS = dict(mail=5500, tunic=4000, tunic_yla=2500, legs=2600, belt=900)

# sx, sy: leveys ja syvyys pohjaan verrattuna. hem: rengaspaidan ja nutun helman korkeus. cuff: hihansuu kyynärpäästä.
BODIES = {
    "pohja": dict(file="characters.glb", rig="RIG", base="char_pohja", wool="char_pohja", mail="char_pohja", zb=1005,
                  sx=1.0, sy=1.0, belt=(171, 137, -27), hem=(612, 534), seed=11, hiha=24,
                  follow=dict(max=.94, top=70, low=285, wide=130)),
    "tanakka": dict(file="pohja_tanakka.glb", rig=None, base="char_tanakka_base", wool="char_tanakka_nuttu_tumma",
                    mail="char_tanakka_mail", zb=934, sx=1.25, sy=1.24, belt=(211, 169, -34), hem=(578, 498), seed=23,
                    follow=dict(max=.94, top=70, low=380, wide=155)),
    "hoikka": dict(file="pohja_hoikka.glb", rig=None, base="char_hoikka_base", wool="char_hoikka_nuttu_tumma",
                   mail="char_hoikka_mail", zb=1136, sx=.90, sy=.88, belt=(150, 120, -22), hem=(705, 622), seed=37),
}
# Pohjan rengaspaidan poikkileikkaukset: korkeus, puolileveys, puolisyvyys, keskikohdan y.
SHAPE = np.array([(1040, 193, 152, -25), (1110, 189, 148, -21), (1170, 190, 147, -18), (1250, 202, 149, -12),
                  (1310, 208, 134, -4), (1355, 208, 112, 3), (1385, 201, 97, 6), (1403, 185, 87, 6),
                  (1421, 148, 77, 2), (1435, 109, 69, -3), (1441, 84, 62, -7)], float)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def pulse(x, w):
    return np.exp(-(np.asarray(x, float) / w) ** 2)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def lerp(a, b, t):
    return a + (b - a) * t


def wave(c, seed, freqs, amps):
    """Jaksollinen epäsäännöllinen aalto kierron c suhteen."""
    rng = np.random.default_rng(seed)
    out = 0
    for f, a in zip(freqs, amps):
        out = out + a * np.sin(TAU * f * np.asarray(c) + rng.uniform(0, TAU))
    return out


def section(c, W, D, cy, n):
    """Superellipsi tasaisin kaarenpituuksin. c: 0 edessä, .25 +x. W, D, cy voivat olla taulukoita (…,1)."""
    a = np.linspace(0, PI / 2, 65)
    W, D, cy, n = [np.atleast_1d(np.asarray(q, float)) for q in (W, D, cy, n)]
    c = np.asarray(c, float) % 1
    q = np.where(c <= .5, c, 1 - c)
    sgn = np.where(c <= .5, 1, -1)
    back = q > .25
    f = np.where(back, (.5 - q) * 4, q * 4)
    out = []
    for w, d, y0, e in zip(*np.broadcast_arrays(W, D, cy, n)):
        x, y = w * np.sin(a) ** (2 / e), d * np.cos(a) ** (2 / e)
        L = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
        L /= L[-1]
        px, py = np.interp(f, L, x), np.interp(f, L, y)
        out.append(np.stack([sgn * px, y0 + np.where(back, py, -py)], -1))
    return np.array(out)


# ---------- tekstuurit ----------
def mail_maps(n=512):
    """4-in-1-kudos 128 mm:n ruutuun: 12 rengasta x 20 riviä, ulkohalkaisija 13 mm. Rengas on oikea kallistettu torus."""
    N = n * 2
    k = N / MAIL_TILE
    cols, rows = 12, 20
    rng = np.random.default_rng(907)
    noise = field(N, rng)
    H = np.full((N, N), -9e9)
    Nm = np.zeros((N, N, 3))
    ident = np.full((N, N), -1)
    m = int(9 * k)
    th, ph = np.meshgrid(np.linspace(0, TAU, 2200, endpoint=False), np.linspace(0, TAU, 110, endpoint=False))
    R, r = 5.55, .95
    base = np.stack([(R + r * np.cos(ph)) * np.cos(th), (R + r * np.cos(ph)) * np.sin(th), r * np.sin(ph)], -1).reshape(-1, 3)
    nb = np.stack([np.cos(ph) * np.cos(th), np.cos(ph) * np.sin(th), np.sin(ph)], -1).reshape(-1, 3)
    stamps = []
    for v in range(8):
        tilt = math.radians((27 + rng.uniform(-3, 3)) * (1 if v % 2 else -1))
        yaw = math.radians(13 + rng.uniform(-3, 3))
        Ry = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]])
        Rx = np.array([[1, 0, 0], [0, math.cos(tilt), -math.sin(tilt)], [0, math.sin(tilt), math.cos(tilt)]])
        P, Q = base @ (Rx @ Ry).T, nb @ (Rx @ Ry).T
        o = np.argsort(P[:, 2])
        P, Q = P[o], Q[o]
        ix, iy = np.round(P[:, 0] * k).astype(int) + m, np.round(P[:, 1] * k).astype(int) + m
        h, q = np.full((2 * m + 1, 2 * m + 1), -9e9), np.zeros((2 * m + 1, 2 * m + 1, 3))
        h[iy, ix] = P[:, 2]
        q[iy, ix] = Q
        stamps.append((h, q))
    for j in range(rows):
        for i in range(cols):
            h, q = stamps[(j % 2) + 2 * rng.integers(0, 4)]
            cx = int(round((i + .5 * (j % 2)) * N / cols + rng.uniform(-.2, .2) * k))
            cy = int(round((j + .5) * N / rows + rng.uniform(-.2, .2) * k))
            yy, xx = (np.arange(-m, m + 1) + cy) % N, (np.arange(-m, m + 1) + cx) % N
            g = np.ix_(yy, xx)
            top = h > H[g]
            H[g] = np.where(top, h, H[g])
            Nm[g] = np.where(top[..., None], q, Nm[g])
            ident[g] = np.where(top, j * cols + i, ident[g])
    ring = ident >= 0
    tone = rng.normal(1, .07, rows * cols + 1)[ident]
    patch = noise(4) + .7 * noise(9) + .4 * noise(27)
    dull = smooth(.9, 2.2, patch)
    rust = smooth(1.25, 2.3, noise(5) + .6 * noise(14) + .35 * noise(60))
    depth = np.clip((H + 3.4) / 6.2, 0, 1)
    lin = .56 * tone * (.74 + .34 * depth) * (1 - .16 * dull) * (1 + .03 * noise(N // 3))
    rgb = lin[..., None] * np.array([1.0, .985, .955])
    rgb *= 1 - (.42 * rust)[..., None] * np.array([.16, .42, .62])
    hole = np.array([.094, .091, .086]) * (1 + .08 * noise(60))[..., None]
    rgb = np.where(ring[..., None], rgb, hole)
    rough = np.where(ring, np.clip(.335 + .035 * patch + .05 * rust - .03 * depth, .28, .42), .62)
    Nm = np.where(ring[..., None], Nm, [0, 0, 1.0])
    Nm[..., :2] *= .92
    down = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    rgb, rough, Nm, cover = down(rgb), down(rough), unit(down(Nm)), down(ring.astype(float))
    for _ in range(12):                                       # tasaa rivien ja sarakkeiden keskiarvot, ettei kaukaa näy raitoja
        for ax in (0, 1):
            m_ = rgb.mean((1 - ax, 2)).reshape(-1, 4).mean(1)
            g_ = np.repeat((m_.mean() / m_) ** .8, 4)
            g_ = (np.roll(g_, 1) + 2 * g_ + np.roll(g_, -1)) / 4
            rgb = rgb * (g_[:, None, None] if ax == 0 else g_[None, :, None])
    rgb = np.maximum(rgb, .0625)
    rgb = np.where(rgb > .2, .2 + (rgb - .2) * (.379 - rgb[rgb <= .2].sum() / rgb.size - .2 * (rgb > .2).mean()) / ((rgb - .2) * (rgb > .2)).mean(), rgb)
    q_ = rgb.mean(-1).reshape(n // 4, 4, n // 4, 4).mean((1, 3))
    print("RAIDAT rivit/sarakkeet", [round(float(np.ptp(q_.mean(a)) / q_.mean()), 3) for a in (1, 0)], [round(float(q_.mean(a).std() / q_.mean()), 3) for a in (1, 0)], "max", rgb.max())
    srgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.clip(rgb, 1e-6, None) ** (1 / 2.4) - .055)
    stats = dict(lin_mean=round(float(rgb.mean()), 3), lin_min=round(float(rgb.min()), 3), cover=round(float(cover.mean()), 3),
                 rough_ring=[round(float(x), 2) for x in np.percentile(rough[cover > .99], [1, 50, 99])])
    return srgb * 255, Nm, rough, stats


def grey_wool():
    rgb, h, r = wool_maps()
    d = (rgb - [46, 59, 97]).mean(-1)
    d -= d.mean()
    return np.repeat((201 + 1.9 * d)[..., None], 3, -1), h * 1.9, r


def trim_atlas(n=512):
    """Nauhan korkeus on puoli kuvaa (0–0,5 tumma asu, 0,5–1 vaalea asu). U-yksikkö on kaksi nauhan korkeutta."""
    noise = field(n, np.random.default_rng(77))
    v, u = (np.indices((n, n)) + .5) / n
    fuzz = noise(n)
    hv = v * 2 % 1
    x, y = u * 2, (hv - .5) / .94                             # x: nauhan korkeuksina, y: -.5 .. .5, reunavara 3 %
    q = 44                                                    # lankoja nauhan korkeudella
    xs, ys = (np.floor(x * q) + .5) / q, (np.floor(y * q) + .5) / q
    edge = lambda d, w: clamp((w - np.abs(d)) * 60 + .5)
    wear = clamp(noise(39, 13) + .45 * fuzz - 1.0) * .4
    # Tumma asu: punainen pohja, luonnonvalkoinen siksak ja pisteet, vaaleat reunalangat.
    tri = np.abs((xs * 1.5) % 1 - .5) * 2                     # 0..1..0
    zig = edge(ys - (tri - .5) * .40, .062)
    dots = np.maximum(edge(np.hypot((xs * 1.5 + .5) % 1 - .5, (ys - .245) * 1.5), .075),
                      edge(np.hypot((xs * 1.5) % 1 - .5, (ys + .245) * 1.5), .075))
    a = np.maximum(zig, dots)
    cord = np.exp(-((np.abs(y) - .405) / .040) ** 2)
    rim = clamp((np.abs(y) - .45) * 40)
    thread = np.cos(TAU * x * q) * .46 + np.cos(TAU * (y * q + .5 * x * q)) * .54
    tone = 9 * thread + 9 * fuzz + 6 * noise(13, 4)
    red, flax = np.array([128, 32, 27.]), np.array([205, 189, 154.])
    mix = lambda A, B, t: A + (B - A) * np.asarray(t)[..., None]
    dark = mix(mix(np.broadcast_to(red, (n, n, 3)), flax, a * (1 - wear)), flax * 1.02, clamp(cord * 1.3))
    dark = mix(dark, np.array([62, 34, 28.]), rim)
    # Vaalea asu: luonnonvalkoinen pohja, punaiset vinoneliöt ja reunat.
    dia = np.abs((xs * 2.2) % 1 - .5) * 1.1 + np.abs(ys) * 1.35
    b = np.maximum(edge(dia, .27) * (1 - edge(dia, .09)), edge(np.abs((xs * 2.2 + .5) % 1 - .5) + np.abs(ys), .06))
    light = mix(np.broadcast_to(np.array([196, 181, 149.]), (n, n, 3)), red * 1.08, b * (1 - wear))
    light = mix(light, red * 1.05, clamp(np.exp(-((np.abs(y) - .37) / .045) ** 2) * 1.3))
    light = mix(light, np.array([150, 132, 104.]), rim)
    top = v >= .5
    rgb = np.where(top[..., None], light, dark) + tone[..., None]
    h = .26 * thread + .08 * fuzz + .7 * np.where(top, b, a) + 1.2 * cord - .6 * rim
    return rgb, h, .86 + .03 * thread + .04 * fuzz


def cloth_maps(base, seed, n=256, freq=61, amp=20):
    """Karkea palttina: housut ja säärikääreet."""
    noise = field(n, np.random.default_rng(seed))
    v, u = np.indices((n, n)) / n
    g = np.sin(TAU * freq * u + .3 * noise(48, 9)) * np.sin(TAU * (freq - 4) * v + .3 * noise(7, 48))
    g = g + .45 * noise(n) + .3 * noise(11, 155) + .2 * noise(140, 13)
    dirt = np.maximum(0, noise(6) + .5 * noise(25) - .8)
    return np.array(base) + (amp * g + 4 * noise(16) - 2 * dirt)[..., None], .30 * g, .88 + .04 * g


def build_materials():
    rgb, normal, rough, stats = mail_maps()
    mats = {MAIL: material("m", (rgb, rough * 0, rough))}
    bs = mats[MAIL].node_tree.nodes["Principled BSDF"]
    im = bs.inputs["Normal"].links[0].from_node.inputs["Color"].links[0].from_node.image
    px = np.ones((512, 512, 4), np.float32)
    px[..., :3] = normal * .5 + .5
    im.pixels.foreach_set(px.ravel())
    im.update()
    im.pack()
    bs.inputs["Metallic"].default_value = .95
    mats[WOOL] = material("w", grey_wool())
    mats[TRIM] = material("t", trim_atlas())
    mats[TROUSERS] = material("tr", cloth_maps([122, 94, 68], 61, amp=10))
    mats[WRAPS] = material("wr", cloth_maps([168, 148, 115], 62, freq=43, amp=12))
    rgb, h, r = tile_maps("leather", seed=433)
    mats[LEATHER] = material("l", (rgb * [.80, .84, .86], h, r * .92))
    rgb, h, r = tile_maps("iron", 256, seed=329)
    mats[BRONZE] = material("b", (rgb * [1.78, 1.40, .86], h, r * .70))
    mats[BRONZE].node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1
    for name, m in mats.items():
        m.name = name
        for node in m.node_tree.nodes:
            if node.type == "TEX_IMAGE":
                node.image.name = name + "_" + node.image.name.split("_")[-1].split(".")[0]
        m.use_backface_culling = False
    wool = grey_wool()[0]
    stats["wool_srgb"] = round(float(np.clip(wool, 0, 255).mean()), 1)
    return mats, stats


# ---------- verkko ----------
BONES = []


class Part:
    """Verteksit (mm), painot, sävy ja nelikulmiot kulmakohtaisin UV:in (mm / ruutu valmiiksi jaettuna)."""

    def __init__(self):
        self.P, self.W, self.C, self.F, self.U, self.M, self.T, self.S = [], [], [], [], [], [], [], []
        self.sect = ""                                        # kappale, johon seuraavat neliöt kuuluvat
        self.n = 0

    def verts(self, P, W, C):
        P = np.asarray(P, float).reshape(-1, 3)
        W = np.broadcast_to(W, P.shape[:1] + (len(BONES),)).reshape(-1, len(BONES))
        C = np.broadcast_to(np.asarray(C, float), P.shape[:1]) if np.ndim(C) == 0 else np.asarray(C, float).reshape(-1)
        self.P.append(P), self.W.append(W), self.C.append(C)
        self.n += len(P)
        return self.n - len(P)

    def faces(self, F, U, mat, tag=""):
        for f, u in zip(F, U):
            self.F.append(tuple(int(i) for i in f))
            self.U.append(np.asarray(u, float))
            self.M.append(mat)
            self.T.append(tag)
            self.S.append(self.sect)

    def grid(self, P, W, C, mat, uv, closed=False, flip=False, tag="", skip=None):
        """P[rivi, sarake]. uv(i, j) kulmalle; suljetussa ruudukossa viimeisen neliön j ulottuu sarakemäärään."""
        m, n = P.shape[:2]
        b = self.verts(P.reshape(-1, 3), np.broadcast_to(W, (m, n, len(BONES))).reshape(m * n, -1), np.broadcast_to(C, (m, n)).reshape(-1))
        F, U = [], []
        for i in range(m - 1):
            for j in range(n if closed else n - 1):
                if skip and skip(i, j):
                    continue
                q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                if flip:
                    q.reverse()
                F.append([b + a * n + e % n for a, e in q])
                U.append([uv(a, e) for a, e in q])
        self.faces(F, U, mat, tag)
        return b

    def arrays(self):
        return np.concatenate(self.P), np.concatenate(self.W), np.concatenate(self.C)

    def tris(self):
        return sum(len(f) - 2 for f in self.F)


def bone(**k):
    w = np.zeros(len(BONES))
    for n, x in k.items():
        w[BONES.index(n)] = x
    return w


# ---------- kaava: ARAP ----------
def arap(P, quads, uv, iters=60):
    """As-rigid-as-possible-levitys: P (n,3) mm, quads (m,4), uv (n,2) alkuarvaus. Palauttaa uv (mm)."""
    quads = np.asarray(quads)
    T = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]], quads[:, [0, 1, 3]], quads[:, [1, 2, 3]]])
    e1, e2 = P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]
    x1 = np.linalg.norm(e1, axis=1)
    x2 = (e1 * e2).sum(1) / np.maximum(x1, 1e-6)
    y2 = np.sqrt(np.maximum((e2 ** 2).sum(1) - x2 ** 2, 1e-4))
    X = np.stack([np.zeros((len(T), 2)), np.stack([x1, 0 * x1], -1), np.stack([x2, y2], -1)], 1)
    n = len(P)
    L = np.zeros((n, n))
    cot = []
    for k in range(3):                                        # särmän (k+1, k+2) vastainen kulma k
        a, b = X[:, (k + 1) % 3] - X[:, k], X[:, (k + 2) % 3] - X[:, k]
        cr = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])
        w = np.clip((a * b).sum(1) / np.maximum(cr, 1e-3), .02, 20)
        cot.append(w)
        i, j = T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        np.add.at(L, (i, j), -w), np.add.at(L, (j, i), -w), np.add.at(L, (i, i), w), np.add.at(L, (j, j), w)
    L[np.arange(n), np.arange(n)] += 1e-7
    Li = np.linalg.inv(L)
    uv = uv.copy()
    for _ in range(iters):
        S = np.zeros((len(T), 2, 2))
        for k in range(3):
            i, j = (k + 1) % 3, (k + 2) % 3
            S += cot[k][:, None, None] * np.einsum("ni,nj->nij", uv[T[:, i]] - uv[T[:, j]], X[:, i] - X[:, j])
        A, _, B = np.linalg.svd(S)
        A[:, :, 1] *= np.sign(np.linalg.det(A @ B))[:, None]
        R = A @ B
        rhs = np.zeros((n, 2))
        for k in range(3):
            i, j = (k + 1) % 3, (k + 2) % 3
            d = cot[k][:, None] * np.einsum("nij,nj->ni", R, X[:, i] - X[:, j])
            np.add.at(rhs, T[:, i], d), np.add.at(rhs, T[:, j], -d)
        uv = Li @ rhs
    return uv


def island(P, quads, uv0, iters=60, across=None):
    """Levitä vain käytetyt verteksit ja kierrä niin, että keskimääräinen vaakarivi on u-suunnassa."""
    quads = np.asarray(quads)
    used, inv = np.unique(quads, return_inverse=True)
    q = inv.reshape(quads.shape)
    uv = arap(P[used], q, uv0[used], iters)
    d = (uv[q[:, 1]] - uv[q[:, 0]] + uv[q[:, 2]] - uv[q[:, 3]])
    d0 = (uv0[used][q[:, 1]] - uv0[used][q[:, 0]] + uv0[used][q[:, 2]] - uv0[used][q[:, 3]])
    a = -np.arctan2((d0[:, 0] * d[:, 1] - d0[:, 1] * d[:, 0]).sum(), (d0 * d).sum())
    R = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    uv = (uv - uv.mean(0)) @ R.T + uv0[used].mean(0)
    out = np.zeros((len(P), 2))
    out[used] = uv
    return out


def quad_stretch(P, F, U, tile):
    """Neliöiden venymä (pinnan mitta / kuvion mitta) u- ja v-suunnassa."""
    F, U = np.asarray(F), np.asarray(U) * tile
    res = []
    for t in ([0, 1, 2], [0, 2, 3], [0, 1, 3], [1, 2, 3]):
        p, u = P[F[:, t]], U[:, t]
        E = np.stack([p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]], -1)
        D = np.stack([u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]], -1)
        det = np.linalg.det(D)
        det = np.where(np.abs(det) < 1e-6, 1e-6, det)
        J = E @ (np.linalg.inv(D + 0) if np.all(np.abs(det) > 1e-6) else np.linalg.pinv(D))
        res.append(np.linalg.norm(J, axis=1))
    return np.mean(res, 0)                                    # (n, 2): su, sv


# ---------- vartalo ----------
class Body:
    def __init__(self, h, rig, objs, cfg):
        self.h, self.rig, self.cfg = h, rig, cfg
        self.b = {b.name: np.array(b.head_local) * 1000 for b in rig.data.bones}
        self.base, self.woolob, self.mailob = objs
        self.zb = cfg["zb"]
        self.rng = np.random.default_rng(cfg["seed"])
        zp = [1005, 1220, 1390, 1430, 1500]
        zq = [self.zb] + [self.b[n][2] for n in ("chest", "upper_arm_L", "neck", "head")]
        self.zmap = lambda z: np.interp(z, zp, zq)
        self.k = (self.b["neck"][2] - self.zb) / 425
        self.surface()
        self.arms = {s: Arm(self, s) for s in ("L", "R")}

    # --- perusvartalo
    def surface(self):
        cfg = self.cfg
        sh = SHAPE.copy()
        sh[:, 0] = self.zmap(sh[:, 0])
        sh[:, 1] *= cfg["sx"]
        sh[:, 2:] *= cfg["sy"]
        s = np.r_[0, np.cumsum(np.hypot(np.diff(sh[:, 0]), np.diff(sh[:, 1])))]
        self.S1 = s[-1]
        self.sg = np.linspace(0, self.S1, 241)
        g = np.exp(-(np.arange(-28, 29) / 10.) ** 2)          # pehmeä rinnan kaari ilman vaakasuoraa taitetta
        g /= g.sum()
        cols = []
        for k in range(4):
            q = np.interp(self.sg, s, sh[:, k])
            pad = np.r_[2 * q[0] - q[28:0:-1], q, 2 * q[-1] - q[-2:-30:-1]]
            cols.append(np.convolve(pad, g, "valid"))
        self.z_s = cols[0]
        n = np.interp(self.sg, [0, .45 * self.S1, .8 * self.S1, self.S1], [2.3, 2.45, 2.3, 2.0])
        self.cg = np.arange(240) / 240
        xy = section(self.cg, cols[1], cols[2], cols[3], n)
        P = np.concatenate([xy, np.repeat(cols[0][:, None, None], 240, 1)], -1)
        N = self.normals(P)
        c, z = self.cg[None], cols[0][:, None]
        h = (z - self.zb) / self.k
        front = np.maximum(0, np.cos(TAU * c)) ** 2
        # Loivat poikkipoimut rinnalla ja vedot kainaloista. Raskas kudos: leveitä ja matalia.
        sag = 9 * np.cos(TAU * 2 * c) * front
        sag = sag + 38 * np.sin(TAU * c + .5)
        d = 3.4 * np.sin((h - 235 + sag) * TAU / 150) * pulse(h - 215, 90) * front
        back = np.maximum(0, -np.cos(TAU * c)) ** 2
        d += 3.4 * np.sin((h - 190 + 30 * np.sin(TAU * c + .8)) * TAU / 150) * pulse(h - 190, 80) * back
        d += 3.2 * wave(c + .00025 * h, cfg["seed"], (5, 7, 9), (.5, .35, .25)) * smooth(330, 200, h)
        P = P + N * d[..., None]
        for _ in range(2):
            P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        self.under = np.zeros(P.shape[:2])
        P = self.above_skin(P)
        if self.h == "pohja":
            N = self.normals(P)
            Q = P
            for _ in range(3):                                # suunta pysyy, joten pinta ei taitu kaulan juuressa
                Q = self.below_cape(Q, N)
            P = self.above_skin(Q, 5, 24)
        self.skin_weights(P)
        self.SP, self.SN = P, self.normals(P)

    def skin_weights(self, P):
        """Kaulan juuressa vaate seuraa samoja luita kuin sen alla oleva iho."""
        ob = self.base
        names = [m.name for m in ob.data.materials]
        gi = [BONES.index(g.name) for g in ob.vertex_groups]
        idx = sorted({i for p in ob.data.polygons if names[p.material_index].startswith("C_Skin") for i in p.vertices})
        V, W = [], []
        for i in idx:
            v = ob.data.vertices[i]
            w = np.zeros(len(BONES))
            for g in v.groups:
                w[gi[g.group]] += g.weight
            if v.co.z * 1000 > self.b["chest"][2] and abs(v.co.x) * 1000 < self.b["upper_arm_L"][0] and w[BONES.index("head")] < .3:
                V.append(np.array(v.co) * 1000), W.append(w / w.sum())
        V, W = np.array(V), np.array(W)
        G = P[::4, ::4].reshape(-1, 3)
        k = np.exp(-((G[:, None] - V[None]) ** 2).sum(-1) / 26 ** 2)
        a = .9 * smooth(.10, .75, k.max(1))
        w = k @ W / np.maximum(k.sum(1, keepdims=True), 1e-9)
        ii = np.clip(np.arange(241) / 4, 0, 60)
        jj = np.arange(240) / 4
        def up(F):
            F = F.reshape(61, 60, -1)
            i, j = np.floor(ii).astype(int), np.floor(jj).astype(int)
            i1, j1 = np.minimum(i + 1, 60), (j + 1) % 60
            s_, t_ = (ii - i)[:, None, None], (jj - j)[None, :, None]
            return (F[i][:, j] * (1 - t_) + F[i][:, j1] * t_) * (1 - s_) + (F[i1][:, j] * (1 - t_) + F[i1][:, j1] * t_) * s_
        self.sk_a, self.sk_w = up(a), up(w * a[:, None])

    def above_skin(self, P, gap=10, wide=38):
        """Kaulan juuren iho levenee hartialle: nosta pintaa sen yli, jotta iho ei puhkea kauluksen vierestä."""
        me = self.base.data
        names = [m.name for m in me.materials]
        hd = {g.index for g in self.base.vertex_groups if g.name == "head"}
        idx = {i for p in me.polygons if names[p.material_index].startswith("C_Skin") for i in p.vertices}
        V = np.array([me.vertices[i].co for i in idx if sum(g.weight for g in me.vertices[i].groups if g.group in hd) < .3]) * 1000
        V = V[(V[:, 2] > self.b["chest"][2]) & (np.abs(V[:, 0]) < self.b["upper_arm_L"][0])]
        for _ in range(3):
            N = self.normals(P)
            G, M = P.reshape(-1, 3), N.reshape(-1, 3)
            d = np.zeros(len(G))
            for v in V:
                r2 = ((G - v) ** 2).sum(1)
                k = int(np.argmin(r2))
                if k // 240 > 236:
                    continue
                need = (v - G[k]) @ M[k] + gap
                if need > 0:
                    d = np.maximum(d, need * np.exp(-r2 / wide ** 2))
            P = P + N * d.reshape(P.shape[:2])[..., None]
        return P

    def below_cape(self, P, N):
        """Paina paita punaisen olkaviitan alle: sallittu siirtymä säteillä viitan sisimpään poimuun."""
        me = self.base.data
        names = [m.name for m in me.materials]
        t = BVHTree.FromPolygons([v.co * 1000 for v in me.vertices],
                                 [tuple(p.vertices) for p in me.polygons if names[p.material_index].startswith("C_Plain")])
        lim = np.full(P.shape[:2], 99.)
        for i in range(0, 241, 2):
            for j in range(0, 240, 2):
                if P[i, j, 0] > 20:
                    h = t.ray_cast(Vector(P[i, j] - N[i, j] * 45), Vector(N[i, j]), 110)
                    if h[0]:
                        lim[i:i + 2, j:j + 2] = h[3] - 45 - 6
        m = lim
        for ax, k in ((0, 9), (1, 6)):
            m = np.min([np.roll(m, q, ax) for q in range(-k, k + 1)], 0)
        cover = m < 90
        d = np.where(cover, np.minimum(m, 0), 0)
        u = cover.astype(float)
        for _ in range(9):
            for g in (d, u):
                g[:] = (np.roll(g, 1, 1) + 2 * g + np.roll(g, -1, 1)) / 4
                e = np.concatenate([g[:1], g, g[-1:]])         # rivit eivät kierrä vyöltä kaulaan
                g[:] = (e[:-2] + 2 * g + e[2:]) / 4
        self.under = u
        return P + N * d[..., None]

    @staticmethod
    def normals(P):
        du = np.roll(P, -1, 1) - np.roll(P, 1, 1)
        ds = np.gradient(P, axis=0)
        return unit(np.cross(du, ds))

    def bil(self, G, c, s):
        c, s = np.broadcast_arrays(np.asarray(c, float) % 1 * 240, np.clip(np.asarray(s, float) / self.S1, 0, 1) * 240)
        i, j = np.minimum(np.floor(s).astype(int), 239), np.floor(c).astype(int) % 240
        a, b = (s - i)[..., None], (c - np.floor(c))[..., None]
        J = (j + 1) % 240
        return (G[i, j] * (1 - b) + G[i, J] * b) * (1 - a) + (G[i + 1, j] * (1 - b) + G[i + 1, J] * b) * a

    def S(self, c, s, off=0):
        """Pinta normaalin suuntaan siirrettynä."""
        return self.bil(self.SP, c, s) + unit(self.bil(self.SN, c, s)) * np.asarray(off, float)[..., None]

    def s_at(self, z):
        return np.interp(z, self.z_s, self.sg)

    def torso_w(self, c, s):
        c, s = np.broadcast_arrays(np.asarray(c, float), np.asarray(s, float))
        p = self.S(c, s)
        z, x, y = p[..., 2], p[..., 0], p[..., 1]
        z0 = self.zb
        a = smooth(z0 + 12, z0 + .75 * (self.b["chest"][2] - z0), z)
        b = smooth(self.b["spine"][2] + .1 * (self.b["chest"][2] - self.b["spine"][2]), self.b["chest"][2] + 55 * self.k, z)
        W = np.zeros(z.shape + (len(BONES),))
        ix = BONES.index
        sh = self.b["upper_arm_L"]
        r = np.abs(x) / sh[0]
        arm = .50 * smooth(.62, 1.22, r) * smooth(sh[2] - 260 * self.k, sh[2] - 60 * self.k, z)
        neck = .30 * smooth(self.S1 * .86, self.S1, s) * smooth(1.0, .35, r)
        W[..., ix("hips")] = (1 - a)
        W[..., ix("spine")] = a * (1 - b)
        ch = a * b
        W *= (1 - arm - neck)[..., None]
        W[..., ix("chest")] = ch * (1 - arm - neck)
        W[..., ix("neck")] = neck
        W[..., ix("upper_arm_L")] = arm * (x > 0)
        W[..., ix("upper_arm_R")] = arm * (x <= 0)
        u = self.bil(self.under[..., None], c, s)[..., 0] * smooth(z0 + 120, z0 + 260, z) * .8
        cape = bone(chest=.8, upper_arm_L=.2)
        W = W * (1 - u)[..., None] + cape * u[..., None]
        return W * (1 - self.bil(self.sk_a, c, s)) + self.bil(self.sk_w, c, s)

    # --- vyö ja pussitus
    def belt(self, c, off=0):
        W, D, cy = self.cfg["belt"]
        c = np.asarray(c, float)
        p = section(c.ravel(), W, D, cy, 2.3)[0].reshape(c.shape + (2,))
        e = 1e-3
        t = section((c.ravel() + e), W, D, cy, 2.3)[0] - section((c.ravel() - e), W, D, cy, 2.3)[0]
        t = unit(t).reshape(c.shape + (2,))
        n = np.stack([t[..., 1], -t[..., 0]], -1)
        return p + n * np.asarray(off, float)[..., None], n

    def drape(self, c, seed):
        """Laskoksen roikkuma vyön yläreunan yli ja pullistuma vyön ulkopinnasta."""
        c = np.asarray(c, float)
        side = np.sin(TAU * c) ** 2
        back = np.maximum(0, -np.cos(TAU * c))
        # Alareuna aaltoilee vyön yläreunan molemmin puolin: paikoin 12 mm vyön päällä, paikoin 7 mm sen yläpuolella.
        w = lambda x: wave(x, seed, (3, 4, 7, 2), (.42, .40, .26, .20))
        ref = w(np.linspace(0, 1, 720))
        u = (w(c) - ref.min()) / np.ptp(ref)
        buckle = pulse((c + .5) % 1 - .5, .035)
        scab = pulse((c - .24), .035)                         # huotran yläpää jää vapaaksi
        ov = -7 + 19.5 * u
        ov = ov - np.maximum(0, ov + 1) * np.maximum(buckle, .7 * scab)
        bul = 21 + 9 * u + 1.5 * side + 1.5 * back - 3 * buckle - 4 * scab
        return ov, np.clip(bul, 15.5, 29.5)

    def dents(self, c, h, seed):
        """Loivat epäsäännölliset painumat vyön yläpuolella: syvyys mm. h = korkeus vyön yläreunasta."""
        c, h = np.broadcast_arrays(np.asarray(c, float), np.asarray(h, float))
        rng = np.random.default_rng(seed + 9)
        d = np.zeros(c.shape)
        for c0 in (-.175, -.095, .052, .135, .23, .33, .44, .56, .69):
            c1, tilt = c0 + rng.uniform(-.012, .012), rng.uniform(-.00035, .00035)
            hm, hw = rng.uniform(38, 62), rng.uniform(42, 58)
            x = (c - c1 - tilt * (h - hm) + .5) % 1 - .5
            d = np.maximum(d, rng.uniform(13, 17) * pulse(x, rng.uniform(.021, .028)) * pulse(h - hm, hw * 1.15))
        return d - 4 * pulse(np.maximum(0, h - 55), 60) * smooth(-10, 25, h)     # painumien välit pullottavat 4 mm: syvyys 9-13 mm

    def waist(self, c, i, seed, off=0, wool=0.):
        """Vartalokappaleen alarivit i = 0..8 vyön alta pullistuman yli. off < 0 on sisempi kerros."""
        c = np.asarray(c, float)
        ov, bul = self.drape(c, seed)
        z0 = self.zb + 20
        gather = wave(c + .004 * np.sin(TAU * 3 * c), seed + 2, (13, 17, 9), (.5, .35, .4)) * (4.8 + 4.5 * wool)
        rows = [(off * .3, 0 * c + z0 - 18), (off * .3 + 0 * c, z0 + 1 + 0 * c), (5 + 0 * c, z0 + 6 - .1 * ov),
                (12.5 + .15 * gather, z0 + 1 - .62 * ov), (17 + .25 * gather, z0 - ov), (6 + .84 * bul + .5 * gather, z0 - ov + 4),
                (5 + bul + .7 * gather, z0 - .85 * ov + 17), (5 + bul * .86 + gather, z0 + 40)]
        r, z = rows[i]
        if i >= 5:
            r = r - self.dents(c, z - z0, seed) * (.45, .8, 1)[i - 5]
        p, n = self.belt(c, r)
        return np.concatenate([p, np.broadcast_to(z, c.shape)[..., None]], -1)

    def bodice(self, c, s, seed, off=0, wool=0.):
        """Vartalo vyön pullistumasta ylös. Pullistuma häviää rinnan korkeudella."""
        c, s = np.broadcast_arrays(np.asarray(c, float), np.asarray(s, float))
        z0 = self.zb + 62
        s0 = self.s_at(z0)
        q = self.waist(c, 7, seed, off, wool)
        d7, dh = self.dents(c, 40, seed), self.dents(c, self.bil(self.SP, c, s)[..., 2] - self.zb - 20, seed)
        base = self.S(c, np.full(c.shape, s0))
        _, n = self.belt(c)
        n3 = np.concatenate([n, 0 * n[..., :1]], -1)
        gap = ((q - base) * n3).sum(-1)
        p = self.S(c, s, off * smooth(s0, s0 + 60, s))
        fade = 1 - smooth(s0 - 10, s0 + 135 * self.k, s)
        if wool:                                              # vinot vetolaskokset kainaloista vyölle
            h = (s - s0) / self.k
            q_ = c + .00035 * h * np.sin(TAU * c)
            f = 5.5 * wave(q_, seed + 3, (6, 8, 5), (.55, .45, .35)) * smooth(-10, 40, h) * smooth(330, 150, h)
            f = f + 4 * np.sin((h + 45 * np.cos(TAU * 2 * c + .6)) * TAU / 105) * pulse(h - 95, 75)
            p = p + n3 * (np.minimum(f, 3.5) - 1)[..., None]
        return p + n3 * ((gap + d7) * fade - dh)[..., None]

    # --- helma
    def skirt(self, c, z, inset=0, seed=0, wool=0.):
        c, z = np.broadcast_arrays(np.asarray(c, float), np.asarray(z, float))
        cfg = self.cfg
        zt = self.zb - 20
        t = np.clip((zt - z) / (zt - cfg["hem"][1]), 0, 1.05)
        W0, D0, y0 = cfg["belt"]
        e = t ** .58
        W = W0 + 1 + e * 74 * cfg["sx"]
        D = D0 + 1 + e * 62 * cfg["sy"]
        cy = y0 + (38 * cfg["sy"]) * t ** .8
        shp = c.shape
        rows = {}
        P = np.zeros(shp + (2,))
        flat = np.stack([W.ravel(), D.ravel(), cy.ravel()], -1)
        cr = c.ravel()
        U, inv = np.unique(np.round(flat, 4), axis=0, return_inverse=True)
        inv = inv.ravel()
        T = np.zeros_like(P.reshape(-1, 2))
        PP = P.reshape(-1, 2)
        for k, (w, d, y) in enumerate(U):
            m = inv == k
            PP[m] = section(cr[m], w, d, y, 2.25)[0]
            T[m] = section(cr[m] + 1e-3, w, d, y, 2.25)[0] - section(cr[m] - 1e-3, w, d, y, 2.25)[0]
        T = unit(T).reshape(shp + (2,))
        n = np.stack([T[..., 1], -T[..., 0]], -1)
        P = PP.reshape(shp + (2,))
        # 11 leveää laskosta: syvyys 5–10 mm, epätasainen leveys, loivenee alas.
        sd = cfg["seed"]
        ph = c + .010 * np.sin(TAU * (2 * c + .13)) + .007 * np.sin(TAU * (5 * c + .4)) + .006 * t * np.sin(TAU * (3 * c + .7))
        amp = 5.0 + 1.3 * wave(c, sd + 5, (3, 5), (.6, .5))
        fold = amp * np.cos(TAU * 11 * ph) * smooth(0, .09, t) * (1 - .5 * smooth(.35, 1, t))
        fold = fold + 7 * smooth(.1, 1, t) * wave(c, sd + 6, (3, 4, 6), (.6, .5, .35)) + 3.5 * smooth(0, .12, t)
        if wool:
            f = .5 + .5 * np.sin(TAU * (17 * ph + .22 * np.sin(TAU * 3 * c))) * (.75 + .25 * np.sin(TAU * (5 * c + .2)))
            fold = fold - wool * f * smooth(0, .22, t) * (1 - .3 * t)
        self.valley = np.clip(6 - fold, 0, 30)
        r = fold - np.asarray(inset, float) * smooth(-.02, .10, t) - np.minimum(np.asarray(inset, float), 4) * (1 - smooth(-.02, .10, t))
        p = P + n * r[..., None]
        zz = z + t * (3.4 * np.sin(TAU * (3 * c + .2)) + 2.6 * np.sin(TAU * (5 * c + .6)) + 1.6 * np.sin(TAU * (8 * c)))
        return np.concatenate([p, zz[..., None]], -1)

    def skirt_w(self, P):
        """Helma seuraa reisiä leveällä vasen/oikea-sekoituksella, joten se ei halkea lahkeiksi."""
        f = self.cfg.get("follow", FOLLOW)
        hip = self.b["thigh_L"]
        kk = (hip[2] - self.b["shin_L"][2]) / 432
        x, z = P[..., 0], P[..., 2]
        a = f["max"] * smooth(min(hip[2] + f["top"] * kk, self.zb - 24), hip[2] - f["low"] * kk, z)
        L = smooth(-f["wide"] * self.cfg["sx"], f["wide"] * self.cfg["sx"], x)
        W = np.zeros(P.shape[:-1] + (len(BONES),))
        W[..., BONES.index("hips")] = 1 - a
        W[..., BONES.index("thigh_L")] = a * L
        W[..., BONES.index("thigh_R")] = a * (1 - L)
        return W


FOLLOW = dict(max=.94, top=70, low=240, wide=130)


class Arm:
    """Käsivarren kehys: d = matka olkanivelestä (mm), kulma 0 kainalon puolella, .25 edessä, .5 ulkona, .75 takana."""

    def __init__(self, body, side):
        self.body, self.side = body, side
        self.sg = 1 if side == "L" else -1
        A, B, C = [body.b[n + "_" + side] for n in ("upper_arm", "forearm", "hand")]
        self.A, self.B, self.C = A, B, C
        self.Lu, self.Lf = np.linalg.norm(B - A), np.linalg.norm(C - B)
        self.u, self.f = unit(B - A), unit(C - B)
        self.sample()

    def frame(self, d):
        d = np.asarray(d, float)
        t = smooth(-45, 45, d - self.Lu)[..., None]
        ax = unit(lerp(self.u, self.f, t))
        k = 28.
        x = d - self.Lu
        soft = np.where(np.abs(x) < k, (x + k) ** 2 / (4 * k), np.maximum(x, 0))
        c = self.A + self.u * (d - soft)[..., None] + self.f * soft[..., None]
        fr = np.array([0, -1., 0])
        e2 = unit(fr - ax * (ax @ fr)[..., None])
        e1 = np.cross(e2, ax) * self.sg
        e1 = np.where((e1[..., :1] * self.sg) > 0, -e1, e1)   # kohti vartaloa
        return c, ax, e1, e2

    def sample(self):
        """Vanhan nutun hihan säteet: hansikkaat on sovitettu niihin."""
        self.ds = np.arange(0, self.Lu + self.Lf + 60, 8.)
        self.th = np.arange(24) / 24
        self.R, self.end = self.rays(self.body.woolob, ("C_Wool", "C_Trim"), 8)
        self.K, _ = self.rays(self.body.base, ("C_Skin",), 20, outer=True)

    def rays(self, ob, mats, least, outer=False):
        names = [m.name for m in ob.data.materials]
        gi = {g.index: g.name for g in ob.vertex_groups}
        want = [n + self.side for n in ("upper_arm_", "forearm_", "hand_")]
        ok = [sum(g.weight for g in v.groups if gi[g.group] in want) > .5 for v in ob.data.vertices]
        F = [tuple(p.vertices) for p in ob.data.polygons
             if names[p.material_index].startswith(mats) and all(ok[i] for i in p.vertices)]
        t = BVHTree.FromPolygons([v.co * 1000 for v in ob.data.vertices], F)
        R = np.full((len(self.ds), 24), np.nan)
        for i, d in enumerate(self.ds):
            c, ax, e1, e2 = self.frame(d)
            for j, a in enumerate(self.th * TAU):
                v = Vector(math.cos(a) * e1 + math.sin(a) * e2)
                h = t.ray_cast(Vector(c), v, 125)
                if h[0]:
                    R[i, j] = h[3]
        good = np.isfinite(R).sum(1) > 20
        end = self.ds[good].max()
        for i in range(len(R)):
            m = np.isfinite(R[i])
            R[i] = np.interp(self.th, self.th[m], R[i][m], period=1) if m.sum() > least else np.nan
        w = np.isfinite(R[:, 0])
        for j in range(24):
            R[:, j] = np.interp(self.ds, self.ds[w], R[w, j])
        far = self.ds > end
        R[far] = R[np.searchsorted(self.ds, end)]
        if outer:                                             # ihon uloin kohta, ettei silotus kavenna ranteesta sisään
            R = np.max([np.roll(R, k, 1) for k in (-1, 0, 1)], 0)
        for _ in range(1 if outer else 3):
            R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
            R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
        return R, end

    def skin(self, th, d):
        return self.lookup(self.K, th, d)

    def radius(self, th, d):
        return self.lookup(self.R, th, d)

    def lookup(self, G, th, d):
        th, d = np.broadcast_arrays(np.asarray(th, float) % 1 * 24, np.clip(np.asarray(d, float) / 8, 0, len(self.ds) - 1.001))
        i, j = np.floor(d).astype(int), np.floor(th).astype(int) % 24
        a, b = d - i, th - np.floor(th)
        J = (j + 1) % 24
        return (G[i, j] * (1 - b) + G[i, J] * b) * (1 - a) + (G[i + 1, j] * (1 - b) + G[i + 1, J] * b) * a

    def point(self, th, d, r):
        th, d = np.broadcast_arrays(np.asarray(th, float), np.asarray(d, float))
        c, ax, e1, e2 = self.frame(d)
        a = (th * TAU)[..., None]
        return c + (np.cos(a) * e1 + np.sin(a) * e2) * np.asarray(r, float)[..., None]

    def weights(self, d, loopW=None, far=None):
        f = smooth(-60, 60, np.asarray(d, float) - self.Lu)[..., None]
        W = f * bone(**{"forearm_" + self.side: 1}) + (1 - f) * bone(**{"upper_arm_" + self.side: 1})
        if loopW is not None:
            W = lerp(loopW, W, far[..., None])
        return W

    def folds(self, th, d, cuff):
        """Nutun hihan laskokset: kyynärtaive, alaspäin valuva kangas ranteen yläpuolella."""
        h = d + 13 * np.sin(TAU * th + 1 + self.sg) + 7 * np.sin(TAU * 2 * th + 2 * self.sg)
        inner = .55 + .45 * np.sin(TAU * th)                  # taive on hihan etupuolella
        r = 8.0 * np.sin(h * TAU / 47) * pulse(d - self.Lu + 6, 62) * inner
        r += 5.0 * np.sin((d + 10 * np.sin(TAU * th + 2.4 * self.sg) + 5 * np.sin(TAU * 3 * th)) * TAU / 31) * pulse(d - cuff + 72, 38)
        r += 2.2 * np.sin(TAU * 4 * th + d * .02) * smooth(cuff - 30, cuff - 90, d)
        return r


def side_cols(n):
    return n // 4, 3 * n // 4


def closed_uv(U, V):
    return lambda i, j: (U[i, j], V[i, j])


# ---------- osat ----------
ARM_ROWS, ARMHALF = 6, 1 / 12                                  # kädentien korkeus riveinä ja puolileveys c-yksikköinä


def neckline(B, c):
    """Rengaspaidan kaula-aukon s-arvo sarakkeittain: V edessä, muualla nutun nauhan ulkoreuna."""
    c = np.asarray(c, float)
    q = np.minimum(c % 1, 1 - c % 1)
    ring = B.S1 - 33 * B.cfg["sx"] ** .5 - 10 * smooth(.30, .5, q)
    out = np.array(ring + 0 * c)
    for i, ci in np.ndenumerate(q):
        s = np.linspace(B.S1 * .45, ring if np.ndim(ring) == 0 else ring[i], 160)
        p = B.S(np.full(160, ci), s)
        w = np.interp(p[:, 2], [B.slit - 3, B.slit + 24, B.slit + 62, B.slit + 100], [0, 31, 45, 78]) * (p[:, 2] > B.slit - 3)
        ins = (np.abs(p[:, 0]) < w + .5) & (ci < .2) & (p[:, 2] > B.slit - 3.01)
        if ins.any():
            out[i] = min(out[i], s[np.argmax(ins)])
    return out


def torso_rows(B, c, s_end, seed, off, wool, up):
    """Rivit vyöltä kaulaan. up = (rivejä vyöltä kainaloon, rivejä hartian yli). Palauttaa P, s ja kainalorivin."""
    s0 = B.s_at(B.zb + 62)
    sa, st = B.s_at(B.zmap(1246)), B.s_at(B.zmap(1390))
    n1, n2 = up
    P = [B.waist(c, i, seed, off, wool) for i in range(8)]
    ss = [np.full(c.shape, s0 - 20 + i) for i in range(8)]
    S = [s0 + (sa - s0) * (i + 1) / n1 for i in range(n1)]
    S = [np.full(c.shape, s) for s in S]
    ft = (st - sa) / (np.max(s_end) - sa)
    f = [ft * (i + 1) / ARM_ROWS for i in range(ARM_ROWS)] + [ft + (1 - ft) * (i + 1) / n2 for i in range(n2)]
    S += [sa + (s_end - sa) * x for x in f]
    for s in S:
        P.append(B.bodice(c, s, seed, off, wool))
        ss.append(s)
    ia = 8 + n1 - 1
    return np.array(P), np.array(ss), ia, ia + ARM_ROWS


def torso_part(B, part, mat, n, s_end, seed, off, wool, up, tile, first=0, edge=None, store=None, fix=None, like=None):
    """Vartalokappale kädenteineen. Palauttaa hihojen lähtösilmukat (paikat ja painot)."""
    c = np.arange(n) / n
    P, s, ia, ib = torso_rows(B, c, s_end, seed, off, wool, up)
    W = B.torso_w(np.broadcast_to(c, s.shape), s)
    W[:7] = bone(hips=1)
    W[7] = lerp(bone(hips=1), W[7], .5)
    ov, _ = B.drape(c, seed)
    C = np.ones(s.shape)
    C[0:2], C[2], C[3], C[4], C[5] = .6, .6, .62, .74, .9
    C = C * (1.04 - .036 * B.dents(np.broadcast_to(c, P.shape[:2]), P[..., 2] - B.zb - 20, seed))
    k = int(round(n * ARMHALF))
    arm_c = smooth(1.35, .7, np.abs(((np.arange(n) - n / 4) % (n / 2) + n / 4) % (n / 2) - n / 4) / k)
    for i, x in ((ia - 1, .95), (ia, .86), (ia + 1, .9), (ia + 2, .96)):
        C[i] = np.minimum(C[i], lerp(1, x, arm_c))
    first_n = P.shape[0]
    if edge is not None:                                       # käännetty reuna: huuli ja sisäpinta
        top, sN = P[-1], s[-1]
        tg = unit(np.roll(top, -1, 0) - np.roll(top, 1, 0))
        nn = unit(np.cross(tg, top - P[-2]))
        away = unit(np.cross(nn, tg))
        away = away * np.sign(((top - P[-2]) * away).sum(-1, keepdims=True))
        inn = top - nn * edge
        inn2 = inn - away * 10
        P = np.concatenate([P, inn[None], inn2[None]])
        W = np.concatenate([W, W[-1:], W[-1:]])
        C = np.concatenate([C, C[-1:] * .9, C[-1:] * .7])
    P, W, C = P[first:], W[first:], C[first:]
    if fix is not None:
        P, W = fix["runko"]
    if like is not None:
        W = np.concatenate([W[:8], like(P[8:-1], W[8:-1], "runko"), W[-1:]])     # ylin rivi on kauluksen yhteinen reuna
    m = P.shape[0]
    a, b, end = ia - first, ib - first, first_n - first
    js = side_cols(n)
    if store is not None:
        store["runko"], store["reika"], store["loput"] = (P, W), (a, b, k), end

    def in_hole(i, j):
        return a <= i < b and any(q - k <= j < q + k for q in js)

    # Kaava: edestä ja takaa yksi kappale, joka jatkuu hartian yli; halkaisu kyljissä kainaloon asti.
    front = lambda j: j < js[0] or j >= js[1]
    dup = m * n
    vid = lambda i, j, fr: i * n + j % n + (dup if (not fr and j % n in js and i <= a) else 0)
    quads, keys = [], []
    for i in range(m - 1):
        for j in range(n):
            if not in_hole(i, j):
                fr = front(j)
                quads.append([vid(i, j, fr), vid(i, j + 1, fr), vid(i + 1, j + 1, fr), vid(i + 1, j, fr)])
                keys.append((i, j))
    Q = np.concatenate([P.reshape(-1, 3), P.reshape(-1, 3)])
    row = np.linalg.norm(np.roll(P, -1, 1) - P, axis=-1)
    col = np.concatenate([np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1), 0)])
    ridge = np.interp(np.abs(P[..., 0]), P[b:end, js[0], 0][::-1], P[b:end, js[0], 2][::-1])
    top = col[b].mean()
    uv0 = np.zeros((2 * m * n, 2))
    for i in range(m):
        cum = np.r_[0, np.cumsum(row[i])]
        for j in range(n):
            isb = js[0] < j < js[1]
            x = P[i, j, 0]
            fx = 1 if i <= b else 0
            if isb or j in js:
                pass
            mid = n // 2
            arcf = cum[j] if j <= js[0] else cum[j] - cum[n]
            arcb = -(cum[j] - cum[mid])
            v = top - (ridge[i, j] - P[i, j, 2]) if i > a else col[i].mean()
            v = min(v, top)
            uf = arcf if i <= b else x * 1.03
            ub = (arcb if i <= b else x * 1.03)
            uv0[i * n + j] = (ub, 2 * top - v) if isb else (uf, v)
            if j in js:
                uv0[dup + i * n + j] = (ub, 2 * top - v)
                if i > a:
                    uv0[i * n + j] = (x * 1.03 if i > b else np.sign(x) * max(abs(uf), abs(ub)), top)
    body = [q for q, (i, j) in zip(quads, keys) if i < end - 1]
    uv = island(Q, body, uv0, 300 if store is None else 1)
    if end < m:                                                # käännetty reuna on oma kapea kaistaleensa
        w = n + 1
        Z = P[end - 1:][:, np.arange(w) % n]
        r_ = m - end + 1
        lq = [[i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j] for i in range(r_ - 1) for j in range(n)]
        u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Z, axis=1), axis=-1).mean(0))]
        v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Z, axis=0), axis=-1).mean(1))]
        lip = np.stack([np.broadcast_to(u, (r_, w)), np.broadcast_to(v[:, None], (r_, w))], -1).reshape(-1, 2)
        lip = island(Z.reshape(-1, 3), lq, lip, 40) / tile
    uv = uv / tile
    b0 = part.verts(P.reshape(-1, 3), W.reshape(m * n, -1), C.reshape(-1))
    F, U, T = [], [], []
    part.sect = "runko"
    for q, (i, j) in zip(quads, keys):
        F.append([b0 + x % dup for x in q])
        k_ = (i - end + 1) * (n + 1) + j if i >= end - 1 else 0
        U.append(lip[[k_, k_ + 1, k_ + n + 2, k_ + n + 1]] if i >= end - 1 else uv[q])
        d = abs((j + .5 - js[0])) if j < n / 2 else abs(j + .5 - js[1])
        T.append("huuli" if i >= end - 1 else "hartia" if i >= b - 1 and d < k + 3 else "runko")
    for t in ("hartia", "runko", "huuli"):
        idx = [i for i, x in enumerate(T) if x == t]
        part.faces([F[i] for i in idx], [U[i] for i in idx], mat, t)
    loops = {}
    for side, q in zip("LR", js):
        # Silmukka alkaa kainalosta, kulkee eteen, ylös, taakse ja alas.
        d = -1 if side == "L" else 1
        path = [(a, q + d * i) for i in range(k)] + [(i, q + d * k) for i in range(a, b)]
        path += [(b, q + d * i) for i in range(k, -k, -1)] + [(i, q - d * k) for i in range(b, a, -1)]
        path += [(a, q - d * i) for i in range(k, 0, -1)]
        loops[side] = (np.array([P[i, j % n] for i, j in path]), np.array([W[i, j % n] for i, j in path]),
                       np.array([C[i, j % n] for i, j in path]))
        if store is not None:
            store["polku" + side] = [(i, j % n) for i, j in path]
    return loops


def sleeve_top(B, part, side, loop, mat, d1, rad, rows, tile, hem=None, tag="hiha", extra=None, store=None, fix=None, like=None):
    """Hiha kädentien silmukasta etäisyydelle d1. rad(th, d) = säde. Palauttaa viimeisen renkaan."""
    arm = B.arms[side]
    L, LW, LC = loop
    n = len(L)
    th = np.arange(n) / n
    end = arm.point(th, d1, rad(th, d1))
    _, ax, _, _ = arm.frame(d1)
    span = np.linalg.norm(end - L, axis=1)
    ctr = L.mean(0)
    out = unit(L - ctr) * .0 + np.array([arm.sg, 0, 0]) * .75 + arm.u * .9
    topness = np.clip(-np.cos(TAU * th), 0, 1)[:, None]
    slope = np.array([arm.sg * .88, 0, -.47])
    T0 = unit(lerp(unit(out), slope, topness)) * span[:, None]
    T1 = arm.u * span[:, None]
    P, D, t_ = [], [], np.linspace(0, 1, rows + 1)
    for t in t_:
        h = ((2 * t ** 3 - 3 * t * t + 1) * L + (t ** 3 - 2 * t * t + t) * T0 + (-2 * t ** 3 + 3 * t * t) * end + (t ** 3 - t * t) * T1)
        d = np.minimum((h - arm.A) @ arm.u, d1)
        if 0 < t < 1:                                         # pidä vähintään säde rad käsivarren akselista
            c, a_, e1, e2 = arm.frame(np.maximum(d, 0))
            v = h - c
            rr = np.linalg.norm(v, axis=1)
            want = rad(th, np.maximum(d, 0)) * smooth(0, .75, t)
            h = c + v * (np.maximum(rr, want) / np.maximum(rr, 1))[:, None] if False else h + unit(v) * np.maximum(0, want - rr)[:, None]
        P.append(h)
        D.append(np.linalg.norm(h - L, axis=1))
    P = np.array(P)
    if extra is not None:
        P = extra(P, th, t_)
    dd = np.minimum((P - arm.A) @ arm.u, d1)
    far = np.maximum(smooth(0, 125 * B.k, np.array(D)), smooth(.33 * arm.Lu, .66 * arm.Lu, dd))    # kerrokset siirtyvät käsivarteen samalla matkalla
    far[0] = 0
    W = arm.weights(dd, LW[None], far)
    if like is not None:
        W = like(P, W, side)
        W[0] = LW                                             # sama paino kuin kädentien toisella puolella
    if store is not None:
        store[side] = (P, W)
    if fix is not None:
        P, W = fix[side]
    C = np.ones(P.shape[:2])
    C *= lerp(LC[None], 1, smooth(0, 60, np.array(D)))
    if hem:                                                   # käännetty reuna sisään
        th_, lip = hem
        inn = lambda dz, dr: arm.point(th, d1 + dz, rad(th, d1) - dr)
        P = np.concatenate([P, inn(3.0, lip * .5)[None], inn(1.0, lip)[None], inn(-12, lip + 1.0)[None]])
        W = np.concatenate([W, W[-1:], W[-1:], W[-1:]])
        C = np.concatenate([C, C[-1:], C[-1:] * .85, C[-1:] * .62])
    m = P.shape[0]
    Q = np.concatenate([P, P[:, :1]], 1)
    quads = [[i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j] for i in range(m - 1) for j in range(n)]
    row = np.linalg.norm(np.diff(Q, axis=1), axis=-1).mean(0)
    u = np.r_[0, np.cumsum(row)]
    v = np.concatenate([np.zeros((1, n + 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=-1), 0)])
    v = v[-1].mean() - (v[-1] - v)
    uv0 = np.stack([np.broadcast_to(u, v.shape), v], -1).reshape(-1, 2)
    e = (rows if hem else m - 1) * n                           # käännetty reuna levitetään omana kaistaleenaan
    uv = island(Q.reshape(-1, 3), quads[:e], uv0, 250 if store is None else 1) / tile
    lip = island(Q.reshape(-1, 3), quads[e:], uv0, 40) / tile if hem else uv
    b0 = part.verts(P.reshape(-1, 3), W.reshape(m * n, -1), C.reshape(-1))
    outward = side == "R"
    part.sect = side
    for i in range(m - 1):
        for j in range(n):
            q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if not outward:
                q = q[::-1]
            t = "hartia" if i < rows * .5 and .25 < (j + .5) / n < .75 else tag
            part.faces([[b0 + a * n + b % n for a, b in q]], [[(lip if i >= rows else uv)[a * (n + 1) + b] for a, b in q]], mat, t)
    return P, W


def soften(st, reach=4, srows=7, it=26, itw=40, lock=False):
    """Silota kädentien ympäristö yhtenäisenä verkkona, ettei kainaloon jää taskua. Palauttaa korjatut ruudukot."""
    P, W = st["runko"]
    a, b, k = st["reika"]
    m, n = P.shape[:2]
    end = st["loput"]
    pos, wts, idx = [P.reshape(-1, 3)], [W.reshape(m * n, -1)], {}
    base = m * n
    edges, mob = [], np.zeros(m * n)
    js = side_cols(n)
    in_v = lambda i, j: a < i < b and any(q - k < j < q + k for q in js)
    for i in range(end):
        for j in range(n):
            if in_v(i, j):
                continue
            dc = min(abs(j - q) for q in js) - k
            # Ylin rivi on kauluksen kanssa yhteinen reuna, joten se ei saa liikkua.
            mob[i * n + j] = np.clip(1 - max(dc, a - i, i - b, 0) / (reach + 1), 0, 1) * (i < end - 1 or not lock)
            for i2, j2 in ((i, (j + 1) % n), (i + 1, j)):
                if i2 < end and not in_v(i2, j2):
                    edges.append((i * n + j, i2 * n + j2))
    for s in "LR":
        Q, V = st[s]
        r, c = Q.shape[:2]
        I = np.zeros((r, c), int)
        I[0] = [i * n + j for i, j in st["polku" + s]]
        I[1:] = base + np.arange((r - 1) * c).reshape(r - 1, c)
        base += (r - 1) * c
        pos.append(Q[1:].reshape(-1, 3)), wts.append(V[1:].reshape((r - 1) * c, -1))
        mob = np.r_[mob, np.repeat(np.clip(1 - np.arange(1, r) / srows, 0, 1), c)]
        for i in range(r):
            for j in range(c):
                edges.append((I[i, j], I[i, (j + 1) % c]))
                if i + 1 < r:
                    edges.append((I[i, j], I[i + 1, j]))
        idx[s] = I
    X, Y = np.concatenate(pos).copy(), np.concatenate(wts).copy()
    E = np.array(edges)
    top_ = np.zeros(len(X))
    top_[(end - 1) * n:m * n] = 1                             # kaula-aukon painot pysyvät samoina kuin kauluksessa
    deg = np.maximum(np.bincount(E.ravel(), minlength=len(X)), 1)[:, None]
    for A, rounds, lams in ((X, it, (.5, -.42)), (Y, itw, (.5,))):
        for _ in range(rounds):
            for lam in lams:
                mob_ = mob * (1 - top_) if A is Y else mob
                S = np.zeros_like(A)
                np.add.at(S, E[:, 0], A[E[:, 1]]), np.add.at(S, E[:, 1], A[E[:, 0]])
                A += lam * (S / deg - A) * mob_[:, None]
    Y /= Y.sum(1, keepdims=True)
    fix = {"runko": (X[:m * n].reshape(P.shape), Y[:m * n].reshape(W.shape))}
    for s in "LR":
        fix[s] = (X[idx[s]], Y[idx[s]])
    return fix


def ring_quads(part, P, W, C, mat, tile, seams, iters=60, tag="helma", flip=False):
    """Suljettu ruudukko, joka levitetään saumojen väleinä (sarakkeet)."""
    m, n = P.shape[:2]
    b0 = part.verts(P.reshape(-1, 3), np.asarray(W).reshape(m * n, -1), np.broadcast_to(C, (m, n)).reshape(-1))
    for s, e in zip(seams, seams[1:] + [seams[0] + n]):
        cols = np.arange(s, e + 1)
        Q = P[:, cols % n]
        w = len(cols)
        quads = [[i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j] for i in range(m - 1) for j in range(w - 1)]
        u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=-1).mean(0))]
        v = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=-1).mean(1))])
        uv0 = np.stack([np.broadcast_to(u - u[-1] / 2, (m, w)), np.broadcast_to(v[:, None], (m, w))], -1).reshape(-1, 2)
        uv = island(Q.reshape(-1, 3), quads, uv0, iters) / tile
        for i in range(m - 1):
            for j in range(w - 1):
                q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                if flip:
                    q = q[::-1]
                part.faces([[b0 + a * n + cols[b] % n for a, b in q]], [[uv[a * w + b] for a, b in q]], mat, tag)


def band(part, P, W, C, closed, flip=False, step=72., rev=False):
    """Koristenauha: U kiertää kokonaisia kuvion toistoja, V nauhan yli atlaksen alarivillä."""
    m, n = P.shape[:2]
    Q = np.concatenate([P, P[:, :1]], 1) if closed else P
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=-1).mean(0))]
    u = u / u[-1] * (max(1, round(u[-1] / step * 1.5) / 1.5) if closed else u[-1] / step)
    v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]
    v = .016 + .468 * v / v[-1]
    if rev:
        v = v[::-1]
    part.grid(P, W, C, TRIM, lambda i, j: (u[j], v[i]), closed, flip, "nauha")


def build_mail(B):
    part = Part()
    sd = B.cfg["seed"]
    # Helma: sisään käännetty reuna, helma ylös vyön alle.
    n = 72
    c = np.arange(n) / n
    hem, top = B.cfg["hem"][0], B.zb - 20
    zs = [hem + 13, hem + 1, hem - 1.5, hem + 5] + list(np.linspace(hem + 34, top - 38, 6)) + [top - 14, top, top + 14]
    ins = [5.5, 5, 2.2, 0] + [0] * 9
    P = np.array([B.skirt(c, np.full(n, z), i) for z, i in zip(zs, ins)])
    ref = np.array([B.skirt(c, np.full(n, max(z, hem)), 0) for z in zs])
    t = (top - np.array(zs))[:, None]
    C = np.where(t < 4, .6, lerp(.68, 1, smooth(0, 60, t))) * np.ones((1, n))
    B.skirt(c[None], np.maximum(np.array(zs), hem)[:, None], 0)
    C = np.maximum(.6, C * (1 - .034 * np.minimum(B.valley, 11)))
    C[:3] = [[.62], [.8], [.95]]
    ring_quads(part, P, B.skirt_w(ref), C, MAIL, MAIL_TILE, list(side_cols(n)))
    # Vartalo ja hihat.
    n = 60
    c = np.arange(n) / n
    nl = neckline(B, c)
    B.mail_d = {s: B.arms[s].Lu - B.cfg.get("hiha", 42) for s in "LR"}

    def upper(out, store=None, fix=None):
        loops = torso_part(B, out, MAIL, n, nl, sd, 0., 0., (4, 3), MAIL_TILE, first=1, edge=4.0, store=store, fix=fix)
        for side in "LR":
            arm = B.arms[side]
            d1 = arm.Lu - B.cfg.get("hiha", 42)

            def rad(th, d):
                hang = 8 * smooth(.25, 0, np.minimum(np.abs(th), np.abs(1 - th))) + 5 * np.maximum(0, -np.sin(TAU * th))
                r = arm.radius(th, d) + 11
                return lerp(r.mean(), r, .55) + (6 + hang) * smooth(.35 * arm.Lu, d1, d) * B.k + 1.8 * np.sin(TAU * 3 * th + 2 * arm.sg)

            def drape(P, th, t):
                q = P.copy()
                for i in range(1, len(t) - 1):
                    w = 2.6 * np.sin(TAU * (t[i] * 1.6 + .5 * np.sin(TAU * th) + .2 * arm.sg)) * math.sin(PI * t[i])
                    q[i] += unit(P[i] - P[i].mean(0)) * w[:, None]
                return q
            sleeve_top(B, out, side, loops[side], MAIL, d1, rad, 8, MAIL_TILE, hem=(0, 3.6), extra=drape, store=store, fix=fix)
    st = {}
    upper(Part(), store=st)
    upper(part, fix=soften(st, it=60, itw=80))
    s = stretch_report(part, quiet=True)["hartia"]
    g = math.sqrt(s["p2"] * s["p97"])
    part.U = [u * g for u in part.U]
    return part


def build_tunic(B, mail):
    """Nutun aina näkyvä osa ja yläosa. Yhteinen reuna käyttää samoja pisteitä ja painoja."""
    low, up = Part(), Part()
    # Nuttu saa rengaspaidan painot lähimmästä kohdasta: kerrokset liikkuvat yhdessä eikä alempi puhkea.
    MP, MW, _ = mail.arrays()
    near = {}
    for k in ("runko", "L", "R"):                             # vartalo vartalosta, hiha saman puolen hihasta
        own = [f for f, sl, t in zip(mail.F, mail.S, mail.T) if sl == k and t != "huuli"]
        near[k] = own, tree_of(MP, own)

    def like(P, W, part_):
        MF, mt = near[part_]
        P_, W_ = P.reshape(-1, 3), W.reshape(-1, W.shape[-1]).copy()
        for i, p in enumerate(P_):
            q, _, k, d = mt.find_nearest(Vector(p))
            f = list(MF[k])
            w = 1 / np.maximum(np.linalg.norm(MP[f] - np.array(q), axis=1), 1.) ** 2
            W_[i] = lerp(W_[i], w @ MW[f] / w.sum(), float(smooth(60, 25, d)))
        return W_.reshape(W.shape)
    sd = B.cfg["seed"] + 100
    # Helma nauhoineen.
    n = 72
    c = np.arange(n) / n
    hem, top = B.cfg["hem"][1], B.zb - 20
    h = 36
    skirt = lambda z, extra=0.: B.skirt(c, np.full(n, float(z)), 10 + extra, 0, 14 * float(smooth(top, top - 110, z) * lerp(1, .6, smooth(hem + 160, hem, z))))
    wt = lambda z: B.skirt_w(B.skirt(c, np.full(n, max(float(z), hem)), 0))
    zs = [hem + h] + list(np.linspace(hem + h + 52, top - 45, 5)) + [top - 14, top, top + 14]
    P = np.array([skirt(z) for z in zs])
    t = (top - np.array(zs))[:, None]
    fold = np.array([np.linalg.norm(p[:, :2] - B.skirt(c, np.full(n, z), 10)[:, :2], axis=-1) for p, z in zip(P, zs)])
    C = lerp(.62, 1, smooth(0, 60, t)) * (1 - .022 * fold)
    ring_quads(low, P, np.array([wt(z) for z in zs]), np.clip(C, .5, 1), WOOL, WOOL_TILE, list(side_cols(n)), 40)
    zs = [hem, hem + 4, hem + h - 3, hem + h]
    P = np.array([skirt(z) for z in zs])
    fold = np.array([np.linalg.norm(p[:, :2] - B.skirt(c, np.full(n, z), 10)[:, :2], axis=-1) for p, z in zip(P, zs)])
    band(low, P[[0, 3]], np.array([wt(z) for z in zs])[[0, 3]], np.clip(1 - .02 * fold, .6, 1)[[0, 3]], True)
    P = np.array([skirt(hem + 14, 4.5), skirt(hem - 1, 3.0), skirt(hem)])
    ring_quads(low, P, np.array([wt(hem)] * 3), np.array([[.5], [.62], [.95]]), WOOL, WOOL_TILE, list(side_cols(n)), 10)

    # Kauluksen raja: yläosa päättyy rengaspaidan kaula-aukon alle, kaulus jatkaa samasta reunasta.
    n = 48
    c = np.arange(n) / n
    ring = lambda c: B.S1 - 26 * np.maximum(0, np.cos(TAU * np.asarray(c))) ** 4 * B.k + 0 * np.asarray(c)
    s_c = np.minimum(neckline(B, c), ring(c)) - 30 * B.k
    off = -7.
    rows = [s_c + (ring(c) - s_c) * f for f in (0, .5, 1)]
    P = np.array([B.bodice(c, s, sd, off, 1.) for s in rows])
    W = np.array([B.torso_w(c, s) for s in rows])
    inner = B.S(c, ring(c) - 4, off - 9)
    inner2 = B.S(c, ring(c) - 1, off - 4)
    P = np.concatenate([P, inner2[None], inner[None] - [0, 0, 10]])
    W = np.concatenate([W, W[-1:], W[-1:]])
    ring_quads(low, P, W, np.array([[1], [1], [.95], [.85], [.6]]), WOOL, WOOL_TILE, [n // 2], 30, "kaulus")

    def sleeve_rad(side):
        arm = B.arms[side]
        cuff = arm.end - 1

        def rad(th, d):
            lim = smooth(cuff - 58, cuff - 44, d)
            f = arm.folds(np.asarray(th, float), d, cuff)
            f = np.minimum(f, 3.5 + 3 * smooth(-25, 5, d - arm.Lu))
            r = arm.radius(th, d) - 1.0 + np.where(f > 0, f * (1 - lim), f * (1 - .8 * lim))
            r = r - 5 * smooth(B.mail_d[side] + 22, B.mail_d[side], d)          # rengashihan alla ohuempi
            snug = np.minimum(arm.radius(th, d) - 1, arm.skin(th, d) + 5.5)     # hihansuu myötäilee rannetta
            return lerp(r, snug, smooth(cuff - 95, cuff - 28, d))
        return arm, B.mail_d[side] - 26, cuff, rad

    def upper(out, store=None, fix=None):
        loops = torso_part(B, out, WOOL, n, s_c, sd, off, 1., (4, 1), WOOL_TILE, store=store, fix=fix, like=None if fix else like)
        ends = {}
        for side in "LR":
            arm, ds, cuff, rad = sleeve_rad(side)
            ends[side] = sleeve_top(B, out, side, loops[side], WOOL, ds, rad, 5, WOOL_TILE, store=store, fix=fix, like=None if fix else like)
        return ends
    st = {}
    upper(Part(), store=st)
    fx = soften(st, 5, 5, it=80, itw=80, lock=True)
    # Hartian yläosa kauluksen vieressä hieman irti ihosta: epäkäslihas ei puhkea iskussa.
    Q, V = fx["runko"]
    e = st["loput"] - 1
    N = unit(np.cross(np.roll(Q, -1, 1) - np.roll(Q, 1, 1), np.gradient(Q, axis=0)))
    N *= np.sign((N * (Q - np.array([0, 0, B.b["chest"][2]]))).sum(-1, keepdims=True))
    amt = np.zeros(Q.shape[:2])
    for i, x in ((e - 1, 1.), (e - 2, 1.), (e - 3, .6), (e - 4, .3)):
        if i >= st["reika"][1]:
            amt[i] = x * 13 * np.sin(TAU * c) ** 2
    Q = Q + N * amt[..., None]
    fx["runko"] = Q, V
    for q in "LR":                                            # hihan ensimmäinen rengas on sama reuna
        fx[q][0][0] = [Q[i, j] for i, j in st["polku" + q]]
    ends = upper(up, fix=fx)
    collar_band(B, low, sd, off, ring, up)
    for side in "LR":
        arm, ds, cuff, rad = sleeve_rad(side)
        Pt, Wt = ends[side]
        n = Pt.shape[1]
        th = np.arange(n) / n
        # Alahiha: sama rengas, sitten taiteet kyynärpään ja ranteen kohdalla.
        hb = 33 * min(1, B.k)
        d = np.r_[ds, np.linspace(ds, cuff - hb, 13)[1:]]
        P = np.array([arm.point(th, x, rad(th, x)) for x in d])
        P[0], W0 = Pt[-1], Wt[-1]
        W = np.array([arm.weights(np.full(n, x)) for x in d])
        W[0], W[1] = W0, lerp(W0, W[1], .6)
        r = np.array([rad(th, x) for x in d])
        cav = np.clip(1 + .028 * (r - np.array([arm.radius(th, x) for x in d])), .72, 1)
        fl = side == "L"
        ring_quads(low, P, W, cav, WOOL, WOOL_TILE, [0], 30, "hiha", flip=fl)
        dd = [cuff - hb, cuff - hb * .5, cuff]
        P = np.array([arm.point(th, x, rad(th, x) + e) for x, e in zip(dd, (0, .6, .8))])
        W = np.array([arm.weights(np.full(n, x)) for x in dd])
        P[0] = arm.point(th, dd[0], rad(th, dd[0]))
        band(low, P[[0, 2]], W[[0, 2]], np.ones((2, n)), True, flip=fl, rev=True)
        q = np.array([P[-1], arm.point(th, cuff + 1.5, rad(th, cuff) - 1.2), arm.point(th, cuff, rad(th, cuff) - 3.2),
                      arm.point(th, cuff - 16, rad(th, cuff - 16) - 4)])
        ring_quads(low, q, np.repeat(W[-1:], 4, 0), np.array([[1], [.8], [.6], [.45]]), WOOL, WOOL_TILE, [0], 5, "hiha", flip=fl)
    return low, up


def collar_band(B, part, sd, off, ring, up):
    """V-halkion ja kaula-aukon kirjailtu nauha yhtenä juovana alhaalta vasemmalta kaulan ympäri oikealle."""
    cc, ss = np.arange(240) / 240, np.linspace(.4 * B.S1, B.S1, 120)
    G = np.array([B.bodice(cc, np.full(240, s), sd, off, 1.) for s in ss])
    Np = Body.normals(G)
    V = [Vector(p) for p in G.reshape(-1, 3)]
    F = [(i * 240 + j, i * 240 + (j + 1) % 240, (i + 1) * 240 + (j + 1) % 240, (i + 1) * 240 + j) for i in range(119) for j in range(240)]
    tree = BVHTree.FromPolygons(V, F)
    w = 29.
    # Kaula-aukon reuna puolikkaana: c = .5 (niska) .. lähellä nollaa, sitten halkio alas.
    cr = np.r_[np.linspace(.5, .16, 12), .125, .09, .06]
    neck = B.S(cr, ring(cr), off)
    zt = neck[-1, 2]
    zs = np.linspace(zt - 14, B.slit, 6)
    yv = [np.interp(z, G[:, 0, 2], G[:, 0, 1]) for z in zs]
    slit = np.stack([np.interp(zs, [B.slit, zt], [1.6, max(6., neck[-1, 0] * .75)]), yv, zs], -1)
    path = np.concatenate([neck, slit])
    path = np.concatenate([path[::-1], path[1:] * [-1, 1, 1]])     # alhaalta +x ylös, niskan kautta -x alas
    tan = unit(np.gradient(path, axis=0))
    rows = []
    for k, f in enumerate((0, .5, 1)):
        r = []
        for p, t in zip(path, tan):
            loc, nor, idx, _ = tree.find_nearest(Vector(p))
            nn = Np.reshape(-1, 3)[F[idx][0]]
            o = unit(np.cross(nn, t))
            if o[2] > 0 and abs(p[0]) > 30 or (abs(p[0]) <= 30 and p[1] < 0 and o[0] * p[0] < 0):
                o = -o
            loc, nor, idx, _ = tree.find_nearest(Vector(p + o * w * f))
            r.append(np.array(loc) + Np.reshape(-1, 3)[F[idx][0]] * (2.0 if k < 2 else .8))
        rows.append(r)
    P = np.array(rows)
    # Nosta nauha valmiin nutun pinnan päälle: harva verkko oikaisee kaaren kohdalla eri tavalla kuin tarkka pinta.
    cloth = [tree_of(q.arrays()[0], q.F) for q in (part, up)]
    for ij in np.ndindex(P.shape[:2]):
        nn = Np.reshape(-1, 3)[F[tree.find_nearest(Vector(P[ij]))[2]][0]]
        hits = [25 - h[3] for h in (t.ray_cast(Vector(P[ij] + nn * 25), Vector(-nn), 45) for t in cloth) if h[0]]
        if hits:
            P[ij] += nn * max(0, max(hits) + (2.2 if ij[0] < 2 else 1.2))
    P[:, 0, 2] = P[0, 0, 2]
    P[:, -1, 2] = P[0, -1, 2]
    zc = P[0]
    s = B.s_at(np.clip(P[..., 2], 0, B.z_s[-1]))
    q = P[..., 0] / np.maximum(np.hypot(P[..., 0], P[..., 1] + 5), 1)
    c = np.arctan2(P[..., 0], -(P[..., 1] + 5)) / TAU
    # Painot pinnan lähimmästä kohdasta.
    W = np.zeros(P.shape[:2] + (len(BONES),))
    for ij in np.ndindex(P.shape[:2]):
        i = tree.find_nearest(Vector(P[ij]))[2]
        a, b = divmod(F[i][0], 240)
        W[ij] = B.torso_w(np.array(cc[b]), np.array(ss[a]))
    flip = np.cross(P[0, 1] - P[0, 0], P[1, 0] - P[0, 0]) @ np.array([0, -1, 0]) < 0
    band(part, P, W, 1., False, flip=bool(flip), step=58.)
    # Sisäreunan huuli, jotta nauha ei leiju.
    lip = np.stack([P[0], P[0] - np.array([0, 0, 0]) + 0], 0)
    lip[1] = [np.array(tree.find_nearest(Vector(p))[0]) for p in P[0]]
    part.grid(lip, np.stack([W[0], W[0]]), .8, WOOL, lambda i, j: (j * .05, i * .02), False, not bool(flip), "nauha")


def build_legs(B):
    part = Part()
    knee, foot, hip = B.b["shin_L"], B.b["foot_L"], B.b["thigh_L"]
    ob = B.base
    names = [m.name for m in ob.data.materials]
    F = [tuple(p.vertices) for p in ob.data.polygons if names[p.material_index].startswith("C_Jersey")]
    tree = BVHTree.FromPolygons([v.co * 1000 for v in ob.data.vertices], F)
    zk = knee[2]
    kr = {"pohja": 1.0, "tanakka": 1.13, "hoikka": .88}[B.h]
    n = 14
    for side, sg in (("L", 1), ("R", -1)):
        K, A, H = B.b["shin_" + side], B.b["foot_" + side], B.b["thigh_" + side]
        axis = lambda z: K + (H - K) * ((z - K[2]) / (H[2] - K[2])) if z > K[2] else A + (K - A) * ((z - A[2]) / (K[2] - A[2]))
        zz = np.linspace(96, zk - 78, 16)
        R = np.zeros((16, n))
        th = np.arange(n) / n
        dirs = np.stack([np.sin(TAU * th) * sg, np.cos(TAU * th), 0 * th], -1)        # 0 takana: sauma sinne
        for i, z in enumerate(zz):
            for j in range(n):
                o = Vector(axis(z))
                h = tree.ray_cast(o + Vector(dirs[j]) * 130, -Vector(dirs[j]), 130)
                R[i, j] = 130 - h[3] if h[0] else np.nan
        for j in range(n):
            m = np.isfinite(R[:, j])
            R[:, j] = np.interp(zz, zz[m], R[m, j])
        R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
        rad = lambda z: np.array([np.interp(z, zz, R[:, j]) for j in range(n)])
        # Säärikääre on yksi kierukka: rivin loppu jatkuu seuraavan kierroksen alkuna, joten sauma ei näy.
        z0, z1 = 88, zk - 40
        turns = 8
        lev = [(i + t, o, k) for i in range(-1, turns) for t, o, k in ((0, -.2, .74), (.13, 2.0, 1), (.62, 1.2, .97))] + [(turns, 0, .8)]
        th3 = np.arange(n + 1) / n
        P, C, V = [], [], []
        for h, o, sh in lev:
            a = TAU * th3
            x = np.clip(h + th3 + .10 * np.sin(a + 1.7 * h) * np.sin(PI * th3), 0, turns)
            z = z0 + (z1 - z0) * x / turns + 4 * np.sin(a + sg) * np.minimum(1, np.minimum(x, turns - x))
            r = np.array([np.interp(zi, zz, R[:, q % n]) for q, zi in enumerate(z)]) + 2.8 + o
            d3 = np.concatenate([dirs, dirs[:1]])
            P.append(np.array([axis(zi) for zi in z]) + d3 * r[:, None])
            C.append(sh * (.72 + .28 * smooth(0, 1, turns - x)) * np.ones(n + 1))
            V.append(x)
        P, V = np.array(P), np.array(V)
        t = smooth(zk - 55, zk + 55, P[..., 2])[..., None]
        ft = smooth(112, 86, P[..., 2])[..., None] * .35
        W = t * bone(**{"thigh_" + side: 1}) + (1 - t) * ((1 - ft) * bone(**{"shin_" + side: 1}) + ft * bone(**{"foot_" + side: 1}))
        m_, w_ = P.shape[:2]
        flat = lambda i, j: np.ptp(P[i:i + 2, j:j + 2, 2]) < 1.5
        part.grid(P, W, np.array(C), WRAPS, lambda i, j: (j / n * 3, V[i, j] * (z1 - z0) / turns / 150), False, sg > 0, "kaare", skip=flat)
        # Housut: pussi polven alla kääreen päällä, helman alla kapea.
        m = 20
        th2 = np.arange(m) / m
        a = TAU * th2
        d2 = np.stack([np.sin(a) * sg, np.cos(a), 0 * a], -1)
        shp = [(-46, 64, .55), (-58, 74, .62), (-60, 83, .8), (-48, 93, 1), (-20, 101, 1), (12, 103, 1), (42, 98, 1), (72, 89, 1),
               (105, 82, .95), (160, 75, .9), (235, 69, .8), (hip[2] - zk - 95, 62, .7)]
        P, C, zz2 = [], [], []
        for dz, r, sh in shp:
            z = zk + dz * (kr if dz < 0 else 1)
            ph = a + .16 * np.sin(dz * .03 + sg)
            g = smooth(-62, -35, dz) * smooth(150, 40, dz)
            fold = (5.8 * np.sin(6 * ph + .9 * np.sin(2 * a) + sg) + 3.0 * np.sin(8 * ph + 1.3 + .02 * dz)) * lerp(.35, 1, g)
            rr = r * kr + fold
            c0 = axis(z) + np.array([sg * 3, 6 * smooth(60, -40, dz), 0])
            zi = z + (6 * np.sin(2 * a + sg) + 4 * np.sin(3 * a + 1)) * (smooth(-70, -20, dz) * .6 + .4) * (dz < 100)
            p = c0 + d2 * rr[:, None]
            p[:, 2] = zi
            P.append(p)
            C.append(np.clip(sh * (1 + .02 * np.minimum(fold - 1, 0)), .45, 1))
            zz2.append(z)
        P = np.array(P)
        t = smooth(zk - 65, zk + 65, P[..., 2])[..., None]
        W = t * bone(**{"thigh_" + side: 1}) + (1 - t) * bone(**{"shin_" + side: 1})
        v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]
        part.grid(P, W, np.array(C), TROUSERS, lambda i, j: (j / m * 3, v[i] / 205), True, sg > 0, "housut")
    return part


def build_belt(B):
    part = Part()
    w0 = bone(hips=1)
    zb = B.zb

    def strap(cs, sec, closed, z=0, shade=None):
        P = np.array([[*B.belt(np.array(cs), r)[0].T, np.full(len(cs), zb + h + z)] for r, h in sec]).transpose(0, 2, 1)
        q = np.concatenate([P, P[:, :1]], 1) if closed else P
        u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q[len(sec) // 2], axis=0), axis=-1))] / 160
        if closed:
            u *= round(u[-1]) / u[-1]
        v = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(sec), axis=0).T))] / 90
        part.grid(P, w0, np.array(shade or [.7] + [1.] * (len(sec) - 3) + [.6, .5])[:, None], LEATHER, lambda i, j: (u[j], v[i]), closed, False, "vyo")
        return P
    n = 40
    strap(np.arange(n) / n, [(-2.5, -19), (2.5, -20), (5, -18), (5, 3), (5, 18), (2.5, 20), (-2.5, 19)], True, shade=[.7, .9, 1, .95, .5, .45, .45])
    # Toinen kerros: remmin pää solkesta vasemmalle, hieman vinossa.
    cs = np.linspace(-.004, .118, 8)
    strap(cs, [(4, -17.5), (7.5, -17.5), (8.5, -16), (8.5, 16), (7.5, 17.5), (4, 17.5)], False, 0)

    def frame(c, off, dz=0):
        p, nn = B.belt(np.array([c]), off)
        nn = np.array([*nn[0], 0])
        return np.array([*p[0], zb + dz]), nn, np.cross([0, 0, 1.], nn)

    def tube(center, nn, tt, R, r, m, k, sq=1.0):
        a, b = np.arange(m) / m * TAU, np.arange(k) / k * TAU
        up = np.array([0, 0, 1.])
        d = np.cos(a)[:, None] * tt + np.sin(a)[:, None] * up
        P = np.array([[center + d[i] * (R + r * math.cos(x)) + nn * r * sq * math.sin(x) for i in range(m)] for x in b])
        P = np.concatenate([P, P[:1]])
        part.grid(P, w0, 1., BRONZE, lambda i, j: (j / m * 1.6, i / k * .2), True, False, "solki")
    p, nn, tt = frame(-.012, 11.5, -2.5)
    tube(p, nn, tt, 16.5, 3.0, 16, 5, .9)

    def box(p0, p1, side, nn, w, h, mat, W=w0, taper=1.0, seg=1, uvs=.02):
        q = []
        for f in np.linspace(0, 1, seg + 1):
            c = lerp(p0, p1, f)
            ww = w * lerp(1, taper, f)
            q.append([c - side * ww + 0 * nn, c - side * ww + nn * h, c + side * ww + nn * h, c + side * ww])
        P = np.array(q)
        part.grid(P, np.broadcast_to(W, P.shape[:2] + (len(BONES),)) if np.ndim(W) == 1 else W, 1., mat,
                  lambda i, j: (j * .12, i * .3), True, True, "osa")
    # Kieli soljen poikki.
    box(p + tt * -16 + nn * 1, p + tt * 17 + nn * 3.0, np.array([0, 0, 1.]), nn, 2.6, 3.4, BRONZE)

    # Roikkuvat päät seuraavat helman pintaa ja painoja.
    def tail(c0, c1, length, width, tip, out):
        z = np.r_[zb + 15, zb - 16, np.linspace(zb - 40, zb - length, 7)]
        c = np.r_[c0, c0, np.linspace(lerp(c0, c1, .15), c1, 7)]
        P, W, C = [], [], []
        for i, (ci, zi) in enumerate(zip(c, z)):
            if i < 2:
                q, m_ = B.belt(np.array([ci]), 10.5 + out)
                q, m_ = np.array([*q[0], zi]), np.array([*m_[0], 0])
                wi = w0
            else:
                near = [B.skirt(np.array([ci + e]), np.array([zi]), 0)[0] for e in (-.02, -.01, 0, .01, .02)]
                m_ = B.belt(np.array([ci]))[1][0]
                m_ = np.array([*m_, 0])
                far = max(x @ m_ for x in near)
                q = near[2] + m_ * (far - near[2] @ m_ + 4.5 + out + (4 if i == 2 else 0))
                q[2] = zi
                wi = B.skirt_w(near[2])
            s = np.cross([0, 0, 1.], m_)
            P.append([q - s * width, q - s * (width - 1) + m_ * 3, q + s * (width - 1) + m_ * 3, q + s * width])
            W.append([wi] * 4)
            C.append([.75, 1, 1, .75])
        P, W = np.array(P), np.array(W)
        v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, 0], axis=0), axis=-1))] / 160
        part.grid(P, W, np.array(C), LEATHER, lambda i, j: (v[i], .1 + j * .09), True, True, "paa")
        # Pronssihela kärjessä.
        a, b = P[-1], P[-2]
        dn = unit((a - b).mean(0))
        mid = a.mean(0)
        f = lambda k, g, e: mid + (a - mid) * [k, k, k] + dn * g
        Q = np.array([mid + (a - mid) * 1.22 - dn * (tip - 14), mid + (a - mid) * 1.22 + dn * 6, mid + (a - mid) * .55 + dn * 15,
                      mid + (a - mid) * .05 + dn * 16])
        part.grid(Q, np.repeat(W[-1:], 4, 0), 1., BRONZE, lambda i, j: (i * .15, j * .1), True, True, "hela")
    tail(.024, .034, 215 * B.k, 8.5, 36, 0)
    tail(.050, .078, 165 * B.k, 7.0, 30, 0)
    return part


# ---------- objektit ----------
def welded_normals(parts):
    """Yhteiset normaalit samassa pisteessä oleville vertekseille, myös osien välillä (nuttu ja yläosa)."""
    acc = {}
    data = []
    for part in parts:
        P, _, _ = part.arrays()
        N = np.zeros_like(P)
        key = [tuple(x) for x in np.round(P, 2)]
        data.append((P, key))
        for f, tag in zip(part.F, part.T):
            q = P[list(f)]
            n = np.cross(q[2] - q[0], q[-1] - q[1]) if len(f) == 4 else np.cross(q[1] - q[0], q[2] - q[0])
            for i in f:
                acc.setdefault(key[i], np.zeros(3))
                acc[key[i]] += n
    return [unit(np.array([acc.get(k, np.array([0, 0, 1.])) for k in key])) for _, key in data]


def to_object(part, name, rig, mats, N):
    P, W, C = part.arrays()
    W = np.where(W < .004, 0, W)
    order = np.argsort(-W, 1)
    np.put_along_axis(W, order[:, 4:], 0, 1)
    W /= W.sum(1, keepdims=True)
    part.finalW = W
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p * .001) for p in P], [], part.F)
    used = [m for m in mats if m in part.M]
    for m in used:
        me.materials.append(mats[m])
    me.polygons.foreach_set("material_index", [used.index(m) for m in part.M])
    uv = me.uv_layers.new(name="UVMap")
    uv.data.foreach_set("uv", np.concatenate([np.asarray(u).reshape(-1) for u in part.U]).astype(np.float32))
    col = me.color_attributes.new("Color", "BYTE_COLOR", "POINT")
    lin = np.repeat(np.clip(C, .5 if "mail" not in name else .6, 1)[:, None], 3, 1)
    col.data.foreach_set("color", np.concatenate([lin, np.ones((len(P), 1))], 1).astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    assert len(me.polygons) == len(part.F), name
    me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for b, bn in enumerate(BONES):
        g = ob.vertex_groups.new(name=bn)
        for i in np.nonzero(W[:, b])[0]:
            g.add([int(i)], float(W[i, b]), "REPLACE")
    ob.parent = rig
    ob.matrix_parent_inverse = rig.matrix_world.inverted()
    ob.modifiers.new("Armature", "ARMATURE").object = rig
    return ob


# ---------- mittaukset ----------
def pose(P, W, M):
    H = np.concatenate([P * .001, np.ones((len(P), 1))], 1)
    return np.einsum("nb,bij,nj->ni", W, M, H)[:, :3] * 1000


def tree_of(P, F):
    return BVHTree.FromPolygons([Vector(p) for p in P], F)


def outside(P, F, outerP, outerF, depth=110):
    """Sisemmän kerroksen neliöt ulkokuoren ulkopuolella: säde ulos ei osu kuoreen, säde sisään osuu ennen depth-matkaa."""
    t, own = tree_of(outerP, outerF), tree_of(P, F)
    out = np.zeros(len(F))
    for i, f in enumerate(F):
        q = P[list(f)]
        n = np.cross(q[2] - q[0], q[3] - q[1])
        L = np.linalg.norm(n)
        if L < 1:
            continue
        n = Vector(n / L)
        c = Vector(q.mean(0))
        if abs(n.z) > .9 or t.ray_cast(c, n, 400)[0]:        # pystysäde lahkeen suulta ei mittaa helman läpäisyä
            continue
        h = t.ray_cast(c, -n, depth)
        if h[0] and h[1].dot(n) > .1:                         # saman puolen kangas, ei takahelma jalan takana
            g = own.ray_cast(c - n * .5, -n, depth)
            if not g[0] or g[3] > h[3]:                       # säde ei ole kulkenut jo koko raajan läpi
                out[i] = h[3]
    if "loki" in ARGS and out.max() > 10:
        for i in np.argsort(-out)[:4]:
            q = P[list(F[i])]
            print('  ulkona', depth, q.mean(0).round(), unit(np.cross(q[2] - q[0], q[3] - q[1])).round(2), round(out[i], 1), 'hem', outerP[:, 2].min().round())
    return out


def outside_arm(Pin, axis, outerP, outerF, seg=None):
    """seg = kunkin pisteen oma luu (0 olkavarsi, 1 kyynärvarsi), ettei koukistettu käsi mittaa väärää hihaa."""
    t = tree_of(outerP, outerF)
    out = np.zeros(len(Pin))
    for i, p in enumerate(Pin):
        best = None
        for k, (a, b) in enumerate(zip(axis, axis[1:])):
            if seg is not None and seg[i] != k:
                continue
            u = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            q = a + (b - a) * u
            d = np.linalg.norm(p - q)
            if best is None or d < best[0]:
                best = (d, q)
        d, q = best
        if d < 1:
            continue
        v = Vector((p - q) / d)
        h = t.ray_cast(Vector(q), v, d)
        if h[0]:
            out[i] = d - h[3]
    if "loki" in ARGS and out.max() > 3:
        for i in np.argsort(-out)[:5]:
            print("  kasi", Pin[i].round(), out[i].round(1), "akseli", (((Pin[i] - axis[0]) @ (axis[1] - axis[0])) / np.linalg.norm(axis[1] - axis[0])).round(), "/", np.linalg.norm(axis[1] - axis[0]).round())
    return out


def centers(P, F):
    return np.array([P[list(f)].mean(0) for f in F])


def pick(part, tags=None, mats=None, tris=True):
    return [f for f, t, m in zip(part.F, part.T, part.M) if (not tags or t in tags) and (not mats or m in mats)]


CORE = ("rest", "guard", "block", "keihas_guard", "keihas_block")


def hem_fold(B, part, W, names=None):
    """Helman vierekkäisten neliöiden jyrkin taite asteina kävely- ja juoksuasennoissa, lepoasennon taite vähennettynä pois jätetystä reunasta."""
    P0 = part.arrays()[0]
    F = [f for f, t in zip(part.F, part.T) if t in ("helma", "nauha") and P0[list(f), 2].max() < B.zb - 25
         and abs(P0[list(f), 0]).max() < 400 and P0[list(f), 2].min() > B.b["shin_L"][2] - 200]
    out = lambda q: np.cross(q[2] - q[0], q[3] - q[1]) @ ((q.mean(0) - [0, -5, 0]) * [1, 1, 0]) > 0
    F = [f for f in F if np.ptp(P0[list(f), 2]) > 20 and out(P0[list(f)])]
    key = {}
    k_ = [tuple(x) for x in np.round(P0, 1)]
    for i, f in enumerate(F):
        for a, b in zip(f, tuple(f[1:]) + (f[0],)):
            key.setdefault(frozenset((k_[a], k_[b])), []).append(i)
    pr = np.array([v for v in key.values() if len(v) == 2])
    F = np.array(F)
    res = {}
    for n in names or [n for n in B.poses if "kavely" in n or "juoksu" in n]:
        q = pose(P0, W, B.poses[n])[F]
        N = unit(np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]))
        res[n] = float(np.degrees(np.arccos(np.clip((N[pr[:, 0]] * N[pr[:, 1]]).sum(-1), -1, 1))).max())
    return res


def seam_gap(B, group, names):
    """Suurin rako (mm) lepoasennossa samassa kohdassa olevien verteksien välillä; group = samaan pintaan kuuluvat osat."""
    P = np.concatenate([p.arrays()[0] for p in group])
    W = np.concatenate([p.finalW for p in group])
    _, inv = np.unique(np.round(P, 1), axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    worst = (0, "", None)
    for n in names:
        Q = pose(P, W, B.poses[n])
        lo, hi = np.full((inv.max() + 1, 3), 9e9), np.full((inv.max() + 1, 3), -9e9)
        np.minimum.at(lo, inv, Q), np.maximum.at(hi, inv, Q)
        g = np.linalg.norm(hi - lo, axis=1)
        k = int(g.argmax())
        if g[k] > worst[0]:
            worst = (round(float(g[k]), 2), n, [round(float(x)) for x in P[inv == k][0]])
    return worst


HOLE_POSES = ("guard", "block", "strike", "heavyWindup", "keihas_guard", "keihas_thrustStrike")


def holes(B, parts, mail, res=110):
    """Kainalon aukot kameran silmin: säteet kuudesta suunnasta, ja kankaan keskelle suljetut läiskät, joissa näkyy
    kankaan nurja puoli, iho tai alempi kerros. Palauttaa suurimman läiskän (mm2) asennoittain ja sen, mitä siinä näkyy."""
    me = B.base.data
    names = [m.name for m in me.materials]
    skin = [tuple(q.vertices) for q in me.polygons if not names[q.material_index].startswith(("C_Mail", "C_Wool", "C_Jersey", "C_Trim", "C_Leather", "C_Metal"))]
    layers = [("paita", parts["mail"]), ("nuttu", parts["tunic"])] if mail else [("nuttu", parts["tunic"]), ("yla", parts["tunic_yla"])]
    out = {}
    for name in HOLE_POSES:
        M = B.poses[name]
        P, F, K = [pose(B.baseP, B.baseW, M)], list(skin), ["iho"] * len(skin)
        n0 = len(P[0])
        for k, p in layers:
            P.append(pose(p.arrays()[0], p.finalW, M))
            F += [tuple(i + n0 for i in f) for f in p.F]
            K += [k] * len(p.F)
            n0 += len(P[-1])
        P = np.concatenate(P)
        t = tree_of(P, F)
        ok = {"paita"} if mail else {"nuttu", "yla"}
        best = (0, "")
        for s, sg in (("L", 1), ("R", -1)):
            c = B.arms[s].A + np.array([-sg * 25, 0, -95 * B.k])            # kainalon seutu seuraa vartaloa
            c = pose(c[None], bone(chest=.6, **{"upper_arm_" + s: .4})[None], M)[0]
            for v in ((sg * .5, -1, .15), (sg, .1, .3), (sg * .6, 1, .1), (sg, -.5, -.2), (sg, .5, 0), (sg * .2, -1, 0)):
                v = unit(np.array(v, float))
                e1 = unit(np.cross([0, 0, 1], v))
                e2 = np.cross(v, e1)
                st = 260 / res
                G = np.zeros((res, res), int)
                W_ = {}
                for i in range(res):
                    for j in range(res):
                        o = c + v * 700 + e1 * (i - res / 2) * st + e2 * (j - res / 2) * st
                        q, nn, k, _ = t.ray_cast(Vector(o), Vector(-v))
                        if q is None:
                            G[i, j] = 0
                        elif K[k] in ok and nn.dot(Vector(v)) > 0:
                            G[i, j] = 1
                        else:
                            G[i, j], W_[i, j] = 2, K[k] + ("" if nn.dot(Vector(v)) > 0 else " nurja")
                seen = G != 2
                for a in zip(*np.nonzero(G == 2)):
                    if seen[a]:
                        continue
                    stack, comp, closed = [a], [], True
                    seen[a] = True
                    while stack:
                        x = stack.pop()
                        comp.append(x)
                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            y = x[0] + dx, x[1] + dy
                            if not (0 <= y[0] < res and 0 <= y[1] < res) or G[y] == 0:
                                closed = False
                            elif not seen[y]:
                                seen[y] = True
                                stack.append(y)
                    ar = len(comp) * st * st
                    if closed and ar > best[0]:
                        w = [W_[x] for x in comp]
                        q = t.ray_cast(Vector(c + v * 700 + e1 * (comp[0][0] - res / 2) * st + e2 * (comp[0][1] - res / 2) * st), Vector(-v))[2]
                        best = (round(ar), f"{s} {max(set(w), key=w.count)}", [round(float(x), 1) for x in v])
        out[name] = best
    return out


def limit_of(name):
    return 3 if name in CORE or name.startswith(("kavely", "taistelukavely")) else 10


def collisions(B, parts, poses, names=None, quick=False):
    """{asento: {pari: (pahin mm, yli rajan olevien pisteiden osuus)}}"""
    mail, tun, yla, legs, belt = [parts.get(k) for k in ("mail", "tunic", "tunic_yla", "legs", "belt")]
    A = {k: (p.arrays()[0], p.finalW if hasattr(p, "finalW") else p.arrays()[1]) for k, p in parts.items() if p}
    F = dict(mh=pick(mail, ["helma"]), th=pick(tun, ["helma", "nauha"], None), tr=pick(legs, ["housut"]))
    P0 = A["tunic"][0]
    zc = B.cfg["hem"][1] + 60
    F["th"] = [f for f in pick(tun, ["helma", "nauha"]) if P0[list(f), 2].max() < B.zb + 5 and np.abs(P0[list(f), 0]).max() < 330 * B.cfg["sx"]
               and P0[list(f), 2].min() < B.zb]
    for k, o in (("mh", mail), ("th", tun)):                  # vain ulospäin katsova kangas, ei käännettyä vuorta
        q = o.arrays()[0]
        F[k] = [f for f in F[k] if np.cross(q[f[2]] - q[f[0]], q[f[3]] - q[f[1]]) @ ((q[list(f)].mean(0) - [0, -5, 0]) * [1, 1, 0]) > 0]
    res = {}
    for name in names or poses:
        M = poses[name]
        Q = {k: pose(p, w, M) for k, (p, w) in A.items()}
        lim = limit_of(name)
        r = {}

        def note(key, d):
            r[key] = (round(float(d.max()), 1) if len(d) else 0., round(float((d > lim).mean()) * 100, 2) if len(d) else 0.)
        note("housut>nuttu", outside(Q["legs"], F["tr"], Q["tunic"], F["th"]))
        note("housut>paita", outside(Q["legs"], F["tr"], Q["mail"], F["mh"]))
        note("nuttu>paita", outside(Q["tunic"], F["th"], Q["mail"], F["mh"], 40))
        if not quick:
            fs = pick(tun, ["hiha"])
            for s in "LR":
                sg = 1 if s == "L" else -1
                arm = B.arms[s]                               # vain rengashihan alle lepoasennossa kuuluva osa
                sl = [f for f in fs if A["tunic"][0][f[0], 0] * sg > 0 and (A["tunic"][0][list(f)].mean(0) - arm.A) @ arm.u < B.mail_d[s]]
                ms = [f for f in pick(mail, ["hiha", "hartia"]) if A["mail"][0][list(f), 0].mean() * sg > B.b["upper_arm_L"][0]]
                ax = [pose(B.b[n + "_" + s][None], bone(**{b + "_" + s: 1})[None], M)[0] for n, b in
                      (("upper_arm", "upper_arm"), ("forearm", "forearm"), ("hand", "forearm"))]
                note("hiha>rengashiha " + s, outside_arm(centers(Q["tunic"], sl), ax[:2], Q["mail"], ms))
                sk = B.skin_arm[s]
                allsl = [f for f in fs + pick(tun, ["nauha"]) if A["tunic"][0][f[0], 0] * sg > B.b["upper_arm_L"][0]]
                note("iho>hiha " + s, outside_arm(pose(*sk, M), ax, Q["tunic"], allsl, ((sk[0] - arm.B) @ arm.f > 0).astype(int)))
            # Paita vyön läpi: vyön korkeudella oleva paidan osa, joka kuuluu vyön alle.
            m0 = A["mail"][0]
            fm = [f for f in mail.F if (np.abs(m0[list(f), 2] - B.zb) < 21).all()]
            r_in = np.array([p @ np.array([1, 1, 0]) for p in m0[:1]])
            cc = centers(m0, fm)
            keep = [i for i, p in enumerate(cc) if belt_gap(B, p) < 4]
            d = outside(Q["mail"], [fm[i] for i in keep], Q["belt"], pick(belt, ["vyo"]), 30)
            note("paita>vyo", d)
            if B.plain is not None:
                pp, pw, pf = B.plain
                note("paita>viitta", cape_poke(Q["mail"], mail, pose(pp, pw, M), pf))
        res[name] = r
    return res


def belt_gap(B, p):
    c = np.linspace(0, 1, 200, endpoint=False)
    q, n = B.belt(c)
    i = np.argmin(((q - p[:2]) ** 2).sum(1))
    return (p[:2] - q[i]) @ n[i]


def cape_poke(mailP, mail, capeP, capeF):
    """Viitan takana oleva paidan piste, joka on viitan ulkopuolella: säde pisteestä sisään osuu viittaan alle 40 mm:ssä."""
    t = tree_of(capeP, capeF)
    F = [f for f, g in zip(mail.F, mail.T) if g in ("runko", "hartia")]
    out = []
    for f in F:
        q = mailP[list(f)]
        n = np.cross(q[2] - q[0], q[3] - q[1])
        L = np.linalg.norm(n)
        if L < 1:
            continue
        n = Vector(n / L)
        c = Vector(q.mean(0))
        h = t.ray_cast(c, -n, 30)
        g = t.ray_cast(c, n, 200)
        out.append(h[3] if h[0] and not g[0] else 0)
    if "loki" in ARGS:
        for i in np.argsort(-np.array(out))[:12]:
            c = Vector(mailP[list(F[i])].mean(0))
            print([round(t.ray_cast(c, Vector(v).normalized(), 200)[3] or 0) for v in ((0, 0, 1), (.3, 0, 1), (-.3, 0, 1), (0, -.4, 1), (0, .4, 1))], '  viitta', mailP[list(F[i])].mean(0).round(), round(out[i], 1))
    return np.array(out)


def facing(part, tag=None):
    """Materiaaleittain [ulos, sisään] katsovien vapaiden neliöiden määrät."""
    P = part.arrays()[0]
    t = tree_of(P, part.F)
    r = {}
    for f, m, g in list(zip(part.F, part.M, part.T))[::1 if tag else 2]:
        if tag and g != tag:
            continue
        q = P[list(f)]
        n = Vector(unit(np.cross(q[2] - q[0], q[3] - q[1])))
        c = Vector(q.mean(0))
        a, b = t.ray_cast(c + n * .1, n)[0] is None, t.ray_cast(c - n * .1, -n)[0] is None
        x = r.setdefault(m, [0, 0])
        x[0] += a and not b
        x[1] += b and not a
    return r


def stretch_report(part, P=None, quiet=False):
    P0 = part.arrays()[0] if P is None else P
    out = {}
    s = quad_stretch(P0, part.F, part.U, MAIL_TILE)
    for i in np.argsort(-np.abs(np.log(s)).max(1))[:4 if "loki" in ARGS and not quiet else 0]:
        print('  UV-pahin', part.T[i], P0[list(part.F[i])].round(0).tolist(), s[i].round(2))
    for name, tags in (("kaikki", None), ("hartia", ["hartia"])):
        idx = [i for i, t in enumerate(part.T) if not tags or t in tags]
        s = quad_stretch(P0, [part.F[i] for i in idx], [part.U[i] for i in idx], MAIL_TILE)
        s = s.ravel()
        out[name] = dict(p2=round(float(np.percentile(s, 2.5)), 3), p97=round(float(np.percentile(s, 97.5)), 3),
                         min=round(float(s.min()), 3), max=round(float(s.max()), 3),
                         p95=round(float(np.percentile(s, 95)), 3))
    return out


# ---------- ajo ----------
def load():
    global BONES
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bodies = {}
    posefile = json.loads((HERE / "pohja_poses.json").read_text())
    for h, cfg in BODIES.items():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / "assets" / cfg["file"]))
        new = [o for o in bpy.data.objects if o not in before]
        get = lambda n: next(o for o in new if o.name.split(".")[0] == n)
        base = get(cfg["base"])
        rig = base.find_armature()
        BONES = [b.name for b in rig.data.bones]
        assert len(BONES) == 23
        B = Body(h, rig, (base, get(cfg["wool"]), get(cfg["mail"])), cfg)
        B.slit = B.S(np.array(0.), np.array(B.S1))[2] - 112 * B.k
        B.new = new
        B.poses = {k: np.array([np.array(v[b]).reshape(4, 4) for b in BONES]) for k, v in posefile[h].items()}
        sub = {}
        me = base.data
        names = [m.name for m in me.materials]
        gi = [BONES.index(g.name) for g in base.vertex_groups]
        VW = np.zeros((len(me.vertices), 23))
        for v in me.vertices:
            for g in v.groups:
                VW[v.index, gi[g.group]] += g.weight
        VW /= np.maximum(VW.sum(1, keepdims=True), 1e-6)
        VP = np.array([v.co for v in me.vertices]) * 1000
        B.baseP, B.baseW = VP, VW
        skin = sorted({i for p in me.polygons if names[p.material_index].startswith("C_Skin") for i in p.vertices})
        B.skin = np.array(skin)
        B.skin_arm = {}
        for s, sg in (("L", 1), ("R", -1)):
            a = B.arms[s]
            q = [i for i in skin if VP[i, 0] * sg > B.b["upper_arm_L"][0] and VP[i, 2] < B.b["upper_arm_L"][2] and
                 (VP[i] - a.B) @ a.f < a.end - a.Lu - 3]
            B.skin_arm[s] = (VP[q], VW[q])
        pf = [tuple(p.vertices) for p in me.polygons if names[p.material_index].startswith("C_Plain")]
        B.plain = (VP, VW, pf) if pf else None
        bodies[h] = B
    return bodies


def build(bodies, mats):
    keep, all_parts = [], {}
    for h, B in bodies.items():
        parts = dict(mail=build_mail(B))
        parts["tunic"], parts["tunic_yla"] = build_tunic(B, parts["mail"])
        parts["legs"], parts["belt"] = build_legs(B), build_belt(B)
        nm = welded_normals([parts["mail"]]) + welded_normals([parts["tunic"], parts["tunic_yla"]])
        nm += welded_normals([parts["legs"]]) + welded_normals([parts["belt"]])
        B.rig.name = B.rig.data.name = "RIG_dress_" + h
        for (k, p), N in zip(parts.items(), nm):
            p.N = N
            ob = to_object(p, f"{h}_{k}", B.rig, mats, N)
            if h == "pohja" and k == "tunic_yla":
                p.ob = ob
                bpy.data.objects.remove(ob, do_unlink=True)
                continue
            keep.append(ob)
        keep.append(B.rig)
        all_parts[h] = parts
    return keep, all_parts


def export(keep):
    for o in bpy.context.scene.objects:
        o.select_set(o in keep)
    tmp = OUT.with_name("pohja_dress.tmp.glb")
    bpy.ops.export_scene.gltf(
        filepath=str(tmp), export_format="GLB", use_selection=True, export_image_format="WEBP", export_image_quality=88,
        export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_apply=False,
        export_skins=True, export_animations=False, export_morph=False, export_yup=True, export_cameras=False, export_lights=False)
    size = tmp.stat().st_size
    if "koe" in ARGS:                                      # koeajo ei koske pelin tiedostoon
        tmp.unlink()
    else:
        os.replace(tmp, OUT)
    return size


def main():
    mats, tex = build_materials_after_load = None, None
    bodies = load()
    mats, tex = build_materials()
    keep, parts = build(bodies, mats)
    size = export(keep)
    fail, report = [], {"tekstuuri": tex, "Mt": round(size / 1e6, 2)}
    if size > 4.5e6:
        fail.append("GLB yli 4,5 Mt")
    if not .30 <= tex["lin_mean"] <= .42 or tex["lin_min"] < .06:
        fail.append(f"rengaspinnan kirkkaus {tex}")
    for h, B in bodies.items():
        r = report[h] = {"kolmiot": {k: p.tris() for k, p in parts[h].items()}}
        for k, n in r["kolmiot"].items():
            if n > LIMITS[k]:
                fail.append(f"{h}_{k}: {n} kolmiota")
        m = parts[h]["mail"]
        r["venyma_lepo"] = stretch_report(m)
        g = stretch_report(m, pose(m.arrays()[0], m.finalW, B.poses["guard"]))
        r["venyma_guard_hartia"] = g["hartia"]
        for k, q in r["venyma_lepo"].items():
            if q["p2"] < .87 or q["p97"] > 1.15 or q["min"] < .75 or q["max"] > 1.33:
                fail.append(f"{h} UV {k}: {q}")
        if g["hartia"]["p95"] > 1.35:
            fail.append(f"{h} guard-hartia {g['hartia']}")
        col = collisions(B, parts[h], B.poses, None if "nopea" not in ARGS else ["rest", "guard", "strike", "kavely2", "thrustStrike"])
        for k in ("mail", "tunic"):
            hf = hem_fold(B, parts[h][k], parts[h][k].finalW)
            n = max(hf, key=hf.get)
            r["helman_taite_" + k] = (n, round(hf[n], 1))
            if hf[n] > 60:
                fail.append(f"{h} {k} helman taite {n}: {hf[n]:.0f} astetta")
        r["sauma_mm"] = {k: seam_gap(B, g, list(B.poses)) for k, g in (("paita", [parts[h]["mail"]]), ("nuttu", [parts[h][q] for q in ("tunic", "tunic_yla") if parts[h].get(q)]))}
        r["aukot_mm2"] = {k: holes(B, parts[h], k == "paita") for k in (("paita", "nuttu") if h != "pohja" else ("paita",))}
        cc = np.linspace(0, 1, 720)
        ov, bul = B.drape(cc, B.cfg["seed"])
        Pm = m.arrays()[0]
        dv = B.dents(*[np.array(x) for x in zip(*[(np.arctan2(q[0], -q[1]) / TAU, q[2] - B.zb - 20) for q in Pm if 0 < q[2] - B.zb - 20 < 110 and abs(q[0]) < 200])], B.cfg["seed"])
        r["painuma_mm"] = (round(float(dv.min()), 1), round(float(dv.max()), 1))
        r["pussitus_mm"] = dict(alareuna=[round(float(-x), 1) for x in (ov.max(), ov.min())], ulkonema=[round(float(x - 4), 1) for x in (bul.min(), bul.max())])
        worst = {}
        for name, d in col.items():
            for pair, (mm, pc) in d.items():
                grp = "ydin" if limit_of(name) == 3 else "isku/juoksu"
                w = worst.setdefault(grp + " " + pair, (0, "", 0))
                if mm > w[0]:
                    worst[grp + " " + pair] = (mm, name, pc)
                if mm > limit_of(name):
                    fail.append(f"{h} {name} {pair}: {mm} mm ({pc} % pisteistä)")
        r["lapaisy"] = worst
        for k, p in parts[h].items():
            if "loki" in ARGS:
                print("  SUUNTA", h, k, facing(p), {t: facing(p, t) for t in ("solki", "osa", "hela", "paa")} if k == "belt" else "")
    for k, v in report.items():
        print("POHJA", k, json.dumps(v, ensure_ascii=False))
    print("RAJARIKOT", len(fail))
    for f in fail:
        print("  RAJA", f)
    if "preview" in ARGS:
        preview(bodies, parts, [a for a in ARGS if a in BODIES] or list(BODIES))
    if fail and "salli" not in ARGS:
        raise RuntimeError(f"{len(fail)} rajaa rikki")


# ---------- katselmuskuvat ----------
def preview(bodies, parts, which):
    out = CARDS / "blender"
    out.mkdir(exist_ok=True)
    sc = bpy.context.scene
    keep_new = {o for B in bodies.values() for o in B.new}
    for o in list(sc.objects):
        o.hide_render = True
    sc.render.engine = "CYCLES"
    try:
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
    except KeyError:
        pass
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.exposure = .1
    world = bpy.data.worlds.new("Sky")
    sc.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    # Yksinkertainen metsäaukion taivas: vaalea yläosa, tumma horisontin alapuoli, jotta metalli saa heijastettavaa.
    tc, sep, ramp = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeSeparateXYZ"), nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    mp = nt.nodes.new("ShaderNodeMapRange")
    mp.inputs[1].default_value, mp.inputs[2].default_value = -1, 1
    nt.links.new(sep.outputs[2], mp.inputs[0])
    nt.links.new(mp.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = .40, (.13, .11, .08, 1)
    e[1].position, e[1].color = .85, (.62, .74, .92, 1)
    x = e.new(.52)
    x.color = (.20, .23, .18, 1)
    x = e.new(.66)
    x.color = (.75, .80, .84, 1)
    nt.links.new(ramp.outputs[0], bg.inputs[0])
    bpy.ops.object.light_add(type="SUN")
    sun = bpy.context.object
    sun.data.angle = .01
    sun.data.color = (1, .93, .82)
    bpy.ops.object.camera_add()
    cam = sc.camera = bpy.context.object
    bpy.ops.mesh.primitive_plane_add(size=8)
    gm = bpy.data.materials.new("maa")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.16, .12, .08, 1)
    bpy.context.object.data.materials.append(gm)

    def variant(m, tint=None, dv=0):
        """Materiaali verteksivärillä ja pelin perusvärillä kerrottuna."""
        m = m.copy()
        nt = m.node_tree
        bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        src = bs.inputs["Base Color"].links[0].from_socket
        va = nt.nodes.new("ShaderNodeVertexColor")
        va.layer_name = "Color"
        for col in (va.outputs[0], tint):
            if col is None:
                continue
            mx = nt.nodes.new("ShaderNodeMix")
            mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
            mx.inputs[0].default_value = 1
            nt.links.new(src, mx.inputs[6])
            if isinstance(col, tuple):
                mx.inputs[7].default_value = (*col, 1)
            else:
                nt.links.new(col, mx.inputs[7])
            src = mx.outputs[2]
        nt.links.new(src, bs.inputs["Base Color"])
        if dv:
            for n in nt.nodes:
                if n.type == "TEX_IMAGE":
                    mpn, uvn = nt.nodes.new("ShaderNodeMapping"), nt.nodes.new("ShaderNodeUVMap")
                    mpn.inputs[1].default_value[1] = dv
                    nt.links.new(uvn.outputs[0], mpn.inputs[0])
                    nt.links.new(mpn.outputs[0], n.inputs[0])
        return m
    dark, pale = (.072, .062, .058), (.62, .55, .44)
    src = {m.name: m for m in bpy.data.materials if m.name.startswith("Pohja_")}
    matset = {"tumma": {k: variant(m, dark if k == WOOL else None) for k, m in src.items()},
              "vaalea": {k: variant(m, pale if k == WOOL else None, .5 if k == TRIM else 0) for k, m in src.items()}}

    made = []

    def mesh(name, P, F, U, M, N, C, mats):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p * .001) for p in P], [], F)
        names = list(dict.fromkeys(M))
        for m in names:
            me.materials.append(mats[m])
        me.polygons.foreach_set("material_index", [names.index(m) for m in M])
        if U is not None:
            me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate([np.asarray(u).reshape(-1) for u in U]).astype(np.float32))
        me.polygons.foreach_set("use_smooth", [True] * len(F))
        if C is not None:
            col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
            col.data.foreach_set("color", np.concatenate([np.repeat(C[:, None], 3, 1), np.ones((len(C), 1))], 1).astype(np.float32).ravel())
        if N is not None:
            me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
        o = bpy.data.objects.new(name, me)
        sc.collection.objects.link(o)
        made.append(o)
        return o

    def dress(h, pname, mail=True, style="tumma"):
        for o in made:
            bpy.data.objects.remove(o, do_unlink=True)
        made.clear()
        B, M = bodies[h], bodies[h].poses[pname]
        me = B.base.data
        names = [m.name for m in me.materials]
        hide = ("C_Mail", "C_Wool", "C_Jersey", "C_Trim")
        F, MM, U = [], [], []
        uvl = me.uv_layers.active.data
        set_f = set()
        BP = pose(B.baseP, B.baseW, M)
        for p in me.polygons:
            nme = names[p.material_index]
            zc = p.center.z * 1000
            if nme.startswith(hide) or (nme.startswith("C_Leather") and abs(zc - B.zb) < 45 and p.center.x < .19 * B.cfg["sx"] + .03 and
                                        not (h == "pohja" and p.center.x > .205)) or (nme.startswith("C_Metal") and h != "pohja"):
                continue
            set_f.add(tuple(p.vertices)), F.append(tuple(p.vertices)), MM.append(nme), U.append([uvl[i].uv[:] for i in p.loop_indices])
        o = mesh("base", BP, F, U, MM, None, None, {n: bpy.data.materials[n] for n in names})
        a = me.color_attributes[0]
        if a.domain == "POINT":
            v = np.zeros(len(me.vertices) * 4, np.float32)
            a.data.foreach_get("color", v)
            o.data.color_attributes.new(a.name, "FLOAT_COLOR", "POINT").data.foreach_set("color", v)
        else:
            q = [a.data[i].color[:] for p in me.polygons if tuple(p.vertices) in set_f for i in p.loop_indices]
            o.data.color_attributes.new(a.name, "FLOAT_COLOR", "CORNER").data.foreach_set("color", np.array(q, np.float32).ravel())
        for k, part in parts[h].items():
            if k == "mail" and not mail or k == "tunic_yla" and mail:
                continue
            P, _, C = part.arrays()
            W = part.finalW
            N = np.einsum("nb,bij,nj->ni", W, M[:, :3, :3], part.N)
            mesh(k, pose(P, W, M), part.F, part.U, part.M, unit(N), np.clip(C, .5, 1), matset[style])
        ref = lambda b: pose(B.b[b][None], bone(**{b: 1})[None], M)[0] * .001
        return B, ref

    sun_dir = {"aurinko": (Vector((-.55, -.75, .75)), 4.2, .55), "vastavalo": (Vector((.6, .8, .6)), 4.2, .5), "taivas": (Vector((0, 0, 1)), 0, .75)}

    def shot(name, target, direc, dist, lens=50, light="aurinko", res=(620, 780)):
        d, e_, s_ = sun_dir[light]
        sun.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        sun.data.energy = e_
        bg.inputs[1].default_value = s_
        cam.data.lens = lens
        cam.location = Vector(target) + Vector(direc).normalized() * dist
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.resolution_x, sc.render.resolution_y = res
        f = out / f"_{name}.png"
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
        h, w = max(t.shape[0] for t in tiles), max(t.shape[1] for t in tiles)
        rows = -(-len(tiles) // cols)
        A = np.ones((rows * h, cols * w, 4), np.float32) * .2
        for i, t in enumerate(tiles):
            y = (rows - 1 - i // cols) * h
            A[y:y + t.shape[0], (i % cols) * w:(i % cols) * w + t.shape[1]] = t
        im = bpy.data.images.new(name, A.shape[1], A.shape[0])
        im.pixels.foreach_set(A.ravel())
        im.filepath_raw = str(out / f"{name}.png")
        im.file_format = "PNG"
        im.save()

    views = [(-.15, -1, .12), (-.9, -.9, .2), (.9, -.8, .2), (.35, 1, .2)]
    quick = "nopea" in ARGS
    extra = [a[7:] for a in ARGS if a.startswith("asento=")]    # yksittäisen asennon lähikuvat
    for h in which if extra else ():
        T = []
        for p in extra:
            for mail in (True, False) if h != "pohja" else (True,):
                B, ref = dress(h, p, mail)
                for sd, sg in (("R", -1), ("L", 1)):
                    for v in ((sg * .5, -1, .15), (sg, .1, .5), (sg * .6, 1, .1)):
                        T.append(shot("e", ref("upper_arm_" + sd) * .6 + ref("forearm_" + sd) * .4, v, 1.0, 60, res=(420, 420)))
        sheet(f"{h}_lisa", T, 6)
    if extra:
        return
    for h in which:
        T = []
        for p in ("guard", "strike") if quick else ("guard", "strike", "kavely0", "kavely5", "juoksu3", "juoksu5"):
            B, ref = dress(h, p)
            c = ref("hips") * .5 + ref("spine") * .5
            for v in views:
                T.append(shot("a", (c[0], c[1], .86 * B.zb / 1005), v, 3.3 * B.zb / 1005, 50, res=(500, 640)))
        sheet(f"{h}_asennot", T, 4)
        B, ref = dress(h, "guard")
        T = [shot("z", ref("upper_arm_R") + [.02, -.05, -.12], (-.2, -1, .1), .75, 60), shot("z", ref("upper_arm_L") + [-.02, .05, -.12], (.4, 1, .1), .75, 60)]
        B, ref = dress(h, "strike")
        T += [shot("z", ref("upper_arm_R") + [.02, -.05, -.05], (-.6, -1, .3), 1.0, 60), shot("z", ref("upper_arm_R") + [.02, .05, -.05], (-.7, 1, .3), 1.0, 60)]
        sheet(f"{h}_kainalo", T, 4)
        B, ref = dress(h, "guard")
        T = []
        for l in ("aurinko", "taivas"):
            s, sr, hp = ref("upper_arm_L"), ref("upper_arm_R"), ref("hips")
            hp = hp + np.array([0, 0, (B.zb - B.b["hips"][2]) * .001])
            T.append(shot("b", sr + [.05, 0, -.03], (-.8, -1, .45), 1.25, 60, l))
            T.append(shot("b", hp + [0, 0, .0], (-.25, -1, .15), 1.45, 60, l))
            T.append(shot("b", (s + sr) / 2 + [0, 0, 0], (0, -1, .35), 1.2, 60, l))
            T.append(shot("b", hp + [0, 0, .06], (.7, .9, .25), 1.7, 60, l))
        sheet(f"{h}_lahi", T, 4)
        if h != "pohja" and not quick:
            T = []
            for st, p in (("tumma", "guard"), ("vaalea", "guard"), ("vaalea", "strike")):
                B, ref = dress(h, p, False, st)
                c = ref("hips")
                for v in (views[0], views[2], views[3]):
                    T.append(shot("c", (c[0], c[1], .86 * B.zb / 1005), v, 3.3 * B.zb / 1005, 50, res=(500, 640)))
                T.append(shot("c", c + [0, 0, .12], (-.3, -1, .2), 1.8, 60, res=(500, 640)))
            sheet(f"{h}_nuttu", T, 4)


if __name__ == "__main__":
    main()

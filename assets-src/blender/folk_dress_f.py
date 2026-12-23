"""Kylän naisten vaatteet: emanta, jousineito, nainen_arki ja emanta_markkina.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/folk_dress_f.py -- [vain emanta ...] [kuvat] [koe] [salli] [asennot]
  (liput kuten folk_dress.py:ssä; lisäksi asento=k_idle, zoom=..., lahi, kokokuvat)

Kudokset, nauhat, hihan rypyt ja katselmuskuvat tulevat folk_dress.py:stä (K), vartalon pinta ja kaava pohja_dress.py:stä (P).
Täällä on naisten vartalo ja kolme tapaa laskea kangasta alemman kerroksen päälle:
  skirt      hame: vyöstä lähtevät eri levyiset laskokset, jotka levenevät alas
  panel      esiliina, solan päät: korkeuskenttä edestä tai takaa, laskosten yli silloitettuna
  Fan        hartiaviitat ja huivi: kangas laskeutuu akselin ympäri eikä koskaan palaa sisäänpäin roikkuessaan
Päällimmäinen kerros saa painonsa sen alla olevasta pisteestä, joten kerrokset liikkuvat yhdessä.
Millimetrit, etu -Y, hahmon vasen +X.
"""
import json
import math
import os
import sys
from pathlib import Path
from types import SimpleNamespace as NS

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import folk_dress as K
import pohja_dress as P
from folk_dress import BRONZE, KULTA, LEATHER, LINEN, NELIO, PELLAVA, SIKSAK, TILE, TRIM, WOOL, WRAPS, Part, band, rings
from pohja_dress import PI, TAU, lerp, pose, pulse, smooth, unit, wave

ROOT = HERE.parents[1]
OUT, META = ROOT / "assets/kyla_dress_f.glb", ROOT / "assets/kyla_dress_f.json"
POSES = HERE / "folk_poses_f.json"
ARGS = P.ARGS
K.CARDS = Path(next((a[7:] for a in ARGS if a.startswith("kansio=")), ROOT / "assets-src/cards/kyla/blender_f"))
HALF = ("upper_arm_half_L", "upper_arm_half_R")

# Vartalon poikkileikkaukset: korkeus, puolileveys, etupinnan y, takapinnan y. Rinnan yli kangas kulkee suorana.
MEKKO = [(1040, 152, -186, 88), (1100, 154, -188, 90), (1160, 159, -192, 95), (1220, 164, -193, 100), (1275, 167, -182, 105), (1325, 167, -149, 107),
         (1360, 164, -121, 105), (1385, 155, -106, 99), (1403, 140, -99, 90), (1421, 112, -93, 78), (1435, 88, -89, 66), (1441, 76, -87, 58)]
NUTTU = [(1050, 144, -152, 68), (1110, 146, -157, 72), (1170, 153, -166, 82), (1225, 162, -170, 92), (1275, 168, -163, 100), (1325, 170, -137, 104),
         (1360, 168, -115, 103), (1385, 158, -101, 96), (1403, 139, -95, 88), (1421, 111, -91, 77), (1435, 87, -88, 65), (1441, 75, -86, 57)]
# Juhla-asun vanhat soljet ja ketjut ovat lähempänä rintaa kuin emännän esiliinan päällä.
JUHLA = [(z, w, f + np.interp(z, [1100, 1220, 1290, 1340, 1385, 1403], [0, 14, 19, 17, 6, 0]), b) for z, w, f, b in MEKKO]

SHOES = [("C_Leather", (-150, -30, 60)), ("C_Leather", (150, -30, 60))]
FOLK = {
    "emanta": dict(
        file="villagers_f.glb", base="char_emanta", zb=1040, shape=MEKKO, belt=(152, 138, -50), hem=170, wide=(338, -312, 344), pleats=13, seed=71,
        sleeve=("C_Wool",), shoes="kengat_f", extra="emanta",
        tint=dict(wool=(.140, .108, .082), linen=(.80, .73, .60), red=(.27, .028, .023), belt=(.23, .175, .165)),
        hide=["C_Jersey", "C_Trim_diamond", "C_Wool", "C_Plain", "C_Wood"],
        drop=SHOES + [("C_Leather", (-65, -232, 982)), ("C_Leather", (125, -181, 910)), ("C_Metal", (-65, -228, 925)), ("C_Metal", (-65, -230, 860)), ("C_Metal", (-53, -232, 827)), ("C_Hair", (-5, 26, 1580))]),
    "jousineito": dict(
        file="villagers_f.glb", base="char_jousineito", pants=WOOL, zb=1050, shape=NUTTU, belt=(141, 111, -43), hem=640, wide=(232, -188, 212), pleats=11, seed=83,
        sleeve=("C_Wool",), shoes="kengat_f", extra="jousineito",
        tint=dict(wool=(.330, .315, .285), linen=(.78, .70, .57), pants=(.150, .118, .092), wraps=(.62, .56, .46), belt=(.23, .175, .165), hat=(.225, .215, .215), dark=(.084, .084, .100), shirt=(.78, .70, .57)),
        hide=["C_Wool", "C_Trim_zigzag", "C_Jersey", "C_Hessian", "C_Wood", "C_Plain"],
        drop=SHOES + [("C_Leather", (0, -7, 1050)), ("C_Leather", (-105, 16, 1439)), ("C_Leather", (-100, -150, 930)), 
                      ("C_Metal", (0, -155, 1050)), ("C_Metal", (32, -131, 1450)), ("C_Metal", (32, -133.4, 1450)), ("C_Leather", (-34, 205, 1232)), ("C_Leather", (-128, 215, 1436))]),
    "nainen_arki": dict(
        file="marketfolk_f.glb", base="char_nainen_arki", zb=1040, shape=MEKKO, belt=(152, 134, -46), hem=150, wide=(345, -318, 352), pleats=14, seed=97,
        sleeve=("C_Jersey",), shoes="kengat_f", extra="nainen_arki",
        tint=dict(wool=(.190, .138, .098), linen=(.80, .74, .62), vest=(.112, .098, .060), scarf=(.42, .150, .070), apron=(.62, .49, .315), belt=(.23, .175, .165)),
        hide=["C_Jersey", "C_Hessian", "C_Wood", "C_Metal"],
        drop=SHOES + [("C_Wool", (0, -49, 1622)), ("C_Wool", (0, -41, 1222)), ("C_Wool", (8, 20, 595)), ("C_Wool", (-125, 36, 218)), ("C_Wool", (125, 36, 218)), ("C_Wool", (0, -9, 1040)),
                      ("C_Wool", (43, -222, 950)), ("C_Wool", (68, -212, 965)), ("C_Leather", (128, -175, 910)), ("C_Hair", (-5, 26, 1555))]),
    "emanta_markkina": dict(
        file="marketfolk_f.glb", base="char_emanta_markkina", zb=1040, shape=JUHLA, belt=(163, 137, -43), hem=170, wide=(338, -312, 344), pleats=13, seed=109,
        sleeve=("C_Wool",), shoes="kengat_f", extra="emanta_markkina",
        tint=dict(wool=(.052, .080, .188), linen=(.84, .80, .70), apron=(.080, .145, .325), red=(.27, .028, .023), belt=(.23, .175, .165)),
        hide=["C_Jersey", "M_MK_Trim_spiral", "C_Wool", "C_Trim_tri", "C_Wood"],
        drop=SHOES + [("C_Leather", (130, -180, 910)), ("C_Metal", (0, -135, 1426)), ("C_Metal", (147, -180, 836)), ("C_Hair", (-5, 26, 1580)),
                      ("C_Metal", (-150, -144, 1040)), ("C_Metal", (-120, -170, 1040)), ("C_Metal", (-90, -187, 1040)), ("C_Metal", (-60, -199, 1040)), ("C_Metal", (-30, -206, 1040)), ("C_Metal", (0, -211, 1040)), ("C_Metal", (30, -206, 1040)), ("C_Metal", (60, -199, 1040)), ("C_Metal", (90, -187, 1040)), ("C_Metal", (120, -170, 1040)), ("C_Metal", (150, -145, 1040))]),
}


# ---------- nauhat ----------
SPIRAALI = 4


def trim_atlas():
    """folk_dress.py:n atlas, jossa kolme riviä on naisten asukuvien kuvioita: jousineidon musta siksak punaisella, emännän
    sisäkkäiset kultavinoneliöt punamustalla ja juhla-asun kultaspiraali. Muut rivit ja neulos ennallaan."""
    rgb, h = K.trim_atlas()
    H, W = rgb.shape[:2]
    q = 32
    v, u = (np.indices((H, W)) + .5) / [[[H]], [[W]]]
    row = np.floor(v * K.ROWS).astype(int)
    y, x = (v * K.ROWS % 1 - .5) / .94, u * 8
    xs, ys = (np.floor(x * q) + .5) / q, (np.floor(y * q) + .5) / q
    ay = np.abs(ys)
    red, deep, flax, gold, coal = (np.array(c, float) for c in ((132, 32, 27), (84, 22, 20), (206, 191, 158), (190, 130, 48), (44, 41, 40)))
    noise = K.field(1024, np.random.default_rng(78))
    fuzz = noise(1024)[:H, :W]
    fx, fy = x * q % 1 - .5, y * q % 1 - .5
    slant = np.where(np.floor(y * q) % 2 == 0, 1, -1)
    th = np.sqrt(np.maximum(0, 1 - (1.85 * fy) ** 2)) * (.78 + .22 * np.cos(TAU * (fx + slant * fy * .8)))
    per = lambda n, o=0.: np.abs((xs * n / 8 + o) % 1 - .5) * 2

    def put(r, ground, layers):
        m = row == r
        c, e = np.broadcast_to(ground, (H, W, 3)).copy(), np.zeros((H, W))
        for mask, colour in layers:
            c[mask] = colour
            e = np.where(mask, 1, e)
        rgb[m] = (c * (.70 + .40 * th + .05 * fuzz)[..., None])[m]
        h[m] = (1.1 * th + .55 * e + .12 * fuzz)[m]
    zig = np.abs(ys - (per(10) - .5) * .48)
    put(SIKSAK, red, [(zig < .135, flax), (zig < .085, coal), ((ay > .33) & (ay < .385), flax), (ay > .385, red), (ay > .455, coal)])
    d = per(9) * .52 + ay * .98
    put(KULTA, red, [(d > .40, coal), ((d > .30) & (d < .40), gold), ((d > .13) & (d < .20), gold), (d < .06, coal), (np.abs(d - .50) < .035, gold),
                     (ay > .335, red), (np.abs(ay - .375) < .034, gold), (ay > .455, deep)])
    p = 8 / 9                                                  # silmukan väli nauhan korkeuksina
    cx = (xs / p % 1 - .5) * p
    rr, an = np.hypot(cx, ys), np.arctan2(ys, cx) / TAU
    spiral = (np.abs((rr / .118 - an) % 1 - .5) < .27) & (rr < .285)
    link = (np.abs(ys - np.sign(cx) * -.255 * smooth(.18, .30, np.abs(cx)) * np.cos((np.abs(cx) - .285) * 7)) < .035) & (np.abs(cx) > .27)
    put(SPIRAALI, deep, [(spiral | link, gold), (np.abs(ay - .375) < .034, gold), (ay > .455, coal)])
    return rgb, h


# ---------- vartalo ----------
class Woman(K.Folk):
    def surface(self):
        """Pohjan pinta naisen mitoilla. Taulukko muunnetaan miehen korkeuksiin, koska pohja kuvaa ne takaisin luihin."""
        zp = [1005, 1220, 1390, 1430, 1500]
        zq = [self.zb] + [self.b[n][2] for n in ("chest", "upper_arm_L", "neck", "head")]
        old = P.SHAPE
        P.SHAPE = np.array([(np.interp(z, zq, zp), w, (b - f) / 2, (b + f) / 2) for z, w, f, b in self.cfg["shape"]], float)
        try:
            super().surface()
        finally:
            P.SHAPE = old

    def pleats(self):
        if not hasattr(self, "pl"):
            rng = np.random.default_rng(self.cfg["seed"] + 6)
            n = self.cfg["pleats"]
            gap = rng.uniform(.62, 1.5, n)
            self.pl = dict(n=n, x=np.r_[0, np.cumsum(gap) / gap.sum()], amp=rng.uniform(.62, 1.1, n), drift=rng.uniform(-.010, .010, n), end=rng.uniform(.4, 1.4, n))
        return self.pl

    def pleat_cols(self, t=0.):
        p = self.pleats()
        x = p["x"] + np.r_[p["drift"], p["drift"][0]] * t
        return np.concatenate([a + (b - a) * np.array([0, .16, .38, .62, .84]) for a, b in zip(x, x[1:])])

    def drape(self, c, seed):
        """Kevyt pussitus: naisen mekko on vyöllä kiristetty, ei roiku vyön yli kuten miehen nuttu."""
        ov, bul = P.Body.drape(self, c, seed)
        return ov * .55, 7 + .32 * bul

    def dents(self, c, h, seed):
        return .3 * super().dents(c, h, seed)

    def bodice(self, c, s, seed, off=0, wool=0.):
        return lerp(P.Body.bodice(self, c, s, seed, off, wool), super().bodice(c, s, seed, off, wool), .62)

    def row(self, c, z, inset=0., ripple=0.):
        """Yksi hameen vaakarivi. t = 0 vyöllä, 1 helmassa; helman alle jatkuva alushame on t > 1."""
        cfg = self.cfg
        zt = self.zb - 8
        t = max(0., (zt - z) / (zt - cfg["hem"]))
        W0, D0, y0 = cfg["belt"]
        Wh, f, b = cfg["wide"]
        e = min(1., lerp(t, t ** .60, .45))
        W, D, cy = lerp(W0 + 1, Wh, e), lerp(D0 + 1, (b - f) / 2, e), lerp(y0, (b + f) / 2, e)
        ex = 2.25 - .28 * smooth(.02, .14, t) * smooth(.75, .35, t)       # reisien edessä soikeampi: kädet mahtuvat hameen eteen
        sec = lambda x: P.section(x, W, D, cy, ex)[0]
        T = unit(sec(c + 1e-3) - sec(c - 1e-3))
        n = np.stack([T[:, 1], -T[:, 0]], -1)
        g = min(t, 1)
        f = self.fold(c, np.full(len(c), g))
        self.crease = f
        long_ = (zt - cfg["hem"]) / 860
        r = f * lerp(10, 12 + 18 * long_, g ** .8) * smooth(-.015, .10, t) + 6 * smooth(0, .10, t) + 10 * long_ * smooth(.25, 1, t) * wave(c, cfg["seed"] + 8, (2, 3, 5), (.5, .5, .3))
        r = r - inset + ripple * wave(c, cfg["seed"] + 12, (19, 27, 33), (.6, .5, .4))
        p = sec(c) + n * np.asarray(r)[..., None]
        zz = z + g * (4 * np.sin(TAU * (2 * c + .2)) + 3 * np.sin(TAU * (3 * c + .6)) - 3 * f)
        return np.concatenate([p, zz[:, None]], -1)

    def skirt_w(self, Q):
        """Pitkä hame seuraa reisiä leveällä sekoituksella: puolet liikkeestä jää lantioon, joten helma ei jakaannu lahkeiksi.
        Vain kolme luuta: neljän luun raja katkoisi viiden luun sekoituksen, ja kerrokset leikkaisivat toisensa."""
        if self.cfg["hem"] > 400:
            return super().skirt_w(Q)
        x, z = Q[..., 0], Q[..., 2]
        a = .56 * smooth(self.zb - 30, 540, z)
        L = smooth(-250, 250, x)
        W = np.zeros(Q.shape[:-1] + (len(P.BONES),))
        ix = P.BONES.index
        W[..., ix("hips")], W[..., ix("thigh_L")], W[..., ix("thigh_R")] = 1 - a, a * L, a * (1 - L)
        return W


def halve(W):
    """Käsivarren paino p jaetaan apuluulle: 2·min(p, 1 - p) puolikkaalle, loput olkaluulle. Kokonaiskulma säilyy, taite loivenee."""
    ix = P.BONES.index
    W = W.copy()
    for s in "LR":
        u, h, f = ix("upper_arm_" + s), ix("upper_arm_half_" + s), ix("forearm_" + s)
        p = W[:, u] + W[:, h]
        p = np.where(W[:, f] > .001, 0, p)
        m = (p > .001) & (p < .999)
        half, arm = 2 * np.minimum(p, 1 - p), np.maximum(0, 2 * p - 1)
        rest = (1 - half - arm) / np.maximum(1 - p, 1e-6)
        W[m] *= rest[m, None]
        W[m, u], W[m, h] = arm[m], half[m]
    return W


# ---------- kerrokset ----------
class Under:
    """Valmiit pinnat kolmioina: osuma antaa paikan, normaalin ja painot."""

    def __init__(self, *parts):
        self.X, self.W, self.F, self.n = [], [], [], 0
        for p in parts:
            self.add(p)

    def add(self, part, tags=None):
        X, W, _ = part.arrays()
        return self.raw(X, W, [f for f, t in zip(part.F, part.T) if not tags or t in tags])

    def raw(self, X, W, F):
        self.X.append(X), self.W.append(W)
        for f in F:
            self.F += [tuple(i + self.n for i in (f[0], f[k], f[k + 1])) for k in range(1, len(f) - 1)]
        self.n += len(X)
        self.tree = None
        return self

    def ready(self):
        if self.tree is None:
            self.P, self.V = np.concatenate(self.X), np.concatenate(self.W)
            self.tree = BVHTree.FromPolygons(self.P.tolist(), self.F)
        return self.tree

    def at(self, i, q):
        a, b, c = self.P[list(self.F[i])]
        u, v, w = b - a, c - a, q - a
        d00, d01, d11, d20, d21 = u @ u, u @ v, v @ v, w @ u, w @ v
        den = max(d00 * d11 - d01 * d01, 1e-9)
        y, z = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
        k = np.clip([1 - y - z, y, z], 0, 1)
        return k @ self.V[list(self.F[i])] / k.sum()

    def hit(self, o, d, far=900):
        h = self.ready().ray_cast(Vector(o), Vector(d), far)
        return None if h[0] is None else (np.array(h[0]), np.array(h[1]), h[2], h[3])

    def on(self, p, lift):
        """Lähin pinnan piste ulospäin nostettuna."""
        q, n, i, _ = self.ready().find_nearest(Vector(p))
        q, n = np.array(q), np.array(n)
        ctr = np.array([0, -15, q[2]]) if q[2] < 1350 else np.array([0, -10, 1300.])
        n = n * (1 if n @ (q - ctr) > 0 else -1)
        return q + n * lift, n, self.at(i, q)


def blur(G, it, wrap=False, axis=1):
    for _ in range(it):
        if axis == 1:
            E = np.concatenate([G[:, -1:], G, G[:, :1]], 1) if wrap else np.concatenate([G[:, :1], G, G[:, -1:]], 1)
            G = (E[:, :-2] + 2 * E[:, 1:-1] + E[:, 2:]) / 4
        else:
            E = np.concatenate([G[:1], G, G[-1:]], 0)
            G = (E[:-2] + 2 * E[1:-1] + E[2:]) / 4
    return G


def widest(G, k, wrap=False):
    n = G.shape[1]
    ix = [(np.arange(n) + d) % n if wrap else np.clip(np.arange(n) + d, 0, n - 1) for d in range(-k, k + 1)]
    return np.max([G[:, i] for i in ix], 0)


def outward(Q, ctr=(0, -20)):
    """Tarvitaanko kääntö, jotta ruudukko katsoo ulos akselista."""
    n = np.cross(Q[1:, 1:] - Q[:-1, :-1], Q[1:, :-1] - Q[:-1, 1:])
    c = (Q[1:, 1:] + Q[:-1, :-1]) / 2
    return bool((n[..., :2] * (c[..., :2] - np.array(ctr))).sum() + .3 * n[..., 2].sum() < 0)


class Sheet:
    """Avoin kangas: paikat ja painot ruudukossa; nauhat lasketaan sen päälle samalta pinnalta."""

    def __init__(self, Q, W, ctr=(0, -20)):
        self.Q, self.W, self.ctr = Q, W, ctr
        self.flip = outward(Q, ctr)
        n = np.cross(np.gradient(Q, axis=1), np.gradient(Q, axis=0))
        self.N = unit(n) * (-1 if self.flip else 1)

    def at(self, v, u, lift=0.):
        m, n = self.Q.shape[:2]
        v, u = np.broadcast_arrays(np.clip(v, 0, 1) * (m - 1), np.clip(u, 0, 1) * (n - 1))
        i, j = np.minimum(v.astype(int), m - 2), np.minimum(u.astype(int), n - 2)
        a, b = (v - i)[..., None], (u - j)[..., None]
        f = lambda G: (G[i, j] * (1 - b) + G[i, j + 1] * b) * (1 - a) + (G[i + 1, j] * (1 - b) + G[i + 1, j + 1] * b) * a
        return f(self.Q) + unit(f(self.N)) * np.asarray(lift, float)[..., None], f(self.W)

    def cloth(self, part, mat, C, tag, edges="lrb", it=40, thick=5.):
        """Kangas kaavana. Reunat kääntyvät sisään: ohut paksuus näkyy sivusta."""
        Q, W, C = self.Q, self.W, np.broadcast_to(C, self.Q.shape[:2]).copy()
        N = self.N
        for e in edges:
            if e in "lr":
                k = 0 if e == "l" else -1
                q = Q[:, k] - N[:, k] * thick + unit(Q[:, 1 if e == "l" else -2] - Q[:, k]) * 2
                cat = (lambda A, B: np.concatenate([B[:, None], A], 1)) if e == "l" else (lambda A, B: np.concatenate([A, B[:, None]], 1))
                Q, W, C, N = cat(Q, q), cat(W, W[:, k]), cat(C, C[:, k] * .62), cat(N, N[:, k])
            else:
                k = 0 if e == "t" else -1
                q = Q[k] - N[k] * thick + unit(Q[1 if e == "t" else -2] - Q[k]) * 2
                cat = (lambda A, B: np.concatenate([B[None], A], 0)) if e == "t" else (lambda A, B: np.concatenate([A, B[None]], 0))
                Q, W, C, N = cat(Q, q), cat(W, W[k]), cat(C, C[k] * .62), cat(N, N[k])
        m, n = Q.shape[:2]
        quads = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(m - 1) for j in range(n - 1)]
        u = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=-1), 1)], 1)
        u -= u[:, -1:] / 2
        v = -np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=-1).mean(1))]
        uv = P.island(Q.reshape(-1, 3), quads, np.stack([u, np.broadcast_to(v[:, None], u.shape)], -1).reshape(-1, 2), it) / TILE[mat]
        part.grid(Q, W, C, mat, lambda i, j: tuple(uv[i * n + j]), False, self.flip, tag)

    def trim(self, part, side, width, row, n=None, lift=2.4, a=0., b=1., gap=0.):
        """Koristenauha reunaa pitkin (l, r, t, b). gap = matka reunasta."""
        Q = self.Q
        along = Q[:, 0 if side == "l" else -1] if side in "lr" else Q[0 if side == "t" else -1]
        span = np.linalg.norm(np.diff(Q, axis=1 if side in "lr" else 0), axis=-1).sum(1 if side in "lr" else 0)
        n = n or len(along)                                    # nauha taittuu samoissa kohdissa kuin kangas sen alla
        s = np.linspace(a, b, n)
        sp = np.interp(s, np.linspace(0, 1, len(span)), span)
        R, V = [], []
        for f, h in ((0, .2), (.03, lift), (.97, lift), (1, .2)):
            d = (gap + f * width) / sp
            d = d if side in "lt" else 1 - d
            q, w = self.at(s, d, h) if side in "lr" else self.at(d, s, h)
            R.append(q), V.append(w)
        R, V = np.array(R), np.array(V)
        band(part, R, V, np.array([.68, 1, 1, .68])[:, None], row, False, flip=outward(R, self.ctr), width=width, v=[0, .03, .97, 1])


def panel(U, zs, half, sign, lift, n=17, bridge=1, folds=None, x0=0., it=2):
    """Korkeuskenttä edestä (sign -1) tai takaa (+1): kangas lepää laskosten harjoilla eikä painu niiden väliin."""
    u = np.linspace(-1, 1, n)
    zs = np.asarray(zs, float)
    X = x0 + np.array([half(z) if callable(half) else half for z in zs])[:, None] * u
    H, W = np.zeros((len(zs), n)), np.zeros((len(zs), n, len(P.BONES)))
    dx = np.abs(X[:, 1] - X[:, 0])[:, None]
    for k, o in enumerate((0, -.33, .33)):
        for i, z in enumerate(zs):
            for j in range(n):
                x = X[i, j] + o * dx[i, 0]
                h = U.hit((x, sign * 700, z), (0, -sign, 0), 700)
                if h is None:
                    H[i, j] = max(H[i, j], H[i - 1, j] if i else 60)
                    continue
                H[i, j] = max(H[i, j], h[0][1] * sign)
                if k == 0:
                    W[i, j] = U.at(h[2], h[0])
    for i in range(len(zs)):
        for j in range(n):
            if W[i, j].sum() < .5:
                W[i, j] = W[i - 1, j] if i else W[i + 1, j]
    G = blur(widest(H, bridge), it)
    G = blur(np.maximum(G, H), 1)
    G = np.maximum(G, H - .5) + lift
    if folds is not None:
        G = G + folds(u[None], zs[:, None])
    Q = np.stack([X, sign * G, np.broadcast_to(zs[:, None], X.shape)], -1)
    return Sheet(Q, blur(blur(W, 2), 1, axis=0))


class Fan:
    """Laskeutuva kangas akselin ympäri. f = suunta asteina: 0 edessä, 90 hahmon vasen, 180 selkä."""

    def __init__(self, U, axis, z0, z1, a0=0., a1=360., step=5., lift=6., bridge=2, it=3, dz=4., hang=1., arms=False):
        self.axis = np.array(axis, float)
        self.wrap = a1 - a0 >= 360
        self.a = np.arange(a0, a1 if self.wrap else a1 + .1, step)
        self.z = np.arange(z0, z1 - .1, -dz)
        self.a0, self.step, self.dz = a0, step, dz
        nz, na = len(self.z), len(self.a)
        R, W = np.zeros((nz, na)), np.zeros((nz, na, len(P.BONES)))
        for j, a in enumerate(self.a):
            d = np.array([math.sin(math.radians(a)), -math.cos(math.radians(a)), 0])
            for i, z in enumerate(self.z):
                o = np.array([*self.axis, z])
                h = U.hit(o + d * 600, -d, 600)
                if h:
                    R[i, j], W[i, j] = 600 - h[3], U.at(h[2], h[0])
        self.top = np.array([self.z[np.argmax(R[:, j] > 0)] for j in range(na)])
        for i in range(1, nz):                                 # kangas roikkuu: säde ei pienene alaspäin enempää kuin hang sallii
            back = R[i - 1] - (1 - hang) * dz
            m = back > R[i]
            R[i] = np.where(m, back, R[i])
            W[i] = np.where((W[i].sum(-1) < .5)[:, None], W[i - 1], W[i])
        for i in range(nz - 2, -1, -1):
            W[i] = np.where((W[i].sum(-1) < .5)[:, None], W[i + 1], W[i])
        G = blur(widest(R, bridge, self.wrap), it, self.wrap)
        self.R = blur(np.maximum(G, R), 1, axis=0)
        self.R = np.maximum(self.R, R) + lift
        self.W = blur(blur(W, 5, self.wrap), 6, axis=0)
        if arms:                                               # sivut seuraavat olkavartta, selkä ja etureuna rintaa
            c = P.BONES.index("chest")
            hit = {s: self.W[..., P.BONES.index("upper_arm_" + s)] + self.W[..., P.BONES.index("forearm_" + s)] for s in "LR"}
            self.W[:] = 0
            for s, fr in (("L", 90 - self.a), ("R", self.a - 270)):
                q = smooth(1435, 1325, self.z)[:, None] * (smooth(-52, 2, fr) * smooth(88, 52, fr))[None]
                q = np.maximum(q, hit[s] * (np.abs(fr) < 70))
                q = blur(blur(q, 1), 2, axis=0)
                self.W[..., P.BONES.index("upper_arm_" + s)] = q
            self.W[..., c] = 1 - self.W.sum(-1)

    def look(self, G, a, z):
        a = (np.asarray(a, float) - self.a0) / self.step
        a = a % len(self.a) if self.wrap else np.clip(a, 0, len(self.a) - 1.001)
        i_ = np.clip((self.z[0] - np.asarray(z, float)) / self.dz, 0, len(self.z) - 1.001)
        i, j = i_.astype(int), np.floor(a).astype(int)
        J = (j + 1) % len(self.a)
        s, t = (i_ - i), (a - j)
        if G.ndim == 3:
            s, t = s[..., None], t[..., None]
        return (G[i, j] * (1 - t) + G[i, J] * t) * (1 - s) + (G[i + 1, j] * (1 - t) + G[i + 1, J] * t) * s

    def grid(self, a, top, hem, rows, turn=None, fold=None, spread=None):
        """Sarakkeet a (asteina) korkeudelta top korkeudelle hem. Rivit tasavälein kaaren pituutta pitkin. fold(j, t) mm ulospäin."""
        a = np.asarray(a, float)
        n = len(a)
        top, hem = np.broadcast_to(top, n), np.broadcast_to(hem, n)
        turn = turn or (lambda a, t: a)
        Q, W = np.zeros((rows, n, 3)), np.zeros((rows, n, len(P.BONES)))
        T = np.linspace(0, 1, rows) if spread is None else np.asarray(spread, float)
        for j in range(n):
            z = np.linspace(top[j], hem[j], 90)
            t0 = np.linspace(0, 1, 90)
            r = self.look(self.R, turn(np.full(90, a[j]), t0), z)
            s = np.r_[0, np.cumsum(np.hypot(np.diff(r), np.diff(z)))]
            z = np.interp(T * s[-1], s, z)
            t0 = np.interp(T * s[-1], s, t0)
            b = turn(np.full(rows, a[j]), t0)
            r = self.look(self.R, b, z) + (fold(j, T) if fold else 0)
            ph = np.radians(b)
            Q[:, j] = np.stack([self.axis[0] + np.sin(ph) * r, self.axis[1] - np.cos(ph) * r, z], -1)
            W[:, j] = self.look(self.W, b, z)
        return Q, W


# ---------- lähtöaineisto ----------
def half_pose(M, side, B):
    """Apuluun matriisi kuten dressParts.ts: puolet olkaluun kierrosta rintakehään nähden olkanivelen ympäri."""
    ch, up = Matrix(M[P.BONES.index("chest")]), Matrix(M[P.BONES.index("upper_arm_" + side)])
    D = ch.inverted() @ up
    p = Vector(B[f"upper_arm_{side}"] * .001)
    q = Quaternion().slerp(D.to_quaternion(), .5)
    return np.array(ch @ Matrix.Translation(D @ p) @ q.to_matrix().to_4x4() @ Matrix.Translation(-p))


def load(which):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    files, folk = {}, {}
    data = json.loads(POSES.read_text())
    for f in sorted({FOLK[h]["file"] for h in which} | {"shoes.glb"}):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / "assets" / f))
        files[f] = [o for o in bpy.data.objects if o not in before]
    for h in which:
        cfg = {**getattr(K, "SAME", {}), **FOLK[h], "sx": 1., "sy": 1., "mail": None}
        base = next(o for o in files[cfg["file"]] if o.name.split(".")[0] == cfg["base"])
        src = base.find_armature()
        P.BONES[:] = [b.name for b in src.data.bones] + list(HALF)
        assert len(P.BONES) == 25, h
        rig = NS(data=NS(bones=[NS(name=b.name, head_local=np.array(b.head_local)) for b in src.data.bones]))
        B = Woman(h, rig, (base, base, base), cfg)
        B.src, B.files, B.kk = src, files, 1.
        B.baseP = np.array([v.co for v in base.data.vertices]) * 1000
        B.baseW = K.weights_of(base, P.BONES)
        B.comps = K.components(base, B.baseP)
        B.poses = {}
        for n, v in data[h].items():
            M = [np.array(v[b]).reshape(4, 4) for b in P.BONES[:23]]
            B.poses["k_" + n] = np.array(M + [half_pose(M, s, B.b) for s in "LR"])
        B.drop = []
        for mat, mid in cfg["drop"]:
            c = min((c for c in B.comps if c.mat == mat and not any(c is d for d in B.drop)), key=lambda c: np.linalg.norm(c.mid - mid))
            assert np.linalg.norm(c.mid - mid) < 6, (h, mat, mid, c.mid)
            B.drop.append(c)
        me = base.data
        names = [m.name.split(".")[0] for m in me.materials]
        B.faces = lambda *mats, me=me, names=names: [tuple(p.vertices) for p in me.polygons if names[p.material_index] in mats]
        B.skinF = B.faces("C_Skin")
        skin = np.array(sorted({i for f in B.skinF for i in f}))
        B.skin_arm = {}
        for s, sg in (("L", 1), ("R", -1)):
            a = B.arms[s]
            q = skin[(B.baseP[skin, 0] * sg > 168) & (B.baseP[skin, 2] < 1385)]
            B.skin_arm[s] = (B.baseP[q], B.baseW[q])
        B.shoe = K.shoe_shaft(B)
        folk[h] = B
    return folk


# ---------- mekon yläosa, hihat ja hame ----------
def upper(B, part, mat, ring, rad, n=48, up=(5, 3), sleeve_mat=None, ds=-112):
    """Vartalo ja hihojen yläosat yhtenä pintana. Palauttaa hihojen viimeiset renkaat."""
    sd = B.cfg["seed"]
    c = np.arange(n) / n

    def go(out, store=None, fix=None):
        loops = P.torso_part(B, out, mat, n, ring(c), sd, 0., 1., up, TILE[mat], edge=4., store=store, fix=fix)
        old, ends = out.tint, {}
        if sleeve_mat:
            out.tint = sleeve_mat[1]
        for s in "LR":
            arm = B.arms[s]

            def soft(Q, th, t, arm=arm):
                Q = Q.copy()
                for i in range(1, len(t) - 1):
                    Q[i] += unit(Q[i] - Q[i].mean(0)) * (arm.drape(th, np.maximum((Q[i] - arm.A) @ arm.u, 0)) * smooth(0, .5, t[i]))[:, None]
                return Q
            m_ = sleeve_mat[0] if sleeve_mat else mat
            ends[s] = P.sleeve_top(B, out, s, loops[s], m_, arm.Lu + ds, lambda th, d, s=s: rad(s, th, d), 5, TILE[m_], extra=soft, store=store, fix=fix)
        out.tint = old
        return ends, loops
    st = {}
    go(Part(), store=st)
    fx = P.soften(st, 4, 5, it=50, itw=60, lock=True)
    n0 = len(part.F)
    ends, loops = go(part, fix=fx)
    if not sleeve_mat:
        recut(part, n, mat, n0)
    return ends, loops


def recut(part, n, mat, n0):
    """Etu- ja takakappale leikataan olkasaumasta erikseen (kuten K.recut, mutta osassa voi olla muutakin)."""
    X, tile = part.arrays()[0], TILE[mat]
    b0 = min(min(f) for f in part.F[n0:])
    idx = [i for i in range(n0, len(part.F)) if part.S[i] == "runko" and part.T[i] in ("runko", "hartia") and part.M[i] == mat]

    def col(i):
        a, b = [(x - b0) % n for x in part.F[i][:2]]
        return min(a, b) if abs(a - b) == 1 else n - 1
    front = [i for i in idx if not n // 4 <= col(i) < 3 * n // 4]
    for own in (front, [i for i in idx if i not in set(front)]):
        uv0 = np.zeros((len(X), 2))
        for i in own:
            uv0[list(part.F[i])] = part.U[i] * tile
        uv = P.island(X, [part.F[i] for i in own], uv0, 160)
        q = P.quad_stretch(X, [part.F[i] for i in own], [uv[list(part.F[i])] / tile for i in own], tile)
        uv *= math.sqrt(np.percentile(q, 2.5) * np.percentile(q, 97.5)) / tile
        for i in own:
            part.U[i] = uv[list(part.F[i])]


def sleeve(B, part, s, end, rad, cuff, mat, rows=None, ds=-112, turn=True):
    """Hihan alaosa yhden renkaan päästä hihansuuhun. Kyynärtaipeessa tiheämmin rivejä."""
    arm = B.arms[s]
    Pt, Wt = end
    m = Pt.shape[1]
    th = np.arange(m) / m
    L = arm.Lu
    d0 = L + ds
    d = np.r_[d0, np.linspace(L - 70, L + 52, 9), np.linspace(L + 52, cuff, rows or 5)[1:]]
    if cuff > L + 100:                                         # rivi nauhan yläreunan kohdalle: kangas ei kaarru nauhan läpi
        d[-5:] = np.r_[np.linspace(L + 52, cuff - 24, 4), cuff]
    Q = np.array([arm.point(th, x, rad(s, th, np.full(m, x))) for x in d])
    Q += (Pt[-1] - Q[0])[None] * smooth(d0 + 60, d0, d)[:, None, None]
    Q[0] = Pt[-1]
    W = np.array([arm.weights(np.full(m, x)) for x in d])
    W[0], W[1] = Wt[-1], lerp(Wt[-1], W[1], .6)
    f = np.array([arm.folds(th, np.full(m, x), cuff) for x in d])
    fl = s == "L"
    rings(part, Q, W, np.clip(.95 + .03 * f, .66, 1), mat, TILE[mat], [0], 30, "hiha", flip=fl)
    return th, fl


def mouth(B, part, s, th, fl, rad, cuff, mat, row=None, bw=24., inner=60., thick=3.):
    """Hihansuu: kirjailtu nauha ja paksu reuna, joka jatkuu sisällä vuorina."""
    arm, m = B.arms[s], len(th)
    pt = lambda x, o: arm.point(th, x, rad(s, th, np.full(m, min(x, cuff))) + o)
    w = lambda x: arm.weights(np.full(m, x))
    if row is not None:
        x0 = cuff - bw
        a, b = pt(x0, 2.6), pt(cuff, 2.6)
        Q = np.array([pt(x0 - .5, -.5), a, (a + b) / 2, b])
        band(part, Q, np.array([w(x0), w(x0), w(cuff - bw / 2), w(cuff)]), np.array([.7, 1, 1, 1])[:, None], row, True, flip=fl, rev=True, width=bw, v=[0, .02, .5, 1])
    Q = np.array([pt(cuff, 2.6 if row is not None else 0), pt(cuff + 2, -thick * .5), pt(cuff, -thick), pt(cuff - inner, -thick - 3)])
    rings(part, Q, np.array([w(cuff)] * 3 + [w(cuff - inner)]), np.array([1, .95, .78, .6])[:, None], mat, TILE[mat], [0], 5, "vuori", flip=fl)


def undersleeve(B, part, s, tint, d0, d1, r0, r1, row=None):
    """Pellavapaidan hihansuu, joka näkyy leveän hihan sisältä ranteeseen asti."""
    arm = B.arms[s]
    old, part.tint = part.tint, tint
    m = 18
    th = np.arange(m) / m
    d = np.r_[np.linspace(d0, d1, 5), d1 + 1.5, d1 - 26]
    sd = B.cfg["seed"] + (s == "L")
    Q, C = [], []
    for i, x in enumerate(d):
        t = smooth(d0, d1, min(x, d1))
        r = lerp(r0, r1, t) + 1.6 * wave(th, sd, (2, 3), (.6, .4)) * t + 1.2 * np.sin(x * .16 + 2 * np.sin(TAU * th)) * (1 - t)
        r = np.maximum(r, arm.skin(th, np.full(m, x)) + 5) - (0, 0, 0, 0, 0, 2.5, 5)[i]
        Q.append(arm.point(th, x, r)), C.append((.62, .85, 1, 1, 1, .8, .6)[i])
    Q, C, W = np.array(Q), np.array(C)[:, None], np.array([arm.weights(np.full(m, x)) for x in d])
    for k, tag in ((slice(0, 5), "pellava"), (slice(4, 7), "vuori")):
        rings(part, Q[k], W[k], C[k], LINEN, TILE[LINEN], [0], 20, tag, flip=s == "L")
    part.tint = old


def skirt_rows(B):
    hem, top = B.cfg["hem"], B.zb - 8
    return np.r_[np.linspace(hem, top - 62, 10 if hem < 400 else 6), top - 28, top - 7, top + 7]


def skirt(B, part, mat=WOOL):
    """Hame vyön alta helmaan ja käännetty reuna."""
    hem, top = B.cfg["hem"], B.zb - 8
    g = lambda z: float(np.clip((top - z) / (top - hem), 0, 1))
    n = len(B.pleat_cols())
    seams = [int(np.argmin(np.abs(B.pleat_cols() - x))) for x in (.12, .38, .62, .88)]
    zs = skirt_rows(B)
    Q, C, W = [], [], []
    for z in zs:
        Q.append(B.row(B.pleat_cols(g(z)), z))
        C.append(np.clip(.87 + .17 * B.crease, .62, 1) * lerp(.62, 1, smooth(-8, 55, top - z)))
        W.append(B.skirt_w(Q[-1]))
    rings(part, np.array(Q), np.array(W), np.array(C), mat, TILE[mat], seams, 40)
    c = B.pleat_cols(1)
    # Käänne lasketaan hameen omista riveistä: uudelleen laskettu rivi osuisi laskoksen pohjassa kankaan jänteen ulkopuolelle.
    e, up = Q[0], lerp(Q[0], Q[1], 22 / (zs[1] - zs[0]))
    N = unit(np.cross(np.roll(e, -1, 0) - np.roll(e, 1, 0), Q[1] - e) * [1, 1, 0])
    N *= np.sign((N * (e - [0, 15, 0])).sum(1).mean())
    N = unit(N + np.roll(N, 1, 0) + np.roll(N, -1, 0))
    Q = np.array([up - N * 7, e - N * 4 - [0, 0, 1], e])
    rings(part, Q, np.array([B.skirt_w(q) for q in Q]), np.array([.6, .8, 1])[:, None], mat, TILE[mat], seams, 8, "reuna")
    return n


def petticoat(B, part, tint, low, high):
    """Alushameen helma: sama laskostus kuin hameessa, mutta oma tiheä aaltoilu näkyvällä osalla."""
    old, part.tint = part.tint, tint
    n = 88
    c = np.arange(n) / n
    Q, C = [], []
    hem = B.cfg["hem"]
    for z, i, r, sh in ((high, 24, 0, .6), (hem + 4, 19, 1.2, .64), (lerp(hem, low, .5), 11, 3.4, .95), (low, 8.5, 4.6, 1), (low + 18, 14, 3, .6)):
        Q.append(B.row(c, z, i, r))
        C.append(sh * np.clip(.92 + .11 * B.crease, .62, 1))
    Q = np.array(Q)
    rings(part, Q, B.skirt_w(Q), np.array(C), LINEN, TILE[LINEN], [0, 22, 44, 66], 25, "pellavahelma")
    part.tint = old


def socks(B, T):
    """Pitkän hameen alta näkyvät nilkat: kolme vinoa kääreen kierrosta kengänvarresta ylös. Ylempää jalkaa ei piirretä."""
    part = Part(T.get("wraps", (.36, .31, .25)))
    n = 11
    th = np.arange(n) / n
    for side, sg in (("L", 1), ("R", -1)):
        Kn, A, shoe = B.b["shin_" + side], B.b["foot_" + side], B.shoe[side]
        ax = lambda z: A + (Kn - A) * ((z - A[2]) / (Kn[2] - A[2]))
        d = np.stack([np.sin(TAU * th) * sg, np.cos(TAU * th), 0 * th], -1)
        s8 = np.array([np.interp(shoe.top - 14, shoe.z, shoe.r[:, k]) for k in range(16)])
        inn = np.interp(th * 16, np.arange(17), np.r_[s8, s8[0]]) - 6
        for i in range(4):
            z0 = 104 + 46 * i
            tilt = 11 * np.sin(TAU * th + (1.2 if i % 2 else -1.0))
            Q = []
            for dz, o in ((0, 1.5), (1, 5), (60, 0)):
                z = z0 + dz + tilt * (i > 0)
                r = np.minimum(inn, 43) + .10 * np.maximum(0, z - 130) + o
                Q.append(np.array([ax(q) for q in z]) + d * r[:, None])
            Q = np.array(Q)
            ft = smooth(120, 86, Q[..., 2])[..., None] * .35
            W = (1 - ft) * P.bone(**{"shin_" + side: 1}) + ft * P.bone(**{"foot_" + side: 1})
            near = np.array([[shoe.w[int(np.argmin(((shoe.v - p) ** 2).sum(1)))] for p in q] for q in Q])
            W = lerp(W, near, smooth(shoe.top + 40, shoe.top + 5, Q[..., 2])[..., None])
            rings(part, Q, W, np.array([.62, 1, .70])[:, None], WRAPS, TILE[WRAPS], [0], 10, "kaare", flip=sg > 0)
    return part


def neck_path(B, ring, m, a=0., b=1., off=0.):
    c = np.linspace(a, b, m, endpoint=b - a < .999)
    return c, B.S(c, ring(c) - off)


def neckband(B, part, U, ring, row, width, m=28, lift=2.6):
    """Kirjailtu nauha pääntien ympäri."""
    c = np.arange(m) / m
    R, V = [], []
    for f, h in ((-.05, .2), (0, lift), (.96, lift), (1, .2)):
        q = [U.on(p, h) for p in B.S(c, ring(c) - f * width)]
        R.append([x[0] for x in q]), V.append([x[2] for x in q])
    R = np.array(R)
    band(part, R, np.array(V), np.array([.75, 1, 1, .7])[:, None], row, True, flip=bool(np.cross(R[2, 1] - R[1, 0], R[2, 0] - R[1, 1])[1] > 0), width=width, v=[0, .02, .98, 1])


def standing(B, part, U, ring, tint, up=7., m=30):
    """Pellavapaidan reuna pääntien sisällä."""
    old, part.tint = part.tint, tint
    c = np.arange(m) / m
    base = B.S(c, ring(c) - 1)
    r = np.array([U.on(p, 0)[2] for p in base])
    inw = unit((base.mean(0) - base) * [1, 1, 0])
    h = up - 5 * np.maximum(0, np.cos(TAU * c)) ** 8 + 1.2 * wave(c, 3, (5, 9), (.6, .5))
    z = np.array([0, 0, 1.])
    G = np.array([base + inw * 1.5 - z * 7, base + inw * 4 + z * h[:, None], base + inw * 7 + z * (h - .5)[:, None], base + inw * 9 - z * 18])
    rings(part, G, np.repeat(r[None], 4, 0), np.array([.65, 1, .9, .6])[:, None], LINEN, TILE[LINEN], [m // 2], 8, "reuna")
    part.tint = old


def girdle(B, part, U, half, mat, row=None, lift=3., n=44, tag="vyo", thick=3.4):
    """Vyö valmiiden kerrosten päällä: säteet akselilta, joten se kiertää myös esiliinan."""
    zb = B.zb
    ax = np.array([0, B.cfg["belt"][2]])
    a = np.arange(n) / n * TAU
    d = np.stack([np.sin(a), -np.cos(a), 0 * a], -1)
    H = np.zeros((1, n))
    for z in (-.7 * half, 0, .7 * half):
        for j in range(n):
            h = U.hit(np.array([*ax, zb + z]) + d[j] * 330, -d[j], 330)
            H[0, j] = max(H[0, j], 330 - h[3] if h else 0)
    r = np.maximum(blur(widest(H, 1, True), 3, True), H - 1)[0] + lift
    part_r = lambda o, z: np.concatenate([ax + d[:, :2] * (r + o)[:, None], np.full((n, 1), zb + z)], 1)
    Q = np.array([part_r(-6, -half + 1), part_r(0, -half), part_r(thick, -half + 1.8), part_r(thick, half - 1.8), part_r(0, half), part_r(-6, half - 1)])
    C = np.array([.6, .75, 1, 1, .75, .62])[:, None]
    w0 = P.bone(hips=1)
    if mat == TRIM:
        band(part, Q, w0, C, row, True, width=2 * half, v=[0, .01, .04, .96, .99, 1])
    else:
        R = np.concatenate([Q, Q[:, :1]], 1)
        part.grid(Q, w0, C, mat, K.flat_uv(R, TILE[mat]), True, False, tag)
    B.belt_r = lambda x: np.interp(x % TAU, np.r_[a, TAU], np.r_[r, r[0]]) + thick
    B.belt_p = lambda x, o=0.: np.array([ax[0] + math.sin(x) * (B.belt_r(x) + o), ax[1] - math.cos(x) * (B.belt_r(x) + o), zb])


def tail(B, part, U, x0, x1, z0, z1, half, row=None, mat=TRIM, fringe=None, lift=3., rows=10, seed=0):
    """Vyön pää, joka roikkuu kerrosten päällä; kudotulla nauhalla hapsut."""
    t = np.linspace(0, 1, rows)
    zs = lerp(z0, z1, t)
    x = lerp(x0, x1, t) + 3.5 * np.sin(t * 5 + seed)
    H, W = [], []
    for a, z in zip(x, zs):
        hs = [U.hit((a + o, -700, z), (0, 1, 0), 700) for o in (-half, 0, half)]
        H.append(max(-h[0][1] for h in hs if h)), W.append(U.at(hs[1][2], hs[1][0]))
    H = np.array(H)[:, None]
    H = np.maximum(blur(H, 3, axis=0), H) + lift                     # raskas pää roikkuu melko suorana
    H = H[:, 0]
    W = blur(np.array(W)[:, None], 2, axis=0)
    prof = [(-1, -2.5), (-.94, 1.6), (.94, 1.6), (1, -2.5)]
    tw = 2.5 * np.sin(t * 4 + 1 + seed)
    Q = np.array([[[x[i] + half * u, -(H[i] + o + tw[i] * u), zs[i]] for u, o in prof] for i in range(rows)])
    if mat == TRIM:
        R = Q.transpose(1, 0, 2)
        band(part, R, np.repeat(W.transpose(1, 0, 2), 4, 0), np.array([.7, 1, 1, .7])[:, None], row, False, flip=outward(R), width=2 * half, v=[0, .03, .97, 1])
    else:
        part.grid(Q, np.repeat(W, 4, 1), np.array([.7, 1, 1, .7]), mat, K.flat_uv(Q, TILE[mat]), False, outward(Q), "vyo")
    if fringe:
        old, part.tint = part.tint, fringe
        rng = np.random.default_rng(seed + 40)
        for u in np.linspace(-.8, .8, 5):
            a = np.array([x[-1] + half * u, -(H[-1] + 1), z1 + 2])
            L = rng.uniform(40, 56)
            q = np.array([[a + [s * 1.9 * k, -.8 * (1 - abs(s)), -L * f] + np.array([rng.uniform(-2, 2) * f, 0, 0]) for s in (-1, 0, 1)] for f, k in ((0, 1), (.5, 1.3), (1, .7))])
            part.tint = fringe if rng.uniform() > .4 else B.cfg["tint"].get("red", fringe)
            part.grid(q, W[-1, 0], np.array([.8, 1, .9])[:, None], WOOL, lambda i, j: (j * .008 + u * .1, i * .04), False, outward(q), "hapsu")
        part.tint = old


def fringes(part, line, W, tint, length, seed, step=2, out=(0, -20)):
    """Hapsut helman verteksien kohdalla."""
    old, part.tint = part.tint, tint
    rng = np.random.default_rng(seed)
    n = len(line)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    for x in np.arange(5, s[-1] - 4, step):
        p = np.array([np.interp(x, s, line[:, k]) for k in range(3)])
        j = int(np.clip(np.searchsorted(s, x), 1, n - 1))
        t = unit(line[j] - line[j - 1])
        L = length * rng.uniform(.8, 1.15)
        sw = rng.uniform(-4, 4)
        q = np.array([[p + t * (s_ * 2.8 * k + sw * f) - np.array([0, 0, L * f]) for s_ in (-1, 1)] for f, k in ((-.12, 1), (.5, 1.15), (1, .4))])
        part.grid(q, W[j], np.array([.75, 1, .9])[:, None], WOOL, lambda i, j_: (j_ * .009 + x * .0017, i * .025), False, outward(q, out), "hapsu")
    part.tint = old


def strap_over(B, part, U, x, z_axis, a0, a1, half, row, n=20, lift=4., lean=0.):
    """Olkain hartian yli: säteet hartian sisältä edestä ylös ja taakse."""
    a = np.radians(np.linspace(a0, a1, n))
    H, W = np.zeros((1, n)), np.zeros((n, len(P.BONES)))
    xs = x + lean * np.sin(np.linspace(0, PI, n))
    o0 = lambda j, o: np.array([xs[j] + o, -8, z_axis])
    D = np.stack([0 * a, -np.cos(a), np.sin(a)], -1)
    for j in range(n):
        for o in (-half, 0, half):
            h = U.hit(o0(j, o) + D[j] * 400, -D[j], 400)
            if h:
                H[0, j] = max(H[0, j], 400 - h[3])
                if o == 0 or W[j].sum() == 0:
                    W[j] = U.at(h[2], h[0])
    r = np.maximum(blur(H, 3), H)[0] + lift
    Q = np.array([[o0(j, half * u) + D[j] * (r[j] + o) for j in range(n)] for u, o in ((-1, -4), (-.94, 0), (.94, 0), (1, -4))])
    f = np.cross(Q[2, 1] - Q[1, 0], Q[2, 0] - Q[1, 1]) @ D[0] < 0
    band(part, Q, np.repeat(blur(W[None], 2), 4, 0), np.array([.68, 1, 1, .68])[:, None], row, False, flip=bool(f), width=2 * half, v=[0, .03, .97, 1])


# ---------- huivi ----------
def veil(B, tint, U, hem, brow=(1643, 1606), side=60., squeeze=.30, row=None, folds=7, amp=17., bw=22., rows=10, jaw=1462, cols=49):
    """Pellavahuivi: kupu ja niskaan laskeutuva osa samalta sileältä pinnalta. Liitos jää otsanauhan alle, sivureuna peittää korvan."""
    part = Part(tint)
    U.raw(B.baseP, B.baseW, head_faces(B, 1440))
    rng = np.random.default_rng(B.cfg["seed"] + 21)
    F = Fan(U, (0, -35), 1712, hem - 30, step=6., lift=6., bridge=2, it=6)
    F.R = blur(F.R, 5, axis=0) + 9 * smooth(1510, 1440, F.z)[:, None]      # olkaimet ja kaulus mahtuvat alle
    n, h = 42, bw / 2
    a = np.arange(n) * 360 / n
    zb = lerp(brow[0], brow[1], .5 - .5 * np.cos(np.radians(a)))
    edge = zb - h - 7
    crease = lambda j, t: (1.6 * np.sin(np.radians(a[j]) * 7 + 2) + 1.2 * np.sin(np.radians(a[j]) * 11)) * smooth(.15, .45, t) * smooth(.8, .55, t)
    Q, W = F.grid(a, F.z[0] - 6., edge, 7, fold=crease, spread=np.array([0, .15, .32, .50, .68, .84, 1]))
    Q[0] = Q[1].mean(0) + [0, 0, 3.5]
    C = np.ones(Q.shape[:2])
    rings(part, Q[1:], W[1:], C[1:], LINEN, TILE[LINEN], [n // 2], 60, "huivi")
    b = part.verts(Q[1], W[1], 1.)
    ct = part.verts(Q[0].mean(0)[None], W[0].mean(0), 1.)
    uv = lambda p: (p[0] / TILE[LINEN], p[1] / TILE[LINEN])
    part.faces([(ct, b + (2 * j + 2) % n, b + 2 * j + 1, b + 2 * j) for j in range(n // 2)],
               [[uv(Q[0][0]), uv(Q[1][(2 * j + 2) % n]), uv(Q[1][2 * j + 1]), uv(Q[1][2 * j])] for j in range(n // 2)], LINEN, "huivi")
    # Etureuna: käännetty paksu reuna otsalla.
    js = sorted([j for j in range(n) if min(a[j], 360 - a[j]) <= side + 10], key=lambda j: (a[j] + 180) % 360)
    e = Q[-1][js]
    d = unit((np.array([0, -35, 0]) - e) * [1, 1, 0])
    E = np.array([e, e + d * 2 - [0, 0, 2.5], e + d * 4.5 + [0, 0, 8]])
    part.grid(E, np.repeat(W[-1][js][None], 3, 0), np.array([1, .95, .85])[:, None], LINEN, K.flat_uv(E, TILE[LINEN]), False, outward(E, (0, -35)), "huivi")
    # Niskaosa: alkaa nauhan alta ja levenee pehmeiksi poimuiksi.
    co = np.linspace(side, 360 - side, cols)
    u = (co - 180) / (180 - side)
    ph = TAU * folds * (np.linspace(0, 1, cols) + .018 * np.sin(np.linspace(0, 1, cols) * 9 + rng.uniform(0, 6)))
    zt = np.interp(co, np.r_[a, 360], np.r_[zb, zb[0]])
    turn = lambda a_, t: 180 + (a_ - 180) * (1 - squeeze * smooth(.25, 1., t))
    low = hem + (jaw - hem) * np.abs(u) ** 2.4 + 3 * np.sin(ph)
    fd = lambda j, t: 2 + smooth(0, .5, t) * (.6 + .4 * t) * amp * (.5 + .5 * np.sin(ph[j])) * smooth(1, .8, abs(u[j]))
    Q1, W1 = F.grid(co, zt + h - 3, zt - h - 4, 3, fold=lambda j, t: 2 + 0 * t)
    Q2, W2 = F.grid(co, zt - h - 4, low, rows, turn, fd)
    s = Sheet(np.concatenate([Q1, Q2[1:]]), np.concatenate([W1, W2[1:]]), (0, -35))
    sh = .87 + .13 * np.sin(ph)[None] * smooth(.2, .6, np.linspace(0, 1, rows + 2))[:, None]
    s.cloth(part, LINEN, sh, "huivi", "lrb", 60, 3.5)
    if row is not None:                                        # otsanauha: jokainen rivi omalla säteellään kankaan päällä
        r = lambda dz, o: (lambda R_: np.stack([np.sin(np.radians(a)) * R_, -35 - np.cos(np.radians(a)) * R_, zb + dz], -1))(F.look(F.R, a, zb + dz) + 2 + o)
        G = np.array([r(-h - .5, -1), r(-h, 2.8), r(0, 3.4), r(h, 2.8), r(h + .5, -3.5)])
        band(part, G, P.bone(head=1), np.array([.8, 1, 1, 1, .8])[:, None], row, True, width=bw, v=[0, .02, .5, .98, 1])
    return part


def head_faces(B, z0, hair=True):
    """Päälaen iho ja hiukset ilman poistettavia kappaleita."""
    gone = {f for c in B.drop for f in c.faces}
    names = [m.name.split(".")[0] for m in B.base.data.materials]
    return [tuple(p.vertices) for p in B.base.data.polygons if p.index not in gone and names[p.material_index] in (("C_Hair", "C_Skin") if hair else ("C_Skin",)) and B.baseP[list(p.vertices), 2].min() > z0]


# ---------- hahmot ----------
def cuffed(B, cuff, wide=None, slim=.75):
    """Hihan säde: vanhan hihan muoto tasattuna, rypyt ja haluttaessa kelloksi levenevä kyynärvarsi."""
    def rad(s, th, d):
        arm = B.arms[s]
        th, d = np.broadcast_arrays(np.asarray(th, float), np.asarray(d, float))
        L = arm.Lu
        old = arm.radius(th, np.minimum(d, arm.end - 30))
        mean = arm.radius(np.arange(24) / 24, np.minimum(d, arm.end - 30)[..., None]).mean(-1)
        hang = 5 * np.maximum(0, np.cos(TAU * th)) * smooth(60, 160, d)
        r = lerp(mean, old, slim) - 6 + hang
        if wide:
            w = smooth(L - 90, cuff[s], d)
            r = lerp(r, wide + 8 * np.sin(TAU * (th - .5)) + 3 * np.sin(TAU * (3 * th + .1)), w)
        r = r + arm.folds(th, d, cuff[s])
        return np.maximum(r, arm.skin(th, d) + 6)
    return rad


def dress(B, T, cuff, rad, ring, row, bw, under=None):
    """Pitkä villamekko: yläosa, hihat, hame ja pellavan reunat."""
    part = Part(T["wool"])
    ends, _ = upper(B, part, WOOL, ring, rad)
    for s in "LR":
        th, fl = sleeve(B, part, s, ends[s], rad, cuff[s], WOOL)
        mouth(B, part, s, th, fl, rad, cuff[s], WOOL, row, bw)
    skirt(B, part)
    return part


def emanta(B, T):
    L = B.arms["L"].Lu
    cuff = dict(L=L + 160, R=L + 156)
    rad = cuffed(B, cuff, wide=70)
    ring = lambda c: B.S1 - 16 - 20 * np.maximum(0, np.cos(TAU * np.asarray(c))) ** 4
    d = dress(B, T, cuff, rad, ring, KULTA, 24)
    K.cavity(d, WOOL, .05)
    lin = Part(T["linen"])
    for s in "LR":
        undersleeve(B, lin, s, T["linen"], cuff[s] - 70, L + 226, 47, 42)
    petticoat(B, lin, T["linen"], 116, 262)
    # Paidan etumus esiliinan yläreunan ja kaulan välissä.
    U = Under(d)
    c = np.linspace(-.115, .115, 13)
    s1, s0 = ring(c) + 1, np.full(13, B.s_at(1338.))
    G = np.array([[U.on(p, 2.) for p in B.S(c, lerp(s1, s0, f))] for f in np.linspace(0, 1, 7)], object)
    s = Sheet(np.array([[q[0] for q in r] for r in G]), np.array([[q[2] for q in r] for r in G]))
    s.cloth(lin, LINEN, np.array([1, 1, 1, .98, .95, .85, .7])[:, None], "pellava", "", 30)
    U.add(lin, ["pellava"])
    neckband(B, lin, U, ring, NELIO, 21)
    standing(B, lin, U, ring, T["linen"], 5)
    over = Part(T["red"])
    zb = B.zb
    half = lambda z: np.interp(z, [346, 700, zb - 20, zb + 20, 1180, 1375], [206, 150, 98, 96, 112, 91])
    low = [z for z in skirt_rows(B)[::-1] if 330 < z < zb - 12]
    zs = np.r_[1372, 1350, 1318, 1280, 1235, 1190, 1140, 1098, zb + 34, zb + 14, low]
    f = lambda u, z: 7 * smooth(zb - 40, 600, z) * (.5 + .5 * np.sin(TAU * (2.6 * u + .1 + .10 * np.sin(z * .006)))) * (1 - .4 * np.abs(u))
    front = panel(U, zs, half, -1, 7, folds=f)
    front.cloth(over, WOOL, 1., "esiliina", "lrbt", 60)
    half_b = lambda z: np.interp(z, [346, 700, zb - 20, zb + 20, 1300], [206, 156, 104, 102, 96])
    zs = np.r_[1318, 1285, 1235, 1180, 1125, 1090, zb + 30, zb + 12, low]
    f = lambda u, z: 7 * smooth(zb - 40, 600, z) * (.5 + .5 * np.sin(TAU * (2.3 * u + .4 + .10 * np.sin(z * .005))))
    back = panel(U, zs, half_b, 1, 7, n=15, folds=f)
    back.cloth(over, WOOL, 1., "esiliina", "lrbt", 60)
    K.cavity(over, WOOL)
    for p in (front, back):
        for e in "lr":
            p.trim(over, e, 17, KULTA)
        p.trim(over, "b", 36, KULTA, lift=2.8)
    front.trim(over, "t", 22, KULTA, lift=2.8)
    U.add(over)
    for x in (82, -82):
        strap_over(B, over, U, x, 1322., 24, 178, 14, KULTA, lean=6 * np.sign(x))
    sash = Part(T["belt"])
    girdle(B, sash, waist(d, over), 16, TRIM, KULTA)
    U2 = Under(d, over, sash)
    tail(B, sash, U2, 22, 14, zb - 4, 690, 15, KULTA, fringe=(.50, .30, .10), seed=1)
    tail(B, sash, U2, 52, 60, zb - 4, 740, 15, KULTA, fringe=(.50, .30, .10), seed=2)
    knot(B, sash, .20)
    U3 = Under(d, over)
    return dict(dress=d, linen=lin, apron=over, sash=sash, legs=socks(B, T), knife=K.knife(B, T, joined(d, over), .100), key=key(B, U3, -62, zb - 14), veil=veil(B, T["linen"], U3, 1262, row=NELIO, rows=9))


def waist(*parts):
    """Kerrokset ilman hihoja: riippuva käsivarsi ei saa leventää vyötä."""
    U = Under()
    for p in parts:
        U.add(p, [t for t in set(p.T) if t not in ("hiha", "vuori", "nauha", "hartia", "kaare")])
    return U


def joined(*parts):
    """Osat yhtenä pintana K.knife-funktiolle, joka sovittaa puukon kankaan päälle."""
    n, F, X = 0, [], []
    for p in parts:
        X.append(p.arrays()[0])
        F += [tuple(i + n for i in f) for f, t in zip(p.F, p.T) if t not in ("hiha", "hartia", "vuori", "kaare")]
        n += len(X[-1])
    A = np.concatenate(X)
    return NS(arrays=lambda: (A,), F=F)


def key(B, U, x, z):
    """Avain nahkanyörissä vyöltä: rengas, varsi ja kaksihampainen lehti esiliinan pinnalla."""
    part = Part((.62, .60, .60))
    H = [h[0][1] for h in (U.hit((x + o, -700, z - dz), (0, 1, 0), 700) for o in (-16, 0, 16) for dz in (20, 60, 100, 150)) if h]
    y = min(H) - 5
    w = U.at(*(lambda h: (h[2], h[0]))(U.hit((x, -700, z - 80), (0, 1, 0), 700)))
    c = np.array([x, y, z - 50.])

    def rod(p, q, r, m=6):
        d = unit(q - p)
        e1 = unit(np.cross(d, [0, 1., 0]))
        e2 = np.cross(d, e1)
        a = np.arange(m) / m * TAU
        part.grid(np.array([[o + (e1 * math.cos(b) + e2 * math.sin(b)) * r for b in a] for o in (p, q)]), w, 1., BRONZE, lambda i, j: (i * .3, j * .02), True, False, "avain")
    a, b = np.arange(16) / 16 * TAU, np.arange(6) / 6 * TAU
    Q = np.array([[c + [math.cos(t) * (20 + 3.4 * math.cos(v)), 3.4 * math.sin(v), math.sin(t) * (20 + 3.4 * math.cos(v))] for t in a] for v in np.r_[b, 0]])
    part.grid(Q, w, 1., BRONZE, lambda i, j: (j * .05, i * .02), True, False, "avain")
    rod(c - [0, 0, 20], c - [0, 0, 106], 4.2)
    for dz in (84, 98):
        rod(c - [0, 0, dz], c + [19, 0, -dz], 3.4, 4)
    rod(c + [19, 0, -80], c + [19, 0, -103], 3.2, 4)
    part.tint = B.cfg["tint"]["belt"]
    top = B.belt_p(math.atan2(x, 150), 2)
    for o in (-2.5, 2.5):
        p = np.array([c + [o, -3.5, 21], c + [o, 1, 45], [x + o, top[1] - 1, z + 14]])
        part.grid(np.array([p + [k, 0, 0] for k in (-1.8, 1.8)]), w, 1., LEATHER, lambda i, j: (i * .01, j * .1), False, True, "nyori")
    return part


def knot(B, part, ang, r=17.):
    """Vyön solmu: pyöreähkö pullea nauhalenkki vyön päällä."""
    p = B.belt_p(ang, 1)
    nn = unit(np.array([math.sin(ang), -math.cos(ang), 0]))
    tt = np.cross([0, 0, 1.], nn)
    Q = []
    for u in np.linspace(-1, 1, 7):
        w = math.sqrt(max(0, 1 - u * u))
        Q.append([p + tt * u * r * 1.25 + nn * (10 * w * math.sin(v) - 2) + np.array([0, 0, 1.]) * (r * (.55 + .45 * w) * math.cos(v)) for v in np.linspace(0, PI, 6)])
    Q = np.array(Q).transpose(1, 0, 2)
    band(part, Q, P.bone(hips=1), np.array([.65, .9, 1, 1, .9, .65])[:, None], KULTA, False, flip=outward(Q), width=40.)


def disc(B, U, x, z, R, push=0., m=14):
    """Pyöreä kupurasolki kankaan päällä."""
    part = Part((1, 1, 1))
    q, n, w = U.on(np.array([x, -300, z]) if push is None else U.hit((x, -700, z), (0, 1, 0), 700)[0], 1.5 + (push or 0))
    n = unit(n * [1, 1, .5])
    e1 = unit(np.cross([0, 0, 1.], n))
    e2 = np.cross(n, e1)
    a = np.arange(m) / m * TAU
    prof = [(R * .97, -4), (R, 1), (R * .9, 3.2), (R * .8, 2.2), (R * .72, 3.6), (R * .4, 7), (R * .34, 6.2), (R * .22, 9), (R * .02, 10)]
    G = np.array([[q + (e1 * math.cos(b) + e2 * math.sin(b)) * r + n * h for b in a] for r, h in prof])
    part.grid(G, w, np.array([.6, 1, 1, .62, .85, 1, .65, 1, 1])[:, None], BRONZE, lambda i, j: (.3 + prof[i][0] * .004 * math.cos(j / m * TAU), .3 + prof[i][0] * .004 * math.sin(j / m * TAU)), True, False, "solki")
    return part


def ribbon(part, U, pts, half, mat, row=None, n=26, lift=3., free=False):
    """Hihna tai nauha kankaan pintaa pitkin annettujen pisteiden kautta."""
    pts = np.array(pts, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    t = np.linspace(0, s[-1], n)
    p = blur(np.stack([np.interp(t, s, pts[:, k]) for k in range(3)], -1), 2, axis=0)
    c = [U.on(x, lift) for x in p]
    q, N, W = (np.array([x[k] for x in c]) for k in range(3))
    if free:                                                   # päät lähtevät kankaasta viinille
        t = smooth(24, 60, np.linalg.norm(q - p, axis=1))[:, None]
        q, W = lerp(q, p, t), lerp(W, P.bone(chest=.7, spine=.3), t)
    for _ in range(3):                                         # kireä hihna silottuu, mutta ei uppoa kankaaseen
        q2 = blur(q, 2, axis=0)
        q = q2 + N * np.maximum(0, ((q - q2) * N).sum(1))[:, None]
        N = unit(blur(N, 1, axis=0))
    for i, x in enumerate(q):
        o, n_, _ = U.on(x, 0)
        if np.linalg.norm(x - o) < 24:
            q[i] = x + n_ * max(0, lift - (x - o) @ n_)
    T = unit(np.gradient(q, axis=0))
    S = unit(np.cross(N, T))
    Q = np.array([q + S * half * u + N * o for u, o in ((-1, -4), (-.94, 0), (.94, 0), (1, -4))])
    W = np.repeat(blur(W[:, None], 2, axis=0).transpose(1, 0, 2), 4, 0)
    f = np.einsum("ij,ij->", np.cross(Q[2, 1:] - Q[1, :-1], Q[2, :-1] - Q[1, 1:]), N[1:]) < 0
    C = np.array([.66, 1, 1, .66])[:, None]
    if mat == TRIM:
        band(part, Q, W, C, row, False, flip=bool(f), width=2 * half, v=[0, .03, .97, 1])
    else:
        part.grid(Q, W, C, mat, K.flat_uv(Q, TILE[mat]), False, bool(f), "hihna")


def rolled(B, part, s, end, rad, d1, mat):
    """Ylös kääritty hiha: kaksi päällekkäistä pulleaa käännettä kyynärpään alla."""
    th, fl = sleeve(B, part, s, end, rad, d1, mat, rows=3)
    arm, m = B.arms[s], len(th)
    wob = 1.6 * np.sin(TAU * (2 * th + .2)) + 1.2 * np.sin(TAU * (5 * th))
    prof = [(0, 0, .62), (-3, 6, .8), (3, 12, 1), (15, 14, 1), (25, 11, .9), (27, 7, .62), (25, 11, .8), (32, 15.5, 1), (43, 14, 1), (51, 7, .9), (51, 0, .72), (40, -6, .6)]
    Q = np.array([arm.point(th, d1 + x + wob * (i > 1), rad(s, th, np.full(m, d1)) + o + wob * .7) for i, (x, o, _) in enumerate(prof)])
    W = np.array([arm.weights(np.full(m, d1 + x)) for x, _, _ in prof])
    rings(part, Q, W, np.array([p[2] for p in prof])[:, None], mat, TILE[mat], [0], 20, "kaare", flip=fl)


def nainen_arki(B, T):
    L = B.arms["L"].Lu
    cuff = dict(L=L + 46, R=L + 52)
    base = cuffed(B, dict(L=L + 190, R=L + 190))
    rad = lambda s, th, d: base(s, th, d) - 2
    d, lin = Part(T["vest"]), Part(T["linen"])
    front = lambda c: np.maximum(0, np.cos(TAU * np.asarray(c)))
    vest = lambda c: B.S1 - 34 - 44 * front(c) ** 3
    ring = lambda c: B.S1 - 4 - 22 * front(c) ** 4
    ends, loops = upper(B, d, WOOL, vest, rad, sleeve_mat=(LINEN, T["linen"]))
    old = d.tint
    U0 = Under().add(d, ["runko", "hartia"])
    for s in "LR":
        d.tint = T["linen"]
        rolled(B, d, s, ends[s], rad, cuff[s], LINEN)
        # Liivin kädentie: paksu käännetty reuna, jonka alta paidan hiha lähtee.
        d.tint = old
        X, WX, _ = loops[s]
        sg = B.arms[s].sg
        ctr = X.mean(0)
        o = unit((X - ctr) * [0, 1, 1])
        at = lambda d_, l_: np.array([U0.on(x, l_)[0] for x in X - [sg * d_, 0, 0] + o * 4])
        Q = np.array([at(13, 1.), at(9, 5.), X + o * 5.5 + [sg * 3, 0, 0], X + o * 4 + [sg * 7, 0, 0], X - o * 1.5 + [sg * 4, 0, 0]])
        fl = np.einsum("ij,ij->", np.cross(np.roll(Q[2], -1, 0) - Q[1], Q[2] - np.roll(Q[1], -1, 0)), o) < 0
        rings(d, Q, np.repeat(WX[None], 5, 0), np.array([.75, 1, 1, .85, .6])[:, None], WOOL, TILE[WOOL], [0], 12, "vuori", flip=bool(fl))
    d.tint = T["wool"]
    skirt(B, d)
    K.cavity(d, WOOL, .05)
    # Paidan yläosa liivin kaula-aukossa.
    m = 32
    c = np.arange(m) / m
    G = np.array([B.S(c, lerp(vest(c) - 16, ring(c), f), o) for f, o in ((0, -5), (.3, -1.5), (.65, .5), (1, 0))])
    W = np.array([B.torso_w(c, lerp(vest(c) - 16, ring(c), f)) for f in (0, .3, .65, 1)])
    rings(lin, G, W, np.array([.6, .82, 1, 1])[:, None], LINEN, TILE[LINEN], [0, m // 2], 40, "pellava")
    U = Under(d, lin)
    standing(B, lin, U, ring, T["linen"], 7, m)
    apron = Part(T["apron"])
    zb = B.zb
    low = [z for z in skirt_rows(B)[::-1] if 400 < z < zb - 12]
    zs = np.r_[zb + 13, zb - 3, low]
    half = lambda z: np.interp(z, [low[-1], 700, zb], [212, 168, 92])
    f = lambda u, z: 8 * smooth(zb - 30, 700, z) * (.5 + .5 * np.sin(TAU * (2.8 * u + .2 + .12 * np.sin(z * .007)))) + 3 * pulse(z - zb + 40, 30) * np.cos(TAU * 5 * u)
    ap = panel(U, zs, half, -1, 7, folds=f)
    sh = np.ones(len(zs))
    ap.cloth(apron, LINEN, sh[:, None], "esiliina", "lrb", 60)
    for e, w in (("b", 26), ("l", 11), ("r", 11)):             # ommeltu päärme
        hemmed(apron, ap, e, w)
    K.cavity(apron, LINEN)
    belt = Part(T["belt"])
    girdle(B, belt, waist(d, apron), 14, LEATHER)
    U2 = Under(d, apron, belt)
    tail(B, belt, U2, 30, 44, zb + 2, 775, 12.5, mat=LEATHER, seed=3, rows=8)
    p = B.belt_p(.17, 0)
    g = np.array([[p + [x, -o, z] for x in (-9, -8, 8, 9)] for z, o in ((-17, -5), (-17, 5), (-10, 7), (10, 7), (17, 5), (17, -5))])
    belt.grid(g, P.bone(hips=1), np.array([.7, .8, 1, 1, .9, .7])[:, None], LEATHER, K.flat_uv(g, TILE[LEATHER]), False, outward(g), "vyo")
    return dict(dress=d, linen=lin, apron=apron, sash=belt, legs=socks(B, T), scarf=veil(B, T["scarf"], Under(d), 1478, side=78., squeeze=.5, row=K.RAITA, folds=5, amp=10., bw=19., rows=6, jaw=1520, cols=31), knife=K.knife(B, T, joined(d, apron), .108), pin=disc(B, U, 0, B.S(np.array(0.), ring(0.))[2] - 12, 13))


def hemmed(part, sheet, side, width):
    """Taitettu ja ommeltu päärme: samaa kangasta, 1,2 mm koholla."""
    Q = sheet.Q
    n = Q.shape[0 if side in "lr" else 1]
    s = np.linspace(0, 1, n)
    span = np.linalg.norm(np.diff(Q, axis=1 if side in "lr" else 0), axis=-1).sum(1 if side in "lr" else 0)
    sp = np.interp(s, np.linspace(0, 1, len(span)), span)
    R, V = [], []
    for f, h in ((0, .1), (.05, 1.5), (.93, 1.5), (1, .1)):
        d = f * width / sp
        d = d if side in "lt" else 1 - d
        q, w = sheet.at(s, d, h) if side in "lr" else sheet.at(d, s, h)
        R.append(q), V.append(w)
    R = np.array(R)
    part.grid(R, np.array(V), np.array([1, 1, 1, .66])[:, None], LINEN, K.flat_uv(R, TILE[LINEN]), False, outward(R, sheet.ctr), "paarme")


def emanta_markkina(B, T):
    L = B.arms["L"].Lu
    cuff = dict(L=L + 196, R=L + 192)
    rad = cuffed(B, cuff, wide=53)
    ring = lambda c: B.S1 - 8 - 20 * np.maximum(0, np.cos(TAU * np.asarray(c))) ** 4
    d = dress(B, T, cuff, rad, ring, SPIRAALI, 24)
    K.cavity(d, WOOL, .05)
    lin = Part(T["linen"])
    for s in "LR":
        undersleeve(B, lin, s, T["linen"], cuff[s] - 40, L + 226, 42, 41)
    petticoat(B, lin, T["linen"], 116, 262)
    U = Under(d)
    neckband(B, lin, U, ring, SPIRAALI, 20)
    standing(B, lin, U, ring, T["linen"], 6)
    apron = Part(T["apron"])
    zb = B.zb
    low = [z for z in skirt_rows(B)[::-1] if 400 < z < zb - 12]
    zs = np.r_[zb + 13, zb - 3, low]
    half = lambda z: np.interp(z, [low[-1], 700, zb], [200, 160, 96])
    f = lambda u, z: 7 * smooth(zb - 30, 700, z) * (.5 + .5 * np.sin(TAU * (2.6 * u + .3 + .10 * np.sin(z * .006))))
    ap = panel(U, zs, half, -1, 7, folds=f)
    ap.cloth(apron, WOOL, 1., "esiliina", "lrb", 60)
    K.cavity(apron, WOOL)
    for e in "lr":
        ap.trim(apron, e, 20, SPIRAALI)
    ap.trim(apron, "b", 40, SPIRAALI, lift=2.8)
    sash = Part(T["belt"])
    girdle(B, sash, waist(d, apron), 17, TRIM, NELIO)
    plates(B, sash, [-.75, -.52, -.30, .30, .52, .75])
    buckle = disc(B, NS(on=lambda x, l: (B.belt_p(0, 1), np.array([0, -1., 0]), P.bone(hips=1))), 0, zb, 23, None, 12)
    # Hartiaviitta: auki edestä, takana pisin; laskokset levenevät hartioilta alas.
    F = Fan(Under(d), (0, 12), 1452, 930, step=6., lift=8., bridge=2, it=3, arms=True)
    n = 43
    a = np.linspace(9, 351, n)
    b = np.radians(a)
    top = F.look(F.top[None].repeat(len(F.z), 0), a, np.full(n, F.z[0])) - 4
    hem = 1085 - 118 * smooth(.35, 1., .5 - .5 * np.cos(b)) + 8 * np.sin(5 * b)
    rng = np.random.default_rng(B.cfg["seed"])
    ph = np.cumsum(rng.uniform(.6, 1.5, n))
    ph = ph / ph[-1] * 9 * TAU
    turn = lambda a_, t: 180 + (a_ - 180) * (1 - .21 * smooth(.03, .33, t) - .03 * t)
    fold = lambda j, t: smooth(.12, .8, t) * 15 * (.8 * np.sin(ph[j]) + .6)
    Q, W = F.grid(a, top, hem, 11, turn, fold)
    cape = Part(T["red"])
    s = Sheet(Q, W, (0, 12))
    s.cloth(cape, WOOL, np.clip(.92 + .11 * np.sin(ph)[None] * np.linspace(0, 1, 11)[:, None], .64, 1), "viitta", "lrbt", 80, 4.)
    for e in "lr":
        s.trim(cape, e, 19, SPIRAALI)
    s.trim(cape, "b", 30, SPIRAALI)
    s.trim(cape, "t", 15, SPIRAALI)
    fringes(cape, s.Q[-1], s.W[-1], T["red"], 34, 5, 11., (0, 12))
    U3 = Under(d, cape)
    return dict(dress=d, linen=lin, apron=apron, sash=sash, buckle=buckle, legs=socks(B, T), cape=cape, knife=K.knife(B, T, joined(d, apron), .108),
                pin=clasp(B, s), veil=veil(B, T["linen"], U3, 1335, row=SPIRAALI, amp=15., rows=7, cols=37, folds=6))


def plates(B, part, angs):
    """Pronssihelat kudotulla vyöllä: pienet pyöristetyt levyt nauhan pinnassa kiinni."""
    old, part.tint = part.tint, (1, 1, 1)
    for t in angs:
        g = np.array([[B.belt_p(t + x / 200, o + 1) + [0, 0, z] for x, o in ((-6, -2), (-5, 2.4), (5, 2.4), (6, -2))] for z in (-15, 15)])
        g = np.concatenate([g[:1] * [1, 1, 1] - [0, 0, 1.5], g, g[1:] + [0, 0, 1.5]])
        for k in (0, 3):
            g[k] = [B.belt_p(t + x / 200, -2) + [0, 0, -16.5 if k == 0 else 16.5] for x in (-6, -5, 5, 6)]
        part.grid(g, P.bone(hips=1), np.array([.75, 1, 1, .75])[:, None], BRONZE, K.flat_uv(g, .5), False, outward(g), "hela")
    part.tint = old


def clasp(B, s):
    """Viitan solki kaulalla: kupurasolki, joka kiinnittää viitan reunat toisiinsa."""
    p, q = s.Q[0, 0] - [0, 0, 13], s.Q[0, -1] - [0, 0, 13]
    U = NS(hit=lambda *a: [np.array([0, min(p[1], q[1]) - 9, (p[2] + q[2]) / 2])], on=lambda x, l: (x + [0, -l, 0], np.array([0, -1., .25]), (s.W[1, 0] + s.W[1, -1]) / 2))
    return disc(B, U, 0, 0, 25)


def jousineito(B, T):
    L = B.arms["L"].Lu
    cuff = dict(L=L + 214, R=L + 210)
    rad = cuffed(B, cuff, wide=52)
    ring = lambda c: B.S1 - 8 - 46 * np.maximum(0, np.cos(TAU * np.asarray(c))) ** 6
    d = dress(B, T, cuff, rad, ring, SIKSAK, 24)
    K.cavity(d, WOOL, .05)
    # Siksaknauha helmassa samoilla sarakkeilla kuin laskokset.
    zs = skirt_rows(B)
    hem, top = B.cfg["hem"], B.zb - 8
    g = lambda z: float(np.clip((top - z) / (top - hem), 0, 1))
    A, C = B.row(B.pleat_cols(g(zs[0])), zs[0]), B.row(B.pleat_cols(g(zs[1])), zs[1])
    N = unit(np.cross(np.roll(A, -1, 0) - np.roll(A, 1, 0), C - A))
    h = np.linalg.norm(C - A, axis=1).mean()
    Q = np.array([lerp(A, C, m / h) + N * o for m, o in ((-1, -.5), (1, 2.6), (31, 2.6), (32, .2))])
    band(d, Q, B.skirt_w(Q), np.array([.7, 1, 1, .7])[:, None], SIKSAK, True, width=32, v=[0, .03, .97, 1])
    lin = Part(T["shirt"])
    for s in "LR":
        undersleeve(B, lin, s, T["shirt"], cuff[s] - 22, L + 238, 38, 38)
    U = Under(d)
    neckband(B, lin, U, ring, SIKSAK, 25)
    standing(B, lin, U, ring, T["shirt"], 5)
    # Vino reunanauha kaulukselta vyölle.
    ribbon(lin, U, [(46, -78, 1428), (26, -125, 1345), (0, -165, 1240), (-13, -172, 1196)], 12.5, TRIM, SIKSAK, 30, 4.)
    dark = Part(T["dark"])
    pleated_hem(B, dark, 690, 578)
    # Viinin hihna: oikean olan yli rinnan poikki vasempaan kylkeen ja selkään.
    strap = Part(T["belt"])
    V = waist(d)
    quiver, dy = viini(B, V, T)
    ribbon(strap, V, [(-138, 182 + dy, 1418), (-118, 120, 1428), (-104, 55, 1432), (-98, 0, 1450), (-90, -70, 1410), (-50, -150, 1320), (20, -180, 1230), (95, -140, 1140), (150, -40, 1095), (130, 50, 1085), (92, 100, 1085), (58, 158 + dy, 1078)], 10, LEATHER, None, 40, 4.5, True)
    # Pliseerattu hartiaviitta vasemmalla olalla.
    U = Under(d, strap)
    F = Fan(U, (42, 6), 1452, 1130, -30., 210., step=6., lift=10., bridge=2, it=3, arms=True)
    k = 17
    e = np.linspace(-4, 184, k + 1)
    a = np.concatenate([lerp(x, y, np.array([0, .30, .62])) for x, y in zip(e, e[1:])] + [[e[-1]]])
    saw = np.concatenate([np.tile([-.5, 1., .25], k), [-.5]])
    n = len(a)
    top_ = F.look(F.top[None].repeat(len(F.z), 0), a, np.full(n, F.z[0])) - 3
    low = np.interp(a, [-4, 40, 95, 150, 184], [1262, 1222, 1196, 1202, 1190]) + 2.5 * saw
    turn = lambda x, t: x + 16 * smooth(60, -4, x) * t
    Q, W = F.grid(a, top_, low, 10, turn, lambda j, t: (3 + 9 * smooth(.05, .9, t)) * (.5 + .5 * saw[j]))
    cape = Part(T["dark"])
    s = Sheet(Q, W, (42, 6))
    s.cloth(cape, WOOL, np.clip(.84 + .18 * saw, .62, 1)[None], "viitta", "lrbt", 260, 3.5)
    ring_pin(B, cape, s)
    return dict(tunic=d, linen=lin, pleats=dark, legs=soothe(K.legs(B, T), "housut"), quiver=quiver, belt=K.belt(B, T, 14.), strap=strap, cape=cape, hat=roomy(B, K.hat(B, T)), knife=K.knife(B, T, d, -.098))


def soothe(part, tag, it=3):
    """Tasoittaa housun pussituksen terävät harjat; saumojen kaksoisverteksit pysyvät yhdessä."""
    X = np.concatenate(part.P)
    _, k = np.unique(np.round(X, 2), axis=0, return_inverse=True)
    k = k.ravel()
    F = [f for f, t in zip(part.F, part.T) if t == tag]
    E = {tuple(sorted((k[a], k[b]))) for f in F for a, b in zip(f, f[1:] + f[:1])}
    E = np.array([e for e in E if e[0] != e[1]])
    m = k.max() + 1
    Y = np.zeros((m, 3))
    Y[k] = X
    deg = np.bincount(E.ravel(), minlength=m)
    for _ in range(it):
        A = np.zeros((m, 3))
        np.add.at(A, E[:, 0], Y[E[:, 1]]), np.add.at(A, E[:, 1], Y[E[:, 0]])
        use = deg > 3
        Y[use] = lerp(Y[use], A[use] / deg[use, None], .55)
    i = 0
    for q in part.P:
        q[:] = Y[k[i:i + len(q)]]
        i += len(q)
    return part


def viini(B, U, T):
    """Viini uudelleen selkää vasten: nahkaputki vanhan akselilla, vanhat nuolet siirtyvät mukana. Palauttaa osan ja y-siirtymän."""
    part = Part(T["belt"])
    w = P.bone(chest=.7, spine=.3)
    tube = min((c for c in B.comps if c.mat == "C_Leather"), key=lambda c: np.linalg.norm(c.mid - [-34, 205, 1232]))
    me = B.base.data
    V = B.baseP[sorted({i for f in tube.faces for i in me.polygons[f].vertices})]
    c = V.mean(0)
    ax = np.linalg.svd(V - c)[2][0]
    ax *= np.sign(ax[2])
    t = (V - c) @ ax
    R = np.percentile(np.linalg.norm(V - c - t[:, None] * ax, axis=1), 80)
    e1 = unit(np.cross(ax, [0, 1., 0]))
    e2 = np.cross(ax, e1)
    b = np.arange(11) / 11 * TAU
    circle = lambda x, r: c + ax * x + (e1 * np.cos(b)[:, None] + e2 * np.sin(b)[:, None]) * r
    lo, hi = t.min(), t.max()
    dy = -300.
    for x in np.linspace(lo, hi, 12):                          # niin lähelle kuin kankaaseen osumatta pääsee
        for p in circle(x, R + 3):
            h = U.hit(p + [0, 300, 0], (0, -1, 0), 700)
            if h:
                dy = max(dy, h[0][1] - p[1])
    d = np.array([0, dy + 2, 0])
    prof = [(lo, 1, .55), (lo, R * .9, .7), (lo + 6, R, 1), (lo + 40, R, .8), (lo + 42, R + 2.5, 1), (lo + 60, R + 2.5, 1), (lo + 62, R, .8), (lerp(lo, hi, .5), R * 1.03, 1), (hi - 34, R * 1.05, .8),
            (hi - 32, R * 1.05 + 3, 1), (hi - 2, R * 1.05 + 3, 1), (hi, R, .8), (hi - 14, R * .9, .35), (hi - 14, 1, .25)]
    Q = np.array([circle(x, r) + d for x, r, _ in prof])
    v = np.r_[0, np.cumsum([math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(prof, prof[1:])])]
    part.grid(Q, w, np.array([p[2] for p in prof])[:, None], LEATHER, lambda i, j: (j / 11 * TAU * R / TILE[LEATHER], v[i] / TILE[LEATHER]), True, False, "viini")
    for k, m_, tint, lim in (("C_Wood", LEATHER, (.60, .78, .62), 300), ("C_Plain", LINEN, (.80, .76, .66), 1000)):
        part.tint = tint
        for o in B.comps:
            if o.mat != k or o.mid[1] < 150 or o.mid[2] < 1400:
                continue
            for f in o.faces:
                vs = list(me.polygons[f].vertices)
                n0 = part.verts(B.baseP[vs] + d, w, 1.)
                part.faces([tuple(range(n0, n0 + len(vs)))], [[(float(B.baseP[q][0]) / 300, float(B.baseP[q][2]) / 300) for q in vs]], m_, "nuoli")
    part.tint = T["belt"]
    return part, dy + 2


def roomy(B, part):
    """Lakki väljemmäksi tukan kohdalta: naisen niskatukka on lakin reunaa leveämpi."""
    U = Under().raw(B.baseP, B.baseW, [f for f in B.faces("C_Hair", "C_Skin") if B.baseP[list(f), 2].min() > 1500])
    F = Fan(U, (0, -45), 1705, 1540, step=6., lift=5., bridge=1, it=2, hang=0.)
    k = 0
    for Q in part.P:
        a = np.degrees(np.arctan2(Q[:, 0], -(Q[:, 1] + 45))) % 360
        rho = np.hypot(Q[:, 0], Q[:, 1] + 45)
        want = F.look(F.R, a, np.clip(Q[:, 2], 1545, 1700)) + 5 + np.clip((rho - 100) * .06, 0, 3)
        f = np.where(Q[:, 2] < 1662, np.maximum(rho, want) / np.maximum(rho, 1), 1)
        Q[:, 0], Q[:, 1] = Q[:, 0] * f, -45 + (Q[:, 1] + 45) * f
    return part


def pleated_hem(B, part, high, low, n=42):
    """Tiheästi pliseerattu alushelma nutun alla."""
    c = np.concatenate([(k + np.array([0, .34, .66])) / n for k in range(n)])
    saw = np.tile([-.6, 1., .2], n)
    Q, C = [], []
    for z, i, amp, sh in ((high, 15, 3, .62), (B.cfg["hem"] - 4, 12, 6, .7), (low, 5, 8.5, 1), (low + 14, 11, 7, .6)):
        q = B.row(c, z, i)
        o = unit((q - [0, 20, 0]) * [1, 1, 0])
        Q.append(q + o * (saw * amp)[:, None]), C.append(sh * np.clip(.84 + .18 * saw, .6, 1))
    Q = np.array(Q)
    rings(part, Q, B.skirt_w(Q), np.array(C), WOOL, TILE[WOOL], [0, 33, 66, 96], 25, "pliseet")


def ring_pin(B, part, s, R=17., r=2.6):
    """Hevosenkenkäsoljen rengas ja neula viitan etureunan yläosassa."""
    p, w = s.at(np.array(.17), np.array(.03), 4.)
    n = unit(s.at(np.array(.17), np.array(.06), 30.)[0] - s.at(np.array(.17), np.array(.06), 0.)[0])
    e1 = unit(np.cross([0, 0, 1.], n))
    e2 = np.cross(n, e1)
    old, part.tint = part.tint, (1, 1, 1)
    a, b = np.linspace(.12, .88, 18) * TAU, np.arange(7) / 6 * TAU
    Q = np.array([[p + (e1 * math.sin(t) - e2 * math.cos(t)) * (R + r * math.cos(v)) + n * r * math.sin(v) for t in a] for v in b])
    part.grid(Q, w, 1., BRONZE, lambda i, j: (j * .05, i * .02), False, False, "solki")
    q = np.array([[p + e1 * x + e2 * (x * .25) + n * (4 + z) + e2 * y for y, z in ((-1.5, 0), (0, 1.6), (1.5, 0), (0, -1.6))] for x in (-26, 24)])
    part.grid(q, w, 1., BRONZE, lambda i, j: (j * .02, i * .2), True, False, "solki")
    part.tint = old




# ---------- kokoaminen ----------
def build(folk):
    out = {}
    for h, B in folk.items():
        P.BONES[:] = [b.name for b in B.src.data.bones][:23] + list(HALF)
        parts = globals()[B.cfg["extra"]](B, B.cfg["tint"])
        for p in parts.values():
            p.N = P.welded_normals([p])[0]
            W = halve(p.arrays()[1])
            W = np.where(W < .004, 0, W)
            np.put_along_axis(W, np.argsort(-W, 1)[:, 4:], 0, 1)
            p.finalW = W / W.sum(1, keepdims=True)
        out[h] = parts
    return out


def to_object(h, B, parts, mats):
    """Kaikki osat yhdeksi solmuksi `<hahmo>_asu`; armatuuriin lisätään olkapäiden apuluut."""
    n0, X, F, U, M = 0, [], [], [], []
    for p in parts.values():
        X.append(p.arrays()[0])
        F += [tuple(i + n0 for i in f) for f in p.F]
        U += p.U
        M += p.M
        n0 += p.n
    name = h + "_asu"
    me = bpy.data.meshes.new(name)
    me.from_pydata((np.concatenate(X) * .001).tolist(), [], F)
    used = [m for m in K.MATS if m in M]
    for m in used:
        me.materials.append(mats[m])
    assert len(me.polygons) == len(F)
    me.polygons.foreach_set("material_index", [used.index(m) for m in M])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate([np.asarray(u).ravel() for u in U]).astype(np.float32))
    Kc = np.concatenate([p.colour() for p in parts.values()])
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate([Kc, np.ones((n0, 1))], 1).astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(F))
    me.normals_split_custom_set_from_vertices([tuple(n) for p in parts.values() for n in p.N])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    W = np.concatenate([p.finalW for p in parts.values()])
    for b, bn in enumerate(P.BONES):
        g = ob.vertex_groups.new(name=bn)
        for i in np.nonzero(W[:, b])[0]:
            g.add([int(i)], float(W[i, b]), "REPLACE")
    rig = B.src.copy()
    rig.data = B.src.data.copy()
    rig.name = rig.data.name = "RIG_kyla_" + h
    rig.animation_data_clear()
    bpy.context.scene.collection.objects.link(rig)
    for b in rig.pose.bones:
        b.matrix_basis = Matrix()
    bpy.context.view_layer.objects.active = rig
    rig.hide_set(False)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = rig.data.edit_bones
    for s in "LR":
        a, n = eb["upper_arm_" + s], eb.new("upper_arm_half_" + s)
        n.head, n.tail, n.roll, n.parent, n.use_connect = a.head, a.tail, a.roll, a.parent, False
    bpy.ops.object.mode_set(mode="OBJECT")
    for b in rig.data.bones:
        b["name"] = b.name
    ob.parent = rig
    ob.modifiers.new("Armature", "ARMATURE").object = rig
    return ob, rig


def export(keep):
    main_scene, sc = bpy.context.window.scene, bpy.data.scenes.new("vienti")
    for o in keep:
        sc.collection.objects.link(o)
    bpy.context.window.scene = sc
    for o in keep:
        o.select_set(True)
    tmp = OUT.with_name("kyla_dress_f.tmp.glb")
    bpy.ops.export_scene.gltf(
        filepath=str(tmp), export_format="GLB", use_selection=True, use_active_scene=True, export_image_format="WEBP", export_image_quality=84,
        export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_apply=False,
        export_skins=True, export_animations=False, export_morph=False, export_yup=True, export_cameras=False, export_lights=False, export_extras=True)
    bpy.context.window.scene = main_scene
    size = tmp.stat().st_size
    if "koe" in ARGS:
        tmp.unlink()
    else:
        os.replace(tmp, OUT)
    return size


def write_meta(folk):
    data = {}
    for h, B in folk.items():
        mid = lambda c: [c.mat] + [round(float(x) * .001, 4) + 0. for x in (c.mid[0], c.mid[2], -c.mid[1])]
        data[h] = dict(parts=[h + "_asu"], hide=B.cfg["hide"], drop=[mid(c) for c in B.drop], shoes=True)
    META.write_text("{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in data.items()) + "\n}\n", encoding="utf8")


# ---------- mittaukset ----------
CALM = ("k_idle", "k_kavely")


def buried(lower, upper_, lowF, upF, M, near=40):
    """Alemman kerroksen neliöt, jotka ovat ylemmän ulkopuolella: säde sisään osuu ylempään alle near mm:n päässä samansuuntaisena."""
    A, C = pose(lower.arrays()[0], lower.finalW, M), pose(upper_.arrays()[0], upper_.finalW, M)
    t = P.tree_of(C, upF)
    X = lower.arrays()[0]
    out = []
    for f in lowF:
        q = A[list(f)]
        q0 = X[list(f)]                                        # suunta lepoasennosta: ulospäin pystyakselista
        if np.cross(q0[2] - q0[0], q0[3] - q0[1]) @ ((q0.mean(0) - [0, -5, 0]) * [1, 1, 0]) < 0:
            q = q[::-1]
        n = np.cross(q[2] - q[0], q[3] - q[1])
        L = np.linalg.norm(n)
        if L < 1:
            continue
        n = Vector(n / L)
        out.append(0)
        for a, b in ((.5, .5), (.15, .15), (.85, .15), (.15, .85), (.85, .85)):      # myös reunojen läheltä: pieni kolmioreikä ei osu keskipisteeseen
            h = t.ray_cast(Vector(lerp(lerp(q[0], q[1], a), lerp(q[3], q[2], a), b)), -n, near)
            if h[0] and abs(h[1].dot(n)) > .5:
                out[-1] = max(out[-1], h[3])
        if "loki" in ARGS and out[-1] > 9:
            print("  läpi", round(out[-1]), q0.mean(0).round())
    return out or [0]


def crown(B, veil_, M):
    """Pään pinnan pisteet, jotka ovat huivin ulkopuolella (mm)."""
    if not hasattr(B, "crownV"):
        B.crownV = sorted({i for f in head_faces(B, 1480) for i in f})[::3]
    V = pose(B.baseP[B.crownV], B.baseW[B.crownV], M)
    c = pose(np.array([[0, -35, 1570.]]), P.bone(head=1)[None], M)[0]
    t = P.tree_of(pose(veil_.arrays()[0], veil_.finalW, M), [f for f, g in zip(veil_.F, veil_.T) if g == "huivi"])
    out = []
    for p in V:
        h = t.ray_cast(Vector(p), Vector(unit(c - p)), 25)
        out.append(h[3] if h[0] else 0)
    return out


def measure(B, parts):
    """Pahin läpäisy (mm) pareittain ja osuus pisteistä yli rajan: kävely 3 mm, muut 10 mm."""
    res = {}
    body = parts.get("dress") or parts["tunic"]
    X0 = body.arrays()[0]
    tag = lambda p, *t: [f for f, g in zip(p.F, p.T) if g in t and len(f) == 4]
    for name, M in B.poses.items():
        lim = 3 if name.startswith(CALM) else 10

        def note(k, d):
            d = np.asarray(d, float)
            key = ("rauha " if lim == 3 else "muu ") + k
            if d.max() > res.get(key, (-1,))[0]:
                res[key] = (round(float(d.max()), 1), name, round(float((d > lim).mean() * 100), 2))
        for lo, hi, lt, ht in (("dress", "apron", ("helma", "runko"), ("esiliina",)), ("vest", "apron", ("helma", "runko"), ("esiliina",)),
                               ("tunic", "cape", ("runko", "hartia", "hiha"), ("viitta",)), ("dress", "cape", ("runko", "hartia", "hiha"), ("viitta",)),
                               ("dress", "veil", ("runko", "hartia"), ("huivi",)), ("linen", "dress", ("pellavahelma",), ("helma", "reuna")),
                               ("cape", "veil", ("viitta",), ("huivi",)), ("pleats", "tunic", ("pliseet",), ("helma", "reuna"))):
            if lo in parts and hi in parts and parts[lo] is not parts[hi]:
                note(f"{lo}>{hi}", buried(parts[lo], parts[hi], tag(parts[lo], *lt), tag(parts[hi], *ht), M))
        note("käänne>helma", [max(0, x - .5) for x in buried(body, body, tag(body, "reuna"), tag(body, "helma"), M, 20)])
        wrap = parts.get("veil") or parts.get("scarf")
        if wrap:                                               # hius tai iho huivin ulkopuolella
            note("pää>huivi", crown(B, wrap, M))
        Q = pose(X0, body.finalW, M)
        sk = P.tree_of(Q, [f for f, t in zip(body.F, body.T) if t == "helma"])
        ax = pose(np.array([[0, 15, 990.]]), P.bone(hips=1)[None], M)[0]

        def through(V):
            """Kuinka paljon jalan piste on hameen ulkopuolella (vaakasäde akselilta)."""
            out = []
            for p in V:
                v = p - np.array([ax[0], ax[1], p[2]])
                L = np.linalg.norm(v)
                h = sk.ray_cast(Vector([ax[0], ax[1], p[2]]) + Vector(v / L) * 600, Vector(-v / L), 600)
                out.append(max(0, L - (600 - h[3])) if h[0] else 0)
            return out
        if "legs" in parts:
            L = parts["legs"]
            note("jalka>hame", through(pose(L.arrays()[0], L.finalW, M)[::3]))
        for s in "LR":
            V, W = B.skin_arm[s]
            V = pose(V, W, M)[::6]
            d = []
            for p in V:                                        # käsi hameen sisällä?
                v = p - np.array([ax[0], ax[1], p[2]])
                n = np.linalg.norm(v)
                h = sk.ray_cast(Vector([ax[0], ax[1], p[2]]) + Vector(v / n) * 600, Vector(-v / n), 600)
                d.append(max(0, 600 - h[3] - n) if h[0] else 0)
            note("kasi hameessa", d)
            arm = B.arms[s]
            axl = [pose(B.b[n + "_" + s][None], P.bone(**{b + "_" + s: 1})[None], M)[0] for n, b in (("upper_arm", "upper_arm"), ("forearm", "forearm"), ("hand", "forearm"))]
            sg = 1 if s == "L" else -1
            Vr, Wr = B.skin_arm[s]
            m = ((Vr - arm.B) @ arm.f < B.cuffd - arm.Lu - 3)
            if m.any():
                p = parts["linen"] if "linen" in parts else body
                Xp = p.arrays()[0]
                F = [f for f, t in zip(p.F, p.T) if t in ("hiha", "pellava") and Xp[f[0], 0] * sg > 150]
                note("iho>hiha", P.outside_arm(pose(Vr[m], Wr[m], M), axl, pose(Xp, p.finalW, M), F, ((Vr[m] - arm.B) @ arm.f > 0).astype(int)))
    return res


def report(folk, parts, size):
    lum = np.array([.2126, .7152, .0722])
    lin = {m: K.linear_mean(m) for m in K.MATS}
    fail = []
    print("KYLA Mt", round(size / 1e6, 2))
    if size > 5e6:
        fail.append("GLB yli 5 Mt")
    for h, B in folk.items():
        P.BONES[:] = [b.name for b in B.src.data.bones][:23] + list(HALF)
        n = {k: p.tris() for k, p in parts[h].items()}
        print("KYLA", h, "kolmiot", sum(n.values()), n)
        if sum(n.values()) > 14000:
            fail.append(f"{h}: {sum(n.values())} kolmiota")
        alb = {k: round(float(lin[LEATHER if k == "belt" else LINEN if k in ("linen", "shirt") else WRAPS if k == "wraps" else WOOL] * np.array(v) @ lum), 3) for k, v in B.cfg["tint"].items()}
        print("KYLA", h, "albedot", alb)
        fail += [f"{h} {k}: albedo {v}" for k, v in alb.items() if v < .03]
        uv = {}
        for k, p in parts[h].items():
            X = p.arrays()[0]
            for t in sorted(set(p.T)):
                idx = [i for i, (x, m) in enumerate(zip(p.T, p.M)) if x == t and m == (LINEN if LINEN in {b for a, b in zip(p.T, p.M) if a == t} else WOOL) and t not in ("huuli", "vuori", "hapsu", "reuna") and len(p.F[i]) == 4]
                if len(idx) > 20:
                    s = P.quad_stretch(X, [p.F[i] for i in idx], [p.U[i] for i in idx], TILE[p.M[idx[0]]]).ravel()
                    if "loki" in ARGS:
                        q = P.quad_stretch(X, [p.F[i] for i in idx], [p.U[i] for i in idx], TILE[p.M[idx[0]]])
                        for i in np.argsort(-np.abs(np.log(q)).max(1))[:3]:
                            print("  venymä", h, k, t, X[list(p.F[idx[i]])].mean(0).round(), q[i].round(2))
                    uv[f"{k}/{t}"] = [round(float(x), 2) for x in np.percentile(s, [2.5, 97.5])]
        print("KYLA", h, "UV 95 %", uv)
        fail += [f"{h} UV {k}: {v}" for k, v in uv.items() if v[0] < .85 or v[1] > 1.17]
        for k, v in sorted(measure(B, parts[h]).items()):
            print("KYLA", h, "läpäisy", k, v)
            if v[0] > (3 if k.startswith("rauha") else 10) and "kasi" not in k:   # käden rata tulee pelin animaatiosta
                fail.append(f"{h} {k}: {v}")
        # Vanhojen irtokappaleiden etäisyys uudesta kankaasta.
        U = Under(*parts[h].values())
        U.ready()
        for c in B.comps:
            if c.mat in ("C_Metal", "C_Wood", "C_Leather", "C_Plain", "C_Hair") and c.mat not in B.cfg["hide"] and not any(c is d for d in B.drop) and 600 < c.mid[2] < 1480 and len(c.faces) > 4:
                V = B.baseP[sorted({i for f in c.faces for i in B.base.data.polygons[f].vertices})]
                sg = -1 if c.mid[1] < 0 else 1
                g = []
                for p in V:
                    q = U.hit((p[0], sg * 700, p[2]), (0, -sg, 0), 700)
                    if q:
                        g.append(p[1] * sg - q[0][1] * sg)
                print("  irto", c.mat, c.mid.round().astype(int).tolist(), "etäisyys kankaasta mm", [round(min(g)), round(max(g))] if g else None)
    print("RAJARIKOT", len(fail))
    for f in fail:
        print("  RAJA", f)
    return fail


def copy_poses():
    src = json.loads((ROOT / "assets-src/cards/kyla/P/kyla_poses.json").read_text())
    POSES.write_text(json.dumps({h: {p: {b: [round(x, 4) for x in m] for b, m in bones.items()} for p, bones in src[h].items()} for h in FOLK}, separators=(",", ":")))


def main():
    if "asennot" in ARGS or not POSES.exists():
        copy_poses()
    which = [a for a in ARGS if a in FOLK] if "vain" in ARGS else list(FOLK)
    folk = load(which)
    for B in folk.values():
        B.cuffd = 0
    mats = K.materials()
    bpy.data.materials.remove(mats[TRIM])
    for im in [i for i in bpy.data.images if i.name.startswith(TRIM)]:
        bpy.data.images.remove(im)
    mats[TRIM] = K.material(TRIM, *trim_atlas(), .88)
    parts = build(folk)
    size = export([o for h, B in folk.items() for o in to_object(h, B, parts[h], mats)]) if "vientiä" not in ARGS else 0
    fail = report(folk, parts, size) if "mittaamatta" not in ARGS else []
    if "koe" not in ARGS:
        write_meta(folk)
    if "kuvat" in ARGS:
        K.preview(folk, parts, mats)
    if fail and "salli" not in ARGS:
        raise RuntimeError(f"{len(fail)} rajaa rikki")


if __name__ == "__main__":
    main()

"""Vainolaisten pääleiri: kolme jurttaa, ryöstöarkut, saalis, murros, vankikatos, aseteline ja nokipaalu.
Vie tiedoston assets/paaleiri.glb. Sisältösopimus: docs/FINAL_CAMP.md. Omistajan viite ohjaa vain tyyliä.

Käyttää household.py:n (ja sen kautta homestead.py:n) rakentajia; muuta niitä ei tarvitse. Aja taustalla:

    blender --background --factory-startup --python assets-src/blender/paaleiri.py

Vientikansio KALEVALA_ASSETS_OUT (oletus tämän työpuun assets), välitekstuurit KALEVALA_TEXDIR (oletus
assets-src/cards/paaleiri/rakennukset/tex). Lähdetekstuurit luetaan pääkansion assets-src/textures-kansiosta.

Koordinaatit: Z ylös, etusivu -Y (pelissä +Z), origo pohjan keskellä maan tasossa, metrit. Helmat ja pylväät jatkuvat
0,12-0,25 m maan alle. Törmäykset alla PELIN koordinaateissa (x, z = -y); kulkukelpoinen sisus vaatii seinän palasina.

- Jurtat: ovi suuntaan +z, x = 0. Vapaa leveys 1,15 m, vapaa korkeus kynnyksen päältä 1,91 m, kynnys noin 0,10 m.
  Sisällä on lattia, tumma sisäpinta ja taljakasoja perällä. Törmäys: rengas pieniä ympyröitä (r 0,25) seinälinjalla
  muualla kuin kulmassa |atan2(x, z)| < ovi, tai yksi ympyrä, jos sisään ei pääse.
    jurtta_a        ulkosäde 3,2, lattian säde noin 2,9, ovitaso z = 3,24, ovikulma 0,20 rad, läppä x 0,64..1,40, z 3,3..3,5
    jurtta_b        ulkosäde 2,7, lattian säde noin 2,4, ovitaso z = 2,74, ovikulma 0,24 rad, läppä x -0,64..-1,30
    jurtta_kouranen ulkosäde 2,1, lattian säde noin 1,8, ovitaso z = 2,14, ovikulma 0,31 rad, läppä x 0,64..1,18;
                    nokimerkki kehyksessä oven yllä (2,25-2,95 m), sulkatupsujen kärjet 3,46 m
- arkku_a/b/auki: laatikko 0,96 x 0,56 / 1,02 x 0,60 / 0,98 x 0,56 m (avoimen kansi ulottuu z = -0,47:ään)
- saalis_nyytit laatikko 1,5 x 1,0; saalis_sakit 1,35 x 1,1; saalis_turkikset 1,35 x 1,3; saalis_pronssi 1,15 x 0,95 (matala)
- murros_a/b: laatikko 3,6 x 1,8 m, kärjet suuntaan +z, korkeus 1,5
- vankikatos: pylväsympyrät r 0,1 pisteissä (+-1,32; 0,95) ja (+-1,31; -1,15), paalu r 0,12 pisteessä (0; -0,18);
  sivuvuota laatikkona x = -1,42, z -1,1..0,85 ja takavuota z = -1,22, x -1,28..0,34. mount_sisko: istuin paalun edessä
- asepuu: laatikko 2,1 x 0,9 (z -0,52..0,34); nokipaalu: ympyrä r 0,30, poikkipuu 2,0 m:ssä
"""
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

_HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender"
exec(open(os.path.join(_HERE, "household.py"), encoding="utf-8").read().rsplit('\nif __name__ == "__main__":', 1)[0])

SRC_TEX = os.path.join(ROOT, "assets-src", "textures")                 # vain luku
_WORK = os.path.normpath(os.path.join(_HERE, "..", ".."))
OUT = os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(_WORK, "assets"))
TEXDIR = os.environ.get("KALEVALA_TEXDIR", os.path.join(_WORK, "assets-src", "cards", "paaleiri", "rakennukset", "tex"))
TAU = math.tau
FILE = "paaleiri.glb"


# ====================================================================== tekstuurit
def src_px(name, size):
    """Lähdetekstuuri neliöksi skaalattuna (kaikki lähteet eivät ole neliöitä)."""
    im = bpy.data.images.load(os.path.join(SRC_TEX, name))
    im.scale(size, size)
    px = np.empty(size * size * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(size, size, 4)[..., :3]


def pnoise(rs, w, h, cx, cy):
    """Saumaton arvokohina: cx x cy ruutua, pehmeä interpolointi."""
    g = rs.rand(cy, cx).astype(np.float32)
    xs, ys = np.arange(w) * cx / w, np.arange(h) * cy / h
    ix, iy = np.floor(xs).astype(int), np.floor(ys).astype(int)
    fx, fy = xs - ix, ys - iy
    fx, fy = (fx * fx * (3 - 2 * fx))[None, :], (fy * fy * (3 - 2 * fy))[:, None]
    a = g[np.ix_(iy % cy, ix % cx)] * (1 - fx) + g[np.ix_(iy % cy, (ix + 1) % cx)] * fx
    c = g[np.ix_((iy + 1) % cy, ix % cx)] * (1 - fx) + g[np.ix_((iy + 1) % cy, (ix + 1) % cx)] * fx
    return (a * (1 - fy) + c * fy).astype(np.float32)


def fbm(rs, w, h, cx, cy, octs=4, gain=0.5):
    out, amp, tot = np.zeros((h, w), np.float32), 1.0, 0.0
    for o in range(octs):
        out += amp * pnoise(rs, w, h, cx * 2 ** o, cy * 2 ** o)
        tot += amp
        amp *= gain
    return out / tot


def warp(img, dx, dy):
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    return img[(yy + dy.astype(int)) % h, (xx + dx.astype(int)) % w]


def hide_px(S=1024, seed=4):
    """Parkittu vuota lihapuolelta: neutraali vaalea sävy, ryppyjä, huokosia, kaavinnan jälkiä ja tahroja.
    Väri tulee verteksiväreistä, joten sama kuva riittää kaikille paloille."""
    rs = np.random.RandomState(seed)
    lum = src_px("leather_diff.png", 512).mean(axis=-1)
    lum = np.tile(lum / lum.mean(), (S // 512, S // 512))
    big = fbm(rs, S, S, 4, 4, 5, 0.6)
    wx, wy = (fbm(rs, S, S, 4, 4, 2) - 0.5) * 60, (fbm(rs, S, S, 4, 4, 2) - 0.5) * 60
    r1 = 1 - np.abs(warp(fbm(rs, S, S, 5, 9, 2), wx, wy) - 0.5) * 2             # leveät, pehmeät laskokset
    fold = np.clip((r1 - 0.70) / 0.30, 0, 1) ** 2
    scrape = 0.6 * (warp(fbm(rs, S, S, 22, 30, 3, 0.7), wx, wy) - 0.5) + 0.25 * (warp(pnoise(rs, S, S, 30, 110), wx, wy) - 0.5)
    pores = rs.normal(0, 1, (S, S)).astype(np.float32)
    pores = (pores + np.roll(pores, 1, 0) + np.roll(pores, 1, 1)) / 3
    speck = np.clip((pnoise(rs, S, S, 210, 210) * pnoise(rs, S, S, 18, 18) - 0.55) / 0.2, 0, 1)
    stain = np.clip((fbm(rs, S, S, 3, 3, 5) - 0.53) / 0.22, 0, 1)
    pale = np.clip((fbm(rs, S, S, 5, 4, 5) - 0.54) / 0.22, 0, 1)
    k = 0.76 * (0.45 + 0.55 * lum) * (0.72 + 0.56 * big) * (1 - 0.10 * fold) * (1 + 0.34 * scrape + 0.04 * pores)
    k = k * (1 - 0.22 * stain) * (1 + 0.16 * pale) * (1 - 0.16 * speck)
    col = np.stack([k, k * (0.975 - 0.03 * stain), k * (0.93 - 0.08 * stain + 0.03 * pale)], axis=-1)
    hgt = 0.5 - 0.55 * fold + 0.30 * scrape + 0.40 * (lum - 1) + 0.03 * pores + 0.9 * big - 0.15 * speck
    n = height_to_normal(hgt.astype(np.float32), 3.4)
    return col, (n[::2, ::2] + n[1::2, ::2] + n[::2, 1::2] + n[1::2, 1::2]) / 4


def fur_px(S=512, seed=6):
    """Talja: tuhansia lyhyitä limittäisiä karvoja (tyvi tumma, kärki vaalea), kulku kuvassa alaspäin. Neutraali sävy."""
    rs = np.random.RandomState(seed)
    k, h = np.full((S, S), 0.30, np.float32), np.zeros((S, S), np.float32)
    lean = (fbm(rs, S, S, 4, 4, 3) - 0.5) * 2.2
    tone = fbm(rs, S, S, 5, 5, 4, 0.6)
    n = 15000
    for i in range(n):
        x, y = rs.uniform(0, S), rs.uniform(0, S)
        L, sl = rs.randint(20, 40), lean[int(y), int(x)] + rs.normal(0, 0.16)
        t = np.arange(L) / L
        xs = x + sl * L * t * (0.4 + 0.6 * t)
        yi = (y - np.arange(L)).astype(int) % S
        b = (0.34 + 0.50 * t) * rs.uniform(0.72, 1.12) * (0.62 + 0.76 * tone[int(y), int(x)])
        for w in ((0, 1) if i % 3 else (0,)):
            xi = (xs + w).astype(int) % S
            k[yi, xi] = b * (1.0 if w == 0 else 0.86)
            h[yi, xi] = i / n * 0.3 + 0.7 * t - 0.25 * w
    k = (2 * k + np.roll(k, 1, 0) + np.roll(k, 1, 1)) / 4
    return np.stack([k, k * 0.965, k * 0.91], axis=-1), height_to_normal((h[::2, ::2] + h[1::2, ::2] + h[::2, 1::2] + h[1::2, 1::2]) / 4, 1.3)


def bark_px(S=512):
    """Kaadetun rungon kuori: männyn kaarna harmaammaksi ja tasaisemmaksi (oranssit laikut pois)."""
    d = src_px("hh_bark_diff.png", S)
    g = d.mean(axis=-1, keepdims=True)
    d = (g * 0.75 + d * 0.25) * np.array([1.0, 0.92, 0.84], np.float32) * 1.05
    return np.clip(d, 0, 1), src_px("hh_bark_nor.png", S)


def birch_px(S=512, seed=12):
    """Tuohi: vaalea, lämmin pinta ja lyhyitä poikittaisia viiruja (kuvan x-suunta), muutama tummempi oksanarpi."""
    rs = np.random.RandomState(seed)
    k = Ink(S, S, (0.86, 0.80, 0.71), seed)
    k.img *= (0.86 + 0.26 * fbm(rs, S, S, 3, 7, 5))[..., None]
    k.img *= (0.96 + 0.08 * pnoise(rs, S, S, 4, 120))[..., None]
    peel = np.clip((fbm(rs, S, S, 3, 9, 4) - 0.60) / 0.08, 0, 1)[..., None]
    k.img = k.img * (1 - 0.6 * peel) + np.array((0.80, 0.62, 0.44), np.float32) * 0.6 * peel
    for _ in range(210):
        x, y, L = rs.uniform(0, S), rs.uniform(4, S - 4), rs.uniform(8, 38)
        g = rs.uniform(0.30, 0.50)
        k.line([(x, y), (x + L / 2, y + rs.uniform(-1, 1)), (x + L, y)], rs.uniform(1.6, 3.4), (g, g * 0.86, g * 0.72), stitch=0, alpha=rs.uniform(0.5, 0.95))
    for _ in range(3):
        x, y = rs.uniform(0, S), rs.uniform(30, S - 30)
        k.line([(x, y - 3), (x + 14, y + 3), (x + 28, y - 3)], 9, (0.28, 0.23, 0.19), stitch=0, alpha=0.8)
    return np.clip(k.img, 0, 1)


def cloth_px(S=512):
    """Karkea säkkikangas neutraalina."""
    d = src_px("hessian_diff.png", S)
    g = d.mean(axis=-1, keepdims=True)
    d = (g * 0.5 + d * 0.5) / d.mean() * 0.68
    rs = np.random.RandomState(9)
    d = d * (0.86 + 0.28 * fbm(rs, S, S, 4, 4, 4))[..., None]
    return np.clip(d, 0, 1), src_px("hessian_nor.png", S)


# ---------- kirjonta-atlas 1024 x 2048: vyöt, köysi, nauhat, nokimerkit, kilvet ----------
AW, AH = 1024, 2048
ROW = {"a": (0, 256), "k": (272, 528), "b": (544, 704), "nauha": (720, 784), "koysi": (800, 832), "raita": (1888, 2048)}
CELL = {"merkki_vuota": (4, 848, 504, 504), "merkki_puu": (516, 848, 504, 504),
        "kilpi_a": (4, 1368, 504, 504), "kilpi_b": (516, 1368, 504, 504)}
SCALLOP = {"a": (8, 46), "k": (12, 40), "b": (10, 26)}       # lohkoja kuvan leveydellä, lohkon syvyys px


def row_uv(name, u, v):
    y0, y1 = ROW[name]
    return (u, (y0 + v * (y1 - y0)) / AH)


def cell_uv(name, u, v):
    x, y, w, h = CELL[name]
    return ((x + u * w) / AW, (y + v * h) / AH)


class Ink:
    """Pieni piirtopinta: etäisyyskenttään perustuvat viivat, x kiertää ympäri."""

    def __init__(self, w, h, base, seed, wrap=True):
        self.w, self.h, self.wrapx = w, h, wrap
        self.rs = np.random.RandomState(seed)
        self.img = np.empty((h, w, 3), np.float32)
        self.img[:] = base
        self.hgt = np.zeros((h, w), np.float32)

    def line(self, pts, wid, col, relief=0.6, stitch=AW / 205, w1=None, soft=1.0, alpha=1.0):
        full = self.wrapx and max(p[0] for p in pts) - min(p[0] for p in pts) >= self.w - 1
        if full:                                            # koko leveyden viiva jatkuu saumattomasti reunan yli
            pts = [(p[0] - self.w, p[1]) for p in pts[:-1]] + list(pts) + [(p[0] + self.w, p[1]) for p in pts[1:]]
        pts = [np.array(p, np.float32) for p in pts]
        cum, seg = 0.0, []
        for a, b in zip(pts, pts[1:]):
            ln = float(np.hypot(*(b - a)))
            seg.append((a, b, cum, ln))
            cum += ln
        w1 = wid if w1 is None else w1
        m = max(wid, w1) / 2 + soft + 1
        x0, x1 = int(min(p[0] for p in pts) - m) - 1, int(max(p[0] for p in pts) + m) + 2
        y0, y1 = max(0, int(min(p[1] for p in pts) - m) - 1), min(self.h, int(max(p[1] for p in pts) + m) + 2)
        if full or not self.wrapx:
            x0, x1 = max(0, x0), min(self.w, x1)
        if x1 <= x0 or y1 <= y0:
            return
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        best, along = np.full(xx.shape, 1e9, np.float32), np.zeros(xx.shape, np.float32)
        half = np.full(xx.shape, wid / 2, np.float32)
        for a, b, c0, ln in seg:
            d = b - a
            t = np.clip(((xx - a[0]) * d[0] + (yy - a[1]) * d[1]) / max(1e-6, ln * ln), 0, 1)
            dist = np.hypot(xx - a[0] - t * d[0], yy - a[1] - t * d[1])
            s = (c0 + t * ln) / max(1e-6, cum)
            hw = (wid + (w1 - wid) * s) / 2
            q = dist - hw
            near = q < best
            best = np.where(near, q, best)
            along = np.where(near, c0 + t * ln, along)
            half = np.where(near, hw, half)
        a_ = np.clip(0.5 - best / soft, 0, 1) * alpha
        prof = np.sqrt(np.clip(-best / np.maximum(half, 0.5), 0, 1))
        tw = 1.0 if not stitch else 0.84 + 0.22 * (0.5 + 0.5 * np.sin(TAU * (along / stitch + best * 0.12)))
        c = np.array(col, np.float32)[None, None, :] * (np.asarray(tw)[..., None] if stitch else 1.0) * (0.78 + 0.26 * prof)[..., None]
        ix, iy = np.arange(x0, x1) % self.w, np.arange(y0, y1)
        g = np.ix_(iy, ix)
        self.img[g] = self.img[g] * (1 - a_[..., None]) + c * a_[..., None]
        self.hgt[g] = np.maximum(self.hgt[g], prof * relief * np.asarray(tw) * alpha)

    def spiral(self, cx, cy, r, turns, a0, sgn, wid, col, tail=None):
        n = int(16 * turns)
        pts = []
        for i in range(n + 1):
            t = i / n
            rr = r * (0.10 + 0.90 * t)
            a = a0 + sgn * turns * TAU * (t - 1)
            pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
        self.line(pts + (tail or []), wid, col)

    def felt(self, amt=0.12):
        n = fbm(self.rs, self.w, self.h, max(2, self.w // 90), max(2, self.h // 90), 4)
        f = self.rs.normal(0, 1, (self.h, self.w)).astype(np.float32)
        f = (f + np.roll(f, 1, 1) + np.roll(f, 2, 1) + np.roll(f, 1, 0)) / 4
        self.img *= (1 - amt + 2 * amt * n + 0.05 * f)[..., None]
        self.hgt += 0.05 * f + 0.08 * n


def scallop_y(name, x):
    """Lohkoreunan korkeus pikseleinä: riippuvat pyöreät lohkot, välissä terävä lovi ylöspäin."""
    n, d = SCALLOP[name]
    s = abs(math.sin(math.pi * x * n / AW))
    return d * (1 - s ** 0.75)


OCHRE, CREAM, MADDER, DARK = (0.53, 0.42, 0.235), (0.64, 0.56, 0.41), (0.37, 0.175, 0.115), (0.13, 0.10, 0.08)


def edge_lines(k, name, off, wid, col):
    k.line([(x, scallop_y(name, x) + off) for x in range(0, AW + 1, 4)], wid, col)


def zigzag(k, y0, y1, n, wid, col, phase=0.0):
    p = AW / n
    k.line([((i / 2 + phase) * p, y0 if i % 2 == 0 else y1) for i in range(2 * n + 1)], wid, col)


def band_a():
    """Leveä vyö: vastakkaiset kierukkaparit ja niiden välissä vinoneliö, jossa risti; siksakreunat."""
    k = Ink(AW, 256, (0.33, 0.25, 0.165), 21)
    k.felt(0.16)
    edge_lines(k, "a", 7, 6, OCHRE)
    edge_lines(k, "a", 18, 4, (0.45, 0.34, 0.19))
    for y in (70, 236):
        k.line([(0, y), (AW, y)], 5, OCHRE)
    k.line([(0, 246), (AW, 246)], 6, MADDER)
    zigzag(k, 78, 92, 32, 4, CREAM)
    zigzag(k, 212, 226, 32, 4, CREAM)
    k.line([(0, 100), (AW, 100)], 4, MADDER)
    k.line([(0, 204), (AW, 204)], 4, MADDER)
    c, n = 152, 4
    p = AW / n
    for i in range(n):
        x = (i + 0.5) * p
        for s in (-1, 1):
            # iso kierukka ja sen alta toiseen suuntaan lähtevä pienempi: vesilinnun kaulan kaari
            k.spiral(x + s * 38, c + 6, 29, 1.6, -math.pi / 2 if s > 0 else -math.pi / 2, s, 7, OCHRE,
                     tail=[(x + s * 14, c - 32), (x, c - 40)])
            k.spiral(x + s * 86, c - 14, 20, 1.3, math.pi / 2, -s, 6, OCHRE, tail=[(x + s * 74, c + 14), (x + s * 66, c + 30)])
            k.line([(x + s * 72, c + 38), (x + s * 88, c + 30), (x + s * 102, c + 38)], 5, (0.5, 0.38, 0.2))
        k.line([(x, c - 40), (x, c + 38)], 6, OCHRE)
        k.line([(x - 12, c + 28), (x, c + 40), (x + 12, c + 28)], 5, CREAM)
        d = i * p
        for r, w, col in ((44, 6, OCHRE), (27, 6, MADDER)):
            k.line([(d - r * 0.62, c), (d, c + r), (d + r * 0.62, c), (d, c - r), (d - r * 0.62, c)], w, col)
        k.line([(d - 7, c - 9), (d + 7, c + 9)], 5, CREAM)
        k.line([(d - 7, c + 9), (d + 7, c - 9)], 5, CREAM)
    return k


def band_b():
    """Vaatimaton vyö: yksi siksakjono, pisteet ja ompelurivit."""
    k = Ink(AW, 160, (0.42, 0.35, 0.26), 22)
    k.felt(0.18)
    edge_lines(k, "b", 7, 5, (0.27, 0.19, 0.13))
    k.line([(0, 48), (AW, 48)], 4, (0.27, 0.19, 0.13))
    k.line([(0, 146), (AW, 146)], 5, (0.27, 0.19, 0.13))
    zigzag(k, 62, 128, 10, 8, (0.66, 0.57, 0.41))
    zigzag(k, 62, 128, 10, 4, (0.36, 0.17, 0.11), 0.0)
    p = AW / 10
    for i in range(10):
        for dx, y in ((0.0, 112), (0.5, 78)):
            x = (i + dx) * p
            k.line([(x - 7, y), (x, y + 9), (x + 7, y), (x, y - 9), (x - 7, y)], 4, (0.66, 0.57, 0.41))
    return k


def band_k():
    """Kourasen vyö: nokimusta huopa, luunvalkoiset vesilinnut, punamultakierukat ja linnunkynnet."""
    k = Ink(AW, 256, (0.150, 0.118, 0.100), 23)
    k.felt(0.2)
    BONE, RED = (0.72, 0.64, 0.49), (0.50, 0.19, 0.11)
    edge_lines(k, "k", 7, 6, RED)
    edge_lines(k, "k", 17, 4, BONE)
    for y in (64, 240):
        k.line([(0, y), (AW, y)], 5, BONE)
    zigzag(k, 72, 86, 32, 4, RED)
    k.line([(0, 94), (AW, 94)], 4, OCHRE)
    k.line([(0, 226), (AW, 226)], 4, OCHRE)
    zigzag(k, 230, 236, 64, 3, RED)
    c, n = 158, 4
    p = AW / n
    for i in range(n):
        x = i * p + 62                                              # vesilintu: runko, kaula, pää, nokka, pyrstö, jalat
        k.line([(x - 34, c - 6), (x - 14, c - 18), (x + 12, c - 18), (x + 28, c - 6)], 17, BONE)
        k.line([(x + 26, c - 8), (x + 36, c + 14), (x + 27, c + 34), (x + 33, c + 45)], 8, BONE)
        k.line([(x + 33, c + 45), (x + 54, c + 39)], 8, BONE, w1=2)
        k.line([(x - 34, c - 6), (x - 55, c + 16)], 12, BONE, w1=4)
        k.spiral(x - 4, c + 12, 15, 1.2, -math.pi / 2, 1, 5, RED, tail=[(x + 14, c - 10)])
        for dx in (-6, 10):
            k.line([(x + dx, c - 26), (x + dx - 3, c - 46), (x + dx + 8, c - 50)], 5, BONE)
        x = i * p + 184                                             # suuri kynsi ja sen kaari kierukoiden välissä
        for s in (-1, 0, 1):
            k.line([(x + s * 9, c + 20), (x + s * 19, c - 12), (x + s * 22, c - 46)], 10, RED, w1=3)
        k.line([(x + 34 * math.cos(a), c + 8 + 34 * math.sin(a)) for a in np.linspace(0.35, math.pi - 0.35, 12)], 8, BONE)
        for s in (-1, 1):
            k.spiral(x + s * 45, c - 14, 14, 1.2, math.pi / 2, s, 4, OCHRE)
    return k


def ribbon():
    """Lautanauha: punapohjainen, vaalea vinoneliöketju."""
    k = Ink(AW, 64, (0.40, 0.15, 0.10), 24)
    k.felt(0.1)
    for y in (6, 58):
        k.line([(0, y), (AW, y)], 6, (0.20, 0.13, 0.10))
    for y in (14, 50):
        k.line([(0, y), (AW, y)], 3, OCHRE)
    zigzag(k, 20, 44, 24, 5, CREAM)
    zigzag(k, 44, 20, 24, 5, CREAM)
    return k


def stripes():
    """Raidallinen villakangas nyytteihin ja saaliskankaisiin."""
    k = Ink(AW, 160, (0.52, 0.45, 0.34), 25)
    for x0, w, c in ((40, 40, MADDER), (90, 10, CREAM), (112, 24, (0.24, 0.26, 0.25)), (160, 10, OCHRE)):
        for j in range(4):
            k.img[:, x0 + j * 256:x0 + j * 256 + w] = c
    yy, xx = np.mgrid[0:160, 0:AW].astype(np.float32)
    w = 0.5 + 0.5 * np.sin(TAU * (xx + yy) / 8)
    k.img *= (0.82 + 0.24 * w)[..., None]
    k.hgt += 0.35 * w
    k.felt(0.14)
    return k


def rope_strip():
    """Kierretty niiniköysi: vinot säikeet, x = pituus (kuva = 1 m), y = ympäri."""
    H = 32
    yy, xx = np.mgrid[0:H, 0:AW].astype(np.float32)
    ph = (xx / 32 + yy / H * 1.0) * 2
    s = np.abs(np.sin(math.pi * ph))
    k = Ink(AW, H, (0.56, 0.47, 0.33), 26)
    k.felt(0.18)
    fib = np.random.RandomState(3).rand(H, AW).astype(np.float32)
    k.img *= ((0.38 + 0.70 * s ** 0.6) * (0.88 + 0.24 * fib))[..., None]
    k.hgt = s ** 0.6 * 1.6
    return k


def soot_mark(cell, base_fn, seed):
    """Suvun nokimerkki: kolme pitkää viirua ja niiden yllä kaari kuin suuren linnun kynsi. Sormin vedetty noki."""
    w = h = CELL[cell][2]
    k = Ink(w, h, (1, 1, 1), seed, wrap=False)
    base_fn(k)
    rs = k.rs
    soot = np.zeros((h, w), np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    def finger(pts, w0, w1, dens=1.0):
        P = np.array(pts, np.float32)
        tot = np.sum(np.hypot(*(P[1:] - P[:-1]).T))
        cum, best = 0.0, np.zeros((h, w), np.float32)
        for a, b in zip(P, P[1:]):
            d = b - a
            ln = float(np.hypot(*d))
            t = np.clip(((xx - a[0]) * d[0] + (yy - a[1]) * d[1]) / (ln * ln), 0, 1)
            s = (cum + t * ln) / tot
            hw = (w0 + (w1 - w0) * s) / 2
            q = np.hypot(xx - a[0] - t * d[0], yy - a[1] - t * d[1])
            best = np.maximum(best, np.clip((hw - q) / 7 + 0.5, 0, 1) * (1 - 0.18 * s))
            cum += ln
        np.maximum(soot, best * dens, out=soot)
    cx = w / 2
    n = 9
    for s, ln, w0 in ((-1, 0.66, 46), (0, 0.735, 52), (1, 0.635, 47)):
        top, pts = h * 0.765 - abs(s) * h * 0.045, []
        for i in range(n):
            t = i / (n - 1)
            pts.append((cx + s * (h * 0.10 + h * 0.31 * t ** 0.9 - h * 0.13 * t ** 3) + 7 * math.sin(t * 5 + s), top - ln * h * t))
        finger(pts, w0, 13)
    arc = [(cx + h * 0.40 * math.cos(a) + 6, h * 0.63 + h * (0.285 + 0.012 * math.cos(a)) * math.sin(a)) for a in np.linspace(math.pi - 0.12, 0.12, 15)]
    finger(arc[:8], 26, 54)
    finger(arc[7:], 54, 24)
    streak = fbm(rs, w, h, 26, 5, 4)
    grain = fbm(rs, w, h, 40, 40, 3)
    soot *= np.clip(0.30 + 1.75 * streak - 0.55 * grain, 0.22, 1)
    halo = soot.copy()
    for r in (4, 8, 16):
        halo = (halo + np.roll(halo, r, 0) + np.roll(halo, -r, 0) + np.roll(halo, r, 1) + np.roll(halo, -r, 1)) / 5
    a = np.clip(soot + 0.35 * halo * (0.5 + grain), 0, 0.97)[..., None]
    k.img = k.img * (1 - a) + np.array((0.035, 0.03, 0.028), np.float32) * a
    return k


def hide_base(k):
    n = fbm(k.rs, k.w, k.h, 5, 5, 5)
    r = 1 - np.abs(fbm(k.rs, k.w, k.h, 8, 9, 3) - 0.5) * 2
    wr = np.clip((r - 0.70) / 0.30, 0, 1) ** 2
    n = 0.5 * n + 0.5 * fbm(k.rs, k.w, k.h, 16, 16, 5, 0.7)
    g = 0.70 * (0.60 + 0.80 * n) * (1 - 0.08 * wr)
    yy, xx = np.mgrid[0:k.h, 0:k.w].astype(np.float32)
    e = np.minimum.reduce([xx, k.w - xx, yy, k.h - yy]) / k.w
    g *= 0.70 + 0.30 * np.clip(e / 0.12, 0, 1)
    k.img = np.stack([g, g * 0.86, g * 0.66], axis=-1).astype(np.float32)
    k.hgt = -0.6 * wr + 0.5 * n


def wood_base(k):
    d, _ = wood_px(512, 14)
    g = d[:k.h, :k.w].mean(axis=-1)
    g = 0.62 * (0.35 + 0.65 * g / g.mean())
    k.img = np.stack([g, g * 0.86, g * 0.67], axis=-1).astype(np.float32)
    k.hgt = g * 1.2


def shield_cell(cell, seed, kind):
    """Kilven etu: lautojen raot, kulunut maali. a = tummat sakarat, b = kierukkaristi."""
    w = h = CELL[cell][2]
    k = Ink(w, h, (1, 1, 1), seed, wrap=False)
    d, _ = wood_px(512, seed)
    g = d[:h, :w].mean(axis=-1)
    g = g / g.mean()
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    c = w / 2
    a, r = np.arctan2(yy - c, xx - c), np.hypot(xx - c, yy - c) / c
    base = np.array((0.50, 0.41, 0.29), np.float32) if kind == "a" else np.array((0.33, 0.13, 0.09), np.float32)
    k.img[:] = base
    if kind == "a":
        k.img[(np.cos(a * 6 + r * 1.2) > 0.1) & (r < 0.86) & (r > 0.34)] = (0.13, 0.11, 0.10)
    k.img[(r > 0.86)] = (0.16, 0.12, 0.10)
    if kind == "b":
        for i in range(4):
            b = i * math.pi / 2 + math.pi / 4
            k.spiral(c + math.cos(b) * c * 0.55, c + math.sin(b) * c * 0.55, c * 0.2, 1.5, b + math.pi, 1, 15, CREAM,
                     tail=[(c + math.cos(b) * c * 0.2, c + math.sin(b) * c * 0.2)])
        k.img[(np.abs(r - 0.80) < 0.022)] = CREAM
    worn = np.clip((fbm(k.rs, w, h, 14, 9, 5, 0.65) - 0.57) / 0.09, 0, 1)[..., None]
    k.img = k.img * (1 - worn * 0.75) + np.array((0.52, 0.44, 0.33), np.float32) * worn * 0.75
    k.img *= (0.4 + 0.6 * g)[..., None]
    gap = np.abs((xx / w * 6) % 1.0 - 0.5) > 0.485
    k.img[gap] *= 0.25
    k.hgt = 0.6 * g - 1.2 * gap
    return k


def atlas_px():
    img = np.full((AH, AW, 3), 0.3, np.float32)
    hgt = np.zeros((AH, AW), np.float32)
    for name, k in (("a", band_a()), ("k", band_k()), ("b", band_b()), ("nauha", ribbon()), ("koysi", rope_strip()), ("raita", stripes())):
        y0, y1 = ROW[name]
        pad = 8
        lo, hi = max(0, y0 - pad), min(AH, y1 + pad)
        idx = np.clip(np.arange(lo, hi) - y0, 0, y1 - y0 - 1)           # reunan jatko: mip-tasot eivät vuoda
        img[lo:hi], hgt[lo:hi] = k.img[idx], k.hgt[idx]
    for name, k in (("merkki_vuota", soot_mark("merkki_vuota", hide_base, 31)), ("merkki_puu", soot_mark("merkki_puu", wood_base, 32)),
                    ("kilpi_a", shield_cell("kilpi_a", 33, "a")), ("kilpi_b", shield_cell("kilpi_b", 34, "b"))):
        x, y, w, h = CELL[name]
        img[y:y + h, x:x + w], hgt[y:y + h, x:x + w] = k.img, k.hgt
    n = height_to_normal(hgt, 2.8)                         # normaalikartta puolikkaana: säästää 0,3 Mt
    return np.clip(img, 0, 1), (n[::2, ::2] + n[1::2, ::2] + n[::2, 1::2] + n[1::2, 1::2]) / 4


def make_paaleiri_materials():
    def both(px, name):
        return save_px(px[0], name + "_diff"), save_px(px[1], name + "_nor", "Non-Color")
    wd, wn = wood_px(512, 17)
    g = wd.mean(axis=-1, keepdims=True)
    wd = (0.45 * g + 0.55 * wd) * np.array((1.06, 0.98, 0.88), np.float32)
    birch = birch_px()
    plain = save_px(np.ones((8, 8, 3), np.float32), "pl_plain")
    MATS.clear()
    MATS.update({
        "hide": pbr("M_PL_Hide", *both(hide_px(), "pl_hide"), rough=0.95),
        "kirjo": pbr("M_PL_Kirjo", *both(atlas_px(), "pl_kirjo"), rough=0.97),
        "wood": pbr("M_PL_Wood", *both((np.clip(wd, 0, 1), wn), "pl_wood"), rough=0.95),
        "bark": pbr("M_PL_PoleBark", *both(bark_px(), "pl_bark"), rough=1.0),
        "fur": pbr("M_PL_Fur", *both(fur_px(), "pl_fur"), rough=1.0),
        "cloth": pbr("M_PL_Cloth", *both(cloth_px(), "pl_cloth"), rough=1.0),
        "birch": pbr("M_PL_BirchBark", save_px(birch, "pl_birch_diff"), rough=0.85),
        "plain": pbr("M_PL_Plain", plain, rough=0.9),
        "metal": pbr("M_PL_Metal", plain, rough=0.42, twosided=False),
    })
    MATS["metal"].node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.35


# ====================================================================== geometria
def sstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mul(c, k):
    return (c[0] * k, c[1] * k, c[2] * k)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


class PL(HH):
    """HH + verkkopinta, jossa väri ja UV annetaan verteksille; köydet, tukit, lankut ja levyt."""

    def qmesh(self, P, UV, C, mat, smooth=True, wrapu=False, pole0=False, pole1=False):
        nv, nu = len(P) - 1, len(P[0]) - 1
        B = []
        for j, row in enumerate(P):
            if (j == 0 and pole0) or (j == nv and pole1):
                B.append([self.bm.verts.new(row[0])] * (nu + 1))
                continue
            r = [self.bm.verts.new(p) for p in (row[:-1] if wrapu else row)]
            B.append(r + [r[0]] if wrapu else r)
        mi = self.mi(mat)
        for j in range(nv):
            for i in range(nu):
                vs, ix = [], []
                for a, c in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                    if B[c][a] not in vs:
                        vs.append(B[c][a])
                        ix.append((a, c))
                if len(vs) < 3:
                    continue
                f = self.bm.faces.new(vs)
                f.material_index = mi
                f.smooth = smooth
                for l, (a, c) in zip(f.loops, ix):
                    l[self.uv].uv = UV[c][a]
                    l[self.col] = self._c(C[c][a], P[c][a])

    def tube2(self, pts, radii, mat="bark", sides=6, color=(1, 1, 1), vtile=0.8, urep=1.0, caps=(True, True), capcol=None,
              rough=0.0, seed=0.0, rope=False, smooth=True, closed=False, capmat=None):
        """Putki ilman kiertymistä (kehys kulkee mukana). rope=True: UV köysirivistä. rough = säteen epätasaisuus."""
        pts = [V(p) for p in pts]
        n = len(pts)
        if not isinstance(radii, (list, tuple)):
            radii = [radii] * n
        d0 = (pts[1] - pts[0]).normalized()
        a = d0.orthogonal().normalized()
        P, UV, C, acc, dirs = [], [], [], 0.0, []
        for i, p in enumerate(pts):
            if closed:
                d = (pts[(i + 1) % (n - 1)] - pts[(i - 1) % (n - 1)]).normalized()
            else:
                d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            a = (a - d * a.dot(d))
            a = a.normalized() if a.length > 1e-6 else d.orthogonal().normalized()
            b = d.cross(a)
            dirs.append(d)
            if i:
                acc += (p - pts[i - 1]).length
            row, uv, cc = [], [], []
            for k in range(sides + 1):
                t = (k % sides) / sides * TAU
                q = a * math.cos(t) + b * math.sin(t)
                r = radii[i] * (1 + (rough * nz(p + q * 0.3, 2.6, seed) if rough else 0))
                pp = p + q * r
                row.append(pp)
                uv.append(row_uv("koysi", acc, k / sides) if rope else (k / sides * urep, acc / vtile))
                cc.append(color(pp) if callable(color) else color)
            P.append(row)
            UV.append(uv)
            C.append(cc)
        self.qmesh(P, UV, C, mat, smooth, wrapu=True)
        if not closed:
            for on, row, rev in ((caps[0], P[0], True), (caps[1], P[-1], False)):
                if on:
                    r = row[:-1]
                    cc = capcol or mul(color(r[0]) if callable(color) else color, 0.9 if rope else 1.1)
                    uvs = [row_uv("koysi", 0, 0.5)] * sides if rope else None
                    self.face(list(reversed(r)) if rev else r, capmat or mat, cc, tile=0.5, uvs=uvs)

    def rope(self, pts, r=0.014, sides=5, color=(1, 1, 1), caps=(False, False), closed=False):
        self.tube2(pts, r, "kirjo", sides, color, rope=True, caps=caps, closed=closed)

    def coil(self, c, axis, R, turns=2.5, r=0.013, pitch=0.026, per=8, sides=4, color=(0.9, 0.88, 0.85), sy=1.0, a0=0.0):
        """Köysikääre akselin ympäri."""
        c, d = V(c), V(axis).normalized()
        a = d.orthogonal().normalized()
        b = d.cross(a)
        n = int(turns * per)
        self.rope([c + (a * math.cos(a0 + i / per * TAU) + b * math.sin(a0 + i / per * TAU) * sy) * R + d * pitch * (i / per - turns / 2)
                   for i in range(n + 1)], r, sides, color, caps=(True, True))

    def log(self, a, b, r0, r1, sides=8, seg=4, bend=0.03, seed=0.0, col=(0.82, 0.78, 0.74), sharp0=0.0, sharp1=0.0, mat="bark",
            rough=0.16, wood=(0.98, 0.84, 0.62), butt=(0.95, 0.80, 0.58)):
        """Runko: kaarna, lievä mutka, vaaleat katkaisupinnat tai kirveellä veistetty kärki (sharp = kärjen pituus)."""
        a, b = V(a), V(b)
        d = b - a
        L = d.length
        d.normalize()
        s1 = d.orthogonal().normalized()
        s2 = d.cross(s1)

        def ctr(t):
            k = math.sin(math.pi * t) * bend
            return a + d * L * t + s1 * k * math.cos(seed * 3) + s2 * k * math.sin(seed * 3) + s2 * 0.4 * bend * math.sin(TAU * t + seed)

        def rad(t):
            return r0 + (r1 - r0) * t
        t0, t1 = sharp0 / L, 1 - sharp1 / L
        ts = [t0 + (t1 - t0) * i / seg for i in range(seg + 1)]
        tint = lambda p: mul(col, 0.86 + 0.26 * nz(p, 3.0, seed) - 0.18 * sstep(0.12, 0.0, p[2]))
        self.tube2([ctr(t) for t in ts], [rad(t) for t in ts], mat, sides, tint, vtile=0.7, urep=max(1, round(r0 * 12)), rough=rough, seed=seed,
                   caps=(not sharp0, not sharp1), capcol=butt, capmat="wood")
        for sh, te, tip in ((sharp0, t0, 0.0), (sharp1, t1, 1.0)):
            if sh:
                rr = rad(te)
                tp = ctr(tip) + s1 * rr * 0.2
                m = 0.35
                pp = [ctr(te), ctr(te) + (tp - ctr(te)) * m, tp]
                rs = [rr * 0.99, rr * 0.66, 0.006]
                if tip == 0.0:
                    pp, rs = pp[::-1], rs[::-1]
                fac = lambda p, w=wood: mul(w, 0.82 + 0.5 * nz(p, 9.0, seed))
                self.tube2(pp, rs, "wood", 6, fac, vtile=0.5, caps=(False, False), smooth=False)

    def plank(self, c, size, R=None, mat="wood", col=(0.8, 0.78, 0.74), ch=0.009, seg=2, warp_=0.006, seed=0.0, tile=0.7, dark_ends=True):
        """Veistetty lankku pitkin paikallista X:ää: viistetyt särmät, epätasaiset päät ja lievä kierous."""
        c, R = V(c), R or Matrix.Identity(3)
        L, W, T = size
        hw, ht = W / 2, T / 2
        ch = min(ch, ht * 0.7, hw * 0.7)
        sec = [(-hw + ch, -ht), (hw - ch, -ht), (hw, -ht + ch), (hw, ht - ch), (hw - ch, ht), (-hw + ch, ht), (-hw, ht - ch), (-hw, -ht + ch)]
        per = [0.0]
        for i in range(8):
            q, w = sec[i], sec[(i + 1) % 8]
            per.append(per[-1] + math.hypot(q[0] - w[0], q[1] - w[1]))
        rg = random.Random(int(seed * 977) + 5)
        e = [rg.uniform(-0.012, 0.012) for _ in range(4)]
        P, UV, C = [], [], []
        for i in range(seg + 1):
            t = i / seg
            row, uv, cc = [], [], []
            bz, by = warp_ * math.sin(math.pi * t + seed), warp_ * math.sin(TAU * t + seed * 2)
            wd = 1 + 0.05 * nz((t * 2, seed, 0), 1.0, seed)
            for k in range(9):
                y, z = sec[k % 8]
                x = -L / 2 + L * t + (e[0] * y / hw + e[1] if i == 0 else e[2] * y / hw + e[3] if i == seg else 0)
                p = c + R @ V((x, y * wd + by, z + bz))
                row.append(p)
                uv.append((per[k] / tile + seed * 0.37, x / tile + seed * 0.71))
                q = 0.90 + 0.22 * nz(p, 4.0, seed)
                if dark_ends and i in (0, seg):
                    q *= 0.86
                cc.append(mul(col, q))
            P.append(row)
            UV.append(uv)
            C.append(cc)
        # poikkileikkaus kiertää +X-akselin ympäri vastapäivään: pinnat ulos, kun kulku on +X
        self.qmesh(P, UV, C, mat, False, wrapu=False)
        for row, rev in ((P[0], True), (P[-1], False)):
            r = row[:-1]
            self.face(list(reversed(r)) if rev else r, mat, mul(col, 0.8), tile=0.3)

    def sheet(self, fn, nu, nv, mat, color, uvfn=None, t=0.012, us=None, vs=None, bottom=True, matb=None, colb=None, rimk=0.55, uvb=None, smooth=True):
        """Paksu, taipuisa levy: yläpinta fn(u, v), alapinta t:n päässä ja reunat. Normaali = du x dv."""
        us, vs = us or [i / nu for i in range(nu + 1)], vs or [j / nv for j in range(nv + 1)]
        P = [[V(fn(u, v)) for u in us] for v in vs]
        mu, mv = len(us) - 1, len(vs) - 1
        uvfn = uvfn or (lambda u, v: (u, v))
        UV = [[uvfn(u, v) for u in us] for v in vs]
        C = [[color(P[j][i], us[i], vs[j]) if callable(color) else color for i in range(mu + 1)] for j in range(mv + 1)]
        N = [[None] * (mu + 1) for _ in range(mv + 1)]
        for j in range(mv + 1):
            for i in range(mu + 1):
                du = P[j][min(i + 1, mu)] - P[j][max(i - 1, 0)]
                dv = P[min(j + 1, mv)][i] - P[max(j - 1, 0)][i]
                q = du.cross(dv)
                N[j][i] = q.normalized() if q.length > 1e-9 else V((0, 0, 1))
        self.qmesh(P, UV, C, mat, smooth)
        Q = [[P[j][i] - N[j][i] * t for i in range(mu + 1)] for j in range(mv + 1)]
        if bottom:
            cb = colb or 0.6
            CB = [[mul(C[j][i], cb) if not isinstance(cb, tuple) else cb for i in range(mu, -1, -1)] for j in range(mv + 1)]
            ub = uvb or uvfn
            self.qmesh([r[::-1] for r in Q], [[ub(u, v) for u in us[::-1]] for v in vs], CB, matb or mat, smooth)
        loop = [(i, 0) for i in range(mu)] + [(mu, j) for j in range(mv)] + [(i, mv) for i in range(mu, 0, -1)] + [(0, j) for j in range(mv, 0, -1)]
        loop.append(loop[0])
        self.qmesh([[Q[j][i] for i, j in loop], [P[j][i] for i, j in loop]], [[UV[j][i] for i, j in loop]] * 2,
                   [[mul(C[j][i], rimk * 0.8) for i, j in loop], [mul(C[j][i], rimk) for i, j in loop]], mat, False)

    def blob(self, c, r, nu, nv, mat, color, amp=0.2, freq=1.5, seed=0.0, floor=None, R=None, uvs=(2.0, 1.0), smooth=True, power=1.0):
        """Epäsäännöllinen möykky: kivi, nyytti, irtotavara."""
        c, R = V(c), R or Matrix.Identity(3)
        rx, ry, rz = r if isinstance(r, (tuple, list)) else (r, r, r)
        P, UV, C = [], [], []
        for j in range(nv + 1):
            t = (j / nv - 0.5) * math.pi
            row, uv, cc = [], [], []
            for i in range(nu + 1):
                a = (i % nu) / nu * TAU
                d = V((math.cos(a) * max(0, math.cos(t)) ** power, math.sin(a) * max(0, math.cos(t)) ** power, math.sin(t)))
                k = 1 + amp * nz(d, freq, seed) + amp * 0.4 * nz(d, freq * 2.7, seed + 3)
                p = c + R @ V((d.x * rx * k, d.y * ry * k, d.z * rz * k))
                if floor is not None and p.z < floor:
                    p.z = floor + 0.1 * (p.z - floor)
                row.append(p)
                uv.append((i / nu * uvs[0], j / nv * uvs[1]))
                cc.append(color(p) if callable(color) else color)
            P.append(row)
            UV.append(uv)
            C.append(cc)
        self.qmesh(P, UV, C, mat, smooth, wrapu=True, pole0=True, pole1=True)

    def lath(self, prof, n, mat, color, c=(0, 0, 0), R=None, uvrep=(1.0, 1.0), smooth=True, wob=0.0, seed=0.0, planar=None):
        """Pyörähdyskappale [(r, z)] alhaalta ylös = pinta ulospäin."""
        c, R = V(c), R or Matrix.Identity(3)
        P, UV, C = [], [], []
        for j, (r, z) in enumerate(prof):
            row, uv, cc = [], [], []
            for i in range(n + 1):
                a = (i % n) / n * TAU
                rr = r * (1 + wob * nz((math.cos(a), math.sin(a), z * 3), 1.4, seed))
                p = c + R @ V((math.cos(a) * rr, math.sin(a) * rr, z))
                row.append(p)
                uv.append((math.cos(a) * rr / planar, (math.sin(a) * rr + z) / planar) if planar else (i / n * uvrep[0], j / (len(prof) - 1) * uvrep[1]))
                cc.append(color(p) if callable(color) else color)
            P.append(row)
            UV.append(uv)
            C.append(cc)
        self.qmesh(P, UV, C, mat, smooth, wrapu=True, pole0=prof[0][0] < 1e-6, pole1=prof[-1][0] < 1e-6)

    def ringt(self, c, R_, r, axis=(0, 0, 1), n=12, sides=4, mat="metal", color=(0.7, 0.46, 0.17), gap=0.0, a0=0.0):
        """Rengas tai avoin kaularengas."""
        c, d = V(c), V(axis).normalized()
        a = d.orthogonal().normalized()
        b = d.cross(a)
        pts = [c + (a * math.cos(a0 + gap / 2 + (TAU - gap) * i / n) + b * math.sin(a0 + gap / 2 + (TAU - gap) * i / n)) * R_ for i in range(n + 1)]
        self.tube2(pts, r, mat, sides, color, closed=gap == 0.0, caps=(gap > 0, gap > 0))

    # ---------- riipukset ----------
    def feather(self, p, d, side, L=0.26, w=0.045, col=(0.10, 0.10, 0.12), tip=None):
        """Sulka: kaksi taittunutta puoliskoa; d = kärjen suunta, side = lavan leveyssuunta."""
        p, d = V(p), V(d).normalized()
        s = V(side)
        s = (s - d * s.dot(d)).normalized()
        n = s.cross(d)
        prof = [(0.0, 0.10), (0.22, 0.75), (0.6, 1.0), (0.86, 0.72), (1.0, 0.04)]
        P, UV, C = [], [], []
        for t, k in prof:
            m = p + d * L * t + n * (0.10 * L * t * t)
            hw = w / 2 * k
            P.append([m - s * hw - n * hw * 0.35, m, m + s * hw * 0.8 - n * hw * 0.35])
            UV.append([(0.5, 0.5)] * 3)
            c = mix(col, tip, sstep(0.55, 0.75, t)) if tip else col
            C.append([mul(c, 1.0), mul(c, 1.8), mul(c, 1.25)])
        self.qmesh(P, UV, C, "plain")

    def bone(self, a, b, r=0.012, col=(0.80, 0.74, 0.60)):
        a, b = V(a), V(b)
        ts = [(0.0, 1.0), (0.05, 1.75), (0.16, 1.2), (0.5, 0.85), (0.84, 1.15), (0.95, 1.6), (1.0, 0.9)]
        self.tube2([a + (b - a) * t for t, _ in ts], [r * k for _, k in ts], "plain", 5, lambda p: mul(col, 0.92 + 0.2 * nz(p, 30, 1)))

    def disc(self, c, n, r, col=(0.52, 0.365, 0.185)):
        """Pronssilevy: kupera, keskellä nysty."""
        R = V(n).normalized().to_track_quat('Z', 'Y').to_matrix()
        self.lath([(0, -0.004), (r, -0.003), (r, 0.003), (r * 0.78, 0.002), (r * 0.7, 0.007), (r * 0.3, 0.010), (r * 0.26, 0.018), (0, 0.021)],
                  10, "metal", lambda p: mul(col, 0.9 + 0.3 * nz(p, 20, 2)), c, R)

    def bell(self, c, r=0.022, h=0.05, col=(0.50, 0.35, 0.18)):
        c = V(c)
        self.lath([(r * 0.8, -h), (r, -h), (r * 0.8, -h * 0.55), (r * 0.42, -h * 0.1), (0, 0)], 7, "metal", col, c)

    def hanging(self, top, length, items, seed=0, face=(0, -1, 0)):
        """Naru, jossa riippuu luita, sulkia, levyjä ja kelloja; items ylhäältä alas."""
        top, fc = V(top), V(face).normalized()
        side = UP.cross(fc).normalized()
        rg = random.Random(seed)
        self.rope([top, top - UP * length], 0.0045, 3, (0.6, 0.5, 0.42))
        n = len(items)
        for i, it in enumerate(items):
            p = top - UP * length * ((i + 1) / n) + fc * 0.012
            if it == "f":
                for s in ((-0.55, 0.0, 0.5) if i == n - 1 else (-0.4, 0.45)):
                    self.feather(p + fc * 0.006 * (1 + s), -UP + side * s * 0.55, side, rg.uniform(0.17, 0.25), 0.042, (0.085, 0.085, 0.105),
                                 (0.55, 0.52, 0.46) if rg.random() < 0.3 else None)
            elif it == "b":
                w = rg.uniform(0.05, 0.075)
                tl = rg.uniform(-0.02, 0.02)
                self.bone(p - side * w + UP * tl, p + side * w - UP * tl, rg.uniform(0.008, 0.011))
            elif it == "B":
                self.bone(p, p - UP * rg.uniform(0.11, 0.16), 0.0105)
            elif it == "d":
                self.disc(p + fc * 0.004, fc, rg.uniform(0.028, 0.04))
            elif it == "k":
                self.bell(p, 0.02, 0.046)


# ====================================================================== jurtta
class Dome:
    """Jurtan pinta: kulma th (0 = ovi eli -Y, kasvaa +X:n suuntaan) ja pituus l maasta huipulle pintaa pitkin."""

    def __init__(self, R, H, zw, seed, ribs, sag=0.035, rc=0.26, lean=(0.05, 0.05), cone=0.2):
        self.R, self.H, self.zw, self.seed, self.ribs, self.sag, self.rc, self.lean = R, H, zw, seed, ribs, sag, rc, lean
        self.yd = R + 0.07                                 # ovitason etäisyys
        prof = [(R * (0.95 + 0.05 * math.sin(math.pi / 2 * max(0, z) / zw)), z) for z in np.linspace(-0.12, zw, 24)]
        for ph in np.linspace(0, math.pi / 2, 160)[1:]:
            r = R * ((1 - cone) * max(0, math.cos(ph)) ** 0.9 + cone * (1 - ph / (math.pi / 2)))
            if r < rc:
                break
            prof.append((r, zw + (H - zw) * math.sin(ph)))
        self.prof, self.cum = prof, [0.0]
        for a, b in zip(prof, prof[1:]):
            self.cum.append(self.cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        self.L = self.cum[-1]
        self.lw = self.cum[23]                              # seinän yläreuna pintaa pitkin

    def rz(self, l):
        l = min(self.L, max(0.0, l))
        i = min(len(self.cum) - 2, int(np.searchsorted(self.cum, l, side="right")) - 1)
        f = (l - self.cum[i]) / (self.cum[i + 1] - self.cum[i])
        (r0, z0), (r1, z1) = self.prof[i], self.prof[i + 1]
        return r0 + (r1 - r0) * f, z0 + (z1 - z0) * f

    def l_at(self, z):
        return float(np.interp(z, [p[1] for p in self.prof], self.cum))

    def base(self, th, l):
        r, z = self.rz(l)
        up = sstep(self.zw - 0.15, self.zw + 0.5, z) * (1 - 0.75 * sstep(self.L - 1.2, self.L, l))
        rib = 0.5 - 0.5 * math.cos(self.ribs * th + self.seed)
        q = V((math.sin(th) * r, -math.cos(th) * r, z))
        d = -self.sag * up * rib * 1.5 + 0.055 * nz(q, 0.8, self.seed) + 0.02 * nz(q, 2.4, self.seed + 4)
        d -= 0.025 * (1 - up) * rib * sstep(0.1, 0.6, z)
        r2 = r * (1 + 0.018 * math.sin(2 * th + self.seed)) + d
        z2 = z + d * 0.7 * up
        k = max(0.0, z / self.H) ** 2
        p = V((math.sin(th) * r2 + self.lean[0] * k, -math.cos(th) * r2 + self.lean[1] * k, z2))
        if p.y < 0:                                        # ovilippa: pinta vedetään ovikehyksen tasoon
            w = (1 - sstep(0.86, 1.75, abs(p.x))) * (1 - sstep(2.18, 2.75, z))
            p.y += (-self.yd - 0.25 * d * (1 - w) - p.y) * w
        return p

    def pt(self, th, l, off=0.0):
        l = min(l, self.L)
        p = self.base(th, l)
        if not off:
            return p
        e = 0.03
        du = self.base(th + e / 2, l) - self.base(th - e / 2, l)
        dv = self.base(th, min(self.L, l + e)) - self.base(th, max(0, l - e))
        return p + du.cross(dv).normalized() * off


def hide_patch(b, S, th0, th1, l0, l1, tone, rg, cell=0.24, jit=0.07, off=0.0, lift=0.05, soot=0.0, stitch=0.0):
    """Yksi vuodanpala: epäsäännöllinen reuna, paksuus, alareuna irti edellisestä palasta. Palat ladotaan alhaalta ylös
    kuin paanut, joten alareuna on ulompana kuin yläreuna."""
    r = S.rz((l0 + l1) / 2)[0]
    W, H = (th1 - th0) * r, l1 - l0
    c = [(rg.uniform(-jit, jit), rg.uniform(-jit, jit)) for _ in range(4)]            # kulmat: va, oa, oy, vy
    s = rg.uniform(0, 90)
    e, ev = min(0.2, 0.045 / W), min(0.2, 0.045 / H)
    nu, nv = max(2, round(W / cell)), max(2, round(H / cell))
    us = [0] + [e + (1 - 2 * e) * i / nu for i in range(nu + 1)] + [1]
    vs = [0] + [ev + (1 - 2 * ev) * i / nv for i in range(nv + 1)] + [1]
    ang = rg.choice((0, math.pi / 2, math.pi)) + rg.uniform(-0.5, 0.5)
    ca, sa, ox, oy = math.cos(ang), math.sin(ang), rg.random(), rg.random()

    def loc(u, v):
        x, y = 2 * u - 1, 2 * v - 1
        x2, y2 = x * (1 - 0.05 * y ** 4), y * (1 - 0.06 * x ** 4)
        jx = (c[0][0] * (1 - u) + c[1][0] * u) * (1 - v) + (c[3][0] * (1 - u) + c[2][0] * u) * v
        jy = (c[0][1] * (1 - u) + c[1][1] * u) * (1 - v) + (c[3][1] * (1 - u) + c[2][1] * u) * v
        ex, ey = abs(x) ** 3 * math.copysign(1, x), abs(y) ** 3 * math.copysign(1, y)
        wob = 0.045 * nz((v * H * 2.3, s, x), 1.0, s) + 0.018 * nz((v * H * 7, s, x), 1.0, s)
        wob2 = 0.055 * nz((u * W * 1.9, y, s), 1.0, s) + 0.022 * nz((u * W * 6, y, s), 1.0, s)
        return (0.5 + x2 / 2) * W + jx + abs(ex) * wob, (0.5 + y2 / 2) * H + jy + abs(ey) * wob2

    def curl(u, v):
        g = max(0.0, nz((u * W * 1.7, s, 3), 1.0, s) + 0.25)
        g2 = max(0.0, nz((v * H * 2.0, s, 7), 1.0, s))
        return lift * (g * max(0, 1 - v / 0.3) ** 2 + 0.5 * g2 * max(0, 1 - min(u, 1 - u) / 0.15) ** 2 * (1 - sstep(0.35, 0.6, v)))

    tree = BVHTree.FromBMesh(b.bm)

    def under(u, v):                                        # alla olevan kerroksen korkeus tässä kohdassa
        x, y = loc(min(1, max(0, u)), min(1, max(0, v)))
        th, l = th0 + x / r, l0 + y
        p, q = S.pt(th, l), S.pt(th, l, 0.4)
        hit = tree.ray_cast(q, (p - q).normalized(), 0.5)
        return 0.4 - hit[3] if hit[0] else -1.0

    def height(u, v):
        """Limityksen mukainen korkeus, kuitenkin aina alla olevan palan yläpuolella myös verkon ruutujen välissä."""
        o = 0.006 + 0.042 * (1 - v) + 0.013 * u + off + curl(u, v)
        g = (-0.9, -0.6, -0.3, 0.0, 0.3, 0.6, 0.9)
        return max(o, min(0.17, 0.008 + max(under(u + a / nu, v + c / nv) for a in g for c in g)))

    P, Q, UV, C = [], [], [], []
    for v in vs:
        rp, rq, ru, rc = [], [], [], []
        for u in us:
            x, y = loc(u, v)
            th, l = th0 + x / r, l0 + y
            o = height(u, v)
            edge = u in (0, 1) or v in (0, 1)
            p = S.pt(th, l, o - (0.006 if edge else 0))
            rp.append(p)
            if edge:
                rq.append(S.pt(th + (0.02 / r if u == 0 else -0.02 / r if u == 1 else 0), l + (0.02 if v == 0 else -0.02 if v == 1 else 0),
                               max(-0.012, o - 0.045)))
            else:
                rq.append(None)
            ru.append(((x * ca - y * sa) / 1.5 + ox, (x * sa + y * ca) / 1.5 + oy))
            k = 0.94 + 0.20 * nz(p, 1.3, s) + 0.10 * nz(p, 5.0, s)
            if edge:
                k *= 0.70
            k *= 1 - 0.34 * sstep(0.55, 0.0, p.z + 0.12 * nz(p, 2.0, 3.0))              # kostea ja kurainen helma
            k *= 1 - (0.22 + soot) * sstep(S.L - 1.3, S.L - 0.1, l)                      # savu tummentaa lakea
            streak = nz((th * r * 2.2, l * 0.25, 1), 1.0, 11.0)
            k *= 1 - 0.13 * max(0, streak) * 1.6
            rc.append(mul(tone, k))
        P.append(rp)
        Q.append(rq)
        UV.append(ru)
        C.append(rc)
    risen = {}
    for _ in range(8):                                      # kupera kohta: verkon jänne ei saa painua alemman palan alle
        up = {}
        for j in range(len(vs) - 1):
            for i in range(len(us) - 1):
                p0, p1, p2, p3 = P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]
                nn = (p2 - p0).cross(p3 - p1)
                if nn.length < 1e-6:
                    continue
                nn.normalize()
                for fu in (0.0, 0.25, 0.5, 0.75, 1.0):
                    for fv in (0.0, 0.25, 0.5, 0.75, 1.0):
                        q = p0.lerp(p1, fu).lerp(p3.lerp(p2, fu), fv)
                        hit = tree.ray_cast(q + nn * 0.24, -nn, 0.24)
                        if hit[0]:
                            for k in ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)):
                                if 0.246 - hit[3] > up.get(k, (0,))[0]:
                                    up[k] = (0.246 - hit[3], nn)
        for (j, i), (d, nn) in up.items():
            d = min(d * 0.8, (0.15 if l1 < S.L else 0.07) - risen.get((j, i), 0.0))        # katto: laelle ei saa nousta huippua
            risen[(j, i)] = risen.get((j, i), 0.0) + d
            P[j][i] = P[j][i] + nn * d
    b.qmesh(P, UV, C, "hide")
    mu, mv = len(us) - 1, len(vs) - 1
    loop = [(i, 0) for i in range(mu)] + [(mu, j) for j in range(mv)] + [(i, mv) for i in range(mu, 0, -1)] + [(0, j) for j in range(mv, 0, -1)]
    loop.append(loop[0])
    b.qmesh([[Q[j][i] for i, j in loop], [P[j][i] for i, j in loop]], [[UV[j][i] for i, j in loop]] * 2,
            [[mul(C[j][i], 0.30) for i, j in loop], [mul(C[j][i], 0.78) for i, j in loop]], "hide", False)
    if stitch:                                              # harva nahkanyöritys palan ala- ja sivureunassa
        for side in rg.sample(("b", "l", "r"), 2):
            n = int((W if side == "b" else H) / 0.085)
            for i in range(1, n):
                t = i / n + rg.uniform(-0.01, 0.01)
                u, v = (t, 0.0) if side == "b" else (0.0 if side == "l" else 1.0, t)
                x, y = loc(u, v)
                dx, dy = (rg.uniform(-0.012, 0.012), 0.032) if side == "b" else (0.032, rg.uniform(-0.012, 0.012))
                o = height(u, v)
                th, l = th0 + x / r, l0 + y
                a, m, d = S.pt(th - dx / r, l - dy, 0.012), S.pt(th, l, o + 0.012), S.pt(th + dx / r, l + dy, o + 0.002)
                if dx < 0 and side != "b":
                    a, d = d, a
                w = V((0, 0, 0.0055)) if side != "b" else V((math.cos(th), math.sin(th), 0)) * 0.0055
                col = (0.20, 0.15, 0.12)
                for p, q in ((a, m), (m, d)):
                    f = [p - w, q - w, q + w, p + w] if side != "b" else [p - w, p + w, q + w, q - w]
                    b.face(f, "hide", col, uvs=[(0.5, 0.5)] * 4)


def mend(b, S, th, l, w, h, tone, rg):
    """Paikka paikan päällä: nousee niin ylös, ettei alla olevien palojen reuna puhkea läpi."""
    tree, r, top = BVHTree.FromBMesh(b.bm), S.rz(l + h / 2)[0], 0.0
    for i in range(6):
        for j in range(6):
            p, q = S.pt(th + w / r * i / 5, l + h * j / 5), S.pt(th + w / r * i / 5, l + h * j / 5, 0.5)
            hit = tree.ray_cast(q, (p - q).normalized(), 0.6)
            if hit[0]:
                top = max(top, 0.5 - hit[3])
    hide_patch(b, S, th, th + w / r, l, l + h, tone, rg, 0.25, 0.04, off=min(0.10, top - 0.004), lift=0.012, stitch=1.0)


def shell(b, S, off, nu, nv, inward=False, color=(0.3, 0.25, 0.2), l1=None):
    P, UV, C = [], [], []
    for j in range(nv + 1):
        l = (l1 or S.L) * j / nv
        row = [S.pt(-math.pi + TAU * i / nu, l, off) for i in range(nu)]
        row.append(row[0].copy())
        P.append(row)
        UV.append([(i / nu * 12, l / 1.5) for i in range(nu + 1)])
        C.append([color(p) if callable(color) else color for p in row])
    if inward:
        P, UV, C = [r[::-1] for r in P], [r[::-1] for r in UV], [r[::-1] for r in C]
    b.qmesh(P, UV, C, "hide", wrapu=True)


def cut_door(b, S, hw, top):
    """Leikkaa oviaukon kaikista tähän mennessä tehdyistä kerroksista."""
    def near():
        fs = [f for f in b.bm.faces if (lambda c: c.y < -S.R * 0.55 and abs(c.x) < 1.5 and c.z < 2.8)(f.calc_center_median())]
        return fs + list({e for f in fs for e in f.edges}) + list({v for f in fs for v in f.verts})
    for co, no in (((hw, 0, 0), (1, 0, 0)), ((-hw, 0, 0), (-1, 0, 0)), ((0, 0, top), (0, 0, 1))):
        bmesh.ops.bisect_plane(b.bm, geom=near(), plane_co=co, plane_no=no, dist=1e-5)
    dead = [f for f in b.bm.faces if (lambda c: c.y < -S.R * 0.4 and abs(c.x) < hw and c.z < top)(f.calc_center_median())]
    bmesh.ops.delete(b.bm, geom=dead, context='FACES')


def felt_band(b, S, row, z0, height, th_a, th_b, sub=4, off=0.066, seed=0.0, loose=0.02, tone=(1, 1, 1), over=False):
    """Kirjailtu huopavyö: lohkoreuna leikattu verkkoon, vyö notkuu ripustusten välissä ja alareuna on irti."""
    y0, y1 = ROW[row]
    px = height / (y1 - y0)                                 # metriä pikseliä kohti
    wid = AW * px                                           # kuvan leveys metreinä
    n_sc = SCALLOP[row][0]
    r = S.rz(S.l_at(z0 + height / 2))[0]
    LEN = (th_b - th_a) * r
    cols = round(LEN / (wid / n_sc)) * sub
    rows = [0.0, None, 1.0]                           # None = lohkojen yläpuolella
    P, UV, C, Q = [], [], [], []
    l0 = S.l_at(z0)
    rise = [0.0] * (cols + 1)
    if over:                                                # vyö nousee ehjänä kaikkien alla olevien palojen päälle
        tree = BVHTree.FromBMesh(b.bm)
        for i in range(cols + 1):
            th = th_a + (th_b - th_a) * i / cols
            for k in range(13):
                l = l0 - 0.05 + (height + 0.09) * k / 12
                p, q = S.pt(th, l), S.pt(th, l, 0.5)
                hit = tree.ray_cast(q, (p - q).normalized(), 0.5)
                if hit[0]:
                    rise[i] = max(rise[i], 0.5 - hit[3] + 0.014 - off)
        rise = [max(rise[max(0, i - 5):i + 6]) for i in range(cols + 1)]
        rise = [sum(w) / len(w) for w in (rise[max(0, i - 3):i + 4] for i in range(cols + 1))]
    for j, v in enumerate(rows):
        rp, ru, rc, rq = [], [], [], []
        for i in range(cols + 1):
            t = i / cols
            xpx = i / sub * (AW / n_sc)
            yb = scallop_y(row, xpx)
            y = yb if j == 0 else SCALLOP[row][1] + 14 if v is None else v * (y1 - y0)
            th = th_a + (th_b - th_a) * t
            hang = 0.030 * nz((th * r * 0.7, 0, seed), 1.0, seed) - 0.022 * abs(math.sin(th * r * 2.1 + seed))
            fl = [0.030, 0.014, 0.0][j]
            o = off + rise[i] + fl + loose * [1.0, 0.7, 0.0][j] * (0.5 + nz((th * r * 2.6, j * 0.2, seed), 1.0, seed + 2))
            l = l0 + y * px + hang
            p = S.pt(th, l, o)
            rp.append(p)
            ru.append(row_uv(row, xpx / AW, y / (y1 - y0)))
            k = (0.90 + 0.30 * nz(p, 1.1, seed)) * (0.86 if j == 0 else 1.0)
            rc.append(mul(tone, k))
            rq.append(S.pt(th, l + (0.012 if j == 0 else -0.012), max(0.0, o - 0.035)))
        P.append(rp)
        UV.append(ru)
        C.append(rc)
        Q.append(rq)
    b.qmesh(P, UV, C, "kirjo")
    dk = [[mul(c, 0.35) for c in C[0]], [mul(c, 0.6) for c in C[0]]]
    b.qmesh([Q[0], P[0]], [UV[0], UV[0]], dk, "kirjo", False)
    b.qmesh([P[-1], Q[-1]], [UV[-1], UV[-1]], dk[::-1], "kirjo", False)


def drape(b, S, path, r=0.014, tree=None, sides=5, col=(0.9, 0.86, 0.8), step=0.2, extra=0.0, tail=None):
    """Köysi pinnalla: jokainen piste lasketaan alla olevaan kerrokseen säteellä, pingotettuna yli kuoppien."""
    ln = 0.0
    P0 = [S.pt(*q) for q in path]
    for a, c in zip(P0, P0[1:]):
        ln += (c - a).length
    n = max(2, int(ln / step))
    seg = len(path) - 1
    def at(t):
        k = min(seg - 1, int(t))
        f = t - k
        th, l = path[k][0] + (path[k + 1][0] - path[k][0]) * f, path[k][1] + (path[k + 1][1] - path[k][1]) * f
        p, q = S.pt(th, l), S.pt(th, l, 0.6)
        d = (p - q).normalized()
        h = tree.ray_cast(q, d, 0.75)
        return p, -d, 0.6 - h[3] if h[0] else 0.02
    pts, off = [], []
    for i in range(n + 1):
        p, d, o = at(i / n * seg)
        near = [at(min(seg, max(0, (i + e) / n * seg)))[2] for e in (-0.5, -0.25, 0.25, 0.5)]
        off.append(max([o] + near))
        pts.append((p, d))
    off = [min(o, 0.20) for o in off]
    env = [max(off[max(0, i - 1):i + 2]) for i in range(n + 1)]
    env = [(env[max(0, i - 1)] + 2 * env[i] + env[min(n, i + 1)]) / 4 for i in range(n + 1)]
    out = [p + d * (max(e, o) * 0.6 + o * 0.4 + r * 0.55 + extra) for (p, d), e, o in zip(pts, env, off)]
    b.rope(out + (tail or []), r, sides, col, caps=(True, True))
    return out


def peg(b, p, out, rg):
    p = V(p)
    b.tube2([p + out * -0.05 + V((0, 0, -0.14)), p + out * 0.02 + V((0, 0, 0.10)), p + out * 0.05 + V((0, 0, 0.17))], [0.017, 0.024, 0.021], "wood", 5,
            mul((0.62, 0.55, 0.46), rg.uniform(0.85, 1.1)), caps=(False, True))


def door_frame(b, S, seed, hw=0.565, top=2.0, col=(0.62, 0.57, 0.50), post_top=2.32, r=0.105, flap=1, flapw=0.62, flaptone=(0.62, 0.5, 0.38), rot=False):
    """Karkeat pylväät, päällyspuu, kynnyshirsi, sidokset ja sivuun vedetty läppä. hw = vapaan aukon puolikas."""
    y = -(S.yd + 0.05)
    rg = random.Random(seed)
    for s in (-1, 1):
        x = s * (hw + r + 0.012)
        dx, pt = rg.uniform(0.0, 0.03) * s, post_top + rg.uniform(-0.08, 0.05)
        pts = [V((x, y, -0.15)), V((x + dx * 0.4, y - 0.01, 0.6)), V((x + dx + 0.01 * s, y + 0.01, 1.3)), V((x + dx, y, 1.95)), V((x + dx * 0.6, y + 0.015, pt))]
        b.tube2(pts, [r, r * 0.98, r * 0.93, r * 0.95, r * 0.86], "wood", 9, lambda p: mul(col, 0.9 + 0.35 * nz(p, 2.4, seed) - 0.25 * sstep(0.4, 0.0, p.z)),
                vtile=0.9, urep=1.0, rough=0.16, seed=seed + s, capcol=mul(col, 1.25))
        # sisempi pielilauta sulkee seinän reunan
        b.plank((s * (hw + 0.045), y + 0.16, 1.0), (2.2, 0.20, 0.05), Matrix(((0, 0, 1), (0, 1, 0), (-1, 0, 0))), col=mul(col, 0.62), seed=seed + s * 0.3, seg=1)
    r2 = r * 0.92
    zl = top + r2 + 0.012
    xl, xr = -(hw + 0.42), hw + 0.42
    if flap > 0:
        xr = hw + 0.30 + flapw
    elif flap < 0:
        xl = -(hw + 0.30 + flapw)
    yl = y - 0.03
    b.tube2([V((xl, yl + 0.02, zl + 0.03)), V((-0.5, yl, zl + 0.006)), V((0.1, yl - 0.01, zl + 0.004)), V((0.6, yl, zl + 0.01)), V((xr, yl + 0.02, zl - 0.005))],
            [r2 * 1.02, r2, r2 * 0.95, r2, r2 * 0.86], "wood", 9, lambda p: mul(col, 0.95 + 0.35 * nz(p, 2.4, seed + 7)), vtile=0.9, rough=0.14, seed=seed + 9,
            capcol=mul(col, 1.3))
    # kynnys: halkaistu hirsi, yläpinta kulunut
    b.tube2([V((-(hw + 0.26), y - 0.04, 0.015)), V((0, y - 0.05, 0.02)), V((hw + 0.28, y - 0.03, 0.01))], [0.085, 0.08, 0.078], "wood", 8,
            lambda p: mul(col, 0.92 + 0.3 * sstep(0.03, 0.09, p.z) * (1 - abs(p.x))), vtile=0.9, rough=0.1, seed=seed + 5, capcol=mul(col, 1.2))
    for s in (-1, 1):                                       # ristisidokset
        c = V((s * (hw + r + 0.02), y - 0.015, zl))
        for tilt in (0.5, -0.5):
            b.coil(c, (math.cos(tilt) * 1.0, 0.0, math.sin(tilt) * 1.6), r * 1.42, 2.0, 0.013, 0.03, 8, 4, a0=rg.uniform(0, 3))
        b.coil((s * (hw + r + 0.02), y, 0.14), (0, 0, 1), r * 1.12, 1.5, 0.012, 0.03, 8, 4)
    if flap:                                                # ovitalja: vedetty sivuun päällyspuun jatketta pitkin ja sidottu
        s = 1 if flap > 0 else -1
        x0, x1 = hw + 0.075, hw + 0.20 + flapw
        zt = zl - r2 * 0.2

        def fn(u, v):
            z = zt * (1 - v) + 0.16 * v
            g = math.exp(-((z - 1.12) / 0.34) ** 2)
            wd_ = (x1 - x0) * (1 - 0.50 * g) * (1 - 0.10 * v)
            uu = u if s > 0 else 1 - u
            x = x0 + 0.02 * g + uu * wd_
            pl = (0.055 - 0.018 * g) * math.sin(uu * TAU * 2.6 + 0.8 * v) * (0.45 + 0.55 * min(1, v * 4))
            yy = y - r - 0.055 - pl - 0.05 * g * math.sin(math.pi * uu) + 0.03 * nz((uu * 2, v * 3, seed), 1.0, seed)
            return V((s * x, yy + 0.10 * uu * uu, z + 0.05 * nz((uu * 3, 0, seed), 1.0, seed) * v))
        fl = lambda u, v: fn(1 - u, v)                       # ulkopinta poispäin seinästä
        fcol = lambda p, u, v: mul(flaptone, (0.92 + 0.3 * nz(p, 2.5, seed)) * (1 - 0.25 * sstep(0.7, 0.2, p.z)) * (0.8 if u in (0, 1) or v in (0, 1) else 1))
        b.sheet(fl, 14, 8, "hide", fcol, lambda u, v: (u * 0.7 + 0.1, -v * 1.3), t=0.014, matb="fur" if rot else None, colb=(0.5, 0.42, 0.34) if rot else 0.5)
        c = V((s * (x0 + 0.02 + (x1 - x0) * 0.24), y - r - 0.055, 1.12))
        b.coil(c, (0, 0, 1), (x1 - x0) * 0.285, 2.0, 0.013, 0.028, 12, 4, sy=0.55)
        for k in range(4):                                  # ripustuslenkit
            x = s * (x0 + 0.06 + k * (x1 - x0 - 0.12) / 3)
            b.coil((x, yl + 0.005, zl), (1, 0, 0.15), r2 * 1.12, 1.15, 0.010, 0.02, 7, 3)
    return y, zl


def crown(b, S, tone, rg, poles=0, open_dir=0.6):
    """Savuaukko: taivutettu vanne, orsiristikko ja vino savuläppä."""
    top = S.pt(0, S.L)
    c = sum((S.pt(i * TAU / 8, S.L) for i in range(8)), V((0, 0, 0))) / 8
    zc = c.z
    pts = [c + V((math.sin(i / 16 * TAU) * (S.rc + 0.03), -math.cos(i / 16 * TAU) * (S.rc + 0.03), 0.03)) for i in range(17)]
    b.tube2(pts, 0.032, "wood", 6, (0.52, 0.46, 0.4), closed=True)
    if poles:                                               # riukujen päät törröttävät laesta
        for i in range(poles):
            a = i / poles * TAU + rg.uniform(-0.2, 0.2)
            q = V((math.sin(a), -math.cos(a), 0))
            L2 = rg.uniform(0.42, 0.72)
            b.tube2([c + q * (S.rc * 0.9) - V((0, 0, 0.12)), c - q * 0.02 + V((0, 0, 0.14)), c - q * (0.34 * L2) + V((0, 0, 0.14 + L2 * 0.8))], [0.03, 0.026, 0.017], "wood", 6,
                    mul((0.50, 0.44, 0.38), rg.uniform(0.85, 1.1)), caps=(False, True))
        b.coil(c + V((0, 0, 0.14)), (0, 0, 1), 0.075, 2.5, 0.014, 0.03, 8, 4)
    a0 = open_dir

    def fn(u, v):
        x, y = (u - 0.5) * 1.02, (v - 0.5) * 0.98
        q = math.hypot(x, y)
        dr = max(0.0, q - S.rc - 0.02)
        z = zc + 0.085 - dr * 0.62 - dr * dr * 0.5 + 0.03 * nz((x * 3, y * 3, 0), 1.0, S.seed)
        z += 0.10 * sstep(0.1, 0.5, v)                      # avoin reuna kohollaan
        x += 0.05 * nz((v * 4, 1, 0), 1.0, S.seed)
        y += 0.05 * nz((u * 4, 2, 0), 1.0, S.seed) - 0.20
        return V((c.x + math.cos(a0) * x - math.sin(a0) * y, c.y + math.sin(a0) * x + math.cos(a0) * y, z))
    if not poles:
        b.sheet(fn, 9, 8, "hide", lambda p, u, v: mul(tone, 0.72 + 0.3 * nz(p, 3, 2)), lambda u, v: (u * 0.7, v * 0.7), t=0.014)
    return c


def interior(b, S, seed, poles=10, bed=True):
    """Sisäpuoli: tumma pinta sisäänpäin, lattia, ristikkoseinän ja ruoteiden vihje sekä taljakasa perällä."""
    dk = lambda p: mul((0.20, 0.165, 0.135), 0.75 + 0.5 * sstep(0.0, -S.R, p.y))
    shell(b, S, -0.10, 24, 7, True, dk)
    for i in range(poles):
        th = TAU * (i + 0.5) / poles + 0.12
        if abs((th + math.pi) % TAU - math.pi) < 0.35:
            continue
        b.tube2([S.pt(th, 0.12, -0.12), S.pt(th, S.lw, -0.13), S.pt(th, S.lw + (S.L - S.lw) * 0.5, -0.13), S.pt(th, S.L, -0.10)], 0.024, "wood", 3, (0.26, 0.21, 0.17), caps=(False, False))
    if bed:
        for i, (x, y, rx, ry, rz) in enumerate(((-S.R * 0.42, S.R * 0.42, 0.62, 0.42, 0.2), (S.R * 0.38, S.R * 0.5, 0.5, 0.4, 0.24), (0.05, S.R * 0.62, 0.35, 0.28, 0.32))):
            b.blob((x, y, 0.1), (rx, ry, rz), 10, 5, "hide", (0.27, 0.215, 0.17), 0.35, 1.6, seed + i, floor=0.02)


def floor(b, S):
    """Tallattu maalattia kynnykselle asti (oviaukon leikkauksen jälkeen, muuten leikkaus veisi siitä palan)."""
    n = 28
    ring = [S.pt(TAU * i / n, 0.14, 0.02 if i in (0, 1, n - 1) else -0.07) for i in range(n)]
    c = b.bm.verts.new((0, 0, 0.012))
    vs = [b.bm.verts.new((p.x, p.y, 0.012)) for p in ring]
    mi = b.mi("hide")
    for i in range(n):
        f = b.bm.faces.new((c, vs[i], vs[(i + 1) % n]))
        f.material_index = mi
        for l in f.loops:
            q = l.vert.co
            l[b.uv].uv = (q.x / 1.5, q.y / 1.5)
            l[b.col] = b._c(mul((0.34, 0.28, 0.22), 0.5 + 0.5 * sstep(0.3, -S.R, q.y)), q)


def hem_stones(b, S, n, rg, door=0.5):
    """Painokiviä helman päällä."""
    for i in range(n):
        th = rg.uniform(door, TAU - door)
        p = S.pt(th, 0.12, 0.10)
        r = rg.uniform(0.09, 0.17)
        g = rg.uniform(0.36, 0.52)
        b.blob((p.x, p.y, 0.035), (r * 1.25, r, r * 0.72), 7, 4, "hide", lambda q, g=g: mul((g, g * 0.985, g * 0.94), (0.92 + 0.4 * nz(q, 9, i)) * (0.65 + 0.35 * sstep(0, 0.09, q.z))),
               0.42, 1.5, i * 3.1 + S.seed, R=Matrix.Rotation(rg.uniform(0, 3), 3, 'Z'), smooth=False)


def rope_net(b, S, rg, n_rad, z_top, z_bot, dth, r=0.014, col=(0.86, 0.8, 0.72), ground=6, wall_x=True):
    """Köydet: laelta vyölle ristiin, vyön ylä- ja alareunan vyököydet sekä sidokset maapaaluihin."""
    tree = BVHTree.FromBMesh(b.bm)
    da = math.asin(min(0.95, 0.78 / S.R))
    lt, lb = S.l_at(z_top), S.l_at(z_bot)
    lc = S.L - 0.10
    norm = lambda t: (t + math.pi) % TAU - math.pi
    for i in range(n_rad):
        for s in ((-1, 1) if dth else (0,)):
            t0 = TAU * (i + 0.5) / n_rad + rg.uniform(-0.05, 0.05)
            t1 = t0 + s * dth + rg.uniform(-0.06, 0.06)
            lend = lt - 0.05                                  # päät jäävät vyököyden alle
            if abs(norm(t1)) < da:                          # oven yllä köysi päättyy päällyspuuhun
                lend = S.l_at(2.30)
            mid = ((t0 + t1) / 2 + rg.uniform(-0.03, 0.03), (lc + lend) / 2)
            drape(b, S, [(t0, lc), mid, (t1, lend)], r, tree, 4, col, 0.28)
    ring = [(TAU * i / 16, S.L - 0.42 + 0.03 * math.sin(i * 2.2)) for i in range(17)]
    drape(b, S, ring, r, tree, 4, col, 0.3)
    for l, sg in ((lt, 0.03), (lb, 0.06)):                  # vyököydet pylväältä pylväälle, notkuen
        path = []
        for i in range(37):
            th = da + (TAU - 2 * da) * i / 36
            path.append((th, l + 0.02 * nz((th * 2, l, 0), 1.0, 3.0) - sg * abs(math.sin(i / 36 * math.pi * 7))))
        drape(b, S, path, r * 1.1, tree, 5, col, 0.3)
    for i in range(ground):                                 # vyöltä maahan, joka toinen ristissä
        th = da + 0.25 + (TAU - 2 * da - 0.5) * i / (ground - 1)
        for s in ((-1, 1) if wall_x and i % 2 else (0,)):
            t1 = th + s * 0.42 / S.R * 1.6
            q = S.pt(t1, 0.16)
            out = V((math.sin(t1), -math.cos(t1), 0))
            p = V((q.x, q.y, 0.07)) + out * 0.24
            drape(b, S, [(th, lb - 0.02), ((th + t1) / 2, (lb + 0.4) / 2), (t1, 0.42)], r * 0.9, tree, 4, col, 0.28, tail=[p])
            peg(b, V((p.x, p.y, 0)), out, rg)


def courses(b, S, rows, tones, rg, soot=0.0, cell=0.35, stitch=0.2):
    for k, (l0, l1, n, jit) in enumerate(rows):
        ws = [rg.uniform(0.62, 1.45) for _ in range(n)]
        tot, th = sum(ws), rg.uniform(0, 1)
        r = S.rz((l0 + l1) / 2)[0]
        last = None
        for w in ws:
            dt = w / tot * TAU
            ov = rg.uniform(0.05, 0.12) / r
            tone = rg.choice([t for t in tones if t != last])
            last = tone
            a, c = l0 + rg.uniform(-jit, jit * 0.4), l1 + rg.uniform(0.03, 0.12)
            hide_patch(b, S, th - ov, th + dt, a, c if l1 < S.L else S.L + 0.10, mul(tone, rg.uniform(0.9, 1.08)), rg, cell, 0.05, soot=soot,
                       stitch=1.0 if rg.random() < stitch else 0.0)
            th += dt


def build_jurtta_a(col):
    b = PL("jurtta_a", 401)
    rg = random.Random(401)
    S = Dome(3.12, 2.98, 1.52, 2.0, 15, 0.045, 0.28, (0.06, 0.05))
    tones = [(0.80, 0.665, 0.49), (0.90, 0.80, 0.62), (0.66, 0.565, 0.46), (0.62, 0.465, 0.335), (0.72, 0.60, 0.50), (0.84, 0.70, 0.50)]
    shell(b, S, -0.035, 30, 7, color=(0.34, 0.27, 0.2))
    L, lw = S.L, S.lw
    courses(b, S, [(0.0, 0.92, 9, 0.02), (0.82, lw + 0.28, 9, 0.05), (lw + 0.12, lw + 1.02, 11, 0.14), (lw + 0.86, lw + 1.75, 8, 0.16), (lw + 1.55, L, 6, 0.14)], tones, rg)
    for th, l, w, h, t in ((0.72, lw + 0.55, 0.42, 0.36, 1), (-0.95, lw + 1.0, 0.5, 0.4, 3), (2.3, lw + 0.7, 0.45, 0.5, 1), (-2.5, 0.5, 0.4, 0.42, 4), (1.75, lw + 1.35, 0.5, 0.36, 2)):
        mend(b, S, th, l, w, h, tones[t], rg)
    da = math.asin(0.80 / S.R)
    felt_band(b, S, "a", 0.83, 0.64, da, TAU - da, seed=3.0)
    interior(b, S, 5.0)
    cut_door(b, S, 0.62, 2.10)
    floor(b, S)
    rope_net(b, S, rg, 6, 1.50, 0.80, 0.52, ground=9)
    crown(b, S, tones[0], rg, open_dir=2.5)
    door_frame(b, S, 11, flap=1, rot=True)
    hem_stones(b, S, 9, rg, 0.55)
    return b.finish(col)


def build_jurtta_b(col):
    b = PL("jurtta_b", 402)
    rg = random.Random(417)
    S = Dome(2.62, 2.72, 1.50, 6.0, 12, 0.055, 0.27, (-0.09, 0.03), cone=0.3)
    tones = [(0.62, 0.52, 0.42), (0.55, 0.42, 0.31), (0.74, 0.65, 0.53), (0.50, 0.44, 0.39), (0.68, 0.50, 0.35)]
    shell(b, S, -0.035, 28, 7, color=(0.3, 0.24, 0.18))
    L, lw = S.L, S.lw
    courses(b, S, [(0.0, lw * 0.92, 8, 0.02), (lw * 0.80, lw + 0.66, 7, 0.10), (lw + 0.5, lw + 1.45, 7, 0.2), (lw + 1.25, L, 5, 0.12)], tones, rg, 0.06)
    for th, l, w, h, t in ((0.85, lw + 0.2, 0.55, 0.5, 2), (-0.8, lw + 0.75, 0.42, 0.5, 4), (-1.5, 0.35, 0.5, 0.45, 2), (2.6, lw + 0.4, 0.6, 0.45, 2), (1.6, 0.55, 0.4, 0.5, 4)):
        mend(b, S, th, l, w, h, tones[t], rg)
    da = math.asin(0.80 / S.R)
    felt_band(b, S, "b", 1.10, 0.34, da, TAU - da, seed=8.0, over=True)
    interior(b, S, 9.0, poles=8)
    cut_door(b, S, 0.62, 2.10)
    floor(b, S)
    rope_net(b, S, rg, 9, 1.46, 0.72, 0.0, ground=8)
    crown(b, S, tones[1], rg, open_dir=-0.7)
    door_frame(b, S, 23, flap=-1, flapw=0.52, flaptone=(0.5, 0.38, 0.28), col=(0.56, 0.52, 0.47), post_top=2.27, rot=True)
    hem_stones(b, S, 10, rg, 0.6)
    return b.finish(col)


def mark_panel(b, S, y, hw, z0, z1, cell="merkki_vuota"):
    """Kehykseen pingotettu vuota, jossa on suvun nokimerkki; reunoissa pingotusnyörit."""
    def fn(u, v):
        e = 0.022 * (abs(math.sin(u * math.pi * 4)) * (abs(2 * v - 1) ** 6) + 0.0)
        ex = 0.022 * abs(math.sin(v * math.pi * 3)) * (abs(2 * u - 1) ** 6)
        x = (u - 0.5) * 2 * (hw - ex)
        z = z0 + (z1 - z0) * v + (e if v < 0.5 else -e)
        return V((x, y - 0.02 * math.sin(math.pi * u) * math.sin(math.pi * v) + 0.012 * nz((u * 3, v * 3, 0), 1.0, 4.0), z))
    b.sheet(fn, 12, 10, "kirjo", (1, 1, 1), lambda u, v: cell_uv(cell, 0.01 + 0.98 * u, 0.01 + 0.98 * v), t=0.01)


def build_jurtta_kouranen(col):
    b = PL("jurtta_kouranen", 403)
    rg = random.Random(433)
    S = Dome(2.02, 2.60, 1.56, 4.0, 10, 0.045, 0.24, (0.05, 0.09), cone=0.35)
    tones = [(0.42, 0.35, 0.29), (0.35, 0.31, 0.285), (0.50, 0.39, 0.295), (0.40, 0.295, 0.235), (0.29, 0.26, 0.245)]
    shell(b, S, -0.035, 26, 7, color=(0.16, 0.12, 0.1))
    L, lw = S.L, S.lw
    courses(b, S, [(0.0, 0.95, 6, 0.02), (0.8, lw + 0.3, 6, 0.04), (lw + 0.14, lw + 0.9, 7, 0.12), (lw + 0.72, L, 5, 0.12)], tones, rg, 0.2, 0.31, 0.4)
    for th, l, w, h, t in ((0.95, lw + 0.3, 0.42, 0.4, 2), (-1.1, lw + 0.4, 0.4, 0.45, 2), (2.7, lw + 0.3, 0.5, 0.4, 0)):
        mend(b, S, th, l, w, h, tones[t], rg)
    da = math.asin(0.80 / S.R)
    felt_band(b, S, "k", 0.80, 0.60, da, TAU - da, seed=5.0)
    felt_band(b, S, "b", 0.05, 0.24, da, TAU - da, seed=6.0, tone=(0.55, 0.46, 0.42), off=0.05, sub=2)
    interior(b, S, 13.0, poles=8)
    cut_door(b, S, 0.62, 2.10)
    floor(b, S)
    rope_net(b, S, rg, 5, 1.44, 0.77, 0.5, r=0.012, col=(0.5, 0.43, 0.38), ground=5, wall_x=False)
    c = crown(b, S, tones[0], rg, poles=6)
    # tumma talja savuaukon alla: aurinko ei piirrä vanteen varjokuvaa takaseinään
    b.lath([(S.rc + 0.17, 0.0), (0.0, 0.0)], 8, "hide", (0.07, 0.06, 0.05), c - V((0, 0, 0.07)))
    dc = (0.36, 0.31, 0.27)
    y, zl = door_frame(b, S, 37, col=dc, post_top=2.34, flap=1, flapw=0.40, flaptone=(0.30, 0.215, 0.16), rot=True)
    # nokimerkki pylväiden jatkeiden väliin
    hw = 0.565 + 0.105 + 0.02
    zt = 3.02
    for s in (-1, 1):
        b.tube2([V((s * hw * 0.96, y + 0.09, 1.7)), V((s * hw * 0.97, y + 0.05, 2.4)), V((s * hw * 1.02, y + 0.03, zt + 0.24))], [0.055, 0.05, 0.036], "wood", 7,
                lambda p: mul(dc, 0.95 + 0.3 * nz(p, 3, 4)), rough=0.15, seed=s, capcol=mul(dc, 1.3))
        b.coil((s * hw * 1.0, y + 0.035, zt - 0.02), (0, 0, 1), 0.055, 2.5, 0.011, 0.024, 8, 4, (0.6, 0.5, 0.42))
        for k in range(5):                                   # korpinsulkatupsu pylvään päässä
            a = (k - 2) * 0.42
            b.feather((s * hw * 1.02, y + 0.02 - 0.012 * k, zt + 0.17), (math.sin(a) * 0.9, -0.10, math.cos(a)), (math.cos(a), 0.1, -math.sin(a)), 0.27 - 0.02 * abs(k - 2), 0.05, (0.075, 0.075, 0.095))
    b.tube2([V((-hw - 0.16, y + 0.0, zt)), V((0, y - 0.01, zt + 0.02)), V((hw + 0.17, y + 0.0, zt + 0.01))], [0.036, 0.04, 0.034], "wood", 7, lambda p: mul(dc, 0.95 + 0.3 * nz(p, 3, 5)), rough=0.15,
            capcol=mul(dc, 1.3))
    mark_panel(b, S, y - 0.055, 0.52, 2.25, 2.95)
    for s in (-1, 1):
        for i in range(4):                                   # pingotusnyörit vuodan reunasta kehykseen
            z = 2.33 + i * 0.18
            b.rope([V((s * 0.50, y - 0.062, z)), V((s * (hw - 0.02), y - 0.02, z + 0.03 * (-1) ** i))], 0.005, 3, (0.7, 0.6, 0.5))
    for i in range(5):
        x = -0.4 + i * 0.2
        b.rope([V((x, y - 0.062, 2.93)), V((x + 0.03 * (-1) ** i, y - 0.045, zt + 0.02))], 0.005, 3, (0.7, 0.6, 0.5))
    # ripustukset poikkipuun päissä, vasemman pylvään vieressä ja vyön alla
    b.hanging((-hw - 0.12, y - 0.045, zt - 0.02), 0.62, ["d", "b", "d", "B", "f"], 1)
    b.hanging((hw + 0.12, y - 0.045, zt - 0.02), 0.52, ["b", "k", "b", "f"], 2)
    b.hanging((-hw - 0.17, y - 0.12, zl - 0.06), 0.72, ["d", "b", "k", "b", "f"], 3)
    b.hanging((-hw - 0.29, y - 0.09, zl - 0.02), 0.50, ["b", "d", "B", "f"], 4)
    for i, x in enumerate((-0.42, -0.21, 0.0, 0.21, 0.42)):   # lyhyet kellot ja luut päällyspuun alla, vapaa korkeus säilyy
        b.rope([V((x, y - 0.145, zl)), V((x, y - 0.145, zl - 0.055))], 0.004, 3, (0.6, 0.5, 0.42))
        if i % 2:
            b.bell((x, y - 0.145, zl - 0.05), 0.017, 0.036)
        else:
            b.bone((x, y - 0.145, zl - 0.05), (x, y - 0.145, zl - 0.095), 0.007)
    tree = BVHTree.FromBMesh(b.bm)
    for i in range(9):
        th = da + 0.35 + (TAU - 2 * da - 0.6) * i / 8
        p = S.pt(th, S.l_at(0.88), 0.14)
        o = V((math.sin(th), -math.cos(th), 0))
        b.hanging(p, 0.26, (["d", "f"], ["b", "B"], ["k", "b", "f"])[i % 3], 20 + i, o)
    for k in range(6):                                       # sulkia riukujen kärjissä
        a = TAU * k / 6
        b.feather(c + V((math.sin(a) * 0.05, -math.cos(a) * 0.05, 0.24)), (math.sin(a) * 0.8, -math.cos(a) * 0.8, 0.75), (math.cos(a), math.sin(a), 0), 0.30, 0.055, (0.075, 0.075, 0.095))
    hem_stones(b, S, 7, rg, 0.75)
    return b.finish(col)


# ====================================================================== arkut ja saalis
def board_wall(b, c, n_axis, L, H, boards, T, seed, col, seg=2):
    """Arkun kylki vaakalaudoista: rakoja ja eri sävyjä. n_axis = 'x' tai 'y' (kyljen normaalin akseli)."""
    rg = random.Random(int(seed * 100))
    hs = [rg.uniform(0.8, 1.2) for _ in range(boards)]
    tot, z = sum(hs), c[2]
    R = Matrix.Identity(3) if n_axis == "y" else Matrix.Rotation(math.pi / 2, 3, 'Z')
    # paikallinen Y (leveys) pystyyn
    R = R @ Matrix.Rotation(math.pi / 2, 3, 'X')
    for i, h in enumerate(hs):
        hh = h / tot * H
        k = rg.uniform(0.78, 1.08)
        b.plank((c[0], c[1], z + hh / 2), (L + rg.uniform(-0.012, 0.012), hh - 0.008, T), R @ Matrix.Rotation(rg.uniform(-0.008, 0.008), 3, 'Z'), col=mul(col, k), seed=seed + i * 1.3, seg=seg)
        z += hh


def chest_body(b, L, W, H, T, seed, col, boards=3, feet=0.05, seg=2):
    z0 = feet
    for s in (-1, 1):
        board_wall(b, (0, s * (W / 2 - T / 2), z0), "y", L, H, boards, T, seed + s, col, seg)
        board_wall(b, (s * (L / 2 - T * 1.7), 0, z0), "x", W - 2 * T - 0.004, H, boards, T, seed + s * 2.5, mul(col, 0.95), 1)
    b.plank((0, 0, z0 + 0.03), (L - 4 * T, W - 2 * T, 0.03), col=mul(col, 0.6), seed=seed, seg=1)
    for s in (-1, 1):                                        # poikkilistat ulkopinnassa = jalat
        for q in (-1, 1):
            b.plank((s * L * 0.33, q * (W / 2 + 0.013), (H + feet) / 2 - 0.004), (H + feet - 0.03, 0.075, 0.03), Matrix(((0, 1, 0), (0, 0, 1), (1, 0, 0))), col=mul(col, 0.8), seed=seed + s + q * 0.4, seg=1)
            for z in (0.12, H * 0.52, H - 0.05):             # puutapit
                b.lath([(0.011, 0), (0.010, 0.012), (0, 0.015)], 5, "wood", mul(col, 1.15), (s * L * 0.33, q * (W / 2 + 0.026), z + feet),
                       V((0, q, 0)).to_track_quat('Z', 'Y').to_matrix())


def rope_handle(b, x, z, s, w=0.13):
    """Köysikahva päädyssä: kaksi reikää ja riippuva silmukka."""
    pts = [V((x - s * 0.01, -w, z + 0.02)), V((x + s * 0.03, -w * 0.98, z + 0.01)), V((x + s * 0.05, -w * 0.7, z - 0.06)), V((x + s * 0.055, 0, z - 0.095)), V((x + s * 0.05, w * 0.7, z - 0.06)),
           V((x + s * 0.03, w * 0.98, z + 0.01)), V((x - s * 0.01, w, z + 0.02))]
    b.rope(pts, 0.015, 6, (0.95, 0.9, 0.82))
    for q in (-1, 1):
        b.blob((x + s * 0.016, q * w, z + 0.015), 0.024, 6, 4, "kirjo", (0.36, 0.30, 0.22), 0.2, 2, q, uvs=(0.0, 0.0))


def lid_boards(b, L, W, T, seed, col, M, n=3):
    """Kansi: laudat pitkittäin ja kaksi poikkipienaa sisäpuolella. M = 4x4, paikallisesti kannen saranareuna y=0."""
    rg = random.Random(int(seed * 31))
    R3 = M.to_3x3()
    for i in range(n):
        w = W / n
        b.plank(M @ V((rg.uniform(-0.01, 0.01), -w * (i + 0.5), T / 2)), (L + rg.uniform(-0.02, 0.02), w - 0.008, T), R3 @ Matrix.Rotation(rg.uniform(-0.01, 0.01), 3, 'Z'),
                col=mul(col, rg.uniform(0.82, 1.1)), seed=seed + i, seg=2)
    for s in (-1, 1):
        b.plank(M @ V((s * L * 0.33, -W / 2, T + 0.012)), (W - 0.03, 0.07, 0.026), R3 @ Matrix.Rotation(math.pi / 2, 3, 'Z'), col=mul(col, 0.8), seed=seed + 4 + s, seg=1)


def loop_rope(b, pts, r=0.013, col=(0.9, 0.86, 0.78)):
    b.rope([V(p) for p in pts], r, 5, col, caps=(True, True))


def knot(b, c, r=0.03, col=(0.8, 0.74, 0.64), n=(0, -1, 0)):
    """Solmu: pieni möykky ja kaksi lyhyttä köydenpäätä."""
    c, n = V(c), V(n).normalized()
    s = n.cross(UP) if abs(n.z) < 0.9 else V((1, 0, 0))
    b.coil(c, s, r * 0.75, 1.5, 0.011, 0.02, 6, 4, col)
    for q in (-1, 1):
        b.rope([c, c + s * q * 0.03 - UP * 0.03 + n * 0.015, c + s * q * 0.045 - UP * 0.09 + n * 0.01], 0.009, 4, col, caps=(False, True))


def build_arkku_a(col):
    """Matala lauta-arkku, kansi kiinni ja köydellä sidottu."""
    b = PL("arkku_a", 411)
    L, W, H, T = 0.86, 0.46, 0.38, 0.028
    c = (0.70, 0.62, 0.52)
    chest_body(b, L, W, H, T, 1.0, c, 3)
    z = H + 0.05
    lid_boards(b, L + 0.05, W + 0.05, 0.028, 2.0, mul(c, 0.96), Matrix.Translation((0, W / 2 + 0.025, z)))
    for s in (-1, 1):
        rope_handle(b, s * (L / 2 - 0.02), 0.30, s)
    zt, hy = z + 0.036, W / 2 + 0.04
    for x, dx in ((-0.14, 0.02), (0.13, -0.03)):
        loop_rope(b, [(x, -hy, 0.10), (x + dx * 0.2, -hy - 0.004, z + 0.0), (x + dx * 0.4, -hy + 0.02, zt), (x + dx * 0.5, 0, zt + 0.002), (x + dx, hy - 0.02, zt), (x + dx, hy + 0.004, z), (x + dx, hy, 0.06),
                      (x + dx * 0.5, 0.1, 0.035), (x, -hy + 0.02, 0.04), (x, -hy, 0.10)])
    loop_rope(b, [(-0.135, -hy - 0.004, 0.30), (0.0, -hy - 0.006, 0.285), (0.115, -hy - 0.004, 0.30)])
    knot(b, (0.0, -hy - 0.012, 0.285))
    return b.finish(col)


def build_arkku_b(col):
    """Korkeampi arkku, harjakansi kahdesta lankusta, nahkasaranat ja puusalpa."""
    b = PL("arkku_b", 412)
    L, W, H, T = 0.94, 0.48, 0.36, 0.032
    c = (0.56, 0.49, 0.42)
    chest_body(b, L, W, H, T, 3.0, c, 2, feet=0.06)
    z = H + 0.06
    for s in (-1, 1):                                        # päätykolmiot ja harjakannen lappeet
        x = s * (L / 2 - T * 1.7)
        pts = [V((x + s * T / 2, -W / 2 + 0.02, z - 0.01)), V((x + s * T / 2, W / 2 - 0.02, z - 0.01)), V((x + s * T / 2, 0, z + 0.150))]
        inn = [p - V((s * T, 0, 0)) for p in pts]
        b.face(pts if s > 0 else pts[::-1], "wood", mul(c, 0.8), tile=0.6)
        b.face(inn[::-1] if s > 0 else inn, "wood", mul(c, 0.4), tile=0.6)
        a = math.atan2(0.125, W / 2)
        for k in range(2):
            t = (k + 0.5) / 2
            R = Matrix.Rotation(-s * a, 3, 'X')
            w = (W / 2 + 0.05) / math.cos(a) / 2
            b.plank((0.01 * s, s * (W / 2 + 0.05) * (1 - t), z + 0.022 + 0.145 * t), (L + 0.07 - 0.02 * k, w + 0.012, 0.026), R, col=mul(c, 1.05 - 0.13 * k + 0.05 * s), seed=5 + k + s, seg=2)
        rope_handle(b, s * (L / 2 - 0.028), 0.30, s, 0.11)
    b.tube2([V((-L / 2 - 0.045, 0, z + 0.176)), V((0, 0.004, z + 0.180)), V((L / 2 + 0.045, 0, z + 0.174))], [0.028, 0.03, 0.027], "wood", 6, mul(c, 0.85), rough=0.15, capcol=mul(c, 1.2))
    for x in (-0.27, 0.27):                                  # nahkasaranat edessä: hihna kannelta kylkeen
        def st(u, v, x=x):
            p = [(-0.10, z + 0.128), (-0.22, z + 0.062), (-0.288, z + 0.018), (-W / 2 - 0.022, z - 0.03), (-W / 2 - 0.012, z - 0.14)]
            i = min(3, int((1 - v) * 4))
            f = (1 - v) * 4 - i
            y_, z_ = p[i][0] + (p[i + 1][0] - p[i][0]) * f, p[i][1] + (p[i + 1][1] - p[i][1]) * f
            return V((x + (u - 0.5) * 0.055 * (1 - 0.3 * (1 - v)), y_ - 0.012, z_ + 0.012))
        b.sheet(st, 1, 4, "hide", (0.42, 0.29, 0.2), lambda u, v: (u * 0.05, v * 0.25), t=0.006, bottom=False)
    loop_rope(b, [(0.0, -W / 2 - 0.02, 0.13), (0.012, -0.318, z + 0.024), (0.01, -0.18, z + 0.118), (0, 0, z + 0.226), (0.0, 0.18, z + 0.118), (0.0, 0.318, z + 0.024), (0, W / 2 + 0.02, 0.13)], 0.014)
    knot(b, (0.005, -W / 2 - 0.035, z - 0.09))
    return b.finish(col)


def heap_cloth(b, c, size, tone, seed, mat="cloth", folds=3, uvrow=None):
    """Viikattu kangas tai vaatepino: pyöristetty laatta, reunassa taitokset."""
    c = V(c)
    L, W, H = size
    for k in range(folds):
        z0 = H * k / folds
        h = H / folds

        def fn(u, v, z0=z0, h=h, k=k):
            t = v * math.pi - math.pi / 2                    # v kiertää reunan alta päälle
            a = u * TAU
            ex, ey = math.copysign(abs(math.cos(a)) ** 0.35, math.cos(a)), math.copysign(abs(math.sin(a)) ** 0.35, math.sin(a))
            q = math.cos(t) ** 0.4 if v < 0.999 and v > 0.001 else 0.0
            sh = 1 - 0.05 * k
            return c + V((ex * L / 2 * q * sh + 0.02 * nz((k, 1, seed), 3.0, seed), ey * W / 2 * q * sh + 0.02 * nz((k, 5, seed), 3.0, seed),
                          z0 + h * (0.5 + 0.5 * math.sin(t)) + 0.018 * nz((ex * q * 1.4, ey * q * 1.4, k), 1.3, seed)))
        nu, nv = 14, 5
        P = [[fn((i % nu) / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)]
        if uvrow:
            UV = [[row_uv(uvrow, p.x / 0.9, 0.5 + (p.y - c.y) * 0.8 + 0.1 * j / nv) for p in row] for j, row in enumerate(P)]
        else:
            UV = [[(p.x / 0.5, (p.y + p.z * 1.5) / 0.5) for p in row] for row in P]
        tn = tone[k % len(tone)] if isinstance(tone, list) else tone
        C = [[mul(tn, (0.62 + 0.4 * min(1, j / 2)) * (0.95 + 0.2 * nz(p, 5, seed))) for p in row] for j, row in enumerate(P)]
        b.qmesh(P, UV, C, mat, wrapu=True, pole0=True, pole1=True)


BRONZE = (0.52, 0.365, 0.185)


def cauldron(b, c, r=0.17, tilt=0.0, yaw=0.0, col=(0.40, 0.28, 0.15), n=16):
    """Pronssipata: kylki, ohut seinämä, sisäpinta, korvat ja sanka."""
    c = V(c)
    R = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'X')
    h = r * 1.25
    prof = [(0, 0), (r * 0.55, 0.03 * r), (r * 0.9, h * 0.25), (r * 1.0, h * 0.5), (r * 0.93, h * 0.8), (r * 0.88, h * 0.9), (r * 1.0, h),
            (r * 0.96, h * 1.01), (r * 0.84, h * 0.88), (r * 0.95, h * 0.5), (r * 0.6, h * 0.1), (0, h * 0.07)]
    zc = h
    shade = lambda p: mul(col, 0.85 + 0.45 * nz(p, 9, 3) - 0.35 * sstep(zc * 0.5, 0, (R.transposed() @ (V(p) - c)).z))
    b.lath(prof, n, "metal", shade, c, R)
    for s in (-1, 1):
        b.ringt(c + R @ V((s * r * 0.97, 0, h * 1.04)), 0.022, 0.006, R @ V((0, 1, 0)), 8, 4, color=col)
    pts = [c + R @ V((math.cos(a) * r * 0.97, 0.35 * r * math.sin(a), h * 1.05 + math.sin(a) * r * 0.75)) for a in np.linspace(0, math.pi, 10)]
    b.tube2(pts, 0.006, "metal", 4, (0.24, 0.22, 0.2))


def wooden_bowl(b, c, r=0.1, col=(0.78, 0.62, 0.42), R=None):
    b.lath([(0, 0), (r * 0.5, 0), (r * 0.9, r * 0.35), (r, r * 0.6), (r * 0.93, r * 0.6), (r * 0.8, r * 0.33), (r * 0.4, r * 0.1), (0, r * 0.08)], 14, "wood",
           lambda p: mul(col, 0.92 + 0.3 * nz(p, 12, 2)), c, R, planar=0.45)


def brooch(b, c, r=0.032, n=(0, 0, 1)):
    b.ringt(c, r, 0.0055, n, 12, 4, color=BRONZE, gap=0.35)
    c, d = V(c), V(n).normalized()
    s = d.orthogonal().normalized()
    b.tube2([c - s * r * 1.3 + d * 0.008, c + s * r * 1.35 + d * 0.006], 0.003, "metal", 3, BRONZE)


def build_arkku_auki(col):
    """Avoin arkku: kansi nojaa taakse köyden varassa, sisällä ryöstettyä talon tavaraa."""
    b = PL("arkku_auki", 413)
    L, W, H, T = 0.90, 0.48, 0.38, 0.03
    c = (0.66, 0.56, 0.45)
    chest_body(b, L, W, H, T, 7.0, c, 3, seg=1)
    z = H + 0.05
    M = Matrix.Translation((0, W / 2 - 0.004, z + 0.006)) @ Matrix.Rotation(math.radians(-112), 4, 'X')
    lid_boards(b, L + 0.04, W + 0.03, 0.026, 8.0, mul(c, 0.98), M, 3)
    for s in (-1, 1):
        rope_handle(b, s * (L / 2 - 0.02), 0.30, s)
        e = M @ V((s * L * 0.42, -W * 0.62, 0.0))
        loop_rope(b, [(s * (L / 2 - 0.07), -0.02, z - 0.03), ((s * (L / 2 - 0.07) + e.x) / 2, (e.y - 0.02) / 2, (z + e.z) / 2 - 0.06), e], 0.008)
    b.blob((0, 0, 0.22), (0.39, 0.195, 0.10), 10, 4, "cloth", (0.42, 0.33, 0.24), 0.2, 2.0, 3.0, power=0.45)
    heap_cloth(b, (-0.24, -0.02, 0.27), (0.30, 0.32, 0.15), (1, 1, 1), 2.0, "kirjo", 2, "raita")
    heap_cloth(b, (0.27, 0.05, 0.25), (0.26, 0.28, 0.12), [(0.50, 0.20, 0.14), (0.75, 0.66, 0.5)], 4.0, "cloth", 2)
    wooden_bowl(b, (0.03, -0.05, 0.31), 0.088, R=Matrix.Rotation(0.35, 3, 'X'))
    cauldron(b, (0.06, 0.12, 0.27), 0.085, 0.25, 0.5, n=8)
    b.ringt((0.24, -0.07, 0.385), 0.062, 0.0075, (0.1, -0.2, 1), 10, 4, color=BRONZE, gap=0.6)
    brooch(b, (-0.27, -0.09, 0.432), 0.03, (0.05, -0.15, 1))
    # vyö, joka on jäänyt roikkumaan reunan yli
    def belt(u, v):
        p = [(-0.02, 0.0, 0.40), (0.0, -0.12, 0.41), (0.01, -0.205, 0.438), (0.02, -0.262, 0.42), (0.03, -0.268, 0.30), (0.0, -0.272, 0.16)]
        i = min(4, int((1 - v) * 5))
        f = (1 - v) * 5 - i
        q = V(p[i]).lerp(V(p[i + 1]), f)
        return q + V(((u - 0.5) * 0.05 - 0.09, 0, 0.004))
    b.sheet(belt, 1, 10, "kirjo", (1, 1, 1), lambda u, v: row_uv("nauha", v * 0.6, u), t=0.004)
    return b.finish(col)


def bundle(b, c, r, h, tone, seed, mat="cloth", uvrow=None, n=20):
    """Kankaaseen kääritty nyytti: raskas pohja, laskokset solmua kohti ja neljä solmittua kulmaa."""
    c = V(c)
    P, UV, C = [], [], []
    prof = [(0.0, 0.0), (0.78, 0.0), (0.98, 0.13), (1.02, 0.32), (0.88, 0.56), (0.58, 0.77), (0.27, 0.90), (0.15, 0.97), (0.17, 1.0)]
    for j, (pr, pz) in enumerate(prof):
        row, uv, cc = [], [], []
        for i in range(n + 1):
            a = (i % n) / n * TAU
            k = sstep(0.35, 0.95, pz)
            f = 1 + 0.13 * nz((math.cos(a), math.sin(a), pz), 1.5, seed) + k * 0.26 * (0.5 + 0.5 * math.cos(a * 5 + seed)) ** 2 - 0.05 * k
            p = c + V((math.cos(a) * r * pr * f, math.sin(a) * r * pr * f * 0.92, pz * h * (1 + 0.05 * nz((math.cos(a), math.sin(a), 0), 1.2, seed))))
            row.append(p)
            uv.append(row_uv(uvrow, a / TAU * 2 * r / 0.22, 0.05 + 0.9 * pz) if uvrow else (a * r / 0.45, pz * h * 1.4 / 0.45))
            fold = 1 - 0.32 * k * (0.5 - 0.5 * math.cos(a * 5 + seed)) ** 1.5
            cc.append(mul(tone, fold * (0.66 + 0.34 * sstep(0, 0.15, pz)) * (0.95 + 0.2 * nz(p, 4, seed))))
        P.append(row)
        UV.append(uv)
        C.append(cc)
    b.qmesh(P, UV, C, mat, wrapu=True, pole0=True)
    top = c + V((0, 0, h * 0.985))
    b.blob(top, (r * 0.20, r * 0.18, r * 0.15), 8, 5, mat, mul(tone, 0.85), 0.35, 2.0, seed, uvs=(0.0, 0.0) if uvrow else (0.4, 0.2))
    for i in range(4):                                       # solmun korvat
        a = i * math.pi / 2 + 0.5 + seed
        d = V((math.cos(a), math.sin(a), 0))
        s = V((-d.y, d.x, 0))

        def ear(u, v, d=d, s=s, i=i):
            ln = r * (0.62 + 0.12 * math.sin(i * 3 + seed))
            w = r * (0.10 + 0.34 * v ** 0.8) * (1 if v < 0.9 else 0.75)
            return top + d * ln * v + s * (u - 0.5) * 2 * w + V((0, 0, r * (0.42 * math.sin(v * 2.4) - 0.42 * v * v) - 0.05 * r * abs(2 * u - 1) + 0.03 * math.sin(u * 7 + i)))
        b.sheet(ear, 4, 4, mat, mul(tone, 0.95), (lambda u, v: row_uv(uvrow, 0.1 * u, 0.2 + 0.5 * v)) if uvrow else (lambda u, v: (u * 0.3, v * 0.3)), t=0.008, colb=0.75)


def build_nyytit(col):
    b = PL("saalis_nyytit", 414)
    bundle(b, (-0.36, 0.05, -0.01), 0.31, 0.50, (0.80, 0.70, 0.54), 1.0)
    bundle(b, (0.30, 0.12, -0.01), 0.27, 0.42, (1, 1, 1), 2.4, "kirjo", "raita")
    bundle(b, (0.02, -0.34, -0.01), 0.22, 0.33, (0.46, 0.22, 0.16), 3.9)
    # kepin nokkaan sidottu matkanyytti ja puukapustat nyörillä
    b.log((-0.72, -0.40, 0.03), (0.62, -0.62, 0.05), 0.02, 0.016, 6, 3, 0.02, 1.0, (0.8, 0.74, 0.66))
    bundle(b, (0.62, -0.42, -0.01), 0.16, 0.25, (0.60, 0.56, 0.47), 5.2, n=16)
    wooden_bowl(b, (-0.40, -0.42, 0.0), 0.11)
    wooden_bowl(b, (-0.40, -0.415, 0.035), 0.09, (0.68, 0.52, 0.34), Matrix.Rotation(0.2, 3, 'Y'))
    return b.finish(col)


def sack(b, c, r, h, tone, seed, open_=False, lean=(0, 0), n=18):
    """Viljasäkki: pullea pohja, kaulalla köysi tai avoin suu, josta näkyy vilja."""
    c = V(c)
    if open_:
        prof = [(0, 0), (0.85, 0.0), (1.03, 0.12), (1.05, 0.40), (0.97, 0.68), (0.93, 0.86), (1.02, 0.96), (1.08, 0.92), (1.06, 0.84)]
    else:
        prof = [(0, 0), (0.85, 0.0), (1.03, 0.12), (1.04, 0.36), (0.90, 0.60), (0.58, 0.78), (0.26, 0.86), (0.22, 0.89), (0.38, 0.97), (0.34, 1.02), (0.12, 0.97), (0, 0.95)]
    P, UV, C = [], [], []
    for pr, pz in prof:
        row, uv, cc = [], [], []
        for i in range(n + 1):
            a = (i % n) / n * TAU
            k = 0 if open_ else sstep(0.5, 0.88, pz)
            f = 1 + 0.10 * nz((math.cos(a), math.sin(a), pz * 1.5), 1.4, seed) + k * 0.16 * math.cos(a * 7 + seed)
            p = c + V((math.cos(a) * r * pr * f + lean[0] * pz * pz, math.sin(a) * r * pr * f * 0.86 + lean[1] * pz * pz, pz * h + 0.03 * nz((math.cos(a), math.sin(a), 2), 1.2, seed) * pz))
            row.append(p)
            uv.append((a * r / 0.4, pz * h * 1.3 / 0.4))
            cc.append(mul(tone, (0.62 + 0.38 * sstep(0, 0.14, pz)) * (1 - 0.25 * k * (0.5 - 0.5 * math.cos(a * 7 + seed))) * (0.94 + 0.22 * nz(p, 4, seed))))
        P.append(row)
        UV.append(uv)
        C.append(cc)
    b.qmesh(P, UV, C, "cloth", wrapu=True, pole0=True, pole1=not open_)
    if open_:
        b.lath([(r * 0.76, h * 0.77), (r * 0.72, h * 0.80), (r * 0.5, h * 0.85), (r * 0.22, h * 0.88), (0, h * 0.89)], 14, "cloth", lambda p: mul((0.80, 0.73, 0.62), 0.95 + 0.4 * nz(p, 25, 1)), c + V((lean[0] * 0.7, lean[1] * 0.7, 0)), Matrix.Diagonal((1.0, 0.86, 1.0)), planar=0.13)
    else:
        b.coil(c + V((lean[0] * 0.77, lean[1] * 0.77, h * 0.875)), (lean[0], lean[1], h), r * 0.29, 2.2, 0.012, 0.022, 9, 4)


def build_sakit(col):
    b = PL("saalis_sakit", 415)
    sack(b, (-0.38, 0.12, -0.01), 0.25, 0.72, (0.80, 0.72, 0.56), 1.0, lean=(0.10, 0.0))
    sack(b, (0.16, 0.20, -0.01), 0.27, 0.66, (0.68, 0.58, 0.43), 2.0, lean=(-0.06, 0.05))
    sack(b, (0.50, -0.20, -0.01), 0.24, 0.50, (0.84, 0.77, 0.62), 3.0, open_=True)
    # kyljellään oleva säkki edessä
    R = Matrix.Rotation(0.35, 3, 'Z')
    b.blob((-0.22, -0.34, 0.135), (0.34, 0.20, 0.155), 18, 8, "cloth", lambda p: mul((0.74, 0.65, 0.49), (0.62 + 0.38 * sstep(0, 0.12, p.z)) * (0.95 + 0.25 * nz(p, 4, 3))), 0.22, 1.6, 8.0, floor=0.0, R=R, uvs=(4, 1.8), power=0.7)
    # varissut vilja ja puukauha
    b.lath([(0.21, -0.01), (0.15, 0.015), (0.08, 0.035), (0, 0.04)], 14, "cloth", lambda p: mul((0.80, 0.73, 0.62), 0.9 + 0.5 * nz(p, 25, 1)), (0.50, -0.52, 0.0), wob=0.45, seed=4.0, planar=0.13)
    b.log((0.20, -0.52, 0.03), (0.42, -0.49, 0.045), 0.012, 0.012, 5, 2, 0.01, 2.0, (0.9, 0.75, 0.55), mat="wood")
    wooden_bowl(b, (0.47, -0.485, 0.02), 0.055, R=Matrix.Rotation(0.4, 3, 'Y'))
    return b.finish(col)


def pelt_roll(b, a, c, r, tone, seed, inner=(0.72, 0.60, 0.46)):
    """Rullattu talja: karva ulospäin, päissä nahan kierre, kaksi köyttä."""
    a, c = V(a), V(c)
    d = (c - a).normalized()
    s = d.orthogonal().normalized()
    q = d.cross(s)
    n, m = 14, 7
    P, UV, C = [], [], []
    L = (c - a).length
    for j in range(m + 1):
        t = j / m
        tie = max(math.exp(-((t - 0.25) / 0.06) ** 2), math.exp(-((t - 0.75) / 0.06) ** 2))
        end = 0.9 if j in (0, m) else 1.0
        row, uv, cc = [], [], []
        for i in range(n + 1):
            an = (i % n) / n * TAU
            k = r * end * (1 - 0.15 * tie) * (1 + 0.14 * nz((math.cos(an) * 1.2, math.sin(an) * 1.2, t * 3), 1.0, seed) + 0.05 * nz((math.cos(an) * 4, math.sin(an) * 4, t * 9), 1.0, seed))
            p = a + d * L * t + (s * math.cos(an) + q * math.sin(an)) * k
            row.append(p)
            uv.append((t * L / 0.42, i / n * 2.0))
            cc.append(mul(tone, (0.85 + 0.4 * nz(p, 5, seed)) * (1 - 0.45 * tie) * (0.7 + 0.3 * sstep(-r, r * 0.4, p.z - (a + d * L * t).z))))
        P.append(row)
        UV.append(uv)
        C.append(cc)
    b.qmesh(P, UV, C, "fur", wrapu=True)
    for e, row, rev in ((0, P[0], True), (1, P[-1], False)):
        o = a if e == 0 else c
        dd = -d if e == 0 else d
        for k0, k1, cc in ((1.0, 0.62, mul(tone, 0.55)), (0.62, 0.30, inner), (0.30, 0.0, mul(inner, 0.45))):
            r0 = [o + (p - o) * k0 - dd * 0.02 * (1 - k0) for p in row]
            r1 = [o + (p - o) * k1 - dd * 0.02 * (1 - k1) for p in row]
            rows = [r0, r1]
            if rev:
                rows = [x[::-1] for x in rows]
            b.qmesh(rows, [[(p.x * 2, p.z * 2) for p in x] for x in rows], [[cc] * (n + 1)] * 2, "hide", False, wrapu=False, pole1=k1 == 0.0)
    for t in (0.25, 0.75):
        b.coil(a + d * L * t, d, r * 0.90, 2.0, 0.011, 0.02, 9, 4)


def flat_pelt(b, c, L, W, tone, seed, yaw=0.0, over=None, z=0.0):
    """Levitetty talja, jossa on jalkojen ja niskan ulkonemat; over(x, y) = alla olevan kasan korkeus."""
    c = V(c)
    ca, sa = math.cos(yaw), math.sin(yaw)

    def fn(u, v):
        x, y = 2 * u - 1, 2 * v - 1
        leg = math.exp(-((abs(y) - 0.86) / 0.17) ** 2)
        w = W / 2 * (0.70 + 0.36 * leg + 0.05 * math.sin(v * 9 + seed)) * (1 if abs(y) < 0.98 else 0.8)
        ln = L / 2 * (1 + 0.10 * (1 - abs(x)) ** 2)
        px, py = x * w + 0.03 * nz((v * 5, x, seed), 1, seed), y * ln + 0.04 * nz((u * 5, y, seed), 1, seed)
        X, Y = c.x + px * ca - py * sa, c.y + px * sa + py * ca
        h = over(X, Y) if over else 0.0
        return V((X, Y, z + h + 0.028 + 0.014 * nz((X * 5, Y * 5, 0), 1, seed) - (0.012 if abs(x) == 1 or abs(y) == 1 else 0)))
    b.sheet(fn, 10, 12, "fur", lambda p, u, v: mul(tone, (0.9 + 0.35 * nz(p, 5, seed)) * (1 - 0.30 * math.exp(-((u - 0.5) / 0.10) ** 2)) * (0.78 if u in (0, 1) or v in (0, 1) else 1)),
            lambda u, v: (u * W / 0.45, v * L / 0.45), t=0.022, matb="hide", colb=(0.55, 0.45, 0.34), rimk=0.6)


def build_turkikset(col):
    b = PL("saalis_turkikset", 416)
    pile = lambda x, y: 0.30 * math.exp(-((x / 0.46) ** 4 + ((y - 0.10) / 0.36) ** 4))
    for i, (z, L, W, t) in enumerate(((0.0, 1.05, 0.86, (0.52, 0.42, 0.33)), (0.10, 0.96, 0.78, (0.72, 0.64, 0.54)), (0.19, 0.92, 0.74, (0.42, 0.30, 0.21)))):
        def edge(u, v, z=z, L=L, W=W, i=i):                 # pinon vuodat: reunat roikkuvat hieman
            t = v * math.pi - math.pi / 2
            a = u * TAU
            q = max(0.0, math.cos(t)) ** 0.35
            ex, ey = math.copysign(abs(math.cos(a)) ** 0.45, math.cos(a)), math.copysign(abs(math.sin(a)) ** 0.45, math.sin(a))
            wv = 1 + 0.12 * nz((ex * 2, ey * 2, i), 1.0, i + 2)
            return V((ex * q * L / 2 * wv, 0.10 + ey * q * W / 2 * wv, z + 0.105 * (0.5 + 0.5 * math.sin(t)) - 0.035 * q ** 4 * abs(ex * ey) * (i > 0)))
        nu, nv = 22, 5
        P = [[edge((k % nu) / nu, j / nv) for k in range(nu + 1)] for j in range(nv + 1)]
        b.qmesh(P, [[(p.x / 0.5 + 0.3 * i, (p.y + 1.2 * p.z) / 0.5) for p in row] for row in P],
                [[mul(t, (0.5 if j < 2 else 1.0) * (0.9 + 0.3 * nz(p, 6, i))) for p in row] for j, row in enumerate(P)], "fur", wrapu=True, pole0=True, pole1=True)
    flat_pelt(b, (0.0, 0.08, 0), 1.18, 0.98, (0.60, 0.40, 0.25), 3.0, 1.45, pile)
    pelt_roll(b, (-0.40, 0.02, 0.44), (0.36, 0.16, 0.45), 0.115, (0.50, 0.47, 0.44), 1.0)
    pelt_roll(b, (-0.52, -0.47, 0.13), (0.30, -0.50, 0.13), 0.135, (0.46, 0.32, 0.22), 2.0)
    pelt_roll(b, (0.62, -0.42, 0.11), (0.60, 0.40, 0.11), 0.115, (0.76, 0.70, 0.62), 4.0)
    # sidottu oravannahkakiihtelys (nippu) rullan päällä
    for i in range(7):
        x = -0.28 + i * 0.045
        b.sheet(lambda u, v, x=x, i=i: V((x + (u - 0.5) * 0.07 * math.sin(0.4 + 2.4 * v), -0.47 - 0.165 * math.sin(v * 1.9) - 0.01 * i % 2, 0.30 - 0.27 * v ** 1.6 + 0.01 * (i % 3))), 2, 5, "fur",
                mul((0.66, 0.36, 0.22) if i % 3 else (0.58, 0.54, 0.50), 0.95), lambda u, v: (u * 0.16, v * 0.6), t=0.012)
    return b.finish(col)


def build_pronssi(col):
    """Talon pronssit ja työkalut villavaatteella: pata, kaularenkaat, solkia, vyö, sirppi ja kirveenterä. Ei kultakasaa."""
    b = PL("saalis_pronssi", 417)

    def fn(u, v):
        x, y = (u - 0.5) * 1.15, (v - 0.5) * 0.92
        e = max(abs(2 * u - 1), abs(2 * v - 1))
        return V((x + 0.05 * nz((v * 3, 1, 0), 1, 2), y + 0.05 * nz((u * 3, 2, 0), 1, 3), 0.018 + 0.012 * nz((x * 5, y * 5, 0), 1, 1) + 0.012 * nz((x * 14, y * 14, 0), 1, 5) - 0.012 * sstep(0.85, 1, e)))
    b.sheet(fn, 14, 11, "kirjo", lambda p, u, v: mul((1, 1, 1), 0.9 + 0.35 * nz(p, 6, 1)), lambda u, v: row_uv("raita", u * 1.0, 0.02 + 0.96 * v), t=0.008, bottom=False)
    cauldron(b, (-0.28, 0.16, 0.02), 0.17, 0.0, 0.3, n=20)
    cauldron(b, (0.16, 0.24, 0.10), 0.10, 1.15, -0.7, (0.47, 0.33, 0.17), 14)
    for i, (x, y, r) in enumerate(((0.10, -0.12, 0.085), (0.16, -0.17, 0.078))):
        b.ringt((x, y, 0.034 + 0.012 * i), r, 0.0085, (0.05, 0.1 * i, 1), 18, 5, color=mul(BRONZE, 0.9 + 0.12 * i), gap=0.55, a0=1.2 * i)
        for s in (-1, 1):
            pass
    for i, (x, y) in enumerate(((-0.10, -0.20), (-0.17, -0.27), (-0.02, -0.29), (0.34, -0.02))):
        brooch(b, (x, y, 0.036), 0.03 + 0.004 * (i % 2), (0.1 * (i - 1), 0.05, 1))
    for i in range(4):                                       # rannerenkaat pinossa
        b.ringt((0.36 + 0.004 * i, 0.10, 0.034 + 0.013 * i), 0.034, 0.0065, (0.06 * (i % 2), 0.05, 1), 12, 4, color=mul(BRONZE, 0.85 + 0.08 * i))
    for i in range(12):                                      # ketjuriipus kiemuralla
        t = i / 11
        b.ringt((-0.42 + 0.26 * t, -0.12 - 0.10 * math.sin(t * 5), 0.032), 0.013, 0.0032, (0, 0.8, 0.6) if i % 2 else (0, 0, 1), 6, 3, color=BRONZE)
    b.disc((-0.45, -0.13, 0.034), (0, 0, 1), 0.036)
    # sirppi ja kirveenterä: rautaa, varresta puuta
    IR = (0.34, 0.33, 0.32)
    a = [V((0.38 + 0.15 * math.cos(t), -0.26 + 0.13 * math.sin(t), 0.036)) for t in np.linspace(-0.6, 2.4, 9)]
    P = [[p + V((0.38 - p.x, -0.26 - p.y, 0)) * k for p in a] for k, _ in ((0.0, 0), (0.16, 0))]
    top = [[p + V((0, 0, 0.004)) for p in P[1]], P[0]]
    b.qmesh([r[::-1] for r in top], [[(0, 0)] * 9] * 2, [[mul(IR, 1.5)] * 9, [IR] * 9], "metal", False)
    b.qmesh(top, [[(0, 0)] * 9] * 2, [[IR] * 9] * 2, "metal", False)
    b.log(a[0] + V((0.012, 0.01, 0)), a[0] + V((-0.10, -0.10, 0.0)), 0.014, 0.016, 6, 2, 0.0, 1.0, (0.8, 0.66, 0.46), mat="wood")
    b.log((-0.46, -0.36, 0.045), (0.02, -0.40, 0.045), 0.015, 0.014, 6, 2, 0.01, 1.0, (0.82, 0.68, 0.48), mat="wood")
    ax = [((-0.44, -0.40), 0.018), ((-0.395, -0.40), 0.018), ((-0.36, -0.505), 0.003), ((-0.485, -0.50), 0.003)]
    lo, hi = [V((x, y, 0.045 - t)) for (x, y), t in ax], [V((x, y, 0.045 + t)) for (x, y), t in ax]
    b.face([hi[3], hi[2], hi[1], hi[0]], "metal", IR, uvs=[(0, 0)] * 4)
    b.face(lo, "metal", IR, uvs=[(0, 0)] * 4)
    for i in range(4):
        j = (i + 1) % 4
        b.face([lo[j], lo[i], hi[i], hi[j]], "metal", mul(IR, 1.1), uvs=[(0, 0)] * 4)
    b.lath([(0.024, -0.03), (0.029, -0.028), (0.029, 0.028), (0.024, 0.03)], 8, "metal", IR, (-0.418, -0.375, 0.045), Matrix.Rotation(math.pi / 2, 3, 'Y'))
    return b.finish(col)


# ====================================================================== murros
def stubs(b, a, c, r0, r1, n, rg, seed, lo=0.10, hi=0.42, up=None, sharp=0.65):
    """Karsitut oksat: lyhyitä tynkiä ja muutama veistetty piikki."""
    a, c = V(a), V(c)
    d = (c - a).normalized()
    s = d.orthogonal().normalized()
    q = d.cross(s)
    for i in range(n):
        t = rg.uniform(0.12, 0.85)
        an = rg.uniform(0, TAU)
        o = (s * math.cos(an) + q * math.sin(an))
        if up is not None and o.dot(V(up)) < 0:
            o = -o
        p = a + (c - a) * t
        L = rg.uniform(lo, hi)
        r = rg.uniform(0.016, 0.028)
        e = p + (o + d * rg.uniform(0.25, 0.7)).normalized() * (L + r0)
        if e.z < 0.02 or abs(e.x) > 1.78 or e.z > 1.48:
            continue
        b.log(p, e, r * 1.25, r, 5, 2, 0.015, seed + i, (0.72, 0.68, 0.64), sharp1=0.12 if L > 0.22 and rg.random() < sharp else 0.0)


def build_murros(col, name, seed, stakes, rails):
    b = PL(name, seed)
    rg = random.Random(seed)
    tones = [(0.80, 0.76, 0.72), (0.70, 0.66, 0.62), (0.88, 0.84, 0.78), (0.62, 0.57, 0.53)]
    for i, (a, c, r0, r1, sh0, sh1, ns) in enumerate(rails):
        b.log(a, c, r0, r1, 9, 5, 0.05, seed * 0.1 + i, tones[i % 4], sh0, sh1)
        if ns:
            stubs(b, a, c, r0, r1, ns, rg, i * 3.0, up=(0, -0.5, 1))
    for i, (a, c, r0) in enumerate(stakes):
        b.log(a, c, r0, r0 * 0.72, 7, 3, 0.035, seed * 0.2 + i, tones[(i * 3 + 1) % 4], 0, 0.34)
        if i % 2 == 0:
            stubs(b, a, c, r0, r0 * 0.7, 2, rg, i * 5.0, 0.06, 0.16, sharp=0.0)
    return b


def build_murros_a(col):
    stakes = [((-1.55, 0.72, -0.08), (-1.66, -0.78, 1.36), 0.062), ((-1.12, 0.78, -0.08), (-1.02, -0.86, 1.20), 0.072), ((-0.66, 0.66, -0.08), (-0.86, -0.70, 1.50), 0.066),
              ((-0.18, 0.80, -0.08), (-0.22, -0.92, 1.24), 0.076), ((0.30, 0.70, -0.08), (0.44, -0.74, 1.44), 0.064), ((0.78, 0.78, -0.08), (0.74, -0.88, 1.16), 0.073),
              ((1.20, 0.68, -0.08), (1.38, -0.70, 1.42), 0.067), ((1.58, 0.74, -0.08), (1.52, -0.86, 1.10), 0.060)]
    rails = [((-1.78, 0.10, 0.62), (1.70, -0.02, 0.56), 0.115, 0.085, 0, 0, 5), ((1.76, 0.42, 0.14), (-1.70, 0.50, 0.16), 0.13, 0.10, 0, 0, 0), ((-1.72, -0.42, 0.10), (1.76, -0.36, 0.13), 0.12, 0.09, 0, 0, 7),
             ((-1.5, 0.30, 0.86), (1.15, 0.32, 0.90), 0.075, 0.055, 0, 0.3, 6),
             ((-1.30, 0.58, 0.10), (0.62, -0.72, 0.86), 0.070, 0.050, 0, 0.32, 6), ((1.66, 0.55, 0.12), (-0.55, -0.60, 0.72), 0.066, 0.045, 0, 0.3, 6), ((0.2, -0.62, 0.10), (1.74, -0.66, 0.30), 0.060, 0.045, 0, 0.26, 4)]
    b = build_murros(col, "murros_a", 501, stakes, rails)
    for x in (-1.12, -0.2, 0.76):
        b.coil((x, 0.02, 0.62), (1, 0.12, 0), 0.14, 2.2, 0.014, 0.03, 9, 4)
    return b.finish(col)


def build_murros_b(col):
    """Sekavampi: kaadettu oksikas kuusi pitkittäin, ristikkäisiä teräviä riukuja sen läpi."""
    stakes = [((-1.62, 0.62, -0.08), (-1.30, -0.80, 1.32), 0.064), ((-1.05, 0.74, -0.08), (-1.48, -0.66, 1.18), 0.060), ((-0.62, 0.70, -0.08), (-0.40, -0.90, 1.08), 0.074),
              ((-0.10, 0.72, -0.08), (-0.36, -0.62, 1.50), 0.066), ((0.42, 0.66, -0.08), (0.80, -0.84, 1.22), 0.070), ((0.98, 0.78, -0.08), (0.62, -0.68, 1.42), 0.062),
              ((1.40, 0.66, -0.08), (1.62, -0.80, 1.14), 0.068)]
    rails = [((1.78, 0.02, 0.44), (-1.76, 0.12, 0.66), 0.145, 0.07, 0, 0, 16), ((-1.76, 0.46, 0.13), (1.66, 0.52, 0.11), 0.12, 0.10, 0, 0, 3), ((-1.74, -0.34, 0.12), (0.62, -0.62, 0.12), 0.11, 0.08, 0, 0.3, 6),
             ((0.35, -0.30, 0.13), (1.76, -0.42, 0.10), 0.12, 0.10, 0, 0, 3),
             ((1.55, 0.60, 0.10), (-0.10, -0.76, 0.80), 0.070, 0.048, 0, 0.32, 7), ((-1.70, 0.30, 0.34), (0.40, 0.36, 1.06), 0.062, 0.045, 0, 0.3, 7), ((-0.2, -0.70, 0.08), (-1.74, -0.66, 0.34), 0.055, 0.04, 0, 0.26, 4)]
    b = build_murros(col, "murros_b", 502, stakes, rails)
    for x, z in ((-0.55, 0.60), (0.6, 0.52)):
        b.coil((x, 0.06, z), (1, 0.0, 0), 0.155, 2.2, 0.014, 0.03, 9, 4)
    return b.finish(col)


# ====================================================================== vankikatos, asepuu, nokipaalu
STAKE = (0.0, 0.18)
MOUNT_SISKO = (0.0, 0.18 - 0.085 - 0.13, 0.03)


def build_vankikatos(col):
    b = PL("vankikatos", 421)
    rg = random.Random(421)
    pc = (0.76, 0.72, 0.68)
    zf, zb, yf, yb = 2.06, 1.02, -0.95, 1.15
    roof = lambda y: zf + (zb - zf) * (y - yf) / (yb - yf)
    for x in (-1.32, 1.30):
        b.log((x, yf, -0.2), (x * 1.01, yf + 0.02, zf + 0.12), 0.062, 0.05, 7, 3, 0.03, x, pc)
        b.log((x * 0.98, yb, -0.2), (x, yb, zb + 0.08), 0.055, 0.048, 7, 2, 0.02, x + 1, pc)
    for y, z in ((yf, zf + 0.02), (yb, zb)):
        b.log((-1.55, y - 0.03, z + 0.02), (1.56, y - 0.02, z), 0.052, 0.040, 7, 4, 0.03, y, pc)
    for x in (-1.32, 1.30):
        b.coil((x, yf, zf + 0.02), (0.6, 0, 1), 0.08, 2.5, 0.013, 0.028, 8, 4)
        b.coil((x, yb, zb), (0.6, 0, 1), 0.078, 2.0, 0.013, 0.028, 8, 4)
    for i in range(6):                                       # ruoteet
        x = -1.25 + i * 0.5
        b.log((x, yf - 0.24, roof(yf - 0.24) + 0.085), (x + 0.04, yb + 0.24, roof(yb + 0.24) + 0.075), 0.03, 0.022, 5, 2, 0.02, i, pc)
    # tuohilevyt limittäin räystäältä ylös, päällä painoriu'ut
    slope = math.hypot(yb - yf, zf - zb)
    for r in range(3):
        for i in range(4):
            w, h = 0.84, 0.98
            x0 = -1.50 + i * 0.735 + rg.uniform(-0.05, 0.05) + 0.05 * r
            s0 = -0.30 + (2 - r) * 0.80 + rg.uniform(-0.04, 0.04)       # matka etureunasta taaksepäin
            tone = mix((0.80, 0.74, 0.66), (1.0, 0.95, 0.87), rg.random())
            sd = r * 5 + i

            def fn(u, v, x0=x0, s0=s0, sd=sd, r=r, i=i):
                x = x0 + u * w + 0.03 * nz((v * 3, sd, 0), 1, sd)
                s_ = s0 + (1 - v) * h + 0.05 * nz((u * 3, sd, 4), 1, sd)
                y = yf + s_ / slope * (yb - yf)
                curl_ = 0.05 * max(0, 1 - v / 0.25) ** 2 * (0.6 + nz((u * 2, sd, 1), 1, sd)) + 0.035 * abs(2 * u - 1) ** 4 * (0.4 + nz((v * 2, sd, 9), 1, sd))
                return V((x, y, roof(y) + 0.118 + 0.026 * (1 - v) + 0.018 * r + 0.008 * (i % 2) + max(0, curl_)))
            b.sheet(lambda u, v, fn=fn: fn(1 - u, v), 5, 4, "birch", lambda p, u, v, tone=tone, sd=sd: mul(tone, (0.96 + 0.2 * nz(p, 3, sd)) * (0.62 if v == 0 or u in (0, 1) else 1)), lambda u, v, sd=sd: (u * 0.84 + sd * 0.37, v * 0.98 + sd * 0.23), t=0.008,
                    matb="birch", colb=(1.0, 0.86, 0.66), rimk=0.45)
    for s_, x0 in ((0.15, -1.62), (0.92, -1.58), (1.7, -1.62)):
        y = yf + s_ / slope * (yb - yf)
        b.log((x0, y, roof(y) + 0.215), (-x0 - 0.04, y + 0.03, roof(y + 0.03) + 0.21), 0.028, 0.022, 5, 4, 0.02, s_, mul(pc, 0.92))
    # vuota roikkuu tuulensuojana -X-sivulla ja paikka katolla
    def side(u, v):
        y = yf + 0.10 + u * (yb - yf - 0.12)
        z1 = roof(y) + 0.05
        z = z1 * (1 - v) + (0.10 + 0.10 * nz((u * 4, 1, 0), 1, 4) + 0.05 * math.sin(u * 9)) * v
        return V((-1.40 - 0.035 * math.sin(u * TAU * 2.2 + v) * (0.3 + v) - 0.05 * v + 0.02 * nz((u * 3, v * 3, 0), 1, 6), y, z))
    b.sheet(lambda u, v: side(1 - u, 1 - v), 12, 7, "hide", lambda p, u, v: mul((0.93, 0.80, 0.63), (0.95 + 0.3 * nz(p, 2.5, 2)) * (1 - 0.3 * sstep(0.5, 0.1, p.z)) * (0.75 if u in (0, 1) or v in (0, 1) else 1)),
            lambda u, v: (u * 1.3, v * 0.9), t=0.013, colb=(1.0, 0.89, 0.72))

    def back(u, v):
        x = -1.28 + u * 1.62
        z = (zb + 0.02) * (1 - v) + (0.12 + 0.08 * nz((u * 5, 3, 0), 1, 4)) * v
        return V((x, yb + 0.075 + 0.03 * math.sin(u * TAU * 2 + v) * (0.3 + v), z))
    b.sheet(lambda u, v: back(1 - u, 1 - v), 10, 5, "hide", lambda p, u, v: mul((0.90, 0.75, 0.58), (0.95 + 0.3 * nz(p, 2.5, 8)) * (1 - 0.3 * sstep(0.5, 0.1, p.z)) * (0.75 if u in (0, 1) or v in (0, 1) else 1)),
            lambda u, v: (u * 1.1, v * 0.6), t=0.013, colb=(1.0, 0.89, 0.72))
    # vankipaalu: kuorittu, kulunut, köysi kierretty useaan kertaan
    sx, sy = STAKE
    b.tube2([V((sx, sy, -0.2)), V((sx + 0.01, sy, 0.5)), V((sx - 0.01, sy + 0.01, 1.05)), V((sx, sy, 1.42))], [0.088, 0.082, 0.078, 0.072], "wood", 9,
            lambda p: mul((0.62, 0.55, 0.46), 0.95 + 0.3 * nz(p, 3, 1) + 0.12 * math.exp(-((p.z - 0.55) / 0.15) ** 2)), rough=0.12, capcol=(0.8, 0.7, 0.55))
    b.coil((sx, sy, 0.62), (0, 0, 1), 0.094, 4.5, 0.012, 0.026, 9, 4)
    b.coil((sx, sy, 0.98), (0.1, 0, 1), 0.092, 2.0, 0.012, 0.026, 9, 4)
    b.rope([V((sx + 0.09, sy - 0.03, 0.57)), V((sx + 0.17, sy - 0.10, 0.36)), V((sx + 0.24, sy - 0.20, 0.10)), V((sx + 0.30, sy - 0.34, 0.035)), V((sx + 0.42, sy - 0.40, 0.03)), V((sx + 0.46, sy - 0.28, 0.03)), V((sx + 0.36, sy - 0.22, 0.045))],
           0.012, 5, caps=(True, True))
    # maa: kulunut talja istuimena, havuja ja juomakuppi
    flat_pelt(b, (0.02, -0.18, 0), 1.25, 0.95, (0.40, 0.32, 0.25), 6.0, 0.1)
    for i in range(16):
        a = rg.uniform(0, TAU)
        p = V((rg.uniform(-1.1, 1.1), rg.uniform(-0.55, 0.9), 0.012))
        q = p + V((math.cos(a), math.sin(a), 0)) * rg.uniform(0.18, 0.34) + V((0, 0, 0.02))
        b.tube2([p, q], [0.008, 0.004], "plain", 3, (0.34, 0.26, 0.16), caps=(False, False))
    wooden_bowl(b, (0.62, -0.42, 0.0), 0.075, (0.62, 0.48, 0.33))
    ob = b.finish(col)
    old = bpy.data.objects.get("mount_sisko")
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    e = bpy.data.objects.new("mount_sisko", None)
    e.empty_display_size = 0.2
    e.location = MOUNT_SISKO
    e.parent = ob
    col.objects.link(e)
    return ob


def shield(b, c, n, r, cell, seed, spin=0.0):
    """Pyöreä lautakilpi: kupera etupinta atlaksesta, nahkareunus, kupura, tausta ja kädensija."""
    c = V(c)
    R = V(n).normalized().to_track_quat('Z', 'Y').to_matrix() @ Matrix.Rotation(spin, 3, 'Z')
    m = 24
    P, UV, C = [], [], []
    for k in (1.0, 0.62, 0.2):
        P.append([c + R @ V((math.cos(i / m * TAU) * r * k, math.sin(i / m * TAU) * r * k, 0.03 * (1 - k * k))) for i in range(m + 1)])
        UV.append([cell_uv(cell, 0.5 + 0.49 * k * math.cos(i / m * TAU), 0.5 + 0.49 * k * math.sin(i / m * TAU)) for i in range(m + 1)])
        C.append([(1, 1, 1)] * (m + 1))
    b.qmesh(P, UV, C, "kirjo", wrapu=True)
    back = [[c + R @ V((math.cos(-i / m * TAU) * r * k, math.sin(-i / m * TAU) * r * k, 0.03 * (1 - k * k) - 0.016)) for i in range(m + 1)] for k in (1.0, 0.0)]
    b.qmesh(back, [[(p.x, p.z) for p in row] for row in back], [[(0.6, 0.54, 0.46)] * (m + 1)] * 2, "wood", wrapu=True, pole1=True)
    b.tube2([c + R @ V((math.cos(i / m * TAU) * r, math.sin(i / m * TAU) * r, -0.007)) for i in range(m + 1)], 0.015, "hide", 5, lambda p: mul((0.34, 0.24, 0.17), 0.95 + 0.3 * nz(p, 8, seed)), closed=True, vtile=1.0)
    b.lath([(0.082, 0.024), (0.080, 0.032), (0.058, 0.036), (0.050, 0.060), (0.028, 0.078), (0, 0.083)], 12, "metal", lambda p: mul((0.36, 0.34, 0.32), 0.95 + 0.4 * nz(p, 12, seed)), c, R)
    b.tube2([c + R @ V((-r * 0.8, 0, -0.03)), c + R @ V((r * 0.8, 0, -0.03))], 0.014, "wood", 5, (0.6, 0.5, 0.4))


def spear(b, a, c, seed, r=0.0135):
    """Keihäs: saarnivarsi, putkikiinnitteinen lehdenmuotoinen kärki, nyörikääre."""
    a, c = V(a), V(c)
    d = (c - a).normalized()
    L = (c - a).length
    s = d.cross(V((0, 1, 0))).normalized()
    n = s.cross(d)
    b.log(a, a + d * (L - 0.26), r, r * 0.92, 6, 3, 0.012, seed, (0.86, 0.74, 0.56), mat="wood", rough=0.05)
    p = a + d * (L - 0.31)
    IR = (0.40, 0.39, 0.38)
    b.tube2([p, p + d * 0.10], [r * 1.35, r * 0.8], "metal", 6, mul(IR, 0.8), caps=(True, False))
    q = p + d * 0.08
    prof = [(0.0, 0.007, 0.006), (0.055, 0.024, 0.006), (0.12, 0.020, 0.005), (0.23, 0.0008, 0.0008)]
    P = [[q + d * t + s * w, q + d * t + n * h, q + d * t - s * w, q + d * t - n * h, q + d * t + s * w] for t, w, h in prof]
    P = [r_[::-1] for r_ in P]
    b.qmesh(P, [[(0, 0)] * 5] * 4, [[mul(IR, 1.35), IR, mul(IR, 1.35), IR, mul(IR, 1.35)]] * 4, "metal", False)
    b.coil(p - d * 0.05, d, r * 1.2, 4, 0.004, 0.012, 6, 3, (0.5, 0.36, 0.27))


def build_asepuu(col):
    """Keihäs- ja kilpiteline: kaksi haarapuuta, kaksi ortta, neljä keihästä, kaksi kilpeä ja kirves."""
    b = PL("asepuu", 431)
    pc = (0.76, 0.72, 0.66)
    for s in (-1, 1):
        x = s * 0.82
        b.log((x, 0, -0.15), (x + 0.02 * s, 0.0, 1.30), 0.048, 0.040, 7, 3, 0.03, s + 2, pc)
        for q in (-1, 1):
            b.log((x + 0.018 * s, 0.0, 1.22), (x + 0.02 * s, q * 0.13, 1.48), 0.030, 0.022, 6, 1, 0.0, s + q, pc)
        b.log((x - 0.02 * s, 0.42, -0.08), (x, 0.03, 0.88), 0.032, 0.028, 6, 2, 0.02, s + 5, mul(pc, 0.92))
        b.coil((x, 0.02, 0.86), (0, -0.3, 1), 0.062, 2.0, 0.011, 0.024, 8, 4)
        b.coil((x, -0.02, 0.62), (0, 0, 1), 0.066, 2.0, 0.011, 0.024, 8, 4)
    b.log((-1.02, 0.0, 1.335), (1.04, 0.0, 1.32), 0.036, 0.030, 7, 3, 0.02, 1.0, pc)
    b.log((-0.95, -0.062, 0.62), (0.96, -0.062, 0.63), 0.032, 0.028, 6, 3, 0.02, 2.0, pc)
    for i, (x, dx, L) in enumerate(((-0.52, 0.04, 2.30), (-0.20, -0.06, 2.12), (0.12, 0.05, 2.38), (0.46, -0.03, 2.20))):
        a = V((x, 0.52, 0.0))
        d = (V((x + dx, 0.046, 1.32)) - a).normalized()
        spear(b, a, a + d * L, i * 1.7)
    shield(b, (-0.40, -0.215, 0.355), (0.05, -1, 0.33), 0.37, "kilpi_a", 1.0, 0.4)
    shield(b, (0.42, -0.215, 0.345), (-0.08, -1, 0.34), 0.36, "kilpi_b", 2.0, 0.1)
    # kirves riippuu orresta
    b.log((0.80, -0.055, 0.80), (0.745, -0.06, 1.42), 0.014, 0.016, 6, 2, 0.01, 3.0, (0.84, 0.70, 0.5), mat="wood")
    IR = (0.38, 0.37, 0.36)
    for s in (1, -1):
        y = -0.06
        q = [V((0.735, y - s * 0.017, 1.345)), V((0.735, y - s * 0.017, 1.40)), V((0.615, y - s * 0.002, 1.43)), V((0.60, y - s * 0.002, 1.29))]
        b.face(q if s > 0 else q[::-1], "metal", IR, uvs=[(0, 0)] * 4)
    b.box((0.752, -0.06, 1.372), (0.05, 0.036, 0.058), "metal", mul(IR, 0.85))
    return b.finish(col)


def build_nokipaalu(col):
    """Rajapylväs: veistetty etupinta, nokimerkki, poikkipuu, luita, sulkia ja pronssikelloja."""
    b = PL("nokipaalu", 441)
    pc = (0.50, 0.45, 0.40)
    H = 2.45
    prof = [(-0.25, 0.135), (0.3, 0.130), (1.0, 0.122), (1.55, 0.120), (1.62, 0.118), (2.12, 0.112), (2.18, 0.110), (H, 0.085)]

    def ring(z, r):
        flat = 0.62 if 1.0 <= z <= 2.18 else 0.80 if z > 2.2 else 1.0     # veistetty etupinta
        out = []
        for i in range(13):
            a = (i % 12) / 12 * TAU - math.pi / 2
            x, y = math.cos(a) * r, math.sin(a) * r
            k = 1 + 0.07 * nz((x * 6, y * 6, z), 1.0, 2.0)
            out.append(V((x * k + 0.02 * math.sin(z * 1.4), max(y * k, -r * flat), z)))
        return out
    P = [ring(z, r) for z, r in prof]
    b.qmesh(P, [[(i / 12, z / 0.9) for i in range(13)] for z, _ in prof], [[mul(pc, (0.95 + 0.3 * nz(p, 3, 5)) * (1 - 0.3 * sstep(0.35, 0, p.z))) for p in row] for row in P], "wood", wrapu=True)
    b.face(P[-1][:-1], "wood", (0.8, 0.7, 0.55), tile=0.4)
    # merkkilauta: paksu veistetty lankku pylvään rinnassa
    y0 = -0.105
    w, z0, z1 = 0.235, 0.96, 1.72

    def face(u, v):
        x = (u - 0.5) * 2 * w * (0.90 + 0.10 * v - 0.10 * abs(2 * v - 1) ** 4) + 0.02 * math.sin(v * 4)
        return V((x + 0.012 * nz((v * 4, 1, 0), 1, 1), y0 - 0.045 - 0.022 * math.sin(math.pi * u), z0 + (z1 - z0) * v + (0.05 * nz((u * 6, round(v), 2), 1, 3) + 0.05 * (0.5 - abs(u - 0.45)) * (2 * v - 1)) * abs(2 * v - 1) ** 4))
    b.sheet(face, 9, 6, "kirjo", lambda p, u, v: mul((0.72, 0.69, 0.64), 0.95 + 0.35 * nz(p, 4, 2)), lambda u, v: cell_uv("merkki_puu", 0.02 + 0.96 * u, min(0.97, 0.02 + 1.12 * v)), t=0.055, rimk=0.6)
    for z in (z0 + 0.05, z1 - 0.03):
        b.coil((0.01, -0.02, z), (0, 0, 1), 0.185, 1.0, 0.010, 0.02, 12, 4)
    # poikkipuu ja riipukset
    zc = 2.0
    b.log((-0.55, -0.12, zc - 0.02), (0.56, -0.125, zc + 0.05), 0.030, 0.024, 7, 3, 0.03, 4.0, (0.60, 0.55, 0.5), mat="wood")
    for t in (0.6, -0.6):
        b.coil((0.0, -0.06, zc + 0.015), (math.cos(t), 0, math.sin(t) * 1.8), 0.135, 2.0, 0.012, 0.028, 9, 4)
    for i, (x, L, it) in enumerate(((-0.50, 0.55, ["b", "d", "f"]), (-0.33, 0.36, ["k", "b", "f"]), (0.34, 0.42, ["d", "b", "f"]), (0.51, 0.62, ["b", "k", "B", "f"]))):
        b.hanging((x, -0.155, zc - 0.03 + 0.03 * (x > 0)), L, it, 50 + i)
    for k in range(7):
        a = (k - 3) * 0.36
        b.feather((0.045 + math.sin(a) * 0.06, -0.03 - 0.008 * (k % 2), H - 0.10), (math.sin(a) * 0.9, -0.12, math.cos(a)), (math.cos(a), 0.1, -math.sin(a)), 0.34 - 0.02 * abs(k - 3), 0.055, (0.075, 0.075, 0.095), (0.5, 0.47, 0.42) if k in (1, 5) else None)
    b.coil((0.05, 0.0, H - 0.09), (0, 0, 1), 0.105, 3.0, 0.011, 0.024, 9, 4)
    for i in range(6):                                       # kiilakivet tyvellä
        a = i / 6 * TAU + 0.3
        g = 0.40 + 0.05 * (i % 3)
        b.blob((math.cos(a) * 0.21, math.sin(a) * 0.21, 0.03), (0.12, 0.085, 0.075), 7, 4, "plain", lambda q, g=g: mul((g, g * 0.985, g * 0.94), (0.9 + 0.4 * nz(q, 9, 1)) * (0.65 + 0.35 * sstep(0, 0.09, q.z))), 0.4, 1.5, i * 2.3,
               R=Matrix.Rotation(a, 3, 'Z'), smooth=False)
    return b.finish(col)


# ====================================================================== ajo
BUILDERS = [build_jurtta_a, build_jurtta_b, build_jurtta_kouranen, build_arkku_a, build_arkku_b, build_arkku_auki, build_nyytit, build_sakit, build_turkikset, build_pronssi,
            build_murros_a, build_murros_b, build_vankikatos, build_asepuu, build_nokipaalu]
LIMITS = {"jurtta_a": 16000, "jurtta_b": 14000, "jurtta_kouranen": 18000, "arkku_a": 2500, "arkku_b": 2500, "arkku_auki": 2500, "saalis_nyytit": 3500, "saalis_sakit": 3500,
          "saalis_turkikset": 3500, "saalis_pronssi": 3500, "murros_a": 5000, "murros_b": 5000, "vankikatos": 6000, "asepuu": 3000, "nokipaalu": 2500}


def build_paaleiri(export=True):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    col = bpy.data.collections.get("GAME")
    if not col:
        col = bpy.data.collections.new("GAME")
        bpy.context.scene.collection.children.link(col)
    make_paaleiri_materials()
    obs = [f(col) for f in BUILDERS]
    bpy.context.view_layer.update()
    for o in obs:
        t = sum(len(p.vertices) - 2 for p in o.data.polygons)
        lo, hi = [min(v.co[i] for v in o.data.vertices) for i in range(3)], [max(v.co[i] for v in o.data.vertices) for i in range(3)]
        print("SOLMU %-17s %6d / %6d %s  min %s max %s  %s" % (o.name, t, LIMITS[o.name], "YLI" if t > LIMITS[o.name] else "ok", [round(x, 2) for x in lo], [round(x, 2) for x in hi], [m.name[5:] for m in o.data.materials]))
    if export:
        for o in bpy.context.view_layer.objects:
            o.select_set(o.name in col.objects)
        bpy.context.view_layer.objects.active = obs[0]
        os.makedirs(OUT, exist_ok=True)
        path = os.path.join(OUT, FILE)
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True,
            export_image_format='WEBP', export_image_quality=74,
            export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
            export_apply=False, export_animations=False, export_morph=False, export_yup=True,
            export_cameras=False, export_lights=False,
        )
        print("GLB", path, round(os.path.getsize(path) / 1e6, 2), "Mt")


if __name__ == "__main__":
    build_paaleiri()

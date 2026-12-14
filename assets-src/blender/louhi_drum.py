"""Louhen noitarumpu ja rumpuvasara (omistajan toive 2026-12-14).

Saamelaistyyppinen kehysrumpu: soikea taivutettu puukehys, etupuolella vaalea raakanahka, johon on maalattu
lepänkuorimaalilla (punaruskea) aurinkosymboli, maailmaa jakava viiva, poroja, ihmisiä, puita, kota, vene ja
lintuja sekä reunanauha. Takana nahkanyörit kulkevat kehältä keskelle, jossa ne on kääritty kahvaksi.
Vasara on poronsarvesta tehty T-kappale. Kuviot on piirretty itse koodissa (viivarasterointi numpylla);
viitekuvat ohjasivat vain tyyliä.

Tyhjästä tiedostosta: `blender --background --factory-startup --python louhi_drum.py`, joka vie esikatseluun
assets-src/_preview/louhi_drum.glb:n. `louhi_clips.py` lukee tämän ja liittää rummun Louhen käsiin.

Koordinaatit (Blender, Z ylös):
  noitarumpu   origo = kahvan keskikohta (nyrkin otekanava), kahva paikallisen Y:n suuntainen, nahan etupinta +Z.
               Nahka z = +0,045, kehys taaksepäin z = -0,025 asti. Soikea RX × RY = 0,25 × 0,21 m.
  rumpuvasara  origo = kahvan otekohta, varsi +Y (pää 0,16 m), poikkipää X-suunnassa, lyöntipinta +Z.
Yksi materiaali `D_Rumpu` (tekstuuri × verteksiväri). Tekstuurin kulma (u, v < 0,06) on tasavärinen,
siihen viittaavat kehys, nyörit ja vasara, joiden väri tulee verteksiväristä.
"""
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector as V, Matrix

RX, RY = 0.25, 0.21          # nahan puoliakselit (m)
HIDE_Z = 0.045               # nahan etupinta kahvan keskeltä
FRAME_D = 0.07               # kehyksen syvyys
FRAME_T = 0.009              # kehyksen paksuus
TEX = 1024
PLAIN_UV = (0.025, 0.025)    # tasavärinen kulma
HIDE_COL = (0.92, 0.80, 0.60)
PAINT = np.array([0.44, 0.12, 0.06], dtype=np.float32)       # lepänkuorimaali
PAINT_DARK = np.array([0.26, 0.07, 0.04], dtype=np.float32)
OCHRE = np.array([0.66, 0.27, 0.10], dtype=np.float32)


# ---------- tekstuuri ----------
class Canvas:
    """Rumpukalvon maalaus metreinä (x, y nahan keskeltä). Pikselit venyvät soikeaan neliöön."""

    def __init__(self, n=TEX):
        self.n = n
        xs = (np.arange(n) + 0.5) / n * 2 - 1
        self.X = (xs * RX)[None, :].repeat(n, 0)
        self.Y = (xs * RY)[:, None].repeat(n, 1)
        self.ink = np.zeros((n, n), np.float32)      # maalin peitto 0..1
        self.ochre = np.zeros((n, n), np.float32)

    def _box(self, x0, y0, x1, y1, pad):
        n = self.n
        i0 = max(0, int(((min(x0, x1) - pad) / RX * 0.5 + 0.5) * n) - 1)
        i1 = min(n, int(((max(x0, x1) + pad) / RX * 0.5 + 0.5) * n) + 2)
        j0 = max(0, int(((min(y0, y1) - pad) / RY * 0.5 + 0.5) * n) - 1)
        j1 = min(n, int(((max(y0, y1) + pad) / RY * 0.5 + 0.5) * n) + 2)
        return j0, j1, i0, i1

    def seg(self, a, b, w, layer=None, alpha=1.0):
        """Pyöreäpäinen viiva a→b, leveys w (m)."""
        j0, j1, i0, i1 = self._box(a[0], a[1], b[0], b[1], w)
        if j0 >= j1 or i0 >= i1:
            return
        X, Y = self.X[j0:j1, i0:i1], self.Y[j0:j1, i0:i1]
        ax, ay, bx, by = a[0], a[1], b[0], b[1]
        dx, dy = bx - ax, by - ay
        L2 = dx * dx + dy * dy or 1e-12
        t = np.clip(((X - ax) * dx + (Y - ay) * dy) / L2, 0, 1)
        d = np.hypot(X - (ax + t * dx), Y - (ay + t * dy))
        px = 2 * RX / self.n
        cov = np.clip((w * 0.5 - d) / (px * 0.9) + 0.5, 0, 1) * alpha
        tgt = (self.ink if layer is None else layer)[j0:j1, i0:i1]
        np.maximum(tgt, cov, out=tgt)

    def line(self, pts, w, layer=None, alpha=1.0):
        for a, b in zip(pts, pts[1:]):
            self.seg(a, b, w, layer, alpha)

    def fill(self, pts, layer=None, alpha=1.0):
        """Kupera tai yksinkertainen monikulmio (parillisuussääntö)."""
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        j0, j1, i0, i1 = self._box(min(xs), min(ys), max(xs), max(ys), 0.002)
        X, Y = self.X[j0:j1, i0:i1], self.Y[j0:j1, i0:i1]
        inside = np.zeros(X.shape, bool)
        n = len(pts)
        for k in range(n):
            (x1, y1), (x2, y2) = pts[k], pts[(k + 1) % n]
            cond = (y1 > Y) != (y2 > Y)
            xint = (x2 - x1) * (Y - y1) / ((y2 - y1) or 1e-12) + x1
            inside ^= cond & (X < xint)
        tgt = (self.ink if layer is None else layer)[j0:j1, i0:i1]
        np.maximum(tgt, inside.astype(np.float32) * alpha, out=tgt)
        self.line(list(pts) + [pts[0]], 0.0025, layer, alpha)

    def blob(self, c, r, layer=None, alpha=1.0):
        self.seg(c, c, 2 * r, layer, alpha)


def noise(n, scale, rng, octaves=4):
    """Pehmeä arvokohina 0..1 (bilineaarinen interpolointi karkeista ruudukoista)."""
    out = np.zeros((n, n), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        g = int(scale * 2 ** o) + 2
        grid = rng.random((g, g)).astype(np.float32)
        xs = np.linspace(0, g - 1.001, n)
        i = xs.astype(int)
        f = xs - i
        a = grid[i][:, i] * (1 - f)[None, :] + grid[i][:, i + 1] * f[None, :]
        b = grid[i + 1][:, i] * (1 - f)[None, :] + grid[i + 1][:, i + 1] * f[None, :]
        out += amp * (a * (1 - f)[:, None] + b * f[:, None])
        tot += amp
        amp *= 0.5
    return out / tot


# Kuviot (metreinä, y ylös). Pienet poikkeamat tekevät käsin maalatun vaikutelman.
def reindeer(cv, x, y, s, facing=1, rng=None, antlers=True):
    f = facing
    W = 0.0042 * max(0.8, s / 0.05)
    body = [(x - 0.42 * s * f, y + 0.02 * s), (x - 0.1 * s * f, y + 0.07 * s), (x + 0.28 * s * f, y + 0.04 * s), (x + 0.38 * s * f, y + 0.12 * s)]
    cv.line(body, W * 1.9)                                        # selkä ja kaula
    cv.fill([(x - 0.40 * s * f, y + 0.03 * s), (x + 0.30 * s * f, y + 0.05 * s), (x + 0.26 * s * f, y - 0.08 * s), (x - 0.36 * s * f, y - 0.07 * s)])
    head = (x + 0.38 * s * f, y + 0.12 * s)
    cv.seg(head, (x + 0.55 * s * f, y + 0.07 * s), W * 1.6)       # pää
    for lx, sp in ((-0.32, -0.05), (-0.2, 0.04), (0.14, -0.03), (0.24, 0.05)):
        cv.line([(x + lx * s * f, y - 0.06 * s), (x + (lx + sp) * s * f, y - 0.24 * s), (x + (lx + sp * 1.4) * s * f, y - 0.40 * s)], W * 1.15)
    cv.seg((x - 0.42 * s * f, y + 0.02 * s), (x - 0.5 * s * f, y + 0.1 * s), W)  # häntä
    if antlers:
        for side in (-0.04, 0.03):
            base = (x + (0.40 + side) * s * f, y + 0.15 * s)
            tip = (x + (0.30 + side * 2) * s * f, y + 0.52 * s)
            mid = (x + (0.36 + side) * s * f, y + 0.33 * s)
            cv.line([base, mid, tip], W)
            cv.seg(mid, (x + (0.52 + side) * s * f, y + 0.42 * s), W * 0.9)
            cv.seg((x + (0.33 + side) * s * f, y + 0.44 * s), (x + (0.18 + side) * s * f, y + 0.55 * s), W * 0.85)


def person(cv, x, y, s, arms_up=False, drum=False):
    W = 0.0045 * max(0.8, s / 0.07)
    cv.blob((x, y + 0.42 * s), 0.07 * s)                            # pää
    cv.fill([(x - 0.13 * s, y - 0.02 * s), (x + 0.13 * s, y - 0.02 * s), (x + 0.02 * s, y + 0.33 * s), (x - 0.02 * s, y + 0.33 * s)])
    cv.seg((x - 0.06 * s, y - 0.02 * s), (x - 0.11 * s, y - 0.3 * s), W)
    cv.seg((x + 0.06 * s, y - 0.02 * s), (x + 0.11 * s, y - 0.3 * s), W)
    if arms_up:
        cv.line([(x - 0.24 * s, y + 0.46 * s), (x - 0.16 * s, y + 0.26 * s), (x, y + 0.28 * s), (x + 0.16 * s, y + 0.26 * s), (x + 0.24 * s, y + 0.46 * s)], W)
    else:
        cv.line([(x - 0.24 * s, y + 0.05 * s), (x - 0.12 * s, y + 0.27 * s), (x + 0.12 * s, y + 0.27 * s), (x + 0.24 * s, y + 0.05 * s)], W)
    if drum:
        cv.fill([(x + 0.26 * s + 0.09 * s * math.cos(a), y + 0.22 * s + 0.12 * s * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 14)[:-1]])


def tree(cv, x, y, s):
    W = 0.004 * max(0.8, s / 0.08)
    cv.seg((x, y), (x, y + s), W * 1.2)
    for k in range(5):
        h = y + s * (0.3 + 0.15 * k)
        ln = s * (0.28 - 0.045 * k)
        cv.seg((x, h), (x - ln, h - ln * 0.6), W)
        cv.seg((x, h), (x + ln, h - ln * 0.6), W)


def kota(cv, x, y, s):
    W = 0.004
    cv.line([(x - 0.5 * s, y), (x, y + s), (x + 0.5 * s, y)], W)
    cv.seg((x - 0.5 * s, y), (x + 0.5 * s, y), W)
    cv.line([(x - 0.12 * s, y + 0.75 * s), (x, y + s), (x + 0.12 * s, y + 0.75 * s)], W * 0.8)
    cv.line([(x - 0.12 * s, y + 1.12 * s), (x, y + 1.0 * s), (x + 0.12 * s, y + 1.12 * s)], W * 0.8)   # savuaukon riu'ut
    cv.fill([(x - 0.12 * s, y), (x + 0.12 * s, y), (x + 0.06 * s, y + 0.3 * s), (x - 0.06 * s, y + 0.3 * s)])


def boat(cv, x, y, s, people=2):
    W = 0.0045
    cv.fill([(x - 0.5 * s, y + 0.12 * s), (x + 0.5 * s, y + 0.12 * s), (x + 0.35 * s, y - 0.05 * s), (x - 0.35 * s, y - 0.05 * s)])
    cv.seg((x - 0.5 * s, y + 0.12 * s), (x - 0.6 * s, y + 0.25 * s), W)
    cv.seg((x + 0.5 * s, y + 0.12 * s), (x + 0.6 * s, y + 0.25 * s), W)
    for k in range(people):
        px = x + (k - (people - 1) / 2) * 0.3 * s
        cv.seg((px, y + 0.12 * s), (px, y + 0.38 * s), W)
        cv.blob((px, y + 0.45 * s), 0.05 * s)


def bird(cv, x, y, s):
    W = 0.0035
    cv.line([(x - 0.5 * s, y + 0.2 * s), (x - 0.15 * s, y), (x, y + 0.08 * s), (x + 0.15 * s, y), (x + 0.5 * s, y + 0.2 * s)], W)


def sun(cv, x, y, s):
    """Aurinko: vinoneliö, josta lähtee neljä sädettä; säteiden päissä pienet merkit."""
    W = 0.0055
    d = [(x, y + 0.5 * s), (x + 0.5 * s, y), (x, y - 0.5 * s), (x - 0.5 * s, y)]
    cv.line(d + [d[0]], W)
    inner = [(x, y + 0.28 * s), (x + 0.28 * s, y), (x, y - 0.28 * s), (x - 0.28 * s, y)]
    cv.fill(inner, cv.ochre)
    cv.line(inner + [inner[0]], W * 0.8)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        a = (x + dx * 0.5 * s, y + dy * 0.5 * s)
        b = (x + dx * 1.25 * s, y + dy * 1.25 * s)
        cv.seg(a, b, W)
        px, py = -dy, dx
        cv.seg((b[0] + px * 0.16 * s, b[1] + py * 0.16 * s), (b[0] - px * 0.16 * s, b[1] - py * 0.16 * s), W)
        cv.seg((b[0] + px * 0.16 * s, b[1] + py * 0.16 * s), (b[0] + px * 0.16 * s + dx * 0.14 * s, b[1] + py * 0.16 * s + dy * 0.14 * s), W * 0.8)
        cv.seg((b[0] - px * 0.16 * s, b[1] - py * 0.16 * s), (b[0] - px * 0.16 * s + dx * 0.14 * s, b[1] - py * 0.16 * s + dy * 0.14 * s), W * 0.8)


def god(cv, x, y, s, kind=0):
    """Ylisen maailman hahmot: suurempi ihminen, jolla sauva, haarukka tai rengaspää."""
    person(cv, x, y, s, arms_up=(kind == 1))
    W = 0.0045
    if kind == 0:     # sauva, jonka päässä haarukka
        cv.seg((x + 0.24 * s, y + 0.05 * s), (x + 0.3 * s, y + 0.72 * s), W)
        cv.line([(x + 0.2 * s, y + 0.82 * s), (x + 0.3 * s, y + 0.72 * s), (x + 0.4 * s, y + 0.82 * s)], W)
    elif kind == 2:   # rengas pään yllä
        c = [(x + 0.09 * s * math.cos(a), y + 0.68 * s + 0.09 * s * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 16)]
        cv.line(c, W * 0.8)


def drum_texture(path=None, seed=7):
    rng = np.random.default_rng(seed)
    cv = Canvas()
    R = random.Random(seed)
    n = TEX
    E = (cv.X / RX) ** 2 + (cv.Y / RY) ** 2                           # soikea etäisyys reunasta (1 = reuna)
    # --- reunanauha: kaksi viivaa ja niiden välissä vinot vedot, joka toinen lohko okralla ---
    def oval(k, steps=180):
        return [(k * RX * math.cos(a), k * RY * math.sin(a)) for a in np.linspace(0, 2 * math.pi, steps + 1)]
    cv.line(oval(0.945), 0.004)
    cv.line(oval(0.86), 0.004)
    segs = 26
    for i in range(segs):
        a0, a1 = 2 * math.pi * i / segs, 2 * math.pi * (i + 1) / segs
        if i % 2 == 0:
            poly = [(0.945 * RX * math.cos(a), 0.945 * RY * math.sin(a)) for a in np.linspace(a0, a1, 6)]
            poly += [(0.86 * RX * math.cos(a), 0.86 * RY * math.sin(a)) for a in np.linspace(a1, a0, 6)]
            cv.fill(poly, cv.ochre, 0.85)
        else:
            for k in range(4):
                a = a0 + (a1 - a0) * (k + 0.5) / 4
                cv.seg((0.86 * RX * math.cos(a), 0.86 * RY * math.sin(a)), (0.945 * RX * math.cos(a + 0.035), 0.945 * RY * math.sin(a + 0.035)), 0.0032)
        cv.seg((0.86 * RX * math.cos(a0), 0.86 * RY * math.sin(a0)), (0.945 * RX * math.cos(a0), 0.945 * RY * math.sin(a0)), 0.003)
    # --- maailmat: vaakaviiva aurinkoa myöten ---
    cv.line([(-0.79 * RX, 0.012), (-0.07, 0.012)], 0.0045)
    cv.line([(0.07, 0.012), (0.79 * RX, 0.012)], 0.0045)
    cv.line([(-0.72 * RX, -0.085), (0.72 * RX, -0.085)], 0.0035)
    sun(cv, 0.0, 0.012, 0.05)
    # --- ylinen maailma: jumalhahmot, kota, linnut ---
    god(cv, -0.115, 0.085, 0.085, 0)
    god(cv, -0.06, 0.1, 0.075, 1)
    god(cv, 0.06, 0.1, 0.075, 2)
    kota(cv, 0.14, 0.06, 0.045)
    for bx, by in ((0.0, 0.155), (0.035, 0.145), (-0.15, 0.03), (0.185, 0.03)):
        bird(cv, bx, by, 0.016)
    # --- keskinen maailma: porolauma ja metsästäjä, puita ---
    reindeer(cv, -0.16, -0.045, 0.05, 1)
    reindeer(cv, -0.095, -0.05, 0.045, 1)
    reindeer(cv, 0.11, -0.04, 0.05, -1)
    person(cv, 0.17, -0.06, 0.06, drum=True)
    tree(cv, 0.065, -0.075, 0.07)
    tree(cv, -0.03, -0.072, 0.06)
    tree(cv, -0.185, -0.072, 0.05)
    # --- alinen maailma: vene ja kuolleiden kota ---
    boat(cv, -0.05, -0.135, 0.09, 3)
    kota(cv, 0.085, -0.15, 0.032)
    reindeer(cv, 0.15, -0.112, 0.03, -1, antlers=False)
    person(cv, -0.13, -0.13, 0.045, arms_up=True)
    # --- maalin kulumista: viivat haalistuvat laikuittain ---
    wear = noise(n, 6, rng)
    fade = np.clip(0.55 + 0.7 * (wear - 0.35), 0.45, 1.0)
    ink = cv.ink * fade
    och = cv.ochre * np.clip(fade + 0.1, 0, 1) * 0.8
    # --- nahka: laikukas, reunoja kohti tummempi, tahroja ---
    mot = noise(n, 5, rng, 5)
    blot = noise(n, 3, rng, 3)
    hide = np.array(HIDE_COL, np.float32)[None, None, :] * (0.86 + 0.22 * mot[..., None])
    hide *= (1.0 - 0.28 * np.clip((E - 0.55) / 0.45, 0, 1) ** 1.6)[..., None]
    stain = np.clip((blot - 0.62) * 3, 0, 1)[..., None] * np.array([0.12, 0.17, 0.28], np.float32)
    hide = hide * (1 - stain)
    fiber = 0.97 + 0.03 * np.sin(cv.X * 2600 + 3 * mot) * np.sin(cv.Y * 1900)
    hide *= fiber[..., None]
    col = hide * (1 - och[..., None]) + OCHRE * och[..., None]
    paint = PAINT[None, None, :] * (1 - 0.35 * blot[..., None]) + PAINT_DARK * 0.35 * blot[..., None]
    col = col * (1 - ink[..., None]) + paint * ink[..., None]
    # tasavärinen kulma verteksivärillisille osille
    plain = (cv.X < -0.88 * RX) & (cv.Y < -0.88 * RY)
    col[plain] = (0.9, 0.9, 0.9)
    col = np.clip(col, 0, 1)
    old = bpy.data.images.get("drum_hide")
    if old:
        bpy.data.images.remove(old)
    img = bpy.data.images.new("drum_hide", n, n, alpha=False)
    img.colorspace_settings.name = 'sRGB'      # ennen pikseleitä: väriavaruuden vaihto tyhjentää puskurin
    px = np.concatenate([col, np.ones((n, n, 1), np.float32)], axis=-1)
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.update()
    if path:
        img.filepath_raw = path
        img.file_format = 'PNG'
        img.save()
    img.pack()
    return img


def drum_material(img):
    m = bpy.data.materials.get("D_Rumpu") or bpy.data.materials.new("D_Rumpu")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    mul = nt.nodes.new("ShaderNodeMix")
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs[0].default_value = 1.0
    nt.links.new(tex.outputs["Color"], mul.inputs[6])
    nt.links.new(vc.outputs["Color"], mul.inputs[7])
    nt.links.new(mul.outputs[2], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.82
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    m.use_backface_culling = True
    return m


# ---------- geometria ----------
class Mesh:
    def __init__(self):
        self.v, self.f, self.uv, self.col = [], [], [], []

    def vert(self, p):
        self.v.append(tuple(p))
        return len(self.v) - 1

    def face(self, idx, uv, col):
        self.f.append(tuple(idx))
        self.uv.append(tuple(uv))
        self.col.append(tuple(col))

    def quad_strip(self, ring_a, ring_b, uva, uvb, col, closed=True):
        n = len(ring_a)
        for k in range(n if closed else n - 1):
            k2 = (k + 1) % n
            # kiertosuunta: normaali osoittaa renkaan kulkusuunnan (k kasvaa) ja a→b-suunnan ristitulon suuntaan
            self.face([ring_a[k], ring_b[k], ring_b[k2], ring_a[k2]], [uva[k], uvb[k], uvb[k2], uva[k2]], col)

    def build(self, name, mat):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.update()
        uvl = me.uv_layers.new(name="UVMap")
        ca = me.color_attributes.new("Col", 'BYTE_COLOR', 'CORNER')
        li = 0
        for p, uv, col in zip(me.polygons, self.uv, self.col):
            for j, l in enumerate(p.loop_indices):
                uvl.data[l].uv = uv[j]
                ca.data[l].color = (col[0], col[1], col[2], 1.0)
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        me.set_sharp_from_angle(angle=math.radians(50))
        return ob


def oval_pt(k, a, z, wob=0.0):
    return (k * RX * math.cos(a) * (1 + wob), k * RY * math.sin(a) * (1 + wob), z)


def build_drum(mat, segs=56):
    """Kehys, kaksipuolinen nahka (etu maalattu, taka vaaleampi sisäpinta), reunan yli käännetty nahka ja nyörit."""
    M = Mesh()
    P = PLAIN_UV
    A = [2 * math.pi * k / segs for k in range(segs)]
    rng = random.Random(3)
    wob = [0.006 * math.sin(3 * a + 0.7) + 0.004 * math.sin(5 * a) for a in A]   # käsin taivutettu kehys ei ole täydellinen
    uv_face = lambda x, y: (0.5 + x / (2 * RX), 0.5 + y / (2 * RY))
    # Etunahka: renkaat keskeltä reunaan, kevyt kupu.
    rings = [0.0, 0.16, 0.32, 0.48, 0.62, 0.74, 0.84, 0.92, 0.97, 1.0]
    center = M.vert((0, 0, HIDE_Z + 0.004))
    prev = None
    for k in rings[1:]:
        z = HIDE_Z + 0.004 * (1 - k * k)
        ring = [M.vert((k * RX * math.cos(a) * (1 + w * k), k * RY * math.sin(a) * (1 + w * k), z)) for a, w in zip(A, wob)]
        uvs = [uv_face(M.v[i][0], M.v[i][1]) for i in ring]
        if prev is None:
            for j in range(segs):
                j2 = (j + 1) % segs
                M.face([center, ring[j], ring[j2]], [(0.5, 0.5), uvs[j], uvs[j2]], (1, 1, 1))
        else:
            M.quad_strip(prev[0], ring, prev[1], uvs, (1, 1, 1))
        prev = (ring, uvs)
    front_edge = prev[0]
    # Nahka kääntyy reunan yli ja peittää kehyksen etureunan (2,2 cm), reunassa nyörinreiät näkyvät tummina.
    over = []
    for dz, kk in ((-0.004, 1.035), (-0.012, 1.04), (-0.022, 1.038)):
        over.append([M.vert(oval_pt(kk, a, HIDE_Z + dz, w)) for a, w in zip(A, wob)])
    hidecol = (0.80, 0.66, 0.47)
    M.quad_strip(front_edge, over[0], [P] * segs, [P] * segs, hidecol)
    M.quad_strip(over[0], over[1], [P] * segs, [P] * segs, hidecol)
    M.quad_strip(over[1], over[2], [P] * segs, [P] * segs, (0.72, 0.58, 0.41))
    # Kehys: ulkopinta, takareuna, sisäpinta.
    zb = HIDE_Z - FRAME_D
    wood = (0.42, 0.25, 0.13)
    outer_b = [M.vert(oval_pt(1.03, a, zb, w)) for a, w in zip(A, wob)]
    inner_b = [M.vert(oval_pt(1.03 - FRAME_T / RX, a, zb, w)) for a, w in zip(A, wob)]
    inner_f = [M.vert(oval_pt(1.03 - FRAME_T / RX, a, HIDE_Z - 0.003, w)) for a, w in zip(A, wob)]
    M.quad_strip(over[2], outer_b, [P] * segs, [P] * segs, wood)
    M.quad_strip(outer_b, inner_b, [P] * segs, [P] * segs, tuple(c * 0.8 for c in wood))
    M.quad_strip(inner_b, inner_f, [P] * segs, [P] * segs, tuple(c * 0.85 for c in wood))
    # Nahan sisäpinta takaa katsottuna (vaaleampi, ei maalausta).
    back = [M.vert((k * RX * math.cos(a) * (1 + w), k * RY * math.sin(a) * (1 + w), HIDE_Z - 0.002))
            for k in (1.03 - FRAME_T / RX,) for a, w in zip(A, wob)]
    bc = M.vert((0, 0, HIDE_Z - 0.0015))
    for j in range(segs):
        j2 = (j + 1) % segs
        M.face([bc, back[j2], back[j]], [P, P, P], (0.86, 0.74, 0.56))
    # Nyörit: kahdeksan raakanahkanyöriä kehyksen sisäpinnalta kahvaan ja kahvan kääre.
    lace = (0.74, 0.60, 0.40)
    for i in range(8):
        a = 2 * math.pi * i / 8 + math.pi / 8
        p0 = V(oval_pt(1.0 - FRAME_T / RX - 0.01, a, HIDE_Z - 0.035))
        p1 = V((0.022 * math.cos(a), 0.05 * math.sin(a) * 0.9, 0.0))
        tube(M, [p0, p0.lerp(p1, 0.5) + V((0, 0, 0.004)), p1], 0.0028, 5, lace)
    # kahva: kääritty nyörinippu pystysuunnassa (Y), 10 cm
    wrap = []
    for k in range(9):
        y = -0.05 + 0.1 * k / 8
        r = 0.013 + 0.0015 * math.sin(k * 2.1)
        wrap.append(V((0, y, 0.0)))
    tube(M, wrap, 0.0135, 8, (0.62, 0.48, 0.32), radii=[0.010, 0.0135, 0.0145, 0.014, 0.0145, 0.014, 0.0145, 0.0135, 0.010])
    # Riippuvat koristeet (messinkirenkaat ja nahkasuikaleet) kehyksen alareunassa.
    for i, a in enumerate((-math.pi / 2 - 0.35, -math.pi / 2, -math.pi / 2 + 0.35)):
        top = V(oval_pt(1.04, a, HIDE_Z - 0.03))
        tube(M, [top, top + V((0.004 * (i - 1), -0.04, -0.004)), top + V((0.006 * (i - 1), -0.075, -0.006))], 0.0022, 4, (0.55, 0.40, 0.26))
        ring_c = top + V((0.006 * (i - 1), -0.085, -0.006))
        ring = [ring_c + V((0.011 * math.cos(t), 0.011 * math.sin(t), 0)) for t in np.linspace(0, 2 * math.pi, 11)]
        tube(M, ring, 0.0022, 4, (0.85, 0.62, 0.25))
    return M.build("noitarumpu", mat)


def tube(M, pts, r, sides, col, radii=None):
    pts = [V(p) for p in pts]
    P = PLAIN_UV
    rings = []
    for i, c in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        up = V((0, 0, 1)) if abs(d.z) < 0.9 else V((1, 0, 0))
        a = d.cross(up).normalized()
        b = a.cross(d).normalized()
        rr = radii[i] if radii else r
        rings.append([M.vert(c + a * math.cos(2 * math.pi * k / sides) * rr + b * math.sin(2 * math.pi * k / sides) * rr) for k in range(sides)])
    for i in range(len(rings) - 1):
        M.quad_strip(rings[i], rings[i + 1], [P] * sides, [P] * sides, col)
    for ring, rev in ((rings[0], False), (rings[-1], True)):
        idx = list(reversed(ring)) if rev else ring
        M.face(idx, [P] * len(idx), col)


def build_beater(mat):
    """Poronsarvivasara: varsi +Y, poikkipää ylhäällä X-suunnassa, nahkaremmi varren tyvessä."""
    M = Mesh()
    bone = (0.88, 0.80, 0.64)
    shaft = [V((0.002 * math.sin(k), -0.05 + 0.21 * k / 7, 0.003 * math.sin(k * 0.8))) for k in range(8)]
    radii = [0.0085, 0.0082, 0.0078, 0.0074, 0.007, 0.0068, 0.0072, 0.008]
    tube(M, shaft, 0.008, 7, bone, radii)
    top = shaft[-1]
    head = [top + V((x, 0.012 - 0.06 * x * x / 0.0025 * 0.02, 0.0)) for x in np.linspace(-0.05, 0.05, 7)]
    tube(M, head, 0.011, 7, tuple(c * 0.95 for c in bone), [0.007, 0.0095, 0.011, 0.012, 0.011, 0.0095, 0.007])
    # remmi
    for k in range(3):
        y = -0.045 + 0.012 * k
        tube(M, [V((0.0095 * math.cos(t), y, 0.0095 * math.sin(t))) for t in np.linspace(0, 2 * math.pi, 9)], 0.0018, 4, (0.35, 0.22, 0.13))
    return M.build("rumpuvasara", mat)


def build_all(tex_path=None):
    img = drum_texture(tex_path)
    mat = drum_material(img)
    return build_drum(mat), build_beater(mat)


def preview(out_dir):
    """Neljä kuvaa: edestä, takaa, sivulta ja vasara."""
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 700, 700
    w = bpy.data.worlds.new("W")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.46, 0.5, 1)
    sun = bpy.data.objects.new("S", bpy.data.lights.new("S", 'SUN'))
    sc.collection.objects.link(sun)
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(35), 0, math.radians(25))
    cam = bpy.data.objects.new("C", bpy.data.cameras.new("C"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 60
    shots = (("front", (0.05, -0.12, 1.0), (0, 0, 0.04)), ("back", (0.25, 0.1, -0.9), (0, 0, 0.0)),
             ("side", (1.0, 0.15, 0.1), (0, 0, 0.0)))
    out = []
    for nm, loc, at in shots:
        cam.location = V(loc)
        cam.rotation_euler = (V(at) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out_dir, "drum_%s.png" % nm)
        bpy.ops.render.render(write_still=True)
        out.append(sc.render.filepath)
    return out


if __name__ == "__main__" and os.environ.get("LOUHI_DRUM_MAIN", "1") == "1":
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    drum, beater = build_all()
    beater.location = (0.45, 0, 0)
    prev_dir = os.environ.get("KALEVALA_PREVIEW")
    if prev_dir:
        print("KUVAT", preview(prev_dir))
    tris = sum(len(p.vertices) - 2 for o in (drum, beater) for p in o.data.polygons)
    print("RUMPU kolmioita", tris)

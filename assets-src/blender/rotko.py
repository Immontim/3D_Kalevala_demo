"""Rotkolaakso (karhun lippaluola): kallioseinät, lippa, siirtolohkareet, louhikko ja aarniokuuset.
Vie tiedoston assets/rotko.glb; peli sijoittelee mallit nimen mukaan (kohtaus tulossa, ks. AGENT_HANDOFF).

Esikuvat (omistaja 2026-12-19): Kolvananuuro, Orinoro ja Heinolan Pirunkirkko. Rotko on avoin:
pohjalla kulkee polku tai puronuoma, ja kohtauksesta poistutaan sitä pitkin. Reunoille ei kiivetä.
Luola on kallion lippa, ei suljettu tila. Viitekuvia ei ole jäljennetty eikä käytetty tekstuurina.

Käyttää cairnfield.py:n rakentajia (RB, kohina, homestead.py:n materiaaliapuja) ja trees.py:n kuusiputkea
omassa nimiavaruudessaan. Aja taustalla:

    blender --background --factory-startup --python assets-src/blender/rotko.py

Ympäristömuuttujat: KALEVALA_ASSETS_OUT (vientikansio), KALEVALA_TEXDIR (välitekstuurit),
KALEVALA_PREVIEW=<polku ilman päätettä> (esikatselukuvat), KALEVALA_NO_EXPORT (ei vientiä).

Koordinaatit: Z ylös, metrit. Seinien ja lipan **kasvot -Y:hen** (pelissä +Z), origo kasvojen juuressa
maan tasossa moduulin keskellä. Takapintaa ei ole: seinä nojaa pelissä tasangon rinteeseen.
- rotko_seina_a: pystyrakoinen pilarikallio (Kolvananuuro), pituus 16 m, harja 18 m.
- rotko_seina_b: vaakahyllyinen laattakallio, 16 m, harja 15 m.
- rotko_seina_c: matalampi rakoileva seinä, 16 m, harja 11 m (rotkon suulle ja sivuille).
  Kaikki: kasvot enintään noin 1 m y=0:n etupuolella (-Y) maan rajassa, juuri jatkuu 1,5 m maan alle.
  Päät jatkuvat 1,5 m moduulin yli ja kaartuvat taakse: rinnakkaiset moduulit 15-15,5 m:n välein
  limittyvät. Harjalla 4 m leveä sammaloitunut reunus taaksepäin (tasangon reuna).
- rotko_lippa: Pirunkirkon kaltainen kaltevan kallion lippa, leveys 16 m, harja 13 m. Keskellä 10 m:n
  matkalla takaseinä on 5 m sisempänä (y = +5) ja vain noin 1 m korkea; katto nousee ulospäin
  räystään kohdalle (y = 0) noin 6,5 m:iin. Päissä profiili palaa tavalliseksi seinäksi.
  Kuljettava suoja lipan alla: noin y 0,5...4,5, x -5...+5.
- lohkare_a/b/c/d: kulmikkaat siirtolohkareet 2,4 / 4,2 / 6,4 m ja kallellaan oleva laatta d.
  Origo pohjan keskellä maan tasossa, noin 8 % korkeudesta maan alla.
- louhikko_a: seinän juurelle tuleva lohkarekumpu (Orinoron louhikko), 12 m (x) x 5 m (y);
  takareuna y = 0 nousee 2,2 m:iin, etureuna y = -5 maan tasossa. Peittää seinän ja maan sauman.
- aarniokuusi_a/b: vanhat järeät kuuset 27 m ja 22 m, oksat lähes maahan asti.
"""
import bpy, bmesh, math, os, random, json
import numpy as np
from mathutils import Vector, Matrix

_HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender"
exec(open(os.path.join(_HERE, "cairnfield.py"), encoding="utf-8").read().split('\nif __name__ == "__main__":')[0])

OUT = os.environ.get("KALEVALA_ASSETS_OUT", OUT)
TEXDIR = os.environ.get("KALEVALA_TEXDIR", TEXDIR)


# ---------- materiaalit ----------
def make_rotko_materials():
    MATS.clear()
    d = load_px(os.path.join(DL, "tex_mossy_rock", "mossy_rock_Diffuse_1k.jpg"), 1024)
    lum = d.mean(axis=-1, keepdims=True)
    lum = np.clip(0.5 + 0.5 * lum, 0, 1)                # tekstuurin tummat naarmut pehmeämmiksi isolla pinnalla             # sammalet pois tekstuurista: väri tulee verteksiväreistä
    rd = np.clip(lum * np.ones(3, dtype=np.float32), 0, 1)
    rn = load_px(os.path.join(DL, "tex_mossy_rock", "mossy_rock_nor_gl_1k.jpg"), 1024)
    MATS["rock"] = pbr("M_RotkoKallio", save_px(rd, "rk_rock_diff"), save_px(rn, "rk_rock_nor", "Non-Color"), rough=1.0, twosided=False)
    ld, ln = scan("tex_forest_leaves_02", "forest_leaves_02", 512, "rk_moss", gain=(0.95, 1.2, 0.62), res="2k")
    MATS["moss"] = pbr("M_RotkoSammal", ld, ln, rough=1.0, twosided=False)


class RK(HH):
    """Ruudukkorakentaja: väri lasketaan pisteestä ja tahkon normaalista, UV laatikkoprojektiona."""

    def grid(self, P, mat, color, tile, close_u=False):
        nv, nu = len(P), len(P[0])
        B = [[self.bm.verts.new(p) for p in row] for row in P]
        mi = self.mi(mat)
        for j in range(nv - 1):
            for i in range(nu if close_u else nu - 1):
                i2 = (i + 1) % nu
                try:
                    f = self.bm.faces.new([B[j][i], B[j][i2], B[j + 1][i2], B[j + 1][i]])
                except ValueError:
                    continue
                self.fin(f, mi, color, tile)
        return B

    def fan(self, ring, apex, mat, color, tile, flip=False):
        a = self.bm.verts.new(apex)
        mi = self.mi(mat)
        for i in range(len(ring)):
            vs = [ring[i], ring[(i + 1) % len(ring)], a]
            if flip:
                vs.reverse()
            try:
                f = self.bm.faces.new(vs)
            except ValueError:
                continue
            self.fin(f, mi, color, tile)

    def fin(self, f, mi, color, tile):
        f.material_index = mi
        f.smooth = True
        f.normal_update()
        n = f.normal.copy()
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            p = l.vert.co
            if az >= ax and az >= ay:
                uv = (p.x / tile, p.y / tile)
            elif ax >= ay:
                uv = (p.y / tile + 0.37, p.z / tile)
            else:
                uv = (p.x / tile + 0.61, p.z / tile)
            l[self.uv].uv = uv
            c = color(p, n)
            l[self.col] = (max(0.0, c[0]) ** 2.2, max(0.0, c[1]) ** 2.2, max(0.0, c[2]) ** 2.2, 1)

    def done(self, col, sharp=None):
        ob = self.finish(col)
        if sharp:
            ob.data.set_sharp_from_angle(angle=math.radians(sharp))
        return ob


# ---------- kalliosävyt ----------
MOSS_A = (0.33, 0.42, 0.15)
MOSS_B = (0.21, 0.3, 0.1)
LICHEN = (0.7, 0.72, 0.64)


def rock_tone(p, warm=0.0):
    k = 0.47 + 0.07 * nz(p, 0.45, 3.0) + 0.04 * nz(p, 2.3, 7.0)
    return (k * (1.02 + 0.1 * warm), k * (1.0 - 0.02 * warm), k * (0.97 - 0.07 * warm))


def mossify(c, p, n, amount):
    """Sammal ylöspäin katsoviin pintoihin ja laikkuina; amount 0..1 kertoo paikan kosteuden."""
    up = smooth01(0.2, 0.65, n.z)
    patch = smooth01(0.15, 0.5, nz(p, 0.7, 21.0) + 0.3 * amount)
    m = min(0.95, up * (0.55 + 0.45 * patch) + amount * patch * 0.55)
    mc = mix(MOSS_B, MOSS_A, smooth01(-0.3, 0.4, nz(p, 1.6, 5.0)))
    return mix(c, mc, m)


# ---------- seinät ----------
WALLS = {
    # nimi: siemen, harja, pilarin leveys, hyllyväli, pykälän syvyys, rakojen syvyys, kallistus taakse, lämpö
    "rotko_seina_a": dict(seed=11, H=18.0, pw=(1.3, 3.2), seg=(1.6, 4.2), amp=0.42, crack=0.55, lean=0.035, warm=0.0),
    "rotko_seina_b": dict(seed=23, H=15.0, pw=(3.5, 7.0), seg=(0.9, 2.2), amp=0.32, crack=0.35, lean=0.06, warm=0.25),
    "rotko_seina_c": dict(seed=37, H=11.0, pw=(1.0, 2.6), seg=(1.2, 3.0), amp=0.36, crack=0.5, lean=0.09, warm=0.1),
}
WALL_L, WALL_EXT = 16.0, 1.5


def resample(poly, steps):
    """Monikulmio [(y, z)] uudelleen kaarenpituuden mukaan; steps(z) antaa välin korkeudella z."""
    seg = [math.dist(a, b) for a, b in zip(poly, poly[1:])]
    total = sum(seg)
    out, s = [poly[0]], 0.0
    while True:
        cur = out[-1]
        s += steps(cur[1])
        if s >= total - 1e-6:
            break
        acc, k = 0.0, 0
        while acc + seg[k] < s:
            acc += seg[k]
            k += 1
        t = (s - acc) / seg[k]
        a, b = poly[k], poly[k + 1]
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    out.append(poly[-1])
    return out


def resample_n(poly, n):
    seg = [math.dist(a, b) for a, b in zip(poly, poly[1:])]
    total = sum(seg)
    out = []
    for j in range(n):
        s = total * j / (n - 1)
        acc, k = 0.0, 0
        while k < len(seg) - 1 and acc + seg[k] < s:
            acc += seg[k]
            k += 1
        t = min(1.0, (s - acc) / seg[k]) if seg[k] > 0 else 0.0
        a, b = poly[k], poly[k + 1]
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def wall_profile(H, lean, back=0.0):
    """Tavallinen seinä: juuri maan alla, kasvot, pyöristetty harja ja reunus taaksepäin."""
    pts = [(back + 0.7, -1.5), (back, 0.0)]
    for i in range(1, 12):
        z = (H - 1.4) * i / 11
        pts.append((back + lean * z, z))
    yt = back + lean * (H - 1.4)
    for i in range(1, 6):
        a = math.pi / 2 * i / 5
        pts.append((yt + 1.4 * (1 - math.cos(a)), H - 1.4 + 1.4 * math.sin(a)))
    pts += [(yt + 3.0, H + 0.15), (yt + 4.6, H + 0.3)]
    return pts


def lippa_profile(H):
    """Lipan keskiosa: matala takaseinä, katto nousee räystääseen, kasvot pystyyn ja harja."""
    pts = [(5.6, -1.0), (5.0, 0.0), (4.95, 0.8), (4.7, 1.35), (3.9, 2.0), (2.9, 2.75), (1.9, 3.6), (1.0, 4.6),
           (0.25, 5.7), (-0.3, 6.5), (-0.55, 7.2), (-0.5, 8.2), (-0.3, 9.6), (-0.1, 11.0)]
    yt = -0.1
    for i in range(1, 6):
        a = math.pi / 2 * i / 5
        pts.append((yt + 1.4 * (1 - math.cos(a)), 11.0 + 1.4 * math.sin(a) + (H - 12.4) * 0))
    pts += [(yt + 3.0, 12.55), (yt + 4.6, 12.7)]
    return pts


class Pillars:
    """Kallion rakoilu: pystyt pilarit (x) ja niiden hyllyt (z). Antaa kasvojen siirtymän ja raon läheisyyden."""

    def __init__(self, rng, L, H, pw, seg, amp, crack):
        self.amp, self.crack = amp, crack
        x = -L / 2 - 3.0
        self.edges = [x]
        self.cols = []
        while x < L / 2 + 3.0:
            w = rng.uniform(*pw)
            x += w
            self.edges.append(x)
        for _ in range(len(self.edges) - 1):
            breaks, z = [-2.0], -2.0
            while z < H + 2:
                z += rng.uniform(*seg)
                breaks.append(z)
            offs = [rng.uniform(-1, 1) * amp for _ in breaks]
            self.cols.append((breaks, offs, rng.uniform(-0.25, 0.25) * amp, rng.uniform(0.6, 1.0)))

    def at(self, x, z):
        e = self.edges
        k = max(0, min(len(self.cols) - 1, next((i for i in range(len(e) - 1) if e[i] <= x < e[i + 1]), 0)))
        x0, x1 = e[k], e[k + 1]
        u = (x - x0) / (x1 - x0)
        breaks, offs, tilt, cd = self.cols[k]
        j = max(0, min(len(breaks) - 2, next((i for i in range(len(breaks) - 1) if breaks[i] <= z < breaks[i + 1]), 0)))
        # hylly: alempi lohko työntyy esiin, siirtymä 0,3 m:n matkalla
        t = smooth01(breaks[j + 1] - 0.3, breaks[j + 1], z)
        o = offs[j] * (1 - t) + offs[min(j + 1, len(offs) - 1)] * t
        o += tilt * (u - 0.5) * 2
        dist = min(x - x0, x1 - x)
        crack = 1 - smooth01(0.0, 0.28, dist)
        return o - crack * self.crack * cd, crack


def build_wall(col, name, prm, lippa=False):
    b = RK(name, prm["seed"])
    rng = b.rng
    H = prm["H"]
    pil = Pillars(rng, WALL_L, H, prm["pw"], prm["seg"], prm["amp"], prm["crack"])
    half = WALL_L / 2 + WALL_EXT
    nu = int(round(2 * half / 0.36))
    xs = [-half + 2 * half * i / nu for i in range(nu + 1)]
    if lippa:
        prof_w = wall_profile(H, prm["lean"])
        prof_l = lippa_profile(H)
        nrow = 78
        rows_w, rows_l = resample_n(prof_w, nrow), resample_n(prof_l, nrow)
    else:
        prof = resample(wall_profile(H, prm["lean"]), lambda z: 0.3 if z < 5.0 else (0.55 if z < H - 1.5 else 0.5))
    warm = prm["warm"]
    P = []
    meta = {}
    nrows = len(rows_w) if lippa else len(prof)
    for j in range(nrows):
        row = []
        for x in xs:
            if lippa:
                ov = smooth01(8.0, 4.5, abs(x))                       # 1 keskellä, 0 päissä
                (yw, zw), (yl, zl) = rows_w[j], rows_l[j]
                y0, z0 = yw + (yl - yw) * ov, zw + (zl - zw) * ov
                # normaali profiilin suunnasta
                a = rows_w[max(0, j - 1)] if ov < 0.5 else rows_l[max(0, j - 1)]
                c2 = rows_w[min(nrows - 1, j + 1)] if ov < 0.5 else rows_l[min(nrows - 1, j + 1)]
            else:
                y0, z0 = prof[j]
                a, c2 = prof[max(0, j - 1)], prof[min(nrows - 1, j + 1)]
            ty, tz = c2[0] - a[0], c2[1] - a[1]
            ln = math.hypot(ty, tz) or 1.0
            ny, nz_ = tz / ln, -ty / ln                              # ulospäin: kasvoilla -y, harjalla +z
            ny, nz_ = -ny, -nz_
            face = smooth01(H - 0.6, H - 2.0, z0) * smooth01(-1.6, -0.6, z0)
            d, _ = pil.at(x, z0)
            d += 0.5 * nz(V((x * 0.09, 0, z0 * 0.09)), 1.0, prm["seed"]) + 0.07 * nz(V((x, 0, z0)), 1.3, prm["seed"] + 2)
            d *= 0.35 + 0.65 * face
            if lippa:
                d *= 1 - 0.55 * smooth01(8.0, 4.5, abs(x)) * smooth01(7.5, 4.0, z0)    # sileämpi laatta katossa
            yy, zz = y0 + ny * d, z0 + nz_ * d
            ex = max(0.0, abs(x) - WALL_L / 2)
            yy += ex * ex * 1.1 + ex * 0.4                         # päät kaartuvat taakse
            if 0.2 < zz < 2.5 and abs(x) < WALL_L / 2:
                meta["front_y"] = round(min(meta.get("front_y", 9.0), yy), 2)    # kasvojen etureuna maan rajassa
            row.append(V((x, yy, zz)))
        P.append(row)

    seed = prm["seed"]

    def colr(p, n):
        c = rock_tone(p, warm)
        if warm > 0.15:                                             # vinot raitaiset kerrokset (Pirunkirkko)
            band = math.sin((p.z * 0.92 + p.x * 0.38) * 2.6 + 2.0 * nz(p, 0.3, seed))
            c = mix(c, (0.66, 0.55, 0.47), 0.35 * smooth01(0.2, 0.9, band) * warm * 2)
            c = mix(c, (0.3, 0.27, 0.25), 0.3 * smooth01(0.5, 1.0, -band))
        streak = smooth01(0.3, 0.75, nz(V((p.x * 1.1, 0, p.z * 0.07)), 1.0, seed + 11))
        c = mix(c, (0.17, 0.18, 0.17), streak * 0.55 * smooth01(H, H * 0.4, p.z))      # märät valumajuovat
        c = mix(c, LICHEN, smooth01(0.45, 0.7, nz(p, 1.1, seed + 4)) * 0.55 * smooth01(1.0, 3.0, p.z))
        _, cr = pil.at(p.x, p.z)
        c = mix(c, (0.1, 0.1, 0.095), cr * 0.75)
        damp = smooth01(3.0, 0.0, p.z) * 0.8 + smooth01(H - 1.5, H, p.z) * 0.9
        c = mossify(c, p, n, damp)
        if p.z > H - 0.4:
            c = mix(c, (0.24, 0.26, 0.12), smooth01(H - 0.4, H + 0.1, p.z) * 0.8)        # harjan kangas
        if lippa:
            ovx = smooth01(8.0, 4.5, abs(p.x))
            under = smooth01(-0.2, -0.8, n.z) * ovx                 # katto kuiva ja punertava
            c = mix(c, (0.58, 0.5, 0.44), under * 0.4)
            depth = smooth01(0.0, 4.5, p.y) * smooth01(7.0, 3.0, p.z) * ovx   # syvällä suojassa varjoisampaa
            c = (c[0] * (1 - 0.5 * depth), c[1] * (1 - 0.5 * depth), c[2] * (1 - 0.5 * depth))
        return c

    b.grid(P, "rock", colr, 2.2)
    ob = b.done(col, sharp=55)
    return ob, meta


# ---------- lohkareet ----------
def boulder_pts(rng, sx, sy, sz, nu, nv, cuts, e=0.75):
    planes = []
    for _ in range(cuts):
        a = rng.uniform(0, math.tau)
        el = rng.uniform(-0.35, 0.9) if rng.random() < 0.75 else rng.uniform(0.9, 1.4)
        nrm = V((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))).normalized()
        ext = math.sqrt((nrm.x * sx) ** 2 + (nrm.y * sy) ** 2 + (nrm.z * sz) ** 2)    # muodon ulottuma normaalin suuntaan
        planes.append((nrm, ext * rng.uniform(0.74, 0.94)))
    lean = V((rng.uniform(-0.25, 0.25) * sx, rng.uniform(-0.2, 0.2) * sy, 0))      # laki ei ole keskellä
    taper = rng.uniform(0.0, 0.22)
    sd = rng.uniform(0, 100)
    sg = lambda w, ee: math.copysign(abs(w) ** ee, w)
    rows = []
    for j in range(1, nv):
        th = -math.pi / 2 + math.pi * j / nv
        row = []
        for i in range(nu):
            a = math.tau * i / nu
            d = V((sg(math.cos(a), e) * sg(math.cos(th), e), sg(math.sin(a), e) * sg(math.cos(th), e), sg(math.sin(th), e)))
            r = 1 + 0.16 * nz(d, 0.8, sd) + 0.07 * nz(d, 1.9, sd + 1) + 0.025 * nz(d, 5.0, sd + 3)
            p = V((d.x * sx * r, d.y * sy * r, d.z * sz * r))
            k = max(0.0, d.z)
            p = V((p.x * (1 - taper * k), p.y * (1 - taper * k), p.z)) + lean * k * k
            for nrm, dk in planes:
                t = p.dot(nrm) - dk
                if t > 0:
                    p -= nrm * t
            p.z = max(p.z, -sz * 0.6)
            row.append(p)
        rows.append(row)
    return rows


def add_boulder(b, c, R, sx, sy, sz, nu, nv, cuts, color, tile=1.1, e=0.75):
    rows = boulder_pts(b.rng, sx, sy, sz, nu, nv, cuts, e)
    rows = [[c + R @ p for p in row] for row in rows]
    B = b.grid(rows, "rock", color, tile, close_u=True)
    bot = c + R @ V((0, 0, -sz * 0.6))
    top = sum(rows[-1], V()) / len(rows[-1]) + R @ V((0, 0, sz * 0.03))
    b.fan(B[0], bot, "rock", color, tile, flip=True)
    b.fan(B[-1], top, "rock", color, tile)


BOULDERS = [
    # nimi, siemen, puoliakselit (x, y, z), leikkaustasot, kallistus (rad)
    ("lohkare_a", 51, (1.2, 0.95, 0.85), 6, 0.0),
    ("lohkare_b", 52, (2.1, 1.55, 1.45), 7, 0.06),
    ("lohkare_c", 53, (3.2, 2.3, 2.15), 8, -0.05),
    ("lohkare_d", 54, (1.8, 0.65, 1.3), 5, 0.42),
]


def build_boulder(col, name, seed, ax, cuts, tilt):
    b = RK(name, seed)
    sx, sy, sz = ax
    cz = sz * 0.6 - sz * 0.16                                      # noin 8 % korkeudesta maan alle

    top = cz + sz

    def colr(p, n):
        c = rock_tone(p, 0.1)
        c = mix(c, LICHEN, smooth01(0.4, 0.65, nz(p, 1.3, seed)) * 0.6)
        c = mix(c, (0.2, 0.2, 0.19), smooth01(0.35, 0.7, nz(V((p.x * 1.5, p.y * 1.5, p.z * 0.25)), 1.0, seed + 7)) * 0.4)
        # sammal: laella ja pohjoisen puoleisella kyljellä, raja korkeuden ja kohinan mukaan (ei tahkon kulman)
        h = (p.z - (top - sz * (0.75 + 0.45 * nz(p, 0.9, seed + 2)))) / (sz * 0.5)
        m = smooth01(0.0, 1.0, h) * (0.55 + 0.45 * smooth01(-0.2, 0.5, n.z))
        m = max(m, smooth01(0.7, 0.0, p.z) * smooth01(-0.1, 0.4, nz(p, 1.4, seed + 6)) * 0.7)
        mc = mix(MOSS_B, MOSS_A, smooth01(-0.3, 0.4, nz(p, 1.6, 5.0)))
        c = mix(c, mc, min(0.92, m))
        return mix(c, (0.16, 0.15, 0.12), smooth01(0.15, -0.1, p.z) * 0.6)
    R = Matrix.Rotation(tilt, 3, 'X')
    add_boulder(b, V((0, 0, cz)), R, sx, sy, sz, 30, 18, cuts, colr)
    return b.done(col, sharp=50)


# ---------- louhikko ----------
def build_louhikko(col, name="louhikko_a", seed=61, L=12.0, D=5.0, Hb=2.2):
    b = RK(name, seed)
    rng = b.rng

    def surf_h(x, y):
        t = smooth01(-D, 0.0, y)                                    # 0 edessä, 1 seinän vieressä
        end = smooth01(L / 2, L / 2 - 2.5, abs(x))
        return Hb * t ** 1.3 * end + 0.25 * nz(V((x * 0.4, y * 0.4, 0)), 1.0, seed) * t * end - 0.15 * (1 - end)

    def soil(p, n):
        c = mix((0.17, 0.14, 0.1), MOSS_B, smooth01(-0.2, 0.4, nz(p, 0.9, seed + 3)))
        return mix(c, MOSS_A, smooth01(0.3, 0.7, nz(p, 2.0, seed + 5)) * 0.6)
    nx, ny = 26, 11
    P = []
    for j in range(ny + 1):
        y = -D - 0.4 + (D + 0.9) * j / ny
        P.append([V((-L / 2 - 0.5 + (L + 1) * i / nx, y, surf_h(-L / 2 - 0.5 + (L + 1) * i / nx, y) - 0.12)) for i in range(nx + 1)])
    # rivit y:n ja sarakkeet x:n mukaan: normaali x × y osoittaa ylös
    b.grid(P, "moss", soil, 1.6)
    placed = []
    for _ in range(520):
        x = rng.uniform(-L / 2 + 0.6, L / 2 - 0.6)
        y = -D * (1 - math.sqrt(rng.random())) * 0.95
        h = surf_h(x, y)
        back = smooth01(-D, 0.0, y)
        s = rng.uniform(0.22, 0.5) + (rng.uniform(0.2, 0.6) if rng.random() < 0.35 * back + 0.08 else 0.0)
        if any(math.hypot(x - q[0], y - q[1]) < 0.62 * (s + q[2]) for q in placed):
            continue
        placed.append((x, y, s))
        R = (Matrix.Rotation(rng.uniform(0, math.tau), 3, 'Z') @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 3, 'X')
             @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 3, 'Y'))
        mossy = rng.uniform(0.3, 1.0)
        sd = rng.uniform(0, 50)

        def colr(p, n, mossy=mossy, sd=sd):
            c = rock_tone(p, 0.05)
            c = mix(c, LICHEN, smooth01(0.45, 0.7, nz(p, 2.5, sd)) * 0.5)
            return mossify(c, p, n, mossy * 0.7)
        sx, sy, sz = s * rng.uniform(0.9, 1.4), s * rng.uniform(0.7, 1.1), s * rng.uniform(0.55, 0.85)
        add_boulder(b, V((x, y, h + sz * rng.uniform(-0.15, 0.2))), R, sx, sy, sz, 9, 6, 4, colr, tile=0.9, e=0.45)
    ob = b.done(col, sharp=40)
    return ob, len(placed)


# ---------- aarniokuuset ----------
def build_spruces(col):
    ns = {"__name__": "trees_ns"}
    exec(open(os.path.join(_HERE, "trees.py"), encoding="utf-8").read(), ns)
    with open(os.path.join(ns["ROOT"], "cards", "atlas.json")) as f:
        ns["ATLAS"] = json.load(f)
    for nm in ("spruce_bark_diff", "spruce_bark_nor", "pine_bark_diff", "pine_bark_nor", "pine_bark_warm_diff", "foliage_atlas"):
        im = bpy.data.images.get(nm)
        if im:
            bpy.data.images.remove(im)
    ns["MATS"] = ns["make_materials"]()
    Bd, spine, at_height, trunk_radii = ns["Builder"], ns["spine"], ns["at_height"], ns["trunk_radii"]
    A = ns["ATLAS"]
    obs = []
    for name, seed, height, r0, spread in (("aarniokuusi_a", 71, 27.0, 0.44, 4.6), ("aarniokuusi_b", 72, 22.0, 0.36, 4.0)):
        b = Bd(name, seed, ["spruce", "foliage"])
        rng = b.rng
        pts = spine(rng, height - 0.6, lean=0.012, wobble=0.01, step=1.0)
        b.tube(pts, trunk_radii(pts, r0, height, 1.0, 0.7), 10, "spruce", vtile=1.6, urep=1.0, color=(0.5, 0.46, 0.42))
        # kuivat alaoksat rungon tyvellä
        z = 0.5
        while z < 3.2:
            ang = rng.uniform(0, math.tau)
            base = at_height(pts, z)
            d = V((math.cos(ang), math.sin(ang), rng.uniform(-0.35, 0.05))).normalized()
            Lb = rng.uniform(0.5, 1.6)
            b.tube([base, base + d * Lb * 0.5, base + d * Lb], [0.035, 0.022, 0.006], 4, "spruce", vtile=0.4, color=(0.62, 0.6, 0.58))
            z += rng.uniform(0.15, 0.45)
        first = 1.4
        z = first
        while z < height - 0.9:
            t = (z - first) / (height - first)
            Lz = spread * (1 - t) ** 0.8 + 0.4
            n = 8 if t < 0.7 else 6
            a0 = rng.uniform(0, 6.28)
            c = at_height(pts, z)
            for i in range(n):
                ang = a0 + i * 6.283 / n + rng.uniform(-0.3, 0.3)
                Li = Lz * rng.uniform(0.8, 1.12)
                droop = (0.8 - 0.6 * t) * rng.uniform(0.8, 1.2)
                droop = min(droop, max(0.08, (z - 0.5) / (Li * 0.5)))        # kärki ei painu maahan
                out = V((math.cos(ang), math.sin(ang), 0))
                d = (out - UP * droop * 0.45).normalized()
                bend = (lambda Li, droop: (lambda s: V((0, 0, -droop * Li * 0.5 * s + 0.42 * droop * Li * s * s))))(Li, droop)
                cell = A["fir_side"]["uv"] if rng.random() < 0.7 else A["fir_side2"]["uv"]
                tint = rng.uniform(0.62, 0.92) * (0.78 + 0.22 * t)                 # tummempi kuin metsän kuusi
                origin = c + out * 0.25 + V((0, 0, rng.uniform(-0.12, 0.12)))
                b.card(origin, d, UP, Li, Li * 0.8, cell, segs=3, bend=bend, tint=tint, shade_root=0.45)
                b.card(origin - UP * 0.12, d, d.cross(UP), Li * 0.95, Li * 0.66, cell, segs=3, bend=bend, tint=tint * 0.88, shade_root=0.45)
            z += (0.5 - 0.17 * t) * rng.uniform(0.85, 1.15) * (height / 16) ** 0.25
        top = at_height(pts, height - 1.5)
        b.cross(top, UP, V((1, 0, 0)), 1.9, 1.2, A["fir_side"]["uv"], segs=2, tint=0.8, shade_root=0.7)
        obs.append(b.finish(col))
    return obs


# ---------- kokonaisuus ----------
def game_collection():
    col = bpy.data.collections.get("GAME")
    if not col:
        col = bpy.data.collections.new("GAME")
        bpy.context.scene.collection.children.link(col)
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    return col


def build_rotko(export=True):
    col = game_collection()
    make_rotko_materials()
    obs, info = [], {}
    for name, prm in WALLS.items():
        ob, meta = build_wall(col, name, prm)
        obs.append(ob)
        info[name] = meta
    ob, meta = build_wall(col, "rotko_lippa", dict(seed=41, H=13.0, pw=(3.0, 6.0), seg=(1.0, 2.4), amp=0.22, crack=0.3, lean=0.03, warm=0.6), lippa=True)
    obs.append(ob)
    info["rotko_lippa"] = meta
    for name, seed, ax, cuts, tilt in BOULDERS:
        obs.append(build_boulder(col, name, seed, ax, cuts, tilt))
    ob, n = build_louhikko(col)
    obs.append(ob)
    info["louhikko_a"] = {"stones": n}
    rock_mats = dict(MATS)
    obs += build_spruces(col)
    MATS.update(rock_mats)
    bpy.context.view_layer.update()
    out = {o.name: {"tris": sum(len(p.vertices) - 2 for p in o.data.polygons), "dim": [round(d, 2) for d in o.dimensions],
                    "min": [round(min((o.matrix_world @ V(c))[k] for c in o.bound_box), 2) for k in range(3)]} for o in obs}
    out["meta"] = info
    if export:
        out["glb_mb"] = export_rotko()
    return out


def export_rotko():
    col = bpy.data.collections["GAME"]
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    objs = list(col.objects)
    locs = {o.name: (o.location.copy(), o.rotation_euler.copy()) for o in objs}
    for o in objs:
        o.location = (0, 0, 0)
        o.rotation_euler = (0, 0, 0)
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    path = os.path.join(OUT, "rotko.glb")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_image_format='WEBP', export_image_quality=82,
        export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
        export_apply=True, export_animations=False, export_yup=True,
        export_cameras=False, export_lights=False,
    )
    for o in objs:
        o.location, o.rotation_euler = locs[o.name]
    return round(os.path.getsize(path) / 1e6, 2)


# ---------- esikatselu ----------
def place(src, name, loc, rotz=0.0, scale=1.0):
    ob = bpy.data.objects.new(name, src.data)
    ob.location = loc
    ob.rotation_euler = (0, 0, rotz)
    ob.scale = (scale, scale, scale)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def preview_scene(prefix):
    """Koottu rotko: pohja 10-16 m leveä kulkee +Y:hen, seinät molemmin puolin, lippa oikealla."""
    sc = bpy.context.scene
    G = {o.name: o for o in bpy.data.collections["GAME"].objects}
    for o in G.values():
        o.hide_render = True
    gm = bpy.data.materials.new("pv_floor")
    gm.diffuse_color = (0.13, 0.15, 0.07, 1)
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.05, 0.065, 0.025, 1)
    gm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    wm = bpy.data.materials.new("pv_water")
    wm.use_nodes = True
    wm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.02, 0.025, 0.02, 1)
    wm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.05

    def plane(name, pts, mat):
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p) for p in pts])
        bm.to_mesh(me)
        me.materials.append(mat)
        sc.collection.objects.link(bpy.data.objects.new(name, me))
    plane("pv_floor", ((-30, -60, 0), (30, -60, 0), (30, 90, 0), (-30, 90, 0)), gm)
    # puro: kapea tumma vesinauha pohjan keskellä
    bm = bmesh.new()
    prev = None
    for k in range(60):
        y = -50 + k * 2.3
        x = 1.2 * math.sin(y * 0.11) + 0.6 * math.sin(y * 0.31)
        a, c = bm.verts.new((x - 0.7, y, 0.03)), bm.verts.new((x + 0.7, y, 0.03))
        if prev:
            bm.faces.new([prev[0], prev[1], c, a])
        prev = (a, c)
    me = bpy.data.meshes.new("pv_stream")
    bm.to_mesh(me)
    me.materials.append(wm)
    sc.collection.objects.link(bpy.data.objects.new("pv_stream", me))
    # seinät: vasen x = -7 (kasvot +X), oikea x = +7 (kasvot -X)
    left = ["rotko_seina_c", "rotko_seina_a", "rotko_seina_b", "rotko_seina_a", "rotko_seina_b", "rotko_seina_a", "rotko_seina_c"]
    right = ["rotko_seina_c", "rotko_seina_b", "rotko_seina_a", "rotko_lippa", "rotko_seina_a", "rotko_seina_b", "rotko_seina_c"]
    for k, nm in enumerate(left):
        place(G[nm], "pv_L%d" % k, (-7.0 - 0.4 * math.sin(k * 1.7), -40 + k * 15.2, 0), math.radians(90) + 0.04 * math.sin(k * 2.3))
    for k, nm in enumerate(right):
        xoff = 1.5 if nm == "rotko_lippa" else 0.0
        place(G[nm], "pv_R%d" % k, (7.0 + xoff + 0.4 * math.sin(k * 1.3), -40 + k * 15.2, 0), math.radians(-90) + 0.04 * math.sin(k * 1.9))
    # tasangot harjoilla
    tm = bpy.data.materials.new("pv_top")
    tm.use_nodes = True
    tm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.04, 0.05, 0.02, 1)
    plane("pv_topL", ((-60, -60, 10.8), (-10.5, -60, 10.8), (-10.5, 90, 10.8), (-60, 90, 10.8)), tm)
    plane("pv_topR", ((10.5, -60, 10.8), (60, -60, 10.8), (60, 90, 10.8), (10.5, 90, 10.8)), tm)
    # louhikot seinien juurella, lohkareet ja kuuset
    place(G["louhikko_a"], "pv_lou1", (-6.6, -10.0, 0), math.radians(90))
    place(G["louhikko_a"], "pv_lou2", (6.8, 18.0, 0), math.radians(-90))
    place(G["louhikko_a"], "pv_lou3", (-6.8, 30.0, 0), math.radians(90))
    for nm, loc, rz in (("lohkare_c", (-2.6, 8.0, 0), 0.4), ("lohkare_b", (3.6, -16.0, 0), 1.1), ("lohkare_a", (-3.0, -22.0, 0), 2.0),
                        ("lohkare_d", (4.4, 0.5, 0), 0.3), ("lohkare_a", (2.6, 38.0, 0), 0.9), ("lohkare_b", (-3.8, 47.0, 0), 2.6)):
        place(G[nm], "pv_" + nm, loc, rz)
    rng = random.Random(4)
    for k, (x, y) in enumerate(((-4.4, -30), (4.6, -6), (-4.8, 18), (5.0, 50), (-5.0, 60), (3.5, -44))):
        place(G["aarniokuusi_a" if k % 2 == 0 else "aarniokuusi_b"], "pv_k%d" % k, (x, y, 0), rng.uniform(0, 6))
    for k in range(70):
        side = -1 if k % 2 == 0 else 1
        x = side * rng.uniform(11.5, 40)
        y = rng.uniform(-60, 90)
        place(G["aarniokuusi_a" if k % 3 == 0 else "aarniokuusi_b"], "pv_t%d" % k, (x, y, 10.8), rng.uniform(0, 6), rng.uniform(0.75, 1.0))
    sun = bpy.data.objects.new("pv_sun", bpy.data.lights.new("pv_sun", 'SUN'))
    sun.data.energy = 3.2
    sun.data.angle = math.radians(3)
    sun.rotation_euler = (math.radians(40), math.radians(12), math.radians(150))
    sc.collection.objects.link(sun)
    wd = bpy.data.worlds.new("pv_world")
    wd.use_nodes = True
    nt = wd.node_tree
    tc, sep, ramp = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeSeparateXYZ"), nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], ramp.inputs[0])
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.0, (0.09, 0.085, 0.06, 1)    # maa (kuten pelin hemi)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.25, (0.72, 0.78, 0.84, 1)
    nt.links.new(ramp.outputs["Color"], nt.nodes["Background"].inputs[0])
    nt.nodes["Background"].inputs[1].default_value = 1.1
    sc.world = wd
    try:
        sc.eevee.use_raytracing = True
        sc.eevee.use_shadows = True
    except AttributeError:
        pass
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    sc.view_settings.view_transform = 'AgX'
    lip_y = -40 + 3 * 15.2
    shots = [
        ("a", (0.5, 0.0, 4.5), (-0.5, -36.0, 2.4), 28),              # rotkon pohjalta eteenpäin
        ("b", (10.0, lip_y, 3.0), (-3.5, lip_y - 12.0, 2.4), 30),     # lippa ja karhun pesä vinosti
        ("c", (2.0, lip_y - 3.0, 2.2), (11.6, lip_y + 2.5, 0.9), 22),   # lipan alta ulos
        ("d", (-7.0, -4.0, 9.0), (2.0, -9.0, 1.8), 30),              # pilariseinä läheltä, louhikko
        ("e", (-2.6, 8.0, 1.6), (1.6, 1.5, 1.7), 34),                # iso lohkare
        ("f", (0.0, 20.0, 8.0), (0.0, -58.0, 22.0), 26),             # yleiskuva ylhäältä
    ]
    for name, tgt, pos, lens in shots:
        cam.location = V(pos)
        cam.rotation_euler = (V(tgt) - V(pos)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.render.filepath = prefix + "_" + name + ".png"
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    try:
        res = build_rotko(export=os.environ.get("KALEVALA_NO_EXPORT") is None)
        print("RESULT_JSON " + json.dumps(res))
        pv = os.environ.get("KALEVALA_PREVIEW")
        if pv:
            preview_scene(pv)
    except Exception:
        import traceback
        traceback.print_exc()

"""Metsäjänis (Lepus timidus, kesäturkki) proseduraalisena low poly -mallina.

Rakenne seuraa villisian skriptiä (boar.py): runko ja pää yhtenä loftina soikeista
poikkileikkausrenkaista, erilliset kapenevat jalat (isot takakäpälät, ohuet
etujalat), kahden luun korvalevyt koveralla sisäpuolella, isot sivusilmät
kiiltopisteineen, pyöreä valkoinen häntätupsu ja muutama matala karvatupsu
(posket, rinta, häntä). Kaikki yhdistetään yhdeksi verkoksi, jolla on yksi
materiaali: pohjaväri = turkkitekstuuri (numpylla laskettu agouti-karvaviiru,
512², JPEG GLB:n sisällä) x verteksiväri (alueet: valkea vatsa, leuka ja häntä,
tummat korvankärjet, vaaleat silmänympärykset, punaruskeampi niska ja rinta).
Ei alfaa.

Aja taustalla:

    blender --background --factory-startup --python assets-src/blender/hare.py

Tulokset:
- assets/animals/janis.glb: juurisolmu `janis` (armature), lapsena skinnattu verkko
  `janis_mesh`. Ei kameraa, valoa eikä maata.
- assets-src/hare.blend: lähdetiedosto (gitignore)
- KALEVALA_PREVIEW-kansioon tarkistuskuvat (frames/ = filminauhojen ruudut) ja
  report.json. Tarkistus lukee juuri viedyn GLB:n uudelleen tyhjään tiedostoon,
  mittaa sen ja renderöi kuvat siitä.

Akselit ja mitat (metrejä): Blenderissä Z ylös ja kuono suuntaan -Y. glTF-vienti
(Y ylös) kääntää kuonon pelissä suuntaan +Z. Origo on maassa jalkojen välissä;
käpälien pohjat ovat z = 0 lepoasennossa (kyyhötys, idlen ruutu 0). Kuono-peppu
noin 0,56 m (hännän kanssa 0,60 m), korkeus korvineen 0,41 m, leveys 0,20 m,
vartalon keskikorkeus noin 0,20 m (y = 0: vatsa 0,125, selkä 0,271). Kolmioita 3 324.
Raajat ovat pyöreitä kapenevia putkia jatkuvalla kehyksellä (ei kiertymää nivelissä), UV
pituussuunnassa samalla tekstuuritiheydellä kuin runko (UV_M). chest-luu on irti spinestä,
jotta selkä voi venyä laukan ojentuneessa vaiheessa (luun siirto, RUN_BODY stretch).

Luut (29, kaikki deform): root, hips, spine, chest, neck, head, jaw, nose,
ear1_L/R, ear2_L/R, tail, etujalat scapula/upperarm/forearm/frontfoot _L/_R,
takajalat thigh/shin/hindfoot/hindtoe _L/_R. Painot lasketaan skriptissä
(korkeintaan 4 vaikuttajaa, normalisoitu).

Leikkeet (30 fps, paikallaan, ei juurisiirtymää eteen; jokaisen luun jokainen
kanava avaimitettu joka ruutuun; silmukoissa ensimmäinen ja viimeinen ruutu samat):
- idle       2,4 s silmukka: kyyhöttää, hengitys, nenän nyhjäys, korvien käännöt.
- graze      2,0 s silmukka: pää maassa, leuka jauhaa, korvat välillä ylös.
- alert      1,5 s: nousee valppaaksi; viimeinen ruutu pidettävä (clampWhenFinished).
- alert_loop 2,0 s silmukka: valppaana pysyminen (alkaa alertin loppuasennosta).
- hop        0,4 s silmukka: hidas loikka, askel 0,64 m / kierros -> käpälät eivät liu'u
             nopeudella HOP_SPEED = 1,6 m/s (pelin 2,4 m/s: timeScale 1,5).
- run        0,3 s silmukka: pakolaukka, askel 2,0 m / kierros -> RUN_SPEED = 6,67 m/s
             (pelin 6,8 m/s: timeScale 1,02). Korvat pystyssä ~45° taakse.
- hit        0,3 s: säpsähdys, palaa idlen asentoon.
- death      1,1 s: kaatuu vasemmalle kyljelleen, potkaisee, lepää (pidä viimeinen).

Ympäristömuuttujat: KALEVALA_ASSETS_OUT (vientikansio, oletus <repo>/assets; tiedosto
menee sen alikansioon animals/), KALEVALA_PREVIEW (kansio tarkistuskuville; jos
puuttuu, kuvia ei tehdä), KALEVALA_BLEND (lähdetiedoston polku).
"""
import bpy, bmesh, math, os, json, struct, random
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler, noise

_HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.path.join(os.getcwd(), "assets-src", "blender")
ROOT = os.path.dirname(os.path.dirname(_HERE))
OUT = os.path.join(os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(ROOT, "assets")), "animals")
BLEND = os.environ.get("KALEVALA_BLEND", os.path.join(ROOT, "assets-src", "hare.blend"))
PREVIEW = os.environ.get("KALEVALA_PREVIEW")
NAME = "janis"
FPS = 30
TEX = 512

# --- Värit (sRGB; verteksiväri kerrotaan turkkitekstuurilla, jonka keskiarvo ~0,8) ---
COLORS = dict(back="#6c5a48", flank="#93816c", rufous="#a5805c", rump="#94785e", face="#9c7c5e",
              white="#f6f3ec", throat="#cfc6ba", ear="#8e7d6a", eartip="#1d1916", sole="#c4bdb2", earin="#cdb7a4",
              earrim="#e2d8cb", ring="#dccbb3", foot="#cdbda8", nose="#7d5f53", lip="#3a2d27",
              eye="#0c0908", glint="#ffffff")

# --- Rungon ja pään profiili --------------------------------------------------
# Renkaat takaa (+Y, peppu) eteen (-Y, nenä): y, yläreuna z, alareuna z, puolileveys,
# muotoeksponentti (2 ellipsi), selkäharjanne, leveimmän kohdan korkeus (0..1)
RINGS = [
    ( 0.276, 0.215, 0.160, 0.018, 2.0, 0.0, 0.50),   # peppu, hännän tyvi
    ( 0.268, 0.258, 0.110, 0.056, 2.0, 0.0, 0.45),
    ( 0.250, 0.283, 0.070, 0.078, 2.1, 0.0, 0.42),
    ( 0.215, 0.298, 0.050, 0.088, 2.2, 0.0, 0.42),   # takareidet (kyyhöttäessä lähellä maata)
    ( 0.170, 0.302, 0.056, 0.088, 2.2, 0.0, 0.45),   # lantio, selän korkein kohta
    ( 0.115, 0.296, 0.096, 0.081, 2.2, 0.0, 0.50),
    ( 0.055, 0.284, 0.126, 0.074, 2.2, 0.0, 0.52),   # vatsa
    (-0.005, 0.271, 0.125, 0.069, 2.2, 0.0, 0.52),
    (-0.060, 0.260, 0.114, 0.065, 2.2, 0.0, 0.50),   # kylkiluut
    (-0.105, 0.256, 0.108, 0.060, 2.1, 0.0, 0.50),   # hartiat
    (-0.138, 0.262, 0.112, 0.054, 2.0, 0.0, 0.52),   # rinta
    (-0.160, 0.280, 0.128, 0.050, 2.0, 0.0, 0.55),   # kaula, kurkku
    (-0.176, 0.300, 0.172, 0.050, 2.0, 0.0, 0.55),   # takaraivo, korvat, leukakulma
    (-0.193, 0.316, 0.196, 0.050, 2.0, 0.0, 0.50),   # posket
    (-0.212, 0.321, 0.207, 0.047, 2.0, 0.0, 0.50),   # silmät
    (-0.231, 0.314, 0.212, 0.041, 2.0, 0.0, 0.48),
    (-0.248, 0.301, 0.215, 0.033, 2.0, 0.0, 0.48),
    (-0.262, 0.288, 0.216, 0.028, 2.0, 0.0, 0.50),   # kuono (tylppä)
    (-0.272, 0.277, 0.217, 0.024, 2.3, 0.0, 0.52),
    (-0.279, 0.265, 0.219, 0.019, 2.4, 0.0, 0.55),
    (-0.283, 0.255, 0.222, 0.013, 2.4, 0.0, 0.58),   # nenä
]
RING_SUB = 2
SEGS = 24
LSEG = 8

# --- Jalat (y, z); x vakio per jalka ----------------------------------------
FRONT_X, HIND_X = 0.032, 0.062
FRONT = [(-0.070, 0.245), (-0.112, 0.172), (-0.078, 0.118), (-0.122, 0.010), (-0.170, 0.0)]
#        lapaluun yläpää   olkanivel       kyynärpää       ranne (pohja)    varpaiden kärki
HIND = [(0.150, 0.172), (0.058, 0.098), (0.208, 0.004), (0.080, 0.0), (0.024, 0.0)]
#        lonkka          polvi           kantapää (pohja) päkiä         varpaiden kärki
# Putken renkaat: (väli, t välin sisällä, puolileveys x, puolisyvyys, nosto) – nosto 1 =
# renkaan alareuna luulinjalla (käpälän pohja), 0 = luulinja keskellä
FRONT_TUBE = [(1, -0.10, 0.022, 0.027, 0.0), (1, 0.45, 0.020, 0.023, 0.0),
              (2, 0.0, 0.018, 0.020, 0.0), (2, 0.35, 0.015, 0.017, 0.0), (2, 0.70, 0.013, 0.014, 0.3),
              (3, 0.0, 0.013, 0.013, 1.0), (3, 0.45, 0.015, 0.011, 1.0), (3, 0.80, 0.013, 0.008, 1.0)]
HIND_TUBE = [(0, -0.20, 0.038, 0.048, 0.0), (0, 0.15, 0.045, 0.056, 0.0), (0, 0.50, 0.040, 0.048, 0.0),
             (0, 0.82, 0.031, 0.036, 0.0), (1, 0.0, 0.026, 0.029, 0.0), (1, 0.35, 0.021, 0.023, 0.0),
             (1, 0.70, 0.017, 0.018, 0.2), (1, 0.92, 0.016, 0.017, 0.6),
             (2, 0.0, 0.019, 0.019, 1.0), (2, 0.30, 0.023, 0.019, 1.0), (2, 0.65, 0.025, 0.018, 1.0),
             (3, 0.0, 0.026, 0.016, 1.0), (3, 0.45, 0.025, 0.013, 1.0), (3, 0.80, 0.020, 0.010, 1.0)]

# --- Pää ---------------------------------------------------------------------
EAR_Y, EAR_A = -0.184, 0.40          # korvan tyvi: renkaan y ja kulma (0 = päälaki)
EAR_LEN = 0.130
EAR_DIR = (0.26, 0.40, 1.0)          # vasen korva (x peilataan): ulos, taakse, ylös
EAR_SPLIT = 0.45                      # ear1/ear2-raja osuutena pituudesta
EYE_Y, EYE_A, EYE_R = -0.214, 1.10, 0.011
TAIL_C, TAIL_R = Vector((0.0, 0.287, 0.218)), (0.029, 0.031, 0.028)

# --- Liikkeet ----------------------------------------------------------------
HOP_N, HOP_STRIDE = 12, 0.64          # 0,4 s, askelpituus (m / kierros)
RUN_N, RUN_STRIDE = 9, 2.0            # 0,3 s
HOP_SPEED = HOP_STRIDE / (HOP_N / FPS)
RUN_SPEED = RUN_STRIDE / (RUN_N / FPS)
KS = 1.8                              # lapaluun kierto rad / m etukäpälän siirtymästä


# =============================================================================
# Apufunktiot
# =============================================================================
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


C = {k: lin(v) for k, v in COLORS.items()}


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def ss(a, b, x):
    t = 0.0 if b == a else min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def pulse(t, a, b):
    if t <= a or t >= b:
        return 0.0
    return math.sin(math.pi * (t - a) / (b - a)) ** 2


def S(k, t, ph=0.0):
    return math.sin(2 * math.pi * k * t + ph)


def gauss(x, c, w):
    return math.exp(-((x - c) / w) ** 2)


def cr(p0, p1, p2, p3, t):
    t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def ring_at_u(u):
    n = len(RINGS)
    i = min(max(int(math.floor(u)), 0), n - 2)
    t = u - i
    rows = [RINGS[max(0, min(n - 1, k))] for k in (i - 1, i, i + 1, i + 2)]
    return tuple(cr(rows[0][j], rows[1][j], rows[2][j], rows[3][j], t) for j in range(7))


def ring_at_y(y):
    y = max(min(y, RINGS[0][0]), RINGS[-1][0])
    lo, hi = 0.0, len(RINGS) - 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if ring_at_u(mid)[0] > y:
            lo = mid
        else:
            hi = mid
    return ring_at_u((lo + hi) / 2)


def sect(r, a):
    y, top, bot, hw, n, ridge, wz = r
    zw = bot + (top - bot) * wz
    s, c = math.sin(a), math.cos(a)
    e = 2.0 / n
    x = hw * math.copysign(abs(s) ** e, s)
    h = (top - zw) if c > 0 else (zw - bot)
    z = zw + h * math.copysign(abs(c) ** e, c)
    return Vector((x, y, z))


def surf(y, a):
    return sect(ring_at_y(y), a)


def surf_normal(y, a):
    p = surf(y, a)
    da = surf(y, a + 0.01) - surf(y, a - 0.01)
    dy = surf(y + 0.003, a) - surf(y - 0.003, a)
    n = da.cross(dy).normalized()
    r = ring_at_y(y)
    ctr = Vector((0, y, (r[1] + r[2]) / 2))
    if n.dot(p - ctr) < 0:
        n = -n
    return p, n


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


def p3(x, yz):
    return Vector((x, yz[0], yz[1]))


# =============================================================================
# Painot
# =============================================================================
# Nivelrajat: (y0, z0, kallistus dy/dz, puolileveys)
JOINT_PLANES = [(0.060, 0.21, 0.0, 0.06), (-0.045, 0.21, 0.0, 0.06),
                (-0.138, 0.21, 0.40, 0.030), (-0.174, 0.26, 0.55, 0.018)]


def spine_weights(p):
    fs = []
    for (y0, z0, k, h) in JOINT_PLANES:
        yb = y0 + k * (p.z - z0)
        fs.append(ss(-h, h, yb - p.y))
    w = {"hips": 1 - fs[0], "spine": fs[0] * (1 - fs[1]), "chest": fs[1] * (1 - fs[2]),
         "neck": fs[2] * (1 - fs[3]), "head": fs[3]}
    hd = w["head"]
    if hd > 0.0:
        r = ring_at_y(p.y)
        zm = r[2] + 0.36 * (r[1] - r[2])          # suun linja
        kj = ss(-0.200, -0.226, p.y) * (1 - ss(zm - 0.008, zm + 0.006, p.z))
        kn = ss(-0.258, -0.270, p.y) * ss(zm - 0.002, zm + 0.012, p.z)
        w["jaw"] = hd * kj
        w["nose"] = hd * kn
        w["head"] = hd * (1 - kj - kn)
    return w


def body_weights(p):
    w = spine_weights(p)
    legw = {}
    for s, sx in (("L", 1), ("R", -1)):
        if p.x * sx < 0.015:
            continue
        segs = [("scapula_" + s, p3(sx * FRONT_X, FRONT[0]), p3(sx * FRONT_X, FRONT[1]), 0.055, 0.30),
                ("upperarm_" + s, p3(sx * FRONT_X, FRONT[1]), p3(sx * FRONT_X, FRONT[2]), 0.045, 0.45),
                ("thigh_" + s, p3(sx * HIND_X, HIND[0]), p3(sx * HIND_X, HIND[1]), 0.075, 0.50)]
        for b, a, c, R, wmax in segs:
            d = seg_dist(p, a, c)
            if d < R:
                legw[b] = max(legw.get(b, 0.0), wmax * (1 - d / R) ** 1.5)
    dt = (p - Vector((0, 0.262, 0.215))).length
    if dt < 0.035:
        legw["tail"] = 0.35 * (1 - dt / 0.035)
    tot = sum(legw.values())
    if tot > 0.55:
        legw = {k: v * 0.55 / tot for k, v in legw.items()}
        tot = 0.55
    w = {k: v * (1 - tot) for k, v in w.items()}
    w.update(legw)
    return w


def norm_weights(w):
    items = sorted(((v, k) for k, v in w.items() if v > 1e-4), reverse=True)[:4]
    s = sum(v for v, _ in items)
    return {k: v / s for v, k in items}


# =============================================================================
# Verkon rakentaja
# =============================================================================
UV_WHITE = (0.5, 0.996)   # tekstuurin tasavalkoinen kaistale (silmät yms.)


class MB:
    def __init__(self):
        self.v, self.w, self.va, self.f, self.fz, self.fs, self.fuv = [], [], [], [], [], [], []

    def vert(self, co, w, attr=None):
        self.v.append(Vector(co))
        self.w.append(norm_weights(w))
        self.va.append(attr)
        return len(self.v) - 1

    def face(self, idx, zone, smooth=True, uv=None):
        self.f.append(tuple(idx))
        self.fz.append(zone)
        self.fs.append(smooth)
        self.fuv.append(uv if uv is not None else [UV_WHITE] * len(idx))


def spike(mb, base, apex, along, hl, hw, w, zone, uv=(0.3, 0.88)):
    ax = (apex - base).normalized()
    a1 = (along - ax * along.dot(ax)).normalized()
    a2 = ax.cross(a1).normalized()
    q = [mb.vert(base + a1 * sx * hl + a2 * sy * hw, w) for sx, sy in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    t = mb.vert(apex, w)
    u0 = [(uv[0], uv[1]), (uv[0] + 0.02, uv[1]), (uv[0] + 0.01, uv[1] + 0.06)]
    for i in range(4):
        mb.face((q[i], q[(i + 1) % 4], t), zone, False, u0)
    mb.face((q[3], q[2], q[1], q[0]), zone, False, [uv] * 4)


def ellipsoid(mb, c, r, w, zone, segs=8, rings=5, uvfn=None):
    def P(el, az):
        return c + Vector((r[0] * math.cos(el) * math.cos(az), r[1] * math.cos(el) * math.sin(az), r[2] * math.sin(el)))
    uvf = uvfn or (lambda el, az: UV_WHITE)
    top = mb.vert(P(math.pi / 2, 0), w)
    bot = mb.vert(P(-math.pi / 2, 0), w)
    rows, els = [], []
    for j in range(1, rings):
        el = math.pi / 2 - math.pi * j / rings
        els.append(el)
        rows.append([mb.vert(P(el, 2 * math.pi * k / segs), w) for k in range(segs)])
    azs = [2 * math.pi * k / segs for k in range(segs + 1)]
    for k in range(segs):
        k1 = (k + 1) % segs
        mb.face((top, rows[0][k], rows[0][k1]), zone, True,
                [uvf(math.pi / 2, azs[k]), uvf(els[0], azs[k]), uvf(els[0], azs[k + 1])])
        mb.face((bot, rows[-1][k1], rows[-1][k]), zone, True,
                [uvf(-math.pi / 2, azs[k]), uvf(els[-1], azs[k + 1]), uvf(els[-1], azs[k])])
    for j in range(len(rows) - 1):
        for k in range(segs):
            k1 = (k + 1) % segs
            mb.face((rows[j][k], rows[j + 1][k], rows[j + 1][k1], rows[j][k1]), zone, True,
                    [uvf(els[j], azs[k]), uvf(els[j + 1], azs[k]), uvf(els[j + 1], azs[k + 1]), uvf(els[j], azs[k + 1])])


# --- Osat --------------------------------------------------------------------
Y_REAR, Y_NOSE = RINGS[0][0], RINGS[-1][0]


def body_v(y):
    return 0.02 + 0.72 * (Y_REAR - y) / (Y_REAR - Y_NOSE)


def build_body(mb):
    n = len(RINGS)
    us = [k / RING_SUB for k in range((n - 1) * RING_SUB + 1)]
    rings, vs = [], []
    for u in us:
        r = ring_at_u(u)
        rings.append([mb.vert(p, body_weights(p), ("body",)) for p in (sect(r, 2 * math.pi * k / SEGS) for k in range(SEGS))])
        vs.append(body_v(r[0]))
    for j in range(len(rings) - 1):
        a, b = rings[j], rings[j + 1]
        for k in range(SEGS):
            k1 = (k + 1) % SEGS
            ua = k / SEGS + 0.5
            ub = ua + 1.0 / SEGS
            if ua >= 1.0 - 1e-6:
                ua -= 1.0
                ub -= 1.0
            mb.face((a[k], a[k1], b[k1], b[k]), "body", True, [(ua, vs[j]), (ub, vs[j]), (ub, vs[j + 1]), (ua, vs[j + 1])])
    # peppu
    r0 = ring_at_u(0)
    cp = Vector((0, r0[0] + 0.008, (r0[1] + r0[2]) / 2))
    c0 = mb.vert(cp, body_weights(cp), ("body",))
    for k in range(SEGS):
        mb.face((rings[0][(k + 1) % SEGS], rings[0][k], c0), "body", True, [(0.5, 0.012)] * 3)
    # nenänpää
    rl = ring_at_u(n - 1)
    ctr = Vector((0, rl[0] - 0.003, rl[2] + (rl[1] - rl[2]) * 0.60))
    cc = mb.vert(ctr, body_weights(ctr), ("body",))
    for k in range(SEGS):
        mb.face((rings[-1][k], cc, rings[-1][(k + 1) % SEGS]), "body", True, [(0.5, 0.75)] * 3)


UV_M = 0.55   # metriä per UV-yksikkö raajoissa ja korvissa (sama tiheys kuin rungossa)


def build_leg(mb, kind, side):
    sx = 1 if side == "L" else -1
    if kind == "front":
        pts, tube_def, x = FRONT, FRONT_TUBE, sx * FRONT_X
        bones = [b + "_" + side for b in ("scapula", "upperarm", "forearm", "frontfoot")]
        par = "chest"
    else:
        pts, tube_def, x = HIND, HIND_TUBE, sx * HIND_X
        bones = [b + "_" + side for b in ("thigh", "shin", "hindfoot", "hindtoe")]
        par = "hips"
    P = [Vector(p) for p in pts]
    LS = LSEG if kind == "front" else LSEG + 2
    off0 = 0.5 if LS % 4 else 0.0           # yksi kärki suoraan alas (pohja luulinjalla)
    rings, ctrs, tans, ws = [], [], [], []
    nr = len(tube_def)
    cum, prev, prev_n = 0.0, None, None
    for ri, (i, t, rx, ry, lift) in enumerate(tube_def):
        a, b = P[i], P[i + 1]
        c = a + (b - a) * t
        td = (b - a).normalized()
        if t == 0 and i > 0:
            td = ((a - P[i - 1]).normalized() + td).normalized()
        nrm = Vector((-td.y, td.x))
        up = nrm if nrm.y >= 0 else -nrm          # tason normaali ylöspäin (pohjan nosto)
        if prev_n is not None and nrm.dot(prev_n) < 0:
            nrm = -nrm                 # jatkuva kehys: renkaat eivät kierry nivelissä
        elif prev_n is None:
            nrm = up
        prev_n = nrm.copy()
        c = c + up * (ry * lift)
        if t <= 0 and i > 0:
            w = {bones[i - 1]: 0.5, bones[i]: 0.5}
        elif t < 0 and i == 0:
            w = {bones[0]: 0.6, par: 0.4}
        else:
            w = {bones[i]: 1.0}
        if prev is not None:
            cum += (c - prev).length
        prev = c.copy()
        circ = math.pi * (rx + ry)
        ring = []
        for k in range(LS):
            an = math.pi + 2 * math.pi * (k + off0) / LS       # k = 0 sisäpuolella (sauma piiloon)
            o2 = nrm * (ry * math.sin(an))
            ring.append(mb.vert((x + sx * rx * math.cos(an), c.x + o2.x, c.y + o2.y), w,
                                ("leg", kind, ri / (nr - 1), -math.sin(an) * (1 if nrm.dot(up) > 0 else -1))))
        rings.append((ring, 0.06 + cum / UV_M, circ / UV_M))
        ctrs.append(Vector((x, c.x, c.y)))
        tans.append(Vector((0, td.x, td.y)))
        ws.append(w)
    U0 = 0.20
    for j in range(len(rings) - 1):
        (ra, va, ca), (rb, vb, cb) = rings[j], rings[j + 1]
        for k in range(LS):
            k1 = k + 1
            f0, f1 = k / LS - 0.5, k1 / LS - 0.5
            mb.face((ra[k], ra[k1 % LS], rb[k1 % LS], rb[k]), "leg", True,
                    [(U0 + f0 * ca, va), (U0 + f1 * ca, va), (U0 + f1 * cb, vb), (U0 + f0 * cb, vb)])
    c0 = mb.vert(ctrs[0] - tans[0] * 0.02, ws[0], ("leg", kind, 0.0, 0.0))
    c1 = mb.vert(ctrs[-1] + tans[-1] * 0.012, ws[-1], ("leg", kind, 1.0, 0.0))
    vl = rings[-1][1]
    for k in range(LS):
        k1 = (k + 1) % LS
        mb.face((rings[0][0][k1], rings[0][0][k], c0), "leg", True, [(U0, 0.06)] * 3)
        mb.face((rings[-1][0][k], rings[-1][0][k1], c1), "leg", True, [(U0, vl + 0.01)] * 3)


EYE_POS = {}


def ear_frame(s):
    p, n = surf_normal(EAR_Y, s * EAR_A)
    base = p - n * 0.006
    d = Vector((s * EAR_DIR[0], EAR_DIR[1], EAR_DIR[2])).normalized()
    f0 = Vector((s * 0.55, -1.0, 0.25))
    f = (f0 - d * f0.dot(d)).normalized()       # koveran puolen suunta
    wax = d.cross(f).normalized()
    return base, d, f, wax


def ear_center(base, d, f, tt):
    return base + d * (EAR_LEN * tt) - f * (0.014 * tt * tt)


def build_ears(mb):
    TT = [0.0, 0.14, 0.30, EAR_SPLIT, 0.62, 0.78, 0.90]
    HW = [0.010, 0.017, 0.021, 0.022, 0.020, 0.015, 0.009]
    CD = [0.009, 0.009, 0.010, 0.010, 0.008, 0.006, 0.003]
    TH = 0.0022
    WS = [-1.0, -0.5, 0.0, 0.5, 1.0]
    for s in (1, -1):
        side = "L" if s > 0 else "R"
        e1, e2 = "ear1_" + side, "ear2_" + side
        base, d, f, wax = ear_frame(s)
        loops = []
        for j, tt in enumerate(TT):
            c = ear_center(base, d, f, tt)
            if tt <= 0.0:
                w = {"head": 0.45, e1: 0.55}
            elif tt < EAR_SPLIT - 1e-6:
                w = {e1: 1.0}
            elif abs(tt - EAR_SPLIT) < 1e-6:
                w = {e1: 0.5, e2: 0.5}
            else:
                w = {e2: 1.0}
            hw, cd = HW[j], CD[j]
            th = TH * (1.6 if tt < 0.2 else 1.0)
            loop = []
            for wv in WS:   # ulkopinta (selkä)
                bow = cd * (1 - wv * wv)
                loop.append(mb.vert(c + wax * (wv * hw) - f * (bow + th), w, ("ear", tt, wv, False)))
            for wv in reversed(WS):   # sisäpinta (kovera)
                bow = cd * (1 - wv * wv)
                loop.append(mb.vert(c + wax * (wv * hw * 0.93) - f * bow, w, ("ear", tt, wv, True)))
            loops.append((loop, tt))
        tip = mb.vert(ear_center(base, d, f, 1.0) - f * 0.002, {e2: 1.0}, ("ear", 1.0, 0.0, False))
        m = len(loops[0][0])

        def zone_of(k):
            return "ear_in" if 5 <= k < 9 else "ear_out"

        def uvk(k, tt):
            return (0.32 + (k / m - 0.5) * 0.10 / UV_M, 0.06 + tt * EAR_LEN / UV_M)
        for j in range(len(loops) - 1):
            (la, ta), (lb, tb) = loops[j], loops[j + 1]
            for k in range(m):
                k1 = (k + 1) % m
                mb.face((la[k], la[k1], lb[k1], lb[k]), zone_of(k), True,
                        [uvk(k, ta), uvk(k + 1, ta), uvk(k + 1, tb), uvk(k, tb)])
        lt, tlast = loops[-1]
        for k in range(m):
            mb.face((lt[k], lt[(k + 1) % m], tip), zone_of(k), True, [uvk(k, tlast), uvk(k + 1, tlast), uvk(m / 2, 1.0)])
        cb = mb.vert(base - d * 0.008, {"head": 0.45, e1: 0.55}, ("ear", 0.0, 0.0, False))
        l0 = loops[0][0]
        for k in range(m):
            mb.face((l0[(k + 1) % m], l0[k], cb), "ear_out", True, [uvk(m / 2, 0.0)] * 3)


def build_head_parts(mb):
    for s in (1, -1):
        p, n = surf_normal(EYE_Y, s * EYE_A)
        c = p - n * 0.004
        EYE_POS[s] = p
        ellipsoid(mb, c, (EYE_R, EYE_R * 1.08, EYE_R), {"head": 1.0}, "eye", segs=8, rings=5)
        g = c + (n * 0.92 + Vector((0, -0.25, 0.35))).normalized() * (EYE_R * 0.98)
        ellipsoid(mb, g, (0.0024, 0.0024, 0.0024), {"head": 1.0}, "glint", segs=4, rings=3)


def build_tail(mb):
    w = {"tail": 0.85, "hips": 0.15}

    def uvf(el, az):
        return (0.6 + 0.3 * az / (2 * math.pi), 0.80 + 0.17 * (el + math.pi / 2) / math.pi)
    ellipsoid(mb, TAIL_C, TAIL_R, w, "tail", segs=10, rings=6, uvfn=uvf)


# --- Värit -------------------------------------------------------------------
def body_colour(p):
    r = ring_at_y(p.y)
    top, bot = r[1], r[2]
    h = (p.z - bot) / max(1e-4, top - bot)
    y = p.y
    c = C["flank"]
    c = mix(c, C["rump"], 0.55 * ss(0.08, 0.20, y))
    c = mix(c, C["back"], ss(0.62, 0.95, h) * (1 - 0.5 * ss(-0.17, -0.20, y)))
    c = mix(c, C["rufous"], 0.7 * gauss(y, -0.155, 0.04))
    c = mix(c, C["face"], 0.75 * ss(-0.178, -0.195, y))
    # vatsa valkea, rinta harmaanruskea, kurkku vaalea, leuka valkea
    wb = 1 - ss(0.14, 0.32, h)
    belly = wb * ss(-0.115, -0.07, y) * (1 - ss(0.25, 0.272, y))
    c = mix(c, C["white"], 0.95 * belly)
    c = mix(c, C["throat"], 0.7 * (1 - ss(0.25, 0.45, h)) * gauss(y, -0.168, 0.016))
    chin = (1 - ss(0.22, 0.40, h)) * ss(-0.185, -0.205, y)
    c = mix(c, C["white"], 0.9 * chin)
    # kuonon sivut vaaleat
    muz = ss(-0.245, -0.262, y) * (1 - ss(0.42, 0.62, h)) * ss(0.004, 0.012, abs(p.x))
    c = mix(c, C["white"], 0.65 * muz)
    # otsa hieman tummempi
    c = mix(c, C["back"], 0.35 * ss(0.78, 0.95, h) * gauss(y, -0.225, 0.03))
    # silmänympärys
    for e in EYE_POS.values():
        dd = (p - e).length
        c = mix(c, C["ring"], 0.85 * (1 - ss(0.011, 0.020, dd)))
    # nenä ja halkiohuuli
    c = mix(c, C["nose"], 0.85 * ss(-0.276, -0.282, y) * ss(0.50, 0.62, h))
    lipk = ss(-0.258, -0.268, y) * (1 - ss(0.0025, 0.007, abs(p.x))) * (1 - ss(0.40, 0.55, h))
    c = mix(c, C["lip"], 0.9 * lipk)
    mouth = ss(-0.235, -0.255, y) * gauss(h, 0.34, 0.035) * ss(0.006, 0.012, abs(p.x))
    c = mix(c, C["lip"], 0.45 * mouth)
    return c


def leg_colour(p, kind, s, down):
    if kind == "front":
        c = mix(C["rufous"], C["flank"], 0.55)
        c = mix(c, C["foot"], 0.6 * ss(0.40, 0.75, s))
        c = mix(c, C["foot"], 0.7 * ss(0.75, 0.95, s))
    else:
        c = mix(C["flank"], C["rump"], 0.40)
        c = mix(c, C["back"], 0.30 * (1 - ss(0.0, 0.25, s)) * ss(-0.2, 0.6, -down))
        c = mix(c, C["foot"], 0.55 * ss(0.35, 0.55, s))
        c = mix(c, C["foot"], 0.6 * ss(0.55, 0.75, s))
        c = mix(c, C["sole"], ss(0.45, 0.6, s) * ss(0.1, 0.7, down))   # karvainen harmaa alapinta
    return c


def colour(zone, p, attr):
    if zone == "eye":
        return C["eye"]
    if zone == "glint":
        return C["glint"]
    if zone == "tail":
        return mix(C["white"], C["throat"], 0.25 * ss(0.20, 0.235, p.z) * ss(0.27, 0.25, p.y))
    if zone == "cheek":
        return mix(C["face"], C["white"], 0.25)
    if zone in ("ear_out", "ear_in"):
        _, tt, wv, inner = attr
        if inner and zone == "ear_in":
            c = C["earin"]
            c = mix(c, C["earrim"], ss(0.55, 0.95, abs(wv)) * (1 - ss(0.75, 0.85, tt)))
            c = mix(c, C["eartip"], ss(0.86, 0.94, tt) * (0.4 + 0.6 * ss(0.3, 0.9, abs(wv))))
            c = mix(c, C["ear"], 0.6 * (1 - ss(0.0, 0.18, tt)))
            return c
        c = C["ear"]
        c = mix(c, C["earrim"], 0.6 * ss(0.85, 1.0, wv) * (1 - ss(0.7, 0.82, tt)))   # etureunan vaalea reunus
        c = mix(c, C["eartip"], ss(0.76, 0.86, tt))
        return c
    if zone == "leg":
        return leg_colour(p, attr[1], attr[2], attr[3])
    return body_colour(p)


# =============================================================================
# Turkkitekstuuri
# =============================================================================
def make_fur_texture():
    rng = np.random.default_rng(11)
    N = TEX
    fy = np.fft.fftfreq(N)[:, None]
    fx = np.fft.fftfreq(N)[None, :]

    def blur(su, sv):
        a = rng.standard_normal((N, N))
        g = np.exp(-2 * np.pi ** 2 * ((fy * sv) ** 2 + (fx * su) ** 2))
        b = np.real(np.fft.ifft2(np.fft.fft2(a) * g))
        return (b - b.mean()) / b.std()
    fine = blur(0.6, 2.2)       # yksittäiset karvaviirut pituussuunnassa (v)
    speck = blur(0.7, 0.9)      # agouti-pilkutus
    mid = blur(1.6, 5.0)
    coarse = blur(9.0, 12.0)
    L = np.clip(0.80 + 0.10 * fine + 0.08 * speck + 0.05 * mid + 0.05 * coarse, 0.30, 1.0)
    u = (np.arange(N) + 0.5) / N
    v = (np.arange(N) + 0.5) / N
    cu = 0.25 + 0.75 * (0.5 - 0.5 * np.cos(2 * np.pi * u)) ** 0.8    # selkä (u = 0,5) vahvin
    cmask = np.where(v[:, None] < 0.765, cu[None, :], 0.55)
    T = 1.0 - cmask * (1.0 - L)
    rgb = np.stack([T ** 0.93, T, T ** 1.10], axis=-1)
    rgb[v > 0.988] = 1.0
    rgba = np.concatenate([rgb, np.ones((N, N, 1))], axis=-1).astype(np.float32)
    img = bpy.data.images.new(NAME + "_fur", N, N, alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


# =============================================================================
# Luut
# =============================================================================
BONES = {}  # nimi -> (head, tail, parent, connect)


def define_bones():
    B = BONES
    B["root"] = ((0, 0, 0), (0, -0.10, 0), None, False)
    B["hips"] = ((0, 0.160, 0.205), (0, 0.060, 0.222), "root", False)
    B["spine"] = ((0, 0.060, 0.222), (0, -0.045, 0.212), "hips", True)
    B["chest"] = ((0, -0.045, 0.212), (0, -0.138, 0.205), "spine", False)   # irti: selkä venyy laukassa
    B["neck"] = ((0, -0.138, 0.205), (0, -0.176, 0.252), "chest", True)
    B["head"] = ((0, -0.176, 0.252), (0, -0.281, 0.245), "neck", True)
    B["jaw"] = ((0, -0.190, 0.228), (0, -0.262, 0.222), "head", False)
    B["nose"] = ((0, -0.262, 0.264), (0, -0.284, 0.252), "head", False)
    B["tail"] = ((0, 0.262, 0.215), (0, 0.300, 0.228), "hips", False)
    for s in (1, -1):
        side = "L" if s > 0 else "R"
        base, d, f, wax = ear_frame(s)
        mid = ear_center(base, d, f, EAR_SPLIT)
        B["ear1_" + side] = (tuple(base), tuple(mid), "head", False)
        B["ear2_" + side] = (tuple(mid), tuple(ear_center(base, d, f, 1.0)), "ear1_" + side, True)
        x = s * FRONT_X
        par = "chest"
        for i, nm in enumerate(["scapula", "upperarm", "forearm", "frontfoot"]):
            B[nm + "_" + side] = (tuple(p3(x, FRONT[i])), tuple(p3(x, FRONT[i + 1])), par, i > 0)
            par = nm + "_" + side
        x = s * HIND_X
        par = "hips"
        for i, nm in enumerate(["thigh", "shin", "hindfoot", "hindtoe"]):
            B[nm + "_" + side] = (tuple(p3(x, HIND[i])), tuple(p3(x, HIND[i + 1])), par, i > 0)
            par = nm + "_" + side


def build_armature():
    arm_data = bpy.data.armatures.new(NAME)
    arm = bpy.data.objects.new(NAME, arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    ebs = {}
    for name, (h, t, par, con) in BONES.items():
        eb = arm_data.edit_bones.new(name)
        eb.head, eb.tail = Vector(h), Vector(t)
        d = (eb.tail - eb.head).normalized()
        z = Vector((1, 0, 0)).cross(d).normalized()
        eb.align_roll(z)
        eb.use_deform = True
        ebs[name] = eb
    for name, (h, t, par, con) in BONES.items():
        if par:
            ebs[name].parent = ebs[par]
            ebs[name].use_connect = con
    bpy.ops.object.mode_set(mode="OBJECT")
    for b in arm_data.bones:
        if b.name.startswith("ear"):
            continue
        x = b.matrix_local.col[0].xyz
        assert (x - Vector((1, 0, 0))).length < 1e-4, (b.name, x)
    return arm


def build_mesh(arm):
    mb = MB()
    for s in (1, -1):
        EYE_POS[s] = surf_normal(EYE_Y, s * EYE_A)[0]
    build_body(mb)
    for kind in ("front", "hind"):
        for side in ("L", "R"):
            build_leg(mb, kind, side)
    build_ears(mb)
    build_head_parts(mb)
    build_tail(mb)

    me = bpy.data.meshes.new(NAME + "_mesh")
    me.from_pydata([tuple(v) for v in mb.v], [], mb.f)
    me.update()
    uvl = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        uvs = mb.fuv[poly.index]
        for j, li in enumerate(poly.loop_indices):
            uvl.data[li].uv = uvs[j]
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", mb.fs)
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    for poly in me.polygons:
        z = mb.fz[poly.index]
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            c = colour(z, mb.v[vi], mb.va[vi])
            ca.data[li].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = ca
    try:
        me.color_attributes.render_color_index = me.color_attributes.active_color_index
    except Exception:
        pass
    me.update()

    img = make_fur_texture()
    mat = bpy.data.materials.new(NAME)
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    mx.blend_type = "MULTIPLY"
    mx.inputs["Factor"].default_value = 1.0
    sa = next(s for s in mx.inputs if s.identifier == "A_Color")
    sb = next(s for s in mx.inputs if s.identifier == "B_Color")
    so = next(s for s in mx.outputs if s.identifier == "Result_Color")
    nt.links.new(tex.outputs["Color"], sa)
    nt.links.new(vc.outputs["Color"], sb)
    nt.links.new(so, bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.92
    mat.use_backface_culling = True
    me.materials.append(mat)

    ob = bpy.data.objects.new(NAME + "_mesh", me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = arm
    groups = {b.name: ob.vertex_groups.new(name=b.name) for b in arm.data.bones}
    for vi, w in enumerate(mb.w):
        for bn, val in w.items():
            groups[bn].add([vi], val, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    stats = dict(tris=sum(len(f) - 2 for f in mb.f), verts=len(mb.v))
    return ob, stats


# =============================================================================
# Animaatio: asento -> luiden matriisit (oma FK ja tasoratkaisu jaloille)
# =============================================================================
def v2(p):
    return Vector((p[0], p[1]))


def ang2(v):
    return math.atan2(v[1], v[0])


def u2(a):
    return Vector((math.cos(a), math.sin(a)))


def wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


class Leg:
    """Taso-IK: (lapaluu), kaksi IK-luuta ja loppupään luut, joiden maailmakulma annetaan."""

    def __init__(self, key, kind, side):
        sx = 1 if side == "L" else -1
        self.key, self.kind = key, kind
        if kind == "front":
            self.x, pts, self.parent = sx * FRONT_X, FRONT, "chest"
            self.bones = [b + "_" + side for b in ("scapula", "upperarm", "forearm", "frontfoot")]
            self.k = 1
        else:
            self.x, pts, self.parent = sx * HIND_X, HIND, "hips"
            self.bones = [b + "_" + side for b in ("thigh", "shin", "hindfoot", "hindtoe")]
            self.k = 0
        self.P = [v2(p) for p in pts]
        self.L = [(self.P[i + 1] - self.P[i]).length for i in range(len(self.P) - 1)]
        self.th0 = [ang2(self.P[i + 1] - self.P[i]) for i in range(len(self.P) - 1)]
        A, B, Cc = self.P[self.k], self.P[self.k + 1], self.P[self.k + 2]
        self.bend = 1.0 if wrap(ang2(B - A) - ang2(Cc - A)) > 0 else -1.0
        self.E0 = self.P[-1].copy()

    def solve(self, F, E, ds=0.0, d3=0.0, d4=0.0):
        fy = F.to_3x3() @ Vector((0, 1, 0))
        Pt = math.atan2(fy.z, fy.y)

        def w2(p):
            q = F @ Vector((self.x, p.x, p.y))
            return Vector((q.y, q.z))
        n, k = len(self.L), self.k
        th = [0.0] * n
        if k == 1:
            th[0] = self.th0[0] + Pt + ds
            A = w2(self.P[0]) + self.L[0] * u2(th[0])
        else:
            A = w2(self.P[0])
        fixed = {3: d3} if self.kind == "front" else {3: d4, 2: d3}
        D = E.copy()
        for i in sorted(fixed, reverse=True):
            th[i] = self.th0[i] + fixed[i]
            D = D - self.L[i] * u2(th[i])
        L1, L2 = self.L[k], self.L[k + 1]
        dv = D - A
        d = dv.length
        dc = min(max(d, abs(L1 - L2) + 1e-4), L1 + L2 - 1e-4)
        over = d - dc
        base = ang2(dv)
        ca = (L1 * L1 + dc * dc - L2 * L2) / (2 * L1 * dc)
        th[k] = base + self.bend * math.acos(max(-1.0, min(1.0, ca)))
        Bp = A + L1 * u2(th[k])
        th[k + 1] = ang2(A + dc * u2(base) - Bp)
        deltas, prev = [], 0.0
        for a, a0 in zip(th, self.th0):
            dd = wrap(a - Pt - a0)
            deltas.append(wrap(dd - prev))
            prev = dd
        return deltas, over


LEGS = [Leg("FL", "front", "L"), Leg("FR", "front", "R"), Leg("HL", "hind", "L"), Leg("HR", "hind", "R")]
LEGD = {l.key: l for l in LEGS}


class Pose:
    def __init__(self):
        self.root = Matrix.Identity(4)
        self.hips = Vector((0, 0, 0))
        self.rot = {}
        self.loc = {}
        self.legs = {}
        self.deltas = {}

    def r(self, bone, rx=0.0, ry=0.0, rz=0.0):
        a = self.rot.setdefault(bone, [0.0, 0.0, 0.0])
        a[0] += rx
        a[1] += ry
        a[2] += rz


def stand(p, key, ds=0.0, d3=0.0, d4=0.0, E=None):
    leg = LEGD[key]
    p.legs[key] = ("ik", (E if E is not None else leg.E0).copy(), ds, d3, d4, True)


def solve_pose(arm, pose):
    bones = arm.data.bones
    Mr = {b.name: b.matrix_local.copy() for b in bones}
    basis = {b.name: Matrix.Identity(4) for b in bones}
    basis["root"] = Mr["root"].inverted() @ pose.root @ Mr["root"]
    for name, (rx, ry, rz) in pose.rot.items():
        basis[name] = Euler((rx, ry, rz), "XYZ").to_matrix().to_4x4()
    for name, v in pose.loc.items():
        basis[name] = Matrix.Translation(v) @ basis[name]
    loc = Mr["hips"].to_3x3().inverted() @ pose.hips
    basis["hips"] = Matrix.Translation(loc) @ basis["hips"]
    M = {}

    def fk(name):
        if name in M:
            return M[name]
        b = bones[name]
        if b.parent:
            m = fk(b.parent.name) @ Mr[b.parent.name].inverted() @ Mr[name] @ basis[name]
        else:
            m = Mr[name] @ basis[name]
        M[name] = m
        return m
    over = {}
    for leg in LEGS:
        spec = pose.legs.get(leg.key, ("ik", leg.E0.copy(), 0.0, 0.0, 0.0, True))
        if spec[0] == "fk":
            deltas = spec[1]
        else:
            F = fk(leg.parent) @ Mr[leg.parent].inverted()
            deltas, o = leg.solve(F, spec[1], spec[2], spec[3], spec[4])
            over[leg.key] = (o, spec[5])
        pose.deltas[leg.key] = list(deltas)
        for b, d in zip(leg.bones, deltas):
            basis[b] = Quaternion((1, 0, 0), d).to_matrix().to_4x4()
    return basis, over, fk


def write_keys(arm, basis, f, prevq):
    for pb in arm.pose.bones:
        loc, q, sc = basis[pb.name].decompose()
        pq = prevq.get(pb.name)
        if pq is not None and pq.dot(q) < 0:
            q = -q
        prevq[pb.name] = q
        pb.rotation_mode = "QUATERNION"
        pb.location = loc
        pb.rotation_quaternion = q
        pb.scale = (1, 1, 1)
        for prop in ("location", "rotation_quaternion", "scale"):
            pb.keyframe_insert(prop, frame=f)


# --- Jaksolliset käyrät -------------------------------------------------------
def pcurve(keys, t):
    """keys: [(vaihe 0..1, arvo)] jaksollinen Catmull-Rom (Hermite, epätasainen väli)."""
    n = len(keys)
    ph = [k[0] for k in keys]
    t = t % 1.0
    if t < ph[0]:
        t += 1.0
    i = n - 1
    for j in range(n - 1):
        if ph[j] <= t < ph[j + 1]:
            i = j
            break

    def P(j):
        q = j // n
        return ph[j % n] + q, keys[j % n][1]
    t0, v0 = P(i)
    t1, v1 = P(i + 1)
    tm, vm = P(i - 1)
    tp, vp = P(i + 2)
    h = t1 - t0
    m0 = (v1 - vm) / (t1 - tm) * h
    m1 = (vp - v0) / (tp - t0) * h
    s = (t - t0) / h
    s2, s3 = s * s, s * s * s
    return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * m1


def foot_track(keys, t, stride):
    """keys: [(vaihe, y, z, d3, d4, tuki)] jaksollinen. Tukivälillä käpälä liukuu taaksepäin
    tasan nopeudella stride (m / kierros) maassa; heilahdusvälillä Hermite, jonka päätenopeus
    vastaa tukivaiheen nopeutta (ei liukumista kosketuksessa)."""
    n = len(keys)
    ph = [k[0] for k in keys]
    t = t % 1.0
    if t < ph[0]:
        t += 1.0
    i = n - 1
    for j in range(n - 1):
        if ph[j] <= t < ph[j + 1]:
            i = j
            break

    def K(j):
        q = j // n
        kk = keys[j % n]
        return (ph[j % n] + q,) + tuple(kk[1:])
    a, b = K(i), K(i + 1)
    h = b[0] - a[0]
    s = (t - a[0]) / h
    if a[5]:
        y = a[1] + stride * (t - a[0])
        e = ss(0, 1, s)
        return Vector((y, 0.0)), a[3] + (b[3] - a[3]) * e, a[4] + (b[4] - a[4]) * e, True
    pm, pp = K(i - 1), K(i + 2)
    out = []
    for c in (1, 2, 3, 4):
        if c == 1 and pm[5]:
            m0 = stride * h
        else:
            m0 = (b[c] - pm[c]) / (b[0] - pm[0]) * h
        if c == 1 and b[5]:
            m1 = stride * h
        else:
            m1 = (pp[c] - a[c]) / (pp[0] - a[0]) * h
        if c == 2 and (pm[5] or b[5]):
            m0 = m0 if not pm[5] else max(m0, 0.0)
            m1 = m1 if not b[5] else min(m1, 0.0)
        s2, s3 = s * s, s * s * s
        out.append((2 * s3 - 3 * s2 + 1) * a[c] + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * b[c] + (s3 - s2) * m1)
    return Vector((out[0], max(0.0, out[1]))), out[2], out[3], False


def shift_keys(keys, off):
    return sorted([((k[0] + off) % 1.0,) + tuple(k[1:]) for k in keys], key=lambda k: k[0])


def gait_legs(p, t, legkeys, stride):
    for key, keys in legkeys.items():
        leg = LEGD[key]
        E, d3, d4, st = foot_track(keys, t, stride)
        ds = KS * (E.x - leg.E0.x) if leg.kind == "front" else 0.0
        ds = max(-0.55, min(0.55, ds))
        p.legs[key] = ("ik", E, ds, d3, d4, st)


def spine_flex(p, f, pitch=0.0, head_pitch=0.0, amp=1.0, stretch=0.0):
    """f > 0 köyristää selän (kokoava vaihe), f < 0 ojentaa. pitch kallistaa koko vartaloa
    (positiivinen = etupää alas). Pää pidetään lähes vaakatasossa."""
    a_h, a_s, a_c = -0.26 * amp * f + pitch, 0.16 * amp * f, 0.13 * amp * f
    if stretch:
        p.loc["chest"] = Vector((0, -stretch * f, 0))   # luun oma y = eteenpäin: selkä pitenee ojentuessa
    p.r("hips", rx=a_h)
    p.r("spine", rx=a_s)
    p.r("chest", rx=a_c)
    tot = a_h + a_s + a_c
    p.r("neck", rx=-0.55 * tot + head_pitch * 0.5)
    p.r("head", rx=-0.45 * tot + head_pitch * 0.5)


# --- Leikkeet ----------------------------------------------------------------
def twitch(t, times, w=0.035):
    return sum(pulse(t, a, a + w) for a in times)


def all_stand(p, ds=0.0, dfront=0.0):
    for key in ("FL", "FR"):
        stand(p, key, ds=ds, d3=dfront)
    for key in ("HL", "HR"):
        stand(p, key)


def pose_idle(t):
    p = Pose()
    b = S(3, t)
    p.hips = Vector((0, 0, 0.0025 * b))
    p.r("spine", rx=-0.010 * b)
    p.r("chest", rx=0.012 * b)
    look = pulse(t, 0.32, 0.66)
    p.r("neck", rz=0.10 * look, rx=-0.03 * look)
    p.r("head", rz=0.08 * look, rx=0.02 * S(1, t))
    p.r("nose", rx=0.16 * twitch(t, [0.08, 0.13, 0.18, 0.58, 0.63, 0.86, 0.91]))
    p.r("jaw", rx=0.03 * twitch(t, [0.08, 0.13, 0.18]))
    eL = pulse(t, 0.26, 0.52)
    eR = pulse(t, 0.50, 0.80)
    p.r("ear1_L", rx=-0.10 + 0.10 * pulse(t, 0.84, 0.97), ry=0.55 * eL, rz=-0.10 * eL)
    p.r("ear2_L", rx=0.05 * eL)
    p.r("ear1_R", rx=-0.10 + 0.10 * pulse(t, 0.84, 0.97), ry=-0.50 * eR, rz=0.12 * eR)
    p.r("ear2_R", rx=0.05 * eR)
    p.r("tail", rx=-0.15 * pulse(t, 0.70, 0.78))
    all_stand(p)
    return p


def graze_base(p):
    p.hips = Vector((0, 0.0, -0.006))
    p.r("hips", rx=0.06)
    p.r("spine", rx=0.10)
    p.r("chest", rx=0.16)
    p.r("neck", rx=0.62)
    p.r("head", rx=0.50)


def pose_graze(t):
    p = Pose()
    graze_base(p)
    chew = 0.5 - 0.5 * math.cos(2 * math.pi * 8 * t)
    p.r("jaw", rx=0.10 * chew, rz=0.05 * S(8, t, math.pi / 2))
    p.r("head", rx=0.025 * S(8, t, 0.6), rz=0.06 * S(1, t))
    p.r("neck", rz=0.10 * S(1, t), rx=0.03 * S(2, t))
    p.r("nose", rx=0.12 * twitch(t, [0.30, 0.35, 0.80, 0.85]))
    up = pulse(t, 0.42, 0.80)
    for s, sx in (("L", 1), ("R", -1)):
        p.r("ear1_" + s, rx=-0.45 + 0.65 * up, rz=sx * 0.05 * (1 - up), ry=sx * 0.35 * pulse(t, 0.5, 0.75))
        p.r("ear2_" + s, rx=-0.10 + 0.10 * up)
    p.r("tail", rx=0.05 * S(1, t))
    all_stand(p, ds=0.18, dfront=0.10)
    return p


def alert_target(p, e):
    p.hips = Vector((0, 0.004, 0.006)) * e
    p.r("hips", rx=-0.055 * e)
    p.r("spine", rx=-0.035 * e)
    p.r("chest", rx=-0.02 * e)
    p.r("neck", rx=-0.45 * e)
    p.r("head", rx=0.42 * e)
    for s, sx in (("L", 1), ("R", -1)):
        p.r("ear1_" + s, rx=0.32 * e, ry=sx * 0.25 * e, rz=sx * 0.06 * e)
        p.r("ear2_" + s, rx=0.10 * e)
    p.r("tail", rx=-0.10 * e)


def alert_legs(p, e):
    for key in ("FL", "FR"):
        stand(p, key, ds=0.12 * e)
    for key in ("HL", "HR"):
        stand(p, key)


def pose_alert(t):
    p = Pose()
    T = t * 1.5
    e = ss(0.0, 0.42, T) + 0.06 * pulse(T, 0.30, 0.75)
    alert_target(p, e)
    # korvat nykäisevät pystyyn hieman ennen vartaloa
    ee = ss(0.0, 0.22, T) - e
    for s in ("L", "R"):
        p.r("ear1_" + s, rx=0.25 * ee)
    p.r("nose", rx=0.14 * twitch(T, [0.55, 0.62, 0.69]) * 1.0)
    alert_legs(p, e)
    return p


def pose_alert_loop(t):
    p = Pose()
    alert_target(p, 1.0)
    b = S(3, t)
    p.hips = p.hips + Vector((0, 0, 0.002 * b))
    p.r("chest", rx=0.01 * b)
    eL, eR = pulse(t, 0.15, 0.45), pulse(t, 0.55, 0.85)
    p.r("ear1_L", ry=0.6 * eL, rz=-0.08 * eL)
    p.r("ear1_R", ry=-0.6 * eR, rz=0.08 * eR)
    look = pulse(t, 0.40, 0.75)
    p.r("neck", rz=-0.12 * look)
    p.r("head", rz=-0.06 * look)
    p.r("nose", rx=0.14 * twitch(t, [0.05, 0.10, 0.15, 0.62, 0.67]))
    alert_legs(p, 1.0)
    return p


# Loikka ja laukka: jalkojen avaimet (vaihe, y, z, d3, d4, tukivaihe alkaa)
HOP_FRONT = [(0.00, -0.200, 0.0, 0.00, 0.0, True), (0.30, -0.200 + HOP_STRIDE * 0.30, 0.0, 0.90, 0.0, False),
             (0.45, 0.010, 0.035, 1.80, 0.0, False), (0.70, -0.100, 0.070, 1.20, 0.0, False),
             (0.88, -0.220, 0.040, 0.10, 0.0, False)]
HOP_HIND = [(0.48, -0.050, 0.0, 0.05, 0.0, True), (0.96, -0.050 + HOP_STRIDE * 0.48, 0.0, 1.10, 0.50, False),
            (0.08, 0.290, 0.030, 1.05, 0.85, False), (0.25, 0.150, 0.060, 0.75, 0.60, False),
            (0.40, -0.030, 0.050, 0.35, 0.30, False)]
HOP_LEGS = {"FL": sorted(HOP_FRONT), "FR": shift_keys(HOP_FRONT, 0.06),
            "HL": sorted(HOP_HIND), "HR": shift_keys(HOP_HIND, 0.04)}
HOP_BODY = dict(z=[(0.0, 0.010), (0.25, 0.000), (0.45, -0.010), (0.70, 0.000), (0.92, 0.030)],
                f=[(0.0, -0.50), (0.25, 0.20), (0.45, 0.90), (0.70, 0.40), (0.92, -0.60)],
                pitch=[(0.0, 0.06), (0.30, 0.04), (0.50, -0.04), (0.80, -0.08), (0.95, 0.0)])

RUN_FRONT = [(0.15, -0.230, 0.0, 0.00, 0.0, True), (0.26, -0.230 + RUN_STRIDE * 0.11, 0.0, 1.00, 0.0, False),
             (0.38, 0.060, 0.060, 2.20, 0.0, False), (0.58, -0.050, 0.130, 2.40, 0.0, False),
             (0.80, -0.270, 0.120, 0.90, 0.0, False), (0.97, -0.330, 0.050, -0.15, 0.0, False)]
RUN_HIND = [(0.54, -0.170, 0.0, 0.10, 0.0, True), (0.74, -0.170 + RUN_STRIDE * 0.20, 0.0, 1.30, 0.60, False),
            (0.86, 0.540, 0.040, 2.30, 2.40, False), (0.02, 0.530, 0.100, 2.40, 2.60, False),
            (0.22, 0.410, 0.150, 1.70, 2.00, False), (0.38, 0.100, 0.110, 0.70, 0.60, False),
            (0.47, -0.140, 0.050, 0.30, 0.20, False)]
RUN_LEGS = {"FL": sorted(RUN_FRONT), "FR": shift_keys(RUN_FRONT, 0.08),
            "HL": sorted(RUN_HIND), "HR": shift_keys(RUN_HIND, 0.03)}
RUN_BODY = dict(z=[(0.0, 0.050), (0.20, 0.030), (0.45, 0.040), (0.65, 0.010), (0.85, 0.045)],
                f=[(0.0, -1.00), (0.20, -0.20), (0.45, 1.00), (0.62, 0.60), (0.85, -0.80)],
                pitch=[(0.0, -0.05), (0.20, 0.06), (0.45, 0.0), (0.65, -0.12), (0.85, -0.10)],
                amp=1.35, stretch=0.035, shift=0.020)


def pose_gait(t, body, legs, stride, ears, tail):
    p = Pose()
    f = pcurve(body["f"], t)
    p.hips = Vector((0, -body.get("shift", 0.0) * f, pcurve(body["z"], t)))
    spine_flex(p, f, pitch=pcurve(body["pitch"], t), head_pitch=-0.10, amp=body.get("amp", 1.0),
               stretch=body.get("stretch", 0.0))
    ears(p, t, f)
    tail(p, t)
    gait_legs(p, t, legs, stride)
    return p


def hop_ears(p, t, f):
    for s, sx in (("L", 1), ("R", -1)):
        p.r("ear1_" + s, rx=-0.30 + 0.08 * S(1, t, -1.2), rz=sx * -0.04)
        p.r("ear2_" + s, rx=-0.08 + 0.10 * S(1, t, -2.0))


def run_ears(p, t, f):
    for s, sx in (("L", 1), ("R", -1)):
        p.r("ear1_" + s, rx=-0.36 + 0.06 * S(1, t, -1.0), rz=sx * 0.05)   # ~45 astetta taakse
        p.r("ear2_" + s, rx=-0.10 + 0.08 * S(1, t, -1.8))


def pose_hop(t):
    return pose_gait(t, HOP_BODY, HOP_LEGS, HOP_STRIDE, hop_ears, lambda p, t: p.r("tail", rx=-0.25 + 0.1 * S(1, t)))


def pose_run(t):
    return pose_gait(t, RUN_BODY, RUN_LEGS, RUN_STRIDE, run_ears, lambda p, t: p.r("tail", rx=-0.45 + 0.1 * S(1, t)))


def pose_hit(t):
    T = t * 0.3
    env = ss(0.0, 0.06, T) * (1 - ss(0.10, 0.30, T))
    p = Pose()
    p.hips = Vector((0, 0.025, -0.028)) * env
    p.r("hips", rx=-0.06 * env)
    p.r("spine", rx=0.14 * env)
    p.r("chest", rx=0.05 * env, rz=0.05 * env)
    p.r("neck", rx=-0.18 * env, rz=0.10 * env)
    p.r("head", rx=-0.12 * env, rz=0.10 * env)
    for s in ("L", "R"):
        p.r("ear1_" + s, rx=-0.85 * env)
        p.r("ear2_" + s, rx=-0.25 * env)
    p.r("tail", rx=-0.3 * env)
    all_stand(p, ds=0.15 * env)
    return p


DEATH_N = 33
DEATH_FA, DEATH_FB = 7 / 33, 17 / 33
DEATH_PIVOT = Vector((0.02, 0.0, 0.10))   # rungon keskilinja romahtamisen jälkeen: pyörii kuin tukki
LYING = {"front": [-0.20, -1.00, 0.25, 0.45], "hind": [1.15, -0.25, 0.55, 0.30]}
_DEATH_IK = {}


def death_body_a(eA):
    p = Pose()
    p.hips = Vector((0, 0.010, -0.065)) * eA
    p.r("hips", rx=-0.04 * eA)
    p.r("spine", rx=0.10 * eA)
    p.r("chest", rx=0.06 * eA)
    p.r("neck", rx=0.12 * eA)
    p.r("head", rx=0.10 * eA, rz=0.08 * eA)
    for s in ("L", "R"):
        p.r("ear1_" + s, rx=-0.70 * eA)
        p.r("ear2_" + s, rx=-0.20 * eA)
    return p


def death_body_lying():
    p = Pose()
    p.r("hips", rx=0.10)
    p.r("spine", rx=-0.12)
    p.r("chest", rx=-0.10)
    p.r("neck", rx=-0.15, rz=-0.12)
    p.r("head", rx=-0.05, rz=-0.15, ry=0.15)
    p.r("jaw", rx=0.06)
    p.r("ear1_L", rx=-1.10, rz=0.15)
    p.r("ear2_L", rx=-0.20)
    p.r("ear1_R", rx=-1.00, rz=-0.25)
    p.r("ear2_R", rx=-0.30)
    p.r("tail", rx=-0.10)
    return p


def blend_pose(parts):
    p = Pose()
    for w, q in parts:
        p.hips = p.hips + q.hips * w
        for b, (rx, ry, rz) in q.rot.items():
            p.r(b, rx * w, ry * w, rz * w)
    return p


def death_legs_a(p, eA):
    for leg in LEGS:
        if leg.kind == "front":
            stand(p, leg.key, ds=0.30 * eA, d3=0.45 * eA)
        else:
            stand(p, leg.key)


def pose_death(t):
    eA = ss(0.0, DEATH_FA, t)
    s = min(1.0, max(0.0, (t - DEATH_FA) / (DEATH_FB - DEATH_FA)))
    m = ss(0.0, 1.0, s)
    p = blend_pose([(1 - m, death_body_a(eA)), (m, death_body_lying())])
    roll = (math.pi / 2 + 0.06) * (0.35 * s * s + 0.65 * ss(0.0, 1.0, s))
    if t > DEATH_FB:
        u = (t - DEATH_FB) / (1 - DEATH_FB)
        roll -= 0.07 * math.sin(math.pi * min(1.0, u / 0.35)) * (1 - u)
    p.root = Matrix.Translation(DEATH_PIVOT) @ Matrix.Rotation(roll, 4, "Y") @ Matrix.Translation(-DEATH_PIVOT)
    if t <= DEATH_FA:
        death_legs_a(p, eA)
    else:
        ml = ss(0.15, 1.0, s)
        kick = pulse(t, 0.70, 0.84)
        for leg in LEGS:
            a = _DEATH_IK[leg.key]
            b = LYING[leg.kind]
            d = [x + (y - x) * ml for x, y in zip(a, b)]
            if leg.kind == "hind":
                k = kick * (1.0 if leg.key == "HR" else 0.75)
                d[0] += 0.55 * k
                d[1] -= 0.45 * k
                d[2] += 0.35 * k
            else:
                d[1] -= 0.25 * kick * (1.0 if leg.key == "FR" else 0.6)
            p.legs[leg.key] = ("fk", d)
    return p


CLIPS = [  # nimi, ruutuja, silmukka, asentofunktio, maakorjaus (rungon lasku jos tukijalka ei yllä)
    ("idle", 72, True, pose_idle, True),
    ("graze", 60, True, pose_graze, True),
    ("alert", 45, False, pose_alert, True),
    ("alert_loop", 60, True, pose_alert_loop, True),
    ("hop", HOP_N, True, pose_hop, True),
    ("run", RUN_N, True, pose_run, True),
    ("hit", 9, False, pose_hit, True),
    ("death", DEATH_N, False, pose_death, False),
]


def eval_coords(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    co = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    ev.to_mesh_clear()
    co = co.reshape(-1, 3)
    mw = np.array(ob.matrix_world)
    return co @ mw[:3, :3].T + mw[:3, 3]


def bake_all(arm, ob):
    sc = bpy.context.scene
    sc.render.fps = FPS
    arm.animation_data_create()
    p = blend_pose([(1.0, death_body_a(1.0))])
    death_legs_a(p, 1.0)
    solve_pose(arm, p)
    _DEATH_IK.update(p.deltas)
    report = {}
    actions = []
    for name, n, loop, fn, gfix in CLIPS:
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        arm.animation_data.action = act
        prevq = {}
        worst, lowered, nose_min = 0.0, 0.0, 9.0
        stored = {}
        for f in range(n + 1):
            t = (f % n) / n if loop else f / n
            pose = fn(t)
            z0 = pose.hips.z
            for it in range(5):
                basis, over, fk = solve_pose(arm, pose)
                ov = max([o for o, st in over.values() if st] + [0.0])
                if not gfix or ov < 2e-4:
                    break
                pose.hips = pose.hips + Vector((0, 0, -ov * 1.05))
            lowered = max(lowered, z0 - pose.hips.z)
            worst = max(worst, ov)
            nose_min = min(nose_min, (fk("nose") @ Vector((0, arm.data.bones["nose"].length, 0))).z)
            stored[f] = basis
            write_keys(arm, basis, f, prevq)
        if name == "death":
            Mr = arm.data.bones["root"].matrix_local
            for f in range(n + 1):
                t = f / n
                if f == 0:
                    continue
                sc.frame_set(f)
                mz = float(eval_coords(ob)[:, 2].min())
                corr = -mz if t > DEATH_FA else max(0.0, -mz)
                b = stored[f]
                b["root"] = Mr.inverted() @ Matrix.Translation((0, 0, corr)) @ Mr @ b["root"]
                pb = arm.pose.bones["root"]
                loc, q, _ = b["root"].decompose()
                pb.location = loc
                pb.rotation_quaternion = q
                pb.keyframe_insert("location", frame=f)
                pb.keyframe_insert("rotation_quaternion", frame=f)
        mins = []
        for f in range(n + 1):
            sc.frame_set(f)
            mins.append(float(eval_coords(ob)[:, 2].min()))
        report[name] = dict(frames=n, seconds=round(n / FPS, 3), loop=loop, stance_overreach_m=round(worst, 4),
                            auto_lowered_m=round(lowered, 4), min_z=round(min(mins), 4), min_z_last=round(mins[-1], 4), nose_tip_min_z=round(nose_min, 3))
        actions.append(act)
    arm.animation_data.action = actions[0]
    sc.frame_start, sc.frame_end = 0, 72
    sc.frame_set(0)
    return actions, report


def export_glb(arm, ob):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, NAME + ".glb")
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_yup=True,
        export_apply=False, export_cameras=False, export_lights=False,
        export_vertex_color="NAME", export_vertex_color_name="Col", export_all_vertex_colors=False,
        export_skins=True, export_all_influences=False, export_def_bones=False,
        export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
        export_frame_step=1, export_optimize_animation_size=False,
        export_anim_single_armature=True, export_reset_pose_bones=True, export_morph=False,
        export_materials="EXPORT", export_image_format="JPEG", export_image_quality=88)
    return path


# =============================================================================
# Tarkistus: GLB uudelleen sisään ja mittaukset + kuvat
# =============================================================================
def glb_json(path):
    with open(path, "rb") as fh:
        data = fh.read()
    clen = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20 + clen])


def check_glb(path):
    js = glb_json(path)
    nodes = js["nodes"]
    scene_roots = [nodes[i]["name"] for i in js["scenes"][0]["nodes"]]
    anims = []
    for a in js.get("animations", []):
        dur = max(js["accessors"][s["input"]]["max"][0] for s in a["samplers"])
        targets = set((c["target"]["node"], c["target"]["path"]) for c in a["channels"])
        anims.append(dict(name=a["name"], duration=round(dur, 4), channels=len(a["channels"]),
                          bones_keyed=len(set(n for n, _ in targets))))
    prims = js["meshes"][0]["primitives"]
    attrs = sorted(prims[0]["attributes"].keys())
    pos = js["accessors"][prims[0]["attributes"]["POSITION"]]
    imgs = [dict(mime=i.get("mimeType"), bytes=js["bufferViews"][i["bufferView"]]["byteLength"]) for i in js.get("images", [])]
    mat = js.get("materials", [{}])[0]
    return dict(scene_roots=scene_roots, root_children=[nodes[c]["name"] for c in nodes[js["scenes"][0]["nodes"][0]].get("children", [])],
                joints=len(js["skins"][0]["joints"]), animations=anims, attributes=attrs, images=imgs,
                material=dict(name=mat.get("name"), base_tex="baseColorTexture" in mat.get("pbrMetallicRoughness", {})),
                materials=len(js.get("materials", [])), gltf_pos_min=pos["min"], gltf_pos_max=pos["max"],
                size_kb=round(os.path.getsize(path) / 1024, 1))


def set_engine(sc):
    for e in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "BLENDER_WORKBENCH"):
        try:
            sc.render.engine = e
            return e
        except Exception:
            continue


def box_obj(name, lo, hi, col):
    me = bpy.data.meshes.new(name)
    x0, y0, z0 = lo
    x1, y1, z1 = hi
    vs = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    fs = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me.from_pydata(vs, [], fs)
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = col
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def verify_and_preview(path):
    clear_scene()
    sc = bpy.context.scene
    sc.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=path)
    arm = bpy.data.objects[NAME]
    ob = bpy.data.objects[NAME + "_mesh"]
    for o in list(bpy.data.objects):
        if o not in (arm, ob):
            bpy.data.objects.remove(o, do_unlink=True)
    out = dict(root_object=arm.name, root_parent=str(arm.parent), mesh=ob.name, mesh_parent=ob.parent.name if ob.parent else None,
               objects=sorted(o.name for o in bpy.data.objects), bones=len(arm.data.bones))
    out["tris"] = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    acts = {}
    names = [c[0] for c in CLIPS]
    for a in bpy.data.actions:
        cands = [cn for cn in names if a.name == cn or a.name.startswith(cn + "_") or a.name.startswith(cn + ".")]
        if cands:
            cn = max(cands, key=len)
            if cn not in acts or a.name == cn:
                acts[cn] = a

    def use(cn, t):
        a = acts[cn]
        arm.animation_data.action = a
        try:
            if a.slots:
                arm.animation_data.action_slot = a.slots[0]
        except Exception:
            pass
        f0, f1 = a.frame_range
        sc.frame_set(int(round(f0 + t * FPS)))

    def coords():
        return eval_coords(ob)
    out["action_ranges"] = {k: [round(x, 2) for x in a.frame_range] for k, a in acts.items()}
    use("idle", 0.0)
    co = coords()
    lo, hi = co.min(0), co.max(0)
    out["bbox_idle0"] = dict(min=[round(float(x), 3) for x in lo], max=[round(float(x), 3) for x in hi])
    out["length_y_incl_tail"] = round(float(hi[1] - lo[1]), 3)
    out["height_total"] = round(float(hi[2]), 3)
    out["width"] = round(float(hi[0] - lo[0]), 3)
    mid = co[(np.abs(co[:, 1]) < 0.02) & (np.abs(co[:, 0]) < 0.004)]
    out["body_mid_y0_z_range"] = [round(float(mid[:, 2].min()), 3), round(float(mid[:, 2].max()), 3)]
    out["idle0_min_z"] = round(float(lo[2]), 5)
    out["idle0_verts_on_ground"] = int((np.abs(co[:, 2]) < 0.0015).sum())
    for qx, y0, y1, nm in ((1, -0.25, -0.10, "FL"), (-1, -0.25, -0.10, "FR"), (1, -0.05, 0.25, "HL"), (-1, -0.05, 0.25, "HR")):
        sel = co[(co[:, 0] * qx > 0.01) & (co[:, 1] > y0) & (co[:, 1] < y1) & (co[:, 2] < 0.03)]
        out["foot_min_z_" + nm] = round(float(sel[:, 2].min()), 5)
    use("death", 1.1)
    out["death_last_min_z"] = round(float(coords()[:, 2].min()), 4)
    if not PREVIEW:
        return out
    os.makedirs(PREVIEW, exist_ok=True)
    os.makedirs(os.path.join(PREVIEW, "frames"), exist_ok=True)
    eng = set_engine(sc)
    out["render_engine"] = eng
    try:
        sc.eevee.taa_render_samples = 16
    except Exception:
        pass
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("pv_world")
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.55, 0.6, 0.66, 1)
    bg.inputs[1].default_value = 0.9
    sc.world = w
    sun = bpy.data.objects.new("pv_sun", bpy.data.lights.new("pv_sun", "SUN"))
    sun.data.energy = 3.0
    sun.data.angle = math.radians(3)
    sun.rotation_euler = (math.radians(45), 0, math.radians(-120))
    sc.collection.objects.link(sun)
    g = box_obj("pv_ground", (-30, -30, -0.06), (30, 30, 0.0), (0.24, 0.22, 0.19, 1))
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam

    def shot(fname, loc, tgt, lens=50, clip="idle", t=0.0, res=(960, 720), ortho=None):
        use(clip, t)
        cam.data.type = "ORTHO" if ortho else "PERSP"
        if ortho:
            cam.data.ortho_scale = ortho
        cam.data.lens_unit = "MILLIMETERS"
        cam.data.sensor_fit = "AUTO"
        cam.data.lens = lens
        cam.location = loc
        cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.render.resolution_x, sc.render.resolution_y = res
        sc.render.resolution_percentage = 100
        sc.render.filepath = os.path.join(PREVIEW, fname)
        bpy.ops.render.render(write_still=True)
    c = (0, -0.01, 0.17)
    D = 1.9
    shot("view_front.png", (0.0, -D, 0.30), c)
    shot("view_left.png", (D, -0.01, 0.30), c)
    shot("view_rear.png", (0.0, D, 0.30), c)
    shot("view_right.png", (-D, -0.01, 0.30), c)
    shot("view_top34.png", (1.05, -1.05, 1.20), c)
    shot("head_closeup.png", (0.32, -0.62, 0.36), (0, -0.21, 0.25), lens=60)
    shot("hindleg_closeup.png", (0.62, 0.42, 0.20), (0.05, 0.10, 0.07), lens=60, res=(960, 540))
    # mittakaava: 0,55 m viivain ja 0,45 m pystyviivain, ortho sivulta
    rul = [box_obj("pv_ruler", (-0.20, -0.284, 0.0), (-0.19, 0.266, 0.008), (0.85, 0.1, 0.1, 1))]
    for i in range(12):
        y = -0.284 + 0.05 * i
        if y > 0.2665:
            break
        rul.append(box_obj("pv_tick%d" % i, (-0.21, y - 0.002, 0.0), (-0.19, y + 0.002, 0.03 if i % 2 == 0 else 0.018), (0.9, 0.9, 0.9, 1)))
    rul.append(box_obj("pv_vruler", (-0.20, 0.30, 0.0), (-0.19, 0.31, 0.45), (0.1, 0.3, 0.85, 1)))
    for i in range(10):
        z = 0.05 * i
        rul.append(box_obj("pv_vtick%d" % i, (-0.21, 0.30, z - 0.0015), (-0.19, 0.33 if i % 2 == 0 else 0.32, z + 0.0015), (0.9, 0.9, 0.9, 1)))
    shot("scale_side.png", (-3.0, 0.0, 0.22), (0.0, 0.0, 0.22), ortho=0.75, res=(1000, 720))
    for o in rul:
        bpy.data.objects.remove(o, do_unlink=True)
    # leikkeiden 3/4-kuvat
    for cn, t in (("graze", 0.3), ("alert", 1.5), ("hop", 0.15), ("run", 0.0), ("run", 0.167), ("death", 1.1)):
        shot("look_%s_%03d.png" % (cn, int(t * 1000)), (1.05, -1.25, 0.55), (0.0, 0.0, 0.17), lens=50, clip=cn, t=t, res=(640, 480))
    # filminauhat: ortho oikealta puolelta (kuono ruudussa oikealle kuten videossa)
    strips = {"idle": 8, "graze": 8, "alert": 8, "alert_loop": 6, "hop": HOP_N, "run": RUN_N, "hit": 9, "death": 10}
    for cn, k in strips.items():
        a = acts[cn]
        f0, f1 = a.frame_range
        n = int(round(f1 - f0))
        loop = next(c[2] for c in CLIPS if c[0] == cn)
        if cn in ("hop", "run"):
            fr = list(range(n))
        else:
            last = n - 1 if loop else n
            fr = sorted(set(int(round(i * last / (k - 1))) for i in range(k)))
        wide = cn in ("hop", "run", "death")
        for f in fr:
            shot("frames/%s_%02d.png" % (cn, f), (-3.0, 0.0, 0.22), (0.0, 0.0, 0.22), clip=cn, t=f / FPS,
                 ortho=1.0 if wide else 0.75, res=(320, 240))
    return out


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def main():
    clear_scene()
    define_bones()
    arm = build_armature()
    ob, stats = build_mesh(arm)
    actions, clips = bake_all(arm, ob)
    os.makedirs(os.path.dirname(BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    path = export_glb(arm, ob)
    rep = dict(build=stats, clips=clips, hop=dict(stride_m=HOP_STRIDE, cycle_s=round(HOP_N / FPS, 3), speed_mps=round(HOP_SPEED, 3)),
               run=dict(stride_m=RUN_STRIDE, cycle_s=round(RUN_N / FPS, 3), speed_mps=round(RUN_SPEED, 3)),
               bones=[b for b in BONES], glb=check_glb(path))
    rep["reimport"] = verify_and_preview(path)
    txt = json.dumps(rep, indent=1, ensure_ascii=False)
    print("HARE_REPORT", txt)
    if PREVIEW:
        with open(os.path.join(PREVIEW, "report.json"), "w", encoding="utf-8") as fh:
            fh.write(txt)


main()

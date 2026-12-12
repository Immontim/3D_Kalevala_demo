"""Hirvi (Alces alces, aikuinen uros ja naaras) proseduraalisena low poly -mallina.

Rakenne seuraa metsäjäniksen skriptiä (hare.py): runko, kaula ja pää yhtenä loftina
soikeista poikkileikkausrenkaista (selkärenkaan harjanne = matala tumma niska- ja
säkäharja geometriana; lautasen alapuoli venyy kahdeksi pakaralohkoksi, HAM_D, jotka
painotetaan reisiluihin), erilliset kapenevat pyöreät jalkaputket jatkuvalla
kehyksellä (ei kiertymää nivelissä), mustat sorkkakuoret litteällä pohjalla, isot
lehtimäiset korvat, pienet silmät, lyhyt häntä, kupu (parta) leuan alla ja urokselle
lapiomaiset sarvet piikkeineen (samassa verkossa, painotettu 100 % head-luuhun).
Kaikki yhdistetään yhdeksi verkoksi, jolla on yksi materiaali: pohjaväri =
turkkitekstuuri (numpylla laskettu karvaviiru, 512², JPEG GLB:n sisällä) x
verteksiväri (alueet: harmaanruskea runko, vaaleampi satula ja kyljet, tummempi vatsa ja kuono,
harmaanvaaleat sääret, mustat sorkat; sarvet tekstuurin valkoisella kaistaleella,
jolloin niiden väri tulee pelkästä verteksiväristä). Ei alfaa.

Aja taustalla:

    blender --background --factory-startup --python assets-src/blender/moose.py

Yksi ajo tekee molemmat:
- assets/animals/hirvi_uros.glb: juurisolmu `hirvi_uros` (armature), lapsena skinnattu
  verkko `hirvi_uros_mesh` (sarvet mukana).
- assets/animals/hirvi_naaras.glb: `hirvi_naaras`, `hirvi_naaras_mesh`.
  Samat luiden nimet ja samat leikkeiden nimet molemmissa. Ei kameraa, valoa eikä maata.
- assets-src/hirvi_uros.blend ja hirvi_naaras.blend: lähdetiedostot (gitignore)
- KALEVALA_PREVIEW/<uros|naaras>/: tarkistuskuvat (strip_*.png = filminauhat) ja
  report.json, KALEVALA_PREVIEW/compare_*.png: molemmat rinnakkain. Tarkistus lukee
  juuri viedyn GLB:n uudelleen tyhjään tiedostoon, mittaa sen ja renderöi kuvat siitä.

Akselit ja mitat (metrejä): Blenderissä Z ylös ja kuono suuntaan -Y. glTF-vienti
(Y ylös) kääntää kuonon pelissä suuntaan +Z. Origo on maassa jalkojen välissä;
sorkkien pohjat ovat z = 0 lepoasennossa (idlen ruutu 0). Koko mallitaulukko on
uroksen mitoissa (säkä 1,85 m harjan kanssa, lantio noin 0,2 m säkää alempana, kuono-peppu
2,64 m, sarvien kärkiväli 1,14 m); naaras on sama malli kerrottuna SC = 0,92 (säkä 1,69 m, 2,43 m) ja kapeammalla kaulalla,
pienemmällä harjalla ja kuvulla, ilman sarvia. Kaikki leikkeiden siirtymät ja
askelpituudet skaalautuvat samalla kertoimella.

Luut (29, kaikki deform): root, hips, spine, chest, neck1, neck2, head, jaw, ear_L/R,
tail, etujalat scapula/upperarm/forearm/frontcannon/fronthoof _L/_R, takajalat
thigh/shin/hindcannon/hindhoof _L/_R. Painot lasketaan skriptissä (korkeintaan 4
vaikuttajaa, normalisoitu).

Leikkeet (30 fps, paikallaan, ei juurisiirtymää eteen; jokaisen luun jokainen kanava
avaimitettu joka ruutuun; silmukoissa ensimmäinen ja viimeinen ruutu samat):
- idle       3,6 s silmukka: seisoo, märehtii, korvat ja häntä huiskivat.
- graze      3,0 s silmukka: syö matalasta pensaasta / varvikon latvoista, turpa noin
             0,7 m korkeudella (uros); hirvi on lehdensyöjä eikä ylety maahan ilman
             polvistumista, joten tämä on uskottavampi kuin pää maassa.
- alert      1,5 s: pää nousee korkealle, korvat eteen; viimeinen ruutu pidettävä.
- alert_loop 2,4 s silmukka samasta asennosta.
- walk       1,0 s silmukka: lateraalikäynti LH, LF, RH, RF; askel WALK_STRIDE m / kierros.
- trot       0,6 s silmukka: pakoravi diagonaalipareittain; askel TROT_STRIDE m / kierros.
- hit        0,4 s: säpsähdys, palaa idlen asentoon.
- death      1,8 s: polvet pettävät, kaatuu vasemmalle kyljelleen (+X), lepää (pidä viimeinen).

Ympäristömuuttujat: KALEVALA_ASSETS_OUT (vientikansio, oletus <repo>/assets; tiedosto
menee sen alikansioon animals/), KALEVALA_PREVIEW (kansio tarkistuskuville; jos
puuttuu, kuvia ei tehdä), KALEVALA_SEX (uros / naaras; oletus molemmat).
"""
import bpy, bmesh, math, os, json, struct
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler
from mathutils.kdtree import KDTree

_HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.path.join(os.getcwd(), "assets-src", "blender")
ROOT = os.path.dirname(os.path.dirname(_HERE))
OUT = os.path.join(os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(ROOT, "assets")), "animals")
PREVIEW_BASE = os.environ.get("KALEVALA_PREVIEW")
REF_TROT = os.environ.get("KALEVALA_REF_TROT")   # valinnainen referenssikuva trot-nauhan rinnalle
FPS = 30
TEX = 512

# =============================================================================
# Sukupuolikohtaiset parametrit (configure asettaa globaalit)
# =============================================================================
SEXES = {
    "uros": dict(name="hirvi_uros", sc=1.0, antlers=True, bell=0.27, mane=1.0, neck_w=1.0, neck_d=0.0, head_w=1.0,
                 colors=dict(body="#6c5e4c", flank="#7e705c", belly="#4a4036", saddle="#847662", mane="#3a3229",
                             face="#645a4c", muzzle="#8c8270", nose="#423a32", lip="#312a23", leg="#5f5548", pale="#9a9288",
                             hoof="#191715", ear="#625849", earin="#948a7a", eye="#080706", glint="#ffffff",
                             bell="#4a4036", tail="#6c5e4c", ant0="#4a3a29", ant1="#9e8767", ant2="#e9e1cf")),
    "naaras": dict(name="hirvi_naaras", sc=0.92, antlers=False, bell=0.07, mane=0.65, neck_w=0.86, neck_d=0.035, head_w=0.94,
                   colors=dict(body="#7a7268", flank="#8a8278", belly="#5a534b", saddle="#938b81", mane="#443e37",
                               face="#766e64", muzzle="#a0978c", nose="#48423c", lip="#36312c", leg="#6a625a", pale="#aaa296",
                               hoof="#1a1816", ear="#766e66", earin="#aaa298", eye="#080706", glint="#ffffff",
                               bell="#5a534b", tail="#7a7268", ant0="#4a3a29", ant1="#9e8767", ant2="#e9e1cf")),
}
SEX = "uros"
NAME = "hirvi_uros"
SC = 1.0
PAR = SEXES["uros"]
PREVIEW = None

# --- Rungon, kaulan ja pään profiili (uroksen mitoissa) ------------------------
# Renkaat takaa (+Y, peppu) eteen (-Y, turpa): y, yläreuna z, alareuna z, puolileveys,
# muotoeksponentti (2 ellipsi), selkäharja (huippuverteksin nosto), leveimmän kohdan korkeus
BASE_RINGS = [
    (1.140, 1.500, 1.330, 0.040, 2.0, 0.000, 0.60),   # hännän tyvi (lautanen laskee lantiosta)
    (1.132, 1.528, 1.240, 0.120, 1.8, 0.000, 0.55),   # takapinta: pakarat (HAM_D) alas kintereen suuntaan
    (1.115, 1.552, 1.205, 0.180, 1.9, 0.000, 0.45),
    (1.080, 1.572, 1.190, 0.215, 2.0, 0.000, 0.40),
    (1.020, 1.592, 1.183, 0.232, 2.1, 0.000, 0.40),
    (0.920, 1.615, 1.180, 0.240, 2.2, 0.000, 0.42),   # lautanen
    (0.780, 1.638, 1.195, 0.245, 2.3, 0.002, 0.46),   # lantio, kupeen poimu edessä
    (0.600, 1.658, 1.140, 0.262, 2.3, 0.005, 0.50),   # lanne
    (0.300, 1.680, 1.050, 0.295, 2.3, 0.008, 0.50),
    (-0.020, 1.722, 0.995, 0.302, 2.3, 0.016, 0.52),  # kylkiluut
    (-0.260, 1.795, 0.975, 0.288, 2.3, 0.034, 0.56),
    (-0.450, 1.812, 0.972, 0.262, 2.2, 0.042, 0.58),  # säkä (lapakyttyrä)
    (-0.610, 1.772, 1.020, 0.230, 2.1, 0.048, 0.60),  # lavan etureuna
    (-0.730, 1.700, 1.130, 0.192, 2.0, 0.050, 0.60),  # rintakehän etuosa, kaulan tyvi
    (-0.830, 1.650, 1.240, 0.172, 2.0, 0.050, 0.55),  # lyhyt paksu kaula
    (-0.930, 1.660, 1.320, 0.150, 2.0, 0.042, 0.55),  # kurkku
    (-1.000, 1.706, 1.380, 0.130, 2.0, 0.020, 0.55),  # takaraivo, korvat
    (-1.080, 1.708, 1.380, 0.125, 2.0, 0.000, 0.55),  # sarvien tyvi
    (-1.170, 1.672, 1.360, 0.110, 2.1, 0.000, 0.55),  # silmät
    (-1.270, 1.616, 1.330, 0.095, 2.2, 0.000, 0.55),  # kuono
    (-1.360, 1.574, 1.300, 0.098, 2.3, 0.000, 0.55),  # nenäkyttyrä
    (-1.440, 1.530, 1.280, 0.090, 2.4, 0.000, 0.55),
    (-1.495, 1.470, 1.272, 0.074, 2.4, 0.000, 0.48),
    (-1.530, 1.400, 1.290, 0.048, 2.4, 0.000, 0.48),  # riippuhuuli
]
# Reisilihakset ovat rungon pintaa: renkaan alapuoli venyy kahdeksi lohkoksi (keskellä x = ±HAM_X)
# syvyydellä HAM_D(y), keskellä haarojen väli. Lohkot painotetaan reisiluihin (body_weights).
# Lohkon alapinta laskee taaksepäin ja jatkuu takareunasta säären taakse (ei vaakahyllyä).
HAM_D = [(0.58, 0.0), (0.66, 0.07), (0.74, 0.14), (0.82, 0.19), (0.92, 0.24), (1.00, 0.28), (1.05, 0.27),
         (1.09, 0.20), (1.115, 0.09), (1.132, 0.025), (1.14, 0.0)]
HAM_X = 0.165          # lohkon keskikohta: jalka lähtee lohkon alta, takaa katsottuna U eikä V
HAM_W = 0.16           # lohkon puolileveys x-suunnassa (ulkoseinä jatkaa kylkeä alas)
HAM_MID = 0.15         # haarojen välin syvyys suhteessa lohkoon (pakaravako)


def ham_depth(y):
    if y <= HAM_D[0][0] or y >= HAM_D[-1][0]:
        return 0.0
    for (y0, d0), (y1, d1) in zip(HAM_D, HAM_D[1:]):
        if y <= y1:
            return d0 + (d1 - d0) * _sst(y0, y1, y)
    return 0.0


def ham_bump(x):
    if abs(x) >= HAM_X:
        return max(0.0, 1.0 - ((abs(x) - HAM_X) / HAM_W) ** 4)
    return HAM_MID + (1 - HAM_MID) * max(0.0, 1.0 - ((HAM_X - abs(x)) / HAM_X) ** 3)


# Pään muunnos: taulukon pää (y < HEAD_Y0) lyhennetään kertoimella HEAD_K ja pää ja kaula
# nostetaan (HEAD_RAISE, kasvaa kaulan tyvestä takaraivoon), jolloin päälaki on lähes säkälinjassa.
HEAD_Y0, HEAD_K, HEAD_RAISE = -0.95, 0.90, 0.12


def _sst(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def hy(y):
    return y if y > HEAD_Y0 else HEAD_Y0 + (y - HEAD_Y0) * HEAD_K


def hz(y):
    return HEAD_RAISE * _sst(-0.62, -1.0, y)


def hy_inv(y):
    return y if y > HEAD_Y0 else HEAD_Y0 + (y - HEAD_Y0) / HEAD_K


def HM(y, z, k=0.87):
    """Taulukon (alkuperäisen) pään/kaulan piste -> muunnettu (y, z)."""
    return (hy(y), z + k * hz(y))


def orig(p):
    yo = hy_inv(p.y)
    return Vector((p.x, yo, p.z - 0.87 * hz(yo)))
RINGS = list(BASE_RINGS)
RING_SUB = 2
SEGS = 30
LSEG = 12

# --- Jalat (y, z); x vakio per jalka ----------------------------------------
FRONT_X, HIND_X = 0.150, 0.145
FRONT = [(-0.30, 1.62), (-0.62, 1.22), (-0.44, 0.98), (-0.46, 0.53), (-0.44, 0.15), (-0.56, 0.0)]
#        lavan yläpää    olkanivel     kyynärpää     ranne ("polvi") vuohisnivel   sorkan kärki
HIND = [(0.86, 1.40), (0.68, 1.02), (0.95, 0.62), (0.91, 0.15), (0.79, 0.0)]
#        lonkka        polvi         kinner        vuohisnivel   sorkan kärki
# Putken renkaat: (väli, t välin sisällä, puolileveys x, puolisyvyys, siirto taaksepäin[, vaakatason osuus h])
FRONT_TUBE = [(1, -0.15, 0.080, 0.115, 0.0), (1, 0.45, 0.082, 0.115, 0.0), (2, 0.0, 0.080, 0.100, 0.0),
              (2, 0.30, 0.072, 0.082, 0.0), (2, 0.65, 0.052, 0.058, 0.0), (2, 0.88, 0.043, 0.048, 0.0),
              (3, 0.0, 0.046, 0.052, 0.004), (3, 0.18, 0.037, 0.041, 0.0), (3, 0.60, 0.031, 0.035, 0.0),
              (3, 0.90, 0.035, 0.040, 0.004), (4, 0.0, 0.039, 0.045, 0.006), (4, 0.32, 0.034, 0.038, 0.0),
              (4, 0.62, 0.037, 0.036, 0.0)]
# Takajalan ylärenkaat ovat vaakaleikkeitä (6. arvo h = 1); reisi on rungon lohkon sisällä, putki näkyy polvesta alas.
HIND_TUBE = [(0, -0.25, 0.030, 0.060, 0.035, 1.0), (0, 0.25, 0.040, 0.080, 0.110, 1.0), (0, 0.65, 0.050, 0.100, 0.140, 1.0),
             (1, 0.0, 0.062, 0.170, 0.190, 1.0), (1, 0.30, 0.075, 0.170, 0.120, 1.0), (1, 0.62, 0.056, 0.115, 0.043, 0.5),
             (1, 0.86, 0.047, 0.056, 0.012), (2, 0.0, 0.045, 0.062, 0.020), (2, 0.15, 0.036, 0.045, 0.006),
             (2, 0.60, 0.031, 0.036, 0.0), (2, 0.90, 0.035, 0.040, 0.004), (3, 0.0, 0.039, 0.045, 0.006),
             (3, 0.32, 0.034, 0.038, 0.0), (3, 0.62, 0.037, 0.036, 0.0)]
HOOF_L, HOOF_W = 0.135, 0.054          # sorkan pohjan pituus ja puolileveys

# --- Pää ---------------------------------------------------------------------
EAR_Y, EAR_A = hy(-0.985), 0.98          # korvan tyvi: renkaan y ja kulma (0 = päälaki)
EAR_LEN = 0.27
EAR_DIR = (0.88, 0.36, 0.30)         # vasen korva (x peilataan): ulos, taakse, ylös
EYE_Y, EYE_A, EYE_R = hy(-1.150), 1.22, 0.019
ANT_Y, ANT_A = hy(-1.050), 0.62          # sarven tyvi kallon sivulla
BELL_TOP = Vector((0.0, hy(-0.975), 1.42 + 0.75 * hz(-0.975)))

# --- Liikkeet ----------------------------------------------------------------
WALK_N, WALK_STRIDE_D = 30, 1.45       # 1,0 s, askelpituus uroksen mitoissa
TROT_N, TROT_STRIDE_D = 18, 3.30       # 0,6 s
KS = 0.30                              # lavan kierto rad / rad jalan heilahduksesta
KC = {"front": 1.0, "hind": 0.8}       # säären (cannon) seuraa jalkapylvään kulmaa


def V(x, y, z):
    return Vector((x, y, z)) * SC


# =============================================================================
# Apufunktiot
# =============================================================================
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


C = {}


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
    if c > 0 and ridge > 0:
        z += ridge * c ** 30          # harja: vain selkälinjan verteksit ja naapurit nousevat
    if c < 0:
        d = ham_depth(y)
        if d > 0:
            z -= d * ham_bump(x) * ss(0.0, 0.4, -c)   # ulkoseinä jatkuu suoraan alas
    return Vector((x, y, z))


def surf(y, a):
    return sect(ring_at_y(y), a)


def surf_normal(y, a):
    p = surf(y, a)
    da = surf(y, a + 0.01) - surf(y, a - 0.01)
    dy = surf(y + 0.004, a) - surf(y - 0.004, a)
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
# Painot (uroksen mitoissa)
# =============================================================================
# Nivelrajat: (y0, z0, kallistus dy/dz, puolileveys)
JOINT_PLANES = [(0.40, 1.50, 0.0, 0.22), (-0.12, 1.50, 0.0, 0.20), (-0.68, 1.40, 0.0, 0.07),
                (-0.85, 1.46, 0.20, 0.06), (-1.00, 1.57, 0.35, 0.05)]
SPINE_CHAIN = ["hips", "spine", "chest", "neck1", "neck2", "head"]


def spine_weights(p):
    po = orig(p)
    fs = []
    for (y0, z0, k, h) in JOINT_PLANES:
        yb = y0 + k * (po.z - z0)
        fs.append(ss(-h, h, yb - po.y))
    w = {}
    for i, b in enumerate(SPINE_CHAIN):
        a = fs[i - 1] if i > 0 else 1.0
        c = (1 - fs[i]) if i < len(fs) else 1.0
        w[b] = a * c
    hd = w["head"]
    if hd > 0.0:
        r = ring_at_y(p.y)
        zm = r[2] + 0.33 * (r[1] - r[2])          # suun linja
        kj = ss(-1.10, -1.19, po.y) * (1 - ss(zm - 0.02, zm + 0.02, p.z))
        w["jaw"] = hd * kj
        w["head"] = hd * (1 - kj)
    return w


def body_weights(p):
    w = spine_weights(p)
    legw = {}
    for s, sx in (("L", 1), ("R", -1)):
        if p.x * sx < 0.03:
            continue
        segs = [("scapula_" + s, p3(sx * FRONT_X, FRONT[0]), p3(sx * FRONT_X, FRONT[1]), 0.20, 0.30),
                ("upperarm_" + s, p3(sx * FRONT_X, FRONT[1]), p3(sx * FRONT_X, FRONT[2]), 0.16, 0.45),
                ("thigh_" + s, p3(sx * HIND_X, HIND[0]), p3(sx * HIND_X, HIND[1]), 0.24, 0.55)]
        for b, a, c, R, wmax in segs:
            d = seg_dist(p, a, c)
            if d < R:
                legw[b] = max(legw.get(b, 0.0), wmax * (1 - d / R) ** 1.5)
    hd = ham_depth(p.y)
    if hd > 0:                                   # pakaralohko seuraa reittä
        hf = ss(1.40, 1.08, p.z) * min(1.0, hd / 0.12)
        sx = max(-1.0, min(1.0, p.x / 0.10))
        for s, f in (("L", (1 + sx) / 2), ("R", (1 - sx) / 2)):
            if hf * f > 0:
                th = 0.9 * hf * f
                sh = 0.4 * th * ss(1.02, 0.92, p.z)        # alin osa seuraa osin säärtä
                legw["thigh_" + s] = max(legw.get("thigh_" + s, 0.0), th - sh)
                legw["shin_" + s] = sh
    dt = (p - Vector((0, 1.10, 1.50))).length
    if dt < 0.09:
        legw["tail"] = 0.30 * (1 - dt / 0.09)
    tot = sum(legw.values())
    cap = max(0.55, sum(v for k, v in legw.items() if k[:5] in ("thigh", "shin_")) if hd > 0 else 0.55)
    cap = min(cap, 0.9)
    if tot > cap:
        legw = {k: v * cap / tot for k, v in legw.items()}
        tot = cap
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
UV_WHITE = (0.5, 0.996)   # tekstuurin tasavalkoinen kaistale (silmät, sorkat, sarvet)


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


def ellipsoid(mb, c, r, w, zone, segs=8, rings=5, uvfn=None, attr=None):
    def P(el, az):
        return c + Vector((r[0] * math.cos(el) * math.cos(az), r[1] * math.cos(el) * math.sin(az), r[2] * math.sin(el)))
    uvf = uvfn or (lambda el, az: UV_WHITE)
    top = mb.vert(P(math.pi / 2, 0), w, attr)
    bot = mb.vert(P(-math.pi / 2, 0), w, attr)
    rows, els = [], []
    for j in range(1, rings):
        el = math.pi / 2 - math.pi * j / rings
        els.append(el)
        rows.append([mb.vert(P(el, 2 * math.pi * k / segs), w, attr) for k in range(segs)])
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


def tube(mb, centers, frames, radii, w_list, zone, attr_fn, segs=8, cap0=True, cap1=True, smooth=True, uv=None):
    """Yleinen putki: centers[i], frames[i] = (a1, a2) poikkileikkauksen akselit, radii[i] = (r1, r2).
    uv = (u0, du, [v_i]) antaa turkkitekstuurin UV:t (muuten tekstuurin valkoinen kaistale)."""
    rings = []
    for i, c in enumerate(centers):
        a1, a2 = frames[i]
        r1, r2 = radii[i]
        rings.append([mb.vert(c + a1 * (r1 * math.cos(2 * math.pi * k / segs)) + a2 * (r2 * math.sin(2 * math.pi * k / segs)),
                              w_list[i], attr_fn(i)) for k in range(segs)])
    for j in range(len(rings) - 1):
        for k in range(segs):
            k1 = (k + 1) % segs
            fu = None
            if uv:
                u0, du, vv = uv
                ua, ub = u0 + du * k / segs, u0 + du * (k + 1) / segs
                fu = [(ua, vv[j]), (ub, vv[j]), (ub, vv[j + 1]), (ua, vv[j + 1])]
            mb.face((rings[j][k], rings[j][k1], rings[j + 1][k1], rings[j + 1][k]), zone, smooth, fu)
    if cap0:
        c0 = mb.vert(centers[0], w_list[0], attr_fn(0))
        for k in range(segs):
            mb.face((rings[0][(k + 1) % segs], rings[0][k], c0), zone, smooth)
    if cap1:
        c1 = mb.vert(centers[-1], w_list[-1], attr_fn(len(centers) - 1))
        for k in range(segs):
            mb.face((rings[-1][k], rings[-1][(k + 1) % segs], c1), zone, smooth)
    return rings


# --- Osat --------------------------------------------------------------------
def body_v(y):
    y_rear, y_nose = RINGS[0][0], RINGS[-1][0]
    return 0.02 + 0.72 * (y_rear - y) / (y_rear - y_nose)


def build_body(mb):
    n = len(RINGS)
    us = [k / RING_SUB for k in range((n - 1) * RING_SUB + 1)]
    rings, vs = [], []
    for u in us:
        r = ring_at_u(u)
        ring = []
        for k in range(SEGS):
            a = 2 * math.pi * k / SEGS
            p = sect(r, a)
            ring.append(mb.vert(p, body_weights(p), ("body", a)))
        rings.append(ring)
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
    r0 = ring_at_u(0)
    cp = Vector((0, r0[0] + 0.02, (r0[1] + r0[2]) / 2))
    c0 = mb.vert(cp, body_weights(cp), ("body", math.pi / 2))
    for k in range(SEGS):
        mb.face((rings[0][(k + 1) % SEGS], rings[0][k], c0), "body", True, [(0.5, 0.012)] * 3)
    rl = ring_at_u(n - 1)
    ctr = Vector((0, rl[0] - 0.012, rl[2] + (rl[1] - rl[2]) * 0.45))
    cc = mb.vert(ctr, body_weights(ctr), ("body", math.pi / 2))
    for k in range(SEGS):
        mb.face((rings[-1][k], cc, rings[-1][(k + 1) % SEGS]), "body", True, [(0.5, 0.75)] * 3)


UV_M = 3.0   # metriä per UV-yksikkö raajoissa (sama tiheys kuin rungossa)


def leg_def(kind, side):
    sx = 1 if side == "L" else -1
    if kind == "front":
        return FRONT, FRONT_TUBE, sx * FRONT_X, [b + "_" + side for b in ("scapula", "upperarm", "forearm", "frontcannon", "fronthoof")], "chest"
    return HIND, HIND_TUBE, sx * HIND_X, [b + "_" + side for b in ("thigh", "shin", "hindcannon", "hindhoof")], "hips"


def build_leg(mb, kind, side):
    sx = 1 if side == "L" else -1
    pts, tube_def, x, bones, par = leg_def(kind, side)
    P = [Vector(p) for p in pts]
    LS = LSEG
    rings, ctrs, tans, ws = [], [], [], []
    nr = len(tube_def)
    cum, prev, prev_n = 0.0, None, None
    for ri, row in enumerate(tube_def):
        i, t, rx, ry, back = row[:5]
        h = row[5] if len(row) > 5 else 0.0
        a, b = P[i], P[i + 1]
        c = a + (b - a) * t
        td = (b - a).normalized()
        if t == 0 and i > 0:
            td = ((a - P[i - 1]).normalized() + td).normalized()
        nrm = Vector((-td.y, td.x))
        bk = nrm if nrm.x >= 0 else -nrm             # tason normaali taaksepäin (+y)
        if prev_n is not None and nrm.dot(prev_n) < 0:
            nrm = -nrm                 # jatkuva kehys: renkaat eivät kierry nivelissä
        elif prev_n is None:
            nrm = bk
        if h > 0:                      # renkaan taso kohti vaakaleikettä (reisilihas)
            b2 = (bk * (1 - h) + Vector((1.0, 0.0)) * h).normalized()
            nrm = b2 if nrm.dot(bk) > 0 else -b2
            bk = b2
        prev_n = nrm.copy()
        c = c + bk * back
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
            an = math.pi + 2 * math.pi * k / LS       # k = 0 sisäpuolella (sauma piiloon)
            o2 = nrm * (ry * math.sin(an))
            ring.append(mb.vert((x + sx * rx * math.cos(an), c.x + o2.x, c.y + o2.y), w, ("leg", kind, ri / (nr - 1))))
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
    c0 = mb.vert(ctrs[0] - tans[0] * 0.04, ws[0], ("leg", kind, 0.0))
    c1 = mb.vert(ctrs[-1] + tans[-1] * 0.01, ws[-1], ("leg", kind, 1.0))
    vl = rings[-1][1]
    for k in range(LS):
        k1 = (k + 1) % LS
        mb.face((rings[0][0][k1], rings[0][0][k], c0), "leg", True, [(U0, 0.06)] * 3)
        mb.face((rings[-1][0][k], rings[-1][0][k1], c1), "leg", True, [(U0, vl + 0.01)] * 3)
    build_hoof(mb, x, P[-2], P[-1], bones[-1])


def build_hoof(mb, x, F, T, bone):
    """Sorkkakuori: litteä pohja z = 0 kärjestä kantaan, kuori kapenee vuohisnivelen suuntaan."""
    w = {bone: 1.0}
    N = 12
    yc = T.x + HOOF_L * 0.5
    sole = []
    top = []
    zt = 0.068
    tt = (F.y - zt) / (F.y - T.y)
    ct = F + (T - F) * tt + Vector((0.026, 0.0))
    for k in range(N):
        ph = 2 * math.pi * k / N
        cph, sph = math.cos(ph), math.sin(ph)
        ly = -HOOF_L * 0.5 * cph
        lx = HOOF_W * sph * (1 - 0.22 * max(0.0, cph))
        if k == 0:
            ly += 0.016                                  # sorkkien väli kärjessä
        sole.append(mb.vert((x + lx, yc + ly, 0.0), w, ("hoof", 0.0)))
        top.append(mb.vert((x + 0.80 * HOOF_W * sph, ct.x - 0.043 * cph, zt + 0.010 * cph), w, ("hoof", 1.0)))
    cs = mb.vert((x, yc, 0.0), w, ("hoof", 0.0))
    ctp = mb.vert((x, ct.x, zt + 0.004), w, ("hoof", 1.0))
    for k in range(N):
        k1 = (k + 1) % N
        mb.face((sole[k], sole[k1], top[k1], top[k]), "hoof", False)
        mb.face((sole[k1], sole[k], cs), "hoof", False)
        mb.face((top[k], top[k1], ctp), "hoof", False)


def ear_frame(s):
    p, n = surf_normal(EAR_Y, s * EAR_A)
    base = p - n * 0.012
    d = Vector((s * EAR_DIR[0], EAR_DIR[1], EAR_DIR[2])).normalized()
    f0 = Vector((s * 0.25, -1.0, 0.35))
    f = (f0 - d * f0.dot(d)).normalized()       # koveran puolen suunta (eteen)
    wax = d.cross(f).normalized()
    return base, d, f, wax


def ear_center(base, d, f, tt):
    return base + d * (EAR_LEN * tt) - f * (0.035 * tt * tt)


def build_ears(mb):
    TT = [0.0, 0.14, 0.30, 0.48, 0.66, 0.82, 0.93]
    HW = [0.034, 0.053, 0.064, 0.068, 0.061, 0.045, 0.023]
    CD = [0.018, 0.022, 0.025, 0.023, 0.018, 0.011, 0.005]
    TH = 0.007
    WS = [-1.0, -0.5, 0.0, 0.5, 1.0]
    for s in (1, -1):
        side = "L" if s > 0 else "R"
        eb = "ear_" + side
        base, d, f, wax = ear_frame(s)
        loops = []
        for j, tt in enumerate(TT):
            c = ear_center(base, d, f, tt)
            w = {"head": 0.45, eb: 0.55} if tt <= 0.0 else ({"head": 0.1, eb: 0.9} if tt < 0.2 else {eb: 1.0})
            hw, cd = HW[j], CD[j]
            th = TH * (1.6 if tt < 0.2 else 1.0)
            loop = []
            for wv in WS:
                bow = cd * (1 - wv * wv)
                loop.append(mb.vert(c + wax * (wv * hw) - f * (bow + th), w, ("ear", tt, wv, False)))
            for wv in reversed(WS):
                bow = cd * (1 - wv * wv)
                loop.append(mb.vert(c + wax * (wv * hw * 0.92) - f * bow, w, ("ear", tt, wv, True)))
            loops.append((loop, tt))
        tip = mb.vert(ear_center(base, d, f, 1.0) - f * 0.004, {eb: 1.0}, ("ear", 1.0, 0.0, False))
        m = len(loops[0][0])

        def zone_of(k):
            return "ear_in" if 5 <= k < 9 else "ear_out"

        def uvk(k, tt):
            return (0.32 + (k / m - 0.5) * 0.22 / UV_M, 0.06 + tt * EAR_LEN / UV_M)
        for j in range(len(loops) - 1):
            (la, ta), (lb, tb) = loops[j], loops[j + 1]
            for k in range(m):
                k1 = (k + 1) % m
                mb.face((la[k], la[k1], lb[k1], lb[k]), zone_of(k), True,
                        [uvk(k, ta), uvk(k + 1, ta), uvk(k + 1, tb), uvk(k, tb)])
        lt, tlast = loops[-1]
        for k in range(m):
            mb.face((lt[k], lt[(k + 1) % m], tip), zone_of(k), True, [uvk(k, tlast), uvk(k + 1, tlast), uvk(m / 2, 1.0)])
        cb = mb.vert(base - d * 0.02, {"head": 0.45, eb: 0.55}, ("ear", 0.0, 0.0, False))
        l0 = loops[0][0]
        for k in range(m):
            mb.face((l0[(k + 1) % m], l0[k], cb), "ear_out", True, [uvk(m / 2, 0.0)] * 3)


def build_head_parts(mb):
    for s in (1, -1):
        p, n = surf_normal(EYE_Y, s * EYE_A)
        c = p - n * 0.006
        ellipsoid(mb, c, (EYE_R, EYE_R * 1.25, EYE_R * 0.9), {"head": 1.0}, "eye", segs=8, rings=5)
        g = c + (n * 0.92 + Vector((0, -0.25, 0.35))).normalized() * (EYE_R * 0.95)
        ellipsoid(mb, g, (0.0035, 0.0035, 0.0035), {"head": 1.0}, "glint", segs=4, rings=3)


def build_tail(mb):
    """Lyhyt riippuva häntä (noin 0,08 m näkyvissä), turkin väri."""
    ctrs = [Vector((0, 1.100, 1.505)), Vector((0, 1.140, 1.480)), Vector((0, 1.160, 1.440)),
            Vector((0, 1.166, 1.405)), Vector((0, 1.166, 1.388))]
    rad = [(0.040, 0.046), (0.040, 0.044), (0.034, 0.036), (0.022, 0.024), (0.008, 0.008)]
    ws = [{"hips": 0.5, "tail": 0.5}, {"tail": 0.9, "hips": 0.1}, {"tail": 1.0}, {"tail": 1.0}, {"tail": 1.0}]
    frames = []
    for i, c in enumerate(ctrs):
        d = (ctrs[min(i + 1, 4)] - ctrs[max(i - 1, 0)]).normalized()
        a2 = Vector((1, 0, 0)).cross(d).normalized()
        frames.append((Vector((1, 0, 0)), a2))
    vv = [0.40 + 0.06 * i for i in range(5)]
    tube(mb, ctrs, frames, rad, ws, "tail", lambda i: ("tail", i / 4), segs=8, cap0=True, cap1=True, uv=(0.4, 0.06, vv))


def build_bell(mb):
    """Kupu: kurkkuun kiinnittyvä paksuhko karvainen riippuläppä (uroksella iso, naaraalla pieni),
    painotettu kaulaan, jotta se ei käänny pään mukana kuin parta."""
    L = PAR["bell"]
    if L <= 0:
        return
    big = L > 0.15
    ts = [0.0, 0.20, 0.42, 0.64, 0.84, 1.0]
    ctrs, frames, radii, ws, vv = [], [], [], [], []
    top = BELL_TOP
    for t in ts:
        ctrs.append(top + Vector((0, -0.02 * t - 0.05 * t * t, -(0.07 + L) * t)))
        frames.append((Vector((1, 0, 0)), Vector((0, 1, 0))))
        sc = 1.0 if big else 0.75
        tw = 1 - 0.80 * t ** 1.3                     # kapenee alaspäin tupsuksi
        radii.append((sc * (0.046 * tw + 0.008), sc * (0.080 * tw + 0.010)))
        ws.append({"neck2": 0.9, "neck1": 0.1})
        vv.append(0.45 + 0.10 * t)
    tube(mb, ctrs, frames, radii, ws, "bell", lambda i: ("bell", ts[i]), segs=10, cap0=True, cap1=True, uv=(0.30, 0.10, vv))


def build_antlers(mb):
    """Lapiosarvet: sarvenjuuret kallon sivuilla, lyhyt varsi ja leveä, paksu (2-4 cm),
    pyöreäreunainen lapio, joka avautuu sivuille lähes vaakatasoon kupeiksi (kovera puoli
    ylös ja hieman eteen); piikit lapion ulkoreunassa, otsapiikki eteen."""
    W = {"head": 1.0}
    for s in (1, -1):
        p, n = surf_normal(ANT_Y, s * ANT_A)
        B0 = p - n * 0.015
        O = B0 + Vector((s * 0.100, -0.012, 0.035))
        bd = (O - B0).normalized()
        a1 = Vector((0, 1, 0))
        a1 = (a1 - bd * a1.dot(bd)).normalized()
        a2 = bd.cross(a1).normalized()
        bc = [B0 - bd * 0.03, B0 + bd * 0.012, B0 + bd * 0.028, B0 + (O - B0) * 0.6, O + bd * 0.02]
        br = [(0.036, 0.036), (0.050, 0.050), (0.040, 0.040), (0.036, 0.033), (0.034, 0.028)]
        bf = [0.0, 0.02, 0.05, 0.12, 0.18]
        tube(mb, bc, [(a1, a2)] * 5, br, [W] * 5, "antler", lambda i: ("antler", bf[i]), segs=8)
        D = Vector((s * 1.0, -0.10, 0.08)).normalized()
        W0 = Vector((0.0, 0.85, 0.53))
        Wd = (W0 - D * W0.dot(D)).normalized()
        Nn = D.cross(Wd).normalized()
        if Nn.z < 0:
            Nn = -Nn
        L = 0.31
        NS, NW = 6, 5

        def wr(u):
            return -0.055 - 0.07 * u, 0.035 + 0.15 * u ** 0.8

        def mid(u, v):
            w0, w1 = wr(u)
            w = w0 + (w1 - w0) * v
            ac = 2 * v - 1
            cup = 0.040 * u * u + 0.040 * ac * ac * u
            return O + D * (L * u) + Wd * w + Nn * cup

        def thick(u, v):
            ac = 2 * v - 1
            return (0.040 - 0.016 * u) * (0.65 + 0.35 * (1 - ac * ac))
        cen = mid(0.5, 0.5)
        grid = {}
        for i in range(NS):
            u = i / (NS - 1)
            for j in range(NW):
                v = j / (NW - 1)
                m = mid(u, v)
                f = 0.20 + 0.45 * u
                th = thick(u, v)
                grid[(i, j, 1)] = mb.vert(m + Nn * (th / 2), W, ("antler", f))
                grid[(i, j, -1)] = mb.vert(m - Nn * (th / 2), W, ("antler", f))
                if i in (0, NS - 1) or j in (0, NW - 1):
                    ow = m - cen
                    ow = (ow - Nn * ow.dot(Nn)).normalized()
                    grid[(i, j, 0)] = mb.vert(m + ow * (th * 0.55), W, ("antler", f))   # pyöristetty reuna
        for i in range(NS - 1):
            for j in range(NW - 1):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                mb.face([grid[a + (1,)] for a in q], "antler", True)
                mb.face([grid[a + (-1,)] for a in reversed(q)], "antler", True)
        bnd = [(0, j) for j in range(NW)] + [(i, NW - 1) for i in range(1, NS)] + \
              [(NS - 1, j) for j in range(NW - 2, -1, -1)] + [(i, 0) for i in range(NS - 2, 0, -1)]
        for k in range(len(bnd)):
            a, b = bnd[k], bnd[(k + 1) % len(bnd)]
            mb.face((grid[a + (1,)], grid[b + (1,)], grid[b + (0,)], grid[a + (0,)]), "antler", True)
            mb.face((grid[a + (0,)], grid[b + (0,)], grid[b + (-1,)], grid[a + (-1,)]), "antler", True)
        Z = Vector((0, 0, 1))
        Fw = Vector((0, -1, 0))
        tines = [(1.0, 0.06, D * 0.70 + Z * 0.45 + Fw * 0.35, 0.120),
                 (1.0, 0.32, D * 0.80 + Z * 0.55, 0.130),
                 (1.0, 0.58, D * 0.70 + Z * 0.65, 0.130),
                 (1.0, 0.84, D * 0.55 + Z * 0.70 + Wd * 0.20, 0.120),
                 (0.82, 1.0, D * 0.30 + Z * 0.75 + Wd * 0.40, 0.110),
                 (0.58, 1.0, Z * 0.75 + Wd * 0.55, 0.090),
                 (0.45, 0.0, Fw * 0.80 + Z * 0.40 + D * 0.30, 0.110)]   # otsapiikki eteen
        for u, v, dr, ln in tines:
            dr = dr.normalized()
            base = mid(u, v)
            du = (mid(min(1.0, u + 0.02), v) - mid(max(0.0, u - 0.02), v))
            dv = (mid(u, min(1.0, v + 0.02)) - mid(u, max(0.0, v - 0.02)))
            tg = (du if v in (0.0, 1.0) else dv)          # reunan suuntainen tangentti
            tg = (tg - dr * tg.dot(dr)).normalized()
            nb = dr.cross(tg).normalized()
            r1, r2 = 0.028, thick(u, v) * 0.48
            c0 = base - dr * 0.02
            cm = base + dr * (0.5 * ln) + Z * 0.012
            ct = base + dr * ln + Z * 0.02
            tube(mb, [c0, base + dr * 0.012, cm, ct], [(tg, nb)] * 4, [(r1, r2), (r1 * 0.95, r2 * 0.95), (r1 * 0.55, r2 * 0.75), (0.004, 0.003)],
                 [W] * 4, "antler", lambda i, u=u: ("antler", [0.55 + 0.2 * u, 0.6 + 0.2 * u, 0.82, 1.0][i]), segs=6, cap0=True, cap1=True)


# --- Värit (koordinaatit uroksen mitoissa) ----------------------------------
def body_colour(p, a):
    r = ring_at_y(p.y)
    top, bot = r[1], r[2]
    h = (p.z - bot) / max(1e-4, top - bot)
    y = orig(p).y
    side = abs(math.sin(a))
    c = C["body"]
    fl = side ** 1.5 * ss(0.95, 0.45, h) * ss(0.80, 0.50, y) * (1 - ss(-0.62, -0.85, y))
    c = mix(c, C["flank"], 0.65 * fl)
    sad = max(0.0, math.cos(a)) ** 2 * ss(0.55, 0.85, h) * ss(-0.40, -0.05, y) * (1 - ss(0.95, 1.12, y))
    c = mix(c, C["saddle"], 0.8 * sad)                 # vaaleampi, harmaampi satula selässä
    hamo = ss(0.02, 0.10, ham_depth(p.y)) * ss(0.08, 0.16, abs(p.x))       # pakaran ulkopinta ei ole vatsaa
    c = mix(c, C["belly"], ss(0.25, 0.06, h) * (1 - ss(-0.9, -1.0, y)) * (1 - hamo))
    mane = max(0.0, math.cos(a)) ** 14 * ss(-0.10, -0.32, y) * (1 - ss(-0.97, -1.03, y))
    c = mix(c, C["mane"], 0.9 * mane)
    c = mix(c, C["face"], ss(-0.97, -1.06, y))
    c = mix(c, C["muzzle"], ss(-1.18, -1.33, y) * (0.55 + 0.45 * ss(0.75, 0.35, h)))
    nos = gauss(y, -1.445, 0.030) * gauss(h, 0.56, 0.13) * ss(0.025, 0.05, abs(p.x))
    c = mix(c, C["nose"], 0.85 * nos)
    lip = ss(-1.47, -1.51, y) * (1 - ss(0.25, 0.55, h))
    c = mix(c, C["lip"], 0.6 * lip)
    mouth = ss(-1.22, -1.32, y) * gauss(h, 0.30, 0.05) * ss(0.02, 0.05, abs(p.x))
    c = mix(c, C["lip"], 0.75 * mouth)
    c = mix(c, C["mane"], 0.35 * ss(0.85, 0.98, h) * gauss(y, -1.10, 0.06))   # otsa tummempi
    return c


def leg_colour(p, kind):
    z = p.z
    hi, lo = (0.80, 0.56) if kind == "front" else (0.88, 0.62)
    c = mix(C["body"], C["leg"], ss(1.05, 0.85, z))
    c = mix(c, C["pale"], ss(hi, lo, z))
    c = mix(c, C["leg"], 0.25 * ss(0.12, 0.04, z))      # vuohisnivelen alla hieman tummempi
    return c


def colour(zone, p, attr):
    if zone == "eye":
        return C["eye"]
    if zone == "glint":
        return C["glint"]
    if zone == "hoof":
        return mix(C["hoof"], (0.03, 0.028, 0.026), 0.3 * (1 - attr[1]))
    if zone == "tail":
        return mix(C["flank"], C["body"], 0.5 + 0.4 * attr[1])
    if zone == "bell":
        return mix(C["body"], C["mane"], 0.25 + 0.35 * attr[1])
    if zone == "antler":
        f = attr[1]
        c = mix(C["ant0"], C["ant1"], ss(0.0, 0.55, f))
        return mix(c, C["ant2"], ss(0.75, 1.0, f))
    if zone in ("ear_out", "ear_in"):
        _, tt, wv, inner = attr
        if inner and zone == "ear_in":
            c = mix(C["earin"], C["ear"], 0.5 * ss(0.6, 1.0, abs(wv)))
            return mix(c, C["ear"], 0.6 * (1 - ss(0.0, 0.25, tt)))
        c = C["ear"]
        return mix(c, C["mane"], 0.5 * ss(0.80, 0.95, tt))
    if zone == "leg":
        return leg_colour(p, attr[1])
    return body_colour(p, attr[1] if attr and len(attr) > 1 else 0.0)


# =============================================================================
# Turkkitekstuuri
# =============================================================================
def make_fur_texture():
    rng = np.random.default_rng(17)
    N = TEX
    fy = np.fft.fftfreq(N)[:, None]
    fx = np.fft.fftfreq(N)[None, :]

    def blur(su, sv):
        a = rng.standard_normal((N, N))
        g = np.exp(-2 * np.pi ** 2 * ((fy * sv) ** 2 + (fx * su) ** 2))
        b = np.real(np.fft.ifft2(np.fft.fft2(a) * g))
        return (b - b.mean()) / b.std()
    fine = blur(0.6, 2.6)       # karvaviirut pituussuunnassa (v)
    speck = blur(0.8, 1.0)
    mid = blur(1.8, 6.0)
    coarse = blur(10.0, 14.0)
    L = np.clip(0.88 + 0.07 * fine + 0.04 * speck + 0.04 * mid + 0.03 * coarse, 0.40, 1.0)
    v = (np.arange(N) + 0.5) / N
    T = np.where(v[:, None] < 0.765, L, 1.0 - 0.5 * (1.0 - L))
    rgb = np.stack([T ** 0.95, T, T ** 1.08], axis=-1)
    rgb[v > 0.988] = 1.0
    rgba = np.concatenate([rgb, np.ones((N, N, 1))], axis=-1).astype(np.float32)
    img = bpy.data.images.new(NAME + "_fur", N, N, alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


# =============================================================================
# Luut
# =============================================================================
BONES = {}  # nimi -> (head, tail, parent, connect), skaalattuna


def define_bones():
    B = {}
    B["root"] = ((0, 0, 0), (0, -0.30, 0), None, False)
    B["hips"] = ((0, 0.88, 1.50), (0, 0.38, 1.52), "root", False)
    B["spine"] = ((0, 0.38, 1.52), (0, -0.12, 1.55), "hips", True)
    n0, n1, n2, h1 = HM(-0.64, 1.36), HM(-0.84, 1.46), HM(-1.00, 1.57), HM(-1.50, 1.40)
    B["chest"] = ((0, -0.12, 1.55), (0,) + n0, "spine", True)
    B["neck1"] = ((0,) + n0, (0,) + n1, "chest", True)
    B["neck2"] = ((0,) + n1, (0,) + n2, "neck1", True)
    B["head"] = ((0,) + n2, (0,) + h1, "neck2", True)
    B["jaw"] = ((0,) + HM(-1.06, 1.42), (0,) + HM(-1.44, 1.31), "head", False)
    B["tail"] = ((0, 1.10, 1.50), (0, 1.165, 1.39), "hips", False)
    for s in (1, -1):
        side = "L" if s > 0 else "R"
        base, d, f, wax = ear_frame(s)
        B["ear_" + side] = (tuple(base), tuple(ear_center(base, d, f, 0.85)), "head", False)
        x = s * FRONT_X
        par = "chest"
        for i, nm in enumerate(["scapula", "upperarm", "forearm", "frontcannon", "fronthoof"]):
            B[nm + "_" + side] = (tuple(p3(x, FRONT[i])), tuple(p3(x, FRONT[i + 1])), par, i > 0)
            par = nm + "_" + side
        x = s * HIND_X
        par = "hips"
        for i, nm in enumerate(["thigh", "shin", "hindcannon", "hindhoof"]):
            B[nm + "_" + side] = (tuple(p3(x, HIND[i])), tuple(p3(x, HIND[i + 1])), par, i > 0)
            par = nm + "_" + side
    BONES.clear()
    for k, (h, t, par, con) in B.items():
        BONES[k] = (tuple(Vector(h) * SC), tuple(Vector(t) * SC), par, con)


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


ZONE_IDX = {}


def build_mesh(arm):
    mb = MB()
    build_body(mb)
    for kind in ("front", "hind"):
        for side in ("L", "R"):
            build_leg(mb, kind, side)
    build_ears(mb)
    build_head_parts(mb)
    build_tail(mb)
    build_bell(mb)
    if PAR["antlers"]:
        build_antlers(mb)

    verts = [v * SC for v in mb.v]
    me = bpy.data.meshes.new(NAME + "_mesh")
    me.from_pydata([tuple(v) for v in verts], [], mb.f)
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

    vz = [a[0] if a else "x" for a in mb.va]
    headish = {"head", "jaw", "ear_L", "ear_R"}
    ZONE_IDX.clear()
    ZONE_IDX["antler"] = [i for i, z in enumerate(vz) if z == "antler"]
    ZONE_IDX["notantler"] = [i for i, z in enumerate(vz) if z != "antler"]
    ZONE_IDX["ear"] = [i for i, z in enumerate(vz) if z == "ear"]
    ZONE_IDX["body_nohead"] = [i for i, z in enumerate(vz) if z in ("body", "leg", "tail")
                               and sum(mb.w[i].get(b, 0.0) for b in headish) < 0.3]
    co = np.array([tuple(v) for v in verts])
    bodyv = np.array([i for i, z in enumerate(vz) if z == "body"])
    sel = co[bodyv]
    wither = sel[(sel[:, 1] > -0.62 * SC) & (sel[:, 1] < -0.32 * SC)]
    stats = dict(tris=sum(len(f) - 2 for f in mb.f), verts=len(mb.v),
                 withers_height=round(float(wither[:, 2].max()), 3),
                 body_length_y=round(float(sel[:, 1].max() - sel[:, 1].min()), 3),
                 body_width=round(float(sel[:, 0].max() - sel[:, 0].min()), 3),
                 head_top_z=round(float(sel[sel[:, 1] < -1.0 * SC][:, 2].max()), 3))
    if ZONE_IDX["antler"]:
        an = co[ZONE_IDX["antler"]]
        stats["antler_span_x"] = round(float(an[:, 0].max() - an[:, 0].min()), 3)
        stats["antler_top_z"] = round(float(an[:, 2].max()), 3)
        stats["antler_tris"] = sum(len(f) - 2 for f, z in zip(mb.f, mb.fz) if z == "antler")
    if PAR["bell"] > 0:
        bl = co[[i for i, z in enumerate(vz) if z == "bell"]]
        stats["bell_bottom_z"] = round(float(bl[:, 2].min()), 3)
    stats["height_total"] = round(float(co[:, 2].max()), 3)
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
    """Taso-IK: (lapaluu), kaksi IK-luuta ja kaksi loppupään luuta (cannon, sorkka), joiden
    maailmakulma annetaan (d3, d4)."""

    def __init__(self, key, kind, side):
        sx = 1 if side == "L" else -1
        self.key, self.kind = key, kind
        if kind == "front":
            self.x, pts, self.parent = sx * FRONT_X * SC, FRONT, "chest"
            self.bones = [b + "_" + side for b in ("scapula", "upperarm", "forearm", "frontcannon", "fronthoof")]
            self.k = 1
        else:
            self.x, pts, self.parent = sx * HIND_X * SC, HIND, "hips"
            self.bones = [b + "_" + side for b in ("thigh", "shin", "hindcannon", "hindhoof")]
            self.k = 0
        self.P = [v2(p) * SC for p in pts]
        self.L = [(self.P[i + 1] - self.P[i]).length for i in range(len(self.P) - 1)]
        self.th0 = [ang2(self.P[i + 1] - self.P[i]) for i in range(len(self.P) - 1)]
        A, B, Cc = self.P[self.k], self.P[self.k + 1], self.P[self.k + 2]
        self.bend = 1.0 if wrap(ang2(B - A) - ang2(Cc - A)) > 0 else -1.0
        self.E0 = self.P[-1].copy()
        self.top = self.P[1] if kind == "front" else self.P[0]
        self.col0 = ang2(self.E0 - self.top)

    def col(self, E):
        return wrap(ang2(E - self.top) - self.col0)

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
        fixed = {k + 3: d4, k + 2: d3}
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


LEGS = []
LEGD = {}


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
            ex = pose.rot.get(b)
            if ex:
                basis[b] = Euler((d + ex[0], ex[1], ex[2]), "XYZ").to_matrix().to_4x4()
            else:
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
def foot_track(keys, t, stride):
    """keys: [(vaihe, y, z, d3, d4, tuki)] jaksollinen. Tukivälillä sorkka liukuu taaksepäin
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


def mk_track(td, y_td, duty, stride_d, lo_ang, swing, td_ang=(0.0, 0.0)):
    """Jalan avaimet uroksen mitoissa: kosketus vaiheessa td kohdassa y_td (suhteessa
    lepoasentoon), tukivaihe duty, irtoamiskulmat lo_ang, heilahdusavaimet
    [(osuus heilahduksesta, y, z, d3, d4)]."""
    y_lo = y_td + stride_d * duty
    keys = [(td, y_td, 0.0, td_ang[0], td_ang[1], True), (td + duty, y_lo, 0.0, lo_ang[0], lo_ang[1], False)]
    sw = 1 - duty
    for fr, y, z, a3, a4 in swing:
        keys.append((td + duty + sw * fr, y, z, a3, a4, False))
    return keys


def scale_track(keys, leg):
    out = [((k[0]) % 1.0, leg.E0.x + k[1] * SC, k[2] * SC, k[3], k[4], k[5]) for k in keys]
    return sorted(out, key=lambda k: k[0])


def gait_legs(p, t, legkeys, stride):
    for key, keys in legkeys.items():
        leg = LEGD[key]
        E, d3, d4, st = foot_track(keys, t, stride)
        col = leg.col(E)
        d3 = d3 + KC[leg.kind] * col
        ds = KS * col if leg.kind == "front" else 0.0
        p.legs[key] = ("ik", E, ds, d3, d4, st)


# --- Leikkeet ----------------------------------------------------------------
def all_stand(p, ds=0.0, dfront=0.0, dhind=0.0):
    for key in ("FL", "FR"):
        stand(p, key, ds=ds, d3=dfront)
    for key in ("HL", "HR"):
        stand(p, key, d3=dhind)


def ears(p, l=(0.0, 0.0, 0.0), r=(0.0, 0.0, 0.0)):
    """Korvat: (eteen/taakse kallistus, avautumisen kääntö, nosto). Peilattu oikealle."""
    p.r("ear_L", rx=l[0], ry=l[1], rz=l[2])
    p.r("ear_R", rx=r[0], ry=-r[1], rz=-r[2])


def pose_idle(t):
    p = Pose()
    b = S(2, t)
    p.hips = V(0, 0, 0.004 * b)
    p.r("spine", rx=-0.004 * b)
    p.r("chest", rx=0.006 * b)
    chew = 0.5 - 0.5 * math.cos(2 * math.pi * 5 * t)
    p.r("jaw", rx=0.07 * chew, rz=0.035 * S(5, t, math.pi / 2))
    look = pulse(t, 0.35, 0.70)
    p.r("neck1", rz=0.05 * look, rx=0.015 * S(1, t))
    p.r("neck2", rz=0.06 * look, rx=0.02 * S(1, t, 0.4))
    p.r("head", rz=0.06 * look, rx=0.025 * S(1, t, 0.9) + 0.01 * chew)
    eL = pulse(t, 0.10, 0.22)
    eR = pulse(t, 0.55, 0.80)
    ears(p, (0.25 * eL, -0.30 * eL, -0.20 * eL + 0.10 * pulse(t, 0.82, 0.90)),
         (-0.15 * eR, 0.45 * eR, 0.10 * eR))
    sw = pulse(t, 0.25, 0.40) - pulse(t, 0.40, 0.55)
    p.r("tail", rz=0.45 * sw, rx=-0.15 * pulse(t, 0.25, 0.55))
    all_stand(p)
    return p


def graze_base(p):
    p.hips = V(0, 0.0, -0.02)
    p.r("hips", rx=0.03)
    p.r("spine", rx=0.04)
    p.r("chest", rx=0.06)
    p.r("neck1", rx=0.24)
    p.r("neck2", rx=0.26)
    p.r("head", rx=0.55)


def pose_graze(t):
    p = Pose()
    graze_base(p)
    tug = pulse(t, 0.10, 0.22) + pulse(t, 0.55, 0.67)          # nyhtäisy: pää vetää ylös ja sivulle
    chew = 0.5 - 0.5 * math.cos(2 * math.pi * 6 * t)
    p.r("jaw", rx=0.09 * chew, rz=0.04 * S(6, t, math.pi / 2))
    p.r("head", rx=-0.10 * tug + 0.02 * S(6, t, 0.6), rz=0.05 * S(1, t))
    p.r("neck2", rx=-0.06 * tug, rz=0.05 * S(1, t, 0.3))
    p.r("neck1", rz=0.06 * S(1, t), rx=0.02 * S(2, t))
    up = pulse(t, 0.30, 0.52)
    eR = pulse(t, 0.70, 0.92)
    ears(p, (0.10 * up, -0.4 * up, 0.0), (0.10 * up, 0.5 * eR, -0.05 * eR))
    p.r("tail", rz=0.3 * pulse(t, 0.78, 0.9))
    all_stand(p, ds=0.08, dfront=0.06)
    return p


def alert_target(p, e):
    p.hips = V(0, 0.01, 0.012) * e
    p.r("hips", rx=-0.02 * e)
    p.r("chest", rx=-0.02 * e)
    p.r("neck1", rx=-0.36 * e)
    p.r("neck2", rx=-0.12 * e)
    p.r("head", rx=0.22 * e)
    ears(p, (0.30 * e, 0.35 * e, 0.10 * e), (0.30 * e, 0.35 * e, 0.10 * e))
    p.r("tail", rx=-0.12 * e)


def pose_alert(t):
    p = Pose()
    T = t * 1.5
    e = ss(0.0, 0.55, T) + 0.05 * pulse(T, 0.40, 0.95)
    alert_target(p, e)
    ee = ss(0.0, 0.25, T) - e
    ears(p, (0.2 * ee, 0.0, 0.1 * ee), (0.2 * ee, 0.0, 0.1 * ee))
    p.r("jaw", rx=0.03 * (1 - ss(0.0, 0.3, T)))
    all_stand(p, ds=0.03 * e)
    return p


def pose_alert_loop(t):
    p = Pose()
    alert_target(p, 1.0)
    b = S(2, t)
    p.hips = p.hips + V(0, 0, 0.003 * b)
    p.r("chest", rx=0.006 * b)
    eL, eR = pulse(t, 0.12, 0.42), pulse(t, 0.55, 0.85)
    ears(p, (-0.05 * eL, -0.55 * eL, 0.0), (-0.05 * eR, -0.55 * eR, 0.0))
    look = pulse(t, 0.35, 0.80)
    p.r("neck2", rz=-0.10 * look)
    p.r("head", rz=-0.08 * look, rx=0.02 * S(1, t))
    all_stand(p, ds=0.03)
    return p


# Käynti ja ravi: jalkojen avaimet uroksen mitoissa (y suhteessa lepoasentoon)
WALK_DUTY = 0.64
WALK_F = mk_track(0.0, -0.48, WALK_DUTY, WALK_STRIDE_D, (0.10, 0.85),
                  [(0.22, 0.30, 0.13, 0.95, 1.45), (0.55, -0.12, 0.19, 0.65, 0.85), (0.86, -0.47, 0.07, 0.0, 0.12)])
WALK_H = mk_track(0.0, -0.48, WALK_DUTY, WALK_STRIDE_D, (0.15, 0.75),
                  [(0.22, 0.32, 0.14, 0.50, 1.35), (0.55, -0.08, 0.20, 0.10, 0.80), (0.86, -0.46, 0.07, -0.05, 0.12)])
WALK_PH = {"HL": 0.0, "FL": 0.25, "HR": 0.5, "FR": 0.75}      # lateraalisarja LH, LF, RH, RF
TROT_DUTY = 0.30
TROT_F = mk_track(0.0, -0.46, TROT_DUTY, TROT_STRIDE_D, (0.25, 0.95),
                  [(0.18, 0.34, 0.20, 1.55, 1.90), (0.48, -0.08, 0.34, 1.20, 1.15), (0.76, -0.56, 0.17, -0.05, 0.25),
                   (0.92, -0.54, 0.05, -0.05, 0.04)])
TROT_H = mk_track(0.0, -0.46, TROT_DUTY, TROT_STRIDE_D, (0.25, 0.85),
                  [(0.18, 0.40, 0.20, 0.65, 1.55), (0.48, 0.0, 0.30, 0.20, 1.00), (0.76, -0.54, 0.15, -0.12, 0.25),
                   (0.92, -0.53, 0.05, -0.05, 0.04)])
TROT_PH = {"FL": 0.0, "HR": 0.0, "FR": 0.5, "HL": 0.5}        # diagonaaliparit
WALK_LEGS, TROT_LEGS = {}, {}
WALK_STRIDE = TROT_STRIDE = 0.0


def shift(keys, off):
    return [(k[0] + off,) + tuple(k[1:]) for k in keys]


def pose_walk(t):
    p = Pose()
    p.hips = V(0, 0, 0.010 * math.cos(4 * math.pi * (t - 0.12)))
    p.r("hips", ry=0.012 * S(1, t), rz=0.015 * S(1, t, 0.6))
    p.r("chest", ry=-0.010 * S(1, t, 1.2), rz=-0.012 * S(1, t, 0.3))
    nod = S(2, t, -0.8)
    p.r("neck1", rx=-0.03 + 0.025 * nod)
    p.r("neck2", rx=0.015 * nod)
    p.r("head", rx=0.02 * S(2, t, -1.6), rz=0.02 * S(1, t))
    ears(p, (0.05 + 0.04 * S(1, t), -0.1, 0.0), (0.05 + 0.04 * S(1, t, 1.0), -0.1, 0.0))
    p.r("tail", rz=0.10 * S(1, t, 0.5))
    p.r("jaw", rx=0.01)
    gait_legs(p, t, WALK_LEGS, WALK_STRIDE)
    return p


def pose_trot(t):
    p = Pose()
    p.hips = V(0, 0, 0.015 - 0.022 * math.cos(4 * math.pi * (t - TROT_DUTY / 2)))
    p.r("hips", rx=0.010 * S(2, t, 0.3))
    p.r("chest", rx=-0.010 * S(2, t, 0.3))
    p.r("neck1", rx=-0.10 + 0.02 * S(2, t, 0.8))
    p.r("neck2", rx=-0.05)
    p.r("head", rx=-0.12 + 0.02 * S(2, t, 1.6))
    ears(p, (-0.30, -0.20, -0.15), (-0.30, -0.20, -0.15))
    p.r("tail", rx=-0.25, rz=0.05 * S(1, t))
    gait_legs(p, t, TROT_LEGS, TROT_STRIDE)
    return p


def pose_hit(t):
    T = t * 0.4
    env = ss(0.0, 0.07, T) * (1 - ss(0.14, 0.40, T))
    p = Pose()
    p.hips = V(0.012, 0.035, -0.035) * env
    p.r("hips", rx=-0.03 * env, ry=0.02 * env)
    p.r("spine", rx=0.05 * env)
    p.r("chest", rx=0.03 * env, rz=0.05 * env)
    p.r("neck1", rx=-0.16 * env, rz=0.08 * env)
    p.r("neck2", rx=-0.06 * env)
    p.r("head", rx=-0.05 * env, rz=0.10 * env)
    ears(p, (-0.55 * env, 0.0, -0.25 * env), (-0.55 * env, 0.0, -0.25 * env))
    p.r("tail", rx=-0.35 * env)
    p.r("jaw", rx=0.05 * env)
    all_stand(p, ds=0.05 * env, dfront=0.03 * env, dhind=0.04 * env)
    return p


DEATH_N = 54
DEATH_FA, DEATH_FB = 16 / 54, 36 / 54
DEATH_PIVOT_D = Vector((0.20, 0.0, 0.85))
DEATH_SINK = 0.02      # m: makaava runko painuu turpeeseen
DEATH_HEAD_SINK = 0.03  # m: pää tai alempi sarvi painuu turpeeseen rungon alimman kohdan alle
DEATH_LIFT = [0.0]     # kaulan nosto (rad), haetaan sukupuolelle fit_death_head-funktiolla


def fit_death_head(arm, ob):
    """Hakee kaulan noston, jolla makaavan hirven pää (urokselta alempi sarvi) on DEATH_HEAD_SINK rungon alla."""
    support = ZONE_IDX["body_nohead"]
    sset = set(support)
    head = [i for i in range(len(ob.data.vertices)) if i not in sset]

    def gap(L):
        DEATH_LIFT[0] = L
        basis, _, _ = solve_pose(arm, pose_death(1.0))
        for pb in arm.pose.bones:
            loc, q, _ = basis[pb.name].decompose()
            pb.rotation_mode = "QUATERNION"
            pb.location = loc
            pb.rotation_quaternion = q
        bpy.context.view_layer.update()
        co = eval_coords(ob)
        return float(co[head, 2].min() - co[support, 2].min())
    target = -DEATH_HEAD_SINK * SC
    lo, hi = -0.4, 1.2
    glo, ghi = gap(lo), gap(hi)
    if (glo - target) * (ghi - target) > 0:
        DEATH_LIFT[0] = lo if abs(glo - target) < abs(ghi - target) else hi
        return DEATH_LIFT[0]
    for _ in range(16):
        mid = (lo + hi) / 2
        gm = gap(mid)
        if (gm - target) * (glo - target) > 0:
            lo, glo = mid, gm
        else:
            hi = mid
    DEATH_LIFT[0] = (lo + hi) / 2
    return DEATH_LIFT[0]
LYING = {"front": [-0.10, -0.25, 0.35, 0.70, 0.60], "hind": [0.30, -0.12, 0.65, 0.50]}
_DEATH_IK = {}


def death_body_a(eA):
    p = Pose()
    p.hips = V(0, -0.02, -0.17) * eA
    p.r("hips", rx=0.10 * eA)
    p.r("spine", rx=0.02 * eA)
    p.r("chest", rx=0.04 * eA)
    p.r("neck1", rx=0.12 * eA)
    p.r("neck2", rx=0.08 * eA)
    p.r("head", rx=0.10 * eA, rz=0.06 * eA)
    ears(p, (-0.45 * eA, 0.0, -0.20 * eA), (-0.40 * eA, 0.0, -0.20 * eA))
    return p


def death_body_lying():
    p = Pose()
    p.r("hips", rx=0.0)
    p.r("spine", rx=-0.04)
    p.r("chest", rx=-0.04)
    # Kaulan kierto (ry) laski pään maahan ja jätti rungon ilmaan; pieni kierto pitää pään rungon tasolla.
    L = DEATH_LIFT[0]                         # fit_death_head: pää tai sarvi lepää maassa rungon tasolla
    p.r("neck1", rx=-0.05, ry=0.10, rz=-0.20 + L)
    p.r("neck2", rx=0.05, ry=0.11, rz=-0.20 + L)
    p.r("head", rx=0.15, ry=0.13, rz=-0.10 + 0.5 * L)
    p.r("jaw", rx=0.08)
    ears(p, (-0.60, 0.0, -0.30), (-0.50, 0.0, -0.25))
    p.r("tail", rx=-0.05)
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
            stand(p, leg.key, ds=0.08 * eA, d3=0.85 * eA, d4=0.70 * eA)
        else:
            stand(p, leg.key, d3=0.25 * eA, d4=0.30 * eA)


def pose_death(t):
    eA = ss(0.0, DEATH_FA, t)
    s = min(1.0, max(0.0, (t - DEATH_FA) / (DEATH_FB - DEATH_FA)))
    m = ss(0.0, 1.0, s)
    p = blend_pose([(1 - m, death_body_a(eA)), (m, death_body_lying())])
    roll = (math.pi / 2 + 0.05) * (0.35 * s * s + 0.65 * ss(0.0, 1.0, s))
    if t > DEATH_FB:
        u = (t - DEATH_FB) / (1 - DEATH_FB)
        roll -= 0.05 * math.sin(math.pi * min(1.0, u / 0.35)) * (1 - u)
    pv = DEATH_PIVOT_D * SC
    p.root = Matrix.Translation(pv) @ Matrix.Rotation(roll, 4, "Y") @ Matrix.Translation(-pv)
    if t <= DEATH_FA:
        death_legs_a(p, eA)
    else:
        ml = ss(0.15, 1.0, s)
        kick = pulse(t, 0.72, 0.86)
        for leg in LEGS:
            a = _DEATH_IK[leg.key]
            b = LYING[leg.kind]
            d = [x + (y - x) * ml for x, y in zip(a, b)]
            if leg.kind == "hind":
                k = kick * (1.0 if leg.key == "HR" else 0.7)
                d[0] += 0.35 * k
                d[1] -= 0.30 * k
                d[2] += 0.25 * k
            else:
                d[2] -= 0.20 * kick * (1.0 if leg.key == "FR" else 0.6)
            p.legs[leg.key] = ("fk", d)
        p.r("scapula_R", rz=-0.28 * ml)          # päällimmäiset jalat painuvat maata kohti
        p.r("thigh_R", rz=-0.22 * ml)
    return p


CLIPS = [  # nimi, ruutuja, silmukka, asentofunktio, maakorjaus (rungon lasku jos tukijalka ei yllä)
    ("idle", 108, True, pose_idle, True),
    ("graze", 90, True, pose_graze, True),
    ("alert", 45, False, pose_alert, True),
    ("alert_loop", 72, True, pose_alert_loop, True),
    ("walk", WALK_N, True, pose_walk, True),
    ("trot", TROT_N, True, pose_trot, True),
    ("hit", 12, False, pose_hit, True),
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


def antler_clearance(co):
    """(sarvet <-> runko ilman päätä, sarvet <-> korvat) pienimmät etäisyydet."""
    ai = ZONE_IDX.get("antler")
    if not ai:
        return None
    res = []
    for key in ("body_nohead", "ear"):
        bi = ZONE_IDX[key]
        kd = KDTree(len(bi))
        for j, i in enumerate(bi):
            kd.insert(co[i], j)
        kd.balance()
        res.append(min(kd.find(co[i])[2] for i in ai))
    return res


def bake_all(arm, ob):
    sc = bpy.context.scene
    sc.render.fps = FPS
    arm.animation_data_create()
    p = blend_pose([(1.0, death_body_a(1.0))])
    death_legs_a(p, 1.0)
    solve_pose(arm, p)
    _DEATH_IK.update(p.deltas)
    report = {"death_neck_lift": round(fit_death_head(arm, ob), 4)}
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
            nose_min = min(nose_min, (fk("head") @ Vector((0, arm.data.bones["head"].length, 0))).z)
            stored[f] = basis
            write_keys(arm, basis, f, prevq)
        if name == "death":
            Mr = arm.data.bones["root"].matrix_local
            support = ZONE_IDX["body_nohead"]      # runko, jalat ja häntä; pää ja sarvet saavat painua maahan
            for f in range(1, n + 1):
                t = f / n
                sc.frame_set(f)
                mz = float(eval_coords(ob)[support, 2].min())
                s = min(1.0, max(0.0, (t - DEATH_FA) / (DEATH_FB - DEATH_FA)))
                corr = -mz - DEATH_SINK * SC * s if t > DEATH_FA else max(0.0, -mz)
                b = stored[f]
                b["root"] = Mr.inverted() @ Matrix.Translation((0, 0, corr)) @ Mr @ b["root"]
                pb = arm.pose.bones["root"]
                loc, q, _ = b["root"].decompose()
                pb.location = loc
                pb.rotation_quaternion = q
                pb.keyframe_insert("location", frame=f)
                pb.keyframe_insert("rotation_quaternion", frame=f)
        mins, clear, body_min = [], [], []
        na = ZONE_IDX["notantler"]
        for f in range(n + 1):
            sc.frame_set(f)
            co = eval_coords(ob)
            mins.append(float(co[:, 2].min()))
            body_min.append(float(co[na, 2].min()))
            if f % 2 == 0 or f == n:
                c = antler_clearance(co)
                if c is not None:
                    clear.append(c)
        report[name] = dict(frames=n, seconds=round(n / FPS, 3), loop=loop, stance_overreach_m=round(worst, 4),
                            auto_lowered_m=round(lowered, 4), min_z=round(min(mins), 4), min_z_last=round(mins[-1], 4),
                            body_min_z_last=round(body_min[-1], 4), nose_tip_min_z=round(nose_min, 3))
        if clear:
            report[name]["antler_body_clearance_min_m"] = round(min(c[0] for c in clear), 3)
            report[name]["antler_ear_clearance_min_m"] = round(min(c[1] for c in clear), 3)
        actions.append(act)
    arm.animation_data.action = actions[0]
    sc.frame_start, sc.frame_end = 0, 108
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
    return dict(scene_roots=scene_roots, root_children=[nodes[c]["name"] for c in nodes[js["scenes"][0]["nodes"][0]].get("children", [])],
                joints=len(js["skins"][0]["joints"]), joint_names=sorted(nodes[j]["name"] for j in js["skins"][0]["joints"]),
                animations=anims, attributes=attrs, images=imgs, meshes=[m["name"] for m in js["meshes"]],
                materials=len(js.get("materials", [])), gltf_pos_min=pos["min"], gltf_pos_max=pos["max"],
                size_mb=round(os.path.getsize(path) / 1024 / 1024, 3))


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


def pole(x, y, h=1.8):
    """1,8 m:n pylväs, 0,1 m:n välein vaaleat ja tummat raidat (puolen metrin kohdalla punainen)."""
    objs = []
    for i in range(int(round(h / 0.1))):
        z0 = 0.1 * i
        col = (0.8, 0.1, 0.1, 1) if i % 5 == 4 else ((0.9, 0.9, 0.88, 1) if i % 2 == 0 else (0.12, 0.12, 0.12, 1))
        objs.append(box_obj("pv_pole%d" % i, (x - 0.03, y - 0.03, z0), (x + 0.03, y + 0.03, z0 + 0.1), col))
    return objs


def setup_render_scene(sc):
    eng = set_engine(sc)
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
    bg.inputs[0].default_value = (0.62, 0.66, 0.70, 1)
    bg.inputs[1].default_value = 1.0
    sc.world = w
    sun = bpy.data.objects.new("pv_sun", bpy.data.lights.new("pv_sun", "SUN"))
    sun.data.energy = 3.5
    sun.data.angle = math.radians(3)
    sun.rotation_euler = (math.radians(45), 0, math.radians(-120))
    sc.collection.objects.link(sun)
    box_obj("pv_ground", (-40, -40, -0.06), (40, 40, 0.0), (0.30, 0.28, 0.22, 1))
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    return cam, eng


def render_shot(sc, cam, path, loc, tgt, lens=50, res=(960, 540), ortho=None):
    cam.data.type = "ORTHO" if ortho else "PERSP"
    if ortho:
        cam.data.ortho_scale = ortho
    cam.data.lens = lens
    cam.data.clip_end = 200
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def load_rgba(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1]       # rivit ylhäältä alas


def save_rgba(arr, path):
    h, w = arr.shape[:2]
    img = bpy.data.images.new("pv_sheet", w, h, alpha=False)
    img.pixels.foreach_set(np.ascontiguousarray(arr[::-1]).astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def resize_nn(a, nh):
    h, w = a.shape[:2]
    nw = max(1, int(round(w * nh / h)))
    yi = (np.arange(nh) * h / nh).astype(int)
    xi = (np.arange(nw) * w / nw).astype(int)
    return a[yi][:, xi]


def contact_sheet(paths, cols, out, ref=None):
    tiles = [load_rgba(p) for p in paths]
    th, tw = tiles[0].shape[:2]
    rows = (len(tiles) + cols - 1) // cols
    sheet = np.ones((rows * (th + 4) - 4, cols * (tw + 4) - 4, 4), dtype=np.float32)
    for i, t in enumerate(tiles):
        r, c = divmod(i, cols)
        # ruutunumeron merkki: pieni tumma palkki vasemmassa yläkulmassa, pituus ~ ruudun numero
        t = t.copy()
        t[2:6, 2:2 + 3 * (i + 1)] = (0.1, 0.1, 0.1, 1)
        sheet[r * (th + 4):r * (th + 4) + th, c * (tw + 4):c * (tw + 4) + tw] = t
    if ref is not None and os.path.exists(ref):
        rr = resize_nn(load_rgba(ref), sheet.shape[0])
        if rr.shape[2] == 3:
            rr = np.concatenate([rr, np.ones(rr.shape[:2] + (1,), np.float32)], -1)
        gap = np.ones((sheet.shape[0], 8, 4), np.float32)
        sheet = np.concatenate([rr, gap, sheet], axis=1)
    save_rgba(sheet, out)
    for p in paths:
        try:
            os.remove(p)
        except Exception:
            pass


def find_actions():
    acts = {}
    names = [c[0] for c in CLIPS]
    for a in bpy.data.actions:
        cands = [cn for cn in names if a.name == cn or a.name.startswith(cn + "_") or a.name.startswith(cn + ".")]
        if cands:
            cn = max(cands, key=len)
            if cn not in acts or a.name == cn:
                acts[cn] = a
    return acts


def use_action(sc, arm, a, t):
    arm.animation_data.action = a
    try:
        if a.slots:
            arm.animation_data.action_slot = a.slots[0]
    except Exception:
        pass
    f0, f1 = a.frame_range
    sc.frame_set(int(round(f0 + t * FPS)))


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
    out["materials"] = len(ob.data.materials)
    acts = find_actions()

    def use(cn, t):
        use_action(sc, arm, acts[cn], t)
    out["action_ranges"] = {k: [round(x, 2) for x in a.frame_range] for k, a in acts.items()}
    use("idle", 0.0)
    co = eval_coords(ob)
    lo, hi = co.min(0), co.max(0)
    out["bbox_idle0"] = dict(min=[round(float(x), 3) for x in lo], max=[round(float(x), 3) for x in hi])
    out["idle0_min_z"] = round(float(lo[2]), 5)
    out["idle0_verts_on_ground"] = int((np.abs(co[:, 2]) < 0.0015).sum())
    for qx, y0, y1, nm in ((1, -0.8, -0.2, "FL"), (-1, -0.8, -0.2, "FR"), (1, 0.5, 1.1, "HL"), (-1, 0.5, 1.1, "HR")):
        sel = co[(co[:, 0] * qx > 0.05) & (co[:, 1] > y0 * SC) & (co[:, 1] < y1 * SC) & (co[:, 2] < 0.08)]
        out["hoof_min_z_" + nm] = round(float(sel[:, 2].min()), 5)
        out["hoof_y_" + nm] = round(float(sel[:, 1].mean()), 3)
    use("death", DEATH_N / FPS)
    out["death_last_min_z"] = round(float(eval_coords(ob)[:, 2].min()), 4)
    if not PREVIEW:
        return out
    os.makedirs(PREVIEW, exist_ok=True)
    tmp = os.path.join(PREVIEW, "_tmp")
    os.makedirs(tmp, exist_ok=True)
    cam, eng = setup_render_scene(sc)
    out["render_engine"] = eng

    def shot(fname, loc, tgt, lens=50, clip="idle", t=0.0, res=(960, 540), ortho=None):
        use(clip, t)
        render_shot(sc, cam, os.path.join(PREVIEW, fname), loc, tgt, lens, res, ortho)
    k = SC
    c = (0, -0.15 * k, 1.05 * k)
    D = 7.0 * k
    shot("view_front.png", (0.0, -D, 1.3 * k), c)
    shot("view_left.png", (D, -0.15 * k, 1.3 * k), c)
    shot("view_rear.png", (0.0, D, 1.3 * k), c)
    shot("view_right.png", (-D, -0.15 * k, 1.3 * k), c)
    shot("view_top34.png", (4.3 * k, -4.6 * k, 4.4 * k), c)
    shot("head_closeup.png", (1.6 * k, -2.9 * k, 2.15 * k), (0, -1.12 * k, 1.70 * k), lens=50)
    shot("legs_closeup.png", (-2.2 * k, -1.6 * k, 0.55 * k), (0, 0.1 * k, 0.30 * k), lens=40)
    shot("graze_front.png", (0.6 * k, -5.5 * k, 1.1 * k), (0, -0.6 * k, 0.95 * k), clip="graze", t=0.0)
    shot("graze_side.png", (-6.0 * k, -0.4 * k, 1.0 * k), (0, -0.4 * k, 0.95 * k), clip="graze", t=0.0, ortho=3.6 * k)
    objs = pole(0.0, -2.0 * k)
    shot("scale_side.png", (-12.0, -0.3 * k, 1.0 * k), (0.0, -0.3 * k, 1.0 * k), ortho=3.9 * k)
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    for cn, t in (("alert", 1.5), ("trot", 0.1), ("death", DEATH_N / FPS)):
        shot("look_%s.png" % cn, (4.0 * k, -4.8 * k, 2.4 * k), (0.4 * k if cn == "death" else 0, 0, 0.9 * k), clip=cn, t=t, res=(640, 400))
    # filminauhat: ortho oikealta puolelta (kuono ruudussa oikealle kuten referenssikuvissa)
    strips = {"idle": 8, "graze": 6, "alert": 8, "alert_loop": 6, "walk": WALK_N, "trot": TROT_N, "hit": 8, "death": 12}
    for cn, kk in strips.items():
        a = acts[cn]
        f0, f1 = a.frame_range
        n = int(round(f1 - f0))
        loop = next(cc[2] for cc in CLIPS if cc[0] == cn)
        if cn in ("walk", "trot"):
            fr = list(range(n))
        else:
            last = n - 1 if loop else n
            fr = sorted(set(int(round(i * last / (kk - 1))) for i in range(kk)))
        paths = []
        wide = 4.4 * k if cn == "death" else 3.5 * k
        for f in fr:
            pth = os.path.join(tmp, "%s_%02d.png" % (cn, f))
            use(cn, f / FPS)
            render_shot(sc, cam, pth, (-12.0, -0.1 * k, 1.0 * k), (0.0, -0.1 * k, 1.0 * k), res=(240, 180), ortho=wide)
            paths.append(pth)
        contact_sheet(paths, 6, os.path.join(PREVIEW, "strip_%s.png" % cn), ref=REF_TROT if cn == "trot" else None)
    try:
        os.rmdir(tmp)
    except Exception:
        pass
    return out


def compare_preview(paths):
    """Uros ja naaras rinnakkain (lepoasento) 1,8 m:n pylvään kanssa."""
    clear_scene()
    sc = bpy.context.scene
    arms = []
    for nm, pth in paths:
        bpy.ops.import_scene.gltf(filepath=pth)
        arms.append(bpy.data.objects[nm])
    for o in list(bpy.data.objects):
        if o.type not in ("ARMATURE", "MESH"):
            bpy.data.objects.remove(o, do_unlink=True)
    for a in arms:
        if a.animation_data:
            a.animation_data.action = None
        for pb in a.pose.bones:
            pb.location = (0, 0, 0)
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.scale = (1, 1, 1)
    cam, eng = setup_render_scene(sc)
    male, female = arms[0], arms[1]
    female.location = (0, 3.0, 0)
    objs = pole(0.0, -2.0)
    render_shot(sc, cam, os.path.join(PREVIEW_BASE, "compare_side.png"), (-14.0, 0.9, 1.1), (0.0, 0.9, 1.1), res=(960, 540), ortho=6.8)
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    female.location = (1.7, 0.0, 0)
    objs = pole(-0.9, -1.8)
    render_shot(sc, cam, os.path.join(PREVIEW_BASE, "compare_34.png"), (-4.6, -6.2, 2.6), (0.5, 0.0, 1.0), lens=40, res=(960, 540))
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


# =============================================================================
# Sukupuolen asetus ja ajo
# =============================================================================
def configure(sex):
    global SEX, NAME, SC, PAR, PREVIEW, RINGS, WALK_STRIDE, TROT_STRIDE
    SEX = sex
    PAR = SEXES[sex]
    NAME = PAR["name"]
    SC = PAR["sc"]
    PREVIEW = os.path.join(PREVIEW_BASE, sex) if PREVIEW_BASE else None
    C.clear()
    C.update({k: lin(v) for k, v in PAR["colors"].items()})
    rings = []
    for (y, top, bot, hw, n, ridge, wz) in BASE_RINGS:
        nk = ss(-0.62, -0.74, y) * (1 - ss(-0.95, -1.02, y))        # kaula-alue
        hk = ss(-1.0, -1.08, y)                                       # pää
        hw = hw * (1 + (PAR["neck_w"] - 1) * nk) * (1 + (PAR["head_w"] - 1) * hk)
        bot = bot + PAR["neck_d"] * nk
        top = top - 0.02 * (1 - PAR["mane"]) * gauss(y, -0.45, 0.25)   # naaraan kyttyrä matalampi
        top, bot = top + hz(y), bot + 0.75 * hz(y)
        rings.append((hy(y), top, bot, hw, n, ridge * PAR["mane"], wz))
    RINGS[:] = rings
    LEGS[:] = [Leg("FL", "front", "L"), Leg("FR", "front", "R"), Leg("HL", "hind", "L"), Leg("HR", "hind", "R")]
    LEGD.clear()
    LEGD.update({l.key: l for l in LEGS})
    WALK_STRIDE = WALK_STRIDE_D * SC
    TROT_STRIDE = TROT_STRIDE_D * SC
    WALK_LEGS.clear()
    TROT_LEGS.clear()
    for key, ph in WALK_PH.items():
        WALK_LEGS[key] = scale_track(shift(WALK_F if key[0] == "F" else WALK_H, ph), LEGD[key])
    for key, ph in TROT_PH.items():
        TROT_LEGS[key] = scale_track(shift(TROT_F if key[0] == "F" else TROT_H, ph), LEGD[key])


def run_one(sex):
    configure(sex)
    clear_scene()
    define_bones()
    arm = build_armature()
    ob, stats = build_mesh(arm)
    actions, clips = bake_all(arm, ob)
    blend = os.path.join(ROOT, "assets-src", NAME + ".blend")
    os.makedirs(os.path.dirname(blend), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    path = export_glb(arm, ob)
    rep = dict(sex=sex, scale=SC, build=stats, clips=clips,
               walk=dict(stride_m=round(WALK_STRIDE, 3), cycle_s=round(WALK_N / FPS, 3), speed_mps=round(WALK_STRIDE / (WALK_N / FPS), 3), duty=WALK_DUTY),
               trot=dict(stride_m=round(TROT_STRIDE, 3), cycle_s=round(TROT_N / FPS, 3), speed_mps=round(TROT_STRIDE / (TROT_N / FPS), 3), duty=TROT_DUTY),
               bones=list(BONES), glb=check_glb(path))
    rep["reimport"] = verify_and_preview(path)
    txt = json.dumps(rep, indent=1, ensure_ascii=False)
    print("MOOSE_REPORT", txt)
    if PREVIEW:
        with open(os.path.join(PREVIEW, "report.json"), "w", encoding="utf-8") as fh:
            fh.write(txt)
    return path


def main():
    sexes = [os.environ["KALEVALA_SEX"]] if os.environ.get("KALEVALA_SEX") else ["uros", "naaras"]
    done = []
    for sx in sexes:
        done.append((SEXES[sx]["name"], run_one(sx)))
    if PREVIEW_BASE and len(done) == 2:
        compare_preview(done)


main()

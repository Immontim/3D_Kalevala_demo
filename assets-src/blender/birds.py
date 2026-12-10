"""Erämaan taustalinnut: peippo (koiras), laulurastas ja korppi proseduraalisina low poly -malleina.

Korvaa `src/engine/birds.ts`:n koodilla tehdyt pallo- ja laatikkolinnut. Mallit tehdään samaan
yksikkökoordinaatistoon ja samoilla saranoilla kuin koodilinnut, joten pelin varjostin (siiveniskut,
pään nokkiminen) toimii niille sellaisenaan:

- glTF/pelin akselit: Y ylös, nokka +Z, jalat y = 0, pituus nokan kärjestä pyrstön kärkeen 1,04
  (peli skaalaa lajin pituuteen: peippo 0,15 m, rastas 0,23 m, korppi 0,62 m).
- Siiven sarana x = ±0,12, y = 0,28 (WING_HINGE, WING_Y); niskan kääntöpiste y = 0,30, z = 0,20.
- Siivet on mallinnettu levitettyinä vaakatasoon (perusmuoto, kuten koodilinnuissa).

Juurisolmut `peippo`, `rastas`, `korppi` (tyhjät; Blenderissä rinnakkain, mutta verkot ovat oman
solmunsa nollassa, eli geometria on suoraan yksikkökoordinaatistossa). Kullakin kolme verkkoa:
- `<laji>_runko`  = aPart 0 (vartalo, pyrstö, jalat)
- `<laji>_siivet` = aPart 1 (molemmat siivet). Muotoavain `fold` = siivet suppuun kyljillä istuvan
  linnun tapaan (oikea taitettu siipi vartalon kyljen myötäisesti). Peli voi korvata varjostimen
  oman supistuskaavan sekoituksella mix(position, fold-muoto, aAnim.y) ennen siiven kiertoa.
- `<laji>_paa`    = aPart 2 (pää, nokka, silmät)
Värit ovat verteksiväreinä (COLOR_0, lineaarinen), yksi materiaali `M_Lintu` ilman tekstuuria.

Aja taustalla:

    blender --background --factory-startup --python assets-src/blender/birds.py

Ympäristömuuttujat: KALEVALA_ASSETS_OUT (oletus <repo>/assets), KALEVALA_PREVIEW (tarkistuskuvat ja
report.json; ilman muuttujaa kuvia ei tehdä).

Tulos: assets/animals/linnut.glb (noin 0,2 Mt) ja assets-src/birds.blend (gitignore). Kolmioita lintua kohti:
peippo 1 260, rastas 2 040 (rintapilkut pieninä pyramideina), korppi 1 310. Pelin nykyisellä parvella (9 + 4 + 3)
noin 23 000 kolmiota, kolme piirtokutsua kuten ennenkin.
"""

import bpy
import bmesh
import json
import math
import os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd()
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ASSETS = os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(ROOT, "assets"))
OUT = os.path.join(ASSETS, "animals", "linnut.glb")
BLEND = os.path.join(ROOT, "assets-src", "birds.blend")
PREVIEW = os.environ.get("KALEVALA_PREVIEW")

WING_HINGE, WING_Y, NECK_Y, NECK_Z = 0.12, 0.28, 0.30, 0.20
LENGTH = {"peippo": 0.15, "rastas": 0.23, "korppi": 0.62}


def G(x, y, z):
    """Pelin koordinaatit (Y ylös, nokka +Z) -> Blender (Z ylös, nokka -Y)."""
    return Vector((x, -z, y))


def H(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lin(c):
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def ss(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def hash01(*v):
    h = 0
    for x in v:
        h = (h * 1000003) ^ int(round(x * 997))
    h = (h ^ (h >> 13)) * 0x5BD1E995 & 0xFFFFFFFF
    return ((h ^ (h >> 15)) & 0xFFFF) / 65535.0


# ---------------------------------------------------------------------------------------------
# Lajit. Asemat (z, keskikorkeus, sivusäde, yläsäde, alasäde) edestä taakse, pelin yksiköissä.
# Mitat ja värit Wikimedia Commonsin luontokuvista (peippo koiras keväällä, laulurastas, korppi).
# ---------------------------------------------------------------------------------------------

SPECIES = {
    "peippo": dict(
        body=[(0.30, 0.31, 0.035, 0.035, 0.035), (0.26, 0.285, 0.095, 0.08, 0.11),
              (0.20, 0.255, 0.125, 0.10, 0.14), (0.12, 0.235, 0.14, 0.115, 0.15),
              (0.04, 0.225, 0.145, 0.12, 0.145), (-0.05, 0.218, 0.135, 0.118, 0.13),
              (-0.13, 0.215, 0.11, 0.105, 0.105), (-0.20, 0.218, 0.075, 0.08, 0.075),
              (-0.25, 0.224, 0.045, 0.05, 0.045), (-0.28, 0.228, 0.015, 0.015, 0.015)],
        body_n=12,
        head=[(0.17, 0.33, 0.03, 0.03, 0.03), (0.21, 0.35, 0.062, 0.062, 0.064),
              (0.26, 0.375, 0.07, 0.066, 0.07), (0.31, 0.39, 0.07, 0.063, 0.068),
              (0.35, 0.392, 0.062, 0.056, 0.06), (0.385, 0.388, 0.045, 0.044, 0.045),
              (0.41, 0.384, 0.028, 0.03, 0.03)],
        beak=dict(base=(0.395, 0.382), tip=(0.50, 0.368), w=0.05, d=0.052, droop=1.3),
        eye=(0.0, 0.402, 0.35, 0.015),
        tilt=7,
        legs=dict(x=0.04, z=0.04, top=0.10, r=0.013, toe=0.065),
        tail=dict(base=(-0.19, 0.225), tip_y=0.19, tip_z=-0.54, side_z=-0.545, w0=0.04, w1=0.075, th=0.012),
        wing=dict(S=0.80, st=[(0.0, 0.10, -0.22), (0.15, 0.125, -0.23), (0.32, 0.14, -0.225),
                              (0.45, 0.125, -0.215), (0.6, 0.09, -0.205), (0.74, 0.04, -0.19),
                              (0.86, -0.02, -0.17), (0.95, -0.075, -0.145), (1.0, -0.11, -0.125)],
                  cs=[0, 0.06, 0.30, 0.40, 0.50, 0.72, 1.0], th=0.03, dihedral=0.0, fingers=None),
        fold=dict(z0=0.15, y0=0.335, len=0.52, h=0.12, droop=0.06),
    ),
    "rastas": dict(
        body=[(0.29, 0.36, 0.035, 0.035, 0.035), (0.25, 0.335, 0.095, 0.08, 0.115),
              (0.19, 0.305, 0.125, 0.10, 0.15), (0.11, 0.28, 0.14, 0.115, 0.155),
              (0.02, 0.262, 0.143, 0.12, 0.145), (-0.07, 0.252, 0.13, 0.115, 0.125),
              (-0.14, 0.25, 0.105, 0.10, 0.10), (-0.20, 0.253, 0.07, 0.075, 0.07),
              (-0.25, 0.258, 0.04, 0.045, 0.04), (-0.28, 0.262, 0.015, 0.015, 0.015)],
        body_n=18,
        rings=19,
        head=[(0.17, 0.37, 0.03, 0.03, 0.03), (0.21, 0.395, 0.06, 0.06, 0.064),
              (0.26, 0.42, 0.068, 0.063, 0.068), (0.31, 0.433, 0.067, 0.06, 0.066),
              (0.35, 0.435, 0.058, 0.052, 0.057), (0.385, 0.431, 0.042, 0.041, 0.042),
              (0.41, 0.427, 0.025, 0.026, 0.026)],
        beak=dict(base=(0.395, 0.426), tip=(0.505, 0.416), w=0.036, d=0.036, droop=1.8),
        eye=(0.0, 0.446, 0.35, 0.016),
        tilt=11,
        legs=dict(x=0.045, z=0.03, top=0.14, r=0.015, toe=0.075),
        tail=dict(base=(-0.18, 0.255), tip_y=0.205, tip_z=-0.535, side_z=-0.53, w0=0.04, w1=0.08, th=0.012),
        wing=dict(S=0.70, st=[(0.0, 0.11, -0.20), (0.15, 0.135, -0.21), (0.32, 0.15, -0.205),
                              (0.45, 0.135, -0.20), (0.6, 0.10, -0.19), (0.74, 0.05, -0.18),
                              (0.86, -0.005, -0.16), (0.95, -0.055, -0.135), (1.0, -0.09, -0.115)],
                  cs=[0, 0.25, 0.38, 0.46, 0.7, 1.0], th=0.03, dihedral=0.0, fingers=None),
        fold=dict(z0=0.14, y0=0.375, len=0.50, h=0.13, droop=0.08),
    ),
    "korppi": dict(
        body=[(0.27, 0.33, 0.035, 0.035, 0.035), (0.23, 0.31, 0.08, 0.065, 0.10),
              (0.17, 0.285, 0.10, 0.08, 0.125), (0.09, 0.26, 0.11, 0.09, 0.13),
              (0.0, 0.243, 0.112, 0.095, 0.12), (-0.08, 0.235, 0.105, 0.09, 0.105),
              (-0.15, 0.235, 0.08, 0.075, 0.08), (-0.20, 0.238, 0.055, 0.055, 0.055),
              (-0.24, 0.242, 0.03, 0.03, 0.03), (-0.26, 0.245, 0.012, 0.012, 0.012)],
        body_n=12,
        head=[(0.16, 0.315, 0.03, 0.03, 0.03), (0.20, 0.335, 0.058, 0.058, 0.07),
              (0.25, 0.36, 0.064, 0.06, 0.068), (0.30, 0.372, 0.06, 0.054, 0.058),
              (0.34, 0.372, 0.052, 0.048, 0.05), (0.37, 0.368, 0.042, 0.04, 0.042),
              (0.39, 0.364, 0.032, 0.032, 0.034)],
        beak=dict(base=(0.37, 0.362), tip=(0.50, 0.336), w=0.05, d=0.062, droop=2.2),
        eye=(0.0, 0.382, 0.335, 0.012),
        tilt=3,
        legs=dict(x=0.042, z=0.0, top=0.13, r=0.017, toe=0.075),
        tail=dict(base=(-0.13, 0.24), tip_y=0.205, tip_z=-0.54, side_z=-0.46, w0=0.045, w1=0.11, th=0.014),
        wing=dict(S=0.98, st=[(0.0, 0.15, -0.33), (0.15, 0.175, -0.35), (0.30, 0.19, -0.345),
                              (0.44, 0.18, -0.32), (0.56, 0.15, -0.28), (0.66, 0.11, -0.235),
                              (0.72, 0.085, -0.205)],
                  cs=[0, 0.3, 0.55, 1.0], th=0.035, dihedral=0.04,
                  fingers=dict(a0=0.70, n=6, L=[0.13, 0.25, 0.30, 0.29, 0.24, 0.16],
                               ang=[-0.10, 0.02, 0.14, 0.27, 0.42, 0.58], w=0.07)),
        fold=dict(z0=0.175, y0=0.33, len=0.64, h=0.12, droop=0.05),
    ),
}

C = {
    # Peippo (koiras): siniharmaa päälaki ja niska, ruosteenpunertavat kasvot ja rinta, kastanjainen selkä,
    # oliivinvihreä yläperä, mustat siivet valkoisin olkalaikuin ja siipijuovin, valkoiset ulkopyrstösulat.
    "peippo": dict(crown=H("#6e8299"), face=H("#bd7656"), breast=H("#c48466"), belly=H("#dcbfab"),
                   vent=H("#ece7e1"), mantle=H("#875839"), rump=H("#74803e"), black=H("#1c1c20"),
                   white=H("#e9e7e1"), edge=H("#c9c27a"), forehead=H("#1a1a1c"), beak=H("#7f8b97"),
                   beak_tip=H("#4a5057"), legs=H("#8a6d64"), eye=H("#0b0a0a"), tail=H("#2a2b2e"),
                   tail_mid=H("#4b4d46"), under=H("#cdc8c0"), under_ff=H("#8a8886")),
    # Laulurastas: lämpimän oliivinruskea yläpuoli, kermanvalkea alapuoli tummin nuolipilkuin,
    # kellanruskea rinta ja kyljet, kullanruskea siiven alapuoli, vaaleat jalat.
    "rastas": dict(back=H("#76604a"), back_dark=H("#64503c"), cream=H("#ede4cf"), buff=H("#dfc48f"),
                   belly=H("#f2eee6"), spot=H("#3a2a1f"), face=H("#b49a74"), throat=H("#efe6d2"),
                   malar=H("#4a3828"), ring=H("#e6dabd"), beak=H("#3b342c"), beak_base=H("#b39550"),
                   legs=H("#cfa797"), eye=H("#0c0a0a"), wing=H("#6d573f"), wing_tip=H("#4f3f2f"),
                   covert_tip=H("#b99b6a"), under=H("#d3a65c"), under_ff=H("#8e7c68"), tail=H("#665140"),
                   tail_under=H("#8a7560")),
    # Korppi: kauttaaltaan musta, yläpuolella sinivioletti kiilto, lentosulat alta harmahtavat.
    "korppi": dict(black=H("#121318"), top=H("#161a26"), hackle=H("#101115"), beak=H("#0b0b0d"),
                   legs=H("#0e0e10"), eye=H("#22170f"), wing=H("#151926"), primary=H("#17171c"),
                   under=H("#111114"), under_ff=H("#232328"), tail=H("#131623"), tail_under=H("#18181d")),
}


# ---------------------------------------------------------------------------------------------
# Geometrian apurit
# ---------------------------------------------------------------------------------------------

class Part:
    """Kerää verkon verteksit (pelin koordinaateissa), pinnat ja kulmavärit."""

    def __init__(self, name):
        self.name = name
        self.v = []          # Vector (pelin koordinaatit)
        self.f = []          # (indeksit, värifunktio(p, face_center) -> sRGB)
        self.vc = []         # värien laskennan koordinaatit (ennen asennon kallistusta)
        self.flat = []       # pinta yhtä väriä (siivet, pyrstö): väri pinnan keskeltä
        self.hint = []       # pinnan haluttu normaalin suunta (pelin koordinaatit) tai None
        self.fold = None     # verteksikohtaiset muotoavaimen sijainnit (siivet)

    def add_v(self, p):
        self.v.append(Vector(p))
        self.vc.append(Vector(p))
        return len(self.v) - 1

    def add_f(self, idx, col, flat=False, hint=None):
        self.f.append((tuple(idx), col))
        self.flat.append(flat)
        self.hint.append(hint)

    def tilt(self, deg, start=0):
        """Kallistaa verteksit start-indeksistä alkaen: etupää ylös (pystympi asento)."""
        for i in range(start, len(self.v)):
            self.v[i] = tilt_point(self.v[i], deg)


TILT_Y = 0.22


def tilt_point(p, deg):
    a = math.radians(deg)
    y, z = p.y - TILT_Y, p.z
    return Vector((p.x, TILT_Y + y * math.cos(a) + z * math.sin(a), z * math.cos(a) - y * math.sin(a)))


def resample(st, n):
    """Asemat Catmull-Rom-käyrää pitkin n renkaaseen (sileämpi ääriviiva)."""
    K = len(st)
    out = []
    for i in range(n):
        u = i * (K - 1) / (n - 1)
        k = min(int(u), K - 2)
        t = u - k
        P = [st[max(0, min(K - 1, k + o))] for o in (-1, 0, 1, 2)]
        row = []
        for f in range(5):
            p0, p1, p2, p3 = (q[f] for q in P)
            row.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
        out.append(tuple(row))
    return out


def interp_stations(st, z):
    """Asemien lineaarinen interpolointi z:n kohdalla: (cy, rx, ryt, ryb)."""
    if z >= st[0][0]:
        return st[0][1:]
    if z <= st[-1][0]:
        return st[-1][1:]
    for a, b in zip(st, st[1:]):
        if a[0] >= z >= b[0]:
            t = (a[0] - z) / (a[0] - b[0])
            return tuple(x + (y - x) * t for x, y in zip(a[1:], b[1:]))
    return st[-1][1:]


def loft(part, st, n, col, cap_front=True, cap_back=True, rs=0):
    """Suljettu ellipsiputki asemien läpi (z laskeva). t = 0 selkä."""
    rings = []
    if rs:
        st = resample(st, rs)
    for z, cy, rx, ryt, ryb in st:
        ring = []
        for k in range(n):
            t = 2 * math.pi * k / n
            ry = ryt if math.cos(t) >= 0 else ryb
            ring.append(part.add_v((rx * math.sin(t), cy + ry * math.cos(t), z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            part.add_f((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]), col)
    if cap_front:
        z, cy = st[0][0], st[0][1]
        p = part.add_v((0, cy, z + 0.6 * st[0][2]))
        for k in range(n):
            part.add_f((p, rings[0][(k + 1) % n], rings[0][k]), col)
    if cap_back:
        z, cy = st[-1][0], st[-1][1]
        p = part.add_v((0, cy, z - 0.6 * st[-1][2]))
        for k in range(n):
            part.add_f((p, rings[-1][k], rings[-1][(k + 1) % n]), col)


def sheet(part, ns, cs, mid_fn, th_fn, col, fold_fn=None):
    """Ohut suljettu levy: yläpinta + alapinta, jotka jakavat etu- ja takareunan.

    mid_fn(s, c) -> keskipinnan piste (Vector) ja ylösvektori; th_fn(s, c) -> (ylä, ala) paksuus.
    cs = jänteen jakopisteet 0..1 (väriraidat osuvat pintariveihin).
    col(side, s0, s1, c0, c1) sRGB pinnan parametrialueelle; side = 1 yläpinta, -1 alapinta.
    fold_fn(s, c, side) -> taitettu sijainti.
    """
    if isinstance(cs, int):
        cs = [j / cs for j in range(cs + 1)]
    nc = len(cs) - 1
    U = [[None] * (nc + 1) for _ in range(ns + 1)]
    L = [[None] * (nc + 1) for _ in range(ns + 1)]
    for i in range(ns + 1):
        s = i / ns
        for j in range(nc + 1):
            c = cs[j]
            m, up = mid_fn(s, c)
            tu, tl = th_fn(s, c)
            edge = j in (0, nc)
            U[i][j] = part.add_v(m + up * tu)
            if fold_fn:
                part.fold.append(fold_fn(s, c, 0 if edge else 1))
            if edge:
                L[i][j] = U[i][j]
            else:
                L[i][j] = part.add_v(m - up * tl)
                if fold_fn:
                    part.fold.append(fold_fn(s, c, -1))
    for i in range(ns):
        for j in range(nc):
            prm = (i / ns, (i + 1) / ns, cs[j], cs[j + 1])
            part.add_f((U[i][j], U[i + 1][j], U[i + 1][j + 1], U[i][j + 1]),
                       lambda p, fc, _q=prm: col(1, *_q), flat=True, hint=Vector((0, 1, 0)))
            part.add_f((L[i][j + 1], L[i + 1][j + 1], L[i + 1][j], L[i][j]),
                       lambda p, fc, _q=prm: col(-1, *_q), flat=True, hint=Vector((0, -1, 0)))


def prism(part, a, b, r0, r1, n, col, flat=1.0):
    """Kapeneva n-kulmainen putki pisteestä a pisteeseen b (pelin koordinaatit), päät suljettu."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    ref = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
    e1 = d.cross(ref).normalized()
    e2 = d.cross(e1).normalized()
    ra, rb = [], []
    for k in range(n):
        t = 2 * math.pi * (k + 0.5) / n
        o = e1 * math.cos(t) + e2 * math.sin(t) * flat
        ra.append(part.add_v(a + o * r0))
        rb.append(part.add_v(b + o * r1))
    for k in range(n):
        part.add_f((ra[k], ra[(k + 1) % n], rb[(k + 1) % n], rb[k]), col)
    part.add_f(tuple(reversed(ra)), col)
    part.add_f(tuple(rb), col)


def octa(part, c, rx, ry, rz, col):
    c = Vector(c)
    ids = [part.add_v(c + Vector(o)) for o in ((rx, 0, 0), (-rx, 0, 0), (0, ry, 0), (0, -ry, 0), (0, 0, rz), (0, 0, -rz))]
    px, nx, py, ny, pz, nz = ids
    for a, b, cc in ((px, py, pz), (py, nx, pz), (nx, ny, pz), (ny, px, pz),
                     (py, px, nz), (nx, py, nz), (ny, nx, nz), (px, ny, nz)):
        part.add_f((a, b, cc), col)


# ---------------------------------------------------------------------------------------------
# Värit
# ---------------------------------------------------------------------------------------------

def rel(st, p):
    cy, rx, ryt, ryb = interp_stations(st, p.z)
    dy = p.y - cy
    v = dy / (ryt if dy >= 0 else ryb)
    side = abs(p.x) / max(rx, 1e-4)
    return v, side


def body_colour(sp, d, c):
    st = d["body"]

    def f(p, fc):
        v, side = rel(st, p)
        z = p.z
        if sp == "peippo":
            top = c["mantle"] if z > -0.06 else mix(c["mantle"], c["rump"], ss(-0.06, -0.14, z))
            top = mix(top, c["crown"], ss(0.21, 0.26, z))
            under = mix(c["breast"], c["belly"], ss(0.06, -0.08, z))
            under = mix(under, c["vent"], ss(-0.12, -0.2, z))
            under = mix(under, c["face"], ss(0.22, 0.27, z))
            return mix(under, top, ss(0.15, 0.5, v))
        if sp == "rastas":
            top = mix(c["back"], c["back_dark"], ss(-0.08, -0.2, z))
            under = mix(c["cream"], c["buff"], max(ss(0.0, 0.2, z) * ss(-0.9, -0.2, v), ss(0.55, 0.9, side) * ss(0.25, -0.1, z)))
            belly = ss(-0.5, -0.75, v) * ss(0.12, 0.0, z)
            under = mix(under, c["belly"], belly)
            return mix(under, top, ss(0.2, 0.55, v))
        # korppi: kurkun riikinkukkosulat (hackles) hieman tummemmat
        base = mix(c["black"], c["top"], ss(0.0, 0.6, v))
        return mix(base, c["hackle"], ss(0.15, 0.25, z) * ss(-0.1, -0.6, v))
    return f


def head_colour(sp, d, c):
    st = d["head"]
    ex, ey, ez, er = d["eye"]

    def f(p, fc):
        v, side = rel(st, p)
        z = p.z
        de = math.hypot(p.y - ey, p.z - ez)
        if sp == "peippo":
            b = 0.32 - 0.65 * ss(0.32, 0.23, z)                # harmaan rajan korkeus: silmän yllä, niskassa alempana
            col = mix(c["face"], c["crown"], ss(b - 0.08, b + 0.08, v))
            if v > 0.12:
                col = mix(col, c["forehead"], ss(0.37, 0.387, z))  # musta otsanauha nokan tyvellä
            return col
        if sp == "rastas":
            col = mix(c["face"], c["back"], ss(0.05, 0.35, v))
            col = mix(col, c["throat"], ss(-0.25, -0.5, v))
            if -0.55 < v < -0.2 and 0.31 < z < 0.4 and side > 0.55:
                col = mix(col, c["malar"], 0.8)
            if v < 0.2 and side > 0.5 and z < 0.33 and hash01(fc.x, fc.y, fc.z) < 0.35:
                col = mix(col, c["malar"], 0.5)                 # korvapeitinten pilkutus
            if de < er * 1.9 and side > 0.4:
                col = mix(col, c["ring"], 0.75)
            return col
        return mix(c["black"], c["top"], ss(0.0, 0.6, v))
    return f


def wing_colour(sp, c):
    def f(a, cc, side):
        if sp == "peippo":
            if side < 0:
                return mix(c["under"], c["under_ff"], ss(0.42, 0.6, cc) + ss(0.45, 0.6, a))
            col = c["black"]
            if a < 0.4 and 0.06 < cc < 0.3:
                col = c["white"]                                 # olkalaikku (pienet peitinhöyhenet)
            elif 0.4 < cc < 0.5 and a < 0.62:
                col = c["white"]                                 # siipijuova (isojen peitinten kärjet)
            elif a > 0.45 and 0.5 < cc < 0.72 and a < 0.85:
                col = mix(c["black"], c["edge"], 0.3)            # käsisulkien kellertävät reunat
            return col
        if sp == "rastas":
            if side < 0:
                return mix(c["under"], c["under_ff"], ss(0.45, 0.62, cc) + ss(0.55, 0.75, a))
            col = mix(c["wing"], c["wing_tip"], ss(0.5, 0.95, a) + ss(0.6, 0.9, cc) * 0.4)
            if 0.38 < cc < 0.46 and a < 0.5:
                col = mix(col, c["covert_tip"], 0.35)
            return col
        if side < 0:
            return mix(c["under"], c["under_ff"], ss(0.4, 0.62, cc) + ss(0.5, 0.75, a))
        return mix(c["wing"], c["primary"], ss(0.55, 0.85, a))
    return f


# ---------------------------------------------------------------------------------------------
# Lajin rakentaminen
# ---------------------------------------------------------------------------------------------

def body_halfwidth(st, y, z):
    if z > st[0][0] or z < st[-1][0]:
        return 0.015
    cy, rx, ryt, ryb = interp_stations(st, z)
    dy = y - cy
    ry = ryt if dy >= 0 else ryb
    q = 1 - (dy / ry) ** 2
    return max(0.015, rx * math.sqrt(max(0.0, q)))


def build_species(sp):
    d, c = SPECIES[sp], C[sp]
    body, wings, head = Part(sp + "_runko"), Part(sp + "_siivet"), Part(sp + "_paa")
    wings.fold = []

    # Vartalo
    loft(body, d["body"], d["body_n"], body_colour(sp, d, c), rs=d.get("rings", 15))

    # Rastaan rinnan nuolipilkut: pienet matalat kolmiopyramidit pinnalla (tarkka pisara ilman tekstuuria).
    if sp == "rastas":
        sts = resample(d["body"], d.get("rings", 15))
        spot = lambda p, fc: c["spot"]
        k = 0
        for iz in range(13):
            for it in range(14):
                k += 1
                z = 0.25 - iz * 0.028 + (hash01(k, 1) - 0.5) * 0.02
                t = math.radians(95 + it * 12.5 + (hash01(k, 2) - 0.5) * 9)
                if z < -0.12 or (abs(t - math.pi) < 0.5 and z < 0.07):
                    continue                                  # vatsan keskusta ja perä pilkuttomat
                if hash01(k, 3) > (0.8 if z > 0.03 else 0.55):
                    continue
                for sx in (-1, 1) if it < 7 else (1,):
                    tt = t if sx > 0 else 2 * math.pi - t
                    cy, rx, ryt, ryb = interp_stations(sts, z)
                    ry = ryt if math.cos(tt) >= 0 else ryb
                    q = Vector((rx * math.sin(tt), cy + ry * math.cos(tt), z))
                    n = Vector((math.sin(tt) / rx, math.cos(tt) / ry, 0)).normalized()
                    g = Vector((0, 1, 0.35))                     # pisaran kärki ylös kurkkua kohti
                    up = (g - n * n.dot(g)).normalized()
                    sd = n.cross(up).normalized()
                    sz = 0.010 + 0.005 * hash01(k, 4)
                    a = body.add_v(q + up * sz * 1.3 - n * 0.003)
                    b = body.add_v(q - up * sz * 0.6 + sd * sz - n * 0.003)
                    cc = body.add_v(q - up * sz * 0.6 - sd * sz - n * 0.003)
                    apex = body.add_v(q + n * 0.0025)
                    for f in ((a, b, apex), (b, cc, apex), (cc, a, apex)):
                        body.add_f(f, spot, flat=True, hint=n.copy())

    # Pyrstö: levy tyvestä kärkeen, s pituus, c leveys (0 vasen, 1 oikea).
    t = d["tail"]
    z0, y0 = t["base"]

    def tail_mid(s, cc):
        u = 2 * cc - 1
        zt = t["tip_z"] + (t["side_z"] - t["tip_z"]) * abs(u) ** 1.5
        z = z0 + (zt - z0) * s
        w = t["w0"] + (t["w1"] - t["w0"]) * s ** 0.8
        y = y0 + (t["tip_y"] - y0) * s
        return Vector((u * w, y, z)), Vector((0, 1, 0))

    def tail_th(s, cc):
        k = t["th"] * (1 - 0.6 * s) * math.sin(math.pi * cc) ** 0.6
        return 0.6 * k, 0.4 * k

    def tail_col(side, s0, s1, c0, c1):
        u = abs((c0 + c1) - 1)                                 # 0 keskellä, 1 reunassa
        if sp == "peippo":
            if u > 0.72:
                return c["white"] if side < 0 else mix(c["tail"], c["white"], 0.6)
            return c["tail_mid"] if (u < 0.25 and side > 0) else c["tail"]
        return c["tail"] if side > 0 else c["tail_under"]

    sheet(body, 6, [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1.0], tail_mid, tail_th, tail_col)
    body.tilt(d["tilt"])

    # Jalat ja varpaat
    lg = d["legs"]
    lcol = lambda p, fc: c["legs"]
    for sx in (-1, 1):
        foot = Vector((sx * lg["x"], 0.012, lg["z"]))
        prism(body, foot, (sx * lg["x"] * 1.15, lg["top"], lg["z"] - 0.015), lg["r"], lg["r"] * 1.25, 4, lcol)
        for ang, ln in ((-0.45, 1.0), (0.0, 1.1), (0.45, 1.0), (math.pi, 0.75)):
            dvec = Vector((math.sin(ang) * sx, 0, math.cos(ang)))
            prism(body, foot, foot + dvec * lg["toe"] * ln + Vector((0, -0.006, 0)), lg["r"] * 0.75, lg["r"] * 0.4, 3, lcol)

    # Pää, nokka ja silmät
    loft(head, d["head"], 10, head_colour(sp, d, c), rs=9)
    bk = d["beak"]
    (bz, by), (tz, ty) = bk["base"], bk["tip"]
    st = []
    n_b = 5
    for i in range(n_b):
        s = i / n_b
        z = bz + (tz - bz) * s
        y = by + (ty - by) * s ** bk["droop"]
        k = (1 - s) ** 0.85
        st.append((z, y, bk["w"] / 2 * k, bk["d"] / 2 * k * 0.9, bk["d"] / 2 * k * 1.1))
    st.append((tz, ty, 0.004, 0.004, 0.004))

    def beak_col(p, fc):
        s = (p.z - bz) / (tz - bz)
        if sp == "peippo":
            return mix(c["beak"], c["beak_tip"], ss(0.6, 1.0, s))
        if sp == "rastas":
            v, _ = rel(st, p)
            return mix(c["beak_base"], c["beak"], ss(-0.2, 0.3, v) + ss(0.3, 0.6, s))
        return c["beak"]

    loft(head, st, 8, beak_col, cap_front=False)
    ex, ey, ez, er = d["eye"]
    cy, rx, ryt, ryb = interp_stations(d["head"], ez)
    dy = ey - cy
    xs = rx * math.sqrt(max(0.0, 1 - (dy / (ryt if dy >= 0 else ryb)) ** 2))
    for sx in (-1, 1):
        octa(head, (sx * (xs - er * 0.25), ey, ez), er * 0.55, er, er, lambda p, fc: c["eye"])
    head.tilt(d["tilt"])

    # Siivet
    w = d["wing"]
    S = w["S"]
    stn = w["st"]
    wcol = wing_colour(sp, c)
    fd = d["fold"]
    span_total = S * (stn[-1][0] if not w["fingers"] else w["fingers"]["a0"]) + (max(w["fingers"]["L"]) if w["fingers"] else 0)

    def planform(a):
        for p, q in zip(stn, stn[1:]):
            if p[0] <= a <= q[0]:
                tt = (a - p[0]) / (q[0] - p[0])
                return p[1] + (q[1] - p[1]) * tt, p[2] + (q[2] - p[2]) * tt
        return stn[-1][1], stn[-1][2]

    def folded(sx, a, cc, side, extra=0.0):
        """Siiven piste (a jänteen suunnassa 0..1 koko kärkivälistä, cc etureuna 0 .. takareuna 1)
        taitetussa asennossa vartalon kyljellä: ranne edessä ylhäällä, käsisulkien kärjet takana."""
        Lf = 0.35 * cc + 0.65 * a
        Vf = cc * (1 - 0.6 * a)
        z = fd["z0"] - fd["len"] * Lf
        y = fd["y0"] - fd["h"] * Vf - fd["droop"] * Lf
        x = body_halfwidth(d["body"], y, z) + 0.006 + 0.01 * (1 - a) + (0.003 if side >= 0 else 0.0) + extra
        return tilt_point(Vector((sx * x, y, z)), d["tilt"])

    for sx in (-1, 1):
        a_end = stn[-1][0]
        ns = len(stn) - 1

        def a_of(s):
            return stn[min(ns, int(round(s * ns)))][0]

        def mid(s, cc, sx=sx):
            a = a_of(s)
            le, te = planform(a)
            x = sx * (WING_HINGE + a * S)
            return Vector((x, WING_Y + w["dihedral"] * a * a, le + (te - le) * cc)), Vector((0, 1, 0))

        def th(s, cc):
            a = a_of(s)
            k = w["th"] * (1 - 0.75 * a) * math.sin(math.pi * cc) ** 0.7
            return 0.65 * k, 0.35 * k

        def col(side, s0, s1, c0, c1):
            a = 0.5 * (a_of(s0) + a_of(s1))
            return wcol(a * S / span_total, 0.5 * (c0 + c1), side)

        def fold_fn(s, cc, side, sx=sx):
            a = a_of(s)
            return folded(sx, a * S / span_total, cc, side)

        sheet(wings, ns, w["cs"], mid, th, col, fold_fn=fold_fn)

        fg = w["fingers"]
        if fg:
            a0 = fg["a0"]
            le0, te0 = planform(a0)
            for k in range(fg["n"]):
                ck = (k + 0.5) / fg["n"]
                root = Vector((sx * (WING_HINGE + a0 * S), WING_Y + w["dihedral"] * a0 * a0, le0 + (te0 - le0) * ck))
                ang = fg["ang"][k]
                dvec = Vector((sx * math.cos(ang), 0, -math.sin(ang)))
                perp = Vector((sx * math.sin(ang), 0, math.cos(ang)))
                Lk = fg["L"][k]
                wk = fg["w"]

                def fmid(s, cc, root=root, dvec=dvec, perp=perp, Lk=Lk, wk=wk):
                    width = wk * (1 - 0.45 * s)
                    p = root + dvec * (s * Lk) + perp * ((0.5 - cc) * width) + Vector((0, 0.035 * s * s, 0))
                    return p, Vector((0, 1, 0))

                def fth(s, cc):
                    k2 = 0.01 * (1 - 0.7 * s) * math.sin(math.pi * cc)
                    return 0.6 * k2, 0.4 * k2

                def fcol(side, s0, s1, c0, c1, Lk=Lk):
                    a = (a0 * S + 0.5 * (s0 + s1) * Lk) / span_total
                    return wcol(min(1.0, a), 0.5, side)

                def ffold(s, cc, side, k=k, Lk=Lk):
                    a = (a0 * S + s * Lk) / span_total
                    c2 = ck + (cc - 0.5) / fg["n"]
                    return folded(sx, a, c2, side, extra=0.002 * (fg["n"] - k))

                sheet(wings, 3, [0, 0.5, 1], fmid, fth, fcol, fold_fn=ffold)

    return body, wings, head


# ---------------------------------------------------------------------------------------------
# Blender-objektit
# ---------------------------------------------------------------------------------------------

def material():
    m = bpy.data.materials.get("M_Lintu") or bpy.data.materials.new("M_Lintu")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    bsdf.inputs["Roughness"].default_value = 0.85
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def to_object(part, mat, parent):
    me = bpy.data.meshes.new(part.name)
    verts = [G(*p) for p in part.v]
    me.from_pydata(verts, [], [f for f, _ in part.f])
    me.update()
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    for poly, (_, colf), flat in zip(me.polygons, part.f, part.flat):
        fc = sum((part.vc[i] for i in poly.vertices), Vector()) / len(poly.vertices)
        fcol = lin(colf(fc, fc)) if flat else None
        for li, vi in zip(poly.loop_indices, poly.vertices):
            pe = part.vc[vi] * 0.65 + fc * 0.35
            col = fcol or lin(colf(pe, fc))
            ca.data[li].color = (*col, 1.0)
    me.color_attributes.active_color = ca
    me.materials.append(mat)
    ob = bpy.data.objects.new(part.name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    # Normaalit ulospäin (suljetut kuoret)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    for f, h in zip(bm.faces, part.hint):                 # levyt ja pilkut: suunta varmasti oikein
        if h is not None and f.normal.dot(G(*h)) < 0:
            f.normal_flip()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    if part.fold:
        assert len(part.fold) == len(part.v), (part.name, len(part.fold), len(part.v))
        ob.shape_key_add(name="Basis", from_mix=False)
        k = ob.shape_key_add(name="fold", from_mix=False)
        for i, p in enumerate(part.fold):
            k.data[i].co = G(*p)
        k.value = 0.0
    return ob


def build_all():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    mat = material()
    roots = {}
    tris = {}
    for i, sp in enumerate(("peippo", "rastas", "korppi")):
        root = bpy.data.objects.new(sp, None)
        bpy.context.scene.collection.objects.link(root)
        parts = build_species(sp)
        n = 0
        for part in parts:
            ob = to_object(part, mat, root)
            n += sum(len(p.vertices) - 2 for p in ob.data.polygons)
        roots[sp] = root
        tris[sp] = n
    return roots, tris


def export(roots):
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for r in roots.values():
        r.select_set(True)
        for ch in r.children:
            ch.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_morph=True, export_morph_normal=True, export_apply=False,
                              export_image_format="NONE")


# ---------------------------------------------------------------------------------------------
# Tarkistus: GLB uudelleen ja kuvat
# ---------------------------------------------------------------------------------------------

def check_glb():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=OUT)
    rep = {}
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        me = o.data
        xs = [v.co for v in me.vertices]
        mn = [min(v[i] for v in xs) for i in range(3)]
        mx = [max(v[i] for v in xs) for i in range(3)]
        rep[o.name] = dict(tris=sum(len(p.vertices) - 2 for p in me.polygons),
                           colors=[a.name for a in me.color_attributes],
                           shape_keys=[k.name for k in me.shape_keys.key_blocks] if me.shape_keys else [],
                           min=[round(x, 3) for x in mn], max=[round(x, 3) for x in mx],
                           parent=o.parent.name if o.parent else None)
    return rep


def preview(roots):
    """Kuvat: istuva sivulta ja viistosta, lentävä alta, päältä ja viistosta, oikeassa koossa etäältä."""
    scn = bpy.context.scene
    scn.render.engine = "BLENDER_WORKBENCH"
    sh = scn.display.shading
    sh.light = "STUDIO"
    try:
        sh.color_type = "VERTEX"
    except TypeError:
        sh.color_type = "ATTRIBUTE"
    sh.show_specular_highlight = False
    sh.show_cavity = False
    scn.view_settings.view_transform = "Standard"

    cam_d = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_d)
    scn.collection.objects.link(cam)
    scn.camera = cam
    meshes = [o for r in roots.values() for o in r.children]
    for i, r in enumerate(roots.values()):
        r.location = (0, (i - 1) * 1.45, 0)

    def set_fold(v):
        for o in meshes:
            if o.data.shape_keys:
                o.data.shape_keys.key_blocks["fold"].value = v

    branch_me = bpy.data.meshes.new("oksa")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.05, radius2=0.05, depth=6.0)
    bm.to_mesh(branch_me)
    bm.free()
    bc = branch_me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    for dd in bc.data:
        dd.color = (*lin(H("#6a6458")), 1)
    branch = bpy.data.objects.new("oksa", branch_me)
    branch.rotation_euler = (math.pi / 2, 0, 0)
    branch.location = (0, 0, -0.05)
    scn.collection.objects.link(branch)

    def shot(name, loc, at, ortho=None, lens=50, res=(1600, 700)):
        scn.render.resolution_x, scn.render.resolution_y = res
        cam.location = loc
        cam.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        if ortho:
            cam_d.type = "ORTHO"
            cam_d.ortho_scale = ortho
        else:
            cam_d.type = "PERSP"
            cam_d.lens = lens
        cam_d.clip_start = 0.01
        scn.render.filepath = os.path.join(PREVIEW, name + ".png")
        bpy.ops.render.render(write_still=True)

    os.makedirs(PREVIEW, exist_ok=True)
    set_fold(1.0)
    shot("istuu_sivu", (6, 0, 0.3), (0, 0, 0.3), ortho=4.8)
    shot("istuu_toinen_sivu", (-6, 0, 0.3), (0, 0, 0.3), ortho=4.8)
    shot("istuu_viisto", (3.2, -3.6, 1.4), (0, 0, 0.25), lens=35)
    shot("istuu_takaviisto", (2.6, 4.2, 2.2), (0, 0, 0.25), lens=35)
    for i, sp in enumerate(roots):
        y = (i - 1) * 1.45
        shot(f"lahi_{sp}", (1.5, y - 1.3, 0.55), (0, y, 0.25), lens=50, res=(900, 700))
    set_fold(0.0)
    branch.hide_render = True
    shot("lentaa_alta", (0, 0, -6), (0, 0, 0.3), ortho=5.0, res=(1100, 1300))
    shot("lentaa_paalta", (0, 0, 6), (0, 0, 0.3), ortho=5.0, res=(1100, 1300))
    shot("lentaa_viisto", (4.0, -2.5, -1.2), (0, 0, 0.3), lens=35, res=(1400, 900))

    # Oikea koko: lajin pituus, istuu oksalla, kamera 4 m ja 10 m päässä, pieni kuva.
    for i, (sp, r) in enumerate(roots.items()):
        sc = LENGTH[sp] / 1.04
        r.scale = (sc, sc, sc)
        r.location = (0, (i - 1) * 0.8, 0.0)
    set_fold(1.0)
    branch.hide_render = False
    branch.scale = (0.4, 0.4, 1)
    branch.location = (0, 0, -0.02)
    for dist in (4, 10):
        shot(f"koko_{dist}m", (dist, 0, 0.6), (0, 0, 0.1), lens=30, res=(480, 270))


def main():
    roots, tris = build_all()
    export(roots)
    os.makedirs(os.path.dirname(BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    report = dict(out=OUT, size_kb=round(os.path.getsize(OUT) / 1024, 1), tris=tris)
    if PREVIEW:
        preview(roots)
        report["glb"] = check_glb()
        with open(os.path.join(PREVIEW, "report.json"), "w", encoding="utf-8") as fh:
            json.dump(report, fh, indent=1, ensure_ascii=False)
    print("LINNUT", json.dumps(report, ensure_ascii=False))


try:
    main()
except Exception:
    import traceback
    traceback.print_exc()
    raise

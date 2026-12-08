"""Tietäjän kotipaikka metsässä: pieni koju, matala pöytä, matala penkki ja kolme käräjäkiveä.
Vie tiedoston assets/sagehome.glb; peli sijoittelee mallit nimen mukaan (kohtaus `sagehome`).
Tietäjä itse ja kantele ovat tiedostossa runolaulaja.glb.

Käyttää homestead.py:n rakentajaa (HB) ja materiaaleja sekä household.py:n apuja (HH, lathe).
Aja taustalla (alle minuutti):

    blender --background --factory-startup --python assets-src/blender/sagehome.py

Vientikansio: KALEVALA_ASSETS_OUT. Esikatselukuvat: KALEVALA_PREVIEW=<polku ilman päätettä>.

Koordinaatit: Z ylös, etusivu suuntaan -Y (pelissä +Z), origo pohjan keskellä maan tasossa. Mitat metreinä.
- koju: seinät 2,5 x 2,3 m pystyistä halkaistuista riu'uista, räystäs 1,35 m, harja noin 2,5 m. Harja
  kulkee Y-suunnassa ja oviaukko (0,78 x 1,38 m, keskellä x = -0,12) on päädyssä -Y, jossa katto
  ulottuu 0,6 m seinän yli. Tuohikatto, jonka pitävät paikallaan harjalla ristikkäiset riu'ut, ja
  harjalla turve. Sisätila on pimeä eikä kulkukelpoinen. Törmäyslaatikko: puolileveys 1,4, syvyys ±1,3.
- poyta_matala: 1,35 x 0,62 m, levyn pinta 0,62 m. Päällä puukuppi ja kulho (samaa verkkoa).
- penkki_matala: halkaistu hirsi X-suunnassa, pituus 1,7 m, leveys 0,34 m, istuinpinta 0,38 m
  (runolaulajan istuvien leikkeiden korkeus).
- karajakivi_a, _b, _c: istuttavan kokoisia harmaita luonnonlohkareita, noin 0,95 x 0,75 m, laki 0,42-0,48 m
  maasta, pohja 0,2 m maan alla. Törmäys: ympyrä, säde 0,45 m.
"""
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector, Matrix

_HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender"
exec(open(os.path.join(_HERE, "homestead.py"), encoding="utf-8").read().split('if __name__ == "__main__":')[0])
exec(open(os.path.join(_HERE, "household.py"), encoding="utf-8").read().split('if __name__ == "__main__":')[0])

OUT = os.environ.get("KALEVALA_ASSETS_OUT", OUT)


def make_sage_materials():
    """Pihapiirin turve ja pimeä sisus, talousesineiden puu, kaarna ja tuohi sekä harmaa kivi."""
    make_materials()
    hs = dict(MATS)
    make_household_materials()
    for k in ("turf", "dark"):
        MATS[k] = hs[k]
    # Koju on metsän varjossa: puu on harmaantunutta ja kaarna vaaleampaa kuin talousesineissä, jottei se mustu pelissä.
    # Nimet osuvat pelin prepareMaterials-sääntöihin (Wood, PoleBark).
    wd, wn = wood_px(seed=8)
    wd = np.clip(wd * np.array([1.5, 1.42, 1.3], dtype=np.float32), 0, 1)
    MATS["wood"] = pbr("M_SageWood", save_px(wd, "sh_wood_diff"), save_px(wn, "sh_wood_nor", "Non-Color"), rough=0.9)
    bd, bn = scan("tex_pine_bark", "pine_bark", 512, "sh_bark", gain=(1.45, 1.55, 1.6))
    MATS["bark"] = pbr("M_SagePoleBark", bd, bn, rough=0.95)
    d = load_px(os.path.join(DL, "tex_mossy_rock", "mossy_rock_Diffuse_1k.jpg"), 512)
    lum = np.clip(0.40 + 0.62 * d.mean(axis=-1, keepdims=True), 0, 1)      # sammalen väri pois: pelkkä kiven rakenne
    rd = np.repeat(lum, 3, axis=-1).astype(np.float32)
    rn = load_px(os.path.join(DL, "tex_mossy_rock", "mossy_rock_nor_gl_1k.jpg"), 512)
    MATS["rock"] = pbr("M_SageRock", save_px(rd, "sh_rock_diff"), save_px(rn, "sh_rock_nor", "Non-Color"), rough=1.0, twosided=False)


# ---------- koju ----------
HX, HY = 1.25, 1.15         # seinien keskiviivat
ZE, ZR = 1.35, 2.32         # seinän yläreuna räystäällä ja harjan korkeus seinälinjalla
SL = (ZR - ZE) / HX         # katon kaltevuus
DOOR = (-0.51, 0.27, 1.38)  # oviaukko x0, x1, korkeus


def build_hut(col):
    b = HH("koju", 301)
    rng = b.rng

    def grey(p):
        damp = 0.72 + 0.28 * min(1.0, max(0.0, p[2] / 0.5))
        k = damp * (0.84 + 0.13 * nz(p, 1.7, 3.0))
        return (k * 0.9, k * 0.97, k * 1.04)           # harmaantunut puu

    def stake(x, y, z0, z1, r=0.066):
        """Pystyriuku: sävy ja paksuus vaihtelevat, pää hieman vinossa."""
        t = rng.uniform(0.84, 1.1)
        mat = "bark" if rng.random() < 0.22 else "wood"
        b.tube([V((x + rng.uniform(-.008, .008), y + rng.uniform(-.008, .008), z0)), V((x + rng.uniform(-.015, .015), y + rng.uniform(-.015, .015), z1))],
               [r * rng.uniform(0.96, 1.1), r * rng.uniform(0.85, 1.0)], mat, 6, lambda p, t=t: tuple(c * t for c in grey(p)), vtile=0.8, urep=0.8)

    # Sivuseinät
    n = 18
    for sx in (-1, 1):
        for i in range(n):
            y = -HY + (i + 0.5) * 2 * HY / n
            stake(sx * HX, y, -0.12, ZE + rng.uniform(-0.03, 0.02))
    # Päädyt: riu'ut katon lappeeseen asti; etupäädyssä oviaukko
    n = 20
    for sy in (-1, 1):
        for i in range(n):
            x = -HX + (i + 0.5) * 2 * HX / n
            top = ZR - abs(x) * SL - 0.03
            if sy < 0 and DOOR[0] < x < DOOR[1]:
                stake(x, sy * HY, DOOR[2] + 0.08, top)
            else:
                stake(x, sy * HY, -0.12, top)
    # Nurkkapaalut, vaakariu'ut ja oven pielet
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.pole(V((sx * (HX + 0.03), sy * (HY + 0.03), -0.2)), V((sx * (HX + 0.02), sy * (HY + 0.02), ZE + 0.06)), 0.085, "bark", 7, (0.74, 0.7, 0.65), taper=0.9)
        for z in (0.42, 1.08):
            b.pole(V((sx * (HX + 0.09), -HY - 0.12, z)), V((sx * (HX + 0.09), HY + 0.14, z + 0.02)), 0.032, "bark", 5, (0.66, 0.62, 0.57))
    b.pole(V((-HX - 0.12, HY + 0.09, 0.75)), V((HX + 0.14, HY + 0.09, 0.78)), 0.032, "bark", 5, (0.66, 0.62, 0.57))
    for x in (DOOR[0] - 0.02, DOOR[1] + 0.02):
        b.pole(V((x, -HY - 0.07, -0.15)), V((x, -HY - 0.06, DOOR[2] + 0.14)), 0.06, "bark", 7, (0.78, 0.74, 0.68), taper=0.92)
    b.pole(V((DOOR[0] - 0.2, -HY - 0.09, DOOR[2] + 0.07)), V((DOOR[1] + 0.2, -HY - 0.09, DOOR[2] + 0.05)), 0.065, "bark", 7, (0.76, 0.72, 0.66), taper=0.94)
    # Pimeä sisus: laatikko seinien sisäpuolella, jottei riukujen raoista näe läpi
    ix, iy = HX - 0.1, HY - 0.1
    for (p0, p1) in (((-ix, iy), (ix, iy)), ((-ix, -iy), (-ix, iy)), ((ix, iy), (ix, -iy))):
        b.face([V((p0[0], p0[1], -0.05)), V((p1[0], p1[1], -0.05)), V((p1[0], p1[1], ZE)), V((p0[0], p0[1], ZE))], "dark")
    for sy in (-1, 1):
        y = sy * iy
        if sy > 0:
            b.face([V((-ix, y, ZE)), V((ix, y, ZE)), V((0, y, ZR - 0.05))], "dark")
    b.face([V((-ix, -iy, -0.05)), V((DOOR[0], -iy, -0.05)), V((DOOR[0], -iy, ZE)), V((-ix, -iy, ZE))], "dark")
    b.face([V((DOOR[1], -iy, -0.05)), V((ix, -iy, -0.05)), V((ix, -iy, ZE)), V((DOOR[1], -iy, ZE))], "dark")
    b.face([V((-ix, -iy, DOOR[2])), V((ix, -iy, DOOR[2])), V((0, -iy, ZR - 0.05))], "dark")
    b.face([V((-ix, -iy, 0.015)), V((ix, -iy, 0.015)), V((ix, iy, 0.015)), V((-ix, iy, 0.015))], "dark")
    # Lankkuovi raollaan
    plank_door(b, (DOOR[0] + 0.04, -HY - 0.11, 0.04), DOOR[1] - DOOR[0] - 0.06, DOOR[2] - 0.06, math.radians(-64))

    # Katto: kantavat riu'ut, tuohilevyt limittäin, painoriu'ut ja harjaturve
    Y0, Y1 = -HY - 0.6, HY + 0.32
    XE = HX + 0.34                                  # räystään ulkoreuna
    def roof(s, y, d, lift):
        """Piste lappeella: d = vaakaetäisyys harjalta, lift = korkeus lappeen pinnasta."""
        nrm = V((s * SL, 0, 1)).normalized()
        sag = -0.035 * math.sin(math.pi * (y - Y0) / (Y1 - Y0))
        return V((s * d, y, ZR + 0.06 - d * SL + sag)) + nrm * lift
    b.pole(V((0, Y0 - 0.12, ZR + 0.0)), V((0, Y1 + 0.1, ZR + 0.0)), 0.06, "bark", 7, (0.66, 0.62, 0.56), taper=0.92)
    for s in (-1, 1):
        for d in (0.5, 0.95, XE - 0.08):
            # Riuku notkuu katon mukana, jottei se puhkaise tuohta keskeltä
            b.tube([roof(s, y, d, -0.06) for y in (Y0 - 0.06, (Y0 + Y1) / 2 - 0.6, (Y0 + Y1) / 2 + 0.6, Y1 + 0.05)],
                   [0.038, 0.036, 0.034, 0.032], "bark", 6, (0.62, 0.58, 0.53))
        bark = lambda p: tuple(c * (0.78 + 0.22 * nz(p, 2.6, 7.0)) for c in (1.18, 1.12, 1.02))
        b.grid(lambda u, v, s=s: roof(s, Y0 + 0.03 + (Y1 - Y0 - 0.06) * u, XE * (1 - v), 0.0), 8, 4, "birch",
               lambda p: tuple(c * 0.5 for c in bark(p)), uvfn=lambda u, v: (u * 2.4, v * 1.3))
        rows, cols = 4, 5
        for r_ in range(rows):                      # räystäältä ylös: ylempi rivi alemman päällä
            d0 = XE + 0.04 - r_ * (XE / rows)
            d1 = max(0.0, d0 - XE / rows - 0.12)
            for c in range(cols):
                w = (Y1 - Y0) / cols
                y0 = Y0 + c * w - rng.uniform(0.02, 0.07)
                y1 = Y0 + (c + 1) * w + rng.uniform(0.02, 0.07)
                base = 0.012 + 0.012 * ((c + r_) % 2)
                curl = rng.uniform(0.01, 0.05)
                skew = rng.uniform(-0.04, 0.04)
                t = rng.uniform(0.74, 1.06)
                uo, vo = rng.random(), rng.random()
                def sheet(u, v, s=s, y0=y0, y1=y1, d0=d0, d1=d1, base=base, curl=curl, skew=skew):
                    edge = (1 - v) ** 3 * curl + (abs(2 * u - 1) ** 4) * curl * 0.5
                    return roof(s, y0 + (y1 - y0) * u, d0 + skew * (u - 0.5) + (d1 - d0) * v, base + edge + 0.03 * (1 - v))
                def tint(p, t=t):
                    moss = max(0.0, nz(p, 1.1, 12.0) - 0.05) * 1.2
                    k = bark(p)
                    return (k[0] * t * (1 - 0.42 * moss), k[1] * t * (1 - 0.18 * moss), k[2] * t * (1 - 0.5 * moss))
                b.grid(sheet, 3, 3, "birch", tint, uvfn=lambda u, v, uo=uo, vo=vo: (uo + u * 0.5, vo + v * 0.4))
        # Harjaturve valuu molemmille lappeille epätasaisena
        tcol = lambda p: (0.62 + 0.14 * nz(p, 1.2, 1.0), 0.72 + 0.12 * nz(p, 0.9, 5.0), 0.48 + 0.1 * nz(p, 1.6, 2.0))
        def turf(u, v, s=s):
            y = Y0 + 0.02 + (Y1 - Y0 - 0.04) * u
            width = 0.4 + 0.13 * nz((y * 1.7, s * 3.0, 0), 1.0, 6.0)
            h = 0.11 * math.sqrt(max(0.0, 1 - v ** 2)) + 0.02 * nz((y * 4, v * 2, s), 1.0, 2.0)
            return roof(s, y, width * v, 0.03 + h * (1 - 0.15 * v))
        b.grid(turf, 14, 4, "turf", tcol, uvfn=lambda u, v: (u * 2.2, v * 0.35))
    for y in (Y0 + 0.02, Y1 - 0.02):                # turpeen päät umpeen
        pts = [roof(-1, y, 0.4 * k, 0.03 + 0.11 * math.sqrt(1 - k * k)) for k in (1.0, 0.75, 0.4)] + \
              [roof(1, y, 0.4 * k, 0.03 + 0.11 * math.sqrt(1 - k * k)) for k in (0.0, 0.4, 0.75, 1.0)]
        b.face(pts if y < 0 else list(reversed(pts)), "turf", (0.45, 0.48, 0.34), tile=1.2)
    for i in range(5):                              # painoriu'ut pareittain, ristissä harjalla
        y = Y0 + 0.22 + i * (Y1 - Y0 - 0.44) / 4
        for s in (-1, 1):
            yy = y + s * 0.04
            a = roof(s, yy + rng.uniform(-0.05, 0.05), XE + rng.uniform(0.02, 0.1), 0.1)
            m = roof(s, yy, 0.12, 0.19)
            d = (m - a).normalized()
            b.tube([a, m, m + d * rng.uniform(0.3, 0.42)], [0.036, 0.032, 0.024], "bark", 6, (0.7, 0.66, 0.6), vtile=0.9)
    # Kynnyskivi
    lump(b, V((-0.12, -HY - 0.42, -0.07)), 0.34, 0.22, 0.14, 5.0, "rock", 12, 7, flat=0.6)
    return b.finish(col)


# ---------- kivet ----------
def lump(b, c, rx, ry, rz, seed, mat, nu, nv, flat=0.5, top=None):
    """Luonnonlohkare: pallo, jonka laki on painettu loivaksi ja kyljet lohkeilleet tasoiksi.
    top = laen korkeus keskipisteestä (oletus rz)."""
    rng = random.Random(int(seed * 97))
    planes = []
    for i in range(6):                              # lohkopinnat kyljissä
        a = math.tau * (i + rng.uniform(-0.3, 0.3)) / 6
        planes.append((V((math.cos(a), math.sin(a), rng.uniform(0.1, 0.75))).normalized(), rng.uniform(0.76, 0.93)))
    top = rz if top is None else top
    tilt = V((rng.uniform(-0.07, 0.07), rng.uniform(-0.07, 0.07), 1)).normalized()
    planes.append((tilt, 1 - 0.28 * flat))

    def fn(u, v):
        a, t = u * math.tau, (v - 0.5) * math.pi
        d = V((math.cos(a) * math.cos(t), math.sin(a) * math.cos(t), math.sin(t)))
        r = 1 + 0.16 * nz(d, 1.3, seed) + 0.05 * nz(d, 3.4, seed + 2)
        for n, lim in planes:                       # pehmeä leikkaus tasolla
            k = d.dot(n) * r
            if k > lim:
                r *= (lim + (k - lim) * 0.16) / k
        r *= 1 + 0.018 * nz(d, 8.0, seed + 5)
        return V((d.x * r * rx, d.y * r * ry, d.z * r * rz))
    peak = max(fn(i / 24, j / 12).z for i in range(24) for j in range(13))
    k = top / peak

    def pt(u, v):
        p = fn(u, v)
        return c + V((p.x, p.y, p.z * k if p.z > 0 else p.z))

    def tint(p):
        q = p - c
        g = 0.86 + 0.1 * nz(p, 2.2, seed) + 0.07 * nz(p, 7.5, seed + 1)
        low = min(1.0, max(0.0, (p[2] + 0.02) / 0.16))          # maan rajassa kostea ja tumma
        g *= 0.66 + 0.34 * low
        lichen = max(0.0, nz(p, 5.2, seed + 9) - 0.22) * (1.4 if q.z > 0 else 0.3)
        return (g * (1.04 + 0.1 * lichen), g * (1.0 + 0.16 * lichen), g * (0.95 - 0.02 * lichen))    # peli sävyttää kivet sinertäviksi
    # Laatikkoprojektio: saumaton myös navoilla
    P = [[pt(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)]
    B = [[b.bm.verts.new(P[j][i % nu]) if i < nu else None for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv + 1):
        B[j][nu] = B[j][0]
    south, north = b.bm.verts.new(P[0][0]), b.bm.verts.new(P[nv][0])
    for j, pole in ((0, south), (nv, north)):
        for i in range(nu):
            b.bm.verts.remove(B[j][i])
        B[j] = [pole] * (nu + 1)
    mi = b.mi(mat)
    for j in range(nv):
        for i in range(nu):
            vs = []
            for w in (B[j][i], B[j][i + 1], B[j + 1][i + 1], B[j + 1][i]):
                if w not in vs:
                    vs.append(w)
            f = b.bm.faces.new(vs)
            f.material_index = mi
            f.smooth = True
            f.normal_update()
            m = max(range(3), key=lambda q: abs(f.normal[q]))
            for l in f.loops:
                p = l.vert.co
                l[b.uv].uv = ((p.y, p.z) if m == 0 else (p.x, p.z) if m == 1 else (p.x, p.y))
                l[b.uv].uv = (l[b.uv].uv[0] / 0.9 + seed, l[b.uv].uv[1] / 0.9)
                l[b.col] = b._c(tint, p)


STONES = [
    ("karajakivi_a", 0.50, 0.41, 0.36, 3.0, 0.46),
    ("karajakivi_b", 0.57, 0.48, 0.34, 14.0, 0.42),
    ("karajakivi_c", 0.55, 0.38, 0.36, 23.0, 0.48),
]


def build_stones(col):
    out = []
    for name, rx, ry, rz, seed, top in STONES:
        b = HH(name, 320)
        lump(b, V((0, 0, 0.10)), rx, ry, rz, seed, "rock", 26, 15, flat=0.75, top=top - 0.10)
        out.append(b.finish(col))
    return out


# ---------- huonekalut ----------
SEAT_H, SEAT_L, SEAT_R = 0.38, 1.7, 0.17


def build_low_bench(col):
    b = HH("penkki_matala", 331)
    L, H, R = SEAT_L, SEAT_H, SEAT_R
    b.grid(lambda u, v: V((-L / 2 + L * u, math.cos(math.pi + math.pi * v) * R, H + math.sin(math.pi + math.pi * v) * R * 0.8)),
           8, 7, "bark", (0.78, 0.75, 0.71), uvfn=lambda u, v: (v * 0.6, u * L / 0.8))
    wear = lambda p: tuple(c * (0.9 + 0.1 * nz(p, 3.0, 2.0)) for c in (0.76, 0.77, 0.76))
    b.face([V((-L / 2, -R, H)), V((L / 2, -R, H)), V((L / 2, R, H)), V((-L / 2, R, H))], "wood", wear, tile=0.7, uaxis=(0, 1, 0))
    for sx in (-1, 1):
        pts = [V((sx * L / 2, math.cos(math.pi + math.pi * j / 7) * R, H + math.sin(math.pi + math.pi * j / 7) * R * 0.8)) for j in range(8)]
        b.face(pts if sx > 0 else list(reversed(pts)), "wood", (0.9, 0.84, 0.74), tile=0.4)
        for sy in (-1, 1):
            b.pole(V((sx * 0.74, sy * 0.2, -0.06)), V((sx * 0.62, sy * 0.06, H - 0.07)), 0.034, "bark", 6, (0.74, 0.7, 0.66), taper=0.9)
    return b.finish(col)


def build_low_table(col):
    b = HH("poyta_matala", 341)
    L, W, H, T = 1.35, 0.62, 0.62, 0.05
    for i in range(3):
        w = W / 3 - 0.01
        k = 0.76 + 0.1 * b.rng.random()
        b.box(V((b.rng.uniform(-0.03, 0.03), -W / 2 + (i + 0.5) * W / 3, H - T / 2)), (L + b.rng.uniform(-0.08, 0.05), w, T), "wood",
              (k * 0.94, k * 0.96, k * 0.96), tile=0.7, grain=0)
    for sx in (-1, 1):                              # ristijalat päissä ja poikkipuu
        x = sx * 0.45
        for sy in (-1, 1):
            b.pole(V((x + sy * 0.025, sy * 0.3, -0.06)), V((x + sy * 0.025, -sy * 0.24, H - T)), 0.034, "bark", 6, (0.74, 0.7, 0.66), taper=0.92)
        b.pole(V((x, -0.29, H - T - 0.03)), V((x, 0.29, H - T - 0.03)), 0.03, "wood", 6, (0.7, 0.65, 0.58))
    b.pole(V((-0.5, 0, 0.27)), V((0.5, 0, 0.27)), 0.026, "bark", 6, (0.72, 0.68, 0.63))
    wood = lambda p: tuple(c * (0.88 + 0.12 * nz(p, 9.0, 4.0)) for c in (0.62, 0.47, 0.31))
    lathe(b, [(0.0, 0.004), (0.034, 0.0), (0.043, 0.03), (0.041, 0.075), (0.036, 0.074), (0.035, 0.03), (0.0, 0.016)], 12, "wood", wood, c=(0.36, 0.1, H))
    lathe(b, [(0.0, 0.004), (0.06, 0.0), (0.115, 0.04), (0.125, 0.068), (0.117, 0.067), (0.1, 0.04), (0.0, 0.014)], 14, "wood", wood, c=(-0.24, -0.06, H))
    return b.finish(col)


def build_sagehome(export=True):
    col = bpy.data.collections.get("GAME")
    if not col:
        col = bpy.data.collections.new("GAME")
        bpy.context.scene.collection.children.link(col)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    make_sage_materials()
    obs = [build_hut(col), build_low_table(col), build_low_bench(col), *build_stones(col)]
    bpy.context.view_layer.update()
    out = {o.name: {"tris": sum(len(p.vertices) - 2 for p in o.data.polygons), "dim": [round(d, 2) for d in o.dimensions]} for o in obs}
    if export:
        for o in bpy.context.view_layer.objects:
            o.select_set(o in obs)
        bpy.context.view_layer.objects.active = obs[0]
        path = os.path.join(OUT, "sagehome.glb")
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True,
            export_image_format='WEBP', export_image_quality=82,
            export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
            export_apply=True, export_animations=False, export_yup=True,
            export_cameras=False, export_lights=False,
        )
        out["glb_mb"] = round(os.path.getsize(path) / 1e6, 2)
    return out


def preview_scene(prefix):
    sc = bpy.context.scene
    obs = {o.name: o for o in bpy.data.collections["GAME"].objects}
    obs["poyta_matala"].location = (0.9, -3.6, 0)
    obs["penkki_matala"].location = (0.9, -2.8, 0)
    for i, n in enumerate(("karajakivi_a", "karajakivi_b", "karajakivi_c")):
        obs[n].location = (3.2 + i * 1.5, -2.2 - 0.4 * (i % 2), 0)
    bpy.ops.mesh.primitive_plane_add(size=60)
    gm = bpy.data.materials.new("pv_g")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.09, 0.11, 0.05, 1)
    bpy.context.object.data.materials.append(gm)
    sun = bpy.data.objects.new("pv_sun", bpy.data.lights.new("pv_sun", 'SUN'))
    sun.data.energy = 3.5
    sun.rotation_euler = (0.85, 0.2, 0.7)
    sc.collection.objects.link(sun)
    wd = bpy.data.worlds.new("pv_world")
    wd.use_nodes = True
    wd.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.68, 0.75, 1)
    sc.world = wd
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    for name, tgt, pos, lens in (
        ("a", (0.6, -1.0, 1.0), (4.6, -8.4, 2.3), 38), ("b", (0, 0, 1.3), (-4.6, -4.2, 2.8), 38),
        ("c", (4.7, -2.3, 0.2), (4.2, -5.6, 1.5), 38), ("d", (0.9, -3.2, 0.4), (2.7, -5.6, 1.5), 40),
        ("e", (0, 0, 1.2), (4.2, 5.2, 2.6), 38),
    ):
        cam.location = V(pos)
        cam.rotation_euler = (V(tgt) - V(pos)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.render.filepath = prefix + "_" + name + ".png"
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    print("SAGEHOME", build_sagehome())
    if os.environ.get("KALEVALA_PREVIEW"):
        preview_scene(os.environ["KALEVALA_PREVIEW"])

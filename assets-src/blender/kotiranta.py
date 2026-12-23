"""Uuden matkan alun rakennukset: sankarin puoliksi palanut koti ja muorin turvekota.
Vie tiedostot assets/kotitalo.glb (kohtaus `home`) ja assets/muorinkota.glb (kohtaus `muori`).

Käyttää lakeruin.py:n (ja sen kautta lakeside.py:n, homestead.py:n ja household.py:n) rakentajia. Aja taustalla:

    blender --background --factory-startup --python assets-src/blender/kotiranta.py

Vientikansio: KALEVALA_ASSETS_OUT. Esikatselukuvat: KALEVALA_PREVIEW=<polku ilman päätettä>.

Koordinaatit: Z ylös, etusivu -Y (pelissä +Z), origo pohjan keskellä maan tasossa. Mitat metreinä.
- koti_palanut: hirsitalo, seinälinjat x = ±3,1 ja y = ±1,7. +X-pää on pystyssä turvekattoineen (harja noin 3,5),
  -X-pää on palanut matalaksi. Väliseinä x = 0,95 on hiiltynyt ja sulkee pystyssä olevan pään. Oviaukko kuten
  mökissä (keskellä x = -0,5). Törmäyslaatikko: puolileveys 3,4, syvyys ±1,95.
- muorinkota: jyrkkäharjainen turvekota, puolileveys maassa 2,2, pituus y = -2,2..2,2, harja 3,6. Eteen työntyvä
  hirsikehyksinen eteinen (y = -3,45..-2,2, puolileveys 0,85), ovella talja. Savuaukko etupäädyn huipulla.
  Törmäyslaatikko: puolileveys 2,3, edestä 3,45, takaa 2,4. Ei kulkukelpoista sisätilaa.
"""
import os
_HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender"
exec(open(os.path.join(_HERE, "lakeruin.py"), encoding="utf-8").read().rsplit('if __name__ == "__main__":', 1)[0])

HX = 3.1                       # talon seinälinja; muut mitat ovat mökin (CY, NC, DOOR, WINDOW)
MID = 0.95                     # väliseinä: tästä oikealle katto on tallella


_char = char


def char(seed, lo=0.13, hi=0.27, ash=0.3):
    """Hiilen sävy vaaleampana kuin lakeruin.py:ssä: varjossa pelkkä musta söisi hirsien muodot. Paikoin valkoista tuhkaa."""
    base = _char(seed, lo * 2.1 + 0.06, hi * 2.1 + 0.08, ash)

    def fn(p):
        c = base(p)
        a = 0.34 * max(0.0, nz((p[0], p[1], p[2] * 3), 2.4, seed + 3)) + 0.12 * max(0.0, nz(p, 9.0, seed + 5))
        g = (c[0] * (1 + 0.35 * nz(p, 3.0, seed)) + a) * 0.95
        return (min(1.0, g * 1.0), min(1.0, g * 1.14), min(1.0, g * 1.4))    # kumoaa puutekstuurin ruskean: hiili on harmaanmustaa
    return fn


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def mix(a, c, k):
    return tuple(a[i] * (1 - k) + c[i] * k for i in range(3))


def scorched(seed, sound, lo=-0.2, hi=2.3):
    """Puun sävy: vasemmalla hiiltä, oikealla ehjää hirttä. Raja kulkee epätasaisesti ja noki nousee ylöspäin."""
    burnt = char(seed)

    def fn(p):
        edge = p[0] + 0.7 * nz(p, 1.1, seed) - 0.22 * p[2]
        return mix(burnt(p), sound(p), smooth((edge - lo) / (hi - lo)))
    return fn


def build_home(col):
    b = HH("koti_palanut", 311)
    rng = b.rng
    OV = 0.28
    tint = scorched(3, log_tint(0, 2.2))

    # nokinen maa: reuna painuu maan sisään, joten raja on repaleinen eikä pyöreä
    def soil(u, v):
        a = u * math.tau
        r = 1 + 0.16 * nz((math.cos(a) * 2, math.sin(a) * 2, 1), 1.0, 3.0) + 0.1 * nz((math.cos(a) * 6, math.sin(a) * 6, 2), 1.0, 8.0)
        x, y = -1.25 + math.cos(a) * v * r * 3.1, math.sin(a) * v * r * 2.75
        return V((x, y, 0.085 - 0.13 * smooth((v - 0.66) / 0.34) + 0.045 * nz((x, y, 0), 1.9, 6.0) * smooth((v - 0.5) / 0.3)))

    def soot(p):
        r = math.hypot((p[0] + 1.25) / 3.1, p[1] / 2.75)
        k = smooth((r - 0.55) / 0.5 + 0.35 * nz(p, 1.7, 4.0))
        q = 0.17 + 0.05 * nz(p, 5.0, 5.0)
        return mix((q * 1.05, q, q * 0.95), (0.34, 0.29, 0.23), k)
    b.grid(soil, 64, 12, "plain", soot, uvfn=lambda u, v: (math.cos(u * math.tau) * v * 2.2, math.sin(u * math.tau) * v * 2.2))

    for (x, y) in ((-HX + .15, -CY + .15), (HX - .15, -CY + .15), (-HX + .15, CY - .15), (HX - .15, CY - .15), (0.9, CY - .1), (0.9, -CY + .1), (-1.9, -CY + .1)):
        stone(b, (x, y, 0.02), 0.27 + rng.uniform(-0.04, 0.05), 40 + x * 3 + y)

    def pieces(lo, hi, broken):
        """Palaneella osalla hirsi on pätkinä, ehjällä yhtenä."""
        out, x = [], lo
        while x < hi - 0.05:
            e = min(hi, x + rng.uniform(0.7, 1.5)) if broken(x) else hi
            out.append((x, e))
            x = e + (rng.uniform(0.0, 0.1) if e < hi else 0)
        return out

    def stand(x, low, start, end):
        """Kuinka monta kerrosta on pystyssä kohdassa x."""
        return low(x) + (NC + 1 - low(x)) * smooth((x - start) / (end - start))
    front = lambda x: stand(x, lambda q: 2.6 + 1.4 * math.sin(q * 1.9 + 0.4), -0.2, 0.6)
    back = lambda x: stand(x, lambda q: 5.2 + 1.8 * math.sin(q * 1.5 + 2.0), -1.0, 0.8)
    gap = [(DOOR[0], DOOR[1], -1, DOOR[2])]
    for i in range(NC):
        z = Z0 + i * DZ
        for sy, gaps, hf in ((-1, gap, front), (1, [], back)):
            for s0, s1 in cut_segments(-HX - OV, HX + OV, gaps, z):
                for a, c in pieces(s0, s1, lambda x: x < MID):
                    h = hf(a + 0.2)
                    if i >= h:
                        continue
                    if i >= h - 1 and a < MID:
                        c = a + (c - a) * rng.uniform(0.4, 0.95)
                    j = 0.02 if a < MID else 0.004
                    hirsi(b, (a, sy * CY + rng.uniform(-j, j), z), (c, sy * CY + rng.uniform(-j, j), z), R_LOG * (rng.uniform(0.84, 1.0) if a < -0.2 else 1), tint, sag=-0.004)

    # päädyt ja väliseinä: oikea pääty ikkunoineen ehjä, väliseinä hiiltynyt, vasen pääty matala
    low_end = lambda y: 2.4 + 1.6 * math.sin(y * 2.1 + 1.0)
    k = 0
    while True:
        z = Z0 + (k + 0.5) * DZ
        hl = CY + OV if z + R_LOG <= Z_EAVE else CY - (z + R_LOG - Z_EAVE) / PITCH - 0.12
        if hl < 0.15:
            break
        hl = min(hl, CY + OV)
        for s0, s1 in cut_segments(-hl, hl, [WINDOW], z):
            hirsi(b, (HX, s0, z), (HX, s1, z), R_LOG, tint, sag=-0.004)
        inner = min(hl, CY)
        hirsi(b, (MID, -inner, z), (MID, inner, z), R_LOG * 0.95, char(5, 0.1, 0.24), sag=-0.004)
        for a, c in pieces(-CY - OV, CY + OV, lambda _: True):
            if k < low_end((a + c) / 2):
                hirsi(b, (-HX, a, z), (-HX, c, z), R_LOG * rng.uniform(0.82, 1.0), tint, sag=-0.004)
        k += 1
    ztop = Z0 + (k - 0.5) * DZ + R_LOG
    for x, t in ((HX, tint), (MID, char(6, 0.1, 0.2))):
        hl = CY - (ztop - Z_EAVE) / PITCH
        b.face([V((x, hl, ztop)), V((x, -hl, ztop)), V((x, 0, Z_EAVE + CY * PITCH + 0.02))], "wood", t, tile=0.6, uaxis=(0, 1, 0))

    # oviaukon pielet, kynnys ja ulos potkaistu ovi
    for x, h in ((DOOR[0] - 0.06, 1.45), (DOOR[1] + 0.06, 1.72)):
        b.box(V((x, -CY, h / 2 + 0.05)), (0.12, 0.3, h), "wood", scorched(8, lambda p: (0.6, 0.55, 0.48), -2.2, 1.6), tile=0.8, grain=2)
    b.box(V((-0.5, -CY - 0.05, 0.05)), (0.95, 0.4, 0.08), "wood", char(9, 0.12, 0.22), tile=0.8, grain=0)
    b.box(V((-1.75, -CY - 0.95, 0.07)), (0.85, 1.45, 0.05), "wood", char(10, 0.14, 0.26), tile=0.8,
          rot=Matrix.Rotation(0.55, 3, 'Z') @ Matrix.Rotation(0.05, 3, 'X'), grain=1)

    # ikkuna oikeassa päädyssä
    y0, y1, z0, z1 = WINDOW
    b.face([V((HX - .12, y0, z0 - .02)), V((HX - .12, y1, z0 - .02)), V((HX - .12, y1, z1 + .02)), V((HX - .12, y0, z1 + .02))], "dark")
    for y in (y0 - 0.025, y1 + 0.025):
        b.box(V((HX + .02, y, (z0 + z1) / 2)), (0.2, 0.05, z1 - z0 + 0.12), "wood", (0.72, 0.66, 0.58), tile=0.5, grain=2)
    for z in (z0 - 0.03, z1 + 0.03):
        b.box(V((HX + .02, (y0 + y1) / 2, z)), (0.2, y1 - y0 + 0.1, 0.05), "wood", (0.72, 0.66, 0.58), tile=0.5, grain=1)

    # katto: ehjä oikealla, palanut reuna kiemurtaa väliseinän vasemmalla puolella
    XR, ZR, OVH, th = HX + 0.5, Z_EAVE + CY * PITCH, 0.3, 0.17
    eave_y, eave_z = CY + OVH, Z_EAVE - OVH * PITCH
    left = lambda s, v: 0.42 + 0.3 * nz((v * 3.1, s * 2.0, 0), 1.0, 4.0) + 0.22 * math.sin(v * 9 + s)
    near = lambda p: smooth((p[0] - 0.5 + 0.35 * nz(p, 1.6, 2.0)) / 1.3)
    turf = lambda p: mix((0.46, 0.44, 0.42), (0.66 + 0.14 * nz(p, 1.2, 1.0), 0.74 + 0.12 * nz(p, 0.9, 5.0), 0.52 + 0.1 * nz(p, 1.6, 2.0)), near(p))
    bark = lambda p: mix((0.26, 0.23, 0.2), tuple(c * (0.8 + 0.2 * nz(p, 4, 7)) for c in (0.92, 0.84, 0.68)), near(p))
    pole = scorched(12, lambda p: (0.62, 0.58, 0.52), 0.2, 1.8)
    for s in (-1, 1):
        for i, v in enumerate((0.1, 0.4, 0.7)):
            y, z = s * eave_y * (1 - v), eave_z + (ZR - eave_z) * v - 0.05
            tip = -0.5 - 0.5 * rng.random()
            b.tube([V((tip, y, z - 0.16)), V((MID, y, z)), V((XR + 0.1, y, z))], [0.022, 0.046, 0.05], "bark", 6, pole, vtile=1.0)
        nrm = V((0, s * PITCH, 1)).normalized()

        def surf(u, v, lift, s=s, nrm=nrm):
            x0 = left(s, v)
            x = x0 + (XR - x0) * u
            p = V((x, s * eave_y * (1 - v), eave_z + (ZR - eave_z) * v)) + nrm * lift * (0.35 + 0.65 * smooth(u * 6) if lift > 0.01 else 1)
            if lift > 0.01:
                p += nrm * 0.035 * nz((x * 1.4, p.y * 1.4, 0), 1.0, 3.0)
            return p
        uv = lambda u, v, s=s: ((left(s, v) + (XR - left(s, v)) * u) / 1.5, v * eave_y * 0.8)
        b.grid(lambda u, v, f=surf: f(u, v, th), 14, 10, "turf", turf, uvfn=uv)
        b.grid(lambda u, v, f=surf: f(u, v, 0.0), 14, 10, "birch", bark, uvfn=uv)
        b.grid(lambda u, v, f=surf: f(u, 0.0, th * v - 0.03), 12, 1, "birch", bark, uvfn=lambda u, v: (u * 2.4, v * 0.3))
        for ue in (0.0, 1.0):
            b.grid(lambda u, v, f=surf, ue=ue: f(ue, v, th * u - 0.03), 1, 10, "birch", bark, uvfn=lambda u, v: (u * 0.3, v * 1.6))
    b.tube([V((-1.1, 0.05, ZR - 0.42)), V((MID, 0, ZR - 0.02)), V((XR + 0.15, 0, ZR - 0.02))], [0.035, 0.07, 0.075], "bark", 6, pole, vtile=1.0)
    b.tube([V((0.75, 0, ZR + th * 0.7)), V((1.9, 0, ZR + th + 0.02)), V((XR + 0.05, 0, ZR + th + 0.04))], [0.07, 0.17, 0.14], "turf", 8, turf, vtile=1.5)

    # palanut pää: tuhkaa, pudonneita kattopuita, turpeita ja tuohta
    def ash(p):
        q = 0.24 + 0.1 * nz(p, 6.0, 4.0) + 0.5 * max(0.0, nz(p, 9.0, 13.0) - 0.45)
        return (q * 1.03, q, q * 0.96)
    b.face([V((-HX + .1, -CY + .1, .14)), V((MID, -CY + .1, .14)), V((MID, CY - .1, .14)), V((-HX + .1, CY - .1, .14))], "plain", ash, tile=0.6)
    b.face([V((MID, -CY + .1, .13)), V((HX - .1, -CY + .1, .13)), V((HX - .1, CY - .1, .13)), V((MID, CY - .1, .13))], "dark")
    for i in range(12):
        s = -1 if i % 2 else 1
        x0 = rng.uniform(-HX + 0.3, MID - 0.35)
        b.pole(V((x0, s * (CY - .05), rng.uniform(0.8, 1.3))), V((x0 + rng.uniform(-.6, .6), s * rng.uniform(.15, 1.0), rng.uniform(.2, .34))),
               rng.uniform(.04, .065), "bark", 6, char(20 + i, .07, .16, .35), taper=.75, vtile=1.0)
    b.pole(V((MID - .1, .2, 1.9)), V((-2.4, .45, .3)), .08, "bark", 6, char(40, .08, .16), taper=.9, vtile=1.0)
    for i in range(18):
        kind = ("board", "turf", "bark")[i % 3]
        c = V((rng.uniform(-HX + .5, MID - .6), rng.uniform(-1.05, 1.05), .24 + rng.uniform(0, .26)))
        rot = Matrix.Rotation(rng.uniform(0, math.tau), 3, 'Z') @ Matrix.Rotation(rng.uniform(-.3, .3), 3, 'X') @ Matrix.Rotation(rng.uniform(-.2, .2), 3, 'Y')
        if kind == "board":
            b.box(c, (rng.uniform(.9, 1.5), .16, .035), "wood", char(50 + i, .09, .18, .4), tile=.7, rot=rot, grain=0)
        elif kind == "turf":
            base = (.36, .42, .2) if i % 2 else (.27, .25, .2)
            b.box(c, (rng.uniform(.6, 1.0), rng.uniform(.5, .8), .15), "turf", lambda p, base=base, i=i: tuple(q * (.8 + .4 * nz(p, 5.0, 60 + i)) for q in base), tile=.7, rot=rot)
        else:
            b.box(c, (rng.uniform(.5, .9), rng.uniform(.4, .6), .015), "birch", (.4, .37, .32), tile=.5, rot=rot)
    return b.finish(col)


# ---------- muorin turvekota ----------
KW, KL, KZ = 2.2, 2.2, 3.6     # puolileveys maassa, puolipituus, harja


def tuft(b, p, nrm, kind, seed):
    """Kasvi turpeessa: ohuita korsia, kanervalla ja puolukalla nuput latvassa."""
    rng = random.Random(seed)
    n, h = (7, .26) if kind == "grass" else (8, .2)
    for i in range(n):
        a = rng.uniform(0, math.tau)
        out = V((math.cos(a), math.sin(a), 0))
        base = p + out * rng.uniform(0, .05)
        tip = base + (UP * 1.1 + nrm * .5 + out * rng.uniform(.2, .8)).normalized() * h * rng.uniform(.6, 1.2)
        side = (tip - base).cross(out + UP * .1).normalized()
        w = .011 if kind == "grass" else .016
        dry = rng.random()
        c = (.5 + .2 * dry, .5 + .06 * dry, .2) if kind == "grass" else (.2, .27, .12)
        b.face([base - side * w, base + side * w, tip], "plain", c, tile=.5)
        if kind != "grass":
            q = (.56, .32, .47) if kind == "heather" else (.26, .4, .14)
            for t in (.55, .8, 1.0):
                m = base.lerp(tip, t)
                r = .022 if kind == "heather" else .03
                d = V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-.3, 1))).normalized()
                e = d.orthogonal().normalized()
                b.face([m - e * r, m + d.cross(e) * r, m + e * r, m - d.cross(e) * r], "plain", tuple(x * rng.uniform(.75, 1.15) for x in q), tile=.5)


def turf_gable(b, hw, zr, y0, y1, thick, seed, nu, nv, foot=.0):
    """Turvelappeet harjan molemmin puolin maahan asti; palauttaa pinnan funktion kasveja varten."""
    moss = lambda p: mix((.62, .68, .42), (.42, .54, .2), smooth(nz(p, .8, seed) + .5)) if nz(p, 2.3, seed + 4) > -.25 else (.6, .5, .36)
    tint = lambda p: tuple(min(1.0, c * q) * (.74 + .3 * nz(p, 1.7, seed + 2) + .16 * smooth(p[2] / zr)) for c, q in zip(moss(p), (1.35, 1.75, 1.5)))
    surfs = []
    for s in (-1, 1):
        nrm = V((s * zr, 0, hw)).normalized()

        def fn(u, v, s=s, nrm=nrm):
            y = y0 + (y1 - y0) * u
            belly = math.sin(math.pi * v) * .1 + foot * (1 - v) ** 3
            lump = .07 * nz((s * 3, y * 1.2, v * zr * 1.2), 1.0, seed) + .03 * nz((s * 3, y * 3.4, v * zr * 3.4), 1.0, seed + 1)
            rim = 1 - .45 * (1 - smooth(min(u, 1 - u) * (y1 - y0) / .22))
            return V((s * hw * (1 - v), y, -.1 + (zr + .1) * v)) + nrm * (thick * rim + belly + lump)
        b.grid(fn, nu, nv, "turf", tint, uvfn=lambda u, v: (u * (y1 - y0) / 1.5, v * math.hypot(hw, zr) / 1.5))
        # lappeen reunan paksuus päädyissä
        for ue in (0.0, 1.0):
            def rim_face(u, v, s=s, fn=fn, ue=ue):
                inner = V((s * hw * (1 - v), y0 + (y1 - y0) * ue, -.1 + (zr + .1) * v))
                return inner.lerp(fn(ue, v), u)
            b.grid(rim_face, 1, nv, "turf", lambda p: tuple(c * .6 for c in tint(p)), uvfn=lambda u, v: (u * .2, v * 2.5))
        surfs.append((fn, nrm))
    ridge = lambda t: V((.02 * math.sin(t * 7), y0 + (y1 - y0) * t, zr + thick * .75 + .04 * nz((0, t * 4, 0), 1, seed)))
    b.tube([ridge(i / 8) for i in range(9)], [.13] + [.2] * 7 + [.13], "turf", 9, tint, vtile=1.5)
    return surfs


def build_kota(col):
    b = HH("muorinkota", 407)
    rng = b.rng
    log = lambda p: tuple(c * (.82 + .22 * nz(p, 2.0, 6.0)) for c in (.74, .69, .6))
    birch = lambda p: tuple(c * (.8 + .22 * nz(p, 5.0, 3.0)) for c in (.98, .93, .84))
    surfs = turf_gable(b, KW, KZ, -KL - .1, KL + .1, .24, 5.0, 18, 14, foot=.22)

    # päädyt: pystyhirsiä turpeen reunojen välissä; huipulla savuaukko edessä
    for ys in (-1, 1):
        y = ys * KL
        n = 19
        for i in range(n):
            x = -KW * .93 + 2 * KW * .93 * i / (n - 1)
            top = KZ * (1 - abs(x) / KW) + .17
            if ys == -1:
                if abs(x) < .62:
                    top = min(top, 2.62)
            if top < .18:
                continue
            k = rng.uniform(.8, 1.05)
            b.pole(V((x, y, -.15)), V((x + rng.uniform(-.015, .015), y, top)), .118, "wood", 7, lambda p, k=k: tuple(c * k * (.62 + .38 * smooth(p[2] / .7)) for c in log(p)), taper=.93, vtile=.8)
        b.face([V((-KW - .06, y + .06 * -ys, -.1)), V((KW + .06, y + .06 * -ys, -.1)), V((0, y + .06 * -ys, KZ + .1))], "dark")
        # koivuriu'ut reunoilla, ristissä harjan yllä
        for s in (-1, 1):
            for off, r in ((.13, .062), (.27, .05)):
                e = y + ys * off
                foot, apex = V((s * (KW + .2), e, -.12)), V((0, e, KZ + .26))
                d = (apex - foot).normalized()
                b.tube([foot, foot.lerp(apex, .5) + V((s * .05, 0, .03)), apex + d * (.62 if off < .2 else .42)], [r, r * .85, r * .6], "birch", 7, birch, vtile=.6)
    # savuaukon alakamana ja noki
    b.pole(V((-.78, -KL - .12, 2.64)), V((.78, -KL - .12, 2.64)), .06, "bark", 6, (.5, .46, .42))
    soot = lambda p: tuple(c * (.25 + .5 * smooth((abs(p[0]) - .1) / .5)) for c in (.5, .46, .4))
    for x in (-.4, .4):
        b.pole(V((x, -KL - .1, 2.6)), V((x * .35, -KL - .1, 3.32)), .045, "bark", 6, soot)

    # eteinen: hirsikehys, oma turveharja ja taljaovi
    ew, ez, e0, e1 = .85, 2.12, -3.35, -KL - .05
    more = turf_gable(b, ew + .14, ez, e0, e1 + .1, .17, 9.0, 7, 7, foot=.1)
    for y in (e0 - .04, e0 + .12):
        for s in (-1, 1):
            foot, apex = V((s * (ew + .22), y, -.12)), V((0, y, ez + .2))
            d = (apex - foot).normalized()
            b.tube([foot, apex + d * .34], [.075, .055], "birch", 7, birch, vtile=.6)
    dw, dh = .4, 1.42
    for s in (-1, 1):
        b.pole(V((s * (dw + .06), e0 + .06, -.15)), V((s * (dw + .06), e0 + .06, dh + .1)), .075, "wood", 7, log, taper=.95)
        for i in range(2):
            x = s * (dw + .2 + i * .15)
            b.pole(V((x, e0 + .1, -.15)), V((x, e0 + .1, max(.2, ez * (1 - abs(x) / (ew + .14)) - .02))), .075, "wood", 7, log, taper=.95)
    b.pole(V((-.62, e0 + .02, dh + .12)), V((.62, e0 + .02, dh + .12)), .07, "wood", 7, log)
    b.face([V((-.5, e0 + .1, dh + .1)), V((.5, e0 + .1, dh + .1)), V((0, e0 + .1, ez + .02))], "wood", lambda p: tuple(c * .6 for c in log(p)), tile=.6)
    b.face([V((-.5, e0 + .22, 0)), V((.5, e0 + .22, 0)), V((.5, e0 + .22, dh + .1)), V((-.5, e0 + .22, dh + .1))], "dark")
    b.pole(V((-.5, e0 - .02, .03)), V((.5, e0 - .02, .03)), .06, "wood", 7, log)

    # talja: poikkipuusta riippuva, alareunastaan repaleinen ja toiselta reunaltaan raollaan
    def hide(u, v):
        x = -dw - .02 + (2 * dw + .06) * u
        edge = .05 * math.sin(u * 17) + .04 * math.sin(u * 41 + 1)
        z = dh + .06 - (dh - .1 + edge * v) * v
        fold = .035 * math.sin(u * 9 + v * 2) * v + .05 * v * v + (.16 * smooth((u - .7) / .3) * smooth(v * 1.4))
        return V((x - .1 * smooth((u - .7) / .3) * v, e0 - .03 - fold, z))

    def fur(p):
        k = .8 + .3 * nz(p, 9.0, 3.0) + .12 * nz((p[0] * 7, p[1], p[2]), 6.0, 5.0)
        dark = smooth((nz(p, 1.6, 8.0) + .1) * 2)
        return tuple(c * k for c in mix((.46, .35, .24), (.25, .18, .12), dark))
    b.grid(hide, 16, 18, "plain", fur, uvfn=lambda u, v: (u, v * 1.8))
    b.box(V((0, e0 - .07, .75)), (.8, .035, .05), "wood", (.55, .5, .42), tile=.5, grain=0)

    # rohtonippuja kuivumassa eteisen kamanassa ja päätyseinällä
    pegs = [(-.5, e0 - .08, dh + .06), (.55, e0 - .08, dh + .06), (-1.25, -KL - .16, 1.28), (1.2, -KL - .16, 1.34), (1.45, -KL - .16, .96)]
    b.pole(V((-1.6, -KL - .14, 1.02)), V((-.98, -KL - .14, 1.32)), .022, "bark", 5, (.6, .55, .5))
    for i, (x, y, z) in enumerate(pegs):
        hue = ((.42, .46, .22), (.55, .46, .2), (.4, .3, .36), (.36, .42, .2), (.58, .5, .28))[i]
        for q in range(12):
            a = rng.uniform(0, math.tau)
            t = V((x + math.cos(a) * rng.uniform(.03, .09), y + min(0, math.sin(a)) * .06, z - rng.uniform(.26, .42)))
            m = V((x, y, z))
            w = V((math.cos(a + 1.5), 0, .2)) * .014
            b.face([m, t - w, t + w], "plain", tuple(c * rng.uniform(.7, 1.2) for c in hue), tile=.5)
        b.tube([V((x, y, z + .05)), V((x, y - .01, z - .05))], .018, "bark", 5, (.7, .62, .5))

    # kasvit katolla: tiheimmin alhaalla ja harjan tuntumassa
    for (fn, nrm), count in ((surfs[0], 60), (surfs[1], 60), (more[0], 12), (more[1], 12)):
        for _ in range(count):
            u, v = rng.uniform(.06, .94), rng.random() ** 1.1 * .95 + .03
            p = fn(u, v)
            kind = rng.choices(("grass", "heather", "berry"), (5, 4, 3))[0]
            tuft(b, V(p) - nrm * .02, nrm, kind, rng.random())
    # turpeen juurella muutama kivi painona
    for s in (-1, 1):
        for i in range(6):
            stone(b, (s * (KW + .55 + rng.uniform(-.05, .1)), -1.9 + i * .78 + rng.uniform(-.15, .15), .02), rng.uniform(.13, .22), 80 + i * 2.3 + s)
    return b.finish(col)


def export_one(ob, filename):
    for o in bpy.context.view_layer.objects:
        o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    path = os.path.join(OUT, filename)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=82,
        export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
        export_apply=True, export_animations=False, export_yup=True, export_cameras=False, export_lights=False)
    return round(os.path.getsize(path) / 1e6, 2)


def preview(prefix, obs):
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=60)
    gm = bpy.data.materials.new("pv_g")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.12, .11, .06, 1)
    bpy.context.object.data.materials.append(gm)
    sun = bpy.data.objects.new("pv_sun", bpy.data.lights.new("pv_sun", 'SUN'))
    sun.data.energy = 3.5
    sun.rotation_euler = (.85, .2, -.5)
    sc.collection.objects.link(sun)
    wd = bpy.data.worlds.new("pv_world")
    wd.use_nodes = True
    wd.node_tree.nodes["Background"].inputs[0].default_value = (.6, .68, .75, 1)
    sc.world = wd
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1000, 640
    obs[1].location = (30, 0, 0)
    for name, ox, tgt, pos, lens in (
        ("a", 0, (0, 0, 1.2), (3.2, -9.5, 2.6), 36), ("b", 0, (0, 0, 1.1), (-7.5, -5.5, 3.6), 36), ("c", 0, (0, 0, 1.1), (-3, 8.5, 3.4), 36),
        ("d", 30, (0, -.6, 1.7), (2.6, -9.8, 2.0), 38), ("e", 30, (0, 0, 1.6), (-7.6, -4.2, 3.0), 38), ("f", 30, (0, -3, 1.2), (.9, -6.4, 1.6), 38)):
        cam.location = V(pos) + V((ox, 0, 0))
        cam.rotation_euler = (V(tgt) - V(pos)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.render.filepath = prefix + "_" + name + ".png"
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    col = bpy.data.collections.new("GAME")
    bpy.context.scene.collection.children.link(col)
    make_ruin_materials()
    obs = [build_home(col), build_kota(col)]
    bpy.context.view_layer.update()
    for ob, f in zip(obs, ("kotitalo.glb", "muorinkota.glb")):
        print("KOTIRANTA", ob.name, sum(len(p.vertices) - 2 for p in ob.data.polygons), [round(d, 2) for d in ob.dimensions], export_one(ob, f), "Mt")
    if os.environ.get("KALEVALA_PREVIEW"):
        preview(os.environ["KALEVALA_PREVIEW"], obs)

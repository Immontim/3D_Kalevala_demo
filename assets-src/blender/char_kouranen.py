"""Kouranen: Pohjolan tietäjäsuvun vanha tulenhallitsija, pääleirin loppuvastus (kohtaus `paaleiri`).

Vanha, laiha ja jäntevä mies (noin 1,80 m). Tunnistettavat piirteet: korpinsulkainen olkaviitta, oikea käsivarsi noessa
kyynärpäähän asti (hiha kääritty ylös), kolme nokivetoa kasvoissa (suvun merkki: linnun kynnen varpaat), pitkä harmaa
tukka ja osin palmikoitu parta. Polvipituinen tumma villanuttu, säärikääreet, nahkavyö, jossa luu- ja pronssiriipuksia
sekä tuluspussi.

Tulos: assets/kouranen.glb. Origo maassa, kasvot -Y (pelissä +Z), oma RIG, samat 23 luuta, nimet ja kierrot kuin muilla.
Peli ohjaa asennot koodista kuten pohja_hoikalla: tiedostossa ei ole leikkeitä.
  char_kouranen_base   koko hahmo
  mount_kirves         tyhjä, kirves vyöllä oikealla (hips); kirves tulee tiedostosta kirveet.glb
  kourasen_sauva       luuton sauva 1,75 m: origo otteessa, varsi -Y kohti päätä, päässä kolmihaarainen linnunkynsi
Otekanavat (oikea ja vasen peilikuvina) tulostuvat ajossa kentässä "ote" pelin koordinaateissa (x, z, -y).

Aja taustalla characters.blendin KOPIOLLA (lähdetiedostoa ei muuteta), KALEVALA_TEXDIR omana kansiona
(sinne hh_weave_diff.png ja hh_weave_nor.png):
    blender --background kopio.blend --python ajo.py
    ajo.py: import os; os.environ["KALEVALA_TEXDIR"] = r"<oma kansio>"
            FOLK_DIR = r"...\\assets-src\\blender"
            exec(open(FOLK_DIR + r"\\char_kouranen.py", encoding="utf-8").read())
            print(run_kouranen(out_dir=r"<kohde>", preview=r"<kuvakansio>"))
"""
import os
_KB = globals().get("FOLK_DIR") or (os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender")
FOLK_DIR = _KB
for _f in ("char_travel.py", "char_muori.py", "camp_folk.py"):
    exec(open(os.path.join(_KB, _f), encoding="utf-8").read())

_HLK = ([0, 25, 45, 60, 75, 90, 110, 130, 180], [66, 68, 56, 27, -4, 2, -16, -38, -52])      # väistynyt hiusraja
KOURANEN = {
    "sukupuoli": "m", "seed": 97, "kanava": True,
    "mitat": {"hips": (1.03, 0.90), "spine": (1.05, 0.86), "chest": (1.04, 0.90), "neck": (1.12, 0.84), "head": (1.03, 0.95),
              "upper_arm": (1.07, 0.84), "forearm": (1.07, 0.84), "hand": (1.06, 0.96), "finger1": (1.06, 0.96), "finger2": (1.06, 0.96), "finger3": (1.06, 0.96),
              "thigh": (1.075, 0.86), "shin": (1.085, 0.84), "foot": (1.06, 0.93)},
    "muoto": {"leuka": 0.93, "kallo": 0.985, "pullistukset": [
        ((0.0, -0.148, 1.556), (0.009, 0.03, 0.020), (0.0, -0.007, 0.001)),         # korkea kapea nenänselkä
        ((0.0, -0.150, 1.539), (0.010, 0.03, 0.010), (0.0, -0.007, -0.006)),        # alas kaartuva nenänpää
        ((0.060, -0.085, 1.553), (0.014, 0.04, 0.010), (0.006, -0.007, 0.0)),       # terävät poskipäät
        ((0.053, -0.080, 1.521), (0.017, 0.04, 0.016), (-0.010, 0.010, 0.0)),       # kuopalla olevat posket
        ((0.026, -0.120, 1.599), (0.026, 0.03, 0.008), (0.0, -0.009, -0.0035)),      # raskas kulmaluu
        ((0.082, -0.05, 1.605), (0.014, 0.03, 0.018), (-0.005, 0.003, 0.0)),        # painuneet ohimot
        ((0.0, -0.160, 1.507), (0.024, 0.03, 0.010), (0.0, 0.004, 0.0)),
        ((0.024, -0.14, 1.503), (0.010, 0.03, 0.007), (0.0, 0.0, -0.0025)),         # alaspäin kääntyvät suupielet
        ((0.0, -0.130, 1.466), (0.020, 0.03, 0.013), (0.0, -0.005, -0.003))]},
    "kasvot": {"ika": 1.25, "puna": 0.18, "seed": 41, "huulet": (0.80, 0.68, 0.66), "luomi": 0.55},
    "silmat": (0.30, 0.34, 0.33), "hiusraja": _HLK,
    "varit": {"iho": (0.58, 0.375, 0.275), "hius": (0.47, 0.455, 0.43), "paita": (0.36, 0.31, 0.23), "paallys": (0.082, 0.070, 0.066),
              "housut": (0.16, 0.125, 0.095), "kaareet": (0.27, 0.235, 0.185), "lakki": (0.2, 0.2, 0.2), "turkis": (0.10, 0.08, 0.065)},
    "nauhat": [("vinonelio", (0.40, 0.055, 0.035), (0.10, 0.085, 0.075)), ("kuusi", (0.40, 0.055, 0.035), (0.10, 0.085, 0.075)), ("aalto", _RED, _NAT), ("sile", _NAT, _NAT)],
}
NOKI = [([(0.0, 1.655), (0.0, 1.612), (0.0005, 1.575), (0.001, 1.556)], 0.0054, 0.92),
        ([(-0.014, 1.655), (-0.026, 1.612), (-0.037, 1.575), (-0.0425, 1.540), (-0.0435, 1.526)], 0.0060, 0.93),
        ([(0.014, 1.655), (0.026, 1.612), (0.037, 1.575), (0.0425, 1.540), (0.0435, 1.524)], 0.0060, 0.93)]
SAUVA = (0.98, 0.77)                 # sauvan pituus otteesta alas ja ylös


def sulka_px(w=128, h=256, seed=8):
    """Korpinsulka: ruoti keskellä, vinot säikeet ja sinertävä kiilto reunoissa (v kasvaa kärkeen)."""
    rs = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx / w * 2 - 1, yy / h
    s = y * 46 - np.abs(x) * 7
    g = rs.uniform(0.6, 1.0, 64)
    fib = g[(np.floor(s) % 64).astype(int)] * (0.72 + 0.28 * np.sin(np.pi * (s % 1)))
    base = np.stack([0.040 + 0.022 * np.abs(x), 0.043 + 0.034 * np.abs(x), 0.052 + 0.060 * np.abs(x)], -1) * fib[..., None] * 1.2
    q = np.exp(-(x / 0.075) ** 2) * (1 - 0.75 * y)
    base = base * (1 - q[..., None]) + np.array([0.20, 0.18, 0.15]) * q[..., None]
    hgt = 0.5 * fib + 1.2 * np.exp(-(x / 0.10) ** 2)
    gy, gx = np.gradient(hgt)
    nr = np.stack([-gx * 1.6, -gy * 1.6, np.ones_like(hgt)], -1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.clip(base, 0, 1).astype(np.float32), (nr * 0.5 + 0.5).astype(np.float32)


def feather(p, root, d, n, ln, wd, w0, w1, lift=0.02, curl=0.0, twist=0.0, k=1.0):
    """Yksi sulka: harjallinen lehti juuresta root suuntaan d; n = ulospäin, lift = kärjen nousu, curl = kaarre sivulle."""
    d = d.normalized()
    n = (n - d * n.dot(d)).normalized()
    s = d.cross(n)
    n, s = n * math.cos(twist) + s * math.sin(twist), s * math.cos(twist) - n * math.sin(twist)
    prof = [(0.0, 0.32), (0.34, 1.0), (0.78, 0.86), (1.0, 0.0)]
    rows = []
    for t, q in prof:
        c = root + d * (ln * t) + n * (lift * math.sin(t * math.pi * 0.62)) + s * (curl * t * t)
        w = {g: w0.get(g, 0) * (1 - t) + w1.get(g, 0) * t for g in set(w0) | set(w1)}
        hw = wd * 0.5 * q
        rows.append([p.v(c, w)] if q == 0 else [p.v(c - s * hw - n * hw * 0.32, w), p.v(c, w), p.v(c + s * hw - n * hw * 0.32, w)])
    col = (k, k, k)
    for j in range(len(prof) - 1):
        a, b, v0, v1 = rows[j], rows[j + 1], prof[j][0], prof[j + 1][0]
        for i in (0, 1):
            u0, u1 = i * 0.5 + 0.02 * (1 - i), i * 0.5 + 0.48
            if len(b) == 1:
                f, uv = [a[i], a[i + 1], b[0]], [(u0, v0), (u1, v0), (0.5, 0.99)]
            else:
                f, uv = [a[i], a[i + 1], b[i + 1], b[i]], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            q = [p.co[z] for z in f]
            if (q[1] - q[0]).cross(q[2] - q[0]).dot(n) < 0:
                f, uv = f[::-1], uv[::-1]
            p.f(f, "sulka", uv, col)


def feather_cape(C, under, waist_r):
    """Nahkapohjainen olkaviitta, jonka peittävät limittäiset korpinsulat; auki edestä, kiinni luusoljella."""
    base = top_parts(C, {"mat": "leather", "waist": 1.0, "ulos": 0.036, "kaulus": (1.430, 0.28), "laatta": 0.14, "olka": 0.232, "silotus": 12, "kaula": 0.0, "pussi": 0.004}, waist_r)
    split_part(base, (0, 0, 1.262), (0, 0, 1), False)
    prune(base, lambda c: c.y < -0.02 and abs(c.x) < 0.030 + 0.20 * max(0.0, 1.39 - c.z))
    push_out(C, [base], under, gap=0.012, iters=3, maxd=0.05, body_gap=0.006)
    base.faces = [(i, m, u, (0.10, 0.13, 0.20), sm) for i, m, u, c, sm in base.faces]      # noettu, lähes musta nahka
    face_out(base)
    surf, nw = part_bvh([base] + under), NearW([base] + under)
    O, rng, p = V((0, 0.02, 1.27)), random.Random(12), Part()
    def at(az, el):
        d = V((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        h = surf.ray_cast(O + d * 0.6, -d, 0.6)
        return (h[0], h[1] if h[1].dot(d) > 0 else -h[1]) if h[0] is not None else (None, d)
    rows = [(3, 32, 0.150, 0.049), (13, 32, 0.150, 0.049), (23, 32, 0.140, 0.048), (32, 32, 0.130, 0.046), (41, 30, 0.120, 0.041), (50, 28, 0.105, 0.038), (59, 22, 0.090, 0.034)]
    for j, (el, cnt, ln, wd) in enumerate(rows):
        a0 = math.radians(17 - 1.4 * j)
        # tasavälein viitan pintaa pitkin: olkapäillä kehä on kulmaan nähden pitkä
        ring = [at(a0 + (2 * math.pi - 2 * a0) * k / 160, math.radians(el))[0] for k in range(161)]
        ok = [k for k, q in enumerate(ring) if q is not None]
        ring = [ring[min(ok, key=lambda u: abs(u - k))] for k in range(161)]
        acc = [0.0]
        for u, v in zip(ring, ring[1:]):
            acc.append(acc[-1] + (v - u).length)
        for i in range(cnt):
            t = max(0.0, min(1.0, (i + 0.5 * (j % 2) + rng.uniform(-0.2, 0.2)) / (cnt - 0.5)))
            az = a0 + (2 * math.pi - 2 * a0) * float(np.interp(t * acc[-1], acc, range(161))) / 160
            e = math.radians(el + rng.uniform(-2.5, 2.5))
            c, n = at(az, e)
            q, _ = at(az, e - math.radians(16))
            if c is None or q is None:
                continue
            d = (q - c).normalized() + V((0, 0, -0.35 if el < 20 else -0.05))
            d = (d + V((rng.uniform(-.09, .09), rng.uniform(-.09, .09), 0))).normalized()
            L = ln * rng.uniform(0.88, 1.16)
            w0, w1 = nw(c, 4), nw(c + d * L * 0.7, 4)
            feather(p, c + n * 0.003, d, n, L, wd * rng.uniform(0.9, 1.15), w0, {g: 0.6 * w0.get(g, 0) + 0.4 * w1.get(g, 0) for g in set(w0) | set(w1)},
                    lift=0.013 + 0.010 * rng.random() + (0.006 if el < 15 else 0), curl=rng.uniform(-.010, .010), twist=rng.uniform(-.18, .18), k=rng.uniform(0.62, 1.0))
    for s in (1, -1):                                          # olkapäiden siipisulat kaartuvat ulos ja alas: siluetti
        for m, (e0, cnt, ln) in enumerate(((44, 9, 0.150), (53, 7, 0.125))):
            for i in range(cnt):
                az, e = s * math.radians(58 + (74 / (cnt - 1)) * i), math.radians(e0)
                c, n = at(az, e)
                if c is None:
                    continue
                out = V((c.x, (c.y - 0.02) * 0.9, 0)).normalized()
                d = (out + V((rng.uniform(-.08, .08), rng.uniform(-.08, .08), 0.24 + 0.10 * m + rng.uniform(-.05, .05)))).normalized()
                w0 = nw(c, 4)
                feather(p, c + n * 0.002, d, V((0, 0, 1)) + out * 0.3, ln * rng.uniform(0.78, 1.18), 0.044, w0, w0, lift=0.022, curl=rng.uniform(-.01, .01), twist=rng.uniform(-.6, .6), k=rng.uniform(0.7, 1.0))
    roll = edge_roll(base, lambda c: c.z > 1.36 and abs(c.x) < 0.16, 0.0085, "turkis", (0.8,) * 3, step=0.02, sides=6)
    return base, p, roll


def riipus(kind, top, ln, w, out, rng):
    """Vyön tai rinnan riipus: nahkanyöri ja luu, hammas tai pronssilevy."""
    dn, bone = V((0, 0, -1)), (0.70, 0.62, 0.46)
    k = rng.uniform(0.85, 1.05)
    parts = [tube_part([top, top + dn * ln * 0.5 + out * 0.003, top + dn * ln], [0.0019] * 3, 4, "leather", w, (0.45, 0.33, 0.25))]
    e = top + dn * ln
    if kind == "luu":                                          # ontto linnunluu
        parts.append(tube_part([e + V((0, 0, .006)), e + dn * 0.006, e + dn * 0.026, e + dn * 0.046, e + dn * 0.054], [0.0044, 0.0058, 0.0038, 0.0048, 0.0058], 6, "plain", w, tuple(x * k for x in bone)))
    elif kind == "hammas":
        parts.append(tube_part([e + V((0, 0, .004)), e + dn * 0.018 + out * 0.004, e + dn * 0.044], [0.0062, 0.0056, 0.0008], 6, "plain", w, tuple(x * k for x in bone)))
    elif kind == "levy":                                       # pronssinen puolisuunnikaslevy
        s = V((-out.y, out.x, 0)).normalized()
        q = Part()
        a = [(-0.007, 0.003), (0.007, 0.003), (0.0145, -0.036), (-0.0145, -0.036)]
        for sg in (1, -1):
            v = [q.v(e + s * x + V((0, 0, z)) + out * (0.0012 * sg), w) for x, z in a]
            q.f(v, "metal", [(0, 0), (1, 0), (1, 1), (0, 1)], tuple(x * k for x in BRZ), False)
        base = 0
        for i in range(4):
            q.f([i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i], "metal", [(0, 0)] * 4, BRZ, False)
        parts.append(outward(q, e + dn * 0.018))
    else:                                                      # pronssirengas
        s = V((-out.y, out.x, 0)).normalized()
        c = e + dn * 0.012
        parts.append(tube_part([c + (s * math.sin(a) + V((0, 0, 1)) * math.cos(a)) * 0.0125 for a in (2 * math.pi * i / 12 for i in range(13))], [0.0026] * 13, 5, "metal", w, BRZ, cap=False))
    return parts


def beard_braid(sc, x0, z0, z1, r0, y_out=0.0, tie=(0.30, 0.05, 0.03)):
    """Partapalmikko leuan alta rinnalle pronssirenkaineen."""
    pts = []
    for i in range(9):
        t = i / 8
        z = z0 + (z1 - z0) * t
        pts.append(V((x0 * (1 + 0.5 * t), -0.142 - 0.030 * math.sin(t * math.pi * 0.9) - 0.022 * t - y_out, z)))
    parts = braid(pts, r0, r0 * 0.62, beard_w2, lambda c: V((c.x * 0.5, -1, 0.1)), tie=tie, tail=0.042, sides=4)
    for t in (0.34, 0.80):
        c, d = pts[0].lerp(pts[-1], t), (pts[-1] - pts[0]).normalized()
        c.y = float(np.interp(t, [i / 8 for i in range(9)], [q.y for q in pts]))
        r = r0 * (1.12 - 0.42 * t) * 1.18
        parts.append(tube_part([c - d * 0.006, c - d * 0.004, c + d * 0.004, c + d * 0.006], [r * 0.96, r * 1.08, r * 1.08, r * 0.96], 9, "metal", beard_w2(c), BRZ, cap=False))
    return parts


def build_sauva():
    """Hiiltynyt sauva 1,75 m. Tehdään Z ylös ja käännetään niin, että pää osoittaa -Y."""
    dn, up = SAUVA
    rng, P, R, col = random.Random(21), [], [], []
    top = up - 0.150                                           # tästä alkavat kynnet
    n = 34
    for k in range(n + 1):
        z = -dn + (dn + top) * k / n
        g = smoothstep(0.07, 0.30, abs(z))
        P.append(V((g * (0.010 * math.sin(z * 5.6 + 0.6) + 0.004 * math.sin(z * 14)), g * 0.009 * math.sin(z * 4.1 + 1.9), z)))
        t = (z + dn) / (dn + top)
        R.append((0.0125 + 0.0040 * t) * (1 + g * 0.08 * math.sin(z * 29 + 1)) if abs(z) > 0.07 else 0.0143)
    st = tube_part(P, R, 8, "wood", {}, (0.085, 0.068, 0.058), tile=0.5)
    parts = [st]
    e = P[-1]
    parts.append(tube_part([e + V((0, 0, -0.045)), e + V((0, 0, -0.010)), e + V((0, 0, 0.018)), e + V((0, 0, 0.034))], [R[-1] * 1.02, 0.0250, 0.0265, 0.0120], 10, "wood", {}, (0.10, 0.075, 0.062), tile=0.3))
    for i in range(3):                                         # kolme varvasta, kynnet kaartuvat eteen (-Y) ja sisään
        a = math.radians((-62, 0, 62)[i])
        s = V((math.sin(a), math.cos(a) * 0.55 + 0.15, 0))
        pts = [e + V((0, 0, 0.004)) + s * 0.008, e + V((0, 0, 0.030)) + s * 0.034, e + V((0, 0, 0.066)) + s * 0.058, e + V((0, -0.006, 0.102)) + s * 0.064, e + V((0, -0.022, 0.130)) + s * 0.054]
        parts.append(tube_part(pts, [0.0145, 0.0128, 0.0135, 0.0105, 0.0088], 8, "wood", {}, (0.095, 0.072, 0.060), tile=0.25))
        parts.append(tube_part([pts[2] - V((0, 0, .007)), pts[2] + V((0, 0, .004)), pts[2] + V((0, 0, .014))], [0.0125, 0.0165, 0.0125], 8, "wood", {}, (0.11, 0.082, 0.068), tile=0.25))
        tip = [pts[4] - V((0, -0.004, 0.008)), pts[4] + V((0, -0.006, 0.006)), pts[4] + V((0, -0.024, 0.016)) - s * 0.010, pts[4] + V((0, -0.046, 0.012)) - s * 0.020]
        parts.append(tube_part(tip, [0.0096, 0.0088, 0.0056, 0.0008], 7, "metal", {}, (0.42, 0.27, 0.10)))
    for z0, m, c in ((top - 0.050, 7, (0.40, 0.29, 0.20)), (-0.062, 7, (0.34, 0.24, 0.17))):   # jännepunos ja ote
        for k in range(m):
            z = z0 + k * 0.0185 if z0 < 0 else z0 + k * 0.0062 - 0.012
            j = min(range(len(P)), key=lambda q: abs(P[q].z - z))
            r = R[j] * (1.02 if z0 < 0 else 1.28)
            parts.append(tube_part([V((P[j].x + math.cos(a) * r, P[j].y + math.sin(a) * r, z + 0.0185 * a / (2 * math.pi) * (1 if z0 < 0 else .33))) for a in (2 * math.pi * q / 9 for q in range(10))], [0.0023] * 10, 3, "leather", {}, c, cap=False))
    fe = Part()
    for i, (a, ln) in enumerate(((0.6, 0.17), (1.5, 0.20), (2.4, 0.15), (3.9, 0.18))):
        o = V((math.cos(a), math.sin(a), 0))
        r = P[-2] + o * 0.020
        feather(fe, r, V((o.x * 0.35, o.y * 0.35, -1)), o, ln, 0.034, {}, {}, lift=0.018, twist=rng.uniform(-.3, .3), k=rng.uniform(.75, 1))
    parts.append(fe)
    for a, kind in ((-0.6, "luu"), (-1.5, "rengas"), (3.0, "hammas")):
        o = V((math.cos(a), math.sin(a), 0))
        parts += riipus(kind, P[-2] + o * 0.022, 0.05 + 0.02 * abs(a) / 3, {}, o, rng)
    for a in (0.9, 3.3, 5.0):                                  # oksantyngät
        j = rng.randrange(4, 12) if a > 3 else rng.randrange(22, 28)
        d = V((math.cos(a), math.sin(a), 0.3)).normalized()
        parts.append(tube_part([P[j] + d * (R[j] - 0.006), P[j] + d * (R[j] + 0.004), P[j] + d * (R[j] + 0.008)], [0.0095, 0.0070, 0.0030], 6, "wood", {}, (0.10, 0.075, 0.06)))
    for q in parts:
        q.co = [V((c.x, -c.z, c.y)) for c in q.co]
    return parts


def peukalo_varrelle(p, t0=0.022, t1=0.065, kierto=1.75, nousu=0.50, sade=0.0245):
    """Vasemman käden peukalo sauvan ympäri: peukalon keskiviiva kiertyy otekanavan akselin ympäri sormenpäiden päälle.
    Kanava, kämmen, sormet ja oikea käsi eivät muutu."""
    ctr, d = V((-GRIP_P.x, GRIP_P.y, GRIP_P.z)), V((-GRIP_D.x, GRIP_D.y, GRIP_D.z)).normalized()
    ax = V((0.21, -0.42, -0.88))                               # ranteesta rystysiin
    e1 = (ax - d * ax.dot(d)).normalized()
    e2 = d.cross(e1)
    KESKI = ((0.022, -0.041, 0.013), (0.040, -0.027, 0.013), (0.050, -0.021, 0.013), (0.065, -0.018, 0.015))
    def vanha(t):
        for a, b in zip(KESKI, KESKI[1:]):
            if t <= b[0] or b is KESKI[-1]:
                f = max(0.0, (t - a[0]) / (b[0] - a[0]))
                return e1 * (a[1] + (b[1] - a[1]) * f) + e2 * (a[2] + (b[2] - a[2]) * f) + d * t
    q0 = vanha(t0)
    a0, r0 = math.atan2(q0.dot(e2), q0.dot(e1)), math.hypot(q0.dot(e1), q0.dot(e2))
    def uusi(u):
        a = a0 + kierto * u ** 1.35
        r = r0 + (sade - r0) * smoothstep(0.0, 0.55, u)
        return e1 * (r * math.cos(a)) + e2 * (r * math.sin(a)) + d * (t0 + (t1 - t0) * nousu * u)
    def kehys(c, h):
        T = h.normalized()
        n = c - d * c.dot(d)
        n = (n - T * n.dot(T)).normalized()
        return T, n, T.cross(n)
    for i, c in enumerate(p.co):
        v = c - ctr
        t = v.dot(d)
        if c.x < 0 or t <= t0 or v.length > 0.10 or p.w[i].get("hand_L", 0.0) < 0.8:
            continue
        u = min(1.0, (t - t0) / (t1 - t0))
        A, B = vanha(t), uusi(u)
        K0 = kehys(A, vanha(t + 0.002) - vanha(t - 0.002) if t > t0 + 0.002 else vanha(t0 + 0.004) - q0)
        K1 = kehys(B, uusi(min(1.0, u + 0.03)) - uusi(max(0.0, u - 0.03)))
        o = v - A
        m = ctr + B + sum((K1[k] * o.dot(K0[k]) for k in range(3)), V())
        p.co[i] = c.lerp(m, smoothstep(0.0, 0.22, u))


def build_kouranen():
    S, col, W = KOURANEN, "KOURANEN", 1.0
    clear_col(col)
    travel_materials(S)
    c, n = kasvo_px(S["kasvot"])
    own_material("iho", "V_Iho", add_soot(c, NOKI, (0.060, 0.062, 0.075)), n, 0.62, False, S["varit"]["iho"])
    c, n = sulka_px()
    own_material("sulka", "T_Sulka", c, n, 0.40)
    C = person_ctx(S, "kouranen")
    N, order = {}, []
    # iho: pää, kädet ja paljas oikea kyynärvarsi
    head, _, eyes = body_skin(C, S, 0.84)
    CUT = 0.440
    arms = shell(C, lambda i, c: C.arm_frac[i] > 0.5 and C.arm_t(c) > (CUT - 0.05 if c.x < 0 else 0.84), lambda c: 0.0, "iho", smooth=0)
    grip_carve(arms)
    arms = decimate_part(C, arms, 0.46)
    peukalo_varrelle(arms)
    arms.faces = [(i, "iho", [(0.02, 0.02 + 0.01 * k) for k in range(len(i))], (1, 1, 1), sm) for i, m, u, c, sm in arms.faces]
    sc = Scalp(head, S["hiusraja"])
    hair = hair_back(C, sc, 5, bot=1.270, spread=0.016, n=(28, 21), r=0.0178, wave=0.006, side=100)
    locks = Part()
    rng = random.Random(77)
    for s in (1, -1):                                          # ohimosuortuvat korvan edestä rinnalle
        for i in range(4):
            az = s * math.radians(66 + 7 * i)
            a = sc.at(dirv(az, math.radians(30 - 5 * i)), 0.006)
            b = sc.at(dirv(s * math.radians(80 + 4 * i), math.radians(0)), 0.012)
            path = [a, a.lerp(b, 0.5) + V((s * 0.004, 0, 0)), b]
            e = 1.325 + rng.uniform(-0.03, 0.03)
            for t in (0.3, 0.6, 1.0):
                path.append(V((b.x * (1 + 0.12 * t) + s * 0.004 * i, b.y - 0.020 * t + 0.006 * math.sin(t * 5 + i), b.z + (e - b.z) * t)))
            strand(locks, path, 0.0125, "hius", shade_of(rng, 0.8, 1.05), HW, lambda c: V((c.x, c.y + 0.02, 0)), flat=0.42, shade=0.1, blunt=0.6)
    prune(head, lambda c: c.z < 1.385 or (c.z > 1.50 and sc.above(c, 16) and not EAR(c)))
    brow = brows(sc, S["seed"], thick=1.8, z=1.5915, arch=0.0045)
    for q in brow.co:                                          # vihaiset kulmat: sisäpää alas, ulkopää ylös
        q.z += (abs(q.x) - 0.030) * 0.30
    brd = beard(sc, {"pituus": (0.150, 0.050), "rivit": 7, "n": 22, "viikset": 0.085, "paksuus": 0.010, "r": 0.0118, "raja": -14}, 27)
    for i in range(11):                                        # huulen alta leukaan: iho ei paista partojen välistä
        x = -0.020 + 0.004 * i
        h = sc.b.ray_cast(V((x, -0.4, 1.4865 - 0.0025 * (i % 3) - 6 * x * x)), V((0, 1, 0)))[0]
        if h is not None:
            strand(brd, [h, h + V((0, -0.006, -0.012)), h + V((x * 0.2, -0.010, -0.034)), h + V((x * 0.3, -0.006, -0.066))], 0.0085, "hius", shade_of(rng, 0.75, 1.0), beard_w2, lambda c: V((c.x * 0.4, -1, 0.1)), flat=0.5, sides=2, shade=0.2, blunt=0.7)
    braids_ = beard_braid(sc, 0.0, 1.452, 1.215, 0.0175, 0.012) + beard_braid(sc, 0.030, 1.440, 1.270, 0.0095, 0.004) + beard_braid(sc, -0.030, 1.440, 1.285, 0.0095, 0.004)
    # otsanauha
    band_pts = []
    for k in range(29):
        a, lo, hi = 2 * math.pi * k / 28, math.radians(-10), math.radians(70)
        off = 0.0035 + 0.0175 * smoothstep(3.5, 6.5, min(k, 28 - k))
        for _ in range(14):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if sc.at(dirv(a, m), off).z < 1.648 - 0.034 * (1 - math.cos(a)) / 2 else (lo, m)
        band_pts.append(sc.at(dirv(a, m), off))
    bnd = Part()
    rr = []
    for q in band_pts:
        o = (q - HC).normalized()
        rr.append([bnd.v(q + V((0, 0, dz)) + o * dx, {"head": 1.0}) for dz, dx in ((-0.0085, 0.0), (-0.0075, 0.0035), (0.0075, 0.0025), (0.0085, -0.001))])
    for i in range(28):
        for k in range(3):
            bnd.f([rr[i][k], rr[i + 1][k], rr[i + 1][k + 1], rr[i][k + 1]], "leather", [(i * .1, k * .06), (i * .1 + .1, k * .06), (i * .1 + .1, k * .06 + .06), (i * .1, k * .06 + .06)], (0.24, 0.19, 0.17))
    outward(bnd, HC)
    # nuttu
    sk, info = skirt_grid(C, {"mat": "paallys", "waist": W, "z": 0.505, "hem": (0.268, 0.236), "n": 56, "rivit": 15, "nauha": 0.040, "ulos": 0.017, "laskos": 0.075})
    hz = bpy.data.objects["RIG"].data.bones["thigh_L"].head_local.z
    ss = lambda a, b, x: smoothstep(0, 1, (x - a) / (b - a))
    def skw(c):                                                # pohja_dress.Body.skirt_w
        a = 0.94 * ss(min(hz + 0.070, W - 0.024), hz - 0.240, c.z)
        L = ss(-0.120, 0.120, c.x)
        return {"hips": 1 - a, "thigh_L": a * L, "thigh_R": a * (1 - L)}
    sk.w = [skw(c) for c in sk.co]
    ww = waist_of(sk, info)
    nuttu = top_parts(C, {"mat": "paallys", "waist": W, "ulos": 0.017, "hiha": 0.95, "vali": 0.024, "nauhat": [(0.865, 0.95)], "kaulus": (1.418, 0.30),
                          "kaulusnauha": 0.022, "halkio": (0.040, 1.27, 1.41), "laatta": 0.14}, ww)
    sh = V((-C.L["shoulder"].x, C.L["shoulder"].y, C.L["shoulder"].z))
    wr = V((-C.L["wrist"].x, C.L["wrist"].y, C.L["wrist"].z))
    keep, away = Part(), nuttu                                 # oikea hiha poikki kyynärpään yläpuolelta
    arm_part = [f for f in nuttu.faces if (lambda c: c.x < -0.2 and C.arm_t(c) > 0.30)(sum((nuttu.co[i] for i in f[0]), V()) / len(f[0]))]
    rest = [f for f in nuttu.faces if f not in arm_part]
    sleeve = Part()
    sleeve.co, sleeve.w, sleeve.faces = [c.copy() for c in nuttu.co], [dict(w) for w in nuttu.w], arm_part
    split_part(sleeve, sh + (wr - sh) * CUT, sh - wr, False)
    nuttu.faces = rest
    prune(nuttu, lambda c: False)
    face_out(nuttu)
    face_out(sleeve)
    face_out(sk)
    isend = lambda c: c.x < -0.2 and abs(C.arm_t(c) - CUT) < 0.012
    rolls = edge_roll(sleeve, isend, 0.0145, "paallys", (0.92,) * 3, step=0.024, sides=6)
    up = Part()
    up.co, up.w, up.faces = [c + (sh - wr).normalized() * 0.021 for c in rolls[0].co], [dict(w) for w in rolls[0].w], [(i, m, u, (0.72,) * 3, s) for i, m, u, c, s in rolls[0].faces]
    rolls.append(up)
    tr, wrp, shoes = leg_parts(C, baggy=0.008, wrap_top=0.46)
    prune(tr, lambda c: c.z > 0.66)                              # lahkeen yläosa on aina helman alla ja painuisi askeleessa läpi
    laces = shoe_laces(C, shoes)
    for q in (tr, wrp, *shoes):
        face_out(q)
    under = [nuttu, sleeve, sk]
    vyo = runo_belt(C, under)
    surf = part_bvh(no_arms([nuttu, sk]) + vyo)
    skb = part_bvh([sk])
    rng = random.Random(9)
    gear = []
    for a, kind, ln in ((-0.62, "levy", .060), (-0.50, "luu", .085), (-0.38, "levy", .050), (0.30, "hammas", .060), (0.41, "luu", .100), (0.52, "rengas", .070), (0.63, "levy", .055),
                        (1.35, "luu", .070), (1.50, "levy", .095), (2.45, "luu", .080), (2.62, "rengas", .060), (-2.45, "levy", .075), (-2.65, "hammas", .060)):
        o0, d = surface_out(surf, a, W - 0.014)
        q, _ = surface_out(skb, a, W - 0.02 - ln - 0.03)
        r = max(math.hypot(o0.x, o0.y - 0.02) + 0.002, math.hypot(q.x, q.y - 0.02) + 0.007)
        top = V((d.x * r, 0.02 + d.y * r, W - 0.012))
        w = skw(top + V((0, 0, -ln - 0.02)))
        gear += riipus(kind, top, ln, w, d, rng)
    zs = (0.97, 0.93, 0.89, 0.86)
    fr, O, d = hip_frame(surf, 0.98, W, out=0.001 + max(0.0, clear_out(skb, 0.98, zs, 0.0)) * 0.6)
    gear += flap_pouch(fr, "hips", w=0.100, h=0.095, d=0.040, col=(0.50, 0.36, 0.28))
    fr, O, d = hip_frame(surf, 2.95, W, out=0.001 + max(0.0, clear_out(skb, 2.95, zs, 0.0)) * 0.6)
    gear += puukko(fr, "hips", blade=0.135, handle=0.100, k=0.9, tilt=0.9, col=(0.42, 0.30, 0.24), wood=(0.60, 0.48, 0.34))
    base, fea, roll = feather_cape(C, [nuttu, sleeve], ww)
    cb = part_bvh([base])                                      # tukka laskeutuu viitan päälle, ei sen sisään
    for q, cnt in ((hair[1], (28 + 21) * 10 * 4), (locks, len(locks.co))):
        for i in range(0, cnt, 4):
            c = sum(q.co[i:i + 4], V()) / 4
            if c.z > 1.455:
                continue
            t, sy = smoothstep(1.455, 1.40, c.z), 1 if q is not locks else -1      # selässä kapenee ja lepää viitalla, edessä rinnalla
            x = c.x * (1 - (0.34 if sy > 0 else 0.12) * t)
            h = cb.ray_cast(V((x, 0.6 * sy, c.z)), V((0, -sy, 0)), 0.7)[0]
            y = c.y if h is None else max(c.y * sy, h.y * sy + 0.020) * sy
            for z in range(i, i + 4):
                q.co[z] = q.co[z] + V((x - c.x, (y - c.y) * smoothstep(1.455, 1.435, c.z), 0))
    # viitan sulkijana luupuikko ja nyöri, kaulassa hampaat
    cs = part_bvh([base, nuttu])
    cw = {"chest": 1.0}
    hits = [cs.ray_cast(V((x, -0.6, 1.372)), V((0, 1, 0)))[0] for x in (-0.050, 0.050)]
    y = min(h.y for h in hits if h is not None) - 0.010
    clasp = [tube_part([V((-0.056, y, 1.366)), V((-0.02, y - 0.006, 1.372)), V((0.02, y - 0.006, 1.374)), V((0.056, y, 1.378))], [0.0030, 0.0066, 0.0062, 0.0030], 7, "plain", cw, (0.70, 0.62, 0.46))]
    necks = tooth_string(C, part_bvh([nuttu]), lambda c: {"chest": 1.0})
    # verkko
    face = lambda v: v.co.y < -0.045 and abs(v.co.x) < 0.058 and 1.485 < v.co.z < 1.625
    ryhmat = {"iho": ([head], 0.52, face), "silmat": ([eyes], 0.25, lambda v, y=min(q.y for q in eyes.co): v.co.y < y + 0.0045), "nuttu": ([nuttu, wrp, tr], 0.46, lambda v: False), "kengat": ([*shoes], 0.50, lambda v: False),
              "muu": ([arms, brow, *hair, locks, brd, *braids_, bnd, sleeve, *rolls, sk, *laces, *vyo, *gear, base, fea, *roll, *clasp, *necks], None, None)}
    obs, tris = [], {}
    for k, (ps, ratio, protect) in ryhmat.items():
        q, st = assemble("_k_" + k, clamp_parts(ps), col_name=col)
        tris[k] = thin(q, ratio, protect) if ratio else st["tris"]
        obs.append(q)
    for o in bpy.context.view_layer.objects:
        o.select_set(o in obs)
    ob = obs[-1]
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()
    ob.name = ob.data.name = "char_kouranen_base"
    me = ob.data
    me.color_attributes.active_color = me.color_attributes["Col"]
    me.color_attributes.render_color_index = list(me.color_attributes).index(me.color_attributes["Col"])
    st = {"tris": sum(len(p.vertices) - 2 for p in me.polygons), "osat": tris}
    te = C.arm_t(C.L["elbow"])
    kd = kdtree.KDTree(len(sk.co))                             # laskoksen harja/laakso: säde naapurisarakkeisiin verrattuna
    nn_, rad = info["n"], [math.hypot(c.x, c.y - 0.02) for c in sk.co]
    val = []
    for i, c in enumerate(sk.co):
        j, k = divmod(i, nn_)
        near = [rad[j * nn_ + (k + q) % nn_] for q in (-3, -2, 2, 3)]
        val.append(max(-1.0, min(1.0, (rad[i] - sum(near) / 4) / 0.014)))
        kd.insert(c, i)
    kd.balance()
    fold = lambda c: val[kd.find(c)[1]]
    def dirt(c, m, w):
        if m == "V_Iho" and c.x < -0.2 and c.z < 1.30:         # nokinen käsivarsi: reuna epätasainen kyynärpäässä
            t = C.arm_t(c)
            k = smoothstep(te - 0.05, te + 0.07, t + 0.05 * noise3(c, 60))
            k *= 0.93 + 0.07 * noise3(c, 120)
            return tuple(1 - k * (1 - q) for q in (0.018, 0.026, 0.042))
        if m == "V_Iho" and c.x > 0.2 and c.z < 1.0:
            return (0.80, 0.76, 0.74)
        if m == "V_Paallys":
            k = 0.32 * smoothstep(0.80, 0.52, c.z) * (0.75 + 0.25 * noise3(c, 25))
            q = 1 - k + 0.05 * noise3(c, 14)
            if c.z < W and abs(c.x) < 0.33 and "forearm_L" not in w and "forearm_R" not in w:      # laskosten varjot
                q *= 1 + 0.20 * smoothstep(W, W - 0.2, c.z) * fold(c)
            return (q, q, q)
        if m == "T_Nahka" and c.z < 0.2:
            return (0.42, 0.44, 0.48)
        if m == "T_Nahka" and c.z < 1.03:
            return (0.62, 0.62, 0.64)
        if m in ("V_Kaareet", "V_Housut"):
            q = 1 - 0.40 * smoothstep(0.34, 0.10, c.z)
            return (q, q * 0.97, q * 0.93)
        if m == "V_Hius" and c.z < 1.46 and c.y < -0.10:       # parran kärki noesta tummempi
            q = 1 - 0.35 * smoothstep(1.34, 1.24, c.z)
            return (q, q, q)
        return None
    paint(ob, dirt)
    T, dz = reshape([ob], S["mitat"], "RIG_KOURANEN", col, 0.0, ob)
    rig = bpy.data.objects["RIG_KOURANEN"]
    off = V((0, 0, dz))
    gp = T["hand_R"] @ GRIP_P + off
    gd = (T["hand_R"].to_3x3() @ GRIP_D).normalized()
    belt_z = (T["hips"] @ V((0, 0.02, W))).z + dz
    side = max((abs((v.co).x) for v in ob.data.vertices if abs(v.co.z - belt_z) < 0.02 and abs(v.co.y) < 0.05 and abs(v.co.x) < 0.25), default=0.2)
    Rk = Matrix.Rotation(0.15, 3, 'X') @ Matrix(((0, 0, 1), (-1, 0, 0), (0, -1, 0)))
    hd = V((-side - 0.020, 0.0, belt_z + 0.05))
    add_mount("mount_kirves", rig, "hips", Matrix.Translation(hd - Rk @ V((0, -0.575, 0))) @ Rk.to_4x4(), col)
    sauva, ss_ = assemble("kourasen_sauva", clamp_parts(build_sauva()), col_name=col, rig=False)
    g = lambda q: tuple(round(x, 4) for x in (q.x, q.z, -q.y))
    zv = [v.co.z for v in ob.data.vertices]
    ys = [v.co.y for v in sauva.data.vertices]
    mz = lambda key: max(v.co.z for p in ob.data.polygons if ob.data.materials[p.material_index].name == key for v in (ob.data.vertices[i] for i in p.vertices))
    r = {"kolmiot": st["tris"], "osat": st["osat"], "sauva_kolmiot": ss_["tris"], "pituus": round(mz("V_Hius"), 3), "alin": round(min(zv), 4), "vyo_z": round(belt_z, 3), "sauva_pituus": round(max(ys) - min(ys), 3),
         "ote": {"R": {"p": g(gp), "d": g(gd)}, "L": {"p": g(V((-gp.x, gp.y, gp.z))), "d": g(V((-gd.x, gd.y, gd.z)))}}}
    return ob, rig, sauva, (gp, gd), r


KATSELU = ["guard", "block", "heavyWindup", "heavyStrike", "slashWindup", "slashStrike", "thrustStrike", "stagger", "kavely1", "kavely5", "juoksu1", "juoksu4"]


def preview_kouranen(ob, rig, sauva, grip, out):
    os.makedirs(out, exist_ok=True)
    build_axes()
    axe = bpy.data.objects["kirves_parta"]
    names = [ob.name, "ground_pv"]
    if "ground_pv" not in bpy.data.objects:
        me = bpy.data.meshes.new("ground_pv")
        me.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
        g = bpy.data.objects.new("ground_pv", me)
        get_col("PV").objects.link(g)
        m = bpy.data.materials.new("PV_maa")
        m.use_nodes = True
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.10, 0.10, 0.07, 1)
        me.materials.append(m)
    P = lambda n: os.path.join(out, n + ".png")
    reset_pose(rig)
    q = [shot(names, P(f"_a{i}"), (0, 0, 0.93), 4.4, y, 0.05, 560, 900, 70) for i, y in enumerate((0, 0.8, math.pi / 2, math.pi, -0.8, -math.pi / 2))]
    strip(q, P("vartalo"))
    q = [shot(names, P(f"_f{i}"), (0, -0.03, 1.64), 1.05, y, pt, 800, 800, 70) for i, (y, pt) in enumerate(((0, 0.0), (0.75, 0.05), (math.pi / 2, 0.0)))]
    strip(q, P("kasvot"))
    p, d = grip
    q = [shot(names, P(f"_h{i}"), t, ds, y, pt, 800, 700, 70) for i, (t, ds, y, pt) in enumerate((((-0.36, -0.08, 0.95), 1.3, -0.6, 0.1), ((0.40, -0.10, 0.88), 0.9, 0.7, 0.1), ((0, -0.1, 1.02), 1.5, 0.15, 0.05)))]
    strip(q, P("kadet_vyo"))
    q = [shot(names, P(f"_c{i}"), (0, 0, 1.38), 1.7, y, pt, 800, 700, 70) for i, (y, pt) in enumerate(((0.35, 0.25), (math.pi, 0.2), (-1.3, 0.25)))]
    strip(q, P("viitta"))
    gl = V((-p.x, p.y, p.z)), V((-d.x, d.y, d.z))
    q = []
    for i, nm in enumerate(KATSELU):
        combat_pose(rig, nm)
        bpy.context.view_layer.update()
        in_hand(axe, rig, "R", p, d)
        in_hand(sauva, rig, "L", *gl)
        q.append(shot(names + [axe.name, sauva.name], P(f"_p{i}"), (0, 0, 1.0), 5.2, 0.7 if i % 2 == 0 else -0.6, 0.1, 620, 700, 60))
    strip(q, P("asennot"), 4)
    combat_pose(rig, "guard")
    in_hand(axe, rig, "R", p, d)
    in_hand(sauva, rig, "L", *gl)
    h = rig.pose.bones
    q = [shot(names + [axe.name, sauva.name], P("_g0"), h["hand_R"].tail, 0.8, -0.5, 0.15, 700, 700, 70), shot(names + [axe.name, sauva.name], P("_g1"), h["hand_L"].tail, 0.8, 0.6, 0.15, 700, 700, 70),
         shot(names + [axe.name, sauva.name], P("_g2"), (0.1, 0, 0.95), 7.5, 0.35, 0.12, 700, 700, 50)]
    strip(q, P("otteet"))
    combat_pose(rig, "guard")                                  # sauva koholla: vasen käsi ylös, kämmen eteen
    pb, q = rig.pose.bones, []
    def suuntaa(nm, d):
        b = pb[nm]
        r = (b.tail - b.head).normalized().rotation_difference(V(d).normalized()).to_matrix()
        b.matrix = Matrix.Translation(b.head) @ (r @ b.matrix.to_3x3()).to_4x4()
        bpy.context.view_layer.update()
    suuntaa("upper_arm_L", (0.62, -0.35, 0.62))
    suuntaa("forearm_L", (0.12, -0.30, 0.95))
    c = rig.matrix_world @ pb["hand_L"].matrix @ rig.data.bones["hand_L"].matrix_local.inverted()
    r = (c.to_3x3() @ gl[1]).normalized().rotation_difference(V((0.10, -0.10, 1)).normalized()).to_matrix()
    pb["hand_L"].matrix = Matrix.Translation(pb["hand_L"].head) @ (r @ pb["hand_L"].matrix.to_3x3()).to_4x4()
    bpy.context.view_layer.update()
    in_hand(axe, rig, "R", p, d)
    in_hand(sauva, rig, "L", *gl)
    for i, y in enumerate((0.5, -0.7, 2.6)):
        q.append(shot(names + [axe.name, sauva.name], P(f"_r{i}"), (0.1, 0, 1.25), 6.2, y, 0.08, 700, 800, 60))
    q.append(shot(names + [axe.name, sauva.name], P("_r3"), pb["hand_L"].tail, 0.9, 0.5, 0.0, 700, 800, 70))
    strip(q, P("sauva_koholla"))
    reset_pose(rig)
    sauva.matrix_world = Matrix.Rotation(-math.pi / 2, 4, 'X') @ Matrix.Identity(4)
    q = [shot([sauva.name], P("_s0"), (0, 0, -0.1), 4.0, 0.4, 0.0, 400, 800, 70), shot([sauva.name], P("_s1"), (0, 0, 0.68), 0.9, 0.5, 0.1, 800, 800, 70), shot([sauva.name], P("_s2"), (0, 0, 0.68), 0.9, 2.2, 0.1, 800, 800, 70)]
    strip([q[1], q[2]], P("sauva"))
    os.replace(q[0], P("sauva_koko"))
    sauva.matrix_world = Matrix.Identity(4)


def lapaisyt(ob, rig):
    """Housujen läpäisy helmasta (mm) taisteluasennoissa: lahkeen verteksi helman ulkopuolella helman korkeudella."""
    P = json.load(open(os.path.join(FOLK_DIR, "pohja_poses.json"), encoding="utf-8"))["hoikka"]
    me = ob.data
    mats = [m.name for m in me.materials]
    names = [g.name for g in ob.vertex_groups]
    sk = [p for p in me.polygons if mats[p.material_index] in ("V_Paallys", "T_Nauha") and all(me.vertices[i].co.z < rig.data.bones["hips"].head_local.z + 0.02 and abs(me.vertices[i].co.x) < 0.33 for i in p.vertices)
          and not any(names[g.group].startswith(("hand", "forearm")) and g.weight > 0.2 for i in p.vertices for g in me.vertices[i].groups)]
    tr = sorted({i for p in me.polygons if mats[p.material_index] == "V_Housut" for i in p.vertices})
    zb = min(me.vertices[i].co.z for p in sk for i in p.vertices)
    tr = [i for i in tr if me.vertices[i].co.z > zb + 0.03]
    out = {}
    for nm in P:
        combat_pose(rig, nm)
        co = skinned(ob)
        t = BVHTree.FromPolygons([tuple(c) for c in co], [tuple(p.vertices) for p in sk])
        w = 0.0
        for i in tr:
            q, n, _, d = t.find_nearest(co[i])
            if q is not None and d < 0.08 and (co[i] - q).dot(n) > 0.6 * d and d > w:
                w, at = d, i
        out[nm] = round(w * 1000, 1)
        if w > 0.012:
            print("LAPI", nm, out[nm], [round(x, 2) for x in me.vertices[at].co], [round(x, 2) for x in co[at]])
    reset_pose(rig)
    return out


def run_kouranen(out_dir=None, preview=None, checks=True):
    pose_arms(False)
    reset_pose(bpy.data.objects["RIG"])
    ob, rig, sauva, grip, r = build_kouranen()
    if checks:
        r["lapaisy_mm"] = lapaisyt(ob, rig)
    if preview:
        with contextlib.redirect_stdout(io.StringIO()):
            preview_kouranen(ob, rig, sauva, grip, preview)
    if out_dir:
        r["glb"] = export_camp(os.path.join(out_dir, "kouranen.glb"), rig, [ob, bpy.data.objects["mount_kirves"], sauva])
    return r

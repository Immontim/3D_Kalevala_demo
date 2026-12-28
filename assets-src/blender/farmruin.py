"""Poltettu maatila: palanut talo ja aitta, hiiltynyt ja rikottu aidanpätkä sekä särjetty sikolätti.
Vie tiedoston assets/farmruin.glb; peli sijoittaa mallit homestead.glb:n ja yard.glb:n vastineiden paikoille.

    blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/farmruin.py

Vientikansio: KALEVALA_ASSETS_OUT (oletus tämä työpuu). Esikatselu: KALEVALA_PREVIEW=<polku ilman päätettä>.
Tekstuurit luetaan ja kirjoitetaan tämän työpuun kansioon assets-src/textures (tarvitsee birch_bark_diff.png:n).

Koordinaatit: Z ylös, etusivu -Y, origo pohjan keskellä maan tasossa.
- talo_palanut: sama pohja ja ovi kuin `talo` (10,4 x 5,4 m, ovi x -0,2..0,85). -X-pää on palanut maahan, +X-pää
  seisoo: paalut enintään 1,8 m, päädyn harjapaalu 3,9 m. Sisällä tuhkaa, romahtanutta olkikattoa ja ruoteita.
- aitta_palanut: `aitta`n patsaat, lattia vajonnut toisesta kulmasta 0,55 m:iin, seinistä kaksi tynkää. Noin 2,1 m.
- aita_rikki ja aita_palanut: 2 m kuten `aita`: murrettu punos ja kaatuneet seipäät, hiiltyneet tyngät.
- sikolatti_rikki: `sikolatti`, etulaidan riu'ut poikki maassa ja katos kallellaan.
Pelin törmäykset: talon seinälinjat ja aitta samoina laatikoina kuin ehjillä, mutta matalampina.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix

_HERE = os.path.dirname(os.path.abspath(__file__))
_TREE = os.path.dirname(os.path.dirname(_HERE))


def _read(name):
    return open(os.path.join(_HERE, name), encoding="utf-8").read().rsplit('if __name__ == "__main__":', 1)[0]


exec(_read("lakeruin.py"))
_yard = _read("yard.py")
exec(_yard[_yard.index("def slope_roof"):_yard.index("def build_coop")])
POLE = (0.74, 0.72, 0.7)
OUT = os.environ.get("KALEVALA_ASSETS_OUT", os.path.join(_TREE, "assets"))
TEXDIR = os.path.join(_TREE, "assets-src", "textures")


def soften(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def burnt_ground(b, rx, ry, seed):
    """Nokinen maa, jonka reuna painuu maan sisään, joten raja on repaleinen."""
    def fn(u, v):
        a = u * math.tau
        r = 1 + 0.13 * nz((math.cos(a) * 2, math.sin(a) * 2, 1), 1.0, seed) + 0.09 * nz((math.cos(a) * 6, math.sin(a) * 6, 2), 1.0, seed + 5)
        x, y = math.cos(a) * v * r * rx, math.sin(a) * v * r * ry
        return V((x, y, 0.09 - 0.14 * soften((v - 0.7) / 0.3) + 0.05 * nz((x, y, 0), 1.7, seed + 3) * soften((v - 0.4) / 0.4)))

    def col(p):
        r = math.hypot(p[0] / rx, p[1] / ry)
        k = soften((r - 0.62) / 0.42 + 0.35 * (nz(p, 1.5, seed) - 0.5))
        s = 0.022 + 0.03 * nz(p, 3.6, seed + 1) + 0.12 * max(0.0, nz(p, 1.1, seed + 9) - 0.6)
        return tuple(s * w * (1 - k) + c * k for w, c in zip((1.0, 0.96, 0.92), (0.115, 0.098, 0.062)))
    b.grid(fn, 56, 9, "plain", col, uvfn=lambda u, v: (math.cos(u * math.tau) * v * 3, math.sin(u * math.tau) * v * 3), smooth=True)


def daub_wall(b, p, q, top, seed, thick=0.15, cut=None, n=None):
    """Savirapatun punosseinän jäännös pisteestä p pisteeseen q. top(s) = korkeus, s 0..1. Rappaus on lohkeillut,
    joten yläosassa näkyy hiiltynyt punos; sauma on repaleinen."""
    p, q = V(p), V(q)
    L = (q - p).length
    d = (q - p) / L
    out = V((d.y, -d.x, 0))                     # ulkopuoli kulkusuunnan oikealla
    n = n or max(4, round(L / 0.16))
    def hgt(i):
        s = i / n
        return max(0.05, top(s) + 0.16 * nz((s * L * 3.1, seed, 1), 1.0, seed) + 0.09 * nz((s * L * 9, seed, 2), 1.0, seed + 2) - 0.12)
    H = [hgt(i) for i in range(n + 1)]
    daub_h = [h * (0.70 + 0.30 * nz((i * 0.35, seed, 4), 1.0, seed + 6)) for i, h in enumerate(H)]
    soot = lambda r: soften((r - 0.25) / 0.6)
    for side in (1, -1):
        def surf(z, i, inset=0.0):
            c = p + d * (L * i / n)
            return c + out * (side * (thick / 2 - inset) + 0.015 * nz((i * 0.9, z * 4, side), 1.0, seed)) + V((0, 0, z))
        for i in range(n):
            if cut and cut[0] < (i + 0.5) / n * L < cut[1]:
                continue
            for lo, hi, mat, inset in ((None, daub_h, "daub", 0.0), (daub_h, H, "wattle", 0.045)):
                steps = 4 if mat == "daub" else 2
                for k in range(steps):
                    def zz(j, t):
                        a = lo[j] - 0.06 if lo else 0.0
                        return a + (hi[j] - a) * t
                    t0, t1 = k / steps, (k + 1) / steps
                    quad = [surf(zz(i, t0), i, inset), surf(zz(i + 1, t0), i + 1, inset), surf(zz(i + 1, t1), i + 1, inset), surf(zz(i, t1), i, inset)]
                    top_here = (H[i] + H[i + 1]) / 2

                    def col(v, th=top_here, mat=mat, side=side):
                        r = 0.22 + 0.78 * soot(v[2] / max(0.3, th) + 0.7 * (nz(v, 1.1, seed) - 0.5) + (0.45 if side < 0 else 0.1))
                        base = (0.62, 0.6, 0.6) if mat == "daub" else (0.5, 0.45, 0.4)
                        dark = (0.05, 0.048, 0.047) if mat == "daub" else (0.07, 0.066, 0.062)
                        return tuple(x * (1 - r) + y * r for x, y in zip(base, dark))
                    b.face(quad if side > 0 else list(reversed(quad)), mat, col, tile=1.3, uaxis=(d.x, d.y, 0))
    # lohkeillut yläreuna ja päät
    for i in range(n):
        if cut and cut[0] < (i + 0.5) / n * L < cut[1]:
            continue
        a, c = p + d * (L * i / n), p + d * (L * (i + 1) / n)
        b.face([a + out * (thick / 2) + V((0, 0, daub_h[i])), c + out * (thick / 2) + V((0, 0, daub_h[i + 1])),
                c - out * (thick / 2) + V((0, 0, daub_h[i + 1])), a - out * (thick / 2) + V((0, 0, daub_h[i]))], "daub", (0.12, 0.11, 0.1), tile=1.0)


def rubble(b, c, R, count, seed, mats=("daub",), z=0.09):
    """Lohkeilleita savenkappaleita."""
    rng = random.Random(seed)
    for _ in range(count):
        a, r = rng.uniform(0, math.tau), R * math.sqrt(rng.random())
        s = rng.uniform(0.07, 0.22)
        rot = Matrix.Rotation(rng.uniform(0, 3), 3, 'Z') @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 3, 'X')
        k = rng.uniform(0.1, 0.5)
        b.box(V((c[0] + r * math.cos(a), c[1] + r * math.sin(a), z)), (s * 1.5, s, s * 0.45), rng.choice(mats), (k, k * 0.92, k * 0.86), tile=0.6, rot=rot)


def straw_heap(b, cx, cy, rx, ry, h, seed, burnt=0.7):
    """Romahtanut olkikatto: epätasainen kasa, päältä hiiltynyt, kyljistä kellertävää olkea."""
    def fn(u, v):
        a = u * math.tau
        r = v * (1 + 0.18 * nz((math.cos(a) * 2, math.sin(a) * 2, 3), 1.0, seed))
        x, y = math.cos(a) * r * rx, math.sin(a) * r * ry
        z = h * (1 - v ** 1.7) * (0.65 + 0.7 * nz((x * 1.3, y * 1.3, 0), 1.0, seed + 2)) + 0.10 * nz((x * 5, y * 5, 1), 1.0, seed + 4) - 0.06 * v
        return V((cx + x, cy + y, 0.06 + z))

    def col(p):
        k = soften((nz(p, 1.3, seed + 6) - (1 - burnt) + 0.2) / 0.35)
        s = 0.55 + 0.3 * nz(p, 4.0, seed)
        return tuple(x * s * (1 - k) + y * k for x, y in zip((0.95, 0.82, 0.58), (0.045, 0.042, 0.04)))
    b.grid(fn, 22, 7, "thatch", col, uvfn=lambda u, v: (math.cos(u * math.tau) * v * rx / 1.2, math.sin(u * math.tau) * v * ry / 1.2), smooth=True)
    rng = random.Random(seed)
    for _ in range(int(16 * rx * ry)):          # irto-olkitukkoja, jotta reuna ei ole sileä
        a, r = rng.uniform(0, math.tau), rng.uniform(0.3, 1.08)
        q = fn(a / math.tau, min(1, r)) + V((0, 0, 0.02))
        d = V((math.cos(a + rng.uniform(-1, 1)), math.sin(a + rng.uniform(-1, 1)), rng.uniform(-0.1, 0.5))).normalized() * rng.uniform(0.18, 0.42)
        k = 0.06 if rng.random() < burnt else rng.uniform(0.5, 0.8)
        b.tube([q, q + d], [0.035, 0.012], "thatch", 4, (k, k * 0.9, k * 0.7), vtile=0.4)


def build_house_burnt(col):
    b = HB("talo_palanut", 401)
    rng = b.rng
    L, W, HW, RZ, N = 10.4, 5.4, 1.75, 4.9, 9
    hx, hy = L / 2, W / 2
    burnt = char(4)
    burnt_ground(b, hx + 1.35, hy + 1.45, 7.0)
    # tuhkan täyttämä lattia ja tulisijan kivet
    burnt_floor = lambda p: tuple((0.025 + 0.17 * max(0.0, nz(p, 0.9, 2.0) - 0.42)) * w for w in (1, 0.97, 0.94))
    b.grid(lambda u, v: V((-hx + 0.1 + (L - 0.2) * u, -hy + 0.1 + (W - 0.2) * v, 0.11 + 0.09 * nz((u * 9, v * 5, 0), 1.0, 8.0))), 26, 14, "plain", burnt_floor,
           uvfn=lambda u, v: (u * 5, v * 3))
    for i in range(9):
        a = i / 9 * math.tau
        stone(b, (1.9 + 0.62 * math.cos(a), 0.2 + 0.5 * math.sin(a), 0.15), 0.17 + 0.05 * rng.random(), 60 + i)
    # jäljellä oleva korkeus: 0 = maahan palanut (-X), 1 = pystyssä (+X)
    alive = lambda x: soften((x + 3.4) / 6.2)
    xs = [-hx + i * L / (N - 1) for i in range(N)]
    back = lambda s: 0.35 + 1.25 * alive(-(-hx + s * L)) + 0.25 * math.sin(s * 9)       # takaseinä kulkee +X -> -X
    front = lambda s: 0.2 + 1.2 * alive(-hx + s * L) + 0.3 * math.sin(s * 11 + 1)
    # etuseinä (oviaukko auki), takaseinä, päädyt. Ulkopuoli kulkusuunnan oikealla.
    daub_wall(b, (-hx, -hy, 0), (hx, -hy, 0), front, 3.0, cut=(hx - 0.28, hx + 0.93))
    daub_wall(b, (hx, hy, 0), (-hx, hy, 0), back, 9.0)
    daub_wall(b, (hx, -hy, 0), (hx, hy, 0), lambda s: 1.65 + 0.35 * math.sin(s * math.pi), 14.0)
    daub_wall(b, (-hx, hy, 0), (-hx, -hy, 0), lambda s: 0.32 + 0.2 * math.sin(s * 7), 19.0)
    for side in (-1, 1):
        for i, x in enumerate(xs):
            h = min(HW + 0.05, 0.35 + 1.75 * alive(x) * rng.uniform(0.7, 1.15) + rng.uniform(0, 0.25))
            lean = V((rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), 0))
            b.pole(V((x, side * (hy + 0.05), -0.15)), V((x, side * (hy + 0.05), h)) + lean, 0.1, "wood", 7, burnt, taper=rng.uniform(0.45, 0.85))
    # keskilaivan paalut
    for x in (-3.9, -1.3, 1.3, 3.9):
        for y in (-1.15, 1.15):
            h = 0.4 + 2.3 * alive(x) * rng.uniform(0.55, 1.1)
            b.pole(V((x, y, 0)), V((x + rng.uniform(-0.1, 0.1), y + rng.uniform(-0.1, 0.1), h)), 0.1, "wood", 7, char(12), taper=0.6)
    # +X-pääty: harjapaalu, hiiltynyt poikkihirsi ja kaksi vielä pystyssä olevaa ruodetta
    b.pole(V((hx + 0.05, 0, -0.15)), V((hx - 0.05, 0.05, 3.9)), 0.11, "wood", 7, char(15), taper=0.6)
    b.pole(V((hx + 0.06, -hy - 0.2, HW + 0.02)), V((hx + 0.04, hy + 0.1, HW - 0.12)), 0.08, "wood", 6, char(16), taper=0.85)
    b.pole(V((hx - 0.05, hy + 0.15, HW)), V((hx - 0.12, 0.12, 3.72)), 0.06, "wood", 6, char(17), taper=0.7)
    b.pole(V((hx - 0.15, -hy - 0.1, HW)), V((hx - 0.15, -0.95, 3.0)), 0.06, "wood", 6, char(18), taper=0.35)
    # takaseinän päällyshirren jäännös ja sen varassa ruoteita, jotka nojaavat lattiaan
    b.pole(V((0.9, hy + 0.05, HW - 0.1)), V((hx + 0.35, hy + 0.05, HW + 0.12)), 0.095, "wood", 7, char(19), taper=1.1, vtile=1.2)
    for x, top, reach in ((1.4, 1.62, 1.7), (2.2, 1.7, 2.3), (3.0, 1.78, 1.5), (3.7, 1.8, 2.6), (4.5, 1.84, 2.0)):
        b.pole(V((x, hy + 0.35, top + 0.18)), V((x + rng.uniform(-0.5, 0.5), hy - reach, 0.22)), 0.055, "wood", 6, char(20 + x), taper=0.75)
    # harjahirsi poikki: toinen pää päädyn paalulla, toinen maassa
    b.pole(V((hx - 0.1, 0.1, 3.72)), V((1.2, -0.55, 0.38)), 0.1, "wood", 7, char(31), taper=0.8, vtile=1.2)
    b.pole(V((0.6, 0.9, 0.3)), V((-4.4, 0.25, 0.26)), 0.1, "wood", 7, char(32), taper=0.7, vtile=1.2)
    # sikin sokin pudonneet ruoteet
    for _ in range(26):
        x, y = rng.uniform(-hx + 0.6, hx - 0.8), rng.uniform(-hy + 0.5, hy - 0.5)
        a, l = rng.gauss(math.pi / 2, 0.55), rng.uniform(0.7, 2.2)
        d = V((math.cos(a), math.sin(a), 0)) * l / 2
        z = rng.uniform(0.2, 0.5)
        p, q = V((x, y, z)) - d, V((x, y, z + rng.uniform(-0.12, 0.3))) + d
        for e in (p, q):
            e.x, e.y = max(-hx + 0.15, min(hx - 0.15, e.x)), max(-hy + 0.15, min(hy - 0.15, e.y))
        b.pole(p, q, rng.uniform(0.04, 0.07), "wood", 6, char(40 + x), taper=rng.uniform(0.4, 0.9))
    # romahtanut olkikatto: kasoja seinien sisä- ja ulkopuolella
    for cx, cy, rx, ry, h, s in ((-3.2, 0.7, 1.7, 1.4, 0.55, 3.0), (-0.9, 1.3, 1.5, 1.0, 0.62, 5.0), (3.2, -1.2, 1.5, 0.95, 0.5, 8.0),
                                 (-3.6, -1.2, 1.2, 0.9, 0.4, 11.0), (2.9, 1.3, 1.1, 0.8, 0.42, 14.0)):
        straw_heap(b, cx, cy, rx, ry, h, s, 0.78)
    straw_heap(b, -2.6, hy + 0.75, 1.9, 0.6, 0.42, 17.0, 0.5)
    straw_heap(b, 3.4, -hy - 0.7, 1.4, 0.5, 0.36, 21.0, 0.45)
    # pala katetta roikkuu +X-päädyn takaräystäällä
    slab = thatch_tint(5.0, 0.6, 2.4)
    for lift, k in ((0.0, 0.45), (0.16, 1.0)):
        def fn(u, v, lift=lift):
            x = 2.7 + 2.9 * u
            edge = 0.16 * nz((u * 7, v * 4, 2), 1.0, 9.0)
            y = hy + 0.62 - (1.25 + edge) * v
            return V((x + 0.18 * nz((v * 5, 1, u), 1.0, 4.0) * (1 if u > 0.5 else -1), y, 1.38 + 0.95 * v + lift + 0.05 * nz((u * 6, v * 6, 0), 1.0, 2.0)))

        def tone(p, k=k):
            c = slab(p)
            r = soften((0.62 * (5.6 - p[0]) / 2.9 + 0.55 * nz(p, 1.6, 8.0) - 0.25) / 0.4)
            return tuple(x * k * (1 - r) + 0.05 * r for x in c)
        b.grid(fn, 14, 5, "thatch", tone, uvfn=lambda u, v: (u * 1.8, v * 0.8))
    # ovenpielet: toinen pystyssä, toinen poikki, ovi potkaistu pihalle
    b.box((0.85, -hy - 0.03, 0.78), (0.13, 0.2, 1.56), "wood", char(50, 0.12, 0.25), tile=0.9, grain=2)
    b.box((-0.2, -hy - 0.03, 0.4), (0.13, 0.2, 0.8), "wood", char(51), tile=0.9, grain=2)
    b.box((0.32, -hy - 0.03, 0.06), (1.05, 0.24, 0.12), "wood", char(52), tile=0.9, grain=0)
    half = lambda p: tuple(x * (0.35 + 0.5 * nz(p, 1.4, 3.0)) for x in (0.8, 0.74, 0.66))
    rot = Matrix.Rotation(0.42, 3, 'Z') @ Matrix.Rotation(0.05, 3, 'X')
    for i in range(4):
        b.box(V((0.55, -hy - 1.35, 0.15)) + rot @ V((-0.34 + i * 0.225, 0, 0)), (0.215, 1.42 - 0.12 * (i % 2), 0.045), "wood", half, tile=0.9, grain=1, rot=rot)
    for y in (-0.45, 0.45):
        b.box(V((0.55, -hy - 1.35, 0.19)) + rot @ V((0, y, 0)), (0.9, 0.1, 0.04), "wood", half, tile=0.9, grain=0, rot=rot)
    rubble(b, (2.6, -hy - 0.6), 0.9, 16, 5)
    rubble(b, (-3.5, -hy - 0.5), 0.9, 20, 6)
    rubble(b, (-hx - 0.4, 0.3), 0.8, 16, 7)
    rubble(b, (0.5, 0.0), 2.4, 26, 8, z=0.2)
    return b.finish(col)


def build_storehouse_burnt(col):
    b = HB("aitta_palanut", 402)
    rng = b.rng
    h, FZ = 1.25, 1.05
    burnt_ground(b, 2.25, 2.35, 12.0)
    post = {(-1, -1): 0.62, (1, -1): 1.07, (-1, 1): 0.95, (1, 1): 1.07}
    for (sx, sy), z in post.items():
        b.pole(V((sx * (h - 0.2), sy * (h - 0.2), -0.2)), V((sx * (h - 0.2), sy * (h - 0.2), z)), 0.15, "wood", 8, char(3 + sx), taper=0.8)
    # lattia on vajonnut -X-Y-kulmasta
    fl = lambda x, y: FZ + 0.12 - 0.42 * soften((0.4 - x) / 1.7) * soften((0.6 - y) / 1.9)
    for sy in (-1, 1):
        y = sy * (h - 0.2)
        b.pole(V((-h - 0.3, y, fl(-h, y))), V((h + 0.35, y, fl(h, y))), 0.11, "wood", 7, char(8), vtile=1.0)
    for i in range(9):
        if i in (1, 4):
            continue
        x = -h + (i + 0.5) * 2.5 / 9
        l = 3.0 if i > 4 else rng.uniform(1.2, 2.4)
        y = (3.0 - l) / 2
        tilt = math.atan2(fl(x, 1.2) - fl(x, -1.2), 2.4)
        b.box((x, y, fl(x, y) + 0.13), (0.26, l, 0.07), "wood", char(10 + i, 0.13, 0.3), tile=0.9, grain=1, rot=Matrix.Rotation(tilt, 3, 'X'))
    z0 = FZ + 0.24
    for (sx, sy), top in {(1, -1): 0.75, (1, 1): 1.15, (-1, 1): 0.7}.items():
        b.pole(V((sx * 1.2, sy * 1.2, z0 - 0.2)), V((sx * 1.2 + 0.03, sy * 1.2, z0 + top)), 0.075, "wood", 6, char(21 + sy), taper=0.6)

    def stub(p, q, top, seed):
        p, q = V(p), V(q)
        def fn(u, v):
            c = p.lerp(q, u)
            c.z = fl(c.x, c.y) + 0.14 + v * max(0.06, top(u) + 0.22 * nz((u * 9, seed, 1), 1.0, seed) - 0.1)
            return c
        def tone(c):
            r = soften((c[2] - z0) / 0.75 + 0.5 * (nz(c, 2.0, seed) - 0.4))
            return tuple(x * (1 - r) + 0.13 * r for x in (0.6, 0.55, 0.48))
        b.grid(fn, 16, 4, "wattle", tone, uvfn=lambda u, v: (u * 1.5, v * 0.7))
    stub((h, -h, 0), (h, h, 0), lambda u: 0.45 + 0.55 * u, 4.0)
    stub((h, h, 0), (-h, h, 0), lambda u: 0.95 - 0.75 * u, 7.0)
    # katto pudonnut: harjahirsi, malkapuut ja käpristynyttä tuohta
    b.pole(V((0.4, 1.7, 1.75)), V((-0.7, -2.0, 0.2)), 0.08, "wood", 6, char(30), taper=0.8)
    for _ in range(13):
        a = rng.uniform(0, math.tau)
        c = V((rng.uniform(-1.6, 1.3), rng.uniform(-2.0, 1.0), 0.16))
        d = V((math.cos(a), math.sin(a), 0)) * rng.uniform(0.35, 0.95)
        b.pole(c - d, c + d + V((0, 0, rng.uniform(0, 0.25))), 0.045, "wood", 5, char(33 + a), taper=0.6)
    for i in range(7):
        c, a, s = V((rng.uniform(-1.9, 1.7), rng.uniform(-2.0, 1.3), 0.15)), rng.uniform(0, 6), rng.uniform(0.25, 0.5)
        ux, uy = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        k = rng.uniform(0.2, 0.75)
        b.grid(lambda u, v, c=c, ux=ux, uy=uy, s=s: c + ux * ((u - 0.5) * s * 1.6) + uy * ((v - 0.5) * s) + V((0, 0, 0.5 * s * (2 * v - 1) ** 2 + 0.03 * math.sin(u * 8))),
               5, 5, "birch", (k, k * 0.95, k * 0.86), uvfn=lambda u, v, s=s: (u * s, v * s))
    straw = lambda p: tuple((0.35 + 0.5 * nz(p, 5.0, 2.0)) * w for w in (0.92, 0.72, 0.4))
    blob(b, -0.7, -0.9, 0.16, 0.7, "thatch", straw, 6, lobes=0.3, uvtile=1.0)       # valunutta viljaa
    b.pole(V((0.9, -2.9, 0.12)), V((-0.2, -1.9, 0.14)), 0.13, "wood", 7, char(40, 0.2, 0.4), taper=0.9)   # porras maassa
    return b.finish(col)


def build_fence_broken(col):
    b = HB("aita_rikki", 403)
    rng = b.rng
    Lf, Hf = 2.0, 1.15
    left = lambda u: Hf * (0.95 - 0.75 * soften((u - 0.12) / 0.33) + 0.55 * soften((u - 0.86) / 0.14))
    def panel(u, v):
        h = max(0.05, left(u) + 0.13 * nz((u * 14, 1, 1), 1.0, 3.0) - 0.05)
        return V((-1 + 2 * u, 0.035 * math.sin(u * math.pi * 5) + 0.16 * v * soften((u - 0.1) / 0.4), 0.04 + h * v))
    b.grid(panel, 22, 3, "wattle", wall_tint(0, Hf, (0.86, 0.83, 0.79)), uvfn=lambda u, v: (u * 1.25, v * Hf / 1.6 * left(u)))
    for i, (h, lx, ly) in enumerate(((1.36, 0, 0), (0.95, 0.05, 0.22), (0.35, 0, 0), (0.28, 0, 0), (1.3, 0.1, 0.1))):
        x = -1 + i * 0.5
        b.pole(V((x, 0, -0.25)), V((x + lx, ly, h)), 0.035, "bark", 5, (0.74, 0.72, 0.7), taper=0.6)
    # murrettu punos litteänä maassa ja irronneet seipäät
    b.grid(lambda u, v: V((-0.35 + 1.15 * u + 0.12 * v, 0.28 + 0.85 * v, 0.09 + 0.07 * nz((u * 4, v * 4, 0), 1.0, 2.0) + 0.05 * math.sin(u * 9))), 9, 5, "wattle", (0.7, 0.66, 0.6), uvfn=lambda u, v: (u * 0.75, v * 0.55))
    for a, x, y in ((0.3, 0.2, 1.25), (1.0, -0.4, 0.75), (-0.5, 0.75, 0.55)):
        d = V((math.cos(a), math.sin(a), 0)) * 0.6
        b.pole(V((x, y, 0.08)) - d, V((x, y, 0.14)) + d, 0.035, "bark", 5, (0.7, 0.68, 0.66), taper=0.6)
    return b.finish(col)


def build_fence_burnt(col):
    b = HB("aita_palanut", 404)
    rng = b.rng
    def panel(u, v):
        h = 0.12 + 0.55 * max(0.0, nz((u * 6, 1, 1), 1.0, 5.0) - 0.15)
        return V((-1 + 2 * u, 0.035 * math.sin(u * math.pi * 5), 0.02 + h * v))
    b.grid(panel, 22, 3, "wattle", lambda p: (0.15 + 0.12 * nz(p, 4.0, 1.0),) * 3, uvfn=lambda u, v: (u * 1.25, v * 0.35))
    for i in range(5):
        x = -1 + i * 0.5
        b.pole(V((x, 0, -0.25)), V((x + rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), rng.uniform(0.35, 1.0))), 0.035, "wood", 5, char(6 + i), taper=0.4)
    def ash(p):
        k = soften((abs(p[1]) - 0.12) / 0.3 + 0.4 * (nz(p, 4.0, 2.0) - 0.5))
        return tuple(0.03 * (1 - k) + c * k for c in (0.115, 0.098, 0.062))
    b.grid(lambda u, v: V((-1.05 + 2.1 * u, -0.42 + 0.84 * v, 0.05 - 0.09 * abs(2 * v - 1) ** 2 + 0.02 * nz((u * 9, v * 4, 0), 1.0, 7.0))), 14, 6, "plain", ash, uvfn=lambda u, v: (u * 2, v))
    return b.finish(col)


_whole_fence = rail_fence


def rail_fence(b, a, c, height=0.95, rails=3, gap_post=1.5):
    """Sikolätin aitaus: etulaita (vaaka y) on murrettu, sivut ehjiä. Riu'ut katkenneina maassa."""
    a, c = V(a), V(c)
    if abs(a.y - c.y) > 0.01:
        return _whole_fence(b, a, c, height, rails, gap_post)
    for x, h, lean in ((a.x, 1.05, 0), (a.x + 1.55, 0.42, 0), (c.x, 0.9, 0.25)):
        b.pole(V((x, a.y, -0.25)), V((x + lean, a.y - lean, h)), 0.045, "bark", 6, POLE, taper=0.7)
    b.pole(V((a.x - 0.2, a.y, 0.82)), V((a.x + 0.85, a.y - 0.12, 0.3)), 0.032, "bark", 5, (0.7, 0.68, 0.66), taper=0.7, vtile=1.0)
    for x, y, r, l in ((-0.6, -0.55, 0.35, 1.3), (0.55, -0.8, -0.25, 1.6), (0.2, 0.35, 0.9, 1.1), (1.0, -0.3, 0.12, 1.4), (-1.0, -1.0, -0.6, 0.9)):
        d = V((math.cos(r), math.sin(r), 0)) * l / 2
        b.pole(V((x, a.y + y, 0.07)) - d, V((x, a.y + y, 0.12)) + d, 0.032, "bark", 5, (0.7, 0.68, 0.66), taper=0.75, vtile=1.0)


def build_sty_broken(col):
    o = build_sty(col)
    o = o or col.objects["sikolatti"]
    o.name = o.data.name = "sikolatti_rikki"
    for v in o.data.vertices:                    # katos notkahtaa toiselta puolelta
        if v.co.y > 0.0 and v.co.z > 0.45:
            v.co.z -= 0.34 * soften((v.co.x + 0.9) / 2.4) * (v.co.z - 0.45) / 0.8
            v.co.x += 0.14 * (v.co.z - 0.45)
    return o


BUILDERS_FARM = [build_house_burnt, build_storehouse_burnt, build_fence_broken, build_fence_burnt, build_sty_broken]


def build_farmruin():
    col = bpy.data.collections.new("GAME")
    bpy.context.scene.collection.children.link(col)
    make_ruin_materials()
    for f in BUILDERS_FARM:
        f(col)
    bpy.context.view_layer.update()
    out = {o.name: (sum(len(p.vertices) - 2 for p in o.data.polygons), [round(d, 2) for d in o.dimensions], len(o.data.materials)) for o in col.objects}
    bpy.ops.object.select_all(action='DESELECT')
    for o in col.objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = col.objects[0]
    path = os.path.join(OUT, "farmruin.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=82,
                              export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
                              export_apply=True, export_animations=False, export_yup=True, export_cameras=False, export_lights=False)
    return out, os.path.getsize(path)


def preview_farm(prefix):
    obs = bpy.data.collections["GAME"].objects
    for n, p in (("aitta_palanut", (8.8, -0.5, 0)), ("aita_rikki", (-3.5, -6.5, 0)), ("aita_palanut", (-1.2, -6.5, 0)), ("sikolatti_rikki", (4.2, -7.0, 0))):
        obs[n].location = p
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=60)
    gm = bpy.data.materials.new("pv_g")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.13, 0.11, 0.06, 1)
    bpy.context.object.data.materials.append(gm)
    bpy.ops.object.light_add(type='SUN', rotation=(0.9, 0.2, 0.6))
    bpy.context.object.data.energy = 4
    sc.world = bpy.data.worlds.new("pv")
    sc.world.color = (0.45, 0.5, 0.55)
    bpy.ops.object.camera_add()
    cam = sc.camera = bpy.context.object
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1100, 640
    for name, tgt, pos, lens in (("a", (0.5, 0, 1.0), (5.5, -11.5, 3.0), 32), ("b", (0, 0, 0.9), (-8.5, 7.5, 4.2), 32),
                                 ("c", (8.8, -0.5, 1.0), (12.5, -6, 2.2), 38), ("d", (0.3, -6.7, 0.4), (0.0, -13.5, 2.6), 34)):
        cam.location = V(pos)
        cam.rotation_euler = (V(tgt) - V(pos)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        sc.render.filepath = prefix + "_" + name + ".png"
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    print("FARMRUIN", *build_farmruin())
    if os.environ.get("KALEVALA_PREVIEW"):
        preview_farm(os.environ["KALEVALA_PREVIEW"])

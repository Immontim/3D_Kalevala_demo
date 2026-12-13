"""Nuotiot kivikehineen: kolme rakennetta, joissa puut nojaavat toisiinsa tai makaavat maassa.
Vie tiedoston assets/fires.glb; peli sijoittelee mallit nimen mukaan ja tekee liekin,
hehkun, kipinät, savun ja valon itse (world.ts, FIRE_STYLES).

Käyttää homestead.py:n rakentajaa (HB), household.py:n apuja (HH) ja cairnfield.py:n
kivirakentajaa (RB, rock_pt, kivimateriaali), joten ne luetaan ensin samaan
nimiavaruuteen. Aja taustalla:

    blender --background --factory-startup --python assets-src/blender/fires.py

Vientikansio: KALEVALA_ASSETS_OUT. Esikatselukuvat: KALEVALA_PREVIEW=<polku ilman päätettä>.

Koordinaatit: Z ylös, origo tulisijan keskellä maan tasossa; etusivua ei ole. Mitat metreinä.
- nuotio_keko: kekonuotio. Kivikehä (12 kiveä, keskisäde 0,64 m), tuhka ja hiillos, yhdeksän
  karsittua keppiä nojaa toisiinsa niin, että latvat risteävät noin 0,62 m:ssä. Liekki
  keon sisältä (pelissä matala ja kapea).
- nuotio_ristikko: pihan kunnollinen tulisija. Kaksikerroksinen kivikehä (keskisäde 0,74 m,
  kivet 0,17-0,26 m), alla kaksi pyöreää pölkkyä ja päällä halkaistuja halkoja ristikkona
  neljässä kerroksessa (yläpinta noin 0,42 m), sisällä sytykekeko. Liekki ristikon sisältä.
- nuotio_tahti: tähtinuotio. Viisi paksua pölkkyä maassa säteittäin, sisäpäät hiiltyneinä
  keskellä tuhkalla; matala kivikehä (keskisäde 0,8 m) pölkkyjen välissä. Matala liekki.
- keittotuli: savipata (suu 0,48 m, kuten household.py:n `pata`) kolmen tulikiven varassa, tuhka,
  viisi kekälettä tähtenä padan alla ja matala kivikehä (keskisäde 0,52 m, yksi kivi puuttuu).
Törmäys pelissä: ympyrä, säde noin 0,8 (ristikko 0,9, keittotuli 0,6).
"""
import bpy, bmesh, math, os, random, json
import numpy as np
from mathutils import Vector, Matrix

_HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender"
# cairnfield.py lukee homestead.py:n ja household.py:n; pääohjelmaa ei ajeta
exec(open(os.path.join(_HERE, "cairnfield.py"), encoding="utf-8").read().rsplit('if __name__ == "__main__":', 1)[0])

OUT = os.environ.get("KALEVALA_ASSETS_OUT", OUT)
BLEND = os.path.join(ROOT, "assets-src", "fires.blend")


def make_fire_materials():
    """Kivi kalmistolta, puu ja kaarna talousesineiltä, tuhka ja hiili tasavärinä."""
    make_cairn_materials()
    rock = MATS["rock"]
    make_household_materials()
    MATS["rock"] = rock


# ---------- osat ----------
def soot_color(base, p, inner, k_soot=0.75):
    """Noki tummentaa kiven tulen puoleisen kyljen ja alaosan."""
    r = math.hypot(p[0], p[1])
    s = smooth01(inner + 0.25, inner - 0.05, r) * smooth01(0.45, 0.05, p[2])
    return tuple(c * (1 - k_soot * s) for c in base)


def fire_stone(b, c, s, seed, inner, flat=0.62, mat="rock", tilt=0.35):
    """Yksi kivi kehään: litistetty, maahan painunut, noki sisäkyljessä."""
    rng = b.rng
    e = rng.uniform(0.82, 1.0)
    R = (Matrix.Rotation(rng.uniform(0, math.tau), 3, 'Z') @ Matrix.Rotation(rng.uniform(-tilt, tilt), 3, 'Y')
         @ Matrix.Rotation(rng.uniform(-tilt, tilt), 3, 'X'))
    sx, sy, sz = s * rng.uniform(1.0, 1.35), s * rng.uniform(0.8, 1.05), s * flat * rng.uniform(0.85, 1.15)
    sd = rng.uniform(0, 100)

    def colr(p):
        k = 0.5 + 0.1 * nz(p, 8.0, sd)
        cc = (k * 1.02, k * 1.0, k * 0.97)
        lich = smooth01(0.58, 0.74, nz(p, 5.0, sd + 4.0))
        cc = mix(cc, (0.7, 0.72, 0.64), lich * 0.45)
        return soot_color(cc, p, inner)
    nu, nv = 11, 7
    rows = []
    for j in range(nv + 1):
        rows.append([b.bm.verts.new(V(c) + R @ rock_pt(sx, sy, sz, e, sd, i / nu, j / nv)) for i in range(nu)])
    mi = b.mi(mat)
    for j in range(nv):
        for i in range(nu):
            i2 = (i + 1) % nu
            try:
                f = b.bm.faces.new([rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]])
            except ValueError:
                continue
            b._finish_face(f, mi, colr, 0.9)


def stone_ring(b, n, rad, smin, smax, inner, z_frac=0.25, jitter=0.06, skip=()):
    """Kivikehä: kivet tasavälein kehällä, keskipiste osin maan alla (z_frac x koko)."""
    rng = b.rng
    out = []
    for i in range(n):
        if i in skip:
            continue
        a = i / n * math.tau + rng.uniform(-0.12, 0.12)
        s = rng.uniform(smin, smax)
        r = rad + rng.uniform(-jitter, jitter)
        c = (math.cos(a) * r, math.sin(a) * r, s * z_frac * rng.uniform(0.6, 1.2))
        fire_stone(b, c, s, 0, inner)
        out.append((a, r, s))
    return out


def ash_bed(b, R, seed, z=0.012, n=28, rings=5):
    """Tuhka ja hiillos: keskellä musta hiili, reunalla vaalea tuhka; kupera keskeltä."""
    def pt(u, v):
        a = u * math.tau
        rr = R * v * (1 + 0.12 * nz((math.cos(a), math.sin(a), seed), 1.3))
        return V((math.cos(a) * rr, math.sin(a) * rr, z + 0.03 * (1 - v * v)))

    def colr(p):
        r = math.hypot(p[0], p[1]) / R
        g = 0.05 + 0.17 * smooth01(0.3, 0.95, r) + 0.05 * nz(p, 12.0, seed)
        return (g * 1.0, g * 0.97, g * 0.95)
    b.grid(pt, n, rings, "plain", colr, uvfn=lambda u, v: (u * 2, v))


def coals(b, R, count, seed, z=0.04):
    """Hehkuvia ja mustia hiilenpaloja tuhkan päällä (hehkun tekee peli)."""
    rng = b.rng
    for i in range(count):
        a, r = rng.uniform(0, math.tau), R * math.sqrt(rng.random())
        s = rng.uniform(0.025, 0.05)
        hot = rng.random() < 0.45 and r < R * 0.7
        col = (1.0, 0.36, 0.08) if hot else (0.08, 0.07, 0.065)
        rot = Matrix.Rotation(rng.uniform(0, math.tau), 3, 'Z') @ Matrix.Rotation(rng.uniform(-0.4, 0.4), 3, 'X')
        b.box(V((math.cos(a) * r, math.sin(a) * r, z + s * 0.3)), (s * 1.6, s, s * 0.7), "plain", col, tile=0.3, rot=rot)


def char_mix(col, t):
    """Hiiltymä: 0 = puhdas puu, 1 = musta hiili."""
    return tuple(c * (1 - t) + 0.05 * t for c in col)


def stick(b, a, e, r0, r1, base, burn, sides=6, mat="bark"):
    """Keppi tai pölkky a:sta e:hen; burn(p) antaa hiiltymän 0..1 kohdassa p."""
    a, e = V(a), V(e)
    pts = [a.lerp(e, t) for t in (0, 0.35, 0.7, 1.0)]
    radii = [r0 + (r1 - r0) * t for t in (0, 0.35, 0.7, 1.0)]
    b.tube(pts, radii, mat, sides, lambda p: char_mix(base, burn(p)), vtile=0.6)


def grain_face(b, pts, mat, color, d, tile=0.5, smooth=False):
    """Tasopinta, jonka tekstuurin v kulkee puun syiden suuntaan d."""
    pts = [V(p) for p in pts]
    n = (pts[1] - pts[0]).cross(pts[-1] - pts[0]).normalized()
    u = n.cross(d)
    if u.length < 1e-4:
        return b.face(pts, mat, color, tile, smooth=smooth)
    u.normalize()
    return b.face(pts, mat, color, tile, uvs=[(p.dot(u) / tile, p.dot(d) / tile) for p in pts], smooth=smooth)


def halko(b, mid, d, length, R, z0, side, base, burn):
    """Neljäsosaksi halkaistu halko vaakatasossa: keskikohta mid (x, y), suunta d, pohja z0:ssa.
    Toinen halkopinta on alhaalla (halko lepää sen varassa), kaarna kaarella; side (+1/-1) peilaa."""
    d = V((d[0], d[1], 0)).normalized()
    u = V((-d.y, d.x, 0)) * side
    up = V((0, 0, 1))
    ang = [k * (math.pi / 2) / 4 for k in range(5)]
    sec = [V((0, 0, 0))] + [u * math.cos(t) * R + up * math.sin(t) * R for t in ang]
    cen = V((mid[0], mid[1], z0)) - u * R * 0.42
    A = [cen - d * length / 2 + p for p in sec]
    E = [cen + d * length / 2 + p for p in sec]
    colr = lambda p: char_mix(base, burn(p))
    wood = lambda p: char_mix((0.92, 0.8, 0.62), burn(p))
    for k in range(1, 5):                                       # kaarna
        grain_face(b, [A[k], E[k], E[k + 1], A[k + 1]] if side > 0 else [A[k], A[k + 1], E[k + 1], E[k]], "bark", colr, d, 0.4, True)
    for q in ([A[0], E[0], E[1], A[1]], [A[0], A[5], E[5], E[0]]):   # halkopinnat
        grain_face(b, q if side > 0 else list(reversed(q)), "wood", wood, d, 0.5)
    for cap in (list(reversed(A)), E):                          # päätypinnat
        b.face(cap if side > 0 else list(reversed(cap)), "wood", wood, tile=0.3)
    return z0 + R


def heat_burn(R, z_top, hot=1.0):
    """Hiiltymä: keskellä ja alhaalla tumma, ulkoreunalla puhdas."""
    def fn(p):
        r = math.hypot(p[0], p[1])
        return hot * smooth01(R, R * 0.35, r) * (0.55 + 0.45 * smooth01(z_top, 0.0, p[2]))
    return fn


BARK = (0.72, 0.66, 0.58)
BIRCH = (0.86, 0.84, 0.8)


# ---------- mallit ----------
def build_keko(col):
    b = RB("nuotio_keko", 401)
    rng = b.rng
    ash_bed(b, 0.5, 1.3)
    coals(b, 0.36, 14, 1)
    stone_ring(b, 12, 0.64, 0.12, 0.17, 0.5)
    top = V((0.0, 0.0, 0.56))
    n = 11
    for i in range(n):
        a = i / n * math.tau + rng.uniform(-0.15, 0.15)
        rb = rng.uniform(0.28, 0.38)
        foot = V((math.cos(a) * rb, math.sin(a) * rb, 0.02))
        # latvat osuvat kekoon eri korkeuksille ja jatkuvat ristiin toistensa ohi
        meet = top + V((rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), rng.uniform(-0.08, 0.04)))
        e = foot + (meet - foot) * rng.uniform(1.04, 1.14)
        r0 = rng.uniform(0.022, 0.034)
        stick(b, foot, e, r0, r0 * 0.6, BIRCH if i % 3 == 0 else BARK, heat_burn(0.42, 0.7, 0.9),
              mat="birch" if i % 3 == 0 else "bark")
    # sytykkeet keon alla
    for i in range(6):
        a = rng.uniform(0, math.tau)
        p = V((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.05))
        q = p + V((math.cos(a + 2.4) * 0.22, math.sin(a + 2.4) * 0.22, rng.uniform(0.0, 0.06)))
        stick(b, p, q, 0.014, 0.01, BARK, lambda p: 0.8, sides=4)
    return b.finish(col)


def build_ristikko(col):
    b = RB("nuotio_ristikko", 402)
    rng = b.rng
    ash_bed(b, 0.6, 2.1)
    coals(b, 0.42, 16, 2)
    # kaksikerroksinen kehä: isot pohjakivet ja muutama pienempi niiden välissä päällä
    ring = stone_ring(b, 13, 0.76, 0.18, 0.25, 0.6, z_frac=0.3, jitter=0.03)
    for i in range(len(ring)):
        a0, r0, s0 = ring[i]
        a1, r1, s1 = ring[(i + 1) % len(ring)]
        if i % 3 == 1:
            continue
        am = (a0 + a1 + (math.tau if a1 < a0 else 0)) / 2
        s = rng.uniform(0.11, 0.15)
        fire_stone(b, (math.cos(am) * 0.78, math.sin(am) * 0.78, 0.17 + s * 0.2), s, 0, 0.6)
    def burn(p):
        r = math.hypot(p[0], p[1])
        return min(0.95, 0.15 + 0.85 * smooth01(0.44, 0.12, r) * (1 - 0.55 * smooth01(0.1, 0.45, p[2])))
    # pohja: kaksi pyöreää pölkkyä X-suunnassa, niiden päällä kaksi ohuempaa Y-suunnassa
    z = 0.0
    for j, (r, along_y) in enumerate(((0.068, False), (0.056, True))):
        for s in (-1, 1):
            off = s * (0.2 - 0.02 * j) + rng.uniform(-0.012, 0.012)
            ln = rng.uniform(0.4, 0.46)
            sk = rng.uniform(-0.03, 0.03)
            zc = z + r - 0.008
            if along_y:
                a, e = (off, -ln + sk, zc), (off + rng.uniform(-0.03, 0.03), ln + sk, zc)
            else:
                a, e = (-ln + sk, off, zc), (ln + sk, off + rng.uniform(-0.03, 0.03), zc)
            stick(b, a, e, r, r * 0.93, BARK, burn, sides=7)
        z += 2 * r - 0.016
    # halkoristikko: neljäsosahalot kerroksittain ristiin, halkopinta alaspäin
    for j in range(3):
        along_y = j % 2 == 1
        R = 0.105 - 0.012 * j
        for k, s in enumerate((-1, 1)):
            off = s * (0.18 - 0.02 * j) + rng.uniform(-0.01, 0.01)
            ln = rng.uniform(0.66, 0.78)
            sk = rng.uniform(-0.03, 0.03)
            mid = (off, sk) if along_y else (sk, off)
            dd = (rng.uniform(-0.05, 0.05), 1) if along_y else (1, rng.uniform(-0.05, 0.05))
            halko(b, mid, dd, ln, R, z - 0.006, -s if along_y else s, BIRCH if (j + k) % 3 == 0 else BARK, burn)
        z += R - 0.012
    # sytykekeko ristikon sisällä
    for i in range(7):
        a = i / 7 * math.tau + rng.uniform(-0.2, 0.2)
        foot = V((math.cos(a) * 0.14, math.sin(a) * 0.14, 0.03))
        e = V((rng.uniform(-0.02, 0.02), rng.uniform(-0.02, 0.02), 0.3))
        stick(b, foot, foot + (e - foot) * 1.15, 0.016, 0.01, BARK, lambda p: 0.85, sides=4)
    return b.finish(col)


def build_tahti(col):
    b = RB("nuotio_tahti", 403)
    rng = b.rng
    ash_bed(b, 0.46, 3.7)
    coals(b, 0.3, 12, 3)
    n = 5
    angs = [i / n * math.tau + rng.uniform(-0.18, 0.18) for i in range(n)]
    # matala kehä: kivet pölkkyjen väleissä
    for i in range(n):
        a0, a1 = angs[i], angs[(i + 1) % n] + (math.tau if i == n - 1 else 0)
        for t in (0.28, 0.5, 0.72):
            a = a0 + (a1 - a0) * t + rng.uniform(-0.05, 0.05)
            s = rng.uniform(0.11, 0.16)
            rr = 0.74 + rng.uniform(-0.04, 0.04)
            fire_stone(b, (math.cos(a) * rr, math.sin(a) * rr, s * 0.2), s, 0, 0.62, flat=0.55)
    for i, a in enumerate(angs):
        d = V((math.cos(a), math.sin(a), 0))
        r = rng.uniform(0.06, 0.075)
        tip = d * rng.uniform(0.07, 0.13) + V((0, 0, r + 0.02 + 0.03 * (i % 2)))
        end = d * rng.uniform(0.82, 0.98) + V((0, 0, r * 0.9))
        def burn(p, d=d):
            t = (V((p[0], p[1], 0))).dot(d)
            return smooth01(0.45, 0.12, t)
        stick(b, tip, end, r * 0.85, r, BARK, burn, sides=7)
    # ohuita keppejä ristiin keskellä
    for i in range(4):
        a = rng.uniform(0, math.tau)
        c = V((rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), 0.16 + 0.02 * i))
        dd = V((math.cos(a), math.sin(a), 0)) * rng.uniform(0.16, 0.22)
        stick(b, c - dd, c + dd + V((0, 0, rng.uniform(-0.04, 0.04))), 0.02, 0.015, BARK, lambda p: 0.75, sides=4)
    return b.finish(col)


POT_Z = 0.11


def build_keittotuli(col):
    """Savipata kolmen tulikiven varassa, alla tuhka ja tähtimäisesti työnnetyt kekäleet, ympärillä
    matala kivikehä. Padan mitat kuten household.py:n `pata` (suu 0,48 m)."""
    b = RB("keittotuli", 404)
    rng = b.rng
    ash_bed(b, 0.42, 5.1, rings=4)
    coals(b, 0.26, 9, 4)
    stone_ring(b, 9, 0.52, 0.09, 0.13, 0.3, z_frac=0.25, jitter=0.03, skip=(4,))
    for i in range(3):                                    # tulikivet padan alla
        a = i * math.tau / 3 + 0.5
        fire_stone(b, (math.cos(a) * 0.2, math.sin(a) * 0.2, 0.06), 0.1, 0, 0.3, flat=0.75, tilt=0.15)
    for i in range(5):                                    # kekäleet: päät hiiltyneet padan alla
        a = i * math.tau / 5 + 1.1 + rng.uniform(-0.2, 0.2)
        d = V((math.cos(a), math.sin(a), 0))
        r = rng.uniform(0.022, 0.032)
        tip = d * 0.07 + V((0, 0, 0.04))
        end = d * rng.uniform(0.5, 0.66) + V((0, 0, r))
        stick(b, tip, end, r * 0.8, r, BARK, lambda p, d=d: smooth01(0.34, 0.1, V((p[0], p[1], 0)).dot(d)), sides=5)
    prof = [(0.0, 0.0), (0.09, 0.015), (0.17, 0.08), (0.215, 0.18), (0.205, 0.27), (0.17, 0.33), (0.185, 0.37), (0.165, 0.372), (0.155, 0.33), (0.165, 0.29), (0.0, 0.29)]

    def colr(p):
        z = p[2] - POT_Z
        r = math.hypot(p[0], p[1])
        if z > 0.28 and r < 0.168:
            k = 0.3 + 0.08 * nz(p, 30.0)                  # keitto
            return (k * 1.2, k * 0.95, k * 0.55)
        soot = max(0.0, 1 - z / 0.26)
        k = (0.55 + 0.1 * nz(p, 9.0)) * (1 - 0.72 * soot)
        return (k * 1.08, k * 0.86, k * 0.68)
    lathe(b, prof, 16, "clay", colr, c=(0, 0, POT_Z), uvrep=(1.4, 0.7))
    return b.finish(col)


BUILDERS = [build_keko, build_ristikko, build_tahti, build_keittotuli]


# ---------- kokonaisuus ----------
def build_fires(export=True):
    col = bpy.data.collections.get("GAME")
    if not col:
        col = bpy.data.collections.new("GAME")
        bpy.context.scene.collection.children.link(col)
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    make_fire_materials()
    obs = [fn(col) for fn in BUILDERS]
    bpy.context.view_layer.update()
    out = {o.name: {"tris": sum(len(p.vertices) - 2 for p in o.data.polygons), "dim": [round(d, 2) for d in o.dimensions]} for o in obs}
    if export:
        out["glb_mb"] = export_fires()
    return out


def export_fires():
    col = bpy.data.collections["GAME"]
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    objs = list(col.objects)
    locs = {o.name: (o.location.copy(), o.rotation_euler.copy()) for o in objs if o.parent is None}
    for o in objs:
        if o.parent is None:
            o.location = (0, 0, 0)
            o.rotation_euler = (0, 0, 0)
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    path = os.path.join(OUT, "fires.glb")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_image_format='WEBP', export_image_quality=82,
        export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
        export_apply=True, export_animations=False, export_yup=True,
        export_cameras=False, export_lights=False,
    )
    for o in objs:
        if o.parent is None:
            o.location, o.rotation_euler = locs[o.name]
    return round(os.path.getsize(path) / 1e6, 2)


def preview_fires(prefix):
    """Esikatselu: mallit rivissä hiekkamaalla, kuvat viistosti ylhäältä ja läheltä."""
    sc = bpy.context.scene
    obs = {o.name: o for o in bpy.data.collections["GAME"].objects}
    for i, nm in enumerate(("nuotio_keko", "nuotio_ristikko", "nuotio_tahti", "keittotuli")):
        obs[nm].location = ((i - 1) * 2.4, 0, 0)
    ground = bpy.data.meshes.new("pv_ground")
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in ((-8, -8, 0), (8, -8, 0), (8, 8, 0), (-8, 8, 0))])
    bm.to_mesh(ground)
    g = bpy.data.objects.new("pv_ground", ground)
    sc.collection.objects.link(g)
    gm = bpy.data.materials.new("pv_g")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.32, 0.24, 0.16, 1)
    ground.materials.append(gm)
    sun = bpy.data.objects.new("pv_sun", bpy.data.lights.new("pv_sun", 'SUN'))
    sun.data.energy = 4
    sun.rotation_euler = (0.8, 0.2, 0.9)
    sc.collection.objects.link(sun)
    wd = bpy.data.worlds.new("pv_world")
    wd.use_nodes = True
    wd.node_tree.nodes["Background"].inputs[0].default_value = (0.7, 0.78, 0.85, 1)
    wd.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sc.world = wd
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 800
    shots = [("all", (0, 0, 0.25), (0, -5.6, 3.0), 40)] + [
        (nm, (x, 0, 0.25), (x + 1.0, -1.6, 1.25), 45) for nm, x in (("keko", -2.4), ("ristikko", 0.0), ("tahti", 2.4), ("keittotuli", 4.8))]
    for tag, target, loc, lens_deg in shots:
        cam.location = loc
        d = V(target) - V(loc)
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle = math.radians(lens_deg)
        sc.render.filepath = "%s_%s.png" % (prefix, tag)
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    for o in list(bpy.data.objects):        # tehdasasetusten kuutio, valo ja kamera pois
        bpy.data.objects.remove(o, do_unlink=True)
    try:
        res = build_fires(export=os.environ.get("KALEVALA_NO_EXPORT") is None)
        pv = os.environ.get("KALEVALA_PREVIEW")
        if pv:
            preview_fires(pv)
        print("RESULT_JSON " + json.dumps(res))
    except Exception:
        import traceback
        traceback.print_exc()
        print("RESULT_JSON {\"error\": true}")

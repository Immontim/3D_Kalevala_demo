"""Vanha Isäntä: harmaapartainen talon isäntä, sama mittakaava, luuranko ja tarkkuus kuin Hero 2.0:lla.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/isanta.py -- [preview]
Tulos assets/isanta.glb: RIG (23 luuta, lepoasento kuin characters.glb) ja yksi verkko `char_isanta`.
Pää, tukka ja tunika syntyvät Hero 2.0:n skripteistä (`variant` vaihtaa nimetyt kohdat ja pysähtyy, jos
kohta puuttuu), joten hero_*.py-tiedostoja ei muuteta. Oma työ: vanhan kasvojen muodot ja uurteet,
taakse kammattu harmaa tukka, pitkä parta, turkisliivi, puukko ja värit. Vyö, kääreet, kengät ja kädet
tulevat valmiista GLB:istä. Kaikki mitat millimetreinä, etu -Y.
"""
from pathlib import Path
from math import sin, cos, pi, tau, exp, acos
import math
import sys
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))


def variant(name, subs, until=None, extra=None):
    """Ajaa Hero 2.0:n skriptin muutetuilla kohdilla. Jokaisen vaihdettavan kohdan pitää löytyä tasan kerran."""
    text = (HERE/name).read_text(encoding='utf-8')
    if until:
        assert text.count(until) == 1, (name, until)
        text = text[:text.index(until)]
    for old, new in subs:
        assert text.count(old) == 1, (name, old, text.count(old))
        text = text.replace(old, new)
    ns = {'__file__': str(HERE/name), '__name__': name[:-3], **(extra or {})}
    exec(compile(text, name, 'exec'), ns)
    return ns


def g(x, w):
    return exp(-(x/w)**2)


# ---------- Vaatteet ----------
wool = variant('hero_wool.py', [
    ('rgb = [46, 59, 97]', 'rgb = [92, 78, 64]'),            # värjäämätön ruskeanharmaa villa
    ('[58, 31, -8]', '[30, 24, 14]'),
    ('rgb = [81, 43, 30]', 'rgb = [112, 40, 28]'),           # krappinauha
])
sys.modules['hero_wool'] = type(sys)('hero_wool')
sys.modules['hero_wool'].materials = wool['materials']


def belly(z, a):
    """Vanhan miehen kumpu vyön yläpuolella, vain edessä."""
    return 17*g(z-1105, 62)*max(0, cos(a))**2


T = variant('hero_tunic.py', [
    ("        x,y = (rx+fold)*sin(a), cy-(ry+fold)*cos(a)\n",
     "        fold *= .85\n        x,y = (rx+fold)*sin(a), cy-(ry+fold+belly(z,a))*cos(a)\n"),
], until="# Sovita kilven kantohihna", extra={'belly': belly})
rig, tunic = T['rig'], T['obj']
smooth = T['smooth']
tverts, tweights, tfaces, chest_end = T['verts'], T['weights'], T['faces'], T['chest_end']
skirt_end = T['rows'] and 0
extras = [tunic]


def skinned(name, verts, faces, weights, mats, slots=None, uv=None, colors=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(c*.001 for c in v) for v in verts], [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        mesh.materials.append(m)
    layer = mesh.uv_layers.new()
    for p in mesh.polygons:
        p.use_smooth = True
        p.material_index = slots[p.index] if slots else 0
        for i in p.loop_indices:
            layer.data[i].uv = uv[mesh.loops[i].vertex_index] if uv else (0, 0)
    attr = mesh.color_attributes.new(name='COLOR_0', type='BYTE_COLOR', domain='POINT')
    attr.data.foreach_set('color', np.array([(*c, 1) if isinstance(c, tuple) else (c, c, c, 1)
                          for c in (colors or [1]*len(verts))], dtype=np.float32).ravel())
    for b in rig.data.bones:
        obj.vertex_groups.new(name=b.name)
    for i, w in enumerate(weights):
        total = sum(w.values())
        for k, val in w.items():
            if val > 0:
                obj.vertex_groups[k].add([i], val/total, 'REPLACE')
    obj.parent = rig
    obj.modifiers.new('Skin', 'ARMATURE').object = rig
    extras.append(obj)
    return obj


surf = __import__('hero_surfaces')
field, clamp, material = surf.field, surf.clamp, surf.material


def hide_maps():
    """Liivin nahkapuoli: vaalean ruskea, kulunut, laikukas."""
    n = 512
    noise = field(n, np.random.default_rng(77))
    mott = noise(5) + .7*noise(12) + .45*noise(31)
    fine, pebble = noise(n), noise(150)
    crease = np.exp(-np.abs(noise(9, 21) + .2*noise(44))*7)
    scuff = clamp(noise(23, 61) + .5*noise(170) - 1.3)
    rgb = np.array([104, 78, 56]) + (11*mott + 7*pebble + 7*fine - 9*crease + 22*scuff)[..., None]
    return rgb, .16*pebble - .14*crease + .08*fine, .84 + .04*crease


def fleece_maps():
    """Lampaan villa: pieniä kiharoita, varjo juurissa."""
    n = 256
    noise = field(n, np.random.default_rng(78))
    curl = np.sin(6*noise(26) + 5*noise(41))
    lump = noise(17)
    fine = noise(n)
    rgb = np.array([172, 156, 130]) + (17*curl + 13*lump + 12*fine)[..., None]*[1, 1.02, 1.08]
    return rgb, .55*curl + .4*lump + .15*fine, np.full((n, n), .96)


hide, fleece = material('hide', hide_maps()), material('fleece', fleece_maps())

chest_faces = [f for f in tfaces if max(f) < chest_end and min(tverts[i].z for i in f) > .99]
chest_bvh = BVHTree.FromPolygons(tverts, chest_faces)


ARM_SHARE = .12


def tunic_weights(p):
    """Painot tunikan lähimmän pinnan kulmista, jotta liivi liikkuu kankaan mukana."""
    hit, _, idx, _ = chest_bvh.find_nearest(Vector(p)*.001)
    out = {}
    for i in chest_faces[idx]:
        k = 1/(.001 + (tverts[i]-hit).length)
        for name, w in tweights[i].items():
            out[name] = out.get(name, 0) + w*k
    total = sum(out.values())
    for name in [n for n in out if n.startswith('upper_arm_')]:   # liivi seuraa rintakehää: käsivarsi nousee kädentiestä
        spare = out[name]*(1-ARM_SHARE)
        out[name] -= spare
        out['chest'] = out.get('chest', 0) + spare
    return {n: w/total for n, w in out.items()}


# Liivin leikkaus: edestä auki, vyön yli, kaula-aukko partaa väljempi. Säteet tunikan kaavasta + turkin paksuus.
V_ROWS = [(1004, 211, 180, -21), (1030, 210, 177, -24), (1060, 212, 176, -24), (1100, 210, 174, -22),
          (1150, 208, 170, -20), (1200, 212, 170, -17), (1250, 228, 173, -12), (1300, 239, 160, -6),
          (1345, 238, 138, 1), (1380, 230, 124, 4), (1408, 213, 114, 4), (1430, 186, 103, 2),
          (1445, 152, 94, 0), (1452, 122, 88, -1)]
COLS = 144
fine_z = [z for a, b in zip(V_ROWS, V_ROWS[1:]) for z in np.linspace(a[0], b[0], max(2, round((b[0]-a[0])/11)+1))[:-1]]+[V_ROWS[-1][0]]
V_ROWS = [(float(z), *(float(np.interp(z, [r[0] for r in V_ROWS], [r[i] for r in V_ROWS])) for i in (1, 2, 3))) for z in fine_z]
# Kädentie: soikea aukko liivin pinnan (s, z) -tasossa. Etureuna on syvä, jotta eteen nostettu käsi mahtuu.
HOLE_S, HOLE_Z, HOLE_HALF_S, HOLE_HALF_Z = .585, 1322, .305, 98


def in_hole(s, z):
    return ((abs(s)-HOLE_S)/HOLE_HALF_S)**2 + ((z-HOLE_Z)/HOLE_HALF_Z)**2 < 1
verts, uv, colors, weights, faces, slots = [], [], [], [], [], []


def opening(z):
    """Etuhalkeaman puolikulma (rad): ylhäällä leviää kaula-aukoksi, alhaalla helmat kaartuvat erilleen."""
    return .27 + .27*smooth(1270, 1440, z) + .16*smooth(1090, 1000, z)


def vest_point(z, rx, ry, cy, s, out=0):
    a = pi + (pi-opening(z))*s                           # s -1..1, 0 = selkä
    sag = 5*sin(3*a+z*.01) + 4*sin(5*a-z*.013) + 2.5*sin(9*a+z*.021)
    k = belly(z, a)*.8
    drop = 9*(1-abs(s))**2 if z < 1010 else 0
    lift = 22*max(0, -cos(a))*smooth(1380, 1450, z)
    return Vector(((rx+sag+out)*sin(a), cy+.75*lift-(ry+sag+k+out)*cos(a), z-drop+lift + 2*sin(4*a)))


grid = []
for z, rx, ry, cy in V_ROWS:
    row = []
    for k in range(COLS+1):
        s = 2*k/COLS-1
        p = vest_point(z, rx, ry, cy, s)
        row.append(len(verts))
        verts.append(p)
        uv.append((s*1.1, z/420))
        edge = smooth(.93, 1, abs(s))
        shade = .80 + .13*sin(7*s+z*.02) - .22*edge - .2*smooth(1060, 1004, z)
        colors.append(max(.35, min(1, shade)))
        weights.append(tunic_weights(p))
    if grid:
        for k in range(COLS):
            a, b = grid[-1], row
            if in_hole(2*(k+.5)/COLS-1, (z+last_z)/2):
                continue
            faces.append((a[k], b[k], b[k+1], a[k+1]))
            slots.append(0)
    grid.append(row)
    last_z = z


tufts = []                                                # nukan paikat: piste, ulossuunta, reunan suunta, painot


def rim(points, radius, outward, weight=None, seed=1):
    """Suljettu villareunus: litteä, pehmeä palle, joka on puoliksi liivin reunan sisällä."""
    pts = [Vector(p) for p in points]
    n, seg = len(pts), 10
    start = len(verts)
    wave = np.random.default_rng(seed)
    puff = np.interp(np.arange(n), np.arange(0, n+4, 3), wave.normal(size=len(np.arange(0, n+4, 3))), period=n)
    run = 0
    for j, p in enumerate(pts):
        q0, q1 = pts[j-1], pts[(j+1) % n]
        axis = (q1-q0).normalized()
        out = outward(p)
        out = (out-axis*out.dot(axis)).normalized()
        side = axis.cross(out)
        w = weight(p) if weight else tunic_weights(p)
        run += (p-pts[j-1]).length if j else 0
        for i in range(seg):
            t = tau*i/seg
            k = radius*(1+.10*puff[j]+.05*sin(3*t+j*.9))
            verts.append(p + out*(k*.72*cos(t)+radius*.12) + side*(k*1.2*sin(t)))
            uv.append((run/75, i/seg*.85))
            colors.append(.62+.38*max(0, .35+.65*cos(t)))
            weights.append(w)
        for t in (-1.1, -.35, .35, 1.1):
            tufts.append((p + out*(radius*.72*cos(t)) + side*(radius*1.1*sin(t)), out*cos(t)+side*sin(t), axis, w))
    for j in range(n):
        for i in range(seg):
            a, b = start+j*seg+i, start+j*seg+(i+1) % seg
            c, d = start+((j+1) % n)*seg+(i+1) % seg, start+((j+1) % n)*seg+i
            faces.append((a, b, c, d))
            slots.append(1)


def soften_loop(pts, times):
    for _ in range(times):
        pts = [(pts[k-1]+pts[k]*2+pts[(k+1) % len(pts)])/4 for k in range(len(pts))]
    return pts


def along(points, step):
    """Pisteet tasavälein murtoviivaa pitkin."""
    out, left = [points[0]], step
    for a, b in zip(points, points[1:]):
        d = (b-a).length
        while left < d:
            out.append(a.lerp(b, left/d))
            left += step
        left -= d
    return out+[points[-1]]


loop = ([verts[r[0]] for r in grid] + [verts[i] for i in grid[-1][1:]] + [verts[r[-1]] for r in reversed(grid[:-1])]
        + [verts[i] for i in reversed(grid[0][1:-1])])
rim(soften_loop(along(loop+[loop[0]], 8)[:-1], 3), 11.5, lambda p: Vector((p.x, p.y*1.25, 26*(p.z > 1400))))
# Kädentiet: villareunus aukon ympäri. Painot kuten liivillä, joten reunus pysyy kiinni myös käden noustessa.
table = [[r[i] for r in V_ROWS] for i in range(4)]
for sign in (1, -1):
    ring_pts = []
    for k in range(72):
        t = tau*k/72
        z = HOLE_Z + HOLE_HALF_Z*sin(t)
        ring_pts.append(vest_point(z, *(float(np.interp(z, table[0], table[i])) for i in (1, 2, 3)),
                                   sign*(HOLE_S+HOLE_HALF_S*cos(t))))
    rim(soften_loop(along(ring_pts+ring_pts[:1], 8)[:-1], 2), 10.5, lambda p: Vector((p.x, p.y, 0)), seed=3+sign)
vest = skinned('isanta_vest', verts, faces, weights, [hide, fleece], slots, uv, colors)
# Nahkapuolen pintojen suunta ulos.
me = vest.data
loose = set(range(len(me.vertices)))-{i for p in me.polygons for i in p.vertices}
if loose:                                                 # aukon sisään jääneet pisteet pois
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in loose], context='VERTS')
    bm.to_mesh(me)
    bm.free()
mid = [p for p in me.polygons if p.material_index == 0]
if sum((p.normal.x*p.center.x + p.normal.y*p.center.y) > 0 for p in mid) < len(mid)/2:
    me.flip_normals()
for m in (hide, fleece):
    m.use_backface_culling = False

# ---------- Pää ----------


def old_face(a, x, z):
    """Lisäsyvyys kasvoihin: + eteen, - sisään. a = |x|."""
    d = -5.5*g(a-47, 13)*g(z-1516, 17)                      # kuopalla olevat posket
    d -= 5*g(a-62, 12)*g(z-1592, 18)                        # ohimot
    d += 3.6*g(a-33, 17)*g(z-1551+.05*(a-33), 5) - 2.2*g(a-34, 17)*g(z-1542, 3)     # silmäpussit
    d += 5*g(a-34, 17)*g(z-1581+.22*(a-34), 5)              # roikkuva luomi ja kulmaluu
    d += 6*g(z-1541, 13)*g(a, 9) + 5*g(z-1530, 8)*g(a, 11) + 2.5*g(a-14, 6)*g(z-1529, 7)   # isompi nenä
    fold = a-21-.62*(1527-z)
    d += 4.4*g(fold-7, 6)*g(z-1512, 15) - 3*g(fold, 3)*g(z-1510, 16)               # nenä-suuvako
    d -= 2.2*g(a, 24)*g(z-1503, 8)
    d += 3*g(a-50, 13)*g(z-1484, 11)                        # leuan pussit
    for i, zz in enumerate((1602, 1611, 1620, 1629)):       # otsarypyt
        bend = zz + 2*sin(.09*x+i) - .0016*x*x
        d += (1.5*g(z-bend-3, 2.6) - 1.7*g(z-bend, 1.7))*g(x, 44)
    d -= 1.9*g(a-6-.2*(z-1586), 1.8)*g(z-1590, 10)
    return d


F = variant('hero_face.py', [
    ("bpy.ops.wm.read_factory_settings(use_empty=True)\nbpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/characters.glb'))\n"
     "rig = bpy.data.objects['char_hero_base'].find_armature()\n"
     "for o in list(bpy.data.objects):\n    if o != rig:\n        bpy.data.objects.remove(o, do_unlink=True)\n"
     "bpy.ops.outliner.orphans_purge(do_recursive=True)\n", ""),
    ("    return d\n\ndef head_shape", "    return d + old_face(a,x,z)\n\ndef head_shape"),
    ("3.25*d*(1-.12*t)", "(2.35-.75*t)*d"),                 # raskas yläluomi, ulkokulma laskee
    ("(13+3*sin(a))", "(14.5+3*sin(a))"),
    ("z=1543+28*r*sin(a)", "z=1541+32*r*sin(a)"),           # korvat kasvavat iän myötä
], until="face = mesh_object()", extra={'rig': rig, 'old_face': old_face})
face = F['mesh_object']()
extras.append(face)

skin_ns = variant('hero_skin.py', [
    ("np.array([181, 133, 104], np.float32)", "np.array([178, 126, 99], np.float32)"),
    ("freckles = clamp(noise(165, 286) + .3*grain - 1.65)",
     "freckles = clamp(noise(165, 286) + .3*grain - 1.65) + .9*clamp(noise(34, 58) + .35*grain - 1.55)"),
    ("[10, -5, -4]", "[11, -5, -5]"),                       # verestävä nenä ja posket
    ("top = .75*ex/13 + 3.8*arc*(1-.12*ex/13)", "top = .75*ex/13 + arc*(2.75-.85*ex/13)"),
    ("    # Nenänpielet ja suupielet.", """    for i in range(5):
        zz = 1593+9*i + 2*np.sin(.09*x+i)
        crease(z-zz+.0016*x*x, bell(x, 50), 1.15, .95-.1*i)
    for i in range(7):
        crease(ez+3.5*i-8-(ex-13)*(.75-.27*i), bell(ex-24, 11), .75, .95)
    for i in range(3):
        crease(ez+9+3.6*i-.013*ex**2, bell(ex, 15), .85, .85-.15*i)
    for i in range(4):
        crease(a-46-5*i+.35*(z-1520)+.008*(z-1520)**2, bell(z-1520, 17), .95, .62)
    for i in range(3):
        crease(z-1437+15*i+.004*x*x, bell(x, 60), 1.6, .8)
    # Nenänpielet ja suupielet."""),
    ("crease(cheek, bell(z-1512, 16), 1.4, .65)", "crease(cheek, bell(z-1512, 19), 1.9, 1.35)"),
    ("dye(stubble, [-56, -44, -36])", "dye(stubble, [-24, -9, 4])"),
])
def unit(az, el):
    return Vector((sin(az)*cos(el), -cos(az)*cos(el), sin(el)))


def isanta_style(env):
    """Tukka taakse kammattuna korkealta otsalta, pitkä parta rinnalle, tuuheat kulmat."""
    lock, rand, skin, rng = (env[k] for k in ('lock', 'rand', 'skin', 'rng'))
    C = Vector((0, -39, 1566))

    def comb(s, h, zend, spread, start_back=0):
        a0, e0 = s*1.62, math.radians(49-33*abs(s)**1.7)
        p0, p1 = unit(a0, e0), unit(math.copysign(pi, s or 1)-s*(1.0+.12*abs(s)), math.radians(-16-10*abs(s)))
        w = acos(max(-1, min(1, p0.dot(p1))))
        pts = []
        for t in np.linspace(start_back, 1, 9):
            d = (p0*sin((1-t)*w)+p1*sin(t*w))/sin(w)
            lift = -2.5 + (h+2.5+3*sin(pi*t))*smooth(0, .3, t)
            pts.append(C + Vector((d.x*(78+lift), d.y*(103+lift), d.z*(119+lift))))
        end = pts[-1]
        side = math.copysign(1, s)
        for t in (.25, .5, .75, 1):
            z = end.z + (zend-end.z)*t
            pts.append(Vector((end.x*(1+.10*t)+spread*side*t*t + 4*sin(5*t+s*9),
                               end.y - 4*t + 22*t*t + 3*sin(7*t+s*5), z)))
        return pts

    def outward(p, t):
        d = Vector((p.x, p.y+39, max(0, p.z-1530)*1.1))
        return d.normalized()

    for layer, count in enumerate((41, 47, 40)):
        for i in range(count):
            s = 2*i/(count-1)-1
            s = max(-1, min(1, s+rand(-.012, .012)*layer))
            pts = comb(s, 1+4*layer+rand(-.6, 1), 1392+rand(-20, 22)+18*abs(s), rand(3, 14), .0 if layer < 2 else rand(0, .1))
            lock(pts, (rand(30, 36)+16*g(s, .2)) if not layer else rand(17, 27), outward, n=17, density=2,
                 shade=.72 if not layer else rand(.72, 1), long=True, cap=True, taper=.45,
                 tile=[0, 1, 1][layer] if rng.random() < .75 else 2, bend=.05)
    for s in (-.13, -.08, -.03, .03, .08, .13):              # jakauksen peite päälaella
        lock(comb(s, 6, 1400, 6), 34, outward, n=17, density=2, shade=.88, long=True, cap=True, taper=.6, tile=0, bend=.05)
    # Niskan tukikerros, ettei kaula näy suortuvien välistä.
    for i in range(26):
        a = 1.85 + (2*pi-3.7)*i/25
        x, y = sin(a), -cos(a)
        lock([(83*x, -37+98*y, 1560), (86*x, -38+99*y, 1500), (83*x, -34+97*y, 1445), (86*x, -26+100*y, 1398+rand(-14, 12))],
             29, (x, y, 0), n=8, density=2, long=True, shade=.8, taper=.6, tile=1)
    for s in (-1, 1):
        # Tuuheat kulmakarvat, muutama karva törröttää.
        for j in range(8):
            pts = []
            for x, z in [(8, 1577), (15, 1580), (26, 1584), (38, 1586), (49, 1582), (60, 1574)]:
                z += rand(-1.8, 1.8)+j*.75-4
                pts.append((s*x, skin(s*x, z)-1.8-j*.4, z))
            lock(pts, rand(5, 9), n=6, density=2, shade=rand(.4, .8), bend=.1, tile=2 if j % 3 else 1, taper=.4)
        # Parta: neljä kerrosta leuasta rintaan, keskeltä pisin.
        for layer in range(5):
            for i in range(17):
                f = max(0, (i+rand(-.4, .4))/16)
                x = 68*f
                z = 1489-9*sin(pi*f)+20*f**3+23*f**9+rand(-3, 4)
                length = (168-22*layer*(.6)+rand(-14, 12))*(1-.52*f**1.6)
                pts = []
                for t in (0, .14, .3, .5, .75, 1):
                    xx = x*(1-.12*t-.34*t*t)+sin(6*t+i+layer)*3.5
                    zz = z-length*t
                    yy = skin(s*xx, max(zz, 1468), -85)
                    yy = min(yy, -146+58*f**2+9*t*t)
                    yy += -12*sin(pi*min(1, t*1.6))-layer*3-26*t*(1-.35*f)
                    pts.append((s*xx, yy, zz))
                lock(pts, rand(14, 23), (s*f, -1, -.1), n=11, density=2, beard=True,
                     shade=(.9 if not layer else rand(.74, 1)), tile=[0, 1, 2, 1, 3][layer], taper=.55, bend=.07)
        for i in range(17):
            f = i/16
            x = s*(27+40*f)
            z = 1512+13*f+38*f**4 + rand(-3, 8)
            pts = []
            for t in (0, .35, .7, 1):
                xx = x+s*(6*sin(t*pi)-7*t)
                zz = z-66*t
                yy = min(skin(xx, zz, -76), -145+60*(abs(xx)/70)**2)
                pts.append((xx, yy-3-8*sin(pi*t), zz))
            lock(pts, rand(17, 25), (s*.9, -1, 0), n=6, density=2, shade=rand(.75, 1), tile=2, taper=.52)
        # Leuan alta nouseva tukikerros ja poskiparta.
        for j in range(18):
            r = j/17
            xx, yy = 10+59*r, -136+62*r*r
            lock([(s*xx, yy, 1490+55*r**2), (s*xx, yy-3, 1469+45*r**2), (s*xx*.90, yy-8, 1435+37*r**2),
                  (s*xx*.7, yy-6+22*r, 1400+44*r**2)], 24, (s, -.5, 0), shade=rand(.66, .85), tile=1, beard=True)
        for j in range(24):
            r = j/23
            yy, xx = -125+56*r, 56+15*r
            lock([(s*xx, yy, 1510+57*r), (s*(xx+6), yy, 1503+45*r), (s*xx, yy, 1477+25*r), (s*xx*.72, yy-10, 1442+10*r)],
                 24, (s, -.2, 0), shade=rand(.7, .95), tile=2 if j % 2 else 1)
        for j in range(12):
            dx, d = rand(-2, 2), j*2.7
            lock([(s*(66+dx), -103+d, 1507), (s*(63+dx), -101+d, 1482), (s*58, -91+d, 1469), (s*42, -88+d, 1449)],
                 20, (s, -.2, 0), shade=rand(.66, .9), tile=1)
        # Poskelta leukaan laskeutuva kerros sulauttaa posken, viiksen ja leuan parran toisiinsa.
        for layer in range(2):
            for i in range(19):
                f = i/18
                x0, z0 = 33+35*f, 1512+10*f+34*f**3+rand(-5, 5)-9*layer
                x1, z1 = 25+30*f, 1398+26*f+rand(-12, 10)
                pts = []
                for t in (0, .2, .45, .72, 1):
                    xx, zz = x0+(x1-x0)*t+4*sin(pi*t), z0+(z1-z0)*t
                    yy = min(skin(s*xx, max(zz, 1470), -85), -146+58*(xx/68)**2) - 4 - 13*sin(pi*min(1, t*1.3))*(1-.3*f) - 3*layer - 10*t
                    pts.append((s*xx, yy, zz))
                lock(pts, rand(15, 22), (s*(.3+.6*f), -1, 0), n=9, density=2, beard=True, shade=rand(.7, 1), tile=2 if i % 3 else 1, taper=.5, bend=.07)
        # Pitkät viikset valuvat partaan.
        for j in range(12):
            h = j*.35
            lock([(-s*4, -152-h, 1513-h*.7), (s*11, -154-h*.8, 1511-h*.7), (s*25, -150-h*.9, 1504-h),
                  (s*35, -151-h, 1489-h), (s*37, -160-h*.6, 1464+rand(-6, 6)), (s*(33+rand(-6, 5)), -167-h*.3, 1432+rand(-14, 12))],
                 rand(14, 20), (s*.2, -1, 0), n=10, density=2, shade=rand(.66, 1), bend=.1, tile=2 if j else 1, taper=.45)
        for j in range(14):
            d = j*1.65
            lock([(s*(d-.9), -153+d*.14, 1520-d*.2), (s*(d+2), -163+d*.17, 1510-d*.15), (s*(d*1.45+5), -159+d*.3, 1497-d*.25)],
                 9, (0, -1, 0), n=4, shade=rand(.6, .95), tile=3, taper=.62)
        for j in range(14):
            d = j*2
            lock([(s*(42+d), -121+d*1.25, 1519+d*.86), (s*(47+d*.88), -134+d*1.54, 1497+d*.91), (s*(49+d*.65), -134+d*1.31, 1472+d*.68)],
                 13, (s, -1, 0), n=5, shade=rand(.75, 1), tile=2, taper=.65)


def lip_line(x, z):
    return z-1497+.003*x*x if abs(x) < 28 else 99


# Sama build_hair, mutta kampaus vaihdettu.
src = (HERE/'hero_hair.py').read_text(encoding='utf-8')
STYLE = src[src.index("    # Kupu säteittäin päälaelta."):src.index('    mesh = bpy.data.meshes.new("hero_hair")')]
hair_ns = variant('hero_hair.py', [
    (STYLE, '    style(locals())\n'),
    ("np.random.default_rng(1168)", "np.random.default_rng(2207)"),
    ("rgb = np.clip([133,90,54]*lum[...,None] + np.maximum(0,fine[...,None])*[0,6,9],0,255)",
     "dark = np.clip(.5*bundle+.55*noise(40)-.5,0,1)[...,None]\n"
     "        rgb = np.clip(([171,165,155]*(1-dark)+np.array([122,111,99])*dark)*lum[...,None],0,255)"),
    ('"Hero_hair_fibres"', '"Isanta_hair_fibres"'), ('"Hero_locks"', '"Isanta_locks"'),
    ("tile=None,long=False,", "tile=None,long=False,beard=False,"),
    ("if not cap and not long and abs(co.x)>54", "if not cap and not long and not beard and abs(co.x)>54"),
    ("weights.append(min(.84,max(0,(1540-p.z)/190)) if long else 0)",
     "weights.append((min(.84,max(0,(1540-p.z)/190)) if long else 0, min(.62,max(0,(1440-p.z)/170)) if beard else 0))"),
    ("        head.add([i],1-w,'REPLACE')\n        if w:\n            neck.add([i],w,'REPLACE')",
     "        w, c = w\n        head.add([i],1-w-c,'REPLACE')\n        if w:\n            neck.add([i],w,'REPLACE')\n"
     "        if c:\n            chest.add([i],c,'REPLACE')"),
    ('    neck = obj.vertex_groups.new(name="neck")\n',
     '    neck = obj.vertex_groups.new(name="neck")\n    chest = obj.vertex_groups.new(name="chest")\n'),
], extra={'style': isanta_style})
hair = hair_ns['build_hair'](rig, face)
extras.append(hair)
skin_mat, eye_mat = skin_ns['materials']()
eye_mat.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value = .18
mesh = face.data
mesh.materials.append(skin_mat)
mesh.materials.append(eye_mat)
layer = mesh.uv_layers.new()
for p, slot in zip(mesh.polygons, F['slots']):
    p.material_index, p.use_smooth = slot, True
    for i in p.loop_indices:
        vi = mesh.loops[i].vertex_index
        x, y, z = F['verts'][vi]
        layer.data[i].uv = ((x*1000+100)/200, (z*1000-1350)/350) if slot == 0 and vi in F['lens'] else F['uvs'][vi]
attr = mesh.color_attributes.new(name='COLOR_0', type='BYTE_COLOR', domain='POINT')
tone = np.asarray(F['colors'], dtype=np.float32)
for i, (x, y, z) in enumerate(F['verts']):
    x, y, z = x*1000, y*1000, z*1000
    if abs(x) > 77 or (abs(x) > 69 and -75 < y < -20 and 1505 < z < 1580):
        tone[i, :3] *= (1, .90, .88)                         # korvat
        continue
    crown = smooth(-96, -62, y-.55*(z-1640)*(z > 1600)) * smooth(1478, 1500, z)
    jaw = smooth(1500+.5*max(0, abs(x)-22)+14*(abs(x) < 30), 1482+.5*max(0, abs(x)-22)+10*(abs(x) < 30), z) * smooth(-45, -75, y) * (abs(lip_line(x, z)) > 7)
    k = max(crown, .85*jaw)
    tone[i, :3] *= [1-k+k*c for c in (.72, .82, .84)]
attr.data.foreach_set('color', tone.ravel())

# ---------- Valmiit osat: vyö, kääreet, kengät, kädet ----------


def bring(name, node):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets'/name))
    new = set(bpy.data.objects)-before
    obj = next(o for o in new if o.name.split('.')[0] == node)
    world = obj.matrix_world.copy()
    names = [g.name for g in obj.vertex_groups]
    obj.parent = None
    obj.matrix_world = world
    for m in list(obj.modifiers):
        obj.modifiers.remove(m)
    for o in new-{obj}:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.parent = rig
    obj.modifiers.new('Skin', 'ARMATURE').object = rig
    extras.append(obj)
    return obj, names


def tint(obj, rgb):
    """Kerro verteksivärit; puuttuva väri luodaan."""
    me = obj.data
    a = me.color_attributes[0] if len(me.color_attributes) else None
    n = len(me.vertices)
    old = np.ones((n, 4), np.float32)
    if a:
        if a.domain == 'POINT':
            a.data.foreach_get('color', old.ravel()) if False else None
            buf = np.empty(n*4, np.float32)
            a.data.foreach_get('color', buf)
            old = buf.reshape(-1, 4)
        else:
            buf = np.empty(len(me.loops)*4, np.float32)
            a.data.foreach_get('color', buf)
            loops = np.empty(len(me.loops), np.int32)
            me.loops.foreach_get('vertex_index', loops)
            old[loops] = buf.reshape(-1, 4)
    while len(me.color_attributes):
        me.color_attributes.remove(me.color_attributes[0])
    new = me.color_attributes.new(name='COLOR_0', type='BYTE_COLOR', domain='POINT')
    old[:, :3] *= rgb
    old[:, 3] = 1
    new.data.foreach_set('color', old.ravel())
    me.color_attributes.active_color = new


belt, _ = bring('hero_belt.glb', 'hero_belt')
belt.data.transform(__import__('mathutils').Matrix.Translation(rig.data.bones['hips'].head_local))
belt.vertex_groups.new(name='hips').add(range(len(belt.data.vertices)), 1, 'REPLACE')
tint(belt, (.82, .80, .80))
wraps, _ = bring('hero_wraps.glb', 'hero_wraps')
tint(wraps, (.92, .93, .97))
shoes, _ = bring('shoes.glb', 'kengat_hero')
tint(shoes, (.86, .82, .80))
hands, groups = bring('characters.glb', 'char_hero_base')
import bmesh
bm = bmesh.new()
bm.from_mesh(hands.data)
deform = bm.verts.layers.deform.active
keep = {i for i, n in enumerate(groups) if n.startswith(('hand_', 'finger', 'forearm_'))}
skin_slot = [m.name.split('.')[0] for m in hands.data.materials].index('C_Skin')
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != skin_slot or any(
    max(v[deform].items(), key=lambda t: t[1])[0] not in keep for v in f.verts)], context='FACES')
bm.to_mesh(hands.data)
bm.free()
only = hands.data.materials[skin_slot]
hands.data.materials.clear()
hands.data.materials.append(only)
for p in hands.data.polygons:
    p.material_index = 0
tint(hands, (.60, .43, .365))
a = hands.data.color_attributes[0].data
for i, v in enumerate(hands.data.vertices):                 # laikukas, punakka vanha iho
    x, y, z = v.co*1000
    k = sin(x*.21+z*.13)*sin(y*.19-z*.11)+.6*sin(x*.43+y*.37+z*.29)
    c = a[i].color
    a[i].color = (c[0]*(1+.05*k), c[1]*(1-.07*k), c[2]*(1-.08*k), 1)
#                               # sama päivetys kuin kasvoissa

# Puukko vyöllä: tuppi oikealla kupeella, luukahva.
def puukko():
    vs, fs, ws, cs, sl, tex = [], [], [], [], [], []
    base = Vector((-146, -166, 888))
    axis = Vector((-.10, .16, -1)).normalized()
    out = Vector((-.72, -.69, 0)).normalized()
    side = axis.cross(out).normalized()
    out = side.cross(axis)
    def tube(rows, slot, shade):
        start = len(vs)
        for j, (d, w, t) in enumerate(rows):
            for i in range(12):
                a = tau*i/12
                vs.append(base + axis*d + out*(4+t*cos(a)) + side*(w*sin(a)))
                cs.append(shade*(.75+.25*cos(a)))
                ws.append({'hips': 1})
                tex.append((i/12, d/90))
            if j:
                for i in range(12):
                    p, q = start+(j-1)*12+i, start+(j-1)*12+(i+1) % 12
                    fs.append((p, q, q+12, p+12))
                    sl.append(slot)
    tube([(-8, .1, .1), (-8, 15, 9), (6, 16, 10), (10, 14.5, 8.5), (60, 14, 8), (105, 12, 7), (150, 8, 5), (160, .1, .1)], 0, .8)
    # Kaksi nahkahihnaa tupen suulta vyölle.
    for u in (-9, 9):
        start = len(vs)
        for d, o in ((14, 17), (-6, 19), (-60, 16), (-128, 6)):
            for k in (-3.5, 3.5):
                for t in (0, 3):
                    vs.append(base + axis*d + out*(o+t) + side*(u+k))
                    cs.append(.7+.1*t)
                    ws.append({'hips': 1})
                    tex.append((k/20, d/90))
        for j in range(3):
            q = start+j*4
            for a, b in ((0, 2), (2, 3), (3, 1), (1, 0)):
                fs.append((q+a, q+b, q+b+4, q+a+4))
                sl.append(0)
    tube([(-98, .1, .1), (-98, 11, 8), (-92, 13, 10), (-70, 10.5, 8.5), (-35, 11.5, 9), (-8, 10, 8)], 1, 1)
    bone = bpy.data.materials.new('Isanta_bone')
    bone.use_nodes = True
    bs = bone.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (.20, .13, .075, 1)
    bs.inputs['Roughness'].default_value = .6
    leather = belt.data.materials[0]
    return skinned('isanta_puukko', vs, fs, ws, [leather, bone], sl, tex, cs)


def wool_tufts():
    """Lyhyitä villakiehkuroita reunuksen pinnalla: rikkovat siluetin sileyden."""
    vs, fs, ws, cs, tex = [], [], [], [], []
    wave = np.random.default_rng(12)
    for p, out, axis, w in tufts:
        d = (out + axis*wave.normal(0, .55) + Vector((0, 0, -.25))).normalized()
        side = d.cross(out+Vector((.1, .2, .3))).normalized()
        long, half = wave.uniform(5.5, 8.5), wave.uniform(6.5, 9.5)
        base, i0, c = p-out*4.5, len(vs), wave.uniform(.8, 1)
        for v, k in ((0, 1), (1, .8)):
            for u in (-1, 1):
                vs.append(base + d*(long*v*1.2) + side*(half*k*u))
                tex.append(((3.03+.47*(u+1))/4 if len(vs) % 8 < 4 else (2.03+.47*(u+1))/4, .92-.62*v))
                cs.append((min(1, c*1.02), c*.95, c*.80))
                ws.append(w)
        fs.append((i0, i0+1, i0+3, i0+2))
    return skinned('isanta_tufts', vs, fs, ws, [hair.data.materials[0]], None, tex, cs)


wool_tufts()
knife = puukko()
for o in (knife, tunic, vest):
    o.data.update()

# ---------- Yhdistä ja vie ----------
for o in extras:
    me = o.data
    while len(me.uv_layers) > 1:
        me.uv_layers.remove(me.uv_layers[-1])
    if len(me.uv_layers):
        me.uv_layers[0].name = 'UVMap'
    else:
        me.uv_layers.new(name='UVMap')
    c = me.color_attributes.active_color or me.color_attributes[0]
    c.name = 'COLOR_0'
    if o is hair and max(p.material_index for p in me.polygons) > 0:
        for p in me.polygons:                               # ei kypärää: koko tukka yhdeksi materiaaliksi
            p.material_index = 0
        me.materials.pop(index=1)
    print('OSA', o.name, len(me.loop_triangles) or sum(len(p.vertices)-2 for p in me.polygons), [m.name for m in me.materials])
for o in list(bpy.data.objects):
    if o not in extras and o != rig:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for o in extras:
    o.select_set(True)
bpy.context.view_layer.objects.active = tunic
bpy.ops.object.join()
body = bpy.context.object
body.name = body.data.name = 'char_isanta'
rig.name = 'RIG'
# Karvojen normaalit kallistetaan eteen ja ylös: ilman tätä sivujen harmaa tukka näyttää edestä mustalta.
me = body.data
normals = [Vector(n.vector) for n in me.corner_normals]
furry = {i for i, m in enumerate(me.materials) if m.name.startswith('Isanta_locks')}
for q in me.polygons:
    if q.material_index in furry:
        for i in q.loop_indices:
            normals[i] = (normals[i] + Vector((0, -.8, .45))).normalized()
me.normals_split_custom_set(normals)
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.object.select_all(action='SELECT')
bpy.context.preferences.filepaths.save_version = 0
(ROOT/'assets-src/cards').mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/isanta.blend'), compress=True)
out = ROOT/'assets/isanta.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True, export_animations=False,
                          export_image_format='WEBP', export_image_quality=88,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))
body = bpy.data.objects['char_isanta']
assert len(body.find_armature().data.bones) == 23 and all(v.groups for v in body.data.vertices)
body.data.calc_loop_triangles()
print('ISANTA', len(body.data.loop_triangles), out.stat().st_size, [m.name for m in body.data.materials])

if 'preview' in sys.argv:
    from isanta_preview import shoot
    shoot('isanta')

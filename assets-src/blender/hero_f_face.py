"""Naissankari 2.0 – pää, kaula, hiukset, letti ja huopalakki. Mitat millimetreinä, etu -Y.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_f_face.py -- [preview]
Tulos assets/hero_f_face.glb: `hero_f_face`, `hero_f_hair` (otsatukka, ohimot, letti) ja `hero_f_cap` (piiloon kypärän alla).
Kasvojen ja ihon runko tulee Hero 2.0:n skripteistä (`variant`), joten hero_*.py-tiedostoja ei muuteta.
Letti on kolme erillistä suortuvaa ja kulkee vasemman olan yli viitan päällä; reitti on PATH-taulukossa.
"""
from pathlib import Path
from math import sin, cos, pi, tau, exp, acos
import sys
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from hero_surfaces import field, clamp, material
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []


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


F = variant('hero_face.py', [
    ("assets/characters.glb", "assets/villagers_f.glb"),
    ("char_hero_base", "char_jousineito_base"),
    # Kaula: ohuempi, ei miehen kaulalihaksia.
    ("muscle = g(abs(a)-.45-(z-1400)*.007,.17)*3+g(a,.17)*4*g(z-1437,15)", "muscle = g(abs(a)-.45-(z-1400)*.007,.2)*2.2"),
    ("loft([(1360,80,2,68),(1390,77,0,66),(1415,72,-6,65),(1430,65,-15,63),\n"
     "      (1445,60,-24,60),(1460,58,-32,58),(1485,58,-40,59),(1520,55,-42,55)],42,neck_shape)",
     "loft([(1360,72,0,60),(1390,68,-3,58),(1412,61,-9,56),(1428,54,-16,53),\n"
     "      (1443,50,-23,51),(1460,49,-30,50),(1485,49,-36,51),(1520,48,-40,50)],42,neck_shape)"),
    # Kallo ja leuka: kapeampi, leuan kärki ylempänä, kulmikas alaleuka.
    ("""profile = np.array([(1447,3,-127,-120),(1450,25,-139,-86),(1456,42,-144,-61),
        (1468,57,-145,-38),(1485,63,-143,-8),(1500,65,-146,10),
        (1520,70,-143,28),(1540,74,-140,40),(1565,75,-137,50),
        (1580,75,-142,54),(1600,76,-142,57),(1620,75,-138,58),
        (1640,70,-127,51),(1660,58,-112,35),(1675,40,-92,12),
        (1683,26,-76,-8),(1687,2,-44,-38)]).T""",
     """profile = np.array([(1456,3,-124,-114),(1458.5,21,-135,-84),(1463,30,-140,-62),
        (1473,42.5,-141.5,-38),(1487,53,-140,-10),(1502,58.5,-142,10),
        (1520,63.5,-140,28),(1540,69,-138,40),(1565,70,-136,50),
        (1580,71,-140,54),(1600,72,-141,56),(1620,71,-137,56),
        (1640,66,-126,49),(1660,55,-111,33),(1675,38,-91,11),
        (1682,25,-75,-8),(1686,2,-44,-38)]).T"""),
    ("rows = [1447,1450,1456,1462,1468,1474,1480,", "rows = [1456,1458.5,1461,1464,1468,1474,1480,"),
    ("3.55*d", "3.6*d"), ("3.25*d", "3.6*d"),
    ("d -= 8*g(dx,20)*g(z-1567,11)", "d -= 5.4*g(dx,20)*g(z-1567,11)"),
    ("1497 - .003*x*x - 1.5*g(x,4)", "1497.5 - .0009*x*x - .8*g(x,5) + .4*g(abs(x)-9,6)"),
    # Kasvojen muodot: matalampi kulmaluu, korkeat poskipäät, kapeampi nenä, täydemmät huulet.
    ("d = 13*g(a-44,21)*g(z-1541,22) - 5*g(a-53,15)*g(z-1510,16)", "d = 9*g(a-43,21)*g(z-1543,20) - .3*g(a-47,14)*g(z-1511,16)"),
    ("d += 10*g(dx,25)*g(z-1579-.16*dx,7)", "d += 4*g(dx,25)*g(z-1582-.10*dx,9)"),
    ("d += 6*g(a-11,6)*g(z-1583,13) - 2.4*g(a-5-.11*(z-1591),2.3)*g(z-1592,11)", "d += .8*g(a-11,9)*g(z-1583,14)"),
    ("d += (8*g(z-1574,17)+22*g(z-1546,24))*g(a,8+.09*max(0,1565-z))", "d += (4.5*g(z-1574,17)+16.5*g(z-1546,24))*g(a,12.5+.06*max(0,1565-z))"),
    ("d += 11*g(z-1533,10)*g(a,12)", "d += 8*g(z-1534.5,10)*g(a,12)+4*g(z-1516,8)*g(a,13)"),
    ("d += 16*g(a-13,6.5)*g(z-1530,7.2)", "d += 9*g(a-11,5.6)*g(z-1531,7.2)"),
    ("d -= 4*g(a-10,3.2)*g(z-1524,2.1)", "d -= 3*g(a-8.4,2.6)*g(z-1524,2)"),
    ("d -= 2.8*g(a-18-.47*(1526-z),3.7)*g(z-1510,17)", "d -= 1.5*g(a-17-.47*(1526-z),4.4)*g(z-1512,15)"),
    ("d += g(a,21)*(5*g(r-3.5,3.2)+6*g(r+4.3,4.2)-3*g(r,1.4))", "d += g(a,20)*(5.8*g(r-4.8,4.8)+7.8*g(r+7,6.4)-1.8*g(r,1.3))"),
    ("d -= 2.4*g(a-25,5)*g(r,3)", "d -= 2*g(a-23,5)*g(r,3)"),
    ("d += 4*g(a,20)*g(z-1466,10)-3*g(a,16)*g(z-1483,5)", "d += 4*g(a,19)*g(z-1470,9)-.6*g(a,16)*g(z-1480,5)"), ("(2.5*g(a-4,2)-.7*g(a,3))", "(1.1*g(a-4,2)-.5*g(a,3))"),
    (".42*g(abs(x)-10,3.6)", ".16*g(abs(x)-8.4,2.6)"), (".46*g(z-lip(x),1.2)", ".28*g(z-lip(x),1.2)"), ("(z-1543)*.14)", "(z-1541)*.14)"), ("u*.74+d*.72", "u*.66+d*.46"),
    ("z=1543+28*r*sin(a)", "z=1541+27*r*sin(a)"),
    ("x=sign*(75+", "x=sign*(67.5+"),
    # Leuan alapää umpeen: miehellä aukko jää parran alle.
    ("def surface(x,z):", "polygons.append(tuple(range(8*42+111,8*42-1,-1)))\nslots.append(0)\n\ndef surface(x,z):"),
], until="from hero_skin import materials")
rig, face = F['rig'], F['face']
smooth, g = F['smooth'], F['g']

PROF = F['profile']
U_KNOTS, A_KNOTS = [0, .5, 1], [0, .9, pi]


def u_of(a):
    """Kiertokulma -> U. Kasvot saavat 50 % leveydestä, sivut ja niska loput; sivuille ei jää venyneitä raitoja."""
    return .5+.5*np.sign(a)*np.interp(np.abs(a), A_KNOTS, U_KNOTS)


def x_map(u, z):
    """Kartan x-koordinaatti (mm). Korvan takana x jatkaa kasvuaan, jotta kasvojen piirteet eivät toistu niskassa."""
    t = 2*u-1
    a = np.interp(np.abs(t), U_KNOTS, A_KNOTS)
    w = np.interp(z, PROF[0], PROF[1])
    w = np.where(z < 1470, 50, w)
    return np.sign(t)*w*np.where(a < pi/2, np.sin(a), a-pi/2+1)


def arc_columns(n):
    t = 2*(np.arange(n)+.5)/n-1
    arc = np.sign(t)*np.interp(np.abs(t), U_KNOTS, A_KNOTS)*72
    return np.round(arc/350*n).astype(int) % n


SK = variant('hero_skin.py', [
    ("x, z = (u-.5)*200, 1350 + 350*v", "z = 1350 + 350*v\n    x = x_map(u, z)"),
    # Kohina luetaan pinnan millimetreissä (350 mm:n toisto), joten se ei veny poskilla ja sivuilla raidoiksi.
    ("noise = field(n, np.random.default_rng(907))", "base = field(n, np.random.default_rng(907))\n    cols = arc_columns(n)\n    noise = lambda fx, fy=None: (base(fx) if fy is None else base(round(fx*1.75), fy))[:, cols]"),
    ("warmth = bell(a-43, 26)*bell(z-1540, 24)", "warmth = bell(a-39, 22)*bell(z-1546, 18)"),
    ("[-18, -15, -12]", "[-4, -4, -3]"),
    ("np.array([181, 133, 104], np.float32)", "np.array([196, 147, 119], np.float32)"),
    ("freckles = clamp(noise(165, 286) + .3*grain - 1.65)",
     "freckles = clamp(noise(165, 286) + .3*grain - 1.42)*(.35+.9*warmth_mask(x, z)) + .5*clamp(noise(110, 190) + .3*grain - 1.75)"),
    ("tone -= (12 + 19*warmth)*freckles", "tone -= (14 + 20*warmth)*freckles"),
    ("tint = .65*bloom", "tint = .42*bloom"), ("+ 4*grain + 4.5*speck + 4*fine", "+ 2.2*grain + 3*speck + 3*fine"),
    ("[10, -5, -4]", "[7, -8, -7]"),
    ("        cut = bell(d, width)*region", "        region = region*(1 if depth > 1.2 else .42)\n        cut = bell(d, width)*region"),
    ("[-44, -39, -28]", "[-5, -6, -5]"),
    ("    dye(stubble, [-56, -44, -36])\n    dye(stubble*noise(320, 138), [12, 9, 7])\n",
     "    for mx, mz, s in ((-9, 1601, 1.1), (-34, 1535, 1.2), (38, 1522, 1.3), (-30, 1487, 1.2), (23, 1482, 1.0), (-22, 1425, 1.2), (17, 1597, .9), (-15, 1476, .8)):\n"
     "        dye(np.exp(-((x-mx)**2+(z-mz)**2)/s**2), [-72, -66, -56])\n"),
    ("dye(bell(x, 35)*bell(z-1488, 6), [-16, -12, -9])", "dye(bell(x, 22)*bell(z-1485, 5), [15, 12, 9])"),
    ("lipmask = bell(lip, 6)*clamp((28-a)/9)", "lipmask = clamp(3*bell(lip+2-.7*bell(a-5, 4)+1.6*bell(x, 3), 12.6*(1-(np.minimum(a, 26)/29)**2.2))-.7)*clamp((24.6-a)/5)*.9"),
    ("dye(lipmask, [12, -16, -7])", "dye(lipmask, [-6, -31, -16])"),
    ("lip = z-1497+.003*x*x+1.5*bell(x, 4)", "lip = z-1497.5+.0009*x*x+.8*bell(x, 5)-.4*bell(a-9, 6)"),
    ("crease(ez-top, opening, .95, 1.45)", "crease(ez-top, opening, 1.2, 2.7)"),
    ("crease(ez-top-3.4, bell(ex, 15), .8, .91)", "crease(ez-top-3.6, bell(ex, 14), .8, 1.25)"),
    ("crease(lip, clamp((29-a)/8), 1.05, 2.2)", "crease(lip, clamp((26-a)/7), .9, 1.35)"),
    ("    # Nenänpielet ja suupielet.", """    brow = z-np.interp(a, [9, 17, 28, 39, 49, 58], [1581, 1583, 1586, 1588.3, 1586.3, 1580])
    region = clamp((a-7)/5)*clamp((60-a)/12)
    dye(region*bell(brow, 4.7-.045*a)*(.75+.25*noise(300, 60)), [-50, -43, -42])
    # Nenänpielet ja suupielet."""),
    ("dye(bell(a-11, 6)*bell(z-1546, 23), [-20, -17, -14])", "dye(bell(a-13, 6)*bell(z-1546, 23), [-9, -9, -7])"),
    ("dye(bell(x, 16)*bell(z-1522, 4), [-37, -31, -23])", "dye(bell(x, 13)*bell(z-1520, 6), [34, 27, 21])"),
    ("dye(bell(a-10, 3.2)*bell(z-1524.5, 1.8)", "dye(.4*bell(a-8.4, 2.4)*bell(z-1524.5, 1.7)"),
    ("dye(bell(a-25, 5)*bell(lip, 3), [-31, -25, -20])", "dye(bell(a-24, 4)*bell(lip, 2.6), [-26, -23, -18])"),
    ("dye(bell(x, 53)*bell(z-1440, 29), [-28, -24, -21])", "dye(bell(x, 53)*bell(z-1440, 24), [-16, -16, -14])"),
    ("pigment = [86, 100, 105]", "pigment = [92, 112, 128]"),
], extra={'x_map': x_map, 'arc_columns': arc_columns, 'warmth_mask': lambda x, z: np.exp(-((abs(x)-36)/28)**2-((z-1542)/24)**2)+np.exp(-(x/18)**2-((z-1548)/22)**2)})
skin_mat, eye_mat = SK['materials']()
skin_mat.name, eye_mat.name = 'HeroF_skin', 'HeroF_eyes'
eye_mat.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value = .18

# ---------- Kasvoverkon kartat ja sävyt ----------
mesh = face.data
face.name = mesh.name = 'hero_f_face'
mesh.materials.append(skin_mat)
mesh.materials.append(eye_mat)
NECK, HEADN = 8*42, len(F['rows'])*112
SKIN_UV = []
for i, (x, y, z) in enumerate(F['verts']):
    v = F['uvs'][i][1]
    if i < NECK:
        a = tau*(i % 42)/42-pi
    elif i < NECK+HEADN:
        a = F['angles'][(i-NECK) % 112]
    elif i in F['lens'] or abs(x) < .058:
        a = float(np.arcsin(np.clip(x*1000/np.interp(z*1000, PROF[0], PROF[1]), -1, 1)))
        v = (z*1000-1350)/350
    else:
        a = np.sign(x)*(1.75+(y*1000+47)*.012)
    SKIN_UV.append((float(u_of(a)), v))
layer = mesh.uv_layers.new()
for p, slot in zip(mesh.polygons, F['slots']):
    p.material_index, p.use_smooth = slot, True
    for i in p.loop_indices:
        vi = mesh.loops[i].vertex_index
        x, y, z = F['verts'][vi]
        layer.data[i].uv = F['uvs'][vi] if slot else SKIN_UV[vi]
    if not slot:                                                 # sauma niskassa: kartta toistuu, joten u jatkuu yli yhden
        us = [layer.data[i].uv[0] for i in p.loop_indices]
        if max(us)-min(us) > .5:
            for i in p.loop_indices:
                if layer.data[i].uv[0] < .5:
                    layer.data[i].uv[0] += 1
tone = np.asarray(F['colors'], dtype=np.float32)
attr = mesh.color_attributes.new(name='COLOR_0', type='BYTE_COLOR', domain='POINT')
attr.data.foreach_set('color', tone.ravel())
bpy.context.view_layer.update()
SKIN = BVHTree.FromPolygons([v.co*1000 for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])


# ---------- Yhteinen verkko ----------
class Build:
    def __init__(self, name):
        self.name, self.v, self.c, self.uv, self.f, self.s, self.w = name, [], [], [], [], [], []

    def add(self, co, shade, uv, w, tint=(1, 1, 1)):
        self.v.append(Vector(co)*.001), self.c.append(tuple(min(1, shade)*t for t in tint)), self.uv.append(uv), self.w.append(w)
        return len(self.v)-1

    def grid(self, rows, closed, slot, flip=False):
        for a, b in zip(rows, rows[1:]):
            n = len(a)
            for k in range(n if closed else n-1):
                q = (a[k], a[(k+1) % n], b[(k+1) % n], b[k])
                self.f.append(q[::-1] if flip else q), self.s.append(slot)

    def object(self, mats):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([tuple(v) for v in self.v], [], self.f)
        me.update()
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(ob)
        for m in mats:
            me.materials.append(m)
        layer = me.uv_layers.new()
        for p, s in zip(me.polygons, self.s):
            p.use_smooth, p.material_index = True, s
            for i in p.loop_indices:
                layer.data[i].uv = self.uv[me.loops[i].vertex_index]
        at = me.color_attributes.new(name='COLOR_0', type='BYTE_COLOR', domain='POINT')
        at.data.foreach_set('color', np.array([(*c, 1) for c in self.c], np.float32).ravel())
        for b in rig.data.bones:
            ob.vertex_groups.new(name=b.name)
        for i, w in enumerate(self.w):
            s = sum(w.values())
            for k, x in w.items():
                if x > 0:
                    ob.vertex_groups[k].add([i], x/s, 'REPLACE')
        ob.parent = rig
        ob.modifiers.new('Skin', 'ARMATURE').object = rig
        print('NF', self.name, sum(len(f)-2 for f in self.f), 'kolmiota')
        return ob


HAIR = Build('hero_f_hair')
HEAD = {'head': 1}
LOCKS, BRAID, DARK = range(3)
rng = np.random.default_rng(3141)
rand = lambda a, b: float(rng.uniform(a, b))


def curve(pts, n):
    """Tasavälinen Catmull-Rom-käyrä: paikat ja tangentit."""
    p = np.array([tuple(q) for q in pts], float)
    p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]])
    out = []
    for i in range(1, len(p)-2):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = p[i-1:i+3]
        out.append(b+t*((c-a)*.5+t*((2*a-5*b+4*c-d)*.5+t*(3*b-a-3*c+d)*.5)))
    q = np.vstack([*out, p[-2:-1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    at = np.linspace(0, s[-1], n)
    r = np.stack([np.interp(at, s, q[:, k]) for k in range(3)], -1)
    tg = np.gradient(r, axis=0)
    return r, tg/np.linalg.norm(tg, axis=1)[:, None], s[-1]


def lock(pts, width, normal, n=7, density=2, shade=1., tile=0, taper=.5, bend=.07, weight=HEAD, b=HAIR, root=.62, tint=(1, 1, 1)):
    r, tg, _ = curve(pts, n+1)
    rows = []
    for j in range(n+1):
        t = j/n
        d = np.array(normal(r[j], t) if callable(normal) else normal, float)
        side = np.cross(tg[j], d)
        side /= max(1e-6, np.linalg.norm(side))
        out = np.cross(side, tg[j])
        rad = width*.5*(1-(1-taper)*t**2)
        row = []
        for i in range(density+1):
            q = 2*i/density-1
            w = weight(r[j]) if callable(weight) else weight
            row.append(b.add(r[j]+side*q*rad-out*q*q*width*bend, shade*(root+(1-root)*min(1, t*4))*(1-.12*q*q), ((tile+.04+.92*i/density)/4, 1-t), w, tint))
        rows.append(row)
    b.grid(rows, False, LOCKS)


# ---------- Hiukset: kuitujen kartta ----------
SHARED = variant('hero_hair.py', [
    ("[133,90,54]*lum", "[207,164,117]*lum"), ("[0,6,9]", "[2,5,6]"),
    ('"Hero_hair_fibres"', '"HeroF_hair_fibres"'), ('"Hero_locks"', '"HeroF_locks"'),
])
locks_mat = SHARED['hair_material']()


def braid_maps(n=256):
    """Suortuvan kuidut kulkevat V-suuntaan. Toistuu molempiin suuntiin."""
    noise = field(n, np.random.default_rng(616))
    f = .55*noise(96, 2)+.5*noise(44, 2)+.55*noise(17, 1)+.3*noise(n, 4)
    lum = np.clip(1+.15*f, .5, 1.45)
    rgb = np.array([212, 171, 124])*lum[..., None]+np.clip(-f, 0, 2)[..., None]*[-10, -14, -16]
    return rgb, 1.1*f, .62-.03*f


def felt_maps(n=512):
    """Musta-ruskea vanutettu villa: matala nukkapinta ja heikot vaakakerrokset."""
    noise = field(n, np.random.default_rng(617))
    v, u = (np.indices((n, n), dtype=np.float32)+.5)/n
    lump = noise(70, 70)+.7*noise(130, 130)
    fuzz = noise(n)+.6*noise(250, 250)
    rows = np.cos(tau*(v*28+.10*noise(24, 24)))
    lint = clamp(fuzz*.5+.4*noise(220, 40)-1.05)
    rgb = np.array([48, 39, 36])+(4.2*lump+4.5*fuzz+2.4*rows+2*noise(7))[..., None]+lint[..., None]*[34, 27, 23]
    return rgb, .42*lump+.20*fuzz+.42*rows, .95+.02*fuzz


braid_mat, felt_mat = material('braid', braid_maps()), material('felt', felt_maps())
braid_mat.name, felt_mat.name = 'HeroF_braid', 'HeroF_felt'
dark_mat = bpy.data.materials.new('HeroF_tie')
dark_mat.use_nodes = True
bs = dark_mat.node_tree.nodes.get('Principled BSDF')
bs.inputs['Base Color'].default_value, bs.inputs['Roughness'].default_value = (.022, .013, .009, 1), .8

# ---------- Lakki ----------
C = np.array([0, -42, 1590.])                                  # kallon keskipiste


def skull(d):
    """Kallon pinta keskipisteestä suuntaan d (yksikkövektori)."""
    hit = SKIN.ray_cast(Vector(C+d*200), Vector(-d))[0]
    return np.array(hit)


def edge_height(a):
    """Lakin reuna atsimuutissa a (0 = edessä): otsalla hiusraja, korvan takana alas niskaan."""
    k = (1-cos(a))*.5
    return float(np.interp(k, [0, .06, .2, .36, .5, .62, .78, 1], [1637, 1635, 1624, 1606, 1588, 1568, 1540, 1524]))


CAP = Build('hero_f_cap')


def cap_point(a, z, off):
    """Lakin pinta: kalloa mukaileva ellipsoidi, pyöristetty laki."""
    t = np.clip((z-1590)/(1704-1590), -1, 1)
    r = (max(0, 1-t**2.5))**.5 if t > 0 else 1-.42*t*t
    rx, ry = 85.5*r, (113.5 if cos(a) > 0 else 107)*r
    lean = 5*smooth(1600, 1700, z)
    return np.array([(rx+off)*sin(a), C[1]+3+lean-(ry+off)*cos(a), z+off*.35*max(0, t)])


rows = []
N = 40
for t in [0, .035, .09, .16, .24, .33, .43, .53, .63, .73, .83, .92, .985]:
    row = []
    for k in range(N):
        a = tau*k/N
        ze = edge_height(a)
        ph = t*pi/2
        z = ze+(1703.5-ze)*sin(ph)
        wob = 1.0*sin(3*a+.6)*sin(pi*t)+.8*sin(5*a+2+4*t)*(1-t)
        roll = 1.8*exp(-((t-.03)/.045)**2)
        p = cap_point(a, z, wob+roll)
        row.append(CAP.add(p, .62+.38*smooth(0, .09, t), (6*k/N*.62, t*1.05*.95), HEAD))
    rows.append(row)
# UV:n sauma: oma viimeinen sarake.
def seam(b, rows, du):
    for row in rows:
        i = row[0]
        b.v.append(b.v[i]), b.c.append(b.c[i]), b.uv.append((b.uv[i][0]+du, b.uv[i][1])), b.w.append(b.w[i])
        row.append(len(b.v)-1)
inner = []
for off, dz, sh in ((-2.6, -.4, .45), (-4.5, 14, .22)):
    inner.append([CAP.add(cap_point(tau*k/N, edge_height(tau*k/N)+dz, off), sh, (6*k/N*.62, -.02-.01*abs(off)), HEAD) for k in range(N)])
allrows = inner[::-1]+rows
seam(CAP, allrows, 6*.62)
CAP.grid(allrows, False, 0)
top = CAP.add((0, C[1]+8, 1704.5), 1, (0, 1.05), HEAD)
for k in range(N):
    CAP.f.append((rows[-1][k], rows[-1][k+1], top)), CAP.s.append(0)

# ---------- Taakse kammattu hius lakin alta niskaan ----------
KNOT = np.array([42, 32, 1494.])                                # letin lähtö vasemman korvan takana


def on_skull(p, lift):
    d = p-C
    d = d/np.linalg.norm(d)
    return skull(d)+d*lift


def comb(p0, lift, n=8, sag=0.):
    """Reitti kallon pintaa pitkin letin tyveen; tulee korvan takaa eikä nouse korvalehden päälle."""
    a, b = np.array(p0)-C, KNOT-C
    a, b = a/np.linalg.norm(a), b/np.linalg.norm(b)
    w = acos(float(np.clip(a@b, -1, 1)))
    out = []
    for t in np.linspace(0, 1, n):
        d = (a*sin((1-t)*w)+b*sin(t*w))/max(1e-5, sin(w))
        d[2] -= sag*sin(pi*t)
        d /= np.linalg.norm(d)
        p = skull(d)+d*(lift*(1+.8*t**3))
        p = p*(1-t**3)+KNOT*t**3
        out.append(p)
    return out


radial = lambda p, t: p-C
# Pohjakerros peittää päänahan, kaksi ohuempaa kerrosta päällä.
for layer_, (count, width, sh) in enumerate(((36, 25, .60), (48, 15, .86), (40, 9, 1.))):
    for i in range(count):
        a = -2.95+(5.9*(i+.5*layer_)/count)
        side = 1 if a > 0 else -1
        q = abs(a)
        # Hiusraja: ohimolla korvan etupuolella, siitä lakin reunan alla taakse.
        if q < .98:
            continue
        z0 = edge_height(a)+7
        start = cap_point(a, z0, -5)
        end_ = comb(start, 2.2+layer_*2.1, 8, sag=.10 if side < 0 else .05)
        lock(end_, width*rand(.85, 1.15), radial, n=9, shade=sh*rand(.84, 1.06), tile=layer_ if layer_ < 2 else 1, taper=.55, root=.55)
# Niskan alaraja: matalat suortuvat oikealta korvalta letin tyveen.
for i in range(16):
    f = i/15
    p0 = (-64+22*f, -26+52*f, 1550-14*f)
    lock(comb(p0, 2.5+rand(0, 2.5), 7, sag=.05), rand(14, 20), radial, n=8, shade=rand(.62, .95), tile=int(rng.integers(0, 2)), taper=.6)
# Ohimot: hiusraja otsasta korvan eteen ja siitä korvan yli taakse.
for s in (-1, 1):
    for j in range(13):
        f = j/12
        a = (.80+.42*f)
        p0 = cap_point(s*a, edge_height(a)+5, -4.5)
        x, y = 66+3*f, -78+22*f
        pts = [p0, on_skull(np.array([s*(62+2*f), -92+24*f, 1612-8*f]), 3), on_skull(np.array([s*x, y, 1588-3*f]), 3.6),
               np.array([s*(73+1.5*f), -48+8*f, 1573+2*f]), np.array([s*(74+f), -20+6*f, 1560])]
        lock(pts, rand(9, 14), (s, -.35, .1), n=8, shade=rand(.72, 1.02), tile=int(rng.integers(0, 3)), taper=.5, root=.6)


# ---------- Otsatukka ----------
def brow_skin(x, z, off):
    hit = SKIN.ray_cast(Vector((x, -300, z)), Vector((0, 1, 0)))[0]
    return np.array([x, hit.y-off, z])


for layer_, count in enumerate((22, 26, 18)):
    for i in range(count):
        f = (i+.5+rand(-.35, .35))/count*2-1
        x0 = 53*f
        a = float(np.arcsin(np.clip(x0/76, -1, 1)))
        ze = edge_height(a)
        length = (17+14*abs(f)**1.5+rand(-10, 11))*(.86 if layer_ == 2 else 1)
        if rand(0, 1) < .16:
            length *= 1.4
        drift = 7*f+rand(-5, 5)
        top_ = cap_point(a, ze+6, -4)
        pts = [top_]
        for t in (.3, .65, 1):
            z = ze+2-length*t
            x = float(np.clip(x0+drift*t*t, -61, 61))
            pts.append(brow_skin(x, z, 1.6+layer_*1.1+2.2*sin(pi*t)))
        lock(pts, rand(3.5, 8), (f*.6, -1, .1), n=5, density=1 if layer_ else 2, shade=rand(.78, 1.04), tile=(1, 2, 3)[layer_], taper=.35, root=.55)

# ---------- Irtosuortuvat (kulmakarvat on maalattu ihoon) ----------
fall = lambda p: {'head': 1-.55*smooth(1500, 1400, p[2]), 'neck': .55*smooth(1500, 1400, p[2])}
for i, (x, y, zend, out) in enumerate(((-72, -66, 1418, 14), (-74, -58, 1452, 22), (-73, -50, 1398, 9), (-75, -44, 1470, 26), (-70, -72, 1486, 8),
                                       (-74, -30, 1440, 17), (-73, -62, 1500, 20), (74, -58, 1500, 6), (73, -66, 1520, 5))):
    s = np.sign(x)
    pts = [(x*.92, y-14, 1606), (x, y, 1580)]
    for t in (.3, .6, .85, 1):
        z = 1580+(zend-1580)*t
        pts.append((x+s*(out*sin(pi*t*.75)+3*sin(7*t+i)), y+10*t+5*sin(5*t+i*1.7), z))
    lock(pts, rand(3, 4.6), (s, -.5, 0), n=11, density=1, shade=rand(.88, 1.05), tile=1, taper=.4, weight=fall, bend=0, root=.7)

# ---------- Letti ----------
PATH = [(36, 36, 1502), (52, 32, 1491), (67, 16, 1472), (78, -14, 1450), (85, -50, 1424), (87, -86, 1390), (86, -119, 1340),
        (84, -146, 1280), (82, -160, 1215), (81, -161, 1150), (80, -158, 1076)]


def braid_weight(p):
    z, y = p[2], p[1]
    h, c = smooth(1450, 1512, z), smooth(1470, 1405, z)
    sp = smooth(1215, 1105, z)
    n = max(0, 1-h-c)
    return {'head': h, 'neck': n, 'chest': c*(1-sp), 'spine': c*sp}


R, TG, LEN = curve(PATH, 200)


def clothes():
    """Viitan ja mekon pinta: letti lepää kankaan päällä. Aja hero_f_dress.py ensin."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/hero_f_dress.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    V, Fc = [], []
    for o in new:
        if o.name.split('.')[0] in ('hero_f_cape', 'hero_f_dress', 'hero_f_belt'):
            n = len(V)
            V += [v.co*1000 for v in o.data.vertices]
            Fc += [tuple(i+n for i in p.vertices) for p in o.data.polygons]
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    return BVHTree.FromPolygons(V, Fc)


CLOTH = clothes()
for it in range(40):
    for i in range(len(R)):
        if R[i, 2] > 1478:
            continue
        # Säde ulkoa hahmon akselia kohti: kankaan uloin pinta letin kohdalla.
        steep = smooth(1330, 1450, R[i, 2])
        d = np.array([.25*(1-steep)+.5*steep, -1*(1-steep)-.25*steep, .1+1.0*steep])
        d /= np.linalg.norm(d)
        hits = []
        for off in (-13, 0, 13):
            h = CLOTH.ray_cast(Vector(R[i]+d*200+np.array([off, 0, 0])), Vector(-d), 300)[0]
            if h:
                hits.append((np.array(h)-R[i]) @ d)
        need = max(hits, default=-99)+13.5
        if need > 0:
            R[i] += d*need
    R[1:-1] = (R[:-2]+2*R[1:-1]+R[2:])/4
S_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=1))]
LEN = S_[-1]
R = np.stack([np.interp(np.linspace(0, LEN, 200), S_, R[:, k]) for k in range(3)], -1)
TG = np.gradient(R, axis=0)
TG /= np.linalg.norm(TG, axis=1)[:, None]
print('NF letti', round(LEN), 'mm, päät', R[0].round(), R[-1].round(), 'edessä y', R[:, 1].min().round())
OUTW = np.array([np.array([.9, -.1, .5])*(1-t)+np.array([.12, -1, .1])*t for t in np.clip(np.linspace(-.15, 1.9, 200), 0, 1)])
SIDE = np.cross(TG, OUTW)
SIDE /= np.linalg.norm(SIDE, axis=1)[:, None]
OUTW = np.cross(SIDE, TG)
LOBE = 104.                                                      # yhden suortuvan täysi kierros
S = np.linspace(0, LEN, 200)


def at(s, arr):
    return np.stack([np.interp(s, S, arr[:, k]) for k in range(3)], -1)


def strand_point(s, k):
    ph = tau*s/LOBE+k*tau/3
    wd = 1-.30*smooth(0, LEN, s)
    wd *= .72+.28*smooth(0, 40, s)
    tight = 1-.55*smooth(LEN-22, LEN, s)
    x, d = 13.2*sin(ph)*wd*tight, 6.0*sin(2*ph)*wd*tight
    return at(s, R)+at(s, SIDE)*x+at(s, OUTW)*d, 12.6*wd*(1-.45*smooth(LEN-22, LEN, s)), 9.0*wd*(1-.4*smooth(LEN-22, LEN, s))


M = 84
for k in range(3):
    rows = []
    ss = np.linspace(0, LEN, M)
    P_ = np.array([strand_point(s, k)[0] for s in ss])
    T_ = np.gradient(P_, axis=0)
    T_ /= np.linalg.norm(T_, axis=1)[:, None]
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P_, axis=0), axis=1))]
    for j, s in enumerate(ss):
        _, ra, rb = strand_point(s, k)
        o = at(s, OUTW)
        sd = np.cross(T_[j], o)
        sd /= np.linalg.norm(sd)
        o = np.cross(sd, T_[j])
        row = []
        ph = tau*s/LOBE+k*tau/3
        for i in range(11):
            th = tau*i/10
            p = P_[j]+sd*ra*cos(th)+o*rb*sin(th)
            deep = sin(2*ph)*.5+.5*sin(th)
            row.append(HAIR.add(p, .60+.40*float(np.clip(.55+.6*deep, 0, 1)), (k*.31+i/10*.8, run[j]/70), braid_weight(p)))
        rows.append(row)
    HAIR.grid(rows, False, BRAID)
# Pujos ja tupsu.
end = R[-1]
dn = TG[-1]
rows = []
for j, (d, r) in enumerate(((-3, 7), (-3, 10.2), (0, 11.4), (3, 10.6), (5.5, 11.2), (9, 10.2), (9, 7))):
    rows.append([HAIR.add(end+dn*d+SIDE[-1]*r*cos(tau*i/12)+OUTW[-1]*r*.82*sin(tau*i/12), 1, (0, 0), braid_weight(end)) for i in range(12)])
HAIR.grid(rows, True, DARK)
for i in range(20):
    th = tau*i/10+.2*(i > 9)
    e = np.array([cos(th), sin(th)])
    o = SIDE[-1]*e[0]+OUTW[-1]*e[1]*.8
    ln = 66*rand(.75, 1.12)
    pts = [end+dn*6+o*5, end+dn*(8+ln*.35)+o*rand(9, 11), end+dn*(8+ln*.7)+o*rand(6, 9), end+dn*(8+ln)+o*rand(1, 5)]
    lock(pts, 11, tuple(o), n=5, density=2, shade=rand(.8, 1.04), tile=i % 3, taper=.3, weight=braid_weight, root=.6)
# Irtokuituja letin reunoilta.
for i in range(34):
    s0 = rand(5, LEN-70)
    sg = 1 if rng.random() < .5 else -1
    ln = rand(28, 60)
    pts = [at(s0+ln*t, R)+at(s0+ln*t, SIDE)*sg*(17+rand(2, 7)*sin(pi*t))*(1-.3*s0/LEN)+at(s0+ln*t, OUTW)*rand(-2, 8) for t in (0, .35, .7, 1)]
    lock(pts, rand(5, 8), tuple(at(s0, OUTW)), n=4, density=1, shade=rand(.85, 1.05), tile=3, taper=.4, weight=braid_weight, bend=0, root=.9)

hair = HAIR.object([locks_mat, braid_mat, dark_mat])
cap = CAP.object([felt_mat])

bpy.ops.object.select_all(action='DESELECT')
for o in (rig, face, hair, cap):
    o.select_set(True)
bpy.context.view_layer.objects.active = face
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/hero_f_face.blend'), compress=True)
out = ROOT/'assets/hero_f_face.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_animations=False)
face.data.calc_loop_triangles()
print('NF hero_f_face', len(face.data.loop_triangles), 'kolmiota, tiedosto', out.stat().st_size)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))
for key in ('hero_f_face', 'hero_f_hair', 'hero_f_cap'):
    ob = bpy.data.objects[key]
    assert ob.find_armature() and all(v.groups for v in ob.data.vertices), key

if 'preview' in ARGS:
    dress = ROOT/'assets/hero_f_dress.glb'
    if dress.exists():
        bpy.ops.import_scene.gltf(filepath=str(dress))
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 640, 800
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Sky')
    scene.world.color = (.20, .17, .15)
    target = Vector((0, -.045, 1.50))
    for xyz, power in (((-.7, -.9, .8), 22), ((.9, -.7, .3), 10), ((-.4, .7, .6), 16)):
        bpy.ops.object.light_add(type='AREA', location=target+Vector(xyz))
        lamp = bpy.context.object
        lamp.rotation_euler = (-Vector(xyz)).to_track_quat('-Z', 'Y').to_euler()
        lamp.data.energy, lamp.data.size = power, .7
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    folder = ROOT/'assets-src/cards/hero_f'
    folder.mkdir(parents=True, exist_ok=True)
    shots = dict(face=(0, 100, (0, -.045, 1.565)), portrait=(0, 60, tuple(target)), side=(1.5, 60, tuple(target)), angle=(-.7, 80, (0, -.045, 1.55)), back=(pi, 60, tuple(target)))
    only = [a[5:] for a in ARGS if a.startswith('shot=')]
    for name, (a, lens, tg) in shots.items():
        if only and name not in only:
            continue
        t = Vector(tg)
        cam.data.lens = lens
        cam.location = t+Vector((.95*sin(a), -.95*cos(a), .02))
        cam.rotation_euler = (t-cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(folder/('head_'+name+'.png'))
        bpy.ops.render.render(write_still=True)

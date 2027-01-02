"""Kalevalan keihässoturi: 1,76 m, sopusuhtainen ja hartiakas. Sama 23 luun luuranko kuin muilla, oma lepoasento.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/keihassoturi.py
Kuvat ja asennot: keihassoturi_preview.py. Keihäs: lehtikeihas.py. Tulos assets/keihassoturi.glb, solmut (char_keihas_ + nimi):
  base                          kasvot, kulmakarvat, housut, säärikääreet, kengät ja vyö (aina näkyvissä)
  hius_pitka | _sidottu | _lyhyt  täsmälleen yksi tukka; kuvun materiaali K_scalp erikseen kypärää varten
  parta                         lyhyt täysparta (ilman sitä leuassa on sänki)
  tunika                        villatunika kirjailluin reunoin
  pellava + panssari            TUNIKAN TILALLA: pellavapaita ja nahkapanssari. Pellavalla ei ole vartaloa panssarin alla.
  hanskat                       kyynärvarsisuoja ja kämmenselän läppä; käy hihan, käsien ja nyrkkien päälle
  saarisuojat                   rautaiset säärisuojat kääreiden päälle
  kasi_L/_R, nyrkki_L/_R        kummallekin puolelle joko avoin käsi tai nyrkki (varren säde enintään 13 mm)
  mount_ote_L/_R (käsiluu)      otekanava: paikallinen glTF +Y osoittaa peukalon puolelle eli keihään kärkeen
  mount_huotra, mount_kilpi_selka  kuten characters.glb:ssä
Värit vaihdetaan pelissä baseColorFactorilla (TINT): K_wool, K_linen, K_hair + K_scalp, K_armour. Tekstuurit ovat harmaita.
Asu kootaan Hero 2.0:n skripteistä (`variant`, kuten isanta.py) vakiomiehen mittoihin millimetreinä, etu -Y. Lopuksi
`reshape` muuttaa mittasuhteet luu kerrallaan (SCALE). hero_*.py-tiedostoja ei muuteta.
"""
from pathlib import Path
from math import sin, cos, pi, tau, exp, acos, radians
import json
import math
import struct
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
OUT = ROOT/'assets/keihassoturi.glb'
PRE = 'char_keihas_'
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))

# (pituus, poikittain) vakiomieheen (1,70 m) verrattuna.
SCALE = {'hips': (1.03, .97), 'spine': (1.05, .97), 'chest': (1.04, 1.035), 'neck': (1.05, 1.06), 'head': (1.0, .99),
         'upper_arm': (1.03, 1.0), 'forearm': (1.04, 1.03), 'hand': (1.02, 1.02), 'finger1': (1.02, 1.02),
         'finger2': (1.02, 1.02), 'finger3': (1.02, 1.02), 'thigh': (1.055, 1.0), 'shin': (1.06, 1.0), 'foot': (1.02, 1.02)}
# Oletusvärit (sRGB). Peli saa kertoimen suoraan materiaalista ja voi vaihtaa sen.
TINT = {'K_wool': (38, 50, 84), 'K_linen': (176, 158, 128), 'K_hair': (150, 112, 68), 'K_scalp': (150, 112, 68)}
GREY = 168                                                # harmaan kankaan ja tukan keskisävy
GRIP_P, GRIP_D = Vector((-383, -112, 795)), Vector((.31, -.95, -.06)).normalized()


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


def smooth(a, b, x):
    t = min(1, max(0, (x-a)/(b-a)))
    return t*t*(3-2*t)


import hero_surfaces as surf
field, clamp = surf.field, surf.clamp


def material(name, maps, metal=None):
    m = surf.material(name, maps)
    m.name = 'K_'+name
    m.use_backface_culling = False
    if metal is not None:
        m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = metal
    return m


# ---------- Kankaat ----------
def grey_cloth(maps, contrast=1.0):
    """Sama kudos harmaana: sävy tulee pelissä kertoimesta."""
    rgb, h, r = maps
    lum = rgb @ np.array([.3, .5, .2])
    return GREY + ((lum-lum.mean())*contrast)[..., None]*[1, 1, 1], h, r


def linen_maps():
    n = 512
    noise = field(n, np.random.default_rng(611))
    v, u = np.indices((n, n))/n
    warp = np.sin(tau*128*u+.3*noise(70, 9)) * (1+.25*noise(128, 6))
    weft = np.sin(tau*124*v+.3*noise(9, 70)) * (1+.25*noise(6, 124))
    slub = noise(240, 22)+noise(22, 240)
    grain = warp*weft
    tone = 10*grain + 6*slub + 6*noise(7) + 4*noise(23) + 4*noise(n)
    return GREY + tone[..., None]*[1, 1, 1], .2*grain+.09*slub, .9+.02*grain


wool_ns = variant('hero_wool.py', [
    ('rgb = [81, 43, 30]', 'rgb = [104, 42, 27]'),                            # punamulta, pellavakuvio keltaisena
    ('[133, 139, 102]', '[96, 96, 44]'), ('[77, 62, 42]', '[58, 52, 26]'),
])
M = {}


def make_materials():
    if M:
        return M['wool'], M['trim']
    M['wool'] = material('wool', grey_cloth(wool_ns['wool_maps'](), 1.5))
    M['trim'] = material('trim', wool_ns['trim_maps']())
    M['linen'] = material('linen', linen_maps())
    return M['wool'], M['trim']


fake = sys.modules['hero_wool'] = type(sys)('hero_wool')
fake.materials = make_materials

HEM = 548                                                 # helman alareuna (sankarilla 475)
ROWS = ("rows = [(492,-9),(476,-6),(475,-2),(478,0),(482,1),(484,3),(517,3),(519,1),(521,0),\n"
        "        *[(z,0) for z in range(540,941,35)],(956,0),(972,0),(980,0)]")
SLEEVE = "[60,65,68,70,76,80,73,55,35,2]"
CUFF = "rows = [(-187,40),(-209,51),(-208,58),(-203,59),(-197,58),(-195,60),(-166,62),(-164,60)]"


def cloth(first, hem, folds, sleeve, cuff):
    rows = (f"rows = [({hem+17},-9),({hem+1},-6),({hem},-2),({hem+3},0),({hem+7},1),({hem+9},3),({hem+42},3),({hem+44},1),({hem+46},0),\n"
            f"        *[(float(z),0) for z in np.linspace({hem+66},930,10)],(956,0),(972,0),(980,0)]")
    subs = [(ROWS, rows), ("trim = z==517", f"trim = z=={hem+42}"), (SLEEVE, sleeve), (CUFF, cuff),
            ("        fold = gathers*(19-13*t)", f"        calm = {folds}\n        fold = gathers*(19-13*t)*calm"),
            ("p = a+.023*sin(5*a+2*t)", "p = a+.35+.023*sin(5*a+2*t)"),
            ("p = a + .17*sin(z*.013+3*a)", "p = a + .8 + .17*sin(z*.013+3*a)")]
    # Syvä askel: helma seuraa reittä tiiviimmin ja lahje kapenee helman alla, muuten reisi puhkeaa etuhelmasta.
    subs += [("follow = .78*smooth(952,772,z)", "follow = .93*smooth(958,800,z)"), ("left = smooth(-105,105,x)", "left = smooth(-90,90,x)"),
             ("(500,84),(562,93),(735,75),(900,54)", "(500,84),(562,88),(735,58),(900,36)")]
    if not first:
        subs.append(("bpy.ops.wm.read_factory_settings(use_empty=True)\n", ""))
    return variant('hero_tunic.py', subs, until="# Sovita kilven kantohihna")


T = cloth(True, HEM, "1", "[46,53,61,66,70,73,68,53,34,2]",
          "rows = [(-187,34),(-209,40),(-208,46),(-203,47),(-197,46),(-195,48),(-166,49),(-164,47)]")
# Pellava: tasainen kangas panssarin helman alla, kapeammat hihat.
L = cloth(False, 590, "smooth(930,840,z)", "[43,47,54,59,65,70,66,52,34,2]",
          "rows = [(-187,33),(-207,38),(-206,42),(-203,43),(-197,42),(-195,42),(-166,43),(-164,43)]")
rig = T['rig']
parts = {}                                                # solmun nimi -> lista kappaleita


def skinned(part, name, verts, faces, weights, mats, slots=None, uv=None, loop_uv=None, colors=None, metres=False):
    mesh = bpy.data.meshes.new(name)
    k = 1 if metres else .001
    mesh.from_pydata([tuple(c*k for c in v) for v in verts], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        mesh.materials.append(m)
    layer = mesh.uv_layers.new(name='UVMap')
    at = 0
    for p in mesh.polygons:
        p.use_smooth = True
        p.material_index = slots[p.index] if slots else 0
        for i in p.loop_indices:
            layer.data[i].uv = loop_uv[at] if loop_uv else uv[mesh.loops[i].vertex_index] if uv else (0, 0)
            at += 1
    attr = mesh.color_attributes.new(name='COLOR_0', type='BYTE_COLOR', domain='POINT')
    attr.data.foreach_set('color', np.array([(*c[:3], 1) if isinstance(c, tuple) else (c, c, c, 1)
                          for c in (colors or [1]*len(verts))], dtype=np.float32).ravel())
    for b in rig.data.bones:
        obj.vertex_groups.new(name=b.name)
    for i, w in enumerate(weights):
        total = sum(w.values())
        for n, val in w.items():
            if val > 0:
                obj.vertex_groups[n].add([i], val/total, 'REPLACE')
    own(part, obj)
    return obj


def own(part, obj):
    obj.parent = rig
    if not any(m.type == 'ARMATURE' for m in obj.modifiers):
        obj.modifiers.new('Skin', 'ARMATURE').object = rig
    parts.setdefault(part, []).append(obj)


def thin(obj, ratio):
    """Karsii kolmioita: sankarin osat on tehty lähikuvaan, tätä hahmoa voi olla kentällä monta."""
    bpy.context.view_layer.objects.active = obj
    m = obj.modifiers.new('Thin', 'DECIMATE')
    m.ratio = ratio
    bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
    bpy.ops.object.modifier_apply(modifier=m.name)


def is_leg(ns, i):
    return i >= ns['chest_end'] and all(k.startswith(('thigh', 'shin')) for k in ns['weights'][i])


def piece(part, name, ns, pred, mats, shade=None):
    """Osa hero_tunic.py:n verkosta: pred(pintaindeksi, kärjet)."""
    new, verts, weights, colors, faces, slots, uvs = {}, [], [], [], [], [], []
    for fi, f in enumerate(ns['faces']):
        if not pred(f):
            continue
        for i in f:
            if i not in new:
                new[i] = len(verts)
                verts.append(ns['verts'][i])
                weights.append(ns['weights'][i])
                c = ns['colors'][i][:3]
                colors.append(tuple(shade(c)) if shade else tuple(c))
        faces.append(tuple(new[i] for i in f))
        slots.append(ns['slots'][fi])
        uvs.extend(ns['uv'][fi*4:fi*4+4])
    return skinned(part, name, verts, faces, weights, mats, [min(s, len(mats)-1) for s in slots], loop_uv=uvs, colors=colors, metres=True)


CH = T['chest_end']
SKIRT = next(i for i, w in enumerate(T['weights']) if 'spine' in w)   # ensimmäinen vartalon piste
plain = lambda c: [max(.45, .25+.8*(.3*c[0]+.5*c[1]+.2*c[2]))*k for k in (1, .99, .97)]
tunic = piece('tunika', 'tunika', T, lambda f: not is_leg(T, f[0]), [M['wool'], M['trim']])
neck_row = lambda ns, f: min(ns['verts'][i].z for i in f)
L_SKIRT = next(i for i, w in enumerate(L['weights']) if 'spine' in w)
pellava = piece('pellava', 'pellava', L, lambda f: not is_leg(L, f[0]) and (max(f) < L_SKIRT or min(f) >= L['chest_end'] or neck_row(L, f) > 1.383
                                    or (neck_row(L, f) > 1.20 and all(abs(L['verts'][i].x) > .10 for i in f))),
                [M['linen']], plain)

# ---------- Nauhat tunikaan: kaulus ja rintahalkio ----------
# Nauha käyttää tunikan omia pisteitä ja painoja, joten se ei irtoa kankaasta missään asennossa.
ring0 = [i for i in range(SKIRT, CH) if (i-SKIRT) % 96 == 0]
base_ring = SKIRT
chest_rows = [[base_ring+96*j+k for k in range(96)] for j in range((CH-base_ring)//96)]
tv, tw = T['verts'], T['weights']
tun_bvh = BVHTree.FromPolygons(tv, [f for f in T['faces'] if max(f) < CH])


def outwards(i, d):
    _, n, _, _ = tun_bvh.find_nearest(tv[i])
    c = Vector((0, 0, tv[i].z))
    if n.dot(tv[i]-c) < 0 and tv[i].z < 1.42:
        n = -n
    return tv[i]*1000 + Vector(n)*d


def ribbon(rows, cols, across, tile, d=2.2):
    """rows x cols tunikan pisteitä; across = kuvion poikkisuunta 'rows' tai 'cols'."""
    vs, ws, fs, uv = [], [], [], []
    for j, r in enumerate(rows):
        for k, c in enumerate(cols):
            i0 = chest_rows[r][int(math.floor(c)) % 96]
            i1 = chest_rows[r][(int(math.floor(c))+1) % 96]
            f = c-math.floor(c)
            edge = (k in (0, len(cols)-1)) if across == 'cols' else (j in (0, len(rows)-1))
            vs.append(outwards(i0, .3 if edge else d).lerp(outwards(i1, .3 if edge else d), f))
            ws.append({n: tw[i0].get(n, 0)*(1-f)+tw[i1].get(n, 0)*f for n in {*tw[i0], *tw[i1]}})
            a, b = k/(len(cols)-1), j/(len(rows)-1)
            uv.append((j*tile, a) if across == 'cols' else (k*tile, b))
            if j and k:
                q = len(vs)-1
                fs.append((q-len(cols)-1, q-len(cols), q, q-1))
    o = skinned('tunika', 'nauha', vs, fs, ws, [M['trim']], uv=uv)
    return o


zs = [tv[r[48]].z*1000 for r in chest_rows]
top = max(range(len(zs)), key=lambda j: zs[j])
slit_from = min(j for j in range(len(zs)) if zs[j] > 1262)
collar_rows = list(range(top-2, top+1))
slit = [j for j in range(slit_from, top-2)]
for lo, hi in ((45.6, 47.75), (48.25, 50.4)):
    ribbon(slit, list(np.linspace(lo, hi, 5)), 'cols', .33)
ribbon([slit_from-1, slit_from, slit_from+1], list(np.linspace(45.6, 50.4, 9)), 'rows', .12, 2.6)
ribbon(collar_rows, [48.3+k*(95.4/64) for k in range(65)], 'rows', .075)
# Halkio: tumma rako nauhojen välissä.
mid = [chest_rows[j][48] for j in slit]
vs, fs, ws = [], [], []
for j, i in enumerate(mid):
    for s in (-3.2, 3.2):
        vs.append(outwards(i, 1.2)+Vector((s, 0, 0)))
        ws.append(tw[i])
    if j:
        q = len(vs)-1
        fs.append((q-3, q-2, q, q-1))
skinned('tunika', 'halkio', vs, fs, ws, [M['wool']], colors=[.10]*len(vs))

# ---------- Nahkapanssari ----------
V_ROWS = [(1033, 184, 149, -24), (1060, 185, 149, -23), (1110, 189, 148, -20), (1170, 196, 150, -17), (1235, 212, 158, -12),
          (1290, 224, 155, -6), (1335, 226, 138, 1), (1372, 221, 118, 5), (1398, 204, 104, 7), (1416, 176, 95, 6),
          (1429, 146, 88, 3), (1436, 120, 82, 0)]
TABLE = [[r[i] for r in V_ROWS] for i in range(4)]
HOLE_A, HOLE_Z, HALF_A, HALF_Z = 1.50, 1327, .62, 92        # kädentie: kulma edestä, korkeus ja puoliakselit
GAP = .020
beltpoint = T['beltpoint']


def hem_z(a):
    a = abs(a)
    return 913 - 38*g(a-.27, .19) - 8*g(a-pi, .8) + 16*g(a-1.55, .45)


def armour(q, a, out=0):
    """Panssarin pinta: q < 0 helma (-1 alareuna), q >= 0 korkeus millimetreinä. a = kulma edestä."""
    if q < 0:
        t = -q
        bx, by = belt_xy(a)
        flare = .09+.17*max(0, -cos(a))**2
        z = 980-(980-hem_z(a))*t
        r = 1+out
        x = bx*(1+flare*t**.8) + sin(a)*(r+9*t)
        y = by*(1+flare*t**.8) - cos(a)*(r+9*t)
        return Vector((x, y, z))
    z = q
    bx, by = belt_xy(a)
    if z <= 1033:
        return Vector((bx+sin(a)*(1+out), by-cos(a)*(1+out), z))
    rx, ry, cy = (float(np.interp(z, TABLE[0], TABLE[i])) for i in (1, 2, 3))
    pec = 7*g(abs(a)-.52, .30)*g(z-1290, 42) - 4*g(a, .16)*g(z-1290, 60)       # rinta ja rintalastan vako
    blade = 5*g(abs(a)-2.55, .3)*g(z-1310, 50) - 5*g(abs(a)-pi, .2)*g(z-1250, 120)
    cloth_wave = (1.6*sin(3*a+z*.021)+1.2*sin(7*a-z*.03))*smooth(1040, 1090, z)
    r = pec+blade+cloth_wave+out
    lift = 16*max(0, -cos(a))*smooth(1372, 1436, z) - 30*max(0, cos(a))**3*smooth(1392, 1436, z)
    p = Vector(((rx+r)*sin(a), cy+.7*max(0, lift)-(ry+r)*cos(a), z+lift))
    k = smooth(1033, 1058, z)
    return Vector((bx+sin(a)*(1+out), by-cos(a)*(1+out), z)).lerp(p, k)


def belt_xy(a):
    k = ((a % tau)/tau*96) % 96
    i = int(k)
    p0, p1 = beltpoint(i), beltpoint((i+1) % 96)
    f = k-i
    return p0[0]*(1-f)+p1[0]*f, p0[1]*(1-f)+p1[1]*f


chest_faces = [f for f in T['faces'] if max(f) < CH and min(tv[i].z for i in f) > .99]
chest_bvh = BVHTree.FromPolygons(tv, chest_faces)


def armour_weights(p):
    if p.z < 1012:
        f = .93*smooth(958, 800, p.z)                     # samat painot kuin paidan helmalla alla
        left = smooth(-90, 90, p.x)
        return {'hips': 1-f, 'thigh_L': f*left, 'thigh_R': f*(1-left)}
    hit, _, idx, _ = chest_bvh.find_nearest(p*.001)
    out = {}
    for i in chest_faces[idx]:
        k = 1/(.001+(tv[i]-hit).length)
        for name, w in tw[i].items():
            out[name] = out.get(name, 0)+w*k
    total = sum(out.values())
    for name in [n for n in out if n.startswith('upper_arm_')]:   # jäykkä nahka seuraa rintakehää, käsi nousee kädentiestä
        spare = out[name]*.9
        out[name] -= spare
        out['chest'] = out.get('chest', 0)+spare
    return {n: w/total for n, w in out.items()}


SEAMS = [lambda z: .60+.16*smooth(1230, 1120, z)*smooth(1000, 1100, z)*-1+.25*smooth(1200, 1330, z), lambda z: 1.62, lambda z: 2.45-.2*smooth(1150, 1330, z)]


def armour_maps():
    """Koko panssarin kartta: u = kulma edestä selkään (molemmat puolet samat), v = korkeus 860–1450 mm."""
    n = 1024
    noise = field(n, np.random.default_rng(88))
    v, u = (np.indices((n, n), dtype=np.float32)+.5)/n
    a, z = u*pi, 860+590*v
    mott = noise(7)+.7*noise(17)+.5*noise(43)
    pebble, fine = noise(210), noise(n)
    crease = np.exp(-np.abs(noise(16, 34)+.2*noise(70))*7)
    scuff = clamp(noise(31, 80)+.5*noise(260)-1.2)
    ss = lambda lo, hi, x: (lambda t: t*t*(3-2*t))(np.clip((x-lo)/(hi-lo), 0, 1))
    lines = [.60-.16*ss(1230, 1120, z)*ss(1000, 1100, z)+.25*ss(1200, 1330, z), 1.62+0*z, 2.45-.2*ss(1150, 1330, z)]
    dark, warm = np.array([92, 62, 44.]), np.array([122, 76, 47.])
    side = ((a > lines[0]) & (a < lines[2])).astype(np.float32)
    rgb = dark+(warm-dark)*side[..., None]
    tone = 9*mott+6*pebble+6*fine-9*crease+22*scuff
    h = .15*pebble+.07*fine-.25*crease
    R = 200.
    for line in lines:                                     # saumat: painunut viiva ja tikit molemmin puolin
        d = (a-line)*R
        tone = tone-34*np.exp(-(d/1.3)**2)+13*np.exp(-((np.abs(d)-3)/1.6)**2)
        h = h-1.5*np.exp(-(d/1.2)**2)+.5*np.exp(-((np.abs(d)-3)/2)**2)
        st = np.exp(-((np.abs(d)-6.5)/.9)**2)*(np.abs((z/7.5) % 1-.5) < .31)
        tone, h = tone+58*st, h+.5*st
    for e in (GAP*R+9,):                                   # etureunan tikkaus
        st = np.exp(-((a*R-e)/.9)**2)*(np.abs((z/7.5) % 1-.5) < .31)
        tone, h = tone+55*st, h+.5*st
    tone = tone-26*np.exp(-((a*R)/7)**2)-16*ss(960, 880, z)+12*ss(1330, 1420, z)
    return rgb+tone[..., None]*[1, .86, .70], h, .60-.035*mott-.06*scuff+.05*crease


def strap_maps():
    rgb, h, r = surf.tile_maps('leather', seed=91)
    v = np.indices(h.shape)[0]/256
    edge = np.exp(-((np.abs(v-.5)-.46)*30)**2)
    return rgb*[.72, .74, .74]+(edge*16)[..., None], h, r


M['armour'] = material('armour', armour_maps())
M['strap'] = material('strap', strap_maps())
rgb, h, r = surf.tile_maps('iron', seed=329)
M['bronze'] = material('bronze', (rgb*[1.50, 1.18, .77], h, r*.89), .83)

COLS = 92
QS = [-1, -.94, -.8, -.6, -.4, -.2, 0]
levels = [q if q < 0 else 980 for q in QS] + [1006, 1033, 1042, 1055] + list(np.linspace(1071, 1390, 21)) + [1400, 1409, 1417, 1424, 1430, 1436]


def in_hole(a, z):
    return z > 1100 and ((abs(a)-HOLE_A)/HALF_A)**2+((z-HOLE_Z)/HALF_Z)**2 < 1


verts, uv, faces, weights, colors = [], [], [], [], []
grid = []
for q in levels:
    row = []
    for k in range(COLS+1):
        s = k/COLS
        a = GAP+(tau-2*GAP)*s
        a = a if a <= pi else a-tau
        p = armour(q, a)
        row.append(len(verts))
        verts.append(p)
        side = 1 if s <= .5 else -1
        uv.append((side*abs(a)/pi if s != .5 else 1, (p.z-860)/590))
        d_hole = math.sqrt(((abs(a)-HOLE_A)/HALF_A)**2+((p.z-HOLE_Z)/HALF_Z)**2)
        colors.append(max(.5, 1-.16*g(p.z-1040, 14)-.16*g(d_hole-1, .15)-.1*g(p.z-975, 14)))
        weights.append(armour_weights(p))
    if grid:
        for k in range(COLS):
            a = GAP+(tau-2*GAP)*(k+.5)/COLS
            a = a if a <= pi else a-tau
            if in_hole(a, (last+max(q, 0))/2 if q > 0 else 0):
                continue
            faces.append((grid[-1][k], grid[-1][k+1], row[k+1], row[k]))
    grid.append(row)
    last = q
loop_uv = []
for f in faces:
    sides = [uv[i] for i in f]
    neg = any(x < 0 for x, _ in sides)
    loop_uv += [(abs(x) if not neg else (x if x <= 0 else -x), y) for x, y in sides]
loop_uv = [(abs(x), y) for x, y in loop_uv]                # peilikuva: molemmilla kyljillä samat saumat
# Kädentien porrasreuna sileäksi: aukon reunapisteet ellipsille.
edge_count = {}
for f in faces:
    for i in range(4):
        e = tuple(sorted((f[i], f[(i+1) % 4])))
        edge_count[e] = edge_count.get(e, 0)+1
border = {i for e, c in edge_count.items() if c == 1 for i in e}
outer = {r[0] for r in grid} | {r[-1] for r in grid} | set(grid[0]) | set(grid[-1])
where = {r[k]: (levels[j], k) for j, r in enumerate(grid) for k in range(COLS+1)}
for i in border-outer:
    q, k = where[i]
    a = GAP+(tau-2*GAP)*k/COLS
    a = a if a <= pi else a-tau
    t = math.atan2((q-HOLE_Z)/HALF_Z, (abs(a)-HOLE_A)/HALF_A)
    verts[i] = armour(HOLE_Z+HALF_Z*sin(t), math.copysign(HOLE_A+HALF_A*cos(t), a))
    weights[i] = armour_weights(verts[i])
used = sorted({i for f in faces for i in f})
remap = {i: n for n, i in enumerate(used)}
skinned('panssari', 'nahka', [verts[i] for i in used], [tuple(remap[i] for i in f) for f in faces], [weights[i] for i in used],
        [M['armour']], loop_uv=loop_uv, colors=[colors[i] for i in used])


def tuck(obj, depth=4., reach=34.):
    """Painaa paidan pisteet panssarin sisäpuolelle. Kädentien läpi kulkeva hiha jää paikalleen."""
    vest = BVHTree.FromPolygons(verts, faces)
    for v in obj.data.vertices:
        p = v.co*1000
        hit, n, _, dist = vest.find_nearest(p, reach)
        if hit is None:
            continue
        o = Vector((hit.x, hit.y*1.2, 110 if hit.z > 1385 else 0))
        if n.dot(o) < 0:
            n = -n
        side = (p-hit).dot(n)
        flat = abs(side) > .8*dist or dist < 2              # muuten lähin kohta on reuna
        if flat and side > -depth:
            v.co = (hit-n*depth)*.001
    obj.data.update()


tuck(pellava)


def tube(points, outward, rad, closed=True, seg=5, flat=.75, mat='strap', shade=.9, part='panssari', weight=armour_weights, tile=60):
    """Nahkareunus tai punos käyrää pitkin."""
    pts = [Vector(p) for p in points]
    n = len(pts)
    vs, fs, ws, cs, tx, run = [], [], [], [], [], 0
    for j, p in enumerate(pts):
        q0, q1 = (pts[j-1], pts[(j+1) % n]) if closed else (pts[max(0, j-1)], pts[min(n-1, j+1)])
        ax = (q1-q0).normalized()
        o = outward(p)
        o = (o-ax*o.dot(ax)).normalized()
        sd = ax.cross(o)
        run += (p-pts[j-1]).length if j else 0
        for i in range(seg):
            t = tau*i/seg
            vs.append(p+o*(rad*flat*cos(t)+.5)+sd*(rad*sin(t)))
            cs.append(shade*(.75+.25*cos(t)))
            tx.append((run/tile, .1+.8*i/seg))
            ws.append(weight(p))
    for j in range(n if closed else n-1):
        for i in range(seg):
            a, b = j*seg+i, j*seg+(i+1) % seg
            fs.append((a, b, ((j+1) % n)*seg+(i+1) % seg, ((j+1) % n)*seg+i))
    return skinned(part, 'reuna', vs, fs, ws, [M[mat]], uv=tx, colors=cs)


def even(points, step, closed=True):
    pts = [Vector(p) for p in points]+([Vector(points[0])] if closed else [])
    out, left = [pts[0]], step
    for a, b in zip(pts, pts[1:]):
        d = (b-a).length
        while left < d:
            out.append(a.lerp(b, left/d))
            left += step
        left -= d
    return out if closed else out+[pts[-1]]


hull = ([verts[r[0]] for r in grid]+[verts[i] for i in grid[-1][1:]]+[verts[r[-1]] for r in reversed(grid[:-1])]
        +[verts[i] for i in reversed(grid[0][1:-1])])
tube(even(hull, 17), lambda p: Vector((p.x, p.y, 60*(p.z > 1400)-40*(p.z < 925))), 4.6)
for sign in (1, -1):
    ell = [armour(HOLE_Z+HALF_Z*sin(t), sign*(HOLE_A+HALF_A*cos(t))) for t in np.linspace(0, tau, 80)[:-1]]
    tube(even(ell, 16), lambda p: Vector((p.x, p.y, 40)), 5.2)
# Etuhalkion alla tumma nahkakaistale, ettei vartalon sisään näe.
vs, fs, ws = [], [], []
for j, q in enumerate([q for q in levels if q < 1424]):
    for a in (-.13, 0, .13):
        p = armour(q, a, -5)
        vs.append(p)
        ws.append(armour_weights(p))
    if j:
        for k in (0, 1):
            i = len(vs)-3+k
            fs.append((i-3, i-2, i+1, i))
skinned('panssari', 'suoja', vs, fs, ws, [M['strap']], uv=[(v.x/60, v.z/200) for v in vs], colors=[.42]*len(vs))


def frame_at(q, a):
    p = armour(q, a)
    u = (armour(q, a+.01)-armour(q, a-.01)).normalized()
    w = (armour(q+2, a)-armour(q-2, a)).normalized()
    n = u.cross(w).normalized()
    if n.dot(Vector((sin(a), -cos(a), .0))) < 0:
        n = -n
    return p, u, w, n


def slab(path, half, thick, part='panssari', mat='strap', weight=armour_weights, shade=1., tip=True):
    """Hihna: path = [(piste, leveyssuunta, normaali)]. Loppupää suipponee, jos tip."""
    vs, fs, ws, cs, tx, run = [], [], [], [], [], 0
    n = len(path)
    for j, (p, w, o) in enumerate(path):
        run += (p-path[j-1][0]).length if j else 0
        k = half*(1 if not tip else .35 if j in (0, n-1) else 1)
        for s, d, c in ((-1, 0, .5), (-.92, thick, .85), (.92, thick, 1), (1, 0, .5)):
            vs.append(p+w*(s*k)+o*d)
            ws.append(weight(p))
            cs.append(shade*c)
            tx.append((run/70, .5+.46*s))
        if j:
            q = len(vs)-4
            for i in range(3):
                fs.append((q+i-4, q+i-3, q+i+1, q+i))
    fs += [(0, 1, 2, 3), tuple(len(vs)-4+i for i in (3, 2, 1, 0))]
    return skinned(part, 'hihna', vs, fs, ws, [M[mat]], uv=tx, colors=cs)


def box_ring(p, u, w, n, hw, hh, bar, thick, part='panssari', weight=armour_weights, mat='bronze'):
    """Suorakulmainen solki: kehys u- ja w-suunnassa."""
    vs, fs = [], []
    for x, y, rx, ry in ((0, hh, hw+bar, bar), (0, -hh, hw+bar, bar), (hw, 0, bar, hh), (-hw, 0, bar, hh), (hw*.15, 0, hw*.95, bar*.55)):
        i = len(vs)
        for d in (0, thick):
            m = .8 if d else 1
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                vs.append(p+u*(x+a*rx*(m if rx < ry else 1))+w*(y+b*ry*(m if ry < rx else 1))+n*d)
        fs += [(i+4, i+5, i+6, i+7)]+[(i+k, i+(k+1) % 4, i+4+(k+1) % 4, i+4+k) for k in range(4)]
    o = skinned(part, 'solki', vs, fs, [weight(p)]*len(vs), [M[mat]], uv=[(v.x/60+v.y/60, v.z/60) for v in vs])
    o.data.polygons.foreach_set('use_smooth', [False]*len(fs))
    return o


def rivet(p, n, rad=4.5, part='panssari', weight=armour_weights, mat='bronze'):
    a = n.cross(Vector((0, .3, 1))).normalized()
    b = n.cross(a)
    vs, fs = [p+n*rad*.62], []
    for r, d in ((.72, .42), (1, 0)):
        for i in range(8):
            t = tau*i/8
            vs.append(p+(a*cos(t)+b*sin(t))*rad*r+n*rad*d)
    for i in range(8):
        k = (i+1) % 8
        fs += [(0, 1+i, 1+k), (1+i, 9+i, 9+k, 1+k)]
    return skinned(part, 'niitti', vs, fs, [weight(p)]*len(vs), [M[mat]], uv=[(v.x/60+v.y/60, v.z/60) for v in vs])


# Neljä solkea edessä ja kolme pientä kummallakin kyljellä.
for z in (1078, 1152, 1226, 1300):
    path = []
    for a in np.linspace(-.30, .34, 13):
        p, u, w, n = frame_at(z, a)
        path.append((p+n*(3.5+3*g(a, .1)), w, n))
    slab(path, 11.5, 3.2)
    p, u, w, n = frame_at(z, -.035)
    box_ring(p+n*9, u, w, n, 12, 15.5, 2.6, 4)
    p, u, w, n = frame_at(z, .085)                        # lenkki, joka pitää hihnan pään
    slab([(p+n*3+w*s, u, n) for s in (-14, 0, 14)], 4.5, 7, shade=.85, tip=False)
    for a in (-.255, .295):
        p, u, w, n = frame_at(z, a)
        rivet(p+n*6.5, n)
for s in (1, -1):
    for z in (1072, 1126, 1180):
        path = []
        for a in np.linspace(1.44, 1.80, 7):
            p, u, w, n = frame_at(z, s*a)
            path.append((p+n*2.5, w, n))
        slab(path, 8.5, 3)
        p, u, w, n = frame_at(z, s*1.62)
        box_ring(p+n*5, u, w, n, 8, 11, 2, 3.5)
# Olkavahvike: toinen nahkakerros ja niitattu hihna harjan yli.
surface = BVHTree.FromPolygons([v*.001 for v in verts], faces)


def over_shoulder(x, phi):
    o = Vector((x, 4, 1318))*.001
    d = Vector((0, -cos(phi), sin(phi)))
    hit, n, _, _ = surface.ray_cast(o, d)
    if hit is None:
        return None
    return hit*1000, (n if n.dot(d) > 0 else -n)


for s in (1, -1):
    vs, fs, ws, tx, cs = [], [], [], [], []
    PH = np.linspace(.12, pi-.12, 17)
    XS = (88, 100, 114, 128, 141, 153)
    ok = {}
    for j, phi in enumerate(PH):
        for k, x in enumerate(XS):
            e = k in (0, len(XS)-1) or j in (0, len(PH)-1)
            r = over_shoulder(s*x, phi)
            if r is None:
                continue
            p, n = r
            ok[j, k] = len(vs)
            vs.append(p+n*(.5 if e else 4))
            ws.append(armour_weights(p))
            tx.append((.05+.0009*(x-88), .25+.02*j))
            cs.append(.62 if e else .97)
    for j in range(1, len(PH)):
        for k in range(1, len(XS)):
            q = [(j-1, k-1), (j-1, k), (j, k), (j, k-1)]
            if all(i in ok for i in q):
                fs.append(tuple(ok[i] for i in (q if s > 0 else q[::-1])))
    skinned('panssari', 'olka', vs, fs, ws, [M['armour']], uv=tx, colors=cs)
    path = []
    for phi in np.linspace(.2, pi-.2, 17):
        r = over_shoulder(s*124, phi)
        if r:
            path.append((r[0]+r[1]*4, Vector((1, 0, 0)), r[1]))
    slab(path, 13, 3.2)
    for i in (1, 3, 5, -2, -4, -6):
        rivet(path[i][0]+path[i][2]*3, path[i][2], 4.8)

# ---------- Pää ----------


def young_face(a, x, z):
    """Lisäsyvyys: terävämmät poskipäät, kapeampi nenä, syvemmät silmät, leveä leuka. a = |x|."""
    d = -3.2*g(a-45, 13)*g(z-1513, 15) + 2.4*g(a-50, 13)*g(z-1546, 10)
    d += 3*g(a-26, 20)*g(z-1584+.05*a, 5) - 1.5*g(a-32, 14)*g(z-1577, 4)
    d += 2.5*g(a, 5.5)*g(z-1556, 16) - 3*g(a-15, 5)*g(z-1530, 7) + 1.5*g(a, 8)*g(z-1533, 7)
    d += 2.6*g(a-13, 9)*g(z-1463, 9) - 1.2*g(a, 4)*g(z-1463, 8)
    return d


F = variant('hero_face.py', [
    ("bpy.ops.wm.read_factory_settings(use_empty=True)\nbpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/characters.glb'))\n"
     "rig = bpy.data.objects['char_hero_base'].find_armature()\n"
     "for o in list(bpy.data.objects):\n    if o != rig:\n        bpy.data.objects.remove(o, do_unlink=True)\n"
     "bpy.ops.outliner.orphans_purge(do_recursive=True)\n", ""),
    ("    return d\n\ndef head_shape", "    return d + young_face(a,x,z)\n\ndef head_shape"),
    ("(1468,57,-145,-38),(1485,63,-143,-8),(1500,65,-146,10)", "(1468,59,-146,-38),(1485,65,-143,-8),(1500,67,-146,10)"),
    ("3.25*d*(1-.12*t)", "(2.9-.2*t)*d"),
], until="face = mesh_object()", extra={'rig': rig, 'young_face': young_face})
face = F['mesh_object']()
skin_ns = variant('hero_skin.py', [
    ("np.array([181, 133, 104], np.float32)", "np.array([186, 137, 109], np.float32)"),
    ("top = .75*ex/13 + 3.8*arc*(1-.12*ex/13)", "top = .75*ex/13 + arc*(3.4-.25*ex/13)"),
    ("pigment = [86, 100, 105]", "pigment = [84, 108, 124]"),
    (", .72, .38-.06*i)", ", .72, .24-.05*i)"),
    ("np.random.default_rng(907)", "np.random.default_rng(1207)"),
])
skin_mat, eye_mat = skin_ns['materials']()
skin_mat.name, eye_mat.name = 'K_skin', 'K_eyes'
eye_mat.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = .18
mesh = face.data
mesh.materials.append(skin_mat)
mesh.materials.append(eye_mat)
layer = mesh.uv_layers.new(name='UVMap')
for p, slot in zip(mesh.polygons, F['slots']):
    p.material_index, p.use_smooth = slot, True
    for i in p.loop_indices:
        vi = mesh.loops[i].vertex_index
        x, y, z = F['verts'][vi]
        layer.data[i].uv = ((x*1000+100)/200, (z*1000-1350)/350) if slot == 0 and vi in F['lens'] else F['uvs'][vi]
tone = np.asarray(F['colors'], dtype=np.float32)
for i, (x, y, z) in enumerate(F['verts']):
    x, y, z = x*1000, y*1000, z*1000
    if abs(x) > 77 or (abs(x) > 69 and -75 < y < -20 and 1505 < z < 1580):
        continue
    hairline = 1648 - 70*smooth(-118, -82, y) - 95*smooth(-40, 20, y)
    k = smooth(hairline-3, hairline+9, z)
    tone[i, :3] *= [1-k+k*c for c in (.28, .24, .21)]                          # hiuspohjan varjo tukan alla
attr = mesh.color_attributes.new(name='COLOR_0', type='BYTE_COLOR', domain='POINT')
attr.data.foreach_set('color', tone.ravel())
own('base', face)


def unit(az, el):
    return Vector((sin(az)*cos(el), -cos(az)*cos(el), sin(el)))


C = Vector((0, -39, 1566))


def is_skull(f, slot):
    """Pää ilman kaulaa (verkon 8 ensimmäistä 42 pisteen kehää), silmiä ja korvia."""
    m = sum((Vector(F['verts'][i]) for i in f), Vector())/len(f)
    return slot != 1 and min(f) >= 336 and not (abs(m.x) > .0775 and 1.50 < m.z < 1.585)


skull_faces = [f for f, k in zip(F['polygons'], F['slots']) if is_skull(f, k)]
assert len(skull_faces) > 400, 'kallon pinta puuttuu'
skull = BVHTree.FromPolygons([Vector(v)*1000 for v in F['verts']], skull_faces)


def shell(d, lift, ear=0):
    """Kallon pinta suunnassa d ja etäisyys siitä; ear = tukka kaartuu korvan yli."""
    hit = skull.ray_cast(C+d*220, -d, 220)[0]
    r = (hit-C).length if hit else 95
    az, el = math.atan2(abs(d.x), -d.y), math.asin(max(-1, min(1, d.z)))
    return C+d*(r+lift+ear*19*g(az-1.66, .42)*g(el+.16, .36))


def arc(p0, p1, lift, steps=8, start=-1.5, ear=0):
    w = acos(max(-.9999, min(.9999, p0.dot(p1))))
    return [shell((p0*sin((1-t)*w)+p1*sin(t*w))/sin(w), start+(lift+2.2*sin(pi*t)-start)*smooth(0, .22, t), ear) for t in np.linspace(0, 1, steps)]


def outward(p, t):
    return Vector((p.x, p.y+39, max(0, p.z-1530)*1.1)).normalized()


def hairline(az):
    """Hiusrajan korkeuskulma suunnassa az: otsa, ohimolahti, korvan etu- ja yläpuoli, niska."""
    a = abs(az)
    return radians(float(np.interp(a, [0, .35, .62, .95, 1.2, 1.5, 1.75, 2.1, 2.6, pi], [47, 47, 49, 34, 19, 17, 10, -14, -32, -36])))


def brows(env):
    lock, rand, skin = env['lock'], env['rand'], env['skin']
    for s in (-1, 1):
        for j in range(6):
            pts = []
            for x, z in [(8, 1577), (15, 1579), (26, 1583), (39, 1587), (50, 1585), (59, 1579)]:
                z += rand(-1.4, 1.4)+j*.8-3.6
                pts.append((s*x, skin(s*x, z)-1.4-j*.25, z))
            lock(pts, rand(5, 8), n=5, density=1, shade=rand(.34, .6), bend=.09, tile=2 if j % 2 else 1, taper=.34)


def long_hair(env):
    """Jakaus hieman sivussa, laineikas tukka korvien yli olkapäille."""
    lock, rand = env['lock'], env['rand']
    for layer, count in enumerate((27, 29, 21)):
        for side in (-1, 1):
            for i in range(count):
                u = min(1, max(0, (i+rand(-.3, .3)*(layer > 0))/(count-1)))
                along = radians(50+92*u)
                part = Vector((.10*(1-.6*u)-side*.035, -cos(along), sin(along))).normalized()
                az = side*(1.18+1.86*u**.85)
                lift = 2+4.5*layer+rand(-.6, 1.2)
                pts = arc(part, unit(az, radians(2-16*u)), lift, 9, lift*.55, 1)
                e = pts[-1]
                zend = 1392+20*g(u, .4)+rand(-20, 22)+12*layer
                flare, ph = rand(5, 14), rand(0, 1.6)+2.4*u+1.5*layer
                back = 1-smooth(0, .45, u)
                for t in (.2, .4, .6, .8, 1):
                    wave = (8+2*layer)*sin(6.2*t+ph)*smooth(0, .25, t)
                    pts.append(Vector((e.x*(1+.07*t)+side*flare*t*t+wave*.7*abs(cos(az)), e.y+28*back*t+20*t*t*(1-back)+wave*.7*abs(sin(az)), e.z+(zend-e.z)*t)))
                lock(pts, rand(31, 37) if not layer else rand(18, 27), outward, n=14, density=2 if not layer else 1,
                     shade=.55 if not layer else rand(.62, 1), long=True, cap=True, taper=.5, tile=[0, 1, 2][layer], bend=.05)
    for j in range(8):                                     # jakauksen peite
        al = radians(50+8*j)
        for sd in (-1, 1):
            p0 = Vector((.10*(1-.05*j)+sd*.02, -cos(al), sin(al))).normalized()
            lock(arc(p0, Vector((.1+sd*.62, -cos(al), sin(al))).normalized(), 7.5, 5, 4.5), 27, outward, n=4, density=1, cap=True, shade=rand(.7, .95), tile=0, taper=.7)
    for i in range(22):                                    # niskan tukikerros
        a = 1.9+(tau-3.8)*i/21
        x, y = sin(a), -cos(a)
        lock([(82*x, -37+98*y, 1556), (85*x, -38+99*y, 1500), (82*x, -34+97*y, 1448), (86*x, -26+99*y, 1404+rand(-12, 12))],
             30, (x, y, 0), n=6, density=1, long=True, shade=.5, taper=.6, tile=1)
    for s in (-1, 1):                                      # otsalle karkaavat suortuvat
        for j in range(7):
            az = .10+.10*j
            p = arc(Vector((.08, -cos(radians(56)), sin(radians(56)))).normalized(), unit(s*(az+.28), radians(27-2.5*j)), 5+.6*j, 6)
            lock(p, rand(12, 19), outward, n=7, density=1, cap=True, shade=rand(.7, 1), tile=2, taper=.3)


def tied_hair(env):
    """Taakse kammattu ja niskaan sidottu, muutama karannut suortuva kasvoilla (omistajan kuva 1)."""
    lock, rand = env['lock'], env['rand']
    knot = Vector((0, 63, 1524))
    for layer, count in enumerate((64, 62)):
        for i in range(count):
            s = 2*i/(count-1)-1+rand(-.01, .01)*layer
            s = max(-1, min(1, s))
            az = s*2.55
            p0, p1 = unit(az, hairline(az)+radians(2*layer)), unit(pi-.20*s, radians(-20))
            if abs(az) < 1.5:                              # edestä päälaen yli, ei sivuitse
                mid = unit(pi/2*math.copysign(1, s), radians(90-76*(abs(az)/1.5)**.9))
                pts = arc(p0, mid, 2+3.5*layer+rand(-.5, .8), 6)[:-1]+arc(mid, p1, 2+3.5*layer, 6, 2+3.5*layer)
            else:
                pts = arc(p0, p1, 2+3.5*layer+rand(-.5, .8), 7)
            pts.append(knot+Vector((7*s, 2, rand(-5, 5))))
            lock(pts, rand(29, 35) if not layer else rand(15, 22), outward, n=12, density=2 if not layer else 1,
                 shade=.55 if not layer else rand(.62, 1), cap=True, taper=.45, tile=[0, 1][layer], bend=.04)
    for j in range(3):                                     # nahkanauha
        ring = [knot+Vector((15*cos(t), 1+12*sin(t), -4*j+2*sin(t))) for t in np.linspace(0, tau, 10)]
        for a, b in zip(ring, ring[1:]):
            lock([a, b], 7, lambda p, t: Vector((p.x, p.y-64, 0)).normalized(), n=1, density=1, shade=.13, long=True, tile=0, taper=1)
    for i in range(15):
        a = tau*i/15
        x, y = cos(a), sin(a)
        ph = rand(0, 6)
        pts = [knot+Vector((x*9, y*7, 0)), knot+Vector((x*19, 10+y*13, -34)), knot+Vector((x*22+3*sin(ph), 13+y*13, -74)),
               knot+Vector((x*17+5*sin(ph+1), 12+y*10, -112)), knot+Vector((x*8+4*sin(ph+2), 12+y*6, -138+rand(-14, 14)))]
        lock(pts, rand(17, 25), (x, y, .1), n=8, density=1, shade=rand(.62, 1), long=True, taper=.35, tile=1 if i % 2 else 2)
    for s, n in ((-1, 3), (1, 5)):
        for j in range(n):
            x0 = s*(38+5*j)
            lock([(x0, -110+4*j, 1648-3*j), (s*(66+2*j), -112+5*j, 1612), (s*(80+2*j), -98+4*j, 1572), (s*(79-1.5*j), -93+2*j, 1532),
                  (s*(83+2*j), -90+2*j, 1486+rand(-12, 16))], rand(7, 12), (s, -.7, .1), n=9, density=1, cap=True,
                 shade=rand(.75, 1), tile=2, taper=.25)


def short_hair(env):
    """Lyhyt, päälaelta säteittäin kasvava tukka."""
    lock, rand = env['lock'], env['rand']
    crown = unit(pi, radians(72))
    ex = Vector((1, 0, 0))
    ey = crown.cross(ex).normalized()
    for layer in (0, 1):
        theta = .05
        while theta < 2.45:
            count = max(5, int(620*sin(theta)/(23 if not layer else 15)))
            for i in range(count):
                a = tau*(i+rand(-.25, .25)+.5*layer)/count
                def at(th, turn=0):
                    return (crown*cos(th)+(ex*cos(a+turn)+ey*sin(a+turn))*sin(th)).normalized()
                d = at(theta+.05)
                el, az = math.asin(d.z), math.atan2(d.x, -d.y)
                if el < hairline(az)+radians(1.5):
                    continue
                long = .34 if el > radians(30) else .24
                sw = rand(-.16, .2)
                pts = [shell(at(theta), -1.5), shell(at(theta+long*.45, sw*.4), 3+3.5*layer+rand(0, 2)),
                       shell(at(theta+long*rand(.85, 1.1), sw), 3.5+4.5*layer+rand(-1, 3.5))]
                lock(pts, rand(30, 36) if not layer else rand(13, 20), outward, n=3, density=1, cap=True,
                     shade=.5 if not layer else rand(.6, 1), tile=0 if not layer else 2, taper=.6, bend=.04)
            theta += .145 if not layer else .15
    for s in (-1, 1):                                      # pulisongit
        for j in range(9):
            lock([(s*74, -62-4*j, 1604+2*j), (s*77, -66-3*j, 1572), (s*75, -73-2*j, 1530-1.5*j+rand(-7, 7))], 15, (s, -.3, 0), n=4,
                 density=1, shade=rand(.5, .85), tile=2, taper=.5)


def beard(env):
    """Lyhyt täysparta: seuraa leukaa, pisimmillään noin 35 mm."""
    lock, rand, skin = env['lock'], env['rand'], env['skin']
    for s in (-1, 1):
        for layer in range(4):
            for i in range(15):
                f = max(0, (i+rand(-.4, .4))/14)
                x = 69*f
                z = 1488-8*sin(pi*f)+20*f**3+24*f**9+rand(-3, 4)
                length = 53+7*cos(f*pi)+rand(-5, 4)
                pts = []
                for t in (0, .3, .65, 1):
                    xx = x*(1-.16*t*t)+sin(7*t+i)*2.5
                    zz = z-length*t
                    yy = min(skin(s*xx, max(zz, 1468), -85), -145+60*f**2+11*t*t)+30*t**4-8*sin(pi*t)-layer*2.4
                    pts.append((s*xx, yy, zz))
                lock(pts, rand(14, 22), (s*f, -1, -.18), n=5, density=1, shade=rand(.55, .95) if layer else .42, tile=layer, taper=.6, bend=.06)
        for i in range(15):
            f = i/14
            x, z = s*(29+37*f), 1511+12*f+37*f**4+rand(-3, 7)
            pts = []
            for t in (0, .35, .7, 1):
                xx = x+s*(6*sin(t*pi)-6*t)
                zz = z-48*t
                pts.append((xx, min(skin(xx, zz, -76), -145+60*(abs(xx)/70)**2)-3-6*sin(pi*t), zz))
            lock(pts, rand(17, 24), (s*.9, -1, 0), n=4, density=1, shade=rand(.5, .85), tile=2, taper=.52)
        for j in range(14):                                # leuan alta nouseva tukikerros
            r = j/13
            xx, yy = 10+59*r, -136+62*r*r
            lock([(s*xx, yy, 1490+55*r**2), (s*xx, yy-3, 1469+45*r**2), (s*xx*.90, yy-5, 1447+37*r**2), (s*xx*.7, yy+22, 1427+34*r**2)],
                 25, (s, -.5, 0), n=4, shade=rand(.42, .7), tile=1)
        for j in range(18):                                # poskiparta
            r = j/17
            yy, xx = -125+56*r, 56+15*r
            lock([(s*xx, yy, 1510+57*r), (s*(xx+5), yy, 1503+45*r), (s*xx, yy, 1477+25*r), (s*xx*.72, yy-10, 1445+10*r)],
                 25, (s, -.2, 0), n=4, shade=rand(.5, .75), tile=2 if j % 2 else 1)
        for k in range(2):                                 # leukakulma korvan alle
            for j in range(9):
                r = j/8
                x, y, z = 66-6*k, -104+58*r, 1500-16*k+20*r
                lock([(s*x, y, z), (s*(x+4), y-2, z-17), (s*(x-3), y-4, z-34), (s*(x-17), y-4, z-48)], 23, (s, -.2, 0), n=4,
                     shade=rand(.5, .8), tile=2, taper=.55)
        for j in range(9):                                 # viikset
            k = j*.55
            lock([(-s*5, -151-k, 1512-k), (s*10, -154-k, 1511.5-k), (s*23, -149-k, 1506-k), (s*35, -142-k, 1495-k), (s*45, -137-k, 1487-k+rand(-5, 5))],
                 rand(13, 18), (s*.15, -1, 0), n=6, density=1, shade=rand(.55, .95), bend=.09, tile=2 if j else 1)
        for j in range(12):
            d = j*1.7
            lock([(s*(d-.9), -152+d*.16, 1519-d*.2), (s*(d+2), -161+d*.19, 1510-d*.15), (s*(d*1.45+5), -157+d*.32, 1501-d*.22)],
                 9, (0, -1, 0), n=3, shade=rand(.55, .9), tile=3, taper=.62)
        for j in range(12):
            d = j*2.3
            lock([(s*(42+d), -121+d*1.25, 1517+d*.86), (s*(47+d*.88), -134+d*1.54, 1496+d*.91), (s*(49+d*.65), -134+d*1.31, 1472+d*.68)],
                 14, (s, -1, 0), n=4, shade=rand(.55, .85), tile=2, taper=.65)


src = (HERE/'hero_hair.py').read_text(encoding='utf-8')
STYLE = src[src.index("    # Kupu säteittäin päälaelta."):src.index('    mesh = bpy.data.meshes.new("hero_hair")')]
holder = {}
hair_ns = variant('hero_hair.py', [
    (STYLE, '    holder["style"](locals())\n'),
    ("np.random.default_rng(1168)", "np.random.default_rng(3301)"),
    ("rgb = np.clip([133,90,54]*lum[...,None] + np.maximum(0,fine[...,None])*[0,6,9],0,255)", f"rgb = np.clip([{GREY}]*3*lum[...,None],0,255)"),
    ("    mat = hair_material()\n    mesh.materials.append(mat)\n    cap = mat.copy()\n    cap.name = \"Hero_scalp\"\n",
     "    mat, cap = holder['mats'] = holder.get('mats') or two(hair_material())\n    mesh.materials.append(mat)\n"),
], extra={'holder': holder, 'two': lambda m: (m, m.copy())})
hair_nodes = []
for name, style, part in (('kulmat', brows, 'base'), ('pitka', long_hair, 'hius_pitka'), ('sidottu', tied_hair, 'hius_sidottu'),
                          ('lyhyt', short_hair, 'hius_lyhyt'), ('parta', beard, 'parta')):
    holder['style'] = style
    o = hair_ns['build_hair'](rig, face)
    o.name = name
    o.data.uv_layers[0].name = 'UVMap'
    hair_nodes.append(o)
    own(part, o)
holder['mats'][0].name, holder['mats'][1].name = 'K_hair', 'K_scalp'

# ---------- Valmiit osat ----------


def bring(name, node, part, mat=None):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets'/name))
    new = set(bpy.data.objects)-before
    obj = next(o for o in new if o.name.split('.')[0] == node)
    world = obj.matrix_world.copy()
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
    if part:
        own(part, obj)
    return obj


def tint(obj, rgb):
    """Kerro verteksivärit pisteittäin; puuttuva väri luodaan."""
    me = obj.data
    old = np.ones((len(me.vertices), 4), np.float32)
    if len(me.color_attributes):
        a = me.color_attributes[0]
        buf = np.empty(len(a.data)*4, np.float32)
        a.data.foreach_get('color', buf)
        if a.domain == 'POINT':
            old = buf.reshape(-1, 4)
        else:
            loops = np.empty(len(me.loops), np.int32)
            me.loops.foreach_get('vertex_index', loops)
            old[loops] = buf.reshape(-1, 4)
    while len(me.color_attributes):
        me.color_attributes.remove(me.color_attributes[0])
    new = me.color_attributes.new(name='COLOR_0', type='BYTE_COLOR', domain='POINT')
    old[:, :3] *= rgb
    old[:, 3] = 1
    new.data.foreach_set('color', old.ravel())


def keep_faces(obj, pred):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not pred(f)], context='FACES')
    bm.to_mesh(obj.data)
    bm.free()


belt = bring('hero_belt.glb', 'hero_belt', 'base')
belt.data.transform(Matrix.Translation(rig.data.bones['hips'].head_local))
belt.vertex_groups.new(name='hips').add(range(len(belt.data.vertices)), 1, 'REPLACE')
tint(belt, (.9, .86, .84))
# Huotran ripustin pois: keihäsmiehellä ei ole miekkaa. Se on vyöstä erillisiä kappaleita vasemmalla kupeella.
bm = bmesh.new()
bm.from_mesh(belt.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
todo = set(bm.verts)
while todo:
    island, stack = set(), [todo.pop()]
    while stack:
        v = stack.pop()
        island.add(v)
        for e in v.link_edges:
            o = e.other_vert(v)
            if o in todo:
                todo.discard(o)
                stack.append(o)
    if min(v.co.x for v in island) > .165 and len(island) < 200:
        bmesh.ops.delete(bm, geom=list(island), context='VERTS')
bm.to_mesh(belt.data)
bm.free()
belt.data.materials[1].name = 'K_buckle'
belt.data.materials[0].name = 'K_belt'
wraps = bring('hero_wraps.glb', 'hero_wraps', 'base')
tint(wraps, (.86, .84, .82))
flax = wraps.data.materials[0]
flax.name = 'K_flax'
shoes = bring('shoes.glb', 'kengat_hero', 'base')
tint(shoes, (.95, .88, .84))
legs = piece('base', 'housut', T, lambda f: is_leg(T, f[0]), [flax], lambda c: (.66, .60, .52))

for source, node, kind in (('characters.glb', 'char_hero_base', 'kasi'), ('hero_grip_shield.glb', 'hero_grip_shield', 'nyrkki')):
    whole = bring(source, node, None)
    slot = [m.name.split('.')[0] for m in whole.data.materials].index('C_Skin')
    for side, sign in (('L', 1), ('R', -1)):
        o = whole.copy()
        o.data = whole.data.copy()
        bpy.context.collection.objects.link(o)
        keep_faces(o, lambda f: f.material_index == slot and f.calc_center_median().x*sign > .28 and f.calc_center_median().z < .935)
        skin = bpy.data.materials.get('K_hands') or whole.data.materials[slot].copy()
        skin.name = 'K_hands'
        o.data.materials.clear()
        o.data.materials.append(skin)
        for p in o.data.polygons:
            p.material_index = 0
        o.name = f'{kind}_{side}'
        tint(o, (.645, .49, .43))
        own(f'{kind}_{side}', o)
    bpy.data.objects.remove(whole, do_unlink=True)

exec(compile((HERE/'keihassoturi_varusteet.py').read_text(encoding='utf-8'), 'keihassoturi_varusteet.py', 'exec'), globals())

# ---------- Kevennys ----------
for o, k in ((face, .46), (tunic, .50), (pellava, .46), (shoes, .5), (belt, .7), (wraps, .7)):
    thin(o, k)
for side in 'LR':
    thin(parts[f'nyrkki_{side}'][0], .6)


# ---------- Mittasuhteet ----------
def reshape():
    key = lambda n: n.rsplit('_', 1)[0] if n.endswith(('_L', '_R')) else n
    X, ends = {}, {}
    for b in rig.data.bones:
        l, k = SCALE[key(b.name)]
        R = b.matrix_local.to_3x3()
        S = R @ Matrix.Diagonal((k, l, k)) @ R.transposed()
        h0 = b.head_local.copy()
        h1 = X[b.parent.name] @ h0 if b.parent else h0
        X[b.name] = Matrix.Translation(h1) @ S.to_4x4() @ Matrix.Translation(-h0)
        ends[b.name] = (h1, X[b.name] @ b.tail_local, b.matrix_local.to_3x3().col[2].copy())
    # Nosta hahmo maahan: kengän pohja nollaan kuten vakiomiehellä.
    lows = [(X['foot_L'] @ v.co).z for v in shoes.data.vertices if v.co.x > 0]
    up = Matrix.Translation((0, 0, min(v.co.z for v in shoes.data.vertices)-min(lows)))
    X = {n: up @ m for n, m in X.items()}
    done = set()
    for o in [o for group in parts.values() for o in group]:
        assert o.data not in done
        done.add(o.data)
        names = [q.name for q in o.vertex_groups]
        for v in o.data.vertices:
            total = sum(q.weight for q in v.groups)
            p = Vector()
            for q in v.groups:
                p += (X[names[q.group]] @ v.co)*(q.weight/total)
            v.co = p
        o.data.update()
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for b in rig.data.edit_bones:
        h, t, z = ends[b.name]
        b.use_connect = False
        b.head, b.tail = up @ h, up @ t
        b.align_roll(z)
    bpy.ops.object.mode_set(mode='OBJECT')
    return X


X = reshape()


def mount(name, bone, world):
    e = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(e)
    e.parent, e.parent_type, e.parent_bone = rig, 'BONE', bone
    bpy.context.view_layer.update()
    e.matrix_world = world
    return e


mounts = []
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/characters.glb'))
new = set(bpy.data.objects)-before
bpy.context.view_layer.update()
spots = {o.name.split('.')[0]: o.matrix_world.copy() for o in new if o.name.startswith('mount_')}
for o in new:
    bpy.data.objects.remove(o, do_unlink=True)
for o in list(bpy.data.objects):
    if o.name.startswith('mount_'):
        bpy.data.objects.remove(o, do_unlink=True)
for name, bone in (('mount_huotra', 'hips'), ('mount_kilpi_selka', 'chest')):
    m = spots[name]
    at = X[bone] @ m.translation
    m = m.copy()
    m.translation = at
    mounts.append(mount(name, bone, m))
for side, s in (('R', 1), ('L', -1)):
    T_hand = X['hand_'+side]
    p = T_hand @ (Vector((GRIP_P.x*s, GRIP_P.y, GRIP_P.z))*.001)
    d = (T_hand.to_3x3() @ Vector((GRIP_D.x*s, GRIP_D.y, GRIP_D.z))).normalized()
    mounts.append(mount('mount_ote_'+side, 'hand_'+side, Matrix.Translation(p) @ d.to_track_quat('Z', 'X').to_matrix().to_4x4()))
    print('OTE', side, 'peliin p', [round(c, 4) for c in (p.x, p.z, -p.y)], 'd', [round(c, 4) for c in (d.x, d.z, -d.y)])

# ---------- Yhdistä ja vie ----------
nodes = []
for part, group in parts.items():
    for o in group:
        me = o.data
        me.uv_layers[0].name = 'UVMap'
        while len(me.uv_layers) > 1:
            me.uv_layers.remove(me.uv_layers[-1])
        me.color_attributes[0].name = 'COLOR_0'
        me.color_attributes.active_color = me.color_attributes[0]
        me.color_attributes.render_color_index = 0
    bpy.ops.object.select_all(action='DESELECT')
    for o in group:
        o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]
    if len(group) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.material_slot_remove_unused()
    me = o.data
    furry = {i for i, m in enumerate(me.materials) if m.name.startswith(('K_hair', 'K_scalp'))}
    if furry:                                              # suortuvien normaalit osin ulos ja ylös: muuten sivut mustuvat
        normals = [Vector(n.vector) for n in me.corner_normals]
        for q in me.polygons:
            if q.material_index in furry:
                for i in q.loop_indices:
                    n = normals[i]
                    c = me.vertices[me.loops[i].vertex_index].co-Vector((0, -.03, 1.60))
                    if n.dot(c) < 0:
                        n = -n
                    normals[i] = (n+c.normalized()*.5+Vector((0, 0, .25))).normalized()
        me.normals_split_custom_set(normals)
    o.name = me.name = PRE+part
    nodes.append(o)
for o in list(bpy.data.objects):
    if o not in nodes and o not in mounts and o != rig:
        bpy.data.objects.remove(o, do_unlink=True)
rig.name = 'RIG'
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.object.select_all(action='SELECT')
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/keihassoturi.blend'), compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_animations=False,
                          export_image_format='WEBP', export_image_quality=86, export_vertex_color='ACTIVE', export_all_vertex_colors=True)


def dye():
    """Oletusvärit materiaalien kertoimiin (glTF: lineaarinen)."""
    lin = lambda c: ((c/255+.055)/1.055)**2.4 if c > 10 else c/255/12.92
    data = OUT.read_bytes()
    n = struct.unpack('<I', data[12:16])[0]
    doc, rest = json.loads(data[20:20+n]), data[20+n:]
    left = set(TINT)
    for m in doc['materials']:
        if m['name'] in TINT:
            m['pbrMetallicRoughness']['baseColorFactor'] = [round(lin(c)/lin(GREY), 4) for c in TINT[m['name']]]+[1]
            left.discard(m['name'])
    assert not left, left
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' '*(-len(text) % 4)
    OUT.write_bytes(struct.pack('<4sII', b'glTF', 2, 20+len(text)+len(rest))+struct.pack('<I4s', len(text), b'JSON')+text+rest)


dye()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(OUT))
count = {}
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith(PRE):
        assert len(o.find_armature().data.bones) == 23 and all(v.groups for v in o.data.vertices), o.name
        o.data.calc_loop_triangles()
        count[o.name[len(PRE):]] = len(o.data.loop_triangles)
        print('OSA', o.name, count[o.name[len(PRE):]], [m.name for m in o.data.materials])
body = count['base']+count['hius_pitka']+count['parta']+count['nyrkki_L']+count['nyrkki_R']
print('KEIHASSOTURI tunikassa', body+count['tunika'], 'panssarissa', body+count['pellava']+count['panssari']+count['hanskat']+count['saarisuojat'],
      'Mt', round(OUT.stat().st_size/1e6, 2), 'pituus', round(max((o.matrix_world @ v.co).z for o in bpy.data.objects if o.name == PRE+'base' for v in o.data.vertices), 3))

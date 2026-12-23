"""Louhen leikkeet ja noitarumpu (omistajan toive 2026-12-14: kävely, rumpu kädessä, rummun lyönti).

Ajetaan taustalla characters.blendin kopiolla (kokoelma LOUHI: char_louhi + RIG_F, 23 luuta sormineen):

    blender --background chars_kopio.blend --python louhi_clips.py
    ympäristömuuttujat: KALEVALA_ASSETS_OUT (vientikansio, oletus pääkansion assets),
                        KALEVALA_PREVIEW (kuvien kansio; ilman sitä kuvia ei tehdä),
                        LOUHI_ONLY=kuvat (vain asentokuvat, ei vientiä)

Lukee folk_clips.py:n asento- ja IK-työkalut (pose, ik, aim, ...) omaan nimiavaruuteensa ja louhi_drum.py:n rummun.
Rumpu on vasemman käden (`hand_L`) ja vasara oikean käden (`hand_R`) luun lapsi: ote kulkee nyrkin otekanavan läpi
(BLENDER_HANDOFF "Otekanavat", naisen kanava). Kädet ratkaistaan joka avainruudussa esineen halutusta asennosta
(rummun kahva, nahan normaali; vasaran pää ja varsi), joten rumpu ja vasara pysyvät otteessa.

Leikkeet (30 fps, juuri paikallaan, kasvot -Y):
  seisoo  6 s silmukka   rumpu edessä vasemmalla, nahka eteen ja hieman oikealle; vasaran pää lepää nahalla.
  kavely  silmukka       hidas liukumaton kävely WALK["nopeus"] m/s, rumpu kannettuna edessä.
  rumpu   1,3 s kerta    rummun nosto, vasaran veto ja lyönti (osuma STRIKE_AT s), paluu seisoo-ruutuun 0.
  laulu   4 s silmukka   suolaulu: rumpu koholla, pää taakse, vartalo huojuu; vasara lepää.
  osuma   0,5 s kerta    säpsähdys taaksepäin, paluu seisoo-ruutuun 0.
  levitys 2,8 s kerta    manan laulun alku: kädet levittyvät hitaasti sivuille, päättyy manaus-ruutuun 0.
  manaus  5 s silmukka   manan laulu: kädet levällään, pää takana, hidas huojunta.
"""
import bpy, math, os, sys
from mathutils import Vector as V, Matrix

_B = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Data\3D Kalevala\assets-src\blender"
OUT = os.environ.get("KALEVALA_ASSETS_OUT", r"C:\Data\3D Kalevala\assets")
PREVIEW = os.environ.get("KALEVALA_PREVIEW")
FPS = 30
TAU = 2 * math.pi
STRIKE_AT = 0.52            # rumpu-leikkeen osumahetki (s): peli lähettää säkeen tästä
WALK = {"nopeus": 0.55, "n": 36, "duty": 0.62}

FC = {"__name__": "folk_clips_lib"}
exec(open(os.path.join(_B, "folk_clips.py"), encoding="utf-8").read(), FC)
DR = {"__name__": "louhi_drum_lib"}
os.environ["LOUHI_DRUM_MAIN"] = "0"
exec(open(os.path.join(_B, "louhi_drum.py"), encoding="utf-8").read(), DR)

# Naisen nyrkin otekanava lepoasennossa (BLENDER_HANDOFF): piste ja suunta peukalon puolelle. Oikea = peilikuva.
GRIP = {"L": (V((0.385, -0.058, 0.769)), V((-0.283, -0.795, -0.537)).normalized()),
        "R": (V((-0.385, -0.058, 0.769)), V((0.283, -0.795, -0.537)).normalized())}


def frame(origin, y, z):
    """Matriisi, jonka paikallinen Y = y ja Z ≈ z (ortogonalisoitu), origo = origin."""
    y = V(y).normalized()
    z = (V(z) - y * V(z).dot(y)).normalized()
    x = y.cross(z)
    M = Matrix((x, y, z)).transposed().to_4x4()
    M.translation = V(origin)
    return M


class Louhi:
    def __init__(self):
        self.rig = bpy.data.objects["RIG_F"]
        self.ob = bpy.data.objects["char_louhi"]
        self.rig.data.pose_position = 'POSE'
        FC["reset"](self.rig)
        FC["measure"](self.rig)
        self.skirt = add_skirt_bones(self.rig)
        self.skirt_verts = reweight_skirt(self.ob)
        self.waist = free_waist(self.ob)
        shoe_points(self)
        FC["reset"](self.rig)
        self.drum, self.beater = DR["build_all"]()
        self.T = {}
        self.attach(self.drum, "L", face_palm=True)
        self.attach(self.beater, "R", face_palm=False)

    def attach(self, obj, s, face_palm):
        """Esine käden luun lapseksi niin, että sen paikallinen Y kulkee otekanavaa ja origo on kanavan pisteessä."""
        rig = self.rig
        p, d = GRIP[s]
        palm = FC["PALM"][s]
        M = frame(p, d, palm if face_palm else -palm)
        pb = rig.pose.bones["hand_" + s]
        self.T[s] = pb.matrix.inverted() @ M              # esine käden kehyksessä (armature-avaruus)
        obj.parent = rig
        obj.parent_type = 'BONE'
        obj.parent_bone = "hand_" + s
        obj.matrix_world = rig.matrix_world @ M
        for c in self.ob.users_collection:
            if obj.name not in c.objects:
                c.objects.link(obj)
        for c in list(obj.users_collection):
            if c not in self.ob.users_collection:
                c.objects.unlink(obj)

    def hold(self, s, M_obj, pole):
        """Käsivarsi niin, että käden esine on asennossa M_obj (armature-avaruus). pole = kyynärpään suunta."""
        rig = self.rig
        pbs = rig.pose.bones
        Mh = M_obj @ self.T[s].inverted()
        R, wrist = Mh.to_3x3().normalized(), Mh.translation
        hand = pbs["hand_" + s]
        for _ in range(3):
            d1, d2 = FC["ik"](rig, "upper_arm_" + s, "forearm_" + s, wrist, V(pole))
            FC["aim"](pbs["upper_arm_" + s], d1)
            fb = pbs["forearm_" + s]
            FC["aim"](fb, d2)
            rel = fb.bone.matrix_local.to_3x3().transposed() @ hand.bone.matrix_local.to_3x3()
            q = (R @ (fb.matrix.to_3x3() @ rel).transposed()).to_quaternion()
            tw = 2 * math.atan2(V((q.x, q.y, q.z)).dot(d2), q.w)
            tw = (tw + math.pi) % TAU - math.pi
            FC["aim"](fb, d2, tw * FC["TWIST_SHARE"])
            FC["turn"](hand, R)
        for i in range(3):
            pbs[f"finger{i + 1}_{s}"].rotation_quaternion = (1, 0, 0, 0)     # nyrkki (lepo)
        FC["upd"]()
        return (hand.matrix.translation - wrist).length

    def apply(self, P):
        """P = folk_clipsin vartaloasento + "drum": (kahva, normaali, kahvan suunta), "beater": (pää, varsi, lyöntipinta),
        "pole_L"/"pole_R" (kyynärpäät). Vartalon kehys: drum ja beater ovat rinnan mukana (delta(chest))."""
        Q = dict(P)
        Q.setdefault("arm_L", [(1.0, FC["hang"](0.0, "f"))])
        Q.setdefault("arm_R", [(1.0, FC["hang"](0.0, "f"))])
        FC["pose"](self.rig, Q)
        D = FC["delta"](self.rig, "chest")
        h, n, u = P["drum"]
        Md = frame(D @ V(h), D.to_3x3() @ V(u), D.to_3x3() @ V(n))
        err_l = self.hold("L", Md, P.get("pole_L", (1.0, 0.4, -0.5)))
        head, shaft, face = P["beater"]
        head_w = D @ V(head)
        shaft_w = (D.to_3x3() @ V(shaft)).normalized()
        Mb = frame(head_w - shaft_w * BEATER_HEAD, shaft_w, D.to_3x3() @ V(face))
        err_r = self.hold("R", Mb, P.get("pole_R", (-1.0, 0.4, -0.5)))
        pose_skirt(self.rig, self)
        return err_l, err_r


# ---------- helma ----------
# Helma ja esiliina painotetaan lantioon ja neljään helmaluuhun (ei reisiin ja sääriin): kangas pysyy kellona eikä
# halkea askeleessa lahkeiksi. Helmaluut kääntyvät ulospäin sen mukaan, kuinka paljon jalka työntää kangasta.
SKIRT_DIRS = {"skirt_F": V((0, -1, 0)), "skirt_B": V((0, 1, 0)), "skirt_L": V((1, 0, 0)), "skirt_R": V((-1, 0, 0))}
SKIRT_TOP, SKIRT_FULL = 0.97, 0.62      # painon siirtyminen helmaluihin alkaa vyöltä ja on täysi tästä alaspäin
SKIRT_MATS = ("C_Wool", "C_Jersey", "C_Trim_louhi", "C_Plain")
HIP_XY = V((0.0, 0.015, 0.0))


def add_skirt_bones(rig):
    if "skirt_F" in rig.data.bones:
        return list(SKIRT_DIRS)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = rig.data.edit_bones
    for name, d in SKIRT_DIRS.items():
        b = eb.new(name)
        b.head = HIP_XY + d * 0.06 + V((0, 0, 0.93))
        b.tail = HIP_XY + d * 0.27 + V((0, 0, 0.10))
        b.roll = 0.0
        b.parent = eb["hips"]
        b.use_deform = True
    bpy.ops.object.mode_set(mode='OBJECT')
    return list(SKIRT_DIRS)


def reweight_skirt(ob):
    """Helman verteksit (vyön alapuolella, kangasmateriaalit) lantioon ja helmaluihin kulman mukaan."""
    me = ob.data
    mat_of = {}
    for p in me.polygons:
        for v in p.vertices:
            mat_of[v] = me.materials[p.material_index].name
    names = {g.index: g.name for g in ob.vertex_groups}
    for n in SKIRT_DIRS:
        if n not in ob.vertex_groups:
            ob.vertex_groups.new(name=n)
    legs = ("thigh_L", "thigh_R", "shin_L", "shin_R", "foot_L", "foot_R")
    picked = []
    for v in me.vertices:
        if mat_of.get(v.index) not in SKIRT_MATS or v.co.z > SKIRT_TOP:
            continue
        gs = {names[g.group]: g.weight for g in v.groups}
        if not any(gs.get(n, 0) > 0 for n in legs):
            continue
        h = FC["ease"]((SKIRT_TOP - v.co.z) / (SKIRT_TOP - SKIRT_FULL))
        rel = V((v.co.x - HIP_XY.x, v.co.y - HIP_XY.y, 0.0))
        if rel.length < 1e-6:
            continue
        rel.normalize()
        ws = {n: max(0.0, rel.dot(d)) ** 1.5 for n, d in SKIRT_DIRS.items()}
        tot = sum(ws.values())
        for n in legs + ("hips",) + tuple(SKIRT_DIRS):
            if n in ob.vertex_groups:
                ob.vertex_groups[n].remove([v.index])
        ob.vertex_groups["hips"].add([v.index], 1.0 - h, 'REPLACE')
        for n, w in ws.items():
            if w > 0:
                ob.vertex_groups[n].add([v.index], h * w / tot, 'REPLACE')
        picked.append(v.index)
    return picked


def free_waist(ob):
    """Vyön ja puvun sivut irti käsivarresta: lepoasennossa käsi riippuu vyötärön vieressä, ja sen painot venyttivät vyön
    siiviksi, kun kädet levitetään. Kyynär- ja kämmenpainot pois kankaasta ja nahasta, olkavarsi pois kainalon alta."""
    me = ob.data
    mat_of = {}
    for p in me.polygons:
        for v in p.vertices:
            mat_of[v] = me.materials[p.material_index].name
    names = {g.index: g.name for g in ob.vertex_groups}
    n = 0
    for v in me.vertices:
        m = mat_of.get(v.index, "")
        if "Skin" in m or v.co.z > 1.22:
            continue
        gs = {names[g.group]: g.weight for g in v.groups}
        arm = [k for k in gs if k.startswith(("upper_arm", "forearm", "hand", "finger", "thumb"))]
        rest = {k: w for k, w in gs.items() if k not in arm and w > 0}
        if not arm or sum(gs[k] for k in arm) < 1e-4:
            continue
        for k in arm:
            ob.vertex_groups[k].remove([v.index])
        tot = sum(rest.values())
        if tot < 0.05:
            rest, tot = {"spine": 1.0} if v.co.z > 1.0 else {"hips": 1.0}, 1.0
        for k, w in rest.items():
            ob.vertex_groups[k].add([v.index], w / tot, 'REPLACE')
        n += 1
    return n


SKIRT_PIVOT = 0.93            # helmaluiden pää (kääntöpiste)
SKIRT_MARGIN = 0.05           # kankaan ja kengän väli


def shoe_points(L):
    """Kenkien ääripisteet (40/puoli) jalkaterän luun kehyksessä sekä helman lepoasun säde kuhunkin luun suuntaan."""
    ob, rig = L.ob, L.rig
    me = ob.data
    names = {g.index: g.name for g in ob.vertex_groups}
    L.shoe = {}
    for s in "LR":
        pts = [v.co.copy() for v in me.vertices if v.groups and names[max(v.groups, key=lambda e: e.weight).group] == "foot_" + s]
        pick = set()
        for d in list(SKIRT_DIRS.values()) + [V((0, 0, 1))]:
            pick.update(sorted(range(len(pts)), key=lambda i: -pts[i].dot(d))[:10])
        inv = rig.data.bones["foot_" + s].matrix_local.inverted()
        L.shoe[s] = [inv @ pts[i] for i in pick]
    skirt = [me.vertices[i].co for i in L.skirt_verts]
    hem_z = min(c.z for c in skirt)
    L.hem_r = {}
    for name, d in SKIRT_DIRS.items():
        low = [c for c in skirt if c.z < hem_z + 0.03 and V((c.x - HIP_XY.x, c.y - HIP_XY.y, 0)).normalized().dot(d) > 0.97]
        L.hem_r[name] = min((V((c.x - HIP_XY.x, c.y - HIP_XY.y, 0)).dot(d) for c in low), default=0.28)


def pose_skirt(rig, L):
    """Helmaluut ulospäin niin, että helma väistää kengän: kääntökulma kengän ääripisteen ja lepoasun helman säteen
    erotuksesta (pisteen korkeudella) sekä polven työnnöstä."""
    pbs, bones = rig.pose.bones, rig.data.bones
    FC["upd"]()
    hips_R = pbs["hips"].matrix.to_3x3() @ bones["hips"].matrix_local.to_3x3().inverted()
    hip = pbs["hips"].head
    inv = hips_R.inverted()
    pts, knees = [], []
    for s in "LR":
        M = pbs["foot_" + s].matrix
        pts += [inv @ (M @ p - V((hip.x, hip.y, 0.0))) for p in L.shoe[s]]
        knees.append(inv @ (pbs["shin_" + s].head - bones["shin_" + s].head_local))
    for name, d in SKIRT_DIRS.items():
        ang = 0.0
        for p in pts:
            drop = max(0.2, SKIRT_PIVOT - p.z)
            need = (p.dot(d) + SKIRT_MARGIN - L.hem_r[name] * (drop / (SKIRT_PIVOT - 0.05))) / drop
            ang = max(ang, math.asin(max(-1.0, min(1.0, need))))
        for kn in knees:
            ang = max(ang, kn.dot(d) * 1.6)
        ang = min(0.5, max(0.0, ang))
        pb = pbs[name]
        axis = (hips_R @ V((0, 0, 1))).cross(hips_R @ d).normalized()     # tail ulospäin d:n suuntaan
        FC["turn"](pb, Matrix.Rotation(-ang, 3, axis) @ pb.matrix.to_3x3())


BEATER_HEAD = 0.16 + 0.012      # vasaran otteesta pään keskelle (louhi_drum.build_beater)


def drum_axes(P):
    """Rummun nahan keskipiste ja sivuakseli (Louhen vasemmalle) rinnan kehyksessä."""
    h, n, u = (V(x) for x in P["drum"])
    n.normalize()
    u = (u - n * u.dot(n)).normalized()
    c = h + n * DR["HIDE_Z"]
    x = u.cross(n).normalized()
    return c, x, u, n


# ---------- asennot ----------
DRUM_REST = ((0.155, -0.30, 1.03), (-0.36, -0.93, 0.06), (0.04, 0.0, 1.0))


BEATER_HANG = ((-0.245, -0.07, 0.835), (0.12, -0.78, -0.6))     # riippuvan käden ote ja varren suunta


def beater_hang(swing=0.0):
    """Vasara riippuvassa oikeassa kädessä kyljellä, pää eteen-alas; swing heilauttaa kättä eteen (+) tai taakse."""
    g, d = BEATER_HANG
    grip = V(g) + V((0.0, -swing * 0.55, swing * swing * 0.25))
    shaft = (V(d) + V((0.0, -swing * 0.4, swing * 0.35))).normalized()
    head = grip + shaft * BEATER_HEAD
    return tuple(head), tuple(shaft), (-1.0, 0.0, 0.0)


def beater_on_drum(drum, side=0.05, lift=0.0, away=0.012, grip_out=0.13, grip_front=0.10):
    """Vasaran pää nahalla (side = matka keskeltä Louhen oikealle, lift ylös), varsi oikealta edestä."""
    c, x, u, n = drum_axes({"drum": drum})
    head = c - x * side + u * lift + n * away
    grip = head - x * grip_out + n * grip_front - u * 0.02
    shaft = (head - grip).normalized()
    return tuple(head), tuple(shaft), tuple(-n)


def lerp(a, b, k):
    if isinstance(a, (int, float)):
        return a + (b - a) * k
    return tuple(lerp(x, y, k) for x, y in zip(a, b))


def keyed(keys, t):
    """Avainasennot [(aika, arvo)], pehmeä siirtymä (smoothstep) peräkkäisten välillä."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, a), (t1, b) in zip(keys, keys[1:]):
        if t <= t1:
            return lerp(a, b, FC["ease"]((t - t0) / (t1 - t0)))
    return keys[-1][1]


def body(t, k=1.0):
    """Seisovan Louhen vartalo (folk_clips seisoo, rauhallisempi), t = vaihe 0..1."""
    w = math.sin(TAU * t)
    br = math.sin(TAU * 2 * t)
    return {"hips": (0.018 * w * k, 0.0, -0.012 - 0.004 * w * w), "hrot": (0.0, 0.02 * w * k, -0.03 * w * k),
            "spine": (0.01 + 0.004 * br, 0.0, 0.02 * w * k), "chest": (-0.01 * br, -0.015 * w * k, 0.012 * w * k),
            "neck": (0.0, 0.04 * math.sin(TAU * t + 1.2) * k, 0.0),
            "head": (-0.02 + 0.02 * math.sin(TAU * 2 * t + 0.5), 0.06 * math.sin(TAU * t + 1.0) * k, -0.015 * w * k),
            "foot_L": (0.0, 0.03, 0.0, 0.0), "foot_R": (0.0, -0.05, 0.0, 0.0)}


def seisoo(t):
    P = body(t)
    br = math.sin(TAU * 2 * t)
    h, n, u = DRUM_REST
    P["drum"] = ((h[0], h[1], h[2] + 0.006 * br), n, u)
    P["beater"] = beater_hang(0.02 * br)
    return P


def seisoo_sec(sec):
    return seisoo(sec / 6.0)


# ---------- kävely ----------
def foot_cycle(ph, duty):
    """(eteen -0,5..0,5, nosto 0..1, heilahduksen vaihe tai None) kuten travel_anim.foot_cycle / folkGait.footCycle."""
    ph %= 1.0
    if ph < duty:
        return 0.5 - ph / duty, 0.0, None
    u = (ph - duty) / (1 - duty)
    m = max(-1.0, -(1 - duty) / duty)
    al = (2 * u ** 3 - 3 * u ** 2 + 1) * -0.5 + (u ** 3 - 2 * u * u + u) * m + (-2 * u ** 3 + 3 * u * u) * 0.5 + (u ** 3 - u * u) * m
    return al, math.sin(math.pi * u ** 0.75), u


def foot_pitch(ph):
    """Jalkaterän kallistus (+ = kärki ylös): kantaisku, tuki, päkiältä ponnistus, heilahdus (travel_anim, loivempi)."""
    import numpy as np
    ks = [0.0, 0.07, 0.12, 0.40, 0.52, 0.60, 0.66, 0.76, 0.88, 0.96, 1.0]
    vs = [0.18, 0.04, 0.0, 0.0, -0.14, -0.34, -0.42, -0.28, 0.05, 0.16, 0.18]
    return float(np.interp(ph % 1.0, ks, vs))


def kavely(t):
    """Hidas kävely vaiheessa t (0 = vasen kantaisku). Juuri paikallaan: tukijalka liikkuu taaksepäin nopeudella WALK."""
    S = WALK
    ln = S["nopeus"] * S["n"] / FPS * S["duty"]
    bob = -0.010 * math.cos(2 * TAU * (t - 0.06))
    sway = 0.014 * math.sin(TAU * (t - 0.05))
    yaw = -0.05 * math.cos(TAU * t)
    roll = 0.022 * math.sin(TAU * (t - 0.08))
    P = {"hips": (sway, 0.0, -0.034 + bob), "hrot": (0.03, yaw, roll),
         "spine": (0.02, -yaw * 0.7, -roll * 0.6), "chest": (0.01 + 0.006 * math.cos(2 * TAU * t), -yaw * 1.0, -roll * 0.5),
         "neck": (-0.02, yaw * 0.3, 0.0), "head": (-0.03 - 0.008 * math.cos(2 * TAU * (t - 0.04)), yaw * 0.3, 0.0),
         "knee": 0.10}
    for s, ph in (("L", t), ("R", t + 0.5)):
        al, up, u = foot_cycle(ph, S["duty"])
        pit = foot_pitch(ph)
        lift = 0.055 * up + 0.05 * max(0.0, -pit) + 0.012 * max(0.0, pit)
        P["foot_" + s] = (0.012 * up - 0.01, al * ln, lift, pit)
    h, n, u = DRUM_REST
    lead = math.cos(TAU * (t - 0.02))
    P["drum"] = ((h[0], h[1] - 0.01, h[2] + 0.008 * math.cos(2 * TAU * t)), n, u)
    P["beater"] = beater_hang(0.10 * lead)
    return P


# ---------- rummun lyönti ----------
DRUM_UP = ((0.14, -0.33, 1.15), (-0.55, -0.80, 0.22), (0.10, 0.05, 1.0))


def rumpu(sec):
    """Lyönti 1,3 s: nosto 0–0,3, veto 0,18–0,36, lyönti 0,52 (STRIKE_AT), kimpoaminen, paluu 0,7–1,3."""
    rest = seisoo_sec(sec)
    drum = keyed([(0.0, DRUM_REST), (0.30, DRUM_UP), (0.72, DRUM_UP), (1.25, DRUM_REST)], sec)
    hit = beater_on_drum(DRUM_UP, side=0.03, lift=0.02)
    c, x, u, n = drum_axes({"drum": DRUM_UP})
    wind_head = c - x * 0.30 + n * 0.30 + u * 0.24
    wind_shaft = (x * 0.2 + n * 0.25 + u * 1.0).normalized()
    wind = (tuple(wind_head), tuple(wind_shaft), tuple(-n))
    reb_head = V(hit[0]) + n * 0.07 - x * 0.02
    rebound = (tuple(reb_head), hit[1], hit[2])
    hang = beater_hang(0.0)
    beat = keyed([(0.0, hang), (0.14, hang), (0.36, wind), (STRIKE_AT, hit), (0.62, rebound), (0.8, rebound), (1.28, hang)], sec)
    P = dict(rest)
    lean = keyed([(0.0, 0.0), (0.3, 1.0), (0.5, 1.0), (0.56, 1.2), (0.75, 1.0), (1.25, 0.0)], sec)
    P["chest"] = (rest["chest"][0] + 0.06 * lean, rest["chest"][1] - 0.10 * lean, rest["chest"][2])
    P["spine"] = (rest["spine"][0] + 0.03 * lean, rest["spine"][1] - 0.06 * lean, rest["spine"][2])
    P["head"] = (rest["head"][0] - 0.16 * lean, rest["head"][1] + 0.10 * lean, rest["head"][2])
    P["drum"] = drum
    P["beater"] = beat
    P["pole_R"] = (-1.0, 0.6, -0.2)
    return P


# ---------- suolaulu ----------
DRUM_HIGH = ((0.12, -0.28, 1.34), (-0.25, -0.78, 0.58), (0.1, 0.35, 1.0))


def laulu(t):
    """Suolaulu (silmukka 4 s): rumpu koholla kasvojen edessä, pää taakse, hidas huojunta; vasara lepää nahalla."""
    w = math.sin(TAU * t)
    br = math.sin(TAU * 2 * t)
    P = body(t, 0.6)
    P["hrot"] = (0.0, 0.03 * w, 0.05 * w)
    P["spine"] = (-0.04, 0.0, -0.04 * w)
    P["chest"] = (-0.06 + 0.015 * br, -0.04, -0.03 * w)
    P["neck"] = (-0.06, 0.0, 0.0)
    P["head"] = (-0.22 + 0.04 * br, 0.05 * w, 0.03 * w)
    h, n, u = DRUM_HIGH
    P["drum"] = ((h[0] + 0.015 * w, h[1], h[2] + 0.02 * br), n, u)
    P["beater"] = beater_on_drum(P["drum"], side=0.16, lift=-0.06, away=0.03, grip_out=0.10, grip_front=0.06)
    P["pole_L"] = (1.0, 0.3, -0.2)
    P["pole_R"] = (-1.0, 0.3, -0.4)
    return P


# ---------- manan laulu ----------
DRUM_WIDE = ((0.60, -0.12, 1.44), (0.05, -0.98, 0.18), (0.22, 0.10, 1.0))
BEATER_WIDE = ((-0.60, -0.12, 1.44), (-0.42, -0.22, 0.88))      # otteen paikka ja varren suunta
LEVITYS = 2.8


def beater_at(grip, shaft, face=(0.0, -1.0, 0.0)):
    shaft = V(shaft).normalized()
    return tuple(V(grip) + shaft * BEATER_HEAD), tuple(shaft), face


def manaus(t):
    """Manan laulu (silmukka 5 s): kädet levällään, rinta auki ja pää takana; kädet nousevat ja laskevat hitaasti."""
    w = math.sin(TAU * t)
    br = math.sin(TAU * 2 * t)
    P = body(t, 0.7)
    P["hrot"] = (0.0, 0.03 * w, 0.03 * w)
    P["spine"] = (-0.05, 0.0, -0.02 * w)
    P["chest"] = (-0.09 + 0.012 * br, 0.0, -0.02 * w)
    P["neck"] = (-0.05, 0.0, 0.0)
    P["head"] = (-0.16 + 0.05 * br, 0.05 * w, 0.02 * w)
    h, n, u = DRUM_WIDE
    P["drum"] = ((h[0], h[1], h[2] + 0.025 * w), n, u)
    g, d = BEATER_WIDE
    P["beater"] = beater_at((g[0], g[1], g[2] - 0.025 * w), d)
    P["pole_L"] = (0.5, 0.5, -1.0)
    P["pole_R"] = (-0.5, 0.5, -1.0)
    return P


def levitys(sec):
    """Kädet lepoasennosta edestä kaartaen levälleen; vartalo oikenee ja pää nousee samalla."""
    a, b = seisoo_sec(sec), manaus(0.0)
    k = FC["ease"](min(1.0, sec / LEVITYS))
    P = {key: lerp(a[key], b[key], k) for key in a if key in b and key not in ("drum", "beater")}
    P["drum"] = keyed([(0.0, DRUM_REST), (1.3, ((0.40, -0.33, 1.20), (-0.16, -0.97, 0.12), (0.12, 0.05, 1.0))),
                       (LEVITYS, DRUM_WIDE)], sec)
    grip, d = keyed([(0.0, BEATER_HANG), (1.3, ((-0.42, -0.30, 1.14), (-0.10, -0.70, 0.45))), (LEVITYS, BEATER_WIDE)], sec)
    face = lerp(beater_hang(0.0)[2], (0.0, -1.0, 0.0), k)
    P["beater"] = beater_at(grip, d, face)
    P["pole_L"] = lerp((1.0, 0.4, -0.5), (0.5, 0.5, -1.0), k)
    P["pole_R"] = lerp((-1.0, 0.4, -0.5), (-0.5, 0.5, -1.0), k)
    return P


# ---------- säpsähdys ----------
def osuma(sec):
    rest = seisoo_sec(sec)
    k = keyed([(0.0, 0.0), (0.08, 1.0), (0.18, 1.0), (0.5, 0.0)], sec)
    P = dict(rest)
    P["hips"] = (rest["hips"][0], rest["hips"][1] - 0.03 * k, rest["hips"][2] - 0.01 * k)
    P["spine"] = (rest["spine"][0] - 0.10 * k, rest["spine"][1], rest["spine"][2] + 0.05 * k)
    P["chest"] = (rest["chest"][0] - 0.12 * k, rest["chest"][1] + 0.08 * k, rest["chest"][2])
    P["head"] = (rest["head"][0] - 0.10 * k, rest["head"][1] - 0.15 * k, rest["head"][2] + 0.08 * k)
    h, n, u = DRUM_REST
    P["drum"] = ((h[0] + 0.02 * k, h[1] + 0.06 * k, h[2] + 0.04 * k), n, u)
    P["beater"] = beater_hang(-0.25 * k)
    return P


CLIPS = [   # nimi, asento(t), kesto s, silmukka, avainväli ruutuina; silmukoiden t on vaihe 0..1, kertaliikkeiden sekunnit
    ("seisoo", seisoo, 6.0, True, 3),
    ("kavely", kavely, WALK["n"] / FPS, True, 1),
    ("rumpu", rumpu, 1.3, False, 1),
    ("laulu", laulu, 4.0, True, 2),
    ("osuma", osuma, 0.5, False, 1),
    ("levitys", levitys, LEVITYS, False, 2),
    ("manaus", manaus, 5.0, True, 3),
]


# ---------- esikatselu ----------
def render_setup():
    sc = bpy.context.scene
    keep = {"char_louhi", "noitarumpu", "rumpuvasara"}
    for o in sc.objects:
        o.hide_render = o.name not in keep and o.type != 'LIGHT'
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 560, 800
    w = bpy.data.worlds.new("Wprev")
    sc.world = w
    w.use_nodes = True
    w.color = (0.5, 0.54, 0.6)
    bg = w.node_tree.nodes.get("Background") or w.node_tree.nodes.new("ShaderNodeBackground")
    bg.inputs[0].default_value = (0.5, 0.54, 0.6, 1)
    wo = w.node_tree.nodes.get("World Output") or w.node_tree.nodes.new("ShaderNodeOutputWorld")
    w.node_tree.links.new(bg.outputs[0], wo.inputs[0])
    sun = bpy.data.objects.new("PrevSun", bpy.data.lights.new("PrevSun", 'SUN'))
    sc.collection.objects.link(sun)
    sun.data.energy = 4.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    bpy.ops.mesh.primitive_plane_add(size=5)
    bpy.context.active_object.name = "PrevGround"
    cam = bpy.data.objects.new("PrevCam", bpy.data.cameras.new("PrevCam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 50


def shot(path, loc, at=(0, 0, 0.95), lens=50):
    sc = bpy.context.scene
    cam = sc.camera
    cam.data.lens = lens
    cam.location = V(loc)
    cam.rotation_euler = (V(at) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def sheet(path, views, at=(0, 0, 0.95), lens=50):
    """Useampi kuva vierekkäin yhdeksi tiedostoksi."""
    import numpy as np
    tiles = []
    for i, loc in enumerate(views):
        p = shot(path + ".%d.png" % i, loc, at, lens)
        img = bpy.data.images.load(p)
        w, h = img.size
        tiles.append(np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4))
        bpy.data.images.remove(img)
        os.remove(p)
    out = np.concatenate(tiles, axis=1)
    h, w = out.shape[:2]
    img = bpy.data.images.new("_sheet", w, h)
    img.pixels.foreach_set(out.ravel())
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)
    return path


VIEWS4 = ((0, -3.6, 1.15), (3.6, 0, 1.15), (0, 3.6, 1.15), (-2.6, -2.6, 1.3))


def pose_sheet(L, path, poses, view, at=(0, -0.1, 0.95), lens=50):
    """Jokainen asento omaksi kuvakseen samasta suunnasta, kuvat vierekkäin."""
    import numpy as np
    tiles, errs = [], []
    for i, P in enumerate(poses):
        errs.append(tuple(round(e, 4) for e in L.apply(P)))
        p = shot(path + ".%d.png" % i, view, at, lens)
        img = bpy.data.images.load(p)
        w, h = img.size
        tiles.append(np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4))
        bpy.data.images.remove(img)
        os.remove(p)
    out = np.concatenate(tiles, axis=1)
    h, w = out.shape[:2]
    img = bpy.data.images.new("_sheet", w, h)
    img.pixels.foreach_set(out.ravel())
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)
    return errs


def previews(L):
    d = PREVIEW
    render_setup()
    bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = 420, 640
    rep = {}
    rep["seisoo"] = pose_sheet(L, os.path.join(d, "l_seisoo.png"), [seisoo(0.0)] * 4, None) if False else None
    rep["kavely"] = pose_sheet(L, os.path.join(d, "l_kavely.png"), [kavely(k / 6) for k in range(6)], (3.4, -0.6, 1.0))
    rep["kavely_taka"] = pose_sheet(L, os.path.join(d, "l_kavely_taka.png"), [kavely(k / 6) for k in range(6)], (2.2, 2.8, 1.0))
    rep["jalat"] = pose_sheet(L, os.path.join(d, "l_jalat.png"), [kavely(0.0), kavely(0.08), kavely(0.5)], (1.2, -1.3, 0.25), at=(0.0, -0.15, 0.2))
    rep["kavely_etu"] = pose_sheet(L, os.path.join(d, "l_kavely_etu.png"), [kavely(k / 6) for k in range(6)], (-1.0, -3.4, 0.7))
    rep["rumpu"] = pose_sheet(L, os.path.join(d, "l_rumpu.png"), [rumpu(x) for x in (0.0, 0.3, 0.38, 0.52, 0.62, 0.9)], (-1.6, -2.8, 1.25))
    rep["laulu_osuma"] = pose_sheet(L, os.path.join(d, "l_laulu.png"), [laulu(0.0), laulu(0.25), laulu(0.5), osuma(0.12)], (-1.6, -2.8, 1.25))
    rep["manaus"] = pose_sheet(L, os.path.join(d, "l_manaus.png"), [levitys(x) for x in (0.0, 0.7, 1.4, 2.1, 2.8)] + [manaus(0.25)], (-1.0, -3.6, 1.25))
    return rep


# ---------- leivonta, mittaukset ja vienti ----------
def bake(L, name, spec, seconds, loop, step):
    rig = L.rig
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data_create().action = act
    n = int(round(seconds * FPS))
    frames = list(range(0, n + 1, step))
    if frames[-1] != n:
        frames.append(n)
    prev, worst = {}, 0.0
    for fr in frames:
        P = spec((fr % n) / n) if loop else spec(fr / FPS)
        worst = max(worst, *L.apply(P))
        for pb in rig.pose.bones:
            q = pb.rotation_quaternion.copy()
            if pb.name in prev and prev[pb.name].dot(q) < 0:
                q.negate()
                pb.rotation_quaternion = q
            prev[pb.name] = q
            pb.keyframe_insert("rotation_quaternion", frame=fr)
        rig.pose.bones["hips"].keyframe_insert("location", frame=fr)
    rig.animation_data.action = None
    return act, worst


def object_points(obj):
    return [obj.matrix_world @ v.co for v in obj.data.vertices]


def check_feet(L, act, step=1):
    """Kengän verteksit, jotka puskevat helman läpi: vaakasäde kengästä ulospäin ei osu helmaan, vaikka piste on
    helman alareunan yläpuolella siinä suunnassa (helman alla näkyvä jalkaterä on sallittu). (ruutu, määrä, korkeus)"""
    from mathutils.bvhtree import BVHTree
    rig, ob = L.rig, L.ob
    me = ob.data
    skirt = set(L.skirt_verts)
    names = {g.index: g.name for g in ob.vertex_groups}
    mat_of = {}
    for p in me.polygons:
        for v in p.vertices:
            mat_of[v] = me.materials[p.material_index].name
    shoes = [v.index for v in me.vertices if mat_of.get(v.index) == "C_Leather" and v.groups
             and names[max(v.groups, key=lambda e: e.weight).group] in ("foot_L", "foot_R", "shin_L", "shin_R")]
    sfaces = [tuple(p.vertices) for p in me.polygons if all(i in skirt for i in p.vertices)]
    rig.animation_data_create().action = act
    n = int(act.frame_range[1])
    worst = (0, 0, 0.0)
    bins = 48
    for fr in range(0, n + 1, step):
        bpy.context.scene.frame_set(fr)
        FC["upd"]()
        vs = FC["skinned"](ob)
        t = BVHTree.FromPolygons(vs, sfaces)
        hip = rig.pose.bones["hips"].head
        hem = [9.0] * bins
        for i in skirt:
            a = math.atan2(vs[i].y - hip.y, vs[i].x - hip.x)
            b = int((a + math.pi) / TAU * bins) % bins
            hem[b] = min(hem[b], vs[i].z)
        bad, high = 0, 0.0
        for i in shoes:
            p = vs[i]
            d = V((p.x - hip.x, p.y - hip.y, 0.0))
            if d.length < 1e-4:
                continue
            b = int((math.atan2(d.y, d.x) + math.pi) / TAU * bins) % bins
            lim = min(hem[b], hem[(b + 1) % bins], hem[b - 1])
            if p.z <= lim + 0.004:
                continue
            if t.ray_cast(p, d.normalized(), 1.0)[0] is None:
                bad += 1
                high = max(high, p.z - lim)
        if bad > worst[1]:
            worst = (fr, bad, round(high, 3))
    rig.animation_data.action = None
    return worst


def check_props(L, act, step=2):
    """Rummun ja vasaran verteksit hahmon sisällä (pahin ruutu, määrä, syvyys)."""
    rig, ob = L.rig, L.ob
    faces = [tuple(p.vertices) for p in ob.data.polygons]
    rig.animation_data_create().action = act
    n = int(act.frame_range[1])
    worst = (0, 0, 0.0)
    for fr in range(0, n + 1, step):
        bpy.context.scene.frame_set(fr)
        FC["upd"]()
        vs = FC["skinned"](ob)
        pts = object_points(L.drum)[::2] + object_points(L.beater)
        bad, dep = FC["inside_count"](pts, faces, vs, depth=0.004)
        if bad > worst[1]:
            worst = (fr, bad, round(dep, 3))
    rig.animation_data.action = None
    return worst


def export(L, acts, path):
    for a in list(bpy.data.actions):
        if a not in acts:
            bpy.data.actions.remove(a)
    rig = L.rig
    bpy.ops.object.select_all(action='DESELECT')
    other = bpy.data.objects.get("RIG")
    if other:
        other.name = "RIG__tmp"
    rig.name = "RIG"
    try:
        for o in (L.ob, L.drum, L.beater, rig):
            o.hide_set(False)
            o.select_set(True)
        bpy.context.view_layer.objects.active = rig
        rig.animation_data_create().action = acts[0]
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True,
            export_image_format='WEBP', export_image_quality=85,
            export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
            export_apply=False, export_skins=True, export_yup=True, export_cameras=False, export_lights=False,
            export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
            export_anim_slide_to_zero=True, export_morph=False, export_extras=False,
            export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=True,
        )
    finally:
        rig.animation_data.action = None
        rig.name = "RIG_F"
        if other:
            other.name = "RIG"
    return round(os.path.getsize(path) / 1e6, 2)


def run():
    L = Louhi()
    bpy.context.scene.render.fps = FPS
    report = {"vyotaro": L.waist, "materiaalit": [m.name for m in L.ob.data.materials]}
    if PREVIEW:
        report["kuvat"] = previews(L)
    if os.environ.get("LOUHI_ONLY") == "kuvat":
        return report
    acts = []
    for name, spec, sec, loop, step in CLIPS:
        act, err = bake(L, name, spec, sec, loop, step)
        acts.append(act)
        report["ote_" + name] = round(err, 4)
    for act in acts:
        report["arm_" + act.name] = FC["check_clip"](L.rig, act, L.ob, step=3)[:3]
        report["esine_" + act.name] = check_props(L, act)
    report["helma_kavely"] = check_feet(L, acts[1])
    report["helma_seisoo"] = check_feet(L, acts[0], step=6)
    tris = sum(len(p.vertices) - 2 for o in (L.ob, L.drum, L.beater) for p in o.data.polygons)
    report["kolmiot"] = tris
    report["glb_mt"] = export(L, acts, os.path.join(OUT, "louhi.glb"))
    return report


if __name__ == "__main__":
    import traceback
    try:
        print("VALMIS", run())
    except Exception:
        print("VIRHE", traceback.format_exc())

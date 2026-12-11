"""Itse tehdyt lisäleikkeet ladattuihin eläimiin: koiran `kavely` ja `ravi`, possun `seisoo` ja `tonkii`.

animals.py lukee tämän ja kutsuu add_clips():ia, kun eläin on jo pelin mittakaavassa (metrit, maa z = 0, nokka -Y).
Lähdemallin omat leikkeet jäävät ennalleen. Leikkeet ovat paikallaan tehtyjä silmukoita (24 fps kuten lähteissä).

Askel: tassun kohde kulkee maassa tasaisesti taaksepäin nopeudella GAITS[...]["nopeus"], ja jalka ratkaistaan siihen kahden
luun IK:lla joka ruudussa. Peli siirtää koiraa samalla nopeudella (muu vauhti = timeScale), jolloin tassu ei liu'u.
Koiran etujalka on levossa lähes suora, joten askeleen pituus tulee osin lavan kierrosta. Kävely on nelitahtinen
(vasen taka, vasen etu, oikea taka, oikea etu), ravissa ristikkäiset jalat liikkuvat yhdessä ja välissä on lento.

clip_checks() mittaa tukitassujen liu'un, maahan painumisen ja silmukan sauman valmiista leikkeestä.
"""
import bpy, math
from mathutils import Matrix, Vector

V = Vector
TAU = 2 * math.pi
DEBUG = False
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))

# nopeus = askel / kesto; tuki = maassaolon osuus; askel metreinä; n ruutua (24 fps); vaihe = jalan tukivaiheen alku
GAITS = {
    "kavely": dict(n=14, tuki=0.62, askel=0.42, vaihe={"LB": 0.0, "LF": 0.25, "RB": 0.5, "RF": 0.75}, nosto=(0.042, 0.036),
                   lasku=0.014, lapa=20, suu=26),
    "ravi": dict(n=10, tuki=0.36, askel=0.74, vaihe={"LB": 0.0, "RF": 0.0, "RB": 0.5, "LF": 0.5}, nosto=(0.075, 0.060),
                 lasku=0.020, lapa=26, suu=0),
}
for _g in GAITS.values():
    _g["nopeus"] = round(_g["askel"] / (_g["n"] / 24), 3)
NEW_CLIPS = {"koira": {"kavely": 14, "ravi": 10}, "possu": {"seisoo": 96, "tonkii": 96}}


def sstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def curve(keys, t):
    """Sileä jaksollinen käyrä avainpisteistä [(vaihe, arvo)] (Catmull-Rom jakson yli)."""
    t %= 1.0
    k = sorted(keys)
    n = len(k)
    i = max([j for j in range(n) if k[j][0] <= t], default=-1)
    p = [k[(i + d) % n] for d in (-1, 0, 1, 2)]
    ts = [p[q][0] + math.floor((i + d) / n) for q, d in enumerate((-1, 0, 1, 2))]
    u = (t - ts[1]) / (ts[2] - ts[1])
    h = ts[2] - ts[1]
    m1, m2 = (p[2][1] - p[0][1]) / (ts[2] - ts[0]) * h, (p[3][1] - p[1][1]) / (ts[3] - ts[1]) * h
    return (2 * u ** 3 - 3 * u * u + 1) * p[1][1] + (u ** 3 - 2 * u * u + u) * m1 + (-2 * u ** 3 + 3 * u * u) * p[2][1] + (u ** 3 - u * u) * m2


class Rig:
    """Luurangon asento maailman koordinaateissa. Luita haetaan nimen alulla; kierto tehdään annetun pisteen ympäri, koska
    osa lähdemallien luista on lepoasennossa väärässä paikassa (varpaat), vaikka verkko on oikein."""
    def __init__(self, arm):
        self.arm, self.pb = arm, arm.pose.bones
        self.W, self.Wi = arm.matrix_world.copy(), arm.matrix_world.inverted()
        for b in self.pb:
            b.rotation_mode = 'QUATERNION'

    def b(self, name):
        return next(b for b in self.pb if b.name.startswith(name))

    def at(self, name):
        return self.W @ self.b(name).head

    def upd(self):
        bpy.context.view_layer.update()

    def move(self, name, M):
        """Maailman muunnos M luulle ja sen lapsille."""
        b = self.b(name)
        b.matrix = self.Wi @ M @ self.W @ b.matrix
        self.upd()

    def rot(self, name, deg, axis=X, pivot=None):
        p = pivot or self.at(name)
        self.move(name, Matrix.Translation(p) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-p))

    def shift(self, name, d):
        self.move(name, Matrix.Translation(d))

    def aim(self, name, tip, target):
        """Kääntää luun niin, että sen lapsen tip pää osoittaa kohteeseen."""
        h = self.at(name)
        q = (self.at(tip) - h).rotation_difference(target - h)
        self.move(name, Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h))

    def ik(self, up, low, end, target):
        """Kahden luun IK: nivel taipuu samaan suuntaan kuin nykyisessä asennossa. Palauttaa jäännösvirheen (m)."""
        A, J, E = self.at(up), self.at(low), self.at(end)
        l1, l2 = (J - A).length, (E - J).length
        d = target - A
        L = max(abs(l1 - l2) * 1.02, min(d.length, (l1 + l2) * 0.9995))
        d.normalize()
        ax = (E - A).normalized()
        pole = J - A - ax * (J - A).dot(ax)
        pole = (pole - d * pole.dot(d)).normalized()
        x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
        self.aim(up, low, A + d * x + pole * math.sqrt(max(0.0, l1 * l1 - x * x)))
        self.aim(low, end, A + d * L)
        return (self.at(end) - target).length

    def store(self):
        return {b.name: b.matrix_basis.copy() for b in self.pb}

    def load(self, pose):
        for b in self.pb:
            b.matrix_basis = pose[b.name]
        self.upd()


def use_action(arm, name, frame):
    a = next(a for a in bpy.data.actions if a.name.startswith(name))
    arm.animation_data_create().action = a
    arm.animation_data.action_slot = a.slots[0]
    f = math.floor(frame)
    bpy.context.scene.frame_set(f, subframe=frame - f)
    bpy.context.view_layer.update()
    return a


def drop_action(arm):
    arm.animation_data_create().action = None


# ---------- koira ----------
def dog_base(R, mouth):
    """Symmetrinen lepoasento, jonka naama, korvat ja kippurahäntä ovat seisomisleikkeen ruudusta mouth (0 = suu auki)."""
    use_action(R.arm, "seisoo", mouth)
    st = R.store()
    drop_action(R.arm)
    head = R.b("head_jnt").name
    for b in R.pb:
        up, keep = b.parent, b.name.startswith("tail_")
        while up:
            keep |= up.name == head
            up = up.parent
        if keep:
            b.matrix_basis = st[b.name]
        else:
            b.matrix_basis.identity()
    R.upd()
    return R.store()


LEG = {"B": ("hip_jnt", "knee_jnt", "ankle_jnt", "foot_jnt"), "F": ("shoulder_jnt", "elbow_jnt", "wrist_jnt", "hand_jnt")}


def paw_track(ph, g, front):
    """Tassunivelen paikka keskikohdan suhteen: (y, nosto, alimman luun kallistus, varpaiden kallistus), asteet + = eteen."""
    d, stance = g["tuki"], g["askel"] * g["tuki"]
    ph %= 1.0
    if ph < d:
        y, up = -stance / 2 + stance * ph / d, 0.0
    else:
        u = (ph - d) / (1 - d)
        m = stance * (1 - d) / d                              # alku- ja loppunopeus kuten maassa: tassu ei nykäise
        y = (2 * u ** 3 - 3 * u * u + 1) * stance / 2 + (u ** 3 - 2 * u * u + u) * m - (-2 * u ** 3 + 3 * u * u) * stance / 2 + (u ** 3 - u * u) * m
        up = math.sin(math.pi * u ** 0.85) ** 1.2 * g["nosto"][0 if front else 1]
    s = lambda k: d + (1 - d) * k
    if front:
        lean = curve([(0.0, -16), (d * 0.5, 4), (d * 0.9, 26), (s(0.28), 78), (s(0.62), 48), (s(0.9), -14)], ph)
        toe = curve([(0.0, 0), (d * 0.45, 0), (d * 0.85, 0), (s(0.02), 26), (s(0.30), 92), (s(0.64), 46), (s(0.92), -4)], ph)
        roll = 0.012 * sstep(d * 0.82, d, ph) * (1 - sstep(s(0.1), s(0.5), ph))
    else:
        lean = curve([(0.0, -20), (d * 0.5, 6), (d * 0.9, 34), (s(0.25), 58), (s(0.60), 30), (s(0.9), -18)], ph)
        toe = curve([(0.0, 0), (d * 0.45, 0), (d * 0.85, 0), (s(0.02), 24), (s(0.28), 66), (s(0.62), 24), (s(0.92), -6)], ph)
        roll = 0.014 * sstep(d * 0.82, d, ph) * (1 - sstep(s(0.1), s(0.5), ph))
    if ph < d * 0.82:
        toe = 0.0
    return y, up + roll, lean, toe


def dog_pose(R, base, kind, t, rest):
    g = GAITS[kind]
    trot = kind == "ravi"
    R.load(base)
    c2, s1 = math.cos(2 * TAU * (t - g["tuki"] / 2)), math.sin(TAU * (t + 0.02))
    # runko: ravissa alimmillaan tukivaiheen keskellä ja lennossa ylhäällä; kävelyssä lantio ja rinta keinuvat vuorotellen
    bob = -0.012 * c2 if trot else -0.003 * math.cos(2 * TAU * (t - 0.06))
    R.shift("COG_jnt", V((0.0 if trot else 0.006 * math.sin(TAU * (t - 0.06)), 0, -g["lasku"] + bob)))
    k = 1.0 if trot else 0.8
    R.rot("COG_jnt", (1.2 if trot else 0.6) * math.sin(2 * TAU * (t - 0.12)))
    R.rot("pelvis_jnt", 3.2 * k * s1, Z)
    R.rot("pelvis_jnt", 2.2 * k * math.cos(TAU * (t - 0.05)), Y)
    R.rot("spine_1_jnt", -2.0 * k * s1, Z)
    R.rot("spine_2_jnt", -2.2 * k * s1, Z)
    R.rot("chest_jnt", (1.5 if trot else -2.2) * math.cos(TAU * (t - 0.05)), Y)
    # kaula kompensoi rungon kierron, joten katse pysyy eteenpäin; pää nyökkää askeleen tahdissa
    nod = (1.6 if trot else 2.4) * math.sin(2 * TAU * (t - (0.0 if trot else 0.10)))
    R.rot("neck_base_jnt", (-9 if trot else 3) + nod)
    R.rot("neck_base_jnt", 1.0 * k * s1, Z)
    R.rot("head_jnt", (7 if trot else -2) - nod * 0.8)
    for i in range(1, 7):                                     # häntä keinuu aaltona tyvestä kärkeen
        R.rot(f"tail_{i}_jnt", (2.2 if trot else 3.0) * math.sin(TAU * (t - 0.06 * i)), Z)
    R.rot("tail_1_jnt", (3 if trot else 1.5) * c2)
    for s in "LR":
        fl = (3.5 if trot else 1.2) * math.sin(2 * TAU * (t - 0.22))
        R.rot(f"{s}_ear_base_jnt", fl)
    err = 0.0
    for s in "LR":
        for end in "BF":
            front = end == "F"
            y, up, lean, toe = paw_track(t - g["vaihe"][s + end], g, front)
            j = [f"{s}_{n}" for n in LEG[end]]
            home = rest[s + end]
            if front:                                        # lapa vie olkanivelen askeleen suuntaan (kierto yläreunan ympäri)
                R.rot(f"{s}_clavicle_jnt", g["lapa"] * y / (g["askel"] * g["tuki"] / 2))
            paw = V((home["x"], home["y"] + y, home["z"] + up))
            low = home["luu"]                                 # tassunivelestä ylempään niveleen lepoasennossa
            tgt = paw + Matrix.Rotation(math.radians(lean), 3, X) @ low
            e = R.ik(j[0], j[1], j[2], tgt)
            err = max(err, e)
            if DEBUG and e > 0.002:
                print("IK", kind, s + end, round((t - g["vaihe"][s + end]) % 1, 2), round(e * 1000, 1))
            q = (R.at(j[3]) - R.at(j[2])).rotation_difference(paw - R.at(j[2]))
            p = R.at(j[2])
            R.move(j[2], Matrix.Translation(p) @ q.to_matrix().to_4x4() @ Matrix.Translation(-p))
            # varpaat: maassa vaakasuorassa, ilmassa rentoina; nykyinen kallistus luetaan tassuluun kierrosta
            f = R.b(j[3])
            now = (R.W.to_3x3() @ f.matrix.to_3x3()).normalized() @ home["tassu"].inverted()
            pitch = math.degrees(math.atan2(-(now @ Z).y, (now @ Z).z))
            R.rot(j[3], toe - pitch)
    return err


def dog_rest(R, base):
    """Tassunivelten paikat ja alimman luun suunta lepoasennosta; etutassut hieman sisempänä kuin hartiat."""
    R.load(base)
    mid = R.at("COG_jnt").x
    out = {}
    for s in "LR":
        for end in "BF":
            n = [f"{s}_{q}" for q in LEG[end]]
            p, a = R.at(n[3]), R.at(n[2])
            up = R.at(n[0])
            dy = 0.030 if end == "B" else 0.020                # tukivaiheen keskikohta: takana lonkan takana, edessä olan alla
            out[s + end] = {"x": mid + (p.x - mid) * 0.85, "y": up.y + dy, "z": p.z, "luu": a - p,
                            "tassu": (R.W.to_3x3() @ R.b(n[3]).matrix.to_3x3()).normalized()}
    return out


# ---------- possu ----------
PIG_LEG = {"B": ("thigh.B.", "shin.B.", "foot.B."), "F": ("arm_fore.", "shin.F.", "foot.F.")}


def pig_base(R):
    """Seisova perusasento: rungon asento on kävelysyklin keskiarvo, sorkat suorassa lantion ja olkien alla."""
    frames = 40
    acc, feet = {}, {}
    for f in range(frames):
        use_action(R.arm, "kavely", f)
        for b in R.pb:
            l, q, s = b.matrix_basis.decompose()
            if b.name not in acc:
                acc[b.name] = [V((0, 0, 0)), q * 0.0, s, q.copy()]
            a = acc[b.name]
            a[0] += l / frames
            a[1] += q if a[3].dot(q) >= 0 else -q
        for s in "LR":
            for e in "BF":
                n = PIG_LEG[e][2] + s
                feet.setdefault(s + e, []).append((R.at(n).copy(), (R.W.to_3x3() @ R.b(n).matrix.to_3x3()).normalized()))
    drop_action(R.arm)
    for b in R.pb:
        l, q, s, _ = acc[b.name]
        b.matrix_basis = Matrix.LocRotScale(l, q.normalized(), s)
    R.upd()
    spot = {}
    for k, v in feet.items():
        zmin = min(p.z for p, _ in v)
        st = [(p, m) for p, m in v if p.z < zmin + 0.006]      # maassaolon keskikohta: sorkan suunta suorassa
        ym = sum(p.y for p, _ in st) / len(st)
        p, m = min(st, key=lambda q: abs(q[0].y - ym))
        hip = R.at(PIG_LEG[k[1]][0] + k[0])
        spot[k] = {"p": V((p.x, hip.y + (0.078 if k[1] == "B" else -0.030), zmin)), "m": m}
    return R.store(), spot


def pig_feet(R, spot):
    """Sorkat paikoilleen rungon liikkeen jälkeen."""
    err = 0.0
    for k, h in spot.items():
        a, b, f = (n + k[0] for n in PIG_LEG[k[1]])
        err = max(err, R.ik(a, b, f, h["p"]))
        fb = R.b(f)
        now = (R.W.to_3x3() @ fb.matrix.to_3x3()).normalized()
        p = R.at(f)
        R.move(f, Matrix.Translation(p) @ (h["m"] @ now.inverted()).to_4x4() @ Matrix.Translation(-p))
    return err


def pulse(t, a, b, w=0.04):
    """1 välillä a..b, pehmeät reunat w; jaksollinen."""
    t = (t - a + 0.5) % 1.0 + a - 0.5
    return sstep(a - w, a + w, t) * (1 - sstep(b - w, b + w, t))


def pig_ears(R, t, flicks):
    """Korvan nopeat huiskaukset hetkillä flicks = [(vaihe, puoli)]."""
    for at, s in flicks:
        u = ((t - at) % 1.0) / 0.05
        if u < 1:
            R.rot(f"earbase.{s}", 24 * math.sin(math.pi * u) * math.cos(TAU * u), Y)
            R.rot(f"earbase.{s}", -14 * math.sin(math.pi * u))


def pig_stand(R, base, spot, t):
    """Seisoo: hengitys, pieni painonsiirto, pää kääntyy katsomaan sivulle ja palaa, korvat ja häntä huiskaavat."""
    R.load(base)
    br = math.sin(2 * TAU * t)
    R.shift("pelvis_01", V((0.006 * math.sin(TAU * t), 0, -0.004 + 0.0015 * br)))
    R.rot("pelvis_01", 0.8 * math.sin(TAU * t), Y)
    R.rot("chest_03", -0.5 * br)
    look = 17 * pulse(t, 0.22, 0.46, 0.07) - 9 * pulse(t, 0.70, 0.84, 0.06)
    R.rot("neck_04", look * 0.5, Z)
    R.rot("head_05", look * 0.6, Z)
    R.rot("head_05", 5 + 2.0 * math.sin(TAU * t + 0.6) + 5 * pulse(t, 0.24, 0.44, 0.06))
    R.rot("snout_09", 2.2 * math.sin(10 * TAU * t) * pulse(t, 0.26, 0.42))
    R.rot("tailbase_036", 9 * math.sin(3 * TAU * t), Z)
    pig_ears(R, t, ((0.12, "L"), (0.55, "R"), (0.62, "R"), (0.88, "L")))
    return pig_feet(R, spot)


def pig_root_spot(spot):
    """Tonkiessa jalat hieman harallaan: toinen etu- ja takasorkka edempänä."""
    d = {"LB": 0.030, "RB": -0.020, "LF": 0.030, "RF": 0.080}
    return {k: {"p": h["p"] + V((0.012 if h["p"].x > 0 else -0.012, d[k], 0)), "m": h["m"]} for k, h in spot.items()}


def pig_root(R, base, spot, t):
    """Tonkii: kärsä maassa, pää työntää eteen ja sivulle, etupää alhaalla; välillä lyhyt pysähdys haistelemaan. Pää pysyy
    alhaalla koko silmukan, joten leikettä voi toistaa; seisomiseen siirrytään ristihäivytyksellä."""
    R.load(base)
    push = math.sin(3 * TAU * t) * (1 - 0.8 * pulse(t, 0.52, 0.70, 0.06))
    side = math.sin(TAU * t + 0.5)
    R.shift("pelvis_01", V((0.004 * side, -0.026 - 0.007 * push, -0.030)))
    R.rot("pelvis_01", 12.0)
    R.rot("spine_02", 3.0)
    R.rot("chest_03", 5.0 + 0.6 * push)
    R.rot("neck_04", 20 + 2.0 * push)
    R.rot("neck_04", 7 * side, Z)
    R.rot("head_05", -6 - 4.0 * push)
    R.rot("head_05", 6 * side, Z)
    R.rot("head_05", 5 * math.sin(3 * TAU * t + 0.8), Y)
    goal = ROOT_Z + 0.008 * max(0.0, push) + 0.012 * pulse(t, 0.54, 0.68, 0.05)                # kärsä maan pinnalla
    for _ in range(6):
        tip, h = R.at("snout_09"), R.at("neck_04")
        R.rot("neck_04", max(-6.0, min(6.0, math.degrees((tip.z - goal) / max(0.06, abs(tip.y - h.y))))))
    R.rot("snout_09", 6 * math.sin(6 * TAU * t))
    R.rot("tailbase_036", 16 * math.sin(5 * TAU * t), Z)
    pig_ears(R, t, ((0.20, "R"), (0.60, "L"), (0.66, "L")))
    return pig_feet(R, spot)


ROOT_Z = 0.020                # kärsäluun tyven korkeus, jolla kärsän kärki koskettaa maata (mitattu verkosta)


# ---------- leikkeiden kirjoitus ----------
def write_clip(R, name, n, fn):
    """Avaimittaa kaikki luut joka ruutuun 0..n; viimeinen ruutu = ensimmäinen."""
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    prev, err = {}, 0.0
    for f in range(n + 1):
        drop_action(R.arm)
        err = max(err, fn((f % n) / n) or 0.0)
        R.arm.animation_data.action = act
        for b in R.pb:
            q = b.rotation_quaternion.copy()
            if b.name in prev and prev[b.name].dot(q) < 0:
                b.rotation_quaternion = q = -q
            prev[b.name] = q
            for p in ("location", "rotation_quaternion", "scale"):
                b.keyframe_insert(p, frame=f)
    drop_action(R.arm)
    return act, round(err * 1000, 1)


def add_clips(name, arm):
    """Lisää eläimen uudet leikkeet. Palauttaa (actionit, IK:n suurin jäännösvirhe mm leikkeittäin)."""
    R = Rig(arm)
    acts, rep = [], {}
    if name == "koira":
        for kind, g in GAITS.items():
            base = dog_base(R, g["suu"])
            rest = dog_rest(R, base)
            a, rep[kind] = write_clip(R, kind, g["n"], lambda t: dog_pose(R, base, kind, t, rest))
            acts.append(a)
    elif name == "possu":
        base, spot = pig_base(R)
        for kind, fn in (("seisoo", pig_stand), ("tonkii", pig_root)):
            a, rep[kind] = write_clip(R, kind, NEW_CLIPS["possu"][kind], lambda t: fn(R, base, pig_root_spot(spot) if kind == "tonkii" else spot, t))
            acts.append(a)
    return acts, rep


def mesh_points(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    me = e.to_mesh()
    out = [e.matrix_world @ v.co for v in me.vertices]
    e.to_mesh_clear()
    return out


def clip_checks(name, arm, ob):
    """Valmiista leikkeistä: verkon alin kohta (mm), tukitassujen pohjan liuku maahan nähden (mm/ruutu) ja silmukan sauma (mm)."""
    paws = {"koira": ("LB_toes", "RB_toes", "LF_toes", "RF_toes", "L_foot", "R_foot", "L_hand", "R_hand", "LB_", "RB_", "LF_", "RF_"), "possu": ("foot.",)}[name]
    names = [g.name for g in ob.vertex_groups]
    v0 = [v for v in ob.data.vertices]
    ids = [v.index for v in v0 if sum(g.weight for g in v.groups if names[g.group].startswith(paws)) > 0.8]
    out = {}
    for clip, n in NEW_CLIPS[name].items():
        sp = GAITS[clip]["nopeus"] / 24 if name == "koira" else 0.0
        prev, lows, slip, dev, first = None, [], [], 0.0, None
        for f in range(n + 1):
            use_action(arm, clip, f)
            p = mesh_points(ob)
            first = first or p
            lows.append(min(c.z for c in p))
            if prev:
                d = [((p[i] - prev[i]) - V((0, sp, 0))) for i in ids if p[i].z < 0.006 and prev[i].z < 0.006]
                slip += [math.hypot(q.x, q.y) for q in d]
            prev = p
        dev = max((a - b).length for a, b in zip(first, prev))
        slip.sort()
        if name == "possu":
            use_action(arm, "seisoo", 0)
            q = mesh_points(ob)
            sn = sorted(range(len(q)), key=lambda i: q[i].y)[:60]             # kärsän kärki
            zs = []
            for f in range(0, n, 4):
                use_action(arm, clip, f)
                q = mesh_points(ob)
                zs.append(min(q[i].z for i in sn))
            snout = (round(min(zs) * 1000, 1), round(max(zs) * 1000, 1))
        out[clip] = {"alin_mm": (round(min(lows) * 1000, 1), round(max(lows) * 1000, 1)), "liuku_mm_ruutu": (round(slip[len(slip) // 2] * 1000, 1), round(slip[int(len(slip) * 0.95)] * 1000, 1)) if slip else None,
                     "nayte": len(slip), "sauma_mm": round(dev * 1000, 2), **({"nopeus": GAITS[clip]["nopeus"]} if name == "koira" else {"karsa_mm": snout})}
    drop_action(arm)
    return out

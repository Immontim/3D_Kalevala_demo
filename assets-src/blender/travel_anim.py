"""Matkaväen liike: kävely, seisominen ja kuolinasento, helman kangassimulaatio ja varusteiden heilunta.

Kävely on paikallaan tehty silmukka (30 fps): tukijalka liikkuu vartaloon nähden tasaisesti taaksepäin täsmälleen
nopeudella B.walk["nopeus"], joten peli siirtää hahmoa sillä nopeudella eikä jalka liu'u (muu nopeus = timeScale).
Askelkäyrä on sama kuin pelin folkGait.ts:ssä (footCycle), lisänä kannan ja päkiän rullaus.

Helma: lepopainot seuraavat reisiä; kävelyyn lasketaan kangassimulaatio ja sen tulos tallennetaan muotoavaimiksi
kavely_0..kavely_{K-1} (askelsyklin vaiheet k/K). Leike vaihtaa niitä lineaarisesti. Pussit, puukko ja kontti ovat
heilureita omissa luissaan; niitä käännetään joka ruudussa sen verran, että ne pysyvät helman ulkopuolella.
"""

WALK_K = 12                   # muotoavaimia askelsyklissä
DUTY = 0.62
WALKS = {                     # nopeus m/s, syklin pituus ruutuina, vartalon ja käsien liike, jalkojen leveys
    "kulkukauppias": {"nopeus": 1.02, "n": 36, "nojaus": 0.085, "keinu": 0.020, "yaw": 0.075, "heilu": 0.26, "leveys": 0.098},
    "matkamies": {"nopeus": 1.15, "n": 34, "nojaus": 0.050, "keinu": 0.015, "yaw": 0.085, "heilu": 0.36, "leveys": 0.085},
    "matkanainen": {"nopeus": 0.95, "n": 31, "nojaus": 0.040, "keinu": 0.018, "yaw": 0.090, "heilu": 0.20, "leveys": 0.070},
}
TAU = 2 * math.pi
LEAD = 30                     # simuloinnin alkuliuku lepoasennosta kävelyyn (ruutuja)


def foot_cycle(ph, duty=DUTY):
    """(eteen -0,5..0,5, nosto 0..1, vaihe heilahduksessa tai None) kuten folkGait.footCycle."""
    ph %= 1.0
    if ph < duty:
        return 0.5 - ph / duty, 0.0, None
    u = (ph - duty) / (1 - duty)
    m = max(-1.0, -(1 - duty) / duty)
    al = (2 * u ** 3 - 3 * u ** 2 + 1) * -0.5 + (u ** 3 - 2 * u * u + u) * m + (-2 * u ** 3 + 3 * u * u) * 0.5 + (u ** 3 - u * u) * m
    return al, math.sin(math.pi * u ** 0.75), u


def foot_pitch(ph):
    """Jalkaterän kallistus (rad, + = kärki ylös): kantaisku, tasainen tuki, päkiältä ponnistus, heilahdus."""
    ks = [0.0, 0.07, 0.12, 0.40, 0.52, 0.60, 0.66, 0.76, 0.88, 0.96, 1.0]
    vs = [0.26, 0.06, 0.0, 0.0, -0.20, -0.48, -0.62, -0.40, 0.08, 0.24, 0.26]
    return float(np.interp(ph % 1.0, ks, vs))


def sole(B, pitch):
    """Kengän alin kohta nilkan suhteen kallistuksella pitch: (z, y). Verkosta mitattuna, joten kenkä ei painu maahan."""
    if not hasattr(B, "sole_pts"):
        fb = B.rig.data.bones["foot_L"]
        h, d = fb.head_local, fb.tail_local - fb.head_local
        Rz = Matrix.Rotation(-math.atan2(d.x, -d.y), 3, 'Z')
        pts = [Rz @ (v.co - h) for v in B.objs["kengat"].data.vertices if v.co.x > 0 and v.co.z < 0.09]
        B.sole_pts = np.array([(p.y, p.z) for p in pts])
    y, z = B.sole_pts[:, 0], B.sole_pts[:, 1]
    c, n = math.cos(-pitch), math.sin(-pitch)
    yy, zz = y * c - z * n, y * n + z * c
    i = int(np.argmin(zz))
    return float(zz[i]), float(yy[i])


def arm_out(B, kind, s, t):
    """Riippuvan käden ulospäin kallistus: mitattu sellaiseksi, ettei käsi (tai kori) osu helmaan eikä vyöesineisiin."""
    f = B.arm_fit.get((kind, s))
    if f is None:
        return B.arm0[s]
    if callable(f):
        return f(t)
    return f


def set_hips(rig, loc, R):
    pb, hb = rig.pose.bones["hips"], rig.data.bones["hips"]
    pb.matrix = Matrix.Translation(hb.head_local + V(loc)) @ R.to_4x4() @ hb.matrix_local.to_3x3().to_4x4()
    bpy.context.view_layer.update()


def set_leg(rig, s, ankle, pitch, toe_out):
    """Jalka kohdalleen: nilkka pisteeseen ankle, jalkaterä kallistettuna ja käännettynä."""
    pb, sg = rig.pose.bones, 1 if s == "L" else -1
    d1, d2 = _ik(rig, "thigh_" + s, "shin_" + s, ankle, V((0.13 * sg, -1, 0.15)))
    _aim(pb["thigh_" + s], d1)
    _aim(pb["shin_" + s], d2)
    fb = pb["foot_" + s]
    d = fb.bone.tail_local - fb.bone.head_local
    rest_out = math.atan2(d.x, -d.y)                        # lepoasennon aukikierto
    _turn(fb, Matrix.Rotation(toe_out * sg, 3, 'Z') @ Matrix.Rotation(-pitch, 3, 'X') @ Matrix.Rotation(-rest_out, 3, 'Z') @ fb.bone.matrix_local.to_3x3())


def open_fingers(rig, s, o):
    for i, a in enumerate((1.25, 1.5, 0.9)):
        rig.pose.bones[f"finger{i + 1}_{s}"].rotation_quaternion = Matrix.Rotation(a * (o[i] if isinstance(o, tuple) else o), 3, 'Z').to_quaternion()


def swing_arm(rig, s, fwd, out, bend, palm=0.25):
    """Riippuva käsi: olkavarsi fwd (rad, + eteen) ja out (rad sivulle), kyynärpää bend."""
    pb, sg = rig.pose.bones, 1 if s == "L" else -1
    _aim(pb["upper_arm_" + s], V((math.sin(out) * sg, -math.sin(fwd) * math.cos(out), -math.cos(fwd) * math.cos(out))))
    a = fwd + bend
    _aim(pb["forearm_" + s], V((math.sin(out * 0.62) * sg, -math.sin(a), -math.cos(a))).normalized())
    hb = pb["hand_" + s]
    h = V((math.sin(out * 0.25) * sg, -math.sin(a + 0.12), -math.cos(a + 0.12))).normalized()
    _turn(hb, hand_frame(hb.bone, h, V((-sg, palm, 0.0))))        # kämmen reittä kohti


def hold_staff(B, grip, axis):
    """Oikea käsi sauvalla: grip = otteen paikka, axis = sauvan suunta ylös. Kämmenen kierto sauvan ympäri valitaan
    niin, että ranne on mahdollisimman suorana kyynärvarteen nähden."""
    rig = B.rig
    pb = rig.pose.bones
    hand, fb = pb["hand_R"], pb["forearm_R"]
    axis = axis.normalized()
    rel = hand.bone.matrix_local.inverted() @ B.mounts["kavelysauva"]          # kiinnityspiste käden kehyksessä
    kn = (hand.bone.matrix_local.to_3x3().inverted() @ (hand.bone.tail_local - hand.bone.head_local)).normalized()
    x0, origin = axis.orthogonal().normalized(), pb["upper_arm_R"].head.copy()
    for _ in range(3):
        f = grip - origin
        f = (f - axis * f.dot(axis)).normalized()
        best = None
        for k in range(72):
            x = Matrix.Rotation(TAU * k / 72, 3, axis) @ x0
            R = Matrix((x, axis.cross(x), axis)).transposed() @ rel.to_3x3().inverted()
            q = (R @ kn).dot(f)
            if best is None or q > best[0]:
                best = (q, R)
        R = best[1]
        d1, d2 = _ik(rig, "upper_arm_R", "forearm_R", grip - R @ rel.translation, V((-0.55, 0.65, -0.75)))
        _aim(pb["upper_arm_R"], d1)
        _aim(fb, d2)
        origin = fb.head.copy()
    q0 = fb.bone.matrix_local.to_3x3().transposed() @ hand.bone.matrix_local.to_3x3()
    q = (R @ (fb.matrix.to_3x3() @ q0).transposed()).to_quaternion()
    tw = 2 * math.atan2(V((q.x, q.y, q.z)).dot(d2), q.w)
    _aim(fb, d2, ((tw + math.pi) % TAU - math.pi) * 0.5)
    _turn(hand, R)
    return best[0]


def walk_pose(B, t, staff=True):
    """Kävelyn asento vaiheessa t (0..1, vasen jalka; t = 0 vasen kantaisku)."""
    rig, S, k = B.rig, B.walk, B.legk
    reset_pose(rig)
    ln = S["nopeus"] * S["n"] / 30 * DUTY
    bob = -0.016 * k * math.cos(2 * TAU * (t - 0.06))                 # alimmillaan kaksoistuen aikana
    sway = S["keinu"] * math.sin(TAU * (t - 0.05))                    # paino tukijalalle (vasen tuki: +x)
    yaw = -S["yaw"] * math.cos(TAU * t)                               # vasen jalka edessä: lantion vasen puoli eteen
    roll = 0.030 * math.sin(TAU * (t - 0.08))
    set_hips(rig, (sway, 0.0, -0.026 * k + bob), Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(roll, 3, 'Y') @ Matrix.Rotation(S["nojaus"] * 0.35, 3, 'X'))
    for s, ph in (("L", t), ("R", t + 0.5)):
        sg = 1 if s == "L" else -1
        al, up, u = foot_cycle(ph)
        pit = foot_pitch(ph)
        low, cy = sole(B, pit)                                          # kengän alin kohta ja sen paikka nilkan suhteen
        dy = (sole(B, 0.02 if pit >= 0 else -0.02)[1] - cy) * (1 if u is None else max(0.0, 1 - u * 2.2))      # kosketuskohta ei liu'u
        set_leg(rig, s, V((sg * (S["leveys"] * k + 0.012 * up), -al * ln - 0.005 * k + dy, -low + up * 0.040 * k)), pit, 0.13)
    _pitch(rig, "spine", S["nojaus"] * 0.55, yaw=-yaw * 0.7, roll=-roll * 0.6)
    _pitch(rig, "chest", S["nojaus"] * 0.25 + 0.008 * math.cos(2 * TAU * t), yaw=-yaw * 1.1, roll=-roll * 0.5)
    _pitch(rig, "neck", -S["nojaus"] * 0.45, yaw=yaw * 0.4)
    _pitch(rig, "head", -S["nojaus"] * 0.55 - 0.010 * math.cos(2 * TAU * (t - 0.04)), yaw=yaw * 0.4)
    A, lead = S["heilu"], math.cos(TAU * (t - 0.02))                   # lead +1 = vasen jalka edessä
    if B.name == "matkanainen":                                        # vasemmalla kädellä kori: pieni heilahdus, käsi ulompana
        swing_arm(rig, "L", 0.04 - 0.11 * lead, arm_out(B, "walk", "L", t), 0.10)
        open_fingers(rig, "L", 0.16)
    else:
        swing_arm(rig, "L", 0.02 - A * lead, arm_out(B, "walk", "L", t), 0.24 + 0.16 * max(0.0, -lead))
        open_fingers(rig, "L", (0.38, 0.32, 0.22))
    if staff and "kavelysauva" in B.mounts:
        grip, axis = staff_path(B, t)
        hold_staff(B, grip, axis)
        open_fingers(rig, "R", 0.0)
    else:
        bend = 0.16 if B.name == "matkanainen" else 0.24
        swing_arm(rig, "R", 0.02 + A * lead, arm_out(B, "walk", "R", t), bend + 0.14 * max(0.0, lead))
        open_fingers(rig, "R", (0.38, 0.32, 0.22))
    bpy.context.view_layer.update()


def staff_path(B, t):
    """Sauva kulkee vasemman jalan tahdissa: kärki osuu maahan hieman vasemman kantaiskun jälkeen, pysyy maassa
    paikallaan (liikkuu vartaloon nähden taaksepäin kävelynopeudella) ja heilahtaa sitten eteen."""
    S, k = B.walk, B.legk
    duty, ph = 0.60, (t - 0.04) % 1.0
    v = S["nopeus"] * S["n"] / 30                              # matka syklissä
    y0, x = -0.46 * k, -0.315 * B.armk
    if ph < duty:
        tip = V((x - 0.035, y0 + v * ph, 0.0))
    else:
        u = (ph - duty) / (1 - duty)
        ya, m = y0 + v * duty, v * (1 - duty)
        h = (2 * u ** 3 - 3 * u * u + 1) * ya + (u ** 3 - 2 * u * u + u) * m + (-2 * u ** 3 + 3 * u * u) * y0 + (u ** 3 - u * u) * m
        tip = V((x - 0.035 - 0.02 * math.sin(math.pi * u), h, 0.085 * math.sin(math.pi * u ** 0.9)))
    gx, gy = x + 0.012, -0.285 * k - 0.085 * k * math.cos(TAU * (ph - 0.02))          # käsi kulkee kapeammin kuin kärki
    d2 = B.staff_down ** 2 - (gx - tip.x) ** 2 - (gy - tip.y) ** 2
    grip = V((gx, gy, tip.z + math.sqrt(max(0.01, d2))))
    return grip, grip - tip


def idle_pose(B, t, staff=True):
    """Seisominen (silmukka 6 s): hengitys, painonsiirto ja rauhallinen katselu."""
    rig, k = B.rig, B.legk
    reset_pose(rig)
    br, sh = math.sin(TAU * 2 * t), math.sin(TAU * t)
    set_hips(rig, (0.016 + 0.010 * sh, 0.004, -0.012 * k - 0.0015 * abs(sh)), Matrix.Rotation(0.05, 3, 'Z') @ Matrix.Rotation(0.020 + 0.012 * sh, 3, 'Y'))
    nar = 0.85 if B.S["sukupuoli"] == "f" else 1.0
    for s, y, x, o in (("L", 0.020, 0.102, 0.20), ("R", -0.055, 0.115, 0.32)):
        set_leg(rig, s, V(((1 if s == "L" else -1) * x * k * nar, y * k + 0.03, rig.data.bones["foot_" + s].head_local.z)), 0.0, o)
    n = B.walk["nojaus"]
    _pitch(rig, "spine", n * 0.35 + 0.010 * br, yaw=-0.02, roll=-0.016 - 0.010 * sh)
    _pitch(rig, "chest", n * 0.15 - 0.016 * br, yaw=-0.03, roll=-0.004)
    look = 0.20 * math.sin(TAU * t + 0.6) + 0.07 * math.sin(TAU * 2 * t)
    _pitch(rig, "neck", -0.015, yaw=look * 0.35)
    _pitch(rig, "head", 0.01 + 0.015 * math.sin(TAU * t + 2), yaw=look * 0.65, roll=0.015 * sh)
    if B.name == "matkanainen":
        swing_arm(rig, "L", 0.06 + 0.008 * br, arm_out(B, "idle", "L", t), 0.10)
        open_fingers(rig, "L", 0.16)
    else:
        swing_arm(rig, "L", 0.03 + 0.010 * br, arm_out(B, "idle", "L", t), 0.24)
        open_fingers(rig, "L", (0.42, 0.36, 0.26))
    if staff and "kavelysauva" in B.mounts:
        x = -0.33 * B.armk
        tip = V((x - 0.02, -0.34 * k, 0.0))
        gx, gy = x + 0.02, -0.30 * k
        g = V((gx, gy, math.sqrt(B.staff_down ** 2 - (gx - tip.x) ** 2 - (gy - tip.y) ** 2)))
        hold_staff(B, g, g - tip)
        open_fingers(rig, "R", 0.0)
    else:
        swing_arm(rig, "R", 0.05 + 0.010 * br, arm_out(B, "idle", "R", t), 0.22)
        open_fingers(rig, "R", (0.42, 0.36, 0.26))
    bpy.context.view_layer.update()


def dead_pose(B):
    """Kuollut selällään: pää kääntynyt, vasen jalka suorana, oikea polvi koukussa sivulle, kädet levällään."""
    rig, k, adj = B.rig, B.legk, B.dead_adj
    reset_pose(rig)
    R = Matrix.Rotation(-math.pi / 2, 3, 'X') @ Matrix.Rotation(0.10, 3, 'Z')          # kasvot +Z, pää +Y
    hb = rig.data.bones["hips"].head_local
    set_hips(rig, (0, -hb.y, B.dead_z - hb.z), R)
    pb = rig.pose.bones
    _pitch(rig, "spine", 0.02)
    _pitch(rig, "chest", 0.03, yaw=0.04)
    hip = {s: pb["thigh_" + s].head.copy() for s in "LR"}
    lt = {s: rig.data.bones["thigh_" + s].length + rig.data.bones["shin_" + s].length for s in "LR"}
    for s, tgt, pole in (("L", V((hip["L"].x + 0.12 * k, hip["L"].y - lt["L"] * 0.990, 0.075 * k + adj["jalka_L"])), V((0.25, 0, 1))),
                         ("R", V((hip["R"].x - 0.17 * k, hip["R"].y - lt["R"] * 0.80, 0.070 * k + adj["jalka_R"])), V((-1, 0, 0.42)))):
        sg = 1 if s == "L" else -1
        pole = pole.normalized()
        for nm, d in zip(("thigh_" + s, "shin_" + s), _ik(rig, "thigh_" + s, "shin_" + s, tgt, pole)):
            b = pb[nm].bone                                  # luun etupuoli (-Y levossa) kääntyy polven suuntaan
            rest = (b.tail_local - b.head_local).normalized()
            f0 = V((0, -1, 0))
            f0 = (f0 - rest * f0.dot(rest)).normalized()
            q = (pole - d * pole.dot(d)).normalized()
            M0, M1 = Matrix((rest, f0, rest.cross(f0))).transposed(), Matrix((d, q, d.cross(q))).transposed()
            _turn(pb[nm], M1 @ M0.transposed() @ b.matrix_local.to_3x3())
        _aim(pb["foot_" + s], (V((0.55, -0.45, 0.62)) if s == "L" else V((-0.75, -0.62, 0.12))).normalized())
    for s, up, lo, h in (("L", V((0.80, 0.42, -0.10)), V((0.30, 0.95, -0.03)), V((0.10, 0.98, 0.0))),
                         ("R", V((-0.72, -0.66, -0.14)), V((-0.35, -0.90, -0.02)), V((-0.2, -0.97, 0.0)))):
        dz = V((0, 0, adj["kasi_" + s]))
        _aim(pb["upper_arm_" + s], (up.normalized() + dz).normalized())
        _aim(pb["forearm_" + s], (lo.normalized() + dz).normalized())
        _turn(pb["hand_" + s], hand_frame(pb["hand_" + s].bone, h, V((0, 0, 1))))
        open_fingers(rig, s, (0.50, 0.42, 0.30))
    _turn(pb["neck"], Matrix.Rotation(0.18, 3, 'Y') @ Matrix.Rotation(-0.20, 3, 'X') @ pb["neck"].matrix.to_3x3())
    _turn(pb["head"], Matrix.Rotation(0.50, 3, 'Y') @ Matrix.Rotation(-0.06, 3, 'X') @ pb["head"].matrix.to_3x3())
    bpy.context.view_layer.update()


def settle_dead(B):
    """Laskee kuolleen maahan: paidan ja ihon alin kohta 8 mm maan alle (kangas ja sammal painuvat)."""
    B.dead_z, B.dead_adj = 0.12, {k + s: 0.0 for k in ("kasi_", "jalka_") for s in "LR"}
    limb = {}
    for key, objs, fam in (("kasi_", ("paita", "vartalo"), ("forearm", "hand", "finger1", "finger2", "finger3")), ("jalka_", ("jalat",), ("shin", "foot"))):
        for s in "LR":
            limb[key + s] = [(o, [v.index for v in o.data.vertices if sum(e.weight for e in v.groups if o.vertex_groups[e.group].name in [f + "_" + s for f in fam]) > 0.8]) for o in (B.objs[k] for k in objs)]
    low = {}
    for _ in range(6):
        dead_pose(B)
        pts = {o: skinned(o) for o in (B.objs["paita"], B.objs["vartalo"], B.objs["jalat"])}
        side = {i for o, ids in limb["kasi_L"] + limb["kasi_R"] if o is B.objs["paita"] for i in ids}
        B.dead_z -= min(c.z for i, c in enumerate(pts[B.objs["paita"]]) if i not in side) + 0.008
        low = {k: min(pts[o][i].z for o, ids in v for i in ids) for k, v in limb.items()}
        for k, z in low.items():
            B.dead_adj[k] -= (z + 0.004) * (1.6 if k[0] == "k" else 1.0)
    dead_pose(B)
    return {k: round(z, 3) for k, z in low.items()}


# ---------- helman simulointi ----------
def collider_mesh(B, keys):
    """Törmäyskappale: annetut osat yhtenä verkkona, luuranko mukana."""
    co, faces, w, base = [], [], [], 0
    for o in [B.objs[k] for k in keys]:
        names = [g.name for g in o.vertex_groups]
        for v in o.data.vertices:
            co.append(v.co.copy())
            w.append({names[e.group]: e.weight for e in v.groups})
        faces += [tuple(i + base for i in p.vertices) for p in o.data.polygons]
        base += len(o.data.vertices)
    me = bpy.data.meshes.new("_col")
    me.from_pydata(co, [], faces)
    ob = bpy.data.objects.new("_col", me)
    bpy.context.scene.collection.objects.link(ob)
    for i, d in enumerate(w):
        for g, x in d.items():
            (ob.vertex_groups.get(g) or ob.vertex_groups.new(name=g)).add([i], x, 'REPLACE')
    ob.parent = B.rig
    ob.modifiers.new("Armature", 'ARMATURE').object = B.rig
    return ob


def cloth_sim(B, frames, sample, ground=False, pin_rows=3, stiff=1.0):
    """Simuloi helman luurangon nykyisen leikkeen mukana ja palauttaa {ruutu: verteksit} ruuduille sample."""
    sc = bpy.context.scene
    ob, n = B.objs["helma"], B.info["n"]
    fem = "housut" not in B.objs                                 # naisella yksi yhtenäinen jalka: kahden sisäkkäisen pinnan väliin jäävä kangas tarttuu
    cols = [] if fem else [collider_mesh(B, ["housut", "kaareet", "kengat"])]
    body = bpy.data.objects["BODY_" + B.name.upper()]             # lantio ja reidet ilman käsiä (naisella ei ole housuja)
    nm = [g.name for g in body.vertex_groups]
    b2 = body.copy()
    b2.data = body.data.copy()
    bm = bmesh.new()
    bm.from_mesh(b2.data)
    dl = bm.verts.layers.deform.verify()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if sum(x for g, x in v[dl].items() if nm[g].rsplit("_", 1)[0] in ARM) > 0.1 or v.co.z > B.waist_z + 0.22], context='VERTS')
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * (0.021 if fem else 0.010)
    bm.to_mesh(b2.data)
    bm.free()
    sc.collection.objects.link(b2)
    cols.append(b2)
    if ground:
        gm, gb = bpy.data.meshes.new("_gnd"), bmesh.new()
        bmesh.ops.create_cube(gb, size=1.0, matrix=Matrix.Translation((0, 0, -0.10)) @ Matrix.Diagonal((3, 3, 0.2, 1)))
        bmesh.ops.subdivide_edges(gb, edges=gb.edges, cuts=8, use_grid_fill=True)
        gb.to_mesh(gm)
        gb.free()
        cols.append(bpy.data.objects.new("_gnd", gm))
        sc.collection.objects.link(cols[-1])
    for c in cols:
        c.modifiers.new("c", 'COLLISION')
        c.collision.thickness_outer, c.collision.thickness_inner, c.collision.cloth_friction, c.collision.damping = 0.006, 0.02, 1.0, 0.2
    cl = ob.copy()
    cl.data = ob.data.copy()
    cl.name = "_cloth"
    sc.collection.objects.link(cl)
    if cl.data.shape_keys:
        cl.shape_key_clear()
    vg = cl.vertex_groups.new(name="_pin")
    for i in range(len(cl.data.vertices)):
        if i // n <= pin_rows:
            vg.add([i], 1.0 if i // n < pin_rows else 0.5, 'REPLACE')
    md = cl.modifiers.new("cloth", 'CLOTH')
    st, cs = md.settings, md.collision_settings
    st.quality, st.mass, st.air_damping = 14, 0.30, 2.5
    st.tension_stiffness = st.compression_stiffness = 22 * stiff
    st.shear_stiffness, st.bending_stiffness = 7 * stiff, 0.35 * stiff
    st.tension_damping = st.compression_damping = st.shear_damping = 8
    st.bending_damping = 0.8
    st.vertex_group_mass, st.pin_stiffness = "_pin", 4.0
    cs.collision_quality, cs.distance_min, cs.use_self_collision = 8, 0.005, False
    sc.frame_start, sc.frame_end = 1, frames
    md.point_cache.frame_start, md.point_cache.frame_end = 1, frames
    out = {}
    for fr in range(1, frames + 1):
        sc.frame_set(fr)
        if fr in sample:
            out[fr] = skinned(cl)
    for o in cols + [cl]:
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.meshes.remove(me)
    return out


def smooth_grid(co, info, k=0.30, lock=3):
    n, m = info["n"], info["rivit"]
    q = list(co)
    for j in range(lock, m):
        for i in range(n):
            nb = [co[j * n + (i + 1) % n], co[j * n + (i - 1) % n], co[(j - 1) * n + i]] + ([co[(j + 1) * n + i]] if j < m - 1 else [])
            q[j * n + i] = co[j * n + i].lerp(sum(nb, V()) / len(nb), k)
    return q


def inv_skin(ob, rig, target, idx):
    """Muotoavaimen paikat: käänteinen painotus luurangon nykyisessä asennossa."""
    names = [g.name for g in ob.vertex_groups]
    M = {b.name: np.array(rig.pose.bones[b.name].matrix @ b.matrix_local.inverted()) for b in rig.data.bones}
    out = []
    for i, c in zip(idx, target):
        acc, s = np.zeros((4, 4)), 0.0
        for e in ob.data.vertices[i].groups:
            acc += M[names[e.group]] * e.weight
            s += e.weight
        out.append(V((np.linalg.inv(acc / s) @ np.array((*c, 1.0)))[:3]))
    return out


def leg_tree(B):
    """Jalkojen todellinen pinta nykyisessä asennossa: housut ja kääreet sekä vartalon reidet ja lantio."""
    body = bpy.data.objects["BODY_" + B.name.upper()]
    if not hasattr(B, "leg_ids"):
        nm = [g.name for g in body.vertex_groups]
        B.leg_ids = {v.index for v in body.data.vertices if sum(e.weight for e in v.groups if nm[e.group].rsplit("_", 1)[0] in LEG or nm[e.group] == "hips") > 0.5}
    co, fs, base = [], [], 0
    for o, ok in [(B.objs[k], None) for k in ("housut", "kaareet") if k in B.objs] + [(body, B.leg_ids)]:
        pts = skinned(o)
        co += pts
        fs += [tuple(i + base for i in p.vertices) for p in o.data.polygons if ok is None or all(i in ok for i in p.vertices)]
        base += len(pts)
    return BVHTree.FromPolygons(co, fs)


def push_grid(co, info, tree, gap, lock=2, maxd=0.07):
    """Siirtää helman verteksit jalkojen pinnan ulkopuolelle (gap metriä). Palauttaa (siirretyt, syvin painuma)."""
    moved, worst = 0, 0.0
    for i in range(lock * info["n"], len(co)):
        q, nn, _, d = tree.find_nearest(co[i])
        if q is None or d > maxd:
            continue
        sd = (co[i] - q).dot(nn)
        if sd < gap:
            worst = min(worst, sd)
            co[i] = co[i] + nn * (gap - sd)
            moved += 1
    return moved, worst


def leg_points(B):
    return [c for k in ("housut", "kaareet") if k in B.objs for c in skinned(B.objs[k])]


def cover_legs(B, co, gap=0.006, it=12):
    """Siirtää helmaa kohdista, joissa jalan verteksi on helman tahkon ulkopuolella (tahkojen välistä pistävä polvi)."""
    n, fs = B.info["n"], grid_quads(B.info)
    legs = leg_points(B)
    for _ in range(it):
        tree, mv, cnt = BVHTree.FromPolygons(co, fs), {}, 0
        nr = grid_normals(co, B.info)
        for c in legs:
            q, _, i, d = tree.find_nearest(c)
            if q is None or d > 0.09:
                continue
            ids = fs[i]
            nn = sum((nr[j] for j in ids), V()).normalized()
            s = (c - q).dot(nn) + gap
            if s > 0 and (s > 0.5 * d):
                cnt += 1
                for j in ids:
                    if j >= 2 * n and s > mv.get(j, (0,))[0]:
                        mv[j] = (s, nn)
        for j, (s, nn) in mv.items():
            co[j] = co[j] + nn * s
        if not cnt:
            break


def grid_quads(info):
    n, m = info["n"], info["pohja"] or info["rivit"]
    return [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(m - 1) for k in range(n)]


def bake_idle_skirt(B):
    """Seisomisen muotoavain: lepopainojen antama muoto, josta jalat on puskettu helman sisään."""
    idle_pose(B, 0.0)
    set_keys(B, "rest")
    pts = skinned(B.objs["helma"])
    tree = leg_tree(B)
    for _ in range(3):
        pts = smooth_grid(pts, B.info, 0.2)
        push_grid(pts, B.info, tree, B.gap)
    cover_legs(B, pts)
    add_key(B.objs["helma"], "seisoo", inv_skin(B.objs["helma"], B.rig, pts, range(len(pts))))
    key_layers(B, "seisoo", pts)


def add_key(ob, name, pts):
    if not ob.data.shape_keys:
        ob.shape_key_add(name="Basis")
    kb = ob.data.shape_keys.key_blocks.get(name) or ob.shape_key_add(name=name)
    for i, c in enumerate(pts):
        kb.data[i].co = c
    kb.value = 0.0


def key_layers(B, name, posed):
    """Sama muoto päällyskerroksiin (liivin lieve, esiliina): helman pinnasta normaalin suuntaan d metriä."""
    nrm = grid_normals(posed, B.info)
    for key, (pairs, d) in B.layers.items():
        pairs = sorted(pairs)
        add_key(B.objs[key], name, inv_skin(B.objs[key], B.rig, [posed[i] + nrm[i] * d for _, i in pairs], [v for v, _ in pairs]))


def bake_walk_skirt(B):
    """Kävelyn muotoavaimet. Simuloidaan viisi sykliä ja otetaan kahden viimeisen keskiarvo; alun ja lopun ero jaetaan avaimille."""
    n, K = B.walk["n"], WALK_K
    stiff = 1.8 if B.S["sukupuoli"] == "f" else 1.0
    B.rig.animation_data_create().action = bpy.data.actions["_sim"]
    last = 1 + LEAD + n * 4
    ks = [(last + c * n) + n * k / K for c in (-1, 0) for k in range(K + 1)]
    res = cloth_sim(B, last + n + 1, {int(math.floor(x)) for x in ks} | {int(math.ceil(x)) for x in ks}, stiff=stiff)
    def one(x):
        a, b = int(math.floor(x)), int(math.ceil(x))
        return res[a] if a == b else [p.lerp(q, x - a) for p, q in zip(res[a], res[b])]
    at = lambda x: [(p + q) / 2 for p, q in zip(one(x), one(x - n))]             # kahden viimeisen syklin keskiarvo
    start, end, stat = at(last), at(last + n), []
    err = max((a - b).length for a, b in zip(start, end))
    B.rig.animation_data_clear()
    for k in range(K):
        pts = [p + (b - a) * (0.5 - k / K) for p, a, b in zip(at(last + n * k / K), start, end)]
        pose_at(B, "walk", k / K)
        tree = leg_tree(B)
        for it in range(3):
            pts = smooth_grid(pts, B.info)
            mv = push_grid(pts, B.info, tree, B.gap)
            if it == 0:
                stat.append(mv[1])
        cover_legs(B, pts)
        add_key(B.objs["helma"], f"kavely_{k}", inv_skin(B.objs["helma"], B.rig, pts, range(len(pts))))
        key_layers(B, f"kavely_{k}", pts)
    return {"silmukkaero_mm": round(err * 1000, 1), "painuma_ennen_mm": round(min(stat) * 1000, 1)}


def bake_dead_skirt(B):
    B.rig.animation_data_clear()
    dead_pose(B)
    res = cloth_sim(B, 110, {110}, ground=True, pin_rows=2, stiff=0.6)[110]
    dead_pose(B)
    tree = leg_tree(B)
    for _ in range(3):
        res = smooth_grid(res, B.info, lock=2)
        push_grid(res, B.info, tree, B.gap * 0.7, lock=1)
        for c in res:
            c.z = max(c.z, 0.004)
    add_key(B.objs["helma"], "kuollut", inv_skin(B.objs["helma"], B.rig, res, range(len(res))))
    key_layers(B, "kuollut", res)


def walk_weights(t, K=WALK_K):
    x = (t % 1.0) * K
    i = int(math.floor(x)) % K
    f = x - math.floor(x)
    w = [0.0] * K
    w[i] += 1 - f
    w[(i + 1) % K] += f
    return w


def set_keys(B, kind, t=0.0):
    w = walk_weights(t) if kind == "walk" else [0.0] * WALK_K
    for k in ["helma"] + list(B.layers):
        ks = B.objs[k].data.shape_keys
        for kb in (ks.key_blocks if ks else ()):
            if kb.name.startswith("kavely_"):
                kb.value = w[int(kb.name[7:])]
            elif kb.name in ("kuollut", "seisoo"):
                kb.value = 1.0 if kind == {"kuollut": "dead", "seisoo": "idle"}[kb.name] else 0.0


def pose_at(B, kind, t, staff=True):
    if kind == "walk":
        walk_pose(B, t, staff)
    elif kind == "idle":
        idle_pose(B, t, staff)
    else:
        dead_pose(B)
    set_keys(B, kind, t)
    bpy.context.view_layer.update()


# ---------- varusteiden heilunta ----------
def gear_angles(kind):
    """Vapaa heilunta ennen törmäyksiä: luu -> (eteen/taakse, ulos) radiaaneina vaiheessa t."""
    if kind == "walk":
        return lambda t: {"pussi_1": (0.10 * math.sin(TAU * (t - 0.30)), 0.03 + 0.03 * math.sin(2 * TAU * (t - 0.1))),
                          "pussi_2": (-0.12 * math.sin(TAU * (t - 0.32)), 0.03 + 0.04 * math.sin(2 * TAU * (t - 0.12))),
                          "puukko": (-0.07 * math.sin(TAU * (t - 0.28)), 0.02 + 0.015 * math.sin(2 * TAU * t))}
    if kind == "idle":
        return lambda t: {g: (0.010 * math.sin(TAU * t + i), 0.0) for i, g in enumerate(("pussi_1", "pussi_2", "puukko"))}
    return lambda t: {}


def apply_gear(B, ang):
    """Kääntää heiluvat luut: pitch hahmon sivuakselin ja ulos vyön tangentin ympäri. Lantion kallistus kumotaan suurelta
    osin, koska esineet riippuvat pystyssä."""
    pb = B.rig.pose.bones
    for g, (a, o) in ang.items():
        if g not in pb:
            continue
        b, par = pb[g], pb[EXTRA[g]]
        HR = (par.matrix @ par.bone.matrix_local.inverted()).to_3x3()
        piv = b.bone.head_local
        out = V((piv.x, piv.y - 0.02, 0)).normalized()
        lean = HR.to_euler()
        hang = Matrix.Rotation(-lean.x * 0.8, 3, 'X') @ Matrix.Rotation(-lean.y * 0.8, 3, 'Y')
        _turn(b, hang @ HR @ Matrix.Rotation(-o, 3, V((-out.y, out.x, 0))) @ Matrix.Rotation(a, 3, 'X') @ b.bone.matrix_local.to_3x3())


def reppu_pose(B, kind, t):
    """Kontti viivästyy hieman selän liikkeestä: pieni pystyliike ja keinunta."""
    if kind != "walk":
        return
    b = B.rig.pose.bones["reppu"]
    z = -0.0030 - 0.0045 * math.cos(2 * TAU * (t - 0.20))
    p, r = 0.006 * math.sin(2 * TAU * (t - 0.1)), 0.016 * math.sin(TAU * (t - 0.22))
    M = b.matrix.copy()
    b.matrix = Matrix.Translation(M.translation + V((0, 0.0, z))) @ Matrix.Rotation(r, 4, 'Y') @ Matrix.Rotation(-p, 4, 'X') @ M.to_3x3().to_4x4()
    bpy.context.view_layer.update()


def kori_pose(B, kind, t):
    """Kori riippuu kädestä pystyssä ja heilahtaa hieman käden jäljessä; pitkä sivu kulkusuuntaan."""
    if "kori" not in B.rig.pose.bones or kind == "dead":
        return
    b = B.rig.pose.bones["kori"]
    a = 0.11 * math.sin(TAU * (t - 0.30)) if kind == "walk" else 0.010 * math.sin(TAU * t)
    s = 0.03 * math.sin(2 * TAU * (t - 0.1)) if kind == "walk" else 0.0
    F = Matrix(((0, 1, 0), (-1, 0, 0), (0, 0, 1)))
    _turn(b, Matrix.Rotation(a, 3, 'X') @ Matrix.Rotation(s, 3, 'Y') @ F @ B.mounts["kasikori"].to_3x3().transposed() @ b.bone.matrix_local.to_3x3())


def gear_verts(B):
    """Kunkin vyöesineen verteksit: luu -> (objekti, numerot)."""
    out = {}
    for key in ("pussit", "puukko"):
        o = B.objs[key]
        nm = [g.name for g in o.vertex_groups]
        for v in o.data.vertices:
            out.setdefault(nm[max(v.groups, key=lambda e: e.weight).group], (o, []))[1].append(v.index)
    return out


def solid_tree(B, keys):
    """Annettujen osien pinta nykyisessä asennossa ilman hihoja."""
    co, fs, base = [], [], 0
    for k in keys:
        o = B.objs[k]
        pts, nm = skinned(o), [g.name for g in o.vertex_groups]
        arm = [sum(e.weight for e in v.groups if nm[e.group].rsplit("_", 1)[0] in ARM) > 0.3 for v in o.data.vertices]
        co += pts
        fs += [tuple(i + base for i in p.vertices) for p in o.data.polygons if not any(arm[i] for i in p.vertices)]
        base += len(pts)
    return BVHTree.FromPolygons(co, fs)


def fit_gear(B, kind, frames):
    """Ratkaisee joka ruudulle ulospäin kallistuksen, jolla esine pysyy helman ulkopuolella, ja silottaa sen silmukaksi.
    Palauttaa funktion t -> kulmat."""
    base, gv = gear_angles(kind), gear_verts(B)
    need = {g: [] for g in gv}
    for fr in range(frames):
        t = fr / frames
        pose_at(B, kind, t)
        tree, ang = solid_tree(B, ["helma"] + list(B.layers)), base(t)
        for g, (o, ids) in gv.items():
            a, lo = ang.get(g, (0.0, 0.0))
            for _ in range(5):
                apply_gear(B, {g: (a, lo)})
                pts, piv, worst = skinned(o), B.rig.pose.bones[g].head, 0.0
                for i in ids:
                    c = pts[i]
                    if piv.z - c.z < 0.025:
                        continue
                    q, nn, _, d = tree.find_nearest(c)
                    if q is not None and d < 0.10 and (c - q).dot(nn) < 0.003:
                        worst = max(worst, (0.003 - (c - q).dot(nn)) / (piv.z - c.z))
                if worst < 0.004:
                    break
                lo += min(0.35, worst * 1.05)
            need[g].append(lo)
    fit = {}
    for g, v in need.items():
        n = len(v)
        top = [max(v[(i + d) % n] for d in (-1, 0, 1)) for i in range(n)]
        for _ in range(4):
            top = [(top[i - 1] + 2 * top[i] + top[(i + 1) % n]) / 4 for i in range(n)]
        fit[g] = [max(a, b) for a, b in zip(top, v)]
    def fn(t):
        x = (t % 1.0) * frames
        i, f = int(x) % frames, x - int(x)
        ang = base(t)
        return {g: (ang.get(g, (0, 0))[0], fit[g][i] * (1 - f) + fit[g][(i + 1) % frames] * f) for g in fit}
    fn.fit = {g: (round(min(v), 3), round(max(v), 3)) for g, v in fit.items()}
    return fn


def fit_arms(B, kind, frames):
    """Etsii riippuville käsille pienimmän ulospäin kallistuksen, jolla käsi, hihansuu ja kori eivät osu helmaan, vyöhön
    eivätkä vyöesineisiin."""
    paita, iho = B.objs["paita"], B.objs["vartalo"]
    def ids(o, s):
        nm, sg = [g.name for g in o.vertex_groups], 1 if s == "L" else -1
        return [v.index for v in o.data.vertices if v.co.x * sg > 0.15 and sum(e.weight for e in v.groups if nm[e.group].rsplit("_", 1)[0] in ("forearm", "hand", "finger1", "finger2", "finger3")) > 0.7]
    sel = {(o, s): ids(o, s) for o in (paita, iho) for s in "LR"}
    need = {"L": [], "R": []}
    cand = {s: B.arm0[s] for s in "LR"}
    for fr in range(frames):
        t = fr / frames
        val = {}
        for s in "LR":
            out = B.arm0[s] - 0.06
            for _ in range(16):
                B.arm_fit[(kind, s)] = out
                full_pose(B, kind, t, False)
                tree = solid_tree(B, [k for k in ("helma", "esiliina", "liivi_helma", "pussit", "puukko", "vyo") if k in B.objs])
                pts = [c for o in (paita, iho) for p in [skinned(o)] for c in [p[i] for i in sel[(o, s)]]]
                if s == "L" and "kasikori" in B.props:
                    M = bpy.data.objects["mount_kasikori"].matrix_world
                    pts += [M @ v.co for v in B.props["kasikori"].data.vertices]
                bad = False
                for c in pts:
                    q, nn, _, d = tree.find_nearest(c)
                    if q is not None and (d < 0.004 or d < 0.12 and (c - q).dot(nn) < -0.4 * d):
                        bad = True
                        break
                if not bad:
                    break
                out += 0.025
            val[s] = out
            need[s].append(out)
    for s in "LR":
        v = need[s]
        n = len(v)
        top = [max(v[(i + d) % n] for d in (-2, -1, 0, 1, 2)) for i in range(n)]
        for _ in range(6):
            top = [(top[i - 1] + 2 * top[i] + top[(i + 1) % n]) / 4 for i in range(n)]
        top = [max(a, b) for a, b in zip(top, v)]
        def fn(t, top=top, n=n):
            x = (t % 1.0) * n
            i, f = int(x) % n, x - int(x)
            return top[i] * (1 - f) + top[(i + 1) % n] * f
        B.arm_fit[(kind, s)] = fn
    return {s: (round(min(v), 2), round(max(v), 2)) for s, v in need.items()}


def full_pose(B, kind, t, staff=True):
    pose_at(B, kind, t, staff)
    if kind in B.gear:
        apply_gear(B, B.gear[kind](t))
    reppu_pose(B, kind, t)
    kori_pose(B, kind, t)


# ---------- leikkeet ----------
def key_pose(rig, fr, prev):
    for pb in rig.pose.bones:
        q = pb.rotation_quaternion.copy()
        if pb.name in prev and prev[pb.name].dot(q) < 0:
            q.negate()
            pb.rotation_quaternion = q
        prev[pb.name] = q.copy()
        pb.keyframe_insert("rotation_quaternion", frame=fr)
        if pb.name in ("hips", "reppu"):
            pb.keyframe_insert("location", frame=fr)


def make_action(B, name, n, fn, step=1):
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    B.rig.animation_data_create().action = act
    prev = {}
    for fr in range(0, n + 1, step):
        fn((fr % n) / n)
        key_pose(B.rig, fr, prev)
    B.rig.animation_data.action = None
    return act


def sim_action(B):
    """Simulointia varten viisi kävelysykliä peräkkäin ruudusta 1."""
    n = B.walk["n"]
    old = bpy.data.actions.get("_sim")
    if old:
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new("_sim")
    act.use_fake_user = True
    B.rig.animation_data_create().action = act
    prev, Q = {}, []
    for fr in range(n):
        walk_pose(B, fr / n)
        Q.append({pb.name: (pb.rotation_quaternion.copy(), pb.location.copy()) for pb in B.rig.pose.bones})
    one = Matrix.Identity(3).to_quaternion()
    for fr in range(LEAD + n * 5 + 3):
        k = smoothstep(4, LEAD, fr)                              # alku seisovasta lepoasennosta: kangas ei jää jalkojen väliin
        for pb in B.rig.pose.bones:
            q, loc = Q[(fr - LEAD) % n][pb.name]
            pb.rotation_quaternion, pb.location = one.slerp(q, k) if q.dot(one) >= 0 else one.slerp(-q, k), loc * k
        key_pose(B.rig, fr + 1, prev)
    B.rig.animation_data.action = None


def animate(B):
    """Koko liike: kävely, seisominen ja kuolinasento. Palauttaa mittaukset."""
    bpy.context.scene.render.fps = 30
    rig = B.rig
    B.walk = dict(WALKS[B.name])
    B.legk = rig.data.bones["thigh_L"].head_local.z / 0.93
    B.armk = (rig.data.bones["upper_arm_R"].length + rig.data.bones["forearm_R"].length) / 0.565
    B.arm0, B.arm_fit = {"L": 0.20, "R": 0.20}, {}
    B.gap = 0.007
    B.waist_z = rig.data.bones["hips"].head_local.z
    B.gear = {}
    if "kavelysauva" in B.props:
        B.staff_down = -min(v.co.z for v in B.props["kavelysauva"].data.vertices)
    measure_hands(rig)
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    r = {"maa": settle_dead(B)}
    bake_dead_skirt(B)
    sim_action(B)
    r["helma"] = bake_walk_skirt(B)
    bake_idle_skirt(B)
    n = B.walk["n"]
    B.gear = {"walk": fit_gear(B, "walk", n), "idle": fit_gear(B, "idle", 8)}
    r["kallistus"] = {k: g.fit for k, g in B.gear.items()}
    r["kadet"] = {"walk": fit_arms(B, "walk", n), "idle": fit_arms(B, "idle", 6)}
    B.clips = {"kavely": ("walk", n, True), "seisoo": ("idle", 180, True), "kuollut": ("dead", 30, False)}
    if "kavelysauva" in B.props:
        B.clips.update({"kavely_vapaa": ("walk", n, False), "seisoo_vapaa": ("idle", 180, False)})
    for nm, (kind, fr, st) in B.clips.items():
        make_action(B, nm, fr, lambda t, kind=kind, st=st: full_pose(B, kind, t, st), step={"walk": 1, "idle": 6, "dead": 30}[kind])
    reset_pose(rig)
    set_keys(B, "rest")
    return r

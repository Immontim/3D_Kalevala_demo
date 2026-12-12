"""Kyläläisten yhteiset leikkeet (omistajan toive 2026-12-12: keskustelu ja markkinat elävämmiksi, pöytään istuminen
ja syöminen). Leikkeet tehdään suoraan kyläläisten luurankoon (`RIG` miehille, `RIG_F` naisille, 23 luuta), joten sama
leike käy kaikille saman lepoasennon hahmoille: villagers, smithfolk, marketfolk (miehet) ja villagers_f, marketfolk_f
(naiset). Runolaulaja, Pohjan soturit ja matkaväki on muotoiltu (`reshape`), joten niille leike pitää tarkistaa erikseen.

Tulos: `assets/folk_clips_m.glb` ja `assets/folk_clips_f.glb`. Tiedostossa on vain luuranko ja leikkeet, ei verkkoa:
peli soittaa leikkeen hahmon omaan luurankoon luiden nimillä. 30 fps, juuri paikallaan (origo maassa, kasvot -Y).

Leikkeet (s = silmukka, k = kertaliike):
  seisoo 8 s s       painonsiirto jalalta toiselle, hengitys, katse liikkuu. Mies kädet sivuilla, nainen kädet edessä.
  puhe_a 4 s s       selittää oikealla kädellä, kämmen ylös; toinen käsi levossa.
  puhe_b 4 s s       molemmat kädet: levittää kädet ja kohauttaa, sitten "pallo" käsien välissä.
  puuskassa 6 s s    kädet puuskassa, paino toisella jalalla (kuuntelee).
  kumarrus 2,4 s k   tervehdys: kumartaa, oikea käsi rinnalla.
  nauru 2,6 s k      nauraa pää takana, sitten käsi vatsalla.
  istuutuu 2,0 s k   seisovasta (seisoo, ruutu 0) penkille pöydän ääreen; jalat siirtyvät lopuksi pöydän alle.
  istuu_poyta 6 s s  istuu, kyynärvarret pöydällä.
  syo 6 s s          ottaa ruokaa pöydältä oikealla kädellä, vie suuhun ja pureskelee.
  nousee 1,8 s k     käänteinen istuutumiselle; päättyy seisoo-leikkeen ruutuun 0.

Pöytä ja penkki ovat `household.py`:n mitoissa: pöytälevyn pinta 0,76 m, penkin istuinpinta 0,44 m. Istumaleikkeissä
juuri on kohdassa, jossa hahmo seisoo selkä penkkiin päin: penkin keskilinja `SEAT_BACK` juuren takana ja pöydän
reuna `TABLE_EDGE` juuren edessä (penkin keskilinjasta pöydän reunaan 0,37 m, kuten household.py:n kattauksessa).

Ajo (taustalla, characters.blend-kopiolla; noin minuutti):
  blender --background chars_kopio.blend --python folk_clips.py
  ympäristömuuttuja KALEVALA_ASSETS_OUT = vientikansio (oletus pääkansion assets). Tulostaa mittaukset (CHECK-rivit).
"""
import bpy, math, os
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree

FPS = 30
OUT = os.environ.get("KALEVALA_ASSETS_OUT", r"C:\Data\3D Kalevala\assets")
SEXES = {
    "m": {"rig": "RIG", "check": ["char_tietaja", "char_hero"]},
    "f": {"rig": "RIG_F", "check": ["char_emanta", "char_jousineito"]},
}
BENCH_H, TABLE_H = 0.44, 0.76        # household.py: penkin istuinpinta ja pöytälevyn pinta
SEAT_BACK = 0.20                     # penkin keskilinja seisovan juuren takana (m)
TABLE_EDGE = 0.17                    # pöydän reuna seisovan juuren edessä (m)
HIPS_BACK = 0.16                     # istuessa lantio siirtyy taakse (penkin etupuolelle, ei keskelle)
FINGER_ANG = (1.25, 1.5, 0.9)        # sormien täysi avaus nyrkistä (char_rig.py)
BULGE = 0.26                         # siirtymän kaari (m, kun kaksi kohdetta painaa puolet kumpikin)
TWIST_SHARE = 0.85                   # ranteen kierrosta kyynärvarrelle: leveä hihansuu ei kierry ranteessa
ARM_BONES = ("upper_arm", "forearm", "hand", "finger1", "finger2", "finger3")

PALM = {}
SH = {}                              # olkapään (upper_arm-luun pää) lepopaikka
SEAT_DZ = {"m": -0.30, "f": -0.32}   # lantion lasku istuessa; sovitetaan mittaamalla (fit_seat)


# ---------- perustyökalut ----------
def upd():
    bpy.context.view_layer.update()


def reset(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)
    upd()


def rot(pitch=0.0, yaw=0.0, roll=0.0):
    """Kierto maailman akseleilla: pitch + = kumartuu eteen (-Y), yaw + = kääntyy omalle vasemmalle, roll + = kallistuu vasemmalle."""
    return Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(roll, 3, 'Y') @ Matrix.Rotation(pitch, 3, 'X')


def turn(pb, R3):
    pb.matrix = Matrix.Translation(pb.head.copy()) @ R3.to_4x4()
    upd()


def aim(pb, d, twist=0.0):
    b = pb.bone
    rest = (b.tail_local - b.head_local).normalized()
    turn(pb, Matrix.Rotation(twist, 3, d) @ rest.rotation_difference(d).to_matrix() @ b.matrix_local.to_3x3())


def ik(rig, up, low, target, pole):
    a, b = rig.pose.bones[up], rig.pose.bones[low]
    A = a.head.copy()
    l1, l2 = a.bone.length, b.bone.length
    d = target - A
    L = min(d.length, (l1 + l2) * 0.999)
    d.normalize()
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    p = (pole - d * pole.dot(d)).normalized()
    J = A + d * x + p * math.sqrt(max(0.0, l1 * l1 - x * x))
    return (J - A).normalized(), (A + d * L - J).normalized()


def hand_frame(bone, fingers, palm):
    a = (bone.tail_local - bone.head_local).normalized()
    n = PALM[bone.name[-1]]
    n = (n - a * n.dot(a)).normalized()
    f = fingers.normalized()
    q = (palm - f * palm.dot(f)).normalized()
    M0 = Matrix((a, n, a.cross(n))).transposed()
    M1 = Matrix((f, q, f.cross(q))).transposed()
    return M1 @ M0.transposed() @ bone.matrix_local.to_3x3()


def measure(rig):
    for s in "LR":
        h, f = rig.data.bones["hand_" + s], rig.data.bones["finger2_" + s]
        a = (h.tail_local - h.head_local).normalized()
        n = f.tail_local - h.tail_local
        PALM[s] = (n - a * n.dot(a)).normalized()
        SH[s] = rig.data.bones["upper_arm_" + s].head_local.copy()


def dirv(d, sg):
    """(ulos omalle puolelle, eteen, ylös) -> Blenderin suunta."""
    return V((d[0] * sg, -d[1], d[2]))


# ---------- asennot ----------
# Asento P: "hips" (ulos vasemmalle, eteen, ylös) siirto, "hrot" (pitch, yaw, roll), "spine"/"chest"/"neck"/"head" kierrot,
# "foot_L"/"foot_R" (ulos, eteen, ylös, kantapään nosto), "knee" ulospäin suunta, ja kädet "arm_L"/"arm_R":
# lista [(paino, käsi)], käsi = {"frame": chest | shoulder | world, "w": ranteen paikka, "fingers", "palm", "elbow",
# "open"}. chest = olkapään lepopaikasta rinnan mukana, shoulder = olkapään nykypaikasta maailman suunnissa
# (riippuva käsi), world = juuren kehyksessä (pöytä). Suunnat ovat (ulos, eteen, ylös).

def lerp(a, b, k):
    if isinstance(a, (int, float)):
        return a + (b - a) * k
    if isinstance(a, tuple):
        return tuple(lerp(x, y, k) for x, y in zip(a, b))
    return b if k > 0.5 else a


def mix(P0, P1, k):
    """Asentojen välinen sekoitus: vartalo lineaarisesti, kädet ratkaistaan molemmista ja painotetaan."""
    k = max(0.0, min(1.0, k))
    out = {}
    for key in set(P0) | set(P1):
        a, b = P0.get(key), P1.get(key)
        if key.startswith("arm_"):
            out[key] = [(w * (1 - k), h) for w, h in a] + [(w * k, h) for w, h in b]
        elif a is None or b is None:
            base = a if a is not None else b
            zero = tuple(0.0 for _ in base) if isinstance(base, tuple) else 0.0
            out[key] = lerp(a if a is not None else zero, b if b is not None else zero, k)
        else:
            out[key] = lerp(a, b, k)
    return out


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def bump(t, a, b, c, d):
    """0 ennen a:ta, nousee a..b, 1 välillä b..c, laskee c..d."""
    if t <= a or t >= d:
        return 0.0
    if t < b:
        return ease((t - a) / (b - a))
    if t <= c:
        return 1.0
    return 1.0 - ease((t - c) / (d - c))


def delta(rig, name):
    pb, b = rig.pose.bones[name], rig.data.bones[name]
    return pb.matrix @ b.matrix_local.inverted()


def resolve_hand(rig, s, sg, H):
    fr = H.get("frame", "chest")
    if fr == "chest":
        D = delta(rig, "chest")
        w = D @ (SH[s] + dirv(H["w"], sg))
        R = D.to_3x3()
    elif fr == "shoulder":
        w = rig.pose.bones["upper_arm_" + s].head + dirv(H["w"], sg)
        R = Matrix.Identity(3)
    else:
        w = V((H["w"][0] * sg, -H["w"][1], H["w"][2]))
        R = Matrix.Identity(3)
    return w, R @ dirv(H["fingers"], sg), R @ dirv(H["palm"], sg), R @ dirv(H.get("elbow", (0.7, -0.35, -0.3)), sg), H.get("open", 0.5)


def pose(rig, P):
    reset(rig)
    pbs, bones = rig.pose.bones, rig.data.bones
    hb = bones["hips"]
    hp = P.get("hips", (0.0, 0.0, 0.0))
    pbs["hips"].matrix = Matrix.Translation(hb.head_local + V((hp[0], -hp[1], hp[2]))) @ rot(*P.get("hrot", (0, 0, 0))).to_4x4() @ hb.matrix_local.to_3x3().to_4x4()
    upd()
    for n in ("spine", "chest", "neck", "head"):
        r = P.get(n)
        if r:
            pb = pbs[n]
            turn(pb, rot(*r) @ pb.matrix.to_3x3())
    for s, sg in (("L", 1), ("R", -1)):
        f = bones["foot_" + s]
        o = P.get("foot_" + s, (0.0, 0.0, 0.0, 0.0))
        an = f.head_local + V((o[0] * sg, -o[1], o[2]))
        kn = P.get("knee", 0.12)
        d1, d2 = ik(rig, "thigh_" + s, "shin_" + s, an, V((kn * sg, -1, 0.05)))
        aim(pbs["thigh_" + s], d1)
        aim(pbs["shin_" + s], d2)
        turn(pbs["foot_" + s], Matrix.Rotation(-o[3], 3, 'X') @ f.matrix_local.to_3x3())
    for s, sg in (("L", 1), ("R", -1)):
        hands = [(w, h) for w, h in P["arm_" + s] if w > 1e-6]
        tot = sum(w for w, _ in hands)
        acc = [V(), V(), V(), V(), 0.0]
        for w, h in hands:
            r = resolve_hand(rig, s, sg, h)
            for i in range(4):
                acc[i] += r[i] * (w / tot)
            op = r[4] if isinstance(r[4], tuple) else (r[4],) * 3
            acc[4] = tuple((acc[4][j] if acc[4] else 0.0) + op[j] * (w / tot) for j in range(3))
        wrist, fingers, palm, elbow, opn = acc
        # Siirtymässä kohteesta toiseen ranne kiertää vartalon edestä ja sivulta, ei läpi.
        spread = 1.0 - sum((w / tot) ** 2 for w, _ in hands)
        if spread > 1e-4:
            wrist = wrist + delta(rig, "chest").to_3x3() @ dirv((0.5, 0.85, 0.3), sg).normalized() * (BULGE * spread)
        for i, a in enumerate(FINGER_ANG):
            pbs[f"finger{i + 1}_{s}"].rotation_quaternion = Matrix.Rotation(a * opn[i], 3, 'Z').to_quaternion()
        hand = pbs["hand_" + s]
        R = hand_frame(hand.bone, fingers, palm)
        for _ in range(2):
            d1, d2 = ik(rig, "upper_arm_" + s, "forearm_" + s, wrist, elbow)
            aim(pbs["upper_arm_" + s], d1)
            fb = pbs["forearm_" + s]
            aim(fb, d2)
            rel = fb.bone.matrix_local.to_3x3().transposed() @ hand.bone.matrix_local.to_3x3()
            q = (R @ (fb.matrix.to_3x3() @ rel).transposed()).to_quaternion()
            tw = 2 * math.atan2(V((q.x, q.y, q.z)).dot(d2), q.w)
            tw = (tw + math.pi) % (2 * math.pi) - math.pi
            aim(fb, d2, tw * TWIST_SHARE)
            turn(hand, R)
    upd()


# ---------- kädet ----------
def hang(swing=0.0, sex="m", out=0.095):
    """Riippuva käsi kyljellä: kämmen reittä kohti, sormet rennosti koukussa."""
    return {"frame": "shoulder", "w": (out, 0.045 + swing, -0.525 if sex == "m" else -0.545),
            "fingers": (0.04, 0.18, -1), "palm": (-1, 0.12, 0), "elbow": (0.5, -0.8, -0.2), "open": 0.5}


def clasp(s, br=0.0):
    """Naisen kädet edessä vatsan päällä, vasen oikean päällä (kuten pelin emännillä)."""
    if s == "L":
        return {"frame": "chest", "w": (-0.11, 0.34, -0.43 + br), "fingers": (-0.85, 0.12, -0.5), "palm": (-0.15, -1, 0.1),
                "elbow": (0.8, -0.5, -0.3), "open": (0.7, 0.75, 0.6)}
    return {"frame": "chest", "w": (-0.09, 0.30, -0.455 + br), "fingers": (-0.85, 0.08, -0.55), "palm": (-0.1, -1, 0.15),
            "elbow": (0.8, -0.5, -0.3), "open": (0.6, 0.6, 0.5)}


def arms(sex, br=0.0, swing=0.0):
    if sex == "f":
        return {"arm_L": [(1.0, clasp("L", br))], "arm_R": [(1.0, clasp("R", br))]}
    return {"arm_L": [(1.0, hang(swing, sex))], "arm_R": [(1.0, hang(-swing, sex))]}


# ---------- seisovat leikkeet (t = vaihe 0..1) ----------
def seisoo(t, sex):
    w = math.sin(2 * math.pi * t)
    br = math.sin(2 * math.pi * 2 * t)
    P = {"hips": (0.026 * w, 0.0, -0.006 * w * w), "hrot": (0.0, 0.03 * w, -0.045 * w),
         "spine": (0.004 * br, 0.0, 0.032 * w), "chest": (-0.012 * br, -0.02 * w, 0.018 * w),
         "neck": (0.0, 0.05 * math.sin(2 * math.pi * t + 1.2), 0.0),
         "head": (0.03 * math.sin(2 * math.pi * 2 * t + 0.5), 0.09 * math.sin(2 * math.pi * t + 1.0), -0.02 * w)}
    P.update(arms(sex, 0.004 * br, 0.008 * w))
    return P


def stand0(sex):
    return seisoo(0.0, sex)


def puhe_a(t, sex):
    br = math.sin(2 * math.pi * 2 * t)
    beat = math.sin(2 * math.pi * 4 * t)
    P = {"hips": (0.012, 0.0, 0.0), "hrot": (0.01, 0.02, -0.02),
         "spine": (0.03, 0.03, 0.015), "chest": (0.02 - 0.01 * br, -0.07 + 0.03 * math.sin(2 * math.pi * t), 0.0),
         "neck": (0.0, -0.04, 0.0), "head": (0.04 * beat, 0.06 * math.sin(2 * math.pi * t + 0.7), 0.04 * math.sin(2 * math.pi * t))}
    a = 2 * math.pi * t
    R = {"frame": "chest", "w": (0.10 + 0.06 * math.sin(a), 0.31 + 0.04 * math.sin(2 * a + 0.4), -0.235 + 0.05 * math.sin(2 * a) + 0.015 * beat),
         "fingers": (0.2 + 0.2 * math.sin(a), 1, 0.2 + 0.15 * math.sin(2 * a)), "palm": (-0.6, 0.1, 0.8),
         "elbow": (0.9, -0.2, -0.45), "open": (0.82, 0.88, 0.75)}
    P["arm_R"] = [(1.0, R)]
    P["arm_L"] = [(1.0, clasp("L") if sex == "f" else hang(0.0, sex))]
    if sex == "f":   # vasen käsi lepää vyötäröllä, kun oikea selittää
        P["arm_L"] = [(1.0, {"frame": "chest", "w": (-0.02, 0.27, -0.42), "fingers": (-0.7, 0.3, -0.5), "palm": (-0.4, -1, 0),
                             "elbow": (0.9, -0.3, -0.3), "open": (0.7, 0.7, 0.6)})]
    return P


def puhe_b(t, sex):
    # 0..0.45 kädet levälleen ja kohautus, 0.45..1 kädet lähekkäin "pallon" ympärillä, kaksi painotusta.
    spread = bump(t, 0.0, 0.18, 0.32, 0.5)
    ball = bump(t, 0.4, 0.55, 0.88, 1.0)
    beat = math.sin(2 * math.pi * 4 * t) * ball
    P = {"hips": (0.0, 0.0, 0.0), "hrot": (0.0, 0.0, 0.0),
         "spine": (0.02 - 0.03 * spread, 0.0, 0.0), "chest": (0.02 - 0.04 * spread, 0.0, 0.0),
         "neck": (0.0, 0.0, 0.0), "head": (-0.05 * spread + 0.04 * beat, 0.03 * math.sin(2 * math.pi * t), 0.08 * spread)}
    for s in "LR":
        open_ = {"frame": "chest", "w": (0.17, 0.28, -0.29 + 0.03 * spread), "fingers": (0.45, 0.9, 0.1), "palm": (-0.25, 0.25, 1),
                 "elbow": (0.8, -0.4, -0.5), "open": (0.9, 0.9, 0.8)}
        round_ = {"frame": "chest", "w": (-0.02, 0.33, -0.27 + 0.025 * beat), "fingers": (-0.25, 1, 0.25), "palm": (-1, 0.1, 0.15),
                  "elbow": (0.8, -0.3, -0.5), "open": (0.78, 0.85, 0.7)}
        rest = {"frame": "chest", "w": (0.05, 0.30, -0.34), "fingers": (-0.2, 0.9, -0.3), "palm": (-0.6, 0.1, 0.7),
                "elbow": (0.8, -0.4, -0.5), "open": (0.65, 0.7, 0.6)}
        wr = 1.0 - spread - ball
        P["arm_" + s] = [(spread, open_), (ball, round_), (max(0.0, wr), rest)]
    return P


def puuskassa(t, sex):
    br = math.sin(2 * math.pi * 2 * t)
    P = {"hips": (-0.022, 0.0, -0.004), "hrot": (0.0, -0.03, 0.04), "spine": (-0.01 + 0.004 * br, 0.0, -0.03),
         "chest": (-0.02 - 0.01 * br, 0.02, -0.012), "neck": (0.0, 0.04 * math.sin(2 * math.pi * t), 0.0),
         "head": (0.03 * math.sin(2 * math.pi * t + 0.3), 0.08 * math.sin(2 * math.pi * t + 1.5), 0.05),
         "foot_L": (0.02, 0.06, 0.0, 0.0)}
    d = 0.006 * br
    # Vasen kyynärvarsi alempana rinnan edessä, oikea sen päällä; kädet painuvat vastakkaisen olkavarren alle.
    P["arm_L"] = [(1.0, {"frame": "chest", "w": (-0.29, 0.30, -0.215 + d), "fingers": (-0.45, -0.55, -0.6), "palm": (-0.8, -0.3, 0.3),
                         "elbow": (1.0, -0.15, -0.5), "open": (0.55, 0.6, 0.5)})]
    P["arm_R"] = [(1.0, {"frame": "chest", "w": (-0.27, 0.34, -0.155 + d), "fingers": (-0.2, -0.6, -0.75), "palm": (-0.9, 0.2, 0.1),
                         "elbow": (1.0, -0.15, -0.4), "open": (0.7, 0.75, 0.6)})]
    return P


def kumarrus(t, sex):
    e = bump(t, 0.18, 0.42, 0.58, 0.92)
    h = bump(t, 0.04, 0.24, 0.78, 0.98)
    P = stand0(sex)
    P.update({"hips": (0.0, -0.035 * e, -0.008 * e), "hrot": (0.10 * e, 0.0, 0.0), "spine": (0.20 * e, 0.0, 0.0),
              "chest": (0.10 * e, 0.0, 0.0), "neck": (0.06 * e, 0.0, 0.0), "head": (0.14 * e, 0.0, 0.0)})
    heart = {"frame": "chest", "w": (-0.29, 0.30 if sex == "m" else 0.27, -0.20), "fingers": (-0.9, 0.05, 0.45), "palm": (0.0, -1, 0.0),
             "elbow": (0.9, -0.2, -0.6), "open": (0.92, 0.95, 0.85)}
    base = P["arm_R"]
    P["arm_R"] = [(w * (1 - h), x) for w, x in base] + [(h, heart)]
    if sex == "m":
        P["arm_L"] = [(1.0, hang(0.0, sex))]
    else:   # naisen vasen käsi laskeutuu kyljelle, kun oikea nousee rinnalle
        P["arm_L"] = [(w * (1 - h), x) for w, x in P["arm_L"]] + [(h, hang(0.0, sex))]
    return P


def nauru(t, sex):
    up = bump(t, 0.02, 0.15, 0.32, 0.48)
    fwd = bump(t, 0.38, 0.55, 0.82, 1.0)
    shake = math.sin(2 * math.pi * 12 * t) * bump(t, 0.06, 0.15, 0.8, 0.95)
    P = stand0(sex)
    P.update({"hips": (0.0, -0.01 * fwd, 0.0), "hrot": (-0.02 * up + 0.04 * fwd, 0.0, 0.0),
              "spine": (-0.04 * up + 0.06 * fwd + 0.012 * shake, 0.0, 0.0), "chest": (-0.05 * up + 0.07 * fwd + 0.02 * shake, 0.04 * fwd, 0.0),
              "neck": (-0.06 * up + 0.02 * fwd, 0.0, 0.0), "head": (-0.16 * up + 0.10 * fwd + 0.025 * shake, 0.05 * fwd, 0.06 * up)})
    belly = {"frame": "chest", "w": (-0.17, 0.35, -0.50), "fingers": (-0.95, 0.0, -0.1), "palm": (0.1, -1, 0.1),
             "elbow": (0.9, -0.3, -0.3), "open": (0.85, 0.9, 0.8)}
    k = bump(t, 0.25, 0.45, 0.9, 1.0)
    P["arm_R"] = [(w * (1 - k), x) for w, x in P["arm_R"]] + [(k, belly)]
    return P


# ---------- istuminen pöydän ääreen ----------
def seated(sex, br=0.0, look=(0.0, 0.0)):
    P = {"hips": (0.0, -HIPS_BACK, SEAT_DZ[sex]), "hrot": (-0.14, 0.0, 0.0), "spine": (0.16 + 0.004 * br, 0.0, 0.0),
         "chest": (0.10 - 0.012 * br, 0.0, 0.0), "neck": (0.02, look[1] * 0.4, 0.0), "head": (0.02 + look[0], look[1] * 0.6, 0.0),
         "foot_L": (0.02, 0.24, 0.0, 0.0), "foot_R": (0.02, 0.22, 0.0, 0.0), "knee": 0.15}
    for s in "LR":
        P["arm_" + s] = [(1.0, table_hand(s))]
    return P


def table_hand(s, dx=0.0, dy=0.0):
    """Kyynärvarsi pöydällä: ranne levyn päällä, kämmen alaspäin, sormet sisäänpäin."""
    y = TABLE_EDGE + 0.16 + dy
    return {"frame": "world", "w": (0.15 + dx, y, TABLE_H + 0.06), "fingers": (-0.55, 0.8, -0.12), "palm": (0.05, 0.0, -1),
            "elbow": (0.6, -0.2, -0.8), "open": (0.55, 0.6, 0.5)}


def istuu_poyta(t, sex):
    br = math.sin(2 * math.pi * 2 * t)
    look = (0.04 * math.sin(2 * math.pi * t + 0.4), 0.22 * math.sin(2 * math.pi * t))
    P = seated(sex, br, look)
    P["arm_L"] = [(1.0, table_hand("L", 0.0, 0.01 * math.sin(2 * math.pi * t)))]
    P["arm_R"] = [(1.0, table_hand("R", 0.01 * math.sin(2 * math.pi * t + 1), 0.0))]
    return P


def syo(t, sex):
    br = math.sin(2 * math.pi * 3 * t)
    reach = bump(t, 0.0, 0.12, 0.18, 0.32)
    mouth = bump(t, 0.2, 0.36, 0.5, 0.66)
    chew = math.sin(2 * math.pi * 14 * t) * (bump(t, 0.42, 0.5, 0.95, 1.0))
    lean = 0.09 * mouth + 0.05 * reach
    P = seated(sex, br, (0.06 * reach + 0.05 * mouth + 0.02 * chew, -0.05 * reach))
    P["spine"] = (P["spine"][0] + lean, 0.0, 0.0)
    P["head"] = (P["head"][0] + 0.06 * mouth + 0.015 * chew, P["head"][1], 0.0)
    grab = 1.0 - min(1.0, bump(t, 0.14, 0.2, 0.9, 0.97) * 1.0)
    bowl = {"frame": "world", "w": (-0.10, TABLE_EDGE + 0.30, TABLE_H + 0.07), "fingers": (0.2, 0.75, -0.6), "palm": (0.2, 0.3, -1),
            "elbow": (0.7, -0.2, -0.7), "open": (0.75, 0.85, 0.7)}
    # Ranne suun alapuolella ja edessä, sormet kohti suuta (pala sormien välissä).
    held = {"frame": "chest", "w": (-0.115, 0.235, 0.05), "fingers": (-0.75, 0.15, 0.65), "palm": (-0.3, -0.7, 0.6),
            "elbow": (0.6, -0.3, -0.8), "open": (0.25, 0.3, 0.3)}
    rest = table_hand("R", 0.0, 0.0)
    rest = dict(rest, open=(0.4, 0.45, 0.4))
    wr = max(0.0, 1.0 - reach - mouth)
    hand_bowl = dict(bowl, open=(0.75 * grab + 0.3 * (1 - grab),) * 3)
    P["arm_R"] = [(reach, hand_bowl), (mouth, held), (wr, rest)]
    return P


def istuutuu(t, sex):
    s0 = stand0(sex)
    s1 = istuu_poyta(0.0, sex)
    down = ease(t / 0.62)
    lean = bump(t, 0.05, 0.35, 0.45, 0.75)
    body = mix(s0, s1, down)
    body["spine"] = (body["spine"][0] + 0.28 * lean, body["spine"][1], body["spine"][2])
    body["head"] = (body["head"][0] - 0.12 * lean, body["head"][1], body["head"][2])
    # jalat: ensin paikallaan, sitten vasen ja oikea siirtyvät pöydän alle (nosto 4 cm)
    for s, a, b in (("L", 0.6, 0.8), ("R", 0.75, 0.95)):
        k = ease((t - a) / (b - a))
        lift = 0.04 * math.sin(math.pi * k) if 0 < k < 1 else 0.0
        f1 = s1["foot_" + s]
        body["foot_" + s] = (f1[0] * k, f1[1] * k, lift, 0.0)
    hands = ease((t - 0.12) / 0.5)
    for s in "LR":
        body["arm_" + s] = [(w * (1 - hands), h) for w, h in s0["arm_" + s]] + [(w * hands, h) for w, h in s1["arm_" + s]]
    return body


def nousee(t, sex):
    return istuutuu_back(1.0 - t, sex)


def istuutuu_back(t, sex):
    # Nousu ei ole aivan peilikuva: jalat vedetään ensin alle, sitten noustaan nojaten eteen.
    s0 = stand0(sex)
    s1 = istuu_poyta(0.0, sex)
    body = mix(s0, s1, ease(t / 0.62))
    lean = bump(t, 0.1, 0.32, 0.42, 0.62)
    body["spine"] = (body["spine"][0] + 0.32 * lean, body["spine"][1], body["spine"][2])
    body["head"] = (body["head"][0] - 0.12 * lean, body["head"][1], body["head"][2])
    for s, a, b in (("R", 0.66, 0.8), ("L", 0.8, 0.94)):
        k = ease((t - a) / (b - a))
        lift = 0.04 * math.sin(math.pi * k) if 0 < k < 1 else 0.0
        f1 = s1["foot_" + s]
        body["foot_" + s] = (f1[0] * k, f1[1] * k, lift, 0.0)
    hands = ease((t - 0.1) / 0.4)
    for s in "LR":
        body["arm_" + s] = [(w * (1 - hands), h) for w, h in s0["arm_" + s]] + [(w * hands, h) for w, h in s1["arm_" + s]]
    return body


CLIPS = [
    ("seisoo", seisoo, 8.0, True, 3), ("puhe_a", puhe_a, 4.0, True, 2), ("puhe_b", puhe_b, 4.0, True, 2),
    ("puuskassa", puuskassa, 6.0, True, 3), ("kumarrus", kumarrus, 2.4, False, 2), ("nauru", nauru, 2.6, False, 1),
    ("istuutuu", istuutuu, 2.0, False, 2), ("istuu_poyta", istuu_poyta, 6.0, True, 3), ("syo", syo, 6.0, True, 1),
    ("nousee", nousee, 1.8, False, 2),
]


# ---------- leikkeet ----------
def bake(rig, name, spec, seconds, loop, step, sex):
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data_create().action = act
    n = int(round(seconds * FPS))
    prev = {}
    frames = list(range(0, n + 1, step))
    if frames[-1] != n:
        frames.append(n)
    for fr in frames:
        t = (fr % n) / n if loop else fr / n
        pose(rig, spec(t, sex))
        for pb in rig.pose.bones:
            q = pb.rotation_quaternion.copy()
            if pb.name in prev and prev[pb.name].dot(q) < 0:
                q.negate()
                pb.rotation_quaternion = q
            prev[pb.name] = q
            pb.keyframe_insert("rotation_quaternion", frame=fr)
        rig.pose.bones["hips"].keyframe_insert("location", frame=fr)
    rig.animation_data.action = None
    return act


# ---------- mittaukset ----------
def skinned(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    out = [ob.matrix_world @ v.co for v in me.vertices]
    ev.to_mesh_clear()
    return out


def arm_split(ob):
    """Verteksit jaetaan käsivarsiin (painavin ryhmä käsivarren luu) ja muuhun vartaloon."""
    names = {g.index: g.name for g in ob.vertex_groups}
    arm = {"L": [], "R": []}
    rest = []
    for v in ob.data.vertices:
        if not v.groups:
            rest.append(v.index)
            continue
        g = max(v.groups, key=lambda e: e.weight)
        nm = names.get(g.group, "")
        side = nm[-1] if nm[-2:] in ("_L", "_R") else None
        if side and nm[:-2] in ARM_BONES:
            arm[side].append(v.index)
        else:
            rest.append(v.index)
    return arm, rest


def inside_count(points, faces, verts, depth=0.006, tags=None):
    t = BVHTree.FromPolygons(verts, faces)
    bad = 0
    worst = 0.0
    hit = {}
    for k, p in enumerate(points):
        loc, nrm, _, dist = t.find_nearest(p)
        if loc is None:
            continue
        if (p - loc).dot(nrm) < 0 and dist > depth:
            # Varmistus säteellä: sisällä oleva piste osuu pintaan sekä ylös että alas.
            up = t.ray_cast(p, V((0, 0, 1)))[0] is not None and t.ray_cast(p, V((0, 0, -1)))[0] is not None
            side = t.ray_cast(p, V((1, 0, 0)))[0] is not None and t.ray_cast(p, V((-1, 0, 0)))[0] is not None
            if up and side:
                bad += 1
                worst = max(worst, dist)
                if tags:
                    hit[tags[k]] = hit.get(tags[k], 0) + 1
    INSIDE_TAGS.clear()
    INSIDE_TAGS.update(hit)
    return bad, worst


INSIDE_TAGS = {}


TAG = {}


def check_clip(rig, act, ob, step=3):
    """Käsivarsien verteksit vartalon sisällä joka step-ruudussa: (pahin ruutu, verteksejä, syvyys)."""
    arm, rest = arm_split(ob)
    names = {g.index: g.name for g in ob.vertex_groups}
    TAG.clear()
    for v in ob.data.vertices:
        if v.groups:
            TAG[v.index] = names.get(max(v.groups, key=lambda e: e.weight).group, "?")
    restset = set(rest)
    faces = [tuple(p.vertices) for p in ob.data.polygons if all(i in restset for i in p.vertices)]
    rig.animation_data_create().action = act
    n = int(act.frame_range[1])
    worst = (0, 0, 0.0, {})
    for fr in range(0, n + 1, step):
        bpy.context.scene.frame_set(fr)
        upd()
        vs = skinned(ob)
        ids = [i for s in "LR" for i in arm[s]]
        bad, dep = inside_count([vs[i] for i in ids], faces, vs, tags=[TAG[i] for i in ids])
        if bad > worst[1]:
            worst = (fr, bad, dep, dict(sorted(INSIDE_TAGS.items(), key=lambda e: -e[1])[:4]))
    rig.animation_data.action = None
    return worst


def seat_lowest(rig, ob, sex):
    """Istuessa: pakaroiden alin kohta suhteessa penkkiin ja kyynärvarsien alin kohta suhteessa pöytään."""
    reset(rig)
    names = {g.index: g.name for g in ob.vertex_groups}
    rest = skinned(ob)
    hipz = rig.data.bones["thigh_L"].head_local.z
    seat_ids = [v.index for v in ob.data.vertices if v.groups
                and names.get(max(v.groups, key=lambda e: e.weight).group, "") in ("hips", "thigh_L", "thigh_R")
                and hipz - 0.16 < rest[v.index].z < hipz + 0.02 and rest[v.index].y > 0.0 and abs(rest[v.index].x) < 0.15]
    pose(rig, istuu_poyta(0.0, sex))
    vs = skinned(ob)
    low = min((vs[i].z for i in seat_ids), default=9.0)
    arm, _ = arm_split(ob)
    fore = [vs[i] for s in "LR" for i in arm[s] if -(vs[i].y) > TABLE_EDGE + 0.02]
    table_low = min((v.z for v in fore), default=9.0)
    under = [v for v in vs if -v.y > TABLE_EDGE and v.z > TABLE_H - 0.06 and v.z < TABLE_H - 0.005]
    return low - BENCH_H, table_low - TABLE_H, len(under)


def fit_seat(rig, obs, sex):
    """Lantion lasku niin, että alin pakarapiste on 1 cm penkin pinnan alla (pehmeä vaate painuu)."""
    for _ in range(3):
        gaps = [seat_lowest(rig, ob, sex)[0] for ob in obs]
        g = min(gaps)
        SEAT_DZ[sex] -= g + 0.01
    return [seat_lowest(rig, ob, sex) for ob in obs]


# ---------- vienti ----------
def export(rig, acts, path):
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    old_name = rig.name
    tmp = bpy.data.objects.get("RIG") if old_name != "RIG" else None
    if tmp:
        tmp.name = "RIG__other"
    rig.name = "RIG"
    rig.animation_data_create().action = acts[0]
    try:
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=True,
                                  export_animation_mode='ACTIONS', export_skins=False, export_morph=False,
                                  export_force_sampling=True, export_frame_step=1, export_def_bones=False,
                                  export_anim_slide_to_zero=True, export_extras=False, export_yup=True,
                                  export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=False)
    finally:
        rig.animation_data.action = None
        rig.name = old_name
        if tmp:
            tmp.name = "RIG"


def run(out_dir=OUT, sexes=("m", "f"), checks=True):
    bpy.context.scene.render.fps = FPS
    report = {}
    for sex in sexes:
        cfg = SEXES[sex]
        rig = bpy.data.objects[cfg["rig"]]
        rig.data.pose_position = 'POSE'
        measure(rig)
        obs = [bpy.data.objects[n] for n in cfg["check"] if n in bpy.data.objects]
        seat = fit_seat(rig, obs, sex)
        print("CHECK", sex, "SEAT_DZ", round(SEAT_DZ[sex], 3), "penkki/pöytä/pöydän läpi", [tuple(round(x, 3) if isinstance(x, float) else x for x in s) for s in seat])
        acts = []
        for name, spec, sec, loop, step in CLIPS:
            acts.append(bake(rig, name, spec, sec, loop, step, sex))
        if checks:
            rest_act = bake(rig, "_lepo", lambda t, sx: seisoo(0.0, sx), 0.1, False, 3, sex)
            for ob in obs:
                print("CHECK", sex, "lähtötaso seisoo/0", ob.name, check_clip(rig, rest_act, ob))
            bpy.data.actions.remove(rest_act)
            for act in acts:
                for ob in obs:
                    w = check_clip(rig, act, ob)
                    print("CHECK", sex, act.name, ob.name, "pahin ruutu", w[0], "käsivarren verteksejä sisällä", w[1], "syvyys", round(w[2], 3), w[3])
        path = os.path.join(out_dir, f"folk_clips_{sex}.glb")
        export(rig, acts, path)
        report[sex] = path
        for act in acts:
            bpy.data.actions.remove(act)
        reset(rig)
    return report


if __name__ == "__main__":
    import sys
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    print("VALMIS", run(sexes=tuple(argv[0]) if argv else ("m", "f"), checks="nocheck" not in argv))

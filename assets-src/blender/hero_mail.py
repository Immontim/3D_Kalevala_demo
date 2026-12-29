"""Sankarien rengaspaidat Hero 2.0 -vaatteiden päälle. Mitat millimetreinä, etu -Y.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_mail.py -- m|f
Tulos assets/hero_mail.glb (m) tai assets/hero_f_mail.glb (f). Solmut (etuliite hero_mail_ / hero_f_mail_):
  shirt   paita: Hero_mail ja reunojen kolme rengasriviä omana materiaalinaan Hero_mail_edge (hienossa paidassa pronssia)
  low     se osa tunikasta tai mekosta, joka näkyy paidan alta; materiaali tulee pelissä alkuperäisestä vaatteesta samalla nimellä
  strap   kilven kantohihna paidan päällä
  mantle  hienon paidan (rotkon kätkö) rengashartiakaulus, hammastettu nahkakaulus ja solki; strap_fine sen hihna
Vartalon pinta, kaava ja rengastekstuuri tulevat pohja_dress.py:stä, joten renkaat ovat samat kuin vihollisilla.
Aja uudelleen, jos hero_tunic.glb, hero_belt.glb tai hero_f_dress.glb muuttuu.
"""
import math
import sys
import types
from pathlib import Path
from types import SimpleNamespace as NS

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import hero_f_dress as D
from hero_f_dress import F, K, P, ROOT
from pohja_dress import BRONZE, LEATHER, MAIL, MAIL_TILE, TAU, lerp, smooth, unit

EDGE = "Pohja_mail_edge"
ARM = .67                                                      # hartiakauluksen suurin käsivarsipaino
SEX = "f" if "f" in D.ARGS else "m"
PRE = "hero_f_mail_" if SEX == "f" else "hero_mail_"
OUT = ROOT/("assets/hero_f_mail.glb" if SEX == "f" else "assets/hero_mail.glb")
# hem: paidan helma. hiha: hihansuu kyynärpään yläpuolella. off: etäisyys vartalon pinnasta. bulge: pussitus vyön päällä.
CFG = dict(
    m=dict(hem=602, hiha=20, off=3., bulge=(.8, .8), dents=.8, garment=("hero_tunic.glb", "hero_tunic"), neck=30),
    f=dict(hem=694, hiha=26, off=8., bulge=(.4, .22), dents=.4, garment=("hero_f_dress.glb", "hero_f_dress"), neck=26),
)[SEX]
MAN = dict(file="characters.glb", zb=1005, sx=1.05, sy=1.06, belt=(186, 146, -27), hem=(602, 534), seed=57, sleeve=("C_Linen", "C_Trim"), mail=None)


def load_man():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/"assets/characters.glb"))
    base = bpy.data.objects["char_hero_base"]
    src = base.find_armature()
    P.BONES[:] = [b.name for b in src.data.bones]+list(F.HALF)
    rig = NS(data=NS(bones=[NS(name=b.name, head_local=np.array(b.head_local)) for b in src.data.bones]))
    B = P.Body("hero", rig, (base, base, base), MAN)
    B.src = src
    # Vyön todellinen sisäpinta (hero_belt.glb, lantioluun lapsi).
    bpy.ops.import_scene.gltf(filepath=str(ROOT/"assets/hero_belt.glb"))
    ob = bpy.data.objects["hero_belt"]
    hip = B.b["hips"]
    V = np.array([v.co for v in ob.data.vertices])*1000
    V = V[np.abs(V[:, 2]-73) < 25]
    ang = np.arctan2(V[:, 0], -V[:, 1])/TAU % 1
    r = np.hypot(V[:, 0], V[:, 1])
    k = np.arange(72)/72
    inner = np.array([r[np.abs((ang-a+.5) % 1-.5) < .012].min() for a in k])
    old = B.belt

    def belt(self, c, off=0):
        p, n = old(c, 0)
        q = p-hip[:2]
        L = np.linalg.norm(q, axis=-1)
        a = np.arctan2(q[..., 0], -q[..., 1])/TAU % 1
        q = hip[:2]+q*(np.interp(a, k, inner, period=1)/L)[..., None]
        return q+n*np.asarray(off, float)[..., None], n
    B.belt = types.MethodType(belt, B)
    return B


def garment(B):
    """Valmis vaate GLB:stä: kolmiot, painot ja objekti."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/"assets"/CFG["garment"][0]))
    new = [o for o in bpy.data.objects if o not in before]
    ob = next(o for o in new if o.name.split(".")[0] == CFG["garment"][1])
    X = np.array([v.co for v in ob.data.vertices])*1000
    W = K.weights_of(ob, P.BONES)
    arm = W[:, [P.BONES.index(n+s) for s in "LR" for n in ("upper_arm_", "forearm_", "hand_", "upper_arm_half_")]].sum(1)
    U = F.Under()                                              # helman mittaus ei saa osua lepoasennossa roikkuviin hihoihin
    U.raw(X, W, [tuple(p.vertices) for p in ob.data.polygons if max(arm[i] for i in p.vertices) < .02])
    names = tuple(m.name for m in ob.data.materials)
    for s in "LR":
        a = B.arms[s]
        a.R, a.end = a.rays(ob, names, 8)
    return ob, X, W, U


def envelope(U, z, n, ctr, k=3):
    """Alemman helman uloin pinta korkeudella z: laskosten välit silloitettuina."""
    R, W = np.zeros(n), np.zeros((n, len(P.BONES)))
    for j in range(n):
        a = TAU*j/n
        d = np.array([math.sin(a), -math.cos(a), 0])
        h = U.hit(np.array([*ctr, z])+d*600, -d, 600)
        if h:
            R[j], W[j] = 600-h[3], U.at(h[2], h[0])
    miss = R == 0
    if miss.any():
        ok = np.nonzero(~miss)[0]
        R[miss] = np.interp(np.nonzero(miss)[0], ok, R[ok], period=n)
        W[miss] = W[ok[[np.argmin(np.abs((ok-i+n/2) % n-n/2)) for i in np.nonzero(miss)[0]]]]
    G = F.blur(F.widest(R[None], k, True), 4, True)[0]
    return np.maximum(G, R+1), F.blur(W[None], 4, True)[0]


def shirt(B, U):
    part = P.Part()
    sd = B.cfg["seed"]
    n, hem, top = 72, CFG["hem"], B.zb-12
    c = np.arange(n)/n
    ctr = np.array([0, B.cfg["belt"][2]+12.])
    ang = c*TAU
    d = np.stack([np.sin(ang), -np.cos(ang)], -1)
    # Vyön säde samoissa suunnissa kuin helman säteet.
    cc = np.arange(720)/720
    bp = B.belt(cc, -1.)[0]-ctr
    br = np.interp(c, np.arctan2(bp[:, 0], -bp[:, 1])/TAU % 1, np.hypot(*bp.T), period=1)
    zs = [hem+14, hem+1, hem-1.5, hem+4, hem+28]+list(np.linspace(hem+58, top-46, 6))+[top-20, top-4, top+14]
    ins = [6, 5, 2, 0]+[0]*10
    Q, W, C = [], [], []
    for z, i in zip(zs, ins):
        zz = min(max(z, hem+2), top-25)
        r, w = envelope(U, zz, n, ctr)
        t = np.clip((top-z)/(top-hem), 0, 1)
        fold = (3.2*np.cos(TAU*(9*c+.10*np.sin(TAU*3*c)+.05*t))+2.4*np.sin(TAU*(5*c+.2)))*smooth(0, .15, t)
        r = r+6.5+fold+3*t-i
        k = float(smooth(top-2, top-70, z))
        r = lerp(br, r, k)
        q = np.concatenate([ctr+d*r[:, None], np.full((n, 1), float(z))], -1)
        q[:, 2] += t*(3*np.sin(TAU*(3*c+.2))+2*np.sin(TAU*(5*c+.6)))
        Q.append(q)
        W.append(lerp(P.bone(hips=1)[None], w, smooth(top, top-60, z)))
        C.append(np.clip(lerp(.62, 1, smooth(0, 60, top-z))+.018*np.minimum(fold, 1), .6, 1))
    C[0][:], C[1][:] = .62, .8
    P.ring_quads(part, np.array(Q), np.array(W), np.array(C), MAIL, MAIL_TILE, list(P.side_cols(n)))
    n_helma = n
    # Vartalo ja hihat kuten vihollisten paidassa (pohja_dress.build_mail), mutta uuden vaatteen mitoilla ja pyöreällä kaula-aukolla.
    n = 60
    c = np.arange(n)/n
    q = np.minimum(c, 1-c)
    nl = B.S1-CFG["neck"]-14*np.cos(math.pi*np.clip(q/.25, 0, 1)/2)**2
    d1s = {s: B.arms[s].Lu-CFG["hiha"] for s in "LR"}

    def upper(out, store=None, fix=None):
        loops = P.torso_part(B, out, MAIL, n, nl, sd, CFG["off"], 0., (4, 3), MAIL_TILE, first=1, edge=4., store=store, fix=fix)
        for s in "LR":
            arm, d1 = B.arms[s], d1s[s]

            def rad(th, x, arm=arm, d1=d1):
                hang = 7*smooth(.25, 0, np.minimum(np.abs(th), np.abs(1-th)))
                r = arm.radius(th, x)
                r = np.maximum(lerp(r.mean(), r, .5)+7, r+4)
                return r+(3+hang)*smooth(.35*arm.Lu, d1, x)+1.5*np.sin(TAU*3*th+2*arm.sg)

            def drape(Q, th, t, arm=arm):
                Q = Q.copy()
                for i in range(1, len(t)-1):
                    w = 2.4*np.sin(TAU*(t[i]*1.6+.5*np.sin(TAU*th)+.2*arm.sg))*math.sin(math.pi*t[i])
                    Q[i] += unit(Q[i]-Q[i].mean(0))*w[:, None]
                return Q
            P.sleeve_top(B, out, s, loops[s], MAIL, d1, rad, 8, MAIL_TILE, hem=(0, 3.6), extra=drape, store=store, fix=fix)
    st = {}
    upper(P.Part(), store=st)
    upper(part, fix=P.soften(st, it=60, itw=80))
    s = P.stretch_report(part, quiet=True)["hartia"]
    g = math.sqrt(s["p2"]*s["p97"])
    part.U = [u*g for u in part.U]
    # Reunan rengasrivit omaan materiaaliin: helman alin rivi ja hihan uloin rivi vuoreineen.
    X = part.arrays()[0]
    for i, f in enumerate(part.F):
        if part.T[i] == "helma" and min(f) < n_helma*4:
            part.M[i] = EDGE
        if part.T[i] == "hiha":
            a = B.arms[part.S[i]]
            if ((X[list(f)]-a.A) @ a.u).max() > d1s[part.S[i]]-5:
                part.M[i] = EDGE
    return part, d1s


def finish(p):
    p.N = P.welded_normals([p])[0]
    W = p.arrays()[1]                                          # ei apuluita: rengaskudos taittuu kainalossa kuten vihollisilla
    W = np.where(W < .004, 0, W)
    np.put_along_axis(W, np.argsort(-W, 1)[:, 4:], 0, 1)
    p.finalW = W/W.sum(1, keepdims=True)
    p.W = [p.finalW]


def low(B, ob, X, W, mail, d1s):
    """Vaatteesta jäävät vain paidan alta näkyvät reunat. Reunan alla ne liikkuvat paidan painoilla."""
    P0, _, _ = mail.arrays()
    ix = P.BONES.index
    keep = X[:, 2] < CFG["hem"]+42
    edge = np.zeros(len(X))
    arms = {}
    for s in "LR":
        a = B.arms[s]
        own = W[:, [ix(n+s) for n in ("upper_arm_", "forearm_", "hand_", "upper_arm_half_")]].sum(1)
        free = own > .9                                        # kainalon kiila liikkuu puoliksi rinnan mukana: se jää pois
        own = own > .5
        d = (X-a.A) @ a.u
        near = np.linalg.norm(X-a.A-a.u*d[:, None], axis=1) < np.where((X-a.B) @ a.f > 0, 1e9, 88.)      # ei kainalon kiilaa
        keep |= free & near & ((d > d1s[s]-38) | ((X-a.B) @ a.f > 0))
        edge = np.maximum(edge, own*smooth(d1s[s]+45, d1s[s]+5, d))
        # Hihansuun kohdalla villahiha kapenee renkaiden sisään, ettei kyynärpään poimu työnny läpi.
        ax_ = a.A+a.u*d[:, None]
        f = 1-.2*own*smooth(d1s[s]+26, d1s[s]-6, d)
        X = ax_+(X-ax_)*f[:, None]
        arms[s] = own
    lip = np.array(sorted({i for f, t in zip(mail.F, mail.T) if t == "huuli" for i in f}))
    ang = np.arctan2(P0[lip, 0], -(P0[lip, 1]+5))
    o = np.argsort(ang)
    zn = np.interp(np.arctan2(X[:, 0], -(X[:, 1]+5)), ang[o], P0[lip, 2][o], period=TAU)
    rn = np.interp(np.arctan2(X[:, 0], -(X[:, 1]+5)), ang[o], np.hypot(P0[lip, 0], P0[lip, 1]+5)[o], period=TAU)
    neck = (np.hypot(X[:, 0], X[:, 1]+5) < rn-1) & (X[:, 2] > zn-26) & (X[:, 2] > 1330) & ~arms["L"] & ~arms["R"]
    keep |= neck
    trunk = ~arms["L"] & ~arms["R"] & (X[:, 2] > 1050) & (X[:, 2] < 1330)
    edge = np.maximum(edge, neck*smooth(22, 2, X[:, 2]-zn))
    # Leikkausreunan ulommat kulmat painuvat paidan alle: kauluksen rosoinen raja ei jää näkyviin.
    rr = np.hypot(X[:, 0], X[:, 1]+5)
    X = X-np.outer((rr >= rn-1) & (rr < rn+70) & (X[:, 2] > zn-60) & ~arms["L"] & ~arms["R"], [0, 0, 26.])
    M = {}                                                     # hihansuun lähin pinta voi olla kylki: hiha hakee painot vain omasta hihastaan
    for k in ("L", "R", ""):
        M[k] = F.Under()
        M[k].raw(P0, mail.finalW, [f for i, f in enumerate(mail.F) if (mail.T[i] == "hiha" and mail.S[i] == k if k else mail.T[i] in ("runko", "hartia"))])
    ob = ob.copy()
    ob.data = ob.data.copy()
    bpy.context.scene.collection.objects.link(ob)
    ob.name = ob.data.name = PRE+"low"
    ob.data.vertices.foreach_set("co", (X*.001).ravel())
    for n in P.BONES:
        if n not in ob.vertex_groups:
            ob.vertex_groups.new(name=n)
    for i in np.nonzero(keep & (edge > .02))[0]:
        _, _, w = M["L" if arms["L"][i] else "R" if arms["R"][i] else ""].on(X[i], 0)
        w = lerp(W[i], w, edge[i])
        w = np.where(w < np.sort(w)[-4], 0, w)
        w /= w.sum()
        for b, n in enumerate(P.BONES):
            if w[b] > 0:
                ob.vertex_groups[n].add([int(i)], float(w[b]), "REPLACE")
            else:
                ob.vertex_groups[n].remove([int(i)])
    # Kaulus ja hihat jäävät paidan sisään reunan kohdalla.
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not any(keep[v.index] for v in f.verts) or any(trunk[v.index] for v in f.verts)], context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    for i, m in enumerate(ob.data.materials):
        q = bpy.data.materials.new("x")
        name = m.name
        m.name = "vanha_"+name
        q.name = name
        q.use_nodes = True
        ob.data.materials[i] = q
    return ob


def mantle(B, mail):
    """Hienon paidan hartiakaulus: edestä auki, hammastettu nahkareunus ja vyösolki kaulalla."""
    U = F.Under()
    U.raw(mail.arrays()[0], mail.finalW, [f for f, t in zip(mail.F, mail.T) if t in ("runko", "hartia", "hiha")])
    k = B.k
    ztop = float(B.S(np.array(.25), np.array(B.S1-CFG["neck"]))[2])
    lip = np.array(sorted({i for f, t in zip(mail.F, mail.T) if t == "huuli" for i in f}))
    V = mail.arrays()[0][lip]
    ax = tuple((V.min(0)+V.max(0))[:2]/2)
    fan = F.Fan(U, ax, ztop+26, B.b["chest"][2]-20, 0., 360., step=5., lift=8.5, bridge=2, it=3)
    q = np.r_[5., 9, 15, np.arange(22, 178, 8)]
    a = np.r_[q, 180, 360-q[::-1]]
    n = len(a)
    s = np.minimum(a, 360-a)
    # Yläreuna: rengaspaidan kaula-aukon reuna; helma kaartuu olalta olalle.
    va, vr = np.degrees(np.arctan2(V[:, 0]-ax[0], -(V[:, 1]-ax[1]))) % 360, np.hypot(V[:, 0]-ax[0], V[:, 1]-ax[1])
    rim = []
    for x in a:
        i = np.argsort(np.abs((va-x+180) % 360-180))[:10]
        rim.append(V[i[vr[i] > vr[i].max()-4]].mean(0))
    rim = F.blur(np.array(rim)[None], 2, True)[0]
    top = np.minimum(rim[:, 2]-3, np.interp(a, np.r_[fan.a, 360], np.r_[fan.top, fan.top[0]])-6)
    sh = B.b["upper_arm_L"][2]
    hem = np.interp(s, [0, 35, 70, 95, 125, 180], [sh-146, sh-138, sh-98, sh-80, sh-104, sh-152])
    turn = lambda x, t: x+(1 if x[0] < 180 else -1)*5*smooth(0, 1, t)*smooth(45, 5, min(x[0], 360-x[0]))
    spread = np.r_[np.linspace(0, .86, 9), 1.]
    Q, W = fan.grid(a, top, hem, 10, turn, lambda j, t: 2.2*np.sin(np.radians(a[j]*7))*smooth(.2, 1, t), spread)
    # Käsivarren osuus tasoittuu leveälle ja jää osittaiseksi: nouseva käsi ei käännä helmaa irtokielekkeeksi.
    for _ in range(3):
        W = F.blur(W.reshape(-1, *W.shape[1:]), 1, True)
    arm = W[..., [P.BONES.index(n+s_) for s_ in "LR" for n in ("upper_arm_", "forearm_")]].sum(-1)
    cut = np.minimum(1, ARM/np.maximum(arm, 1e-6))[..., None]
    chest = P.bone(chest=1)
    body = W*(1-(chest > 0))
    for s_ in "LR":
        body[..., P.BONES.index("upper_arm_"+s_)] *= cut[..., 0]
        body[..., P.BONES.index("forearm_"+s_)] = 0
    W = body+(1-body.sum(-1, keepdims=True))*chest
    Q[0] = rim+unit(rim*[1, 1, 0]-[*ax, 0])*5+[0, 0, 3]     # yläreuna istuu paidan kaula-aukon päällä
    part = P.Part()
    sheet = F.Sheet(Q, W, ax)
    K.TILE[MAIL] = MAIL_TILE
    C = np.ones(Q.shape[:2])
    C[0] = .75
    part.tint = (1, 1, 1)
    sheet.cloth(part, MAIL, C, "kaulus", "lrb", 120, 4.)
    X = part.arrays()[0]
    low_ = {tuple(np.round(x, 2)) for x in (*Q[-1], *Q[:, 0], *Q[:, -1])}     # helma ja halkion reunat
    for i, f in enumerate(part.F):
        if any(tuple(np.round(X[v], 2)) in low_ for v in f):
            part.M[i] = EDGE
    # Nahkakaulus: yläosa seisoo kaulaa vasten, alareuna hampaina rengaskudoksen päällä.
    m = 20*6
    b = np.linspace(6, 354, m+1)
    w0 = lambda x: np.stack([np.interp(x, a, W[0, :, i]) for i in range(W.shape[-1])], -1)
    col = lambda G, x: np.stack([np.interp(x, a, G[:, i]) for i in range(3)], -1)
    d = np.stack([np.sin(np.radians(b)), -np.cos(np.radians(b)), 0*b], -1)
    q0, q1 = col(Q[0], b), col(Q[2], b)
    down = unit(q1-q0)
    nn = unit(np.cross(np.gradient(q0, axis=0), down))
    nn *= np.sign((nn*(d+[0, 0, .8])).sum(-1, keepdims=True))
    tooth = np.abs(np.sin(math.pi*np.arange(m+1)/6))**.55
    up = np.array([0, 0, 1.])
    R = [q0+down*(13+13*tooth)[:, None]+nn*1.5, q0+down*(12+13*tooth)[:, None]+nn*4.5, q0+down*4+nn*5.5, q0+up*5+nn*3.5-d*1, q0+up*19-d*6, q0+up*20-d*9, q0+up*4-d*7]
    R = np.array(R)
    WW = np.repeat(w0(b)[None], len(R), 0)
    nk = P.bone(chest=.7, neck=.3)
    for i, t in ((3, .2), (4, .5), (5, .5), (6, .3)):
        WW[i] = lerp(WW[i], nk, t)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q0, axis=0), axis=1))]/150
    v = [0, .01, .14, .2, .3, .31, .4]
    part.grid(R, WW, np.array([.6, 1, 1, .95, 1, .8, .6])[:, None], LEATHER, lambda i, j: (L[j], v[i]), False, F.outward(R[1:5], ax), "nahka")
    # Remmi ja soikea solki aukon yli.
    e0, e1 = R[3][0], R[3][-1]
    mid = (e0+e1)/2+np.array([0, -4.5, 2])
    ex, ez = np.array([1., 0, 0]), np.array([0, .25, .97])
    ey = np.cross(ex, ez)
    ey *= -np.sign(ey[1])
    wm = lerp(W[0, 0], nk, .3)
    xs = np.linspace(-46, 34, 9)
    base = np.array([np.interp(x, [-60, -30, 0, 30, 60], [9, 2.5, 0, 2.5, 9]) for x in xs])
    G = np.array([[mid+ex*x-ey*(-b_)*-1*0+np.array([0, b_, 0])+ez*h+ey*o for x, b_ in zip(xs, base)] for h, o in ((-8, 0), (-8, 2.6), (0, 3.2), (8, 2.6), (8, 0))])
    G[:, 0] = G[:, 0]*[1, 1, .35]+mid*[0, 0, .65]
    part.grid(G, wm, np.array([.6, 1, 1, 1, .6])[:, None], LEATHER, lambda i, j: (j*.07, i*.05), False, F.outward(G, (0, 200)), "nahka")
    r_, k_ = np.arange(20)/20*TAU, np.arange(6)/6*TAU
    ctr = mid+ey*4.5+ex*8
    T = np.array([[ctr+ex*math.cos(t)*(13+2.3*math.cos(u))+ez*math.sin(t)*(13.5+2.3*math.cos(u))+ey*2.3*math.sin(u) for t in r_] for u in np.r_[k_, 0]])
    part.grid(T, wm, 1., BRONZE, lambda i, j: (j*.08, i*.03), True, False, "solki")
    T = np.array([[ctr+ex*x+ey*(2.4+o)+ez*h for h, o in ((-1.8, 0), (0, 1.8), (1.8, 0), (0, -1.6))] for x in (-15, 0, 14)])
    part.grid(T, wm, 1., BRONZE, lambda i, j: (j*.02, i*.2), True, True, "solki")
    return part


def main():
    B = load_man() if SEX == "m" else F.load(["hero_f"])["hero_f"]
    B.S1 = float(B.S1)
    g, h = CFG["bulge"]
    B.dents = types.MethodType(lambda self, c, x, seed: CFG["dents"]*P.Body.dents(self, c, x, seed), B)
    B.drape = types.MethodType(lambda self, c, seed: (lambda q: (q[0]*g, 6+h*q[1]))(P.Body.drape(self, c, seed)), B)
    B.torso_w = types.MethodType(P.Body.torso_w, B)
    B.bodice = types.MethodType(P.Body.bodice, B)
    ob, X, W, U = garment(B)
    mail, d1s = shirt(B, U)
    finish(mail)
    mt = mantle(B, mail)
    finish(mt)
    belt = NS(arrays=lambda: (np.zeros((0, 3)),), F=[], T=[])
    s1 = D.strap([(mail, ("runko", "hartia", "helma")), (belt, ())])
    s2 = D.strap([(mail, ("runko", "hartia", "helma")), (mt, ("kaulus", "nahka"))])
    mats, _ = P.build_materials()
    mats = {k: mats[k] for k in (MAIL, LEATHER, BRONZE)}
    mats[EDGE] = mats[MAIL].copy()
    mats[K.LEATHER] = K.material(K.LEATHER, *K.leather(), .62)
    rig = D.make_rig(B)
    keep = [rig]
    for name, p in (("shirt", mail), ("mantle", mt), ("strap", s1), ("strap_fine", s2)):
        if name.startswith("strap"):
            finish(p)
            keep.append(D.make_object(PRE+name, [p], mats, rig))
        else:
            keep.append(P.to_object(p, PRE+name, rig, mats, p.N))
            print("NM", PRE+name, p.tris(), "kolmiota", P.stretch_report(p) if name == "shirt" else "")
    lo = low(B, ob, X, W, mail, d1s)
    lo.parent = rig
    lo.matrix_parent_inverse = rig.matrix_world.inverted()
    for m in lo.modifiers:
        m.object = rig
    keep.append(lo)
    print("NM", lo.name, sum(len(p.vertices)-2 for p in lo.data.polygons), "kolmiota")
    for k, n in ((MAIL, "Hero_mail"), (EDGE, "Hero_mail_edge"), (LEATHER, "Hero_mail_leather"), (BRONZE, "Hero_mail_brass"), (K.LEATHER, "Hero_mail_strap")):
        mats[k].name = n
    D.OUT = OUT
    print("NM tiedosto", D.export(keep))


main()

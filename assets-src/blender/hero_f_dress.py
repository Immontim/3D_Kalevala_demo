"""Naissankari 2.0 – asu. Mitat millimetreinä, etu -Y.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_f_dress.py [-- mittaa]
Tulos assets/hero_f_dress.glb: RIG (23 luuta + olkavarren apuluut) ja solmut
  hero_f_dress  mekko, alushelma ja hihansuut      hero_f_trousers  pussihousut
  hero_f_wraps  sääriliinat (piiloon säärysten alla) hero_f_belt     vyö, laattasolki ja puukko
  hero_f_strap  kilven kantohihna (vain rauhassa)
  hero_f_cape   hartiaviitta ja hevosenkenkäsolki (piiloon rengaspaidan alla)
Rakennuspalat tulevat kylän vaatteista (folk_dress_f.py, folk_dress.py, pohja_dress.py), joita ei muuteta.
Asennot hero_f_poses.json: Fighter.animatesta viety luiden matrixWorld * boneInverse (hero_f_view.py kertoo muodon).
"""
import inspect
import json
import math
import os
import sys
from pathlib import Path
from types import SimpleNamespace as NS

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import folk_dress_f as F
K, P = F.K, F.P
from folk_dress import BRONZE, LEATHER, SIKSAK, TILE, TRIM, WOOL, WRAPS, Part, band, rings
from pohja_dress import TAU, lerp, smooth, unit, wave

ROOT = HERE.parents[1]
OUT = ROOT/"assets/hero_f_dress.glb"
ARGS = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
LOW = 512                                                       # alushelman alareuna

# Puolileveys, etu- ja takapinta: kapeampi vyötärö kuin kylän jousineidolla, rinta ja hartiat samat.
SHAPE = [(1040, 128, -142, 60), (1100, 131, -146, 64), (1160, 143, -157, 76), (1225, 158, -168, 91)]+[x for x in F.NUTTU if x[0] > 1230]
F.FOLK["hero_f"] = dict(
    file="villagers_f.glb", base="char_jousineito_base", pants=WOOL, zb=1040, shape=SHAPE, belt=(127, 102, -42), hem=572, wide=(236, -186, 208), pleats=9, seed=41,
    sleeve=("C_Wool",), shoes="kengat_f", extra="hero_f", drop=[],
    tint=dict(wool=(.285, .240, .208), linen=(.70, .62, .50), pants=(.125, .092, .074), wraps=(.70, .58, .46), belt=(.20, .135, .115), dark=(.062, .057, .068), under=(.052, .054, .076), handle=(.50, .44, .36)))


def poses():
    d = json.loads((HERE/"hero_f_poses.json").read_text())
    return json.dumps({"hero_f": d})


F.POSES = NS(read_text=poses)


def trim_atlas():
    """Kylän nauha-atlas, jossa siksakrivi on viitekuvan mukainen: tummanpunainen pohja, luonnonvalkoinen siksak ja pisteet, tummat reunat."""
    rgb, h = K.trim_atlas()
    H, W = rgb.shape[:2]
    q = 24
    v, u = (np.indices((H, W))+.5)/[[[H]], [[W]]]
    row = np.floor(v*K.ROWS).astype(int)
    y, x = (v*K.ROWS % 1-.5)/.94, u*8
    xs, ys = (np.floor(x*q)+.5)/q, (np.floor(y*q)+.5)/q
    fx, fy = x*q % 1-.5, y*q % 1-.5
    fuzz = K.field(1024, np.random.default_rng(79))(1024)[:H, :W]
    slant = np.where(np.floor(y*q) % 2 == 0, 1, -1)
    th = np.sqrt(np.maximum(0, 1-(1.8*fy)**2))*(.76+.24*np.cos(TAU*(fx+slant*fy*.8)))
    per = np.abs((xs*12/8) % 1-.5)*2
    ay = np.abs(ys)
    red, dark, flax = np.array([98, 28, 24.]), np.array([52, 20, 20.]), np.array([206, 188, 154.])
    c = np.broadcast_to(red, (H, W, 3)).copy()
    c[ay > .40] = dark
    zig = np.abs(ys-(per-.5)*.44) < .075
    dot = (per > .90) & (np.abs(ys+.20) < .045) | (per < .10) & (np.abs(ys-.20) < .045)
    c[zig | dot] = flax
    m = row == SIKSAK
    rgb[m] = (c*(.66+.42*th+.06*fuzz)[..., None])[m]
    h[m] = (1.1*th+.5*(zig | dot)+.12*fuzz)[m]
    return rgb, h


# Viitekuvan housut päättyvät säären puoliväliin: K.legs samalla rakenteella, mutta pussi ja kääreen yläpää 62 mm alempana.
def long_legs():
    src = inspect.getsource(K.legs)
    for old, new in ((
            "shp = [(-74, 61, .60), (-94, 68, .62), (-98, 77, .78), (-84, 88, .95), (-54, 94, 1), (-14, 91, 1), (34, 86, 1), (84, 83, 1), (134, 80, 1),",
            "shp = [(-124, 60, .55), (-146, 62, .60), (-153, 70, .74), (-141, 84, .92), (-112, 94, 1), (-66, 95, 1), (-14, 90, 1), (40, 85, 1), (92, 82, 1), (138, 79, 1),"),
            ("smooth(-95, -40, dz) * .6 + .4", "smooth(-150, -90, dz) * .7 + .3"),
            ("smooth(-80, -40, dz)", "smooth(-130, -90, dz)"),
            ("rng.uniform(-95, -60, 6), rng.uniform(130, 230, 6)", "rng.uniform(-150, -125, 6), rng.uniform(110, 210, 6)"),
            ("np.array([19, 7, 15, 5, 17, 8])", "np.array([12, 6, 10, 5, 11, 7])"),
            ("z0, z1, turns = 104, zk - 66, 5.5", "z0, z1, turns = 104, zk - 118, 5.5"),
            ("smooth(zk - 90, zk - 66, z)", "smooth(zk - 142, zk - 118, z)"),
            ("am, p_ = 21 + 3 *", "am, p_ = 11 + 4 *")):
        assert src.count(old) == 1, old
        src = src.replace(old, new)
    ns = dict(vars(K))
    exec(src, ns)
    return ns["legs"]


def split(part, test):
    """Jakaa osan kahteen materiaalin tai tunnisteen mukaan."""
    X, W, C = part.arrays()
    k = np.concatenate(part.K)
    out = []
    for want in (True, False):
        idx = [i for i in range(len(part.F)) if bool(test(part, i)) == want]
        used = sorted({v for i in idx for v in part.F[i]})
        at = {v: n for n, v in enumerate(used)}
        q = Part((1, 1, 1))
        q.P, q.W, q.C, q.K, q.n = [X[used]], [W[used]], [C[used]], [k[used]], len(used)
        q.F = [tuple(at[v] for v in part.F[i]) for i in idx]
        q.U, q.M, q.T, q.S = ([getattr(part, a)[i] for i in idx] for a in "UMTS")
        out.append(q)
    return out


def underskirt(B, part, tint):
    """Tumma alushelma: sileä villa, pehmeä aalto."""
    old, part.tint = part.tint, tint
    n = 72
    c = np.arange(n)/n
    hem = B.cfg["hem"]
    Q, C = [], []
    for z, i, r, sh in ((hem+70, 17, 0, .6), (hem+6, 13, 1, .66), (lerp(hem, LOW, .5), 9, 2.4, .95), (LOW, 7.5, 3.2, 1), (LOW-1.5, 10, 3.2, .8), (LOW+20, 14, 2.4, .6)):
        Q.append(B.row(c, z, i, r))
        C.append(sh*np.clip(.92+.10*B.crease, .62, 1))
    Q = np.array(Q)
    rings(part, Q, B.skirt_w(Q), np.array(C), WOOL, TILE[WOOL], [0, 18, 36, 54], 25, "alushelma")
    part.tint = old


NECK = np.array([(1428, 0, -16, 54, 53), (1443, 0, -23, 50, 51), (1460, 0, -30, 49, 50), (1485, 0, -36, 49, 51)], float)


def cape(B, U, T):
    """Hartiaviitta: edestä auki, matala pystykaulus, helma olkavarren puolivälissä."""
    fan = F.Fan(U, (0, -8), 1450, 1180, 0., 360., step=6., lift=8., bridge=2, it=4, arms=True)
    q = np.array([1.6, 4, 9, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112, 121, 130, 140, 150, 160, 170])
    a = np.r_[q, 180, 360-q[::-1]]
    n = len(a)
    s = np.minimum(a, 360-a)
    sg = np.where(a <= 180, 1, -1)
    top = fan.look(fan.top[None].repeat(len(fan.z), 0), a, np.full(n, fan.z[0]))-2
    top = np.minimum(top, np.interp(s, [0, 20, 60, 180], [1408, 1418, 1434, 1440]))
    hem = np.interp(s, [0, 30, 70, 110, 150, 180], [1218, 1217, 1209, 1199, 1193, 1192])+2.5*np.sin(np.radians(a*5))
    turn = lambda x, t: x+(1 if x[0] < 180 else -1)*2.4*smooth(.25, 1, t)*(min(x[0], 360-x[0]) < 6)

    def fold(j, t):
        w = 7.5*np.sin(np.radians(a[j]*6)+.8)+4*np.sin(np.radians(a[j]*11)+2)
        return smooth(.15, 1, t)*(w*smooth(6, 40, s[j])+5)
    Q, W = fan.grid(a, top, hem, 12, turn, fold)
    # Kaulus nousee viitan yläreunasta kaulaa kohti.
    d = np.stack([np.sin(np.radians(a)), -np.cos(np.radians(a)), 0*a], -1)
    zc = np.interp(s, [0, 12, 30, 70, 120, 180], [1428, 1436, 1450, 1463, 1470, 1472])
    n3 = lambda z, k: np.interp(z, NECK[:, 0], NECK[:, k])
    goal = np.stack([d[:, 0]*(n3(zc, 3)+8), n3(zc, 2)+d[:, 1]*(n3(zc, 4)+8), zc], -1)
    goal[:, 0] += sg*9*smooth(26, 0, s)                          # kulmat aukeavat edestä
    rows = []
    for t in (1., .66, .33):
        g = lerp(Q[0], goal, t)
        g = g-d*(7*math.sin(math.pi*t))[..., None] if False else g-d*7*math.sin(math.pi*t)
        g[:, 2] = lerp(Q[0][:, 2], goal[:, 2], t**1.25)
        rows.append(g)
    nw = P.bone(chest=.72, neck=.28)
    WW = [lerp(W[0], nw, t) for t in (1., .66, .33)]
    Q, W = np.concatenate([np.array(rows), Q]), np.concatenate([np.array(WW), W])
    part = Part(T["dark"])
    sheet = F.Sheet(Q, W, (0, -8))
    C = np.ones(Q.shape[:2])
    C[0], C[3] = .9, .80
    C[:, [0, -1]] = .8                                           # tikattu etureuna
    sheet.cloth(part, WOOL, C, "viitta", "lrbt", 160, 4.)
    brooch(B, part, sheet)
    return part


def brooch(B, part, sheet):
    """Hevosenkenkäsolki: rengas, kaksi litistettyä päätenuppia ylhäällä ja vaakaneula."""
    z = 1392.
    y = min(float(np.interp(z, sheet.Q[::-1, j, 2], sheet.Q[::-1, j, 1])) for j in (0, 1, 2, -1, -2, -3))
    n = unit(np.array([0, -1, .30]))
    p = np.array([0, y, z])+n*6
    e1 = np.array([1., 0, 0])
    e2 = np.cross(n, e1)*-1
    e2 = e2*np.sign(e2[2])
    old, part.tint = part.tint, (1, 1, 1)
    w = P.bone(chest=1)
    R, m = 23., 24
    a = np.linspace(.085, .915, m)*TAU
    r = 2.7*(1+.75*np.exp(-((np.arange(m)-1)/1.1)**2)+.75*np.exp(-((np.arange(m)-m+2)/1.1)**2))
    r[[0, -1]] = .6
    b = np.arange(8)/7*TAU
    Q = np.array([[p+(e1*math.sin(t)+e2*math.cos(t))*(R+k*math.cos(v))+n*k*.8*math.sin(v) for t, k in zip(a, r)] for v in b])
    part.grid(Q, w, 1., BRONZE, lambda i, j: (j*.05, i*.02), False, F.outward(Q, (0, -8)), "solki")
    q = np.array([[p+e1*x+n*(3.4+c+2.0*math.cos(x/19))+e2*(h*k) for h, c in ((-1.6, 0), (0, 1.6), (1.6, 0), (0, -1.6))] for x, k in ((-33, .4), (-24, 1), (0, 1), (24, 1), (31, 1.3), (33, .9))])
    part.grid(q, w, 1., BRONZE, lambda i, j: (j*.02, i*.2), True, True, "solki")
    part.tint = old


def belt(B, T):
    """Kylän nahkavyö, jonka rengassoljen tilalla on neliömäinen messinkilaatta neljällä niitillä."""
    part, _ = split(K.belt(B, T, 18.5), lambda p, i: p.T[i] != "solki")
    part.tint = (1, 1, 1)
    bp, bn = B.belt(np.array([0.]), 0)
    nn = np.array([*bn[0], 0])
    tt, up = np.cross([0, 0, 1.], nn), np.array([0, 0, 1.])
    o = np.array([*bp[0], B.zb])
    w0 = P.bone(hips=1)
    ang = np.array([-.82, -.70, .70, .82]) * math.pi/4
    ring = np.array([(math.sin(x+k*math.pi/2), math.cos(x+k*math.pi/2)) for k in range(4) for x in ang])
    ring /= np.abs(ring).max(1, keepdims=True)
    ring *= (1-.06*(np.abs(np.abs(ring[:, 0])-np.abs(ring[:, 1])) < .12))[:, None]
    Q = np.array([[o+tt*x*k*21+up*z*k*20.5+nn*h for x, z in ring] for k, h in ((1, 5), (1, 13.4), (.965, 14.6), (.94, 14.7), (.5, 14.8), (.02, 14.8))])
    part.grid(Q, w0, np.array([.6, .72, .95, 1, 1, .97])[:, None], BRONZE, lambda i, j: (.3+ring[j % 16][0]*.12*(1, 1, .97, .94, .5, 0)[i], .3+ring[j % 16][1]*.12*(1, 1, .97, .94, .5, 0)[i]), True, bool(np.cross(Q[1, 1]-Q[0, 0], Q[1, 0]-Q[0, 1]) @ (Q[0, 0]-o) < 0), "solki")
    for x in (-1, 1):
        for z in (-1, 1):
            c = o+tt*x*15.5+up*z*15+nn*14.6
            Q = np.array([[c+(tt*math.cos(g)+up*math.sin(g))*r+nn*h for g in np.arange(7)/7*TAU] for r, h in ((2.6, 0), (2.0, 1.3), (.1, 1.7))])
            part.grid(Q, w0, np.array([.55, 1, 1])[:, None], BRONZE, lambda i, j: (.5+j*.02, .5), True, False, "solki")
    return part


def strap(parts):
    """Kilven kantohihna: tiukka lenkki oikealta olalta vasemmalle lanteelle viitan ja mekon päällä."""
    V, Fc = [], []
    for p, tags in parts:
        n = len(V)
        V += p.arrays()[0].tolist()
        Fc += [tuple(i+n for i in f) for f, t in zip(p.F, p.T) if t in tags]
    tree = P.tree_of(np.array(V), Fc)
    up = unit(np.array([-245., 0, 335]))                         # lenkin taso: olka ylhäällä oikealla
    side = np.cross(up, [0, -1., 0])                             # hihnan leveyssuunta
    mid, n = np.array([20., -30, 1290]), 72
    ang = np.arange(n)/n*TAU
    dirs = np.sin(ang)[:, None]*up+np.cos(ang)[:, None]*np.array([0, -1., 0])
    rows = []
    for w in (-15, 0, 15):
        pts = []
        for d in dirs:
            o = mid+side*w
            hit = tree.ray_cast(Vector(o+d*420), Vector(-d))[0]
            pts.append((np.array(hit)-o)@d if hit is not None else 0.)
        rows.append(pts)
    r = np.array(rows).max(0)
    r = np.where(r < 60, np.interp(ang, ang[r >= 60], r[r >= 60], period=TAU), r)
    q = np.stack([np.cos(ang), np.sin(ang)], -1)*r[:, None]      # kupera kuori: tiukka hihna ei painu kuoppiin
    hull = np.array([max((q@np.array([math.cos(t), math.sin(t)])).max()/1., 0) for t in ang])
    taut = np.array([min(hull[j]/max(1e-3, math.cos(ang[j]-t)) for j in range(n) if math.cos(ang[j]-t) > .3) for t in ang])
    r = np.maximum(r, lerp(r, taut, .85))+2.5
    part = Part((.20, .135, .115))
    Q = np.array([[mid+side*w+d*(k+e) for d, k in zip(dirs, r)] for w, e in ((-14, 0), (-14, 2.6), (0, 3.2), (14, 2.6), (14, 0))])
    z = Q[..., 2]
    c = smooth(1130, 1290, z)[..., None]
    W = P.bone(chest=1)*c+P.bone(spine=1)*(1-c)
    part.grid(Q, W, np.array([.6, .9, 1, .9, .6])[:, None], LEATHER, lambda i, j: (j*.09, i*.05), True, F.outward(Q, mid[:2]), "hihna")
    return part


def hero_f(B, T):
    L = B.arms["L"].Lu
    cuff = dict(L=L+242, R=L+242)
    rad = F.cuffed(B, cuff, slim=.6)
    ring = lambda c: B.S1-10-34*np.maximum(0, np.cos(TAU*np.asarray(c)))**6
    d = F.dress(B, T, cuff, rad, ring, SIKSAK, 33)
    # Yläosan alareuna istuu vyöhön: ei laatikkomaista reunaa, vaan pari pehmeää laskosta.
    X = d.arrays()[0].copy()
    top = np.isin(np.arange(len(X)), [i for f, t in zip(d.F, d.T) if t == "runko" for i in f])
    r = X[:, :2]-[0, -42]
    ph = np.arctan2(r[:, 0], -r[:, 1])
    k = top*smooth(1150, 1050, X[:, 2])
    X[:, :2] -= r/np.linalg.norm(r, axis=1)[:, None]*(k*(14+2.2*np.sin(9*ph+.7)+1.4*np.sin(14*ph+2)))[:, None]
    d.P, d.W, d.C, d.K = [X], [np.concatenate(d.W)], [np.concatenate(d.C)], [np.concatenate(d.K)]
    K.cavity(d, WOOL, .05)
    zs = F.skirt_rows(B)
    hem, top = B.cfg["hem"], B.zb-8
    g = lambda z: float(np.clip((top-z)/(top-hem), 0, 1))
    A, C = B.row(B.pleat_cols(g(zs[0])), zs[0]), B.row(B.pleat_cols(g(zs[1])), zs[1])
    N = unit(np.cross(np.roll(A, -1, 0)-np.roll(A, 1, 0), C-A))
    h = np.linalg.norm(C-A, axis=1).mean()
    Q = np.array([lerp(A, C, m/h)+N*o for m, o in ((-1.5, -.5), (-1, 2.6), (33, 2.6), (34, .2))])
    band(d, Q, B.skirt_w(Q), np.array([.7, 1, 1, .7])[:, None], SIKSAK, True, width=34, v=[0, .03, .97, 1])
    U = F.Under(d)
    under = Part(T["under"])
    underskirt(B, under, T["under"])
    legs = F.soothe(long_legs()(B, T), "housut")
    wraps, trousers = split(legs, lambda p, i: p.M[i] == WRAPS)
    b = belt(B, T)
    knife = K.knife(B, T, d, -.128)
    c = cape(B, U, T)
    s = strap([(c, ("viitta",)), (d, ("runko", "helma")), (b, ("vyö",))])
    return dict(dress=[d, under], trousers=[trousers], wraps=[wraps], belt=[b, knife], cape=[c], strap=[s])


def fit_cape(B, part, dress):
    """Viitan painot (rinta, olkavarren puolikas, olkavarsi) haetaan pelin asennoista: kangas pysyy mekon päällä, ei veny eikä käänny pystyyn."""
    X = part.arrays()[0]
    _, first, inv = np.unique(np.round(X, 2), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    x = X[first]
    cloth = np.array(sorted({inv[i] for f, t in zip(part.F, part.T) if t == "viitta" for i in f}))
    names = [k for k in B.poses if any(w in k for w in ("s_guard", "s_block", "s_sing", "overhead_light", "overhead_heavy", "slash_heavy", "slash_light24", "slash_light31", "thrust_heavy", "k_guard", "k_k_", "s_rest", "s_run75", "s_run95"))][::2]
    Ms = np.array([B.poses[k] for k in names])
    ix = P.BONES.index
    hom = np.c_[x*.001, np.ones(len(x))]
    dX, _, _ = dress.arrays()
    dF = [f for f, t in zip(dress.F, dress.T) if t in ("runko", "hartia", "hiha")]
    grid = np.array([(h/8, a/8) for h in range(9) for a in range(9-h)])
    edges = {tuple(sorted((inv[a], inv[b]))) for f, t in zip(part.F, part.T) if t == "viitta" for a, b in zip(f, f[1:]+f[:1])}
    nb = {i: [] for i in cloth}
    for a, b in edges:
        if a != b:
            nb[a].append(b), nb[b].append(a)
    trees = [P.tree_of(P.pose(dX, dress.finalW, M), dF) for M in Ms]
    side = np.where(x[:, 0] > 0, "L", "R")
    # Lähtökohta: samat painot kuin mekolla viitan alla, naapureihin tasoitettuna. Silloin kangas nousee käsivarren mukana.
    rest_tree = P.tree_of(dX, dF)
    prior = np.zeros((len(x), 2))
    for i in cloth:
        f = dF[rest_tree.find_nearest(Vector(x[i]))[2]]
        w = dress.finalW[list(f)].mean(0)
        a_, h_ = w[ix("upper_arm_"+side[i])]+w[ix("forearm_"+side[i])], w[ix("upper_arm_half_"+side[i])]
        prior[i] = h_, a_
    prior *= smooth(26, 80, np.abs(x[:, 0]))[:, None]
    for _ in range(10):
        prior = np.array([lerp(prior[i], np.mean([prior[j] for j in nb[i]], 0), .5) if i in nb and nb[i] else prior[i] for i in range(len(x))])
    best = np.zeros((len(x), 2))
    cand, poke = {}, {}
    for i in cloth:
        c, h, u = (np.einsum("pab,b->pa", Ms[:, ix(n)], hom[i])[:, :3]*1000 for n in ("chest", "upper_arm_half_"+side[i], "upper_arm_"+side[i]))
        ok = grid[((grid-prior[i])**2).sum(1) <= .30**2]
        ok = ok if len(ok) and prior[i].sum() > .02 else grid[:1]
        pos = c[None]+ok[:, None, :1]*(h-c)[None]+ok[:, None, 1:]*(u-c)[None]
        cost = np.zeros(len(ok))
        for k, tree in enumerate(trees):
            for j in range(len(ok)):
                q, n, _, _ = tree.find_nearest(Vector(pos[j, k]))
                sd = (Vector(pos[j, k])-q).dot(n)
                cost[j] += (2.5 if "overhead" in names[k] else 1)*min(max(0., 13-sd), 45)**2
        cand[i], poke[i] = (ok, pos), cost/len(trees)
        best[i] = ok[np.argmin(cost+900*((ok-prior[i])**2).sum(1))]
    now = {i: cand[i][1][int(np.argmin(((cand[i][0]-best[i])**2).sum(1)))] for i in cloth}
    rest = {i: np.array([np.linalg.norm(x[i]-x[j]) for j in nb[i]]) for i in cloth}
    for it in range(14):
        for i in cloth[::1 if it % 2 else -1]:
            ok, pos = cand[i]
            q = np.array([now[j] for j in nb[i]])
            d = np.linalg.norm(pos[:, None]-q[None], axis=-1)
            st = ((d-rest[i][None, :, None])**2).sum(1).mean(1)
            wn = np.mean([best[j] for j in nb[i]], 0)
            k = int(np.argmin(poke[i]+2.6*st+420*((ok-wn)**2).sum(1)))
            best[i], now[i] = ok[k], pos[k]
    for _ in range(6):
        best = np.array([lerp(best[i], np.mean([best[j] for j in nb[i]], 0), .5) if i in nb and nb[i] else best[i] for i in range(len(x))])
    W = part.finalW.copy()
    isc = np.isin(inv, cloth)
    for v in np.nonzero(isc)[0]:
        b, s_ = best[inv[v]], side[inv[v]]
        if b.sum() < .004:
            continue
        W[v] *= 0
        W[v, ix("upper_arm_half_"+s_)], W[v, ix("upper_arm_"+s_)] = b
        W[v, ix("chest")] = 1-b.sum()
    part.finalW = W
    print("NF viitan sovitus", len(cloth), "pistettä", len(names), "asentoa, läpi mm (ka)", round(float(np.mean([np.sqrt(poke[i].min()) for i in cloth])), 1))


def tuck(dress, dark):
    """Painaa mekon rintaa ja hartioita sisään viitan alla, jotta kangas ei pilkota viitan läpi iskuissa."""
    X = dress.arrays()[0].copy()
    top = {i for f, t in zip(dress.F, dress.T) if t in ("runko", "hartia", "hiha") for i in f}
    a = np.abs(X[:, 0])
    k = smooth(1215, 1262, X[:, 2])*smooth(262, 225, a)*np.isin(np.arange(len(X)), list(top))
    lift = 45*smooth(60, 85, a)                                  # olan päällä painetaan kaulukseen asti
    k = k*smooth(1440+lift, 1405+lift, X[:, 2])
    k = np.maximum(k, np.isin(np.arange(len(X)), list(top))*smooth(1385, 1400, X[:, 2])*smooth(1470, 1445, X[:, 2])*smooth(100, 70, a))
    dress.P = [X-dress.N*((8+5*smooth(90, 150, a))*k)[:, None]]
    dress.W, dress.C, dress.K = [np.concatenate(dress.W)], [np.concatenate(dress.C)], [np.concatenate(dress.K)]
    # Viitan alla mekko on viitan värinen: päälyönnissä kohoava hartia sulautuu viittaan eikä näytä repeämältä.
    slit = (a < 34)*(X[:, 1] < 0)*(X[:, 2] < 1388)
    m = np.isin(np.arange(len(X)), list(top))*(X[:, 2] > 1222)*(1-slit) > .5
    dress.K[0] = np.where(m[:, None], np.array(dark), dress.K[0])


F.hero_f = hero_f


def finish(p):
    p.N = P.welded_normals([p])[0]
    W = F.halve(p.arrays()[1])
    W = np.where(W < .004, 0, W)
    np.put_along_axis(W, np.argsort(-W, 1)[:, 4:], 0, 1)
    p.finalW = W/W.sum(1, keepdims=True)


def make_object(name, parts, mats, rig):
    n0, X, Fs, U, M = 0, [], [], [], []
    for p in parts:
        X.append(p.arrays()[0])
        Fs += [tuple(int(i)+n0 for i in f) for f in p.F]
        U += p.U
        M += p.M
        n0 += p.n
    me = bpy.data.meshes.new(name)
    me.from_pydata((np.concatenate(X)*.001).tolist(), [], Fs)
    used = [m for m in K.MATS if m in M]
    for m in used:
        me.materials.append(mats[m])
    me.polygons.foreach_set("material_index", [used.index(m) for m in M])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate([np.asarray(u).ravel() for u in U]).astype(np.float32))
    Kc = np.concatenate([p.colour() for p in parts])
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate([Kc, np.ones((n0, 1))], 1).astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True]*len(Fs))
    me.normals_split_custom_set_from_vertices([tuple(n) for p in parts for n in p.N])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    W = np.concatenate([p.finalW for p in parts])
    for b, bn in enumerate(P.BONES):
        g = ob.vertex_groups.new(name=bn)
        for i in np.nonzero(W[:, b])[0]:
            g.add([int(i)], float(W[i, b]), "REPLACE")
    ob.parent = rig
    ob.modifiers.new("Armature", "ARMATURE").object = rig
    print("NF", name, sum(len(f)-2 for f in Fs), "kolmiota")
    return ob


def make_rig(B):
    rig = B.src.copy()
    rig.data = B.src.data.copy()
    rig.name = rig.data.name = "RIG_hero_f"
    rig.animation_data_clear()
    bpy.context.scene.collection.objects.link(rig)
    for b in rig.pose.bones:
        b.matrix_basis = Matrix()
    bpy.context.view_layer.objects.active = rig
    rig.hide_set(False)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = rig.data.edit_bones
    for s in "LR":
        a, n = eb["upper_arm_"+s], eb.new("upper_arm_half_"+s)
        n.head, n.tail, n.roll, n.parent, n.use_connect = a.head, a.tail, a.roll, a.parent, False
    bpy.ops.object.mode_set(mode="OBJECT")
    for b in rig.data.bones:
        b["name"] = b.name
    return rig


def export(keep):
    main_scene, sc = bpy.context.window.scene, bpy.data.scenes.new("vienti")
    for o in keep:
        sc.collection.objects.link(o)
    bpy.context.window.scene = sc
    for o in keep:
        o.select_set(True)
    tmp = OUT.with_name("hero_f_dress.tmp.glb")
    bpy.ops.export_scene.gltf(
        filepath=str(tmp), export_format="GLB", use_selection=True, use_active_scene=True, export_image_format="WEBP", export_image_quality=84,
        export_vertex_color="NAME", export_vertex_color_name="Color", export_all_vertex_colors=False, export_apply=False,
        export_skins=True, export_animations=False, export_morph=False, export_yup=True, export_cameras=False, export_lights=False, export_extras=True)
    bpy.context.window.scene = main_scene
    size = tmp.stat().st_size
    os.replace(tmp, OUT)
    return size


def measure(B, groups):
    """Kuinka paljon sisempi kerros tulee ulomman läpi pelin asennoissa (mm, pahin asento)."""
    get = lambda n, tags=None: [(p, [f for f, t in zip(p.F, p.T) if not tags or t in tags]) for p in groups[n]]
    pairs = [("housut>mekko", get("trousers"), get("dress", ("helma", "alushelma")), 90), ("hiha>viitta", get("dress", ("runko", "hiha", "hartia")), get("cape", ("viitta",)), 25)]
    for name, inner, outer, depth in pairs:
        res = []
        for pn, M in B.poses.items():
            cat = lambda ls: (np.concatenate([P.pose(p.arrays()[0], p.finalW, M) for p, _ in ls]),
                              [tuple(i+o for i in f) for (p, fs), o in zip(ls, np.r_[0, np.cumsum([p.n for p, _ in ls])]) for f in fs])
            (ip, iF), (op, oF) = cat(inner), cat(outer)
            o = P.outside(ip, iF, op, oF, depth)
            res.append((float(o.max()), int((o > 4).sum()), pn))
        res.sort(reverse=True)
        print("NF", name, [(round(a), b, c) for a, b, c in res[:8]], "asentoja yli 10 mm:", sum(r[0] > 10 for r in res), "/", len(res))


def main():
    folk = F.load(["hero_f"])
    B = folk["hero_f"]
    groups = hero_f(B, B.cfg["tint"])
    for ps in groups.values():
        for p in ps:
            finish(p)
    # Lahkeen yläpää jää helman alle: se seuraa helmaa, jotta se ei pistä kankaasta läpi, kun polvi nousee juoksussa.
    for p in groups["trousers"]:
        X, zk = p.arrays()[0], B.b["shin_L"][2]
        k = smooth(zk+20, zk+105, X[:, 2])[:, None]
        p.finalW = lerp(p.finalW, B.skirt_w(X), k)
        c = np.array([1., 0, 0])*np.sign(X[:, :1])*B.b["thigh_L"][0]+X*[0, 1, 1]
        p.P = [X+(c-X)*[1, 0, 0]*.12*k]
        p.W, p.C, p.K = [np.concatenate(p.W)], [np.concatenate(p.C)], [np.concatenate(p.K)]
    fit_cape(B, groups['cape'][0], groups['dress'][0])
    tuck(groups['dress'][0], B.cfg['tint']['dark'])
    mats = {WOOL: K.material(WOOL, *K.wool(), .93), TRIM: K.material(TRIM, *trim_atlas(), .88), LEATHER: K.material(LEATHER, *K.leather(), .62),
            BRONZE: K.material(BRONZE, *K.bronze(), .40, 1.), WRAPS: K.material(WRAPS, *K.wrap_maps(), .93)}
    rig = make_rig(B)
    obs = [make_object("hero_f_"+n, ps, mats, rig) for n, ps in groups.items()]
    for k, m in mats.items():
        m.name = k.replace("Kyla", "HeroF")
    print("NF tiedosto", export([rig, *obs]))
    if "mittaa" in ARGS:
        measure(B, groups)


if __name__ == "__main__":
    main()

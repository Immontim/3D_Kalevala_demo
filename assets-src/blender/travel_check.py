"""Matkaväen läpimenomittaus: jokaisen leikkeen joka ruutu, syvin painuma millimetreinä (0 = ei läpimenoa).

Luvut: ulomman kerroksen pinnasta läpi tulevat verteksit (jalka > helma), käsi ja hiha varusteiden tai vaatteen
sisällä, kontti vaatteen tai päähineen sisällä, sauva vaatteen sisällä. Suunta luetaan lähimmän pinnan normaalista.
"""


def _verts(B, key, pred):
    o = B.objs[key]
    nm = [g.name for g in o.vertex_groups]
    return [v.index for v in o.data.vertices if pred({nm[e.group]: e.weight for e in v.groups}, v)]


def _deep(pts, tree, maxd, sign=-1):
    """Syvin painuma (m): sign -1 = piste pinnan sisäpuolella, +1 = piste pinnan ulkopuolella."""
    w, at = 0.0, None
    for c in pts:
        q, n, _, d = tree.find_nearest(c)
        if q is None or d > maxd:
            continue
        s = (c - q).dot(n) * sign
        if s > w and s > 0.5 * d:
            w, at = s, c
    return w, at


def travel_checks(B, clips=None, step=1):
    arm = lambda w, v: sum(x for g, x in w.items() if g.rsplit("_", 1)[0] in ("forearm", "hand", "finger1", "finger2", "finger3")) > 0.8
    A = {s: [("vartalo", _verts(B, "vartalo", lambda w, v, s=s: arm(w, v) and v.co.x * (1 if s == "L" else -1) > 0.15)),
             ("paita", _verts(B, "paita", lambda w, v, s=s: arm(w, v) and v.co.x * (1 if s == "L" else -1) > 0.15))] for s in "LR"}
    out = {}
    for name, (kind, n, st) in (clips or B.clips).items():
        if kind == "dead":
            continue
        r = {}
        def put(key, res, fr):
            v = round(res[0] * 1000, 1)
            if v > r.get(key, (0,))[0]:
                r[key] = (v, fr, tuple(round(x, 2) for x in res[1]))
        for fr in range(0, n, step if kind == "walk" else 30):
            full_pose(B, kind, fr / n, st)
            sk = B.objs["helma"]
            sp = skinned(sk)
            hem = min(c.z for c in sp)
            stree = BVHTree.FromPolygons(sp, [tuple(p.vertices) for p in sk.data.polygons])
            edge = set(range((B.info["rivit"] - 1) * B.info["n"], len(sp)))             # alareuna: sen alta näkyvä sääri ei ole läpimeno
            edge = {i for i, p in enumerate(sk.data.polygons) if any(v in edge for v in p.vertices)}
            for k in ("housut", "kaareet"):
                if k in B.objs:
                    put(k + ">helma", _deep([c for c in skinned(B.objs[k]) if c.z > hem + 0.05 and stree.find_nearest(c)[2] not in edge], stree, 0.04, 1), fr)
            gear = {k: solid_tree(B, [k]) for k in ("pussit", "puukko", "vyo", "liivi_helma", "esiliina", "kontti", "nyytti") if k in B.objs}
            gear["helma"] = stree
            for s in "LR":
                pts = [c for k, ids in A[s] for p in [skinned(B.objs[k])] for c in [p[i] for i in ids]]
                for k, t in gear.items():
                    put(f"kasi_{s}>{k}", _deep(pts, t, 0.03), fr)
            for k in ("pussit", "puukko"):
                for u in ("helma", "liivi_helma", "esiliina"):
                    if u in gear:
                        pv = B.waist_z
                        put(f"{k}>{u}", _deep([c for c in skinned(B.objs[k]) if c.z < pv - 0.0], gear[u], 0.03), fr)
            cloth = solid_tree(B, [k for k in ("paita", "liivi") if k in B.objs])
            pack = next((k for k in ("kontti", "nyytti") if k in B.objs), None)
            if pack:
                o = B.objs[pack]
                gi = o.vertex_groups["reppu"].index
                body = [v.index for v in o.data.vertices if any(e.group == gi and e.weight > 0.99 for e in v.groups)]
                pp = skinned(o)
                put(pack + ">vaate", _deep([pp[i] for i in body], cloth, 0.04), fr)
                put("paa>" + pack, _deep(skinned(B.objs["lakki"]), gear[pack], 0.03), fr)
            for pn, po in B.props.items():
                if pn == "kavelysauva" and not st:
                    continue
                M = bpy.data.objects["mount_" + pn].matrix_world
                pts = [M @ v.co for v in po.data.vertices]
                put(pn + ">vaate", _deep(pts, cloth, 0.04), fr)
                put(pn + ">helma", _deep(pts, stree, 0.04), fr)
                put(pn + ">jalat", _deep(pts, solid_tree(B, [k for k in ("kaareet", "kengat", "housut") if k in B.objs]), 0.04), fr)
                low = min(p.z for p in pts)
                if pn == "kavelysauva":
                    r["sauvan_karki_z_mm"] = (round(min(low * 1000, r.get("sauvan_karki_z_mm", (9e9,))[0]), 1),)
            for k in ("kengat",):
                z = min(c.z for c in skinned(B.objs[k]))
                r["kengat_z_mm"] = (round(min(z * 1000, r.get("kengat_z_mm", (9e9,))[0]), 1), round(max(z * 1000, r.get("kengat_z_mm", (0, -9e9))[1]), 1))
        out[name] = r
    return out

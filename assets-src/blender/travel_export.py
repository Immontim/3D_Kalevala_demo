"""Matkaväen vienti: GLB (leikkeet, muotoavaimet, perusvärit) ja asuvaihtoehdot matkavaki.json:iin.

Blenderin viejä ei kirjoita muotoavaimia jokaiseen leikkeeseen eikä tunnista perusvärin kertolaskua, joten ne lisätään
valmiiseen tiedostoon (finish_glb): weights-kanavat, baseColorFactor, verijäljen alfaleikkaus ja solmujen extras-tiedot.
"""

# Väriaineet, joita rautakaudella oli: morsinko (sininen), matara (punainen), kanerva ja koivunlehti (keltavihreä),
# jäkälät ja kuori (ruskeat) sekä värjäämätön villa. Lineaariset arvot kuten hahmojen varit-taulussa.
DYES = {
    "morsinko": (0.125, 0.185, 0.225), "tumma_morsinko": (0.055, 0.085, 0.125), "matara": (0.36, 0.075, 0.05), "haalea_matara": (0.36, 0.145, 0.075),
    "kanerva": (0.36, 0.27, 0.09), "koivunlehti": (0.20, 0.225, 0.095), "kuori": (0.17, 0.105, 0.06), "jakala": (0.22, 0.13, 0.13),
    "harmaa_villa": (0.30, 0.29, 0.26), "tumma_villa": (0.075, 0.065, 0.055), "vaalea_villa": (0.62, 0.56, 0.44), "pellava": (0.72, 0.64, 0.49), "raakapellava": (0.52, 0.44, 0.30),
}
HAIRS = {"vaalea": (0.56, 0.38, 0.18), "pellava": (0.72, 0.56, 0.33), "ruskea": (0.23, 0.115, 0.05), "tumma": (0.065, 0.04, 0.026), "punainen": (0.42, 0.13, 0.04),
         "maantie": (0.29, 0.185, 0.10), "harmaa": (0.42, 0.40, 0.37), "valkea": (0.72, 0.70, 0.65)}
# asu = (nimi, {materiaali: väri}, nauharivi 0..3, {osaryhmä: valinta tai None}); ensimmäinen on GLB:n oletus.
OUTFITS = {
    "kulkukauppias": [
        ("oletus", {}, 0, {}),
        ("matara", {"V_Paallys": "matara", "V_Housut": "harmaa_villa", "V_Hius": "tumma", "V_Turkis": (0.10, 0.075, 0.055), "V_Lakki": "tumma_villa"}, 2, {"tukka": "c", "parta": "c", "kantamus": "sakki"}),
        ("vihrea", {"V_Paallys": "koivunlehti", "V_Paita": "raakapellava", "V_Hius": "harmaa", "V_Turkis": (0.62, 0.55, 0.47)}, 1, {"tukka": "a", "parta": "b"}),
        ("paljas_paa", {"V_Paallys": "kuori", "V_Paita": "pellava", "V_Hius": "punainen", "V_Kaareet": "harmaa_villa"}, 2, {"tukka": "b", "parta": "b", "lakki": None}),
    ],
    "matkamies": [
        ("oletus", {}, 0, {}),
        ("sininen", {"V_Paallys": "morsinko", "V_Housut": "kuori", "V_Hius": "ruskea", "V_Lakki": "matara"}, 2, {"tukka": "b", "parta": "b"}),
        ("harmaa", {"V_Paallys": "harmaa_villa", "V_Housut": "tumma_villa", "V_Hius": "tumma", "V_Lakki": "kuori", "V_Kaareet": "vaalea_villa"}, 1, {"tukka": "c", "parta": None}),
        ("kanerva", {"V_Paallys": "kanerva", "V_Housut": "tumma_morsinko", "V_Hius": "punainen"}, 2, {"tukka": "a", "parta": "a", "lakki": None}),
    ],
    "matkanainen": [
        ("oletus", {}, 0, {}),
        ("sininen", {"V_Paallys": "morsinko", "V_Hius": "vaalea", "V_Lakki": "pellava"}, 1, {"tukka": "b", "lakki": None}),
        ("matara", {"V_Paallys": "matara", "V_Hius": "tumma", "V_Lakki": "harmaa_villa", "V_Paita": "pellava"}, 2, {"tukka": "c"}),
        ("ruskea", {"V_Paallys": "kuori", "V_Hius": "punainen", "V_Lakki": "kanerva"}, 1, {"tukka": "b", "esiliina": None}),
    ],
}
GROUP_OF = {"kontti": "kantamus", "sakki": "kantamus", "nyytti": "kantamus"}


def hexs(c):
    s = [12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055 for x in c]
    return "#" + "".join(f"{round(max(0, min(1, x)) * 255):02x}" for x in s)


def color_of(mat, v):
    return v if isinstance(v, tuple) else (HAIRS if mat == "V_Hius" else DYES)[v]


def outfit_nodes(B, sel):
    """Näkyvät osat asun valinnoilla: ryhmä -> a/b/c, kontti/sakki tai None (puuttuu)."""
    pick = {"tukka": "a", "parta": "a", "kantamus": "kontti" if "kontti" in B.objs else "nyytti"}
    pick.update(sel)
    out = []
    for k in B.objs:
        g = k.split("_")[0] if k[:5] in ("tukka", "parta") else GROUP_OF.get(k, k)
        if k in ("jalat", "veri"):
            continue
        if g in ("tukka", "parta"):
            ok = pick[g] is not None and k == f"{g}_{pick[g]}"
        elif g == "kantamus":
            ok = pick[g] == k
        else:
            ok = pick.get(g, True) is not None
        if ok:
            out.append(k)
    return out


def nauha_offset(k):
    """Esikatselun nauharivi: sama kuin glTF:n tekstuurisiirto offset.y = k / 4."""
    nt = CM["nauha"].node_tree
    for nd in [n for n in nt.nodes if n.type == 'TEX_IMAGE']:
        mp = nt.nodes.get("MAP") or nt.nodes.new("ShaderNodeMapping")
        mp.name = "MAP"
        uv = nt.nodes.get("UVN") or nt.nodes.new("ShaderNodeUVMap")
        uv.name = "UVN"
        nt.links.new(uv.outputs[0], mp.inputs[0])
        nt.links.new(mp.outputs[0], nd.inputs[0])
        mp.inputs[1].default_value = (0, -k / 4, 0)


def wear(B, i):
    """Pukee esikatseluun asun i; palauttaa näkyvien solmujen nimet."""
    nm, cols, row, sel = OUTFITS[B.name][i]
    for m, c in TINT.items():
        set_tint(m, color_of(m, cols[m]) if m in cols else c)
    nauha_offset(row)
    return [B.objs[k].name for k in outfit_nodes(B, sel)]


def outfits_json(B):
    """Asujen tiedot yhdestä hahmosta pelin käyttöön (värit sRGB-heksoina)."""
    n, pre = B.name, f"char_{B.name}_"
    groups = {}
    for k in B.objs:
        if k[:5] in ("tukka", "parta"):
            groups.setdefault(k[:5], []).append(pre + k)
        elif k in GROUP_OF:
            groups.setdefault("kantamus", []).append(pre + k)
    S = B.walk
    return {"tiedosto": f"{n}.glb", "pituus": B.height, "kavelynopeus": S["nopeus"], "vaihtoehdot": groups,
            "irrotettavat": [pre + k for k in ("lakki", "liivi", "liivi_helma", "esiliina", "korut", "vyo", "pussit", "puukko") if k in B.objs] + groups.get("kantamus", []) + list(B.props),
            "piilossa_oletuksena": [pre + k for k in B.objs if B.objs[k].name not in default_set(B)],
            "ryostetty": {"piiloon": [pre + k for k in ("lakki", "liivi", "liivi_helma", "esiliina", "korut", "vyo", "pussit", "puukko", "kontti", "sakki", "nyytti", "kaareet", "kengat") if k in B.objs] + list(B.props),
                          "esiin": [pre + "jalat", pre + "veri"], "leike": "kuollut"},
            "oletusvarit": {m: hexs(c) for m, c in TINT.items()},
            "asut": [{"nimi": a, "varit": {m: hexs(color_of(m, c)) for m, c in cols.items()}, "nauha": row, "osat": sel} for a, cols, row, sel in OUTFITS[n]],
            "varikartta": {"kankaat": {k: hexs(c) for k, c in DYES.items()}, "hiukset": {k: hexs(c) for k, c in HAIRS.items()}}}


def compact(js, buf):
    """Painot ja verteksivärit tavuiksi (normalisoitu, glTF:n perusominaisuus) ja puskuri uudelleen ilman tyhjiä osia:
    tiedosto pienenee noin viidenneksen, eikä peliin tarvita laajennuksia."""
    views = [bytes(buf[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]) for v in js["bufferViews"]]
    for kind, src in (("WEIGHTS_0", (5126, np.float32, 1.0)), ("COLOR_0", (5123, np.uint16, 65535.0))):
        for i in {p["attributes"][kind] for m in js["meshes"] for p in m["primitives"] if kind in p["attributes"]}:
            acc = js["accessors"][i]
            if acc["componentType"] != src[0]:
                continue
            x = np.frombuffer(views[acc["bufferView"]], dtype=src[1]).reshape(acc["count"], 4).astype(np.float64) / src[2]
            q = np.rint(x * 255).astype(np.int64)
            if kind == "WEIGHTS_0":                          # summan pitää olla täsmälleen 255
                r = np.arange(len(q))
                q[r, np.argmax(q, axis=1)] += 255 - q.sum(axis=1)
            views[acc["bufferView"]] = q.astype(np.uint8).tobytes()
            acc.update({"componentType": 5121, "normalized": True})
            acc.pop("min", None), acc.pop("max", None)
    out = bytearray()
    for v, b in zip(js["bufferViews"], views):
        while len(out) % 4:
            out.append(0)
        v["byteOffset"], v["byteLength"] = len(out), len(b)
        v.pop("byteStride", None)
        out += b
    while len(out) % 4:
        out.append(0)
    return out


def finish_glb(path, B):
    data = open(path, "rb").read()
    n = struct.unpack_from("<I", data, 12)[0]
    js = json.loads(data[20:20 + n])
    b0 = 20 + n
    binlen = struct.unpack_from("<I", data, b0)[0]
    buf = bytearray(data[b0 + 8:b0 + 8 + binlen])
    def accessor(arr, typ):
        while len(buf) % 4:
            buf.append(0)
        a = np.asarray(arr, dtype=np.float32)
        js["bufferViews"].append({"buffer": 0, "byteOffset": len(buf), "byteLength": a.nbytes})
        buf.extend(a.tobytes())
        acc = {"bufferView": len(js["bufferViews"]) - 1, "componentType": 5126, "count": int(a.size), "type": typ}
        if len(a) and a.ndim == 1:
            acc.update({"min": [float(a.min())], "max": [float(a.max())]})
        js["accessors"].append(acc)
        return len(js["accessors"]) - 1
    skip = {B.objs[k].name for k in B.objs} - set(default_set(B))
    for nd in js["nodes"]:
        if nd.get("name") in skip:
            nd.setdefault("extras", {})["oletus"] = False
    for a in js["animations"]:
        kind, fr, st = B.clips[a["name"]]
        T = fr / 30
        for ni, nd in enumerate(js["nodes"]):
            if "mesh" not in nd or not js["meshes"][nd["mesh"]].get("weights"):
                continue
            names = js["meshes"][nd["mesh"]]["extras"]["targetNames"]
            if kind == "walk":
                times = [T * k / WALK_K for k in range(WALK_K + 1)]
                rows = [[1.0 if nm == f"kavely_{k % WALK_K}" else 0.0 for nm in names] for k in range(WALK_K + 1)]
            else:
                w = [1.0 if nm == {"idle": "seisoo", "dead": "kuollut"}[kind] else 0.0 for nm in names]
                times, rows = [0.0, T], [w, w]
            a["samplers"].append({"input": accessor(times, "SCALAR"), "output": accessor(np.array(rows).ravel(), "SCALAR"), "interpolation": "LINEAR"})
            a["channels"].append({"sampler": len(a["samplers"]) - 1, "target": {"node": ni, "path": "weights"}})
        if kind == "walk":
            a["extras"] = {"nopeus": B.walk["nopeus"]}
    for m in js["meshes"]:
        if "weights" in m:
            m["weights"] = [0.0] * len(m["weights"])
    for m in js["materials"]:
        if m["name"] in TINT:
            m["pbrMetallicRoughness"]["baseColorFactor"] = [round(x, 5) for x in TINT[m["name"]]] + [1.0]
        if m["name"] == "T_Veri":
            m["alphaMode"], m["alphaCutoff"] = "MASK", 0.5
    buf = compact(js, buf)
    js["buffers"][0]["byteLength"] = len(buf)
    out = json.dumps(js, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    out += b" " * (-len(out) % 4)
    with open(path, "wb") as fh:
        fh.write(b"glTF" + struct.pack("<II", 2, 12 + 8 + len(out) + 8 + len(buf)) + struct.pack("<I", len(out)) + b"JSON" + out + struct.pack("<I", len(buf)) + b"BIN\0" + bytes(buf))
    return js, len(buf)


def export_person(B, out_dir):
    """Vie assets/<nimi>.glb: RIG (leikkeet), hahmon osat, mount-pisteet ja irralliset esineet origossaan."""
    rig, path = B.rig, os.path.join(out_dir, B.name + ".glb")
    rig.animation_data_clear()
    reset_pose(rig)
    set_keys(B, "rest")
    for a in list(bpy.data.actions):
        if a.name not in B.clips:
            bpy.data.actions.remove(a)
    for m in TINT:                                           # perusväri lisätään jälkikäteen: viejälle jää pelkkä tekstuuri
        set_tint(m, TINT[m])
        nt = bpy.data.materials[m].node_tree
        nt.links.new(nt.nodes["TINT"].inputs[6].links[0].from_socket, nt.nodes["Principled BSDF"].inputs["Base Color"])
    other = bpy.data.objects.get("RIG")
    if other is not None:
        other.name = "RIG__tmp"
    rn, rig.name = rig.name, "RIG"
    try:
        for o in bpy.context.view_layer.objects:
            o.select_set(False)
        for o in [rig] + list(B.objs.values()) + list(B.props.values()) + [bpy.data.objects["mount_" + p] for p in B.props]:
            o.hide_set(False)
            o.select_set(True)
        for o in B.props.values():
            o.matrix_world = Matrix.Identity(4)
        bpy.context.view_layer.objects.active = rig
        ad = rig.animation_data_create()                     # viejä löytää muut leikkeet vain, kun yksi on käytössä
        ad.action = bpy.data.actions["seisoo"]
        ad.action_slot = ad.action.slots[0]
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=85,
            export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
            export_apply=False, export_skins=True, export_yup=True, export_cameras=False, export_lights=False,
            export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
            export_optimize_animation_size=True, export_reset_pose_bones=True,
            export_morph=True, export_morph_normal=True, export_morph_animation=False, export_try_sparse_sk=True)
    finally:
        rig.animation_data_clear()
        rig.name = rn
        if other is not None:
            other.name = "RIG"
        for m in TINT:
            nt = bpy.data.materials[m].node_tree
            nt.links.new(nt.nodes["TINT"].outputs[2], nt.nodes["Principled BSDF"].inputs["Base Color"])
    js, nb = finish_glb(path, B)
    return {"mt": round(os.path.getsize(path) / 1e6, 2), "solmut": len(js["nodes"]), "luita": len(js["skins"][0]["joints"]), "skinneja": len(js["skins"]),
            "leikkeet": {a["name"]: len(a["channels"]) for a in js["animations"]}, "materiaalit": [m["name"] for m in js["materials"]],
            "kuvat": {i.get("name"): js["bufferViews"][i["bufferView"]]["byteLength"] // 1024 for i in js.get("images", [])}}


def save_person(B, path):
    """Oma lähdetiedosto: vain hahmon kokoelma ja sen käyttämä data (ei Gitissä)."""
    col = "MATKA_" + B.name.upper()
    keep = set(bpy.data.collections[col].objects)
    for o in list(bpy.data.objects):
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.collections):
        if c.name != col:
            bpy.data.collections.remove(c)
    hide = {B.objs[k].name for k in B.objs} - set(default_set(B))
    for o in keep:
        o.hide_render = o.name in hide
        o.hide_set(o.name in hide)
    B.rig.animation_data_create().action = bpy.data.actions["kavely"]
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True, copy=False)
    return round(os.path.getsize(path) / 1e6, 1)

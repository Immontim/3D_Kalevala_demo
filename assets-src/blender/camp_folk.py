"""Pohjolan pääleirin henkilöiden yhteiset apurit: kuvioiden jälkimaalaus, taisteluasentojen esikatselu ja GLB-vienti.

char_kouranen.py ja char_sisko.py lukevat tämän char_travel.py:n jälkeen samaan nimiavaruuteen. Tiedosto ei tee yksin mitään.
"""


def paint(ob, fn):
    """Kertoo verteksivärit kulmittain: fn(paikka, materiaalin nimi, painot) -> (r, g, b) tai None. Lepoasennossa ennen muunnosta."""
    me, names = ob.data, [g.name for g in ob.vertex_groups]
    att = me.color_attributes["Col"]
    W = [{names[g.group]: g.weight for g in v.groups} for v in me.vertices]
    for p in me.polygons:
        m = me.materials[p.material_index].name
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            k = fn(me.vertices[vi].co, m, W[vi])
            if k is not None:
                c = att.data[li].color
                att.data[li].color = (c[0] * k[0], c[1] * k[1], c[2] * k[2], 1)


def noise3(c, f=1.0, seed=0.0):
    """Halpa tasainen kohina -1..1."""
    x, y, z = c.x * f + seed, c.y * f + 1.7 * seed, c.z * f - seed
    return (math.sin(x * 1.0 + 2.1 * math.sin(y * 0.7 + z)) + math.sin(y * 1.3 + 1.7 * math.sin(z * 0.9 + x)) + math.sin(z * 1.1 + 1.9 * math.sin(x * 0.8 - y))) / 3


def add_soot(px, strokes, rgb, seed=3, rough=0.30):
    """Noki kasvotekstuuriin: strokes = [([(x, z), ...], leveys m, peitto)], koordinaatit vakiopään mitoissa (x = hahmon vasen +)."""
    hw, z0, hz = FACE_UV
    n = px.shape[0]
    rs = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    X, Z = (xx / n * 2 - 1) * hw, z0 + yy / n * hz
    def noise(m):
        g = rs.uniform(-1, 1, (m + 1, m + 1))
        i = np.linspace(0, m, n, endpoint=False)
        k = i.astype(int)
        t = (i - k) ** 2 * (3 - 2 * (i - k))
        gx = g[:, k] * (1 - t) + g[:, k + 1] * t
        return gx[k] * (1 - t)[:, None] + gx[k + 1] * t[:, None]
    nn, nf = noise(26), noise(110)
    out = px.copy()
    for pts, w, a in strokes:
        best = np.full((n, n), 9.0)
        for (x0, za), (x1, zb) in zip(pts, pts[1:]):
            dx, dz = x1 - x0, zb - za
            t = np.clip(((X - x0) * dx + (Z - za) * dz) / max(1e-9, dx * dx + dz * dz), 0, 1)
            best = np.minimum(best, np.hypot(X - x0 - t * dx, Z - za - t * dz))
        m = np.clip((w * (1 + rough * nn + 0.10 * nf) - best) / (w * 0.75) + 0.5, 0, 1) * np.clip(a * (1 + 0.25 * nf), 0, 1)
        out = out * (1 - m[..., None] * (1 - np.array(rgb)))
    return np.clip(out, 0, 1).astype(np.float32)


def own_material(key, name, px, nor=None, rough=0.9, two=True, tint=None):
    m = pbr(name, img_from_px(px, name.lower() + "_vari"), img_from_px(nor, name.lower() + "_nor", "Non-Color") if nor is not None else None, rough=rough, twosided=two)
    m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.0
    if tint:
        tint_node(m, tint)
    CM[key] = m
    return m


def clear_col(col):
    if col in bpy.data.collections:
        for o in list(bpy.data.collections[col].objects):
            bpy.data.objects.remove(o, do_unlink=True)


# ---------- taisteluasennot (pohja_poses.json) ----------
def combat_pose(rig, name, src="hoikka"):
    """Pohjan soturin asennon kierrot tälle luurangolle: kierrot samat, nivelten paikat omasta mitoituksesta."""
    P = json.load(open(os.path.join(FOLK_DIR, "pohja_poses.json"), encoding="utf-8"))[src][name]
    M, order = {}, list(rig.data.bones)
    reset_pose(rig)
    for b in order:
        m = P[b.name]
        X = Matrix([m[0:4], m[4:8], m[8:12], m[12:16]])
        R = X.to_3x3().to_4x4()
        h = b.head_local
        h1 = M[b.parent.name] @ h if b.parent else X @ h
        M[b.name] = Matrix.Translation(h1) @ R @ Matrix.Translation(-h)
    for b in order:
        rig.pose.bones[b.name].matrix = M[b.name] @ b.matrix_local
        bpy.context.view_layer.update()
    return M


def in_hand(ob, rig, side, p, d, roll=0.0):
    """Esine (origo otteessa, varsi -Y päätä kohti) käteen: p, d ovat lepoasennon otekanava Blenderin koordinaateissa."""
    hb = rig.data.bones["hand_" + side]
    y = -d.normalized()
    x = y.cross(V((0, 0, 1))).normalized()
    F = Matrix((x, y, x.cross(y))).transposed() @ Matrix.Rotation(roll, 3, 'Y')
    M0 = Matrix.Translation(p) @ F.to_4x4()
    ob.parent = None
    ob.matrix_world = rig.matrix_world @ rig.pose.bones["hand_" + side].matrix @ hb.matrix_local.inverted() @ M0


def strip(paths, out, cols=None):
    """Kuvat yhdeksi vedokseksi Blenderin omalla numpylla."""
    ims = []
    for q in paths:
        im = bpy.data.images.load(q)
        w, h = im.size
        ims.append(np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4))
        bpy.data.images.remove(im)
        os.remove(q)
    cols = cols or len(ims)
    rows = [np.concatenate(ims[i:i + cols] + [np.zeros_like(ims[0])] * (cols - len(ims[i:i + cols])), 1) for i in range(0, len(ims), cols)]
    a = np.concatenate(rows[::-1], 0)
    im = bpy.data.images.new("_strip", a.shape[1], a.shape[0], alpha=False)
    im.pixels.foreach_set(a.ravel())
    im.filepath_raw, im.file_format = out, 'PNG'
    im.save()
    bpy.data.images.remove(im)
    return out


# ---------- vienti ----------
def tiivista_morph(js, buf, mesh):
    """Muotoavaimet harvoina: vain verteksit, joiden paikka muuttuu (viejän normaalikohina pois), ja käyttämättömät puskurinäkymät tyhjiksi."""
    def view(b):
        while len(buf) % 4:
            buf.append(0)
        js["bufferViews"].append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(b)})
        buf.extend(b)
        return len(js["bufferViews"]) - 1
    def luku(v, off, typ, n):
        w = js["bufferViews"][v]
        o = w.get("byteOffset", 0) + off
        return np.frombuffer(bytes(buf[o:o + n * np.dtype(typ).itemsize]), dtype=typ)
    def dense(a):
        x = luku(a["bufferView"], a.get("byteOffset", 0), np.float32, a["count"] * 3).reshape(-1, 3).copy() if "bufferView" in a else np.zeros((a["count"], 3), np.float32)
        if "sparse" in a:
            q = a["sparse"]
            ix = luku(q["indices"]["bufferView"], q["indices"].get("byteOffset", 0), {5121: np.uint8, 5123: np.uint16, 5125: np.uint32}[q["indices"]["componentType"]], q["count"])
            x[ix] = luku(q["values"]["bufferView"], q["values"].get("byteOffset", 0), np.float32, q["count"] * 3).reshape(-1, 3)
        return x
    for p in mesh["primitives"]:
        for t in p["targets"]:
            A = {k: js["accessors"][i] for k, i in t.items()}
            D = {k: dense(a) for k, a in A.items()}
            ix = np.nonzero(np.abs(D["POSITION"]).max(axis=1) > 2e-5)[0]
            if not len(ix):
                ix = np.array([0])
            iv = view(ix.astype(np.uint16).tobytes())
            for k, a in A.items():
                x = D[k][ix].astype(np.float32)
                a.pop("bufferView", None), a.pop("byteOffset", None)
                a["sparse"] = {"count": len(ix), "indices": {"bufferView": iv, "componentType": 5123}, "values": {"bufferView": view(x.tobytes())}}
                if k == "POSITION":
                    full = np.concatenate([x, np.zeros((1, 3), np.float32)])
                    a["min"], a["max"] = [float(q) for q in full.min(axis=0)], [float(q) for q in full.max(axis=0)]
    used = {a[k] for a in js["accessors"] for k in ("bufferView",) if k in a} | {a["sparse"][k]["bufferView"] for a in js["accessors"] if "sparse" in a for k in ("indices", "values")}
    used |= {i["bufferView"] for i in js.get("images", []) if "bufferView" in i}
    at = {v: k for k, v in enumerate(sorted(used))}
    js["bufferViews"] = [js["bufferViews"][v] for v in sorted(used)]
    for a in js["accessors"]:
        if "bufferView" in a:
            a["bufferView"] = at[a["bufferView"]]
        if "sparse" in a:
            for k in ("indices", "values"):
                a["sparse"][k]["bufferView"] = at[a["sparse"][k]["bufferView"]]
    for i in js.get("images", []):
        i["bufferView"] = at[i["bufferView"]]


def export_camp(path, rig, objs, clips=None, morph=None):
    """GLB: luuranko nimellä RIG, objs sekä clips (nimi -> silmukka). Perusvärit (TINT) kirjoitetaan jälkikäteen.
    morph: (solmu, {leike: [[arvo avainta kohti] joka ruudulla]}) = muotoavainten raidat; muissa leikkeissä arvot ovat 0."""
    for m in TINT:
        nt = bpy.data.materials[m].node_tree
        nt.links.new(nt.nodes["TINT"].inputs[6].links[0].from_socket, nt.nodes["Principled BSDF"].inputs["Base Color"])
    rig.animation_data_clear()
    reset_pose(rig)
    for a in list(bpy.data.actions):
        if a.name not in (clips or {}):
            bpy.data.actions.remove(a)
    other = bpy.data.objects.get("RIG")
    if other is not None and other is not rig:
        other.name = "RIG__tmp"
    rn, rig.name = rig.name, "RIG"
    try:
        for o in bpy.context.view_layer.objects:
            o.select_set(False)
        for o in [rig] + objs:
            o.hide_set(False)
            o.hide_viewport = False
            o.select_set(True)
        bpy.context.view_layer.objects.active = rig
        if clips:
            ad = rig.animation_data_create()
            ad.action = bpy.data.actions[next(iter(clips))]
            ad.action_slot = ad.action.slots[0]
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=85,
            export_vertex_color='NAME', export_vertex_color_name='Col', export_all_vertex_colors=False,
            export_apply=False, export_skins=True, export_yup=True, export_cameras=False, export_lights=False, export_morph=morph is not None, export_morph_animation=False,
            export_animations=bool(clips), export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
            export_optimize_animation_size=True, export_reset_pose_bones=True)
    finally:
        rig.animation_data_clear()
        rig.name = rn
        if other is not None and other is not rig:
            other.name = "RIG"
        for m in TINT:
            nt = bpy.data.materials[m].node_tree
            nt.links.new(nt.nodes["TINT"].outputs[2], nt.nodes["Principled BSDF"].inputs["Base Color"])
    data = open(path, "rb").read()
    n = struct.unpack_from("<I", data, 12)[0]
    js = json.loads(data[20:20 + n])
    buf = bytearray(data[28 + n:28 + n + struct.unpack_from("<I", data, 20 + n)[0]])
    sc = js["scenes"][0]                                       # lähdetiedoston muut luurangot pois tyhjinä solmuina
    sc["nodes"] = [i for i in sc["nodes"] if js["nodes"][i]["name"] in {"RIG", *(o.name for o in objs)}]
    keep, todo = set(), list(sc["nodes"])
    while todo:
        i = todo.pop()
        keep.add(i)
        todo += js["nodes"][i].get("children", [])
    for an in js.get("animations", []):
        an["channels"] = [c for c in an["channels"] if c["target"]["node"] in keep]
    for m in js["materials"]:
        if m["name"] in TINT:
            m["pbrMetallicRoughness"]["baseColorFactor"] = [round(x, 5) for x in TINT[m["name"]]] + [1.0]
    if morph:
        def acc(vals, **kw):
            while len(buf) % 4:
                buf.append(0)
            js["bufferViews"].append({"buffer": 0, "byteOffset": len(buf), "byteLength": 4 * len(vals)})
            buf.extend(struct.pack(f"<{len(vals)}f", *vals))
            js["accessors"].append({"bufferView": len(js["bufferViews"]) - 1, "componentType": 5126, "count": len(vals), "type": "SCALAR", **kw})
            return len(js["accessors"]) - 1
        node = next(i for i, x in enumerate(js["nodes"]) if x["name"] == morph[0])
        mesh = js["meshes"][js["nodes"][node]["mesh"]]
        mesh["weights"] = [0.0] * len(mesh["primitives"][0]["targets"])
        tiivista_morph(js, buf, mesh)
        fps = bpy.context.scene.render.fps
        for a in js["animations"]:
            v = morph[1].get(a["name"])
            if v is None:
                continue
            keep = [i for i in range(len(v)) if i in (0, len(v) - 1) or not v[i - 1] == v[i] == v[i + 1]]
            t = [i / fps for i in keep]
            a["samplers"].append({"input": acc(t, min=[t[0]], max=[t[-1]]), "output": acc([float(x) for i in keep for x in v[i]]), "interpolation": "LINEAR"})
            a["channels"].append({"sampler": len(a["samplers"]) - 1, "target": {"node": node, "path": "weights"}})
    buf = compact(js, buf)
    js["buffers"][0]["byteLength"] = len(buf)
    out = json.dumps(js, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    out += b" " * (-len(out) % 4)
    with open(path, "wb") as fh:
        fh.write(b"glTF" + struct.pack("<II", 2, 28 + len(out) + len(buf)) + struct.pack("<I", len(out)) + b"JSON" + out + struct.pack("<I", len(buf)) + b"BIN\0" + bytes(buf))
    return {"mt": round(os.path.getsize(path) / 1e6, 2), "luita": len(js["skins"][0]["joints"]), "materiaalit": [m["name"] for m in js["materials"]],
            "leikkeet": [a["name"] for a in js.get("animations", [])]}

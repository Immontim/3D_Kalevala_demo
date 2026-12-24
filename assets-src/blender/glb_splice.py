"""Vaihtaa valmiin GLB:n nimetyt vaateosat uusiin koskematta vartaloon, luurankoon, leikkeisiin tai muihin osiin.

splice(pohja, osat, tulos, solmut): `osat` on Blenderistä viety GLB, jossa on samannimiset solmut ja luut kuin pohjassa.
- Solmun verkko vaihtuu, solmu, sen extras-tiedot ja paikka luurangossa säilyvät.
- Samannimisen materiaalin kartat, karheus ja metallisuus tulevat uudesta, mutta perusväri (baseColorFactor) pohjasta, koska peli ja
  matkavaki.json värjäävät asut sillä. `keep`-listan materiaalit pysyvät kokonaan pohjan omina.
- Käyttämättömiksi jääneet verkot, kuvat ja puskurit jätetään pois. Ei tarvitse Blenderiä eikä numpya.
"""
import copy
import json
import struct


def read(path):
    data = open(path, "rb").read()
    size = struct.unpack_from("<I", data, 12)[0]
    js = json.loads(data[20:20 + size])
    return js, data[28 + size:28 + size + struct.unpack_from("<I", data, 20 + size)[0]]


def _textures(material):
    """Kaikki materiaalin tekstuuriviittaukset ({"index": n}), myös laajennuksissa."""
    found = []
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k.endswith("Texture") and isinstance(v, dict) and "index" in v:
                    found.append(v)
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(material)
    return found


def _image(tex):
    for ext in (tex.get("extensions") or {}).values():
        if "source" in ext:
            return ext
    return tex


def splice(base, parts, out, nodes, keep=()):
    A, abin = read(base)
    B, bbin = read(parts)
    bins = (abin, bbin)
    J = copy.deepcopy(A)
    views = [(0, v) for v in A.get("bufferViews", [])]                  # (lähde, näkymä) tuloksen järjestyksessä
    extra = {}                                                         # purettu data: näkymä -> tavut
    va, aa, ta, ma = {}, {}, {}, {}

    def view(i):
        if i not in va:
            va[i] = len(views)
            views.append((1, B["bufferViews"][i]))
        return va[i]

    def accessor(i, data=None):
        key = i if data is None else None
        if key is not None and key in aa:
            return aa[key]
        acc = copy.deepcopy(B["accessors"][i])
        for part in ("indices", "values"):
            if "sparse" in acc:
                acc["sparse"][part]["bufferView"] = view(acc["sparse"][part]["bufferView"])
        if data is not None:
            extra[len(views)] = data
            views.append((2, {"byteLength": len(data), "target": 34962}))
            acc["bufferView"], acc["byteOffset"] = len(views) - 1, 0
        elif "bufferView" in acc:
            acc["bufferView"] = view(acc["bufferView"])
        J["accessors"].append(acc)
        if key is not None:
            aa[key] = len(J["accessors"]) - 1
        return len(J["accessors"]) - 1

    def texture(i):
        if i in ta:
            return ta[i]
        tex = copy.deepcopy(B["textures"][i])
        slot = _image(tex)
        img = copy.deepcopy(B["images"][slot["source"]])
        img["bufferView"] = view(img["bufferView"])
        J.setdefault("images", []).append(img)
        slot["source"] = len(J["images"]) - 1
        if "sampler" in tex:
            J.setdefault("samplers", []).append(copy.deepcopy(B["samplers"][tex["sampler"]]))
            tex["sampler"] = len(J["samplers"]) - 1
        J.setdefault("textures", []).append(tex)
        ta[i] = len(J["textures"]) - 1
        return ta[i]

    names = {m["name"]: i for i, m in enumerate(J["materials"])}

    def material(i):
        if i in ma:
            return ma[i]
        new = copy.deepcopy(B["materials"][i])
        name = new["name"]
        if name in names and name in keep:
            ma[i] = names[name]
            return ma[i]
        for t in _textures(new):
            t["index"] = texture(t["index"])
        if name in names:
            old = J["materials"][names[name]]
            factor = old.get("pbrMetallicRoughness", {}).get("baseColorFactor")
            new.setdefault("pbrMetallicRoughness", {}).pop("baseColorFactor", None)
            if factor:
                new["pbrMetallicRoughness"]["baseColorFactor"] = factor
            if "extras" in old:
                new["extras"] = old["extras"]
            J["materials"][names[name]] = new
            ma[i] = names[name]
        else:
            J["materials"].append(new)
            names[name] = ma[i] = len(J["materials"]) - 1
        return ma[i]

    def joints(i, skin_b, skin_a):
        """JOINTS_0 pohjan luuston järjestykseen luiden nimien mukaan."""
        order = {J["nodes"][n]["name"]: k for k, n in enumerate(J["skins"][skin_a]["joints"])}
        bone = [B["nodes"][n].get("extras", {}).get("name") or B["nodes"][n]["name"] for n in B["skins"][skin_b]["joints"]]
        lost = [b for b in bone if b not in order]
        acc, bv = B["accessors"][i], B["bufferViews"][B["accessors"][i]["bufferView"]]
        code, size = {5121: ("B", 1), 5123: ("H", 2)}[acc["componentType"]]
        step, start = bv.get("byteStride", 4 * size), bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        rows = [struct.unpack_from("<4" + code, bbin, start + k * step) for k in range(acc["count"])]
        table = [order.get(b, 0) for b in bone]
        used = {j for r in rows for j in r}
        # Vartalosta puuttuva luu kelpaa vain, jos sitä ei käytä yksikään verteksi (viejä täyttää tyhjät paikat nollaluulla).
        if any(bone[j] in lost for j in used if j):
            raise ValueError(f"luita puuttuu pohjasta: {lost}")
        return b"".join(struct.pack("<4" + code, *(table[j] for j in r)) for r in rows)

    where = {n.get("name"): n for n in J["nodes"]}
    source = {n.get("name"): n for n in B["nodes"] if "mesh" in n}
    for name in nodes:
        old, new = where[name], source[name]
        mesh = copy.deepcopy(B["meshes"][new["mesh"]])
        before = J["meshes"][old["mesh"]]
        mesh["name"] = before.get("name", name)
        if "weights" in before and "weights" not in mesh:
            raise ValueError(f"{name}: pohjassa on muotoavain, uudessa ei")
        for key in ("extras",):
            if key in before:
                mesh[key] = before[key]
        for prim in mesh["primitives"]:
            attrs = prim["attributes"]
            for sem, i in list(attrs.items()):
                attrs[sem] = accessor(i, joints(i, new["skin"], old["skin"])) if sem == "JOINTS_0" else accessor(i)
            if "indices" in prim:
                prim["indices"] = accessor(prim["indices"])
            for target in prim.get("targets", []):
                for sem in target:
                    target[sem] = accessor(target[sem])
            prim["material"] = material(prim["material"])
        J["meshes"].append(mesh)
        old["mesh"] = len(J["meshes"]) - 1
    for key in ("extensionsUsed", "extensionsRequired"):
        both = sorted(set(J.get(key, [])) | set(B.get(key, [])))
        if both:
            J[key] = both

    _prune(J)
    blob, kept, moved = bytearray(), [], {}
    for i in _used_views(J):
        src, v = views[i]
        v = dict(v)
        raw = extra[i] if src == 2 else bins[src][v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        blob += b"\0" * (-len(blob) % 4)
        v.update(buffer=0, byteOffset=len(blob))
        blob += raw
        moved[i] = len(kept)
        kept.append(v)
    _each_view(J, lambda i: moved[i])
    J["bufferViews"] = kept
    blob += b"\0" * (-len(blob) % 4)
    J["buffers"] = [{"byteLength": len(blob)}]
    text = json.dumps(J, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(out, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)))
        fh.write(struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    return 28 + len(text) + len(blob)


def _keep(J, key, used):
    """Poistaa käyttämättömät ja palauttaa vanha -> uusi numero."""
    order = sorted(used)
    table = {old: k for k, old in enumerate(order)}
    if key in J:
        J[key] = [J[key][i] for i in order]
        if not J[key]:
            del J[key]
    return table


def _prune(J):
    t = _keep(J, "meshes", {n["mesh"] for n in J["nodes"] if "mesh" in n})
    for n in J["nodes"]:
        if "mesh" in n:
            n["mesh"] = t[n["mesh"]]
    prims = [p for m in J["meshes"] for p in m["primitives"]]
    t = _keep(J, "materials", {p["material"] for p in prims})
    for p in prims:
        p["material"] = t[p["material"]]
    refs = [r for m in J["materials"] for r in _textures(m)]
    t = _keep(J, "textures", {r["index"] for r in refs})
    for r in refs:
        r["index"] = t[r["index"]]
    slots = [_image(x) for x in J.get("textures", [])]
    t = _keep(J, "images", {s["source"] for s in slots})
    for s in slots:
        s["source"] = t[s["source"]]
    dicts = [d for p in prims for d in [p["attributes"], *p.get("targets", [])]]
    holders = [(d, k) for d in dicts for k in d] + [(p, "indices") for p in prims if "indices" in p]
    holders += [(s, "inverseBindMatrices") for s in J.get("skins", []) if "inverseBindMatrices" in s]
    holders += [(s, k) for a in J.get("animations", []) for s in a["samplers"] for k in ("input", "output")]
    t = _keep(J, "accessors", {d[k] for d, k in holders})
    for d, k in holders:
        d[k] = t[d[k]]


def _view_holders(J):
    for a in J["accessors"]:
        if "bufferView" in a:
            yield a
        for part in ("indices", "values"):
            if "sparse" in a:
                yield a["sparse"][part]
    for i in J.get("images", []):
        if "bufferView" in i:
            yield i


def _used_views(J):
    return sorted({h["bufferView"] for h in _view_holders(J)})


def _each_view(J, change):
    for h in _view_holders(J):
        h["bufferView"] = change(h["bufferView"])

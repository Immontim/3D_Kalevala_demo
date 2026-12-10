"""Matkaväen osat: materiaalit, vartalon ja kasvojen muotoilu, vaatteet, hiukset ja varusteet.

char_travel.py lukee tämän char_runolaulaja.py:n jälkeen samaan nimiavaruuteen. Osat tehdään vakiovartalon
mitoissa (BODY / BODY_F) ja muunnetaan hahmon omiin mittasuhteisiin vasta lopuksi (char_travel.reshape_to).

Vaihdettavat värit: materiaalit, joiden nimi alkaa `V_`, ovat neutraalin vaaleita (tekstuuri ja verteksivärit),
ja sävy tulee vain materiaalin perusväristä (glTF baseColorFactor = three.js material.color). `T_`-materiaalien
väri on tekstuurissa ja verteksiväreissä.
"""

# ---------- materiaalit ----------
NAUHA_ROWS = 4
TINT = {}                     # materiaalin nimi -> lineaarinen perusväri (kirjoitetaan GLB:hen)


def neutral_px(path, name, contrast=1.0, mean=0.80, size=512):
    """Kankaan rakenne ilman väriä: harmaasävy, jonka keskiarvo on mean."""
    px = get_px(load_img(path, name + "_src", size))[..., :3]
    lum = px.mean(axis=-1, keepdims=True)
    return np.repeat(np.clip((1 + (lum / max(1e-4, float(lum.mean())) - 1) * contrast) * mean, 0, 1), 3, -1)


def _stitch(mask, q, a, b, rs):
    """Pistoruudukosta nauha: mask True = kuviolanka. Palauttaa (väri, korkeus)."""
    m = np.kron(mask, np.ones((q, q), dtype=bool))
    h, w = m.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    s = np.sin(np.pi * ((yy % q + 0.5) / q)) ** 0.6
    tone = np.kron(rs.uniform(0.88, 1.06, mask.shape), np.ones((q, q))).astype(np.float32)
    col = np.where(m[..., None], np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)) * ((0.74 + 0.28 * s) * tone)[..., None]
    return col, m * 0.4 + 0.6 * s


def nauha_mask(kind, w, h):
    """Nauhakuvio pistoruudukossa w x h, toistuu vaakasuunnassa."""
    yy, xx = np.mgrid[0:h, 0:w]
    y = np.abs(yy - (h - 1) / 2)
    def per(p):
        u = (xx % p)
        return np.abs(u - (p - 1) / 2)
    if kind == "vinonelio":                      # sisäkkäiset vinoneliöt, koukut välissä
        d = per(16) + y
        m = (np.abs(d - 5.5) < 0.9) | (d < 2.2) | ((np.abs(per(16) - 7.5) < 0.9) & (y < 3.2) & (y > 1.2))
    elif kind == "aalto":                        # polveileva lanka ja pisteet
        t = np.abs(((xx + 4) % 16) - 7.5) - 4
        m = (np.abs((yy - (h - 1) / 2) - t) < 1.1) | ((per(8) < 1.1) & (y > 5.4) & (((xx // 8) % 2 == 0) == (yy > h / 2)))
    elif kind == "lintu":                        # vesilintujono (karjalaisen kirjonnan aihe)
        art = ["................", "....##..........", "...####.........", "...#.###......#.", ".....###....###.", ".....##########.",
               ".....#########..", "......#######...", ".......#####....", "........#.#.....", ".......##.##....", "................"]
        a = np.array([[c == "#" for c in r] for r in art[::-1]])
        m = a[np.clip(yy - (h - 12) // 2, 0, 11), xx % 16] & (yy >= (h - 12) // 2) & (yy < (h - 12) // 2 + 12)
    elif kind == "kuusi":                        # kuusenoksa- eli kalanruotokuvio
        m = (((xx + np.abs(yy - h // 2)) % 6) < 2) & (y < h / 2 - 3)
    else:
        m = np.zeros((h, w), dtype=bool)
    edge = (yy == 1) | (yy == h - 2)
    return m | (edge & (kind != "sile"))


def nauha_px(order):
    """Atlas 512 x 512: neljä nauhaa päällekkäin. order[k] = (kuvio, lanka, pohja); k = 0 on UV:n oletusrivi ja
    muut saa tekstuurin siirrolla offset.y = k / 4 (glTF). Rivi 0 on kuvan alareunassa, 1 ylimpänä, 2 ja 3 siitä alas."""
    q, n = 4, 512
    out, hgt = np.zeros((n, n, 3), dtype=np.float32), np.zeros((n, n), dtype=np.float32)
    rs = np.random.RandomState(4)
    rh = n // NAUHA_ROWS
    for k, (kind, a, b) in enumerate(order):
        c, h = _stitch(nauha_mask(kind, n // q, rh // q - 8), q, a, b, rs)
        pad = (rh - c.shape[0]) // 2
        r0 = [0, 3, 2, 1][k] * rh
        out[r0:r0 + rh] = np.concatenate([np.repeat(c[:1], pad, 0), c, np.repeat(c[-1:], rh - pad - c.shape[0], 0)])
        hgt[r0 + pad:r0 + pad + c.shape[0]] = h
    gy, gx = np.gradient(hgt)
    nr = np.stack([-gx * 0.8, -gy * 0.8, np.ones_like(hgt)], -1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.clip(out, 0, 1), (nr * 0.5 + 0.5).astype(np.float32)


_NV = (16 / 128 / NAUHA_ROWS, 112 / 128 / NAUHA_ROWS)      # kuvion v-väli atlaksessa (rivi 0)


def nauha_uv(u, t):
    """u = pituus metreinä / nauhan leveys (kuvio toistuu 5,33 leveyden välein), t = 0..1 nauhan poikki."""
    return (u / 5.333, _NV[0] + (_NV[1] - _NV[0]) * t)


def tuohi_px(size=512, n=6, seed=11):
    """Leveistä tuohikaistoista ristiin punottu pinta: kullanruskea nurja puoli, tummat huokosviirut, kuluneet reunat."""
    rs = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    cell = size / n
    cx, cy = (xx // cell).astype(int), (yy // cell).astype(int)
    fx, fy = (xx / cell) % 1, (yy / cell) % 1
    over = (cx + cy) % 2 == 0
    across, along = np.where(over, fy, fx), np.where(over, fx, fy)
    edge = np.clip(1 - np.abs(2 * across - 1) ** 14, 0, 1)
    hgt = edge * (0.62 + 0.38 * np.sin(np.pi * along) ** 0.7)
    th, tv = rs.uniform(0.80, 1.10, n), rs.uniform(0.80, 1.10, n)
    tint = np.where(over, th[cy % n], tv[cx % n])
    fibre = np.where(over, np.interp(yy[:, :1] % size, np.arange(size), rs.uniform(-1, 1, size)), np.interp(xx[:1] % size, np.arange(size), rs.uniform(-1, 1, size)))
    k = tint * (0.93 + 0.05 * fibre) * (0.40 + 0.60 * hgt)
    col = np.stack([k * 0.66, k * 0.43, k * 0.22], -1)
    for _ in range(520):                              # huokosviirut kaistan poikki
        i, j = rs.randint(0, n, 2)
        o = (i + j) % 2 == 0
        L, a, b = rs.randint(6, 20), rs.uniform(0.06, 0.94), rs.uniform(0.1, 0.75)
        x0, y0 = (i + a) * cell, (j + b) * cell
        if o:
            col[int(y0):int(min(y0 + L, (j + 0.93) * cell)), int(x0) % size] *= 0.55
        else:
            x0, y0 = (i + b) * cell, (j + a) * cell
            col[int(y0) % size, int(x0):int(min(x0 + L, (i + 0.93) * cell))] *= 0.55
    gy, gx = np.gradient(hgt)
    nr = np.stack([-gx * 3.2, -gy * 3.2, np.ones_like(hgt)], -1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.clip(col, 0, 1).astype(np.float32), (nr * 0.5 + 0.5).astype(np.float32)


def fur_px(n=256, seed=6):
    """Turkis: pystysuuntaiset karvat, tyvi tummempi kuin kärki (v kasvaa kärkeen)."""
    rs = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    f = np.zeros((n, n), dtype=np.float32)
    for m, a in ((24, .35), (52, .45), (110, .5)):
        g = rs.uniform(-1, 1, m)
        f += a * np.interp(((xx + 7 * np.sin(yy / n * 2 * np.pi)) / n * m) % m, np.arange(m), g, period=m).astype(np.float32)
    v = 0.74 + 0.20 * f
    gx = np.gradient(f, axis=1)
    nr = np.stack([-gx * 1.8, np.zeros_like(gx), np.ones_like(gx)], -1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.repeat(np.clip(v, 0.2, 1)[..., None], 3, -1).astype(np.float32), (nr * 0.5 + 0.5).astype(np.float32)


def felt_px(n=256, seed=9):
    """Neulakintainen / huovutettu villa: lyhyitä ristikkäisiä kuituja ja vaakasuuntaiset kierrokset."""
    rs = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    row = 16
    h = 0.5 + 0.5 * np.sin(yy / row * 2 * np.pi)
    tw = 0.5 + 0.5 * np.sin((xx + (yy // row) * 5 + 0.6 * (yy % row)) / 8 * 2 * np.pi)
    h = 0.65 * h + 0.35 * tw + 0.15 * rs.uniform(-1, 1, (n, n))
    v = 0.66 + 0.24 * h
    gy, gx = np.gradient(h)
    nr = np.stack([-gx * 1.3, -gy * 1.6, np.ones_like(h)], -1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.repeat(np.clip(v, 0, 1)[..., None], 3, -1).astype(np.float32), (nr * 0.5 + 0.5).astype(np.float32)


def blood_px(n=256, seed=3):
    """Veritahra: epäsäännöllinen läikkä ja roiskeet, alfa 0/1-rajalla (glTF MASK)."""
    rs = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n - 0.5
    ang, r = np.arctan2(yy, xx), np.hypot(xx, yy * 0.9)
    edge = 0.25
    for f in (2, 3, 5, 8, 13, 21):
        edge = edge + (0.10 / f ** 0.75) * np.sin(f * ang + rs.uniform(0, 6.28))
    a = r < edge
    for _ in range(34):
        x, y, q = rs.uniform(-0.45, 0.45), rs.uniform(-0.45, 0.45), rs.uniform(0.004, 0.022)
        a |= np.hypot(xx - x, yy - y) < q
    core = np.clip(1 - r / np.maximum(edge, 0.02), 0, 1)
    k = 0.55 + 0.45 * core
    col = np.stack([0.34 * k, 0.028 * k, 0.020 * k], -1)
    return np.dstack([col, a.astype(np.float32)]).astype(np.float32)


def kasvo_px(F, n=512):
    """Kasvojen iho valkoisella pohjalla (ihon sävy on materiaalin perusväri): rypyt iän mukaan, puna, huulet,
    silmänalus, parransänki ja pisamat. Koordinaatit vakiopään mitoissa kuten face_px."""
    hw, z0, hz = FACE_UV
    age, fy = F["ika"], F.get("dz", 0.0)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    X, Z = (xx / n * 2 - 1) * hw, z0 + yy / n * hz - fy
    A = np.abs(X)
    h = np.zeros((n, n), dtype=np.float32)
    def groove(pts, depth, width):
        nonlocal h
        d = _curve_d(A, Z, pts)
        h -= depth * np.exp(-(d / width) ** 2)
        h += 0.35 * depth * np.exp(-((d - width * 2) / (width * 1.2)) ** 2)
    if age > 0.05:
        for z, w, k in ((1.622, .038, .7), (1.634, .044, .9), (1.646, .036, .6)):
            groove([(0, z - 0.0015), (w * 0.35, z + 0.0012), (w * 0.7, z + 0.0003), (w, z - 0.004)], k * age, 0.0012)
        groove([(0.0050, 1.588), (0.0060, 1.598), (0.0050, 1.607)], 0.8 * age, 0.0011)
        for dz, l in ((0.006, 0.010), (0.0005, 0.014), (-0.006, 0.011)):
            groove([(0.056, 1.573 + dz * 0.5), (0.056 + l, 1.574 + dz * 1.9)], 0.75 * age, 0.0010)
        groove([(0.0185, 1.537), (0.027, 1.524), (0.035, 1.508), (0.039, 1.495)], 1.0 * age, 0.0018)
    groove([(0.020, 1.5625), (0.030, 1.5575), (0.042, 1.5590), (0.050, 1.565)], 0.25 + 0.5 * age, 0.0014)
    rs = np.random.RandomState(F.get("seed", 3))
    def noise(m):
        g = rs.uniform(-1, 1, (m + 1, m + 1))
        i = np.linspace(0, m, n, endpoint=False)
        k = i.astype(int)
        t = (i - k) ** 2 * (3 - 2 * (i - k))
        gx = g[:, k] * (1 - t) + g[:, k + 1] * t
        return (gx[k] * (1 - t)[:, None] + gx[k + 1] * t[:, None]).astype(np.float32)
    col = np.ones((n, n, 3), dtype=np.float32) * 0.95
    fade = np.clip((1 - A / hw) / 0.2, 0, 1) * np.clip((Z - z0) / 0.02, 0, 1)
    col *= (1 + (0.03 * noise(14) + 0.02 * noise(60)) * fade)[..., None]
    col *= 1 - np.clip(-h, 0, 1)[..., None] * np.array([0.15, 0.22, 0.24], dtype=np.float32)
    g = lambda cx, cz, sx, sz: np.exp(-((A - cx) / sx) ** 2 - ((Z - cz) / sz) ** 2)
    def mix(m, rgb):
        nonlocal col
        col = col * (1 - m[..., None] * (1 - np.array(rgb, dtype=np.float32)))
    p = F["puna"]
    mix(np.clip(g(0.046, 1.537, 0.019, 0.015) + 0.8 * g(0, 1.541, 0.013, 0.011) + 0.35 * g(0.075, 1.56, 0.008, 0.03), 0, 1) * p, (1.0, 0.72, 0.72))
    mix(g(0.033, 1.565, 0.018, 0.010) * (0.35 + 0.5 * age), (0.80, 0.74, 0.78))
    mix(g(0.033, 1.588, 0.020, 0.007) * F.get("luomi", 0.25), (0.78, 0.68, 0.68))
    # huulet: ylähuulen kaari ja täyteläisempi alahuuli
    w = np.clip(1 - (A / F.get("suu", 0.0265)) ** 2.4, 0, 1)
    up = 1.5022 + (0.0086 - 0.0014 * np.exp(-(A / 0.0035) ** 2)) * w
    lo = 1.5018 - 0.0115 * w ** 0.8
    lips = np.clip((up - Z) / 0.0012 + 0.5, 0, 1) * np.clip((Z - lo) / 0.0014 + 0.5, 0, 1) * np.clip(w * 6, 0, 1)
    mix(lips * F.get("huuli", 1.0), F.get("huulet", (0.86, 0.69, 0.67)))
    mix(np.exp(-((Z - 1.5022) / 0.0010) ** 2) * np.clip(w * 5, 0, 1), (0.55, 0.40, 0.40))
    if F.get("sanki"):
        s = np.clip((1.522 - Z) / 0.018, 0, 1) * np.clip((A - 0.006) / 0.03 + np.clip((1.49 - Z) / 0.01, 0, 1) + (Z > 1.504) * 1.0, 0, 1) * (1 - lips)
        s = s * fade * np.clip((Z - 1.462) / 0.012, 0, 1)
        mix(s * F["sanki"] * (0.85 + 0.3 * noise(120)), (0.62, 0.60, 0.62))
    if F.get("pisamat"):
        m = np.zeros_like(h)
        for _ in range(130):
            x, z = rs.uniform(-0.07, 0.07), rs.normal(1.545, 0.015)
            m = np.maximum(m, rs.uniform(0.2, 0.7) * np.exp(-((X - x) ** 2 + (Z - z) ** 2) / rs.uniform(0.0006, 0.0011) ** 2))
        mix(m * F["pisamat"], (0.80, 0.60, 0.48))
    gy, gx = np.gradient(h)
    nr = np.stack([-gx * 1.5, -gy * 1.5, np.ones_like(h)], -1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    return np.clip(col, 0, 1).astype(np.float32), (nr * 0.5 + 0.5).astype(np.float32)


def tint_node(m, rgb):
    """Perusväri esikatseluun ja TINT-tauluun; GLB saa saman arvon kentässä baseColorFactor."""
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    src = bsdf.inputs["Base Color"].links[0].from_socket
    mul = nt.nodes.new("ShaderNodeMix")
    mul.name = "TINT"
    mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
    mul.inputs[0].default_value = 1.0
    nt.links.new(src, mul.inputs[6])
    mul.inputs[7].default_value = (*rgb, 1)
    nt.links.new(mul.outputs[2], bsdf.inputs["Base Color"])
    TINT[m.name] = tuple(rgb)


def set_tint(name, rgb):
    bpy.data.materials[name].node_tree.nodes["TINT"].inputs[7].default_value = (*rgb, 1)


def travel_materials(S):
    """Hahmon S materiaalit. CM-avaimet leather, metal, wood ja hius vastaavat vanhojen osafunktioiden nimiä."""
    global CM
    folk_materials()
    TINT.clear()
    t = lambda tid, k: os.path.join(DL, "tex_" + tid, f"{tid}_{k}_1k.jpg")
    nor = lambda tid, name: load_img(t(tid, "nor"), name, 512, "Non-Color")
    def mk(key, name, px, nimg, rough, tint=None, two=True, metal=0.0):
        m = pbr(name, img_from_px(px, name.lower() + "_vari"), nimg, rough=rough, twosided=two)
        m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = metal
        if tint:
            tint_node(m, tint)
        CM[key] = m
        return m
    nimg = lambda name, n: img_from_px(n, name.lower() + "_nor", "Non-Color")
    V_ = S["varit"]
    mk("paita", "V_Paita", neutral_px(t("rough_linen", "diff"), "tr_linen", 1.5, 0.84), nor("rough_linen", "tr_linen_nor"), 0.95, V_["paita"])
    wool = neutral_px(t("poly_wool_herringbone", "diff"), "tr_wool", 1.0, 0.80)
    wn = nor("poly_wool_herringbone", "tr_wool_nor")
    mk("paallys", "V_Paallys", wool, wn, 0.95, V_["paallys"])
    mk("housut", "V_Housut", neutral_px(t("cotton_jersey", "diff"), "tr_jersey", 1.3, 0.80), nor("cotton_jersey", "tr_jersey_nor"), 0.95, V_["housut"])
    c, n = wrap_px()
    mk("kaare", "V_Kaareet", c, nimg("V_Kaareet", n), 0.95, V_["kaareet"])
    if S.get("lakkikangas") == "pellava":
        mk("lakki", "V_Lakki", neutral_px(t("rough_linen", "diff"), "tr_linen", 1.5, 0.84), CM["paita"].node_tree.nodes["Normal Map"].inputs["Color"].links[0].from_node.image, 0.95, V_["lakki"])
    elif S.get("lakkikangas") == "nahka":
        mk("lakki", "V_Lakki", neutral_px(t("brown_leather", "diff"), "tr_leather_n", 0.9, 0.80), nor("brown_leather", "tr_leather_nor"), 0.80, V_["lakki"])
    else:
        c, n = felt_px()
        mk("lakki", "V_Lakki", c, nimg("V_Lakki", n), 0.95, V_["lakki"])
    mk("kangas", "T_Kangas", wool, wn, 0.95)
    c, n = hair_px()
    mk("hius", "V_Hius", c, nimg("V_Hius", n), 0.72, V_["hius"])
    c, n = kasvo_px(S["kasvot"])
    mk("iho", "V_Iho", c, nimg("V_Iho", n), 0.62, V_["iho"], two=False)
    c, n = nauha_px(S["nauhat"])
    mk("nauha", "T_Nauha", c, nimg("T_Nauha", n), 0.88)
    c, n = fur_px()
    mk("turkis", "V_Turkis", c, nimg("V_Turkis", n), 0.95, V_["turkis"])
    c, n = tuohi_px()
    mk("tuohi", "T_Tuohi", c, nimg("T_Tuohi", n), 0.72)
    ld = get_px(load_img(t("brown_leather", "diff"), "tr_leather_src", 512))[..., :3]
    lum = ld.mean(axis=-1, keepdims=True)
    mk("leather", "T_Nahka", np.clip(lum / float(lum.mean()) * np.array([0.46, 0.29, 0.17], dtype=np.float32), 0, 1), nor("brown_leather", "tr_leather_nor"), 0.68)
    c, n = alder_px()
    mk("wood", "T_Puu", c, nimg("T_Puu", n), 0.62)
    mk("metal", "T_Metalli", np.ones((8, 8, 3), dtype=np.float32), None, 0.42, metal=1.0)
    b = blood_px()
    im = img_from_px(b, "t_veri_vari")
    m = pbr("T_Veri", im, None, alpha=True, rough=0.35, twosided=False)
    CM["veri"] = m
    return CM


# ---------- vartalo ja kasvot ----------
def bump(c, s, ctr, sig, d):
    """Peilattu Gauss-siirtymä: ctr = (|x|, y, z), d = (ulospäin x, y, z)."""
    k = math.exp(-((abs(c.x) - ctr[0]) / sig[0]) ** 2 - ((c.y - ctr[1]) / sig[1]) ** 2 - ((c.z - ctr[2]) / sig[2]) ** 2)
    return V((d[0] * s * k, d[1] * k, d[2] * k))


def shape_copy(src, name, spec):
    """Vartalon kopio, jossa on hahmon omat piirteet. spec['pullistukset'] = [(keskus, hajonta, siirto)], lisäksi
    vatsa (m), leuka (leveyskerroin) ja kallo (leveyskerroin). Silmien aluetta ei siirretä."""
    remove_obj(name)
    b = bpy.data.objects[src].copy()
    b.data = b.data.copy()
    b.name = name
    get_col("WORK").objects.link(b)
    names = [g.name for g in b.vertex_groups]
    for v in b.data.vertices:
        c = v.co
        s = 1 if c.x >= 0 else -1
        head = sum(g.weight for g in v.groups if names[g.group] in ("head", "neck"))
        arm = sum(g.weight for g in v.groups if names[g.group].rsplit("_", 1)[0] in ARM)
        d = V((0, 0, 0))
        if head > 0.01:
            k = smoothstep(1.545, 1.50, c.z) * smoothstep(1.43, 1.47, c.z) * head
            d.x += c.x * (spec.get("leuka", 1.0) - 1) * k
            k = smoothstep(1.60, 1.64, c.z) * head
            d.x += c.x * (spec.get("kallo", 1.0) - 1) * k
            for ctr, sig, mv in spec.get("pullistukset", ()):
                d += bump(c, s, ctr, sig, mv) * head
        if spec.get("vatsa") and arm < 0.1 and c.y < 0.03:
            k = math.exp(-((c.z - 1.06) / 0.10) ** 2 - (c.x / 0.12) ** 2) * smoothstep(0.02, -0.05, c.y)
            d.y -= spec["vatsa"] * k
        v.co = c + d
    b.data.update()
    return b


def body_skin(C, S, hands_t):
    """Pää, kaula, kädet ja silmät yhtenä ihomateriaalina. Vaatteen ja hiusten alle jäävä iho karsitaan vain sieltä,
    mihin mikään vaihdettava osa ei voi paljastaa aukkoa."""
    head = shell(C, lambda i, c: c.z > 1.36 and C.arm_frac[i] < 0.3, lambda c: 0.0, "iho", smooth=0)
    hands = shell(C, lambda i, c: C.arm_frac[i] > 0.5 and C.arm_t(c) > hands_t, lambda c: 0.0, "iho", smooth=0)
    if S["kanava"]:
        grip_carve(hands, R=0.0165, Rf=0.030)
    hands = decimate_part(C, hands, 0.55)
    hw, z0, hz = FACE_UV
    uvh = lambda c: (min(0.99, max(0.01, (c.x / hw + 1) / 2)), min(0.99, max(0.01, (c.z - z0) / hz)))
    # kaulan ja takaraivon UV pidetään reunan tasaisella alueella; kasvot projisoidaan edestä
    head.faces = [(i, "iho", [uvh(head.co[q]) for q in i] if all(head.co[q].y < 0.0 and head.co[q].z > 1.456 for q in i) else [(0.015, 0.5)] * len(i), (1, 1, 1), sm) for i, m, u, c, sm in head.faces]
    hands.faces = [(i, "iho", [(0.02, 0.02 + 0.01 * k) for k in range(len(i))], (1, 1, 1), sm) for i, m, u, c, sm in hands.faces]
    skin = S["varit"]["iho"]
    eyes = Part()
    k = lambda rgb: tuple(min(1.0, a / b) for a, b in zip(rgb, skin))
    iris, white, pupil = k(S["silmat"]), k((0.62, 0.59, 0.55)), k((0.015, 0.015, 0.015))
    for nm in (C.src + ".eye.L", C.src + ".eye.R"):
        eo = bpy.data.objects[nm]
        mw = (C.xf @ eo.matrix_local) if C.xf else eo.matrix_world
        ctr, base = mw.translation, len(eyes.co)
        for v in eo.data.vertices:
            eyes.v(mw @ v.co, {"head": 1.0})
        for f in eo.data.polygons:
            c = sum(((mw @ eo.data.vertices[i].co) for i in f.vertices), V()) / len(f.vertices)
            ang = (c - ctr).normalized().angle(V((0, -1, 0)))
            col = pupil if ang < 0.22 else iris if ang < 0.52 else tuple(a * 0.55 for a in iris) if ang < 0.62 else white
            eyes.f([base + i for i in f.vertices], "iho", [(0.02, 0.03)] * len(f.vertices), col)
    ey = sum(c.y for c in eyes.co) / len(eyes.co)
    prune(eyes, lambda c: c.y > ey - 0.001)
    return head, hands, eyes


def bare_legs(C, top=0.55):
    """Paljaat sääret ja jalkaterät ryöstettyyn versioon (kengät ja kääreet poissa)."""
    is_leg = _is_leg(C)
    p = shell(C, lambda i, c: is_leg(i, c) and c.z < top, lambda c: 0.0, "iho", smooth=0)
    p.faces = [(i, "iho", [(0.02, 0.02)] * len(i), (1, 1, 1), sm) for i, m, u, c, sm in p.faces]
    return p


# ---------- paita, mekko ja liivi ----------
def torso_weights(v, dl, names, C, waist):
    """Vaatteen painot: hihansuu seuraa kyynärvartta, kyynärtaive on laaja ja vyötärö seuraa vyötä."""
    w = {names[g]: x for g, x in v[dl].items() if x > 0.005}
    for g in [g for g in w if g.startswith(("hand_", "finger"))]:
        w["forearm_" + g[-1]] = w.get("forearm_" + g[-1], 0) + w.pop(g)
    for sd in "LR":
        ua, fa = w.get("upper_arm_" + sd, 0), w.get("forearm_" + sd, 0)
        t, te = C.arm_t(v.co), C.arm_t(C.L["elbow"])
        if fa > 0 or (ua > 0.5 and t > te - 0.16):
            k = smoothstep(te - 0.15, te + 0.15, t)
            w["upper_arm_" + sd], w["forearm_" + sd] = (ua + fa) * (1 - k), (ua + fa) * k
    armw = sum(x for g, x in w.items() if g.rsplit("_", 1)[0] in ARM)
    k = smoothstep(waist + 0.12, waist + 0.03, v.co.z) if abs(v.co.x) < 0.26 and armw < 0.3 else 0.0
    if k:
        t = sum(w.values())
        w = {g: x / t * (1 - k) for g, x in w.items()}
        w["hips"], w["spine"] = w.get("hips", 0) + 0.75 * k, w.get("spine", 0) + 0.25 * k
    return w


def top_parts(C, G, waist_r):
    """Vaatteen yläosa vartalon pinnasta; kaikki reunat ja nauhat leikataan verkkoon.
    G: mat, ulos (m), hiha (loppu t) tai None = hihaton, vali (hihan väljyys), nauhat [(t0, t1)], kaulus (piste z, kallistus),
    kaulusnauha (m), halkio (leveys, z0, z1) tai None, auki (puolileveys edessä) tai None, waist, laatta, silotus."""
    L, W = C.L, G["waist"]
    names = [g.name for g in C.body.vertex_groups]
    bm = bmesh.new()
    bm.from_mesh(C.body.data)
    dl = bm.verts.layers.deform.verify()
    orig = bm.verts.layers.int.new("orig")
    for v in bm.verts:
        v[orig] = v.index
    sl = G.get("hiha")
    def sel(i, c):
        if C.arm_frac[i] > 0.5:
            return C.arm_t(c) < (sl + 0.08 if sl else 0.30)
        if c.z > 1.475 or c.z < W - 0.07 or C.leg_frac[i] > 0.75:
            return False
        return C.w[i].get("head", 0) < 0.3
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not sel(v.index, C.co[v[orig]])], context='VERTS')
    for _ in range(G.get("silotus", 9)):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    ex = G["ulos"]
    for v in bm.verts:
        c, i = C.co[v[orig]], v[orig]
        if C.arm_frac[i] > 0.5:
            t = C.arm_t(c)
            out = 0.5 + 0.5 * v.normal.x * (1 if c.x > 0 else -1)
            infl = ex - 0.004 + (0.004 + G.get("vali", 0.02) * out) * smoothstep(0.3, 0.95, t)
        else:
            infl = ex + G.get("pussi", 0.014) * smoothstep(1.30, 1.10, c.z) - G.get("pussi", 0.014) * smoothstep(W + 0.06, W, c.z)
            infl += G.get("kaula", -0.4 * ex) * smoothstep(1.38, 1.45, c.z)
        v.co += v.normal * infl
    for v in bm.verts:                          # vyön yläpuolella kangas pussittaa hieman, vyön kohdalla sama säde kuin helmassa
        if C.arm_frac[v[orig]] < 0.3 and v.co.z < W + 0.16 and abs(v.co.x) < 0.26:
            d = V((v.co.x, v.co.y - 0.02, 0))
            k = smoothstep(W + 0.15, W + 0.05, v.co.z)
            want = waist_r(math.atan2(d.x, -d.y)) + G.get("pussi", 0.014) * smoothstep(W + 0.018, W + 0.05, v.co.z) + G.get("vara", -0.003)
            r = d.length + max(0.0, want - d.length) * k
            v.co.x, v.co.y = d.x / d.length * r, 0.02 + d.y / d.length * r
    ctr = lambda f: f.calc_center_median()
    is_arm = lambda f: abs(ctr(f).x) > 0.2 and C.arm_t(ctr(f)) > 0.45
    def cut(pred, co, no, clear=False):
        fs = [f for f in bm.faces if pred(f)]
        geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=co, plane_no=no, clear_outer=clear)
    ax = {}
    for s in (1, -1):
        sh, wr = V((L["shoulder"].x * s, L["shoulder"].y, L["shoulder"].z)), V((L["wrist"].x * s, L["wrist"].y, L["wrist"].z))
        a = wr - sh
        ax[s] = (sh, a)
        if sl:
            side = lambda f, s=s: ctr(f).x * s > 0 and is_arm(f)
            cut(side, sh + a * sl, a.normalized(), True)
            for t0, t1 in G.get("nauhat", ()):
                cut(side, sh + a * t0, a.normalized())
                if t1 < sl - 0.002:
                    cut(side, sh + a * t1, a.normalized())
        else:                                  # hihaton: pysty kädentien leikkaus olkapään kohdalta
            x0 = G.get("olka", 0.176)
            cut(lambda f, s=s: ctr(f).x * s > 0.10 and ctr(f).z > 1.18, V((x0 * s, 0, 1.40)), V((0.985 * s, 0, 0.17)).normalized(), True)
    nz, nk = G["kaulus"]
    neck_co, neck_no = V((0, -0.06, nz)), V((0, -nk, 1)).normalized()
    nk_sel = lambda f: abs(ctr(f).x) < 0.145 and ctr(f).z > 1.30
    cut(nk_sel, neck_co, neck_no, True)
    kb = G.get("kaulusnauha", 0.0)
    if kb:
        cut(nk_sel, neck_co - neck_no * kb, neck_no)
    cut(lambda f: not is_arm(f) and ctr(f).z < W + 0.1 and abs(ctr(f).x) < 0.26, V((0, 0, W - 0.02)), V((0, 0, -1)), True)
    bm.normal_update()
    front = lambda f: f.normal.y < -0.15 and abs(ctr(f).x) < 0.2 and ctr(f).z > W - 0.05
    hk = G.get("halkio")
    if hk:
        w2, za, zb = hk[0] / 2, hk[1], hk[2]
        cut(lambda f: front(f) and ctr(f).z > 1.1, V((0, 0, za)), V((0, 0, 1)))
        for s in (1, -1):
            cut(lambda f: front(f) and ctr(f).z > 1.1, V((w2 * s, 0, 0)), V((1, 0, 0)))
    op = G.get("auki")
    if op:
        cut(lambda f: front(f) and abs(ctr(f).x) < 0.1, V((0, 0, 1.2)), V((1, 0, 0)))
        # auki edestä: vasen ja oikea reuna suorina, ylhäällä hieman leveämpi
        for s in (1, -1):
            cut(lambda f, s=s: front(f) and ctr(f).x * s > 0, V((op * s, 0, 1.0)), V((-s, 0, G.get("auki_kalte", 0.0))).normalized(), True)
    bm.normal_update()
    p, idx = Part(), {}
    for v in bm.verts:
        idx[v] = p.v(v.co, torso_weights(v, dl, names, C, W))
    neck_d = lambda q: (q - neck_co).dot(neck_no)
    T = G.get("laatta", 0.14)
    ring_c = {}
    for f in bm.faces:
        pts, c = [v.co for v in f.verts], ctr(f)
        ids = [idx[v] for v in f.verts]
        mat, uv = G["mat"], None
        if sl and is_arm(f):
            s = 1 if c.x > 0 else -1
            sh, a = ax[s]
            t = (c - sh).dot(a) / a.length_squared
            for t0, t1 in G.get("nauhat", ()):
                if t0 < t < t1:
                    n = a.normalized()
                    e1 = (V((0, -1, 0)) - n * n.dot(V((0, -1, 0)))).normalized()
                    e2 = n.cross(e1)
                    if (s, t0) not in ring_c:
                        ring = [q.co for q in bm.verts if abs((q.co - sh).dot(n) - t0 * a.length) < 1e-4 and q.co.x * s > 0.2]
                        cc = sum(ring, V()) / len(ring)
                        ring_c[(s, t0)] = (cc, sum((q - cc).length for q in ring) / len(ring))
                    cc, rr = ring_c[(s, t0)]
                    ang = [math.atan2((q - cc).dot(e2), (q - cc).dot(e1)) for q in pts]
                    if max(ang) - min(ang) > math.pi:
                        ang = [g + 2 * math.pi if g < 0 else g for g in ang]
                    wd = (t1 - t0) * a.length
                    reps = max(1, round(2 * math.pi * rr / wd / 5.333 * 4)) / 4 * 5.333 / (2 * math.pi)
                    mat, uv = "nauha", [nauha_uv(g * reps, 1 - ((q - sh).dot(a) / a.length_squared - t0) / (t1 - t0)) for g, q in zip(ang, pts)]
        elif kb and nk_sel(f) and neck_d(c) > -kb:
            ang = [math.atan2(q.x, -(q.y + 0.02)) for q in pts]
            if max(ang) - min(ang) > math.pi:
                ang = [g + 2 * math.pi if g < 0 else g for g in ang]
            mat, uv = "nauha", [nauha_uv(g * 0.085 / kb, 1 + neck_d(q) / kb) for g, q in zip(ang, pts)]
        elif hk and front(f) and abs(c.x) < w2 and c.z > za:
            mat, uv = "nauha", [nauha_uv((q.z - za) / hk[0], q.x / hk[0] + 0.5) for q in pts]
        if uv is None:
            uv = cyl_uvs(pts, C.seg_frame(p.w[ids[0]], c), T)
        p.f(ids, mat, uv)
    bm.free()
    return p


def boundary_loops(p, keep=lambda c: True):
    """Osan avoimet reunat järjestettyinä ketjuina (verteksien numerot)."""
    cnt = {}
    for f in p.faces:
        for a, b in zip(f[0], f[0][1:] + f[0][:1]):
            cnt[(min(a, b), max(a, b))] = cnt.get((min(a, b), max(a, b)), 0) + 1
    nb = {}
    for (a, b), n in cnt.items():
        if n == 1 and keep((p.co[a] + p.co[b]) / 2):
            nb.setdefault(a, []).append(b)
            nb.setdefault(b, []).append(a)
    loops, seen = [], set()
    for st in sorted(nb, key=lambda i: len(nb[i])):
        if st in seen:
            continue
        ch = [st]
        seen.add(st)
        while True:
            nx = [q for q in nb[ch[-1]] if q not in seen]
            if not nx:
                break
            ch.append(nx[0])
            seen.add(nx[0])
        if len(ch) > 3:
            loops.append((ch, len(nb[st]) == 2 and ch[0] in nb[ch[-1]]))
    return loops


def edge_roll(p, keep, r, mat, col, step=0.018, sides=6, out=0.0, noarm=False):
    """Päärme tai turkisreunus osan avoimen reunan päälle."""
    parts = []
    for ch, closed in boundary_loops(p, keep):
        pts = [p.co[i] for i in ch] + ([p.co[ch[0]]] if closed else [])
        ws = [p.w[i] for i in ch] + ([p.w[ch[0]]] if closed else [])
        ln = [0.0]
        for a, b in zip(pts, pts[1:]):
            ln.append(ln[-1] + (b - a).length)
        n = max(3, round(ln[-1] / step))
        P, WW = [], []
        for k in range(n + 1):
            x = ln[-1] * k / n
            j = min(len(ln) - 2, max(0, next((q for q in range(len(ln) - 1) if ln[q + 1] >= x), len(ln) - 2)))
            t = (x - ln[j]) / max(1e-9, ln[j + 1] - ln[j])
            P.append(pts[j].lerp(pts[j + 1], t))
            w = {}
            for src, kk in ((ws[j], 1 - t), (ws[j + 1], t)):
                for g, v in src.items():
                    if not (noarm and g.rsplit("_", 1)[0] in ARM):
                        w[g] = w.get(g, 0) + v * kk
            WW.append(w or {"chest": 1.0})
        for _ in range(5):
            Q = P[:]
            for i in range(0 if closed else 1, len(P) - (0 if closed else 1)):
                a, b = P[i - 1 if i else -2], P[(i + 1) if i < len(P) - 1 else 1]
                Q[i] = (a + P[i] * 2 + b) / 4
            P = Q
        t = tube_part(P, [r] * len(P), sides, mat, {}, col, tile=0.08, cap=not closed)
        for i in range(len(P)):
            for k in range(sides):
                t.w[i * sides + k] = dict(WW[i])
        parts.append(t)
    return parts


# ---------- helma ----------
def skirt_grid(C, H):
    """Helma tasavälisenä ruudukkona (rivit x n). H: mat, waist, z (helman korkeus), hem (rx, ry), n, rivit, nauha (leveys m tai
    None), alus (pituus m tai None: alushelma jatkuu taitteesta), laatta, ulos, laskos.
    Palauttaa (osa, tiedot). Rivit säilyvät järjestyksessä, joten kerrokset ja simulointi löytävät parinsa."""
    W, zb, n, HEM = H["waist"], H["z"], H["n"], H["hem"]
    ax, ref = V((0, 0, 1)), V((0, -1, 0))
    keep = lambda i, c: abs(c.x) < 0.25 and C.arm_frac[i] < 0.3
    zs = [W + 0.012, W - 0.015]
    nb = H.get("nauha")
    zend = zb + (nb + H.get("reuna", 0.012) if nb else 0.0)
    m = H["rivit"]
    zs += [W - 0.015 + (zend - W + 0.015) * (i + 1) / m for i in range(m)]
    bandrow = None
    if nb:
        bandrow = len(zs) - 1
        zs += [zend - nb, zb]
    rad0, e1, e2 = ring_profile(C, V((0, 0.02, W)), ax, ref, 36, keep=keep)
    ex = H.get("ulos", 0.016)
    p, prev, rows = Part(), None, []
    def wts(pt, z):
        g = smoothstep(W - 0.03, W - 0.24, z)
        left = smoothstep(-0.10, 0.10, pt.x)
        sp = 0.25 * smoothstep(W - 0.06, W - 0.015, z)
        sh = H.get("saari", 0.0) * smoothstep(0.58, 0.30, z)          # pitkä helma seuraa osin säärtä
        tw = {"hips": max(0.0, 1 - g) * (1 - sp), "spine": max(0.0, 1 - g) * sp}
        for sd, k in (("L", left), ("R", 1 - left)):
            tw["thigh_" + sd] = g * k * (1 - sh)
            if sh:
                tw["shin_" + sd] = g * k * sh
        return tw
    for z in zs:
        s = min(1.0, max(0.0, (W - z) / (W - zb)))
        body, _, _ = ring_profile(C, V((0, 0.02, z)), ax, ref, 36, slab=0.03, keep=keep)
        ring, cur = [], []
        for k in range(n):
            a = k / n * 2 * math.pi + math.pi
            r_h = 1.0 / math.sqrt((math.cos(a) / HEM[1]) ** 2 + (math.sin(a) / HEM[0]) ** 2)
            r = (_interp(rad0, a) + ex) * (1 - s ** 0.85) + r_h * s ** 0.85
            if z > 0.74:
                r = max(r, _interp(body, a) + ex + 0.012 * smoothstep(0.0, 0.15, s))
            if prev:
                r = max(r, prev[k] - 0.002)
            cur.append(r)
            lk = H.get("laskos", 0.045)
            r *= 1 + (lk * math.sin(a * 9 + 0.6) + lk * 0.4 * math.sin(a * 16 + 2)) * smoothstep(0.05, 1.0, s)
            pt = V((0, 0.02, z)) + (e1 * math.cos(a) + e2 * math.sin(a)) * r
            ring.append(p.v(pt, wts(pt, z)))
        prev = cur
        rows.append(ring)
    under_from = None
    if H.get("alus"):                                        # alushelma: taite sisään ja alas
        under_from = len(rows)
        last = [p.co[i].copy() for i in rows[-1]]
        for dz, dr in ((0.012, 0.016), (-H["alus"] * 0.5, 0.018), (-H["alus"], 0.016)):
            ring = []
            for c in last:
                d = V((c.x, c.y - 0.02, 0))
                q = c - d.normalized() * dr + V((0, 0, dz))
                ring.append(p.v(q, wts(q, q.z)))
            rows.append(ring)
            zs.append(zb + dz)
    circ = 2 * math.pi * 0.27
    T = H.get("laatta", 0.14)
    reps = round(circ / nb / 5.333 * 2) / 2 * 5.333 if nb else 0
    for j in range(len(rows) - 1):
        for k in range(n):
            k2 = (k + 1) % n
            q = [rows[j][k], rows[j][k2], rows[j + 1][k2], rows[j + 1][k]]
            if j == bandrow:
                p.f(q, "nauha", [nauha_uv(k / n * reps, 1), nauha_uv((k + 1) / n * reps, 1), nauha_uv((k + 1) / n * reps, 0), nauha_uv(k / n * reps, 0)])
            else:
                u0, u1 = k / n * round(circ / T), (k + 1) / n * round(circ / T)
                mat = H.get("alusmat", "paita") if under_from is not None and j >= under_from - 1 else H["mat"]
                p.f(q, mat, [(u0, zs[j] / T), (u1, zs[j] / T), (u1, zs[j + 1] / T), (u0, zs[j + 1] / T)])
    return p, {"n": n, "rivit": len(rows), "zs": zs, "pohja": under_from}


def skirt_layer(p, info, rows, cols, d, mat, laatta=0.14, nauha=None, reuna=None, uv_w=None):
    """Päällyskerros (esiliina, liivin lieve) helman ruudukosta d metriä ulos. cols(a) -> bool, a = kulma edestä.
    Palauttaa (osa, [(kerroksen verteksi, helman verteksi)])."""
    n = info["n"]
    out, remap = Part(), {}
    nrm = grid_normals(p.co, info)
    def vid(j, k):
        i = j * n + k
        if i not in remap:
            remap[i] = out.v(p.co[i] + nrm[i] * d, dict(p.w[i]))
        return remap[i]
    ang = lambda k: (k / n * 2 * math.pi + math.pi + math.pi) % (2 * math.pi) - math.pi
    ks = [k for k in range(n) if cols(ang(k)) and cols(ang(k + 1))]
    for j in range(rows[0], rows[1]):
        for k in ks:
            k2 = (k + 1) % n
            q = [vid(j, k), vid(j, k2), vid(j + 1, k2), vid(j + 1, k)]
            za, zb = info["zs"][j], info["zs"][j + 1]
            if nauha is not None and j == rows[1] - 1:
                w = za - zb
                a0, a1 = ang(k) * 0.24 / w, (ang(k) + 2 * math.pi / n) * 0.24 / w
                out.f(q, "nauha", [nauha_uv(a0, 1), nauha_uv(a1, 1), nauha_uv(a1, 0), nauha_uv(a0, 0)])
            else:
                u0, u1 = ang(k) * 0.24 / laatta, (ang(k) + 2 * math.pi / n) * 0.24 / laatta
                out.f(q, mat, [(u0, za / laatta), (u1, za / laatta), (u1, zb / laatta), (u0, zb / laatta)])
    return out, [(v, i) for i, v in remap.items()]


def grid_normals(co, info):
    """Ruudukon normaalit ulospäin (rivi j, sarake k)."""
    n, m = info["n"], info["rivit"]
    out = []
    for j in range(m):
        for k in range(n):
            a = co[j * n + (k + 1) % n] - co[j * n + (k - 1) % n]
            b = co[min(m - 1, j + 1) * n + k] - co[max(0, j - 1) * n + k]
            v = a.cross(b)
            out.append(v.normalized() if v.length > 1e-10 else V((0, -1, 0)))
    c = sum(co[:n], V()) / n
    if sum(out[k].dot(co[k] - c) for k in range(n)) < 0:
        out = [-v for v in out]
    return out


# ---------- housut, kääreet ja kengät ----------
def leg_parts(C, baggy=0.03, wrap_top=0.46, kaare_col=(1, 1, 1)):
    """Housut ja säärikääreet erillisinä sekä varpaaton kenkä (runo_legsin muotti)."""
    is_leg = _is_leg(C)
    tr = shell(C, lambda i, c: is_leg(i, c) and wrap_top - 0.06 < c.z < 0.95,
               lambda c: 0.011 + baggy * smoothstep(wrap_top - 0.05, wrap_top + 0.02, c.z) * (1 - smoothstep(0.60, 0.72, c.z)), "housut", smooth=4)
    old, oldk = CM.get("wool"), CM["kaare"]
    _, shoes = runo_legs(C)
    wr = shell(C, lambda i, c: is_leg(i, c) and 0.10 < c.z < wrap_top, lambda c: 0.017, "kaare", tile=0.1, smooth=3, col=kaare_col)
    L = C.L
    for n, (idx, mat, uvs, col, sm) in enumerate(wr.faces):
        pts = [wr.co[i] for i in idx]
        s = 1 if pts[0].x > 0 else -1
        kn, an = V((L["knee"].x * s, L["knee"].y, L["knee"].z)), V((L["ankle"].x * s, L["ankle"].y, L["ankle"].z))
        ang = []
        for q in pts:
            c = kn.lerp(an, (kn.z - q.z) / (kn.z - an.z))
            ang.append(math.atan2((q.x - c.x) * s, -(q.y - c.y)) / (2 * math.pi))
        if max(ang) - min(ang) > 0.5:
            ang = [g + 1 if g < 0 else g for g in ang]
        wr.faces[n] = (idx, mat, [(g, q.z / 0.145) for g, q in zip(ang, pts)], col, sm)
    return tr, wr, shoes


def shoe_laces(C, shoe_parts, col=(0.42, 0.32, 0.24)):
    """Nahkanauha jalkapöydän yli ja nilkan ympäri kengän pinnalla."""
    b = part_bvh(shoe_parts)
    L, parts = C.L, []
    for s in (1, -1):
        sfx = "L" if s > 0 else "R"
        an = V((L["ankle"].x * s, L["ankle"].y, 0))
        fwd = (V((L["toe"].x * s, L["toe"].y, 0)) - an).normalized()
        for z0, tl in ((0.098, 0.35), (0.112, -0.25)):
            pts = []
            for k in range(15):
                a = k / 14 * 2 * math.pi
                d = V((math.sin(a), -math.cos(a), 0))
                o = V((an.x, an.y, z0 + tl * 0.05 * math.cos(a)))
                h = b.ray_cast(o + d * 0.14, -d, 0.2)[0]
                pts.append((h if h is not None else o + d * 0.05) + d * 0.0015)
            pts[-1] = pts[0].copy()
            parts.append(tube_part(pts, [0.0036] * 15, 5, "leather", {"shin_" + sfx: 0.6, "foot_" + sfx: 0.4}, col, cap=False))
    return parts


# ---------- suortuvat: hiukset, parta ja turkis ----------
def strand(p, path, r0, mat, col, wfn, outfn, flat=0.5, sides=3, shade=0.25, blunt=0.4, vlen=0.12):
    """Kapeneva kupera nauha polkua pitkin (kuten lock, mutta materiaali annetaan)."""
    n = len(path)
    rings = []
    u0 = (path[0].x * 37.7 + path[-1].x * 91.3 + path[0].z * 53) % 1.0
    du = min(0.6, r0 / 0.012 * 0.26)
    for i, c in enumerate(path):
        s = i / (n - 1)
        d = path[min(i + 1, n - 1)] - path[max(i - 1, 0)]
        d = d.normalized() if d.length > 1e-9 else V((0, 0, -1))
        out = outfn(c)
        out = out - d * out.dot(d)
        out = out.normalized() if out.length > 1e-9 else d.orthogonal().normalized()
        sd = d.cross(out)
        r = r0 * (blunt + (1 - blunt) * math.sin(min(1.0, s * 2.5) * math.pi / 2)) * (1 - 0.94 * max(0.0, (s - 0.35) / 0.65) ** 1.8)
        rings.append([p.v(c + (sd * math.cos(math.pi * k / sides) + out * (math.sin(math.pi * k / sides) * flat)) * r, wfn(c)) for k in range(sides + 1)])
    ln = [0.0]
    for a, b in zip(path, path[1:]):
        ln.append(ln[-1] + (b - a).length / vlen)
    for i in range(n - 1):
        g = (1 - shade) + shade * min(1.0, (i + 0.5) / (n - 1) * 1.8)
        for k in range(sides):
            p.f([rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1]], mat,
                [(u0 + du * k / sides, ln[i]), (u0 + du * k / sides, ln[i + 1]), (u0 + du * (k + 1) / sides, ln[i + 1]), (u0 + du * (k + 1) / sides, ln[i])], tuple(x * g for x in col))


def shade_of(rng, lo=0.72, hi=1.0, gray=0.0):
    """Neutraali suortuvan sävy. gray > 0 vaalentaa (harmaantuvat kohdat näkyvät myös tummassa tukassa vain hieman)."""
    k = rng.uniform(lo, hi)
    return (k, k, k)


def head_bvh(head):
    return BVHTree.FromPolygons([tuple(c) for c in head.co], [f[0] for f in head.faces])


dirv = lambda az, el: V((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))      # az 0 = edessä


class Scalp:
    """Päänahan pinta suunnan funktiona: hiusten polut kulkevat pinnalla annetulla etäisyydellä."""
    def __init__(self, head, hairline):
        self.b, self.hl = head_bvh(head), hairline

    def at(self, d, off):
        h = self.b.ray_cast(HC, d, 0.4)
        return HC + d * ((h[3] if h[0] is not None else 0.1) + off)

    def line(self, az):
        return math.radians(float(np.interp(math.degrees(abs(az)), *self.hl)))

    def above(self, c, m=0.0):
        d = c - HC
        return math.degrees(math.atan2(d.z, math.hypot(d.x, d.y))) > math.degrees(self.line(math.atan2(abs(d.x), -d.y))) + m

    def clear(self, c, off):
        q, n, _, d = self.b.find_nearest(c)
        if q is not None and d < 0.05 and (c - q).dot(n) < off:
            return q + n * off
        return c


HW = lambda c: {"head": 1.0} if c.z > 1.49 else {"head": 0.6, "neck": 0.15, "chest": 0.25} if c.z > 1.40 else {"head": 0.25, "neck": 0.1, "chest": 0.65}
EAR = lambda c: abs(c.x) > 0.075 and 1.505 < c.z < 1.60 and -0.085 < c.y < 0.0


def scalp_cap(C, sc, off=0.006, m=3, shade=0.6):
    return shell(C, lambda i, c: c.z > 1.455 and C.arm_frac[i] < 0.2 and not EAR(c) and sc.above(c, m), lambda c: off, "hius", tile=0.25, smooth=2, col=(shade,) * 3)


def hair_back(C, sc, seed=5, bot=1.43, spread=0.010, side=92, n=(38, 32), r=0.0160, wave=0.0):
    """Taakse kammattu puolipitkä tukka, pituus bot (z)."""
    rng = random.Random(seed)
    p = Part()
    for layer, (cnt, off) in enumerate(zip(n, (0.008, 0.0145))):
        for i in range(cnt):
            q = max(-1, min(1, -1 + 2 * (i + rng.uniform(-0.3, 0.3) + 0.5 * layer) / (cnt - 1)))
            fr = abs(q)
            az0 = math.copysign(math.radians(108) * fr, q)
            d0 = dirv(az0, sc.line(az0) + math.radians(2 + (0 if layer == 0 else rng.uniform(4, 30) * (1 - 0.6 * fr))))
            d1 = dirv(math.copysign(math.pi - math.radians(side) * (fr ** 0.9), q) if fr > 0.02 else math.pi, math.radians(-8))
            path = [sc.at(d0.slerp(d1, t), off * min(1.0, 0.35 + t * 3)) for t in (0, 0.14, 0.3, 0.48, 0.66, 0.84, 1.0)]
            last = path[-1]
            d = V((last.x, last.y + 0.02, 0)).normalized()
            re = math.hypot(last.x, last.y + 0.02)
            b = bot + 0.035 * fr ** 2 + rng.uniform(-0.012, 0.03)
            wob, ph = rng.uniform(-0.004, 0.005), rng.uniform(0, 6.28)
            for t in (0.33, 0.66, 1.0):
                path.append(V((0, -0.02, last.z + (b - last.z) * t)) + d * (max(re, 0.092) + spread * t * t + wob) + V((wave * math.sin(ph + t * 5), 0, 0)))
            strand(p, path, r * rng.uniform(0.85, 1.25), "hius", shade_of(rng), HW, lambda c: c - HC, flat=0.36, shade=0.12, blunt=0.6)
    cols, rows, grid = 18, 4, []                              # alusverho niskassa
    zb = max(bot + 0.02, 1.44)
    for j in range(rows + 1):
        z = 1.535 + (zb - 1.535) * j / rows
        grid.append([p.v(V((0, -0.02, z)) + V((math.sin(a) * 0.076, math.cos(a) * (0.083 + 0.004 * j / rows), 0)), HW(V((0, 0, z)))) for a in (math.radians(-80 + 160 * k / cols) for k in range(cols + 1))])
    for j in range(rows):
        for k in range(cols):
            p.f([grid[j][k], grid[j][k + 1], grid[j + 1][k + 1], grid[j + 1][k]], "hius", [(k * .25, j * .3), (k * .25 + .25, j * .3), (k * .25 + .25, j * .3 + .3), (k * .25, j * .3 + .3)], (0.6,) * 3)
    return [scalp_cap(C, sc), p]


def hair_bowl(C, sc, seed=7, fringe=20, sides=-26, back=-44, n=(40, 40), r=0.0155):
    """Päälaelta säteittäin kampautuva lyhyt tukka, otsatukka ja korvien yli ulottuvat sivut."""
    rng = random.Random(seed)
    p = Part()
    crown = dirv(math.pi, math.radians(72))
    for layer, (cnt, off) in enumerate(zip(n, (0.008, 0.0150))):
        for i in range(cnt):
            az = -math.pi + 2 * math.pi * (i + 0.5 * layer + rng.uniform(-0.25, 0.25)) / cnt
            A = abs(math.degrees(az))
            el = float(np.interp(A, (0, 38, 58, 75, 100, 180), (fringe, fringe - 3, 2, sides, sides - 6, back))) + rng.uniform(-5, 5) + 5 * layer
            d0 = crown.slerp(dirv(az, math.radians(60)), 0.45 + 0.12 * layer)
            d1 = dirv(az + math.radians(rng.uniform(-7, 7)), math.radians(el))
            path = []
            for t in (0, 0.18, 0.36, 0.54, 0.72, 0.88, 1.0):
                o = off * min(1.0, 0.5 + t * 2) + 0.005 * math.sin(math.pi * t) + 0.004 * t ** 3
                path.append(sc.at(d0.slerp(d1, t), o))
            strand(p, path, r * rng.uniform(0.85, 1.3), "hius", shade_of(rng), HW, lambda c: c - HC, flat=0.36, shade=0.15, blunt=0.55)
    return [scalp_cap(C, sc), p]


def hair_tied(C, sc, seed=9, tail=1.36, K=(0, 0.098, 1.565), r=0.0145):
    """Taakse sidottu tukka: suortuvat kokoontuvat nahkanauhalla sidottuun solmuun, josta lähtee häntä."""
    rng = random.Random(seed)
    p = Part()
    K = V(K)
    dk = (K - HC).normalized()
    for layer, (cnt, off) in enumerate(((44, 0.006), (38, 0.011))):
        for i in range(cnt):
            q = max(-1, min(1, -1 + 2 * (i + rng.uniform(-0.3, 0.3) + 0.5 * layer) / (cnt - 1)))
            az0 = math.copysign(math.radians(150) * abs(q) ** 1.15, q)
            d0 = dirv(az0, sc.line(az0) + math.radians(2 + (0 if layer == 0 else rng.uniform(3, 22) * (1 - 0.6 * abs(q)))))
            path = [sc.at(d0.slerp(dk, t), off * min(1.0, 0.35 + t * 3)) for t in (0, 0.16, 0.34, 0.54, 0.74, 0.90)]
            path.append(K + V((rng.uniform(-0.01, 0.01), 0, rng.uniform(-0.01, 0.01))))
            strand(p, path, r * rng.uniform(0.85, 1.2), "hius", shade_of(rng), HW, lambda c: c - HC, flat=0.36, shade=0.12, blunt=0.6)
    for i in range(11):
        a = i / 11 * 2 * math.pi
        o = V((math.cos(a), math.sin(a), 0)) * (0.010 if i % 2 else 0.005)
        e = tail + rng.uniform(-0.02, 0.03)
        path = [K + o * 0.8, K + V((0, 0.022, -0.012)) + o * 1.2]
        for t in (0.35, 0.65, 1.0):
            path.append(V((0, 0.118 + 0.012 * t, K.z + (e - K.z) * t)) + o * (1.9 - 0.9 * t) + V((rng.uniform(-.004, .004), 0, 0)))
        strand(p, path, 0.0125, "hius", shade_of(rng), HW, lambda c, o=o: o + V((0, 0.004, 0)), flat=0.6, shade=0.1)
    band_ = [K + V((math.cos(a) * 0.0125, 0.012 + 0.004 * math.sin(a), -0.003 + math.sin(a) * 0.0125)) for a in (k / 10 * 2 * math.pi for k in range(11))]
    return [scalp_cap(C, sc), p, tube_part(band_, [0.0055] * 11, 5, "leather", {"head": 1.0}, (0.7, 0.5, 0.35), cap=False)]


def hair_part(C, sc, gather, seed=12, n=(30, 26), r=0.0140, puff=0.004):
    """Naisen keskijakaus: suortuvat jakauksesta ohimoiden yli kohti kokoamispistettä gather(puoli)."""
    rng = random.Random(seed)
    p = Part()
    for s in (1, -1):
        G = V(gather(s))
        dg = (G - HC).normalized()
        for layer, (cnt, off) in enumerate(zip(n, (0.006, 0.0115))):
            for i in range(cnt):
                q = (i + rng.uniform(-0.3, 0.3) + 0.5 * layer) / (cnt - 0.5)
                q = max(0.0, min(1.0, q))
                el = math.degrees(sc.line(0)) + 2 + q * 122               # jakaus otsalta takaraivolle
                d0 = dirv(0.0, math.radians(min(el, 90))) if el <= 90 else dirv(math.pi, math.radians(180 - el))
                d0 = (d0 + V((s * 0.02, 0, 0))).normalized()
                sag = 1 - q
                dm = dirv(s * math.radians(66 + 62 * q), math.radians(24 - 14 * sag + 18 * q))
                dm = dm.lerp((d0 + dg * 1.1 + V((s * 0.12, 0, 0))).normalized(), smoothstep(0.40, 0.75, q)).normalized()
                path = []
                for t in (0, 0.12, 0.26, 0.42, 0.58, 0.74, 0.88):
                    a, b = d0.slerp(dm, min(1, t * 1.25)), dm.slerp(dg, max(0.0, min(1, t * 1.25 - 0.25)))
                    d = a.slerp(b, smoothstep(0.1, 0.75, t))
                    path.append(sc.at(d, off * min(1.0, 0.5 + t * 3) + puff * math.sin(math.pi * t)))
                path.append(G + V((rng.uniform(-0.007, 0.007), rng.uniform(-0.004, 0.004), rng.uniform(-0.009, 0.009))))
                strand(p, path, r * rng.uniform(0.85, 1.2), "hius", shade_of(rng, 0.78), HW, lambda c: c - HC, flat=0.36, shade=0.10, blunt=0.65)
        for i in range(24):                                  # ohimot ja niska: hiusrajasta kokoamispisteeseen
            az = s * math.radians(14 + 160 * (i + rng.uniform(-0.2, 0.2)) / 23)
            d0 = dirv(az, sc.line(az) + math.radians(1.5))
            k = smoothstep(math.radians(120), math.radians(60), abs(az))
            dm = dirv(s * math.radians(96), math.radians(26))           # korvan yli
            path = []
            for t in (0, 0.15, 0.32, 0.5, 0.68, 0.85):
                d = d0.slerp(dg, t)
                if k > 0:
                    d = d.lerp(d0.slerp(dm, min(1, t * 2)).slerp(dm.slerp(dg, max(0, t * 2 - 1)), smoothstep(0.2, 0.8, t)), k).normalized()
                path.append(sc.at(d, 0.005 * min(1.0, 0.4 + t * 3) + 0.003 * math.sin(math.pi * t)))
            path.append(G + V((rng.uniform(-0.007, 0.007), rng.uniform(-0.004, 0.004), rng.uniform(-0.009, 0.009))))
            strand(p, path, r * rng.uniform(0.8, 1.1), "hius", shade_of(rng, 0.74), HW, lambda c: c - HC, flat=0.34, shade=0.10, blunt=0.6)
    return [scalp_cap(C, sc, m=2), p]


def bun(K, R=0.030, seed=2):
    """Nuttura: kierteinen paksu suortuva pisteessä K."""
    rng = random.Random(seed)
    K, p = V(K), Part()
    for q in range(3):
        path = []
        for k in range(17):
            t = k / 16
            a = t * 2 * math.pi * 1.35 + q * 2.1
            rr = R * (1 - 0.45 * t)
            path.append(K + V((math.cos(a) * rr, 0.010 + 0.020 * t + 0.004 * q, math.sin(a) * rr)))
        strand(p, path, 0.0150, "hius", shade_of(rng, 0.8), lambda c: {"head": 1.0}, lambda c: V((c.x - K.x, 0.5 * R, c.z - K.z)), flat=0.75, sides=4, shade=0.1, blunt=0.8)
    core = lathe(K + V((0, 0.010, 0)), [(0.001, -0.024), (0.018, -0.018), (0.026, 0.0), (0.018, 0.018), (0.001, 0.024)], 10, "hius", {"head": 1.0}, (0.7,) * 3)
    return [core, p]


def braid(pts, r0, r1, wfn, outfn, tie=(0.55, 0.12, 0.08), wraps=None, sides=5, tail=0.05):
    """Kolmisäikeinen palmikko polkua pts pitkin, päässä punainen villalanka ja hiustupsu."""
    ln = [0.0]
    for a, b in zip(pts, pts[1:]):
        ln.append(ln[-1] + (b - a).length)
    tot = ln[-1]
    def at(x):
        j = next((q for q in range(len(ln) - 1) if ln[q + 1] >= x), len(ln) - 2)
        return pts[j].lerp(pts[j + 1], (x - ln[j]) / max(1e-9, ln[j + 1] - ln[j])), (pts[j + 1] - pts[j]).normalized()
    N = max(14, round(tot / 0.0085))
    nt = wraps or tot / (r0 * 4.8)
    nrm = [outfn(at(k / N * tot)[0]) for k in range(N + 1)]
    for _ in range(12):
        nrm = [nrm[0]] + [(nrm[i - 1] + nrm[i] * 2 + nrm[i + 1]).normalized() for i in range(1, N)] + [nrm[-1]]
    parts = []
    for q in range(3):
        path, rad = [], []
        for k in range(N + 1):
            t = k / N
            c, d = at(t * tot)
            out = nrm[k]
            out = (out - d * out.dot(d)).normalized()
            sd = d.cross(out)
            a = 2 * math.pi * (nt * t + q / 3)
            rr = r0 + (r1 - r0) * t
            path.append(c + sd * (math.sin(a) * rr * 0.95) + out * (math.sin(2 * a) * rr * 0.42))
            rad.append(rr * 0.70)
        tp = tube_part(path, rad, sides, "hius", {}, (0.92 - 0.10 * q,) * 3, tile=0.06, cap=False)
        for i, c in enumerate(path):
            for k in range(sides):
                tp.w[i * sides + k] = wfn(c)
        parts.append(tp)
    e, d = at(tot)
    we = wfn(e)
    parts.append(tube_part([e - d * 0.010, e, e + d * 0.010], [r1 * 1.25, r1 * 1.4, r1 * 1.2], 7, "leather", we, tie))
    tp = Part()
    for k in range(5):
        a = k / 5 * 2 * math.pi
        o = V((math.cos(a), math.sin(a), 0)) * r1 * 0.5
        strand(tp, [e + d * 0.006 + o * 0.6, e + d * (0.35 * tail) + o * 1.3, e + d * (0.7 * tail) + o * 1.1, e + d * tail], 0.008, "hius", (0.85,) * 3, lambda c: we, lambda c, o=o: o, flat=0.6)
    parts.append(tp)
    return parts


def brows(sc, seed, thick=1.0, z=1.5925, arch=0.0065, x0=0.012):
    rng, p = random.Random(seed), Part()
    for s in (1, -1):
        for i in range(9):
            x, path = x0 + i * 0.0050, []
            zz = z + arch * math.sin(i / 8 * math.pi * 0.9)
            for q in range(4):
                h = sc.b.ray_cast(V((s * (x + q * 0.005), -0.4, zz + 0.0030 * math.sin(q * 0.9) - 0.0022 * q * (i / 8))), V((0, 1, 0)))[0]
                if h is None:
                    break
                path.append(h + V((0, -0.0007 - 0.0009 * math.sin(q), 0)))
            if len(path) == 4:
                strand(p, path, 0.0034 * thick, "hius", shade_of(rng, 0.65, 0.85), lambda c: {"head": 1.0}, lambda c: V((0, -1, 0.2)), flat=0.6, sides=2)
    return p


def beard(sc, B, seed=21):
    """Parta kasvaa kasvojen pinnasta: juuret suuntaruudukosta leuan ja poskien alueelta, karvat kaartuvat alas ja
    pysyvät pinnan ulkopuolella. B: pituus (leuka, poski), poskiraja (ast), riveja, r, viikset (pituus tai 0), leuka_vain."""
    rng, p = random.Random(seed), Part()
    M = V((0, -0.055, 1.515))                                   # suuntien keskus leuan sisällä
    L1, L2 = B["pituus"]
    amax = B.get("leveys", 88)
    rows = B.get("rivit", 6)
    for j in range(rows):
        v = j / (rows - 1)                                      # 0 alin (kaula) .. 1 poskiraja
        cnt = B.get("n", 22)
        for i in range(cnt):
            u = -1 + 2 * (i + 0.5 * (j % 2) + rng.uniform(-0.25, 0.25)) / (cnt - 0.5)
            az = math.radians(amax) * max(-1, min(1, u))
            au = abs(u)
            lo, hi = -72 + 30 * au, B.get("raja", -8) + B.get("nousu", 34) * au ** 2
            el = lo + (hi - lo) * v
            if au < 0.30 and el > -27 and not B.get("viikset_kiinni"):
                el = min(el, -27 + rng.uniform(-3, 0))         # suun alle jää huuli näkyviin
            d = dirv(az, math.radians(el))
            h = sc.b.ray_cast(M + d * 0.25, -d, 0.25)
            if h[0] is None:
                continue
            c, n = h[0], h[1]
            ln = (L1 + (L2 - L1) * au ** 1.3) * rng.uniform(0.75, 1.12) * (1 - 0.35 * (1 - v) * au)
            path, dr = [c - n * 0.002], (n * 0.8 + V((0, -0.1, -0.5))).normalized()
            for q in range(4):
                dr = (dr + V((0, 0.02, -0.62 - 0.25 * q)) * 0.8).normalized()
                c = sc.clear(c + dr * ln / 4, 0.004 + 0.0035 * (1 - v) + B.get("paksuus", 0.004) * math.sin(math.pi * min(1, (q + 1) / 4 * 0.9)))
                path.append(c)
            strand(p, path, B.get("r", 0.0098) * rng.uniform(0.8, 1.25), "hius", shade_of(rng, 0.70, 0.98), beard_w2, lambda c: V((c.x, c.y + 0.03, 0.01)), flat=0.45, sides=2, shade=0.3, blunt=0.6)
    if B.get("viikset"):
        Lm = B["viikset"]
        for s in (1, -1):
            for i in range(9):
                x0 = 0.001 + 0.0026 * i
                h = sc.b.ray_cast(V((s * x0, -0.4, 1.5155 - 0.0004 * i)), V((0, 1, 0)))
                c, path = h[0], [h[0] + V((0, 0.001, 0))]
                dr = V((s * (0.75 + 0.04 * i), -0.35, -0.35 - 0.03 * i)).normalized()
                for q in range(4):
                    dr = (dr + V((s * 0.10, 0.22, -0.28))).normalized()
                    c = sc.clear(c + dr * Lm * rng.uniform(0.9, 1.1) / 4, 0.0035)
                    path.append(c)
                strand(p, path, 0.0055, "hius", shade_of(rng, 0.75, 1.0), lambda c: {"head": 1.0}, lambda c: V((c.x * 0.6, -0.1, 0.02)), flat=0.6, sides=3, shade=0.15, blunt=0.6)
    return p


def beard_w2(c):
    h = 0.5 + 0.5 * smoothstep(1.34, 1.455, c.z)
    return {"head": h, "chest": 1 - h}


# ---------- päähineet ----------
def cap_grid(sc_list, edge, off, cols=40, rows=9, top=0.0, mat="lakki", tile=0.12, lift=None, over=None, w=None, inner=False):
    """Päähine suuntaruudukossa päälaelta reunaan edge(az) (korkeuskulma ast). Säde = suurin annetuista pinnoista + off.
    lift(az, s) lisää säteeseen muotoilun. Palauttaa osan; reuna on viimeinen rivi."""
    p, grid = Part(), []
    w = w or {"head": 1.0}
    for j in range(rows + 1):
        s = j / rows
        row = []
        for k in range(cols):
            az = -math.pi + 2 * math.pi * k / cols + math.pi          # sauma takana
            el = math.radians(90 + (edge(az) - 90) * s)
            d = dirv(az, el)
            r = 0.0
            for b in sc_list:
                h = b.ray_cast(HC + d * 0.5, -d, 0.5)
                if h[0] is not None:
                    r = max(r, 0.5 - h[3])
            r = max(r, 0.095) + off + (lift(az, s) if lift else 0.0)
            row.append((r, d))
        grid.append(row)
    for _ in range(3):                                              # silota säteet, ei alle mitatun
        g2 = [[r for r, _ in row] for row in grid]
        for j in range(rows + 1):
            for k in range(cols):
                a = [grid[j][(k - 1) % cols][0], grid[j][(k + 1) % cols][0], grid[max(0, j - 1)][k][0], grid[min(rows, j + 1)][k][0]]
                g2[j][k] = max(grid[j][k][0] - 0.0015, (grid[j][k][0] * 2 + sum(a)) / 6)
        grid = [[(g2[j][k], grid[j][k][1]) for k in range(cols)] for j in range(rows + 1)]
    ids = []
    top_r = sum(r for r, _ in grid[0]) / cols
    apex = p.v(HC + V((0, 0, top_r + top)), w)
    for j in range(1, rows + 1):
        ids.append([p.v(HC + grid[j][k][1] * grid[j][k][0] + V((0, 0, top * (1 - (j / rows) ** 2))), w(grid[j][k][1]) if callable(w) else w) for k in range(cols)])
    u = lambda k: k / cols * round(0.62 / tile)
    for k in range(cols):
        p.f([apex, ids[0][k], ids[0][(k + 1) % cols]], mat, [(u(k), 0), (u(k), 0.03 / tile), (u(k + 1), 0.03 / tile)])
    for j in range(rows - 1):
        for k in range(cols):
            k2 = (k + 1) % cols
            p.f([ids[j][k], ids[j + 1][k], ids[j + 1][k2], ids[j][k2]], mat, [(u(k), (j + 1) * .024 / tile), (u(k), (j + 2) * .024 / tile), (u(k + 1), (j + 2) * .024 / tile), (u(k + 1), (j + 1) * .024 / tile)])
    return p, [p.co[i].copy() for i in ids[-1]]


def ring_roll(pts, r, rz, mat, w, col=(1, 1, 1), sides=8, up=0.0, tile=0.06, outc=None):
    """Käänne tai turkisreunus renkaan ympäri: poikkileikkaus ellipsi (r ulos, rz ylös)."""
    p, n, rings = Part(), len(pts), []
    c0 = outc or sum(pts, V()) / n
    for i, c in enumerate(pts):
        o = V((c.x - c0.x, c.y - c0.y, 0)).normalized()
        rings.append([p.v(c + o * (math.cos(a) * r + r * 0.35) + V((0, 0, math.sin(a) * rz + up)), w) for a in (2 * math.pi * q / sides for q in range(sides))])
    circ = sum((pts[i] - pts[i - 1]).length for i in range(n))
    for i in range(n):
        i2 = (i + 1) % n
        for q in range(sides):
            q2 = (q + 1) % sides
            u0, u1 = i / n * round(circ / tile), (i + 1) / n * round(circ / tile)
            p.f([rings[i][q], rings[i2][q], rings[i2][q2], rings[i][q2]], mat, [(u0, q / sides), (u1, q / sides), (u1, (q + 1) / sides), (u0, (q + 1) / sides)], col)
    return p


def fur_tufts(pts, r, rz, up, w, seed=4, per=(0.0098, 5), ln=0.024, outc=None, rad=0.0052):
    """Turkistupsut käänteen pinnalle: siluetti rikkoutuu eikä reunus näytä putkelta."""
    rng, p = random.Random(seed), Part()
    n = len(pts)
    c0 = outc or sum(pts, V()) / n
    circ = sum((pts[i] - pts[i - 1]).length for i in range(n))
    cnt = round(circ / per[0])
    for row in range(per[1]):
        a0 = -1.25 + 2.75 * row / (per[1] - 1)
        for i in range(cnt):
            x = (i + 0.5 * (row % 2) + rng.uniform(-0.3, 0.3)) / cnt * n
            j = int(x) % n
            c = pts[j].lerp(pts[(j + 1) % n], x % 1.0)
            o = V((c.x - c0.x, c.y - c0.y, 0)).normalized()
            tg = V((-o.y, o.x, 0))
            a = a0 + rng.uniform(-0.2, 0.2)
            nn = o * math.cos(a) + V((0, 0, math.sin(a)))
            q = c + o * (math.cos(a) * r + r * 0.35) + V((0, 0, math.sin(a) * rz + up))
            d = (nn * 0.55 + V((0, 0, -0.62)) + tg * rng.uniform(-0.5, 0.5)).normalized()
            l = ln * rng.uniform(0.7, 1.25)
            k = rng.uniform(0.66, 1.0)
            strand(p, [q - nn * 0.002, q + nn * 0.004 + d * l * 0.5, q + nn * 0.002 + d * l], rad * rng.uniform(0.8, 1.2), "turkis", (k, k, k), lambda c: w, lambda c, nn=nn: nn, flat=0.5, sides=2, shade=0.35, blunt=0.8, vlen=0.05)
    return p


def fur_hat(hairs):
    """Turkisreunuksinen lakki: matala nahkainen kupu neljästä kaistaleesta, ympäri kulkeva tuuhea turkiskäänne."""
    edge = lambda az: float(np.interp(abs(math.degrees(az)) if abs(az) <= math.pi else 360 - abs(math.degrees(az)), (0, 45, 80, 110, 180), (24, 20, 4, -4, -14)))
    norm = lambda az: math.atan2(math.sin(az), math.cos(az))
    e = lambda az: edge(norm(az))
    seam = lambda az, s: 0.0022 * (abs(math.sin(2 * az)) ** 0.5) * math.sin(math.pi * min(1, s * 1.2)) + 0.004 * math.sin(math.pi * s)
    c, rim = cap_grid(hairs, e, 0.0045, cols=48, rows=9, top=0.010, mat="lakki", lift=seam)
    w = {"head": 1.0}
    r, rz, up = 0.014, 0.030, 0.014
    return [c, ring_roll(rim, r, rz, "turkis", w, (0.62,) * 3, up=up), fur_tufts(rim, r, rz, up, w)]


def felt_hat(hairs, hi=0.028):
    """Neulakintainen villamyssy: pyöreä, hieman korkea kupu ja paksu taitettu reuna."""
    norm = lambda az: math.atan2(math.sin(az), math.cos(az))
    e = lambda az: float(np.interp(abs(math.degrees(norm(az))), (0, 50, 90, 180), (27, 21, 8, -6)))
    c, rim = cap_grid(hairs, e, 0.0075, cols=44, rows=9, top=hi, mat="lakki", tile=0.10)
    w = {"head": 1.0}
    return [c, ring_roll(rim, 0.0065, 0.018, "lakki", w, (0.80,) * 3, up=0.012, tile=0.10)]


def kerchief(hairs, col=(1, 1, 1)):
    """Pellavahuivi: laskostuu ohimoilta niskaan, solmu takana ja kaksi päätä."""
    norm = lambda az: math.atan2(math.sin(az), math.cos(az))
    e = lambda az: float(np.interp(abs(math.degrees(norm(az))), (0, 40, 70, 95, 130, 180), (37, 33, 17, -2, -18, -22)))
    fold = lambda az, s: 0.0016 * math.sin(az * 1.0 + s * 26) * smoothstep(0.35, 0.9, s) * smoothstep(0.5, 1.6, abs(norm(az)))
    c, rim = cap_grid(hairs, e, 0.0045, cols=52, rows=12, top=0.0, mat="lakki", tile=0.10, lift=fold)
    w = {"head": 1.0}
    parts = [c, ring_roll(rim, 0.0026, 0.0060, "lakki", w, (0.9,) * 3, sides=6, tile=0.1)]
    bk = min(rim, key=lambda q: -q.y)
    K = V((0, bk.y + 0.008, bk.z + 0.012))
    parts.append(lathe(K + V((0, 0.004, -0.013)), [(0.002, 0.0), (0.013, 0.005), (0.016, 0.013), (0.012, 0.022), (0.002, 0.027)], 9, "lakki", w, (0.92,) * 3, sx=1.3))
    for s in (1, -1):                                       # solmun päät
        t, rows_ = Part(), []
        for q in range(6):
            f = q / 5
            m = K + V((s * (0.008 + 0.030 * f), 0.006 + 0.016 * math.sin(f * 2.2), -0.010 - 0.085 * f))
            hw = 0.010 + 0.016 * f
            ww = {"head": 1.0} if f < 0.5 else {"head": 0.7, "neck": 0.3}
            rows_.append([t.v(m + V((-hw, 0, -0.004 * s * f)), ww), t.v(m + V((0, 0.006, 0)), ww), t.v(m + V((hw, 0, 0.010 * s * f)), ww)])
        for a, b in zip(rows_, rows_[1:]):
            i = rows_.index(a)
            for q in range(2):
                t.f([a[q], a[q + 1], b[q + 1], b[q]], "lakki", [(q * .2, i * .15), (q * .2 + .2, i * .15), (q * .2 + .2, i * .15 + .15), (q * .2, i * .15 + .15)], (0.94,) * 3)
        parts.append(t)
    return parts


def thin(ob, ratio, protect):
    """Keventää kootun osan (Decimate); protect(v) -> True säästää verteksin. Avoimet reunat ja nauhojen rajat säästetään
    aina. UV:t ja painot säilyvät."""
    me = ob.data
    keep, cnt = set(), {}
    nm = [m.name for m in me.materials]
    emat = {}
    for p in me.polygons:
        for e in p.edge_keys:
            cnt[e] = cnt.get(e, 0) + 1
            emat.setdefault(e, set()).add(p.material_index)
        if nm[p.material_index] == "T_Nauha":
            keep.update(p.vertices)
    for e, n in cnt.items():
        if n == 1 or len(emat[e]) > 1:
            keep.update(e)
    g = ob.vertex_groups.new(name="_thin")
    for v in me.vertices:
        g.add([v.index], 0.0 if v.index in keep or protect(v) else 1.0, 'REPLACE')
    m = ob.modifiers.new("_thin", 'DECIMATE')
    m.ratio, m.vertex_group, m.vertex_group_factor = ratio, "_thin", 1000.0
    ob.modifiers.move(len(ob.modifiers) - 1, 0)
    for o in bpy.context.view_layer.objects:
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier="_thin")
    ob.vertex_groups.remove(ob.vertex_groups["_thin"])
    names = {x.index for x in ob.vertex_groups}
    for v in ob.data.vertices:                               # enintään neljä painoa ja summa 1
        gs = sorted(((e.group, e.weight) for e in v.groups if e.group in names), key=lambda q: -q[1])
        tot = sum(w for _, w in gs[:4]) or 1.0
        for i, (gi, w) in enumerate(gs):
            if i < 4 and w > 0:
                ob.vertex_groups[gi].add([v.index], w / tot, 'REPLACE')
            else:
                ob.vertex_groups[gi].remove([v.index])
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

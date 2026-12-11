"""Matkaväen varusteet: tuohikontti, kangassäkki, nyytti, vyö, pussit, puukko, kävelysauva, kori ja verijälki.

char_travel.py lukee tämän travel_parts.py:n jälkeen. Varusteet, jotka heiluvat, painotetaan kokonaan omaan
luuhunsa (EXTRA), joten ne pysyvät jäykkinä ja kävelyleike liikuttaa niitä ilman, että ne venyvät.
"""

EXTRA = {"reppu": "chest", "pussi_1": "hips", "pussi_2": "hips", "puukko": "hips", "kori": "hand_L"}      # luu -> vanhempi
GROUPS += [g for g in EXTRA if g not in GROUPS]
IRON, BRZ, COPPER = (0.20, 0.205, 0.215), (0.62, 0.42, 0.14), (0.55, 0.26, 0.12)


def superell(a, hx, hy, n):
    c, s = math.cos(a), math.sin(a)
    return math.copysign(abs(c) ** (2 / n), c) * hx, math.copysign(abs(s) ** (2 / n), s) * hy


def loft(secs, frame, mat, w, col=(1, 1, 1), n=20, tile=0.2, caps=(True, True), capmat=None, smooth=True, capcol=None):
    """Poikkileikkauksista [(z, hx, hy, dx, dy, eksponentti)] pursotettu kappale; frame(x, y, z) -> maailma."""
    p, rings, per = Part(), [], []
    for z, hx, hy, dx, dy, e in secs:
        pts = [superell(2 * math.pi * k / n, hx, hy, e) for k in range(n)]
        rings.append([p.v(frame(x + dx, y + dy, z), w) for x, y in pts])
        acc = [0.0]
        for k in range(n):
            a, b = pts[k], pts[(k + 1) % n]
            acc.append(acc[-1] + math.hypot(a[0] - b[0], a[1] - b[1]))
        per.append(acc)
    mid = per[len(per) // 2]
    tot = max(1, round(mid[-1] / tile)) if tile else 1
    u = [x / mid[-1] * tot for x in mid]
    ln = [0.0]
    for a, b in zip(secs, secs[1:]):
        ln.append(ln[-1] + math.hypot(b[0] - a[0], (b[1] - a[1]) * 0.5))
    for j in range(len(secs) - 1):
        for k in range(n):
            k2 = (k + 1) % n
            c = col(secs[j][0], k) if callable(col) else col
            p.f([rings[j][k], rings[j][k2], rings[j + 1][k2], rings[j + 1][k]], mat, [(u[k], ln[j] / tile), (u[k + 1], ln[j] / tile), (u[k + 1], ln[j + 1] / tile), (u[k], ln[j + 1] / tile)], c, smooth)
    cc = capcol or (col if not callable(col) else (1, 1, 1))
    for on, ring, sec, rev in ((caps[0], rings[0], secs[0], True), (caps[1], rings[-1], secs[-1], False)):
        if on:
            uv = [(superell(2 * math.pi * k / n, sec[1], sec[2], sec[5])[0] / tile, superell(2 * math.pi * k / n, sec[1], sec[2], sec[5])[1] / tile) for k in range(n)]
            p.f(ring[::-1] if rev else ring, capmat or mat, uv[::-1] if rev else uv, cc, False)
    return p


def frame_of(O, x, y, z):
    """Oma koordinaatisto: origo O ja akselit x, y, z (maailman suunnat)."""
    O, x, y, z = V(O), V(x), V(y), V(z)
    return lambda a, b, c: O + x * a + y * b + z * c


def ribbon(ctrl, width, thick, mat, col, wfn, surf=None, off=0.004, n=26, side=None, tile=0.10, nauha=False, snap=None):
    """Hihna ohjauspisteiden kautta (Catmull-Rom). surf = BVH, jonka pinnalle hihna painetaan; leveyssuunta pinnan
    normaalin ja kulkusuunnan ristitulo tai side(piste)."""
    P = [V(c) for c in ctrl]
    ext = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    raw = []
    m = 12
    for i in range(1, len(ext) - 2):
        a, b, c, d = ext[i - 1:i + 3]
        for q in range(m):
            t = q / m
            raw.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * 0.5)
    raw.append(P[-1].copy())
    if surf is not None:
        for it in range(5):
            for i, c in enumerate(raw):
                h, nn, _, dd = surf.find_nearest(c)
                sd = (c - h).dot(nn)
                on = snap and snap[0] < i / (len(raw) - 1) < snap[1]
                if sd < off or dd < off + 0.012 or on:
                    raw[i] = h + nn * off
            raw = [raw[0]] + [(raw[i - 1] + raw[i] * 2 + raw[i + 1]) / 4 for i in range(1, len(raw) - 1)] + [raw[-1]]
        for i, c in enumerate(raw):
            h, nn, _, dd = surf.find_nearest(c)
            if (c - h).dot(nn) < off:
                raw[i] = h + nn * off
    ln = [0.0]
    for a, b in zip(raw, raw[1:]):
        ln.append(ln[-1] + (b - a).length)
    pts = []
    for k in range(n + 1):
        x = ln[-1] * k / n
        j = next((q for q in range(len(ln) - 1) if ln[q + 1] >= x), len(ln) - 2)
        pts.append(raw[j].lerp(raw[j + 1], (x - ln[j]) / max(1e-9, ln[j + 1] - ln[j])))
    p, rows = Part(), []
    for k, c in enumerate(pts):
        d = (pts[min(n, k + 1)] - pts[max(0, k - 1)]).normalized()
        if side:
            s = side(c)
            s = (s - d * s.dot(d)).normalized()
            nn = s.cross(d)
            if surf is not None and nn.dot(surf.find_nearest(c)[1]) < 0:
                nn = -nn
        else:
            h, nn, _, _ = surf.find_nearest(c)
            nn = (nn - d * nn.dot(d)).normalized()
            s = d.cross(nn)
        w = wfn(c, k / n)
        hw = width / 2
        ring = []
        for a, b in ((-hw, -thick * 0.4), (-hw * 0.94, thick * 0.6), (0, thick), (hw * 0.94, thick * 0.6), (hw, -thick * 0.4)):
            q = c + s * a + nn * b
            if surf is not None:
                h, n2, _, dd = surf.find_nearest(q)
                lim = 0.0015 + max(0.0, b)
                if dd < 0.03 and (q - h).dot(n2) < lim:
                    q = h + n2 * lim
            ring.append(p.v(q, w))
        rows.append(ring)
    for k in range(n):
        for q in range(4):
            a, b = rows[k], rows[k + 1]
            x0, x1 = ln[-1] * k / n, ln[-1] * (k + 1) / n
            v0, v1 = q / 4, (q + 1) / 4
            uv = [nauha_uv(x0 / width, v0), nauha_uv(x0 / width, v1), nauha_uv(x1 / width, v1), nauha_uv(x1 / width, v0)] if nauha else [(v0 * width / tile, x0 / tile), (v1 * width / tile, x0 / tile), (v1 * width / tile, x1 / tile), (v0 * width / tile, x1 / tile)]
            shade = 0.75 if q in (0, 3) else 1.0
            p.f([a[q], a[q + 1], b[q + 1], b[q]], "nauha" if nauha else mat, uv, tuple(x * (1 if nauha else shade) for x in col))
    # suunta: normaali ulos pinnasta
    f = p.faces[len(p.faces) // 2]
    a = [p.co[i] for i in f[0]]
    if (a[1] - a[0]).cross(a[2] - a[0]).dot(p.co[rows[n // 2][2]] - pts[n // 2]) < 0:
        p.faces = [(f[0][::-1], f[1], f[2][::-1], f[3], f[4]) for f in p.faces]
    return p


def outward(p, ctr=None):
    """Kääntää umpinaisen (tähtimäisen) osan tahkot keskipisteestä poispäin enemmistön mukaan."""
    c0 = ctr or sum(p.co, V()) / len(p.co)
    s = 0.0
    for idx, *_ in p.faces:
        a = [p.co[i] for i in idx]
        s += (a[1] - a[0]).cross(a[2] - a[0]).dot(sum(a, V()) / len(a) - c0)
    if s < 0:
        p.faces = [(f[0][::-1], f[1], f[2][::-1], f[3], f[4]) for f in p.faces]
    return p


# ---------- selkään ----------
def cloth_roll(fr, y, z, r, half, cols, w, mat="kangas", seed=1):
    """Vaakasuora kangasrulla (x-akseli), päissä kierre. cols = (väri, raidan väri)."""
    rng = random.Random(seed)
    p, n, secs = Part(), 14, [(-half, 1.0), (-half * 0.97, 1.03), (-half * 0.45, 1.02), (-half * 0.38, 0.93), (-half * 0.31, 1.02), (half * 0.31, 1.02), (half * 0.38, 0.93), (half * 0.45, 1.02), (half * 0.97, 1.03), (half, 1.0)]
    rings = []
    for x, k in secs:
        rings.append([p.v(fr(x + 0.002 * math.sin(i * 2.1), y + math.cos(2 * math.pi * i / n) * r * k * (1 + 0.03 * math.sin(3 * i)), z + math.sin(2 * math.pi * i / n) * r * k * 0.94), w) for i in range(n)])
    for j in range(len(secs) - 1):
        stripe = j in (0, 1, 7, 8) and abs(secs[j][0]) > half * 0.6 or j in (0, 8)
        for i in range(n):
            i2 = (i + 1) % n
            c = cols[1] if stripe else cols[0]
            p.f([rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]], mat, [(i / n * 3, secs[j][0] / 0.12), ((i + 1) / n * 3, secs[j][0] / 0.12), ((i + 1) / n * 3, secs[j + 1][0] / 0.12), (i / n * 3, secs[j + 1][0] / 0.12)], c)
    for e, ring in ((0, rings[0]), (1, rings[-1])):          # päät: kerrosten kierre sävyillä
        prev = ring
        sx = -1 if e == 0 else 1
        for q, (kr, sh, dx) in enumerate(((0.80, 0.45, -0.004), (0.62, 1.0, 0.001), (0.46, 0.45, -0.004), (0.30, 1.0, 0.001), (0.14, 0.45, -0.005))):
            cur = [p.v(fr(sx * (half + dx), y + math.cos(2 * math.pi * (i + 0.2 * q) / n) * r * kr, z + math.sin(2 * math.pi * (i + 0.2 * q) / n) * r * kr * 0.94), w) for i in range(n)]
            for i in range(n):
                i2 = (i + 1) % n
                f = [prev[i], prev[i2], cur[i2], cur[i]]
                p.f(f if e == 1 else f[::-1], mat, [(0, 0), (.1, 0), (.1, .1), (0, .1)], tuple(x * sh for x in cols[0]))
            prev = cur
        p.f(prev if e == 1 else prev[::-1], mat, None, tuple(x * 0.4 for x in cols[0]), False)
    ropes = []
    for x in (-half * 0.38, half * 0.38):
        ropes.append(tube_part([fr(x, y + math.cos(2 * math.pi * i / 12) * r * 0.97, z + math.sin(2 * math.pi * i / 12) * r * 0.92) for i in range(13)], [0.0045] * 13, 5, "leather", w, (0.9, 0.75, 0.55), cap=False))
    return [outward(p)] + ropes


def kontti(O, tilt, w2, d, h, rolls=(), extras=()):
    """Tuohikontti: O = selkää vasten olevan seinän alareunan keskikohta, tilt = kallistus selän mukaan (rad),
    w2 = puolileveys, d = syvyys, h = korkeus. Läppä taittuu suun yli ja kiinnittyy puutappiin."""
    R = Matrix.Rotation(tilt, 3, 'X')
    fr = frame_of(O, (1, 0, 0), R @ V((0, 1, 0)), R @ V((0, 0, 1)))
    W = {"reppu": 1.0}
    e = 5.5
    prof = lambda t: 0.90 + 0.12 * math.sin(math.pi * min(1.0, 0.12 + t * 0.62))
    secs = [(h * t, w2 * prof(t), d / 2 * (0.93 + 0.07 * math.sin(math.pi * t)), 0, d / 2, e) for t in (0.0, 0.02, 0.2, 0.4, 0.6, 0.8, 0.98, 1.0)]
    secs[0] = (0.0, secs[0][1] * 0.94, secs[0][2] * 0.92, 0, d / 2, e)
    parts = [outward(loft(secs, fr, "tuohi", W, n=36, tile=0.24, caps=(True, False)))]
    inn = [(z, hx - 0.006, hy - 0.006, dx, dy, e) for z, hx, hy, dx, dy, e in (secs[5], secs[7])]
    q = loft(inn, fr, "tuohi", W, col=(0.45, 0.45, 0.45), n=36, tile=0.24, caps=(True, False))
    q.faces = [(f[0][::-1],) + (f[1], f[2][::-1], f[3], f[4]) for f in outward(q).faces[:-1]] + [(q.faces[-1][0],) + q.faces[-1][1:]]
    parts.append(q)
    rim = [fr(x, y + d / 2, h) for x, y in (superell(2 * math.pi * k / 36, secs[-1][1] + 0.001, secs[-1][2] + 0.001, e) for k in range(37))]
    parts.append(tube_part(rim, [0.0065] * 37, 6, "wood", W, (0.62, 0.50, 0.36), cap=False))
    # läppä: takaseinän yläreunasta suun yli ja ulkoseinää alas
    lid, rows, cols_ = Part(), [], 10
    path = [(0.004, h - 0.05), (-0.004, h + 0.004), (0.03, h + 0.022), (d * 0.35, h + 0.034), (d * 0.65, h + 0.034), (d - 0.02, h + 0.022), (d + 0.010, h - 0.004)]
    dn = 0.50 * h
    path += [(d + 0.010 + 0.006 * math.sin(math.pi * t), h - dn * t) for t in (0.25, 0.5, 0.75, 1.0)]
    ln = [0.0]
    for a, b in zip(path, path[1:]):
        ln.append(ln[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    for j, (y, z) in enumerate(path):
        t = max(0.0, (j - 6) / 4)
        hw = (w2 * prof(1.0 if j < 7 else 1 - 0.5 * t) - 0.006) * (1 - 0.16 * t ** 2)
        row = []
        for k in range(cols_ + 1):
            x = -1 + 2 * k / cols_
            round_ = 0.10 * h * (abs(x) ** 2.5) * t ** 3
            row.append(lid.v(fr(x * hw, y - (0.012 * abs(x) ** 6 if j > 6 else 0), z + round_ - (0.010 * abs(x) ** 5 if 1 < j < 6 else 0)), W))
        rows.append(row)
    for j in range(len(path) - 1):
        for k in range(cols_):
            lid.f([rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]], "tuohi", [(k / cols_ * 2 * w2 / 0.24, ln[j] / 0.24), ((k + 1) / cols_ * 2 * w2 / 0.24, ln[j] / 0.24), ((k + 1) / cols_ * 2 * w2 / 0.24, ln[j + 1] / 0.24), (k / cols_ * 2 * w2 / 0.24, ln[j + 1] / 0.24)], (1.0, 0.94, 0.86))
    parts.append(outward(lid, fr(0, d * 0.5, h * 0.6)))
    edge = [lid.co[rows[j][0]] for j in range(1, len(rows))] + [lid.co[i] for i in rows[-1][1:-1]] + [lid.co[rows[j][-1]] for j in range(len(rows) - 1, 0, -1)]
    parts.append(tube_part([edge[0]] + edge[1:], [0.0042] * len(edge), 5, "leather", W, (0.75, 0.58, 0.42)))
    # sulkunahka ja puutappi
    tz = h - dn
    parts.append(tube_part([fr(-0.030, d + 0.018, tz - 0.030), fr(0.030, d + 0.018, tz - 0.030)], [0.007, 0.007], 7, "wood", W, (0.75, 0.6, 0.42)))
    parts.append(tube_part([fr(-0.010, d + 0.016, tz + 0.035), fr(-0.012, d + 0.024, tz - 0.030), fr(0, d + 0.022, tz - 0.046), fr(0.012, d + 0.024, tz - 0.030), fr(0.010, d + 0.016, tz + 0.035)], [0.0038] * 5, 5, "leather", W, (0.6, 0.45, 0.33)))
    for x in (-w2 * 0.62, w2 * 0.62):                        # pystynahat ulkoseinässä
        s = [fr(x, d * 0.5 + (d / 2) * 0.99 + 0.0035, z) for z in (0.015, h * 0.2, h * 0.36, h * 0.49)]
        parts.append(ribbon(s, 0.022, 0.003, "leather", (0.8, 0.62, 0.46), lambda c, t: W, side=lambda c: V((1, 0, 0)), n=6))
        parts[-1] = outward(parts[-1], fr(x, 0, h * 0.3))
    z0 = h + 0.030
    for y, z, r, half, cols, seed in rolls:
        parts += cloth_roll(fr, y, z0 + z, r, half, cols, W, seed=seed)
    for fn in extras:
        parts += fn(fr, w2, d, h, W)
    return parts, fr


def kettle(fr, w2, d, h, W):
    """Pieni kuparipata kontin ulkoseinällä, rautasanka ja nahkalenkki."""
    c = fr(w2 * 0.36, d + 0.050, h * 0.26)
    prof = [(0.004, -0.070), (0.038, -0.066), (0.060, -0.050), (0.069, -0.022), (0.066, 0.004), (0.058, 0.018), (0.064, 0.026)]
    p = lathe(c, prof, 18, "metal", W, COPPER)
    inn = lathe(c, [(r - 0.003, z + 0.002) for r, z in prof], 18, "metal", W, (0.10, 0.07, 0.05))
    p, inn = outward(p, c), outward(inn, c)
    inn.faces = [(f[0][::-1], f[1], f[2][::-1], f[3], f[4]) for f in inn.faces]
    arc = [c + V((math.cos(a) * 0.066, 0, 0.020 + math.sin(a) * 0.062)) for a in (math.pi * k / 10 for k in range(11))]
    return [p, inn, tube_part(arc, [0.0032] * 11, 5, "metal", W, IRON),
            tube_part([arc[5] + V((0, 0, -0.004)), fr(w2 * 0.36, d + 0.022, h * 0.26 + 0.10), fr(w2 * 0.36, d + 0.004, h * 0.26 + 0.135)], [0.0034] * 3, 5, "leather", W, (0.6, 0.45, 0.33))]


def pelts(fr, w2, d, h, W):
    """Kolme oravannahkaa nipussa kontin ulkoseinällä: kauppiaan turkistavaraa."""
    parts, rng = [], random.Random(8)
    for q, (dx, col, ln) in enumerate(((-0.030, (1.0, 0.62, 0.40), 0.20), (0.004, (0.85, 0.80, 0.78), 0.22), (0.034, (1.0, 0.56, 0.34), 0.185))):
        p, rows = Part(), []
        x0, y0, z0 = -w2 * 0.42 + dx, d + 0.026 + 0.006 * (q % 2), h * 0.40
        prof = [(0.0, 0.006), (0.10, 0.016), (0.28, 0.021), (0.46, 0.019), (0.56, 0.010), (0.66, 0.015), (0.85, 0.017), (1.0, 0.004)]
        for t, hw in prof:
            z = z0 - ln * t
            sw = 0.010 * math.sin(t * 3 + q * 2)
            rows.append([p.v(fr(x0 + sw + hw * x, y0 + 0.008 * (1 - x * x) + 0.004 * math.sin(t * 5), z), W) for x in (-1, -0.5, 0, 0.5, 1)])
        for j, (a, b) in enumerate(zip(rows, rows[1:])):
            for k in range(4):
                p.f([a[k], a[k + 1], b[k + 1], b[k]], "turkis", [(k * .1 + q * .3, prof[j][0] * 2), (k * .1 + .1 + q * .3, prof[j][0] * 2), (k * .1 + .1 + q * .3, prof[j + 1][0] * 2), (k * .1 + q * .3, prof[j + 1][0] * 2)], tuple(x * (1.0 if j < 4 else 0.8) for x in col))
        parts.append(outward(p, fr(x0, d * 0.5, h * 0.3)))
        for _ in range(26):                                 # reunakarvat
            j = rng.randint(1, len(rows) - 2)
            s = rng.choice((0, 4))
            c = p.co[rows[j][s]].lerp(p.co[rows[j + 1][s]], rng.random())
            o = V((1 if s else -1, 0.5, -0.9)).normalized()
            t = Part()
            strand(t, [c, c + o * 0.006, c + o * 0.014 + V((0, 0, -0.004))], 0.0045, "turkis", tuple(x * rng.uniform(.7, 1) for x in col), lambda c: W, lambda c: V((0, 1, 0)), flat=0.5, sides=2)
            parts.append(t)
    parts.append(tube_part([fr(-w2 * 0.42 - 0.04, d + 0.026, h * 0.40), fr(-w2 * 0.42 + 0.045, d + 0.028, h * 0.40)], [0.005, 0.005], 6, "leather", W, (0.6, 0.45, 0.33)))
    return parts


def sakki(O, tilt, w2, d, h, col=(0.62, 0.50, 0.34)):
    """Kangassäkki: pussittava pohja, köydellä kurottu suu ja röyhelö."""
    R = Matrix.Rotation(tilt, 3, 'X')
    fr = frame_of(O, (1, 0, 0), R @ V((0, 1, 0)), R @ V((0, 0, 1)))
    W, n = {"reppu": 1.0}, 30
    prof = [(0.0, 0.50), (0.015, 0.74), (0.06, 0.92), (0.18, 1.04), (0.34, 1.05), (0.50, 0.99), (0.66, 0.88), (0.78, 0.70), (0.86, 0.46), (0.90, 0.27), (0.925, 0.25), (0.95, 0.33), (1.0, 0.46), (1.03, 0.50)]
    p, rings = Part(), []
    for j, (t, k) in enumerate(prof):
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            x, y = superell(a, w2 * k, d / 2 * k, 2.7)
            f = smoothstep(0.55, 0.9, t)
            rr = 1 + (0.030 * math.sin(a * 3 + t * 9) + 0.02 * math.sin(a * 5 - t * 13)) * (1 - f) + 0.10 * math.sin(a * 10) * f
            yy = d / 2 + y * rr * (1.0 if y > 0 else 0.92)
            ring.append(p.v(fr(x * rr + 0.012 * f, max(0.0, yy), h * t + 0.008 * math.sin(a * 2 + 1) * (1 - f)), W))
        rings.append(ring)
    for j in range(len(prof) - 1):
        for i in range(n):
            i2 = (i + 1) % n
            sh = 0.86 + 0.14 * math.sin(i * 1.3 + j)
            p.f([rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]], "kangas", [(i / n * 7, prof[j][0] * h / .14), ((i + 1) / n * 7, prof[j][0] * h / .14), ((i + 1) / n * 7, prof[j + 1][0] * h / .14), (i / n * 7, prof[j + 1][0] * h / .14)], tuple(x * sh for x in col))
    p.f(rings[0][::-1], "kangas", None, col, False)
    p.f(rings[-1], "kangas", None, tuple(x * 0.35 for x in col), False)
    outward(p, fr(0, d / 2, h * 0.4))
    rope = [fr(math.cos(2 * math.pi * i / 14) * w2 * 0.28 + 0.012, d / 2 + math.sin(2 * math.pi * i / 14) * d * 0.15, h * 0.912) for i in range(15)]
    parts = [p] + [tube_part([c + V((0, 0, dz)) for c in rope], [0.0055] * 15, 5, "leather", W, (1.0, 0.85, 0.62), cap=False) for dz in (-0.004, 0.006)]
    return parts, fr


def nyytti(O, tilt, half, rz, d, c1=(0.34, 0.10, 0.07), c2=(0.62, 0.56, 0.42), c3=(0.12, 0.15, 0.20)):
    """Raidalliseen villahuopaan kääritty nyytti vaakasuorassa selässä; päät solmittu."""
    R = Matrix.Rotation(tilt, 3, 'X')
    fr = frame_of(O, (1, 0, 0), R @ V((0, 1, 0)), R @ V((0, 0, 1)))
    W, n = {"reppu": 1.0}, 26
    xs = [-1.16, -1.10, -1.0, -0.93, -0.84, -0.70, -0.52, -0.44, -0.30, -0.22, 0.0, 0.22, 0.30, 0.44, 0.52, 0.70, 0.84, 0.93, 1.0, 1.10, 1.16]
    def rad(x):
        x = abs(x)
        return float(np.interp(x, (0, 0.5, 0.84, 0.93, 1.0, 1.10, 1.16), (1.04, 1.0, 0.70, 0.40, 0.20, 0.30, 0.36)))
    p, rings = Part(), []
    for x in xs:
        k = rad(x)
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            yy, zz = superell(a, d / 2, rz, 2.4)
            g = smoothstep(0.75, 0.95, abs(x))
            rr = k * (1 + 0.035 * math.sin(a * 4 + x * 5) * (1 - g) + 0.09 * math.sin(a * 8) * g)
            ring.append(p.v(fr(half * x, max(0.0, d / 2 + yy * rr), zz * rr + rz), W))
        rings.append(ring)
    for j in range(len(xs) - 1):
        m = abs(xs[j] + xs[j + 1]) / 2
        c = c2 if 0.44 < m < 0.52 or 0.22 < m < 0.30 else c3 if 0.30 < m < 0.44 else c1
        for i in range(n):
            i2 = (i + 1) % n
            sh = 0.9 + 0.1 * math.sin(i * 1.7 + j)
            p.f([rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]], "kangas", [(i / n * 5, xs[j] * half / .14), ((i + 1) / n * 5, xs[j] * half / .14), ((i + 1) / n * 5, xs[j + 1] * half / .14), (i / n * 5, xs[j + 1] * half / .14)], tuple(x * sh for x in c))
    for ring in (rings[0], rings[-1]):
        p.f(ring, "kangas", None, tuple(x * 0.4 for x in c1), False)
    outward(p, fr(0, d / 2, rz))
    parts = [p]
    for s in (1, -1):
        parts.append(tube_part([fr(s * half * 1.0, d / 2 + math.cos(2 * math.pi * i / 10) * d * 0.12, rz + math.sin(2 * math.pi * i / 10) * rz * 0.24) for i in range(11)], [0.005] * 11, 5, "leather", W, (0.9, 0.75, 0.55), cap=False))
    return parts, fr


def shoulder_straps(C, under, fr, w2, h, xs=0.088, z_top=0.90, z_low=0.16, width=0.036, col=(0.80, 0.62, 0.46), lo=1.12):
    """Kantohihnat: kontin yläosasta olkapään yli rinnalle ja kainalon alta kontin alakylkeen."""
    surf = part_bvh(under)
    nw = NearW(under)                                       # samat painot kuin kankaalla: hihna ei uppoa, kun käsi liikkuu
    parts = []
    for s in (1, -1):
        a, b = fr(s * xs, 0.004, h * z_top), fr(s * (w2 - 0.03), 0.004, h * z_low)
        ctrl = [a, V((s * 0.098, 0.085, 1.435)), V((s * 0.108, 0.02, 1.485)), V((s * 0.112, -0.06, 1.43)), V((s * 0.120, -0.125, 1.33)), V((s * 0.140, -0.125, 1.22)), V((s * 0.175, -0.06, lo + 0.02)), V((s * 0.185, 0.03, lo - 0.02)), b]
        def wfn(c, t, nw=nw):
            k = max(smoothstep(0.16, 0.02, t), smoothstep(0.84, 0.98, t))
            w = {g: x * (1 - k) for g, x in nw(c, 4).items()}
            w["reppu"] = k
            return w
        parts.append(ribbon(ctrl, width, 0.0045, "leather", col, wfn, surf=surf, off=0.003, n=34, snap=(0.16, 0.84)))
    return parts


def no_arms(parts):
    """Vaatteen osat ilman hihoja: vyön ja repun etäisyydet eivät saa osua riippuvaan käsivarteen."""
    out = []
    for p in parts:
        q = Part()
        q.co, q.w = p.co, p.w
        q.faces = [f for f in p.faces if sum(arm_share(p.w[i]) for i in f[0]) / len(f[0]) < 0.35]
        out.append(q)
    return out


def back_y(under, half, z0, z1):
    """Selän uloin kohta (y) alueella |x| < half, z0..z1: kontin seinä asetetaan tätä vasten."""
    return max(c.y for p in under for c, w in zip(p.co, p.w) if abs(c.x) < half and z0 < c.z < z1 and arm_share(w) < 0.3)


# ---------- vyöllä ----------
def hip_frame(surf, a, z, out=0.0, lean=0.0):
    """Kehys vyön pinnalle kulmassa a (0 = edessä, +pi/2 = hahmon vasen): x sivulle, y ulos, z ylös."""
    c, d = surface_out(surf, a, z)
    tg = V((-d.y, d.x, 0))
    R = Matrix.Rotation(lean, 3, tg)
    return frame_of(c + d * out, tg, R @ d, R @ V((0, 0, 1))), c + d * out, d


def clear_out(surf, a, zs, pad):
    """Kuinka paljon kauemmas vyön pinnasta esine on siirrettävä, jotta se ei paina helmaan korkeuksilla zs."""
    base = surface_out(surf, a, zs[0])[0]
    r0 = math.hypot(base.x, base.y - 0.02)
    r = 0.0
    for z in zs:
        for da in (-0.22, -0.1, 0, 0.1, 0.22):
            q = surface_out(surf, a + da, z)[0]
            r = max(r, math.hypot(q.x, q.y - 0.02) * math.cos(da))
    return r - r0 + pad


def belt_loops(fr, xs, z1, w, col, y=0.0, z0=0.022):
    out = []
    for x in xs:
        p = ribbon([fr(x, -0.004, z0 - 0.006), fr(x, 0.0075, z0 + 0.001), fr(x, 0.0095, 0.0), fr(x, 0.008 + y, z1)], 0.016, 0.003, "leather", col, lambda c, t: w, side=lambda c, f=fr: f(1, 0, 0) - f(0, 0, 0), n=8)
        out.append(outward(p, fr(x, -0.05, -0.02)))
    return out


def flap_pouch(fr, bone, w=0.118, h=0.112, d=0.050, col=(0.80, 0.60, 0.44), z0=-0.026):
    """Läpällinen nahkalaukku: pyöristetty runko, läppä ja pronssinappi."""
    W = {bone: 1.0}
    secs = [(z0 - h, w * 0.34, d * 0.20, 0, d * 0.36, 2.6), (z0 - h * 0.97, w * 0.42, d * 0.34, 0, d * 0.42, 2.8), (z0 - h * 0.82, w * 0.485, d * 0.46, 0, d * 0.48, 3.0), (z0 - h * 0.5, w * 0.50, d * 0.50, 0, d * 0.50, 3.2),
            (z0 - h * 0.18, w * 0.48, d * 0.42, 0, d * 0.44, 3.2), (z0, w * 0.45, d * 0.20, 0, d * 0.24, 3.0)]
    parts = [outward(loft(secs, fr, "leather", W, col, n=20, tile=0.16))]
    lid, rows = Part(), []
    path = [(0.004, z0 + 0.002), (d * 0.28, z0 + 0.009), (d * 0.72, z0 - h * 0.06), (d * 0.97, z0 - h * 0.22), (d * 1.045, z0 - h * 0.42), (d * 1.04, z0 - h * 0.66)]
    for j, (y, z) in enumerate(path):
        t = j / (len(path) - 1)
        hw = w * (0.47 + 0.045 * math.sin(math.pi * min(1, t * 1.3)))
        row = []
        for k in range(9):
            x = -1 + k / 4
            row.append(lid.v(fr(x * hw * (1 - 0.10 * t ** 3), y - 0.16 * d * abs(x) ** 4 * smoothstep(0.1, 0.6, t), z + 0.030 * abs(x) ** 2.2 * t ** 2.5), W))
        rows.append(row)
    for j in range(len(path) - 1):
        for k in range(8):
            lid.f([rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]], "leather", [(k * .09, j * .16), (k * .09 + .09, j * .16), (k * .09 + .09, j * .16 + .16), (k * .09, j * .16 + .16)], tuple(x * 0.86 for x in col))
    parts.append(outward(lid, fr(0, d * 0.3, z0 - h * 0.6)))
    e = [lid.co[rows[j][0]] for j in range(1, 6)] + [lid.co[i] for i in rows[-1][1:-1]] + [lid.co[rows[j][-1]] for j in range(5, 0, -1)]
    parts.append(tube_part(e, [0.0028] * len(e), 5, "leather", W, tuple(x * 0.6 for x in col)))
    c, nn = fr(0, d * 1.045, z0 - h * 0.545), (fr(0, 1, 0) - fr(0, 0, 0)).normalized()
    parts.append(tube_part([c - nn * 0.002, c + nn * 0.004, c + nn * 0.007], [0.010, 0.009, 0.004], 10, "metal", W, BRZ))
    return parts + belt_loops(fr, (-w * 0.30, w * 0.30), z0 - 0.012, W, tuple(x * 0.8 for x in col))


def purse(fr, bone, r=0.036, h=0.088, col=(0.98, 0.92, 0.84), z0=-0.030):
    """Nyörillä kurottu kukkaro."""
    W, n = {bone: 1.0}, 18
    prof = [(-h, 0.10), (-h * 0.97, 0.45), (-h * 0.82, 0.86), (-h * 0.58, 1.0), (-h * 0.36, 0.86), (-h * 0.20, 0.55), (-h * 0.12, 0.40), (-h * 0.05, 0.50), (h * 0.04, 0.66)]
    p, rings = Part(), []
    for j, (z, k) in enumerate(prof):
        f = smoothstep(-h * 0.55, -h * 0.15, z)
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            rr = r * k * (1 + 0.12 * math.sin(a * 6) * f + 0.03 * math.sin(a * 3 + 1) * (1 - f))
            ring.append(p.v(fr(math.cos(a) * rr, r * 0.86 + math.sin(a) * rr * 0.82, z0 + z), W))
        rings.append(ring)
    for j in range(len(prof) - 1):
        for i in range(n):
            i2 = (i + 1) % n
            p.f([rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]], "leather", [(i / n, prof[j][0] / .12), ((i + 1) / n, prof[j][0] / .12), ((i + 1) / n, prof[j + 1][0] / .12), (i / n, prof[j + 1][0] / .12)], col)
    p.f(rings[0][::-1], "leather", None, col, False)
    p.f(rings[-1], "leather", None, tuple(x * 0.3 for x in col), False)
    parts = [outward(p, fr(0, r * 0.86, z0 - h * 0.5))]
    cz = z0 - h * 0.12
    parts.append(tube_part([fr(math.cos(2 * math.pi * i / 10) * r * 0.45, r * 0.86 + math.sin(2 * math.pi * i / 10) * r * 0.38, cz) for i in range(11)], [0.003] * 11, 5, "leather", W, (0.5, 0.36, 0.26), cap=False))
    for s in (1, -1):
        parts.append(tube_part([fr(s * r * 0.40, r * 0.80, cz), fr(s * 0.012, 0.014, -0.008), fr(s * 0.009, 0.008, 0.016)], [0.0028] * 3, 5, "leather", W, (0.5, 0.36, 0.26)))
        parts.append(tube_part([fr(s * 0.006, r * 1.24, cz), fr(s * 0.010, r * 1.36, cz - 0.020), fr(s * 0.013, r * 1.80, cz - 0.045)], [0.0024] * 3, 5, "leather", W, (0.5, 0.36, 0.26)))
    return parts


def puukko(fr, bone="puukko", blade=0.185, handle=0.118, tilt=0.16, k=1.0, col=(0.72, 0.52, 0.38), wood=(0.95, 0.80, 0.58)):
    """Iso tuppipuukko vyölenkeissä: nahkatuppi pronssiheloin ja visakoivuinen kahva. Origo vyön keskikorkeudella."""
    W = {bone: 1.0}
    ca, sa = math.cos(tilt), math.sin(tilt)
    g = lambda x, y, z: fr(x * ca + z * sa, y, -x * sa + z * ca)
    y0, zt = 0.016 * k, -0.018
    sh = [(zt, 0.0215 * k, 0.0120 * k, 0, y0, 2.2), (zt - blade * 0.25, 0.0205 * k, 0.0115 * k, 0, y0, 2.2), (zt - blade * 0.7, 0.0165 * k, 0.0090 * k, 0.001, y0, 2.2), (zt - blade * 0.95, 0.0095 * k, 0.0065 * k, 0.004, y0, 2.1), (zt - blade * 1.04, 0.004, 0.003, 0.006, y0, 2.0)]
    parts = [outward(loft(sh[::-1], g, "leather", W, col, n=14, tile=0.16))]
    for z, kk, hh in ((zt - 0.006, 1.10, 0.014), (zt - blade * 0.88, 0.66, 0.030)):
        parts.append(outward(loft([(z - hh, 0.0215 * k * kk * 0.94, 0.0128 * k * kk, 0.002 if kk < 1 else 0, y0, 2.2), (z, 0.0215 * k * kk, 0.0135 * k * kk, 0.001 if kk < 1 else 0, y0, 2.2)], g, "metal", W, BRZ, n=14, tile=0.1)))
    hd = [(zt - 0.004, 0.0130, 0.0092), (zt + 0.008, 0.0134, 0.0096), (zt + handle * 0.35, 0.0150, 0.0112), (zt + handle * 0.7, 0.0138, 0.0104), (zt + handle * 0.92, 0.0165, 0.0118), (zt + handle, 0.0130, 0.0090)]
    parts.append(outward(loft([(z, hx * k, hy * k, 0, y0, 2.2) for z, hx, hy in hd], g, "wood", W, wood, n=12, tile=0.10)))
    parts.append(outward(loft([(zt + 0.002, 0.0142 * k, 0.0104 * k, 0, y0, 2.2), (zt + 0.011, 0.0146 * k, 0.0108 * k, 0, y0, 2.2)], g, "metal", W, BRZ, n=12, tile=0.1)))
    for z in (zt - 0.014, zt - 0.040):                        # ripustusnahat tupesta vyöhön
        parts.append(tube_part([g(-0.012 * k, y0 + 0.012 * k, z), g(-0.016 * k, y0 * 0.6, z + 0.012), fr(-0.010 * k, 0.007, 0.004), fr(-0.010 * k, 0.003, 0.018)], [0.0034] * 4, 5, "leather", W, tuple(x * 0.7 for x in col)))
    return parts


# ---------- kädessä ----------
def staff_parts(L_down=1.06, L_up=0.46, r=0.0158, seed=5):
    """Tukeva katajainen kävelysauva: origo otteessa, +Z ylös. Luonnostaan hieman mutkainen, oksankyhmyjä, juurakkonuppi,
    nahkapunos otteessa ja rautakärki."""
    rng = random.Random(seed)
    P, R, n = [], [], 34
    for k in range(n + 1):
        z = -L_down + 0.05 + (L_down + L_up - 0.05) * k / n
        g = smoothstep(0.06, 0.25, abs(z))                    # suora otteen kohdalta
        P.append(V((g * (0.011 * math.sin(z * 5.1 + 0.8) + 0.004 * math.sin(z * 13)), g * 0.009 * math.sin(z * 4.3 + 2.2), z)))
        t = (z + L_down) / (L_down + L_up)
        R.append(r * (0.82 + 0.22 * t) * (1 + g * 0.06 * math.sin(z * 31 + 1)) if abs(z) > 0.07 else r * 0.96)
    top = P[-1]
    P += [top + V((0.004, 0.002, 0.018)), top + V((0.010, 0.004, 0.040)), top + V((0.014, 0.006, 0.060)), top + V((0.015, 0.006, 0.070))]
    R += [r * 1.35, r * 1.85, r * 1.45, r * 0.5]
    st = tube_part(P, R, 11, "wood", {}, (0.62, 0.50, 0.37), tile=0.5)
    parts = [st]
    for i in range(7):
        z = rng.choice((rng.uniform(-L_down + 0.15, -0.12), rng.uniform(0.12, L_up - 0.04)))
        k = min(range(len(P)), key=lambda q: abs(P[q].z - z))
        a = rng.uniform(0, 6.28)
        d = V((math.cos(a), math.sin(a), 0.25)).normalized()
        parts.append(tube_part([P[k] + d * (R[k] - 0.006), P[k] + d * (R[k] + 0.0025), P[k] + d * (R[k] + 0.0055)], [0.0095, 0.0075, 0.0030], 7, "wood", {}, (0.36, 0.27, 0.19)))
    for k in range(6):                                        # nahkapunos otteen molemmin puolin
        z = -0.050 + k * 0.020
        parts.append(tube_part([V((math.cos(a) * (r * 1.0), math.sin(a) * (r * 1.0), z + 0.020 * a / (2 * math.pi))) for a in (2 * math.pi * q / 10 for q in range(11))], [0.0024] * 11, 4, "leather", {}, (0.55, 0.40, 0.30), cap=False))
    e = P[0]
    parts.append(tube_part([e + V((0, 0, 0.055)), e + V((0, 0, 0.020)), e + V((0, 0, -0.030)), V((e.x, e.y, -L_down))], [R[0] * 1.14, R[0] * 1.10, 0.0085, 0.0030], 9, "metal", {}, IRON))
    return parts


def basket_parts():
    """Kannellinen käsikori: origo sangan yläosassa (ote), kori riippuu -Z-suuntaan. Pituus sangan suunnassa X."""
    w, parts = {}, []
    fr = lambda x, y, z: V((x, y, z))
    zt, h, hx, hy = -0.180, 0.140, 0.150, 0.088
    secs = [(zt - h, hx * 0.74, hy * 0.74, 0, 0, 2.8), (zt - h * 0.96, hx * 0.84, hy * 0.84, 0, 0, 2.7), (zt - h * 0.6, hx * 0.95, hy * 0.95, 0, 0, 2.6), (zt - h * 0.2, hx, hy, 0, 0, 2.6), (zt, hx * 0.98, hy * 0.98, 0, 0, 2.6)]
    parts.append(outward(loft(secs, fr, "tuohi", w, n=30, tile=0.16, caps=(True, False)), V((0, 0, zt - h / 2))))
    rim = [V((*superell(2 * math.pi * k / 30, hx * 0.985, hy * 0.985, 2.6), zt)) for k in range(31)]
    parts.append(tube_part(rim, [0.0065] * 31, 6, "wood", w, (0.70, 0.56, 0.40), cap=False))
    cl, rings = Part(), []                                    # tavaroiden päällä kuohkea liina
    for j, k in enumerate((1.02, 0.96, 0.80, 0.55, 0.28, 0.0)):
        z = zt + (0.004, 0.014, 0.034, 0.047, 0.052, 0.054)[j]
        rings.append([cl.v(V((*superell(2 * math.pi * i / 24, hx * k * 0.98 + 0.001, hy * k * 0.98 + 0.001, 2.6), z + 0.006 * math.sin(i * 1.7 + j * 2) * (k > 0.1) + 0.010 * math.sin(i * 0.52) * k)), w) for i in range(24)])
    for j in range(5):
        for i in range(24):
            i2 = (i + 1) % 24
            c = (0.46, 0.10, 0.07) if j == 1 else (0.72, 0.66, 0.54)
            sh = 0.92 + 0.08 * math.sin(i * 1.7 + j * 2)
            cl.f([rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]], "kangas", [(i / 6, j * .25), ((i + 1) / 6, j * .25), ((i + 1) / 6, j * .25 + .25), (i / 6, j * .25 + .25)], tuple(x * sh for x in c))
    parts.append(outward(cl, V((0, 0, zt - 0.1))))
    arc = []
    for k in range(17):                                       # sanka
        a = math.pi * k / 16
        arc.append(V((math.cos(a) * hx * 0.99, 0, zt - 0.02 + (0.02 - zt) * math.sin(a) ** 0.8)))
    parts.append(tube_part([V((arc[0].x, 0, zt - 0.10))] + arc + [V((arc[-1].x, 0, zt - 0.10))], [0.0095] * 19, 8, "wood", w, (0.66, 0.52, 0.37), tile=0.4))
    return parts


def grip_frame(C, side, p=None, d=None):
    """Otekanavan matriisi lepoasennossa: origo kämmenen kanavassa, Z = peukalon puoli."""
    s = -1 if side == "R" else 1
    p, d = p or GRIP_P, d or GRIP_D                         # vakiot ovat oikealle kädelle (x < 0)
    P = V((abs(p.x) * s, p.y, p.z))
    D = V((d.x * (1 if s < 0 else -1), d.y, d.z)).normalized()
    k = (C.L["knuckle"] - C.L["wrist"]).normalized()
    k = V((k.x * s, k.y, k.z))
    x = (k - D * k.dot(D)).normalized()                     # X = rystysten suunta
    M = Matrix((x, D.cross(x), D)).transposed().to_4x4()
    M.translation = P
    return M


# ---------- koristeet ja verijälki ----------
def ring_brooch(surf_pt, n, r=0.017, w=None):
    """Hevosenkenkäsolki."""
    t = V((1, 0, 0))
    t = (t - n * t.dot(n)).normalized()
    u = n.cross(t)
    c = surf_pt + n * 0.005
    arc = [c + t * math.sin(a) * r + u * math.cos(a) * r for a in (0.45 + (2 * math.pi - 0.9) * k / 14 for k in range(15))]
    parts = [tube_part(arc, [0.0030] * 15, 6, "metal", w, BRZ)]
    for e in (arc[0], arc[-1]):
        parts.append(tube_part([e - n * 0.004, e + n * 0.004], [0.0050, 0.0050], 8, "metal", w, (0.74, 0.53, 0.2)))
    parts.append(tube_part([c + t * r * 1.15 + n * 0.004, c - t * r * 1.25 + n * 0.004], [0.0018, 0.0012], 5, "metal", w, BRZ))
    return parts


def beads(C, surf, nw, z=1.392, n=30, dip=0.055):
    """Lasi- ja meripihkahelmet kaulalla."""
    cols = [(0.55, 0.24, 0.04), (0.06, 0.12, 0.30), (0.55, 0.24, 0.04), (0.40, 0.05, 0.04), (0.60, 0.55, 0.42)]
    parts = []
    for k in range(n):
        a = -1.55 + 3.1 * k / (n - 1)
        zz = z + 0.055 * (1 - math.cos(a)) - dip * max(0.0, math.cos(a)) ** 2 * 0.5
        d = V((math.sin(a), -math.cos(a), 0))
        h = surf.ray_cast(V((0, 0.0, zz)) + d * 0.5, -d, 0.6)
        if h[0] is None:
            continue
        r = 0.0062 if k % 5 else 0.0082
        c = h[0] + h[1] * (r * 0.85)
        parts.append(outward(lathe(c, [(0.001, -r), (r * 0.8, -r * 0.6), (r, 0), (r * 0.8, r * 0.6), (0.001, r)], 6, "wood", nw(c), cols[k % 5]), c))
    return parts


def blood_patch(torso, ctr, r=0.15, d=0.0035):
    """Verijälki paidan pinnasta d metriä ulos; tekstuurin alfa leikkaa läikän muodon (glTF MASK)."""
    ctr = V(ctr)
    nrm = [V((0, 0, 0)) for _ in torso.co]
    for idx, *_ in torso.faces:
        a = [torso.co[i] for i in idx]
        n = (a[1] - a[0]).cross(a[2] - a[0])
        for i in idx:
            nrm[i] += n
    p, remap = Part(), {}
    for idx, m, u, c0, sm in torso.faces:
        c = sum((torso.co[i] for i in idx), V()) / len(idx)
        if math.hypot(c.x - ctr.x, c.z - ctr.z) > r * 1.05 or c.y > 0.0:
            continue
        ids = []
        for i in idx:
            if i not in remap:
                remap[i] = p.v(torso.co[i] + nrm[i].normalized() * d, dict(torso.w[i]))
            ids.append(remap[i])
        p.f(ids, "veri", [(min(0.999, max(0.001, (torso.co[i].x - ctr.x) / r / 2 + 0.5)), min(0.999, max(0.001, (torso.co[i].z - ctr.z) / r / 2 + 0.5))) for i in idx])
    return p

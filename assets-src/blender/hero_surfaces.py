"""Hero 2.0. Blender 5.4: build_materials() tyhjään tiedostoon ennen kilven vientiä.
board_maps olettaa UV-neliön 760 mm ja seitsemän tasalevyistä lankkua.
tile_maps tuottaa myös muihin varusteisiin toistuvat puu-, nahka- ja rautapinnat.
Kaikki värit ovat sRGB-tavuasteikolla, korkeus pikseleissä, normaali OpenGL +Y.
"""
import bpy
import numpy as np


def clamp(a):
    return np.clip(a, 0, 1)


def field(n, rng):
    """Jaksollinen satunnaiskenttä. Taajuudet ovat näytemääriä UV-neliössä."""
    def axis(k):
        x = np.arange(n, dtype=np.float32) * (k / n)
        i = x.astype(np.int32)
        t = x - i.astype(np.float32)
        return i, (i + 1) % k, t * t * (3 - 2 * t)

    def noise(cols, rows=None):
        rows = rows or cols
        a = rng.standard_normal((rows, cols), dtype=np.float32)
        x, xx, u = axis(cols)
        y, yy, v = axis(rows)
        b = a[:, x] * (1 - u) + a[:, xx] * u
        return b[y] * (1 - v[:, None]) + b[yy] * v[:, None]

    return noise


def gouges(n, rng):
    # Lyhyitä kolhuja ja satunnaisia, leveneviä viiltoja eri kulmissa.
    marks = np.zeros((n, n), dtype=np.float32)
    for i in range(510):
        x, y = rng.integers(0, n, 2)
        length = n * (rng.uniform(.018, .095) if i < 35 else rng.uniform(.002, .013))
        width = max(.7, n * rng.uniform(.0006, .003))
        angle = rng.uniform(0, np.pi)
        a, b = np.cos(angle), np.sin(angle)
        d = int(length + width + 1)
        ys, xs = slice(max(0, y-d), min(n, y+d)), slice(max(0, x-d), min(n, x+d))
        dy, dx = np.ogrid[ys, xs]
        dy, dx = dy - y, dx - x
        u = (dx * a + dy * b) / length
        v = (dx * b - dy * a) / width + .25 * np.sin(7 * u)
        marks[ys, xs] += clamp(1 - u*u - np.abs(v)) * rng.uniform(.6, 1.8)
    return clamp(marks)


def board_maps(front=True, n=1024, seed=414):
    rng = np.random.default_rng(seed)
    noise = field(n, rng)
    v, u = (np.indices((n, n), dtype=np.float32) + .5) / n
    x, y = u - .5, v - .5
    radius = np.hypot(x, y)
    board = (u * 7).astype(int)
    edge = np.abs((u * 7 + .5) % 1 - .5) / 7
    seam = np.exp(-edge * 690)
    # Oksan ympärillä taipuvat vuosilustot sekä lankkukohtainen syysuunta.
    warp = .004 * noise(13, 3) + .0013 * noise(36, 7)
    warp += y * rng.uniform(-.022, .022, 7)[board]
    knots = np.zeros_like(u)
    for j in range(7):
        dx = (u - (j + rng.uniform(.25, .75)) / 7) * rng.uniform(66, 99)
        dy = (v - rng.uniform(.16, .84)) * 42
        r = np.hypot(dx, dy)
        warp -= .009 * dx * np.exp(-r)
        knots += np.exp(-1.6*r) * (.8 + .4 * np.cos(14*r))
    rings = np.sin((u + warp) * 880 + 1.6 * noise(23, 8))
    pores = noise(400, 40)
    fleck = noise(n)
    grain = .5 * noise(95, 6) + .35 * pores - .65 * clamp(rings - .38)
    grain -= 1.1 * clamp(-pores - 1.35)
    mottling = noise(19) + .62 * noise(74) + .35 * noise(198)
    cuts = gouges(n, rng)
    timber = np.array([137, 101, 69], np.float32)
    base = timber + rng.uniform(-17, 16, 7)[board, None]
    # Varjostus kupuran ja reunuksen juuressa.
    patina = clamp((radius - .415) * 19) + clamp((.166 - radius) * 24)
    wear = noise(59) * .63 + noise(192) * .56 + pores*.42 + fleck*.34
    chips = clamp((wear + .51 * patina + .9 * seam + cuts*3 - 1.54) * 3)
    height = .14 * grain + .05 * fleck - .75 * seam - knots - 1.35 * cuts
    shade = 19 * grain + 10 * fleck + 9 * mottling - 60 * seam - 95 * knots
    shade -= 28 * patina + 60 * cuts
    if front:
        # Kolme punamulta- ja kolme hiilisektoria vaalean pohjan päällä.
        a = np.arctan2(x, y) + noise(105)*.004 + fleck*.002
        sector = np.floor(a * (6 / np.pi) + .27).astype(int) % 4
        pigment = np.array([[175,149,117], [49,43,39], [175,149,117], [108,49,32]], np.float32)
        paint = pigment[sector] + rng.uniform(-8, 8, 7)[board, None]
        base = paint + (base - paint) * chips[..., None]
        height -= .35 * chips
    return base + shade[..., None], height, .78 + .05*mottling + .05*grain - .09*chips


def tile_maps(kind, n=256, seed=703):
    noise = field(n, np.random.default_rng(seed))
    mottling = noise(5) + .67*noise(13) + .43*noise(33)
    fine = noise(n)
    if kind == "wood":
        grain = noise(5, 65) + .55 * noise(16, 173)
        base = [147, 101, 60]
        tone = 13*grain + 9*mottling + 6*fine
        height = .12*grain + .05*fine
        rough = .67 + .06*grain
    elif kind == "leather":
        crease = np.exp(-np.abs(noise(13, 32) + .12*noise(53))*6)
        pebble = noise(108)
        base = [91, 48, 32]
        tone = 11*mottling - 26*crease + 8*pebble + 8*fine
        height = .09*pebble - .32*crease + .04*fine
        # Nahkakaistaleiden viistot jatkosaumat. Kilvessä neljä saumaa.
        v, u = np.indices((n, n), dtype=np.float32) / n
        seam = np.exp(-np.abs((u - .08*np.sin(6.283*v) + .5) % 1 - .5)*170)
        tone -= 54*seam
        height -= .8*seam
        rough = .62 + .09*crease - .055*mottling
    elif kind == "iron":
        pits = clamp(-noise(83) - 1.2)
        oxide = clamp(mottling - .65)
        base = [112, 103, 94] - oxide[..., None] * [27, 49, 65]
        tone = 11*mottling + 12*fine - 67*pits
        height = .22*noise(14) + .13*noise(33) - .42*pits + .045*fine
        rough = .52 + .12*oxide + .08*pits - .04*noise(11)
    else:
        raise ValueError(kind)
    return base + tone[..., None], height, rough


def material(kind, maps):
    rgb, height, roughness = maps
    n = len(height)
    mat = bpy.data.materials.new("Hero_" + kind)
    mat.use_nodes = True
    tree = mat.node_tree
    bs = tree.nodes.get("Principled BSDF")

    def texture(name, data, y, color=False):
        im = bpy.data.images.new(mat.name + "_" + name, n, n, alpha=False)
        im.colorspace_settings.name = "sRGB" if color else "Non-Color"
        pixels = np.ones((n, n, 4), dtype=np.float32)
        pixels[..., :3] = clamp(data)
        im.pixels.foreach_set(pixels.ravel())
        im.update()
        im.pack()
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = im
        node.location = (-720, y)
        return node.outputs["Color"]

    dx, dy = [(np.roll(height, 1, axis) - np.roll(height, -1, axis)) * .5 for axis in (1, 0)]
    normal = np.stack((dx, dy, np.ones_like(height)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    bump = tree.nodes.new("ShaderNodeNormalMap")
    bump.location = (-310, -490)
    tree.links.new(texture("Normal", normal*.5 + .5, -490), bump.inputs["Color"])
    tree.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    tree.links.new(texture("Color", rgb / 255, 300, True), bs.inputs["Base Color"])
    tree.links.new(texture("Roughness", roughness[..., None], -90), bs.inputs["Roughness"])
    bs.inputs["Metallic"].default_value = .88 if kind == "iron" else 0
    return mat


def build_materials():
    mats = {"front": material("front", board_maps()),
            "back": material("back", board_maps(False, 512, 419))}
    for kind in ("leather", "iron", "wood"):
        mats[kind] = material(kind, tile_maps(kind))
    return mats

"""Tietäjän kojun karttakuvake: koju, käräjäkivet ja kädet lanteilla laulava tietäjä samalla
kalliomaalauspaletilla kuin muut paikat. Aja: python tools/sagehome-icon.py"""
from pathlib import Path
from PIL import Image, ImageDraw

BG, DOT, DARK, RED = (232, 214, 176, 255), (221, 201, 160, 255), (60, 40, 30, 255), (167, 51, 29, 255)
im = Image.new("RGBA", (48, 48), BG)
d = ImageDraw.Draw(im)
for y in range(1, 48, 4):
    for x in range((y * 3) % 7, 48, 7):
        im.putpixel((x, y), DOT)
# Koju: ristikkäiset riu'ut harjalla, loiva katto, pystyriukuseinä ja oviaukko
d.line([(3, 23), (14, 10)], DARK, 2)
d.line([(22, 23), (11, 10)], DARK, 2)
d.rectangle([6, 23, 19, 33], outline=DARK)
for x in (8, 10, 16, 18):
    d.line([(x, 20 if x in (10, 16) else 22), (x, 33)], DARK)
d.rectangle([12, 25, 14, 33], fill=DARK)
# Mäki
d.line([(2, 34), (20, 34), (24, 32), (28, 30), (40, 30), (44, 32), (46, 34)], DARK)
# Kuusi kiveä mäellä ja sen rinteellä
for x, y in ((21, 36), (27, 34), (33, 38), (40, 34), (44, 37), (26, 40)):
    d.rectangle([x - 2, y, x + 1, y + 2], fill=DARK)
    d.line([(x - 1, y - 1), (x, y - 1)], DARK)
# Tietäjä: pää, viitan helma, kädet lanteilla
d.ellipse([31, 6, 37, 12], fill=RED)
d.rectangle([33, 12, 35, 15], fill=RED)
d.rectangle([31, 14, 37, 21], fill=RED)
d.polygon([(31, 21), (37, 21), (39, 26), (29, 26)], fill=RED)
d.line([(32, 26), (32, 29)], RED, 2)
d.line([(37, 26), (37, 29)], RED, 2)
for s in (-1, 1):
    d.line([(34 + s * 3, 14), (34 + s * 8, 18)], RED, 2)
    d.line([(34 + s * 8, 18), (34 + s * 4, 21)], RED, 2)
# Laulun kaaret
for i, (x, y) in enumerate(((40, 7), (43, 5))):
    d.line([(x, y), (x + 1, y + 2), (x, y + 4 + i * 2)], RED)
# Maa
d.line([(2, 44), (45, 44)], DARK)
for x in (5, 12, 19, 33, 41):
    d.line([(x, 43), (x - 1, 41)], DARK)
    d.line([(x + 1, 43), (x + 2, 42)], DARK)
im.save(Path(__file__).resolve().parent.parent / "assets" / "map" / "sagehome-site.png", optimize=True)

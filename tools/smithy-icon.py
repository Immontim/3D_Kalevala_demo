"""Sepän pajan karttakuvake: matala paja ahjon suuaukkoineen, kivinen ahjosavupiippu, kolme
savupatsasta ja alasin samalla kalliomaalauspaletilla kuin muut paikat. Aja: python tools/smithy-icon.py"""
import math
from pathlib import Path
from PIL import Image

BG, DOT, DARK, RED = (232, 214, 176, 255), (221, 201, 160, 255), (60, 40, 30, 255), (167, 51, 29, 255)
im = Image.new("RGBA", (48, 48), BG)
for y in range(1, 48, 4):
    for x in range((y * 3) % 7, 48, 7):
        im.putpixel((x, y), DOT)


def put(x, y, c):
    if 0 <= x < 48 and 0 <= y < 48:
        im.putpixel((x, y), c)


def rect(x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            put(x, y, c)


def line(x0, y0, x1, y1, c, w=1):
    """Bresenham, w pikseliä leveä vaakasuunnassa (kuten muiden kuvakkeiden kattolinjat)."""
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        for i in range(w):
            put(x0 + i, y0, c)
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x0 += sx
        if e2 <= dx:
            err += dx
            y0 += sy


# Maa ja ruohotupsut
rect(2, 44, 45, 44, DARK)
for x in (4, 11, 41):
    put(x, 41, DARK); put(x, 42, DARK); put(x - 1, 43, DARK); put(x + 1, 43, DARK)

# Paja: harjakatto ristikkäisine riukuineen, hirsikerrat ja ahjon suuaukko
line(13, 21, 1, 33, DARK, 3)
line(13, 21, 25, 33, DARK, 3)
line(13, 21, 10, 17, DARK, 2)
line(13, 21, 16, 17, DARK, 2)
rect(3, 33, 4, 43, DARK)
rect(22, 33, 23, 43, DARK)
rect(3, 34, 23, 34, DARK)
for y in (38, 41):
    rect(3, y, 7, y, DARK)
    rect(19, y, 23, y, DARK)
rect(8, 36, 18, 43, DARK)
rect(10, 38, 16, 43, BG)
for (x0, x1, y) in [(13, 13, 38), (12, 13, 39), (12, 14, 40), (11, 14, 41), (11, 15, 42), (10, 16, 43)]:
    rect(x0, y, x1, y, RED)
put(15, 40, RED); put(15, 41, RED)

# Kivinen ahjosavupiippu: reunat, kansikivi ja limittäiset saumat
cx0, cx1, top = 27, 34, 20
rect(cx0, top, cx0 + 1, 43, DARK)
rect(cx1 - 1, top, cx1, 43, DARK)
rect(cx0 - 1, top - 2, cx1 + 1, top - 1, DARK)
for i, y in enumerate(range(top + 3, 43, 4)):
    rect(cx0 + 2, y, cx1 - 2, y, DARK)
    jx = cx0 + 3 if i % 2 == 0 else cx0 + 5
    for yy in range(y - 3, y):
        if yy > top - 1:
            put(jx, yy, DARK)


# Savupatsaat: kolme rinnakkaista aaltoa, jotka leviävät viuhkana ylös
def smoke(x0, y_bot, y_top, drift, amp=1.0, period=8.0):
    for y in range(y_bot, y_top - 1, -1):
        t = y_bot - y
        x = round(x0 + amp * math.sin(2 * math.pi * t / period) + drift * t)
        put(x, y, RED); put(x + 1, y, RED)


smoke(27.0, 16, 5, -0.10)
smoke(30.5, 16, 1, 0.08)
smoke(34.0, 16, 4, 0.26)

# Alasin
rect(37, 37, 44, 38, RED)
put(36, 37, RED)
rect(39, 39, 43, 39, RED)
rect(40, 40, 42, 41, RED)
rect(38, 42, 44, 43, RED)

im.save(Path(__file__).resolve().parent.parent / "assets" / "map" / "smithy-site.png", optimize=True)

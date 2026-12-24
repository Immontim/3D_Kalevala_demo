"""Siunausten kuvakkeet 48 x 48: muorin sydänliemi ja Karvakorvan kaveri
(assets/map/effect-heart-broth.png, assets/map/effect-dog-friend.png).
Aja: python tools/blessing-icons.py
"""
import math
from PIL import Image, ImageDraw, ImageFilter

S, K = 48, 8                      # piirretään 8x suurempana ja pienennetään
W = S * K


def night(top, bottom):
    img = Image.new("RGBA", (W, W))
    d = ImageDraw.Draw(img)
    for y in range(W):
        t = y / W
        d.line([(0, y), (W, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bottom)) + (255,))
    return img


def pts(*p):
    return [(x * K, y * K) for x, y in p]


def glow(img, draw, blur):
    layer = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    draw(ImageDraw.Draw(layer))
    return Image.alpha_composite(img, layer.filter(ImageFilter.GaussianBlur(K * blur)))


def heart(cx, cy, r):
    out = []
    for i in range(120):
        a = 2 * math.pi * i / 120
        x = 16 * math.sin(a) ** 3
        y = 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)
        out.append(((cx + x * r / 16) * K, (cy - y * r / 16) * K))
    return out


def save(img, name):
    img.resize((S, S), Image.LANCZOS).save(f"assets/map/{name}.png")


# Sydänliemi: punainen sydän hehkuu kupin höyryssä
img = night((52, 26, 24), (22, 12, 14))
img = glow(img, lambda d: d.polygon(heart(24, 20, 15), fill=(255, 96, 50, 210)), 3.5)
d = ImageDraw.Draw(img)
d.polygon(heart(24, 20, 12.5), fill=(120, 20, 22, 255))
d.polygon(heart(24, 19.6, 11), fill=(214, 52, 42, 255))
d.ellipse([16.5 * K, 11.5 * K, 21 * K, 15 * K], fill=(255, 160, 130, 255))
for x in (9, 39):                 # höyry sydämen molemmin puolin
    d.line([((x + 1.6 * math.sin(i / 5)) * K, (33 - i * 0.75) * K) for i in range(32)], fill=(236, 220, 200, 190), width=int(K * 1.3), joint="curve")
d.pieslice([10 * K, 26 * K, 38 * K, 50 * K], 0, 180, fill=(74, 44, 24, 255))
d.pieslice([11.5 * K, 27 * K, 36.5 * K, 48 * K], 0, 180, fill=(176, 122, 66, 255))
d.rectangle([9 * K, 36.5 * K, 39 * K, 39 * K], fill=(226, 180, 108, 255))
save(img, "effect-heart-broth")

# Karvakorvan kaveri: pystykorvan pää kuun edessä
img = night((26, 44, 58), (18, 28, 26))
img = glow(img, lambda d: d.ellipse([10 * K, 6 * K, 38 * K, 34 * K], fill=(255, 214, 130, 190)), 3)
d = ImageDraw.Draw(img)
d.ellipse([11 * K, 6 * K, 37 * K, 32 * K], fill=(240, 212, 146, 255))
dark, fur, light = (70, 34, 16, 255), (188, 98, 40, 255), (244, 222, 184, 255)
for s in (-1, 1):
    X = lambda x: 24 + s * x
    d.polygon(pts((X(3), 20), (X(13.5), 6), (X(14.5), 27)), fill=dark)
    d.polygon(pts((X(5), 20), (X(12.4), 9.5), (X(13), 26)), fill=fur)
    d.polygon(pts((X(8), 19.5), (X(11.4), 13.5), (X(11.6), 22)), fill=(98, 48, 30, 255))
d.polygon(pts((8, 26), (15, 18), (33, 18), (40, 26), (36, 36), (29, 44), (19, 44), (12, 36)), fill=dark)
d.polygon(pts((10, 26.4), (16, 19.3), (32, 19.3), (38, 26.4), (34.6, 35), (28.4, 42.6), (19.6, 42.6), (13.4, 35)), fill=fur)
d.polygon(pts((11.5, 31), (19, 31), (24, 26), (29, 31), (36.5, 31), (33.6, 36), (28, 42.3), (20, 42.3), (14.4, 36)), fill=light)
for x in (17.5, 30.5):
    d.ellipse([(x - 2) * K, 25.6 * K, (x + 2) * K, 29.6 * K], fill=(30, 16, 12, 255))
    d.ellipse([(x - 0.4) * K, 26 * K, (x + 0.9) * K, 27.3 * K], fill=(255, 246, 220, 255))
d.ellipse([20.8 * K, 32.5 * K, 27.2 * K, 36.8 * K], fill=(30, 16, 12, 255))
d.arc([18.5 * K, 34 * K, 24 * K, 40 * K], 10, 130, fill=(60, 28, 18, 255), width=int(K * 0.9))
d.arc([24 * K, 34 * K, 29.5 * K, 40 * K], 50, 170, fill=(60, 28, 18, 255), width=int(K * 0.9))
save(img, "effect-dog-friend")
print("ok")

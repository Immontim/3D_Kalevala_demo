"""Kirouksen "Pohjan Heikko Henkäys" kuvake 48 x 48 (assets/map/effect-pohja-breath.png).
Tumma violetti yötaivas, kylmä henkäys (harmaa pyörre) ja sen yllä oranssi riimukaari kuten noitasäkeessä.
Aja: python tools/effect-pohja-breath.py
"""
import math
from PIL import Image, ImageDraw, ImageFilter

S, K = 48, 8                      # piirretään 8x suurempana ja pienennetään pehmeäksi pikselikuvaksi
W = S * K
img = Image.new("RGBA", (W, W))
d = ImageDraw.Draw(img)
for y in range(W):                # tausta: ylhäältä syvä violetti, alhaalta lähes musta
    t = y / W
    d.line([(0, y), (W, y)], fill=(int(40 - 22 * t), int(20 - 12 * t), int(52 - 28 * t), 255))
# kylmä henkäys: kolme pyörrekaarta vasemmalta oikealle
for i, (cy, r, a) in enumerate(((0.70, 0.20, 150), (0.78, 0.15, 120), (0.64, 0.11, 100))):
    box = [W * (0.22 + 0.18 * i) - r * W, W * cy - r * W, W * (0.22 + 0.18 * i) + r * W, W * cy + r * W]
    d.arc(box, 200, 520, fill=(150, 160, 185, a), width=int(K * 1.6))
# riimukaari: hehku + nauha + riimut
glow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
g = ImageDraw.Draw(glow)
box = [W * 0.12, W * 0.16, W * 0.88, W * 0.92]
g.arc(box, 195, 345, fill=(255, 110, 30, 200), width=int(K * 6))
glow = glow.filter(ImageFilter.GaussianBlur(K * 2.2))
img = Image.alpha_composite(img, glow)
d = ImageDraw.Draw(img)
d.arc(box, 195, 345, fill=(150, 45, 10, 255), width=int(K * 4.4))
d.arc([box[0] + K * 0.4, box[1] + K * 0.4, box[2] - K * 0.4, box[3] - K * 0.4], 195, 345, fill=(255, 170, 70, 255), width=int(K * 0.8))
d.arc([box[0] + K * 4, box[1] + K * 4, box[2] - K * 4, box[3] - K * 4], 195, 345, fill=(255, 170, 70, 255), width=int(K * 0.8))
cx, cy, R = W / 2, (box[1] + box[3]) / 2, (box[2] - box[0]) / 2 - K * 2.2
for k, ang in enumerate((215, 245, 270, 295, 325)):
    a = math.radians(ang)
    x, y = cx + R * math.cos(a), cy + R * math.sin(a)
    h = K * 1.5
    col = (255, 236, 170, 255)
    if k == 2:                  # vinoneliö keskellä
        d.polygon([(x, y - h), (x + h * 0.8, y), (x, y + h), (x - h * 0.8, y)], outline=col, width=int(K * 0.6))
    else:                       # pystyviiva ja vino oksa (riimu)
        d.line([(x, y - h), (x, y + h)], fill=col, width=int(K * 0.6))
        s = 1 if k % 2 else -1
        d.line([(x, y - h * 0.3), (x + s * h * 0.7, y - h)], fill=col, width=int(K * 0.6))
img = img.resize((S, S), Image.LANCZOS)
img.save("assets/map/effect-pohja-breath.png")
print("ok")

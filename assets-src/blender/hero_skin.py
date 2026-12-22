"""Hero 2.0 – ihon ja silmien kartat hero_face.py:n millimetrimittoihin.
Kasvot edestä, U −100…100, V 1350…1700. Silmässä 30 mm neliö.
"""
import numpy as np
from hero_surfaces import field, clamp, material


def bell(t, scale):
    return np.exp(-np.square(t / scale))


def skin_maps():
    n = 768
    noise = field(n, np.random.default_rng(907))
    v, u = (np.indices((n, n), dtype=np.float32) + .5) / n
    x, z = (u-.5)*200, 1350 + 350*v
    a = abs(x)
    # Epäsymmetriset pigmenttiläiskät, pisamat ja ihohuokoset.
    bloom = noise(10, 17) + .6*noise(22, 38)
    grain = noise(100, 175)
    speck = noise(360, 610)
    fine = noise(n)
    pores = clamp(-.72*speck - .4*fine - .75)
    freckles = clamp(noise(165, 286) + .3*grain - 1.65)
    warmth = bell(a-43, 26)*bell(z-1540, 24) + bell(x, 19)*bell(z-1532, 17)
    tint = .65*bloom + .42*noise(49, 88)
    tone = 4.7*tint + 4*grain + 4.5*speck + 4*fine - 13*pores
    tone -= (12 + 19*warmth)*freckles
    height = .072*speck + .041*fine + .047*grain - .18*pores
    color = np.array([181, 133, 104], np.float32) + tone[..., None]
    color += (warmth + .24*tint)[..., None]*[10, -5, -4]
    rough = .61 + .035*grain + .035*fine - .10*bell(x, 13)*bell(z-1544, 26)

    def dye(mask, rgb):
        color[:] += mask[..., None]*rgb

    warp = .23*noise(37, 60) + .12*grain + .5*noise(9, 15)

    def crease(delta, region, width, depth):
        d = delta + warp*.55
        cut = bell(d, width)*region
        ridge = bell(d+width*1.6, width)*region
        dye(depth*(.25*ridge-cut), [44, 37, 31])
        height[:] += depth*(.13*ridge-.55*cut)

    # Kulmaluusta silmäkuopan kautta poskipäälle.
    ex, ez = a-32, z-1567
    dye(bell(ex, 23)*bell(ez-3, 14), [-44, -39, -28])
    dye(bell(ex, 18)*bell(ez+6, 6), [-5, -10, -5])
    dye(bell(ex, 13)*bell(ez+2, 6), [3, 0, 0])
    dye(bell(ex, 22)*bell(ez-16, 5), [-20, -14, -12])
    dye(bell(ex-13, 18)*bell(ez+20, 9), [8, 6, 4])
    arc = clamp(1-(ex/13)**2)
    top = .75*ex/13 + 3.8*arc*(1-.12*ex/13)
    bottom = .75*ex/13 - 3.6*arc
    opening = clamp(14-abs(ex))
    crease(ez-top, opening, .95, 1.45)
    crease(ez-bottom, opening, .72, .46)
    crease(ez-top-3.4, bell(ex, 15), .8, .91)
    crease(ez+7-.024*ex**2, bell(ex, 13), .83, .78)
    crease(ez+11-.015*ex**2, bell(ex+1, 13), 1.1, .59)
    crease(ez+16+.34*ex, bell(ex+4, 11), 1.5, .47)
    for i, slope in enumerate([.19, -.09, -.39, -.78]):
        crease(ez+i-1.6-(ex-13)*slope, bell(ex-19, 7), .59, .54)
    # Otsan poikittaisuurteet ja pystysuorat kurtut nenän juuressa.
    for i in range(3):
        crease(z-1597-6*i-1.3*np.sin(.16*x+i*.6)+.001*x*x, bell(x, 42), .72, .38-.06*i)
    crease(a-4-.22*(z-1584), bell(z-1588, 8), 1.1, .85)
    crease(a-10-.44*(z-1585), bell(z-1584, 6), .9, .51)
    crease(z-1573-.023*x*x, bell(x, 9), .78, .42)

    # Nenänpielet ja suupielet. Syvimmät kolot varjostuvat myös geometriasta.
    dye(bell(a-54, 16)*bell(z-1517, 18), [-18, -15, -12])
    dye(bell(a-11, 6)*bell(z-1546, 23), [-20, -17, -14])
    dye(bell(x, 16)*bell(z-1522, 4), [-37, -31, -23])
    dye(bell(a-10, 3.2)*bell(z-1524.5, 1.8), [-42, -39, -32])
    crease(a-17+.38*(z-1527), bell(z-1525, 6), 1.25, .79)
    cheek = a-19+.55*(z-1522)+.006*(z-1522)**2
    crease(cheek, bell(z-1512, 16), 1.4, .65)
    dye(bell(cheek-4, 6)*bell(z-1511, 15), [8, 5, 4])
    lip = z-1497+.003*x*x+1.5*bell(x, 4)
    stubble = clamp((1490 + .62*a + 44*clamp((a-53)/16) + 2.2*tint-z)/13)
    stubble *= clamp((z-1433-.22*a)/18) * clamp((79-a)/8)
    stubble = np.maximum(stubble, bell(lip-10, 8)*bell(x, 24))
    dye(stubble, [-56, -44, -36])
    dye(stubble*noise(320, 138), [12, 9, 7])
    dye(bell(x, 35)*bell(z-1488, 6), [-16, -12, -9])
    lipmask = bell(lip, 6)*clamp((28-a)/9)
    dye(lipmask, [12, -16, -7])
    dye(lipmask*bell(lip+3, 2), [13, 10, 9])
    dye(lipmask*noise(315, 66), [6, 5, 4])
    rough -= .12*lipmask
    crease(lip, clamp((29-a)/8), 1.05, 2.2)
    dye(bell(a-25, 5)*bell(lip, 3), [-31, -25, -20])
    dye(bell(x, 53)*bell(z-1440, 29), [-28, -24, -21])
    return color, height, rough


def eye_maps():
    n = 256
    noise = field(n, np.random.default_rng(513))
    y, x = ((np.indices((n, n), dtype=np.float32)+.5)/n-.5)*30
    r = np.hypot(x, y)
    angle = np.arctan2(y, x)
    ray = np.sin(79*angle + .55*r) + .65*np.sin(53*angle-.95*r) + .48*np.sin(128*angle+.3*r)
    iris = clamp((6.05-r)*3.1)
    sclera = [175, 156, 142] - (clamp(abs(x)/12)**2)[..., None]*[18, 38, 35]
    pigment = [86, 100, 105] + (12*ray + 6*noise(65))[..., None]
    pigment += bell(r-3.1, .75)[..., None]*[43, 16, -14]
    pigment -= bell(r-5.6, .59)[..., None]*[49, 58, 60]
    pigment += (np.array([17, 15, 17])-pigment)*clamp((2.85-r)*4)[..., None]
    rgb = sclera + (pigment-sclera)*iris[..., None]
    rgb *= (1-.42*clamp((y+1)/6)-.31*clamp((abs(x)-7)/6))[..., None]
    highlight = bell(np.hypot(x+1.55, y-1.64), .72) + .63*bell(np.hypot(x+.45, y-2), .34)
    rgb += (255-rgb)*clamp(1.14*highlight)[..., None]
    return rgb, .018*ray*iris, .34 + .10*(1-iris)


def materials():
    return material("skin", skin_maps()), material("eyes", eye_maps())

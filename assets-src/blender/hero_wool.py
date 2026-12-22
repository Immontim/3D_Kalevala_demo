"""Hero 2.0 – villatoimikas ja lautanauha. Aja hero_tunic.py:n kautta.
Kankaan UV-yksikkö on 60 cm, nauhan U-yksikkö neljä nauhan leveyttä.
"""
import numpy as np
from hero_surfaces import field, clamp, material


def wool_maps():
    n = 512
    noise = field(n, np.random.default_rng(451))
    v, u = (np.indices((n, n), dtype=np.float32) + .5) / n
    # Toimikkaan vino vako vaihtaa suuntaa. Hieman vaihteleva tiheys
    # rikkoo täsmällisen ruudukon myös normaalikartassa.
    x = 128*u + .15*noise(17, 7) + .04*noise(83, 35)
    y = 128*v + .15*noise(7, 17) + .04*noise(35, 83)
    warp = np.cos(2*np.pi*x)
    weft = np.cos(2*np.pi*y)
    twill = np.sin(.5*np.pi*(abs(x % 16 - 8) + y))
    thread = .5*(warp + weft + (warp - weft)*twill)
    fuzz = noise(n)
    dye = noise(6) + .65*noise(18) + .55*noise(47) + .37*noise(131)
    slub = noise(33, 225) + noise(225, 33)
    # Pieniä vaaleita kuituja sekä toisiinsa ryhmittyviä saviroiskeita.
    lint = clamp(slub*.46 + fuzz*.53 - 1.65)
    dust = noise(11) + .85*noise(29) + .57*noise(78) + .47*noise(190)
    clay = clamp((dust + fuzz*.85 - 2.8)*.56)
    tone = 2.6*dye + 1.8*twill + 2.5*thread + 6*fuzz + 2*slub + 25*lint
    # Metsän varjossa ACES tummentaa sinistä ja verteksiväri vaimentaa vielä poimuja.
    rgb = [46, 59, 97] + tone[..., None]
    rgb += clay[..., None]*[58, 31, -8]
    height = .12*thread + .06*twill + .094*fuzz + .055*slub + .26*lint + .15*clay
    return rgb, height, .88 + .025*dye + .022*thread + .03*fuzz


def trim_maps():
    n = 256
    noise = field(n, np.random.default_rng(452))
    v, u = (np.indices((n, n), dtype=np.float32) + .5) / n
    fuzz = noise(n)
    x = 4*u + .009*noise(19, 6)
    y = v - .5 + .008*noise(17, 3)
    # Keskellä pellavanvärisiä vinoneliöitä ja pieniä täpliä.
    # Kuvio on laskettu lankojen ruudukossa, reunat elävät kuitujen mukana.
    dx = abs((np.floor(x*32) + .5)/32 % 1 - .5)
    dy = abs((np.floor(y*32) + .5)/32)
    d = dx + dy + .014*fuzz
    wear = clamp(noise(39, 13) + .45*fuzz - 1.1)
    flax = clamp((.087 - abs(d - .27))*32) + clamp((.09 - (.5 - dx + dy))*32)
    flax *= 1 - .46*wear
    cord = np.exp(-((abs(y) - .419)/.032)**2)
    edge = clamp((abs(y) - .44)*18)
    thread = np.cos(2*np.pi*x*32)*.46 + np.cos(2*np.pi*(y*32 + .5*x*32))*.54
    tone = 9*thread + 10*fuzz + 7*noise(13, 4) + 6*noise(77, 29) - 36*edge
    rgb = [81, 43, 30] + tone[..., None]
    rgb += flax[..., None]*[133, 139, 102] + cord[..., None]*[77, 62, 42]
    height = .23*thread + .08*fuzz + .6*flax + 1.1*cord - .6*edge
    return rgb, height, .84 + .03*thread + .04*fuzz - .05*flax


def materials():
    return material("wool", wool_maps()), material("trim", trim_maps())

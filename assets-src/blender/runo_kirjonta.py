"""Runolaulajan nutun kirjonta: yksi tekstuuri, jossa on rinnuksen iso kuvio ja kaksi toistuvaa nauhaa.

Kuviot on piirretty itse omistajan mallikuvan hengessä (punainen poiminta luonnonvalkoisella pellavalla:
sisäkkäiset vinoneliöt, haarautuvat koukut, vinoristit). Kuvio lasketaan pistoruudukkoon, joten reunat
porrastuvat kuten kankaalla. Tarvitsee vain numpyn; char_runolaulaja.py lukee tämän.

KIRJONTA_V kertoo, mille v-välille (0 = kuvan alareuna) kukin kuvio osuu. Vaakasuunnassa kuvat toistuvat:
panel 1, leveä nauha 2 ja kapea nauha 3 kuviokertaa tekstuurin leveydellä.
"""
import numpy as np

KIRJONTA_W = KIRJONTA_H = 1024
_ROWS = {"panel": (8, 656), "leve": (676, 884), "kape": (904, 1008)}       # pikselirivit alareunasta
KIRJONTA_V = {k: (a / KIRJONTA_H, b / KIRJONTA_H) for k, (a, b) in _ROWS.items()}
KIRJONTA_REPEAT = {"panel": 1, "leve": 2, "kape": 3}
RED = np.array([0.76, 0.10, 0.085], dtype=np.float32)
CLOTH = np.array([0.86, 0.82, 0.73], dtype=np.float32)

# Paksut vaaleat viivat ensimmäisessä neljänneksessä (u, w >= 0); peilataan molempien akselien yli.
PANEL = [((1, 0), (0, 1)), ((1, 0), (1.5, .5)), ((1.5, .5), (1.75, .25)), ((1.75, .25), (1.5, 0)),
         ((0, 1), (.5, 1.5)), ((.5, 1.5), (.25, 1.75)), ((.25, 1.75), (0, 1.5)),
         ((.5, .5), (1.0, 1.0)), ((.75, .75), (.5, 1.0)), ((.5, 1.0), (.75, 1.25)), ((.75, .75), (1.0, .5)), ((1.0, .5), (1.25, .75)),
         ((1.5, 1.0), (1.25, 1.25)), ((1.25, 1.25), (1.75, 1.75)), ((1.5, 1.5), (1.25, 1.75)), ((1.5, 1.5), (1.75, 1.25)),
         ((2.0, .5), (2.25, .75)), ((2.25, .75), (2.0, 1.0)), ((.75, 2.0), (1.0, 2.25)), ((2.0, 2.0), (2.5, 2.5)),
         ((2.0, 2.0), (2.25, 1.75)), ((2.0, 2.0), (1.75, 2.25)), ((2.0, 0), (2.5, .5)), ((0, 2.0), (.5, 2.5)),
         ((0, 0), (.28, .28))]
PANEL_DOTS = [(.5, 0), (0, .5), (1.75, .75), (.75, 1.75), (2.25, 0), (0, 2.25), (1.25, 0.25), (.25, 1.25), (2.25, 1.35), (1.35, 2.25)]
# Nauhat: jakso P, korkeus w -1..1.
LEVE_P = 3.0
LEVE = [((.62, 0), (0, .62)), ((.62, 0), (1.5, .88)), ((.95, 0), (1.5, .55)), ((.3, .92), (.62, .6)), ((.62, .6), (.9, .88)), ((1.5, .55), (1.2, .85))]
LEVE_DOTS = [(0, 0), (1.5, 0)]
KAPE_P = 3.4
KAPE = [((.95, 0), (0, .95)), ((1.36, 0), (.46, .9)), ((1.7, 0), (.9, .8))]
KAPE_DOTS = [(0, 0)]


def _draw(U, W, segs, dots, thick, thin, gap, lattice):
    """True = vaalea lanka. Paksut kuviolinjat, niiden ympärillä ohut rinnakkaisviiva ja kauempana ristikko."""
    d = np.full(U.shape, 9.0, dtype=np.float32)
    for (x0, y0), (x1, y1) in segs:
        dx, dy = x1 - x0, y1 - y0
        L2 = dx * dx + dy * dy
        t = np.clip(((U - x0) * dx + (W - y0) * dy) / L2, 0, 1) if L2 > 0 else 0.0
        # vinoneliömetriikka: viivojen päät ja kulmat pysyvät terävinä
        ex, ey = U - (x0 + t * dx), W - (y0 + t * dy)
        d = np.minimum(d, np.maximum(np.abs(ex + ey), np.abs(ex - ey)) * 0.7071)
    m = d < thick
    m |= np.abs(d - gap) < thin
    if lattice:
        far = d > gap * 1.55
        a, b = (U + W) / lattice, (U - W) / lattice
        fa, fb = np.abs(a - np.round(a)) * lattice, np.abs(b - np.round(b)) * lattice
        m |= far & ((fa * 0.7071 < thin) | (fb * 0.7071 < thin))
    for x, y in dots:
        dd = np.abs(U - x) + np.abs(W - y)
        m = np.where(dd < thick * 2.3, dd < thick * 1.35, m)
    return m


def kirjonta_px():
    """Palauttaa (väri, normaalikartta) float32-taulukkoina, rivi 0 = kuvan alareuna."""
    W, H, q = KIRJONTA_W, KIRJONTA_H, 4                                     # q = piston koko pikseleinä
    red = np.zeros((H // q, W // q), dtype=bool)
    for key, (a, b) in _ROWS.items():
        n = (b - a) // q
        yy, xx = np.mgrid[0:n, 0:W // q].astype(np.float32)
        x = (xx + 0.5) / (W // q)
        y = ((yy + 0.5) / n - 0.5) * 2
        if key == "panel":
            m = _draw(np.abs(x - 0.5) * 2 * 2.37, np.abs(y) * 2.37, PANEL, PANEL_DOTS, 0.055, 0.0135, 0.125, 0.25)
            edge = np.zeros_like(m)
        else:
            P, segs, dots = (LEVE_P, LEVE, LEVE_DOTS) if key == "leve" else (KAPE_P, KAPE, KAPE_DOTS)
            u = (x * KIRJONTA_REPEAT[key]) % 1.0
            U = np.abs(u - 0.5) * P                                          # 0..P/2, peilautuu jakson reunassa
            m = _draw(U, np.abs(y), segs, dots, *((0.06, 0.02, 0.15, 0.3) if key == "leve" else (0.085, 0.0, 9, 0)))
            edge = np.abs(y) > (0.955 if key == "leve" else 0.93)
            edge &= (np.floor(xx / 3) % 2 == 0)                              # hammastettu reuna
        red[a // q:a // q + n] = ~m & ~edge
    r = np.kron(red, np.ones((q, q), dtype=bool))
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rs = np.random.RandomState(5)
    tone = np.kron(rs.uniform(0.9, 1.06, (H // q, W // (q * 4))), np.ones((q, q * 4))).astype(np.float32)
    # pellava: hieno palttina; kirjontalanka: koholla oleva, pehmeästi pyöristyvä pisto
    weave = 0.93 + 0.07 * np.cos(xx * np.pi) * np.cos(yy * np.pi)
    fy = (yy % q + 0.5) / q
    stitch = np.sin(np.pi * fy) ** 0.6
    col = np.where(r[..., None], RED * (0.74 + 0.30 * stitch * tone)[..., None], CLOTH * weave[..., None])
    h = r * (0.55 + 0.45 * stitch)
    gy, gx = np.gradient(h.astype(np.float32))
    nrm = np.stack([-gx * 0.9, -gy * 0.9, np.ones_like(h)], axis=-1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    return np.clip(col, 0, 1).astype(np.float32), (nrm * 0.5 + 0.5).astype(np.float32)

// Laajat polkukohtaamiset veden äärellä: rantapolku (shore) ja kannasharju (isthmus). Puhdas moduuli ilman
// Three.js-riippuvuutta, jotta muodon voi testata.
//
// Sommittelu: polku kulkee z-akselia pitkin +z:n polunsuulta ("back", sankari saapuu) −z:n polunsuulle
// ("forward"). Funktiot lasketaan perusasennossa, jossa avara vesi on +x:n puolella (sivu "r"); sivu "l"
// peilaa x:n. Korkeudet ovat metrejä vesipinnan yläpuolella (pohja negatiivinen); world.ts lisää vesitason.
//
// Rantapolku: polku kulkee rantapenkan päällä 4–7 m vedestä. Penkka laskee 0,9–1,9 m jyrkästi syvään veteen,
// ja puut kasvavat reunalle asti. Kohtaamispisteessä on hiekkapoukama, jossa matalaa vettä riittää kahlata.
// Maan puolella maa nousee moreenirinteeksi, jonka tiheässä metsässä kuljettava alue päättyy.
//
// Kannasharju (Punkaharju): kapea mäntyharju, jonka molemmin puolin on vettä. Kahdessa kapeikossa harju on
// vesirajassa alle 15 m leveä ja vain 4 m korkea, muualla 40–55 m leveä ja 8–11 m korkea. Kohtaamispiste on
// kapeikon jälkeisellä lakikumpareella. Kapean salmen takana (−x) on toinen metsäranta.
import { noise2 } from "./noise";
import type { SceneLayout, Vec2 } from "./sceneLayout";
import type { WaterSide, WideAmbushTerrain } from "./ambushTerrain";

/** Polunsuiden etäisyys keskeltä (m): kuljettava alue on noin 116 m pitkä. */
export const WIDE_HALF = 58;
/** Polku ja penkka jatkuvat polunsuiden ohi näkyviin tähän asti (m); polkumaski ulottuu 128 metriin. */
export const WIDE_TRAIL_END = 126;
/** Penkan reunapalojen väli rantaviivaa pitkin (m): 2,5–3 m:n palat limittyvät. */
const BANK_STEP = 2.45;
/** Väijyjät pysyvät paikoillaan, kunnes sankari on tätä lähempänä (m), hyökkää tai ampuu. */
export const WIDE_LURK_RADIUS = 24;

const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Yhtenäinen penkka poukaman reunasta poispäin: päätypalan paikka ja reunapalojen keskikohdat vesirajassa. */
export interface BankRun { end: Vec2; points: Vec2[] }

interface Island { x: number; z: number; r: number; h: number }

function islandHeight(islands: readonly Island[], x: number, z: number): number {
  let h = -Infinity;
  for (const i of islands) {
    const d = Math.hypot(x - i.x, z - i.z) / (i.r * (0.85 + noise2(x * 0.05 + i.x, z * 0.05) * 0.3));
    if (d < 2) h = Math.max(h, i.h * (1 - d * d));
  }
  return h;
}

/** Yhden maaston muoto perusasennossa (vesi +x). */
interface Canon {
  height(x: number, z: number): number;
  pathX(z: number): number;
  /** Etäisyys vesirajaan (m): + = maalla, − = vedessä. Saaret ja vastaranta eivät ole mukana. */
  shoreDepth(x: number, z: number): number;
  /** Hiekka 0..1 (poukama, rantakaista) ilman rinteen kaltevuutta. */
  sand(x: number, z: number): number;
  /** Kuljettavan alueen reunat syvyydellä z: [länsi, itä]. */
  bounds(z: number): [number, number];
  meet: Vec2;
  spots: Vec2[];
  islands: readonly Island[];
  /** Penkat (vain rantapolku) poukaman molemmin puolin, vesi +x:n suuntaan. */
  banks: BankRun[];
}

// ---------- Rantapolku ----------
const COVE_Z = -12, COVE_W = 15;
function shoreCanon(): Canon {
  const cove = (z: number) => Math.exp(-(((z - COVE_Z) / COVE_W) ** 2));
  const base = (z: number) => 12 + 3.2 * Math.sin(z * 0.045 + 0.7) + 1.5 * Math.sin(z * 0.11 + 2);
  const waterX = (z: number) => base(z) - 10.5 * cove(z);
  const pathX = (z: number) => base(z) - 5.4 - 8.8 * cove(z) + 0.6 * Math.sin(z * 0.23);
  const bankH = (z: number) => 1.35 + (noise2(z * 0.045, 3.3) - 0.5) * 1.1;
  const islands: Island[] = [
    { x: 92, z: -36, r: 15, h: 4.5 }, { x: 132, z: 28, r: 24, h: 6.5 }, { x: 70, z: 64, r: 8, h: 2.6 },
  ];
  const height = (x: number, z: number) => {
    const c = cove(z), d = waterX(z) - x, inland = Math.max(0, d);
    const n = noise2(x * 0.05 + 4, z * 0.05) * 1.4 + noise2(x * 0.17, z * 0.17 + 1) * 0.3;
    // Maa nousee loivasti sisämaahan ja jyrkemmin moreenirinteeksi kuljettavan alueen rajalla.
    const land = lerp(bankH(z), 0.85, c) + 0.03 * inland + 4.5 * smooth(inland, 26, 48) + (n - 0.85) * smooth(inland, 5, 20);
    const beach = 0.08 + 0.1 * inland;
    const top = lerp(land, Math.min(beach, land), c);
    const off = Math.max(0, -d);
    // Penkan juurella on heti syvää, poukamassa matala hiekkapohja 5 m.
    const bankBed = -1.1 - 0.5 * off;
    const coveBed = off < 5 ? -0.06 - 0.075 * off : -0.435 - 0.42 * (off - 5);
    const bed = Math.max(-3.6, lerp(bankBed, coveBed, c));
    const edge = smooth(d, lerp(-1.0, -0.3, c), lerp(0.15, 0.6, c));
    return Math.max(lerp(bed, top, edge), islandHeight(islands, x, z));
  };
  // Penkka alkaa poukaman molemmin puolin siitä, missä rinne jyrkkenee, ja palat asetetaan tasavälein rantaviivaa pitkin.
  const banks = [1, -1].map((dir): BankRun => {
    let z = COVE_Z;
    while (cove(z) >= 0.3) z += dir * 0.1;
    const walk = (length: number) => {
      for (let left = length; left > 0; left -= Math.hypot(waterX(z + dir * 0.05) - waterX(z), 0.05), z += dir * 0.05);
      return { x: waterX(z), z };
    };
    const end = { x: waterX(z), z }, points = [walk(1.2)];
    while (Math.abs(z) < WIDE_TRAIL_END - BANK_STEP) points.push(walk(BANK_STEP));
    return { end, points };
  });
  const spot = (z: number, dx: number) => ({ x: pathX(z) + dx, z });
  return {
    height, pathX, islands, banks,
    shoreDepth: (x, z) => waterX(z) - x,
    sand: (x, z) => {
      const d = waterX(z) - x, c = cove(z);
      return c * (d >= 0 ? 1 - smooth(d, 3.8, 6.5) : 1 - smooth(-d, 3.5, 7.5));
    },
    bounds: (z) => [pathX(z) - 29 + (noise2(z * 0.06, 8.1) - 0.5) * 6, waterX(z) + 6],
    meet: spot(COVE_Z, 0),
    // Ensimmäinen poukaman polulla, muut tulevat metsän puolelta ja penkalta poukaman takaa.
    spots: [spot(COVE_Z - 2, 0), spot(-1, -13), spot(-24, -10), spot(-31, 0.8)],
  };
}

// ---------- Kannasharju ----------
function isthmusCanon(): Canon {
  const crestX = (z: number) => 2.5 * Math.sin(z * 0.035 + 0.4) + 1.2 * Math.sin(z * 0.09 + 1);
  const narrowAt = (z: number, z0: number, w: number) => 1 - smooth(Math.abs(z - z0), w * 0.5, w * 1.5);
  const nar = (z: number) => Math.max(narrowAt(z, 26, 10), 0.9 * narrowAt(z, -42, 8));
  const knoll = (z: number) => Math.exp(-(((z + 9) / 9) ** 2));
  const crestH = (z: number) => lerp(8.6 + (noise2(z * 0.03 + 1.1, 7.7) - 0.5) * 3, 4.2, nar(z)) + 1.6 * knoll(z);
  const half = (z: number) => lerp(3.0, 1.6, nar(z)) + 1.2 * knoll(z);
  const wR = (z: number) => lerp(25 + (noise2(z * 0.025 + 5, 2) - 0.5) * 10, 7.2, nar(z));
  const wL = (z: number) => lerp(20 + (noise2(z * 0.025 + 9, 4) - 0.5) * 10, 6.8, nar(z));
  const farX = (z: number) => -74 - 10 * Math.sin(z * 0.018 + 1);
  const islands: Island[] = [{ x: 90, z: -20, r: 13, h: 4 }, { x: 142, z: 38, r: 22, h: 6 }];
  const pathX = (z: number) => crestX(z) + 0.4 * Math.sin(z * 0.2);
  const height = (x: number, z: number) => {
    const dx = x - crestX(z), w = dx > 0 ? wR(z) : wL(z), c = half(z), H = crestH(z);
    const span = w - c;
    const dd = Math.max(0, Math.abs(dx) - c);
    // Pehmennetty laen reuna: rinne on jyrkimmillään heti reunan alla ja loivenee veteen.
    const ds = Math.sqrt(dd * dd + 2.25) - 1.5;
    const u = ds / (Math.sqrt(span * span + 2.25) - 1.5);
    let h = u <= 1 ? H * Math.pow(1 - u, 1.4) : -(u - 1) * span * 0.6;
    if (u < 1) h += (noise2(x * 0.21, z * 0.21) - 0.5) * 0.3 * Math.min(1, (1 - u) * 4);
    h = Math.max(h, -4.2);
    // Salmen vastaranta.
    const f = farX(z) - x;
    const far = -4 + 4.6 * smooth(f, -7, 3) + 0.05 * Math.max(0, f) + (noise2(x * 0.04, z * 0.04) - 0.5) * 2.4 * smooth(f, 0, 22);
    return Math.max(h, far, islandHeight(islands, x, z));
  };
  const spotAt = (z: number, k: number) => {
    const w = k > 0 ? wR(z) : wL(z);
    return { x: k === 0 ? pathX(z) : crestX(z) + k * w, z };
  };
  return {
    height, pathX, islands, banks: [],
    shoreDepth: (x, z) => {
      const dx = x - crestX(z);
      return (dx > 0 ? wR(z) : wL(z)) - Math.abs(dx);
    },
    sand: (x, z) => {
      const h = height(x, z);
      return 1 - smooth(Math.abs(h - 0.1), 0.35, 0.9);
    },
    bounds: (z) => [crestX(z) - wL(z) - 5, crestX(z) + wR(z) + 5],
    meet: { x: pathX(-9), z: -9 },
    // Ensimmäinen lakikumpareen polulla, kaksi nousee rinteiltä ja viimeinen (jousimies) kumpareen takana.
    spots: [spotAt(-6, 0), spotAt(-15, 0.5), spotAt(-2, -0.45), spotAt(-22, 0)],
  };
}

/** Laajan polkukohtaamisen maasto ja sommittelu kohtauksen koordinaateissa. */
export interface WideLand {
  terrain: WideAmbushTerrain;
  side: WaterSide;
  /** Avaran veden suunta x-akselilla (+1 tai −1). */
  waterDir: 1 | -1;
  height(x: number, z: number): number;
  /** Etäisyys vesirajaan (m): + = maalla, − = vedessä. */
  shoreDepth(x: number, z: number): number;
  sand(x: number, z: number): number;
  path: Vec2[];
  layout: SceneLayout;
  meet: Vec2;
  /** Väijyjien paikat: ensimmäinen polulla, muut sekoitetaan siemenestä (ambush.ts). */
  spots: Vec2[];
  islands: readonly Island[];
  banks: BankRun[];
}

const cache = new Map<string, WideLand>();

export function wideLand(terrain: WideAmbushTerrain, side: WaterSide): WideLand {
  const key = `${terrain}-${side}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = terrain === "shore" ? shoreCanon() : isthmusCanon();
  const s: 1 | -1 = side === "r" ? 1 : -1;
  const mirror = (p: Vec2) => ({ x: p.x * s, z: p.z });
  const path: Vec2[] = [];
  for (let z = WIDE_TRAIL_END; z >= -WIDE_TRAIL_END; z -= 2) path.push({ x: c.pathX(z) * s, z });
  // Reuna kiertää samaan suuntaan kuin vanha soikio: +z → +x → −z → −x.
  const east: Vec2[] = [], west: Vec2[] = [];
  for (let z = WIDE_HALF; z >= -WIDE_HALF - 1e-6; z -= 4) {
    const [lo, hi] = c.bounds(z);
    east.push({ x: s > 0 ? hi : -lo, z });
    west.push({ x: s > 0 ? lo : -hi, z });
  }
  const bounds = [...east, ...west.reverse()];
  const back = { x: c.pathX(WIDE_HALF) * s, z: WIDE_HALF };
  const forward = { x: c.pathX(-WIDE_HALF) * s, z: -WIDE_HALF };
  const land: WideLand = {
    terrain, side, waterDir: s,
    height: (x, z) => c.height(x * s, z),
    shoreDepth: (x, z) => c.shoreDepth(x * s, z),
    sand: (x, z) => c.sand(x * s, z),
    path,
    layout: {
      bounds,
      arena: { x: c.meet.x * s, z: c.meet.z, radius: 14 },
      exits: [
        { id: "back", x: back.x, z: back.z, yaw: 0, width: 3, mapDir: null },
        { id: "forward", x: forward.x, z: forward.z, yaw: Math.PI, width: 3, mapDir: null },
      ],
    },
    meet: mirror(c.meet),
    spots: c.spots.map(mirror),
    islands: c.islands.map((i) => ({ ...i, x: i.x * s })),
    banks: c.banks.map((b) => ({ end: mirror(b.end), points: b.points.map(mirror) })),
  };
  cache.set(key, land);
  return land;
}

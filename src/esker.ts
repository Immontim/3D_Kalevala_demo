// Harju (hirviapaja): maaston muoto, kasvillisuusvyöhykkeet, polut ja hirvien syömät vesakot. Puhdas
// moduuli ilman Three.js-riippuvuutta, jotta muodon voi testata ja hirvien käytös voi lukea sitä.
//
// Sommittelu (3D:n −z = pohjoinen, +x = itä): soraharju kulkee pohjoisen polunsuulta (14, −97) loivana
// kaarena lounaaseen eteläiselle polunsuulle (−36, 97). Harjun lakea pitkin kulkee polku. Länsirinne on
// jyrkempi ja laskee kosteaan kuusikkoon; itärinne on loivempi ja päättyy tasaiseen koivikkoon, jossa on
// vesakkoa hirvien syötäväksi. Itäpuolella harjun juurella on suppa (jäätikön jättämä kuoppa).
import { noise2, rand } from "./noise";
import { pickPlant, type Plant } from "./undergrowth";

export interface Point { x: number; z: number }

const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Harjun lakilinjan x-koordinaatti syvyydellä z. */
export function ridgeX(z: number): number {
  return -8 - 0.24 * z + 6 * Math.sin(z * 0.025 + 1.2);
}

/** Etäisyys lakilinjasta vaakasuunnassa (m): + = itä (koivikko), − = länsi (kuusikko). */
export function ridgeOffset(x: number, z: number): number {
  // Lakilinja on lähes pohjois–eteläinen: x-ero kerrottuna kaltevuuden kosinilla riittää.
  return (x - ridgeX(z)) * 0.97;
}

export const ESKER = {
  /** Lakialueen puolileveys (m): polku kulkee tasaisella laella. */
  crestHalf: 2.5,
  /**
   * Rinteen laskumitta (m) länteen ja itään: pienempi on jyrkempi. Rinne on koveralla profiililla
   * jyrkin heti laen reunalla (länsi noin 34°, itä noin 28°) ja loivenee alas, kuten harjuissa:
   * laelta näkee rinteen juurelle asti.
   */
  westWidth: 23,
  eastWidth: 29,
  /** Suppa itärinteen juurella. */
  kettle: { x: ridgeX(25) + 50, z: 25, r: 13, depth: 4 },
};

/** Harjun korkeus alangon yläpuolella (m) syvyydellä z: 13–16 m, satulat ja kumpareet vaihtelevat. */
function crestHeight(z: number): number {
  return 13 + noise2(z * 0.02 + 3.1, 5.5) * 3 + noise2(z * 0.07, 1.7) * 0.8;
}

/** Alanko: loiva kumpuilu, länsipuoli metrin matalampi (kostea kuusikko). */
function lowland(x: number, z: number, d: number): number {
  return noise2(x * 0.02 + 7, z * 0.02) * 2.4 + noise2(x * 0.07, z * 0.07 + 2) * 0.55 - smooth(-d, 12, 45);
}

/** Harjun osuus 0..1 pisteessä (0 = alanko, 1 = laki). */
export function ridgeMix(x: number, z: number): number {
  const d = ridgeOffset(x, z);
  const dd = Math.max(0, Math.abs(d) - ESKER.crestHalf);
  // Pehmennetty alku: laen reuna pyöristyy eikä ole terävä taite.
  const ds = Math.sqrt(dd * dd + 4) - 2;
  const w = d < 0 ? ESKER.westWidth : ESKER.eastWidth;
  return Math.exp(-ds / w);
}

/** Supan syvyys 0..1 pisteessä. */
export function kettleMix(x: number, z: number): number {
  const k = ESKER.kettle;
  return 1 - smooth(Math.hypot(x - k.x, z - k.z), 0, k.r);
}

export function eskerHeight(x: number, z: number): number {
  const d = ridgeOffset(x, z);
  const ridge = ridgeMix(x, z) * crestHeight(z);
  // Rinteissä pientä kumpuilua (soraharjun epätasaisuus), laella vähemmän, jotta polku pysyy tasaisena.
  const bumps = (noise2(x * 0.18 + 4, z * 0.18) - 0.5) * 0.6 * smooth(Math.abs(d), ESKER.crestHalf, 8);
  return lowland(x, z, d) + ridge + bumps - kettleMix(x, z) * ESKER.kettle.depth;
}

/** Rinteen jyrkkyys (korkeuden muutos metriä kohti), maaston värityksiin. */
export function eskerSlope(x: number, z: number): number {
  const e = 0.75;
  return Math.hypot(eskerHeight(x + e, z) - eskerHeight(x - e, z), eskerHeight(x, z + e) - eskerHeight(x, z - e)) / (2 * e);
}

/** Polkujen keskiviivat (karkeat pisteet; world.ts lisää mutkat): laen polku päästä päähän ja haara itään. */
export const ESKER_PATHS: Point[][] = [
  [{ x: 14, z: -101 }, ...[-88, -70, -50, -30, -10, 10, 30, 50, 70, 88].map((z) => ({ x: ridgeX(z), z })), { x: -36, z: 101 }],
  // Itäinen haara laskee laelta koivikkoon ja itäiselle polunsuulle.
  [{ x: ridgeX(4), z: 4 }, { x: ridgeX(8) + 18, z: 9 }, { x: 55, z: 14 }, { x: 101, z: 18 }],
];

/**
 * Vesakko: hirvien syömä ryhmä, jossa on pensas, nuoria koivuja tai molempia. Syöntikohta on ryhmän keskipiste.
 */
export interface BrowseClump extends Point {
  /** `replaced`: pensas on tullut taimen tilalle, eikä tainta piirretä. */
  saplings: { x: number; z: number; scale: number; yaw: number; replaced?: boolean }[];
  bushes: { type: string; plant: Plant; x: number; z: number; scale: number; yaw: number }[];
}

/**
 * Korvaa osan ryhmien taimista pensailla: koivikon puolella enimmäkseen lehtipensas, kuusikon puolella
 * enimmäkseen kataja. Loput ryhmät jäävät pelkiksi taimiksi. Oma satunnaisvirta: ryhmien paikat eivät muutu.
 */
function withBushes(clumps: BrowseClump[]): BrowseClump[] {
  const r = rand(3307);
  for (const c of clumps) {
    const east = ridgeOffset(c.x, c.z) > 0;
    const replace = r(), species = r(), second = r(), keep = r(), a = r() * Math.PI * 2, yaw = r() * Math.PI * 2;
    const plant: Plant = species < (east ? 0.88 : 0.25) ? "leaf" : "juniper";
    const main = pickPlant(plant, r), side = pickPlant(plant, r);
    if (replace > 0.62) continue;
    c.bushes.push({ ...main, plant, x: c.x, z: c.z, yaw });
    if (second < 0.35) c.bushes.push({ type: side.type, scale: side.scale * 0.75, plant, x: c.x + Math.sin(a) * 1.6, z: c.z + Math.cos(a) * 1.6, yaw: yaw + 2.1 });
    // Pensaan kylkeen jää 0–2 uloimpana kasvavaa tainta.
    [...c.saplings]
      .sort((p, q) => Math.hypot(q.x - c.x, q.z - c.z) - Math.hypot(p.x - c.x, p.z - c.z))
      .slice(Math.floor(keep * 3))
      .forEach((s) => { s.replaced = true; });
  }
  return clumps;
}

/** Vesakot: suurin osa itäisessä koivikossa, osa supan reunalla ja muutama kuusikon laidassa. */
export const ESKER_BROWSE: readonly BrowseClump[] = (() => {
  const r = rand(9127);
  const out: BrowseClump[] = [];
  const tryAt = (x: number, z: number) => {
    if (Math.abs(x) > 88 || Math.abs(z) > 88) return;
    if (ridgeMix(x, z) > 0.25) return;
    if (out.some((c) => Math.hypot(c.x - x, c.z - z) < 7)) return;
    const n = 3 + Math.floor(r() * 4);
    const saplings = Array.from({ length: n }, () => {
      const a = r() * Math.PI * 2, d = 0.3 + r() * 1.1;
      return { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d, scale: 0.15 + r() * 0.11, yaw: r() * Math.PI * 2 };
    });
    out.push({ x, z, saplings, bushes: [] });
  };
  for (let i = 0; i < 220 && out.length < 70; i++) {
    const z = (r() - 0.5) * 176, d = 26 + r() * 75;
    tryAt(ridgeX(z) + d / 0.97, z);
  }
  const k = ESKER.kettle;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + r() * 0.4, d = k.r * (0.5 + r() * 0.5);
    tryAt(k.x + Math.sin(a) * d, k.z + Math.cos(a) * d);
  }
  for (let i = 0; i < 40 && out.length < 92; i++) {
    const z = (r() - 0.5) * 160, d = 24 + r() * 26;
    tryAt(ridgeX(z) - d / 0.97, z);
  }
  return withBushes(out);
})();

/** Lähimmät vesakot säteellä (hirvien syöntikohteet). */
export function browseNear(x: number, z: number, radius: number): BrowseClump[] {
  return ESKER_BROWSE.filter((c) => Math.hypot(c.x - x, c.z - z) <= radius);
}

/**
 * Näkyykö piste toiseen maaston yli: näkölinja silmien korkeudelta (m) kohteen korkeuteen ei saa
 * painua maan alle. Harju peittää näkymän puolelta toiselle. Puita ei lasketa (harvaa metsää).
 */
export function terrainLineOfSight(
  groundAt: (x: number, z: number) => number,
  ax: number, az: number, aEye: number, bx: number, bz: number, bEye: number,
): boolean {
  const ay = groundAt(ax, az) + aEye, by = groundAt(bx, bz) + bEye;
  const len = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(4, Math.ceil(len / 3));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (groundAt(x, z) > ay + (by - ay) * t - 0.15) return false;
  }
  return true;
}

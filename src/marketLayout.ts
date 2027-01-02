// Rantamarkkinoiden kiinteä sijoittelu: ranta, kauppalaiva, kojut, tavarat ja väen paikat. Puhdas moduuli
// (ei Three.js:ää eikä DOM:ia), jotta sommittelu voidaan testata ilman 3D-maailmaa. `world.ts` rakentaa
// tämän mukaan maaston, mallit ja törmäykset.
//
// Konventio kuten muissa kohtauksissa: −z = pohjoinen (metsä ja polku), +z = järvi, +x = itä.
// Paikka `Pose`: etusivu (kojun asiakaspuoli, laivan keula) osoittaa suuntaan yaw (0 = +z, π/2 = +x).
// Blenderin paikallinen piste (bx, by) on pelin paikallinen (bx, −by), koska mallien etusivu on −Y.

export interface Vec { x: number; z: number }
export interface Pose extends Vec { yaw: number }

/** Paikallinen piste (sivulle lx, eteen lz) maailmassa. Sama kaava kuin world.ts:n `fromLocal`. */
export function localPoint(p: Pose, lx: number, lz: number): Vec {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  return { x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c };
}

/** Maailman piste paikan omaan koordinaatistoon: [sivulle, eteen]. */
export function toLocalPoint(p: Pose, x: number, z: number): [number, number] {
  const dx = x - p.x, dz = z - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  return [dx * c - dz * s, dx * s + dz * c];
}

/** Suunta pisteestä a pisteeseen b (yaw). */
export function facing(a: Vec, b: Vec): number {
  return Math.atan2(b.x - a.x, b.z - a.z);
}

// ---------- Ranta ----------

/** Rantaviivan (maan ja kaltevan rannan raja) z-paikka kohdassa x: loiva, leveä lahdenpohja. Vesiraja on
 *  noin 2,6 m tätä etelämpänä (world.ts `lakeMix`, `lakeBed`). */
export function marketShoreZ(x: number): number {
  return 6.6 + Math.sin(x * 0.11 + 0.4) * 1.0 + Math.sin(x * 0.05 + 1.3) * 0.8;
}

/** Torin keskus: kojujen ja rannan välinen tallattu aukio. */
export const MARKET_SQUARE: Vec = { x: 0, z: -5.6 };

// ---------- Kauppalaiva ----------

/**
 * Kauppalaiva vedettynä keula edellä rantaan: keula ja telat maalla, perä vedessä. Laiva kallistuu
 * perää kohti `pitch` radiaania, ja maasto muotoillaan sen alle samaan kulmaan (vetouoma), koska
 * `market_boat.glb`:n köli lepää teloilla, joiden on oltava samassa tasossa.
 * Laivan oma koordinaatisto: s = matka keskeltä perää kohti (+), u = sivulle (keulaan katsovan vasen +).
 */
export const SHIP = (() => {
  const x = 12.4;
  // Keskikohta 1,6 m rantaviivasta järvelle päin: keula ja kaksi telaa ovat maalla, perän noin neljä
  // viimeistä metriä vedessä (vesiraja on noin 2,6 m rantaviivasta).
  const yaw = Math.PI + 0.16;
  const z = marketShoreZ(x) + 1.6;
  return {
    x, z, yaw,
    /** Telojen alla oleva maasto keskellä ja perässä (m): taso laskee perää kohti. Köli kaartuu perässä
     *  ylös, joten rungon alin kohta on noin 0,15 m vesipinnan (-0,42) alla vasta tällä tasolla. */
    groundMid: -0.5,
    groundStern: -0.92,
    /** Keula 6,08 m ja perä 5,6 m keskeltä (market_boat.py). */
    bow: 6.08, stern: 5.6,
    /** Telojen ja pukkien leveys (m) keskiviivasta; vetouoma on tätä hieman leveämpi. */
    halfWidth: 1.85,
  };
})();
export const SHIP_PITCH = Math.atan((SHIP.groundMid - SHIP.groundStern) / SHIP.stern);

/** Laivan paikallinen piste (u sivulle, s perää kohti) maailmassa. */
export function shipPoint(u: number, s: number): Vec {
  return localPoint(SHIP, u, -s);
}

/** Laivan koordinaatit (u, s) maailman pisteestä. */
export function shipLocal(x: number, z: number): { u: number; s: number } {
  const [lx, lz] = toLocalPoint(SHIP, x, z);
  return { u: lx, s: -lz };
}

/** Vetouoman maaston korkeus laivan kohdalla matkalla s keskeltä (perää kohti +). */
export function shipGround(s: number): number {
  return SHIP.groundMid - Math.tan(SHIP_PITCH) * s;
}

// ---------- Kojut ja tavarat ----------

export type StallModel = "katos_vaate" | "katos_tuohi" | "katos_nahka" | "aseteline" | "turkisteline" | "myyntipoyta";

export interface Stall extends Pose {
  key: string;
  model: StallModel;
  /** Pyöreä varausalue (m): puut, kivet ja heinä pysyvät poissa, eikä toinen koju mene päälle. */
  clear: number;
}

// Kojut ovat rivissä rannan puolella etusivu pohjoiseen torille päin: polulta tuleva näkee myyjät ja
// heidän takanaan järven, ja ilta-aurinko (luoteesta) valaisee kojujen etusivut.
/** Ruokakoju (emäntä): kangaskatos ja sen alla myyntipöytä. Rivin läntisin. */
export const STALL_FOOD: Stall = { key: "food", model: "katos_vaate", x: -8.4, z: -1.0, yaw: 2.45, clear: 2.0 };
/** Tuohikoju (nuori nainen): ruukut, tuohiastiat ja vilja viltillä katoksen alla. */
export const STALL_CRAFT: Stall = { key: "craft", model: "katos_tuohi", x: -3.0, z: 0.4, yaw: 2.88, clear: 2.15 };
/** Vierasmaalaisen sepän koju, kilvet ja kirveet telineessä. */
export const STALL_ARMS: Stall = { key: "arms", model: "aseteline", x: 2.7, z: 0.2, yaw: -2.92, clear: 1.9 };
/** Kauppamiehen nahkasuoja laivan keulan luona, etusivu torille ja tuulensuoja järvelle päin. */
export const STALL_TRADER: Stall = { key: "trader", model: "katos_nahka", x: 7.6, z: -1.6, yaw: -2.25, clear: 1.75 };
/** Turkisteline torin itälaidalla: kauppamiehen vaihdossa saamat turkikset. */
export const STALL_FURS: Stall = { key: "furs", model: "turkisteline", x: 8.4, z: -6.4, yaw: -1.62, clear: 1.8 };

export const MARKET_STALLS: readonly Stall[] = [STALL_FOOD, STALL_CRAFT, STALL_ARMS, STALL_TRADER, STALL_FURS];

/** Myyntipöytä ruokakojun alla: etureuna kojun etupaalujen tasalla (pöydän syvyys 0,7 m). */
export const FOOD_TABLE: Pose = { ...localPoint(STALL_FOOD, 0, 0.45), yaw: STALL_FOOD.yaw };
/** Myyntipöydän pinta (market.py COUNTER_TOP). */
export const COUNTER_TOP = 0.8;

/** Kauppamiehen maavaate (market_goods.glb `maavaate`, 2,0 × 1,4 m) nahkasuojan edessä; tavarat
 *  on aseteltu ostajan katsottaviksi, joten etusivu on samaan suuntaan kuin suojalla. */
export const TRADER_CLOTH: Pose = { ...localPoint(STALL_TRADER, 0, 1.75), yaw: STALL_TRADER.yaw };
/** Tuohikojun viltti (koodilla tehty, maavaatteen villakangas) katoksen alla. */
export const CRAFT_CLOTH: Pose & { hx: number; hz: number } = { ...localPoint(STALL_CRAFT, 0, 0.4), yaw: STALL_CRAFT.yaw, hx: 0.95, hz: 0.6 };

export interface Good extends Pose {
  model: string;
  /** Korkeus maasta, jos esine on pöydällä tai viltillä (m). */
  lift?: number;
  scale?: number;
}

/** Tavaroiden paikka: koju, paikallinen piste ja kierto kojun suuntaan nähden. */
const good = (at: Pose, model: string, lx: number, lz: number, yaw = 0, extra: Partial<Good> = {}): Good =>
  ({ ...localPoint(at, lx, lz), yaw: at.yaw + yaw, model, ...extra });

export const MARKET_GOODS: readonly Good[] = [
  // Ruokakoju: pöydällä rieskaa, kuivakalaa ja astioita (household.glb), vilja- ja nauriskorit maassa.
  good(FOOD_TABLE, "rieska", -0.62, 0.02, 0.3, { lift: COUNTER_TOP }),
  good(FOOD_TABLE, "kuivakalat", -0.1, 0.04, -0.4, { lift: COUNTER_TOP + 0.01 }),
  good(FOOD_TABLE, "kulho", 0.42, -0.05, 0.2, { lift: COUNTER_TOP }),
  good(FOOD_TABLE, "nauriit", 0.42, -0.05, 1.0, { lift: COUNTER_TOP + 0.035 }),
  good(FOOD_TABLE, "kuppi", 0.85, 0.12, 0.6, { lift: COUNTER_TOP }),
  good(STALL_FOOD, "viljakori_a", -1.75, 0.75, 0.4),
  good(STALL_FOOD, "kori", 1.75, 0.6, 2.0),
  good(STALL_FOOD, "pata", -1.55, -0.85, 0.6),
  // Tuohikoju: viltillä ruukut ja tuohiastiat, viljakorit viltin vieressä.
  good(CRAFT_CLOTH, "iso_tuohikontti", -0.62, 0.12, 0.15, { lift: 0.012 }),
  good(CRAFT_CLOTH, "ruukku", -0.15, -0.2, 2.1, { lift: 0.012, scale: 0.8 }),
  good(CRAFT_CLOTH, "ruukku", 0.3, 0.22, 4.0, { lift: 0.012, scale: 1.1 }),
  good(CRAFT_CLOTH, "tuohikontti", 0.68, -0.2, 2.6, { lift: 0.012 }),
  good(CRAFT_CLOTH, "kauha", 0.0, 0.32, 1.2, { lift: 0.012 }),
  good(STALL_CRAFT, "viljakori_b", -1.25, 1.35, 0.5),
  good(STALL_CRAFT, "viljakori_a", 1.3, 1.3, 2.4),
  // Kauppamies: suolakalatynnyri ja nassakat maavaatteen vierellä, purettua lastia laivan keulan luona.
  good(STALL_TRADER, "tynnyri_suolakala", 1.5, 1.4, 0.6),
  good(STALL_TRADER, "nassakka", -1.35, 1.25, 0.2),
  good(STALL_TRADER, "nassakka", -1.6, 0.85, 1.9),
  good(STALL_TRADER, "nassakka_kylki", -1.0, -0.35, 0.3),
];

/** Laivasta puretut tynnyrit ja nassakat keulan länsipuolella (maailman paikat). */
export const SHIP_CARGO: readonly Good[] = [
  { ...shipPoint(2.1, -3.4), yaw: 0.4, model: "tynnyri_kiinni" },
  { ...shipPoint(2.55, -2.6), yaw: 2.2, model: "tynnyri_kiinni" },
  { ...shipPoint(2.2, -4.25), yaw: 1.1, model: "nassakka" },
  { ...shipPoint(2.9, -3.6), yaw: 3.0, model: "nassakka_kylki" },
];

/** Kuivakalanipun ripustuskohdat ruokakojun etupaaluissa (paalun pää 2,25 m; nippu riippuu 0,44 m). */
export const FISH_HANGERS: readonly (Vec & { y: number; yaw: number })[] = [
  { ...localPoint(STALL_FOOD, -1.28, 1.02), y: 2.02, yaw: STALL_FOOD.yaw + 0.3 },
  { ...localPoint(STALL_FOOD, 1.28, 1.02), y: 2.02, yaw: STALL_FOOD.yaw - 0.4 },
];

/** Savustustuli torin länsilaidalla, polulta tultaessa oikealla. */
export const MARKET_FIRE: Vec = { x: -12.6, z: -4.6 };

// ---------- Väki ----------

export interface MarketSpot extends Pose {
  key: string;
  /** Mitä paikalla tehdään; `present` = näyttää kädellä kohti `aim`ia (tinkiminen, tavaran esittely). */
  activity: "idle" | "present" | "bend";
  aim?: Vec & { y: number };
  weight: number;
  dwell: readonly [number, number];
}

const spot = (key: string, p: Vec, look: Vec, extra: Partial<MarketSpot> = {}): MarketSpot =>
  ({ key, ...p, yaw: facing(p, look), activity: "idle", weight: 1, dwell: [14, 30], ...extra });

const aimAt = (p: Vec, y: number) => ({ x: p.x, z: p.z, y });

/** Asiakkaan paikka kojun edessä (eteen lz metriä), katse kojuun. */
const customer = (stall: Pose, lx: number, lz: number) => localPoint(stall, lx, lz);

export interface MarketPerson {
  id: string;
  /** Hahmo `char_<character>` tiedostosta `file`. */
  character: string;
  file: "marketfolk" | "marketfolk_f" | "characters" | "kulkukauppias" | "matkamies" | "matkanainen";
  female: boolean;
  spots: MarketSpot[];
  start: string;
}

const traderHome = localPoint(STALL_TRADER, 0.15, 0.4);
const smithHome = localPoint(STALL_ARMS, 1.95, 0.75);
const foodHome = localPoint(STALL_FOOD, 0.1, -0.5);
const craftHome = localPoint(STALL_CRAFT, -0.15, -0.55);

/** Myyjät pysyttelevät kojullaan; ostajat kiertävät kojulta toiselle ja tinkivät (present) tavaroista. */
export const MARKET_PEOPLE: readonly MarketPerson[] = [
  {
    id: "kauppias", character: "kauppias", file: "marketfolk", female: false, start: "stall",
    spots: [
      spot("stall", traderHome, localPoint(STALL_TRADER, 0, 4), { dwell: [20, 40], weight: 2 }),
      spot("cloth", localPoint(STALL_TRADER, 1.25, 1.2), TRADER_CLOTH, {
        activity: "present", aim: aimAt(TRADER_CLOTH, 0.05), dwell: [6, 12],
      }),
      spot("furs", localPoint(STALL_FURS, 0.9, 1.1), STALL_FURS, {
        activity: "present", aim: aimAt(localPoint(STALL_FURS, 0.6, 0), 1.4), dwell: [8, 14],
      }),
      spot("cargo", shipPoint(3.4, -2.6), shipPoint(2.3, -3.2), { dwell: [8, 16] }),
    ],
  },
  {
    id: "seppa_markkina", character: "seppa_markkina", file: "marketfolk", female: false, start: "rack",
    spots: [
      spot("rack", smithHome, localPoint(STALL_ARMS, 0, 3), { dwell: [20, 40], weight: 2 }),
      spot("show", localPoint(STALL_ARMS, -0.3, 1.25), localPoint(STALL_ARMS, -0.9, 0), {
        activity: "present", aim: aimAt(localPoint(STALL_ARMS, -0.9, 0.2), 1.2), dwell: [6, 12],
      }),
    ],
  },
  {
    id: "emanta_markkina", character: "emanta_markkina", file: "marketfolk_f", female: true, start: "table",
    spots: [
      spot("table", foodHome, localPoint(STALL_FOOD, 0, 3), { dwell: [20, 40], weight: 2 }),
      spot("basket", localPoint(STALL_FOOD, -1.75, -0.05), localPoint(STALL_FOOD, -1.75, 0.75), {
        activity: "bend", aim: aimAt(localPoint(STALL_FOOD, -1.75, 0.75), 0.25), dwell: [3, 5],
      }),
      spot("fire", { x: MARKET_FIRE.x + 1.2, z: MARKET_FIRE.z - 1.0 }, MARKET_FIRE, { dwell: [10, 18], weight: 0.6 }),
    ],
  },
  {
    id: "nainen_arki", character: "nainen_arki", file: "marketfolk_f", female: true, start: "cloth",
    spots: [
      spot("cloth", craftHome, localPoint(STALL_CRAFT, 0, 3), { dwell: [20, 40], weight: 2 }),
      spot("arrange", localPoint(STALL_CRAFT, -0.85, -0.25), CRAFT_CLOTH, {
        activity: "bend", aim: aimAt(localPoint(CRAFT_CLOTH, -0.5, 0.1), 0.15), dwell: [3, 5],
      }),
      spot("grain", localPoint(STALL_CRAFT, 1.9, 0.9), localPoint(STALL_CRAFT, 1.3, 1.3), { dwell: [8, 14] }),
    ],
  },
  {
    id: "urho", character: "urho", file: "characters", female: false, start: "arms",
    spots: [
      spot("arms", customer(STALL_ARMS, -0.6, 1.9), localPoint(STALL_ARMS, -0.8, 0), {
        activity: "present", aim: aimAt(localPoint(STALL_ARMS, -0.9, 0.2), 1.3), dwell: [10, 20],
      }),
      spot("furs", customer(STALL_FURS, -0.4, 1.8), STALL_FURS, { dwell: [8, 16] }),
      spot("trader", localPoint(TRADER_CLOTH, -0.6, 1.4), TRADER_CLOTH, {
        activity: "present", aim: aimAt(TRADER_CLOTH, 0.05), dwell: [10, 18],
      }),
      spot("ship", shipPoint(2.75, -0.3), shipPoint(0, -0.3), { dwell: [10, 20], weight: 0.7 }),
      spot("shore", { x: 2.5, z: marketShoreZ(2.5) + 0.4 }, { x: 2.5, z: 40 }, { dwell: [12, 22], weight: 0.5 }),
    ],
  },
  {
    id: "salli_markkina", character: "salli_markkina", file: "marketfolk", female: false, start: "food",
    spots: [
      spot("food", customer(FOOD_TABLE, 0.2, 1.25), FOOD_TABLE, {
        activity: "present", aim: aimAt(localPoint(FOOD_TABLE, -0.3, 0), COUNTER_TOP + 0.05), dwell: [10, 18],
      }),
      spot("craft", customer(STALL_CRAFT, 0.5, 2.1), CRAFT_CLOTH, { dwell: [10, 18] }),
      spot("trader", localPoint(TRADER_CLOTH, 0.7, 1.45), TRADER_CLOTH, { dwell: [8, 16] }),
      spot("fire", { x: MARKET_FIRE.x + 1.6, z: MARKET_FIRE.z + 1.3 }, MARKET_FIRE, { dwell: [12, 24], weight: 0.7 }),
      spot("square", { x: MARKET_SQUARE.x - 1.5, z: MARKET_SQUARE.z + 1.2 }, STALL_CRAFT, { dwell: [6, 12], weight: 0.5 }),
    ],
  },
];

/** Satunnaiset kävijät (`map/marketSeason.ts` arpoo, ketkä ovat paikalla). Paikat ovat erillään vakioväen paikoista. */
export const MARKET_GUEST_PEOPLE: readonly MarketPerson[] = [
  {
    id: "markkinakauppias", character: "kulkukauppias", file: "kulkukauppias", female: false, start: "craft",
    spots: [
      spot("craft", customer(STALL_CRAFT, -1.0, 2.1), CRAFT_CLOTH, {
        activity: "present", aim: aimAt(CRAFT_CLOTH, 0.15), dwell: [12, 22],
      }),
      spot("food", customer(FOOD_TABLE, -1.0, 1.4), FOOD_TABLE, { dwell: [10, 18] }),
      spot("square", { x: MARKET_SQUARE.x + 1.4, z: MARKET_SQUARE.z + 1.9 }, STALL_TRADER, { dwell: [8, 14], weight: 0.6 }),
    ],
  },
  {
    id: "markkinakauppias_b", character: "kulkukauppias", file: "kulkukauppias", female: false, start: "furs",
    spots: [
      spot("furs", customer(STALL_FURS, 0.5, 2.6), STALL_FURS, { dwell: [14, 24] }),
      spot("ship", shipPoint(2.75, -1.6), shipPoint(0, -1.6), { dwell: [10, 20] }),
      spot("square", { x: MARKET_SQUARE.x - 0.2, z: MARKET_SQUARE.z - 1.8 }, STALL_ARMS, { dwell: [8, 14], weight: 0.6 }),
    ],
  },
  {
    id: "markkinamies", character: "matkamies", file: "matkamies", female: false, start: "arms",
    spots: [
      spot("arms", customer(STALL_ARMS, 0.6, 2.3), localPoint(STALL_ARMS, 0.4, 0), {
        activity: "present", aim: aimAt(localPoint(STALL_ARMS, 0.4, 0.2), 1.2), dwell: [12, 22],
      }),
      spot("fire", { x: MARKET_FIRE.x + 0.2, z: MARKET_FIRE.z - 2.0 }, MARKET_FIRE, { dwell: [12, 22] }),
      spot("shore", { x: 4.6, z: marketShoreZ(4.6) + 0.2 }, { x: 4.6, z: 40 }, { dwell: [10, 18], weight: 0.5 }),
    ],
  },
  {
    id: "markkinanainen", character: "matkanainen", file: "matkanainen", female: true, start: "cloth",
    spots: [
      spot("cloth", localPoint(TRADER_CLOTH, 0.05, 2.2), TRADER_CLOTH, { dwell: [14, 24] }),
      spot("food", customer(FOOD_TABLE, 1.35, 1.35), FOOD_TABLE, { dwell: [10, 18] }),
      spot("craft", customer(STALL_CRAFT, 1.6, 2.5), CRAFT_CLOTH, { dwell: [10, 18] }),
    ],
  },
];

/**
 * Talojen miehet vartiossa, kun vainolaiset ovat hyökänneet maatilalle (`engine/marketGuards.ts`): kummallakin puolella
 * polkua torin laidalla, katse tulijaan. Ensimmäisellä on nahkapanssari, toisella tunika.
 */
export const MARKET_GUARDS: readonly (Pose & { id: "vartija" | "vartija_b" })[] = [
  { id: "vartija", x: -8.5, z: -7.3, yaw: -2.2 },
  { id: "vartija_b", x: -11.8, z: -8.1, yaw: -2.7 },
];

/** Koira makoilee tulen luona, kanat nokkivat jyviä ruokakojun vierellä. */
export const MARKET_DOG: Pose = { x: MARKET_FIRE.x - 0.4, z: MARKET_FIRE.z + 1.7, yaw: 2.3 };
export const MARKET_HENS: readonly Pose[] = [
  { ...localPoint(STALL_FOOD, -2.6, 1.6), yaw: 0.8 },
  { ...localPoint(STALL_FOOD, -2.1, 2.4), yaw: 3.6 },
];

// Koivuranta (kohtaus `lakefarm`): kolmas talo koivikossa, järven rannan ja rinteen välissä. Puhdas moduuli: ei
// Three.js:ää. Pohjoinen on -z ja järvi etelässä (+z). Mallit, väki ja maasto rakennetaan `world.ts`:ssä.
//
// Muista pihoista poiketen pihaa ei kierrä aita eikä siellä ole halkopinoa eikä hakkuupölkkyä. Sikojen aitaus on
// kolmanneksen pihan leveydestä, ja rannassa on sauna, vene, kalapöytä, kuivausorsi ja verkko.

export interface Place { x: number; z: number; yaw: number }

/** Rantaviivan siirto järvelle päin rantakohtausten yhteisestä viivasta (m). */
export const FARM_SHORE_SHIFT = 8;
/** Rinne talon takana: alkaa `from` m pohjoiseen, täysi korkeus `to` m kohdalla. */
export const FARM_SLOPE = { from: 13.4, to: 36, height: 7.5 } as const;

/** Kuljettava alue. Etelässä järvi rajaa sen (rantakaistan esteet), länsilaidalla sika-aitaus. */
export const FARM_BOUNDS = [
  { x: -17, z: -3 }, { x: -10.5, z: -7.5 }, { x: -10, z: -13.5 }, { x: 8, z: -13.5 },
  { x: 16.5, z: -7 }, { x: 18, z: 0 }, { x: 18, z: 24 }, { x: -17, z: 24 },
] as const;
/** Polunsuu reunan (8; -13,5)–(16,5; -7) keskellä, kohtisuoraan ulos koilliseen. */
export const FARM_EXIT = { x: 12.25, z: -10.25, yaw: Math.atan2(6.5, -8.5), width: 2.6 };

/** Talo on sepän taloa vastaava (10,3 m) eli pienempi kuin kahden muun pihan; sauna on rannan pieni mökki. */
export const FARM_HOUSE = { x: -4.5, z: -10.3, yaw: 0.08, hx: 5.3, front: 3.4, back: 3.4 };
export const FARM_SAUNA = { x: 12.4, z: 5.6, yaw: -1.35, hx: 2.6, front: 2.0, back: 1.95 };

/** Sika-aitaus: aidan suorakaide ja sen perällä avoin katos (homestead.glb `katos`) itään päin. */
export const FARM_PEN = { x0: -17, x1: -9, z0: -3, z1: 5 } as const;
export const FARM_PIG_SHED = { x: -14.7, z: -0.8, yaw: Math.PI / 2, hx: 2.25, front: 1.75, back: 1.7 };
/** Kaukalo aidan sisäpuolella: ruokkija kaataa aidan yli. Pitkä sivu pohjois–eteläsuunnassa. */
export const FARM_TROUGH = { x: -9.75, z: 2.2, yaw: 0, halfX: 0.24, halfZ: 0.85 };
/** Aidan palat (homestead.glb `aita` 2,06 m) pienennettyinä niin matalaksi, että lapset näkevät siat aidan yli. */
export const FARM_PANEL_SCALE = 2 / 3;
const PANEL = 2 * FARM_PANEL_SCALE;

export function penPanels(): Place[] {
  const out: Place[] = [];
  const { x0, x1, z0, z1 } = FARM_PEN;
  for (let x = x0 + PANEL / 2; x < x1; x += PANEL) out.push({ x, z: z0, yaw: 0 }, { x, z: z1, yaw: 0 });
  for (let z = z0 + PANEL / 2; z < z1; z += PANEL) out.push({ x: x0, z, yaw: Math.PI / 2 }, { x: x1, z, yaw: Math.PI / 2 });
  return out;
}

/** Jokaisella sialla on oma osansa aitauksesta, joten ne eivät kulje toistensa läpi. */
export interface PigZone { id: string; x0: number; x1: number; z0: number; z1: number; scale: number }
export const FARM_PIGS: readonly PigZone[] = [
  { id: "possu", x0: -12.3, x1: -10.1, z0: -2.4, z1: 0.5, scale: 1.12 },
  { id: "possu_2", x0: -16.3, x1: -10.6, z0: 2.6, z1: 4.4, scale: 1 },
  { id: "possu_3", x0: -15.6, x1: -13.4, z0: -1.9, z1: -0.9, scale: 0.55 },
  { id: "possu_4", x0: -15.6, x1: -13.4, z0: -0.5, z1: 0.5, scale: 0.5 },
];

/** Keittotuli ja ruokapöytä talon edessä, kalapöytä rannassa. */
export const FARM_FIRE = { x: 4.4, z: -5.4 };
export const FARM_TABLE: Place = { x: 1.0, z: -4.1, yaw: 0.16 };
export const FARM_FISH_TABLE: Place = { x: 1.4, z: 8.4, yaw: 0.08 };
export const FARM_SEATS: readonly Place[] = [
  { x: 6.2, z: -4.6, yaw: Math.PI / 2 + 0.25 }, { x: 4.6, z: -3.5, yaw: 0.1 },
];
export const FARM_COOP: Place = { x: 9.6, z: -1.6, yaw: -1.25 };
/** Hirvenvuotien kuivausteline talon seinustalla. */
export const FARM_HIDES: Place = { x: -7.4, z: -4.9, yaw: 0.06 };
/** Kalan kuivausorsi ja verkkotanko (koodilla tehdyt, `lakeFarmProps.ts`): leveys ja orren korkeus. */
export const FARM_FISH_RACK = { x: -2.8, z: 8.2, yaw: 0.12, half: 1.35, height: 1.72 };
export const FARM_NET = { x: -7.4, z: 8.6, yaw: -0.16, half: 1.9, height: 1.68 };
/** Vene vedetty rantaan: x-paikka, z tulee vesirajasta. */
export const FARM_BOAT_X = 6.0;

/** Käsin sijoitetut pihakoivut; muu koivikko arvotaan kuljettavan alueen ulkopuolelle. */
export const FARM_TREES = [
  { key: "birch_a", x: 6.6, z: -11.6, s: 1.15, yaw: 0.4 },
  { key: "birch_b", x: 15.6, z: -2.6, s: 1.1, yaw: 2.2 },
  { key: "birch_a", x: 16.2, z: 1.2, s: 1.0, yaw: 4.0 },
  { key: "birch_b", x: 6.4, z: 3.4, s: 1.2, yaw: 1.2 },
  { key: "birch_a", x: -13.2, z: 8.4, s: 1.05, yaw: 5.1 },
  { key: "birch_b", x: -15.4, z: 7.0, s: 0.95, yaw: 3.0 },
] as const;

/** Irtotavarat: malli, paikka, kierto, mittakaava. Tyhjä suolanassakka kyljellään kertoo suolan loppuneen. */
export const FARM_GOODS: readonly { model: string; x: number; z: number; yaw: number; scale?: number; lift?: number }[] = [
  { model: "tynnyri_suolakala", x: 3.3, z: 8.9, yaw: 0.7 },
  { model: "tynnyri_kiinni", x: 3.9, z: 8.2, yaw: 0.2 },
  { model: "nassakka_kylki", x: 2.9, z: 7.5, yaw: 2.3 },
  { model: "viljakori_a", x: -2.4, z: -6.1, yaw: 0.5 },
  { model: "viljakori_b", x: -1.9, z: -6.4, yaw: 1.9 },
  { model: "ruukku", x: 5.3, z: -6.5, yaw: 0.3 },
  { model: "ruukku", x: 4.9, z: -6.9, yaw: 2.1, scale: 0.8 },
  { model: "tuohikontti", x: -0.5, z: -5.0, yaw: 2.6 },
  { model: "lyhde", x: 1.7, z: -8.4, yaw: 0.4 },
  { model: "lyhde", x: 2.1, z: -9.0, yaw: 2.2, scale: 0.92 },
  { model: "lyhde", x: 1.6, z: -9.5, yaw: 4.1, scale: 1.05 },
];

export function farmLocal(at: Place, lx: number, lz: number): { x: number; z: number } {
  const s = Math.sin(at.yaw), c = Math.cos(at.yaw);
  return { x: at.x + lx * c + lz * s, z: at.z - lx * s + lz * c };
}
const toward = (x: number, z: number, tx: number, tz: number): Place => ({ x, z, yaw: Math.atan2(tx - x, tz - z) });
const spotAt = (at: Place, lx: number, lz: number, tx = at.x, tz = at.z): Place => {
  const p = farmLocal(at, lx, lz);
  return toward(p.x, p.z, tx, tz);
};

/** Väen seisontapaikat. Isännällä ja emännällä on ketjuaskare, joka alkaa ensimmäisestä paikasta. */
export const FARM_MASTER_SPOTS = {
  fish: spotAt(FARM_FISH_TABLE, -0.3, 0.95),
  hang: spotAt(FARM_FISH_RACK, 0.2, 0.75),
  net: spotAt(FARM_NET, 0.5, 0.8),
  sauna: spotAt({ ...FARM_SAUNA }, -0.4, 3.3, 0, 2),
  pen: toward(-8.1, -1.4, -12, -1),
} as const;
export const FARM_MISTRESS_SPOTS = {
  pot: toward(3.4, -4.6, FARM_FIRE.x, FARM_FIRE.z),
  feed: toward(-8.3, 2.2, FARM_TROUGH.x, FARM_TROUGH.z),
  table: spotAt(FARM_TABLE, 0.3, 0.98),
  coop: spotAt(FARM_COOP, 0.6, 2.4),
  hides: spotAt(FARM_HIDES, 0.6, 1.1),
} as const;
export const FARM_CHILD_SPOTS = {
  shore: toward(-0.6, 10.2, 0, 20),
  hens: spotAt(FARM_COOP, -1.3, 2.6),
  pigs: toward(-8.2, 0.6, -12, 0.4),
  yard: toward(0.4, 1.6, 2, -4),
} as const;
export const FARM_TODDLER_SPOTS = {
  pigs: toward(-8.2, 3.7, -12, 3.4),
  hens: spotAt(FARM_COOP, 0.0, 3.1),
  table: spotAt(FARM_TABLE, -0.8, 1.1),
  fish: spotAt(FARM_FISH_TABLE, 0.7, -1.0),
} as const;
export const FARM_DOG_SPOTS: readonly Place[] = [
  { x: 2.6, z: 1.2, yaw: 2.4 }, { x: -1.0, z: 5.6, yaw: 0.6 }, { x: 6.9, z: -2.0, yaw: -2.4 }, { x: 8.6, z: 7.2, yaw: -1.2 },
];
export const FARM_HENS: readonly Place[] = [
  { x: 7.4, z: -0.2, yaw: 1.2 }, { x: 8.3, z: 1.0, yaw: 4.0 }, { x: 6.5, z: 0.7, yaw: 2.6 },
];

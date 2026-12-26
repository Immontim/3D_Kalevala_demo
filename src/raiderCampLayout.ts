// Vainolaisten pääleiri (kohtaus `raidercamp`, docs/FINAL_CAMP.md): epäsäännöllinen metsäaukio, jonka kodat ovat
// reunoilla ja keskusta avoin. Puhdas moduuli: ei Three.js:ää. Pohjoinen on -z, polku tulee etelästä.
import type { Place } from "./lakeFarmLayout";

interface P { x: number; z: number }

/** Kuljettava alue: kapea tulokuja, murroksen aukko (z = 9) ja sen takana noin 45 × 30 metrin leiri. */
export const CAMP_BOUNDS: readonly P[] = [
  { x: -1.5, z: 29 }, { x: 4.5, z: 29 }, { x: 7, z: 21 }, { x: 9, z: 9.8 }, { x: 15, z: 8.6 }, { x: 21, z: 5 },
  { x: 23.5, z: -3 }, { x: 21, z: -11 }, { x: 16, z: -17 }, { x: 8, z: -20.5 }, { x: -3, z: -21 }, { x: -12, z: -18.5 },
  { x: -19, z: -13 }, { x: -22.5, z: -5 }, { x: -20, z: 3.5 }, { x: -13.5, z: 8 }, { x: -7.5, z: 9.8 }, { x: -6, z: 20 },
];
export const CAMP_EXIT = { x: 1.5, z: 29, yaw: 0, width: 2.6 } as const;
/** Avoin taistelupaikka tulien välissä. */
export const CAMP_ARENA = { x: 0, z: -3, radius: 10 } as const;

/** Murroksen aukon keskikohta ja vahtien paikat sen edessä. */
export const CAMP_GATE = { x: 1.2, z: 9 } as const;
export const GUARD_SPOTS: readonly P[] = [{ x: 0.1, z: 7.4 }, { x: 2.7, z: 7.0 }];
export const BARRICADES: readonly (Place & { key: "murros_a" | "murros_b" })[] = [
  { key: "murros_a", x: -2.6, z: 9.1, yaw: 0.06 }, { key: "murros_b", x: -6.0, z: 9.7, yaw: -0.16 },
  { key: "murros_b", x: 5.0, z: 9.0, yaw: 3.06 }, { key: "murros_a", x: 8.4, z: 9.6, yaw: 0.2 },
];

export interface CampHouse extends Place {
  key: "jurtta_a" | "jurtta_b" | "jurtta_kouranen";
  /** Törmäyksen säde ja ulkoseinän etäisyys keskeltä (m). */
  r: number;
  /** Ketkä tulevat tästä kodasta: 0 ja 1 = kova pari, 2 ja 3 = viimeiset, "kouranen". */
  home: readonly (0 | 1 | 2 | 3 | "kouranen")[];
}
const face = (x: number, z: number, tx = 0, tz = -3) => Math.atan2(tx - x, tz - z);
/** Oviaukko on mallin +z-puolella ja katsoo aukion keskelle. */
export const CAMP_HOUSES: readonly CampHouse[] = [
  { key: "jurtta_a", x: -15.4, z: -5.4, yaw: face(-15.4, -5.4), r: 3.3, home: [0] },
  { key: "jurtta_a", x: 16.6, z: -4.4, yaw: face(16.6, -4.4), r: 3.3, home: [1] },
  { key: "jurtta_b", x: -12.6, z: 3.2, yaw: face(-12.6, 3.2), r: 2.8, home: [2] },
  { key: "jurtta_b", x: 13.8, z: 3.8, yaw: face(13.8, 3.8), r: 2.8, home: [3] },
  { key: "jurtta_kouranen", x: -6.8, z: -15.6, yaw: face(-6.8, -15.6), r: 2.2, home: ["kouranen"] },
];

/** Oven edusta, johon tulija astuu, ja aukion puoleinen piste, josta taistelu alkaa. */
export function houseDoor(house: CampHouse): { door: P; out: P } {
  const at = (d: number) => ({ x: house.x + Math.sin(house.yaw) * d, z: house.z + Math.cos(house.yaw) * d });
  return { door: at(house.r + 0.55), out: at(house.r + 2.6) };
}
export function houseOf(who: 0 | 1 | 2 | 3 | "kouranen"): CampHouse {
  const house = CAMP_HOUSES.find((h) => h.home.includes(who));
  if (!house) throw new Error(`Leirin kota puuttuu: ${who}`);
  return house;
}

/** Kolme tulta: päänuotio, keittotuli ja tietäjän tuli kodan edessä. */
export const CAMP_FIRES = [
  { id: "main", x: -0.6, z: -4.6, scale: 1.0, r: 0.95 },
  { id: "cook", x: 8.6, z: -9.4, scale: 0.62, r: 0.62 },
  { id: "sage", x: -8.8, z: -9.2, scale: 0.72, r: 0.7 },
] as const;
/** Onko piste kyllin kaukana tulista, ettei siinä pala. Törmäysympyrä on pienempi kuin kuuma alue. */
export const clearOfFires = (x: number, z: number, gap = 0.9) => CAMP_FIRES.every((f) => Math.hypot(x - f.x, z - f.z) > f.r + gap);
/** Hereillä olevan leirin väki odottaa päänuotiolla. */
export const AWAKE_SPOTS: readonly P[] = [{ x: 1.6, z: -2.6 }, { x: -2.9, z: -2.9 }];
export const KOURANEN_SPOT: P = { x: -5.4, z: -8.8 };

/** Katos seisoo perällä tulijan näkölinjalla; sisko on sidottuna sen paaluun. */
export const PRISON: Place = { x: 7.4, z: -16.4, yaw: face(7.4, -16.4, 1.2, 6) };

export interface CampProp extends Place { key: string; s?: number }
/** Ryöstösaalis: arkut, nyytit, säkit, turkikset ja pronssi. */
export const CAMP_PROPS: readonly CampProp[] = [
  { key: "arkku_a", x: 12.6, z: -13.2, yaw: 2.4 }, { key: "arkku_b", x: 13.9, z: -11.9, yaw: 2.1 },
  { key: "arkku_auki", x: 11.0, z: -14.6, yaw: 2.75 },
  { key: "saalis_pronssi", x: 10.9, z: -13.1, yaw: 0.5 }, { key: "saalis_sakit", x: 14.9, z: -10.2, yaw: 1.8 },
  { key: "saalis_nyytit", x: 3.9, z: -18.6, yaw: 0.4 },
  { key: "saalis_turkikset", x: -17.6, z: -10.4, yaw: 1.1 }, { key: "arkku_b", x: -17.8, z: 0.2, yaw: 1.4 },
  { key: "saalis_sakit", x: -16.8, z: 1.4, yaw: 2.6 }, { key: "arkku_a", x: 18.6, z: 0.6, yaw: -1.3 },
  { key: "asepuu", x: 8.9, z: 6.3, yaw: 2.9 }, { key: "asepuu", x: -7.4, z: 6.4, yaw: 0.35 },
  { key: "nokipaalu", x: -10.4, z: -13.6, yaw: 0.9 }, { key: "nokipaalu", x: -3.2, z: -17.6, yaw: 0.1 },
];
/** Uhrikivi tietäjän kodan ja tulen vieressä (metsän kivi). */
export const CAMP_STONE = { key: "rock_5", x: -12.0, z: -10.8, yaw: 0.7, s: 1.15 } as const;

/** Käsin sijoitetut puut: tulokujan laidat ja kotien takusta. */
export const CAMP_TREES = [
  { key: "spruce_a", x: -8.2, z: 13.5, s: 1.2, yaw: 0.4 }, { key: "pine_b", x: -7.9, z: 18.6, s: 1.25, yaw: 2.2 },
  { key: "spruce_b", x: 10.6, z: 13.0, s: 1.15, yaw: 1.7 }, { key: "pine_a", x: 9.2, z: 19.4, s: 1.2, yaw: 5.1 },
  { key: "spruce_a", x: -21.0, z: -10.6, s: 1.3, yaw: 3.3 }, { key: "pine_c", x: 22.6, z: -9.6, s: 1.3, yaw: 0.9 },
  { key: "spruce_b", x: 2.0, z: -22.6, s: 1.25, yaw: 4.4 }, { key: "birch_a", x: -14.8, z: -18.4, s: 1.1, yaw: 2.9 },
] as const;

// Muorin asumus metsäaukiolla (kohtaus `muori`). Puhdas moduuli: ei Three.js:ää. Pohjoinen on -z. Polku tulee
// pohjoisesta, joten tulija näkee asumuksen etusivun, tulen ja muorin, ja valo tulee tulijan takaa.
import type { Place } from "./lakeFarmLayout";

export const MUORI_AREA = { x: 0, z: -0.5, radius: 11.5 } as const;
export const MUORI_EXIT = { x: 0.6, z: MUORI_AREA.z - 11.4 } as const;

/** Turvekota aukion eteläreunalla, eteinen polulle päin (mitat: assets-src/blender/kotiranta.py). */
export const MUORI_HOUSE = { x: -2.6, z: 7.6, yaw: Math.PI - 0.22, hx: 2.75, front: 2.5, back: 2.6 };
/** Eteisen oma este: kapeampi kuin kota, joten sen viereen pääsee. */
export const MUORI_PORCH = { ...MUORI_HOUSE, hx: 1.15, front: 3.5, back: 0 };
/** Keittotuli ja istuinhirsi asumuksen edessä idän puolella. */
export const MUORI_FIRE = { x: 3.4, z: 0.4 };
export const MUORI_SEAT: Place = { x: 5.0, z: 1.3, yaw: Math.PI / 2 - 0.5 };
/** Matala pöytä, jolla muori lajittelee rohtoja, ja kuivausteline sen takana. */
export const MUORI_TABLE: Place = { x: -5.6, z: -1.2, yaw: Math.PI / 2 + 0.25 };
export const MUORI_RACK: Place = { x: 6.6, z: 5.0, yaw: -0.55 };

/**
 * Häviöstä toipuva sankari on noussut vuoteesta oven eteen. Muori seisoo hänestä tulen puolella, joten kamera
 * jää sankarin taakse avoimelle pihalle eikä eteisen sisään.
 */
export const MUORI_BED_DOOR = { x: MUORI_HOUSE.x + Math.sin(MUORI_HOUSE.yaw) * 5.6, z: MUORI_HOUSE.z + Math.cos(MUORI_HOUSE.yaw) * 5.6 };
/** Muori odottaa heräävää, ja Taaton neula on kodan takana. */
export const MUORI_WAKE_SPOTS: Record<"door" | "dig", Place> = {
  door: { x: MUORI_BED_DOOR.x - Math.cos(MUORI_HOUSE.yaw) * 1.9, z: MUORI_BED_DOOR.z + Math.sin(MUORI_HOUSE.yaw) * 1.9, yaw: MUORI_HOUSE.yaw + Math.PI / 2 },
  dig: { x: 1.6, z: 7.6, yaw: 0.4 },
};

/** Loppukohtaus: sankari ja sisko ovat tulleet polulta tulen ääreen, muori hämmentää pataa. Sisko jää pihaan myös myöhemmin. */
export const MUORI_HOMECOMING: { hero: { x: number; z: number }; sister: Place } = {
  hero: { x: 1.1, z: -2.0 }, sister: { x: 3.5, z: -1.7, yaw: -0.45 },
};

/** Muorin puuhapaikat: hän hämmentää pataa, lajittelee rohtoja ja kohentaa kuivuvia nippuja. */
export const MUORI_SPOTS: Record<"pot" | "table" | "rack", Place> = {
  pot: { x: MUORI_FIRE.x - 0.95, z: MUORI_FIRE.z + 0.35, yaw: Math.atan2(0.95, -0.35) },
  table: { x: MUORI_TABLE.x + 0.85, z: MUORI_TABLE.z + 0.1, yaw: -Math.PI / 2 },
  rack: { x: 5.9, z: 4.0, yaw: Math.atan2(0.7, 1) },
};

/** Käsin sijoitetut puut aukion laidalla ja asumuksen takana. */
export const MUORI_TREES = [
  { key: "spruce_a", x: -8.6, z: 8.2, s: 1.2, yaw: 0.8 },
  { key: "pine_a", x: 3.0, z: 11.0, s: 1.25, yaw: 2.6 },
  { key: "spruce_b", x: 9.4, z: 6.4, s: 1.15, yaw: 4.1 },
  { key: "birch_a", x: -9.6, z: 1.8, s: 1.1, yaw: 1.7 },
  { key: "birch_b", x: 9.8, z: -3.4, s: 1.05, yaw: 5.2 },
] as const;

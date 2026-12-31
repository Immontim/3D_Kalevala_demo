// Muorin yrttisuo (kohtaus `herbbog`): avoin suo metsän keskellä, yksi polku pohjoisesta, suonsilmät esteinä.
// Puhdas moduuli: ei Three.js:ää. Pohjoinen on -z.
import { noise2 } from "./noise";

export const HERB_AREA = { x: 0, z: 0, rx: 27, rz: 25 } as const;
export const HERB_EXIT = { x: 2, z: -25 } as const;

/** Kuljettavan alueen reuna kulmassa `a` (0 = +z, π/2 = +x); `out` siirtää reunaa ulospäin (m). */
export function herbRim(a: number, out = 0): { x: number; z: number } {
  const k = 1 + (noise2(Math.sin(a) * 2.2 + 7, Math.cos(a) * 2.2 + 3) - 0.5) * 0.14;
  return { x: Math.sin(a) * (HERB_AREA.rx * k + out), z: Math.cos(a) * (HERB_AREA.rz * k + out) };
}

/** Suo 0..1: märkä keskus, jonka ympärillä on muutama metri kuivaa metsänreunaa. Polku tulee kuivaa maata suon laitaan. */
export function herbBogMix(x: number, z: number): number {
  const k = Math.hypot(x / 26, (z - 3) / 22) + (noise2(x * 0.07 + 2, z * 0.07 + 5) - 0.5) * 0.2;
  const t = Math.min(1, Math.max(0, (k - 0.72) / 0.28));
  return (1 - t * t * (3 - 2 * t)) * (1 - herbHummock(x, z));
}

/** Kuiva mätäs kyyn alla 0..1: vaaleaa maata ja kohouma, jotta tumma käärme erottuu kanervikosta. */
export function herbHummock(x: number, z: number): number {
  const d = Math.hypot(x - VIPER_DEN.x, z - VIPER_DEN.z) + (noise2(x * 0.9, z * 0.9) - 0.5) * 0.7;
  const t = Math.min(1, Math.max(0, (d - 1.5) / 1.5));
  return 1 - t * t * (3 - 2 * t);
}

/** Suonsilmät: tummaa vettä, jonka keskelle ei voi kävellä. Väleistä mahtuu kulkemaan joka suuntaan. */
export const HERB_POOLS: readonly { x: number; z: number; r: number }[] = [
  { x: -7, z: -6.5, r: 2.6 }, { x: 6.5, z: -8.5, r: 1.9 }, { x: 12.5, z: -1, r: 3.0 }, { x: -15.5, z: 1.5, r: 2.7 },
  { x: 2, z: 2, r: 2.4 }, { x: -5.5, z: 9.5, r: 3.1 }, { x: 9, z: 9.5, r: 2.8 }, { x: -15.5, z: 12, r: 1.8 },
  { x: 18.5, z: 7.5, r: 1.7 }, { x: 1.5, z: 17.5, r: 2.3 },
];

/** Suopursu kasvaa perimmäisen suonsilmän partaalla; kyy makaa kuivalla mättäällä kiven kupeessa. */
export const DREAM_MUSHROOMS = { x: 4.65, z: 14.45 } as const;
export const HERB_PLANT = { x: 1.0, z: 14.8 } as const;
export const VIPER_DEN = { x: -10.6, z: 5.4 } as const;
export const VIPER_STONE = { x: -11.8, z: 6.1 } as const;

/** Kitukasvuisia mäntyjä suolla ja kivi, jonka vierellä kyy lämmittelee. */
export const HERB_PROPS = [
  { key: "rock_3", x: VIPER_STONE.x, z: VIPER_STONE.z, s: 0.62, yaw: 0.7, clear: 1.2 },
  { key: "pine_b", x: -3.0, z: -1.6, s: 0.5, yaw: 0.3, clear: 1.0 },
  { key: "pine_b", x: 7.4, z: -4.0, s: 0.42, yaw: 2.3, clear: 1.0 },
  { key: "pine_b", x: -12.4, z: -4.6, s: 0.55, yaw: 4.0, clear: 1.0 },
  { key: "pine_b", x: 6.4, z: 5.6, s: 0.46, yaw: 1.2, clear: 1.0 },
  { key: "pine_b", x: -10.8, z: 13.6, s: 0.5, yaw: 5.1, clear: 1.0 },
  { key: "pine_b", x: 5.4, z: 15.6, s: 0.44, yaw: 0.8, clear: 1.0 },
  { key: "pine_b", x: 14.8, z: 4.4, s: 0.52, yaw: 3.4, clear: 1.0 },
  { key: "pine_b", x: -1.4, z: 6.0, s: 0.38, yaw: 2.9, clear: 0.9 },
  { key: "pine_b", x: 14.2, z: 13.2, s: 0.5, yaw: 1.9, clear: 1.0 },
] as const;

/** Tulopolku metsästä suon laitaan, jossa se hajoaa mättäikköön. */
export const HERB_TRAIL = [
  { x: 9, z: -76 }, { x: 5, z: -58 }, { x: 6.5, z: -44 }, { x: 3, z: -33 }, { x: HERB_EXIT.x, z: HERB_EXIT.z },
  { x: 1.2, z: -19 }, { x: 0.4, z: -13.5 },
] as const;

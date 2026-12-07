import { eskerHeight, ridgeX } from "./esker";
import { noise2 } from "./noise";
import { AMBUSH_RZ } from "./sceneLayout";

export const AMBUSH_ESKER_RELIEF = 0.64;

/** Loiva laki kaartuu väijytyksen molempien polunsuiden (x = 0) läpi. */
function ambushEskerTrailX(z: number): number {
  return 0.95 * Math.sin(z * Math.PI / AMBUSH_RZ);
}

/** Muunna väijytyspiste hirviapajan harjuprofiilin koordinaatteihin. */
export function ambushEskerSourceX(x: number, z: number): number {
  return x + ridgeX(z) - ambushEskerTrailX(z);
}

export const AMBUSH_ESKER_PATH = Array.from({ length: 41 }, (_, i) => {
  const z = (20 - i) * AMBUSH_RZ / 4;
  return { x: ambushEskerTrailX(z), z };
});

export function ambushEskerHeight(x: number, z: number): number {
  return eskerHeight(ambushEskerSourceX(x, z), z) * AMBUSH_ESKER_RELIEF;
}

/** Metsälinjan länsipuolella matala, repalereunainen suoniitty, jonka keskusta on puuton. */
export function ambushBogMix(x: number, z: number): number {
  const edge = Math.hypot((x + 25) / 24, z / 48) + (noise2(x * 0.06 + 2, z * 0.06) - 0.5) * 0.16;
  const t = Math.min(1, Math.max(0, (edge - 0.68) / 0.29));
  return 1 - t * t * (3 - 2 * t);
}

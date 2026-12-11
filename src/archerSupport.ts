import type { Vec2 } from "./sceneLayout";

export const ARCHER_SUPPORT = { shots: 3, maxWait: 10, chargeDistance: 5.2, laneMargin: 0.38 };

export function holdsForArcher(shots: number, time: number, until: number, distance: number): boolean {
  return shots < ARCHER_SUPPORT.shots && time < until && distance > ARCHER_SUPPORT.chargeDistance;
}

/** Sivuttaispuskuri huomioi askelen ja käsien liikkeen, joita hetkellinen osuma-alue ei kata. */
export function inArrowCorridor(from: Vec2, to: Vec2, ally: Vec2, radius: number): boolean {
  const x = to.x - from.x, z = to.z - from.z;
  const lengthSq = x * x + z * z;
  if (lengthSq < 1e-8) return false;
  const px = ally.x - from.x, pz = ally.z - from.z;
  const along = Math.max(0, Math.min(1, (px * x + pz * z) / lengthSq));
  const reach = radius + ARCHER_SUPPORT.laneMargin;
  return (px - x * along) ** 2 + (pz - z * along) ** 2 < reach * reach;
}

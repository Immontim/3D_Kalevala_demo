// Janan osuus t säilyy, kun jana viedään osuma-alueen koordinaatteihin.
// Näin maaston, kilven ja eri vartalonosien ensimmäisiä osumia voi verrata.
import { Matrix4, Vector3 } from "three";
import { segmentSphere } from "./hunt/archery";

const origin = new Vector3();
const start = new Vector3();
const end = new Vector3();

/** Osuma-alueen ellipsoidi on yksikköpallo worldToUnit-muunnoksen jälkeen. */
export function segmentEllipsoid(from: Vector3, to: Vector3, worldToUnit: Matrix4): number | null {
  return segmentSphere(start.copy(from).applyMatrix4(worldToUnit), end.copy(to).applyMatrix4(worldToUnit), origin, 1);
}

/**
 * Kilven kulumisvaiheiden lohkeamat (vaihe 0–4, ks. `shieldWearStage`). Kukin lohkeama kiilautuu
 * reunasta kohti keskustaa kulmaan `angle`; leveys kasvaa säteestä `rMin` reunaan `width`iin.
 * Myöhemmän vaiheen sama lohkeama on aina aiemman ylijoukko. Kilven shader leikkaa samat kohdat.
 */
export const SHIELD_HOLES: readonly { stage: number; angle: number; rMin: number; width: number }[] = [
  { stage: 2, angle: -0.6, rMin: 0.74, width: 0.13 },
  { stage: 3, angle: -0.6, rMin: 0.55, width: 0.2 },
  { stage: 3, angle: 2.2, rMin: 0.25, width: 0.34 },
  { stage: 4, angle: 2.2, rMin: 0.12, width: 0.42 },
  { stage: 4, angle: 0.95, rMin: 0.6, width: 0.17 },
  { stage: 4, angle: -2.35, rMin: 0.78, width: 0.12 },
];

/** Reunan aaltoilu, ettei lohkeaman reuna ole suora viiva (sama kuin shaderissa). */
export function shieldNotchAngle(u: number, v: number): number {
  const a = Math.atan2(v, u) + 0.07 * Math.sin(Math.hypot(u, v) * 21);
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Onko kilven pinnassa tässä kulumisvaiheessa reikä kohdassa (u, v) (yksikkösäde)? */
export function shieldNotchAt(u: number, v: number, stage: number): boolean {
  const r = Math.hypot(u, v);
  const a = shieldNotchAngle(u, v);
  const angleDiff = (b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  return SHIELD_HOLES.some((hole) => stage >= hole.stage && r > hole.rMin
    && angleDiff(hole.angle) < hole.width * smoothstep(hole.rMin, 1, r));
}

function smoothstep(a: number, b: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

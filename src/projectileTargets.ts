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

/** Sama lovi kuin kilven materiaalissa. Shader leikkaa näistä kohdista kappaleen irti. */
export function shieldNotchAt(u: number, v: number): boolean {
  const r = Math.hypot(u, v);
  const a = Math.atan2(v, u) + 0.07 * Math.sin(r * 21);
  const angleDiff = (b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  return (r > 0.25 && angleDiff(2.2) < 0.34 * smoothstep(0.25, 1, r))
    || (r > 0.55 && angleDiff(-0.6) < 0.2 * smoothstep(0.55, 1, r));
}

function smoothstep(a: number, b: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

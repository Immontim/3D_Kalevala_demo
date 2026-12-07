import { MathUtils } from "three";
import { noise2 } from "./noise";
import type { Vec2 } from "./sceneLayout";

// Apajien polunsuut ovat enintään 101 m:n päässä akseleilla. Maskin reunalle jää tyhjää.
export const HUNT_PATH_MASK_SIZE = 1024;
export const HUNT_PATH_MASK_SPAN = 208;

/** Tallatun maan paino noin 20 cm:n välein. Käy läpi vain polun palojen lähialueet. */
export function rasterizeHuntPaths(paths: readonly (readonly Vec2[])[]): Uint8Array<ArrayBuffer> {
  const size = HUNT_PATH_MASK_SIZE;
  const span = HUNT_PATH_MASK_SPAN;
  const step = span / size;
  const pixels = new Uint8Array(size * size);
  // Häivytys loppuu 1,15 metriin, mutta reunakohina voi siirtää pintaa 0,25 m.
  const pad = 1.4;
  const texel = (metres: number) => MathUtils.clamp(Math.floor((metres + span / 2) / step), 0, size - 1);
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const lengthSq = dx * dx + dz * dz || 1;
      const minX = texel(Math.min(a.x, b.x) - pad), maxX = texel(Math.max(a.x, b.x) + pad);
      const minZ = texel(Math.min(a.z, b.z) - pad), maxZ = texel(Math.max(a.z, b.z) + pad);
      for (let row = minZ; row <= maxZ; row++) {
        const z = (row + 0.5) * step - span / 2;
        for (let col = minX; col <= maxX; col++) {
          const x = (col + 0.5) * step - span / 2;
          const t = MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / lengthSq, 0, 1);
          const distance = Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz));
          if (distance >= pad) continue;
          const variation = noise2(x * 0.8, z * 0.8);
          const edge = distance + (variation - 0.5) * 0.5;
          const strength = (1 - MathUtils.smoothstep(edge, 0.35, 1.15)) * (0.76 + 0.16 * variation);
          const index = row * size + col;
          pixels[index] = Math.max(pixels[index], Math.round(strength * 255));
        }
      }
    }
  }
  return pixels;
}

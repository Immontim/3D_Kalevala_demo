import { MathUtils } from "three";
import { noise2 } from "./noise";
import type { Vec2 } from "./sceneLayout";

// Maski kattaa myös apajojen kulkurajan taakse jatkuvat polut.
export const TRAIL_MASK_SIZE = 1024;
export const TRAIL_MASK_SPAN = 256;

/** Tallatun maan paino noin 25 cm:n välein. Käy läpi vain polun palojen lähialueet. */
export function rasterizeTrails(paths: readonly (readonly Vec2[])[]): Uint8Array<ArrayBuffer> {
  const size = TRAIL_MASK_SIZE;
  const span = TRAIL_MASK_SPAN;
  const step = span / size;
  const pixels = new Uint8Array(size * size);
  // Leveimmän uran reunaan mahtuu myös reunakohinan suurin siirtymä.
  const pad = 1.55;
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
          const patches = noise2(x * 0.33 + 7, z * 0.33);
          const flecks = noise2(x * 1.55, z * 1.55 + 13);
          const edge = distance + (flecks - 0.5) * 0.45;
          const width = 0.68 + 0.62 * patches;
          const wear = 0.46 + 0.38 * MathUtils.smoothstep(patches, 0.22, 0.78) + 0.10 * (flecks - 0.5);
          const strength = (1 - MathUtils.smoothstep(edge, 0.22, width)) * wear;
          const index = row * size + col;
          pixels[index] = Math.max(pixels[index], Math.round(strength * 255));
        }
      }
    }
  }
  return pixels;
}

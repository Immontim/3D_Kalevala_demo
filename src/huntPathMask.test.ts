import { describe, expect, it } from "vitest";
import { HUNT_PATH_MASK_SIZE, HUNT_PATH_MASK_SPAN, rasterizeHuntPaths } from "./huntPathMask";

describe("apajapolun pintamaski", () => {
  it("pitää vinon ja kääntyvän polun keskikohdan näkyvissä ja häivyttää pientareet", () => {
    const path = [{ x: 14, z: -101 }, { x: 8, z: -60 }, { x: -18, z: -34 }];
    const pixels = rasterizeHuntPaths([path]);
    const step = HUNT_PATH_MASK_SPAN / HUNT_PATH_MASK_SIZE;
    const index = (metres: number) => Math.floor((metres + HUNT_PATH_MASK_SPAN / 2) / step);
    const at = (x: number, z: number) => pixels[index(z) * HUNT_PATH_MASK_SIZE + index(x)];

    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      for (let t = 0; t <= 1; t += 0.01) {
        expect(at(a.x + t * dx, a.z + t * dz)).toBeGreaterThan(190);
      }
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
      const side = at(x - 0.75 * dz / length, z + 0.75 * dx / length);
      expect(side).toBeGreaterThan(0);
      expect(side).toBeLessThan(at(x, z));
      expect(at(x - 1.6 * dz / length, z + 1.6 * dx / length)).toBe(0);
    }
    expect(at(0, -103.8)).toBe(0);
  });
});

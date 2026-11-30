import { describe, expect, it } from "vitest";
import { NavGrid, pathLength } from "./navGrid";

// Testipiha: 20 × 20 m, keskellä 6 × 2 m:n seinä (x −3..3, z −1..1) ja kehäaita 9 m:n säteellä.
const wall = (x: number, z: number, pad = 0.3) => Math.abs(x) < 3 + pad && Math.abs(z) < 1 + pad;
const free = (x: number, z: number) => Math.hypot(x, z) < 9 && !wall(x, z);
const grid = new NavGrid({ minX: -10, maxX: 10, minZ: -10, maxZ: 10, cell: 0.8, free });

function walkable(from: { x: number; z: number }, path: { x: number; z: number }[]) {
  let at = from;
  for (const p of path) {
    for (let k = 0.02; k < 1; k += 0.02) {
      const x = at.x + (p.x - at.x) * k, z = at.z + (p.z - at.z) * k;
      if (!free(x, z)) return false;
    }
    at = p;
  }
  return true;
}

describe("kyläläisten reitinhaku", () => {
  it("kulkee suoraan, kun näköyhteys on vapaa", () => {
    expect(grid.path({ x: -6, z: 4 }, { x: 5, z: 5 })).toEqual([{ x: 5, z: 5 }]);
  });

  it("kiertää seinän eikä leikkaa sen läpi", () => {
    const from = { x: 0, z: -4 }, to = { x: 0.5, z: 4 };
    const path = grid.path(from, to)!;
    expect(path).not.toBeNull();
    expect(path.length).toBeGreaterThan(1);
    expect(path[path.length - 1]).toEqual(to);
    expect(walkable(from, path)).toBe(true);
    // Oiottu reitti ei porrasta: korkeintaan noin 15 % optimia (10,75 m) pidempi.
    expect(pathLength(from, path)).toBeLessThan(12.5);
  });

  it("palauttaa null, kun kohde on suljettu alue", () => {
    const boxed = new NavGrid({
      minX: -5, maxX: 5, minZ: -5, maxZ: 5, cell: 0.5,
      free: (x, z) => !(Math.abs(Math.hypot(x - 2, z) - 1.2) < 0.3),
    });
    expect(boxed.path({ x: -3, z: 0 }, { x: 2, z: 0 })).toBeNull();
  });
});

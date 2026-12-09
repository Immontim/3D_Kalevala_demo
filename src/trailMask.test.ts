import { describe, expect, it } from "vitest";
import { SCENE_IDS } from "./app/route";
import { sceneLayout } from "./sceneLayout";
import { sceneTrails } from "./sceneTrails";
import { TRAIL_MASK_SIZE, TRAIL_MASK_SPAN, rasterizeTrails } from "./trailMask";

function sampleMask(pixels: Uint8Array) {
  const step = TRAIL_MASK_SPAN / TRAIL_MASK_SIZE;
  const index = (metres: number) => Math.floor((metres + TRAIL_MASK_SPAN / 2) / step);
  return (x: number, z: number) => pixels[index(z) * TRAIL_MASK_SIZE + index(x)];
}

describe("polun pintamaski", () => {
  it("pitää vinon ja kääntyvän polun keskikohdan näkyvissä ja häivyttää pientareet", () => {
    const path = [{ x: 14, z: -101 }, { x: 8, z: -60 }, { x: -18, z: -34 }];
    const at = sampleMask(rasterizeTrails([path]));
    const samples: number[] = [];

    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      for (let t = 0; t <= 1; t += 0.01) {
        const wear = at(a.x + t * dx, a.z + t * dz);
        expect(wear).toBeGreaterThan(100);
        samples.push(wear);
      }
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
      const side = at(x - 0.55 * dz / length, z + 0.55 * dx / length);
      expect(side).toBeGreaterThan(0);
      expect(side).toBeLessThan(at(x, z));
      expect(at(x - 1.8 * dz / length, z + 1.8 * dx / length)).toBe(0);
    }
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(65);
  });

  it.each([...SCENE_IDS.map((scene) => ({ scene, esker: false })), { scene: "ambush" as const, esker: true }])(
    "jatkaa näkyvää uraa jokaisen polunsuun yli ($scene, harjuväijytys $esker)",
    ({ scene, esker }) => {
      const at = sampleMask(rasterizeTrails(sceneTrails(scene, esker)));
      for (const exit of sceneLayout(scene).exits) {
        const dx = Math.sin(exit.yaw), dz = Math.cos(exit.yaw);
        for (let forward = -3; forward <= 18; forward += 0.5) {
          const x = exit.x + dx * forward, z = exit.z + dz * forward;
          // Raja ylitetään käytävän sisällä. Metsän puolella polku saa kaartaa.
          const halfWidth = forward <= 3 ? exit.width / 2 : 5;
          let wear = 0;
          for (let side = -halfWidth; side <= halfWidth; side += 0.25) {
            wear = Math.max(wear, at(x + dz * side, z - dx * side));
          }
          expect(wear, `${exit.id} ${forward} m`).toBeGreaterThan(95);
        }
      }
    },
  );
});

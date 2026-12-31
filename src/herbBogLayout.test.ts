import { describe, expect, it } from "vitest";
import { DREAM_MUSHROOMS, HERB_AREA, HERB_PLANT, HERB_POOLS, HERB_PROPS, VIPER_DEN, herbBogMix } from "./herbBogLayout";
import { entrySpawn, sceneLayout, walkableDepth } from "./sceneLayout";

const layout = sceneLayout("herbbog");
const free = (x: number, z: number) => walkableDepth(layout, x, z) > 0.45
  && HERB_POOLS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r * 0.82 + 0.45)
  && HERB_PROPS.every((p) => Math.hypot(x - p.x, z - p.z) > 0.9);

/** Leveyshaku puolen metrin ruudukolla polunsuulta. */
function reached(): Set<string> {
  const start = entrySpawn(layout), key = (i: number, j: number) => `${i},${j}`;
  const queue = [[Math.round(start.x * 2), Math.round(start.z * 2)]], seen = new Set([key(queue[0][0], queue[0][1])]);
  for (const [i, j] of queue) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const k = key(i + di, j + dj);
    if (seen.has(k) || !free((i + di) / 2, (j + dj) / 2)) continue;
    seen.add(k);
    queue.push([i + di, j + dj]);
  }
  return seen;
}

describe("yrttisuo", () => {
  it("koko suon voi kiertää, ja kaikki rohdot ovat ulottuvilla", () => {
    const seen = reached();
    let open = 0, found = 0;
    for (let i = -HERB_AREA.rx * 2; i <= HERB_AREA.rx * 2; i++) for (let j = -HERB_AREA.rz * 2; j <= HERB_AREA.rz * 2; j++) {
      if (!free(i / 2, j / 2)) continue;
      open++;
      if (seen.has(`${i},${j}`)) found++;
    }
    expect(open / 4).toBeGreaterThan(1200);                       // neliömetriä
    expect(found / open).toBeGreaterThan(0.99);
    for (const spot of [HERB_PLANT, VIPER_DEN, DREAM_MUSHROOMS]) {
      expect(seen.has(`${Math.round(spot.x * 2)},${Math.round(spot.z * 2)}`)).toBe(true);
    }
    expect(herbBogMix(HERB_PLANT.x, HERB_PLANT.z)).toBeGreaterThan(0.6);
    // Kyy makaa kuivalla mättäällä suon keskellä.
    expect(herbBogMix(VIPER_DEN.x, VIPER_DEN.z)).toBeLessThan(0.1);
    expect(herbBogMix(VIPER_DEN.x + 4, VIPER_DEN.z)).toBeGreaterThan(0.6);
  });

  it("suolle tulee yksi polku, kuivaa maata pitkin", () => {
    expect(layout.exits).toHaveLength(1);
    const start = entrySpawn(layout);
    expect(herbBogMix(start.x, start.z)).toBeLessThan(0.1);
  });
});

import { describe, expect, it } from "vitest";
import { AMBUSH_ESKER_PATH, ambushBogMix, ambushEskerHeight } from "./ambushLandscape";
import { sceneLayout, walkableDepth } from "./sceneLayout";

describe("väijytyspolkujen maasto", () => {
  it("vie harjun laen polun kuljettavan alueen ja kummankin polunsuun läpi", () => {
    const layout = sceneLayout("ambush");
    for (const exit of layout.exits) {
      const onTrail = AMBUSH_ESKER_PATH.find((point) => point.z === exit.z)!;
      expect(onTrail.x).toBeCloseTo(exit.x);
    }
    const inArena = AMBUSH_ESKER_PATH.filter(({ z }) => Math.abs(z) < layout.exits[0].z);
    for (const { x, z } of inArena) {
      expect(walkableDepth(layout, x, z)).toBeGreaterThan(1.4);
      const crest = ambushEskerHeight(x, z);
      expect(crest - ambushEskerHeight(x - 9, z)).toBeGreaterThan(0.9);
      expect(crest - ambushEskerHeight(x + 9, z)).toBeGreaterThan(0.9);
    }
  });

  it("pitää polun ja sen itäpuolen kuivana, kun länsipuolella alkaa suo", () => {
    const layout = sceneLayout("ambush");
    for (const { x, z } of layout.exits) expect(ambushBogMix(x, z)).toBe(0);
    for (const z of [-12, 0, 12]) {
      expect(ambushBogMix(1.4, z)).toBe(0);
      expect(ambushBogMix(8, z)).toBe(0);
      expect(ambushBogMix(-8, z)).toBeGreaterThan(0.8);
    }
  });
});

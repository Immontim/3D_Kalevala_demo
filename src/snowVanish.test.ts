import { describe, expect, it } from "vitest";
import { SNOW_VANISH, SNOW_VANISH_SECONDS, snowBirth, snowCut } from "./snowVanish";

describe("hajoaminen lumeksi", () => {
  it("raja kulkee päälaelta helman alle", () => {
    expect(snowCut(0, 2, 0)).toBeGreaterThan(2);
    expect(snowCut(SNOW_VANISH.frost, 2, 0)).toBeGreaterThanOrEqual(2 + SNOW_VANISH.ragged);
    expect(snowCut(SNOW_VANISH.frost + SNOW_VANISH.dissolve, 2, 0)).toBeLessThan(0);
  });
  it("hiutale irtoaa juuri, kun raja ohittaa sen, ja ylin irtoaa ensin", () => {
    for (const y of [0, 0.7, 1.4, 2]) expect(snowCut(snowBirth(y, 0.1, 2, 0), 2, 0)).toBeCloseTo(y + 0.1);
    expect(snowBirth(2, 0, 2, 0)).toBeLessThan(snowBirth(0, 0, 2, 0));
    expect(snowBirth(0, 0, 2, 0) + SNOW_VANISH.flakeLife).toBeLessThanOrEqual(SNOW_VANISH_SECONDS);
  });
});

import { describe, expect, it } from "vitest";
import { clampMapOrigin, mapReturnOrigin } from "./mapPan";

describe("kartan ikkunan raahaus", () => {
  it("rajaa ikkunan kaikkiin kartan reunoihin aliruudun tarkkuudella", () => {
    const limit = { x: 624, y: 816 };
    expect(clampMapOrigin({ x: -40, y: 850 }, limit)).toEqual({ x: 0, y: 816 });
    expect(clampMapOrigin({ x: 710, y: 113.5 }, limit)).toEqual({ x: 624, y: 113.5 });
  });

  it("palaa koko matkan liukuen ja hidastaa molemmissa päissä", () => {
    const from = { x: 200, y: 500 };
    const to = { x: 100, y: 700 };
    expect(mapReturnOrigin(from, to, 0)).toEqual(from);
    expect(mapReturnOrigin(from, to, 0.1).x).toBeGreaterThan(190);
    expect(mapReturnOrigin(from, to, 0.5)).toEqual({ x: 150, y: 600 });
    expect(mapReturnOrigin(from, to, 0.9).x).toBeLessThan(110);
    expect(mapReturnOrigin(from, to, 1)).toEqual(to);
  });
});

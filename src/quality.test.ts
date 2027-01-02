import { describe, expect, it, vi } from "vitest";
import { createQualitySettings, keepsGrass, QUALITY, thinned } from "./quality";

const memory = (initial: string | null = null) => {
  let value = initial;
  return { getItem: () => value, setItem: (_: string, next: string) => { value = next; } };
};

describe("grafiikan laatu", () => {
  it("on oletuksena korkea ja säilyy sivunlatauksen yli", () => {
    const storage = memory();
    const first = createQualitySettings(storage);
    expect(first.level()).toBe("high");
    first.set("low");
    expect(createQualitySettings(storage).values()).toEqual(QUALITY.low);
  });

  it("ohittaa viallisen tallennuksen ja toimii estetyllä muistilla", () => {
    expect(createQualitySettings(memory("ultra")).level()).toBe("high");
    const fail = () => { throw new Error("estetty"); };
    const blocked = createQualitySettings({ getItem: fail, setItem: fail });
    const heard = vi.fn();
    blocked.subscribe(heard);
    blocked.set("medium");
    expect(blocked.level()).toBe("medium");
    expect(heard).toHaveBeenCalledWith(QUALITY.medium);
  });

  it("harventaa heinän tasaisesti eikä koske varpuihin", () => {
    for (const from of [0, 500, 3000]) {
      const kept = Array.from({ length: 500 }, (_, i) => keepsGrass(from + i, 0.3)).filter(Boolean).length;
      expect(kept / 500).toBeCloseTo(0.3, 1);
    }
    expect(Array.from({ length: 200 }, (_, i) => keepsGrass(i, 1)).every(Boolean)).toBe(true);
    expect(thinned("grass_a")).toBe(true);
    expect(thinned("lingon_patch")).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import { bindMapPan, clampMapOrigin, mapReturnOrigin } from "./mapPan";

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

  it("odottaa viimeisimmän tehtäväkohdistuksen jälkeen kolme sekuntia ja liukuu sankarin luo", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const requestFrame = (draw: FrameRequestCallback) => setTimeout(() => draw(performance.now()), 16);
    vi.stubGlobal("window", Object.assign(new EventTarget(), {
      setTimeout, clearTimeout, matchMedia: () => ({ matches: false }),
    }));
    vi.stubGlobal("requestAnimationFrame", requestFrame);
    vi.stubGlobal("cancelAnimationFrame", clearTimeout);
    try {
      const render = vi.fn();
      const canvas = new EventTarget() as HTMLCanvasElement;
      const pan = bindMapPan(canvas, () => ({ x: 0, y: 0 }), () => ({ x: 624, y: 816 }), render);
      pan.focus({ x: 100, y: 0 }, 3000);
      vi.advanceTimersByTime(2000);
      pan.focus({ x: 300, y: 0 }, 3000);
      vi.advanceTimersByTime(2999);
      expect(render).not.toHaveBeenCalled();
      expect(pan.origin()).toEqual({ x: 300, y: 0 });
      vi.advanceTimersByTime(331);
      expect(pan.origin().x).toBeGreaterThan(140);
      expect(pan.origin().x).toBeLessThan(160);
      vi.advanceTimersByTime(350);
      expect(pan.origin()).toEqual({ x: 0, y: 0 });
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

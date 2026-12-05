import { describe, expect, it } from "vitest";
import { MAP_REVIEW_STORE, loadMapReviews, mapReviewFor, recordMapReview, serializeMapReviews } from "./review";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe("karttojen katselmointi", () => {
  it("tallentaa yhden viimeisen äänen karttatunnuksen ja siemenen parille", () => {
    const storage = memoryStorage();
    expect(recordMapReview("generated-30-v1", 42, "keep", storage, "2026-12-04T10:00:00.000Z")).toBe(true);
    expect(recordMapReview("generated-30-v1", 42, "reject", storage, "2026-12-04T11:00:00.000Z")).toBe(true);
    expect(loadMapReviews(storage)).toEqual([{
      mapId: "generated-30-v1", seed: 42, verdict: "reject", reviewedAt: "2026-12-04T11:00:00.000Z",
    }]);
    expect(mapReviewFor("generated-30-v1", 42, storage)?.verdict).toBe("reject");
  });

  it("pudottaa vioittuneet rivit ja tuottaa kopioitavan JSONin", () => {
    const storage = memoryStorage({
      [MAP_REVIEW_STORE]: JSON.stringify([{ mapId: "ok", seed: 7, verdict: "keep", reviewedAt: "2026-12-04T10:00:00Z" }, { nope: true }]),
    });
    expect(loadMapReviews(storage)).toHaveLength(1);
    expect(JSON.parse(serializeMapReviews(storage))).toHaveLength(1);
  });
});

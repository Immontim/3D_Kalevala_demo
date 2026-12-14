import { describe, expect, it } from "vitest";
import { moveOnMap, createWorldMap, createWorldMapState, MAP_WIDTH, MAP_HEIGHT } from "../map/domain";
import { WORLD_MINUTES_PER_DAY } from "../map/uiState";
import { summerCloudCover, summerEnvironment, summerHours } from "./summer";

const start = { x: 10, y: 10, worldSeed: 121, worldMinutes: 0 };

describe("summer environment", () => {
  it("starts at dawn and reaches 08:00 after one meadow step", () => {
    const map = createWorldMap(
      Array.from({ length: MAP_WIDTH * MAP_HEIGHT }, () => ({ terrainId: "meadow" as const })),
      MAP_WIDTH, MAP_HEIGHT,
    );
    const arrival = moveOnMap(map, createWorldMapState(map, start, start), "right").state;
    expect(summerEnvironment(start)).toMatchObject({ hour: 6, phase: "morning" });
    expect(summerEnvironment({ ...arrival, worldSeed: start.worldSeed })).toMatchObject({ hour: 8, phase: "morning" });
    const midnight = summerEnvironment({ ...start, worldMinutes: WORLD_MINUTES_PER_DAY * 0.75 });
    expect(midnight).toMatchObject({ hour: 0, phase: "night" });
  });

  it("recreates the same arrival after a reload and keeps recent rain as wet ground", () => {
    const snapshots = Array.from({ length: 96 }, (_, elapsed) => {
      const location = { ...start, worldMinutes: elapsed * WORLD_MINUTES_PER_DAY / 24 };
      return { location, air: summerEnvironment(location) };
    });
    const rainy = snapshots.find(({ air }) => air.weather === "rain");
    const wet = snapshots.find(({ air }) => air.weather !== "rain" && air.wetness > 0);
    expect(rainy?.air.wetness).toBe(1);
    expect(wet).toBeDefined();
    if (!wet || !rainy) return;
    expect(summerEnvironment({ ...wet.location })).toEqual(wet.air);
    expect(wet.air.wetness).toBeLessThan(1);
    expect(summerCloudCover(start.worldSeed, rainy.location.x, rainy.location.y, summerHours(rainy.location.worldMinutes)))
      .toBeGreaterThan(summerCloudCover(start.worldSeed, wet.location.x, wet.location.y, summerHours(wet.location.worldMinutes)));
  });
});

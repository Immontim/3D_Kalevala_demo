import { describe, expect, it } from "vitest";
import { moveOnMap, createWorldMap, createWorldMapState, MAP_WIDTH, MAP_HEIGHT } from "../map/domain";
import { WORLD_MINUTES_PER_DAY } from "../map/uiState";
import { LOUHI_CAIRN_ID, OFFERING_CAIRN_ID } from "../map/sites";
import { bloodLight } from "../bloodLook";
import { dimSunGlint, dimSunHighlight, summerLighting } from "../summerLighting";
import { siteEnvironment, summerCloudCover, summerEnvironment, summerHours, type SummerEnvironment } from "./summer";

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

describe("site and weather lighting", () => {
  const clear: SummerEnvironment = {
    hour: 14, phase: "day", weather: "clear", mist: false, wetness: 0, cloudShade: 0, seed: 1,
  };
  const light = (change: Partial<SummerEnvironment>) => summerLighting({ ...clear, ...change }, 0x93a6ad, 0.0105, false);

  it("keeps only Louhi's burial ground in constant mist", () => {
    expect(siteEnvironment({ ...clear, weather: "rain" }, LOUHI_CAIRN_ID)).toMatchObject({ weather: "rain", mist: true });
    expect(siteEnvironment(clear, OFFERING_CAIRN_ID).mist).toBe(false);
    expect(siteEnvironment(clear, null).mist).toBe(false);
  });

  it("dims the sun's reflection in rain and removes it in mist", () => {
    expect(light({}).sunGlint).toBe(1);
    expect(light({ weather: "rain" }).sunGlint).toBeLessThan(0.1);
    expect(light({ mist: true }).sunGlint).toBe(0);
  });

  it("softens and fades shadows in mist", () => {
    const sharp = light({}), soft = light({ mist: true });
    expect(soft.direct).toBeLessThan(sharp.direct * 0.5);
    expect(soft.shadow.intensity).toBeLessThan(sharp.shadow.intensity);
    expect(soft.shadow.radius / soft.shadow.mapSize).toBeGreaterThan(sharp.shadow.radius / sharp.shadow.mapSize);
  });

  // Fails if a Three.js upgrade renames the light call and the dimming would silently stop working.
  it("finds the sun in the water shader", () => {
    expect(dimSunGlint("#include <lights_fragment_begin>", 0.05)).toContain("directLight.color *= 0.050;");
    const blood = dimSunHighlight("#include <lights_fragment_begin>", 0.05);
    const start = blood.indexOf("highlightBeforeSun = reflectedLight");
    expect(start).toBeGreaterThan(-1);
    expect(start).toBeLessThan(blood.indexOf("getDirectionalLightInfo( directionalLight"));
    expect(blood).toContain("reflectedLight.directSpecular, 0.050)");
  });

  it("keeps blood from shining without the sun", () => {
    const noon = bloodLight(light({}));
    expect(noon.level).toBeCloseTo(1);
    expect(bloodLight(light({ mist: true })).glint).toBe(0);
    expect(bloodLight(light({ weather: "overcast" })).glint).toBeLessThan(noon.glint * 0.1);
    expect(bloodLight(light({ hour: 0, phase: "night" })).level).toBeLessThan(0.5);
  });
});

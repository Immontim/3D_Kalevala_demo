import { describe, expect, it } from "vitest";
import { ambushSiteId, ambushTerrainForSite, parseAmbushSite, rollAmbushTerrain, rollMerchantEncounter } from "./ambushTerrain";
import { parseAppRoute, sceneKind, sceneUrl } from "./app/route";

describe("väijytyksen maasto", () => {
  it.each(["forest", "deepForest", "meadow", "river"] as const)("arpoo harjun ja suon tasan karttamaastossa %s", (terrain) => {
    expect(rollAmbushTerrain(terrain, 0)).toBe("esker");
    expect(rollAmbushTerrain(terrain, 0.499)).toBe("esker");
    expect(rollAmbushTerrain(terrain, 0.5)).toBe("bog");
  });

  it("painottaa harjua kallioilla ja suopolkua suolla kertoimella 1,2", () => {
    const rockThreshold = 1.2 / 2.2;
    expect(rollAmbushTerrain("rock", rockThreshold - 0.0001)).toBe("esker");
    expect(rollAmbushTerrain("rock", rockThreshold + 0.0001)).toBe("bog");
    const bogThreshold = 1 / 2.2;
    expect(rollAmbushTerrain("bog", bogThreshold - 0.0001)).toBe("esker");
    expect(rollAmbushTerrain("bog", bogThreshold + 0.0001)).toBe("bog");
  });

  it.each(["esker", "bog"] as const)("säilyttää maaston %s reitissä ja uudelleenlatauksessa", (terrain) => {
    const site = ambushSiteId(4294967295, "e", terrain);
    const url = sceneUrl("https://kalevala.invalid/", "ambush", true, site);
    expect(parseAppRoute(url)).toEqual({ mode: "scene", scene: "ambush", returnToMap: true, site });
    expect(parseAmbushSite(site)).toEqual({ seed: 4294967295, travel: "e", terrain });
    expect(ambushTerrainForSite(site)).toBe(terrain);
  });

  it("avaa metsäpolun vanhasta, tuntemattomasta tai puuttuvasta tunnisteesta", () => {
    expect(ambushSiteId(42, "w")).toBe("ambush-42-w");
    expect(parseAmbushSite("ambush-42-w")).toEqual({ seed: 42, travel: "w", terrain: "forest" });
    expect(parseAmbushSite("ambush-42-w-unknown")).toEqual({ seed: 42, travel: "w", terrain: "forest" });
    expect(ambushTerrainForSite(null)).toBe("forest");
    expect(parseAmbushSite("ambush-4294967296-w-esker")).toBeNull();
    expect(parseAmbushSite("ambush-42-x-bog")).toBeNull();
    expect(parseAmbushSite("yard")).toBeNull();
  });

  it("arpoo 30 % kulkukauppiaita ja säilyttää rauhatilan reitissä", () => {
    const site = ambushSiteId(42, "w", "esker", true);
    expect(rollMerchantEncounter(0.2999)).toBe(true);
    expect(rollMerchantEncounter(0.30)).toBe(false);
    expect(parseAmbushSite(site)).toEqual({ seed: 42, travel: "w", terrain: "esker" });
    expect(sceneKind("ambush", site)).toBe("friendly");
    expect(sceneKind("ambush", ambushSiteId(42, "w", "esker"))).toBe("battle");
    expect(sceneKind("ambush", "merchant-4294967296-w-esker")).toBe("battle");
  });
});

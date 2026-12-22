import { describe, expect, it } from "vitest";
import { ambushSiteId, ambushTerrainForSite, ambushVariantForSite, ambushWaterSide, isCoupleSite, isMerchantSite, isTraderSite, parseAmbushSite, rollAmbushTerrain, rollHostileEncounter, rollMerchantEncounter, rollPathEncounter, sideWaterAt } from "./ambushTerrain";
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
    expect(parseAmbushSite(site)).toEqual({ seed: 4294967295, travel: "e", terrain, side: "r" });
    expect(ambushTerrainForSite(site)).toBe(terrain);
  });

  it("avaa metsäpolun vanhasta, tuntemattomasta tai puuttuvasta tunnisteesta", () => {
    expect(ambushSiteId(42, "w")).toBe("ambush-42-w");
    expect(parseAmbushSite("ambush-42-w")).toEqual({ seed: 42, travel: "w", terrain: "forest", side: "r" });
    expect(parseAmbushSite("ambush-42-w-unknown")).toEqual({ seed: 42, travel: "w", terrain: "forest", side: "r" });
    expect(ambushTerrainForSite(null)).toBe("forest");
    expect(parseAmbushSite("ambush-4294967296-w-esker")).toBeNull();
    expect(parseAmbushSite("ambush-42-x-bog")).toBeNull();
    expect(parseAmbushSite("yard")).toBeNull();
  });

  it("arpoo 30 % kulkukauppiaita ja säilyttää rauhatilan reitissä", () => {
    const site = ambushSiteId(42, "w", "esker", true);
    expect(rollMerchantEncounter(0.2499)).toBe(true);
    expect(rollMerchantEncounter(0.25)).toBe(false);
    expect(parseAmbushSite(site)).toEqual({ seed: 42, travel: "w", terrain: "esker", side: "r" });
    expect(sceneKind("ambush", site)).toBe("friendly");
    expect(sceneKind("ambush", ambushSiteId(42, "w", "esker"))).toBe("battle");
    expect(sceneKind("ambush", "merchant-4294967296-w-esker")).toBe("battle");
  });

  it("arpoo 35 % vihamielisistä pelastuksiksi, puolet parille ja puolet kauppiaalle", () => {
    const rolls = Array.from({ length: 1000 }, (_, i) => rollHostileEncounter((i + 0.5) / 1000));
    expect(rolls.filter((kind) => kind === "couple")).toHaveLength(175);
    expect(rolls.filter((kind) => kind === "trader")).toHaveLength(175);
    const site = ambushSiteId(42, "e", "isthmus", "trader", "r");
    expect(parseAmbushSite(site)).toEqual({ seed: 42, travel: "e", terrain: "isthmus", side: "r" });
    expect([isTraderSite(site), isCoupleSite(site), isMerchantSite(site)]).toEqual([true, false, false]);
    expect(sceneKind("ambush", site)).toBe("battle");
  });

  it("kauppiaan ja parin jälkeen tulee aina väijytys sankaria vastaan", () => {
    let seed = 7;
    const roll = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const counts = { ambush: 0, merchant: 0, couple: 0, trader: 0 };
    let last: keyof typeof counts = "ambush", repeatedAmbush = false;
    for (let i = 0; i < 40000; i++) {
      const kind = rollPathEncounter(last !== "ambush", roll);
      if (last !== "ambush") expect(kind).toBe("ambush");
      repeatedAmbush ||= last === "ambush" && kind === "ambush";
      counts[last = kind]++;
    }
    // Väijytyksiä voi tulla useita peräkkäin; osuudet ovat pitkän matkan keskiarvoja säännön kanssa.
    expect(repeatedAmbush).toBe(true);
    expect(counts.merchant / 40000).toBeCloseTo(0.165, 1.8);
    expect(counts.trader / 40000).toBeCloseTo(0.087, 1.8);
    expect(counts.couple / 40000).toBeCloseTo(0.087, 1.8);
  });

  it("pitää matkalaisparin ahdistelun taisteluna", () => {
    const site = ambushSiteId(42, "w", "shore", "couple", "l");
    expect(site).toBe("couple-42-w-shore-l");
    expect(parseAmbushSite(site)).toEqual({ seed: 42, travel: "w", terrain: "shore", side: "l" });
    expect(isCoupleSite(site)).toBe(true);
    expect(isMerchantSite(site)).toBe(false);
    expect(isCoupleSite(ambushSiteId(42, "w", "esker"))).toBe(false);
    expect(isCoupleSite("couple-4294967296-w")).toBe(false);
    expect(sceneKind("ambush", site)).toBe("battle");
    expect(ambushSiteId(42, "w", "esker", "merchant")).toBe(ambushSiteId(42, "w", "esker", true));
    expect(ambushSiteId(42, "w", "esker", "ambush")).toBe(ambushSiteId(42, "w", "esker", false));
  });

  it("arpoo rannan vain, kun vettä on toisella sivulla, ja kannaksen, kun molemmilla", () => {
    const one = { left: false, right: true }, both = { left: true, right: true };
    // Painot: harju 1, suo 1, ranta 2,4 → ranta alkaa 2/4,4:stä.
    expect(rollAmbushTerrain("forest", 2 / 4.4 - 0.001, one)).toBe("bog");
    expect(rollAmbushTerrain("forest", 2 / 4.4 + 0.001, one)).toBe("shore");
    expect(rollAmbushTerrain("forest", 0.999, both)).toBe("isthmus");
    for (let i = 0; i < 50; i++) {
      const roll = i / 50;
      expect(["shore", "isthmus"]).not.toContain(rollAmbushTerrain("forest", roll));
      expect(rollAmbushTerrain("forest", roll, one)).not.toBe("isthmus");
      expect(rollAmbushTerrain("forest", roll, both)).not.toBe("shore");
    }
  });

  it("katsoo vettä kulkusuunnan vasemmalta ja oikealta", () => {
    // Pohjoiseen kuljettaessa vasen on länsi (x − 1) ja oikea itä (x + 1); y kasvaa etelään.
    const lake = (x: number, y: number) => (x === 4 && y === 5 ? "water" : x === 6 && y === 5 ? "river" : "forest");
    expect(sideWaterAt(lake, 5, 5, "n")).toEqual({ left: true, right: false });
    expect(sideWaterAt(lake, 5, 5, "s")).toEqual({ left: false, right: true });
    expect(sideWaterAt(lake, 5, 5, "e")).toEqual({ left: false, right: false });
    expect(ambushWaterSide("shore", { left: true, right: false }, 7)).toBe("l");
    expect(ambushWaterSide("shore", { left: false, right: true }, 7)).toBe("r");
  });

  it.each(["shore", "isthmus"] as const)("säilyttää maaston %s ja veden puolen tunnisteessa", (terrain) => {
    const site = ambushSiteId(77, "s", terrain, false, "l");
    expect(site).toBe(`ambush-77-s-${terrain}-l`);
    expect(parseAmbushSite(site)).toEqual({ seed: 77, travel: "s", terrain, side: "l" });
    expect(ambushVariantForSite(site)).toEqual({ terrain, side: "l" });
    expect(sceneKind("ambush", ambushSiteId(77, "s", terrain, true, "r"))).toBe("friendly");
    expect(parseAmbushSite("ambush-77-s-bog-l")).toEqual({ seed: 77, travel: "s", terrain: "forest", side: "r" });
  });
});

import { describe, expect, it } from "vitest";
import { mapCell, mapIndex } from "./domain";
import { generateMap } from "./generator";
import { marketReserve } from "./journeyFeature";
import {
  CAMP_INSTANCE_ID, SMITHY_INSTANCE_ID, YARD_INSTANCE_IDS,
  centreBounds, seaCells, travelMinutes, validateCampPlacement, validateMarketPlacement,
  validateHerbBogPlacement, validateHomePlacement, validateLakeFarmPlacement, validateMuoriPlacement, validateSageHomePlacement, validateShorePlacement, validateSmithyPlacement, validateYardPlacement,
} from "./placement";
import { newSiteInstances, placementContext, placementWith } from "./siteInstances";
import { SHORE_SITE_IDS } from "./sites";

describe("30×30-kartan dataohjattu paikkasijoittelu", () => {
  it("on deterministinen ja kaikki paikat kelpaavat 200 siemenellä", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const generated = generateMap(seed);
      const context = placementContext(generated.map, generated.start);
      const all = newSiteInstances(seed, generated.map, generated.start);
      expect(newSiteInstances(seed, generated.map, generated.start), `siemen ${seed}`).toEqual(all);

      const market = marketReserve(seed);
      expect(validateMarketPlacement(market, context), `markkina ${seed}`).toEqual([]);
      expect(seaCells(generated.map).size).toBeGreaterThanOrEqual(45);

      const shore = all.filter((site) => SHORE_SITE_IDS.includes(site.id as typeof SHORE_SITE_IDS[number]));
      for (const site of shore) {
        expect(validateShorePlacement(site, placementWith(context, [market]), all), `${site.id} ${seed}`).toEqual([]);
      }

      const yards = all.filter((site) => YARD_INSTANCE_IDS.includes(site.id as typeof YARD_INSTANCE_IDS[number]));
      expect(validateYardPlacement(yards, placementWith(context, [market, ...shore])), `pihat ${seed}`).toEqual([]);
      const centre = centreBounds(generated.map);
      expect(yards.every(({ x, y }) => x >= centre.minX && x <= centre.maxX && y >= centre.minY && y <= centre.maxY)).toBe(true);

      const smithy = all.find((site) => site.id === SMITHY_INSTANCE_ID)!;
      expect(validateSmithyPlacement(smithy, placementWith(context, [market, ...shore]), all), `paja ${seed}`).toEqual([]);
      const camp = all.find((site) => site.id === CAMP_INSTANCE_ID)!;
      expect(validateCampPlacement(camp, placementWith(context, [market, ...shore]), [...yards, smithy]), `leiri ${seed}`).toEqual([]);

      const home = all.find((site) => site.kind === "sagehome");
      expect(home, `koju ${seed}`).toBeDefined();
      expect(validateSageHomePlacement(home!, context, all), `koju ${seed}`).toEqual([]);

      const farm = all.find((site) => site.kind === "lakefarm");
      expect(farm, `Koivuranta ${seed}`).toBeDefined();
      expect(validateLakeFarmPlacement(farm!, context, all), `Koivuranta ${seed}`).toEqual([]);

      const shoreHome = all.find((site) => site.kind === "home");
      expect(shoreHome, `kotiranta ${seed}`).toBeDefined();
      expect(validateHomePlacement(shoreHome!, context, all), `kotiranta ${seed}`).toEqual([]);
      const muori = all.find((site) => site.kind === "muori");
      expect(muori, `muori ${seed}`).toBeDefined();
      expect(validateMuoriPlacement(muori!, context, all), `muori ${seed}`).toEqual([]);
      const herbBog = all.find((site) => site.kind === "herbbog");
      expect(herbBog, `yrttisuo ${seed}`).toBeDefined();
      expect(validateHerbBogPlacement(herbBog!, context, all), `yrttisuo ${seed}`).toEqual([]);

      const minutes = travelMinutes(generated.map, generated.start);
      for (const site of all) {
        expect(mapCell(generated.map, site.x, site.y), `${site.id} ${seed}`).toBeDefined();
        expect(minutes[mapIndex(generated.map, site.x, site.y)], `${site.id} ${seed}`).toBeLessThan(Infinity);
      }
    }
  }, 20_000);
});

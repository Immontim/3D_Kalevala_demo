import { describe, expect, it } from "vitest";
import { parseCampaign, serializeCampaign } from "./campaign";
import { featureBlockers, placeMapFeature } from "./features";
import { generateMap } from "./generator";
import {
  CAMP_INSTANCE_ID, LAKE_FARM_INSTANCE_ID, MARKET_INSTANCE_ID, SAGE_HOME_INSTANCE_ID, SMITHY_INSTANCE_ID, YARD_INSTANCE_IDS,
  chebyshev, isSeaShoreCell, rngStream, validateCampPlacement, validateMarketPlacement,
  validateLakeFarmPlacement, validateSageHomePlacement, validateShorePlacement, validateSmithyPlacement, validateYardPlacement,
} from "./placement";
import { completeSiteInstances, newSiteInstances, placementContext, placementWith } from "./siteInstances";
import { SHORE_SITE_IDS } from "./sites";
import { newCampaign } from "./storage";
import { yardMeadowMap } from "./yardMeadows";

describe("generoidun kartan paikkasijoittelu", () => {
  it("arpoo kaikki kymmenen pysyvää paikkaa omiin sääntöihinsä", () => {
    const seed = 42;
    const generated = generateMap(seed);
    const context = placementContext(generated.map, generated.start);
    const sites = newSiteInstances(seed, generated.map, generated.start);
    expect(sites.map(({ id }) => id)).toEqual([
      MARKET_INSTANCE_ID, ...SHORE_SITE_IDS, ...YARD_INSTANCE_IDS, SMITHY_INSTANCE_ID, CAMP_INSTANCE_ID, SAGE_HOME_INSTANCE_ID, LAKE_FARM_INSTANCE_ID,
    ]);

    const market = sites.find(({ id }) => id === MARKET_INSTANCE_ID)!;
    const shores = sites.filter(({ id }) => SHORE_SITE_IDS.includes(id as typeof SHORE_SITE_IDS[number]));
    const yards = sites.filter(({ kind }) => kind === "yard");
    const smithy = sites.find(({ id }) => id === SMITHY_INSTANCE_ID)!;
    const camp = sites.find(({ id }) => id === CAMP_INSTANCE_ID)!;
    expect(isSeaShoreCell(generated.map, market.x, market.y)).toBe(true);
    expect(validateMarketPlacement(market, context)).toEqual([]);
    shores.forEach((site) => expect(validateShorePlacement(site, placementWith(context, [market]), sites)).toEqual([]));
    expect(validateYardPlacement(yards, placementWith(context, [market, ...shores]))).toEqual([]);
    expect(validateSmithyPlacement(smithy, placementWith(context, [market, ...shores]), sites)).toEqual([]);
    expect(validateCampPlacement(camp, placementWith(context, [market, ...shores]), [...yards, smithy])).toEqual([]);
    expect(yards.filter(({ archer }) => archer)).toHaveLength(1);
  });

  it("on deterministinen ja käyttää toisistaan riippumattomia satunnaisvirtoja", () => {
    const generated = generateMap(99);
    expect(newSiteInstances(99, generated.map, generated.start)).toEqual(newSiteInstances(99, generated.map, generated.start));
    expect(rngStream(99, "market")()).not.toBe(rngStream(99, "smithy")());
  });

  it("validaattorit hylkäävät väärän maaston, liian läheisen alun ja päällekkäisyyden", () => {
    const generated = generateMap(17);
    const context = placementContext(generated.map, generated.start);
    const invalidYard = { id: "yard", kind: "yard" as const, ...generated.start, archer: false };
    expect(validateYardPlacement([invalidYard], context).join()).toContain("liian lähellä aloitusta");
    const market = newSiteInstances(17, generated.map, generated.start)[0];
    expect(validateMarketPlacement(market, context, [{ ...market, id: "other" }]).join()).toContain("liian lähellä");
  });

  it("konkretisoi paikat tallennukseen ja säilyttää ne latauksessa", () => {
    const state = newCampaign(777);
    const parsed = parseCampaign(serializeCampaign(state))!;
    expect(parsed.world.worldSeed).toBe(777);
    expect(parsed.world.siteInstances).toEqual(state.world.siteInstances);
  });

  it("rakentaa puuttuvan pysyvän paikkajoukon kokonaan uudelleen saman siemenen kartalle", () => {
    const state = newCampaign(31);
    const hunts = state.world.siteInstances.filter(({ kind }) => kind === "hunt" || kind === "esker");
    const incomplete = { ...state, world: { ...state.world, siteInstances: hunts } };
    const completed = completeSiteInstances(incomplete, 999);
    expect(completed.world.worldSeed).toBe(31);
    expect(completed.world.siteInstances.filter(({ kind }) => kind !== "hunt" && kind !== "esker")).toHaveLength(10);
    expect(completed.world.siteInstances.filter(({ kind }) => kind === "hunt" || kind === "esker")).toEqual(hunts);
  });

  it("lisää tietäjän kojun keskeneräiseen matkaan siirtämättä muita paikkoja tai karttaerikoisuutta", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const fresh = newCampaign(seed);
      const old = { ...fresh, world: { ...fresh.world, siteInstances: fresh.world.siteInstances.filter(({ kind }) => kind !== "sagehome") } };
      const completed = completeSiteInstances(old, 999);
      const sites = completed.world.siteInstances;
      expect(sites.filter(({ kind }) => kind !== "sagehome"), `siemen ${seed}`).toEqual(old.world.siteInstances);
      const home = sites.find(({ kind }) => kind === "sagehome")!;
      const generated = generateMap(seed);
      const context = placementContext(generated.map, generated.start);
      expect(validateSageHomePlacement(home, context, sites), `siemen ${seed}`).toEqual([]);
      expect(home.x === old.world.x && home.y === old.world.y).toBe(false);
      const feature = placeMapFeature(seed, generated.map, featureBlockers(old.world.siteInstances));
      expect(placeMapFeature(seed, generated.map, featureBlockers(sites))).toEqual(feature);
      expect(yardMeadowMap(generated.map, seed, sites)).toEqual(yardMeadowMap(generated.map, seed, old.world.siteInstances));
    }
  }, 15_000);

  it("lisää Koivurannan keskeneräiseen matkaan siirtämättä muita paikkoja, niittyjä tai karttaerikoisuutta", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const fresh = newCampaign(seed);
      const old = { ...fresh, world: { ...fresh.world, siteInstances: fresh.world.siteInstances.filter(({ kind }) => kind !== "lakefarm") } };
      const sites = completeSiteInstances(old, 999).world.siteInstances;
      expect(sites.filter(({ kind }) => kind !== "lakefarm"), `siemen ${seed}`).toEqual(old.world.siteInstances);
      const farm = sites.find(({ kind }) => kind === "lakefarm")!;
      const generated = generateMap(seed);
      expect(validateLakeFarmPlacement(farm, placementContext(generated.map, generated.start), sites), `siemen ${seed}`).toEqual([]);
      expect(farm.x === old.world.x && farm.y === old.world.y).toBe(false);
      expect(placeMapFeature(seed, generated.map, featureBlockers(sites)))
        .toEqual(placeMapFeature(seed, generated.map, featureBlockers(old.world.siteInstances)));
      expect(yardMeadowMap(generated.map, seed, sites)).toEqual(yardMeadowMap(generated.map, seed, old.world.siteInstances));
    }
  }, 15_000);

  it("pitää paikat erillään toisistaan", () => {
    const state = newCampaign(1234);
    const persistent = state.world.siteInstances.filter(({ kind }) => kind !== "hunt" && kind !== "esker");
    for (let a = 0; a < persistent.length; a++) for (let b = a + 1; b < persistent.length; b++) {
      expect(chebyshev(persistent[a], persistent[b])).toBeGreaterThan(0);
    }
  });
});

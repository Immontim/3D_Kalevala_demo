// Generoidun kartan paikkainstanssien luonti. Kaikki paikat konkretisoidaan tallennukseen,
// mutta sijoittelusäännöt saavat kartan ja aloituksen kontekstina eivätkä tunne kartan kokoa.
import type { CampaignState, SiteInstance } from "./campaign";
import type { MapPosition, WorldMapDefinition } from "./domain";
import { journeyFeature, marketReserve } from "./journeyFeature";
import { generateMap } from "./generator";
import { ensureHuntGrounds } from "./huntGrounds";
import {
  CAMP_INSTANCE_ID, LAKE_FARM_INSTANCE_ID, SAGE_HOME_INSTANCE_ID, SMITHY_INSTANCE_ID, YARD_INSTANCE_IDS,
  placeCampInstance, placeHerbBogInstance, placeHomeInstance, placeLakeFarmInstance, placeMuoriInstance, placeSageHomeInstance, placeShoreSites, placeSmithyInstance,
  placeYardInstances, type PlacementContext,
} from "./placement";
import { SHORE_SITE_IDS } from "./sites";

export function placementContext(
  map: WorldMapDefinition,
  start: MapPosition,
  fixedSites: readonly MapPosition[] = [],
): PlacementContext {
  return { map, start, fixedSites };
}

const compatibilityMap = generateMap(1);
/** @deprecated Vain vanhojen yksikkötestien/apurajapintojen siirtymäksi; peli käyttää kampanjan siementä. */
export const PROTOTYPE_PLACEMENT: PlacementContext = placementContext(compatibilityMap.map, compatibilityMap.start);

/** Sijoittelukonteksti, jossa annetut paikat väistetään. */
export function placementWith(context: PlacementContext, sites: readonly SiteInstance[]): PlacementContext;
export function placementWith(sites: readonly SiteInstance[]): PlacementContext;
export function placementWith(
  contextOrSites: PlacementContext | readonly SiteInstance[],
  maybeSites?: readonly SiteInstance[],
): PlacementContext {
  const context = Array.isArray(contextOrSites) ? PROTOTYPE_PLACEMENT : contextOrSites as PlacementContext;
  const sites = Array.isArray(contextOrSites) ? contextOrSites : (maybeSites ?? []);
  return { ...context, fixedSites: [...context.fixedSites, ...sites] };
}

export function newShoreInstances(seed: number, context: PlacementContext = placementContext(generateMap(seed).map, generateMap(seed).start), existing: readonly SiteInstance[] = []): SiteInstance[] {
  return placeShoreSites(seed, context, SHORE_SITE_IDS, existing);
}

export function newYardInstances(seed: number, context: PlacementContext = placementContext(generateMap(seed).map, generateMap(seed).start), existing: readonly SiteInstance[] = newShoreInstances(seed, context)): SiteInstance[] {
  return placeYardInstances(seed, placementWith(context, existing));
}

/**
 * Markkinan ranta varataan ensin, mutta markkina itse tulee kartalle vasta aikataulunsa mukaan (`marketSite.ts`).
 * Pihat, paja ja leiri väistävät jo sijoitettuja. Uusi paikkalaji voidaan lisätä uutena vaiheena
 * ilman kartan tai olemassa olevien paikkamäärittelyjen muuttamista.
 */
export function newSiteInstances(
  seed: number,
  map: WorldMapDefinition = generateMap(seed).map,
  start: MapPosition = generateMap(seed).start,
): SiteInstance[] {
  const base = placementContext(map, start);
  const market = marketReserve(seed);
  const shore = newShoreInstances(seed, placementWith(base, [market]), [market]);
  const coastSites = [market, ...shore];
  const yards = newYardInstances(seed, base, coastSites);
  const beforeSmithy = [...coastSites, ...yards];
  const smithy = placeSmithyInstance(seed, placementWith(base, coastSites), beforeSmithy);
  const beforeCamp = [...beforeSmithy, smithy];
  const camp = placeCampInstance(seed, placementWith(base, coastSites), [...yards, smithy]);
  const settled = withLakeFarm(seed, map, start, withSageHome(seed, map, start, [...beforeCamp, camp]));
  return withHome(seed, map, start, settled).filter(({ kind }) => kind !== "market");
}

/** Lisää tietäjän kojun valmiiden paikkojen perään; muut paikat ja karttaerikoisuus eivät siirry. */
function withSageHome(
  seed: number,
  map: WorldMapDefinition,
  start: MapPosition,
  sites: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): SiteInstance[] {
  const feature = journeyFeature(seed, map, sites)?.parts ?? [];
  const home = placeSageHomeInstance(seed, placementContext(map, start), sites, [...feature, ...avoid]);
  return home ? [...sites, home] : [...sites];
}

/** Lisää Koivurannan viimeisenä samalla periaatteella: mikään entinen paikka tai erikoisuus ei siirry. */
function withLakeFarm(
  seed: number,
  map: WorldMapDefinition,
  start: MapPosition,
  sites: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): SiteInstance[] {
  const feature = journeyFeature(seed, map, sites)?.parts ?? [];
  const farm = placeLakeFarmInstance(seed, placementContext(map, start), sites, [...feature, ...avoid]);
  return farm ? [...sites, farm] : [...sites];
}

/** Kotiranta ja muori vain uudelle matkalle: keskeneräinen matka on jo alkanut muualta. */
function withHome(seed: number, map: WorldMapDefinition, start: MapPosition, sites: readonly SiteInstance[]): SiteInstance[] {
  const context = placementContext(map, start);
  const feature = journeyFeature(seed, map, sites)?.parts ?? [];
  const home = placeHomeInstance(seed, context, sites, feature);
  if (!home) return [...sites];
  const muori = placeMuoriInstance(seed, context, [...sites, home], feature);
  if (!muori) return [...sites, home];
  const bog = placeHerbBogInstance(seed, context, [...sites, home, muori], feature);
  return [...sites, home, muori, ...(bog ? [bog] : [])];
}

const REQUIRED_FIXED_IDS = [...SHORE_SITE_IDS, ...YARD_INSTANCE_IDS, SMITHY_INSTANCE_ID, CAMP_INSTANCE_ID];

/**
 * Uusi 30×30-versio ei migroi vanhoja karttoja. Kelvollisesta uuden version tallennuksesta
 * puuttuvat kiinteät paikat rakennetaan yhtenä kokonaisuutena saman siemenen kartalle.
 */
export function completeSiteInstances(state: CampaignState, freshSeed: number): CampaignState {
  const seed = state.world.worldSeed || freshSeed;
  const generated = generateMap(seed);
  const have = new Set(state.world.siteInstances.map((instance) => instance.id));
  let next = state;
  if (!REQUIRED_FIXED_IDS.every((id) => have.has(id))) {
    const hunts = state.world.siteInstances.filter((instance) => instance.kind === "hunt" || instance.kind === "esker");
    next = {
      ...state,
      world: {
        ...state.world,
        worldSeed: seed,
        siteInstances: [...newSiteInstances(seed, generated.map, generated.start), ...hunts],
      },
    };
  }
  // Ennen v09.06:ta alkanut matka: koju lisätään entisten paikkojen rinnalle, ei sankarin viereen.
  if (!next.world.siteInstances.some(({ id }) => id === SAGE_HOME_INSTANCE_ID)) {
    const { x, y } = next.world;
    const siteInstances = withSageHome(seed, generated.map, generated.start, next.world.siteInstances, [{ x, y }]);
    if (siteInstances.length > next.world.siteInstances.length) next = { ...next, world: { ...next.world, siteInstances } };
  }
  // Ennen Koivurantaa alkanut matka saa talon samalla tavalla.
  if (!next.world.siteInstances.some(({ id }) => id === LAKE_FARM_INSTANCE_ID)) {
    const { x, y } = next.world;
    const siteInstances = withLakeFarm(seed, generated.map, generated.start, next.world.siteInstances, [{ x, y }]);
    if (siteInstances.length > next.world.siteInstances.length) next = { ...next, world: { ...next.world, siteInstances } };
  }
  return ensureHuntGrounds(next, generated.map, generated.start);
}

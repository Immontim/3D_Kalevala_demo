// Metsästysapajat kartalla: alkuarvonta, 20 päivän uusiutuminen ja kertakäyttö. Puhdas moduuli.
//
// Apaja on tavallinen paikkainstanssi (kind "hunt"), joka avaa erämaakohtauksen. Se ei ole koskaan
// valmiiksi tunnettu: kartta näyttää sen vasta, kun sankari on sen vieressä (3 × 3 -näkö, myös
// viistoon), vaikka ruutu olisi jo tutkittu. Sisään meneminen kuluttaa apajan.
import type { CampaignState, SiteInstance } from "./campaign";
import { mapCell, mapIndex, type MapPosition, type TerrainId, type WorldMapDefinition } from "./domain";
import { chebyshev, rngStream, travelMinutes } from "./placement";
import { generateMap } from "./generator";
import { placeMapFeature } from "./features";
import { WORLD_MINUTES_PER_DAY, WORLD_MINUTES_PER_MOON } from "./uiState";
import { revealSiteOnMap } from "./reveal";

/** Omistajan päätökset 2026-11-21 ja 2026-11-23. */
export const HUNT_RULES = {
  /** Uuden matkan alussa arvottavat apajat. */
  initial: [2, 4] as const,
  /** Aktiivisia jänisapajia enintään; harjut ovat tämän kiintiön lisäksi. */
  maxActive: 4,
  /** Näin monen pelipäivän välein arvotaan yksi uusi apaja. */
  periodDays: 20,
  terrains: ["meadow", "forest", "deepForest", "bog"] as readonly TerrainId[],
  /** Ei toisen 3D-paikan (näkyvän, löytämättömän tai lukitun) vieressä: Chebyshev-väli vähintään. */
  minSiteDistance: 2,
  /** Ei sankarin näkökentässä syntyessään, jotta apaja löydetään eikä se ilmesty silmien eteen. */
  minHeroDistance: 2,
  /** Harju on oma lisäapajansa; tavalliset alku- ja jaksoapajat ovat jänisapajoja. */
  eskerShare: 0,
  eskerTerrains: ["meadow", "forest", "deepForest"] as readonly TerrainId[],
} as const;

export const HUNT_INSTANCE_PREFIX = "hunt-";
/** Tehtäväapajan reittitunniste takaa uroksen myös instanssin kuluttamisen jälkeen. */
export const HEALING_ESKER_ID = "hunt-healing";

/** Metsästysapaja: jänis- ja villisika-apaja (erämaa) tai hirviapaja (harju). */
export function isHuntInstance(instance: Pick<SiteInstance, "kind">): boolean {
  return instance.kind === "hunt" || instance.kind === "esker";
}

/** Kuinka mones 20 päivän jakso on menossa (0 = ensimmäiset 20 päivää). */
export function huntCycleAt(worldMinutes: number): number {
  const days = Math.max(0, Number.isFinite(worldMinutes) ? worldMinutes : 0) / WORLD_MINUTES_PER_DAY;
  return Math.floor(days / HUNT_RULES.periodDays + 1e-9);
}

export interface HuntPlacementContext {
  map: WorldMapDefinition;
  start: MapPosition;
  /** Kaikki muut 3D-paikat: kiinteät ja instanssit (myös lukittu leiri ja muut apajat). */
  sites: readonly MapPosition[];
  hero: MapPosition;
}

/** Ruudut, joihin apajan voi arpoa. Järjestys on rivi kerrallaan, joten arvonta on deterministinen. */
export function huntCandidates(context: HuntPlacementContext): MapPosition[] {
  const minutes = travelMinutes(context.map, context.start);
  const fixedSites = context.map.cells.flatMap((cell, index) => cell.siteId
    ? [{ x: index % context.map.width, y: Math.floor(index / context.map.width) }]
    : []);
  const occupiedSites = [...context.sites, ...fixedSites];
  const out: MapPosition[] = [];
  for (let y = 0; y < context.map.height; y++) {
    for (let x = 0; x < context.map.width; x++) {
      const cell = mapCell(context.map, x, y);
      if (!cell || cell.siteId || cell.crossingId) continue;
      if (!(HUNT_RULES.terrains as readonly string[]).includes(cell.terrainId)) continue;
      if (!Number.isFinite(minutes[mapIndex(context.map, x, y)])) continue;
      const p = { x, y };
      if (chebyshev(p, context.hero) < HUNT_RULES.minHeroDistance) continue;
      if (occupiedSites.some((site) => chebyshev(p, site) < HUNT_RULES.minSiteDistance)) continue;
      out.push(p);
    }
  }
  return out;
}

/** Kampanjan paikkainstanssien sijainnit. Kiinteät karttapaikat luetaan suoraan kartalta. */
function sitePositions(state: CampaignState): MapPosition[] {
  return state.world.siteInstances.map((instance) => ({ x: instance.x, y: instance.y }));
}

function contextFor(
  state: CampaignState,
  map: WorldMapDefinition,
  start: MapPosition,
  hero: MapPosition,
  featureSites: readonly MapPosition[],
): HuntPlacementContext {
  return { map, start, sites: [...sitePositions(state), ...featureSites], hero };
}

function placeOne(
  state: CampaignState,
  map: WorldMapDefinition,
  start: MapPosition,
  id: string,
  rng: () => number,
  hero: MapPosition,
  featureSites: readonly MapPosition[],
): CampaignState {
  const candidates = huntCandidates(contextFor(state, map, start, hero, featureSites));
  // Täysi kartta ei kaada peliä: apaja vain jää tältä kerralta syntymättä.
  if (candidates.length === 0) return state;
  const pick = candidates[Math.floor(rng() * candidates.length)];
  // Harju sijoitetaan erikseen: jänisapajien määrä ei riipu lajinarvasta.
  const instance: SiteInstance = { id, kind: "hunt", x: pick.x, y: pick.y, archer: false };
  return { ...state, world: { ...state.world, siteInstances: [...state.world.siteInstances, instance] } };
}

/**
 * Apaja, jonka emäntä voi neuvoa: sankaria lähin (Chebyshev, tasapelissä tunniste), jota pelaaja ei
 * vielä tunne. null, jos kaikki apajat ovat jo tiedossa tai niitä ei ole.
 */
export function nearestUnknownHuntGround(state: CampaignState): SiteInstance | null {
  const hero = { x: state.world.x, y: state.world.y };
  const known = new Set(state.world.knownSiteIds);
  const unknown = state.world.siteInstances.filter((instance) => isHuntInstance(instance) && !known.has(instance.id));
  unknown.sort((a, b) => chebyshev(a, hero) - chebyshev(b, hero) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return unknown[0] ?? null;
}

/** Poistaa apajan kartalta ja pelaajan tiedosta. Muu tila säilyy. */
export function removeHuntGround(state: CampaignState, id: string): CampaignState {
  if (!state.world.siteInstances.some((instance) => instance.id === id && isHuntInstance(instance))) return state;
  return removeSiteInstance(state, id);
}

/** Poistaa minkä tahansa paikkainstanssin kartalta ja pelaajan tiedosta. Tutkittu maasto säilyy. */
export function removeSiteInstance(state: CampaignState, id: string): CampaignState {
  return {
    ...state,
    world: {
      ...state.world,
      siteInstances: state.world.siteInstances.filter((instance) => instance.id !== id),
      knownSiteIds: state.world.knownSiteIds.filter((siteId) => siteId !== id),
    },
  };
}

/**
 * Uuden matkan tai vanhan tallennuksen alkuapajat (2–4). Tehdään kerran: `huntCycle` asetetaan
 * nykyiseen jaksoon, joten vanha tallennus ei saa ryöppyä apajia kuluneista päivistä.
 */
export function ensureHuntGrounds(
  state: CampaignState,
  map: WorldMapDefinition = generateMap(state.world.worldSeed).map,
  start: MapPosition = generateMap(state.world.worldSeed).start,
  featureMap: WorldMapDefinition = generateMap(state.world.worldSeed).map,
): CampaignState {
  if (state.world.huntCycle >= 0) return state;
  const cycleNow = huntCycleAt(state.world.worldMinutes);
  // Kelvoton jaksokenttä mutta apajat tallessa: ei arvota uusia päällekkäin.
  if (state.world.siteInstances.some(isHuntInstance)) return { ...state, world: { ...state.world, huntCycle: cycleNow } };
  const rng = rngStream(state.world.worldSeed, "hunt-initial");
  const [lo, hi] = HUNT_RULES.initial;
  const count = lo + Math.floor(rng() * (hi - lo + 1));
  let next: CampaignState = { ...state, world: { ...state.world, huntCycle: cycleNow } };
  // Alussa sankari on aloituspaikassa; vanhassa tallennuksessa hän voi olla jo muualla.
  const hero = { x: state.world.x, y: state.world.y };
  const persistent = state.world.siteInstances.filter((instance) => !isHuntInstance(instance) && instance.kind !== "raiderCamp");
  const featureSites = placeMapFeature(state.world.worldSeed, featureMap, persistent)?.parts ?? [];
  for (let i = 1; i <= count; i++) next = placeOne(next, map, start, `${HUNT_INSTANCE_PREFIX}a${i}`, rng, hero, featureSites);
  const withEsker = placeEsker(next, "hunt-esker-initial", map, start, featureSites);
  if (!withEsker) throw new Error("Kartalla ei ole tilaa uuden matkan hirviapajalle");
  next = withEsker;
  return next;
}

/**
 * Ajan kuluessa: jokaista alkanutta 20 päivän jaksoa kohti yksi uusi jänisapaja. Yli neljän jänisapajan
 * tallennukset rajataan neljään. Harjuja ei poisteta kierrossa. Uusi apaja ei ole tunnettu.
 */
export function advanceHuntGrounds(
  state: CampaignState,
  map: WorldMapDefinition = generateMap(state.world.worldSeed).map,
  start: MapPosition = generateMap(state.world.worldSeed).start,
): CampaignState {
  if (state.world.huntCycle < 0) return state;
  const target = huntCycleAt(state.world.worldMinutes);
  let next = state;
  const hero = { x: state.world.x, y: state.world.y };
  let hunts = next.world.siteInstances.filter((site) => site.kind === "hunt");
  while (hunts.length > HUNT_RULES.maxActive) {
    next = removeHuntGround(next, hunts[0].id);
    hunts = next.world.siteInstances.filter((site) => site.kind === "hunt");
  }
  if (target <= state.world.huntCycle) return next;
  // Sama generoitu peruskartta kuin piirrossa: pihaniityt eivät saa siirtää erikoisuutta.
  const persistent = state.world.siteInstances.filter((instance) => !isHuntInstance(instance) && instance.kind !== "raiderCamp");
  const featureMap = generateMap(state.world.worldSeed).map;
  const featureSites = placeMapFeature(state.world.worldSeed, featureMap, persistent)?.parts ?? [];
  for (let cycle = state.world.huntCycle + 1; cycle <= target; cycle++) {
    hunts = next.world.siteInstances.filter((site) => site.kind === "hunt");
    if (hunts.length >= HUNT_RULES.maxActive) next = removeHuntGround(next, hunts[0].id);
    next = placeOne(next, map, start, `${HUNT_INSTANCE_PREFIX}c${cycle}`, rngStream(state.world.worldSeed, `hunt-${cycle}`), hero, featureSites);
    next = { ...next, world: { ...next.world, huntCycle: cycle } };
  }
  return next;
}

/** Harju väistää paikkoja ja karttaerikoisuuksia kuten muut apajat, mutta ei synny suolle. */
function placeEsker(
  state: CampaignState,
  id: string,
  map = generateMap(state.world.worldSeed).map,
  start = generateMap(state.world.worldSeed).start,
  featureSites: readonly MapPosition[] = placeMapFeature(state.world.worldSeed, map, state.world.siteInstances.filter((site) => !isHuntInstance(site) && site.kind !== "raiderCamp"))?.parts ?? [],
): CampaignState | null {
  const candidates = huntCandidates(contextFor(state, map, start, state.world, featureSites))
    .filter((p) => HUNT_RULES.eskerTerrains.includes(mapCell(map, p.x, p.y)!.terrainId));
  if (!candidates.length) return null;
  const pick = candidates[Math.floor(rngStream(state.world.worldSeed, `${id}-${state.world.huntCycle}`)() * candidates.length)];
  return { ...state, world: { ...state.world, siteInstances: [...state.world.siteInstances, { id, kind: "esker", ...pick, archer: false }] } };
}

/** Tietäjän tehtävä saa oman taatun uroksen apajan; tavallinen vihje käyttää olemassa olevaa harjua. */
export function revealEsker(state: CampaignState, guaranteedBull = false): CampaignState | null {
  const existing = state.world.siteInstances.find((site) => guaranteedBull ? site.id === HEALING_ESKER_ID : site.kind === "esker");
  const id = guaranteedBull ? HEALING_ESKER_ID : "hunt-esker-tip";
  const next = existing ? state : placeEsker(state, id);
  return next ? revealSiteOnMap(next, existing?.id ?? id) : null;
}

/** Kuukausivinkin lajinarpa on vakaa: keskustelun avaaminen ei anna uutta yritystä. */
export function revealHuntTip(state: CampaignState, eskerChance = 0): CampaignState | null {
  const hasEsker = state.world.siteInstances.some((site) => site.kind === "esker");
  const moon = Math.floor(state.world.worldMinutes / WORLD_MINUTES_PER_MOON);
  if (!hasEsker && rngStream(state.world.worldSeed, `hunt-tip-${moon}`)() < eskerChance) return revealEsker(state);
  const ground = nearestUnknownHuntGround(state);
  return ground ? revealSiteOnMap(state, ground.id) : null;
}

/** Sama arpa ja sijoittelun onnistuminen kuin efektissä; valinta ei lupaa puuttuvaa apajaa. */
export function huntTipAvailable(state: CampaignState, eskerChance = 0): boolean {
  return revealHuntTip(state, eskerChance) !== null;
}

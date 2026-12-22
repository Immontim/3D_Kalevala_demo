// Markkinan paikka kartalla: ilmestyy markkinan alkaessa uuteen rantaruutuun ja katoaa sen päättyessä.
import type { CampaignState, SiteInstance } from "./campaign";
import { mapIndex, type MapPosition, type WorldMapDefinition } from "./domain";
import { journeyFeature } from "./journeyFeature";
import { generateMap } from "./generator";
import { removeSiteInstance } from "./huntGrounds";
import { marketAt } from "./marketSeason";
import { MARKET_INSTANCE_ID, MARKET_PLACEMENT, chebyshev, isSeaShoreCell, rngStream, travelMinutes } from "./placement";

export const MARKET_MOVE = {
  /** Kahden ruudun väli muihin 3D-paikkoihin, myös apajiin, leireihin ja rotkoon. */
  minOtherDistance: 3,
  /** Markkina ei ilmesty sankarin silmien eteen. */
  minHeroDistance: 2,
  /** Uusi paikka on selvästi eri seudulla. Lyhyempi väli kelpaa vain, jos parempaa rantaa ei ole. */
  minMoveDistance: [8, 5, 2],
} as const;

/** Rantaruudut, joihin markkina voi nyt nousta. Lista on tyhjä vain, jos koko ranta on varattu. */
export function marketCandidates(state: CampaignState, map: WorldMapDefinition, start: MapPosition): MapPosition[] {
  const { world } = state;
  const minutes = travelMinutes(map, start);
  const feature = journeyFeature(world.worldSeed, generateMap(world.worldSeed).map, world.siteInstances);
  const others: MapPosition[] = world.siteInstances.filter(({ kind }) => kind !== "market");
  if (feature?.kind === "cave-rock") others.push(...feature.parts);
  const landmarks = feature?.parts ?? [];
  const free: MapPosition[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const p = { x, y };
      if (!isSeaShoreCell(map, x, y) || minutes[mapIndex(map, x, y)] > MARKET_PLACEMENT.maxStartMinutes) continue;
      if (chebyshev(p, world) < MARKET_MOVE.minHeroDistance) continue;
      if (others.some((other) => chebyshev(p, other) < MARKET_MOVE.minOtherDistance)) continue;
      if (landmarks.some((part) => part.x === x && part.y === y)) continue;
      free.push(p);
    }
  }
  const last = world.market;
  if (!last) return free;
  for (const distance of MARKET_MOVE.minMoveDistance) {
    const moved = free.filter((p) => chebyshev(p, last) >= distance);
    if (moved.length > 0) return moved;
  }
  return [];
}

/** Ajan kuluttua: poistaa päättyneen markkinan ja sijoittaa alkaneen. Uusi paikka ei ole pelaajan tiedossa. */
export function advanceMarket(
  state: CampaignState,
  map: WorldMapDefinition = generateMap(state.world.worldSeed).map,
  start: MapPosition = generateMap(state.world.worldSeed).start,
): CampaignState {
  const { world } = state;
  const now = marketAt(world.worldSeed, world.worldMinutes);
  const site = world.siteInstances.find(({ kind }) => kind === "market");
  // Ennen aikataulua alkanut matka: markkina jää paikalleen, jos se olisi nyt muutenkin auki.
  if (site && !world.market && now.open) return { ...state, world: { ...world, market: { round: now.round, x: site.x, y: site.y } } };
  if (site && now.open && world.market?.round === now.round) return state;
  let next = state;
  if (site) {
    next = removeSiteInstance(state, site.id);
    if (!world.market) {
      // Vanhan pysyvän markkinan varasto ei jatku ensimmäiselle aikataulun mukaiselle markkinalle.
      const { forge, traveller } = state.marketStock ?? {};
      next = { ...next, world: { ...next.world, market: { round: -1, x: site.x, y: site.y } },
        marketStock: { ...(forge && { forge }), ...(traveller && { traveller }) } };
    }
  }
  if (!now.open) return next;
  const candidates = marketCandidates(next, map, start);
  // Jos koko ranta on hetken varattu, markkina yrittää uudelleen seuraavalla askeleella.
  if (candidates.length === 0) return next;
  const { x, y } = candidates[Math.floor(rngStream(world.worldSeed, `market:${now.round}`)() * candidates.length)];
  const instance: SiteInstance = { id: MARKET_INSTANCE_ID, kind: "market", x, y, archer: false };
  return { ...next, world: { ...next.world, market: { round: now.round, x, y }, siteInstances: [...next.world.siteInstances, instance] } };
}

// Vainolaisvihjeiden pysyvä tila ja leiripaikat. Kartta ja dialogit käyttävät samoja ehtoja.
import type { CampaignState, SiteInstance } from "./campaign";
import { mapCell, mapCellTravel, mapIndex, type MapPosition, type WorldMapDefinition } from "./domain";
import { generateMap } from "./generator";
import { chebyshev, rngStream } from "./placement";
import { journeyFeature } from "./journeyFeature";
import { removeSiteInstance } from "./huntGrounds";
import { revealSiteOnMap } from "./reveal";
import { LOUHI_CAIRN_ID } from "./sites";
import { totalDays } from "./uiState";
import { COUNTERS } from "../world/registry";
import { counterValue, withCounterSet, withFlag } from "../world/state";

export { revealEsker } from "./huntGrounds";
export const FIRST_RAIDER_CAMP_ID = "raider-first";
export const SECOND_RAIDER_CAMP_ID = "raider-second";
const OLD_RAIDER_CAMP_ID = "raider-old";
const EMPTY_CAMP_CELL = "raiders.emptyCell";
export type RaiderTipNpc = "emanta" | "emanta_b" | "urho";

/** Nelisuuntaisen kuljettavan reitin pituus askelina, ei maaston aikakustannuksena. */
export function walkingDistances(map: WorldMapDefinition, from: MapPosition): number[] {
  const steps = Array<number>(map.cells.length).fill(Infinity);
  if (!mapCell(map, from.x, from.y)) return steps;
  const queue = [from];
  steps[mapIndex(map, from.x, from.y)] = 0;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const x = p.x + dx, y = p.y + dy;
      const cell = mapCell(map, x, y);
      if (!cell || !mapCellTravel(cell).passable) continue;
      const index = mapIndex(map, x, y);
      if (steps[index] !== Infinity) continue;
      steps[index] = steps[mapIndex(map, p.x, p.y)] + 1;
      queue.push({ x, y });
    }
  }
  return steps;
}

function secondSpeaker(state: CampaignState): RaiderTipNpc {
  if (!state.engine.flags["raiders.firstFromArcher"]) return "emanta";
  // Urho kertoo havainnosta vain omalla pihallaan: talon palettua tai hänen kaaduttuaan sen tietää emäntä.
  if (state.engine.flags["urho.dead"] || state.engine.flags["farmRaid.lost"]) return "emanta_b";
  return rngStream(state.world.worldSeed, "raider-second-speaker")() < 0.5 ? "emanta_b" : "urho";
}

export function raiderTipAvailable(state: CampaignState, npcId: RaiderTipNpc): boolean {
  const flags = state.engine.flags;
  if (flags["raiders.defeated"]) return false;
  // Vangin jäljiltä ei tarvitse etsiä samaa vankia uudelleen. Kumpikin emäntä osaa jatkaa.
  if (flags["raiders.firstFromPrisoner"]) return !!flags["raiders.emptyVisited"] && !flags["raiders.secondGiven"] && npcId !== "urho";
  if (!flags["rumor.heard"]) return false;
  if (!flags["raiders.firstGiven"]) return npcId !== "urho";
  return !!flags["raiders.emptyVisited"] && !flags["raiders.firstOccupied"] && !flags["raiders.secondGiven"] && npcId === secondSpeaker(state);
}

/** Ehdokaslista järjestetään 7–8 askeleen tavoitteen mukaan. Varavaihtoehto on lähin vapaa saavutettava ruutu. */
function campCandidates(state: CampaignState, from: MapPosition): MapPosition[] {
  const map = generateMap(state.world.worldSeed).map;
  const distances = walkingDistances(map, from);
  const sites = state.world.siteInstances;
  const feature = journeyFeature(state.world.worldSeed, map, sites);
  // Kartalta jo poistunut tyhjä leiri: vainolaiset eivät ole "siirtyneet" samaan paikkaan.
  const emptyCell = counterValue(state.engine, EMPTY_CAMP_CELL) - 1;
  const empty = emptyCell < 0 ? null : { x: emptyCell % map.width, y: Math.floor(emptyCell / map.width) };
  const candidates: MapPosition[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const cell = mapCell(map, x, y)!;
      if (!Number.isFinite(distances[mapIndex(map, x, y)]) || cell.siteId || cell.crossingId) continue;
      if (!["meadow", "forest", "deepForest", "rock"].includes(cell.terrainId)) continue;
      const p = { x, y };
      if (sites.some((site) => chebyshev(site, p) < 2)) continue;
      if (empty && chebyshev(empty, p) < 2) continue;
      if (feature?.parts.some((part) => chebyshev(part, p) < 2)) continue;
      candidates.push(p);
    }
  }
  const distanceFromTarget = (p: MapPosition) => {
    const n = distances[mapIndex(map, p.x, p.y)];
    return n >= 7 && n <= 8 ? 0 : Math.min(Math.abs(n - 7), Math.abs(n - 8));
  };
  candidates.sort((a, b) => distanceFromTarget(a) - distanceFromTarget(b));
  if (!candidates.length) return [];
  const best = distanceFromTarget(candidates[0]);
  return candidates.filter((p) => distanceFromTarget(p) === best);
}

/** Kerran annettu vihje ja sen arpa eivät muutu paluulla tai tallennuksen lataamisella. */
export function revealRaiderCamp(state: CampaignState, npcId: RaiderTipNpc): CampaignState | null {
  if (!raiderTipAvailable(state, npcId)) return null;
  const first = !state.engine.flags["raiders.firstGiven"];
  const archer = npcId === "emanta";
  const yard = state.world.siteInstances.find((site) => site.kind === "yard" && site.archer === archer);
  if (!yard) return null;
  const candidates = campCandidates(state, yard);
  if (!candidates.length) return null;
  const id = first ? FIRST_RAIDER_CAMP_ID : SECOND_RAIDER_CAMP_ID;
  const rng = rngStream(state.world.worldSeed, `${id}-${yard.id}`);
  const p = candidates[Math.floor(rng() * candidates.length)];
  const site: SiteInstance = { id, kind: "raiderCamp", ...p, archer: false };
  let engine = withFlag(state.engine, first ? "raiders.firstGiven" : "raiders.secondGiven", true);
  if (first) {
    engine = withFlag(engine, "raiders.firstFromArcher", archer);
    engine = withFlag(engine, "raiders.firstOccupied", rng() < 0.5);
  } else engine = withFlag(engine, "raiders.secondByUrho", npcId === "urho");
  const next = { ...state, engine, world: { ...state.world, siteInstances: [...state.world.siteInstances, site] } };
  return revealSiteOnMap(next, id);
}

/** Vanki tuntee ensin vanhan paikan, sitten vartioidun. Emännän jo arpomaa vartioitua
 * leiriä ei siirretä eikä tyhjennetä, vaan vanha nuotio saa silloin oman paikkansa. */
export function prisonerTip(state: CampaignState) {
  const f = state.engine.flags;
  if (f["raiders.defeated"]) return { siteId: LOUHI_CAIRN_ID, reply: "cairn" } as const;
  const firstFull = f["raiders.firstOccupied"];
  return f["raiders.emptyVisited"]
    ? { siteId: firstFull ? FIRST_RAIDER_CAMP_ID : SECOND_RAIDER_CAMP_ID, reply: "occupied" } as const
    : { siteId: firstFull ? OLD_RAIDER_CAMP_ID : FIRST_RAIDER_CAMP_ID, reply: "old" } as const;
}

/** Kauppias tiesi vain suunnan. Vanki tai oma käynti varmistaa, kuka rummuttaa. */
export function identifyDrummer(state: CampaignState): CampaignState {
  const engine = withFlag(state.engine, "merchant.drumOnly", false);
  return engine === state.engine ? state : { ...state, engine };
}

export function revealPrisonerTip(state: CampaignState): CampaignState | null {
  const { siteId: id } = prisonerTip(state);
  if (id === LOUHI_CAIRN_ID) return revealSiteOnMap(identifyDrummer(state), id);
  if (raiderCampGiven(state, id)) return revealSiteOnMap(state, id);
  const candidates = campCandidates(state, state.world);
  if (!candidates.length) return null;
  const rng = rngStream(state.world.worldSeed, `prisoner-${id}`);
  const site: SiteInstance = { id, kind: "raiderCamp", ...candidates[Math.floor(rng() * candidates.length)], archer: false };
  let engine = state.engine;
  if (id === OLD_RAIDER_CAMP_ID) engine = withFlag(engine, "raiders.extraEmpty", true);
  else {
    const first = id === FIRST_RAIDER_CAMP_ID;
    engine = withFlag(engine, first ? "raiders.firstGiven" : "raiders.secondGiven", true);
    engine = withFlag(engine, first ? "raiders.firstFromPrisoner" : "raiders.secondFromPrisoner", true);
  }
  return revealSiteOnMap({ ...state, engine, world: { ...state.world, siteInstances: [...state.world.siteInstances, site] } }, id);
}

/** Vihje tähän leiriin on annettu. Pitää myös sen jälkeen, kun leiri on poistunut kartalta. */
export function raiderCampGiven(state: CampaignState, siteId: string): boolean {
  if (siteId === OLD_RAIDER_CAMP_ID) return !!state.engine.flags["raiders.extraEmpty"];
  return siteId === FIRST_RAIDER_CAMP_ID ? !!state.engine.flags["raiders.firstGiven"]
    : siteId === SECOND_RAIDER_CAMP_ID && !!state.engine.flags["raiders.secondGiven"];
}

export function raiderCampOccupied(state: CampaignState, siteId: string): boolean {
  return siteId === FIRST_RAIDER_CAMP_ID ? !!state.engine.flags["raiders.firstGiven"] && !!state.engine.flags["raiders.firstOccupied"]
    : siteId === SECOND_RAIDER_CAMP_ID && !!state.engine.flags["raiders.secondGiven"];
}

export function markRaiderCampVisited(state: CampaignState, siteId: string): CampaignState {
  if (!raiderCampGiven(state, siteId) || raiderCampOccupied(state, siteId)) return state;
  const engine = withFlag(state.engine, "raiders.emptyVisited", true);
  return engine === state.engine ? state : { ...state, engine };
}

export function markRaiderCampDefeated(state: CampaignState): CampaignState {
  let engine = withFlag(state.engine, "raiders.defeated", true);
  if (engine !== state.engine) engine = withCounterSet(engine, "raiders.defeatedDay", totalDays(state.world.worldMinutes), COUNTERS["raiders.defeatedDay"].max);
  return engine === state.engine ? state : { ...state, engine };
}

/** Noitakalua kantavan ruumiin tunniste; otettu saalis kirjautuu tunnisteella `<avain>:loot`. */
export function raiderCharmKey(worldSeed: number): string {
  return `raider-charm:${worldSeed}`;
}

export function raiderCharmTaken(state: CampaignState): boolean {
  return state.world.sceneItems.takenInstanceIds.includes(`${raiderCharmKey(state.world.worldSeed)}:loot`);
}

/**
 * Loppuun käydyt vihjeleirit pois kartalta, kun pelaaja on palannut kartalle: tyhjä leiri käynnin jälkeen,
 * miehitetty vasta, kun molemmat soturit on voitettu ja noitakalu otettu. Tila päätellään tallennuksesta,
 * joten poistumistavalla ei ole väliä ja myös ennen tätä sääntöä käydyt leirit siivoutuvat.
 */
export function removeFinishedRaiderCamps(state: CampaignState): CampaignState {
  let next = state;
  for (const site of state.world.siteInstances) {
    if (site.kind !== "raiderCamp") continue;
    if (raiderCampOccupied(state, site.id)) {
      if (state.engine.flags["raiders.defeated"] && raiderCharmTaken(state)) next = removeSiteInstance(next, site.id);
    } else if (state.engine.flags["raiders.emptyVisited"]) {
      const cell = site.y * state.world.width + site.x + 1;
      next = removeSiteInstance({ ...next, engine: withCounterSet(next.engine, EMPTY_CAMP_CELL, cell, COUNTERS[EMPTY_CAMP_CELL].max) }, site.id);
    }
  }
  return next;
}

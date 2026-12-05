// Kartan paikan paljastus moottorin efektille: tunnetuksi ja ruutu ympäristöineen näkyviin.
// Puhdas moduuli. Kartta rekonstruoidaan kampanjan siemenestä.
import type { CampaignState } from "./campaign";
import { revealAround } from "./domain";
import { GENERATED_MAP_ID, generateMap } from "./generator";
import { mapSiteDefinition } from "./sites";

/** Palauttaa uuden tilan tai null, jos paikkaa ei tunneta. Jo paljastettu paikka palauttaa saman tilan. */
export function revealSiteOnMap(state: CampaignState, siteId: string): CampaignState | null {
  const site = mapSiteDefinition(siteId, state.world.siteInstances);
  if (!site || state.world.mapId !== GENERATED_MAP_ID) return null;
  const map = generateMap(state.world.worldSeed).map;
  const known = state.world.knownSiteIds.includes(siteId);
  const discovered = revealAround(map, state.world.discovered, site.position);
  const changed = !known || discovered.some((cell, i) => cell !== state.world.discovered[i]);
  if (!changed) return state;
  return {
    ...state,
    world: {
      ...state.world,
      discovered,
      knownSiteIds: known ? state.world.knownSiteIds : [...state.world.knownSiteIds, siteId],
    },
  };
}

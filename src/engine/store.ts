// 3D-puolen yksi kampanjatilan omistaja ja siihen sidottu maailmamoottori.
// Esineet, dialogi ja säännöt muuttavat tilaa vain `campaignStore().update(fn)`:n kautta.
import type { CampaignState } from "../map/campaign";
import { createCampaignStore, type CampaignStore } from "../map/campaignStore";
import { saveCampaign } from "../map/storage";
import { GAME_WORLD } from "../world/content";
import { createWorldRuntime, type WorldRuntime } from "../world/runtime";

let campaignVisit = false;

export function isCampaignVisit() { return campaignVisit; }

let store: CampaignStore | null = null;
let runtime: WorldRuntime | null = null;
let knownSiteIdsAtEntry = new Set<string>();

export function initCampaignStore(initial: CampaignState, save: (state: CampaignState) => boolean = saveCampaign, visit = false) {
  campaignVisit = visit;
  knownSiteIdsAtEntry = new Set(initial.world.knownSiteIds);
  store = createCampaignStore(initial, save);
  runtime = createWorldRuntime(store, GAME_WORLD);
  return store;
}

export function newlyKnownSceneSiteIds(): string[] {
  return campaignStore().get().world.knownSiteIds.filter((id) => !knownSiteIdsAtEntry.has(id));
}

/** Korosta vangin neuvoma paikka kartalle palattaessa myös silloin, kun se jo tunnettiin. */
export function repeatSiteHint(id: string) {
  knownSiteIdsAtEntry.delete(id);
}

export function campaignStore(): CampaignStore {
  if (!store) throw new Error("Kampanjan tilanomistajaa ei ole alustettu");
  return store;
}

export function worldRuntime(): WorldRuntime {
  if (!runtime) throw new Error("Maailmamoottoria ei ole alustettu");
  return runtime;
}

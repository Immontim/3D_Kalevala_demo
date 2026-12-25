// Matka leiristä muorin luo voiton jälkeen. Tieto tallennetaan heti, joten sivun lataus jatkaa loppukohtauksesta.
import type { SceneId } from "../app/route";
import { withFlag } from "../world/state";
import type { CampaignState } from "./campaign";
import { revealSiteOnMap } from "./reveal";
import { MUORI_SITE_ID, sceneForMapSite } from "./sites";
import { WORLD_MINUTES_PER_DAY } from "./uiState";

/** Sankari ja sisko siirtyvät muorin pihaan. null = matkalla ei ole muoria (vanha tallennus), ja loppu tulee ilman kohtausta. */
export function beginHomecoming(state: CampaignState): CampaignState | null {
  const muori = state.world.siteInstances.find(({ id }) => id === MUORI_SITE_ID);
  if (!muori) return null;
  const next: CampaignState = {
    ...state,
    engine: withFlag(state.engine, "final.homecoming", true),
    world: { ...state.world, x: muori.x, y: muori.y, worldMinutes: state.world.worldMinutes + WORLD_MINUTES_PER_DAY / 2 },
  };
  return revealSiteOnMap(next, muori.id) ?? next;
}

export function homecomingScene(state: CampaignState): { scene: SceneId; site: string } | null {
  if (state.engine.flags["final.homecoming"] !== true) return null;
  const scene = sceneForMapSite(MUORI_SITE_ID, state.world.siteInstances, state.engine.flags);
  return scene ? { scene, site: MUORI_SITE_ID } : null;
}

export function withoutHomecoming(state: CampaignState): CampaignState {
  return state.engine.flags["final.homecoming"] ? { ...state, engine: withFlag(state.engine, "final.homecoming", false) } : state;
}

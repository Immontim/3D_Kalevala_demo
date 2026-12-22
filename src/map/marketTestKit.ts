// Testien apu: siirtää matkan annettuun kohtaan ensimmäistä markkinaa.
import type { CampaignState } from "./campaign";
import { advanceMarket } from "./marketSite";
import { marketAt, type MarketRound } from "./marketSeason";
import { WORLD_MINUTES_PER_DAY } from "./uiState";

export const atDay = (state: CampaignState, day: number): CampaignState =>
  ({ ...state, world: { ...state.world, worldMinutes: day * WORLD_MINUTES_PER_DAY } });

/** Kampanja ensimmäisen markkinan valitsemana päivänä. Jos markkina on auki, se on myös kartalla. */
export function atMarket(state: CampaignState, day: (round: MarketRound) => number = ({ newsDay }) => newsDay.folk): CampaignState {
  return advanceMarket(atDay(state, day(marketAt(state.world.worldSeed, 0))));
}

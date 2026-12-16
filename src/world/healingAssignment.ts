import type { CampaignState } from "../map/campaign";
import { withFlag } from "./state";

/** Oma siemenvirta; tulos konkretisoidaan ensimmäisellä tietäjäkäynnillä. */
export function assignHealingPrices(state: CampaignState): CampaignState {
  if (state.engine.flags["healing.assigned"]) return state;
  let hash = state.world.worldSeed ^ 0x6865616c;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  const legacy = state.engine.flags["sage.healAsked"] || state.engine.flags["sage.healPaid"];
  let engine = withFlag(state.engine, "healing.assigned", true);
  engine = withFlag(engine, "healing.lakesideSalt", !legacy && ((hash ^ (hash >>> 16)) & 1) === 1);
  return { ...state, engine };
}

import type { CampaignState } from "../map/campaign";
import { counterValue, withCounterAdded, withFlag } from "./state";

/** Jo suoritetut vanhan juonen vaiheet säilyttävät tietonsa nykyisen tallennussukupolven sisällä. */
export function restoreStoryKnowledge(state: CampaignState): CampaignState {
  let engine = state.engine;
  if (engine.flags["archer.healed"] || engine.flags["archer.dead"]) {
    engine = withFlag(engine, "archer.wounded", true);
    engine = withFlag(engine, "song.heal.learned", true);
  }
  if (engine.flags["sage.offeringAsked"] || engine.flags["offering.made"] || engine.flags["song.sleep.learned"]) {
    engine = withFlag(engine, "sage.charmSeen", true);
    engine = withFlag(engine, "sage.advicePending", false);
  }
  return engine === state.engine ? state : { ...state, engine };
}

/** Kutsutaan vain kartalta oikeasti avattavan polkuväijytyksen yhteydessä, ennen tallennusta. */
export function recordAmbushEncounter(state: CampaignState): CampaignState {
  let engine = withCounterAdded(state.engine, "ambush.encounters", 1, 3);
  if (counterValue(engine, "ambush.encounters") >= 3) engine = withFlag(engine, "archer.wounded", true);
  return engine === state.engine ? state : { ...state, engine };
}

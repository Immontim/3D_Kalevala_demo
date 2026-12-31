import type { CampaignState } from "../map/campaign";
import { addCurse, DREAM_CURSES } from "../map/longEffects";
import { rngStream } from "../map/placement";
import { COUNTERS } from "./registry";
import { withCounterAdded, withFlag } from "./state";

/** Uusi malja vaihtaa aiemman sienikirouksen. Maailman siemen pitää saman yrityksen tuloksen vakaana. */
export function drinkDarkDream(state: CampaignState): CampaignState {
  const count = "dream.drinks";
  const engine = withCounterAdded(withFlag(state.engine, "dream.pending", true), count, 1, COUNTERS[count].max);
  const roll = rngStream(state.world.worldSeed, `dream:${engine.counters[count]}`)();
  const effects = state.player.effects.filter(({ id }) => !DREAM_CURSES.some((curse) => curse === id));
  return addCurse({ ...state, engine, player: { ...state.player, effects } }, DREAM_CURSES[Math.floor(roll * DREAM_CURSES.length)]);
}

/** Maine maksetaan kerran oppimisesta, ei joka taonnasta. */
export function learnPowerRune(state: CampaignState): CampaignState {
  if (state.engine.flags["dream.learned"]) return state;
  const count = "riimuseppo.praise";
  const engine = withCounterAdded(withFlag(state.engine, "dream.learned", true), count, 10, COUNTERS[count].max);
  return { ...state, engine };
}

export function hasPowerRune(state: CampaignState): boolean {
  return !!state.player.equipment.mainHand && state.player.mainHandRune === "power";
}

// Isän ruumis kotirannassa: puhdas tila, jonka kampanjan liput ja kello kertovat. Neljä yötä kodista lähdön jälkeen
// metsä on vienyt hautaamattoman, ja pihasta on siitä lähtien kaksi pysyvää versiota: hauta tai hajalleen jääneet kivet.
import { counterValue, withCounterSet, withFlag } from "../world/state";
import { WORLD_TIME_COUNTER_SCALE, worldTimeCounterMark } from "../world/conditions";
import { COUNTERS } from "../world/registry";
import type { CampaignState } from "./campaign";
import { WORLD_MINUTES_PER_DAY } from "./uiState";

/** Näin monta matkapäivää kodista lähdön jälkeen isän voi vielä saattaa. */
export const FATHER_WAITS_DAYS = 4;
export const FATHER_WAITS_MINUTES = FATHER_WAITS_DAYS * WORLD_MINUTES_PER_DAY;

/** covered = viitan alla, taken = ensimmäinen käynti katoamisen jälkeen (riekaleet), scattered = vain kivet, buried = hauta. */
export type FatherState = "covered" | "taken" | "scattered" | "buried";
export const FATHER_STATES: readonly FatherState[] = ["covered", "taken", "scattered", "buried"];

export function fatherState(state: CampaignState): FatherState {
  const { flags } = state.engine;
  if (flags["home.fatherBuried"]) return "buried";
  if (flags["home.fatherGone"]) return "scattered";
  const left = counterValue(state.engine, "home.leftAt");
  const elapsed = (worldTimeCounterMark(state.world.worldMinutes) - left + 1) / WORLD_TIME_COUNTER_SCALE;
  return left > 0 && elapsed >= FATHER_WAITS_MINUTES ? "taken" : "covered";
}

/** Savutesti (`?scene=home&father=…`): kampanja, jossa kotiranta on halutussa tilassa ja muori on antanut eväät. */
export function withFatherState(state: CampaignState, father: FatherState): CampaignState {
  const now = father === "taken" ? state.world.worldMinutes + FATHER_WAITS_MINUTES : state.world.worldMinutes;
  let engine = state.engine;
  for (const id of ["home.arrived", "home.left", "muori.burialUrged"]) engine = withFlag(engine, id, true);
  engine = withFlag(engine, "home.fatherBuried", father === "buried");
  engine = withFlag(engine, "home.fatherGone", father === "scattered");
  engine = withCounterSet(engine, "home.leftAt", worldTimeCounterMark(state.world.worldMinutes), COUNTERS["home.leftAt"].max);
  return { ...state, engine, world: { ...state.world, worldMinutes: now } };
}

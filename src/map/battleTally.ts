// Matkan taisteluluvut: kaadetut viholliset voiman ja aseen mukaan sekä poluilla pelastetut. Puhdas moduuli.
// Laskurit alkavat nollasta myös vanhassa tallennuksessa: aiempia kaatoja ei ole kirjattu mihinkään.
import { COUNTERS } from "../world/registry";
import { counterValue, withCounterAdded } from "../world/state";
import type { CampaignState } from "./campaign";

export const STRENGTHS = ["weak", "mid", "hard"] as const;
export const WEAPONS = ["sword", "spear", "axe", "bow"] as const;
export type FoeStrength = (typeof STRENGTHS)[number];
export type FoeWeapon = (typeof WEAPONS)[number];

export interface Foe { rank: number; loadout: string; axe?: unknown; leafSpear?: boolean; bowArrows?: number }

/** Soturiluokat (ambush.ts WARRIOR_CLASSES): 0–1 heikkoja, 2–3 keskitasoa, 4–5 kovia. */
export function foeStrength(rank: number): FoeStrength {
  return rank <= 1 ? "weak" : rank <= 3 ? "mid" : "hard";
}

/** Jousimiehen varamiekkaa ei lasketa miekaksi, eikä kirvesmiehen kirvestä, vaikka varustus on "sword". */
export function foeWeapon(foe: Foe): FoeWeapon {
  return foe.bowArrows ? "bow" : foe.axe ? "axe" : foe.loadout === "spear" || foe.leafSpear ? "spear" : "sword";
}

function add(state: CampaignState, amounts: Record<string, number>): CampaignState {
  let engine = state.engine;
  for (const [id, n] of Object.entries(amounts)) engine = withCounterAdded(engine, id, n, COUNTERS[id].max);
  return engine === state.engine ? state : { ...state, engine };
}

export function recordDefeat(state: CampaignState, foe: Foe): CampaignState {
  return add(state, { [`defeated.${foeStrength(foe.rank)}`]: 1, [`defeated.${foeWeapon(foe)}`]: 1 });
}

export function recordRescue(state: CampaignState, traders: number, travellers: number): CampaignState {
  return add(state, { "rescued.traders": traders, "rescued.travellers": travellers });
}

export interface BattleTally {
  total: number;
  strength: Record<FoeStrength, number>;
  weapon: Record<FoeWeapon, number>;
  traders: number;
  travellers: number;
}

export function battleTally({ engine }: Pick<CampaignState, "engine">): BattleTally {
  const read = <T extends string>(ids: readonly T[]) =>
    Object.fromEntries(ids.map((id) => [id, counterValue(engine, `defeated.${id}`)])) as Record<T, number>;
  const strength = read(STRENGTHS);
  return {
    total: strength.weak + strength.mid + strength.hard, strength, weapon: read(WEAPONS),
    traders: counterValue(engine, "rescued.traders"), travellers: counterValue(engine, "rescued.travellers"),
  };
}

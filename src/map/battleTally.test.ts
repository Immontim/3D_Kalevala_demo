import { describe, expect, it } from "vitest";
import { ambushRoster, WARRIOR_CLASSES } from "../ambush";
import { CAMP_GROUPS } from "../finalCamp";
import { parseEngineState } from "../world/state";
import { battleTally, foeStrength, recordDefeat, recordRescue } from "./battleTally";
import { newCampaign } from "./storage";

describe("matkan taisteluluvut", () => {
  it("luokat jakautuvat heikkoihin, keskitasoisiin ja koviin", () => {
    expect(WARRIOR_CLASSES.map((_, rank) => foeStrength(rank))).toEqual(["weak", "weak", "mid", "mid", "hard", "hard"]);
  });

  it("jokainen kaato lasketaan kerran voiman ja kerran aseen mukaan", () => {
    let state = newCampaign(3);
    for (const foe of Object.values(CAMP_GROUPS).flat()) state = recordDefeat(state, foe);
    expect(battleTally(state)).toMatchObject({
      total: 7, strength: { weak: 0, mid: 3, hard: 4 }, weapon: { sword: 3, spear: 1, axe: 2, bow: 1 },
    });
  });

  it("väijytysten soturit löytävät paikkansa kaikilla tasoilla", () => {
    let state = newCampaign(3), count = 0;
    for (let level = 1; level <= 8; level++) for (let seed = 0; seed < 20; seed++) {
      for (const foe of ambushRoster(seed, level)) { state = recordDefeat(state, foe); count++; }
    }
    const { total, weapon } = battleTally(state);
    expect(total).toBe(count);
    expect(Object.values(weapon).reduce((a, b) => a + b, 0)).toBe(count);
  });

  it("pelastetut kertyvät erikseen, ja luvut säilyvät tallennuksessa", () => {
    const state = recordRescue(recordRescue(newCampaign(3), 1, 0), 0, 2);
    expect(battleTally({ engine: parseEngineState(JSON.parse(JSON.stringify(state.engine))) })).toMatchObject({ total: 0, traders: 1, travellers: 2 });
    expect(recordRescue(state, 0, 0)).toBe(state);
  });
});

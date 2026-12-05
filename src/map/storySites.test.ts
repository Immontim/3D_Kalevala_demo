import { describe, expect, it } from "vitest";
import { parseCampaign, serializeCampaign } from "./campaign";
import { generateMap } from "./generator";
import { newCampaign } from "./storage";
import {
  FIRST_RAIDER_CAMP_ID, SECOND_RAIDER_CAMP_ID, markRaiderCampDefeated, markRaiderCampVisited,
  raiderCampOccupied, raiderTipAvailable, revealRaiderCamp, walkingDistances,
} from "./storySites";

const heard = (seed: number) => {
  const state = newCampaign(seed);
  return { ...state, engine: { ...state.engine, flags: { ...state.engine.flags, "rumor.heard": true } } };
};

describe("vainolaisten vihjeleirit", () => {
  it("300 siementä: kummankin emännän vihje on 7–8 kuljettavan askeleen päässä ja pysyy tallessa", () => {
    let occupied = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const state = heard(seed);
      const map = generateMap(seed).map;
      for (const npc of ["emanta", "emanta_b"] as const) {
        const next = revealRaiderCamp(state, npc)!;
        expect(next, `${seed} ${npc}`).not.toBeNull();
        // Sijoittelu katetaan kaikilla siemenillä, saman syötteen uusinta pienellä otoksella.
        if (seed <= 5) expect(revealRaiderCamp(state, npc)).toEqual(next);
        const site = next.world.siteInstances.find((s) => s.id === FIRST_RAIDER_CAMP_ID)!;
        const yard = state.world.siteInstances.find((s) => s.kind === "yard" && s.archer === (npc === "emanta"))!;
        expect([7, 8], `${seed} ${npc}`).toContain(walkingDistances(map, yard)[site.y * 30 + site.x]);
        expect(next.world.knownSiteIds).toContain(FIRST_RAIDER_CAMP_ID);
        expect(raiderTipAvailable(next, npc)).toBe(false);
        if (raiderCampOccupied(next, FIRST_RAIDER_CAMP_ID)) occupied++;
        const loaded = parseCampaign(serializeCampaign(next));
        expect(loaded?.world.siteInstances).toEqual(next.world.siteInstances);
        expect(loaded?.engine.flags).toEqual(next.engine.flags);
      }
    }
    expect(occupied).toBeGreaterThan(240);
    expect(occupied).toBeLessThan(360);
  }, 90_000); // 600 leirisijoitusta sekä tallennusten tarkistus myös CI:n rinnakkaiskuormassa.

  it("tyhjä leiri avaa vain toisen pihan valitun tietolähteen; toinen leiri on varmasti miehitetty", () => {
    let emantaCount = 0, urhoCount = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const initial = heard(seed);
      const map = generateMap(seed).map;
      for (const npc of ["emanta", "emanta_b"] as const) {
        let state = revealRaiderCamp(initial, npc)!;
        if (raiderCampOccupied(state, FIRST_RAIDER_CAMP_ID)) continue;
        expect(["emanta", "emanta_b", "urho"].some((id) => raiderTipAvailable(state, id as typeof npc))).toBe(false);
        state = markRaiderCampVisited(state, FIRST_RAIDER_CAMP_ID);
        const speakers = (["emanta", "emanta_b", "urho"] as const).filter((id) => raiderTipAvailable(state, id));
        expect(speakers).toHaveLength(1);
        expect(speakers[0]).not.toBe(npc);
        if (npc === "emanta_b") expect(speakers).toEqual(["emanta"]);
        else if (speakers[0] === "urho") urhoCount++; else emantaCount++;
        const next = revealRaiderCamp(state, speakers[0])!;
        expect(raiderCampOccupied(next, SECOND_RAIDER_CAMP_ID)).toBe(true);
        const site = next.world.siteInstances.find((s) => s.id === SECOND_RAIDER_CAMP_ID)!;
        const yard = state.world.siteInstances.find((s) => s.kind === "yard" && s.archer === (speakers[0] === "emanta"))!;
        expect([7, 8], `${seed} ${npc}`).toContain(walkingDistances(map, yard)[site.y * 30 + site.x]);
        const won = markRaiderCampDefeated(next);
        expect(won.engine.flags["campaign.won"]).toBeUndefined();
        expect(raiderCampOccupied(won, SECOND_RAIDER_CAMP_ID)).toBe(true);
        expect(raiderTipAvailable(won, speakers[0])).toBe(false);
      }
    }
    expect(emantaCount).toBeGreaterThan(15);
    expect(urhoCount).toBeGreaterThan(15);
  }, 60_000);
});

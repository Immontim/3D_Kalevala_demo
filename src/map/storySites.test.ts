import { describe, expect, it } from "vitest";
import { parseCampaign, serializeCampaign, tryTakeSceneItem, type CampaignState } from "./campaign";
import { generateMap } from "./generator";
import { chebyshev } from "./placement";
import { newCampaign } from "./storage";
import {
  FIRST_RAIDER_CAMP_ID, SECOND_RAIDER_CAMP_ID, markRaiderCampDefeated, markRaiderCampVisited,
  raiderCampGiven, raiderCampOccupied, raiderCharmKey, raiderTipAvailable, removeFinishedRaiderCamps, revealRaiderCamp,
  walkingDistances,
} from "./storySites";

const heard = (seed: number) => {
  const state = newCampaign(seed);
  return { ...state, engine: { ...state.engine, flags: { ...state.engine.flags, "rumor.heard": true } } };
};

describe("vainolaisten vihjeleirit", () => {
  it("300 siementä: kummankin emännän vihje on 7–8 kuljettavan askeleen päässä ja pysyy tallessa", () => {
    let occupied = 0, fallback = 0;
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
        // Ahtaalla pihalla leiri menee lähimpään vapaaseen ruutuun. Näin käy noin kerran 2 800 vihjeestä.
        const steps = walkingDistances(map, yard)[site.y * 30 + site.x];
        if (steps !== 7 && steps !== 8) fallback++;
        expect(steps, `${seed} ${npc}`).toBeGreaterThanOrEqual(4);
        expect(steps, `${seed} ${npc}`).toBeLessThanOrEqual(11);
        expect(next.world.knownSiteIds).toContain(FIRST_RAIDER_CAMP_ID);
        expect(raiderTipAvailable(next, npc)).toBe(false);
        if (raiderCampOccupied(next, FIRST_RAIDER_CAMP_ID)) occupied++;
        const loaded = parseCampaign(serializeCampaign(next));
        expect(loaded?.world.siteInstances).toEqual(next.world.siteInstances);
        expect(loaded?.engine.flags).toEqual(next.engine.flags);
      }
    }
    expect(fallback).toBeLessThanOrEqual(3);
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

  const campIds = (state: CampaignState) => state.world.siteInstances.filter((s) => s.kind === "raiderCamp").map((s) => s.id);
  const takeCharm = (state: CampaignState, siteId: string) => {
    const result = tryTakeSceneItem(state, {
      instanceId: `${raiderCharmKey(state.world.worldSeed)}:loot`, siteId, itemId: "pohja_charm", quantity: 1, takeMode: "allowed",
    });
    expect(result.status).toBe("taken");
    return result.state;
  };
  const firstCamp = (occupied: boolean, npc: "emanta" | "emanta_b" = "emanta") => {
    for (let seed = 1; ; seed++) {
      const state = revealRaiderCamp(heard(seed), npc)!;
      if (raiderCampOccupied(state, FIRST_RAIDER_CAMP_ID) === occupied) return state;
    }
  };

  it("tyhjä leiri poistuu kartalta vasta käynnin jälkeen, ja juoni jatkuu", () => {
    const given = firstCamp(false);
    expect(removeFinishedRaiderCamps(given)).toBe(given);
    const left = removeFinishedRaiderCamps(markRaiderCampVisited(given, FIRST_RAIDER_CAMP_ID));
    expect(campIds(left)).toEqual([]);
    expect(left.world.knownSiteIds).not.toContain(FIRST_RAIDER_CAMP_ID);
    expect(left.world.discovered).toEqual(given.world.discovered);
    expect(raiderCampGiven(left, FIRST_RAIDER_CAMP_ID)).toBe(true);
    expect(removeFinishedRaiderCamps(left)).toBe(left);
    const loaded = parseCampaign(serializeCampaign(left))!;
    expect(loaded.engine).toEqual(left.engine);
    expect((["emanta", "emanta_b", "urho"] as const).filter((id) => raiderTipAvailable(loaded, id))).toHaveLength(1);
  });

  it("täysi leiri pysyy kartalla, kunnes molemmat soturit on voitettu ja noitakalu otettu", () => {
    const given = firstCamp(true);
    expect(campIds(removeFinishedRaiderCamps(markRaiderCampVisited(given, FIRST_RAIDER_CAMP_ID)))).toEqual([FIRST_RAIDER_CAMP_ID]);
    const won = markRaiderCampDefeated(given);
    expect(removeFinishedRaiderCamps(won)).toBe(won);
    const done = removeFinishedRaiderCamps(takeCharm(won, FIRST_RAIDER_CAMP_ID));
    expect(campIds(done)).toEqual([]);
    expect(done.world.knownSiteIds).not.toContain(FIRST_RAIDER_CAMP_ID);
    expect(done.player.inventory.stacks.some((s) => s.itemId === "pohja_charm")).toBe(true);
  });

  it("toinen leiri ei tule poistuneen tyhjän leirin paikalle ja poistuu samalla ehdolla", () => {
    let checked = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const given = revealRaiderCamp(heard(seed), "emanta")!;
      if (raiderCampOccupied(given, FIRST_RAIDER_CAMP_ID)) continue;
      const old = given.world.siteInstances.find((s) => s.id === FIRST_RAIDER_CAMP_ID)!;
      const left = removeFinishedRaiderCamps(markRaiderCampVisited(given, FIRST_RAIDER_CAMP_ID));
      const npc = (["emanta_b", "urho"] as const).find((id) => raiderTipAvailable(left, id))!;
      const second = revealRaiderCamp(left, npc)!;
      const site = second.world.siteInstances.find((s) => s.id === SECOND_RAIDER_CAMP_ID)!;
      expect(chebyshev(old, site), `${seed}`).toBeGreaterThanOrEqual(2);
      expect(removeFinishedRaiderCamps(second)).toBe(second);
      const won = markRaiderCampDefeated(second);
      expect(campIds(removeFinishedRaiderCamps(won))).toEqual([SECOND_RAIDER_CAMP_ID]);
      expect(campIds(removeFinishedRaiderCamps(takeCharm(won, SECOND_RAIDER_CAMP_ID)))).toEqual([]);
      checked++;
    }
    expect(checked).toBeGreaterThan(15);
  }, 60_000);
});

import { describe, expect, it } from "vitest";
import { createCampaign, parseCampaign, serializeCampaign } from "./map/campaign";
import { createCampaignStore } from "./map/campaignStore";
import { withFlag } from "./world/state";
import { allocatePoints, gainXp, heroStats, LEVEL_XP, rewardOnce, visitSite } from "./progression";

describe("Sankarin kehitys", () => {
  it("antaa tason rajalla aina yhden uuden pisteen ja säilyttää ylijäämän", () => {
    expect(LEVEL_XP).toEqual([0, 200, 480, 840, 1300, 1860, 2500, 3240]);
    for (const [index, threshold] of LEVEL_XP.entries()) {
      if (index > 0) expect(heroStats(gainXp(createCampaign(), threshold - 1).player).level).toBe(index);
      const { player } = gainXp(createCampaign(), threshold + 7);
      expect(heroStats(player)).toMatchObject({
        level: index + 1, hp: 80 + index * 6, stamina: 75 + index * 5,
        freePoints: index, xpInLevel: 7, initialSongPower: 0,
      });
    }
    expect(heroStats(gainXp(createCampaign(), 9999).player)).toMatchObject({ level: 8, freePoints: 7, xpRequired: 0 });
  });

  it("lukitsee vahvistetun osan ja antaa käyttää loput myöhemmällä käynnillä", () => {
    const state = allocatePoints(gainXp(createCampaign(), 1300), { strength: 1, resilience: 1, will: 0 });
    const loaded = parseCampaign(serializeCampaign(state))!;
    expect(heroStats(loaded.player)).toMatchObject({ freePoints: 2, hp: 107, weaponMultiplier: 1.04 });
    for (const strength of [-1, 0.5, 3, NaN]) {
      expect(allocatePoints(loaded, { strength, resilience: 0, will: 0 })).toBe(loaded);
    }
    const spent = allocatePoints(loaded, { strength: 0, resilience: 0, will: 2 });
    expect(heroStats(spent.player)).toMatchObject({ freePoints: 0, initialSongPower: 10 });
    expect(heroStats(state.player).freePoints).toBe(2);
    expect(parseCampaign({ ...spent, player: { ...spent.player, xp: 0 } })).toBeNull();
  });

  it("pitää kaikki kolme erikoistumista sovituissa rajoissa", () => {
    const max = gainXp(createCampaign(), 3240);
    const build = (strength: number, resilience: number, will: number) =>
      heroStats(allocatePoints(max, { strength, resilience, will }).player);
    expect(build(7, 0, 0).weaponMultiplier).toBeCloseTo(1.28);
    expect(build(0, 7, 0).hp).toBe(148);
    expect(build(0, 7, 0).regenMultiplier).toBeCloseTo(1.28);
    expect(build(0, 0, 7).initialSongPower).toBe(35);
    expect(build(0, 0, 7).songEffectMultiplier).toBeCloseTo(1.28);
    expect(build(0, 0, 7).songGainMultiplier).toBeCloseTo(1.56);
  });

  it("palkitsee erilliset pihat ja vain ensimmäisen apajan lajeittain", () => {
    let state = createCampaign();
    for (const id of ["yard", "yard-b", "yard"]) state = visitSite(state, "yard", id);
    for (const id of ["hunt-1", "hunt-2"]) state = visitSite(state, "wilds", id);
    state = visitSite(state, "esker", "hunt-healing");
    expect(visitSite(state, "ambush", "trader-19-n")).toBe(state);
    expect(state.player.xp).toBe(85);
  });

  it("tallentaa kertapalkinnon vain onnistuneen tapahtuman yhteydessä", () => {
    let writable = false;
    const store = createCampaignStore(createCampaign(), () => writable);
    const heal = () => store.update(s => ({ ...s, engine: withFlag(s.engine, "archer.healed", true) }));
    expect(heal().ok).toBe(false);
    expect(store.get().player.xp).toBe(0);
    writable = true;
    heal();
    heal();
    store.update(s => rewardOnce(s, "trade", 10));
    store.update(s => ({ ...s, engine: withFlag(s.engine, "smithy.tradeMade", true) }));
    expect(store.get().player.xp).toBe(85);
  });
});

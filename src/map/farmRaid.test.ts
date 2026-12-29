import { describe, expect, it } from "vitest";
import { GAME_WORLD } from "../world/content";
import { questJournalEntries } from "../world/questJournal";
import { createWorldRuntime } from "../world/runtime";
import { counterValue, withFlag } from "../world/state";
import { createCampaignStore } from "./campaignStore";
import { parseCampaign, serializeCampaign, type CampaignState } from "./campaign";
import { applyDefeat, rescuers, wakeSite } from "./defeat";
import {
  FARM_RAID, advanceFarmRaid, farmRaidPhase, loseFarm, markDefenderFallen, markFarmVisited, markRaidFought, markRaidWon, raidFarm, raiderCount,
} from "./farmRaid";
import { newCampaign as createCampaign } from "./storage";
import { markRaiderCampDefeated, raiderTipAvailable } from "./storySites";
import { WORLD_MINUTES_PER_DAY, totalDays } from "./uiState";

/** Kartan luonti on testin hitain osa: sama siemen luodaan kerran. */
const campaigns = new Map<number, CampaignState>();
const newCampaign = (seed: number) => {
  if (!campaigns.has(seed)) campaigns.set(seed, createCampaign(seed));
  return campaigns.get(seed)!;
};
const flag = (state: CampaignState, ...ids: string[]) =>
  ids.reduce((s, id) => ({ ...s, engine: withFlag(s.engine, id, true) }), state);
const onDay = (state: CampaignState, day: number): CampaignState => {
  const now = totalDays(state.world.worldMinutes);
  return { ...state, world: { ...state.world, worldMinutes: state.world.worldMinutes + (day - now) * WORLD_MINUTES_PER_DAY } };
};
/** Matka päivä kerrallaan; leiri kaatuu annettuna päivänä. Palauttaa hyökkäyksen alkupäivän (0 = ei tullut). */
function journey(seed: number, clearedOn: number | null, until: number, visited = true) {
  let state = newCampaign(seed);
  if (visited) state = markFarmVisited(state);
  let began = 0;
  for (let day = 1; day <= until; day++) {
    state = onDay(state, day);
    if (day === clearedOn) state = markRaiderCampDefeated(state);
    state = advanceFarmRaid(state);
    if (!began && state.engine.flags["farmRaid.begun"]) began = day;
  }
  return { state, began };
}
const attacked = (sword = false) => {
  for (let seed = 1; ; seed++) {
    const { state, began } = journey(seed, null, 15);
    if (began && farmRaidPhase(state) === "attack") return sword ? flag(state, "urho.swordGiven") : state;
  }
};

describe("maatilan hyökkäyksen aikataulu", () => {
  // Ensimmäinen rivi luo 250 karttaa välimuistiin, mikä voi kestää CI:ssä yli viisi sekuntia.
  it.each([[5, 0], [8, 0], [9, 1], [12, 1], [null, 2]] as const)("leiri voitettu päivänä %s: rivi %i", (cleared, row) => {
    const tier = FARM_RAID.tiers[row];
    let count = 0;
    const n = 250, sizes = new Set<number>();
    for (let seed = 1; seed <= n; seed++) {
      const { state, began } = journey(seed, cleared, 16);
      if (!began) continue;
      count++;
      sizes.add(raiderCount(state));
      expect(began).toBeGreaterThanOrEqual(tier.start[0]);
      expect(began).toBeLessThanOrEqual(tier.start[1]);
      expect(raiderCount(state)).toBeGreaterThanOrEqual(tier.raiders[0]);
      expect(raiderCount(state)).toBeLessThanOrEqual(tier.raiders[1]);
    }
    expect(Math.abs(count / n - tier.chance)).toBeLessThan(0.1);
    expect(sizes.size).toBe(tier.raiders[1] - tier.raiders[0] + 1);
  }, 30_000);

  it("kestää neljä päivää ja polttaa sitten talon", () => {
    let state = attacked();
    const start = counterValue(state.engine, "farmRaid.startDay");
    state = advanceFarmRaid(onDay(state, start + 3));
    expect(farmRaidPhase(state)).toBe("attack");
    state = advanceFarmRaid(onDay(state, start + 4));
    expect(farmRaidPhase(state)).toBe("lost");
    expect(advanceFarmRaid(onDay(state, start + 30))).toEqual(onDay(state, start + 30));
  });

  it("ei ala ennen kuin pelaaja on käynyt talossa, ja alkaa vasta käyntiä seuraavana päivänä", () => {
    let hits = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let { state } = journey(seed, null, 25, false);
      expect(farmRaidPhase(state)).toBe("peace");
      if (!state.engine.flags["farmRaid.coming"]) continue;
      hits++;
      state = advanceFarmRaid(markFarmVisited(state));
      expect(farmRaidPhase(state)).toBe("peace");
      expect(farmRaidPhase(advanceFarmRaid(onDay(state, 26)))).toBe("attack");
    }
    expect(hits).toBeGreaterThan(10);
  });

  it("arpa heitetään vain kerran, ja tila säilyy tallennuksessa", () => {
    const { state } = journey(3, null, 13);
    expect(state.engine.flags["farmRaid.decided"]).toBe(true);
    expect(advanceFarmRaid(state)).toBe(state);
    expect(parseCampaign(serializeCampaign(state))?.engine).toEqual(state.engine);
  });

  it("vanha tallennus, jossa leiri on jo voitettu, saa arvan nyt ja hyökkäyksen aikaisintaan huomenna", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = advanceFarmRaid(flag(onDay(newCampaign(seed), 30), "raiders.defeated", "emanta_b.met"));
      expect(farmRaidPhase(state)).toBe("peace");
      if (state.engine.flags["farmRaid.coming"]) expect(counterValue(state.engine, "farmRaid.startDay")).toBe(31);
    }
  });
});

describe("maatilan kohtalo", () => {
  it("miekan saanut urho selviää poltosta, miekaton ei; isäntä kaatuu aina", () => {
    for (const sword of [false, true]) {
      const { flags } = loseFarm(attacked(sword)).engine;
      expect(!!flags["urho.dead"]).toBe(!sword);
      expect(flags["isanta.dead"]).toBe(true);
    }
    expect(loseFarm(markDefenderFallen(attacked(true), "urho")).engine.flags["urho.dead"]).toBe(true);
  });

  it("lähtö kesken taistelun menettää talon, voitto pelastaa sen pysyvästi", () => {
    const fought = markRaidFought(attacked(true));
    expect(farmRaidPhase(advanceFarmRaid(fought))).toBe("lost");
    const won = markRaidWon(markDefenderFallen(fought, "isanta"));
    expect(farmRaidPhase(advanceFarmRaid(onDay(won, 60)))).toBe("won");
    expect(won.engine.flags["urho.dead"]).toBeUndefined();
  });

  it("palanut tai hyökkäyksen kohteena oleva talo ei ole herätyspaikka, vaan jousineidon talo", () => {
    const base = attacked(true);
    const farm = raidFarm(base)!;
    const near = { ...base, world: { ...base.world, x: farm.x, y: farm.y, knownSiteIds: [...base.world.knownSiteIds, farm.id] } };
    for (const state of [near, loseFarm(near)]) expect(wakeSite(state)).toMatchObject({ kind: "yard", archer: true });
    expect(wakeSite(markRaidWon(near))?.id).toBe(farm.id);
    const next = applyDefeat(markRaidFought(near), { cause: "farm", rolls: [0, 0] })!;
    expect(farmRaidPhase(next)).toBe("lost");
    expect(next.wake?.story).toBe("farmHunters");
    expect(parseCampaign(serializeCampaign(next))?.wake).toEqual(next.wake);
  });

  it("kaatunut urho ei tule kantamaan sankaria", () => {
    const state = attacked(true);
    expect(rescuers(state, "path")).toContain("urho");
    expect(rescuers(markDefenderFallen(state, "urho"), "path")).not.toContain("urho");
  });
});

describe("hyökkäyksen puheet ja päätarina", () => {
  const open = (state: CampaignState, npc: string) => {
    const runtime = createWorldRuntime(createCampaignStore(state, () => true), GAME_WORLD);
    return { runtime, active: runtime.startDialogue("yard", npc)! };
  };
  const node = (state: CampaignState, npc: string) => open(state, npc).active.view.nodeId;

  it("jokainen kohtalo avaa oman tervehdyksensä", () => {
    const won = markRaidWon(attacked(true)), lost = loseFarm(attacked(true));
    expect(node(won, "emanta_b")).toBe("raidSaved");
    expect(node(won, "urho")).toBe("saved");
    expect(node(won, "isanta")).toBe("saved");
    expect(node(markDefenderFallen(won, "urho"), "isanta")).toBe("mourning");
    expect(node(markDefenderFallen(won, "isanta"), "urho")).toBe("savedMourning");
    expect(node(markDefenderFallen(won, "isanta"), "emanta_b")).toBe("raidMourned");
    expect(node(lost, "urho")).toBe("ruins");
    expect(node(lost, "emanta_b")).toBe("refugee");
    expect(node(newCampaign(1), "isanta")).toBe("greet");
  });

  it("pakolaisemäntä kertoo, kuka selvisi", () => {
    for (const [sword, choice, next] of [[true, "ask-raid-urho", "raidUrhoLives"], [false, "ask-raid", "raidBothDied"]] as const) {
      const { runtime, active } = open(loseFarm(attacked(sword)), "emanta_b");
      expect(active.view.choices.map(({ id }) => id).filter((id) => id.startsWith("ask-raid"))).toEqual([choice]);
      const result = runtime.choose(active, choice);
      expect(result.saved && result.next?.view.nodeId).toBe(next);
    }
  });

  it("toisen leirin vihjeen saa aina poltetun talon emännältä, ei raunioille jääneeltä urholta", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const state = loseFarm(flag(newCampaign(seed), "urho.swordGiven", "rumor.heard", "raiders.firstGiven", "raiders.firstFromArcher", "raiders.emptyVisited"));
      const speakers = (["emanta", "emanta_b", "urho"] as const).filter((id) => raiderTipAvailable(state, id));
      expect(speakers, String(seed)).toEqual(["emanta_b"]);
    }
  });

  it("tehtäväloki näyttää savun vain hyökkäyksen ajan", () => {
    const entry = (state: CampaignState) => questJournalEntries(state, "fi").some(({ id }) => id === "farm-raid");
    const state = attacked();
    expect(entry(newCampaign(1))).toBe(false);
    expect(entry(state)).toBe(true);
    expect(entry(markRaidWon(state))).toBe(false);
    expect(entry(loseFarm(state))).toBe(false);
  });
});

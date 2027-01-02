import { describe, expect, it } from "vitest";
import { finnishText } from "../i18n";
import { haggleAcceptanceChance } from "../marketTrade";
import { createCampaign, itemCount, taggedItemCount, tryAddItem, type CampaignState } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { GENERATED_MAP_ID, generateMap } from "../map/generator";
import { addCurse } from "../map/longEffects";
import { newSiteInstances } from "../map/siteInstances";
import { OFFERING_CAIRN_ID } from "../map/sites";
import { REPUTATION_EN, REPUTATION_FI } from "../reputationText";
import { GAME_WORLD } from "./content";
import { questJournalEntries } from "./questJournal";
import { COUNTERS, FLAGS } from "./registry";
import { BLOODSTAINED_AT, REPUTATION, STORY_DEEDS, haggleBonus, recordDeed, reputation, surrenderBonus, type Reputation } from "./reputation";
import { createWorldRuntime } from "./runtime";
import { parseEngineState, withFlag } from "./state";

const having = (values: Partial<Record<Reputation, number>>, state = createCampaign()): CampaignState => ({
  ...state, engine: { ...state.engine, counters: { ...state.engine.counters,
    ...Object.fromEntries(Object.entries(values).map(([of, n]) => [REPUTATION[of as Reputation], n])) } },
});

describe("maineet", () => {
  it("laskurit ja juoniliput ovat rekisterissä, ja maine säilyy tallennuksessa", () => {
    for (const id of Object.values(REPUTATION)) expect(COUNTERS[id]?.max).toBe(100);
    for (const flag of Object.keys(STORY_DEEDS)) expect(FLAGS[flag], flag).toBeDefined();
    const { engine } = recordDeed(createCampaign(), "mooseHunted");
    expect(parseEngineState(engine)).toEqual(engine);
  });

  it("maine pysyy välillä 0–100, eikä nolla kertaa muuta tilaa", () => {
    const start = createCampaign();
    expect(recordDeed(start, "travellerRescued", 0)).toBe(start);
    expect(reputation(recordDeed(start, "travellerRescued", 50), "warrior")).toBe(100);
    expect(recordDeed(start, "bloodAtoned")).toBe(start);
    expect(reputation(recordDeed(having({ bloodthirst: 100 }), "bloodAtoned"), "bloodthirst")).toBe(0);
  });

  it("juoniteko kirjataan kerran samassa tallennuksessa kuin lippu", () => {
    let saves = 0;
    const store = createCampaignStore(createCampaign(), () => { saves++; return true; });
    const set = (flag: string) => store.update((s) => ({ ...s, engine: withFlag(s.engine, flag, true) }));
    set("farmRaid.won");
    expect([saves, reputation(store.get(), "warrior")]).toEqual([1, 15]);
    set("farmRaid.won");
    set("archer.healed");
    set("rotko.bearSlain");
    expect(reputation(store.get(), "warrior")).toBe(15);
    expect(reputation(store.get(), "mercy")).toBe(10);
    expect(reputation(store.get(), "hunter")).toBe(15);
  });

  it.each([[0, 0], [20, 10], [40, 20], [100, 20]])("soturimaine %i lisää antautumista %i", (warrior, bonus) => {
    expect(surrenderBonus(having({ warrior, bloodthirst: 90 }))).toBe(bonus);
  });

  it.each([[0, 0, 0], [10, 0, 0.05], [100, 0, 0.1], [30, 30, 0], [0, 20, -0.1], [0, 100, -0.2]])(
    "tinkiminen: soturimaine %i, verenhimo %i → %d", (warrior, bloodthirst, bonus) => {
      const state = having({ warrior, bloodthirst });
      expect(haggleBonus(state)).toBeCloseTo(bonus);
      expect(haggleAcceptanceChance(state, () => 0)).toBeCloseTo(0.5 + bonus);
    });

  it("tinkiminen ei ole koskaan varmaa", () => {
    let state = having({ warrior: 100 });
    for (const flag of ["archer.healed", "smithy.tradeMade", "offering.made", "merchant.meatGift", "travellers.goodwill"]) {
      state = { ...state, engine: withFlag(state.engine, flag, true) };
    }
    expect(haggleAcceptanceChance(state, () => 1)).toBe(0.95);
  });
});

describe("verenhimo ja tietäjät", () => {
  const SAGES = [["lakeside", "tietaja", null], ["sagehome", "runolaulaja", null], ["sagehome", "runolaulaja", "stones"]] as const;

  function setup(bloodthirst: number, asked = false) {
    const { map, start } = generateMap(1);
    const campaign = createCampaign({
      mapId: GENERATED_MAP_ID, width: map.width, height: map.height, ...start, worldSeed: 1, siteInstances: newSiteInstances(1, map, start),
    });
    const store = createCampaignStore(having({ bloodthirst }, campaign), () => true);
    store.update((s) => {
      let { inventory } = s.player;
      for (const id of ["salt_pouch", "bronze_ring"] as const) inventory = tryAddItem(inventory, id, 1)!;
      inventory = tryAddItem(inventory, "hare_meat", 2)!;
      const engine = withFlag(s.engine, "blood.atonementAsked", asked);
      return addCurse({ ...s, engine, player: { ...s.player, inventory } }, "pohja_breath");
    });
    const runtime = createWorldRuntime(store, GAME_WORLD);
    return { store, runtime };
  }

  it.each(SAGES)("%s/%s/%s neuvoo sovitusuhrin ja evää kirouksen poiston vasta rajalla", (scene, npc, place) => {
    const clean = setup(BLOODSTAINED_AT - 10).runtime.startDialogue(scene, npc, place)!;
    expect(clean.view.nodeId).not.toBe("bloodSense");
    expect(clean.view.choices.map((c) => c.id)).toContain("ask-lift-curse");

    const { store, runtime } = setup(BLOODSTAINED_AT);
    const talk = runtime.startDialogue(scene, npc, place)!;
    expect(talk.view.nodeId).toBe("bloodSense");
    const asked = runtime.choose(talk, "ask-atonement");
    expect(asked.saved && asked.next?.view.nodeId).toBe("bloodAtone");
    expect(store.get().world.knownSiteIds).toContain(OFFERING_CAIRN_ID);
    expect(questJournalEntries(store.get(), "fi").find((e) => e.id === "blood-atonement")?.site?.id).toBe(OFFERING_CAIRN_ID);

    const again = runtime.startDialogue(scene, npc, place)!;
    const curses = again.view.choices.map((c) => c.id).filter((id) => id.startsWith("ask-lift-curse"));
    expect(curses).toEqual(["ask-lift-curse-stained"]);
    const refused = runtime.choose(again, curses[0]);
    expect(refused.saved && refused.next?.view.nodeId).toBe("bloodRefuse");
    expect(itemCount(store.get().player.inventory, "salt_pouch")).toBe(1);
  });

  it.each(["kuppikivi", "uhrikivi"])("%s: sovitusuhri vie pronssin ja lihat, ja tietäjä auttaa taas", (stone) => {
    const without = setup(70).runtime.startDialogue("cairnfield", stone)!;
    expect(without.view.choices.map((c) => c.id)).not.toContain("atone");

    const { store, runtime } = setup(70, true);
    const out = runtime.choose(runtime.startDialogue("cairnfield", stone)!, "atone");
    expect(out.saved && out.next?.view.nodeId).toBe("atoned");
    const { inventory } = store.get().player;
    expect([itemCount(inventory, "bronze_ring"), taggedItemCount(inventory, "meat")]).toEqual([0, 0]);
    expect(reputation(store.get(), "bloodthirst")).toBe(0);
    expect(questJournalEntries(store.get(), "fi").map((e) => e.id)).not.toContain("blood-atonement");
    const sage = runtime.startDialogue("lakeside", "tietaja")!;
    expect(sage.view.choices.map((c) => c.id)).toContain("ask-lift-curse");
  });

  it("maineen lukuja ei näytetä pelaajalle", () => {
    for (const text of [...Object.values(REPUTATION_FI), ...Object.values(REPUTATION_EN), finnishText("mercy.blood"), finnishText("care.reward")]) {
      expect(text).not.toMatch(/maine|reputation|verenhimo/i);
    }
    expect(finnishText("mercy.blood")).not.toMatch(/\d/);
  });
});

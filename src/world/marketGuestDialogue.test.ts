import { describe, expect, it } from "vitest";
import { getLanguage, setLanguage, t } from "../i18n";
import { itemCount, tryAddItem, type CampaignState } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { marketAt, marketRoll } from "../map/marketSeason";
import { atMarket } from "../map/marketTestKit";
import { newCampaign } from "../map/storage";
import { GAME_WORLD } from "./content";
import { choiceVariants, nodeVariants } from "./dialogue";
import { MARKET_GUEST_DIALOGUES } from "./marketGuestDialogue";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";

function visit(campaign: CampaignState) {
  const store = createCampaignStore(campaign, () => true);
  const runtime = createWorldRuntime(store, GAME_WORLD);
  return {
    store,
    talk: (npcId: string) => runtime.startDialogue("market", npcId)!,
    choose(active: ActiveDialogue, id: string) {
      const outcome = runtime.choose(active, id);
      if (!outcome.saved) throw new Error(`${id}: ${outcome.reason}`);
      return outcome.next!;
    },
  };
}
const ids = (active: ActiveDialogue) => active.view.choices.map(({ id }) => id);
const withTusks = (seed: number) => {
  const state = atMarket(newCampaign(seed));
  return { ...state, player: { ...state.player, inventory: tryAddItem(tryAddItem(state.player.inventory, "boar_tusk", 1)!, "large_boar_tusk", 1)! } };
};
const seedWhere = (wants: boolean) => {
  for (let seed = 1; ; seed++) if ((marketRoll(atMarket(newCampaign(seed)), "tusk") < 0.5) === wants) return seed;
};

describe("markkinoiden satunnaiset kävijät", () => {
  it("nainen ostaa yhden torahampaan neljänneksellä pronssirengasta", () => {
    const { store, talk, choose } = visit(withTusks(seedWhere(true)));
    const count = (id: "boar_tusk" | "large_boar_tusk" | "broken_bronze_ring_quarter") => itemCount(store.get().player.inventory, id);
    const before = count("broken_bronze_ring_quarter");
    const offer = choose(talk("markkinanainen"), "ask-tusk");
    expect(ids(offer)).toEqual(["give-boar_tusk", "give-large_boar_tusk", "keep-tusk"]);
    expect(choose(offer, "give-boar_tusk").view.nodeId).toBe("tuskThanks");
    expect([count("boar_tusk"), count("large_boar_tusk"), count("broken_bronze_ring_quarter")]).toEqual([0, 1, before + 1]);
    expect(ids(talk("markkinanainen"))).toEqual(["leave"]);
  });

  it("nainen ei aina tahdo hammasta, eikä siitä kysytä ilman hammasta", () => {
    const { talk, choose } = visit(withTusks(seedWhere(false)));
    expect(choose(talk("markkinanainen"), "ask-tusk-refused").view.nodeId).toBe("tuskNo");
    expect(ids(visit(atMarket(newCampaign(1))).talk("markkinanainen"))).toEqual(["leave"]);
  });

  it.each(["kauppias", "seppa_markkina"])("%s kertoo, kauanko laiva viipyy", (npc) => {
    const during = visit(atMarket(newCampaign(42), (r) => r.closeDay - 5));
    expect(during.choose(during.talk(npc), "ask-stay").view.nodeId).toBe("stay");
    const last = visit(atMarket(newCampaign(42), (r) => r.closeDay - 1));
    expect(last.choose(last.talk(npc), "ask-stay-last").view.nodeId).toBe("stayLast");
  });

  it("jokaisella vuorosanalla on kolme muunnelmaa molemmilla kielillä", () => {
    const before = getLanguage();
    for (const language of ["fi", "en"] as const) {
      setLanguage(language);
      for (const dialogue of MARKET_GUEST_DIALOGUES) for (const node of Object.values(dialogue.nodes)) {
        expect(new Set(nodeVariants(node).map((k) => t(k))).size).toBe(3);
        for (const choice of node.choices) expect(new Set(choiceVariants(choice).map((k) => t(k))).size).toBe(3);
      }
    }
    setLanguage(before);
  });
});

describe("markkinakysymys tauolla ja ennen uutista", () => {
  const cases = [
    ["ambush", "pelastettu_kauppias", "take-arrows"], ["ambush", "matkanainen", "decline-clasp"], ["ambush", "matkamies", null],
  ] as const;
  it.each(cases)("%s / %s vastaa paljastamatta paikkaa", (scene, npc, first) => {
    for (const [day, news] of [[(r: { openDay: number }) => r.openDay, "unheard"], [() => 1, "halfMoon"]] as const) {
      const store = createCampaignStore(atMarket(newCampaign(42), day), () => true);
      const runtime = createWorldRuntime(store, GAME_WORLD);
      const act = (active: ActiveDialogue, id: string) => {
        const outcome = runtime.choose(active, id);
        if (!outcome.saved || !outcome.next) throw new Error(id);
        return outcome.next;
      };
      let active = runtime.startDialogue(scene, npc)!;
      if (first) active = act(active, first);
      active = act(active, `ask-market-${news}`);
      expect(active.view.nodeId).toBe(`market-${news}`);
      expect(ids(active).some((id) => id.startsWith("ask-market"))).toBe(false);
      expect(store.get().world.knownSiteIds).not.toContain("market");
    }
  });

  it("tietäjän suolaneuvo ei paljasta paikkaa edes markkinoiden aikana", () => {
    const sage = GAME_WORLD.dialogues.filter(({ npcId }) => npcId === "runolaulaja" || npcId === "tietaja");
    expect(sage.length).toBeGreaterThan(1);
    expect(JSON.stringify(sage)).not.toContain('"siteId":"market"');
    expect(marketAt(1, 0).open).toBe(false);
  });
});

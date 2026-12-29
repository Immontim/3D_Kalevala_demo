import { describe, expect, it } from "vitest";
import { getLanguage, setLanguage, t } from "../i18n";
import { createCampaign, itemCount, parseCampaign, serializeCampaign, tryAddItem } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { GENERATED_MAP_ID } from "../map/generator";
import { atMarket } from "../map/marketTestKit";
import { GAME_WORLD } from "./content";
import { COUPLE_DIALOGUE } from "./coupleDialogue";
import { choiceVariants, nodeVariants } from "./dialogue";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";

function setup(knownSiteIds: string[] = []) {
  const campaign = createCampaign({
    mapId: GENERATED_MAP_ID, width: 30, height: 30, worldSeed: 1, x: 7, y: 7,
    siteInstances: [
      { id: "market", kind: "market", x: 5, y: 12, archer: false },
      { id: "smithy", kind: "smithy", x: 9, y: 4, archer: false },
    ],
  });
  campaign.world.knownSiteIds = knownSiteIds;
  const store = createCampaignStore(atMarket(campaign), () => true);
  const runtime = createWorldRuntime(store, GAME_WORLD);
  return {
    store, runtime,
    talk: () => runtime.startDialogue("ambush", "matkanainen")!,
    choose(active: ActiveDialogue, id: string) {
      const outcome = runtime.choose(active, id);
      if (!outcome.saved || !outcome.next) throw new Error(`Valinta ${id} ei avannut seuraavaa solmua`);
      return outcome.next;
    },
  };
}
const ids = (active: ActiveDialogue) => active.view.choices.map(({ id }) => id);

describe("matkalaispari", () => {
  it("antaa soljen ottajalle eikä tinkimisetua", () => {
    const { store, talk, choose } = setup();
    expect(ids(talk())).toEqual(["take-clasp", "decline-clasp", "later"]);
    expect(choose(talk(), "take-clasp").view.nodeId).toBe("taken");
    expect(itemCount(store.get().player.inventory, "bronze_spiral_clasp")).toBe(1);
    expect(store.get().engine.flags["travellers.goodwill"]).toBeUndefined();
  });

  it("antaa kieltäytyjälle pysyvän maineen eikä solkea", () => {
    const { store, talk, choose } = setup();
    expect(choose(talk(), "decline-clasp").view.nodeId).toBe("declined");
    expect(itemCount(store.get().player.inventory, "bronze_spiral_clasp")).toBe(0);
    expect(parseCampaign(serializeCampaign(store.get()))?.engine.flags["travellers.goodwill"]).toBe(true);
  });

  it("palkitsee kerran kohtaamisessa, mutta seuraava pari kiittää uudelleen", () => {
    const { store, runtime, talk, choose } = setup();
    const offer = talk();
    choose(offer, "decline-clasp");
    expect(talk().view.nodeId).toBe("again");
    runtime.post({ type: "scene.entered", sceneId: "market" });
    expect(talk().view.nodeId).toBe("again");
    runtime.post({ type: "scene.entered", sceneId: "ambush" });
    expect(talk().view.nodeId).toBe("offer");
    expect(store.get().engine.flags["travellers.goodwill"]).toBe(true);
  });

  it("täysi kantamus ei hukkaa solkea eikä kuluta palkintoa", () => {
    const { store, runtime, talk } = setup();
    store.update((state) => {
      let { inventory } = state.player;
      for (let next = tryAddItem(inventory, "bronze_ring", 1); next; next = tryAddItem(inventory, "bronze_ring", 1)) inventory = next;
      return { ...state, player: { ...state.player, inventory } };
    });
    expect(runtime.choose(talk(), "take-clasp")).toEqual({ saved: false, reason: "inventory-full" });
    expect(runtime.choose(talk(), "later")).toMatchObject({ saved: true, next: null });
    expect(ids(talk())).toEqual(["take-clasp", "decline-clasp", "later"]);
  });

  it("neuvoo tuntemattomat markkinat ja pajan tässä järjestyksessä ja toivottaa hyvää matkaa", () => {
    const { store, runtime, talk, choose } = setup();
    const topics = choose(talk(), "take-clasp");
    expect(ids(topics)).toEqual(["ask-raiders", "ask-market", "ask-smithy", "farewell", "leave"]);
    const market = choose(topics, "ask-market");
    expect(store.get().world.knownSiteIds).toEqual(["market"]);
    expect(ids(market)).toEqual(["ask-raiders", "ask-smithy", "farewell", "leave"]);
    const smithy = choose(market, "ask-smithy");
    expect(store.get().world.knownSiteIds).toEqual(["market", "smithy"]);
    expect(ids(smithy)).toEqual(["ask-raiders", "farewell", "leave"]);
    expect(runtime.choose(choose(smithy, "farewell"), "leave")).toMatchObject({ saved: true, next: null });
  });

  it("ei tarjoa kysymystä paikasta, jonka pelaaja tuntee", () => {
    const { talk, choose } = setup(["market"]);
    expect(ids(choose(talk(), "decline-clasp"))).toEqual(["ask-raiders", "ask-smithy", "farewell", "leave"]);
  });

  it("jokaisella vuorosanalla ja valinnalla on kolme eri muunnelmaa molemmilla kielillä", () => {
    const original = getLanguage();
    try {
      for (const language of ["fi", "en"] as const) {
        setLanguage(language);
        for (const node of Object.values(COUPLE_DIALOGUE.nodes)) {
          for (const variants of [nodeVariants(node), ...node.choices.map(choiceVariants)]) {
            expect(new Set(variants.map((key) => t(key))).size, `${language}/${variants[0]}`).toBe(3);
          }
        }
      }
    } finally { setLanguage(original); }
  });
});

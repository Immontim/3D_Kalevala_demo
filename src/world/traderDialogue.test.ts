import { describe, expect, it } from "vitest";
import { getLanguage, setLanguage, t } from "../i18n";
import { createCampaign, itemCount, parseCampaign, serializeCampaign, tryAddItem } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { GENERATED_MAP_ID } from "../map/generator";
import { atMarket } from "../map/marketTestKit";
import { GAME_WORLD } from "./content";
import { choiceVariants, nodeVariants } from "./dialogue";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";
import { TRADER_DIALOGUE } from "./traderDialogue";

function setup(knownSiteIds: string[] = []) {
  const campaign = createCampaign({
    mapId: GENERATED_MAP_ID, width: 30, height: 30, worldSeed: 1, x: 7, y: 7,
    siteInstances: [{ id: "market", kind: "market", x: 5, y: 12, archer: false }],
  });
  campaign.world.knownSiteIds = knownSiteIds;
  const store = createCampaignStore(atMarket(campaign), () => true);
  const runtime = createWorldRuntime(store, GAME_WORLD);
  return {
    store, runtime,
    talk: () => runtime.startDialogue("ambush", "pelastettu_kauppias")!,
    choose(active: ActiveDialogue, id: string) {
      const outcome = runtime.choose(active, id);
      if (!outcome.saved || !outcome.next) throw new Error(`Valinta ${id} ei avannut seuraavaa solmua`);
      return outcome.next;
    },
  };
}
const ids = (active: ActiveDialogue) => active.view.choices.map(({ id }) => id);

describe("väijytyksestä pelastettu kauppias", () => {
  it("antaa viisi nuolta yhtenä tavarana ja lupaa kehut markkinoille", () => {
    const { store, talk, choose } = setup();
    const before = itemCount(store.get().player.inventory, "arrow");
    expect(choose(talk(), "take-arrows").view.nodeId).toBe("gifted");
    expect(itemCount(store.get().player.inventory, "arrow")).toBe(before + 5);
    const saved = parseCampaign(serializeCampaign(store.get()))?.engine.flags;
    expect(saved).toMatchObject({ "travellers.goodwill": true, "trader.thanked": true });
  });

  it("tarjoaa tuohikontin vain kontittomalle", () => {
    const { store, talk, choose } = setup();
    store.update((state) => ({ ...state, player: { ...state.player, inventory: { ...state.player.inventory, backpack: null } } }));
    expect(ids(talk())).toEqual(["take-arrows", "take-bread", "take-pack", "later"]);
    choose(talk(), "take-pack");
    expect(store.get().player.inventory.backpack).toBe("birch_bark_pack");
    store.update((state) => ({ ...state, engine: { ...state.engine, flags: { ...state.engine.flags, "trader.thanked": false } } }));
    expect(ids(talk())).toEqual(["take-arrows", "take-bread", "later"]);
  });

  it("palkitsee kerran kohtaamisessa, mutta seuraava kauppias uudelleen", () => {
    const { runtime, talk, choose } = setup();
    choose(talk(), "take-bread");
    expect(talk().view.nodeId).toBe("again");
    runtime.post({ type: "scene.entered", sceneId: "ambush" });
    expect(talk().view.nodeId).toBe("offer");
  });

  it("täysi kantamus ei kuluta lahjaa", () => {
    const { store, runtime, talk } = setup();
    store.update((state) => {
      // Aloitustavaroissa on jo rieskapino, johon lahja mahtuisi.
      let inventory: typeof state.player.inventory = { backpack: null, stacks: [] };
      for (let next = tryAddItem(inventory, "bronze_ring", 1); next; next = tryAddItem(inventory, "bronze_ring", 1)) inventory = next;
      return { ...state, player: { ...state.player, inventory } };
    });
    expect(runtime.choose(talk(), "take-bread")).toEqual({ saved: false, reason: "inventory-full" });
    expect(talk().view.nodeId).toBe("offer");
  });

  it("neuvoo markkinat vain, jos niitä ei tunneta", () => {
    const { store, talk, choose } = setup();
    const gifted = choose(talk(), "take-bread");
    expect(ids(gifted)).toEqual(["ask-raiders", "ask-market", "farewell", "leave"]);
    const market = choose(gifted, "ask-market");
    expect(store.get().world.knownSiteIds).toContain("market");
    expect(ids(market)).toEqual(["ask-raiders", "farewell", "leave"]);
    expect(ids(choose(setup(["market"]).talk(), "take-bread"))).toContain("farewell");
  });

  it("jokaisella repliikillä on kolme muunnelmaa kummallakin kielellä", () => {
    const previous = getLanguage();
    try {
      for (const node of Object.values(TRADER_DIALOGUE.nodes)) {
        for (const variants of [nodeVariants(node), ...node.choices.map(choiceVariants)]) {
          expect(variants).toHaveLength(3);
          for (const language of ["fi", "en"] as const) {
            setLanguage(language);
            expect(new Set(variants.map((key) => t(key))).size).toBe(3);
          }
        }
      }
    } finally { setLanguage(previous); }
  });
});

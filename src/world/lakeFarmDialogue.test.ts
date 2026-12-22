import { describe, expect, it } from "vitest";
import { getLanguage, setLanguage, t } from "../i18n";
import { itemCount, parseCampaign, serializeCampaign, tryAddItem, type ItemId } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { atMarket } from "../map/marketTestKit";
import { newCampaign } from "../map/storage";
import { GAME_WORLD } from "./content";
import { choiceVariants, nodeVariants } from "./dialogue";
import { LAKE_FARM_DIALOGUES } from "./lakeFarmDialogue";
import { questJournalEntries } from "./questJournal";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";

function visit(knownSiteIds: string[] = ["lakefarm"], open = true) {
  const campaign = open ? atMarket(newCampaign(42)) : newCampaign(42);
  campaign.world.knownSiteIds = knownSiteIds;
  const store = createCampaignStore(campaign, () => true);
  const runtime = createWorldRuntime(store, GAME_WORLD);
  const enter = () => runtime.post({ type: "scene.entered", sceneId: "lakefarm" });
  enter();
  return {
    store, runtime, enter,
    // Sama järjestys kuin pelissä (engine/dialogue.ts): ensin tapahtuma, sitten dialogi.
    talk(npcId: string) {
      runtime.post({ type: "npc.talked", sceneId: "lakefarm", npcId });
      return runtime.startDialogue("lakefarm", npcId)!;
    },
    choose(active: ActiveDialogue, id: string) {
      const outcome = runtime.choose(active, id);
      if (!outcome.saved) throw new Error(`${id}: ${outcome.reason}`);
      return outcome.next;
    },
    give: (itemId: ItemId, amount = 1) => store.update((state) => {
      const inventory = tryAddItem(state.player.inventory, itemId, amount);
      if (!inventory) throw new Error(`${itemId} ei mahdu`);
      return { ...state, player: { ...state.player, inventory } };
    }),
    count: (itemId: ItemId) => itemCount(store.get().player.inventory, itemId),
    quest: (id = "birch-shore-salt") => questJournalEntries(store.get(), "fi").find((q) => q.id === id),
  };
}
const ids = (active: ActiveDialogue | null) => active?.view.choices.map(({ id }) => id) ?? [];

describe("Koivurannan suolatehtävä", () => {
  it("vaihtaa suolan kolmeen hirvenvuotaan, jotka noudetaan yksi kerrallaan", () => {
    const v = visit();
    const first = v.talk("rantaemanta");
    expect(first.view.nodeId).toBe("first");
    expect(ids(first)).toContain("ask-salt");
    expect(ids(first)).not.toContain("pay-salt");
    v.choose(first, "ask-salt");
    expect(v.store.get().world.knownSiteIds).toContain("market");
    expect(v.quest()?.site?.id).toBe("market");
    expect(v.talk("rantaemanta").view.nodeId).toBe("waiting");

    v.give("salt_pouch");
    expect(v.quest()?.site?.id).toBe("lakefarm");
    let node = v.choose(v.talk("rantaemanta"), "pay-salt");
    expect(v.count("salt_pouch")).toBe(0);
    node = v.choose(node!, "take-hide");
    expect(v.quest()?.text).toContain("noutamatta");
    node = v.choose(node!, "take-hide");
    expect(ids(node)).not.toContain("take-hide");
    node = v.choose(node!, "take-last-hide");
    expect(node?.view.nodeId).toBe("hidesDone");
    expect(v.count("moose_hide")).toBe(3);
    expect(v.quest()).toBeUndefined();
    expect(v.talk("rantaemanta").view.nodeId).toBe("friend");
    expect(ids(v.talk("rantaemanta"))).not.toContain("take-hide");
  });

  it("täysi reppu ei hukkaa vuotaa, ja loput säilyvät tallennuksessa", () => {
    const v = visit();
    v.give("salt_pouch");
    const paid = v.choose(v.talk("rantaemanta"), "pay-salt")!;
    v.store.update((state) => {
      let { inventory } = state.player;
      for (let next = tryAddItem(inventory, "moose_hide", 1); next; next = tryAddItem(inventory, "moose_hide", 1)) inventory = next;
      return { ...state, player: { ...state.player, inventory } };
    });
    expect(v.runtime.choose(paid, "take-hide")).toEqual({ saved: false, reason: "inventory-full" });
    const loaded = parseCampaign(serializeCampaign(v.store.get()))!;
    expect(loaded.engine.flags["lakefarm.saltPaid"]).toBe(true);
    expect(loaded.engine.counters["lakefarm.hidesTaken"] ?? 0).toBe(0);
  });

  it("varkaudesta suuttunut emäntä tahtoo lihapalan ennen muuta puhetta", () => {
    const v = visit();
    v.runtime.post({ type: "item.taken", instanceId: "lakefarm.table-flatbread", itemId: "barley_flatbread", quantity: 2, takeMode: "theft", sceneId: "lakefarm", ownerId: "rantaemanta" } as never);
    const robbed = v.talk("rantaemanta");
    expect(robbed.view.nodeId).toBe("robbed");
    expect(ids(robbed)).toEqual(["leave"]);
    expect(v.quest()).toBeUndefined();
    expect(v.quest("birch-shore-amends")).toBeDefined();
    v.give("hare_meat");
    expect(ids(v.choose(v.talk("rantaemanta"), "pay-meat"))).toContain("ask-salt");
    expect(v.quest("birch-shore-amends")).toBeUndefined();
  });
});

describe("Koivurannan hirvaansarvet", () => {
  it("lapsen pronssin palalla saa sarvet, ja kumpikin kauppa tehdään kerran", () => {
    const v = visit();
    // Sankarilla on matkan alussa omaa rieskaa.
    expect(ids(v.talk("talonlapsi"))).toEqual(["trade-bread", "keep-it"]);
    v.choose(v.talk("talonlapsi"), "trade-bread");
    expect(v.count("broken_bronze_ring_quarter")).toBe(1);
    expect(v.talk("talonlapsi").view.nodeId).toBe("greet");

    const offer = v.choose(v.talk("rantaisanta"), "ask-antlers");
    expect(ids(offer)).toEqual(["pay-bronze", "leave"]);
    v.choose(offer!, "pay-bronze");
    expect(v.count("moose_antlers")).toBe(1);
    expect(v.count("broken_bronze_ring_quarter")).toBe(0);
    const again = v.talk("rantaisanta");
    expect(again.view.nodeId).toBe("again");
    expect(ids(again)).not.toContain("ask-antlers");
  });

  it("hinta on kolme lihaa, suolan tuoneelle yksi", () => {
    const v = visit();
    v.give("hare_meat");
    expect(ids(v.choose(v.talk("rantaisanta"), "ask-antlers"))).toEqual(["leave"]);
    v.give("salt_pouch");
    v.choose(v.talk("rantaemanta"), "pay-salt");
    const offer = v.choose(v.talk("rantaisanta"), "ask-antlers-friend");
    v.choose(offer!, "pay-one-meat");
    expect(v.count("moose_antlers")).toBe(1);
    expect(v.count("hare_meat")).toBe(0);
  });
});

describe("Koivurannan paikkavihjeet", () => {
  it("paljastaa yhden tuntemattoman paikan käyntiä kohti, isäntä ja emäntä yhteensä", () => {
    const v = visit();
    const places = v.choose(v.talk("rantaisanta"), "ask-places");
    expect(ids(places)).toEqual(["ask-market", "ask-smithy", "ask-lakeside", "ask-sagehome", "ask-archerYard", "leave"]);
    v.choose(places!, "ask-smithy");
    expect(v.store.get().world.knownSiteIds).toContain("smithy");
    expect(v.choose(v.talk("rantaemanta"), "ask-places-again")?.view.nodeId).toBe("oneTip");

    v.enter();
    const next = v.choose(v.talk("rantaemanta"), "ask-places");
    expect(ids(next)).not.toContain("ask-smithy");
    v.choose(next!, "ask-archerYard");
    v.enter();
    expect(ids(v.choose(v.talk("rantaemanta"), "ask-places"))).toContain("ask-otherYard");
  });

  it("kertoo markkinoiden tauosta kuluttamatta käynnin vihjettä", () => {
    const v = visit(undefined, false);
    const away = v.choose(v.choose(v.talk("rantaisanta"), "ask-places")!, "ask-market-halfMoon");
    expect(away?.view.nodeId).toBe("market-halfMoon");
    v.choose(away!, "ask-smithy");
    expect(v.store.get().world.knownSiteIds).toEqual(["lakefarm", "smithy"]);
    expect(v.choose(v.talk("rantaemanta"), "ask-salt-halfMoon")?.view.nodeId).toBe("market-halfMoon");
  });

  it("ei tarjoa vihjettä, kun kaikki paikat tunnetaan", () => {
    const v = visit(atMarket(newCampaign(42)).world.siteInstances.map(({ id }) => id));
    expect(ids(v.talk("rantaisanta")).some((id) => id.startsWith("ask-places"))).toBe(false);
  });
});

it("jokaisella vuorosanalla ja vastauksella on kolme eri muunnelmaa molemmilla kielillä", () => {
  const before = getLanguage();
  for (const language of ["fi", "en"] as const) {
    setLanguage(language);
    for (const dialogue of LAKE_FARM_DIALOGUES) for (const [id, node] of Object.entries(dialogue.nodes)) {
      expect(new Set(nodeVariants(node).map((k) => t(k))).size, `${dialogue.id}.${id}`).toBe(3);
      for (const choice of node.choices) expect(new Set(choiceVariants(choice).map((k) => t(k))).size, `${dialogue.id}.${id}.${choice.id}`).toBe(3);
    }
  }
  setLanguage(before);
});

import { describe, expect, it } from "vitest";
import { createCampaign, itemCount, parseCampaign, serializeCampaign, tryRemoveItem, tryAddItem } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { GENERATED_MAP_ID } from "../map/generator";
import { atMarket } from "../map/marketTestKit";
import { GAME_WORLD } from "./content";
import { createWorldRuntime } from "./runtime";
import { takeUrhoSword, withUrhoGift } from "./urhoGift";

function setup(knownSiteIds: string[] = [], save = () => true, open = true) {
  const campaign = createCampaign({ mapId: GENERATED_MAP_ID, width: 30, height: 30, worldSeed: 1, x: 7, y: 7,
    siteInstances: [
      { id: "sagehome", kind: "sagehome", x: 5, y: 10, archer: false },
      { id: "market", kind: "market", x: 5, y: 12, archer: false },
      { id: "smithy", kind: "smithy", x: 9, y: 4, archer: false },
    ], });
  campaign.world.knownSiteIds = knownSiteIds;
  campaign.player.inventory = tryAddItem(campaign.player.inventory, "sword", 1)!;
  const store = createCampaignStore(open ? atMarket(campaign) : campaign, save);
  const dialogue = withUrhoGift({ id: "urho.yard", sceneId: "yard", npcId: "urho", intent: "testi", entries: [{ node: "greet" }], nodes: {
    greet: { text: "dialogue.sage.leave", choices: [{ id: "leave", text: "dialogue.sage.leave" }] },
  } });
  const runtime = createWorldRuntime(store, { ...GAME_WORLD, dialogues: [dialogue] });
  const talk = () => runtime.startDialogue("yard", "urho")!;
  return { store, runtime, talk };
}

describe("urhon miekkalahja", () => {
  it("säästää riimuaseen myös silloin kun se on repussa viimeisenä tai ainoa miekka", () => {
    const state = createCampaign();
    state.player.inventory.stacks = [{ itemId: "sword", quantity: 1 }, { itemId: "sword", quantity: 1, rune: "power" }];
    expect(takeUrhoSword(state)?.player.inventory.stacks).toEqual([{ itemId: "sword", quantity: 1, rune: "power" }]);
    state.player.equipment.mainHand = "sword";
    state.player.mainHandRune = "power";
    state.player.inventory.stacks = [{ itemId: "spear", quantity: 1 }];
    expect(takeUrhoSword(state)).toBeNull();
  });
  it.each([
    [[], "sagehome"], [["sagehome"], "market"], [["sagehome", "market"], "smithy"], [["sagehome", "market", "smithy"], "thanks"],
  ] as [string[], string][])("valitsee vain yhden ensimmäisen tuntemattoman paikan (%j)", (known, destination) => {
    const { store, runtime, talk } = setup(known);
    const before = itemCount(store.get().player.inventory, "sword");
    const gifts = talk().view.choices.filter((choice) => choice.id.startsWith("give-sword"));
    expect(gifts.map((choice) => choice.id)).toEqual(["give-sword-" + destination]);
    const result = runtime.choose(talk(), gifts[0].id);
    expect(result.saved).toBe(true);
    expect(itemCount(store.get().player.inventory, "sword")).toBe(before - 1);
    expect(store.get().engine.flags["urho.swordGiven"]).toBe(true);
    expect(store.get().world.knownSiteIds).toEqual(destination === "thanks" ? known : [...known, destination]);
    expect(talk().view.nodeId).toBe("armed");
    expect(talk().view.choices.some((choice) => choice.id.startsWith("give-sword"))).toBe(false);
    expect(parseCampaign(serializeCampaign(store.get()))?.engine.flags["urho.swordGiven"]).toBe(true);
  });
  it("ohittaa markkinat, kun niitä ei ole", () => {
    const { talk } = setup(["sagehome"], undefined, false);
    expect(talk().view.choices.map(({ id }) => id)).toContain("give-sword-smithy");
  });
  it("vaihtaa varustetun lahjamiekan tilalle taivaanrautamiekan ja poistaa vanhat pikavalinnat", () => {
    const { store, runtime, talk } = setup();
    store.update((state) => ({ ...state, player: { ...state.player, inventory: tryAddItem(tryRemoveItem(state.player.inventory, "sword", 1)!, "sky_iron_sword", 1)! } }));
    expect(runtime.choose(talk(), "give-sword-sagehome").saved).toBe(true);
    expect(store.get().player.equipment.mainHand).toBe("sky_iron_sword");
    expect(store.get().player.weaponQuickSlots).not.toContain("sword");
    expect(itemCount(store.get().player.inventory, "sky_iron_sword")).toBe(0);
  });
  it("ei ota viimeistä lähitaisteluasetta eikä taivaanrautamiekkaa lahjaksi", () => {
    const { store } = setup();
    const state = store.get();
    state.player.inventory = tryRemoveItem(state.player.inventory, "sword", 1)!;
    expect(takeUrhoSword(state)).toBeNull();
    state.player.equipment.mainHand = "sky_iron_sword";
    expect(takeUrhoSword(state)).toBeNull();
  });
  it("vanha valinta ei anna toista miekkaa eikä uutta vihjettä", () => {
    const { store, runtime, talk } = setup(); const active = talk();
    runtime.choose(active, "give-sword-sagehome");
    const saved = serializeCampaign(store.get());
    expect(runtime.choose(active, "give-sword-sagehome").saved).toBe(false);
    expect(serializeCampaign(store.get())).toBe(saved);
  });
  it("epäonnistunut tallennus ei vie miekkaa, paljasta paikkaa tai aseista urhoa", () => {
    const { store, runtime, talk } = setup([], () => false);
    const before = serializeCampaign(store.get());
    expect(runtime.choose(talk(), "give-sword-sagehome")).toEqual({ saved: false, reason: "save-failed" });
    expect(serializeCampaign(store.get())).toBe(before);
  });
  it("ei tarjoa lahjaa ilman tavallista miekkaa", () => {
    const { store, talk } = setup();
    store.update((state) => ({ ...state, player: { ...state.player, inventory: tryRemoveItem(state.player.inventory, "sword", 1)! } }));
    expect(talk().view.choices.some((choice) => choice.id.startsWith("give-sword"))).toBe(false);
  });
});

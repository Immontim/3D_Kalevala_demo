import { describe, expect, it } from "vitest";
import { discardInventoryStack, parseCampaign, serializeCampaign, tryAddItem, tryTakeSceneItem, type ItemId } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { HEALING_ESKER_ID, removeHuntGround } from "../map/huntGrounds";
import { newCampaign } from "../map/storage";
import { markRaiderCampDefeated, markRaiderCampVisited, raiderTipAvailable } from "../map/storySites";
import { offerableItems } from "../marketTrade";
import { songSlots } from "../songLogic";
import { GAME_WORLD } from "./content";
import { recordAmbushEncounter, restoreStoryKnowledge } from "./progress";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";

function setup(seed = 42) {
  const store = createCampaignStore(newCampaign(seed), () => true);
  const runtime = createWorldRuntime(store, GAME_WORLD);
  const talk = (npc = "tietaja", scene = "lakeside") => runtime.startDialogue(scene, npc)!;
  const choose = (active: ActiveDialogue, id: string) => {
    expect(active.view.choices.map((c) => c.id), `${active.view.nodeId}: ${id}`).toContain(id);
    const result = runtime.choose(active, id);
    if (!result.saved) throw new Error(`${id}: ${result.reason}`);
    return result;
  };
  const give = (itemId: ItemId, quantity = 1) => store.update((s) => {
    const inventory = tryAddItem(s.player.inventory, itemId, quantity);
    if (!inventory) throw new Error("testin esine ei mahtunut");
    return { ...s, player: { ...s.player, inventory } };
  });
  const wound = () => { for (let i = 0; i < 3; i++) store.update(recordAmbushEncounter); runtime.post({ type: "npc.talked", sceneId: "yard", npcId: "jousineito" }); };
  const lesson = (songId: "heal" | "sleep", success = true) => runtime.post({
    type: "song.performed", context: "lesson", songId, sceneId: "lakeside", success, hits: success ? 8 : 1,
  });
  const healCast = (hits: number) => runtime.post({
    type: "song.performed", context: "cast", songId: "heal", sceneId: "yard", nearNpcId: "jousineito", success: hits >= 4, hits,
  });
  return { store, runtime, talk, choose, give, wound, lesson, healCast };
}

describe("uusi juonikokonaisuus aidosta uudesta matkasta", () => {
  it("vanhassa matkassa jo suoritetut vaiheet eivät vie opittuja lauluja tai uhriketjun jatkoa", () => {
    const state = newCampaign(42);
    const fresh = restoreStoryKnowledge(state);
    expect(fresh).toBe(state);
    state.engine.flags["archer.healed"] = true;
    state.engine.flags["offering.made"] = true;
    const restored = restoreStoryKnowledge(state);
    expect(restored.engine.flags["song.heal.learned"]).toBe(true);
    expect(restored.engine.flags["sage.charmSeen"]).toBe(true);
    expect(restoreStoryKnowledge(restored)).toBe(restored);
  });
  it("alkaa terveestä neidosta ja vain suolaulusta; kolmas kohdattu väijytys haavoittaa kerran", () => {
    const { store, talk } = setup();
    expect(songSlots(store.get().engine.flags)).toEqual(["bog", null, null, null, null]);
    expect(talk("jousineito", "yard").view.nodeId).toBe("healthy");
    expect(talk().view.choices.map((c) => c.id)).not.toContain("ask-song");
    for (let i = 0; i < 2; i++) store.update(recordAmbushEncounter);
    expect(store.get().engine.flags["archer.wounded"]).toBeUndefined();
    store.update(recordAmbushEncounter);
    expect(talk("jousineito", "yard").view.nodeId).toBe("wounded");
    for (let i = 0; i < 5; i++) store.update(recordAmbushEncounter);
    expect(store.get().engine.counters["ambush.encounters"]).toBe(3);
    expect(parseCampaign(serializeCampaign(store.get()))?.engine.flags["archer.wounded"]).toBe(true);
  });

  it("huhu ei ohjaa tietäjälle; jatkokysymys paljastaa yhden leirin eikä saman vihjeen arpa uusiudu", () => {
    const { store, talk, choose } = setup();
    const rumor = choose(talk("emanta", "yard"), "ask-news").next!;
    expect(store.get().world.knownSiteIds).not.toContain("lakeside");
    const tip = choose(rumor, "ask-first-camp");
    expect(tip.messages).toEqual([{ text: "world.siteRevealed", sub: "raiderCamp.title" }]);
    expect(store.get().world.knownSiteIds).toContain("raider-first");
    expect(store.get().engine.flags["raiders.firstFromArcher"]).toBe(true);
    expect(talk("emanta", "yard").view.choices.map((c) => c.id)).not.toContain("ask-first-camp");
    const loaded = parseCampaign(serializeCampaign(store.get()))!;
    expect(loaded.world.siteInstances).toEqual(store.get().world.siteInstances);
    expect(loaded.engine.flags).toEqual(store.get().engine.flags);
  });

  it("tyhjän leirin jälkeen toisesta pihasta saa varman vihjeen ilman paluuta ensimmäiselle", () => {
    const ctx = setup();
    const { store, talk, choose } = ctx;
    choose(choose(talk("emanta", "yard"), "ask-news").next!, "ask-first-camp");
    store.update((s) => ({ ...s, engine: { ...s.engine, flags: { ...s.engine.flags, "raiders.firstOccupied": false } } }));
    store.update((s) => markRaiderCampVisited(s, "raider-first"));
    const npc = raiderTipAvailable(store.get(), "urho") ? "urho" : "emanta_b";
    choose(talk(npc, "yard"), "ask-second-camp");
    expect(store.get().world.knownSiteIds).toContain("raider-second");
    expect(store.get().engine.flags["raiders.secondGiven"]).toBe(true);
    store.update(markRaiderCampDefeated);
    expect(store.get().engine.flags["campaign.won"]).toBeUndefined();
  });

  it("tyhjän leirin nuotion tutkiminen vastaa tekstillä eikä muuta tilaa", () => {
    const { store, talk, choose } = setup();
    const before = store.get();
    const cold = choose(talk("leirinuotio", "clearing"), "examine").next!;
    expect(cold.view.text).toBe("dialogue.campfire.cold");
    expect(choose(cold, "leave").next).toBeNull();
    expect(store.get()).toEqual(before);
  });

  it("noitakalua ei voi myydä tai hävittää; otto säilyy tallennuksessa eikä monistu", () => {
    const { store } = setup();
    const definition = { instanceId: "raider-charm:42:loot", siteId: "raider-first", itemId: "pohja_charm" as const, quantity: 1, takeMode: "allowed" as const };
    const taken = tryTakeSceneItem(store.get(), definition);
    expect(taken.status).toBe("taken");
    expect(tryTakeSceneItem(taken.state, definition).status).not.toBe("taken");
    const inventory = taken.state.player.inventory;
    expect(discardInventoryStack(inventory, inventory.stacks.findIndex((s) => s.itemId === "pohja_charm"))).toBeNull();
    expect(offerableItems(taken.state).some((s) => s.itemId === "pohja_charm")).toBe(false);
    expect(parseCampaign(serializeCampaign(taken.state))?.world.sceneItems.takenInstanceIds).toContain(definition.instanceId);
  });

  it("emäntä vain katsoo noitakalua, mutta tietäjä ottaa sen talteen myös vanhassa matkassa", () => {
    const { store, talk, choose, give, runtime } = setup();
    give("pohja_charm");
    const housewife = talk("emanta", "yard");
    expect(choose(housewife, "show-charm").messages).toEqual([{ text: "world.siteRevealed", sub: "world.site.lakeside" }]);
    expect(choose(housewife, "show-charm").messages).toEqual([]);
    expect(store.get().player.inventory.stacks).toContainEqual({ itemId: "pohja_charm", quantity: 1 });
    store.update((s) => ({ ...s, engine: { ...s.engine, flags: { ...s.engine.flags, "song.sleep.learned": true, "sage.charmSeen": true } } }));
    const sage = talk();
    expect(sage.view.nodeId).toBe("taught");
    expect(choose(sage, "give-charm").next?.view.nodeId).toBe("charm");
    expect(store.get().player.inventory.stacks.some((s) => s.itemId === "pohja_charm")).toBe(false);
    expect(talk().view.choices.map((c) => c.id)).not.toContain("give-charm");
    expect(runtime.choose(sage, "give-charm").saved).toBe(false);
    expect(store.get().engine.flags["song.sleep.learned"]).toBe(true);
  });

  it("kiveltä saa siunauksen ennen tehtävää, mutta lihaa ei voi uhrata ennen unen pyytämistä", () => {
    const { give, talk, choose, store } = setup();
    give("hare_meat", 2);
    expect(talk("uhrikivi", "cairnfield").view.choices.map((c) => c.id)).not.toContain("offer");
    choose(talk("uhrikivi", "cairnfield"), "remember-ukko");
    expect(store.get().player.effects).toHaveLength(1);
    give("pohja_charm");
    const charm = choose(talk(), "give-charm").next!;
    expect(store.get().player.inventory.stacks.some((s) => s.itemId === "pohja_charm")).toBe(false);
    choose(choose(charm, "ask-spell").next!, "ask-song");
    expect(store.get().world.knownSiteIds).toContain("cairn-b");
    choose(talk("uhrikivi", "cairnfield"), "offer");
    expect(store.get().engine.flags["offering.made"]).toBe(true);
    const entry = talk();
    const intro = entry.view.nodeId === "askOffering" ? choose(entry, "offering-done").next! : choose(entry, "ask-song-taught").next!;
    expect(choose(intro, "ready").actions).toEqual([{ kind: "songLesson", songId: "sleep" }]);
  });

  it("parannusopetus vaatii haavan ja sarvet; aiemmin hankitut sarvet kelpaavat heti", () => {
    const { store, talk, choose, wound, give, lesson } = setup();
    give("moose_antlers");
    expect(talk().view.choices.some((c) => c.id.startsWith("ask-heal"))).toBe(false);
    wound();
    const demand = choose(talk(), "ask-heal").next!;
    const intro = choose(demand, "pay-antlers").next!;
    expect(store.get().player.inventory.stacks.some((s) => s.itemId === "moose_antlers")).toBe(false);
    expect(choose(intro, "ready-heal").actions).toEqual([{ kind: "songLesson", songId: "heal" }]);
    lesson("heal", false);
    expect(store.get().engine.flags["song.heal.learned"]).toBeUndefined();
    expect(store.get().engine.flags["sage.healPaid"]).toBe(true);
    expect(talk().view.choices.map((c) => c.id)).toContain("ask-heal-paid");
    lesson("heal");
    expect(songSlots(store.get().engine.flags)).toContain("heal");
    expect(store.get().engine.flags["song.sleep.learned"]).toBeUndefined();
    expect(store.get().world.knownSiteIds).not.toContain("cairnfield");
  });

  it("sarvettoman tehtävä osoittaa taatun harjun ja sen voi pyytää uudelleen epäonnistuneen retken jälkeen", () => {
    const { store, talk, choose, wound } = setup();
    wound();
    choose(talk(), "ask-heal-find-bull");
    expect(store.get().world.knownSiteIds).toContain(HEALING_ESKER_ID);
    store.update((s) => removeHuntGround(s, HEALING_ESKER_ID));
    const demand = choose(talk(), "ask-heal-find-bull").next!;
    expect(demand.view.nodeId).toBe("healHunt");
    expect(store.get().world.siteInstances.some((s) => s.id === HEALING_ESKER_ID)).toBe(true);
  });

  it("neito säilyy hengissä hakumatkojen ajan, mutta opitun laulun kanssa lähdettäessä kuolee", () => {
    const { store, runtime, talk, wound, lesson } = setup();
    wound();
    runtime.post({ type: "npc.leftBehind", npcId: "jousineito", sceneId: "yard" });
    expect(store.get().engine.flags["archer.dead"]).toBeUndefined();
    store.update((s) => ({ ...s, engine: { ...s.engine, flags: { ...s.engine.flags, "sage.healPaid": true } } }));
    lesson("heal");
    expect(talk("jousineito", "yard").view.nodeId).toBe("healUrgent");
    expect(talk("emanta", "yard").view.nodeId).toBe("greetUrgent");
    runtime.post({ type: "npc.leftBehind", npcId: "jousineito", sceneId: "yard" });
    expect(store.get().engine.flags["archer.dead"]).toBe(true);
  });

  it("kolmas vajaa parannus tappaa, kuusi osumaa parantaa ja estää poistumiskuoleman", () => {
    const a = setup();
    a.wound();
    a.store.update((s) => ({ ...s, engine: { ...s.engine, flags: { ...s.engine.flags, "song.heal.learned": true } } }));
    a.healCast(5); a.healCast(5);
    expect(a.store.get().engine.flags["archer.dead"]).toBeUndefined();
    a.healCast(5);
    expect(a.store.get().engine.flags["archer.dead"]).toBe(true);
    const b = setup();
    b.wound();
    b.store.update((s) => ({ ...s, engine: { ...s.engine, flags: { ...s.engine.flags, "song.heal.learned": true } } }));
    b.healCast(6);
    b.runtime.post({ type: "npc.leftBehind", npcId: "jousineito", sceneId: "yard" });
    expect(b.store.get().engine.flags["archer.healed"]).toBe(true);
    expect(b.store.get().engine.flags["archer.dead"]).toBeUndefined();
    b.choose(b.talk("jousineito", "yard"), "take");
    expect(b.store.get().engine.flags["archer.gaveSword"]).toBe(true);
  });

  it("unen oppiminen ei sulje myöhempää parannusopetusta, eikä parannusopetus unen juonta", () => {
    const { store, give, talk, choose, wound, lesson } = setup();
    give("pohja_charm");
    choose(talk(), "give-charm");
    choose(talk(), "ask-spell");
    choose(talk(), "ask-song");
    give("hare_meat", 2);
    choose(talk("uhrikivi", "cairnfield"), "offer");
    lesson("sleep");
    wound(); give("moose_antlers");
    choose(choose(talk(), "ask-heal").next!, "pay-antlers");
    lesson("heal");
    expect(songSlots(store.get().engine.flags)).toEqual(["bog", "heal", "sleep", null, null]);
  });
});

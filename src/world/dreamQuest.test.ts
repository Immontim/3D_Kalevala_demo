import { describe, expect, it } from "vitest";
import { parseCampaign, serializeCampaign, tryAddItem, tryEquipItem, tryTakeSceneItem, type CampaignState } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { reclaimStolenGear, robHero } from "../map/defeat";
import { activeLongEffects, addCurse, curseCount, DREAM_CURSES, longEffectModifiers, withoutCurses } from "../map/longEffects";
import { newCampaign } from "../map/storage";
import { sceneForMapSite } from "../map/sites";
import { WORLD_MINUTES_PER_DAY } from "../map/uiState";
import { GAME_WORLD } from "./content";
import { drinkDarkDream, hasPowerRune, learnPowerRune } from "./dreamQuest";
import { dreamHerbs } from "./herbNeeds";
import { questJournalEntries } from "./questJournal";
import { createWorldRuntime, type ActiveDialogue } from "./runtime";
import { withFlag } from "./state";

const reload = (state: CampaignState) => parseCampaign(serializeCampaign(state))!;

function setup() {
  const store = createCampaignStore(newCampaign(42), () => true);
  const runtime = createWorldRuntime(store, GAME_WORLD);
  const talk = (scene: string, npc: string) => runtime.startDialogue(scene, npc)!;
  const choose = (entry: ActiveDialogue, choice: string) => {
    const result = runtime.choose(entry, choice);
    if (!result.saved) throw new Error(choice + " " + result.reason);
    return result;
  };
  const ids = (entry: ActiveDialogue) => entry.view.choices.map(({ id }) => id);
  const flag = (id: string, value = true) => store.update((s) => ({ ...s, engine: withFlag(s.engine, id, value) }));
  const muori = () => talk("muori", "muori");
  const smith = () => talk("smithy", "seppa");
  const entry = () => questJournalEntries(store.get(), "fi").find(({ id }) => id === "power-rune");
  return { store, talk, choose, ids, flag, muori, smith, entry };
}

describe("Kalevalan uni", () => {
  it.each([["lakeside", "tietaja"], ["sagehome", "runolaulaja"]])("seppä → %s → itse löydettävä muori → suo → malja → uusinta → paja", (scene, npc) => {
    const { store, talk, choose, ids, flag, muori, smith, entry } = setup();
    expect(ids(talk(scene, npc))).not.toContain("ask-dream");
    expect(ids(muori())).not.toContain("ask-dark-dream");
    choose(smith(), "ask-runes");
    expect(entry()?.site?.id).toBe("lakeside");
    const sage = choose(talk(scene, npc), "ask-dream").next!;
    choose(sage, "ask-brew");
    expect(entry()?.site).toBeUndefined();
    expect(entry()?.text).not.toContain("muori");
    flag("herbs.viperSlain");
    flag("herbs.viper");
    choose(muori(), "ask-dark-dream");
    expect(entry()?.site?.id).toBe("herbbog");
    expect(sceneForMapSite("herbbog", store.get().world.siteInstances, store.get().engine.flags)).toBe("herbbog");
    expect(dreamHerbs(store.get().engine.flags)).toEqual({ mushrooms: true, viper: true });
    flag("dream.mushrooms");
    expect(ids(muori())).not.toContain("give-dream");
    flag("dream.viper");
    const cup = choose(muori(), "give-dream").next!;
    expect(store.get().engine.flags["herbs.viper"]).toBe(true);
    expect(dreamHerbs(store.get().engine.flags)).toEqual({ mushrooms: false, viper: false });
    expect(curseCount(store.get())).toBe(0);
    expect(choose(cup, "drink-dream").actions).toContainEqual({ kind: "startEncounter", encounterId: "dream" });
    store.update(reload);
    expect(store.get().engine.flags["dream.pending"]).toBe(true);
    expect(curseCount(store.get())).toBe(1);
    flag("dream.pending", false);
    choose(choose(muori(), "retry-dream").next!, "drink-dream");
    expect(curseCount(store.get())).toBe(1);
    flag("dream.pending", false);
    store.update(learnPowerRune);
    store.update(learnPowerRune);
    expect(ids(muori())).not.toContain("retry-dream");
    expect(store.get().engine.counters["riimuseppo.praise"]).toBe(10);
    expect(hasPowerRune(store.get())).toBe(false);
    choose(choose(smith(), "ask-forge").next!, "forge-power");
    store.update(reload);
    expect(entry()).toBeUndefined();
    expect(hasPowerRune(store.get())).toBe(true);
    expect(ids(smith())).not.toContain("ask-forge");
  });

  it("arpoo kuusi mahdollista kirousta, jotka eivät kasaudu tai kumoa toista kirousta", () => {
    let state = addCurse(newCampaign(13), "pohja_breath");
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) {
      state = drinkDarkDream(state);
      expect(curseCount(state)).toBe(2);
      const effect = activeLongEffects(state).find(({ id }) => id !== "pohja_breath")!;
      const mod = longEffectModifiers(state).find(({ id }) => id.includes(effect.id))!;
      expect(["maxHp", "maxStamina"]).toContain(mod.stat);
      expect([-10, -15, -20]).toContain(mod.add);
      seen.add(effect.id);
    }
    expect(seen).toEqual(new Set(DREAM_CURSES));
    expect(curseCount(withoutCurses(state))).toBe(0);
    state.world.worldMinutes += 3 * WORLD_MINUTES_PER_DAY;
    expect(activeLongEffects(state).map(({ id }) => id)).toEqual(["pohja_breath"]);
  });

  it("riimu seuraa yhtä aseyksilöä vaihdossa, tallennuksessa ja ryöstössä", () => {
    const s = newCampaign(42);
    s.player.equipment.mainHand = "sword";
    s.player.mainHandRune = "power";
    s.player.inventory = { backpack: null, stacks: [{ itemId: "sword", quantity: 1 }] };
    const alt = reload(tryEquipItem(s, "sword", 0).state);
    expect(hasPowerRune(alt)).toBe(false);
    expect(alt.player.inventory.stacks[0].rune).toBe("power");
    const restored = tryEquipItem(alt, "sword", 0).state;
    expect(hasPowerRune(restored)).toBe(true);
    restored.player.equipment = { ...restored.player.equipment, offHand: null, head: null, torso: null, hands: null, legs: null };
    const robbed = reload(robHero(restored, 0).state);
    expect(hasPowerRune(robbed)).toBe(false);
    const stolen = robbed.stolenGear![0];
    expect(stolen.rune).toBe("power");
    const loot = tryTakeSceneItem(robbed, { ...stolen, siteId: "test", instanceId: "test.sword", takeMode: "allowed" });
    expect(loot.status).toBe("taken");
    const recovered = reclaimStolenGear(loot.state, stolen);
    expect(recovered.player.inventory.stacks[0].rune).toBe("power");
    expect(recovered.stolenGear).toBeUndefined();
    recovered.player.inventory = tryAddItem(recovered.player.inventory, "spear", 1)!;
    expect(hasPowerRune(tryEquipItem(recovered, "spear").state)).toBe(false);
  });
});

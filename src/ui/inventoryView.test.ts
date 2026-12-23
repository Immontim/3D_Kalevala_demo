import { describe, expect, it } from "vitest";
import { createCampaign, tryAddItem, tryEquipItem, tryUnequipItem } from "../map/campaign";
import { applyCampaignStatModifiers } from "../map/transition";
import { baseStats, type Modifier } from "../stats";
import { makeAttack, strikeDamage, WEAPONS } from "../combat";
import { discardCampaignInventoryStack, inventoryViewModel } from "./inventoryView";
import { allocatePoints, gainXp, heroStats } from "../progression";
import { attributeRows, xpLabel } from "./heroProgress";

describe("inventoryViewModel", () => {
  it("näyttää tason sisäisen XP:n ja taivaanraudan vahingon Voiman kanssa kerran", () => {
    const state = gainXp(createCampaign(), 240);
    state.player.equipment.mainHand = "sky_iron_sword";
    expect(xpLabel(heroStats(state.player))).toContain("40 / 280 XP");
    const next = allocatePoints(state, { strength: 1, resilience: 0, will: 0 });
    expect(inventoryViewModel(next).baseDamage).toBeCloseTo(26 * 1.04);
    expect(attributeRows(next.player)[0]).toMatchObject({ level: 1, value: expect.stringContaining("104") });
  });

  it("näyttää ylimmän tason ja molemmat Sitkeyden ja Tahdon kertoimet", () => {
    const state = gainXp(createCampaign(), 3300);
    const next = allocatePoints(state, { strength: 0, resilience: 2, will: 3 });
    expect(xpLabel(heroStats(next.player))).not.toContain("/");
    const [, resilience, will] = attributeRows(next.player);
    expect(resilience.value).toMatch(/106.*108/);
    expect(will.value).toMatch(/124.*112/);
  });

  it("näyttää vain osatut laulut samassa järjestyksessä kuin laulun valinta", () => {
    const state = createCampaign();
    expect(inventoryViewModel(state).songs).toEqual(["bog", null, null, null, null]);
    state.engine.flags["song.sleep.learned"] = true;
    state.engine.flags["song.strength.learned"] = true;
    expect(inventoryViewModel(state).songs).toEqual(["bog", "sleep", null, "strength", null]);
  });

  it("käyttää samaa nälästä riippuvaa voimaa ja aseen kerrointa kuin taistelu", () => {
    const state = createCampaign();
    const base = baseStats("hero");
    const actor = { base, stats: base, mods: [] as Modifier[], hp: 100, stamina: 100 };
    state.player.equipment.mainHand = "sky_iron_sword";
    const attack = makeAttack(WEAPONS.sky_iron_sword, "slash", "light");
    for (const [satiety, damage] of [[49, 20.8], [0, 15.6], [50, 26]]) {
      state.player.satiety = satiety;
      applyCampaignStatModifiers(actor, state);
      expect(inventoryViewModel(state).baseDamage).toBeCloseTo(damage);
      expect(strikeDamage(actor.stats.power, attack, "hit", "idle")).toBeCloseTo(damage);
    }
  });

  it("nahkahanskat vähentävät jäljelle jäävää vahinkoa viisi prosenttia vain puettuina", () => {
    const state = createCampaign();
    state.player.inventory = tryAddItem(state.player.inventory, "leather_gloves", 1)!;
    expect(inventoryViewModel(state).damageReduction).toBe(0);
    const worn = tryEquipItem(state, "leather_gloves").state;
    expect(inventoryViewModel(worn).damageReduction).toBeCloseTo(0.05);
    worn.player.equipment.torso = "ring_mail";
    worn.player.equipment.legs = "iron_greaves";
    expect(inventoryViewModel(worn).damageReduction).toBeCloseTo(0.232875, 6);
    const removed = tryUnequipItem(worn, "hands").state;
    expect(inventoryViewModel(removed).damageReduction).toBeCloseTo(0.1925);
  });

  it("näyttää rengaspaidan ja säärisuojien yhteisen prosenttisuojan", () => {
    const state = createCampaign();
    expect(inventoryViewModel(state).damageReduction).toBe(0);
    state.player.equipment.torso = "ring_mail";
    expect(inventoryViewModel(state).damageReduction).toBeCloseTo(0.15);
    state.player.equipment.legs = "iron_greaves";
    expect(inventoryViewModel(state).damageReduction).toBeCloseTo(0.1925);
    state.player.equipment.torso = null;
    expect(inventoryViewModel(state).damageReduction).toBeCloseTo(0.05);
    state.player.equipment.legs = null;
    expect(inventoryViewModel(state).damageReduction).toBe(0);
  });

  it("antaa seitsemän varustepaikkaa, reppupaikan ja kuusi peruspaikkaa ilman DOM-riippuvuutta", () => {
    const model = inventoryViewModel(createCampaign());
    expect(model.equipment.map((entry) => entry.slot)).toEqual([
      "head", "torso", "hands", "legs", "feet", "mainHand", "offHand",
    ]);
    expect(model.backpack).toBeNull();
    expect(model.quickSlots).toEqual([
      { itemId: "sword", owned: true }, { itemId: null, owned: true }, { itemId: null, owned: true },
      { itemId: null, owned: true }, { itemId: "bow", owned: true },
    ]);
    expect(model.baseStacks).toHaveLength(6);
    expect(model.extraStacks).toHaveLength(0);
    expect(model.baseStacks.slice(0, 4)).toEqual([
      { itemId: "barley_flatbread", quantity: 3 }, { itemId: "bow", quantity: 1 }, { itemId: "arrow", quantity: 15 }, null,
    ]);
  });

  it("pikavalinta 5 on puuttuva, jos jousta ei ole inventaariossa", () => {
    const state = createCampaign();
    state.player.inventory.stacks = state.player.inventory.stacks.filter((stack) => stack.itemId !== "bow");
    expect(inventoryViewModel(state).quickSlots[4]).toEqual({ itemId: "bow", owned: false });
  });

  it("näyttää tuohikontin erillisessä reppupaikassa ja avaa kuusi lisäpaikkaa", () => {
    const state = createCampaign();
    state.player.inventory = tryAddItem(state.player.inventory, "birch_bark_pack", 1)!;
    const model = inventoryViewModel(state);
    expect(model.backpack).toBe("birch_bark_pack");
    expect(model.extraCapacity).toBe(6);
    expect(model.extraStacks).toEqual([null, null, null, null, null, null]);
  });

  it("näyttää ison tuohikontin kanssa yhteensä 18 tavarapaikkaa", () => {
    const state = createCampaign();
    state.player.inventory = tryAddItem(state.player.inventory, "large_birch_bark_pack", 1)!;
    const model = inventoryViewModel(state);
    expect(model.backpack).toBe("large_birch_bark_pack");
    expect(model.extraCapacity).toBe(12);
    expect(model.extraStacks).toHaveLength(12);
    expect(model.baseStacks).toHaveLength(6);
  });

  it("heijastaa atomisen varustevaihdon malliin", () => {
    const state = createCampaign();
    state.player.inventory = tryAddItem(state.player.inventory, "spear", 1)!;
    const changed = tryEquipItem(state, "spear").state;
    const model = inventoryViewModel(changed);
    expect(model.equipment.find((entry) => entry.slot === "mainHand")?.itemId).toBe("spear");
    expect(model.equipment.find((entry) => entry.slot === "offHand")?.itemId).toBe("round_shield");
    expect([...model.baseStacks, ...model.extraStacks]).toContainEqual({ itemId: "sword", quantity: 1 });
    expect([...model.baseStacks, ...model.extraStacks]).not.toContainEqual({ itemId: "round_shield", quantity: 1 });
  });

  it("tuhoaa täsmälleen valitun tavararuudun koko pinon muuttamatta lähtötilaa", () => {
    const state = createCampaign();
    state.player.inventory.stacks = [
      { itemId: "barley_flatbread", quantity: 3 },
      { itemId: "dried_fish", quantity: 2 },
      { itemId: "barley_flatbread", quantity: 1 },
    ];

    const next = discardCampaignInventoryStack(state, 0);

    expect(next?.player.inventory.stacks).toEqual([
      { itemId: "dried_fish", quantity: 2 },
      { itemId: "barley_flatbread", quantity: 1 },
    ]);
    expect(state.player.inventory.stacks).toEqual([
      { itemId: "barley_flatbread", quantity: 3 },
      { itemId: "dried_fish", quantity: 2 },
      { itemId: "barley_flatbread", quantity: 1 },
    ]);
  });
});

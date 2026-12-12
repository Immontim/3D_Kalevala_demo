import { describe, expect, it } from "vitest";
import { LOOTED_SHIELD_CONDITION, ambushLoot, ambushLootFromRolls, lootAfterFall } from "./ambush";
import { ARMOUR, helmetBreaks } from "./combat";
import { createCampaign, itemCondition, tryTakeSceneItem } from "./map/campaign";

describe("kypärän hajoaminen", () => {
  it("irronnut kypärä hajoaa neljäsosalla kerroista", () => {
    expect(ARMOUR.helmetBreak).toBe(0.25);
    expect(helmetBreaks(0)).toBe(true);
    expect(helmetBreaks(0.2499)).toBe(true);
    expect(helmetBreaks(0.25)).toBe(false);
    expect(helmetBreaks(0.99)).toBe(false);
  });
});

describe("kaatuneen kilpi saaliina", () => {
  it("kilpimiehen tyhjästä osuudesta 10 % on kilpi 75 %:n kunnossa, muut saaliit ennallaan", () => {
    expect(ambushLootFromRolls(0.6, 0, "sword", true)).toEqual({ itemId: "round_shield", quantity: 1, condition: 0.75 });
    expect(ambushLootFromRolls(0.699999, 0.9, "axe", true)).toMatchObject({ itemId: "round_shield" });
    expect(ambushLootFromRolls(0.7, 0, "sword", true)).toBeNull();
    expect(ambushLootFromRolls(0.65, 0, "sword", false)).toBeNull();
    expect(ambushLootFromRolls(0.55, 0.9, "sword", true)).toEqual({ itemId: "sword", quantity: 1 });
    expect(ambushLootFromRolls(0.35, 0.9, "sword", true)).toEqual({ itemId: "dried_fish", quantity: 2 });
    expect(LOOTED_SHIELD_CONDITION).toBe(0.75);
  });

  it("arpoo kilven saman verran kuin oman aseen", () => {
    let shields = 0, weapons = 0;
    for (let seed = 0; seed < 4000; seed++) {
      const loot = ambushLoot(seed, 0, "sword", true);
      if (loot?.itemId === "round_shield") shields++;
      if (loot?.itemId === "sword" || loot?.itemId === "broken_sword") weapons++;
      // Sama siemen ilman kilpeä antaa saman saaliin, paitsi kilven tilalle tyhjän.
      const plain = ambushLoot(seed, 0, "sword");
      expect(plain).toEqual(loot?.itemId === "round_shield" ? null : loot);
    }
    expect(shields / 4000).toBeGreaterThan(0.08);
    expect(shields / 4000).toBeLessThan(0.12);
    expect(Math.abs(shields - weapons) / 4000).toBeLessThan(0.03);
  });

  it("taistelussa hajonnutta kilpeä ei voi ryöstää", () => {
    const shield = { itemId: "round_shield" as const, quantity: 1 as const, condition: 0.75 };
    expect(lootAfterFall(shield, true)).toBe(shield);
    expect(lootAfterFall(shield, false)).toBeNull();
    const fish = { itemId: "dried_fish" as const, quantity: 1 as const };
    expect(lootAfterFall(fish, false)).toBe(fish);
  });

  it("ryöstetty kilpi tulee tavaroihin omaan ruutuunsa 75 %:n kunnossa", () => {
    const result = tryTakeSceneItem(createCampaign(), {
      instanceId: "ambush-corpse:1:n:0:loot", siteId: "ambush-corpse:1:n:0",
      itemId: "round_shield", quantity: 1, takeMode: "allowed", condition: 0.75,
    });
    expect(result.status).toBe("taken");
    const shield = result.state.player.inventory.stacks.find((stack) => stack.itemId === "round_shield")!;
    expect(itemCondition(shield)).toBe(0.75);
    expect(result.state.player.equipment.offHand).toBe("round_shield");
  });
});

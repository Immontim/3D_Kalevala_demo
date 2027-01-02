import { describe, expect, it } from "vitest";
import { LOOTED_SHIELD_CONDITION, ambushLoot, ambushLootFromRolls } from "./ambush";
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
  const look = { character: "pohja", loadout: "sword_shield" } as const;

  it("ehjä kilpi voi jäädä muun saaliin lisäksi 75 %:n kunnossa", () => {
    const rolls = { fish: 0, bronze: 0, weapon: 0, damage: 0.9, armour: 0.099, arrows: 0 };
    const other = [{ itemId: "dried_fish", quantity: 1 }, { itemId: "bronze_ring", quantity: 1 }, { itemId: "sword", quantity: 1 }];
    expect(ambushLootFromRolls(rolls, "sword", true, look, false)).toEqual([
      ...other, { itemId: "round_shield", quantity: 1, condition: 0.75 },
    ]);
    expect(ambushLootFromRolls(rolls, "sword", false, look, false)).toEqual(other);
    expect(ambushLootFromRolls({ ...rolls, armour: 0.1 }, "sword", true, look, false)).toEqual(other);
    expect(LOOTED_SHIELD_CONDITION).toBe(0.75);
  });

  it("arpoo kilven saman verran kuin oman aseen", () => {
    let shields = 0, weapons = 0;
    for (let seed = 0; seed < 4000; seed++) {
      const loot = ambushLoot(seed, 0, "sword", true, look, false);
      if (loot.some(item => item.itemId === "round_shield")) shields++;
      if (loot.some(item => item.itemId === "sword" || item.itemId === "broken_sword")) weapons++;
      // Sama siemen ilman kilpeä antaa saman saaliin, paitsi kilven tilalle tyhjän.
      const plain = ambushLoot(seed, 0, "sword", false, look, false);
      expect(plain).toEqual(loot.filter(item => item.itemId !== "round_shield"));
    }
    expect(shields / 4000).toBeGreaterThan(0.08);
    expect(shields / 4000).toBeLessThan(0.12);
    expect(Math.abs(shields - weapons) / 4000).toBeLessThan(0.03);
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

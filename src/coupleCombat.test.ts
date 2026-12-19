import { describe, expect, it } from "vitest";
import { rescueLootRoll } from "./ambush";
import { CHARACTERS, WEAPONS, makeAttack } from "./combat";
import {
  COUPLE_AI,
  COUPLE_DEFEND_SHARE,
  FALLEN_MAN_LOOT_INDEX,
  FALLEN_WOMAN_LOOT_INDEX,
  coupleVariant,
  fallenManLootFromRoll,
  fallenWomanLootFromRoll,
} from "./coupleCombat";
import { ITEMS } from "./map/campaign";

describe("matkalaisparin kohtaaminen", () => {
  it("puolet kohtaamisista on puolustusta ja puolet pakoa", () => {
    expect(COUPLE_DEFEND_SHARE).toBe(0.5);
    expect(coupleVariant(0)).toBe("defend");
    expect(coupleVariant(0.49)).toBe("defend");
    expect(coupleVariant(0.5)).toBe("flee");
    expect(coupleVariant(0.99)).toBe("flee");
  });

  it("mies on nuoren urhon tasoa ja pari pakenee soturia hitaammin", () => {
    expect([CHARACTERS.matkamies.hp, CHARACTERS.matkamies.stamina]).toEqual([CHARACTERS.urho.hp, CHARACTERS.urho.stamina]);
    // Viivyttelevä sankari ei ehdi apuun: soturi saa pakenevat kiinni.
    expect(COUPLE_AI.fleeSpeed).toBeLessThan(CHARACTERS.pohja.moveSpeed);
  });

  it("tikari on miekkaa lyhyempi ja heikompi, ja sitä ei voi pukea käteen", () => {
    for (const kind of ["slash", "thrust", "overhead"] as const) {
      const dagger = makeAttack(WEAPONS.dagger, kind, "light"), sword = makeAttack(WEAPONS.sword, kind, "light");
      expect(dagger.range).toBeLessThan(sword.range);
      expect(dagger.timing.windup).toBeLessThan(sword.timing.windup);
    }
    expect(WEAPONS.dagger.damage).toBeLessThan(WEAPONS.sword.damage);
    expect(ITEMS.dagger).not.toHaveProperty("equipmentSlot");
  });

  it("kaatuneelta mieheltä 10 % tikari, 20 % rieska, naiselta 20 % solki, muuten ei mitään", () => {
    expect(fallenManLootFromRoll(0)).toEqual({ itemId: "dagger", quantity: 1 });
    expect(fallenManLootFromRoll(0.099)).toEqual({ itemId: "dagger", quantity: 1 });
    expect(fallenManLootFromRoll(0.1)).toEqual({ itemId: "barley_flatbread", quantity: 1 });
    expect(fallenManLootFromRoll(0.299)).toEqual({ itemId: "barley_flatbread", quantity: 1 });
    expect(fallenManLootFromRoll(0.3)).toBeNull();
    expect(fallenWomanLootFromRoll(0.199)).toEqual({ itemId: "bronze_spiral_clasp", quantity: 1 });
    expect(fallenWomanLootFromRoll(0.2)).toBeNull();
  });

  it("saalis tulee väijytyssiemenestä omalta kanavaltaan, ja osuudet pitävät", () => {
    expect(rescueLootRoll(77, FALLEN_MAN_LOOT_INDEX)).toBe(rescueLootRoll(77, FALLEN_MAN_LOOT_INDEX));
    expect(rescueLootRoll(77, FALLEN_MAN_LOOT_INDEX)).not.toBe(rescueLootRoll(77, FALLEN_WOMAN_LOOT_INDEX));
    const seeds = Array.from({ length: 4000 }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);
    const share = (pick: (seed: number) => boolean) => seeds.filter(pick).length / seeds.length;
    expect(share((s) => fallenManLootFromRoll(rescueLootRoll(s, FALLEN_MAN_LOOT_INDEX))?.itemId === "dagger")).toBeCloseTo(0.1, 1);
    expect(share((s) => fallenManLootFromRoll(rescueLootRoll(s, FALLEN_MAN_LOOT_INDEX))?.itemId === "barley_flatbread")).toBeCloseTo(0.2, 1);
    expect(share((s) => fallenWomanLootFromRoll(rescueLootRoll(s, FALLEN_WOMAN_LOOT_INDEX)) !== null)).toBeCloseTo(0.2, 1);
  });
});

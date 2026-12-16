import { describe, expect, it } from "vitest";
import { shouldFightAlly } from "./allyCombat";
import { CHARACTERS, STAFF_GUARD, STYLES, WEAPONS, makeAttack, resolveHit } from "./combat";

describe("väijytetyn kauppiaan taistelu", () => {
  it("soturi käy kauppiaan kimppuun, kunnes sankari tulee lähelle tai osuu", () => {
    const base = { onAlly: true, playerDistance: 14, allyDistance: 5, sincePlayerHit: 99 };
    expect(shouldFightAlly(base)).toBe(true);
    expect(shouldFightAlly({ ...base, playerDistance: 2 })).toBe(false);
    expect(shouldFightAlly({ ...base, sincePlayerHit: 1 })).toBe(false);
  });

  it("kohde ei vaihdu edestakaisin sankarin seistessä rajalla", () => {
    const near = { playerDistance: 4, allyDistance: 2.5, sincePlayerHit: 99 };
    expect(shouldFightAlly({ ...near, onAlly: true })).toBe(true);
    expect(shouldFightAlly({ ...near, onAlly: false })).toBe(false);
    expect(shouldFightAlly({ ...near, onAlly: false, playerDistance: 9 })).toBe(true);
  });

  it("poikittain nostettu sauva torjuu edestä kaikki iskusuunnat, mutta ei selkään lyötyä", () => {
    const attacker = { distance: 1.2, angleToDefender: 0 };
    const guard = { state: "block" as const, blockStart: -99, shield: STAFF_GUARD, stance: "overhead" as const, blockArc: WEAPONS.staff.blockArc };
    for (const style of STYLES) {
      const strike = makeAttack(WEAPONS.sword, style, "heavy");
      expect(resolveHit(attacker, { ...guard, angleToAttacker: 0 }, 10, strike)).toBe("blocked");
      expect(resolveHit(attacker, { ...guard, angleToAttacker: Math.PI }, 10, strike)).toBe("hit");
    }
  });

  it("kauppias on nuoren urhon tasoa ja sauva keihästä heikompi", () => {
    expect([CHARACTERS.kulkukauppias.hp, CHARACTERS.kulkukauppias.stamina]).toEqual([CHARACTERS.urho.hp, CHARACTERS.urho.stamina]);
    const staff = makeAttack(WEAPONS.staff, "thrust", "light"), spear = makeAttack(WEAPONS.spear, "thrust", "light");
    expect(staff.damage).toBeLessThan(spear.damage);
    expect(staff.range).toBeLessThan(spear.range);
  });
});

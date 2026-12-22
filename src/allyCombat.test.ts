import { describe, expect, it } from "vitest";
import { ALLY_AI, shouldFightAlly } from "./allyCombat";
import { BLOCK_RAISE, CHARACTERS, STAFF_GUARD, STYLES, WEAPONS, enemyAttackTiming, makeAttack, resolveHit, timeToImpact } from "./combat";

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

  it("miehen kimpussa oleva soturi vaihtaa sankariin vasta osumasta", () => {
    const engaged = { onAlly: true, playerDistance: 1.5, allyDistance: 2, sincePlayerHit: 99, holdsFoes: true };
    expect(shouldFightAlly(engaged)).toBe(true);
    expect(shouldFightAlly({ ...engaged, sincePlayerHit: 1 })).toBe(false);
    // Vasta miestä kohti juoksevan soturin tielle voi yhä astua, ja kauppiaan kohdalla läheisyys riittää.
    expect(shouldFightAlly({ ...engaged, allyDistance: 7 })).toBe(false);
    expect(shouldFightAlly({ ...engaged, playerDistance: 1, allyDistance: 2, holdsFoes: false })).toBe(false);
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

  it("hidas reaktio päästää osan nopeista kevyistä iskuista läpi, mutta raskaan noston hän ehtii aina torjua", () => {
    // Kauppiaan pitää olla haavoittuva myös yhtä soturia vastaan (omistaja 2026-12-18).
    const slowest = ALLY_AI.reactMin + ALLY_AI.reactRandom;
    const room = (weapon: keyof typeof WEAPONS, kind: "slash" | "thrust" | "overhead", weight: "light" | "heavy") =>
      timeToImpact(0, enemyAttackTiming(makeAttack(WEAPONS[weapon], kind, weight), 1)) - BLOCK_RAISE.spear - 0.03;
    for (const weapon of ["sword", "axe", "spear"] as const) {
      for (const kind of STYLES) {
        expect(slowest, `${weapon} ${kind} kevyt`).toBeGreaterThan(room(weapon, kind, "light"));
        expect(ALLY_AI.reactMin, `${weapon} ${kind} kevyt`).toBeLessThan(room(weapon, kind, "light"));
        expect(slowest, `${weapon} ${kind} raskas`).toBeLessThan(room(weapon, kind, "heavy"));
      }
    }
  });
});

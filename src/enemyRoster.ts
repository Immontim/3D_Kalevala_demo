import type { FighterLook } from "./fighter";

export interface EnemyRosterMember extends FighterLook {
  /** Jousimiehen viini. Varsinainen loadout on lähitaisteluvarustus. */
  bowArrows?: number;
}

/** Pohjan soturilla on taisteluhansikkaat noin joka kolmannessa kohtaamisessa (omistaja 2026-12-14). */
export const POHJA_GLOVE_CHANCE = 1 / 3;

/**
 * Arpoo Pohjan soturin hansikkaat, ellei niitä ole jo päätetty (null = arvottu ilman). Hansikkaat vähentävät
 * soturiin osuvaa vahinkoa samoin kuin pelaajalla (combat.ts ARMOUR.glovesDamage). Väri arvotaan tasan.
 */
export function withPohjaGloves<T extends FighterLook>(look: T, roll: () => number): T {
  if (look.character !== "pohja" || look.gloves !== undefined) return look;
  const worn = roll() < POHJA_GLOVE_CHANCE;
  const colour = roll() < 0.5 ? "brown" : "black";
  return { ...look, gloves: worn ? colour : null };
}

export const POHJA_ARCHER = {
  character: "pohja", loadout: "sword", build: "hoikka", ringMail: false, greaves: false, bowArrows: 4,
} as const satisfies EnemyRosterMember;

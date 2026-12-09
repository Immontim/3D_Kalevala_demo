import type { FighterLook } from "./fighter";

export interface EnemyRosterMember extends FighterLook {
  /** Jousimiehen viini. Varsinainen loadout on lähitaisteluvarustus. */
  bowArrows?: number;
}

export const POHJA_ARCHER = {
  character: "pohja", loadout: "sword", build: "hoikka", ringMail: false, greaves: false, bowArrows: 4,
} as const satisfies EnemyRosterMember;

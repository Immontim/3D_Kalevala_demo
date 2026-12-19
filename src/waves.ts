// Leirin aaltotaistelun kiinteä aaltolista (V7). Puhdas data: ei Three.js:ää, joten sisältö on testattavissa.
//
// Soturiluokka määrää elämän, kestävyyden ja voiman. Aalto määrää tekoälyn taidon.
import { POHJA_ARCHER, type EnemyRosterMember } from "./enemyRoster";
import type { CharacterId } from "./fighter";

export interface WaveEnemy extends EnemyRosterMember {
  character: Exclude<CharacterId, "hero">;
  rank: number;
}

/** Viisi aaltoa; viimeisessä on kolme vihollista. Voitto = viimeisen aallon kaatuminen. */
export const CAMPAIGN_WAVES: readonly (readonly WaveEnemy[])[] = [
  /* 1 */ [{ character: "urho", loadout: "sword", rank: 2 }],
  /* 2 */ [{ character: "pohja", loadout: "sword_shield", rank: 3 }],
  /* 3 */ [{ character: "urho", loadout: "spear", rank: 2 }, { character: "pohja", loadout: "sword", rank: 3 }],
  /* 4 */ [{ character: "pohja", loadout: "spear", rank: 3 }, { character: "pohja", loadout: "sword_shield", rank: 4 }],
  /* 5 */ [{ character: "urho", loadout: "spear", rank: 4 }, { character: "pohja", loadout: "sword_shield", rank: 5 }, { ...POHJA_ARCHER, rank: 4 }],
];

export const FINAL_WAVE = CAMPAIGN_WAVES.length;

/** Vihollisten kokonaismäärä koko taistelussa (loppuruudun tilasto). */
export const TOTAL_ENEMIES = CAMPAIGN_WAVES.reduce((sum, wave) => sum + wave.length, 0);

/** Aallon (1-pohjainen) vastustajat; ulkopuolinen numero rajataan. */
export function waveEnemies(wave: number): readonly WaveEnemy[] {
  return CAMPAIGN_WAVES[Math.max(1, Math.min(FINAL_WAVE, Math.round(wave))) - 1];
}

/** Tekoälyn taso aallolla: aalto 1 = taso 0 (perus), sitten +1 aaltoa kohti. Vaikuttaa vain torjuntaan ja ennakointiin. */
export function aiLevelForWave(wave: number): number {
  return Math.max(0, wave - 1);
}

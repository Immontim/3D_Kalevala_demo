import { describe, expect, it } from "vitest";
import { WARRIOR_CLASSES } from "./ambush";
import { CAMPAIGN_WAVES, FINAL_WAVE, TOTAL_ENEMIES, aiLevelForWave, waveEnemies } from "./waves";

const label = (wave: number) => waveEnemies(wave).map((e) => `${e.character}/${e.loadout}`);

describe("leirin aallot (V7)", () => {
  it("noudattaa omistajan listaa: viisi aaltoa, viimeisessä kolme vihollista", () => {
    expect(FINAL_WAVE).toBe(5);
    expect(label(1)).toEqual(["urho/sword"]);
    expect(label(2)).toEqual(["pohja/sword_shield"]);
    expect(label(3)).toEqual(["urho/spear", "pohja/sword"]);
    expect(label(4)).toEqual(["pohja/spear", "pohja/sword_shield"]);
    expect(label(5)).toEqual(["urho/spear", "pohja/sword_shield", "pohja/sword"]);
    expect(CAMPAIGN_WAVES.map((w) => w.length)).toEqual([1, 1, 2, 2, 3]);
    expect(TOTAL_ENEMIES).toBe(9);
  });

  it("vain viimeisessä aallossa on jousimies, jolla on miekka ja panssaripaidaton vartalo", () => {
    expect(CAMPAIGN_WAVES.map((wave) => wave.filter((enemy) => enemy.bowArrows !== undefined).length))
      .toEqual([0, 0, 0, 0, 1]);
    expect(waveEnemies(FINAL_WAVE)).toContainEqual(expect.objectContaining({
      character: "pohja", loadout: "sword", build: "hoikka", ringMail: false, bowArrows: 4,
    }));
  });

  it("aaltonumero rajataan listaan (savutestien ohitus ei ylitä loppua)", () => {
    expect(waveEnemies(0)).toBe(waveEnemies(1));
    expect(waveEnemies(99)).toBe(waveEnemies(5));
  });

  it("nostaa soturiluokkia tavallisesta soturista viimeisen aallon veteraaneihin ja eliittiin", () => {
    expect(CAMPAIGN_WAVES.map(wave => wave.map(enemy => WARRIOR_CLASSES[enemy.rank].hp)))
      .toEqual([[80], [85], [80, 85], [85, 100], [100, 110, 100]]);
    expect(waveEnemies(FINAL_WAVE).find(enemy => enemy.rank === 5)?.loadout).toBe("sword_shield");
  });

  it("tekoälyn taito kasvaa hitaasti: aalto 1 on perustasolla ja jokainen seuraava yhden askeleen taitavampi", () => {
    expect([1, 2, 3, 4, 5].map(aiLevelForWave)).toEqual([0, 1, 2, 3, 4]);
    expect(aiLevelForWave(0)).toBe(0);
  });
});

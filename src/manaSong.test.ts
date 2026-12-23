import { describe, expect, it } from "vitest";
import { MANA_SONG, MANA_VERSES, createManaState, loseManaDuel, manaProgress, stepMana, type ManaState, type ManaTick } from "./manaSong";

function run(state: ManaState, seconds: number, tick: Partial<ManaTick> = {}) {
  const kinds: string[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    const out = stepMana(state, { dt: 0.05, ready: true, knowsSleep: false, escaping: false, ...tick });
    state = out.state;
    kinds.push(...out.effects.map((e) => e.kind));
  }
  return { state, kinds };
}
const FULL = MANA_SONG.delay + MANA_SONG.spread + MANA_VERSES.length * MANA_SONG.verseSeconds;

describe("Louhen manan laulu", () => {
  it("ilman Pohjolan unta kaikki säkeet kuuluvat ja sitten pelaaja kaatuu kerran", () => {
    const { state, kinds } = run(createManaState(), FULL + 3);
    expect(kinds).toEqual(["spread-arms", ...MANA_VERSES.map(() => "verse"), "player-falls"]);
    expect(state.phase).toBe("done");
    expect(manaProgress(state)).toBe(1);
  });
  it("pakoaikaa on säkeiden alusta yli 14 sekuntia", () => {
    expect(MANA_VERSES.length * MANA_SONG.verseSeconds).toBeGreaterThan(14);
    expect(run(createManaState(), FULL - 0.3).kinds).not.toContain("player-falls");
  });
  it("polunsuussa häipyvä pelaaja ehtii pakoon", () => {
    expect(run(createManaState(), FULL + 1, { escaping: true }).kinds).not.toContain("player-falls");
  });
  it("Pohjolan unen osaava saa kaksinlaulun, eikä Louhen laulu etene sen aikana", () => {
    const { state, kinds } = run(createManaState(), FULL + 10, { knowsSleep: true });
    expect(kinds).toEqual(["spread-arms", "open-duel"]);
    expect(state.phase).toBe("duel");
  });
  it("hävitty kaksinlaulu jatkuu säkeillä eikä avaudu uudelleen", () => {
    const duel = run(createManaState(), 5, { knowsSleep: true }).state;
    const lost = loseManaDuel(duel);
    expect(lost.effects).toEqual([{ kind: "verse", index: 0 }]);
    const { kinds } = run(lost.state, 20, { knowsSleep: true });
    expect(kinds).toEqual([...MANA_VERSES.slice(1).map(() => "verse"), "player-falls"]);
  });
  it("laulu odottaa, kunnes pelaaja on irti suosta", () => {
    expect(run(createManaState(), 10, { ready: false }).kinds).toEqual([]);
  });
});

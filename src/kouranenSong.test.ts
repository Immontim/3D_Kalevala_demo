import { describe, expect, it } from "vitest";
import { FIRE_VERSES, KOURANEN, rivalRunes } from "./kouranenSong";

describe("Kourasen laulu", () => {
  it("vastariimuja on kaksintaistelussa enemmän, ja osuma vaientaa ne", () => {
    expect(rivalRunes({ long: false, duel: false, silenced: false })).toBe(2);
    expect(rivalRunes({ long: false, duel: true, silenced: false })).toBe(3);
    expect(rivalRunes({ long: false, duel: true, silenced: true })).toBe(0);
  });

  it("pitkää laulua ei vaienneta, ja säkeitä on yksi iskua kohden", () => {
    expect(rivalRunes({ long: true, duel: true, silenced: true })).toBe(KOURANEN.rival.long);
    expect(FIRE_VERSES).toHaveLength(8);
  });
});

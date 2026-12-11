import { describe, expect, it } from "vitest";
import { ARCHER_SUPPORT, holdsForArcher, inArrowCorridor } from "./archerSupport";

describe("jousimiehen ampumalinja", () => {
  const from = { x: 0, z: 0 };
  const to = { x: 0, z: 10 };

  it("huomioi liittolaisen ja hänen liikevaransa myös varsinaisen osuma-alueen vieressä", () => {
    expect(inArrowCorridor(from, to, { x: 0.6, z: 5 }, 0.35)).toBe(true);
    expect(inArrowCorridor(from, to, { x: 0.9, z: 5 }, 0.35)).toBe(false);
  });

  it("ei käytä ääretöntä linjaa ampujan takana tai kohteen jälkeen", () => {
    expect(inArrowCorridor(from, to, { x: 0, z: -2 }, 0.35)).toBe(false);
    expect(inArrowCorridor(from, to, { x: 0, z: 12 }, 0.35)).toBe(false);
    expect(inArrowCorridor(from, from, from, 0.35)).toBe(false);
  });

  it("lähitaistelijat odottavat kolmea laukausta, paitsi jos sankari tulee lähelle tai aika täyttyy", () => {
    const { shots, maxWait, chargeDistance } = ARCHER_SUPPORT;
    expect(holdsForArcher(shots - 1, maxWait - 1, maxWait, chargeDistance + 1)).toBe(true);
    expect(holdsForArcher(shots, maxWait - 1, maxWait, chargeDistance + 1)).toBe(false);
    expect(holdsForArcher(0, maxWait, maxWait, chargeDistance + 1)).toBe(false);
    expect(holdsForArcher(0, 0, maxWait, chargeDistance)).toBe(false);
  });
});

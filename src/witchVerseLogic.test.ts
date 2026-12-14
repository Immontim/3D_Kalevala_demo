import { describe, expect, it } from "vitest";
import { WITCH_VERSE, arcHeight, createVerse, stepVerse, verseSweepHit } from "./witchVerseLogic";

describe("noitasäkeen liike", () => {
  it("kulkee kävelyvauhtia ja kääntyy rajoitetusti kohti pelaajaa", () => {
    const v = stepVerse(createVerse(0, 0, 0), { x: 10, z: 10 }, 1);
    expect(v.travelled).toBeCloseTo(WITCH_VERSE.speed);
    expect(v.yaw).toBeCloseTo(WITCH_VERSE.turnRate);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(WITCH_VERSE.speed);
    expect(v.homing).toBe(true);
  });

  it("lakkaa ohjautumasta, kun pelaaja jää sivulle tai taakse, eikä kierrä takaisin", () => {
    const passed = stepVerse(createVerse(0, 5, 0), { x: 0.5, z: 0 }, 0.1);
    expect(passed.homing).toBe(false);
    expect(passed.yaw).toBe(0);
    const later = stepVerse(passed, { x: 0, z: 0 }, 1);
    expect(later.yaw).toBe(0);
  });
});

describe("noitasäkeen osuma", () => {
  const player = { x: 0, z: 3, r: 0.4 };

  it("osuu edessä olevaan, kun kaari pyyhkäisee sen yli", () => {
    expect(verseSweepHit({ x: 0, z: 2.0 }, { x: 0, z: 2.5 }, 0, player)).toBeCloseTo((2.45 - 2.0) / 0.5);
    expect(verseSweepHit({ x: 0, z: 1.0 }, { x: 0, z: 1.5 }, 0, player)).toBeNull();
  });

  it("osuu kaaren koko leveydeltä mutta ei sen ohi", () => {
    expect(verseSweepHit({ x: 1.2, z: 2.5 }, { x: 1.2, z: 3 }, 0, player)).not.toBeNull();
    expect(verseSweepHit({ x: 1.5, z: 2.5 }, { x: 1.5, z: 3 }, 0, player)).toBeNull();
  });

  it("ei osu taakse jääneeseen", () => {
    expect(verseSweepHit({ x: 0, z: 4 }, { x: 0, z: 4.5 }, 0, player)).toBeNull();
  });

  it("kaari on pään korkuinen ja päät matalalla", () => {
    expect(arcHeight(0)).toBeCloseTo(WITCH_VERSE.apex);
    expect(arcHeight(1)).toBeCloseTo(WITCH_VERSE.endHeight);
  });
});

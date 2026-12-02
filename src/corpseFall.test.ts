import { describe, expect, it } from "vitest";
import { CORPSE_FOOTPRINT, bodyFits, headAngle, planFall, type DiscFree, type FallOption } from "./corpseFall";

const OPTIONS: FallOption[] = [
  { prone: false, bodyYaw: 0.25 },
  { prone: false, bodyYaw: -0.3 },
  { prone: false, bodyYaw: 0.1 },
  { prone: true, bodyYaw: -0.2 },
];

/** Ympyräesteet kuten törmäysmaailmassa. */
function rocks(...list: { x: number; z: number; r: number }[]): DiscFree {
  return (x, z, radius) => list.every((c) => Math.hypot(x - c.x, z - c.z) >= c.r + radius);
}
const open: DiscFree = () => true;

/** Jalanjäljen kaikki kiekot mahtuvat esteiden ulkopuolelle. */
function clear(plan: { x: number; z: number; yaw: number; pose: number }, free: DiscFree) {
  return bodyFits(plan.x, plan.z, headAngle(plan.yaw, OPTIONS[plan.pose]), free);
}

describe("planFall", () => {
  it("avoimella maalla kaatuu lyönnin antamaan asentoon ilman kiertoa tai siirtoa", () => {
    const plan = planFall(2, 3, 0.7, OPTIONS, [1, 0, 2], open);
    expect(plan).toEqual({ pose: 1, yaw: 0.7, x: 2, z: 3, fits: true });
  });

  it("pää ei mene selän takana olevaan lohkareeseen (kuvan tilanne)", () => {
    // Hahmo katsoo +z:aan, iso kivi (säde 1,84 m) on 0,5 m hänen takanaan.
    const free = rocks({ x: 0, z: -2.4, r: 1.84 });
    expect(planFall(0, 0, 0, OPTIONS, [0], open).fits).toBe(true);
    expect(bodyFits(0, 0, headAngle(0, OPTIONS[0]), free)).toBe(false);
    const plan = planFall(0, 0, 0, OPTIONS, [0, 1, 2], free);
    expect(plan.fits).toBe(true);
    expect(clear(plan, free)).toBe(true);
    expect(plan.x).toBe(0);
  });

  it("pieni kivi pään kohdalla riittää kiertämään kaatumista", () => {
    const free = rocks({ x: 0.3, z: -1.7, r: 0.3 });
    const plan = planFall(0, 0, 0, OPTIONS, [0, 1, 2], free);
    expect(plan.fits).toBe(true);
    expect(clear(plan, free)).toBe(true);
    // Selälleen kaatuminen säilyy, kun pieni kierto riittää.
    expect(OPTIONS[plan.pose].prone).toBe(false);
  });

  it("ahtaassa kolossa siirtyy hieman ja mahtuu silti", () => {
    // Vapaa kaistale x −1…1,9, z ±1: vartalo (~2,1 m) ei mahdu paikallaan mihinkään suuntaan.
    const free: DiscFree = (x, z, r) => x - r >= -1 && x + r <= 1.9 && z - r >= -1 && z + r <= 1;
    const plan = planFall(0, 0, 0, OPTIONS, [3], free);
    expect(plan.fits).toBe(true);
    expect(clear(plan, free)).toBe(true);
    expect(Math.hypot(plan.x, plan.z)).toBeGreaterThan(0);
    expect(Math.hypot(plan.x, plan.z)).toBeLessThanOrEqual(1.06);
  });

  it("umpeen ympäröitynä palauttaa alkuperäisen kaatumisen", () => {
    const plan = planFall(0, 0, 1, OPTIONS, [2], () => false);
    expect(plan).toEqual({ pose: 2, yaw: 1, x: 0, z: 0, fits: false });
  });

  it("tavallisessa tilanteessa testejä on vähän (kevyt kuolinhetkellä)", () => {
    let calls = 0;
    const counting: DiscFree = () => { calls++; return true; };
    planFall(0, 0, 0, OPTIONS, [0], counting);
    expect(calls).toBe(CORPSE_FOOTPRINT.length);
  });
});

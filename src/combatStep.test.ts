import { describe, expect, it } from "vitest";
import { COMBAT_STEP, CombatStep, footRoll, stepGait, toLocal } from "./combatStep";

const FRONT = { x: -0.12, z: 0.31, yaw: 0 }, REAR = { x: 0.12, z: -0.29, yaw: 0.7 };

/** Kävelee 60 Hz askelin; palauttaa pienimmän etu-takavälin, maassa olevan jalan liu'un ja laskeutumiset. */
function run(seconds: number, velocity: (t: number) => [x: number, z: number, turn?: number]) {
  const step = new CombatStep();
  let x = 0, z = 0, yaw = 0, gap = Infinity, slip = 0, jump = 0, off = 0;
  const landings = { front: 0, rear: 0 };
  step.reset(0, 0, 0, FRONT, REAR);
  for (let i = 0; i < seconds * 60; i++) {
    const [vx, vz, turn = 0] = velocity(i / 60);
    yaw += turn / 60;
    x += (vx * Math.cos(yaw) + vz * Math.sin(yaw)) / 60;
    z += (-vx * Math.sin(yaw) + vz * Math.cos(yaw)) / 60;
    const was = [step.front, step.rear].map((f) => ({ x: f.x, z: f.z, down: f.swing === null }));
    step.update(1 / 60, x, z, yaw, vx, vz, FRONT, REAR);
    [step.front, step.rear].forEach((f, n) => {
      const d = Math.hypot(f.x - was[n].x, f.z - was[n].z);
      if (was[n].down && f.swing === null) slip = Math.max(slip, d);
      jump = Math.max(jump, d);
    });
    if (step.front.landed) landings.front++;
    if (step.rear.landed) landings.rear++;
    const F = toLocal(step.front.x, step.front.z, x, z, yaw), R = toLocal(step.rear.x, step.rear.z, x, z, yaw);
    gap = Math.min(gap, F.z - R.z);
    off = Math.max(off, Math.abs(F.z), Math.abs(R.z));
  }
  return { step, gap, slip, jump, off, landings, x, z, yaw };
}

describe("taisteluaskellus", () => {
  it("pitää etujalan edessä ja maassa olevan jalan paikallaan kaikilla nopeuksilla", () => {
    for (const v of [0.4, 0.9, 1.4, 2.4, 3.4]) for (const sign of [1, -1]) {
      const r = run(6, () => [0, v * sign]);
      expect(r.gap).toBeGreaterThan(0.07);
      expect(r.slip).toBe(0);
      expect(r.off).toBeLessThan(0.75);
      // Jalat vuorottelevat samassa tahdissa, enintään 2,8 sykliä sekunnissa.
      expect(Math.abs(r.landings.front - r.landings.rear)).toBeLessThanOrEqual(1);
      expect(r.landings.front / 6).toBeLessThan(COMBAT_STEP.freqMax + 0.35);
      // Käyrä on jatkuva: heilahtava jalka ei hyppää.
      expect(r.jump).toBeLessThan(0.05 + v * 0.08);
    }
  });

  it("aloittaa etujalalla eteen ja takajalalla taakse", () => {
    const first = (v: number) => {
      const step = new CombatStep();
      step.reset(0, 0, 0, FRONT, REAR);
      step.update(1 / 60, 0, v / 60, 0, 0, v, FRONT, REAR);
      return step.front.swing !== null ? "front" : step.rear.swing !== null ? "rear" : null;
    };
    expect(first(1.4)).toBe("front");
    expect(first(-1.4)).toBe("rear");
  });

  it("palaa pysähdyksen ja käännöksen jälkeen perusasentoon askelin", () => {
    const r = run(4, (t) => t < 1.3 ? [1.5, 3] : t < 2 ? [0, 0, 2] : [0, 0]);
    expect(r.slip).toBe(0);
    for (const [f, h] of [[r.step.front, FRONT], [r.step.rear, REAR]] as const) {
      const at = toLocal(f.x, f.z, r.x, r.z, r.yaw);
      expect(f.swing).toBeNull();
      expect(Math.hypot(at.x - h.x, at.z - h.z)).toBeLessThan(COMBAT_STEP.settleDist + 0.001);
    }
  });

  it("astuu syöksyssä etujalalla iskun ajassa", () => {
    const step = new CombatStep();
    step.reset(0, 0, 0, FRONT, REAR);
    const strike = { ...FRONT, z: 0.5 };
    let z = 0;
    for (let i = 0; i < 9; i++) { z += 0.45 / 9; step.update(1 / 60, 0, z, 0, 0, 3, strike, REAR, 0.14); }
    expect(step.front.swing).toBeNull();
    expect(step.front.z - z).toBeCloseTo(0.5, 1);
  });

  it("vie jalat väistössä perille johtava jalka ensin", () => {
    const step = new CombatStep();
    step.reset(0, 0, 0, FRONT, REAR);
    for (let i = 1; i <= 20; i++) {
      const u = i / 20, rearZ = step.rear.z;
      step.dodge(1 / 60, 0, -0.6 * u, 0, 0, -0.6 * (1 - u), FRONT, REAR, true, u * 2, u * 2 - 1);
      if (u <= 0.5) expect(step.rear.z).toBe(rearZ);
    }
    expect(step.front.z).toBeCloseTo(FRONT.z - 0.6, 5);
    expect(step.rear.z).toBeCloseTo(REAR.z - 0.6, 5);
  });

  it("lyhentää tukimatkan jalkojen väliä pienemmäksi ja kallistaa jalkaterän maan pintaa pitkin", () => {
    for (const v of [0.5, 1.5, 3.4]) expect(stepGait(v, 0.4).travel).toBeLessThan(0.4);
    // Kantapää tai päkiä pysyy maassa: nilkka nousee kummassakin kallistuksessa.
    for (const p of [0.5, -0.4]) expect(footRoll(p, 0.09).y).toBeGreaterThan(0);
    expect(footRoll(0, 0.09)).toEqual({ z: 0, y: 0 });
  });
});

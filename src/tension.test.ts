import { describe, expect, it } from "vitest";
import { type TensionSpec, aimWander, handShake, startTension, stepTension, tensionColor, tremorAmount } from "./tension";

const SPEC: TensionSpec = { fillTime: 1, fullCost: 12, holdCost: 1, tremorAfter: 3, tremorRamp: 2, wanderDeg: 1, shakeDeg: 1 };

/** Ajaa jännitystä `seconds` sekuntia pienin askelin. */
function hold(seconds: number, stamina: number, spec = SPEC, dt = 1 / 60) {
  let s = startTension(), st = stamina, spent = false;
  for (let t = 0; t < seconds - 1e-9 && !spent; t += dt) {
    const r = stepTension(s, spec, st, Math.min(dt, seconds - t));
    s = r.state; st = r.stamina; spent = r.spent;
  }
  return { s, stamina: st, spent };
}

describe("jännitys", () => {
  it("täyttyy täyttöajassa ja maksaa täyden hinnan", () => {
    const half = hold(0.5, 100);
    expect(half.s.level).toBeCloseTo(0.5, 5);
    expect(half.stamina).toBeCloseTo(94, 5);
    const full = hold(1, 100);
    expect(full.s.level).toBe(1);
    expect(full.stamina).toBeCloseTo(88, 5);
    expect(full.spent).toBe(false);
  });

  it("täyden pito maksaa holdCost sekunnissa", () => {
    const r = hold(4, 100);
    expect(r.s.level).toBe(1);
    expect(r.s.heldFull).toBeCloseTo(3, 4);
    expect(r.stamina).toBeCloseTo(100 - 12 - 3, 4);
  });

  it("yksi pitkä askel jakaantuu täyttöön ja täyden pitoon", () => {
    const r = stepTension({ level: 0.5, heldFull: 0, time: 0 }, SPEC, 100, 1.5);
    expect(r.state.level).toBe(1);
    expect(r.state.heldFull).toBeCloseTo(1, 6);
    expect(r.stamina).toBeCloseTo(100 - 6 - 1, 6);
  });

  it("raukeaa, kun kestävyys loppuu täytön aikana", () => {
    const r = hold(1, 6);
    expect(r.spent).toBe(true);
    expect(r.stamina).toBe(0);
    expect(r.s.level).toBeCloseTo(0.5, 2);
  });

  it("raukeaa, kun kestävyys loppuu täyttä pidettäessä", () => {
    const r = hold(10, 14);
    expect(r.spent).toBe(true);
    expect(r.stamina).toBe(0);
    expect(r.s.heldFull).toBeCloseTo(2, 1);
  });

  it("tärinä alkaa vasta tremorAfter-ajan täyden pidon jälkeen ja kasvaa täyteen", () => {
    expect(tremorAmount({ level: 1, heldFull: 2.9, time: 0 }, SPEC)).toBe(0);
    const mid = tremorAmount({ level: 1, heldFull: 4, time: 0 }, SPEC);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(tremorAmount({ level: 1, heldFull: 9, time: 0 }, SPEC)).toBe(1);
  });

  it("vaellus ja värinä pysyvät rajoissa ja ovat nollia ilman tärinää", () => {
    const max = (SPEC.wanderDeg * Math.PI) / 180;
    for (let t = 0; t < 20; t += 0.13) {
      const w = aimWander(t, 1, SPEC);
      expect(Math.abs(w.yaw)).toBeLessThanOrEqual(max + 1e-9);
      expect(Math.abs(w.pitch)).toBeLessThanOrEqual(max + 1e-9);
      expect(Math.abs(handShake(t, 1, SPEC))).toBeLessThanOrEqual((SPEC.shakeDeg * Math.PI) / 180 + 1e-9);
    }
    expect(aimWander(5, 0, SPEC)).toEqual({ yaw: 0, pitch: 0 });
    expect(handShake(5, 0, SPEC)).toBe(0);
  });

  it("mittarin väri tummenee täyttyessä", () => {
    const light = (c: string) => Number(/(\d+)%\)$/.exec(c)![1]);
    expect(light(tensionColor(0))).toBeGreaterThan(light(tensionColor(0.5)));
    expect(light(tensionColor(0.5))).toBeGreaterThan(light(tensionColor(1)));
    expect(tensionColor(0)).toMatch(/^hsl\(1[01]\d /);
  });
});

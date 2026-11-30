import { describe, expect, it } from "vitest";
import { FOLK_GAIT, advanceGait, footCycle, newGait, newMove, stepMove } from "./folkGait";

describe("kyläläisen askelrytmi", () => {
  it("maassa oleva jalka liikkuu vartaloon nähden taaksepäin hahmon nopeudella (ei liu'u)", () => {
    const g = newGait(0.05);
    const speed = FOLK_GAIT.walkSpeed, dt = 1 / 120;
    advanceGait(g, speed, 0);
    const a = footCycle(g.phase, g.duty);
    advanceGait(g, speed, dt);
    const b = footCycle(g.phase, g.duty);
    expect(a.up).toBe(0);
    expect(b.up).toBe(0);
    // Jalan siirtymä vartaloon nähden = −nopeus · dt.
    expect((b.along - a.along) * g.stepLen).toBeCloseTo(-speed * dt, 6);
  });

  it("askelkäyrä on jatkuva maahan osuessa ja irrotessa", () => {
    for (const duty of [0.4, 0.6]) {
      const e = 1e-4;
      expect(footCycle(duty - e, duty).along).toBeCloseTo(footCycle(duty + e, duty).along, 2);
      expect(footCycle(1 - e, duty).along).toBeCloseTo(footCycle(e, duty).along, 2);
      for (let ph = 0; ph < 1; ph += 0.01) {
        const f = footCycle(ph, duty);
        expect(f.up).toBeGreaterThanOrEqual(0);
        expect(f.up).toBeLessThanOrEqual(1);
      }
    }
  });

  it("paikallaan askellus sammuu ja lapsen askel on lyhyempi", () => {
    const g = newGait();
    advanceGait(g, 0, 0.1);
    expect(g.weight).toBe(0);
    const adult = newGait(), child = newGait();
    advanceGait(adult, 1, 0.1);
    advanceGait(child, 1, 0.1, 0.7);
    expect(child.stepLen).toBeCloseTo(adult.stepLen * 0.7, 6);
  });
});

describe("kyläläisen kulku reittiä pitkin", () => {
  it("kääntyy ja kävelee määränpäähän, jarruttaa perillä", () => {
    const s = newMove(0, 0, Math.PI);            // katsoo väärään suuntaan
    s.path = [{ x: 0, z: 2 }, { x: 3, z: 2 }];
    let t = 0, peak = 0, result: string = "moving";
    while (result !== "arrived" && t < 20) {
      result = stepMove(s, 1 / 60);
      peak = Math.max(peak, s.speed);
      t += 1 / 60;
    }
    expect(result).toBe("arrived");
    expect(s.x).toBeCloseTo(3, 6);
    expect(s.z).toBeCloseTo(2, 6);
    expect(peak).toBeLessThanOrEqual(FOLK_GAIT.walkSpeed + 1e-9);
    expect(t).toBeLessThan(5 / FOLK_GAIT.walkSpeed + 3);
    expect(stepMove(s, 1 / 60)).toBe("idle");
  });

  it("pysähtyy, kun edessä on joku, ja jatkaa, kun tie vapautuu", () => {
    const s = newMove(0, 0, 0);
    s.path = [{ x: 0, z: 5 }];
    for (let i = 0; i < 60; i++) stepMove(s, 1 / 60);
    const z = s.z;
    for (let i = 0; i < 120; i++) stepMove(s, 1 / 60, true);
    expect(s.speed).toBe(0);
    expect(s.z - z).toBeLessThan(0.3);            // jarrutusmatka
    expect(s.waited).toBeGreaterThan(1.5);
    for (let i = 0; i < 600; i++) if (stepMove(s, 1 / 60) === "arrived") break;
    expect(s.z).toBeCloseTo(5, 6);
  });

  it("juoksee juoksunopeudella", () => {
    const s = newMove(0, 0, 0);
    s.path = [{ x: 0, z: 20 }];
    s.run = true;
    for (let i = 0; i < 240; i++) stepMove(s, 1 / 60);
    expect(s.speed).toBeCloseTo(FOLK_GAIT.runSpeed, 3);
  });
});

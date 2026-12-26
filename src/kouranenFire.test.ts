import { describe, expect, it } from "vitest";
import { FIRE_RUN, fireDone, fireFront, inFireRun, pickPit, pitStrength, planFireRun, runCoords, shieldFacesFire, type FirePit } from "./kouranenFire";

const pits: FirePit[] = [{ id: "a", x: 0, z: 0, readyAt: 0 }, { id: "b", x: 10, z: 0, readyAt: 0 }];

describe("Kourasen tulijuova", () => {
  it("lähtee lähimmästä valmiista nuotiosta", () => {
    expect(pickPit(pits, { x: 7, z: 0 }, 1)?.id).toBe("b");
    expect(pickPit([pits[0], { ...pits[1], readyAt: 5 }], { x: 7, z: 0 }, 1)?.id).toBe("a");
    expect(pickPit(pits, { x: 60, z: 0 }, 1)).toBeNull();
    // Nuotion vierestä ei voi tähdätä samasta nuotiosta.
    expect(pickPit(pits, { x: 0.8, z: 0 }, 1)?.id).toBe("b");
  });

  it("kulkee sankarin lähtöpaikan läpi, ja sivuaskel vie pois", () => {
    const run = planFireRun(pits[0], { x: 0, z: 8 });
    expect(inFireRun(run, { x: 0, z: 8 }, 0.45)).toBe(true);
    expect(inFireRun(run, { x: 1.3, z: 8 }, 0.45)).toBe(false);
    expect(inFireRun(run, { x: 0, z: -2 }, 0.45)).toBe(false);
    expect(run.length).toBeCloseTo(8 + FIRE_RUN.overshoot - FIRE_RUN.pit);
    expect(runCoords(run, { x: 0, z: 8 }).along).toBeCloseTo(8 - FIRE_RUN.pit);
  });

  it("varoittaa puolitoista sekuntia ennen kuin tuli liikkuu", () => {
    const run = planFireRun(pits[0], { x: 0, z: 8 });
    expect(fireFront(run, 1.49)).toBe(0);
    expect(fireFront(run, 1.7)).toBeCloseTo(0.2 * FIRE_RUN.speed);
    expect(fireFront(run, 9)).toBe(run.length);
    expect(fireDone(run, 1.6)).toBe(false);
    expect(fireDone(run, 4)).toBe(true);
  });

  it("käytetty nuotio himmenee ja palaa", () => {
    expect(pitStrength(0, 1)).toBe(1);
    expect(pitStrength(8, 3)).toBe(0.05);
    expect(pitStrength(8, 7.5)).toBeGreaterThan(0.4);
  });

  it("kilpi auttaa vain tuleen päin", () => {
    const run = planFireRun(pits[0], { x: 0, z: 8 });
    expect(shieldFacesFire(run, Math.PI)).toBe(true);
    expect(shieldFacesFire(run, 0)).toBe(false);
  });
});

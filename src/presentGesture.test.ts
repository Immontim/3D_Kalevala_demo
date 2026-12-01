import { describe, expect, it } from "vitest";
import { PRESENT, presentPose, presentSide, type ArmSide, type Vec3 } from "./presentGesture";

// Hahmon kehys: +x = vasen, +y = ylös, +z = eteen. Olkapäät ja käsivarsi sepän mitoista.
const SHOULDER: Record<ArmSide, Vec3> = { L: { x: 0.17, y: 1.39, z: 0 }, R: { x: -0.17, y: 1.39, z: 0 } };
const ARM = 0.54;
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);

/** Kaikki pelaajan suunnat: teline 1,9 m:n päässä, 1,17 m korkeudella. */
const around = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2;
  return { x: Math.sin(a) * 1.9, y: 1.17, z: Math.cos(a) * 1.9 };
});

describe("presentSide", () => {
  it("valitsee telineen puoleisen käden ja pitää edellisen keskilinjan lähellä", () => {
    expect(presentSide({ x: 1.5, y: 1, z: 0 }, null)).toBe("L");
    expect(presentSide({ x: -1.5, y: 1, z: 0 }, null)).toBe("R");
    expect(presentSide({ x: -0.1, y: 1, z: 1.5 }, "L")).toBe("L");
    expect(presentSide({ x: 0.1, y: 1, z: 1.5 }, "R")).toBe("R");
    expect(presentSide({ x: 0.1, y: 1, z: -1.5 }, null, "R")).toBe("R");
  });
});

describe("presentPose", () => {
  it("käsi ei koskaan ylitä keskilinjaa eikä mene vartalon sisään, olipa teline missä tahansa", () => {
    for (const aim of around) {
      for (const side of ["L", "R"] as const) {
        const { wrist } = presentPose(aim, SHOULDER[side], ARM, side);
        const sign = side === "L" ? 1 : -1;
        // Ranne pysyy oman olkapään puolella tai enintään vähän keskilinjan yli edessä.
        expect(sign * wrist.x).toBeGreaterThan(-0.05);
        // Jos ranne on lähellä keskilinjaa, se on vartalon edessä, ei rinnan tai selän sisällä.
        if (Math.abs(wrist.x) < 0.25) expect(wrist.z).toBeGreaterThan(0.2);
        // Ranne on olkapään alapuolella, ei kasvojen edessä.
        expect(wrist.y).toBeLessThan(SHOULDER[side].y - 0.2);
      }
    }
  });

  it("osoittaa kohti sivulla olevaa telinettä ja rajaa takana olevan", () => {
    const side = presentPose({ x: 1.9, y: 1.17, z: 0 }, SHOULDER.L, ARM, "L");
    expect(side.limited).toBe(false);
    expect(side.wrist.x).toBeGreaterThan(SHOULDER.L.x + 0.25);
    const behind = presentPose({ x: 0.3, y: 1.17, z: -1.9 }, SHOULDER.L, ARM, "L");
    expect(behind.limited).toBe(true);
    // Takana: käsi sivulla, korkeintaan vähän taaksepäin.
    expect(behind.wrist.x).toBeGreaterThan(SHOULDER.L.x + 0.2);
    expect(behind.wrist.z).toBeGreaterThan(-Math.sin(PRESENT.backMax - Math.PI / 2) * ARM - 0.01);
  });

  it("kämmen on auki ylöspäin ja kohtisuorassa sormiin", () => {
    for (const aim of around) {
      const pose = presentPose(aim, SHOULDER.L, ARM, "L");
      expect(len(pose.fingers)).toBeCloseTo(1, 6);
      expect(len(pose.palm)).toBeCloseTo(1, 6);
      expect(Math.abs(dot(pose.palm, pose.fingers))).toBeLessThan(1e-6);
      expect(pose.palm.y).toBeGreaterThan(0.85);
    }
  });
});

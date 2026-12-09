import { describe, expect, it } from "vitest";
import { coverApproach } from "./coverApproach";

const player = { x: 0, z: 0 };
const warrior = { x: 0, z: 9 };
const rock = { x: 2, z: 5, radius: 1, id: "rock" };

describe("kilvettömän suojalähestyminen", () => {
  it("ottaa viiston reitin lohkareen taakse, kun siitä voi lähestyä", () => {
    const point = coverApproach(warrior, player, 0.4, [rock], () => true, () => true);
    expect(point).not.toBeNull();
    expect(point!.x).toBeGreaterThan(1.7);
    expect(point!.z).toBeGreaterThan(rock.z);
    expect(Math.hypot(point!.x, point!.z)).toBeLessThan(8.35);
    expect(Math.hypot(point!.x - rock.x, point!.z - rock.z)).toBeGreaterThan(1.4);
  });

  it("jättää väliin esteen, jos reitti ei mahdu tai este on liian matala peittämään", () => {
    expect(coverApproach(warrior, player, 0.4, [rock], () => false, () => true)).toBeNull();
    expect(coverApproach(warrior, player, 0.4, [rock], () => true, () => false)).toBeNull();
  });

  it("jättää väliin liian pitkän kierron ja suojan selän takana", () => {
    const far = { ...rock, x: 8, z: 1 };
    const behind = { ...rock, z: 10 };
    expect(coverApproach(warrior, player, 0.4, [far, behind], () => true, () => true)).toBeNull();
  });
});

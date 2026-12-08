import { describe, expect, it } from "vitest";
import { ESKER, ESKER_BROWSE, browseNear, eskerHeight, eskerSlope, ridgeMix, ridgeX, terrainLineOfSight } from "./esker";

describe("harju", () => {
  it("laki kohoaa 10–20 m alangon yläpuolelle", () => {
    for (const z of [-80, -40, 0, 40, 80]) {
      const crest = eskerHeight(ridgeX(z), z);
      const east = eskerHeight(ridgeX(z) + 70, z), west = eskerHeight(ridgeX(z) - 60, z);
      expect(crest - east).toBeGreaterThan(10);
      expect(crest - west).toBeGreaterThan(10);
      expect(crest - Math.max(east, west)).toBeLessThan(21);
    }
  });

  it("rinteet ovat jyrkkiä mutta käveltäviä (alle noin 40°), länsirinne jyrkempi", () => {
    let west = 0, east = 0;
    for (let z = -85; z <= 85; z += 5) {
      if (Math.abs(z - ESKER.kettle.z) < ESKER.kettle.r + 2) continue;   // supan reuna on oma rinteensä
      for (let d = 1; d < 60; d += 1) {
        west = Math.max(west, eskerSlope(ridgeX(z) - d, z));
        east = Math.max(east, eskerSlope(ridgeX(z) + d, z));
      }
    }
    expect(west).toBeLessThan(Math.tan((40 * Math.PI) / 180));
    expect(west).toBeGreaterThan(Math.tan((25 * Math.PI) / 180));
    expect(east).toBeLessThan(west);
  });

  it("suppa on kuoppa harjun itäjuurella", () => {
    const k = ESKER.kettle;
    const rim = [0, 1, 2, 3].map((i) => eskerHeight(k.x + Math.sin(i * 1.57) * (k.r + 2), k.z + Math.cos(i * 1.57) * (k.r + 2)));
    expect(eskerHeight(k.x, k.z)).toBeLessThan(Math.min(...rim) - 2.5);
  });

  it("vesakot ovat alangolla kuljettavan alueen sisällä, suurin osa itäpuolella", () => {
    expect(ESKER_BROWSE.length).toBeGreaterThan(50);
    for (const c of ESKER_BROWSE) {
      expect(Math.abs(c.x)).toBeLessThan(90);
      expect(Math.abs(c.z)).toBeLessThan(90);
      expect(ridgeMix(c.x, c.z)).toBeLessThanOrEqual(0.25);
      expect(c.saplings.length).toBeGreaterThanOrEqual(3);
    }
    const east = ESKER_BROWSE.filter((c) => c.x > ridgeX(c.z)).length;
    expect(east / ESKER_BROWSE.length).toBeGreaterThan(0.7);
    expect(browseNear(ESKER_BROWSE[0].x, ESKER_BROWSE[0].z, 1)).toContain(ESKER_BROWSE[0]);
  });

  it("pensaat korvaavat osan taimista: idässä enemmän lehtipensasta, lännessä katajaa", () => {
    const saplings = ESKER_BROWSE.flatMap((c) => c.saplings);
    const kept = saplings.filter((s) => !s.replaced).length / saplings.length;
    expect(kept).toBeGreaterThan(0.3);
    expect(kept).toBeLessThan(0.75);
    const share = (side: boolean) => {
      const b = ESKER_BROWSE.filter((c) => c.x > ridgeX(c.z) === side).flatMap((c) => c.bushes);
      return b.filter((p) => p.plant === "leaf").length / b.length;
    };
    expect(share(true)).toBeGreaterThan(0.7);
    expect(share(false)).toBeLessThan(0.5);
    // Jokaisessa syöntikohdassa on yhä syötävää.
    for (const c of ESKER_BROWSE) expect(c.bushes.length + c.saplings.filter((s) => !s.replaced).length).toBeGreaterThan(0);
  });

  it("harju peittää näkymän puolelta toiselle, laelta näkee alas", () => {
    const z = 0, cx = ridgeX(z);
    expect(terrainLineOfSight(eskerHeight, cx - 30, z, 1.6, cx + 30, z, 2)).toBe(false);
    expect(terrainLineOfSight(eskerHeight, cx, z, 1.6, cx + 40, z, 2)).toBe(true);
  });
});

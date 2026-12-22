import { describe, expect, it } from "vitest";
import { AMBUSH_BOG_POOLS, ambushLayout } from "./ambushLandscape";
import { ambushSpawns } from "./ambush";
import { WIDE_HALF, WIDE_TRAIL_END, wideLand } from "./ambushWide";
import { entrySpawn, walkableDepth } from "./sceneLayout";

describe("laajat polkukohtaamiset veden äärellä", () => {
  for (const terrain of ["shore", "isthmus"] as const) {
    for (const side of ["l", "r"] as const) {
      const land = wideLand(terrain, side);
      it(`${terrain}/${side}: polku ja polunsuut ovat kuivalla maalla kuljettavalla alueella`, () => {
        for (const p of land.path) {
          if (Math.abs(p.z) > WIDE_HALF - 1) continue;
          expect(walkableDepth(land.layout, p.x, p.z)).toBeGreaterThan(1);
          expect(land.height(p.x, p.z)).toBeGreaterThan(0.3);
        }
        const entry = entrySpawn(land.layout);
        expect(entry.z).toBeGreaterThan(WIDE_HALF - 5);
        expect(land.layout.exits.map((e) => e.id)).toEqual(["back", "forward"]);
      });
      it(`${terrain}/${side}: polku jatkuu kuivalla maalla kauas polunsuiden ohi`, () => {
        const zs = land.path.map((p) => p.z);
        expect(Math.min(...zs)).toBeLessThanOrEqual(-WIDE_HALF - 60);
        expect(Math.max(...zs)).toBeGreaterThanOrEqual(WIDE_HALF + 60);
        for (const p of land.path) expect(land.height(p.x, p.z), `z ${p.z}`).toBeGreaterThan(0.3);
      });
      it(`${terrain}/${side}: väijyjät ovat kuivalla maalla kohtaamispisteen lähellä`, () => {
        for (const s of ambushSpawns(4, 123, land.spots)) {
          expect(walkableDepth(land.layout, s.x, s.z)).toBeGreaterThan(1);
          expect(land.height(s.x, s.z)).toBeGreaterThan(0.3);
          expect(Math.hypot(s.x - land.meet.x, s.z - land.meet.z)).toBeLessThan(26);
        }
      });
      it(`${terrain}/${side}: avara vesi on oikealla puolella`, () => {
        const z = land.meet.z;
        expect(land.height(land.meet.x + land.waterDir * 45, z)).toBeLessThan(-1);
      });
    }
  }

  it("kannaksen kapeikko on vesirajassa alle 15 m leveä ja rinteet jyrkät", () => {
    const land = wideLand("isthmus", "r");
    const z = 26;
    let width = 0;
    for (let x = -40; x <= 40; x += 0.25) if (land.height(x, z) > 0) width += 0.25;
    expect(width).toBeLessThan(15);
    expect(width).toBeGreaterThan(8);
    let broad = 0;
    for (let x = -60; x <= 60; x += 0.25) if (land.height(x, -9) > 0) broad += 0.25;
    expect(broad).toBeGreaterThan(30);
  });

  it("rantapolun poukamassa on matalaa vettä kahlattavaksi, penkan alla syvää", () => {
    const land = wideLand("shore", "r");
    const shoreX = (z: number) => { let x = land.meet.x; while (land.shoreDepth(x, z) > 0) x += 0.1; return x; };
    const cove = land.meet.z;
    expect(land.height(shoreX(cove) + 2, cove)).toBeGreaterThan(-0.4);
    expect(land.height(shoreX(40) + 1.5, 40)).toBeLessThan(-1);
  });
});

describe("rantapenkan reunapalat", () => {
  for (const side of ["l", "r"] as const) {
    it(`${side}: palat limittyvät yhtenäisesti päätypalasta sumuun asti`, () => {
      const { banks } = wideLand("shore", side);
      expect(banks).toHaveLength(2);
      for (const { end, points } of banks) {
        const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
        expect(gap(end, points[0])).toBeLessThan(1.4);
        for (let i = 1; i < points.length; i++) expect(gap(points[i - 1], points[i])).toBeLessThan(2.6);
        expect(Math.abs(points[points.length - 1].z)).toBeGreaterThan(WIDE_TRAIL_END - 6);
      }
    });
  }
});

describe("suopolun laajennus", () => {
  const layout = ambushLayout({ terrain: "bog", side: "r" });
  it("kuljettava alue jatkuu länteen avoimelle suolle, itäpuoli ennallaan", () => {
    expect(walkableDepth(layout, -20, 0)).toBeGreaterThan(0);
    expect(walkableDepth(layout, 10.5, 0)).toBeGreaterThan(0);
    expect(walkableDepth(layout, 12, 0)).toBeLessThan(0);
  });
  it("rajan suonsilmät ovat reunalla eikä niiden väli ole yli 8 m", () => {
    const edge = AMBUSH_BOG_POOLS.slice(0, 6);
    for (const p of edge) expect(Math.abs(walkableDepth(layout, p.x, p.z))).toBeLessThan(0.8);
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1], b = edge[i];
      expect(Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r).toBeLessThan(8);
    }
  });
});

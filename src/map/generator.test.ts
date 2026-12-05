import { describe, expect, it } from "vitest";
import { mapCell, mapCellTravel } from "./domain";
import { GENERATED_MAP_ID, generateMap, validateGeneratedMap } from "./generator";

describe("30 × 30 -karttageneraattori", () => {
  it("on deterministinen ja käyttää omaa karttatunnusta", () => {
    const first = generateMap(42);
    const second = generateMap(42);
    expect(GENERATED_MAP_ID).toBe("kalevala-generated-30-v1");
    expect(second.map).toEqual(first.map);
    expect(second.start).toEqual(first.start);
  });

  it("tuottaa eri siemenillä erilaisia karttoja", () => {
    expect(generateMap(1).map.cells).not.toEqual(generateMap(2).map.cells);
  });

  it("pitää aloituksen etelässä ja kaiken kulkukelpoisen maan saavutettavana", () => {
    const generated = generateMap(20261204);
    expect(generated.start.y).toBeGreaterThanOrEqual(21);
    expect(generated.validation.metrics.northShare).toBeGreaterThanOrEqual(0.68);
    expect(generated.validation.metrics.reachableLand).toBe(generated.validation.metrics.passableLand);
    expect(mapCellTravel(mapCell(generated.map, generated.start.x, generated.start.y)!).passable).toBe(true);
  });

  it("hylkää rikotun kartan riippumattomalla validaattorilla", () => {
    const generated = generateMap(9);
    const broken = { ...generated.map, cells: generated.map.cells.map(() => ({ terrainId: "meadow" as const })) };
    const validation = validateGeneratedMap(broken, { x: 0, y: 0 });
    expect(validation.valid).toBe(false);
    expect(validation.problems.length).toBeGreaterThan(2);
  });

  it("hylkää kartan, jonka merenrannalla ei ole markkinalle sopivaa maata", () => {
    const generated = generateMap(31);
    const cells = generated.map.cells.map((cell, index, all) => {
      if (cell.terrainId !== "meadow" && cell.terrainId !== "forest") return cell;
      const x = index % generated.map.width, y = Math.floor(index / generated.map.width);
      const water = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nx = x + dx, ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < generated.map.width && ny < generated.map.height
          && all[ny * generated.map.width + nx].terrainId === "water";
      });
      return water ? { terrainId: "deepForest" as const } : cell;
    });
    const validation = validateGeneratedMap({ ...generated.map, cells }, generated.start);
    expect(validation.metrics.marketCandidates).toBe(0);
    expect(validation.problems.some((problem) => problem.includes("markkinalle"))).toBe(true);
  });

  it("hylkää kartan, jonka keskialue tai reunakaista ei riitä uusille 3D-paikoille", () => {
    const generated = generateMap(73);
    const cells = generated.map.cells.map((cell, index) => {
      const x = index % generated.map.width, y = Math.floor(index / generated.map.width);
      const edge = Math.min(x, y, generated.map.width - 1 - x, generated.map.height - 1 - y);
      const central = x >= 6 && x <= 23 && y >= 6 && y <= 23;
      if ((edge <= 4 || central) && (cell.terrainId === "meadow" || cell.terrainId === "forest"
        || cell.terrainId === "deepForest" || cell.terrainId === "rock")) return { terrainId: "bog" as const };
      return cell;
    });
    const validation = validateGeneratedMap({ ...generated.map, cells }, generated.start);
    expect(validation.problems.some((problem) => problem.includes("pihoille ja pajalle"))).toBe(true);
    expect(validation.problems.some((problem) => problem.includes("reunaleirille"))).toBe(true);
  });

  it("läpäisee laatuehdot 300 peräkkäisellä siemenellä", () => {
    for (let seed = 0; seed < 300; seed++) {
      const generated = generateMap(seed);
      expect(generated.validation.problems, `siemen ${seed}`).toEqual([]);
      expect(generated.map).toMatchObject({ width: 30, height: 30 });
      expect(generated.map.cells).toHaveLength(900);
      expect(generated.validation.metrics.seaCells).toBeGreaterThanOrEqual(120);
      expect(generated.validation.metrics.bridgeCount).toBeLessThanOrEqual(2);
      expect(generated.validation.metrics.marketCandidates).toBeGreaterThanOrEqual(6);
      expect(generated.validation.metrics.shoreCandidates).toBeGreaterThanOrEqual(12);
      expect(generated.validation.metrics.centralSiteCandidates).toBeGreaterThanOrEqual(24);
      expect(generated.validation.metrics.campCandidates).toBeGreaterThanOrEqual(8);
      for (const count of Object.values(generated.validation.metrics.featureCandidates)) {
        expect(count).toBeGreaterThanOrEqual(5);
      }
    }
  }, 20_000);
});

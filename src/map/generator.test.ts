import { describe, expect, it } from "vitest";
import { createWorldMap, mapCell, mapCellTravel, mapIndex, type MapCell } from "./domain";
import { GENERATED_MAP_ID, ISLET_MAX_CELLS, diagonalWaterGaps, generateMap, generateMapUncached, validateGeneratedMap } from "./generator";
import { atMarket } from "./marketTestKit";
import { MARKET_INSTANCE_ID, MARKET_PLACEMENT, seaCells, travelMinutes } from "./placement";
import { newCampaign } from "./storage";

describe("30 × 30 -karttageneraattori", () => {
  it("on deterministinen ja käyttää omaa karttatunnusta", () => {
    const first = generateMapUncached(42);
    const second = generateMapUncached(42);
    expect(GENERATED_MAP_ID).toBe("kalevala-generated-30-v3");
    expect(second.map).toEqual(first.map);
    expect(second.start).toEqual(first.start);
    expect(generateMap(42).map).toEqual(first.map);
    expect(generateMap(42)).toBe(generateMap(42));
  });

  it("tuottaa eri siemenillä erilaisia karttoja", () => {
    expect(generateMap(1).map.cells).not.toEqual(generateMap(2).map.cells);
  });

  it("pitää aloituksen etelässä ja kaiken pääsaaren kulkukelpoisen maan saavutettavana", () => {
    const generated = generateMap(20261204);
    const metrics = generated.validation.metrics;
    expect(generated.start.y).toBeGreaterThanOrEqual(21);
    expect(metrics.northShare).toBeGreaterThanOrEqual(0.68);
    // Vain luodot jäävät saavuttamatta.
    expect(metrics.reachableLand).toBe(metrics.mainlandPassable);
    expect(metrics.passableLand - metrics.reachableLand).toBeLessThanOrEqual(metrics.isletCells);
    expect(mapCellTravel(mapCell(generated.map, generated.start.x, generated.start.y)!).passable).toBe(true);
  });

  it("ei tuota pallosaarta: rannat vaihtelevat, järviä ja luotoja syntyy ja maastot jakautuvat", () => {
    const seeds = Array.from({ length: 100 }, (_, i) => i + 1);
    const metrics = seeds.map((seed) => generateMap(seed).validation.metrics);
    const share = (predicate: (m: (typeof metrics)[number]) => boolean) => metrics.filter(predicate).length / metrics.length;
    const average = (pick: (m: (typeof metrics)[number]) => number) => metrics.reduce((sum, m) => sum + pick(m), 0) / metrics.length;
    // Vanha rivikohtainen ympyrä: rannan vaihtelu noin 4 %, ei yhtään järveä, metsää 47 %.
    expect(average((m) => m.coastVariation)).toBeGreaterThan(0.18);
    expect(share((m) => m.lakeCells > 0)).toBeGreaterThan(0.8);
    expect(share((m) => m.isletCount > 0)).toBeGreaterThan(0.5);
    expect(share((m) => m.riverLength > 0)).toBeGreaterThan(0.55);
    const land = (m: (typeof metrics)[number]) => m.terrainCounts.forest + m.terrainCounts.deepForest
      + m.terrainCounts.meadow + m.terrainCounts.bog + m.terrainCounts.rock;
    expect(average((m) => m.terrainCounts.forest / land(m))).toBeLessThan(0.45);
    expect(average((m) => m.fragmentShare)).toBeGreaterThan(0.02);
  });

  it("ei jätä läpikäymättömiä kannaksia: vedet eivät kosketa toisiaan vain kulmittain", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { cells } = generateMap(seed).map;
      const gaps = diagonalWaterGaps((index) => cells[index].terrainId === "water" || cells[index].terrainId === "river");
      expect(gaps, `siemen ${seed}`).toEqual([]);
    }
  }, 15_000);

  it("hylkää kartan, johon tehdään kulmittaiset lammet", () => {
    const generated = generateMap(2);
    const cells: MapCell[] = generated.map.cells.map((cell) => ({ ...cell }));
    for (let y = 10; y <= 13; y++) for (let x = 10; x <= 13; x++) cells[y * 30 + x] = { terrainId: "forest" };
    cells[11 * 30 + 11] = { terrainId: "water" };
    cells[12 * 30 + 12] = { terrainId: "water" };
    const validation = validateGeneratedMap(createWorldMap(cells, 30, 30), generated.start);
    expect(validation.problems.some((problem) => problem.includes("koskettavat kulmittain"))).toBe(true);
  });

  it("tekee pieniä lampia, joiden rannoilla on useammin suota kuin muualla", () => {
    let ponds = 0, shore = 0, shoreBog = 0, land = 0, landBog = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { map } = generateMap(seed);
      const at = (x: number, y: number) => mapCell(map, x, y)?.terrainId;
      for (let y = 1; y < 29; y++) for (let x = 1; x < 29; x++) {
        const terrain = at(x, y);
        if (terrain !== "water") {
          land++;
          if (terrain === "bog") landBog++;
          continue;
        }
        const around = [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)];
        if (around.includes("water")) continue;
        ponds++;
        shore += around.length;
        shoreBog += around.filter((kind) => kind === "bog").length;
      }
    }
    expect(ponds).toBeGreaterThan(50);
    expect(shoreBog / shore).toBeGreaterThan(2 * landBog / land);
  }, 15_000);

  it("sallii pienet saavuttamattomat luodot mutta ei sijoita niille yhtään 3D-paikkaa", () => {
    let checked = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const generated = generateMap(seed);
      if (generated.validation.metrics.isletCount === 0) continue;
      checked++;
      const minutes = travelMinutes(generated.map, generated.start);
      const campaign = newCampaign(seed);
      for (const site of campaign.world.siteInstances) {
        expect(minutes[mapIndex(generated.map, site.x, site.y)], `${site.id} siemen ${seed}`).toBeLessThan(Infinity);
      }
    }
    expect(checked).toBeGreaterThan(20);
  }, 20_000);

  it("hylkää suuren irrallisen maa-alueen, vaikka pienet luodot kelpaavat", () => {
    const generated = generateMap(5);
    const cells: MapCell[] = [...generated.map.cells];
    // Vasempaan yläkulmaan erillinen 3 × 3 -saari (9 ruutua > raja).
    for (let y = 2; y <= 4; y++) for (let x = 2; x <= 4; x++) cells[y * 30 + x] = { terrainId: "forest" };
    for (let y = 1; y <= 5; y++) for (let x = 1; x <= 5; x++) {
      if (x === 1 || y === 1 || x === 5 || y === 5) cells[y * 30 + x] = { terrainId: "water" };
    }
    expect(9).toBeGreaterThan(ISLET_MAX_CELLS);
    const validation = validateGeneratedMap(createWorldMap(cells, 30, 30), generated.start);
    expect(validation.problems.some((problem) => problem.includes("luoto on suurempi"))).toBe(true);
  });

  it("vaatii markkinalle avoimen ulkomeren rannan", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const generated = generateMap(seed);
      const market = atMarket(newCampaign(seed)).world.siteInstances.find((site) => site.id === MARKET_INSTANCE_ID)!;
      const sea = seaCells(generated.map);
      let open = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = market.x + dx, y = market.y + dy;
        if (mapCell(generated.map, x, y) && sea.has(mapIndex(generated.map, x, y))) open++;
      }
      expect(open, `siemen ${seed}`).toBeGreaterThanOrEqual(MARKET_PLACEMENT.minOpenSea);
    }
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

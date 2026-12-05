import { describe, expect, it } from "vitest";
import { MAP_HEIGHT, MAP_WIDTH, createWorldMap, mapCell, type MapCell, type TerrainId } from "./domain";
import {
  MAP_FEATURE_KINDS, mapFeatureCandidates, placeMapFeature, type MapFeatureKind,
} from "./features";

function mapWith(paint: (x: number, y: number) => TerrainId) {
  const cells: MapCell[] = [];
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) cells.push({ terrainId: paint(x, y) });
  }
  return createWorldMap(cells);
}

function featureRichMap() {
  return mapWith((x, y) => {
    if (x >= 1 && x <= 5 && y >= 1 && y <= 5) return "rock";
    if (x >= 7 && x <= 11 && y >= 1 && y <= 5) return "bog";
    if (x >= 13 && x <= 17 && y >= 1 && y <= 5) return "water";
    if (x >= 1 && x <= 7 && y >= 8 && y <= 12) return "forest";
    return "meadow";
  });
}

function requireFeatureSeed(map: ReturnType<typeof mapWith>) {
  for (let seed = 0; seed < 1000; seed++) {
    const feature = placeMapFeature(seed, map);
    if (feature) return { seed, feature };
  }
  throw new Error("Testi ei löytänyt erikoisuuden tuottavaa siementä");
}

describe("karttaerikoisuuksien ehdokkaat", () => {
  it("vaatii luolalle kallion ja yksinäisille kohteille kahdeksan saman maaston naapuria", () => {
    const map = featureRichMap();
    for (const [kind, terrain] of [
      ["cave-rock", "rock"], ["lone-tree-bog", "bog"], ["skerry-water", "water"],
    ] as const satisfies readonly [MapFeatureKind, TerrainId][]) {
      const candidates = mapFeatureCandidates(map, kind);
      expect(candidates.length).toBeGreaterThan(0);
      for (const [part] of candidates) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            expect(mapCell(map, part.x + dx, part.y + dy)?.terrainId).toBe(terrain);
          }
        }
      }
    }
  });

  it("palauttaa jättiläisen kolme osaa oikeassa järjestyksessä ja metsäreunuksen sisällä", () => {
    const map = featureRichMap();
    const candidates = mapFeatureCandidates(map, "sleeping-giant");
    expect(candidates.length).toBeGreaterThan(0);
    for (const parts of candidates) {
      expect(parts.map((part) => part.part)).toEqual(["left", "middle", "right"]);
      expect(parts.map((part) => part.x)).toEqual([parts[0].x, parts[0].x + 1, parts[0].x + 2]);
      for (let y = parts[0].y - 1; y <= parts[0].y + 1; y++) {
        for (let x = parts[0].x - 1; x <= parts[0].x + 3; x++) {
          expect(["forest", "deepForest"]).toContain(mapCell(map, x, y)?.terrainId);
        }
      }
    }
  });

  it("ei muuta karttaa eikä ruutujen kuljettavuutta", () => {
    const map = featureRichMap();
    const before = JSON.stringify(map);
    requireFeatureSeed(map);
    expect(JSON.stringify(map)).toBe(before);
  });

  it("ei sijoita mitään osaa varattuun ruutuun ja hylkää osittain varatun jättiläisen", () => {
    const map = featureRichMap();
    const occupied = MAP_FEATURE_KINDS.map((kind) => mapFeatureCandidates(map, kind)[0]?.[0])
      .filter((part): part is NonNullable<typeof part> => !!part)
      .map(({ x, y }) => ({ x, y }));
    const blocked = new Set(occupied.map(({ x, y }) => `${x},${y}`));

    for (let seed = 0; seed < 1000; seed++) {
      const feature = placeMapFeature(seed, map, occupied);
      for (const part of feature?.parts ?? []) expect(blocked.has(`${part.x},${part.y}`)).toBe(false);
    }

    const giant = mapFeatureCandidates(map, "sleeping-giant")[0];
    expect(giant).toBeDefined();
    const middle = giant[1];
    const after = mapFeatureCandidates(map, "sleeping-giant", [{ x: middle.x, y: middle.y }]);
    expect(after).not.toContainEqual(giant);
  });
});

describe("karttaerikoisuuden arvonta", () => {
  it("tuottaa noin kymmenen prosenttia karttoihin ja jakaa ensisijaiset lajit tasaisesti", () => {
    const map = featureRichMap();
    const counts = Object.fromEntries(MAP_FEATURE_KINDS.map((kind) => [kind, 0])) as Record<MapFeatureKind, number>;
    let present = 0;
    for (let seed = 0; seed < 10_000; seed++) {
      const feature = placeMapFeature(seed, map);
      if (!feature) continue;
      present++;
      counts[feature.kind]++;
    }
    expect(present).toBeGreaterThanOrEqual(900);
    expect(present).toBeLessThanOrEqual(1100);
    for (const kind of MAP_FEATURE_KINDS) {
      expect(counts[kind]).toBeGreaterThanOrEqual(150);
      expect(counts[kind]).toBeLessThanOrEqual(250);
    }
  });

  it("ei vaihda toiseen lajiin, jos tasajaolla valitulle lajille ei ole paikkaa", () => {
    const meadow = mapWith(() => "meadow");
    let sawFeature = false;
    let sawMissingSelectedKind = false;
    for (let seed = 0; seed < 1000; seed++) {
      const feature = placeMapFeature(seed, meadow);
      if (feature) sawFeature = true;
      else if (placeMapFeature(seed, featureRichMap())) sawMissingSelectedKind = true;
    }
    expect(sawFeature).toBe(true);
    expect(sawMissingSelectedKind).toBe(true);
  });

  it("palauttaa null, jos kartalla ei ole yhdellekään lajille kelvollista ruutua", () => {
    const river = mapWith(() => "river");
    for (let seed = 0; seed < 1000; seed++) expect(placeMapFeature(seed, river)).toBeNull();
  });
});

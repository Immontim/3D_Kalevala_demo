import { mapCell, type MapPosition, type TerrainId, type WorldMapDefinition } from "./domain";

/** Harvinaiset, toistaiseksi vain kartalla näkyvät ja täysin passiiviset maamerkit. */
export const MAP_FEATURE_KINDS = [
  "boulder-meadow",
  "cave-rock",
  "sleeping-giant",
  "lone-tree-bog",
  "skerry-water",
] as const;

export type MapFeatureKind = (typeof MAP_FEATURE_KINDS)[number];
export type MapFeaturePartId = "single" | "left" | "middle" | "right";

export interface MapFeaturePart extends MapPosition {
  part: MapFeaturePartId;
}

export interface MapFeaturePlacement {
  kind: MapFeatureKind;
  /** Piirtojärjestys on aina vasemmalta oikealle; yksiruutuisella osana on `single`. */
  parts: readonly MapFeaturePart[];
}

/** Kokonaismahdollisuus yhdelle erikoisuudelle kartalla. */
export const MAP_FEATURE_CHANCE = 0.1;

function rngStream(seed: number, name: string): () => number {
  let h = 2166136261 ^ (seed >>> 0);
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function freeTerrain(map: WorldMapDefinition, x: number, y: number, terrain: TerrainId): boolean {
  const cell = mapCell(map, x, y);
  return cell?.terrainId === terrain && !cell.siteId && !cell.crossingId;
}

function forestTerrain(map: WorldMapDefinition, x: number, y: number): boolean {
  const cell = mapCell(map, x, y);
  return !!cell && (cell.terrainId === "forest" || cell.terrainId === "deepForest")
    && !cell.siteId && !cell.crossingId;
}

function surroundedBy(map: WorldMapDefinition, x: number, y: number, terrain: TerrainId): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!freeTerrain(map, x + dx, y + dy, terrain)) return false;
    }
  }
  return true;
}

function singleCandidates(
  map: WorldMapDefinition,
  terrain: TerrainId,
  surrounded: boolean,
  blocked: ReadonlySet<string>,
): MapFeaturePlacement["parts"][] {
  const result: MapFeaturePlacement["parts"][] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const valid = surrounded ? surroundedBy(map, x, y, terrain) : freeTerrain(map, x, y, terrain);
      if (valid && !blocked.has(`${x},${y}`)) result.push([{ x, y, part: "single" }]);
    }
  }
  return result;
}

function giantCandidates(map: WorldMapDefinition, blocked: ReadonlySet<string>): MapFeaturePlacement["parts"][] {
  const result: MapFeaturePlacement["parts"][] = [];
  // Kolmen osan ympärillä on yhden ruudun levyinen, yhtenäinen metsäreunus.
  for (let y = 1; y < map.height - 1; y++) {
    for (let left = 1; left < map.width - 3; left++) {
      let valid = true;
      for (let yy = y - 1; yy <= y + 1 && valid; yy++) {
        for (let xx = left - 1; xx <= left + 3; xx++) {
          if (!forestTerrain(map, xx, yy)) { valid = false; break; }
        }
      }
      if (valid && ![left, left + 1, left + 2].some((x) => blocked.has(`${x},${y}`))) {
        result.push([
          { x: left, y, part: "left" },
          { x: left + 1, y, part: "middle" },
          { x: left + 2, y, part: "right" },
        ]);
      }
    }
  }
  return result;
}

/** Kaikki annetulle erikoisuudelle kelvolliset sijoitukset vakaassa rivijärjestyksessä. */
export function mapFeatureCandidates(
  map: WorldMapDefinition,
  kind: MapFeatureKind,
  occupied: readonly MapPosition[] = [],
): MapFeaturePlacement["parts"][] {
  const blocked = new Set(occupied.map(({ x, y }) => `${x},${y}`));
  switch (kind) {
    case "boulder-meadow": return singleCandidates(map, "meadow", false, blocked);
    case "cave-rock": return singleCandidates(map, "rock", true, blocked);
    case "sleeping-giant": return giantCandidates(map, blocked);
    case "lone-tree-bog": return singleCandidates(map, "bog", true, blocked);
    case "skerry-water": return singleCandidates(map, "water", true, blocked);
  }
}

/**
 * Paikat, joita erikoisuus väistää. Apajat ja vihjeleirit tulevat ja menevät, ja tietäjän koju ja Koivuranta sijoitetaan vasta
 * erikoisuuden jälkeen (myös keskeneräiseen matkaan): mikään niistä ei saa siirtää erikoisuutta.
 */
export function featureBlockers<T extends { kind: string }>(sites: readonly T[]): T[] {
  return sites.filter(({ kind }) => kind !== "hunt" && kind !== "esker" && kind !== "raiderCamp" && kind !== "sagehome" && kind !== "lakefarm" && kind !== "market");
}

/** Arpoo enintään yhden passiivisen erikoisuuden; kaikki viisi lajia ovat täsmälleen yhtä todennäköisiä. */
export function placeMapFeature(
  seed: number,
  map: WorldMapDefinition,
  occupied: readonly MapPosition[] = [],
): MapFeaturePlacement | null {
  if (rngStream(seed, "map-feature-roll")() >= MAP_FEATURE_CHANCE) return null;

  const kindRng = rngStream(seed, "map-feature-kind");
  const kind = MAP_FEATURE_KINDS[Math.floor(kindRng() * MAP_FEATURE_KINDS.length)];
  const positionRng = rngStream(seed, "map-feature-position");
  const candidates = mapFeatureCandidates(map, kind, occupied);
  return candidates.length === 0 ? null : { kind, parts: candidates[Math.floor(positionRng() * candidates.length)] };
}

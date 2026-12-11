// Polkukohtaamisen maasto arvotaan kohderuudun mukaan ja säilytetään kohtauksen tunnisteessa.
import type { TerrainId } from "./map/domain";
import type { MapDir } from "./sceneLayout";

const AMBUSH_TERRAINS = {
  // Vanhojen osoitteiden ja suoran esikatselun metsäpolku.
  forest: { weight: 0 },
  esker: { weight: 1, favoredOn: "rock" },
  bog: { weight: 1, favoredOn: "bog" },
} as const satisfies Record<string, { weight: number; favoredOn?: TerrainId }>;

type AmbushTerrain = keyof typeof AMBUSH_TERRAINS;
const DEFAULT_TERRAIN: AmbushTerrain = "forest";
const FAVORED_WEIGHT_MULTIPLIER = 1.2;
const TERRAIN_ENTRIES = Object.entries(AMBUSH_TERRAINS) as [AmbushTerrain, {
  weight: number;
  favoredOn?: TerrainId;
}][];

export function rollAmbushTerrain(terrain: TerrainId | undefined, roll: number): AmbushTerrain {
  const weights = TERRAIN_ENTRIES.map(([id, definition]) => ({
    id,
    weight: definition.weight * (definition.favoredOn === terrain ? FAVORED_WEIGHT_MULTIPLIER : 1),
  }));
  let remaining = roll * weights.reduce((sum, entry) => sum + entry.weight, 0);
  for (const { id, weight } of weights) {
    remaining -= weight;
    if (remaining < 0) return id;
  }
  return DEFAULT_TERRAIN;
}

const SITE_RE = /^(?:ambush|merchant)-(\d{1,10})-([nesw])(?:-([a-z][a-z0-9-]*))?$/;
const MERCHANT_CHANCE = 0.30;

export function ambushSiteId(seed: number, travel: MapDir, terrain: AmbushTerrain = DEFAULT_TERRAIN, merchant = false): string {
  const site = `${merchant ? "merchant" : "ambush"}-${seed >>> 0}-${travel}`;
  return terrain === DEFAULT_TERRAIN ? site : `${site}-${terrain}`;
}

export function rollMerchantEncounter(roll: number): boolean {
  return roll < MERCHANT_CHANCE;
}

export function isMerchantSite(site: string | null | undefined): boolean {
  return !!site?.startsWith("merchant-") && parseAmbushSite(site) !== null;
}

export function parseAmbushSite(site: string | null | undefined): { seed: number; travel: MapDir; terrain: AmbushTerrain } | null {
  const match = site ? SITE_RE.exec(site) : null;
  if (!match) return null;
  const seed = Number(match[1]);
  if (seed > 4294967295) return null;
  const terrain = Object.hasOwn(AMBUSH_TERRAINS, match[3]) ? match[3] as AmbushTerrain : DEFAULT_TERRAIN;
  return { seed, travel: match[2] as MapDir, terrain };
}

export function ambushTerrainForSite(site: string | null | undefined): AmbushTerrain {
  return parseAmbushSite(site)?.terrain ?? DEFAULT_TERRAIN;
}

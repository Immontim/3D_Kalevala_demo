// Polkukohtaamisen maasto arvotaan kohderuudun mukaan ja säilytetään kohtauksen tunnisteessa.
import type { TerrainId } from "./map/domain";
import type { MapDir } from "./sceneLayout";

/**
 * `water`: vain veden äärellä arvottava maasto. Rantapolku vaatii vettä toisella sivulla kulkusuuntaan
 * nähden, kannasharju molemmilla. Muut maastot arvotaan aina.
 */
const AMBUSH_TERRAINS = {
  // Vanhojen osoitteiden ja suoran esikatselun metsäpolku.
  forest: { weight: 0 },
  esker: { weight: 1, favoredOn: "rock" },
  bog: { weight: 1, favoredOn: "bog" },
  shore: { weight: 2.4, water: "one" },
  isthmus: { weight: 2.4, water: "both" },
} as const satisfies Record<string, { weight: number; favoredOn?: TerrainId; water?: "one" | "both" }>;

export type AmbushTerrain = keyof typeof AMBUSH_TERRAINS;
/** Veden puoli kulkusuuntaan nähden: l = vasen (3D:ssä −x), r = oikea (+x). */
export type WaterSide = "l" | "r";
/** Laaja maasto veden äärellä (oma maasto, kuljettava alue ja kohtaamispiste). */
export type WideAmbushTerrain = "shore" | "isthmus";
export interface AmbushVariant { terrain: AmbushTerrain; side: WaterSide }

const DEFAULT_TERRAIN: AmbushTerrain = "forest";
const FAVORED_WEIGHT_MULTIPLIER = 1.2;
const TERRAIN_ENTRIES = Object.entries(AMBUSH_TERRAINS) as [AmbushTerrain, {
  weight: number;
  favoredOn?: TerrainId;
  water?: "one" | "both";
}][];

export function isWideAmbushTerrain(terrain: AmbushTerrain): terrain is WideAmbushTerrain {
  return terrain === "shore" || terrain === "isthmus";
}

/** Vesi kohderuudun vasemmalla ja oikealla sivulla kulkusuuntaan nähden. */
export interface SideWater { left: boolean; right: boolean }

export function rollAmbushTerrain(terrain: TerrainId | undefined, roll: number, water: SideWater = { left: false, right: false }): AmbushTerrain {
  const sides = Number(water.left) + Number(water.right);
  const weights = TERRAIN_ENTRIES.map(([id, definition]) => {
    const fits = definition.water === undefined || (definition.water === "one" ? sides === 1 : sides === 2);
    return {
      id,
      weight: fits ? definition.weight * (definition.favoredOn === terrain ? FAVORED_WEIGHT_MULTIPLIER : 1) : 0,
    };
  });
  let remaining = roll * weights.reduce((sum, entry) => sum + entry.weight, 0);
  for (const { id, weight } of weights) {
    remaining -= weight;
    if (remaining < 0) return id;
  }
  return DEFAULT_TERRAIN;
}

/** Rantapolulla järvi on sillä sivulla, jolla kartan vesi on; kannaksella avara selkä arvotaan siemenestä. */
export function ambushWaterSide(terrain: AmbushTerrain, water: SideWater, seed: number): WaterSide {
  if (terrain === "shore") return water.left && !water.right ? "l" : "r";
  return (seed >>> 0) % 2 === 0 ? "r" : "l";
}

const SITE_RE = /^(?:ambush|merchant|couple|trader)-(\d{1,10})-([nesw])(?:-([a-z][a-z0-9-]*))?$/;
/** Rauhallisen kulkukauppiaan osuus, kun järjestyssääntö sallii hänet (30 % → 25 %, omistaja 2026-12-22). */
const MERCHANT_CHANCE = 0.25;
/** Osuus vihamielisistä polkukohtaamisista, joissa Pohjan soturit ahdistavat matkalaista. */
const RESCUE_CHANCE = 0.35;

/** Polkukohtaamisen laji: tavallinen väijytys, rauhallinen kulkukauppias, ahdistettu matkalaispari tai ahdistettu kauppias. */
export type PathEncounterKind = "ambush" | "merchant" | "couple" | "trader";

/** `kind` hyväksyy myös vanhan totuusarvon: true = kauppias. */
export function ambushSiteId(seed: number, travel: MapDir, terrain: AmbushTerrain = DEFAULT_TERRAIN, kind: PathEncounterKind | boolean = false, side: WaterSide = "r"): string {
  const prefix: PathEncounterKind = kind === true ? "merchant" : kind === false ? "ambush" : kind;
  const site = `${prefix}-${seed >>> 0}-${travel}`;
  if (terrain === DEFAULT_TERRAIN) return site;
  return isWideAmbushTerrain(terrain) ? `${site}-${terrain}-${side}` : `${site}-${terrain}`;
}

export function rollMerchantEncounter(roll: number): boolean {
  return roll < MERCHANT_CHANCE;
}

export function isMerchantSite(site: string | null | undefined): boolean {
  return !!site?.startsWith("merchant-") && parseAmbushSite(site) !== null;
}

/** Vihamielisen kohtaamisen arpa: osassa pelastetaan matkalainen, puolet pariskunnalle ja puolet kauppiaalle. */
export function rollHostileEncounter(roll: number): "couple" | "trader" | "ambush" {
  return roll < RESCUE_CHANCE / 2 ? "couple" : roll < RESCUE_CHANCE ? "trader" : "ambush";
}

/**
 * Polkukohtaamisen laji. Kauppiaan (rauhallisen tai ahdistetun) ja matkalaisparin jälkeen seuraava on aina
 * väijytys sankaria vastaan, joten erikoiskohtaamiset eivät toistu eivätkä seuraa toisiaan (omistaja 2026-12-22).
 */
export function rollPathEncounter(afterSpecial: boolean, roll: () => number): PathEncounterKind {
  if (afterSpecial) return "ambush";
  return rollMerchantEncounter(roll()) ? "merchant" : rollHostileEncounter(roll());
}

/** Matkalaispari on vihamielinen kohtaaminen: sotureita on kentällä kuten tavallisessa väijytyksessä. */
export function isCoupleSite(site: string | null | undefined): boolean {
  return !!site?.startsWith("couple-") && parseAmbushSite(site) !== null;
}

/** Kulkukauppias puolustautuu sauvallaan kahta Pohjan soturia vastaan. */
export function isTraderSite(site: string | null | undefined): boolean {
  return !!site?.startsWith("trader-") && parseAmbushSite(site) !== null;
}

export function parseAmbushSite(site: string | null | undefined): { seed: number; travel: MapDir; terrain: AmbushTerrain; side: WaterSide } | null {
  const match = site ? SITE_RE.exec(site) : null;
  if (!match) return null;
  const seed = Number(match[1]);
  if (seed > 4294967295) return null;
  let name = match[3] ?? "";
  let side: WaterSide = "r";
  const sided = /^(.+)-([lr])$/.exec(name);
  if (sided && Object.hasOwn(AMBUSH_TERRAINS, sided[1]) && isWideAmbushTerrain(sided[1] as AmbushTerrain)) {
    name = sided[1];
    side = sided[2] as WaterSide;
  }
  const terrain = Object.hasOwn(AMBUSH_TERRAINS, name) ? name as AmbushTerrain : DEFAULT_TERRAIN;
  return { seed, travel: match[2] as MapDir, terrain, side };
}

export function ambushTerrainForSite(site: string | null | undefined): AmbushTerrain {
  return parseAmbushSite(site)?.terrain ?? DEFAULT_TERRAIN;
}

export function ambushVariantForSite(site: string | null | undefined): AmbushVariant {
  const parsed = parseAmbushSite(site);
  return { terrain: parsed?.terrain ?? DEFAULT_TERRAIN, side: parsed?.side ?? "r" };
}

/** Kartan ruutusiirtymä sivulle: y kasvaa etelään. Vasen = kulkusuunta kierrettynä vastapäivään. */
const SIDE_OFFSETS: Record<MapDir, { left: [number, number]; right: [number, number] }> = {
  n: { left: [-1, 0], right: [1, 0] },
  e: { left: [0, -1], right: [0, 1] },
  s: { left: [1, 0], right: [-1, 0] },
  w: { left: [0, 1], right: [0, -1] },
};

/** Onko kohderuudun vasemmalla ja oikealla sivulla järveä tai merta (joki ei kelpaa rannaksi). */
export function sideWaterAt(terrainAt: (x: number, y: number) => TerrainId | undefined, x: number, y: number, travel: MapDir): SideWater {
  const { left, right } = SIDE_OFFSETS[travel];
  return {
    left: terrainAt(x + left[0], y + left[1]) === "water",
    right: terrainAt(x + right[0], y + right[1]) === "water",
  };
}

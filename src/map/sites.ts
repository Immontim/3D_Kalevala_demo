import type { SceneId } from "../app/route";
import type { SiteInstance, SiteInstanceKind } from "./campaign";
import { MAP_RULES, mapCell, type MapPosition, type WorldMapDefinition } from "./domain";
import type { MapCellVisibility } from "./uiState";
import { GENERATED_MAP_ID } from "./generator";

/** Tietäjän rantamökin instanssi. Tunniste on sama kuin entisellä kiinteällä paikalla (säännöt viittaavat siihen). */
export const SAGE_SITE_ID = "lakeside";
/** Kalmisto, jolla Louhi seisoo (entinen kiinteä `cairnfield`). */
export const LOUHI_CAIRN_ID = "cairnfield";
/** Toinen kalmisto: kuppikivi ilman Louhta. */
export const OFFERING_CAIRN_ID = "cairn-b";
export const SHORE_SITE_IDS = [SAGE_SITE_ID, LOUHI_CAIRN_ID, OFFERING_CAIRN_ID] as const;
export const MARKET_SITE_ID = "market";
export const LAKE_FARM_SITE_ID = "lakefarm";
/** Sankarin poltettu koti meren rannalla ja muorin asumus metsässä. Vain uusilla matkoilla. */
export const HOME_SITE_ID = "home";
export const MUORI_SITE_ID = "muori";
/** Muorin yrttisuo: kartalla vasta, kun muori on pyytänyt rohtoja suolauluun tai liemiinsä. */
export const HERB_BOG_SITE_ID = "herbbog";
export const HERB_BOG_REQUIRES_FLAG = ["muori.herbsAsked", "muori.brothAsked", "muori.brothMade", "dream.asked", "dream.brewed"] as const;
/** @deprecated 20×20-prototyypin koordinaatti; generoitu peli käyttää market-instanssia. */
export const MARKET_POSITION = { x: 1, y: 13 } as const satisfies MapPosition;
export type MapSiteMovement = "fixed" | "mobile";
export type MapSiteLifetime = "persistent" | "temporary";
export type MapSiteDisplay = "hidden" | "normal" | "dimmed";

export interface MapSiteDefinition {
  /** Kiinteän paikan tunniste tai paikkainstanssin tunniste (esim. "yard", "yard-b"). */
  id: string;
  mapId: string;
  position: MapPosition;
  sceneId: SceneId;
  movement: MapSiteMovement;
  lifetime: MapSiteLifetime;
  /** Paikka on piilossa ja sisäänpääsemätön, kunnes tämä moottorin lippu (tai jokin annetuista) on asetettu. */
  requiresFlag?: string | readonly string[];
}

export type SiteFlags = Readonly<Record<string, boolean>>;

/** Onko paikka pelaajan käytettävissä (ei lipulla lukittu)? */
export function siteUnlocked(definition: Pick<MapSiteDefinition, "requiresFlag"> | undefined, flags: SiteFlags): boolean {
  const required = definition?.requiresFlag;
  return !!definition && (!required || (typeof required === "string" ? [required] : required).some((flag) => flags[flag] === true));
}

/** Vanhan tallennuksen kiinteä piha (instanssi "yard") ennen satunnaisia pihapiirejä. */
export const LEGACY_YARD_POSITION: MapPosition = { x: 10, y: 11 };

/**
 * Tietäjän mökin ja Louhen kalmiston paikat ennen v08:aa, jolloin ne olivat kartan kiinteitä paikkoja.
 * Vanha tallennus saa ne näille paikoille instansseina; uusi matka arpoo ne rannoille.
 */
export const LEGACY_SHORE_POSITIONS = {
  lakeside: { x: 9, y: 6 },
  cairnfield: { x: 16, y: 16 },
} as const satisfies Record<string, MapPosition>;

/** Vainolaisten leirin lukitus: piilossa, kunnes Louhi on karkotettu (V5). */
export const CAMP_REQUIRES_FLAG = "louhi.banished";

/**
 * Uusi 3D-paikkalaji liitetään karttaan lisäämällä yksi rivi tähän rekisteriin ja oma
 * sijoitusvaihe siteInstances.ts:ään. Kartan renderöinti ja sisäänmeno lukevat saman metadatan.
 */
const SITE_KIND_RULES: Record<SiteInstanceKind, {
  sceneId: SceneId;
  lifetime: MapSiteLifetime;
  requiresFlag?: string | readonly string[];
}> = {
  yard: { sceneId: "yard", lifetime: "persistent" },
  smithy: { sceneId: "smithy", lifetime: "persistent" },
  camp: { sceneId: "raidercamp", lifetime: "persistent", requiresFlag: CAMP_REQUIRES_FLAG },
  raiderCamp: { sceneId: "clearing", lifetime: "persistent" },
  hunt: { sceneId: "wilds", lifetime: "temporary" },
  esker: { sceneId: "esker", lifetime: "temporary" },
  lakeside: { sceneId: "lakeside", lifetime: "persistent" },
  cairn: { sceneId: "cairnfield", lifetime: "persistent" },
  market: { sceneId: "market", lifetime: "persistent" },
  sagehome: { sceneId: "sagehome", lifetime: "persistent" },
  lakefarm: { sceneId: "lakefarm", lifetime: "persistent" },
  home: { sceneId: "home", lifetime: "persistent" },
  muori: { sceneId: "muori", lifetime: "persistent" },
  herbbog: { sceneId: "herbbog", lifetime: "persistent", requiresFlag: HERB_BOG_REQUIRES_FLAG },
};

/**
 * Instanssin 2D-metadata: sama kohtaus ajetaan jokaiselle instanssille omilla parametreillaan.
 * Piha avaa `yard`-kohtauksen; vainolaisten pääleiri (punainen käsi) avaa `raidercamp`-kohtauksen ja on lukossa.
 * Metsästysapaja avaa erämaan ja on kertakäyttöinen (huntGrounds.ts).
 */
export function instanceSiteDefinition(instance: SiteInstance): MapSiteDefinition {
  const rules = SITE_KIND_RULES[instance.kind];
  return {
    id: instance.id,
    mapId: GENERATED_MAP_ID,
    position: { x: instance.x, y: instance.y },
    sceneId: rules.sceneId,
    movement: "fixed",
    lifetime: rules.lifetime,
    ...(rules.requiresFlag ? { requiresFlag: rules.requiresFlag } : {}),
  };
}

export function mapSiteDefinition(
  siteId: string | undefined,
  instances: readonly SiteInstance[] = [],
): MapSiteDefinition | undefined {
  if (!siteId) return undefined;
  const instance = instances.find((entry) => entry.id === siteId);
  return instance ? instanceSiteDefinition(instance) : undefined;
}

export function sceneForMapSite(
  siteId: string | undefined,
  instances: readonly SiteInstance[] = [],
  flags: SiteFlags = {},
): SceneId | null {
  const definition = mapSiteDefinition(siteId, instances);
  return siteUnlocked(definition, flags) ? definition!.sceneId : null;
}

/** Ruudun paikka: kartan kiinteä paikka tai kampanjan paikkainstanssi. */
export function siteIdAt(
  map: WorldMapDefinition,
  instances: readonly SiteInstance[],
  x: number,
  y: number,
): string | undefined {
  return mapCell(map, x, y)?.siteId ?? instances.find((instance) => instance.x === x && instance.y === y)?.id;
}

/** Lisää aktiivisen 3 × 3 -näön rekisteröidyt paikat pelaajan tietoon. */
export function discoverVisibleSites(
  map: WorldMapDefinition,
  knownSiteIds: readonly string[],
  observer: MapPosition,
  instances: readonly SiteInstance[] = [],
  radius = MAP_RULES.revealRadius,
  flags: SiteFlags = {},
): string[] {
  const known = new Set(knownSiteIds);
  for (let y = observer.y - radius; y <= observer.y + radius; y++) {
    for (let x = observer.x - radius; x <= observer.x + radius; x++) {
      const siteId = siteIdAt(map, instances, x, y);
      const definition = mapSiteDefinition(siteId, instances);
      if (definition && siteUnlocked(definition, flags)) known.add(siteId!);
    }
  }
  return [...known];
}

export function mapSiteDisplay(
  siteId: string | undefined,
  options: { active: boolean; known: boolean; cellVisibility: MapCellVisibility },
  instances: readonly SiteInstance[] = [],
  flags: SiteFlags = {},
): MapSiteDisplay {
  const definition = mapSiteDefinition(siteId, instances);
  if (!siteUnlocked(definition, flags)) return "hidden";
  return siteDisplayForDefinition(definition, options);
}

export function siteDisplayForDefinition(
  definition: Pick<MapSiteDefinition, "movement"> | undefined,
  options: { active: boolean; known: boolean; cellVisibility: MapCellVisibility },
): MapSiteDisplay {
  if (!definition || !options.active || options.cellVisibility === "unknown") return "hidden";
  if (options.cellVisibility === "visible") return "normal";
  if (!options.known || definition.movement === "mobile") return "hidden";
  return "dimmed";
}

/**
 * Lukittu v1–v3-snapshot. Älä johda tätä koko rekisteristä: tuleva paikka ei
 * saa muuttua tunnetuksi vain siksi, että sen ruutu oli vanhassa versiossa tutkittu.
 */
const LEGACY_SITE_SNAPSHOT = [
  { id: "yard", x: 10, y: 11 },
  { id: "lakeside", x: 9, y: 6 },
] as const;

export function legacyKnownSiteIds(
  mapId: string,
  width: number,
  discovered: readonly boolean[],
): string[] {
  if (mapId !== "kalevala-prototype") return [];
  return LEGACY_SITE_SNAPSHOT
    .filter(({ x, y }) => discovered[y * width + x])
    .map(({ id }) => id);
}

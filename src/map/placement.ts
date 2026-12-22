// Pihapiirien sijoittelu kartalle siemenestä. Puhdas moduuli: ei DOM:ia, ei Math.random-kutsuja.
//
// Sijoitus generoidaan rakentamalla (ehdokasruudut suodatetaan säännöillä), joten se onnistuu
// aina, ja riippumaton validaattori tarkistaa tuloksen. Tulos tallennetaan kampanjaan
// konkretisoituna (`siteInstances`): generaattori saa muuttua versioiden välillä ilman, että
// jo tallennettu maailma siirtyy.
import { mapCell, mapCellTravel, mapIndex, type MapPosition, type TerrainId, type WorldMapDefinition } from "./domain";
import type { SiteInstance } from "./campaign";

/** Pihapiirien sijoittelusäännöt. Luvut ovat ensimmäinen arvio; pelitesti säätää löydettävyyden (V8). */
export const YARD_PLACEMENT = {
  /** Kartan keskialue suhteellisina sisämarginaaleina. */
  centreMargin: 0.2,
  /** @deprecated 20×20-testien siirtymäarvo; sijoittelu käyttää `centreBounds`ia. */
  centre: { minX: 4, maxX: 15, minY: 4, maxY: 15 },
  /** Sallitut maastot: niitty ja metsä (ei suota, kalliota, umpimetsää eikä vettä). */
  terrains: ["meadow", "forest"] as readonly TerrainId[],
  /** Vähintään näin kaukana aloituksesta (Chebyshev), ettei piha paljastu heti. */
  minStartDistance: 3,
  /** Enintään näin monta maailmaminuuttia kulkureittiä aloituksesta ("kohtuullinen matka"). */
  maxStartMinutes: 150,
  /** Kahden pihan väli (Chebyshev), jotta yksi lähinäkö ei paljasta molempia. */
  minMutualDistance: 5,
  /** Etäisyys tietäjän mökistä ja kalmistoista. */
  minFixedDistance: 3,
} as const;

export const YARD_INSTANCE_IDS = ["yard", "yard-b"] as const;
export const SMITHY_INSTANCE_ID = "smithy";
export const CAMP_INSTANCE_ID = "camp";
export const MARKET_INSTANCE_ID = "market";
export const SAGE_HOME_INSTANCE_ID = "sagehome";
export const LAKE_FARM_INSTANCE_ID = "lakefarm";
export const HOME_INSTANCE_ID = "home";
export const MUORI_INSTANCE_ID = "muori";
export const HERB_BOG_INSTANCE_ID = "herbbog";

/**
 * Sepän paja on tavallisella kulkukelpoisella pihamaalla, kohtuullisen matkan päässä alusta ja
 * erillään muista pysyvistä paikoista. Oma satunnaisvirta pitää sen paikan vakaana, vaikka pihojen
 * tai rantapaikkojen sijoittelua myöhemmin säädetään.
 */
export const SMITHY_PLACEMENT = {
  terrains: ["meadow", "forest"] as readonly TerrainId[],
  minStartDistance: 3,
  maxStartMinutes: 180,
  minOtherDistance: 3,
} as const;

/**
 * Vainolaisten leirin sijoittelusäännöt: kartan reunalla, kaukana aloituksesta. Kartan uloin
 * kehä on vettä, joten "reuna" tarkoittaa maata aivan rannan tuntumassa.
 */
export const CAMP_PLACEMENT = {
  /** Ruudun etäisyys lähimmästä kartan reunasta (0 = uloin ruutu) on enintään tämä. */
  edgeBand: 4,
  terrains: ["meadow", "forest", "deepForest", "rock"] as readonly TerrainId[],
  /** Vähintään näin kaukana aloituksesta (Chebyshev): leiri on retken päässä, ei lähellä. */
  minStartDistance: 8,
  /** Enintään näin monta maailmaminuuttia reittiä aloituksesta (kampanjan pitää olla läpäistävissä). */
  maxStartMinutes: 600,
  /** Etäisyys pihoista ja kiinteistä paikoista (Chebyshev). */
  minOtherDistance: 4,
} as const;

/** Siemenestä ja nimestä johdettu oma satunnaisvirta (mulberry32), jotta virrat eivät sekoita toisiaan. */
export function rngStream(seed: number, name: string): () => number {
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

export function chebyshev(a: MapPosition, b: MapPosition): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Keskialue skaalautuu kartan koon mukana (20×20: 4–15, 30×30: 6–23). */
export function centreBounds(map: WorldMapDefinition): { minX: number; maxX: number; minY: number; maxY: number } {
  const marginX = Math.max(2, Math.floor(map.width * YARD_PLACEMENT.centreMargin));
  const marginY = Math.max(2, Math.floor(map.height * YARD_PLACEMENT.centreMargin));
  return { minX: marginX, maxX: map.width - 1 - marginX, minY: marginY, maxY: map.height - 1 - marginY };
}

const travelCache = new WeakMap<WorldMapDefinition, Map<string, number[]>>();

/** Pienin matka-aika (maailmaminuutteina) aloituksesta jokaiseen kulkukelpoiseen ruutuun; Infinity = ei saavuteta. */
export function travelMinutes(map: WorldMapDefinition, start: MapPosition): number[] {
  // Kartta on muuttumaton, joten tulos välimuistitetaan (validointi kutsuu tätä jokaiselle ehdokkaalle).
  const key = `${start.x},${start.y}`;
  let perStart = travelCache.get(map);
  if (!perStart) { perStart = new Map(); travelCache.set(map, perStart); }
  const cached = perStart.get(key);
  if (cached) return cached;
  const computed = computeTravelMinutes(map, start);
  perStart.set(key, computed);
  return computed;
}

function computeTravelMinutes(map: WorldMapDefinition, start: MapPosition): number[] {
  const cost = Array<number>(map.cells.length).fill(Infinity);
  if (!mapCell(map, start.x, start.y)) return cost;
  cost[mapIndex(map, start.x, start.y)] = 0;
  const open: MapPosition[] = [{ ...start }];
  while (open.length > 0) {
    // Kartta on pieni (400 ruutua): lineaarinen haku riittää eikä vaadi kekoa.
    let best = 0;
    for (let i = 1; i < open.length; i++) {
      if (cost[mapIndex(map, open[i].x, open[i].y)] < cost[mapIndex(map, open[best].x, open[best].y)]) best = i;
    }
    const current = open.splice(best, 1)[0];
    const base = cost[mapIndex(map, current.x, current.y)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = current.x + dx, y = current.y + dy;
      const cell = mapCell(map, x, y);
      if (!cell) continue;
      const travel = mapCellTravel(cell);
      if (!travel.passable) continue;
      const next = base + travel.minuteCost;
      const i = mapIndex(map, x, y);
      if (next < cost[i]) {
        cost[i] = next;
        open.push({ x, y });
      }
    }
  }
  return cost;
}

export interface PlacementContext {
  map: WorldMapDefinition;
  start: MapPosition;
  /** Jo sijoitetut paikat (tietäjän mökki, kalmistot), joiden päälle tai lähelle ei sijoiteta. */
  fixedSites: readonly MapPosition[];
}

/** Pihan ympärillä pitää olla tilaa vähintään kolmen ruudun yhtenäiselle pihaniitylle. */
function meadowPatchCapacity(map: WorldMapDefinition, centre: MapPosition): number {
  const found = new Set<string>();
  const queue: MapPosition[] = [{ ...centre }];
  while (queue.length > 0) {
    const point = queue.shift()!;
    if (chebyshev(point, centre) > 2) continue;
    const key = `${point.x},${point.y}`;
    const cell = mapCell(map, point.x, point.y);
    if (found.has(key) || !cell || cell.crossingId || cell.siteId
      || !(["meadow", "forest", "deepForest"] as readonly TerrainId[]).includes(cell.terrainId)) continue;
    found.add(key);
    if (found.size >= 3) return found.size;
    queue.push(
      { x: point.x + 1, y: point.y }, { x: point.x - 1, y: point.y },
      { x: point.x, y: point.y + 1 }, { x: point.x, y: point.y - 1 },
    );
  }
  return found.size;
}

/** Rikkomukset suomeksi; tyhjä lista = sijoittelu kelpaa. Riippumaton generaattorista. */
export function validateYardPlacement(instances: readonly SiteInstance[], context: PlacementContext): string[] {
  const rules = YARD_PLACEMENT;
  const problems: string[] = [];
  const minutes = travelMinutes(context.map, context.start);
  const ids = new Set<string>();
  for (const instance of instances) {
    const label = `piha ${instance.id} (${instance.x},${instance.y})`;
    if (ids.has(instance.id)) problems.push(`${label}: tunniste esiintyy kahdesti`);
    ids.add(instance.id);
    const cell = mapCell(context.map, instance.x, instance.y);
    if (!cell) { problems.push(`${label}: ruutu on kartan ulkopuolella`); continue; }
    const c = centreBounds(context.map);
    if (instance.x < c.minX || instance.x > c.maxX || instance.y < c.minY || instance.y > c.maxY) {
      problems.push(`${label}: ei ole kartan keskialueella`);
    }
    if (!(rules.terrains as readonly string[]).includes(cell.terrainId) || cell.crossingId) {
      problems.push(`${label}: maasto ${cell.terrainId} ei kelpaa pihalle`);
    }
    if (cell.siteId) problems.push(`${label}: ruudussa on jo paikka ${cell.siteId}`);
    if (meadowPatchCapacity(context.map, instance) < 3) problems.push(`${label}: ympärille ei mahdu pihaniittyä`);
    if (chebyshev(instance, context.start) < rules.minStartDistance) problems.push(`${label}: liian lähellä aloitusta`);
    const cost = minutes[mapIndex(context.map, instance.x, instance.y)];
    if (!Number.isFinite(cost)) problems.push(`${label}: ei saavuteta aloituksesta`);
    else if (cost > rules.maxStartMinutes) problems.push(`${label}: matka ${cost} min ylittää rajan ${rules.maxStartMinutes}`);
    for (const fixed of context.fixedSites) {
      if (chebyshev(instance, fixed) < rules.minFixedDistance) problems.push(`${label}: liian lähellä kiinteää paikkaa (${fixed.x},${fixed.y})`);
    }
  }
  for (let i = 0; i < instances.length; i++) {
    for (let j = i + 1; j < instances.length; j++) {
      if (chebyshev(instances[i], instances[j]) < rules.minMutualDistance) {
        problems.push(`pihat ${instances[i].id} ja ${instances[j].id} ovat liian lähellä toisiaan`);
      }
    }
  }
  return problems;
}

/**
 * Valitsee kelvolliset ruudut kahden uuden pihan paikoiksi ja arpoo jousineidon talon.
 * `existing` on jo sijoitetut (esim. vanhan tallennuksen piha), jotka säilyvät ja jotka uudet välttävät.
 * Palauttaa vain uudet instanssit. Heittää, jos kelvollista ruutua ei ole (kartta ei sovi sääntöihin).
 */
export function placeYardInstances(
  seed: number,
  context: PlacementContext,
  options: { ids?: readonly string[]; existing?: readonly SiteInstance[] } = {},
): SiteInstance[] {
  const ids = options.ids ?? YARD_INSTANCE_IDS;
  const existing = options.existing ?? [];
  const rules = YARD_PLACEMENT;
  const minutes = travelMinutes(context.map, context.start);
  const rng = rngStream(seed, "placement");
  const placed: SiteInstance[] = [];
  const all = () => [...existing, ...placed];

  for (const id of ids) {
    const candidates: MapPosition[] = [];
    const centre = centreBounds(context.map);
    for (let y = centre.minY; y <= centre.maxY; y++) {
      for (let x = centre.minX; x <= centre.maxX; x++) {
        const candidate: SiteInstance = { id, kind: "yard", x, y, archer: false };
        if (validateYardPlacement([candidate], context).length > 0) continue;
        if (!Number.isFinite(minutes[mapIndex(context.map, x, y)])) continue;
        if (all().some((other) => chebyshev(other, candidate) < rules.minMutualDistance)) continue;
        candidates.push({ x, y });
      }
    }
    if (candidates.length === 0) throw new Error(`Pihalle ${id} ei löydy kelvollista ruutua siemenellä ${seed}`);
    const pick = candidates[Math.floor(rng() * candidates.length)];
    placed.push({ id, kind: "yard", x: pick.x, y: pick.y, archer: false });
  }

  // Jousineidon talo arvotaan omasta virrastaan, jotta sijoittelusääntöjen muutos ei vaihda sitä.
  if (placed.length > 0 && !all().some((instance) => instance.archer)) {
    placed[Math.floor(rngStream(seed, "archer")() * placed.length)].archer = true;
  }
  return placed;
}

/** Sepän pajan sijoittelun rikkomukset (tyhjä = kelpaa). */
export function validateSmithyPlacement(
  smithy: SiteInstance,
  context: PlacementContext,
  others: readonly SiteInstance[],
): string[] {
  const rules = SMITHY_PLACEMENT;
  const problems: string[] = [];
  const label = `sepän paja ${smithy.id} (${smithy.x},${smithy.y})`;
  const cell = mapCell(context.map, smithy.x, smithy.y);
  if (!cell) return [`${label}: ruutu on kartan ulkopuolella`];
  if (!(rules.terrains as readonly string[]).includes(cell.terrainId) || cell.crossingId) {
    problems.push(`${label}: maasto ${cell.terrainId} ei kelpaa pajalle`);
  }
  if (cell.siteId) problems.push(`${label}: ruudussa on jo paikka ${cell.siteId}`);
  if (meadowPatchCapacity(context.map, smithy) < 3) problems.push(`${label}: ympärille ei mahdu pihaniittyä`);
  if (chebyshev(smithy, context.start) < rules.minStartDistance) problems.push(`${label}: liian lähellä aloitusta`);
  const cost = travelMinutes(context.map, context.start)[mapIndex(context.map, smithy.x, smithy.y)];
  if (!Number.isFinite(cost)) problems.push(`${label}: ei saavuteta aloituksesta`);
  else if (cost > rules.maxStartMinutes) problems.push(`${label}: matka ${cost} min ylittää rajan ${rules.maxStartMinutes}`);
  for (const fixed of context.fixedSites) {
    if (chebyshev(smithy, fixed) < rules.minOtherDistance) problems.push(`${label}: liian lähellä kiinteää paikkaa (${fixed.x},${fixed.y})`);
  }
  for (const other of others) {
    if (other.id !== smithy.id && chebyshev(smithy, other) < rules.minOtherDistance) {
      problems.push(`${label}: liian lähellä paikkaa ${other.id}`);
    }
  }
  return problems;
}

/** Arpoo yhden pysyvän sepän pajan omasta `smithy`-satunnaisvirrastaan. */
export function placeSmithyInstance(
  seed: number,
  context: PlacementContext,
  others: readonly SiteInstance[],
): SiteInstance {
  const candidates: MapPosition[] = [];
  for (let y = 0; y < context.map.height; y++) {
    for (let x = 0; x < context.map.width; x++) {
      const candidate: SiteInstance = { id: SMITHY_INSTANCE_ID, kind: "smithy", x, y, archer: false };
      if (validateSmithyPlacement(candidate, context, others).length === 0) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) throw new Error(`Sepän pajalle ei löydy kelvollista ruutua siemenellä ${seed}`);
  const pick = candidates[Math.floor(rngStream(seed, "smithy")() * candidates.length)];
  return { id: SMITHY_INSTANCE_ID, kind: "smithy", x: pick.x, y: pick.y, archer: false };
}

function edgeDistance(map: WorldMapDefinition, x: number, y: number): number {
  return Math.min(x, y, map.width - 1 - x, map.height - 1 - y);
}

/** Leirin sijoittelun rikkomukset suomeksi (tyhjä = kelpaa). `others` = pihat ym. muut instanssit. */
export function validateCampPlacement(camp: SiteInstance, context: PlacementContext, others: readonly SiteInstance[]): string[] {
  const rules = CAMP_PLACEMENT;
  const problems: string[] = [];
  const label = `leiri ${camp.id} (${camp.x},${camp.y})`;
  const cell = mapCell(context.map, camp.x, camp.y);
  if (!cell) return [`${label}: ruutu on kartan ulkopuolella`];
  if (edgeDistance(context.map, camp.x, camp.y) > rules.edgeBand) problems.push(`${label}: ei ole kartan reunalla`);
  if (!(rules.terrains as readonly string[]).includes(cell.terrainId) || cell.crossingId) {
    problems.push(`${label}: maasto ${cell.terrainId} ei kelpaa leirille`);
  }
  if (cell.siteId) problems.push(`${label}: ruudussa on jo paikka ${cell.siteId}`);
  if (chebyshev(camp, context.start) < rules.minStartDistance) problems.push(`${label}: liian lähellä aloitusta`);
  const cost = travelMinutes(context.map, context.start)[mapIndex(context.map, camp.x, camp.y)];
  if (!Number.isFinite(cost)) problems.push(`${label}: ei saavuteta aloituksesta`);
  else if (cost > rules.maxStartMinutes) problems.push(`${label}: matka ${cost} min ylittää rajan ${rules.maxStartMinutes}`);
  for (const fixed of context.fixedSites) {
    if (chebyshev(camp, fixed) < rules.minOtherDistance) problems.push(`${label}: liian lähellä kiinteää paikkaa (${fixed.x},${fixed.y})`);
  }
  for (const other of others) {
    if (other.id !== camp.id && chebyshev(camp, other) < rules.minOtherDistance) problems.push(`${label}: liian lähellä paikkaa ${other.id}`);
  }
  return problems;
}

/**
 * Arpoo vainolaisten leirin kartan reunalle kauas aloituksesta omasta satunnaisvirrastaan ("camp"),
 * joten pihojen sijoittelun muutos ei siirrä leiriä. `others` ovat jo sijoitetut pihat.
 */
export function placeCampInstance(seed: number, context: PlacementContext, others: readonly SiteInstance[]): SiteInstance {
  const rules = CAMP_PLACEMENT;
  const candidates: MapPosition[] = [];
  for (let y = 0; y < context.map.height; y++) {
    for (let x = 0; x < context.map.width; x++) {
      const candidate: SiteInstance = { id: CAMP_INSTANCE_ID, kind: "camp", x, y, archer: false };
      if (edgeDistance(context.map, x, y) > rules.edgeBand) continue;
      if (validateCampPlacement(candidate, context, others).length === 0) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) throw new Error(`Leirille ei löydy kelvollista ruutua siemenellä ${seed}`);
  const pick = candidates[Math.floor(rngStream(seed, "camp")() * candidates.length)];
  return { id: CAMP_INSTANCE_ID, kind: "camp", x: pick.x, y: pick.y, archer: false };
}

/**
 * Tietäjän mökin ja kalmistojen sijoittelusäännöt (omistaja 2026-11-22): kaikki rannalla, eli
 * ruudun vieressä (ei viistoon) on avovettä. Kalmistot vain rannoille toistaiseksi, koska kalmiston
 * 3D-kohtauksessa näkyy järvi; suo ja vaara lisätään, kun kohtauksesta on niille versiot.
 */
export const SHORE_PLACEMENT = {
  sageTerrains: ["meadow", "forest"] as readonly TerrainId[],
  cairnTerrains: ["meadow", "forest", "deepForest", "rock"] as readonly TerrainId[],
  /** Vähintään näin kaukana aloituksesta (Chebyshev). */
  minStartDistance: 4,
  /** Kampanjan pitää olla läpäistävissä: sama raja kuin leirillä. */
  maxStartMinutes: 600,
  /** Kalmisto ei ole tietäjän mökin lähellä. */
  minSageCairnDistance: 5,
  /** Kalmistot eivät ole toistensa lähellä. */
  minCairnDistance: 5,
  /** Etäisyys muista paikoista (pihat, leiri). */
  minOtherDistance: 3,
} as const;

/** Onko ruutu maata, jonka vieressä (pohjoinen, etelä, itä tai länsi) on avovettä? */
export function isShoreCell(map: WorldMapDefinition, x: number, y: number): boolean {
  const cell = mapCell(map, x, y);
  if (!cell || cell.terrainId === "water" || cell.terrainId === "river") return false;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => mapCell(map, x + dx, y + dy)?.terrainId === "water");
}

/** Rantapaikan rikkomukset suomeksi (tyhjä = kelpaa). `others` = jo sijoitetut paikat. */
export function validateShorePlacement(site: SiteInstance, context: PlacementContext, others: readonly SiteInstance[]): string[] {
  const rules = SHORE_PLACEMENT;
  const problems: string[] = [];
  const label = `${site.kind === "lakeside" ? "tietäjän mökki" : "kalmisto"} ${site.id} (${site.x},${site.y})`;
  const cell = mapCell(context.map, site.x, site.y);
  if (!cell) return [`${label}: ruutu on kartan ulkopuolella`];
  const terrains = site.kind === "lakeside" ? rules.sageTerrains : rules.cairnTerrains;
  if (!(terrains as readonly string[]).includes(cell.terrainId) || cell.crossingId) problems.push(`${label}: maasto ${cell.terrainId} ei kelpaa`);
  if (!isShoreCell(context.map, site.x, site.y)) problems.push(`${label}: ei ole rannalla`);
  if (cell.siteId) problems.push(`${label}: ruudussa on jo paikka ${cell.siteId}`);
  if (chebyshev(site, context.start) < rules.minStartDistance) problems.push(`${label}: liian lähellä aloitusta`);
  const cost = travelMinutes(context.map, context.start)[mapIndex(context.map, site.x, site.y)];
  if (!Number.isFinite(cost)) problems.push(`${label}: ei saavuteta aloituksesta`);
  else if (cost > rules.maxStartMinutes) problems.push(`${label}: matka ${cost} min ylittää rajan ${rules.maxStartMinutes}`);
  for (const fixed of context.fixedSites) {
    if (chebyshev(site, fixed) < rules.minOtherDistance) problems.push(`${label}: liian lähellä paikkaa (${fixed.x},${fixed.y})`);
  }
  for (const other of others) {
    if (other.id === site.id) continue;
    const sageAndCairn = (other.kind === "lakeside" && site.kind === "cairn") || (other.kind === "cairn" && site.kind === "lakeside");
    const min = sageAndCairn ? rules.minSageCairnDistance
      : other.kind === "cairn" && site.kind === "cairn" ? rules.minCairnDistance : rules.minOtherDistance;
    if (chebyshev(site, other) < min) problems.push(`${label}: liian lähellä paikkaa ${other.id}`);
  }
  return problems;
}

/**
 * Arpoo rantapaikat (`ids`: tietäjän mökki "lakeside", kalmistot) järjestyksessä, kukin omasta
 * satunnaisvirrastaan, joten yhden säännön muutos ei siirrä muita. `existing` väistetään.
 */
export function placeShoreSites(
  seed: number,
  context: PlacementContext,
  ids: readonly string[],
  existing: readonly SiteInstance[] = [],
): SiteInstance[] {
  const placed: SiteInstance[] = [];
  for (const id of ids) {
    const kind = id === "lakeside" ? "lakeside" as const : "cairn" as const;
    const candidates: MapPosition[] = [];
    for (let y = 0; y < context.map.height; y++) {
      for (let x = 0; x < context.map.width; x++) {
        const candidate: SiteInstance = { id, kind, x, y, archer: false };
        if (validateShorePlacement(candidate, context, [...existing, ...placed]).length === 0) candidates.push({ x, y });
      }
    }
    if (candidates.length === 0) throw new Error(`Paikalle ${id} ei löydy rantaruutua siemenellä ${seed}`);
    const pick = candidates[Math.floor(rngStream(seed, `shore:${id}`)() * candidates.length)];
    placed.push({ id, kind, x: pick.x, y: pick.y, archer: false });
  }
  return placed;
}

export const MARKET_PLACEMENT = {
  terrains: ["meadow", "forest"] as readonly TerrainId[],
  /** Reunaan liittyvän merialueen vähimmäiskoko suhteessa koko karttaan. */
  minSeaShare: 0.05,
  /**
   * Markkinan edessä pitää avautua iso vesi: 5 × 5 -alueella sen ympärillä vähintään näin monta
   * ulkomeren ruutua. Estää markkinan kapean lahden pohjukkaan, joka on teknisesti merta.
   */
  minOpenSea: 9,
  minStartDistance: 5,
  maxStartMinutes: 720,
  minOtherDistance: 3,
} as const;

const seaCache = new WeakMap<WorldMapDefinition, ReadonlySet<number>>();

/** Reunaan liittyvä suuri vesikomponentti. Joki ei kuulu mereen. */
export function seaCells(map: WorldMapDefinition): ReadonlySet<number> {
  const cached = seaCache.get(map);
  if (cached) return cached;
  const seen = new Set<number>();
  const components: Set<number>[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const start = mapIndex(map, x, y);
      if (seen.has(start) || mapCell(map, x, y)?.terrainId !== "water") continue;
      const component = new Set<number>();
      const queue: MapPosition[] = [{ x, y }];
      seen.add(start);
      let touchesEdge = false;
      while (queue.length) {
        const current = queue.shift()!;
        const index = mapIndex(map, current.x, current.y);
        component.add(index);
        touchesEdge ||= current.x === 0 || current.y === 0 || current.x === map.width - 1 || current.y === map.height - 1;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = current.x + dx, ny = current.y + dy;
          const ni = mapIndex(map, nx, ny);
          if (seen.has(ni) || mapCell(map, nx, ny)?.terrainId !== "water") continue;
          seen.add(ni);
          queue.push({ x: nx, y: ny });
        }
      }
      if (touchesEdge) components.push(component);
    }
  }
  components.sort((a, b) => b.size - a.size);
  const sea = components[0] ?? new Set<number>();
  const result = sea.size >= Math.ceil(map.cells.length * MARKET_PLACEMENT.minSeaShare) ? sea : new Set<number>();
  seaCache.set(map, result);
  return result;
}

export function isSeaShoreCell(map: WorldMapDefinition, x: number, y: number): boolean {
  const cell = mapCell(map, x, y);
  if (!cell || !(MARKET_PLACEMENT.terrains as readonly string[]).includes(cell.terrainId) || cell.crossingId || cell.siteId) return false;
  const sea = seaCells(map);
  const seaAt = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < map.width && ty < map.height && sea.has(mapIndex(map, tx, ty));
  if (!([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([dx, dy]) => seaAt(x + dx, y + dy))) return false;
  let open = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (seaAt(x + dx, y + dy)) open++;
  return open >= MARKET_PLACEMENT.minOpenSea;
}

export function validateMarketPlacement(
  market: SiteInstance,
  context: PlacementContext,
  others: readonly SiteInstance[] = [],
): string[] {
  const problems: string[] = [];
  const label = `markkinapaikka (${market.x},${market.y})`;
  if (!isSeaShoreCell(context.map, market.x, market.y)) problems.push(`${label}: ei ole suuren ulkoveden rannalla`);
  if (chebyshev(market, context.start) < MARKET_PLACEMENT.minStartDistance) problems.push(`${label}: liian lähellä aloitusta`);
  const cost = travelMinutes(context.map, context.start)[mapIndex(context.map, market.x, market.y)];
  if (!Number.isFinite(cost)) problems.push(`${label}: ei saavuteta aloituksesta`);
  else if (cost > MARKET_PLACEMENT.maxStartMinutes) problems.push(`${label}: matka ${cost} min ylittää rajan ${MARKET_PLACEMENT.maxStartMinutes}`);
  for (const other of [...context.fixedSites, ...others]) {
    if (chebyshev(market, other) < MARKET_PLACEMENT.minOtherDistance) problems.push(`${label}: liian lähellä muuta paikkaa`);
  }
  return problems;
}

/** Markkina arvotaan omasta virrastaan suuren ulkoveden rannalle. */
export function placeMarketInstance(seed: number, context: PlacementContext, others: readonly SiteInstance[] = []): SiteInstance {
  const candidates: MapPosition[] = [];
  for (let y = 0; y < context.map.height; y++) {
    for (let x = 0; x < context.map.width; x++) {
      const candidate: SiteInstance = { id: MARKET_INSTANCE_ID, kind: "market", x, y, archer: false };
      if (validateMarketPlacement(candidate, context, others).length === 0) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) throw new Error(`Markkinapaikalle ei löydy suuren ulkoveden rantaa siemenellä ${seed}`);
  const pick = candidates[Math.floor(rngStream(seed, "market")() * candidates.length)];
  return { id: MARKET_INSTANCE_ID, kind: "market", x: pick.x, y: pick.y, archer: false };
}

/** Tietäjän koju: metsässä, retken päässä alusta ja erillään muista paikoista. */
export const SAGE_HOME_PLACEMENT = {
  terrains: ["forest", "deepForest"] as readonly TerrainId[],
  minStartDistance: 4,
  maxStartMinutes: 600,
  /** Pihaniitty ulottuu kahden ruudun päähän talosta, joten kolme ruutua ei muuta valmiita niittyjä. */
  minOtherDistance: 3,
  /** Apajat, vihjeleirit ja karttaerikoisuudet: ei viereiseen ruutuun. */
  minTransientDistance: 2,
} as const;

/** Tietäjän kojun sijoittelun rikkomukset (tyhjä = kelpaa). `avoid` = karttaerikoisuuden ruudut. */
export function validateSageHomePlacement(
  site: MapPosition,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): string[] {
  const rules = SAGE_HOME_PLACEMENT;
  const problems: string[] = [];
  const label = `tietäjän koju (${site.x},${site.y})`;
  const cell = mapCell(context.map, site.x, site.y);
  if (!cell) return [`${label}: ruutu on kartan ulkopuolella`];
  if (!rules.terrains.includes(cell.terrainId) || cell.crossingId || cell.siteId) problems.push(`${label}: maasto ${cell.terrainId} ei kelpaa`);
  if (chebyshev(site, context.start) < rules.minStartDistance) problems.push(`${label}: liian lähellä aloitusta`);
  const cost = travelMinutes(context.map, context.start)[mapIndex(context.map, site.x, site.y)];
  if (!(cost <= rules.maxStartMinutes)) problems.push(`${label}: ei saavuteta kohtuullisessa ajassa`);
  for (const other of others) {
    if (other.kind === "sagehome" || other.kind === "lakefarm" || STORY_START_KINDS.has(other.kind)) continue;
    const transient = other.kind === "hunt" || other.kind === "esker" || other.kind === "raiderCamp";
    if (chebyshev(site, other) < (transient ? rules.minTransientDistance : rules.minOtherDistance)) problems.push(`${label}: liian lähellä paikkaa ${other.id}`);
  }
  for (const p of [...context.fixedSites, ...avoid]) {
    if (chebyshev(site, p) < rules.minTransientDistance) problems.push(`${label}: liian lähellä varattua ruutua (${p.x},${p.y})`);
  }
  return problems;
}

/**
 * Arpoo tietäjän kojun omasta virrastaan. Sijoitetaan viimeisenä, joten se ei siirrä muita paikkoja, ja siksi sen
 * voi lisätä myös keskeneräiseen matkaan. Palauttaa null, jos kartalla ei ole tilaa: matka toimii ilman kojuakin.
 */
export function placeSageHomeInstance(
  seed: number,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): SiteInstance | null {
  const candidates: MapPosition[] = [];
  for (let y = 0; y < context.map.height; y++) {
    for (let x = 0; x < context.map.width; x++) {
      if (validateSageHomePlacement({ x, y }, context, others, avoid).length === 0) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return null;
  const pick = candidates[Math.floor(rngStream(seed, "sagehome")() * candidates.length)];
  return { id: SAGE_HOME_INSTANCE_ID, kind: "sagehome", x: pick.x, y: pick.y, archer: false };
}

/** Koivuranta: järven tai meren rannalla, koivikkoon sopivassa maastossa ja erillään muista taloista. */
export const LAKE_FARM_PLACEMENT = {
  terrains: ["meadow", "forest"] as readonly TerrainId[],
  minStartDistance: 3,
  maxStartMinutes: 600,
  /** Pihaniitty ulottuu kahden ruudun päähän talosta, joten kolme ruutua ei muuta valmiita niittyjä. */
  minOtherDistance: 3,
  minTransientDistance: 2,
  /** Talot ovat harvassa: ehdokkaista otetaan tämä osuus, jossa lähin toinen talo on kauimpana. */
  farShare: 0.5,
} as const;

/** Koivurannan sijoittelun rikkomukset (tyhjä = kelpaa). `avoid` = karttaerikoisuuden ruudut. */
export function validateLakeFarmPlacement(
  site: MapPosition,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): string[] {
  const rules = LAKE_FARM_PLACEMENT;
  const problems: string[] = [];
  const label = `Koivuranta (${site.x},${site.y})`;
  const cell = mapCell(context.map, site.x, site.y);
  if (!cell) return [`${label}: ruutu on kartan ulkopuolella`];
  if (!rules.terrains.includes(cell.terrainId) || cell.crossingId || cell.siteId) problems.push(`${label}: maasto ${cell.terrainId} ei kelpaa`);
  if (!isShoreCell(context.map, site.x, site.y)) problems.push(`${label}: ei ole rannalla`);
  if (chebyshev(site, context.start) < rules.minStartDistance) problems.push(`${label}: liian lähellä aloitusta`);
  const cost = travelMinutes(context.map, context.start)[mapIndex(context.map, site.x, site.y)];
  if (!(cost <= rules.maxStartMinutes)) problems.push(`${label}: ei saavuteta kohtuullisessa ajassa`);
  for (const other of others) {
    if (other.kind === "lakefarm" || STORY_START_KINDS.has(other.kind)) continue;
    const transient = other.kind === "hunt" || other.kind === "esker" || other.kind === "raiderCamp";
    if (chebyshev(site, other) < (transient ? rules.minTransientDistance : rules.minOtherDistance)) problems.push(`${label}: liian lähellä paikkaa ${other.id}`);
  }
  for (const p of [...context.fixedSites, ...avoid]) {
    if (chebyshev(site, p) < rules.minTransientDistance) problems.push(`${label}: liian lähellä varattua ruutua (${p.x},${p.y})`);
  }
  return problems;
}

/**
 * Arpoo Koivurannan viimeisenä omasta virrastaan, joten se ei siirrä muita paikkoja ja sen voi lisätä myös
 * keskeneräiseen matkaan. Suosii rantoja, jotka ovat kaukana muista taloista. Null, jos kartalla ei ole tilaa.
 */
export function placeLakeFarmInstance(
  seed: number,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): SiteInstance | null {
  const farms = others.filter(({ kind }) => kind === "yard" || kind === "smithy");
  const candidates: { x: number; y: number; gap: number }[] = [];
  for (let y = 0; y < context.map.height; y++) {
    for (let x = 0; x < context.map.width; x++) {
      if (validateLakeFarmPlacement({ x, y }, context, others, avoid).length > 0) continue;
      candidates.push({ x, y, gap: Math.min(99, ...farms.map((farm) => chebyshev(farm, { x, y }))) });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.gap - a.gap || a.y - b.y || a.x - b.x);
  const count = Math.max(1, Math.ceil(candidates.length * LAKE_FARM_PLACEMENT.farShare));
  const pick = candidates[Math.floor(rngStream(seed, "lakefarm")() * count)];
  return { id: LAKE_FARM_INSTANCE_ID, kind: "lakefarm", x: pick.x, y: pick.y, archer: false };
}

/** Uuden matkan alun paikat sijoitetaan viimeisinä: muut paikat eivät väistä niitä. */
const STORY_START_KINDS: ReadonlySet<string> = new Set(["home", "muori", "herbbog"]);

/** Kotiranta: meren rannalla kartan alkuperäisen aloituspaikan lähellä. Uusi matka alkaa sieltä. */
export const HOME_PLACEMENT = {
  /** Enintään näin kaukana aloituspaikasta (Chebyshev). */
  maxStartDistance: 8,
  minOtherDistance: 3,
  /** Lähimmän rannan lisäksi arvontaan otetaan tätä kauempana olevat rannat. */
  spread: 2,
} as const;

/** Muorin asumus: metsässä lyhyen kävelyn päässä kotirannasta. */
export const MUORI_PLACEMENT = {
  terrains: ["forest", "deepForest"] as readonly TerrainId[],
  /** Kävellen kotirannasta (ruutuja); jos sopivaa metsää ei ole, haetaan `farSteps` asti. */
  minSteps: 3,
  maxSteps: 6,
  farSteps: 10,
  minOtherDistance: 3,
  minTransientDistance: 2,
} as const;

/** Lyhin matka ruutuina kulkukelpoista maata pitkin; Infinity = ei pääse. */
export function walkSteps(map: WorldMapDefinition, from: MapPosition): number[] {
  const steps = Array<number>(map.cells.length).fill(Infinity);
  if (!mapCell(map, from.x, from.y)) return steps;
  steps[mapIndex(map, from.x, from.y)] = 0;
  const queue: MapPosition[] = [{ x: from.x, y: from.y }];
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    const next = steps[mapIndex(map, x, y)] + 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cell = mapCell(map, x + dx, y + dy);
      if (!cell || !mapCellTravel(cell).passable) continue;
      const i = mapIndex(map, x + dx, y + dy);
      if (steps[i] <= next) continue;
      steps[i] = next;
      queue.push({ x: x + dx, y: y + dy });
    }
  }
  return steps;
}

const isTransient = (kind: string) => kind === "hunt" || kind === "esker" || kind === "raiderCamp";

/** Kotirannan sijoittelun rikkomukset (tyhjä = kelpaa). `others` sisältää myös varatun markkinarannan. */
export function validateHomePlacement(
  site: MapPosition,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): string[] {
  const rules = HOME_PLACEMENT;
  const problems: string[] = [];
  const label = `kotiranta (${site.x},${site.y})`;
  if (!mapCell(context.map, site.x, site.y)) return [`${label}: ruutu on kartan ulkopuolella`];
  if (!isSeaShoreCell(context.map, site.x, site.y)) problems.push(`${label}: ei ole meren rannalla`);
  if (chebyshev(site, context.start) > rules.maxStartDistance) problems.push(`${label}: liian kaukana etelän aloitusrannasta`);
  for (const other of others) {
    if (STORY_START_KINDS.has(other.kind) || isTransient(other.kind)) continue;
    if (chebyshev(site, other) < rules.minOtherDistance) problems.push(`${label}: liian lähellä paikkaa ${other.id}`);
  }
  if (avoid.some((p) => chebyshev(site, p) < 2)) problems.push(`${label}: karttaerikoisuuden vieressä`);
  // Reitinhaku on kallein tarkistus: se tehdään vain muuten kelvolliselle ruudulle.
  if (problems.length === 0 && !Number.isFinite(walkSteps(context.map, context.start)[mapIndex(context.map, site.x, site.y)])) problems.push(`${label}: ei saavuteta`);
  return problems;
}

/** Arpoo kotirannan aloituspaikkaa lähimmistä merenrannoista. Muut paikat ovat jo paikoillaan. */
export function placeHomeInstance(
  seed: number,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): SiteInstance | null {
  const candidates: MapPosition[] = [];
  for (let y = 0; y < context.map.height; y++) {
    for (let x = 0; x < context.map.width; x++) {
      if (validateHomePlacement({ x, y }, context, others, avoid).length === 0) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return null;
  const nearest = Math.min(...candidates.map((p) => chebyshev(p, context.start)));
  const close = candidates.filter((p) => chebyshev(p, context.start) <= nearest + HOME_PLACEMENT.spread);
  const pick = close[Math.floor(rngStream(seed, "home")() * close.length)];
  return { id: HOME_INSTANCE_ID, kind: "home", x: pick.x, y: pick.y, archer: false };
}

/** Muorin asumuksen sijoittelun rikkomukset (tyhjä = kelpaa). Kotirannan pitää olla `others`-listassa. */
export function validateMuoriPlacement(
  site: MapPosition,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
  maxSteps: number = MUORI_PLACEMENT.farSteps,
): string[] {
  const rules = MUORI_PLACEMENT;
  const problems: string[] = [];
  const label = `muorin asumus (${site.x},${site.y})`;
  const cell = mapCell(context.map, site.x, site.y);
  if (!cell) return [`${label}: ruutu on kartan ulkopuolella`];
  if (!rules.terrains.includes(cell.terrainId) || cell.crossingId || cell.siteId) problems.push(`${label}: maasto ${cell.terrainId} ei kelpaa`);
  const home = others.find(({ kind }) => kind === "home");
  if (!home) return [...problems, `${label}: kotiranta puuttuu`];
  for (const other of others) {
    if (STORY_START_KINDS.has(other.kind)) continue;
    if (chebyshev(site, other) < (isTransient(other.kind) ? rules.minTransientDistance : rules.minOtherDistance)) problems.push(`${label}: liian lähellä paikkaa ${other.id}`);
  }
  if (chebyshev(site, home) < 2) problems.push(`${label}: kotirannan vieressä`);
  if (chebyshev(site, home) > maxSteps) problems.push(`${label}: liian kaukana kotirannasta`);
  if (avoid.some((p) => chebyshev(site, p) < rules.minTransientDistance)) problems.push(`${label}: karttaerikoisuuden vieressä`);
  if (problems.length > 0) return problems;
  const steps = walkSteps(context.map, home)[mapIndex(context.map, site.x, site.y)];
  if (steps < rules.minSteps || steps > maxSteps) problems.push(`${label}: kotirannasta ${steps} ruutua`);
  return problems;
}

/** Arpoo muorin asumuksen kotirannan lähimetsästä. Null, jos metsää ei ole: pääjuoni etenee ilman muoriakin. */
export function placeMuoriInstance(
  seed: number,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): SiteInstance | null {
  for (const maxSteps of [MUORI_PLACEMENT.maxSteps, MUORI_PLACEMENT.farSteps]) {
    const candidates: MapPosition[] = [];
    for (let y = 0; y < context.map.height; y++) {
      for (let x = 0; x < context.map.width; x++) {
        if (validateMuoriPlacement({ x, y }, context, others, avoid, maxSteps).length === 0) candidates.push({ x, y });
      }
    }
    if (candidates.length === 0) continue;
    const pick = candidates[Math.floor(rngStream(seed, "muori")() * candidates.length)];
    return { id: MUORI_INSTANCE_ID, kind: "muori", x: pick.x, y: pick.y, archer: false };
  }
  return null;
}

/** Muorin yrttisuo: mieluiten karttaruutu, jolla on suota, muuten metsää lyhyen kävelyn päässä muorista. */
export const HERB_BOG_PLACEMENT = {
  bogSteps: 7,
  forest: ["forest", "deepForest"] as readonly TerrainId[],
  forestSteps: 4,
  farSteps: 10,
} as const;

/** Yrttisuon sijoittelun rikkomukset (tyhjä = kelpaa). Muorin pitää olla `others`-listassa. */
export function validateHerbBogPlacement(
  site: MapPosition,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
  steps?: readonly number[],
): string[] {
  const problems: string[] = [];
  const label = `yrttisuo (${site.x},${site.y})`;
  const cell = mapCell(context.map, site.x, site.y);
  if (!cell) return [`${label}: ruutu on kartan ulkopuolella`];
  if ((cell.terrainId !== "bog" && !HERB_BOG_PLACEMENT.forest.includes(cell.terrainId)) || cell.crossingId || cell.siteId) problems.push(`${label}: maasto ${cell.terrainId} ei kelpaa`);
  const muori = others.find(({ kind }) => kind === "muori");
  if (!muori) return [...problems, `${label}: muori puuttuu`];
  for (const other of others) {
    // Rantapaikat ja paja pitävät oman väljyytensä myös myöhemmin sijoitettuun suohon.
    const min = other.kind === "lakeside" || other.kind === "cairn" ? SHORE_PLACEMENT.minOtherDistance
      : other.kind === "smithy" ? SMITHY_PLACEMENT.minOtherDistance : 2;
    if (other.kind !== "herbbog" && chebyshev(site, other) < min) problems.push(`${label}: liian lähellä paikkaa ${other.id}`);
  }
  if (avoid.some((p) => chebyshev(site, p) < 1)) problems.push(`${label}: karttaerikoisuuden päällä`);
  if (problems.length > 0) return problems;
  const walk = (steps ?? walkSteps(context.map, muori))[mapIndex(context.map, site.x, site.y)];
  if (walk > HERB_BOG_PLACEMENT.farSteps) problems.push(`${label}: muorilta ${walk} ruutua`);
  return problems;
}

export function placeHerbBogInstance(
  seed: number,
  context: PlacementContext,
  others: readonly SiteInstance[],
  avoid: readonly MapPosition[] = [],
): SiteInstance | null {
  const muori = others.find(({ kind }) => kind === "muori");
  if (!muori) return null;
  const steps = walkSteps(context.map, muori);
  const candidates: (MapPosition & { bog: boolean; steps: number })[] = [];
  for (let y = 0; y < context.map.height; y++) {
    for (let x = 0; x < context.map.width; x++) {
      if (steps[mapIndex(context.map, x, y)] > HERB_BOG_PLACEMENT.farSteps || validateHerbBogPlacement({ x, y }, context, others, avoid, steps).length > 0) continue;
      candidates.push({ x, y, bog: mapCell(context.map, x, y)!.terrainId === "bog", steps: steps[mapIndex(context.map, x, y)] });
    }
  }
  const { bogSteps, forestSteps } = HERB_BOG_PLACEMENT;
  const pool = [
    candidates.filter((c) => c.bog && c.steps <= bogSteps), candidates.filter((c) => c.steps <= forestSteps), candidates,
  ].find((list) => list.length > 0);
  if (!pool) return null;
  const pick = pool[Math.floor(rngStream(seed, "herbbog")() * pool.length)];
  return { id: HERB_BOG_INSTANCE_ID, kind: "herbbog", x: pick.x, y: pick.y, archer: false };
}

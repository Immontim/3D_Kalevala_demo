import {
  MAP_HEIGHT,
  MAP_WIDTH,
  TERRAIN_IDS,
  createWorldMap,
  mapCell,
  mapCellTravel,
  mapIndex,
  type MapCell,
  type MapPosition,
  type TerrainId,
  type WorldMapDefinition,
} from "./domain";
import { MAP_FEATURE_KINDS, mapFeatureCandidates, type MapFeatureKind } from "./features";

export const GENERATED_MAP_ID = "kalevala-generated-30-v1";

const NEIGHBORS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const LAND_TERRAINS = ["meadow", "forest", "deepForest", "bog", "rock"] as const;
type LandTerrain = (typeof LAND_TERRAINS)[number];

export interface GeneratedMapMetrics {
  terrainCounts: Record<TerrainId, number>;
  reachableLand: number;
  passableLand: number;
  seaCells: number;
  northShare: number;
  riverLength: number;
  bridgeCount: number;
  smallestPatch: Partial<Record<LandTerrain, number>>;
  marketCandidates: number;
  shoreCandidates: number;
  sageShoreCandidates: number;
  centralSiteCandidates: number;
  campCandidates: number;
  featureCandidates: Record<MapFeatureKind, number>;
}

export interface GeneratedMapValidation {
  valid: boolean;
  problems: string[];
  metrics: GeneratedMapMetrics;
}

export interface GeneratedMap {
  map: WorldMapDefinition;
  start: MapPosition;
  validation: GeneratedMapValidation;
}

function hash(seed: number, x: number, y: number): number {
  let h = seed ^ Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(y + 0x632b, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}

/** Jatkuva, koordinaateista laskettava arvokohina ilman globaalia satunnaistilaa. */
function valueNoise(seed: number, x: number, y: number, scale: number): number {
  const sx = x / scale, sy = y / scale;
  const x0 = Math.floor(sx), y0 = Math.floor(sy);
  const fx = smoothstep(sx - x0), fy = smoothstep(sy - y0);
  const a = hash(seed, x0, y0), b = hash(seed, x0 + 1, y0);
  const c = hash(seed, x0, y0 + 1), d = hash(seed, x0 + 1, y0 + 1);
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy;
}

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function terrainAt(seed: number, x: number, y: number): LandTerrain {
  const height = 0.64 * valueNoise(seed ^ 0x51f15e, x, y, 7.5)
    + 0.36 * valueNoise(seed ^ 0x919a71, x, y, 3.8);
  const moisture = 0.7 * valueNoise(seed ^ 0xa53c91, x, y, 8.5)
    + 0.3 * valueNoise(seed ^ 0xd11f03, x, y, 4.5);
  const clearing = valueNoise(seed ^ 0x731baf, x, y, 6.5);
  if (height > 0.69) return "rock";
  if (moisture > 0.69 && height < 0.61) return "bog";
  if (clearing > 0.67 && moisture < 0.64) return "meadow";
  if (moisture > 0.52 && clearing < 0.43) return "deepForest";
  return "forest";
}

interface IslandShape {
  left: number[];
  right: number[];
}

/** Yksi yhtenäinen, riveittäin katkeamaton saari. Reunavesi muodostaa suuren meren. */
function islandShape(seed: number): IslandShape {
  const left = Array<number>(MAP_HEIGHT).fill(MAP_WIDTH);
  const right = Array<number>(MAP_HEIGHT).fill(-1);
  const centre = (MAP_WIDTH - 1) / 2;
  for (let y = 1; y < MAP_HEIGHT - 1; y++) {
    const ny = (y - centre) / (centre - 0.5);
    const roundness = Math.sqrt(Math.max(0, 1 - ny * ny));
    const broad = 2.4 + roundness * 11.6;
    const west = (valueNoise(seed ^ 0x1977, 0, y, 5) - 0.5) * 3.2;
    const east = (valueNoise(seed ^ 0x8821, 7, y, 5.5) - 0.5) * 3.2;
    left[y] = Math.max(1, Math.min(MAP_WIDTH - 3, Math.round(centre - broad + west)));
    right[y] = Math.min(MAP_WIDTH - 2, Math.max(left[y] + 3, Math.round(centre + broad + east)));
  }
  // Peräkkäisen rantaviivan hyppy saa olla enintään kaksi ruutua.
  for (let y = 2; y < MAP_HEIGHT - 1; y++) {
    left[y] = Math.max(left[y - 1] - 2, Math.min(left[y - 1] + 2, left[y]));
    right[y] = Math.max(right[y - 1] - 2, Math.min(right[y - 1] + 2, right[y]));
  }
  return { left, right };
}

function terrainComponents(map: WorldMapDefinition, terrain: TerrainId): number[][] {
  const remaining = new Set<number>();
  map.cells.forEach((cell, index) => { if (cell.terrainId === terrain) remaining.add(index); });
  const components: number[][] = [];
  while (remaining.size > 0) {
    const first = remaining.values().next().value as number;
    remaining.delete(first);
    const component = [first];
    const queue = [first];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const x = current % map.width, y = Math.floor(current / map.width);
      for (const [dx, dy] of NEIGHBORS) {
        const index = mapIndex(map, x + dx, y + dy);
        if (x + dx < 0 || y + dy < 0 || x + dx >= map.width || y + dy >= map.height || !remaining.delete(index)) continue;
        component.push(index);
        queue.push(index);
      }
    }
    components.push(component);
  }
  return components;
}

function cleanSmallPatches(cells: MapCell[], width: number, height: number): void {
  const map = { width, height, cells } satisfies WorldMapDefinition;
  for (const terrain of ["meadow", "deepForest", "bog", "rock"] as const) {
    for (const component of terrainComponents(map, terrain)) {
      if (component.length >= 3) continue;
      for (const index of component) cells[index] = { terrainId: "forest" };
    }
  }
}

function riverNeighborCount(cells: readonly MapCell[], x: number, y: number): number {
  return NEIGHBORS.reduce((count, [dx, dy]) => {
    const tx = x + dx, ty = y + dy;
    return count + (tx >= 0 && ty >= 0 && tx < MAP_WIDTH && ty < MAP_HEIGHT
      && cells[ty * MAP_WIDTH + tx].terrainId === "river" ? 1 : 0);
  }, 0);
}

function carveRiver(seed: number, cells: MapCell[], shape: IslandShape): boolean {
  const random = mulberry32(seed ^ 0xb7e15162);
  if (random() >= 0.72) return true;
  let y = 7 + Math.floor(random() * 10);
  let x = shape.left[y];
  const route: MapPosition[] = [];
  let lastVertical = -10;
  while (x <= shape.right[y] && route.length < 80) {
    route.push({ x, y });
    if (x - lastVertical >= 3 && random() < 0.25) {
      const dy = random() < 0.5 ? -1 : 1;
      const nextY = y + dy;
      if (nextY >= 4 && nextY <= 20 && x >= shape.left[nextY] && x <= shape.right[nextY]) {
        y = nextY;
        route.push({ x, y });
        lastVertical = x;
      }
    }
    x++;
  }
  if (route.length < 12) return false;
  for (const point of route) cells[point.y * MAP_WIDTH + point.x] = { terrainId: "river" };

  // Joen pitää olla yksinkertainen polku: ei 2 × 2 -silmukoita tai itseään sivuavia mutkia.
  if (route.some(({ x: rx, y: ry }) => riverNeighborCount(cells, rx, ry) > 2)) return false;
  const candidates = route.filter(({ x: rx, y: ry }, index) => {
    if (index < 3 || index >= route.length - 3) return false;
    const west = cells[ry * MAP_WIDTH + rx - 1]?.terrainId === "river";
    const east = cells[ry * MAP_WIDTH + rx + 1]?.terrainId === "river";
    const north = cells[(ry - 1) * MAP_WIDTH + rx];
    const south = cells[(ry + 1) * MAP_WIDTH + rx];
    return west && east && !!north && !!south
      && north.terrainId !== "river" && north.terrainId !== "water"
      && south.terrainId !== "river" && south.terrainId !== "water";
  });
  const bridgeCount = route.length >= 24 ? 2 : 1;
  if (candidates.length < bridgeCount) return false;
  const chosen: MapPosition[] = [];
  for (let n = 1; n <= bridgeCount; n++) {
    const target = route.length * n / (bridgeCount + 1);
    const available = candidates.filter((candidate) => chosen.every((old) => Math.abs(old.x - candidate.x) + Math.abs(old.y - candidate.y) >= 7));
    if (available.length === 0) return false;
    available.sort((a, b) => Math.abs(route.findIndex((p) => p.x === a.x && p.y === a.y) - target)
      - Math.abs(route.findIndex((p) => p.x === b.x && p.y === b.y) - target));
    chosen.push(available[0]);
  }
  for (const bridge of chosen) cells[bridge.y * MAP_WIDTH + bridge.x] = { terrainId: "river", crossingId: "bridge" };
  return true;
}

function createCandidate(seed: number): { map: WorldMapDefinition; start: MapPosition } | null {
  const shape = islandShape(seed);
  const cells: MapCell[] = [];
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      cells.push({ terrainId: x >= shape.left[y] && x <= shape.right[y] ? terrainAt(seed, x, y) : "water" });
    }
  }
  cleanSmallPatches(cells, MAP_WIDTH, MAP_HEIGHT);
  if (!carveRiver(seed, cells, shape)) return null;

  const startCandidates: MapPosition[] = [];
  for (let y = 21; y <= 25; y++) {
    for (let x = 9; x <= 20; x++) {
      const cell = cells[y * MAP_WIDTH + x];
      if (cell && cell.terrainId !== "water" && cell.terrainId !== "river") startCandidates.push({ x, y });
    }
  }
  if (startCandidates.length === 0) return null;
  const random = mulberry32(seed ^ 0x243f6a88);
  const start = startCandidates[Math.floor(random() * startCandidates.length)];
  return { map: createWorldMap(cells, MAP_WIDTH, MAP_HEIGHT), start };
}

function reachableIndices(map: WorldMapDefinition, start: MapPosition): Set<number> {
  const first = mapIndex(map, start.x, start.y);
  const visited = new Set<number>();
  if (!mapCell(map, start.x, start.y) || !mapCellTravel(map.cells[first]).passable) return visited;
  visited.add(first);
  const queue = [start];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const [dx, dy] of NEIGHBORS) {
      const x = current.x + dx, y = current.y + dy;
      const cell = mapCell(map, x, y);
      const index = mapIndex(map, x, y);
      if (!cell || !mapCellTravel(cell).passable || visited.has(index)) continue;
      visited.add(index);
      queue.push({ x, y });
    }
  }
  return visited;
}

function boundarySea(map: WorldMapDefinition): Set<number> {
  const sea = new Set<number>();
  const queue: MapPosition[] = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (x !== 0 && y !== 0 && x !== map.width - 1 && y !== map.height - 1) continue;
    const index = mapIndex(map, x, y);
    if (map.cells[index].terrainId === "water" && !sea.has(index)) { sea.add(index); queue.push({ x, y }); }
  }
  while (queue.length > 0) {
    const point = queue.shift()!;
    for (const [dx, dy] of NEIGHBORS) {
      const x = point.x + dx, y = point.y + dy;
      const cell = mapCell(map, x, y);
      const index = mapIndex(map, x, y);
      if (cell?.terrainId !== "water" || sea.has(index)) continue;
      sea.add(index);
      queue.push({ x, y });
    }
  }
  return sea;
}

export function validateGeneratedMap(map: WorldMapDefinition, start: MapPosition): GeneratedMapValidation {
  const problems: string[] = [];
  const terrainCounts = Object.fromEntries(TERRAIN_IDS.map((terrain) => [terrain, 0])) as Record<TerrainId, number>;
  for (const cell of map.cells) terrainCounts[cell.terrainId]++;
  if (map.width !== MAP_WIDTH || map.height !== MAP_HEIGHT || map.cells.length !== MAP_WIDTH * MAP_HEIGHT) {
    problems.push(`kartta ei ole ${MAP_WIDTH} × ${MAP_HEIGHT}`);
  }
  const startCell = mapCell(map, start.x, start.y);
  if (start.x < 9 || start.x > 20 || start.y < 21 || start.y > 25) problems.push("aloitus ei ole eteläisellä keskikaistalla");
  if (!startCell || !mapCellTravel(startCell).passable) problems.push("aloitusruutu ei ole kuljettava");

  const minima: Partial<Record<TerrainId, number>> = {
    water: 130, forest: 120, meadow: 12, deepForest: 8, bog: 8, rock: 8,
  };
  for (const [terrain, minimum] of Object.entries(minima) as [TerrainId, number][]) {
    if (terrainCounts[terrain] < minimum) problems.push(`${terrain}-ruutuja on vain ${terrainCounts[terrain]} (vähintään ${minimum})`);
  }

  const reachable = reachableIndices(map, start);
  const passable = map.cells.filter((cell) => mapCellTravel(cell).passable).length;
  if (reachable.size !== passable) problems.push(`${passable - reachable.size} kulkukelpoista ruutua ei saavuteta alusta`);
  const north = [...reachable].filter((index) => Math.floor(index / map.width) < start.y).length;
  const northShare = reachable.size === 0 ? 0 : north / reachable.size;
  if (northShare < 0.68) problems.push(`aloituksen pohjoispuolelle jää vain ${Math.round(northShare * 100)} % saavutettavasta maasta`);

  const sea = boundarySea(map);
  if (sea.size < 120) problems.push(`reunaan liittyvä meri on liian pieni (${sea.size} ruutua)`);
  for (let x = 0; x < map.width; x++) {
    if (mapCell(map, x, 0)?.terrainId !== "water" || mapCell(map, x, map.height - 1)?.terrainId !== "water") {
      problems.push("meren pitää ympäröidä kartan ylä- ja alareuna"); break;
    }
  }

  const reachableCell = (x: number, y: number): MapCell | undefined => {
    const cell = mapCell(map, x, y);
    return cell && reachable.has(mapIndex(map, x, y)) ? cell : undefined;
  };
  const beside = (x: number, y: number, predicate: (index: number, cell: MapCell | undefined) => boolean): boolean =>
    NEIGHBORS.some(([dx, dy]) => predicate(mapIndex(map, x + dx, y + dy), mapCell(map, x + dx, y + dy)));
  let marketCandidates = 0;
  let shoreCandidates = 0;
  let sageShoreCandidates = 0;
  let centralSiteCandidates = 0;
  let campCandidates = 0;
  const marginX = Math.max(2, Math.floor(map.width * 0.2));
  const marginY = Math.max(2, Math.floor(map.height * 0.2));
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const cell = reachableCell(x, y);
      if (!cell || cell.crossingId || cell.siteId) continue;
      const meadowOrForest = cell.terrainId === "meadow" || cell.terrainId === "forest";
      const shoreTerrain = meadowOrForest || cell.terrainId === "deepForest" || cell.terrainId === "rock";
      const waterShore = beside(x, y, (_index, neighbour) => neighbour?.terrainId === "water");
      const seaShore = beside(x, y, (index) => sea.has(index));
      const startDistance = Math.max(Math.abs(x - start.x), Math.abs(y - start.y));
      if (meadowOrForest && seaShore && startDistance >= 5) marketCandidates++;
      if (shoreTerrain && waterShore && startDistance >= 4) shoreCandidates++;
      if (meadowOrForest && waterShore && startDistance >= 4) sageShoreCandidates++;
      if (meadowOrForest && x >= marginX && x < map.width - marginX
        && y >= marginY && y < map.height - marginY && startDistance >= 3) centralSiteCandidates++;
      const edgeDistance = Math.min(x, y, map.width - 1 - x, map.height - 1 - y);
      if (edgeDistance <= 4 && shoreTerrain && startDistance >= 8) campCandidates++;
    }
  }
  // Väljät puskurit jättävät varsinaiselle sijoittelulle tilaa väistää muut paikat ja etäisyyssäännöt.
  if (marketCandidates < 6) problems.push(`markkinalle on vain ${marketCandidates} saavutettavaa suuren meren rantavaihtoehtoa (vähintään 6)`);
  if (shoreCandidates < 12 || sageShoreCandidates < 4) {
    problems.push(`kolmelle rantapaikalle ei ole riittävästi vaihtoehtoja (${shoreCandidates}, joista tietäjälle ${sageShoreCandidates})`);
  }
  if (centralSiteCandidates < 24) problems.push(`pihoille ja pajalle on vain ${centralSiteCandidates} keskialueen vaihtoehtoa (vähintään 24)`);
  if (campCandidates < 8) problems.push(`reunaleirille on vain ${campCandidates} vaihtoehtoa (vähintään 8)`);

  // Jokaiselle tasamahdollisuudella arvottavalle erikoisuudelle jätetään useita paikkoja,
  // jotta myöhemmin sijoitettavat 3D-paikat eivät vääristä lajien jakaumaa.
  const featureCandidates = Object.fromEntries(MAP_FEATURE_KINDS.map((kind) => [
    kind, mapFeatureCandidates(map, kind).length,
  ])) as Record<MapFeatureKind, number>;
  for (const kind of MAP_FEATURE_KINDS) {
    if (featureCandidates[kind] < 5) problems.push(`${kind}-erikoisuudelle on vain ${featureCandidates[kind]} vaihtoehtoa (vähintään 5)`);
  }

  const river = map.cells.flatMap((cell, index) => cell.terrainId === "river" ? [index] : []);
  const bridges = map.cells.flatMap((cell, index) => cell.crossingId === "bridge" ? [index] : []);
  if (river.length > 0) {
    const riverComponents = terrainComponents(map, "river");
    if (riverComponents.length !== 1) problems.push("joki ei ole yhtenäinen");
    const degrees = river.map((index) => riverNeighborCount(map.cells, index % map.width, Math.floor(index / map.width)));
    if (degrees.some((degree) => degree > 2)) problems.push("joki haarautuu tai koskettaa itseään");
    if (degrees.filter((degree) => degree === 1).length !== 2) problems.push("joella ei ole täsmälleen kahta päätä");
    const expectedBridges = river.length >= 24 ? 2 : 1;
    if (bridges.length !== expectedBridges) problems.push(`joen pituus vaatii ${expectedBridges} siltaa`);
    for (const index of bridges) {
      const x = index % map.width, y = Math.floor(index / map.width);
      const westEast = mapCell(map, x - 1, y)?.terrainId === "river" && mapCell(map, x + 1, y)?.terrainId === "river";
      const banks = mapCell(map, x, y - 1) && mapCell(map, x, y + 1)
        && mapCellTravel(mapCell(map, x, y - 1)!).passable && mapCellTravel(mapCell(map, x, y + 1)!).passable;
      if (!westEast || !banks) problems.push(`silta (${x},${y}) ei ylitä suoraa uomaa kulkukelpoisten rantojen välillä`);
    }
  } else if (bridges.length > 0) {
    problems.push("kartassa on silta ilman jokea");
  }

  const smallestPatch: Partial<Record<LandTerrain, number>> = {};
  for (const terrain of LAND_TERRAINS) {
    const components = terrainComponents(map, terrain);
    smallestPatch[terrain] = components.length === 0 ? 0 : Math.min(...components.map((component) => component.length));
    if (terrain !== "forest" && components.some((component) => component.length < 3)) {
      problems.push(`${terrain}-maastossa on alle kolmen ruudun sirpale`);
    }
  }

  return {
    valid: problems.length === 0,
    problems,
    metrics: {
      terrainCounts,
      reachableLand: reachable.size,
      passableLand: passable,
      seaCells: sea.size,
      northShare,
      riverLength: river.length,
      bridgeCount: bridges.length,
      smallestPatch,
      marketCandidates,
      shoreCandidates,
      sageShoreCandidates,
      centralSiteCandidates,
      campCandidates,
      featureCandidates,
    },
  };
}

/**
 * Tekee vakaan kartan siemenestä. Epäkelpo yritys hylätään validaattorilla; yritysnumero
 * sekoitetaan siemeneen, joten sama kampanjasiemen tuottaa aina saman hyväksytyn kartan.
 */
export function generateMap(seed: number): GeneratedMap {
  const base = seed >>> 0;
  let lastProblems: string[] = [];
  for (let attempt = 0; attempt < 128; attempt++) {
    const attemptSeed = (base + Math.imul(attempt, 0x9e3779b9)) >>> 0;
    const candidate = createCandidate(attemptSeed);
    if (!candidate) continue;
    const validation = validateGeneratedMap(candidate.map, candidate.start);
    if (validation.valid) return { ...candidate, validation };
    lastProblems = validation.problems;
  }
  throw new Error(`Karttaa ei saatu validoitua siemenellä ${base}: ${lastProblems.join("; ")}`);
}

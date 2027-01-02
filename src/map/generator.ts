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
import { isSeaShoreCell } from "./placement";

/** v3: syvät yhtenäiset lahdet ja suolammet, ei kulmittain koskettavia vesiä. Sama siemen tuottaa eri kartan kuin v2. */
export const GENERATED_MAP_ID = "kalevala-generated-30-v3";

const W = MAP_WIDTH;
const H = MAP_HEIGHT;
const NEIGHBORS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const NEIGHBORS8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;
const LAND_TERRAINS = ["meadow", "forest", "deepForest", "bog", "rock"] as const;
type LandTerrain = (typeof LAND_TERRAINS)[number];

/**
 * Pääsaaresta erillinen maa (merenluoto, järven saari) saa olla enintään näin suuri. Luodoille ei
 * pääse, joten 3D-paikkojen sijoittelu ohittaa ne (kaikki sijoittelut vaativat saavutettavuuden).
 */
export const ISLET_MAX_CELLS = 6;
/** Kaikkien luotojen yhteispinta-ala enintään. */
const ISLET_TOTAL_MAX = 18;
/** Rannan etäisyysvaihtelu saaren keskipisteestä (keskihajonta / keskiarvo). Ympyrä ≈ 0,04. */
const MIN_COAST_VARIATION = 0.11;
/** Pienten (1–2 ruudun) maastosirpaleiden osuus maasta enintään: sekoittuminen ei saa muuttua kohinaksi. */
const MAX_FRAGMENT_SHARE = 0.12;
/** Lahden pituus ruutuina: vähintään MIN, enintään MIN + SPAN - 1. */
const BAY_MIN_LENGTH = 6;
const BAY_LENGTH_SPAN = 7;
/** Todennäköisyys, että lammen ympärille kasvaa suota, ja suon osuus lammen naapuriruuduista. */
const POND_BOG_CHANCE = 0.75;
const POND_BOG_SHARE = 0.6;

export interface GeneratedMapMetrics {
  terrainCounts: Record<TerrainId, number>;
  reachableLand: number;
  passableLand: number;
  /** Pääsaaren kulkukelpoiset ruudut. Kaikki niistä pitää saavuttaa aloituksesta. */
  mainlandPassable: number;
  seaCells: number;
  /** Vesi, joka ei liity kartan reunaan (järvet). */
  lakeCells: number;
  isletCount: number;
  isletCells: number;
  coastVariation: number;
  fragmentShare: number;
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

/** Usean taajuuden kohina: karkea muoto ja sen päälle hienompia mutkia. Tulos noin 0–1. */
function fbm(seed: number, x: number, y: number, scale: number, octaves = 3): number {
  let sum = 0, amplitude = 1, norm = 0, size = scale;
  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * valueNoise((seed + Math.imul(octave + 1, 0x68e31da4)) >>> 0, x, y, size);
    norm += amplitude;
    amplitude *= 0.5;
    size /= 2;
  }
  return sum / norm;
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

function inside(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < W && y < H;
}

function edgeDistance(x: number, y: number): number {
  return Math.min(x, y, W - 1 - x, H - 1 - y);
}

/** Leveyshaku lähteistä niiden ruutujen läpi, joihin `canEnter` päästää. */
function distanceField(isSource: (index: number) => boolean, canEnter: (index: number) => boolean): number[] {
  const distance = Array<number>(W * H).fill(Infinity);
  const queue: number[] = [];
  for (let index = 0; index < W * H; index++) {
    if (isSource(index)) { distance[index] = 0; queue.push(index); }
  }
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % W, y = Math.floor(index / W);
    for (const [dx, dy] of NEIGHBORS) {
      if (!inside(x + dx, y + dy)) continue;
      const next = (y + dy) * W + x + dx;
      if (distance[next] !== Infinity || !canEnter(next)) continue;
      distance[next] = distance[index] + 1;
      queue.push(next);
    }
  }
  return distance;
}

/** Nelinaapuruston yhtenäiset alueet, suurin ensin. */
function components(member: (index: number) => boolean): number[][] {
  const seen = new Uint8Array(W * H);
  const result: number[][] = [];
  for (let first = 0; first < W * H; first++) {
    if (seen[first] || !member(first)) continue;
    seen[first] = 1;
    const component = [first];
    for (let head = 0; head < component.length; head++) {
      const index = component[head];
      const x = index % W, y = Math.floor(index / W);
      for (const [dx, dy] of NEIGHBORS) {
        if (!inside(x + dx, y + dy)) continue;
        const next = (y + dy) * W + x + dx;
        if (seen[next] || !member(next)) continue;
        seen[next] = 1;
        component.push(next);
      }
    }
    result.push(component);
  }
  return result.sort((a, b) => b.length - a.length);
}

/**
 * Saaren perusmuoto: vääristetty soikio, jonka reunaa kohina syö ja kasvattaa voimakkaasti.
 * Maan osuus valitaan järjestyksen mukaan, joten jokaisella siemenellä on sama määrä merta.
 */
function baseLand(seed: number, random: () => number): boolean[] {
  const cx = (W - 1) / 2 + (random() - 0.5) * 3;
  const cy = (H - 1) / 2 - 1 + (random() - 0.5) * 2;
  const rx = 11 + random() * 2.5, ry = 11 + random() * 2.5;
  const share = 0.55 + random() * 0.07;
  const score: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const edge = edgeDistance(x, y);
      if (edge <= 1) { score.push(-Infinity); continue; }
      // Koordinaattien vääristys tekee soikiosta lohkoisen (niemiä ja kannaksia).
      const wx = x + (fbm(seed ^ 0x3c6ef372, x, y, 8, 2) - 0.5) * 10;
      const wy = y + (fbm(seed ^ 0xa54ff53a, x, y, 8, 2) - 0.5) * 10;
      const d = Math.hypot((wx - cx) / rx, (wy - cy) / ry);
      const noise = (fbm(seed ^ 0x510e527f, x, y, 7, 3) - 0.5) * 2.4;
      // Reunakaistan vaimennus estää rantaa myötäilemästä suorana kartan kehystä.
      score.push(1 - d * d + noise - (edge === 2 ? 0.6 : edge === 3 ? 0.3 : edge === 4 ? 0.1 : 0));
    }
  }
  const sorted = score.filter(Number.isFinite).sort((a, b) => b - a);
  const threshold = sorted[Math.min(sorted.length - 1, Math.floor(W * H * share))];
  const land = score.map((value) => value > threshold);

  // Yksi enemmistökierros poistaa yksittäiset hammastukset mutta jättää lahdet ja niemet.
  const smoothed = land.slice();
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const count = NEIGHBORS8.reduce((sum, [dx, dy]) => sum + (land[(y + dy) * W + x + dx] ? 1 : 0), 0);
      if (count >= 6) smoothed[y * W + x] = true;
      else if (count <= 2) smoothed[y * W + x] = false;
    }
  }
  return smoothed;
}

function mainlandSize(land: readonly boolean[]): number {
  return components((index) => land[index])[0]?.length ?? 0;
}

/**
 * Lahdet: kapenevat vesikiilat rannalta kohti saaren keskustaa. Saarta ei saa katkaista kahtia.
 * Vino askel kaivaa myös kulmaruudun, jotta lahti pysyy yhtenäisenä eikä hajoa erillisiksi lammikoiksi.
 */
function carveBays(land: boolean[], random: () => number): void {
  const count = 1 + Math.floor(random() * 3);
  for (let bay = 0; bay < count; bay++) {
    const before = mainlandSize(land);
    const main = components((index) => land[index])[0] ?? [];
    const mx = main.reduce((sum, index) => sum + index % W, 0) / Math.max(1, main.length);
    const my = main.reduce((sum, index) => sum + Math.floor(index / W), 0) / Math.max(1, main.length);
    const coast = main.filter((index) => {
      const x = index % W, y = Math.floor(index / W);
      return edgeDistance(x, y) >= 3 && NEIGHBORS.some(([dx, dy]) => !land[(y + dy) * W + x + dx]);
    });
    if (coast.length === 0) return;
    const origin = coast[Math.floor(random() * coast.length)];
    let px = origin % W, py = Math.floor(origin / W);
    let angle = Math.atan2(my - py, mx - px) + (random() - 0.5) * 0.9;
    const length = BAY_MIN_LENGTH + Math.floor(random() * BAY_LENGTH_SPAN);
    const carved: number[] = [];
    const path: MapPosition[] = [];
    for (let step = 0; step < length; step++) {
      const x = Math.round(px), y = Math.round(py);
      if (!inside(x, y) || edgeDistance(x, y) < 2) break;
      const last = carved.length > 0 ? path[path.length - 1] : null;
      if (last && last.x !== x && last.y !== y) carved.push(last.y * W + x);
      path.push({ x, y });
      carved.push(y * W + x);
      // Lahden suu on leveämpi kuin sen pohjukka.
      if (step < length / 2) {
        const sx = Math.round(px + Math.cos(angle + Math.PI / 2)), sy = Math.round(py + Math.sin(angle + Math.PI / 2));
        if (inside(sx, sy) && edgeDistance(sx, sy) >= 2) carved.push(sy * W + sx);
      }
      px += Math.cos(angle);
      py += Math.sin(angle);
      angle += (random() - 0.5) * 0.7;
    }
    const previous = carved.map((index) => land[index]);
    for (const index of carved) land[index] = false;
    if (mainlandSize(land) < before - carved.length - 6) carved.forEach((index, i) => { land[index] = previous[i]; });
  }
}

/** Sisäjärvet kasvatetaan saaren sisäosiin niin, että meren ja järven väliin jää vähintään kaksi maaruutua. */
function carveLakes(land: boolean[], random: () => number): void {
  const lakes = new Set<number>();
  const coast = distanceField((index) => !land[index], (index) => land[index]);
  const count = random() < 0.15 ? 0 : random() < 0.65 ? 1 : 2;
  for (let lake = 0; lake < count; lake++) {
    const seeds = land.flatMap((isLand, index) => isLand && coast[index] >= 4 && !lakes.has(index) ? [index] : []);
    if (seeds.length === 0) break;
    const first = seeds[Math.floor(random() * seeds.length)];
    const target = 5 + Math.floor(random() * 13);
    const body = new Set([first]);
    const frontier = new Set<number>();
    const extend = (index: number) => {
      const x = index % W, y = Math.floor(index / W);
      for (const [dx, dy] of NEIGHBORS) {
        const next = (y + dy) * W + x + dx;
        if (inside(x + dx, y + dy) && coast[next] >= 3 && !body.has(next)) frontier.add(next);
      }
    };
    extend(first);
    while (body.size < target && frontier.size > 0) {
      const list = [...frontier];
      const next = list[Math.floor(random() * list.length)];
      frontier.delete(next);
      body.add(next);
      extend(next);
    }
    for (const index of body) { land[index] = false; lakes.add(index); }
  }
  // Isoon järveen voi jäädä saari, jolle ei pääse.
  for (const index of lakes) {
    const x = index % W, y = Math.floor(index / W);
    if (NEIGHBORS8.every(([dx, dy]) => lakes.has((y + dy) * W + x + dx)) && random() < 0.5) {
      land[index] = true;
      lakes.delete(index);
      break;
    }
  }
}

/** Muutama pieni luoto mereen vähintään yhden vesiruudun päähän rannasta. */
function placeSeaIslets(land: boolean[], random: () => number): void {
  const count = Math.floor(random() * 4);
  for (let islet = 0; islet < count; islet++) {
    const clear = (index: number) => {
      const x = index % W, y = Math.floor(index / W);
      if (edgeDistance(x, y) < 2) return false;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) if (inside(x + dx, y + dy) && land[(y + dy) * W + x + dx]) return false;
      }
      return true;
    };
    const options = land.flatMap((isLand, index) => !isLand && clear(index) ? [index] : []);
    if (options.length === 0) return;
    const first = options[Math.floor(random() * options.length)];
    const size = 1 + Math.floor(random() * 3);
    const body = [first];
    land[first] = true;
    while (body.length < size) {
      const base = body[Math.floor(random() * body.length)];
      const [dx, dy] = NEIGHBORS[Math.floor(random() * 4)];
      const x = base % W + dx, y = Math.floor(base / W) + dy;
      if (!inside(x, y) || edgeDistance(x, y) < 2 || land[y * W + x]) break;
      land[y * W + x] = true;
      body.push(y * W + x);
    }
  }
}

/**
 * Pääsaaren lisäksi sallitaan vain pienet, selvästi erilliset luodot. Isompi irtomaa ja vinottain
 * pääsaareen koskeva palanen (näyttäisi kiinteältä mutta olisi saavuttamaton) muutetaan vedeksi.
 */
function pruneDetachedLand(land: boolean[]): void {
  const parts = components((index) => land[index]);
  const main = new Set(parts[0] ?? []);
  for (const part of parts.slice(1)) {
    const touchesMain = part.some((index) => {
      const x = index % W, y = Math.floor(index / W);
      return NEIGHBORS8.some(([dx, dy]) => main.has((y + dy) * W + x + dx));
    });
    if (part.length > ISLET_MAX_CELLS || touchesMain) for (const index of part) land[index] = false;
  }
}

/** Vesi, joka ei liity kartan reunaan: järvet ja lammet. */
function inlandWater(land: readonly boolean[]): Set<number> {
  return new Set(components((index) => !land[index])
    .filter((part) => part.every((index) => edgeDistance(index % W, Math.floor(index / W)) > 0))
    .flat());
}

/**
 * Kohdat, joissa kaksi vettä koskettaa vain kulmittain. Maa näyttää jatkuvan niiden välistä, mutta
 * karttaliike on nelisuuntainen, joten siitä ei pääse. Kukin kohta on [maa, maa, vesi, vesi].
 */
export function diagonalWaterGaps(isWater: (index: number) => boolean): [number, number, number, number][] {
  const gaps: [number, number, number, number][] = [];
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const a = y * W + x, b = a + 1, c = a + W, d = c + 1;
      if (isWater(a) !== isWater(d) || isWater(b) !== isWater(c) || isWater(a) === isWater(b)) continue;
      gaps.push(isWater(a) ? [b, c, a, d] : [a, d, b, c]);
    }
  }
  return gaps;
}

/**
 * Yhdistää kulmittain koskettavat vedet kaivamalla toisen maaruudun. Jos kaivaminen irrottaisi palan
 * pääsaaresta, täytetään sen sijaan toinen vesiruutu. Validaattori hylkää kartan, jos kohtia jää.
 */
function closeDiagonalGaps(land: boolean[]): void {
  const gaps = () => diagonalWaterGaps((index) => !land[index]);
  const tryFlip = (index: number, score: () => number) => {
    land[index] = !land[index];
    const value = score();
    land[index] = !land[index];
    return value;
  };
  for (let round = 0; round < 60; round++) {
    const [gap] = gaps();
    if (!gap) return;
    const [landA, landB, waterA, waterB] = gap;
    const size = mainlandSize(land);
    const lost = (index: number) => tryFlip(index, () => size - mainlandSize(land));
    const left = (index: number) => tryFlip(index, () => gaps().length);
    const diggable = [landA, landB].filter((index) => lost(index) <= 3);
    const options = diggable.length > 0 ? diggable : [waterA, waterB];
    const best = options.length === 1 || left(options[0]) <= left(options[1]) ? options[0] : options[1];
    land[best] = !land[best];
    pruneDetachedLand(land);
  }
}

/** Muutama 1–2 ruudun lampi sisämaahan. Väliä muuhun veteen jää vähintään kaksi ruutua, joten ohi pääsee aina. */
function placePonds(land: boolean[], random: () => number): Set<number> {
  const ponds = new Set<number>();
  const count = 1 + Math.floor(random() * 3);
  for (let pond = 0; pond < count; pond++) {
    const coast = distanceField((index) => !land[index], (index) => land[index]);
    const options = land.flatMap((isLand, index) => isLand && coast[index] >= 3 && coast[index] < Infinity ? [index] : []);
    if (options.length === 0) break;
    const first = options[Math.floor(random() * options.length)];
    const [dx, dy] = NEIGHBORS[Math.floor(random() * 4)];
    const second = first + dy * W + dx;
    const body = random() < 0.5 && coast[second] >= 3 ? [first, second] : [first];
    for (const index of body) { land[index] = false; ponds.add(index); }
  }
  return ponds;
}

/** Suolammet: lammen rannoille kasvaa suota maastojaon päälle, joten isot suot eivät pienene. */
function growPondBogs(terrain: (LandTerrain | null)[], ponds: ReadonlySet<number>, random: () => number): void {
  for (const pond of components((index) => ponds.has(index))) {
    if (random() >= POND_BOG_CHANCE) continue;
    const shore = new Set<number>();
    for (const index of pond) for (const [dx, dy] of NEIGHBORS8) shore.add(index + dy * W + dx);
    for (const index of shore) {
      const kind = terrain[index];
      if (kind && kind !== "rock" && random() < POND_BOG_SHARE) terrain[index] = "bog";
    }
  }
}

function pickTop(order: number[], scores: (index: number) => number, count: number, taken: Set<number>): number[] {
  // Pisteet lasketaan kerran: lajittelun vertailija kutsuisi kohinaa muuten satoja kertoja ruutua kohden.
  const scored = order.filter((index) => !taken.has(index)).map((index) => ({ index, score: scores(index) }));
  return scored.sort((a, b) => b.score - a.score).slice(0, count).map(({ index }) => index);
}

/**
 * Maastot jaetaan tavoiteosuuksina usean taajuuden kohinasta. Kallio ja suo käyttävät
 * karkeampaa kohinaa, jotta niistä syntyy yhtenäisiä vaaroja ja soita (myös erikoisuuksille);
 * niitty ja korpi vaihtelevat tiheämmin.
 */
function assignTerrain(seed: number, random: () => number, land: readonly boolean[], lakes: ReadonlySet<number>): (LandTerrain | null)[] {
  const coast = distanceField((index) => !land[index], (index) => land[index]);
  const nearLake = distanceField((index) => lakes.has(index), (index) => land[index]);
  const landCells = land.flatMap((isLand, index) => isLand ? [index] : []);
  const total = landCells.length;
  const at = (index: number) => ({ x: index % W, y: Math.floor(index / W) });
  const height = (index: number) => {
    const { x, y } = at(index);
    return fbm(seed ^ 0x1b873593, x, y, 8, 2) + 0.035 * Math.min(coast[index], 6);
  };
  const terrain: (LandTerrain | null)[] = land.map((isLand) => isLand ? "forest" : null);
  const taken = new Set<number>();
  const assign = (kind: LandTerrain, share: number, score: (index: number) => number) => {
    for (const index of pickTop(landCells, score, Math.round(total * share), taken)) {
      terrain[index] = kind;
      taken.add(index);
    }
  };
  assign("rock", 0.09 + random() * 0.04, height);
  assign("bog", 0.10 + random() * 0.04, (index) => {
    const { x, y } = at(index);
    return fbm(seed ^ 0xe6546b64, x, y, 7.5, 2) - 0.3 * height(index) + (nearLake[index] <= 2 ? 0.1 : 0);
  });
  assign("meadow", 0.14 + random() * 0.05, (index) => {
    const { x, y } = at(index);
    return fbm(seed ^ 0x85ebca6b, x, y, 4.5, 3) + (coast[index] <= 1 ? 0.06 : 0);
  });
  assign("deepForest", 0.17 + random() * 0.05, (index) => {
    const { x, y } = at(index);
    return fbm(seed ^ 0xc2b2ae35, x, y, 4, 3) + 0.03 * Math.min(coast[index], 5);
  });

  // Rajavyöhykkeet sekoittuvat: metsä ja korpi limittyvät, niityn laidalla on metsäsaarekkeita.
  const before = terrain.slice();
  const mix = mulberry32(seed ^ 0x27d4eb2d);
  for (const index of landCells) {
    const { x, y } = at(index);
    const kinds = NEIGHBORS.flatMap(([dx, dy]) => inside(x + dx, y + dy) ? [before[(y + dy) * W + x + dx]] : []);
    const roll = mix();
    if (before[index] === "forest" && kinds.includes("deepForest") && roll < 0.22) terrain[index] = "deepForest";
    else if (before[index] === "deepForest" && kinds.includes("forest") && roll < 0.14) terrain[index] = "forest";
    else if (before[index] === "forest" && kinds.includes("meadow") && roll < 0.12) terrain[index] = "meadow";
    else if (before[index] === "meadow" && kinds.includes("forest") && roll < 0.1) terrain[index] = "forest";
  }
  return terrain;
}

function riverNeighborCount(cells: readonly MapCell[], x: number, y: number): number {
  return NEIGHBORS.reduce((count, [dx, dy]) => {
    const tx = x + dx, ty = y + dy;
    return count + (inside(tx, ty) && cells[ty * W + tx].terrainId === "river" ? 1 : 0);
  }, 0);
}

/** Silta ylittää suoran uoman (vaaka- tai pystysuoran), ja molemmilla rannoilla on kuljettavaa maata. */
function bridgeSite(cells: readonly MapCell[], x: number, y: number): boolean {
  const terrainAt = (tx: number, ty: number) => inside(tx, ty) ? cells[ty * W + tx].terrainId : "water";
  const bank = (tx: number, ty: number) => {
    const terrain = terrainAt(tx, ty);
    return terrain !== "water" && terrain !== "river";
  };
  const westEast = terrainAt(x - 1, y) === "river" && terrainAt(x + 1, y) === "river";
  const northSouth = terrainAt(x, y - 1) === "river" && terrainAt(x, y + 1) === "river";
  if (westEast && !northSouth) return bank(x, y - 1) && bank(x, y + 1);
  if (northSouth && !westEast) return bank(x - 1, y) && bank(x + 1, y);
  return false;
}

/**
 * Joki laskee järvestä tai lähteestä alamäkeen mereen. Uoma ei saa sivuta itseään eikä koskettaa
 * muuta vettä kuin alku- ja loppupäässään. Suorat pätkät ovat todennäköisempiä, jotta silloille on paikkoja.
 */
function carveRiver(seed: number, cells: MapCell[], lakes: ReadonlySet<number>): boolean {
  const random = mulberry32(seed ^ 0xb7e15162);
  if (random() >= 0.8) return true;
  const isLand = (index: number) => cells[index].terrainId !== "water";
  const sea = distanceField(
    (index) => cells[index].terrainId === "water" && !lakes.has(index),
    () => false,
  );
  const seaSet = new Set(sea.flatMap((value, index) => value === 0 ? [index] : []));
  const toSea = distanceField((index) => seaSet.has(index), isLand);
  const touches = (index: number, predicate: (next: number) => boolean) => {
    const x = index % W, y = Math.floor(index / W);
    return NEIGHBORS.some(([dx, dy]) => inside(x + dx, y + dy) && predicate((y + dy) * W + x + dx));
  };
  const mainland = new Set(components(isLand)[0] ?? []);
  const fromLake = lakes.size > 0 && random() < 0.75;
  const sourceOptions = (minimum: number) => [...mainland].filter((index) => toSea[index] >= minimum && toSea[index] < Infinity
    && (fromLake ? touches(index, (next) => lakes.has(next)) : !touches(index, (next) => !isLand(next))));
  // Kaukaisin mahdollinen lähde tekee joesta pitkän; lähempi kelpaa, jos kaukaista ei ole.
  const sources = [9, 7, 5].map(sourceOptions).find((options) => options.length > 0) ?? [];
  if (sources.length === 0) return true;

  const route = [sources[Math.floor(random() * sources.length)]];
  const used = new Set(route);
  let direction = -1;
  while (!touches(route[route.length - 1], (next) => seaSet.has(next))) {
    if (route.length > 60) return false;
    const current = route[route.length - 1];
    const x = current % W, y = Math.floor(current / W);
    const options: { index: number; dir: number; weight: number }[] = [];
    NEIGHBORS.forEach(([dx, dy], dir) => {
      if (!inside(x + dx, y + dy)) return;
      const next = (y + dy) * W + x + dx;
      if (used.has(next) || !mainland.has(next) || toSea[next] > toSea[current]) return;
      // Ei kosketusta aiempaan uomaan (paitsi edelliseen ruutuun) eikä järviin matkan varrella.
      if (touches(next, (other) => other !== current && used.has(other))) return;
      if (touches(next, (other) => lakes.has(other))) return;
      const downhill = toSea[next] < toSea[current] ? 1 : 0.3;
      options.push({ index: next, dir, weight: downhill * (dir === direction ? 2.4 : 1) });
    });
    if (options.length === 0) return false;
    let roll = random() * options.reduce((sum, option) => sum + option.weight, 0);
    const choice = options.find((option) => (roll -= option.weight) <= 0) ?? options[options.length - 1];
    route.push(choice.index);
    used.add(choice.index);
    direction = choice.dir;
  }
  if (route.length < 6) return true;
  for (const index of route) cells[index] = { terrainId: "river" };

  const candidates = route.filter((index, order) => order >= 2 && order < route.length - 2
    && bridgeSite(cells, index % W, Math.floor(index / W)));
  const bridgeCount = route.length >= 24 ? 2 : 1;
  if (candidates.length < bridgeCount) return false;
  const chosen: number[] = [];
  for (let n = 1; n <= bridgeCount; n++) {
    const target = route.length * n / (bridgeCount + 1);
    const available = candidates.filter((candidate) => chosen.every((old) =>
      Math.abs(old % W - candidate % W) + Math.abs(Math.floor(old / W) - Math.floor(candidate / W)) >= 7));
    if (available.length === 0) return false;
    available.sort((a, b) => Math.abs(route.indexOf(a) - target) - Math.abs(route.indexOf(b) - target));
    chosen.push(available[0]);
  }
  for (const index of chosen) cells[index] = { terrainId: "river", crossingId: "bridge" };
  return true;
}

function createCandidate(seed: number): { map: WorldMapDefinition; start: MapPosition } | null {
  const random = mulberry32(seed ^ 0x9b05688c);
  const land = baseLand(seed, random);
  carveBays(land, random);
  carveLakes(land, random);
  placeSeaIslets(land, random);
  pruneDetachedLand(land);
  closeDiagonalGaps(land);
  const ponds = placePonds(land, random);
  const lakes = inlandWater(land);

  const terrain = assignTerrain(seed, random, land, lakes);
  growPondBogs(terrain, ponds, random);
  const cells: MapCell[] = terrain.map((kind) => ({ terrainId: kind ?? "water" }));
  if (!carveRiver(seed, cells, lakes)) return null;

  const mainland = new Set(components((index) => cells[index].terrainId !== "water")[0] ?? []);
  const startCandidates: MapPosition[] = [];
  for (let y = 21; y <= 25; y++) {
    for (let x = 9; x <= 20; x++) {
      const index = y * W + x;
      const cell = cells[index];
      if (mainland.has(index) && cell.terrainId !== "water" && cell.terrainId !== "river") startCandidates.push({ x, y });
    }
  }
  if (startCandidates.length === 0) return null;
  // Matka alkaa mieluiten niityltä tai metsästä, ei suon tai kallion keskeltä.
  const easy = startCandidates.filter(({ x, y }) => ["meadow", "forest"].includes(cells[y * W + x].terrainId));
  const pool = easy.length > 0 ? easy : startCandidates;
  const start = pool[Math.floor(mulberry32(seed ^ 0x243f6a88)() * pool.length)];
  return { map: createWorldMap(cells, W, H), start };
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

function terrainComponents(map: WorldMapDefinition, terrain: TerrainId): number[][] {
  const result: number[][] = [];
  const seen = new Uint8Array(map.cells.length);
  map.cells.forEach((cell, first) => {
    if (seen[first] || cell.terrainId !== terrain) return;
    seen[first] = 1;
    const component = [first];
    for (let head = 0; head < component.length; head++) {
      const index = component[head];
      const x = index % map.width, y = Math.floor(index / map.width);
      for (const [dx, dy] of NEIGHBORS) {
        if (!mapCell(map, x + dx, y + dy)) continue;
        const next = mapIndex(map, x + dx, y + dy);
        if (seen[next] || map.cells[next].terrainId !== terrain) continue;
        seen[next] = 1;
        component.push(next);
      }
    }
    result.push(component);
  });
  return result;
}

/** Rannan etäisyysvaihtelu pääsaaren keskipisteestä: keskihajonta suhteessa keskiarvoon. */
function coastVariationOf(map: WorldMapDefinition, mainland: ReadonlySet<number>): number {
  const points = [...mainland].map((index) => ({ x: index % map.width, y: Math.floor(index / map.width) }));
  if (points.length === 0) return 0;
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  const radii = points.filter((p) => NEIGHBORS.some(([dx, dy]) => mapCell(map, p.x + dx, p.y + dy)?.terrainId === "water"))
    .map((p) => Math.hypot(p.x - cx, p.y - cy));
  if (radii.length === 0) return 0;
  const mean = radii.reduce((sum, r) => sum + r, 0) / radii.length;
  const sd = Math.sqrt(radii.reduce((sum, r) => sum + (r - mean) ** 2, 0) / radii.length);
  return mean === 0 ? 0 : sd / mean;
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

  // Maa-alueet (joki lasketaan maaksi, koska sen yli pääsee silloilla). Suurin on pääsaari;
  // muut ovat luotoja, joille ei pääse ja joille ei siksi sijoiteta 3D-paikkoja.
  const landParts = components((index) => map.cells[index]?.terrainId !== "water");
  const mainland = new Set(landParts[0] ?? []);
  const islets = landParts.slice(1);
  const isletCells = islets.reduce((sum, part) => sum + part.length, 0);
  if (islets.some((part) => part.length > ISLET_MAX_CELLS)) problems.push(`luoto on suurempi kuin ${ISLET_MAX_CELLS} ruutua`);
  if (isletCells > ISLET_TOTAL_MAX) problems.push(`luotoja on yhteensä ${isletCells} ruutua (enintään ${ISLET_TOTAL_MAX})`);
  if (startCell && !mainland.has(mapIndex(map, start.x, start.y))) problems.push("aloitus ei ole pääsaarella");

  const reachable = reachableIndices(map, start);
  const passable = map.cells.filter((cell) => mapCellTravel(cell).passable).length;
  const mainlandPassable = [...mainland].filter((index) => mapCellTravel(map.cells[index]).passable).length;
  const mainlandReached = [...mainland].filter((index) => reachable.has(index)).length;
  if (mainlandReached !== mainlandPassable) problems.push(`${mainlandPassable - mainlandReached} pääsaaren kulkukelpoista ruutua ei saavuteta alusta`);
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
  const lakeCells = terrainCounts.water - sea.size;

  // Silta on kuljettava, mutta uoma jatkuu sen alla: se lasketaan tässä vedeksi.
  const diagonalGaps = diagonalWaterGaps((index) => ["water", "river"].includes(map.cells[index]?.terrainId)).length;
  if (diagonalGaps > 0) problems.push(`vedet koskettavat kulmittain ${diagonalGaps} kohdassa (kannas näyttää kuljettavalta)`);

  // Pallomaisen saaren torjunta: rannan pitää poiketa ympyrästä tai saaressa pitää olla järvi.
  const coastVariation = coastVariationOf(map, mainland);
  if (coastVariation < MIN_COAST_VARIATION && lakeCells < 5) {
    problems.push(`saari on liian pyöreä (rannan vaihtelu ${Math.round(coastVariation * 100)} %) eikä siinä ole järveä`);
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
      const startDistance = Math.max(Math.abs(x - start.x), Math.abs(y - start.y));
      // Markkina vaatii avoimen ulkomeren rannan (sama sääntö kuin sijoittelussa).
      if (isSeaShoreCell(map, x, y) && startDistance >= 5) marketCandidates++;
      if (shoreTerrain && waterShore && startDistance >= 4) shoreCandidates++;
      if (meadowOrForest && waterShore && startDistance >= 4) sageShoreCandidates++;
      if (meadowOrForest && x >= marginX && x < map.width - marginX
        && y >= marginY && y < map.height - marginY && startDistance >= 3) centralSiteCandidates++;
      const edgeDistanceHere = Math.min(x, y, map.width - 1 - x, map.height - 1 - y);
      if (edgeDistanceHere <= 4 && shoreTerrain && startDistance >= 8) campCandidates++;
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
      if (!bridgeSite(map.cells, x, y)) problems.push(`silta (${x},${y}) ei ylitä suoraa uomaa kulkukelpoisten rantojen välillä`);
    }
  } else if (bridges.length > 0) {
    problems.push("kartassa on silta ilman jokea");
  }

  // Rajavyöhykkeiden sekoittuminen on sallittua, mutta pienet sirpaleet eivät saa vallata karttaa.
  const smallestPatch: Partial<Record<LandTerrain, number>> = {};
  let fragmentCells = 0;
  for (const terrain of LAND_TERRAINS) {
    const parts = terrainComponents(map, terrain);
    smallestPatch[terrain] = parts.length === 0 ? 0 : Math.min(...parts.map((part) => part.length));
    if (terrain !== "forest") fragmentCells += parts.filter((part) => part.length < 3).reduce((sum, part) => sum + part.length, 0);
  }
  const landCount = LAND_TERRAINS.reduce((sum, terrain) => sum + terrainCounts[terrain], 0);
  const fragmentShare = landCount === 0 ? 0 : fragmentCells / landCount;
  if (fragmentShare > MAX_FRAGMENT_SHARE) problems.push(`maastosirpaleita on ${Math.round(fragmentShare * 100)} % maasta`);

  return {
    valid: problems.length === 0,
    problems,
    metrics: {
      terrainCounts,
      reachableLand: reachable.size,
      passableLand: passable,
      mainlandPassable,
      seaCells: sea.size,
      lakeCells,
      isletCount: islets.length,
      isletCells,
      coastVariation,
      fragmentShare,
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
 * Kampanja kysyy saman siemenen karttaa monesta moduulista. Kartat ovat muuttumattomia, joten
 * sama olio palautetaan; se pitää myös sijoittelun karttakohtaiset välimuistit (reittiajat, meri) lämpiminä.
 */
const GENERATED_CACHE_SIZE = 16;
const generatedCache = new Map<number, GeneratedMap>();

/**
 * Tekee vakaan kartan siemenestä. Epäkelpo yritys hylätään validaattorilla; yritysnumero
 * sekoitetaan siemeneen, joten sama kampanjasiemen tuottaa aina saman hyväksytyn kartan.
 */
export function generateMap(seed: number): GeneratedMap {
  const base = seed >>> 0;
  const cached = generatedCache.get(base);
  if (cached) return cached;
  const result = generateMapUncached(base);
  generatedCache.set(base, result);
  if (generatedCache.size > GENERATED_CACHE_SIZE) generatedCache.delete(generatedCache.keys().next().value!);
  return result;
}

/** Sama kuin `generateMap` ilman välimuistia: joka kutsu rakentaa kartan alusta (determinismitestit). */
export function generateMapUncached(seed: number): GeneratedMap {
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

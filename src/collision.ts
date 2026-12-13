// Kevyt 2,5D-törmäyslaskenta. Kaikki muodot ovat maan XZ-tasossa; world.ts
// huolehtii erikseen maaston korkeudesta. Moduulissa ei ole Three.js-riippuvuutta,
// jotta liike, esteet, eläimet ja testit voivat käyttää samaa laskentaa.

export const COLLISION = {
  actorRadius: 0.5,
  /** Pitkätkin väistö- ja työntöliikkeet jaetaan näin lyhyisiin osiin. */
  maxStep: 0.18,
  solvePasses: 5,
  fireCoreRadius: 0.55,
  fireHazardRadius: 0.9,
  fireDamagePerSecond: 10,
  fireFeedbackGap: 0.45,
};

export type CollisionResponse = "slide" | "stop";
export type ProjectileSurface = "wood" | "stone";

interface ColliderBase {
  id: string;
  /** Voiko hahmo kulkea kohteen läpi. */
  blocksMovement: boolean;
  /** Pysäyttääkö kohde lähitaisteluiskun ennen vastustajaa. */
  blocksMelee: boolean;
  /** Estääkö kohde kameran näköyhteyden (puiden rungot, rakennukset). */
  blocksCamera?: boolean;
  /** Esteen yläpinnan korkeus maailmassa (m). Puuttuva = ulottuu ylös asti (puut, rakennukset).
   *  Vain lentävät kappaleet (nuolet) katsovat korkeutta; liike ja lyönnit ovat tasossa. */
  top?: number;
  projectileSurface?: ProjectileSurface;
  /** Nuolille kiven todellinen muoto korkeuskarttana. Ilman sitä este on tasakattoinen lieriö tai laatikko,
   *  jonka reunaan nuoli jäi pyöreän kiven viereen ilmaan. Liike ja lyönnit käyttävät edelleen tasomuotoa. */
  relief?: ProjectileRelief;
}

/**
 * Mallin korkeuskartta omassa koordinaatistossaan (mittakaava 1): ruudun (ix, iz) korkein pinta
 * `heights[ix + iz * nx]`, NaN = ruudussa ei ole mallia. Ruudun keskipiste on (minX + (ix + 0,5) * step, ...).
 */
export interface ReliefMap { minX: number; minZ: number; step: number; nx: number; nz: number; heights: Float32Array }
/** Korkeuskartta sijoitettuna: mallin origo (x, base, z), kierto yaw (kuten laatikolla) ja mittakaava. */
export interface ProjectileRelief { map: ReliefMap; base: number; yaw: number; scale: number }

/**
 * Korkeuskartta kolmioista (xyz-kolmikot, kolme kärkeä per kolmio): jokaisen ruudun keskipisteen kohdalla
 * korkein kolmion pinta. Kivien ja röykkiöiden muoto nuolille luetaan näin suoraan mallista.
 */
export function buildReliefMap(triangles: ArrayLike<number>, step: number): ReliefMap | null {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < triangles.length; i += 3) {
    minX = Math.min(minX, triangles[i]); maxX = Math.max(maxX, triangles[i]);
    minZ = Math.min(minZ, triangles[i + 2]); maxZ = Math.max(maxZ, triangles[i + 2]);
  }
  if (!(maxX > minX && maxZ > minZ)) return null;
  const nx = Math.ceil((maxX - minX) / step), nz = Math.ceil((maxZ - minZ) / step);
  const heights = new Float32Array(nx * nz).fill(NaN);
  for (let i = 0; i + 8 < triangles.length; i += 9) {
    const ax = triangles[i], ay = triangles[i + 1], az = triangles[i + 2];
    const bx = triangles[i + 3], by = triangles[i + 4], bz = triangles[i + 5];
    const cx = triangles[i + 6], cy = triangles[i + 7], cz = triangles[i + 8];
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-12) continue;                    // pystysuora kolmio: ei näy ylhäältä
    const ix0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - minX) / step - 0.5));
    const ix1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx, cx) - minX) / step - 0.5));
    const iz0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - minZ) / step - 0.5));
    const iz1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz, cz) - minZ) / step - 0.5));
    for (let iz = iz0; iz <= iz1; iz++) {
      const pz = minZ + (iz + 0.5) * step;
      for (let ix = ix0; ix <= ix1; ix++) {
        const px = minX + (ix + 0.5) * step;
        const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / det;
        const l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 < -EPS || l2 < -EPS || l3 < -EPS) continue;
        const y = l1 * ay + l2 * by + l3 * cy, k = ix + iz * nx;
        if (!(heights[k] >= y)) heights[k] = y;
      }
    }
  }
  return { minX, minZ, step, nx, nz, heights };
}

export interface CircleCollider extends ColliderBase {
  kind: "circle";
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider extends ColliderBase {
  kind: "box";
  x: number;
  z: number;
  yaw: number;
  halfX: number;
  halfZ: number;
}

export type StaticCollider = CircleCollider | BoxCollider;

export interface HazardZone {
  id: string;
  kind: "circle";
  x: number;
  z: number;
  radius: number;
  damagePerSecond: number;
}

export interface MoveResult {
  x: number;
  z: number;
  hit: StaticCollider | null;
}

export interface SegmentHit {
  collider: StaticCollider;
  x: number;
  z: number;
  /** Osuus janasta 0..1. */
  t: number;
}

interface PushOut { x: number; z: number; depth: number; }

const GRID_SIZE = 3;
const EPS = 1e-6;

function gridKey(x: number, z: number) { return `${x},${z}`; }

function bounds(c: StaticCollider) {
  if (c.relief) {
    // Ruudukko kattaa myös tasomuotoa leveämmän kivimallin, jottei nuolen kysely ohita sitä.
    const { map, scale } = c.relief;
    const ex = Math.max(Math.abs(map.minX), Math.abs(map.minX + map.nx * map.step));
    const ez = Math.max(Math.abs(map.minZ), Math.abs(map.minZ + map.nz * map.step));
    const r = Math.max(c.kind === "circle" ? c.radius : Math.hypot(c.halfX, c.halfZ), Math.hypot(ex, ez) * scale);
    return { minX: c.x - r, maxX: c.x + r, minZ: c.z - r, maxZ: c.z + r };
  }
  if (c.kind === "circle") return { minX: c.x - c.radius, maxX: c.x + c.radius, minZ: c.z - c.radius, maxZ: c.z + c.radius };
  const s = Math.abs(Math.sin(c.yaw)), co = Math.abs(Math.cos(c.yaw));
  const ex = co * c.halfX + s * c.halfZ;
  const ez = s * c.halfX + co * c.halfZ;
  return { minX: c.x - ex, maxX: c.x + ex, minZ: c.z - ez, maxZ: c.z + ez };
}

function discPushOut(x: number, z: number, radius: number, c: StaticCollider): PushOut | null {
  if (c.kind === "circle") {
    const dx = x - c.x, dz = z - c.z;
    const min = radius + c.radius;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return null;
    if (d2 <= EPS) return { x: 1, z: 0, depth: min };
    const d = Math.sqrt(d2);
    return { x: dx / d, z: dz / d, depth: min - d };
  }

  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
  const dx = x - c.x, dz = z - c.z;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const qx = Math.max(-c.halfX, Math.min(c.halfX, lx));
  const qz = Math.max(-c.halfZ, Math.min(c.halfZ, lz));
  const ox = lx - qx, oz = lz - qz;
  const d2 = ox * ox + oz * oz;
  if (d2 > EPS) {
    if (d2 >= radius * radius) return null;
    const d = Math.sqrt(d2);
    const nx = ox / d, nz = oz / d;
    return { x: nx * cos + nz * sin, z: -nx * sin + nz * cos, depth: radius - d };
  }

  // Keskipiste on laatikon sisällä: poistutaan lyhintä sivua kohti ja jätetään
  // hahmon säteen verran tilaa myös laatikon ulkopuolelle.
  const toX = c.halfX - Math.abs(lx);
  const toZ = c.halfZ - Math.abs(lz);
  let nx = 0, nz = 0, depth: number;
  if (toX < toZ) { nx = lx < 0 ? -1 : 1; depth = toX + radius; }
  else { nz = lz < 0 ? -1 : 1; depth = toZ + radius; }
  return { x: nx * cos + nz * sin, z: -nx * sin + nz * cos, depth };
}

function segmentCircle(x0: number, z0: number, x1: number, z1: number, c: CircleCollider): number | null {
  const dx = x1 - x0, dz = z1 - z0;
  const fx = x0 - c.x, fz = z0 - c.z;
  const a = dx * dx + dz * dz;
  if (a <= EPS) return null;
  const b = 2 * (fx * dx + fz * dz);
  const cc = fx * fx + fz * fz - c.radius * c.radius;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return null;
  const root = Math.sqrt(disc);
  const t0 = (-b - root) / (2 * a), t1 = (-b + root) / (2 * a);
  if (t0 >= EPS && t0 <= 1 - EPS) return t0;
  if (t1 >= EPS && t1 <= 1 - EPS) return t1;
  return null;
}

function segmentBox(x0: number, z0: number, x1: number, z1: number, c: BoxCollider): number | null {
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
  const local = (x: number, z: number) => {
    const dx = x - c.x, dz = z - c.z;
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
  };
  const a = local(x0, z0), b = local(x1, z1);
  const dx = b.x - a.x, dz = b.z - a.z;
  let lo = 0, hi = 1;
  for (const [p, d, half] of [[a.x, dx, c.halfX], [a.z, dz, c.halfZ]] as const) {
    if (Math.abs(d) <= EPS) {
      if (p < -half || p > half) return null;
      continue;
    }
    let t0 = (-half - p) / d, t1 = (half - p) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    lo = Math.max(lo, t0);
    hi = Math.min(hi, t1);
    if (lo > hi) return null;
  }
  return lo >= EPS && lo <= 1 - EPS ? lo : hi >= EPS && hi <= 1 - EPS ? hi : null;
}

/** Janan sisäänmeno- ja ulostulo-osuus ympyrälle (0..1 rajattuna), tai null, jos jana ei koske. */
function circleSpan(x0: number, z0: number, x1: number, z1: number, c: CircleCollider): [number, number] | null {
  const dx = x1 - x0, dz = z1 - z0;
  const fx = x0 - c.x, fz = z0 - c.z;
  const a = dx * dx + dz * dz;
  const cc = fx * fx + fz * fz - c.radius * c.radius;
  if (a <= EPS) return cc <= 0 ? [0, 1] : null;
  const b = 2 * (fx * dx + fz * dz);
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return null;
  const root = Math.sqrt(disc);
  const t0 = Math.max(0, (-b - root) / (2 * a)), t1 = Math.min(1, (-b + root) / (2 * a));
  return t0 <= t1 ? [t0, t1] : null;
}

function boxSpan(x0: number, z0: number, x1: number, z1: number, c: BoxCollider): [number, number] | null {
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
  const ax = (x0 - c.x) * cos - (z0 - c.z) * sin, az = (x0 - c.x) * sin + (z0 - c.z) * cos;
  const bx = (x1 - c.x) * cos - (z1 - c.z) * sin, bz = (x1 - c.x) * sin + (z1 - c.z) * cos;
  let lo = 0, hi = 1;
  for (const [p, d, half] of [[ax, bx - ax, c.halfX], [az, bz - az, c.halfZ]] as const) {
    if (Math.abs(d) <= EPS) {
      if (p < -half || p > half) return null;
      continue;
    }
    let t0 = (-half - p) / d, t1 = (half - p) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    lo = Math.max(lo, t0);
    hi = Math.min(hi, t1);
    if (lo > hi) return null;
  }
  return [lo, hi];
}

/** Janan ensimmäinen kohta korkeuskartan pinnan alla (osuus 0..1), tai null. Näytteet puolen ruudun välein + puolitus. */
function segmentRelief(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: StaticCollider, r: ProjectileRelief): number | null {
  const { map, base, scale } = r;
  const sin = Math.sin(r.yaw), cos = Math.cos(r.yaw);
  const ax = ((x0 - c.x) * cos - (z0 - c.z) * sin) / scale, az = ((x0 - c.x) * sin + (z0 - c.z) * cos) / scale;
  const bx = ((x1 - c.x) * cos - (z1 - c.z) * sin) / scale, bz = ((x1 - c.x) * sin + (z1 - c.z) * cos) / scale;
  // Rajataan jana kartan suorakulmioon, jotta pitkäkään tähtäyssäde ei näytteistä turhaan.
  let lo = 0, hi = 1;
  for (const [p, d, min, max] of [[ax, bx - ax, map.minX, map.minX + map.nx * map.step], [az, bz - az, map.minZ, map.minZ + map.nz * map.step]] as const) {
    if (Math.abs(d) <= EPS) {
      if (p < min || p > max) return null;
      continue;
    }
    let t0 = (min - p) / d, t1 = (max - p) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    lo = Math.max(lo, t0);
    hi = Math.min(hi, t1);
    if (lo > hi) return null;
  }
  // > 0: piste on pinnan yläpuolella tai kiven ulkopuolella.
  const above = (t: number) => {
    const ix = Math.floor((ax + (bx - ax) * t - map.minX) / map.step), iz = Math.floor((az + (bz - az) * t - map.minZ) / map.step);
    const h = ix >= 0 && ix < map.nx && iz >= 0 && iz < map.nz ? map.heights[ix + iz * map.nx] : NaN;
    return Number.isNaN(h) ? 1 : y0 + (y1 - y0) * t - (base + h * scale);
  };
  if (above(lo) <= 0) return lo;
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) * (hi - lo) / (map.step * 0.5)));
  let prev = lo;
  for (let i = 1; i <= steps; i++) {
    const t = lo + (hi - lo) * (i / steps);
    if (above(t) > 0) { prev = t; continue; }
    let a = prev, b = t;
    for (let k = 0; k < 10; k++) {
      const mid = (a + b) / 2;
      if (above(mid) > 0) a = mid; else b = mid;
    }
    return b;
  }
  return null;
}

/** Lentävän kappaleen osuma kiinteään esteeseen. */
export interface ProjectileHit extends SegmentHit {
  y: number;
}

export class CollisionWorld {
  private colliders: StaticCollider[] = [];
  private hazards: HazardZone[] = [];
  private grid = new Map<string, number[]>();
  /** Liikkuvat esteet (kävelevät kyläläiset). Ne eivät ole ruudukossa: sijaintia muutetaan suoraan
   *  oliosta, ja kysely käy ne läpi joka kerta. Niitä on kohtauksessa vain muutama. */
  private dynamic: StaticCollider[] = [];

  /** Lisää liikkuvan esteen. Palautetun olion x ja z päivitetään hahmon mukana. */
  addDynamic(collider: CircleCollider) {
    this.dynamic.push(collider);
    return collider;
  }

  /** Mahtuuko kiekko pisteeseen. `ignore` ohittaa esteitä (esim. kyläläiset reitinhaussa). */
  discFree(x: number, z: number, radius: number, ignore?: (c: StaticCollider) => boolean): boolean {
    for (const c of this.nearby(x, z, radius + GRID_SIZE, true)) {
      if (ignore?.(c)) continue;
      const push = discPushOut(x, z, radius, c);
      if (push && push.depth > EPS) return false;
    }
    return true;
  }

  add(collider: StaticCollider) {
    const index = this.colliders.length;
    this.colliders.push(collider);
    const b = bounds(collider);
    for (let gx = Math.floor(b.minX / GRID_SIZE); gx <= Math.floor(b.maxX / GRID_SIZE); gx++) {
      for (let gz = Math.floor(b.minZ / GRID_SIZE); gz <= Math.floor(b.maxZ / GRID_SIZE); gz++) {
        const key = gridKey(gx, gz);
        const cell = this.grid.get(key) ?? [];
        if (!this.grid.has(key)) this.grid.set(key, cell);
        cell.push(index);
      }
    }
    return collider;
  }

  addHazard(zone: HazardZone) { this.hazards.push(zone); return zone; }

  /** Poistaa esteen käytöstä (ei liiku- eikä lyöntiestettä); ruudukon indeksit säilyvät ehjinä. */
  disable(id: string): boolean {
    const found = this.colliders.find((c) => c.id === id) ?? this.dynamic.find((c) => c.id === id);
    if (!found) return false;
    found.blocksMovement = false;
    found.blocksMelee = false;
    return true;
  }

  private nearby(x: number, z: number, radius: number, movementOnly = false) {
    const found = new Set<number>();
    for (let gx = Math.floor((x - radius) / GRID_SIZE); gx <= Math.floor((x + radius) / GRID_SIZE); gx++) {
      for (let gz = Math.floor((z - radius) / GRID_SIZE); gz <= Math.floor((z + radius) / GRID_SIZE); gz++) {
        for (const i of this.grid.get(gridKey(gx, gz)) ?? []) found.add(i);
      }
    }
    const all = [...found].map((i) => this.colliders[i]);
    for (const c of this.dynamic) {
      const b = bounds(c);
      if (b.maxX >= x - radius && b.minX <= x + radius && b.maxZ >= z - radius && b.minZ <= z + radius) all.push(c);
    }
    return movementOnly ? all.filter((c) => c.blocksMovement) : all;
  }

  /** Läheiset kiinteät liike-esteet suunnittelua varten. */
  movementObstaclesNear(x: number, z: number, radius: number): StaticCollider[] {
    return this.nearby(x, z, radius, true).filter((c) => Math.hypot(c.x - x, c.z - z) <= radius);
  }

  depenetrateDisc(x: number, z: number, radius: number): MoveResult {
    let hit: StaticCollider | null = null;
    for (let pass = 0; pass < COLLISION.solvePasses; pass++) {
      let changed = false;
      for (const c of this.nearby(x, z, radius + GRID_SIZE, true)) {
        const push = discPushOut(x, z, radius, c);
        if (!push || push.depth <= EPS) continue;
        x += push.x * (push.depth + EPS);
        z += push.z * (push.depth + EPS);
        hit ??= c;
        changed = true;
      }
      if (!changed) break;
    }
    return { x, z, hit };
  }

  moveDisc(x: number, z: number, dx: number, dz: number, radius: number, response: CollisionResponse = "slide"): MoveResult {
    const distance = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(distance / COLLISION.maxStep));
    const sx = dx / steps, sz = dz / steps;
    let hit: StaticCollider | null = null;
    for (let i = 0; i < steps; i++) {
      const nx = x + sx, nz = z + sz;
      const solved = this.depenetrateDisc(nx, nz, radius);
      if (solved.hit) {
        hit ??= solved.hit;
        if (response === "stop") break;
      }
      x = solved.x;
      z = solved.z;
    }
    return { x, z, hit };
  }

  firstMeleeHit(x0: number, z0: number, x1: number, z1: number): SegmentHit | null {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const radius = Math.hypot(x1 - x0, z1 - z0) / 2 + GRID_SIZE;
    let best: SegmentHit | null = null;
    for (const c of this.nearby(mx, mz, radius)) {
      if (!c.blocksMelee) continue;
      const t = c.kind === "circle" ? segmentCircle(x0, z0, x1, z1, c) : segmentBox(x0, z0, x1, z1, c);
      if (t === null || (best && t >= best.t)) continue;
      best = { collider: c, x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, t };
    }
    return best;
  }

  /** Kameran puomin osuma: vain blocksCamera-esteet, joiden kokoa kasvatetaan pad:lla. */
  firstCameraHit(x0: number, z0: number, x1: number, z1: number, pad = 0): SegmentHit | null {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const radius = Math.hypot(x1 - x0, z1 - z0) / 2 + GRID_SIZE + pad;
    let best: SegmentHit | null = null;
    for (const c of this.nearby(mx, mz, radius)) {
      if (!c.blocksCamera) continue;
      const t = c.kind === "circle"
        ? segmentCircle(x0, z0, x1, z1, { ...c, radius: c.radius + pad })
        : segmentBox(x0, z0, x1, z1, { ...c, halfX: c.halfX + pad, halfZ: c.halfZ + pad });
      if (t === null || (best && t >= best.t)) continue;
      best = { collider: c, x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, t };
    }
    return best;
  }

  /**
   * Lentävän kappaleen (nuoli) 3D-jana esteitä vasten: esteet ovat pystysuoria lieriöitä ja laatikoita,
   * joiden yläpinta on `top` (puuttuva = rajaton). Mukana kaikki kiinteät esteet (liike-, lyönti- tai
   * kameraeste). Jana voi myös laskeutua matalan esteen päälle ylhäältä. Korkeuskartalliset esteet (kivet,
   * röykkiöt) noudattavat mallin pintaa, joten pyöreän kiven reunan ohi lentävä nuoli ei pysähdy ilmaan.
   */
  firstProjectileHit(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): ProjectileHit | null {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const radius = Math.hypot(x1 - x0, z1 - z0) / 2 + GRID_SIZE;
    let best: ProjectileHit | null = null;
    for (const c of this.nearby(mx, mz, radius)) {
      if (!c.blocksMovement && !c.blocksMelee && !c.blocksCamera) continue;
      if (c.relief) {
        const t = segmentRelief(x0, y0, z0, x1, y1, z1, c, c.relief);
        if (t === null || (best && t >= best.t)) continue;
        best = { collider: c, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t, t };
        continue;
      }
      const span = c.kind === "circle" ? circleSpan(x0, z0, x1, z1, c) : boxSpan(x0, z0, x1, z1, c);
      if (!span) continue;
      const top = c.top ?? Infinity;
      const yIn = y0 + (y1 - y0) * span[0], yOut = y0 + (y1 - y0) * span[1];
      let t: number;
      if (yIn <= top) t = span[0];
      else if (yOut <= top) t = span[0] + (span[1] - span[0]) * ((yIn - top) / Math.max(EPS, yIn - yOut));
      else continue;
      if (best && t >= best.t) continue;
      best = { collider: c, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t, t };
    }
    return best;
  }

  hazardsAt(x: number, z: number, radius: number): HazardZone[] {
    return this.hazards.filter((h) => Math.hypot(x - h.x, z - h.z) < radius + h.radius);
  }

  stats() { return { colliders: this.colliders.length, hazards: this.hazards.length }; }
}

/** Yleinen dynaamisten ympyrävartaloiden erotus, jota myös tulevat eläimet voivat käyttää. */
export interface DiscBody { x: number; z: number; radius: number; immovable?: boolean; }

export function separateDiscBodies(a: DiscBody, b: DiscBody) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const min = a.radius + b.radius;
  const d2 = dx * dx + dz * dz;
  if (d2 >= min * min || (a.immovable && b.immovable)) return false;
  const d = d2 > EPS ? Math.sqrt(d2) : 0;
  const nx = d > EPS ? dx / d : 1, nz = d > EPS ? dz / d : 0;
  const overlap = min - d;
  const aShare = b.immovable ? 1 : a.immovable ? 0 : 0.5;
  const bShare = a.immovable ? 1 : b.immovable ? 0 : 0.5;
  a.x -= nx * overlap * aShare;
  a.z -= nz * overlap * aShare;
  b.x += nx * overlap * bShare;
  b.z += nz * overlap * bShare;
  return true;
}
